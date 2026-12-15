'use client';

import React, { Fragment, useMemo } from "react";
import { Link } from "@/lib/router-compat";
import { cn } from "@/lib/utils";
import {
  resolveCommonAppsForContext,
  evaluateCommonAppRouteAccess,
  type CommonAppAccessContext,
  type ResolvedCommonApp,
} from "@/nav/common-apps";
import { AccessDenied } from "@/components/access-denied";

export interface CommonAppsNavigationProps {
  context: CommonAppAccessContext;
  currentPath: string;
  isMini: boolean;
  openMenus: Record<string, boolean>;
  onToggleSubmenu: (key: string) => void;
  onNavigate?: () => void;
}

function isPathMatch(targetPath: string, currentPath: string): boolean {
  const cleanCurrent = String(currentPath || "").split("?")[0].replace(/\/+$/, "") || "/";
  const cleanTarget = String(targetPath || "").split("?")[0].replace(/\/+$/, "") || "/";
  return cleanCurrent === cleanTarget;
}

/**
 * Shared Section 2: APPS renderer used across Tenant, HR, Employee & Manager sidebars.
 * Eliminates duplicated Chat / Calendar / Tasks & To-do / Mail menus.
 */
export function CommonAppsNavigation({
  context,
  currentPath,
  isMini,
  openMenus,
  onToggleSubmenu,
  onNavigate,
}: CommonAppsNavigationProps) {
  const apps = useMemo<ResolvedCommonApp[]>(
    () => resolveCommonAppsForContext(context),
    [
      context.portal,
      context.tenantId,
      context.isWorkspaceAdmin,
      context.isHrAdmin,
      context.isManager,
      context.permissions,
      context.deniedPermissions,
      context.isAddonActive,
    ]
  );

  if (apps.length === 0) return null;

  return (
    <Fragment>
      <li className="menu-title">
        <span>APPS</span>
      </li>
      {apps.map((app) => {
        const matchesCalendarAlias =
          app.id === "calendar" &&
          (isPathMatch("/calendar", currentPath) || isPathMatch("/apps/calendar", currentPath));
        const isChildActive =
          matchesCalendarAlias || app.children.some((c) => isPathMatch(c.path, currentPath));

        if (app.children.length === 1) {
          const single = app.children[0];
          return (
            <li key={app.key}>
              <Link
                to={single.path}
                onClick={onNavigate}
                className={cn(isChildActive && "active")}
                title={single.label}
              >
                <i className={cn("ph-duotone", app.icon)} />
                <span className="truncate">{single.label}</span>
              </Link>
            </li>
          );
        }

        const isOpen = Boolean(openMenus[app.key] ?? isChildActive);

        return (
          <li key={app.key} className="submenu">
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                onToggleSubmenu(app.key);
              }}
              className={cn("cursor-pointer", isOpen && "subdrop", isChildActive && "active")}
              title={app.label}
            >
              <i className={cn("ph-duotone", app.icon)} />
              <span className="truncate">{app.label}</span>
              <span className="menu-arrow" />
            </a>
            <ul style={{ display: !isMini && isOpen ? "block" : "none" }}>
              {app.children.map((child) => {
                const active = isPathMatch(child.path, currentPath);
                return (
                  <li key={child.id}>
                    <Link
                      to={child.path}
                      onClick={onNavigate}
                      className={cn(active && "active")}
                      title={child.label}
                    >
                      <span className="truncate flex-1">{child.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </Fragment>
  );
}

export interface CommonAppRouteGuardProps {
  pathname: string;
  context: CommonAppAccessContext;
  children: React.ReactNode;
}

/**
 * Route guard enforcing portal eligibility, tenant context, add-on state & RBAC
 * on shared Common Application routes.
 */
export function CommonAppRouteGuard({
  pathname,
  context,
  children,
}: CommonAppRouteGuardProps) {
  const verdict = evaluateCommonAppRouteAccess(pathname, context);
  if (verdict.isCommonAppRoute && !verdict.allowed) {
    return (
      <AccessDenied
        moduleName="Workspace Applications"
        message={verdict.reason || "You do not have permission to access this application."}
      />
    );
  }
  return <>{children}</>;
}
