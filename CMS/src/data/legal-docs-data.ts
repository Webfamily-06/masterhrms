export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocumentSpec {
  slug: string;
  title: string;
  shortTitle: string;
  badge: string;
  effectiveDate: string;
  lastUpdated: string;
  summary: string;
  sections: LegalSection[];
}

export const LEGAL_SLUG_ALIASES: Record<string, string> = {
  'terms-and-conditions': 'terms-of-service',
  terms: 'terms-of-service',
  privacy: 'privacy-policy',
  cookies: 'cookie-policy',
  refunds: 'refund-policy',
  dpdp: 'gdpr-dpdp',
  gdpr: 'gdpr-dpdp',
  grievance: 'grievance-compliance',
};

export const LEGAL_DOCUMENTS: LegalDocumentSpec[] = [
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    shortTitle: 'Privacy Policy',
    badge: 'Data Privacy & DPDP Act 2023',
    effectiveDate: 'October 1, 2026',
    lastUpdated: 'November 2026',
    summary:
      'Explains how MasterHRMS (operated by Webfamily Tech Solutions) collects, processes, isolates, and protects personal and organizational data across our multi-tenant HRMS SaaS platform.',
    sections: [
      {
        id: 'scope-and-roles',
        heading: '1. Scope, Data Fiduciary & Data Processor Roles',
        paragraphs: [
          'MasterHRMS is a multi-tenant Business-to-Business (B2B) Human Resource Management, Attendance, and Payroll platform operated by Webfamily Tech Solutions ("MasterHRMS", "we", "us").',
          'For customer workspace records (employee profiles, attendance logs, biometric templates/punches, salary structures, statutory filings, and HR documents), our subscribing enterprise customer is the Data Fiduciary / Controller, and MasterHRMS acts strictly as a Data Processor under documented contractual instructions.',
          'For website visitors, demo requests, billing contacts, and account administrators interacting with masterhrms.com, MasterHRMS acts as the Data Fiduciary under India’s Digital Personal Data Protection (DPDP) Act, 2023 and applicable international privacy laws.',
        ],
      },
      {
        id: 'data-collected',
        heading: '2. Categories of Data Processed',
        paragraphs: [
          'Depending on the modules and add-ons enabled by your organization, MasterHRMS processes only the data required to deliver HR, payroll, compliance, and workforce workflows:',
        ],
        bullets: [
          'Account & Identity Data: Name, corporate email, phone number, role, hashed password, TOTP 2FA secret, and device session identifiers.',
          'Employment & Statutory Data: Employee ID, branch/department, attendance timestamps, leave ledger balances, bank account details, PAN, UAN, ESIC, and tax declarations entered by the employer or employee.',
          'Optional Attendance Telemetry: Biometric device punch IDs synced from tenant-owned ZKTeco/eSSL terminals, or GPS coordinates and selfie verification images only when Smart Attendance is explicitly enabled by the employer.',
          'Operational & Security Logs: IP address, user-agent, audit trails for payroll/RBAC changes, and Cloudflare Turnstile anti-bot tokens.',
        ],
      },
      {
        id: 'tenant-isolation',
        heading: '3. Strict Multi-Tenant Isolation & Security',
        paragraphs: [
          'Every customer organization operates inside an isolated logical tenant boundary enforced across API authorization middleware, database queries, document storage prefixes, and outbound webhooks.',
          'We enforce TLS encryption in transit, AES-256 encryption at rest for backups and object storage, deny-by-default Role-Based Access Control (RBAC), and immediate device-session revocation upon employee offboarding.',
        ],
      },
      {
        id: 'retention-and-rights',
        heading: '4. Data Retention & Data Principal Rights',
        paragraphs: [
          'Customer workspace data is retained for the duration of an active subscription and deleted or returned according to our Data Processing Addendum (DPA) and Indian statutory retention periods (such as payroll, EPF, ESIC, and Income Tax audit obligations).',
          'Data Principals may exercise rights of access, correction, grievance redressal, and erasure (subject to statutory employer retention duties) by contacting their employer’s HR administrator or our Grievance Officer at privacy@masterhrms.com.',
        ],
      },
    ],
  },
  {
    slug: 'terms-of-service',
    title: 'Terms of Service',
    shortTitle: 'Terms of Service',
    badge: 'SaaS Subscription Agreement',
    effectiveDate: 'October 1, 2026',
    lastUpdated: 'November 2026',
    summary:
      'Governs access to and commercial use of the MasterHRMS cloud platform, desktop biometric sync utilities, APIs, and modular Enterprise Add-ons.',
    sections: [
      {
        id: 'acceptance',
        heading: '1. Agreement & Authorized Workspace Use',
        paragraphs: [
          'By provisioning a MasterHRMS workspace, executing an order form, or signing in as an authorized user, you agree to these Terms of Service on behalf of yourself and the subscribing organization ("Customer").',
          'MasterHRMS grants Customer a non-exclusive, non-transferable, subscription-term license to access enabled HRMS modules, Employee Self-Service portals, and purchased Enterprise Add-ons solely for internal business operations.',
        ],
      },
      {
        id: 'customer-responsibilities',
        heading: '2. Customer Responsibilities & Statutory Accuracy',
        paragraphs: [
          'Customer is solely responsible for the accuracy of employee salary inputs, statutory registration numbers (EPF, ESIC, PT, TAN, GST), leave policy rules, and final approval of payroll runs prior to bank disbursement or government portal uploads.',
          'Customer shall ensure all authorized administrators safeguard credentials, enable TOTP 2FA where mandated, and promptly deactivate terminated users.',
        ],
      },
      {
        id: 'billing-and-renewals',
        heading: '3. Subscriptions, Add-ons & Taxes',
        paragraphs: [
          'Subscription plans (Starter Cloud, Growth Enterprise, Enterprise Sovereign) and optional modular add-ons are billed monthly or annually in INR or USD as selected on your billing dashboard.',
          'Applicable Indian GST or local statutory taxes are added on tax invoices. Upgrades take effect immediately with pro-rata adjustments; plan downgrades take effect at the next renewal cycle.',
        ],
      },
      {
        id: 'ip-and-liability',
        heading: '4. Intellectual Property, Indemnity & Governing Law',
        paragraphs: [
          'Customer retains 100% ownership of all Employee Master, attendance, payroll, and document data uploaded into its tenant. MasterHRMS retains all intellectual property rights in the platform software, UI components, calculation engines, and documentation.',
          'These Terms are governed by the laws of India, with exclusive jurisdiction vested in the competent courts of Tamil Nadu, India, unless superseded by an executed Enterprise Master Services Agreement (MSA).',
        ],
      },
    ],
  },
  {
    slug: 'cookie-policy',
    title: 'Cookie Policy',
    shortTitle: 'Cookie Policy',
    badge: 'Browser & Session Storage',
    effectiveDate: 'October 1, 2026',
    lastUpdated: 'November 2026',
    summary:
      'Details the strictly necessary authentication, security, and preference cookies used across masterhrms.com and customer workspaces.',
    sections: [
      {
        id: 'essential-cookies',
        heading: '1. Strictly Necessary Authentication & Security Cookies',
        paragraphs: [
          'MasterHRMS relies primarily on strictly necessary cookies and secure storage tokens to keep workspaces functional and protected against CSRF, session hijacking, and automated abuse:',
        ],
        bullets: [
          'Session & Refresh Tokens (`HttpOnly`, `Secure`, `SameSite`): Authenticate active HR, Admin, and Employee Self-Service sessions securely per workspace.',
          'Cloudflare Turnstile & Edge Security Cookies: Verify legitimate browser traffic and block credential-stuffing bots without intrusive CAPTCHAs.',
          'Tenant Subdomain & Locale Preferences: Preserve selected company theme, light/dark workspace preference, and 6-language Vernacular Worker Mode selection.',
        ],
      },
      {
        id: 'zero-ad-tracking',
        heading: '2. Zero Third-Party Behavioral Ad Tracking in Workspaces',
        paragraphs: [
          'We never inject third-party advertising pixels, cross-site trackers, or data-broker scripts inside authenticated HR, Employee Self-Service, or Admin workspaces.',
          'You can clear or restrict non-essential cookies via your browser settings at any time; disabling strictly necessary session cookies will prevent signing into your MasterHRMS tenant.',
        ],
      },
    ],
  },
  {
    slug: 'refund-policy',
    title: 'Refund & Cancellation Policy',
    shortTitle: 'Refund & Cancellation',
    badge: 'Billing & Commercial Policy',
    effectiveDate: 'October 1, 2026',
    lastUpdated: 'November 2026',
    summary:
      'Clear rules covering subscription cancellations, plan switches, trial evaluations, duplicate payment reversals, and data export windows.',
    sections: [
      {
        id: 'cancellation',
        heading: '1. Subscription Cancellation & Self-Service Controls',
        paragraphs: [
          'Tenant Administrators may cancel auto-renewal at any time from Tenant Admin → Subscription & Billing at least 24 hours before the next billing cycle.',
          'Upon cancellation, your workspace remains fully accessible until the end of the current paid period, allowing you to complete active payroll runs and export all statutory reports and employee archives.',
        ],
      },
      {
        id: 'refund-eligibility',
        heading: '2. Refund Eligibility & Processing Timeline',
        paragraphs: [
          'We aim for fair, transparent commercial billing across all subscription tiers:',
        ],
        bullets: [
          'Duplicate or Erroneous Charges: 100% refunded within 5–7 business days to the original Razorpay or Stripe payment instrument once verified.',
          'Annual Plans (First 14 Days): New annual subscribers who have not finalized a live production payroll run may request a full refund within 14 calendar days of initial activation.',
          'Monthly Plans & Add-ons: Monthly SaaS charges and completed one-time implementation/migration services are non-refundable once the billing period commences, though future renewals stop immediately upon cancellation.',
        ],
      },
      {
        id: 'post-cancellation-export',
        heading: '3. Post-Cancellation Data Export Grace Period',
        paragraphs: [
          'Following subscription expiry, MasterHRMS maintains a 30-day read-only archive window during which authorized Tenant Admins can export employee records, payslip PDFs, and statutory registers before permanent cryptographic erasure.',
        ],
      },
    ],
  },
  {
    slug: 'dpa',
    title: 'Data Processing Addendum (DPA)',
    shortTitle: 'Data Processing (DPA)',
    badge: 'Enterprise Compliance',
    effectiveDate: 'October 1, 2026',
    lastUpdated: 'November 2026',
    summary:
      'Standard contractual data-processing safeguards governing how MasterHRMS processes employee personal data on behalf of enterprise tenants.',
    sections: [
      {
        id: 'processing-instructions',
        heading: '1. Subject Matter, Duration & Instructions',
        paragraphs: [
          'This DPA forms part of the MasterHRMS Terms of Service whenever Customer uploads or generates employee personal data inside a tenant workspace.',
          'MasterHRMS processes Customer Personal Data exclusively to provide, secure, back up, and troubleshoot contracted HRMS modules and never sells, trains public third-party AI models on, or monetizes tenant HR records.',
        ],
      },
      {
        id: 'technical-measures',
        heading: '2. Technical & Organizational Measures (TOMs)',
        paragraphs: [
          'MasterHRMS enforces continuous technical and organizational controls aligned with ISO 27001 principles and the India DPDP Act 2023:',
        ],
        bullets: [
          'Strict tenant-ID row isolation enforced at application service and database query layers.',
          'Industry-standard encrypted password hashing, optional TOTP 2FA, and zero-delay active-session revocation on employee exit.',
          'Encrypted automated daily PostgreSQL backups and TLS 1.2+/1.3 transport encryption.',
          'Immutable activity audit logging across payroll approvals, salary changes, and permission edits.',
        ],
      },
      {
        id: 'breach-notification',
        heading: '3. Security Incident Notification & Sub-processors',
        paragraphs: [
          'In the event of a confirmed personal data breach affecting Customer data, MasterHRMS will notify the designated Tenant Administrator without undue delay (and within 48 hours of confirmation) along with root-cause details and remediation steps.',
          'Enterprise customers may request a countersigned PDF copy of this DPA via legal@masterhrms.com.',
        ],
      },
    ],
  },
  {
    slug: 'sla',
    title: 'Service Level Agreement (SLA)',
    shortTitle: 'Service Level (SLA)',
    badge: '99.9% Uptime Commitment',
    effectiveDate: 'October 1, 2026',
    lastUpdated: 'November 2026',
    summary:
      'Defines MasterHRMS cloud availability targets, planned maintenance windows, incident severity response times, and service credit structure.',
    sections: [
      {
        id: 'uptime-commitment',
        heading: '1. Monthly Uptime Percentage Target',
        paragraphs: [
          'MasterHRMS targets 99.9% Monthly Uptime Availability across Growth Enterprise and Enterprise Sovereign production clusters (99.5% on Starter Cloud), excluding scheduled off-peak maintenance notified at least 48 hours in advance.',
          'Our authentication and payroll submission gateways are stress-tested for high-concurrency corporate shift-start bursts (1,000+ simultaneous logins behind shared corporate NAT IPs) with resilient worker pools and atomic outbox queues.',
        ],
      },
      {
        id: 'support-response',
        heading: '2. Support Severity & Response SLAs',
        paragraphs: [
          'Support tickets submitted through your workspace Helpdesk or support@masterhrms.com are triaged by severity:',
        ],
        bullets: [
          'P1 Critical (Production Outage / Payroll Run Blocked): Initial response within 1 hour (Enterprise) / 2 hours (Growth), continuous updates until resolved.',
          'P2 High (Degraded Module / Biometric Sync Delay): Initial response within 4 business hours.',
          'P3 Standard (Configuration Question / Policy Rule Setup): Initial response within 1 business day.',
        ],
      },
      {
        id: 'service-credits',
        heading: '3. Service Credits',
        paragraphs: [
          'If verified monthly uptime on an Enterprise plan falls below 99.9% due to MasterHRMS platform downtime, Customer is eligible for pro-rata subscription service credits (10% credit for 99.0%–99.89%, 25% credit below 99.0%) applied to the next invoice upon written request within 30 days.',
        ],
      },
    ],
  },
  {
    slug: 'gdpr-dpdp',
    title: 'India DPDP Act 2023 & GDPR Compliance',
    shortTitle: 'DPDP & GDPR',
    badge: 'Regulatory Readiness',
    effectiveDate: 'October 1, 2026',
    lastUpdated: 'November 2026',
    summary:
      'How MasterHRMS helps Indian and global organizations comply with India’s Digital Personal Data Protection (DPDP) Act, 2023 and EU GDPR requirements.',
    sections: [
      {
        id: 'dpdp-alignment',
        heading: '1. India DPDP Act, 2023 Safeguards',
        paragraphs: [
          'MasterHRMS is engineered specifically for Indian enterprise HR governance, incorporating DPDP Act principles directly into workspace workflows:',
        ],
        bullets: [
          'Purpose Limitation & Legitimate Employment Use: Employee records are compartmentalized strictly into HR, Payroll, Attendance, and Self-Service modules.',
          'Least-Privilege Access (Workspace RBAC): Colleagues cannot inspect peer salaries, PAN/Aadhaar documents, or confidential POSH/ICC cases.',
          'Consent & Notice Tracking: Digital onboarding policies, contract acknowledgements, and candidate pre-boarding KYC captures record timestamped consent logs.',
          'Reasonable Security Safeguards: Encryption, TOTP 2FA, Turnstile bot protection, and automated audit logs prevent unauthorized disclosure.',
        ],
      },
      {
        id: 'gdpr-support',
        heading: '2. International & GDPR Support',
        paragraphs: [
          'For multi-national teams operating branches in the EU/UK alongside India operations, MasterHRMS supports Standard Contractual Clauses (SCCs), data export in machine-readable CSV/JSON/PDF formats, role-based PII masking, and documented sub-processor transparency.',
        ],
      },
    ],
  },
  {
    slug: 'subprocessors',
    title: 'Authorized Sub-Processors',
    shortTitle: 'Sub-Processors',
    badge: 'Infrastructure Transparency',
    effectiveDate: 'October 1, 2026',
    lastUpdated: 'November 2026',
    summary:
      'Current list of vetted cloud hosting, database, edge security, payment, and optional communication sub-processors powering MasterHRMS.',
    sections: [
      {
        id: 'infrastructure-list',
        heading: '1. Core Infrastructure & Security Sub-Processors',
        paragraphs: [
          'MasterHRMS engages only enterprise-grade infrastructure providers bound by strict confidentiality and data protection agreements:',
        ],
        bullets: [
          'Vercel / Edge Application Delivery: Frontend CMS & workspace web application delivery and TLS termination.',
          'Managed Cloud PostgreSQL & Compute Infrastructure (AWS / Render / Sovereign VPC): Tenant-isolated relational database hosting and encrypted automated backups.',
          'Cloudflare: DNS routing, DDoS mitigation, Web Application Firewall (WAF), Turnstile bot defense, and R2 encrypted document storage (when enabled).',
          'Razorpay & Stripe: PCI-DSS Level 1 subscription payment processing and tax invoicing.',
        ],
      },
      {
        id: 'optional-subprocessors',
        heading: '2. Tenant-Configured Optional Integrations',
        paragraphs: [
          'Additional channels process data only when explicitly activated by a Tenant Administrator inside Workspace Settings:',
        ],
        bullets: [
          'Meta WhatsApp Business Cloud API: Activated only when WhatsApp ESS Bot is configured by the tenant.',
          'Customer-Configured SMTP / Google Workspace / Microsoft 365: Transactional payslip, onboarding, and notification emails routed through tenant mail credentials.',
          'Zoom / WebRTC Relay: Video interview and team meeting links when enabled by the workspace.',
        ],
      },
    ],
  },
  {
    slug: 'acceptable-use',
    title: 'Acceptable Use Policy',
    shortTitle: 'Acceptable Use',
    badge: 'Platform Integrity',
    effectiveDate: 'October 1, 2026',
    lastUpdated: 'November 2026',
    summary:
      'Rules that protect every tenant’s availability, security, and legal compliance across MasterHRMS cloud clusters and APIs.',
    sections: [
      {
        id: 'prohibited-activities',
        heading: '1. Prohibited Conduct',
        paragraphs: [
          'Users and organizations accessing MasterHRMS agree not to misuse the platform, APIs, or shared cloud resources:',
        ],
        bullets: [
          'No unauthorized penetration testing, vulnerability scanning, credential stuffing, or attempts to probe cross-tenant boundaries without prior written authorization.',
          'No uploading of malware, deceptive phishing content, unlawful surveillance material, or fraudulent statutory filings.',
          'No abusive automated scraping or circumventing API rate limits, Cloudflare Turnstile controls, or seat/entitlement checks.',
          'No sharing of administrator credentials across unauthorized external parties.',
        ],
      },
      {
        id: 'enforcement',
        heading: '2. Enforcement & Responsible Security Research',
        paragraphs: [
          'MasterHRMS may temporarily suspend offending API tokens or accounts exhibiting active abuse to protect cluster stability for all tenants. Good-faith security researchers reporting vulnerabilities responsibly via security@masterhrms.com are welcomed under our Security Center disclosure policy.',
        ],
      },
    ],
  },
  {
    slug: 'grievance-compliance',
    title: 'Grievance Redressal & India Statutory Officer',
    shortTitle: 'Grievance & Compliance',
    badge: 'IT Rules & DPDP Contact',
    effectiveDate: 'October 1, 2026',
    lastUpdated: 'November 2026',
    summary:
      'Published Grievance Officer contact details and escalation process pursuant to India’s Information Technology Act, 2000 (Intermediary/SPDI Rules) and DPDP Act, 2023.',
    sections: [
      {
        id: 'grievance-officer',
        heading: '1. Designated Grievance & Data Protection Officer',
        paragraphs: [
          'In accordance with the Information Technology Act, 2000 and India’s Digital Personal Data Protection (DPDP) Act, 2023, any privacy grievance, security concern, or legal notice concerning MasterHRMS may be addressed to:',
        ],
        bullets: [
          'Designation: Grievance & Data Protection Officer — MasterHRMS (Webfamily Tech Solutions)',
          'Privacy & Grievance Email: privacy@masterhrms.com',
          'Security & Responsible Disclosure Email: security@masterhrms.com',
          'Support & Compliance Desk: support@masterhrms.com',
        ],
      },
      {
        id: 'resolution-sla',
        heading: '2. Acknowledgement & Resolution Timeline',
        paragraphs: [
          'All valid written grievances are acknowledged within 48 business hours with a tracking reference ID and resolved expeditiously within 15 to 30 calendar days depending on statutory verification requirements.',
          'Note for Employees: If your inquiry relates to salary calculations, attendance regularization, or personal HR records held inside your employer’s MasterHRMS tenant, please submit a request to your company’s HR Administrator first, as your employer is the Data Fiduciary for employment records.',
        ],
      },
    ],
  },
];

export function resolveLegalDocument(rawSlug: string): LegalDocumentSpec | null {
  const normalized = LEGAL_SLUG_ALIASES[rawSlug] || rawSlug;
  return LEGAL_DOCUMENTS.find((doc) => doc.slug === normalized) || null;
}
