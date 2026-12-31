import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { FilterChipBar, type FilterChipOption } from '@/components/ui/filter-chip-bar';
import {
  MorphSegmentedControl,
  MotionLayoutView,
  SpringPressable,
} from '@/components/ui/motion-primitives';
import { ApprovalCardSkeleton, CalendarSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { concentricRadius, DarkTheme, LightTheme, Radius } from '@/theme/tokens';
import { openProtectedOrExternalUrl } from '@/utils/external-links';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { asNum, asStr, formatShortDate } from './helpers';

const MONTHS = [
  { key: 'all', label: 'All' },
  { key: '1', label: 'Jan' },
  { key: '2', label: 'Feb' },
  { key: '3', label: 'Mar' },
  { key: '4', label: 'Apr' },
  { key: '5', label: 'May' },
  { key: '6', label: 'Jun' },
  { key: '7', label: 'Jul' },
  { key: '8', label: 'Aug' },
  { key: '9', label: 'Sep' },
  { key: '10', label: 'Oct' },
  { key: '11', label: 'Nov' },
  { key: '12', label: 'Dec' },
] as const;

function resolveHolidayVisual(typeRaw: string): { icon: AppSymbolName; tone: 'success' | 'info' | 'warning' | 'violet' } {
  const t = typeRaw.toLowerCase();
  if (t.includes('national')) return { icon: 'flag', tone: 'success' };
  if (t.includes('optional') || t.includes('restricted')) return { icon: 'star', tone: 'warning' };
  if (t.includes('company')) return { icon: 'building', tone: 'violet' };
  return { icon: 'calendar', tone: 'info' };
}

function formatDayAndMonth(isoRaw: unknown): { day: string; mon: string; weekday: string } {
  const raw = asStr(isoRaw);
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) {
    return { day: '--', mon: '---', weekday: '' };
  }
  return {
    day: String(dt.getDate()).padStart(2, '0'),
    mon: dt.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase(),
    weekday: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
  };
}

export function EssAnnouncementsSection() {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'all' | 'high_priority' | 'featured' | 'upcoming'>('all');
  const [search, setSearch] = useState('');
  const [selectedNotice, setSelectedNotice] = useState<Record<string, unknown> | null>(null);
  const [ackComment, setAckComment] = useState('');

  const annQuery = useQuery({
    queryKey: ['ess-announcements', tab, search],
    queryFn: () => hrmsApi.getOrgAnnouncements({ tab, search }),
  });

  const detailQuery = useQuery({
    queryKey: ['ess-announcement-detail', asStr(selectedNotice?.id)],
    queryFn: () => hrmsApi.getOrgAnnouncementDetail(asStr(selectedNotice?.id)),
    enabled: Boolean(selectedNotice?.id),
  });

  const viewMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.recordAnnouncementView(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ess-announcements'] });
    },
  });

  const ackMutation = useMutation({
    mutationFn: ({ id, comments }: { id: string; comments: string }) =>
      hrmsApi.acknowledgeAnnouncement(id, comments),
    onSuccess: async () => {
      notifySuccess();
      showSuccessToast('Announcement acknowledged', 'Your confirmation has been recorded.');
      setSelectedNotice((prev) =>
        prev ? { ...prev, hasAcknowledged: true, acknowledgedAt: new Date().toISOString() } : null
      );
      setAckComment('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-announcements'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-announcement-detail'] }),
      ]);
    },
    onError: (err: unknown) => {
      notifyError();
      showErrorToast(
        'Acknowledgement failed',
        err instanceof Error ? err.message : 'Unable to acknowledge announcement.'
      );
    },
  });

  const filterOptions = useMemo<readonly FilterChipOption<'all' | 'high_priority' | 'featured' | 'upcoming'>[]>(
    () => [
      { value: 'all', label: 'All Notices' },
      { value: 'high_priority', label: 'High Priority', icon: 'exclamationmark.triangle' },
      { value: 'featured', label: 'Pinned', icon: 'pin' },
      { value: 'upcoming', label: 'Upcoming', icon: 'clock' },
    ],
    []
  );

  const openNotice = (notice: Record<string, unknown>) => {
    impactLight();
    setSelectedNotice(notice);
    setAckComment('');
    const id = asStr(notice.id);
    if (id) {
      viewMutation.mutate(id);
    }
  };

  const activeDetail = (detailQuery.data && Object.keys(detailQuery.data).length > 0
    ? detailQuery.data
    : selectedNotice) as Record<string, unknown> | null;
  const activeAcked = Boolean(
    activeDetail?.hasAcknowledged || activeDetail?.acknowledged || activeDetail?.isAcknowledged
  );
  const activeAttachmentUrl = asStr(activeDetail?.attachmentUrl);
  const list = annQuery.data || [];

  return (
    <MotionLayoutView style={styles.stack}>
      <AppInput
        variant="search"
        value={search}
        onChangeText={setSearch}
        placeholder="Search company announcements..."
        clearable
      />

      <FilterChipBar options={filterOptions} value={tab} onChange={setTab} />

      {annQuery.isLoading ? (
        <ApprovalCardSkeleton count={3} />
      ) : annQuery.isError ? (
        <ErrorState
          message="Unable to load company announcements."
          onRetry={() => void annQuery.refetch()}
        />
      ) : list.length === 0 ? (
        <EmptyState
          title="No Announcements"
          message="Company-wide broadcasts and policy notices will appear here."
        />
      ) : (
        <View style={styles.cardList}>
          {list.map((ann, idx) => {
            const id = asStr(ann.id);
            const acked = Boolean(ann.hasAcknowledged || ann.acknowledged || ann.isAcknowledged);
            const priority = asStr(ann.priority, 'normal').toLowerCase();
            const isUrgent = priority === 'urgent' || priority === 'high';
            const views = asNum(ann.viewCount, 0);
            const hasAttachment = Boolean(asStr(ann.attachmentUrl));
            return (
              <SpringPressable
                key={id || String(idx)}
                accessibilityRole="button"
                accessibilityLabel={`Read announcement ${asStr(ann.title, 'Announcement')}`}
                onPress={() => openNotice(ann)}
              >
                <AppCard padding={16} style={styles.noticeCard}>
                  <View style={styles.rowBetween}>
                    <View style={styles.badgeRow}>
                      {ann.isPinned ? <AppBadge label="PINNED" tone="info" /> : null}
                      <AppBadge
                        label={priority.toUpperCase()}
                        tone={isUrgent ? 'danger' : 'neutral'}
                      />
                      <AppBadge
                        label={acked ? 'ACKNOWLEDGED' : 'PENDING REVIEW'}
                        tone={acked ? 'success' : 'warning'}
                      />
                    </View>
                    <AppText variant="caption" color={theme.textMuted} tabular>
                      {formatShortDate(ann.publishDate || ann.createdAt)}
                    </AppText>
                  </View>

                  <AppText variant="cardTitle" color={theme.textPrimary} numberOfLines={2}>
                    {asStr(ann.title, 'Announcement')}
                  </AppText>
                  <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
                    {asStr(ann.summary || ann.content, 'Tap to read full company notice.')}
                  </AppText>

                  <View style={styles.noticeFooter}>
                    <View style={styles.metaPill}>
                      <AppSymbol name="eye" size={14} color={theme.textMuted} />
                      <AppText variant="caption" color={theme.textMuted} tabular>
                        {`${views} ${views === 1 ? 'view' : 'views'}`}
                      </AppText>
                    </View>
                    {hasAttachment ? (
                      <View style={styles.metaPill}>
                        <AppSymbol name="paperclip" size={14} color={theme.brandPrimary} />
                        <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                          Attachment
                        </AppText>
                      </View>
                    ) : null}
                    <View style={styles.flexOne} />
                    <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                      Read Notice
                    </AppText>
                    <AppSymbol name="chevron.right" size={14} color={theme.brandPrimary} weight="semibold" />
                  </View>
                </AppCard>
              </SpringPressable>
            );
          })}
        </View>
      )}

      {/* Announcement Detail Modal Sheet */}
      <Modal
        visible={Boolean(selectedNotice)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelectedNotice(null)}
      >
        <View style={[styles.modalRoot, { backgroundColor: resolved.bgCanvas }]}>
          <View style={[styles.modalHeader, { borderBottomColor: resolved.borderSubtle }]}>
            <AppText variant="cardTitle" color={theme.textPrimary} style={styles.flexOne} numberOfLines={1}>
              Announcement Details
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close announcement details"
              onPress={() => setSelectedNotice(null)}
              style={[styles.closeBtn, { backgroundColor: resolved.bgSurfaceAlt }]}
            >
              <AppSymbol name="xmark" size={16} color={resolved.textPrimary} weight="semibold" />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
            {activeDetail ? (
              <>
                <View style={[styles.detailHero, { backgroundColor: resolved.bgBrandSoft, borderColor: resolved.borderSubtle }]}>
                  <View style={styles.badgeRow}>
                    <AppBadge
                      label={asStr(activeDetail.priority, 'normal').toUpperCase()}
                      tone={['urgent', 'high'].includes(asStr(activeDetail.priority).toLowerCase()) ? 'danger' : 'info'}
                    />
                    <AppBadge
                      label={activeAcked ? 'ACKNOWLEDGED' : 'ACTION REQUIRED'}
                      tone={activeAcked ? 'success' : 'warning'}
                    />
                  </View>
                  <AppText variant="h2" color={theme.textPrimary}>
                    {asStr(activeDetail.title, 'Announcement')}
                  </AppText>
                  <View style={styles.metaRow}>
                    <AppText variant="caption" color={theme.textSecondary}>
                      {`By ${asStr(activeDetail.authorName, 'Management / HR')}`}
                    </AppText>
                    <AppText variant="caption" color={theme.textMuted}>
                      ·
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary} tabular>
                      {formatShortDate(activeDetail.publishDate || activeDetail.createdAt)}
                    </AppText>
                    <AppText variant="caption" color={theme.textMuted}>
                      ·
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary} tabular>
                      {`${asNum(activeDetail.viewCount, 0)} views`}
                    </AppText>
                  </View>
                </View>

                <AppCard padding={16}>
                  <AppText variant="body" color={theme.textPrimary} selectable>
                    {asStr(activeDetail.content || activeDetail.summary, 'No announcement body provided.')}
                  </AppText>
                </AppCard>

                {activeAttachmentUrl ? (
                  <AppButton
                    label="Open Attached Document / PDF"
                    variant="outline"
                    icon={<AppSymbol name="doc" size={16} color={resolved.brandPrimary} />}
                    onPress={async () => {
                      const res = await openProtectedOrExternalUrl(
                        activeAttachmentUrl,
                        `${asStr(activeDetail.title, 'announcement')}-attachment`
                      );
                      if (!res.opened) {
                        notifyError();
                        showErrorToast(
                          'Unable to open attachment',
                          res.fallbackMessage || 'Could not download announcement attachment.'
                        );
                      }
                    }}
                  />
                ) : null}

                {activeAcked ? (
                  <View
                    style={[
                      styles.ackedBanner,
                      { backgroundColor: resolved.bgSuccessSoft, borderColor: resolved.success },
                    ]}
                  >
                    <AppSymbol name="checkmark.circle" filled size={18} color={resolved.success} />
                    <AppText variant="captionSemiBold" color={resolved.success} style={styles.flexOne}>
                      {`Acknowledged${activeDetail.acknowledgedAt ? ` on ${formatShortDate(activeDetail.acknowledgedAt)}` : ''}`}
                    </AppText>
                  </View>
                ) : (
                  <View style={styles.ackForm}>
                    <AppInput
                      label="Acknowledgement Note (Optional)"
                      variant="multiline"
                      value={ackComment}
                      onChangeText={setAckComment}
                      placeholder="Add an optional confirmation note..."
                      maxLength={200}
                      showCounter
                    />
                    <AppButton
                      label={ackMutation.isPending ? 'Recording...' : 'Acknowledge Announcement'}
                      variant="primary"
                      loading={ackMutation.isPending}
                      onPress={() => {
                        const id = asStr(activeDetail.id);
                        if (id) ackMutation.mutate({ id, comments: ackComment });
                      }}
                    />
                  </View>
                )}
              </>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </MotionLayoutView>
  );
}

export function EssHolidaysSection() {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const currentYear = new Date().getFullYear();

  const [viewMode, setViewMode] = useState<'holidays' | 'events'>('holidays');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [search, setSearch] = useState('');

  const holQuery = useQuery({
    queryKey: ['ess-holidays-meta', selectedYear, selectedMonth, search],
    queryFn: () =>
      hrmsApi.getOrgHolidaysWithMeta({
        year: selectedYear,
        month: selectedMonth === 'all' ? 'all' : Number(selectedMonth),
        search,
        includeEvents: true,
      }),
  });

  const monthCounts = holQuery.data?.monthCounts || {};
  const monthOptions = useMemo<readonly FilterChipOption<string>[]>(
    () =>
      MONTHS.map((m) => ({
        value: m.key,
        label: m.label,
        count: m.key === 'all' ? holQuery.data?.total : monthCounts[m.key],
      })),
    [holQuery.data?.total, monthCounts]
  );

  const yearOptions = useMemo<readonly FilterChipOption<string>[]>(
    () => [
      { value: String(currentYear - 1), label: String(currentYear - 1) },
      { value: String(currentYear), label: String(currentYear) },
      { value: String(currentYear + 1), label: String(currentYear + 1) },
    ],
    [currentYear]
  );

  const holidays = holQuery.data?.data || [];
  const upcomingEvents = holQuery.data?.upcomingEvents || [];

  return (
    <MotionLayoutView style={styles.stack}>
      <MorphSegmentedControl<'holidays' | 'events'>
        value={viewMode}
        onChange={setViewMode}
        options={[
          { value: 'holidays', label: `Holidays (${holQuery.data?.total ?? holidays.length})` },
          { value: 'events', label: `Events (${upcomingEvents.length})` },
        ]}
      />

      {viewMode === 'holidays' ? (
        <>
          <View style={styles.rowBetween}>
            <AppText variant="cardTitle" color={theme.textPrimary}>
              {`Holidays in ${selectedYear}`}
            </AppText>
            <AppBadge
              label={`${holQuery.data?.upcomingCount ?? 0} UPCOMING`}
              tone="success"
            />
          </View>

          <FilterChipBar
            options={yearOptions}
            value={String(selectedYear)}
            onChange={(val) => setSelectedYear(Number(val))}
          />

          <AppInput
            variant="search"
            value={search}
            onChangeText={setSearch}
            placeholder="Search holiday by name or type..."
            clearable
          />

          <FilterChipBar options={monthOptions} value={selectedMonth} onChange={setSelectedMonth} />

          {holQuery.isLoading ? (
            <CalendarSkeleton />
          ) : holQuery.isError ? (
            <ErrorState
              message="Unable to load company holidays."
              onRetry={() => void holQuery.refetch()}
            />
          ) : holidays.length === 0 ? (
            <EmptyState
              title="No Holidays Found"
              message="Try choosing another month, year, or clearing your search."
            />
          ) : (
            <View style={styles.gridTwoCol}>
              {holidays.map((h, idx) => {
                const { day, mon, weekday } = formatDayAndMonth(h.date || h.holidayDate);
                const typeLabel = asStr(h.type, 'Public');
                const vis = resolveHolidayVisual(typeLabel);
                const tileBg =
                  vis.tone === 'success'
                    ? resolved.bgSuccessSoft
                    : vis.tone === 'warning'
                      ? resolved.bgWarningSoft
                      : vis.tone === 'violet'
                        ? resolved.bgAiSoft
                        : resolved.bgInfoSoft;
                const tileFg =
                  vis.tone === 'success'
                    ? resolved.success
                    : vis.tone === 'warning'
                      ? resolved.warning
                      : vis.tone === 'violet'
                        ? resolved.aiAccent
                        : resolved.accentInfo;

                return (
                  <View key={asStr(h.id) || String(idx)} style={styles.gridCell}>
                    <AppCard padding={14} style={styles.holidayCard}>
                      <View style={styles.rowBetween}>
                        <View style={[styles.dateBadge, { backgroundColor: tileBg }]}>
                          <AppText variant="h2" color={tileFg} tabular>
                            {day}
                          </AppText>
                          <AppText variant="captionSemiBold" color={tileFg}>
                            {mon}
                          </AppText>
                        </View>
                        <View style={[styles.holidayIconCircle, { backgroundColor: tileBg }]}>
                          <AppSymbol name={vis.icon} size={18} color={tileFg} weight="semibold" />
                        </View>
                      </View>

                      <View style={styles.holidayBody}>
                        <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={2}>
                          {asStr(h.name || h.title, 'Holiday')}
                        </AppText>
                        <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                          {[weekday, asStr(h.branchName, 'All Branches')].filter(Boolean).join(' · ')}
                        </AppText>
                      </View>

                      <AppBadge label={typeLabel.toUpperCase()} tone={vis.tone} />
                    </AppCard>
                  </View>
                );
              })}
            </View>
          )}
        </>
      ) : holQuery.isLoading ? (
        <ApprovalCardSkeleton count={3} />
      ) : holQuery.isError ? (
        <ErrorState
          message="Unable to load upcoming company events."
          onRetry={() => void holQuery.refetch()}
        />
      ) : upcomingEvents.length === 0 ? (
        <EmptyState
          title="No Upcoming Events"
          message="Company calendar events and scheduled milestones will appear here."
        />
      ) : (
        <View style={styles.cardList}>
          {upcomingEvents.map((ev, idx) => {
            const { day, mon, weekday } = formatDayAndMonth(ev.startDate);
            return (
              <AppCard key={asStr(ev.id) || String(idx)} padding={14} style={styles.eventCard}>
                <View style={styles.eventRow}>
                  <View style={[styles.dateBadge, { backgroundColor: resolved.bgBrandSoft }]}>
                    <AppText variant="h2" color={resolved.brandPrimary} tabular>
                      {day}
                    </AppText>
                    <AppText variant="captionSemiBold" color={resolved.brandPrimary}>
                      {mon}
                    </AppText>
                  </View>
                  <View style={styles.flexOne}>
                    <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={2}>
                      {asStr(ev.title, 'Company Event')}
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                      {[weekday, asStr(ev.location || ev.category, 'Workspace')].filter(Boolean).join(' · ')}
                    </AppText>
                    {ev.description ? (
                      <AppText variant="caption" color={theme.textMuted} numberOfLines={2}>
                        {asStr(ev.description)}
                      </AppText>
                    ) : null}
                  </View>
                </View>
              </AppCard>
            );
          })}
        </View>
      )}
    </MotionLayoutView>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 12,
  },
  cardList: {
    gap: 10,
  },
  noticeCard: {
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  noticeFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  flexOne: {
    flex: 1,
  },
  modalRoot: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  detailHero: {
    padding: 16,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  ackedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  ackForm: {
    gap: 12,
  },
  gridTwoCol: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -5,
    rowGap: 10,
  },
  gridCell: {
    width: '50%',
    paddingHorizontal: 5,
  },
  holidayCard: {
    gap: 10,
    height: '100%',
    justifyContent: 'space-between',
  },
  dateBadge: {
    minWidth: 52,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: concentricRadius(Radius.lg, 10),
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  holidayIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  holidayBody: {
    gap: 3,
  },
  eventCard: {
    gap: 6,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
