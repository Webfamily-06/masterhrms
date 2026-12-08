import crypto from "crypto";
import Decimal from "decimal.js";
import { prisma as proxiedPrisma, rawPrisma } from "../prisma";
import { CredentialVaultService } from "./security/credential-vault.service";
import {
  assertSafeOutboundUrl,
  SsrfGuardError,
  SsrfGuardOptions,
  verifyHmacSignature,
  type HmacAlgorithm,
} from "./security/ssrf-guard.service";

const db = rawPrisma || proxiedPrisma;

/**
 * MASTERHRMS — Unified 60-Gateway Payment & Disbursement Orchestration Engine
 *
 * Consolidates all 60 WorkDo Dash SaaS payment gateway add-ons into one
 * multi-regional, PCI-conscious, security-hardened orchestration service:
 *  - All 60 gateways registered across 7 regions with complete audit-closed
 *    credential schemas (Adyen hmacKey, PayFast passphrase, Monnify contractCode,
 *    PayFort accessCode + shaResponsePhrase, CoinPayments merchantId + ipnSecret,
 *    PhonePe v2 clientId + clientSecret, PowerTranz/BTCPay/UddoktaPay customBaseUrl).
 *  - AES-256-GCM tenant/scope-bound secret encryption via CredentialVaultService
 *    with strictly masked read responses (zero raw secrets or envelopes exposed).
 *  - Sandbox / Live mode credential isolation + key-prefix guards.
 *  - SSRF validation via SsrfGuardService on all custom gateway & callback URLs.
 *  - Exact ISO-4217 minor-unit math via Decimal.js (0-decimal, 2-decimal,
 *    3-decimal GCC currencies, and CinetPay XOF/XAF multiple-of-5 rules).
 *  - Constant-time HMAC webhook signature verification + idempotency dedup.
 */

export type PaymentGatewayRegion =
  | "india"
  | "mena_gcc"
  | "africa"
  | "sea_south_asia"
  | "europe_na"
  | "latam"
  | "crypto";

export const PAYMENT_GATEWAY_REGIONS: readonly PaymentGatewayRegion[] = [
  "india",
  "mena_gcc",
  "africa",
  "sea_south_asia",
  "europe_na",
  "latam",
  "crypto",
] as const;

export const PAYMENT_GATEWAY_REGION_LABELS: Record<PaymentGatewayRegion, string> = {
  india: "India",
  mena_gcc: "MENA / GCC",
  africa: "Africa",
  sea_south_asia: "SEA & South Asia",
  europe_na: "Europe & North America",
  latam: "LATAM & Caribbean",
  crypto: "Crypto & Web3",
};

export type PaymentFlowType =
  | "subscription_plan"
  | "invoice"
  | "retainer"
  | "booking"
  | "beauty_spa_gift_card"
  | "lms"
  | "payroll_disbursement";

export const ALL_COLLECTION_FLOWS: readonly PaymentFlowType[] = [
  "subscription_plan",
  "invoice",
  "retainer",
  "booking",
  "beauty_spa_gift_card",
  "lms",
] as const;

export const ALL_PAYMENT_FLOWS: readonly PaymentFlowType[] = [
  ...ALL_COLLECTION_FLOWS,
  "payroll_disbursement",
] as const;

export type PaymentGatewayMode = "sandbox" | "live";
export type PaymentConfigScope = "PLATFORM" | "TENANT";

export type PaymentTransactionStatus =
  | "pending"
  | "simulated"
  | "captured"
  | "failed"
  | "partially_refunded"
  | "refunded";

export interface GatewayCredentialField {
  key: string;
  label: string;
  type: "text" | "password" | "url";
  required: boolean;
  secret: boolean;
  isCustomUrl?: boolean;
  isWebhookSecret?: boolean;
  placeholder?: string;
  helpText?: string;
}

export interface PaymentGatewayDefinition {
  id: string;
  name: string;
  region: PaymentGatewayRegion;
  regionLabel: string;
  supportedCurrencies: string[];
  defaultCurrency: string;
  supportedFlows: PaymentFlowType[];
  requiredFields: GatewayCredentialField[];
  supportsRefunds: boolean;
  supportsDisbursement: boolean;
  supportsWebhooks: boolean;
  webhookSignatureHeader: string;
  webhookAlgorithm: HmacAlgorithm;
  requiresCustomBaseUrl: boolean;
  sandboxBaseUrl: string;
  liveBaseUrl: string;
  sandboxKeyPrefixes?: string[];
  liveKeyPrefixes?: string[];
  description: string;
}

export class PaymentOrchestratorError extends Error {
  public readonly statusCode: number;
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "PaymentOrchestratorError";
    this.code = code;
    this.statusCode = statusCode;
    this.status = statusCode;
    this.details = details;
  }
}

// ─── Credential Field Builders ────────────────────────────────────────────────

const textField = (
  key: string,
  label: string,
  opts: Partial<GatewayCredentialField> = {}
): GatewayCredentialField => ({
  key,
  label,
  type: "text",
  required: opts.required ?? true,
  secret: false,
  ...opts,
});

const secretField = (
  key: string,
  label: string,
  opts: Partial<GatewayCredentialField> = {}
): GatewayCredentialField => ({
  key,
  label,
  type: "password",
  required: opts.required ?? true,
  secret: true,
  ...opts,
});

const webhookSecretField = (
  key = "webhookSecret",
  label = "Webhook Signing Secret",
  opts: Partial<GatewayCredentialField> = {}
): GatewayCredentialField => ({
  key,
  label,
  type: "password",
  required: opts.required ?? true,
  secret: true,
  isWebhookSecret: true,
  helpText:
    opts.helpText ??
    "Cryptographic HMAC secret used to verify inbound webhook authenticity.",
  ...opts,
});

const customUrlField = (
  placeholder: string,
  helpText: string
): GatewayCredentialField => ({
  key: "customBaseUrl",
  label: "Gateway API Base URL",
  type: "url",
  required: true,
  secret: false,
  isCustomUrl: true,
  placeholder,
  helpText,
});

interface GatewaySpecInput {
  id: string;
  name: string;
  region: PaymentGatewayRegion;
  supportedCurrencies: string[];
  requiredFields: GatewayCredentialField[];
  supportsRefunds?: boolean;
  supportsDisbursement?: boolean;
  webhookSignatureHeader?: string;
  webhookAlgorithm?: HmacAlgorithm;
  sandboxBaseUrl?: string;
  liveBaseUrl?: string;
  sandboxKeyPrefixes?: string[];
  liveKeyPrefixes?: string[];
  description: string;
}

function defineGateway(spec: GatewaySpecInput): PaymentGatewayDefinition {
  const supportsDisbursement = spec.supportsDisbursement ?? false;
  const requiresCustomBaseUrl = spec.requiredFields.some((f) => f.isCustomUrl === true);
  return {
    id: spec.id,
    name: spec.name,
    region: spec.region,
    regionLabel: PAYMENT_GATEWAY_REGION_LABELS[spec.region],
    supportedCurrencies: spec.supportedCurrencies,
    defaultCurrency: spec.supportedCurrencies[0] || "USD",
    supportedFlows: supportsDisbursement
      ? [...ALL_PAYMENT_FLOWS]
      : [...ALL_COLLECTION_FLOWS],
    requiredFields: spec.requiredFields,
    supportsRefunds: spec.supportsRefunds ?? true,
    supportsDisbursement,
    supportsWebhooks: true,
    webhookSignatureHeader: (spec.webhookSignatureHeader || "x-webhook-signature").toLowerCase(),
    webhookAlgorithm: spec.webhookAlgorithm ?? "sha256",
    requiresCustomBaseUrl,
    sandboxBaseUrl: spec.sandboxBaseUrl || `https://sandbox.api.${spec.id}.example.com`,
    liveBaseUrl: spec.liveBaseUrl || `https://api.${spec.id}.example.com`,
    sandboxKeyPrefixes: spec.sandboxKeyPrefixes,
    liveKeyPrefixes: spec.liveKeyPrefixes,
    description: spec.description,
  };
}

// ─── Authoritative 60-Gateway Multi-Regional Catalog ──────────────────────────

export const PAYMENT_GATEWAY_CATALOG: readonly PaymentGatewayDefinition[] = Object.freeze([
  // ── 1. INDIA (7 Gateways) ───────────────────────────────────────────────────
  defineGateway({
    id: "razorpay",
    name: "Razorpay",
    region: "india",
    supportedCurrencies: ["INR", "USD", "EUR", "GBP", "SGD", "AED"],
    requiredFields: [
      textField("keyId", "Key ID", { placeholder: "rzp_test_..." }),
      secretField("keySecret", "Key Secret"),
      webhookSecretField("webhookSecret", "Webhook Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-razorpay-signature",
    sandboxBaseUrl: "https://api.razorpay.com/v1",
    liveBaseUrl: "https://api.razorpay.com/v1",
    sandboxKeyPrefixes: ["rzp_test_"],
    liveKeyPrefixes: ["rzp_live_"],
    description: "India's flagship UPI, cards, netbanking, and RazorpayX disbursement gateway.",
  }),
  defineGateway({
    id: "paytm",
    name: "Paytm",
    region: "india",
    supportedCurrencies: ["INR"],
    requiredFields: [
      textField("merchantId", "Merchant ID (MID)"),
      secretField("merchantKey", "Merchant Key"),
      textField("website", "Website Name", { placeholder: "WEBSTAGING" }),
      textField("industryType", "Industry Type", { placeholder: "Retail", required: false }),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-paytm-signature",
    sandboxBaseUrl: "https://securegw-stage.paytm.in",
    liveBaseUrl: "https://securegw.paytm.in",
    description: "Paytm PG for Indian UPI, wallet, cards, and merchant payouts.",
  }),
  defineGateway({
    id: "cashfree",
    name: "Cashfree",
    region: "india",
    supportedCurrencies: ["INR", "USD"],
    requiredFields: [
      textField("appId", "Client / App ID"),
      secretField("secretKey", "Client Secret Key"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-webhook-signature",
    sandboxBaseUrl: "https://sandbox.cashfree.com/pg",
    liveBaseUrl: "https://api.cashfree.com/pg",
    sandboxKeyPrefixes: ["TEST"],
    description: "Cashfree Payments & Payouts for Indian UPI, IMPS/NEFT payroll disbursements, and cards.",
  }),
  defineGateway({
    id: "phonepe",
    name: "PhonePe",
    region: "india",
    supportedCurrencies: ["INR"],
    requiredFields: [
      textField("merchantId", "Merchant ID"),
      textField("clientId", "OAuth Client ID (PhonePe v2)"),
      secretField("clientSecret", "OAuth Client Secret (PhonePe v2)"),
      secretField("saltKey", "Legacy Salt Key (v1 optional)", { required: false }),
      textField("saltIndex", "Legacy Salt Index (v1 optional)", { required: false, placeholder: "1" }),
      webhookSecretField("webhookSecret", "Webhook Verification Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-verify",
    sandboxBaseUrl: "https://api-preprod.phonepe.com/apis/pg-sandbox",
    liveBaseUrl: "https://api.phonepe.com/apis/pg",
    description: "PhonePe PG v2 OAuth gateway for Indian UPI intent, QR, and card collections.",
  }),
  defineGateway({
    id: "payu",
    name: "PayU",
    region: "india",
    supportedCurrencies: ["INR", "USD", "EUR", "PLN", "COP", "BRL"],
    requiredFields: [
      textField("merchantKey", "Merchant Key"),
      secretField("merchantSalt", "Merchant Salt"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-payu-signature",
    sandboxBaseUrl: "https://test.payu.in",
    liveBaseUrl: "https://secure.payu.in",
    description: "PayU gateway supporting Indian UPI/cards/EMI and multi-currency international rails.",
  }),
  defineGateway({
    id: "easebuzz",
    name: "Easebuzz",
    region: "india",
    supportedCurrencies: ["INR"],
    requiredFields: [
      textField("merchantKey", "Merchant Key"),
      secretField("salt", "Salt Key"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-easebuzz-signature",
    sandboxBaseUrl: "https://testpay.easebuzz.in",
    liveBaseUrl: "https://pay.easebuzz.in",
    description: "Easebuzz full-stack Indian payment gateway with InstaCollect and Wires payouts.",
  }),
  defineGateway({
    id: "instamojo",
    name: "Instamojo",
    region: "india",
    supportedCurrencies: ["INR"],
    requiredFields: [
      secretField("apiKey", "Private API Key"),
      secretField("authToken", "Private Auth Token"),
      secretField("privateSalt", "Private Salt"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-instamojo-signature",
    sandboxBaseUrl: "https://test.instamojo.com/api/1.1",
    liveBaseUrl: "https://www.instamojo.com/api/1.1",
    description: "Instamojo SMB payment links and checkout gateway for India.",
  }),

  // ── 2. MENA / GCC (9 Gateways) ──────────────────────────────────────────────
  defineGateway({
    id: "paytabs",
    name: "PayTabs",
    region: "mena_gcc",
    supportedCurrencies: ["SAR", "AED", "KWD", "BHD", "OMR", "QAR", "JOD", "EGP", "USD"],
    requiredFields: [
      textField("profileId", "Profile ID"),
      secretField("serverKey", "Server Key"),
      textField("regionEndpoint", "PayTabs Region Code", {
        placeholder: "ARE",
        helpText: "Regional endpoint code (e.g., ARE, SAU, EGY, OMN, JOR, GLOBAL).",
      }),
      webhookSecretField("webhookSecret", "Callback Signature Key"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "signature",
    sandboxBaseUrl: "https://secure.paytabs.com",
    liveBaseUrl: "https://secure.paytabs.com",
    description: "GCC & MENA acquiring gateway supporting Mada, Apple Pay, KNET, and 3-decimal currencies.",
  }),
  defineGateway({
    id: "tap",
    name: "Tap",
    region: "mena_gcc",
    supportedCurrencies: ["KWD", "SAR", "AED", "BHD", "OMR", "QAR", "JOD", "EGP", "USD"],
    requiredFields: [
      textField("publishableKey", "Publishable Key", { placeholder: "pk_test_..." }),
      secretField("secretKey", "Secret Key", { placeholder: "sk_test_..." }),
      webhookSecretField("webhookSecret", "Webhook Hash Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "hashstring",
    sandboxBaseUrl: "https://api.tap.company/v2",
    liveBaseUrl: "https://api.tap.company/v2",
    sandboxKeyPrefixes: ["sk_test_", "pk_test_"],
    liveKeyPrefixes: ["sk_live_", "pk_live_"],
    description: "Tap Payments unified GCC checkout supporting KNET, Benefit, Mada, and 3-decimal fils.",
  }),
  defineGateway({
    id: "paytr",
    name: "PayTR",
    region: "mena_gcc",
    supportedCurrencies: ["TRY", "USD", "EUR", "GBP"],
    requiredFields: [
      textField("merchantId", "Merchant ID"),
      secretField("merchantKey", "Merchant Key"),
      secretField("merchantSalt", "Merchant Salt"),
      webhookSecretField("webhookSecret", "Callback HMAC Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-paytr-signature",
    sandboxBaseUrl: "https://www.paytr.com/odeme/api",
    liveBaseUrl: "https://www.paytr.com/odeme/api",
    description: "PayTR Turkey virtual POS and installment acquiring gateway.",
  }),
  defineGateway({
    id: "iyzipay",
    name: "iyzipay",
    region: "mena_gcc",
    supportedCurrencies: ["TRY", "USD", "EUR", "GBP"],
    requiredFields: [
      textField("apiKey", "API Key"),
      secretField("secretKey", "Secret Key"),
      webhookSecretField("webhookSecret", "Webhook HMAC Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-iyz-signature-v3",
    sandboxBaseUrl: "https://sandbox-api.iyzipay.com",
    liveBaseUrl: "https://api.iyzipay.com",
    sandboxKeyPrefixes: ["sandbox-"],
    description: "iyzico (iyzipay) Turkey & EMEA checkout, marketplace split payments, and payouts.",
  }),
  defineGateway({
    id: "benefit",
    name: "Benefit",
    region: "mena_gcc",
    supportedCurrencies: ["BHD"],
    requiredFields: [
      textField("transportalId", "Tranportal ID"),
      secretField("transportalPassword", "Tranportal Password"),
      secretField("resourceKey", "Terminal Resource Key"),
      webhookSecretField("webhookSecret", "Webhook HMAC Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-benefit-signature",
    sandboxBaseUrl: "https://test.benefit-gateway.bh/payment/API",
    liveBaseUrl: "https://www.benefit-gateway.bh/payment/API",
    description: "BENEFIT Bahrain national electronic funds & 3-decimal BHD debit rail.",
  }),
  defineGateway({
    id: "myfatoorah",
    name: "MyFatoorah",
    region: "mena_gcc",
    supportedCurrencies: ["KWD", "SAR", "AED", "BHD", "QAR", "OMR", "JOD", "EGP", "USD"],
    requiredFields: [
      secretField("apiKey", "API Bearer Token"),
      textField("countryIso", "Country ISO Code", { placeholder: "KWT" }),
      webhookSecretField("webhookSecret", "Webhook Secret Key"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "myfatoorah-signature",
    sandboxBaseUrl: "https://apitest.myfatoorah.com",
    liveBaseUrl: "https://api.myfatoorah.com",
    description: "MyFatoorah GCC multi-currency invoicing & KNET/Mada/Apple Pay orchestrator.",
  }),
  defineGateway({
    id: "moyasar",
    name: "Moyasar",
    region: "mena_gcc",
    supportedCurrencies: ["SAR", "USD"],
    requiredFields: [
      textField("publishableKey", "Publishable API Key", { placeholder: "pk_test_..." }),
      secretField("secretKey", "Secret API Key", { placeholder: "sk_test_..." }),
      webhookSecretField("webhookSecret", "Webhook Secret Token"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-moyasar-signature",
    sandboxBaseUrl: "https://api.moyasar.com/v1",
    liveBaseUrl: "https://api.moyasar.com/v1",
    sandboxKeyPrefixes: ["sk_test_", "pk_test_"],
    liveKeyPrefixes: ["sk_live_", "pk_live_"],
    description: "Moyasar Saudi Arabia SAMA-licensed Mada, STC Pay, Apple Pay, and Visa/MC gateway.",
  }),
  defineGateway({
    id: "fatora",
    name: "Fatora",
    region: "mena_gcc",
    supportedCurrencies: ["QAR", "SAR", "AED", "KWD", "BHD", "OMR", "USD"],
    requiredFields: [
      secretField("apiKey", "Fatora API Key"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-fatora-signature",
    sandboxBaseUrl: "https://api.fatora.io/v1",
    liveBaseUrl: "https://api.fatora.io/v1",
    description: "Fatora Qatar & GCC payment links and recurring invoice gateway.",
  }),
  defineGateway({
    id: "payfort",
    name: "PayFort",
    region: "mena_gcc",
    supportedCurrencies: ["AED", "SAR", "EGP", "JOD", "KWD", "QAR", "OMR", "BHD", "USD"],
    requiredFields: [
      textField("merchantIdentifier", "Merchant Identifier"),
      textField("accessCode", "Access Code"),
      secretField("shaRequestPhrase", "SHA Request Phrase"),
      webhookSecretField("shaResponsePhrase", "SHA Response Phrase", {
        helpText: "Amazon Payment Services / PayFort SHA Response Phrase for webhook verification.",
      }),
      webhookSecretField("webhookSecret", "Webhook HMAC Override (optional)", {
        required: false,
      }),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-payfort-signature",
    sandboxBaseUrl: "https://sbpaymentservices.payfort.com/FortAPI/paymentApi",
    liveBaseUrl: "https://paymentservices.payfort.com/FortAPI/paymentApi",
    description: "Amazon Payment Services (PayFort) MENA enterprise gateway with SHA request/response signing.",
  }),

  // ── 3. AFRICA (13 Gateways) ─────────────────────────────────────────────────
  defineGateway({
    id: "paystack",
    name: "Paystack",
    region: "africa",
    supportedCurrencies: ["NGN", "GHS", "ZAR", "KES", "XOF", "USD"],
    requiredFields: [
      textField("publicKey", "Public Key", { placeholder: "pk_test_..." }),
      secretField("secretKey", "Secret Key", { placeholder: "sk_test_..." }),
      webhookSecretField("webhookSecret", "Webhook Signing Secret (HMAC-SHA512)"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-paystack-signature",
    webhookAlgorithm: "sha512",
    sandboxBaseUrl: "https://api.paystack.co",
    liveBaseUrl: "https://api.paystack.co",
    sandboxKeyPrefixes: ["sk_test_", "pk_test_"],
    liveKeyPrefixes: ["sk_live_", "pk_live_"],
    description: "Paystack Africa cards, bank transfer, mobile money, and bulk payroll transfers.",
  }),
  defineGateway({
    id: "flutterwave",
    name: "Flutterwave",
    region: "africa",
    supportedCurrencies: ["NGN", "GHS", "KES", "UGX", "TZS", "RWF", "ZAR", "XOF", "XAF", "USD", "GBP", "EUR"],
    requiredFields: [
      textField("publicKey", "Public Key", { placeholder: "FLWPUBK_TEST-..." }),
      secretField("secretKey", "Secret Key", { placeholder: "FLWSECK_TEST-..." }),
      secretField("encryptionKey", "Encryption Key"),
      webhookSecretField("webhookSecret", "Webhook Secret Hash"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "verif-hash",
    sandboxBaseUrl: "https://api.flutterwave.com/v3",
    liveBaseUrl: "https://api.flutterwave.com/v3",
    sandboxKeyPrefixes: ["FLWPUBK_TEST-", "FLWSECK_TEST-"],
    liveKeyPrefixes: ["FLWPUBK-", "FLWSECK-"],
    description: "Flutterwave pan-African collection & multi-currency bank/mobile-money disbursement rail.",
  }),
  defineGateway({
    id: "payfast",
    name: "Payfast",
    region: "africa",
    supportedCurrencies: ["ZAR"],
    requiredFields: [
      textField("merchantId", "Merchant ID"),
      secretField("merchantKey", "Merchant Key"),
      secretField("passphrase", "Security Passphrase", {
        helpText: "Required PayFast salt passphrase for ITN signature generation and verification.",
      }),
      webhookSecretField("webhookSecret", "ITN Webhook HMAC Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-payfast-signature",
    sandboxBaseUrl: "https://sandbox.payfast.co.za/eng/process",
    liveBaseUrl: "https://www.payfast.co.za/eng/process",
    description: "PayFast South Africa Instant EFT, cards, SnapScan, and recurring billing.",
  }),
  defineGateway({
    id: "cinetpay",
    name: "CinetPay",
    region: "africa",
    supportedCurrencies: ["XOF", "XAF", "CDF", "GNF", "USD"],
    requiredFields: [
      textField("siteId", "Site ID"),
      secretField("apiKey", "API Key"),
      webhookSecretField("secretKey", "Webhook Secret Key"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-token",
    sandboxBaseUrl: "https://api-checkout.cinetpay.com/v2",
    liveBaseUrl: "https://api-checkout.cinetpay.com/v2",
    description: "CinetPay Francophone Africa mobile money gateway enforcing XOF/XAF multiple-of-5 amounts.",
  }),
  defineGateway({
    id: "dpo-pay",
    name: "DPO Pay",
    region: "africa",
    supportedCurrencies: ["KES", "TZS", "UGX", "ZAR", "RWF", "ZMW", "USD"],
    requiredFields: [
      secretField("companyToken", "Company Token"),
      textField("serviceType", "Service Type Code"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-dpo-signature",
    sandboxBaseUrl: "https://secure.3gdirectpay.com/API/v6",
    liveBaseUrl: "https://secure.3gdirectpay.com/API/v6",
    description: "DPO Group (Network International) East & Southern Africa card and M-Pesa gateway.",
  }),
  defineGateway({
    id: "ozow",
    name: "Ozow",
    region: "africa",
    supportedCurrencies: ["ZAR"],
    requiredFields: [
      textField("siteCode", "Site Code"),
      secretField("apiKey", "API Key"),
      secretField("privateKey", "Private Key"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-ozow-signature",
    sandboxBaseUrl: "https://stagingapi.ozow.com",
    liveBaseUrl: "https://api.ozow.com",
    description: "Ozow South Africa automated instant EFT payments and payouts.",
  }),
  defineGateway({
    id: "fedapay",
    name: "Fedapay",
    region: "africa",
    supportedCurrencies: ["XOF", "XAF"],
    requiredFields: [
      textField("publicKey", "Public Key", { placeholder: "pk_sandbox_..." }),
      secretField("secretKey", "Secret Key", { placeholder: "sk_sandbox_..." }),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-fedapay-signature",
    sandboxBaseUrl: "https://sandbox-api.fedapay.com/v1",
    liveBaseUrl: "https://api.fedapay.com/v1",
    sandboxKeyPrefixes: ["sk_sandbox_", "pk_sandbox_"],
    liveKeyPrefixes: ["sk_live_", "pk_live_"],
    description: "FedaPay West African mobile money (MTN/Moov) and card payment platform.",
  }),
  defineGateway({
    id: "paiement-pro",
    name: "Paiement Pro",
    region: "africa",
    supportedCurrencies: ["XOF", "XAF"],
    requiredFields: [
      textField("merchantId", "Merchant ID"),
      secretField("secretKey", "Secret Key"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-paiementpro-signature",
    sandboxBaseUrl: "https://www.paiementpro.net/webservice/onlinepayment/init",
    liveBaseUrl: "https://www.paiementpro.net/webservice/onlinepayment/init",
    description: "Paiement Pro Cote d'Ivoire and WAEMU mobile money & Visa/Mastercard gateway.",
  }),
  defineGateway({
    id: "pesapal",
    name: "Pesapal",
    region: "africa",
    supportedCurrencies: ["KES", "UGX", "TZS", "RWF", "USD"],
    requiredFields: [
      textField("consumerKey", "Consumer Key"),
      secretField("consumerSecret", "Consumer Secret"),
      textField("ipnId", "IPN Notification ID", { required: false }),
      webhookSecretField("webhookSecret", "IPN Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-pesapal-signature",
    sandboxBaseUrl: "https://cybqa.pesapal.com/pesapalv3",
    liveBaseUrl: "https://pay.pesapal.com/v3",
    description: "Pesapal API v3 East African M-Pesa, Airtel Money, and card acquiring.",
  }),
  defineGateway({
    id: "yoco",
    name: "Yoco",
    region: "africa",
    supportedCurrencies: ["ZAR"],
    requiredFields: [
      textField("publicKey", "Public Key", { placeholder: "pk_test_..." }),
      secretField("secretKey", "Secret Key", { placeholder: "sk_test_..." }),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "webhook-signature",
    sandboxBaseUrl: "https://payments.yoco.com/api",
    liveBaseUrl: "https://payments.yoco.com/api",
    sandboxKeyPrefixes: ["sk_test_", "pk_test_"],
    liveKeyPrefixes: ["sk_live_", "pk_live_"],
    description: "Yoco South Africa online checkout and card payment gateway.",
  }),
  defineGateway({
    id: "paynow",
    name: "Paynow",
    region: "africa",
    supportedCurrencies: ["USD", "ZWL", "ZAR"],
    requiredFields: [
      textField("integrationId", "Integration ID"),
      secretField("integrationKey", "Integration Key"),
      webhookSecretField("webhookSecret", "Result Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-paynow-signature",
    sandboxBaseUrl: "https://www.paynow.co.zw/interface/initiatetransaction",
    liveBaseUrl: "https://www.paynow.co.zw/interface/initiatetransaction",
    description: "Paynow Zimbabwe EcoCash, OneMoney, InnBucks, and ZimSwitch gateway.",
  }),
  defineGateway({
    id: "monnify",
    name: "Monnify",
    region: "africa",
    supportedCurrencies: ["NGN"],
    requiredFields: [
      textField("apiKey", "API Key", { placeholder: "MK_TEST_..." }),
      secretField("secretKey", "Secret Key"),
      textField("contractCode", "Contract Code", {
        helpText: "Required Monnify workspace contract code for collection & reserved accounts.",
      }),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "monnify-signature",
    webhookAlgorithm: "sha512",
    sandboxBaseUrl: "https://sandbox.monnify.com/api/v1",
    liveBaseUrl: "https://api.monnify.com/api/v1",
    sandboxKeyPrefixes: ["MK_TEST_"],
    liveKeyPrefixes: ["MK_PROD_"],
    description: "Monnify Nigeria virtual accounts, bank transfer collections, and payroll disbursements.",
  }),
  defineGateway({
    id: "peach-payment",
    name: "Peach Payment",
    region: "africa",
    supportedCurrencies: ["ZAR", "KES", "MUR", "USD"],
    requiredFields: [
      textField("entityId", "Entity ID"),
      textField("clientId", "Client ID"),
      secretField("clientSecret", "Client Secret"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-peach-signature",
    sandboxBaseUrl: "https://testsecure.peachpayments.com",
    liveBaseUrl: "https://secure.peachpayments.com",
    description: "Peach Payments South Africa, Kenya & Mauritius hosted checkout and recurring cards.",
  }),

  // ── 4. SEA & SOUTH ASIA (12 Gateways) ───────────────────────────────────────
  defineGateway({
    id: "xendit",
    name: "Xendit",
    region: "sea_south_asia",
    supportedCurrencies: ["IDR", "PHP", "VND", "THB", "MYR", "SGD", "USD"],
    requiredFields: [
      secretField("apiKey", "Secret API Key", { placeholder: "xnd_development_..." }),
      webhookSecretField("webhookSecret", "Callback Verification Token / HMAC Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-callback-signature",
    sandboxBaseUrl: "https://api.xendit.co",
    liveBaseUrl: "https://api.xendit.co",
    sandboxKeyPrefixes: ["xnd_development_"],
    liveKeyPrefixes: ["xnd_production_"],
    description: "Xendit Southeast Asia virtual accounts, e-wallets, QRIS, and batch disbursements.",
  }),
  defineGateway({
    id: "toyyib-pay",
    name: "toyyibPay",
    region: "sea_south_asia",
    supportedCurrencies: ["MYR"],
    requiredFields: [
      secretField("userSecretKey", "User Secret Key"),
      textField("categoryCode", "Category Code"),
      webhookSecretField("webhookSecret", "Callback Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-toyyibpay-signature",
    sandboxBaseUrl: "https://dev.toyyibpay.com/index.php/api",
    liveBaseUrl: "https://toyyibpay.com/index.php/api",
    description: "toyyibPay Malaysia FPX online banking and DuitNow QR gateway.",
  }),
  defineGateway({
    id: "midtrans",
    name: "Midtrans",
    region: "sea_south_asia",
    supportedCurrencies: ["IDR"],
    requiredFields: [
      textField("merchantId", "Merchant ID"),
      textField("clientKey", "Client Key", { placeholder: "SB-Mid-client-..." }),
      secretField("serverKey", "Server Key", { placeholder: "SB-Mid-server-..." }),
      webhookSecretField("webhookSecret", "Notification Signing Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-midtrans-signature",
    sandboxBaseUrl: "https://app.sandbox.midtrans.com/snap/v1",
    liveBaseUrl: "https://app.midtrans.com/snap/v1",
    sandboxKeyPrefixes: ["SB-Mid-"],
    liveKeyPrefixes: ["Mid-"],
    description: "Midtrans (GoTo Financial) Indonesia GoPay, QRIS, VA, and Iris disbursements.",
  }),
  defineGateway({
    id: "aamarpay",
    name: "aamarPay",
    region: "sea_south_asia",
    supportedCurrencies: ["BDT", "USD"],
    requiredFields: [
      textField("storeId", "Store ID"),
      secretField("signatureKey", "Signature Key"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-aamarpay-signature",
    sandboxBaseUrl: "https://sandbox.aamarpay.com",
    liveBaseUrl: "https://secure.aamarpay.com",
    description: "aamarPay Bangladesh bKash, Nagad, Rocket, and Visa/Mastercard acquiring.",
  }),
  defineGateway({
    id: "senangpay",
    name: "senangPay",
    region: "sea_south_asia",
    supportedCurrencies: ["MYR"],
    requiredFields: [
      textField("merchantId", "Merchant ID"),
      secretField("secretKey", "Secret Key"),
      webhookSecretField("webhookSecret", "Callback HMAC Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-senangpay-signature",
    sandboxBaseUrl: "https://sandbox.senangpay.my/payment",
    liveBaseUrl: "https://app.senangpay.my/payment",
    description: "senangPay Malaysia FPX, e-wallets, and card payment gateway.",
  }),
  defineGateway({
    id: "khalti",
    name: "Khalti",
    region: "sea_south_asia",
    supportedCurrencies: ["NPR"],
    requiredFields: [
      textField("publicKey", "Public Key", { placeholder: "test_public_key_..." }),
      secretField("secretKey", "Secret Key", { placeholder: "test_secret_key_..." }),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-khalti-signature",
    sandboxBaseUrl: "https://a.khalti.com/api/v2",
    liveBaseUrl: "https://khalti.com/api/v2",
    sandboxKeyPrefixes: ["test_public_key_", "test_secret_key_"],
    liveKeyPrefixes: ["live_public_key_", "live_secret_key_"],
    description: "Khalti Nepal digital wallet, eBanking, and ConnectIPS payment gateway.",
  }),
  defineGateway({
    id: "payhere",
    name: "PayHere",
    region: "sea_south_asia",
    supportedCurrencies: ["LKR", "USD", "GBP", "EUR", "AUD"],
    requiredFields: [
      textField("merchantId", "Merchant ID"),
      secretField("merchantSecret", "Merchant Secret"),
      webhookSecretField("webhookSecret", "Notify Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-payhere-signature",
    sandboxBaseUrl: "https://sandbox.payhere.lk/pay/checkout",
    liveBaseUrl: "https://www.payhere.lk/pay/checkout",
    description: "PayHere Sri Lanka multi-currency local & international card/wallet gateway.",
  }),
  defineGateway({
    id: "esewa",
    name: "Esewa",
    region: "sea_south_asia",
    supportedCurrencies: ["NPR"],
    requiredFields: [
      textField("productCode", "Merchant / Product Code", { placeholder: "EPAYTEST" }),
      secretField("secretKey", "HMAC Secret Key"),
      webhookSecretField("webhookSecret", "Callback HMAC Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-esewa-signature",
    sandboxBaseUrl: "https://rc-epay.esewa.com.np/api/epay/main/v2/form",
    liveBaseUrl: "https://epay.esewa.com.np/api/epay/main/v2/form",
    description: "eSewa Nepal ePay v2 HMAC-signed digital wallet checkout.",
  }),
  defineGateway({
    id: "uddoktapay",
    name: "UddoktaPay",
    region: "sea_south_asia",
    supportedCurrencies: ["BDT", "USD"],
    requiredFields: [
      secretField("apiKey", "API Key"),
      customUrlField(
        "https://pay.yourmerchant.com/api/checkout-v2",
        "Self-hosted UddoktaPay endpoint URL (validated against SSRF & private IPs)."
      ),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "rt-uddoktapay-signature",
    sandboxBaseUrl: "https://sandbox.uddoktapay.com/api/checkout-v2",
    liveBaseUrl: "https://pay.uddoktapay.com/api/checkout-v2",
    description: "UddoktaPay self-hosted Bangladesh mobile financial services gateway with SSRF-protected base URL.",
  }),
  defineGateway({
    id: "linepay",
    name: "LinePay",
    region: "sea_south_asia",
    supportedCurrencies: ["JPY", "TWD", "THB"],
    requiredFields: [
      textField("channelId", "Channel ID"),
      secretField("channelSecret", "Channel Secret"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-line-authorization",
    sandboxBaseUrl: "https://sandbox-api-pay.line.me/v3",
    liveBaseUrl: "https://api-pay.line.me/v3",
    description: "LINE Pay v3 wallet gateway for Japan (0-decimal JPY), Taiwan, and Thailand.",
  }),
  defineGateway({
    id: "paypay",
    name: "Paypay",
    region: "sea_south_asia",
    supportedCurrencies: ["JPY"],
    requiredFields: [
      textField("apiKey", "API Key"),
      secretField("apiSecret", "API Secret"),
      textField("merchantId", "Assume Merchant ID"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-paypay-signature",
    sandboxBaseUrl: "https://stg-api.sandbox.paypay.ne.jp",
    liveBaseUrl: "https://api.paypay.ne.jp",
    description: "PayPay Japan QR & online wallet payment rail with 0-decimal JPY precision.",
  }),
  defineGateway({
    id: "sslcommerz",
    name: "SSLCommerz",
    region: "sea_south_asia",
    supportedCurrencies: ["BDT", "USD", "EUR", "GBP"],
    requiredFields: [
      textField("storeId", "Store ID"),
      secretField("storePassword", "Store Password"),
      webhookSecretField("webhookSecret", "IPN Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-sslcommerz-signature",
    sandboxBaseUrl: "https://sandbox.sslcommerz.com/gwprocess/v4/api.php",
    liveBaseUrl: "https://securepay.sslcommerz.com/gwprocess/v4/api.php",
    description: "SSLCommerz Bangladesh largest bank cards, bKash, Nagad, and EMI gateway.",
  }),

  // ── 5. EUROPE & NORTH AMERICA (13 Gateways) ─────────────────────────────────
  defineGateway({
    id: "skrill",
    name: "Skrill",
    region: "europe_na",
    supportedCurrencies: ["EUR", "USD", "GBP", "CAD", "AUD", "JPY"],
    requiredFields: [
      textField("merchantEmail", "Merchant Email"),
      secretField("secretWord", "MQI / Secret Word"),
      webhookSecretField("webhookSecret", "Status Webhook HMAC Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-skrill-signature",
    sandboxBaseUrl: "https://pay.skrill.com",
    liveBaseUrl: "https://pay.skrill.com",
    description: "Skrill (Paysafe) European digital wallet and cross-border payout gateway.",
  }),
  defineGateway({
    id: "square",
    name: "Square",
    region: "europe_na",
    supportedCurrencies: ["USD", "CAD", "GBP", "EUR", "AUD", "JPY"],
    requiredFields: [
      textField("applicationId", "Application ID", { placeholder: "sandbox-sq0idb-..." }),
      secretField("accessToken", "Access Token"),
      textField("locationId", "Location ID"),
      webhookSecretField("webhookSecret", "Webhook Signature Key"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-square-hmacsha256-signature",
    sandboxBaseUrl: "https://connect.squareupsandbox.com/v2",
    liveBaseUrl: "https://connect.squareup.com/v2",
    sandboxKeyPrefixes: ["sandbox-sq0idb-"],
    liveKeyPrefixes: ["sq0idp-"],
    description: "Square omnichannel POS, invoicing, and online payments across NA, UK, EU, AU, and JP.",
  }),
  defineGateway({
    id: "mollie",
    name: "Mollie",
    region: "europe_na",
    supportedCurrencies: ["EUR", "GBP", "USD", "CHF", "SEK", "DKK", "NOK", "PLN"],
    requiredFields: [
      secretField("apiKey", "API Key", { placeholder: "test_..." }),
      textField("profileId", "Profile ID", { placeholder: "pfl_...", required: false }),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-mollie-signature",
    sandboxBaseUrl: "https://api.mollie.com/v2",
    liveBaseUrl: "https://api.mollie.com/v2",
    sandboxKeyPrefixes: ["test_"],
    liveKeyPrefixes: ["live_"],
    description: "Mollie European iDEAL, SEPA, Bancontact, Klarna, and card orchestration.",
  }),
  defineGateway({
    id: "yookassa",
    name: "YooKassa",
    region: "europe_na",
    supportedCurrencies: ["RUB", "EUR", "USD"],
    requiredFields: [
      textField("shopId", "Shop ID"),
      secretField("secretKey", "Secret Key", { placeholder: "test_..." }),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-yookassa-signature",
    sandboxBaseUrl: "https://api.yookassa.ru/v3",
    liveBaseUrl: "https://api.yookassa.ru/v3",
    sandboxKeyPrefixes: ["test_"],
    liveKeyPrefixes: ["live_"],
    description: "YooKassa API v3 cards, SBP, and digital wallet payments.",
  }),
  defineGateway({
    id: "authorizenet",
    name: "AuthorizeNet",
    region: "europe_na",
    supportedCurrencies: ["USD", "CAD", "GBP", "EUR", "AUD"],
    requiredFields: [
      textField("apiLoginId", "API Login ID"),
      secretField("transactionKey", "Transaction Key"),
      webhookSecretField("signatureKey", "Signature Key (HMAC-SHA512)"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-anet-signature",
    webhookAlgorithm: "sha512",
    sandboxBaseUrl: "https://apitest.authorize.net/xml/v1/request.api",
    liveBaseUrl: "https://api.authorize.net/xml/v1/request.api",
    description: "Authorize.Net (Visa) North American card processing, eCheck, and ARB subscriptions.",
  }),
  defineGateway({
    id: "cybersource",
    name: "CyberSource",
    region: "europe_na",
    supportedCurrencies: ["USD", "EUR", "GBP", "CAD", "AUD", "JPY", "AED", "SAR"],
    requiredFields: [
      textField("merchantId", "Merchant ID"),
      textField("apiKeyId", "API Key ID"),
      secretField("sharedSecretKey", "Shared Secret Key"),
      webhookSecretField("webhookSecret", "Webhook HMAC Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "v-c-signature",
    sandboxBaseUrl: "https://apitest.cybersource.com",
    liveBaseUrl: "https://api.cybersource.com",
    description: "Visa CyberSource enterprise global acquiring, fraud screening, and payouts.",
  }),
  defineGateway({
    id: "2checkout",
    name: "2Checkout",
    region: "europe_na",
    supportedCurrencies: ["USD", "EUR", "GBP", "CAD", "AUD", "BRL", "JPY"],
    requiredFields: [
      textField("merchantCode", "Merchant Code"),
      secretField("secretKey", "Secret Key"),
      secretField("secretWord", "Buy-Link Secret Word"),
      webhookSecretField("webhookSecret", "IPN / LCN HMAC Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-2checkout-signature",
    sandboxBaseUrl: "https://api.2checkout.com/rest/6.0",
    liveBaseUrl: "https://api.2checkout.com/rest/6.0",
    description: "2Checkout (Verifone) global SaaS merchant-of-record & subscription billing.",
  }),
  defineGateway({
    id: "braintree",
    name: "Braintree",
    region: "europe_na",
    supportedCurrencies: ["USD", "EUR", "GBP", "CAD", "AUD", "JPY"],
    requiredFields: [
      textField("merchantId", "Merchant ID"),
      textField("publicKey", "Public Key"),
      secretField("privateKey", "Private Key"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-braintree-signature",
    sandboxBaseUrl: "https://payments.sandbox.braintree-api.com/graphql",
    liveBaseUrl: "https://payments.braintree-api.com/graphql",
    description: "Braintree (PayPal) cards, PayPal, Venmo, Apple Pay, and marketplace disbursements.",
  }),
  defineGateway({
    id: "nmi",
    name: "NMI",
    region: "europe_na",
    supportedCurrencies: ["USD", "CAD", "EUR", "GBP"],
    requiredFields: [
      secretField("securityKey", "Private Security Key"),
      textField("tokenizationKey", "Public Tokenization Key", { required: false }),
      webhookSecretField("webhookSecret", "Webhook Signing Key"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "webhook-signature",
    sandboxBaseUrl: "https://secure.nmi.com/api/transact.php",
    liveBaseUrl: "https://secure.nmi.com/api/transact.php",
    description: "Network Merchants (NMI) white-label North American card and ACH gateway.",
  }),
  defineGateway({
    id: "moneris",
    name: "Moneris",
    region: "europe_na",
    supportedCurrencies: ["CAD", "USD"],
    requiredFields: [
      textField("storeId", "Store ID"),
      secretField("apiToken", "API Token"),
      textField("checkoutId", "Moneris Checkout ID"),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-moneris-signature",
    sandboxBaseUrl: "https://gatewayt.moneris.com/chktv2/request/request.php",
    liveBaseUrl: "https://gateway.moneris.com/chktv2/request/request.php",
    description: "Moneris Canada Interac, Visa, Mastercard, and recurring payment gateway.",
  }),
  defineGateway({
    id: "checkout-payment",
    name: "Checkout Payment",
    region: "europe_na",
    supportedCurrencies: ["GBP", "EUR", "USD", "AED", "SAR", "KWD", "BHD", "OMR", "QAR", "JOD"],
    requiredFields: [
      textField("publicKey", "Public Key", { placeholder: "pk_sbox_..." }),
      secretField("secretKey", "Secret Key", { placeholder: "sk_sbox_..." }),
      textField("processingChannelId", "Processing Channel ID", { placeholder: "pc_..." }),
      webhookSecretField("webhookSecret", "Webhook Signature Key"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "cko-signature",
    sandboxBaseUrl: "https://api.sandbox.checkout.com",
    liveBaseUrl: "https://api.checkout.com",
    sandboxKeyPrefixes: ["sk_sbox_", "pk_sbox_"],
    liveKeyPrefixes: ["sk_live_", "pk_live_"],
    description: "Checkout.com global enterprise acquiring across UK, EU, US, and 3-decimal GCC rails.",
  }),
  defineGateway({
    id: "bluesnap",
    name: "BlueSnap",
    region: "europe_na",
    supportedCurrencies: ["USD", "EUR", "GBP", "CAD", "AUD", "JPY"],
    requiredFields: [
      textField("apiUsername", "API Username"),
      secretField("apiPassword", "API Password"),
      secretField("dataProtectionKey", "Data Protection Key", { required: false }),
      webhookSecretField("webhookSecret", "IPN Webhook Signing Secret"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-bluesnap-signature",
    sandboxBaseUrl: "https://sandbox.bluesnap.com/services/2",
    liveBaseUrl: "https://ws.bluesnap.com/services/2",
    description: "BlueSnap global all-in-one payment orchestration for B2B SaaS and marketplaces.",
  }),
  defineGateway({
    id: "adyen",
    name: "Adyen",
    region: "europe_na",
    supportedCurrencies: ["EUR", "USD", "GBP", "JPY", "AUD", "CAD", "BRL", "SGD", "INR"],
    requiredFields: [
      secretField("apiKey", "API Key"),
      textField("merchantAccount", "Merchant Account"),
      textField("clientKey", "Client Key", { placeholder: "test_..." }),
      webhookSecretField("hmacKey", "Webhook HMAC Key", {
        helpText: "Required Adyen HMAC key from Customer Area > Developers > Webhooks.",
      }),
      textField("liveUrlPrefix", "Live URL Prefix", {
        required: false,
        placeholder: "1797a841fbb37ca7-AdyenDemo",
      }),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-adyen-hmac-signature",
    sandboxBaseUrl: "https://checkout-test.adyen.com/v71",
    liveBaseUrl: "https://checkout-live.adyen.com/v71",
    sandboxKeyPrefixes: ["test_"],
    liveKeyPrefixes: ["live_"],
    description: "Adyen global enterprise acquiring, local payment methods, and Balance Platform payouts.",
  }),

  // ── 6. LATAM & CARIBBEAN (2 Gateways) ───────────────────────────────────────
  defineGateway({
    id: "mercado-pago",
    name: "Mercado Pago",
    region: "latam",
    supportedCurrencies: ["BRL", "ARS", "MXN", "CLP", "COP", "PEN", "UYU", "USD"],
    requiredFields: [
      textField("publicKey", "Public Key", { placeholder: "TEST-..." }),
      secretField("accessToken", "Access Token", { placeholder: "TEST-..." }),
      webhookSecretField("webhookSecret", "Webhook Secret Signature"),
    ],
    supportsDisbursement: true,
    webhookSignatureHeader: "x-signature",
    sandboxBaseUrl: "https://api.mercadopago.com",
    liveBaseUrl: "https://api.mercadopago.com",
    sandboxKeyPrefixes: ["TEST-"],
    liveKeyPrefixes: ["APP_USR-"],
    description: "Mercado Pago LATAM Pix, Boleto, OXXO, PSE, and regional card acquiring.",
  }),
  defineGateway({
    id: "powertranz",
    name: "PowerTranz",
    region: "latam",
    supportedCurrencies: ["USD", "JMD", "TTD", "BBD", "XCD", "BZD", "DOP"],
    requiredFields: [
      textField("powerTranzId", "PowerTranz ID"),
      secretField("powerTranzPassword", "PowerTranz Password"),
      customUrlField(
        "https://staging.ptranz.com/api",
        "PowerTranz regional API endpoint URL (validated against SSRF & private IPs)."
      ),
      webhookSecretField("webhookSecret", "Webhook Signing Secret"),
    ],
    supportsDisbursement: false,
    webhookSignatureHeader: "x-powertranz-signature",
    sandboxBaseUrl: "https://staging.ptranz.com/api",
    liveBaseUrl: "https://gateway.ptranz.com/api",
    description: "First Atlantic Commerce PowerTranz Caribbean & Central America 3DS2 gateway with SSRF-guarded URL.",
  }),

  // ── 7. CRYPTO & WEB3 (4 Gateways) ───────────────────────────────────────────
  defineGateway({
    id: "coingate",
    name: "CoinGate",
    region: "crypto",
    supportedCurrencies: ["USD", "EUR", "BTC", "ETH", "LTC", "USDT", "USDC"],
    requiredFields: [
      secretField("apiToken", "API Auth Token"),
      webhookSecretField("webhookSecret", "Callback HMAC Secret"),
    ],
    supportsRefunds: true,
    supportsDisbursement: true,
    webhookSignatureHeader: "x-coingate-signature",
    sandboxBaseUrl: "https://api-sandbox.coingate.com/v2",
    liveBaseUrl: "https://api.coingate.com/v2",
    description: "CoinGate cryptocurrency invoice settlement and stablecoin payouts.",
  }),
  defineGateway({
    id: "coinpayments",
    name: "CoinPayments",
    region: "crypto",
    supportedCurrencies: ["USD", "EUR", "BTC", "ETH", "LTC", "USDT", "USDC"],
    requiredFields: [
      textField("publicKey", "API Public Key"),
      secretField("privateKey", "API Private Key"),
      textField("merchantId", "Merchant ID", {
        helpText: "Required CoinPayments Merchant ID verified against inbound IPN notifications.",
      }),
      webhookSecretField("ipnSecret", "IPN Secret (HMAC-SHA512)", {
        helpText: "Required CoinPayments IPN Secret for HMAC-SHA512 verification.",
      }),
    ],
    supportsRefunds: false,
    supportsDisbursement: true,
    webhookSignatureHeader: "hmac",
    webhookAlgorithm: "sha512",
    sandboxBaseUrl: "https://www.coinpayments.net/api.php",
    liveBaseUrl: "https://www.coinpayments.net/api.php",
    description: "CoinPayments multi-coin crypto payment gateway with Merchant ID & HMAC-SHA512 IPN verification.",
  }),
  defineGateway({
    id: "btcpay",
    name: "BTCPay",
    region: "crypto",
    supportedCurrencies: ["BTC", "SATS", "USD", "EUR"],
    requiredFields: [
      textField("storeId", "Store ID"),
      secretField("apiKey", "Greenfield API Key"),
      customUrlField(
        "https://btcpay.yourcompany.com",
        "Self-hosted BTCPay Server base URL (validated against SSRF & private IPs)."
      ),
      webhookSecretField("webhookSecret", "Webhook Secret (BTCPay-Sig)"),
    ],
    supportsRefunds: true,
    supportsDisbursement: true,
    webhookSignatureHeader: "btcpay-sig",
    sandboxBaseUrl: "https://testnet.demo.btcpayserver.org",
    liveBaseUrl: "https://mainnet.demo.btcpayserver.org",
    description: "Self-hosted BTCPay Server Bitcoin & Lightning checkout with strict SSRF egress validation.",
  }),
  defineGateway({
    id: "bitpay",
    name: "BitPay",
    region: "crypto",
    supportedCurrencies: ["USD", "EUR", "GBP", "BTC", "ETH", "USDC", "USDT"],
    requiredFields: [
      secretField("apiToken", "API Token"),
      secretField("privateKey", "ECDSA Signing Private Key", { required: false }),
      webhookSecretField("webhookSecret", "Webhook HMAC Secret"),
    ],
    supportsRefunds: true,
    supportsDisbursement: true,
    webhookSignatureHeader: "x-signature",
    sandboxBaseUrl: "https://test.bitpay.com",
    liveBaseUrl: "https://bitpay.com",
    description: "BitPay institutional crypto billing, settlement, and stablecoin payroll disbursements.",
  }),
]);

const GATEWAY_BY_ID = new Map<string, PaymentGatewayDefinition>(
  PAYMENT_GATEWAY_CATALOG.map((g) => [g.id, g])
);

export function getGatewayDefinition(gatewayId: string): PaymentGatewayDefinition | undefined {
  return GATEWAY_BY_ID.get(String(gatewayId || "").trim().toLowerCase());
}

export function listGatewayDefinitions(filters?: {
  region?: string;
  currency?: string;
  flow?: string;
  search?: string;
}): PaymentGatewayDefinition[] {
  const regionFilter = filters?.region?.trim().toLowerCase();
  const currencyFilter = filters?.currency?.trim().toUpperCase();
  const flowFilter = filters?.flow?.trim().toLowerCase();
  const searchFilter = filters?.search?.trim().toLowerCase();

  return PAYMENT_GATEWAY_CATALOG.filter((g) => {
    if (regionFilter && regionFilter !== "all" && g.region !== regionFilter) {
      return false;
    }
    if (currencyFilter && !g.supportedCurrencies.includes(currencyFilter)) {
      return false;
    }
    if (flowFilter && !g.supportedFlows.includes(flowFilter as PaymentFlowType)) {
      return false;
    }
    if (searchFilter) {
      const hay = `${g.id} ${g.name} ${g.regionLabel} ${g.description} ${g.supportedCurrencies.join(" ")}`.toLowerCase();
      if (!hay.includes(searchFilter)) return false;
    }
    return true;
  });
}

// ─── ISO-4217 Exact Minor-Unit Precision Engine (Decimal.js) ──────────────────

export const ISO_4217_THREE_DECIMAL_CURRENCIES = new Set<string>([
  "KWD",
  "BHD",
  "OMR",
  "JOD",
  "TND",
  "IQD",
  "LYD",
]);

export const ISO_4217_ZERO_DECIMAL_CURRENCIES = new Set<string>([
  "JPY",
  "KRW",
  "VND",
  "XOF",
  "XAF",
  "UGX",
  "RWF",
  "CLP",
  "GNF",
  "PYG",
  "BIF",
  "DJF",
  "KMF",
  "MGA",
  "VUV",
  "XPF",
  "SATS",
]);

export const CRYPTO_EIGHT_DECIMAL_CURRENCIES = new Set<string>(["BTC", "LTC"]);

export function getCurrencyDecimals(currency: string): number {
  const code = String(currency || "").trim().toUpperCase();
  if (!code) {
    throw new PaymentOrchestratorError("INVALID_CURRENCY", "Currency code is required.", 400);
  }
  if (ISO_4217_THREE_DECIMAL_CURRENCIES.has(code)) return 3;
  if (ISO_4217_ZERO_DECIMAL_CURRENCIES.has(code)) return 0;
  if (CRYPTO_EIGHT_DECIMAL_CURRENCIES.has(code)) return 8;
  return 2;
}

export interface MinorUnitConversionOptions {
  /**
   * When true for CinetPay XOF/XAF, rounds the integer amount to the nearest
   * multiple of 5 using Decimal.ROUND_HALF_UP instead of throwing an error.
   */
  roundToMultipleOf5?: boolean;
}

/**
 * Rounds an XOF/XAF amount for CinetPay to the nearest exact multiple of 5 using Decimal.js.
 */
export function roundCinetPayAmount(amount: number | string | Decimal): number {
  let dec: Decimal;
  try {
    dec = new Decimal(amount);
  } catch {
    throw new PaymentOrchestratorError("INVALID_AMOUNT", "Amount must be a valid decimal number.", 400);
  }
  if (!dec.isFinite() || dec.lte(0)) {
    throw new PaymentOrchestratorError("INVALID_AMOUNT", "Amount must be a positive finite number.", 400);
  }
  const rounded = dec.div(5).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).mul(5);
  const effective = rounded.lt(5) ? new Decimal(5) : rounded;
  const num = effective.toNumber();
  if (!Number.isSafeInteger(num)) {
    throw new PaymentOrchestratorError("INVALID_AMOUNT", "Rounded CinetPay amount exceeds safe integer range.", 400);
  }
  return num;
}

/**
 * Converts a major-unit currency amount into exact integer minor units using Decimal.js.
 *  - 3-decimal GCC currencies (KWD, BHD, OMR, JOD, TND): × 1000
 *  - 0-decimal currencies (JPY, KRW, VND, XOF, XAF, UGX, RWF): × 1
 *  - Default ISO-4217 currencies (USD, INR, EUR, GBP, ...): × 100
 *  - CinetPay XOF/XAF: enforces exact multiple-of-5 validation (or rounds when `roundToMultipleOf5: true`)
 */
export function toMinorUnits(
  amount: number | string | Decimal,
  currency: string,
  gatewayId?: string,
  options?: MinorUnitConversionOptions
): number {
  const code = String(currency || "").trim().toUpperCase();
  const decimals = getCurrencyDecimals(code);

  let decAmount: Decimal;
  try {
    decAmount = new Decimal(amount);
  } catch {
    throw new PaymentOrchestratorError("INVALID_AMOUNT", "Payment amount must be a valid decimal number.", 400);
  }

  if (!decAmount.isFinite() || decAmount.lte(0)) {
    throw new PaymentOrchestratorError("INVALID_AMOUNT", "Payment amount must be greater than zero.", 400);
  }

  const multiplier = new Decimal(10).pow(decimals);
  let minorDecimal = decAmount.mul(multiplier).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

  if (minorDecimal.lte(0)) {
    throw new PaymentOrchestratorError(
      "INVALID_AMOUNT",
      `Payment amount is below the minimum minor unit for ${code}.`,
      400
    );
  }

  const normalizedGateway = String(gatewayId || "").trim().toLowerCase();
  if (normalizedGateway === "cinetpay" && (code === "XOF" || code === "XAF")) {
    if (!minorDecimal.mod(5).isZero()) {
      if (options?.roundToMultipleOf5) {
        minorDecimal = new Decimal(roundCinetPayAmount(minorDecimal));
      } else {
        throw new PaymentOrchestratorError(
          "CINETPAY_XOF_MULTIPLE_OF_5_REQUIRED",
          `CinetPay requires ${code} amounts to be an exact multiple of 5 (received ${minorDecimal.toFixed(0)}).`,
          400,
          { currency: code, gatewayId: "cinetpay", receivedMinor: minorDecimal.toNumber() }
        );
      }
    }
  }

  const minorInt = minorDecimal.toNumber();
  if (!Number.isSafeInteger(minorInt)) {
    throw new PaymentOrchestratorError(
      "AMOUNT_OVERFLOW",
      `Amount exceeds safe minor-unit integer bounds for ${code}.`,
      400
    );
  }
  return minorInt;
}

/**
 * Converts exact integer minor units back into a Decimal major-unit representation.
 */
export function fromMinorUnitsDecimal(minor: number | string | Decimal, currency: string): Decimal {
  const code = String(currency || "").trim().toUpperCase();
  const decimals = getCurrencyDecimals(code);

  let decMinor: Decimal;
  try {
    decMinor = new Decimal(minor);
  } catch {
    throw new PaymentOrchestratorError("INVALID_AMOUNT", "Minor unit amount must be a valid integer.", 400);
  }
  if (!decMinor.isFinite() || !decMinor.isInteger() || decMinor.lt(0)) {
    throw new PaymentOrchestratorError(
      "INVALID_AMOUNT",
      "Minor unit amount must be a non-negative integer.",
      400
    );
  }

  const divisor = new Decimal(10).pow(decimals);
  return decMinor.div(divisor);
}

/**
 * Converts exact integer minor units into a canonical fixed-precision major-unit string
 * (e.g., `10125, "KWD"` -> `"10.125"`, `1999, "USD"` -> `"19.99"`, `1500, "JPY"` -> `"1500"`).
 */
export function fromMinorUnits(minor: number | string | Decimal, currency: string): string {
  const code = String(currency || "").trim().toUpperCase();
  const decimals = getCurrencyDecimals(code);
  return fromMinorUnitsDecimal(minor, code).toFixed(decimals);
}

// ─── Storage Contracts & Persistence Records ──────────────────────────────────

export interface StoredGatewayEnvironmentConfig {
  mode: PaymentGatewayMode;
  publicConfig: Record<string, string>;
  /** AES-256-GCM versioned envelope (`v1:<iv>:<tag>:<cipher>`) from CredentialVaultService. */
  secretEnvelope: string | null;
  maskedSecrets: Record<string, string>;
  configuredSecretKeys: string[];
  updatedAt: string;
  updatedBy?: string;
}

export interface StoredGatewayConfigRecord {
  gatewayId: string;
  scope: PaymentConfigScope;
  scopeId: string | null;
  enabled: boolean;
  activeMode: PaymentGatewayMode;
  defaultCurrency: string;
  environments: {
    sandbox?: StoredGatewayEnvironmentConfig;
    live?: StoredGatewayEnvironmentConfig;
  };
  updatedAt: string;
  updatedBy?: string;
}

export interface SafeGatewayConfigView {
  gatewayId: string;
  scope: PaymentConfigScope;
  scopeId: string | null;
  enabled: boolean;
  mode: PaymentGatewayMode;
  defaultCurrency: string;
  configured: boolean;
  sandboxConfigured: boolean;
  liveConfigured: boolean;
  publicConfig: Record<string, string>;
  maskedSecrets: Record<string, string>;
  configuredSecretKeys: string[];
  hasWebhookSecret: boolean;
  updatedAt: string | null;
}

export interface GatewayCatalogEntryWithConfig extends PaymentGatewayDefinition {
  config: SafeGatewayConfigView;
}

export interface OrchestratedRefund {
  refundId: string;
  transactionId: string;
  tenantId: string;
  gatewayId: string;
  mode: PaymentGatewayMode;
  amountMinor: number;
  amountMajor: string;
  currency: string;
  reason: string;
  status: "succeeded" | "pending";
  idempotencyKey: string;
  requestedBy?: string;
  createdAt: string;
}

export interface OrchestratedTransaction {
  transactionId: string;
  tenantId: string;
  scope: PaymentConfigScope;
  gatewayId: string;
  region: PaymentGatewayRegion;
  providerOrderId: string;
  providerPaymentId: string | null;
  mode: PaymentGatewayMode;
  flow: PaymentFlowType;
  referenceId: string;
  amountMinor: number;
  amountMajor: string;
  refundedMinor: number;
  refundedMajor: string;
  currency: string;
  currencyDecimals: number;
  status: PaymentTransactionStatus;
  idempotencyKey: string;
  checkoutUrl: string;
  customerEmail?: string;
  customerName?: string;
  description?: string;
  simulated: boolean;
  metadata?: Record<string, unknown>;
  refunds: OrchestratedRefund[];
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookDedupRecord {
  deliveryKey: string;
  tenantId: string;
  scope: PaymentConfigScope;
  gatewayId: string;
  idempotencyKey: string;
  eventType: string;
  transactionId: string | null;
  flow: PaymentFlowType | null;
  referenceId: string | null;
  processedAt: string;
}

export interface ListTransactionsFilters {
  gatewayId?: string;
  region?: PaymentGatewayRegion | string;
  status?: PaymentTransactionStatus | string;
  flow?: PaymentFlowType | string;
  currency?: string;
  mode?: PaymentGatewayMode | string;
  limit?: number;
}

export interface PaymentOrchestratorStore {
  getGatewayConfig(
    scope: PaymentConfigScope,
    scopeId: string | null,
    gatewayId: string
  ): Promise<StoredGatewayConfigRecord | null>;
  listGatewayConfigs(
    scope: PaymentConfigScope,
    scopeId: string | null
  ): Promise<StoredGatewayConfigRecord[]>;
  saveGatewayConfig(
    scope: PaymentConfigScope,
    scopeId: string | null,
    gatewayId: string,
    record: StoredGatewayConfigRecord,
    updatedBy?: string
  ): Promise<void>;

  getTransactionByIdempotencyKey(
    tenantId: string,
    idempotencyKey: string
  ): Promise<OrchestratedTransaction | null>;
  getTransactionById(
    tenantId: string,
    transactionId: string
  ): Promise<OrchestratedTransaction | null>;
  getTransactionByProviderOrderId(
    tenantId: string,
    gatewayId: string,
    providerOrderId: string
  ): Promise<OrchestratedTransaction | null>;
  saveTransaction(tx: OrchestratedTransaction): Promise<OrchestratedTransaction>;
  listTransactions(
    tenantId: string,
    filters?: ListTransactionsFilters
  ): Promise<OrchestratedTransaction[]>;

  getProcessedWebhook(
    tenantId: string,
    gatewayId: string,
    deliveryKey: string
  ): Promise<WebhookDedupRecord | null>;
  recordProcessedWebhook(record: WebhookDedupRecord): Promise<void>;
}

// ─── Prisma Store Implementation ──────────────────────────────────────────────

const ORCHESTRATOR_SETTING_GROUP = "payment_orchestrator";
const VAULT_NAMESPACE = "payment_orchestrator";

function gatewaySettingKey(gatewayId: string): string {
  return `payment_orchestrator.gateway.${gatewayId}`;
}

function normalizeScopeId(scope: PaymentConfigScope, scopeId: string | null | undefined): string | null {
  if (scope === "PLATFORM") return null;
  const cleaned = String(scopeId || "").trim();
  if (!cleaned) {
    throw new PaymentOrchestratorError(
      "TENANT_REQUIRED",
      "A valid tenantId is required for TENANT-scoped payment configuration.",
      403
    );
  }
  return cleaned;
}

function vaultSubjectForScope(scope: PaymentConfigScope, scopeId: string | null): string {
  return scope === "PLATFORM" ? "platform" : (scopeId || "platform");
}

function deserializePrismaTransaction(row: any): OrchestratedTransaction {
  const payload = (row?.payload && typeof row.payload === "object" ? row.payload : {}) as Record<string, any>;
  const currency = String(row.currency || payload.currency || "USD").toUpperCase();
  const decimals = getCurrencyDecimals(currency);
  const amountMajor =
    typeof payload.amountMajor === "string"
      ? payload.amountMajor
      : new Decimal(row.amount?.toString?.() ?? row.amount ?? 0).toFixed(decimals);
  const amountMinor =
    typeof payload.amountMinor === "number"
      ? payload.amountMinor
      : new Decimal(amountMajor).mul(new Decimal(10).pow(decimals)).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  const refundedMinor = typeof payload.refundedMinor === "number" ? payload.refundedMinor : 0;
  const refundedMajor = fromMinorUnits(refundedMinor, currency);
  const gw = getGatewayDefinition(row.provider);

  return {
    transactionId: String(payload.transactionId || row.id),
    tenantId: String(row.tenantId),
    scope: (payload.scope as PaymentConfigScope) || "TENANT",
    gatewayId: String(row.provider),
    region: (payload.region as PaymentGatewayRegion) || gw?.region || "europe_na",
    providerOrderId: String(row.providerOrderId),
    providerPaymentId: row.providerPaymentId ? String(row.providerPaymentId) : null,
    mode: (payload.mode as PaymentGatewayMode) || "sandbox",
    flow: (payload.flow as PaymentFlowType) || "invoice",
    referenceId: String(payload.referenceId || row.providerOrderId),
    amountMinor,
    amountMajor,
    refundedMinor,
    refundedMajor,
    currency,
    currencyDecimals: decimals,
    status: (row.status as PaymentTransactionStatus) || "pending",
    idempotencyKey: String(payload.idempotencyKey || row.providerOrderId),
    checkoutUrl: String(payload.checkoutUrl || ""),
    customerEmail: typeof payload.customerEmail === "string" ? payload.customerEmail : undefined,
    customerName: typeof payload.customerName === "string" ? payload.customerName : undefined,
    description: typeof payload.description === "string" ? payload.description : undefined,
    simulated: Boolean(payload.simulated),
    metadata: payload.metadata && typeof payload.metadata === "object" ? payload.metadata : undefined,
    refunds: Array.isArray(payload.refunds) ? payload.refunds : [],
    verifiedAt: row.verifiedAt ? new Date(row.verifiedAt).toISOString() : null,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export class PrismaPaymentOrchestratorStore implements PaymentOrchestratorStore {
  async getGatewayConfig(
    scope: PaymentConfigScope,
    scopeId: string | null,
    gatewayId: string
  ): Promise<StoredGatewayConfigRecord | null> {
    const row = await db.setting.findFirst({
      where: {
        scope,
        scopeId,
        group: ORCHESTRATOR_SETTING_GROUP,
        key: gatewaySettingKey(gatewayId),
      },
    });
    if (!row?.valueJson || typeof row.valueJson !== "object") return null;
    return row.valueJson as unknown as StoredGatewayConfigRecord;
  }

  async listGatewayConfigs(
    scope: PaymentConfigScope,
    scopeId: string | null
  ): Promise<StoredGatewayConfigRecord[]> {
    const rows = await db.setting.findMany({
      where: {
        scope,
        scopeId,
        group: ORCHESTRATOR_SETTING_GROUP,
      },
    });
    const configs: StoredGatewayConfigRecord[] = [];
    for (const row of rows) {
      if (row.valueJson && typeof row.valueJson === "object" && (row.valueJson as any).gatewayId) {
        configs.push(row.valueJson as unknown as StoredGatewayConfigRecord);
      }
    }
    return configs;
  }

  async saveGatewayConfig(
    scope: PaymentConfigScope,
    scopeId: string | null,
    gatewayId: string,
    record: StoredGatewayConfigRecord,
    updatedBy?: string
  ): Promise<void> {
    const key = gatewaySettingKey(gatewayId);
    const existing = await db.setting.findFirst({
      where: {
        scope,
        scopeId,
        key,
      },
    });
    if (existing) {
      await db.setting.update({
        where: { id: existing.id },
        data: {
          group: ORCHESTRATOR_SETTING_GROUP,
          valueJson: record as any,
          valueType: "json",
          isSecret: true,
          version: (existing.version || 1) + 1,
          updatedBy: updatedBy ? updatedBy.slice(0, 36) : null,
        },
      });
    } else {
      await db.setting.create({
        data: {
          scope,
          scopeId,
          group: ORCHESTRATOR_SETTING_GROUP,
          key,
          valueJson: record as any,
          valueType: "json",
          isSecret: true,
          version: 1,
          updatedBy: updatedBy ? updatedBy.slice(0, 36) : null,
        },
      });
    }
  }

  async getTransactionByIdempotencyKey(
    tenantId: string,
    idempotencyKey: string
  ): Promise<OrchestratedTransaction | null> {
    const rows = await db.paymentGatewayTransaction.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 250,
    });
    for (const row of rows) {
      const payload = (row.payload && typeof row.payload === "object" ? row.payload : {}) as Record<string, any>;
      if (payload.idempotencyKey === idempotencyKey) {
        return deserializePrismaTransaction(row);
      }
    }
    return null;
  }

  async getTransactionById(
    tenantId: string,
    transactionId: string
  ): Promise<OrchestratedTransaction | null> {
    const byId = await db.paymentGatewayTransaction.findFirst({
      where: { tenantId, id: transactionId },
    });
    if (byId) return deserializePrismaTransaction(byId);

    const rows = await db.paymentGatewayTransaction.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 250,
    });
    for (const row of rows) {
      const payload = (row.payload && typeof row.payload === "object" ? row.payload : {}) as Record<string, any>;
      if (payload.transactionId === transactionId || row.providerOrderId === transactionId) {
        return deserializePrismaTransaction(row);
      }
    }
    return null;
  }

  async getTransactionByProviderOrderId(
    tenantId: string,
    gatewayId: string,
    providerOrderId: string
  ): Promise<OrchestratedTransaction | null> {
    const row = await db.paymentGatewayTransaction.findFirst({
      where: {
        tenantId,
        provider: gatewayId,
        providerOrderId,
      },
    });
    return row ? deserializePrismaTransaction(row) : null;
  }

  async saveTransaction(tx: OrchestratedTransaction): Promise<OrchestratedTransaction> {
    const payload = {
      transactionId: tx.transactionId,
      scope: tx.scope,
      region: tx.region,
      mode: tx.mode,
      flow: tx.flow,
      referenceId: tx.referenceId,
      amountMinor: tx.amountMinor,
      amountMajor: tx.amountMajor,
      refundedMinor: tx.refundedMinor,
      refundedMajor: tx.refundedMajor,
      currency: tx.currency,
      currencyDecimals: tx.currencyDecimals,
      idempotencyKey: tx.idempotencyKey,
      checkoutUrl: tx.checkoutUrl,
      customerEmail: tx.customerEmail,
      customerName: tx.customerName,
      description: tx.description,
      simulated: tx.simulated,
      metadata: tx.metadata,
      refunds: tx.refunds,
    };

    const row = await db.paymentGatewayTransaction.upsert({
      where: {
        tenantId_provider_providerOrderId: {
          tenantId: tx.tenantId,
          provider: tx.gatewayId,
          providerOrderId: tx.providerOrderId,
        },
      },
      create: {
        id: tx.transactionId,
        tenantId: tx.tenantId,
        provider: tx.gatewayId,
        providerOrderId: tx.providerOrderId,
        providerPaymentId: tx.providerPaymentId,
        amount: tx.amountMajor,
        currency: tx.currency,
        status: tx.status,
        method: tx.flow,
        verifiedAt: tx.verifiedAt ? new Date(tx.verifiedAt) : null,
        payload: payload as any,
      },
      update: {
        providerPaymentId: tx.providerPaymentId ?? undefined,
        status: tx.status,
        verifiedAt: tx.verifiedAt ? new Date(tx.verifiedAt) : undefined,
        payload: payload as any,
      },
    });
    return deserializePrismaTransaction(row);
  }

  async listTransactions(
    tenantId: string,
    filters?: ListTransactionsFilters
  ): Promise<OrchestratedTransaction[]> {
    const limit = Math.min(Math.max(1, Number(filters?.limit || 50)), 200);
    const where: Record<string, any> = { tenantId };
    if (filters?.gatewayId) where.provider = String(filters.gatewayId).trim().toLowerCase();
    if (filters?.status) where.status = String(filters.status).trim().toLowerCase();
    if (filters?.currency) where.currency = String(filters.currency).trim().toUpperCase();

    const rows = await db.paymentGatewayTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return rows
      .map(deserializePrismaTransaction)
      .filter((tx) => {
        if (filters?.region && tx.region !== filters.region) return false;
        if (filters?.flow && tx.flow !== filters.flow) return false;
        if (filters?.mode && tx.mode !== filters.mode) return false;
        return true;
      });
  }

  async getProcessedWebhook(
    tenantId: string,
    gatewayId: string,
    deliveryKey: string
  ): Promise<WebhookDedupRecord | null> {
    const row = await db.paymentWebhookEvent.findUnique({
      where: { deliveryKey },
    });
    if (!row) return null;
    if (row.tenantId && row.tenantId !== tenantId) return null;
    if (row.provider !== gatewayId) return null;
    const payload = (row.payload && typeof row.payload === "object" ? row.payload : {}) as Record<string, any>;
    return {
      deliveryKey: row.deliveryKey,
      tenantId: row.tenantId || tenantId,
      scope: (payload._scope as PaymentConfigScope) || "TENANT",
      gatewayId: row.provider,
      idempotencyKey: String(payload._idempotencyKey || row.deliveryKey),
      eventType: row.eventType,
      transactionId: typeof payload._transactionId === "string" ? payload._transactionId : null,
      flow: (payload._flow as PaymentFlowType) || null,
      referenceId: typeof payload._referenceId === "string" ? payload._referenceId : null,
      processedAt: row.receivedAt ? new Date(row.receivedAt).toISOString() : new Date().toISOString(),
    };
  }

  async recordProcessedWebhook(record: WebhookDedupRecord): Promise<void> {
    await db.paymentWebhookEvent.create({
      data: {
        tenantId: record.scope === "PLATFORM" ? null : record.tenantId,
        provider: record.gatewayId,
        deliveryKey: record.deliveryKey,
        eventType: record.eventType.slice(0, 100),
        signatureOk: true,
        payload: {
          _scope: record.scope,
          _idempotencyKey: record.idempotencyKey,
          _transactionId: record.transactionId,
          _flow: record.flow,
          _referenceId: record.referenceId,
          _processedAt: record.processedAt,
        } as any,
      },
    });
  }
}

// ─── Deterministic In-Memory Store (for Unit & Integration Tests) ─────────────

export class InMemoryPaymentOrchestratorStore implements PaymentOrchestratorStore {
  public readonly configs = new Map<string, StoredGatewayConfigRecord>();
  public readonly transactions = new Map<string, OrchestratedTransaction>();
  public readonly webhooks = new Map<string, WebhookDedupRecord>();

  private configMapKey(scope: PaymentConfigScope, scopeId: string | null, gatewayId: string): string {
    return `${scope}:${scopeId ?? "platform"}:${gatewayId}`;
  }

  async getGatewayConfig(
    scope: PaymentConfigScope,
    scopeId: string | null,
    gatewayId: string
  ): Promise<StoredGatewayConfigRecord | null> {
    const rec = this.configs.get(this.configMapKey(scope, scopeId, gatewayId));
    return rec ? structuredClone(rec) : null;
  }

  async listGatewayConfigs(
    scope: PaymentConfigScope,
    scopeId: string | null
  ): Promise<StoredGatewayConfigRecord[]> {
    const prefix = `${scope}:${scopeId ?? "platform"}:`;
    const list: StoredGatewayConfigRecord[] = [];
    for (const [k, v] of this.configs.entries()) {
      if (k.startsWith(prefix)) list.push(structuredClone(v));
    }
    return list;
  }

  async saveGatewayConfig(
    scope: PaymentConfigScope,
    scopeId: string | null,
    gatewayId: string,
    record: StoredGatewayConfigRecord
  ): Promise<void> {
    this.configs.set(this.configMapKey(scope, scopeId, gatewayId), structuredClone(record));
  }

  async getTransactionByIdempotencyKey(
    tenantId: string,
    idempotencyKey: string
  ): Promise<OrchestratedTransaction | null> {
    for (const tx of this.transactions.values()) {
      if (tx.tenantId === tenantId && tx.idempotencyKey === idempotencyKey) {
        return structuredClone(tx);
      }
    }
    return null;
  }

  async getTransactionById(
    tenantId: string,
    transactionId: string
  ): Promise<OrchestratedTransaction | null> {
    const direct = this.transactions.get(transactionId);
    if (direct && direct.tenantId === tenantId) return structuredClone(direct);
    for (const tx of this.transactions.values()) {
      if (
        tx.tenantId === tenantId &&
        (tx.transactionId === transactionId || tx.providerOrderId === transactionId)
      ) {
        return structuredClone(tx);
      }
    }
    return null;
  }

  async getTransactionByProviderOrderId(
    tenantId: string,
    gatewayId: string,
    providerOrderId: string
  ): Promise<OrchestratedTransaction | null> {
    for (const tx of this.transactions.values()) {
      if (
        tx.tenantId === tenantId &&
        tx.gatewayId === gatewayId &&
        tx.providerOrderId === providerOrderId
      ) {
        return structuredClone(tx);
      }
    }
    return null;
  }

  async saveTransaction(tx: OrchestratedTransaction): Promise<OrchestratedTransaction> {
    const cloned = structuredClone(tx);
    this.transactions.set(cloned.transactionId, cloned);
    return structuredClone(cloned);
  }

  async listTransactions(
    tenantId: string,
    filters?: ListTransactionsFilters
  ): Promise<OrchestratedTransaction[]> {
    const limit = Math.min(Math.max(1, Number(filters?.limit || 50)), 200);
    return Array.from(this.transactions.values())
      .filter((tx) => {
        if (tx.tenantId !== tenantId) return false;
        if (filters?.gatewayId && tx.gatewayId !== filters.gatewayId.toLowerCase()) return false;
        if (filters?.region && tx.region !== filters.region) return false;
        if (filters?.status && tx.status !== filters.status) return false;
        if (filters?.flow && tx.flow !== filters.flow) return false;
        if (filters?.currency && tx.currency !== filters.currency.toUpperCase()) return false;
        if (filters?.mode && tx.mode !== filters.mode) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((tx) => structuredClone(tx));
  }

  async getProcessedWebhook(
    tenantId: string,
    gatewayId: string,
    deliveryKey: string
  ): Promise<WebhookDedupRecord | null> {
    const rec = this.webhooks.get(deliveryKey);
    if (!rec) return null;
    if (rec.tenantId !== tenantId || rec.gatewayId !== gatewayId) return null;
    return structuredClone(rec);
  }

  async recordProcessedWebhook(record: WebhookDedupRecord): Promise<void> {
    this.webhooks.set(record.deliveryKey, structuredClone(record));
  }

  clear(): void {
    this.configs.clear();
    this.transactions.clear();
    this.webhooks.clear();
  }
}

// ─── Service Operation Types ──────────────────────────────────────────────────

export interface SaveGatewayConfigInput {
  scope?: PaymentConfigScope;
  tenantId?: string | null;
  gatewayId: string;
  mode?: PaymentGatewayMode | string;
  enabled?: boolean;
  defaultCurrency?: string;
  credentials?: Record<string, unknown>;
  clearSecrets?: boolean;
  updatedBy?: string;
  ssrfOptions?: SsrfGuardOptions;
  store?: PaymentOrchestratorStore;
}

export interface CreateCheckoutIntentInput {
  tenantId: string;
  scope?: PaymentConfigScope;
  gatewayId: string;
  amount: number | string;
  currency: string;
  flow?: PaymentFlowType | string;
  referenceId: string;
  idempotencyKey?: string;
  customerEmail?: string;
  customerName?: string;
  description?: string;
  returnUrl?: string;
  cancelUrl?: string;
  callbackUrl?: string;
  simulate?: boolean;
  roundCinetPayXof?: boolean;
  metadata?: Record<string, unknown>;
  ssrfOptions?: SsrfGuardOptions;
  store?: PaymentOrchestratorStore;
}

export interface CheckoutIntentResult {
  transactionId: string;
  providerOrderId: string;
  gatewayId: string;
  gatewayName: string;
  region: PaymentGatewayRegion;
  mode: PaymentGatewayMode;
  flow: PaymentFlowType;
  referenceId: string;
  amountMinor: number;
  amountMajor: string;
  currency: string;
  currencyDecimals: number;
  idempotencyKey: string;
  idempotentReplay: boolean;
  simulated: boolean;
  status: PaymentTransactionStatus;
  checkoutUrl: string;
  createdAt: string;
}

export interface ProcessInboundWebhookInput {
  tenantId: string;
  scope?: PaymentConfigScope;
  gatewayId: string;
  rawBody: string | Buffer;
  signature: string;
  parsedPayload?: Record<string, unknown>;
  eventType?: string;
  idempotencyKey?: string;
  mode?: PaymentGatewayMode;
  store?: PaymentOrchestratorStore;
}

export interface ProcessInboundWebhookResult {
  processed: boolean;
  duplicate: boolean;
  status: "processed" | "already_processed";
  gatewayId: string;
  mode: PaymentGatewayMode;
  eventType: string;
  idempotencyKey: string;
  deliveryKey: string;
  transactionId: string | null;
  transactionStatus: PaymentTransactionStatus | null;
  postingTarget: {
    flow: PaymentFlowType;
    referenceId: string;
    postedOnce: boolean;
  } | null;
  processedAt: string;
}

export interface CreateRefundInput {
  tenantId: string;
  scope?: PaymentConfigScope;
  transactionId: string;
  amount?: number | string;
  reason?: string;
  idempotencyKey?: string;
  requestedBy?: string;
  ssrfOptions?: SsrfGuardOptions;
  store?: PaymentOrchestratorStore;
}

export interface CreateRefundResult {
  duplicate: boolean;
  refund: OrchestratedRefund;
  transaction: OrchestratedTransaction;
}

export interface TransactionsListResult {
  transactions: OrchestratedTransaction[];
  summary: {
    totalCount: number;
    capturedCount: number;
    pendingCount: number;
    refundedCount: number;
    failedCount: number;
    totalsByCurrency: Record<
      string,
      { capturedMajor: string; refundedMajor: string; count: number }
    >;
  };
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

function isMaskedPlaceholder(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  return (
    trimmed.includes("****") ||
    trimmed.includes("••••") ||
    trimmed === "[REDACTED]"
  );
}

function normalizeMode(rawMode: unknown): PaymentGatewayMode {
  if (rawMode === undefined || rawMode === null || rawMode === "") return "sandbox";
  const m = String(rawMode).trim().toLowerCase();
  if (m === "sandbox" || m === "live") return m;
  throw new PaymentOrchestratorError(
    "INVALID_GATEWAY_MODE",
    `Invalid gateway mode '${String(rawMode)}'. Expected 'sandbox' or 'live'.`,
    400
  );
}

function normalizeFlow(rawFlow: unknown): PaymentFlowType {
  if (rawFlow === undefined || rawFlow === null || rawFlow === "") return "invoice";
  const flow = String(rawFlow).trim().toLowerCase() as PaymentFlowType;
  if (!(ALL_PAYMENT_FLOWS as readonly string[]).includes(flow)) {
    throw new PaymentOrchestratorError(
      "INVALID_PAYMENT_FLOW",
      `Unsupported payment flow '${String(rawFlow)}'. Allowed flows: ${ALL_PAYMENT_FLOWS.join(", ")}.`,
      400
    );
  }
  return flow;
}

function enforceModeKeyPrefixes(
  gateway: PaymentGatewayDefinition,
  mode: PaymentGatewayMode,
  values: Record<string, string>
): void {
  const sandboxPrefixes = gateway.sandboxKeyPrefixes || [];
  const livePrefixes = gateway.liveKeyPrefixes || [];

  for (const [key, rawVal] of Object.entries(values)) {
    const val = String(rawVal || "").trim();
    if (!val) continue;

    const matchesSandbox = sandboxPrefixes.some((p) => val.startsWith(p));
    const matchesLive = livePrefixes.some((p) => val.startsWith(p));

    if (mode === "sandbox" && matchesLive && !matchesSandbox) {
      throw new PaymentOrchestratorError(
        "LIVE_CREDENTIALS_IN_SANDBOX_MODE",
        `Live ${gateway.name} credential detected in '${key}' while gateway mode is 'sandbox'. Live keys are strictly isolated from sandbox mode.`,
        400,
        { gatewayId: gateway.id, field: key, mode }
      );
    }

    if (mode === "live" && matchesSandbox && !matchesLive) {
      throw new PaymentOrchestratorError(
        "SANDBOX_CREDENTIALS_IN_LIVE_MODE",
        `Sandbox/test ${gateway.name} credential detected in '${key}' while gateway mode is 'live'. Sandbox keys are strictly isolated from live mode.`,
        400,
        { gatewayId: gateway.id, field: key, mode }
      );
    }
  }
}

function isEnvironmentConfigured(
  gateway: PaymentGatewayDefinition,
  envCfg: StoredGatewayEnvironmentConfig | undefined
): boolean {
  if (!envCfg) return false;
  for (const field of gateway.requiredFields) {
    if (!field.required) continue;
    if (field.secret) {
      if (!envCfg.configuredSecretKeys.includes(field.key)) return false;
    } else {
      const val = envCfg.publicConfig[field.key];
      if (!val || !val.trim()) return false;
    }
  }
  return true;
}

function toSafeConfigView(
  gateway: PaymentGatewayDefinition,
  scope: PaymentConfigScope,
  scopeId: string | null,
  stored: StoredGatewayConfigRecord | null
): SafeGatewayConfigView {
  const mode: PaymentGatewayMode = stored?.activeMode || "sandbox";
  const activeEnv = stored?.environments?.[mode];
  const sandboxConfigured = isEnvironmentConfigured(gateway, stored?.environments?.sandbox);
  const liveConfigured = isEnvironmentConfigured(gateway, stored?.environments?.live);
  const configured = mode === "live" ? liveConfigured : sandboxConfigured;

  const webhookFieldKeys = gateway.requiredFields
    .filter((f) => f.isWebhookSecret)
    .map((f) => f.key);
  const hasWebhookSecret = Boolean(
    activeEnv &&
      webhookFieldKeys.some((k) => activeEnv.configuredSecretKeys.includes(k))
  );

  // Strip any accidental secret fields from publicConfig defensively
  const allowedPublicKeys = new Set(
    gateway.requiredFields.filter((f) => !f.secret).map((f) => f.key)
  );
  const safePublicConfig: Record<string, string> = {};
  if (activeEnv?.publicConfig) {
    for (const [k, v] of Object.entries(activeEnv.publicConfig)) {
      if (allowedPublicKeys.has(k) && typeof v === "string") {
        safePublicConfig[k] = v;
      }
    }
  }

  return {
    gatewayId: gateway.id,
    scope,
    scopeId,
    enabled: Boolean(stored?.enabled),
    mode,
    defaultCurrency: stored?.defaultCurrency || gateway.defaultCurrency,
    configured,
    sandboxConfigured,
    liveConfigured,
    publicConfig: safePublicConfig,
    maskedSecrets: activeEnv?.maskedSecrets ? { ...activeEnv.maskedSecrets } : {},
    configuredSecretKeys: activeEnv?.configuredSecretKeys ? [...activeEnv.configuredSecretKeys] : [],
    hasWebhookSecret,
    updatedAt: stored?.updatedAt || null,
  };
}

function extractWebhookSigningSecret(
  gateway: PaymentGatewayDefinition,
  decryptedSecrets: Record<string, string>
): string {
  // Prefer explicit webhookSecret override if present, else gateway's declared isWebhookSecret fields
  const explicitOverride = decryptedSecrets.webhookSecret;
  if (typeof explicitOverride === "string" && explicitOverride.trim().length > 0) {
    return explicitOverride.trim();
  }
  for (const field of gateway.requiredFields) {
    if (field.isWebhookSecret) {
      const val = decryptedSecrets[field.key];
      if (typeof val === "string" && val.trim().length > 0) {
        return val.trim();
      }
    }
  }
  return "";
}

function resolveWebhookTransactionStatus(eventType: string): PaymentTransactionStatus {
  const normalized = eventType.trim().toLowerCase();
  if (
    normalized.includes("refund") &&
    !normalized.includes("failed")
  ) {
    return normalized.includes("partial") ? "partially_refunded" : "refunded";
  }
  if (
    normalized.includes("fail") ||
    normalized.includes("declin") ||
    normalized.includes("cancel") ||
    normalized.includes("void") ||
    normalized.includes("expired")
  ) {
    return "failed";
  }
  if (
    normalized.includes("captur") ||
    normalized.includes("paid") ||
    normalized.includes("succeed") ||
    normalized.includes("success") ||
    normalized.includes("complete") ||
    normalized.includes("settled") ||
    normalized.includes("authoris") ||
    normalized.includes("authoriz")
  ) {
    return "captured";
  }
  return "pending";
}

// ─── Main PaymentOrchestratorService ──────────────────────────────────────────

let activeDefaultStore: PaymentOrchestratorStore = new PrismaPaymentOrchestratorStore();

export class PaymentOrchestratorService {
  /**
   * Injects a custom store (e.g., `InMemoryPaymentOrchestratorStore`) as the default store.
   */
  static setStore(store: PaymentOrchestratorStore): void {
    activeDefaultStore = store;
  }

  /**
   * Restores the default Prisma-backed production store.
   */
  static resetStore(): void {
    activeDefaultStore = new PrismaPaymentOrchestratorStore();
  }

  private static resolveStore(override?: PaymentOrchestratorStore): PaymentOrchestratorStore {
    return override ?? activeDefaultStore;
  }

  /**
   * Returns static metadata for all 60 registered payment gateways, optionally filtered.
   */
  static getCatalog(filters?: {
    region?: string;
    currency?: string;
    flow?: string;
    search?: string;
  }): PaymentGatewayDefinition[] {
    return listGatewayDefinitions(filters);
  }

  /**
   * Returns region breakdown counts across the 60-gateway catalog.
   */
  static getRegionSummary(): Array<{
    region: PaymentGatewayRegion;
    label: string;
    count: number;
  }> {
    return PAYMENT_GATEWAY_REGIONS.map((region) => ({
      region,
      label: PAYMENT_GATEWAY_REGION_LABELS[region],
      count: PAYMENT_GATEWAY_CATALOG.filter((g) => g.region === region).length,
    }));
  }

  /**
   * Lists gateways merged with strictly masked configuration state for a tenant or platform scope.
   * NEVER exposes decrypted secrets or raw ciphertext envelopes.
   */
  static async listGatewaysForScope(options: {
    scope?: PaymentConfigScope;
    tenantId?: string | null;
    region?: string;
    currency?: string;
    flow?: string;
    search?: string;
    store?: PaymentOrchestratorStore;
  }): Promise<GatewayCatalogEntryWithConfig[]> {
    const scope: PaymentConfigScope = options.scope ?? "TENANT";
    const scopeId = normalizeScopeId(scope, options.tenantId);
    const store = this.resolveStore(options.store);

    const defs = listGatewayDefinitions({
      region: options.region,
      currency: options.currency,
      flow: options.flow,
      search: options.search,
    });
    const storedList = await store.listGatewayConfigs(scope, scopeId);
    const storedById = new Map(storedList.map((r) => [r.gatewayId, r]));

    return defs.map((def) => ({
      ...def,
      config: toSafeConfigView(def, scope, scopeId, storedById.get(def.id) ?? null),
    }));
  }

  /**
   * Reads a single gateway's masked configuration for the given tenant/platform scope.
   */
  static async getGatewayConfig(options: {
    scope?: PaymentConfigScope;
    tenantId?: string | null;
    gatewayId: string;
    store?: PaymentOrchestratorStore;
  }): Promise<SafeGatewayConfigView> {
    const gateway = getGatewayDefinition(options.gatewayId);
    if (!gateway) {
      throw new PaymentOrchestratorError(
        "GATEWAY_NOT_FOUND",
        `Unknown payment gateway '${options.gatewayId}'.`,
        404
      );
    }
    const scope: PaymentConfigScope = options.scope ?? "TENANT";
    const scopeId = normalizeScopeId(scope, options.tenantId);
    const store = this.resolveStore(options.store);
    const stored = await store.getGatewayConfig(scope, scopeId, gateway.id);
    return toSafeConfigView(gateway, scope, scopeId, stored);
  }

  /**
   * Saves gateway configuration with:
   *  - Strict Sandbox / Live credential isolation (separate encrypted environment blobs + prefix guard)
   *  - SSRF validation via SsrfGuardService on all `isCustomUrl: true` fields (PowerTranz, BTCPay, UddoktaPay)
   *  - AES-256-GCM encryption of all secret fields via CredentialVaultService
   *  - Strictly masked response (never returning plaintext secrets)
   */
  static async saveGatewayConfig(input: SaveGatewayConfigInput): Promise<SafeGatewayConfigView> {
    const gateway = getGatewayDefinition(input.gatewayId);
    if (!gateway) {
      throw new PaymentOrchestratorError(
        "GATEWAY_NOT_FOUND",
        `Unknown payment gateway '${input.gatewayId}'.`,
        404
      );
    }

    const scope: PaymentConfigScope = input.scope ?? "TENANT";
    const scopeId = normalizeScopeId(scope, input.tenantId);
    const vaultSubject = vaultSubjectForScope(scope, scopeId);
    const store = this.resolveStore(input.store);

    const mode = normalizeMode(input.mode);
    const existing = await store.getGatewayConfig(scope, scopeId, gateway.id);
    const existingEnv = existing?.environments?.[mode];

    // Decrypt ONLY the same-mode existing secrets so Sandbox and Live never cross-contaminate
    let mergedSecrets: Record<string, string> = {};
    if (!input.clearSecrets && existingEnv?.secretEnvelope) {
      if (CredentialVaultService.isEncryptedEnvelope(existingEnv.secretEnvelope)) {
        mergedSecrets = CredentialVaultService.decryptJson<Record<string, string>>(
          vaultSubject,
          VAULT_NAMESPACE,
          existingEnv.secretEnvelope
        );
      }
    }

    const mergedPublic: Record<string, string> = {
      ...(existingEnv?.publicConfig || {}),
    };

    const incomingCreds =
      input.credentials && typeof input.credentials === "object"
        ? input.credentials
        : {};

    // Process declared credential fields (secret vs public + SSRF validation on custom URLs)
    for (const field of gateway.requiredFields) {
      const hasIncoming = Object.prototype.hasOwnProperty.call(incomingCreds, field.key);
      const rawValue = hasIncoming ? incomingCreds[field.key] : undefined;

      if (field.secret) {
        if (hasIncoming && typeof rawValue === "string") {
          const trimmed = rawValue.trim();
          if (trimmed.length === 0) {
            delete mergedSecrets[field.key];
          } else if (!isMaskedPlaceholder(trimmed)) {
            mergedSecrets[field.key] = trimmed;
          }
        }
      } else {
        if (hasIncoming && typeof rawValue === "string") {
          const trimmed = rawValue.trim();
          if (trimmed.length === 0) {
            delete mergedPublic[field.key];
          } else {
            mergedPublic[field.key] = trimmed;
          }
        }

        if (field.isCustomUrl && mergedPublic[field.key]) {
          // Strict SSRF validation via SsrfGuardService (blocks loopback, RFC-1918, IMDS, http:)
          const safeUrl = await assertSafeOutboundUrl(
            mergedPublic[field.key],
            input.ssrfOptions
          );
          mergedPublic[field.key] = safeUrl.url.replace(/\/+$/, "");
        }
      }
    }

    // Defensive SSRF validation if caller supplied an explicit customBaseUrl even on non-custom gateways
    if (
      typeof incomingCreds.customBaseUrl === "string" &&
      incomingCreds.customBaseUrl.trim().length > 0 &&
      !gateway.requiresCustomBaseUrl
    ) {
      await assertSafeOutboundUrl(incomingCreds.customBaseUrl.trim(), input.ssrfOptions);
    }

    // Enforce Sandbox / Live key-prefix separation across both public & secret fields
    enforceModeKeyPrefixes(gateway, mode, { ...mergedPublic, ...mergedSecrets });

    // Validate currency override if provided
    let defaultCurrency = existing?.defaultCurrency || gateway.defaultCurrency;
    if (input.defaultCurrency !== undefined && String(input.defaultCurrency).trim().length > 0) {
      const requestedCurrency = String(input.defaultCurrency).trim().toUpperCase();
      if (!gateway.supportedCurrencies.includes(requestedCurrency)) {
        throw new PaymentOrchestratorError(
          "UNSUPPORTED_CURRENCY",
          `Currency '${requestedCurrency}' is not supported by ${gateway.name}. Supported: ${gateway.supportedCurrencies.join(", ")}.`,
          400
        );
      }
      defaultCurrency = requestedCurrency;
    }

    const enabled = input.enabled !== undefined ? Boolean(input.enabled) : existing?.enabled ?? false;

    // Validate all required fields when enabling the gateway
    if (enabled) {
      const missingFields: string[] = [];
      for (const field of gateway.requiredFields) {
        if (!field.required) continue;
        const val = field.secret ? mergedSecrets[field.key] : mergedPublic[field.key];
        if (!val || !val.trim()) {
          missingFields.push(field.key);
        }
      }
      if (missingFields.length > 0) {
        throw new PaymentOrchestratorError(
          "MISSING_REQUIRED_CREDENTIALS",
          `Cannot enable ${gateway.name} (${mode} mode): missing required fields: ${missingFields.join(", ")}.`,
          400,
          { gatewayId: gateway.id, mode, missingFields }
        );
      }
    }

    // Build masked views & encrypt secrets via CredentialVaultService (AES-256-GCM + AAD)
    const configuredSecretKeys = Object.keys(mergedSecrets).filter(
      (k) => typeof mergedSecrets[k] === "string" && mergedSecrets[k].length > 0
    );
    const maskedSecrets: Record<string, string> = {};
    for (const key of configuredSecretKeys) {
      maskedSecrets[key] = CredentialVaultService.maskSecret(mergedSecrets[key], {
        preserveKnownPrefix: true,
      });
    }

    const secretEnvelope =
      configuredSecretKeys.length > 0
        ? CredentialVaultService.encryptJson(vaultSubject, VAULT_NAMESPACE, mergedSecrets)
        : null;

    const now = new Date().toISOString();
    const updatedEnv: StoredGatewayEnvironmentConfig = {
      mode,
      publicConfig: mergedPublic,
      secretEnvelope,
      maskedSecrets,
      configuredSecretKeys,
      updatedAt: now,
      updatedBy: input.updatedBy,
    };

    const nextRecord: StoredGatewayConfigRecord = {
      gatewayId: gateway.id,
      scope,
      scopeId,
      enabled,
      activeMode: mode,
      defaultCurrency,
      environments: {
        sandbox: existing?.environments?.sandbox,
        live: existing?.environments?.live,
        [mode]: updatedEnv,
      },
      updatedAt: now,
      updatedBy: input.updatedBy,
    };

    await store.saveGatewayConfig(scope, scopeId, gateway.id, nextRecord, input.updatedBy);
    return toSafeConfigView(gateway, scope, scopeId, nextRecord);
  }

  /**
   * Creates an idempotent checkout intent with exact Decimal.js ISO-4217 minor-unit math,
   * SSRF verification on custom gateway/callback URLs, and Sandbox/Live mode isolation.
   */
  static async createCheckoutIntent(
    input: CreateCheckoutIntentInput
  ): Promise<CheckoutIntentResult> {
    const gateway = getGatewayDefinition(input.gatewayId);
    if (!gateway) {
      throw new PaymentOrchestratorError(
        "GATEWAY_NOT_FOUND",
        `Unknown payment gateway '${input.gatewayId}'.`,
        404
      );
    }

    const tenantId = String(input.tenantId || "").trim();
    if (!tenantId) {
      throw new PaymentOrchestratorError("TENANT_REQUIRED", "Valid tenantId is required.", 403);
    }

    const scope: PaymentConfigScope = input.scope ?? "TENANT";
    const scopeId = normalizeScopeId(scope, tenantId);
    const store = this.resolveStore(input.store);

    const flow = normalizeFlow(input.flow);
    if (!gateway.supportedFlows.includes(flow)) {
      throw new PaymentOrchestratorError(
        "UNSUPPORTED_PAYMENT_FLOW",
        `Gateway ${gateway.name} does not support flow '${flow}'.`,
        400,
        { gatewayId: gateway.id, flow, supportedFlows: gateway.supportedFlows }
      );
    }

    const referenceId = String(input.referenceId || "").trim();
    if (!referenceId) {
      throw new PaymentOrchestratorError(
        "REFERENCE_ID_REQUIRED",
        "A non-empty referenceId (invoice, retainer, booking, plan, or payroll ID) is required.",
        400
      );
    }

    const currency = String(input.currency || gateway.defaultCurrency).trim().toUpperCase();
    if (!gateway.supportedCurrencies.includes(currency)) {
      throw new PaymentOrchestratorError(
        "UNSUPPORTED_CURRENCY",
        `Currency '${currency}' is not supported by ${gateway.name}. Supported: ${gateway.supportedCurrencies.join(", ")}.`,
        400,
        { gatewayId: gateway.id, currency, supportedCurrencies: gateway.supportedCurrencies }
      );
    }

    // Exact ISO-4217 Decimal.js minor-unit conversion + CinetPay XOF multiple-of-5 rule
    const amountMinor = toMinorUnits(input.amount, currency, gateway.id, {
      roundToMultipleOf5: input.roundCinetPayXof,
    });
    const amountMajor = fromMinorUnits(amountMinor, currency);
    const currencyDecimals = getCurrencyDecimals(currency);

    // SSRF-validate any supplied callback/return URLs
    if (input.returnUrl) {
      await assertSafeOutboundUrl(input.returnUrl, input.ssrfOptions);
    }
    if (input.cancelUrl) {
      await assertSafeOutboundUrl(input.cancelUrl, input.ssrfOptions);
    }
    if (input.callbackUrl) {
      await assertSafeOutboundUrl(input.callbackUrl, input.ssrfOptions);
    }

    const idempotencyKey =
      String(input.idempotencyKey || "").trim() ||
      `chk_${crypto.randomBytes(12).toString("hex")}`;

    // Idempotent replay check
    const existingByKey = await store.getTransactionByIdempotencyKey(tenantId, idempotencyKey);
    if (existingByKey) {
      if (
        existingByKey.gatewayId !== gateway.id ||
        existingByKey.currency !== currency ||
        existingByKey.amountMinor !== amountMinor
      ) {
        throw new PaymentOrchestratorError(
          "IDEMPOTENCY_KEY_CONFLICT",
          "Idempotency key was already used with a different gateway, currency, or amount.",
          409
        );
      }
      return {
        transactionId: existingByKey.transactionId,
        providerOrderId: existingByKey.providerOrderId,
        gatewayId: existingByKey.gatewayId,
        gatewayName: gateway.name,
        region: existingByKey.region,
        mode: existingByKey.mode,
        flow: existingByKey.flow,
        referenceId: existingByKey.referenceId,
        amountMinor: existingByKey.amountMinor,
        amountMajor: existingByKey.amountMajor,
        currency: existingByKey.currency,
        currencyDecimals: existingByKey.currencyDecimals,
        idempotencyKey: existingByKey.idempotencyKey,
        idempotentReplay: true,
        simulated: existingByKey.simulated,
        status: existingByKey.status,
        checkoutUrl: existingByKey.checkoutUrl,
        createdAt: existingByKey.createdAt,
      };
    }

    const storedConfig = await store.getGatewayConfig(scope, scopeId, gateway.id);
    const simulated = input.simulate === true;

    let mode: PaymentGatewayMode = storedConfig?.activeMode || "sandbox";
    let baseUrl = mode === "live" ? gateway.liveBaseUrl : gateway.sandboxBaseUrl;

    if (!simulated) {
      if (!storedConfig || !storedConfig.enabled) {
        throw new PaymentOrchestratorError(
          "GATEWAY_NOT_CONFIGURED",
          `Gateway ${gateway.name} is not enabled/configured for this workspace.`,
          400,
          { gatewayId: gateway.id }
        );
      }
      const activeEnv = storedConfig.environments?.[mode];
      if (!isEnvironmentConfigured(gateway, activeEnv)) {
        throw new PaymentOrchestratorError(
          "GATEWAY_MODE_NOT_CONFIGURED",
          `Gateway ${gateway.name} has no complete credentials configured for '${mode}' mode.`,
          400,
          { gatewayId: gateway.id, mode }
        );
      }

      if (gateway.requiresCustomBaseUrl) {
        const customUrl = activeEnv?.publicConfig?.customBaseUrl;
        if (!customUrl) {
          throw new PaymentOrchestratorError(
            "MISSING_CUSTOM_BASE_URL",
            `Gateway ${gateway.name} requires a valid HTTPS customBaseUrl.`,
            400
          );
        }
        // Re-validate customBaseUrl at dispatch time (DNS rebinding defense-in-depth)
        const verifiedUrl = await assertSafeOutboundUrl(customUrl, input.ssrfOptions);
        baseUrl = verifiedUrl.url.replace(/\/+$/, "");
      }
    } else {
      mode = "sandbox";
      baseUrl = gateway.sandboxBaseUrl;
    }

    const now = new Date().toISOString();
    const transactionId = crypto.randomUUID();
    const orderDigest = crypto
      .createHash("sha256")
      .update(`${tenantId}:${gateway.id}:${idempotencyKey}`)
      .digest("hex")
      .slice(0, 20);
    const providerOrderId = `ord_${gateway.id.replace(/[^a-z0-9]/g, "")}_${orderDigest}`;
    const checkoutUrl = `${baseUrl.replace(/\/+$/, "")}/checkout/${providerOrderId}`;

    const txRecord: OrchestratedTransaction = {
      transactionId,
      tenantId,
      scope,
      gatewayId: gateway.id,
      region: gateway.region,
      providerOrderId,
      providerPaymentId: null,
      mode,
      flow,
      referenceId,
      amountMinor,
      amountMajor,
      refundedMinor: 0,
      refundedMajor: fromMinorUnits(0, currency),
      currency,
      currencyDecimals,
      status: simulated ? "simulated" : "pending",
      idempotencyKey,
      checkoutUrl,
      customerEmail: input.customerEmail,
      customerName: input.customerName,
      description: input.description,
      simulated,
      metadata: input.metadata,
      refunds: [],
      verifiedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const saved = await store.saveTransaction(txRecord);

    return {
      transactionId: saved.transactionId,
      providerOrderId: saved.providerOrderId,
      gatewayId: saved.gatewayId,
      gatewayName: gateway.name,
      region: saved.region,
      mode: saved.mode,
      flow: saved.flow,
      referenceId: saved.referenceId,
      amountMinor: saved.amountMinor,
      amountMajor: saved.amountMajor,
      currency: saved.currency,
      currencyDecimals: saved.currencyDecimals,
      idempotencyKey: saved.idempotencyKey,
      idempotentReplay: false,
      simulated: saved.simulated,
      status: saved.status,
      checkoutUrl: saved.checkoutUrl,
      createdAt: saved.createdAt,
    };
  }

  /**
   * Processes an inbound payment gateway webhook with:
   *  1. Cryptographic constant-time HMAC verification via `SsrfGuardService.verifyHmacSignature`
   *     using the tenant/platform's vaulted webhook secret (HTTP 401 on missing/forged signature)
   *  2. Deterministic idempotency deduplication so replayed webhooks return
   *     `{ duplicate: true, status: "already_processed" }` without double-crediting
   *  3. Exact ISO-4217 transaction reconciliation
   */
  static async processInboundWebhook(
    input: ProcessInboundWebhookInput
  ): Promise<ProcessInboundWebhookResult> {
    const gateway = getGatewayDefinition(input.gatewayId);
    if (!gateway) {
      throw new PaymentOrchestratorError(
        "GATEWAY_NOT_FOUND",
        `Unknown payment gateway '${input.gatewayId}'.`,
        404
      );
    }

    const scope: PaymentConfigScope = input.scope ?? "TENANT";
    const scopeId = normalizeScopeId(scope, input.tenantId);
    const vaultSubject = vaultSubjectForScope(scope, scopeId);
    const store = this.resolveStore(input.store);

    const rawBytes = Buffer.isBuffer(input.rawBody)
      ? input.rawBody
      : Buffer.from(String(input.rawBody ?? ""), "utf8");
    if (rawBytes.length === 0) {
      throw new PaymentOrchestratorError(
        "EMPTY_WEBHOOK_BODY",
        "Webhook request body cannot be empty.",
        400
      );
    }

    const storedConfig = await store.getGatewayConfig(scope, scopeId, gateway.id);
    const effectiveMode: PaymentGatewayMode = input.mode ?? storedConfig?.activeMode ?? "sandbox";
    const envCfg = storedConfig?.environments?.[effectiveMode];

    if (!envCfg?.secretEnvelope || !CredentialVaultService.isEncryptedEnvelope(envCfg.secretEnvelope)) {
      throw new PaymentOrchestratorError(
        "WEBHOOK_SECRET_NOT_CONFIGURED",
        `Webhook signing secret is not configured for ${gateway.name} (${effectiveMode} mode).`,
        401
      );
    }

    const decryptedSecrets = CredentialVaultService.decryptJson<Record<string, string>>(
      vaultSubject,
      VAULT_NAMESPACE,
      envCfg.secretEnvelope
    );
    const signingSecret = extractWebhookSigningSecret(gateway, decryptedSecrets);
    if (!signingSecret) {
      throw new PaymentOrchestratorError(
        "WEBHOOK_SECRET_NOT_CONFIGURED",
        `Webhook signing secret is missing for ${gateway.name} (${effectiveMode} mode).`,
        401
      );
    }

    const signature = String(input.signature || "").trim();
    if (!signature) {
      throw new PaymentOrchestratorError(
        "INVALID_WEBHOOK_SIGNATURE",
        `Missing cryptographic webhook signature header (${gateway.webhookSignatureHeader}).`,
        401
      );
    }

    const signatureOk = verifyHmacSignature(
      rawBytes,
      signature,
      signingSecret,
      gateway.webhookAlgorithm
    );
    if (!signatureOk) {
      throw new PaymentOrchestratorError(
        "INVALID_WEBHOOK_SIGNATURE",
        `Cryptographic HMAC-${gateway.webhookAlgorithm.toUpperCase()} signature verification failed for ${gateway.name}.`,
        401
      );
    }

    let payload: Record<string, any> = input.parsedPayload || {};
    if (!input.parsedPayload) {
      try {
        payload = JSON.parse(rawBytes.toString("utf8"));
      } catch {
        throw new PaymentOrchestratorError(
          "INVALID_WEBHOOK_PAYLOAD",
          "Webhook body is not valid JSON.",
          400
        );
      }
    }

    const eventType = String(
      input.eventType || payload.event || payload.eventType || payload.type || "payment.captured"
    ).trim();

    const canonicalIdempotencyKey =
      String(
        input.idempotencyKey ||
          payload.idempotencyKey ||
          payload.eventId ||
          payload.event_id ||
          payload.id ||
          ""
      ).trim() || crypto.createHash("sha256").update(rawBytes).digest("hex");

    const deliveryKey = crypto
      .createHash("sha256")
      .update(`${vaultSubject}:${gateway.id}:${canonicalIdempotencyKey}`)
      .digest("hex");

    // Idempotency dedup check (strictly AFTER valid HMAC signature verification)
    const existingDedup = await store.getProcessedWebhook(vaultSubject, gateway.id, deliveryKey);
    if (existingDedup) {
      return {
        processed: false,
        duplicate: true,
        status: "already_processed",
        gatewayId: gateway.id,
        mode: effectiveMode,
        eventType: existingDedup.eventType,
        idempotencyKey: existingDedup.idempotencyKey,
        deliveryKey,
        transactionId: existingDedup.transactionId,
        transactionStatus: null,
        postingTarget: existingDedup.flow && existingDedup.referenceId
          ? {
              flow: existingDedup.flow,
              referenceId: existingDedup.referenceId,
              postedOnce: false,
            }
          : null,
        processedAt: existingDedup.processedAt,
      };
    }

    // Reconcile matching checkout transaction (or create reconciled entry from signed event)
    const now = new Date().toISOString();
    const targetStatus = resolveWebhookTransactionStatus(eventType);
    const providerOrderId = String(
      payload.providerOrderId || payload.orderId || payload.order_id || ""
    ).trim();
    const providerPaymentId = String(
      payload.providerPaymentId || payload.paymentId || payload.payment_id || ""
    ).trim() || null;

    let tx: OrchestratedTransaction | null = null;
    if (typeof payload.transactionId === "string" && payload.transactionId.trim()) {
      tx = await store.getTransactionById(vaultSubject, payload.transactionId.trim());
    }
    if (!tx && providerOrderId) {
      tx = await store.getTransactionByProviderOrderId(vaultSubject, gateway.id, providerOrderId);
    }

    if (tx) {
      tx.status = targetStatus;
      if (providerPaymentId) tx.providerPaymentId = providerPaymentId;
      if (targetStatus === "captured") tx.verifiedAt = now;
      tx.updatedAt = now;
      tx = await store.saveTransaction(tx);
    } else if (payload.amount !== undefined && payload.currency) {
      const currency = String(payload.currency).trim().toUpperCase();
      const amountMinor = toMinorUnits(payload.amount, currency, gateway.id, {
        roundToMultipleOf5: false,
      });
      const flow = normalizeFlow(payload.flow);
      const referenceId = String(
        payload.referenceId || providerOrderId || canonicalIdempotencyKey
      );
      const orderId = providerOrderId || `wh_${deliveryKey.slice(0, 20)}`;

      tx = await store.saveTransaction({
        transactionId: crypto.randomUUID(),
        tenantId: vaultSubject,
        scope,
        gatewayId: gateway.id,
        region: gateway.region,
        providerOrderId: orderId,
        providerPaymentId,
        mode: effectiveMode,
        flow,
        referenceId,
        amountMinor,
        amountMajor: fromMinorUnits(amountMinor, currency),
        refundedMinor: 0,
        refundedMajor: fromMinorUnits(0, currency),
        currency,
        currencyDecimals: getCurrencyDecimals(currency),
        status: targetStatus,
        idempotencyKey: canonicalIdempotencyKey,
        checkoutUrl: "",
        simulated: false,
        metadata: payload.metadata && typeof payload.metadata === "object" ? payload.metadata : undefined,
        refunds: [],
        verifiedAt: targetStatus === "captured" ? now : null,
        createdAt: now,
        updatedAt: now,
      });
    }

    const postingFlow: PaymentFlowType | null = tx?.flow ?? (payload.flow ? normalizeFlow(payload.flow) : null);
    const postingRef: string | null =
      tx?.referenceId ?? (typeof payload.referenceId === "string" ? payload.referenceId : null);

    await store.recordProcessedWebhook({
      deliveryKey,
      tenantId: vaultSubject,
      scope,
      gatewayId: gateway.id,
      idempotencyKey: canonicalIdempotencyKey,
      eventType,
      transactionId: tx?.transactionId ?? null,
      flow: postingFlow,
      referenceId: postingRef,
      processedAt: now,
    });

    return {
      processed: true,
      duplicate: false,
      status: "processed",
      gatewayId: gateway.id,
      mode: effectiveMode,
      eventType,
      idempotencyKey: canonicalIdempotencyKey,
      deliveryKey,
      transactionId: tx?.transactionId ?? null,
      transactionStatus: tx?.status ?? null,
      postingTarget:
        postingFlow && postingRef
          ? {
              flow: postingFlow,
              referenceId: postingRef,
              postedOnce: targetStatus === "captured",
            }
          : null,
      processedAt: now,
    };
  }

  /**
   * Executes a full or partial idempotent refund with exact Decimal.js minor-unit math.
   */
  static async createRefund(input: CreateRefundInput): Promise<CreateRefundResult> {
    const tenantId = String(input.tenantId || "").trim();
    if (!tenantId) {
      throw new PaymentOrchestratorError("TENANT_REQUIRED", "Valid tenantId is required.", 403);
    }

    const store = this.resolveStore(input.store);
    const tx = await store.getTransactionById(tenantId, input.transactionId);
    if (!tx) {
      throw new PaymentOrchestratorError(
        "TRANSACTION_NOT_FOUND",
        `Payment transaction '${input.transactionId}' not found for this workspace.`,
        404
      );
    }

    const gateway = getGatewayDefinition(tx.gatewayId);
    if (!gateway) {
      throw new PaymentOrchestratorError(
        "GATEWAY_NOT_FOUND",
        `Unknown payment gateway '${tx.gatewayId}'.`,
        404
      );
    }
    if (!gateway.supportsRefunds) {
      throw new PaymentOrchestratorError(
        "REFUNDS_NOT_SUPPORTED",
        `Gateway ${gateway.name} does not support programmatic refunds.`,
        400
      );
    }

    const idempotencyKey =
      String(input.idempotencyKey || "").trim() ||
      `ref_${crypto.randomBytes(12).toString("hex")}`;

    // Idempotent refund replay check
    const existingRefund = tx.refunds.find((r) => r.idempotencyKey === idempotencyKey);
    if (existingRefund) {
      return {
        duplicate: true,
        refund: existingRefund,
        transaction: tx,
      };
    }

    if (tx.status !== "captured" && tx.status !== "partially_refunded") {
      throw new PaymentOrchestratorError(
        "TRANSACTION_NOT_REFUNDABLE",
        `Transaction '${tx.transactionId}' in status '${tx.status}' cannot be refunded.`,
        400
      );
    }

    const remainingMinor = tx.amountMinor - tx.refundedMinor;
    if (remainingMinor <= 0) {
      throw new PaymentOrchestratorError(
        "TRANSACTION_ALREADY_REFUNDED",
        "Transaction has already been fully refunded.",
        400
      );
    }

    const refundMinor =
      input.amount !== undefined && input.amount !== null && String(input.amount).trim() !== ""
        ? toMinorUnits(input.amount, tx.currency, tx.gatewayId)
        : remainingMinor;

    if (refundMinor <= 0 || refundMinor > remainingMinor) {
      throw new PaymentOrchestratorError(
        "REFUND_EXCEEDS_CAPTURED_AMOUNT",
        `Refund amount (${fromMinorUnits(refundMinor, tx.currency)} ${tx.currency}) exceeds remaining refundable balance (${fromMinorUnits(remainingMinor, tx.currency)} ${tx.currency}).`,
        400
      );
    }

    // Defense-in-depth SSRF verification for custom-URL gateways on refund dispatch
    if (gateway.requiresCustomBaseUrl) {
      const scope = input.scope ?? tx.scope ?? "TENANT";
      const scopeId = normalizeScopeId(scope, tenantId);
      const cfg = await store.getGatewayConfig(scope, scopeId, gateway.id);
      const customUrl = cfg?.environments?.[tx.mode]?.publicConfig?.customBaseUrl;
      if (customUrl) {
        await assertSafeOutboundUrl(customUrl, input.ssrfOptions);
      }
    }

    const now = new Date().toISOString();
    const refundRecord: OrchestratedRefund = {
      refundId: `ref_${crypto.randomUUID().slice(0, 18)}`,
      transactionId: tx.transactionId,
      tenantId,
      gatewayId: tx.gatewayId,
      mode: tx.mode,
      amountMinor: refundMinor,
      amountMajor: fromMinorUnits(refundMinor, tx.currency),
      currency: tx.currency,
      reason: String(input.reason || "Customer requested refund").trim(),
      status: "succeeded",
      idempotencyKey,
      requestedBy: input.requestedBy,
      createdAt: now,
    };

    tx.refundedMinor += refundMinor;
    tx.refundedMajor = fromMinorUnits(tx.refundedMinor, tx.currency);
    tx.status = tx.refundedMinor >= tx.amountMinor ? "refunded" : "partially_refunded";
    tx.refunds = [...tx.refunds, refundRecord];
    tx.updatedAt = now;

    const updatedTx = await store.saveTransaction(tx);

    return {
      duplicate: false,
      refund: refundRecord,
      transaction: updatedTx,
    };
  }

  /**
   * Lists orchestrated payment transactions for a tenant with exact Decimal.js per-currency rollups.
   */
  static async listTransactions(
    tenantId: string,
    filters?: ListTransactionsFilters,
    storeOverride?: PaymentOrchestratorStore
  ): Promise<TransactionsListResult> {
    const cleanTenantId = String(tenantId || "").trim();
    if (!cleanTenantId) {
      throw new PaymentOrchestratorError("TENANT_REQUIRED", "Valid tenantId is required.", 403);
    }

    const store = this.resolveStore(storeOverride);
    const transactions = await store.listTransactions(cleanTenantId, filters);

    let capturedCount = 0;
    let pendingCount = 0;
    let refundedCount = 0;
    let failedCount = 0;

    const currencyAccum = new Map<
      string,
      { capturedMinor: number; refundedMinor: number; count: number }
    >();

    for (const tx of transactions) {
      if (tx.status === "captured") capturedCount += 1;
      else if (tx.status === "pending" || tx.status === "simulated") pendingCount += 1;
      else if (tx.status === "refunded" || tx.status === "partially_refunded") refundedCount += 1;
      else if (tx.status === "failed") failedCount += 1;

      const cur = tx.currency;
      const acc = currencyAccum.get(cur) || { capturedMinor: 0, refundedMinor: 0, count: 0 };
      acc.count += 1;
      if (
        tx.status === "captured" ||
        tx.status === "partially_refunded" ||
        tx.status === "refunded"
      ) {
        acc.capturedMinor += tx.amountMinor;
      }
      acc.refundedMinor += tx.refundedMinor;
      currencyAccum.set(cur, acc);
    }

    const totalsByCurrency: Record<
      string,
      { capturedMajor: string; refundedMajor: string; count: number }
    > = {};
    for (const [currency, acc] of currencyAccum.entries()) {
      totalsByCurrency[currency] = {
        capturedMajor: fromMinorUnits(acc.capturedMinor, currency),
        refundedMajor: fromMinorUnits(acc.refundedMinor, currency),
        count: acc.count,
      };
    }

    return {
      transactions,
      summary: {
        totalCount: transactions.length,
        capturedCount,
        pendingCount,
        refundedCount,
        failedCount,
        totalsByCurrency,
      },
    };
  }
}

export { SsrfGuardError };
