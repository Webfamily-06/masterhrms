import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asStr, formatShortDate } from '@/components/ess/helpers';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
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
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { ProfileSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { type PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'] as const;

export default function MyProfileSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const mergeAuthMe = useAppStore((s) => s.mergeAuthMe);

  const [tab, setTab] = useState<'personal' | 'bank'>('personal');

  // Editable personal & emergency fields
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('');
  const [address, setAddress] = useState('');
  const [emergName, setEmergName] = useState('');
  const [emergPhone, setEmergPhone] = useState('');
  const [emergRelation, setEmergRelation] = useState('');
  const [taxRegime, setTaxRegime] = useState<'new' | 'old'>('new');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarAttachment, setAvatarAttachment] = useState<PickedProofAttachment | null>(null);
  const [saveBanner, setSaveBanner] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Sensitive bank update request fields
  const [bankName, setBankName] = useState('');
  const [bankBranch, setBankBranch] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [bankReason, setBankReason] = useState('');

  const profileQuery = useQuery({
    queryKey: ['ess-my-profile'],
    queryFn: () => hrmsApi.getMyProfile(),
  });

  useEffect(() => {
    const p = profileQuery.data;
    if (!p) return;
    setPhone(asStr(p.phone));
    setGender(asStr(p.gender));
    setAddress(asStr(p.address));
    setEmergName(asStr(p.emergencyContactName));
    setEmergPhone(asStr(p.emergencyContactPhone));
    setEmergRelation(asStr(p.emergencyContactRelation));
    setAvatarPreview(typeof p.avatarUrl === 'string' ? p.avatarUrl : null);
    if (String(p.taxRegime || '').toLowerCase() === 'old') setTaxRegime('old');
    else setTaxRegime('new');
    const stat = (p.statutory as Record<string, unknown> | undefined) || {};
    if (stat.bankName) setBankName(asStr(stat.bankName));
    if (stat.bankBranch) setBankBranch(asStr(stat.bankBranch));
    if (stat.bankIfsc) setBankIfsc(asStr(stat.bankIfsc));
    setAccountHolder(asStr(p.fullName));
  }, [profileQuery.data]);

  const updateProfileMutation = useMutation({
    mutationFn: (overrideAvatar?: string) =>
      hrmsApi.updateMyProfile({
        phone: phone.trim(),
        gender: gender.trim() || undefined,
        address: address.trim(),
        emergencyContactName: emergName.trim(),
        emergencyContactPhone: emergPhone.trim(),
        emergencyContactRelation: emergRelation.trim(),
        ...(overrideAvatar ? { avatarUrl: overrideAvatar } : {}),
      }),
    onSuccess: async (updated) => {
      void notifySuccess();
      setSaveBanner({ tone: 'success', text: 'Profile details updated successfully.' });
      if (typeof updated?.avatarUrl === 'string' && updated.avatarUrl) {
        setAvatarPreview(updated.avatarUrl);
        await mergeAuthMe({ avatarUrl: updated.avatarUrl });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-my-profile'] }),
        queryClient.invalidateQueries({ queryKey: ['me-dashboard'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setSaveBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save profile changes.',
      });
    },
  });

  const bankRequestMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createMyProfileChangeRequest({
        category: 'banking',
        changes: {
          bankName: bankName.trim(),
          ...(bankBranch.trim() ? { bankBranch: bankBranch.trim() } : {}),
          bankAccount: accountNumber.trim(),
          bankIfsc: bankIfsc.trim().toUpperCase(),
        },
        reason: bankReason.trim() || 'Salary bank account update',
      }),
    onSuccess: async () => {
      void notifySuccess();
      setAccountNumber('');
      setBankReason('');
      setSaveBanner({
        tone: 'success',
        text: 'Bank account change submitted to HR for verification.',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-my-profile'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-profile-requests'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setSaveBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit bank details update.',
      });
    },
  });

  const handleAttachAvatar = async (picked: PickedProofAttachment) => {
    const previousPreview = avatarPreview;
    setAvatarPreview(picked.dataUrl);
    setAvatarAttachment(picked);
    try {
      await updateProfileMutation.mutateAsync(picked.dataUrl);
    } catch (err: unknown) {
      setAvatarPreview(previousPreview);
      setAvatarAttachment(null);
      throw err;
    }
  };

  const profile = profileQuery.data || {};
  const fullName = asStr(profile.fullName) || user?.fullName || 'Employee';
  const deptName = asStr((profile.department as Record<string, unknown> | undefined)?.name) || user?.department || 'General';
  const desigName = asStr((profile.designation as Record<string, unknown> | undefined)?.name) || user?.designation || 'Employee';
  const branchName = asStr((profile.branch as Record<string, unknown> | undefined)?.name, 'Head Office');
  const managerObj = profile.manager as Record<string, unknown> | undefined;
  const managerName = managerObj
    ? `${asStr(managerObj.firstName)} ${asStr(managerObj.lastName)}`.trim()
    : user?.managerName || 'Assigned by HR';
  const statutory = (profile.statutory as Record<string, unknown> | undefined) || {};

  return (
    <BottomSheetFrame
      title="My Profile & Bank"
      variant="sheet"
      onClose={() => router.back()}
      rightAction={
        tab === 'personal'
          ? {
              icon: 'checkmark',
              accessibilityLabel: 'Save Profile',
              disabled: updateProfileMutation.isPending,
              onPress: () => updateProfileMutation.mutate(undefined),
            }
          : undefined
      }
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <MasterHrmsHeroBanner
          asset={tab === 'bank' ? 'receive_cash' : 'profile'}
          title={tab === 'bank' ? 'Bank & Statutory Info' : 'My Employee Profile'}
          subtitle={
            tab === 'bank'
              ? 'Masked payout account & HR-verified bank changes'
              : 'Update photo, phone, address & emergency contacts'
          }
          badgeLabel={user?.employeeCode || 'ACTIVE'}
          tone={tab === 'bank' ? 'info' : 'brand'}
        />

        <SegmentedControl
          value={tab}
          onChange={(next) => {
            setSaveBanner(null);
            setTab(next);
          }}
          options={[
            { key: 'personal', label: 'My Profile' },
            { key: 'bank', label: 'Bank & Statutory' },
          ]}
        />

        {saveBanner ? (
          <View
            style={[
              styles.banner,
              { backgroundColor: saveBanner.tone === 'success' ? theme.bgSuccessSoft : theme.bgDangerSoft },
            ]}
          >
            <AppSymbol
              name={saveBanner.tone === 'success' ? 'checkmark.circle' : 'exclamationmark.circle'}
              size={15}
              color={saveBanner.tone === 'success' ? theme.success : theme.danger}
            />
            <AppText
              variant="captionSemiBold"
              color={saveBanner.tone === 'success' ? theme.success : theme.danger}
              style={styles.flex}
            >
              {saveBanner.text}
            </AppText>
          </View>
        ) : null}

        <SwipeTabView
          tabs={['personal', 'bank'] as const}
          value={tab}
          onChange={(next) => {
            setSaveBanner(null);
            setTab(next);
          }}
          style={{ gap: 14 }}
        >
        {profileQuery.isLoading ? (
          <ProfileSkeleton />
        ) : profileQuery.isError ? (
          <ErrorState message="Unable to load employee profile." onRetry={() => void profileQuery.refetch()} />
        ) : tab === 'personal' ? (
          <>
            <AppCard padding={16} style={styles.photoCardWrap}>
              <View style={styles.photoHeaderRow}>
                <TalentoAvatar name={fullName} avatarUrl={avatarPreview} size={68} />
                <View style={styles.flex}>
                  <AppText variant="h3">{fullName}</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {desigName} · {deptName}
                  </AppText>
                  <AppText variant="micro" color={theme.brandPrimary}>
                    {updateProfileMutation.isPending
                      ? 'Saving profile photo...'
                      : 'Choose a photo or take a selfie below'}
                  </AppText>
                </View>
              </View>
              <AnimatedMobileFileUpload
                compact
                title="Profile photo"
                subtitle="Choose from library or take a selfie"
                attachment={avatarAttachment}
                onAttach={handleAttachAvatar}
                onRemove={() => setAvatarAttachment(null)}
                sources={['library', 'camera']}
                disabled={updateProfileMutation.isPending}
              />
            </AppCard>

            <GroupedSection header="Work Details (HR Managed)" disableViewToggle>
              <GroupedRow title="Employee Code" trailing={<AppText variant="captionSemiBold" selectable>{asStr(profile.employeeCode, '—')}</AppText>} />
              <GroupedRow title="Work Email" trailing={<AppText variant="caption" selectable>{asStr(profile.email, '—')}</AppText>} />
              <GroupedRow title="Branch" trailing={<AppText variant="captionSemiBold">{branchName}</AppText>} />
              <GroupedRow title="Reporting Manager" trailing={<AppText variant="captionSemiBold">{managerName}</AppText>} />
              <GroupedRow title="Joining Date" trailing={<AppText variant="caption">{formatShortDate(profile.joinedAt)}</AppText>} />
              <GroupedRow
                title="Date of Birth"
                trailing={
                  <AppText variant="caption">
                    {profile.dateOfBirth ? formatShortDate(profile.dateOfBirth) : '—'}
                  </AppText>
                }
                isLast
              />
            </GroupedSection>

            <GroupedSection header="Contact & Personal Details" disableViewToggle>
              <GroupedRow>
                <AppText variant="captionSemiBold">Phone Number</AppText>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="+91 98765 43210"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  keyboardType="phone-pad"
                  returnKeyType="next"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow>
                <AppText variant="captionSemiBold">Gender</AppText>
                <View style={styles.chipWrap}>
                  {GENDERS.map((g) => {
                    const active = gender.toLowerCase() === g.toLowerCase();
                    return (
                      <Pressable
                        key={g}
                        onPress={() => {
                          impactLight();
                          setGender(g);
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                          {g}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </GroupedRow>
              <GroupedRow isLast>
                <AppText variant="captionSemiBold">Present Address</AppText>
                <TextInput
                  value={address}
                  onChangeText={setAddress}
                  placeholder="Residential street, city, postal code"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="street-address"
                  textContentType="fullStreetAddress"
                  autoCapitalize="sentences"
                  returnKeyType="next"
                  multiline
                  style={[styles.textarea, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
            </GroupedSection>

            <GroupedSection header="Emergency Contact (Private)" disableViewToggle>
              <GroupedRow>
                <AppText variant="captionSemiBold">Contact Name</AppText>
                <TextInput
                  value={emergName}
                  onChangeText={setEmergName}
                  placeholder="Full name"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="name"
                  textContentType="name"
                  autoCapitalize="words"
                  returnKeyType="next"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow>
                <AppText variant="captionSemiBold">Emergency Phone</AppText>
                <TextInput
                  value={emergPhone}
                  onChangeText={setEmergPhone}
                  placeholder="+91 98765 43210"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  keyboardType="phone-pad"
                  returnKeyType="next"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow isLast>
                <AppText variant="captionSemiBold">Relationship</AppText>
                <TextInput
                  value={emergRelation}
                  onChangeText={setEmergRelation}
                  placeholder="Spouse / Parent / Sibling"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  autoCapitalize="words"
                  returnKeyType="done"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
            </GroupedSection>

            <AppButton
              label={updateProfileMutation.isPending ? 'Saving...' : 'Save Contact & Private Details'}
              variant="primary"
              loading={updateProfileMutation.isPending}
              onPress={() => updateProfileMutation.mutate(undefined)}
            />
          </>
        ) : (
          <>
            <GroupedSection header="Current Salary Bank & Statutory IDs" disableViewToggle>
              <GroupedRow
                title="Bank Account"
                subtitle={asStr(statutory.bankName, 'Not added yet')}
                trailing={
                  <AppBadge
                    label={asStr(statutory.bankAccountMasked, 'UNSET')}
                    tone={statutory.bankAccountMasked ? 'success' : 'warning'}
                  />
                }
              />
              <GroupedRow title="IFSC / Bank Code" trailing={<AppText variant="captionSemiBold">{asStr(statutory.bankIfsc, '—')}</AppText>} />
              <GroupedRow title="Branch" trailing={<AppText variant="caption">{asStr(statutory.bankBranch, '—')}</AppText>} />
              <GroupedRow title="PAN" trailing={<AppText variant="captionSemiBold" tabular>{asStr(statutory.panMasked, '—')}</AppText>} />
              <GroupedRow title="Aadhaar" trailing={<AppText variant="captionSemiBold" tabular>{asStr(statutory.aadhaarMasked, '—')}</AppText>} />
              <GroupedRow title="UAN (EPF)" trailing={<AppText variant="captionSemiBold" tabular>{asStr(statutory.uanMasked, '—')}</AppText>} />
              <GroupedRow title="PF Number" trailing={<AppText variant="captionSemiBold" tabular>{asStr(statutory.pfNumberMasked, '—')}</AppText>} />
              <GroupedRow title="ESI Number" trailing={<AppText variant="captionSemiBold" tabular>{asStr(statutory.esiNumberMasked, '—')}</AppText>} />
              <GroupedRow
                title="Income Tax Regime"
                subtitle="Applies to TDS computation for current FY"
                trailing={
                  <View style={styles.chipWrap}>
                    {(['new', 'old'] as const).map((reg) => {
                      const active = taxRegime === reg;
                      return (
                        <Pressable
                          key={reg}
                          onPress={() => {
                            void impactLight();
                            setTaxRegime(reg);
                            void hrmsApi.updateTaxRegime(reg)
                              .then(() => {
                                void notifySuccess();
                                setSaveBanner({
                                  tone: 'success',
                                  text: `Switched tax declaration to ${reg.toUpperCase()} regime.`,
                                });
                              })
                              .catch((err: unknown) => {
                                void notifyError();
                                setSaveBanner({
                                  tone: 'error',
                                  text: err instanceof Error ? err.message : 'Unable to switch tax regime.',
                                });
                              });
                          }}
                          style={[
                            styles.chip,
                            {
                              minHeight: 44,
                              justifyContent: 'center',
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                            {reg === 'new' ? 'New Regime' : 'Old Regime'}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                }
                isLast
              />
            </GroupedSection>

            <AppButton
              label="Request Statutory / PAN / Aadhaar Update"
              variant="outline"
              onPress={() => router.push('/sheets/profile-change-request' as never)}
            />

            <GroupedSection header="Update Salary Bank Account (HR Verified)" disableViewToggle>
              <GroupedRow>
                <AppText variant="captionSemiBold">Bank Name</AppText>
                <TextInput
                  value={bankName}
                  onChangeText={setBankName}
                  placeholder="e.g. HDFC Bank / ICICI / SBI"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  autoCapitalize="words"
                  returnKeyType="next"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow>
                <AppText variant="captionSemiBold">Account Number</AppText>
                <TextInput
                  value={accountNumber}
                  onChangeText={setAccountNumber}
                  placeholder="Enter new salary account number"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="number-pad"
                  returnKeyType="next"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow>
                <AppText variant="captionSemiBold">IFSC / Bank Code / SWIFT</AppText>
                <TextInput
                  value={bankIfsc}
                  onChangeText={setBankIfsc}
                  placeholder="e.g. HDFC0001234"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  autoCapitalize="characters"
                  returnKeyType="next"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow>
                <AppText variant="captionSemiBold">Branch Name</AppText>
                <TextInput
                  value={bankBranch}
                  onChangeText={setBankBranch}
                  placeholder="Branch location"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  autoCapitalize="words"
                  returnKeyType="next"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow>
                <AppText variant="captionSemiBold">Account Holder Name</AppText>
                <TextInput
                  value={accountHolder}
                  onChangeText={setAccountHolder}
                  placeholder={fullName}
                  placeholderTextColor={theme.textMuted}
                  autoComplete="name"
                  textContentType="name"
                  autoCapitalize="words"
                  returnKeyType="next"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow isLast>
                <AppText variant="captionSemiBold">Reason / Note for HR</AppText>
                <TextInput
                  value={bankReason}
                  onChangeText={setBankReason}
                  placeholder="e.g. Switched salary bank account"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  autoCapitalize="sentences"
                  returnKeyType="done"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
            </GroupedSection>

            <AppButton
              label={bankRequestMutation.isPending ? 'Submitting...' : 'Submit Bank Update for HR Approval'}
              variant="primary"
              loading={bankRequestMutation.isPending}
              disabled={!bankName.trim() || !accountNumber.trim() || !bankIfsc.trim()}
              onPress={() => bankRequestMutation.mutate()}
            />
          </>
        )}
        </SwipeTabView>
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 32, gap: 14 },
  flex: { flex: 1 },
  photoCardWrap: {
    gap: 14,
  },
  photoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: {
    height: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
    marginTop: 4,
  },
  textarea: {
    minHeight: 76,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    textAlignVertical: 'top',
    marginTop: 4,
  },
});
