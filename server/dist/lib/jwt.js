"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getJwtExpiresIn = getJwtExpiresIn;
exports.getJwtExpiresInMs = getJwtExpiresInMs;
exports.generateToken = generateToken;
exports.issueHybridSessionToken = issueHybridSessionToken;
exports.generateMonolithicPqcToken = generateMonolithicPqcToken;
exports.verifyToken = verifyToken;
exports.generateMfaToken = generateMfaToken;
exports.verifyMfaToken = verifyMfaToken;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const crypto_1 = __importDefault(require("crypto"));
const crypto_config_1 = require("./crypto-config");
const pqc_crypto_1 = require("./pqc-crypto");
function getJwtExpiresIn() {
    return process.env.JWT_EXPIRES_IN || "1h";
}
function getJwtExpiresInMs() {
    return parseExpiresInSeconds(getJwtExpiresIn()) * 1000;
}
function parseExpiresInSeconds(spec) {
    const match = /^(\d+)([smhd])?$/i.exec(spec.trim());
    if (!match)
        return 7 * 24 * 60 * 60;
    const val = Number(match[1]);
    const unit = (match[2] || "s").toLowerCase();
    switch (unit) {
        case "m":
            return val * 60;
        case "h":
            return val * 3600;
        case "d":
            return val * 86400;
        default:
            return val;
    }
}
function generateToken(payload) {
    const activePqc = (0, pqc_crypto_1.getActivePqcKeyRing)();
    const enrichedPayload = {
        ...payload,
        jti: payload.jti || crypto_1.default.randomUUID(),
        pqcAlg: payload.pqcAlg || "ML-DSA-65",
        pqcKid: payload.pqcKid || activePqc.keyId,
    };
    return jsonwebtoken_1.default.sign(enrichedPayload, (0, crypto_config_1.getJwtSecret)(), {
        algorithm: "HS256",
        expiresIn: getJwtExpiresIn(),
    });
}
function issueHybridSessionToken(payload) {
    const token = generateToken(payload);
    const pqcProof = (0, pqc_crypto_1.signJwtWithPqc)(token);
    return {
        token,
        pqcProof,
        protocol: "HYBRID-PQC-AUTH-V1",
    };
}
function generateMonolithicPqcToken(payload) {
    const ttlSeconds = parseExpiresInSeconds(getJwtExpiresIn());
    return (0, pqc_crypto_1.signMonolithicHybridJwt)({
        ...payload,
        jti: payload.jti || crypto_1.default.randomUUID(),
    }, ttlSeconds);
}
function verifyToken(token) {
    if (token.includes("~")) {
        return (0, pqc_crypto_1.verifyMonolithicHybridJwt)(token);
    }
    return jsonwebtoken_1.default.verify(token, (0, crypto_config_1.getJwtSecret)(), {
        algorithms: ["HS256"],
    });
}
function generateMfaToken(input) {
    const payload = {
        ...input,
        purpose: "2fa-login",
        method: input.method || "email",
    };
    return jsonwebtoken_1.default.sign(payload, (0, crypto_config_1.getJwtSecret)(), {
        algorithm: "HS256",
        expiresIn: "10m",
    });
}
function verifyMfaToken(token) {
    const decoded = jsonwebtoken_1.default.verify(token, (0, crypto_config_1.getJwtSecret)(), {
        algorithms: ["HS256"],
    });
    if (decoded.purpose !== "2fa-login" || !decoded.userId) {
        throw new Error("Invalid MFA verification token");
    }
    return decoded;
}
