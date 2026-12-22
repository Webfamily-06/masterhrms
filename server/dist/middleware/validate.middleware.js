"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateBody = validateBody;
exports.validateParams = validateParams;
exports.validateQuery = validateQuery;
exports.validateRequest = validateRequest;
const zod_1 = require("zod");
function formatZodErrorResponse(req, res, err, target) {
    const requestId = req.requestId || req.headers["x-request-id"] || undefined;
    if (err instanceof zod_1.ZodError) {
        return res.status(400).json({
            success: false,
            error: "Request failed schema validation",
            code: "VALIDATION_FAILED",
            target,
            requestId,
            details: err.errors.map((e) => ({
                field: e.path.join("."),
                message: e.message,
                code: e.code,
            })),
        });
    }
    return res.status(400).json({
        success: false,
        error: err?.message || `Invalid request ${target}`,
        code: "VALIDATION_FAILED",
        target,
        requestId,
    });
}
function validateBody(schema) {
    return async (req, res, next) => {
        try {
            req.body = await schema.parseAsync(req.body);
            next();
        }
        catch (err) {
            return formatZodErrorResponse(req, res, err, "body");
        }
    };
}
function validateParams(schema) {
    return async (req, res, next) => {
        try {
            req.params = (await schema.parseAsync(req.params));
            next();
        }
        catch (err) {
            return formatZodErrorResponse(req, res, err, "params");
        }
    };
}
function validateQuery(schema) {
    return async (req, res, next) => {
        try {
            req.query = (await schema.parseAsync(req.query));
            next();
        }
        catch (err) {
            return formatZodErrorResponse(req, res, err, "query");
        }
    };
}
function validateRequest(schemas) {
    return async (req, res, next) => {
        try {
            if (schemas.params)
                req.params = (await schemas.params.parseAsync(req.params));
            if (schemas.query)
                req.query = (await schemas.query.parseAsync(req.query));
            if (schemas.body)
                req.body = await schemas.body.parseAsync(req.body);
            next();
        }
        catch (err) {
            return formatZodErrorResponse(req, res, err, "body");
        }
    };
}
