import { type ImageSource } from 'expo-image';

/**
 * Cloned Open Core Employee App visual asset registry (49 lightweight PNG assets, < 1 MB total).
 * Static require() declarations guarantee deterministic Metro bundling across iOS, Android, and Web.
 */
export const OPENCORE_ASSETS = {
  // 3D Module Illustrations
  boxes: require('@/assets/opencore/3d/boxes.png'),
  business_building: require('@/assets/opencore/3d/business_building.png'),
  chart: require('@/assets/opencore/3d/chart.png'),
  chat: require('@/assets/opencore/3d/chat.png'),
  checklist: require('@/assets/opencore/3d/checklist.png'),
  customers: require('@/assets/opencore/3d/customers.png'),
  leave: require('@/assets/opencore/3d/leave.png'),
  location_pin: require('@/assets/opencore/3d/location_pin.png'),
  map_marker: require('@/assets/opencore/3d/map_marker.png'),
  money: require('@/assets/opencore/3d/money.png'),
  receive_cash: require('@/assets/opencore/3d/receive_cash.png'),
  route_dot: require('@/assets/opencore/3d/route_dot.png'),
  route_marker: require('@/assets/opencore/3d/route_marker.png'),
  salary: require('@/assets/opencore/3d/salary.png'),
  time: require('@/assets/opencore/3d/time.png'),
  visit: require('@/assets/opencore/3d/visit.png'),

  // Feature & Utility Visual Icons
  calendar: require('@/assets/opencore/icons/calendar.png'),
  camera: require('@/assets/opencore/icons/camera.png'),
  clients: require('@/assets/opencore/icons/clients.png'),
  clipboard: require('@/assets/opencore/icons/clipboard.png'),
  distance_travelled: require('@/assets/opencore/icons/distance_travelled.png'),
  expense: require('@/assets/opencore/icons/expense.png'),
  history: require('@/assets/opencore/icons/history.png'),
  info: require('@/assets/opencore/icons/info.png'),
  location_routes: require('@/assets/opencore/icons/location_routes.png'),
  map: require('@/assets/opencore/icons/map.png'),
  mobile_security_lock: require('@/assets/opencore/icons/mobile_security_lock.png'),
  moon: require('@/assets/opencore/icons/moon.png'),
  notification: require('@/assets/opencore/icons/notification.png'),
  pedestrian: require('@/assets/opencore/icons/pedestrian.png'),
  profile: require('@/assets/opencore/icons/profile.png'),
  rate: require('@/assets/opencore/icons/rate.png'),
  share: require('@/assets/opencore/icons/share.png'),
  shield: require('@/assets/opencore/icons/shield.png'),
  signboard: require('@/assets/opencore/icons/signboard.png'),
  sun: require('@/assets/opencore/icons/sun.png'),
  team: require('@/assets/opencore/icons/team.png'),
  terms: require('@/assets/opencore/icons/terms.png'),
  theme: require('@/assets/opencore/icons/theme.png'),
  translate: require('@/assets/opencore/icons/translate.png'),

  // File-Type Document Icons
  file_pdf: require('@/assets/opencore/files/pdf.png'),
  file_doc: require('@/assets/opencore/files/doc.png'),
  file_excel: require('@/assets/opencore/files/excel.png'),
  file_jpg: require('@/assets/opencore/files/jpg.png'),
  file_mp3: require('@/assets/opencore/files/mp3.png'),
  file_mp4: require('@/assets/opencore/files/mp4.png'),
  file_ppt: require('@/assets/opencore/files/ppt.png'),
  file_txt: require('@/assets/opencore/files/txt.png'),
  file_zip: require('@/assets/opencore/files/zip.png'),
} as const satisfies Record<string, ImageSource>;

export type OpenCoreAssetKey = keyof typeof OPENCORE_ASSETS;

/**
 * Resolves the closest matching Open Core file-type icon from a filename, URL, or MIME string.
 */
export function resolveFileTypeAsset(nameOrUrl?: string | null): OpenCoreAssetKey {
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
