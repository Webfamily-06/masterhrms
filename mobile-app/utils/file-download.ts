import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { getApiBaseUrl } from '@/services/env';
import { getSecureItem, STORAGE_KEYS } from '@/services/storage';

export interface AuthenticatedPdfDownloadResult {
  ok: boolean;
  fileName: string;
  error?: string;
}

/**
 * Downloads an authenticated PDF from MasterHRMS backend:
 * - On Web: fetches with Bearer token and triggers direct `.pdf` download.
 * - On iOS / Android: downloads into cache directory via FileSystem.downloadAsync
 *   with Authorization header and opens native share/save sheet.
 */
export async function downloadAuthenticatedPdf(
  apiPath: string,
  suggestedFileName: string
): Promise<AuthenticatedPdfDownloadResult> {
  const safeFileName = suggestedFileName.toLowerCase().endsWith('.pdf')
    ? suggestedFileName
    : `${suggestedFileName}.pdf`;

  try {
    const baseUrl = getApiBaseUrl();
    const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
    const url = `${baseUrl}${normalizedPath}`;
    const [token, tenantRaw] = await Promise.all([
      getSecureItem(STORAGE_KEYS.AUTH_TOKEN),
      getSecureItem(STORAGE_KEYS.TENANT_INFO),
    ]);
    let tenantSlug: string | null = null;
    if (tenantRaw) {
      try {
        const parsed = JSON.parse(tenantRaw) as { slug?: string };
        if (typeof parsed?.slug === 'string') tenantSlug = parsed.slug;
      } catch {
        tenantSlug = null;
      }
    }

    const headers: Record<string, string> = {
      Accept: 'application/pdf',
      'x-client-platform': 'mobile',
      'x-mobile-app': 'true',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (tenantSlug) headers['x-tenant-slug'] = tenantSlug;

    if (Platform.OS === 'web') {
      const resp = await fetch(url, { headers });
      if (!resp.ok) {
        return { ok: false, fileName: safeFileName, error: `Download failed (HTTP ${resp.status}).` };
      }
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = safeFileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 60_000);
      return { ok: true, fileName: safeFileName };
    }

    const dir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
    if (!dir) {
      return { ok: false, fileName: safeFileName, error: 'Device cache directory is unavailable.' };
    }
    const targetUri = `${dir}${safeFileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const res = await FileSystem.downloadAsync(url, targetUri, { headers });
    if (res.status < 200 || res.status >= 300) {
      return { ok: false, fileName: safeFileName, error: `Download failed (HTTP ${res.status}).` };
    }
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(res.uri, {
        mimeType: 'application/pdf',
        dialogTitle: safeFileName,
        UTI: 'com.adobe.pdf',
      });
    }
    return { ok: true, fileName: safeFileName };
  } catch (err: unknown) {
    return {
      ok: false,
      fileName: safeFileName,
      error: err instanceof Error ? err.message : 'Unable to download PDF.',
    };
  }
}
