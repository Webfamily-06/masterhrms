import { Response } from "express";

export interface ApiErrorEnvelope {
  success: false;
  error: string;
  code: string;
  requestId?: string;
  path?: string;
  details?: unknown;
}

export function defaultErrorCodeForStatus(status: number): string {
  switch (status) {
    case 400:
      return "BAD_REQUEST";
    case 401:
      return "UNAUTHORIZED";
    case 402:
      return "PAYMENT_REQUIRED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 405:
      return "METHOD_NOT_ALLOWED";
    case 408:
      return "REQUEST_TIMEOUT";
    case 409:
      return "CONFLICT";
    case 410:
      return "GONE";
    case 413:
      return "PAYLOAD_TOO_LARGE";
    case 422:
      return "VALIDATION_ERROR";
    case 429:
      return "RATE_LIMITED";
    case 502:
      return "BAD_GATEWAY";
    case 503:
      return "SERVICE_UNAVAILABLE";
    case 504:
      return "GATEWAY_TIMEOUT";
    default:
      return status >= 500 ? "INTERNAL_ERROR" : "API_ERROR";
  }
}

export function buildApiErrorEnvelope(params: {
  error: string;
  code?: string;
  status?: number;
  requestId?: string | null;
  path?: string | null;
  details?: unknown;
}): ApiErrorEnvelope {
  const status = params.status ?? 500;
  const envelope: ApiErrorEnvelope = {
    success: false,
    error: params.error,
    code: params.code || defaultErrorCodeForStatus(status),
  };
  if (params.requestId) {
    envelope.requestId = String(params.requestId);
  }
  if (params.path) {
    envelope.path = String(params.path);
  }
  if (params.details !== undefined) {
    envelope.details = params.details;
  }
  return envelope;
}

export function sendApiError(
  res: Response,
  status: number,
  error: string,
  code?: string,
  extra?: { requestId?: string | null; path?: string | null; details?: unknown }
) {
  return res.status(status).json(
    buildApiErrorEnvelope({
      status,
      error,
      code,
      requestId: extra?.requestId,
      path: extra?.path,
      details: extra?.details,
    })
  );
}
