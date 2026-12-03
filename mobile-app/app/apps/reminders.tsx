import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BellRing, Check, Plus, Trash2 } from 'lucide-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';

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
  const [actionError, setActionError] = useState<string | null>(null);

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
        .filter((r) => filter === 'ALL' || r.status === filter),
    [reminders, filter]
  );

  const createMutation = useMutation({
    mutationFn: (text: string) =>
      hrmsApi.createReminder({
        message: text,
        priority: 'HIGH',
        dueAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      }),
    onSuccess: async () => {
      setMessage('');
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['app-reminders'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : 'Unable to save reminder.');
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.completeReminder(id),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['app-reminders'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : 'Unable to complete reminder.');
    },
  });

  const dismissMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.dismissReminder(id),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['app-reminders'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : 'Unable to dismiss reminder.');
    },
  });

  const handleAdd = () => {
    if (!message.trim() || createMutation.isPending) return;
    setActionError(null);
    createMutation.mutate(message.trim());
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <ScreenHeader
        title="My Reminders"
        subtitle="Smart HR & Personal Follow-Ups"
        rightSlot={<AppBadge label={`${filtered.length} Shown`} tone="warning" />}
      />

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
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
                <AppText variant="micro" color={active ? '#FFFFFF' : theme.textSecondary}>
                  {tab}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <AppCard padding={12} style={styles.quickAdd}>
          <TextInput
            value={message}
            onChangeText={setMessage}
            placeholder="Remind me to..."
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
          />
          <AppButton
            label={createMutation.isPending ? 'Saving...' : 'Save'}
            variant="primary"
            loading={createMutation.isPending}
            onPress={handleAdd}
            icon={<Plus size={16} color="#FFFFFF" />}
            style={styles.addBtn}
          />
        </AppCard>

        {actionError ? (
          <AppText variant="caption" color={theme.danger}>
            {actionError}
          </AppText>
        ) : null}

        {isLoading ? (
          <LoadingState message="Loading reminders..." />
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
          filtered.map((item) => (
            <AppCard key={item.id} padding={14} style={styles.remCard}>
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
                <BellRing size={18} color={theme.warning} />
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
                    icon={<Check size={16} color="#FFFFFF" />}
                    style={styles.flex}
                  />
                  <AppButton
                    label="Dismiss"
                    variant="outline"
                    loading={dismissMutation.isPending}
                    onPress={() => dismissMutation.mutate(item.id)}
                    icon={<Trash2 size={16} color={theme.textSecondary} />}
                    style={styles.flex}
                  />
                </View>
              ) : null}
            </AppCard>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
  },
  quickAdd: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: {
    flex: 1,
    height: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  addBtn: { minHeight: 46 },
  remCard: { gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  msgRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actions: { flexDirection: 'row', gap: 10 },
});
