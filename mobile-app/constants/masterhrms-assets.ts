import { type ImageSource } from 'expo-image';

/**
 * MasterHRMS Mobile App visual asset registry (49 lightweight PNG assets, < 1 MB total).
 * Static require() declarations guarantee deterministic Metro bundling across iOS, Android, and Web.
 */
export const MASTERHRMS_ASSETS = {
  // 3D Module Illustrations
  boxes: require('@/assets/masterhrms/3d/boxes.png'),
  business_building: require('@/assets/masterhrms/3d/business_building.png'),
  chart: require('@/assets/masterhrms/3d/chart.png'),
  chat: require('@/assets/masterhrms/3d/chat.png'),
  checklist: require('@/assets/masterhrms/3d/checklist.png'),
  customers: require('@/assets/masterhrms/3d/customers.png'),
  leave: require('@/assets/masterhrms/3d/leave.png'),
  location_pin: require('@/assets/masterhrms/3d/location_pin.png'),
  map_marker: require('@/assets/masterhrms/3d/map_marker.png'),
  money: require('@/assets/masterhrms/3d/money.png'),
  receive_cash: require('@/assets/masterhrms/3d/receive_cash.png'),
  route_dot: require('@/assets/masterhrms/3d/route_dot.png'),
  route_marker: require('@/assets/masterhrms/3d/route_marker.png'),
  salary: require('@/assets/masterhrms/3d/salary.png'),
  time: require('@/assets/masterhrms/3d/time.png'),
  visit: require('@/assets/masterhrms/3d/visit.png'),

  // Feature & Utility Visual Icons
  calendar: require('@/assets/masterhrms/icons/calendar.png'),
  camera: require('@/assets/masterhrms/icons/camera.png'),
  clients: require('@/assets/masterhrms/icons/clients.png'),
  clipboard: require('@/assets/masterhrms/icons/clipboard.png'),
  distance_travelled: require('@/assets/masterhrms/icons/distance_travelled.png'),
  expense: require('@/assets/masterhrms/icons/expense.png'),
  history: require('@/assets/masterhrms/icons/history.png'),
  info: require('@/assets/masterhrms/icons/info.png'),
  location_routes: require('@/assets/masterhrms/icons/location_routes.png'),
  map: require('@/assets/masterhrms/icons/map.png'),
  mobile_security_lock: require('@/assets/masterhrms/icons/mobile_security_lock.png'),
  moon: require('@/assets/masterhrms/icons/moon.png'),
  notification: require('@/assets/masterhrms/icons/notification.png'),
  pedestrian: require('@/assets/masterhrms/icons/pedestrian.png'),
  profile: require('@/assets/masterhrms/icons/profile.png'),
  rate: require('@/assets/masterhrms/icons/rate.png'),
  share: require('@/assets/masterhrms/icons/share.png'),
  shield: require('@/assets/masterhrms/icons/shield.png'),
  signboard: require('@/assets/masterhrms/icons/signboard.png'),
  sun: require('@/assets/masterhrms/icons/sun.png'),
  team: require('@/assets/masterhrms/icons/team.png'),
  terms: require('@/assets/masterhrms/icons/terms.png'),
  theme: require('@/assets/masterhrms/icons/theme.png'),
  translate: require('@/assets/masterhrms/icons/translate.png'),

  // File-Type Document Icons
  file_pdf: require('@/assets/masterhrms/files/pdf.png'),
  file_doc: require('@/assets/masterhrms/files/doc.png'),
  file_excel: require('@/assets/masterhrms/files/excel.png'),
  file_jpg: require('@/assets/masterhrms/files/jpg.png'),
  file_mp3: require('@/assets/masterhrms/files/mp3.png'),
  file_mp4: require('@/assets/masterhrms/files/mp4.png'),
  file_ppt: require('@/assets/masterhrms/files/ppt.png'),
  file_txt: require('@/assets/masterhrms/files/txt.png'),
  file_zip: require('@/assets/masterhrms/files/zip.png'),
} as const satisfies Record<string, ImageSource>;

export type MasterHrmsAssetKey = keyof typeof MASTERHRMS_ASSETS;

/**
 * Resolves the closest matching MasterHRMS file-type icon from a filename, URL, or MIME string.
 */
export function resolveFileTypeAsset(nameOrUrl?: string | null): MasterHrmsAssetKey {
  const lower = String(nameOrUrl || '').toLowerCase().split('?')[0];
  if (lower.endsWith('.pdf') || lower.includes('pdf')) return 'file_pdf';
  if (lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv') || lower.includes('sheet')) {
    return 'file_excel';
  }
  if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return 'file_ppt';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png') || lower.endsWith('.webp')) {
    return 'file_jpg';
  }
  if (lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.webm')) return 'file_mp4';
  if (lower.endsWith('.mp3') || lower.endsWith('.wav') || lower.endsWith('.m4a')) return 'file_mp3';
  if (lower.endsWith('.zip') || lower.endsWith('.rar') || lower.endsWith('.tar')) return 'file_zip';
  if (lower.endsWith('.txt') || lower.endsWith('.md')) return 'file_txt';
  return 'file_doc';
}
