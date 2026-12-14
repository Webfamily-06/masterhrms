"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FiscalEinvoiceService = exports.FiscalEinvoiceError = exports.UUID_REGEX = exports.ISO_COUNTRY_REGEX = exports.ISO_CURRENCY_REGEX = exports.GENERIC_VAT_REGEX = exports.EU_VAT_REGEX = exports.SAUDI_VAT_REGEX = exports.EU_PEPPOL_PROFILE_ID = exports.EU_EN16931_CUSTOMIZATION_ID = exports.ZATCA_GENESIS_PIH = exports.ZATCA_REPORTING_PROFILE_ID = void 0;
exports.escapeXml = escapeXml;
const crypto_1 = __importDefault(require("crypto"));
const decimal_js_1 = __importDefault(require("decimal.js"));
exports.ZATCA_REPORTING_PROFILE_ID = "reporting:1.0";
exports.ZATCA_GENESIS_PIH = Buffer.from(crypto_1.default.createHash("sha256").update("0").digest("hex"), "utf8").toString("base64");
exports.EU_EN16931_CUSTOMIZATION_ID = "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0";
exports.EU_PEPPOL_PROFILE_ID = "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0";
exports.SAUDI_VAT_REGEX = /^3\d{13}3$/;
exports.EU_VAT_REGEX = /^(AT|BE|BG|CY|CZ|DE|DK|EE|EL|ES|FI|FR|HR|HU|IE|IT|LT|LU|LV|MT|NL|PL|PT|RO|SE|SI|SK|XI)[A-Z0-9]{2,15}$/;
exports.GENERIC_VAT_REGEX = /^[A-Z]{2}[A-Z0-9]{2,15}$/;
exports.ISO_CURRENCY_REGEX = /^[A-Z]{3}$/;
exports.ISO_COUNTRY_REGEX = /^[A-Z]{2}$/;
exports.UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECONCILIATION_TOLERANCE = new decimal_js_1.default("0.01");
const ZERO = new decimal_js_1.default(0);
const HUNDRED = new decimal_js_1.default(100);
class FiscalEinvoiceError extends Error {
    statusCode;
    code;
    errors;
    constructor(message, statusCode = 422, code = "FISCAL_EINVOICE_ERROR", errors) {
        super(message);
        this.name = "FiscalEinvoiceError";
        this.statusCode = statusCode;
        this.code = code;
        this.errors = errors;
    }
}
exports.FiscalEinvoiceError = FiscalEinvoiceError;
const COUNTRY_NAME_TO_ISO2 = {
    "saudi arabia": "SA",
    ksa: "SA",
    "kingdom of saudi arabia": "SA",
    germany: "DE",
    deutschland: "DE",
    france: "FR",
    netherlands: "NL",
    "the netherlands": "NL",
    italy: "IT",
    spain: "ES",
    belgium: "BE",
    austria: "AT",
    ireland: "IE",
    poland: "PL",
    sweden: "SE",
    denmark: "DK",
    finland: "FI",
    portugal: "PT",
    greece: "GR",
    czechia: "CZ",
    "czech republic": "CZ",
    romania: "RO",
    hungary: "HU",
    bulgaria: "BG",
    croatia: "HR",
    cyprus: "CY",
    estonia: "EE",
    latvia: "LV",
    lithuania: "LT",
    luxembourg: "LU",
    malta: "MT",
    slovakia: "SK",
    slovenia: "SI",
    india: "IN",
    "united kingdom": "GB",
    uk: "GB",
    "united states": "US",
    usa: "US",
    "united arab emirates": "AE",
    uae: "AE",
};
const UNIT_CODE_MAP = {
    pcs: "C62",
    pc: "C62",
    piece: "C62",
    pieces: "C62",
    unit: "C62",
    units: "C62",
    ea: "C62",
    each: "C62",
    hr: "HUR",
    hrs: "HUR",
    hour: "HUR",
    hours: "HUR",
    day: "DAY",
    days: "DAY",
    mon: "MON",
    month: "MON",
    months: "MON",
    kg: "KGM",
    kgs: "KGM",
    g: "GRM",
    gm: "GRM",
    gram: "GRM",
    l: "LTR",
    ltr: "LTR",
    liter: "LTR",
    litre: "LTR",
    m: "MTR",
    meter: "MTR",
    metre: "MTR",
    box: "XBX",
    boxes: "XBX",
    service: "E48",
};
/**
 * Strictly escapes XML 1.0 special characters (&, <, >, ", ') and strips illegal XML control bytes.
 */
function escapeXml(value) {
    if (value === null || value === undefined)
        return "";
    const cleaned = String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
    return cleaned
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}
function parseDecimal(value) {
    if (value === null || value === undefined || value === "")
        return null;
    if (value instanceof decimal_js_1.default) {
        return value.isFinite() ? value : null;
    }
    if (typeof value === "number") {
        if (!Number.isFinite(value))
            return null;
        return new decimal_js_1.default(value);
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed)
            return null;
        try {
            const dec = new decimal_js_1.default(trimmed);
            return dec.isFinite() ? dec : null;
        }
        catch {
            return null;
        }
    }
    // Support Prisma.Decimal-like objects via toString()
    if (typeof value === "object" && typeof value.toString === "function") {
        try {
            const str = value.toString().trim();
            if (!str || str === "[object Object]")
                return null;
            const dec = new decimal_js_1.default(str);
            return dec.isFinite() ? dec : null;
        }
        catch {
            return null;
        }
    }
    return null;
}
function roundMoney(value) {
    return value.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
}
function formatMoney(value) {
    return roundMoney(value).toFixed(2);
}
function normalizeUnitCode(unit) {
    const raw = (unit || "").trim();
    if (!raw)
        return "C62";
    const mapped = UNIT_CODE_MAP[raw.toLowerCase()];
    if (mapped)
        return mapped;
    if (/^[A-Z0-9]{2,3}$/.test(raw))
        return raw;
    return "C62";
}
function parseDateParts(input, explicitTime) {
    if (!input)
        return null;
    if (input instanceof Date) {
        if (Number.isNaN(input.getTime()))
            return null;
        const iso = input.toISOString();
        const dateStr = iso.slice(0, 10);
        const timeStr = explicitTime && /^\d{2}:\d{2}:\d{2}/.test(explicitTime)
            ? explicitTime.slice(0, 8)
            : iso.slice(11, 19);
        return {
            dateStr,
            timeStr,
            isoTimestamp: `${dateStr}T${timeStr}Z`,
        };
    }
    const trimmed = String(input).trim();
    if (!trimmed)
        return null;
    // Accept exact YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        const parsed = new Date(`${trimmed}T00:00:00Z`);
        if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
            return null;
        }
        const timeStr = explicitTime && /^\d{2}:\d{2}:\d{2}/.test(explicitTime)
            ? explicitTime.slice(0, 8)
            : "00:00:00";
        return {
            dateStr: trimmed,
            timeStr,
            isoTimestamp: `${trimmed}T${timeStr}Z`,
        };
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime()))
        return null;
    const iso = parsed.toISOString();
    const dateStr = iso.slice(0, 10);
    const timeStr = explicitTime && /^\d{2}:\d{2}:\d{2}/.test(explicitTime)
        ? explicitTime.slice(0, 8)
        : iso.slice(11, 19);
    return {
        dateStr,
        timeStr,
        isoTimestamp: `${dateStr}T${timeStr}Z`,
    };
}
function buildTaxGroups(lines) {
    const map = new Map();
    for (const line of lines) {
        const key = `${line.taxCategoryCode}:${line.taxRate.toFixed(2)}`;
        const existing = map.get(key);
        if (existing) {
            existing.taxableAmount = existing.taxableAmount.plus(line.lineExtensionAmount);
            existing.taxAmount = existing.taxAmount.plus(line.taxAmount);
        }
        else {
            map.set(key, {
                categoryCode: line.taxCategoryCode,
                rate: line.taxRate,
                taxableAmount: line.lineExtensionAmount,
                taxAmount: line.taxAmount,
            });
        }
    }
    return Array.from(map.values());
}
class FiscalEinvoiceService {
    /**
     * XML-escapes dynamic text and attribute values to prevent XML injection.
     */
    static escapeXml(value) {
        return escapeXml(value);
    }
    /**
     * Validates Saudi Arabia's 15-digit ZATCA VAT registration number (3xxxxxxxxxxxxx3).
     */
    static isValidSaudiVatNumber(vatNumber) {
        const normalized = String(vatNumber || "").replace(/\s+/g, "");
        return exports.SAUDI_VAT_REGEX.test(normalized);
    }
    /**
     * Validates EU Member State VAT registration number format (2-letter EU prefix + 2-15 alphanumerics).
     */
    static isValidEuVatNumber(vatNumber) {
        const normalized = String(vatNumber || "").replace(/\s+/g, "").toUpperCase();
        return exports.EU_VAT_REGEX.test(normalized);
    }
    /**
     * Resolves a country name or ISO alpha-2 code into an uppercase ISO 3166-1 alpha-2 code.
     */
    static normalizeCountryCode(country, fallback = "SA") {
        const trimmed = String(country || "").trim();
        if (!trimmed)
            return fallback;
        const upper = trimmed.toUpperCase();
        if (exports.ISO_COUNTRY_REGEX.test(upper))
            return upper;
        const mapped = COUNTRY_NAME_TO_ISO2[trimmed.toLowerCase()];
        return mapped || fallback;
    }
    /**
     * Computes a Base64-encoded SHA-256 digest over canonical UTF-8 XML bytes.
     */
    static computeInvoiceHashBase64(canonicalXml) {
        return crypto_1.default.createHash("sha256").update(canonicalXml, "utf8").digest("base64");
    }
    /**
     * Encodes ZATCA Phase-1 (Tags 1–5) and Phase-2 (Tag 6 XML SHA-256 hash) binary TLV payload to Base64.
     * Uses UTF-8 byte length for each TLV field so Arabic & English seller names encode cleanly.
     */
    static encodeZatcaTlvBase64(input) {
        const sellerName = String(input.sellerName || "").trim();
        const vatRegistrationNumber = String(input.vatRegistrationNumber || "").replace(/\s+/g, "");
        const timestampIso = String(input.timestampIso || "").trim();
        const invoiceTotalDec = parseDecimal(input.invoiceTotal);
        const vatTotalDec = parseDecimal(input.vatTotal);
        if (!sellerName) {
            throw new FiscalEinvoiceError("ZATCA TLV Tag 1 (sellerName) is required", 422, "ZATCA_TLV_INVALID");
        }
        if (!vatRegistrationNumber) {
            throw new FiscalEinvoiceError("ZATCA TLV Tag 2 (vatRegistrationNumber) is required", 422, "ZATCA_TLV_INVALID");
        }
        if (!timestampIso) {
            throw new FiscalEinvoiceError("ZATCA TLV Tag 3 (timestampIso) is required", 422, "ZATCA_TLV_INVALID");
        }
        if (!invoiceTotalDec) {
            throw new FiscalEinvoiceError("ZATCA TLV Tag 4 (invoiceTotal) must be a valid decimal amount", 422, "ZATCA_TLV_INVALID");
        }
        if (!vatTotalDec) {
            throw new FiscalEinvoiceError("ZATCA TLV Tag 5 (vatTotal) must be a valid decimal amount", 422, "ZATCA_TLV_INVALID");
        }
        const entries = [
            [1, sellerName],
            [2, vatRegistrationNumber],
            [3, timestampIso],
            [4, formatMoney(invoiceTotalDec)],
            [5, formatMoney(vatTotalDec)],
        ];
        if (input.xmlHashBase64 !== undefined && String(input.xmlHashBase64).trim().length > 0) {
            entries.push([6, String(input.xmlHashBase64).trim()]);
        }
        const chunks = [];
        for (const [tag, value] of entries) {
            const valBuf = Buffer.from(value, "utf8");
            if (valBuf.length > 255) {
                throw new FiscalEinvoiceError(`ZATCA TLV Tag ${tag} exceeds maximum 255-byte UTF-8 length (${valBuf.length} bytes)`, 422, "ZATCA_TLV_LENGTH_EXCEEDED");
            }
            chunks.push(Buffer.from([tag, valBuf.length]), valBuf);
        }
        return Buffer.concat(chunks).toString("base64");
    }
    /**
     * Decodes a ZATCA Phase-1/2 Base64 binary TLV QR payload back into structured tags (Tags 1–6+).
     */
    static decodeZatcaTlvBase64(tlvBase64) {
        const trimmed = String(tlvBase64 || "").trim();
        if (!trimmed) {
            throw new FiscalEinvoiceError("ZATCA TLV Base64 payload is empty", 422, "ZATCA_TLV_DECODE_FAILED");
        }
        const buf = Buffer.from(trimmed, "base64");
        if (buf.length < 2) {
            throw new FiscalEinvoiceError("ZATCA TLV payload is truncated or invalid", 422, "ZATCA_TLV_DECODE_FAILED");
        }
        const tags = {};
        let offset = 0;
        while (offset < buf.length) {
            if (offset + 2 > buf.length) {
                throw new FiscalEinvoiceError(`Malformed ZATCA TLV header at byte offset ${offset}`, 422, "ZATCA_TLV_DECODE_FAILED");
            }
            const tag = buf[offset];
            const length = buf[offset + 1];
            offset += 2;
            if (offset + length > buf.length) {
                throw new FiscalEinvoiceError(`Malformed ZATCA TLV value for tag ${tag}: expected ${length} bytes, ${buf.length - offset} available`, 422, "ZATCA_TLV_DECODE_FAILED");
            }
            const value = buf.subarray(offset, offset + length).toString("utf8");
            tags[tag] = value;
            offset += length;
        }
        return {
            tags,
            sellerName: tags[1] ?? "",
            vatRegistrationNumber: tags[2] ?? "",
            timestampIso: tags[3] ?? "",
            invoiceTotal: tags[4] ?? "",
            vatTotal: tags[5] ?? "",
            ...(tags[6] !== undefined ? { xmlHashBase64: tags[6] } : {}),
            isPhase2: Boolean(tags[6]),
        };
    }
    /**
     * Generates a ZATCA Phase-2 compliant UBL 2.1 XML invoice with UUID, Invoice Counter Value (ICV),
     * Previous Invoice Hash (PIH) chaining, SHA-256 invoice hash, and embedded Phase-2 TLV QR (Tags 1–6).
     */
    static generateZatcaPhase2UblXml(invoice, options) {
        if (!options || !Number.isInteger(options.icv) || options.icv < 1) {
            throw new FiscalEinvoiceError("ZATCA Phase-2 requires a positive integer Invoice Counter Value (icv >= 1)", 422, "ZATCA_INVALID_ICV");
        }
        const invoiceNumber = String(invoice?.invoiceNumber || "").trim();
        if (!invoiceNumber) {
            throw new FiscalEinvoiceError("Invoice number is required for ZATCA XML", 422, "ZATCA_INVALID_INVOICE");
        }
        const sellerName = String(invoice?.seller?.name || "").trim();
        const sellerVat = String(invoice?.seller?.vatId || "").replace(/\s+/g, "");
        const buyerName = String(invoice?.buyer?.name || "").trim();
        if (!sellerName) {
            throw new FiscalEinvoiceError("Seller name is required for ZATCA XML", 422, "ZATCA_INVALID_SELLER");
        }
        if (!sellerVat) {
            throw new FiscalEinvoiceError("Seller VAT registration number is required for ZATCA e-invoicing", 422, "ZATCA_SELLER_VAT_MISSING");
        }
        if (!buyerName) {
            throw new FiscalEinvoiceError("Buyer name is required for ZATCA XML", 422, "ZATCA_INVALID_BUYER");
        }
        if (!Array.isArray(invoice.lines) || invoice.lines.length === 0) {
            throw new FiscalEinvoiceError("At least one invoice line is required for ZATCA XML", 422, "ZATCA_NO_LINES");
        }
        const dateParts = parseDateParts(invoice.issueDate, invoice.issueTime);
        if (!dateParts) {
            throw new FiscalEinvoiceError("Valid issueDate is required for ZATCA XML", 422, "ZATCA_INVALID_DATE");
        }
        const currency = String(invoice.currency || "SAR").trim().toUpperCase();
        const warnings = [];
        if (!this.isValidSaudiVatNumber(sellerVat)) {
            warnings.push("Seller VAT registration number does not match Saudi 15-digit ZATCA format (3xxxxxxxxxxxxx3).");
        }
        if (currency !== "SAR") {
            warnings.push(`ZATCA reporting currency is typically SAR (received ${currency}).`);
        }
        const normalizedLines = invoice.lines.map((line, index) => {
            const qty = parseDecimal(line.quantity);
            const unitPrice = parseDecimal(line.unitPrice);
            const discount = parseDecimal(line.discount ?? 0);
            const taxRate = parseDecimal(line.taxRate ?? 0);
            if (!qty || !unitPrice || !discount || !taxRate) {
                throw new FiscalEinvoiceError(`Invalid numeric values on invoice line ${index + 1}`, 422, "ZATCA_INVALID_LINE");
            }
            const computedExt = roundMoney(qty.times(unitPrice).minus(discount));
            const lineExt = line.lineExtensionAmount !== undefined
                ? roundMoney(parseDecimal(line.lineExtensionAmount) ?? computedExt)
                : computedExt;
            const lineTax = line.taxAmount !== undefined
                ? roundMoney(parseDecimal(line.taxAmount) ?? ZERO)
                : roundMoney(lineExt.times(taxRate).dividedBy(HUNDRED));
            const roundingAmount = roundMoney(lineExt.plus(lineTax));
            const taxCategoryCode = line.taxCategoryCode || (taxRate.gt(ZERO) ? "S" : "Z");
            const lineLabel = String(line.name || line.description || `Item ${index + 1}`).trim();
            return {
                id: String(line.id ?? index + 1),
                name: lineLabel,
                description: String(line.description || lineLabel).trim(),
                quantity: qty,
                unitCode: normalizeUnitCode(line.unitCode),
                unitPrice,
                discount,
                taxRate,
                taxCategoryCode,
                lineExtensionAmount: lineExt,
                taxAmount: lineTax,
                roundingAmount,
            };
        });
        const lineExtensionTotal = roundMoney(normalizedLines.reduce((acc, l) => acc.plus(l.lineExtensionAmount), ZERO));
        const allowanceTotal = roundMoney(parseDecimal(invoice.allowanceTotal ?? 0) ?? ZERO);
        const chargeTotal = roundMoney(parseDecimal(invoice.chargeTotal ?? 0) ?? ZERO);
        const taxExclusiveAmount = invoice.taxExclusiveAmount !== undefined
            ? roundMoney(parseDecimal(invoice.taxExclusiveAmount) ?? lineExtensionTotal)
            : roundMoney(lineExtensionTotal.minus(allowanceTotal).plus(chargeTotal));
        const taxGroups = buildTaxGroups(normalizedLines);
        const computedTaxTotal = roundMoney(taxGroups.reduce((acc, g) => acc.plus(g.taxAmount), ZERO));
        const taxTotal = invoice.taxTotal !== undefined
            ? roundMoney(parseDecimal(invoice.taxTotal) ?? computedTaxTotal)
            : computedTaxTotal;
        const taxInclusiveAmount = invoice.taxInclusiveAmount !== undefined
            ? roundMoney(parseDecimal(invoice.taxInclusiveAmount) ?? taxExclusiveAmount.plus(taxTotal))
            : roundMoney(taxExclusiveAmount.plus(taxTotal));
        const prepaidAmount = roundMoney(parseDecimal(invoice.prepaidAmount ?? 0) ?? ZERO);
        const payableAmount = invoice.payableAmount !== undefined
            ? roundMoney(parseDecimal(invoice.payableAmount) ?? taxInclusiveAmount.minus(prepaidAmount))
            : roundMoney(taxInclusiveAmount.minus(prepaidAmount));
        const resolvedUuid = (options.uuid && options.uuid.trim()) ||
            (invoice.uuid && invoice.uuid.trim()) ||
            crypto_1.default.randomUUID();
        const resolvedPih = (options.previousInvoiceHash || "").trim() || exports.ZATCA_GENESIS_PIH;
        const profileId = (options.profileId || exports.ZATCA_REPORTING_PROFILE_ID).trim();
        const invoiceTypeCode = String(invoice.invoiceTypeCode || "388").trim();
        const invoiceSubTypeCode = String(invoice.invoiceSubTypeCode || "0100000").trim();
        const sellerCountry = this.normalizeCountryCode(invoice.seller.countryCode, "SA");
        const buyerCountry = this.normalizeCountryCode(invoice.buyer.countryCode, "SA");
        const buyerVat = String(invoice.buyer.vatId || "").replace(/\s+/g, "");
        const buildXmlDocument = (qrTlvBase64) => {
            const qrBlock = qrTlvBase64
                ? [
                    "  <cac:AdditionalDocumentReference>",
                    "    <cbc:ID>QR</cbc:ID>",
                    "    <cac:Attachment>",
                    `      <cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${escapeXml(qrTlvBase64)}</cbc:EmbeddedDocumentBinaryObject>`,
                    "    </cac:Attachment>",
                    "  </cac:AdditionalDocumentReference>",
                ].join("\n")
                : "";
            const taxSubtotalXml = taxGroups
                .map((group) => [
                "    <cac:TaxSubtotal>",
                `      <cbc:TaxableAmount currencyID="${escapeXml(currency)}">${formatMoney(group.taxableAmount)}</cbc:TaxableAmount>`,
                `      <cbc:TaxAmount currencyID="${escapeXml(currency)}">${formatMoney(group.taxAmount)}</cbc:TaxAmount>`,
                "      <cac:TaxCategory>",
                `        <cbc:ID>${escapeXml(group.categoryCode)}</cbc:ID>`,
                `        <cbc:Percent>${group.rate.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP).toFixed(2)}</cbc:Percent>`,
                "        <cac:TaxScheme>",
                "          <cbc:ID>VAT</cbc:ID>",
                "        </cac:TaxScheme>",
                "      </cac:TaxCategory>",
                "    </cac:TaxSubtotal>",
            ].join("\n"))
                .join("\n");
            const linesXml = normalizedLines
                .map((line) => [
                "  <cac:InvoiceLine>",
                `    <cbc:ID>${escapeXml(line.id)}</cbc:ID>`,
                `    <cbc:InvoicedQuantity unitCode="${escapeXml(line.unitCode)}">${line.quantity.toString()}</cbc:InvoicedQuantity>`,
                `    <cbc:LineExtensionAmount currencyID="${escapeXml(currency)}">${formatMoney(line.lineExtensionAmount)}</cbc:LineExtensionAmount>`,
                "    <cac:TaxTotal>",
                `      <cbc:TaxAmount currencyID="${escapeXml(currency)}">${formatMoney(line.taxAmount)}</cbc:TaxAmount>`,
                `      <cbc:RoundingAmount currencyID="${escapeXml(currency)}">${formatMoney(line.roundingAmount)}</cbc:RoundingAmount>`,
                "    </cac:TaxTotal>",
                "    <cac:Item>",
                `      <cbc:Name>${escapeXml(line.name)}</cbc:Name>`,
                "      <cac:ClassifiedTaxCategory>",
                `        <cbc:ID>${escapeXml(line.taxCategoryCode)}</cbc:ID>`,
                `        <cbc:Percent>${line.taxRate.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP).toFixed(2)}</cbc:Percent>`,
                "        <cac:TaxScheme>",
                "          <cbc:ID>VAT</cbc:ID>",
                "        </cac:TaxScheme>",
                "      </cac:ClassifiedTaxCategory>",
                "    </cac:Item>",
                "    <cac:Price>",
                `      <cbc:PriceAmount currencyID="${escapeXml(currency)}">${formatMoney(line.unitPrice)}</cbc:PriceAmount>`,
                "    </cac:Price>",
                "  </cac:InvoiceLine>",
            ].join("\n"))
                .join("\n");
            const buyerTaxSchemeXml = buyerVat
                ? [
                    "      <cac:PartyTaxScheme>",
                    `        <cbc:CompanyID>${escapeXml(buyerVat)}</cbc:CompanyID>`,
                    "        <cac:TaxScheme>",
                    "          <cbc:ID>VAT</cbc:ID>",
                    "        </cac:TaxScheme>",
                    "      </cac:PartyTaxScheme>",
                ].join("\n")
                : "";
            const noteXml = invoice.note
                ? `  <cbc:Note>${escapeXml(invoice.note)}</cbc:Note>`
                : "";
            const parts = [
                '<?xml version="1.0" encoding="UTF-8"?>',
                '<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">',
                `  <cbc:ProfileID>${escapeXml(profileId)}</cbc:ProfileID>`,
                `  <cbc:ID>${escapeXml(invoiceNumber)}</cbc:ID>`,
                `  <cbc:UUID>${escapeXml(resolvedUuid)}</cbc:UUID>`,
                `  <cbc:IssueDate>${escapeXml(dateParts.dateStr)}</cbc:IssueDate>`,
                `  <cbc:IssueTime>${escapeXml(dateParts.timeStr)}</cbc:IssueTime>`,
                `  <cbc:InvoiceTypeCode name="${escapeXml(invoiceSubTypeCode)}">${escapeXml(invoiceTypeCode)}</cbc:InvoiceTypeCode>`,
                noteXml,
                `  <cbc:DocumentCurrencyCode>${escapeXml(currency)}</cbc:DocumentCurrencyCode>`,
                `  <cbc:TaxCurrencyCode>${escapeXml(currency)}</cbc:TaxCurrencyCode>`,
                "  <cac:AdditionalDocumentReference>",
                "    <cbc:ID>ICV</cbc:ID>",
                `    <cbc:UUID>${options.icv}</cbc:UUID>`,
                "  </cac:AdditionalDocumentReference>",
                "  <cac:AdditionalDocumentReference>",
                "    <cbc:ID>PIH</cbc:ID>",
                "    <cac:Attachment>",
                `      <cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${escapeXml(resolvedPih)}</cbc:EmbeddedDocumentBinaryObject>`,
                "    </cac:Attachment>",
                "  </cac:AdditionalDocumentReference>",
                qrBlock,
                "  <cac:AccountingSupplierParty>",
                "    <cac:Party>",
                ...(invoice.seller.registrationId
                    ? [
                        "      <cac:PartyIdentification>",
                        `        <cbc:ID schemeID="CRN">${escapeXml(invoice.seller.registrationId)}</cbc:ID>`,
                        "      </cac:PartyIdentification>",
                    ]
                    : []),
                "      <cac:PostalAddress>",
                `        <cbc:StreetName>${escapeXml(invoice.seller.street || "Registered Office")}</cbc:StreetName>`,
                ...(invoice.seller.buildingNumber
                    ? [`        <cbc:BuildingNumber>${escapeXml(invoice.seller.buildingNumber)}</cbc:BuildingNumber>`]
                    : []),
                `        <cbc:CityName>${escapeXml(invoice.seller.city || "Riyadh")}</cbc:CityName>`,
                `        <cbc:PostalZone>${escapeXml(invoice.seller.postalCode || "00000")}</cbc:PostalZone>`,
                "        <cac:Country>",
                `          <cbc:IdentificationCode>${escapeXml(sellerCountry)}</cbc:IdentificationCode>`,
                "        </cac:Country>",
                "      </cac:PostalAddress>",
                "      <cac:PartyTaxScheme>",
                `        <cbc:CompanyID>${escapeXml(sellerVat)}</cbc:CompanyID>`,
                "        <cac:TaxScheme>",
                "          <cbc:ID>VAT</cbc:ID>",
                "        </cac:TaxScheme>",
                "      </cac:PartyTaxScheme>",
                "      <cac:PartyLegalEntity>",
                `        <cbc:RegistrationName>${escapeXml(sellerName)}</cbc:RegistrationName>`,
                "      </cac:PartyLegalEntity>",
                "    </cac:Party>",
                "  </cac:AccountingSupplierParty>",
                "  <cac:AccountingCustomerParty>",
                "    <cac:Party>",
                "      <cac:PostalAddress>",
                `        <cbc:StreetName>${escapeXml(invoice.buyer.street || "Customer Address")}</cbc:StreetName>`,
                `        <cbc:CityName>${escapeXml(invoice.buyer.city || "Riyadh")}</cbc:CityName>`,
                `        <cbc:PostalZone>${escapeXml(invoice.buyer.postalCode || "00000")}</cbc:PostalZone>`,
                "        <cac:Country>",
                `          <cbc:IdentificationCode>${escapeXml(buyerCountry)}</cbc:IdentificationCode>`,
                "        </cac:Country>",
                "      </cac:PostalAddress>",
                buyerTaxSchemeXml,
                "      <cac:PartyLegalEntity>",
                `        <cbc:RegistrationName>${escapeXml(buyerName)}</cbc:RegistrationName>`,
                "      </cac:PartyLegalEntity>",
                "    </cac:Party>",
                "  </cac:AccountingCustomerParty>",
                "  <cac:TaxTotal>",
                `    <cbc:TaxAmount currencyID="${escapeXml(currency)}">${formatMoney(taxTotal)}</cbc:TaxAmount>`,
                taxSubtotalXml,
                "  </cac:TaxTotal>",
                "  <cac:LegalMonetaryTotal>",
                `    <cbc:LineExtensionAmount currencyID="${escapeXml(currency)}">${formatMoney(lineExtensionTotal)}</cbc:LineExtensionAmount>`,
                `    <cbc:TaxExclusiveAmount currencyID="${escapeXml(currency)}">${formatMoney(taxExclusiveAmount)}</cbc:TaxExclusiveAmount>`,
                `    <cbc:TaxInclusiveAmount currencyID="${escapeXml(currency)}">${formatMoney(taxInclusiveAmount)}</cbc:TaxInclusiveAmount>`,
                `    <cbc:AllowanceTotalAmount currencyID="${escapeXml(currency)}">${formatMoney(allowanceTotal)}</cbc:AllowanceTotalAmount>`,
                `    <cbc:PrepaidAmount currencyID="${escapeXml(currency)}">${formatMoney(prepaidAmount)}</cbc:PrepaidAmount>`,
                `    <cbc:PayableAmount currencyID="${escapeXml(currency)}">${formatMoney(payableAmount)}</cbc:PayableAmount>`,
                "  </cac:LegalMonetaryTotal>",
                linesXml,
                "</Invoice>",
            ];
            return parts.filter((line) => line !== "").join("\n");
        };
        // Per ZATCA Phase-2 hashing specification, compute SHA-256 over the canonical XML excluding the QR node
        const canonicalUnsignedXml = buildXmlDocument();
        const invoiceHashBase64 = this.computeInvoiceHashBase64(canonicalUnsignedXml);
        const qrTlvBase64 = this.encodeZatcaTlvBase64({
            sellerName,
            vatRegistrationNumber: sellerVat,
            timestampIso: dateParts.isoTimestamp,
            invoiceTotal: taxInclusiveAmount,
            vatTotal: taxTotal,
            xmlHashBase64: invoiceHashBase64,
        });
        const xml = buildXmlDocument(qrTlvBase64);
        return {
            uuid: resolvedUuid,
            icv: options.icv,
            previousInvoiceHash: resolvedPih,
            invoiceHashBase64,
            qrTlvBase64,
            xml,
            warnings,
        };
    }
    /**
     * Validates an invoice against mandatory EU EN-16931 / PEPPOL BIS Billing 3.0 business rules
     * using exact Decimal.js arithmetic (zero floating-point drift).
     */
    static validateEuEn16931Invoice(invoice) {
        const errors = [];
        const warnings = [];
        if (!invoice || typeof invoice !== "object") {
            return {
                valid: false,
                errors: [{ ruleId: "BR-01", field: "invoice", message: "Invoice payload must be an object." }],
                warnings,
                computedTotals: null,
            };
        }
        // BT-1: Invoice Number
        const invoiceNumber = String(invoice.invoiceNumber || "").trim();
        if (!invoiceNumber) {
            errors.push({
                ruleId: "BT-1",
                field: "invoiceNumber",
                message: "Invoice number (BT-1) is mandatory.",
            });
        }
        // BT-2: Issue Date
        const issueDateParts = parseDateParts(invoice.issueDate, invoice.issueTime);
        if (!issueDateParts) {
            errors.push({
                ruleId: "BT-2",
                field: "issueDate",
                message: "Invoice issue date (BT-2) must be a valid ISO date (YYYY-MM-DD).",
            });
        }
        // BT-9: Optional Due Date
        if (invoice.dueDate) {
            const dueDateParts = parseDateParts(invoice.dueDate);
            if (!dueDateParts) {
                errors.push({
                    ruleId: "BT-9",
                    field: "dueDate",
                    message: "Payment due date (BT-9) must be a valid ISO date when provided.",
                });
            }
        }
        // BT-5: ISO 4217 Currency Code
        const currency = String(invoice.currency || "").trim().toUpperCase();
        if (!exports.ISO_CURRENCY_REGEX.test(currency)) {
            errors.push({
                ruleId: "BT-5",
                field: "currency",
                message: "Invoice currency code (BT-5) must be a valid 3-letter ISO 4217 code (e.g. EUR).",
            });
        }
        // BT-27: Seller Name
        const sellerName = String(invoice.seller?.name || "").trim();
        if (!sellerName) {
            errors.push({
                ruleId: "BT-27",
                field: "seller.name",
                message: "Seller legal name (BT-27) is mandatory.",
            });
        }
        // BT-31: Seller EU VAT Identifier
        const sellerVat = String(invoice.seller?.vatId || "").replace(/\s+/g, "").toUpperCase();
        if (!sellerVat) {
            errors.push({
                ruleId: "BT-31",
                field: "seller.vatId",
                message: "Seller EU VAT identifier (BT-31) is mandatory.",
            });
        }
        else if (!this.isValidEuVatNumber(sellerVat)) {
            errors.push({
                ruleId: "BT-31",
                field: "seller.vatId",
                message: `Seller VAT ID '${sellerVat}' does not match a valid EU VAT pattern (e.g. DE123456789, FRXX999999999, NL123456789B01).`,
            });
        }
        // BT-40: Seller Country Code (if provided)
        if (invoice.seller?.countryCode) {
            const sellerCountry = this.normalizeCountryCode(invoice.seller.countryCode, "");
            if (!exports.ISO_COUNTRY_REGEX.test(sellerCountry)) {
                errors.push({
                    ruleId: "BT-40",
                    field: "seller.countryCode",
                    message: "Seller country code (BT-40) must be a valid ISO 3166-1 alpha-2 code.",
                });
            }
        }
        // BT-44: Buyer Name
        const buyerName = String(invoice.buyer?.name || "").trim();
        if (!buyerName) {
            errors.push({
                ruleId: "BT-44",
                field: "buyer.name",
                message: "Buyer legal name (BT-44) is mandatory.",
            });
        }
        // BT-48: Buyer VAT Identifier (optional, validate pattern if supplied)
        if (invoice.buyer?.vatId && String(invoice.buyer.vatId).trim().length > 0) {
            const buyerVat = String(invoice.buyer.vatId).replace(/\s+/g, "").toUpperCase();
            if (!exports.GENERIC_VAT_REGEX.test(buyerVat)) {
                errors.push({
                    ruleId: "BT-48",
                    field: "buyer.vatId",
                    message: `Buyer VAT ID '${buyerVat}' does not match a valid 2-letter country prefix VAT pattern.`,
                });
            }
        }
        if (invoice.buyer?.countryCode) {
            const buyerCountry = this.normalizeCountryCode(invoice.buyer.countryCode, "");
            if (!exports.ISO_COUNTRY_REGEX.test(buyerCountry)) {
                errors.push({
                    ruleId: "BT-55",
                    field: "buyer.countryCode",
                    message: "Buyer country code (BT-55) must be a valid ISO 3166-1 alpha-2 code.",
                });
            }
        }
        // BR-16: At least one invoice line
        if (!Array.isArray(invoice.lines) || invoice.lines.length === 0) {
            errors.push({
                ruleId: "BR-16",
                field: "lines",
                message: "An EU EN-16931 invoice MUST contain at least one invoice line (BG-25).",
            });
            return { valid: false, errors, warnings, computedTotals: null };
        }
        let lineExtensionSum = ZERO;
        const taxGroupsMap = new Map();
        let allLinesNumericValid = true;
        invoice.lines.forEach((line, idx) => {
            const prefix = `lines[${idx}]`;
            const desc = String(line?.description || line?.name || "").trim();
            if (!desc) {
                errors.push({
                    ruleId: "BT-153",
                    field: `${prefix}.description`,
                    message: `Invoice line ${idx + 1} requires an item name or description (BT-153).`,
                });
            }
            const qty = parseDecimal(line?.quantity);
            const unitPrice = parseDecimal(line?.unitPrice);
            const discount = line?.discount !== undefined ? parseDecimal(line.discount) : ZERO;
            const taxRate = parseDecimal(line?.taxRate);
            if (!qty || qty.isZero()) {
                allLinesNumericValid = false;
                errors.push({
                    ruleId: "BT-129",
                    field: `${prefix}.quantity`,
                    message: `Invoice line ${idx + 1} invoiced quantity (BT-129) must be a non-zero number.`,
                });
            }
            if (!unitPrice || unitPrice.lt(ZERO)) {
                allLinesNumericValid = false;
                errors.push({
                    ruleId: "BT-146",
                    field: `${prefix}.unitPrice`,
                    message: `Invoice line ${idx + 1} net unit price (BT-146) must be a non-negative decimal.`,
                });
            }
            if (!discount || discount.lt(ZERO)) {
                allLinesNumericValid = false;
                errors.push({
                    ruleId: "BT-136",
                    field: `${prefix}.discount`,
                    message: `Invoice line ${idx + 1} discount/allowance must be a non-negative decimal.`,
                });
            }
            if (!taxRate || taxRate.lt(ZERO) || taxRate.gt(HUNDRED)) {
                allLinesNumericValid = false;
                errors.push({
                    ruleId: "BT-152",
                    field: `${prefix}.taxRate`,
                    message: `Invoice line ${idx + 1} VAT rate (BT-152) must be between 0 and 100.`,
                });
            }
            if (!qty || !unitPrice || !discount || !taxRate) {
                return;
            }
            const expectedLineExt = roundMoney(qty.times(unitPrice).minus(discount));
            let effectiveLineExt = expectedLineExt;
            if (line.lineExtensionAmount !== undefined) {
                const providedLineExt = parseDecimal(line.lineExtensionAmount);
                if (!providedLineExt) {
                    allLinesNumericValid = false;
                    errors.push({
                        ruleId: "BT-131",
                        field: `${prefix}.lineExtensionAmount`,
                        message: `Invoice line ${idx + 1} lineExtensionAmount must be a valid decimal.`,
                    });
                }
                else {
                    if (providedLineExt.minus(expectedLineExt).abs().gt(RECONCILIATION_TOLERANCE)) {
                        errors.push({
                            ruleId: "BR-CO-04",
                            field: `${prefix}.lineExtensionAmount`,
                            message: `Line ${idx + 1} net amount (${formatMoney(providedLineExt)}) does not match qty * unitPrice - discount (${formatMoney(expectedLineExt)}).`,
                        });
                    }
                    effectiveLineExt = roundMoney(providedLineExt);
                }
            }
            lineExtensionSum = lineExtensionSum.plus(effectiveLineExt);
            const categoryCode = line.taxCategoryCode || (taxRate.gt(ZERO) ? "S" : "Z");
            const groupKey = `${categoryCode}:${taxRate.toFixed(2)}`;
            const existing = taxGroupsMap.get(groupKey) ?? {
                rate: taxRate,
                taxable: ZERO,
                declaredLineTax: ZERO,
                hasDeclaredLineTax: false,
            };
            existing.taxable = existing.taxable.plus(effectiveLineExt);
            if (line.taxAmount !== undefined) {
                const providedLineTax = parseDecimal(line.taxAmount);
                if (!providedLineTax) {
                    allLinesNumericValid = false;
                    errors.push({
                        ruleId: "BT-117",
                        field: `${prefix}.taxAmount`,
                        message: `Invoice line ${idx + 1} taxAmount must be a valid decimal.`,
                    });
                }
                else {
                    const expectedLineTax = roundMoney(effectiveLineExt.times(taxRate).dividedBy(HUNDRED));
                    if (providedLineTax.minus(expectedLineTax).abs().gt(RECONCILIATION_TOLERANCE)) {
                        errors.push({
                            ruleId: "BR-S-08",
                            field: `${prefix}.taxAmount`,
                            message: `Line ${idx + 1} tax amount (${formatMoney(providedLineTax)}) does not match lineExtension * taxRate% (${formatMoney(expectedLineTax)}).`,
                        });
                    }
                    existing.declaredLineTax = existing.declaredLineTax.plus(providedLineTax);
                    existing.hasDeclaredLineTax = true;
                }
            }
            taxGroupsMap.set(groupKey, existing);
        });
        if (!allLinesNumericValid) {
            return { valid: false, errors, warnings, computedTotals: null };
        }
        const allowanceTotal = invoice.allowanceTotal !== undefined ? parseDecimal(invoice.allowanceTotal) : ZERO;
        const chargeTotal = invoice.chargeTotal !== undefined ? parseDecimal(invoice.chargeTotal) : ZERO;
        const prepaidAmount = invoice.prepaidAmount !== undefined ? parseDecimal(invoice.prepaidAmount) : ZERO;
        if (!allowanceTotal || allowanceTotal.lt(ZERO)) {
            errors.push({
                ruleId: "BT-107",
                field: "allowanceTotal",
                message: "Document-level allowanceTotal (BT-107) must be a non-negative decimal.",
            });
        }
        if (!chargeTotal || chargeTotal.lt(ZERO)) {
            errors.push({
                ruleId: "BT-108",
                field: "chargeTotal",
                message: "Document-level chargeTotal (BT-108) must be a non-negative decimal.",
            });
        }
        if (!prepaidAmount || prepaidAmount.lt(ZERO)) {
            errors.push({
                ruleId: "BT-113",
                field: "prepaidAmount",
                message: "Prepaid amount (BT-113) must be a non-negative decimal.",
            });
        }
        const safeAllowance = allowanceTotal && allowanceTotal.gte(ZERO) ? roundMoney(allowanceTotal) : ZERO;
        const safeCharge = chargeTotal && chargeTotal.gte(ZERO) ? roundMoney(chargeTotal) : ZERO;
        const safePrepaid = prepaidAmount && prepaidAmount.gte(ZERO) ? roundMoney(prepaidAmount) : ZERO;
        const expectedTaxExclusive = roundMoney(lineExtensionSum.minus(safeAllowance).plus(safeCharge));
        // BR-CO-10 / BR-CO-13: sum(lineExtensions) - allowanceTotal + chargeTotal === taxExclusiveAmount
        let effectiveTaxExclusive = expectedTaxExclusive;
        if (invoice.taxExclusiveAmount !== undefined) {
            const providedTaxExclusive = parseDecimal(invoice.taxExclusiveAmount);
            if (!providedTaxExclusive) {
                errors.push({
                    ruleId: "BT-109",
                    field: "taxExclusiveAmount",
                    message: "Invoice total without VAT (BT-109) must be a valid decimal.",
                });
            }
            else {
                if (providedTaxExclusive.minus(expectedTaxExclusive).abs().gt(RECONCILIATION_TOLERANCE)) {
                    errors.push({
                        ruleId: "BR-CO-13",
                        field: "taxExclusiveAmount",
                        message: `taxExclusiveAmount (${formatMoney(providedTaxExclusive)}) does not equal sum of line extensions minus allowances plus charges (${formatMoney(expectedTaxExclusive)}) within 0.01 precision.`,
                    });
                }
                effectiveTaxExclusive = roundMoney(providedTaxExclusive);
            }
        }
        // Compute expected VAT total grouped by tax category (EN-16931 BR-CO-14 / BR-S-08)
        let expectedTaxTotal = ZERO;
        for (const grp of taxGroupsMap.values()) {
            expectedTaxTotal = expectedTaxTotal.plus(roundMoney(grp.taxable.times(grp.rate).dividedBy(HUNDRED)));
        }
        expectedTaxTotal = roundMoney(expectedTaxTotal);
        let effectiveTaxTotal = expectedTaxTotal;
        if (invoice.taxTotal !== undefined) {
            const providedTaxTotal = parseDecimal(invoice.taxTotal);
            if (!providedTaxTotal) {
                errors.push({
                    ruleId: "BT-110",
                    field: "taxTotal",
                    message: "Invoice total VAT amount (BT-110) must be a valid decimal.",
                });
            }
            else {
                if (providedTaxTotal.minus(expectedTaxTotal).abs().gt(RECONCILIATION_TOLERANCE)) {
                    errors.push({
                        ruleId: "BR-CO-14",
                        field: "taxTotal",
                        message: `taxTotal (${formatMoney(providedTaxTotal)}) does not match computed VAT category total (${formatMoney(expectedTaxTotal)}) within 0.01 precision.`,
                    });
                }
                effectiveTaxTotal = roundMoney(providedTaxTotal);
            }
        }
        const expectedTaxInclusive = roundMoney(effectiveTaxExclusive.plus(effectiveTaxTotal));
        let effectiveTaxInclusive = expectedTaxInclusive;
        if (invoice.taxInclusiveAmount !== undefined) {
            const providedTaxInclusive = parseDecimal(invoice.taxInclusiveAmount);
            if (!providedTaxInclusive) {
                errors.push({
                    ruleId: "BT-112",
                    field: "taxInclusiveAmount",
                    message: "Invoice total with VAT (BT-112) must be a valid decimal.",
                });
            }
            else {
                if (providedTaxInclusive.minus(expectedTaxInclusive).abs().gt(RECONCILIATION_TOLERANCE)) {
                    errors.push({
                        ruleId: "BR-CO-15",
                        field: "taxInclusiveAmount",
                        message: `taxInclusiveAmount (${formatMoney(providedTaxInclusive)}) does not equal taxExclusiveAmount + taxTotal (${formatMoney(expectedTaxInclusive)}) within 0.01 precision.`,
                    });
                }
                effectiveTaxInclusive = roundMoney(providedTaxInclusive);
            }
        }
        const expectedPayable = roundMoney(effectiveTaxInclusive.minus(safePrepaid));
        let effectivePayable = expectedPayable;
        if (invoice.payableAmount !== undefined) {
            const providedPayable = parseDecimal(invoice.payableAmount);
            if (!providedPayable) {
                errors.push({
                    ruleId: "BT-115",
                    field: "payableAmount",
                    message: "Amount due for payment (BT-115) must be a valid decimal.",
                });
            }
            else {
                if (providedPayable.minus(expectedPayable).abs().gt(RECONCILIATION_TOLERANCE)) {
                    errors.push({
                        ruleId: "BR-CO-16",
                        field: "payableAmount",
                        message: `payableAmount (${formatMoney(providedPayable)}) does not equal taxExclusiveAmount + taxTotal - prepaidAmount (${formatMoney(expectedPayable)}) within 0.01 precision.`,
                    });
                }
                effectivePayable = roundMoney(providedPayable);
            }
        }
        if (!invoice.seller?.electronicAddress) {
            warnings.push({
                ruleId: "PEPPOL-EN16931-R020",
                field: "seller.electronicAddress",
                message: "Seller electronic endpoint address (BT-34) is recommended for PEPPOL network routing.",
            });
        }
        if (!invoice.buyer?.electronicAddress) {
            warnings.push({
                ruleId: "PEPPOL-EN16931-R010",
                field: "buyer.electronicAddress",
                message: "Buyer electronic endpoint address (BT-49) is recommended for PEPPOL network routing.",
            });
        }
        const computedTotals = {
            lineExtensionTotal: formatMoney(lineExtensionSum),
            allowanceTotal: formatMoney(safeAllowance),
            chargeTotal: formatMoney(safeCharge),
            taxExclusiveAmount: formatMoney(effectiveTaxExclusive),
            taxTotal: formatMoney(effectiveTaxTotal),
            taxInclusiveAmount: formatMoney(effectiveTaxInclusive),
            prepaidAmount: formatMoney(safePrepaid),
            payableAmount: formatMoney(effectivePayable),
        };
        return {
            valid: errors.length === 0,
            errors,
            warnings,
            computedTotals,
        };
    }
    /**
     * Validates and emits an EU EN-16931 / PEPPOL BIS Billing 3.0 compliant UBL 2.1 XML invoice.
     * Refuses to emit XML if any mandatory EN-16931 business rule fails.
     */
    static generateEuEn16931UblXml(invoice) {
        const validation = this.validateEuEn16931Invoice(invoice);
        if (!validation.valid || !validation.computedTotals) {
            throw new FiscalEinvoiceError(`EU EN-16931 validation failed with ${validation.errors.length} error(s): ${validation.errors.map((e) => `${e.ruleId}: ${e.message}`).join("; ")}`, 422, "EU_EN16931_VALIDATION_FAILED", validation.errors);
        }
        const totals = validation.computedTotals;
        const invoiceNumber = String(invoice.invoiceNumber).trim();
        const currency = String(invoice.currency).trim().toUpperCase();
        const issueDateParts = parseDateParts(invoice.issueDate, invoice.issueTime);
        const dueDateParts = invoice.dueDate ? parseDateParts(invoice.dueDate) : null;
        const invoiceTypeCode = String(invoice.invoiceTypeCode || "380").trim();
        const buyerReference = String(invoice.buyerReference || invoiceNumber).trim();
        const sellerVat = String(invoice.seller.vatId || "").replace(/\s+/g, "").toUpperCase();
        const sellerCountry = this.normalizeCountryCode(invoice.seller.countryCode, sellerVat.slice(0, 2));
        const buyerVat = String(invoice.buyer.vatId || "").replace(/\s+/g, "").toUpperCase();
        const buyerCountry = this.normalizeCountryCode(invoice.buyer.countryCode, buyerVat.length >= 2 ? buyerVat.slice(0, 2) : sellerCountry);
        const sellerEndpoint = (invoice.seller.electronicAddress || invoice.seller.email || sellerVat).trim();
        const sellerEndpointScheme = (invoice.seller.electronicAddressScheme || (sellerEndpoint.includes("@") ? "EM" : "9930")).trim();
        const buyerEndpoint = (invoice.buyer.electronicAddress || invoice.buyer.email || buyerVat || "").trim();
        const buyerEndpointScheme = (invoice.buyer.electronicAddressScheme || (buyerEndpoint.includes("@") ? "EM" : "9930")).trim();
        const normalizedLines = invoice.lines.map((line, index) => {
            const qty = parseDecimal(line.quantity);
            const unitPrice = parseDecimal(line.unitPrice);
            const discount = parseDecimal(line.discount ?? 0);
            const taxRate = parseDecimal(line.taxRate);
            const computedExt = roundMoney(qty.times(unitPrice).minus(discount));
            const lineExt = line.lineExtensionAmount !== undefined
                ? roundMoney(parseDecimal(line.lineExtensionAmount))
                : computedExt;
            const lineTax = line.taxAmount !== undefined
                ? roundMoney(parseDecimal(line.taxAmount))
                : roundMoney(lineExt.times(taxRate).dividedBy(HUNDRED));
            const taxCategoryCode = line.taxCategoryCode || (taxRate.gt(ZERO) ? "S" : "Z");
            const label = String(line.name || line.description).trim();
            return {
                id: String(line.id ?? index + 1),
                name: label,
                description: String(line.description || label).trim(),
                quantity: qty,
                unitCode: normalizeUnitCode(line.unitCode),
                unitPrice,
                discount,
                taxRate,
                taxCategoryCode,
                lineExtensionAmount: lineExt,
                taxAmount: lineTax,
                roundingAmount: roundMoney(lineExt.plus(lineTax)),
            };
        });
        const taxGroups = buildTaxGroups(normalizedLines);
        const taxSubtotalXml = taxGroups
            .map((group) => [
            "    <cac:TaxSubtotal>",
            `      <cbc:TaxableAmount currencyID="${escapeXml(currency)}">${formatMoney(group.taxableAmount)}</cbc:TaxableAmount>`,
            `      <cbc:TaxAmount currencyID="${escapeXml(currency)}">${formatMoney(roundMoney(group.taxableAmount.times(group.rate).dividedBy(HUNDRED)))}</cbc:TaxAmount>`,
            "      <cac:TaxCategory>",
            `        <cbc:ID>${escapeXml(group.categoryCode)}</cbc:ID>`,
            `        <cbc:Percent>${group.rate.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP).toFixed(2)}</cbc:Percent>`,
            "        <cac:TaxScheme>",
            "          <cbc:ID>VAT</cbc:ID>",
            "        </cac:TaxScheme>",
            "      </cac:TaxCategory>",
            "    </cac:TaxSubtotal>",
        ].join("\n"))
            .join("\n");
        const linesXml = normalizedLines
            .map((line) => [
            "  <cac:InvoiceLine>",
            `    <cbc:ID>${escapeXml(line.id)}</cbc:ID>`,
            `    <cbc:InvoicedQuantity unitCode="${escapeXml(line.unitCode)}">${line.quantity.toString()}</cbc:InvoicedQuantity>`,
            `    <cbc:LineExtensionAmount currencyID="${escapeXml(currency)}">${formatMoney(line.lineExtensionAmount)}</cbc:LineExtensionAmount>`,
            "    <cac:Item>",
            `      <cbc:Description>${escapeXml(line.description)}</cbc:Description>`,
            `      <cbc:Name>${escapeXml(line.name)}</cbc:Name>`,
            "      <cac:ClassifiedTaxCategory>",
            `        <cbc:ID>${escapeXml(line.taxCategoryCode)}</cbc:ID>`,
            `        <cbc:Percent>${line.taxRate.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP).toFixed(2)}</cbc:Percent>`,
            "        <cac:TaxScheme>",
            "          <cbc:ID>VAT</cbc:ID>",
            "        </cac:TaxScheme>",
            "      </cac:ClassifiedTaxCategory>",
            "    </cac:Item>",
            "    <cac:Price>",
            `      <cbc:PriceAmount currencyID="${escapeXml(currency)}">${formatMoney(line.unitPrice)}</cbc:PriceAmount>`,
            "    </cac:Price>",
            "  </cac:InvoiceLine>",
        ].join("\n"))
            .join("\n");
        const paymentMeansXml = invoice.iban || invoice.paymentMeansCode
            ? [
                "  <cac:PaymentMeans>",
                `    <cbc:PaymentMeansCode>${escapeXml(invoice.paymentMeansCode || "30")}</cbc:PaymentMeansCode>`,
                ...(invoice.iban
                    ? [
                        "    <cac:PayeeFinancialAccount>",
                        `      <cbc:ID>${escapeXml(invoice.iban.replace(/\s+/g, ""))}</cbc:ID>`,
                        "    </cac:PayeeFinancialAccount>",
                    ]
                    : []),
                "  </cac:PaymentMeans>",
            ].join("\n")
            : "";
        const buyerEndpointXml = buyerEndpoint
            ? `      <cbc:EndpointID schemeID="${escapeXml(buyerEndpointScheme)}">${escapeXml(buyerEndpoint)}</cbc:EndpointID>`
            : "";
        const buyerTaxSchemeXml = buyerVat
            ? [
                "      <cac:PartyTaxScheme>",
                `        <cbc:CompanyID>${escapeXml(buyerVat)}</cbc:CompanyID>`,
                "        <cac:TaxScheme>",
                "          <cbc:ID>VAT</cbc:ID>",
                "        </cac:TaxScheme>",
                "      </cac:PartyTaxScheme>",
            ].join("\n")
            : "";
        const xmlParts = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">',
            `  <cbc:CustomizationID>${escapeXml(exports.EU_EN16931_CUSTOMIZATION_ID)}</cbc:CustomizationID>`,
            `  <cbc:ProfileID>${escapeXml(exports.EU_PEPPOL_PROFILE_ID)}</cbc:ProfileID>`,
            `  <cbc:ID>${escapeXml(invoiceNumber)}</cbc:ID>`,
            `  <cbc:IssueDate>${escapeXml(issueDateParts.dateStr)}</cbc:IssueDate>`,
            ...(dueDateParts ? [`  <cbc:DueDate>${escapeXml(dueDateParts.dateStr)}</cbc:DueDate>`] : []),
            `  <cbc:InvoiceTypeCode>${escapeXml(invoiceTypeCode)}</cbc:InvoiceTypeCode>`,
            ...(invoice.note ? [`  <cbc:Note>${escapeXml(invoice.note)}</cbc:Note>`] : []),
            `  <cbc:DocumentCurrencyCode>${escapeXml(currency)}</cbc:DocumentCurrencyCode>`,
            `  <cbc:BuyerReference>${escapeXml(buyerReference)}</cbc:BuyerReference>`,
            "  <cac:AccountingSupplierParty>",
            "    <cac:Party>",
            `      <cbc:EndpointID schemeID="${escapeXml(sellerEndpointScheme)}">${escapeXml(sellerEndpoint)}</cbc:EndpointID>`,
            ...(invoice.seller.registrationId
                ? [
                    "      <cac:PartyIdentification>",
                    `        <cbc:ID>${escapeXml(invoice.seller.registrationId)}</cbc:ID>`,
                    "      </cac:PartyIdentification>",
                ]
                : []),
            "      <cac:PartyName>",
            `        <cbc:Name>${escapeXml(invoice.seller.name.trim())}</cbc:Name>`,
            "      </cac:PartyName>",
            "      <cac:PostalAddress>",
            ...(invoice.seller.street ? [`        <cbc:StreetName>${escapeXml(invoice.seller.street)}</cbc:StreetName>`] : []),
            ...(invoice.seller.city ? [`        <cbc:CityName>${escapeXml(invoice.seller.city)}</cbc:CityName>`] : []),
            ...(invoice.seller.postalCode ? [`        <cbc:PostalZone>${escapeXml(invoice.seller.postalCode)}</cbc:PostalZone>`] : []),
            "        <cac:Country>",
            `          <cbc:IdentificationCode>${escapeXml(sellerCountry)}</cbc:IdentificationCode>`,
            "        </cac:Country>",
            "      </cac:PostalAddress>",
            "      <cac:PartyTaxScheme>",
            `        <cbc:CompanyID>${escapeXml(sellerVat)}</cbc:CompanyID>`,
            "        <cac:TaxScheme>",
            "          <cbc:ID>VAT</cbc:ID>",
            "        </cac:TaxScheme>",
            "      </cac:PartyTaxScheme>",
            "      <cac:PartyLegalEntity>",
            `        <cbc:RegistrationName>${escapeXml(invoice.seller.name.trim())}</cbc:RegistrationName>`,
            "      </cac:PartyLegalEntity>",
            "    </cac:Party>",
            "  </cac:AccountingSupplierParty>",
            "  <cac:AccountingCustomerParty>",
            "    <cac:Party>",
            buyerEndpointXml,
            "      <cac:PartyName>",
            `        <cbc:Name>${escapeXml(invoice.buyer.name.trim())}</cbc:Name>`,
            "      </cac:PartyName>",
            "      <cac:PostalAddress>",
            ...(invoice.buyer.street ? [`        <cbc:StreetName>${escapeXml(invoice.buyer.street)}</cbc:StreetName>`] : []),
            ...(invoice.buyer.city ? [`        <cbc:CityName>${escapeXml(invoice.buyer.city)}</cbc:CityName>`] : []),
            ...(invoice.buyer.postalCode ? [`        <cbc:PostalZone>${escapeXml(invoice.buyer.postalCode)}</cbc:PostalZone>`] : []),
            "        <cac:Country>",
            `          <cbc:IdentificationCode>${escapeXml(buyerCountry)}</cbc:IdentificationCode>`,
            "        </cac:Country>",
            "      </cac:PostalAddress>",
            buyerTaxSchemeXml,
            "      <cac:PartyLegalEntity>",
            `        <cbc:RegistrationName>${escapeXml(invoice.buyer.name.trim())}</cbc:RegistrationName>`,
            "      </cac:PartyLegalEntity>",
            "    </cac:Party>",
            "  </cac:AccountingCustomerParty>",
            paymentMeansXml,
            "  <cac:TaxTotal>",
            `    <cbc:TaxAmount currencyID="${escapeXml(currency)}">${totals.taxTotal}</cbc:TaxAmount>`,
            taxSubtotalXml,
            "  </cac:TaxTotal>",
            "  <cac:LegalMonetaryTotal>",
            `    <cbc:LineExtensionAmount currencyID="${escapeXml(currency)}">${totals.lineExtensionTotal}</cbc:LineExtensionAmount>`,
            `    <cbc:TaxExclusiveAmount currencyID="${escapeXml(currency)}">${totals.taxExclusiveAmount}</cbc:TaxExclusiveAmount>`,
            `    <cbc:TaxInclusiveAmount currencyID="${escapeXml(currency)}">${totals.taxInclusiveAmount}</cbc:TaxInclusiveAmount>`,
            ...(new decimal_js_1.default(totals.allowanceTotal).gt(ZERO)
                ? [`    <cbc:AllowanceTotalAmount currencyID="${escapeXml(currency)}">${totals.allowanceTotal}</cbc:AllowanceTotalAmount>`]
                : []),
            ...(new decimal_js_1.default(totals.chargeTotal).gt(ZERO)
                ? [`    <cbc:ChargeTotalAmount currencyID="${escapeXml(currency)}">${totals.chargeTotal}</cbc:ChargeTotalAmount>`]
                : []),
            ...(new decimal_js_1.default(totals.prepaidAmount).gt(ZERO)
                ? [`    <cbc:PrepaidAmount currencyID="${escapeXml(currency)}">${totals.prepaidAmount}</cbc:PrepaidAmount>`]
                : []),
            `    <cbc:PayableAmount currencyID="${escapeXml(currency)}">${totals.payableAmount}</cbc:PayableAmount>`,
            "  </cac:LegalMonetaryTotal>",
            linesXml,
            "</Invoice>",
        ];
        return {
            customizationId: exports.EU_EN16931_CUSTOMIZATION_ID,
            profileId: exports.EU_PEPPOL_PROFILE_ID,
            invoiceNumber,
            currency,
            totals,
            validation,
            xml: xmlParts.filter((line) => line !== "").join("\n"),
        };
    }
}
exports.FiscalEinvoiceService = FiscalEinvoiceService;
