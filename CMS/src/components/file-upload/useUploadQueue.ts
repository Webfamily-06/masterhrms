'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_MAX_BYTES, matchesAccept, type FileInfo } from './files'

export type ItemStatus = 'queued' | 'uploading' | 'done' | 'failed' | 'rejected'
export type QueuePhase = 'empty' | 'uploading' | 'attention' | 'processing' | 'done'

export interface UploadItem {
  id: string
  info: FileInfo
  status: ItemStatus
  error?: string
  result?: unknown
  slot: number
}

export type RealUploadHandler = (
  file: File,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
) => Promise<unknown>

export interface UseUploadQueueOptions {
  accept?: string
  maxSizeBytes?: number
  maxFiles?: number
  multiple?: boolean
  onUploadFile?: RealUploadHandler
  onChange?: (items: UploadItem[], phase: QueuePhase) => void
  onItemComplete?: (item: UploadItem) => void
  onAllComplete?: (items: UploadItem[]) => void
}

const curve = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)))

/** Smooth staging progress when caller handles the selected File directly (no async uploader passed). */
function animateLocalStaging(onProgress: (p: number) => void, signal: AbortSignal, durationMs = 520): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    let raf = 0
    const onAbort = () => {
      cancelAnimationFrame(raf)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    const t0 = performance.now()
    const step = () => {
      const t = (performance.now() - t0) / durationMs
      onProgress(curve(t))
      if (t >= 1) {
        signal.removeEventListener('abort', onAbort)
        resolve()
        return
      }
      raf = requestAnimationFrame(step)
    }
    onProgress(0)
    raf = requestAnimationFrame(step)
  })
}

/** Runs a real upload handler while smoothly animating progress if the caller never invokes onProgress. */
async function runRealUpload(
  file: File,
  handler: RealUploadHandler,
  onProgress: (p: number) => void,
  signal: AbortSignal,
): Promise<unknown> {
  let reportedReal = false
  let raf = 0
  const t0 = performance.now()

  const tickEstimated = () => {
    if (reportedReal || signal.aborted) return
    const elapsed = (performance.now() - t0) / 1000
    // Asymptotic curve toward 0.88 while awaiting network response
    const est = 0.88 * (1 - Math.exp(-elapsed / 0.85))
    onProgress(est)
    raf = requestAnimationFrame(tickEstimated)
  }
  onProgress(0.02)
  raf = requestAnimationFrame(tickEstimated)

  try {
    const result = await handler(
      file,
      (fraction) => {
        reportedReal = true
        cancelAnimationFrame(raf)
        onProgress(Math.max(0, Math.min(1, fraction)))
      },
      signal,
    )
    cancelAnimationFrame(raf)
    onProgress(1)
    return result
  } catch (err) {
    cancelAnimationFrame(raf)
    throw err
  }
}

export function useUploadQueue({
  accept,
  maxSizeBytes = DEFAULT_MAX_BYTES,
  maxFiles,
  multiple = true,
  onUploadFile,
  onChange,
  onItemComplete,
  onAllComplete,
}: UseUploadQueueOptions) {
  const [items, setItems] = useState<UploadItem[]>([])
  const [phase, setPhase] = useState<QueuePhase>('empty')
  const itemsRef = useRef<UploadItem[]>([])
  const phaseRef = useRef<QueuePhase>('empty')
  const progress = useRef(new Map<string, number>())
  const aborts = useRef(new Map<string, AbortController>())
  const nextId = useRef(0)
  const batch = useRef(0)

  const optsRef = useRef({ accept, maxSizeBytes, maxFiles, multiple, onUploadFile, onChange, onItemComplete, onAllComplete })
  optsRef.current = { accept, maxSizeBytes, maxFiles, multiple, onUploadFile, onChange, onItemComplete, onAllComplete }

  const commit = useCallback((next: UploadItem[]) => {
    itemsRef.current = next
    setItems(next)
  }, [])

  const setPhaseBoth = useCallback((p: QueuePhase) => {
    phaseRef.current = p
    setPhase(p)
  }, [])

  const patch = useCallback(
    (id: string, change: Partial<UploadItem>) => commit(itemsRef.current.map((it) => (it.id === id ? { ...it, ...change } : it))),
    [commit],
  )

  const settle = useCallback(() => {
    const list = itemsRef.current
    if (list.some((i) => i.status === 'queued' || i.status === 'uploading')) return
    const valid = list.filter((i) => i.status !== 'rejected')
    if (!valid.length) {
      setPhaseBoth(list.length ? 'attention' : 'empty')
      return
    }
    if (valid.some((i) => i.status === 'failed')) {
      setPhaseBoth('attention')
      return
    }
    if (phaseRef.current === 'processing' || phaseRef.current === 'done') return
    setPhaseBoth('processing')
    const b = batch.current
    const finalizeDelay = optsRef.current.onUploadFile ? 360 : 220
    window.setTimeout(() => {
      if (b === batch.current && phaseRef.current === 'processing') {
        setPhaseBoth('done')
        optsRef.current.onAllComplete?.(itemsRef.current.filter((i) => i.status === 'done'))
      }
    }, finalizeDelay)
  }, [setPhaseBoth])

  const pump = useCallback(() => {
    const list = itemsRef.current
    if (list.some((i) => i.status === 'uploading')) return
    const next = list.find((i) => i.status === 'queued')
    if (!next) return settle()
    setPhaseBoth('uploading')
    const ctrl = new AbortController()
    aborts.current.set(next.id, ctrl)
    progress.current.set(next.id, 0)
    patch(next.id, { status: 'uploading', error: undefined })
    const b = batch.current
    const handler = optsRef.current.onUploadFile

    const job: Promise<unknown> =
      handler && next.info.file
        ? runRealUpload(next.info.file, handler, (p) => progress.current.set(next.id, p), ctrl.signal)
        : animateLocalStaging((p) => progress.current.set(next.id, p), ctrl.signal, list.length > 1 ? 380 : 480)

    job.then(
      (result) => {
        if (b !== batch.current) return
        aborts.current.delete(next.id)
        progress.current.set(next.id, 1)
        const updated: UploadItem = { ...next, status: 'done', result }
        patch(next.id, { status: 'done', result })
        optsRef.current.onItemComplete?.(updated)
        pump()
      },
      (err: unknown) => {
        if (b !== batch.current) return
        aborts.current.delete(next.id)
        if (err instanceof DOMException && err.name === 'AbortError') return
        const msg = err instanceof Error ? err.message : 'Upload failed'
        patch(next.id, { status: 'failed', error: msg })
        pump()
      },
    )
  }, [patch, settle, setPhaseBoth])

  const reset = useCallback(() => {
    batch.current++
    aborts.current.forEach((c) => c.abort())
    aborts.current.clear()
    progress.current.clear()
    itemsRef.current.forEach((i) => {
      if (i.info.thumb?.startsWith('blob:')) URL.revokeObjectURL(i.info.thumb)
    })
    commit([])
    setPhaseBoth('empty')
  }, [commit, setPhaseBoth])

  const add = useCallback(
    (files: FileInfo[]) => {
      const { accept: acc, maxSizeBytes: limit, maxFiles: cap, multiple: multi } = optsRef.current
      if (phaseRef.current === 'done' || !multi) reset()
      const incoming = multi ? (cap ? files.slice(0, cap) : files) : files.slice(0, 1)
      const existing = itemsRef.current
      const fresh: UploadItem[] = []
      const mbLimit = Math.max(1, Math.round(limit / (1024 * 1024)))

      incoming.forEach((info) => {
        if (multi && existing.some((e) => e.info.name === info.name && e.info.size === info.size && e.status !== 'rejected')) return
        const id = `f${++nextId.current}`
        const tooBig = info.size > limit
        const unsupported = info.file ? !matchesAccept(info.file, acc) : false
        const error = tooBig
          ? `Too large · ${(info.size / (1024 * 1024)).toFixed(1)} MB (max ${mbLimit} MB)`
          : unsupported
            ? 'File type not accepted'
            : undefined
        fresh.push({ id, info, status: error ? 'rejected' : 'queued', error, slot: existing.length + fresh.length })
      })
      if (!fresh.length) return fresh
      commit([...existing, ...fresh])
      pump()
      if (!fresh.some((f) => f.status === 'queued')) settle()
      return fresh
    },
    [commit, pump, reset, settle],
  )

  const retry = useCallback(
    (id?: string) => {
      const target = itemsRef.current.find((i) => i.status === 'failed' && (!id || i.id === id))
      if (!target) return
      patch(target.id, { status: 'queued', error: undefined })
      setPhaseBoth('uploading')
      pump()
    },
    [patch, pump, setPhaseBoth],
  )

  const remove = useCallback(
    (id: string) => {
      aborts.current.get(id)?.abort()
      aborts.current.delete(id)
      progress.current.delete(id)
      const item = itemsRef.current.find((i) => i.id === id)
      if (item?.info.thumb?.startsWith('blob:')) URL.revokeObjectURL(item.info.thumb)
      const remaining = itemsRef.current.filter((i) => i.id !== id)
      commit(remaining)
      if (!remaining.length) {
        setPhaseBoth('empty')
        return
      }
      pump()
    },
    [commit, pump, setPhaseBoth],
  )

  useEffect(() => {
    optsRef.current.onChange?.(items, phase)
  }, [items, phase])

  useEffect(
    () => () => {
      batch.current++
      aborts.current.forEach((c) => c.abort())
    },
    [],
  )

  return {
    items,
    phase,
    itemsRef,
    phaseRef,
    progress,
    add,
    retry,
    remove,
    reset,
  }
}
