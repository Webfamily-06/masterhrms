import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { getApiBaseUrl } from '@/services/env';
import { getSecureItem, STORAGE_KEYS } from '@/services/storage';

export interface AuthenticatedDownloadResult {
  ok: boolean;
  fileName: string;
  error?: string;
}

export type AuthenticatedPdfDownloadResult = AuthenticatedDownloadResult;

export interface AuthenticatedFileDownloadOptions {
  mimeType?: string;
  uti?: string;
}

/**
 * Downloads an authenticated binary/file from MasterHRMS backend (PDF, Apple Wallet .pkpass, vCard .vcf):
 * - On Web: fetches with Bearer token + tenant header and triggers browser download.
 * - On iOS / Android: downloads into cache directory via FileSystem.downloadAsync
 *   with Authorization header and opens native share / Apple Wallet / Contacts sheet.
 */
export async function downloadAuthenticatedFile(
  apiPath: string,
  fileName: string,
  options?: AuthenticatedFileDownloadOptions
): Promise<AuthenticatedDownloadResult> {
  const mimeType = options?.mimeType || 'application/octet-stream';
  const uti = options?.uti;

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
      Accept: `${mimeType}, */*`,
      'x-client-platform': 'mobile',
      'x-mobile-app': 'true',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (tenantSlug) headers['x-tenant-slug'] = tenantSlug;

    if (Platform.OS === 'web') {
      const resp = await fetch(url, { headers });
      if (!resp.ok) {
        let serverMsg = `Download failed (HTTP ${resp.status}).`;
        try {
          const json = (await resp.json()) as { error?: string };
          if (json?.error) serverMsg = json.error;
        } catch {
          // ignore non-json
        }
        return { ok: false, fileName, error: serverMsg };
      }
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 60_000);
      return { ok: true, fileName };
    }

    const dir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
    if (!dir) {
      return { ok: false, fileName, error: 'Device cache directory is unavailable.' };
    }
    const targetUri = `${dir}${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const res = await FileSystem.downloadAsync(url, targetUri, { headers });
    if (res.status < 200 || res.status >= 300) {
      return { ok: false, fileName, error: `Download failed (HTTP ${res.status}).` };
    }
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(res.uri, {
        mimeType,
        dialogTitle: fileName,
        ...(uti ? { UTI: uti } : {}),
      });
    }
    return { ok: true, fileName };
  } catch (err: unknown) {
    return {
      ok: false,
      fileName,
      error: err instanceof Error ? err.message : 'Unable to download file.',
    };
  }
}

export async function downloadAuthenticatedPdf(
  apiPath: string,
  suggestedFileName: string
): Promise<AuthenticatedPdfDownloadResult> {
  const safeFileName = suggestedFileName.toLowerCase().endsWith('.pdf')
    ? suggestedFileName
    : `${suggestedFileName}.pdf`;
  return downloadAuthenticatedFile(apiPath, safeFileName, {
    mimeType: 'application/pdf',
    uti: 'com.adobe.pdf',
  });
}
