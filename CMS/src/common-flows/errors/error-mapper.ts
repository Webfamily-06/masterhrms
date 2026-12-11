import { ApiError } from "@/lib/api";
import type { EmptyIllustrationName } from "@/components/empty-states";

export type WebCommonErrorKind =
  | "bad_request"
  | "session_expired"
  | "subscription_required"
  | "access_denied"
  | "not_found"
  | "timeout"
  | "conflict"
  | "payload_too_large"
  | "validation"
  | "rate_limited"
  | "server_error"
  | "bad_gateway"
  | "service_unavailable"
  | "gateway_timeout"
  | "maintenance"
  | "offline"
  | "tenant_invalid"
  | "config_failure"
  | "hrms_operational";

export interface MappedWebError {
  kind: WebCommonErrorKind;
  status?: number;
  code?: string;
  title: string;
  message: string;
  recoverable: boolean;
  safeToAutoRetry: boolean;
  illustration: EmptyIllustrationName;
  actionLabel: string;
}

const OPERATIONAL_MAP: Record<
  string,
  { title: string; message: string; recoverable: boolean; illustration: EmptyIllustrationName }
> = {
  GPS_UNAVAILABLE: {
    title: "Location Signal Unavailable",
    message: "Allow browser geolocation access or switch to a device with GPS enabled.",
    recoverable: true,
    illustration: "appointments",
  },
  OUTSIDE_GEOFENCE: {
    title: "Outside Assigned Geofence",
    message: "Your current location is outside your organization's allowed workplace boundary.",
    recoverable: true,
    illustration: "shifts",
  },
  PUNCH_SYNC_CONFLICT: {
    title: "Attendance Punch Conflict",
    message: "A matching attendance punch already exists. Refresh your timeline to view the latest record.",
    recoverable: true,
    illustration: "hours-logged",
  },
  PAYROLL_NOT_PUBLISHED: {
    title: "Payroll Not Published",
    message: "Payroll for the selected pay cycle has not been finalized yet.",
    recoverable: false,
    illustration: "receipts",
  },
  PAYSLIP_UNAVAILABLE: {
    title: "Payslip Unavailable",
    message: "No payslip is available for the requested period.",
    recoverable: false,
    illustration: "receipts",
  },
  DOCUMENT_GENERATION_FAILED: {
    title: "Document Generation Failed",
    message: "The document could not be rendered right now. Please try again.",
    recoverable: true,
    illustration: "folder",
  },
  UNSUPPORTED_FILE: {
    title: "Unsupported File Format",
    message: "Please choose a valid PNG, JPG, WebP, or PDF file.",
    recoverable: false,
    illustration: "attachments",
  },
  FILE_EXPIRED: {
    title: "Download Link Expired",
    message: "This secure media link has expired. Refresh to generate a fresh link.",
    recoverable: true,
    illustration: "attachments",
  },
  DUPLICATE_SUBMISSION: {
    title: "Duplicate Submission Prevented",
    message: "This submission was already recorded. Refresh to see the saved entry.",
    recoverable: false,
    illustration: "alerts",
  },
  TENANT_CONTEXT_INVALID: {
    title: "Workspace Context Invalid",
    message: "Your organization tenant could not be verified or is deactivated.",
    recoverable: true,
    illustration: "departments",
  },
  CONFIGURATION_FAILURE: {
    title: "Configuration Load Failed",
    message: "Master HRMS could not load startup configuration. Retry to continue.",
    recoverable: true,
    illustration: "connections",
  },
};

export function mapWebCommonError(err: unknown, isIdempotentRead = false): MappedWebError {
  if (err instanceof ApiError) {
    const code = (err.code || "").toUpperCase();
    if (code && OPERATIONAL_MAP[code]) {
      const m = OPERATIONAL_MAP[code];
      return {
        kind:
          code === "TENANT_CONTEXT_INVALID"
            ? "tenant_invalid"
            : code === "CONFIGURATION_FAILURE"
            ? "config_failure"
            : "hrms_operational",
        status: err.status,
        code,
        title: m.title,
        message: err.message || m.message,
        recoverable: m.recoverable,
        safeToAutoRetry: false,
        illustration: m.illustration,
        actionLabel: m.recoverable ? "Retry" : "Dismiss",
      };
    }

    switch (err.status) {
      case 400:
        return { kind: "bad_request", status: 400, code, title: "Bad Request", message: err.message || "Invalid request parameters.", recoverable: false, safeToAutoRetry: false, illustration: "alerts", actionLabel: "Review" };
      case 401:
        return { kind: "session_expired", status: 401, code, title: "Session Expired", message: err.message || "Please sign in again to continue.", recoverable: true, safeToAutoRetry: false, illustration: "sessions", actionLabel: "Sign In" };
      case 402:
        return { kind: "subscription_required", status: 402, code, title: "Subscription Required", message: err.message || "Your organization subscription needs renewal.", recoverable: true, safeToAutoRetry: false, illustration: "budgets", actionLabel: "Billing Status" };
      case 403:
        return { kind: "access_denied", status: 403, code, title: "Access Denied", message: err.message || "You do not have permission for this action.", recoverable: false, safeToAutoRetry: false, illustration: "permissions", actionLabel: "Go Back" };
      case 404:
        return { kind: "not_found", status: 404, code, title: "Not Found", message: err.message || "The requested record could not be found.", recoverable: false, safeToAutoRetry: false, illustration: "queries", actionLabel: "Go Back" };
      case 408:
        return { kind: "timeout", status: 408, code, title: "Request Timeout", message: "The request timed out. Check your connection and try again.", recoverable: true, safeToAutoRetry: isIdempotentRead, illustration: "connections", actionLabel: "Retry" };
      case 409:
        return { kind: "conflict", status: 409, code, title: "Data Conflict", message: err.message || "This item was modified elsewhere. Refresh before saving.", recoverable: true, safeToAutoRetry: false, illustration: "versions", actionLabel: "Refresh" };
      case 413:
        return { kind: "payload_too_large", status: 413, code, title: "File Too Large", message: err.message || "The selected file exceeds the maximum upload limit.", recoverable: false, safeToAutoRetry: false, illustration: "attachments", actionLabel: "Choose Smaller File" };
      case 422:
        return { kind: "validation", status: 422, code, title: "Validation Error", message: err.message || "Please correct the highlighted fields.", recoverable: false, safeToAutoRetry: false, illustration: "notes", actionLabel: "Fix Fields" };
      case 429:
        return { kind: "rate_limited", status: 429, code, title: "Rate Limit Reached", message: err.message || "Too many requests. Please wait a moment before retrying.", recoverable: true, safeToAutoRetry: false, illustration: "alerts", actionLabel: "Wait & Retry" };
      case 502:
        return { kind: "bad_gateway", status: 502, code, title: "Bad Gateway", message: "Upstream service is temporarily restarting. Please retry shortly.", recoverable: true, safeToAutoRetry: isIdempotentRead, illustration: "connections", actionLabel: "Retry" };
      case 503:
        return {
          kind: code === "SYSTEM_MAINTENANCE" ? "maintenance" : "service_unavailable",
          status: 503,
          code,
          title: code === "SYSTEM_MAINTENANCE" ? "Scheduled Maintenance" : "Service Unavailable",
          message: err.message || "Master HRMS is temporarily unavailable.",
          recoverable: true,
          safeToAutoRetry: false,
          illustration: "connections",
          actionLabel: "Try Again",
        };
      case 504:
        return { kind: "gateway_timeout", status: 504, code, title: "Gateway Timeout", message: "The upstream gateway timed out.", recoverable: true, safeToAutoRetry: isIdempotentRead, illustration: "connections", actionLabel: "Retry" };
      default:
        return { kind: "server_error", status: err.status, code, title: "Server Error", message: err.message || "An unexpected server error occurred.", recoverable: true, safeToAutoRetry: false, illustration: "alerts", actionLabel: "Retry" };
    }
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return {
      kind: "offline",
      title: "You Are Offline",
      message: "Your browser has lost internet connectivity. Reconnect to sync changes.",
      recoverable: true,
      safeToAutoRetry: false,
      illustration: "connections",
      actionLabel: "Retry",
    };
  }

  return {
    kind: "server_error",
    title: "Unexpected Error",
    message: err instanceof Error ? err.message : "Something went wrong. Please retry.",
    recoverable: true,
    safeToAutoRetry: false,
    illustration: "alerts",
    actionLabel: "Retry",
  };
}
