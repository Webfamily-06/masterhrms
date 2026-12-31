import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { tryRefreshAuthToken } from '@/services/api';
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
    let tenantId: string | null = null;
    if (tenantRaw) {
      try {
        const parsed = JSON.parse(tenantRaw) as { slug?: string; id?: string };
        if (typeof parsed?.slug === 'string' && parsed.slug.trim()) tenantSlug = parsed.slug.trim();
        if (typeof parsed?.id === 'string' && parsed.id.trim()) tenantId = parsed.id.trim();
      } catch {
        tenantSlug = null;
        tenantId = null;
      }
    }

    const headers: Record<string, string> = {
      Accept: `${mimeType}, */*`,
      'x-client-platform': 'mobile',
      'x-mobile-app': 'true',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (tenantSlug) headers['x-tenant-slug'] = tenantSlug;
    if (tenantId) headers['x-tenant-id'] = tenantId;

    if (Platform.OS === 'web') {
      let resp = await fetch(url, { headers });
      if (resp.status === 401) {
        const refreshedToken = await tryRefreshAuthToken(baseUrl);
        if (refreshedToken) {
          headers.Authorization = `Bearer ${refreshedToken}`;
          resp = await fetch(url, { headers });
        }
      }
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
    let res = await FileSystem.downloadAsync(url, targetUri, { headers });
    if (res.status === 401) {
      await FileSystem.deleteAsync(res.uri, { idempotent: true }).catch(() => {});
      const refreshedToken = await tryRefreshAuthToken(baseUrl);
      if (refreshedToken) {
        headers.Authorization = `Bearer ${refreshedToken}`;
        res = await FileSystem.downloadAsync(url, targetUri, { headers });
      }
    }
    if (res.status < 200 || res.status >= 300) {
      let serverMsg = `Download failed (HTTP ${res.status}).`;
      try {
        const errBody = await FileSystem.readAsStringAsync(res.uri);
        const parsedErr = JSON.parse(errBody) as { error?: string; message?: string };
        if (parsedErr?.error) serverMsg = `${parsedErr.error} (HTTP ${res.status})`;
        else if (parsedErr?.message) serverMsg = `${parsedErr.message} (HTTP ${res.status})`;
      } catch {
        // non-JSON error body
      } finally {
        await FileSystem.deleteAsync(res.uri, { idempotent: true }).catch(() => {});
      }
      return { ok: false, fileName, error: serverMsg };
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

export async function downloadTextFile(
  content: string,
  fileName: string,
  options?: AuthenticatedFileDownloadOptions
): Promise<AuthenticatedDownloadResult> {
  const mimeType = options?.mimeType || 'text/plain;charset=utf-8';
  const uti = options?.uti;

  try {
    if (Platform.OS === 'web') {
      const blob = new Blob([content], { type: mimeType });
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
    await FileSystem.writeAsStringAsync(targetUri, content, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(targetUri, {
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
      error: err instanceof Error ? err.message : 'Unable to export file.',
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
