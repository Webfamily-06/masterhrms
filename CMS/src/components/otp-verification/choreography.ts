'use client'

import gsap from 'gsap'
import { createRandom } from '../starloom/random'
import { SLOT_GAP, SLOT_W } from './layout'

type Q = (selector: string) => Element[]

export const PARTICLE_COUNT = 30

export interface ParticleSpec {
  angle: number
  distance: number
  size: number
  delay: number
  duration: number
  spin: number
  kind: 'dot' | 'spark' | 'ring'
  color: string
}

export function makeParticles(seed = 7): ParticleSpec[] {
  const rnd = createRandom(seed)
  const palette = ['#22C55E', '#4ADE80', '#86EFAC', '#16A34A', '#BBF7D0', '#34D399']
  return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
    const base = (i / PARTICLE_COUNT) * Math.PI * 2
    const kind = i % 5 === 0 ? 'spark' : i % 7 === 3 ? 'ring' : 'dot'
    return {
      angle: base + rnd.range(-0.18, 0.18),
      distance: rnd.range(95, 185),
      size: kind === 'spark' ? rnd.range(12, 16) : kind === 'ring' ? rnd.range(8, 11) : rnd.range(5, 9),
      delay: rnd.range(0, 0.12),
      duration: rnd.range(0.85, 1.2),
      spin: rnd.range(-160, 160),
      kind,
      color: rnd.pick(palette),
    }
  })
}

interface Hooks {
  particles: boolean
  reduce: boolean
  specs: ParticleSpec[]
}

const parts = (q: Q) => ({
  row: q('[data-part="row"]')[0],
  slots: q('[data-part="slot"]'),
  shieldPop: q('[data-part="shield-pop"]')[0],
  skinIdle: q('[data-part="skin-idle"]')[0],
  skinOk: q('[data-part="skin-ok"]')[0],
  skinErr: q('[data-part="skin-err"]')[0],
  sheen: q('[data-part="sheen"]')[0],
  lock: q('[data-part="glyph-lock"]')[0],
  check: q('[data-part="glyph-check"]')[0],
  crossA: q('[data-part="cross-a"]')[0],
  crossB: q('[data-part="cross-b"]')[0],
  rings: q('[data-part="ring"]'),
  halo: q('[data-part="halo"]')[0],
  particles: q('[data-part="particle"]'),
  shocks: q('[data-part="row-shock"]'),
})

export function verifyingTimeline(q: Q, reduce: boolean) {
  const p = parts(q)
  const tl = gsap.timeline({ repeat: -1 })
  if (reduce) return tl
  if (p.sheen) tl.fromTo(p.sheen, { x: -20, opacity: 0.9 }, { x: 190, duration: 0.85, ease: 'power2.inOut' }, 0)
  if (p.shieldPop) tl.to(p.shieldPop, { keyframes: { scale: [1, 1.035, 1], easeEach: 'sine.inOut' }, duration: 0.85 }, 0)
  return tl
}

export function successTimeline(
  q: Q,
  root: HTMLElement,
  { particles, reduce, specs }: Hooks,
  onVerified: () => void,
) {
  const p = parts(q)
  const tl = gsap.timeline()

  tl.set(root, { '--glow-c': '#22C55E' }, 0)
  if (p.sheen) tl.to(p.sheen, { opacity: 0, duration: 0.2 }, 0)

  if (p.slots.length) {
    tl.to(p.slots, { '--t': 1, duration: 0.3, ease: 'power2.out', stagger: 0.06 }, 0)
    if (!reduce) {
      tl.to(
        p.slots,
        { keyframes: { y: [0, -5, 0], scale: [1, 1.08, 1], easeEach: 'sine.inOut' }, duration: 0.36, stagger: 0.06 },
        0,
      )
    }
  }

  if (p.skinOk) tl.to(p.skinOk, { opacity: 1, duration: 0.38, ease: 'power2.inOut' }, 0.32)
  if (p.lock) tl.to(p.lock, { scale: 0.3, opacity: 0, duration: 0.22, ease: 'power2.in', transformOrigin: '50% 60%' }, 0.34)
  if (p.check) {
    tl.fromTo(p.check, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.inOut', immediateRender: false }, 0.5)
  }

  if (!reduce && p.shieldPop) {
    tl.to(p.shieldPop, { keyframes: { scale: [1, 1.14, 0.97, 1], easeEach: 'sine.inOut' }, duration: 0.52 }, 1.0)
  }

  tl.to(root, { '--glow': 1, duration: 0.3, ease: 'power2.out' }, 1.05)
  tl.to(root, { '--glow': 0.28, duration: 1.0, ease: 'power2.inOut' }, 1.4)

  if (!reduce) {
    if (p.halo) {
      tl.fromTo(
        p.halo,
        { scale: 0.4, opacity: 0 },
        { keyframes: { scale: [0.4, 1.5, 1.8], opacity: [0, 0.85, 0], easeEach: 'power2.out' }, duration: 1.0, immediateRender: false },
        1.06,
      )
    }
    p.rings.forEach((ring, i) => {
      tl.fromTo(
        ring,
        { scale: 0.75, opacity: 0.8 },
        { scale: 3.4 + i * 0.45, opacity: 0, duration: 1.15, ease: 'power2.out', immediateRender: false },
        1.1 + i * 0.14,
      )
    })
  }
  if (particles && !reduce) {
    p.particles.forEach((el, i) => {
      const s = specs[i]
      if (!s) return
      const st = { p: 0 }
      const dx = Math.cos(s.angle) * s.distance
      const dy = Math.sin(s.angle) * s.distance * 0.92
      tl.to(
        st,
        {
          p: 1,
          duration: s.duration,
          ease: 'none',
          onUpdate: () => {
            const t = st.p
            const e = 1 - Math.pow(1 - t, 3)
            gsap.set(el, {
              x: dx * e,
              y: dy * e + 44 * t * t,
              scale: t < 0.12 ? t / 0.12 : 1 - Math.max(0, t - 0.55) * 1.5,
              opacity: t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4,
              rotation: s.spin * t,
            })
          },
        },
        1.14 + s.delay,
      )
    })
  }

  tl.call(onVerified, [], 1.65)
  const rowCentre = (p.slots.length * SLOT_W + Math.max(0, p.slots.length - 1) * SLOT_GAP) / 2
  p.slots.forEach((slot, i) => {
    const cx = i * (SLOT_W + SLOT_GAP) + SLOT_W / 2
    tl.to(
      slot,
      { x: rowCentre - cx, scale: 0.6, opacity: 0, duration: 0.44, ease: 'power3.inOut' },
      1.65 + Math.abs(i - 2.5) * 0.02,
    )
  })

  return tl
}

export function failureTimeline(
  q: Q,
  root: HTMLElement,
  { reduce }: Hooks,
  cb: { onFailure: () => void; onClearOne: () => void; onRetry: () => void },
) {
  const p = parts(q)
  const tl = gsap.timeline()

  tl.set(root, { '--glow-c': '#EF4444' }, 0)
  if (p.sheen) tl.to(p.sheen, { opacity: 0, duration: 0.15 }, 0)
  tl.call(cb.onFailure, [], 0.04)

  if (p.slots.length) tl.to(p.slots, { '--e': 1, duration: 0.2, ease: 'power2.out', stagger: 0.025 }, 0)
  if (!reduce && p.row) {
    tl.to(p.row, { keyframes: { x: [0, -14, 12, -9, 6, -3.5, 1.5, 0], easeEach: 'sine.inOut' }, duration: 0.56 }, 0)
  }

  if (p.skinErr) tl.to(p.skinErr, { opacity: 1, duration: 0.24, ease: 'power2.out' }, 0)
  if (p.lock) tl.to(p.lock, { scale: 0.3, opacity: 0, duration: 0.18, ease: 'power2.in', transformOrigin: '50% 60%' }, 0)
  if (p.crossA) tl.fromTo(p.crossA, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.24, ease: 'power2.out', immediateRender: false }, 0.14)
  if (p.crossB) tl.fromTo(p.crossB, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.24, ease: 'power2.out', immediateRender: false }, 0.3)

  if (!reduce) {
    if (p.shieldPop) {
      tl.to(
        p.shieldPop,
        { keyframes: { rotation: [0, -9, 8, -5, 3, 0], easeEach: 'sine.inOut' }, duration: 0.6, transformOrigin: '50% 70%' },
        0.06,
      )
    }
    p.shocks.forEach((s, i) => {
      tl.fromTo(
        s,
        { scaleX: 1, scaleY: 1, opacity: 0.85 },
        { scaleX: 1.14 + i * 0.05, scaleY: 1.75 + i * 0.4, opacity: 0, duration: 0.75, ease: 'power2.out', immediateRender: false },
        0.05 + i * 0.14,
      )
    })
  }
  tl.to(root, { '--glow': 0.9, duration: 0.2, ease: 'power2.out' }, 0.02)
  tl.to(root, { '--glow': 0, duration: 1.0, ease: 'power2.inOut' }, 0.3)

  const count = Math.max(1, p.slots.length)
  for (let k = 0; k < count; k++) tl.call(cb.onClearOne, [], 1.15 + k * 0.06)
  if (p.slots.length) tl.to([...p.slots].reverse(), { '--e': 0, duration: 0.36, ease: 'power2.inOut', stagger: 0.06 }, 1.17)

  if (p.skinErr) tl.to(p.skinErr, { opacity: 0, duration: 0.44, ease: 'power2.inOut' }, 1.6)
  if (p.crossA && p.crossB) tl.to([p.crossA, p.crossB], { strokeDashoffset: 1, duration: 0.22, ease: 'power2.in' }, 1.6)
  if (p.lock) tl.to(p.lock, { scale: 1, opacity: 1, duration: 0.4, ease: 'back.out(2)' }, 1.76)
  tl.call(cb.onRetry, [], 1.88)
  return tl
}

export function resetParts(q: Q, root: HTMLElement) {
  const p = parts(q)
  const targets = [root, p.row, ...p.slots, p.shieldPop, p.sheen, p.halo, ...p.rings, ...p.particles, ...p.shocks].filter(Boolean)
  gsap.killTweensOf(targets)
  gsap.set(root, { '--glow': 0, '--glow-c': '#22C55E' })
  if (p.row) gsap.set(p.row, { x: 0 })
  if (p.slots.length) gsap.set(p.slots, { '--t': 0, '--e': 0, x: 0, y: 0, scale: 1, opacity: 1 })
  if (p.shieldPop) gsap.set(p.shieldPop, { scale: 1, rotation: 0 })
  if (p.skinIdle) gsap.set(p.skinIdle, { opacity: 1 })
  const fadeSkins = [p.skinOk, p.skinErr].filter(Boolean)
  if (fadeSkins.length) gsap.set(fadeSkins, { opacity: 0 })
  if (p.sheen) gsap.set(p.sheen, { opacity: 0, x: 0 })
  if (p.lock) gsap.set(p.lock, { scale: 1, opacity: 1 })
  const strokes = [p.check, p.crossA, p.crossB].filter(Boolean)
  if (strokes.length) gsap.set(strokes, { strokeDashoffset: 1 })
  const fx = [p.halo, ...p.rings, ...p.particles, ...p.shocks].filter(Boolean)
  if (fx.length) gsap.set(fx, { opacity: 0 })
}
