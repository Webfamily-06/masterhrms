import React, { useState } from 'react';
import { Linking, Share, StyleSheet, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { MasterHrmsHeroBanner } from '@/components/ui/masterhrms-page-kit';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ProfileSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

interface TotpSetupState {
  secret: string;
  qrCode: string;
  otpauthUrl: string;
  backupCodes: string[];
}

export default function TwoFactorAuthSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [setupData, setSetupData] = useState<TotpSetupState | null>(null);
  const [confirmCode, setConfirmCode] = useState('');
  const [freshBackupCodes, setFreshBackupCodes] = useState<string[] | null>(null);
  const [regenTotp, setRegenTotp] = useState('');
  const [disableMode, setDisableMode] = useState<'totp' | 'password'>('totp');
  const [disableCredential, setDisableCredential] = useState('');
  const [banner, setBanner] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const statusQuery = useQuery({
    queryKey: ['auth-2fa-status'],
    queryFn: () => hrmsApi.getTwoFactorStatus(),
  });

  const initiateMutation = useMutation({
    mutationFn: () => hrmsApi.initiateTotp2fa(),
    onSuccess: (res) => {
      void notifySuccess();
      setBanner(null);
      setFreshBackupCodes(null);
      setSetupData({
        secret: res.secret,
        qrCode: res.qrCode,
        otpauthUrl: res.otpauthUrl,
        backupCodes: Array.isArray(res.backupCodes) ? res.backupCodes : [],
      });
    },
    onError: (err: unknown) => {
      void notifyError();
      setBanner({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to start authenticator setup.',
      });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (code: string) => hrmsApi.confirmTotp2fa(code.trim()),
    onSuccess: async () => {
      void notifySuccess();
      setFreshBackupCodes(setupData?.backupCodes || null);
      setSetupData(null);
      setConfirmCode('');
      setBanner({ tone: 'success', text: 'Authenticator app (TOTP) 2FA is now enabled.' });
      await queryClient.invalidateQueries({ queryKey: ['auth-2fa-status'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setBanner({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Invalid 6-digit verification code.',
      });
    },
  });

  const regenMutation = useMutation({
    mutationFn: (code: string) => hrmsApi.regenerateBackupCodes2fa(code.trim()),
    onSuccess: async (res) => {
      void notifySuccess();
      setRegenTotp('');
      setFreshBackupCodes(Array.isArray(res.backupCodes) ? res.backupCodes : []);
      setBanner({ tone: 'success', text: 'Generated 8 fresh recovery backup codes.' });
      await queryClient.invalidateQueries({ queryKey: ['auth-2fa-status'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setBanner({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Failed to regenerate backup codes.',
      });
    },
  });

  const disableMutation = useMutation({
    mutationFn: () =>
      disableMode === 'password'
        ? hrmsApi.disableTotp2fa({ currentPassword: disableCredential })
        : hrmsApi.disableTotp2fa({ currentTotp: disableCredential.trim() }),
    onSuccess: async () => {
      void notifySuccess();
      setDisableCredential('');
      setSetupData(null);
      setFreshBackupCodes(null);
      setBanner({ tone: 'success', text: 'Two-factor authentication has been disabled.' });
      await queryClient.invalidateQueries({ queryKey: ['auth-2fa-status'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setBanner({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to disable 2FA with the provided credential.',
      });
    },
  });

  const status = statusQuery.data || {};
  const enabled = Boolean(status.twoFactorEnabled);
  const method = asStr(status.twoFactorMethod, enabled ? 'TOTP' : 'DISABLED');
  const backupRemaining = asNum(status.backupCodesRemaining, 0);

  const handleCopyText = async (val: string, label: string) => {
    await Clipboard.setStringAsync(val);
    void impactLight();
    setBanner({ tone: 'success', text: `${label} copied to clipboard.` });
  };

  const handleShareBackupCodes = async (codes: string[]) => {
    await Share.share({
      title: 'MasterHRMS Backup Recovery Codes',
      message: `MasterHRMS 2FA Backup Recovery Codes:\n\n${codes.join('\n')}`,
    }).catch(() => {});
  };

  return (
    <BottomSheetFrame
      title="Two-Factor Authentication"
      variant="sheet"
      onClose={() => router.back()}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <MasterHrmsHeroBanner
          asset="mobile_security_lock"
          title={enabled ? '2FA Protection Active' : 'Protect Your Account with 2FA'}
          subtitle={
            enabled
              ? `Protected via ${method} · ${backupRemaining} recovery code${backupRemaining === 1 ? '' : 's'} remaining`
              : 'Use Google Authenticator, Microsoft Authenticator, or Authy alongside backup recovery codes'
          }
          badgeLabel={enabled ? 'ENABLED' : 'RECOMMENDED'}
          tone={enabled ? 'success' : 'brand'}
        />

        {banner ? (
          <View
            style={[
              styles.banner,
              {
                backgroundColor:
                  banner.tone === 'success' ? theme.bgSuccessSoft : theme.bgDangerSoft,
              },
            ]}
          >
            <AppSymbol
              name={banner.tone === 'success' ? 'checkmark.circle' : 'exclamationmark.circle'}
              size={16}
              color={banner.tone === 'success' ? theme.success : theme.danger}
            />
            <AppText
              variant="captionSemiBold"
              color={banner.tone === 'success' ? theme.success : theme.danger}
              style={styles.flex}
            >
              {banner.text}
            </AppText>
          </View>
        ) : null}

        {statusQuery.isLoading ? (
          <ProfileSkeleton />
        ) : statusQuery.isError ? (
          <ErrorState
            message="Unable to load two-factor security status."
            onRetry={() => void statusQuery.refetch()}
          />
        ) : (
          <>
            <GroupedSection header="Current Security Status" disableViewToggle>
              <GroupedRow
                title="Two-Factor Status"
                trailing={
                  <AppBadge
                    label={enabled ? 'ENABLED' : 'OFF'}
                    tone={enabled ? 'success' : 'warning'}
                  />
                }
              />
              <GroupedRow
                title="Active Method"
                trailing={<AppText variant="captionSemiBold">{method}</AppText>}
              />
              <GroupedRow
                title="Backup Codes Left"
                trailing={
                  <AppText variant="captionSemiBold" tabular>
                    {backupRemaining}
                  </AppText>
                }
              />
              <GroupedRow
                title="Registered Email"
                trailing={
                  <AppText variant="caption">
                    {asStr(status.maskedEmail || status.registeredEmail, '—')}
                  </AppText>
                }
                isLast={!status.confirmedAt}
              />
              {status.confirmedAt ? (
                <GroupedRow
                  title="Verified On"
                  trailing={
                    <AppText variant="caption">{formatShortDate(status.confirmedAt)}</AppText>
                  }
                  isLast
                />
              ) : null}
            </GroupedSection>

            {freshBackupCodes && freshBackupCodes.length > 0 ? (
              <AppCard padding={16} style={styles.cardGap}>
                <AppText variant="cardTitle">Save Your Backup Recovery Codes</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Each single-use code unlocks your account if you lose access to your authenticator app. Store them safely.
                </AppText>
                <View style={styles.codesGrid}>
                  {freshBackupCodes.map((code) => (
                    <View
                      key={code}
                      style={[
                        styles.codeChip,
                        { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                      ]}
                    >
                      <AppText variant="bodySemiBold" tabular selectable>
                        {code}
                      </AppText>
                    </View>
                  ))}
                </View>
                <View style={styles.rowGap}>
                  <AppButton
                    label="Copy All Codes"
                    variant="outline"
                    style={styles.flex}
                    onPress={() =>
                      void handleCopyText(freshBackupCodes.join('\n'), 'Backup codes')
                    }
                  />
                  <AppButton
                    label="Share / Save"
                    variant="soft"
                    style={styles.flex}
                    onPress={() => void handleShareBackupCodes(freshBackupCodes)}
                  />
                </View>
              </AppCard>
            ) : null}

            {!enabled && !setupData ? (
              <AppCard padding={16} style={styles.cardGap}>
                <AppText variant="cardTitle">Enable Authenticator App (TOTP)</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Generate a QR code and setup key to pair Google Authenticator, Authy, 1Password, or Microsoft Authenticator.
                </AppText>
                <AppButton
                  label={initiateMutation.isPending ? 'Preparing QR...' : 'Set Up Authenticator App'}
                  variant="primary"
                  loading={initiateMutation.isPending}
                  onPress={() => initiateMutation.mutate()}
                />
              </AppCard>
            ) : null}

            {setupData ? (
              <AppCard padding={16} style={styles.cardGap}>
                <AppText variant="cardTitle">Step 1 · Pair Your Authenticator</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Scan this QR code or open it directly in your authenticator app.
                </AppText>
                {setupData.qrCode ? (
                  <View style={[styles.qrFrame, { backgroundColor: '#ffffff', borderColor: theme.border }]}>
                    <Image
                      source={{ uri: setupData.qrCode }}
                      style={styles.qrImage}
                      contentFit="contain"
                    />
                  </View>
                ) : null}
                <AppText variant="captionSemiBold">Manual Setup Key</AppText>
                <View
                  style={[
                    styles.secretBox,
                    { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                  ]}
                >
                  <AppText variant="bodySemiBold" tabular selectable style={styles.flex}>
                    {setupData.secret}
                  </AppText>
                </View>
                <View style={styles.rowGap}>
                  <AppButton
                    label="Copy Key"
                    variant="outline"
                    style={styles.flex}
                    onPress={() => void handleCopyText(setupData.secret, 'Setup key')}
                  />
                  {setupData.otpauthUrl ? (
                    <AppButton
                      label="Open App"
                      variant="soft"
                      style={styles.flex}
                      onPress={() => void Linking.openURL(setupData.otpauthUrl).catch(() => {})}
                    />
                  ) : null}
                </View>

                <AppText variant="cardTitle" style={{ marginTop: 6 }}>
                  Step 2 · Verify 6-Digit Code
                </AppText>
                <TextInput
                  value={confirmCode}
                  onChangeText={(txt) => setConfirmCode(txt.replace(/[^0-9]/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code from app"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  maxLength={6}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.bgCanvas,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
                <View style={styles.rowGap}>
                  <AppButton
                    label="Cancel"
                    variant="outline"
                    style={styles.flex}
                    disabled={confirmMutation.isPending}
                    onPress={() => {
                      setSetupData(null);
                      setConfirmCode('');
                    }}
                  />
                  <AppButton
                    label={confirmMutation.isPending ? 'Verifying...' : 'Verify & Enable'}
                    variant="primary"
                    style={styles.flex}
                    loading={confirmMutation.isPending}
                    disabled={confirmCode.trim().length !== 6}
                    onPress={() => confirmMutation.mutate(confirmCode)}
                  />
                </View>
              </AppCard>
            ) : null}

            {enabled ? (
              <>
                <GroupedSection header="Regenerate Recovery Backup Codes" disableViewToggle>
                  <GroupedRow>
                    <AppText variant="captionSemiBold">Current 6-Digit Authenticator Code</AppText>
                    <TextInput
                      value={regenTotp}
                      onChangeText={(txt) => setRegenTotp(txt.replace(/[^0-9]/g, '').slice(0, 6))}
                      placeholder="123456"
                      placeholderTextColor={theme.textMuted}
                      keyboardType="number-pad"
                      textContentType="oneTimeCode"
                      autoComplete="one-time-code"
                      maxLength={6}
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.bgCanvas,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                  </GroupedRow>
                  <GroupedRow isLast>
                    <AppButton
                      label={
                        regenMutation.isPending ? 'Regenerating...' : 'Generate 8 Fresh Codes'
                      }
                      variant="outline"
                      loading={regenMutation.isPending}
                      disabled={regenTotp.trim().length !== 6}
                      onPress={() => regenMutation.mutate(regenTotp)}
                    />
                  </GroupedRow>
                </GroupedSection>

                <GroupedSection header="Disable Two-Factor Authentication" disableViewToggle>
                  <GroupedRow>
                    <SegmentedControl
                      value={disableMode}
                      onChange={(next) => {
                        setDisableMode(next);
                        setDisableCredential('');
                      }}
                      options={[
                        { key: 'totp', label: 'Use 6-Digit Code' },
                        { key: 'password', label: 'Use Password' },
                      ]}
                    />
                  </GroupedRow>
                  <GroupedRow>
                    <AppText variant="captionSemiBold">
                      {disableMode === 'totp' ? 'Current 6-Digit Code' : 'Account Password'}
                    </AppText>
                    <TextInput
                      value={disableCredential}
                      onChangeText={setDisableCredential}
                      placeholder={
                        disableMode === 'totp'
                          ? 'Enter 6-digit TOTP code'
                          : 'Enter your account password'
                      }
                      placeholderTextColor={theme.textMuted}
                      secureTextEntry={disableMode === 'password'}
                      keyboardType={disableMode === 'totp' ? 'number-pad' : 'default'}
                      textContentType={disableMode === 'totp' ? 'oneTimeCode' : 'password'}
                      autoComplete={disableMode === 'totp' ? 'one-time-code' : 'current-password'}
                      maxLength={disableMode === 'totp' ? 6 : undefined}
                      autoCapitalize="none"
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.bgCanvas,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                  </GroupedRow>
                  <GroupedRow isLast>
                    <AppButton
                      label={disableMutation.isPending ? 'Disabling...' : 'Disable 2FA'}
                      variant="danger"
                      loading={disableMutation.isPending}
                      disabled={
                        disableMode === 'totp'
                          ? disableCredential.trim().length !== 6
                          : disableCredential.trim().length < 4
                      }
                      onPress={() => disableMutation.mutate()}
                    />
                  </GroupedRow>
                </GroupedSection>
              </>
            ) : null}
          </>
        )}
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 36, gap: 14 },
  flex: { flex: 1 },
  cardGap: { gap: 12 },
  rowGap: { flexDirection: 'row', gap: 10 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  qrFrame: {
    alignSelf: 'center',
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  qrImage: {
    width: 180,
    height: 180,
  },
  secretBox: {
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  codesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  codeChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  input: {
    minHeight: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
    marginTop: 6,
  },
});
