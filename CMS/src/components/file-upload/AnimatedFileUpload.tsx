'use client'

import { useId, type CSSProperties, type ReactNode, type Ref } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ShieldCheck, X } from 'lucide-react'
import { FolderIcon } from '@/components/ui/document-export-icons'
import { useStarloomTheme, type StarloomThemeMode } from '../starloom/theme'
import { DEFAULT_MAX_BYTES, describeAccept, kindOf } from './files'
import { EmptyInfo, MiniTile, QueueRow, RollText, StatusPill } from './parts'
import { useUploadFlow, type FileUploadHandle } from './useUploadFlow'
import type { QueuePhase, RealUploadHandler, UploadItem } from './useUploadQueue'
import { FanLayer, Well } from './Well'

export type { FileUploadHandle } from './useUploadFlow'
export type { QueuePhase, RealUploadHandler, UploadItem } from './useUploadQueue'

export type FileUploadVariant = 'compact' | 'card' | 'full'

export interface AnimatedFileUploadProps {
  ref?: Ref<FileUploadHandle>
  /** Visual density: compact (inline forms/modals), card (standard drop card), full (wide 2-column desktop stage). */
  variant?: FileUploadVariant
  theme?: StarloomThemeMode
  accent?: string
  particles?: boolean
  accept?: string
  multiple?: boolean
  directory?: boolean
  maxSizeBytes?: number
  maxFiles?: number
  disabled?: boolean
  title?: string
  subtitle?: string
  hintTitle?: string
  badgeLabel?: string
  buttonLabel?: string
  /** Optional already-uploaded file indicator (for edit forms, logos, avatars, attachments). */
  currentFileName?: string | null
  currentFileUrl?: string | null
  onClearCurrent?: () => void
  /** Synchronously called with the first valid File when dropped/selected. */
  onFileSelect?: (file: File) => void
  /** Synchronously called with all valid Files when dropped/selected. */
  onFilesSelected?: (files: File[]) => void
  /** Optional async upload handler per file; drives real conveyor liquid & retry state. */
  onUploadFile?: RealUploadHandler
  onRemoveFile?: (item: UploadItem) => void
  onChange?: (items: UploadItem[], phase: QueuePhase) => void
  onAllComplete?: (items: UploadItem[]) => void
  onReset?: () => void
  showQueue?: boolean
  showPill?: boolean
  className?: string
  inputId?: string
  inputTestId?: string
  ariaLabel?: string
  footerSlot?: ReactNode
}

export function AnimatedFileUpload({
  ref,
  variant = 'card',
  theme: overrideTheme,
  accent: overrideAccent,
  particles = true,
  accept,
  multiple = false,
  directory = false,
  maxSizeBytes = DEFAULT_MAX_BYTES,
  maxFiles,
  disabled = false,
  title,
  subtitle,
  hintTitle,
  badgeLabel = 'Encrypted',
  buttonLabel,
  currentFileName,
  currentFileUrl,
  onClearCurrent,
  onFileSelect,
  onFilesSelected,
  onUploadFile,
  onRemoveFile,
  onChange,
  onAllComplete,
  onReset,
  showQueue = true,
  showPill,
  className = '',
  inputId,
  inputTestId,
  ariaLabel,
  footerSlot,
}: AnimatedFileUploadProps) {
  const { theme, accent } = useStarloomTheme(overrideTheme, overrideAccent)
  const isCompact = variant === 'compact'
  const isFull = variant === 'full'
  const shouldShowPill = showPill ?? !isCompact

  const flow = useUploadFlow({
    ref,
    particles,
    scale: isFull ? 1.1 : isCompact ? 0.68 : 0.94,
    accept,
    maxSizeBytes,
    maxFiles,
    multiple,
    disabled,
    title,
    subtitle,
    buttonLabel,
    onFileSelect,
    onFilesSelected,
    onUploadFile,
    onRemoveFile,
    onChange,
    onDone: onAllComplete,
    onReset,
  })

  const { items } = flow
  const wellHeight = isFull ? 292 : isCompact ? 156 : 228
  const acceptSummary = describeAccept(accept, maxSizeBytes)
  const generatedInputId = useId()
  const resolvedInputId = inputId ?? `file-upload-${generatedInputId.replace(/:/g, '')}`
  const dirProps = directory ? ({ webkitdirectory: '', directory: '' } as Record<string, string>) : {}

  const currentFileInfo =
    !items.length && (currentFileName || currentFileUrl)
      ? {
          name: currentFileName || (currentFileUrl?.split('/').pop()?.split('?')[0] ?? 'Attached file'),
          kind: kindOf({ name: currentFileName || currentFileUrl || 'file', type: '' }),
          thumb: currentFileUrl && /\.(png|jpe?g|webp|gif|svg|ico)(\?|$)/i.test(currentFileUrl) ? currentFileUrl : currentFileUrl?.startsWith('data:image/') || currentFileUrl?.startsWith('blob:') ? currentFileUrl : undefined,
        }
      : null

  return (
    <div
      ref={flow.rootRef}
      data-starloom-upload={variant}
      className={`sl-up ${isCompact ? 'sl-up--compact' : ''} ${isFull ? 'sl-up--full' : ''} ${disabled ? 'opacity-60 pointer-events-none' : ''} ${className}`}
      data-theme={theme}
      style={{ '--accent': accent } as CSSProperties}
      role="group"
      aria-label={ariaLabel ?? title ?? 'Upload files'}
    >
      {/* Header */}
      <div className={`flex items-start justify-between gap-2.5 ${isCompact ? 'mb-2.5' : 'mb-3.5'}`}>
        <div className="min-w-0 flex-1">
          <RollText
            text={flow.title}
            className={`sl-up__display font-[650] ${isCompact ? 'h-[20px] text-[14.5px] leading-[20px]' : 'h-[24px] text-[18px] leading-[24px]'}`}
          />
          <RollText
            text={flow.subtitle}
            className={`mt-[1px] ${isCompact ? 'h-[16px] text-[11.5px] leading-[16px]' : 'h-[18px] text-[12.5px] leading-[18px]'}`}
            style={{ color: 'var(--ink-2)' }}
          />
        </div>
        {badgeLabel && (
          <div className="sl-up__glass mt-0.5 flex h-[26px] shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold">
            <ShieldCheck size={12.5} strokeWidth={2.4} style={{ color: accent }} />
            {badgeLabel}
          </div>
        )}
      </div>

      {/* Responsive Layout: Full 2-column vs Stacked Card/Compact */}
      <div className={isFull ? 'grid grid-cols-1 gap-4 lg:grid-cols-12' : 'space-y-3'}>
        <div className={isFull ? 'lg:col-span-7' : ''}>
          <Well
            flow={flow}
            accent={accent}
            height={wellHeight}
            radius={isCompact ? 16 : 22}
            maxScale={isFull ? 1.15 : isCompact ? 0.68 : 0.96}
            hintTitle={hintTitle ?? (multiple ? 'Drag & drop files here' : 'Drag & drop file here')}
          >
            {isFull && (
              <>
                <span className="sl-up-web__corner sl-up__glass" style={{ left: 12, top: 12 }}>
                  <FolderIcon className="size-3.5" />
                  {title ?? 'Drop Zone'}
                </span>
                <span className="sl-up-web__corner hidden sm:flex" style={{ left: 12, bottom: 8, color: 'var(--ink-3)' }}>
                  {acceptSummary.split('·')[0]?.trim()}
                </span>
                <span className="sl-up-web__corner hidden sm:flex" style={{ right: 12, bottom: 8, color: 'var(--ink-3)' }}>
                  Max {Math.max(1, Math.round(maxSizeBytes / (1024 * 1024)))} MB
                </span>
              </>
            )}
          </Well>
        </div>

        {/* Right / Bottom Queue + Pill */}
        <div className={isFull ? 'flex flex-col justify-between gap-3 lg:col-span-5' : 'space-y-2.5'}>
          {currentFileInfo && (
            <div className="sl-up__row flex items-center gap-3 px-3" data-view="done">
              <MiniTile info={currentFileInfo} />
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-[13px] font-semibold">{currentFileInfo.name}</div>
                <div className="mt-0.5 text-[11.5px]" style={{ color: 'var(--ink-2)' }}>
                  Current file · click or drop to replace
                </div>
              </div>
              {onClearCurrent && (
                <button
                  type="button"
                  className="sl-up__icon-btn"
                  aria-label="Remove current file"
                  onClick={(e) => {
                    e.stopPropagation()
                    onClearCurrent()
                  }}
                >
                  <X size={15} strokeWidth={2.2} />
                </button>
              )}
            </div>
          )}

          {showQueue && (items.length > 0 || isFull) && (
            <div className="relative" style={{ minHeight: isFull ? 184 : items.length ? Math.min(items.length, 3) * 64 : 0 }}>
              <AnimatePresence mode="popLayout" initial={false}>
                {items.length === 0 ? (
                  isFull ? (
                    <motion.div key="empty" className="h-[184px]" exit={{ opacity: 0, transition: { duration: 0.16 } }}>
                      <EmptyInfo accent={accent} subtitle={acceptSummary} maxFiles={maxFiles} />
                    </motion.div>
                  ) : null
                ) : (
                  <motion.div key="rows" className="sl-up__rows max-h-[200px]" initial={{ opacity: 1 }} animate={{ opacity: 1 }}>
                    <AnimatePresence initial>
                      {items.map((it, i) => (
                        <QueueRow
                          key={it.id}
                          item={it}
                          view={flow.rowView(it)}
                          index={i}
                          onRetry={() => flow.queue.retry(it.id)}
                          onRemove={() => flow.removeItem(it.id)}
                        />
                      ))}
                    </AnimatePresence>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {shouldShowPill && (
            <StatusPill
              mode={flow.pillMode}
              label={flow.pillLabel}
              accent={accent}
              theme={theme}
              disabled={disabled}
              onClick={flow.onPill}
            />
          )}

          {footerSlot}
        </div>
      </div>

      <input
        ref={flow.inputRef}
        id={resolvedInputId}
        name={resolvedInputId}
        aria-label={ariaLabel ?? title ?? 'Upload files'}
        data-testid={inputTestId}
        type="file"
        multiple={multiple}
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={flow.onInputChange}
        {...dirProps}
      />
      <FanLayer flow={flow} accent={accent} />
      <div className="sl-up__sr" aria-live="polite">
        {flow.announce}
      </div>
    </div>
  )
}
