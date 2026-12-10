import React, { useState } from 'react';
import { ColorValue, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, LightTheme, TalentoAvatarTints } from '@/theme/tokens';
import { getInitials, resolveMediaUrl } from '@/utils/media-url';

export interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: number;
  index?: number;
  online?: boolean;
  isGroup?: boolean;
  borderColor?: ColorValue;
  style?: StyleProp<ViewStyle>;
}

export interface GroupAvatarMemberPreview {
  name: string;
  avatarUrl?: string | null;
}

export interface GroupStackedAvatarProps {
  groupAvatarUrl?: string | null;
  groupName: string;
  memberPreviews?: GroupAvatarMemberPreview[];
  size?: number;
  style?: StyleProp<ViewStyle>;
}

function hashName(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function UserAvatar({
  name,
  avatarUrl,
  size = 34,
  index,
  online = false,
  isGroup = false,
  borderColor,
  style,
}: UserAvatarProps) {
  const theme = useAppTheme();
  const uri = resolveMediaUrl(avatarUrl);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const failed = Boolean(uri && failedUri === uri);

  const resolvedIndex =
    typeof index === 'number' && Number.isFinite(index)
      ? Math.abs(Math.trunc(index))
      : hashName(name || 'employee');
  const bg = TalentoAvatarTints[resolvedIndex % TalentoAvatarTints.length];

  const trimmedName = typeof name === 'string' ? name.trim() : '';
  const initials = getInitials(trimmedName);
  const fontSize = Math.max(10, Math.round(size * 0.36));
  const ringWidth = borderColor ? Math.max(1.5, Math.round(size * 0.06)) : 0;
  const dotSize = Math.max(8, Math.round(size * 0.28));
  const dotBorder = Math.max(1.5, Math.round(size * 0.055));

  const showImage = Boolean(uri && !failed);
  const showGroupIcon = !showImage && isGroup && !trimmedName;

  return (
    <View
      accessibilityLabel={trimmedName || (isGroup ? 'Group avatar' : 'Employee avatar')}
      style={[styles.root, { width: size, height: size }, style]}
    >
      <View
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: bg,
          },
          borderColor ? { borderWidth: ringWidth, borderColor } : undefined,
        ]}
      >
        {showImage && uri ? (
          <Image
            source={{ uri }}
            style={[styles.image, { borderRadius: size / 2 }]}
            contentFit="cover"
            contentPosition="top"
            cachePolicy="memory-disk"
            transition={120}
            recyclingKey={uri}
            onError={() => setFailedUri(uri)}
          />
        ) : showGroupIcon ? (
          <AppSymbol
            name="person.2"
            filled
            size={Math.max(12, Math.round(size * 0.48))}
            color={LightTheme.textPrimary}
          />
        ) : (
          <AppText
            variant="captionSemiBold"
            color={LightTheme.textPrimary}
            style={{ fontSize, lineHeight: fontSize + 2 }}
          >
            {initials || 'EM'}
          </AppText>
        )}
      </View>

      {online ? (
        <View
          style={[
            styles.onlineDot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              borderWidth: dotBorder,
              borderColor: theme.bgSurface,
              backgroundColor: DarkTheme.success,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

export function GroupStackedAvatar({
  groupAvatarUrl,
  groupName,
  memberPreviews = [],
  size = 40,
  style,
}: GroupStackedAvatarProps) {
  const theme = useAppTheme();
  const resolvedGroupUri = resolveMediaUrl(groupAvatarUrl);

  if (resolvedGroupUri) {
    return (
      <UserAvatar
        name={groupName}
        avatarUrl={resolvedGroupUri}
        size={size}
        isGroup
        style={style}
      />
    );
  }

  if (memberPreviews.length >= 2) {
    const subSize = Math.max(18, Math.round(size * 0.68));
    const [first, second] = memberPreviews;
    return (
      <View
        accessibilityLabel={groupName || 'Group avatar'}
        style={[styles.stackRoot, { width: size, height: size }, style]}
      >
        <View style={styles.stackBack}>
          <UserAvatar
            name={first.name}
            avatarUrl={first.avatarUrl}
            size={subSize}
            index={0}
          />
        </View>
        <View style={styles.stackFront}>
          <UserAvatar
            name={second.name}
            avatarUrl={second.avatarUrl}
            size={subSize}
            index={1}
            borderColor={theme.bgSurface}
          />
        </View>
      </View>
    );
  }

  if (memberPreviews.length === 1) {
    return (
      <UserAvatar
        name={memberPreviews[0].name}
        avatarUrl={memberPreviews[0].avatarUrl}
        size={size}
        index={0}
        style={style}
      />
    );
  }

  return <UserAvatar name={groupName} size={size} isGroup style={style} />;
}

const styles = StyleSheet.create({
  root: {
    position: 'relative',
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  onlineDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
  },
  stackRoot: {
    position: 'relative',
  },
  stackBack: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  stackFront: {
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
});
