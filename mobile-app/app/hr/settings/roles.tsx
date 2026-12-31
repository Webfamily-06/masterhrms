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
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { PayrollSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, type WorkspaceRoleSummary } from '@/services/hrms-api';
import { paydeskApi } from '@/services/paydesk-api';
import { useAppStore } from '@/store/app-store';
import { DarkTheme, FontFamily, LightTheme, Radius, Spacing } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { hasPermission, isWorkspaceAdmin } from '@/utils/permissions';

const BANK_HOLD_PRESETS = [12, 24, 48, 72] as const;
const IDLE_TIMEOUT_PRESETS = [15, 30, 60] as const;

export default function RolesAndGuardrailsScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const allowed =
    Boolean(user?.authContextHydrated) &&
    (isWorkspaceAdmin(user) || hasPermission(user, 'tenant.roles.view'));
  const canEditGuardrails = Boolean(user?.authContextHydrated) && isWorkspaceAdmin(user);
  const svgPalette = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const [expandedRoleId, setExpandedRoleId] = useState<string | null>(null);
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

  const rolesQuery = useQuery({
    queryKey: ['workspace-roles-live'],
    queryFn: () => hrmsApi.getWorkspaceRoles(),
    enabled: allowed,
    staleTime: 30_000,
  });

  const homeQuery = useQuery({
    queryKey: ['paydesk-payroll-home-meta'],
    queryFn: () => paydeskApi.getPayrollHome(),
    enabled: allowed,
    staleTime: 60_000,
  });

  const guardrailsQuery = useQuery({
    queryKey: ['paydesk-guardrails'],
    queryFn: () => paydeskApi.getApprovalGuardrails(),
    enabled: allowed,
    staleTime: 15_000,
  });

  const workspaceRoles: WorkspaceRoleSummary[] = useMemo(
    () => rolesQuery.data || [],
    [rolesQuery.data]
  );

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
    const activeRoleCount = workspaceRoles.filter((r) => r.isActive).length;
    const twoFaPostureLabel = require2faSignIn ? 'Enforced' : 'Optional';
    return { passed, total: checks.length, scorePct, twoFaPostureLabel, activeRoleCount };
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
    workspaceRoles,
  ]);

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!canEditGuardrails) {
        return Promise.reject(
          new Error('Only Workspace Administrators can modify security policies and payroll guardrails.')
        );
      }
      return paydeskApi.updateApprovalGuardrails({
        requireTwoApproversAbove: dualThresholdVal,
        bankChangeHoldHours: bankHoldHours,
        offCycleRequiresOutsideFinance,
        require2faSignIn,
        allowApiKeys,
        allowGoogleSso,
        idleLogoutMinutes,
        emailOwnerOnNewDevice,
        hideSalariesInScreenShare,
      });
    },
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

  if (!allowed) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'Roles & Guardrails', headerLargeTitleEnabled: false }} />
        <View style={{ padding: 20, flex: 1, justifyContent: 'center' }}>
          <EmptyState
            illustration="permissions"
            title="Workspace Admin Access Required"
            message="Viewing and managing workspace roles and payroll guardrails requires Workspace Admin or tenant.roles.view permissions."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Roles & Guardrails', headerLargeTitleEnabled: false }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={guardrailsQuery.isRefetching || rolesQuery.isRefetching}
            onRefresh={() => {
              setDirty(false);
              void Promise.all([guardrailsQuery.refetch(), rolesQuery.refetch()]);
            }}
            tintColor={theme.brandPrimary}
          />
        }
      >
        {notice ? <ExplainabilityNote tone={notice.tone} message={notice.text} /> : null}

        {guardrailsQuery.isLoading && rolesQuery.isLoading ? (
          <PayrollSkeleton />
        ) : guardrailsQuery.isError && rolesQuery.isError ? (
          <ErrorState
            message="Unable to load workspace roles and approval guardrails."
            onRetry={() => {
              void guardrailsQuery.refetch();
              void rolesQuery.refetch();
            }}
          />
        ) : (
          <>
            {/* 2FA Policy & Security Posture Card */}
            <PaydeskSectionCard
              title="2FA Policy & Access Posture"
              subtitle={
                require2faSignIn
                  ? `2FA sign-in policy enforced across ${complianceMetrics.activeRoleCount} active workspace role${complianceMetrics.activeRoleCount === 1 ? '' : 's'}`
                  : `2FA sign-in policy is optional across ${complianceMetrics.activeRoleCount} active workspace role${complianceMetrics.activeRoleCount === 1 ? '' : 's'}`
              }
              icon="shield.checkmark"
              statusPill={{
                label: require2faSignIn ? '2FA ENFORCED' : '2FA OPTIONAL',
                tone: require2faSignIn ? 'ready' : 'warning',
                pulse: require2faSignIn,
              }}
            >
              <View style={styles.complianceRow}>
                <View>
                  <AppText variant="display" color={theme.textPrimary}>
                    {complianceMetrics.twoFaPostureLabel}
                  </AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    2FA sign-in policy · {complianceMetrics.passed}/{complianceMetrics.total} controls active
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
                  label={`${complianceMetrics.passed}/${complianceMetrics.total} Active`}
                />
              </View>

              <HatchedBar
                value={complianceMetrics.scorePct}
                max={100}
                tone={require2faSignIn ? 'success' : 'amber'}
                height={11}
                accessibilityLabel={`${complianceMetrics.passed} of ${complianceMetrics.total} security controls active`}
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

            {/* Live Workspace Roles Directory (GAP-M041: Wired to GET /api/workspace/roles) */}
            <PaydeskSectionCard
              title="Workspace Roles"
              subtitle="Live roles from your organization RBAC directory — tap any role to inspect assigned permissions"
              icon="person.2"
              statusPill={{
                label: `${workspaceRoles.length} ROLE${workspaceRoles.length === 1 ? '' : 'S'}`,
                tone: workspaceRoles.length > 0 ? 'ready' : 'neutral',
              }}
              noPadding
            >
              {rolesQuery.isError ? (
                <View style={{ padding: 16 }}>
                  <ErrorState
                    message="Unable to load live workspace roles from /api/workspace/roles."
                    onRetry={() => void rolesQuery.refetch()}
                  />
                </View>
              ) : workspaceRoles.length === 0 ? (
                <View style={{ padding: 16 }}>
                  <EmptyState
                    illustration="permissions"
                    title="No Workspace Roles Found"
                    message="Create custom or system roles in Workspace Settings to manage access."
                  />
                </View>
              ) : (
                workspaceRoles.map((role, idx) => {
                  const isExpanded = expandedRoleId === role.id;
                  const tone: PaydeskStatusTone = !role.isActive
                    ? 'blocked'
                    : role.isSystem
                      ? 'ready'
                      : 'pending';
                  const badgeLabel = !role.isActive
                    ? 'INACTIVE'
                    : role.isSystem
                      ? 'SYSTEM'
                      : 'CUSTOM';

                  return (
                    <View key={role.id}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${role.name} workspace role`}
                        accessibilityState={{ expanded: isExpanded }}
                        onPress={() => {
                          impactLight();
                          setExpandedRoleId((prev) => (prev === role.id ? null : role.id));
                        }}
                        style={({ pressed }) => [
                          styles.roleRow,
                          { minHeight: 56 },
                          pressed ? { backgroundColor: highlightColor } : undefined,
                        ]}
                      >
                        <View
                          style={[
                            styles.roleIconBox,
                            {
                              backgroundColor:
                                tone === 'ready'
                                  ? theme.bgSuccessSoft
                                  : tone === 'pending'
                                    ? theme.bgInfoSoft
                                    : theme.bgDangerSoft,
                            },
                          ]}
                        >
                          <AppSymbol
                            name={role.isSystem ? 'shield.checkmark' : 'slider.horizontal.3'}
                            size={16}
                            color={
                              tone === 'ready'
                                ? theme.success
                                : tone === 'pending'
                                  ? theme.accentInfo
                                  : theme.danger
                            }
                            weight="semibold"
                          />
                        </View>

                        <View style={styles.roleTextWrap}>
                          <View style={styles.roleTitleLine}>
                            <AppText variant="bodySemiBold" color={theme.textPrimary}>
                              {role.name}
                            </AppText>
                            <PaydeskStatusPill label={badgeLabel} tone={tone} showDot={false} />
                          </View>
                          <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
                            {role.description || `${role.usersCount} member${role.usersCount === 1 ? '' : 's'} · ${role.permissionsCount} permissions`}
                          </AppText>
                        </View>

                        <View style={styles.roleRightMeta}>
                          <AppText variant="micro" color={theme.textSecondary} tabular>
                            {role.usersCount} {role.usersCount === 1 ? 'user' : 'users'} · {role.permissionsCount} perms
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
                          {role.permissionCodes.length === 0 ? (
                            <AppText variant="caption" color={theme.textSecondary}>
                              {role.name === 'Workspace Admin'
                                ? 'Full organization administrative access across all enabled modules.'
                                : 'No granular permission codes explicitly assigned.'}
                            </AppText>
                          ) : (
                            role.permissionCodes.slice(0, 12).map((permCode) => (
                              <View key={permCode} style={styles.permLine}>
                                <AppSymbol
                                  name="checkmark.circle"
                                  size={14}
                                  color={theme.success}
                                  weight="semibold"
                                  filled
                                />
                                <AppText
                                  variant="caption"
                                  color={theme.textPrimary}
                                  style={styles.flexShrink}
                                >
                                  {permCode}
                                </AppText>
                              </View>
                            ))
                          )}
                          {role.permissionCodes.length > 12 ? (
                            <AppText variant="micro" color={theme.textSecondary}>
                              +{role.permissionCodes.length - 12} more permissions configured
                            </AppText>
                          ) : null}
                        </View>
                      ) : null}

                      {idx < workspaceRoles.length - 1 ? (
                        <View
                          style={[styles.rowSeparator, { backgroundColor: theme.borderSubtle }]}
                        />
                      ) : null}
                    </View>
                  );
                })
              )}
            </PaydeskSectionCard>

            {!canEditGuardrails ? (
              <ExplainabilityNote
                tone="info"
                icon="lock"
                title="Read-Only Security & Guardrail View"
                message="Only Workspace Administrators can modify security policies or payroll approval guardrails."
              />
            ) : null}

            {/* 6 Security Policy Switches */}
            <PaydeskSectionCard
              title="Security Policies"
              subtitle="Workspace authentication, privacy masking & session protection"
              icon="lock"
              statusPill={{
                label: !canEditGuardrails ? 'READ ONLY' : dirty ? 'MODIFIED' : '6 POLICIES',
                tone: !canEditGuardrails ? 'neutral' : dirty ? 'warning' : 'neutral',
              }}
              noPadding
            >
              <PaydeskSettingRow
                title="Require 2FA on Sign-In"
                subtitle="Enforce authenticator or passkey verification for payroll access"
                icon="shield.checkmark"
                iconTone={require2faSignIn ? 'ready' : 'warning'}
                value={require2faSignIn}
                disabled={!canEditGuardrails}
                onValueChange={(next) => {
                  if (!canEditGuardrails) return;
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
                disabled={!canEditGuardrails}
                onValueChange={(next) => {
                  if (!canEditGuardrails) return;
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
                disabled={!canEditGuardrails}
                onValueChange={(next) => {
                  if (!canEditGuardrails) return;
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
                disabled={!canEditGuardrails}
                onValueChange={(next) => {
                  if (!canEditGuardrails) return;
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
                disabled={!canEditGuardrails}
                onValueChange={(next) => {
                  if (!canEditGuardrails) return;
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
                disabled={!canEditGuardrails}
                onValueChange={(next) => {
                  if (!canEditGuardrails) return;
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
                          accessibilityState={{ selected: active, disabled: !canEditGuardrails }}
                          disabled={!canEditGuardrails}
                          onPress={() => {
                            if (!canEditGuardrails) return;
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
                              opacity: canEditGuardrails ? 1 : 0.6,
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
                    editable={canEditGuardrails}
                    onChangeText={(txt) => {
                      if (!canEditGuardrails) return;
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
                        opacity: canEditGuardrails ? 1 : 0.65,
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
                        accessibilityState={{ selected: active, disabled: !canEditGuardrails }}
                        disabled={!canEditGuardrails}
                        onPress={() => {
                          if (!canEditGuardrails) return;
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
                            opacity: canEditGuardrails ? 1 : 0.6,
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
                    disabled={!canEditGuardrails}
                    onValueChange={(next) => {
                      if (!canEditGuardrails) return;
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

            {/* Save Button (Workspace Admin Only) */}
            {canEditGuardrails ? (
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
            ) : null}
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
