import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asStr, formatShortDate } from '@/components/ess/helpers';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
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
import { showErrorToast, showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { promptBiometricUnlock } from '@/services/biometric';
import { hrmsApi, type RevealedSensitiveProfile } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { type PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'] as const;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const BANK_ACCOUNT_REGEX = /^\d{9,18}$/;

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
  const [showPhotoUploader, setShowPhotoUploader] = useState(false);
  const [saveBanner, setSaveBanner] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Field-level inline validation errors
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const [emergPhoneErr, setEmergPhoneErr] = useState<string | null>(null);
  const [bankNameErr, setBankNameErr] = useState<string | null>(null);
  const [acctErr, setAcctErr] = useState<string | null>(null);
  const [ifscErr, setIfscErr] = useState<string | null>(null);

  // Sensitive bank update request fields
  const [bankName, setBankName] = useState('');
  const [bankBranch, setBankBranch] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [bankReason, setBankReason] = useState('');

  // Biometric-gated sensitive unmask state (30s auto-relock)
  const [revealed, setRevealed] = useState<RevealedSensitiveProfile | null>(null);
  const [revealSecondsLeft, setRevealSecondsLeft] = useState(0);
  const [revealing, setRevealing] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['ess-my-profile'],
    queryFn: () => hrmsApi.getMyProfile(),
  });

  const dashboardSnapshot = useQuery({
    queryKey: ['me-dashboard'],
    queryFn: () => hrmsApi.getDashboard(),
    staleTime: 60_000,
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

  // Auto-relock countdown for revealed PII
  useEffect(() => {
    if (revealSecondsLeft <= 0) {
      if (revealed) setRevealed(null);
      return;
    }
    const timer = setInterval(() => {
      setRevealSecondsLeft((prev) => {
        if (prev <= 1) {
          setRevealed(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [revealSecondsLeft, revealed]);

  const handleToggleRevealSensitive = async () => {
    if (revealed) {
      impactLight();
      setRevealed(null);
      setRevealSecondsLeft(0);
      return;
    }
    setRevealing(true);
    try {
      const bio = await promptBiometricUnlock('Verify identity to view bank & statutory IDs');
      let biometricVerified = bio.success;
      if (!bio.success) {
        if (bio.errorCode === 'not_available' || bio.errorCode === 'not_enrolled') {
          biometricVerified = false;
        } else {
          void notifyError();
          showErrorToast('Verification cancelled', bio.error || 'Sensitive fields remain masked.');
          return;
        }
      }
      const data = await hrmsApi.revealSensitiveProfile({
        reason: 'mobile_profile_unmask',
        biometricVerified,
      });
      void notifySuccess();
      setRevealed(data);
      setRevealSecondsLeft(Number(data.ttlSeconds || 30));
      showSuccessToast('Sensitive details unmasked', 'Auto-hides after 30 seconds for security.');
    } catch (err: unknown) {
      void notifyError();
      showErrorToast(
        'Unable to unmask',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setRevealing(false);
    }
  };

  const updateProfileMutation = useMutation({
    mutationFn: (overrideAvatar?: string) => {
      const initial = profileQuery.data || {};
      const payload: {
        phone?: string;
        gender?: string;
        emergencyContactName?: string;
        emergencyContactPhone?: string;
        emergencyContactRelation?: string;
        avatarUrl?: string;
      } = {};
      if (phone.trim() !== asStr(initial.phone).trim()) {
        payload.phone = phone.trim();
      }
      if (gender.trim() && gender.trim() !== asStr(initial.gender).trim()) {
        payload.gender = gender.trim();
      }
      if (emergName.trim() !== asStr(initial.emergencyContactName).trim()) {
        payload.emergencyContactName = emergName.trim();
      }
      if (emergPhone.trim() !== asStr(initial.emergencyContactPhone).trim()) {
        payload.emergencyContactPhone = emergPhone.trim();
      }
      if (emergRelation.trim() !== asStr(initial.emergencyContactRelation).trim()) {
        payload.emergencyContactRelation = emergRelation.trim();
      }
      if (overrideAvatar) {
        payload.avatarUrl = overrideAvatar;
      }
      // P4-HR09-010: Never send unchanged `address` on PUT /me/profile; address updates route via Profile Change Request.
      if (Object.keys(payload).length === 0) {
        return Promise.resolve(initial);
      }
      return hrmsApi.updateMyProfile(payload);
    },
    onSuccess: async (updated) => {
      void notifySuccess();
      setSaveBanner({ tone: 'success', text: 'Profile details updated successfully.' });
      showSuccessToast('Profile updated');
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
      const msg = err instanceof Error ? err.message : 'Unable to save profile changes.';
      setSaveBanner({ tone: 'error', text: msg });
      showErrorToast('Save failed', msg);
    },
  });

  const handleSavePersonal = () => {
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanEmerg = emergPhone.replace(/\D/g, '');
    let valid = true;
    if (phone.trim() && (cleanPhone.length < 7 || cleanPhone.length > 15)) {
      setPhoneErr('Enter a valid 7 to 15 digit phone number.');
      valid = false;
    } else {
      setPhoneErr(null);
    }
    if (emergPhone.trim() && (cleanEmerg.length < 7 || cleanEmerg.length > 15)) {
      setEmergPhoneErr('Enter a valid 7 to 15 digit emergency phone number.');
      valid = false;
    } else {
      setEmergPhoneErr(null);
    }
    if (!valid) {
      void notifyError();
      return;
    }
    updateProfileMutation.mutate(undefined);
  };

  const bankRequestMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createMyProfileChangeRequest({
        category: 'banking',
        changes: {
          bankName: bankName.trim(),
          ...(bankBranch.trim() ? { bankBranch: bankBranch.trim() } : {}),
          bankAccount: accountNumber.replace(/\s+/g, '').trim(),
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
      showSuccessToast('Bank update requested', 'HR will verify and approve your new payout account.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-my-profile'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-profile-requests'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      const msg = err instanceof Error ? err.message : 'Unable to submit bank details update.';
      setSaveBanner({ tone: 'error', text: msg });
      showErrorToast('Bank request failed', msg);
    },
  });

  const handleSubmitBankRequest = () => {
    const cleanAcct = accountNumber.replace(/\s+/g, '').trim();
    const cleanIfsc = bankIfsc.trim().toUpperCase();
    let valid = true;
    if (!bankName.trim()) {
      setBankNameErr('Bank name is required.');
      valid = false;
    } else {
      setBankNameErr(null);
    }
    if (!BANK_ACCOUNT_REGEX.test(cleanAcct)) {
      setAcctErr('Account number must be 9 to 18 digits.');
      valid = false;
    } else {
      setAcctErr(null);
    }
    if (!IFSC_REGEX.test(cleanIfsc)) {
      setIfscErr('Enter a valid 11-character Indian IFSC (e.g. HDFC0001234).');
      valid = false;
    } else {
      setIfscErr(null);
    }
    if (!valid) {
      void notifyError();
      return;
    }
    bankRequestMutation.mutate();
  };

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
              onPress: handleSavePersonal,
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
              ? 'Biometric-protected payout account & HR-verified bank changes'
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
            {/* Reference 6.21.46 PM Compact Tinted Profile Identity Header + On-Demand Camera Picker */}
            <View
              style={[
                styles.refProfileBanner,
                { backgroundColor: theme.bgBrandSoft, borderColor: theme.border },
              ]}
            >
              <View style={styles.photoHeaderRow}>
                <View style={styles.avatarCameraWrap}>
                  <TalentoAvatar name={fullName} avatarUrl={avatarPreview} size={72} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Change profile photo"
                    onPress={() => {
                      impactLight();
                      setShowPhotoUploader((v) => !v);
                    }}
                    style={[
                      styles.cameraBadgeBtn,
                      { backgroundColor: theme.bgSurface, borderColor: theme.border },
                    ]}
                  >
                    <AppSymbol name="camera" size={14} color={theme.textPrimary} weight="semibold" />
                  </Pressable>
                </View>
                <View style={styles.flex}>
                  <AppText variant="h2" numberOfLines={1}>{fullName}</AppText>
                  <AppText variant="captionSemiBold" color={theme.textSecondary} numberOfLines={1}>
                    {`${desigName} · ${deptName}`}
                  </AppText>
                  <View style={styles.locationMiniRow}>
                    <AppSymbol name="mappin.and.ellipse" size={13} color={theme.brandPrimary} />
                    <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                      {branchName}
                    </AppText>
                  </View>
                </View>
              </View>

              {showPhotoUploader ? (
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
              ) : null}
            </View>

            {/* Reference 6.21.46 PM 3 Pastel KPI Stat Tiles */}
            <View style={styles.profileStat3Row}>
              <View style={[styles.profileStatTile, { backgroundColor: theme.bgWarningSoft }]}>
                <AppSymbol name="calendar" size={18} color={theme.warning} />
                <AppText variant="h3" color={theme.textPrimary} tabular>
                  {String(dashboardSnapshot.data?.leaveSummary?.available ?? '—')}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  Leave Balance
                </AppText>
              </View>
              <View style={[styles.profileStatTile, { backgroundColor: theme.bgSuccessSoft }]}>
                <AppSymbol name="chart.line.uptrend" size={18} color={theme.success} />
                <AppText variant="h3" color={theme.textPrimary} tabular>
                  {dashboardSnapshot.data?.attendanceSummary?.weekHours != null
                    ? `${Number(dashboardSnapshot.data.attendanceSummary.weekHours).toFixed(0)}h`
                    : 'Active'}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  Week Hours
                </AppText>
              </View>
              <View style={[styles.profileStatTile, { backgroundColor: theme.bgDangerSoft }]}>
                <AppSymbol name="clock" size={18} color={theme.danger} />
                <AppText variant="h3" color={theme.textPrimary} tabular>
                  {String(dashboardSnapshot.data?.leaveSummary?.pendingRequests ?? 0)}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  Pending Req
                </AppText>
              </View>
            </View>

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
                <AppInput
                  label="Phone Number"
                  leadingIcon="phone"
                  value={phone}
                  onChangeText={(v) => {
                    setPhone(v);
                    if (phoneErr) setPhoneErr(null);
                  }}
                  placeholder="+91 98765 43210"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  keyboardType="phone-pad"
                  returnKeyType="next"
                  error={phoneErr}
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
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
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
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <AppText variant="captionSemiBold">Present Address</AppText>
                    <AppBadge label="HR VERIFIED" tone="info" />
                  </View>
                  <AppText variant="body" color={address.trim() ? theme.textPrimary : theme.textMuted} selectable>
                    {address.trim() || 'No residential address on file'}
                  </AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    Residential address updates require HR verification via a Profile Change Request.
                  </AppText>
                  <AppButton
                    testID="request-address-change-cta"
                    label="Request Address Change"
                    variant="outline"
                    onPress={() => router.push('/sheets/profile-change-request')}
                  />
                </View>
              </GroupedRow>
            </GroupedSection>

            <GroupedSection header="Emergency Contact (Private)" disableViewToggle>
              <GroupedRow>
                <AppInput
                  label="Contact Name"
                  leadingIcon="person"
                  value={emergName}
                  onChangeText={setEmergName}
                  placeholder="Full name"
                  autoComplete="name"
                  textContentType="name"
                  autoCapitalize="words"
                  returnKeyType="next"
                />
              </GroupedRow>
              <GroupedRow>
                <AppInput
                  label="Emergency Phone"
                  leadingIcon="phone"
                  value={emergPhone}
                  onChangeText={(v) => {
                    setEmergPhone(v);
                    if (emergPhoneErr) setEmergPhoneErr(null);
                  }}
                  placeholder="+91 98765 43210"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  keyboardType="phone-pad"
                  returnKeyType="next"
                  error={emergPhoneErr}
                />
              </GroupedRow>
              <GroupedRow isLast>
                <AppInput
                  label="Relationship"
                  value={emergRelation}
                  onChangeText={setEmergRelation}
                  placeholder="Spouse / Parent / Sibling"
                  autoComplete="off"
                  textContentType="none"
                  autoCapitalize="words"
                  returnKeyType="done"
                />
              </GroupedRow>
            </GroupedSection>

            <AppButton
              label={updateProfileMutation.isPending ? 'Saving...' : 'Save Contact & Private Details'}
              variant="primary"
              loading={updateProfileMutation.isPending}
              onPress={handleSavePersonal}
            />
          </>
        ) : (
          <>
            <AppCard padding={14} style={styles.unmaskCard}>
              <View style={styles.unmaskHeader}>
                <View style={styles.flex}>
                  <AppText variant="bodySemiBold">Protected Statutory & Bank Vault</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {revealed
                      ? `Unmasked securely · auto-locks in ${revealSecondsLeft}s`
                      : 'Masked by default · Verify biometrics to reveal full numbers'}
                  </AppText>
                </View>
                <Pressable
                  testID="profile-reveal-sensitive-btn"
                  accessibilityRole="button"
                  accessibilityLabel={revealed ? 'Hide sensitive bank and statutory numbers' : 'Reveal sensitive bank and statutory numbers'}
                  disabled={revealing}
                  onPress={() => void handleToggleRevealSensitive()}
                  style={[
                    styles.revealBtn,
                    {
                      backgroundColor: revealed ? theme.bgWarningSoft : theme.bgBrandSoft,
                      borderColor: revealed ? theme.warning : theme.brandPrimary,
                    },
                  ]}
                >
                  <AppSymbol
                    name={revealed ? 'eye.slash' : 'eye'}
                    size={16}
                    color={revealed ? theme.warning : theme.brandPrimary}
                    weight="semibold"
                  />
                  <AppText variant="captionSemiBold" color={revealed ? theme.warning : theme.brandPrimary}>
                    {revealing ? 'Verifying...' : revealed ? `Hide (${revealSecondsLeft}s)` : 'Reveal'}
                  </AppText>
                </Pressable>
              </View>
            </AppCard>

            <GroupedSection header="Current Salary Bank & Statutory IDs" disableViewToggle>
              <GroupedRow
                title="Bank Account"
                subtitle={asStr(statutory.bankName, 'Not added yet')}
                trailing={
                  <AppBadge
                    label={
                      revealed?.bankAccount
                        ? revealed.bankAccount
                        : asStr(statutory.bankAccountMasked, 'UNSET')
                    }
                    tone={statutory.bankAccountMasked || revealed?.bankAccount ? 'success' : 'warning'}
                  />
                }
              />
              <GroupedRow
                title="IFSC / Bank Code"
                trailing={
                  <AppText variant="captionSemiBold" selectable={Boolean(revealed)}>
                    {asStr(revealed?.bankIfsc || statutory.bankIfsc, '—')}
                  </AppText>
                }
              />
              <GroupedRow title="Branch" trailing={<AppText variant="caption">{asStr(revealed?.bankBranch || statutory.bankBranch, '—')}</AppText>} />
              <GroupedRow
                title="PAN"
                trailing={
                  <AppText variant="captionSemiBold" tabular selectable={Boolean(revealed)}>
                    {asStr(revealed?.pan || statutory.panMasked, '—')}
                  </AppText>
                }
              />
              <GroupedRow
                title="Aadhaar"
                trailing={
                  <AppText variant="captionSemiBold" tabular selectable={Boolean(revealed)}>
                    {asStr(revealed?.aadhaar || statutory.aadhaarMasked, '—')}
                  </AppText>
                }
              />
              <GroupedRow
                title="UAN (EPF)"
                trailing={
                  <AppText variant="captionSemiBold" tabular selectable={Boolean(revealed)}>
                    {asStr(revealed?.uan || statutory.uanMasked, '—')}
                  </AppText>
                }
              />
              <GroupedRow
                title="PF Number"
                trailing={
                  <AppText variant="captionSemiBold" tabular selectable={Boolean(revealed)}>
                    {asStr(revealed?.pfNumber || statutory.pfNumberMasked, '—')}
                  </AppText>
                }
              />
              <GroupedRow
                title="ESI Number"
                trailing={
                  <AppText variant="captionSemiBold" tabular selectable={Boolean(revealed)}>
                    {asStr(revealed?.esiNumber || statutory.esiNumberMasked, '—')}
                  </AppText>
                }
              />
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
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            void impactLight();
                            setTaxRegime(reg);
                            void hrmsApi.updateTaxRegime(reg)
                              .then(() => {
                                void notifySuccess();
                                showSuccessToast(
                                  'Tax regime updated',
                                  `Switched to ${reg.toUpperCase()} Regime for current FY.`
                                );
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
                <AppInput
                  label="Bank Name"
                  required
                  value={bankName}
                  onChangeText={(v) => {
                    setBankName(v);
                    if (bankNameErr) setBankNameErr(null);
                  }}
                  placeholder="e.g. HDFC Bank / ICICI / SBI"
                  autoCapitalize="words"
                  returnKeyType="next"
                  error={bankNameErr}
                />
              </GroupedRow>
              <GroupedRow>
                <AppInput
                  label="Account Number"
                  required
                  value={accountNumber}
                  onChangeText={(v) => {
                    setAccountNumber(v.replace(/[^0-9\s]/g, ''));
                    if (acctErr) setAcctErr(null);
                  }}
                  placeholder="Enter 9–18 digit salary account number"
                  keyboardType="number-pad"
                  maxLength={18}
                  returnKeyType="next"
                  error={acctErr}
                />
              </GroupedRow>
              <GroupedRow>
                <AppInput
                  label="IFSC Code"
                  required
                  value={bankIfsc}
                  onChangeText={(v) => {
                    setBankIfsc(v.toUpperCase());
                    if (ifscErr) setIfscErr(null);
                  }}
                  placeholder="e.g. HDFC0001234"
                  autoCapitalize="characters"
                  maxLength={11}
                  returnKeyType="next"
                  helperText="11-character RBI Indian Financial System Code"
                  error={ifscErr}
                />
              </GroupedRow>
              <GroupedRow>
                <AppInput
                  label="Branch Name"
                  value={bankBranch}
                  onChangeText={setBankBranch}
                  placeholder="Branch location"
                  autoCapitalize="words"
                  returnKeyType="next"
                />
              </GroupedRow>
              <GroupedRow>
                <AppInput
                  label="Account Holder Name"
                  value={accountHolder}
                  onChangeText={setAccountHolder}
                  placeholder={fullName}
                  autoComplete="name"
                  textContentType="name"
                  autoCapitalize="words"
                  returnKeyType="next"
                />
              </GroupedRow>
              <GroupedRow isLast>
                <AppInput
                  label="Reason / Note for HR"
                  value={bankReason}
                  onChangeText={setBankReason}
                  placeholder="e.g. Switched salary bank account"
                  autoCapitalize="sentences"
                  maxLength={160}
                  showCounter
                  returnKeyType="done"
                />
              </GroupedRow>
            </GroupedSection>

            <AppButton
              label={bankRequestMutation.isPending ? 'Submitting...' : 'Submit Bank Update for HR Approval'}
              variant="primary"
              loading={bankRequestMutation.isPending}
              disabled={!bankName.trim() || !accountNumber.trim() || !bankIfsc.trim()}
              onPress={handleSubmitBankRequest}
            />
          </>
        )}
        </SwipeTabView>
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 32, gap: 16 },
  flex: { flex: 1 },
  photoCardWrap: {
    gap: 14,
  },
  refProfileBanner: {
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 14,
  },
  avatarCameraWrap: {
    position: 'relative',
  },
  cameraBadgeBtn: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  profileStat3Row: {
    flexDirection: 'row',
    gap: 10,
  },
  profileStatTile: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 20,
    alignItems: 'center',
    gap: 4,
  },
  photoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  unmaskCard: {
    gap: 10,
  },
  unmaskHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  revealBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: 1,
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
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
