import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, type ConferencingProviderSummary } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { getConferencingReadinessDisplay } from '@/utils/calendar-wave6-helpers';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { isAddonEnabled } from '@/utils/permissions';
import { isTenantAdminRoles } from '@/utils/roles';

export type MeetingProviderId = 'zoom' | 'zoho_meeting' | 'microsoft_teams' | 'google_meet';

export interface MobileMeetingControlsState {
  waitingRoom: boolean;
  hostVideo: boolean;
  participantVideo: boolean;
  muteOnEntry: boolean;
  autoRecording: 'none' | 'local' | 'cloud';
  passcodeProtected: boolean;
  customPasscode: string;
}

export const DEFAULT_MOBILE_MEETING_CONTROLS: MobileMeetingControlsState = {
  waitingRoom: true,
  hostVideo: true,
  participantVideo: true,
  muteOnEntry: false,
  autoRecording: 'none',
  passcodeProtected: true,
  customPasscode: '',
};

interface ProviderCatalogItem {
  conferencingId: MeetingProviderId;
  oauthId: string;
  addonSlug: string;
  name: string;
  supportsPasscode: boolean;
}

const CORE_FOUR_PROVIDERS: readonly ProviderCatalogItem[] = [
  { conferencingId: 'zoom', oauthId: 'zoom', addonSlug: 'zoom-meetings', name: 'Zoom Meeting', supportsPasscode: true },
  { conferencingId: 'zoho_meeting', oauthId: 'zoho-meeting', addonSlug: 'zoho-meeting', name: 'Zoho Meeting', supportsPasscode: false },
  { conferencingId: 'microsoft_teams', oauthId: 'microsoft-teams', addonSlug: 'microsoft-teams', name: 'Microsoft Teams', supportsPasscode: false },
  { conferencingId: 'google_meet', oauthId: 'google-meet', addonSlug: 'google-meet', name: 'Google Meet', supportsPasscode: false },
];

interface MobileMeetingAddonSelectorProps {
  title: string;
  startIso: string;
  durationMinutes?: number;
  meetingLink: string;
  onMeetingLinkChange: (url: string) => void;
  externalGuests?: string;
  onExternalGuestsChange?: (csv: string) => void;
  sourceModule?: string;
  controls?: MobileMeetingControlsState;
  onControlsChange?: (next: MobileMeetingControlsState) => void;
  onSelectedProviderChange?: (id: MeetingProviderId) => void;
  onProvisionRoom?: (payload: Parameters<typeof hrmsApi.provisionConferencingRoom>[0]) => ReturnType<typeof hrmsApi.provisionConferencingRoom>;
  onProvisioned?: (room: { joinUrl?: string; passcode?: string; providerName?: string }) => void;
}

export function MobileMeetingAddonSelector({
  title,
  startIso,
  durationMinutes = 60,
  meetingLink,
  onMeetingLinkChange,
  externalGuests,
  onExternalGuestsChange,
  sourceModule = 'calendar',
  controls: externalControls,
  onControlsChange,
  onSelectedProviderChange,
  onProvisionRoom,
  onProvisioned,
}: MobileMeetingAddonSelectorProps) {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const user = useAppStore((s) => s.user);
  const canPurchase = isTenantAdminRoles(user?.roles);

  const [selectedId, setSelectedId] = useState<MeetingProviderId>('zoom');
  const [localControls, setLocalControls] = useState<MobileMeetingControlsState>(
    DEFAULT_MOBILE_MEETING_CONTROLS
  );
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  const controls = externalControls ?? localControls;
  const setControls = (updater: (prev: MobileMeetingControlsState) => MobileMeetingControlsState) => {
    const next = updater(controls);
    if (onControlsChange) onControlsChange(next);
    else setLocalControls(next);
  };

  const availQuery = useQuery({
    queryKey: ['meeting-addons-availability'],
    queryFn: () => hrmsApi.getMeetingProvidersAvailability(),
    staleTime: 25_000,
    retry: 1,
  });

  const conferencingQuery = useQuery<ConferencingProviderSummary[]>({
    queryKey: ['calendar-conferencing-providers'],
    queryFn: () => hrmsApi.getConferencingProviders(),
    staleTime: 25_000,
    retry: 1,
  });

  const providers = useMemo(() => {
    const remote = availQuery.data || [];
    const confList = conferencingQuery.data || [];
    return CORE_FOUR_PROVIDERS.map((base) => {
      const match = remote.find(
        (r) =>
          String(r.conferencingId || r.id || '').toLowerCase() === base.conferencingId ||
          String(r.oauthId || '').toLowerCase() === base.oauthId
      );
      const confMatch = confList.find(
        (c) =>
          String(c.id || '').toLowerCase() === base.conferencingId ||
          String(c.id || '').toLowerCase() === base.oauthId
      );
      const entitled = Boolean(
        match?.entitled || confMatch?.entitled || isAddonEnabled(user, base.addonSlug) || isAddonEnabled(user, base.oauthId)
      );
      const oauthConnected = Boolean(
        match?.oauthConnected || match?.hubConfigured || match?.connected || confMatch?.oauthConnected
      );
      const readinessDisplay = confMatch ? getConferencingReadinessDisplay(confMatch) : null;
      return {
        ...base,
        entitled,
        connected: entitled && oauthConnected,
        readinessDisplay,
      };
    });
  }, [availQuery.data, conferencingQuery.data, user]);

  const activeProvider = providers.find((p) => p.conferencingId === selectedId) || providers[0];

  const oauthMut = useMutation({
    mutationFn: async () => {
      const res = await hrmsApi.startMeetingProviderOAuth(activeProvider.oauthId, {
        returnPath: '/calendar',
        oauthFlow: 'redirect',
      });
      const authUrl = res.authUrl || res.authorizeUrl;
      if (!authUrl) throw new Error('Authorization URL was not returned by server.');
      await WebBrowser.openBrowserAsync(authUrl);
      await qc.invalidateQueries({ queryKey: ['meeting-addons-availability'] });
      await availQuery.refetch();
    },
    onSuccess: () => {
      void notifySuccess();
      setNotice({ text: `${activeProvider.name} verification completed.` });
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice({
        text: err instanceof Error ? err.message : `Unable to connect ${activeProvider.name}.`,
        isError: true,
      });
    },
  });

  const provisionMut = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error('Enter a meeting title before generating a live link.');
      if (!activeProvider.entitled) {
        throw new Error(
          canPurchase
            ? `${activeProvider.name} is a Pro Add-on — activate it in Workspace Billing & Add-ons.`
            : `${activeProvider.name} is a Pro Add-on — contact your Workspace Admin.`
        );
      }
      const attendeeEmails = (externalGuests || '')
        .split(/[;,]/)
        .map((s) => s.trim())
        .filter((s) => s.includes('@'));

      const reqPayload = {
        providerId: activeProvider.conferencingId,
        title: title.trim(),
        startIso,
        durationMinutes,
        sourceModule,
        passcodeProtected: controls.passcodeProtected,
        customPasscode: controls.customPasscode.trim() || undefined,
        waitingRoom: controls.waitingRoom,
        hostVideo: controls.hostVideo,
        participantVideo: controls.participantVideo,
        muteOnEntry: controls.muteOnEntry,
        autoRecording: controls.autoRecording,
        attendeeEmails: attendeeEmails.length > 0 ? attendeeEmails : undefined,
      };
      return onProvisionRoom ? onProvisionRoom(reqPayload) : hrmsApi.provisionConferencingRoom(reqPayload);
    },
    onSuccess: (room) => {
      void notifySuccess();
      if (room.joinUrl) {
        onMeetingLinkChange(room.joinUrl);
      }
      onProvisioned?.({
        joinUrl: room.joinUrl,
        passcode: room.passcode,
        providerName: room.providerName,
      });
      setNotice({
        text: room.passcode
          ? `${room.providerName || activeProvider.name} link attached (Passcode: ${room.passcode})`
          : `${room.providerName || activeProvider.name} meeting link attached.`,
      });
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice({
        text: err instanceof Error ? err.message : 'Unable to generate video meeting link.',
        isError: true,
      });
    },
  });

  return (
    <AppCard padding={14} style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.titleWrap}>
          <AppSymbol name="video.fill" size={16} color={theme.brandPrimary} />
          <AppText variant="cardTitle">Video Conferencing Add-ons</AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowAdvanced((p) => !p)}
          style={styles.toggleAdvBtn}
        >
          <AppText variant="captionSemiBold" color={theme.brandPrimary}>
            {showAdvanced ? 'Hide Controls' : 'Room Controls'}
          </AppText>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {providers.map((prov) => {
          const active = prov.conferencingId === selectedId;
          const status = !prov.entitled ? 'Locked' : prov.connected ? 'Ready' : 'Connect';
          return (
            <Pressable
              key={prov.conferencingId}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setSelectedId(prov.conferencingId);
                onSelectedProviderChange?.(prov.conferencingId);
                setNotice(null);
              }}
              style={[
                styles.providerChip,
                {
                  backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                  borderColor: active ? theme.brandPrimary : theme.border,
                },
              ]}
            >
              <AppText
                variant="captionSemiBold"
                style={styles.chipLabel}
                color={active ? theme.textOnBrand : theme.textPrimary}
              >
                {prov.name} ({status})
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      {!activeProvider.entitled ? (
        <View style={[styles.lockBanner, { backgroundColor: theme.bgWarningSoft, borderColor: theme.border }]}>
          <AppText variant="caption" color={theme.textPrimary}>
            {canPurchase
              ? `${activeProvider.name} requires the '${activeProvider.addonSlug}' add-on. Enable it from Workspace Add-ons & Billing, or paste an external link below.`
              : `${activeProvider.name} is a Pro Add-on. Ask your Workspace Admin to activate it, or paste an external link below.`}
          </AppText>
        </View>
      ) : activeProvider.readinessDisplay && !activeProvider.readinessDisplay.isLive ? (
        <View style={[styles.lockBanner, { backgroundColor: theme.bgWarningSoft, borderColor: theme.border, gap: 8 }]}>
          <AppText variant="caption" color={activeProvider.readinessDisplay.tone === 'danger' ? theme.danger : theme.textPrimary}>
            {activeProvider.readinessDisplay.badgeLabel}: {activeProvider.readinessDisplay.subtitle}
          </AppText>
          {!activeProvider.connected ? (
            <AppButton
              label={`Connect ${activeProvider.name} in Browser`}
              variant="outline"
              loading={oauthMut.isPending}
              onPress={() => oauthMut.mutate()}
            />
          ) : null}
        </View>
      ) : !activeProvider.connected ? (
        <AppButton
          label={`Connect ${activeProvider.name} in Browser`}
          variant="outline"
          loading={oauthMut.isPending}
          onPress={() => oauthMut.mutate()}
        />
      ) : null}

      {showAdvanced ? (
        <View style={[styles.advBox, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
          {(
            [
              ['Waiting Room', 'waitingRoom'],
              ['Host Video On', 'hostVideo'],
              ['Participant Video On', 'participantVideo'],
              ['Mute Participants on Entry', 'muteOnEntry'],
              ['Passcode Protected', 'passcodeProtected'],
            ] as const
          ).map(([label, key]) => (
            <View key={key} style={styles.switchRow}>
              <AppText variant="body" style={styles.text15}>
                {label}
              </AppText>
              <Switch
                value={controls[key]}
                onValueChange={(val) => setControls((prev) => ({ ...prev, [key]: val }))}
                trackColor={{ true: theme.brandPrimary, false: theme.border }}
              />
            </View>
          ))}

          {activeProvider.supportsPasscode && controls.passcodeProtected ? (
            <View style={styles.fieldBlock}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Custom Passcode (Optional)
              </AppText>
              <TextInput
                value={controls.customPasscode}
                onChangeText={(v) => setControls((p) => ({ ...p, customPasscode: v }))}
                placeholder="Leave empty to auto-generate"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                style={[styles.input, { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </View>
          ) : null}

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>
              Auto Recording
            </AppText>
            <View style={styles.chipRow}>
              {(['none', 'local', 'cloud'] as const).map((rec) => {
                const active = controls.autoRecording === rec;
                return (
                  <Pressable
                    key={rec}
                    accessibilityRole="button"
                    onPress={() => setControls((p) => ({ ...p, autoRecording: rec }))}
                    style={[
                      styles.recChip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textPrimary}>
                      {rec.toUpperCase()}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      ) : null}

      {onExternalGuestsChange ? (
        <View style={styles.fieldBlock}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            External Guest Emails (Optional)
          </AppText>
          <TextInput
            value={externalGuests || ''}
            onChangeText={onExternalGuestsChange}
            placeholder="guest@client.com, partner@company.com"
            placeholderTextColor={theme.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
          />
        </View>
      ) : null}

      <AppButton
        label={`Generate Live ${activeProvider.name} Link`}
        variant="soft"
        loading={provisionMut.isPending}
        onPress={() => provisionMut.mutate()}
      />

      {notice ? <AppBadge label={notice.text} tone={notice.isError ? 'danger' : 'success'} /> : null}

      <View style={styles.fieldBlock}>
        <AppText variant="captionSemiBold" color={theme.textSecondary}>
          Meeting Link URL
        </AppText>
        <TextInput
          value={meetingLink}
          onChangeText={onMeetingLinkChange}
          placeholder="https://zoom.us/j/... or https://meet.google.com/..."
          placeholderTextColor={theme.textMuted}
          autoCapitalize="none"
          keyboardType="url"
          style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
        />
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toggleAdvBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  chipRow: { flexDirection: 'row', gap: 8 },
  providerChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipLabel: { fontSize: 16 },
  lockBanner: {
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
  },
  advBox: {
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 10,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  text15: { fontSize: 16 },
  fieldBlock: { gap: 6 },
  input: {
    minHeight: 48,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
});
