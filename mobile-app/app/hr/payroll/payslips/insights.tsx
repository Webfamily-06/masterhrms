import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
} from '@/components/payroll-ui';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { PdfFileIcon } from '@/components/ui/file-type-icon';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MotionPresence,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { SkeletonCrossfade, WidgetChartSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { Radius, Spacing } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

interface InsightRecipient {
  payslipId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  email: string;
  departmentName: string;
  channel: string;
  status: string;
  emailSentAt: string | null;
  openedAt: string | null;
  downloadedAt: string | null;
  downloadCount: number;
}

function formatMedianDuration(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return '—';
  if (minutes < 1) return '< 1m';
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hrs = minutes / 60;
  if (hrs < 24) return `${hrs.toFixed(1)}h`;
  return `${(hrs / 24).toFixed(1)}d`;
}

export default function PayslipDeliveryInsightsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ runId?: string }>();
  const rawRunId = (Array.isArray(params.runId) ? params.runId[0] : params.runId) || 'latest';

  const [remindingKey, setRemindingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const lastNoticeRef = useRef<{ tone: 'success' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;

  const insightsQuery = useQuery({
    queryKey: ['paydesk-delivery-insights', rawRunId],
    queryFn: () => paydeskApi.getDeliveryInsights(rawRunId),
    staleTime: 15_000,
  });

  const data = (insightsQuery.data || {}) as Record<string, unknown>;
  const runObj = (data.run as Record<string, unknown> | null | undefined) || null;
  const summary = (data.summary as Record<string, unknown> | undefined) || {};
  const resolvedRunId = asStr(runObj?.id, rawRunId);

  const runDetailQuery = useQuery({
    queryKey: ['paydesk-run-detail', resolvedRunId],
    queryFn: () => paydeskApi.getHrPayrollRun(resolvedRunId),
    enabled: Boolean(resolvedRunId && resolvedRunId !== 'latest'),
    staleTime: 30_000,
  });

  const deptByEmployeeId = useMemo(() => {
    const map = new Map<string, string>();
    const raw = (runDetailQuery.data || {}) as Record<string, unknown>;
    const entries = Array.isArray(raw.entries)
      ? (raw.entries as Array<Record<string, unknown>>)
      : [];
    for (const e of entries) {
      const empId = asStr(e.employeeId);
      const emp = (e.employee as Record<string, unknown> | undefined) || {};
      const dept = (emp.department as Record<string, unknown> | undefined) || {};
      const dName = asStr(dept.name ?? emp.departmentName, 'General');
      if (empId) map.set(empId, dName);
    }
    return map;
  }, [runDetailQuery.data]);

  const recipients = useMemo<InsightRecipient[]>(() => {
    const raw = Array.isArray(data.recipients)
      ? (data.recipients as Array<Record<string, unknown>>)
      : [];
    return raw.map((r, idx) => {
      const empId = asStr(r.employeeId);
      return {
        payslipId: asStr(r.payslipId, `ps-${idx}`),
        employeeId: empId,
        employeeCode: asStr(r.employeeCode, '—'),
        employeeName: asStr(r.employeeName, 'Employee'),
        email: asStr(r.email),
        departmentName: asStr(r.departmentName) || deptByEmployeeId.get(empId) || 'General',
        channel: asStr(r.channel, 'email'),
        status: asStr(r.status, 'ready').toLowerCase(),
        emailSentAt: asStr(r.emailSentAt) || null,
        openedAt: asStr(r.openedAt) || null,
        downloadedAt: asStr(r.downloadedAt) || null,
        downloadCount: asNum(r.downloadCount, 0),
      };
    });
  }, [data.recipients, deptByEmployeeId]);

  const total = asNum(summary.total, recipients.length);
  const sent = asNum(summary.sent, 0);
  const opened = asNum(summary.opened, 0);
  const downloaded = asNum(summary.downloaded, 0);
  const openRatePct = asNum(summary.openRatePct, 0);
  const downloadRatePct = asNum(summary.downloadRatePct, 0);
  const deliveredPct = total > 0 ? Math.round((sent / total) * 100) : 0;

  const medianOpenMinutes = useMemo(() => {
    const deltas: number[] = [];
    for (const r of recipients) {
      if (r.emailSentAt && r.openedAt) {
        const diffMs = new Date(r.openedAt).getTime() - new Date(r.emailSentAt).getTime();
        if (Number.isFinite(diffMs) && diffMs >= 0) {
          deltas.push(diffMs / 60_000);
        }
      }
    }
    if (deltas.length === 0) return null;
    deltas.sort((a, b) => a - b);
    const mid = Math.floor(deltas.length / 2);
    return deltas.length % 2 === 0 ? (deltas[mid - 1] + deltas[mid]) / 2 : deltas[mid];
  }, [recipients]);

  const channelBreakdown = useMemo(() => {
    const raw = Array.isArray(data.channels)
      ? (data.channels as Array<Record<string, unknown>>)
      : [];
    if (raw.length > 0) {
      return raw.map((c) => ({
        channel: asStr(c.channel, 'email'),
        count: asNum(c.count, 0),
      }));
    }
    const map = new Map<string, number>();
    for (const r of recipients) {
      map.set(r.channel, (map.get(r.channel) || 0) + 1);
    }
    return Array.from(map.entries()).map(([channel, count]) => ({ channel, count }));
  }, [data.channels, recipients]);

  const departmentBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; total: number; opened: number }>();
    for (const r of recipients) {
      const cur = map.get(r.departmentName) || { name: r.departmentName, total: 0, opened: 0 };
      cur.total += 1;
      if (r.openedAt || r.status === 'opened' || r.status === 'downloaded') cur.opened += 1;
      map.set(r.departmentName, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [recipients]);

  const unopenedRecipients = useMemo(
    () =>
      recipients.filter(
        (r) => !r.openedAt && r.status !== 'opened' && r.status !== 'downloaded'
      ),
    [recipients]
  );

  const remindMutation = useMutation({
    mutationFn: async (target: { key: string; employeeIds?: string[]; payslipId?: string }) => {
      try {
        return await paydeskApi.remindUnopenedPayslips(resolvedRunId, target.employeeIds);
      } catch (err: unknown) {
        // Fallback to single-payslip reminder endpoint if bulk route is not mounted on an older server
        if (target.payslipId) {
          return paydeskApi.remindPayslip(target.payslipId);
        }
        throw err;
      }
    },
    onMutate: (target) => {
      setRemindingKey(target.key);
      setNotice(null);
    },
    onSuccess: async (_res, target) => {
      notifySuccess();
      setNotice({
        tone: 'success',
        text:
          target.key === 'all'
            ? `Reminder sent to ${unopenedRecipients.length} unopened employee${unopenedRecipients.length === 1 ? '' : 's'}.`
            : 'Payslip reminder delivered.',
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-delivery-insights'] });
    },
    onError: (err: unknown) => {
      notifyError();
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to send payslip reminder.',
      });
    },
    onSettled: () => {
      setRemindingKey(null);
    },
  });

  const maxChannelCount = Math.max(1, ...channelBreakdown.map((c) => c.count));

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'Delivery Insights',
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={insightsQuery.isRefetching}
            onRefresh={() => void insightsQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <MotionPresence visible={Boolean(notice)}>
          {lastNoticeRef.current ? (
            <ExplainabilityNote
              tone={lastNoticeRef.current.tone === 'success' ? 'success' : 'danger'}
              message={lastNoticeRef.current.text}
              actionLabel="Dismiss"
              onActionPress={() => setNotice(null)}
            />
          ) : null}
        </MotionPresence>

        <SkeletonCrossfade isLoading={insightsQuery.isLoading} skeleton={<WidgetChartSkeleton />}>
          {insightsQuery.isError ? (
            <ErrorState
              message={
                insightsQuery.error instanceof Error
                  ? insightsQuery.error.message
                  : 'Unable to load delivery insights.'
              }
              onRetry={() => void insightsQuery.refetch()}
            />
          ) : !runObj ? (
            <EmptyState
              title="No Delivery Telemetry Yet"
              message="Dispatch payslips for a payroll run to monitor open rates, downloads, and median view time."
              illustration="insights"
              appearance="filled"
              accent="primary"
              backdrop="floor"
            />
          ) : (
            <View style={styles.contentStack}>
              {/* 4 KPIs: Delivered / Opened / Median Open / Downloads */}
              <StaggerReveal index={0}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Delivered"
                    value={`${deliveredPct}%`}
                    subtitle={`${sent} of ${total} sent`}
                    icon="paperplane"
                    iconTone="pending"
                    progress={sent}
                    progressMax={Math.max(total, 1)}
                    progressTone="primary"
                  />
                  <PaydeskKpiTile
                    label="Opened"
                    value={`${openRatePct.toFixed(0)}%`}
                    subtitle={`${opened} viewed`}
                    icon="eye"
                    iconTone="ready"
                    progress={opened}
                    progressMax={Math.max(total, 1)}
                    progressTone="success"
                  />
                </View>
              </StaggerReveal>
              <StaggerReveal index={1}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Median Open"
                    value={formatMedianDuration(medianOpenMinutes)}
                    subtitle="From send to first view"
                    icon="clock"
                    iconTone="neutral"
                  />
                  <PaydeskKpiTile
                    label="Downloads"
                    value={String(downloaded)}
                    subtitle={`${downloadRatePct.toFixed(0)}% PDF saved`}
                    iconNode={<PdfFileIcon size={15} />}
                    iconTone="warning"
                  />
                </View>
              </StaggerReveal>

              {/* By Channel */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Delivery by Channel"
                  subtitle="Distribution volume across active notification channels"
                  icon="megaphone"
                >
                  {channelBreakdown.length === 0 ? (
                    <EmptyState
                      compact
                      title="No Channel Logs Yet"
                      message="Dispatch payslips to populate Email, App Push, and WhatsApp delivery metrics."
                      illustration="charts"
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                    />
                  ) : (
                    <View style={styles.barsList}>
                      {channelBreakdown.map((ch, idx) => {
                        const tones = ['primary', 'success', 'amber', 'neutral'] as const;
                        return (
                          <View key={ch.channel} style={styles.barItem}>
                            <View style={styles.barHeader}>
                              <AppText variant="bodySemiBold" color={theme.textPrimary}>
                                {ch.channel.replace(/_/g, ' ').toUpperCase()}
                              </AppText>
                              <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                                {ch.count} event{ch.count === 1 ? '' : 's'}
                              </AppText>
                            </View>
                            <HatchedBar
                              value={ch.count}
                              max={maxChannelCount}
                              tone={tones[idx % tones.length]}
                              height={9}
                            />
                          </View>
                        );
                      })}
                    </View>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* By Department */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="Open Rate by Department"
                  subtitle="Employees who opened or downloaded their cycle payslip"
                  icon="building"
                >
                  {departmentBreakdown.length === 0 ? (
                    <EmptyState
                      compact
                      title="No Department Metrics"
                      message="Department engagement bars appear once payslips are issued."
                      illustration="departments"
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                    />
                  ) : (
                    <View style={styles.barsList}>
                      {departmentBreakdown.map((dept) => {
                        const pct = dept.total > 0 ? Math.round((dept.opened / dept.total) * 100) : 0;
                        return (
                          <View key={dept.name} style={styles.barItem}>
                            <View style={styles.barHeader}>
                              <AppText variant="bodySemiBold" color={theme.textPrimary}>
                                {dept.name}
                              </AppText>
                              <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                                {dept.opened}/{dept.total} ({pct}%)
                              </AppText>
                            </View>
                            <HatchedBar
                              value={dept.opened}
                              max={Math.max(dept.total, 1)}
                              tone={pct >= 75 ? 'success' : pct >= 40 ? 'primary' : 'amber'}
                              height={9}
                            />
                          </View>
                        );
                      })}
                    </View>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Not Opened Yet + 1-tap Remind */}
              <StaggerReveal index={4}>
                <PaydeskSectionCard
                  title="Not Opened Yet"
                  subtitle="Send a gentle 1-tap nudge to employees who have not viewed their slip"
                  icon="bell.badge"
                  statusPill={{
                    label: `${unopenedRecipients.length} pending`,
                    tone: unopenedRecipients.length > 0 ? 'warning' : 'ready',
                  }}
                  actionLabel={unopenedRecipients.length > 0 ? 'Remind All' : undefined}
                  actionIcon="paperplane"
                  onActionPress={
                    unopenedRecipients.length > 0
                      ? () =>
                          remindMutation.mutate({
                            key: 'all',
                            employeeIds: unopenedRecipients
                              .map((u) => u.employeeId)
                              .filter(Boolean),
                          })
                      : undefined
                  }
                  noPadding
                >
                  {unopenedRecipients.length === 0 ? (
                    <View style={styles.emptyPad}>
                      <EmptyState
                        compact
                        title="100% Opened"
                        message="Every employee in this payroll run has already viewed their payslip."
                        illustration="achievements"
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                      />
                    </View>
                  ) : (
                    unopenedRecipients.map((rec, idx) => {
                      const busy = remindingKey === rec.payslipId || remindingKey === 'all';
                      return (
                        <PaydeskDetailRow
                          key={rec.payslipId}
                          sharedTag={`payslip-${rec.payslipId}`}
                          title={rec.employeeName}
                          subtitle={`${rec.departmentName} · ${rec.email || 'App notification'}`}
                          icon="bell"
                          iconTone="warning"
                          showChevron={false}
                          onPress={() => router.push(`/ess/payslip/${rec.payslipId}` as Href)}
                          trailing={
                            <SpringPressable
                              accessibilityRole="button"
                              accessibilityLabel={`Remind ${rec.employeeName}`}
                              disabled={busy}
                              onPress={() =>
                                remindMutation.mutate({
                                  key: rec.payslipId,
                                  employeeIds: rec.employeeId ? [rec.employeeId] : undefined,
                                  payslipId: rec.payslipId,
                                })
                              }
                              style={[
                                styles.remindPill,
                                {
                                  backgroundColor: theme.bgInfoSoft,
                                  borderColor: theme.accentInfo,
                                },
                              ]}
                            >
                              {busy ? (
                                <ActivityIndicator size="small" color={theme.accentInfo} />
                              ) : (
                                <>
                                  <AppSymbol
                                    name="paperplane"
                                    size={12}
                                    color={theme.accentInfo}
                                    weight="semibold"
                                  />
                                  <AppText variant="micro" color={theme.accentInfo}>
                                    Remind
                                  </AppText>
                                </>
                              )}
                            </SpringPressable>
                          }
                          showSeparator={idx < unopenedRecipients.length - 1}
                        />
                      );
                    })
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>
            </View>
          )}
        </SkeletonCrossfade>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 42,
    gap: Spacing.lg,
  },
  contentStack: {
    gap: Spacing.lg,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  barsList: {
    gap: Spacing.md,
  },
  barItem: {
    gap: 6,
  },
  barHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  emptyPad: {
    padding: Spacing.lg,
  },
  remindPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
