import React from 'react';
import { ColorValue, StyleProp, ViewStyle } from 'react-native';
import {
  SymbolView,
  type AndroidSymbol,
  type SFSymbol,
  type SymbolType,
  type SymbolWeight,
} from 'expo-symbols';

export interface AppSymbolSpec {
  sf: SFSymbol;
  sfFilled?: SFSymbol;
  md: AndroidSymbol;
}

export const APP_SYMBOLS = {
  // Navigation & Actions
  'arrow.left': { sf: 'chevron.left', md: 'arrow_back' },
  'chevron.left': { sf: 'chevron.left', md: 'chevron_left' },
  'arrow.backward': { sf: 'arrow.left', md: 'arrow_back' },
  'arrow.right': { sf: 'arrow.right', md: 'arrow_forward' },
  'arrow.up.right': { sf: 'arrow.up.right', md: 'open_in_new' },
  'delete.left': { sf: 'delete.left', md: 'backspace' },
  'chevron.right': { sf: 'chevron.right', md: 'chevron_right' },
  plus: { sf: 'plus', md: 'add' },
  xmark: { sf: 'xmark', md: 'close' },
  checkmark: { sf: 'checkmark', md: 'check' },
  'checkmark.circle': {
    sf: 'checkmark.circle',
    sfFilled: 'checkmark.circle.fill',
    md: 'check_circle',
  },
  circle: { sf: 'circle', sfFilled: 'checkmark.circle.fill', md: 'radio_button_unchecked' },
  'checkmark.square': {
    sf: 'checkmark.square',
    sfFilled: 'checkmark.square.fill',
    md: 'check_box',
  },
  magnifyingglass: { sf: 'magnifyingglass', md: 'search' },
  paperplane: { sf: 'paperplane', sfFilled: 'paperplane.fill', md: 'send' },
  'arrow.clockwise': { sf: 'arrow.clockwise', md: 'refresh' },
  trash: { sf: 'trash', sfFilled: 'trash.fill', md: 'delete' },
  logout: {
    sf: 'rectangle.portrait.and.arrow.right',
    md: 'logout',
  },
  gear: { sf: 'gearshape', sfFilled: 'gearshape.fill', md: 'settings' },
  eye: { sf: 'eye', sfFilled: 'eye.fill', md: 'visibility' },
  'eye.slash': { sf: 'eye.slash', sfFilled: 'eye.slash.fill', md: 'visibility_off' },

  // Status & Alerts
  'exclamationmark.circle': {
    sf: 'exclamationmark.circle',
    sfFilled: 'exclamationmark.circle.fill',
    md: 'error',
  },
  'exclamationmark.triangle': {
    sf: 'exclamationmark.triangle',
    sfFilled: 'exclamationmark.triangle.fill',
    md: 'warning',
  },
  'info.circle': { sf: 'info.circle', sfFilled: 'info.circle.fill', md: 'info' },
  'icloud.slash': { sf: 'icloud.slash', sfFilled: 'icloud.slash.fill', md: 'cloud_off' },
  shield: { sf: 'shield', sfFilled: 'shield.fill', md: 'shield' },
  'shield.checkmark': {
    sf: 'checkmark.shield',
    sfFilled: 'checkmark.shield.fill',
    md: 'verified_user',
  },
  'shield.alert': {
    sf: 'exclamationmark.shield',
    sfFilled: 'exclamationmark.shield.fill',
    md: 'gpp_maybe',
  },
  'questionmark.shield': {
    sf: 'questionmark.circle',
    sfFilled: 'questionmark.circle.fill',
    md: 'help',
  },
  lock: { sf: 'lock', sfFilled: 'lock.fill', md: 'lock' },
  key: { sf: 'key', sfFilled: 'key.fill', md: 'key' },
  faceid: { sf: 'faceid', md: 'face' },
  touchid: { sf: 'touchid', md: 'fingerprint' },

  // HRMS, Productivity & Workspace
  house: { sf: 'house', sfFilled: 'house.fill', md: 'home' },
  clock: { sf: 'clock', sfFilled: 'clock.fill', md: 'schedule' },
  calendar: { sf: 'calendar', md: 'calendar_today' },
  bell: { sf: 'bell', sfFilled: 'bell.fill', md: 'notifications' },
  'bell.badge': {
    sf: 'bell.badge',
    sfFilled: 'bell.badge.fill',
    md: 'notifications_active',
  },
  'mappin.and.ellipse': { sf: 'mappin.and.ellipse', md: 'location_on' },
  'map.fill': { sf: 'map.fill', md: 'map' },
  safari: { sf: 'safari', sfFilled: 'safari.fill', md: 'explore' },
  camera: { sf: 'camera', sfFilled: 'camera.fill', md: 'photo_camera' },
  photo: { sf: 'photo', sfFilled: 'photo.fill', md: 'image' },
  qrcode: { sf: 'qrcode', md: 'qr_code' },
  sun: { sf: 'sun.max', sfFilled: 'sun.max.fill', md: 'light_mode' },
  moon: { sf: 'moon', sfFilled: 'moon.fill', md: 'dark_mode' },
  tray: { sf: 'tray', sfFilled: 'tray.fill', md: 'inbox' },
  doc: { sf: 'doc.text', sfFilled: 'doc.text.fill', md: 'description' },
  tablecells: { sf: 'tablecells', sfFilled: 'tablecells.fill', md: 'table_chart' },
  folder: { sf: 'folder', sfFilled: 'folder.fill', md: 'folder' },
  'folder.lock': { sf: 'lock.doc', sfFilled: 'lock.doc.fill', md: 'folder_special' },
  kanban: {
    sf: 'rectangle.3.group',
    sfFilled: 'rectangle.3.group.fill',
    md: 'view_kanban',
  },
  checklist: { sf: 'checklist', md: 'checklist' },
  flag: { sf: 'flag', sfFilled: 'flag.fill', md: 'flag' },
  briefcase: { sf: 'briefcase', sfFilled: 'briefcase.fill', md: 'work' },
  building: { sf: 'building.2', sfFilled: 'building.2.fill', md: 'apartment' },
  server: { sf: 'server.rack', md: 'dns' },
  laptop: { sf: 'laptopcomputer', md: 'laptop' },
  book: { sf: 'book', sfFilled: 'book.fill', md: 'menu_book' },
  award: { sf: 'rosette', md: 'workspace_premium' },
  trophy: { sf: 'trophy', sfFilled: 'trophy.fill', md: 'emoji_events' },
  star: { sf: 'star', sfFilled: 'star.fill', md: 'star' },
  target: { sf: 'target', md: 'track_changes' },
  'chart.line.uptrend': { sf: 'chart.line.uptrend.xyaxis', md: 'trending_up' },
  megaphone: { sf: 'megaphone', sfFilled: 'megaphone.fill', md: 'campaign' },
  gift: { sf: 'gift', sfFilled: 'gift.fill', md: 'cake' },
  'gift.fill': { sf: 'gift.fill', md: 'cake' },
  wrench: { sf: 'wrench.and.screwdriver', sfFilled: 'wrench.and.screwdriver.fill', md: 'build' },
  beach: { sf: 'beach.umbrella', sfFilled: 'beach.umbrella.fill', md: 'beach_access' },
  lifepreserver: { sf: 'lifepreserver', sfFilled: 'lifepreserver.fill', md: 'support' },

  // People & Communication
  person: { sf: 'person', sfFilled: 'person.fill', md: 'person' },
  'person.check': {
    sf: 'person.badge.shield.checkmark',
    sfFilled: 'person.badge.shield.checkmark.fill',
    md: 'how_to_reg',
  },
  'person.2': { sf: 'person.2', sfFilled: 'person.2.fill', md: 'group' },
  envelope: { sf: 'envelope', sfFilled: 'envelope.fill', md: 'mail' },
  phone: { sf: 'phone', sfFilled: 'phone.fill', md: 'phone' },
  bubble: { sf: 'bubble.left', sfFilled: 'bubble.left.fill', md: 'chat_bubble' },
  'bubble.and.bubble': {
    sf: 'bubble.left.and.bubble.right',
    sfFilled: 'bubble.left.and.bubble.right.fill',
    md: 'forum',
  },

  // Finance & Sales
  creditcard: { sf: 'creditcard', sfFilled: 'creditcard.fill', md: 'credit_card' },
  wallet: { sf: 'wallet.bifold', sfFilled: 'wallet.bifold.fill', md: 'account_balance_wallet' },
  banknote: { sf: 'banknote', sfFilled: 'banknote.fill', md: 'payments' },
  receipt: { sf: 'receipt', sfFilled: 'receipt.fill', md: 'receipt' },
  bag: { sf: 'bag', sfFilled: 'bag.fill', md: 'shopping_bag' },
  shippingbox: { sf: 'shippingbox', sfFilled: 'shippingbox.fill', md: 'inventory_2' },

  // Chat, Media, Voice & Calling
  'chevron.up': { sf: 'chevron.up', md: 'expand_less' },
  'chevron.down': { sf: 'chevron.down', md: 'expand_more' },
  'xmark.circle': { sf: 'xmark.circle', sfFilled: 'xmark.circle.fill', md: 'cancel' },
  'xmark.circle.fill': { sf: 'xmark.circle.fill', md: 'cancel' },
  'plus.circle': { sf: 'plus.circle', sfFilled: 'plus.circle.fill', md: 'add_circle' },
  'plus.circle.fill': { sf: 'plus.circle.fill', md: 'add_circle' },
  'paperplane.fill': { sf: 'paperplane.fill', md: 'send' },
  'trash.fill': { sf: 'trash.fill', md: 'delete' },
  'camera.fill': { sf: 'camera.fill', md: 'photo_camera' },
  'camera.rotate': { sf: 'arrow.triangle.2.circlepath.camera', md: 'flip_camera_ios' },
  'phone.fill': { sf: 'phone.fill', md: 'call' },
  'phone.down.fill': { sf: 'phone.down.fill', md: 'call_end' },
  'phone.arrow.down.left': { sf: 'phone.arrow.down.left', md: 'call_received' },
  'phone.arrow.up.right': { sf: 'phone.arrow.up.right', md: 'call_made' },
  video: { sf: 'video', sfFilled: 'video.fill', md: 'videocam' },
  'video.fill': { sf: 'video.fill', md: 'videocam' },
  'video.slash': { sf: 'video.slash', sfFilled: 'video.slash.fill', md: 'videocam_off' },
  mic: { sf: 'mic', sfFilled: 'mic.fill', md: 'mic' },
  'mic.fill': { sf: 'mic.fill', md: 'mic' },
  'mic.slash': { sf: 'mic.slash', sfFilled: 'mic.slash.fill', md: 'mic_off' },
  'speaker.wave.2': { sf: 'speaker.wave.2', sfFilled: 'speaker.wave.2.fill', md: 'volume_up' },
  'speaker.slash': { sf: 'speaker.slash', sfFilled: 'speaker.slash.fill', md: 'volume_off' },
  waveform: { sf: 'waveform', md: 'graphic_eq' },
  'play.fill': { sf: 'play.fill', md: 'play_arrow' },
  'pause.fill': { sf: 'pause.fill', md: 'pause' },
  'stop.fill': { sf: 'stop.fill', md: 'stop' },
  pin: { sf: 'pin', sfFilled: 'pin.fill', md: 'push_pin' },
  'pin.fill': { sf: 'pin.fill', md: 'push_pin' },
  bookmark: { sf: 'bookmark', sfFilled: 'bookmark.fill', md: 'bookmark' },
  'arrow.up.arrow.down': { sf: 'arrow.up.arrow.down', md: 'swap_vert' },
  'rectangle.split.1x2': { sf: 'rectangle.split.1x2', md: 'splitscreen' },
  'star.fill': { sf: 'star.fill', md: 'star' },
  'star.slash': { sf: 'star.slash', md: 'star_border' },
  'bell.slash': { sf: 'bell.slash', sfFilled: 'bell.slash.fill', md: 'notifications_off' },
  'megaphone.fill': { sf: 'megaphone.fill', md: 'campaign' },
  'person.3.fill': { sf: 'person.3.fill', md: 'groups' },
  'person.badge.plus': { sf: 'person.badge.plus', md: 'person_add' },
  'bubble.left.and.bubble.right': {
    sf: 'bubble.left.and.bubble.right',
    sfFilled: 'bubble.left.and.bubble.right.fill',
    md: 'forum',
  },
  'square.and.pencil': { sf: 'square.and.pencil', md: 'edit_square' },
  'arrowshape.turn.up.left': { sf: 'arrowshape.turn.up.left', md: 'reply' },
  'arrowshape.turn.up.right': { sf: 'arrowshape.turn.up.right', md: 'forward' },
  'doc.on.doc': { sf: 'doc.on.doc', md: 'content_copy' },
  paperclip: { sf: 'paperclip', md: 'attach_file' },
  face: { sf: 'face.smiling', md: 'mood' },
  pencil: { sf: 'pencil', md: 'edit' },
  link: { sf: 'link', md: 'link' },
  archivebox: { sf: 'archivebox', sfFilled: 'archivebox.fill', md: 'archive' },
  'slider.horizontal.3': { sf: 'slider.horizontal.3', md: 'tune' },
  'arrow.triangle.2.circlepath': { sf: 'arrow.triangle.2.circlepath', md: 'swap_horiz' },
  'rectangle.portrait.and.arrow.right': { sf: 'rectangle.portrait.and.arrow.right', md: 'logout' },
  'wifi.exclamationmark': { sf: 'wifi.exclamationmark', md: 'wifi_off' },
  'calendar.badge.clock': { sf: 'calendar.badge.clock', md: 'event' },
  'chart.bar': { sf: 'chart.bar', sfFilled: 'chart.bar.fill', md: 'bar_chart' },
  'chart.bar.fill': { sf: 'chart.bar.fill', md: 'poll' },
  'square.grid.2x2': { sf: 'square.grid.2x2', sfFilled: 'square.grid.2x2.fill', md: 'grid_view' },
  'list.bullet': { sf: 'list.bullet', md: 'format_list_bulleted' },
  nosign: { sf: 'nosign', md: 'block' },
  'checkmark.circle.fill': { sf: 'checkmark.circle.fill', md: 'done_all' },
  'exclamationmark.circle.fill': { sf: 'exclamationmark.circle.fill', md: 'error' },
  'square.and.arrow.up': { sf: 'square.and.arrow.up', md: 'ios_share' },
  'arrow.down.circle': { sf: 'arrow.down.circle', md: 'download' },
  'pip.enter': { sf: 'pip.enter', md: 'picture_in_picture_alt' },
  'pip.exit': { sf: 'pip.exit', md: 'open_in_full' },
  'rectangle.on.rectangle': { sf: 'rectangle.on.rectangle', md: 'screen_share' },
  'hand.raised': { sf: 'hand.raised', md: 'front_hand' },
  timer: { sf: 'timer', md: 'timer' },
  'ellipsis.circle': { sf: 'ellipsis.circle', md: 'more_horiz' },
  heart: { sf: 'heart', sfFilled: 'heart.fill', md: 'favorite' },
  flame: { sf: 'flame', sfFilled: 'flame.fill', md: 'local_fire_department' },
  bolt: { sf: 'bolt', sfFilled: 'bolt.fill', md: 'bolt' },
  'chart.line.downtrend': { sf: 'chart.line.downtrend.xyaxis', md: 'trending_down' },
  'arrow.uturn.backward': { sf: 'arrow.uturn.backward', md: 'undo' },
  // MasterHRMS HR -> Native SF / Material Symbol Additions
  'calendar.badge.minus': { sf: 'calendar.badge.minus', md: 'event_busy' },
  'arrow.up.doc': { sf: 'arrow.up.doc', sfFilled: 'arrow.up.doc.fill', md: 'upload_file' },
  'cup.and.saucer': { sf: 'cup.and.saucer', sfFilled: 'cup.and.saucer.fill', md: 'free_breakfast' },
  airplane: { sf: 'airplane', md: 'flight' },
  globe: { sf: 'globe', md: 'language' },
  percent: { sf: 'percent', md: 'percent' },
  'person.text.rectangle': {
    sf: 'person.text.rectangle',
    sfFilled: 'person.text.rectangle.fill',
    md: 'badge',
  },
  'doc.badge.ellipsis': { sf: 'doc.badge.ellipsis', md: 'assignment' },
  sparkles: { sf: 'sparkles', md: 'auto_awesome' },
  graduationcap: { sf: 'graduationcap', sfFilled: 'graduationcap.fill', md: 'school' },
  'building.columns': {
    sf: 'building.columns',
    sfFilled: 'building.columns.fill',
    md: 'account_balance',
  },
} as const satisfies Record<string, AppSymbolSpec>;

export type AppSymbolName = keyof typeof APP_SYMBOLS;

export interface AppSymbolProps {
  name: AppSymbolName;
  size?: number;
  color?: ColorValue;
  weight?: SymbolWeight;
  filled?: boolean;
  type?: SymbolType;
  style?: StyleProp<ViewStyle>;
}

export function AppSymbol({
  name,
  size = 20,
  color,
  weight = 'medium',
  filled = false,
  type = 'monochrome',
  style,
}: AppSymbolProps) {
  const spec = APP_SYMBOLS[name] ?? APP_SYMBOLS.circle;
  const iosName: SFSymbol = filled && 'sfFilled' in spec && spec.sfFilled ? spec.sfFilled : spec.sf;

  return (
    <SymbolView
      name={{ ios: iosName, android: spec.md, web: spec.md }}
      size={size}
      tintColor={color}
      weight={weight}
      type={type}
      resizeMode="scaleAspectFit"
      style={style}
    />
  );
}
