"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = exports.getMissingRequiredEnvNames = exports.isOriginAllowed = exports.app = void 0;
/**
 * Decoupled Express application entrypoint for Supertest/Vitest integration tests (CHK-13.06).
 * Importing `app` with `NODE_ENV=test` never binds an HTTP port or launches background workers.
 */
if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = "test";
}
var index_1 = require("./index");
Object.defineProperty(exports, "app", { enumerable: true, get: function () { return index_1.app; } });
Object.defineProperty(exports, "isOriginAllowed", { enumerable: true, get: function () { return index_1.isOriginAllowed; } });
Object.defineProperty(exports, "getMissingRequiredEnvNames", { enumerable: true, get: function () { return index_1.getMissingRequiredEnvNames; } });
var index_2 = require("./index");
Object.defineProperty(exports, "default", { enumerable: true, get: function () { return __importDefault(index_2).default; } });
