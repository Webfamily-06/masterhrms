import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  asRecordList,
  canFulfillEngagementRedemption,
  canReviewBenefitClaim,
  extractEmailAddress,
  htmlToReadableText,
  normalizeHelpdeskStatus,
  resolveMailBodyText,
  resolveMeetingProviderForMode,
} from '../utils/contract-helpers.ts';
import { resolveDeviceTimeZone } from '../utils/calendar.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

test('asRecordList extracts server-canonical keys across ESS & HR response payloads', () => {
  const engagement = {
    socialPosts: [{ id: 'p1', content: 'Welcome' }],
    activePolls: [{ id: 'pl1', question: 'Lunch?' }],
    pendingSurveys: [{ id: 's1', title: 'Q2 Pulse' }],
  };
  assert.equal(asRecordList(engagement, ['socialPosts', 'wall', 'posts']).length, 1);
  assert.equal(asRecordList(engagement, ['activePolls', 'polls']).length, 1);
  assert.equal(asRecordList(engagement, ['pendingSurveys', 'surveys']).length, 1);

  const career = {
    assessments: [{ id: 'a1', skill: { name: 'TypeScript' } }],
    nominations: [{ id: 'n1', criticalRole: { title: 'VP Eng' } }],
  };
  assert.equal(asRecordList(career, ['assessments', 'skills']).length, 1);
  assert.equal(asRecordList(career, ['nominations', 'nextRoles', 'careerPaths']).length, 1);

  assert.equal(asRecordList({ logs: [{ id: 'l1' }] }, ['logs', 'messages']).length, 1);
  assert.equal(
    asRecordList({ flightRiskWatchlist: [{ employeeId: 'e1' }] }, ['flightRiskWatchlist', 'flightRisks']).length,
    1
  );
  assert.equal(asRecordList({ actionLog: [{ id: 'act1' }] }, ['actionLog', 'recentActions', 'actions']).length, 1);
  assert.equal(asRecordList({ integrations: [{ integrationKey: 'tally' }] }, ['integrations', 'configs']).length, 1);
  assert.equal(asRecordList({ cards: [{ employeeId: 'f1' }] }, ['cards', 'agents', 'live']).length, 1);
  assert.equal(asRecordList({ calendarTasks: [{ id: 'ct1' }] }, ['calendarTasks', 'calendar']).length, 1);
  assert.equal(asRecordList({ records: [{ id: 'dr1' }] }, ['records', 'reports', 'data', 'items']).length, 1);
  assert.deepEqual(asRecordList(null, ['records']), []);
});

test('extractEmailAddress parses clean addresses from RFC-style From headers', () => {
  assert.equal(extractEmailAddress('Jane Doe <jane.doe@acme.com>'), 'jane.doe@acme.com');
  assert.equal(extractEmailAddress('"HR, Payroll" <payroll@company.co.in>'), 'payroll@company.co.in');
  assert.equal(extractEmailAddress('<support@masterhrms.com>'), 'support@masterhrms.com');
  assert.equal(extractEmailAddress('plain.user@example.org'), 'plain.user@example.org');
  assert.equal(extractEmailAddress('   '), '');
  assert.equal(extractEmailAddress(undefined), '');
});

test('htmlToReadableText and resolveMailBodyText render HTML-only emails cleanly', () => {
  const html = `
    <html>
      <head><style>body { color: red; }</style><script>alert(1)</script></head>
      <body>
        <p>Hello&nbsp;Team &amp; Partners,</p>
        <div>Your payslip is ready:</div>
        <ul><li>Net Pay: &#x20B9;85,000</li><li>Status: &quot;Paid&quot;</li></ul>
        <p>Thanks,<br/>HR &amp; Payroll</p>
      </body>
    </html>
  `;
  const rendered = htmlToReadableText(html);
  assert.equal(rendered.includes('alert(1)'), false);
  assert.equal(rendered.includes('color: red'), false);
  assert.equal(rendered.includes('Hello Team & Partners,'), true);
  assert.equal(rendered.includes('• Net Pay: ₹85,000'), true);
  assert.equal(rendered.includes('Status: "Paid"'), true);
  assert.equal(rendered.includes('Thanks,\nHR & Payroll'), true);

  // Prefers plain text when present, falls back to stripped HTML, then snippet
  assert.equal(
    resolveMailBodyText({ text: 'Plain body', html: '<p>HTML body</p>', snippet: 'Snippet' }),
    'Plain body'
  );
  assert.equal(
    resolveMailBodyText({ text: '   ', html: '<p>HTML fallback</p>', snippet: 'Snippet' }),
    'HTML fallback'
  );
  assert.equal(
    resolveMailBodyText({ text: '', html: '', snippet: 'Short preview' }),
    'Short preview'
  );
});

test('engagement redemption and benefit claim predicates match backend workflow statuses', () => {
  assert.equal(canFulfillEngagementRedemption('requested'), true);
  assert.equal(canFulfillEngagementRedemption('REQUESTED'), true);
  assert.equal(canFulfillEngagementRedemption('pending'), false);
  assert.equal(canFulfillEngagementRedemption('fulfilled'), false);
  assert.equal(canFulfillEngagementRedemption('rejected'), false);

  assert.equal(canReviewBenefitClaim('submitted'), true);
  assert.equal(canReviewBenefitClaim('under_review'), true);
  assert.equal(canReviewBenefitClaim('UNDER_REVIEW'), true);
  assert.equal(canReviewBenefitClaim('pending'), false);
  assert.equal(canReviewBenefitClaim('approved'), false);
  assert.equal(canReviewBenefitClaim('settled'), false);
  assert.equal(canReviewBenefitClaim('rejected'), false);
});

test('resolveMeetingProviderForMode never fabricates Zoom links for in-person or unconfigured meetings', () => {
  assert.equal(resolveMeetingProviderForMode('in_person', 'zoom'), null);
  assert.equal(resolveMeetingProviderForMode('online', 'google-meet'), 'google-meet');
  assert.equal(resolveMeetingProviderForMode('hybrid', 'microsoft-teams'), 'microsoft-teams');
  assert.equal(resolveMeetingProviderForMode('online', ''), null);
  assert.equal(resolveMeetingProviderForMode('online', 'invalid-provider'), null);
});

test('normalizeHelpdeskStatus normalizes stage names cleanly', () => {
  assert.equal(normalizeHelpdeskStatus('In Progress'), 'in_progress');
  assert.equal(normalizeHelpdeskStatus('RESOLVED'), 'resolved');
});

test('timezone helper returns a valid IANA zone or UTC and hrms-api/app-store have no hardcoded Asia/Kolkata default', () => {
  const tz = resolveDeviceTimeZone();
  assert.equal(typeof tz, 'string');
  assert.ok(tz.length > 0);

  const apiSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'services/hrms-api.ts'), 'utf8');
  const storeSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'store/app-store.ts'), 'utf8');
  assert.equal(apiSrc.includes("'Asia/Kolkata'"), false);
  assert.equal(storeSrc.includes("'Asia/Kolkata'"), false);
});

test('LightTheme semantic ink tokens and BrandColors.indigo meet WCAG AA >= 4.5:1 contrast', () => {
  const tokensSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'theme/tokens.ts'), 'utf8');

  const extractToken = (blockStart, key) => {
    const startIdx = tokensSrc.indexOf(blockStart);
    assert.ok(startIdx >= 0, `Missing block ${blockStart}`);
    const slice = tokensSrc.slice(startIdx, startIdx + 1200);
    const match = new RegExp(`${key}:\\s*'(#[0-9A-Fa-f]{6})'`).exec(slice);
    assert.ok(match, `Missing hex token ${key} in ${blockStart}`);
    return match[1];
  };

  const lum = (hex) => {
    const [r, g, b] = hex
      .replace('#', '')
      .match(/.{2}/g)
      .map((pair) => {
        const v = Number.parseInt(pair, 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const l1 = lum(a);
    const l2 = lum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  const indigo = extractToken('export const BrandColors', 'indigo');
  assert.ok(contrast(indigo, '#FFFFFF') >= 4.5, `BrandColors.indigo (${indigo}) failed 4.5:1 on white`);

  const pairs = [
    ['success', 'bgSuccessSoft'],
    ['warning', 'bgWarningSoft'],
    ['danger', 'bgDangerSoft'],
    ['accentViolet', 'bgVioletSoft'],
    ['accentInfo', 'bgInfoSoft'],
  ];
  for (const [inkKey, softBgKey] of pairs) {
    const ink = extractToken('export const LightTheme', inkKey);
    const softBg = extractToken('export const LightTheme', softBgKey);
    assert.ok(contrast(ink, '#FFFFFF') >= 4.5, `LightTheme.${inkKey} (${ink}) failed 4.5:1 on #FFFFFF`);
    assert.ok(contrast(ink, softBg) >= 4.5, `LightTheme.${inkKey} (${ink}) failed 4.5:1 on ${softBgKey} (${softBg})`);
  }
});
