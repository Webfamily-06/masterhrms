'use client';

import { PageTabsMenu } from "@/components/navigation/page-tabs-menu";
import React, { useEffect, useState, useRef, Fragment } from 'react';
import { Link, useNavigate, useRouterState } from '@/src/lib/router-compat';
import { useQueryClient } from '@tanstack/react-query';
import { useSession, useCurrentProfile } from '@/src/lib/session';
import { api, clearToken, setToken, getAuthToken } from '@/src/lib/api';
import { extractRolesFromToken } from '@/src/lib/auth-navigation';
import { Badge } from '@/src/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/src/components/ui/avatar';
import { ThemeToggle } from '@/src/components/theme-toggle';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/src/components/ui/dropdown-menu';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/src/components/ui/command';
import { Loader2 } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { WorkspaceUnavailableView } from '@/src/components/workspace-unavailable-view';
import { NotFoundView } from '@/src/components/error-pages/not-found-view';
import { ForbiddenView } from '@/src/components/error-pages/forbidden-view';
import { isTenantWorkspaceHost } from '@/src/lib/platform-domain';
import { useAppConfig, applyPlatformAppearanceToDom, readStoredPlatformAppearance } from '@/src/lib/useAppConfig';
import { useThemeMode } from '@/src/lib/theme';

type SuperNavChild = {
  to: string;
  label: string;
  iconClass?: string;
  exact?: boolean;
};

type SuperNavItem = {
  to: string;
  label: string;
  iconClass: string;
  group: string;
  exact?: boolean;
  children?: SuperNavChild[];
};

const ALL_SUPER_SEARCH_ITEMS: SuperNavItem[] = [
  // ── Overview
  { to: '/super', label: 'Dashboard', iconClass: 'ph-gauge', group: 'Overview', exact: true },
  { to: '/super/analytics', label: 'Platform Analytics', iconClass: 'ph-chart-line-up', group: 'Overview' },

  // ── Tenants & Billing
  { to: '/super/tenants', label: 'Tenant Workspaces', iconClass: 'ph-buildings', group: 'Tenants & Billing' },
  { to: '/super/modules', label: 'Core Modules', iconClass: 'ph-squares-four', group: 'Tenants & Billing' },
  { to: '/super/tenant-usage-metrics', label: 'Tenant Usage Metrics', iconClass: 'ph-chart-bar', group: 'Tenants & Billing' },
  {
    to: '/super/plans',
    label: 'Billing & Plans',
    iconClass: 'ph-credit-card',
    group: 'Tenants & Billing',
    children: [
      { to: '/super/plans', label: 'Subscription Plans', exact: true },
      { to: '/super/transactions', label: 'Purchase Transactions' },
      { to: '/super/coupons', label: 'Discount Coupons' },
      { to: '/super/referrals', label: 'Referral Program' },
    ],
  },
  {
    to: '/super/users',
    label: 'Access & Compliance',
    iconClass: 'ph-shield-check',
    group: 'Tenants & Billing',
    children: [
      { to: '/super/users', label: 'Platform Users' },
      { to: '/super/roles', label: 'Roles & RBAC Matrix' },
      { to: '/super/compliance', label: 'Statutory Compliance' },
    ],
  },

  // ── CMS & Website
  { to: '/super/cms', label: 'Pages Manager', iconClass: 'ph-article', group: 'CMS & Website' },
  {
    to: '/super/blogs',
    label: 'Blog Studio',
    iconClass: 'ph-book-open',
    group: 'CMS & Website',
    children: [
      { to: '/super/blogs', label: 'All Blog Articles', exact: true },
      { to: '/super/blogs/new', label: 'Create New Blog' },
      { to: '/super/blogs/categories', label: 'Categories' },
      { to: '/super/blogs/tags', label: 'Tags' },
    ],
  },
  { to: '/super/enquiries', label: 'Contact & Demo Enquiries', iconClass: 'ph-envelope-open', group: 'CMS & Website' },
  { to: '/super/case-studies', label: 'Case Studies', iconClass: 'ph-briefcase', group: 'CMS & Website' },
  { to: '/super/files', label: 'Media & File Manager', iconClass: 'ph-folder-open', group: 'CMS & Website', exact: true },

  // ── Extensions & Domains
  { to: '/super/marketplace', label: 'Addons Marketplace', iconClass: 'ph-storefront', group: 'Extensions & Domains' },
  { to: '/super/integrations', label: 'App Integrations', iconClass: 'ph-plugs-connected', group: 'Extensions & Domains' },
  {
    to: '/super/domains',
    label: 'Custom Domains',
    iconClass: 'ph-globe-hemisphere-west',
    group: 'Extensions & Domains',
    children: [
      { to: '/super/domains', label: 'Domain Manager', exact: true },
      { to: '/super/domains/documentation', label: 'Domain Documentation' },
    ],
  },

  // ── Support & Communications
  {
    to: '/super/support',
    label: 'Support Desk',
    iconClass: 'ph-lifebuoy',
    group: 'Support & Communications',
    children: [
      { to: '/super/support', label: 'Support Tickets', exact: true },
      { to: '/super/agents', label: 'Support Agents' },
      { to: '/super/sla-policies', label: 'SLA Policies' },
      { to: '/super/escalation-rules', label: 'Escalation Rules' },
    ],
  },
  { to: '/super/email-templates', label: 'Email Templates', iconClass: 'ph-envelope', group: 'Support & Communications' },
  { to: '/super/whatsapp-templates', label: 'WhatsApp Templates', iconClass: 'ph-whatsapp-logo', group: 'Support & Communications' },
  { to: '/super/notifications', label: 'Broadcast Alerts', iconClass: 'ph-bell', group: 'Support & Communications' },
  { to: '/super/bug-reports', label: 'Bug Reports', iconClass: 'ph-bug', group: 'Support & Communications' },

  // ── System Controls
  { to: '/super/settings', label: 'Platform Settings', iconClass: 'ph-gear', group: 'System Controls' },
  { to: '/super/app-versions', label: 'App Versions & Store', iconClass: 'ph-device-mobile', group: 'System Controls' },
  { to: '/super/files/storage', label: 'Storage & R2 Buckets', iconClass: 'ph-hard-drive', group: 'System Controls' },
  {
    to: '/super/audit-logs',
    label: 'System Operations',
    iconClass: 'ph-terminal-window',
    group: 'System Controls',
    children: [
      { to: '/super/audit-logs', label: 'Audit Logs' },
      { to: '/super/languages', label: 'Localization (i18n)' },
      { to: '/super/backup', label: 'Database Backups' },
      { to: '/super/developer', label: 'Developer Portal' },
    ],
  },

  // ── UI & Design System (Super Admin Only)
  {
    to: '/ui-alerts',
    label: 'Base UI',
    iconClass: 'ph-squares-four',
    group: 'UI & Design System',
    children: [
      { to: '/ui-alerts', label: 'Alerts' },
      { to: '/ui-accordion', label: 'Accordion' },
      { to: '/ui-avatar', label: 'Avatar' },
      { to: '/ui-badges', label: 'Badges' },
      { to: '/ui-buttons', label: 'Buttons' },
      { to: '/ui-buttons-group', label: 'Button Group' },
      { to: '/ui-breadcrumb', label: 'Breadcrumb' },
      { to: '/ui-cards', label: 'Cards' },
      { to: '/ui-colors', label: 'Colors' },
      { to: '/ui-collapse', label: 'Collapse' },
      { to: '/ui-dropdowns', label: 'Dropdowns' },
      { to: '/ui-grid', label: 'Grid' },
      { to: '/ui-images', label: 'Images' },
      { to: '/ui-modals', label: 'Modals' },
      { to: '/ui-offcanvas', label: 'Offcanvas' },
      { to: '/ui-pagination', label: 'Pagination' },
      { to: '/ui-popovers', label: 'Popovers' },
      { to: '/ui-progress', label: 'Progress' },
      { to: '/ui-nav-tabs', label: 'Tabs' },
      { to: '/ui-typography', label: 'Typography' },
    ],
  },
  {
    to: '/ui-dragula',
    label: 'Advanced UI',
    iconClass: 'ph-shooting-star',
    group: 'UI & Design System',
    children: [
      { to: '/ui-dragula', label: 'Dragula' },
      { to: '/ui-clipboard', label: 'Clipboard' },
      { to: '/ui-rangeslider', label: 'Range Slider' },
      { to: '/ui-lightbox', label: 'Lightbox' },
    ],
  },
  {
    to: '/form-elements',
    label: 'Forms',
    iconClass: 'ph-note-pencil',
    group: 'UI & Design System',
    children: [
      { to: '/form-elements', label: 'Form Elements' },
      { to: '/form-select2', label: 'Select2' },
      { to: '/form-editors', label: 'Form Editor' },
      { to: '/form-pickers', label: 'Form Picker' },
    ],
  },
  {
    to: '/tables-basic',
    label: 'Tables',
    iconClass: 'ph-table',
    group: 'UI & Design System',
    children: [
      { to: '/tables-basic', label: 'Basic Tables' },
      { to: '/data-tables', label: 'Data Table' },
    ],
  },
  {
    to: '/chart-apex',
    label: 'Charts',
    iconClass: 'ph-chart-pie-slice',
    group: 'UI & Design System',
    children: [
      { to: '/chart-apex', label: 'Apex Charts' },
      { to: '/chart-js', label: 'Chart Js' },
      { to: '/chart-morris', label: 'Morris Charts' },
      { to: '/chart-flot', label: 'Flot Charts' },
      { to: '/chart-c3', label: 'C3 Charts' },
    ],
  },
  {
    to: '/system-states',
    label: 'System States',
    iconClass: 'ph-stack',
    group: 'UI & Design System',
  },
];

const SUPER_SIDEBAR_GROUP_ORDER = [
  'Overview',
  'Tenants & Billing',
  'CMS & Website',
  'Extensions & Domains',
  'Support & Communications',
  'System Controls',
  'UI & Design System',
];

function isSuperChildPathMatch(
  currentPath: string,
  child: SuperNavChild,
  siblings: SuperNavChild[]
): boolean {
  const cleanPath = currentPath.split('?')[0];
  if (cleanPath === child.to) return true;
  if (child.exact) return false;
  const hasExactSiblingMatch = siblings.some((s) => cleanPath === s.to);
  if (hasExactSiblingMatch) return false;
  return cleanPath.startsWith(`${child.to}/`);
}

function isSuperParentChildActive(currentPath: string, item: SuperNavItem): boolean {
  if (!item.children || item.children.length === 0) return false;
  return item.children.some((c) => isSuperChildPathMatch(currentPath, c, item.children!));
}

function SuperSidebar({
  profile,
  collapsed,
  onToggleCollapse,
  fullView,
  onToggleFullView,
  mobileOpen,
  onCloseMobile,
  onSignOut,
}: {
  profile: any;
  collapsed: boolean;
  onToggleCollapse: () => void;
  fullView: boolean;
  onToggleFullView: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSignOut: () => void;
}) {
  const path = useRouterState({ select: (r: any) => r.location.pathname });

  useEffect(() => {
    if (typeof window === 'undefined' || !path || path.startsWith('/offline')) return;
    try {
      window.sessionStorage.setItem('mhrms_last_online_route', `${path}${window.location.search || ''}`);
    } catch {
      // ignore
    }
  }, [path]);
  const [isHovered, setIsHovered] = useState(false);
  const [ignoreHover, setIgnoreHover] = useState(false);
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});
  const { appConfig } = useAppConfig();
  const { isDark } = useThemeMode();
  const [sidebarStyle, setSidebarStyle] = useState<string>('plain');

  useEffect(() => {
    const syncStyle = () => {
      if (typeof document !== 'undefined') {
        setSidebarStyle(document.documentElement.getAttribute('data-sidebar-style') || 'plain');
      }
    };
    syncStyle();
    window.addEventListener('platform-appearance-change', syncStyle);
    const obs = new MutationObserver(syncStyle);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-sidebar-style'] });
    return () => {
      window.removeEventListener('platform-appearance-change', syncStyle);
      obs.disconnect();
    };
  }, []);

  // Auto-expand only the submenu owning the active route (matches DreamsSidebar behavior)
  useEffect(() => {
    const activeParent = ALL_SUPER_SEARCH_ITEMS.find((item) =>
      isSuperParentChildActive(path, item)
    );
    if (activeParent) {
      setOpenMenus((prev) =>
        prev[activeParent.label] ? prev : { ...prev, [activeParent.label]: true }
      );
    }
  }, [path]);

  const toggleSubmenu = (label: string) => {
    setOpenMenus((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const useDarkSurfaceLogo = isDark || sidebarStyle === 'colored' || sidebarStyle === 'gradient';
  const activeLogo = useDarkSurfaceLogo
    ? (appConfig?.logoDarkUrl || '/white-logo.webp')
    : (appConfig?.logoLightUrl || '/logo.webp');

  const isMini = collapsed && !isHovered;

  const handleToggleCollapse = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIgnoreHover(true);
    setIsHovered(false);
    if (typeof document !== 'undefined') {
      document.body.classList.remove('expand-menu');
    }
    onToggleCollapse();
  };

  const groups = SUPER_SIDEBAR_GROUP_ORDER.map((title) => ({
    title,
    items: ALL_SUPER_SEARCH_ITEMS.filter((i) => i.group === title),
  }));

  return (
    <aside
      className={cn(
        'sidebar border-r border-border/70 bg-card/95 backdrop-blur-md shadow-2xs',
        mobileOpen && 'opened'
      )}
      id="sidebar"
      data-lenis-prevent="true"
      data-lenis-prevent-wheel="true"
      data-lenis-prevent-touch="true"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100dvh',
        maxHeight: '100dvh',
        overflow: 'hidden',
      }}
      onMouseEnter={() => {
        if (collapsed && !ignoreHover) {
          setIsHovered(true);
          document.body.classList.add('expand-menu');
        }
      }}
      onMouseLeave={() => {
        setIgnoreHover(false);
        if (collapsed) {
          setIsHovered(false);
          document.body.classList.remove('expand-menu');
        }
      }}
    >
      {/* Sidebar Logo Header (matches DreamsSidebar height & spacing) */}
      <div className={cn('sidebar-logo flex items-center h-16 border-b border-border/70 gap-2 bg-card/40', isMini ? 'justify-center px-2' : 'px-3')}>
        {isMini ? (
          <Link
            to="/super"
            className="flex items-center justify-center size-10 rounded-xl hover:bg-muted/70 transition-colors"
            title={appConfig?.appName || 'Super Admin Root Console'}
          >
            <img
              src={appConfig?.faviconUrl || '/favicon.webp'}
              alt={appConfig?.appName || 'Root Console'}
              className="size-8 object-contain"
              onError={(e) => { (e.target as HTMLImageElement).src = '/favicon.webp'; }}
            />
          </Link>
        ) : (
          <>
            <Link
              to="/super"
              className="brand-logo logo flex items-center gap-2 flex-1 min-w-0 overflow-hidden py-1"
              onClick={onCloseMobile}
            >
              <img
                src={activeLogo}
                alt={appConfig?.appName || 'Master Platform'}
                className="h-10 max-h-10 w-auto max-w-[180px] object-contain object-left"
                onError={(e) => { (e.target as HTMLImageElement).src = isDark ? '/white-logo.webp' : '/logo.webp'; }}
              />
            </Link>

            <button
              type="button"
              id="toggle_btn"
              onClick={handleToggleCollapse}
              className={cn(
                'hidden lg:flex items-center justify-center size-7.5 rounded-xl border transition-all cursor-pointer shadow-2xs',
                collapsed
                  ? 'bg-card border-border/70 text-muted-foreground hover:text-primary'
                  : 'bg-primary/10 border-primary/20 text-primary hover:bg-primary/20'
              )}
              title={collapsed ? 'Expand Sidebar (250px)' : 'Collapse Sidebar (72px)'}
              aria-label="Toggle Sidebar"
            >
              <i className={cn('text-base ph-duotone', collapsed ? 'ph-arrow-line-right' : 'ph-arrow-line-left')}></i>
            </button>

            <button
              type="button"
              className="sidebar-close lg:hidden h-11 w-11 min-h-11 min-w-11 rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 cursor-pointer border border-border/70 transition-colors"
              onClick={onCloseMobile}
              aria-label="Close Mobile Menu"
            >
              <i className="ph-bold ph-x text-base"></i>
            </button>
          </>
        )}
      </div>

      {/* Sidenav Scrollable Menu */}
      <div
        className="sidebar-inner custom-scrollbar"
        data-lenis-prevent="true"
        data-lenis-prevent-wheel="true"
        data-lenis-prevent-touch="true"
        onWheel={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          overflowY: 'auto',
          overflowX: 'hidden',
          height: 'calc(100dvh - 64px)',
          maxHeight: 'calc(100dvh - 64px)',
          minHeight: 0,
          flex: '1 1 0%',
          overscrollBehaviorY: 'contain',
          touchAction: 'pan-y',
        }}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          const anchor = target.closest('a');
          if (anchor && anchor.getAttribute('href') !== '#') {
            onCloseMobile();
          }
        }}
      >
        <div id="sidebar-menu" className="sidebar-menu">
          <PageTabsMenu onNavigate={onCloseMobile} />
          <ul>
            {groups.map((group) => (
              <Fragment key={group.title}>
                <li className="menu-title">
                  <span>{group.title.toUpperCase()}</span>
                </li>
                {group.items.map((item) => {
                  const hasChildren = Boolean(item.children && item.children.length > 0);
                  const isAnyChildActive = hasChildren
                    ? isSuperParentChildActive(path, item)
                    : false;
                  const cleanPath = path.split('?')[0];
                  const isActive = hasChildren
                    ? isAnyChildActive
                    : item.exact
                      ? cleanPath === item.to
                      : cleanPath === item.to || cleanPath.startsWith(`${item.to}/`);

                  if (hasChildren) {
                    const isOpen = Boolean(openMenus[item.label]);
                    return (
                      <li key={item.label} className="submenu">
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu(item.label);
                          }}
                          className={cn(
                            'cursor-pointer',
                            isOpen && 'subdrop',
                            isAnyChildActive && 'active'
                          )}
                          title={item.label}
                        >
                          <i className={cn('ph-duotone', item.iconClass)}></i>
                          <span>{item.label}</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul style={{ display: !isMini && isOpen ? 'block' : 'none' }}>
                          {item.children!.map((child) => {
                            const isChildActive = isSuperChildPathMatch(
                              path,
                              child,
                              item.children!
                            );
                            return (
                              <li key={child.to}>
                                <Link
                                  to={child.to}
                                  onClick={onCloseMobile}
                                  className={cn(isChildActive && 'active')}
                                >
                                  <span className="truncate flex-1">{child.label}</span>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      </li>
                    );
                  }

                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        onClick={onCloseMobile}
                        className={cn(isActive && 'active')}
                        title={item.label}
                      >
                        <i className={cn('ph-duotone', item.iconClass)}></i>
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </Fragment>
            ))}

            <li className="menu-title">
              <span>WORKSPACES & ACCESS</span>
            </li>
            <li>
              <Link
                to="/hr/dashboard"
                onClick={onCloseMobile}
                className="text-primary hover:text-primary font-semibold"
                title="Switch to Tenant App"
              >
                <i className="ph-duotone ph-buildings"></i>
                <span>Switch to Tenant App</span>
              </Link>
            </li>
            <li>
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  onSignOut();
                }}
                className="text-rose-600 hover:text-rose-700 font-semibold cursor-pointer"
                title="Sign Out of Admin Console"
              >
                <i className="ph-duotone ph-sign-out"></i>
                <span>Sign Out of Console</span>
              </a>
            </li>
          </ul>
        </div>
      </div>
    </aside>
  );
}

export function SuperShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useSession();
  const { data: profile, isLoading, error: profileError, refetch: reloadProfile } = useCurrentProfile(user);
  const navigate = useNavigate();
  const path = useRouterState({ select: (r: any) => r.location.pathname });

  useEffect(() => {
    if (typeof window === 'undefined' || !path || path.startsWith('/offline')) return;
    try {
      window.sessionStorage.setItem('mhrms_last_online_route', `${path}${window.location.search || ''}`);
    } catch {
      // ignore
    }
  }, [path]);

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('master_super_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const [fullView, setFullView] = useState<boolean>(() => {
    try {
      return localStorage.getItem('master_super_full_view') === 'true';
    } catch {
      return false;
    }
  });

  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => {
    return typeof document !== 'undefined' && !!document.fullscreenElement;
  });

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { appConfig } = useAppConfig();
  const { isDark } = useThemeMode();

  // Hydrate client mount + restore Super Admin Platform Appearance (color, navbar, sidebar style/variant, layout mode)
  useEffect(() => {
    setMounted(true);
    const stored = readStoredPlatformAppearance();
    if (Object.keys(stored).length > 0) {
      applyPlatformAppearanceToDom(stored, { persist: false });
      if (stored.layoutMode === 'hidden') {
        setFullView(true);
        setCollapsed(false);
      } else if (stored.layoutMode === 'mini' || stored.layoutMode === 'hoverview') {
        setFullView(false);
        setCollapsed(true);
      } else if (stored.layoutMode === 'full-width' || stored.layoutMode === 'rtl') {
        setFullView(false);
        setCollapsed(false);
      }
    }
    const handleAppearance = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail) return;
      if (detail.layoutMode === 'hidden') {
        setFullView(true);
        setCollapsed(false);
      } else if (detail.layoutMode === 'mini' || detail.layoutMode === 'hoverview') {
        setFullView(false);
        setCollapsed(true);
      } else if (detail.layoutMode === 'full-width' || detail.layoutMode === 'rtl') {
        setFullView(false);
        setCollapsed(false);
      }
    };
    window.addEventListener('platform-appearance-change', handleAppearance);
    return () => window.removeEventListener('platform-appearance-change', handleAppearance);
  }, []);

  const activeLogo = isDark
    ? (appConfig?.logoDarkUrl || '/white-logo.webp')
    : (appConfig?.logoLightUrl || '/logo.webp');

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleBrowserFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  useEffect(() => {
    if (fullView) {
      document.body.classList.add('full-view', 'full-width');
      document.body.classList.remove('mini-sidebar', 'expand-menu');
    } else {
      document.body.classList.remove('full-view', 'full-width');
      if (collapsed) {
        document.body.classList.add('mini-sidebar');
      } else {
        document.body.classList.remove('mini-sidebar', 'expand-menu');
      }
    }
    try {
      localStorage.setItem('master_super_full_view', String(fullView));
      localStorage.setItem('master_super_sidebar_collapsed', String(collapsed));
    } catch {}
  }, [fullView, collapsed]);

  useEffect(() => {
    if (mobileOpen) {
      document.body.classList.add('slide-nav');
      document.documentElement.classList.add('menu-opened');
      document.body.style.overflow = 'hidden';
    } else {
      document.body.classList.remove('slide-nav');
      document.documentElement.classList.remove('menu-opened');
      document.body.style.overflow = '';
    }
  }, [mobileOpen]);

  // Close mobile sidebar on route transition
  useEffect(() => {
    setMobileOpen(false);
  }, [path]);

  // Global keyboard shortcut: ⌘K for search, ⌘B for sidebar toggle, Escape for mobile drawer dismissal
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
      if ((e.key === 'b' || e.key === 'B') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setFullView((v) => !v);
      }
      if (e.key === 'Escape' && mobileOpen) {
        e.preventDefault();
        setMobileOpen(false);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, [mobileOpen]);

  // Auto-dismiss mobile drawer on viewport resize to desktop (>= 1024px)
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const qc = useQueryClient();
  const isTenantHost = typeof window !== 'undefined' && isTenantWorkspaceHost();
  const currentToken = typeof window !== 'undefined' ? getAuthToken() : '';
  const hasToken = Boolean(currentToken);
  const isSuperAdmin = profile?.roles?.includes('super_admin');
  const isImpersonatingSession = Boolean(
    profile?.isImpersonating ||
      extractRolesFromToken(currentToken).isImpersonating ||
      (typeof window !== 'undefined' && localStorage.getItem('hrms_impersonation_active') === 'true')
  );
  const [restoringSuper, setRestoringSuper] = useState(false);
  const restoreAttemptedRef = useRef(false);

  // If a Super Admin navigates back to /super/* (e.g. browser Back button or direct URL)
  // while impersonating a tenant, automatically restore the Super Admin session instead of showing 403/login.
  useEffect(() => {
    if (isTenantHost || !hasToken || isSuperAdmin || !isImpersonatingSession) return;
    if (restoreAttemptedRef.current) return;
    restoreAttemptedRef.current = true;
    setRestoringSuper(true);

    (async () => {
      const clearImpersonationKeys = () => {
        localStorage.removeItem('hrms_impersonation_active');
        localStorage.removeItem('hrms_impersonated_tenant_name');
        localStorage.removeItem('hrms_impersonated_tenant_slug');
        localStorage.removeItem('hrms_super_admin_backup_token');
        localStorage.removeItem('hrms_super_admin_return_origin');
        localStorage.removeItem('hrms_super_admin_return_path');
      };

      try {
        const res = await api.post('/super/leave-impersonation');
        const restored =
          res?.token || res?.data?.token || localStorage.getItem('hrms_super_admin_backup_token');
        if (restored) {
          setToken(restored);
          clearImpersonationKeys();
          qc.clear();
          await reloadProfile();
          setRestoringSuper(false);
          return;
        }
      } catch {
        const backup = localStorage.getItem('hrms_super_admin_backup_token');
        if (backup) {
          setToken(backup);
          clearImpersonationKeys();
          qc.clear();
          await reloadProfile();
          setRestoringSuper(false);
          return;
        }
      }
      setRestoringSuper(false);
    })();
  }, [isTenantHost, hasToken, isSuperAdmin, isImpersonatingSession, qc, reloadProfile]);

  useEffect(() => {
    if (!isTenantHost && !hasToken) {
      navigate({ to: '/super06' });
    }
  }, [isTenantHost, hasToken, navigate]);

  if (isTenantHost) {
    return <NotFoundView />;
  }

  if (!mounted || !hasToken || restoringSuper || (!isSuperAdmin && isImpersonatingSession && !restoreAttemptedRef.current)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background">
        <Loader2 className="size-8 animate-spin text-primary" />
        {mounted && restoringSuper && (
          <p className="text-xs font-semibold text-muted-foreground">
            Restoring Super Admin session...
          </p>
        )}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    );
  }

  if (profile && !isSuperAdmin) {
    return (
      <ForbiddenView
        requiredRole="super_admin"
        customTitle="403 — Super Admin Authorization Required"
        customMessage="This administrative console is strictly restricted to Master HRMS platform super-administrators. Your workspace account does not possess the required platform role."
      />
    );
  }

  async function handleSignOut() {
    try { await api.post('/auth/logout'); } catch {}
    clearToken();
    localStorage.removeItem('auth_token');
    localStorage.removeItem('hrms_auth_token');
    sessionStorage.removeItem('auth_token');
    navigate({ to: '/super06' });
  }

  if (profileError) {
    return (
      <WorkspaceUnavailableView
        error={profileError}
        onRetry={() => reloadProfile()}
        onSignOut={handleSignOut}
      />
    );
  }

  const initials = (profile?.full_name || profile?.email || 'SA')
    .split(/\s+/)
    .map((s: string) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const flattenedSearchItems = ALL_SUPER_SEARCH_ITEMS.flatMap((item) =>
    item.children && item.children.length > 0
      ? item.children.map((child) => ({
          to: child.to,
          label: `${item.label} — ${child.label}`,
          shortLabel: child.label,
          iconClass: child.iconClass || item.iconClass,
          group: item.group,
          exact: child.exact,
        }))
      : [
          {
            to: item.to,
            label: item.label,
            shortLabel: item.label,
            iconClass: item.iconClass,
            group: item.group,
            exact: item.exact,
          },
        ]
  );

  const cleanCurrentPath = path.split('?')[0];
  const currentItem = flattenedSearchItems
    .filter((item) =>
      item.exact
        ? cleanCurrentPath === item.to
        : cleanCurrentPath === item.to || cleanCurrentPath.startsWith(`${item.to}/`)
    )
    .sort((a, b) => b.to.length - a.to.length)[0];
  const currentTitle = currentItem?.shortLabel || 'Command Center';

  return (
    <div
      className={cn(
        'main-wrapper super-shell min-h-screen w-full relative bg-background',
        mobileOpen && 'slide-nav',
        !fullView && collapsed && 'mini-sidebar',
        fullView && 'full-view full-width'
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <SuperSidebar
        profile={profile}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        fullView={fullView}
        onToggleFullView={() => setFullView((v) => !v)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onSignOut={handleSignOut}
      />

      <header className="navbar-header flex items-center max-lg:w-full border-b border-border/60 bg-background/80 backdrop-blur-md transition-colors">
        <div className="topbar-menu flex items-center justify-between w-full gap-2 px-1 sm:px-2 flex-nowrap">
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              id="mobile_btn"
              className="mobile-btn lg:hidden flex items-center justify-center size-9 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs cursor-pointer transition-colors"
              onClick={() => setMobileOpen((m) => !m)}
              aria-label="Toggle Navigation Menu"
            >
              <i className="ph-duotone ph-list text-xl"></i>
            </button>

            <Link to="/super" className="logo lg:hidden flex items-center gap-1.5 shrink-0">
              <img src={activeLogo} alt={appConfig?.appName || 'Master Platform'} className="h-7 max-h-7 w-auto object-contain" onError={(e) => { (e.target as HTMLImageElement).src = isDark ? '/white-logo.webp' : '/logo.webp'; }} />
            </Link>

            <button
              type="button"
              id="toggle_btn2"
              onClick={() => {
                if (fullView) {
                  setFullView(false);
                  setCollapsed(false);
                } else {
                  setCollapsed((c) => !c);
                }
              }}
              className={cn(
                'sidenav-toggle-btn topbar-link shrink-0 size-8.5 text-[18px] hidden lg:flex items-center justify-center rounded-xl border transition-all cursor-pointer shadow-2xs',
                collapsed
                  ? 'bg-primary/10 border-primary/20 text-primary hover:bg-primary/20'
                  : 'bg-card border-border/70 hover:bg-muted/70 text-foreground'
              )}
              aria-label="Toggle Sidebar Mini Rail"
              title={collapsed ? 'Expand Sidebar to Full Width (250px)' : 'Collapse Sidebar to Mini Rail (72px)'}
            >
              <i className={cn('ph-duotone', collapsed ? 'ph-arrow-line-right' : 'ph-arrow-line-left')}></i>
            </button>

            <div className="hidden sm:flex items-center gap-2 text-xs font-semibold">
              <Badge className="bg-primary text-primary-foreground text-[10px] font-bold py-0.5 px-2 rounded-md shadow-2xs">Super Admin</Badge>
              <span className="text-muted-foreground/40">/</span>
              <span className="text-foreground font-bold truncate max-w-[200px]">{currentTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="header-item flex items-center gap-2 px-3 py-1.5 h-8.5 rounded-xl border border-border/70 bg-muted/40 hover:bg-muted/70 text-muted-foreground hover:text-foreground text-xs transition-colors shadow-2xs cursor-pointer"
              aria-label="Global Search"
            >
              <i className="ph-duotone ph-magnifying-glass text-sm"></i>
              <span className="hidden md:inline font-medium">Search Console...</span>
              <kbd className="hidden sm:inline-flex pointer-events-none h-4.5 items-center gap-0.5 rounded-md border border-border/60 bg-background px-1.5 font-mono text-[9px] font-semibold text-muted-foreground shadow-2xs">⌘K</kbd>
            </button>

            <div className="header-item hidden lg:flex">
              <button
                type="button"
                id="btn_full_view"
                onClick={() => setFullView((v) => !v)}
                className={cn(
                  'topbar-link flex items-center justify-center size-8.5 rounded-xl border transition-all cursor-pointer shadow-2xs',
                  fullView
                    ? 'bg-primary text-primary-foreground border-primary hover:bg-primary/90'
                    : 'bg-card border-border/70 hover:bg-muted/70 text-foreground'
                )}
                title={fullView ? 'Exit Full View (Show Sidebar) (⌘B)' : 'Full View Console (Hide Sidebar) (⌘B)'}
                aria-label="Toggle Full View Console"
              >
                <i className={cn('text-base ph-duotone', fullView ? 'ph-sidebar-simple' : 'ph-arrows-out-line-horizontal')}></i>
              </button>
            </div>

            <div className="header-item">
              <button
                type="button"
                id="btn_fullscreen"
                onClick={toggleBrowserFullscreen}
                className="topbar-link flex items-center justify-center size-8.5 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs cursor-pointer transition-colors"
                title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Full View Screen (Fullscreen)'}
                aria-label="Toggle Fullscreen"
              >
                <i className={cn('text-base ph-duotone', isFullscreen ? 'ph-arrows-in' : 'ph-arrows-out')}></i>
              </button>
            </div>

            <div className="header-item">
              <ThemeToggle />
            </div>

            <div className="profile-dropdown">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex items-center justify-center rounded-full ring-2 ring-primary/30 hover:ring-primary/60 transition-all p-0.5 cursor-pointer"
                    aria-label="Super Admin Profile"
                  >
                    <Avatar className="size-8">
                      <AvatarImage src={profile?.avatar_url || '/favicon.webp'} alt={profile?.full_name || 'Admin'} />
                      <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">{initials}</AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-64 p-3" align="end" forceMount>
                  <DropdownMenuLabel className="p-1">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-10 ring-2 ring-primary/30">
                        <AvatarImage src={profile?.avatar_url || '/favicon.webp'} alt={profile?.full_name || 'Admin'} />
                        <AvatarFallback className="bg-primary/10 text-primary text-sm font-bold">{initials}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <p className="text-sm font-bold leading-tight truncate text-foreground">{profile?.full_name || 'Super Admin'}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{profile?.email}</p>
                        <div className="flex items-center gap-1 pt-0.5">
                          <Badge className="bg-primary text-primary-foreground text-[9px] font-bold py-0 h-4 px-1.5">SUPER ADMIN</Badge>
                          <Badge variant="outline" className="text-[9px] py-0 h-4 px-1.5 border-primary/30 text-primary">Root</Badge>
                        </div>
                      </div>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="my-2" />
                  <DropdownMenuItem asChild>
                    <Link to="/super/profile" className="flex items-center gap-2.5 cursor-pointer py-2 text-xs">
                      <i className="ph-duotone ph-user-circle text-base text-muted-foreground"></i>
                      <span>Profile Settings</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/super/settings" className="flex items-center gap-2.5 cursor-pointer py-2 text-xs">
                      <i className="ph-duotone ph-gear text-base text-muted-foreground"></i>
                      <span>Platform Settings</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/hr/dashboard" className="flex items-center gap-2.5 cursor-pointer py-2 text-xs text-primary font-semibold">
                      <i className="ph-duotone ph-arrow-left text-base"></i>
                      <span>Switch to Tenant App</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-2" />
                  <DropdownMenuItem onClick={handleSignOut} className="flex items-center gap-2.5 cursor-pointer text-destructive focus:text-destructive py-2 text-xs">
                    <i className="ph-duotone ph-sign-out text-base"></i>
                    <span>Sign Out of Console</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      <div className="page-wrapper flex flex-col justify-between">
        <main id="main-content" tabIndex={-1} className="content min-w-0 flex-1 outline-none">
          {children}
        </main>
        <footer className="mt-auto py-2.5 px-5 border-t border-border/60 text-xs text-muted-foreground flex flex-col sm:flex-row items-center justify-between gap-2" data-testid="super-footer">
          <span data-testid="super-footer-text">
            {appConfig?.footerText
              ? appConfig.footerText
              : `© ${new Date().getFullYear()} ${appConfig?.appName || 'Master HRMS'}. All rights reserved.`}
          </span>
          <span>{appConfig?.appName}</span>
        </footer>
      </div>

      <div
        className={cn('sidebar-overlay cursor-pointer', mobileOpen && 'opened')}
        onClick={() => setMobileOpen(false)}
      />

      <CommandDialog open={searchOpen} onOpenChange={setSearchOpen}>
        <CommandInput placeholder="Search Super Admin console..." />
        <CommandList className="max-h-[380px]">
          <CommandEmpty>No matching tools found.</CommandEmpty>
          {SUPER_SIDEBAR_GROUP_ORDER.filter((g) => g !== 'UI & Design System').map((group) => {
            const items = flattenedSearchItems.filter((i) => i.group === group);
            if (!items.length) return null;
            return (
              <CommandGroup key={group} heading={group}>
                {items.map((item) => (
                  <CommandItem
                    key={`${item.group}-${item.to}`}
                    onSelect={() => {
                      setSearchOpen(false);
                      navigate({ to: item.to });
                    }}
                    className="flex items-center justify-between gap-2 cursor-pointer py-2 px-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <i className={cn('text-base ph-duotone', item.iconClass, 'text-primary')} />
                      <span className="font-medium text-sm">{item.label}</span>
                    </div>
                    <span className="text-[10px] text-muted-foreground/60 shrink-0">{item.to}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            );
          })}
        </CommandList>
      </CommandDialog>
    </div>
  );
}
