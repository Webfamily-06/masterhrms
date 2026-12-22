let app;
let initError = null;
let pqcReadyPromise = Promise.resolve();

try {
  const loaded = require("./dist/index.js");
  app = (loaded && typeof loaded === "object" && typeof loaded.default === "function")
    ? loaded.default
    : loaded;
  try {
    const pqc = require("./dist/lib/pqc-crypto.js");
    if (pqc && typeof pqc.ensurePqcReady === "function") {
      pqcReadyPromise = pqc.ensurePqcReady();
    }
  } catch (pqcErr) {
    console.error("PQC preload warning:", pqcErr);
  }
} catch (err) {
  initError = err;
  console.error("FATAL INITIALIZATION ERROR:", err);
}

// Uncrashable Serverless Function handler
const isProduction = process.env.NODE_ENV === "production";

const handler = async (req, res) => {
  if (initError || typeof app !== "function") {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    const payload = {
      error: "FATAL_SERVER_INIT_ERROR",
      message: isProduction
        ? "Service temporarily unavailable during startup."
        : (initError ? initError.message : "Loaded module is not a callable Express application"),
    };
    if (!isProduction) {
      payload.name = initError ? initError.name : "InvalidExportType";
      payload.appType = typeof app;
    }
    return res.end(JSON.stringify(payload));
  }

  try {
    await pqcReadyPromise;
    return app(req, res);
  } catch (err) {
    console.error("[SERVERLESS] Unhandled invocation error:", err?.message || err);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({
      error: "UNHANDLED_SERVER_INVOCATION_ERROR",
      message: isProduction ? "An internal server error occurred." : (err?.message || "Invocation error"),
    }));
  }
};

handler.default = handler;
module.exports = handler;
