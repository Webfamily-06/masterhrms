import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/csv',
  'text/plain',
] as const;

const BLOCKED_ATTACHMENT_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'application/x-msdownload',
  'application/x-sh',
  'application/vnd.android.package-archive',
]);

const BLOCKED_ATTACHMENT_EXT_RE =
  /\.(exe|dll|bat|cmd|sh|bash|ps1|vbs|msi|apk|com|scr|jar|php|html?|xhtml|svg|m?js|cjs|ts)$/i;

export interface PickedProofAttachment {
  name: string;
  dataUrl: string;
  mimeType: string;
  uri?: string;
  size?: number;
}

function assertSafeAttachment(name: string, mimeType: string, size?: number): void {
  const cleanMime = String(mimeType || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  if (
    BLOCKED_ATTACHMENT_MIME_TYPES.has(cleanMime) ||
    BLOCKED_ATTACHMENT_EXT_RE.test(cleanName)
  ) {
    throw new Error('This file type is not permitted. Please choose a PDF, image, or Office document.');
  }
  if (typeof size === 'number' && size > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new Error('File exceeds the maximum allowed size of 10 MB. Please choose a smaller file.');
  }
}

/**
 * Picks a supporting proof photo or document (leave proof, expense receipt, document renewal,
 * profile avatar, bug report) across iOS, Android, and Web.
 */
export async function pickProofAttachment(
  source: 'library' | 'camera' | 'document' = 'library'
): Promise<PickedProofAttachment | null> {
  if (source === 'document') {
    const res = await DocumentPicker.getDocumentAsync({
      type: [...ALLOWED_DOCUMENT_MIME_TYPES],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.[0]) return null;
    const doc = res.assets[0];
    const mime = doc.mimeType || 'application/octet-stream';
    const name = doc.name || `document-${Date.now()}`;
    let fileSize = doc.size ?? undefined;

    if (fileSize === undefined && Platform.OS !== 'web' && doc.uri) {
      try {
        const info = await FileSystem.getInfoAsync(doc.uri);
        if (info.exists && 'size' in info && typeof info.size === 'number') {
          fileSize = info.size;
        }
      } catch {
        // Ignore info lookup errors on non-file URIs
      }
    }

    assertSafeAttachment(name, mime, fileSize);

    let dataUrl = doc.uri;
    if (Platform.OS !== 'web' && doc.uri) {
      try {
        const b64 = await FileSystem.readAsStringAsync(doc.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        if (b64) dataUrl = `data:${mime};base64,${b64}`;
      } catch {
        dataUrl = doc.uri;
      }
    }
    return {
      name,
      dataUrl,
      mimeType: mime,
      uri: doc.uri,
      size: fileSize,
    };
  }

  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== 'granted') {
      throw new Error('Camera permission is required to capture a photo.');
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      base64: true,
      quality: 0.55,
    });
    if (res.canceled || !res.assets[0]) return null;
    const asset = res.assets[0];
    const mime = asset.mimeType || 'image/jpeg';
    const name = asset.fileName || `proof-${Date.now()}.jpg`;
    assertSafeAttachment(name, mime, asset.fileSize ?? undefined);
    const dataUrl = asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri;
    return { name, dataUrl, mimeType: mime, uri: asset.uri, size: asset.fileSize ?? undefined };
  }

  const libPerm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (libPerm.status !== 'granted') {
    throw new Error('Photo library permission is required to select an image.');
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    base64: true,
    quality: 0.55,
  });
  if (res.canceled || !res.assets[0]) return null;
  const asset = res.assets[0];
  const mime = asset.mimeType || 'image/jpeg';
  const name = asset.fileName || `attachment-${Date.now()}.jpg`;
  assertSafeAttachment(name, mime, asset.fileSize ?? undefined);
  const dataUrl = asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri;
  return { name, dataUrl, mimeType: mime, uri: asset.uri, size: asset.fileSize ?? undefined };
}
