import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Award,
  BellRing,
  BookOpen,
  Briefcase,
  CalendarDays,
  Camera,
  CheckSquare,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  FolderKanban,
  FolderLock,
  Laptop,
  LifeBuoy,
  ListTodo,
  MapPin,
  MessageSquare,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react-native';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import {
  type MobileBootstrapManifest,
  type MobileSuperAppModuleDescriptor,
  type MobileSuperAppModuleKey,
  useAppStore,
} from '@/store/app-store';
import { Radius } from '@/theme/tokens';

// Safe least-privilege default when bootstrap manifest has not yet hydrated:
// restricted employee roles never see unauthorized Projects, Field Sales, or CRM Leads flash.
const SAFE_DEFAULT_SUPERAPP_KEYS: readonly MobileSuperAppModuleKey[] = [
  'attendance',
  'tickets',
];

export default function AppsHubScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const [query, setQuery] = useState('');

  const mobileBootstrap = useAppStore((s) => s.mobileBootstrap);
  const setMobileBootstrap = useAppStore((s) => s.setMobileBootstrap);
  const token = useAppStore((s) => s.token);
  const isOnline = useAppStore((s) => s.isOnline);

  const bootstrapQuery = useQuery<MobileBootstrapManifest>({
    queryKey: ['mobile-bootstrap'],
    queryFn: async () => {
      const manifest = await hrmsApi.getMobileBootstrap();
      await setMobileBootstrap(manifest);
      return manifest;
    },
    enabled: Boolean(token && isOnline),
    staleTime: 1000 * 60,
  });

  const effectiveBootstrap = bootstrapQuery.data ?? mobileBootstrap;

  const enabledSuiteKeys = useMemo(() => {
    if (effectiveBootstrap && Array.isArray(effectiveBootstrap.enabledModuleKeys)) {
      return new Set<MobileSuperAppModuleKey>(effectiveBootstrap.enabledModuleKeys);
    }
    return new Set<MobileSuperAppModuleKey>(SAFE_DEFAULT_SUPERAPP_KEYS);
  }, [effectiveBootstrap]);

  const descriptorByKey = useMemo(() => {
    const map = new Map<MobileSuperAppModuleKey, MobileSuperAppModuleDescriptor>();
    if (effectiveBootstrap && Array.isArray(effectiveBootstrap.modules)) {
      for (const mod of effectiveBootstrap.modules) {
        map.set(mod.key, mod);
      }
    }
    return map;
  }, [effectiveBootstrap]);

  // 5 Required Quick Productivity Buttons inside Footer -> Apps
  const quickFiveApps = useMemo(
    () => [
      { key: 'chat', label: 'Chat', route: '/apps/chat', Icon: MessageSquare, bg: theme.bgInfoSoft, fg: theme.accentInfo },
      { key: 'calendar', label: 'Calendar', route: '/apps/calendar', Icon: CalendarDays, bg: theme.bgBrandSoft, fg: theme.brandPrimary },
      { key: 'task', label: 'Task', route: '/apps/tasks', Icon: CheckSquare, bg: theme.bgVioletSoft, fg: theme.accentViolet },
      { key: 'reminder', label: 'Reminder', route: '/apps/reminders', Icon: BellRing, bg: theme.bgWarningSoft, fg: theme.warning },
      { key: 'todo', label: 'To-Do', route: '/apps/todo', Icon: ListTodo, bg: theme.bgSuccessSoft, fg: theme.success },
    ],
    [theme]
  );

  // 5 Consolidated WorkDo Enterprise Super-App Suites gated dynamically by tenant RBAC bootstrap
  const enterpriseSuites = useMemo(
    () => [
      {
        key: 'attendance' as MobileSuperAppModuleKey,
        label: 'Attendance',
        subtitle: 'Geo-fence, selfie & offline sync',
        route: '/(tabs)/attendance',
        Icon: MapPin,
        bg: theme.bgBrandSoft,
        fg: theme.brandPrimary,
      },
      {
        key: 'projects' as MobileSuperAppModuleKey,
        label: 'Projects',
        subtitle: 'Boards, tasks & milestones',
        route: '/apps/projects',
        Icon: FolderKanban,
        bg: theme.bgVioletSoft,
        fg: theme.accentViolet,
      },
      {
        key: 'sales' as MobileSuperAppModuleKey,
        label: 'Field Sales',
        subtitle: 'POS billing & mobile orders',
        route: '/apps/sales',
        Icon: ShoppingBag,
        bg: theme.bgSuccessSoft,
        fg: theme.success,
      },
      {
        key: 'leads' as MobileSuperAppModuleKey,
        label: 'CRM Leads',
        subtitle: 'Pipeline, calls & conversions',
        route: '/apps/leads',
        Icon: TrendingUp,
        bg: theme.bgInfoSoft,
        fg: theme.accentInfo,
      },
      {
        key: 'tickets' as MobileSuperAppModuleKey,
        label: 'Support Tickets',
        subtitle: 'Helpdesk queue, SLA & replies',
        route: '/apps/tickets',
        Icon: LifeBuoy,
        bg: theme.bgWarningSoft,
        fg: theme.warning,
      },
    ],
    [theme]
  );

  const categories = useMemo(
    () => [
      {
        title: 'Attendance & Shifts',
        items: [
          { label: 'Smart Selfie Punch', route: '/ess/smart-punch', Icon: Camera, bg: theme.bgBrandSoft, fg: theme.brandPrimary },
          { label: 'Timesheet & Logs', route: '/ess/timesheet', Icon: Clock, bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { label: 'Leave Management', route: '/ess/leave', Icon: CalendarDays, bg: theme.bgSuccessSoft, fg: theme.success },
        ],
      },
      {
        title: 'Payroll, Tax & Benefits',
        items: [
          { label: 'Payslips & Salary', route: '/ess/payroll', Icon: CreditCard, bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { label: 'Earned Wage (EWA)', route: '/ess/ewa', Icon: Wallet, bg: theme.bgVioletSoft, fg: theme.accentViolet },
          { label: 'Expenses & Loans', route: '/ess/expenses', Icon: Receipt, bg: theme.bgWarningSoft, fg: theme.warning },
        ],
      },
      {
        title: 'Performance, Learning & Careers',
        items: [
          { label: 'OKRs & Appraisals', route: '/ess/performance', Icon: Target, bg: theme.bgBrandSoft, fg: theme.brandPrimary },
          { label: 'Training & LMS', route: '/ess/training', Icon: BookOpen, bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { label: 'Careers & Awards', route: '/ess/lifecycle', Icon: Award, bg: theme.bgSuccessSoft, fg: theme.success },
        ],
      },
      {
        title: 'Assets, Documents & Support',
        items: [
          { label: 'My Assets', route: '/ess/assets', Icon: Laptop, bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { label: 'Documents & Files', route: '/ess/documents', Icon: FolderLock, bg: theme.bgBrandSoft, fg: theme.brandPrimary },
          { label: 'People & Kudos', route: '/ess/people', Icon: Users, bg: theme.bgVioletSoft, fg: theme.accentViolet },
          { label: 'Helpdesk & POSH', route: '/ess/support', Icon: LifeBuoy, bg: theme.bgDangerSoft, fg: theme.danger },
          { label: 'Internal Jobs', route: '/ess/recruitment', Icon: Briefcase, bg: theme.bgWarningSoft, fg: theme.warning },
          { label: 'Policies & Contracts', route: '/ess/documents', Icon: FileText, bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { label: 'POSH Safe Space', route: '/ess/support', Icon: ShieldAlert, bg: theme.bgDangerSoft, fg: theme.danger },
          { label: 'Peer Kudos', route: '/ess/people', Icon: Sparkles, bg: theme.bgBrandSoft, fg: theme.brandPrimary },
        ],
      },
    ],
    [theme]
  );

  const normalized = query.trim().toLowerCase();

  const visibleSuites = useMemo(() => {
    const rbacPermitted = enterpriseSuites.filter((suite) => enabledSuiteKeys.has(suite.key));
    if (!normalized) return rbacPermitted;
    return rbacPermitted.filter((suite) => {
      const descriptor = descriptorByKey.get(suite.key);
      const haystack = `${suite.label} ${suite.subtitle} ${descriptor?.label || ''} ${descriptor?.description || ''}`.toLowerCase();
      return haystack.includes(normalized);
    });
  }, [descriptorByKey, enabledSuiteKeys, enterpriseSuites, normalized]);

  const handleRefreshModules = useCallback(() => {
    void bootstrapQuery.refetch();
  }, [bootstrapQuery]);

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <OfflineBanner />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <AppText variant="h1">Workspace Apps</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Quick Productivity, Super-App Suites & Employee Portal
            </AppText>
          </View>
          <AppBadge label="Super-App" tone="info" />
        </View>

        <View
          style={[
            styles.searchBar,
            { backgroundColor: theme.bgSurface, borderColor: theme.border },
          ]}
        >
          <Search size={18} color={theme.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search Projects, Sales, Leads, Tickets, Payslips..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
          />
        </View>

        {/* Pinned 5-Button Productivity Dock */}
        <AppCard padding={16} elevated style={styles.dockCard}>
          <View style={styles.dockHeader}>
            <AppText variant="cardTitle">Quick Productivity Hub (5 Apps)</AppText>
            <AppBadge label="Daily Tools" tone="brand" />
          </View>
          <View style={styles.dockRow}>
            {quickFiveApps.map(({ key, label, route, Icon, bg, fg }) => (
              <Pressable
                key={key}
                testID={`apps-quick-${key}`}
                onPress={() => router.push(route as never)}
                style={styles.dockItem}
              >
                <View style={[styles.dockIconWrap, { backgroundColor: bg }]}>
                  <Icon size={22} color={fg} />
                </View>
                <AppText variant="captionSemiBold" numberOfLines={1}>
                  {label}
                </AppText>
              </Pressable>
            ))}
          </View>
        </AppCard>

        {/* Dynamic Tenant RBAC-Gated Enterprise Super-App Suites */}
        {visibleSuites.length > 0 ? (
          <AppCard padding={16} elevated style={styles.suitesCard}>
            <View style={styles.dockHeader}>
              <View style={styles.suiteHeaderTitles}>
                <AppText variant="cardTitle">Enterprise Super-App Suites</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {`${visibleSuites.length} RBAC-enabled workspace suite${visibleSuites.length === 1 ? '' : 's'}`}
                </AppText>
              </View>
              <Pressable
                testID="apps-refresh-modules"
                accessibilityRole="button"
                accessibilityLabel="Refresh enabled Super-App modules"
                disabled={bootstrapQuery.isFetching}
                onPress={handleRefreshModules}
                style={[
                  styles.refreshPill,
                  {
                    backgroundColor: theme.bgInfoSoft,
                    borderColor: theme.border,
                    opacity: bootstrapQuery.isFetching ? 0.65 : 1,
                  },
                ]}
              >
                <RefreshCw size={13} color={theme.accentInfo} />
                <AppText variant="micro" color={theme.accentInfo}>
                  {bootstrapQuery.isFetching ? 'Syncing...' : 'Refresh Modules'}
                </AppText>
              </Pressable>
            </View>

            <View style={styles.suiteList}>
              {visibleSuites.map(({ key, label, subtitle, route, Icon, bg, fg }) => {
                const descriptor = descriptorByKey.get(key);
                const badgeCount =
                  typeof descriptor?.badgeCount === 'number' && descriptor.badgeCount > 0
                    ? descriptor.badgeCount
                    : 0;
                return (
                  <Pressable
                    key={key}
                    testID={`apps-suite-${key}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${label}`}
                    onPress={() => router.push(route as never)}
                    style={[
                      styles.suiteRow,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                    ]}
                  >
                    <View style={[styles.suiteIconWrap, { backgroundColor: bg }]}>
                      <Icon size={20} color={fg} />
                    </View>
                    <View style={styles.suiteTextWrap}>
                      <AppText variant="bodySemiBold" numberOfLines={1}>
                        {label}
                      </AppText>
                      <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                        {subtitle}
                      </AppText>
                    </View>
                    <View style={styles.suiteTrailing}>
                      {badgeCount > 0 ? (
                        <AppBadge label={String(badgeCount)} tone="brand" />
                      ) : null}
                      <ChevronRight size={17} color={theme.textMuted} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </AppCard>
        ) : null}

        {categories.map((cat) => {
          const filtered = normalized
            ? cat.items.filter((it) => it.label.toLowerCase().includes(normalized))
            : cat.items;
          if (filtered.length === 0) return null;
          return (
            <View key={cat.title} style={styles.catSection}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                {cat.title.toUpperCase()}
              </AppText>
              <View style={styles.grid}>
                {filtered.map((item) => (
                  <Pressable
                    key={item.label}
                    onPress={() => router.push(item.route as never)}
                    style={[
                      styles.gridTile,
                      { backgroundColor: theme.bgSurface, borderColor: theme.border },
                    ]}
                  >
                    <View style={[styles.tileIcon, { backgroundColor: item.bg }]}>
                      <item.Icon size={20} color={item.fg} />
                    </View>
                    <AppText variant="captionSemiBold" numberOfLines={2}>
                      {item.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  headerTextWrap: {
    flex: 1,
    gap: 2,
  },
  searchBar: {
    height: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  dockCard: {
    gap: 14,
    borderRadius: Radius.xl,
  },
  suitesCard: {
    gap: 12,
    borderRadius: Radius.xl,
  },
  dockHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  suiteHeaderTitles: {
    flex: 1,
    gap: 2,
  },
  refreshPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    minHeight: 32,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  suiteList: {
    gap: 8,
  },
  suiteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    minHeight: 62,
  },
  suiteIconWrap: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suiteTextWrap: {
    flex: 1,
    gap: 2,
  },
  suiteTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dockRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dockItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  dockIconWrap: {
    width: 52,
    height: 52,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catSection: {
    gap: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridTile: {
    width: '31.4%',
    minHeight: 94,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: 12,
    gap: 10,
    justifyContent: 'space-between',
  },
  tileIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
