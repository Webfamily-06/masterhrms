import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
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
import { EmptyState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifySuccess } from '@/utils/haptics';
import { isHrUser } from '@/utils/roles';

const TITLES: Record<string, string> = {
  'payroll-detail': 'Payroll Details',
  'payroll-history': 'Payroll History',
  'company-profile': 'Company Profile',
  'work-patterns': 'Work Patterns',
  'workday-schedule': 'Workday Schedule',
  'salary-rates': 'Salary Rates',
  'tax-rates': 'Tax Rates',
  'manage-admins': 'Manage Admins',
  'help-support': 'Help & Support',
  'notification-prefs': 'Notification Settings',
};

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
    a: 'You can request an early drawdown of accrued wages anytime from Payroll → EWA, automatically reconciled on payday.',
  },
  {
    q: 'How do I update my bank account or phone number?',
    a: 'Open Profile → Profile Change Requests to submit verified updates for HR approval.',
  },
];

/**
 * Talento Screens 27–35, 44–46, 82–107, 118–122
 */
export default function TalentoSectionScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const canAccessHr = isHrUser(user);

  const params = useLocalSearchParams<{
    section?: string;
    name?: string;
    role?: string;
    salary?: string;
    dept?: string;
  }>();
  const key = String(params.section || 'payroll-history');
  const title = TITLES[key] || 'Workspace Settings';

  // Payroll Detail interactive edit state (Screens 27–29)
  const baseSal = Number(params.salary || 75000);
  const [bonus, setBonus] = useState('4000');
  const [deduction, setDeduction] = useState('2500');
  const [savedFlag, setSavedFlag] = useState(false);

  // Company profile state (Screens 82–83)
  const [companyName, setCompanyName] = useState(tenant.name || 'Master HRMS');
  const [companyTimezone, setCompanyTimezone] = useState(tenant.timezone || 'Asia/Kolkata');

  // Workday schedule state (Screens 90–92)
  const [workdays, setWorkdays] = useState<Record<string, boolean>>({
    Monday: true,
    Tuesday: true,
    Wednesday: true,
    Thursday: true,
    Friday: true,
    Saturday: false,
    Sunday: false,
  });

  // Notification prefs state (Screen 107)
  const [notifPrefs, setNotifPrefs] = useState({
    attendance: true,
    leave: true,
    payroll: true,
    overtime: true,
    announcements: true,
  });

  // Help & Support state (Screens 118–122)
  const [helpTab, setHelpTab] = useState<'faq' | 'contact' | 'legal'>('faq');
  const [openFaq, setOpenFaq] = useState<number>(0);

  // Live API queries gated by active section
  const runsQuery = useQuery({
    queryKey: ['hr-payroll-runs'],
    queryFn: () => hrmsApi.getHrPayrollRuns(),
    enabled: key === 'payroll-history' && canAccessHr,
  });
  const payslipsQuery = useQuery({
    queryKey: ['ess-payslips'],
    queryFn: () => hrmsApi.getPayslips(),
    enabled: key === 'payroll-history',
  });
  const shiftsQuery = useQuery({
    queryKey: ['talento-work-patterns', canAccessHr],
    queryFn: () => (canAccessHr ? hrmsApi.getHrShifts() : hrmsApi.getMyAttendancePolicies()),
    enabled: key === 'work-patterns',
  });
  const employeesQuery = useQuery({
    queryKey: ['talento-admins'],
    queryFn: () => (canAccessHr ? hrmsApi.getHrEmployees() : hrmsApi.getDirectory()),
    enabled: key === 'manage-admins',
  });

  const netComputed = Math.max(0, baseSal + (Number(bonus) || 0) - (Number(deduction) || 0));

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title }} />
      <KeyboardAwareScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.scroll}>
        {/* ── PAYROLL DETAIL & EDIT (Screens 27–30) ── */}
        {key === 'payroll-detail' ? (
          <>
            <AppCard padding={16} style={styles.card}>
              <View style={styles.rowGap}>
                <TalentoAvatar name={String(params.name || 'Employee')} size={50} />
                <View style={styles.flex}>
                  <AppText variant="h3">{String(params.name || 'Employee')}</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {String(params.role || 'Employee')} · {String(params.dept || 'Operations')}
                  </AppText>
                </View>
                <AppBadge label="VERIFIED" tone="success" />
              </View>
              <View style={[styles.netBox, { backgroundColor: theme.bgBrandSoft }]}>
                <AppText variant="caption" color={theme.textSecondary}>
                  Net Payable Salary
                </AppText>
                <AppText variant="display" color={theme.brandPrimary} tabular>
                  {formatCurrency(netComputed)}
                </AppText>
              </View>
            </AppCard>

            <GroupedSection header="Salary Breakdown">
              <GroupedRow
                title="Base Monthly Salary"
                trailing={<AppText variant="bodySemiBold" tabular>{formatCurrency(baseSal)}</AppText>}
              />
              <GroupedRow>
                <AppText variant="captionSemiBold">Bonus / Allowance (INR)</AppText>
                <TextInput
                  value={bonus}
                  onChangeText={setBonus}
                  keyboardType="numeric"
                  autoCapitalize="none"
                  returnKeyType="next"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow isLast>
                <AppText variant="captionSemiBold">Tax & Statutory Deductions (INR)</AppText>
                <TextInput
                  value={deduction}
                  onChangeText={setDeduction}
                  keyboardType="numeric"
                  autoCapitalize="none"
                  returnKeyType="done"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
            </GroupedSection>

            {savedFlag ? <AppBadge label="Payroll breakdown updated" tone="success" /> : null}
            <AppButton
              label="Save Payroll Adjustments"
              variant="primary"
              onPress={() => {
                void notifySuccess();
                setSavedFlag(true);
              }}
            />
          </>
        ) : null}

        {/* ── PAYROLL HISTORY & SUMMARY (Screens 33–35, 44–46) ── */}
        {key === 'payroll-history' ? (
          runsQuery.isLoading || payslipsQuery.isLoading ? (
            <LoadingState message="Loading payroll history..." />
          ) : (() => {
            const list = canAccessHr && (runsQuery.data || []).length > 0 ? runsQuery.data! : (payslipsQuery.data || []);
            if (list.length === 0) {
              return <EmptyState title="No Payroll History Yet" message="Completed payroll cycles and payslips will appear here." />;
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

        {/* ── COMPANY PROFILE (Screens 82–83) ── */}
        {key === 'company-profile' ? (
          <>
            <GroupedSection header="Organization Profile">
              <GroupedRow>
                <AppText variant="captionSemiBold">Company Name</AppText>
                <TextInput
                  value={companyName}
                  onChangeText={setCompanyName}
                  autoComplete="organization"
                  textContentType="organizationName"
                  autoCapitalize="words"
                  returnKeyType="next"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow>
                <AppText variant="captionSemiBold">Workspace Slug</AppText>
                <AppText variant="body" color={theme.textSecondary}>{tenant.slug || 'default'}.masterhrms.com</AppText>
              </GroupedRow>
              <GroupedRow isLast>
                <AppText variant="captionSemiBold">Default Timezone</AppText>
                <TextInput
                  value={companyTimezone}
                  onChangeText={setCompanyTimezone}
                  autoCapitalize="none"
                  returnKeyType="done"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
            </GroupedSection>
            {savedFlag ? <AppBadge label="Company preferences updated" tone="success" /> : null}
            <AppButton
              label="Save Company Profile"
              variant="primary"
              onPress={() => {
                void notifySuccess();
                setSavedFlag(true);
              }}
            />
          </>
        ) : null}

        {/* ── WORK PATTERNS (Screens 84–89) ── */}
        {key === 'work-patterns' ? (
          shiftsQuery.isLoading ? (
            <LoadingState message="Loading work patterns..." />
          ) : (shiftsQuery.data || []).length === 0 ? (
            <GroupedSection header="Default Work Patterns">
              <GroupedRow title="Regular Office Shift" subtitle="Mon–Fri · 09:30 AM – 06:30 PM" trailing={<AppBadge label="ACTIVE" tone="success" />} />
              <GroupedRow title="Flexible Hybrid Shift" subtitle="Mon–Fri · 10:00 AM – 07:00 PM" trailing={<AppBadge label="ACTIVE" tone="info" />} isLast />
            </GroupedSection>
          ) : (
            <GroupedSection header="Configured Work Patterns">
              {(shiftsQuery.data || []).map((sh, idx) => (
                <GroupedRow
                  key={asStr(sh.id) || String(idx)}
                  title={asStr(sh.name || sh.title, 'Work Pattern')}
                  subtitle={`${asStr(sh.startTime, '09:30')} – ${asStr(sh.endTime, '18:30')}`}
                  trailing={<AppBadge label={asStr(sh.status, 'ACTIVE').toUpperCase()} tone="success" />}
                  isLast={idx === (shiftsQuery.data || []).length - 1}
                />
              ))}
            </GroupedSection>
          )
        ) : null}

        {/* ── WORKDAY SCHEDULE (Screens 90–92) ── */}
        {key === 'workday-schedule' ? (
          <>
            <GroupedSection header="Weekly Working Days">
              {Object.entries(workdays).map(([day, enabled], idx, arr) => (
                <GroupedRow
                  key={day}
                  title={day}
                  subtitle={enabled ? '09:30 AM – 06:30 PM (8h)' : 'Weekly Off'}
                  trailing={
                    <Switch
                      value={enabled}
                      onValueChange={(val) => {
                        void notifySuccess();
                        setWorkdays((prev) => ({ ...prev, [day]: val }));
                      }}
                      trackColor={{ false: theme.border, true: theme.brandPrimary }}
                    />
                  }
                  isLast={idx === arr.length - 1}
                />
              ))}
            </GroupedSection>
          </>
        ) : null}

        {/* ── SALARY RATES (Screens 93–95) ── */}
        {key === 'salary-rates' ? (
          <GroupedSection header="Compensation Components">
            <GroupedRow title="Basic Salary" subtitle="50% of Gross CTC" trailing={<AppBadge label="EARNING" tone="success" />} />
            <GroupedRow title="House Rent Allowance (HRA)" subtitle="20% of Gross CTC" trailing={<AppBadge label="EARNING" tone="info" />} />
            <GroupedRow title="Overtime Hourly Multiplier" subtitle="1.5× standard hourly rate" trailing={<AppBadge label="OVERTIME" tone="brand" />} />
            <GroupedRow title="Special Allowance" subtitle="Remaining balance" trailing={<AppBadge label="EARNING" tone="info" />} isLast />
          </GroupedSection>
        ) : null}

        {/* ── TAX RATES (Screens 96–98) ── */}
        {key === 'tax-rates' ? (
          <GroupedSection header="Statutory & Tax Slabs">
            <GroupedRow title="Provident Fund (EPF)" subtitle="12% employee + 12% employer" trailing={<AppBadge label="STATUTORY" tone="brand" />} />
            <GroupedRow title="Professional Tax (PT)" subtitle="State slab auto-deduction" trailing={<AppBadge label="ACTIVE" tone="info" />} />
            <GroupedRow title="Income Tax (TDS)" subtitle="New & Old regime slab engine" trailing={<AppBadge label="AUTO" tone="success" />} isLast />
          </GroupedSection>
        ) : null}

        {/* ── MANAGE ADMINS (Screens 100–106) ── */}
        {key === 'manage-admins' ? (
          employeesQuery.isLoading ? (
            <LoadingState message="Loading workspace administrators..." />
          ) : (
            <GroupedSection header="Workspace Administrators">
              {(employeesQuery.data || []).slice(0, 10).map((emp, idx) => (
                <GroupedRow
                  key={asStr(emp.id) || String(idx)}
                  title={asStr(emp.fullName) || `${asStr(emp.firstName)} ${asStr(emp.lastName)}`.trim() || 'Admin'}
                  subtitle={asStr(emp.email, 'Workspace Admin')}
                  leading={<TalentoAvatar name={asStr(emp.fullName || emp.firstName, 'AD')} index={idx} size={36} />}
                  trailing={<AppBadge label={idx === 0 ? 'OWNER' : 'HR ADMIN'} tone="brand" />}
                  isLast={idx === Math.min((employeesQuery.data || []).length, 10) - 1}
                />
              ))}
            </GroupedSection>
          )
        ) : null}

        {/* ── NOTIFICATION SETTINGS (Screen 107) ── */}
        {key === 'notification-prefs' ? (
          <GroupedSection header="Push & Email Alerts">
            {(
              [
                ['attendance', 'Attendance & Shift Reminders', 'Clock-in reminders and late alerts'],
                ['leave', 'Leave Approvals & Updates', 'Instant status alerts on leave requests'],
                ['payroll', 'Payslip & EWA Alerts', 'Notify when monthly payslips publish'],
                ['overtime', 'Overtime Requests', 'Approval updates on overtime entries'],
                ['announcements', 'Company Broadcasts', 'HR announcements and policy notices'],
              ] as const
            ).map(([k, lbl, sub], idx, arr) => (
              <GroupedRow
                key={k}
                title={lbl}
                subtitle={sub}
                trailing={
                  <Switch
                    value={notifPrefs[k]}
                    onValueChange={(val) => setNotifPrefs((p) => ({ ...p, [k]: val }))}
                    trackColor={{ false: theme.border, true: theme.brandPrimary }}
                  />
                }
                isLast={idx === arr.length - 1}
              />
            ))}
          </GroupedSection>
        ) : null}

        {/* ── HELP & SUPPORT / FAQ / LEGAL (Screens 118–122) ── */}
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
    fontSize: 15,
  },
});
