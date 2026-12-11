import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifySuccess } from '@/utils/haptics';
import { extractAvatarUrl } from '@/utils/media-url';

export default function QrBadgeSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const [showBack, setShowBack] = useState(false);

  const fullName = user?.fullName || user?.email || 'Employee';
  const empCode = user?.employeeCode || 'EMP-ACTIVE';
  const designation = user?.designation || 'Employee';
  const department = user?.department || 'General';
  const email = user?.email || '—';
  const phone = user?.phone || 'Not provided';
  const manager = user?.managerName || 'Assigned by HR';
  const avatarUrl = user?.avatarUrl ?? extractAvatarUrl(user);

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
      >
        <AppCard padding={20} style={styles.idCard}>
          <View style={styles.cardHeader}>
            <View style={[styles.brandPill, { backgroundColor: theme.bgBrandSoft }]}>
              <AppSymbol name="shield.checkmark" size={14} color={theme.brandPrimary} weight="semibold" filled />
              <AppText variant="micro" color={theme.brandPrimary} numberOfLines={1}>
                {tenant.name.toUpperCase()}
              </AppText>
            </View>
            <AppBadge label={showBack ? 'BACK' : 'VERIFIED'} tone={showBack ? 'info' : 'success'} />
          </View>

          {!showBack ? (
            <View style={styles.frontBody}>
              <TalentoAvatar name={fullName} avatarUrl={avatarUrl} size={78} />
              <View style={styles.identityBlock}>
                <AppText variant="h2" style={styles.center}>
                  {fullName}
                </AppText>
                <AppText variant="captionSemiBold" color={theme.brandPrimary} style={styles.center}>
                  {designation}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary} selectable style={styles.center}>
                  {empCode} · {department}
                </AppText>
              </View>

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
              <View style={styles.detailRow}>
                <AppText variant="micro" color={theme.textMuted}>EMPLOYEE CODE</AppText>
                <AppText variant="bodySemiBold" selectable>{empCode}</AppText>
              </View>
              <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />
              <View style={styles.detailRow}>
                <AppText variant="micro" color={theme.textMuted}>WORK EMAIL</AppText>
                <AppText variant="captionSemiBold" selectable>{email}</AppText>
              </View>
              <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />
              <View style={styles.detailRow}>
                <AppText variant="micro" color={theme.textMuted}>CONTACT PHONE</AppText>
                <AppText variant="captionSemiBold" selectable>{phone}</AppText>
              </View>
              <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />
              <View style={styles.detailRow}>
                <AppText variant="micro" color={theme.textMuted}>DEPARTMENT & MANAGER</AppText>
                <AppText variant="captionSemiBold">{department} · {manager}</AppText>
              </View>
              <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />
              <AppText variant="micro" color={theme.textSecondary}>
                This digital badge is issued by {tenant.name} via Master HRMS. If found or questioned, verify directly with HR.
              </AppText>
            </View>
          )}
        </AppCard>

        <View style={styles.actionRow}>
          <Pressable
            onPress={() => {
              impactLight();
              setShowBack((prev) => !prev);
            }}
            style={[styles.flipBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <AppSymbol name="arrow.triangle.2.circlepath" size={16} color={theme.brandPrimary} weight="semibold" />
            <AppText variant="captionSemiBold" color={theme.textPrimary}>
              {showBack ? 'View Front (QR)' : 'Flip to Back Details'}
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => void handleShareCard()}
            style={[styles.flipBtn, { backgroundColor: theme.bgBrandSoft, borderColor: theme.borderSubtle }]}
          >
            <AppSymbol name="square.and.arrow.up" size={16} color={theme.brandPrimary} weight="semibold" />
            <AppText variant="captionSemiBold" color={theme.brandPrimary}>
              Share ID
            </AppText>
          </Pressable>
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
  root: {
    flex: 1,
  },
  content: {
    padding: 18,
    gap: 14,
  },
  idCard: {
    width: '100%',
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    gap: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    maxWidth: '72%',
  },
  frontBody: {
    alignItems: 'center',
    gap: 12,
  },
  identityBlock: {
    alignItems: 'center',
    gap: 3,
  },
  backBody: {
    gap: 10,
    paddingVertical: 6,
  },
  detailRow: {
    gap: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  center: {
    textAlign: 'center',
  },
  qrBox: {
    width: 172,
    height: 172,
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
    paddingVertical: 12,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  doneBtn: {
    width: '100%',
  },
});
