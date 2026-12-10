import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useSheetStore } from '@/store/sheet-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

export default function ApprovalConfirmSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const request = useSheetStore((s) => s.approvalConfirm);
  const setApprovalConfirm = useSheetStore((s) => s.setApprovalConfirm);

  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isApprove = (request?.action || 'approve') === 'approve';
  const title = request?.title || (isApprove ? 'Confirm Approval' : 'Confirm Rejection');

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
      setApprovalConfirm(null);
      router.back();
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
      onClose={handleClose}
      disableBackdropDismiss={busy}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <View style={styles.heroCenter}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: isApprove ? theme.bgSuccessSoft : theme.bgDangerSoft },
            ]}
          >
            <AppSymbol
              name={isApprove ? 'checkmark.circle' : 'exclamationmark.triangle'}
              size={34}
              color={isApprove ? theme.success : theme.danger}
              weight="semibold"
              filled
            />
          </View>
          <AppBadge
            label={isApprove ? 'APPROVE REQUEST' : 'REJECT REQUEST'}
            tone={isApprove ? 'success' : 'danger'}
            style={styles.centerBadge}
          />
          <AppText variant="h2" style={styles.centerText}>
            {isApprove ? 'Approve this request?' : 'Reject this request?'}
          </AppText>
        </View>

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
            </View>
            <AppText variant="body" color={theme.textSecondary}>
              {request.summary}
            </AppText>
          </AppCard>
        ) : null}

        <GroupedSection header={isApprove ? 'Approver Note (Optional)' : 'Rejection Reason (Recommended)'}>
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

        <View style={styles.actionRow}>
          <AppButton
            label="Cancel"
            variant="outline"
            disabled={busy}
            onPress={handleClose}
            style={styles.flex}
          />
          <AppButton
            testID="approval-confirm-btn"
            label={isApprove ? 'Approve' : 'Reject'}
            variant={isApprove ? 'success' : 'danger'}
            loading={busy}
            onPress={() => void handleConfirm()}
            style={styles.flex}
          />
        </View>
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32, gap: 16 },
  heroCenter: { alignItems: 'center', gap: 8, paddingTop: 4 },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: { textAlign: 'center' },
  centerBadge: { alignSelf: 'center' },
  summaryCard: { gap: 10 },
  requesterRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  textarea: {
    minHeight: 84,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  actionRow: { flexDirection: 'row', gap: 10 },
});
