export type FileKind = 'image' | 'pdf' | 'video' | 'spreadsheet' | 'document' | 'code' | 'archive' | 'other'

export interface FileInfo {
  name: string
  size: number
  kind: FileKind
  /** Thumbnail URL for images and videos. */
  thumb?: string
  /** The real File, when there is one. */
  file?: File
  /** Drawn artwork for demo/sample cards. */
  art?: 'swatches' | 'palette'
}

const MB = 1024 * 1024

export const DEFAULT_MAX_BYTES = 50 * MB
export const DEFAULT_ACCEPT = '*/*'

export function kindOf(file: Pick<File, 'name' | 'type'>): FileKind {
  const type = (file.type || '').toLowerCase()
  const name = (file.name || '').toLowerCase()
  if (type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|ico|avif|bmp)$/i.test(name)) return 'image'
  if (type.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi)$/i.test(name)) return 'video'
  if (type === 'application/pdf' || /\.pdf$/i.test(name)) return 'pdf'
  if (/\.(csv|xlsx?|ods)$/i.test(name) || type.includes('spreadsheet') || type.includes('excel') || type === 'text/csv') return 'spreadsheet'
  if (/\.(json|xml|yaml|yml|dat)$/i.test(name) || type.includes('json') || type.includes('xml')) return 'code'
  if (/\.(zip|tar|gz|rar|7z)$/i.test(name) || type.includes('zip') || type.includes('compressed')) return 'archive'
  if (/\.(docx?|txt|rtf|md|pptx?)$/i.test(name) || type.startsWith('text/') || type.includes('wordprocessing')) return 'document'
  return 'other'
}

export function matchesAccept(file: Pick<File, 'name' | 'type'>, accept?: string): boolean {
  if (!accept || accept.trim() === '' || accept.trim() === '*' || accept.trim() === '*/*') return true
  const tokens = accept
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
  if (!tokens.length) return true
  const fileType = (file.type || '').toLowerCase()
  const fileName = (file.name || '').toLowerCase()
  return tokens.some((token) => {
    if (token === '*/*' || token === '*') return true
    if (token.startsWith('.')) return fileName.endsWith(token)
    if (token.endsWith('/*')) {
      const prefix = token.slice(0, -1)
      if (fileType.startsWith(prefix)) return true
      // Extension fallback for OSes that omit MIME types on drag/drop
      if (prefix === 'image/') return kindOf(file) === 'image'
      if (prefix === 'video/') return kindOf(file) === 'video'
      if (prefix === 'text/') return kindOf(file) === 'document' || kindOf(file) === 'spreadsheet' || kindOf(file) === 'code'
      return false
    }
    if (fileType === token) return true
    if (token === 'application/pdf' && fileName.endsWith('.pdf')) return true
    if (token === 'application/json' && fileName.endsWith('.json')) return true
    if (token === 'text/csv' && fileName.endsWith('.csv')) return true
    if (token === 'image/x-icon' && fileName.endsWith('.ico')) return true
    if (token === 'image/svg+xml' && fileName.endsWith('.svg')) return true
    return false
  })
}

export function fromFile(file: File): FileInfo {
  const kind = kindOf(file)
  const thumb = kind === 'image' && typeof URL !== 'undefined' ? URL.createObjectURL(file) : undefined
  return { name: file.name, size: file.size, kind, file, thumb }
}

export function formatSize(bytes: number): string {
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${Math.max(1, bytes)} B`
}

/** "1.6 of 4.2 MB" while a file is going up. */
export function formatSent(fraction: number, bytes: number): string {
  if (bytes >= MB) return `${((bytes * fraction) / MB).toFixed(1)} of ${(bytes / MB).toFixed(1)} MB`
  return `${Math.round((bytes * fraction) / 1024)} of ${Math.max(1, Math.round(bytes / 1024))} KB`
}

export const extOf = (name: string) => {
  const parts = name.split('.')
  if (parts.length < 2) return 'FILE'
  return (parts.pop() ?? 'FILE').toUpperCase().slice(0, 4)
}

export function describeAccept(accept?: string, maxBytes = DEFAULT_MAX_BYTES): string {
  const maxLabel = `up to ${Math.round(maxBytes / MB)} MB`
  if (!accept || accept === '*' || accept === '*/*') return `All supported files · ${maxLabel}`
  const cleaned = accept
    .split(',')
    .map((t) =>
      t
        .trim()
        .replace(/^image\/\*/i, 'Images')
        .replace(/^video\/\*/i, 'Video')
        .replace(/^image\/(png|jpeg|jpg|webp|svg\+xml|gif|x-icon)$/i, (_, ext) => (ext === 'svg+xml' ? 'SVG' : ext === 'x-icon' ? 'ICO' : ext.toUpperCase()))
        .replace(/^application\/pdf$/i, 'PDF')
        .replace(/^application\/json$/i, 'JSON')
        .replace(/^text\/csv$/i, 'CSV')
        .replace(/^\./, '')
        .toUpperCase(),
    )
    .filter(Boolean)
  const uniq = Array.from(new Set(cleaned)).slice(0, 5)
  if (!uniq.length) return `Files · ${maxLabel}`
  return `${uniq.join(', ')} · ${maxLabel}`
}
