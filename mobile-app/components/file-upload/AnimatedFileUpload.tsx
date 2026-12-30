import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';
import { AppSymbol } from '@/components/ui/app-symbol';
import {
  CanonicalFileIcon,
  FolderFileIcon,
  resolveCanonicalFileKind,
} from '@/components/ui/file-type-icon';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, FontFamily, LightTheme, Radius, Spacing } from '@/theme/tokens';
import {
  completeIslandTask,
  failIslandTask,
  startIslandTask,
  updateIslandTask,
} from '@/store/dynamic-island-store';
import { pickProofAttachment, type PickedProofAttachment } from '@/utils/attachment-picker';
import { alphaHex, normalizeHex } from '../starloom/color';
import { CloudSvg } from './CloudSvg';

export interface AnimatedMobileFileUploadProps {
  title?: string;
  subtitle?: string;
  badgeLabel?: string;
  /** Currently selected attachment (controlled). */
  attachment?: PickedProofAttachment | null;
  /** Called immediately when user picks a photo or document. */
  onAttach?: (file: PickedProofAttachment) => void | Promise<void>;
  /** Called when user removes the attached file. */
  onRemove?: () => void;
  /** Which picker sources to show. Default: library + camera + document. */
  sources?: ('library' | 'camera' | 'document')[];
  compact?: boolean;
  disabled?: boolean;
  testID?: string;
}

function extLabel(name: string): string {
  const parts = name.split('.');
  if (parts.length < 2) return 'FILE';
  return (parts.pop() || 'FILE').toUpperCase().slice(0, 4);
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'Attached';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function AnimatedMobileFileUpload({
  title = 'Upload files',
  subtitle = 'Photos, PDFs or documents',
  badgeLabel = 'Encrypted',
  attachment = null,
  onAttach,
  onRemove,
  sources = ['library', 'camera', 'document'],
  compact = false,
  disabled = false,
  testID,
}: AnimatedMobileFileUploadProps) {
  const theme = useAppTheme();
  const reduced = useReducedMotion();
  const isDark = theme.mode === 'dark';
  const hexPalette = isDark ? DarkTheme : LightTheme;
  const accentHex = normalizeHex(hexPalette.accentInfo || '#246BFD', '#246BFD');

  const [phase, setPhase] = useState<'idle' | 'uploading' | 'processing' | 'done' | 'error'>(
    attachment ? 'done' : 'idle',
  );
  const [progress, setProgress] = useState(attachment ? 1 : 0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [wellWidth, setWellWidth] = useState(300);

  const pillFill = useSharedValue(attachment ? 1 : 0);

  useEffect(() => {
    if (attachment) {
      setPhase('done');
      setProgress(1);
      pillFill.value = reduced ? 1 : withTiming(1, { duration: 400 });
    } else if (phase === 'done') {
      setPhase('idle');
      setProgress(0);
      pillFill.value = reduced ? 0 : withTiming(0, { duration: 240 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attachment?.name, attachment?.dataUrl]);

  const handlePick = async (source: 'library' | 'camera' | 'document') => {
    if (disabled || phase === 'uploading' || phase === 'processing') return;
    setErrorMsg(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    try {
      const picked = await pickProofAttachment(source);
      if (!picked) return;

      const islandTaskId = `upload-${Date.now()}`;
      const ext = extLabel(picked.name || '');
      const fileType =
        ext === 'PDF'
          ? 'pdf'
          : ext === 'XLS' || ext === 'XLSX' || ext === 'CSV'
            ? 'xls'
            : ext === 'DOC' || ext === 'DOCX'
              ? 'doc'
              : ext === 'PNG' || ext === 'JPG' || ext === 'JPEG' || ext === 'WEBP'
                ? 'img'
                : ext === 'ZIP'
                  ? 'zip'
                  : 'file';
      startIslandTask({
        id: islandTaskId,
        kind: 'upload',
        title: picked.name || 'Uploading file',
        subtitle: formatBytes(picked.size),
        fileType,
        progress: 0.25,
      });

      setPhase('uploading');
      setProgress(0.25);
      pillFill.value = reduced ? 0.35 : withTiming(0.35, { duration: 220 });

      // Smooth cloud liquid feed animation
      const t1 = setTimeout(() => {
        setProgress(0.72);
        updateIslandTask(islandTaskId, { progress: 0.72, subtitle: 'Securing attachment...' });
        pillFill.value = reduced ? 0.75 : withTiming(0.75, { duration: 280 });
      }, 180);

      try {
        await Promise.resolve(onAttach?.(picked));
      } catch (uploadErr) {
        clearTimeout(t1);
        failIslandTask(
          islandTaskId,
          uploadErr instanceof Error ? uploadErr.message : 'Upload failed'
        );
        throw uploadErr;
      }
      clearTimeout(t1);

      setProgress(1);
      setPhase('processing');
      updateIslandTask(islandTaskId, { progress: 0.96, status: 'processing', subtitle: 'Finalizing...' });
      pillFill.value = reduced ? 1 : withTiming(1, { duration: 240 });

      setTimeout(() => {
        setPhase('done');
        completeIslandTask(islandTaskId, 'File attached');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }, reduced ? 40 : 320);
    } catch (err: any) {
      setPhase('error');
      setProgress(0);
      pillFill.value = withTiming(0, { duration: 200 });
      setErrorMsg(err?.message || 'Unable to attach file. Please try again.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
  };

  const handleRemove = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setPhase('idle');
    setProgress(0);
    setErrorMsg(null);
    pillFill.value = withTiming(0, { duration: 240 });
    onRemove?.();
  };

  const pillFillStyle = useAnimatedStyle(() => ({
    width: `${Math.round(pillFill.value * 100)}%`,
  }));

  const wellHeight = compact ? 148 : 186;
  const wellBg = isDark ? '#1A1A22' : '#F2F5FC';
  const cardBg = theme.bgSurface;
  const ringColor = phase === 'done' ? '#22C55E' : phase === 'error' ? '#EF4444' : phase === 'uploading' ? accentHex : alphaHex(accentHex, 0.38);

  const statusTitle =
    phase === 'done'
      ? 'File attached'
      : phase === 'processing'
        ? 'Finalizing…'
        : phase === 'uploading'
          ? 'Uploading file…'
          : phase === 'error'
            ? 'Upload failed'
            : title;

  const isImg = Boolean(
    attachment?.mimeType?.startsWith('image/') ||
      attachment?.dataUrl?.startsWith('data:image/') ||
      /\.(png|jpe?g|webp|gif)(\?|$)/i.test(attachment?.name || ''),
  );

  return (
    <Animated.View
      testID={testID}
      layout={LinearTransition.springify().damping(22).stiffness(260)}
      style={[
        styles.card,
        {
          backgroundColor: cardBg,
          borderColor: theme.border,
          padding: compact ? Spacing.md : Spacing.lg,
        },
      ]}
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={1}>
            {statusTitle}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
            {errorMsg || subtitle}
          </Text>
        </View>
        {badgeLabel ? (
          <View style={[styles.badge, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle }]}>
            <AppSymbol name="shield.checkmark" size={13} color={accentHex} weight="semibold" />
            <Text style={[styles.badgeText, { color: theme.textPrimary }]}>{badgeLabel}</Text>
          </View>
        ) : null}
      </View>

      {/* Glossy Cloud Drop Well */}
      <Pressable
        onPress={() => handlePick(sources[0] || 'library')}
        disabled={disabled}
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          if (w > 40) setWellWidth(w);
        }}
        style={({ pressed }) => [
          styles.well,
          {
            height: wellHeight,
            backgroundColor: wellBg,
            opacity: pressed ? 0.94 : 1,
          },
        ]}
      >
        <Svg
          width={wellWidth}
          height={wellHeight}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Rect
            x={1.5}
            y={1.5}
            width={Math.max(0, wellWidth - 3)}
            height={Math.max(0, wellHeight - 3)}
            rx={18}
            fill="none"
            stroke={ringColor}
            strokeWidth={phase === 'uploading' || phase === 'done' ? 2 : 1.5}
            strokeDasharray={phase === 'idle' ? '7 6' : undefined}
          />
        </Svg>

        <CloudSvg accent={accentHex} progress={progress} phase={phase} width={compact ? 104 : 124} />

        <Text style={[styles.wellHint, { color: phase === 'done' ? '#16A34A' : theme.textPrimary }]}>
          {phase === 'done'
            ? 'Ready — tap to replace'
            : phase === 'uploading'
              ? `Feeding file (${Math.round(progress * 100)}%)`
              : 'Tap to browse photos or documents'}
        </Text>
      </Pressable>

      {/* Attached File Tile Row */}
      {attachment ? (
        <Animated.View
          entering={reduced ? undefined : FadeInDown.duration(300)}
          style={[styles.fileRow, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle }]}
        >
          {isImg && (attachment.uri || attachment.dataUrl) ? (
            <Image
              source={{ uri: attachment.uri || attachment.dataUrl }}
              style={styles.thumbImg}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={150}
            />
          ) : (() => {
            const canonicalKind = resolveCanonicalFileKind(attachment.name || attachment.mimeType);
            if (canonicalKind) {
              return (
                <View style={[styles.docTile, { backgroundColor: theme.bgSurface }]}>
                  <CanonicalFileIcon kind={canonicalKind} size={26} />
                </View>
              );
            }
            return (
              <View style={[styles.docTile, { backgroundColor: alphaHex(accentHex, 0.14) }]}>
                <Text style={[styles.docExt, { color: accentHex }]}>{extLabel(attachment.name)}</Text>
              </View>
            );
          })()}
          <View style={styles.fileMeta}>
            <Text style={[styles.fileName, { color: theme.textPrimary }]} numberOfLines={1}>
              {attachment.name}
            </Text>
            <Text style={[styles.fileSub, { color: theme.textSecondary }]} numberOfLines={1}>
              {formatBytes(attachment.size)} · Ready
            </Text>
          </View>
          <View style={styles.rowActions}>
            <View style={styles.doneCircle}>
              <AppSymbol name="checkmark" size={12} color="#FFFFFF" weight="bold" />
            </View>
            {onRemove ? (
              <Pressable
                onPress={handleRemove}
                hitSlop={8}
                accessibilityLabel={`Remove ${attachment.name}`}
                style={({ pressed }) => [styles.removeBtn, pressed && { opacity: 0.6 }]}
              >
                <AppSymbol name="xmark" size={14} color={theme.textMuted} weight="semibold" />
              </Pressable>
            ) : null}
          </View>
        </Animated.View>
      ) : null}

      {/* Quick Source Action Pills */}
      <View style={styles.actionsRow}>
        {sources.includes('library') && (
          <Pressable
            onPress={() => handlePick('library')}
            disabled={disabled}
            style={({ pressed }) => [
              styles.sourcePill,
              { backgroundColor: pressed ? theme.bgBrandSoft : theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
            ]}
          >
            <AppSymbol name="photo" size={15} color={accentHex} weight="semibold" />
            <Text style={[styles.sourceText, { color: theme.textPrimary }]}>Photos</Text>
          </Pressable>
        )}
        {sources.includes('camera') && (
          <Pressable
            onPress={() => handlePick('camera')}
            disabled={disabled}
            style={({ pressed }) => [
              styles.sourcePill,
              { backgroundColor: pressed ? theme.bgBrandSoft : theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
            ]}
          >
            <AppSymbol name="camera" size={15} color={accentHex} weight="semibold" />
            <Text style={[styles.sourceText, { color: theme.textPrimary }]}>Camera</Text>
          </Pressable>
        )}
        {sources.includes('document') && (
          <Pressable
            onPress={() => handlePick('document')}
            disabled={disabled}
            style={({ pressed }) => [
              styles.sourcePill,
              { backgroundColor: pressed ? theme.bgBrandSoft : theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
            ]}
          >
            <FolderFileIcon size={16} />
            <Text style={[styles.sourceText, { color: theme.textPrimary }]}>Files</Text>
          </Pressable>
        )}
      </View>

      {/* Starloom Status Pill Progress Footer */}
      {!compact && (
        <Pressable
          onPress={() => handlePick(sources[0] || 'library')}
          disabled={disabled || phase === 'uploading'}
          style={({ pressed }) => [
            styles.statusPill,
            {
              backgroundColor: phase === 'idle' ? theme.brandPrimary : theme.bgSurfaceAlt,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            },
          ]}
        >
          {phase !== 'idle' && (
            <Animated.View
              style={[
                styles.statusPillFill,
                { backgroundColor: phase === 'done' ? '#22C55E' : phase === 'error' ? '#EF4444' : accentHex },
                pillFillStyle,
              ]}
            />
          )}
          <View style={styles.statusPillContent}>
            <AppSymbol
              name={phase === 'done' ? 'checkmark.circle.fill' : 'arrow.up.doc'}
              size={16}
              color={phase === 'idle' ? theme.textOnBrand : '#FFFFFF'}
              weight="semibold"
            />
            <Text
              style={[
                styles.statusPillText,
                { color: phase === 'idle' ? theme.textOnBrand : '#FFFFFF' },
              ]}
            >
              {phase === 'done'
                ? 'Done · Replace file'
                : phase === 'uploading'
                  ? `Uploading ${Math.round(progress * 100)}%`
                  : phase === 'error'
                    ? 'Tap to Retry'
                    : 'Browse files'}
            </Text>
          </View>
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 15,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    marginTop: 1,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badgeText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 11,
  },
  well: {
    borderRadius: 20,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  wellHint: {
    fontFamily: FontFamily.semiBold,
    fontSize: 13,
    letterSpacing: -0.1,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  thumbImg: {
    width: 38,
    height: 44,
    borderRadius: 9,
    borderCurve: 'continuous',
  },
  docTile: {
    width: 38,
    height: 44,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docExt: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  fileMeta: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    fontFamily: FontFamily.semiBold,
    fontSize: 13,
  },
  fileSub: {
    fontFamily: FontFamily.regular,
    fontSize: 11.5,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  doneCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sourcePill: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  sourceText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 12.5,
  },
  statusPill: {
    height: 46,
    borderRadius: 999,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusPillFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
  statusPillContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 2,
  },
  statusPillText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 14,
  },
});
