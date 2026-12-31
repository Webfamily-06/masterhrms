export type SuperNavChild = {
  to: string;
  label: string;
  iconClass?: string;
  exact?: boolean;
};

export type SuperNavItem = {
  to: string;
  label: string;
  iconClass: string;
  group: string;
  exact?: boolean;
  children?: SuperNavChild[];
  searchOnly?: boolean;
};

/**
 * Canonical Super Admin Console Navigation Registry.
 * Single source of truth consumed by SuperShell sidebar & Cmd+K command search.
 */
export const SUPER_NAV_ITEMS: SuperNavItem[] = [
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
  // Quick-search accessible Super Admin account profile
  {
    to: '/super/profile',
    label: 'My Super Admin Profile & 2FA',
    iconClass: 'ph-user-circle-gear',
    group: 'System Controls',
    searchOnly: true,
  },
];

export const SUPER_SIDEBAR_ITEMS: SuperNavItem[] = SUPER_NAV_ITEMS.filter((item) => !item.searchOnly);

export const SUPER_SIDEBAR_GROUP_ORDER = [
  'Overview',
  'Tenants & Billing',
  'CMS & Website',
  'Extensions & Domains',
  'Support & Communications',
  'System Controls',
] as const;

export function isSuperChildPathMatch(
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

export function isSuperParentChildActive(currentPath: string, item: SuperNavItem): boolean {
  if (!item.children || item.children.length === 0) return false;
  return item.children.some((c) => isSuperChildPathMatch(currentPath, c, item.children!));
}
