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
const handler = async (req, res) => {
  if (initError || typeof app !== "function") {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({
      error: "FATAL_SERVER_INIT_ERROR",
      message: initError ? initError.message : "Loaded module is not a callable Express application",
      stack: initError ? initError.stack : null,
      name: initError ? initError.name : "InvalidExportType",
      appType: typeof app,
      env: {
        NODE_ENV: process.env.NODE_ENV,
        VERCEL: process.env.VERCEL,
        HAS_DATABASE_URL: Boolean(process.env.DATABASE_URL),
      }
    }, null, 2));
  }

  try {
    await pqcReadyPromise;
    return app(req, res);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({
      error: "UNHANDLED_SERVER_INVOCATION_ERROR",
      message: err.message,
      stack: err.stack,
    }, null, 2));
  }
};

handler.default = handler;
module.exports = handler;
