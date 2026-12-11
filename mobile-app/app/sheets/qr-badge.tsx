import React, { useState } from 'react';
import { Platform, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { SpringPressable, StaggerReveal } from '@/components/ui/motion-primitives';
import { OpenCoreAssetIcon } from '@/components/ui/opencore-asset-icon';
import { BrandGradientCard } from '@/components/ui/opencore-page-kit';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { BrandColors, CallSurfaceTokens, Radius } from '@/theme/tokens';
import { impactLight, notifySuccess } from '@/utils/haptics';
import { extractAvatarUrl } from '@/utils/media-url';

export default function QrBadgeSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const [showBack, setShowBack] = useState(false);

  const isDark = theme.mode === 'dark';
  const fullName = user?.fullName || user?.email || 'Employee';
  const empCode = user?.employeeCode || 'EMP-ACTIVE';
  const designation = user?.designation || 'Employee';
  const department = user?.department || 'General';
  const email = user?.email || '—';
  const phone = user?.phone || 'Not provided';
  const manager = user?.managerName || 'Assigned by HR';
  const avatarUrl = user?.avatarUrl ?? extractAvatarUrl(user);

  const gradientColors: readonly [string, string] = isDark
    ? [BrandColors.indigoSoftDark, BrandColors.violetSoftDark]
    : [BrandColors.indigo, BrandColors.indigoPressed];

  const handleShareCard = async () => {
    impactLight();
    try {
      await Share.share({
        title: `${fullName} · Employee ID Card`,
        message: [
          `${tenant.name} — Verified Digital Employee ID`,
          `Name: ${fullName}`,
          `Employee ID: ${empCode}`,
          `Role: ${designation} (${department})`,
          `Email: ${email}`,
          phone !== 'Not provided' ? `Phone: ${phone}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
      });
      void notifySuccess();
    } catch {
      // ignore cancelled share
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
        {/* Cloned Open Core Branded Digital ID Outer Gradient Shell */}
        <StaggerReveal index={0}>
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
                <OpenCoreAssetIcon
                  name="shield"
                  size={22}
                  containerSize={36}
                  backgroundColor={isDark ? theme.bgBrandSoft : CallSurfaceTokens.onDark}
                  radius={Radius.sm}
                />
                <View style={styles.flex}>
                  <AppText variant="h3" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                    {tenant.name}
                  </AppText>
                  <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted}>
                    EMPLOYEE ID CARD · {showBack ? 'BACK' : 'VERIFIED'}
                  </AppText>
                </View>
                <View style={styles.statusChip}>
                  <AppSymbol name="shield.checkmark" size={13} color={CallSurfaceTokens.onDark} weight="semibold" filled />
                  <AppText variant="micro" color={CallSurfaceTokens.onDark}>
                    ACTIVE
                  </AppText>
                </View>
              </View>
            </View>

            {/* Inner Elevated Surface Card (Cloned Open Core ID Card Body) */}
            <View
              style={[
                styles.innerCard,
                { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
              ]}
            >
              {!showBack ? (
                <View style={styles.frontBody}>
                  <View style={[styles.avatarRing, { borderColor: theme.brandPrimary }]}>
                    <TalentoAvatar name={fullName} avatarUrl={avatarUrl} size={92} />
                  </View>

                  <View style={styles.identityBlock}>
                    <AppText variant="h2" color={theme.textPrimary} style={styles.center}>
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

                  {/* Compact Verified Details */}
                  <View style={styles.detailStack}>
                    <View style={[styles.detailTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                      <OpenCoreAssetIcon name="profile" size={18} containerSize={32} backgroundColor={theme.bgInfoSoft} radius={Radius.sm} />
                      <View style={styles.flex}>
                        <AppText variant="micro" color={theme.textMuted}>EMPLOYEE ID</AppText>
                        <AppText variant="captionSemiBold" color={theme.textPrimary} selectable>{empCode}</AppText>
                      </View>
                    </View>
                    <View style={[styles.detailTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                      <OpenCoreAssetIcon name="info" size={18} containerSize={32} backgroundColor={theme.bgVioletSoft} radius={Radius.sm} />
                      <View style={styles.flex}>
                        <AppText variant="micro" color={theme.textMuted}>WORK EMAIL</AppText>
                        <AppText variant="captionSemiBold" color={theme.textPrimary} selectable numberOfLines={1}>{email}</AppText>
                      </View>
                    </View>
                  </View>

                  {/* Scannable QR Verification Block */}
                  <View
                    style={[
                      styles.qrBox,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                    ]}
                  >
                    <AppSymbol name="qrcode" size={118} color={theme.textPrimary} weight="regular" />
                  </View>
                  <AppText variant="micro" color={theme.textMuted} style={styles.center}>
                    Scan at office kiosk or security desk to verify employment
                  </AppText>
                </View>
              ) : (
                <View style={styles.backBody}>
                  <View style={[styles.detailTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                    <OpenCoreAssetIcon name="profile" size={18} containerSize={32} backgroundColor={theme.bgInfoSoft} radius={Radius.sm} />
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textMuted}>EMPLOYEE CODE</AppText>
                      <AppText variant="bodySemiBold" color={theme.textPrimary} selectable>{empCode}</AppText>
                    </View>
                  </View>
                  <View style={[styles.detailTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                    <OpenCoreAssetIcon name="info" size={18} containerSize={32} backgroundColor={theme.bgVioletSoft} radius={Radius.sm} />
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textMuted}>WORK EMAIL</AppText>
                      <AppText variant="captionSemiBold" color={theme.textPrimary} selectable>{email}</AppText>
                    </View>
                  </View>
                  <View style={[styles.detailTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                    <OpenCoreAssetIcon name="team" size={18} containerSize={32} backgroundColor={theme.bgSuccessSoft} radius={Radius.sm} />
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textMuted}>CONTACT PHONE</AppText>
                      <AppText variant="captionSemiBold" color={theme.textPrimary} selectable>{phone}</AppText>
                    </View>
                  </View>
                  <View style={[styles.detailTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                    <OpenCoreAssetIcon name="business_building" size={18} containerSize={32} backgroundColor={theme.bgWarningSoft} radius={Radius.sm} />
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textMuted}>DEPARTMENT & MANAGER</AppText>
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>{department} · {manager}</AppText>
                    </View>
                  </View>
                  <AppText variant="micro" color={theme.textSecondary} style={styles.disclaimer}>
                    This digital badge is issued by {tenant.name} via Master HRMS. If found or questioned, verify directly with HR.
                  </AppText>
                </View>
              )}
            </View>
          </BrandGradientCard>
        </StaggerReveal>

        <View style={styles.actionRow}>
          <SpringPressable
            onPress={() => {
              impactLight();
              setShowBack((prev) => !prev);
            }}
            pressScale={0.95}
            style={[styles.flipBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <AppSymbol name="arrow.triangle.2.circlepath" size={16} color={theme.brandPrimary} weight="semibold" />
            <AppText variant="captionSemiBold" color={theme.textPrimary}>
              {showBack ? 'View Front (QR)' : 'Flip to Back'}
            </AppText>
          </SpringPressable>
          <SpringPressable
            onPress={() => void handleShareCard()}
            pressScale={0.95}
            style={[styles.flipBtn, { backgroundColor: theme.bgBrandSoft, borderColor: theme.borderSubtle }]}
          >
            <OpenCoreAssetIcon name="share" size={16} />
            <AppText variant="captionSemiBold" color={theme.brandPrimary}>
              Share ID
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
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  outerCard: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    padding: 16,
    gap: 16,
  },
  brandHeader: {
    gap: 6,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  innerCard: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
  },
  frontBody: {
    alignItems: 'center',
    gap: 12,
  },
  avatarRing: {
    padding: 4,
    borderRadius: Radius.full,
    borderWidth: 3,
  },
  identityBlock: {
    alignItems: 'center',
    gap: 4,
  },
  deptPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.full,
    marginTop: 2,
  },
  detailStack: {
    width: '100%',
    gap: 8,
  },
  detailTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  backBody: {
    gap: 10,
  },
  disclaimer: {
    marginTop: 4,
    lineHeight: 17,
  },
  center: {
    textAlign: 'center',
  },
  qrBox: {
    width: 162,
    height: 162,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flipBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  doneBtn: {
    marginTop: 4,
  },
});
