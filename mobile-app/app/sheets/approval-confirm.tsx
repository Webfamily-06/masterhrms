import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { ApprovalStatusHero } from '@/components/ui/approval-status-hero';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassContainer, LiquidGlassSurface } from '@/components/ui/liquid-glass';
import { SpringPressable } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useSheetStore } from '@/store/sheet-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

export default function ApprovalConfirmSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const request = useSheetStore((s) => s.approvalConfirm);
  const setApprovalConfirm = useSheetStore((s) => s.setApprovalConfirm);

  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isApprove = (request?.action || 'approve') === 'approve';
  const heroState = isApprove ? 'approved' : 'rejected';
  const title = completed
    ? isApprove
      ? 'Application approved'
      : 'Application rejected'
    : request?.title || (isApprove ? 'Approve application' : 'Reject application');

  const subtitle = completed
    ? isApprove
      ? 'The decision has been approved and synced to Master HRMS.'
      : 'The request was declined and the requester has been notified.'
    : isApprove
      ? 'Confirm approval for this request and optionally include a note.'
      : 'Review the details below and explain why this request is being declined.';

  const handleClose = () => {
    if (busy) return;
    setApprovalConfirm(null);
    router.back();
  };

  const handleConfirm = async () => {
    if (!request) {
      router.back();
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await request.onConfirm(remarks.trim());
      void notifySuccess();
      setCompleted(true);
    } catch (err: unknown) {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit decision.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheetFrame
      title={title}
      variant="popup"
      heightRatio={completed ? 0.66 : 0.80}
      hideNativeHeader
      onClose={handleClose}
      disableBackdropDismiss={busy}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        {/* Top Carved Liquid Glass Hero Stage with Reanimated Orb + Fanned Docs + Ink Stamp */}
        <ApprovalStatusHero
          state={heroState}
          compact={!completed}
          animationKey={completed ? `done-${heroState}` : `preview-${heroState}`}
          onClose={handleClose}
          closeDisabled={busy}
        />

        {/* Centered Title & Subtitle Cascade */}
        <Animated.View
          key={completed ? 'copy-done' : 'copy-review'}
          entering={reducedMotion ? undefined : FadeInDown.delay(180).duration(300)}
          style={styles.copyCenter}
        >
          <AppText variant="h2" style={styles.centerText}>
            {title}
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={styles.subtitleText}>
            {subtitle}
          </AppText>
        </Animated.View>

        {request ? (
          <AppCard padding={14} style={styles.summaryCard}>
            <View style={styles.requesterRow}>
              <TalentoAvatar name={request.requesterName} size={42} />
              <View style={styles.flex}>
                <AppText variant="bodySemiBold">{request.requesterName}</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {request.requestType}
                </AppText>
              </View>
              <AppBadge
                label={completed ? (isApprove ? 'APPROVED' : 'REJECTED') : 'PENDING'}
                tone={completed ? (isApprove ? 'success' : 'danger') : 'warning'}
              />
            </View>
            <AppText variant="body" color={theme.textSecondary}>
              {request.summary}
            </AppText>
          </AppCard>
        ) : null}

        {!completed ? (
          <>
            <GroupedSection
              header={isApprove ? 'Approver Note (Optional)' : 'Rejection Reason (Recommended)'}
              disableViewToggle
            >
              <GroupedRow isLast>
                <TextInput
                  testID="approval-remarks-input"
                  value={remarks}
                  onChangeText={setRemarks}
                  placeholder={
                    isApprove
                      ? 'Add an optional note for the employee...'
                      : 'Explain why this request is being declined...'
                  }
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="sentences"
                  returnKeyType="done"
                  multiline
                  style={[
                    styles.textarea,
                    {
                      backgroundColor: theme.bgCanvas,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
              </GroupedRow>
            </GroupedSection>

            {errorMsg ? <AppBadge label={errorMsg} tone="danger" /> : null}

            {/* Native Apple UIGlassContainerEffect merging Cancel & Decision glass pills */}
            <LiquidGlassContainer spacing={14} style={styles.actionRow}>
              <LiquidGlassSurface
                variant="pill"
                glassEffectStyle="regular"
                isInteractive
                style={styles.cancelGlassBtn}
              >
                <SpringPressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancel"
                  disabled={busy}
                  onPress={() => {
                    void impactLight();
                    handleClose();
                  }}
                  pressScale={0.96}
                  style={styles.pillHit}
                >
                  <AppText variant="bodySemiBold" color={theme.textPrimary}>
                    Cancel
                  </AppText>
                </SpringPressable>
              </LiquidGlassSurface>

              <LiquidGlassSurface
                variant="pill"
                glassEffectStyle="regular"
                isInteractive
                tintColor={isApprove ? theme.success : theme.danger}
                style={[
                  styles.decisionPillBtn,
                  { backgroundColor: isApprove ? theme.success : theme.danger },
                ]}
              >
                <SpringPressable
                  testID="approval-confirm-btn"
                  accessibilityRole="button"
                  accessibilityLabel={isApprove ? 'Approve' : 'Reject'}
                  disabled={busy}
                  onPress={() => void handleConfirm()}
                  pressScale={0.96}
                  style={styles.pillHit}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={theme.textOnBrand} />
                  ) : (
                    <AppText variant="bodySemiBold" color={theme.textOnBrand}>
                      {isApprove ? 'Approve' : 'Reject'}
                    </AppText>
                  )}
                </SpringPressable>
              </LiquidGlassSurface>
            </LiquidGlassContainer>
          </>
        ) : (
          <View style={styles.doneFooter}>
            <AppText variant="caption" color={theme.textMuted} style={styles.helperText}>
              For any questions or revisions, open the Requests audit history at any time.
            </AppText>
            <SpringPressable
              accessibilityRole="button"
              accessibilityLabel="Done"
              onPress={() => {
                void impactLight();
                handleClose();
              }}
              pressScale={0.97}
              style={[
                styles.glossyDoneBtn,
                { backgroundColor: theme.textPrimary, borderColor: theme.border },
              ]}
            >
              <AppText variant="bodySemiBold" color={theme.bgCanvas}>
                Done
              </AppText>
            </SpringPressable>
          </View>
        )}
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: 14, paddingBottom: 28, gap: 14 },
  copyCenter: { alignItems: 'center', gap: 6, paddingHorizontal: 10 },
  centerText: { textAlign: 'center', fontWeight: '700', letterSpacing: -0.35 },
  subtitleText: { textAlign: 'center', lineHeight: 20, maxWidth: 300 },
  summaryCard: { gap: 10 },
  requesterRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  textarea: {
    minHeight: 80,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  cancelGlassBtn: {
    flex: 1,
    height: 50,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  decisionPillBtn: {
    flex: 1.35,
    height: 50,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  pillHit: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  doneFooter: {
    gap: 14,
    paddingTop: 4,
  },
  helperText: {
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 14,
  },
  glossyDoneBtn: {
    width: '100%',
    height: 52,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
