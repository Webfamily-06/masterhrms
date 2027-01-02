const SETTINGS_ENDPOINT = '/api/cms/pages/system-platform-settings';
const CACHE_TTL_MS = 60_000;

let cachedData: any | null = null;
let cachedAt = 0;
let inFlightPromise: Promise<any | null> | null = null;

/**
 * Deduplicates concurrent and back-to-back footer fetches for public platform settings
 * across Footer, FooterBottom, FooterSocialLinks, and React StrictMode double mounts.
 */
export async function fetchPlatformSettingsCached(forceRefresh = false): Promise<any | null> {
  const now = Date.now();
  if (!forceRefresh && cachedData !== null && now - cachedAt < CACHE_TTL_MS) {
    return cachedData;
  }

  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    try {
      const res = await fetch(SETTINGS_ENDPOINT, { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json();
      cachedData = data;
      cachedAt = Date.now();
      return data;
    } catch {
      return null;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

export function clearPlatformSettingsCache(): void {
  cachedData = null;
  cachedAt = 0;
  inFlightPromise = null;
}
