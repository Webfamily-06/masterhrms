import type { BadgeTone } from '@/components/ui/badge';

export function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

export function asNum(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return fallback;
}

export function formatCurrency(amount: number): string {
  return `₹ ${Math.round(amount).toLocaleString('en-IN')}`;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatShortDate(value: unknown, fallback = '—'): string {
  const raw = asStr(value);
  if (!raw) return fallback;
  if (raw.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return raw.slice(0, 10);
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toISOString().slice(0, 10);
}

export function employeeDisplayName(record: Record<string, unknown>, fallback = 'Employee'): string {
  const direct = asStr(record.employeeName) || asStr(record.fullName) || asStr(record.name);
  if (direct) return direct;
  const emp = record.employee as Record<string, unknown> | undefined;
  if (emp && typeof emp === 'object') {
    const combined = `${asStr(emp.firstName)} ${asStr(emp.lastName)}`.trim();
    if (combined) return combined;
    const empFull = asStr(emp.fullName) || asStr(emp.name);
    if (empFull) return empFull;
  }
  const fn = `${asStr(record.firstName)} ${asStr(record.lastName)}`.trim();
  return fn || fallback;
}

export function statusTone(status: unknown): BadgeTone {
  const s = asStr(status).toLowerCase();
  if (
    s.includes('reject') ||
    s.includes('cancel') ||
    s.includes('absent') ||
    s.includes('fail') ||
    s.includes('terminat') ||
    s.includes('urgent') ||
    s.includes('high') ||
    s.includes('escalat')
  ) {
    return 'danger';
  }
  if (
    s.includes('pend') ||
    s.includes('wait') ||
    s.includes('draft') ||
    s.includes('review') ||
    s.includes('progress')
  ) {
    return 'warning';
  }
  if (
    s.includes('approv') ||
    s.includes('complet') ||
    s.includes('paid') ||
    s.includes('active') ||
    s.includes('confirm') ||
    s.includes('present') ||
    s.includes('acknowledg') ||
    s.includes('published') ||
    s.includes('resolv')
  ) {
    return 'success';
  }
  if (s.includes('open') || s.includes('schedul') || s.includes('info') || s.includes('submit')) {
    return 'info';
  }
  return 'neutral';
}
