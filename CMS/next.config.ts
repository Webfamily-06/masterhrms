import type { NextConfig } from 'next';

import path from 'path';

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
    formats: ['image/avif', 'image/webp'],
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    qualities: [100, 75],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: '**',
      },
    ],
  },
  outputFileTracingRoot: path.resolve(__dirname, '..'),
  turbopack: {
    root: path.resolve(__dirname, '..'),
  },
  async rewrites() {
    const rawBackend = process.env.SERVER_URL || process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL;
    const backendOrigin = rawBackend
      ? rawBackend.replace(/\/+$/, '')
      : process.env.NODE_ENV === 'production'
      ? ''
      : 'http://127.0.0.1:4000';

    if (!backendOrigin) {
      return [];
    }

    return [
      {
        source: '/carriers',
        destination: '/careers',
      },
      {
        source: '/carriers/:path*',
        destination: '/careers/:path*',
      },
      {
        source: '/api/:path*',
        destination: `${backendOrigin}/api/:path*`,
      },
      {
        source: '/zoom-meeting/oauth/callback',
        destination: `${backendOrigin}/zoom-meeting/oauth/callback`,
      },
      {
        source: '/microsoft-teams/oauth/callback',
        destination: `${backendOrigin}/microsoft-teams/oauth/callback`,
      },
      {
        source: '/zoho-meeting/oauth/callback',
        destination: `${backendOrigin}/zoho-meeting/oauth/callback`,
      },
      {
        source: '/iclock/:path*',
        destination: `${backendOrigin}/iclock/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${backendOrigin}/uploads/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/addons/projects',
        destination: '/projects',
        permanent: false,
      },
      {
        source: '/addons/projects/:path*',
        destination: '/projects',
        permanent: false,
      },
      {
        source: '/super/media',
        destination: '/super/files',
        permanent: false,
      },
      {
        source: '/hr/media',
        destination: '/hr/files',
        permanent: false,
      },
      {
        source: '/me/media',
        destination: '/me/files',
        permanent: false,
      },
      {
        source: '/media',
        destination: '/tenant/files',
        permanent: false,
      },
      {
        source: '/apps/file-manager/list-view',
        destination: '/hr/files?view=list',
        permanent: false,
      },
      {
        source: '/apps/file-manager/grid-view',
        destination: '/hr/files?view=grid',
        permanent: false,
      },
      {
        source: '/testimonial',
        destination: '/#testimonials',
        permanent: false,
      },
      {
        source: '/case-study',
        destination: '/resources#case-studies',
        permanent: false,
      },
      // ─── Phase 2 Canonical Route Deduplication Redirects (MasterHRMS Unified Architecture) ───
      // Typos & Legacy Workspace Aliases
      { source: '/tenet', destination: '/tenant/dashboard', permanent: true },
      { source: '/tenet/:path*', destination: '/tenant/:path*', permanent: true },
      { source: '/admin-dashboard', destination: '/tenant/dashboard', permanent: true },
      { source: '/sales-invoices', destination: '/invoices', permanent: true },
      { source: '/leave-requests', destination: '/hr/leave/applications', permanent: true },
      { source: '/payroll-list', destination: '/hr/payroll/runs', permanent: true },
      { source: '/employee', destination: '/me/dashboard', permanent: true },
      { source: '/employee/dashboard', destination: '/me/dashboard', permanent: true },
      { source: '/employee-dashboard', destination: '/me/dashboard', permanent: true },
      { source: '/it-admin-dashboard', destination: '/tenant/dashboard', permanent: true },
      { source: '/client', destination: '/customer/dashboard', permanent: true },
      { source: '/client/dashboard', destination: '/customer/dashboard', permanent: true },
      // Legacy Flat HRM -> Canonical /hr/*
      { source: '/employees', destination: '/hr/employees', permanent: true },
      { source: '/employee-details', destination: '/hr/employees', permanent: true },
      { source: '/attendance', destination: '/hr/attendance/records', permanent: true },
      { source: '/shifts', destination: '/hr/attendance/shifts', permanent: true },
      { source: '/overtime', destination: '/hr/attendance/overtime', permanent: true },
      { source: '/shift-swap-requests', destination: '/hr/attendance/shift-swaps', permanent: true },
      { source: '/work-from-home', destination: '/hr/attendance/wfh', permanent: true },
      { source: '/biometric', destination: '/tenant/biometric-sync', permanent: true },
      { source: '/biometric-sync', destination: '/tenant/biometric-sync', permanent: true },
      { source: '/leave', destination: '/hr/leave', permanent: true },
      { source: '/leave-types', destination: '/hr/leave/types', permanent: true },
      { source: '/leave-report', destination: '/hr/reports/leave', permanent: true },
      { source: '/holidays', destination: '/hr/organization/holidays', permanent: true },
      { source: '/departments', destination: '/hr/organization/departments', permanent: true },
      { source: '/designations', destination: '/hr/organization/designations', permanent: true },
      { source: '/announcements', destination: '/hr/organization/announcements', permanent: true },
      { source: '/hr/organization/tree', destination: '/hr/organization', permanent: true },
      { source: '/hr/leave/calendar', destination: '/hr/calendar', permanent: true },
      { source: '/hr/payroll/gl-mapping', destination: '/hr/payroll/accounting-sync', permanent: true },
      { source: '/hr/payroll/statutory', destination: '/hr/payroll/forms', permanent: true },
      { source: '/payroll', destination: '/hr/payroll', permanent: true },
      { source: '/payroll-dashboard', destination: '/hr/payroll/dashboard', permanent: true },
      { source: '/employee-payslips', destination: '/hr/payroll/payslips', permanent: true },
      { source: '/offboarding', destination: '/hr/lifecycle/exits', permanent: true },
      { source: '/resignation', destination: '/hr/lifecycle/resignations', permanent: true },
      { source: '/termination', destination: '/hr/lifecycle/terminations', permanent: true },
      { source: '/probation', destination: '/hr/lifecycle/probation', permanent: true },
      { source: '/warnings', destination: '/hr/lifecycle/warnings', permanent: true },
      { source: '/awards', destination: '/hr/awards', permanent: true },
      { source: '/notice-period-tracker', destination: '/hr/lifecycle/notice-period', permanent: true },
      { source: '/hr/lifecycle/awards', destination: '/hr/awards', permanent: true },
      { source: '/hr/employees/exits', destination: '/hr/lifecycle/exits', permanent: true },
      { source: '/hr/employees/onboarding', destination: '/hr/recruitment/onboarding', permanent: true },
      { source: '/hr/employees/transfers', destination: '/hr/lifecycle/transfers', permanent: true },
      { source: '/recruitment', destination: '/hr/recruitment', permanent: true },
      { source: '/recruitment-dashboard', destination: '/hr/recruitment/dashboard', permanent: true },
      { source: '/recruitment-analytics', destination: '/hr/reports/recruitment', permanent: true },
      { source: '/candidate-pipeline', destination: '/hr/recruitment/pipeline', permanent: true },
      { source: '/interview-scheduler', destination: '/hr/recruitment/interviews', permanent: true },
      { source: '/offer-management', destination: '/hr/recruitment/offers', permanent: true },
      { source: '/referrals', destination: '/hr/recruitment/referrals', permanent: true },
      { source: '/campus-hiring', destination: '/hr/recruitment/campus', permanent: true },
      { source: '/hr/recruitment/locations', destination: '/hr/recruitment/job-locations', permanent: true },
      { source: '/hr/recruitment/rounds', destination: '/hr/recruitment/interview-rounds', permanent: true },
      { source: '/performance-appraisal', destination: '/hr/performance/appraisals', permanent: true },
      { source: '/performance-review', destination: '/hr/performance/reviews', permanent: true },
      { source: '/performance-indicator', destination: '/hr/performance/indicators', permanent: true },
      { source: '/certification-tracking', destination: '/hr/training/certifications', permanent: true },
      { source: '/assets', destination: '/hr/assets', permanent: true },
      { source: '/asset-register', destination: '/hr/assets', permanent: true },
      { source: '/asset-analytics', destination: '/asset-dashboard', permanent: true },
      { source: '/assignments', destination: '/hr/assets', permanent: true },
      { source: '/hr/assets/depreciations', destination: '/hr/assets/depreciation', permanent: true },
      { source: '/documents', destination: '/hr/documents', permanent: true },
      { source: '/hr/documents/document-templates', destination: '/hr/documents/templates', permanent: true },
      { source: '/hr/documents/employee', destination: '/hr/documents/contracts', permanent: true },
      { source: '/hr/documents/requests', destination: '/hr/documents/letters', permanent: true },
      // Legacy CRM / Inventory / Apps / Settings / AI Shims
      { source: '/stock-adjustment', destination: '/adjustments', permanent: true },
      { source: '/stock-transfer', destination: '/transfers', permanent: true },
      // Zero-Duplication Retail & POS v2 Canonical Aliases
      { source: '/shift-history', destination: '/pos-orders?tab=shifts', permanent: false },
      { source: '/low-stock', destination: '/manage-stock?tab=low-stock', permanent: false },
      { source: '/expired-products', destination: '/manage-stock?tab=batches', permanent: false },
      { source: '/batches', destination: '/manage-stock?tab=batches', permanent: false },
      { source: '/stock-takes', destination: '/manage-stock?tab=stock-takes', permanent: false },
      { source: '/stock-history', destination: '/manage-stock?tab=history', permanent: false },
      { source: '/in-transit', destination: '/transfers?tab=in-transit', permanent: false },
      { source: '/subcategories', destination: '/categories?tab=subcategories', permanent: false },
      { source: '/variant-attributes', destination: '/products?tab=variants', permanent: false },
      { source: '/warranties', destination: '/products?tab=warranties', permanent: false },
      { source: '/stores', destination: '/warehouse?tab=stores', permanent: false },
      { source: '/discount-plans', destination: '/promotions?tab=plans', permanent: false },
      { source: '/discounts', destination: '/promotions?tab=discounts', permanent: false },
      { source: '/coupons', destination: '/promotions?tab=coupons', permanent: false },
      { source: '/gift-cards', destination: '/promotions?tab=gift-cards', permanent: false },
      { source: '/online-orders', destination: '/sales-orders?channel=online', permanent: false },
      { source: '/quotations', destination: '/sales-quotes', permanent: false },
      { source: '/customer-payments', destination: '/payment-report', permanent: false },
      { source: '/customer-statements', destination: '/payment-report?tab=statements', permanent: false },
      { source: '/supplier-payments', destination: '/purchases?tab=payments', permanent: false },
      { source: '/print-barcodes', destination: '/barcode-print', permanent: false },
      { source: '/print-qr-codes', destination: '/qr-code-print', permanent: false },
      { source: '/clients', destination: '/customers', permanent: true },
      { source: '/vendors', destination: '/suppliers', permanent: true },
      { source: '/mail', destination: '/email', permanent: true },
      { source: '/apps/email', destination: '/email', permanent: true },
      { source: '/notes', destination: '/apps/notes', permanent: true },
      { source: '/todo', destination: '/hr/todo', permanent: true },
      { source: '/apps/todo/task-list', destination: '/hr/todo', permanent: true },
      { source: '/apps/todo/gantt', destination: '/hr/todo/gantt', permanent: true },
      { source: '/apps/calendar', destination: '/calendar', permanent: true },
      { source: '/chat', destination: '/hr/chat', permanent: true },
      { source: '/apps/chat/:path*', destination: '/hr/chat', permanent: true },
      { source: '/tasks', destination: '/projects', permanent: true },
      { source: '/task-board', destination: '/projects', permanent: true },
      { source: '/apps/taskboard/:path*', destination: '/projects', permanent: true },
      { source: '/users', destination: '/tenant/users', permanent: true },
      { source: '/addons', destination: '/tenant/addon', permanent: true },
      { source: '/tenant/addons', destination: '/tenant/addon', permanent: true },
      { source: '/marketplace', destination: '/tenant/addon', permanent: true },
      { source: '/settings', destination: '/tenant/settings', permanent: true },
      { source: '/settings/custom-domain', destination: '/tenant/domain', permanent: true },
      { source: '/settings/webhook', destination: '/addons/webhook/endpoints', permanent: true },
      { source: '/outbound-webhooks', destination: '/addons/webhook/endpoints', permanent: true },
      { source: '/helpdesk', destination: '/me/helpdesk', permanent: true },
      { source: '/request-management', destination: '/hr/approvals', permanent: true },
      { source: '/daily-report', destination: '/me/attendance/daily-report', permanent: true },
      { source: '/hr-analytics', destination: '/hr/analytics/people-ai', permanent: true },
      { source: '/ai-assistant', destination: '/addons/ai-assistant/settings', permanent: true },
      { source: '/ai-attendance-insights', destination: '/hr/analytics/people-ai', permanent: true },
      { source: '/ai-hiring-forecast', destination: '/hr/analytics/people-ai', permanent: true },
      { source: '/ai-payroll-forecast', destination: '/hr/analytics/people-ai', permanent: true },
      { source: '/ai-team-performance-insights', destination: '/hr/analytics/people-ai', permanent: true },
      // Super Admin Legacy Shims
      { source: '/super/api-docs', destination: '/super/developer', permanent: true },
      { source: '/super/doc', destination: '/super/developer', permanent: true },
      { source: '/super/docs', destination: '/super/developer', permanent: true },
      { source: '/super/tenant-support-tickets', destination: '/super/support', permanent: true },
    ];
  },
  // W2-DEFECT-007 / PARTIAL-006: Security headers, HSTS, immutable static asset caching & Turnstile/Razorpay/Meta compatible CSP
  async headers() {
    const isDev = process.env.NODE_ENV !== 'production';
    const connectSrc = isDev
      ? "connect-src 'self' http://127.0.0.1:4000 ws://127.0.0.1:4000 http://localhost:4000 ws://localhost:4000 http://*.localhost:3000 ws://*.localhost:3000 https: wss:"
      : "connect-src 'self' https: wss:";
    const cspDirectives = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval' " : ""}https://challenges.cloudflare.com https://checkout.razorpay.com https://connect.facebook.net`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com",
      connectSrc,
      "frame-src 'self' blob: https://challenges.cloudflare.com https://api.razorpay.com https://checkout.razorpay.com https://www.facebook.com https://web.facebook.com https://business.facebook.com https://maps.google.com https://www.google.com",
      "media-src 'self' blob: data:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'self'",
    ].join('; ');

    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(self)' },
          { key: 'Content-Security-Policy', value: cspDirectives },
        ],
      },
      {
        source: '/.well-known/microsoft-identity-association.json',
        headers: [
          { key: 'Content-Type', value: 'application/json; charset=utf-8' },
          { key: 'Cache-Control', value: 'public, max-age=300' },
          { key: 'Access-Control-Allow-Origin', value: '*' },
        ],
      },
      {
        source: '/(ui-assets|assets|fonts|images|addons-icons|videos)/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ];
  },
};

export default nextConfig;
