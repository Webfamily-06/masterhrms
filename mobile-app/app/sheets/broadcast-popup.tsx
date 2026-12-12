import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Href, useRouter } from 'expo-router';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getApiBaseUrl } from '@/services/env';
import type { PlatformBroadcastItem } from '@/services/hrms-api';
import { useBroadcastPopupStore } from '@/store/broadcast-popup-store';
import { CallSurfaceTokens, Radius } from '@/theme/tokens';
import { impactLight, notifySuccess } from '@/utils/haptics';

function resolveMediaUri(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) return trimmed;
  const base = getApiBaseUrl().replace(/\/+$/, '');
  return `${base}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function formatScheduleWindow(startsAt?: string, endsAt?: string | null): string | null {
  if (!startsAt && !endsAt) return null;
  const fmt = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };
  const s = startsAt ? fmt(startsAt) : null;
  const e = endsAt ? fmt(endsAt) : null;
  if (s && e) return `${s} – ${e}`;
  if (e) return `Ends ${e}`;
  return null;
}

function visualForBroadcast(b: PlatformBroadcastItem): {
  label: string;
  tone: BadgeTone;
  symbol: AppSymbolName;
  gradStart: string;
  gradEnd: string;
  accentColor: string;
} {
  if (b.category === 'wishes') {
    return {
      label: 'Wishes & Celebration',
      tone: 'violet',
      symbol: 'gift.fill',
      gradStart: '#7C3AED',
      gradEnd: '#EC4899',
      accentColor: '#8B5CF6',
    };
  }
  if (b.severity === 'critical' || b.category === 'security') {
    return {
      label: b.category === 'security' ? 'Security Advisory' : 'High Priority',
      tone: 'danger',
      symbol: 'shield.alert',
      gradStart: '#E11D48',
      gradEnd: '#F97316',
      accentColor: '#F43F5E',
    };
  }
  if (b.severity === 'maintenance' || b.category === 'maintenance') {
    return {
      label: 'Scheduled Maintenance',
      tone: 'warning',
      symbol: 'wrench',
      gradStart: '#D97706',
      gradEnd: '#F59E0B',
      accentColor: '#F59E0B',
    };
  }
  return {
    label: b.category === 'billing' ? 'Subscription & Billing' : b.category === 'update' ? 'Platform Update' : 'Announcement',
    tone: 'info',
    symbol: 'megaphone',
    gradStart: '#2563EB',
    gradEnd: '#6C61FE',
    accentColor: '#2563EB',
  };
}

export default function BroadcastPopupSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const activePopup = useBroadcastPopupStore((s) => s.activePopup);
  const closePopup = useBroadcastPopupStore((s) => s.closePopup);
  const acknowledgePopup = useBroadcastPopupStore((s) => s.acknowledgePopup);
  const [stageBox, setStageBox] = useState({ width: 0, height: 0 });

  const pulse = useSharedValue(1);
  const badgeScale = useSharedValue(0.82);

  useEffect(() => {
    if (reducedMotion) {
      badgeScale.set(1);
      pulse.set(1);
      return;
    }
    badgeScale.set(withSpring(1, { damping: 14, stiffness: 180 }));
    pulse.set(
      withRepeat(
        withSequence(
          withTiming(1.09, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.96, { duration: 1500, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      )
    );
  }, [badgeScale, pulse, reducedMotion]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.get() }],
  }));

  const emblemStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.get() }],
  }));

  const handleDismiss = async () => {
    if (activePopup?.requireAcknowledgement && activePopup.dismissible === false) return;
    void impactLight();
    await closePopup(true);
    if (!useBroadcastPopupStore.getState().activePopup && router.canGoBack()) {
      router.back();
    }
  };

  const handleAcknowledge = async () => {
    void notifySuccess();
    await acknowledgePopup();
    if (!useBroadcastPopupStore.getState().activePopup && router.canGoBack()) {
      router.back();
    }
  };

  const handleCta = async () => {
    void notifySuccess();
    const url = (activePopup?.ctaUrl || activePopup?.actionUrl)?.trim();
    if (activePopup?.requireAcknowledgement) {
      await acknowledgePopup();
    } else {
      await closePopup(true);
    }
    if (!useBroadcastPopupStore.getState().activePopup && router.canGoBack()) {
      router.back();
    }
    if (!url) return;
    if (/^https?:\/\//i.test(url)) {
      void Linking.openURL(url).catch(() => {});
    } else if (url.startsWith('/')) {
      const target = url.includes('/notifications') ? '/ess/notifications' : url;
      router.push(target as Href);
    }
  };

  if (!activePopup) {
    return (
      <BottomSheetFrame
        title="Platform Notice"
        variant="sheet"
        onClose={() => router.canGoBack() && router.back()}
      >
        <View style={styles.emptyWrap}>
          <AppText variant="body" color={theme.textSecondary}>
            No active announcement selected.
          </AppText>
        </View>
      </BottomSheetFrame>
    );
  }

  const vis = visualForBroadcast(activePopup);
  const heroUri = resolveMediaUri(activePopup.imageUrl);
  const scheduleWindow = formatScheduleWindow(activePopup.startsAt, activePopup.endsAt);

  return (
    <BottomSheetFrame
      title={vis.label}
      variant="sheet"
      onClose={() => {
        if (activePopup.dismissible !== false) {
          void handleDismiss();
        }
      }}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Visual Hero: Full-Bleed Attached Image OR Reanimated Category Emblem Stage */}
        {heroUri ? (
          <View style={[styles.heroImageWrap, { borderColor: theme.border }]}>
            <Image
              source={{ uri: heroUri }}
              style={styles.heroImage}
              contentFit="cover"
              transition={260}
            />
            <View style={styles.heroOverlayBadge}>
              <AppBadge label={vis.label.toUpperCase()} tone={vis.tone} />
            </View>
          </View>
        ) : (
          <View
            onLayout={(e) => {
              const w = Math.ceil(e.nativeEvent.layout.width);
              const h = Math.ceil(e.nativeEvent.layout.height);
              if (w > 0 && h > 0) {
                setStageBox((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
              }
            }}
            style={[styles.emblemStage, { backgroundColor: `${vis.accentColor}16` }]}
          >
            {stageBox.width > 0 && stageBox.height > 0 ? (
              <Svg
                pointerEvents="none"
                style={StyleSheet.absoluteFill}
                width={stageBox.width}
                height={stageBox.height}
                viewBox="0 0 340 168"
                preserveAspectRatio="none"
              >
                <Defs>
                  <LinearGradient id="popupHeroBg" x1="0" y1="0" x2="340" y2="168" gradientUnits="userSpaceOnUse">
                    <Stop offset="0%" stopColor={vis.gradStart} stopOpacity={0.22} />
                    <Stop offset="100%" stopColor={vis.gradEnd} stopOpacity={0.14} />
                  </LinearGradient>
                </Defs>
                <Rect x={0} y={0} width={340} height={168} rx={22} fill="url(#popupHeroBg)" />
                <Circle cx={170} cy={84} r={66} fill="none" stroke={vis.accentColor} strokeOpacity={0.18} strokeWidth={1.5} />
                <Circle cx={170} cy={84} r={96} fill="none" stroke={vis.accentColor} strokeOpacity={0.1} strokeWidth={1} />
              </Svg>
            ) : null}

            <Animated.View style={[styles.pulseHalo, { backgroundColor: `${vis.accentColor}22` }, pulseStyle]} />
            <Animated.View style={[styles.emblemTile, { backgroundColor: vis.accentColor }, emblemStyle]}>
              <AppSymbol name={vis.symbol} size={32} color={CallSurfaceTokens.onDark} weight="semibold" />
            </Animated.View>
          </View>
        )}

        {/* Metadata Strip */}
        <Animated.View entering={reducedMotion ? undefined : FadeInDown.delay(60).duration(260)} style={styles.metaStrip}>
          <AppBadge label={vis.label} tone={vis.tone} />
          {scheduleWindow ? (
            <View style={[styles.windowPill, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border }]}>
              <AppSymbol name="clock" size={12} color={theme.textSecondary} weight="medium" />
              <AppText variant="micro" color={theme.textSecondary}>
                {scheduleWindow}
              </AppText>
            </View>
          ) : null}
        </Animated.View>

        {/* Headline + Body */}
        <Animated.View entering={reducedMotion ? undefined : FadeInDown.delay(120).duration(280)} style={styles.copyBlock}>
          <AppText variant="h2" color={theme.textPrimary}>
            {activePopup.title}
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={styles.bodyText}>
            {activePopup.message}
          </AppText>
        </Animated.View>

        {/* Actions */}
        <Animated.View entering={reducedMotion ? undefined : FadeInDown.delay(180).duration(280)} style={styles.actions}>
          {activePopup.requireAcknowledgement ? (
            <AppButton
              label="Acknowledge & Continue"
              variant="primary"
              onPress={() => void handleAcknowledge()}
            />
          ) : (
            <AppButton
              label={activePopup.ctaLabel || activePopup.actionLabel || (activePopup.ctaUrl || activePopup.actionUrl ? 'Open Details' : 'Got It')}
              variant="primary"
              onPress={() => void handleCta()}
            />
          )}
          {activePopup.dismissible !== false && (activePopup.ctaUrl || activePopup.actionUrl || activePopup.requireAcknowledgement) ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleDismiss()}
              style={({ pressed }) => [
                styles.secondaryBtn,
                {
                  backgroundColor: pressed ? theme.bgSurfaceAlt : 'transparent',
                  borderColor: theme.border,
                },
              ]}
            >
              <AppText variant="bodySemiBold" color={theme.textSecondary}>
                Dismiss
              </AppText>
            </Pressable>
          ) : null}
        </Animated.View>
      </ScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  emptyWrap: {
    padding: 24,
    alignItems: 'center',
  },
  content: {
    padding: 18,
    paddingBottom: Platform.OS === 'ios' ? 32 : 24,
    gap: 16,
  },
  heroImageWrap: {
    width: '100%',
    height: 196,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroOverlayBadge: {
    position: 'absolute',
    left: 12,
    bottom: 12,
  },
  emblemStage: {
    width: '100%',
    height: 164,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseHalo: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  emblemTile: {
    width: 68,
    height: 68,
    borderRadius: 22,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  windowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  copyBlock: {
    gap: 8,
  },
  bodyText: {
    lineHeight: 22,
  },
  actions: {
    gap: 10,
    marginTop: 4,
  },
  secondaryBtn: {
    height: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
