import React, { useEffect, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Href, useRouter } from 'expo-router';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getApiBaseUrl } from '@/services/env';
import type { PlatformBroadcastItem } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { useBroadcastPopupStore } from '@/store/broadcast-popup-store';
import { CallSurfaceTokens, Radius } from '@/theme/tokens';
import { impactLight, notifySuccess } from '@/utils/haptics';
import { resolveAuthorizedMobileDeepLink } from '@/utils/notification-deep-link';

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
  accentColor: string;
} {
  if (b.category === 'wishes') {
    return {
      label: 'Wishes & Celebration',
      tone: 'violet',
      symbol: 'gift.fill',
      accentColor: '#6D28D9',
    };
  }
  if (b.severity === 'critical' || b.category === 'security') {
    return {
      label: b.category === 'security' ? 'Security Advisory' : 'High Priority',
      tone: 'danger',
      symbol: 'shield.alert',
      accentColor: '#BE123C',
    };
  }
  if (b.severity === 'maintenance' || b.category === 'maintenance') {
    return {
      label: 'Scheduled Maintenance',
      tone: 'warning',
      symbol: 'wrench',
      accentColor: '#B45309',
    };
  }
  return {
    label: b.category === 'billing' ? 'Subscription & Billing' : b.category === 'update' ? 'Platform Update' : 'Announcement',
    tone: 'info',
    symbol: 'megaphone',
    accentColor: '#1D4ED8',
  };
}

export default function BroadcastPopupSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const activePopup = useBroadcastPopupStore((s) => s.activePopup);
  const closePopup = useBroadcastPopupStore((s) => s.closePopup);
  const acknowledgePopup = useBroadcastPopupStore((s) => s.acknowledgePopup);
  const clearActivePopupOnUnmount = useBroadcastPopupStore((s) => s.clearActivePopupOnUnmount);
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const mobileBootstrap = useAppStore((s) => s.mobileBootstrap);
  const handledExplicitlyRef = useRef(false);

  const badgeScale = useSharedValue(0.88);

  useEffect(() => {
    if (reducedMotion) {
      badgeScale.set(1);
      return;
    }
    badgeScale.set(withSpring(1, { damping: 14, stiffness: 180 }));
  }, [badgeScale, reducedMotion]);

  // GAP-M002: Clean up activePopup store state on unmount (prevents iOS native formSheet swipe-down state leak!)
  useEffect(() => {
    return () => {
      if (!handledExplicitlyRef.current) {
        clearActivePopupOnUnmount();
      }
    };
  }, [clearActivePopupOnUnmount]);

  const emblemStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.get() }],
  }));

  const navigateAwaySafely = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/home' as Href);
    }
  };

  const handleDismiss = async () => {
    if (activePopup?.requireAcknowledgement && activePopup.dismissible === false) return;
    handledExplicitlyRef.current = true;
    void impactLight();
    await closePopup(true);
    if (!useBroadcastPopupStore.getState().activePopup) {
      navigateAwaySafely();
    }
  };

  const handleAcknowledge = async () => {
    handledExplicitlyRef.current = true;
    void notifySuccess();
    await acknowledgePopup();
    if (!useBroadcastPopupStore.getState().activePopup) {
      navigateAwaySafely();
    }
  };

  const handleCta = async () => {
    handledExplicitlyRef.current = true;
    void notifySuccess();
    const url = (activePopup?.ctaUrl || activePopup?.actionUrl)?.trim();
    if (activePopup?.requireAcknowledgement) {
      await acknowledgePopup();
    } else {
      await closePopup(true);
    }
    if (!useBroadcastPopupStore.getState().activePopup) {
      navigateAwaySafely();
    }
    if (!url) return;
    const verdict = resolveAuthorizedMobileDeepLink(
      url,
      user?.tenantId,
      user,
      activeWorkspaceMode,
      mobileBootstrap
    );
    if (verdict.allowed) {
      router.push(verdict.route as Href);
    }
  };

  if (!activePopup) {
    return (
      <BottomSheetFrame
        title="Platform Notice"
        variant="sheet"
        onClose={navigateAwaySafely}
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
  const stageBg =
    vis.tone === 'violet'
      ? theme.bgVioletSoft
      : vis.tone === 'danger'
        ? theme.bgDangerSoft
        : vis.tone === 'warning'
          ? theme.bgWarningSoft
          : theme.bgInfoSoft;

  return (
    <BottomSheetFrame
      title={vis.label}
      variant="sheet"
      disableBackdropDismiss={activePopup.dismissible === false}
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
            style={[
              styles.emblemStage,
              { backgroundColor: stageBg, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth },
            ]}
          >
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
