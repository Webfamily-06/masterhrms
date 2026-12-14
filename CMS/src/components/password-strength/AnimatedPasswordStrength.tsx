'use client'

import { useId, useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Fingerprint, Mail, Radar, ShieldCheck } from 'lucide-react'
import { spring } from '../starloom/tokens'
import { alpha } from '../starloom/color'
import { useStarloomTheme, type StarloomThemeMode } from '../starloom/theme'
import { GREEN } from './choreography'
import {
  ButtonLabel,
  Checklist,
  FluidTube,
  Lock,
  PasswordField,
  StatusLine,
  StrengthHeader,
  SuggestLink,
  roll,
  swap,
  useOnStrengthChange,
} from './parts'
import { DEFAULT_MIN_LENGTH } from './strength'
import { usePasswordFlow, type PasswordHandle } from './usePasswordFlow'

export type { PasswordHandle } from './usePasswordFlow'

export interface PasswordStrengthFieldProps {
  ref?: Ref<PasswordHandle>
  theme?: StarloomThemeMode
  accent?: string
  particles?: boolean
  /** Controlled password string. */
  value?: string
  onChange?: (password: string) => void
  /** Called whenever a generated strong password finishes settling (useful for auto-filling confirm password). */
  onSuggest?: (password: string) => void
  onStrengthChange?: (s: { password: string; level: number; label: string; isStrong: boolean }) => void
  /** Optional submit handler if rendering the built-in morphing submit button. */
  onSubmit?: (password: string) => Promise<void> | void
  onSaved?: (r: { savedAt: Date; password: string }) => void
  label?: string
  placeholder?: string
  minLength?: number
  defaultRevealed?: boolean
  /** Render inside a floating Starloom card surface vs clean inline form control. */
  variant?: 'inline' | 'card'
  /** Show the animated 3D padlock emblem (compact 44px inline or 84px card hero). */
  showLock?: boolean
  showSuggest?: boolean
  showChecklist?: boolean
  showSubmitButton?: boolean
  submitLabel?: string
  savedLabel?: string
  required?: boolean
  inputId?: string
  inputName?: string
  inputTestId?: string
  className?: string
}

/**
 * Reusable Starloom Password Strength control (animated 3D Padlock + Glyph Field +
 * FluidTube liquid wave meter + Suggest strong scramble + 4-rule spring Checklist).
 * Drops cleanly into any Sign-up, Reset Password, Change Password, Employee, or Admin modal.
 */
export function PasswordStrengthField({
  ref,
  theme: overrideTheme,
  accent: overrideAccent,
  particles = true,
  value,
  onChange,
  onSuggest,
  onStrengthChange,
  onSubmit,
  onSaved,
  label = 'Password',
  placeholder = 'Create a strong password',
  minLength = DEFAULT_MIN_LENGTH,
  defaultRevealed = false,
  variant = 'inline',
  showLock = true,
  showSuggest = true,
  showChecklist = true,
  showSubmitButton = false,
  submitLabel = 'Save password',
  savedLabel = 'Password saved',
  required = false,
  inputId,
  inputName = 'new-password',
  inputTestId,
  className = '',
}: PasswordStrengthFieldProps) {
  const { theme, accent } = useStarloomTheme(overrideTheme, overrideAccent)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const resolvedInputId = inputId ?? `sl-pw-${uid}`
  const statusId = `sl-pw-status-${uid}`
  const rulesId = `sl-pw-rules-${uid}`

  const rootRef = useRef<HTMLDivElement>(null)
  const flow = usePasswordFlow({
    rootRef,
    accent,
    theme,
    particles,
    tube: { width: 320, height: variant === 'card' ? 20 : 16 },
    minLength,
    defaultRevealed,
    value,
    onChange,
    onSuggest,
    onSubmit,
    onSaved,
  })
  useImperativeHandle(ref, () => flow.handle)
  useOnStrengthChange(flow, onStrengthChange)

  const { stage, password } = flow
  const saved = stage === 'saved'
  const compact = stage === 'saving'
  const ready = password.length > 0
  const btnColor = saved ? GREEN : accent

  return (
    <div
      ref={rootRef}
      data-starloom-password={variant}
      className={`sl-pw ${variant === 'card' ? 'sl-pw--card' : ''} ${className}`}
      data-theme={theme}
      data-stage={stage}
      style={{ '--accent': accent } as CSSProperties}
    >
      {variant === 'card' && showLock && (
        <div className="mb-4 flex justify-center">
          <Lock size={82} specs={flow.specs} particles={particles} />
        </div>
      )}

      {/* Label + compact inline Padlock + Suggest strong */}
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {variant === 'inline' && showLock && <Lock size={28} specs={flow.specs} particles={particles} />}
          <label htmlFor={resolvedInputId} className="sl-pw__label cursor-pointer">
            {label}
          </label>
        </div>
        {showSuggest && <SuggestLink flow={flow} />}
      </div>

      {/* Animated Glyph Password Field */}
      <PasswordField
        flow={flow}
        height={variant === 'card' ? 54 : 48}
        fontSize={variant === 'card' ? 18 : 16}
        placeholder={placeholder}
        label={label}
        inputId={resolvedInputId}
        inputName={inputName}
        inputTestId={inputTestId}
        describedBy={`${rulesId} ${statusId}`}
        required={required}
        submitOnEnter={showSubmitButton}
      />

      {/* FluidTube Liquid Meter + Crack-Time Status */}
      <div className="mt-3">
        <StrengthHeader flow={flow} compact={variant === 'inline'} />
        <div className="mt-1.5">
          <FluidTube height={variant === 'card' ? 20 : 16} onResize={flow.resizeTube} />
        </div>
        <div className="mt-2">
          <StatusLine flow={flow} id={statusId} />
        </div>
      </div>

      {/* Animated 4-Rule Checklist */}
      {showChecklist && (
        <div className="mt-2.5">
          <Checklist flow={flow} id={rulesId} />
        </div>
      )}

      {showSubmitButton && (
        <div className="mt-5 flex justify-center" style={{ height: 50 }}>
          <motion.button
            type="button"
            className="sl-pw__btn flex w-full items-center justify-center"
            aria-label={saved ? savedLabel : submitLabel}
            aria-busy={compact}
            disabled={saved ? false : !ready || stage !== 'entry' || flow.scrambling}
            onClick={() => (saved ? flow.handle.reset() : flow.handle.submit())}
            whileTap={ready && stage === 'entry' ? { scale: 0.98 } : undefined}
            initial={false}
            animate={{
              width: compact ? 50 : '100%',
              backgroundColor: btnColor,
              opacity: compact || saved || ready ? 1 : 0.45,
              boxShadow: `0 1px 2px rgba(0,0,0,0.18), 0 12px 26px -10px ${alpha(btnColor, ready || compact || saved ? 0.68 : 0)}`,
            }}
            transition={{ width: spring.morph, backgroundColor: { duration: 0.35 }, opacity: { duration: 0.25 }, boxShadow: { duration: 0.35 } }}
          >
            <ButtonLabel stage={stage} idle={submitLabel} done={savedLabel} />
          </motion.button>
        </div>
      )}
    </div>
  )
}

const TRUST = [
  { icon: ShieldCheck, label: 'End-to-end encrypted' },
  { icon: Radar, label: 'Breach monitoring' },
  { icon: Fingerprint, label: 'Passkey ready' },
]

export interface PasswordStrengthVaultProps {
  ref?: Ref<PasswordHandle>
  theme?: StarloomThemeMode
  accent?: string
  particles?: boolean
  email?: string
  heading?: string
  savedHeading?: string
  subheading?: string
  submitLabel?: string
  savedLabel?: string
  minLength?: number
  defaultRevealed?: boolean
  value?: string
  onChange?: (password: string) => void
  onSuggest?: (password: string) => void
  onSubmit?: (password: string) => Promise<void> | void
  onSaved?: (r: { savedAt: Date; password: string }) => void
  extraFormFields?: ReactNode
  className?: string
}

/**
 * Full Starloom Vault + Form split panel (PasswordStrengthWeb layout), responsive across desktop & mobile.
 * Left: concentric vault rings + 136px 3D Padlock + live strength readout + trust badges.
 * Right: email badge + animated PasswordField + FluidTube + Checklist + morphing Submit button.
 */
export function PasswordStrengthVault({
  ref,
  theme: overrideTheme,
  accent: overrideAccent,
  particles = true,
  email,
  heading = 'Set your password',
  savedHeading = 'You’re all set',
  subheading = 'Choose something only you would know.',
  submitLabel = 'Save password',
  savedLabel = 'Password updated',
  minLength = DEFAULT_MIN_LENGTH,
  defaultRevealed = false,
  value,
  onChange,
  onSuggest,
  onSubmit,
  onSaved,
  extraFormFields,
  className = '',
}: PasswordStrengthVaultProps) {
  const { theme, accent } = useStarloomTheme(overrideTheme, overrideAccent)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const rootRef = useRef<HTMLDivElement>(null)

  const flow = usePasswordFlow({
    rootRef,
    accent,
    theme,
    particles,
    tube: { width: 400, height: 20 },
    minLength,
    defaultRevealed,
    value,
    onChange,
    onSuggest,
    onSubmit,
    onSaved,
  })
  useImperativeHandle(ref, () => flow.handle)

  const { stage, password, strength } = flow
  const saved = stage === 'saved'
  const compact = stage === 'saving'
  const ready = password.length > 0
  const btnColor = saved ? GREEN : accent
  const big = !password.length ? 'Waiting for a password' : saved ? 'Vault secured' : strength.label
  const bigSub = !password.length
    ? 'Your strength read-out appears here'
    : saved
      ? 'Saved with end-to-end encryption'
      : strength.common
        ? 'Found in breached-password lists'
        : `Would take ${strength.crack === 'instantly' ? 'no time' : strength.crack} to crack`

  return (
    <div
      ref={rootRef}
      data-starloom-password="vault"
      className={`sl-signup w-full ${className}`}
      data-theme={theme}
      data-stage={stage}
      style={{ '--accent': accent } as CSSProperties}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Left Vault Panel */}
        <section
          className="sl-signup__panel relative flex min-h-[340px] flex-col items-center justify-between overflow-hidden px-6 py-8 lg:col-span-6 lg:min-h-[500px]"
          aria-label="Password strength visual readout"
        >
          <div aria-hidden className="pointer-events-none absolute inset-0">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                data-part="vault-ring"
                className="sl-signup__vault-ring absolute top-[42%] left-1/2 rounded-full"
                style={{
                  width: 190 + i * 95,
                  height: 190 + i * 95,
                  marginLeft: -(190 + i * 95) / 2,
                  marginTop: -(190 + i * 95) / 2,
                  opacity: 1 - i * 0.2,
                  borderStyle: i % 2 ? 'dashed' : 'solid',
                }}
              />
            ))}
          </div>

          <div className="relative z-10 mt-6">
            <Lock size={132} specs={flow.specs} particles={particles} />
          </div>

          <div className="relative z-10 my-5 w-full text-center">
            <div className="relative h-[42px]">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={big}
                  className="sl-signup__display absolute inset-x-0 text-[30px] leading-[40px] font-[680] sm:text-[34px]"
                  style={{ color: password.length ? 'var(--mc-ink)' : 'var(--ink-3)' }}
                  initial={{ opacity: 0, y: 12, scale: big === 'Strong' || saved ? 0.86 : 1 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, transition: { duration: 0.16, delay: 0 } }}
                  transition={big === 'Strong' || saved ? spring.bouncy : roll.transition}
                >
                  {big}
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="relative mt-1 h-[22px] text-[14px]" style={{ color: 'var(--ink-2)' }}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={bigSub} className="absolute inset-x-0" {...roll}>
                  {bigSub}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap justify-center gap-2">
            {TRUST.map(({ icon: Icon, label }) => (
              <span key={label} className="sl-signup__glass flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold">
                <Icon size={13.5} strokeWidth={2.2} style={{ color: 'var(--mc-ink)' }} />
                {label}
              </span>
            ))}
          </div>
        </section>

        {/* Right Form Panel */}
        <section className="flex flex-col justify-center px-1 py-2 lg:col-span-6 lg:px-4">
          <div className="relative h-[38px]">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.h2 key={saved ? 'done' : 'set'} className="sl-signup__display absolute inset-x-0 text-[28px] leading-[36px] font-[680] sm:text-[32px]" {...swap}>
                {saved ? savedHeading : heading}
              </motion.h2>
            </AnimatePresence>
          </div>
          <p className="mt-1 text-[14px]" style={{ color: 'var(--ink-2)' }}>
            {subheading}
          </p>

          {email && (
            <div className="sl-signup__email mt-3.5 flex h-[32px] items-center gap-2 self-start rounded-full pr-3 pl-2.5 text-[13px]">
              <Mail size={14} strokeWidth={2.2} style={{ color: 'var(--ink-2)' }} />
              <span className="font-medium">{email}</span>
              <span className="grid size-[15px] place-items-center rounded-full text-white" style={{ background: GREEN }}>
                <Check size={9.5} strokeWidth={3.6} />
              </span>
            </div>
          )}

          <div className="mt-5 flex items-center justify-between">
            <label htmlFor={`sl-vault-pw-${uid}`} className="sl-pw__label cursor-pointer">
              Password
            </label>
            <SuggestLink flow={flow} />
          </div>
          <div className="mt-2">
            <PasswordField
              flow={flow}
              height={54}
              fontSize={18}
              placeholder="Create a strong password"
              inputId={`sl-vault-pw-${uid}`}
              describedBy={`sl-vault-rules-${uid} sl-vault-status-${uid}`}
              submitOnEnter
            />
          </div>

          <div className="mt-4">
            <StrengthHeader flow={flow} compact />
            <div className="mt-2">
              <FluidTube height={20} onResize={flow.resizeTube} />
            </div>
            <div className="mt-2">
              <StatusLine flow={flow} id={`sl-vault-status-${uid}`} />
            </div>
          </div>

          <div className="mt-3">
            <Checklist flow={flow} id={`sl-vault-rules-${uid}`} />
          </div>

          {extraFormFields && <div className="mt-4">{extraFormFields}</div>}

          <div className="mt-6 flex justify-center" style={{ height: 52 }}>
            <motion.button
              type="button"
              className="sl-pw__btn flex w-full items-center justify-center"
              aria-label={saved ? savedLabel : submitLabel}
              aria-busy={compact}
              disabled={saved ? false : !ready || stage !== 'entry' || flow.scrambling}
              onClick={() => (saved ? flow.handle.reset() : flow.handle.submit())}
              whileTap={ready && stage === 'entry' ? { scale: 0.98 } : undefined}
              initial={false}
              animate={{
                width: compact ? 52 : '100%',
                backgroundColor: btnColor,
                opacity: compact || saved || ready ? 1 : 0.45,
                boxShadow: `0 1px 2px rgba(0,0,0,0.18), 0 14px 30px -12px ${alpha(btnColor, ready || compact || saved ? 0.7 : 0)}`,
              }}
              transition={{ width: spring.morph, backgroundColor: { duration: 0.35 }, opacity: { duration: 0.25 }, boxShadow: { duration: 0.35 } }}
            >
              <ButtonLabel stage={stage} idle={submitLabel} done={savedLabel} />
            </motion.button>
          </div>
        </section>
      </div>
    </div>
  )
}
