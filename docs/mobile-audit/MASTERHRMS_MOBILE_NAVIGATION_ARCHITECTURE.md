# MASTERHRMS — Unified Mobile Navigation & Entitlement Architecture

**Audit Date:** 2026-12-14  

## 1. Architectural Pattern
MasterHRMS operates a **single unified React Native (Expo Router) binary** supporting **HR**, **Employee**, **Manager**, and **Tenant Admin** roles dynamically — strictly prohibiting Super Admin login (`SUPER_ADMIN_MOBILE_ACCESS_DENIED`).

- **Bottom Tabs (`app/(tabs)/_layout.tsx`):**
  - **HR Workspace Mode** (`activeWorkspaceMode === 'hr' && isHrUser(user)`): `Dashboard` · `People` · `Approvals` · `Modules` · `Profile`.
  - **Employee / Manager Mode**: `Home` · `Attendance` · `Requests` · `Explore` · `Profile`.
- **Mode Switching:** Authorized HR/Tenant Admin users switch seamlessly via `WorkspaceModeSwitcher` without re-authenticating or exposing HR routes when viewing in Employee mode.
- **Centralized Common Apps & Mobile Route Registry (Target Stage 6 Integration):**
  - `mobile-app/utils/navigation-registry.ts` unifies Common Apps (`Chat`, `Calendar`, `Tasks & To-do`, `Mail`), HR modules (core + entitled add-ons), Manager self-service hub (`/me/team/hub`, `/me/team`, `/me/approvals`), and ESS modules.
  - Every item carries: `id`, `label`, `route`, `portal`, `parentMenu`, `requiredPermission`, `requiredAnyPermissions`, `coreModule`, `addonSlug`, `navigationType`, `deepLink`, and runtime visibility resolver enforcing `canAccessHrModule`, `canAccessEssModule`, `hasPermission`, `isCoreModuleEnabled`, and `isAddonEnabled`.
