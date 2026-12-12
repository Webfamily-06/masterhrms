import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asStr, employeeDisplayName, formatShortDate, statusTone } from '@/components/ess/helpers';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { ProfileSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { openMailComposer, openPhoneDialer } from '@/utils/external-links';
import { notifyError } from '@/utils/haptics';
import { extractAvatarUrl } from '@/utils/media-url';
import { canAccessHrModule } from '@/utils/permissions';

export default function HrEmployeeDetailScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const { id, name: paramName } = useLocalSearchParams<{ id: string; name?: string }>();
  const employeeId = String(id || '');
  const allowed = canAccessHrModule(user, 'employees');
  const [chatErr, setChatErr] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['hr-employee-detail', employeeId],
    queryFn: () => hrmsApi.getHrEmployeeDetail(employeeId),
    enabled: allowed && Boolean(employeeId),
  });

  const openChatMutation = useMutation({
    mutationFn: (target: { userId: string; name: string; avatarUrl: string | null }) =>
      chatApi.createDirectConversation(target.userId).then((res) => ({ res, target })),
    onSuccess: ({ res, target }) => {
      setChatErr(null);
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      router.push({
        pathname: '/chat/[threadId]' as never,
        params: {
          threadId: res.threadId,
          name: res.name || target.name,
          type: 'direct',
          avatarUrl: res.avatarUrl || target.avatarUrl || '',
          targetUserId: res.targetUserId || target.userId,
        },
      });
    },
    onError: (err: unknown) => {
      void notifyError();
      setChatErr(err instanceof Error ? err.message : 'Unable to start direct chat.');
    },
  });

  if (!allowed) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'Employee Profile' }} />
        <View style={styles.scroll}>
          <EmptyState
            illustration="permissions"
            title="HR Access Required"
            message="You do not have permission to view HR employee records."
          />
        </View>
      </View>
    );
  }

  const raw = detailQuery.data || {};
  const emp = ((raw.employee as Record<string, unknown> | undefined) || raw) as Record<string, unknown>;
  const displayName = employeeDisplayName(emp) || asStr(paramName, 'Employee');
  const avatarUrl = extractAvatarUrl(emp);
  const email = asStr(emp.email || (emp.user as Record<string, unknown> | undefined)?.email);
  const phone = asStr(emp.phone || emp.mobile);
  const employeeCode = asStr(emp.employeeCode || emp.code);
  const status = asStr(emp.status, 'ACTIVE').toUpperCase();
  const department =
    asStr((emp.department as Record<string, unknown> | undefined)?.name) ||
    asStr(emp.departmentName, '—');
  const designation =
    asStr((emp.designation as Record<string, unknown> | undefined)?.name) ||
    asStr(emp.designationName || emp.position || emp.jobTitle, 'Employee');
  const branch =
    asStr((emp.branch as Record<string, unknown> | undefined)?.name) ||
    asStr(emp.branchName || emp.location, '—');
  const managerObj = emp.manager as Record<string, unknown> | undefined;
  const managerName = managerObj ? employeeDisplayName(managerObj) : asStr(emp.managerName, '—');
  const joiningDate = formatShortDate(emp.joiningDate || emp.dateOfJoining || emp.hireDate);
  const directUserId =
    asStr(emp.userId) || asStr((emp.user as Record<string, unknown> | undefined)?.id);
  const isSelf = Boolean(user?.id && directUserId === user.id);

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: displayName }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {detailQuery.isLoading ? (
          <ProfileSkeleton />
        ) : detailQuery.isError ? (
          <ErrorState
            message="Unable to load employee profile."
            onRetry={() => void detailQuery.refetch()}
          />
        ) : (
          <>
            <AppCard padding={18} style={styles.heroCard}>
              <View style={styles.heroRow}>
                <TalentoAvatar name={displayName} avatarUrl={avatarUrl} size={62} />
                <View style={styles.flex}>
                  <AppText variant="h2">{displayName}</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {designation} · {department}
                  </AppText>
                  <View style={styles.badgeRow}>
                    <AppBadge label={status} tone={statusTone(status)} />
                    {employeeCode ? <AppBadge label={employeeCode} tone="info" /> : null}
                  </View>
                </View>
              </View>

              <View style={[styles.infoDivider, { backgroundColor: theme.borderSubtle }]} />

              <View style={styles.infoGrid}>
                <View style={styles.infoCell}>
                  <View style={[styles.infoIconBox, { backgroundColor: theme.bgInfoSoft }]}>
                    <AppSymbol name="building" size={14} color={theme.accentInfo} weight="semibold" />
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="micro" color={theme.textMuted}>
                      Department
                    </AppText>
                    <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                      {department}
                    </AppText>
                  </View>
                </View>
                <View style={styles.infoCell}>
                  <View style={[styles.infoIconBox, { backgroundColor: theme.bgVioletSoft }]}>
                    <AppSymbol name="mappin.and.ellipse" size={14} color={theme.accentViolet} weight="semibold" />
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="micro" color={theme.textMuted}>
                      Location
                    </AppText>
                    <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                      {branch}
                    </AppText>
                  </View>
                </View>
                <View style={styles.infoCell}>
                  <View style={[styles.infoIconBox, { backgroundColor: theme.bgSuccessSoft }]}>
                    <AppSymbol name="person.check" size={14} color={theme.success} weight="semibold" />
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="micro" color={theme.textMuted}>
                      Manager
                    </AppText>
                    <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                      {managerName}
                    </AppText>
                  </View>
                </View>
                <View style={styles.infoCell}>
                  <View style={[styles.infoIconBox, { backgroundColor: theme.bgWarningSoft }]}>
                    <AppSymbol name="calendar" size={14} color={theme.warning} weight="semibold" />
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="micro" color={theme.textMuted}>
                      Joined
                    </AppText>
                    <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                      {joiningDate || '—'}
                    </AppText>
                  </View>
                </View>
              </View>

              <View style={styles.ctaRow}>
                {phone ? (
                  <AppButton
                    label="Call"
                    variant="outline"
                    icon={<AppSymbol name="phone" size={15} color={theme.textPrimary} weight="medium" />}
                    onPress={() => {
                      void openPhoneDialer(phone).then((res) => {
                        if (!res.opened && res.fallbackMessage) setChatErr(res.fallbackMessage);
                      });
                    }}
                    style={styles.flex}
                  />
                ) : null}
                {email ? (
                  <AppButton
                    label="Email"
                    variant="outline"
                    icon={<AppSymbol name="envelope" size={15} color={theme.textPrimary} weight="medium" />}
                    onPress={() => {
                      void openMailComposer(email).then((res) => {
                        if (!res.opened && res.fallbackMessage) setChatErr(res.fallbackMessage);
                      });
                    }}
                    style={styles.flex}
                  />
                ) : null}
                {!isSelf && directUserId ? (
                  <AppButton
                    label="Chat"
                    variant="primary"
                    loading={openChatMutation.isPending}
                    icon={<AppSymbol name="bubble" size={15} color={theme.textOnBrand} weight="medium" />}
                    onPress={() =>
                      openChatMutation.mutate({ userId: directUserId, name: displayName, avatarUrl })
                    }
                    style={styles.flex}
                  />
                ) : null}
              </View>
              {chatErr ? <AppText variant="caption" color={theme.danger}>{chatErr}</AppText> : null}
            </AppCard>

            <GroupedSection header="Employment Details" disableViewToggle>
              <GroupedRow title="Department" trailing={<AppText variant="body" color={theme.textSecondary}>{department}</AppText>} />
              <GroupedRow title="Designation" trailing={<AppText variant="body" color={theme.textSecondary}>{designation}</AppText>} />
              <GroupedRow title="Work Location" trailing={<AppText variant="body" color={theme.textSecondary}>{branch}</AppText>} />
              <GroupedRow title="Reporting Manager" trailing={<AppText variant="body" color={theme.textSecondary}>{managerName}</AppText>} />
              <GroupedRow
                title="Date of Joining"
                trailing={<AppText variant="body" color={theme.textSecondary}>{joiningDate || '—'}</AppText>}
                isLast
              />
            </GroupedSection>

            <GroupedSection header="Contact Information" disableViewToggle>
              <GroupedRow
                title="Work Email"
                subtitle={email || 'Not set'}
                onPress={
                  email
                    ? () => {
                        void openMailComposer(email).then((res) => {
                          if (!res.opened && res.fallbackMessage) setChatErr(res.fallbackMessage);
                        });
                      }
                    : undefined
                }
                showChevron={Boolean(email)}
              />
              <GroupedRow
                title="Phone"
                subtitle={phone || 'Not set'}
                onPress={
                  phone
                    ? () => {
                        void openPhoneDialer(phone).then((res) => {
                          if (!res.opened && res.fallbackMessage) setChatErr(res.fallbackMessage);
                        });
                      }
                    : undefined
                }
                showChevron={Boolean(phone)}
                isLast
              />
            </GroupedSection>

            {canAccessHrModule(user, 'payroll') ? (
              <AppButton
                label="View Published Payslips"
                variant="soft"
                onPress={() =>
                  router.push(
                    `/talento/payroll-detail?employeeId=${encodeURIComponent(employeeId)}&name=${encodeURIComponent(displayName)}&role=${encodeURIComponent(designation)}` as never
                  )
                }
              />
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 40, gap: 14 },
  heroCard: { gap: 16 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  infoDivider: { height: StyleSheet.hairlineWidth },
  infoGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  infoCell: {
    width: '48.4%',
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  infoIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  ctaRow: { flexDirection: 'row', gap: 8 },
});
