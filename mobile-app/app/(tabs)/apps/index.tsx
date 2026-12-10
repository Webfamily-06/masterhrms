import React, { useCallback, useMemo, useState } from 'react';
import { ColorValue, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { getLiquidGlassStyle, LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { LiquidScrollView, SpringPressable } from '@/components/ui/motion-primitives';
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
import {
  canAccessEssModule,
  canAccessHrModule,
  canAccessSuperAppModule,
  type EssMobileModuleKey,
  type HrMobileModuleKey,
} from '@/utils/permissions';
import { isHrUser } from '@/utils/roles';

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
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const isOnline = useAppStore((s) => s.isOnline);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const canAccessHr = isHrUser(user);
  const isHrMode = activeWorkspaceMode === 'hr' && canAccessHr;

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
    (): Array<{ key: string; label: string; route: string; symbol: AppSymbolName; bg: ColorValue; fg: ColorValue }> => [
      { key: 'chat', label: 'Chat', route: '/apps/chat', symbol: 'bubble.and.bubble', bg: theme.bgInfoSoft, fg: theme.accentInfo },
      { key: 'calendar', label: 'Calendar', route: '/apps/calendar', symbol: 'calendar', bg: theme.bgBrandSoft, fg: theme.brandPrimary },
      { key: 'task', label: 'Task', route: '/apps/tasks', symbol: 'checkmark.square', bg: theme.bgVioletSoft, fg: theme.accentViolet },
      { key: 'reminder', label: 'Reminder', route: '/apps/reminders', symbol: 'bell.badge', bg: theme.bgWarningSoft, fg: theme.warning },
      { key: 'todo', label: 'To-Do', route: '/apps/todo', symbol: 'checklist', bg: theme.bgSuccessSoft, fg: theme.success },
    ],
    [theme]
  );

  // 5 Consolidated WorkDo Enterprise Super-App Suites gated dynamically by tenant RBAC bootstrap
  const enterpriseSuites = useMemo(
    (): Array<{
      key: MobileSuperAppModuleKey;
      label: string;
      subtitle: string;
      route: string;
      symbol: AppSymbolName;
      bg: ColorValue;
      fg: ColorValue;
    }> => [
      {
        key: 'attendance',
        label: 'Attendance',
        subtitle: 'Geo-fence, selfie & offline sync',
        route: '/(tabs)/attendance',
        symbol: 'mappin.and.ellipse',
        bg: theme.bgBrandSoft,
        fg: theme.brandPrimary,
      },
      {
        key: 'projects',
        label: 'Projects',
        subtitle: 'Boards, tasks & milestones',
        route: '/apps/projects',
        symbol: 'kanban',
        bg: theme.bgVioletSoft,
        fg: theme.accentViolet,
      },
      {
        key: 'sales',
        label: 'Field Sales',
        subtitle: 'POS billing & mobile orders',
        route: '/apps/sales',
        symbol: 'bag',
        bg: theme.bgSuccessSoft,
        fg: theme.success,
      },
      {
        key: 'leads',
        label: 'CRM Leads',
        subtitle: 'Pipeline, calls & conversions',
        route: '/apps/leads',
        symbol: 'chart.line.uptrend',
        bg: theme.bgInfoSoft,
        fg: theme.accentInfo,
      },
      {
        key: 'tickets',
        label: 'Support Tickets',
        subtitle: 'Helpdesk queue, SLA & replies',
        route: '/apps/tickets',
        symbol: 'lifepreserver',
        bg: theme.bgWarningSoft,
        fg: theme.warning,
      },
    ],
    [theme]
  );

  const hrSuiteItems = useMemo(() => {
    const all: Array<{
      moduleKey?: HrMobileModuleKey;
      label: string;
      route: string;
      symbol: AppSymbolName;
      bg: ColorValue;
      fg: ColorValue;
    }> = [
      { label: 'HR Command Hub', route: '/hr', symbol: 'building', bg: theme.bgBrandSoft, fg: theme.brandPrimary },
      { label: 'HR Approvals', route: '/hr/approvals', symbol: 'checkmark.circle', bg: theme.bgSuccessSoft, fg: theme.success },
      { moduleKey: 'employees', label: 'Employees', route: '/hr/employees', symbol: 'person.2', bg: theme.bgInfoSoft, fg: theme.accentInfo },
      { moduleKey: 'attendance', label: 'HR Attendance', route: '/hr/attendance', symbol: 'clock', bg: theme.bgWarningSoft, fg: theme.warning },
      { moduleKey: 'leave', label: 'HR Leave', route: '/hr/leave', symbol: 'calendar', bg: theme.bgSuccessSoft, fg: theme.success },
      { moduleKey: 'payroll', label: 'HR Payroll', route: '/hr/payroll', symbol: 'creditcard', bg: theme.bgInfoSoft, fg: theme.accentInfo },
      { moduleKey: 'recruitment', label: 'Recruitment ATS', route: '/hr/recruitment', symbol: 'briefcase', bg: theme.bgVioletSoft, fg: theme.accentViolet },
      { moduleKey: 'performance', label: 'Performance', route: '/hr/performance', symbol: 'target', bg: theme.bgBrandSoft, fg: theme.brandPrimary },
      { moduleKey: 'training', label: 'Training & LMS', route: '/hr/training', symbol: 'book', bg: theme.bgSuccessSoft, fg: theme.success },
      { moduleKey: 'lifecycle', label: 'Lifecycle & Exits', route: '/hr/lifecycle', symbol: 'award', bg: theme.bgBrandSoft, fg: theme.brandPrimary },
      { moduleKey: 'assets', label: 'HR Assets', route: '/hr/assets', symbol: 'laptop', bg: theme.bgInfoSoft, fg: theme.accentInfo },
      { moduleKey: 'documents', label: 'HR Documents', route: '/hr/documents', symbol: 'folder.lock', bg: theme.bgWarningSoft, fg: theme.warning },
      { moduleKey: 'organization', label: 'Broadcast News', route: '/hr/organization', symbol: 'megaphone', bg: theme.bgVioletSoft, fg: theme.accentViolet },
      { moduleKey: 'compliance', label: 'POSH & Compliance', route: '/hr/compliance', symbol: 'shield.alert', bg: theme.bgDangerSoft, fg: theme.danger },
      { moduleKey: 'reports', label: 'Analytics', route: '/hr/reports', symbol: 'chart.line.uptrend', bg: theme.bgSuccessSoft, fg: theme.success },
    ];
    return all.filter((item) => !item.moduleKey || canAccessHrModule(user, item.moduleKey));
  }, [theme, user]);

  const categories = useMemo(() => {
    const raw: Array<{
      title: string;
      items: Array<{
        essKey?: EssMobileModuleKey;
        label: string;
        route: string;
        symbol: AppSymbolName;
        bg: ColorValue;
        fg: ColorValue;
      }>;
    }> = [
      {
        title: 'Employee · Attendance & Leave',
        items: [
          { essKey: 'smart-punch', label: 'Smart Selfie Punch', route: '/ess/smart-punch', symbol: 'camera', bg: theme.bgBrandSoft, fg: theme.brandPrimary },
          { essKey: 'timesheet', label: 'Timesheet & WFH', route: '/ess/timesheet', symbol: 'clock', bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { essKey: 'leave', label: 'Leave & Comp-Off', route: '/ess/leave', symbol: 'calendar', bg: theme.bgSuccessSoft, fg: theme.success },
        ],
      },
      {
        title: 'Employee · Payroll, Tax & Benefits',
        items: [
          { essKey: 'payroll', label: 'Payslips & Tax', route: '/ess/payroll', symbol: 'creditcard', bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { essKey: 'ewa', label: 'Earned Wage (EWA)', route: '/ess/ewa', symbol: 'wallet', bg: theme.bgVioletSoft, fg: theme.accentViolet },
          { essKey: 'expenses', label: 'Claims & Loans', route: '/ess/expenses', symbol: 'receipt', bg: theme.bgWarningSoft, fg: theme.warning },
          { essKey: 'benefits', label: 'Benefits & ESOPs', route: '/ess/benefits', symbol: 'shield.checkmark', bg: theme.bgSuccessSoft, fg: theme.success },
        ],
      },
      {
        title: 'Employee · Growth, Careers & Lifecycle',
        items: [
          { essKey: 'performance', label: 'OKRs & Appraisals', route: '/ess/performance', symbol: 'target', bg: theme.bgBrandSoft, fg: theme.brandPrimary },
          { essKey: 'training', label: 'Training & LMS', route: '/ess/training', symbol: 'book', bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { essKey: 'lifecycle', label: 'Awards & Lifecycle', route: '/ess/lifecycle', symbol: 'award', bg: theme.bgSuccessSoft, fg: theme.success },
          { essKey: 'recruitment', label: 'Internal Careers', route: '/ess/recruitment', symbol: 'briefcase', bg: theme.bgWarningSoft, fg: theme.warning },
        ],
      },
      {
        title: 'Employee · Assets, Docs & Support',
        items: [
          { essKey: 'assets', label: 'My Assets', route: '/ess/assets', symbol: 'laptop', bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { essKey: 'documents', label: 'Docs & Policies', route: '/ess/documents', symbol: 'folder.lock', bg: theme.bgBrandSoft, fg: theme.brandPrimary },
          { essKey: 'people', label: 'People & Kudos', route: '/ess/people', symbol: 'person.2', bg: theme.bgVioletSoft, fg: theme.accentViolet },
          { essKey: 'support', label: 'Helpdesk & POSH', route: '/ess/support', symbol: 'lifepreserver', bg: theme.bgDangerSoft, fg: theme.danger },
          { essKey: 'profile-requests', label: 'Profile Requests', route: '/ess/profile-requests', symbol: 'person.check', bg: theme.bgInfoSoft, fg: theme.accentInfo },
        ],
      },
    ];
    return raw.map((cat) => ({
      ...cat,
      items: cat.items.filter((it) => !it.essKey || canAccessEssModule(user, it.essKey)),
    }));
  }, [theme, user]);

  const normalized = query.trim().toLowerCase();

  const visibleSuites = useMemo(() => {
    const rbacPermitted = enterpriseSuites.filter(
      (suite) =>
        enabledSuiteKeys.has(suite.key) &&
        canAccessSuperAppModule(user, suite.key, effectiveBootstrap)
    );
    if (!normalized) return rbacPermitted;
    return rbacPermitted.filter((suite) => {
      const descriptor = descriptorByKey.get(suite.key);
      const haystack = `${suite.label} ${suite.subtitle} ${descriptor?.label || ''} ${descriptor?.description || ''}`.toLowerCase();
      return haystack.includes(normalized);
    });
  }, [descriptorByKey, effectiveBootstrap, enabledSuiteKeys, enterpriseSuites, normalized, user]);

  const handleRefreshModules = useCallback(() => {
    void bootstrapQuery.refetch();
  }, [bootstrapQuery]);

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: isHrMode ? 'Modules' : 'Explore' }} />
      <Stack.SearchBar
        placeholder="Search Projects, Sales, Leads, Tickets, Payslips..."
        onChangeText={(event) => setQuery(event.nativeEvent.text)}
        onCancelButtonPress={() => setQuery('')}
      />
      <LiquidScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardDismissMode="on-drag"
      >
        <OfflineBanner />
        {Platform.OS === 'web' ? (
          <View
            style={[
              styles.searchBar,
              getLiquidGlassStyle(theme, 'pill'),
            ]}
          >
            <AppSymbol name="magnifyingglass" size={18} color={theme.textMuted} weight="medium" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search Projects, Sales, Leads, Tickets, Payslips..."
              placeholderTextColor={theme.textMuted}
              style={[styles.searchInput, { color: theme.textPrimary }]}
            />
          </View>
        ) : null}

        {/* Pinned 5-Button Productivity Dock */}
        <AppCard padding={16} elevated style={styles.dockCard}>
          <View style={styles.dockHeader}>
            <AppText variant="cardTitle">Quick Productivity Hub (5 Apps)</AppText>
            <AppBadge label="Daily Tools" tone="brand" />
          </View>
          <View style={styles.dockRow}>
            {quickFiveApps.map(({ key, label, route, symbol, bg, fg }) => (
              <SpringPressable
                key={key}
                testID={`apps-quick-${key}`}
                onPress={() => router.push(route as never)}
                pressScale={0.92}
                glassSheen={false}
                style={styles.dockItem}
              >
                <View style={[styles.dockIconWrap, { backgroundColor: bg }]}>
                  <AppSymbol name={symbol} size={22} color={fg} weight="semibold" filled />
                </View>
                <AppText variant="captionSemiBold" numberOfLines={1}>
                  {label}
                </AppText>
              </SpringPressable>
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
                <AppSymbol name="arrow.clockwise" size={13} color={theme.accentInfo} weight="semibold" />
                <AppText variant="micro" color={theme.accentInfo}>
                  {bootstrapQuery.isFetching ? 'Syncing...' : 'Refresh Modules'}
                </AppText>
              </Pressable>
            </View>

            <View style={styles.suiteList}>
              {visibleSuites.map(({ key, label, subtitle, route, symbol, bg, fg }) => {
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
                      <AppSymbol name={symbol} size={20} color={fg} weight="semibold" filled />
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
                      <AppSymbol name="chevron.right" size={16} color={theme.textMuted} weight="semibold" />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </AppCard>
        ) : null}

        {canAccessHr ? (
          (() => {
            const filteredHr = normalized
              ? hrSuiteItems.filter((it) => it.label.toLowerCase().includes(normalized))
              : hrSuiteItems;
            if (filteredHr.length === 0) return null;
            return (
              <View style={styles.catSection}>
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  HR MANAGEMENT SUITE (ADMIN)
                </AppText>
                <View style={styles.pastelGrid}>
                  {filteredHr.map((item) => (
                    <SpringPressable
                      key={item.label}
                      testID={`apps-hr-${item.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                      onPress={() => router.push(item.route as never)}
                      pressScale={0.96}
                      style={[
                        styles.pastelTile,
                        getLiquidGlassStyle(theme, 'tile'),
                        { backgroundColor: item.bg },
                      ]}
                    >
                      <View style={styles.pastelTileTop}>
                        <View style={[styles.pastelIconBadge, { backgroundColor: theme.bgSurface }]}>
                          <AppSymbol name={item.symbol} size={19} color={item.fg} weight="semibold" filled />
                        </View>
                        <AppSymbol name="chevron.right" size={13} color={theme.textMuted} weight="semibold" />
                      </View>
                      <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={2}>
                        {item.label}
                      </AppText>
                    </SpringPressable>
                  ))}
                </View>
              </View>
            );
          })()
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
              <View style={styles.pastelGrid}>
                {filtered.map((item) => (
                  <SpringPressable
                    key={item.label}
                    onPress={() => router.push(item.route as never)}
                    pressScale={0.96}
                    style={[
                      styles.pastelTile,
                      getLiquidGlassStyle(theme, 'tile'),
                      { backgroundColor: item.bg },
                    ]}
                  >
                    <View style={styles.pastelTileTop}>
                      <View style={[styles.pastelIconBadge, { backgroundColor: theme.bgSurface }]}>
                        <AppSymbol name={item.symbol} size={19} color={item.fg} weight="semibold" filled />
                      </View>
                      <AppSymbol name="chevron.right" size={13} color={theme.textMuted} weight="semibold" />
                    </View>
                    <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={2}>
                      {item.label}
                    </AppText>
                  </SpringPressable>
                ))}
              </View>
            </View>
          );
        })}
      </LiquidScrollView>
      <LiquidGlassBackdrop />
    </View>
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
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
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
    borderCurve: 'continuous',
  },
  suitesCard: {
    gap: 12,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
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
    borderWidth: StyleSheet.hairlineWidth,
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
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 62,
  },
  suiteIconWrap: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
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
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catSection: {
    gap: 10,
  },
  pastelGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  pastelTile: {
    width: '48.3%',
    minHeight: 102,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    justifyContent: 'space-between',
    gap: 12,
  },
  pastelTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pastelIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
