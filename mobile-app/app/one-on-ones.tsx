import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatShortDate, statusTone } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { LiquidScrollView, SpringPressable } from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  type OneOnOneSeries,
  type OneOnOneSessionView,
  phase3Service,
} from '@/services/phase3.service';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { concentricRadius, PeekGlassTokens, Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

/**
 * Mobile 1:1 Coaching Notes (Reportee-Safe ESS View)
 * Strictly displays recurring series, shared notes, shared agenda talking points,
 * and interactive action-item checkboxes. Private manager notes are NEVER rendered.
 */
export default function OneOnOnesScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [agendaInputs, setAgendaInputs] = useState<Record<string, string>>({});
  const [actionInputs, setActionInputs] = useState<Record<string, string>>({});

  const overviewQuery = useQuery({
    queryKey: ['phase3-me-one-on-ones'],
    queryFn: () => phase3Service.getOneOnOneOverview(),
  });

  const toggleAgendaMutation = useMutation({
    mutationFn: (vars: { sessionId: string; itemId: string; completed: boolean }) =>
      phase3Service.updateOneOnOneAgendaItem(vars.sessionId, vars.itemId, {
        completed: vars.completed,
      }),
    onSuccess: async () => {
      impactLight();
      await queryClient.invalidateQueries({ queryKey: ['phase3-me-one-on-ones'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      showFloatingNotice({
        title: 'Update Failed',
        message: err instanceof Error ? err.message : 'Unable to update agenda item.',
        tone: 'danger',
      });
    },
  });

  const addAgendaMutation = useMutation({
    mutationFn: (vars: { sessionId: string; text: string }) =>
      phase3Service.addOneOnOneAgendaItem(vars.sessionId, vars.text),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setAgendaInputs((prev) => ({ ...prev, [vars.sessionId]: '' }));
      await queryClient.invalidateQueries({ queryKey: ['phase3-me-one-on-ones'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      showFloatingNotice({
        title: 'Could Not Add Topic',
        message: err instanceof Error ? err.message : 'Unable to add agenda talking point.',
        tone: 'danger',
      });
    },
  });

  const toggleActionMutation = useMutation({
    mutationFn: (vars: { sessionId: string; actionId: string; completed: boolean }) =>
      phase3Service.updateOneOnOneActionItem(vars.sessionId, vars.actionId, {
        completed: vars.completed,
      }),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      showFloatingNotice({
        title: vars.completed ? 'Action Completed' : 'Action Reopened',
        message: '1:1 action tracker synced.',
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['phase3-me-one-on-ones'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      showFloatingNotice({
        title: 'Update Failed',
        message: err instanceof Error ? err.message : 'Unable to update action item.',
        tone: 'danger',
      });
    },
  });

  const addActionMutation = useMutation({
    mutationFn: (vars: { sessionId: string; text: string }) =>
      phase3Service.addOneOnOneActionItem(vars.sessionId, {
        text: vars.text,
        owner: 'employee',
      }),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setActionInputs((prev) => ({ ...prev, [vars.sessionId]: '' }));
      await queryClient.invalidateQueries({ queryKey: ['phase3-me-one-on-ones'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      showFloatingNotice({
        title: 'Could Not Add Action',
        message: err instanceof Error ? err.message : 'Unable to add action item.',
        tone: 'danger',
      });
    },
  });

  const seriesList = overviewQuery.data?.series || [];
  const allSessions = overviewQuery.data?.sessions || [];

  const filteredSessions = useMemo(() => {
    if (!selectedSeriesId) return allSessions;
    return allSessions.filter((s) => s.seriesId === selectedSeriesId);
  }, [allSessions, selectedSeriesId]);

  const openActionsCount = useMemo(() => {
    return allSessions.reduce(
      (sum, s) => sum + (s.actionItems || []).filter((a) => !a.completed).length,
      0
    );
  }, [allSessions]);

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: '1:1 Coaching Notes' }} />

      <LiquidScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        refreshControl={
          <RefreshControl
            refreshing={overviewQuery.isRefetching}
            onRefresh={() => void overviewQuery.refetch()}
          />
        }
      >
        <OfflineBanner />

        {/* Summary Hero Card */}
        <AppCard padding={16} style={styles.cardGap}>
          <View style={styles.rowBetween}>
            <View style={styles.rowCenterGap}>
              <View style={[styles.heroIcon, { backgroundColor: theme.bgInfoSoft }]}>
                <AppSymbol name="person.2" size={20} color={theme.accentInfo} weight="semibold" />
              </View>
              <View style={styles.flex}>
                <AppText variant="h2">1:1 Coaching Workspace</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Shared agendas, coaching notes & carry-forward action items
                </AppText>
              </View>
            </View>
          </View>

          <View style={styles.kpiRow}>
            <View style={[styles.kpiPill, { backgroundColor: theme.bgInfoSoft }]}>
              <AppText variant="micro" color={theme.textSecondary}>
                Recurring Series
              </AppText>
              <AppText variant="h3" color={theme.accentInfo} tabular>
                {seriesList.length}
              </AppText>
            </View>
            <View style={[styles.kpiPill, { backgroundColor: theme.bgVioletSoft }]}>
              <AppText variant="micro" color={theme.textSecondary}>
                Sessions
              </AppText>
              <AppText variant="h3" color={theme.accentViolet} tabular>
                {allSessions.length}
              </AppText>
            </View>
            <View style={[styles.kpiPill, { backgroundColor: theme.bgWarningSoft }]}>
              <AppText variant="micro" color={theme.textSecondary}>
                Open Actions
              </AppText>
              <AppText variant="h3" color={theme.warning} tabular>
                {openActionsCount}
              </AppText>
            </View>
          </View>
        </AppCard>

        {overviewQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : overviewQuery.isError ? (
          <ErrorState
            message={
              overviewQuery.error instanceof Error
                ? overviewQuery.error.message
                : 'Unable to load 1:1 coaching notes.'
            }
            onRetry={() => void overviewQuery.refetch()}
          />
        ) : (
          <>
            {/* Recurring Series Filter Strip */}
            {seriesList.length > 0 ? (
              <AppCard padding={14} style={styles.cardGap}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  RECURRING 1:1 SERIES
                </AppText>
                <View style={styles.chipWrap}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      impactLight();
                      setSelectedSeriesId(null);
                    }}
                    style={[
                      styles.seriesChip,
                      {
                        backgroundColor: !selectedSeriesId ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: !selectedSeriesId ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={!selectedSeriesId ? theme.textOnBrand : theme.textSecondary}
                    >
                      All Series ({allSessions.length})
                    </AppText>
                  </Pressable>
                  {seriesList.map((series: OneOnOneSeries) => {
                    const active = selectedSeriesId === series.id;
                    return (
                      <Pressable
                        key={series.id}
                        accessibilityRole="button"
                        onPress={() => {
                          impactLight();
                          setSelectedSeriesId(active ? null : series.id);
                        }}
                        style={[
                          styles.seriesChip,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppSymbol
                          name="calendar"
                          size={13}
                          color={active ? theme.textOnBrand : theme.accentInfo}
                        />
                        <AppText
                          variant="captionSemiBold"
                          color={active ? theme.textOnBrand : theme.textPrimary}
                        >
                          {series.title} · {series.cadence}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </AppCard>
            ) : null}

            {/* Sessions List */}
            {filteredSessions.length === 0 ? (
              <EmptyState
                illustration="assignments"
                title="No 1:1 Sessions Yet"
                message="Your upcoming and past 1:1 coaching check-ins, shared agendas, and action items will appear here."
              />
            ) : (
              filteredSessions.map((session: OneOnOneSessionView, idx: number) => {
                const isExpanded =
                  expandedSessionId === session.id ||
                  (expandedSessionId === null && idx === 0);
                const agendaItems = session.agendaItems || [];
                const actionItems = session.actionItems || [];
                const doneActions = actionItems.filter((a) => a.completed).length;
                const agendaDraft = agendaInputs[session.id] || '';
                const actionDraft = actionInputs[session.id] || '';

                return (
                  <AppCard key={session.id} padding={16} style={styles.cardGap}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        impactLight();
                        setExpandedSessionId(isExpanded ? '' : session.id);
                      }}
                      style={styles.sessionHeaderBtn}
                    >
                      <View style={styles.flex}>
                        <View style={styles.rowCenterGap}>
                          <AppText variant="h3" numberOfLines={2} style={styles.flex}>
                            {session.title}
                          </AppText>
                          <AppBadge
                            label={session.status.replace(/_/g, ' ').toUpperCase()}
                            tone={statusTone(session.status)}
                          />
                        </View>
                        <AppText variant="caption" color={theme.textSecondary}>
                          {formatShortDate(session.scheduledAt)}
                          {session.manager?.name ? ` · Manager: ${session.manager.name}` : ''}
                        </AppText>
                      </View>
                      <AppSymbol
                        name={isExpanded ? 'chevron.up' : 'chevron.down'}
                        size={16}
                        color={theme.textMuted}
                      />
                    </Pressable>

                    {/* Quick Counters */}
                    <View style={styles.metaStrip}>
                      <AppBadge label={`${agendaItems.length} Agenda`} tone="info" />
                      <AppBadge
                        label={`${doneActions}/${actionItems.length} Actions Done`}
                        tone={doneActions === actionItems.length && actionItems.length > 0 ? 'success' : 'warning'}
                      />
                      {session.carriedForwardCount > 0 ? (
                        <AppBadge
                          label={`${session.carriedForwardCount} Carried Forward`}
                          tone="violet"
                        />
                      ) : null}
                    </View>

                    {isExpanded ? (
                      <View style={styles.expandedBody}>
                        {/* Shared Notes (Strictly shared only — private manager notes are never rendered) */}
                        {session.sharedNotes ? (
                          <View
                            style={[
                              styles.sharedNotesBox,
                              { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                            ]}
                          >
                            <AppText variant="micro" color={theme.textSecondary}>
                              SHARED COACHING NOTES
                            </AppText>
                            <AppText variant="body" color={theme.textPrimary}>
                              {session.sharedNotes}
                            </AppText>
                          </View>
                        ) : null}

                        {/* Shared Agenda Items */}
                        <View style={styles.subSection}>
                          <AppText variant="captionSemiBold" color={theme.textSecondary}>
                            SHARED AGENDA TALKING POINTS
                          </AppText>
                          {agendaItems.length === 0 ? (
                            <AppText variant="caption" color={theme.textMuted}>
                              No talking points added yet. Add a topic below before your 1:1.
                            </AppText>
                          ) : (
                            agendaItems.map((item) => (
                              <Pressable
                                key={item.id}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: item.completed }}
                                onPress={() =>
                                  toggleAgendaMutation.mutate({
                                    sessionId: session.id,
                                    itemId: item.id,
                                    completed: !item.completed,
                                  })
                                }
                                style={[
                                  styles.checkRow,
                                  { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                                ]}
                              >
                                <AppSymbol
                                  name={item.completed ? 'checkmark.circle' : 'circle'}
                                  size={20}
                                  filled={item.completed}
                                  color={item.completed ? theme.success : theme.textMuted}
                                />
                                <View style={styles.flex}>
                                  <AppText
                                    variant="body"
                                    color={item.completed ? theme.textMuted : theme.textPrimary}
                                    style={item.completed ? styles.strikethrough : undefined}
                                  >
                                    {item.text}
                                  </AppText>
                                  <AppText variant="micro" color={theme.textMuted}>
                                    Added by {item.addedByName || item.addedBy}
                                  </AppText>
                                </View>
                              </Pressable>
                            ))
                          )}

                          <View style={styles.inlineAddRow}>
                            <TextInput
                              value={agendaDraft}
                              onChangeText={(txt) =>
                                setAgendaInputs((prev) => ({ ...prev, [session.id]: txt }))
                              }
                              placeholder="Add shared agenda topic..."
                              placeholderTextColor={theme.textMuted}
                              style={[
                                styles.inlineInput,
                                {
                                  backgroundColor: theme.bgCanvas,
                                  borderColor: theme.border,
                                  color: theme.textPrimary,
                                },
                              ]}
                            />
                            <SpringPressable
                              accessibilityRole="button"
                              accessibilityLabel="Add agenda topic"
                              disabled={!agendaDraft.trim() || addAgendaMutation.isPending}
                              onPress={() =>
                                addAgendaMutation.mutate({
                                  sessionId: session.id,
                                  text: agendaDraft.trim(),
                                })
                              }
                              style={[
                                styles.inlineAddBtn,
                                {
                                  backgroundColor: agendaDraft.trim()
                                    ? PeekGlassTokens.cobalt
                                    : theme.bgSurfaceAlt,
                                },
                              ]}
                            >
                              <AppSymbol
                                name="plus"
                                size={18}
                                color={agendaDraft.trim() ? '#FFFFFF' : theme.textMuted}
                                weight="semibold"
                              />
                            </SpringPressable>
                          </View>
                        </View>

                        {/* Interactive Action Items */}
                        <View style={styles.subSection}>
                          <AppText variant="captionSemiBold" color={theme.textSecondary}>
                            ACTION ITEMS
                          </AppText>
                          {actionItems.length === 0 ? (
                            <AppText variant="caption" color={theme.textMuted}>
                              No action items recorded for this session yet.
                            </AppText>
                          ) : (
                            actionItems.map((act) => (
                              <Pressable
                                key={act.id}
                                testID={`one-on-one-action-${act.id}`}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: act.completed }}
                                onPress={() =>
                                  toggleActionMutation.mutate({
                                    sessionId: session.id,
                                    actionId: act.id,
                                    completed: !act.completed,
                                  })
                                }
                                style={[
                                  styles.checkRow,
                                  {
                                    backgroundColor: act.completed
                                      ? theme.bgSuccessSoft
                                      : theme.bgCanvas,
                                    borderColor: act.completed ? theme.success : theme.border,
                                  },
                                ]}
                              >
                                <AppSymbol
                                  name={act.completed ? 'checkmark.square' : 'circle'}
                                  size={20}
                                  filled={act.completed}
                                  color={act.completed ? theme.success : theme.accentInfo}
                                />
                                <View style={styles.flex}>
                                  <AppText
                                    variant="bodySemiBold"
                                    color={act.completed ? theme.textMuted : theme.textPrimary}
                                    style={act.completed ? styles.strikethrough : undefined}
                                  >
                                    {act.text}
                                  </AppText>
                                  <AppText variant="micro" color={theme.textSecondary}>
                                    Owner: {act.owner === 'manager' ? 'Manager' : 'You'}
                                    {act.dueDate ? ` · Due ${formatShortDate(act.dueDate)}` : ''}
                                    {act.carriedForwardFromSessionId ? ' · Carried forward' : ''}
                                  </AppText>
                                </View>
                              </Pressable>
                            ))
                          )}

                          <View style={styles.inlineAddRow}>
                            <TextInput
                              value={actionDraft}
                              onChangeText={(txt) =>
                                setActionInputs((prev) => ({ ...prev, [session.id]: txt }))
                              }
                              placeholder="Add action item for yourself..."
                              placeholderTextColor={theme.textMuted}
                              style={[
                                styles.inlineInput,
                                {
                                  backgroundColor: theme.bgCanvas,
                                  borderColor: theme.border,
                                  color: theme.textPrimary,
                                },
                              ]}
                            />
                            <AppButton
                              label="Add"
                              variant="soft"
                              disabled={!actionDraft.trim() || addActionMutation.isPending}
                              loading={addActionMutation.isPending}
                              onPress={() =>
                                addActionMutation.mutate({
                                  sessionId: session.id,
                                  text: actionDraft.trim(),
                                })
                              }
                            />
                          </View>
                        </View>
                      </View>
                    ) : null}
                  </AppCard>
                );
              })
            )}
          </>
        )}
      </LiquidScrollView>
      <LiquidGlassBackdrop />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 60,
    gap: 14,
  },
  cardGap: { gap: 12 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowCenterGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: concentricRadius(Radius.xl, 16),
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiPill: {
    flex: 1,
    padding: 10,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    gap: 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  seriesChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sessionHeaderBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  metaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  expandedBody: {
    gap: 14,
    paddingTop: 4,
  },
  sharedNotesBox: {
    padding: 12,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  subSection: {
    gap: 8,
  },
  checkRow: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  strikethrough: {
    textDecorationLine: 'line-through',
  },
  inlineAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineInput: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  inlineAddBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
