import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Color, Href, Stack, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  formatCompactCurrency,
  formatCurrency,
  PaydeskDetailRow,
  PaydeskSectionCard,
  PaydeskStatusPill,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { PdfFileIcon } from '@/components/ui/file-type-icon';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { splitPrefixHighlight } from '@/components/ui/search-experience-helpers';
import {
  LiquidScrollView,
  MorphSegmentedControl,
  type MorphSegmentOption,
  MotionLayoutView,
  MotionPresence,
  RollingNumber,
  SharedElementSource,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { EmployeeRowSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi, type GlobalSearchResponse } from '@/services/paydesk-api';
import { useAppStore } from '@/store/app-store';
import { FontFamily, Radius, Spacing, type ThemeMode } from '@/theme/tokens';
import { impactLight, notifySuccess } from '@/utils/haptics';
import {
  canAccessHrModule,
  hasPermission,
  isCoreModuleEnabled,
  isWorkspaceAdmin,
} from '@/utils/permissions';
import { isHrUser, isManagerUser } from '@/utils/roles';

type SearchCategoryKey = 'all' | 'people' | 'tasks' | 'payslips' | 'actions';

interface NormalizedTask {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  href: Href;
}

interface NormalizedPerson {
  id: string;
  name: string;
  subtitle: string;
  salary?: number | null;
  href: Href;
}

interface NormalizedPayslip {
  id: string;
  title: string;
  periodLabel: string;
  netSalary?: number | null;
  status: string;
  href: Href;
}

interface NormalizedPayRun {
  id: string;
  title: string;
  subtitle: string;
  totalNet?: number | null;
  status: string;
  href: Href;
}

interface QuickActionItem {
  id: string;
  label: string;
  subtitle: string;
  icon: AppSymbolName;
  iconTone: PaydeskStatusTone;
  href: Href;
  keywords: readonly string[];
}

interface SystemCommandItem {
  id: string;
  testID: string;
  label: string;
  subtitle: string;
  icon: AppSymbolName;
  iconTone: PaydeskStatusTone;
  keywords: readonly string[];
  themeTarget?: ThemeMode;
  href?: Href;
}

interface RecentlyVisitedItem {
  id: string;
  title: string;
  subtitle: string;
  href: Href;
  kind: 'person' | 'payslip' | 'run' | 'action';
  entityId?: string;
}

const RECENT_SEARCHES_KEY = '@masterhrms:paydesk_recent_searches_v1';
const RECENTLY_VISITED_KEY = '@masterhrms:paydesk_recently_visited_v1';
const MAX_RECENT_SEARCHES = 6;
const MAX_RECENTLY_VISITED = 6;
const SEARCH_DEBOUNCE_MS = 220;

const CATEGORY_SEGMENTS: readonly MorphSegmentOption<SearchCategoryKey>[] = [
  { value: 'all', label: 'All', icon: 'square.grid.2x2' },
  { value: 'people', label: 'People', icon: 'person.2' },
  { value: 'tasks', label: 'Tasks', icon: 'checkmark.square' },
  { value: 'payslips', label: 'Payslips', icon: 'doc' },
  { value: 'actions', label: 'Actions', icon: 'bolt' },
];

const QUICK_ACTIONS: readonly QuickActionItem[] = [
  {
    id: 'my-tasks',
    label: 'My Tasks & Folders',
    subtitle: 'Open task folders, due soon checklist, subtasks & comments',
    icon: 'checkmark.square',
    iconTone: 'ready',
    href: '/apps/tasks' as Href,
    keywords: ['task', 'tasks', 'todo', 'checklist', 'folder', 'overdue', 'subtask'],
  },
  {
    id: 'company-setup',
    label: 'Company Setup',
    subtitle: 'Statutory IDs, pay schedule, bank account & approvers',
    icon: 'building',
    iconTone: 'pending',
    href: '/sheets/company-setup' as Href,
    keywords: ['setup', 'company', 'onboarding', 'pan', 'tan', 'bank', 'treasury', 'checklist'],
  },
  {
    id: 'run-payroll',
    label: 'Run Payroll',
    subtitle: 'Prepare, calculate, approve & publish monthly payroll',
    icon: 'banknote',
    iconTone: 'ready',
    href: '/hr/payroll' as Href,
    keywords: ['run', 'payroll', 'salary', 'disburse', 'payout', 'pay'],
  },
  {
    id: 'review-approvals',
    label: 'Review Approvals',
    subtitle: 'Pending leave, expense, attendance & payroll sign-offs',
    icon: 'checkmark.circle',
    iconTone: 'warning',
    href: '/hr/approvals' as Href,
    keywords: ['approve', 'approvals', 'review', 'pending', 'requests'],
  },
  {
    id: 'variable-inputs',
    label: 'Variable Inputs',
    subtitle: 'Bonuses, overtime, arrears, incentives & deductions',
    icon: 'slider.horizontal.3',
    iconTone: 'pending',
    href: '/hr/payroll' as Href,
    keywords: ['variable', 'bonus', 'overtime', 'incentive', 'arrears', 'inputs', 'deductions'],
  },
  {
    id: 'what-if-simulator',
    label: 'What-If Simulator',
    subtitle: 'Model merit raises, new hires & payroll budget impact',
    icon: 'chart.line.uptrend',
    iconTone: 'pending',
    href: '/hr/payroll' as Href,
    keywords: ['what-if', 'what if', 'simulator', 'forecast', 'raise', 'budget', 'scenario'],
  },
  {
    id: 'apply-leave',
    label: 'Apply Leave',
    subtitle: 'Submit full-day or half-day time off request',
    icon: 'calendar',
    iconTone: 'warning',
    href: '/sheets/apply-leave' as Href,
    keywords: ['leave', 'vacation', 'pto', 'holiday', 'time off', 'sick'],
  },
  {
    id: 'submit-claim',
    label: 'Submit Claim',
    subtitle: 'Upload receipts and file an expense reimbursement',
    icon: 'receipt',
    iconTone: 'ready',
    href: '/sheets/submit-claim' as Href,
    keywords: ['claim', 'expense', 'reimbursement', 'receipt', 'travel'],
  },
  {
    id: 'projects-portfolio',
    label: 'Projects Portfolio',
    subtitle: 'Open project boards, sprints, milestones & RAID logs',
    icon: 'kanban',
    iconTone: 'ready',
    href: '/apps/projects' as Href,
    keywords: ['project', 'projects', 'kanban', 'board', 'sprint', 'milestone', 'raid', 'risk'],
  },
  {
    id: 'create-project',
    label: 'New Project',
    subtitle: 'Create a project workspace with budget and timeline',
    icon: 'plus.circle',
    iconTone: 'pending',
    href: '/sheets/create-project' as Href,
    keywords: ['new project', 'create project', 'project', 'budget'],
  },
  {
    id: 'log-timesheet',
    label: 'Log Work Hours',
    subtitle: 'Record project timesheet entry or manage active timer',
    icon: 'timer',
    iconTone: 'warning',
    href: '/ess/timesheet' as Href,
    keywords: ['timesheet', 'timer', 'hours', 'billable', 'worklog'],
  },
  {
    id: 'hr-timesheets',
    label: 'HR Timesheet Approvals',
    subtitle: 'Approve team worklogs & lock payroll overtime period',
    icon: 'checkmark.circle',
    iconTone: 'ready',
    href: '/hr/timesheets' as Href,
    keywords: ['timesheets', 'approve hours', 'overtime', 'payroll lock', 'hr'],
  },
];

function statusToPaydeskTone(status?: string | null): PaydeskStatusTone {
  const s = (status || '').toLowerCase();
  if (
    s.includes('paid') ||
    s.includes('approv') ||
    s.includes('publish') ||
    s.includes('active') ||
    s.includes('settled') ||
    s.includes('deliver') ||
    s.includes('sent')
  ) {
    return 'ready';
  }
  if (s.includes('fail') || s.includes('reject') || s.includes('block') || s.includes('bounce')) {
    return 'blocked';
  }
  if (s.includes('pend') || s.includes('review') || s.includes('hold') || s.includes('warn')) {
    return 'warning';
  }
  if (s.includes('draft') || s.includes('calc') || s.includes('process') || s.includes('open')) {
    return 'pending';
  }
  return 'neutral';
}

function formatStatusLabel(status?: string | null): string {
  const raw = (status || 'Active').replace(/[_-]+/g, ' ').trim();
  if (!raw) return 'Active';
  return raw.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function mapActionRoute(rawHref: string | undefined, label: string, isHrMode: boolean): Href {
  const h = (rawHref || '').trim();
  if (
    h.startsWith('/sheets/') ||
    h.startsWith('/hr/') ||
    h.startsWith('/ess/') ||
    h.startsWith('/apps/') ||
    h.startsWith('/chat')
  ) {
    return h as Href;
  }
  const hay = `${h} ${label}`.toLowerCase();
  if (hay.includes('setup') || hay.includes('onboarding')) return '/sheets/company-setup' as Href;
  if (hay.includes('leave')) return '/sheets/apply-leave' as Href;
  if (hay.includes('expense') || hay.includes('claim')) return '/sheets/submit-claim' as Href;
  if (hay.includes('approv')) return (isHrMode ? '/hr/approvals' : '/ess/leave') as Href;
  if (hay.includes('people') || hay.includes('employee')) return (isHrMode ? '/hr/employees' : '/ess/people') as Href;
  return (isHrMode ? '/hr/payroll' : '/ess/payroll') as Href;
}

function normalizeSearchResponse(
  raw: GlobalSearchResponse | Record<string, unknown> | undefined,
  isHrMode: boolean
): {
  people: NormalizedPerson[];
  tasks: NormalizedTask[];
  payslips: NormalizedPayslip[];
  runs: NormalizedPayRun[];
  serverActions: QuickActionItem[];
} {
  if (!raw || typeof raw !== 'object') {
    return { people: [], tasks: [], payslips: [], runs: [], serverActions: [] };
  }
  const rec = raw as Record<string, unknown>;

  // Support both `people` (typed contract) and `employees` (live PaydeskPayrollService payload)
  const rawPeople = (
    Array.isArray(rec.people)
      ? rec.people
      : Array.isArray(rec.employees)
        ? rec.employees
        : []
  ) as Record<string, unknown>[];

  const people: NormalizedPerson[] = rawPeople.map((item, idx) => {
    const id = asStr(item.id, `emp-${idx}`);
    const name = asStr(item.name || item.title, 'Employee');
    const composedSubtitle = [
      asStr(item.role),
      asStr(item.department),
      asStr(item.code),
    ]
      .filter(Boolean)
      .join(' · ');
    const subtitle = composedSubtitle || asStr(item.subtitle, 'Workspace Member');
    const salaryVal = item.salary !== undefined && item.salary !== null ? asNum(item.salary, 0) : null;
    return {
      id,
      name,
      subtitle,
      salary: salaryVal && salaryVal > 0 ? salaryVal : null,
      href: (isHrMode ? `/hr/employees/${id}` : '/ess/people') as Href,
    };
  });

  const rawPayslips = (Array.isArray(rec.payslips) ? rec.payslips : []) as Record<
    string,
    unknown
  >[];

  const payslips: NormalizedPayslip[] = rawPayslips.map((item, idx) => {
    const id = asStr(item.id, `ps-${idx}`);
    const title = asStr(item.employeeName || item.title, 'Employee Payslip');
    const periodLabel = asStr(item.periodLabel || item.subtitle, 'Monthly Payslip');
    const netVal =
      item.netSalary !== undefined && item.netSalary !== null ? asNum(item.netSalary, 0) : null;
    const status = formatStatusLabel(asStr(item.status, 'Issued'));
    const hasRealId = Boolean(asStr(item.id));
    return {
      id,
      title,
      periodLabel,
      netSalary: netVal && netVal > 0 ? netVal : null,
      status,
      href: (hasRealId
        ? `/ess/payslip/${encodeURIComponent(id)}`
        : isHrMode
          ? '/hr/payroll'
          : '/ess/payroll') as Href,
    };
  });

  const rawRuns = (Array.isArray(rec.runs) ? rec.runs : []) as Record<string, unknown>[];

  const runs: NormalizedPayRun[] = rawRuns.map((item, idx) => {
    const id = asStr(item.id, `run-${idx}`);
    const title = asStr(item.title, 'Payroll Run');
    const count = asNum(item.employeeCount, 0);
    const period = asStr(item.periodLabel);
    const composed = [period, count > 0 ? `${count} employees` : ''].filter(Boolean).join(' · ');
    const subtitle = composed || asStr(item.subtitle, 'Regular payroll cycle');
    const totalNetVal =
      item.totalNet !== undefined && item.totalNet !== null ? asNum(item.totalNet, 0) : null;
    const status = formatStatusLabel(asStr(item.status, 'Draft'));
    return {
      id,
      title,
      subtitle,
      totalNet: totalNetVal && totalNetVal > 0 ? totalNetVal : null,
      status,
      href: '/hr/payroll' as Href,
    };
  });

  const rawActions = (Array.isArray(rec.actions) ? rec.actions : []) as Record<
    string,
    unknown
  >[];

  const serverActions: QuickActionItem[] = rawActions.map((item, idx) => {
    const label = asStr(item.label || item.title, 'Workspace Action');
    return {
      id: asStr(item.id, `srv-act-${idx}`),
      label,
      subtitle: asStr(item.subtitle, 'Jump directly to module'),
      icon: 'bolt',
      iconTone: 'pending',
      href: mapActionRoute(asStr(item.href), label, isHrMode),
      keywords: [label.toLowerCase()],
    };
  });

  const rawTasks = (Array.isArray(rec.tasks) ? rec.tasks : []) as Record<string, unknown>[];
  const tasks: NormalizedTask[] = rawTasks.map((item, idx) => {
    const id = asStr(item.id, `tsk-${idx}`);
    return {
      id,
      title: asStr(item.title, 'Workspace Task'),
      subtitle: asStr(item.subtitle, 'Task'),
      status: formatStatusLabel(asStr(item.status, 'Open')),
      href: `/apps/tasks?taskId=${encodeURIComponent(id)}` as Href,
    };
  });

  return { people, tasks, payslips, runs, serverActions };
}

export default function GlobalSearchScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const themeMode = useAppStore((s) => s.themeMode);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const canAccessHr = isHrUser(user);
  const isHrMode = activeWorkspaceMode === 'hr' && canAccessHr;
  const currency = 'INR';

  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;
  const webInputRef = useRef<{ focus?: () => void } | null>(null);

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [category, setCategory] = useState<SearchCategoryKey>('all');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [recentlyVisited, setRecentlyVisited] = useState<RecentlyVisitedItem[]>([]);
  const [commandNotice, setCommandNotice] = useState<string | null>(null);

  // Load persisted recent searches & recently visited items
  useEffect(() => {
    let active = true;
    void Promise.all([
      AsyncStorage.getItem(RECENT_SEARCHES_KEY),
      AsyncStorage.getItem(RECENTLY_VISITED_KEY),
    ])
      .then(([rawSearches, rawVisited]) => {
        if (!active) return;
        if (rawSearches) {
          const parsed = JSON.parse(rawSearches);
          if (Array.isArray(parsed)) {
            setRecentSearches(
              parsed
                .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
                .slice(0, MAX_RECENT_SEARCHES)
            );
          }
        }
        if (rawVisited) {
          const parsedVisited = JSON.parse(rawVisited);
          if (Array.isArray(parsedVisited)) {
            setRecentlyVisited(
              parsedVisited
                .filter(
                  (x): x is RecentlyVisitedItem =>
                    Boolean(x && typeof x === 'object' && typeof x.id === 'string' && typeof x.href === 'string')
                )
                .slice(0, MAX_RECENTLY_VISITED)
            );
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Auto-dismiss command toast notice smoothly via MotionPresence
  useEffect(() => {
    if (!commandNotice) return;
    const t = setTimeout(() => setCommandNotice(null), 2400);
    return () => clearTimeout(t);
  }, [commandNotice]);

  // Debounce live search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const persistRecentSearch = useCallback(async (term: string) => {
    const cleaned = term.trim();
    if (!cleaned) return;
    setRecentSearches((prev) => {
      const next = [cleaned, ...prev.filter((item) => item.toLowerCase() !== cleaned.toLowerCase())].slice(
        0,
        MAX_RECENT_SEARCHES
      );
      void AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const recordRecentlyVisited = useCallback((entry: RecentlyVisitedItem) => {
    setRecentlyVisited((prev) => {
      const next = [entry, ...prev.filter((item) => item.id !== entry.id)].slice(
        0,
        MAX_RECENTLY_VISITED
      );
      void AsyncStorage.setItem(RECENTLY_VISITED_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const removeRecentSearch = useCallback((term: string) => {
    void impactLight();
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      void AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(() => {
    void impactLight();
    setRecentSearches([]);
    void AsyncStorage.removeItem(RECENT_SEARCHES_KEY).catch(() => {});
  }, []);

  const clearRecentlyVisited = useCallback(() => {
    void impactLight();
    setRecentlyVisited([]);
    void AsyncStorage.removeItem(RECENTLY_VISITED_KEY).catch(() => {});
  }, []);

  const systemCommands = useMemo<SystemCommandItem[]>(
    () => [
      {
        id: 'cmd-theme-dark',
        testID: 'mobile-cmd-theme-dark',
        label: 'Switch to Dark Mode',
        subtitle: 'High-contrast native iOS 26 dark appearance',
        icon: 'moon',
        iconTone: 'pending',
        themeTarget: 'dark',
        keywords: ['dark', 'night', 'theme', 'appearance', 'mode', 'black'],
      },
      {
        id: 'cmd-theme-light',
        testID: 'mobile-cmd-theme-light',
        label: 'Switch to Light Mode',
        subtitle: 'Crisp daylight surfaces & tinted glass chrome',
        icon: 'sun',
        iconTone: 'warning',
        themeTarget: 'light',
        keywords: ['light', 'day', 'bright', 'theme', 'appearance', 'mode', 'white'],
      },
      {
        id: 'cmd-theme-system',
        testID: 'mobile-cmd-theme-system',
        label: 'Follow System Theme',
        subtitle: 'Match device Light & Dark settings automatically',
        icon: 'gear',
        iconTone: 'neutral',
        themeTarget: 'system',
        keywords: ['system', 'auto', 'automatic', 'default', 'theme', 'appearance', 'mode'],
      },
      {
        id: 'cmd-open-payroll-hub',
        testID: 'mobile-cmd-open-payroll',
        label: 'Open Payroll Hub',
        subtitle: isHrMode
          ? 'Pay runs, approvals, treasury & statutory filings'
          : 'Monthly payslips, salary structure & Form 16',
        icon: 'banknote',
        iconTone: 'ready',
        href: (isHrMode ? '/hr/payroll' : '/ess/payroll') as Href,
        keywords: ['payroll', 'hub', 'salary', 'payslip', 'pay', 'run', 'disburse'],
      },
      {
        id: 'cmd-open-tickets-board',
        testID: 'mobile-cmd-open-tickets',
        label: 'Open Tickets Board',
        subtitle: 'Interactive helpdesk stages, swipe triage & SLAs',
        icon: 'kanban',
        iconTone: 'warning',
        href: '/apps/tickets' as Href,
        keywords: ['ticket', 'tickets', 'board', 'kanban', 'helpdesk', 'support', 'sla'],
      },
    ],
    [isHrMode]
  );

  const hasQuery = debouncedQuery.length > 0;
  const apiCategory = category === 'people' ? 'employees' : category;

  // All-category query keeps live counts accurate while filtering
  const allSearchQuery = useQuery({
    queryKey: ['paydesk-global-search', debouncedQuery, 'all'],
    queryFn: () => paydeskApi.globalSearch(debouncedQuery, 'all'),
    enabled: hasQuery,
    staleTime: 15_000,
  });

  // Explicit category-filtered live query when a specific segment is active
  const categorySearchQuery = useQuery({
    queryKey: ['paydesk-global-search', debouncedQuery, apiCategory],
    queryFn: () => paydeskApi.globalSearch(debouncedQuery, apiCategory),
    enabled: hasQuery && category !== 'all',
    staleTime: 15_000,
  });

  const activeRawResponse =
    category === 'all' ? allSearchQuery.data : categorySearchQuery.data ?? allSearchQuery.data;

  const activeNormalized = useMemo(
    () => normalizeSearchResponse(activeRawResponse, isHrMode),
    [activeRawResponse, isHrMode]
  );

  const filteredSystemCommands = useMemo<SystemCommandItem[]>(() => {
    const qLower = debouncedQuery.toLowerCase();
    if (!qLower) return systemCommands;
    return systemCommands.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(qLower) ||
        cmd.subtitle.toLowerCase().includes(qLower) ||
        cmd.keywords.some((kw) => kw.includes(qLower))
    );
  }, [debouncedQuery, systemCommands]);

  // Merge canonical Quick Actions with server actions, strictly RBAC-filtered (GAP-M058 / P1-RBAC-000)
  const filteredActions = useMemo<QuickActionItem[]>(() => {
    const qLower = debouncedQuery.toLowerCase();
    const projectsEnabled = isCoreModuleEnabled(user, 'projects');
    const canCompanySetup = isHrUser(user) || isWorkspaceAdmin(user);
    const canCreateProject =
      projectsEnabled &&
      (hasPermission(user, 'project.projects.create') || isHrUser(user) || isManagerUser(user));
    const canAccessTimesheets = isManagerUser(user) || canAccessHrModule(user, 'timesheets');
    const canAccessPayroll = canAccessHrModule(user, 'payroll');
    const canAccessApprovals = canAccessHrModule(user, 'approvals');

    const baseList = QUICK_ACTIONS.filter((a) => {
      const hrefStr = String(a.href || '');
      if (hrefStr === '/sheets/company-setup') return canCompanySetup;
      if (hrefStr === '/sheets/create-project' || a.id === 'create-project') return canCreateProject;
      if (a.id === 'projects-portfolio' && !projectsEnabled) return false;
      if (hrefStr === '/hr/timesheets') return canAccessTimesheets;
      if (hrefStr.startsWith('/hr/payroll')) return canAccessPayroll;
      if (hrefStr.startsWith('/hr/approvals')) return canAccessApprovals;
      if (hrefStr.startsWith('/hr/')) return canAccessHr;
      return true;
    });

    const merged: QuickActionItem[] = [...baseList];
    const seenLabels = new Set(merged.map((a) => a.label.toLowerCase()));
    for (const srv of activeNormalized.serverActions) {
      const srvHref = String(srv.href || '');
      if (srvHref === '/sheets/company-setup' && !canCompanySetup) continue;
      if (srvHref === '/sheets/create-project' && !canCreateProject) continue;
      if (srvHref.startsWith('/hr/')) {
        if (srvHref === '/hr/timesheets') {
          if (!canAccessTimesheets) continue;
        } else if (srvHref.startsWith('/hr/payroll')) {
          if (!canAccessPayroll) continue;
        } else if (!canAccessHr) {
          continue;
        }
      }
      if (!seenLabels.has(srv.label.toLowerCase())) {
        seenLabels.add(srv.label.toLowerCase());
        merged.push(srv);
      }
    }

    if (!qLower) return merged;
    return merged.filter(
      (a) =>
        a.label.toLowerCase().includes(qLower) ||
        a.subtitle.toLowerCase().includes(qLower) ||
        a.keywords.some((kw) => kw.includes(qLower))
    );
  }, [activeNormalized.serverActions, canAccessHr, debouncedQuery, user]);

  const visiblePeople = category === 'all' || category === 'people' ? activeNormalized.people : [];
  const visibleTasks = category === 'all' || category === 'tasks' ? activeNormalized.tasks : [];
  const visiblePayslips = category === 'all' || category === 'payslips' ? activeNormalized.payslips : [];
  const visibleRuns = category === 'all' || category === 'payslips' ? activeNormalized.runs : [];
  const visibleSystemCommands =
    category === 'all' || category === 'actions' ? filteredSystemCommands : [];
  const visibleActions = category === 'all' || category === 'actions' ? filteredActions : [];

  const totalVisibleMatches =
    visiblePeople.length +
    visibleTasks.length +
    visiblePayslips.length +
    visibleRuns.length +
    visibleSystemCommands.length +
    visibleActions.length;

  // Wave FS-4: Typing Mode live prefix-highlighted autocomplete suggestions
  const liveTypingSuggestions = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    const qLower = q.toLowerCase();
    const candidates: Array<{ id: string; label: string; kind: string }> = [];
    for (const term of recentSearches) {
      if (term.toLowerCase().includes(qLower)) {
        candidates.push({ id: `rec-${term}`, label: term, kind: 'Recent' });
      }
    }
    for (const act of filteredActions) {
      if (act.label.toLowerCase().includes(qLower)) {
        candidates.push({ id: `qact-${act.id}`, label: act.label, kind: 'Shortcut' });
      }
    }
    for (const tk of activeNormalized.tasks) {
      if (tk.title.toLowerCase().includes(qLower)) {
        candidates.push({ id: `tsk-${tk.id}`, label: tk.title, kind: 'Task' });
      }
    }
    const seen = new Set<string>();
    return candidates
      .filter((c) => {
        const key = c.label.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 4);
  }, [query, recentSearches, filteredActions, activeNormalized.tasks]);

  const isLoadingResults =
    hasQuery &&
    (category === 'all'
      ? allSearchQuery.isLoading
      : categorySearchQuery.isLoading && allSearchQuery.isLoading);

  const isErrorResults =
    hasQuery &&
    (category === 'all'
      ? allSearchQuery.isError
      : categorySearchQuery.isError && allSearchQuery.isError);

  const handleNavigate = (href: Href, visit?: RecentlyVisitedItem) => {
    void impactLight();
    if (debouncedQuery) {
      void persistRecentSearch(debouncedQuery);
    }
    if (visit) {
      recordRecentlyVisited(visit);
    }
    router.push(href);
  };

  const handleRunSystemCommand = (cmd: SystemCommandItem) => {
    if (cmd.themeTarget) {
      void useAppStore.getState().setThemeMode(cmd.themeTarget);
      void notifySuccess();
      setCommandNotice(
        cmd.themeTarget === 'dark'
          ? 'Switched to Dark Mode'
          : cmd.themeTarget === 'light'
            ? 'Switched to Light Mode'
            : 'Following System Theme'
      );
      return;
    }
    if (cmd.href) {
      handleNavigate(cmd.href, {
        id: cmd.id,
        title: cmd.label,
        subtitle: cmd.subtitle,
        href: cmd.href,
        kind: 'action',
      });
    }
  };

  const handleSelectRecent = (term: string) => {
    void impactLight();
    setQuery(term);
    setDebouncedQuery(term);
    if (Platform.OS === 'web') {
      webInputRef.current?.focus?.();
    }
  };

  const renderSystemCommandsCard = (commands: SystemCommandItem[], baseIndex: number) => {
    if (commands.length === 0) return null;
    return (
      <StaggerReveal index={baseIndex} layout>
        <PaydeskSectionCard
          title="System & Theme Commands"
          subtitle="Instant appearance switching & command jumps"
          icon="bolt"
          statusPill={{ label: `${commands.length}`, tone: 'pending' }}
          noPadding
        >
          {commands.map((cmd, idx) => {
            const isActiveTheme = cmd.themeTarget ? themeMode === cmd.themeTarget : false;
            return (
              <StaggerReveal key={cmd.id} index={Math.min(idx, 6)}>
                <SpringPressable
                  testID={cmd.testID}
                  accessibilityRole="button"
                  accessibilityLabel={cmd.label}
                  onPress={() => handleRunSystemCommand(cmd)}
                  pressScale={0.985}
                >
                  <PaydeskDetailRow
                    icon={cmd.icon}
                    iconTone={isActiveTheme ? 'ready' : cmd.iconTone}
                    title={cmd.label}
                    subtitle={cmd.subtitle}
                    statusPill={isActiveTheme ? { label: 'Active', tone: 'ready' } : undefined}
                    showChevron={Boolean(cmd.href)}
                    showSeparator={idx < commands.length - 1}
                  />
                </SpringPressable>
              </StaggerReveal>
            );
          })}
        </PaydeskSectionCard>
      </StaggerReveal>
    );
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Command Palette', headerLargeTitleEnabled: true }} />

      {Platform.OS !== 'web' ? (
        <Stack.SearchBar
          placeholder="Search people, payslips, theme commands, actions..."
          autoCapitalize="none"
          onChangeText={(event) => setQuery(event.nativeEvent.text)}
          onCancelButtonPress={() => setQuery('')}
          onSearchButtonPress={(event) => {
            const term = event.nativeEvent.text.trim();
            if (term) void persistRecentSearch(term);
          }}
        />
      ) : null}

      <LiquidScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        keyboardDismissMode="on-drag"
      >
        <OfflineBanner />

        {/* Auto-focus Standardized AppInput v2 Command Bar on Web */}
        {Platform.OS === 'web' ? (
          <AppInput
            ref={webInputRef as never}
            testID="mobile-command-search-input"
            variant="search"
            value={query}
            onChangeText={setQuery}
            onClear={() => {
              setQuery('');
              setDebouncedQuery('');
            }}
            placeholder="Type a command, task, employee, payslip, or theme..."
            autoFocus
            returnKeyType="search"
            onSubmitEditing={() => {
              if (query.trim()) void persistRecentSearch(query.trim());
            }}
          />
        ) : null}

        {/* Wave FS-4: Typing Mode Prefix-Highlighted Autocomplete Suggestions */}
        {query.trim().length > 0 && liveTypingSuggestions.length > 0 ? (
          <View
            style={[
              styles.matchSummaryRow,
              {
                flexDirection: 'column',
                alignItems: 'stretch',
                gap: 4,
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            {liveTypingSuggestions.map((sug) => {
              const parts = splitPrefixHighlight(sug.label, query);
              return (
                <Pressable
                  key={sug.id}
                  accessibilityRole="button"
                  onPress={() => handleSelectRecent(sug.label)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minHeight: 40,
                    paddingHorizontal: 6,
                  }}
                >
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, color: theme.textSecondary }}>
                    {parts.before}
                    <Text style={{ fontFamily: FontFamily.bold, color: theme.textPrimary }}>
                      {parts.match}
                    </Text>
                    {parts.after}
                  </Text>
                  <AppText variant="micro" color={theme.textMuted}>
                    {sug.kind}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Morphing Category Segmented Control */}
        <MorphSegmentedControl<SearchCategoryKey>
          testID="mobile-cmd-category-segmented"
          options={CATEGORY_SEGMENTS}
          value={category}
          onChange={setCategory}
        />

        {/* Instant Command Feedback Banner (faster 150ms exit via MotionPresence) */}
        <MotionPresence visible={Boolean(commandNotice)}>
          <View
            style={[
              styles.commandBanner,
              { backgroundColor: theme.bgSuccessSoft, borderColor: theme.border },
            ]}
          >
            <AppSymbol name="checkmark.circle" filled size={16} color={theme.success} />
            <AppText variant="captionSemiBold" color={theme.success} style={styles.flex}>
              {commandNotice || ''}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss command confirmation"
              hitSlop={8}
              onPress={() => setCommandNotice(null)}
            >
              <AppSymbol name="xmark" size={13} color={theme.success} weight="semibold" />
            </Pressable>
          </View>
        </MotionPresence>

        {/* Live Match Count Telemetry Bar when Searching */}
        <MotionPresence visible={hasQuery && !isLoadingResults}>
          <View style={[styles.matchSummaryRow, { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle }]}>
            <View style={styles.matchLeft}>
              <AppSymbol name="magnifyingglass" size={13} color={theme.brandPrimary} weight="semibold" />
              <AppText variant="caption" color={theme.textSecondary}>
                Matches for “{debouncedQuery}”
              </AppText>
            </View>
            <View style={styles.matchCounts}>
              <RollingNumber value={totalVisibleMatches} variant="captionSemiBold" color={theme.brandPrimary} />
              <AppText variant="micro" color={theme.textMuted}>
                found
              </AppText>
            </View>
          </View>
        </MotionPresence>

        {/* Empty Query View: System Commands + Recently Visited + Recent Searches + Quick Actions */}
        <MotionPresence visible={!hasQuery}>
          <MotionLayoutView style={styles.sectionsStack}>
            {renderSystemCommandsCard(visibleSystemCommands, 0)}

            <MotionPresence visible={recentlyVisited.length > 0 && category === 'all'}>
              <StaggerReveal index={1}>
                <PaydeskSectionCard
                  title="Recently Visited"
                  subtitle="Jump back into people, payslips & modules"
                  icon="clock"
                  actionLabel="Clear"
                  actionIcon="xmark"
                  onActionPress={clearRecentlyVisited}
                  noPadding
                >
                  {recentlyVisited.map((item, idx) => {
                    const row = (
                      <PaydeskDetailRow
                        icon={
                          item.kind === 'person'
                            ? 'person'
                            : item.kind === 'run'
                              ? 'banknote'
                              : 'bolt'
                        }
                        iconNode={item.kind === 'payslip' ? <PdfFileIcon size={18} /> : undefined}
                        iconTone={item.kind === 'person' ? 'pending' : item.kind === 'payslip' ? 'ready' : 'neutral'}
                        title={item.title}
                        subtitle={item.subtitle}
                        showChevron
                        showSeparator={idx < recentlyVisited.length - 1}
                      />
                    );

                    if (item.kind === 'person' && item.entityId) {
                      return (
                        <StaggerReveal key={item.id} index={Math.min(idx, 6)}>
                          <SharedElementSource
                            tag={`employee-${item.entityId}`}
                            onPress={() => handleNavigate(item.href, item)}
                          >
                            {row}
                          </SharedElementSource>
                        </StaggerReveal>
                      );
                    }
                    if (item.kind === 'payslip' && item.entityId) {
                      return (
                        <StaggerReveal key={item.id} index={Math.min(idx, 6)}>
                          <SharedElementSource
                            tag={`payslip-${item.entityId}`}
                            onPress={() => handleNavigate(item.href, item)}
                          >
                            {row}
                          </SharedElementSource>
                        </StaggerReveal>
                      );
                    }
                    return (
                      <StaggerReveal key={item.id} index={Math.min(idx, 6)}>
                        <SpringPressable onPress={() => handleNavigate(item.href, item)} pressScale={0.985}>
                          {row}
                        </SpringPressable>
                      </StaggerReveal>
                    );
                  })}
                </PaydeskSectionCard>
              </StaggerReveal>
            </MotionPresence>

            <MotionPresence visible={recentSearches.length > 0}>
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Recent Searches"
                  icon="magnifyingglass"
                  actionLabel="Clear"
                  actionIcon="xmark"
                  onActionPress={clearRecentSearches}
                  noPadding
                >
                  {recentSearches.map((term, idx) => (
                    <PaydeskDetailRow
                      key={term}
                      icon="magnifyingglass"
                      iconTone="neutral"
                      title={term}
                      showChevron={false}
                      showSeparator={idx < recentSearches.length - 1}
                      onPress={() => handleSelectRecent(term)}
                      trailing={
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove recent search ${term}`}
                          hitSlop={8}
                          onPress={() => removeRecentSearch(term)}
                          style={({ pressed }) => [
                            styles.recentRemoveBtn,
                            pressed ? { backgroundColor: highlightColor } : undefined,
                          ]}
                        >
                          <AppSymbol name="xmark" size={13} color={theme.textMuted} weight="semibold" />
                        </Pressable>
                      }
                    />
                  ))}
                </PaydeskSectionCard>
              </StaggerReveal>
            </MotionPresence>

            {visibleActions.length > 0 ? (
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="Quick Actions"
                  subtitle="Jump straight into payroll, approvals, or employee self-service"
                  icon="bolt"
                  statusPill={{ label: `${visibleActions.length}`, tone: 'neutral' }}
                  noPadding
                >
                  {visibleActions.map((act, idx) => (
                    <StaggerReveal key={act.id} index={Math.min(idx, 6)}>
                      <PaydeskDetailRow
                        icon={act.icon}
                        iconTone={act.iconTone}
                        title={act.label}
                        subtitle={act.subtitle}
                        showSeparator={idx < visibleActions.length - 1}
                        onPress={() =>
                          handleNavigate(act.href, {
                            id: `act-${act.id}`,
                            title: act.label,
                            subtitle: act.subtitle,
                            href: act.href,
                            kind: 'action',
                          })
                        }
                      />
                    </StaggerReveal>
                  ))}
                </PaydeskSectionCard>
              </StaggerReveal>
            ) : null}

            {category === 'people' || category === 'payslips' ? (
              <StaggerReveal index={1}>
                <EmptyState
                  compact
                  illustration={category === 'people' ? 'teams' : 'receipts'}
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  title={category === 'people' ? 'Search People Directory' : 'Search Payslips & Pay Runs'}
                  message={
                    category === 'people'
                      ? 'Start typing a teammate’s name, code, or department to jump straight into their 360° profile.'
                      : 'Search by month, employee name, or cycle to inspect itemized payslips and pay runs.'
                  }
                />
              </StaggerReveal>
            ) : null}
          </MotionLayoutView>
        </MotionPresence>

        {/* Live Search Results with SkeletonCrossfade */}
        <MotionPresence visible={hasQuery}>
          <SkeletonCrossfade
            isLoading={isLoadingResults}
            skeleton={<EmployeeRowSkeleton count={5} />}
          >
            {isErrorResults && visibleActions.length === 0 && visibleSystemCommands.length === 0 ? (
              <ErrorState
                message="Unable to search workspace records right now."
                onRetry={() => {
                  void allSearchQuery.refetch();
                  if (category !== 'all') void categorySearchQuery.refetch();
                }}
              />
            ) : totalVisibleMatches === 0 ? (
              <EmptyState
                illustration="queries"
                appearance="filled"
                accent="primary"
                backdrop="floor"
                title="No Matching Results"
                message={`No people, payslips, commands, or actions matched "${debouncedQuery}".`}
                actionLabel="Clear Search"
                onAction={() => {
                  void impactLight();
                  setQuery('');
                  setDebouncedQuery('');
                  setCategory('all');
                }}
              />
            ) : (
              <MotionLayoutView style={styles.sectionsStack}>
                {/* Matching System & Theme Commands */}
                {renderSystemCommandsCard(visibleSystemCommands, 0)}

                {/* Matching Workspace Tasks Section (Wave FS-4) */}
                {visibleTasks.length > 0 ? (
                  <StaggerReveal index={1} layout>
                    <PaydeskSectionCard
                      title="Tasks"
                      icon="checkmark.square"
                      statusPill={{ label: `${visibleTasks.length}`, tone: 'ready' }}
                      noPadding
                    >
                      {visibleTasks.map((tk, idx) => (
                        <StaggerReveal key={tk.id} index={Math.min(idx, 7)}>
                          <SpringPressable
                            onPress={() =>
                              handleNavigate(tk.href, {
                                id: `tsk-${tk.id}`,
                                title: tk.title,
                                subtitle: tk.subtitle,
                                href: tk.href,
                                kind: 'action',
                              })
                            }
                            pressScale={0.985}
                          >
                            <PaydeskDetailRow
                              icon="checkmark.square"
                              iconTone={statusToPaydeskTone(tk.status)}
                              title={tk.title}
                              subtitle={tk.subtitle}
                              statusPill={{
                                label: tk.status,
                                tone: statusToPaydeskTone(tk.status),
                              }}
                              showChevron
                              showSeparator={idx < visibleTasks.length - 1}
                            />
                          </SpringPressable>
                        </StaggerReveal>
                      ))}
                    </PaydeskSectionCard>
                  </StaggerReveal>
                ) : null}

                {/* People Section with Shared Element Source */}
                {visiblePeople.length > 0 ? (
                  <StaggerReveal index={1} layout>
                    <PaydeskSectionCard
                      title="People"
                      icon="person.2"
                      statusPill={{ label: `${visiblePeople.length}`, tone: 'pending' }}
                      noPadding
                    >
                      {visiblePeople.map((person, idx) => (
                        <StaggerReveal key={person.id} index={Math.min(idx, 7)}>
                          <SharedElementSource
                            tag={`employee-${person.id}`}
                            onPress={() =>
                              handleNavigate(person.href, {
                                id: `emp-${person.id}`,
                                title: person.name,
                                subtitle: person.subtitle,
                                href: person.href,
                                kind: 'person',
                                entityId: person.id,
                              })
                            }
                          >
                            <PaydeskDetailRow
                              leading={<UserAvatar name={person.name} size={34} />}
                              title={person.name}
                              subtitle={person.subtitle}
                              trailing={
                                person.salary ? (
                                  <PaydeskStatusPill
                                    label={formatCompactCurrency(person.salary, currency)}
                                    tone="ready"
                                    showDot={false}
                                  />
                                ) : undefined
                              }
                              showChevron
                              showSeparator={idx < visiblePeople.length - 1}
                            />
                          </SharedElementSource>
                        </StaggerReveal>
                      ))}
                    </PaydeskSectionCard>
                  </StaggerReveal>
                ) : null}

                {/* Payslips Section with Shared Element Source */}
                {visiblePayslips.length > 0 ? (
                  <StaggerReveal index={2} layout>
                    <PaydeskSectionCard
                      title="Payslips"
                      iconNode={<PdfFileIcon size={18} />}
                      statusPill={{ label: `${visiblePayslips.length}`, tone: 'ready' }}
                      noPadding
                    >
                      {visiblePayslips.map((slip, idx) => (
                        <StaggerReveal key={slip.id} index={Math.min(idx, 7)}>
                          <SharedElementSource
                            tag={`payslip-${slip.id}`}
                            onPress={() =>
                              handleNavigate(slip.href, {
                                id: `slip-${slip.id}`,
                                title: slip.title,
                                subtitle: slip.periodLabel,
                                href: slip.href,
                                kind: 'payslip',
                                entityId: slip.id,
                              })
                            }
                          >
                            <PaydeskDetailRow
                              iconNode={<PdfFileIcon size={20} />}
                              iconTone={statusToPaydeskTone(slip.status)}
                              title={slip.title}
                              subtitle={slip.periodLabel}
                              value={
                                slip.netSalary ? formatCurrency(slip.netSalary, currency) : undefined
                              }
                              statusPill={{
                                label: slip.status,
                                tone: statusToPaydeskTone(slip.status),
                              }}
                              showChevron
                              showSeparator={idx < visiblePayslips.length - 1}
                            />
                          </SharedElementSource>
                        </StaggerReveal>
                      ))}
                    </PaydeskSectionCard>
                  </StaggerReveal>
                ) : null}

                {/* Pay Runs Section */}
                {visibleRuns.length > 0 ? (
                  <StaggerReveal index={3} layout>
                    <PaydeskSectionCard
                      title="Pay Runs"
                      icon="banknote"
                      statusPill={{ label: `${visibleRuns.length}`, tone: 'pending' }}
                      noPadding
                    >
                      {visibleRuns.map((run, idx) => (
                        <StaggerReveal key={run.id} index={Math.min(idx, 7)}>
                          <PaydeskDetailRow
                            icon="banknote"
                            iconTone={statusToPaydeskTone(run.status)}
                            title={run.title}
                            subtitle={run.subtitle}
                            value={
                              run.totalNet ? formatCompactCurrency(run.totalNet, currency) : undefined
                            }
                            statusPill={{
                              label: run.status,
                              tone: statusToPaydeskTone(run.status),
                            }}
                            showSeparator={idx < visibleRuns.length - 1}
                            onPress={() =>
                              handleNavigate(run.href, {
                                id: `run-${run.id}`,
                                title: run.title,
                                subtitle: run.subtitle,
                                href: run.href,
                                kind: 'run',
                              })
                            }
                          />
                        </StaggerReveal>
                      ))}
                    </PaydeskSectionCard>
                  </StaggerReveal>
                ) : null}

                {/* Quick Actions Section */}
                {visibleActions.length > 0 ? (
                  <StaggerReveal index={4} layout>
                    <PaydeskSectionCard
                      title="Quick Actions"
                      icon="bolt"
                      statusPill={{ label: `${visibleActions.length}`, tone: 'neutral' }}
                      noPadding
                    >
                      {visibleActions.map((act, idx) => (
                        <StaggerReveal key={act.id} index={Math.min(idx, 7)}>
                          <PaydeskDetailRow
                            icon={act.icon}
                            iconTone={act.iconTone}
                            title={act.label}
                            subtitle={act.subtitle}
                            showSeparator={idx < visibleActions.length - 1}
                            onPress={() =>
                              handleNavigate(act.href, {
                                id: `act-${act.id}`,
                                title: act.label,
                                subtitle: act.subtitle,
                                href: act.href,
                                kind: 'action',
                              })
                            }
                          />
                        </StaggerReveal>
                      ))}
                    </PaydeskSectionCard>
                  </StaggerReveal>
                ) : null}
              </MotionLayoutView>
            )}
          </SkeletonCrossfade>
        </MotionPresence>
      </LiquidScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  scroll: {
    padding: Spacing.lg,
    paddingBottom: 40,
    gap: Spacing.md,
  },
  webSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: Radius.full,
  },
  webSearchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    fontFamily: FontFamily.regular,
  },
  clearIconBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commandBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  matchSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  matchLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  matchCounts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sectionsStack: {
    gap: Spacing.lg,
  },
  recentRemoveBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
