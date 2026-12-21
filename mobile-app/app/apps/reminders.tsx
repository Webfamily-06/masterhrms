import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

interface Reminder {
  id: string;
  message: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: string;
  dueAt: string;
}

function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function formatDueAt(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return 'Scheduled';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function normalizeReminder(row: Record<string, unknown>, idx: number): Reminder {
  const priorityRaw = asStr(row.priority, 'MEDIUM').toUpperCase();
  const priority: Reminder['priority'] =
    priorityRaw === 'LOW' || priorityRaw === 'HIGH' || priorityRaw === 'URGENT'
      ? (priorityRaw as Reminder['priority'])
      : 'MEDIUM';
  return {
    id: asStr(row.id) || asStr(row._id) || `rem-${idx}`,
    message: asStr(row.message) || asStr(row.title, 'Reminder'),
    priority,
    status: asStr(row.status) ? asStr(row.status).toUpperCase() : row.completed ? 'COMPLETED' : 'PENDING',
    dueAt: formatDueAt(row.dueDate || row.dueAt || row.remindAt),
  };
}

export default function RemindersAppScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'PENDING' | 'COMPLETED' | 'ALL'>('PENDING');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<Reminder['priority']>('HIGH');
  const [dueDateStr, setDueDateStr] = useState(() => {
    const tmr = new Date(Date.now() + 24 * 3600 * 1000);
    return tmr.toISOString().slice(0, 10);
  });
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingDismiss, setPendingDismiss] = useState<{ id: string; message: string } | null>(null);
  const dismissTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    data: rawReminders = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['app-reminders'],
    queryFn: () => hrmsApi.getReminders(),
  });

  const reminders = useMemo(
    () => (Array.isArray(rawReminders) ? rawReminders.map((row, idx) => normalizeReminder(row, idx)) : []),
    [rawReminders]
  );

  const filtered = useMemo(
    () =>
      reminders
        .filter((r) => r.status !== 'DISMISSED')
        .filter((r) => r.id !== pendingDismiss?.id)
        .filter((r) => filter === 'ALL' || r.status === filter),
    [reminders, filter, pendingDismiss?.id]
  );

  const createMutation = useMutation({
    mutationFn: (text: string) => {
      const parsed = Date.parse(dueDateStr.trim());
      const dueIso = Number.isNaN(parsed)
        ? new Date(Date.now() + 24 * 3600 * 1000).toISOString()
        : new Date(`${dueDateStr.trim()}T09:00:00`).toISOString();
      return hrmsApi.createReminder({
        message: text,
        priority,
        dueAt: dueIso,
      });
    },
    onSuccess: async () => {
      notifySuccess();
      setMessage('');
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['app-reminders'] });
    },
    onError: (err: unknown) => {
      notifyError();
      setActionError(err instanceof Error ? err.message : 'Unable to save reminder.');
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.completeReminder(id),
    onSuccess: async () => {
      notifySuccess();
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['app-reminders'] });
    },
    onError: (err: unknown) => {
      notifyError();
      setActionError(err instanceof Error ? err.message : 'Unable to complete reminder.');
    },
  });

  const dismissMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.dismissReminder(id),
    onSuccess: async () => {
      notifySuccess();
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['app-reminders'] });
    },
    onError: (err: unknown) => {
      notifyError();
      setActionError(err instanceof Error ? err.message : 'Unable to dismiss reminder.');
    },
  });

  const scheduleDismiss = (item: { id: string; message: string }) => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      if (pendingDismiss) {
        dismissMutation.mutate(pendingDismiss.id);
      }
    }
    notifySuccess();
    setPendingDismiss(item);
    dismissTimerRef.current = setTimeout(() => {
      dismissMutation.mutate(item.id);
      setPendingDismiss(null);
      dismissTimerRef.current = null;
    }, 4500);
  };

  const handleUndoDismiss = () => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    setPendingDismiss(null);
  };

  const handleAdd = () => {
    if (!message.trim() || createMutation.isPending) return;
    setActionError(null);
    createMutation.mutate(message.trim());
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'My Reminders' }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <View style={styles.filterRow}>
          {(['PENDING', 'COMPLETED', 'ALL'] as const).map((tab) => {
            const active = filter === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => setFilter(tab)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                    borderColor: active ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                  {tab}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <AppCard padding={12} style={{ gap: 10 }}>
          <View style={styles.quickAdd}>
            <TextInput
              value={message}
              onChangeText={setMessage}
              placeholder="Remind me to..."
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              returnKeyType="done"
              onSubmitEditing={handleAdd}
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <AppButton
              label={createMutation.isPending ? 'Saving...' : 'Save'}
              variant="primary"
              loading={createMutation.isPending}
              onPress={handleAdd}
              icon={<AppSymbol name="plus" size={16} color={theme.textOnBrand}  weight="medium" />}
              style={styles.addBtn}
            />
          </View>
          <View style={styles.filterRow}>
            {(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map((pr) => {
              const active = priority === pr;
              return (
                <Pressable
                  key={pr}
                  onPress={() => setPriority(pr)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                      borderColor: active ? theme.accentInfo : theme.border,
                    },
                  ]}
                >
                  <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                    {pr}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.quickAdd}>
            <TextInput
              value={dueDateStr}
              onChangeText={setDueDateStr}
              placeholder="Due date (YYYY-MM-DD)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <Pressable
              onPress={() => setDueDateStr(new Date().toISOString().slice(0, 10))}
              style={[styles.presetBtn, { borderColor: theme.border, backgroundColor: theme.bgCanvas }]}
            >
              <AppText variant="micro" color={theme.textSecondary}>Today</AppText>
            </Pressable>
            <Pressable
              onPress={() => setDueDateStr(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10))}
              style={[styles.presetBtn, { borderColor: theme.border, backgroundColor: theme.bgCanvas }]}
            >
              <AppText variant="micro" color={theme.textSecondary}>+7d</AppText>
            </Pressable>
          </View>
        </AppCard>

        {actionError ? (
          <AppText variant="caption" color={theme.danger}>
            {actionError}
          </AppText>
        ) : null}

        {pendingDismiss ? (
          <View
            style={[
              styles.undoRow,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <AppText variant="caption" color={theme.textSecondary} style={styles.flex} numberOfLines={1}>
              Dismissed “{pendingDismiss.message}”
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Undo dismiss reminder"
              onPress={handleUndoDismiss}
              hitSlop={8}
            >
              <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                Undo
              </AppText>
            </Pressable>
          </View>
        ) : null}

        {isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : 'Unable to load reminders.'}
            onRetry={() => void refetch()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No Reminders"
            message={`No ${filter === 'ALL' ? '' : filter.toLowerCase() + ' '}reminders found.`}
          />
        ) : (
          <GroupedSection title="Reminders" allowViewToggle>
            {filtered.map((item) => (
              <GroupedRow key={item.id}>
                <View style={styles.rowBetween}>
                  <AppBadge
                    label={item.priority}
                    tone={item.priority === 'URGENT' ? 'danger' : item.priority === 'HIGH' ? 'warning' : 'info'}
                  />
                  <AppText variant="micro" color={theme.textMuted}>
                    {item.dueAt}
                  </AppText>
                </View>
                <View style={styles.msgRow}>
                  <AppSymbol name="bell.badge" size={18} color={theme.warning} weight="medium" />
                  <AppText variant="bodySemiBold" style={styles.flex}>
                    {item.message}
                  </AppText>
                </View>
                {item.status === 'PENDING' ? (
                  <View style={styles.actions}>
                    <AppButton
                      label="Mark Done"
                      variant="success"
                      loading={completeMutation.isPending}
                      onPress={() => completeMutation.mutate(item.id)}
                      icon={<AppSymbol name="checkmark" size={16} color={theme.textOnBrand} weight="semibold" />}
                      style={styles.flex}
                    />
                    <AppButton
                      label="Dismiss"
                      variant="outline"
                      loading={dismissMutation.isPending}
                      onPress={() => scheduleDismiss({ id: item.id, message: item.message })}
                      icon={<AppSymbol name="trash" size={16} color={theme.textSecondary} weight="medium" />}
                      style={styles.flex}
                    />
                  </View>
                ) : null}
              </GroupedRow>
            ))}
          </GroupedSection>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  quickAdd: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: {
    flex: 1,
    height: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  presetBtn: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addBtn: { minHeight: 46 },
  remCard: { gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  msgRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actions: { flexDirection: 'row', gap: 10 },
  undoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
