import React, { useCallback, useMemo, useState } from 'react';
import { type ColorValue, Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { FolderFileIcon } from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { getLiquidGlassStyle, LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  LiquidScrollView,
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  RollingNumber,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { EmployeeRowSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState } from '@/components/ui/state-view';
import { type MasterHrmsAssetKey } from '@/constants/masterhrms-assets';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import {
  type MobileBootstrapManifest,
  type MobileSuperAppModuleDescriptor,
  type MobileSuperAppModuleKey,
  useAppStore,
} from '@/store/app-store';
import { usePeekGestureStore } from '@/store/peek-gesture-store';
import { Radius } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';
import {
  canAccessEssModule,
  canAccessHrModule,
  canAccessSuperAppModule,
  type EssMobileModuleKey,
  type HrMobileModuleKey,
} from '@/utils/permissions';
import { resolveMobileCommonApps } from '@/utils/navigation-registry';
import { isHrUser, isManagerUser } from '@/utils/roles';

// Safe least-privilege default when bootstrap manifest has not yet hydrated:
// restricted employee roles never see unauthorized Projects, Field Sales, or CRM Leads flash.
const SAFE_DEFAULT_SUPERAPP_KEYS: readonly MobileSuperAppModuleKey[] = [
  'attendance',
  'tickets',
];

interface HubTileItem {
  label: string;
  subtitle: string;
  route: string;
  asset: MasterHrmsAssetKey;
  iconNode?: React.ReactNode;
  bg: ColorValue;
  essKey?: EssMobileModuleKey;
  moduleKey?: HrMobileModuleKey;
}

export default function AppsHubScreen() {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const isCompact = width < 390;
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [layoutMode, setLayoutMode] = useState<'grid' | 'list'>('grid');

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

  // Common Productivity Apps resolved from centralized Registry (Chat, Calendar, Tasks, To-Do, Mail, Alerts)
  const quickFiveApps = useMemo(() => {
    const portalScope = isHrMode ? 'hr' : isManagerUser(user) ? 'manager' : 'me';
    const resolved = resolveMobileCommonApps(user, portalScope);
    const bgMap: Record<string, ColorValue> = {
      chat: theme.bgInfoSoft,
      calendar: theme.bgBrandSoft,
      tasks: theme.bgVioletSoft,
      todo: theme.bgSuccessSoft,
      mail: theme.bgBrandSoft,
      reminders: theme.bgWarningSoft,
    };
    return resolved.map((app) => ({
      key: app.id,
      label: app.id === 'mail' ? 'Mail' : app.name,
      route: app.route,
      asset: app.asset,
      bg: bgMap[app.id] || theme.bgInfoSoft,
    }));
  }, [isHrMode, theme, user]);

  // 5 Consolidated WorkDo Enterprise Super-App Suites gated dynamically by tenant RBAC bootstrap
  const enterpriseSuites = useMemo(
    (): Array<{
      key: MobileSuperAppModuleKey;
      label: string;
      subtitle: string;
      route: string;
      asset: MasterHrmsAssetKey;
      bg: ColorValue;
    }> => [
      {
        key: 'attendance',
        label: 'Attendance',
        subtitle: 'Geo-fence, selfie & offline sync',
        route: '/(tabs)/attendance',
        asset: 'map_marker',
        bg: theme.bgBrandSoft,
      },
      {
        key: 'projects',
        label: 'Projects',
        subtitle: 'Boards, tasks & milestones',
        route: '/apps/projects',
        asset: 'boxes',
        bg: theme.bgVioletSoft,
      },
      {
        key: 'sales',
        label: 'Field Sales',
        subtitle: 'POS billing & mobile orders',
        route: '/apps/sales',
        asset: 'money',
        bg: theme.bgSuccessSoft,
      },
      {
        key: 'leads',
        label: 'CRM Leads',
        subtitle: 'Pipeline, calls & conversions',
        route: '/apps/leads',
        asset: 'chart',
        bg: theme.bgInfoSoft,
      },
      {
        key: 'tickets',
        label: 'Support Tickets',
        subtitle: 'Helpdesk queue, SLA & replies',
        route: '/apps/tickets',
        asset: 'info',
        bg: theme.bgWarningSoft,
      },
    ],
    [theme]
  );

  const hrSuiteGroups = useMemo(() => {
    if (!canAccessHr) return [];
    const groups: Array<{ title: string; items: HubTileItem[] }> = [
      {
        title: 'HR · Core Operations',
        items: [
          { label: 'HR Command Hub', subtitle: 'Overview & operations', route: '/hr', asset: 'business_building', bg: theme.bgBrandSoft },
          { label: 'HR Approvals', subtitle: 'Leaves, claims & punches', route: '/hr/approvals', asset: 'checklist', bg: theme.bgSuccessSoft },
          { moduleKey: 'employees', label: 'Employees', subtitle: 'Directory & profiles', route: '/hr/employees', asset: 'team', bg: theme.bgInfoSoft },
          { moduleKey: 'notifications', label: 'HR Notifications', subtitle: 'Inbox, alerts & broadcasts', route: '/hr/notifications', asset: 'notification', bg: theme.bgWarningSoft },
          { moduleKey: 'organization', label: 'Broadcast News', subtitle: 'Notice board alerts', route: '/hr/organization', asset: 'signboard', bg: theme.bgVioletSoft },
          { moduleKey: 'meetings', label: 'HR Meetings', subtitle: 'HR & Video schedules', route: '/hr/meetings', asset: 'calendar', bg: theme.bgBrandSoft },
        ],
      },
      {
        title: 'HR · Time, Leave & Assets',
        items: [
          { moduleKey: 'attendance', label: 'HR Attendance', subtitle: 'Live shift & logs', route: '/hr/attendance', asset: 'time', bg: theme.bgWarningSoft },
          { moduleKey: 'timesheets', label: 'HR Timesheets', subtitle: 'Approve hours & lock period', route: '/hr/timesheets', asset: 'history', bg: theme.bgVioletSoft },
          { moduleKey: 'leave', label: 'HR Leave', subtitle: 'Balances, comp-off & approvals', route: '/hr/leave', asset: 'leave', bg: theme.bgSuccessSoft },
          { moduleKey: 'assets', label: 'HR Assets', subtitle: 'Inventory & issues', route: '/hr/assets', asset: 'boxes', bg: theme.bgInfoSoft },
          { moduleKey: 'documents', label: 'HR Documents', subtitle: 'Vault & compliance', route: '/hr/documents', asset: 'file_doc', bg: theme.bgWarningSoft },
          { moduleKey: 'field-ops', label: 'Field Monitor', subtitle: 'Live agents & SOS', route: '/hr/field-ops', asset: 'location_routes', bg: theme.bgDangerSoft },
          { moduleKey: 'plant-ops', label: 'Plant Ops', subtitle: 'Gate visitors & PPE', route: '/hr/plant-ops', asset: 'business_building', bg: theme.bgInfoSoft },
        ],
      },
      {
        title: 'HR · Payroll, Rewards & Lifecycle',
        items: [
          { moduleKey: 'payroll', label: 'HR Payroll', subtitle: 'Runs & disbursements', route: '/hr/payroll', asset: 'salary', bg: theme.bgInfoSoft },
          { moduleKey: 'compensation', label: 'Compensation', subtitle: 'Increment cycles & arrears', route: '/hr/compensation', asset: 'money', bg: theme.bgSuccessSoft },
          { moduleKey: 'benefits', label: 'HR Benefits', subtitle: 'Plans, ESOP & claims', route: '/hr/benefits', asset: 'shield', bg: theme.bgInfoSoft },
          { moduleKey: 'lifecycle', label: 'Lifecycle & Exits', subtitle: 'Onboarding & exits', route: '/hr/lifecycle', asset: 'route_marker', bg: theme.bgBrandSoft },
          { moduleKey: 'exit-intelligence', label: 'Exit 2.0 Alumni', subtitle: 'Boomerang & insights', route: '/hr/exit-intelligence', asset: 'route_marker', bg: theme.bgWarningSoft },
          { moduleKey: 'preboarding', label: 'Preboarding KYC', subtitle: 'BGV & candidate convert', route: '/hr/preboarding', asset: 'profile', bg: theme.bgBrandSoft },
        ],
      },
      {
        title: 'HR · Talent & People Growth',
        items: [
          { moduleKey: 'recruitment', label: 'Recruitment ATS', subtitle: 'Jobs & candidates', route: '/hr/recruitment', asset: 'customers', bg: theme.bgVioletSoft },
          { moduleKey: 'performance', label: 'Performance', subtitle: 'Goals & appraisals', route: '/hr/performance', asset: 'chart', bg: theme.bgBrandSoft },
          { moduleKey: 'training', label: 'Training & LMS', subtitle: 'Courses & tracking', route: '/hr/training', asset: 'translate', bg: theme.bgSuccessSoft },
          { moduleKey: 'succession-skills', label: 'Succession', subtitle: 'Bench & skills matrix', route: '/hr/succession-skills', asset: 'rate', bg: theme.bgBrandSoft },
          { moduleKey: 'engagement', label: 'HR Engagement', subtitle: 'Surveys & redemptions', route: '/hr/engagement', asset: 'chat', bg: theme.bgDangerSoft },
        ],
      },
      {
        title: 'HR · Governance, AI & Integrations',
        items: [
          { moduleKey: 'compliance', label: 'POSH & Compliance', subtitle: 'Policy, ICC & CLRA', route: '/hr/compliance', asset: 'shield', bg: theme.bgDangerSoft },
          { moduleKey: 'whatsapp-bot', label: 'WhatsApp Bot', subtitle: 'ESS bot & simulator', route: '/hr/whatsapp-bot', asset: 'chat', bg: theme.bgSuccessSoft },
          { moduleKey: 'enterprise-integrations', label: 'Integrations', subtitle: 'Bank H2H & Tally', route: '/hr/enterprise-integrations', asset: 'boxes', bg: theme.bgInfoSoft },
          { moduleKey: 'people-ai', label: 'People AI', subtitle: 'Flight risk & copilot', route: '/hr/people-ai', asset: 'chart', bg: theme.bgVioletSoft },
          { moduleKey: 'ai-agents', label: 'AI Agents', subtitle: 'Governance & undo', route: '/hr/ai-agents', asset: 'checklist', bg: theme.bgWarningSoft },
          { moduleKey: 'reports', label: 'Analytics', subtitle: 'Workforce KPIs', route: '/hr/reports', asset: 'chart', bg: theme.bgSuccessSoft },
        ],
      },
    ];
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => !item.moduleKey || canAccessHrModule(user, item.moduleKey)),
      }))
      .filter((group) => group.items.length > 0);
  }, [canAccessHr, theme, user]);

  // Employee Work Hub grouped into logical <= 7-item sections (Rule 5)
  const categories = useMemo(() => {
    const raw: Array<{ title: string; items: HubTileItem[] }> = [
      ...(isManagerUser(user)
        ? [
            {
              title: 'Manager Self-Service',
              items: [
                { essKey: 'manager-hub' as EssMobileModuleKey, label: 'Manager Hub & Team', subtitle: 'Direct reports & team approvals', route: '/ess/manager-hub', asset: 'team' as MasterHrmsAssetKey, bg: theme.bgBrandSoft },
                { essKey: 'manager-hub' as EssMobileModuleKey, label: 'Team Approvals', subtitle: 'Leaves, regularizations & requests', route: '/ess/manager-hub?tab=approvals', asset: 'checklist' as MasterHrmsAssetKey, bg: theme.bgSuccessSoft },
                { label: 'Team Timesheets', subtitle: 'Approve team logged hours', route: '/hr/timesheets', asset: 'history' as MasterHrmsAssetKey, bg: theme.bgVioletSoft },
              ],
            },
          ]
        : []),
      {
        title: 'Attendance & Field Work',
        items: [
          { essKey: 'smart-punch', label: 'Smart Selfie & Visits', subtitle: 'GPS, Geo/IP, QR & field check-in', route: '/ess/smart-punch', asset: 'visit', bg: theme.bgBrandSoft },
          { essKey: 'field-ops', label: 'Field Ops & SOS', subtitle: 'Tasks, routes, collections & targets', route: '/ess/field-ops', asset: 'location_routes', bg: theme.bgDangerSoft },
          { essKey: 'daily-report', label: 'Daily Work Report', subtitle: 'End-of-day log & blockers', route: '/ess/daily-report', asset: 'clipboard', bg: theme.bgInfoSoft },
          { label: 'Offline Sync Queue', subtitle: 'Buffered punches & sync', route: '/offline', asset: 'location_routes', bg: theme.bgVioletSoft },
        ],
      },
      {
        title: 'Time, Leave & Holidays',
        items: [
          { essKey: 'timesheet', label: 'Timesheet & History', subtitle: 'Monthly logs & WFH', route: '/ess/timesheet', asset: 'history', bg: theme.bgInfoSoft },
          { essKey: 'leave', label: 'Leave & Comp-Off', subtitle: 'Balances & applications', route: '/ess/leave', asset: 'leave', bg: theme.bgSuccessSoft },
          { essKey: 'timesheet', label: 'Regularization', subtitle: 'Fix missed punches', route: '/sheets/submit-regularization', asset: 'clipboard', bg: theme.bgWarningSoft },
          { essKey: 'people', label: 'Holiday Calendar', subtitle: 'Upcoming public holidays', route: '/ess/people?tab=holidays', asset: 'sun', bg: theme.bgWarningSoft },
        ],
      },
      {
        title: 'Pay, Tax & Expenses',
        items: [
          { essKey: 'payroll', label: 'Payslips & Form 16', subtitle: 'Salary & tax PDFs', route: '/ess/payroll', asset: 'salary', bg: theme.bgInfoSoft },
          { essKey: 'expenses', label: 'Expense Claims', subtitle: 'Receipts & mileage', route: '/ess/expenses', asset: 'expense', bg: theme.bgWarningSoft },
          { essKey: 'expenses', label: 'Loans & Advances', subtitle: 'EMI schedule & requests', route: '/ess/expenses?tab=loans', asset: 'receive_cash', bg: theme.bgSuccessSoft },
          { essKey: 'ewa', label: 'Earned Wage (EWA)', subtitle: 'Accrued wage drawdown', route: '/ess/ewa', asset: 'money', bg: theme.bgVioletSoft },
          { essKey: 'benefits', label: 'Benefits & ESOPs', subtitle: 'Insurance & equity', route: '/ess/benefits', asset: 'shield', bg: theme.bgSuccessSoft },
          { label: 'Offline Sync Queue', subtitle: 'Buffered punches & sync', route: '/offline', asset: 'location_routes', bg: theme.bgVioletSoft },
        ],
      },
      {
        title: 'Identity, Documents & Files',
        items: [
          { label: 'Digital ID Card', subtitle: 'Verified QR employee pass', route: '/sheets/qr-badge', asset: 'profile', bg: theme.bgInfoSoft },
          { label: 'My Profile & Bank', subtitle: 'Contact, photo & payout', route: '/sheets/my-profile', asset: 'team', bg: theme.bgBrandSoft },
          { essKey: 'documents', label: 'Documents & Letters', subtitle: 'Vault, NOC & renewals', route: '/ess/documents', asset: 'file_doc', bg: theme.bgBrandSoft },
          { essKey: 'files', label: 'My Files & Drive', subtitle: 'Personal & shared drive', route: '/ess/files', asset: 'boxes', iconNode: <FolderFileIcon size={24} />, bg: theme.bgInfoSoft },
          { essKey: 'notes', label: 'My Notes', subtitle: 'Synced work notes & checklists', route: '/ess/notes', asset: 'clipboard', bg: theme.bgWarningSoft },
          { essKey: 'documents', label: 'HR Policies', subtitle: 'Company handbook & ack', route: '/ess/documents?tab=policies', asset: 'terms', bg: theme.bgVioletSoft },
        ],
      },
      {
        title: 'Assets, Growth & Careers',
        items: [
          { essKey: 'assets', label: 'My Assets & Repairs', subtitle: 'Assigned gear & IT issues', route: '/ess/assets', asset: 'boxes', bg: theme.bgInfoSoft },
        ],
      },
      {
        title: 'Growth & Learning',
        items: [
          { essKey: 'performance', label: 'OKRs & Appraisals', subtitle: 'Goals & review cycles', route: '/ess/performance', asset: 'chart', bg: theme.bgBrandSoft },
          { essKey: 'career-skills', label: 'Career & Skills', subtitle: 'Competency & progression', route: '/ess/career-skills', asset: 'rate', bg: theme.bgSuccessSoft },
          { essKey: 'training', label: 'Training & LMS', subtitle: 'Courses & certificates', route: '/ess/training', asset: 'translate', bg: theme.bgInfoSoft },
          { essKey: 'recruitment', label: 'Internal Careers', subtitle: 'Open roles & onboarding', route: '/ess/recruitment', asset: 'business_building', bg: theme.bgWarningSoft },
          { essKey: 'lifecycle', label: 'Warnings & Lifecycle', subtitle: 'Appeals, awards & exit', route: '/ess/lifecycle', asset: 'mobile_security_lock', bg: theme.bgDangerSoft },
        ],
      },
      {
        title: 'Team & Engagement',
        items: [
          { essKey: 'meetings', label: 'My Meetings', subtitle: 'Scheduled reviews & video calls', route: '/ess/meetings', asset: 'calendar', bg: theme.bgInfoSoft },
          { essKey: 'engagement', label: 'Engagement Suite', subtitle: 'Wall, polls, surveys & rewards', route: '/ess/engagement', asset: 'rate', bg: theme.bgDangerSoft },
          { essKey: 'whatsapp-assistant', label: 'WhatsApp Bot', subtitle: 'Quick ESS chat assistant', route: '/ess/whatsapp-assistant', asset: 'chat', bg: theme.bgSuccessSoft },
          { essKey: 'feedback', label: 'Suggestions & Feedback', subtitle: 'Ideas & workplace polls', route: '/ess/feedback', asset: 'chat', bg: theme.bgSuccessSoft },
          { essKey: 'people', label: 'Notice Board', subtitle: 'Company broadcasts', route: '/ess/people?tab=announcements', asset: 'signboard', bg: theme.bgBrandSoft },
        ],
      },
      {
        title: 'People, Support & Account',
        items: [
          { essKey: 'people', label: 'People & Kudos', subtitle: 'Directory & recognition', route: '/ess/people', asset: 'clients', bg: theme.bgVioletSoft },
        ],
      },
      {
        title: 'Helpdesk & Account Security',
        items: [
          { essKey: 'support', label: 'Helpdesk & POSH', subtitle: 'Support tickets & ICC', route: '/ess/support', asset: 'info', bg: theme.bgDangerSoft },
          { essKey: 'profile-requests', label: 'Profile Requests', subtitle: 'HR-verified changes', route: '/ess/profile-requests', asset: 'clipboard', bg: theme.bgInfoSoft },
          { essKey: 'permissions', label: 'My Permissions', subtitle: 'Active role, add-ons & scopes', route: '/ess/permissions', asset: 'shield', bg: theme.bgInfoSoft },
          { label: 'Two-Factor Auth (2FA)', subtitle: 'Authenticator QR & recovery codes', route: '/sheets/two-factor-auth', asset: 'mobile_security_lock', bg: theme.bgSuccessSoft },
          { label: 'Change Password', subtitle: '2-step OTP security', route: '/sheets/change-password', asset: 'mobile_security_lock', bg: theme.bgWarningSoft },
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

  const filteredHrGroups = useMemo(() => {
    if (!canAccessHr) return [];
    return hrSuiteGroups
      .map((group) => ({
        ...group,
        items: normalized
          ? group.items.filter((it) => `${it.label} ${it.subtitle}`.toLowerCase().includes(normalized))
          : group.items,
      }))
      .filter((group) => group.items.length > 0);
  }, [canAccessHr, hrSuiteGroups, normalized]);

  const filteredHrCount = useMemo(
    () => filteredHrGroups.reduce((sum, g) => sum + g.items.length, 0),
    [filteredHrGroups]
  );

  const filteredCategories = useMemo(
    () =>
      categories
        .map((cat) => ({
          ...cat,
          items: normalized
            ? cat.items.filter((it) => `${it.label} ${it.subtitle}`.toLowerCase().includes(normalized))
            : cat.items,
        }))
        .filter((cat) => cat.items.length > 0),
    [categories, normalized]
  );

  const hasAnySearchMatch =
    visibleSuites.length > 0 || filteredHrCount > 0 || filteredCategories.length > 0;

  const handleRefreshModules = useCallback(() => {
    impactLight();
    void bootstrapQuery.refetch();
  }, [bootstrapQuery]);

  const openModuleRoute = useCallback(
    (label: string, subtitle: string, route: string, badge = 'Explore') => {
      impactLight();
      usePeekGestureStore.getState().recordHistory('profile', {
        id: `apps-${route}`,
        title: label,
        subtitle,
        badge,
        route,
        symbol: 'safari',
      });
      router.push(route as never);
    },
    [router]
  );

  const renderTileGroup = (
    title: string,
    items: HubTileItem[],
    sectionIdx: number,
    accentTitle?: boolean
  ) => {
    if (layoutMode === 'list') {
      return (
        <StaggerReveal key={title} index={Math.min(sectionIdx, 7)} layout>
          <GroupedSection header={title} disableViewToggle>
            {items.map((item, idx) => (
              <GroupedRow
                key={`${title}-${item.label}`}
                title={item.label}
                subtitle={item.subtitle}
                leading={
                  item.iconNode ? (
                    <View style={[styles.listCustomIconBox, { backgroundColor: item.bg }]}>
                      {item.iconNode}
                    </View>
                  ) : (
                    <MasterHrmsAssetIcon
                      name={item.asset}
                      size={22}
                      containerSize={38}
                      backgroundColor={item.bg}
                      radius={Radius.md}
                    />
                  )
                }
                onPress={() => openModuleRoute(item.label, item.subtitle, item.route, title)}
                showChevron
                isLast={idx === items.length - 1}
              />
            ))}
          </GroupedSection>
        </StaggerReveal>
      );
    }

    return (
      <StaggerReveal key={title} index={Math.min(sectionIdx, 7)} layout style={styles.catSection}>
        <AppText
          variant="captionSemiBold"
          color={accentTitle ? theme.brandPrimary : theme.textSecondary}
        >
          {title.toUpperCase()}
        </AppText>
        <View style={styles.pastelGrid}>
          {items.map((item, idx) => (
            <StaggerReveal key={`${title}-${item.label}`} index={Math.min(idx, 6)} style={styles.pastelTileWrap}>
              <SpringPressable
                testID={`apps-tile-${item.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                onPress={() => openModuleRoute(item.label, item.subtitle, item.route, title)}
                pressScale={0.96}
                style={[
                  styles.pastelTile,
                  getLiquidGlassStyle(theme, 'tile'),
                  { backgroundColor: item.bg },
                ]}
              >
                <View style={styles.pastelTileTop}>
                  {item.iconNode ? (
                    <View style={[styles.tileCustomIconBox, { backgroundColor: theme.bgSurface }]}>
                      {item.iconNode}
                    </View>
                  ) : (
                    <MasterHrmsAssetIcon
                      name={item.asset}
                      size={24}
                      containerSize={42}
                      backgroundColor={theme.bgSurface}
                      radius={12}
                    />
                  )}
                  <AppSymbol name="chevron.right" size={13} color={theme.textMuted} weight="semibold" />
                </View>
                <View style={styles.tileCopy}>
                  <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                    {item.label}
                  </AppText>
                  <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                    {item.subtitle}
                  </AppText>
                </View>
              </SpringPressable>
            </StaggerReveal>
          ))}
        </View>
      </StaggerReveal>
    );
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: isHrMode ? 'Modules' : 'Work Hub' }} />
      <Stack.SearchBar
        placeholder="Search Leaves, Loans, Payslips, Policies, Holidays..."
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
          <View style={[styles.searchBar, getLiquidGlassStyle(theme, 'pill')]}>
            <AppSymbol name="magnifyingglass" size={18} color={theme.textMuted} weight="medium" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search Leaves, Loans, Payslips, Policies, Holidays..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="none"
              returnKeyType="search"
              style={[styles.searchInput, { color: theme.textPrimary }]}
            />
          </View>
        ) : null}

        {/* Pinned 5-Button Productivity Dock with Morph Layout Switcher */}
        <StaggerReveal index={0}>
          <AppCard padding={16} elevated style={styles.dockCard}>
            <View style={styles.dockHeader}>
              <View style={styles.suiteHeaderTitles}>
                <AppText variant="cardTitle">Quick Productivity Hub</AppText>
                <View style={styles.inlineCountRow}>
                  <RollingNumber
                    value={
                      visibleSuites.length +
                      filteredHrCount +
                      filteredCategories.reduce((sum, cat) => sum + cat.items.length, 0)
                    }
                    variant="micro"
                    color={theme.brandPrimary}
                  />
                  <AppText variant="micro" color={theme.textSecondary}>
                    workspace modules ready
                  </AppText>
                </View>
              </View>
              <View style={styles.layoutSegWrap}>
                <MorphSegmentedControl<'grid' | 'list'>
                  testID="apps-layout-segmented"
                  value={layoutMode}
                  onChange={setLayoutMode}
                  options={[
                    { value: 'grid', label: 'Grid', icon: 'square.grid.2x2' },
                    { value: 'list', label: 'List', icon: 'list.bullet' },
                  ]}
                />
              </View>
            </View>
            <View style={styles.dockRow}>
              {quickFiveApps.map(({ key, label, route, asset, bg }, idx) => (
                <StaggerReveal key={key} index={idx} style={styles.dockItem}>
                  <SpringPressable
                    testID={`apps-quick-${key}`}
                    onPress={() => {
                      impactLight();
                      router.push(route as never);
                    }}
                    pressScale={0.92}
                    glassSheen={false}
                    style={styles.dockItemBtn}
                  >
                    <MasterHrmsAssetIcon
                      name={asset}
                      size={isCompact ? 24 : 28}
                      containerSize={isCompact ? 44 : 52}
                      backgroundColor={bg}
                      radius={Radius.lg}
                    />
                    <AppText
                      variant={isCompact ? 'micro' : 'captionSemiBold'}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                    >
                      {label}
                    </AppText>
                  </SpringPressable>
                </StaggerReveal>
              ))}
            </View>
          </AppCard>
        </StaggerReveal>

        <MotionLayoutView style={styles.hubStack}>
          {/* Dynamic Tenant RBAC-Gated Enterprise Super-App Suites with SkeletonCrossfade */}
          <SkeletonCrossfade
            isLoading={bootstrapQuery.isLoading && !mobileBootstrap}
            skeleton={<EmployeeRowSkeleton count={3} />}
          >
            {visibleSuites.length > 0 ? (
              <StaggerReveal index={1} layout>
                <AppCard padding={16} elevated style={styles.suitesCard}>
                  <View style={styles.dockHeader}>
                    <View style={styles.suiteHeaderTitles}>
                      <AppText variant="cardTitle">Enterprise Super-App Suites</AppText>
                      <View style={styles.inlineCountRow}>
                        <RollingNumber
                          value={visibleSuites.length}
                          variant="captionSemiBold"
                          color={theme.brandPrimary}
                        />
                        <AppText variant="caption" color={theme.textSecondary}>
                          {`RBAC-enabled workspace suite${visibleSuites.length === 1 ? '' : 's'}`}
                        </AppText>
                      </View>
                    </View>
                    <SpringPressable
                      testID="apps-refresh-modules"
                      accessibilityRole="button"
                      accessibilityLabel="Refresh enabled Super-App modules"
                      disabled={bootstrapQuery.isFetching}
                      onPress={handleRefreshModules}
                      pressScale={0.94}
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
                        {bootstrapQuery.isFetching ? 'Syncing...' : 'Refresh'}
                      </AppText>
                    </SpringPressable>
                  </View>

                  <View style={styles.suiteList}>
                    {visibleSuites.map(({ key, label, subtitle, route, asset, bg }, idx) => {
                      const descriptor = descriptorByKey.get(key);
                      const badgeCount =
                        typeof descriptor?.badgeCount === 'number' && descriptor.badgeCount > 0
                          ? descriptor.badgeCount
                          : 0;
                      return (
                        <StaggerReveal key={key} index={Math.min(idx, 6)}>
                          <SpringPressable
                            testID={`apps-suite-${key}`}
                            accessibilityRole="button"
                            accessibilityLabel={`Open ${label}`}
                            onPress={() => {
                              impactLight();
                              router.push(route as never);
                            }}
                            pressScale={0.98}
                            style={[
                              styles.suiteRow,
                              { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                            ]}
                          >
                            <MasterHrmsAssetIcon
                              name={asset}
                              size={24}
                              containerSize={42}
                              backgroundColor={bg}
                              radius={Radius.md}
                            />
                            <View style={styles.suiteTextWrap}>
                              <AppText variant="bodySemiBold" numberOfLines={1}>
                                {label}
                              </AppText>
                              <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                                {subtitle}
                              </AppText>
                            </View>
                            <View style={styles.suiteTrailing}>
                              {badgeCount > 0 ? <AppBadge label={String(badgeCount)} tone="brand" /> : null}
                              <AppSymbol name="chevron.right" size={16} color={theme.textMuted} weight="semibold" />
                            </View>
                          </SpringPressable>
                        </StaggerReveal>
                      );
                    })}
                  </View>
                </AppCard>
              </StaggerReveal>
            ) : null}
          </SkeletonCrossfade>

          {filteredHrGroups.map((group, idx) =>
            renderTileGroup(group.title, group.items, idx + 2, true)
          )}

          {filteredCategories.map((cat, idx) =>
            renderTileGroup(cat.title, cat.items, idx + filteredHrGroups.length + 2)
          )}

          <MotionPresence visible={Boolean(normalized && !hasAnySearchMatch)}>
            <EmptyState
              illustration="queries"
              appearance="filled"
              accent="primary"
              backdrop="floor"
              title="No Modules Matched"
              message={`No workspace tool matches "${query.trim()}". Try searching leaves, payslips, loans, or assets.`}
            />
          </MotionPresence>
        </MotionLayoutView>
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
    paddingBottom: 110,
    gap: 16,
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
    fontSize: 16,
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
  viewToggleRow: {
    flexDirection: 'row',
    gap: 6,
  },
  viewToggleBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suiteHeaderTitles: {
    flex: 1,
    gap: 2,
  },
  refreshPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 44,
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
  suiteTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  suiteTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 6,
  },
  dockRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dockItem: {
    flex: 1,
    minWidth: 0,
  },
  dockItemBtn: {
    width: '100%',
    alignItems: 'center',
    gap: 6,
  },
  layoutSegWrap: {
    width: 132,
  },
  inlineCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  hubStack: {
    gap: 16,
  },
  catSection: {
    width: '100%',
    gap: 10,
  },
  pastelGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  pastelTileWrap: {
    width: '48.4%',
    minWidth: 0,
  },
  pastelTile: {
    width: '100%',
    minWidth: 0,
    minHeight: 106,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 13,
    justifyContent: 'space-between',
    gap: 10,
  },
  pastelTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listCustomIconBox: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tileCustomIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tileCopy: {
    gap: 2,
  },
});
