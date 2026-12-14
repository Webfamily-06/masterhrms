import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export interface PickedProofAttachment {
  name: string;
  dataUrl: string;
  mimeType: string;
  uri?: string;
  size?: number;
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
      type: '*/*',
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.[0]) return null;
    const doc = res.assets[0];
    const mime = doc.mimeType || 'application/octet-stream';
    let dataUrl = doc.uri;
    if (Platform.OS !== 'web' && doc.uri) {
      try {
        const b64 = await FileSystem.readAsStringAsync(doc.uri, {
          encoding: 'base64' as any,
        });
        if (b64) dataUrl = `data:${mime};base64,${b64}`;
      } catch {
        dataUrl = doc.uri;
      }
    }
    return {
      name: doc.name || `document-${Date.now()}`,
      dataUrl,
      mimeType: mime,
      uri: doc.uri,
      size: doc.size ?? undefined,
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
    const dataUrl = asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri;
    return { name, dataUrl, mimeType: mime, uri: asset.uri, size: asset.fileSize ?? undefined };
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
  const dataUrl = asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri;
  return { name, dataUrl, mimeType: mime, uri: asset.uri, size: asset.fileSize ?? undefined };
}
