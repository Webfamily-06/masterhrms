import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Award,
  Bell,
  BookOpen,
  Briefcase,
  Camera,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Laptop,
  LifeBuoy,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Receipt,
  ShieldAlert,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore, WorkerLanguage } from '@/store/app-store';
import { Radius } from '@/theme/tokens';

const MODULE_META: Record<string, { title: string; subtitle: string }> = {
  'smart-punch': { title: 'Smart Selfie & Field Punch', subtitle: 'GPS Verification · Field Visit' },
  timesheet: { title: 'Timesheet & Regularization', subtitle: 'Attendance Logs & Work Hours' },
  leave: { title: 'Leave Management', subtitle: 'Balances · Apply Leave · History' },
  payroll: { title: 'Payroll & Payslips', subtitle: 'Net Pay · Payslips · Earnings' },
  ewa: { title: 'Earned Wage Access (EWA)', subtitle: 'Accrued Salary & Drawdown Requests' },
  expenses: { title: 'Expenses & Requests', subtitle: 'Claims & Reimbursement Requests' },
  performance: { title: 'Performance & OKRs', subtitle: 'Goals & Milestone Progress' },
  training: { title: 'Training & LMS', subtitle: 'Assigned Courses & Completions' },
  documents: { title: 'Documents & Contracts', subtitle: 'HR Vault & Policy Records' },
  assets: { title: 'My Assets', subtitle: 'Assigned Equipment & Tags' },
  people: { title: 'People & Org Directory', subtitle: 'Colleagues & Contact Details' },
  support: { title: 'Helpdesk & POSH', subtitle: 'IT/HR Tickets & Safe Workplace' },
  lifecycle: { title: 'Career & Lifecycle', subtitle: 'Milestones & HR Requests' },
  recruitment: { title: 'Internal Careers & Referrals', subtitle: 'Referrals & HR Inquiries' },
  notifications: { title: 'Notifications Center', subtitle: 'Workspace Alerts & Updates' },
  vernacular: { title: 'Worker Mode (6 Languages)', subtitle: 'Multilingual Frontline ESS Interface' },
};

function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function asNum(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return fallback;
}

function formatCurrency(amount: number): string {
  return `₹ ${Math.round(amount).toLocaleString('en-IN')}`;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function EssModuleScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { module } = useLocalSearchParams<{ module: string }>();
  const key = String(module || 'leave');
  const meta = MODULE_META[key] || { title: 'Employee Service', subtitle: 'Master HRMS ESS' };

  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const setShiftState = useAppStore((s) => s.setShiftState);

  // Payroll state
  const [salaryVisible, setSalaryVisible] = useState(false);

  // Leave form state
  const [selectedLeaveTypeId, setSelectedLeaveTypeId] = useState<string>('');
  const [startDate, setStartDate] = useState(todayIsoDate);
  const [endDate, setEndDate] = useState(todayIsoDate);
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveFeedback, setLeaveFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // EWA form state
  const [ewaInput, setEwaInput] = useState('');
  const [ewaFeedback, setEwaFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Smart punch state
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState('Acquire GPS coordinates before punching');
  const [punchFeedback, setPunchFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Vernacular status
  const [langFeedback, setLangFeedback] = useState<string | null>(null);

  // Ticket / request state
  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketFeedback, setTicketFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Queries gated by active module
  const leaveBalanceQuery = useQuery({
    queryKey: ['ess-leave-balance'],
    queryFn: () => hrmsApi.getLeaveBalance(),
    enabled: key === 'leave',
  });

  const leaveCatalogQuery = useQuery({
    queryKey: ['ess-leave-catalog'],
    queryFn: () => hrmsApi.getLeaveCatalog(),
    enabled: key === 'leave',
  });

  const payslipsQuery = useQuery({
    queryKey: ['ess-payslips'],
    queryFn: () => hrmsApi.getPayslips(),
    enabled: key === 'payroll',
  });

  const ewaQuery = useQuery({
    queryKey: ['ess-ewa'],
    queryFn: () => hrmsApi.getMyEwa(),
    enabled: key === 'ewa',
  });

  const directoryQuery = useQuery({
    queryKey: ['ess-directory'],
    queryFn: () => hrmsApi.getDirectory(),
    enabled: key === 'people',
  });

  const attendanceQuery = useQuery({
    queryKey: ['ess-timesheet'],
    queryFn: () => hrmsApi.getAttendanceRecords(),
    enabled: key === 'timesheet',
  });

  const assetsQuery = useQuery({
    queryKey: ['ess-assets'],
    queryFn: () => hrmsApi.getAssets(),
    enabled: key === 'assets',
  });

  const documentsQuery = useQuery({
    queryKey: ['ess-documents'],
    queryFn: () => hrmsApi.getDocuments(),
    enabled: key === 'documents',
  });

  const goalsQuery = useQuery({
    queryKey: ['ess-goals'],
    queryFn: () => hrmsApi.getGoals(),
    enabled: key === 'performance',
  });

  const trainingsQuery = useQuery({
    queryKey: ['ess-trainings'],
    queryFn: () => hrmsApi.getTrainings(),
    enabled: key === 'training',
  });

  const notificationsQuery = useQuery({
    queryKey: ['ess-notifications'],
    queryFn: () => hrmsApi.getNotifications(),
    enabled: key === 'notifications',
  });

  const isTicketBacked = ['support', 'expenses', 'lifecycle', 'recruitment'].includes(key);
  const ticketsQuery = useQuery({
    queryKey: ['ess-tickets'],
    queryFn: () => hrmsApi.getTickets(),
    enabled: isTicketBacked,
  });

  // Normalized Leave Balances & Types
  const leaveBalances = useMemo(() => {
    const raw = leaveBalanceQuery.data;
    if (Array.isArray(raw)) return raw as Record<string, unknown>[];
    if (raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).balances)) {
      return (raw as Record<string, unknown>).balances as Record<string, unknown>[];
    }
    return [];
  }, [leaveBalanceQuery.data]);

  const leaveTypes = useMemo(() => {
    const cat = leaveCatalogQuery.data;
    if (Array.isArray(cat)) return cat as Record<string, unknown>[];
    if (cat && typeof cat === 'object') {
      const obj = cat as Record<string, unknown>;
      if (Array.isArray(obj.leaveTypes)) return obj.leaveTypes as Record<string, unknown>[];
      if (Array.isArray(obj.types)) return obj.types as Record<string, unknown>[];
    }
    return leaveBalances;
  }, [leaveCatalogQuery.data, leaveBalances]);

  useEffect(() => {
    if (key === 'leave' && !selectedLeaveTypeId && leaveTypes.length > 0) {
      const firstId = asStr(leaveTypes[0].id) || asStr(leaveTypes[0].leaveTypeId);
      if (firstId) setSelectedLeaveTypeId(firstId);
    }
  }, [key, selectedLeaveTypeId, leaveTypes]);

  const applyLeaveMutation = useMutation({
    mutationFn: () =>
      hrmsApi.applyLeave({
        leaveTypeId: selectedLeaveTypeId,
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        reason: leaveReason.trim(),
      }),
    onSuccess: async () => {
      setLeaveReason('');
      setLeaveFeedback({ ok: true, msg: 'Leave request submitted to HRMS.' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-leave-balance'] }),
        queryClient.invalidateQueries({ queryKey: ['me-leaves'] }),
      ]);
    },
    onError: (err: unknown) => {
      setLeaveFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Unable to submit leave application.',
      });
    },
  });

  // Normalized EWA data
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
      setEwaFeedback({ ok: true, msg: 'Drawdown request submitted for processing.' });
      await queryClient.invalidateQueries({ queryKey: ['ess-ewa'] });
    },
    onError: (err: unknown) => {
      setEwaFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Unable to process EWA drawdown.',
      });
    },
  });

  // Smart Punch handlers
  const handleAcquireGps = async () => {
    setPunchFeedback(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsStatus('Location permission denied');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = Number(loc.coords.latitude.toFixed(4));
      const lng = Number(loc.coords.longitude.toFixed(4));
      setCoords({ lat, lng });
      setGpsStatus(`GPS Locked: ${lat}, ${lng}`);
    } catch {
      setGpsStatus('Unable to read GPS coordinates');
    }
  };

  const smartPunchMutation = useMutation({
    mutationFn: (captureMode: 'selfie_mobile' | 'field_gps') =>
      hrmsApi.punchAttendance({
        punchType: 'check_in',
        captureMode,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
      }),
    onSuccess: async (_res, captureMode) => {
      setShiftState({
        checkedIn: true,
        checkInTime: new Date().toISOString(),
        checkOutTime: null,
        mode: captureMode === 'selfie_mobile' ? 'selfie_smart' : 'field_visit',
      });
      setPunchFeedback({
        ok: true,
        msg:
          captureMode === 'selfie_mobile'
            ? 'Smart Check-In synced with HRMS.'
            : 'Field Visit check-in synced with HRMS.',
      });
      await queryClient.invalidateQueries({ queryKey: ['me-attendance-records'] });
    },
    onError: (err: unknown) => {
      setPunchFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Unable to record attendance punch.',
      });
    },
  });

  // Ticket creation mutation
  const createTicketMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createTicket(
        `[${key.toUpperCase()}] ${ticketTitle.trim()}`,
        ticketDesc.trim() || ticketTitle.trim()
      ),
    onSuccess: async () => {
      setTicketTitle('');
      setTicketDesc('');
      setTicketFeedback({ ok: true, msg: 'Request logged in HR/IT Helpdesk.' });
      await queryClient.invalidateQueries({ queryKey: ['ess-tickets'] });
    },
    onError: (err: unknown) => {
      setTicketFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Unable to create ticket.',
      });
    },
  });

  const handleLanguageSelect = async (code: WorkerLanguage) => {
    setLangFeedback(null);
    await setLanguage(code);
    try {
      await hrmsApi.updateLanguagePreference(code);
      setLangFeedback(`Saved preference (${code.toUpperCase()})`);
    } catch (err: unknown) {
      setLangFeedback(
        err instanceof Error ? err.message : 'Updated locally; failed to sync to server.'
      );
    }
  };

  const payslips = useMemo(
    () => (Array.isArray(payslipsQuery.data) ? payslipsQuery.data : []),
    [payslipsQuery.data]
  );
  const latestPayslip = payslips[0] || null;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <ScreenHeader title={meta.title} subtitle={meta.subtitle} />

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* ── LEAVE HUB ── */}
        {key === 'leave' ? (
          <>
            {leaveBalanceQuery.isLoading ? (
              <LoadingState message="Loading leave balances..." />
            ) : leaveBalanceQuery.isError ? (
              <ErrorState
                message={
                  leaveBalanceQuery.error instanceof Error
                    ? leaveBalanceQuery.error.message
                    : 'Unable to load leave balances.'
                }
                onRetry={() => void leaveBalanceQuery.refetch()}
              />
            ) : leaveBalances.length === 0 ? (
              <EmptyState
                title="No Leave Balances Allocated"
                message="Your leave policy quotas have not been allocated yet."
              />
            ) : (
              <View style={styles.balanceWrap}>
                {leaveBalances.map((item, idx) => {
                  const lbl = asStr(item.name) || asStr(item.leaveTypeName) || asStr(item.code, 'Leave');
                  const avail = asNum(item.available ?? item.remaining ?? item.balance, 0);
                  const accent = idx % 3 === 0 ? theme.brandPrimary : idx % 3 === 1 ? theme.accentInfo : theme.success;
                  return (
                    <AppCard key={asStr(item.id) || String(idx)} padding={14} style={styles.stat3}>
                      <AppText variant="h1" color={accent} tabular>
                        {avail}
                      </AppText>
                      <AppText variant="captionSemiBold" color={theme.textSecondary} numberOfLines={1}>
                        {lbl}
                      </AppText>
                    </AppCard>
                  );
                })}
              </View>
            )}

            <AppCard padding={16} style={styles.card}>
              <AppText variant="cardTitle">Apply for Leave</AppText>
              {leaveTypes.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {leaveTypes.map((lt, idx) => {
                    const ltId = asStr(lt.id) || asStr(lt.leaveTypeId) || String(idx);
                    const ltName = asStr(lt.name) || asStr(lt.leaveTypeName) || asStr(lt.code, 'Leave');
                    const active = selectedLeaveTypeId === ltId;
                    return (
                      <Pressable
                        key={ltId}
                        onPress={() => setSelectedLeaveTypeId(ltId)}
                        style={[
                          styles.chipBtn,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? '#FFFFFF' : theme.textSecondary}>
                          {ltName}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}
              <View style={styles.rowGap}>
                <TextInput
                  value={startDate}
                  onChangeText={setStartDate}
                  placeholder="Start YYYY-MM-DD"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
                <TextInput
                  value={endDate}
                  onChangeText={setEndDate}
                  placeholder="End YYYY-MM-DD"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
              </View>
              <TextInput
                value={leaveReason}
                onChangeText={setLeaveReason}
                placeholder="Reason for leave request..."
                placeholderTextColor={theme.textMuted}
                multiline
                style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              {leaveFeedback ? (
                <AppBadge label={leaveFeedback.msg} tone={leaveFeedback.ok ? 'success' : 'danger'} />
              ) : null}
              <AppButton
                label={applyLeaveMutation.isPending ? 'Submitting...' : 'Submit Leave Request'}
                variant="primary"
                loading={applyLeaveMutation.isPending}
                disabled={!selectedLeaveTypeId || !leaveReason.trim()}
                onPress={() => {
                  setLeaveFeedback(null);
                  applyLeaveMutation.mutate();
                }}
              />
            </AppCard>
          </>
        ) : null}

        {/* ── PAYROLL & PAYSLIPS ── */}
        {key === 'payroll' ? (
          payslipsQuery.isLoading ? (
            <LoadingState message="Loading payroll records..." />
          ) : payslipsQuery.isError ? (
            <ErrorState
              message={payslipsQuery.error instanceof Error ? payslipsQuery.error.message : 'Unable to load payslips.'}
              onRetry={() => void payslipsQuery.refetch()}
            />
          ) : payslips.length === 0 ? (
            <EmptyState
              title="No Payslips Published"
              message="Your generated monthly payslips will appear here once processed by Payroll."
            />
          ) : (
            <>
              <AppCard padding={18} style={[styles.card, { backgroundColor: '#0F172A', borderColor: '#1E293B' }]}>
                <View style={styles.rowBetween}>
                  <AppText variant="micro" color="#94A3B8">
                    {(asStr(latestPayslip?.monthLabel) || asStr(latestPayslip?.period, 'LATEST PAYSLIP')).toUpperCase()}
                  </AppText>
                  <Pressable onPress={() => setSalaryVisible((v) => !v)} hitSlop={10}>
                    {salaryVisible ? <EyeOff size={18} color="#FFFFFF" /> : <Eye size={18} color="#FFFFFF" />}
                  </Pressable>
                </View>
                <AppText variant="display" color="#FFFFFF" tabular>
                  {salaryVisible
                    ? formatCurrency(asNum(latestPayslip?.netPay ?? latestPayslip?.netSalary, 0))
                    : '₹ ••,•••.••'}
                </AppText>
                <AppButton
                  label="Open Earned Wage Access (EWA)"
                  variant="info"
                  onPress={() => router.push('/ess/ewa')}
                  icon={<Wallet size={16} color="#FFFFFF" />}
                />
              </AppCard>

              {payslips.map((ps, idx) => {
                const net = asNum(ps.netPay ?? ps.netSalary, 0);
                const gross = asNum(ps.grossPay ?? ps.grossSalary ?? ps.gross, 0);
                const label =
                  asStr(ps.monthLabel) ||
                  asStr(ps.period) ||
                  (ps.periodMonth && ps.periodYear ? `${ps.periodMonth}/${ps.periodYear}` : asStr(ps.month, 'Payslip'));
                const status = asStr(ps.status, 'ISSUED').toUpperCase();
                return (
                  <AppCard key={asStr(ps.id) || String(idx)} padding={14} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <View style={styles.rowGap}>
                        <CreditCard size={18} color={theme.brandPrimary} />
                        <AppText variant="cardTitle">{label}</AppText>
                      </View>
                      <AppBadge label={status} tone="success" />
                    </View>
                    <View style={styles.rowBetween}>
                      <AppText variant="caption" color={theme.textSecondary}>
                        Gross: {salaryVisible ? formatCurrency(gross) : '₹ ••,•••'}
                      </AppText>
                      <AppText variant="bodySemiBold" color={theme.accentInfo} tabular>
                        Net: {salaryVisible ? formatCurrency(net) : '₹ ••,•••'}
                      </AppText>
                    </View>
                  </AppCard>
                );
              })}
            </>
          )
        ) : null}

        {/* ── EARNED WAGE ACCESS (EWA) ── */}
        {key === 'ewa' ? (
          ewaQuery.isLoading ? (
            <LoadingState message="Checking accrued EWA eligibility..." />
          ) : ewaQuery.isError ? (
            <ErrorState
              message={ewaQuery.error instanceof Error ? ewaQuery.error.message : 'Unable to load EWA eligibility.'}
              onRetry={() => void ewaQuery.refetch()}
            />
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
                          <AppText variant="captionSemiBold" color={active ? '#FFFFFF' : theme.textPrimary} tabular>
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
                  keyboardType="numeric"
                  placeholder="Enter drawdown amount..."
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
                {ewaFeedback ? (
                  <AppBadge label={ewaFeedback.msg} tone={ewaFeedback.ok ? 'success' : 'danger'} />
                ) : null}
                <AppButton
                  label={ewaDrawdownMutation.isPending ? 'Submitting...' : 'Request Drawdown'}
                  variant="primary"
                  loading={ewaDrawdownMutation.isPending}
                  disabled={!ewaInfo.isEligible || asNum(ewaInput, 0) <= 0 || asNum(ewaInput, 0) > ewaInfo.eligibleAmount}
                  onPress={() => {
                    setEwaFeedback(null);
                    ewaDrawdownMutation.mutate(asNum(ewaInput, 0));
                  }}
                />
              </AppCard>
              {ewaInfo.requests.map((req, idx) => (
                <AppCard key={asStr(req.id) || String(idx)} padding={14} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <AppText variant="cardTitle" tabular>
                      {formatCurrency(asNum(req.requestedAmountInr ?? req.netDisbursedInr ?? req.amount, 0))}
                    </AppText>
                    <AppBadge label={asStr(req.status, 'PENDING').toUpperCase()} tone="info" />
                  </View>
                </AppCard>
              ))}
            </>
          )
        ) : null}

        {/* ── SMART SELFIE & FIELD PUNCH ── */}
        {key === 'smart-punch' ? (
          <AppCard padding={18} style={styles.card}>
            <View style={[styles.cameraBox, { backgroundColor: theme.bgInfoSoft, borderColor: theme.accentInfo }]}>
              <Camera size={40} color={theme.accentInfo} />
              <AppText variant="cardTitle">Smart Field & Mobile Punch</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {gpsStatus}
              </AppText>
            </View>
            <AppButton
              label="Acquire Live GPS"
              variant="soft"
              onPress={() => void handleAcquireGps()}
              icon={<MapPin size={16} color={theme.brandPrimary} />}
            />
            {punchFeedback ? (
              <AppBadge label={punchFeedback.msg} tone={punchFeedback.ok ? 'success' : 'danger'} />
            ) : null}
            <AppButton
              label={smartPunchMutation.isPending ? 'Recording...' : 'Record Smart Punch'}
              variant="primary"
              loading={smartPunchMutation.isPending}
              onPress={() => {
                setPunchFeedback(null);
                smartPunchMutation.mutate('selfie_mobile');
              }}
            />
            <AppButton
              label="Record Field Visit Check-In"
              variant="info"
              loading={smartPunchMutation.isPending}
              onPress={() => {
                setPunchFeedback(null);
                smartPunchMutation.mutate('field_gps');
              }}
            />
          </AppCard>
        ) : null}

        {/* ── TIMESHEET & LOGS ── */}
        {key === 'timesheet' ? (
          attendanceQuery.isLoading ? (
            <LoadingState message="Loading attendance logs..." />
          ) : attendanceQuery.isError ? (
            <ErrorState
              message={attendanceQuery.error instanceof Error ? attendanceQuery.error.message : 'Unable to load timesheet.'}
              onRetry={() => void attendanceQuery.refetch()}
            />
          ) : (attendanceQuery.data || []).length === 0 ? (
            <EmptyState title="No Timesheet Entries" message="Your attendance logs appear here once recorded." />
          ) : (
            (attendanceQuery.data || []).map((row, idx) => (
              <AppCard key={asStr(row.id) || String(idx)} padding={14} style={styles.card}>
                <View style={styles.rowBetween}>
                  <AppText variant="cardTitle">{asStr(row.date) || asStr(row.workDate, 'Attendance Day')}</AppText>
                  <AppBadge label={asStr(row.status, 'RECORDED').toUpperCase()} tone="info" />
                </View>
                <AppText variant="caption" color={theme.textSecondary} tabular>
                  In: {asStr(row.checkInTime) || (row.checkIn ? new Date(String(row.checkIn)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--')} · Out: {asStr(row.checkOutTime) || (row.checkOut ? new Date(String(row.checkOut)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--')}
                </AppText>
              </AppCard>
            ))
          )
        ) : null}

        {/* ── PEOPLE, ORG DIRECTORY ── */}
        {key === 'people' ? (
          directoryQuery.isLoading ? (
            <LoadingState message="Loading organization directory..." />
          ) : directoryQuery.isError ? (
            <ErrorState
              message={directoryQuery.error instanceof Error ? directoryQuery.error.message : 'Unable to load directory.'}
              onRetry={() => void directoryQuery.refetch()}
            />
          ) : (directoryQuery.data || []).length === 0 ? (
            <EmptyState title="Directory Empty" message="No colleagues found in your tenant directory." />
          ) : (
            (directoryQuery.data || []).map((col, idx) => {
              const name =
                [asStr(col.firstName), asStr(col.lastName)].filter(Boolean).join(' ') ||
                asStr(col.name) ||
                asStr(col.fullName, 'Employee');
              const desigObj = (col.designation && typeof col.designation === 'object' ? col.designation : null) as Record<string, unknown> | null;
              const deptObj = (col.department && typeof col.department === 'object' ? col.department : null) as Record<string, unknown> | null;
              const role = asStr(desigObj?.name) || asStr(col.designation) || asStr(col.role, 'Member');
              const dept = asStr(deptObj?.name) || asStr(col.department, '');
              const email = asStr(col.email);
              const phone = asStr(col.phone);
              const status = asStr(col.status, 'Active');
              return (
                <AppCard key={asStr(col.id) || String(idx)} padding={14} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <AppText variant="cardTitle">{name}</AppText>
                      <AppText variant="caption" color={theme.textSecondary}>
                        {dept ? `${role} · ${dept}` : role}
                      </AppText>
                    </View>
                    <AppBadge label={status} tone={status.toLowerCase() === 'active' ? 'success' : 'info'} />
                  </View>
                  <View style={styles.rowGap}>
                    {email ? <AppBadge label={email} tone="neutral" /> : null}
                    <Pressable onPress={() => router.push('/apps/chat')} style={[styles.miniIconBtn, { backgroundColor: theme.bgInfoSoft }]}>
                      <MessageSquare size={15} color={theme.accentInfo} />
                    </Pressable>
                    {phone ? (
                      <Pressable onPress={() => void Linking.openURL(`tel:${phone}`)} style={[styles.miniIconBtn, { backgroundColor: theme.bgBrandSoft }]}>
                        <Phone size={15} color={theme.brandPrimary} />
                      </Pressable>
                    ) : null}
                    {email ? (
                      <Pressable onPress={() => void Linking.openURL(`mailto:${email}`)} style={[styles.miniIconBtn, { backgroundColor: theme.bgSuccessSoft }]}>
                        <Mail size={15} color={theme.success} />
                      </Pressable>
                    ) : null}
                  </View>
                </AppCard>
              );
            })
          )
        ) : null}

        {/* ── WORKER MODE 6 LANGUAGES ── */}
        {key === 'vernacular' ? (
          <AppCard padding={16} style={styles.card}>
            <View style={styles.rowGap}>
              <Globe size={20} color={theme.success} />
              <AppText variant="cardTitle">Select Preferred Language</AppText>
            </View>
            {langFeedback ? <AppBadge label={langFeedback} tone="info" /> : null}
            {(
              [
                ['en', 'English (Default)'],
                ['ta', 'தமிழ் (Tamil)'],
                ['hi', 'हिन्दी (Hindi)'],
                ['te', 'తెలుగు (Telugu)'],
                ['kn', 'ಕನ್ನಡ (Kannada)'],
                ['mr', 'मराठी (Marathi)'],
              ] as [WorkerLanguage, string][]
            ).map(([code, label]) => (
              <Pressable
                key={code}
                onPress={() => void handleLanguageSelect(code)}
                style={[
                  styles.langRow,
                  {
                    backgroundColor: language === code ? theme.bgSuccessSoft : theme.bgCanvas,
                    borderColor: language === code ? theme.success : theme.border,
                  },
                ]}
              >
                <AppText variant="bodySemiBold" color={language === code ? theme.success : theme.textPrimary}>
                  {label}
                </AppText>
                {language === code ? <CheckCircle2 size={18} color={theme.success} /> : null}
              </Pressable>
            ))}
          </AppCard>
        ) : null}

        {/* ── ASSETS / DOCUMENTS / GOALS / TRAINING / NOTIFICATIONS ── */}
        {key === 'assets' ? renderCollection(assetsQuery, 'No Assigned Assets', 'Equipment assigned to you by IT appears here.', Laptop, theme.accentInfo, (r) => {
          const assetObj = (r.asset && typeof r.asset === 'object' ? r.asset : null) as Record<string, unknown> | null;
          return {
            title: asStr(assetObj?.name) || asStr(r.name) || asStr(r.assetName, 'Assigned Asset'),
            sub: asStr(assetObj?.assetCode) || asStr(r.assetTag) || asStr(r.serialNumber, 'Asset Record'),
            badge: asStr(r.status, 'ASSIGNED'),
          };
        }) : null}
        {key === 'documents' ? renderCollection(documentsQuery, 'No Documents Found', 'HR letters and policy documents appear here.', FileText, theme.brandPrimary, (r) => ({ title: asStr(r.title) || asStr(r.name, 'Document'), sub: asStr(r.category) || asStr(r.documentType, 'HR Vault'), badge: asStr(r.status, 'AVAILABLE') })) : null}
        {key === 'performance' ? renderCollection(goalsQuery, 'No Goals Assigned', 'Active cycle OKRs and goals appear here.', Target, theme.brandPrimary, (r) => ({ title: asStr(r.title) || asStr(r.name, 'Performance Goal'), sub: `Progress: ${asNum(r.progress, 0)}%`, badge: asStr(r.status, 'ACTIVE') })) : null}
        {key === 'training' ? renderCollection(trainingsQuery, 'No Assigned Courses', 'Enrolled LMS courses and certifications appear here.', BookOpen, theme.accentInfo, (r) => {
          const courseObj = (r.course && typeof r.course === 'object' ? r.course : null) as Record<string, unknown> | null;
          return {
            title: asStr(courseObj?.title) || asStr(r.title) || asStr(r.courseName, 'Training Module'),
            sub: asStr(courseObj?.category) || asStr(r.category, 'Learning'),
            badge: asStr(r.status, 'ENROLLED'),
          };
        }) : null}
        {key === 'notifications' ? renderCollection(notificationsQuery, 'All Caught Up', 'No unread or archived workspace alerts.', Bell, theme.brandPrimary, (r) => ({ title: asStr(r.title, 'Notification'), sub: asStr(r.message) || asStr(r.body, ''), badge: asStr(r.type) || asStr(r.module, 'ALERT') })) : null}

        {/* ── TICKET-BACKED ESS MODULES (SUPPORT, EXPENSES, LIFECYCLE, RECRUITMENT) ── */}
        {isTicketBacked ? (
          <>
            <AppCard padding={16} style={styles.card}>
              <View style={styles.rowGap}>
                {key === 'expenses' ? (
                  <Receipt size={20} color={theme.warning} />
                ) : key === 'recruitment' ? (
                  <Briefcase size={20} color={theme.warning} />
                ) : key === 'lifecycle' ? (
                  <Award size={20} color={theme.success} />
                ) : (
                  <LifeBuoy size={20} color={theme.danger} />
                )}
                <AppText variant="cardTitle">Submit {meta.title} Request</AppText>
              </View>

              {key === 'support' ? (
                <View style={[styles.poshBox, { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger }]}>
                  <ShieldAlert size={18} color={theme.danger} />
                  <AppText variant="captionSemiBold" color={theme.danger} style={styles.flex}>
                    Confidential POSH & HR Grievance Channel
                  </AppText>
                </View>
              ) : null}

              <TextInput
                value={ticketTitle}
                onChangeText={setTicketTitle}
                placeholder="Subject..."
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={ticketDesc}
                onChangeText={setTicketDesc}
                placeholder="Describe details or reference info..."
                placeholderTextColor={theme.textMuted}
                multiline
                style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              {ticketFeedback ? (
                <AppBadge label={ticketFeedback.msg} tone={ticketFeedback.ok ? 'success' : 'danger'} />
              ) : null}
              <AppButton
                label={createTicketMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
                variant="primary"
                loading={createTicketMutation.isPending}
                disabled={!ticketTitle.trim()}
                onPress={() => {
                  setTicketFeedback(null);
                  createTicketMutation.mutate();
                }}
                icon={<Sparkles size={16} color="#FFFFFF" />}
              />
            </AppCard>

            {ticketsQuery.isLoading ? (
              <LoadingState message="Loading submitted tickets..." />
            ) : ticketsQuery.isError ? (
              <ErrorState
                message={ticketsQuery.error instanceof Error ? ticketsQuery.error.message : 'Unable to load tickets.'}
                onRetry={() => void ticketsQuery.refetch()}
              />
            ) : (ticketsQuery.data || []).length === 0 ? (
              <EmptyState title="No Tickets Found" message="Submitted HR and IT requests appear here." />
            ) : (
              (ticketsQuery.data || []).map((tk, idx) => (
                <AppCard key={asStr(tk.id) || String(idx)} padding={14} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <AppText variant="cardTitle" style={styles.flex}>
                      {asStr(tk.subject) || asStr(tk.title, 'Support Ticket')}
                    </AppText>
                    <AppBadge label={asStr(tk.status, 'OPEN').toUpperCase()} tone="info" />
                  </View>
                  {asStr(tk.description) ? (
                    <AppText variant="caption" color={theme.textSecondary}>
                      {asStr(tk.description)}
                    </AppText>
                  ) : null}
                </AppCard>
              ))
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function renderCollection(
  query: {
    data?: Record<string, unknown>[];
    isLoading: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => Promise<unknown>;
  },
  emptyTitle: string,
  emptyMsg: string,
  Icon: React.ComponentType<{ size?: number; color?: string }>,
  iconColor: string,
  mapRow: (row: Record<string, unknown>) => { title: string; sub: string; badge: string }
) {
  if (query.isLoading) return <LoadingState />;
  if (query.isError) {
    return (
      <ErrorState
        message={query.error instanceof Error ? query.error.message : 'Unable to fetch records.'}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const items = query.data || [];
  if (items.length === 0) {
    return <EmptyState title={emptyTitle} message={emptyMsg} />;
  }
  return (
    <>
      {items.map((row, idx) => {
        const mapped = mapRow(row);
        return (
          <AppCard key={asStr(row.id) || String(idx)} padding={14} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={[styles.rowGap, styles.flex]}>
                <Icon size={18} color={iconColor} />
                <AppText variant="cardTitle" style={styles.flex}>
                  {mapped.title}
                </AppText>
              </View>
              <AppBadge label={mapped.badge.toUpperCase()} tone="info" />
            </View>
            {mapped.sub ? (
              <AppText variant="caption" color="#64748B">
                {mapped.sub}
              </AppText>
            ) : null}
          </AppCard>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  card: { gap: 12 },
  balanceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  row3: { flexDirection: 'row', gap: 10 },
  stat3: { flex: 1, minWidth: 96, alignItems: 'center', gap: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipRow: { gap: 8 },
  chipBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  textArea: {
    minHeight: 88,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  amtChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  cameraBox: {
    height: 164,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  miniIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    minHeight: 52,
  },
  poshBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  input: {
    height: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
});
