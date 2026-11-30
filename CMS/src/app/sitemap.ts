import {
  HRMS_COMPETITORS,
  HRMS_INDUSTRIES,
  HRMS_MODULES,
  HRMS_ROLES,
} from '@/src/data/hrms-site-data';
import { LEGAL_DOCUMENTS } from '@/src/data/legal-docs-data';
import type { MetadataRoute } from 'next';

const SERVICE_SLUGS = [
  'enterprise-data-migration',
  'india-statutory-payroll-setup',
  'biometric-shopfloor-rollout',
  'erp-tally-bank-integrations',
  'hr-team-enablement-training',
  'enterprise-sla-advisory',
];

const BLOG_SLUGS = [
  'india-4-labour-codes-payroll-checklist',
  'sandwich-leave-rules-immutable-ledger',
  'biometric-sync-multi-plant-shifts',
  'whatsapp-ess-vernacular-worker-adoption',
  'clra-posh-compliance-playbook-india',
  'multi-tenant-hrms-security-dpdp-checklist',
];

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://www.masterhrms.com';
  const now = new Date();

  const staticRoutes: { path: string; priority: number; changeFrequency: 'daily' | 'weekly' | 'monthly' }[] = [
    { path: '', priority: 1.0, changeFrequency: 'daily' },
    { path: '/product', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/features', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/enterprise-addons', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/ecosystem', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/pricing', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/book-demo', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/solutions', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/industries', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/process', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/downloads', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/security', priority: 0.85, changeFrequency: 'monthly' },
    { path: '/why-masterhrms', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/customer-stories', priority: 0.8, changeFrequency: 'weekly' },
    { path: '/changelog', priority: 0.75, changeFrequency: 'weekly' },
    { path: '/partners', priority: 0.75, changeFrequency: 'monthly' },
    { path: '/services', priority: 0.8, changeFrequency: 'weekly' },
    { path: '/resources', priority: 0.75, changeFrequency: 'weekly' },
    { path: '/blog', priority: 0.8, changeFrequency: 'weekly' },
    { path: '/faq', priority: 0.75, changeFrequency: 'weekly' },
    { path: '/tools', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/tools/ctc-payroll-calculator', priority: 0.85, changeFrequency: 'monthly' },
    { path: '/tools/pf-esi-gratuity-calculator', priority: 0.85, changeFrequency: 'monthly' },
    { path: '/compare', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/about', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/contact', priority: 0.75, changeFrequency: 'monthly' },
    { path: '/careers', priority: 0.7, changeFrequency: 'weekly' },
    { path: '/docs', priority: 0.7, changeFrequency: 'weekly' },
    { path: '/help-center', priority: 0.7, changeFrequency: 'weekly' },
    { path: '/developer', priority: 0.65, changeFrequency: 'weekly' },
    { path: '/verify-certificate', priority: 0.6, changeFrequency: 'monthly' },
    { path: '/legal', priority: 0.6, changeFrequency: 'monthly' },
  ];

  const dynamicRoutes = [
    ...HRMS_MODULES.map((m) => ({
      path: `/modules/${m.slug}`,
      priority: 0.85,
      changeFrequency: 'weekly' as const,
    })),
    ...HRMS_INDUSTRIES.map((i) => ({
      path: `/industries/${i.slug}`,
      priority: 0.8,
      changeFrequency: 'monthly' as const,
    })),
    ...HRMS_ROLES.map((r) => ({
      path: `/solutions/${r.slug}`,
      priority: 0.8,
      changeFrequency: 'monthly' as const,
    })),
    ...HRMS_COMPETITORS.map((c) => ({
      path: `/compare/${c.slug}`,
      priority: 0.8,
      changeFrequency: 'monthly' as const,
    })),
    ...LEGAL_DOCUMENTS.map((doc) => ({
      path: `/legal/${doc.slug}`,
      priority: 0.55,
      changeFrequency: 'monthly' as const,
    })),
    ...SERVICE_SLUGS.map((slug) => ({
      path: `/services/${slug}`,
      priority: 0.75,
      changeFrequency: 'monthly' as const,
    })),
    ...BLOG_SLUGS.map((slug) => ({
      path: `/blog/${slug}`,
      priority: 0.75,
      changeFrequency: 'monthly' as const,
    })),
  ];

  return [...staticRoutes, ...dynamicRoutes].map((r) => ({
    url: `${baseUrl}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}
