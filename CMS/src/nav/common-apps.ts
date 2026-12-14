/**
 * MASTERHRMS — Centralized Common Applications Registry & Access Resolver
 *
 * Defines continuously used workspace applications shared across Tenant, HR,
 * Employee, and Manager portals under the canonical Section 2: APPS heading.
 *
 * Applications:
 *   1. Chat (Personal Chat, Group Chat, Contacts, Call History)
 *   2. Calendar (Workspace Calendar & Schedule Views)
 *   3. Tasks & To-do (Task List, My To-do, Team Tasks, Gantt View, Task Timeline)
 *   4. Mail (Mail Inbox, Email Accounts)
 */

import { matchesPermissionCode } from "@/lib/permissions";

export type CommonAppId = "chat" | "calendar" | "tasks-todo" | "mail";
export type CommonAppPortal = "tenant" | "hr" | "me" | "manager";

export interface CommonAppBreadcrumbMeta {
  sectionLabel: string;
  appLabel: string;
  canonicalHref: string;
}

export interface CommonAppChildDefinition {
  id: string;
  label: string;
  /** Default route or per-portal route map */
  routeByPortal: Partial<Record<CommonAppPortal, string>> & { default?: string };
  icon?: string;
  portals: CommonAppPortal[];
  requiredPermission?: string;
  anyPermissions?: string[];
  addonDependency?: string;
  priority: number;
}

export interface CommonAppDefinition {
  id: CommonAppId;
  name: string;
  icon: string;
  canonicalRouteByPortal: Record<CommonAppPortal, string>;
  portalEligibility: CommonAppPortal[];
  priority: number;
  requiredPermission?: string;
  anyPermissions?: string[];
  addonDependency?: string;
  breadcrumb: CommonAppBreadcrumbMeta;
  children: CommonAppChildDefinition[];
}

export interface CommonAppAccessContext {
  portal: CommonAppPortal;
  tenantId: string | null;
  isWorkspaceAdmin?: boolean;
  isHrAdmin?: boolean;
  isManager?: boolean;
  permissions?: string[];
  deniedPermissions?: string[];
  isAddonActive?: (slug: string) => boolean;
}

export interface ResolvedCommonAppChild {
  id: string;
  label: string;
  path: string;
  icon?: string;
  priority: number;
}

export interface ResolvedCommonApp {
  id: CommonAppId;
  key: string;
  label: string;
  icon: string;
  path: string;
  priority: number;
  breadcrumb: CommonAppBreadcrumbMeta;
  children: ResolvedCommonAppChild[];
}

/**
 * Authoritative Common Applications Registry (Section 2: APPS).
 * Every destination maps strictly to verified Next.js App Router pages.
 */
export const COMMON_APPS_REGISTRY: CommonAppDefinition[] = [
  {
    id: "chat",
    name: "Chat",
    icon: "ph-chat-circle-dots",
    canonicalRouteByPortal: {
      tenant: "/tenant/chat",
      hr: "/hr/chat",
      me: "/me/chat",
      manager: "/me/chat",
    },
    portalEligibility: ["tenant", "hr", "me", "manager"],
    priority: 1,
    breadcrumb: {
      sectionLabel: "Apps",
      appLabel: "Chat",
      canonicalHref: "/tenant/chat",
    },
    children: [
      {
        id: "app-chat-personal",
        label: "Personal Chat",
        routeByPortal: {
          tenant: "/tenant/chat",
          hr: "/hr/chat",
          me: "/me/chat",
          manager: "/me/chat",
        },
        icon: "ph-chat-circle",
        portals: ["tenant", "hr", "me", "manager"],
        priority: 1,
      },
      {
        id: "app-chat-groups",
        label: "Group Chat",
        routeByPortal: {
          tenant: "/tenant/chat/groups",
          hr: "/hr/chat/groups",
          me: "/me/chat/groups",
          manager: "/me/chat/groups",
        },
        icon: "ph-users-three",
        portals: ["tenant", "hr", "me", "manager"],
        priority: 2,
      },
      {
        id: "app-chat-contacts",
        label: "Contacts",
        routeByPortal: {
          tenant: "/tenant/chat/contacts",
          hr: "/hr/chat/contacts",
          me: "/me/chat/contacts",
          manager: "/me/chat/contacts",
        },
        icon: "ph-address-book",
        portals: ["tenant", "hr", "me", "manager"],
        priority: 3,
      },
      {
        id: "app-chat-calls",
        label: "Call History",
        routeByPortal: {
          tenant: "/tenant/chat/calls",
          hr: "/hr/chat/calls",
          me: "/me/chat/calls",
          manager: "/me/chat/calls",
        },
        icon: "ph-phone-call",
        portals: ["tenant", "hr", "me", "manager"],
        priority: 4,
      },
    ],
  },
  {
    id: "calendar",
    name: "Calendar",
    icon: "ph-calendar-blank",
    canonicalRouteByPortal: {
      tenant: "/tenant/calendar",
      hr: "/hr/calendar",
      me: "/me/calendar",
      manager: "/me/calendar",
    },
    portalEligibility: ["tenant", "hr", "me", "manager"],
    priority: 2,
    breadcrumb: {
      sectionLabel: "Apps",
      appLabel: "Calendar",
      canonicalHref: "/tenant/calendar",
    },
    children: [
      {
        id: "app-calendar-workspace",
        label: "Workspace Calendar",
        routeByPortal: {
          tenant: "/tenant/calendar",
          hr: "/hr/calendar",
          me: "/me/calendar",
          manager: "/me/calendar",
        },
        icon: "ph-calendar",
        portals: ["tenant", "hr", "me", "manager"],
        priority: 1,
      },
      {
        id: "app-calendar-schedule",
        label: "Unified Schedule View",
        routeByPortal: {
          tenant: "/calendar",
          hr: "/calendar",
        },
        icon: "ph-calendar-dots",
        portals: ["tenant", "hr"],
        anyPermissions: ["hrm.events.view", "tenant.dashboard.view"],
        priority: 2,
      },
    ],
  },
  {
    id: "tasks-todo",
    name: "Tasks & To-do",
    icon: "ph-check-square-offset",
    canonicalRouteByPortal: {
      tenant: "/tenant/todo",
      hr: "/hr/todo",
      me: "/me/todo",
      manager: "/me/todo",
    },
    portalEligibility: ["tenant", "hr", "me", "manager"],
    priority: 3,
    breadcrumb: {
      sectionLabel: "Apps",
      appLabel: "Tasks & To-do",
      canonicalHref: "/tenant/todo",
    },
    children: [
      {
        id: "app-todo-list",
        label: "Task List",
        routeByPortal: {
          tenant: "/tenant/todo",
          hr: "/hr/todo",
          me: "/me/todo",
          manager: "/me/todo",
        },
        icon: "ph-list-checks",
        portals: ["tenant", "hr"],
        anyPermissions: ["tenant.dashboard.view", "hrm.dashboard.view"],
        priority: 1,
      },
      {
        id: "app-todo-my",
        label: "My To-do",
        routeByPortal: {
          default: "/me/todo",
        },
        icon: "ph-check-square",
        portals: ["tenant", "hr", "me", "manager"],
        priority: 2,
      },
      {
        id: "app-todo-team",
        label: "Team Tasks",
        routeByPortal: {
          default: "/hr/todo",
        },
        icon: "ph-users-three",
        portals: ["tenant", "hr", "manager"],
        anyPermissions: ["hrm.dashboard.view", "hrm.employees.view", "manager.team.view"],
        priority: 3,
      },
      {
        id: "app-todo-gantt",
        label: "Gantt View",
        routeByPortal: {
          tenant: "/tenant/todo/gantt",
          hr: "/hr/todo/gantt",
          me: "/me/todo/gantt",
          manager: "/me/todo/gantt",
        },
        icon: "ph-chart-bar-horizontal",
        portals: ["tenant", "hr", "me", "manager"],
        priority: 4,
      },
      {
        id: "app-todo-timeline",
        label: "Task Timeline",
        routeByPortal: {
          tenant: "/hr/todo/gantt",
          hr: "/hr/todo/gantt",
          me: "/me/todo/gantt",
          manager: "/me/todo/gantt",
        },
        icon: "ph-clock-countdown",
        portals: ["tenant"],
        priority: 5,
      },
    ],
  },
  {
    id: "mail",
    name: "Mail",
    icon: "ph-envelope-simple",
    canonicalRouteByPortal: {
      tenant: "/email",
      hr: "/email",
      me: "/email",
      manager: "/email",
    },
    portalEligibility: ["tenant", "hr", "me", "manager"],
    priority: 4,
    breadcrumb: {
      sectionLabel: "Apps",
      appLabel: "Mail",
      canonicalHref: "/email",
    },
    children: [
      {
        id: "app-mail-inbox",
        label: "Mail Inbox",
        routeByPortal: {
          default: "/email",
        },
        icon: "ph-envelope-open",
        portals: ["tenant", "hr", "me", "manager"],
        priority: 1,
      },
      {
        id: "app-mail-accounts",
        label: "Email Accounts",
        routeByPortal: {
          default: "/settings/email-accounts",
        },
        icon: "ph-gear",
        portals: ["tenant", "hr", "me", "manager"],
        priority: 2,
      },
    ],
  },
];

export const CommonAppRegistry = COMMON_APPS_REGISTRY;

function isPermittedForCommonApp(
  item: { requiredPermission?: string; anyPermissions?: string[]; addonDependency?: string },
  ctx: CommonAppAccessContext
): boolean {
  if (!ctx.tenantId) return false;

  if (item.addonDependency && ctx.isAddonActive && !ctx.isAddonActive(item.addonDependency)) {
    return false;
  }

  const denied = (ctx.deniedPermissions || []).map((p) => String(p).toLowerCase().trim());
  const perms = (ctx.permissions || []).map((p) => String(p).toLowerCase().trim());

  if (item.requiredPermission) {
    if (denied.includes(item.requiredPermission.toLowerCase())) return false;
    if (ctx.isWorkspaceAdmin) return true;
    return matchesPermissionCode(item.requiredPermission, perms);
  }

  if (item.anyPermissions && item.anyPermissions.length > 0) {
    if (ctx.isWorkspaceAdmin) return true;
    const allowedPerms = item.anyPermissions.filter((p) => !denied.includes(p.toLowerCase()));
    if (allowedPerms.length === 0) return false;
    if (ctx.portal === "manager" && ctx.isManager && allowedPerms.includes("manager.team.view")) {
      return true;
    }
    if (ctx.portal === "hr" && ctx.isHrAdmin && perms.length === 0) {
      return true;
    }
    return allowedPerms.some((code) => matchesPermissionCode(code, perms));
  }

  return true;
}

/**
 * CommonAppAccessResolver
 * Resolves visible Common Apps and child entries dynamically for the active portal & RBAC context.
 */
export function resolveCommonAppsForContext(
  context: CommonAppAccessContext
): ResolvedCommonApp[] {
  if (!context.tenantId) return [];

  return COMMON_APPS_REGISTRY
    .filter((app) => app.portalEligibility.includes(context.portal))
    .filter((app) => isPermittedForCommonApp(app, context))
    .sort((a, b) => a.priority - b.priority)
    .map((app): ResolvedCommonApp | null => {
      const seenPaths = new Set<string>();
      const resolvedChildren: ResolvedCommonAppChild[] = app.children
        .filter((child) => child.portals.includes(context.portal))
        .filter((child) => isPermittedForCommonApp(child, context))
        .sort((a, b) => a.priority - b.priority)
        .map((child): ResolvedCommonAppChild | null => {
          const targetPath = child.routeByPortal[context.portal] || child.routeByPortal.default;
          if (!targetPath || seenPaths.has(targetPath)) return null;
          seenPaths.add(targetPath);
          return {
            id: child.id,
            label: child.label,
            path: targetPath,
            icon: child.icon,
            priority: child.priority,
          };
        })
        .filter((c): c is ResolvedCommonAppChild => c !== null);

      if (resolvedChildren.length === 0) return null;

      return {
        id: app.id,
        key: `common_app_${app.id}`,
        label: app.name,
        icon: app.icon,
        path: app.canonicalRouteByPortal[context.portal],
        priority: app.priority,
        breadcrumb: {
          ...app.breadcrumb,
          canonicalHref: app.canonicalRouteByPortal[context.portal],
        },
        children: resolvedChildren,
      };
    })
    .filter((app): app is ResolvedCommonApp => app !== null);
}

/**
 * CommonAppRouteGuard helper — checks if a given path belongs to a Common App
 * and whether the current user/portal context is authorized to view it.
 */
export function evaluateCommonAppRouteAccess(
  pathname: string,
  context: CommonAppAccessContext
): { isCommonAppRoute: boolean; allowed: boolean; app?: ResolvedCommonApp; reason?: string } {
  const clean = String(pathname || "").split("?")[0].replace(/\/+$/, "") || "/";
  const allAppPrefixes = [
    "/tenant/chat",
    "/hr/chat",
    "/me/chat",
    "/tenant/calendar",
    "/hr/calendar",
    "/me/calendar",
    "/calendar",
    "/tenant/todo",
    "/hr/todo",
    "/me/todo",
    "/email",
    "/settings/email-accounts",
  ];

  const isCommonRoute = allAppPrefixes.some((p) => clean === p || clean.startsWith(`${p}/`));
  if (!isCommonRoute) {
    return { isCommonAppRoute: false, allowed: true };
  }

  const resolvedApps = resolveCommonAppsForContext(context);
  for (const app of resolvedApps) {
    const matchedChild = app.children.find(
      (c) => clean === c.path || clean.startsWith(`${c.path}/`)
    );
    if (matchedChild || clean === app.path || clean.startsWith(`${app.path}/`)) {
      return { isCommonAppRoute: true, allowed: true, app };
    }
  }

  // Allow cross-portal canonical Mail/Calendar/Todo routes if user has access to the app
  const matchingAppByDomain = resolvedApps.find((app) => {
    if (app.id === "mail") return clean === "/email" || clean.startsWith("/settings/email-accounts");
    if (app.id === "calendar") return clean === "/calendar" || clean.endsWith("/calendar");
    if (app.id === "tasks-todo") return clean.includes("/todo");
    if (app.id === "chat") return clean.includes("/chat");
    return false;
  });

  if (matchingAppByDomain) {
    return { isCommonAppRoute: true, allowed: true, app: matchingAppByDomain };
  }

  return {
    isCommonAppRoute: true,
    allowed: false,
    reason: "You do not have access to this Common Application in the current workspace or role.",
  };
}
