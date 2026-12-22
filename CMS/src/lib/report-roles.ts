export const RETAIL_REPORT_IDS = new Set<string>([
  "best-sellers",
  "sales-by-payment-method",
  "sales-by-cashier",
  "sales-by-store",
  "hourly-sales",
  "annual-sales-yoy",
  "sales-returns",
  "receivables-aging",
  "purchase-orders-report",
  "purchase-returns-report",
  "supplier-due-aging",
  "stock-valuation-dead-stock",
  "stock-history-ledger",
  "product-expiry-report",
]);

export const REPORT_ROLES: Record<string, string[]> = {
  "attendance-summary": ["super_admin", "admin", "tenant_admin", "workspace_admin", "hr_admin", "hr_manager", "store_manager", "manager", "operations_manager"],
  "payroll-sheet": ["super_admin", "admin", "tenant_admin", "workspace_admin", "hr_admin", "payroll_admin", "hr_manager", "store_manager"],
  "leave-report": ["super_admin", "admin", "tenant_admin", "workspace_admin", "hr_admin", "hr_manager", "store_manager", "manager", "operations_manager"],
  "sales-invoice": ["super_admin", "admin", "tenant_admin", "workspace_admin", "accountant", "finance_manager", "finance_admin", "store_manager", "sales_manager"],
  "purchase-invoice": ["super_admin", "admin", "tenant_admin", "workspace_admin", "accountant", "finance_manager", "finance_admin", "store_manager", "inventory_manager"],
  "deal-pipeline": ["super_admin", "admin", "tenant_admin", "workspace_admin", "sales_admin", "sales_manager", "crm_manager", "sales_rep", "store_manager", "manager"],
  "product-stock": ["super_admin", "admin", "tenant_admin", "workspace_admin", "inventory_manager", "warehouse_manager", "operations_manager", "store_manager", "manager"],
  "project-progress": ["super_admin", "admin", "tenant_admin", "workspace_admin", "hr_admin", "hr_manager", "project_manager", "operations_manager", "manager", "team_lead"],
  "best-sellers": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "manager", "finance_manager"],
  "sales-by-payment-method": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "finance_manager", "accountant", "manager"],
  "sales-by-cashier": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "manager"],
  "sales-by-store": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "finance_manager", "manager"],
  "hourly-sales": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "manager"],
  "annual-sales-yoy": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "finance_manager", "manager"],
  "sales-returns": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "cashier", "finance_manager", "manager"],
  "receivables-aging": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "cashier", "finance_manager", "accountant", "manager"],
  "purchase-orders-report": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "inventory_manager", "finance_manager", "manager"],
  "purchase-returns-report": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "inventory_manager", "finance_manager", "manager"],
  "supplier-due-aging": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "finance_manager", "accountant", "manager"],
  "stock-valuation-dead-stock": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "inventory_manager", "finance_manager", "manager"],
  "stock-history-ledger": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "inventory_manager", "manager"],
  "product-expiry-report": ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "inventory_manager", "manager"],
};

export function getEffectiveReportRoles(profile: any): string[] {
  const raw: string[] = Array.isArray(profile?.roles) ? [...profile.roles] : [];
  const wsName = String(profile?.workspaceRole?.name || "").trim();
  if (wsName) {
    raw.push(wsName);
    raw.push(wsName.toLowerCase());
    raw.push(wsName.toLowerCase().replace(/[\s-]+/g, "_"));
  }
  return Array.from(new Set(raw.map((r) => String(r || "").toLowerCase().trim()).filter(Boolean)));
}

export function isUserAuthorizedForReport(reportId: string, userRoles: string[]): boolean {
  if (reportId === "catalogue") return true;
  const allowed = REPORT_ROLES[reportId];
  if (!allowed) return false;
  const norm = userRoles.map((r) => String(r || "").toLowerCase().replace(/[\s-]+/g, "_"));
  return norm.some((r) => allowed.includes(r));
}
