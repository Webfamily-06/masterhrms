import { Request, Response, NextFunction } from "express";
import { ZodSchema, ZodError } from "zod";

function formatZodErrorResponse(req: Request, res: Response, err: unknown, target: "body" | "params" | "query") {
  const requestId = (req as any).requestId || (req.headers["x-request-id"] as string) || undefined;
  if (err instanceof ZodError) {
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
    error: (err as Error)?.message || `Invalid request ${target}`,
    code: "VALIDATION_FAILED",
    target,
    requestId,
  });
}

export function validateBody(schema: ZodSchema) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = await schema.parseAsync(req.body);
      next();
    } catch (err: unknown) {
      return formatZodErrorResponse(req, res, err, "body");
    }
  };
}

export function validateParams(schema: ZodSchema) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      req.params = (await schema.parseAsync(req.params)) as any;
      next();
    } catch (err: unknown) {
      return formatZodErrorResponse(req, res, err, "params");
    }
  };
}

export function validateQuery(schema: ZodSchema) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      req.query = (await schema.parseAsync(req.query)) as any;
      next();
    } catch (err: unknown) {
      return formatZodErrorResponse(req, res, err, "query");
    }
  };
}

export function validateRequest(schemas: { body?: ZodSchema; params?: ZodSchema; query?: ZodSchema }) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (schemas.params) req.params = (await schemas.params.parseAsync(req.params)) as any;
      if (schemas.query) req.query = (await schemas.query.parseAsync(req.query)) as any;
      if (schemas.body) req.body = await schemas.body.parseAsync(req.body);
      next();
    } catch (err: unknown) {
      return formatZodErrorResponse(req, res, err, "body");
    }
  };
}
