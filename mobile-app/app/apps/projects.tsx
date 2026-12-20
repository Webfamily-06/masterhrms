import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphSegmentedControl,
  type MorphSegmentOption,
  RollingNumber,
  SharedElementSource,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, type MobileProjectSummary } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { canAccessSuperAppModule, hasPermission } from '@/utils/permissions';

type PortfolioFilter = 'active' | 'favorites' | 'archived';

const FILTER_OPTIONS: readonly MorphSegmentOption<PortfolioFilter>[] = [
  { value: 'active', label: 'Active', icon: 'kanban' },
  { value: 'favorites', label: 'Favorites', icon: 'star.fill' },
  { value: 'archived', label: 'Archived', icon: 'archivebox' },
];

const dueFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function healthMeta(health?: string): { label: string; tone: BadgeTone } {
  const s = (health || 'on_track').toLowerCase();
  if (s === 'off_track') return { label: 'OFF TRACK', tone: 'danger' };
  if (s === 'at_risk') return { label: 'AT RISK', tone: 'warning' };
  return { label: 'ON TRACK', tone: 'success' };
}

function priorityTone(priority?: string): BadgeTone {
  const p = (priority || 'medium').toLowerCase();
  if (p === 'critical') return 'danger';
  if (p === 'high') return 'warning';
  if (p === 'low') return 'neutral';
  return 'info';
}

function formatDue(raw?: string): string {
  if (!raw) return 'Open schedule';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return dueFormatter.format(d);
}

export default function ProjectsPortfolioHubScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const mobileBootstrap = useAppStore((s) => s.mobileBootstrap);

  const moduleAllowed = canAccessSuperAppModule(user, 'projects', mobileBootstrap);
  const canCreateProject = hasPermission(user, 'project.projects.create');

  const [filter, setFilter] = useState<PortfolioFilter>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [timerElapsedSec, setTimerElapsedSec] = useState(0);
  const [timerFeedback, setTimerFeedback] = useState<string | null>(null);

  const projectsQuery = useQuery({
    queryKey: ['mobile-projects'],
    queryFn: () => hrmsApi.getMobileProjects(),
    enabled: moduleAllowed,
  });

  const activeTimerQuery = useQuery({
    queryKey: ['project-active-timer'],
    queryFn: () => hrmsApi.getActiveProjectTimer(),
    enabled: moduleAllowed,
  });

  useEffect(() => {
    const startedAt = activeTimerQuery.data?.startedAt;
    if (!startedAt) {
      setTimerElapsedSec(0);
      return;
    }
    const calc = () =>
      Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
    setTimerElapsedSec(calc());
    const id = setInterval(() => setTimerElapsedSec(calc()), 1000);
    return () => clearInterval(id);
  }, [activeTimerQuery.data?.startedAt]);

  const stopTimerMutation = useMutation({
    mutationFn: () => hrmsApi.stopProjectTimer(),
    onSuccess: async (res) => {
      void notifySuccess();
      setTimerFeedback(
        typeof res.message === 'string' ? res.message : 'Timer stopped & logged to Timesheets.'
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['project-active-timer'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-my-timesheets'] }),
      ]);
    },
    onError: (err) => {
      void notifyError();
      setTimerFeedback(err instanceof Error ? err.message : 'Failed to stop active timer.');
    },
  });

  const favoriteMutation = useMutation({
    mutationFn: ({ id, nextFavorite }: { id: string; nextFavorite: boolean }) =>
      hrmsApi.updateMobileProjectMeta(id, { isFavorite: nextFavorite }),
    onSuccess: async () => {
      void impactLight();
      await queryClient.invalidateQueries({ queryKey: ['mobile-projects'] });
    },
    onError: () => void notifyError(),
  });

  const allProjects = useMemo(() => projectsQuery.data || [], [projectsQuery.data]);

  const visibleProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allProjects.filter((p) => {
      if (p.isDeleted) return false;
      if (filter === 'archived' && !p.isArchived) return false;
      if (filter !== 'archived' && p.isArchived) return false;
      if (filter === 'favorites' && !p.isFavorite) return false;
      if (q) {
        const hay = `${p.name} ${p.description || ''} ${p.clientName || ''}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [allProjects, filter, searchQuery]);

  const portfolioStats = useMemo(() => {
    const activeList = allProjects.filter((p) => !p.isDeleted && !p.isArchived);
    const totalBudget = activeList.reduce((acc, p) => acc + Number(p.budget || 0), 0);
    const avgProgress =
      activeList.length > 0
        ? Math.round(activeList.reduce((acc, p) => acc + Number(p.progress || 0), 0) / activeList.length)
        : 0;
    const totalTasks = activeList.reduce((acc, p) => acc + Number(p.taskCount || 0), 0);
    return {
      count: activeList.length,
      totalBudget,
      avgProgress,
      totalTasks,
    };
  }, [allProjects]);

  const renderProjectCard = useCallback(
    ({ item, index }: ListRenderItemInfo<MobileProjectSummary>) => {
      const health = healthMeta(item.healthStatus);
      const prog = Math.max(0, Math.min(100, Math.round(Number(item.progress || 0))));
      const budget = Number(item.budget || 0);
      const tag = `project-${item.id}`;
      const isPersonal = item.id === 'my-workspace-tasks';

      return (
        <StaggerReveal index={Math.min(index, 8)}>
          <SharedElementSource
            tag={tag}
            testID={`project-card-${item.id}`}
            accessibilityLabel={`Open project ${item.name}`}
            onPress={() =>
              router.push(`/apps/projects/${encodeURIComponent(item.id)}` as never)
            }
          >
            <AppCard padding={16} style={styles.projectCard}>
              <View style={styles.cardTopRow}>
                <View style={styles.titleCluster}>
                  <View
                    style={[
                      styles.colorDot,
                      { backgroundColor: item.color || theme.brandPrimary },
                    ]}
                  />
                  <View style={styles.flex}>
                    <AppText variant="cardTitle" numberOfLines={1}>
                      {item.name}
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                      {item.clientName || 'Internal Workspace'} · Due {formatDue(item.dueDate)}
                    </AppText>
                  </View>
                </View>

                {!isPersonal ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={item.isFavorite ? 'Remove favorite' : 'Favorite project'}
                    onPress={() =>
                      favoriteMutation.mutate({
                        id: item.id,
                        nextFavorite: !item.isFavorite,
                      })
                    }
                    style={[styles.starBtn, { backgroundColor: theme.bgSurfaceAlt }]}
                  >
                    <AppSymbol
                      name="star"
                      size={16}
                      filled={Boolean(item.isFavorite)}
                      color={item.isFavorite ? theme.warning : theme.textMuted}
                      weight="semibold"
                    />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.badgeRow}>
                <AppBadge label={health.label} tone={health.tone} />
                <AppBadge
                  label={(item.priority || 'MEDIUM').toUpperCase()}
                  tone={priorityTone(item.priority)}
                />
                {budget > 0 ? (
                  <AppBadge
                    label={`₹${Math.round(budget).toLocaleString('en-IN')}`}
                    tone="info"
                  />
                ) : null}
              </View>

              <View style={styles.progressWrap}>
                <View style={styles.progressLabels}>
                  <AppText variant="micro" color={theme.textSecondary}>
                    {Number(item.doneCount || 0)}/{Number(item.taskCount || 0)} Tasks Completed
                  </AppText>
                  <AppText variant="captionSemiBold" tabular color={theme.brandPrimary}>
                    {prog}%
                  </AppText>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: theme.bgSurfaceAlt }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${prog}%`,
                        backgroundColor: prog >= 100 ? theme.success : theme.brandPrimary,
                      },
                    ]}
                  />
                </View>
              </View>
            </AppCard>
          </SharedElementSource>
        </StaggerReveal>
      );
    },
    [favoriteMutation, router, theme]
  );

  if (!moduleAllowed) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'Projects Workspace' }} />
        <View style={styles.padded}>
          <EmptyState
            illustration="permissions"
            title="Projects Module Restricted"
            message="Enable the Projects module or request Projects access from your workspace administrator."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen
        options={{
          title: 'Projects Portfolio',
          headerLargeTitle: true,
        }}
      />
      {canCreateProject ? (
        <HeaderToolbar
          placement="right"
          items={[
            {
              key: 'new-project',
              icon: 'plus',
              accessibilityLabel: 'Create New Project',
              onPress: () => router.push('/sheets/create-project' as never),
            },
          ]}
        />
      ) : null}

      <FlashList
        data={visibleProjects}
        keyExtractor={(item) => item.id}
        renderItem={renderProjectCard}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={
          <RefreshControl
            refreshing={projectsQuery.isRefetching}
            onRefresh={() => void projectsQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <OfflineBanner />

            {activeTimerQuery.data ? (
              <AppCard
                padding={14}
                style={[styles.timerBanner, { borderColor: theme.brandPrimary }]}
              >
                <View style={styles.timerRow}>
                  <View style={[styles.timerPulse, { backgroundColor: theme.bgBrandSoft }]}>
                    <AppSymbol name="timer" size={18} color={theme.brandPrimary} weight="semibold" />
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="micro" color={theme.brandPrimary}>
                      LIVE TIMER RUNNING
                    </AppText>
                    <AppText variant="bodySemiBold" numberOfLines={1}>
                      {activeTimerQuery.data.task?.title || activeTimerQuery.data.notes || 'Project Task'}
                    </AppText>
                    <AppText variant="captionSemiBold" tabular color={theme.textSecondary}>
                      {`${String(Math.floor(timerElapsedSec / 3600)).padStart(2, '0')}:${String(
                        Math.floor((timerElapsedSec % 3600) / 60)
                      ).padStart(2, '0')}:${String(timerElapsedSec % 60).padStart(2, '0')}`}
                    </AppText>
                  </View>
                  <AppButton
                    label={stopTimerMutation.isPending ? 'Saving...' : 'Stop & Log'}
                    variant="primary"
                    loading={stopTimerMutation.isPending}
                    onPress={() => stopTimerMutation.mutate()}
                    style={{ paddingHorizontal: 14, minHeight: 38 }}
                  />
                </View>
              </AppCard>
            ) : null}

            {timerFeedback ? (
              <AppText variant="captionSemiBold" color={theme.success}>
                {timerFeedback}
              </AppText>
            ) : null}

            {/* Portfolio KPI Strip */}
            <View style={styles.kpiRow}>
              <AppCard padding={12} style={styles.kpiTile}>
                <RollingNumber
                  value={portfolioStats.count}
                  variant="h2"
                  color={theme.brandPrimary}
                />
                <AppText variant="micro" color={theme.textSecondary}>
                  Active Projects
                </AppText>
              </AppCard>
              <AppCard padding={12} style={styles.kpiTile}>
                <RollingNumber
                  value={portfolioStats.totalBudget}
                  prefix="₹"
                  variant="h2"
                  color={theme.accentInfo}
                />
                <AppText variant="micro" color={theme.textSecondary}>
                  Total Budget
                </AppText>
              </AppCard>
              <AppCard padding={12} style={styles.kpiTile}>
                <RollingNumber
                  value={portfolioStats.avgProgress}
                  suffix="%"
                  variant="h2"
                  color={theme.success}
                />
                <AppText variant="micro" color={theme.textSecondary}>
                  Avg Progress
                </AppText>
              </AppCard>
            </View>

            {/* Search */}
            <View
              style={[
                styles.searchWrap,
                { backgroundColor: theme.bgSurface, borderColor: theme.border },
              ]}
            >
              <AppSymbol name="magnifyingglass" size={16} color={theme.textMuted} weight="medium" />
              <TextInput
                testID="projects-portfolio-search"
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search projects, clients or keys..."
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="none"
                returnKeyType="search"
                style={[styles.searchInput, { color: theme.textPrimary }]}
              />
              {searchQuery ? (
                <Pressable onPress={() => setSearchQuery('')}>
                  <AppSymbol name="xmark.circle" size={16} color={theme.textMuted} weight="medium" />
                </Pressable>
              ) : null}
            </View>

            <MorphSegmentedControl
              options={FILTER_OPTIONS}
              value={filter}
              onChange={(val) => {
                impactLight();
                setFilter(val);
              }}
            />

            {projectsQuery.isLoading ? <ApprovalCardSkeleton count={3} /> : null}
            {projectsQuery.isError ? (
              <ErrorState
                message="Unable to load workspace projects."
                onRetry={() => void projectsQuery.refetch()}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !projectsQuery.isLoading && !projectsQuery.isError ? (
            <EmptyState
              illustration="pipelines"
              title={searchQuery ? 'No Matching Projects' : 'No Projects Found'}
              message={
                searchQuery
                  ? `No projects match "${searchQuery}".`
                  : 'Create your first project workspace to manage tasks, sprints, milestones, and budgets.'
              }
              actionLabel={canCreateProject && !searchQuery ? 'Create Project' : undefined}
              onAction={
                canCreateProject && !searchQuery
                  ? () => router.push('/sheets/create-project' as never)
                  : undefined
              }
            />
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  padded: { padding: 16 },
  listContent: { padding: 16, paddingBottom: 112 },
  headerBlock: { gap: 12, marginBottom: 14 },
  separator: { height: 12 },
  timerBanner: { borderWidth: 1 },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timerPulse: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiTile: { flex: 1, alignItems: 'center', gap: 4 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    paddingHorizontal: 12,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 6 },
  projectCard: { gap: 12 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  titleCluster: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: Radius.full,
  },
  starBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  progressWrap: { gap: 5 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressTrack: {
    height: 6,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: Radius.full },
});
