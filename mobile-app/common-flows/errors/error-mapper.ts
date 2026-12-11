import { ApiError } from '@/services/api';
import type { MobileEmptyIllustrationName } from '@/components/empty-states/illustrations-data';

export type CommonErrorKind =
  | 'bad_request'
  | 'session_expired'
  | 'subscription_required'
  | 'access_denied'
  | 'not_found'
  | 'timeout'
  | 'conflict'
  | 'payload_too_large'
  | 'validation'
  | 'rate_limited'
  | 'server_error'
  | 'bad_gateway'
  | 'service_unavailable'
  | 'gateway_timeout'
  | 'maintenance'
  | 'offline'
  | 'unreachable'
  | 'tenant_invalid'
  | 'config_failure'
  | 'hrms_operational';

export interface MappedCommonError {
  kind: CommonErrorKind;
  status?: number;
  code?: string;
  title: string;
  message: string;
  recoverable: boolean;
  safeToAutoRetry: boolean;
  illustration: MobileEmptyIllustrationName;
  actionLabel: string;
}

const HRMS_OPERATIONAL_CODES: Record<
  string,
  { title: string; message: string; recoverable: boolean; illustration: MobileEmptyIllustrationName }
> = {
  GPS_UNAVAILABLE: {
    title: 'Location Signal Unavailable',
    message: 'Enable GPS / Location Services and move to an open area before punching attendance.',
    recoverable: true,
    illustration: 'appointments',
  },
  OUTSIDE_GEOFENCE: {
    title: 'Outside Assigned Geofence',
    message: 'Your current GPS coordinates are outside the permitted workplace boundary.',
    recoverable: true,
    illustration: 'shifts',
  },
  PUNCH_SYNC_CONFLICT: {
    title: 'Attendance Punch Conflict',
    message: 'A matching punch already exists on the server. Refresh your attendance log to reconcile.',
    recoverable: true,
    illustration: 'hours-logged',
  },
  PAYROLL_NOT_PUBLISHED: {
    title: 'Payroll Not Published Yet',
    message: 'Your organization has not published payroll for this period yet.',
    recoverable: false,
    illustration: 'receipts',
  },
  PAYSLIP_UNAVAILABLE: {
    title: 'Payslip Unavailable',
    message: 'No finalized payslip is available for the selected month.',
    recoverable: false,
    illustration: 'receipts',
  },
  DOCUMENT_GENERATION_FAILED: {
    title: 'Document Generation Failed',
    message: 'We could not render your document right now. Please try generating it again.',
    recoverable: true,
    illustration: 'folder',
  },
  UNSUPPORTED_FILE: {
    title: 'Unsupported File Type',
    message: 'Please select a supported PNG, JPG, WebP, or PDF file.',
    recoverable: false,
    illustration: 'attachments',
  },
  FILE_EXPIRED: {
    title: 'File Link Expired',
    message: 'This secure download link expired. Refresh the screen to request a fresh link.',
    recoverable: true,
    illustration: 'attachments',
  },
  DUPLICATE_SUBMISSION: {
    title: 'Duplicate Request Blocked',
    message: 'This action was already submitted. Check the latest status before trying again.',
    recoverable: false,
    illustration: 'alerts',
  },
  VIDEO_CALL_FAILED: {
    title: 'Call Connection Interrupted',
    message: 'Unable to establish media connection. Check microphone/camera permissions and network quality.',
    recoverable: true,
    illustration: 'calls',
  },
  CHAT_MESSAGE_FAILED: {
    title: 'Message Not Sent',
    message: 'Your message could not be delivered right now. Tap retry when your connection stabilizes.',
    recoverable: true,
    illustration: 'chat',
  },
  TENANT_CONTEXT_INVALID: {
    title: 'Workspace Context Invalid',
    message: 'Your organization workspace could not be verified or is currently deactivated.',
    recoverable: true,
    illustration: 'permissions',
  },
  CONFIGURATION_FAILURE: {
    title: 'Configuration Unavailable',
    message: 'Workspace initialization could not complete. Retry or continue in Offline Mode.',
    recoverable: true,
    illustration: 'connections',
  },
};

/**
 * Maps any HTTP ApiError, network exception, or HRMS operational error into a canonical UI state.
 * Never treats all errors as 500 and never marks non-idempotent errors as auto-retryable.
 */
export function mapCommonError(err: unknown, isIdempotentRead = false): MappedCommonError {
  if (err instanceof ApiError) {
    const code = (err.code || '').toUpperCase();
    if (code && HRMS_OPERATIONAL_CODES[code]) {
      const h = HRMS_OPERATIONAL_CODES[code];
      return {
        kind: code === 'TENANT_CONTEXT_INVALID' ? 'tenant_invalid' : code === 'CONFIGURATION_FAILURE' ? 'config_failure' : 'hrms_operational',
        status: err.status,
        code,
        title: h.title,
        message: err.message || h.message,
        recoverable: h.recoverable,
        safeToAutoRetry: false,
        illustration: h.illustration,
        actionLabel: h.recoverable ? 'Try Again' : 'Got It',
      };
    }

    switch (err.status) {
      case 400:
        return {
          kind: 'bad_request',
          status: 400,
          code,
          title: 'Invalid Request',
          message: err.message || 'Please review the entered details and try again.',
          recoverable: false,
          safeToAutoRetry: false,
          illustration: 'alerts',
          actionLabel: 'Review Input',
        };
      case 401:
        return {
          kind: 'session_expired',
          status: 401,
          code,
          title: 'Session Expired',
          message: err.message || 'Your session has expired. Please sign in again to continue.',
          recoverable: true,
          safeToAutoRetry: false,
          illustration: 'sessions',
          actionLabel: 'Sign In Again',
        };
      case 402:
        return {
          kind: 'subscription_required',
          status: 402,
          code,
          title: 'Subscription Attention Required',
          message: err.message || 'Your organization workspace subscription requires renewal.',
          recoverable: true,
          safeToAutoRetry: false,
          illustration: 'budgets',
          actionLabel: 'Check Status',
        };
      case 403:
        return {
          kind: 'access_denied',
          status: 403,
          code,
          title: 'Access Restricted',
          message: err.message || 'You do not have permission to access this resource.',
          recoverable: false,
          safeToAutoRetry: false,
          illustration: 'permissions',
          actionLabel: 'Go Back',
        };
      case 404:
        return {
          kind: 'not_found',
          status: 404,
          code,
          title: 'Not Found',
          message: err.message || 'The requested item was removed or is no longer available.',
          recoverable: false,
          safeToAutoRetry: false,
          illustration: 'queries',
          actionLabel: 'Go Back',
        };
      case 408:
        return {
          kind: 'timeout',
          status: 408,
          code,
          title: 'Request Timed Out',
          message: 'The server took too long to respond. Please check your network and retry.',
          recoverable: true,
          safeToAutoRetry: isIdempotentRead,
          illustration: 'connections',
          actionLabel: 'Retry',
        };
      case 409:
        return {
          kind: 'conflict',
          status: 409,
          code,
          title: 'Data Conflict',
          message: err.message || 'This record was updated elsewhere. Refresh to load the latest version.',
          recoverable: true,
          safeToAutoRetry: false,
          illustration: 'versions',
          actionLabel: 'Refresh',
        };
      case 413:
        return {
          kind: 'payload_too_large',
          status: 413,
          code,
          title: 'File Too Large',
          message: err.message || 'The uploaded file exceeds the maximum allowed size limit.',
          recoverable: false,
          safeToAutoRetry: false,
          illustration: 'attachments',
          actionLabel: 'Choose Smaller File',
        };
      case 422:
        return {
          kind: 'validation',
          status: 422,
          code,
          title: 'Validation Error',
          message: err.message || 'Some fields contain invalid or incomplete values.',
          recoverable: false,
          safeToAutoRetry: false,
          illustration: 'notes',
          actionLabel: 'Fix Fields',
        };
      case 429:
        return {
          kind: 'rate_limited',
          status: 429,
          code,
          title: 'Too Many Requests',
          message: err.message || 'Please pause for a few seconds before trying again.',
          recoverable: true,
          safeToAutoRetry: false,
          illustration: 'alerts',
          actionLabel: 'Wait & Retry',
        };
      case 502:
        return {
          kind: 'bad_gateway',
          status: 502,
          code,
          title: 'Gateway Unavailable',
          message: 'Master HRMS upstream services are temporarily restarting. Please retry shortly.',
          recoverable: true,
          safeToAutoRetry: isIdempotentRead,
          illustration: 'connections',
          actionLabel: 'Retry',
        };
      case 503:
        return {
          kind: code === 'SYSTEM_MAINTENANCE' || code === 'MAINTENANCE_MODE' ? 'maintenance' : 'service_unavailable',
          status: 503,
          code,
          title:
            code === 'SYSTEM_MAINTENANCE' || code === 'MAINTENANCE_MODE'
              ? 'Scheduled Maintenance'
              : 'Service Temporarily Unavailable',
          message: err.message || 'Master HRMS is temporarily unavailable. Please try again in a few moments.',
          recoverable: true,
          safeToAutoRetry: false,
          illustration: 'connections',
          actionLabel: 'Try Again',
        };
      case 504:
        return {
          kind: 'gateway_timeout',
          status: 504,
          code,
          title: 'Gateway Timeout',
          message: 'The server gateway timed out while completing your request.',
          recoverable: true,
          safeToAutoRetry: isIdempotentRead,
          illustration: 'connections',
          actionLabel: 'Retry',
        };
      default:
        return {
          kind: 'server_error',
          status: err.status,
          code,
          title: 'Server Error',
          message: err.message || 'Something went wrong on the server. Please try again.',
          recoverable: true,
          safeToAutoRetry: false,
          illustration: 'alerts',
          actionLabel: 'Retry',
        };
    }
  }

  const rawMsg = err instanceof Error ? err.message : String(err || '');
  if (/abort|timeout/i.test(rawMsg)) {
    return {
      kind: 'timeout',
      title: 'Connection Timed Out',
      message: 'Your network responded slowly. Please retry once your signal improves.',
      recoverable: true,
      safeToAutoRetry: isIdempotentRead,
      illustration: 'connections',
      actionLabel: 'Retry',
    };
  }
  if (/network request failed|failed to fetch|offline|netinfo/i.test(rawMsg)) {
    return {
      kind: 'offline',
      title: 'No Internet Connection',
      message: 'You appear to be offline. Offline attendance punching remains available.',
      recoverable: true,
      safeToAutoRetry: false,
      illustration: 'connections',
      actionLabel: 'Open Offline Mode',
    };
  }

  return {
    kind: 'unreachable',
    title: 'Unable to Reach Server',
    message: rawMsg || 'Could not connect to Master HRMS. Please try again.',
    recoverable: true,
    safeToAutoRetry: false,
    illustration: 'connections',
    actionLabel: 'Retry',
  };
}
