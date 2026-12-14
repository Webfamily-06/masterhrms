/** Tiny colour helpers (Motion and GSAP interpolate plain rgb() strings). */
export function normalizeHex(input: string, fallback = '#0d6efd'): string {
  const s = (input || '').trim()
  if (s.startsWith('#')) {
    const raw = s.slice(1)
    if (raw.length === 3 && /^[0-9a-fA-F]{3}$/.test(raw)) {
      return '#' + raw.split('').map((c) => c + c).join('')
    }
    if (raw.length >= 6 && /^[0-9a-fA-F]{6}/.test(raw)) {
      return '#' + raw.slice(0, 6)
    }
  }
  const rgbMatch = s.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i)
  if (rgbMatch) {
    const to2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
    return `#${to2(Number(rgbMatch[1]))}${to2(Number(rgbMatch[2]))}${to2(Number(rgbMatch[3]))}`
  }
  return fallback
}

export function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHex(hex)
  const n = parseInt(norm.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function mix(a: string, b: string, t: number): string {
  const ca = hexToRgb(a)
  const cb = hexToRgb(b)
  const clamped = Math.max(0, Math.min(1, t))
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * clamped))
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}

export function toHex(color: string): string {
  return normalizeHex(color)
}

export const lighten = (hex: string, t: number) => mix(hex, '#ffffff', t)
export const darken = (hex: string, t: number) => mix(hex, '#000000', t)

export function alpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}
