import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { ApprovalStatusHero, type ApprovalVisualState } from '@/components/ui/approval-status-hero';
import { AppText } from '@/components/ui/app-text';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { LiquidGlassContainer, LiquidGlassSurface } from '@/components/ui/liquid-glass';
import { SpringPressable } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useSheetStore } from '@/store/sheet-store';
import { Radius } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';

const DEFAULT_COPY: Record<
  ApprovalVisualState,
  { title: string; subtitle: string; helper: string; cta: string }
> = {
  approved: {
    title: 'Application approved',
    subtitle: 'Your request has been verified and approved by your reviewer.',
    helper: 'All updates have been synced to your Master HRMS record.',
    cta: 'Done',
  },
  pending: {
    title: 'Application pending',
    subtitle: 'We are currently in the process of reviewing your application.',
    helper: 'You will receive a push notification as soon as a decision is made.',
    cta: 'Got it',
  },
  rejected: {
    title: 'Application rejected',
    subtitle: 'This request could not be approved based on the provided details.',
    helper: 'For any questions, please reach out to HR or your reporting manager.',
    cta: 'Contact HR Support',
  },
};

export default function ApplicationStatusSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const statusReq = useSheetStore((s) => s.applicationStatus);
  const setApplicationStatus = useSheetStore((s) => s.setApplicationStatus);

  const state: ApprovalVisualState = statusReq?.state || 'pending';
  const defaults = DEFAULT_COPY[state];
  const isDark = theme.mode === 'dark';

  const handleClose = () => {
    setApplicationStatus(null);
    router.back();
  };

  const handleCta = () => {
    void impactLight();
    const customCta = statusReq?.onCtaPress;
    setApplicationStatus(null);
    router.back();
    if (customCta) {
      setTimeout(() => customCta(), 160);
    }
  };

  return (
    <BottomSheetFrame
      title={statusReq?.title || defaults.title}
      variant="popup"
      heightRatio={0.68}
      hideNativeHeader
      onClose={handleClose}
    >
      <View style={styles.wrap}>
        {/* Top Carved Liquid Glass Hero Stage matching reference screenshot */}
        <ApprovalStatusHero state={state} onClose={handleClose} />

        {/* Centered Title & Calm Copy Cascade */}
        <Animated.View
          entering={reducedMotion ? undefined : FadeInDown.delay(220).duration(320)}
          style={styles.copyCenter}
        >
          <AppText variant="h2" style={styles.titleText}>
            {statusReq?.title || defaults.title}
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={styles.subtitleText}>
            {statusReq?.subtitle || defaults.subtitle}
          </AppText>
        </Animated.View>

        {/* Optional Reference Metadata Pill */}
        {statusReq?.applicantName || statusReq?.requestType || statusReq?.referenceId ? (
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.delay(290).duration(320)}
          >
            <LiquidGlassSurface variant="chip" glassEffectStyle="clear" style={styles.metaPill}>
              <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                {[statusReq?.requestType, statusReq?.applicantName, statusReq?.referenceId]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </LiquidGlassSurface>
          </Animated.View>
        ) : null}

        <View style={styles.spacer} />

        {/* Secondary Helper Line + Glossy Dark Pill CTA */}
        <Animated.View
          entering={reducedMotion ? undefined : FadeInDown.delay(360).duration(320)}
          style={styles.footerBlock}
        >
          <AppText variant="caption" color={theme.textMuted} style={styles.helperText}>
            {statusReq?.helperNote || defaults.helper}
          </AppText>

          <LiquidGlassContainer spacing={12} style={styles.ctaContainer}>
            <SpringPressable
              accessibilityRole="button"
              accessibilityLabel={statusReq?.ctaLabel || defaults.cta}
              onPress={handleCta}
              pressScale={0.97}
              style={[
                styles.glossyPillBtn,
                {
                  backgroundColor: theme.textPrimary,
                  borderColor: theme.border,
                },
              ]}
            >
              <View
                pointerEvents="none"
                style={[
                  styles.glossyRim,
                  {
                    backgroundColor: theme.bgSurface,
                    opacity: isDark ? 0.32 : 0.16,
                  },
                ]}
              />
              <AppText
                variant="bodySemiBold"
                color={theme.bgCanvas}
              >
                {statusReq?.ctaLabel || defaults.cta}
              </AppText>
            </SpringPressable>
          </LiquidGlassContainer>
        </Animated.View>
      </View>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 18,
    gap: 14,
  },
  copyCenter: {
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 8,
    marginTop: 4,
  },
  titleText: {
    textAlign: 'center',
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitleText: {
    textAlign: 'center',
    lineHeight: 21,
    maxWidth: 290,
  },
  metaPill: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  spacer: {
    flex: 1,
    minHeight: 8,
  },
  footerBlock: {
    gap: 14,
    paddingHorizontal: 4,
  },
  helperText: {
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 16,
  },
  ctaContainer: {
    width: '100%',
  },
  glossyPillBtn: {
    width: '100%',
    height: 52,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    boxShadow: '0px 8px 18px rgba(15, 23, 42, 0.22)',
  },
  glossyRim: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1.5,
    borderRadius: 2,
  },
});
