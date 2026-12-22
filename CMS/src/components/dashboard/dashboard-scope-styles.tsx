"use client";

/**
 * Loads the legacy `.dashboard-scope` stylesheet strictly on the 8 dashboard
 * views that wrap their content in `.dashboard-scope`, avoiding 1.32 MB of
 * render-blocking CSS across all other workspace routes.
 */
export function DashboardScopeStyles() {
  return (
    <link
      rel="stylesheet"
      href="/assets/css/bootstrap-dashboard.css?v=2"
      precedence="dashboard-scope"
    />
  );
}
