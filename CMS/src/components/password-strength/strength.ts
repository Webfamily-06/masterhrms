export type RuleId = 'length' | 'case' | 'number' | 'symbol'

export const DEFAULT_MIN_LENGTH = 8
export const MAX_LENGTH = 64

export function getRules(minLength = DEFAULT_MIN_LENGTH): { id: RuleId; label: string; short: string }[] {
  return [
    { id: 'length', label: `${minLength}+ characters`, short: `${minLength}+ chars` },
    { id: 'case', label: 'Upper & lowercase', short: 'Aa' },
    { id: 'number', label: 'A number', short: '0–9' },
    { id: 'symbol', label: 'A symbol', short: '#$&' },
  ]
}

export const LEVELS = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'] as const
export const CRACK_TIME = ['instantly', 'about 2 minutes', 'about 5 hours', 'about 9 months', 'centuries'] as const
export const MIN_LEVEL = 3

const COMMON = new Set([
  'password', 'passw0rd', 'qwerty', 'qwertyuiop', 'letmein', 'iloveyou', 'welcome', 'admin', 'monkey',
  'dragon', 'football', 'baseball', 'sunshine', 'princess', 'abc', 'abcdef', 'login', 'master', 'hello',
  'freedom', 'whatever', 'trustno1', 'superman', 'starwars', 'secret', 'hrms', 'masterhrms',
])

export interface Strength {
  fill: number
  level: number
  label: (typeof LEVELS)[number]
  crack: (typeof CRACK_TIME)[number]
  rules: Record<RuleId, boolean>
  common: boolean
  missing: RuleId[]
}

export function estimate(pw: string, minLength = DEFAULT_MIN_LENGTH): Strength {
  const rulesList = getRules(minLength)
  const rules: Record<RuleId, boolean> = {
    length: pw.length >= minLength,
    case: /[a-z]/.test(pw) && /[A-Z]/.test(pw),
    number: /\d/.test(pw),
    symbol: /[^A-Za-z0-9]/.test(pw),
  }
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length
  const base = pw.toLowerCase().replace(/[^a-z]+$/g, '').replace(/^[^a-z]+/g, '')
  const common = pw.length > 0 && (COMMON.has(base) || /^(\d)\1+$/.test(pw) || /^(0?123456789?0?|987654321)$/.test(pw))
  const allMet = Object.values(rules).every(Boolean)

  let fill = 0
  if (pw.length) {
    const lengthSpan = Math.max(minLength + 2, 12)
    fill = (Math.min(pw.length, lengthSpan) / lengthSpan) * 0.55 + Math.max(0, classes - 1) * 0.12 + (rules.length ? 0.09 : 0)
    if (allMet) fill = 1
    fill = Math.max(0.07, Math.min(1, fill))
    if (common) fill = Math.min(fill, 0.1)
  }
  const level = !pw.length ? 0 : common ? 0 : allMet ? 4 : fill < 0.25 ? 0 : fill < 0.45 ? 1 : fill < 0.68 ? 2 : 3
  return {
    fill,
    level,
    label: LEVELS[level],
    crack: CRACK_TIME[level],
    rules,
    common,
    missing: rulesList.filter((r) => !rules[r.id]).map((r) => r.id),
  }
}

const LOWER = 'abcdefghijkmnopqrstuvwxyz'
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const DIGIT = '23456789'

export function secureRandom(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const a = new Uint32Array(1)
    crypto.getRandomValues(a)
    return a[0] / 2 ** 32
  }
  return Math.random()
}

export function suggestPassword(rand: () => number = secureRandom): string {
  const pick = (s: string) => s[Math.floor(rand() * s.length)]
  const groups = Array.from({ length: 3 }, () => Array.from({ length: 5 }, () => pick(LOWER)))
  const flat = (g: number, i: number) => g * 5 + i
  const slots = Array.from({ length: 15 }, (_, i) => i)
  const take = () => slots.splice(Math.floor(rand() * slots.length), 1)[0]
  const up = take()
  const dg = take()
  groups.forEach((g, gi) =>
    g.forEach((_, i) => {
      if (flat(gi, i) === up) g[i] = pick(UPPER)
      if (flat(gi, i) === dg) g[i] = pick(DIGIT)
    }),
  )
  return groups.map((g) => g.join('')).join('-')
}

export const NOISE = LOWER + UPPER + DIGIT + '#$%&*@!?'
