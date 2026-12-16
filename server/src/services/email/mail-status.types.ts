export type MailOAuthProvider = "google" | "zoho" | "microsoft" | "yahoo";
export type ZohoMailRegion = "com" | "in" | "eu" | "com.au" | "jp";

export type MailAccountStatus =
  | "CONNECTED"
  | "SYNCING"
  | "SYNC_FAILED"
  | "AUTH_EXPIRED"
  | "REAUTH_REQUIRED"
  | "DISCONNECTED"
  | "NOT_CONFIGURED"
  | "CONNECTION_FAILED";

export type MailAuthMode =
  | "PASSWORD"
  | "MICROSOFT_GRAPH"
  | "GOOGLE_XOAUTH2"
  | "ZOHO_OAUTH"
  | "YAHOO_XOAUTH2";

export interface OAuthMailSecretPayload {
  v: 1;
  provider: MailOAuthProvider;
  zohoRegion?: ZohoMailRegion;
  zohoAccountId?: string;
  authority?: string;
  scope?: string;
  subjectId?: string;
  verifiedEmail?: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
}

export interface PlatformOAuthCredentials {
  enabled: boolean;
  configured: boolean;
  ready: boolean;
  secretUnreadable: boolean;
  clientId: string;
  clientSecret: string;
  microsoftTenantId: string;
  microsoftMailTenantId: string;
  zohoRegion: ZohoMailRegion;
}

export interface MicrosoftGraphDiagnosticError {
  status: number;
  errorCode: string;
  message: string;
  requestUrl: string;
  requestId?: string;
  clientRequestId?: string;
  timestamp: string;
  diagnostics?: string;
  wwwAuthenticate?: string;
  classification: Extract<MailAccountStatus, "REAUTH_REQUIRED" | "AUTH_EXPIRED" | "SYNC_FAILED">;
  requiresReauth: boolean;
  authExpired: boolean;
}

export interface DecodedGraphTokenMeta {
  isJwt: boolean;
  aud?: string;
  iss?: string;
  tid?: string;
  oid?: string;
  sub?: string;
  upn?: string;
  uniqueName?: string;
  email?: string;
  scp: string[];
  roles: string[];
  appid?: string;
  expIso?: string;
  expMs?: number;
  isAudienceValid: boolean;
  hasMailReadScope: boolean;
  hasMailSendScope: boolean;
  isExtGuestUpn: boolean;
}

export function redactSensitiveText(input: string): string {
  if (!input || typeof input !== "string") return "";
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/Zoho-oauthtoken\s+[A-Za-z0-9\-._~+/]+=*/gi, "Zoho-oauthtoken [REDACTED]")
    .replace(/((?:access_token|refresh_token|client_secret|id_token|password|code)["':=\s]+)[^\s"&,}]+/gi, "$1[REDACTED]")
    .trim();
}
