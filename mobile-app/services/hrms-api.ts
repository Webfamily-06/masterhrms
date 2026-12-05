import { apiRequest, unwrapData } from './api';
import { OfflinePunchItem, TenantInfo, UserSession } from '@/store/app-store';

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
      timezone: typeof res.timezone === 'string' ? res.timezone : 'Asia/Kolkata',
    };
  },

  async login(email: string, password: string, tenantSlug?: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/login', {
      method: 'POST',
      skipAuth: true,
      tenantSlug: tenantSlug || undefined,
      body: { email: email.trim().toLowerCase(), password },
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

  async logout() {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/logout', { method: 'POST' });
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

  async resetPassword(email: string, code: string, newPassword: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/auth/reset-password', {
      method: 'POST',
      skipAuth: true,
      body: { email: email.trim().toLowerCase(), code, newPassword },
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

  async getAttendanceRecords() {
    const res = await apiRequest<unknown>('/api/v1/me/attendance/records');
    return asArray<Record<string, unknown>>(res, ['records', 'items']);
  },

  async punchAttendance(payload: {
    punchType: 'check_in' | 'check_out';
    captureMode?: string;
    latitude?: number | null;
    longitude?: number | null;
    selfiePhotoUrl?: string | null;
    note?: string;
  }) {
    if (payload.captureMode === 'selfie_mobile' || payload.captureMode === 'field_gps') {
      return apiRequest<Record<string, unknown>>('/api/v1/me/smart-attendance/punch', {
        method: 'POST',
        body: payload,
      });
    }
    return apiRequest<Record<string, unknown>>('/api/v1/me/attendance/punch', {
      method: 'POST',
      body: {
        type: payload.punchType,
        latitude: payload.latitude ?? undefined,
        longitude: payload.longitude ?? undefined,
        notes: payload.note || (payload.captureMode === 'wfh' ? 'Work From Home' : undefined),
      },
    });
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

  async getCalendarEvents() {
    const res = await apiRequest<unknown>('/api/v1/me/calendar/events');
    return asArray<Record<string, unknown>>(res, ['events', 'items']);
  },

  async createCalendarEvent(payload: { title: string; startDate: string; endDate: string; category?: string; location?: string }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/calendar/events', {
      method: 'POST',
      body: payload,
    });
  },

  async getTasks() {
    const res = await apiRequest<unknown>('/api/todos');
    return asArray<Record<string, unknown>>(res, ['todos', 'tasks', 'items']);
  },

  async createTask(payload: { title: string; priority?: string }) {
    return apiRequest<Record<string, unknown>>('/api/todos', {
      method: 'POST',
      body: payload,
    });
  },

  async toggleTask(id: string, completed: boolean) {
    return apiRequest<Record<string, unknown>>(`/api/todos/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { completed },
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

  async createTodoItem(title: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/todo/items', {
      method: 'POST',
      body: { title },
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

  async applyLeave(payload: { leaveTypeId: string; startDate: string; endDate: string; reason: string }) {
    return apiRequest<Record<string, unknown>>('/api/v1/me/leaves', {
      method: 'POST',
      body: payload,
    });
  },

  async getTeamApprovals() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/me/team/approvals');
    const data = unwrapData<Record<string, unknown>>(res, {});
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const leaves = Array.isArray(data.leaves)
        ? (data.leaves as Record<string, unknown>[]).map((r) => ({ ...r, requestKind: 'leave' }))
        : [];
      const regularizations = Array.isArray(data.regularizations)
        ? (data.regularizations as Record<string, unknown>[]).map((r) => ({ ...r, requestKind: 'regularization' }))
        : [];
      const changeRequests = Array.isArray(data.changeRequests)
        ? (data.changeRequests as Record<string, unknown>[]).map((r) => ({ ...r, requestKind: 'profile_change' }))
        : [];
      return [...leaves, ...regularizations, ...changeRequests];
    }
    return asArray<Record<string, unknown>>(res, ['approvals', 'items', 'leaves']);
  },

  async actionTeamApproval(
    id: string,
    action: 'approve' | 'reject',
    requestKind: 'leave' | 'regularization' | 'profile_change' = 'leave'
  ) {
    const segment =
      requestKind === 'regularization'
        ? 'regularizations'
        : requestKind === 'profile_change'
          ? 'profile-changes'
          : 'leaves';
    return apiRequest<Record<string, unknown>>(`/api/v1/me/team/${segment}/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: { action },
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

  async getBreakState() {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/figma-suite/me/break');
    return unwrapData<Record<string, unknown>>(res, {});
  },

  async startBreak() {
    return apiRequest<Record<string, unknown>>('/api/v1/figma-suite/me/break/start', {
      method: 'POST',
      body: {},
    });
  },

  async endBreak() {
    return apiRequest<Record<string, unknown>>('/api/v1/figma-suite/me/break/end', {
      method: 'POST',
      body: {},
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

  mapLoginUser(raw: Record<string, unknown>, fallbackEmail: string): UserSession {
    const u = (raw.user as Record<string, unknown>) || {};
    const p = (u.profile as Record<string, unknown>) || {};
    const roles = Array.isArray(raw.roles)
      ? raw.roles.map(String)
      : Array.isArray(u.roles)
        ? u.roles.map(String)
        : ['employee'];
    return {
      id: String(u.id || ''),
      email: String(u.email || fallbackEmail),
      fullName: String(p.fullName || p.full_name || fallbackEmail.split('@')[0] || 'Employee'),
      employeeCode: String(p.employeeCode || ''),
      designation: String(u.designation || p.designation || 'Employee'),
      department: String(p.department || ''),
      managerName: String(p.managerName || ''),
      phone: String(p.phone || ''),
      avatarUrl: typeof p.avatarUrl === 'string' ? p.avatarUrl : null,
      tenantId: typeof p.tenantId === 'string' ? p.tenantId : null,
      roles,
    };
  },
};
