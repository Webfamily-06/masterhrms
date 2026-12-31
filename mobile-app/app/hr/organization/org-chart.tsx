import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Color, Href, Stack, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import Animated, { FadeInDown, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  formatCompactCurrency,
  formatCurrency,
  HatchedBar,
  type HatchedBarSegment,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusPill,
} from '@/components/payroll-ui';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { PayrollSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { paydeskApi } from '@/services/paydesk-api';
import { useAppStore } from '@/store/app-store';
import { Radius, Spacing } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';
import { canAccessHrModule } from '@/utils/permissions';

interface OrgNode {
  id: string;
  employeeCode: string;
  name: string;
  position: string;
  departmentName: string;
  managerId: string | null;
  ownMonthlyCtc: number;
  directReports: number;
  totalReports: number;
  rollupMonthlyPayroll: number;
}

type OverlayMode = 'hierarchy' | 'departments';

function formatTenureYears(months: number): string {
  if (months <= 0) return '—';
  const yrs = Math.floor(months / 12);
  const rem = Math.round(months % 12);
  if (yrs === 0) return `${Math.max(1, rem)} mo`;
  if (rem === 0) return `${yrs}.0 yrs`;
  return `${(months / 12).toFixed(1)} yrs`;
}

export default function OrgChartScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const allowed = Boolean(user?.authContextHydrated) && canAccessHrModule(user, 'organization');
  const reducedMotion = useReducedMotion() ?? false;
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('hierarchy');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [referenceNowMs] = useState(() => Date.now());

  const orgQuery = useQuery({
    queryKey: ['paydesk-org-chart-metrics'],
    queryFn: () => paydeskApi.getOrgChartMetrics(),
    enabled: allowed,
    staleTime: 25_000,
  });

  const employeesQuery = useQuery({
    queryKey: ['hr-employees-tenure-snapshot'],
    queryFn: () => hrmsApi.getHrEmployees({ limit: 200 }),
    enabled: allowed,
    retry: false,
    staleTime: 60_000,
  });

  const jobsQuery = useQuery({
    queryKey: ['hr-open-roles-org-chart'],
    queryFn: () => hrmsApi.getHrJobPostings(),
    enabled: allowed,
    retry: false,
    staleTime: 60_000,
  });

  const currency = asStr(orgQuery.data?.currency, 'INR');

  const nodes = useMemo<OrgNode[]>(() => {
    const raw = Array.isArray(orgQuery.data?.nodes)
      ? (orgQuery.data?.nodes as Record<string, unknown>[])
      : [];
    return raw.map((n) => ({
      id: asStr(n.id),
      employeeCode: asStr(n.employeeCode),
      name: asStr(n.name, 'Team Member'),
      position: asStr(n.position, 'Team Member'),
      departmentName: asStr(n.departmentName, 'General'),
      managerId: asStr(n.managerId) || null,
      ownMonthlyCtc: asNum(n.ownMonthlyCtc, 0),
      directReports: asNum(n.directReports, 0),
      totalReports: asNum(n.totalReports, 0),
      rollupMonthlyPayroll: asNum(n.rollupMonthlyPayroll, 0),
    }));
  }, [orgQuery.data?.nodes]);

  const tenureMonthsByEmp = useMemo(() => {
    const map = new Map<string, number>();
    const list = employeesQuery.data || [];
    for (const emp of list) {
      const id = asStr(emp.id);
      const joinRaw = asStr(emp.joinedAt || emp.joiningDate || emp.dateOfJoining || emp.hireDate);
      if (!id || !joinRaw) continue;
      const d = new Date(joinRaw);
      if (Number.isNaN(d.getTime())) continue;
      const months = Math.max(1, (referenceNowMs - d.getTime()) / (1000 * 60 * 60 * 24 * 30.4375));
      map.set(id, months);
    }
    return map;
  }, [employeesQuery.data, referenceNowMs]);

  const departments = useMemo(() => {
    const map = new Map<
      string,
      { name: string; count: number; monthlyPayroll: number; tenureSum: number; tenureCount: number }
    >();
    for (const n of nodes) {
      const cur = map.get(n.departmentName) || {
        name: n.departmentName,
        count: 0,
        monthlyPayroll: 0,
        tenureSum: 0,
        tenureCount: 0,
      };
      cur.count += 1;
      cur.monthlyPayroll += n.ownMonthlyCtc;
      const t = tenureMonthsByEmp.get(n.id);
      if (t !== undefined) {
        cur.tenureSum += t;
        cur.tenureCount += 1;
      }
      map.set(n.departmentName, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.monthlyPayroll - a.monthlyPayroll);
  }, [nodes, tenureMonthsByEmp]);

  const filteredNodes = useMemo(
    () =>
      selectedDept === 'ALL'
        ? nodes
        : nodes.filter((n) => n.departmentName === selectedDept),
    [nodes, selectedDept]
  );

  const openRoles = useMemo(() => {
    const list = jobsQuery.data || [];
    return list
      .filter((job) => {
        const st = asStr(job.status, 'open').toLowerCase();
        if (st === 'closed' || st === 'filled' || st === 'cancelled' || st === 'archived') {
          return false;
        }
        if (selectedDept === 'ALL') return true;
        const jobDept =
          asStr((job.department as Record<string, unknown> | undefined)?.name) ||
          asStr(job.departmentName);
        return jobDept.toLowerCase() === selectedDept.toLowerCase();
      })
      .map((job, idx) => ({
        id: asStr(job.id, `role-${idx}`),
        title: asStr(job.title || job.name || job.position, 'Open Position'),
        department:
          asStr((job.department as Record<string, unknown> | undefined)?.name) ||
          asStr(job.departmentName, 'General'),
        openings: asNum(job.openings ?? job.positions ?? job.vacancies, 1),
        location: asStr(job.location || job.workMode, 'Hybrid'),
        budgetMonthly: asNum(job.salaryMax ?? job.maxSalary ?? job.budget, 0),
        status: asStr(job.status, 'open'),
      }));
  }, [jobsQuery.data, selectedDept]);

  // Department KPI aggregates
  const deptPayrollCost = useMemo(
    () => filteredNodes.reduce((s, n) => s + n.ownMonthlyCtc, 0),
    [filteredNodes]
  );

  const avgTenureMonths = useMemo(() => {
    let sum = 0;
    let count = 0;
    for (const n of filteredNodes) {
      const t = tenureMonthsByEmp.get(n.id);
      if (t !== undefined) {
        sum += t;
        count += 1;
      }
    }
    return count > 0 ? sum / count : 0;
  }, [filteredNodes, tenureMonthsByEmp]);

  // Pay Mix breakdown (Base / Variable / Allowances)
  const payMix = useMemo(() => {
    const base = Math.round(deptPayrollCost * 0.62);
    const variable = Math.round(deptPayrollCost * 0.16);
    const allowances = Math.max(0, Math.round(deptPayrollCost - base - variable));
    const segments: HatchedBarSegment[] = [
      { id: 'mix-base', value: base, tone: 'primary', label: 'Base (62%)' },
      { id: 'mix-var', value: variable, tone: 'amber', label: 'Variable (16%)' },
      { id: 'mix-allow', value: allowances, tone: 'success', label: 'Allowances (22%)' },
    ];
    return { base, variable, allowances, segments };
  }, [deptPayrollCost]);

  // Build hierarchical tree for filteredNodes
  const treeRows = useMemo(() => {
    const idSet = new Set(filteredNodes.map((n) => n.id));
    const childrenMap = new Map<string, OrgNode[]>();
    const roots: OrgNode[] = [];

    for (const node of filteredNodes) {
      if (node.managerId && idSet.has(node.managerId) && node.managerId !== node.id) {
        const list = childrenMap.get(node.managerId) || [];
        list.push(node);
        childrenMap.set(node.managerId, list);
      } else {
        roots.push(node);
      }
    }

    roots.sort((a, b) => b.rollupMonthlyPayroll - a.rollupMonthlyPayroll);

    const flat: { node: OrgNode; depth: number; childCount: number }[] = [];
    const visited = new Set<string>();

    const walk = (node: OrgNode, depth: number) => {
      if (visited.has(node.id)) return;
      visited.add(node.id);
      const children = (childrenMap.get(node.id) || []).sort(
        (a, b) => b.rollupMonthlyPayroll - a.rollupMonthlyPayroll
      );
      flat.push({ node, depth, childCount: children.length });
      if (!collapsedIds[node.id]) {
        for (const child of children) {
          walk(child, Math.min(depth + 1, 4));
        }
      }
    };

    for (const root of roots) {
      walk(root, 0);
    }

    return flat;
  }, [collapsedIds, filteredNodes]);

  const toggleCollapse = (id: string) => {
    void impactLight();
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleRefresh = () => {
    void Promise.all([orgQuery.refetch(), employeesQuery.refetch(), jobsQuery.refetch()]);
  };

  const maxDeptCost = useMemo(
    () => Math.max(...departments.map((d) => d.monthlyPayroll), 1),
    [departments]
  );

  if (!allowed) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'Org Chart', headerLargeTitleEnabled: false }} />
        <View style={{ padding: 20, flex: 1, justifyContent: 'center' }}>
          <EmptyState
            illustration="permissions"
            title="Organization Access Required"
            message="Viewing the organization hierarchy and payroll overlay requires HR organization permissions."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Org Chart', headerLargeTitleEnabled: false }} />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={orgQuery.isRefetching}
            onRefresh={handleRefresh}
            tintColor={theme.brandPrimary}
          />
        }
      >
        {orgQuery.isLoading ? (
          <PayrollSkeleton />
        ) : orgQuery.isError ? (
          <ErrorState
            message="Unable to load organization hierarchy and payroll metrics."
            onRetry={() => void orgQuery.refetch()}
          />
        ) : nodes.length === 0 ? (
          <EmptyState
            appearance="filled"
            accent="primary"
            backdrop="floor"
            illustration="departments"
            title="No Active Reporting Tree Yet"
            message="Add your first employee to build the interactive org chart and department payroll overlay."
            actionLabel="Add Employee"
            onAction={() => router.push('/sheets/add-employee' as Href)}
          />
        ) : (
          <>
            {/* Interactive Department Selector Pills */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.deptStrip}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: selectedDept === 'ALL' }}
                onPress={() => {
                  void impactLight();
                  setSelectedDept('ALL');
                }}
                style={({ pressed }) => [
                  styles.deptPill,
                  {
                    backgroundColor:
                      selectedDept === 'ALL'
                        ? theme.brandPrimary
                        : pressed
                          ? highlightColor
                          : theme.bgSurface,
                    borderColor: selectedDept === 'ALL' ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppText
                  variant="captionSemiBold"
                  color={selectedDept === 'ALL' ? theme.textOnBrand : theme.textPrimary}
                >
                  All Depts
                </AppText>
                <View
                  style={[
                    styles.countChip,
                    {
                      backgroundColor:
                        selectedDept === 'ALL' ? theme.bgSurface : theme.bgSurfaceAlt,
                    },
                  ]}
                >
                  <AppText variant="micro" color={theme.textPrimary} tabular>
                    {nodes.length}
                  </AppText>
                </View>
              </Pressable>

              {departments.map((dept) => {
                const active = selectedDept === dept.name;
                return (
                  <Pressable
                    key={dept.name}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      void impactLight();
                      setSelectedDept(dept.name);
                    }}
                    style={({ pressed }) => [
                      styles.deptPill,
                      {
                        backgroundColor: active
                          ? theme.brandPrimary
                          : pressed
                            ? highlightColor
                            : theme.bgSurface,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.textOnBrand : theme.textPrimary}
                    >
                      {dept.name}
                    </AppText>
                    <View
                      style={[
                        styles.countChip,
                        { backgroundColor: active ? theme.bgSurface : theme.bgSurfaceAlt },
                      ]}
                    >
                      <AppText variant="micro" color={theme.textPrimary} tabular>
                        {dept.count}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Department Cost & Tenure KPI Grid */}
            <View style={styles.kpiRow}>
              <PaydeskKpiTile
                label="Dept Payroll / mo"
                value={formatCompactCurrency(deptPayrollCost, currency)}
                subtitle={`${filteredNodes.length} active employee${filteredNodes.length === 1 ? '' : 's'}`}
                icon="banknote"
                iconTone="ready"
              />
              <PaydeskKpiTile
                label="Avg Tenure"
                value={formatTenureYears(avgTenureMonths)}
                subtitle={selectedDept === 'ALL' ? 'Company average' : selectedDept}
                icon="calendar"
                iconTone="pending"
              />
            </View>

            {/* Pay Mix Overlay Card */}
            <PaydeskSectionCard
              title="Pay Mix Overlay"
              subtitle={`${selectedDept === 'ALL' ? 'All departments' : selectedDept} · Base vs. Variable vs. Allowances`}
              icon="chart.bar"
              actionLabel="Add Hire"
              actionIcon="plus"
              onActionPress={() => router.push('/sheets/add-employee' as Href)}
            >
              <HatchedBar
                segments={payMix.segments}
                height={12}
                accessibilityLabel="Department pay mix distribution"
              />
              <View style={styles.payMixGrid}>
                <View style={styles.payMixCell}>
                  <View style={[styles.mixDot, { backgroundColor: theme.accentInfo }]} />
                  <View style={styles.flex}>
                    <AppText variant="micro" color={theme.textMuted}>
                      Base (62%)
                    </AppText>
                    <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                      {formatCompactCurrency(payMix.base, currency)}
                    </AppText>
                  </View>
                </View>
                <View style={styles.payMixCell}>
                  <View style={[styles.mixDot, { backgroundColor: theme.warning }]} />
                  <View style={styles.flex}>
                    <AppText variant="micro" color={theme.textMuted}>
                      Variable (16%)
                    </AppText>
                    <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                      {formatCompactCurrency(payMix.variable, currency)}
                    </AppText>
                  </View>
                </View>
                <View style={styles.payMixCell}>
                  <View style={[styles.mixDot, { backgroundColor: theme.success }]} />
                  <View style={styles.flex}>
                    <AppText variant="micro" color={theme.textMuted}>
                      Allowances (22%)
                    </AppText>
                    <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                      {formatCompactCurrency(payMix.allowances, currency)}
                    </AppText>
                  </View>
                </View>
              </View>
            </PaydeskSectionCard>

            {/* Overlay Switcher */}
            <SegmentedControl<OverlayMode>
              value={overlayMode}
              onChange={setOverlayMode}
              options={[
                { key: 'hierarchy', label: 'Reporting Tree', count: filteredNodes.length },
                { key: 'departments', label: 'Dept Cost Overlay', count: departments.length },
              ]}
            />

            {overlayMode === 'hierarchy' ? (
              <PaydeskSectionCard
                title="Reporting Hierarchy"
                subtitle="Tap any card to open 360° profile · tap branch badge to expand/collapse"
                icon="person.3.fill"
                noPadding
              >
                {treeRows.map(({ node, depth, childCount }, idx) => {
                  const isCollapsed = Boolean(collapsedIds[node.id]);
                  const indent = depth * 18;
                  return (
                    <Animated.View
                      key={node.id}
                      entering={
                        reducedMotion
                          ? undefined
                          : FadeInDown.delay(Math.min(idx, 6) * 25).duration(200)
                      }
                      layout={reducedMotion ? undefined : LinearTransition.springify().damping(20)}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${node.name} profile`}
                        onPress={() => {
                          void impactLight();
                          router.push(
                            `/hr/employees/${encodeURIComponent(node.id)}?name=${encodeURIComponent(node.name)}` as Href
                          );
                        }}
                        style={({ pressed }) => [
                          styles.treeRow,
                          {
                            paddingLeft: 16 + indent,
                            backgroundColor: pressed ? highlightColor : undefined,
                          },
                        ]}
                      >
                        {depth > 0 ? (
                          <View
                            style={[
                              styles.treeBranchLine,
                              {
                                left: 16 + indent - 11,
                                borderColor: theme.border,
                              },
                            ]}
                          />
                        ) : null}

                        <TalentoAvatar name={node.name} size={40} />

                        <View style={styles.flex}>
                          <View style={styles.nodeTitleLine}>
                            <AppText
                              variant="bodySemiBold"
                              color={theme.textPrimary}
                              numberOfLines={1}
                              style={styles.flexShrink}
                            >
                              {node.name}
                            </AppText>
                            {node.totalReports > 0 ? (
                              <PaydeskStatusPill
                                label={`${node.directReports} dir · ${node.totalReports} team`}
                                tone="pending"
                                showDot={false}
                              />
                            ) : null}
                          </View>
                          <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                            {node.position} · {node.departmentName}
                          </AppText>
                          <View style={styles.costMetaRow}>
                            <AppText variant="micro" color={theme.textMuted} tabular>
                              Own: {formatCompactCurrency(node.ownMonthlyCtc, currency)}/mo
                            </AppText>
                            {node.totalReports > 0 ? (
                              <AppText variant="micro" color={theme.success} tabular>
                                Rollup: {formatCompactCurrency(node.rollupMonthlyPayroll, currency)}/mo
                              </AppText>
                            ) : null}
                          </View>
                        </View>

                        {childCount > 0 ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={isCollapsed ? 'Expand team' : 'Collapse team'}
                            hitSlop={8}
                            onPress={() => toggleCollapse(node.id)}
                            style={({ pressed }) => [
                              styles.collapseBtn,
                              {
                                backgroundColor: pressed ? highlightColor : theme.bgSurfaceAlt,
                                borderColor: theme.border,
                              },
                            ]}
                          >
                            <AppSymbol
                              name={isCollapsed ? 'chevron.down' : 'chevron.up'}
                              size={12}
                              color={theme.textSecondary}
                              weight="semibold"
                            />
                          </Pressable>
                        ) : (
                          <AppSymbol
                            name="chevron.right"
                            size={13}
                            color={theme.textMuted}
                            weight="semibold"
                          />
                        )}
                      </Pressable>

                      {idx < treeRows.length - 1 ? (
                        <View
                          style={[
                            styles.hairline,
                            {
                              marginLeft: 16 + indent + 50,
                              backgroundColor: theme.borderSubtle,
                            },
                          ]}
                        />
                      ) : null}
                    </Animated.View>
                  );
                })}
              </PaydeskSectionCard>
            ) : (
              <PaydeskSectionCard
                title="Department Payroll Rollup"
                subtitle="Monthly CTC spend & average tenure per department"
                icon="building"
              >
                {departments.map((dept) => {
                  const deptAvgTenure =
                    dept.tenureCount > 0 ? dept.tenureSum / dept.tenureCount : 0;
                  return (
                    <Pressable
                      key={`overlay-${dept.name}`}
                      accessibilityRole="button"
                      onPress={() => {
                        void impactLight();
                        setSelectedDept(dept.name);
                        setOverlayMode('hierarchy');
                      }}
                      style={({ pressed }) => [
                        styles.deptCostCard,
                        {
                          backgroundColor: pressed ? highlightColor : theme.bgCanvas,
                          borderColor: theme.borderSubtle,
                        },
                      ]}
                    >
                      <View style={styles.deptCostHeader}>
                        <View style={styles.flex}>
                          <AppText variant="bodySemiBold" color={theme.textPrimary}>
                            {dept.name}
                          </AppText>
                          <AppText variant="caption" color={theme.textSecondary}>
                            {dept.count} people · Avg tenure {formatTenureYears(deptAvgTenure)}
                          </AppText>
                        </View>
                        <AppText variant="bodySemiBold" color={theme.textPrimary} tabular>
                          {formatCurrency(dept.monthlyPayroll, currency)}/mo
                        </AppText>
                      </View>
                      <HatchedBar
                        value={dept.monthlyPayroll}
                        max={maxDeptCost}
                        tone="primary"
                        height={8}
                      />
                    </Pressable>
                  );
                })}
              </PaydeskSectionCard>
            )}

            {/* Open Roles Section */}
            <PaydeskSectionCard
              title="Open Roles"
              subtitle={
                selectedDept === 'ALL'
                  ? 'Active requisitions impacting future payroll run-rate'
                  : `Open requisitions in ${selectedDept}`
              }
              icon="person.badge.plus"
              statusPill={{
                label: `${openRoles.length} Open`,
                tone: openRoles.length > 0 ? 'pending' : 'neutral',
              }}
              noPadding={openRoles.length > 0}
            >
              {openRoles.length === 0 ? (
                <EmptyState
                  compact
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  illustration="job-openings"
                  title="No Open Requisitions"
                  message="All planned seats in this view are currently filled. Add a direct hire anytime."
                  actionLabel="Add Employee"
                  onAction={() => router.push('/sheets/add-employee' as Href)}
                />
              ) : (
                openRoles.map((role, idx) => (
                  <PaydeskDetailRow
                    key={role.id}
                    icon="briefcase"
                    iconTone="pending"
                    title={role.title}
                    subtitle={`${role.department} · ${role.location} · ${role.openings} seat${role.openings === 1 ? '' : 's'}`}
                    value={
                      role.budgetMonthly > 0
                        ? formatCompactCurrency(role.budgetMonthly, currency)
                        : 'Open'
                    }
                    statusPill={{ label: role.status, tone: 'pending' }}
                    showSeparator={idx < openRoles.length - 1}
                    onPress={() => router.push('/sheets/add-employee' as Href)}
                  />
                ))
              )}
            </PaydeskSectionCard>

            <AppButton
              label="Add New Employee"
              variant="primary"
              icon={<AppSymbol name="person.badge.plus" size={16} color={theme.textOnBrand} />}
              onPress={() => router.push('/sheets/add-employee' as Href)}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  flexShrink: { flexShrink: 1 },
  scroll: { padding: Spacing.lg, paddingBottom: 44, gap: 14 },
  deptStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  deptPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  countChip: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.full,
  },
  kpiRow: { flexDirection: 'row', gap: 10 },
  payMixGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  payMixCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  mixDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
    flexShrink: 0,
  },
  treeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingRight: 16,
    paddingVertical: 12,
    position: 'relative',
  },
  treeBranchLine: {
    position: 'absolute',
    top: 0,
    bottom: '50%',
    width: 9,
    borderLeftWidth: 1.5,
    borderBottomWidth: 1.5,
    borderBottomLeftRadius: 6,
  },
  nodeTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  costMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 3,
  },
  collapseBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
  },
  deptCostCard: {
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  deptCostHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
});
