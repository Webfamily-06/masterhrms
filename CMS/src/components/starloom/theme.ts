'use client'

import { useEffect, useState } from 'react'
import { normalizeHex } from './color'

export type StarloomThemeMode = 'light' | 'dark'

function detectDarkMode(): StarloomThemeMode {
  if (typeof document === 'undefined') return 'light'
  const el = document.documentElement
  const body = document.body
  const isDark =
    el.classList.contains('dark') ||
    el.getAttribute('data-theme') === 'dark' ||
    el.getAttribute('data-theme-mode') === 'dark' ||
    body?.classList.contains('dark') ||
    body?.getAttribute('data-theme') === 'dark'
  return isDark ? 'dark' : 'light'
}

function resolvePrimaryHex(fallback = '#0d6efd'): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return fallback
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim()
  if (!raw) return fallback
  if (raw.startsWith('#') || raw.startsWith('rgb')) return normalizeHex(raw, fallback)
  try {
    const probe = document.createElement('span')
    probe.style.color = raw
    probe.style.display = 'none'
    document.body.appendChild(probe)
    const computed = getComputedStyle(probe).color
    probe.remove()
    return normalizeHex(computed, fallback)
  } catch {
    return fallback
  }
}

/**
 * Synchronizes Starloom components with Master HRMS's live dark/light mode and tenant `--primary` color.
 * Starts with deterministic SSR-safe defaults to avoid React hydration mismatches, then syncs on mount.
 */
export function useStarloomTheme(
  overrideTheme?: StarloomThemeMode,
  overrideAccent?: string,
  fallbackAccent = '#0d6efd',
): { theme: StarloomThemeMode; accent: string } {
  const [detectedTheme, setDetectedTheme] = useState<StarloomThemeMode>(overrideTheme ?? 'light')
  const [detectedAccent, setDetectedAccent] = useState<string>(
    overrideAccent ? normalizeHex(overrideAccent, fallbackAccent) : fallbackAccent,
  )

  useEffect(() => {
    const sync = () => {
      if (!overrideTheme) setDetectedTheme(detectDarkMode())
      if (!overrideAccent) setDetectedAccent(resolvePrimaryHex(fallbackAccent))
    }
    sync()
    if (typeof MutationObserver === 'undefined') return
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style', 'data-theme', 'data-theme-mode'],
    })
    return () => observer.disconnect()
  }, [overrideTheme, overrideAccent, fallbackAccent])

  return {
    theme: overrideTheme ?? detectedTheme,
    accent: overrideAccent ? normalizeHex(overrideAccent, fallbackAccent) : detectedAccent,
  }
}
