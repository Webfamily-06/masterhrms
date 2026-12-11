import * as ImagePicker from 'expo-image-picker';

export interface PickedProofAttachment {
  name: string;
  dataUrl: string;
  mimeType: string;
}

/**
 * Picks a supporting proof photo (leave proof, expense receipt, document renewal)
 * using native ImagePicker (works on iOS, Android & Web without extra native modules).
 */
export async function pickProofAttachment(
  source: 'library' | 'camera' = 'library'
): Promise<PickedProofAttachment | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== 'granted') {
      throw new Error('Camera permission is required to capture a photo.');
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      base64: true,
      quality: 0.5,
    });
    if (res.canceled || !res.assets[0]) return null;
    const asset = res.assets[0];
    const mime = asset.mimeType || 'image/jpeg';
    const name = asset.fileName || `proof-${Date.now()}.jpg`;
    const dataUrl = asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri;
    return { name, dataUrl, mimeType: mime };
  }

  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    base64: true,
    quality: 0.5,
  });
  if (res.canceled || !res.assets[0]) return null;
  const asset = res.assets[0];
  const mime = asset.mimeType || 'image/jpeg';
  const name = asset.fileName || `attachment-${Date.now()}.jpg`;
  const dataUrl = asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri;
  return { name, dataUrl, mimeType: mime };
}
