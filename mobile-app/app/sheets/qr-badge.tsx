import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Stack, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { BrandLogo } from '@/components/ui/brand-logo';
import { PdfFileIcon } from '@/components/ui/file-type-icon';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { SpringPressable, StaggerReveal } from '@/components/ui/motion-primitives';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { BrandGradientCard } from '@/components/ui/masterhrms-page-kit';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { BrandColors, CallSurfaceTokens, Radius } from '@/theme/tokens';
import { downloadAuthenticatedFile, downloadAuthenticatedPdf } from '@/utils/file-download';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { extractAvatarUrl, resolveMediaUrl } from '@/utils/media-url';

export default function QrBadgeSheet() {
  const theme = useAppTheme();
  const { width, height } = useWindowDimensions();
  const isCompact = width < 390 || height < 800;
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);

  const [showBack, setShowBack] = useState(false);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
  const [busyAction, setBusyAction] = useState<'apple' | 'google' | 'pdf' | 'vcf' | null>(null);
  const [walletNotice, setWalletNotice] = useState<{
    tone: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const digitalIdQuery = useQuery({
    queryKey: ['ess-digital-id'],
    queryFn: () => hrmsApi.getMyDigitalId(),
    staleTime: 60_000,
  });

  const liveCard = digitalIdQuery.data?.card;
  const isDark = theme.mode === 'dark';
  const fullName = liveCard?.fullName || user?.fullName || user?.email || 'Employee';
  const empCode = liveCard?.employeeCode || user?.employeeCode || 'EMP-ACTIVE';
  const designation = liveCard?.designation || user?.designation || 'Employee';
  const department = liveCard?.department || user?.department || 'General';
  const email = liveCard?.email || user?.email || '—';
  const phone = liveCard?.phone || user?.phone || 'Not provided';
  const manager = liveCard?.managerName || user?.managerName || 'Assigned by HR';
  const companyName = liveCard?.tenantName || tenant.name || 'Master HRMS';
  const companyLogoUri = resolveMediaUrl(liveCard?.tenantLogoUrl || tenant.logoUrl || null);
  const avatarUrl = liveCard?.avatarUrl ?? user?.avatarUrl ?? extractAvatarUrl(user);

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [companyLogoUri]);
  const qrDataUrl = digitalIdQuery.data?.qrDataUrl || null;
  const verificationUrl = digitalIdQuery.data?.verificationUrl || null;

  const appleWallet = digitalIdQuery.data?.appleWallet;
  const googleWallet = digitalIdQuery.data?.googleWallet;
  const fallbackExports = digitalIdQuery.data?.fallbackExports;

  const gradientColors: readonly [string, string] = isDark
    ? [BrandColors.indigoSoftDark, BrandColors.violetSoftDark]
    : [BrandColors.indigo, BrandColors.indigoPressed];

  const handleShareCard = async () => {
    impactLight();
    try {
      await Share.share({
        title: `${fullName} · Employee ID Card`,
        message: [
          `${companyName} — Verified Digital Employee ID`,
          `Name: ${fullName}`,
          `Employee ID: ${empCode}`,
          `Role: ${designation} (${department})`,
          `Email: ${email}`,
          phone !== 'Not provided' ? `Phone: ${phone}` : null,
          verificationUrl ? `Verify Badge: ${verificationUrl}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
      });
      void notifySuccess();
    } catch {
      // ignore cancelled share
    }
  };

  const handleAddToAppleWallet = async () => {
    impactLight();
    setWalletNotice(null);
    setBusyAction('apple');
    try {
      if (appleWallet?.configured) {
        const res = await downloadAuthenticatedFile(
          appleWallet.downloadPath,
          `MasterHRMS-ID-${empCode}.pkpass`,
          { mimeType: 'application/vnd.apple.pkpass', uti: 'com.apple.pkpass' }
        );
        if (res.ok) {
          void notifySuccess();
          setWalletNotice({
            tone: 'success',
            text: `Apple Wallet pass (${res.fileName}) ready — open it on iPhone to add to Apple Wallet.`,
          });
        } else {
          void notifyError();
          setWalletNotice({ tone: 'error', text: res.error || 'Could not generate Apple Wallet pass.' });
        }
        return;
      }

      // Apple PassKit signing certs not yet uploaded on server -> export universal Wallet ID PDF immediately + show clear status
      const pdfPath = fallbackExports?.walletCardPdfPath || '/api/v1/me/digital-id/card.pdf';
      const pdfRes = await downloadAuthenticatedPdf(pdfPath, `MasterHRMS-ID-${empCode}.pdf`);
      if (pdfRes.ok) {
        void notifySuccess();
        setWalletNotice({
          tone: 'info',
          text: 'Saved Wallet ID Card PDF. Configure Apple PassKit certificates in Super Admin → Integrations to enable native .pkpass.',
        });
      } else {
        void notifyError();
        setWalletNotice({
          tone: 'error',
          text: 'Apple Wallet PassKit certificates are not configured in Super Admin → Integrations yet.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddToGoogleWallet = async () => {
    impactLight();
    setWalletNotice(null);
    setBusyAction('google');
    try {
      if (googleWallet?.configured && googleWallet.saveUrl) {
        await Linking.openURL(googleWallet.saveUrl);
        void notifySuccess();
        setWalletNotice({
          tone: 'success',
          text: 'Opened Google Wallet save flow for your verified employee pass.',
        });
        return;
      }

      // Google Wallet Issuer Service Account not yet uploaded -> export universal Wallet ID PDF immediately + show clear status
      const pdfPath = fallbackExports?.walletCardPdfPath || '/api/v1/me/digital-id/card.pdf';
      const pdfRes = await downloadAuthenticatedPdf(pdfPath, `MasterHRMS-ID-${empCode}.pdf`);
      if (pdfRes.ok) {
        void notifySuccess();
        setWalletNotice({
          tone: 'info',
          text: 'Saved Wallet ID Card PDF. Configure Google Wallet Issuer ID & key in Super Admin → Integrations to enable 1-tap Wallet save.',
        });
      } else {
        void notifyError();
        setWalletNotice({
          tone: 'error',
          text: 'Google Wallet credentials are not configured in Super Admin → Integrations yet.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveWalletPdf = async () => {
    impactLight();
    setWalletNotice(null);
    setBusyAction('pdf');
    try {
      const pdfPath = fallbackExports?.walletCardPdfPath || '/api/v1/me/digital-id/card.pdf';
      const res = await downloadAuthenticatedPdf(pdfPath, `MasterHRMS-ID-${empCode}.pdf`);
      if (res.ok) {
        void notifySuccess();
        setWalletNotice({ tone: 'success', text: `Saved ${res.fileName} (Front & Back) with employee photo & QR code.` });
      } else {
        void notifyError();
        setWalletNotice({ tone: 'error', text: res.error || 'Unable to export ID card PDF.' });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveVCard = async () => {
    impactLight();
    setWalletNotice(null);
    setBusyAction('vcf');
    try {
      const vcfPath = fallbackExports?.vcardPath || '/api/v1/me/digital-id/vcard.vcf';
      const res = await downloadAuthenticatedFile(vcfPath, `MasterHRMS-${empCode}.vcf`, {
        mimeType: 'text/vcard',
        uti: 'public.vcard',
      });
      if (res.ok) {
        void notifySuccess();
        setWalletNotice({ tone: 'success', text: `Exported ${res.fileName} — import into iOS or Android Contacts.` });
      } else {
        void notifyError();
        setWalletNotice({ tone: 'error', text: res.error || 'Unable to export Contact Card.' });
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <View
      style={[
        styles.root,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: 'Digital Employee ID' }} />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'close',
            icon: 'xmark',
            accessibilityLabel: 'Close badge',
            onPress: () => router.back(),
          },
        ]}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'share',
            icon: 'square.and.arrow.up',
            accessibilityLabel: 'Share Employee ID',
            onPress: () => void handleShareCard(),
          },
        ]}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Cloned MasterHRMS Branded Digital ID Outer Gradient Shell (swipe left/right to flip Front ↔ Back) */}
        <StaggerReveal index={0}>
          <SwipeTabView
            tabs={['front', 'back'] as const}
            value={showBack ? 'back' : 'front'}
            onChange={(side) => setShowBack(side === 'back')}
          >
          <BrandGradientCard
            colors={gradientColors}
            style={[
              styles.outerCard,
              isDark ? { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border } : null,
            ]}
          >
            {/* Company Branding Header */}
            <View style={styles.brandHeader}>
              <View style={styles.brandRow}>
                <View
                  style={[
                    styles.companyLogoBadge,
                    { backgroundColor: CallSurfaceTokens.onDark },
                  ]}
                >
                  {companyLogoUri && !logoLoadFailed ? (
                    <Image
                      source={{ uri: companyLogoUri }}
                      contentFit="contain"
                      style={styles.companyLogoImg}
                      onError={() => setLogoLoadFailed(true)}
                      accessibilityLabel={`${companyName} logo`}
                    />
                  ) : (
                    <BrandLogo size={28} />
                  )}
                </View>
                <View style={styles.flex}>
                  <AppText variant="cardTitle" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                    {companyName}
                  </AppText>
                  <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted} numberOfLines={1}>
                    EMPLOYEE ID CARD · {showBack ? 'BACK' : 'VERIFIED'}
                  </AppText>
                </View>
                <View style={styles.statusChip}>
                  <AppSymbol name="shield.checkmark" size={12} color={CallSurfaceTokens.onDark} weight="semibold" filled />
                  <AppText variant="micro" color={CallSurfaceTokens.onDark}>
                    {String(liveCard?.status || 'ACTIVE').toUpperCase()}
                  </AppText>
                </View>
              </View>
            </View>

            {/* Inner Elevated Surface Card */}
            <View
              style={[
                styles.innerCard,
                { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
              ]}
            >
              {!showBack ? (
                <View style={styles.frontBody}>
                  <View style={[styles.avatarRing, { borderColor: theme.brandPrimary }]}>
                    <TalentoAvatar name={fullName} avatarUrl={avatarUrl} size={isCompact ? 64 : 76} />
                  </View>

                  <View style={styles.identityBlock}>
                    <AppText variant={isCompact ? 'h3' : 'h2'} color={theme.textPrimary} style={styles.center}>
                      {fullName}
                    </AppText>
                    <AppText variant="captionSemiBold" color={theme.brandPrimary} style={styles.center}>
                      {designation}
                    </AppText>
                    <View style={[styles.deptPill, { backgroundColor: theme.bgBrandSoft }]}>
                      <AppText variant="micro" color={theme.brandPrimary} selectable>
                        {empCode} · {department}
                      </AppText>
                    </View>
                  </View>

                  {/* Real Scannable Cryptographic Verification QR Code */}
                  <View
                    style={[
                      styles.qrBox,
                      isCompact ? styles.qrBoxCompact : null,
                      { backgroundColor: CallSurfaceTokens.onDark, borderColor: theme.border },
                    ]}
                  >
                    {digitalIdQuery.isLoading ? (
                      <ActivityIndicator color={theme.brandPrimary} />
                    ) : qrDataUrl ? (
                      <Image
                        source={{ uri: qrDataUrl }}
                        contentFit="contain"
                        style={isCompact ? styles.qrImgCompact : styles.qrImg}
                      />
                    ) : (
                      <AppSymbol name="qrcode" size={isCompact ? 92 : 108} color={theme.textPrimary} weight="regular" />
                    )}
                  </View>
                  <AppText variant="micro" color={theme.textMuted} style={styles.center}>
                    Scan to verify active employment · Wallet pass ready
                  </AppText>
                </View>
              ) : (
                <View style={styles.backBody}>
                  <View style={[styles.detailTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                    <MasterHrmsAssetIcon name="profile" size={16} containerSize={30} backgroundColor={theme.bgInfoSoft} radius={Radius.sm} />
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textMuted}>EMPLOYEE CODE</AppText>
                      <AppText variant="captionSemiBold" color={theme.textPrimary} selectable>{empCode}</AppText>
                    </View>
                  </View>
                  <View style={[styles.detailTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                    <MasterHrmsAssetIcon name="info" size={16} containerSize={30} backgroundColor={theme.bgVioletSoft} radius={Radius.sm} />
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textMuted}>WORK EMAIL</AppText>
                      <AppText variant="captionSemiBold" color={theme.textPrimary} selectable numberOfLines={1}>{email}</AppText>
                    </View>
                  </View>
                  <View style={[styles.detailTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                    <MasterHrmsAssetIcon name="team" size={16} containerSize={30} backgroundColor={theme.bgSuccessSoft} radius={Radius.sm} />
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textMuted}>CONTACT PHONE</AppText>
                      <AppText variant="captionSemiBold" color={theme.textPrimary} selectable>{phone}</AppText>
                    </View>
                  </View>
                  <View style={[styles.detailTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                    <MasterHrmsAssetIcon name="business_building" size={16} containerSize={30} backgroundColor={theme.bgWarningSoft} radius={Radius.sm} />
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textMuted}>DEPARTMENT & MANAGER</AppText>
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>{department} · {manager}</AppText>
                    </View>
                  </View>
                  <AppText variant="micro" color={theme.textSecondary} style={styles.disclaimer}>
                    This digital badge is issued by {companyName} via Master HRMS. Scan the QR on front to verify live status.
                  </AppText>
                </View>
              )}
            </View>
          </BrandGradientCard>
          </SwipeTabView>
        </StaggerReveal>

        {/* Official Apple Wallet & Google Wallet Save Actions */}
        <View style={styles.walletSection}>
          <View style={styles.walletTitleRow}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>
              ADD TO DEVICE WALLET
            </AppText>
            <AppText variant="micro" color={theme.textMuted}>
              {appleWallet?.configured || googleWallet?.configured ? 'PassKit / JWT Ready' : 'Pass + PDF Ready'}
            </AppText>
          </View>

          <View style={styles.actionRow}>
            <SpringPressable
              testID="digital-id-apple-wallet"
              accessibilityRole="button"
              accessibilityLabel="Add to Apple Wallet"
              disabled={busyAction !== null}
              onPress={() => void handleAddToAppleWallet()}
              pressScale={0.95}
              style={[
                styles.walletBtn,
                { backgroundColor: CallSurfaceTokens.stageBg, borderColor: theme.border },
              ]}
            >
              {busyAction === 'apple' ? (
                <ActivityIndicator size="small" color={CallSurfaceTokens.onDark} />
              ) : (
                <AppSymbol name="wallet" size={16} color={CallSurfaceTokens.onDark} weight="semibold" filled />
              )}
              <View style={styles.walletBtnText}>
                <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted} numberOfLines={1}>
                  Add to
                </AppText>
                <AppText variant="captionSemiBold" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                  Apple Wallet
                </AppText>
              </View>
            </SpringPressable>

            <SpringPressable
              testID="digital-id-google-wallet"
              accessibilityRole="button"
              accessibilityLabel="Add to Google Wallet"
              disabled={busyAction !== null}
              onPress={() => void handleAddToGoogleWallet()}
              pressScale={0.95}
              style={[
                styles.walletBtn,
                { backgroundColor: CallSurfaceTokens.stageBg, borderColor: theme.border },
              ]}
            >
              {busyAction === 'google' ? (
                <ActivityIndicator size="small" color={CallSurfaceTokens.onDark} />
              ) : (
                <AppSymbol name="creditcard" size={16} color={CallSurfaceTokens.onDark} weight="semibold" filled />
              )}
              <View style={styles.walletBtnText}>
                <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted} numberOfLines={1}>
                  Add to
                </AppText>
                <AppText variant="captionSemiBold" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                  Google Wallet
                </AppText>
              </View>
            </SpringPressable>
          </View>

          {walletNotice ? (
            <View
              style={[
                styles.noticeBox,
                {
                  backgroundColor:
                    walletNotice.tone === 'success'
                      ? theme.bgSuccessSoft
                      : walletNotice.tone === 'error'
                        ? theme.bgDangerSoft
                        : theme.bgInfoSoft,
                  borderColor:
                    walletNotice.tone === 'success'
                      ? theme.success
                      : walletNotice.tone === 'error'
                        ? theme.danger
                        : theme.accentInfo,
                },
              ]}
            >
              <AppText
                variant="micro"
                color={
                  walletNotice.tone === 'success'
                    ? theme.success
                    : walletNotice.tone === 'error'
                      ? theme.danger
                      : theme.accentInfo
                }
              >
                {walletNotice.text}
              </AppText>
            </View>
          ) : null}
        </View>

        {/* Secondary Actions: Flip, Share, Wallet PDF & Contact Card (.vcf) */}
        <View style={styles.actionRow}>
          <SpringPressable
            onPress={() => {
              impactLight();
              setShowBack((prev) => !prev);
            }}
            pressScale={0.95}
            style={[styles.flipBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <AppSymbol name="arrow.triangle.2.circlepath" size={15} color={theme.brandPrimary} weight="semibold" />
            <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
              {showBack ? 'Front QR' : 'Flip Back'}
            </AppText>
          </SpringPressable>
          <SpringPressable
            disabled={busyAction !== null}
            onPress={() => void handleSaveWalletPdf()}
            pressScale={0.95}
            style={[styles.flipBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <PdfFileIcon size={16} />
            <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
              {busyAction === 'pdf' ? 'Saving...' : 'ID PDF'}
            </AppText>
          </SpringPressable>
          <SpringPressable
            disabled={busyAction !== null}
            onPress={() => void handleSaveVCard()}
            pressScale={0.95}
            style={[styles.flipBtn, { backgroundColor: theme.bgBrandSoft, borderColor: theme.borderSubtle }]}
          >
            <MasterHrmsAssetIcon name="share" size={15} />
            <AppText variant="captionSemiBold" color={theme.brandPrimary} numberOfLines={1}>
              {busyAction === 'vcf' ? 'Saving...' : 'vCard'}
            </AppText>
          </SpringPressable>
        </View>

        {Platform.OS === 'web' ? (
          <AppButton
            label="Done"
            variant="primary"
            onPress={() => router.back()}
            style={styles.doneBtn}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  content: {
    padding: 14,
    paddingBottom: 28,
    gap: 12,
  },
  outerCard: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    padding: 13,
    gap: 11,
  },
  brandHeader: {
    gap: 4,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  companyLogoBadge: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
    overflow: 'hidden',
  },
  companyLogoImg: {
    width: 30,
    height: 30,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    flexShrink: 0,
  },
  innerCard: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 13,
  },
  frontBody: {
    alignItems: 'center',
    gap: 8,
  },
  avatarRing: {
    padding: 3,
    borderRadius: Radius.full,
    borderWidth: 2.5,
  },
  identityBlock: {
    alignItems: 'center',
    gap: 2,
  },
  deptPill: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: Radius.full,
    marginTop: 2,
  },
  detailTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 9,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  backBody: {
    gap: 8,
  },
  disclaimer: {
    marginTop: 4,
    lineHeight: 16,
  },
  center: {
    textAlign: 'center',
  },
  qrBox: {
    width: 138,
    height: 138,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    overflow: 'hidden',
  },
  qrBoxCompact: {
    width: 122,
    height: 122,
  },
  qrImg: {
    width: 124,
    height: 124,
  },
  qrImgCompact: {
    width: 110,
    height: 110,
  },
  walletSection: {
    gap: 8,
  },
  walletTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  walletBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    minHeight: 48,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  walletBtnText: {
    minWidth: 0,
  },
  noticeBox: {
    padding: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  flipBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  doneBtn: {
    marginTop: 2,
  },
});
