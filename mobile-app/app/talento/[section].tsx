import React, { useEffect, useState } from 'react';
import { Linking, StyleSheet, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, formatCurrency, formatShortDate, statusTone } from '@/components/ess/helpers';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import {
  AttendanceLogSkeleton,
  EmployeeRowSkeleton,
  PayrollSkeleton,
  ProfileSkeleton,
} from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { canAccessHrModule, hasAnyPermission, hasPermission, isWorkspaceAdmin } from '@/utils/permissions';
import { isHrAdminRoles, isHrUser } from '@/utils/roles';

const TITLES: Record<string, string> = {
  'payroll-detail': 'Payroll Details',
  'payroll-history': 'Payroll History',
  'company-profile': 'Company Profile',
  'work-patterns': 'Work Patterns',
  'workday-schedule': 'Workday Schedule',
  'salary-rates': 'Salary Components',
  'tax-rates': 'Statutory & Tax Components',
  'manage-admins': 'Workspace Administrators',
  'help-support': 'Help & Support',
  'notification-prefs': 'Notification Settings',
};

const HR_ONLY_SECTIONS = new Set([
  'payroll-detail',
  'company-profile',
  'workday-schedule',
  'salary-rates',
  'tax-rates',
  'manage-admins',
]);

const FAQ_ITEMS = [
  {
    q: 'How do I clock in or log a field visit?',
    a: 'Tap Clock In on the Home dashboard or open Attendance to verify GPS and record your shift punch—even when offline.',
  },
  {
    q: 'When are monthly payslips published?',
    a: 'Payslips appear under Payroll immediately after HR finalizes and publishes the monthly payroll run.',
  },
  {
    q: 'How does Earned Wage Access (EWA) work?',
    a: 'You can request an early drawdown of accrued wages anytime from Payroll → EWA when enabled for your organization.',
  },
  {
    q: 'How do I update my bank account or phone number?',
    a: 'Open Profile → Profile Change Requests to submit verified updates for HR approval.',
  },
];

export default function TalentoSectionScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const setTenant = useAppStore((s) => s.setTenant);
  const canAccessHr = isHrUser(user);
  const canManageCompany =
    isWorkspaceAdmin(user) ||
    hasAnyPermission(user, ['company.manage', 'hrm.organization.manage', 'hrm.settings.manage']);
  const canAccessPayroll = canAccessHrModule(user, 'payroll');
  const canViewWorkspaceRoles =
    Boolean(user?.authContextHydrated) &&
    (isWorkspaceAdmin(user) || hasPermission(user, 'tenant.roles.view'));

  const params = useLocalSearchParams<{
    section?: string;
    employeeId?: string;
    name?: string;
    role?: string;
    dept?: string;
  }>();
  const key = String(params.section || 'payroll-history');
  const title = TITLES[key] || 'Workspace Settings';
  const isRestrictedHrSection = HR_ONLY_SECTIONS.has(key) && !canAccessHr;

  // Company profile editable form state (backed by GET/PUT /api/v1/company-profile)
  const [companyName, setCompanyName] = useState(tenant.name || '');
  const [tradeName, setTradeName] = useState(tenant.name || '');
  const [companyEmail, setCompanyEmail] = useState('');
  const [companyPhone, setCompanyPhone] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  // Help & Support state
  const [helpTab, setHelpTab] = useState<'faq' | 'contact' | 'legal'>('faq');
  const [openFaq, setOpenFaq] = useState<number>(0);

  const runsQuery = useQuery({
    queryKey: ['hr-payroll-runs'],
    queryFn: () => hrmsApi.getHrPayrollRuns(),
    enabled: key === 'payroll-history' && canAccessPayroll,
    staleTime: 0,
    gcTime: 60_000,
  });

  const payslipsQuery = useQuery({
    queryKey: ['ess-payslips'],
    queryFn: () => hrmsApi.getPayslips(),
    enabled:
      !isRestrictedHrSection &&
      (key === 'payroll-history' || (key === 'payroll-detail' && !canAccessPayroll)),
    staleTime: 0,
    gcTime: 60_000,
  });

  const hrPayslipsQuery = useQuery({
    queryKey: ['hr-payroll-payslips', params.employeeId || 'all'],
    queryFn: () => hrmsApi.getHrPayslips(params.employeeId ? { employeeId: String(params.employeeId) } : undefined),
    enabled: key === 'payroll-detail' && canAccessPayroll,
    staleTime: 0,
    gcTime: 60_000,
  });

  const companyProfileQuery = useQuery({
    queryKey: ['company-profile'],
    queryFn: () => hrmsApi.getCompanyProfile(),
    enabled: key === 'company-profile' && canAccessHr,
  });

  const shiftsQuery = useQuery({
    queryKey: ['talento-work-patterns', canAccessHr],
    queryFn: () => (canAccessHr ? hrmsApi.getHrShifts() : hrmsApi.getMyAttendancePolicies()),
    enabled: key === 'work-patterns' || (key === 'workday-schedule' && canAccessHr),
  });

  const payrollComponentsQuery = useQuery({
    queryKey: ['hr-payroll-components'],
    queryFn: () => hrmsApi.getHrPayrollComponents(),
    enabled: (key === 'salary-rates' || key === 'tax-rates') && canAccessPayroll,
  });

  const workspaceRolesQuery = useQuery({
    queryKey: ['talento-workspace-roles'],
    queryFn: () => hrmsApi.getWorkspaceRoles(),
    enabled: key === 'manage-admins' && canViewWorkspaceRoles,
  });

  useEffect(() => {
    const profile = (companyProfileQuery.data?.profile as Record<string, unknown>) || companyProfileQuery.data;
    if (!profile || typeof profile !== 'object') return;
    const legal = asStr(profile.legalName || profile.companyName || tenant.name, '');
    if (legal) setCompanyName(legal);
    const trade = asStr(profile.tradeName || legal || tenant.name, '');
    if (trade) setTradeName(trade);
    setCompanyEmail(asStr(profile.email || profile.contactEmail, ''));
    setCompanyPhone(asStr(profile.phone || profile.contactPhone, ''));
    setCompanyAddress(asStr(profile.registeredAddress || profile.address, ''));
  }, [companyProfileQuery.data, tenant.name]);

  const updateCompanyMutation = useMutation({
    mutationFn: () =>
      hrmsApi.updateCompanyProfile({
        legalName: companyName.trim(),
        tradeName: (tradeName.trim() || companyName.trim()),
        email: companyEmail.trim(),
        phone: companyPhone.trim() || undefined,
        registeredAddress: companyAddress.trim() || undefined,
      }),
    onSuccess: async () => {
      void notifySuccess();
      setFeedback({ tone: 'success', text: 'Company profile saved to workspace.' });
      if (companyName.trim()) {
        await setTenant({ ...tenant, name: companyName.trim() });
      }
      await queryClient.invalidateQueries({ queryKey: ['company-profile'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setFeedback({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to save company profile.',
      });
    },
  });

  const openWebPortal = () => {
    const slugPrefix = tenant.slug ? `https://${tenant.slug}.masterhrms.com` : 'https://www.masterhrms.com';
    void Linking.openURL(`${slugPrefix}/hr/settings`);
  };

  if (isRestrictedHrSection) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title }} />
        <View style={styles.restrictedWrap}>
          <EmptyState
            illustration="permissions"
            title="HR & Admin Access Only"
            message="This workspace configuration view is restricted to authorized HR and Workspace Administrators."
          />
          <AppButton label="Back to Profile" variant="outline" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title }} />
      <KeyboardAwareScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.scroll}>
        {/* ── PAYROLL DETAIL (Live Read-Only Breakdown — Zero Mock Edits) ── */}
        {key === 'payroll-detail' ? (
          hrPayslipsQuery.isLoading ? (
            <PayrollSkeleton />
          ) : hrPayslipsQuery.isError ? (
            <ErrorState message="Unable to load payroll breakdown." onRetry={() => void hrPayslipsQuery.refetch()} />
          ) : (() => {
            const list = hrPayslipsQuery.data || [];
            const latest = list[0];
            if (!latest) {
              return (
                <EmptyState
                  illustration="receipts"
                  title="No Published Payslips"
                  message="Published payroll breakdowns for this employee will appear here after HR processes a payroll run."
                />
              );
            }
            const gross = asNum(latest.grossSalary ?? latest.grossPay, 0);
            const deductions = asNum(latest.totalDeductions ?? latest.deductions, 0);
            const net = asNum(latest.netSalary ?? latest.netPay, Math.max(0, gross - deductions));
            const empObj = (latest.employee as Record<string, unknown>) || {};
            const displayName =
              asStr(params.name) ||
              asStr(empObj.fullName) ||
              `${asStr(empObj.firstName)} ${asStr(empObj.lastName)}`.trim() ||
              'Employee';
            return (
              <>
                <AppCard padding={16} style={styles.card}>
                  <View style={styles.rowGap}>
                    <TalentoAvatar name={displayName} size={50} />
                    <View style={styles.flex}>
                      <AppText variant="h3">{displayName}</AppText>
                      <AppText variant="caption" color={theme.textSecondary}>
                        {asStr(params.role || latest.monthLabel || latest.period, 'Published Payslip')}
                      </AppText>
                    </View>
                    <AppBadge label={asStr(latest.status, 'PAID').toUpperCase()} tone={statusTone(latest.status)} />
                  </View>
                  <View style={[styles.netBox, { backgroundColor: theme.bgBrandSoft }]}>
                    <AppText variant="caption" color={theme.textSecondary}>
                      Net Payable Salary
                    </AppText>
                    <AppText variant="display" color={theme.brandPrimary} tabular>
                      {formatCurrency(net)}
                    </AppText>
                  </View>
                </AppCard>

                <GroupedSection header="Verified Payroll Summary">
                  <GroupedRow
                    title="Gross Earnings"
                    trailing={<AppText variant="bodySemiBold" tabular>{formatCurrency(gross)}</AppText>}
                  />
                  <GroupedRow
                    title="Total Deductions"
                    trailing={<AppText variant="bodySemiBold" color={theme.danger} tabular>{formatCurrency(deductions)}</AppText>}
                  />
                  <GroupedRow
                    title="Pay Period"
                    trailing={<AppText variant="body" color={theme.textSecondary}>{asStr(latest.monthLabel || latest.period || formatShortDate(latest.payDate || latest.createdAt), 'Current')}</AppText>}
                    isLast
                  />
                </GroupedSection>

                <AppCard padding={14}>
                  <AppText variant="caption" color={theme.textSecondary}>
                    Salary adjustments are processed inside draft Payroll Runs on MasterHRMS Web to preserve audit and statutory compliance.
                  </AppText>
                </AppCard>
              </>
            );
          })()
        ) : null}

        {/* ── PAYROLL HISTORY ── */}
        {key === 'payroll-history' ? (
          runsQuery.isLoading || payslipsQuery.isLoading ? (
            <PayrollSkeleton />
          ) : runsQuery.isError && payslipsQuery.isError ? (
            <ErrorState
              message="Unable to load payroll history."
              onRetry={() => {
                void runsQuery.refetch();
                void payslipsQuery.refetch();
              }}
            />
          ) : (() => {
            const list = canAccessPayroll && (runsQuery.data || []).length > 0 ? runsQuery.data! : (payslipsQuery.data || []);
            if (list.length === 0) {
              return (
                <EmptyState
                  illustration="receipts"
                  title="No Payroll History Yet"
                  message="Completed payroll cycles and payslips will appear here."
                />
              );
            }
            return (
              <GroupedSection header="Disbursement & Payslip History">
                {list.map((item, idx) => (
                  <GroupedRow
                    key={asStr(item.id) || String(idx)}
                    title={asStr(item.title || item.monthLabel || item.period, 'Monthly Payroll')}
                    subtitle={formatShortDate(item.payDate || item.createdAt)}
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                        <AppSymbol name="creditcard" size={18} color={theme.brandPrimary} weight="semibold" />
                      </View>
                    }
                    trailing={
                      <View style={styles.trailingCol}>
                        <AppText variant="bodySemiBold" tabular>
                          {formatCurrency(asNum(item.totalNet ?? item.netPay ?? item.netSalary, 0))}
                        </AppText>
                        <AppBadge label={asStr(item.status, 'PAID').toUpperCase()} tone={statusTone(item.status)} />
                      </View>
                    }
                    isLast={idx === list.length - 1}
                  />
                ))}
              </GroupedSection>
            );
          })()
        ) : null}

        {/* ── COMPANY PROFILE (Wired to GET/PUT /api/v1/company-profile) ── */}
        {key === 'company-profile' ? (
          companyProfileQuery.isLoading ? (
            <ProfileSkeleton />
          ) : companyProfileQuery.isError ? (
            <ErrorState message="Unable to load company profile." onRetry={() => void companyProfileQuery.refetch()} />
          ) : (
            <>
              <GroupedSection header="Organization Profile">
                <GroupedRow>
                  <AppText variant="captionSemiBold">Company Legal Name</AppText>
                  <TextInput
                    value={companyName}
                    onChangeText={setCompanyName}
                    editable={canManageCompany}
                    autoComplete="organization"
                    textContentType="organizationName"
                    autoCapitalize="words"
                    returnKeyType="next"
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </GroupedRow>
                <GroupedRow>
                  <AppText variant="captionSemiBold">Trade / Brand Name</AppText>
                  <TextInput
                    value={tradeName}
                    onChangeText={setTradeName}
                    editable={canManageCompany}
                    autoComplete="organization"
                    textContentType="organizationName"
                    autoCapitalize="words"
                    returnKeyType="next"
                    placeholder="Trade or brand name"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </GroupedRow>
                <GroupedRow>
                  <AppText variant="captionSemiBold">Workspace Domain</AppText>
                  <AppText variant="body" color={theme.textSecondary}>{tenant.slug || 'default'}.masterhrms.com</AppText>
                </GroupedRow>
                <GroupedRow>
                  <AppText variant="captionSemiBold">Contact Email *</AppText>
                  <TextInput
                    value={companyEmail}
                    onChangeText={setCompanyEmail}
                    editable={canManageCompany}
                    keyboardType="email-address"
                    autoComplete="email"
                    textContentType="emailAddress"
                    autoCapitalize="none"
                    returnKeyType="next"
                    placeholder="hr@company.com"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </GroupedRow>
                <GroupedRow>
                  <AppText variant="captionSemiBold">Contact Phone</AppText>
                  <TextInput
                    value={companyPhone}
                    onChangeText={setCompanyPhone}
                    editable={canManageCompany}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    textContentType="telephoneNumber"
                    returnKeyType="next"
                    placeholder="+91 98765 43210"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </GroupedRow>
                <GroupedRow isLast>
                  <AppText variant="captionSemiBold">Registered Address</AppText>
                  <TextInput
                    value={companyAddress}
                    onChangeText={setCompanyAddress}
                    editable={canManageCompany}
                    autoCapitalize="sentences"
                    returnKeyType="done"
                    placeholder="Headquarters address"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </GroupedRow>
              </GroupedSection>
              {feedback ? <AppBadge label={feedback.text} tone={feedback.tone} /> : null}
              {canManageCompany ? (
                <AppButton
                  label="Save Company Profile"
                  variant="primary"
                  loading={updateCompanyMutation.isPending}
                  onPress={() => {
                    if (companyName.trim().length < 2) {
                      void notifyError();
                      setFeedback({ tone: 'danger', text: 'Company legal name must be at least 2 characters.' });
                      return;
                    }
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(companyEmail.trim())) {
                      void notifyError();
                      setFeedback({ tone: 'danger', text: 'Enter a valid company contact email address.' });
                      return;
                    }
                    setFeedback(null);
                    updateCompanyMutation.mutate();
                  }}
                />
              ) : (
                <AppText variant="caption" color={theme.textSecondary}>
                  Read-only view. Workspace Administrators can update organization details.
                </AppText>
              )}
            </>
          )
        ) : null}

        {/* ── WORK PATTERNS & WORKDAY SCHEDULE (Live Shifts — Zero Fake Fallbacks/Switches) ── */}
        {key === 'work-patterns' || key === 'workday-schedule' ? (
          shiftsQuery.isLoading ? (
            <AttendanceLogSkeleton count={4} />
          ) : shiftsQuery.isError ? (
            <ErrorState message="Unable to load work patterns." onRetry={() => void shiftsQuery.refetch()} />
          ) : (shiftsQuery.data || []).length === 0 ? (
            <EmptyState
              illustration="shifts"
              title="No Shifts Configured"
              message="Configure shift timings and weekly off rules in MasterHRMS Web to display them here."
            />
          ) : (
            <>
              <GroupedSection header={key === 'workday-schedule' ? 'Configured Shift & Workday Rules' : 'Configured Work Patterns'}>
                {(shiftsQuery.data || []).map((sh, idx) => (
                  <GroupedRow
                    key={asStr(sh.id) || String(idx)}
                    title={asStr(sh.name || sh.title, 'Shift Schedule')}
                    subtitle={`${asStr(sh.startTime, '09:30')} – ${asStr(sh.endTime, '18:30')}${sh.workingDays ? ` · ${String(sh.workingDays)}` : ''}`}
                    trailing={<AppBadge label={asStr(sh.status, 'ACTIVE').toUpperCase()} tone="success" />}
                    isLast={idx === (shiftsQuery.data || []).length - 1}
                  />
                ))}
              </GroupedSection>
              {key === 'workday-schedule' ? (
                <AppCard padding={14} style={styles.card}>
                  <AppText variant="caption" color={theme.textSecondary}>
                    Weekly off calendars and holiday rosters are edited in MasterHRMS Web HR Settings.
                  </AppText>
                  <AppButton label="Open Web HR Settings" variant="outline" onPress={openWebPortal} />
                </AppCard>
              ) : null}
            </>
          )
        ) : null}

        {/* ── SALARY & STATUTORY COMPONENTS (Live from /api/v1/hr/payroll/components) ── */}
        {key === 'salary-rates' || key === 'tax-rates' ? (
          !canAccessPayroll ? (
            <EmptyState
              illustration="permissions"
              title="Payroll Permission Required"
              message="You need payroll access permissions to inspect configured salary and statutory components."
            />
          ) : payrollComponentsQuery.isLoading ? (
            <PayrollSkeleton />
          ) : payrollComponentsQuery.isError ? (
            <ErrorState message="Unable to load salary components." onRetry={() => void payrollComponentsQuery.refetch()} />
          ) : (() => {
            const all = payrollComponentsQuery.data || [];
            const filtered = all.filter((c) => {
              const type = asStr(c.type || c.category || c.componentType).toLowerCase();
              if (key === 'tax-rates') {
                return type.includes('deduct') || type.includes('tax') || type.includes('statut') || Boolean(c.isStatutory);
              }
              return !type.includes('deduct') && !type.includes('tax') && !type.includes('statut');
            });
            const rows = filtered.length > 0 ? filtered : all;
            if (rows.length === 0) {
              return (
                <EmptyState
                  illustration="budgets"
                  title="No Payroll Components Configured"
                  message="Create earning, deduction, and statutory tax components in MasterHRMS Web Payroll Setup."
                />
              );
            }
            return (
              <GroupedSection header={key === 'tax-rates' ? 'Configured Statutory & Deduction Components' : 'Configured Earning Components'}>
                {rows.map((comp, idx) => (
                  <GroupedRow
                    key={asStr(comp.id) || String(idx)}
                    title={asStr(comp.name || comp.title, 'Component')}
                    subtitle={asStr(comp.formula || comp.calculationType || comp.code, 'Configured in Payroll')}
                    trailing={
                      <AppBadge
                        label={asStr(comp.type || comp.category, key === 'tax-rates' ? 'DEDUCTION' : 'EARNING').toUpperCase()}
                        tone={key === 'tax-rates' ? 'brand' : 'info'}
                      />
                    }
                    isLast={idx === rows.length - 1}
                  />
                ))}
              </GroupedSection>
            );
          })()
        ) : null}

        {/* ── MANAGE ADMINS (Authoritative Live Workspace Roles from /api/workspace/roles) ── */}
        {key === 'manage-admins' ? (
          !canViewWorkspaceRoles ? (
            <EmptyState
              illustration="permissions"
              title="Workspace Admin Access Required"
              message="Viewing workspace administrator roles requires Workspace Admin or tenant.roles.view permissions."
            />
          ) : workspaceRolesQuery.isLoading ? (
            <EmployeeRowSkeleton count={5} />
          ) : workspaceRolesQuery.isError ? (
            <ErrorState
              message="Unable to load workspace roles from /api/workspace/roles."
              onRetry={() => void workspaceRolesQuery.refetch()}
            />
          ) : (() => {
            const adminRoles = (workspaceRolesQuery.data || []).filter((role) => {
              if (!role.isActive) return false;
              const hasAdminPerms = role.permissionCodes.some((c) => {
                const low = c.toLowerCase();
                return (
                  low === '*' ||
                  low === 'admin' ||
                  low.startsWith('tenant.roles.') ||
                  low.startsWith('hrm.settings.') ||
                  low === 'hrm.manage' ||
                  low === 'hrm.*'
                );
              });
              return isHrAdminRoles([role.name]) || hasAdminPerms;
            });

            const memberRows: Array<{ id: string; name: string; email: string; roleName: string }> = [];
            const seenUserIds = new Set<string>();
            for (const role of adminRoles) {
              for (const member of role.users || []) {
                const uid = member.id || member.email;
                if (!uid || seenUserIds.has(uid)) continue;
                seenUserIds.add(uid);
                memberRows.push({
                  id: uid,
                  name: member.name || member.email || 'Administrator',
                  email: member.email || role.name,
                  roleName: role.name,
                });
              }
            }

            if (adminRoles.length === 0) {
              return (
                <EmptyState
                  illustration="permissions"
                  title="No Administrator Roles Configured"
                  message="Manage workspace roles and admin assignments in Roles & Guardrails."
                />
              );
            }

            return (
              <>
                <GroupedSection header={`Authoritative Admin Roles (${adminRoles.length})`}>
                  {adminRoles.map((role, idx) => (
                    <GroupedRow
                      key={role.id || String(idx)}
                      title={role.name}
                      subtitle={`${role.usersCount} assigned ${role.usersCount === 1 ? 'user' : 'users'} · ${role.permissionsCount} permissions`}
                      trailing={
                        <AppBadge
                          label={role.isSystem ? 'SYSTEM ROLE' : 'CUSTOM ROLE'}
                          tone="brand"
                        />
                      }
                      isLast={idx === adminRoles.length - 1}
                    />
                  ))}
                </GroupedSection>

                {memberRows.length > 0 ? (
                  <GroupedSection header={`Assigned Administrators (${memberRows.length})`}>
                    {memberRows.map((member, idx) => (
                      <GroupedRow
                        key={member.id}
                        title={member.name}
                        subtitle={member.email}
                        leading={<TalentoAvatar name={member.name} index={idx} size={36} />}
                        trailing={<AppBadge label={member.roleName.toUpperCase()} tone="brand" />}
                        isLast={idx === memberRows.length - 1}
                      />
                    ))}
                  </GroupedSection>
                ) : null}

                <AppButton
                  label="Open Roles & Guardrails"
                  variant="outline"
                  onPress={() => router.push('/hr/settings/roles' as never)}
                />
              </>
            );
          })()
        ) : null}

        {/* ── NOTIFICATION SETTINGS (Live Endpoints Only — Zero Fake Local Switches) ── */}
        {key === 'notification-prefs' ? (
          <GroupedSection header="Notification Controls">
            <GroupedRow
              title="Chat & Call Notifications"
              subtitle="Manage quiet hours, mute rules, and mention alerts"
              onPress={() => router.push('/chat/preferences')}
              showChevron
            />
            <GroupedRow
              title="Notifications Inbox"
              subtitle="View and mark workspace HR alerts as read"
              onPress={() => router.push('/ess/notifications')}
              showChevron
              isLast
            />
          </GroupedSection>
        ) : null}

        {/* ── HELP & SUPPORT / FAQ / LEGAL ── */}
        {key === 'help-support' ? (
          <>
            <SegmentedControl
              value={helpTab}
              onChange={setHelpTab}
              options={[
                { key: 'faq', label: 'FAQ' },
                { key: 'contact', label: 'Contact' },
                { key: 'legal', label: 'Legal' },
              ]}
            />
            <SwipeTabView
              tabs={['faq', 'contact', 'legal'] as const}
              value={helpTab}
              onChange={setHelpTab}
              style={{ gap: 14 }}
            >
            {helpTab === 'faq' ? (
              <GroupedSection header="Frequently Asked Questions">
                {FAQ_ITEMS.map((item, idx) => {
                  const expanded = openFaq === idx;
                  return (
                    <GroupedRow
                      key={item.q}
                      onPress={() => setOpenFaq(expanded ? -1 : idx)}
                      isLast={idx === FAQ_ITEMS.length - 1}
                    >
                      <View style={styles.rowBetween}>
                        <AppText variant="bodySemiBold" style={styles.flex}>
                          {item.q}
                        </AppText>
                        <AppSymbol name="chevron.right" size={14} color={theme.textMuted} weight="semibold" />
                      </View>
                      {expanded ? (
                        <AppText variant="caption" color={theme.textSecondary}>
                          {item.a}
                        </AppText>
                      ) : null}
                    </GroupedRow>
                  );
                })}
              </GroupedSection>
            ) : null}

            {helpTab === 'contact' ? (
              <GroupedSection header="Direct Support Channels">
                <GroupedRow
                  title="Raise HR / IT Support Ticket"
                  subtitle="Track SLA and live agent replies"
                  onPress={() => router.push('/apps/tickets')}
                  showChevron
                />
                <GroupedRow
                  title="POSH Safe Workplace Desk"
                  subtitle="Confidential ICC reporting channel"
                  onPress={() => router.push('/ess/support')}
                  showChevron
                  isLast
                />
              </GroupedSection>
            ) : null}

            {helpTab === 'legal' ? (
              <GroupedSection header="Privacy Policy & Terms">
                <GroupedRow
                  title="Data Privacy & Security"
                  subtitle="All employee payroll, attendance, and identity records are encrypted in transit and scoped strictly to your organization tenant."
                />
                <GroupedRow
                  title="Terms of Service"
                  subtitle="Use of Master HRMS mobile workspace is governed by your organization's employment and acceptable-use policies."
                  isLast
                />
              </GroupedSection>
            ) : null}
            </SwipeTabView>
          </>
        ) : null}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 40, gap: 14 },
  restrictedWrap: { flex: 1, padding: 20, justifyContent: 'center', gap: 16 },
  card: { gap: 14 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  trailingCol: { alignItems: 'flex-end', gap: 4 },
  netBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    padding: 14,
    gap: 4,
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
});
