import React, { useMemo, useState } from 'react';
import { ColorValue, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { asNum } from '@/components/ess/helpers';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { FolderFileIcon } from '@/components/ui/file-type-icon';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { DashboardKpiSkeleton } from '@/components/ui/skeletons';
import { NativeHrMasterHrmsDeck } from '@/components/masterhrms-widgets/hr-deck';
import { NativeFinanceMasterHrmsDeck } from '@/components/masterhrms-widgets/finance-deck';
import { NativeSalesCrmMasterHrmsDeck } from '@/components/masterhrms-widgets/sales-crm-deck';
import { impactLight } from '@/utils/haptics';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { canAccessHrModule, type HrMobileModuleKey, isCoreModuleEnabled } from '@/utils/permissions';
import { isHrUser } from '@/utils/roles';

interface HrSuiteRow {
  key: string;
  label: string;
  subtitle: string;
  symbol: AppSymbolName;
  bg: ColorValue;
  fg: ColorValue;
}

export default function HrCommandHubScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const allowed = isHrUser(user);
  const financeEnabled = isCoreModuleEnabled(user, 'finance');
  const salesCrmEnabled =
    isCoreModuleEnabled(user, 'crm') || isCoreModuleEnabled(user, 'commerce');
  const [widgetSuite, setWidgetSuite] = useState<'hr' | 'finance' | 'sales'>('hr');

  const dashQuery = useQuery({
    queryKey: ['hr-dashboard'],
    queryFn: () => hrmsApi.getHrDashboard(),
    enabled: allowed,
  });

  const sections = useMemo(
    (): Array<{ header: string; rows: HrSuiteRow[] }> => [
      {
        header: 'People & Daily Operations',
        rows: [
          {
            key: 'approvals',
            label: 'HR Approvals Hub',
            subtitle: 'Leaves, regularizations, profile & claims',
            symbol: 'checkmark.circle',
            bg: theme.bgBrandSoft,
            fg: theme.brandPrimary,
          },
          {
            key: 'employees',
            label: 'Employee Directory',
            subtitle: 'Search workforce, status & contacts',
            symbol: 'person.2',
            bg: theme.bgInfoSoft,
            fg: theme.accentInfo,
          },
          {
            key: 'attendance',
            label: 'Attendance & Shifts',
            subtitle: 'Live check-ins, records, overtime & shifts',
            symbol: 'clock',
            bg: theme.bgSuccessSoft,
            fg: theme.success,
          },
          {
            key: 'timesheets',
            label: 'Timesheet Approvals',
            subtitle: 'Approve project hours & lock pay periods',
            symbol: 'timer',
            bg: theme.bgVioletSoft,
            fg: theme.accentViolet,
          },
          {
            key: 'projects',
            label: 'Projects Portfolio',
            subtitle: 'Delivery boards, milestones, sprints & risks',
            symbol: 'kanban',
            bg: theme.bgBrandSoft,
            fg: theme.brandPrimary,
          },
          {
            key: 'leave',
            label: 'Leave Management',
            subtitle: 'Applications, balances & leave types',
            symbol: 'calendar',
            bg: theme.bgWarningSoft,
            fg: theme.warning,
          },
        ],
      },
      {
        header: 'Payroll & Talent',
        rows: [
          {
            key: 'payroll',
            label: 'Payroll, Claims & EWA',
            subtitle: 'Runs, reimbursements, loans & drawdowns',
            symbol: 'creditcard',
            bg: theme.bgInfoSoft,
            fg: theme.accentInfo,
          },
          {
            key: 'recruitment',
            label: 'Recruitment & ATS',
            subtitle: 'Job postings, candidates, interviews & offers',
            symbol: 'briefcase',
            bg: theme.bgVioletSoft,
            fg: theme.accentViolet,
          },
          {
            key: 'performance',
            label: 'Performance & Appraisals',
            subtitle: 'Review cycles, ratings & goals',
            symbol: 'target',
            bg: theme.bgBrandSoft,
            fg: theme.brandPrimary,
          },
          {
            key: 'training',
            label: 'Training & LMS',
            subtitle: 'Programs, sessions & enrollments',
            symbol: 'book',
            bg: theme.bgSuccessSoft,
            fg: theme.success,
          },
        ],
      },
      {
        header: 'Lifecycle, Compliance & Insights',
        rows: [
          {
            key: 'lifecycle',
            label: 'Lifecycle & Exits',
            subtitle: 'Resignations, probation, trips & grievances',
            symbol: 'award',
            bg: theme.bgWarningSoft,
            fg: theme.warning,
          },
          {
            key: 'assets',
            label: 'Assets & Maintenance',
            subtitle: 'Asset register & equipment requests',
            symbol: 'laptop',
            bg: theme.bgInfoSoft,
            fg: theme.accentInfo,
          },
          {
            key: 'documents',
            label: 'Documents, Contracts & Letters',
            subtitle: 'HR vault, contracts & issued letters',
            symbol: 'folder.lock',
            bg: theme.bgBrandSoft,
            fg: theme.brandPrimary,
          },
          {
            key: 'organization',
            label: 'Organization & Broadcasts',
            subtitle: 'Announcements & department structure',
            symbol: 'megaphone',
            bg: theme.bgVioletSoft,
            fg: theme.accentViolet,
          },
          {
            key: 'compliance',
            label: 'POSH & Compliance',
            subtitle: 'ICC cases & statutory compliance',
            symbol: 'shield.alert',
            bg: theme.bgDangerSoft,
            fg: theme.danger,
          },
          {
            key: 'reports',
            label: 'Workforce Analytics',
            subtitle: 'Headcount, attendance & attrition KPIs',
            symbol: 'chart.line.uptrend',
            bg: theme.bgSuccessSoft,
            fg: theme.success,
          },
        ],
      },
      {
        header: 'Enterprise Add-Ons & AI Suites',
        rows: [
          {
            key: 'compensation',
            label: 'Compensation Planning',
            subtitle: 'Increment cycles & salary proposals',
            symbol: 'banknote',
            bg: theme.bgSuccessSoft,
            fg: theme.success,
          },
          {
            key: 'benefits',
            label: 'Benefits & ESOPs',
            subtitle: 'Insurance plans & claims review',
            symbol: 'shield.checkmark',
            bg: theme.bgInfoSoft,
            fg: theme.accentInfo,
          },
          {
            key: 'preboarding',
            label: 'Pre-boarding & KYC/BGV',
            subtitle: 'Verify KYC & convert to employee',
            symbol: 'person.check',
            bg: theme.bgBrandSoft,
            fg: theme.brandPrimary,
          },
          {
            key: 'workforce-planning',
            label: 'Workforce Planning',
            subtitle: 'Positions & headcount requisitions',
            symbol: 'person.2',
            bg: theme.bgVioletSoft,
            fg: theme.accentViolet,
          },
          {
            key: 'succession-skills',
            label: 'Succession & Skills',
            subtitle: 'Critical roles & skills matrix',
            symbol: 'star',
            bg: theme.bgBrandSoft,
            fg: theme.brandPrimary,
          },
          {
            key: 'exit-intelligence',
            label: 'Exit 2.0 & Alumni',
            subtitle: 'Exit intelligence & boomerang tracking',
            symbol: 'arrow.uturn.backward',
            bg: theme.bgWarningSoft,
            fg: theme.warning,
          },
          {
            key: 'engagement',
            label: 'Engagement Suite',
            subtitle: 'Surveys, polls & rewards fulfillment',
            symbol: 'heart',
            bg: theme.bgDangerSoft,
            fg: theme.danger,
          },
          {
            key: 'field-ops',
            label: 'Field Ops & SOS Monitor',
            subtitle: 'Live agents, SOS alerts & devices',
            symbol: 'mappin.and.ellipse',
            bg: theme.bgDangerSoft,
            fg: theme.danger,
          },
          {
            key: 'plant-ops',
            label: 'Plant Operations',
            subtitle: 'Visitor gate, canteen & PPE logs',
            symbol: 'building',
            bg: theme.bgInfoSoft,
            fg: theme.accentInfo,
          },
          {
            key: 'meetings',
            label: 'HR & Zoom Meetings',
            subtitle: 'Schedule & manage team meetings',
            symbol: 'video',
            bg: theme.bgBrandSoft,
            fg: theme.brandPrimary,
          },
          {
            key: 'whatsapp-bot',
            label: 'WhatsApp ESS Bot',
            subtitle: 'Bot status & test simulator',
            symbol: 'bubble.and.bubble',
            bg: theme.bgSuccessSoft,
            fg: theme.success,
          },
          {
            key: 'enterprise-integrations',
            label: 'Enterprise Integrations',
            subtitle: 'Bank H2H, Tally & SSO connectors',
            symbol: 'server',
            bg: theme.bgInfoSoft,
            fg: theme.accentInfo,
          },
          {
            key: 'people-ai',
            label: 'People Analytics & AI',
            subtitle: 'Flight risk & AI HR Copilot',
            symbol: 'chart.bar',
            bg: theme.bgVioletSoft,
            fg: theme.accentViolet,
          },
          {
            key: 'ai-agents',
            label: 'AI Agent Governance',
            subtitle: 'Autonomous agent toggles & undo',
            symbol: 'bolt',
            bg: theme.bgWarningSoft,
            fg: theme.warning,
          },
        ],
      },
    ],
    [theme]
  );

  const filteredSections = useMemo(() => {
    return sections
      .map((sec) => ({
        ...sec,
        rows: sec.rows.filter((row) => canAccessHrModule(user, row.key as HrMobileModuleKey)),
      }))
      .filter((sec) => sec.rows.length > 0);
  }, [sections, user]);

  if (!allowed) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'HR Command Hub' }} />
        <View style={styles.padded}>
          <EmptyState
            title="HR Access Required"
            message="This workspace is restricted to HR Managers and Workspace Administrators."
          />
        </View>
      </View>
    );
  }

  const headcount = (dashQuery.data?.headcount as Record<string, unknown> | undefined) || {};
  const pendingCount = asNum(
    (dashQuery.data?.leaveSummary as Record<string, unknown> | undefined)?.pendingCount ??
      (dashQuery.data?.approvals as Record<string, unknown> | undefined)?.pending ??
      (dashQuery.data?.metrics as Record<string, unknown> | undefined)?.pendingApprovals,
    0
  );

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'HR Command Hub' }} />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'announce',
            icon: 'megaphone',
            accessibilityLabel: 'Broadcast HR Announcement',
            onPress: () => router.push('/sheets/hr-announcement'),
          },
        ]}
      />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {dashQuery.isLoading ? (
          <DashboardKpiSkeleton />
        ) : dashQuery.isError ? (
          <ErrorState message="Unable to sync HR Command Hub." onRetry={() => void dashQuery.refetch()} />
        ) : (
          <>
            <View style={styles.kpiRow}>
              <AppCard padding={14} style={styles.kpiCard}>
                <AppText variant="h1" color={theme.brandPrimary} tabular>
                  {asNum(headcount.total, 0)}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Workforce
                </AppText>
              </AppCard>
              <AppCard padding={14} style={styles.kpiCard}>
                <AppText variant="h1" color={theme.success} tabular>
                  {asNum(headcount.presentToday, 0)}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Present
                </AppText>
              </AppCard>
              <AppCard padding={14} style={styles.kpiCard}>
                <AppText variant="h1" color={theme.warning} tabular>
                  {pendingCount}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Pending
                </AppText>
              </AppCard>
            </View>

            {financeEnabled || salesCrmEnabled ? (
              <View style={[styles.suiteSwitchRow, { backgroundColor: theme.bgSurfaceAlt }]}>
                {(
                  [
                    { id: 'hr', label: 'HR' },
                    ...(financeEnabled ? [{ id: 'finance' as const, label: 'Finance' }] : []),
                    ...(salesCrmEnabled ? [{ id: 'sales' as const, label: 'Sales & CRM' }] : []),
                  ] as const
                ).map((tab) => {
                  const active = widgetSuite === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      onPress={() => {
                        impactLight();
                        setWidgetSuite(tab.id);
                      }}
                      style={[
                        styles.suitePill,
                        active && { backgroundColor: theme.bgSurface },
                      ]}
                    >
                      <AppText
                        variant="captionSemiBold"
                        color={active ? theme.brandPrimary : theme.textSecondary}
                      >
                        {tab.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {widgetSuite === 'finance' && financeEnabled ? (
              <NativeFinanceMasterHrmsDeck title="Live Finance & Treasury" />
            ) : widgetSuite === 'sales' && salesCrmEnabled ? (
              <NativeSalesCrmMasterHrmsDeck title="Live Sales & CRM Pulse" mode="all" />
            ) : (
              <NativeHrMasterHrmsDeck
                presentToday={asNum(headcount.presentToday, 0)}
                activeEmployees={asNum(headcount.active ?? headcount.total, 0)}
              />
            )}
          </>
        )}

        {filteredSections.map((section) => (
          <GroupedSection key={section.header} header={section.header}>
            {section.rows.map((row, idx) => (
              <GroupedRow
                key={row.key}
                title={row.label}
                subtitle={row.subtitle}
                onPress={() =>
                  router.push((row.key === 'projects' ? '/apps/projects' : `/hr/${row.key}`) as never)
                }
                leading={
                  <View style={[styles.iconTile, { backgroundColor: row.bg }]}>
                    {row.symbol === 'folder.lock' || row.symbol === 'folder' ? (
                      <FolderFileIcon size={20} />
                    ) : (
                      <AppSymbol name={row.symbol} size={18} color={row.fg} weight="semibold" />
                    )}
                  </View>
                }
                trailing={
                  row.key === 'approvals' && pendingCount > 0 ? (
                    <AppBadge label={String(pendingCount)} tone="warning" />
                  ) : undefined
                }
                showChevron
                isLast={idx === section.rows.length - 1}
              />
            ))}
          </GroupedSection>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  padded: { padding: 16 },
  scroll: { padding: 16, paddingBottom: 32, gap: 14 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, alignItems: 'center', gap: 4 },
  suiteSwitchRow: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    borderCurve: 'continuous',
    gap: 4,
  },
  suitePill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 9,
    borderCurve: 'continuous',
  },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
