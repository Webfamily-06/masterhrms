"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.redactSensitiveText = redactSensitiveText;
function redactSensitiveText(input) {
    if (!input || typeof input !== "string")
        return "";
    return input
        .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
        .replace(/Zoho-oauthtoken\s+[A-Za-z0-9\-._~+/]+=*/gi, "Zoho-oauthtoken [REDACTED]")
        .replace(/((?:access_token|refresh_token|client_secret|id_token|password|code)["':=\s]+)[^\s"&,}]+/gi, "$1[REDACTED]")
        .trim();
}
