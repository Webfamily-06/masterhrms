/**
 * FIX-071: Standard RFC-8594 Deprecation Header Middleware
 * Applied to legacy duplicate routers while live consumers finish migrating to canonical engines.
 * Never breaks or alters response payload/status codes.
 */
import type { Request, Response, NextFunction } from "express";

export function markDeprecatedRoute(canonicalEndpoint: string, sunsetHint = "2027-06-30") {
  return (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Deprecation", "true");
    res.setHeader("Sunset", sunsetHint);
    res.setHeader("X-Canonical-Endpoint", canonicalEndpoint);
    res.setHeader("Link", `<${canonicalEndpoint}>; rel="successor-version"`);
    return next();
  };
}
