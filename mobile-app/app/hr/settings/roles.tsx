import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, RefreshControl, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Color, Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  HatchedBar,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskSettingRow,
  PaydeskStatusPill,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { PayrollSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { DarkTheme, FontFamily, LightTheme, Radius, Spacing } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

interface RoleSpec {
  key: 'owner' | 'payroll_admin' | 'approver' | 'hr' | 'viewer';
  name: string;
  badge: string;
  tone: PaydeskStatusTone;
  icon: AppSymbolName;
  summary: string;
  twoFaRequired: boolean;
  permissions: {
    prepareRuns: boolean;
    approvePayouts: boolean;
    editBankAccounts: boolean;
    viewSalaries: boolean;
    manageGuardrails: boolean;
  };
}

const ROLE_MATRIX: RoleSpec[] = [
  {
    key: 'owner',
    name: 'Owner',
    badge: 'FULL ACCESS',
    tone: 'ready',
    icon: 'shield.checkmark',
    summary: 'Unrestricted org governance, treasury accounts, guardrails & final release',
    twoFaRequired: true,
    permissions: {
      prepareRuns: true,
      approvePayouts: true,
      editBankAccounts: true,
      viewSalaries: true,
      manageGuardrails: true,
    },
  },
  {
    key: 'payroll_admin',
    name: 'Payroll Admin',
    badge: 'RUN & EDIT',
    tone: 'pending',
    icon: 'slider.horizontal.3',
    summary: 'Prepare monthly/off-cycle runs, variable pay, statutory filings & payslips',
    twoFaRequired: true,
    permissions: {
      prepareRuns: true,
      approvePayouts: false,
      editBankAccounts: true,
      viewSalaries: true,
      manageGuardrails: false,
    },
  },
  {
    key: 'approver',
    name: 'Approver',
    badge: 'SIGN-OFF',
    tone: 'warning',
    icon: 'person.check',
    summary: 'Review MoM variance bridge, sign off high-value runs & authorize payout release',
    twoFaRequired: true,
    permissions: {
      prepareRuns: false,
      approvePayouts: true,
      editBankAccounts: false,
      viewSalaries: true,
      manageGuardrails: false,
    },
  },
  {
    key: 'hr',
    name: 'HR',
    badge: 'PEOPLE ONLY',
    tone: 'neutral',
    icon: 'person.2',
    summary: 'Manage employee directory, attendance, leave & onboarding without bank release',
    twoFaRequired: true,
    permissions: {
      prepareRuns: true,
      approvePayouts: false,
      editBankAccounts: false,
      viewSalaries: false,
      manageGuardrails: false,
    },
  },
  {
    key: 'viewer',
    name: 'Viewer',
    badge: 'READ ONLY',
    tone: 'neutral',
    icon: 'eye',
    summary: 'Inspect aggregated labor cost reports, GL summaries & compliance audit trails',
    twoFaRequired: false,
    permissions: {
      prepareRuns: false,
      approvePayouts: false,
      editBankAccounts: false,
      viewSalaries: false,
      manageGuardrails: false,
    },
  },
];

const PERMISSION_LABELS: Array<{ key: keyof RoleSpec['permissions']; label: string }> = [
  { key: 'prepareRuns', label: 'Prepare Pay Runs & Variable Pay' },
  { key: 'approvePayouts', label: 'Approve Runs & Release Disbursements' },
  { key: 'editBankAccounts', label: 'Edit Treasury & Employee Bank Details' },
  { key: 'viewSalaries', label: 'View Individual Employee Salaries' },
  { key: 'manageGuardrails', label: 'Configure Roles & Approval Guardrails' },
];

const BANK_HOLD_PRESETS = [12, 24, 48, 72] as const;
const IDLE_TIMEOUT_PRESETS = [15, 30, 60] as const;

export default function RolesAndGuardrailsScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const svgPalette = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const [expandedRole, setExpandedRole] = useState<RoleSpec['key'] | null>('owner');
  const [dirty, setDirty] = useState(false);

  // 6 Security Policies
  const [require2faSignIn, setRequire2faSignIn] = useState(true);
  const [allowGoogleSso, setAllowGoogleSso] = useState(true);
  const [emailOwnerOnNewDevice, setEmailOwnerOnNewDevice] = useState(true);
  const [hideSalariesInScreenShare, setHideSalariesInScreenShare] = useState(false);
  const [allowApiKeys, setAllowApiKeys] = useState(false);
  const [idleLogoutMinutes, setIdleLogoutMinutes] = useState(30);

  // 3 IF / THEN Approval Guardrails
  const [dualThresholdInput, setDualThresholdInput] = useState('1000000');
  const [bankHoldHours, setBankHoldHours] = useState(24);
  const [offCycleRequiresOutsideFinance, setOffCycleRequiresOutsideFinance] = useState(true);

  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(
    null
  );

  const homeQuery = useQuery({
    queryKey: ['paydesk-payroll-home-meta'],
    queryFn: () => paydeskApi.getPayrollHome(),
    staleTime: 60_000,
  });

  const guardrailsQuery = useQuery({
    queryKey: ['paydesk-guardrails'],
    queryFn: () => paydeskApi.getApprovalGuardrails(),
    staleTime: 15_000,
  });

  useEffect(() => {
    if (!guardrailsQuery.data || dirty) return;
    const g = guardrailsQuery.data;
    if (typeof g.require2faSignIn === 'boolean') setRequire2faSignIn(g.require2faSignIn);
    if (typeof g.allowGoogleSso === 'boolean') setAllowGoogleSso(g.allowGoogleSso);
    if (typeof g.emailOwnerOnNewDevice === 'boolean') {
      setEmailOwnerOnNewDevice(g.emailOwnerOnNewDevice);
    }
    if (typeof g.hideSalariesInScreenShare === 'boolean') {
      setHideSalariesInScreenShare(g.hideSalariesInScreenShare);
    }
    if (typeof g.allowApiKeys === 'boolean') setAllowApiKeys(g.allowApiKeys);
    if (g.idleLogoutMinutes !== undefined) {
      setIdleLogoutMinutes(Math.max(0, asNum(g.idleLogoutMinutes, 30)));
    }
    if (g.requireTwoApproversAbove !== undefined) {
      setDualThresholdInput(String(asNum(g.requireTwoApproversAbove, 1000000)));
    }
    if (g.bankChangeHoldHours !== undefined) {
      setBankHoldHours(Math.max(0, asNum(g.bankChangeHoldHours, 24)));
    }
    if (typeof g.offCycleRequiresOutsideFinance === 'boolean') {
      setOffCycleRequiresOutsideFinance(g.offCycleRequiresOutsideFinance);
    }
  }, [dirty, guardrailsQuery.data]);

  const currency = asStr(homeQuery.data?.currency, 'INR');
  const dualThresholdVal = Math.max(
    0,
    Number(dualThresholdInput.replace(/[^0-9.]/g, '')) || 0
  );
  const idleLogoutEnabled = idleLogoutMinutes > 0;

  const complianceMetrics = useMemo(() => {
    const checks = [
      require2faSignIn,
      allowGoogleSso,
      emailOwnerOnNewDevice,
      idleLogoutEnabled,
      !allowApiKeys,
      hideSalariesInScreenShare,
      dualThresholdVal > 0,
      bankHoldHours >= 24,
      offCycleRequiresOutsideFinance,
    ];
    const passed = checks.filter(Boolean).length;
    const scorePct = Math.round((passed / checks.length) * 100);
    const twoFaCoveragePct = require2faSignIn ? 100 : 60;
    const protectedRoles = ROLE_MATRIX.filter((r) => require2faSignIn || r.twoFaRequired).length;
    return { passed, total: checks.length, scorePct, twoFaCoveragePct, protectedRoles };
  }, [
    allowApiKeys,
    allowGoogleSso,
    bankHoldHours,
    dualThresholdVal,
    emailOwnerOnNewDevice,
    hideSalariesInScreenShare,
    idleLogoutEnabled,
    offCycleRequiresOutsideFinance,
    require2faSignIn,
  ]);

  const saveMutation = useMutation({
    mutationFn: () =>
      paydeskApi.updateApprovalGuardrails({
        requireTwoApproversAbove: dualThresholdVal,
        bankChangeHoldHours: bankHoldHours,
        offCycleRequiresOutsideFinance,
        require2faSignIn,
        allowApiKeys,
        allowGoogleSso,
        idleLogoutMinutes,
        emailOwnerOnNewDevice,
        hideSalariesInScreenShare,
      }),
    onSuccess: async () => {
      notifySuccess();
      setDirty(false);
      setNotice({
        tone: 'success',
        text: 'Security policies and payroll approval guardrails saved for all workspace roles.',
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-guardrails'] });
    },
    onError: (err: unknown) => {
      notifyError();
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to save guardrails settings.',
      });
    },
  });

  const markDirty = () => {
    setDirty(true);
    setNotice(null);
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Roles & Guardrails', headerLargeTitleEnabled: false }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={guardrailsQuery.isRefetching}
            onRefresh={() => {
              setDirty(false);
              void guardrailsQuery.refetch();
            }}
            tintColor={theme.brandPrimary}
          />
        }
      >
        {notice ? <ExplainabilityNote tone={notice.tone} message={notice.text} /> : null}

        {guardrailsQuery.isLoading ? (
          <PayrollSkeleton />
        ) : guardrailsQuery.isError ? (
          <ErrorState
            message="Unable to load payroll roles and approval guardrails."
            onRetry={() => void guardrailsQuery.refetch()}
          />
        ) : (
          <>
            {/* 2FA Compliance & Security Posture Card */}
            <PaydeskSectionCard
              title="2FA Compliance & Access Posture"
              subtitle={`${complianceMetrics.protectedRoles} of ${ROLE_MATRIX.length} payroll roles protected by strong authentication`}
              icon="shield.checkmark"
              statusPill={{
                label: require2faSignIn ? '2FA ENFORCED' : 'PARTIAL 2FA',
                tone: require2faSignIn ? 'ready' : 'warning',
                pulse: require2faSignIn,
              }}
            >
              <View style={styles.complianceRow}>
                <View>
                  <AppText variant="display" color={theme.textPrimary} tabular>
                    {complianceMetrics.twoFaCoveragePct}%
                  </AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    2FA policy coverage · {complianceMetrics.passed}/{complianceMetrics.total} controls active
                  </AppText>
                </View>
                <PaydeskStatusPill
                  size="md"
                  icon="lock"
                  tone={
                    complianceMetrics.scorePct >= 80
                      ? 'ready'
                      : complianceMetrics.scorePct >= 55
                        ? 'warning'
                        : 'blocked'
                  }
                  label={`Score ${complianceMetrics.scorePct}%`}
                />
              </View>

              <HatchedBar
                value={complianceMetrics.twoFaCoveragePct}
                max={100}
                tone={require2faSignIn ? 'success' : 'amber'}
                height={11}
                accessibilityLabel={`2FA compliance ${complianceMetrics.twoFaCoveragePct} percent`}
              />

              <View style={styles.kpiRow}>
                <PaydeskKpiTile
                  label="Dual-Approval"
                  value={formatCompactCurrency(dualThresholdVal, currency)}
                  subtitle="Threshold per run"
                  icon="person.check"
                  iconTone="pending"
                />
                <PaydeskKpiTile
                  label="Bank Change Hold"
                  value={`${bankHoldHours} hrs`}
                  subtitle="Cooling-off lock"
                  icon="clock"
                  iconTone={bankHoldHours >= 24 ? 'ready' : 'warning'}
                />
              </View>
            </PaydeskSectionCard>

            {/* Role Matrix Summary */}
            <PaydeskSectionCard
              title="Role Access Matrix"
              subtitle="Tap any role to inspect payroll, disbursement & guardrail scopes"
              icon="person.2"
              statusPill={{ label: '5 ROLES', tone: 'neutral' }}
              noPadding
            >
              {ROLE_MATRIX.map((role, idx) => {
                const isExpanded = expandedRole === role.key;
                const enabledCount = Object.values(role.permissions).filter(Boolean).length;
                return (
                  <View key={role.key}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${role.name} role permissions`}
                      accessibilityState={{ expanded: isExpanded }}
                      onPress={() => {
                        impactLight();
                        setExpandedRole((prev) => (prev === role.key ? null : role.key));
                      }}
                      style={({ pressed }) => [
                        styles.roleRow,
                        pressed ? { backgroundColor: highlightColor } : undefined,
                      ]}
                    >
                      <View
                        style={[
                          styles.roleIconBox,
                          {
                            backgroundColor:
                              role.tone === 'ready'
                                ? theme.bgSuccessSoft
                                : role.tone === 'pending'
                                  ? theme.bgInfoSoft
                                  : role.tone === 'warning'
                                    ? theme.bgWarningSoft
                                    : theme.bgSurfaceAlt,
                          },
                        ]}
                      >
                        <AppSymbol
                          name={role.icon}
                          size={16}
                          color={
                            role.tone === 'ready'
                              ? theme.success
                              : role.tone === 'pending'
                                ? theme.accentInfo
                                : role.tone === 'warning'
                                  ? theme.warning
                                  : theme.textSecondary
                          }
                          weight="semibold"
                        />
                      </View>

                      <View style={styles.roleTextWrap}>
                        <View style={styles.roleTitleLine}>
                          <AppText variant="bodySemiBold" color={theme.textPrimary}>
                            {role.name}
                          </AppText>
                          <PaydeskStatusPill label={role.badge} tone={role.tone} showDot={false} />
                        </View>
                        <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
                          {role.summary}
                        </AppText>
                      </View>

                      <View style={styles.roleRightMeta}>
                        <AppText variant="micro" color={theme.textMuted} tabular>
                          {enabledCount}/5
                        </AppText>
                        <AppSymbol
                          name={isExpanded ? 'chevron.up' : 'chevron.down'}
                          size={13}
                          color={theme.textMuted}
                          weight="semibold"
                        />
                      </View>
                    </Pressable>

                    {isExpanded ? (
                      <View
                        style={[
                          styles.roleMatrixDrawer,
                          {
                            backgroundColor: theme.bgSurfaceAlt,
                            borderTopColor: theme.borderSubtle,
                          },
                        ]}
                      >
                        {PERMISSION_LABELS.map((perm) => {
                          const allowed = role.permissions[perm.key];
                          return (
                            <View key={perm.key} style={styles.permLine}>
                              <AppSymbol
                                name={allowed ? 'checkmark.circle' : 'nosign'}
                                size={14}
                                color={allowed ? theme.success : theme.textMuted}
                                weight="semibold"
                                filled={allowed}
                              />
                              <AppText
                                variant="caption"
                                color={allowed ? theme.textPrimary : theme.textMuted}
                                style={styles.flexShrink}
                              >
                                {perm.label}
                              </AppText>
                            </View>
                          );
                        })}
                      </View>
                    ) : null}

                    {idx < ROLE_MATRIX.length - 1 ? (
                      <View
                        style={[styles.rowSeparator, { backgroundColor: theme.borderSubtle }]}
                      />
                    ) : null}
                  </View>
                );
              })}
            </PaydeskSectionCard>

            {/* 6 Security Policy Switches */}
            <PaydeskSectionCard
              title="Security Policies"
              subtitle="Workspace authentication, privacy masking & session protection"
              icon="lock"
              statusPill={{
                label: dirty ? 'MODIFIED' : '6 POLICIES',
                tone: dirty ? 'warning' : 'neutral',
              }}
              noPadding
            >
              <PaydeskSettingRow
                title="Require 2FA on Sign-In"
                subtitle="Enforce authenticator or passkey verification for payroll access"
                icon="shield.checkmark"
                iconTone={require2faSignIn ? 'ready' : 'warning'}
                value={require2faSignIn}
                onValueChange={(next) => {
                  markDirty();
                  setRequire2faSignIn(next);
                }}
              />
              <PaydeskSettingRow
                title="Allow Google / Workspace SSO"
                subtitle="Permit single sign-on via verified company identity domain"
                icon="key"
                iconTone="pending"
                value={allowGoogleSso}
                onValueChange={(next) => {
                  markDirty();
                  setAllowGoogleSso(next);
                }}
              />
              <PaydeskSettingRow
                title="Email Owner on New Device Login"
                subtitle="Send immediate security alert when a new browser or device signs in"
                icon="envelope"
                iconTone="pending"
                value={emailOwnerOnNewDevice}
                onValueChange={(next) => {
                  markDirty();
                  setEmailOwnerOnNewDevice(next);
                }}
              />
              <PaydeskSettingRow
                title="Hide salaries in screen share mode"
                subtitle="Mask individual net pay & CTC figures across screens during live demos"
                icon="eye.slash"
                iconTone={hideSalariesInScreenShare ? 'ready' : 'neutral'}
                badge={
                  hideSalariesInScreenShare
                    ? { label: 'MASKED', tone: 'ready' }
                    : undefined
                }
                value={hideSalariesInScreenShare}
                onValueChange={(next) => {
                  markDirty();
                  setHideSalariesInScreenShare(next);
                }}
              />
              <PaydeskSettingRow
                title="Allow Programmatic API Keys"
                subtitle="Enable scoped personal access tokens for accounting & BI sync"
                icon="server"
                iconTone={allowApiKeys ? 'warning' : 'neutral'}
                value={allowApiKeys}
                onValueChange={(next) => {
                  markDirty();
                  setAllowApiKeys(next);
                }}
              />
              <PaydeskSettingRow
                title="Auto-Logout on Idle Session"
                subtitle={
                  idleLogoutEnabled
                    ? `Lock payroll session after ${idleLogoutMinutes} minutes of inactivity`
                    : 'Disabled — sessions stay active until manual sign-out'
                }
                icon="timer"
                iconTone={idleLogoutEnabled ? 'ready' : 'warning'}
                value={idleLogoutEnabled}
                onValueChange={(next) => {
                  markDirty();
                  setIdleLogoutMinutes(next ? 30 : 0);
                }}
                showSeparator={idleLogoutEnabled}
              />

              {idleLogoutEnabled ? (
                <View style={styles.presetFooterRow}>
                  <AppText variant="caption" color={theme.textSecondary}>
                    Idle timeout:
                  </AppText>
                  <View style={styles.chipsInline}>
                    {IDLE_TIMEOUT_PRESETS.map((mins) => {
                      const active = idleLogoutMinutes === mins;
                      return (
                        <Pressable
                          key={mins}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            impactLight();
                            markDirty();
                            setIdleLogoutMinutes(mins);
                          }}
                          style={({ pressed }) => [
                            styles.miniChip,
                            {
                              backgroundColor: active
                                ? theme.brandPrimary
                                : pressed
                                  ? highlightColor
                                  : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText
                            variant="micro"
                            color={active ? theme.textOnBrand : theme.textPrimary}
                            tabular
                          >
                            {mins}m
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </PaydeskSectionCard>

            {/* 3 IF / THEN Payroll Approval Guardrails Cards */}
            <View style={styles.sectionHeading}>
              <AppText variant="cardTitle" color={theme.textPrimary}>
                Payroll Approval Guardrails
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Automated IF / THEN release rules enforced before any bank transfer
              </AppText>
            </View>

            {/* Guardrail Card 1: Dual Approver Threshold */}
            <PaydeskSectionCard
              title="Rule 1 · High-Value Dual Approval"
              icon="person.check"
              statusPill={{ label: 'ACTIVE', tone: 'ready' }}
            >
              <View style={styles.ifThenBlock}>
                <View style={styles.ifThenRow}>
                  <View style={[styles.logicTag, { backgroundColor: theme.bgInfoSoft }]}>
                    <AppText variant="micro" color={theme.accentInfo}>
                      IF
                    </AppText>
                  </View>
                  <AppText variant="bodySemiBold" color={theme.textPrimary} style={styles.flexShrink}>
                    Total payroll run disbursement exceeds threshold:
                  </AppText>
                </View>

                <View style={styles.thresholdInputRow}>
                  <TextInput
                    value={dualThresholdInput}
                    onChangeText={(txt) => {
                      markDirty();
                      setDualThresholdInput(txt);
                    }}
                    accessibilityLabel="Dual approval threshold amount"
                    placeholder="1000000"
                    placeholderTextColor={theme.textMuted}
                    autoComplete="off"
                    textContentType="none"
                    keyboardType="numeric"
                    autoCapitalize="none"
                    returnKeyType="done"
                    style={[
                      styles.input,
                      styles.flex,
                      {
                        backgroundColor: theme.bgCanvas,
                        color: theme.textPrimary,
                        borderColor: theme.border,
                      },
                    ]}
                  />
                  <View style={[styles.formattedPill, { backgroundColor: theme.bgSurfaceAlt }]}>
                    <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                      {formatCurrency(dualThresholdVal, currency)}
                    </AppText>
                  </View>
                </View>

                <View style={styles.ifThenRow}>
                  <View style={[styles.logicTag, { backgroundColor: theme.bgSuccessSoft }]}>
                    <AppText variant="micro" color={theme.success}>
                      THEN
                    </AppText>
                  </View>
                  <AppText variant="caption" color={theme.textSecondary} style={styles.flexShrink}>
                    Require 2 independent Approver / Owner sign-offs before bank batch release.
                  </AppText>
                </View>
              </View>
            </PaydeskSectionCard>

            {/* Guardrail Card 2: Bank Account Change Hold */}
            <PaydeskSectionCard
              title="Rule 2 · Bank Account Cooling-Off Hold"
              icon="building"
              statusPill={{
                label: bankHoldHours > 0 ? `${bankHoldHours}H HOLD` : 'OFF',
                tone: bankHoldHours >= 24 ? 'ready' : 'warning',
              }}
            >
              <View style={styles.ifThenBlock}>
                <View style={styles.ifThenRow}>
                  <View style={[styles.logicTag, { backgroundColor: theme.bgInfoSoft }]}>
                    <AppText variant="micro" color={theme.accentInfo}>
                      IF
                    </AppText>
                  </View>
                  <AppText variant="bodySemiBold" color={theme.textPrimary} style={styles.flexShrink}>
                    An employee or contractor updates their bank account or routing code
                  </AppText>
                </View>

                <View style={styles.ifThenRow}>
                  <View style={[styles.logicTag, { backgroundColor: theme.bgSuccessSoft }]}>
                    <AppText variant="micro" color={theme.success}>
                      THEN
                    </AppText>
                  </View>
                  <AppText variant="caption" color={theme.textSecondary} style={styles.flexShrink}>
                    Automatically hold disbursement for the selected cooling-off window:
                  </AppText>
                </View>

                <View style={styles.holdChipsRow}>
                  {BANK_HOLD_PRESETS.map((hrs) => {
                    const active = bankHoldHours === hrs;
                    return (
                      <Pressable
                        key={hrs}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          impactLight();
                          markDirty();
                          setBankHoldHours(hrs);
                        }}
                        style={({ pressed }) => [
                          styles.holdChip,
                          {
                            backgroundColor: active
                              ? theme.brandPrimary
                              : pressed
                                ? highlightColor
                                : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="captionSemiBold"
                          color={active ? theme.textOnBrand : theme.textPrimary}
                          tabular
                        >
                          {hrs} hrs
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </PaydeskSectionCard>

            {/* Guardrail Card 3: Off-Cycle Outside Finance Sign-off */}
            <PaydeskSectionCard
              title="Rule 3 · Off-Cycle Independent Sign-Off"
              icon="gift"
              statusPill={{
                label: offCycleRequiresOutsideFinance ? 'ENFORCED' : 'OPTIONAL',
                tone: offCycleRequiresOutsideFinance ? 'ready' : 'neutral',
              }}
            >
              <View style={styles.ifThenBlock}>
                <View style={styles.ifThenRow}>
                  <View style={[styles.logicTag, { backgroundColor: theme.bgInfoSoft }]}>
                    <AppText variant="micro" color={theme.accentInfo}>
                      IF
                    </AppText>
                  </View>
                  <AppText variant="bodySemiBold" color={theme.textPrimary} style={styles.flexShrink}>
                    A bonus, arrears, or special off-cycle payout run is submitted
                  </AppText>
                </View>

                <View style={styles.ifThenToggleRow}>
                  <View style={styles.ifThenRow}>
                    <View style={[styles.logicTag, { backgroundColor: theme.bgSuccessSoft }]}>
                      <AppText variant="micro" color={theme.success}>
                        THEN
                      </AppText>
                    </View>
                    <AppText variant="caption" color={theme.textSecondary} style={styles.flexShrink}>
                      Require approval from an executive approver outside the Finance team
                    </AppText>
                  </View>

                  <Switch
                    value={offCycleRequiresOutsideFinance}
                    onValueChange={(next) => {
                      impactLight();
                      markDirty();
                      setOffCycleRequiresOutsideFinance(next);
                    }}
                    trackColor={{ false: svgPalette.border, true: svgPalette.success }}
                    ios_backgroundColor={svgPalette.border}
                    accessibilityLabel="Require outside Finance approval for off-cycle runs"
                  />
                </View>
              </View>
            </PaydeskSectionCard>

            {/* Save Button */}
            <AppButton
              label={
                saveMutation.isPending
                  ? 'Saving Roles & Guardrails...'
                  : dirty
                    ? 'Save Roles & Guardrails'
                    : 'Save Guardrails'
              }
              variant="primary"
              loading={saveMutation.isPending}
              icon={
                <AppSymbol
                  name="shield.checkmark"
                  size={16}
                  color={theme.textOnBrand}
                  weight="semibold"
                  filled
                />
              }
              onPress={() => {
                setNotice(null);
                saveMutation.mutate();
              }}
            />
          </>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scroll: {
    padding: Spacing.lg,
    paddingBottom: 44,
    gap: Spacing.md,
  },
  flex: {
    flex: 1,
  },
  flexShrink: {
    flexShrink: 1,
  },
  complianceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 12,
  },
  roleIconBox: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  roleTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  roleRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  roleMatrixDrawer: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    gap: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  permLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowSeparator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 62,
  },
  presetFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 11,
    gap: 10,
  },
  chipsInline: {
    flexDirection: 'row',
    gap: 6,
  },
  miniChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionHeading: {
    gap: 2,
    marginTop: 4,
  },
  ifThenBlock: {
    gap: 10,
  },
  ifThenRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ifThenToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  logicTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  thresholdInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    minHeight: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontFamily: FontFamily.regular,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  formattedPill: {
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    justifyContent: 'center',
  },
  holdChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  holdChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
