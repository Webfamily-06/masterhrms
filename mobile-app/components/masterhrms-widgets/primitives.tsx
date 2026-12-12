import React, { type ReactNode, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { getLiquidGlassStyle } from '@/components/ui/liquid-glass';
import { StaggerReveal } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { resolveMediaUrl } from '@/utils/media-url';

/** Apple iOS system accent tokens for MasterHrms data visuals (light & dark tuned). */
export function useMasterHrmsColors() {
  const theme = useAppTheme();
  const dark = theme.mode === 'dark';
  return {
    blue: dark ? '#0A84FF' : '#007AFF',
    green: dark ? '#30D158' : '#34C759',
    greenText: dark ? '#30D158' : '#299F47',
    greenDeep: '#1E8E3E',
    red: dark ? '#FF453A' : '#FF3B30',
    orange: dark ? '#FF9F0A' : '#FF9500',
    orangeText: dark ? '#FF9F0A' : '#C97500',
    yellow: dark ? '#FFD60A' : '#FFCC00',
    purple: dark ? '#BF5AF2' : '#AF52DE',
    pink: dark ? '#FF375F' : '#FF2D55',
    teal: dark ? '#40C8E0' : '#30B0C7',
    tealText: dark ? '#40C8E0' : '#2997AB',
    indigo: dark ? '#5E5CE6' : '#5856D6',
    mint: dark ? '#63E6E2' : '#00C7BE',
    fillSoft: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.055)',
    fillTrack: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
    fillSubtle: dark ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.032)',
    ringBorder: dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)',
    chipOnAccent: theme.textOnBrand,
  };
}

export function MasterHrmsCard({
  index = 0,
  pressable = false,
  onPress,
  glowColor,
  glowActive = false,
  style,
  children,
}: {
  index?: number;
  pressable?: boolean;
  onPress?: () => void;
  glowColor?: string;
  glowActive?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const theme = useAppTheme();
  const glassCard = getLiquidGlassStyle(theme, 'card');
  const scale = useSharedValue(1);
  const glowOpacity = useSharedValue(0);

  useEffect(() => {
    if (glowActive) {
      glowOpacity.value = withRepeat(
        withSequence(withTiming(0.65, { duration: 650 }), withTiming(0.25, { duration: 650 })),
        -1,
        true
      );
    } else {
      glowOpacity.value = withTiming(0, { duration: 400 });
    }
  }, [glowActive, glowOpacity]);

  const cardAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const glowAnimStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  const inner = (
    <StaggerReveal index={index}>
      <Animated.View
        style={[
          styles.cardShell,
          glassCard,
          cardAnimStyle,
          style,
        ]}
      >
        {glowColor ? (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              styles.glowRing,
              { borderColor: glowColor },
              glowAnimStyle,
            ]}
          />
        ) : null}
        {children}
      </Animated.View>
    </StaggerReveal>
  );

  if (pressable && onPress) {
    return (
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          scale.value = withSpring(0.97, { damping: 24, stiffness: 420 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 22, stiffness: 360 });
        }}
      >
        {inner}
      </Pressable>
    );
  }

  return inner;
}

export function MasterHrmsHeader({
  symbol,
  tint,
  leading,
  title,
  subtitle,
  extra,
}: {
  symbol?: AppSymbolName;
  tint: string;
  leading?: ReactNode;
  title: string;
  subtitle?: string;
  extra?: ReactNode;
}) {
  const theme = useAppTheme();
  return (
    <View style={styles.headerRow}>
      {leading ? (
        leading
      ) : symbol ? (
        <View style={[styles.iconChip, { backgroundColor: tint }]}>
          <AppSymbol name={symbol} size={15} color={theme.textOnBrand} filled weight="semibold" />
        </View>
      ) : null}
      <View style={styles.headerText}>
        <AppText variant="label" color={theme.textPrimary} numberOfLines={1} style={styles.headerTitle}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color={theme.textMuted} numberOfLines={1} style={styles.headerSub}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {extra}
    </View>
  );
}

const AVATAR_TINTS = ['#0EA5E9', '#6366F1', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#14B8A6', '#F97316'];

function hashTint(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_TINTS[h % AVATAR_TINTS.length];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MasterHrmsAvatar({
  name,
  uri,
  size = 30,
  dotColor,
  ringColor,
}: {
  name: string;
  uri?: string | null;
  size?: number;
  dotColor?: string;
  ringColor?: string;
}) {
  const theme = useAppTheme();
  const [failed, setFailed] = useState(false);
  const resolved = uri ? resolveMediaUrl(uri) : null;
  const showImage = Boolean(resolved && !failed);

  return (
    <View
      style={[
        styles.avatarWrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: ringColor ? 2 : 0,
          borderColor: ringColor,
        },
      ]}
    >
      <View
        style={[
          styles.avatarInner,
          {
            width: ringColor ? size - 4 : size,
            height: ringColor ? size - 4 : size,
            borderRadius: size / 2,
            backgroundColor: showImage ? theme.bgSurfaceAlt : hashTint(name),
          },
        ]}
      >
        {showImage ? (
          <Image
            source={{ uri: resolved! }}
            style={[
              styles.avatarImg,
              { borderRadius: (ringColor ? size - 4 : size) / 2 },
            ]}
            contentFit="cover"
            contentPosition="top"
            cachePolicy="memory-disk"
            transition={120}
            onError={() => setFailed(true)}
          />
        ) : (
          <AppText
            variant="caption"
            color={theme.textOnBrand}
            style={{ fontSize: Math.max(9, Math.round(size * 0.36)), fontWeight: '700' }}
          >
            {getInitials(name)}
          </AppText>
        )}
      </View>
      {dotColor ? (
        <View
          style={[
            styles.avatarDot,
            {
              backgroundColor: dotColor,
              borderColor: theme.bgSurface,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

export function formatCompactCurrency(amount: number, currency: string): string {
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : 'INR';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCur,
      notation: amount >= 1000 ? 'compact' : 'standard',
      maximumFractionDigits: amount >= 1000 ? 2 : 0,
    }).format(amount);
  } catch {
    return `${safeCur} ${Math.round(amount).toLocaleString()}`;
  }
}

const styles = StyleSheet.create({
  cardShell: {
    maxWidth: '100%',
    minWidth: 0,
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 15,
    overflow: 'hidden',
  },
  glowRing: {
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 2.5,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconChip: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 16,
  },
  headerSub: {
    fontSize: 11,
    lineHeight: 14,
  },
  avatarWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarInner: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.5,
  },
});
