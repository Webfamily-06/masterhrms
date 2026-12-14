'use client'

import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  type Ref,
} from 'react'
import { useReducedMotion } from 'motion/react'
import gsap from 'gsap'
import { Conveyor } from './conveyor'
import { complete, floorRipple, landFan, processing, restAll, wake, type LandTarget } from './choreography'
import { DEFAULT_MAX_BYTES, describeAccept, formatSize, fromFile, type FileInfo } from './files'
import { FAN_OFFSET, LIFT, TILE_H, TILE_W, fanSpot, stackSpot } from './layout'
import type { PillMode, RowView } from './parts'
import { useUploadQueue, type QueuePhase, type RealUploadHandler, type UploadItem } from './useUploadQueue'

export interface FileUploadHandle {
  pickUp(files: FileInfo[]): void
  dragMove(clientX: number, clientY: number): void
  drop(): void
  addFiles(files: FileInfo[]): void
  browse(): void
  retry(id?: string): void
  reset(): void
}

export type Visual = 'idle' | 'uploading' | 'processing' | 'done'

export interface UploadFlowOptions {
  ref?: Ref<FileUploadHandle>
  particles: boolean
  scale?: number
  accept?: string
  maxSizeBytes?: number
  maxFiles?: number
  multiple?: boolean
  disabled?: boolean
  title?: string
  subtitle?: string
  buttonLabel?: string
  onFileSelect?: (file: File) => void
  onFilesSelected?: (files: File[]) => void
  onUploadFile?: RealUploadHandler
  onRemoveFile?: (item: UploadItem) => void
  onChange?: (items: UploadItem[], phase: QueuePhase) => void
  onDone?: (items: UploadItem[]) => void
  onReset?: () => void
}

export function useUploadFlow({
  ref,
  particles,
  scale = 1,
  accept,
  maxSizeBytes = DEFAULT_MAX_BYTES,
  maxFiles,
  multiple = true,
  disabled = false,
  title: customTitle,
  subtitle: customSubtitle,
  buttonLabel: customButtonLabel,
  onFileSelect,
  onFilesSelected,
  onUploadFile,
  onRemoveFile,
  onChange,
  onDone,
  onReset,
}: UploadFlowOptions) {
  const rootRef = useRef<HTMLDivElement>(null)
  const wellRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const reduce = useReducedMotion() ?? false

  const queue = useUploadQueue({
    accept,
    maxSizeBytes,
    maxFiles,
    multiple,
    onUploadFile,
    onChange,
  })
  const { items } = queue

  const [carry, setCarryState] = useState<FileInfo[] | null>(null)
  const carryRef = useRef<FileInfo[] | null>(null)
  const setCarry = (c: FileInfo[] | null) => {
    carryRef.current = c
    setCarryState(c)
  }
  const [hover, setHover] = useState(false)
  const [hoverCount, setHoverCount] = useState(0)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [shownDone, setShownDone] = useState<ReadonlySet<string>>(new Set())
  const [visual, setVisualState] = useState<Visual>('idle')
  const visualRef = useRef<Visual>('idle')
  const setVisual = (v: Visual) => {
    visualRef.current = v
    setVisualState(v)
  }
  const [announce, setAnnounce] = useState('')

  const conveyor = useRef<Conveyor | null>(null)
  const live = useRef(new Set<gsap.core.Animation>())
  const timers = useRef<gsap.core.Tween[]>([])
  const fan = useRef<{ x: number; y: number; t: number; tilt: number } | null>(null)
  const pendingLand = useRef<{ x: number; y: number } | null>(null)
  const hoverRef = useRef(false)
  const processReady = useRef(false)
  const lean = useRef<{ rot: gsap.QuickToFunc; x: gsap.QuickToFunc } | null>(null)
  const cbs = useRef({ onDone, onReset, onFileSelect, onFilesSelected, onRemoveFile })
  cbs.current = { onDone, onReset, onFileSelect, onFilesSelected, onRemoveFile }
  const scaleRef = useRef(scale)
  scaleRef.current = scale

  const track = <T extends gsap.core.Animation>(a: T) => {
    live.current.add(a)
    a.eventCallback('onComplete', () => live.current.delete(a))
    return a
  }
  const later = (s: number, fn: () => void) => timers.current.push(gsap.delayedCall(s, fn))
  const nameOf = (id: string) => queue.itemsRef.current.find((i) => i.id === id)?.info.name ?? 'File'

  const hooksRef = useRef({ onAllGulped: () => {} })
  useEffect(() => {
    const root = rootRef.current
    const well = wellRef.current
    if (!root || !well) return
    const c = new Conveyor(
      root,
      well,
      {
        status: (id) => queue.itemsRef.current.find((i) => i.id === id)?.status,
        progress: (id) => queue.progress.current.get(id) ?? 0,
        size: (id) => queue.itemsRef.current.find((i) => i.id === id)?.info.size ?? 0,
        batch: () => queue.itemsRef.current.filter((i) => i.status !== 'rejected').map((i) => i.id),
        onActive: (id) => setActiveId(id),
        onGulped: (id) => {
          setShownDone((s) => new Set(s).add(id))
          setAnnounce(`${nameOf(id)} uploaded`)
        },
        onSpat: (id) => setAnnounce(`${nameOf(id)}: upload failed. Tap Retry to try again.`),
        onAllGulped: () => hooksRef.current.onAllGulped(),
      },
      { reduce, particles },
    )
    conveyor.current = c
    return () => {
      c.destroy()
      conveyor.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, particles])

  useEffect(
    () => () => {
      live.current.forEach((a) => a.kill())
      timers.current.forEach((t) => t.kill())
    },
    [],
  )

  const tryComplete = () => {
    const root = rootRef.current
    if (!root || visualRef.current !== 'processing' || !processReady.current || queue.phaseRef.current !== 'done') return
    setVisual('done')
    track(complete(root, { particles, reduce }))
    setAnnounce('Upload complete')
    cbs.current.onDone?.(queue.itemsRef.current.filter((i) => i.status === 'done'))
  }

  hooksRef.current.onAllGulped = () => {
    const root = rootRef.current
    if (!root) return
    setVisual('processing')
    processReady.current = false
    track(processing(root, reduce))
    later(reduce ? 0.08 : 0.48, () => {
      processReady.current = true
      tryComplete()
    })
  }

  useEffect(() => {
    if (queue.phase === 'done') tryComplete()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue.phase])

  const scaleOf = (root: HTMLElement) => root.getBoundingClientRect().width / root.offsetWidth || 1
  const liveScale = () => {
    const root = rootRef.current
    const inner = innerRef.current
    if (!root || !inner) return scaleRef.current
    const k = scaleOf(root)
    return inner.getBoundingClientRect().width / (332 * k) || scaleRef.current
  }
  const toLocal = (cx: number, cy: number) => {
    const root = rootRef.current!
    const rr = root.getBoundingClientRect()
    const k = scaleOf(root)
    return { x: (cx - rr.left) / k, y: (cy - rr.top) / k }
  }
  const innerOrigin = () => {
    const root = rootRef.current!
    const rr = root.getBoundingClientRect()
    const wr = (innerRef.current ?? wellRef.current)!.getBoundingClientRect()
    const k = scaleOf(root)
    return { x: (wr.left - rr.left) / k, y: (wr.top - rr.top) / k }
  }

  function setHovering(on: boolean, count = 0) {
    const root = rootRef.current
    if (!root || hoverRef.current === on) return
    hoverRef.current = on
    setHover(on)
    if (on) setHoverCount(count)
    track(wake(root, on, reduce))
    if (!on) leanTo(null)
  }

  function leanTo(clientX: number | null) {
    const well = wellRef.current
    const lift = rootRef.current?.querySelector<HTMLElement>('[data-part="cloud-lift"]')
    if (!well || !lift || reduce) return
    if (!lean.current) {
      lean.current = {
        rot: gsap.quickTo(lift, 'rotation', { duration: 0.55, ease: 'power3.out' }),
        x: gsap.quickTo(lift, 'x', { duration: 0.55, ease: 'power3.out' }),
      }
    }
    let d = 0
    if (clientX !== null) {
      const r = well.getBoundingClientRect()
      d = Math.max(-1, Math.min(1, (clientX - (r.left + r.width / 2)) / (r.width / 2)))
    }
    lean.current.rot(d * 6)
    lean.current.x(d * 9)
  }

  const fanEls = () => Array.from(layerRef.current?.querySelectorAll<HTMLElement>('[data-fan]') ?? [])
  function placeFan() {
    const f = fan.current
    if (!f) return
    const s = liveScale()
    const rad = (f.tilt * Math.PI) / 180
    const rot = (x: number, y: number) => ({ x: (x * Math.cos(rad) - y * Math.sin(rad)) * s, y: (x * Math.sin(rad) + y * Math.cos(rad)) * s })
    const ax = f.x + FAN_OFFSET.x * s
    const ay = f.y + FAN_OFFSET.y * s
    fanEls().forEach((el, i) => {
      const spot = fanSpot(i)
      const o = rot(spot.x, spot.y)
      gsap.set(el, { x: ax + o.x, y: ay + o.y, rotation: spot.rotation + f.tilt, xPercent: -50, yPercent: -50, scale: 1.06 * s, '--lift': 1, visibility: 'visible' })
    })
    const badge = layerRef.current?.querySelector<HTMLElement>('[data-part="fan-badge"]')
    if (badge) {
      const o = rot(TILE_W / 2 - 1, -TILE_H / 2 + 1)
      gsap.set(badge, { x: ax + o.x, y: ay + o.y, xPercent: -50, yPercent: -50, scale: s, visibility: 'visible' })
    }
  }

  function pickUp(files: FileInfo[]) {
    if (!files.length || disabled) return
    if (visualRef.current === 'done' || !multiple) softReset()
    fan.current = null
    setCarry(files)
  }

  function dragMove(clientX: number, clientY: number) {
    if (!carryRef.current || !rootRef.current || !wellRef.current) return
    const p = toLocal(clientX, clientY)
    const now = performance.now()
    const prev = fan.current
    const vx = prev ? ((p.x - prev.x) / Math.max(1, now - prev.t)) * 1000 : 0
    const target = Math.max(-12, Math.min(12, vx * 0.016))
    const tilt = prev ? prev.tilt + (target - prev.tilt) * 0.22 : 0
    fan.current = { x: p.x, y: p.y, t: now, tilt }
    placeFan()
    const r = wellRef.current.getBoundingClientRect()
    const inside = clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom
    setHovering(inside, carryRef.current.length)
    if (inside) leanTo(clientX)
  }

  function drop() {
    const files = carryRef.current
    const root = rootRef.current
    const well = wellRef.current
    if (!files || !root || !well || !fan.current) return
    setHovering(false)
    const created = queue.add(files)
    const validRealFiles = created
      .filter((c) => c.status !== 'rejected' && c.info.file)
      .map((c) => c.info.file as File)
    if (validRealFiles.length > 0) {
      cbs.current.onFilesSelected?.(validRealFiles)
      cbs.current.onFileSelect?.(validRealFiles[0])
    }

    const s = liveScale()
    const o = innerOrigin()
    const at = (x: number, y: number) => ({ x: o.x + x * s, y: o.y + y * s })
    const tiles: LandTarget[] = fanEls().map((el, i) => {
      const item = created.find((c) => c.info === files[i])
      if (!item) return { el, ...at(LIFT.x, 200), rotation: 0, scale: s, rejected: true }
      const spot = stackSpot(item.slot)
      if (item.status === 'rejected') return { el, ...at(spot.x + 46, spot.y), rotation: spot.rotation + 10, scale: s, rejected: true }
      return { el, ...at(spot.x, spot.y), rotation: spot.rotation, scale: s }
    })
    const badge = layerRef.current?.querySelector<HTMLElement>('[data-part="fan-badge"]')
    track(
      landFan({
        tiles,
        badge,
        reduce,
        onImpact: () => track(floorRipple(well)),
        onLanded: () => {
          created.filter((c) => c.status !== 'rejected').forEach((c) => conveyor.current?.place(c.id, c.slot))
          fan.current = null
          setCarry(null)
        },
      }),
    )
    if (visualRef.current === 'idle' && validRealFiles.length > 0) setVisual('uploading')
    const ok = created.filter((c) => c.status !== 'rejected').length
    setAnnounce(`${ok} ${ok === 1 ? 'file' : 'files'} added${created.length > ok ? `, ${created.length - ok} skipped` : ''}`)
  }

  function addAt(files: FileInfo[], clientX: number, clientY: number) {
    if (!files.length || disabled) return
    if (visualRef.current === 'done' || !multiple) softReset()
    pendingLand.current = { x: clientX, y: clientY }
    fan.current = null
    setCarry(files)
  }

  useLayoutEffect(() => {
    const p = pendingLand.current
    if (!carry || !p || !rootRef.current) return
    pendingLand.current = null
    const c = toLocal(p.x, p.y)
    const s = liveScale()
    fan.current = { x: c.x - FAN_OFFSET.x * s, y: c.y - FAN_OFFSET.y * s, t: performance.now(), tilt: 0 }
    placeFan()
    drop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carry])

  function addFiles(files: FileInfo[]) {
    if (!files.length || disabled) return
    const pill = rootRef.current?.querySelector('[data-part="pill"]') ?? wellRef.current
    const r = pill?.getBoundingClientRect()
    addAt(files, r ? r.left + r.width / 2 : 0, r ? r.top + r.height / 2 : 0)
  }

  const depth = useRef(0)
  const browse = () => {
    if (disabled) return
    inputRef.current?.click()
  }

  const wellProps = {
    onClick: () => {
      if (disabled) return
      if (queue.itemsRef.current.length === 0 || visualRef.current === 'done') browse()
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (disabled) return
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        browse()
      }
    },
    onDragEnter: (e: DragEvent) => {
      if (disabled || !e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      depth.current++
      setHovering(true, e.dataTransfer.items?.length ?? 0)
    },
    onDragOver: (e: DragEvent) => {
      if (disabled || !e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
      leanTo(e.clientX)
    },
    onDragLeave: () => {
      depth.current = Math.max(0, depth.current - 1)
      if (!depth.current) setHovering(false)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      depth.current = 0
      setHovering(false)
      if (disabled) return
      const dropped = Array.from(e.dataTransfer.files).map(fromFile)
      if (dropped.length) addAt(dropped, e.clientX, e.clientY)
    },
  }

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []).map(fromFile)
    e.target.value = ''
    if (list.length) addFiles(list)
  }

  function softReset() {
    const root = rootRef.current
    live.current.forEach((a) => a.kill())
    live.current.clear()
    timers.current.forEach((t) => t.kill())
    timers.current = []
    conveyor.current?.reset()
    queue.reset()
    lean.current = null
    fan.current = null
    pendingLand.current = null
    hoverRef.current = false
    processReady.current = false
    depth.current = 0
    setCarry(null)
    setHover(false)
    setActiveId(null)
    setShownDone(new Set())
    setVisual('idle')
    setAnnounce('')
    if (root) restAll(root)
    cbs.current.onReset?.()
  }

  const removeItem = (id: string) => {
    const target = queue.itemsRef.current.find((i) => i.id === id)
    conveyor.current?.remove(id)
    queue.remove(id)
    if (target) cbs.current.onRemoveFile?.(target)
    if (queue.itemsRef.current.length === 0) {
      if (rootRef.current) restAll(rootRef.current)
      setVisual('idle')
      setShownDone(new Set())
      cbs.current.onReset?.()
    }
  }

  useImperativeHandle(ref, () => ({
    pickUp,
    dragMove,
    drop,
    addFiles,
    browse,
    retry: (id) => queue.retry(id),
    reset: softReset,
  }))

  const valid = items.filter((i) => i.status !== 'rejected')
  const rejected = items.length - valid.length
  const failed = items.filter((i) => i.status === 'failed').length
  const bytes = valid.reduce((n, i) => n + i.info.size, 0)
  const filesWord = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`
  const attention = queue.phase === 'attention' && !activeId && failed > 0

  const defaultSubtitle = customSubtitle ?? describeAccept(accept, maxSizeBytes)
  let title = customTitle ?? (multiple ? 'Upload files' : 'Upload file')
  let subtitle = defaultSubtitle
  if (visual === 'done') {
    title = rejected ? `${filesWord(valid.length)} uploaded` : valid.length === 1 ? 'File uploaded' : 'All files uploaded'
    subtitle = rejected
      ? `${rejected} skipped`
      : `${filesWord(valid.length)} · ${formatSize(bytes)} · ready`
  } else if (visual === 'processing') {
    title = 'Almost there'
    subtitle = 'Finalizing upload…'
  } else if (attention) {
    title = `${failed} upload failed`
    subtitle = 'Check connection and tap Retry'
  } else if (items.length && valid.length) {
    title = multiple ? 'Uploading files' : 'Uploading file'
    subtitle = `${filesWord(valid.length)} · ${formatSize(bytes)}`
  } else if (items.length) {
    title = 'File not accepted'
    subtitle = items[0]?.error ?? 'Select a supported file format'
  } else if (hover) {
    subtitle = hoverCount ? `Release to upload ${filesWord(hoverCount)}` : 'Release to upload'
  }

  const inCount = valid.filter((i) => shownDone.has(i.id)).length
  let pillMode: PillMode = 'idle'
  let pillLabel = customButtonLabel ?? (multiple ? 'Browse files' : 'Choose file')
  if (visual === 'done') {
    pillMode = 'done'
    pillLabel = multiple ? 'Upload more' : 'Replace file'
  } else if (visual === 'processing') {
    pillMode = 'processing'
    pillLabel = 'Finishing up…'
  } else if (attention) {
    pillMode = 'attention'
    pillLabel = `${filesWord(failed)} failed`
  } else if (valid.length) {
    pillMode = 'uploading'
    pillLabel = `Uploading ${Math.min(valid.length, inCount + 1)} of ${valid.length}`
  }

  const onPill = () => {
    if (disabled) return
    if (pillMode === 'idle') browse()
    else if (pillMode === 'attention') queue.retry()
    else if (pillMode === 'done') {
      softReset()
      browse()
    }
  }

  const rowView = (it: UploadItem): RowView => {
    if (it.status === 'rejected') return 'rejected'
    if (it.status === 'failed') return 'failed'
    if (shownDone.has(it.id)) return 'done'
    if (activeId === it.id) return 'uploading'
    if (it.status === 'uploading' && !activeId) return 'connecting'
    return 'waiting'
  }

  return {
    rootRef,
    wellRef,
    innerRef,
    layerRef,
    inputRef,
    reduce,
    scale,
    queue,
    items,
    valid,
    carry,
    hover,
    visual,
    announce,
    title,
    subtitle,
    pillMode,
    pillLabel,
    onPill,
    browse,
    rowView,
    removeItem,
    softReset,
    wellProps,
    onInputChange,
    toLocal,
    innerOrigin,
    track,
    later,
  }
}

export type UploadFlow = ReturnType<typeof useUploadFlow>
