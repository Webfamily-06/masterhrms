import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EssBenefitsPanel,
  EssExpensesPanel,
  EssPayrollPanel,
} from '@/components/ess/finance-panels';
import {
  EssLifecyclePanel,
  EssPerformancePanel,
  EssRecruitmentPanel,
  EssTrainingPanel,
} from '@/components/ess/growth-panels';
import { asNum, asStr, formatCurrency, statusTone } from '@/components/ess/helpers';
import { SmartPunchPanel } from '@/components/ess/smart-punch-panel';
import { EssFieldOpsPanel } from '@/components/ess/field-ops-panel';
import {
  EssDailyReportPanel,
  EssFeedbackPanel,
  EssFilesPanel,
  EssMeetingsPanel,
  EssNotesPanel,
} from '@/components/ess/ess-parity-panels';
import { ReanimatedNotificationsCenter } from '@/components/notifications/reanimated-notifications-center';
import { EssLeavePanel, EssTimesheetPanel } from '@/components/ess/workforce-panels';
import {
  EssAssetsPanel,
  EssDocumentsPanel,
  EssPeoplePanel,
  EssProfileRequestsPanel,
  EssSupportPanel,
} from '@/components/ess/workspace-panels';
import {
  EssCareerSkillsPanel,
  EssEngagementPanel,
  EssManagerHubPanel,
  EssPermissionsPanel,
  EssWhatsappAssistantPanel,
} from '@/components/ess/manager-and-parity-panels';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { MasterHrmsHeroBanner, type MasterHrmsHeroTone } from '@/components/ui/masterhrms-page-kit';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { type MasterHrmsAssetKey } from '@/constants/masterhrms-assets';
import { FolderFileIcon } from '@/components/ui/file-type-icon';
import { EmployeeRowSkeleton, PayrollSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { FontFamily, Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { canAccessEssModule, type EssMobileModuleKey } from '@/utils/permissions';

const MODULE_META: Record<
  string,
  { title: string; subtitle: string; asset: MasterHrmsAssetKey; tone?: MasterHrmsHeroTone; hasOwnHero?: boolean }
> = {
  'smart-punch': { title: 'Smart Selfie & Field Punch', subtitle: 'GPS Verification · Field Visit', asset: 'camera', hasOwnHero: true },
  'field-ops': { title: 'Field Operations Suite', subtitle: 'Tasks · Beat Routes · Collections · Targets · SOS', asset: 'location_routes', tone: 'brand' },
  'daily-report': { title: 'My Daily Work Report', subtitle: 'End-of-Day Progress & Blockers', asset: 'clipboard', tone: 'info' },
  meetings: { title: 'My Meetings & Hub', subtitle: 'Scheduled Reviews & Calls', asset: 'calendar', tone: 'info' },
  notes: { title: 'My Personal Notes', subtitle: 'Synced Workspace Scratchpad', asset: 'clipboard', tone: 'warning' },
  files: { title: 'My Files & Drive', subtitle: 'Personal & Shared Documents', asset: 'file_doc', tone: 'brand' },
  feedback: { title: 'Suggestions & Feedback', subtitle: 'Workplace Ideas & Upvotes', asset: 'chat', tone: 'violet' },
  timesheet: { title: 'Timesheet & Regularization', subtitle: 'Logs · Regularize · WFH · Shift', asset: 'history', hasOwnHero: true },
  leave: { title: 'Leave Management', subtitle: 'Balances · Apply · Team Calendar · Comp-Off', asset: 'leave', hasOwnHero: true },
  payroll: { title: 'Payroll, Salary & Tax', subtitle: 'Payslips · CTC · Tax · Form 16', asset: 'salary', hasOwnHero: true },
  ewa: { title: 'Earned Wage Access (EWA)', subtitle: 'Accrued Salary & Drawdown Requests', asset: 'money', tone: 'violet' },
  expenses: { title: 'Reimbursements & Loans', subtitle: 'Expense Claims & Salary Advances', asset: 'expense', hasOwnHero: true },
  benefits: { title: 'Benefits & ESOPs', subtitle: 'Insurance Plans & Equity Grants', asset: 'shield', tone: 'info' },
  performance: { title: 'Performance & OKRs', subtitle: 'Goals · Appraisals · Cycles', asset: 'chart', tone: 'brand' },
  training: { title: 'Training & LMS', subtitle: 'Courses · Sessions · Certificates', asset: 'translate', tone: 'info' },
  documents: { title: 'Documents, Letters & Policies', subtitle: 'Vault · NOC · Contracts · Policies', asset: 'file_doc', tone: 'brand' },
  assets: { title: 'My Assets & Requests', subtitle: 'Assigned Equipment & IT Repairs', asset: 'boxes', tone: 'info' },
  people: { title: 'People, Notices & Holidays', subtitle: 'Directory · Announcements · Holidays · Kudos', asset: 'team', tone: 'violet' },
  support: { title: 'Helpdesk & POSH Safe Space', subtitle: 'IT/HR Tickets & Confidential ICC', asset: 'info', tone: 'brand' },
  lifecycle: { title: 'Career & Lifecycle', subtitle: 'Awards · Trips · Warnings · Separation', asset: 'mobile_security_lock', tone: 'violet' },
  recruitment: { title: 'Internal Careers & Onboarding', subtitle: 'Jobs · Interviews · Onboarding', asset: 'business_building', tone: 'info' },
  'profile-requests': { title: 'Profile Change Requests', subtitle: 'Update Personal & Bank Info', asset: 'clipboard', tone: 'brand' },
  'manager-hub': { title: 'Manager Hub & Team', subtitle: 'Direct Reports · Team Approvals · Timesheets', asset: 'team', tone: 'brand' },
  engagement: { title: 'Engagement Suite', subtitle: 'Social Wall · Polls · Surveys · Rewards', asset: 'rate', tone: 'violet' },
  'career-skills': { title: 'Career & Skills', subtitle: 'Competency Matrix & Role Progression', asset: 'chart', tone: 'info' },
  'whatsapp-assistant': { title: 'WhatsApp ESS Assistant', subtitle: 'Quick Self-Service Queries', asset: 'chat', tone: 'success' },
  permissions: { title: 'My Access & Permissions', subtitle: 'Roles, Add-ons & Security Context', asset: 'shield', tone: 'info' },
  notifications: { title: 'Notifications Center', subtitle: 'Workspace Alerts & Updates', asset: 'notification', hasOwnHero: true },
};

export default function EssModuleScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const { module, tab } = useLocalSearchParams<{ module: string; tab?: string }>();
  const key = String(module || 'leave');
  const initialTab = tab ? String(tab) : undefined;
  const meta = MODULE_META[key] || {
    title: 'Employee Service',
    subtitle: 'Master HRMS ESS',
    asset: 'clipboard' as MasterHrmsAssetKey,
  };

  const user = useAppStore((s) => s.user);
  const moduleEntitled = canAccessEssModule(user, key as EssMobileModuleKey);

  // EWA state
  const [ewaInput, setEwaInput] = useState('');
  const [ewaError, setEwaError] = useState<string | null>(null);
  const [notifTab, setNotifTab] = useState<'general' | 'leave' | 'overtime'>('general');

  const ewaQuery = useQuery({
    queryKey: ['ess-ewa'],
    queryFn: () => hrmsApi.getMyEwa(),
    enabled: key === 'ewa' && moduleEntitled,
    staleTime: 0,
    gcTime: 60_000,
  });

  const notificationsQuery = useQuery({
    queryKey: ['ess-notifications'],
    queryFn: () => hrmsApi.getNotifications(),
    enabled: key === 'notifications',
  });

  const ewaInfo = useMemo(() => {
    const raw = ewaQuery.data || {};
    const eligibility = (raw.eligibility as Record<string, unknown>) || raw;
    const eligibleAmount = asNum(
      eligibility.maxEligibleInr ??
        eligibility.earnedWageAccruedInr ??
        eligibility.availableAmount ??
        eligibility.eligibleAmount ??
        eligibility.accruedAmount,
      0
    );
    const isEligible =
      typeof eligibility.eligible === 'boolean' ? eligibility.eligible : eligibleAmount > 0;
    const requests = Array.isArray(raw.requests) ? (raw.requests as Record<string, unknown>[]) : [];
    return { eligibleAmount, isEligible, requests };
  }, [ewaQuery.data]);

  const ewaDrawdownMutation = useMutation({
    mutationFn: (amount: number) => hrmsApi.requestEwaDrawdown(amount),
    onSuccess: async () => {
      setEwaInput('');
      setEwaError(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-ewa'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setEwaError(err instanceof Error ? err.message : 'Unable to process EWA drawdown.');
    },
  });

  if (!moduleEntitled) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: meta.title }} />
        <View style={styles.scroll}>
          <EmptyState
            illustration="permissions"
            title="Add-On Not Enabled"
            message="This optional Master HRMS add-on is not currently enabled for your organization."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: meta.title }} />
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        {!meta.hasOwnHero ? (
          <MasterHrmsHeroBanner
            asset={meta.asset}
            iconNode={key === 'files' ? <FolderFileIcon size={26} /> : undefined}
            title={meta.title}
            subtitle={meta.subtitle}
            badgeLabel="ESS"
            tone={meta.tone ?? 'brand'}
          />
        ) : null}
        {key === 'timesheet' ? <EssTimesheetPanel /> : null}
        {key === 'leave' ? <EssLeavePanel /> : null}
        {key === 'payroll' ? <EssPayrollPanel /> : null}
        {key === 'expenses' ? <EssExpensesPanel initialTab={initialTab} /> : null}
        {key === 'benefits' ? <EssBenefitsPanel /> : null}
        {key === 'performance' ? <EssPerformancePanel /> : null}
        {key === 'training' ? <EssTrainingPanel /> : null}
        {key === 'lifecycle' ? <EssLifecyclePanel /> : null}
        {key === 'recruitment' ? <EssRecruitmentPanel /> : null}
        {key === 'documents' ? <EssDocumentsPanel initialTab={initialTab} /> : null}
        {key === 'assets' ? <EssAssetsPanel /> : null}
        {key === 'people' ? <EssPeoplePanel initialTab={initialTab} /> : null}
        {key === 'support' ? <EssSupportPanel /> : null}
        {key === 'profile-requests' ? <EssProfileRequestsPanel /> : null}
        {key === 'manager-hub' ? <EssManagerHubPanel initialTab={initialTab} /> : null}
        {key === 'engagement' ? <EssEngagementPanel /> : null}
        {key === 'career-skills' ? <EssCareerSkillsPanel /> : null}
        {key === 'whatsapp-assistant' ? <EssWhatsappAssistantPanel /> : null}
        {key === 'permissions' ? <EssPermissionsPanel /> : null}

        {key === 'ewa' ? (
          ewaQuery.isLoading ? (
            <PayrollSkeleton />
          ) : ewaQuery.isError ? (
            <ErrorState message="Unable to load EWA eligibility." onRetry={() => void ewaQuery.refetch()} />
          ) : (
            <>
              <AppCard padding={18} style={styles.card}>
                <AppBadge label="Earned Wage Access" tone="violet" />
                <AppText variant="display" color={theme.brandPrimary} tabular>
                  {formatCurrency(ewaInfo.eligibleAmount)}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {ewaInfo.isEligible
                    ? 'Available accrued wage balance eligible for drawdown'
                    : 'No accrued EWA balance eligible for drawdown right now.'}
                </AppText>
                {ewaInfo.eligibleAmount > 0 ? (
                  <View style={styles.row3}>
                    {[0.25, 0.5, 0.75].map((pct) => {
                      const amt = Math.max(100, Math.floor((ewaInfo.eligibleAmount * pct) / 100) * 100);
                      const active = ewaInput === String(amt);
                      return (
                        <Pressable
                          key={pct}
                          onPress={() => setEwaInput(String(amt))}
                          style={[
                            styles.amtChip,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText
                            variant="captionSemiBold"
                            color={active ? theme.textOnBrand : theme.textPrimary}
                            tabular
                          >
                            {formatCurrency(amt)}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
                <TextInput
                  value={ewaInput}
                  onChangeText={setEwaInput}
                  placeholder="Enter drawdown amount (INR)"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="numeric"
                  autoCapitalize="none"
                  returnKeyType="done"
                  style={[
                    styles.input,
                    { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border },
                  ]}
                />
                {ewaError ? <AppText variant="caption" color={theme.danger}>{ewaError}</AppText> : null}
                <AppButton
                  label={ewaDrawdownMutation.isPending ? 'Submitting...' : 'Request Drawdown'}
                  variant="primary"
                  loading={ewaDrawdownMutation.isPending}
                  disabled={!ewaInfo.isEligible || !(Number(ewaInput) > 0)}
                  onPress={() => ewaDrawdownMutation.mutate(Number(ewaInput))}
                />
              </AppCard>

              {ewaInfo.requests.length > 0 ? (
                <GroupedSection header="Recent Drawdown Requests">
                  {ewaInfo.requests.map((req, idx) => (
                    <GroupedRow
                      key={asStr(req.id) || String(idx)}
                      title={formatCurrency(asNum(req.requestedAmountInr ?? req.amount, 0))}
                      subtitle={asStr(req.createdAt, 'Submitted').slice(0, 10)}
                      trailing={<AppBadge label={asStr(req.status, 'PENDING').toUpperCase()} tone={statusTone(req.status)} />}
                      isLast={idx === ewaInfo.requests.length - 1}
                    />
                  ))}
                </GroupedSection>
              ) : null}
            </>
          )
        ) : null}

        {key === 'smart-punch' ? <SmartPunchPanel /> : null}
        {key === 'field-ops' ? <EssFieldOpsPanel initialTab={initialTab} /> : null}
        {key === 'daily-report' ? <EssDailyReportPanel /> : null}
        {key === 'meetings' ? <EssMeetingsPanel /> : null}
        {key === 'notes' ? <EssNotesPanel /> : null}
        {key === 'files' ? <EssFilesPanel /> : null}
        {key === 'feedback' ? <EssFeedbackPanel /> : null}

        {key === 'notifications' ? <ReanimatedNotificationsCenter /> : null}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32, gap: 12 },
  card: { gap: 12 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row3: { flexDirection: 'row', gap: 8 },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  amtChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  input: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: FontFamily.regular,
    fontSize: 15,
  },
});
