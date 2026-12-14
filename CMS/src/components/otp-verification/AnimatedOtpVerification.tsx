'use client'

import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type FormEvent, type Ref } from 'react'
import { AnimatePresence, motion, useAnimate, useReducedMotion } from 'motion/react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { ArrowRight, CircleAlert, ShieldCheck, X } from 'lucide-react'
import { spring } from '../starloom/tokens'
import { alpha } from '../starloom/color'
import { useStarloomTheme, type StarloomThemeMode } from '../starloom/theme'
import { Shield } from './Shield'
import { failureTimeline, makeParticles, resetParts, successTimeline, verifyingTimeline } from './choreography'
import { BUTTON_H, CONTENT_W, SLOT_COUNT, SLOT_H, SLOT_W, slotX } from './layout'

if (typeof window !== 'undefined') {
  gsap.registerPlugin(useGSAP)
}

export interface OtpHandle {
  focus(): void
  typeDigit(digit: string): void
  backspace(): void
  submit(): void
  triggerSuccess(): void
  triggerFailure(message?: string): void
  reset(): void
}

export type OtpVerifyResult = boolean | { ok: boolean; error?: string; attemptsLeft?: number } | void

export interface AnimatedOtpVerificationProps {
  ref?: Ref<OtpHandle>
  theme?: StarloomThemeMode
  accent?: string
  particles?: boolean
  autoFocus?: boolean
  /** Embedded mode omits the outer floating card background/shadow so it nests cleanly inside modals or forms. */
  embedded?: boolean
  /** Show the animated 3D Shield emblem above the digits (default true). */
  showShield?: boolean
  /** Render the morphing Verify / Continue action button (set false when an external form submit button submits the OTP). */
  showSubmitButton?: boolean
  /** Render the Resend countdown line. */
  showResend?: boolean
  /** Wrap controls in a semantic <form> element (set false if already nested inside a parent <form>). */
  asForm?: boolean
  /** Controlled value for external form integration. */
  value?: string
  onChange?: (code: string) => void
  /** Async verification callback — drives the Shield verifying sweep, green celebration, or red shake + drain. */
  onVerify?: (code: string) => Promise<OtpVerifyResult> | OtpVerifyResult
  /** Called when the user clicks "Continue" after verified celebration (or automatically if autoContinueMs is set). */
  onContinue?: () => void
  /** Automatically call onContinue after verification celebration finishes (ms). */
  autoContinueMs?: number
  /** Async resend callback. */
  onResend?: () => Promise<void> | void
  /** Initial resend cooldown in seconds (0 = ready to click immediately). */
  initialResendSeconds?: number
  title?: string
  subtitle?: string
  verifiedTitle?: string
  verifiedSubtitle?: string
  submitLabel?: string
  continueLabel?: string
  errorMessage?: string | null
  disabled?: boolean
  className?: string
  inputId?: string
  inputTestId?: string
}

type Stage = 'entry' | 'verifying' | 'success' | 'verified' | 'failure' | 'retry'

const GREEN = '#22C55E'
const RED = '#EF4444'

const swap = {
  initial: { opacity: 0, y: 10, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  exit: { opacity: 0, y: -10, filter: 'blur(6px)', transition: { duration: 0.22, delay: 0 } },
  transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] as const },
}

const fade = {
  initial: { opacity: 0, scale: 0.6 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.6, transition: { duration: 0.12 } },
  transition: { duration: 0.2 },
}

export function AnimatedOtpVerification({
  ref,
  theme: overrideTheme,
  accent: overrideAccent,
  particles = true,
  autoFocus = false,
  embedded = false,
  showShield = true,
  showSubmitButton = true,
  showResend = true,
  asForm = false,
  value,
  onChange,
  onVerify,
  onContinue,
  autoContinueMs,
  onResend,
  initialResendSeconds = 0,
  title = 'Verification code',
  subtitle = 'Enter the 6-digit code sent to your device.',
  verifiedTitle = 'Identity verified',
  verifiedSubtitle = 'Your verification code was accepted.',
  submitLabel = 'Verify identity',
  continueLabel = 'Continue',
  errorMessage,
  disabled = false,
  className = '',
  inputId,
  inputTestId,
}: AnimatedOtpVerificationProps) {
  const { theme, accent } = useStarloomTheme(overrideTheme, overrideAccent)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const resolvedInputId = inputId ?? `sl-otp-input-${uid}`
  const titleId = `sl-otp-title-${uid}`
  const hintId = `sl-otp-hint-${uid}`

  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [btnScope, animateBtn] = useAnimate<HTMLDivElement>()

  const isControlled = value !== undefined
  const [internalCode, setInternalCode] = useState('')
  const code = isControlled ? value.replace(/\D/g, '').slice(0, SLOT_COUNT) : internalCode

  const [stage, setStage] = useState<Stage>('entry')
  const [focused, setFocused] = useState(false)
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null)
  const [failureText, setFailureText] = useState<string | null>(null)
  const [resendIn, setResendIn] = useState(initialResendSeconds)
  const [resending, setResending] = useState(false)

  const reduce = useReducedMotion() ?? false
  const specs = useMemo(() => makeParticles(7), [])

  const codeRef = useRef(code)
  const stageRef = useRef(stage)
  codeRef.current = code
  stageRef.current = stage
  const runRef = useRef(0)
  const resultTl = useRef<gsap.core.Timeline | null>(null)
  const verifyTl = useRef<gsap.core.Timeline | null>(null)
  const webOtpAbortRef = useRef<AbortController | null>(null)
  const enterDelay = useRef<number[]>(Array(SLOT_COUNT).fill(0))

  const q = (sel: string) => (rootRef.current ? Array.from(rootRef.current.querySelectorAll(sel)) : [])

  // Idle float of the 3D shield
  useGSAP(
    () => {
      if (reduce || !showShield) return
      gsap.to('[data-part="shield-float"]', { y: -4, duration: 1.7, ease: 'sine.inOut', yoyo: true, repeat: -1 })
    },
    { scope: rootRef, dependencies: [reduce, showShield] },
  )

  useEffect(() => {
    if (resendIn <= 0) return
    const id = window.setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearTimeout(id)
  }, [resendIn])

  // WebOTP API progressive enhancement with AbortController lifecycle (modern-web-guidance: sms-otp-form)
  const stopWebOtp = () => {
    if (webOtpAbortRef.current) {
      webOtpAbortRef.current.abort()
      webOtpAbortRef.current = null
    }
  }

  const startWebOtp = () => {
    if (typeof window === 'undefined' || !('OTPCredential' in window) || !navigator.credentials?.get) return
    stopWebOtp()
    const ac = new AbortController()
    webOtpAbortRef.current = ac
    const navCreds = navigator.credentials as CredentialsContainer & {
      get: (opts: { otp?: { transport: string[] }; signal?: AbortSignal }) => Promise<{ code?: string } | null>
    }
    void navCreds
      .get({ otp: { transport: ['sms'] }, signal: ac.signal })
      .then((otp) => {
        if (!otp?.code) return
        applyCode(otp.code)
        if (onVerify && otp.code.replace(/\D/g, '').length === SLOT_COUNT) {
          void submit(otp.code.replace(/\D/g, '').slice(0, SLOT_COUNT))
        }
      })
      .catch(() => {
        // Expected on AbortError, unsupported OS, or user dismissal
      })
  }

  useEffect(() => {
    if (autoFocus) focusInput()
    startWebOtp()
    return () => {
      stopWebOtp()
      resultTl.current?.kill()
      verifyTl.current?.kill()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sync external error prop into visual shake once per new error message
  const lastErrRef = useRef<string | null>(null)
  useEffect(() => {
    if (errorMessage && errorMessage !== lastErrRef.current && stageRef.current !== 'failure') {
      lastErrRef.current = errorMessage
      setFailureText(errorMessage)
      triggerFailure(errorMessage)
    } else if (!errorMessage) {
      lastErrRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorMessage])

  const editable = !disabled && (stage === 'entry' || stage === 'retry')

  function focusInput() {
    if (disabled) return
    setFocused(true)
    inputRef.current?.focus({ preventScroll: true })
  }

  function applyCode(next: string) {
    const prev = codeRef.current
    const clean = next.replace(/\D/g, '').slice(0, SLOT_COUNT)
    const batch = clean.length - prev.length > 1
    for (let i = prev.length; i < clean.length; i++) enterDelay.current[i] = batch ? (i - prev.length) * 0.05 : 0
    codeRef.current = clean
    if (!isControlled) setInternalCode(clean)
    onChange?.(clean)
    if (clean.length === SLOT_COUNT && prev.length < SLOT_COUNT && btnScope.current) {
      animateBtn(btnScope.current, { scale: [1, 1.035, 1] }, { duration: 0.38, ease: 'easeInOut' })
    }
  }

  function triggerSuccess() {
    if (!rootRef.current) return
    verifyTl.current?.kill()
    setStage('success')
    stageRef.current = 'success'
    resultTl.current = successTimeline(q, rootRef.current, { particles, reduce, specs }, () => {
      setStage('verified')
      stageRef.current = 'verified'
      if (autoContinueMs && onContinue) {
        window.setTimeout(() => onContinue(), autoContinueMs)
      }
    })
  }

  function triggerFailure(msg?: string, remaining?: number) {
    if (!rootRef.current) return
    verifyTl.current?.kill()
    if (msg) setFailureText(msg)
    if (typeof remaining === 'number') setAttemptsLeft(remaining)
    resultTl.current?.kill()
    resultTl.current = failureTimeline(q, rootRef.current, { particles, reduce, specs }, {
      onFailure: () => {
        setStage('failure')
        stageRef.current = 'failure'
      },
      onClearOne: () => applyCode(codeRef.current.slice(0, -1)),
      onRetry: () => {
        setStage('retry')
        stageRef.current = 'retry'
        focusInput()
      },
    })
  }

  async function submit(explicitCode?: string) {
    const current = explicitCode ?? codeRef.current
    if (current.length < SLOT_COUNT || !(stageRef.current === 'entry' || stageRef.current === 'retry') || disabled) return
    stopWebOtp()
    if (!onVerify) return
    const run = ++runRef.current
    if (btnScope.current) animateBtn(btnScope.current, { scale: [1, 0.94, 1] }, { duration: 0.28, ease: 'easeOut' })
    stageRef.current = 'verifying'
    setStage('verifying')
    setFailureText(null)
    inputRef.current?.blur()
    setFocused(false)
    resultTl.current?.kill()
    if (rootRef.current) resetParts(q, rootRef.current)
    verifyTl.current = verifyingTimeline(q, reduce)

    try {
      const raw = await onVerify(current)
      if (run !== runRef.current || !rootRef.current) return
      const ok = raw === undefined ? true : typeof raw === 'boolean' ? raw : raw.ok
      if (ok) {
        triggerSuccess()
      } else {
        const errText = typeof raw === 'object' && raw?.error ? raw.error : 'That code didn’t match. Please try again.'
        const left = typeof raw === 'object' && typeof raw?.attemptsLeft === 'number' ? raw.attemptsLeft : undefined
        triggerFailure(errText, left)
      }
    } catch (err) {
      if (run !== runRef.current || !rootRef.current) return
      const errText = err instanceof Error ? err.message : 'Verification failed. Please try again.'
      triggerFailure(errText)
    }
  }

  async function handleResend() {
    if (resendIn > 0 || resending || disabled) return
    setResending(true)
    try {
      await onResend?.()
      setResendIn(30)
      startWebOtp()
    } finally {
      setResending(false)
    }
  }

  function reset() {
    runRef.current++
    stopWebOtp()
    resultTl.current?.kill()
    verifyTl.current?.kill()
    if (rootRef.current) resetParts(q, rootRef.current)
    applyCode('')
    setStage('entry')
    stageRef.current = 'entry'
    setFailureText(null)
    setAttemptsLeft(null)
    setResendIn(initialResendSeconds)
    startWebOtp()
  }

  useImperativeHandle(ref, () => ({
    focus: focusInput,
    typeDigit: (d) => {
      if (stageRef.current === 'entry' || stageRef.current === 'retry') applyCode(codeRef.current + d)
    },
    backspace: () => applyCode(codeRef.current.slice(0, -1)),
    submit: () => void submit(),
    triggerSuccess,
    triggerFailure,
    reset,
  }))

  const active = Math.min(code.length, SLOT_COUNT - 1)
  const showRing = focused && editable && code.length < SLOT_COUNT
  const compact = stage === 'verifying' || stage === 'success' || stage === 'failure'
  const ready = code.length === SLOT_COUNT
  const btnColor = stage === 'success' || stage === 'verified' ? GREEN : stage === 'failure' ? RED : accent
  const shadowColor = stage === 'success' || stage === 'verified' ? GREEN : stage === 'failure' ? RED : accent

  const status: 'resend' | 'checking' | 'error' | 'verified' =
    stage === 'verified'
      ? 'verified'
      : stage === 'failure' || stage === 'retry'
        ? 'error'
        : stage === 'verifying' || stage === 'success'
          ? 'checking'
          : 'resend'

  const currentTitle =
    stage === 'verified' ? verifiedTitle : stage === 'failure' || stage === 'retry' ? 'Incorrect code' : title
  const currentSub =
    stage === 'verified'
      ? verifiedSubtitle
      : stage === 'failure'
        ? 'Double-check the code and try again.'
        : stage === 'retry'
          ? 'Enter the code again or request a new one.'
          : subtitle

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (stage === 'verified') {
      if (onContinue) onContinue()
      else reset()
    } else {
      void submit()
    }
  }

  const innerContent = (
    <div
      ref={rootRef}
      data-starloom-otp={embedded ? 'embedded' : 'card'}
      className={`sl-otp ${embedded ? 'sl-otp--embedded' : ''} ${className}`}
      data-theme={theme}
      data-stage={stage}
      style={{ '--accent': accent } as CSSProperties}
      role="group"
      aria-labelledby={titleId}
    >
      {/* 3D Animated Shield Emblem */}
      {showShield && (
        <div className="relative mx-auto" style={{ width: 88, height: 102 }}>
          <motion.div
            aria-hidden
            className="absolute left-1/2 rounded-[50%]"
            style={{ bottom: -2, width: 64, height: 13, marginLeft: -32, filter: 'blur(9px)' }}
            animate={{ backgroundColor: alpha(shadowColor, 0.55) }}
            transition={{ duration: 0.5, delay: stage === 'success' ? 0.35 : 0 }}
          />
          <div aria-hidden className="pointer-events-none absolute" style={{ left: 44, top: 51, width: 0, height: 0 }}>
            <div
              data-part="halo"
              className="absolute rounded-full"
              style={{
                left: -76,
                top: -76,
                width: 152,
                height: 152,
                opacity: 0,
                background: 'radial-gradient(circle, rgba(34,197,94,0.55) 0%, rgba(34,197,94,0.18) 40%, rgba(34,197,94,0) 70%)',
              }}
            />
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                data-part="ring"
                className="absolute rounded-full"
                style={{
                  left: -44,
                  top: -44,
                  width: 88,
                  height: 88,
                  opacity: 0,
                  border: `${2.5 - i * 0.5}px solid ${GREEN}`,
                  boxShadow: `0 0 18px ${alpha(GREEN, 0.35)}, inset 0 0 12px ${alpha(GREEN, 0.25)}`,
                }}
              />
            ))}
            {specs.map((s, i) => (
              <Particle key={i} kind={s.kind} size={s.size} color={s.color} />
            ))}
          </div>
          <div data-part="shield-float" className="relative">
            <div data-part="shield-pop" style={{ transformOrigin: '50% 55%' }}>
              <Shield accent={accent} size={88} />
            </div>
          </div>
        </div>
      )}

      {/* Copy (placed visually above the input per sms-otp-form guidance) */}
      <div className={`${showShield ? 'mt-4' : 'mt-0'} text-center`}>
        <div className="relative h-[28px]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.label key={currentTitle} id={titleId} htmlFor={resolvedInputId} className="sl-otp__title absolute inset-x-0 block cursor-pointer" {...swap}>
              {currentTitle}
            </motion.label>
          </AnimatePresence>
        </div>
        <div className="relative mt-1 min-h-[20px]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.p key={currentSub} id={hintId} className="sl-otp__sub absolute inset-x-0" {...swap} transition={{ ...swap.transition, delay: 0.04 }}>
              {currentSub}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>

      {/* 6 Glass Slots with single accessible one-time-code input */}
      <div className="relative mx-auto mt-6" style={{ width: CONTENT_W, maxWidth: '100%', height: SLOT_H }}>
        {[0, 1].map((i) => (
          <div
            key={i}
            data-part="row-shock"
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[20px]"
            style={{ opacity: 0, border: `2px solid ${RED}`, boxShadow: `0 0 24px ${alpha(RED, 0.35)}` }}
          />
        ))}

        <div data-part="row" className="absolute inset-0" onPointerDown={() => editable && focusInput()}>
          {Array.from({ length: SLOT_COUNT }, (_, i) => (
            <div key={i} data-part="slot" className="sl-otp__slot absolute top-0" style={{ left: slotX(i) }}>
              <motion.div
                className="absolute inset-0"
                animate={code[i] ? { scale: [0.9, 1.05, 1] } : { scale: 1 }}
                transition={{ duration: 0.34, times: [0, 0.45, 1], ease: 'easeOut' }}
              >
                <AnimatePresence initial={false}>
                  {code[i] && (
                    <motion.span
                      key={`${i}-${code[i]}`}
                      className="sl-otp__digit absolute inset-0 flex items-center justify-center"
                      initial={{ y: 20, opacity: 0, scale: 0.5, filter: 'blur(6px)' }}
                      animate={{ y: 0, opacity: 1, scale: 1, filter: 'blur(0px)' }}
                      exit={{ y: 16, opacity: 0, scale: 0.7, rotate: i % 2 ? 8 : -8, filter: 'blur(4px)' }}
                      transition={{ ...spring.bouncy, delay: enterDelay.current[i] ?? 0 }}
                    >
                      {code[i]}
                    </motion.span>
                  )}
                </AnimatePresence>
                {showRing && i === code.length && <Caret accent={accent} />}
              </motion.div>
            </div>
          ))}

          {/* Sliding focus ring */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute top-0 left-0 rounded-[16px]"
            style={{ width: SLOT_W, height: SLOT_H }}
            initial={false}
            animate={{
              x: slotX(active),
              opacity: showRing ? 1 : 0,
              scale: showRing ? 1 : 0.92,
              boxShadow: `0 0 0 2px ${accent}, 0 0 0 6px ${alpha(accent, 0.16)}, 0 8px 20px -6px ${alpha(accent, 0.45)}`,
            }}
            transition={{ x: spring.snappy, opacity: { duration: 0.2 }, scale: spring.snappy }}
          />

          <input
            ref={inputRef}
            id={resolvedInputId}
            data-testid={inputTestId}
            type="text"
            name="otp"
            className="sl-otp__input"
            value={code}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={SLOT_COUNT}
            disabled={!editable}
            aria-label="6-digit verification code"
            aria-describedby={hintId}
            aria-invalid={stage === 'failure' || stage === 'retry' ? 'true' : 'false'}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => applyCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !asForm && onVerify) {
                e.preventDefault()
                void submit()
              }
            }}
          />
        </div>

        {/* Verified Pill reveal */}
        <AnimatePresence>
          {stage === 'verified' && (
            <motion.div
              className="sl-otp__pill"
              initial={{ clipPath: 'inset(0% 50% 0% 50% round 18px)', opacity: 0 }}
              animate={{ clipPath: 'inset(0% 0% 0% 0% round 18px)', opacity: 1 }}
              transition={{ duration: 0.55, ease: [0.65, 0, 0.35, 1], delay: 0.14 }}
            >
              <motion.span
                className="flex size-7 items-center justify-center rounded-full text-white"
                style={{ background: GREEN, boxShadow: `0 4px 10px ${alpha(GREEN, 0.45)}` }}
                initial={{ scale: 0, rotate: -40 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ ...spring.bouncy, delay: 0.36 }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <motion.path
                    d="M5 12.5l4.5 4.5L19 7.5"
                    stroke="currentColor"
                    strokeWidth="3.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.42, delay: 0.5, ease: [0.65, 0, 0.35, 1] }}
                  />
                </svg>
              </motion.span>
              <motion.span initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.36, delay: 0.44, ease: [0.22, 1, 0.36, 1] }}>
                Code accepted
              </motion.span>
              <motion.span
                className="font-mono text-[13.5px] font-medium opacity-65"
                style={{ letterSpacing: '0.08em' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.65 }}
                transition={{ duration: 0.36, delay: 0.58 }}
              >
                {code.slice(0, 3)} {code.slice(3)}
              </motion.span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Status & Resend Line */}
      {(showResend || status !== 'resend') && (
        <div className="relative mt-4 min-h-[20px] text-center text-[13px]" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            {status === 'resend' && showResend && (
              <motion.div key="resend" className="inset-x-0" style={{ color: 'var(--ink-3)' }} {...swap}>
                Didn’t get a code?{' '}
                <button type="button" className="sl-otp__link" disabled={resendIn > 0 || resending || disabled} onClick={() => void handleResend()}>
                  {resending ? 'Sending…' : resendIn > 0 ? `Resend in 0:${String(resendIn).padStart(2, '0')}` : 'Resend code'}
                </button>
              </motion.div>
            )}
            {status === 'checking' && (
              <motion.div key="checking" className="inset-x-0" style={{ color: 'var(--ink-3)' }} {...swap}>
                Checking your code securely…
              </motion.div>
            )}
            {status === 'error' && (
              <motion.div
                key="error"
                className="inset-x-0 flex items-center justify-center gap-1.5 font-medium"
                style={{ color: 'var(--err-ink)' }}
                {...swap}
                transition={{ ...swap.transition, delay: 0.2 }}
              >
                <CircleAlert size={14} strokeWidth={2.4} />
                <span>
                  {failureText ?? 'Invalid verification code'}
                  {typeof attemptsLeft === 'number' ? ` · ${attemptsLeft} ${attemptsLeft === 1 ? 'attempt' : 'attempts'} left` : ''}
                </span>
              </motion.div>
            )}
            {status === 'verified' && (
              <motion.div
                key="verified"
                className="inset-x-0 flex items-center justify-center gap-1.5"
                style={{ color: 'var(--ink-2)' }}
                {...swap}
                transition={{ ...swap.transition, delay: 0.3 }}
              >
                <ShieldCheck size={14} strokeWidth={2.2} style={{ color: GREEN }} />
                Protected by two-step verification
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Morphing Verify / Continue Button */}
      {showSubmitButton && (
        <div className="mt-5 flex justify-center" style={{ height: BUTTON_H }}>
          <div ref={btnScope} className="flex justify-center">
            <motion.button
              type={asForm ? 'submit' : 'button'}
              className="sl-otp__btn flex items-center justify-center"
              aria-label={stage === 'verified' ? continueLabel : submitLabel}
              aria-busy={stage === 'verifying'}
              disabled={disabled || (!(ready && editable) && stage !== 'verified')}
              onClick={
                asForm
                  ? undefined
                  : () => {
                      if (stage === 'verified') {
                        if (onContinue) onContinue()
                        else reset()
                      } else {
                        void submit()
                      }
                    }
              }
              initial={false}
              animate={{
                width: compact ? BUTTON_H : CONTENT_W,
                backgroundColor: btnColor,
                opacity: compact || stage === 'verified' || ready ? 1 : 0.45,
                boxShadow: `0 1px 2px rgba(0,0,0,0.18), 0 10px 24px -8px ${alpha(btnColor, ready || compact || stage === 'verified' ? 0.68 : 0)}`,
              }}
              transition={{
                width: spring.morph,
                backgroundColor: { duration: 0.35 },
                opacity: { duration: 0.25 },
                boxShadow: { duration: 0.35 },
              }}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {(stage === 'entry' || stage === 'retry') && (
                  <motion.span key="verify" className="relative whitespace-nowrap" {...fade}>
                    {submitLabel}
                  </motion.span>
                )}
                {(stage === 'verifying' || stage === 'success') && (
                  <motion.span key="spin" className="relative flex" {...fade}>
                    <Spinner done={stage === 'success'} />
                  </motion.span>
                )}
                {stage === 'failure' && (
                  <motion.span
                    key="fail"
                    className="relative flex"
                    initial={{ opacity: 0, scale: 0.4, rotate: -90 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.6 }}
                    transition={spring.bouncy}
                  >
                    <X size={21} strokeWidth={3} />
                  </motion.span>
                )}
                {stage === 'verified' && (
                  <motion.span
                    key="continue"
                    className="relative flex items-center gap-2 whitespace-nowrap"
                    initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, transition: { duration: 0.12, delay: 0 } }}
                    transition={{ duration: 0.4, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {continueLabel}
                    <motion.span className="flex" initial={{ x: -6 }} animate={{ x: [-6, 2, 0] }} transition={{ duration: 0.55, delay: 0.4, ease: 'easeOut' }}>
                      <ArrowRight size={17} strokeWidth={2.6} />
                    </motion.span>
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      )}
    </div>
  )

  if (asForm) {
    return (
      <form onSubmit={handleFormSubmit} method="POST" className="w-full" noValidate>
        {innerContent}
      </form>
    )
  }

  return innerContent
}

function Caret({ accent }: { accent: string }) {
  return (
    <motion.span
      aria-hidden
      className="absolute top-1/2 left-1/2 rounded-full"
      style={{ width: 2.5, height: 24, marginLeft: -1.25, marginTop: -12, background: accent }}
      initial={{ opacity: 0 }}
      animate={{ opacity: [1, 1, 0, 0, 1] }}
      transition={{ duration: 1.05, times: [0, 0.45, 0.55, 0.92, 1], repeat: Infinity, ease: 'easeInOut' }}
    />
  )
}

function Spinner({ done }: { done: boolean }) {
  return (
    <motion.svg
      width="24"
      height="24"
      viewBox="0 0 26 26"
      animate={done ? { rotate: 360 } : { rotate: [0, 360] }}
      transition={done ? { duration: 0.4, ease: 'easeOut' } : { duration: 0.8, ease: 'linear', repeat: Infinity }}
    >
      <circle cx="13" cy="13" r="10" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="3" />
      <motion.circle
        cx="13"
        cy="13"
        r="10"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        initial={{ pathLength: 0.28 }}
        animate={{ pathLength: done ? 1 : 0.28 }}
        transition={{ duration: 0.42, ease: [0.65, 0, 0.35, 1] }}
      />
    </motion.svg>
  )
}

function Particle({ kind, size, color }: { kind: 'dot' | 'spark' | 'ring'; size: number; color: string }) {
  const base: CSSProperties = {
    position: 'absolute',
    left: -size / 2,
    top: -size / 2,
    width: size,
    height: size,
    opacity: 0,
  }
  if (kind === 'spark') {
    return (
      <svg data-part="particle" style={base} viewBox="0 0 20 20">
        <path d="M10 0C10.8 6 14 9.2 20 10 14 10.8 10.8 14 10 20 9.2 14 6 10.8 0 10 6 9.2 9.2 6 10 0Z" fill={color} />
      </svg>
    )
  }
  if (kind === 'ring') {
    return <span data-part="particle" style={{ ...base, borderRadius: '50%', border: `2px solid ${color}` }} />
  }
  return (
    <span
      data-part="particle"
      style={{
        ...base,
        borderRadius: '50%',
        background: `radial-gradient(circle at 35% 30%, #ffffff 0%, ${color} 45%, ${color} 100%)`,
        boxShadow: `0 0 8px ${alpha(color.startsWith('#') ? color : GREEN, 0.6)}`,
      }}
    />
  )
}
