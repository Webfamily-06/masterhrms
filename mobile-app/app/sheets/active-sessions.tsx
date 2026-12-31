import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { MasterHrmsHeroBanner } from '@/components/ui/masterhrms-page-kit';
import { ProfileSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

function formatSessionTimestamp(iso?: string | null): string {
  if (!iso) return 'Active recently';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Active recently';
  const diffMin = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 60_000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return dt.toLocaleDateString();
}

const SECURITY_ACTION_LABELS: Record<string, string> = {
  AUTH_LOGIN_SUCCESS: 'Sign-In Completed',
  AUTH_LOGIN_FAILED: 'Failed Sign-In Attempt',
  AUTH_LOCKOUT: 'Account Temporarily Locked',
  AUTH_LOGOUT: 'Signed Out',
  PASSWORD_CHANGED: 'Password Changed',
  PASSWORD_RESET_REQUESTED: 'Password Reset Requested',
  PASSWORD_RESET_COMPLETED: 'Password Reset Completed',
  ADMIN_PASSWORD_RESET: 'Password Reset by Admin',
  SESSION_REVOKED: 'Device Session Revoked',
  SESSIONS_REVOKED_ALL: 'Signed Out Other Devices',
  REFRESH_TOKEN_REUSE_DETECTED: 'Session Token Alert',
  MFA_VERIFY_FAILED: '2FA Verification Failed',
  'two_factor.setup_initiated': '2FA Setup Started',
  'two_factor.totp_enabled': 'Authenticator 2FA Enabled',
  'two_factor.email_otp_enabled': 'Email 2FA Enabled',
  'two_factor.backup_code_used': 'Backup Recovery Code Used',
  'two_factor.backup_codes_regenerated': 'Backup Codes Regenerated',
  'two_factor.disabled': '2FA Disabled',
  'two_factor.admin_disabled': '2FA Disabled by Admin',
  DEVICE_REVOKED: 'Device Access Revoked',
  TENANT_IP_RESTRICTED: 'Blocked by IP Policy',
  ACCOUNT_DEACTIVATED: 'Account Access Restricted',
};

function formatSecurityActionLabel(action: string): string {
  if (SECURITY_ACTION_LABELS[action]) return SECURITY_ACTION_LABELS[action];
  return action
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getSecurityOutcomeTone(outcome: string): 'success' | 'danger' | 'warning' {
  const upper = outcome.toUpperCase();
  if (upper === 'DENIED') return 'danger';
  if (upper === 'FAILURE') return 'warning';
  return 'success';
}

function getSecurityOutcomeLabel(outcome: string): string {
  const upper = outcome.toUpperCase();
  if (upper === 'DENIED') return 'Blocked';
  if (upper === 'FAILURE') return 'Failed';
  return 'Verified';
}

export default function ActiveSessionsSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [showAllActivity, setShowAllActivity] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const sessionsQuery = useQuery({
    queryKey: ['auth-active-sessions'],
    queryFn: () => hrmsApi.getActiveSessions(),
  });

  const securityActivityQuery = useQuery({
    queryKey: ['auth-security-activity'],
    queryFn: () => hrmsApi.getMySecurityActivity(20),
  });

  const revokeOneMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      setRevokingId(sessionId);
      return hrmsApi.revokeSession(sessionId);
    },
    onSuccess: async () => {
      void notifySuccess();
      setBanner({ tone: 'success', text: 'Device session revoked.' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['auth-active-sessions'] }),
        queryClient.invalidateQueries({ queryKey: ['auth-security-activity'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setBanner({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to revoke session.',
      });
    },
    onSettled: () => {
      setRevokingId(null);
    },
  });

  const revokeOthersMutation = useMutation({
    mutationFn: () => hrmsApi.revokeAllSessions(true),
    onSuccess: async (res) => {
      void notifySuccess();
      const count = Number(res?.revokedCount ?? 0);
      setBanner({
        tone: 'success',
        text:
          count > 0
            ? `Signed out of ${count} other device${count === 1 ? '' : 's'}.`
            : 'No other active device sessions to sign out.',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['auth-active-sessions'] }),
        queryClient.invalidateQueries({ queryKey: ['auth-security-activity'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setBanner({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to sign out other devices.',
      });
    },
  });

  const sortedSessions = useMemo(() => {
    const list = sessionsQuery.data || [];
    return [...list].sort((a, b) => {
      if (a.isCurrent && !b.isCurrent) return -1;
      if (!a.isCurrent && b.isCurrent) return 1;
      const at = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
      const bt = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
      return bt - at;
    });
  }, [sessionsQuery.data]);

  const otherSessionsCount = useMemo(
    () => sortedSessions.filter((s) => !s.isCurrent).length,
    [sortedSessions]
  );

  const securityActivities = securityActivityQuery.data || [];
  const visibleActivities = showAllActivity
    ? securityActivities
    : securityActivities.slice(0, 7);

  return (
    <BottomSheetFrame
      title="Active Devices & Sessions"
      variant="sheet"
      onClose={() => router.back()}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <MasterHrmsHeroBanner
          asset="mobile_security_lock"
          title="Active Devices & Sessions"
          subtitle={`${sortedSessions.length} active session${sortedSessions.length === 1 ? '' : 's'} linked to your account`}
          badgeLabel="SESSION SECURITY"
          tone="brand"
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

        {sessionsQuery.isLoading ? (
          <ProfileSkeleton />
        ) : sessionsQuery.isError ? (
          <ErrorState
            message="Unable to load active device sessions."
            onRetry={() => void sessionsQuery.refetch()}
          />
        ) : sortedSessions.length === 0 ? (
          <EmptyState
            title="No Active Sessions"
            message="Your active devices and web sign-ins will appear here."
          />
        ) : (
          <>
            <GroupedSection header="Signed-In Devices" disableViewToggle>
              {sortedSessions.map((session, idx) => {
                const title = [
                  session.browser || 'MasterHRMS App',
                  session.operatingSystem ? `· ${session.operatingSystem}` : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                const location = [session.city, session.country].filter(Boolean).join(', ');
                const subtitle = [
                  session.ipAddress ? `IP ${session.ipAddress}` : 'IP unavailable',
                  location || null,
                  formatSessionTimestamp(session.lastActiveAt || session.createdAt),
                ]
                  .filter(Boolean)
                  .join(' · ');
                const isBusy = revokingId === session.id && revokeOneMutation.isPending;

                return (
                  <GroupedRow
                    key={session.id || String(idx)}
                    title={title}
                    subtitle={subtitle}
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                        <AppSymbol
                          name={
                            String(session.deviceType || '').toLowerCase().includes('mobile')
                              ? 'phone'
                              : 'laptop'
                          }
                          size={18}
                          color={theme.brandPrimary}
                        />
                      </View>
                    }
                    trailing={
                      session.isCurrent ? (
                        <AppBadge label="This device" tone="success" />
                      ) : (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Revoke session ${title}`}
                          disabled={isBusy}
                          onPress={() => {
                            impactLight();
                            revokeOneMutation.mutate(session.id);
                          }}
                          style={({ pressed }) => [
                            styles.revokeBtn,
                            {
                              backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgDangerSoft,
                              opacity: isBusy ? 0.6 : 1,
                            },
                          ]}
                        >
                          <AppText variant="captionSemiBold" color={theme.danger}>
                            {isBusy ? 'Revoking...' : 'Revoke'}
                          </AppText>
                        </Pressable>
                      )
                    }
                    isLast={idx === sortedSessions.length - 1}
                  />
                );
              })}
            </GroupedSection>

            <View style={styles.actions}>
              <AppButton
                testID="sign-out-other-devices-btn"
                label={
                  otherSessionsCount > 0
                    ? `Sign Out Other Devices (${otherSessionsCount})`
                    : 'Sign Out Other Devices'
                }
                variant="danger"
                loading={revokeOthersMutation.isPending}
                disabled={otherSessionsCount === 0 || revokeOthersMutation.isPending}
                onPress={() => {
                  impactLight();
                  revokeOthersMutation.mutate();
                }}
                icon={
                  <AppSymbol
                    name="logout"
                    size={18}
                    color={theme.textOnBrand}
                    weight="semibold"
                  />
                }
              />
            </View>
          </>
        )}

        <View style={styles.activitySection}>
          <GroupedSection header="Recent Security Activity" disableViewToggle>
            {securityActivityQuery.isLoading ? (
              <View style={styles.activityStateBox}>
                <AppText variant="body" color={theme.textSecondary}>
                  Loading recent security events...
                </AppText>
              </View>
            ) : securityActivityQuery.isError ? (
              <View style={styles.activityStateBox}>
                <AppText variant="body" color={theme.danger}>
                  Unable to load recent security activity.
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Retry loading recent security activity"
                  onPress={() => {
                    impactLight();
                    void securityActivityQuery.refetch();
                  }}
                  style={styles.activityActionBtn}
                >
                  <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                    Try Again
                  </AppText>
                </Pressable>
              </View>
            ) : visibleActivities.length === 0 ? (
              <View style={styles.activityStateBox}>
                <AppText variant="body" color={theme.textSecondary}>
                  Sign-ins, password changes, 2FA updates, and session revocations will appear here.
                </AppText>
              </View>
            ) : (
              visibleActivities.map((item, idx) => {
                const tone = getSecurityOutcomeTone(item.outcome);
                const deviceSummary = [item.browser, item.os].filter(Boolean).join(' · ');
                const subtitle = [
                  item.ipAddress ? `IP ${item.ipAddress}` : null,
                  item.location || deviceSummary || null,
                  formatSessionTimestamp(item.createdAt),
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <GroupedRow
                    key={item.id || String(idx)}
                    title={formatSecurityActionLabel(item.action)}
                    subtitle={subtitle || 'Account security event'}
                    leading={
                      <View
                        style={[
                          styles.iconTile,
                          {
                            backgroundColor:
                              tone === 'danger'
                                ? theme.bgDangerSoft
                                : tone === 'warning'
                                  ? theme.bgWarningSoft
                                  : theme.bgBrandSoft,
                          },
                        ]}
                      >
                        <AppSymbol
                          name={
                            tone === 'danger' || tone === 'warning'
                              ? 'exclamationmark.circle'
                              : 'shield'
                          }
                          size={18}
                          color={
                            tone === 'danger'
                              ? theme.danger
                              : tone === 'warning'
                                ? theme.warning
                                : theme.brandPrimary
                          }
                        />
                      </View>
                    }
                    trailing={
                      <AppBadge
                        label={getSecurityOutcomeLabel(item.outcome)}
                        tone={tone}
                      />
                    }
                    isLast={idx === visibleActivities.length - 1}
                  />
                );
              })
            )}
          </GroupedSection>

          {securityActivities.length > 7 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                showAllActivity ? 'Show fewer security events' : 'Show all recent security events'
              }
              onPress={() => {
                impactLight();
                setShowAllActivity((prev) => !prev);
              }}
              style={[styles.toggleMoreBtn, { backgroundColor: theme.bgSurfaceAlt }]}
            >
              <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                {showAllActivity
                  ? 'Show Fewer Events'
                  : `Show All ${securityActivities.length} Recent Events`}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 20,
  },
  flex: {
    flex: 1,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.md,
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revokeBtn: {
    minHeight: 44,
    minWidth: 72,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    marginTop: 4,
  },
  activitySection: {
    gap: 12,
  },
  activityStateBox: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 8,
  },
  activityActionBtn: {
    minHeight: 44,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  toggleMoreBtn: {
    minHeight: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
});
