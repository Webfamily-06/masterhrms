'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import gsap from 'gsap'
import { createRandom } from '../starloom/random'
import {
  commonTimeline,
  createMeter,
  lockCloseTimeline,
  lockOpenTimeline,
  makeParticles,
  nudgeLock,
  rejectTimeline,
  resetLock,
  successTimeline,
  type Meter,
} from './choreography'
import { DEFAULT_MIN_LENGTH, MAX_LENGTH, MIN_LEVEL, NOISE, estimate, getRules, suggestPassword, type RuleId } from './strength'

export type Stage = 'entry' | 'saving' | 'saved'

export interface PasswordHandle {
  focus(): void
  type(text: string): void
  backspace(): void
  toggleReveal(): void
  suggest(seed?: number): void
  reject(message?: string): void
  submit(): void
  reset(): void
}

const ruleWords: Record<RuleId, string> = {
  length: 'more characters',
  case: 'a capital letter',
  number: 'a number',
  symbol: 'a symbol',
}

function joinWords(ids: RuleId[]) {
  const w = ids.map((id) => ruleWords[id])
  return w.length <= 1 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`
}

export function usePasswordFlow({
  rootRef,
  accent,
  theme,
  particles,
  tube,
  minLength = DEFAULT_MIN_LENGTH,
  defaultRevealed = false,
  value,
  onChange,
  onSuggest,
  onSubmit,
  onSaved,
}: {
  rootRef: RefObject<HTMLDivElement | null>
  accent: string
  theme: 'light' | 'dark'
  particles: boolean
  tube: { width: number; height: number }
  minLength?: number
  defaultRevealed?: boolean
  value?: string
  onChange?: (password: string) => void
  onSuggest?: (password: string) => void
  onSubmit?: (password: string) => Promise<void> | void
  onSaved?: (r: { savedAt: Date; password: string }) => void
}) {
  const isControlled = value !== undefined
  const [internalPassword, setInternalPassword] = useState('')
  const password = isControlled ? value : internalPassword

  const [revealed, setRevealed] = useState(defaultRevealed)
  const [stage, setStage] = useState<Stage>('entry')
  const [focused, setFocused] = useState(false)
  const [touched, setTouched] = useState(false)
  const [rejects, setRejects] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [scramble, setScramble] = useState<{ text: string; resolved: number } | null>(null)

  const reduce = useReducedMotion() ?? false
  const specs = useMemo(() => makeParticles(4), [])
  const rulesList = useMemo(() => getRules(minLength), [minLength])
  const strength = useMemo(() => estimate(password, minLength), [password, minLength])
  const locked = strength.level === 4

  const pwRef = useRef(password)
  const stageRef = useRef(stage)
  const busyRef = useRef(false)
  pwRef.current = password
  stageRef.current = stage
  const inputRef = useRef<HTMLInputElement>(null)
  const meterRef = useRef<Meter | null>(null)
  const lockTl = useRef<gsap.core.Timeline | null>(null)
  const fxTl = useRef<gsap.core.Timeline | null>(null)
  const scrambleTw = useRef<gsap.core.Tween | null>(null)
  const runRef = useRef(0)
  const accentRef = useRef(accent)
  const darkRef = useRef(theme === 'dark')
  const cbsRef = useRef({ onChange, onSuggest, onSubmit, onSaved })
  accentRef.current = accent
  darkRef.current = theme === 'dark'
  cbsRef.current = { onChange, onSuggest, onSubmit, onSaved }

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    resetLock(root, false)
    meterRef.current = createMeter({
      root,
      width: tube.width,
      height: tube.height,
      reduce,
      accent: () => accentRef.current,
      dark: () => darkRef.current,
    })
    return () => {
      meterRef.current?.kill()
      meterRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce])

  useEffect(() => meterRef.current?.refresh(), [accent, theme])

  const resizeTube = (w: number, h?: number) => {
    meterRef.current?.resize(w, h)
  }

  const scrambling = scramble !== null
  useEffect(() => {
    meterRef.current?.set(strength.fill, password.length > 0 || scrambling)
  }, [strength.fill, password.length, scrambling])

  const lastLevel = useRef(0)
  const wasCommon = useRef(false)
  useEffect(() => {
    const root = rootRef.current
    const prev = lastLevel.current
    lastLevel.current = password.length ? strength.level : 0
    const common = strength.common
    const becameCommon = common && !wasCommon.current
    wasCommon.current = common
    if (!root || stageRef.current !== 'entry') return
    if (becameCommon) {
      fxTl.current?.kill()
      fxTl.current = commonTimeline(root, reduce)
      return
    }
    if (password.length && strength.level !== prev && strength.level < 4 && !common) {
      nudgeLock(root, strength.level > prev, reduce)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strength.level, strength.common, password.length])

  const wasLocked = useRef(false)
  useEffect(() => {
    const root = rootRef.current
    if (!root || locked === wasLocked.current) return
    wasLocked.current = locked
    lockTl.current?.kill()
    if (locked) {
      lockTl.current = lockCloseTimeline(root, { particles, reduce, specs })
      meterRef.current?.sweep(0.04)
    } else {
      lockTl.current = lockOpenTimeline(root, reduce)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked])

  useEffect(
    () => () => {
      runRef.current++
      lockTl.current?.kill()
      fxTl.current?.kill()
      scrambleTw.current?.kill()
    },
    [],
  )

  const editable = stage === 'entry' && !scramble

  function focus() {
    if (stageRef.current !== 'entry') return
    setFocused(true)
    inputRef.current?.focus({ preventScroll: true })
  }

  function setPasswordValue(clean: string) {
    pwRef.current = clean
    if (!isControlled) setInternalPassword(clean)
    cbsRef.current.onChange?.(clean)
  }

  function apply(next: string) {
    const clean = next.replace(/[\r\n\t]/g, '').slice(0, MAX_LENGTH)
    setPasswordValue(clean)
    setError(null)
  }

  function type(text: string) {
    if (stageRef.current !== 'entry' || busyRef.current) return
    apply(pwRef.current + text)
  }

  function backspace() {
    if (stageRef.current !== 'entry' || busyRef.current) return
    apply(pwRef.current.slice(0, -1))
  }

  function suggest(seed?: number) {
    if (stageRef.current !== 'entry' || busyRef.current) return
    const target = suggestPassword(seed === undefined ? undefined : createRandom(seed).next)
    busyRef.current = true
    setRevealed(true)
    setError(null)
    focus()
    const noise = createRandom(seed ?? 99)
    const pool = Array.from({ length: 64 }, () => NOISE[Math.floor(noise.next() * NOISE.length)])
    const n = target.length
    const from = pwRef.current.length
    const APPEAR = 0.14
    const STEP = 0.05
    const total = APPEAR + 0.1 + n * STEP
    const o = { t: 0 }
    let shown = -1
    scrambleTw.current?.kill()
    const update = () => {
      const t = o.t * total
      const visible = Math.min(n, Math.max(from, Math.ceil((t / APPEAR) * n)))
      const resolved = Math.max(0, Math.min(n, Math.floor((t - APPEAR - 0.1) / STEP) + 1))
      const tick = Math.floor(t / 0.05)
      let text = target.slice(0, resolved)
      for (let i = resolved; i < visible; i++) text += pool[(i * 7 + tick * 13) % pool.length]
      setScramble({ text, resolved })
      if (resolved !== shown) {
        shown = resolved
        setPasswordValue(target.slice(0, resolved))
      }
    }
    if (reduce) {
      busyRef.current = false
      apply(target)
      cbsRef.current.onSuggest?.(target)
      return
    }
    scrambleTw.current = gsap.to(o, {
      t: 1,
      duration: total,
      ease: 'none',
      onUpdate: update,
      onComplete: () => {
        busyRef.current = false
        setScramble(null)
        apply(target)
        cbsRef.current.onSuggest?.(target)
      },
    })
  }

  function reject(customMessage?: string) {
    const root = rootRef.current
    setTouched(true)
    setRejects((n) => n + 1)
    const s = estimate(pwRef.current, minLength)
    setError(
      customMessage ??
        (s.common
          ? 'Too common — choose a more unique password.'
          : `Add ${joinWords(s.missing.length ? s.missing : ['length'])} to continue.`),
    )
    if (root) {
      fxTl.current?.kill()
      fxTl.current = rejectTimeline(root, reduce)
    }
    meterRef.current?.kick(1.4)
    focus()
  }

  function submit() {
    const root = rootRef.current
    if (!root || stageRef.current !== 'entry' || busyRef.current || !pwRef.current.length) return
    setTouched(true)
    const s = estimate(pwRef.current, minLength)
    if (s.level < MIN_LEVEL) {
      reject()
      return
    }
    const run = ++runRef.current
    stageRef.current = 'saving'
    setStage('saving')
    setRevealed(false)
    setFocused(false)
    inputRef.current?.blur()

    const submitted = pwRef.current
    const job = cbsRef.current.onSubmit
      ? Promise.resolve(cbsRef.current.onSubmit(submitted))
      : new Promise<void>((resolve) => window.setTimeout(resolve, 600))

    job.then(
      () => {
        if (run !== runRef.current || !rootRef.current) return
        stageRef.current = 'saved'
        setStage('saved')
        cbsRef.current.onSaved?.({ savedAt: new Date(), password: submitted })
        fxTl.current?.kill()
        fxTl.current = successTimeline(rootRef.current, meterRef.current, { particles, reduce, specs })
      },
      (err: unknown) => {
        if (run !== runRef.current) return
        stageRef.current = 'entry'
        setStage('entry')
        reject(err instanceof Error ? err.message : 'Unable to save password')
      },
    )
  }

  function reset() {
    runRef.current++
    busyRef.current = false
    scrambleTw.current?.kill()
    lockTl.current?.kill()
    fxTl.current?.kill()
    if (rootRef.current) resetLock(rootRef.current, false)
    wasLocked.current = false
    stageRef.current = 'entry'
    setPasswordValue('')
    setScramble(null)
    setRevealed(defaultRevealed)
    setStage('entry')
    setTouched(false)
    setError(null)
    setRejects(0)
    setFocused(false)
  }

  const handle: PasswordHandle = {
    focus,
    type,
    backspace,
    toggleReveal: () => setRevealed((v) => !v),
    suggest,
    reject,
    submit,
    reset,
  }

  const showErrorAfterInteraction = error !== null || (touched && !focused && password.length > 0 && strength.level < 2)
  const status: { kind: 'hint' | 'crack' | 'warn' | 'error' | 'saved'; text: string } =
    stage !== 'entry'
      ? { kind: 'saved', text: stage === 'saved' ? 'Saved with end-to-end encryption' : 'Encrypting and saving…' }
      : error
        ? { kind: 'error', text: error }
        : strength.common
          ? { kind: 'warn', text: 'Too common — easy to guess' }
          : password.length
            ? { kind: 'crack', text: strength.crack }
            : { kind: 'hint', text: `Use ${rulesList[0].label} with mixed case, number & symbol.` }

  return {
    password,
    display: scramble?.text ?? password,
    resolved: scramble ? scramble.resolved : Infinity,
    scrambling: !!scramble,
    revealed,
    setRevealed,
    stage,
    focused,
    setFocused,
    touched,
    setTouched,
    showErrorAfterInteraction,
    minLength,
    rulesList,
    strength,
    locked,
    rejects,
    refused: error !== null,
    status,
    editable,
    reduce,
    specs,
    inputRef,
    apply,
    focus,
    resizeTube,
    handle,
  }
}

export type PasswordFlow = ReturnType<typeof usePasswordFlow>
