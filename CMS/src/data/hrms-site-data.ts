export interface HrmsModuleSpec {
  slug: string;
  name: string;
  shortName: string;
  badge: string;
  tagline: string;
  summary: string;
  workspaceRoute: string;
  metrics: { label: string; value: string }[];
  capabilities: { title: string; detail: string }[];
  highlights: string[];
  relatedAddons: string[];
}

export interface HrmsAddonSpec {
  slug: string;
  name: string;
  tier: 'Popular Add-on' | 'Growth Suite' | 'Enterprise Suite' | 'Business Suite';
  category: 'Core HR' | 'Payroll & Benefits' | 'Attendance & Plant' | 'Compliance' | 'Talent & AI' | 'ERP & Integrations';
  summary: string;
  icon: string;
  workspaceRoute: string;
  highlights: string[];
}

export interface HrmsIndustrySpec {
  slug: string;
  name: string;
  badge: string;
  headline: string;
  summary: string;
  challenges: string[];
  solutions: { title: string; description: string }[];
  recommendedModules: string[];
  recommendedAddons: string[];
  metrics: { value: string; label: string }[];
}

export interface HrmsRoleSpec {
  slug: string;
  roleTitle: string;
  badge: string;
  headline: string;
  summary: string;
  painPoints: string[];
  outcomes: { title: string; detail: string }[];
  metrics: { value: string; label: string }[];
  keyCapabilities: string[];
}

export interface HrmsCompetitorSpec {
  slug: string;
  name: string;
  headline: string;
  summary: string;
  whySwitch: string[];
  rows: { feature: string; masterhrms: string; competitor: string }[];
}

export const HRMS_MODULES: HrmsModuleSpec[] = [
  {
    slug: 'core-hr',
    name: 'Core HR & Organization Structure',
    shortName: 'Core HR',
    badge: 'Core HRIS',
    tagline: 'Single source of truth for every employee, branch, document, and approval.',
    summary:
      'Manage multi-branch hierarchies, interactive organization trees, 5-step digital onboarding wizards, digital contracts, branded certificates, and role-based HR approvals from one unified workspace.',
    workspaceRoute: '/hr/employees',
    metrics: [
      { value: '5-Step', label: 'Guided Employee Onboarding' },
      { value: '100%', label: 'Multi-Branch & Tenant Isolation' },
      { value: 'Zero', label: 'Spreadsheet Master Drift' },
    ],
    capabilities: [
      { title: 'Employee Master & Lifecycle', detail: 'Track personal, statutory, banking, probation, promotions, transfers, awards, warnings, and exit records.' },
      { title: 'Multi-Branch Org Tree', detail: 'Configure branches, departments, designations, reporting managers, and visual organization charts.' },
      { title: 'Digital Contracts & Acknowledgements', detail: 'Generate offer letters, appointment letters, HR policies, and verifiable digital acknowledgements.' },
      { title: 'Certificate Branding & QR Verification', detail: 'Issue tamper-evident experience, relieving, and training certificates verifiable via public QR codes.' },
    ],
    highlights: [
      'Employee Master & bulk Excel import with automated credential provisioning',
      'Interactive Org Tree & Manager Change workflows',
      'Digital Document Vault, Contract Templates & Expiry Alerts',
      'Enterprise Asset Tracking, Depreciation & QR Handover Sheets',
    ],
    relatedAddons: ['exit-intelligence', 'workforce-planning', 'custom-fields'],
  },
  {
    slug: 'payroll-compliance',
    name: 'Payroll & India Statutory Compliance',
    shortName: 'Payroll & Compliance',
    badge: 'India Statutory Core',
    tagline: 'Zero-error payroll runs built natively for India’s 4 Labour Codes and statutory filings.',
    summary:
      'Automate CTC structures, monthly pay runs, Old vs New IT regime declarations, EPF ECR, ESIC, Professional Tax, LWF, TDS Form 24Q/Form 16, arrears, loans, reimbursements, and statutory registers.',
    workspaceRoute: '/hr/payroll/dashboard',
    metrics: [
      { value: '99.98%', label: 'Statutory Calculation Accuracy' },
      { value: '70%', label: 'Faster Monthly Pay Runs' },
      { value: '4 Codes', label: 'India Labour Codes Ready' },
    ],
    capabilities: [
      { title: 'Automated Pay Runs & Payslips', detail: 'Compute attendance-linked earnings, overtime, LOP, arrears, and publish branded PDF payslips in one click.' },
      { title: 'India Statutory Engine (India Statutory Core)', detail: 'Built-in EPF, ESIC, PT, LWF, Gratuity, FTE Appointment Letters, and Form 16 / Statutory Registers.' },
      { title: 'Tax Declarations & Reimbursements', detail: 'Self-service IT proof submission, Old vs New tax regime comparison, employee loans, and expense payouts.' },
      { title: 'Compensation, EWA & Benefits', detail: 'Run annual increment cycles, Earned Wage Access (EWA), GMC/GPA/GTL insurance, NPS, and ESOP tracking.' },
    ],
    highlights: [
      'Configurable CTC & Salary Components with automated pro-rata math',
      'EPF ECR, ESIC, PT, TDS Form 24Q/16 & Labour Code Registers',
      'TallyPrime XML Bridge & Bank H2H Payout Files',
      'Earned Wage Access (EWA) & Compensation Increment Planning',
    ],
    relatedAddons: ['compensation-planning', 'earned-wage-access', 'benefits-admin', 'enterprise-integrations'],
  },
  {
    slug: 'attendance-biometric',
    name: 'Attendance, Shifts & Biometric Sync',
    shortName: 'Attendance & Biometric',
    badge: 'Time & Workforce',
    tagline: 'Capture every shift from office biometrics, GPS geo-fence, selfie kiosk, and remote punches.',
    summary:
      'Unify ZKTeco/eSSL biometric terminals via our Desktop Device Manager with mobile selfie/face-match attendance, GPS geo-fencing, multi-shift rosters, shift swaps, overtime rules, and regularization workflows.',
    workspaceRoute: '/hr/attendance/records',
    metrics: [
      { value: 'Real-Time', label: 'Biometric & Geo-Fence Sync' },
      { value: '24x7', label: 'Rotational Shift Rostering' },
      { value: '6 Langs', label: 'Shop-Floor Kiosk & Worker Mode' },
    ],
    capabilities: [
      { title: 'Desktop Biometric Cloud Sync', detail: 'Sync ZKTeco, eSSL, and ADMS terminals directly to cloud attendance using MasterHRMS Device Manager.' },
      { title: 'Smart Selfie, Face-Match & Field GPS', detail: 'Verify remote and field-force check-ins with liveness selfie capture, geofence radius checks, and beat tracking.' },
      { title: 'Shop-Floor Tablet Kiosk Mode', detail: 'Deploy shared tablet kiosks for factories and retail outlets with instant worker verification.' },
      { title: 'Shifts, Overtime & Regularizations', detail: 'Bulk-assign rotational shifts, manage swap approvals, compute OT multipliers, and lock payroll timesheets.' },
    ],
    highlights: [
      'Direct ZKTeco / eSSL Biometric Device Manager (Windows & Cross-Platform)',
      'Smart Selfie + GPS Geo-Fence + Shop-Floor Kiosk Attendance',
      'Rotational Shift Rosters, Shift Swaps, WFH & Overtime Rules',
      'Plant Operations: Visitor Gate Pass, Canteen Subsidy & PPE Tracking',
    ],
    relatedAddons: ['smart-attendance', 'biometric-sync', 'plant-operations', 'vernacular-kiosk'],
  },
  {
    slug: 'leave-management',
    name: 'Leave Management & Sandwich Rules',
    shortName: 'Leave Management',
    badge: 'Policy Engine',
    tagline: 'Precision leave policies, automated Sandwich Rule math, and an immutable balance ledger.',
    summary:
      'Configure unlimited leave types, accrual cycles, carry-forward caps, holiday calendars, comp-off, leave encashment, and an audited balance ledger synced directly with monthly payroll.',
    workspaceRoute: '/hr/leave/applications',
    metrics: [
      { value: '100%', label: 'Immutable Balance Ledger' },
      { value: 'Auto', label: 'Sandwich Rule & Holiday Detection' },
      { value: '1-Click', label: 'Multi-Level Manager Approvals' },
    ],
    capabilities: [
      { title: 'Sandwich Rule Dry-Run Engine', detail: 'Automatically evaluates intervening weekends and branch holidays before submission so employees see exact debits.' },
      { title: 'Immutable Credit/Debit Ledger', detail: 'Every accrual, approval, cancellation, comp-off, and encashment posts an auditable transaction entry.' },
      { title: 'Team Availability Matrix', detail: 'Approve or reject requests inside a calendar matrix showing department coverage and overlap warnings.' },
      { title: 'Encashment & Comp-Off Workflows', detail: 'Automate year-end carry-forward, paid leave encashment, and holiday overtime comp-off grants.' },
    ],
    highlights: [
      'Configurable Leave Types, Accruals, Probation Restrictions & Carry-Forward',
      'Built-in Sandwich Rule Engine & Multi-Branch Holiday Calendars',
      'Overlap Validation, Self-Withdrawal & Audit Trail',
      'Direct LOP & Leave Encashment Sync with Payroll Runs',
    ],
    relatedAddons: ['whatsapp-ess-bot', 'smart-reports'],
  },
  {
    slug: 'recruitment-onboarding',
    name: 'Recruitment ATS, Pre-boarding & India KYC/BGV',
    shortName: 'Recruitment & ATS',
    badge: 'Talent Acquisition',
    tagline: 'From manpower requisition and SEO career portal to KYC-verified day-one onboarding.',
    summary:
      'Streamline high-volume hiring with branded career pages, Kanban candidate pipelines, interview rounds & scorecards, offer templates, campus hiring, referrals, and candidate pre-boarding portals with India KYC/BGV.',
    workspaceRoute: '/hr/recruitment/dashboard',
    metrics: [
      { value: '36', label: 'Dedicated Recruitment Workflows' },
      { value: '2x', label: 'Faster Offer-to-Joining Conversion' },
      { value: '100%', label: 'Digital Pre-boarding & KYC' },
    ],
    capabilities: [
      { title: 'Workforce Planning & Job Postings', detail: 'Approve budgeted headcount requisitions and publish SEO-optimized roles to your branded careers site.' },
      { title: 'Kanban Pipeline & Scorecards', detail: 'Move candidates across multi-round interviews, collect structured panel scorecards, and track assessments.' },
      { title: 'Pre-boarding Portal & India KYC/BGV', detail: 'Send tokenized pre-boarding links for PAN/Aadhaar/UAN verification, document uploads, and offer acceptance.' },
      { title: 'One-Click Employee Conversion', detail: 'Convert accepted candidates straight into Employee Master records with onboarding checklists and assets.' },
    ],
    highlights: [
      'SEO-Ready Public Career Portal (`/careers`) & Campus/Referral Hiring',
      'Structured Interview Rounds, Assessments & Offer Templates',
      'Tokenized Candidate Pre-boarding Portal & India KYC / BGV',
      'Automated Day-One Onboarding Checklists & Document Collection',
    ],
    relatedAddons: ['preboarding-bgv', 'workforce-planning'],
  },
  {
    slug: 'performance-okrs',
    name: 'Performance, 360° Appraisals, OKRs & Talent',
    shortName: 'Performance & OKRs',
    badge: 'Talent & Growth',
    tagline: 'Align goals, run calibrated appraisal cycles, and build leadership benches.',
    summary:
      'Connect company OKRs to individual goals, run multi-rater 360° appraisal cycles with 9-Box calibration, deliver continuous feedback, manage PIPs, and map organization-wide skills & succession readiness.',
    workspaceRoute: '/hr/performance/appraisals',
    metrics: [
      { value: '360°', label: 'Self, Manager & Peer Reviews' },
      { value: '9-Box', label: 'Calibration & Talent Grid' },
      { value: 'LMS', label: 'Native Training & Certifications' },
    ],
    capabilities: [
      { title: 'Appraisal Cycles & 9-Box Grid', detail: 'Configure weighted KRAs, competency rubrics, bell-curve normalization, and increment cycle handoffs.' },
      { title: 'OKRs, Goals & Continuous Feedback', detail: 'Cascade quarterly objectives, track milestone progress, and run structured 1:1 check-ins and PIPs.' },
      { title: 'Succession Planning & Skills Matrix', detail: 'Map critical roles, identify ready-now successors, and close team competency gaps via LMS courses.' },
      { title: 'Native LMS & Training Sessions', detail: 'Assign mandatory safety, POSH, and technical courses with quizzes, attendance, and completion analytics.' },
    ],
    highlights: [
      'Configurable Appraisal Cycles, 360° Reviews & 9-Box Calibration',
      'Company-to-Individual OKRs, Continuous Feedback & PIP Management',
      'Succession Planning, Skills Matrix & Native LMS Training',
      'Direct Appraisal Rating Integration with Compensation Increment Cycles',
    ],
    relatedAddons: ['appraisal-cycles', 'succession-skills', 'okr-performance', 'learning-lms'],
  },
  {
    slug: 'employee-self-service',
    name: 'Employee Self-Service, WhatsApp Bot & Vernacular Mode',
    shortName: 'Employee Self-Service',
    badge: 'Employee Self-Service',
    tagline: 'Empower white-collar and shop-floor teams alike — on web, mobile, and WhatsApp.',
    summary:
      'Give every employee a dedicated Employee Self-Service portal for payslips, tax, attendance, leaves, helpdesk, chat, and tasks — extended with a WhatsApp Self-Service Bot and 6-Indian-language Vernacular Worker Mode.',
    workspaceRoute: '/me/dashboard',
    metrics: [
      { value: '100', label: 'Dedicated Employee Self-Service Views' },
      { value: '6 Langs', label: 'Hindi, Tamil, Telugu, Kannada, Marathi, Bengali' },
      { value: 'WhatsApp', label: 'Instant Payslip & Leave Bot' },
    ],
    capabilities: [
      { title: 'Complete Employee Self-Service Portal', detail: 'Access payslips, Form 16, leave ledger, shift schedules, appraisals, documents, assets, and helpdesk tickets.' },
      { title: 'WhatsApp ESS Bot & Approvals', detail: 'Employees request leaves, download payslips, or check balances via WhatsApp; managers approve in one tap.' },
      { title: 'Blue-Collar Vernacular Worker Mode', detail: 'Simplified high-contrast interface in 6 Indian regional languages built for factory and field teams.' },
      { title: 'Built-in Chat, Calls, Todo & Engagement', detail: 'Real-time team chat, audio/video meetings, Kanban/Gantt tasks, eNPS pulse surveys, peer kudos, and POSH reporting.' },
    ],
    highlights: [
      'Dedicated Employee Self-Service Portal with strict employee data isolation',
      'WhatsApp Self-Service Bot for Payslips, Leave & Manager Approvals',
      'Vernacular Worker Mode in 6 Indian Regional Languages',
      'Built-in Team Chat, Calls, Todo/Gantt, Helpdesk & Peer Kudos',
    ],
    relatedAddons: ['whatsapp-ess-bot', 'vernacular-kiosk', 'engagement-suite', 'posh-compliance'],
  },
  {
    slug: 'people-analytics-ai',
    name: 'People Analytics, Smart Reports & Predictive AI',
    shortName: 'Analytics & AI',
    badge: 'Executive Intelligence',
    tagline: 'Turn live HR, attendance, and payroll data into executive decisions and retention forecasts.',
    summary:
      'Monitor live headcount, attrition, payroll burn, recruitment velocity, statutory compliance, and predictive flight-risk scoring across branches and departments with customizable executive reports.',
    workspaceRoute: '/hr/analytics/people-ai',
    metrics: [
      { value: '10+', label: 'Built-In Statutory & HR Reports' },
      { value: 'AI', label: 'Predictive Flight-Risk & Copilot' },
      { value: '100%', label: 'Audit-Logged Governance' },
    ],
    capabilities: [
      { title: 'Live Functional Dashboards', detail: 'Real-time HR, Payroll, Recruitment, Asset, and Executive BI dashboards with instant drill-downs.' },
      { title: 'Predictive Flight-Risk & AI Copilot', detail: 'Surface attrition risk signals, overtime anomalies, and natural-language HR policy assistance.' },
      { title: 'Statutory & Custom Report Builder', detail: 'Export headcount, attrition, attendance, leave, payroll, and statutory filings to Excel/PDF.' },
      { title: 'Complete Security & Activity Audit Trail', detail: 'Track every salary edit, role change, approval, and document download with immutable timestamps.' },
    ],
    highlights: [
      'Live HR, Payroll, Recruitment & Executive Smart Dashboards',
      'Predictive Flight-Risk Scoring & AI HR/Document Copilot',
      '10+ Pre-built HR/Statutory Reports + Custom Report Exports',
      'Immutable Activity & Security Audit Logs for Enterprise Governance',
    ],
    relatedAddons: ['people-analytics-ai', 'smart-dashboard', 'smart-reports', 'ai-business-advisor'],
  },
];

export const HRMS_ADDONS: HrmsAddonSpec[] = [
  {
    slug: 'appraisal-cycles',
    name: 'Appraisal Cycles & 9-Box Grid',
    tier: 'Popular Add-on',
    category: 'Talent & AI',
    summary: 'End-to-end 360° appraisal cycles, weighted KRAs, calibration bell curves, continuous feedback, and 9-box talent grids.',
    icon: '/addons-icons/PerformanceManagement.png',
    workspaceRoute: '/hr/performance/appraisals',
    highlights: ['Self, Manager & 360° Peer Reviews', '9-Box Potential vs Performance Grid', 'Bell-Curve Calibration & Sign-Off'],
  },
  {
    slug: 'compensation-planning',
    name: 'Compensation & Increment Planning',
    tier: 'Popular Add-on',
    category: 'Payroll & Benefits',
    summary: 'Budgeted merit matrices, department increment pools, pro-rata arrears calculation, and bulk revision letters.',
    icon: '/addons-icons/BudgetPlanner.png',
    workspaceRoute: '/hr/payroll/compensation',
    highlights: ['Merit Matrix Linked to Appraisal Ratings', 'Automated Retroactive Arrears', 'Branded Revision Letters in ESS'],
  },
  {
    slug: 'preboarding-bgv',
    name: 'Pre-boarding & India KYC / BGV',
    tier: 'Popular Add-on',
    category: 'Core HR',
    summary: 'Tokenized candidate pre-boarding portal for offer acceptance, PAN/Aadhaar/UAN KYC uploads, and BGV tracking before day one.',
    icon: '/addons-icons/RecruitmentATS.png',
    workspaceRoute: '/hr/recruitment/preboarding',
    highlights: ['Zero-Login Candidate Preboarding Link', 'India PAN, Aadhaar & UAN Verification', 'Automated Drop-Off Alerts'],
  },
  {
    slug: 'smart-attendance',
    name: 'Smart Attendance & Shop-Floor Kiosk',
    tier: 'Popular Add-on',
    category: 'Attendance & Plant',
    summary: 'Selfie face-match check-in, GPS geo-fenced field-force attendance, and shared tablet kiosk mode for factory gates.',
    icon: '/addons-icons/BiometricAttendance.png',
    workspaceRoute: '/hr/attendance/smart',
    highlights: ['Liveness Selfie & Face Verification', 'GPS Geo-Fence & Field Visit Logs', 'Shared Tablet Shop-Floor Kiosk'],
  },
  {
    slug: 'whatsapp-ess-bot',
    name: 'WhatsApp Self-Service Bot (ESS)',
    tier: 'Popular Add-on',
    category: 'Core HR',
    summary: 'Conversational WhatsApp bot for employees to fetch payslips, check leave balances, apply leave, and trigger manager approvals.',
    icon: '/addons-icons/WhatsAppChat.png',
    workspaceRoute: '/hr/communications/whatsapp-bot',
    highlights: ['Instant PDF Payslip Delivery on WhatsApp', 'One-Tap Manager Leave Approvals', 'Zero App Download Required'],
  },
  {
    slug: 'engagement-suite',
    name: 'Employee Engagement Suite (eNPS & Kudos)',
    tier: 'Growth Suite',
    category: 'Talent & AI',
    summary: 'Anonymous eNPS pulse surveys, company social wall, peer-to-peer kudos recognition, and milestone celebrations.',
    icon: '/addons-icons/Feedback.png',
    workspaceRoute: '/hr/engagement',
    highlights: ['Automated eNPS & Pulse Surveys', 'Peer Kudos & Recognition Badges', 'Department Sentiment Heatmaps'],
  },
  {
    slug: 'benefits-admin',
    name: 'Benefits Admin (GMC/GPA/GTL, NPS & ESOP)',
    tier: 'Growth Suite',
    category: 'Payroll & Benefits',
    summary: 'Flexible benefit enrollments, family medical insurance (GMC/GPA/GTL), corporate NPS deductions, and ESOP vesting schedules.',
    icon: '/addons-icons/FinancialGoal.png',
    workspaceRoute: '/hr/benefits',
    highlights: ['Dependent GMC/GPA/GTL Enrollment', 'Corporate NPS Tax Deduction Sync', 'ESOP Grant & Vesting Tracker'],
  },
  {
    slug: 'posh-compliance',
    name: 'POSH / ICC & Statutory Calendar',
    tier: 'Growth Suite',
    category: 'Compliance',
    summary: 'Confidential POSH complaint intake, Internal Complaints Committee (ICC) case tracking, and India statutory filing deadline calendar.',
    icon: '/addons-icons/NoticeBoard.png',
    workspaceRoute: '/hr/compliance/posh-calendar',
    highlights: ['Confidential ICC Case Workflow', 'Annual POSH Statutory Return Ready', 'Monthly PF/ESI/PT/TDS Due-Date Alerts'],
  },
  {
    slug: 'workforce-planning',
    name: 'Workforce Planning & Position Control',
    tier: 'Growth Suite',
    category: 'Core HR',
    summary: 'Departmental headcount budgeting, position IDs, manpower requisitions, and salary-band approval gates before hiring.',
    icon: '/addons-icons/Planning.png',
    workspaceRoute: '/hr/workforce-planning',
    highlights: ['Approved Position & Budget Guardrails', 'Multi-Stage Requisition Sign-Off', 'Vacancy vs Budget Forecasting'],
  },
  {
    slug: 'exit-intelligence',
    name: 'Exit 2.0, Buyout & Alumni Network',
    tier: 'Growth Suite',
    category: 'Core HR',
    summary: 'Structured exit interviews, notice-period buyout calculations, departmental clearance checklists, F&F settlement, and alumni portal.',
    icon: '/addons-icons/ContractTemplate.png',
    workspaceRoute: '/hr/lifecycle/exit-intelligence',
    highlights: ['Notice Period Buyout & Recovery Math', 'IT/Admin/Finance Clearance Workflow', 'Alumni Re-Hire & Document Access'],
  },
  {
    slug: 'clra-management',
    name: 'Contract Labour (CLRA) Management',
    tier: 'Growth Suite',
    category: 'Compliance',
    summary: 'Contractor licensing, vendor worker rosters, wage verification, Form XIII/Register of Contractors, and principal-employer compliance.',
    icon: '/addons-icons/TeamWorkload.png',
    workspaceRoute: '/hr/compliance/clra',
    highlights: ['Contractor License & Validity Tracking', 'Contract Worker Attendance & Wage Audits', 'Principal Employer CLRA Registers'],
  },
  {
    slug: 'succession-skills',
    name: 'Succession Planning & Skills Matrix',
    tier: 'Enterprise Suite',
    category: 'Talent & AI',
    summary: 'Critical role bench strength, readiness horizons, skill proficiency matrices, and internal career mobility pathways.',
    icon: '/addons-icons/LearningLMS.png',
    workspaceRoute: '/hr/talent/succession-skills',
    highlights: ['Key-Role Successor Bench Mapping', 'Org-Wide Skills Gap Heatmaps', 'Employee Self-Service Career Pathing'],
  },
  {
    slug: 'earned-wage-access',
    name: 'Earned Wage Access (EWA)',
    tier: 'Enterprise Suite',
    category: 'Payroll & Benefits',
    summary: 'Let employees withdraw a configurable percentage of accrued mid-month salary with automatic payroll deduction reconciliation.',
    icon: '/addons-icons/GoogleWallet.png',
    workspaceRoute: '/hr/payroll/ewa',
    highlights: ['Accrued-Days Withdrawal Caps', 'Zero-Error Auto Recovery in Pay Run', 'Reduces Informal Salary Advances'],
  },
  {
    slug: 'people-analytics-ai',
    name: 'People Analytics & Predictive AI Copilot',
    tier: 'Enterprise Suite',
    category: 'Talent & AI',
    summary: 'AI-driven flight-risk prediction, attrition drivers, overtime/cost trend forecasting, and policy Q&A copilot.',
    icon: '/addons-icons/AIAssistant.png',
    workspaceRoute: '/hr/analytics/people-ai',
    highlights: ['Flight-Risk Scoring by Department', 'Anomaly Alerts on Payroll & OT', 'Natural-Language HR Policy Copilot'],
  },
  {
    slug: 'vernacular-kiosk',
    name: 'Blue-Collar Vernacular Mode (6 Languages)',
    tier: 'Enterprise Suite',
    category: 'Attendance & Plant',
    summary: 'Mobile and kiosk worker interface in Hindi, Tamil, Telugu, Kannada, Marathi, and Bengali for payslips, attendance, and leave.',
    icon: '/addons-icons/TrainingModule.png',
    workspaceRoute: '/me/vernacular',
    highlights: ['6 Indian Regional Languages Built-In', 'High-Contrast Simplified Worker UI', 'Audio-Friendly Payslip & Shift View'],
  },
  {
    slug: 'enterprise-integrations',
    name: 'Enterprise Integrations Hub (Bank H2H & Tally)',
    tier: 'Enterprise Suite',
    category: 'ERP & Integrations',
    summary: 'Bank Host-to-Host salary transfer files, TallyPrime XML accounting vouchers, Zoho sync, and Enterprise SAML SSO / SCIM provisioning.',
    icon: '/addons-icons/Webhook.png',
    workspaceRoute: '/hr/integrations/enterprise',
    highlights: ['HDFC/ICICI/Axis/SBI Bank H2H Payouts', 'TallyPrime XML Payroll Journals', 'Enterprise SAML SSO & SCIM Sync'],
  },
  {
    slug: 'plant-operations',
    name: 'Plant Operations (Gate, Canteen & PPE)',
    tier: 'Enterprise Suite',
    category: 'Attendance & Plant',
    summary: 'Factory visitor gate passes, subsidized canteen meal tracking synced with payroll deductions, and PPE/uniform issue lifecycles.',
    icon: '/addons-icons/Assets.png',
    workspaceRoute: '/hr/plant-operations',
    highlights: ['Digital Visitor & Contractor Gate Pass', 'Canteen Meal Coupons & Payroll Sync', 'PPE & Safety Uniform Issuance Logs'],
  },
  {
    slug: 'biometric-sync',
    name: 'Biometric Device Cloud Sync',
    tier: 'Business Suite',
    category: 'Attendance & Plant',
    summary: 'Real-time desktop & cloud bridge connecting ZKTeco, eSSL, and BioTime terminals directly to MasterHRMS attendance logs.',
    icon: '/addons-icons/BiometricAttendance.png',
    workspaceRoute: '/tenant/biometric-sync',
    highlights: ['Windows & Cross-Platform Device Manager', 'Automatic Punch De-Duplication', 'Multi-Plant Device Health Monitoring'],
  },
  {
    slug: 'erp-commerce-suite',
    name: 'Extended ERP, CRM, Accounting & POS Suite',
    tier: 'Business Suite',
    category: 'ERP & Integrations',
    summary: 'Optional modular add-ons for Accounting, Invoicing, Inventory, Procurement, POS Register, CRM, Projects, and Strategic Planning.',
    icon: '/addons-icons/DoubleEntryAccounting.png',
    workspaceRoute: '/tenant/addon',
    highlights: ['Unified HR + Finance + Operations Data', 'Enable Only What Each Tenant Needs', 'Per-Tenant Entitlement & Role Gating'],
  },
];

export const HRMS_INDUSTRIES: HrmsIndustrySpec[] = [
  {
    slug: 'it-software',
    name: 'IT & Software Services',
    badge: 'Technology & SaaS',
    headline: 'Built for hybrid engineering teams, rapid hiring, and continuous performance.',
    summary:
      'Replace fragmented ATS, OKR, payroll, and asset spreadsheets with one high-velocity workspace covering hybrid attendance, pre-boarding KYC, 360° appraisals, ESOP tracking, and IT asset lifecycles.',
    challenges: [
      'Managing remote, hybrid, and multi-city shift policies alongside project timesheets',
      'High candidate drop-off between offer release and day-one joining',
      'Disconnected OKR reviews, merit increment cycles, and IT laptop/asset handovers',
    ],
    solutions: [
      { title: 'Remote & Hybrid Attendance', description: 'Web/mobile check-in, WFH approvals, regularization workflows, and project timesheets.' },
      { title: 'Pre-boarding & India KYC/BGV', description: 'Engage offered engineers immediately with digital KYC, BGV verification, and automated IT provisioning.' },
      { title: 'OKRs, 360° Appraisals & ESOPs', description: 'Run calibrated appraisal cycles, 9-box grids, compensation revisions, and ESOP vesting.' },
      { title: 'IT Asset & Exit 2.0 Automation', description: 'QR-tagged laptop allocation, depreciation logs, and automated exit clearance + instant session revocation.' },
    ],
    recommendedModules: ['core-hr', 'payroll-compliance', 'recruitment-onboarding', 'performance-okrs'],
    recommendedAddons: ['preboarding-bgv', 'appraisal-cycles', 'compensation-planning', 'benefits-admin'],
    metrics: [
      { value: '45%', label: 'Lower Offer Drop-Off' },
      { value: '100%', label: 'Automated Asset Clearance' },
      { value: '1-Click', label: 'Form 16 & Old/New Tax Regime' },
    ],
  },
  {
    slug: 'manufacturing',
    name: 'Manufacturing & Plant Operations',
    badge: 'Factories & Shop-Floor',
    headline: 'Shop-floor biometrics, multi-shift OT, CLRA compliance, and vernacular ESS — unified.',
    summary:
      'Purpose-built for multi-plant Indian manufacturers managing rotational shifts, ZKTeco/eSSL biometrics, contract labour (CLRA), canteen subsidies, PPE issuance, and 6-language worker self-service.',
    challenges: [
      'Reconciling biometric punches across 3 rotational shifts, night allowances, and Factories Act overtime',
      'Tracking contractor licenses, principal-employer CLRA registers, and visitor/canteen/PPE controls',
      'Zero adoption of English-only HR portals among blue-collar plant workers',
    ],
    solutions: [
      { title: 'Biometric Sync & Shop-Floor Kiosk', description: 'Direct ZKTeco/eSSL device sync plus shared tablet face-match kiosks at every factory gate.' },
      { title: 'Plant Operations Suite', description: 'Manage visitor gate passes, subsidized canteen meals synced to payroll, and PPE/uniform lifecycles.' },
      { title: 'Contract Labour (CLRA) & India Statutory Core', description: 'Maintain contractor licenses, worker rosters, FTE appointment letters, and statutory wage registers.' },
      { title: 'Vernacular 6-Language & WhatsApp ESS', description: 'Let operators view payslips, shifts, and leave balances in Hindi, Tamil, Telugu, Kannada, Marathi, or Bengali.' },
    ],
    recommendedModules: ['attendance-biometric', 'payroll-compliance', 'employee-self-service', 'core-hr'],
    recommendedAddons: ['biometric-sync', 'plant-operations', 'clra-management', 'vernacular-kiosk'],
    metrics: [
      { value: '68%', label: 'Faster Multi-Plant Payroll' },
      { value: '6 Langs', label: 'Regional Worker Mode' },
      { value: '100%', label: 'CLRA & Factories Act Ready' },
    ],
  },
  {
    slug: 'retail-multi-outlet',
    name: 'Retail & Multi-Outlet POS',
    badge: 'Multi-Store Operations',
    headline: 'Manage store rosters, geo-fenced attendance, incentives, and optional POS from HQ.',
    summary:
      'Keep every retail outlet staffed and compliant with branch-wise shift swaps, GPS selfie check-ins, seasonal hiring, sales incentive payroll, and modular POS/Inventory add-ons.',
    challenges: [
      'Buddy punching and unverified check-ins across dozens of dispersed retail outlets',
      'Frequent shift swaps, weekend rosters, and seasonal staff onboarding spikes',
      'Manual monthly reconciliation of store sales incentives into payroll',
    ],
    solutions: [
      { title: 'Geo-Fenced Selfie Attendance', description: 'Enforce store-radius GPS + face-match check-ins without expensive hardware at every outlet.' },
      { title: 'Store Shift Rosters & Swaps', description: 'Bulk-assign store schedules and let store managers approve shift swaps in real time.' },
      { title: 'Incentive & EWA-Enabled Payroll', description: 'Auto-credit store incentives and offer Earned Wage Access (EWA) to cut frontline attrition.' },
      { title: 'Unified ERP & POS Extension', description: 'Optionally unlock multi-outlet POS, Inventory, and Storefront inside the same workspace.' },
    ],
    recommendedModules: ['attendance-biometric', 'payroll-compliance', 'employee-self-service', 'recruitment-onboarding'],
    recommendedAddons: ['smart-attendance', 'earned-wage-access', 'whatsapp-ess-bot', 'erp-commerce-suite'],
    metrics: [
      { value: 'Zero', label: 'Buddy Punching Leakage' },
      { value: '5 Min', label: 'Seasonal Staff Onboarding' },
      { value: 'Real-Time', label: 'Multi-Store Headcount View' },
    ],
  },
  {
    slug: 'healthcare',
    name: 'Healthcare & Hospitals',
    badge: '24x7 Clinical Teams',
    headline: 'Zero-gap 24x7 rosters, clinical credential alerts, and audit-ready hospital payroll.',
    summary:
      'Coordinate doctors, nurses, lab technicians, and support staff across 24x7 shifts while automating medical license expiry alerts, on-call allowances, mandatory safety training, and POSH compliance.',
    challenges: [
      'Scheduling continuous 24x7 ward rotations, night differentials, and on-call standby pay',
      'Tracking expiring medical council registrations, nursing licenses, and vaccination records',
      'Ensuring mandatory NABH/clinical training completion and ICC/POSH compliance',
    ],
    solutions: [
      { title: '24x7 Ward Rostering & Swaps', description: 'Manage rotating day/night/ICU shifts with overlap protection and instant manager approvals.' },
      { title: 'Document & License Expiry Alerts', description: 'Automated reminders before clinical licenses, certifications, or contracts expire.' },
      { title: 'Allowance & Shift-Differential Payroll', description: 'Automate night-shift, on-call, and overtime calculations with full EPF/ESIC/TDS accuracy.' },
      { title: 'Mandatory LMS & POSH Compliance', description: 'Assign clinical SOP courses with completion tracking and confidential POSH ICC workflows.' },
    ],
    recommendedModules: ['attendance-biometric', 'core-hr', 'payroll-compliance', 'performance-okrs'],
    recommendedAddons: ['smart-attendance', 'posh-compliance', 'biometric-sync', 'whatsapp-ess-bot'],
    metrics: [
      { value: '24x7', label: 'Zero-Gap Roster Coverage' },
      { value: '100%', label: 'Credential Expiry Visibility' },
      { value: 'Auto', label: 'Shift Differential Payroll' },
    ],
  },
  {
    slug: 'staffing-contract-labour',
    name: 'Staffing & Contract Labour (CLRA)',
    badge: 'Staffing & Outsourcing',
    headline: 'High-volume deployment, CLRA registers, attendance-linked client billing, and instant payroll.',
    summary:
      'Run staffing agencies and manpower firms end-to-end — from candidate sourcing and KYC/BGV to client-site deployment, CLRA compliance, payroll disbursement, and automated client billing.',
    challenges: [
      'Deploying hundreds of associates across multiple client sites with distinct wage rules',
      'Matching verified site attendance directly to client invoices and payroll runs',
      'Maintaining audit-proof CLRA registers, PF/ESIC challans, and principal-employer proof',
    ],
    solutions: [
      { title: 'CLRA Management Engine', description: 'Track contractor licenses, work orders, site allocations, and statutory compliance registers.' },
      { title: 'Client Billing & Payroll Sync', description: 'Generate client billing invoices directly from verified associate attendance.' },
      { title: 'Rapid Pre-boarding & Bulk Import', description: 'Bulk-import associates with automated KYC document collection and WhatsApp payslip delivery.' },
      { title: 'Field Geo-Fence & EWA Retention', description: 'Verify client-site presence via GPS selfie and reduce associate churn with Earned Wage Access.' },
    ],
    recommendedModules: ['recruitment-onboarding', 'payroll-compliance', 'attendance-biometric', 'core-hr'],
    recommendedAddons: ['clra-management', 'preboarding-bgv', 'whatsapp-ess-bot', 'earned-wage-access'],
    metrics: [
      { value: '3x', label: 'Faster Associate Deployment' },
      { value: '100%', label: 'Attendance-to-Billing Match' },
      { value: 'Zero', label: 'CLRA Compliance Gaps' },
    ],
  },
  {
    slug: 'bfsi-fintech',
    name: 'BFSI & Fintech',
    badge: 'Regulated Financial Services',
    headline: 'Bank-grade RBAC, 2FA, immutable audit trails, and strict compliance governance.',
    summary:
      'Meet rigorous RBI/SEBI/IRDAI internal control standards with granular role-based access, mandatory 2FA, instant termination session revocation, POSH & statutory calendars, and enterprise SSO/SCIM.',
    challenges: [
      'Preventing unauthorized colleague PII/salary visibility and lingering ex-employee sessions',
      'Producing complete audit trails for every salary revision, approval, and document view',
      'Enforcing branch-level KYC/BGV verification and regulatory certification renewals',
    ],
    solutions: [
      { title: 'Deny-by-Default RBAC & Instant Revocation', description: 'Strict workspace role permissions, mandatory 2FA/TOTP, and immediate device-session revocation upon exit.' },
      { title: 'Immutable Activity & Audit Logs', description: 'Full before/after audit records for payroll runs, approvals, and HR data updates.' },
      { title: 'POSH, Statutory Calendar & BGV', description: 'Automated statutory filing calendar, ICC case workflows, and pre-joining KYC/BGV verification.' },
      { title: 'Enterprise SSO/SCIM & Bank H2H', description: 'Integrate corporate identity providers and generate encrypted bank payout files.' },
    ],
    recommendedModules: ['core-hr', 'payroll-compliance', 'people-analytics-ai', 'performance-okrs'],
    recommendedAddons: ['posh-compliance', 'enterprise-integrations', 'preboarding-bgv', 'exit-intelligence'],
    metrics: [
      { value: '0ms', label: 'Session Revocation Delay on Exit' },
      { value: '100%', label: 'PII & Role Boundary Enforcement' },
      { value: 'DPDP', label: 'India Data Protection Aligned' },
    ],
  },
  {
    slug: 'logistics-field-force',
    name: 'Logistics & Field Force',
    badge: 'Distributed & On-Road Teams',
    headline: 'GPS field punches, trip expense claims, and WhatsApp self-service for mobile teams.',
    summary:
      'Connect drivers, delivery hubs, field technicians, and regional sales reps with GPS-verified selfie punches, travel/trip expense workflows, WhatsApp payslips, and vernacular worker screens.',
    challenges: [
      'Tracking attendance accurately for staff who start and end shifts on the road',
      'Processing high volumes of daily travel, fuel, and trip reimbursement claims',
      'Communicating schedules and payslips to non-desk employees without corporate email',
    ],
    solutions: [
      { title: 'Smart Field GPS & Selfie Punch', description: 'Capture geo-tagged check-ins, beat visits, and hub-wise attendance right from any smartphone.' },
      { title: 'Trips & Expense Reimbursements', description: 'Submit travel logs and receipts directly from the Employee Portal with manager approval into payroll.' },
      { title: 'WhatsApp Bot & 6-Language UI', description: 'Instant leave, attendance, and PDF payslip access over WhatsApp or regional-language Worker Mode.' },
      { title: 'Earned Wage Access (EWA)', description: 'Empower gig and frontline logistics teams with controlled mid-month wage withdrawals.' },
    ],
    recommendedModules: ['attendance-biometric', 'employee-self-service', 'payroll-compliance', 'core-hr'],
    recommendedAddons: ['smart-attendance', 'whatsapp-ess-bot', 'vernacular-kiosk', 'earned-wage-access'],
    metrics: [
      { value: '100%', label: 'GPS-Verified Field Check-Ins' },
      { value: '60%', label: 'Faster Trip Expense Settlement' },
      { value: 'Zero', label: 'Corporate Email Required' },
    ],
  },
  {
    slug: 'construction-infrastructure',
    name: 'Construction & Infrastructure',
    badge: 'Project Sites & EPC',
    headline: 'Site-wise workforce control, CLRA compliance, PPE tracking, and kiosk attendance.',
    summary:
      'Unify permanent engineers and multi-vendor contract crews across remote project sites with site-level branches, tablet kiosks, CLRA contractor registers, safety PPE issuance, and vernacular worker portals.',
    challenges: [
      'Managing changing project sites with mixed permanent staff and subcontractor crews',
      'Enforcing safety PPE issuance, gate passes, and statutory CLRA wage verification',
      'Running accurate site-wise manpower cost allocation and overtime payroll',
    ],
    solutions: [
      { title: 'Site-Wise Branches & Kiosk Attendance', description: 'Deploy rugged tablet face-match kiosks or GPS check-ins per active project site.' },
      { title: 'CLRA & Subcontractor Compliance', description: 'Track vendor licenses, muster rolls, and principal-employer statutory compliance effortlessly.' },
      { title: 'Plant & Site Ops (PPE + Gate Pass)', description: 'Log helmet/boot/harness PPE issuance, visitor passes, and site mess deductions.' },
      { title: 'Project Cost & Budget Reporting', description: 'Allocate payroll and overtime costs by branch/site and export TallyPrime XML vouchers.' },
    ],
    recommendedModules: ['attendance-biometric', 'payroll-compliance', 'core-hr', 'people-analytics-ai'],
    recommendedAddons: ['clra-management', 'plant-operations', 'smart-attendance', 'vernacular-kiosk'],
    metrics: [
      { value: '100%', label: 'Site Muster Roll Accuracy' },
      { value: 'Full', label: 'PPE & Gate Pass Audit Trail' },
      { value: '6 Langs', label: 'Worker-Friendly Kiosk UI' },
    ],
  },
  {
    slug: 'education',
    name: 'Education & Institutions',
    badge: 'Schools, Colleges & EdTech',
    headline: 'Academic calendars, faculty contracts, verifiable certificates, and effortless payroll.',
    summary:
      'Simplify HR for schools, universities, and EdTech groups with department hierarchies, academic-year leave & vacation rules, faculty appraisals, verifiable digital certificates, and compliant payroll.',
    challenges: [
      'Managing distinct leave calendars for teaching faculty vs administrative staff',
      'Issuing hundreds of branded appointment letters, experience certificates, and training badges',
      'Coordinating annual faculty appraisals, increments, and multi-campus payroll',
    ],
    solutions: [
      { title: 'Academic Leave & Holiday Policies', description: 'Configure separate vacation, casual, and duty-leave rules per campus and faculty cadre.' },
      { title: 'Certificate Designer & Public QR Verify', description: 'Design branded certificates and let employers/regulators verify authenticity at `/verify-certificate`.' },
      { title: 'Faculty Contracts & Appraisals', description: 'Automate contract renewal reminders, peer/student feedback inputs, and annual increments.' },
      { title: 'Campus Biometrics & Payroll', description: 'Sync campus biometric readers straight into PF, PT, TDS, and bank transfer files.' },
    ],
    recommendedModules: ['core-hr', 'leave-management', 'payroll-compliance', 'performance-okrs'],
    recommendedAddons: ['biometric-sync', 'appraisal-cycles', 'posh-compliance', 'smart-reports'],
    metrics: [
      { value: 'QR', label: 'Instant Certificate Verification' },
      { value: 'Multi', label: 'Campus & Cadre Policy Rules' },
      { value: '100%', label: 'Timely Contract Renewals' },
    ],
  },
  {
    slug: 'startups-smb',
    name: 'Startups & Growing SMBs',
    badge: '10 to 500 Employees',
    headline: 'Go live in days — one modern workspace that scales from your 10th to 1,000th hire.',
    summary:
      'Start with Core HR, Attendance, Leave, Payroll, Chat, and Todo on Starter Cloud — and activate Enterprise Add-ons or ERP modules only as your company grows.',
    challenges: [
      'Founders and small HR teams wasting 15+ hours monthly stitching spreadsheets and CA emails',
      'Paying for 5 disconnected subscriptions (HR, Payroll, ATS, Chat, Tasks, Helpdesk)',
      'Outgrowing basic payroll tools the moment headcount crosses 100+ employees',
    ],
    solutions: [
      { title: 'Self-Serve Multi-Tenant Onboarding', description: 'Launch your branded subdomain workspace with pre-seeded roles, leave types, and salary components.' },
      { title: 'Automated India Statutory Payroll', description: 'Run PF, ESIC, PT, TDS, and Form 16 without hiring an external payroll bureau.' },
      { title: 'Built-In Chat, Todo, Gantt & Helpdesk', description: 'Consolidate internal communication, task boards, and HR tickets in one login.' },
      { title: 'Pay-As-You-Grow Add-ons ', description: 'Switch on Appraisals, Pre-boarding, WhatsApp ESS, or Accounting anytime from App Marketplace.' },
    ],
    recommendedModules: ['core-hr', 'payroll-compliance', 'leave-management', 'employee-self-service'],
    recommendedAddons: ['whatsapp-ess-bot', 'preboarding-bgv', 'appraisal-cycles', 'erp-commerce-suite'],
    metrics: [
      { value: '15+ hrs', label: 'Saved Every Month' },
      { value: '1 Login', label: 'HR, Payroll, Chat & Tasks' },
      { value: '₹0', label: 'Hidden Implementation Overhead' },
    ],
  },
];

export const HRMS_ROLES: HrmsRoleSpec[] = [
  {
    slug: 'hr-leaders',
    roleTitle: 'For HR Leaders & CHROs',
    badge: 'People Strategy',
    headline: 'Lead culture, retention, and compliance — not repetitive spreadsheet admin.',
    summary:
      'Gain real-time visibility across headcount, attrition risk, hiring funnels, 9-box performance calibration, eNPS sentiment, POSH governance, and succession benches in one command center.',
    painPoints: [
      'Fragmented employee data across spreadsheets, ATS tools, and disconnected regional branches',
      'No early warning signals on high-performer attrition or manager bottlenecks',
      'Manual audit preparation for POSH, Labour Codes, and executive board decks',
    ],
    outcomes: [
      { title: 'Live Executive HR & AI Analytics', detail: 'Track headcount, attrition, flight-risk scores, and engagement eNPS in real time.' },
      { title: 'End-to-End Talent Lifecycle', detail: 'Connect workforce planning, ATS, KYC pre-boarding, 360° appraisals, LMS, and Exit 2.0.' },
      { title: 'Audit-Ready Compliance Governance', detail: 'Automated POSH/ICC workflows, policy acknowledgements, and immutable audit logs.' },
    ],
    metrics: [
      { value: '360°', label: 'People Visibility' },
      { value: '208', label: 'Integrated HR Screens' },
      { value: 'AI', label: 'Predictive Flight-Risk' },
    ],
    keyCapabilities: ['Executive HR Command Center', 'Predictive People Analytics', '360° Appraisals & 9-Box Grid', 'Employee Engagement & eNPS'],
  },
  {
    slug: 'payroll-finance',
    roleTitle: 'For Payroll & Finance Teams',
    badge: 'Finance & Statutory',
    headline: 'Close monthly payroll in hours with zero compliance surprises.',
    summary:
      'Eliminate manual attendance imports, formula errors, and statutory reconciliation headaches with attendance-linked pay runs, India 4 Labour Codes compliance, TallyPrime XML, and Bank H2H payouts.',
    painPoints: [
      'Last-minute LOP, overtime, sandwich leave, and reimbursement adjustments before payday',
      'Complex Old vs New IT tax proofs, arrears, loans, and statutory ECR/ESIC/PT/Form 24Q filings',
      'Re-keying monthly payroll journals manually into Tally or ERP ledgers',
    ],
    outcomes: [
      { title: 'Attendance-to-Payroll Lock', detail: 'Verified biometric, leave, OT, and reimbursement inputs flow straight into payroll calculations.' },
      { title: 'Complete India Statutory Pack', detail: 'Generate EPF ECR, ESIC, PT, LWF, Form 16, and Labour Code registers automatically.' },
      { title: 'TallyPrime XML & Bank H2H', detail: 'Export bank salary disbursement files and accounting vouchers without manual entry.' },
    ],
    metrics: [
      { value: '99.98%', label: 'Payroll Accuracy' },
      { value: '70%', label: 'Less Reconciliation Effort' },
      { value: '1-Click', label: 'Tally XML & Bank H2H' },
    ],
    keyCapabilities: ['Monthly Pay Runs & Lock', 'EPF, ESIC, PT & Form 16 Pack', 'TallyPrime XML & Bank H2H', 'Arrears, Loans & Reimbursements'],
  },
  {
    slug: 'operations-plant',
    roleTitle: 'For Plant & Operations Heads',
    badge: 'Shop-Floor & Multi-Site',
    headline: 'Keep every shift staffed, every gate verified, and every contractor compliant.',
    summary:
      'Run multi-shift plants, warehouses, and retail networks with real-time biometric sync, tablet face-match kiosks, CLRA contractor registers, visitor gate passes, canteen tracking, and PPE logs.',
    painPoints: [
      'Unplanned shift absenteeism and manual overtime tallying across factory floors',
      'Subcontractor compliance risks under CLRA and untracked PPE/canteen subsidies',
      'Desktop-only HR tools that frontline supervisors and operators cannot use',
    ],
    outcomes: [
      { title: 'Live Shift & Biometric Command', detail: 'Monitor present/absent/late counts live across plants, gates, and ZKTeco/eSSL devices.' },
      { title: 'Plant Operations & CLRA', detail: 'Unify contractor licenses, visitor gate passes, canteen meals, and safety PPE lifecycles.' },
      { title: 'Vernacular 6-Language Kiosk Mode', detail: 'Zero-friction regional language screens built for shop-floor and field crews.' },
    ],
    metrics: [
      { value: 'Real-Time', label: 'Plant Attendance Feed' },
      { value: '100%', label: 'CLRA & Gate Control' },
      { value: '6 Langs', label: 'Shop-Floor Adoption' },
    ],
    keyCapabilities: ['Live Multi-Plant Shift Board', 'Shop-Floor Face-Match Kiosk', 'Visitor Gate, Canteen & PPE', 'Contract Labour (CLRA) Compliance'],
  },
  {
    slug: 'employees',
    roleTitle: 'For Employees (ESS & WhatsApp)',
    badge: 'Employee Experience',
    headline: 'Payslips, leaves, tax proofs, and HR answers — right in your pocket.',
    summary:
      'No more chasing HR over email. MasterHRMS gives every team member a fast Employee Self-Service portal, instant WhatsApp HR Bot, 6-language Worker Mode, transparent leave ledgers, and built-in collaboration.',
    painPoints: [
      'Waiting days for simple payslips, Form 16, leave balances, or HR letters',
      'Confusion over Sandwich Rules, shift timings, or tax regime savings',
      'Switching between 5 apps for attendance, tasks, chat, approvals, and HR tickets',
    ],
    outcomes: [
      { title: 'Instant Employee Self-Service', detail: 'Download payslips, submit tax proofs, apply leave with dry-run previews, and track approvals.' },
      { title: 'WhatsApp HR Assistant', detail: 'Message the WhatsApp bot for instant PDF payslips, balance checks, and leave applications.' },
      { title: 'Transparency & Financial Wellness', detail: 'Immutable leave ledger, clear salary revision history, career skills, and Earned Wage Access.' },
    ],
    metrics: [
      { value: '100', label: 'Self-Service Screens' },
      { value: '80%', label: 'Fewer Routine HR Queries' },
      { value: '<10s', label: 'Payslip via WhatsApp' },
    ],
    keyCapabilities: ['Instant Payslips & Form 16', 'WhatsApp Self-Service Bot', '6-Language Regional Worker UI', 'Leave Ledger, Claims & Chat'],
  },
];

export const HRMS_INTEGRATIONS = [
  { name: 'ZKTeco & eSSL Biometrics', category: 'Hardware & Attendance', description: 'Direct push/pull sync via MasterHRMS Device Manager (Windows & Cross-Platform).' },
  { name: 'WhatsApp Business Cloud', category: 'Communication & ESS', description: 'Employee self-service payslips, leave requests, and one-tap manager approvals.' },
  { name: 'TallyPrime XML Bridge', category: 'Accounting & Finance', description: 'Automated payroll journal, ledger, and statutory voucher export to TallyPrime.' },
  { name: 'Bank H2H Payouts', category: 'Accounting & Finance', description: 'Direct salary transfer files compatible with HDFC, ICICI, Axis, SBI, and Kotak.' },
  { name: 'Razorpay & Stripe', category: 'Payments & Billing', description: 'Automated tenant subscription billing, add-on checkout, and invoice reconciliation.' },
  { name: 'Zoom & WebRTC Meetings', category: 'Communication & ESS', description: 'Built-in audio/video calls, HR interview scheduling, and synced Zoom meeting links.' },
  { name: 'Google Workspace & M365 SSO', category: 'Security & Identity', description: 'Enterprise SAML 2.0 / OIDC Single Sign-On, SCIM user sync, and SMTP mail accounts.' },
  { name: 'AWS S3 & Cloudflare R2', category: 'Cloud & Storage', description: 'Encrypted tenant-isolated document vaults, payslip archives, and automated backups.' },
  { name: 'Shopify & WooCommerce', category: 'ERP & Commerce', description: 'Optional commerce connectors for retail tenants running unified HRMS + POS/Inventory.' },
  { name: 'Public REST API & Webhooks', category: 'Developer Platform', description: 'Tenant-scoped API keys, signed outbound webhooks, and real-time event streaming.' },
  { name: 'Cloudflare Turnstile & 2FA', category: 'Security & Identity', description: 'Bot-protected login gateways, TOTP authenticator apps, and IP firewall controls.' },
  { name: 'EPFO, ESIC & Income Tax', category: 'India Statutory', description: 'Compliant ECR text files, ESIC contribution sheets, Form 24Q, and Form 16 generation.' },
];

export const HRMS_COMPETITORS: HrmsCompetitorSpec[] = [
  {
    slug: 'keka',
    name: 'Keka',
    headline: 'MasterHRMS vs Keka: All-in-one HRMS + Plant Ops + ERP modularity without per-module bloat.',
    summary:
      'Compare MasterHRMS and Keka across India statutory payroll, blue-collar plant operations, CLRA, WhatsApp ESS, vernacular support, biometric hardware sync, and white-label multi-tenant architecture.',
    whySwitch: [
      'Native Manufacturing & Plant Operations (CLRA, Visitor Gate, Canteen Subsidy, PPE, 6-Language Vernacular Mode)',
      'Built-in Team Chat, Audio/Video Calls, Todo/Gantt, Helpdesk & optional ERP/POS/Accounting in one login',
      'Direct Desktop Biometric Device Manager (Windows + Linux/macOS) with zero third-party middleware fees',
      'Multi-tenant white-label custom domains & granular enterprise add-on marketplace',
    ],
    rows: [
      { feature: 'Core HR, Leave Sandwich Rules & Payroll', masterhrms: 'Included (India 4 Labour Codes)', competitor: 'Included' },
      { feature: 'Manufacturing Plant Ops (Gate, Canteen, PPE)', masterhrms: 'Native Add-on', competitor: 'Not Native / Custom' },
      { feature: 'Contract Labour (CLRA) Compliance', masterhrms: 'Native Add-on', competitor: 'Limited / Third-Party' },
      { feature: 'Blue-Collar 6-Language Vernacular Mode', masterhrms: 'Built-In', competitor: 'Limited Mobile Localization' },
      { feature: 'WhatsApp Self-Service Bot (Payslips & Leave)', masterhrms: 'Native Add-on', competitor: 'Add-on / Integration' },
      { feature: 'Built-In Team Chat, Calls & Todo/Gantt', masterhrms: 'Included Native', competitor: 'Requires External Tools' },
      { feature: 'Optional Unified Accounting, POS & CRM', masterhrms: 'Modular Marketplace', competitor: 'Not Available' },
      { feature: 'White-Label Custom Tenant Subdomains', masterhrms: 'Full Native Multi-Tenant', competitor: 'Enterprise Only' },
    ],
  },
  {
    slug: 'greythr',
    name: 'greytHR',
    headline: 'MasterHRMS vs greytHR: Modern UX, full ATS/Appraisals/AI & unified operations beyond legacy payroll.',
    summary:
      'See how MasterHRMS pairs rock-solid India statutory payroll with complete Recruitment ATS, Pre-boarding KYC/BGV, 360° Appraisals, Smart Attendance, WhatsApp ESS, and modern collaboration.',
    whySwitch: [
      'Complete Talent Suite included — ATS, Kanban Pipeline, Pre-boarding KYC/BGV, 360° Appraisals, 9-Box & LMS',
      'Modern responsive web & vernacular worker UX built on Next.js with instant live dashboards',
      'Native Smart Selfie/Face-Match Attendance, Shop-Floor Kiosk & Plant Operations',
      'Built-in Chat, Meetings, Todo/Gantt, Public API, Webhooks & TallyPrime XML Bridge',
    ],
    rows: [
      { feature: 'India Statutory Payroll (PF, ESI, PT, TDS, Form 16)', masterhrms: 'Full India Statutory Compliance Core', competitor: 'Strong Core Payroll' },
      { feature: 'End-to-End ATS, Interviews & Pre-boarding KYC', masterhrms: 'Full Native ATS & KYC Pre-boarding', competitor: 'Limited / External ATS' },
      { feature: '360° Appraisals, OKRs, 9-Box & Succession', masterhrms: 'Native', competitor: 'Add-on / Basic' },
      { feature: 'Shop-Floor Kiosk, Canteen & PPE Tracking', masterhrms: 'Native', competitor: 'Not Native' },
      { feature: 'Earned Wage Access (EWA) & Benefits/ESOP', masterhrms: 'Native', competitor: 'Partner Dependent' },
      { feature: 'Predictive People Analytics & AI Copilot', masterhrms: 'Native', competitor: 'Basic Standard Reports' },
      { feature: 'Built-In Chat, Calls, Files & Todo/Gantt', masterhrms: 'Included Native', competitor: 'Not Available' },
    ],
  },
  {
    slug: 'zoho-people',
    name: 'Zoho People',
    headline: 'MasterHRMS vs Zoho People: One unified HRMS + Payroll + Compliance core without juggling separate apps.',
    summary:
      'Compare MasterHRMS against Zoho People + Zoho Payroll + Zoho Recruit across unified data models, India Labour Codes, biometric sync, CLRA, and total cost of ownership.',
    whySwitch: [
      'HR, Payroll, ATS, LMS, Performance, Helpdesk & Chat share one single database — zero cross-app sync breaks',
      'No separate licenses required for Zoho Payroll, Zoho Recruit, Zoho Cliq, or Zoho Projects',
      'Purpose-built India India 4 Labour Codes, POSH/ICC, CLRA & Factory Plant Operations',
      'Self-contained Biometric Device Manager + WhatsApp ESS + 6-Language Worker Mode',
    ],
    rows: [
      { feature: 'HR + Payroll + ATS + LMS in One Database', masterhrms: 'Single Unified Platform', competitor: 'Split Across 3–4 Separate Apps' },
      { feature: 'India 4 Labour Codes & CLRA Management', masterhrms: 'Native India Labour Codes & CLRA', competitor: 'Requires Custom Deluge Scripts' },
      { feature: 'POSH / ICC Workflow & Statutory Calendar', masterhrms: 'Native Add-on', competitor: 'Manual Custom Forms' },
      { feature: 'Plant Operations (Visitor Gate, Canteen, PPE)', masterhrms: 'Native Add-on', competitor: 'Requires Zoho Creator Build' },
      { feature: 'Direct Biometric Sync (ZKTeco / eSSL)', masterhrms: 'Included Device Manager', competitor: 'Third-Party Connector Needed' },
      { feature: 'Setup Time Without Consultants', masterhrms: 'Days (Pre-Built Templates)', competitor: 'Weeks of Multi-App Configuration' },
    ],
  },
  {
    slug: 'darwinbox',
    name: 'Darwinbox',
    headline: 'MasterHRMS vs Darwinbox: Enterprise-grade power with transparent pricing and faster go-live.',
    summary:
      'Discover how MasterHRMS delivers enterprise multi-branch governance, 9-Box appraisals, succession, People AI, and India compliance without 6-month implementation cycles or opaque enterprise fees.',
    whySwitch: [
      'Go live in weeks, not 6–9 months, with transparent plans and modular enterprise add-on activation',
      'Ideal for 50 to 5,000+ employee enterprises, manufacturers, staffing firms, and multi-entity groups',
      'Full India statutory payroll, TallyPrime XML, Bank H2H, CLRA & Plant Operations built in-house',
      'Multi-tenant white-labeling, custom domains, and full REST API / Webhook extensibility',
    ],
    rows: [
      { feature: 'Implementation & Go-Live Speed', masterhrms: '1–3 Weeks Guided Rollout', competitor: '3–6+ Months Enterprise Cycle' },
      { feature: 'Transparent Pricing & Self-Serve Trial', masterhrms: 'Published Plans + Estimator', competitor: 'Custom Quote Only (High Minimums)' },
      { feature: 'India Payroll + TallyPrime + Bank H2H', masterhrms: 'Native Payroll + Tally & Bank H2H', competitor: 'Regional Payroll Module' },
      { feature: 'Appraisals, 9-Box, Succession & People AI', masterhrms: 'Native', competitor: 'Enterprise Tier' },
      { feature: 'Plant Ops, CLRA & 6-Language Worker Mode', masterhrms: 'Native', competitor: 'Custom Enterprise Scope' },
      { feature: 'Optional ERP, Accounting & POS Suite', masterhrms: 'Built-In Marketplace', competitor: 'Not Available' },
    ],
  },
];

export const HRMS_CUSTOMERS = [
  {
    company: 'Kovai Precision Textiles',
    industry: 'Manufacturing & Plant Ops',
    headcount: '850+ Employees · 3 Plants',
    impact: '68% faster monthly payroll & 100% biometric shift accuracy',
    quote:
      'Connecting our ZKTeco plant terminals with rotational shifts, CLRA contractor registers, and Tamil/Hindi worker mode eliminated 4 days of manual overtime reconciliation every month.',
    modulesUsed: ['Biometric Sync', 'India Payroll', 'CLRA', 'Vernacular Mode'],
  },
  {
    company: 'CloudStack Engineering India',
    industry: 'IT & Software Services',
    headcount: '420 Employees · Hybrid',
    impact: '45% reduction in offer-to-joining drop-offs',
    quote:
      'Pre-boarding KYC/BGV, automated IT asset handovers, OKR appraisals, and Form 16 generation now run inside one workspace — saving our HR team 18+ hours every week.',
    modulesUsed: ['Recruitment ATS', 'Pre-boarding', 'Appraisals', 'IT Assets'],
  },
  {
    company: 'MedCare Multi-Specialty Hospitals',
    industry: 'Healthcare & Hospitals',
    headcount: '1,200+ Staff · 24x7 Rosters',
    impact: 'Zero missed nursing license renewals & 99.98% payroll accuracy',
    quote:
      '24x7 ward shift rosters, automated document expiry alerts, and on-call allowance payroll gave our nursing superintendents and finance team complete peace of mind.',
    modulesUsed: ['24x7 Shift Rosters', 'Document Expiry', 'Payroll & Compliance', 'POSH'],
  },
  {
    company: 'Apex Staffing & Manpower Solutions',
    industry: 'Staffing & Contract Labour',
    headcount: '2,400+ Associates · 18 Client Sites',
    impact: '3x faster associate onboarding & zero CLRA audit findings',
    quote:
      'GPS selfie attendance at client sites links straight into associate payroll and client billing invoices. WhatsApp payslips cut routine associate support calls by 80%.',
    modulesUsed: ['CLRA', 'Smart Attendance', 'WhatsApp ESS', 'Client Billing'],
  },
  {
    company: 'MetroMart Retail Chain',
    industry: 'Retail & Multi-Outlet POS',
    headcount: '650 Staff · 42 Stores',
    impact: 'Eliminated buddy punching & cut frontline attrition by 24%',
    quote:
      'Geo-fenced selfie check-ins across 42 stores, automated store incentive payouts, and Earned Wage Access transformed how we manage retail operations.',
    modulesUsed: ['Smart Attendance', 'EWA', 'Shift Swaps', 'Incentive Payroll'],
  },
  {
    company: 'FinTrust Capital Services',
    industry: 'BFSI & Fintech',
    headcount: '310 Employees · 9 Branches',
    impact: 'Passed SOC & regulatory access audits on first review',
    quote:
      'Granular workspace RBAC, mandatory 2FA, immutable audit logs, and instant device-session revocation upon employee exit gave our InfoSec team complete confidence.',
    modulesUsed: ['RBAC & 2FA', 'Audit Logs', 'POSH Calendar', 'Bank H2H'],
  },
];

export const HRMS_CHANGELOG = [
  {
    version: 'v4.3 — Enterprise Plant Ops, Vernacular Mode & High-Concurrency Security',
    date: 'November 2026',
    tag: 'Major Release',
    highlights: [
      'Launched 6 new Enterprise Power Add-ons: Succession & Skills Matrix, Earned Wage Access (EWA), People Analytics & Predictive AI, 6-Language Vernacular Worker Mode, Bank H2H/Tally/SSO Hub, and Plant Operations (Gate, Canteen, PPE).',
      'Upgraded authentication engine with multi-threaded password worker pool (1,000+ concurrent corporate NAT logins verified with zero 429/500 drops).',
      'Enhanced bulk employee import, payroll batch runs, and automated notification reliability with self-healing job queues and detailed row-level validation reporting.',
    ],
  },
  {
    version: 'v4.2 — Expanded Talent, Compliance & Frontline Add-ons Suite',
    date: 'November 2026',
    tag: 'Platform Expansion',
    highlights: [
      'Launched 360° Appraisal Cycles & 9-Box Grid, Compensation Planning, Candidate Pre-boarding & India KYC/BGV, Smart Selfie/Kiosk Attendance, and the WhatsApp Self-Service Bot.',
      'Launched Employee Engagement (eNPS & Kudos), Benefits Admin (GMC/NPS/ESOP), POSH/ICC & Statutory Calendar, Workforce Planning, Exit 2.0 & Alumni, and Contract Labour (CLRA).',
      'Unified Live Org Dashboards across HR, Payroll, and Recruitment portals with real-time database telemetry.',
    ],
  },
  {
    version: 'v4.1 — India 4 Labour Codes & Statutory Payroll Core',
    date: 'October 2026',
    tag: 'Compliance Core',
    highlights: [
      'Introduced India 4 Labour Codes compliance engine including Fixed-Term Employment (FTE) rules, digital Appointment Letters, and updated statutory wage registers.',
      'Enhanced Sandwich Leave dry-run calculator, immutable Leave Balance Ledger, and Old vs New Income Tax regime computations.',
      'Released MasterHRMS Desktop Biometric Device Manager for Windows & Cross-Platform ZKTeco/eSSL synchronization.',
    ],
  },
  {
    version: 'v4.0 — Multi-Tenant SaaS Architecture & Workspace RBAC',
    date: 'September 2026',
    tag: 'Architecture',
    highlights: [
      'Complete subdomain and custom-domain multi-tenant isolation with strict data separation and instant offboarding session revocation.',
      'Launched the dedicated Employee Self-Service Portal alongside built-in Team Chat, Audio/Video Calls, Todo/Gantt, and Document Vault.',
      'Integrated Cloudflare Turnstile, TOTP 2FA, Razorpay/Stripe sandbox-safe billing, and granular Workspace RBAC.',
    ],
  },
];

export const HRMS_FAQS: { value: string; category: string; question: string; answer: string }[] = [
  {
    value: 'what-is-masterhrms',
    category: 'General',
    question: 'What modules are included in MasterHRMS?',
    answer:
      'MasterHRMS unifies Core HR, Multi-Branch Org Structure, India Statutory Payroll (EPF, ESIC, PT, LWF, TDS, Form 16, 4 Labour Codes), Biometric & Smart Attendance, Leave & Sandwich Rules, Recruitment ATS, Performance & OKRs, LMS, Assets, Employee Self-Service Portal, Team Chat, Todo/Gantt, and 17 modular Enterprise Add-ons.',
  },
  {
    value: 'india-labour-codes',
    category: 'Payroll & Compliance',
    question: 'Does MasterHRMS support India’s 4 Labour Codes, EPF, ESIC, PT, and Form 16?',
    answer:
      'Yes. Our India Statutory Compliance Core natively calculates EPF ECR, ESIC, state-wise Professional Tax, LWF, Gratuity, Old vs New Tax Regime TDS, Form 24Q/Form 16, FTE Appointment Letters, POSH/ICC registers, and Contract Labour (CLRA) compliance.',
  },
  {
    value: 'biometric-devices',
    category: 'Attendance & Biometrics',
    question: 'Can we connect our existing ZKTeco or eSSL biometric attendance machines?',
    answer:
      'Yes. Our free MasterHRMS Device Manager (available for Windows and Cross-Platform on the Downloads page) bridges ZKTeco, eSSL, and BioTime terminals directly to your cloud workspace. You can also combine biometrics with GPS geo-fence selfie check-ins and tablet shop-floor kiosks.',
  },
  {
    value: 'blue-collar-whatsapp',
    category: 'Employee Experience',
    question: 'How do factory workers or field staff without company emails use MasterHRMS?',
    answer:
      'Frontline teams can access payslips, leave balances, and shift schedules through our WhatsApp Self-Service Bot or our simplified Blue-Collar Vernacular Worker Mode available in 6 Indian languages (Hindi, Tamil, Telugu, Kannada, Marathi, and Bengali).',
  },
  {
    value: 'multi-tenant-security',
    category: 'Security & Architecture',
    question: 'How does MasterHRMS secure multi-tenant HR and salary data?',
    answer:
      'Every workspace runs with strict tenant-level PostgreSQL isolation, deny-by-default RBAC, optional TOTP 2FA, Cloudflare Turnstile login protection, TLS/AES-256 encryption, immutable audit logs, and immediate device-session revocation the instant an employee is deactivated or terminated.',
  },
  {
    value: 'pricing-addons',
    category: 'Pricing & Rollout',
    question: 'Do we have to pay for ERP or enterprise add-ons we don’t need?',
    answer:
      'No. Start with our core HRMS & Payroll subscription (Starter Cloud, Growth Enterprise, or Enterprise Sovereign) and enable only the specific Modular Enterprise Add-ons or ERP/Accounting/POS modules your organization needs from the in-app Marketplace.',
  },
  {
    value: 'migration-time',
    category: 'Pricing & Rollout',
    question: 'How fast can we migrate from spreadsheets, Keka, or greytHR?',
    answer:
      'Most teams go live in 5 to 15 business days. Use our guided Bulk Employee Import, pre-configured India salary/leave templates, TallyPrime XML Bridge, and parallel payroll verification with our implementation engineers.',
  },
  {
    value: 'api-webhooks',
    category: 'Security & Architecture',
    question: 'Does MasterHRMS provide REST APIs, webhooks, and Tally/Bank integrations?',
    answer:
      'Yes. Tenant admins can issue scoped Public API keys, configure signed Outbound Webhooks, export TallyPrime XML payroll journals, generate Bank H2H payout files, and enable SAML SSO / SCIM user provisioning.',
  },
];


export const MODULE_MEDIA: Record<string, { banner: string; icon: string }> = {
  'core-hr': { banner: '/images/hrms/module-core-hr.svg', icon: '/addons-icons/ContactManagement.png' },
  'payroll-compliance': { banner: '/images/hrms/module-payroll-compliance.svg', icon: '/addons-icons/DoubleEntryAccounting.png' },
  'attendance-biometric': { banner: '/images/hrms/module-attendance-biometric.svg', icon: '/addons-icons/BiometricAttendance.png' },
  'leave-management': { banner: '/images/hrms/module-leave-management.svg', icon: '/addons-icons/Rotas.png' },
  'recruitment-onboarding': { banner: '/images/hrms/module-recruitment-onboarding.svg', icon: '/addons-icons/RecruitmentATS.png' },
  'performance-okrs': { banner: '/images/hrms/module-performance-okrs.svg', icon: '/addons-icons/PerformanceManagement.png' },
  'employee-self-service': { banner: '/images/hrms/module-employee-self-service.svg', icon: '/addons-icons/WhatsAppChat.png' },
  'people-analytics-ai': { banner: '/images/hrms/module-people-analytics-ai.svg', icon: '/addons-icons/SmartDashboardAnalytics.png' },
};

export const INDUSTRY_MEDIA: Record<string, string> = {
  'it-software': '/images/hrms/industry-it-software.svg',
  manufacturing: '/images/hrms/industry-manufacturing.svg',
  'retail-multi-outlet': '/images/hrms/industry-retail-multi-outlet.svg',
  healthcare: '/images/hrms/industry-healthcare.svg',
  'staffing-contract-labour': '/images/hrms/industry-staffing-contract-labour.svg',
  'bfsi-fintech': '/images/hrms/industry-bfsi-fintech.svg',
  'logistics-field-force': '/images/hrms/industry-logistics-field-force.svg',
  'construction-infrastructure': '/images/hrms/industry-construction-infrastructure.svg',
  education: '/images/hrms/industry-education.svg',
  'startups-smb': '/images/hrms/industry-startups-smb.svg',
};

export const ROLE_MEDIA: Record<string, string> = {
  'hr-leaders': '/images/hrms/role-hr-leaders.svg',
  'payroll-finance': '/images/hrms/role-payroll-finance.svg',
  'operations-plant': '/images/hrms/role-operations-plant.svg',
  employees: '/images/hrms/role-employees.svg',
};

export const INTEGRATION_ICONS: Record<string, string> = {
  'ZKTeco & eSSL Biometrics': '/addons-icons/BiometricAttendance.png',
  'WhatsApp Business Cloud': '/addons-icons/WhatsAppChat.png',
  'TallyPrime XML Bridge': '/addons-icons/DoubleEntryAccounting.png',
  'Bank H2H Payouts': '/addons-icons/GoogleWallet.png',
  'Razorpay & Stripe': '/addons-icons/RecurringInvoiceBill.png',
  'Zoom & WebRTC Meetings': '/addons-icons/ZoomMeeting.png',
  'Google Workspace & M365 SSO': '/addons-icons/SignInWithGoogle.png',
  'AWS S3 & Cloudflare R2': '/addons-icons/Dropbox.png',
  'Shopify & WooCommerce': '/addons-icons/ShopifySync.png',
  'Public REST API & Webhooks': '/addons-icons/Webhook.png',
  'Cloudflare Turnstile & 2FA': '/addons-icons/GoogleCaptcha.png',
  'EPFO, ESIC & Income Tax': '/addons-icons/SmartReports.png',
};

export const CUSTOMER_MEDIA: Record<string, { cover: string; avatar: string }> = {
  'Kovai Precision Textiles': { cover: '/images/hrms/industry-manufacturing.svg', avatar: '/images/ns-avatar-4.jpg' },
  'CloudStack Engineering India': { cover: '/images/hrms/industry-it-software.svg', avatar: '/images/ns-avatar-5.jpg' },
  'MedCare Multi-Specialty Hospitals': { cover: '/images/hrms/industry-healthcare.svg', avatar: '/images/ns-avatar-6.jpg' },
  'Apex Staffing & Manpower Solutions': { cover: '/images/hrms/industry-staffing-contract-labour.svg', avatar: '/images/ns-avatar-7.jpg' },
  'MetroMart Retail Chain': { cover: '/images/hrms/industry-retail-multi-outlet.svg', avatar: '/images/ns-avatar-8.jpg' },
  'FinTrust Capital Services': { cover: '/images/hrms/industry-bfsi-fintech.svg', avatar: '/images/ns-avatar-9.jpg' },
};
