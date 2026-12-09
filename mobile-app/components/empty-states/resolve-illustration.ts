import {
  MOBILE_EMPTY_ILLUSTRATIONS,
  type MobileEmptyIllustrationName,
} from './illustrations-data';

const KEYWORD_RULES: ReadonlyArray<{
  pattern: RegExp;
  name: MobileEmptyIllustrationName;
}> = [
  // Calendar, Meetings, Events & Interviews (check before holiday/schedule sub-words)
  { pattern: /\b(interviews?|appointments?|meetings?|calendars?|events?|bookings?|sessions?)\b/i, name: 'appointments' },

  // Leave, Shifts, Attendance & Time
  { pattern: /\b(leaves?|pto|vacations?|time\s*off|holidays?|absences?|sick|casual\s*leave|annual\s*leave|balances?)\b/i, name: 'leave-requests' },
  { pattern: /\b(shifts?|rosters?|schedules?|rotations?)\b/i, name: 'shifts' },
  { pattern: /\b(attendance|punch(?:es)?|clock\s*in|clock\s*out|timesheets?|overtime|hours?\s*logged|regularizations?|biometric)\b/i, name: 'hours-logged' },

  // Recruitment, ATS, Hiring & Onboarding
  { pattern: /\b(job\s*openings?|job\s*postings?|requisitions?|vacanc(?:y|ies)|careers?|hiring)\b/i, name: 'job-openings' },
  { pattern: /\b(candidates?|applicants?|talent\s*pool|shortlists?|resumes?)\b/i, name: 'candidates' },
  { pattern: /\b(applications?|offers?|onboarding|offboarding|resignations?|exit|probation|terminations?)\b/i, name: 'applications' },
  { pattern: /\b(attendees?|participants?|rsvps?)\b/i, name: 'attendees' },

  // Payroll, Finance, Expenses & Loans
  { pattern: /\b(expenses?|reimbursements?|petty\s*cash|claims?)\b/i, name: 'expenses' },
  { pattern: /\b(payslips?|receipts?|invoices?|vouchers?|bills?|tax(?:es)?|form\s*16|statutory)\b/i, name: 'receipts' },
  { pattern: /\b(budgets?|payroll|salar(?:y|ies)|compensation|bonus(?:es)?|increments?|ctc|pay\s*runs?|components?)\b/i, name: 'budgets' },
  { pattern: /\b(banks?|ifsc|routing)\b/i, name: 'bank-accounts' },
  { pattern: /\b(wallets?|loans?|advances?|ewa|earned\s*wage|payments?|payouts?|transactions?|benefits?|insurance|esop)\b/i, name: 'wallet' },
  { pattern: /\b(calculations?|formulas?|deductions?|allowances?)\b/i, name: 'calculations' },

  // Communication, Chat, Calls & Notifications
  { pattern: /\b(calls?|dialer|phones?|missed\s*calls?|video\s*calls?|voice\s*calls?)\b/i, name: 'calls' },
  { pattern: /\b(voicemails?|voice\s*notes?|audio\s*notes?)\b/i, name: 'voicemails' },
  { pattern: /\b(conversations?|inbox|direct\s*chats?|archived\s*chats?)\b/i, name: 'conversations' },
  { pattern: /\b(chats?|messages?|messaging|repl(?:y|ies)|discussions?|comments?|read\s*receipts?)\b/i, name: 'chat' },
  { pattern: /\b(threads?|sub-threads?)\b/i, name: 'threads' },
  { pattern: /\b(groups?|channels?|communit(?:y|ies))\b/i, name: 'groups' },
  { pattern: /\b(mentions?)\b/i, name: 'mentions' },
  { pattern: /\b(reactions?|likes?)\b/i, name: 'likes' },
  { pattern: /\b(notifications?|announcements?|broadcasts?|notices?|reminders?)\b/i, name: 'bell' },
  { pattern: /\b(alerts?|warnings?|escalations?)\b/i, name: 'alerts' },
  { pattern: /\b(all\s*clear|caught\s*up|zero\s*open|posh|no\s*errors?|no\s*pending)\b/i, name: 'all-clear' },
  { pattern: /\b(surveys?|polls?|votes?)\b/i, name: 'surveys' },
  { pattern: /\b(feedback|reviews?|appraisals?|ratings?|performance)\b/i, name: 'feedback' },

  // Organization, People, HR & Performance
  { pattern: /\b(departments?|org\s*chart|divisions?|units?)\b/i, name: 'departments' },
  { pattern: /\b(teams?|employees?|staff|colleagues?|members?|directory|people|profile\s*changes?|recipients?)\b/i, name: 'teams' },
  { pattern: /\b(achievements?|awards?|recognitions?|badges?|okrs?|goals?|milestones?)\b/i, name: 'achievements' },
  { pattern: /\b(leaderboards?|rankings?)\b/i, name: 'leaderboard' },
  { pattern: /\b(courses?|trainings?|learning|lms|programs?)\b/i, name: 'courses' },
  { pattern: /\b(lessons?|curriculum)\b/i, name: 'lessons' },
  { pattern: /\b(certificates?|certifications?|noc|letters?)\b/i, name: 'certificates' },
  { pattern: /\b(cases?|grievances?|complaints?|disciplinary|tickets?|support|disputes?|compliance)\b/i, name: 'cases' },
  { pattern: /\b(help|faqs?|helpdesk)\b/i, name: 'help-articles' },
  { pattern: /\b(knowledge|wiki|handbooks?|sops?|polic(?:y|ies))\b/i, name: 'knowledge-base' },

  // CRM, Sales, Inventory & Projects
  { pattern: /\b(leads?|prospects?|funnels?)\b/i, name: 'leads' },
  { pattern: /\b(deals?|opportunit(?:y|ies)|proposals?|quotes?)\b/i, name: 'deals' },
  { pattern: /\b(customers?|clients?)\b/i, name: 'customers' },
  { pattern: /\b(contracts?|agreements?|ndas?)\b/i, name: 'contracts' },
  { pattern: /\b(inventory|stock|products?)\b/i, name: 'inventory' },
  { pattern: /\b(packages?|orders?|sales\s*orders?|purchase\s*orders?)\b/i, name: 'packages' },
  { pattern: /\b(shipments?|dispatch(?:es)?|deliver(?:y|ies))\b/i, name: 'shipments' },
  { pattern: /\b(projects?|pipelines?|boards?|sprints?|workflows?)\b/i, name: 'pipelines' },
  { pattern: /\b(tasks?|todos?|to-dos?|assignments?|checklists?|nothing\s*listed)\b/i, name: 'assignments' },

  // Assets, Devices, Logs, Travel & Files
  { pattern: /\b(assets?|equipment|hardware|laptops?|repairs?)\b/i, name: 'assets' },
  { pattern: /\b(devices?|terminals?|kiosks?)\b/i, name: 'devices' },
  { pattern: /\b(audits?|activit(?:y|ies)|history|logs?)\b/i, name: 'audit-logs' },
  { pattern: /\b(permissions?|roles?|security|access)\b/i, name: 'permissions' },
  { pattern: /\b(versions?|revisions?|previous\s*versions?)\b/i, name: 'versions' },
  { pattern: /\b(visas?|passports?|immigration)\b/i, name: 'visas' },
  { pattern: /\b(flights?|trips?|business\s*trips?|travel)\b/i, name: 'flights' },
  { pattern: /\b(locations?|branch(?:es)?|offices?|geofences?|maps?)\b/i, name: 'locations' },
  { pattern: /\b(attachments?|shared\s*files?|media)\b/i, name: 'attachments' },
  { pattern: /\b(photos?|images?|galler(?:y|ies))\b/i, name: 'photos' },
  { pattern: /\b(videos?|clips?)\b/i, name: 'videos' },
  { pattern: /\b(documents?|files?|folders?|records?)\b/i, name: 'folder' },
  { pattern: /\b(forms?|custom\s*fields?)\b/i, name: 'forms' },
  { pattern: /\b(notes?|memos?)\b/i, name: 'notes' },
  { pattern: /\b(pinned|starred|bookmarks?|saved)\b/i, name: 'pinned' },
  { pattern: /\b(charts?|analytics|reports?|metrics?)\b/i, name: 'charts' },
  { pattern: /\b(search|filters?|matching|no\s*results?)\b/i, name: 'dots' },
];

export function resolveMobileEmptyIllustration(hints: {
  illustration?: MobileEmptyIllustrationName;
  title?: string;
  message?: string;
}): MobileEmptyIllustrationName {
  if (hints.illustration && hints.illustration in MOBILE_EMPTY_ILLUSTRATIONS) {
    return hints.illustration;
  }
  const combined = [hints.title, hints.message].filter(Boolean).join(' ');
  if (combined) {
    for (const rule of KEYWORD_RULES) {
      if (rule.pattern.test(combined)) {
        return rule.name;
      }
    }
  }
  return 'default';
}
