import type { ComponentType, SVGProps } from "react";
import { illustrations } from "./illustrations";

export type EmptyIllustrationName = (typeof illustrations)[number]["name"];

const ILLUSTRATION_MAP = new Map<string, ComponentType<SVGProps<SVGSVGElement>>>(
  illustrations.map((item) => [item.name, item.Component])
);

const KEYWORD_RULES: ReadonlyArray<{
  pattern: RegExp;
  name: EmptyIllustrationName;
}> = [
  // Calendar, Meetings, Events & Interviews
  { pattern: /\b(interviews?|appointments?|meetings?|calendars?|events?|bookings?|sessions?|slots?)\b/i, name: "appointments" },

  // Leave, Shifts, Attendance & Time
  { pattern: /\b(leaves?|pto|vacations?|time\s*off|holidays?|absences?|sick|casual\s*leave|annual\s*leave)\b/i, name: "leave-requests" },
  { pattern: /\b(shifts?|rosters?|schedules?|rotations?|schedule\s*templates?)\b/i, name: "shifts" },
  { pattern: /\b(attendance|punch(?:es)?|clock\s*in|clock\s*out|timesheets?|overtime|hours?\s*logged|regularizations?|biometric)\b/i, name: "hours-logged" },

  // Recruitment, ATS, Hiring & Onboarding
  { pattern: /\b(job\s*openings?|job\s*postings?|requisitions?|vacanc(?:y|ies)|careers?|hiring|open\s*roles?)\b/i, name: "job-openings" },
  { pattern: /\b(candidates?|applicants?|talent\s*pool|shortlists?|resumes?|cvs?)\b/i, name: "candidates" },
  { pattern: /\b(applications?|offer\s*letters?|onboarding|offboarding|resignations?|exit|probation|terminations?)\b/i, name: "applications" },
  { pattern: /\b(attendees?|participants?|rsvps?|guests?)\b/i, name: "attendees" },

  // Payroll, Finance, Accounting, Expenses & Billing
  { pattern: /\b(expenses?|reimbursements?|petty\s*cash|claims?|travel\s*claims?)\b/i, name: "expenses" },
  { pattern: /\b(payslips?|receipts?|invoices?|vouchers?|bills?|tax(?:es)?|form\s*16|statutory|challans?)\b/i, name: "receipts" },
  { pattern: /\b(budgets?|payroll|salar(?:y|ies)|compensation|bonus(?:es)?|increments?|ctc|pay\s*runs?|fiscal|ledgers?|journals?|accounting|coa|trial\s*balance)\b/i, name: "budgets" },
  { pattern: /\b(banks?|account\s*numbers?|ifsc|routing|reconciliation)\b/i, name: "bank-accounts" },
  { pattern: /\b(wallets?|loans?|advances?|ewa|earned\s*wage|payments?|payouts?|transactions?|refunds?)\b/i, name: "wallet" },
  { pattern: /\b(calculations?|formulas?|calculators?|deductions?|allowances?|slabs?)\b/i, name: "calculations" },
  { pattern: /\b(subscriptions?|plans?|licenses?|billing\s*cycles?|renewals?)\b/i, name: "subscriptions" },
  { pattern: /\b(price\s*history|pricing|rate\s*cards?)\b/i, name: "price-history" },

  // Communication, Chat, Calls & Notifications
  { pattern: /\b(calls?|dialer|phones?|ring|missed\s*calls?|video\s*calls?|voice\s*calls?)\b/i, name: "calls" },
  { pattern: /\b(voicemails?|voice\s*notes?|audio\s*notes?|recordings?)\b/i, name: "voicemails" },
  { pattern: /\b(conversations?|inbox|direct\s*chats?|dms?)\b/i, name: "conversations" },
  { pattern: /\b(chats?|messages?|messaging|repl(?:y|ies)|discussions?|comments?)\b/i, name: "chat" },
  { pattern: /\b(threads?|sub-threads?)\b/i, name: "threads" },
  { pattern: /\b(groups?|channels?|communit(?:y|ies)|circles?)\b/i, name: "groups" },
  { pattern: /\b(mentions?|@)\b/i, name: "mentions" },
  { pattern: /\b(notifications?|announcements?|broadcasts?|notices?|bulletins?|reminders?)\b/i, name: "bell" },
  { pattern: /\b(alerts?|warnings?|escalations?|breach(?:es)?|slas?)\b/i, name: "alerts" },
  { pattern: /\b(all\s*clear|caught\s*up|zero\s*open|no\s*errors?|no\s*issues?|no\s*violations?|posh|compliance\s*clear)\b/i, name: "all-clear" },
  { pattern: /\b(email\s*templates?|mail\s*templates?|newsletters?)\b/i, name: "email-templates" },
  { pattern: /\b(surveys?|polls?|questionnaires?|votes?|pulse)\b/i, name: "surveys" },
  { pattern: /\b(feedback|reviews?|appraisals?|ratings?|stars?|performance\s*reviews?|360)\b/i, name: "feedback" },

  // Organization, People, HR & Performance
  { pattern: /\b(departments?|org\s*chart|divisions?|units?|hierarchy|reporting)\b/i, name: "departments" },
  { pattern: /\b(teams?|employees?|staff|colleagues?|members?|directory|people|workforce|managers?|hr)\b/i, name: "teams" },
  { pattern: /\b(achievements?|awards?|recognitions?|badges?|okrs?|goals?|milestones?|troph(?:y|ies))\b/i, name: "achievements" },
  { pattern: /\b(leaderboards?|rankings?|top\s*performers?)\b/i, name: "leaderboard" },
  { pattern: /\b(courses?|trainings?|learning|lms|workshops?|bootcamps?|academ(?:y|ies))\b/i, name: "courses" },
  { pattern: /\b(lessons?|modules?|curriculum)\b/i, name: "lessons" },
  { pattern: /\b(certificates?|certifications?|credentials?|diplomas?|noc|letters?)\b/i, name: "certificates" },
  { pattern: /\b(students?|learners?|trainees?|interns?|enrol)/i, name: "students" },
  { pattern: /\b(cases?|grievances?|complaints?|disciplinary|tickets?|support|disputes?|legal|compliance|policy\s*cases?)\b/i, name: "cases" },
  { pattern: /\b(help\s*articles?|helpdesk|faqs?|support\s*center)\b/i, name: "help-articles" },
  { pattern: /\b(knowledge\s*base|wiki|handbooks?|playbooks?|sops?|guides?|manuals?)\b/i, name: "knowledge-base" },

  // CRM, Sales, Commerce, Inventory & Projects
  { pattern: /\b(leads?|prospects?|funnels?|enquir(?:y|ies)|inquir(?:y|ies))\b/i, name: "leads" },
  { pattern: /\b(deals?|opportunit(?:y|ies)|pipeline\s*stages?|proposals?|quotes?|quotations?)\b/i, name: "deals" },
  { pattern: /\b(customers?|clients?|contacts?|account\s*lists?|crm)\b/i, name: "customers" },
  { pattern: /\b(contracts?|agreements?|ndas?|sla\s*contracts?|vendor\s*contracts?)\b/i, name: "contracts" },
  { pattern: /\b(campaigns?|marketing|outreach|blasts?)\b/i, name: "campaigns" },
  { pattern: /\b(promotions?|promos?|discounts?|coupons?|offers?)\b/i, name: "promotions" },
  { pattern: /\b(suppliers?|vendors?|manufacturers?)\b/i, name: "suppliers" },
  { pattern: /\b(sellers?|merchants?|stores?|pos|retail)\b/i, name: "sellers" },
  { pattern: /\b(warehouses?|godowns?|depots?|bins?|racks?)\b/i, name: "warehouses" },
  { pattern: /\b(inventory|stock|adjustments?|catalogs?|products?|items?)\b/i, name: "inventory" },
  { pattern: /\b(skus?|barcodes?|variants?|price\s*tags?)\b/i, name: "skus" },
  { pattern: /\b(shipments?|dispatch(?:es)?|deliver(?:y|ies)|couriers?|freight|transfers?)\b/i, name: "shipments" },
  { pattern: /\b(packages?|orders?|sales\s*orders?|purchase\s*orders?|parcels?)\b/i, name: "packages" },
  { pattern: /\b(tracking|routes?|field\s*visits?|check-in\s*routes?)\b/i, name: "tracking" },
  { pattern: /\b(pipelines?|kanban|boards?|sprints?|workflows?|charters?|challenges?|projects?)\b/i, name: "pipelines" },
  { pattern: /\b(tasks?|todos?|to-dos?|assignments?|checklists?|action\s*items?|backlogs?)\b/i, name: "assignments" },

  // Assets, Devices, Security, Developer & AI
  { pattern: /\b(assets?|equipment|hardware|laptops?|it\s*assets?|inventory\s*assets?)\b/i, name: "assets" },
  { pattern: /\b(devices?|terminals?|kiosks?|mobile\s*devices?|biometric\s*devices?)\b/i, name: "devices" },
  { pattern: /\b(audits?|activity\s*logs?|history|changelogs?|ledger\s*logs?|login\s*history|logs?)\b/i, name: "audit-logs" },
  { pattern: /\b(permissions?|roles?|rbac|access\s*control|security|locks?|mfa|2fa)\b/i, name: "permissions" },
  { pattern: /\b(secrets?|api\s*keys?|vaults?|tokens?|credential\s*keys?)\b/i, name: "secrets" },
  { pattern: /\b(webhooks?|callbacks?|endpoints?|event\s*hooks?)\b/i, name: "webhooks" },
  { pattern: /\b(connections?|integrations?|connectors?|sync|plugins?|marketplace)\b/i, name: "connections" },
  { pattern: /\b(backups?|snapshots?|restore|archives?)\b/i, name: "backups" },
  { pattern: /\b(agents?|copilots?|bots?|ai\s*assistants?)\b/i, name: "agents" },
  { pattern: /\b(prompts?|ai\s*writer|generations?|ocr)\b/i, name: "prompts" },
  { pattern: /\b(models?|ml|ai\s*models?)\b/i, name: "models" },
  { pattern: /\b(dashboards?|overviews?|executive|summar(?:y|ies)|kpis?)\b/i, name: "dashboards" },
  { pattern: /\b(charts?|analytics|reports?|trends?|forecasts?|insights?)\b/i, name: "charts" },
  { pattern: /\b(metrics?|scores?|benchmarks?)\b/i, name: "metrics" },
  { pattern: /\b(data\s*sources?|databases?|datasets?|imports?)\b/i, name: "data-sources" },
  { pattern: /\b(quer(?:y|ies)|sql)\b/i, name: "queries" },
  { pattern: /\b(tables?|grids?|sheets?)\b/i, name: "tables" },

  // Travel, Locations, Documents, Files & Essentials
  { pattern: /\b(visas?|passports?|immigration|work\s*permits?)\b/i, name: "visas" },
  { pattern: /\b(flights?|trips?|business\s*trips?|travel|itinerar(?:y|ies))\b/i, name: "flights" },
  { pattern: /\b(locations?|branch(?:es)?|offices?|geofences?|sites?|address(?:es)?|maps?)\b/i, name: "locations" },
  { pattern: /\b(vehicles?|fleets?|cars?|transport)\b/i, name: "vehicles" },
  { pattern: /\b(attachments?|media|shared\s*files?)\b/i, name: "attachments" },
  { pattern: /\b(photos?|images?|galler(?:y|ies)|avatars?|selfies?)\b/i, name: "photos" },
  { pattern: /\b(videos?|clips?|streams?)\b/i, name: "videos" },
  { pattern: /\b(documents?|files?|folders?|repositor(?:y|ies)|vaults?|polic(?:y|ies)|records?)\b/i, name: "folder" },
  { pattern: /\b(forms?|submissions?|custom\s*fields?|field\s*rules?)\b/i, name: "forms" },
  { pattern: /\b(templates?|blueprints?|layouts?)\b/i, name: "templates" },
  { pattern: /\b(notes?|memos?|scratchpads?|journal\s*notes?)\b/i, name: "notes" },
  { pattern: /\b(drafts?)\b/i, name: "drafts" },
  { pattern: /\b(pinned|starred|bookmarks?|saved|favorites?)\b/i, name: "pinned" },
  { pattern: /\b(downloads?)\b/i, name: "downloads" },
  { pattern: /\b(exports?|csv|xlsx|pdf)\b/i, name: "exports" },
  { pattern: /\b(trash|deleted|recycle|bins?)\b/i, name: "trash" },
  { pattern: /\b(tags?|labels?|categor(?:y|ies))\b/i, name: "tags" },
  { pattern: /\b(versions?|revisions?)\b/i, name: "versions" },
  { pattern: /\b(search|filters?|matching|no\s*results?)\b/i, name: "dots" },
];

export function resolveEmptyIllustrationName(hints: {
  illustration?: EmptyIllustrationName;
  title?: string;
  description?: string;
  pathname?: string;
}): EmptyIllustrationName {
  if (hints.illustration && ILLUSTRATION_MAP.has(hints.illustration)) {
    return hints.illustration;
  }

  const combined = [hints.title, hints.description, hints.pathname]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ");

  if (combined) {
    for (const rule of KEYWORD_RULES) {
      if (rule.pattern.test(combined)) {
        return rule.name;
      }
    }
  }

  return "default";
}

export function getEmptyIllustrationComponent(
  name: EmptyIllustrationName
): ComponentType<SVGProps<SVGSVGElement>> {
  return ILLUSTRATION_MAP.get(name) || ILLUSTRATION_MAP.get("default")!;
}
