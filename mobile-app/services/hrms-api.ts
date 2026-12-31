import { ApiError, apiRequest, apiUpload, unwrapData } from './api';
import { getApiBaseUrl } from './env';
import { resolveDeviceTimeZone } from '@/utils/calendar';
import { serializeLocalDateTimeWithOffset } from '@/utils/attendance-timestamp';
import {
  type ConferencingReadiness,
  type ExternalCalendarCaldavConnectResult,
  type ExternalCalendarOAuthConnectResult,
  type ExternalCalendarProviderId,
  type ExternalCalendarProviderStatus,
  type ExternalCalendarSyncResult,
  type ExternalSyncConflictStrategy,
  type IcsImportResponse,
  normalizeIcsImportSummary,
  resolveConferencingReadiness,
} from '@/utils/calendar-wave6-helpers';
import { mapLoginUserPayload } from '@/utils/host-normalization';
import {
  buildOfflinePunchSyncV2Payload,
  normalizeOfflinePunchSyncV2Result,
} from '@/utils/offline-punch-queue';
import {
  MobileBootstrapManifest,
  MobileSuperAppModuleDescriptor,
  MobileSuperAppModuleKey,
  OfflinePunchItem,
  TenantInfo,
  UserSession,
} from '@/store/app-store';

export interface HybridMailSenderOption {
  id: string;
  kind: 'platform' | 'account' | 'shared';
  email: string;
  name: string;
  label: string;
  provider: string;
  status: string;
  selectable: boolean;
  isDefault?: boolean;
  isPlatformDefault?: boolean;
  entitled?: boolean;
  notice?: string;
}

export interface HybridMailSendersResponse {
  success?: boolean;
  module: string;
  senders: HybridMailSenderOption[];
  defaultSenderId: string;
  preferences?: {
    defaultSenderId?: string | null;
    moduleSenders?: Record<string, string>;
  };
  mailAddon?: {
    entitled?: boolean;
    unlockedBy?: string | null;
    activeAddons?: string[];
  };
  platformDefault?: {
    available?: boolean;
    configured?: boolean;
    provider?: string;
    fromEmail?: string | null;
    fromName?: string | null;
  };
  modules?: string[];
}

export interface EmailAttachmentMeta {
  id?: string;
  attachmentId?: string;
  filename: string;
  mimeType?: string;
  contentType?: string;
  size?: number;
}

export interface EmailMessageSummary {
  uid: string;
  subject?: string;
  from?: string;
  to?: string | string[];
  cc?: string | string[];
  date?: string;
  snippet?: string;
  preview?: string;
  unread?: boolean;
  isRead?: boolean;
  starred?: boolean;
  isStarred?: boolean;
  hasAttachments?: boolean;
  folder?: string;
}

export interface EmailMessageDetail extends EmailMessageSummary {
  text?: string;
  body?: string;
  html?: string;
  rawHeadersText?: string;
  internetMessageId?: string;
  attachments?: EmailAttachmentMeta[];
  cachedFallback?: boolean;
}

export interface HybridMailAttachmentPayload {
  filename: string;
  contentBase64: string;
  contentType?: string;
}

export interface MailFormAttachmentInput {
  filename: string;
  uri?: string;
  contentBase64?: string;
  mimeType?: string;
}

export interface WorkspaceRoleMemberSummary {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
}

export interface WorkspaceRoleSummary {
  id: string;
  name: string;
  label?: string;
  description?: string | null;
  isActive: boolean;
  isSystem: boolean;
  templateKey?: string | null;
  usersCount: number;
  users?: WorkspaceRoleMemberSummary[];
  permissionsCount: number;
  permissionCodes: string[];
}

export interface DashboardPayload {
  employee?: Record<string, unknown>;
  attendanceToday?: {
    checkIn?: string | null;
    checkOut?: string | null;
    lateMinutes?: number;
    overtimeMinutes?: number;
    status?: string;
    punctualityStatus?: 'not_checked_in' | 'on_time' | 'grace_period' | 'late';
    timerColor?: 'neutral' | 'green' | 'yellow' | 'red';
    graceMinutes?: number;
    graceUsedMinutes?: number;
    effectiveShiftStartTime?: string;
    approvedLeaveToday?: {
      id: string;
      halfDay: boolean;
      halfDaySession?: string | null;
      days: number;
    } | null;
    checkInLocation?: { latitude: number; longitude: number; googleMapsUrl: string } | null;
    checkOutLocation?: { latitude: number; longitude: number; googleMapsUrl: string } | null;
  };
  attendanceSummary?: {
    todayHours?: number;
    weekHours?: number;
    monthHours?: number;
    overtimeMonthHours?: number;
    distribution?: {
      onTime?: number;
      late?: number;
      wfh?: number;
      absent?: number;
      onLeave?: number;
    };
  };
  leaveSummary?: {
    totalLeaves?: number;
    taken?: number;
    available?: number;
    pendingRequests?: number;
    leaveTypes?: Array<{ id: string; name: string; daysPerYear?: number; remaining?: number }>;
  };
  shiftToday?: { name: string; startTime: string; endTime: string } | null;
  tasks?: Array<{ id: string; title: string; completed: boolean; priority?: string }>;
  meetings?: Array<{ id: string; title: string; category?: string; startTime?: string; timeLabel?: string; meetingUrl?: string }>;
  notifications?: Array<{ id: string; title: string; body?: string; createdAt?: string; read?: boolean }>;
  teamBirthday?: { id: string; fullName: string; designation?: string; isToday?: boolean; daysAhead?: number } | null;
  nextHoliday?: { id: string; name: string; date?: string } | null;
  announcements?: Array<{ id: string; title: string; content?: string; summary?: string; publishDate?: string }>;
  metrics?: { pendingLeavesCount?: number };
}

export type TeamApprovalKind =
  | 'leave'
  | 'regularization'
  | 'profile_change'
  | 'shift_swap'
  | 'wfh'
  | 'overtime'
  | 'expense'
  | 'encashment';

export interface TeamApprovalItem extends Record<string, unknown> {
  id?: string | number;
  status?: string;
  reason?: string;
  title?: string;
  fieldCategory?: string;
  fieldLabel?: string;
  newValueSummary?: string | null;
  sensitiveMasked?: boolean;
  requestKind?: TeamApprovalKind;
  employeeName?: string;
  employee?: {
    firstName?: string;
    lastName?: string;
    [key: string]: unknown;
  };
}

export interface OfflinePunchSyncItemResult {
  offlineClientUuid: string;
  status: 'synced' | 'duplicate' | 'rejected';
  punchId?: string;
  attendanceId?: string;
  syncedToCoreAttendance?: boolean;
  dedupeKey?: string;
  punchType?: 'check_in' | 'check_out';
  punchTime?: string;
  latitude?: number | null;
  longitude?: number | null;
  syncedAt?: string;
  code?: string;
  reason?: string;
  error?: string;
  retryable?: boolean;
}

export interface OfflinePunchSyncV2Result {
  total: number;
  syncedCount: number;
  duplicateCount: number;
  rejectedCount: number;
  results: OfflinePunchSyncItemResult[];
}

export interface MobilePushDeviceRegistrationPayload {
  deviceId: string;
  platform: 'ios' | 'android' | 'web';
  pushToken: string;
  appVersion?: string;
  deviceName?: string;
}

export interface MobilePushDeviceRegistration {
  id?: string;
  tenantId?: string;
  userId?: string;
  deviceId: string;
  platform: 'ios' | 'android' | 'web';
  maskedPushToken?: string;
  maskedToken?: string;
  hasPushToken?: boolean;
  appVersion?: string | null;
  deviceName?: string | null;
  registeredAt?: string;
  updatedAt?: string;
}

export interface UnifiedMobileApprovalItem {
  id: string;
  tenantId?: string;
  category?: string;
  module?: string;
  type?: string;
  requestKind?: string;
  title: string;
  summary?: string;
  description?: string | null;
  requesterId?: string;
  requesterName?: string;
  requesterEmail?: string;
  assignedApproverId?: string | null;
  status: 'pending' | 'approved' | 'rejected' | string;
  priority?: string;
  amount?: number | null;
  currency?: string | null;
  createdAt?: string;
  decidedAt?: string | null;
  decidedBy?: string | null;
  decisionComment?: string | null;
  comment?: string | null;
  metadata?: Record<string, unknown>;
}

export interface UnifiedMobileApprovalDecisionResult {
  success?: boolean;
  id?: string;
  status?: string;
  approval?: UnifiedMobileApprovalItem;
  message?: string;
}

export interface MobileProjectOrgUser {
  userId?: string | null;
  employeeId?: string | null;
  name: string;
  email: string;
  avatarUrl?: string | null;
  position?: string | null;
  department?: string | null;
}

export interface MobileProjectMember {
  id: string;
  userId?: string | null;
  name: string;
  email: string;
  avatarUrl?: string | null;
  accessLevel: 'can_edit' | 'can_view' | 'no_access' | string;
  inviteStatus: 'active' | 'pending' | string;
  lastActiveAt?: string | null;
  createdAt?: string;
}

export interface MobileProjectSubtask {
  id: string;
  title: string;
  done: boolean;
}

export interface MobileProjectComment {
  id: string;
  author: string;
  content: string;
  createdAt: string;
}

export interface MobileProjectAttachment {
  id: string;
  name: string;
  url: string;
  sizeBytes?: number;
}

export interface MobileProjectSummary {
  id: string;
  name: string;
  description?: string;
  status?: string;
  priority?: string;
  color?: string;
  section?: string;
  isFavorite?: boolean;
  isArchived?: boolean;
  isDeleted?: boolean;
  clientName?: string;
  budget?: number;
  hourlyRate?: number;
  currency?: string;
  healthStatus?: 'on_track' | 'at_risk' | 'off_track' | string;
  healthSummary?: string;
  progress?: number;
  startDate?: string;
  dueDate?: string;
  taskCount?: number;
  doneCount?: number;
  shareToken?: string | null;
  members?: MobileProjectMember[];
  createdAt?: string;
  updatedAt?: string;
}

export interface MobileProjectMilestone {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  cost?: number;
  status: string;
  dueDate?: string;
  saleId?: string | null;
  invoicedAt?: string | null;
  clientApprovalStatus?: string | null;
  progress?: number;
}

export interface MobileProjectSprint {
  id: string;
  projectId: string;
  name: string;
  goal?: string | null;
  status: 'planning' | 'active' | 'completed' | string;
  startDate?: string | null;
  endDate?: string | null;
  velocityTarget?: number;
  taskCount?: number;
  doneCount?: number;
  totalPoints?: number;
  completedPoints?: number;
}

export interface MobileProjectRisk {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  type: 'risk' | 'issue' | 'assumption' | 'dependency' | string;
  severity: 'low' | 'medium' | 'high' | 'critical' | string;
  status: 'open' | 'mitigated' | 'closed' | string;
  mitigation?: string;
  ownerName?: string;
  dueDate?: string | null;
  createdAt?: string;
}

export interface MobileProjectDiscussion {
  id: string;
  authorName: string;
  authorEmail?: string;
  content: string;
  parentId?: string | null;
  createdAt: string;
}

export interface MobileProjectFile {
  id: string;
  name: string;
  extension: string;
  sizeBytes: number;
  url: string;
  uploadedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MobileActiveTimer {
  id?: string;
  projectId?: string;
  taskId?: string | null;
  startedAt: string;
  notes?: string;
  task?: { id: string; title: string; taskKey?: string; projectId?: string } | null;
}

export interface MobileProjectTask {
  id: string;
  projectId: string;
  taskKey?: string;
  title: string;
  description?: string;
  status: 'todo' | 'in_progress' | 'done' | string;
  priority: 'low' | 'medium' | 'high' | 'critical' | string;
  assignee?: string;
  assignees?: {
    userId?: string | null;
    employeeId?: string | null;
    name: string;
    email?: string;
    avatarUrl?: string | null;
  }[];
  tags?: string[];
  subtasks?: MobileProjectSubtask[];
  comments?: MobileProjectComment[];
  attachments?: MobileProjectAttachment[];
  sprintId?: string | null;
  milestoneId?: string | null;
  blockedByTaskIds?: string[];
  recurrenceRule?: { frequency?: string; interval?: number; enabled?: boolean } | null;
  progress?: number;
  dueDate?: string;
  storyPoints?: number;
  estimatedHours?: number;
  billable?: boolean;
  isFavorite?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MobileProjectHealthVelocityPoint {
  date: string;
  label: string;
  completed: number;
  updated: number;
}

export interface MobileProjectMemberWorkload {
  key: string;
  name: string;
  email: string;
  openTasks: number;
  overdueTasks: number;
  overloaded: boolean;
}

export interface MobileProjectHealth {
  score: number;
  status: 'on_track' | 'at_risk' | 'off_track';
  kpis: {
    totalTasks: number;
    completedTasks: number;
    openTasks: number;
    overdueTasks: number;
    blockedTasks: number;
    overloadedMembers: number;
    openRisks: number;
    highRisks: number;
    completedMilestones: number;
    totalMilestones: number;
  };
  dailyVelocity: MobileProjectHealthVelocityPoint[];
  workloadByPerson: MobileProjectMemberWorkload[];
}

export interface MobileProjectActivityItem {
  id: string;
  kind: 'task' | 'comment' | 'discussion' | 'milestone' | 'risk';
  actor: string;
  message: string;
  timestamp: string;
  dateGroup: string;
  entityId?: string;
}

export interface MobileProjectDetail {
  project: MobileProjectSummary | null;
  tasks: MobileProjectTask[];
  milestones: MobileProjectMilestone[];
  risks?: MobileProjectRisk[];
  health?: MobileProjectHealth;
  myAccessLevel?: string;
  orgUsers?: MobileProjectOrgUser[];
}

export interface CreateMobileProjectPayload {
  name: string;
  description?: string;
  priority?: string;
  budget?: number;
  startDate?: string;
  dueDate?: string;
  clientName?: string;
  healthStatus?: string;
}

export interface CreateMobileProjectTaskPayload {
  title: string;
  description?: string;
  status?: 'todo' | 'in_progress' | 'done' | string;
  priority?: 'low' | 'medium' | 'high' | 'critical' | string;
  dueDate?: string;
  assignee?: string;
  assignees?: { userId?: string | null; name: string; email?: string; avatarUrl?: string | null }[];
  sprintId?: string | null;
  milestoneId?: string | null;
  estimatedHours?: number;
  storyPoints?: number;
  billable?: boolean;
  tags?: string[];
}

export interface UpdateMobileProjectTaskPayload {
  title?: string;
  description?: string;
  status?: 'todo' | 'in_progress' | 'done' | string;
  priority?: 'low' | 'medium' | 'high' | 'critical' | string;
  dueDate?: string | null;
  assignee?: string;
  assignees?: { userId?: string | null; name: string; email?: string; avatarUrl?: string | null }[];
  tags?: string[];
  subtasks?: MobileProjectSubtask[];
  blockedByTaskIds?: string[];
  sprintId?: string | null;
  milestoneId?: string | null;
  estimatedHours?: number;
  storyPoints?: number;
  billable?: boolean;
  recurrenceRule?: { frequency?: string; interval?: number; enabled?: boolean } | null;
  progress?: number;
  isFavorite?: boolean;
  newComment?: string;
  forceComplete?: boolean;
}

export interface MobileSaleLineItem {
  id?: string;
  productId?: string;
  name: string;
  sku?: string;
  unit?: string;
  price: number;
  qty: number;
  quantity?: number;
  taxRate?: number;
  taxAmount?: number;
  discount?: number;
  subtotal?: number;
}

export interface MobileSaleRecord {
  id: string;
  receiptNo: string;
  invoiceNo: string;
  type?: string;
  customer: string;
  customerName: string;
  customerId?: string | null;
  warehouseName?: string;
  cashier?: string;
  date: string;
  completedAt?: string;
  subtotal: number;
  discountAmt?: number;
  totalTax?: number;
  total: number;
  amount?: number;
  paidAmount: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid' | string;
  paymentMode?: string;
  notes?: string;
  items: MobileSaleLineItem[];
}

export interface GetMobileSalesParams {
  paymentStatus?: string;
  type?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  customerId?: string;
  warehouseId?: string;
}

export interface CreateMobileSalePayload {
  customerName: string;
  customer?: string;
  customerId?: string;
  type?: 'pos' | 'invoice' | string;
  paymentStatus?: 'paid' | 'partial' | 'unpaid' | string;
  paymentMode?: string;
  paymentMethod?: string;
  subtotal?: number;
  discountAmt?: number;
  total: number;
  paidAmount?: number;
  notes?: string;
  items: {
    id?: string;
    productId?: string;
    name: string;
    qty: number;
    quantity?: number;
    price: number;
    unitPrice?: number;
    taxRate?: number;
  }[];
}

export interface MobileCrmLead {
  id: string;
  name: string;
  title: string;
  contactName?: string;
  company: string;
  email: string;
  phone: string;
  value: number;
  stage: string;
  priority?: string;
  source?: string;
  notes?: string;
  assignedTo?: string;
  createdAt?: string;
}

export interface CreateMobileLeadPayload {
  title: string;
  contactName?: string;
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  value?: number;
  stage?: string;
  priority?: 'low' | 'medium' | 'high' | string;
  source?: string;
  nextFollowUp?: string;
  notes?: string;
}

export interface MobileTicketComment {
  id: string;
  ticketId?: string;
  authorName: string;
  message: string;
  isStaff?: boolean;
  createdAt?: string;
}

export interface PlatformBroadcastItem {
  id: string;
  recipientId?: string | null;
  title: string;
  shortDescription?: string | null;
  message: string;
  severity: 'info' | 'warning' | 'critical' | 'maintenance';
  category?: string;
  priority?: 'low' | 'normal' | 'high' | 'critical';
  displayMode?: 'banner' | 'popup' | 'both';
  imageUrl?: string | null;
  attachmentMetadata?: { url?: string | null; fileName?: string } | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  actionLabel?: string | null;
  actionUrl?: string | null;
  dismissible?: boolean;
  requireAcknowledgement?: boolean;
  maintenance?: {
    lifecycleStatus?: string;
    affectedModules?: string[];
    expectedEndAt?: string | null;
    supportContact?: string | null;
    instructions?: string | null;
  } | null;
  startsAt?: string;
  endsAt?: string | null;
  updatedAt?: string;
  contentVersion?: number;
  acknowledgedAt?: string | null;
  dismissedAt?: string | null;
}

export interface MobileSupportTicket {
  id: string;
  ticketCode?: string;
  subject: string;
  category: string;
  priority: 'low' | 'medium' | 'high' | 'urgent' | string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed' | string;
  assignedAgent?: string;
  slaHours?: number;
  resolutionNotes?: string | null;
  createdAt?: string;
  updatedAt?: string;
  resolvedAt?: string | null;
  employee?: {
    id?: string;
    firstName?: string;
    lastName?: string;
    department?: { name?: string } | null;
  } | null;
  comments?: MobileTicketComment[];
}

export interface GetMobileTicketsParams {
  status?: string;
  priority?: string;
  category?: string;
  search?: string;
}

export interface CreateMobileTicketPayload {
  subject: string;
  category?: string;
  subCategory?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent' | string;
  description: string;
  attachmentUrl?: string;
  employeeId?: string;
}

export interface HelpdeskTaxonomyResponse {
  categories: string[];
  subCategoriesByCategory: Record<string, string[]>;
  priorities: Array<{ key: string; label: string; slaHours: number }>;
}

export interface RevealedSensitiveProfile {
  pan: string | null;
  aadhaar: string | null;
  uan: string | null;
  esiNumber: string | null;
  pfNumber: string | null;
  bankAccount: string | null;
  bankIfsc: string | null;
  bankName: string | null;
  bankBranch: string | null;
  revealedAt?: string;
  ttlSeconds?: number;
}

function buildQueryString(params?: Record<string, string | undefined>): string {
  if (!params) return '';
  const pairs: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string' && value.trim() && value.trim().toLowerCase() !== 'all') {
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(value.trim())}`);
    }
  }
  return pairs.length > 0 ? `?${pairs.join('&')}` : '';
}

function asArray<T>(res: unknown, keys: string[] = []): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === 'object') {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as T[];
    for (const k of keys) {
      if (Array.isArray(obj[k])) return obj[k] as T[];
    }
  }
  return [];
}

export interface CalendarCategoryItem {
  id: string;
  name: string;
  color: string;
  isSystem?: boolean;
}

export interface CalendarRoomItem {
  id: string;
  name: string;
  roomType?: string;
  location?: string | null;
  capacity?: number | null;
  amenities?: string | null;
  isActive?: boolean;
}

export interface CalendarRecipientItem {
  id: string;
  name: string;
  email?: string;
  department?: string;
  avatarUrl?: string;
}

export interface CalendarShareItem {
  id?: string;
  recipientId: string;
  recipientName?: string | null;
  recipientEmail?: string | null;
  recipientAvatarUrl?: string | null;
  permission: 'view' | 'edit';
  rsvpStatus?: 'pending' | 'accepted' | 'declined' | 'tentative';
  sharedBy?: string;
}

export interface CalendarReminderPayload {
  id?: string;
  minutesBefore: number;
  channel: 'email' | 'in_app' | 'both';
  customScheduledAt?: string | null;
  customLabel?: string | null;
  status?: string | null;
  dispatchedAt?: string | null;
  lastError?: string | null;
  channelStatus?: Record<string, unknown> | null;
}

export interface CalendarEventRecord {
  id: string;
  masterEventId?: string;
  title: string;
  description?: string;
  startDate: string;
  endDate?: string;
  allDay?: boolean;
  category: string;
  location?: string;
  meetingLink?: string | null;
  status?: 'confirmed' | 'tentative' | 'cancelled' | string;
  visibility?: 'private' | 'team' | 'organization' | string;
  timezone?: string;
  cancelledAt?: string | null;
  cancelledById?: string | null;
  cancelReason?: string | null;
  cancelNote?: string | null;
  userRsvp?: 'pending' | 'accepted' | 'declined' | 'tentative';
  userId?: string;
  tenantId?: string;
  isShared?: boolean;
  userPermission?: 'owner' | 'edit' | 'view';
  organizerName?: string | null;
  organizerEmail?: string | null;
  organizerAvatarUrl?: string | null;
  shares?: CalendarShareItem[];
  reminders?: CalendarReminderPayload[];
  roomId?: string | null;
  room?: { id: string; name: string; location?: string | null } | null;
  recurrenceRule?: string | null;
  recurringSeriesId?: string | null;
  originalStartTime?: string | null;
  isRecurringInstance?: boolean;
  sourceDomain?: string;
  sourceModule?: string | null;
  sourceId?: string;
  sourceUrl?: string | null;
  employeeName?: string;
  employeeInitials?: string;
  avatarUrl?: string;
  priority?: string;
  progress?: number;
  completed?: boolean;
}

export interface CreateCalendarEventPayload {
  title: string;
  startDate: string;
  endDate?: string;
  allDay?: boolean;
  category?: string;
  location?: string;
  meetingLink?: string;
  roomId?: string;
  recurrenceRule?: string;
  recurrenceEndType?: 'never' | 'until' | 'count';
  recurrenceUntil?: string;
  recurrenceCount?: number;
  description?: string;
  visibility?: 'private' | 'team' | 'organization';
  timezone?: string;
  sharedWith?: { recipientId: string; permission: 'view' | 'edit' }[];
  reminders?: CalendarReminderPayload[];
  ignoreConflicts?: boolean;
  sourceModule?: string;
  sourceId?: string;
  sourceUrl?: string;
}

export type CalendarRecurrenceScope =
  | 'this_occurrence'
  | 'this_and_following'
  | 'entire_series'
  | 'all_occurrences';

export interface UpdateCalendarEventPayload extends Partial<CreateCalendarEventPayload> {
  recurrenceScope?: CalendarRecurrenceScope;
  occurrenceDate?: string;
}

export type {
  ConferencingReadiness,
  ExternalCalendarCaldavConnectResult,
  ExternalCalendarOAuthConnectResult,
  ExternalCalendarProviderId,
  ExternalCalendarProviderStatus,
  ExternalCalendarSyncResult,
  ExternalSyncConflictStrategy,
  IcsImportResponse,
};

export interface ImportCalendarIcsPayload {
  icsContent: string;
  category?: string;
  defaultTimezone?: string;
  visibility?: string;
  dryRun?: boolean;
}

export interface ConferencingProviderSummary {
  id: string;
  name: string;
  description?: string;
  configured: boolean;
  enabled: boolean;
  oauthConnected?: boolean;
  isSimulated: boolean;
  readiness: ConferencingReadiness;
  entitled?: boolean;
  connected?: boolean;
  connectedAccountEmail?: string | null;
  setupStage?: string;
  healthStatus?: string;
}

export interface ConferencingRoomProvisionResult {
  providerId: string;
  providerName?: string;
  externalMeetingId?: string;
  roomCode?: string;
  joinUrl?: string;
  hostUrl?: string;
  passcode?: string;
  ics?: string;
  isSimulated?: boolean;
  readiness?: ConferencingReadiness | string;
}

export interface CalendarRecurrencePreviewOccurrence {
  startDate: string;
  endDate: string;
}

export interface CalendarBookingTypeItem {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  hostName?: string | null;
  hostEmail?: string | null;
  timezone: string;
  durationMinutes: number;
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  maxBookingsPerDay?: number | null;
  conferenceProvider?: string | null;
  weeklyAvailability?: Record<string, { start: string; end: string }[]>;
  isActive: boolean;
}

export interface CalendarBookingAppointmentItem {
  id: string;
  bookingTypeId?: string;
  slug?: string;
  title?: string;
  dateYmd: string;
  startTime: string;
  endTime: string;
  timezone?: string;
  inviteeName: string;
  inviteeEmail: string;
  notes?: string | null;
  status: string;
  conferenceProvider?: string | null;
  joinUrl?: string | null;
  cancelToken?: string | null;
}

export interface PublicBookingMetadata {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  hostName?: string | null;
  timezone: string;
  durationMinutes: number;
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  maxBookingsPerDay?: number | null;
  conferenceProvider?: string | null;
  weeklyAvailability?: Record<string, { start: string; end: string }[]>;
  isActive: boolean;
  workspaceName?: string | null;
  workspaceLogoUrl?: string | null;
}

export interface PublicBookingSlotItem {
  startTime: string;
  endTime: string;
  startIso?: string;
  endIso?: string;
}

export interface PublicBookingSlotsResponse {
  bookingTypeId: string;
  slug: string;
  dateYmd: string;
  weekday: string;
  timezone: string;
  durationMinutes: number;
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  maxBookingsPerDay?: number | null;
  confirmedCount: number;
  dailyLimitReached: boolean;
  remainingCapacity?: number | null;
  slots: PublicBookingSlotItem[];
}

export interface PublicBookingConfirmation {
  booking: {
    id: string;
    bookingTypeId?: string;
    dateYmd: string;
    startTime: string;
    endTime: string;
    timezone: string;
    inviteeName: string;
    inviteeEmail: string;
    notes?: string | null;
    status: string;
    conferenceProvider?: string | null;
    joinUrl?: string | null;
  };
  joinUrl?: string | null;
  roomCode?: string | null;
  passcode?: string | null;
  cancelToken?: string | null;
  ics?: string | null;
}

export const hrmsApi = {
  // ── Tenant & Auth ──────────────────────────────────────────────
  async resolveTenant(slug: string): Promise<TenantInfo> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/auth/public/tenant/resolve?slug=${encodeURIComponent(slug)}`,
      { skipAuth: true }
    );
    return {
      resolved: Boolean(res.resolved),
      id: typeof res.id === 'string' ? res.id : undefined,
      name: typeof res.name === 'string' ? res.name : 'Master HRMS',
      slug: typeof res.slug === 'string' ? res.slug : slug,
      primaryColor: typeof res.primaryColor === 'string' ? res.primaryColor : '#FF6B00',
      timezone:
        typeof res.timezone === 'string' && res.timezone.trim()
          ? res.timezone
          : resolveDeviceTimeZone(),
    };
  },

  async login(
    identifier: string,
    password: string,
    tenantSlug?: string,
    opts?: { mode?: 'email' | 'phone'; dialCode?: string }
  ) {
    const isPhone = opts?.mode === 'phone';
    const body = isPhone
      ? {
          phone: identifier.trim(),
          dialCode: opts?.dialCode || '+91',
          password,
        }
      : {
          email: identifier.trim().toLowerCase(),
          password,
        };
    return apiRequest<Record<string, unknown>>('/api/v1/auth/login', {
      method: 'POST',
      skipAuth: true,
      tenantSlug: tenantSlug || undefined,
      body,
    });
  },

  async verifyOtp(mfaToken: string, code: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/2fa/verify-login', {
      method: 'POST',
      skipAuth: true,
      body: { mfaToken, code },
    });
  },

  async resendOtp(mfaToken: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/2fa/resend', {
      method: 'POST',
      skipAuth: true,
      body: { mfaToken },
    });
  },

  async refreshAccessToken(refreshToken: string, sessionId?: string | null) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/refresh', {
      method: 'POST',
      skipAuth: true,
      body: { refreshToken, ...(sessionId ? { sessionId } : {}) },
    });
  },

  async unlockSession(password?: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/unlock', {
      method: 'POST',
      body: password ? { password } : {},
    });
  },

  async getAuthMe() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/auth/me');
    const data = unwrapData<Record<string, unknown>>(res, res);
    const profile = (data.profile as Record<string, unknown>) || {};
    const tenantRaw = (data.tenant as Record<string, unknown>) || (profile.tenant as Record<string, unknown>) || null;
    return {
      id: String(data.id || ''),
      email: String(data.email || ''),
      tenantId: typeof data.tenantId === 'string' ? data.tenantId : typeof data.tenant_id === 'string' ? data.tenant_id : null,
      fullName:
        typeof profile.fullName === 'string'
          ? profile.fullName
          : typeof profile.full_name === 'string'
            ? profile.full_name
            : undefined,
      avatarUrl: typeof profile.avatarUrl === 'string' ? profile.avatarUrl : undefined,
      designation: typeof data.designation === 'string' ? data.designation : typeof profile.designation === 'string' ? profile.designation : undefined,
      department: typeof profile.department === 'string' ? profile.department : undefined,
      roles: Array.isArray(data.roles) ? data.roles.map(String) : [],
      workspaceRole:
        data.workspaceRole && typeof data.workspaceRole === 'object'
          ? (data.workspaceRole as {
              id?: string;
              name?: string;
              description?: string | null;
              isActive?: boolean;
              isSystem?: boolean;
            })
          : null,
      permissions: Array.isArray(data.permissions) ? data.permissions.map(String) : [],
      deniedPermissions: Array.isArray(data.deniedPermissions) ? data.deniedPermissions.map(String) : [],
      permissionScopes:
        data.permissionScopes && typeof data.permissionScopes === 'object'
          ? (data.permissionScopes as Record<string, string>)
          : {},
      permissionVersion: typeof data.permissionVersion === 'number' ? data.permissionVersion : 1,
      coreModules: Array.isArray(data.coreModules)
        ? (data.coreModules as Array<{ key: string; label?: string; effectiveEnabled?: boolean }>)
        : [],
      enabledModules: Array.isArray(data.enabledModules) ? data.enabledModules.map(String) : [],
      activeAddons: Array.isArray(data.activeAddons) ? data.activeAddons.map(String) : [],
      allowedDashboards: Array.isArray(data.allowedDashboards) ? data.allowedDashboards.map(String) : [],
      tenant: tenantRaw
        ? {
            id: typeof tenantRaw.id === 'string' ? tenantRaw.id : undefined,
            name: typeof tenantRaw.name === 'string' ? tenantRaw.name : undefined,
            slug: typeof tenantRaw.slug === 'string' ? tenantRaw.slug : undefined,
            logoUrl:
              typeof tenantRaw.logoUrl === 'string'
                ? tenantRaw.logoUrl
                : typeof tenantRaw.logo_url === 'string'
                  ? tenantRaw.logo_url
                  : undefined,
            primaryColor: typeof tenantRaw.primaryColor === 'string' ? tenantRaw.primaryColor : undefined,
            timezone: typeof tenantRaw.timezone === 'string' ? tenantRaw.timezone : undefined,
          }
        : null,
    };
  },

  async logout(tokenOverride?: string | null) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/logout', {
      method: 'POST',
      skipAuth: Boolean(tokenOverride),
      headers: tokenOverride ? { Authorization: `Bearer ${tokenOverride}` } : undefined,
    });
  },

  async getActiveSessions() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/auth/sessions');
    const data = unwrapData<Record<string, unknown>>(res, res);
    const list = Array.isArray(data.sessions) ? data.sessions : [];
    return list.map((item) => {
      const row = item as Record<string, unknown>;
      return {
        id: String(row.id || ''),
        deviceType: typeof row.deviceType === 'string' ? row.deviceType : 'desktop',
        browser: typeof row.browser === 'string' ? row.browser : null,
        operatingSystem: typeof row.operatingSystem === 'string' ? row.operatingSystem : null,
        ipAddress: typeof row.ipAddress === 'string' ? row.ipAddress : null,
        country: typeof row.country === 'string' ? row.country : null,
        city: typeof row.city === 'string' ? row.city : null,
        createdAt: typeof row.createdAt === 'string' ? row.createdAt : null,
        lastActiveAt: typeof row.lastActiveAt === 'string' ? row.lastActiveAt : null,
        expiresAt: typeof row.expiresAt === 'string' ? row.expiresAt : null,
        isCurrent: Boolean(row.isCurrent),
      };
    });
  },

  async revokeSession(sessionId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/auth/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' }
    );
  },

  async revokeAllSessions(exceptCurrent = true) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/sessions/revoke-all', {
      method: 'POST',
      body: { exceptCurrent },
    });
  },

  async getMySecurityActivity(limit = 20) {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 30);
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/auth/security-activity?limit=${safeLimit}`
    );
    const data = unwrapData<Record<string, unknown>>(res, res);
    const list = Array.isArray(data.activities) ? data.activities : [];
    return list.map((item) => {
      const row = item as Record<string, unknown>;
      return {
        id: String(row.id || ''),
        source:
          row.source === 'login_history' || row.source === 'platform_audit'
            ? row.source
            : ('audit_log' as const),
        action: String(row.action || 'SECURITY_EVENT'),
        category: typeof row.category === 'string' ? row.category : 'auth',
        outcome: typeof row.outcome === 'string' ? row.outcome : 'SUCCESS',
        severity: typeof row.severity === 'string' ? row.severity : 'info',
        ipAddress: typeof row.ipAddress === 'string' ? row.ipAddress : null,
        userAgent: typeof row.userAgent === 'string' ? row.userAgent : null,
        browser: typeof row.browser === 'string' ? row.browser : null,
        os: typeof row.os === 'string' ? row.os : null,
        deviceType: typeof row.deviceType === 'string' ? row.deviceType : null,
        location: typeof row.location === 'string' ? row.location : null,
        createdAt: typeof row.createdAt === 'string' ? row.createdAt : null,
      };
    });
  },

  async forgotPassword(email: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/forgot-password', {
      method: 'POST',
      skipAuth: true,
      body: { email: email.trim().toLowerCase() },
    });
  },

  async verifyResetOtp(email: string, code: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/verify-reset-otp', {
      method: 'POST',
      skipAuth: true,
      body: { email: email.trim().toLowerCase(), code },
    });
  },

  async resetPassword(email: string, code: string, newPassword: string, token?: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/reset-password', {
      method: 'POST',
      skipAuth: true,
      body: {
        email: email.trim().toLowerCase(),
        code,
        ...(token ? { token } : {}),
        newPassword,
      },
    });
  },

  async getOAuthConfig() {
    return apiRequest<Record<string, { enabled?: boolean; configured?: boolean }>>(
      '/api/v1/auth/oauth/config',
      { skipAuth: true, timeoutMs: 6000 }
    );
  },

  async exchangeHandoff(code: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/exchange-handoff', {
      method: 'POST',
      skipAuth: true,
      body: { code: code.trim(), client: 'mobile' },
    });
  },

  async verifyEmailCode(email: string, code: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/verify-email', {
      method: 'POST',
      skipAuth: true,
      body: { email: email.trim().toLowerCase(), code: code.trim() },
    });
  },

  async requestChangePasswordOtp(currentPassword: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/change-password/request-otp', {
      method: 'POST',
      body: { currentPassword },
    });
  },

  async changePassword(payload: { currentPassword: string; newPassword: string; otp: string }) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/change-password', {
      method: 'POST',
      body: {
        currentPassword: payload.currentPassword,
        newPassword: payload.newPassword,
        otp: payload.otp.trim(),
        otpCode: payload.otp.trim(),
      },
    });
  },

  // ── Employee Dashboard & Attendance ────────────────────────────
  async getDashboard(): Promise<DashboardPayload> {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/dashboard');
    return unwrapData<DashboardPayload>(res, {});
  },

  async getAttendanceStatus() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/attendance/status');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getAttendanceRecords(params?: { month?: number; year?: number; scope?: 'all' | 'month' | 'year'; limit?: number }) {
    const qs = buildQueryString(
      params
        ? {
            month: params.month !== undefined ? String(params.month) : undefined,
            year: params.year !== undefined ? String(params.year) : undefined,
            scope: params.scope,
            limit: params.limit !== undefined ? String(params.limit) : undefined,
          }
        : { scope: 'all', limit: '400' }
    );
    const res = await apiRequest<unknown>(`/api/v1/me/attendance/records${qs}`);
    return asArray<Record<string, unknown>>(res, ['records', 'items']);
  },

  async punchAttendance(payload: {
    punchType: 'check_in' | 'check_out';
    captureMode?: string;
    latitude?: number | null;
    longitude?: number | null;
    accuracyMeters?: number | null;
    selfiePhotoUrl?: string | null;
    note?: string;
    idempotencyKey?: string;
  }) {
    if (payload.captureMode === 'selfie_mobile' || payload.captureMode === 'field_gps') {
      return apiRequest<Record<string, unknown>>('/api/v1/me/smart-attendance/punch', {
        method: 'POST',
        body: payload,
        idempotencyKey: payload.idempotencyKey,
      });
    }
    return apiRequest<Record<string, unknown>>('/api/v1/me/attendance/punch', {
      method: 'POST',
      idempotencyKey: payload.idempotencyKey,
      body: {
        type: payload.punchType,
        captureMode: payload.captureMode,
        latitude: payload.latitude ?? undefined,
        longitude: payload.longitude ?? undefined,
        notes: payload.note || (payload.captureMode === 'wfh' ? 'Work From Home' : undefined),
      },
    });
  },

  async getSmartAttendanceStatus() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/smart-attendance/my-status');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async enrollSmartAttendanceFace(selfiePhotoUrl: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/smart-attendance/enroll-face', {
      method: 'POST',
      body: { selfiePhotoUrl },
    });
  },

  async fieldVisitCheckIn(payload: {
    clientName: string;
    siteAddress?: string;
    purpose?: string;
    latitude?: number | null;
    longitude?: number | null;
    selfiePhotoUrl?: string | null;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/smart-attendance/field-visits/check-in', {
      method: 'POST',
      body: payload,
    });
  },

  async fieldVisitCheckOut(
    visitId: string,
    payload: { latitude?: number | null; longitude?: number | null; outcomeNotes?: string }
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/smart-attendance/field-visits/${encodeURIComponent(visitId)}/check-out`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async syncOfflinePunches(punches: OfflinePunchItem[]) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/smart-attendance/offline-sync', {
      method: 'POST',
      body: { punches },
    });
  },

  // ── 5 Productivity Apps (Chat, Calendar, Task, Reminder, To-Do) ─
  async getChats() {
    const res = await apiRequest<unknown>('/api/chat/conversations');
    return asArray<Record<string, unknown>>(res, ['conversations', 'threads', 'items']);
  },

  async getChatMessages(threadId: string) {
    const res = await apiRequest<unknown>(`/api/chat/conversations/${encodeURIComponent(threadId)}/messages`);
    return asArray<Record<string, unknown>>(res, ['messages', 'items']);
  },

  async sendChatMessage(threadId: string, content: string) {
    return apiRequest<Record<string, unknown>>('/api/chat/messages', {
      method: 'POST',
      body: { threadId, content },
    });
  },

  async getCalendarEvents(params?: {
    startDate?: string;
    endDate?: string;
    category?: string;
    status?: string;
    visibility?: string;
    organizerId?: string;
    attendeeId?: string;
    roomId?: string;
    search?: string;
  }): Promise<CalendarEventRecord[]> {
    const qs = new URLSearchParams();
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.visibility && params.visibility !== 'all') qs.set('visibility', params.visibility);
    if (params?.organizerId && params.organizerId !== 'all') qs.set('organizerId', params.organizerId);
    if (params?.attendeeId && params.attendeeId !== 'all') qs.set('attendeeId', params.attendeeId);
    if (params?.roomId && params.roomId !== 'all') qs.set('roomId', params.roomId);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest<unknown>(`/api/calendar/events${suffix}`);
    return asArray<CalendarEventRecord>(res, ['events', 'items']);
  },

  async getCalendarEvent(id: string): Promise<CalendarEventRecord> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/calendar/events/${encodeURIComponent(id)}`
    );
    return unwrapData<CalendarEventRecord>(res, {} as CalendarEventRecord);
  },

  async getCompositeCalendarEvents(
    isHr: boolean,
    params?: { startDate?: string; endDate?: string; category?: string }
  ): Promise<CalendarEventRecord[]> {
    const qs = new URLSearchParams();
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const primaryPath = isHr ? `/api/v1/hr/calendar/events${suffix}` : `/api/v1/me/calendar/events${suffix}`;
    try {
      const res = await apiRequest<unknown>(primaryPath);
      return asArray<CalendarEventRecord>(res, ['events', 'items']);
    } catch (err) {
      const code = err instanceof ApiError ? String(err.code || '').toUpperCase() : '';
      if (
        isHr &&
        err instanceof ApiError &&
        (err.status === 403 || err.status === 401) &&
        code !== 'RBAC_EXPLICIT_DENY' &&
        code !== 'PERMISSION_DENIED'
      ) {
        const fallback = await apiRequest<unknown>(`/api/v1/me/calendar/events${suffix}`);
        return asArray<CalendarEventRecord>(fallback, ['events', 'items']);
      }
      throw err;
    }
  },

  async getCalendarCategories(): Promise<CalendarCategoryItem[]> {
    const res = await apiRequest<unknown>('/api/calendar/categories');
    return asArray<CalendarCategoryItem>(res, ['categories', 'items']);
  },

  async createCalendarCategory(payload: { name: string; color: string }) {
    return apiRequest<Record<string, unknown>>('/api/calendar/categories', {
      method: 'POST',
      body: payload,
    });
  },

  async getCalendarRooms(): Promise<CalendarRoomItem[]> {
    const res = await apiRequest<unknown>('/api/calendar/rooms');
    return asArray<CalendarRoomItem>(res, ['rooms', 'items']);
  },

  async getCalendarEligibleRecipients(query?: string): Promise<CalendarRecipientItem[]> {
    const suffix = query && query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    const res = await apiRequest<unknown>(`/api/calendar/eligible-recipients${suffix}`);
    return asArray<CalendarRecipientItem>(res, ['recipients', 'users', 'items']);
  },

  async createCalendarEvent(payload: CreateCalendarEventPayload) {
    return apiRequest<Record<string, unknown>>('/api/calendar/events', {
      method: 'POST',
      body: payload,
    });
  },

  async updateCalendarEvent(id: string, payload: UpdateCalendarEventPayload) {
    return apiRequest<Record<string, unknown>>(`/api/calendar/events/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
  },

  async cancelCalendarEvent(
    id: string,
    scopeOrOptions?:
      | CalendarRecurrenceScope
      | {
          recurrenceScope?: CalendarRecurrenceScope;
          occurrenceDate?: string;
          reason?: string;
          note?: string;
        }
  ) {
    const body =
      typeof scopeOrOptions === 'string'
        ? { recurrenceScope: scopeOrOptions }
        : scopeOrOptions && typeof scopeOrOptions === 'object'
          ? {
              ...(scopeOrOptions.recurrenceScope ? { recurrenceScope: scopeOrOptions.recurrenceScope } : {}),
              ...(scopeOrOptions.occurrenceDate ? { occurrenceDate: scopeOrOptions.occurrenceDate } : {}),
              ...(scopeOrOptions.reason ? { reason: scopeOrOptions.reason } : {}),
              ...(scopeOrOptions.note ? { note: scopeOrOptions.note } : {}),
            }
          : {};
    return apiRequest<Record<string, unknown>>(`/api/calendar/events/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body,
    });
  },

  async deleteCalendarEvent(
    id: string,
    recurrenceScope?: 'this_occurrence' | 'this_and_following' | 'entire_series',
    occurrenceDate?: string
  ) {
    const qs = new URLSearchParams();
    if (recurrenceScope) qs.set('recurrenceScope', recurrenceScope);
    if (occurrenceDate) qs.set('occurrenceDate', occurrenceDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<Record<string, unknown>>(
      `/api/calendar/events/${encodeURIComponent(id)}${suffix}`,
      {
        method: 'DELETE',
      }
    );
  },

  async rsvpCalendarEvent(id: string, rsvpStatus: 'pending' | 'accepted' | 'declined' | 'tentative') {
    return apiRequest<Record<string, unknown>>(`/api/calendar/events/${encodeURIComponent(id)}/rsvp`, {
      method: 'POST',
      body: { rsvpStatus },
    });
  },

  async shareCalendarEvent(id: string, recipientId: string, permission: 'view' | 'edit' = 'view') {
    return apiRequest<Record<string, unknown>>(`/api/calendar/events/${encodeURIComponent(id)}/share`, {
      method: 'POST',
      body: { recipientId, permission },
    });
  },

  async revokeCalendarEventShare(id: string, recipientId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/calendar/events/${encodeURIComponent(id)}/share/${encodeURIComponent(recipientId)}`,
      { method: 'DELETE' }
    );
  },

  async checkCalendarConflicts(payload: {
    startDate: string;
    endDate: string;
    attendeeIds?: string[];
    roomId?: string;
    excludeEventId?: string;
  }) {
    const res = await apiRequest<Record<string, unknown>>('/api/calendar/check-conflicts', {
      method: 'POST',
      body: payload,
    });
    return unwrapData<Record<string, unknown>>(res, res);
  },

  async previewCalendarRecurrence(payload: {
    startDate: string;
    recurrenceRule: string;
    recurrenceEndType?: string;
    recurrenceCount?: number;
    recurrenceUntil?: string;
    maxOccurrences?: number;
    timezone?: string;
  }): Promise<CalendarRecurrencePreviewOccurrence[]> {
    const res = await apiRequest<Record<string, unknown>>('/api/calendar/recurrence/preview', {
      method: 'POST',
      body: payload,
    });
    const inner = unwrapData<{ occurrences?: CalendarRecurrencePreviewOccurrence[] }>(res, {});
    return Array.isArray(inner.occurrences) ? inner.occurrences : [];
  },

  async getCalendarAuditLogs(id: string): Promise<Record<string, unknown>[]> {
    const res = await apiRequest<unknown>(`/api/calendar/events/${encodeURIComponent(id)}/audit-logs`);
    return asArray<Record<string, unknown>>(res, ['logs', 'items']);
  },

  async importCalendarIcs(payload: ImportCalendarIcsPayload): Promise<IcsImportResponse> {
    const res = await apiRequest<Record<string, unknown>>('/api/calendar/import/ics', {
      method: 'POST',
      body: {
        icsContent: payload.icsContent,
        ...(payload.category ? { category: payload.category } : {}),
        ...(payload.defaultTimezone ? { defaultTimezone: payload.defaultTimezone } : {}),
        ...(payload.visibility ? { visibility: payload.visibility } : {}),
        ...(typeof payload.dryRun === 'boolean' ? { dryRun: payload.dryRun } : {}),
      },
      timeoutMs: 45000,
    });
    const inner = unwrapData<Record<string, unknown>>(res, res);
    const summaryRaw =
      inner && typeof inner.summary === 'object' && inner.summary
        ? (inner.summary as Record<string, unknown>)
        : {};
    return {
      success: Boolean(res?.success ?? true),
      dryRun: Boolean(inner?.dryRun ?? payload.dryRun),
      calendarName: typeof inner?.calendarName === 'string' ? inner.calendarName : null,
      summary: normalizeIcsImportSummary(summaryRaw),
      importedEventIds: Array.isArray(inner?.importedEventIds)
        ? inner.importedEventIds.map((x) => String(x))
        : [],
      events: Array.isArray(inner?.events)
        ? (inner.events as IcsImportResponse['events'])
        : [],
    };
  },

  async getExternalCalendarProviders(): Promise<ExternalCalendarProviderStatus[]> {
    const res = await apiRequest<unknown>('/api/calendar/external-sync/providers');
    return asArray<ExternalCalendarProviderStatus>(res, ['providers', 'items']);
  },

  async connectExternalCalendarOAuth(
    provider: 'google' | 'outlook',
    payload?: { redirectUri?: string; returnPath?: string }
  ): Promise<ExternalCalendarOAuthConnectResult> {
    const endpoint =
      provider === 'google'
        ? '/api/calendar/google-sync/connect'
        : '/api/calendar/outlook-sync/connect';
    const res = await apiRequest<Record<string, unknown>>(endpoint, {
      method: 'POST',
      body: payload || {},
    });
    const inner = unwrapData<Record<string, unknown>>(res, res);
    const authUrl = String(inner?.authUrl || inner?.authorizeUrl || '').trim();
    return {
      provider,
      authUrl,
      authorizeUrl: typeof inner?.authorizeUrl === 'string' ? inner.authorizeUrl : authUrl,
      callbackUrl: typeof inner?.callbackUrl === 'string' ? inner.callbackUrl : undefined,
      state: typeof inner?.state === 'string' ? inner.state : undefined,
    };
  },

  async connectIosCalendarCaldav(payload: {
    appleId: string;
    appSpecificPassword: string;
    caldavUrl?: string;
  }): Promise<ExternalCalendarCaldavConnectResult> {
    const res = await apiRequest<Record<string, unknown>>('/api/calendar/ios-sync/connect', {
      method: 'POST',
      body: {
        appleId: payload.appleId.trim(),
        appSpecificPassword: payload.appSpecificPassword,
        ...(payload.caldavUrl?.trim() ? { caldavUrl: payload.caldavUrl.trim() } : {}),
      },
      timeoutMs: 35000,
    });
    const inner = unwrapData<Record<string, unknown>>(res, res);
    return {
      provider: 'ios',
      connected: Boolean(inner?.connected),
      accountEmail: typeof inner?.accountEmail === 'string' ? inner.accountEmail : null,
      calendarUrl: typeof inner?.calendarUrl === 'string' ? inner.calendarUrl : null,
      status: String(inner?.status || (inner?.connected ? 'connected' : 'not_connected')),
    };
  },

  async syncExternalCalendar(
    provider: ExternalCalendarProviderId,
    payload?: { conflictStrategy?: ExternalSyncConflictStrategy }
  ): Promise<ExternalCalendarSyncResult> {
    const endpoint =
      provider === 'google'
        ? '/api/calendar/google-sync'
        : provider === 'outlook'
          ? '/api/calendar/outlook-sync'
          : '/api/calendar/ios-sync';
    const res = await apiRequest<Record<string, unknown>>(endpoint, {
      method: 'POST',
      body: payload?.conflictStrategy ? { conflictStrategy: payload.conflictStrategy } : {},
      timeoutMs: 60000,
    });
    const inner = unwrapData<Record<string, unknown>>(res, res);
    const pulled = (inner?.pulled || {}) as Record<string, unknown>;
    const pushed = (inner?.pushed || {}) as Record<string, unknown>;
    return {
      success: Boolean(res?.success ?? true),
      implemented: Boolean(res?.implemented ?? true),
      provider,
      status: String(inner?.status || 'synced'),
      syncedAt: String(inner?.syncedAt || new Date().toISOString()),
      pulled: {
        created: Number(pulled.created) || 0,
        updated: Number(pulled.updated) || 0,
        deleted: Number(pulled.deleted) || 0,
      },
      pushed: {
        created: Number(pushed.created) || 0,
        updated: Number(pushed.updated) || 0,
        deleted: Number(pushed.deleted) || 0,
      },
      conflicts: Array.isArray(inner?.conflicts)
        ? (inner.conflicts as ExternalCalendarSyncResult['conflicts'])
        : [],
      syncCursor: typeof inner?.syncCursor === 'string' ? inner.syncCursor : null,
    };
  },

  async disconnectExternalCalendar(
    provider: ExternalCalendarProviderId
  ): Promise<{ provider: ExternalCalendarProviderId; connected: boolean; status: string }> {
    const endpoint =
      provider === 'google'
        ? '/api/calendar/google-sync/disconnect'
        : provider === 'outlook'
          ? '/api/calendar/outlook-sync/disconnect'
          : '/api/calendar/ios-sync/disconnect';
    const res = await apiRequest<Record<string, unknown>>(endpoint, {
      method: 'POST',
      body: {},
    });
    const inner = unwrapData<Record<string, unknown>>(res, res);
    return {
      provider,
      connected: Boolean(inner?.connected),
      status: String(inner?.status || 'not_connected'),
    };
  },

  async getConferencingProviders(): Promise<ConferencingProviderSummary[]> {
    try {
      const mkt = await apiRequest<Record<string, unknown>>('/api/video-conferencing/marketplace');
      const inner = unwrapData<{ providers?: Array<Record<string, any>> }>(mkt, {});
      if (Array.isArray(inner.providers) && inner.providers.length > 0) {
        return inner.providers.map((p) => {
          const entitled = Boolean(p.entitlement?.entitled);
          const oauthConnected = Boolean(p.connection?.connected);
          const healthStatus = String(p.connection?.healthStatus || '');
          const setupStage = String(p.setupStage || '');
          const rawReadiness =
            typeof p.readiness === 'string'
              ? p.readiness
              : typeof p.connection?.readiness === 'string'
                ? p.connection.readiness
                : undefined;
          const readiness = resolveConferencingReadiness({
            id: String(p.id),
            configured: oauthConnected,
            enabled: entitled,
            entitled,
            oauthConnected,
            connected: oauthConnected,
            isSimulated: false,
            readiness: rawReadiness,
            setupStage,
            healthStatus,
          });
          return {
            id: String(p.id),
            name: String(p.name || p.id),
            description: typeof p.description === 'string' ? p.description : undefined,
            configured: oauthConnected,
            enabled: entitled,
            oauthConnected,
            isSimulated: false,
            readiness,
            entitled,
            connected: oauthConnected,
            connectedAccountEmail: p.connection?.connectedAccountEmail || null,
            setupStage,
            healthStatus,
          };
        });
      }
    } catch {
      // Fallback to calendar conferencing providers list
    }
    const res = await apiRequest<unknown>('/api/calendar/conferencing/providers');
    return asArray<Record<string, unknown>>(res, ['providers', 'items']).map((p) => {
      const configured = Boolean(p.configured);
      const enabled = p.enabled !== false;
      const oauthConnected = Boolean(p.oauthConnected ?? p.connected);
      const readiness = resolveConferencingReadiness({
        id: String(p.id || ''),
        configured,
        enabled,
        oauthConnected,
        isSimulated: false,
        readiness: typeof p.readiness === 'string' ? p.readiness : undefined,
      });
      return {
        id: String(p.id || ''),
        name: String(p.name || p.id || ''),
        description: typeof p.description === 'string' ? p.description : undefined,
        configured,
        enabled,
        oauthConnected,
        isSimulated: false,
        readiness,
        entitled: typeof p.entitled === 'boolean' ? p.entitled : undefined,
        connected: oauthConnected,
        connectedAccountEmail:
          typeof p.connectedAccountEmail === 'string' ? p.connectedAccountEmail : null,
      };
    });
  },

  async getMeetingProvidersAvailability(): Promise<Array<Record<string, unknown>>> {
    const res = await apiRequest<Record<string, unknown>>(
      '/api/integrations/productivity/meetings/availability'
    );
    return asArray<Record<string, unknown>>(res, ['providers', 'data', 'items']);
  },

  async startMeetingProviderOAuth(
    oauthId: string,
    payload?: { returnPath?: string; oauthFlow?: 'tab' | 'redirect' }
  ) {
    return apiRequest<{ success?: boolean; authUrl?: string; authorizeUrl?: string }>(
      `/api/integrations/productivity/meetings/${encodeURIComponent(oauthId)}/oauth/start`,
      { method: 'POST', body: payload || {} }
    );
  },

  async provisionConferencingRoom(payload: {
    providerId: string;
    title: string;
    startIso: string;
    durationMinutes: number;
    hostEmail?: string;
    hostName?: string;
    sourceModule?: string;
    passcodeProtected?: boolean;
    customPasscode?: string;
    waitingRoom?: boolean;
    hostVideo?: boolean;
    participantVideo?: boolean;
    muteOnEntry?: boolean;
    autoRecording?: 'none' | 'local' | 'cloud';
    attendeeEmails?: string[];
    referenceId?: string;
  }): Promise<ConferencingRoomProvisionResult> {
    if (payload.providerId === 'jitsi') {
      const res = await apiRequest<Record<string, unknown>>('/api/calendar/conferencing/rooms', {
        method: 'POST',
        body: {
          providerId: 'jitsi',
          title: payload.title,
          startIso: payload.startIso,
          durationMinutes: payload.durationMinutes,
        },
      });
      return unwrapData<ConferencingRoomProvisionResult>(res, {} as ConferencingRoomProvisionResult);
    }

    const res = await apiRequest<Record<string, unknown>>('/api/video-conferencing/meetings', {
      method: 'POST',
      body: {
        title: payload.title,
        mode: 'online',
        providerId: payload.providerId,
        startIso: payload.startIso,
        durationMinutes: payload.durationMinutes,
        hostEmail: payload.hostEmail,
        hostName: payload.hostName,
        sourceModule: payload.sourceModule || 'calendar',
        passcodeProtected: payload.passcodeProtected,
        attendeeEmails: payload.attendeeEmails,
        options: {
          passcodeProtected: payload.passcodeProtected,
          passcode: payload.customPasscode || undefined,
          waitingRoom: payload.waitingRoom,
          hostVideo: payload.hostVideo,
          participantVideo: payload.participantVideo,
          muteOnEntry: payload.muteOnEntry,
          autoRecording: payload.autoRecording,
          attendeeEmails: payload.attendeeEmails,
        },
      },
    });
    return unwrapData<ConferencingRoomProvisionResult>(res, {} as ConferencingRoomProvisionResult);
  },

  async getVideoConferenceMarketplace(): Promise<Record<string, unknown>> {
    const res = await apiRequest<Record<string, unknown>>('/api/video-conferencing/marketplace');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getVideoMeetings(params?: { sourceModule?: string; status?: string }): Promise<Record<string, unknown>[]> {
    const qs = new URLSearchParams();
    if (params?.sourceModule) qs.set('sourceModule', params.sourceModule);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest<unknown>(`/api/video-conferencing/meetings${suffix}`);
    return asArray<Record<string, unknown>>(res, ['data', 'meetings', 'items']);
  },

  async cancelVideoMeeting(id: string, reason?: string): Promise<Record<string, unknown>> {
    return apiRequest<Record<string, unknown>>(`/api/video-conferencing/meetings/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: { reason: reason || 'Cancelled from mobile', notifyAttendees: true },
    });
  },

  async getCalendarBookingTypes(): Promise<CalendarBookingTypeItem[]> {
    const res = await apiRequest<unknown>('/api/calendar/bookings/types');
    return asArray<CalendarBookingTypeItem>(res, ['types', 'items']);
  },

  async getCalendarBookingAppointments(params?: {
    status?: string;
    dateYmd?: string;
    bookingTypeId?: string;
    slug?: string;
  }): Promise<CalendarBookingAppointmentItem[]> {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.dateYmd) qs.set('dateYmd', params.dateYmd);
    if (params?.bookingTypeId) qs.set('bookingTypeId', params.bookingTypeId);
    if (params?.slug) qs.set('slug', params.slug);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest<unknown>(`/api/calendar/bookings/appointments${suffix}`);
    return asArray<CalendarBookingAppointmentItem>(res, ['appointments', 'items']);
  },

  async cancelCalendarBookingAppointment(id: string, reason?: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/calendar/bookings/appointments/${encodeURIComponent(id)}/cancel`,
      {
        method: 'POST',
        body: reason ? { reason } : {},
      }
    );
  },

  async getPublicBookingMetadata(tenantId: string, slug: string): Promise<PublicBookingMetadata> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/calendar/public/bookings/${encodeURIComponent(tenantId)}/${encodeURIComponent(slug)}`,
      { skipAuth: true }
    );
    return unwrapData<PublicBookingMetadata>(res, {} as PublicBookingMetadata);
  },

  async getPublicBookingSlots(
    tenantId: string,
    slug: string,
    dateYmd: string
  ): Promise<PublicBookingSlotsResponse> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/calendar/public/bookings/${encodeURIComponent(tenantId)}/${encodeURIComponent(slug)}/slots?date=${encodeURIComponent(dateYmd)}`,
      { skipAuth: true }
    );
    return unwrapData<PublicBookingSlotsResponse>(res, {} as PublicBookingSlotsResponse);
  },

  async createPublicBooking(
    tenantId: string,
    slug: string,
    payload: {
      dateYmd: string;
      startTime: string;
      inviteeName: string;
      inviteeEmail: string;
      notes?: string;
    }
  ): Promise<PublicBookingConfirmation> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/calendar/public/bookings/${encodeURIComponent(tenantId)}/${encodeURIComponent(slug)}/book`,
      {
        method: 'POST',
        body: payload,
        skipAuth: true,
      }
    );
    return unwrapData<PublicBookingConfirmation>(res, {} as PublicBookingConfirmation);
  },

  async cancelPublicBooking(tenantId: string, cancelToken: string, reason?: string) {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/calendar/public/bookings/${encodeURIComponent(tenantId)}/cancel/${encodeURIComponent(cancelToken)}`,
      {
        method: 'POST',
        body: reason ? { reason } : {},
        skipAuth: true,
      }
    );
    return unwrapData<Record<string, unknown>>(res, res);
  },

  async getTasks(opts?: {
    scope?: 'mine' | 'team' | 'all';
    tag?: string;
    dueBucket?: string;
    search?: string;
  }) {
    const qs = buildQueryString(
      opts
        ? {
            scope: opts.scope,
            tag: opts.tag,
            dueBucket: opts.dueBucket,
            search: opts.search,
          }
        : undefined
    );
    const res = await apiRequest<unknown>(`/api/todos${qs}`);
    return asArray<Record<string, unknown>>(res, ['todos', 'tasks', 'items']);
  },

  async getTasksWithMeta(opts?: {
    scope?: 'mine' | 'team' | 'all';
    tag?: string;
    dueBucket?: string;
    search?: string;
  }): Promise<{
    items: Record<string, unknown>[];
    bucketCounts: { all: number; dueSoon: number; upcoming: number; overdue: number; completed: number };
    folderCounts: Record<string, { total: number; open: number; overdue: number; completed: number }>;
  }> {
    const qs = buildQueryString(
      opts
        ? {
            scope: opts.scope,
            tag: opts.tag,
            dueBucket: opts.dueBucket,
            search: opts.search,
          }
        : undefined
    );
    const res = await apiRequest<Record<string, unknown>>(`/api/todos${qs}`);
    const items = asArray<Record<string, unknown>>(res, ['todos', 'tasks', 'items']);
    const meta = (res && typeof res === 'object' ? (res.meta as Record<string, unknown> | undefined) : undefined) || {};
    const bucketCounts = (meta.bucketCounts as {
      all: number;
      dueSoon: number;
      upcoming: number;
      overdue: number;
      completed: number;
    } | undefined) || {
      all: items.length,
      dueSoon: 0,
      upcoming: items.filter((i) => !i.completed).length,
      overdue: 0,
      completed: items.filter((i) => Boolean(i.completed)).length,
    };
    const folderCounts =
      (meta.folderCounts as Record<string, { total: number; open: number; overdue: number; completed: number }> | undefined) ||
      {};
    return { items, bucketCounts, folderCounts };
  },

  async getTaskDetail(id: string): Promise<Record<string, unknown> | null> {
    const res = await apiRequest<Record<string, unknown>>(`/api/todos/${encodeURIComponent(id)}`);
    if (!res || typeof res !== 'object') return null;
    return unwrapData<Record<string, unknown>>(res, res);
  },

  async getTaskCategories(): Promise<Array<{ id: string; name: string; color: string; isSystem?: boolean }>> {
    try {
      const res = await apiRequest<unknown>('/api/todos/categories');
      return asArray<{ id: string; name: string; color: string; isSystem?: boolean }>(res, ['categories']);
    } catch {
      return [
        { id: 'internal', name: 'Work', color: '#059669', isSystem: true },
        { id: 'projects', name: 'Projects', color: '#0284C7', isSystem: true },
        { id: 'meetings', name: 'Meetings', color: '#7C3AED', isSystem: true },
        { id: 'operations', name: 'HR & Team', color: '#D97706', isSystem: true },
      ];
    }
  },

  async createTaskCategory(payload: { name: string; color?: string }) {
    const res = await apiRequest<Record<string, unknown>>('/api/todos/categories', {
      method: 'POST',
      body: payload,
    });
    return unwrapData<{ id: string; name: string; color: string }>(res, {
      id: payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: payload.name,
      color: payload.color || '#059669',
    });
  },

  async getTaskAssignees(): Promise<Array<{ id: string; name: string; email?: string; role?: string; avatar?: string | null }>> {
    try {
      const res = await apiRequest<unknown>('/api/todos/assignees');
      return asArray<{ id: string; name: string; email?: string; role?: string; avatar?: string | null }>(res, ['assignees']);
    } catch {
      return [];
    }
  },

  async createTask(payload: {
    title: string;
    description?: string;
    priority?: string;
    tag?: string;
    dueDate?: string;
    startDate?: string;
    assignees?: string[];
    checklist?: Array<{ id?: string; text: string; done?: boolean }>;
  }) {
    return apiRequest<Record<string, unknown>>('/api/todos', {
      method: 'POST',
      body: payload,
    });
  },

  async updateTask(
    id: string,
    patch: {
      title?: string;
      description?: string;
      priority?: string;
      tag?: string;
      dueDate?: string | null;
      completed?: boolean;
      assignees?: string[];
      checklist?: Array<{ id: string; text: string; done: boolean }>;
      progress?: number;
      starred?: boolean;
    }
  ) {
    return apiRequest<Record<string, unknown>>(`/api/todos/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: patch,
    });
  },

  async toggleTask(id: string, completed: boolean) {
    return apiRequest<Record<string, unknown>>(`/api/todos/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { completed },
    });
  },

  async deleteTask(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/todos/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async addTaskSubtask(taskId: string, text: string) {
    return apiRequest<Record<string, unknown>>(`/api/todos/${encodeURIComponent(taskId)}/checklist`, {
      method: 'POST',
      body: { text },
    });
  },

  async toggleTaskSubtask(taskId: string, itemId: string, done: boolean) {
    return apiRequest<Record<string, unknown>>(
      `/api/todos/${encodeURIComponent(taskId)}/checklist/${encodeURIComponent(itemId)}`,
      {
        method: 'PATCH',
        body: { done },
      }
    );
  },

  async deleteTaskSubtask(taskId: string, itemId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/todos/${encodeURIComponent(taskId)}/checklist/${encodeURIComponent(itemId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  async addTaskComment(taskId: string, text: string) {
    return apiRequest<Record<string, unknown>>(`/api/todos/${encodeURIComponent(taskId)}/comments`, {
      method: 'POST',
      body: { text },
    });
  },

  async getHrTodos() {
    const res = await apiRequest<unknown>('/api/v1/hr/todo/items');
    return asArray<Record<string, unknown>>(res, ['items', 'todos']);
  },

  async createHrTodoItem(
    title: string,
    opts?: { priority?: string; description?: string; dueDate?: string }
  ) {
    return apiRequest<Record<string, unknown>>('/api/v1/hr/todo/items', {
      method: 'POST',
      body: { title, ...(opts || {}) },
    });
  },

  async toggleHrTodoItem(
    idOrItem: string | { id: string; sourceDomain?: string; sourceId?: string },
    completed: boolean
  ) {
    const item = typeof idOrItem === 'string' ? { id: idOrItem } : idOrItem;
    return apiRequest<Record<string, unknown>>('/api/v1/hr/todo/items/status', {
      method: 'PATCH',
      body: {
        id: item.id,
        sourceDomain: item.sourceDomain || 'todo',
        sourceId: item.sourceId || item.id,
        completed,
        status: completed ? 'completed' : 'pending',
      },
    });
  },

  async deleteHrTodoItem(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/todo/items/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async deleteTodoItem(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/me/todo/items/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async getReminders() {
    const res = await apiRequest<unknown>('/api/v1/internal-reminders?mine=true');
    return asArray<Record<string, unknown>>(res, ['reminders', 'items']);
  },

  async createReminder(payload: { message: string; priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'; dueAt: string }) {
    return apiRequest<Record<string, unknown>>('/api/v1/internal-reminders', {
      method: 'POST',
      body: {
        entityType: 'general',
        entityId: `ME-${Date.now()}`,
        reminderType: 'personal_reminder',
        ...payload,
      },
    });
  },

  async completeReminder(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/internal-reminders/${encodeURIComponent(id)}/complete`, {
      method: 'PUT',
    });
  },

  async dismissReminder(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/internal-reminders/${encodeURIComponent(id)}/dismiss`, {
      method: 'PUT',
    });
  },

  async getTodos() {
    const res = await apiRequest<unknown>('/api/v1/me/todo/items');
    return asArray<Record<string, unknown>>(res, ['items', 'todos']);
  },

  async createTodoItem(
    title: string,
    opts?: { priority?: string; description?: string; dueDate?: string }
  ) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/todo/items', {
      method: 'POST',
      body: { title, ...(opts || {}) },
    });
  },

  async toggleTodoItem(
    idOrItem: string | { id: string; sourceDomain?: string; sourceId?: string },
    completed: boolean
  ) {
    const item = typeof idOrItem === 'string' ? { id: idOrItem } : idOrItem;
    const sourceDomain = item.sourceDomain || 'todo';
    const sourceId = item.sourceId || item.id;
    return apiRequest<Record<string, unknown>>('/api/v1/me/todo/items/status', {
      method: 'PATCH',
      body: {
        id: item.id,
        sourceDomain,
        sourceId,
        completed,
        status: completed ? 'completed' : 'pending',
      },
    });
  },

  // ── ESS Modules ────────────────────────────────────────────────
  async getLeaveBalance() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/leave-balance');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getLeaveCatalog() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/leave/catalog');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getLeaves() {
    const res = await apiRequest<unknown>('/api/v1/me/leaves');
    return asArray<Record<string, unknown>>(res, ['leaves', 'applications', 'items']);
  },

  async applyLeave(payload: {
    leaveTypeId: string;
    startDate: string;
    endDate: string;
    halfDay?: boolean;
    halfDaySession?: 'first_half' | 'second_half';
    reason: string;
    attachmentUrl?: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/leave/applications', {
      method: 'POST',
      body: {
        leaveTypeId: payload.leaveTypeId,
        startDate: payload.startDate,
        endDate: payload.halfDay ? payload.startDate : payload.endDate,
        halfDay: Boolean(payload.halfDay),
        halfDaySession: payload.halfDay ? payload.halfDaySession || 'first_half' : undefined,
        reason: payload.reason,
        attachmentUrl: payload.attachmentUrl || undefined,
      },
    });
  },

  async cancelLeaveApplication(id: string, reason?: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/leave/applications/${encodeURIComponent(id)}/cancel`,
      {
        method: 'POST',
        body: {
          reason: reason?.trim() || 'Cancelled by employee',
        },
      }
    );
  },

  async dryRunLeaveApplication(payload: {
    leaveTypeId: string;
    startDate: string;
    endDate: string;
    halfDay?: boolean;
    halfDaySession?: 'first_half' | 'second_half';
  }) {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/leave/applications/dry-run', {
      method: 'POST',
      body: {
        leaveTypeId: payload.leaveTypeId,
        startDate: payload.startDate,
        endDate: payload.halfDay ? payload.startDate : payload.endDate,
        halfDay: Boolean(payload.halfDay),
        halfDaySession: payload.halfDay ? payload.halfDaySession || 'first_half' : undefined,
      },
    });
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getTeamApprovals(): Promise<TeamApprovalItem[]> {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/team/approvals');
    const data = unwrapData<Record<string, unknown>>(res, {});
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const tag = (key: string, kind: TeamApprovalKind): TeamApprovalItem[] =>
        Array.isArray(data[key])
          ? (data[key] as Record<string, unknown>[]).map((r) => ({ ...r, requestKind: kind }))
          : [];
      return [
        ...tag('leaves', 'leave'),
        ...tag('regularizations', 'regularization'),
        ...tag('changeRequests', 'profile_change'),
        ...tag('shiftSwaps', 'shift_swap'),
        ...tag('wfhRequests', 'wfh'),
        ...tag('overtimeRequests', 'overtime'),
        ...tag('expenseClaims', 'expense'),
        ...tag('encashmentCompOff', 'encashment'),
      ];
    }
    return asArray<TeamApprovalItem>(res, ['approvals', 'items', 'leaves']);
  },

  async getTeamApprovalsBundle(): Promise<{
    items: TeamApprovalItem[];
    history: Record<string, unknown>[];
  }> {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/team/approvals');
    const data = unwrapData<Record<string, unknown>>(res, {});
    const tag = (key: string, kind: TeamApprovalKind): TeamApprovalItem[] =>
      Array.isArray(data[key])
        ? (data[key] as Record<string, unknown>[]).map((r) => ({ ...r, requestKind: kind }))
        : [];
    return {
      items: [
        ...tag('leaves', 'leave'),
        ...tag('regularizations', 'regularization'),
        ...tag('changeRequests', 'profile_change'),
        ...tag('shiftSwaps', 'shift_swap'),
        ...tag('wfhRequests', 'wfh'),
        ...tag('overtimeRequests', 'overtime'),
        ...tag('expenseClaims', 'expense'),
        ...tag('encashmentCompOff', 'encashment'),
      ],
      history: Array.isArray(data.history) ? (data.history as Record<string, unknown>[]) : [],
    };
  },

  async actionTeamApproval(
    id: string,
    action: 'approve' | 'reject' | 'request_correction',
    requestKind: TeamApprovalKind = 'leave',
    remarks?: string
  ) {
    const safeBinaryAction: 'approve' | 'reject' = action === 'approve' ? 'approve' : 'reject';
    if (requestKind === 'shift_swap') {
      return this.actionTeamShiftSwap(id, safeBinaryAction, remarks);
    }
    if (requestKind === 'wfh') {
      return this.actionTeamWfh(id, safeBinaryAction, remarks);
    }
    if (requestKind === 'overtime') {
      return this.actionTeamOvertime(id, safeBinaryAction, remarks);
    }
    if (requestKind === 'expense') {
      return this.actionTeamExpense(id, safeBinaryAction, remarks);
    }
    const segment =
      requestKind === 'regularization'
        ? 'regularizations'
        : requestKind === 'profile_change'
          ? 'profile-changes'
          : 'leaves';
    const safeAction =
      requestKind !== 'profile_change' && action === 'request_correction' ? 'reject' : action;
    return apiRequest<Record<string, unknown>>(`/api/v1/me/team/${segment}/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: {
        action: safeAction,
        comments: remarks,
        reviewerNotes: remarks,
      },
    });
  },

  async actionTeamLeave(id: string, action: 'approve' | 'reject') {
    return apiRequest<Record<string, unknown>>(`/api/v1/me/team/leaves/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: { action },
    });
  },

  async getPayslips() {
    const res = await apiRequest<unknown>('/api/v1/me/payslips');
    return asArray<Record<string, unknown>>(res, ['payslips', 'items']);
  },

  async getMyEwa() {
    const res = await apiRequest<Record<string, unknown>>('/api/me/ewa/my-ewa');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async requestEwaDrawdown(amount: number) {
    return apiRequest<Record<string, unknown>>('/api/me/ewa/drawdown', {
      method: 'POST',
      body: { requestedAmountInr: amount, amount },
    });
  },

  async getDirectory() {
    const res = await apiRequest<unknown>('/api/v1/me/employees');
    return asArray<Record<string, unknown>>(res, ['employees', 'members', 'team', 'items']);
  },

  async getAssets() {
    const res = await apiRequest<unknown>('/api/v1/me/assets');
    const direct = asArray<Record<string, unknown>>(res, ['assets', 'assignments', 'items']);
    if (direct.length > 0) return direct;
    const data = unwrapData<Record<string, unknown>>(res, {});
    if (data && typeof data === 'object' && Array.isArray(data.assignedAssets)) {
      return data.assignedAssets as Record<string, unknown>[];
    }
    return [];
  },

  async getDocuments() {
    const res = await apiRequest<unknown>('/api/v1/me/documents');
    return asArray<Record<string, unknown>>(res, ['documents', 'items']);
  },

  async getGoals() {
    const res = await apiRequest<unknown>('/api/v1/me/okrs');
    return asArray<Record<string, unknown>>(res, ['okrs', 'goals', 'items']);
  },

  async getTrainings() {
    const res = await apiRequest<unknown>('/api/v1/me/trainings');
    return asArray<Record<string, unknown>>(res, ['trainings', 'courses', 'items']);
  },

  async getTickets() {
    const res = await apiRequest<unknown>('/api/v1/me/tickets');
    return asArray<Record<string, unknown>>(res, ['tickets', 'items']);
  },

  async createTicket(subject: string, description: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/tickets', {
      method: 'POST',
      body: { subject, description },
    });
  },

  async getNotifications() {
    const res = await apiRequest<unknown>('/api/v1/me/notifications');
    return asArray<Record<string, unknown>>(res, ['notifications', 'items']);
  },

  async getPlatformNotificationsInbox(params?: {
    filter?: string;
    search?: string;
    year?: string;
    month?: string;
    page?: number;
    limit?: number;
  }) {
    const sp = new URLSearchParams();
    if (params?.filter) sp.set('filter', params.filter);
    if (params?.search) sp.set('search', params.search);
    if (params?.year && params.year !== 'ALL') sp.set('year', params.year);
    if (params?.month && params.month !== 'ALL') sp.set('month', params.month);
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/platform/notifications/inbox${qs ? `?${qs}` : ''}`
    );
    return unwrapData<{
      notifications: Record<string, unknown>[];
      total: number;
      unreadCount: number;
      page: number;
      limit: number;
    }>(res, {
      notifications: [],
      total: 0,
      unreadCount: 0,
      page: 1,
      limit: 25,
    });
  },

  async markNotificationRead(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/shared/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PUT',
    });
  },

  async markNotificationUnread(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/shared/notifications/${encodeURIComponent(id)}/unread`, {
      method: 'PUT',
    });
  },

  async markAllNotificationsRead() {
    return apiRequest<Record<string, unknown>>('/api/v1/shared/notifications/read-all', {
      method: 'PUT',
    });
  },

  async deleteNotification(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/shared/notifications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async clearReadNotifications() {
    return apiRequest<Record<string, unknown>>('/api/v1/shared/notifications/clear-read', {
      method: 'DELETE',
    });
  },

  async clearAllNotifications() {
    return apiRequest<Record<string, unknown>>('/api/v1/shared/notifications/clear-all', {
      method: 'DELETE',
    });
  },

  async getActivePlatformBroadcasts() {
    try {
      const res = await apiRequest<Record<string, unknown>>('/api/v1/platform/notifications/popups/active');
      const data = unwrapData<{ popups?: PlatformBroadcastItem[]; banners?: PlatformBroadcastItem[] }>(res, {});
      if (Array.isArray(data.popups) || Array.isArray(data.banners)) {
        const merged = new Map<string, PlatformBroadcastItem>();
        for (const item of [...(data.popups || []), ...(data.banners || [])]) {
          merged.set(item.id, item);
        }
        return Array.from(merged.values());
      }
    } catch {
      // Fallback to legacy broadcast endpoint
    }
    const res = await apiRequest<unknown>('/api/v1/platform/broadcasts/active');
    return asArray<PlatformBroadcastItem>(res, ['broadcasts', 'items']);
  },

  async getActivePlatformPopups(sessionStartedAt?: string) {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/platform/notifications/popups/active', {
      headers: sessionStartedAt ? { 'x-session-started-at': sessionStartedAt } : undefined,
    });
    return unwrapData<{ popups: PlatformBroadcastItem[]; banners: PlatformBroadcastItem[] }>(res, {
      popups: [],
      banners: [],
    });
  },

  async getPlatformNotificationDetail(id: string) {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/platform/notifications/${encodeURIComponent(id)}`
    );
    return unwrapData<PlatformBroadcastItem & { isExpired?: boolean }>(res, {} as never);
  },

  async acknowledgePlatformNotification(id: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/platform/notifications/${encodeURIComponent(id)}/acknowledge`,
      { method: 'POST', body: {} }
    );
  },

  async dismissPlatformNotification(id: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/platform/notifications/${encodeURIComponent(id)}/dismiss`,
      { method: 'POST', body: {} }
    );
  },

  async deletePersonalNotification(id: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/platform/notifications/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  async getBreakState() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/masterhrms-suite/attendance/breaks?mine=1');
    const raw = unwrapData<Record<string, unknown>>(res, {});
    const activeBreak = (raw.activeBreak as Record<string, unknown> | null | undefined) || null;
    const breakStartedAt =
      (typeof raw.breakStartedAt === 'string' && raw.breakStartedAt) ||
      (typeof activeBreak?.startTime === 'string' && activeBreak.startTime) ||
      null;
    const onBreak = Boolean(raw.onBreak || activeBreak || breakStartedAt);
    const totalBreakSeconds =
      typeof raw.totalBreakSeconds === 'number'
        ? raw.totalBreakSeconds
        : Math.max(0, Math.round(Number(raw.totalMinutesToday ?? 0) * 60));
    return {
      ...raw,
      activeBreak,
      totalMinutesToday: Number(raw.totalMinutesToday ?? Math.round(totalBreakSeconds / 60)),
      onBreak,
      breakStartedAt,
      totalBreakSeconds,
    };
  },

  async startBreak(breakType = 'lunch', isPaid = false) {
    return apiRequest<Record<string, unknown>>('/api/v1/masterhrms-suite/attendance/breaks/start', {
      method: 'POST',
      body: { breakType, isPaid },
    });
  },

  async endBreak(breakId?: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/masterhrms-suite/attendance/breaks/stop', {
      method: 'POST',
      body: breakId ? { breakId } : {},
    });
  },

  async askPayrollQuestion(payslipId: string, message: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/figma-suite/me/payslips/${encodeURIComponent(payslipId)}/ask`, {
      method: 'POST',
      body: { message, role: 'employee' },
    });
  },

  async askPolicyAssistant(question: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/figma-suite/policy-assistant/ask', {
      method: 'POST',
      body: { question },
    });
  },

  // ── Mobile Super-App Core (RBAC Bootstrap, Sync V2, Push Vault, Unified Approvals) ──
  async getMobileBootstrap(): Promise<MobileBootstrapManifest> {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/mobile/bootstrap');
    const data = unwrapData<Record<string, unknown>>(res, {});
    const modules = Array.isArray(data.modules)
      ? (data.modules as MobileSuperAppModuleDescriptor[])
      : [];
    const enabledModuleKeys = Array.isArray(data.enabledModuleKeys)
      ? (data.enabledModuleKeys as MobileSuperAppModuleKey[])
      : modules.filter((m) => m.enabled).map((m) => m.key);
    const rawBranding =
      data.branding && typeof data.branding === 'object'
        ? (data.branding as Record<string, unknown>)
        : {};
    const rawOfflinePolicy =
      data.offlinePolicy && typeof data.offlinePolicy === 'object'
        ? (data.offlinePolicy as Record<string, unknown>)
        : {};
    const rawCounts =
      data.counts && typeof data.counts === 'object'
        ? (data.counts as Record<string, unknown>)
        : {};

    const resolvedName =
      typeof rawBranding.tenantName === 'string'
        ? rawBranding.tenantName
        : typeof rawBranding.name === 'string'
          ? rawBranding.name
          : 'Master HRMS';

    return {
      tenantId: typeof data.tenantId === 'string' ? data.tenantId : '',
      userId: typeof data.userId === 'string' ? data.userId : '',
      generatedAt:
        typeof data.generatedAt === 'string' ? data.generatedAt : new Date().toISOString(),
      branding: {
        tenantName: resolvedName,
        name: resolvedName,
        primaryColor:
          typeof rawBranding.primaryColor === 'string' ? rawBranding.primaryColor : '#FF6B00',
        timezone:
          typeof rawBranding.timezone === 'string' && rawBranding.timezone.trim()
            ? rawBranding.timezone
            : resolveDeviceTimeZone(),
        logoUrl: typeof rawBranding.logoUrl === 'string' ? rawBranding.logoUrl : null,
      },
      modules,
      enabledModuleKeys,
      offlinePolicy: {
        maxQueueSize:
          typeof rawOfflinePolicy.maxQueueSize === 'number'
            ? rawOfflinePolicy.maxQueueSize
            : 50,
        requireGpsOnFieldVisit:
          typeof rawOfflinePolicy.requireGpsOnFieldVisit === 'boolean'
            ? rawOfflinePolicy.requireGpsOnFieldVisit
            : true,
      },
      counts: {
        pendingApprovals:
          typeof rawCounts.pendingApprovals === 'number' ? rawCounts.pendingApprovals : 0,
        registeredDevices:
          typeof rawCounts.registeredDevices === 'number' ? rawCounts.registeredDevices : 0,
      },
    };
  },

  async syncOfflinePunchesV2(punches: OfflinePunchItem[]): Promise<OfflinePunchSyncV2Result> {
    const payload = buildOfflinePunchSyncV2Payload(punches);
    const res = await apiRequest<Record<string, unknown>>('/api/v1/mobile/sync-offline-punches', {
      method: 'POST',
      body: payload,
    });
    const data = unwrapData<Record<string, unknown>>(res, {});
    return normalizeOfflinePunchSyncV2Result(data, payload.punches.length);
  },

  async registerMobilePushDevice(
    payload: MobilePushDeviceRegistrationPayload
  ): Promise<MobilePushDeviceRegistration> {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/mobile/push/register', {
      method: 'POST',
      body: payload,
    });
    const data = unwrapData<Record<string, unknown>>(res, {});
    const device =
      data.device && typeof data.device === 'object'
        ? (data.device as Record<string, unknown>)
        : data;
    const maskedPushToken =
      typeof device.maskedPushToken === 'string'
        ? device.maskedPushToken
        : typeof device.maskedToken === 'string'
          ? device.maskedToken
          : undefined;
    return {
      id: typeof device.id === 'string' ? device.id : undefined,
      tenantId: typeof device.tenantId === 'string' ? device.tenantId : undefined,
      userId: typeof device.userId === 'string' ? device.userId : undefined,
      deviceId: typeof device.deviceId === 'string' ? device.deviceId : payload.deviceId,
      platform:
        device.platform === 'ios' || device.platform === 'android' || device.platform === 'web'
          ? device.platform
          : payload.platform,
      maskedPushToken,
      maskedToken: maskedPushToken,
      hasPushToken: typeof device.hasPushToken === 'boolean' ? device.hasPushToken : true,
      appVersion:
        typeof device.appVersion === 'string' ? device.appVersion : (payload.appVersion ?? null),
      deviceName:
        typeof device.deviceName === 'string' ? device.deviceName : (payload.deviceName ?? null),
      registeredAt:
        typeof device.registeredAt === 'string' ? device.registeredAt : undefined,
      updatedAt: typeof device.updatedAt === 'string' ? device.updatedAt : undefined,
    };
  },

  async listMobilePushDevices(): Promise<MobilePushDeviceRegistration[]> {
    const res = await apiRequest<unknown>('/api/v1/mobile/push/devices');
    return asArray<MobilePushDeviceRegistration>(res, ['devices', 'items']);
  },

  async unregisterMobilePushDevice(deviceId: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/mobile/push/${encodeURIComponent(deviceId)}`,
      { method: 'DELETE' }
    );
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getUnifiedMobileApprovals(params?: {
    status?: string;
  }): Promise<UnifiedMobileApprovalItem[]> {
    const qs = buildQueryString(params ? { status: params.status } : undefined);
    const res = await apiRequest<unknown>(`/api/v1/mobile/approvals/unified${qs}`);
    return asArray<UnifiedMobileApprovalItem>(res, ['approvals', 'items']);
  },

  async decideUnifiedMobileApproval(
    id: string,
    decision: 'approved' | 'rejected',
    comment?: string
  ): Promise<UnifiedMobileApprovalDecisionResult> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/mobile/approvals/${encodeURIComponent(id)}/decision`,
      {
        method: 'POST',
        body: comment ? { decision, comment } : { decision },
      }
    );
    return unwrapData<UnifiedMobileApprovalDecisionResult>(res, {});
  },

  // ── WorkDo Super-App Vertical 2: Projects Management ───────────
  async getMobileProjects(search?: string): Promise<MobileProjectSummary[]> {
    const qs = buildQueryString(search ? { search } : undefined);
    try {
      const res = await apiRequest<unknown>(`/api/projects/workspace${qs}`);
      if (Array.isArray(res)) return res as MobileProjectSummary[];
      const data = unwrapData<Record<string, unknown>>(res, {});
      if (Array.isArray(data)) return data as MobileProjectSummary[];

      const combined: MobileProjectSummary[] = [];
      const seen = new Set<string>();
      const buckets = [
        ...(Array.isArray(data.favorites) ? data.favorites : []),
        ...(Array.isArray(data.allProjects) ? data.allProjects : []),
        ...(Array.isArray(data.companyStuff) ? data.companyStuff : []),
        ...(Array.isArray(data.projects) ? data.projects : []),
      ] as MobileProjectSummary[];

      for (const item of buckets) {
        if (item && typeof item.id === 'string' && !seen.has(item.id)) {
          seen.add(item.id);
          combined.push(item);
        }
      }

      if (combined.length > 0) return combined;
      return asArray<MobileProjectSummary>(res, ['projects', 'allProjects', 'items']);
    } catch (err) {
      // Graceful fallback for HR / Employee accounts without `project.dashboard.view` admin perm:
      // read tenant projects + personal workspace tasks from existing accessible endpoints.
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        const [dashRes, todosRes] = await Promise.all([
          apiRequest<Record<string, unknown>>('/api/v1/me/dashboard').catch(() => ({})),
          apiRequest<unknown>('/api/todos').catch(() => []),
        ]);
        const dash = unwrapData<Record<string, unknown>>(dashRes, {});
        const rawProjects = Array.isArray(dash.projects)
          ? (dash.projects as Record<string, unknown>[])
          : [];
        const rawTodos = asArray<Record<string, unknown>>(todosRes, ['todos', 'tasks', 'items']);
        const q = (search || '').trim().toLowerCase();

        const mapped: MobileProjectSummary[] = rawProjects
          .map((p) => {
            const total = Number(p.totalTasks ?? p.taskCount ?? 0);
            const done = Number(p.completedTasks ?? 0);
            const prog =
              typeof p.progress === 'number'
                ? p.progress
                : total > 0
                  ? Math.round((done / total) * 100)
                  : 0;
            return {
              id: String(p.id || ''),
              name: String(p.name || 'Project'),
              status: typeof p.status === 'string' ? p.status : 'active',
              priority: typeof p.priority === 'string' ? p.priority : 'medium',
              progress: prog,
              taskCount: total,
              dueDate: typeof p.dueDate === 'string' ? p.dueDate : undefined,
              clientName: typeof p.clientName === 'string' ? p.clientName : 'Internal',
            };
          })
          .filter((p) => Boolean(p.id) && (!q || p.name.toLowerCase().includes(q)));

        // Always include My Workspace Tasks bucket backed by /api/todos so task CRUD works
        const doneTodos = rawTodos.filter((t) => Boolean(t.completed)).length;
        const personalBucket: MobileProjectSummary = {
          id: 'my-workspace-tasks',
          name: 'My Workspace Tasks',
          status: 'active',
          priority: 'medium',
          progress: rawTodos.length > 0 ? Math.round((doneTodos / rawTodos.length) * 100) : 0,
          taskCount: rawTodos.length,
          clientName: 'Personal',
        };
        if (!q || personalBucket.name.toLowerCase().includes(q)) {
          mapped.unshift(personalBucket);
        }
        return mapped;
      }
      throw err;
    }
  },

  async getMobileProjectDetail(projectId: string): Promise<MobileProjectDetail> {
    const loadPersonalTasksFallback = async (projectNameFallback = 'My Workspace Tasks'): Promise<MobileProjectDetail> => {
      const [todosRes, dashRes] = await Promise.all([
        apiRequest<unknown>('/api/todos').catch(() => []),
        projectId !== 'my-workspace-tasks'
          ? apiRequest<Record<string, unknown>>('/api/v1/me/dashboard').catch(() => ({}))
          : Promise.resolve({}),
      ]);
      const rawTodos = asArray<Record<string, unknown>>(todosRes, ['todos', 'tasks', 'items']);
      const dash = unwrapData<Record<string, unknown>>(dashRes, {});
      const matchedProj = Array.isArray(dash.projects)
        ? (dash.projects as Record<string, unknown>[]).find((p) => String(p.id) === projectId)
        : undefined;

      const tasks: MobileProjectTask[] = rawTodos.map((t, idx) => ({
        id: String(t.id || idx),
        projectId,
        taskKey: `TSK-${idx + 1}`,
        title: String(t.title || t.text || 'Task'),
        description: typeof t.description === 'string' ? t.description : '',
        status: t.completed ? 'done' : 'todo',
        priority: typeof t.priority === 'string' ? t.priority : 'medium',
        dueDate: typeof t.dueDate === 'string' ? t.dueDate : undefined,
        assignee: typeof t.tag === 'string' && t.tag ? t.tag : 'Assigned to me',
      }));

      const done = tasks.filter((t) => t.status === 'done').length;
      return {
        project: {
          id: projectId,
          name: matchedProj ? String(matchedProj.name || projectNameFallback) : projectNameFallback,
          status: matchedProj && typeof matchedProj.status === 'string' ? matchedProj.status : 'active',
          progress: tasks.length > 0 ? Math.round((done / tasks.length) * 100) : Number(matchedProj?.progress || 0),
          taskCount: tasks.length,
        },
        tasks,
        milestones: [],
        myAccessLevel: 'member',
      };
    };

    if (projectId === 'my-workspace-tasks') {
      return loadPersonalTasksFallback('My Workspace Tasks');
    }

    try {
      const res = await apiRequest<Record<string, unknown>>(
        `/api/projects/${encodeURIComponent(projectId)}/workspace-detail`
      );
      const data = unwrapData<Record<string, unknown>>(res, {});
      return {
        project:
          data.project && typeof data.project === 'object'
            ? (data.project as MobileProjectSummary)
            : null,
        tasks: Array.isArray(data.tasks) ? (data.tasks as MobileProjectTask[]) : [],
        milestones: Array.isArray(data.milestones)
          ? (data.milestones as MobileProjectMilestone[])
          : [],
        risks: Array.isArray(data.risks) ? (data.risks as MobileProjectRisk[]) : [],
        health:
          data.health && typeof data.health === 'object'
            ? (data.health as MobileProjectHealth)
            : undefined,
        myAccessLevel:
          typeof data.myAccessLevel === 'string' ? data.myAccessLevel : undefined,
        orgUsers: Array.isArray(data.orgUsers)
          ? (data.orgUsers as MobileProjectOrgUser[])
          : [],
      };
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        return loadPersonalTasksFallback('Workspace Project');
      }
      throw err;
    }
  },

  async getProjectHealth(projectId: string): Promise<MobileProjectHealth | null> {
    if (projectId === 'my-workspace-tasks') return null;
    try {
      const res = await apiRequest<Record<string, unknown>>(
        `/api/projects/${encodeURIComponent(projectId)}/health`
      );
      if (!res || typeof res !== 'object') return null;
      return unwrapData<MobileProjectHealth>(res, res as unknown as MobileProjectHealth);
    } catch {
      return null;
    }
  },

  async getProjectActivity(
    projectId: string,
    person?: string
  ): Promise<{ items: MobileProjectActivityItem[]; actors: string[] }> {
    if (projectId === 'my-workspace-tasks') return { items: [], actors: [] };
    try {
      const qs = person && person !== 'all' ? `?person=${encodeURIComponent(person)}` : '';
      const res = await apiRequest<Record<string, unknown>>(
        `/api/projects/${encodeURIComponent(projectId)}/activity${qs}`
      );
      return {
        items: Array.isArray(res?.items) ? (res.items as MobileProjectActivityItem[]) : [],
        actors: Array.isArray(res?.actors) ? (res.actors as string[]) : [],
      };
    } catch {
      return { items: [], actors: [] };
    }
  },

  async createMobileProjectTask(
    projectId: string,
    payload: CreateMobileProjectTaskPayload
  ): Promise<MobileProjectTask> {
    const createViaTodos = async (): Promise<MobileProjectTask> => {
      const res = await apiRequest<Record<string, unknown>>('/api/todos', {
        method: 'POST',
        body: {
          title: payload.title,
          priority: payload.priority || 'medium',
          dueDate: payload.dueDate || undefined,
          tag: payload.assignee || 'Project',
        },
      });
      const created = unwrapData<Record<string, unknown>>(res, {});
      return {
        id: String(created.id || ''),
        projectId,
        title: String(created.title || payload.title),
        status: 'todo',
        priority: payload.priority || 'medium',
        dueDate: payload.dueDate,
        assignee: payload.assignee,
      };
    };

    if (projectId === 'my-workspace-tasks') {
      return createViaTodos();
    }

    try {
      const res = await apiRequest<Record<string, unknown>>(
        `/api/projects/${encodeURIComponent(projectId)}/tasks`,
        {
          method: 'POST',
          body: payload,
        }
      );
      return unwrapData<MobileProjectTask>(res, {
        id: '',
        projectId,
        title: payload.title,
        status: payload.status || 'todo',
        priority: payload.priority || 'medium',
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        return createViaTodos();
      }
      throw err;
    }
  },

  async updateMobileProjectTask(
    projectId: string,
    taskId: string,
    patch: UpdateMobileProjectTaskPayload
  ): Promise<MobileProjectTask> {
    const updateViaTodos = async (): Promise<MobileProjectTask> => {
      const completed = patch.status === 'done' || patch.progress === 100;
      await apiRequest<Record<string, unknown>>(`/api/todos/${encodeURIComponent(taskId)}`, {
        method: 'PUT',
        body: { completed },
      });
      return {
        id: taskId,
        projectId,
        title: patch.title || '',
        status: completed ? 'done' : patch.status || 'in_progress',
        priority: patch.priority || 'medium',
      };
    };

    if (projectId === 'my-workspace-tasks') {
      return updateViaTodos();
    }

    try {
      const res = await apiRequest<Record<string, unknown>>(
        `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
        {
          method: 'PUT',
          body: patch,
        }
      );
      return unwrapData<MobileProjectTask>(res, {
        id: taskId,
        projectId,
        title: patch.title || '',
        status: patch.status || 'todo',
        priority: patch.priority || 'medium',
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        return updateViaTodos();
      }
      throw err;
    }
  },

  async deleteMobileProjectTask(projectId: string, taskId: string): Promise<void> {
    if (projectId === 'my-workspace-tasks') {
      await apiRequest(`/api/todos/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
      return;
    }
    await apiRequest(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
    });
  },

  async createMobileProject(payload: CreateMobileProjectPayload): Promise<MobileProjectSummary> {
    const res = await apiRequest<Record<string, unknown>>('/api/projects', {
      method: 'POST',
      body: payload,
    });
    return unwrapData<MobileProjectSummary>(res, {
      id: '',
      name: payload.name,
      status: 'active',
    });
  },

  async updateMobileProjectMeta(
    projectId: string,
    patch: Record<string, unknown>
  ): Promise<MobileProjectSummary> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/projects/${encodeURIComponent(projectId)}/meta`,
      { method: 'PATCH', body: patch }
    );
    if (patch.healthStatus !== undefined || patch.healthSummary !== undefined) {
      await apiRequest(`/api/projects/${encodeURIComponent(projectId)}/health`, {
        method: 'PATCH',
        body: {
          healthStatus: patch.healthStatus,
          healthSummary: patch.healthSummary,
        },
      }).catch(() => {});
    }
    if (patch.budget !== undefined) {
      await apiRequest(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: 'PUT',
        body: { budget: patch.budget },
      }).catch(() => {});
    }
    return unwrapData<MobileProjectSummary>(res, { id: projectId, name: String(patch.name || 'Project') });
  },

  async getProjectSprints(projectId: string): Promise<MobileProjectSprint[]> {
    const res = await apiRequest<unknown>(`/api/projects/${encodeURIComponent(projectId)}/sprints`);
    return asArray<MobileProjectSprint>(res, ['sprints', 'items']);
  },

  async createProjectSprint(
    projectId: string,
    payload: { name: string; goal?: string; velocityTarget?: number; startDate?: string; endDate?: string }
  ) {
    return apiRequest<Record<string, unknown>>(`/api/projects/${encodeURIComponent(projectId)}/sprints`, {
      method: 'POST',
      body: payload,
    });
  },

  async startProjectSprint(projectId: string, sprintId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/projects/${encodeURIComponent(projectId)}/sprints/${encodeURIComponent(sprintId)}/start`,
      { method: 'POST', body: {} }
    );
  },

  async completeProjectSprint(projectId: string, sprintId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/projects/${encodeURIComponent(projectId)}/sprints/${encodeURIComponent(sprintId)}/complete`,
      { method: 'POST', body: {} }
    );
  },

  async createProjectMilestone(
    projectId: string,
    payload: { title: string; cost?: number; dueDate?: string; description?: string }
  ) {
    return apiRequest<Record<string, unknown>>(`/api/projects/${encodeURIComponent(projectId)}/milestones`, {
      method: 'POST',
      body: payload,
    });
  },

  async updateProjectMilestone(
    projectId: string,
    milestoneId: string,
    patch: Record<string, unknown>
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}`,
      { method: 'PATCH', body: patch }
    );
  },

  async createMilestoneInvoice(projectId: string, milestoneId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}/create-invoice`,
      { method: 'POST', body: {} }
    );
  },

  async getProjectRisks(projectId: string): Promise<MobileProjectRisk[]> {
    const res = await apiRequest<unknown>(`/api/projects/${encodeURIComponent(projectId)}/risks`);
    return asArray<MobileProjectRisk>(res, ['risks', 'items']);
  },

  // ── Wave FS-6: Voice AI Teammate, Diff Review, Daily Digest, Risk Triage & 4-Week Planner ──
  async parseAiCaptureDiff(payload: { transcript: string; projectId?: string }): Promise<{
    ok: boolean;
    providerMode: string;
    transcript: string;
    spans: Array<{
      id: string;
      text: string;
      startChar: number;
      endChar: number;
      intent: 'create_task' | 'update_status' | 'log_risk' | 'move_deadline' | 'clarify_needed';
    }>;
    proposedDiffs: Array<{
      id: string;
      kind: 'create_task' | 'update_status' | 'log_risk' | 'move_deadline';
      title: string;
      summary: string;
      sourceSpanId: string;
      targetTaskId?: string | null;
      proposedStatus?: string;
      proposedPriority?: 'low' | 'medium' | 'high' | 'critical';
      proposedDueDate?: string | null;
      severity?: 'low' | 'medium' | 'high';
      confidence: number;
      conflictHint?: string | null;
    }>;
    clarifications: Array<{
      id: string;
      question: string;
      options: string[];
      sourceSpanId: string;
    }>;
  }> {
    const res = await apiRequest<Record<string, unknown>>('/api/projects/ai/capture-diff', {
      method: 'POST',
      body: payload,
    });
    return {
      ok: Boolean(res.ok ?? res.success ?? true),
      providerMode: String(res.providerMode || 'deterministic_parser'),
      transcript: String(res.transcript || payload.transcript),
      spans: Array.isArray(res.spans) ? (res.spans as never[]) : [],
      proposedDiffs: Array.isArray(res.proposedDiffs) ? (res.proposedDiffs as never[]) : [],
      clarifications: Array.isArray(res.clarifications) ? (res.clarifications as never[]) : [],
    };
  },

  async applyAiCaptureDiffs(payload: {
    projectId?: string;
    diffs: Array<Record<string, unknown>>;
  }): Promise<{
    success: boolean;
    projectId: string;
    appliedCount: number;
    createdTaskIds: string[];
    updatedTaskIds: string[];
    createdRiskIds: string[];
  }> {
    const res = await apiRequest<Record<string, unknown>>('/api/projects/ai/apply-diffs', {
      method: 'POST',
      body: payload,
    });
    return {
      success: Boolean(res.success ?? true),
      projectId: String(res.projectId || payload.projectId || ''),
      appliedCount: Number(res.appliedCount || 0),
      createdTaskIds: Array.isArray(res.createdTaskIds) ? (res.createdTaskIds as string[]) : [],
      updatedTaskIds: Array.isArray(res.updatedTaskIds) ? (res.updatedTaskIds as string[]) : [],
      createdRiskIds: Array.isArray(res.createdRiskIds) ? (res.createdRiskIds as string[]) : [],
    };
  },

  async getAiDailyDigest(): Promise<{
    generatedAt: string;
    providerMode: string;
    summary: string;
    counts: {
      activeProjects: number;
      dueSoonTasks: number;
      overdueTasks: number;
      highRisks: number;
    };
    risks: Array<{
      id: string;
      projectId: string;
      projectName: string;
      title: string;
      severity: string;
      type: string;
      ownerName: string;
      status: string;
      dueDate: string | null;
    }>;
    updates: Array<{
      id: string;
      projectId: string;
      projectName: string;
      title: string;
      status: string;
      updatedAt: string;
    }>;
  }> {
    const res = await apiRequest<Record<string, unknown>>('/api/projects/ai/daily-digest');
    const counts = (res.counts as Record<string, unknown> | undefined) || {};
    return {
      generatedAt: String(res.generatedAt || new Date().toISOString()),
      providerMode: String(res.providerMode || 'deterministic_parser'),
      summary: String(res.summary || ''),
      counts: {
        activeProjects: Number(counts.activeProjects || 0),
        dueSoonTasks: Number(counts.dueSoonTasks || 0),
        overdueTasks: Number(counts.overdueTasks || 0),
        highRisks: Number(counts.highRisks || 0),
      },
      risks: Array.isArray(res.risks) ? (res.risks as never[]) : [],
      updates: Array.isArray(res.updates) ? (res.updates as never[]) : [],
    };
  },

  async draftAiProjectPlan(payload: {
    goal: string;
    template?: 'hrms_rollout' | 'product_launch' | 'compliance_audit' | 'client_delivery';
    startDate?: string;
    teamSize?: number;
  }): Promise<{
    providerMode: string;
    plan: {
      projectName: string;
      description: string;
      template: 'hrms_rollout' | 'product_launch' | 'compliance_audit' | 'client_delivery';
      startDate: string;
      dueDate: string;
      weeks: Array<{
        weekNumber: number;
        title: string;
        tasks: Array<{
          id: string;
          title: string;
          priority: 'low' | 'medium' | 'high' | 'critical';
          estimatedHours: number;
          dueDate: string;
          conflictWarning?: string | null;
        }>;
      }>;
      milestones: Array<{
        title: string;
        weekNumber: number;
        dueDate: string;
      }>;
    };
  }> {
    const res = await apiRequest<Record<string, unknown>>('/api/projects/ai/draft-plan', {
      method: 'POST',
      body: payload,
    });
    return {
      providerMode: String(res.providerMode || 'deterministic_parser'),
      plan: res.plan as never,
    };
  },

  async triageProjectRisk(
    projectId: string,
    riskId: string,
    payload: {
      action: 'reassign' | 'move_deadline' | 'nudge' | 'dismiss' | 'blocked_reason';
      ownerName?: string;
      ownerId?: string;
      dueDate?: string;
      message?: string;
      reason?: string;
    }
  ): Promise<{ success: boolean; action: string; risk: Record<string, unknown> }> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/projects/${encodeURIComponent(projectId)}/risks/${encodeURIComponent(riskId)}/triage`,
      { method: 'POST', body: payload }
    );
    return {
      success: Boolean(res.success ?? true),
      action: String(res.action || payload.action),
      risk: (res.risk as Record<string, unknown>) || {},
    };
  },

  async createProjectRisk(
    projectId: string,
    payload: {
      title: string;
      type?: string;
      severity?: string;
      mitigation?: string;
      description?: string;
    }
  ) {
    return apiRequest<Record<string, unknown>>(`/api/projects/${encodeURIComponent(projectId)}/risks`, {
      method: 'POST',
      body: payload,
    });
  },

  async updateProjectRisk(projectId: string, riskId: string, patch: Record<string, unknown>) {
    return apiRequest<Record<string, unknown>>(
      `/api/projects/${encodeURIComponent(projectId)}/risks/${encodeURIComponent(riskId)}`,
      { method: 'PATCH', body: patch }
    );
  },

  async getProjectDiscussions(projectId: string): Promise<MobileProjectDiscussion[]> {
    const res = await apiRequest<unknown>(`/api/projects/${encodeURIComponent(projectId)}/discussions`);
    return asArray<MobileProjectDiscussion>(res, ['discussions', 'messages', 'items']);
  },

  async postProjectDiscussion(projectId: string, content: string, parentId?: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/projects/${encodeURIComponent(projectId)}/discussions`,
      { method: 'POST', body: { content, parentId } }
    );
  },

  async inviteProjectMember(
    projectId: string,
    payload: { email: string; name?: string; userId?: string; accessLevel?: string }
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/projects/${encodeURIComponent(projectId)}/members/invite`,
      { method: 'POST', body: payload }
    );
  },

  async getProjectFiles(projectId: string): Promise<MobileProjectFile[]> {
    const res = await apiRequest<unknown>(`/api/projects/${encodeURIComponent(projectId)}/files`);
    return asArray<MobileProjectFile>(res, ['files', 'items']);
  },

  async uploadProjectFile(projectId: string, file: { uri: string; name: string; type?: string }) {
    const fd = new FormData();
    fd.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.type || 'application/octet-stream',
    } as unknown as Blob);
    return apiUpload<Record<string, unknown>>(
      `/api/projects/${encodeURIComponent(projectId)}/files/upload`,
      fd
    );
  },

  async getActiveProjectTimer(): Promise<MobileActiveTimer | null> {
    try {
      const res = await apiRequest<Record<string, unknown>>('/api/projects/timer/active');
      const raw = unwrapData<Record<string, unknown>>(res, {});
      return (raw.timer as MobileActiveTimer) || null;
    } catch {
      return null;
    }
  },

  async startProjectTimer(payload: { projectId: string; taskId?: string; notes?: string }) {
    return apiRequest<Record<string, unknown>>('/api/projects/timer/start', {
      method: 'POST',
      body: payload,
    });
  },

  async stopProjectTimer() {
    return apiRequest<Record<string, unknown>>('/api/projects/timer/stop', {
      method: 'POST',
      body: {},
    });
  },

  // ── WorkDo Super-App Vertical 3: Field Sales & Orders ──────────
  async getMobileSales(params?: GetMobileSalesParams): Promise<MobileSaleRecord[]> {
    const qs = buildQueryString(
      params
        ? {
            paymentStatus: params.paymentStatus,
            type: params.type,
            search: params.search,
            startDate: params.startDate,
            endDate: params.endDate,
            customerId: params.customerId,
            warehouseId: params.warehouseId,
          }
        : undefined
    );
    const res = await apiRequest<unknown>(`/api/sales${qs}`);
    return asArray<MobileSaleRecord>(res, ['sales', 'items']);
  },

  async createMobileSale(payload: CreateMobileSalePayload): Promise<Record<string, unknown>> {
    const computedSubtotal =
      payload.subtotal !== undefined
        ? payload.subtotal
        : payload.items.reduce((sum, item) => sum + item.price * item.qty, 0);
    const res = await apiRequest<Record<string, unknown>>('/api/sales', {
      method: 'POST',
      body: {
        ...payload,
        customer: payload.customer || payload.customerName,
        customerName: payload.customerName,
        subtotal: computedSubtotal,
        paidAmount:
          payload.paidAmount !== undefined
            ? payload.paidAmount
            : payload.paymentStatus === 'unpaid'
              ? 0
              : payload.total,
      },
    });
    return unwrapData<Record<string, unknown>>(res, {});
  },

  // ── WorkDo Super-App Vertical 4: CRM Leads Pipeline ────────────
  async getMobileLeads(): Promise<MobileCrmLead[]> {
    const res = await apiRequest<unknown>('/api/crm/leads');
    return asArray<MobileCrmLead>(res, ['leads', 'items']);
  },

  async getMobileLeadDetail(leadId: string): Promise<MobileCrmLead> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/crm/leads/${encodeURIComponent(leadId)}`
    );
    return unwrapData<MobileCrmLead>(res, {
      id: leadId,
      name: '',
      title: '',
      company: '',
      email: '',
      phone: '',
      value: 0,
      stage: 'new',
    });
  },

  async createMobileLead(payload: CreateMobileLeadPayload): Promise<MobileCrmLead> {
    const res = await apiRequest<Record<string, unknown>>('/api/crm/leads', {
      method: 'POST',
      body: {
        ...payload,
        name: payload.name || payload.contactName || payload.title,
      },
    });
    return unwrapData<MobileCrmLead>(res, {
      id: '',
      name: payload.contactName || payload.title,
      title: payload.title,
      company: payload.company || '',
      email: payload.email || '',
      phone: payload.phone || '',
      value: payload.value ?? 0,
      stage: payload.stage || 'lead',
    });
  },

  async updateMobileLeadStage(
    leadId: string,
    stage: string
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/crm/leads/${encodeURIComponent(leadId)}`,
      {
        method: 'PUT',
        body: { stage },
      }
    );
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async updateMobileLead(
    leadId: string,
    payload: Partial<CreateMobileLeadPayload>
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/crm/leads/${encodeURIComponent(leadId)}`,
      {
        method: 'PUT',
        body: payload,
      }
    );
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async deleteMobileLead(leadId: string): Promise<Record<string, unknown>> {
    return apiRequest<Record<string, unknown>>(
      `/api/crm/leads/${encodeURIComponent(leadId)}`,
      { method: 'DELETE' }
    );
  },

  // ── WorkDo Super-App Vertical 5: Support Tickets & Helpdesk ────
  async getHelpdeskTaxonomy(): Promise<HelpdeskTaxonomyResponse> {
    const fallback: HelpdeskTaxonomyResponse = {
      categories: [
        'IT & Hardware',
        'Payroll & Salary',
        'Leave & Attendance',
        'HR Policies',
        'Workplace & Facilities',
      ],
      subCategoriesByCategory: {
        'IT & Hardware': ['Laptop / Desktop', 'VPN & Remote Access', 'Email & Account Access', 'Software License', 'Other IT'],
        'Payroll & Salary': ['Payslip Discrepancy', 'TDS / Tax Deduction', 'EPF / UAN / ESIC', 'Reimbursement Payout', 'Bank Account Update'],
        'Leave & Attendance': ['Leave Balance Correction', 'Biometric / Punch Issue', 'Shift / Roster Change', 'Regularization Query'],
        'HR Policies': ['HR Letter / NOC', 'Benefits & Insurance', 'Onboarding / Probation', 'Policy Clarification'],
        'Workplace & Facilities': ['ID Card / Access Badge', 'Seating & Desk', 'Transport & Parking', 'Office Maintenance'],
      },
      priorities: [
        { key: 'low', label: 'Low', slaHours: 48 },
        { key: 'medium', label: 'Medium', slaHours: 24 },
        { key: 'high', label: 'High', slaHours: 12 },
        { key: 'urgent', label: 'Urgent', slaHours: 4 },
      ],
    };
    try {
      const res = await apiRequest<Record<string, unknown>>('/api/helpdesk/taxonomy');
      if (res && Array.isArray(res.categories)) {
        return {
          categories: res.categories as string[],
          subCategoriesByCategory: (res.subCategoriesByCategory as Record<string, string[]>) || fallback.subCategoriesByCategory,
          priorities: Array.isArray(res.priorities)
            ? (res.priorities as Array<{ key: string; label: string; slaHours: number }>)
            : fallback.priorities,
        };
      }
      return fallback;
    } catch {
      return fallback;
    }
  },

  async getMobileTickets(params?: GetMobileTicketsParams): Promise<MobileSupportTicket[]> {
    const qs = buildQueryString(
      params
        ? {
            status: params.status,
            priority: params.priority,
            category: params.category,
            search: params.search,
          }
        : undefined
    );
    const res = await apiRequest<unknown>(`/api/helpdesk/tickets${qs}`);
    return asArray<MobileSupportTicket>(res, ['tickets', 'items']);
  },

  async getMobileTicketById(ticketId: string): Promise<MobileSupportTicket | null> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/helpdesk/tickets/${encodeURIComponent(ticketId)}`
    );
    if (!res || typeof res !== 'object') return null;
    return unwrapData<MobileSupportTicket>(res, res as unknown as MobileSupportTicket);
  },

  async updateMobileTicketStatus(
    ticketId: string,
    status: string
  ): Promise<MobileSupportTicket> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/helpdesk/tickets/${encodeURIComponent(ticketId)}/status`,
      {
        method: 'PUT',
        body: { status },
      }
    );
    return unwrapData<MobileSupportTicket>(res, res as unknown as MobileSupportTicket);
  },

  async createMobileTicket(
    payload: CreateMobileTicketPayload
  ): Promise<MobileSupportTicket> {
    const res = await apiRequest<Record<string, unknown>>('/api/helpdesk/tickets', {
      method: 'POST',
      body: payload,
    });
    return unwrapData<MobileSupportTicket>(res, {
      id: '',
      subject: payload.subject,
      category: payload.category || 'IT & Hardware',
      priority: payload.priority || 'medium',
      description: payload.description,
      status: 'open',
    });
  },

  async replyMobileTicket(
    ticketId: string,
    message: string
  ): Promise<MobileTicketComment> {
    const encodedId = encodeURIComponent(ticketId);
    try {
      const res = await apiRequest<Record<string, unknown>>(
        `/api/helpdesk/tickets/${encodedId}/comments`,
        {
          method: 'POST',
          body: { message },
        }
      );
      return unwrapData<MobileTicketComment>(res, {
        id: '',
        ticketId,
        authorName: 'You',
        message,
      });
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 404) {
        const res = await apiRequest<Record<string, unknown>>(
          `/api/helpdesk/tickets/${encodedId}/reply`,
          {
            method: 'POST',
            body: { message },
          }
        );
        return unwrapData<MobileTicketComment>(res, {
          id: '',
          ticketId,
          authorName: 'You',
          message,
        });
      }
      throw err;
    }
  },

  // ── Employee Self-Service Extended (/api/v1/me/*) ──────────────
  // Attendance: Regularizations, WFH/Overtime/Shift Swaps, Shifts, Policies, Timesheets
  async getMyRegularizations() {
    const res = await apiRequest<unknown>('/api/v1/me/attendance/regularizations');
    return asArray<Record<string, unknown>>(res, ['regularizations', 'items']);
  },

  async createMyRegularization(payload: {
    attendanceDate: string;
    proposedIn?: string;
    proposedOut?: string;
    regularizationType?: string;
    reason: string;
  }) {
    const dateOnly = payload.attendanceDate.trim().slice(0, 10);
    const taggedReason =
      payload.regularizationType && payload.regularizationType !== 'general'
        ? `[${payload.regularizationType.replace(/_/g, ' ').toUpperCase()}] ${payload.reason.trim()}`
        : payload.reason.trim();
    // FIX-084: Always serialize local wall-clock times with explicit ISO-8601 timezone offsets
    return apiRequest<Record<string, unknown>>('/api/v1/me/attendance/regularizations', {
      method: 'POST',
      body: {
        attendanceDate: dateOnly,
        proposedIn: serializeLocalDateTimeWithOffset(dateOnly, payload.proposedIn),
        proposedOut: serializeLocalDateTimeWithOffset(dateOnly, payload.proposedOut),
        reason: taggedReason,
      },
    });
  },

  async withdrawMyRegularization(id: string) {
    try {
      return await apiRequest<Record<string, unknown>>(
        `/api/v1/me/attendance/regularizations/${encodeURIComponent(id)}/withdraw`,
        { method: 'POST', body: {} }
      );
    } catch {
      return apiRequest<Record<string, unknown>>(
        `/api/v1/me/regularizations/${encodeURIComponent(id)}/withdraw`,
        { method: 'POST', body: {} }
      );
    }
  },

  async getMyProfile() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/profile');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async revealSensitiveProfile(params?: {
    reason?: string;
    biometricVerified?: boolean;
  }): Promise<RevealedSensitiveProfile> {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/profile/reveal-sensitive', {
      method: 'POST',
      body: {
        reason: params?.reason || 'self_service_mobile_unmask',
        biometricVerified: Boolean(params?.biometricVerified),
      },
    });
    return unwrapData<RevealedSensitiveProfile>(res, {
      pan: null,
      aadhaar: null,
      uan: null,
      esiNumber: null,
      pfNumber: null,
      bankAccount: null,
      bankIfsc: null,
      bankName: null,
      bankBranch: null,
      ttlSeconds: 30,
    });
  },

  async updateMyProfile(payload: {
    phone?: string;
    gender?: string;
    address?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    emergencyContactRelation?: string;
    avatarUrl?: string;
  }) {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/profile', {
      method: 'PUT',
      body: payload,
    });
    return unwrapData<Record<string, unknown>>(res, {});
  },

  getAwardCertificatePdfPath(awardId: string) {
    return `/api/v1/me/awards/${encodeURIComponent(awardId)}/certificate/download`;
  },

  async getMyAttendanceRequests() {
    const res = await apiRequest<unknown>('/api/v1/me/attendance/requests');
    if (Array.isArray(res)) return res as Record<string, unknown>[];
    const data = unwrapData<Record<string, unknown>>(res, {});
    const combined: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    for (const key of ['wfh', 'wfhRequests', 'overtime', 'overtimeRequests', 'swaps', 'shiftSwaps', 'requests', 'items']) {
      if (Array.isArray(data[key])) {
        const defaultCategory = key === 'swaps' || key === 'shiftSwaps' ? 'SHIFT_SWAP' : key;
        for (const r of data[key] as Record<string, unknown>[]) {
          const dedupeId = r.id ? `${defaultCategory}:${String(r.id)}` : '';
          if (dedupeId && seen.has(dedupeId)) continue;
          if (dedupeId) seen.add(dedupeId);
          combined.push({
            ...r,
            requestCategory: r.requestCategory || r.type || defaultCategory,
          });
        }
      }
    }
    return combined.length > 0 ? combined : asArray<Record<string, unknown>>(res, ['requests', 'items']);
  },

  async createMyAttendanceRequest(payload: {
    type: 'WFH' | 'OVERTIME' | 'SHIFT_SWAP';
    date?: string;
    fromDate?: string;
    toDate?: string;
    shiftDate?: string;
    targetEmployeeId?: string;
    hours?: number;
    startTime?: string;
    endTime?: string;
    reason: string;
  }) {
    const body =
      payload.type === 'SHIFT_SWAP'
        ? {
            ...payload,
            shiftDate: payload.shiftDate || payload.date,
          }
        : payload;
    return apiRequest<Record<string, unknown>>('/api/v1/me/attendance/requests', {
      method: 'POST',
      body,
    });
  },

  async getMyShifts() {
    const res = await apiRequest<unknown>('/api/v1/me/attendance/shifts');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getMyAttendancePolicies() {
    const res = await apiRequest<unknown>('/api/v1/me/attendance/policies');
    const arr = asArray<Record<string, unknown>>(res, ['policies', 'items']);
    if (arr.length > 0) return arr;
    const single = unwrapData<Record<string, unknown>>(res, {});
    if (single && typeof single === 'object' && !Array.isArray(single) && Object.keys(single).length > 0) {
      if (single.id || single.name || single.graceMinutes !== undefined || single.fullDayHours !== undefined) {
        return [single];
      }
    }
    return [];
  },

  async getMyTimesheets() {
    const res = await apiRequest<unknown>('/api/v1/me/attendance/timesheets');
    return asArray<Record<string, unknown>>(res, ['timesheets', 'items']);
  },

  async submitMyTimesheet(payload: {
    workDate: string;
    hours: number;
    project?: string;
    projectId?: string;
    taskId?: string;
    billable?: boolean;
    notes?: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/timesheets', {
      method: 'POST',
      body: {
        date: payload.workDate.trim(),
        hours: Number(payload.hours),
        description: payload.notes?.trim() || payload.project?.trim() || 'Logged work hours',
        projectId: payload.projectId || undefined,
        taskId: payload.taskId || undefined,
        billable: payload.billable !== undefined ? payload.billable : true,
      },
    });
  },

  async deleteTimesheet(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/timesheets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async getTeamTimesheets(params?: { status?: string; projectId?: string }) {
    const qs = buildQueryString(params);
    const res = await apiRequest<unknown>(`/api/timesheets${qs}`);
    return asArray<Record<string, unknown>>(res, ['timesheets', 'items']);
  },

  async approveTeamTimesheet(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/timesheets/${encodeURIComponent(id)}/approve`, {
      method: 'PUT',
      body: {},
    });
  },

  async rejectTeamTimesheet(id: string, reason?: string) {
    return apiRequest<Record<string, unknown>>(`/api/timesheets/${encodeURIComponent(id)}/reject`, {
      method: 'PUT',
      body: { reason: reason || 'Rejected by reviewer' },
    });
  },

  async lockTimesheetPeriod(payload: { startDate: string; endDate: string }) {
    return apiRequest<Record<string, unknown>>('/api/timesheets/lock-period', {
      method: 'POST',
      body: payload,
    });
  },

  // Leave Extended: Team Calendar, Policies, Encashment & Comp-Off, Cancel
  async getMyLeavePolicies() {
    const res = await apiRequest<unknown>('/api/v1/me/leave/policies');
    return asArray<Record<string, unknown>>(res, ['policies', 'leaveTypePolicies', 'items']);
  },

  async getMyTeamLeaveCalendar() {
    const res = await apiRequest<unknown>('/api/v1/me/leave/team-calendar');
    return asArray<Record<string, unknown>>(res, ['leaves', 'events', 'calendar', 'items']);
  },

  async getMyEncashmentCompOff(): Promise<Record<string, unknown>> {
    const [overview, listRes] = await Promise.all([
      apiRequest<Record<string, unknown>>('/api/v1/me/leave/encashment-compoff/overview').catch(() => ({})),
      apiRequest<unknown>('/api/v1/me/leave/encashment-compoff/requests').catch(() => []),
    ]);
    const unwrapped = unwrapData<Record<string, unknown>>(overview, {});
    const reqList = asArray<Record<string, unknown>>(listRes, ['items', 'requests', 'history', 'records']);
    return {
      ...unwrapped,
      requests: reqList.length > 0 ? reqList : ((unwrapped.requests as Record<string, unknown>[]) || []),
    };
  },

  async requestMyCompOff(payload: {
    workedOnDate: string;
    workType?: 'WEEKEND' | 'HOLIDAY' | 'OVERTIME';
    actualHoursWorked: number;
    requestedDays: number;
    reason: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/leave/encashment-compoff/comp-offs', {
      method: 'POST',
      body: payload,
    });
  },

  async requestMyLeaveEncashment(payload: {
    leaveTypeId: string;
    days: number;
    reason: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/leave/encashment-compoff/encashments', {
      method: 'POST',
      body: payload,
    });
  },

  async cancelMyLeaveApplication(id: string, reason?: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/me/leave/applications/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: reason ? { reason } : {},
    });
  },

  // Payroll, Tax, Reimbursements, Loans & Benefits
  async getMySalaryStructure() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/payroll/salary');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getMyTaxDeclaration(financialYear?: string) {
    const qs = financialYear ? `?financialYear=${encodeURIComponent(financialYear)}` : '';
    const res = await apiRequest<Record<string, unknown>>(`/api/v1/me/payroll/tax${qs}`);
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async submitMyTaxDeclaration(payload: {
    financialYear: string;
    taxRegime: 'old' | 'new';
    section80C?: number;
    section80D?: number;
    section80G?: number;
    houseRentPaid?: number;
    landlordName?: string;
    landlordPan?: string;
    homeLoanInterest?: number;
    otherIncome?: number;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/payroll/tax/declare', {
      method: 'POST',
      body: payload,
    });
  },

  async uploadMyTaxProof(payload: {
    financialYear?: string;
    section: string;
    fileName: string;
    fileUrl: string;
    fileType?: string;
    declaredAmount?: number;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/payroll/tax-declaration/proofs', {
      method: 'POST',
      body: payload,
    });
  },

  async deleteMyTaxProof(proofId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/payroll/tax-declaration/proofs/${encodeURIComponent(proofId)}`,
      { method: 'DELETE' }
    );
  },

  async getMyReimbursementsAndLoans() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/payroll/reimbursements-loans');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  /**
   * FIX-044: Upload expense receipt binary via tenant-isolated R2 presigned flow
   * (returning a short stored URL instead of overflowing VarChar(500) with base64 dataUrl).
   */
  async uploadExpenseReceipt(file: {
    uri: string;
    name: string;
    mimeType?: string;
    sizeBytes?: number;
  }): Promise<{ receiptUrl: string; fileId?: string; fileName: string }> {
    const allowedMimes = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/jpg']);
    const mime = String(file.mimeType || 'image/jpeg').toLowerCase();
    if (!allowedMimes.has(mime)) {
      throw new Error('Only PDF, PNG, or JPG/JPEG receipt files are allowed.');
    }
    if (file.sizeBytes && file.sizeBytes > 10 * 1024 * 1024) {
      throw new Error('Receipt file size must be 10 MB or smaller.');
    }

    const uploaded = await this.uploadPersonalFile({
      uri: file.uri,
      name: file.name || 'receipt.jpg',
      mimeType: mime,
      sizeBytes: file.sizeBytes,
    });
    const rec = (uploaded?.data as Record<string, unknown>) || uploaded;
    const fileId = String(rec?.id || rec?.fileId || '');
    const explicitUrl = String(rec?.url || rec?.downloadUrl || rec?.streamUrl || '').trim();
    const resolvedUrl =
      explicitUrl && explicitUrl.length <= 490
        ? explicitUrl
        : fileId
          ? `/api/v1/files/${encodeURIComponent(fileId)}/download`
          : '';
    if (!resolvedUrl) {
      throw new Error('Receipt upload completed without a valid file URL. Please retry.');
    }
    return {
      receiptUrl: resolvedUrl,
      fileId: fileId || undefined,
      fileName: file.name || 'receipt.jpg',
    };
  },

  async submitMyReimbursement(payload: {
    title: string;
    merchant?: string;
    amount: number;
    expenseDate: string;
    description?: string;
    category?: string;
    receiptUrl?: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/payroll/reimbursements', {
      method: 'POST',
      body: payload,
    });
  },

  async requestMyLoan(payload: {
    loanType?: string;
    principal: number;
    tenureMonths: number;
    deductionStartMonth?: string;
    reason: string;
  }) {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const defaultMonth = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}`;
    return apiRequest<Record<string, unknown>>('/api/v1/me/payroll/loans/request', {
      method: 'POST',
      body: {
        loanType: payload.loanType || 'salary_advance',
        principal: Number(payload.principal),
        tenureMonths: Math.max(1, Number(payload.tenureMonths) || 12),
        deductionStartMonth: payload.deductionStartMonth?.trim() || defaultMonth,
        reason: payload.reason.trim(),
      },
    });
  },

  async getMyStatutoryForms() {
    const res = await apiRequest<unknown>('/api/v1/me/payroll/statutory-forms');
    return asArray<Record<string, unknown>>(res, ['availableForms', 'forms', 'items']);
  },

  getPayslipPdfPath(payslipId: string) {
    return `/api/v1/me/payroll/payslips/${encodeURIComponent(payslipId)}/download/pdf`;
  },

  getHrPayslipPdfPath(payslipId: string) {
    return `/api/v1/hr/payroll/payslips/${encodeURIComponent(payslipId)}/download/pdf`;
  },

  getStatutoryFormPdfPath(code: string) {
    return `/api/v1/me/payroll/statutory-forms/${encodeURIComponent(code)}/download`;
  },

  async getMyBenefits() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/benefits/my-benefits');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  // Performance & Training Extended
  async getMyPerformanceReviews() {
    const res = await apiRequest<unknown>('/api/v1/me/performance/reviews');
    return asArray<Record<string, unknown>>(res, ['reviews', 'appraisals', 'items']);
  },

  async getMyPerformanceGoals() {
    const res = await apiRequest<unknown>('/api/v1/me/performance/goals');
    return asArray<Record<string, unknown>>(res, ['goals', 'items']);
  },

  async getMyPerformanceCycles() {
    const res = await apiRequest<unknown>('/api/v1/me/performance/cycles');
    return asArray<Record<string, unknown>>(res, ['cycles', 'items']);
  },

  async acknowledgeMyReview(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/me/performance/reviews/${encodeURIComponent(id)}/acknowledge`, {
      method: 'PUT',
      body: {},
    });
  },

  async getMyTrainingPrograms() {
    const res = await apiRequest<unknown>('/api/v1/me/training/programs');
    return asArray<Record<string, unknown>>(res, ['programs', 'items']);
  },

  async getMyTrainingSessions() {
    const res = await apiRequest<unknown>('/api/v1/me/training/sessions');
    return asArray<Record<string, unknown>>(res, ['sessions', 'items']);
  },

  async registerTrainingSession(sessionId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/training/sessions/${encodeURIComponent(sessionId)}/register`,
      { method: 'POST', body: {} }
    );
  },

  async getMyCertifications() {
    const res = await apiRequest<unknown>('/api/v1/me/training/certifications');
    return asArray<Record<string, unknown>>(res, ['certifications', 'items']);
  },

  // Documents & Assets Extended
  async getMyContracts() {
    const res = await apiRequest<unknown>('/api/v1/me/documents/contracts');
    return asArray<Record<string, unknown>>(res, ['contracts', 'items']);
  },

  async getMyDocumentAcknowledgements() {
    const res = await apiRequest<unknown>('/api/v1/me/documents/acknowledgements');
    return asArray<Record<string, unknown>>(res, ['acknowledgements', 'items']);
  },

  async acknowledgeMyDocument(documentId: string, comments?: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/documents/acknowledgements/${encodeURIComponent(documentId)}`,
      { method: 'POST', body: comments ? { comments } : {} }
    );
  },

  async getMyDocumentCompliance() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/documents/compliance');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async renewMyDocument(
    docId: string,
    payload: { fileName: string; fileUrl?: string; expiryDate?: string; notes?: string }
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/documents/${encodeURIComponent(docId)}/renew`,
      { method: 'POST', body: payload }
    );
  },

  async getMyAssetTypes() {
    const res = await apiRequest<unknown>('/api/v1/me/assets/types');
    return asArray<Record<string, unknown>>(res, ['types', 'categories', 'items']);
  },

  async getMyDocumentRequests() {
    const res = await apiRequest<unknown>('/api/v1/me/documents/requests');
    return asArray<Record<string, unknown>>(res, ['requests', 'items']);
  },

  async createMyDocumentRequest(payload: {
    title?: string;
    documentType?: string;
    letterType?: string;
    purpose?: string;
    reason?: string;
    notes?: string;
  }) {
    const letterType = (payload.letterType || payload.documentType || payload.title || 'General Letter').trim();
    const purpose = (payload.purpose || payload.reason || payload.notes || payload.title || 'Employee Request').trim();
    return apiRequest<Record<string, unknown>>('/api/v1/me/documents/requests', {
      method: 'POST',
      body: {
        title: (payload.title || letterType).trim(),
        documentType: (payload.documentType || letterType).trim(),
        letterType,
        purpose,
        notes: payload.notes || '',
        reason: payload.reason || purpose,
      },
    });
  },

  async getMyAssetRequests() {
    const res = await apiRequest<unknown>('/api/v1/me/assets/requests');
    return asArray<Record<string, unknown>>(res, ['requests', 'items']);
  },

  async createMyAssetRequest(payload: {
    categoryName?: string;
    itemName?: string;
    assetType?: string;
    title?: string;
    purpose?: string;
    reason?: string;
    notes?: string;
    priority?: string;
    urgency?: string;
    quantity?: number;
  }) {
    const categoryName = (payload.categoryName || payload.assetType || payload.title || 'Laptop').trim();
    const itemName = (payload.itemName || payload.title || payload.assetType || categoryName).trim();
    const purpose = (payload.purpose || payload.reason || payload.notes || itemName).trim();
    const rawPriority = String(payload.priority || payload.urgency || 'medium').trim().toLowerCase();
    const priority = rawPriority === 'normal' ? 'medium' : rawPriority;
    return apiRequest<Record<string, unknown>>('/api/v1/me/assets/requests', {
      method: 'POST',
      body: {
        categoryName,
        itemName,
        purpose,
        notes: payload.notes || purpose,
        priority,
        urgency: payload.urgency || priority,
        quantity: payload.quantity ?? 1,
      },
    });
  },

  async acknowledgeMyAsset(assignmentId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/assets/assignments/${encodeURIComponent(assignmentId)}/acknowledge`,
      { method: 'POST', body: {} }
    );
  },

  // Lifecycle (Awards, Promotions, Transfers, Trips, Warnings, Resignation, Complaints)
  async getMyAwards() {
    const res = await apiRequest<unknown>('/api/v1/me/lifecycle/awards');
    return asArray<Record<string, unknown>>(res, ['awards', 'items']);
  },

  async getMyPromotions() {
    const res = await apiRequest<unknown>('/api/v1/me/lifecycle/promotions');
    return asArray<Record<string, unknown>>(res, ['promotions', 'items']);
  },

  async getMyTransfers() {
    const res = await apiRequest<unknown>('/api/v1/me/lifecycle/transfers');
    return asArray<Record<string, unknown>>(res, ['transfers', 'items']);
  },

  async getMyWarnings() {
    const res = await apiRequest<unknown>('/api/v1/me/lifecycle/warnings');
    return asArray<Record<string, unknown>>(res, ['warnings', 'items']);
  },

  async acknowledgeMyWarning(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/me/lifecycle/warnings/${encodeURIComponent(id)}/acknowledge`, {
      method: 'PUT',
      body: {},
    });
  },

  async submitWarningResponse(id: string, response: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/me/lifecycle/warnings/${encodeURIComponent(id)}/response`, {
      method: 'PUT',
      body: { response: response.trim() },
    });
  },

  async getMyResignation() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/lifecycle/resignation');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async submitMyResignation(payload: {
    requestedLastWorkingDay?: string;
    lastWorkingDate?: string;
    reason: string;
    description?: string;
    comments?: string;
  }) {
    const resolvedLwd = payload.requestedLastWorkingDay || payload.lastWorkingDate;
    const resolvedDesc = payload.description ?? payload.comments;
    return apiRequest<Record<string, unknown>>('/api/v1/me/lifecycle/resignation', {
      method: 'POST',
      body: {
        ...(resolvedLwd ? { requestedLastWorkingDay: resolvedLwd } : {}),
        reason: payload.reason,
        ...(resolvedDesc ? { description: resolvedDesc } : {}),
      },
    });
  },

  async withdrawMyResignation(id: string, reason?: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/lifecycle/resignation/${encodeURIComponent(id)}/withdraw`,
      {
        method: 'POST',
        body: { reason: reason?.trim() || 'Employee withdrew resignation via mobile app' },
      }
    );
  },

  async getMyExitClearance() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/lifecycle/exit');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getMyProbation() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/lifecycle/probation');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async requestMyTransfer(payload: { reason: string; toBranchId?: string; toDeptId?: string }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/lifecycle/transfers/request', {
      method: 'POST',
      body: payload,
    });
  },

  async getMyTrips() {
    const res = await apiRequest<unknown>('/api/v1/me/lifecycle/trips');
    return asArray<Record<string, unknown>>(res, ['trips', 'items']);
  },

  async createMyTrip(payload: {
    purpose: string;
    destination: string;
    startDate: string;
    endDate: string;
    estimatedCost?: number;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/lifecycle/trips', {
      method: 'POST',
      body: payload,
    });
  },

  async getMyComplaints() {
    const res = await apiRequest<unknown>('/api/v1/me/lifecycle/complaints');
    return asArray<Record<string, unknown>>(res, ['complaints', 'items']);
  },

  async createMyComplaint(payload: { subject: string; category?: string; description: string; isAnonymous?: boolean }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/lifecycle/complaints', {
      method: 'POST',
      body: payload,
    });
  },

  // Internal Recruitment (Jobs, Interviews, Onboarding, Assessments)
  async getInternalJobPostings() {
    const res = await apiRequest<unknown>('/api/v1/me/recruitment/job-postings');
    return asArray<Record<string, unknown>>(res, ['jobs', 'jobPostings', 'items']);
  },

  async applyInternalJob(jobId: string, notes?: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/recruitment/job-postings/${encodeURIComponent(jobId)}/apply`,
      { method: 'POST', body: notes ? { notes } : {} }
    );
  },

  async getMyInterviews() {
    const res = await apiRequest<unknown>('/api/v1/me/recruitment/interviews');
    return asArray<Record<string, unknown>>(res, ['interviews', 'items']);
  },

  async getMyOnboarding() {
    const res = await apiRequest<unknown>('/api/v1/me/recruitment/onboarding');
    const tasks = asArray<Record<string, unknown>>(res, ['tasks', 'items']);
    return { tasks };
  },

  async getMyAssessments() {
    const res = await apiRequest<unknown>('/api/v1/me/recruitment/assessments');
    return asArray<Record<string, unknown>>(res, ['assessments', 'items']);
  },

  // Organization, Engagement, Profile Requests & POSH
  async getOrgAnnouncements(params?: { tab?: string; search?: string }) {
    const qs = new URLSearchParams();
    if (params?.tab && params.tab !== 'all') qs.set('tab', params.tab);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest<unknown>(`/api/v1/me/organization/announcements${suffix}`);
    return asArray<Record<string, unknown>>(res, ['announcements', 'items']);
  },

  async getOrgAnnouncementDetail(id: string) {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/me/organization/announcements/${encodeURIComponent(id)}`
    );
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async recordAnnouncementView(id: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/organization/announcements/${encodeURIComponent(id)}/view`,
      { method: 'POST', body: {} }
    );
  },

  async acknowledgeAnnouncement(id: string, comments?: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/organization/announcements/${encodeURIComponent(id)}/acknowledge`,
      {
        method: 'POST',
        body: comments?.trim() ? { comments: comments.trim() } : {},
      }
    );
  },

  async getOrgHolidays(params?: {
    year?: number | 'all';
    month?: number | 'all';
    type?: string;
    search?: string;
  }) {
    const meta = await this.getOrgHolidaysWithMeta(params);
    return meta.data;
  },

  async getOrgHolidaysWithMeta(params?: {
    year?: number | 'all';
    month?: number | 'all';
    type?: string;
    search?: string;
    includeEvents?: boolean;
  }): Promise<{
    data: Record<string, unknown>[];
    total: number;
    monthCounts: Record<string, number>;
    upcomingCount: number;
    upcomingEvents: Record<string, unknown>[];
  }> {
    const qs = new URLSearchParams();
    if (params?.year !== undefined) qs.set('year', String(params.year));
    if (params?.month !== undefined && params.month !== 'all') qs.set('month', String(params.month));
    if (params?.type && params.type !== 'all') qs.set('type', params.type);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    if (params?.includeEvents) qs.set('includeEvents', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/me/organization/holidays${suffix}`
    );
    const data = asArray<Record<string, unknown>>(res, ['holidays', 'items']);
    const monthCounts =
      res && typeof res.monthCounts === 'object' && res.monthCounts
        ? (res.monthCounts as Record<string, number>)
        : {};
    const upcomingEvents = Array.isArray(res?.upcomingEvents)
      ? (res.upcomingEvents as Record<string, unknown>[])
      : [];
    return {
      data,
      total: typeof res?.total === 'number' ? res.total : data.length,
      monthCounts,
      upcomingCount: typeof res?.upcomingCount === 'number' ? res.upcomingCount : data.length,
      upcomingEvents,
    };
  },

  async getNotificationDetail(id: string, markRead = true): Promise<Record<string, unknown>> {
    try {
      const res = await apiRequest<Record<string, unknown>>(
        `/api/v1/me/notifications/${encodeURIComponent(id)}?markRead=${markRead ? 'true' : 'false'}`
      );
      return unwrapData<Record<string, unknown>>(res, {});
    } catch {
      return (await this.getPlatformNotificationDetail(id)) as unknown as Record<string, unknown>;
    }
  },

  async getOrgStructure() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/organization/structure');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getMyEngagementHub() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/engagement/hub');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async postMyKudos(payload: { toEmployeeId: string; message: string; coreValue?: string; points?: number }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/engagement/kudos', {
      method: 'POST',
      body: {
        toEmployeeId: payload.toEmployeeId,
        message: payload.message,
        coreValue: payload.coreValue || 'Teamwork',
        points: payload.points ?? 25,
      },
    });
  },

  async getMyProfileChangeRequests(params?: { status?: string; category?: string }) {
    const qs = buildQueryString(params ? { status: params.status, category: params.category } : undefined);
    const res = await apiRequest<unknown>(`/api/v1/me/profile/change-requests${qs}`);
    return asArray<Record<string, unknown>>(res, ['requests', 'changeRequests', 'items']);
  },

  async getMyProfileChangeRequestDetail(id: string) {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/me/profile/change-requests/${encodeURIComponent(id)}`
    );
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async createMyProfileChangeRequest(payload: {
    category?: 'personal' | 'address' | 'emergency_contact' | 'banking' | 'tax_identity' | string;
    fieldCategory?: string;
    fieldKey?: string;
    changes?: Record<string, unknown>;
    newValue?: unknown;
    proposedValue?: string;
    proofMediaId?: string;
    reason?: string;
    isDraft?: boolean;
  }) {
    const targetCategory = payload.category || payload.fieldCategory || 'personal';
    let resolvedChanges = payload.changes;
    if (!resolvedChanges && payload.proposedValue && !payload.fieldKey) {
      try {
        const parsed = JSON.parse(payload.proposedValue);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          resolvedChanges = parsed as Record<string, unknown>;
        }
      } catch {
        // Not JSON; fall through with fieldKey below
      }
    }
    return apiRequest<Record<string, unknown>>('/api/v1/me/profile/change-requests', {
      method: 'POST',
      body: {
        category: targetCategory,
        fieldCategory: targetCategory,
        fieldKey: payload.fieldKey,
        changes: resolvedChanges,
        newValue: payload.newValue ?? (resolvedChanges ? undefined : payload.proposedValue),
        proofMediaId: payload.proofMediaId || undefined,
        reason: payload.reason,
        isDraft: Boolean(payload.isDraft),
      },
    });
  },

  async updateMyProfileChangeRequest(
    id: string,
    payload: {
      changes?: Record<string, unknown>;
      newValue?: unknown;
      proofMediaId?: string;
      reason?: string;
      submitNow?: boolean;
    }
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/profile/change-requests/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: payload,
      }
    );
  },

  async cancelMyProfileChangeRequest(id: string, reason?: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/profile/change-requests/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        body: reason ? { reason } : {},
      }
    );
  },

  async getMyPoshCases() {
    const res = await apiRequest<unknown>('/api/v1/me/posh/my-cases');
    return asArray<Record<string, unknown>>(res, ['cases', 'items']);
  },

  async createMyPoshCase(payload: {
    respondentName: string;
    incidentDate: string;
    summary: string;
    isAnonymous?: boolean;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/posh/cases', {
      method: 'POST',
      body: payload,
    });
  },

  // ── HR Management Suite (/api/v1/hr/*) — RBAC Protected ────────
  async getHrDashboard() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/dashboard');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getHrEmployees(
    searchOrParams?:
      | string
      | { search?: string; page?: number; limit?: number; departmentId?: string; status?: string }
  ) {
    const query: Record<string, string | undefined> | undefined =
      typeof searchOrParams === 'string'
        ? searchOrParams
          ? { search: searchOrParams }
          : undefined
        : searchOrParams
          ? {
              search: searchOrParams.search,
              page: searchOrParams.page !== undefined ? String(searchOrParams.page) : undefined,
              limit: searchOrParams.limit !== undefined ? String(searchOrParams.limit) : undefined,
              departmentId: searchOrParams.departmentId,
              status: searchOrParams.status,
            }
          : undefined;
    const qs = buildQueryString(query);
    const res = await apiRequest<unknown>(`/api/v1/hr/employees${qs}`);
    return asArray<Record<string, unknown>>(res, ['employees', 'items']);
  },

  async getHrEmployeeDetail(id: string) {
    const res = await apiRequest<Record<string, unknown>>(`/api/v1/hr/employees/${encodeURIComponent(id)}`);
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getHrEmployeeIdPreview(branchId?: string) {
    const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
    const res = await apiRequest<Record<string, unknown>>(`/api/v1/hr/employees/system-id/preview${qs}`);
    return unwrapData<Record<string, unknown>>(res, res);
  },

  async getHrAttendancePolicies() {
    try {
      const res = await apiRequest<unknown>('/api/v1/hr/attendance/policies');
      return asArray<Record<string, unknown>>(res, ['policies', 'items', 'data']);
    } catch {
      return [];
    }
  },

  async getHrDocumentTypes() {
    try {
      const res = await apiRequest<unknown>('/api/v1/hr/organization/document-types?limit=100');
      return asArray<Record<string, unknown>>(res, ['documentTypes', 'items', 'data']);
    } catch {
      return [];
    }
  },

  async updateHrEmployee(id: string, payload: Record<string, unknown>) {
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/employees/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
  },

  // HR Attendance
  async getHrLiveAttendance() {
    const res = await apiRequest<unknown>('/api/v1/hr/attendance/live');
    const data = unwrapData<Record<string, unknown>>(res, {});
    const todayPunches = Array.isArray(data.todayPunches)
      ? (data.todayPunches as Record<string, unknown>[])
      : Array.isArray(data.records)
        ? (data.records as Record<string, unknown>[])
        : Array.isArray(data.employees)
          ? (data.employees as Record<string, unknown>[])
          : [];
    const rawSummary = (data.summary as Record<string, unknown> | undefined) || {};
    const checkedIn = Number(rawSummary.checkedIn ?? 0) || 0;
    const checkedOut = Number(rawSummary.checkedOut ?? 0) || 0;
    const computedPresent =
      rawSummary.present !== undefined
        ? Number(rawSummary.present) || 0
        : rawSummary.presentToday !== undefined
          ? Number(rawSummary.presentToday) || 0
          : checkedIn + checkedOut;
    return {
      ...data,
      todayPunches,
      records: todayPunches,
      employees: todayPunches,
      summary: {
        ...rawSummary,
        checkedIn,
        checkedOut,
        present: computedPresent,
        presentToday: computedPresent,
        late: Number(rawSummary.late ?? rawSummary.lateToday ?? 0) || 0,
        lateToday: Number(rawSummary.lateToday ?? rawSummary.late ?? 0) || 0,
        onLeave: Number(rawSummary.onLeave ?? 0) || 0,
        wfh: Number(rawSummary.wfh ?? 0) || 0,
        totalActive: Number(rawSummary.totalActive ?? 0) || 0,
        notYetIn: Number(rawSummary.notYetIn ?? 0) || 0,
      } as Record<string, unknown>,
    };
  },

  async getHrAttendanceLive() {
    return this.getHrLiveAttendance();
  },

  async getHrAttendanceRecords() {
    const res = await apiRequest<unknown>('/api/v1/hr/attendance/records?limit=200&sortBy=date&sortType=desc');
    return asArray<Record<string, unknown>>(res, ['records', 'items']);
  },

  async getHrRegularizations() {
    const res = await apiRequest<unknown>('/api/v1/hr/attendance/regularizations');
    return asArray<Record<string, unknown>>(res, ['regularizations', 'items']);
  },

  async actionHrRegularization(id: string, action: 'approve' | 'reject', remarks?: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/hr/attendance/regularizations/${encodeURIComponent(id)}/action`,
      {
        method: 'POST',
        body: {
          action,
          status: action === 'approve' ? 'approved' : 'rejected',
          ...(remarks ? { comments: remarks, remarks } : {}),
        },
      }
    );
  },

  async getHrOvertimeRequests() {
    const res = await apiRequest<unknown>('/api/v1/hr/attendance/overtime');
    return asArray<Record<string, unknown>>(res, ['overtime', 'requests', 'items']);
  },

  async actionHrOvertime(id: string, action: 'approve' | 'reject') {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/hr/attendance/overtime/${encodeURIComponent(id)}/action`,
      { method: 'POST', body: { action, status: action === 'approve' ? 'approved' : 'rejected' } }
    );
  },

  async getHrShifts() {
    const res = await apiRequest<unknown>('/api/v1/hr/attendance/shifts');
    return asArray<Record<string, unknown>>(res, ['shifts', 'items']);
  },

  // HR Leave
  async getHrLeaveApplications(status?: string) {
    const qs = buildQueryString(status ? { status } : undefined);
    const res = await apiRequest<unknown>(`/api/v1/hr/leave/applications${qs}`);
    return asArray<Record<string, unknown>>(res, ['applications', 'leaves', 'items']);
  },

  async actionHrLeaveApplication(id: string, action: 'approve' | 'reject', remarks?: string) {
    const encoded = encodeURIComponent(id);
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/leave/applications/${encoded}/action`, {
      method: 'POST',
      body: {
        action,
        ...(remarks ? { comments: remarks } : {}),
      },
    });
  },

  async reverseHrLeaveApplication(id: string, reason?: string) {
    const encoded = encodeURIComponent(id);
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/leave/applications/${encoded}/reverse`, {
      method: 'POST',
      body: {
        reason: reason?.trim() || 'Reversed by HR via mobile',
        comments: reason?.trim() || 'Reversed by HR via mobile',
      },
    });
  },

  async cancelHrLeaveApplication(id: string, reason?: string) {
    const encoded = encodeURIComponent(id);
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/leave/applications/${encoded}/cancel`, {
      method: 'POST',
      body: {
        reason: reason?.trim() || 'Cancelled by HR via mobile',
      },
    });
  },

  async getHrLeaveBalances() {
    const res = await apiRequest<unknown>('/api/v1/hr/leave/balances');
    return asArray<Record<string, unknown>>(res, ['balances', 'items']);
  },

  async getHrLeaveTypes() {
    const res = await apiRequest<unknown>('/api/v1/hr/leave/types');
    return asArray<Record<string, unknown>>(res, ['types', 'leaveTypes', 'items']);
  },

  // HR Profile Change Requests
  async getHrProfileChangeRequests() {
    const res = await apiRequest<unknown>('/api/v1/hr/profile-changes');
    return asArray<Record<string, unknown>>(res, ['requests', 'changeRequests', 'items']);
  },

  async actionHrProfileChangeRequest(
    id: string,
    action: 'approve' | 'reject' | 'request_correction',
    reviewComments?: string
  ) {
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/profile-changes/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: { action, reviewComments },
    });
  },

  // HR Payroll, Reimbursements, Loans & EWA
  async getHrPayrollRuns() {
    const res = await apiRequest<unknown>('/api/v1/hr/payroll/runs');
    return asArray<Record<string, unknown>>(res, ['runs', 'items']);
  },

  async getHrPayrollComponents() {
    const res = await apiRequest<unknown>('/api/v1/hr/payroll/components');
    return asArray<Record<string, unknown>>(res, ['components', 'items']);
  },

  async getHrPayslips(params?: { employeeId?: string; month?: number; year?: number }) {
    const qs = buildQueryString(
      params
        ? {
            employeeId: params.employeeId,
            month: params.month !== undefined ? String(params.month) : undefined,
            year: params.year !== undefined ? String(params.year) : undefined,
          }
        : undefined
    );
    const res = await apiRequest<unknown>(`/api/v1/hr/payroll/payslips${qs}`);
    return asArray<Record<string, unknown>>(res, ['payslips', 'items']);
  },

  async getCompanyProfile() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/company-profile');
    return unwrapData<Record<string, unknown>>(res, res);
  },

  async updateCompanyProfile(body: Record<string, unknown>) {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/company-profile', {
      method: 'PUT',
      body,
    });
    return unwrapData<Record<string, unknown>>(res, res);
  },

  async getHrReimbursements() {
    const res = await apiRequest<unknown>('/api/v1/hr/payroll/reimbursements');
    return asArray<Record<string, unknown>>(res, ['reimbursements', 'items']);
  },

  async actionHrReimbursement(id: string, status: 'approved' | 'rejected', remarks?: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/payroll/reimbursements/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status, remarks },
    });
  },

  async getHrLoans() {
    const res = await apiRequest<unknown>('/api/v1/hr/payroll/loans');
    return asArray<Record<string, unknown>>(res, ['loans', 'items']);
  },

  async actionHrLoan(id: string, status: 'approved' | 'rejected') {
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/payroll/loans/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status },
    });
  },

  async getHrEwaOverview() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/ewa/overview');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async actionHrEwaRequest(id: string, action: 'approve' | 'reject') {
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/ewa/requests/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: { action, status: action === 'approve' ? 'approved' : 'rejected' },
    });
  },

  // HR Recruitment ATS
  async getHrJobPostings() {
    const res = await apiRequest<unknown>('/api/v1/hr/recruitment/job-postings');
    return asArray<Record<string, unknown>>(res, ['jobPostings', 'jobs', 'items']);
  },

  async getHrCandidates() {
    const res = await apiRequest<unknown>('/api/v1/hr/recruitment/candidates');
    return asArray<Record<string, unknown>>(res, ['candidates', 'items']);
  },

  async getHrInterviews() {
    const res = await apiRequest<unknown>('/api/v1/hr/recruitment/interviews');
    return asArray<Record<string, unknown>>(res, ['interviews', 'items']);
  },

  async getHrOffers() {
    const res = await apiRequest<unknown>('/api/v1/hr/recruitment/offers');
    return asArray<Record<string, unknown>>(res, ['offers', 'items']);
  },

  async getHrPipelineStats() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/recruitment/pipeline/stats');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  // HR Performance & Training
  async getHrPerformanceOverview() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/performance/overview');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getHrPerformanceCycles() {
    const res = await apiRequest<unknown>('/api/v1/hr/performance/cycles');
    return asArray<Record<string, unknown>>(res, ['cycles', 'items']);
  },

  async getHrPerformanceReviews() {
    const res = await apiRequest<unknown>('/api/v1/hr/performance/reviews');
    return asArray<Record<string, unknown>>(res, ['reviews', 'items']);
  },

  async getHrTrainingOverview() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/training/overview');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getHrTrainingPrograms() {
    const res = await apiRequest<unknown>('/api/v1/hr/training/programs');
    return asArray<Record<string, unknown>>(res, ['programs', 'items']);
  },

  async getHrTrainingSessions() {
    const res = await apiRequest<unknown>('/api/v1/hr/training/sessions');
    return asArray<Record<string, unknown>>(res, ['sessions', 'items']);
  },

  // HR Lifecycle (Resignations, Probation, Trips, Complaints, Promotions, Transfers)
  async getHrLifecycleOverview() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/lifecycle/overview');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getHrResignations() {
    const res = await apiRequest<unknown>('/api/v1/hr/lifecycle/resignations');
    return asArray<Record<string, unknown>>(res, ['resignations', 'items']);
  },

  async actionHrResignation(id: string, status: 'approved' | 'rejected') {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/hr/lifecycle/resignations/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: { status } }
    );
  },

  async getHrProbations() {
    const res = await apiRequest<unknown>('/api/v1/hr/lifecycle/probation');
    return asArray<Record<string, unknown>>(res, ['probations', 'records', 'items']);
  },

  async confirmHrProbation(id: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/hr/lifecycle/probation/${encodeURIComponent(id)}/confirm`,
      { method: 'POST', body: {} }
    );
  },

  async getHrTrips() {
    const res = await apiRequest<unknown>('/api/v1/hr/lifecycle/trips');
    return asArray<Record<string, unknown>>(res, ['trips', 'items']);
  },

  async approveHrTrip(id: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/hr/lifecycle/trips/${encodeURIComponent(id)}/approve`,
      { method: 'PUT', body: {} }
    );
  },

  async getHrComplaints() {
    const res = await apiRequest<unknown>('/api/v1/hr/lifecycle/complaints');
    return asArray<Record<string, unknown>>(res, ['complaints', 'items']);
  },

  // HR Assets, Documents, Organization, Announcements, POSH & Analytics
  async getHrAssetsOverview() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/assets/overview');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getHrAssets() {
    const res = await apiRequest<unknown>('/api/v1/hr/assets');
    return asArray<Record<string, unknown>>(res, ['assets', 'items']);
  },

  async getHrAssetRequests() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/assets/requests-maintenance');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async reviewHrAssetRequest(id: string, status: 'approved' | 'rejected') {
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/assets/requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status },
    });
  },

  async getHrDocuments() {
    const res = await apiRequest<unknown>('/api/v1/hr/documents');
    return asArray<Record<string, unknown>>(res, ['documents', 'items']);
  },

  async updateHrDocumentStatus(id: string, status: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/hr/documents/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: { status } }
    );
  },

  async getHrDocumentRequests(status?: string) {
    const qs = buildQueryString(status ? { status } : undefined);
    const res = await apiRequest<unknown>(`/api/v1/hr/documents/requests${qs}`);
    return asArray<Record<string, unknown>>(res, ['requests', 'data', 'items']);
  },

  async resolveHrDocumentRequest(
    id: string,
    status: 'ISSUED' | 'REJECTED',
    rejectionNotes?: string
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/hr/documents/requests/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: {
          status,
          ...(rejectionNotes ? { rejectionNotes } : {}),
        },
      }
    );
  },

  async getHrContracts() {
    const res = await apiRequest<unknown>('/api/v1/hr/documents/contracts');
    return asArray<Record<string, unknown>>(res, ['contracts', 'items']);
  },

  async getHrLetters() {
    const res = await apiRequest<unknown>('/api/v1/hr/documents/letters');
    return asArray<Record<string, unknown>>(res, ['letters', 'items']);
  },

  async getHrAnnouncements() {
    const res = await apiRequest<unknown>('/api/announcements');
    return asArray<Record<string, unknown>>(res, ['announcements', 'items']);
  },

  async createHrAnnouncement(payload: { title: string; content: string; priority?: string }) {
    return apiRequest<Record<string, unknown>>('/api/announcements', {
      method: 'POST',
      body: {
        title: payload.title,
        content: payload.content,
        priority: payload.priority || 'normal',
        status: 'published',
      },
    });
  },

  async getHrOrgStructure() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/organization/structure');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getHrPoshOverview() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/posh-compliance/overview');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getHrAnalyticsOverview() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/people-analytics-ai/overview');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getHrMasterHrmsWidgets() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/dashboard/masterhrms-widgets');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async decideMasterHrmsLeave(leaveId: string, action: 'approve' | 'reject') {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/hr/dashboard/masterhrms-widgets/leave/${encodeURIComponent(leaveId)}/decision`,
      { method: 'POST', body: { action } }
    );
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async approveMasterHrmsPayroll(runId: string, reopen = false) {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/hr/dashboard/masterhrms-widgets/payroll/${encodeURIComponent(runId)}/approve`,
      { method: 'POST', body: { reopen } }
    );
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async sendMasterHrmsOnboardingNudge(payload: {
    taskId: string;
    taskName: string;
    owner: string;
    ownerUserId?: string | null;
    hireName: string;
  }) {
    const res = await apiRequest<Record<string, unknown>>(
      '/api/v1/hr/dashboard/masterhrms-widgets/nudge',
      { method: 'POST', body: payload }
    );
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getMeMasterHrmsWidgets() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/dashboard/masterhrms-widgets');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getSalesCrmMasterHrmsWidgets() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/dashboard/masterhrms-widgets/sales-crm');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getFinanceMasterHrmsWidgets() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/dashboard/masterhrms-widgets/finance');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async payMasterHrmsBill(billId: string, kind: 'expense' | 'invoice' | 'payroll') {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/dashboard/masterhrms-widgets/finance/bills/${encodeURIComponent(billId)}/pay`,
      { method: 'POST', body: { kind } }
    );
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async contributeMasterHrmsGoal(goalId: string, amount: number) {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/dashboard/masterhrms-widgets/finance/goal/${encodeURIComponent(goalId)}/contribute`,
      { method: 'POST', body: { amount } }
    );
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getMyDigitalId(): Promise<{
    card: {
      tenantName: string;
      tenantPrimaryColor?: string | null;
      tenantLogoUrl?: string | null;
      employeeId: string;
      employeeCode: string;
      fullName: string;
      designation: string;
      department: string;
      email: string;
      phone?: string | null;
      branchName?: string | null;
      managerName?: string | null;
      joiningDate?: string | null;
      status: string;
      avatarUrl?: string | null;
    };
    verificationToken: string;
    verificationUrl: string;
    qrDataUrl: string;
    appleWallet: {
      configured: boolean;
      passTypeIdentifier: string;
      teamIdentifier: string | null;
      downloadPath: string;
      missingEnvVars: string[];
    };
    googleWallet: {
      configured: boolean;
      issuerId: string | null;
      saveUrl: string | null;
      missingEnvVars: string[];
    };
    fallbackExports: {
      walletCardPdfPath: string;
      vcardPath: string;
    };
  }> {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/digital-id');
    return unwrapData(res, {} as never);
  },

  // ── MasterHRMS Attendance Verification Masters (Geofence / IP / Dynamic QR / Sites) ──
  async validateGeofence(payload: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number | null;
    isMockLocation?: boolean;
  }) {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/attendance-verification/geofences/validate', {
      method: 'POST',
      body: payload,
    });
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async validateOfficeIp() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/attendance-verification/ip-groups/validate', {
      method: 'POST',
      body: {},
    });
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async verifyQrAttendanceToken(token: string) {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/attendance-verification/qr-groups/verify', {
      method: 'POST',
      body: { token },
    });
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getWorkSites() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/attendance-verification/sites');
    return asArray<Record<string, unknown>>(res, ['sites', 'data']);
  },

  // ── MasterHRMS Field Operations Suite (Tasks, Routes, Collections, Targets, SOS, Devices) ──
  async getFieldTasks() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/field-ops/tasks');
    return asArray<Record<string, unknown>>(res, ['tasks', 'data']);
  },

  async updateFieldTaskStatus(id: string, status: 'new' | 'in_progress' | 'completed' | 'cancelled', remarks?: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/field-ops/tasks/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status, remarks },
    });
  },

  async getJourneyPlans() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/field-ops/journey-plans');
    return asArray<Record<string, unknown>>(res, ['journeyPlans', 'data']);
  },

  async getFieldCollections() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/field-ops/collections');
    return asArray<Record<string, unknown>>(res, ['collections', 'data']);
  },

  async recordFieldCollection(payload: {
    clientName: string;
    amount: number;
    paymentMode: 'cash' | 'cheque' | 'upi' | 'bank_transfer';
    referenceNo?: string;
    remarks?: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/field-ops/collections', {
      method: 'POST',
      body: payload,
    });
  },

  async getSalesTargets() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/field-ops/sales-targets');
    return asArray<Record<string, unknown>>(res, ['salesTargets', 'data']);
  },

  async triggerSosAlert(payload: {
    latitude?: number | null;
    longitude?: number | null;
    address?: string | null;
    message?: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/field-ops/sos', {
      method: 'POST',
      body: payload,
    });
  },

  async syncOfflineTelemetryBatch(events: Array<{
    latitude: number;
    longitude: number;
    batteryLevel?: number;
    activityState?: string;
    clientEventId?: string;
    capturedAt?: string;
  }>) {
    return apiRequest<Record<string, unknown>>('/api/v1/field-ops/telemetry/batch', {
      method: 'POST',
      body: { events },
    });
  },

  async registerEmployeeDevice(payload: {
    deviceUid: string;
    deviceName?: string;
    platform?: string;
    osVersion?: string;
    appVersion?: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/field-ops/devices/register', {
      method: 'POST',
      body: payload,
    });
  },

  // ── MasterHRMS Disciplinary Appeals ──
  async getDisciplinaryAppeals() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/masterhrms-suite/disciplinary/appeals');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async submitDisciplinaryAppeal(payload: {
    warningId: string;
    reason: string;
    supportingEvidenceUrl?: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/masterhrms-suite/disciplinary/appeals', {
      method: 'POST',
      body: payload,
    });
  },

  // ── Web ESS Parity APIs (Meetings, Notes, Daily Reports, Personal Files, Feedback) ──
  async getMyMeetings() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/meetings');
    return asArray<Record<string, unknown>>(res, ['meetings', 'data', 'items']);
  },

  async rsvpMyMeeting(
    meetingId: string,
    rsvpStatus: 'accepted' | 'declined' | 'tentative',
    notes?: string
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/meetings/${encodeURIComponent(meetingId)}/rsvp`,
      {
        method: 'POST',
        body: { rsvpStatus, ...(notes?.trim() ? { notes: notes.trim() } : {}) },
      }
    );
  },

  async getMyMeetingActionItems() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/meetings/action-items');
    return asArray<Record<string, unknown>>(res, ['items', 'data']);
  },

  async updateMyMeetingActionItem(
    actionItemId: string,
    status: 'open' | 'not_started' | 'in_progress' | 'completed'
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/me/meetings/action-items/${encodeURIComponent(actionItemId)}`,
      {
        method: 'PATCH',
        body: { status },
      }
    );
  },

  async getMyNotes() {
    const res = await apiRequest<Record<string, unknown>>('/api/notes?isTrash=all');
    return asArray<Record<string, unknown>>(res, ['data', 'notes', 'items']);
  },

  async createMyNote(payload: { title: string; content: string; tag?: string; priority?: string }) {
    return apiRequest<Record<string, unknown>>('/api/notes', {
      method: 'POST',
      body: payload,
    });
  },

  async deleteMyNote(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async updateMyNote(
    id: string,
    payload: {
      title?: string;
      content?: string;
      tag?: string;
      priority?: string;
      isPinned?: boolean;
      isStarred?: boolean;
      isTrash?: boolean;
    }
  ) {
    return apiRequest<Record<string, unknown>>(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
  },

  async getMyDailyReports() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/attendance/daily-reports');
    return asArray<Record<string, unknown>>(res, ['data', 'reports', 'items']);
  },

  async submitMyDailyReport(payload: {
    date: string;
    hours: number;
    tasksCompleted: number;
    summary: string;
    blockers?: string;
    planForTomorrow?: string;
    status: 'draft' | 'submitted';
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/attendance/daily-reports', {
      method: 'POST',
      body: payload,
    });
  },

  async getMyPersonalFiles(params?: {
    view?: 'my' | 'shared-with-me' | 'trash';
    parentId?: string | null;
    search?: string;
    starred?: boolean;
  }) {
    const qs = buildQueryString({
      view: params?.view || 'my',
      parentId: params?.parentId || undefined,
      search: params?.search?.trim() || undefined,
      starred: params?.starred ? 'true' : undefined,
      limit: '60',
    });
    const res = await apiRequest<Record<string, unknown>>(`/api/v1/files/nodes${qs}`);
    return asArray<Record<string, unknown>>(res, ['files', 'nodes', 'data', 'items']);
  },

  async getFilesUsageMe() {
    return apiRequest<Record<string, unknown>>('/api/v1/files/usage/me');
  },

  async createFileFolder(name: string, parentId?: string | null) {
    return apiRequest<Record<string, unknown>>('/api/v1/files/folders', {
      method: 'POST',
      body: { name: name.trim(), parentId: parentId || null },
    });
  },

  async renameFileNode(id: string, newName: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/files/nodes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { newName: newName.trim() },
    });
  },

  async trashFileNode(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/files/nodes/${encodeURIComponent(id)}/trash`, {
      method: 'POST',
      body: {},
    });
  },

  async restoreFileNode(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/files/nodes/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      body: {},
    });
  },

  async purgeFileNode(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/files/nodes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async createFilePublicLink(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/files/${encodeURIComponent(id)}/public-link`, {
      method: 'POST',
      body: { allowDownload: true },
    });
  },

  async uploadPersonalFile(
    file: { uri: string; name: string; mimeType?: string; sizeBytes?: number; size?: number },
    parentId?: string | null
  ) {
    let resolvedBlob: Blob | null = null;
    let sizeBytes =
      typeof file.sizeBytes === 'number' && file.sizeBytes > 0
        ? file.sizeBytes
        : typeof file.size === 'number' && file.size > 0
          ? file.size
          : 0;
    if (!sizeBytes && file.uri) {
      try {
        const binRes = await fetch(file.uri);
        resolvedBlob = await binRes.blob();
        if (resolvedBlob.size > 0) {
          sizeBytes = resolvedBlob.size;
        }
      } catch {
        // Fallback only when local URI cannot be pre-measured
      }
    }
    if (!sizeBytes) {
      sizeBytes = 1024;
    }

    const session = await apiRequest<{
      sessionId?: string;
      fileId?: string;
      uploadId?: string;
      id?: string;
      uploadUrl?: string;
      headers?: Record<string, string>;
    }>('/api/v1/files/uploads', {
      method: 'POST',
      body: {
        fileName: file.name,
        mimeType: file.mimeType || 'application/octet-stream',
        sizeBytes,
        folderId: parentId || null,
      },
    });
    const uploadId = String(session.sessionId || session.fileId || session.uploadId || session.id || '').trim();
    if (!uploadId) {
      throw new Error('Server did not issue a file upload session.');
    }
    const rawUploadUrl = String(session.uploadUrl || '').trim();
    const targetUrl = rawUploadUrl
      ? /^https?:\/\//i.test(rawUploadUrl)
        ? rawUploadUrl
        : `${getApiBaseUrl().replace(/\/+$/, '')}${rawUploadUrl.startsWith('/') ? rawUploadUrl : `/${rawUploadUrl}`}`
      : '';
    if (targetUrl) {
      const blob = resolvedBlob || (await (await fetch(file.uri)).blob());
      const putResp = await fetch(targetUrl, {
        method: 'PUT',
        headers: {
          ...(session.headers || {}),
          'Content-Type': file.mimeType || 'application/octet-stream',
        },
        body: blob,
      });
      if (!putResp.ok) {
        throw new Error(`Binary upload failed (${putResp.status})`);
      }
    }
    return apiRequest<Record<string, unknown>>(`/api/v1/files/uploads/${encodeURIComponent(uploadId)}/complete`, {
      method: 'POST',
      body: {},
    });
  },

  /**
   * P4-HR09-006: Uploads a local proof/document attachment via `/api/v1/files/uploads`
   * and returns a short `/api/v1/files/...` URL (never a raw base64 `data:...` URI).
   */
  async uploadProofAttachment(file: {
    uri?: string;
    dataUrl?: string;
    name?: string;
    mimeType?: string;
    size?: number;
    sizeBytes?: number;
  }): Promise<{ fileUrl: string; fileId?: string; fileName: string }> {
    const sourceUri = String(file.uri || file.dataUrl || '').trim();
    if (!sourceUri) {
      throw new Error('Selected attachment is missing a readable file source.');
    }
    const cleanName = String(file.name || `attachment-${Date.now()}`).trim();
    const uploaded = await this.uploadPersonalFile({
      uri: sourceUri,
      name: cleanName,
      mimeType: file.mimeType || 'application/octet-stream',
      sizeBytes: file.sizeBytes ?? file.size,
    });
    const rec = (uploaded?.data as Record<string, unknown>) || uploaded;
    const fileId = String(rec?.id || rec?.fileId || '').trim();
    const explicitUrl = String(rec?.url || rec?.downloadUrl || rec?.streamUrl || '').trim();
    const resolvedUrl =
      explicitUrl && !explicitUrl.startsWith('data:') && explicitUrl.length <= 490
        ? explicitUrl
        : fileId
          ? `/api/v1/files/${encodeURIComponent(fileId)}/download`
          : '';
    if (!resolvedUrl || resolvedUrl.startsWith('data:')) {
      throw new Error('File upload did not return a valid document URL. Please retry.');
    }
    return {
      fileUrl: resolvedUrl,
      fileId: fileId || undefined,
      fileName: cleanName,
    };
  },

  async getHrLeaveEncashmentCompOffs() {
    const res = await apiRequest<unknown>('/api/v1/hr/leave/encashment-compoff');
    return asArray<Record<string, unknown>>(res, ['data', 'requests', 'items']);
  },

  async actionHrLeaveEncashmentCompOff(
    id: string,
    action: 'approve' | 'reject',
    comments?: string
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/hr/leave/encashment-compoff/${encodeURIComponent(id)}/action`,
      { method: 'POST', body: { action, comments } }
    );
  },

  async getMyBugReports() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/common/bug-reports');
    return asArray<Record<string, unknown>>(res, ['reports', 'data', 'items']);
  },

  async toggleStarFile(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/files/${encodeURIComponent(id)}/star`, {
      method: 'POST',
      body: {},
    });
  },

  async getSuggestionBoxCategories() {
    const res = await apiRequest<Record<string, unknown>>('/api/suggestion-box/categories');
    return asArray<Record<string, unknown>>(res, ['categories', 'data', 'items']);
  },

  async getMyFeedback() {
    const res = await apiRequest<Record<string, unknown>>('/api/suggestion-box/suggestions');
    return asArray<Record<string, unknown>>(res, ['suggestions', 'data', 'items']);
  },

  async submitMyFeedback(payload: {
    title: string;
    description: string;
    categoryId: string;
    isAnonymous?: boolean;
  }) {
    return apiRequest<Record<string, unknown>>('/api/suggestion-box/suggestions', {
      method: 'POST',
      body: {
        title: payload.title,
        description: payload.description,
        categoryId: payload.categoryId,
        isAnonymous: Boolean(payload.isAnonymous),
      },
    });
  },

  async voteFeedback(id: string) {
    return apiRequest<Record<string, unknown>>(`/api/suggestion-box/suggestions/${encodeURIComponent(id)}/vote`, {
      method: 'POST',
      body: {},
    });
  },

  // ── Phase 23 Stage 9: Common App Mail ──────────────────────────────────────
  // ── Hybrid Mail & User Email Accounts ───────────────────────────────────────
  async getMailSenders(module = 'general') {
    const res = await apiRequest<HybridMailSendersResponse>(
      `/api/mail/senders?module=${encodeURIComponent(module)}`
    );
    return res;
  },

  async sendHybridMail(payload: {
    requestedSenderId?: string;
    sourceModule?: string;
    sourceResourceId?: string;
    to: string | string[];
    cc?: string | string[];
    bcc?: string | string[];
    subject: string;
    text?: string;
    html?: string;
    attachments?: HybridMailAttachmentPayload[];
    idempotencyKey?: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/mail/send', {
      method: 'POST',
      body: payload,
    });
  },

  async sendModuleEndpointEmail(endpoint: string, payload: Record<string, unknown>) {
    const path = endpoint.startsWith('/api')
      ? endpoint
      : endpoint.startsWith('/')
        ? `/api${endpoint}`
        : `/api/${endpoint}`;
    return apiRequest<Record<string, unknown>>(path, {
      method: 'POST',
      body: payload,
    });
  },

  async getMailPreferences() {
    return apiRequest<Record<string, unknown>>('/api/mail/preferences');
  },

  async updateMailPreferences(payload: {
    defaultSenderId?: string | null;
    moduleSenders?: Record<string, string>;
  }) {
    return apiRequest<Record<string, unknown>>('/api/mail/preferences', {
      method: 'PUT',
      body: payload,
    });
  },

  async getTenantMailSettings() {
    return apiRequest<Record<string, unknown>>('/api/mail/tenant-settings');
  },

  async getMailDeliveries(params?: { status?: string; module?: string; limit?: number }) {
    const qs = buildQueryString(
      params
        ? {
            status: params.status,
            module: params.module,
            limit: params.limit !== undefined ? String(params.limit) : undefined,
          }
        : undefined
    );
    return apiRequest<Record<string, unknown>>(`/api/mail/deliveries${qs}`);
  },

  async retryMailDelivery(id: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/mail/deliveries/${encodeURIComponent(id)}/retry`,
      { method: 'POST', body: {} }
    );
  },

  async getEmailAccounts() {
    const res = await apiRequest<Record<string, unknown>>('/api/user/email-accounts');
    return asArray<Record<string, unknown>>(res, ['accounts', 'data', 'items']);
  },

  async getEmailOAuthProviders() {
    const res = await apiRequest<{ success?: boolean; providers?: Record<string, Record<string, unknown>> }>(
      '/api/user/email-accounts/oauth/providers'
    );
    return res?.providers ?? {};
  },

  async authorizeEmailOAuth(
    provider: 'google' | 'zoho' | 'microsoft' | 'yahoo',
    payload?: { zohoRegion?: string; reconnectAccountId?: string; oauthFlow?: 'tab' | 'redirect' }
  ) {
    return apiRequest<{ success?: boolean; authorizeUrl?: string; url?: string }>(
      `/api/user/email-accounts/oauth/${encodeURIComponent(provider)}/authorize`,
      { method: 'POST', body: payload || {} }
    );
  },

  async getEmailFolders(accountId: string, forceSync = false) {
    const qs = forceSync ? '?sync=1' : '';
    const res = await apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/folders${qs}`
    );
    return asArray<Record<string, unknown>>(res, ['folders', 'data', 'items']);
  },

  async syncEmailAccount(accountId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/sync`,
      { method: 'POST', body: {} }
    );
  },

  async getEmailMessages(
    accountId: string,
    folderOrOpts:
      | string
      | { folder?: string; page?: number; limit?: number; q?: string; filter?: string; fullResync?: boolean } = 'INBOX'
  ) {
    const opts =
      typeof folderOrOpts === 'string' ? { folder: folderOrOpts } : folderOrOpts || {};
    const qs = buildQueryString({
      folder: opts.folder || 'INBOX',
      page: opts.page !== undefined ? String(opts.page) : undefined,
      limit: opts.limit !== undefined ? String(opts.limit) : undefined,
      q: opts.q,
      filter: opts.filter,
      fullResync: opts.fullResync ? '1' : undefined,
    });
    const res = await apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/messages${qs}`
    );
    return asArray<Record<string, unknown>>(res, ['messages', 'data', 'items']);
  },

  async getEmailMessagesPage(
    accountId: string,
    opts: { folder?: string; page?: number; limit?: number; q?: string; filter?: string; fullResync?: boolean } = {}
  ) {
    const qs = buildQueryString({
      folder: opts.folder || 'INBOX',
      page: String(opts.page ?? 1),
      limit: String(opts.limit ?? 25),
      q: opts.q,
      filter: opts.filter,
      fullResync: opts.fullResync ? '1' : undefined,
    });
    const res = await apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/messages${qs}`
    );
    const messages = asArray<EmailMessageSummary>(res, ['messages', 'data', 'items']);
    return {
      messages,
      total: typeof res.total === 'number' ? res.total : messages.length,
      hasMore: Boolean(res.hasMore || res.hasOlderRemote),
      accountStatus: typeof res.accountStatus === 'string' ? res.accountStatus : undefined,
    };
  },

  async getEmailMessageDetail(accountId: string, uid: string, folder = 'INBOX') {
    const qs = buildQueryString({ folder });
    const res = await apiRequest<EmailMessageDetail>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/messages/${encodeURIComponent(uid)}${qs}`
    );
    return unwrapData<EmailMessageDetail>(res, res);
  },

  async mutateEmailMessages(
    accountId: string,
    payload: {
      action: 'mark_read' | 'mark_unread' | 'archive' | 'trash' | 'delete' | 'star' | 'unstar';
      folder?: string;
      uids: string[];
    }
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/messages/bulk`,
      {
        method: 'POST',
        body: {
          action: payload.action,
          folder: payload.folder || 'INBOX',
          uids: payload.uids,
        },
      }
    );
  },

  getEmailAttachmentDownloadPath(
    accountId: string,
    uid: string,
    attachmentId: string,
    folder = 'INBOX'
  ) {
    const qs = buildQueryString({ folder });
    return `/api/user/email-accounts/${encodeURIComponent(accountId)}/messages/${encodeURIComponent(uid)}/attachments/${encodeURIComponent(attachmentId)}${qs}`;
  },

  async bulkEmailMessages(
    accountId: string,
    payload: {
      action:
        | 'mark_read'
        | 'mark_unread'
        | 'star'
        | 'unstar'
        | 'trash'
        | 'delete'
        | 'restore'
        | 'archive'
        | 'report_spam'
        | 'not_spam'
        | 'move';
      uids: string[];
      folder?: string;
      targetFolder?: string;
    }
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/messages/bulk`,
      { method: 'POST', body: payload }
    );
  },

  async sendEmailMessage(
    accountId: string,
    payload: {
      to: string;
      subject: string;
      body?: string;
      html?: string;
      cc?: string;
      bcc?: string;
      inReplyTo?: string;
      attachments?: MailFormAttachmentInput[];
    }
  ) {
    if (payload.attachments && payload.attachments.length > 0) {
      const form = new FormData();
      form.append('to', payload.to);
      if (payload.cc) form.append('cc', payload.cc);
      if (payload.bcc) form.append('bcc', payload.bcc);
      if (payload.inReplyTo) form.append('inReplyTo', payload.inReplyTo);
      form.append('subject', payload.subject);
      form.append('body', payload.html || payload.body || '');
      for (const att of payload.attachments) {
        if (att.uri) {
          form.append('attachments', {
            uri: att.uri,
            name: att.filename,
            type: att.mimeType || 'application/octet-stream',
          } as unknown as Blob);
        }
      }
      return apiRequest<Record<string, unknown>>(
        `/api/user/email-accounts/${encodeURIComponent(accountId)}/send`,
        { method: 'POST', body: form, timeoutMs: 45_000 }
      );
    }
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/send`,
      { method: 'POST', body: payload }
    );
  },

  async createEmailAccount(payload: {
    providerKey?: string;
    email: string;
    displayName?: string;
    fromName?: string;
    username?: string;
    incomingProtocol?: 'IMAP' | 'POP3';
    incomingHost?: string;
    incomingPort?: number;
    incomingSecurity?: 'SSL/TLS' | 'STARTTLS' | 'None' | string;
    incomingPassword?: string;
    smtpHost?: string;
    smtpPort?: number;
    smtpSecurity?: 'SSL/TLS' | 'STARTTLS' | 'None' | string;
    smtpUser?: string;
    smtpPassword?: string;
    isDefault?: boolean;
  }) {
    return apiRequest<Record<string, unknown>>('/api/user/email-accounts', {
      method: 'POST',
      body: payload,
    });
  },

  async setDefaultEmailAccount(accountId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/set-default`,
      { method: 'POST', body: {} }
    );
  },

  async testIncomingEmailAccount(accountId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/test-incoming`,
      { method: 'POST', body: {} }
    );
  },

  async testOutgoingEmailAccount(accountId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/test-outgoing`,
      { method: 'POST', body: {} }
    );
  },

  async disconnectEmailAccount(accountId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/disconnect`,
      { method: 'POST', body: {} }
    );
  },

  async deleteEmailAccount(accountId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}`,
      { method: 'DELETE' }
    );
  },

  async autocompleteEmailRecipients(q: string) {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/autocomplete-recipients?q=${encodeURIComponent(q)}`
    );
    return asArray<{ email: string; name?: string; source?: string }>(res, [
      'recipients',
      'suggestions',
      'contacts',
      'items',
    ]);
  },

  async getEmailSignatures(accountId: string) {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/signatures`
    );
    return asArray<Record<string, unknown>>(res, ['signatures', 'items']);
  },

  async createEmailSignature(
    accountId: string,
    payload: { name: string; htmlBody: string; isDefaultNew?: boolean; isDefaultReply?: boolean }
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/signatures`,
      { method: 'POST', body: payload }
    );
  },

  async deleteEmailSignature(accountId: string, sigId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/signatures/${encodeURIComponent(sigId)}`,
      { method: 'DELETE' }
    );
  },

  async getEmailAccountPreferences(accountId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/preferences`
    );
  },

  async updateEmailAccountPreferences(accountId: string, payload: Record<string, unknown>) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/preferences`,
      { method: 'PATCH', body: payload }
    );
  },

  async linkEmailEntity(
    accountId: string,
    uid: string,
    payload: { entityType: string; entityId: string; entityLabel: string; subject?: string }
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/user/email-accounts/${encodeURIComponent(accountId)}/messages/${encodeURIComponent(uid)}/links`,
      { method: 'POST', body: payload }
    );
  },

  // ── Manager Hub & Employee Web-Parity Endpoints ────────────────────────────
  async getMyTeamMembers() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/team');
    return asArray<Record<string, unknown>>(res, ['data', 'members', 'employees', 'items']);
  },

  async getMyTeamDashboard() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/team/dashboard');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async getMyTeamAttendance(params?: { startDate?: string; endDate?: string }) {
    const qs = new URLSearchParams();
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest<Record<string, unknown>>(`/api/v1/me/team/attendance${suffix}`);
    return asArray<Record<string, unknown>>(res, ['data', 'records', 'items']);
  },

  async getMyTeamShifts(params?: { startDate?: string; endDate?: string }) {
    const qs = new URLSearchParams();
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest<Record<string, unknown>>(`/api/v1/me/team/shifts${suffix}`);
    return unwrapData<{ rosters: Record<string, unknown>[]; swaps: Record<string, unknown>[] }>(res, {
      rosters: [],
      swaps: [],
    });
  },

  async bulkActionTeamApprovals(payload: {
    action: 'approve' | 'reject';
    reason?: string;
    items: Array<{ id: string; type: 'leave' | 'regularization' | 'profile_change' }>;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/team/approvals/bulk-action', {
      method: 'POST',
      body: payload,
    });
  },

  async actionTeamShiftSwap(id: string, action: 'approve' | 'reject', notes?: string) {
    return apiRequest<Record<string, unknown>>(`/api/shifts/swaps/${encodeURIComponent(id)}/manager-action`, {
      method: 'PUT',
      body: { action, managerNotes: notes },
    });
  },

  async actionTeamWfh(id: string, action: 'approve' | 'reject', remarks?: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/attendance/wfh-requests/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: { action, status: action === 'approve' ? 'approved' : 'rejected', reviewRemarks: remarks },
    });
  },

  async actionTeamOvertime(id: string, action: 'approve' | 'reject', remarks?: string) {
    return apiRequest<Record<string, unknown>>(`/api/v1/hr/attendance/overtime-requests/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: { action, status: action === 'approve' ? 'approved' : 'rejected', reviewRemarks: remarks },
    });
  },

  async actionTeamExpense(id: string, action: 'approve' | 'reject', approverNotes?: string) {
    return apiRequest<Record<string, unknown>>(`/api/expenses/claims/${encodeURIComponent(id)}/status`, {
      method: 'PUT',
      body: { action: action === 'approve' ? 'manager_approve' : 'reject', approverNotes },
    });
  },

  async getPlatformApprovals() {
    return apiRequest<Record<string, unknown>>('/api/v1/me/approvals');
  },

  async actSharedApproval(id: string, action: 'approve' | 'reject', comment?: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/shared/approvals/${encodeURIComponent(id)}/${action}`,
      { method: 'POST', body: { comment, comments: comment, remarks: comment } }
    );
  },

  async getMyCareerSkillsProfile() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/me/career-skills/my-profile'),
      {}
    );
  },

  async postMyEngagementWall(content: string) {
    return apiRequest<Record<string, unknown>>('/api/me/engagement/wall', {
      method: 'POST',
      body: { content },
    });
  },

  async likeMyEngagementWall(id: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/me/engagement/wall/${encodeURIComponent(id)}/like`,
      { method: 'POST', body: {} }
    );
  },

  async voteMyEngagementPoll(pollId: string, optionId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/me/engagement/polls/${encodeURIComponent(pollId)}/vote`,
      { method: 'POST', body: { optionId } }
    );
  },

  async respondMyEngagementSurvey(
    surveyId: string,
    payload: { enpsScore: number; answers?: Record<string, unknown>; comment?: string }
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/me/engagement/surveys/${encodeURIComponent(surveyId)}/respond`,
      { method: 'POST', body: payload }
    );
  },

  async redeemMyEngagementReward(itemId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/me/engagement/rewards/${encodeURIComponent(itemId)}/redeem`,
      { method: 'POST', body: {} }
    );
  },

  async getMyWhatsappChat() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/me/whatsapp-bot/my-chat'),
      {}
    );
  },

  async sendMyWhatsappMessage(message: string) {
    return apiRequest<Record<string, unknown>>('/api/me/whatsapp-bot/send', {
      method: 'POST',
      body: { message },
    });
  },

  async getMyWfhRequests() {
    const res = await apiRequest<Record<string, unknown>>('/api/wfh');
    return asArray<Record<string, unknown>>(res, ['requests', 'data', 'items']);
  },

  async createMyWfhRequest(payload: {
    fromDate?: string;
    toDate?: string;
    startDate?: string;
    endDate?: string;
    reason: string;
  }) {
    const resolvedFrom = (payload.fromDate || payload.startDate || '').trim();
    const resolvedTo = (payload.toDate || payload.endDate || resolvedFrom).trim();
    return apiRequest<Record<string, unknown>>('/api/wfh', {
      method: 'POST',
      body: {
        fromDate: resolvedFrom,
        toDate: resolvedTo,
        reason: payload.reason,
      },
    });
  },

  async getMyShiftSwaps() {
    const res = await apiRequest<Record<string, unknown>>('/api/shifts/swaps');
    return asArray<Record<string, unknown>>(res, ['swaps', 'data', 'items']);
  },

  async createMyShiftSwap(payload: {
    targetEmployeeId?: string;
    shiftDate?: string;
    swapDate?: string;
    reason: string;
  }) {
    const resolvedShiftDate = (payload.shiftDate || payload.swapDate || '').trim();
    return apiRequest<Record<string, unknown>>('/api/shifts/swaps', {
      method: 'POST',
      body: {
        targetEmployeeId: payload.targetEmployeeId,
        shiftDate: resolvedShiftDate,
        reason: payload.reason,
      },
    });
  },

  async peerActShiftSwap(id: string, action: 'accept' | 'decline') {
    return apiRequest<Record<string, unknown>>(
      `/api/shifts/swaps/${encodeURIComponent(id)}/peer-action`,
      { method: 'PUT', body: { action } }
    );
  },

  async getMySalaryRevisions() {
    const res = await apiRequest<Record<string, unknown>>('/api/me/compensation/my-revisions');
    return asArray<Record<string, unknown>>(res, ['revisions', 'proposals', 'data', 'items']);
  },

  async esignSalaryRevision(proposalId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/me/compensation/revisions/${encodeURIComponent(proposalId)}/esign`,
      { method: 'POST', body: {} }
    );
  },

  // ── HR Enterprise & Add-on Modules (Stage 7 & 9) ───────────────────────────
  async getHrMeetingsList() {
    const res = await apiRequest<Record<string, unknown>>('/api/hr-meetings');
    return asArray<Record<string, unknown>>(res, ['meetings', 'data', 'items']);
  },

  async getHrMeetingOverview() {
    return apiRequest<Record<string, unknown>>('/api/hr-meetings/overview');
  },

  async cancelHrMeeting(id: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/hr-meetings/${encodeURIComponent(id)}/cancel`,
      { method: 'POST', body: {} }
    );
  },

  async createHrMeeting(payload: {
    title: string;
    organizerId: string;
    meetingDate?: string;
    scheduledAt?: string;
    startTime?: string;
    endTime?: string;
    mode?: 'in_person' | 'online' | 'hybrid';
    providerId?: string | null;
    location?: string;
    meetingUrl?: string;
    agenda?: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/hr-meetings', {
      method: 'POST',
      body: payload,
    });
  },

  async getHrEngagementOverview() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/hr/engagement/overview'),
      {}
    );
  },

  async createHrSurvey(payload: { title: string; description?: string; surveyType?: string }) {
    return apiRequest<Record<string, unknown>>('/api/hr/engagement/surveys', {
      method: 'POST',
      body: { ...payload, isAnonymous: true, minAnonymityCount: 3 },
    });
  },

  async toggleHrSurveyStatus(id: string, status: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/hr/engagement/surveys/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: { status } }
    );
  },

  async fulfillHrRedemption(id: string, status: 'fulfilled' | 'rejected') {
    return apiRequest<Record<string, unknown>>(
      `/api/hr/engagement/redemptions/${encodeURIComponent(id)}/fulfill`,
      { method: 'POST', body: { status } }
    );
  },

  async getHrPeopleAnalyticsOverview() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/hr/people-analytics-ai/overview'),
      {}
    );
  },

  async askHrPeopleAnalytics(question: string) {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/hr/people-analytics-ai/ask', {
        method: 'POST',
        body: { question },
      }),
      {}
    );
  },

  async getHrAiAgentsOverview() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/v1/figma-suite/agents/overview'),
      {}
    );
  },

  async toggleHrAiAgent(agentKey: string, enabled: boolean) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/figma-suite/agents/${encodeURIComponent(agentKey)}/config`,
      { method: 'PUT', body: { enabled } }
    );
  },

  async undoHrAiAgentAction(actionId: string, reason: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/figma-suite/agents/actions/${encodeURIComponent(actionId)}/undo`,
      { method: 'POST', body: { reason } }
    );
  },

  async getHrSuccessionOverview() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/hr/succession-skills/overview'),
      {}
    );
  },

  async getHrCompensationCycles() {
    const res = await apiRequest<Record<string, unknown>>('/api/hr/compensation/cycles');
    return asArray<Record<string, unknown>>(res, ['cycles', 'data', 'items']);
  },

  async getHrCompensationWorkbench(cycleId: string) {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>(
        `/api/hr/compensation/cycles/${encodeURIComponent(cycleId)}/workbench`
      ),
      {}
    );
  },

  async approveAllCompensationProposals(cycleId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/hr/compensation/cycles/${encodeURIComponent(cycleId)}/approve-all`,
      { method: 'POST', body: {} }
    );
  },

  async getHrBenefitsOverview() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/hr/benefits/overview'),
      {}
    );
  },

  async reviewHrBenefitClaim(id: string, status: 'approved' | 'rejected', approvedAmount?: number) {
    return apiRequest<Record<string, unknown>>(
      `/api/hr/benefits/claims/${encodeURIComponent(id)}/review`,
      { method: 'POST', body: { status, approvedAmount } }
    );
  },

  async getHrExitIntelligenceOverview() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/hr/exit-intelligence/overview'),
      {}
    );
  },

  async updateHrBoomerangStatus(id: string, boomerangStatus: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/hr/exit-intelligence/records/${encodeURIComponent(id)}/boomerang`,
      { method: 'PATCH', body: { boomerangStatus } }
    );
  },

  async getHrPreboardingCases() {
    const res = await apiRequest<Record<string, unknown>>('/api/hr/preboarding/cases');
    return asArray<Record<string, unknown>>(res, ['cases', 'data', 'items']);
  },

  async verifyHrPreboardingKyc(caseId: string, checkType: string, payload: Record<string, unknown>) {
    return apiRequest<Record<string, unknown>>(
      `/api/hr/preboarding/cases/${encodeURIComponent(caseId)}/verify-kyc`,
      { method: 'POST', body: { checkType, payload } }
    );
  },

  async orderHrPreboardingBgv(caseId: string, vendor: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/hr/preboarding/cases/${encodeURIComponent(caseId)}/order-bgv`,
      { method: 'POST', body: { vendor } }
    );
  },

  async convertHrPreboardingEmployee(caseId: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/hr/preboarding/cases/${encodeURIComponent(caseId)}/convert-to-employee`,
      { method: 'POST', body: {} }
    );
  },

  async getHrFieldMonitoringLive() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/v1/field-ops/monitoring/live'),
      {}
    );
  },

  async getHrFieldSosAlerts() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/field-ops/sos');
    return asArray<Record<string, unknown>>(res, ['alerts', 'sos', 'data', 'items']);
  },

  async resolveHrFieldSos(
    id: string,
    payload?: { status?: 'acknowledged' | 'resolved' | 'open'; resolutionNotes?: string }
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/field-ops/sos/${encodeURIComponent(id)}/resolve`,
      { method: 'PATCH', body: payload || { status: 'resolved' } }
    );
  },

  async getHrFieldDevices() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/field-ops/devices');
    return asArray<Record<string, unknown>>(res, ['devices', 'data', 'items']);
  },

  async getHrPlantOpsOverview() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/hr/plant-ops/overview'),
      {}
    );
  },

  async checkinHrVisitor(payload: { visitorName: string; companyName?: string; phone?: string; purpose?: string }) {
    return apiRequest<Record<string, unknown>>('/api/hr/plant-ops/visitors', {
      method: 'POST',
      body: payload,
    });
  },

  async checkoutHrVisitor(id: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/hr/plant-ops/visitors/${encodeURIComponent(id)}/checkout`,
      { method: 'POST', body: {} }
    );
  },

  async getHrClraOverview() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/hr/clra/overview'),
      {}
    );
  },

  async getHrPoshCalendarOverview() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/hr/posh-compliance/overview'),
      {}
    );
  },

  async markHrStatutoryFiled(id: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/hr/posh-compliance/calendar/${encodeURIComponent(id)}/mark-filed`,
      { method: 'POST', body: {} }
    );
  },

  async getHrWhatsappBotOverview() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/hr/whatsapp-bot/overview'),
      {}
    );
  },

  async simulateHrWhatsappBot(employeeId: string, message: string) {
    return apiRequest<Record<string, unknown>>('/api/hr/whatsapp-bot/simulate', {
      method: 'POST',
      body: { employeeId, message },
    });
  },

  async getHrEnterpriseIntegrationsOverview() {
    return unwrapData<Record<string, unknown>>(
      await apiRequest<Record<string, unknown>>('/api/hr/enterprise-integrations/overview'),
      {}
    );
  },

  async triggerHrEnterpriseExport(exportType: string) {
    return apiRequest<Record<string, unknown>>('/api/hr/enterprise-integrations/export', {
      method: 'POST',
      body: { exportType },
    });
  },

  async getHrAttendanceVerification() {
    const [geofences, ipGroups, qrGroups, sites] = await Promise.all([
      apiRequest<Record<string, unknown>>('/api/v1/attendance-verification/geofences').catch(() => ({})),
      apiRequest<Record<string, unknown>>('/api/v1/attendance-verification/ip-groups').catch(() => ({})),
      apiRequest<Record<string, unknown>>('/api/v1/attendance-verification/qr-groups').catch(() => ({})),
      apiRequest<Record<string, unknown>>('/api/v1/attendance-verification/sites').catch(() => ({})),
    ]);
    return {
      geofences: asArray<Record<string, unknown>>(geofences, ['geofences', 'data', 'items']),
      ipGroups: asArray<Record<string, unknown>>(ipGroups, ['ipGroups', 'groups', 'data', 'items']),
      qrGroups: asArray<Record<string, unknown>>(qrGroups, ['qrGroups', 'groups', 'data', 'items']),
      sites: asArray<Record<string, unknown>>(sites, ['sites', 'data', 'items']),
    };
  },

  async getHrDailyReports() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/hr/attendance/daily-reports');
    return asArray<Record<string, unknown>>(res, ['records', 'reports', 'data', 'items']);
  },

  async getHrWfhRequests(status?: string) {
    const qs = buildQueryString(status ? { status } : undefined);
    const res = await apiRequest<Record<string, unknown>>(`/api/wfh${qs}`);
    return asArray<Record<string, unknown>>(res, ['data', 'requests', 'items']);
  },

  async managerActShiftSwap(id: string, action: 'approve' | 'reject') {
    return apiRequest<Record<string, unknown>>(
      `/api/shifts/swaps/${encodeURIComponent(id)}/manager-action`,
      { method: 'PUT', body: { action } }
    );
  },

  async reviewHrWfhRequest(id: string, status: 'approved' | 'rejected', reviewRemarks?: string) {
    return apiRequest<Record<string, unknown>>(
      `/api/wfh/${encodeURIComponent(id)}/review`,
      { method: 'PUT', body: { status, reviewRemarks } }
    );
  },

  // ── Security (TOTP 2FA) & Auth Profile ────────────────────────
  async getTwoFactorStatus() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/auth/2fa/status');
    return unwrapData<Record<string, unknown>>(res, res);
  },

  async initiateTotp2fa() {
    return apiRequest<{
      success?: boolean;
      secret: string;
      qrCode: string;
      otpauthUrl: string;
      backupCodes: string[];
      issuer?: string;
      message?: string;
    }>('/api/v1/auth/2fa/totp/initiate', { method: 'POST', body: {} });
  },

  async confirmTotp2fa(token: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/2fa/totp/confirm', {
      method: 'POST',
      body: { token },
    });
  },

  async regenerateBackupCodes2fa(currentTotp: string) {
    return apiRequest<{
      success?: boolean;
      backupCodes: string[];
      message?: string;
    }>('/api/v1/auth/2fa/backup-codes/regenerate', {
      method: 'POST',
      body: { currentTotp },
    });
  },

  async disableTotp2fa(payload: { currentTotp?: string; currentPassword?: string }) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/2fa/disable', {
      method: 'POST',
      body: payload,
    });
  },

  async updateAuthProfile(payload: {
    fullName?: string;
    email?: string;
    phone?: string;
    avatarUrl?: string;
  }) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/profile', {
      method: 'PUT',
      body: payload,
    });
  },

  async uploadAuthAvatar(imageDataUrl: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/profile/avatar', {
      method: 'POST',
      body: { imageDataUrl },
    });
  },

  async updateTaxRegime(taxRegime: 'new' | 'old') {
    return apiRequest<Record<string, unknown>>('/api/v1/me/tax-declaration', {
      method: 'PUT',
      body: { taxRegime },
    });
  },

  // ── Unified Approvals & Permanent Decision Logs ───────────────
  async getUnifiedInbox() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/figma-suite/inbox/unified');
    const data = unwrapData<Record<string, unknown>>(res, res);
    return {
      items: Array.isArray(data.items) ? (data.items as Record<string, unknown>[]) : [],
      decisionLogs: Array.isArray(data.decisionLogs) ? (data.decisionLogs as Record<string, unknown>[]) : [],
    };
  },

  async actUnifiedInbox(
    source: string,
    id: string,
    payload: { action: 'approve' | 'reject' | 'changes'; comment?: string; checklist?: string[] }
  ) {
    return apiRequest<Record<string, unknown>>(
      `/api/v1/figma-suite/inbox/unified/${encodeURIComponent(source)}/${encodeURIComponent(id)}/decision`,
      { method: 'POST', body: payload }
    );
  },

  // ── Chat Presence & Preferences ────────────────────────────────────────────
  async getChatUserPreferences(): Promise<{
    activeStatus: boolean;
    notificationSound: boolean;
    doNotDisturb: boolean;
  }> {
    const res = await apiRequest<Record<string, unknown>>('/api/chat/user-preferences');
    const prefs = (res?.preferences as Record<string, unknown> | undefined) || res || {};
    return {
      activeStatus: typeof prefs.activeStatus === 'boolean' ? prefs.activeStatus : true,
      notificationSound:
        typeof prefs.notificationSound === 'boolean' ? prefs.notificationSound : true,
      doNotDisturb: typeof prefs.doNotDisturb === 'boolean' ? prefs.doNotDisturb : false,
    };
  },

  async updateChatUserPreferences(patch: {
    activeStatus?: boolean;
    notificationSound?: boolean;
    doNotDisturb?: boolean;
  }) {
    return apiRequest<Record<string, unknown>>('/api/chat/user-preferences', {
      method: 'PATCH',
      body: patch,
    });
  },

  async updateChatPresence(status: 'online' | 'offline') {
    return apiRequest<Record<string, unknown>>('/api/chat/presence', {
      method: 'POST',
      body: { status },
    });
  },

  // ── Billing & Subscription ─────────────────────────────────────────────────
  async getBillingPlans() {
    return apiRequest<Record<string, unknown>>('/api/billing/plans');
  },

  async activateBillingTrial(planId?: string) {
    return apiRequest<Record<string, unknown>>('/api/billing/trial-activate', {
      method: 'POST',
      body: planId ? { planId } : {},
    });
  },

  // ── Workspace Roles (RBAC Live Directory — GAP-M041) ─────────────────────
  async getWorkspaceRoles(): Promise<WorkspaceRoleSummary[]> {
    const res = await apiRequest<unknown>('/api/workspace/roles');
    const unwrapped = unwrapData<unknown>(res, res);
    const list = Array.isArray(unwrapped)
      ? unwrapped
      : unwrapped && typeof unwrapped === 'object' && Array.isArray((unwrapped as Record<string, unknown>).roles)
        ? ((unwrapped as Record<string, unknown>).roles as unknown[])
        : [];
    return list
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((r) => ({
        id: String(r.id || ''),
        name: String(r.name || 'Role'),
        label: typeof r.label === 'string' ? r.label : undefined,
        description: typeof r.description === 'string' ? r.description : null,
        isActive: r.isActive !== false,
        isSystem: Boolean(r.isSystem),
        templateKey: typeof r.templateKey === 'string' ? r.templateKey : null,
        usersCount: Number(r.usersCount ?? 0) || 0,
        users: Array.isArray(r.users)
          ? (r.users as unknown[])
              .filter((u): u is Record<string, unknown> => Boolean(u && typeof u === 'object'))
              .map((u) => ({
                id: String(u.id || ''),
                name: String(u.name || u.email || 'Member'),
                email: String(u.email || ''),
                avatarUrl: typeof u.avatarUrl === 'string' ? u.avatarUrl : null,
              }))
              .filter((u) => Boolean(u.id || u.email))
          : [],
        permissionsCount: Number(r.permissionsCount ?? (Array.isArray(r.permissionCodes) ? r.permissionCodes.length : 0)) || 0,
        permissionCodes: Array.isArray(r.permissionCodes)
          ? r.permissionCodes.map((c) => String(c || '')).filter(Boolean)
          : [],
      }));
  },

  mapLoginUser(raw: Record<string, unknown>, fallbackEmail: string): UserSession {
    return mapLoginUserPayload(raw, fallbackEmail);
  },
};
