import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useSheetStore } from '@/store/sheet-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

export default function ConfirmActionSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const request = useSheetStore((s) => s.confirmAction);
  const setConfirmAction = useSheetStore((s) => s.setConfirmAction);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const tone = request?.tone || 'danger';
  const iconBg =
    tone === 'danger'
      ? theme.bgDangerSoft
      : tone === 'warning'
        ? theme.bgWarningSoft
        : theme.bgBrandSoft;
  const iconColor =
    tone === 'danger'
      ? theme.danger
      : tone === 'warning'
        ? theme.warning
        : theme.brandPrimary;

  const handleClose = () => {
    if (busy) return;
    setConfirmAction(null);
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
      const cb = request.onConfirm;
      setConfirmAction(null);
      await cb();
      void notifySuccess();
    } catch (err: unknown) {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete action.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheetFrame
      title={request?.title || 'Confirm Action'}
      variant="popup"
      heightRatio={0.5}
      onClose={handleClose}
      disableBackdropDismiss={busy}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCenter}>
          <View style={[styles.iconCircle, { backgroundColor: iconBg }]}>
            <AppSymbol
              name={request?.icon || (tone === 'danger' ? 'logout' : 'info.circle')}
              size={34}
              color={iconColor}
              weight="semibold"
            />
          </View>
          <AppText variant="h2" style={styles.centerText}>
            {request?.title || 'Are you sure?'}
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={styles.centerText}>
            {request?.message || 'Please confirm you want to proceed.'}
          </AppText>
        </View>

        {request?.detailValue ? (
          <AppCard padding={14} style={styles.detailCard}>
            {request.detailLabel ? (
              <AppText variant="micro" color={theme.textMuted}>
                {request.detailLabel.toUpperCase()}
              </AppText>
            ) : null}
            <AppText variant="bodySemiBold">{request.detailValue}</AppText>
          </AppCard>
        ) : null}

        {request?.warningText ? (
          <View style={[styles.warningBox, { backgroundColor: theme.bgWarningSoft }]}>
            <AppSymbol name="exclamationmark.triangle" size={16} color={theme.warning} weight="semibold" />
            <AppText variant="caption" color={theme.warning} style={styles.flex}>
              {request.warningText}
            </AppText>
          </View>
        ) : null}

        {errorMsg ? <AppBadge label={errorMsg} tone="danger" /> : null}

        <View style={styles.actionRow}>
          <AppButton
            testID="confirm-action-cancel-btn"
            label={request?.cancelLabel || 'Cancel'}
            variant="outline"
            disabled={busy}
            onPress={handleClose}
            style={styles.flex}
          />
          <AppButton
            testID="confirm-action-submit-btn"
            label={request?.confirmLabel || 'Confirm'}
            variant={tone === 'danger' ? 'danger' : 'primary'}
            loading={busy}
            onPress={() => void handleConfirm()}
            style={styles.flex}
          />
        </View>
      </ScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32, gap: 16 },
  heroCenter: { alignItems: 'center', gap: 10, paddingTop: 8, paddingHorizontal: 8 },
  iconCircle: {
    width: 70,
    height: 70,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: { textAlign: 'center' },
  detailCard: { gap: 4 },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
