import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { isAddonEnabled } from '@/utils/permissions';
import { isTenantAdminRoles } from '@/utils/roles';
import {
  detectListedProviderForManualConfig,
  EMAIL_PROVIDER_PRESETS,
  ORDERED_MAIL_PROVIDER_KEYS,
  resolveProviderPresetSettings,
  ZOHO_MAIL_REGIONS,
  type EmailProviderPresetKey,
  type ZohoRegionKey,
} from './email-provider-presets';

interface MailConnectModalProps {
  visible: boolean;
  onClose: () => void;
  initialPreset?: EmailProviderPresetKey;
  reconnectAccountId?: string | null;
  onConnected?: () => void;
}

const SECURITY_OPTIONS: Array<'SSL/TLS' | 'STARTTLS' | 'None'> = ['SSL/TLS', 'STARTTLS', 'None'];

export function MailConnectModal({
  visible,
  onClose,
  initialPreset = 'gmail',
  reconnectAccountId,
  onConnected,
}: MailConnectModalProps) {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const user = useAppStore((s) => s.user);
  const canPurchaseAddons = isTenantAdminRoles(user?.roles);

  const [selectedPreset, setSelectedPreset] = useState<EmailProviderPresetKey>(initialPreset);
  const [zohoRegion, setZohoRegion] = useState<ZohoRegionKey>('in');
  const [protocol, setProtocol] = useState<'IMAP' | 'POP3'>('IMAP');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [incomingHost, setIncomingHost] = useState('');
  const [incomingPort, setIncomingPort] = useState('993');
  const [incomingSecurity, setIncomingSecurity] = useState<'SSL/TLS' | 'STARTTLS' | 'None'>('SSL/TLS');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpSecurity, setSmtpSecurity] = useState<'SSL/TLS' | 'STARTTLS' | 'None'>('SSL/TLS');
  const [preBookedIcloud, setPreBookedIcloud] = useState(false);
  const [oauthWaiting, setOauthWaiting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const providersQuery = useQuery({
    queryKey: ['mail-oauth-providers'],
    queryFn: () => hrmsApi.getEmailOAuthProviders(),
    enabled: visible,
    staleTime: 30_000,
  });

  const icloudAvailability = providersQuery.data?.icloud as Record<string, unknown> | undefined;
  const icloudPublished = Boolean(icloudAvailability?.published);

  useEffect(() => {
    if (!visible) return;
    setSelectedPreset(initialPreset);
    setErrMsg(null);
    setPassword('');
    const meta = EMAIL_PROVIDER_PRESETS[initialPreset];
    const resolved = resolveProviderPresetSettings(initialPreset, {
      protocol: meta.incomingProtocol,
      zohoRegion,
    });
    setProtocol(resolved.incomingProtocol);
    setIncomingHost(resolved.incomingHost);
    setIncomingPort(String(resolved.incomingPort));
    setIncomingSecurity(resolved.incomingSecurity);
    setSmtpHost(resolved.smtpHost);
    setSmtpPort(String(resolved.smtpPort));
    setSmtpSecurity(resolved.smtpSecurity);
  }, [initialPreset, visible, zohoRegion]);

  const applyPreset = (key: EmailProviderPresetKey, nextProto?: 'IMAP' | 'POP3', nextRegion?: ZohoRegionKey) => {
    const meta = EMAIL_PROVIDER_PRESETS[key];
    const resolved = resolveProviderPresetSettings(key, {
      protocol: nextProto ?? meta.incomingProtocol,
      zohoRegion: nextRegion ?? zohoRegion,
    });
    setSelectedPreset(key);
    setProtocol(resolved.incomingProtocol);
    setIncomingHost(resolved.incomingHost);
    setIncomingPort(String(resolved.incomingPort));
    setIncomingSecurity(resolved.incomingSecurity);
    setSmtpHost(resolved.smtpHost);
    setSmtpPort(String(resolved.smtpPort));
    setSmtpSecurity(resolved.smtpSecurity);
    setErrMsg(null);
  };

  const presetMeta = EMAIL_PROVIDER_PRESETS[selectedPreset];
  const providerEntitled =
    !presetMeta.addonSlug ||
    isAddonEnabled(user, 'email-box') ||
    isAddonEnabled(user, presetMeta.addonSlug);

  const oauthMut = useMutation({
    mutationFn: async () => {
      if (!presetMeta.oauthProvider) throw new Error('OAuth is not configured for this provider.');
      const res = await hrmsApi.authorizeEmailOAuth(presetMeta.oauthProvider, {
        zohoRegion: selectedPreset === 'zoho' ? zohoRegion : undefined,
        reconnectAccountId: reconnectAccountId || undefined,
        oauthFlow: 'redirect',
      });
      const authUrl = res.authorizeUrl || res.url;
      if (!authUrl) throw new Error('Authorization URL was not returned by server.');
      setOauthWaiting(true);
      await WebBrowser.openBrowserAsync(authUrl);
      setOauthWaiting(false);
      await qc.invalidateQueries({ queryKey: ['email-accounts'] });
      await qc.invalidateQueries({ queryKey: ['mail-senders'] });
    },
    onSuccess: () => {
      void notifySuccess();
      onConnected?.();
      onClose();
    },
    onError: (err: unknown) => {
      setOauthWaiting(false);
      void notifyError();
      setErrMsg(err instanceof Error ? err.message : 'Unable to complete OAuth mailbox login.');
    },
  });

  const saveManualMut = useMutation({
    mutationFn: async () => {
      if (!email.trim() || !password.trim()) {
        throw new Error('Email address and password/app-password are required.');
      }
      if (!incomingHost.trim() || !smtpHost.trim()) {
        throw new Error('Incoming (IMAP/POP3) host and SMTP host are required.');
      }
      if (presetMeta.isManual) {
        const listed = detectListedProviderForManualConfig({
          email: email.trim(),
          incomingHost: incomingHost.trim(),
          smtpHost: smtpHost.trim(),
        });
        if (listed) {
          throw new Error(
            `${listed.title} cannot be added under generic ${protocol}. Please pick #${listed.orderNumber} ${listed.title} from the provider strip above.`
          );
        }
      }
      return hrmsApi.createEmailAccount({
        providerKey: selectedPreset,
        email: email.trim(),
        displayName: displayName.trim() || presetMeta.title,
        fromName: displayName.trim() || undefined,
        username: email.trim(),
        incomingProtocol: protocol,
        incomingHost: incomingHost.trim(),
        incomingPort: parseInt(incomingPort, 10) || (protocol === 'POP3' ? 995 : 993),
        incomingSecurity,
        incomingPassword: password,
        smtpHost: smtpHost.trim(),
        smtpPort: parseInt(smtpPort, 10) || 465,
        smtpSecurity,
        smtpUser: email.trim(),
        smtpPassword: password,
        isDefault: true,
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['email-accounts'] }),
        qc.invalidateQueries({ queryKey: ['mail-senders'] }),
      ]);
      onConnected?.();
      onClose();
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrMsg(err instanceof Error ? err.message : 'Unable to verify and connect mailbox.');
    },
  });

  const isLocked = !providerEntitled && !(selectedPreset === 'icloud' && !icloudPublished);
  const isIcloudComingSoon = selectedPreset === 'icloud' && !icloudPublished;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]} edges={['top', 'bottom']}>
        <View style={[styles.header, { backgroundColor: theme.bgSurface, borderBottomColor: theme.border }]}>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeBtn}>
            <AppSymbol name="xmark" size={18} color={theme.textPrimary} weight="semibold" />
          </Pressable>
          <View style={styles.headerText}>
            <AppText variant="cardTitle">Connect External Mailbox</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              All 10 ordered providers with OAuth & IMAP/POP3/SMTP
            </AppText>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.group}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>
              Select Provider (1–10)
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.providerStrip}>
              {ORDERED_MAIL_PROVIDER_KEYS.map((key) => {
                const item = EMAIL_PROVIDER_PRESETS[key];
                const active = selectedPreset === key;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => applyPreset(key)}
                    style={[
                      styles.providerChip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      style={styles.chipText}
                      color={active ? theme.textOnBrand : theme.textPrimary}
                    >
                      {item.orderNumber}. {item.title}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <AppCard padding={14} style={styles.card}>
            <View style={styles.cardTop}>
              <View style={styles.headerText}>
                <AppText variant="bodySemiBold" style={styles.text16}>
                  {presetMeta.orderNumber}. {presetMeta.title}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {presetMeta.subtitle}
                </AppText>
              </View>
              <AppBadge
                label={isIcloudComingSoon ? 'Coming Soon' : presetMeta.badge}
                tone={isIcloudComingSoon ? 'warning' : providerEntitled ? 'success' : 'neutral'}
              />
            </View>
            {presetMeta.permissionsRequested.map((p, idx) => (
              <AppText key={idx} variant="caption" color={theme.textSecondary}>
                • {p}
              </AppText>
            ))}
          </AppCard>

          {isIcloudComingSoon ? (
            <AppCard padding={16} style={styles.card}>
              <AppText variant="bodySemiBold" style={styles.text16}>
                iCloud Mail — Pre-Booking (Coming Soon)
              </AppText>
              <AppText variant="body" style={styles.text16} color={theme.textSecondary}>
                Live @icloud.com and @me.com sync activates automatically once published by Super Admin.
              </AppText>
              <AppButton
                label={preBookedIcloud ? 'Pre-Booked for Launch' : 'Pre-Book iCloud Mail'}
                variant={preBookedIcloud ? 'success' : 'primary'}
                onPress={() => {
                  void notifySuccess();
                  setPreBookedIcloud(true);
                }}
              />
            </AppCard>
          ) : isLocked ? (
            <AppCard padding={16} style={styles.card}>
              <AppText variant="bodySemiBold" style={styles.text16}>
                Add-on Required ({presetMeta.addonSlug})
              </AppText>
              <AppText variant="body" style={styles.text16} color={theme.textSecondary}>
                {canPurchaseAddons
                  ? 'Enable this Mail Add-on from your workspace Billing & Add-ons page to connect external accounts. Note: MasterHRMS Default Mail remains free for all business emails.'
                  : 'Ask your Workspace Admin to enable the Mail Integration add-on for external mailboxes. You can still send business emails using MasterHRMS Default Mail.'}
              </AppText>
            </AppCard>
          ) : (
            <>
              {selectedPreset === 'zoho' ? (
                <View style={styles.group}>
                  <AppText variant="captionSemiBold">Zoho Data Center Region</AppText>
                  <View style={styles.chipRow}>
                    {(Object.keys(ZOHO_MAIL_REGIONS) as ZohoRegionKey[]).map((rk) => {
                      const active = zohoRegion === rk;
                      return (
                        <Pressable
                          key={rk}
                          accessibilityRole="button"
                          onPress={() => {
                            setZohoRegion(rk);
                            applyPreset('zoho', protocol, rk);
                          }}
                          style={[
                            styles.smallChip,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textPrimary}>
                            {ZOHO_MAIL_REGIONS[rk].label}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {presetMeta.oauthProvider ? (
                <AppCard padding={14} style={styles.card}>
                  <AppText variant="bodySemiBold" style={styles.text16}>
                    One-Tap OAuth 2.0 (Recommended)
                  </AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    Opens secure {presetMeta.title} login in external browser and returns automatically.
                  </AppText>
                  <AppButton
                    label={oauthWaiting ? 'Waiting for browser verification...' : `Connect with ${presetMeta.title}`}
                    variant="primary"
                    loading={oauthMut.isPending || oauthWaiting}
                    onPress={() => oauthMut.mutate()}
                  />
                </AppCard>
              ) : null}

              <AppCard padding={14} style={styles.card}>
                <AppText variant="bodySemiBold" style={styles.text16}>
                  {presetMeta.oauthProvider ? 'Or Connect via IMAP / POP3 / SMTP' : 'Incoming & Outgoing Server Settings'}
                </AppText>

                {presetMeta.allowProtocolSwitch ? (
                  <View style={styles.chipRow}>
                    {(['IMAP', 'POP3'] as const).map((proto) => {
                      const active = protocol === proto;
                      return (
                        <Pressable
                          key={proto}
                          accessibilityRole="button"
                          onPress={() => applyPreset(selectedPreset, proto)}
                          style={[
                            styles.smallChip,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textPrimary}>
                            {proto}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                <View style={styles.fieldBlock}>
                  <AppText variant="captionSemiBold">Email Address *</AppText>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@company.com"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>

                <View style={styles.fieldBlock}>
                  <AppText variant="captionSemiBold">Display Name</AppText>
                  <TextInput
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder={presetMeta.title}
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>

                <View style={styles.fieldBlock}>
                  <AppText variant="captionSemiBold">{presetMeta.passwordLabel} *</AppText>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    placeholder={presetMeta.passwordHint}
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="none"
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>

                <View style={styles.row}>
                  <View style={[styles.fieldBlock, styles.flex2]}>
                    <AppText variant="captionSemiBold">{protocol} Host</AppText>
                    <TextInput
                      value={incomingHost}
                      onChangeText={setIncomingHost}
                      placeholder={protocol === 'POP3' ? 'pop.domain.com' : 'imap.domain.com'}
                      placeholderTextColor={theme.textMuted}
                      autoCapitalize="none"
                      style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                    />
                  </View>
                  <View style={[styles.fieldBlock, styles.flex1]}>
                    <AppText variant="captionSemiBold">Port</AppText>
                    <TextInput
                      value={incomingPort}
                      onChangeText={setIncomingPort}
                      keyboardType="number-pad"
                      style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                    />
                  </View>
                </View>

                <View style={styles.chipRow}>
                  {SECURITY_OPTIONS.map((sec) => {
                    const active = incomingSecurity === sec;
                    return (
                      <Pressable
                        key={`in-${sec}`}
                        accessibilityRole="button"
                        onPress={() => setIncomingSecurity(sec)}
                        style={[
                          styles.smallChip,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textPrimary}>
                          In: {sec}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.row}>
                  <View style={[styles.fieldBlock, styles.flex2]}>
                    <AppText variant="captionSemiBold">SMTP Host</AppText>
                    <TextInput
                      value={smtpHost}
                      onChangeText={setSmtpHost}
                      placeholder="smtp.domain.com"
                      placeholderTextColor={theme.textMuted}
                      autoCapitalize="none"
                      style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                    />
                  </View>
                  <View style={[styles.fieldBlock, styles.flex1]}>
                    <AppText variant="captionSemiBold">Port</AppText>
                    <TextInput
                      value={smtpPort}
                      onChangeText={setSmtpPort}
                      keyboardType="number-pad"
                      style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                    />
                  </View>
                </View>

                <View style={styles.chipRow}>
                  {SECURITY_OPTIONS.map((sec) => {
                    const active = smtpSecurity === sec;
                    return (
                      <Pressable
                        key={`out-${sec}`}
                        accessibilityRole="button"
                        onPress={() => setSmtpSecurity(sec)}
                        style={[
                          styles.smallChip,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textPrimary}>
                          SMTP: {sec}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                {errMsg ? <AppBadge label={errMsg} tone="danger" /> : null}

                <AppButton
                  label={`Verify & Connect (${protocol})`}
                  variant="primary"
                  loading={saveManualMut.isPending}
                  onPress={() => saveManualMut.mutate()}
                />
              </AppCard>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  group: { gap: 8 },
  providerStrip: { gap: 8, paddingVertical: 4 },
  providerChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 16 },
  text16: { fontSize: 16 },
  card: { gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  smallChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldBlock: { gap: 6 },
  row: { flexDirection: 'row', gap: 10 },
  flex2: { flex: 2 },
  flex1: { flex: 1 },
  input: {
    minHeight: 48,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
});
