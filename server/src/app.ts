/**
 * Decoupled Express application entrypoint for Supertest/Vitest integration tests (CHK-13.06).
 * Importing `app` with `NODE_ENV=test` never binds an HTTP port or launches background workers.
 */
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = "test";
}

export { app, isOriginAllowed, getMissingRequiredEnvNames } from "./index";
export { default } from "./index";
