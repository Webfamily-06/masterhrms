export function normalizeHex(input: string, fallback = '#246BFD'): string {
  const s = (input || '').trim();
  if (s.startsWith('#')) {
    const raw = s.slice(1);
    if (raw.length === 3 && /^[0-9a-fA-F]{3}$/.test(raw)) {
      return '#' + raw.split('').map((c) => c + c).join('');
    }
    if (raw.length >= 6 && /^[0-9a-fA-F]{6}/.test(raw)) {
      return '#' + raw.slice(0, 6);
    }
  }
  return fallback;
}

export function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHex(hex);
  const n = parseInt(norm.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const clamped = Math.max(0, Math.min(1, t));
  const to2 = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  const r = ca[0] + (cb[0] - ca[0]) * clamped;
  const g = ca[1] + (cb[1] - ca[1]) * clamped;
  const bl = ca[2] + (cb[2] - ca[2]) * clamped;
  return `#${to2(r)}${to2(g)}${to2(bl)}`;
}

export const lightenHex = (hex: string, t: number) => mixHex(hex, '#FFFFFF', t);
export const darkenHex = (hex: string, t: number) => mixHex(hex, '#000000', t);

export function alphaHex(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export type PasswordRuleId = 'length' | 'case' | 'number' | 'symbol';

export const PASSWORD_LEVELS = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'] as const;
export const PASSWORD_CRACK_TIME = [
  'instantly',
  'about 2 minutes',
  'about 5 hours',
  'about 9 months',
  'centuries',
] as const;

const COMMON_PASSWORDS = new Set([
  'password', 'passw0rd', 'qwerty', 'qwertyuiop', 'letmein', 'iloveyou', 'welcome', 'admin', 'monkey',
  'dragon', 'football', 'baseball', 'sunshine', 'princess', 'abc', 'abcdef', 'login', 'master', 'hello',
  'freedom', 'whatever', 'trustno1', 'superman', 'starwars', 'secret', 'hrms', 'masterhrms',
]);

export interface PasswordStrengthResult {
  fill: number;
  level: number;
  label: (typeof PASSWORD_LEVELS)[number];
  crack: (typeof PASSWORD_CRACK_TIME)[number];
  rules: Record<PasswordRuleId, boolean>;
  common: boolean;
  missing: PasswordRuleId[];
  color: string;
}

const METER_STOPS: [number, string][] = [
  [0, '#FF3B30'],
  [0.28, '#FF6A1F'],
  [0.5, '#FFAE0F'],
  [0.72, '#A6D334'],
  [0.92, '#34C759'],
  [1, '#22C55E'],
];

export function meterColorForFill(fill: number): string {
  const v = Math.max(0, Math.min(1, fill));
  for (let i = 1; i < METER_STOPS.length; i++) {
    const [p1, c1] = METER_STOPS[i];
    const [p0, c0] = METER_STOPS[i - 1];
    if (v <= p1) return mixHex(c0, c1, (v - p0) / (p1 - p0));
  }
  return METER_STOPS[METER_STOPS.length - 1][1];
}

export function getPasswordRules(minLength = 8): { id: PasswordRuleId; label: string }[] {
  return [
    { id: 'length', label: `${minLength}+ characters` },
    { id: 'case', label: 'Upper & lowercase' },
    { id: 'number', label: 'A number' },
    { id: 'symbol', label: 'A symbol' },
  ];
}

export function estimatePasswordStrength(
  pw: string,
  minLength = 8,
  accentHex = '#246BFD',
): PasswordStrengthResult {
  const rulesList = getPasswordRules(minLength);
  const rules: Record<PasswordRuleId, boolean> = {
    length: pw.length >= minLength,
    case: /[a-z]/.test(pw) && /[A-Z]/.test(pw),
    number: /\d/.test(pw),
    symbol: /[^A-Za-z0-9]/.test(pw),
  };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  const base = pw.toLowerCase().replace(/[^a-z]+$/g, '').replace(/^[^a-z]+/g, '');
  const common =
    pw.length > 0 &&
    (COMMON_PASSWORDS.has(base) || /^(\d)\1+$/.test(pw) || /^(0?123456789?0?|987654321)$/.test(pw));
  const allMet = Object.values(rules).every(Boolean);

  let fill = 0;
  if (pw.length) {
    const span = Math.max(minLength + 2, 12);
    fill = (Math.min(pw.length, span) / span) * 0.55 + Math.max(0, classes - 1) * 0.12 + (rules.length ? 0.09 : 0);
    if (allMet) fill = 1;
    fill = Math.max(0.07, Math.min(1, fill));
    if (common) fill = Math.min(fill, 0.1);
  }
  const level = !pw.length ? 0 : common ? 0 : allMet ? 4 : fill < 0.25 ? 0 : fill < 0.45 ? 1 : fill < 0.68 ? 2 : 3;
  const color = pw.length ? meterColorForFill(fill) : normalizeHex(accentHex);

  return {
    fill,
    level,
    label: PASSWORD_LEVELS[level],
    crack: PASSWORD_CRACK_TIME[level],
    rules,
    common,
    missing: rulesList.filter((r) => !rules[r.id]).map((r) => r.id),
    color,
  };
}

const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGIT = '23456789';
export const SCRAMBLE_NOISE = LOWER + UPPER + DIGIT + '#$%&*@!?';

export function suggestStrongPassword(): string {
  const rand = () => Math.random();
  const pick = (s: string) => s[Math.floor(rand() * s.length)];
  const groups = Array.from({ length: 3 }, () => Array.from({ length: 5 }, () => pick(LOWER)));
  const flat = (g: number, i: number) => g * 5 + i;
  const slots = Array.from({ length: 15 }, (_, i) => i);
  const take = () => slots.splice(Math.floor(rand() * slots.length), 1)[0];
  const up = take();
  const dg = take();
  groups.forEach((g, gi) =>
    g.forEach((_, i) => {
      if (flat(gi, i) === up) g[i] = pick(UPPER);
      if (flat(gi, i) === dg) g[i] = pick(DIGIT);
    }),
  );
  return groups.map((g) => g.join('')).join('-');
}
