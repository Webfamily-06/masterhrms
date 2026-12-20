import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ApiError } from '@/services/api';
import {
  type ExternalCalendarProviderId,
  type ExternalCalendarProviderStatus,
  type ExternalCalendarSyncResult,
  type ExternalSyncConflictStrategy,
  hrmsApi,
} from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import {
  EXTERNAL_CALENDAR_PROVIDER_META,
  EXTERNAL_SYNC_CONFLICT_STRATEGIES,
  formatExternalSyncResultSummary,
  formatExternalSyncTimestamp,
  getExternalSyncProviderState,
  mapExternalSyncErrorMessage,
  validateIosCaldavConnectInput,
} from '@/utils/calendar-wave6-helpers';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

interface ExternalCalendarSyncSheetProps {
  visible: boolean;
  viewerTimeZone: string;
  onClose: () => void;
  onSynced?: (result: ExternalCalendarSyncResult) => void;
}

function getProviderSymbol(provider: ExternalCalendarProviderId): AppSymbolName {
  if (provider === 'google') return 'globe';
  if (provider === 'outlook') return 'envelope';
  return 'calendar';
}

export function ExternalCalendarSyncSheet({
  visible,
  viewerTimeZone,
  onClose,
  onSynced,
}: ExternalCalendarSyncSheetProps) {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const [conflictStrategy, setConflictStrategy] =
    useState<ExternalSyncConflictStrategy>('newest_wins');

  const [busyProvider, setBusyProvider] = useState<ExternalCalendarProviderId | null>(null);
  const [busyAction, setBusyAction] = useState<'connect' | 'sync' | 'disconnect' | null>(null);
  const [providerErrors, setProviderErrors] = useState<
    Partial<Record<ExternalCalendarProviderId, string>>
  >({});
  const [syncResults, setSyncResults] = useState<
    Partial<Record<ExternalCalendarProviderId, ExternalCalendarSyncResult>>
  >({});

  // iOS / Apple iCloud CalDAV credentials form state
  const [iosFormOpen, setIosFormOpen] = useState(false);
  const [appleId, setAppleId] = useState('');
  const [appSpecificPassword, setAppSpecificPassword] = useState('');
  const [caldavUrl, setCaldavUrl] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [iosFieldErrors, setIosFieldErrors] = useState<{
    appleId?: string;
    appSpecificPassword?: string;
    caldavUrl?: string;
  }>({});

  const providersQuery = useQuery<ExternalCalendarProviderStatus[]>({
    queryKey: ['calendar-external-sync-providers'],
    queryFn: () => hrmsApi.getExternalCalendarProviders(),
    enabled: visible,
    staleTime: 15_000,
    retry: 1,
  });

  // Re-check provider OAuth connection status automatically after returning from system browser
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void providersQuery.refetch();
      }
    });
    return () => sub.remove();
  }, [visible, providersQuery]);

  const selectedStrategyMeta = useMemo(
    () =>
      EXTERNAL_SYNC_CONFLICT_STRATEGIES.find((s) => s.value === conflictStrategy) ||
      EXTERNAL_SYNC_CONFLICT_STRATEGIES[0],
    [conflictStrategy]
  );

  const invalidateCalendarQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['calendar-external-sync-providers'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-composite-events'] }),
    ]);
  };

  const setErrorForProvider = (provider: ExternalCalendarProviderId, err: unknown) => {
    const msg =
      err instanceof ApiError
        ? mapExternalSyncErrorMessage({
            code: err.code,
            status: err.status,
            message: err.message,
          })
        : err instanceof Error
          ? err.message
          : 'Operation failed. Please try again.';
    setProviderErrors((prev) => ({ ...prev, [provider]: msg }));
  };

  const handleConnectOAuth = async (provider: 'google' | 'outlook') => {
    if (busyProvider) return;
    setProviderErrors((prev) => ({ ...prev, [provider]: undefined }));
    setBusyProvider(provider);
    setBusyAction('connect');
    try {
      const res = await hrmsApi.connectExternalCalendarOAuth(provider, {
        returnPath: '/apps/calendar',
      });
      const targetUrl = res.authUrl || res.authorizeUrl || '';
      if (!targetUrl) {
        throw new Error('Server did not return an OAuth authorization URL.');
      }

      if (Platform.OS === 'web') {
        await Linking.openURL(targetUrl);
      } else {
        try {
          await WebBrowser.openBrowserAsync(targetUrl);
        } catch {
          await Linking.openURL(targetUrl);
        }
      }

      await providersQuery.refetch();
    } catch (err) {
      void notifyError();
      setErrorForProvider(provider, err);
    } finally {
      setBusyProvider(null);
      setBusyAction(null);
    }
  };

  const handleConnectIosCaldav = async () => {
    if (busyProvider) return;
    setProviderErrors((prev) => ({ ...prev, ios: undefined }));
    const validation = validateIosCaldavConnectInput({
      appleId,
      appSpecificPassword,
      caldavUrl,
    });
    setIosFieldErrors(validation.errors);
    if (!validation.valid) {
      void notifyError();
      return;
    }

    setBusyProvider('ios');
    setBusyAction('connect');
    try {
      const res = await hrmsApi.connectIosCalendarCaldav({
        appleId: appleId.trim(),
        appSpecificPassword,
        caldavUrl: caldavUrl.trim() || undefined,
      });
      if (!res.connected) {
        throw new Error('iCloud CalDAV verification did not complete.');
      }
      await notifySuccess();
      setAppSpecificPassword('');
      setIosFormOpen(false);
      setIosFieldErrors({});
      await invalidateCalendarQueries();
    } catch (err) {
      void notifyError();
      setErrorForProvider('ios', err);
    } finally {
      setBusyProvider(null);
      setBusyAction(null);
    }
  };

  const handleSyncProvider = async (provider: ExternalCalendarProviderId) => {
    if (busyProvider) return;
    setProviderErrors((prev) => ({ ...prev, [provider]: undefined }));
    setBusyProvider(provider);
    setBusyAction('sync');
    try {
      const res = await hrmsApi.syncExternalCalendar(provider, { conflictStrategy });
      await notifySuccess();
      setSyncResults((prev) => ({ ...prev, [provider]: res }));
      await invalidateCalendarQueries();
      onSynced?.(res);
    } catch (err) {
      void notifyError();
      setErrorForProvider(provider, err);
    } finally {
      setBusyProvider(null);
      setBusyAction(null);
    }
  };

  const executeDisconnect = async (provider: ExternalCalendarProviderId) => {
    if (busyProvider) return;
    setProviderErrors((prev) => ({ ...prev, [provider]: undefined }));
    setBusyProvider(provider);
    setBusyAction('disconnect');
    try {
      await hrmsApi.disconnectExternalCalendar(provider);
      await notifySuccess();
      setSyncResults((prev) => ({ ...prev, [provider]: undefined }));
      await invalidateCalendarQueries();
    } catch (err) {
      void notifyError();
      setErrorForProvider(provider, err);
    } finally {
      setBusyProvider(null);
      setBusyAction(null);
    }
  };

  const confirmDisconnect = (provider: ExternalCalendarProviderId) => {
    const label = EXTERNAL_CALENDAR_PROVIDER_META[provider]?.name || provider;
    Alert.alert(
      `Disconnect ${label}?`,
      'Your existing MasterHRMS events will remain intact, but future changes will stop syncing until you reconnect.',
      [
        { text: 'Keep Connected', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: () => {
            void executeDisconnect(provider);
          },
        },
      ]
    );
  };

  const providers = providersQuery.data || [];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: theme.scrim }]}
          onPress={onClose}
        >
          <Pressable
            style={[
              styles.sheet,
              { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleRow}>
                <View style={[styles.headerIconBox, { backgroundColor: theme.bgBrandSoft }]}>
                  <AppSymbol
                    name="arrow.triangle.2.circlepath"
                    size={18}
                    color={theme.brandPrimary}
                  />
                </View>
                <View style={styles.flex1}>
                  <AppText variant="cardTitle">External Calendar Sync</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    Two-way sync for Google, Outlook, and Apple iCloud
                  </AppText>
                </View>
              </View>
              <Pressable
                onPress={() => {
                  void impactLight();
                  void providersQuery.refetch();
                }}
                accessibilityRole="button"
                accessibilityLabel="Refresh sync provider status"
                style={styles.iconActionBtn}
              >
                {providersQuery.isFetching ? (
                  <ActivityIndicator size="small" color={theme.brandPrimary} />
                ) : (
                  <AppSymbol name="arrow.clockwise" size={18} color={theme.textSecondary} />
                )}
              </Pressable>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close external calendar sync sheet"
                style={styles.iconActionBtn}
              >
                <AppSymbol name="xmark.circle.fill" size={24} color={theme.textMuted} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.scrollBody}
              contentContainerStyle={styles.scrollContent}
            >
              {/* Co-located Conflict Strategy Selector */}
              <AppCard padding={14} style={styles.strategyCard}>
                <AppText variant="bodySemiBold">Conflict Resolution Strategy</AppText>
                <View style={styles.strategyRow}>
                  {EXTERNAL_SYNC_CONFLICT_STRATEGIES.map((opt) => {
                    const active = conflictStrategy === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() => {
                          void impactLight();
                          setConflictStrategy(opt.value);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[
                          styles.strategyPill,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                            borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                          },
                        ]}
                      >
                        <AppText
                          variant="captionSemiBold"
                          color={active ? theme.textOnBrand : theme.textSecondary}
                          numberOfLines={1}
                        >
                          {opt.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
                <AppText variant="caption" color={theme.textSecondary}>
                  {selectedStrategyMeta.description}
                </AppText>
              </AppCard>

              {/* Provider Status Cards */}
              {providersQuery.isLoading ? (
                <ApprovalCardSkeleton count={3} />
              ) : providersQuery.isError ? (
                <ErrorState
                  message={
                    providersQuery.error instanceof Error
                      ? providersQuery.error.message
                      : 'Unable to load external calendar providers.'
                  }
                  onRetry={() => {
                    void providersQuery.refetch();
                  }}
                />
              ) : (
                <View style={styles.providerList}>
                  {providers.map((prov) => {
                    const uiState = getExternalSyncProviderState(prov);
                    const meta = EXTERNAL_CALENDAR_PROVIDER_META[prov.provider];
                    const isBusy = busyProvider === prov.provider;
                    const errText = providerErrors[prov.provider] || null;
                    const syncResult = syncResults[prov.provider] || null;
                    const formattedSync = syncResult
                      ? formatExternalSyncResultSummary(syncResult)
                      : null;

                    const iconBg =
                      uiState.tone === 'success'
                        ? theme.bgSuccessSoft
                        : uiState.tone === 'danger'
                          ? theme.bgDangerSoft
                          : uiState.tone === 'warning'
                            ? theme.bgWarningSoft
                            : uiState.tone === 'info'
                              ? theme.bgInfoSoft
                              : theme.bgSurfaceAlt;

                    const iconColor =
                      uiState.tone === 'success'
                        ? theme.success
                        : uiState.tone === 'danger'
                          ? theme.danger
                          : uiState.tone === 'warning'
                            ? theme.warning
                            : uiState.tone === 'info'
                              ? theme.accentInfo
                              : theme.textSecondary;

                    return (
                      <AppCard key={prov.provider} padding={14} style={styles.providerCard}>
                        <View style={styles.providerHeaderRow}>
                          <View style={[styles.providerIconTile, { backgroundColor: iconBg }]}>
                            <AppSymbol
                              name={getProviderSymbol(prov.provider)}
                              size={18}
                              color={iconColor}
                            />
                          </View>
                          <View style={styles.flex1}>
                            <AppText variant="bodySemiBold">{uiState.displayName}</AppText>
                            <AppText variant="caption" color={theme.textSecondary}>
                              {meta.protocolLabel}
                            </AppText>
                          </View>
                          <AppBadge label={uiState.badgeLabel} tone={uiState.tone} />
                        </View>

                        <AppText variant="caption" color={theme.textSecondary}>
                          {uiState.helperText}
                        </AppText>

                        {/* Connected metadata */}
                        {prov.connected ? (
                          <View style={[styles.metaStrip, { backgroundColor: theme.bgSurfaceAlt }]}>
                            <View style={styles.metaStripLine}>
                              <AppSymbol name="clock" size={14} color={theme.textSecondary} />
                              <AppText variant="caption" color={theme.textSecondary}>
                                Last sync: {formatExternalSyncTimestamp(prov.lastSyncAt, viewerTimeZone)}
                              </AppText>
                            </View>
                            {prov.calendarUrl ? (
                              <AppText
                                variant="micro"
                                color={theme.textSecondary}
                                numberOfLines={1}
                              >
                                CalDAV: {prov.calendarUrl}
                              </AppText>
                            ) : null}
                          </View>
                        ) : null}

                        {/* Server lastError (when not already rendered in helperText) */}
                        {prov.lastError && uiState.actionKind === 'sync' && prov.status !== 'error' ? (
                          <View style={[styles.noticeBanner, { backgroundColor: theme.bgWarningSoft }]}>
                            <AppSymbol
                              name="exclamationmark.triangle"
                              size={16}
                              color={theme.warning}
                            />
                            <AppText variant="caption" color={theme.warning} style={styles.flex1}>
                              {prov.lastError}
                            </AppText>
                          </View>
                        ) : null}

                        {/* Live error from Connect / Sync / Disconnect action */}
                        {errText ? (
                          <View style={[styles.noticeBanner, { backgroundColor: theme.bgDangerSoft }]}>
                            <AppSymbol
                              name="exclamationmark.triangle"
                              size={16}
                              color={theme.danger}
                            />
                            <AppText variant="captionSemiBold" color={theme.danger} style={styles.flex1}>
                              {errText}
                            </AppText>
                          </View>
                        ) : null}

                        {/* Real server sync summary */}
                        {syncResult && formattedSync ? (
                          <View
                            style={[
                              styles.syncSummaryBox,
                              {
                                backgroundColor: theme.bgSuccessSoft,
                                borderColor: theme.success,
                              },
                            ]}
                          >
                            <View style={styles.syncSummaryHead}>
                              <AppSymbol
                                name="checkmark.circle.fill"
                                size={16}
                                color={theme.success}
                                filled
                              />
                              <AppText variant="captionSemiBold" color={theme.success} style={styles.flex1}>
                                {formattedSync.headline}
                              </AppText>
                              <AppText variant="micro" color={theme.success}>
                                {formatExternalSyncTimestamp(syncResult.syncedAt, viewerTimeZone)}
                              </AppText>
                            </View>
                            <AppText variant="caption" color={theme.textPrimary}>
                              Pulled: {formattedSync.pulledDetail}
                            </AppText>
                            <AppText variant="caption" color={theme.textPrimary}>
                              Pushed: {formattedSync.pushedDetail}
                            </AppText>
                            <AppText variant="caption" color={theme.textSecondary}>
                              Conflicts resolved: {formattedSync.conflictsCount} ({selectedStrategyMeta.label})
                            </AppText>
                          </View>
                        ) : null}

                        {/* Honest Action Area */}
                        {uiState.actionKind === 'addon_required' ? (
                          <View style={[styles.noticeBanner, { backgroundColor: theme.bgSurfaceAlt }]}>
                            <AppSymbol name="lock" size={16} color={theme.textSecondary} />
                            <AppText variant="caption" color={theme.textSecondary} style={styles.flex1}>
                              Add-on Required: Ask a workspace administrator to activate{' '}
                              {prov.addonSlug || meta.addonSlug}.
                            </AppText>
                          </View>
                        ) : uiState.actionKind === 'unconfigured' ? (
                          <View style={[styles.noticeBanner, { backgroundColor: theme.bgWarningSoft }]}>
                            <AppSymbol name="wrench" size={16} color={theme.warning} />
                            <AppText variant="caption" color={theme.warning} style={styles.flex1}>
                              Provider Not Configured: Workspace OAuth credentials must be set up in Web Settings before connecting.
                            </AppText>
                          </View>
                        ) : prov.provider === 'ios' && uiState.canConnect && !uiState.canSync ? (
                          <View style={styles.iosConnectWrap}>
                            {!iosFormOpen ? (
                              <View style={styles.actionsRow}>
                                <AppButton
                                  label={
                                    uiState.actionKind === 'reconnect'
                                      ? 'Reconnect iCloud CalDAV'
                                      : 'Configure iCloud CalDAV'
                                  }
                                  variant="primary"
                                  onPress={() => {
                                    void impactLight();
                                    setIosFormOpen(true);
                                    if (prov.accountEmail && !appleId) {
                                      setAppleId(prov.accountEmail);
                                    }
                                    if (prov.calendarUrl && !caldavUrl) {
                                      setCaldavUrl(prov.calendarUrl);
                                    }
                                  }}
                                  style={styles.flex1}
                                />
                                {uiState.canDisconnect ? (
                                  <AppButton
                                    label={
                                      isBusy && busyAction === 'disconnect'
                                        ? 'Disconnecting...'
                                        : 'Disconnect'
                                    }
                                    variant="outline"
                                    loading={isBusy && busyAction === 'disconnect'}
                                    disabled={Boolean(busyProvider)}
                                    onPress={() => confirmDisconnect('ios')}
                                  />
                                ) : null}
                              </View>
                            ) : (
                              <View style={styles.iosFormFields}>
                                <View style={styles.fieldBlock}>
                                  <AppText variant="captionSemiBold" color={theme.textSecondary}>
                                    Apple ID *
                                  </AppText>
                                  <TextInput
                                    value={appleId}
                                    onChangeText={(txt) => {
                                      setAppleId(txt);
                                      if (iosFieldErrors.appleId) {
                                        setIosFieldErrors((p) => ({ ...p, appleId: undefined }));
                                      }
                                    }}
                                    placeholder="name@icloud.com"
                                    placeholderTextColor={theme.textMuted}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    keyboardType="email-address"
                                    style={[
                                      styles.input,
                                      {
                                        color: theme.textPrimary,
                                        backgroundColor: theme.bgSurfaceAlt,
                                        borderColor: iosFieldErrors.appleId
                                          ? theme.danger
                                          : theme.border,
                                      },
                                    ]}
                                  />
                                  {iosFieldErrors.appleId ? (
                                    <AppText variant="caption" color={theme.danger}>
                                      {iosFieldErrors.appleId}
                                    </AppText>
                                  ) : null}
                                </View>

                                <View style={styles.fieldBlock}>
                                  <AppText variant="captionSemiBold" color={theme.textSecondary}>
                                    App-Specific Password *
                                  </AppText>
                                  <View
                                    style={[
                                      styles.passwordWrap,
                                      {
                                        backgroundColor: theme.bgSurfaceAlt,
                                        borderColor: iosFieldErrors.appSpecificPassword
                                          ? theme.danger
                                          : theme.border,
                                      },
                                    ]}
                                  >
                                    <TextInput
                                      value={appSpecificPassword}
                                      onChangeText={(txt) => {
                                        setAppSpecificPassword(txt);
                                        if (iosFieldErrors.appSpecificPassword) {
                                          setIosFieldErrors((p) => ({
                                            ...p,
                                            appSpecificPassword: undefined,
                                          }));
                                        }
                                      }}
                                      placeholder="xxxx-xxxx-xxxx-xxxx"
                                      placeholderTextColor={theme.textMuted}
                                      secureTextEntry={!showPassword}
                                      autoCapitalize="none"
                                      autoCorrect={false}
                                      style={[styles.passwordInput, { color: theme.textPrimary }]}
                                    />
                                    <Pressable
                                      onPress={() => setShowPassword((v) => !v)}
                                      accessibilityRole="button"
                                      accessibilityLabel={
                                        showPassword ? 'Hide password' : 'Show password'
                                      }
                                      style={styles.eyeBtn}
                                    >
                                      <AppSymbol
                                        name={showPassword ? 'eye.slash' : 'eye'}
                                        size={18}
                                        color={theme.textSecondary}
                                      />
                                    </Pressable>
                                  </View>
                                  {iosFieldErrors.appSpecificPassword ? (
                                    <AppText variant="caption" color={theme.danger}>
                                      {iosFieldErrors.appSpecificPassword}
                                    </AppText>
                                  ) : null}
                                </View>

                                <View style={styles.fieldBlock}>
                                  <AppText variant="captionSemiBold" color={theme.textSecondary}>
                                    HTTPS CalDAV Server URL (Optional)
                                  </AppText>
                                  <TextInput
                                    value={caldavUrl}
                                    onChangeText={(txt) => {
                                      setCaldavUrl(txt);
                                      if (iosFieldErrors.caldavUrl) {
                                        setIosFieldErrors((p) => ({ ...p, caldavUrl: undefined }));
                                      }
                                    }}
                                    placeholder="https://caldav.icloud.com"
                                    placeholderTextColor={theme.textMuted}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    keyboardType="url"
                                    style={[
                                      styles.input,
                                      {
                                        color: theme.textPrimary,
                                        backgroundColor: theme.bgSurfaceAlt,
                                        borderColor: iosFieldErrors.caldavUrl
                                          ? theme.danger
                                          : theme.border,
                                      },
                                    ]}
                                  />
                                  {iosFieldErrors.caldavUrl ? (
                                    <AppText variant="caption" color={theme.danger}>
                                      {iosFieldErrors.caldavUrl}
                                    </AppText>
                                  ) : null}
                                </View>

                                <View style={styles.actionsRow}>
                                  <AppButton
                                    label="Cancel"
                                    variant="outline"
                                    disabled={isBusy}
                                    onPress={() => {
                                      setIosFormOpen(false);
                                      setIosFieldErrors({});
                                    }}
                                    style={styles.flex1}
                                  />
                                  <AppButton
                                    label={
                                      isBusy && busyAction === 'connect'
                                        ? 'Verifying...'
                                        : 'Connect iCloud'
                                    }
                                    variant="primary"
                                    loading={isBusy && busyAction === 'connect'}
                                    disabled={Boolean(busyProvider)}
                                    onPress={() => {
                                      void handleConnectIosCaldav();
                                    }}
                                    style={styles.flex1}
                                  />
                                </View>
                              </View>
                            )}
                          </View>
                        ) : (
                          <View style={styles.actionsRow}>
                            {uiState.canSync ? (
                              <AppButton
                                label={
                                  isBusy && busyAction === 'sync'
                                    ? 'Syncing...'
                                    : 'Sync Now'
                                }
                                variant="primary"
                                loading={isBusy && busyAction === 'sync'}
                                disabled={Boolean(busyProvider)}
                                icon={
                                  <AppSymbol
                                    name="arrow.triangle.2.circlepath"
                                    size={15}
                                    color={theme.textOnBrand}
                                  />
                                }
                                onPress={() => {
                                  void handleSyncProvider(prov.provider);
                                }}
                                style={styles.flex1}
                              />
                            ) : null}

                            {uiState.canConnect && prov.provider !== 'ios' ? (
                              <AppButton
                                label={
                                  isBusy && busyAction === 'connect'
                                    ? 'Opening...'
                                    : uiState.actionKind === 'reconnect'
                                      ? `Reconnect ${meta.shortName}`
                                      : `Connect ${meta.shortName}`
                                }
                                variant={uiState.canSync ? 'outline' : 'primary'}
                                loading={isBusy && busyAction === 'connect'}
                                disabled={Boolean(busyProvider)}
                                onPress={() => {
                                  void handleConnectOAuth(prov.provider as 'google' | 'outlook');
                                }}
                                style={styles.flex1}
                              />
                            ) : null}

                            {uiState.canDisconnect ? (
                              <AppButton
                                label={
                                  isBusy && busyAction === 'disconnect'
                                    ? 'Disconnecting...'
                                    : 'Disconnect'
                                }
                                variant="outline"
                                loading={isBusy && busyAction === 'disconnect'}
                                disabled={Boolean(busyProvider)}
                                onPress={() => confirmDisconnect(prov.provider)}
                              />
                            ) : null}
                          </View>
                        )}
                      </AppCard>
                    );
                  })}
                </View>
              )}
            </ScrollView>

            <View style={[styles.footerRow, { borderTopColor: theme.borderSubtle }]}>
              <AppButton label="Done" variant="outline" onPress={onClose} style={styles.flex1} />
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 12,
  },
  sheetTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActionBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    maxHeight: 520,
  },
  scrollContent: {
    gap: 16,
    paddingBottom: 8,
  },
  strategyCard: {
    gap: 10,
  },
  strategyRow: {
    flexDirection: 'row',
    gap: 8,
  },
  strategyPill: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  providerList: {
    gap: 14,
  },
  providerCard: {
    gap: 12,
  },
  providerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  providerIconTile: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaStrip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.md,
    gap: 4,
  },
  metaStripLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: Radius.md,
  },
  syncSummaryBox: {
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: 4,
  },
  syncSummaryHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iosConnectWrap: {
    gap: 10,
  },
  iosFormFields: {
    gap: 14,
  },
  fieldBlock: {
    gap: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    fontSize: 16,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingLeft: 12,
    minHeight: 44,
  },
  passwordInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 10,
  },
  eyeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 14,
    marginTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
