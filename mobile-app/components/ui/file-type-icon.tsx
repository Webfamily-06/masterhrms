import React from 'react';
import { Image, type ImageStyle } from 'expo-image';
import { StyleProp, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export type CanonicalFileIconKind = 'excel' | 'pdf' | 'folder' | 'doc';

const EXCEL_ICON_ASSET = require('@/assets/file-icons/excel.png');
const PDF_ICON_ASSET = require('@/assets/file-icons/pdf.png');
const FOLDER_OPEN_ICON_ASSET = require('@/assets/file-icons/folder-open.png');

export interface CanonicalFileIconProps {
  kind: CanonicalFileIconKind;
  size?: number;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

export interface FileKindIconProps {
  size?: number;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

/**
 * Pixel-exact vector rendition of `public/FILE-MANAGER/docx_icon.svg` (96x96 viewBox).
 */
export function DocFileIcon({ size = 20, style, accessibilityLabel = 'Document' }: {
  size?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      accessibilityLabel={accessibilityLabel}
      style={style as ViewStyle}
    >
      <Path
        fill="#FFFFFF"
        stroke="#979593"
        strokeWidth={2}
        strokeMiterlimit={10}
        d="M67.1716 7H27c-1.1046 0-2 .8954-2 2v78c0 1.1046.8954 2 2 2h58c1.1046 0 2-.8954 2-2V26.8284c0-.5304-.2107-1.0391-.5858-1.4142L68.5858 7.5858C68.2107 7.2107 67.702 7 67.1716 7z"
      />
      <Path
        fill="none"
        stroke="#979593"
        strokeWidth={2}
        strokeMiterlimit={10}
        d="M67 7v18c0 1.1046.8954 2 2 2h18"
      />
      <Path
        fill="#C8C6C4"
        d="M79 61H48v-2h31c.5523 0 1 .4477 1 1s-.4477 1-1 1zm0-6H48v-2h31c.5523 0 1 .4477 1 1s-.4477 1-1 1zm0-6H48v-2h31c.5523 0 1 .4477 1 1s-.4477 1-1 1zm0-6H48v-2h31c.5523 0 1 .4477 1 1s-.4477 1-1 1zm0 24H48v-2h31c.5523 0 1 .4477 1 1s-.4477 1-1 1z"
      />
      <Path
        fill="#185ABD"
        d="M12 74h32c2.2091 0 4-1.7909 4-4V38c0-2.2091-1.7909-4-4-4H12c-2.2091 0-4 1.7909-4 4v32c0 2.2091 1.7909 4 4 4z"
      />
      <Path
        fill="#FFFFFF"
        d="M21.6245 60.6455c.0661.522.109.9769.1296 1.3657h.0762c.0306-.3685.0889-.8129.1751-1.3349.0862-.5211.1703-.961.2517-1.319L25.7911 44h4.5702l3.6562 15.1272c.183.7468.3353 1.6973.457 2.8532h.0608c.0508-.7979.1777-1.7184.3809-2.7615L37.8413 44H42l-5.1183 22h-4.86l-3.4885-14.5744c-.1016-.4197-.2158-.9663-.3428-1.6417-.127-.6745-.2057-1.1656-.236-1.4724h-.0608c-.0407.358-.1195.8896-.2364 1.595-.1169.7062-.211 1.2273-.2819 1.565L24.1 66h-4.9357L14 44h4.2349l3.1843 15.3882c.0709.3165.1392.7362.2053 1.2573z"
      />
    </Svg>
  );
}

/**
 * Canonical Excel / CSV / Spreadsheet icon (extracted directly from `public/excel.svg`).
 */
export function ExcelFileIcon({ size = 20, style, accessibilityLabel = 'Excel' }: FileKindIconProps) {
  return (
    <Image
      source={EXCEL_ICON_ASSET}
      style={[{ width: size, height: size }, style]}
      contentFit="contain"
      accessibilityLabel={accessibilityLabel}
    />
  );
}

/**
 * Canonical PDF icon (extracted directly from `public/pdf.svg`).
 */
export function PdfFileIcon({ size = 20, style, accessibilityLabel = 'PDF' }: FileKindIconProps) {
  return (
    <Image
      source={PDF_ICON_ASSET}
      style={[{ width: size, height: size }, style]}
      contentFit="contain"
      accessibilityLabel={accessibilityLabel}
    />
  );
}

/**
 * Canonical Folder icon (extracted directly from `public/FILE-MANAGER/Folder Open.ico`).
 */
export function FolderFileIcon({ size = 20, style, accessibilityLabel = 'Folder' }: FileKindIconProps) {
  return (
    <Image
      source={FOLDER_OPEN_ICON_ASSET}
      style={[{ width: size, height: size }, style]}
      contentFit="contain"
      accessibilityLabel={accessibilityLabel}
    />
  );
}

export function CanonicalFileIcon({ kind, size = 20, style, accessibilityLabel }: CanonicalFileIconProps) {
  switch (kind) {
    case 'excel':
      return <ExcelFileIcon size={size} style={style} accessibilityLabel={accessibilityLabel ?? 'Excel'} />;
    case 'pdf':
      return <PdfFileIcon size={size} style={style} accessibilityLabel={accessibilityLabel ?? 'PDF'} />;
    case 'folder':
      return <FolderFileIcon size={size} style={style} accessibilityLabel={accessibilityLabel ?? 'Folder'} />;
    case 'doc':
      return <DocFileIcon size={size} style={style as StyleProp<ViewStyle>} accessibilityLabel={accessibilityLabel ?? 'Document'} />;
  }
}

export function resolveCanonicalFileKind(
  nameOrMime?: string | null,
  isFolder?: boolean,
): CanonicalFileIconKind | null {
  if (isFolder) return 'folder';
  const raw = String(nameOrMime || '').trim().toLowerCase();
  if (!raw) return null;
  if (raw.includes('folder') || raw.includes('directory')) return 'folder';
  if (raw.endsWith('.pdf') || raw.includes('application/pdf') || raw === 'pdf') return 'pdf';
  if (
    raw.endsWith('.xlsx') ||
    raw.endsWith('.xls') ||
    raw.endsWith('.xlsm') ||
    raw.endsWith('.csv') ||
    raw.endsWith('.ods') ||
    raw.includes('spreadsheet') ||
    raw.includes('excel') ||
    raw.includes('text/csv') ||
    raw === 'xlsx' ||
    raw === 'xls' ||
    raw === 'csv'
  ) {
    return 'excel';
  }
  if (
    raw.endsWith('.docx') ||
    raw.endsWith('.doc') ||
    raw.endsWith('.rtf') ||
    raw.endsWith('.odt') ||
    raw.includes('wordprocessingml') ||
    raw.includes('msword') ||
    raw === 'doc' ||
    raw === 'docx' ||
    raw === 'word'
  ) {
    return 'doc';
  }
  return null;
}
