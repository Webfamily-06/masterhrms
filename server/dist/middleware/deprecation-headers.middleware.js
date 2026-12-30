"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.markDeprecatedRoute = markDeprecatedRoute;
function markDeprecatedRoute(canonicalEndpoint, sunsetHint = "2027-06-30") {
    return (_req, res, next) => {
        res.setHeader("Deprecation", "true");
        res.setHeader("Sunset", sunsetHint);
        res.setHeader("X-Canonical-Endpoint", canonicalEndpoint);
        res.setHeader("Link", `<${canonicalEndpoint}>; rel="successor-version"`);
        return next();
    };
}
