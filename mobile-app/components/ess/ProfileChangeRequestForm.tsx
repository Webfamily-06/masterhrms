import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { DatePickerField } from '@/components/ui/picker-fields';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

export type ProfileChangeCategory =
  | 'personal'
  | 'address'
  | 'emergency_contact'
  | 'banking'
  | 'tax_identity';

interface FieldSpec {
  key: string;
  label: string;
  placeholder: string;
  keyboardType?: 'default' | 'phone-pad' | 'number-pad';
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  maxLength?: number;
  multiline?: boolean;
  kind?: 'text' | 'date' | 'options';
  options?: { value: string; label: string }[];
}

export const PROFILE_CHANGE_CATEGORIES: { key: ProfileChangeCategory; label: string }[] = [
  { key: 'personal', label: 'Personal' },
  { key: 'address', label: 'Address' },
  { key: 'emergency_contact', label: 'Emergency' },
  { key: 'banking', label: 'Banking' },
  { key: 'tax_identity', label: 'Tax & ID' },
];

const CATEGORY_FIELDS: Record<ProfileChangeCategory, FieldSpec[]> = {
  personal: [
    { key: 'firstName', label: 'First Name', placeholder: 'e.g. John', autoCapitalize: 'words' },
    { key: 'lastName', label: 'Last Name', placeholder: 'e.g. Doe', autoCapitalize: 'words' },
    { key: 'dateOfBirth', label: 'Date of Birth', placeholder: 'YYYY-MM-DD', kind: 'date' },
    {
      key: 'gender',
      label: 'Gender',
      placeholder: 'Select gender',
      kind: 'options',
      options: [
        { value: 'male', label: 'Male' },
        { value: 'female', label: 'Female' },
        { value: 'other', label: 'Other' },
        { value: 'prefer_not_to_say', label: 'Prefer not to say' },
      ],
    },
    { key: 'phone', label: 'Contact Phone', placeholder: '+91 98765 43210', keyboardType: 'phone-pad', autoCapitalize: 'none' },
    {
      key: 'maritalStatus',
      label: 'Marital Status',
      placeholder: 'Select status',
      kind: 'options',
      options: [
        { value: 'single', label: 'Single' },
        { value: 'married', label: 'Married' },
        { value: 'divorced', label: 'Divorced' },
        { value: 'widowed', label: 'Widowed' },
      ],
    },
    {
      key: 'bloodGroup',
      label: 'Blood Group',
      placeholder: 'Select blood group',
      kind: 'options',
      options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => ({ value: bg, label: bg })),
    },
    { key: 'fatherOrSpouseName', label: 'Father / Spouse Name', placeholder: 'Full name', autoCapitalize: 'words' },
  ],
  address: [
    { key: 'addressLine1', label: 'Address Line 1', placeholder: 'House / Flat number, Street name', autoCapitalize: 'sentences' },
    { key: 'addressLine2', label: 'Address Line 2 (Optional)', placeholder: 'Apartment, Landmark', autoCapitalize: 'sentences' },
    { key: 'city', label: 'City', placeholder: 'City', autoCapitalize: 'words' },
    { key: 'district', label: 'District', placeholder: 'District', autoCapitalize: 'words' },
    { key: 'state', label: 'State', placeholder: 'State', autoCapitalize: 'words' },
    { key: 'postalCode', label: 'Postal Code', placeholder: 'e.g. 560001', autoCapitalize: 'characters' },
    { key: 'presentAddress', label: 'Present Address (Full Text)', placeholder: 'Complete current residential address', multiline: true, autoCapitalize: 'sentences' },
    { key: 'permanentAddress', label: 'Permanent Address (Full Text)', placeholder: 'Complete permanent residential address', multiline: true, autoCapitalize: 'sentences' },
  ],
  emergency_contact: [
    { key: 'emergencyContactName', label: 'Emergency Contact Full Name', placeholder: 'e.g. Jane Doe', autoCapitalize: 'words' },
    { key: 'emergencyContactRelationship', label: 'Relationship', placeholder: 'e.g. Spouse, Parent, Sibling', autoCapitalize: 'words' },
    { key: 'emergencyContactPhone', label: 'Emergency Phone Number', placeholder: '+91 98765 43210', keyboardType: 'phone-pad', autoCapitalize: 'none' },
  ],
  banking: [
    { key: 'bankName', label: 'Bank Name', placeholder: 'e.g. HDFC Bank, ICICI Bank', autoCapitalize: 'words' },
    { key: 'bankBranch', label: 'Branch Name', placeholder: 'e.g. Indiranagar, Bangalore', autoCapitalize: 'words' },
    { key: 'bankAccount', label: 'Account Number', placeholder: 'Enter new account number', keyboardType: 'number-pad', autoCapitalize: 'none' },
    { key: 'bankIfsc', label: 'IFSC Code', placeholder: 'e.g. HDFC0001234', autoCapitalize: 'characters', maxLength: 11 },
  ],
  tax_identity: [
    { key: 'pan', label: 'Permanent Account Number (PAN)', placeholder: 'e.g. ABCDE1234F', autoCapitalize: 'characters', maxLength: 10 },
    { key: 'aadhaar', label: 'Aadhaar Number', placeholder: '12 digit Aadhaar', keyboardType: 'number-pad', maxLength: 14 },
    { key: 'uan', label: 'Universal Account Number (UAN)', placeholder: '12 digit UAN', keyboardType: 'number-pad', maxLength: 12 },
    { key: 'esiNumber', label: 'ESI Number', placeholder: 'e.g. 31000123450000001', autoCapitalize: 'characters' },
    { key: 'pfNumber', label: 'PF Account Number', placeholder: 'e.g. MH/BAN/0000000/000', autoCapitalize: 'characters' },
  ],
};

export interface ProfileChangeInitialDraft {
  id: string;
  category: ProfileChangeCategory;
  changes: Record<string, string>;
  reason?: string;
  proofMediaId?: string;
}

interface Props {
  initialDraft?: ProfileChangeInitialDraft | null;
  onCancelEdit?: () => void;
  onCompleted?: (asDraft: boolean) => void;
}

export function ProfileChangeRequestForm({ initialDraft, onCancelEdit, onCompleted }: Props) {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const [category, setCategory] = useState<ProfileChangeCategory>(initialDraft?.category ?? 'personal');
  const [changes, setChanges] = useState<Record<string, string>>(initialDraft?.changes ?? {});
  const [proofMediaId, setProofMediaId] = useState(initialDraft?.proofMediaId ?? '');
  const [reason, setReason] = useState(initialDraft?.reason ?? '');
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialDraft) {
      setCategory(initialDraft.category);
      setChanges(initialDraft.changes);
      setProofMediaId(initialDraft.proofMediaId ?? '');
      setReason(initialDraft.reason ?? '');
      setErrMsg(null);
      setSuccessMsg(null);
    }
  }, [initialDraft]);

  const setField = (key: string, val: string) => {
    setChanges((prev) => ({ ...prev, [key]: val }));
  };

  const buildCleanedChanges = () => {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(changes)) {
      const trimmed = typeof v === 'string' ? v.trim() : '';
      if (trimmed) {
        clean[k] = k === 'pan' || k === 'bankIfsc' ? trimmed.toUpperCase() : trimmed;
      }
    }
    return clean;
  };

  const submitMutation = useMutation({
    mutationFn: async (asDraft: boolean) => {
      const cleanChanges = buildCleanedChanges();
      if (Object.keys(cleanChanges).length === 0) {
        throw new Error('Fill in at least one field to request a profile update.');
      }
      if (!asDraft && !reason.trim()) {
        throw new Error('Please provide a reason / verification note for HR approval.');
      }
      if (initialDraft?.id) {
        return hrmsApi.updateMyProfileChangeRequest(initialDraft.id, {
          changes: cleanChanges,
          proofMediaId: proofMediaId.trim() || undefined,
          reason: reason.trim() || undefined,
          submitNow: !asDraft,
        });
      }
      return hrmsApi.createMyProfileChangeRequest({
        category,
        changes: cleanChanges,
        proofMediaId: proofMediaId.trim() || undefined,
        reason: reason.trim() || undefined,
        isDraft: asDraft,
      });
    },
    onSuccess: async (_res, asDraft) => {
      void notifySuccess();
      setErrMsg(null);
      setSuccessMsg(
        asDraft
          ? 'Profile change request saved as draft.'
          : 'Change request submitted to HR for verification.'
      );
      if (!initialDraft) {
        setChanges({});
        setProofMediaId('');
        setReason('');
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-profile-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['me-team-approvals'] }),
      ]);
      onCompleted?.(asDraft);
    },
    onError: (err: unknown) => {
      void notifyError();
      setSuccessMsg(null);
      setErrMsg(err instanceof Error ? err.message : 'Unable to submit profile change request.');
    },
  });

  const fields = CATEGORY_FIELDS[category];

  return (
    <View style={styles.container}>
      {initialDraft ? (
        <View style={[styles.noticeBanner, { backgroundColor: theme.bgInfoSoft, borderColor: theme.border }]}>
          <AppText variant="captionSemiBold" color={theme.accentInfo}>
            Editing request ({category.replace('_', ' ').toUpperCase()})
          </AppText>
          {onCancelEdit ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setChanges({});
                setProofMediaId('');
                setReason('');
                onCancelEdit();
              }}
              style={styles.inlineLinkBtn}
            >
              <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                New Request
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.group}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            Request Category
          </AppText>
          <SegmentedControl
            scrollable
            value={category}
            onChange={(next) => {
              setCategory(next);
              setChanges({});
              setErrMsg(null);
            }}
            options={PROFILE_CHANGE_CATEGORIES}
          />
        </View>
      )}

      {(category === 'banking' || category === 'tax_identity') ? (
        <View style={[styles.noticeBanner, { backgroundColor: theme.bgWarningSoft, borderColor: theme.border }]}>
          <AppText variant="caption" color={theme.textPrimary}>
            Sensitive fields are masked in audit logs and verified by HR. Attach a cancelled cheque or government ID Media ID when submitting.
          </AppText>
        </View>
      ) : null}

      <View style={styles.group}>
        {fields.map((spec) => {
          const val = changes[spec.key] || '';
          if (spec.kind === 'date') {
            return (
              <View key={spec.key} style={styles.fieldBlock}>
                <AppText variant="captionSemiBold">{spec.label}</AppText>
                <DatePickerField value={val} onChange={(v) => setField(spec.key, v)} placeholder={spec.placeholder} />
              </View>
            );
          }
          if (spec.kind === 'options' && spec.options) {
            return (
              <View key={spec.key} style={styles.fieldBlock}>
                <AppText variant="captionSemiBold">{spec.label}</AppText>
                <View style={styles.chipWrap}>
                  {spec.options.map((opt) => {
                    const active = val === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => setField(spec.key, active ? '' : opt.value)}
                        style={[
                          styles.optionChip,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="bodySemiBold"
                          style={styles.optionText}
                          color={active ? theme.textOnBrand : theme.textPrimary}
                        >
                          {opt.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          }
          return (
            <View key={spec.key} style={styles.fieldBlock}>
              <AppText variant="captionSemiBold">{spec.label}</AppText>
              <TextInput
                value={val}
                onChangeText={(txt) => setField(spec.key, txt)}
                placeholder={spec.placeholder}
                placeholderTextColor={theme.textMuted}
                keyboardType={spec.keyboardType ?? 'default'}
                autoCapitalize={spec.autoCapitalize ?? 'sentences'}
                maxLength={spec.maxLength}
                multiline={spec.multiline}
                returnKeyType={spec.multiline ? 'default' : 'next'}
                style={[
                  spec.multiline ? styles.textarea : styles.input,
                  { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                ]}
              />
            </View>
          );
        })}
      </View>

      <View style={styles.group}>
        <View style={styles.fieldBlock}>
          <AppText variant="captionSemiBold">Supporting Proof Media ID (Optional)</AppText>
          <TextInput
            value={proofMediaId}
            onChangeText={setProofMediaId}
            placeholder="Paste Media ID from File Manager / Uploads"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            returnKeyType="next"
            style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
          />
        </View>

        <View style={styles.fieldBlock}>
          <AppText variant="captionSemiBold">Reason / Verification Note</AppText>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="Explain why this profile information needs updating..."
            placeholderTextColor={theme.textMuted}
            autoCapitalize="sentences"
            multiline
            returnKeyType="done"
            style={[styles.textarea, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
          />
        </View>
      </View>

      {errMsg ? <AppBadge label={errMsg} tone="danger" /> : null}
      {successMsg ? <AppBadge label={successMsg} tone="success" /> : null}

      <View style={styles.actionRow}>
        <View style={styles.actionBtnWrap}>
          <AppButton
            label="Save Draft"
            variant="soft"
            disabled={submitMutation.isPending}
            onPress={() => submitMutation.mutate(true)}
          />
        </View>
        <View style={styles.actionBtnWrap}>
          <AppButton
            label={initialDraft ? 'Resubmit Request' : 'Submit for Approval'}
            variant="primary"
            loading={submitMutation.isPending}
            onPress={() => submitMutation.mutate(false)}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  group: { gap: 12 },
  fieldBlock: { gap: 6 },
  noticeBanner: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inlineLinkBtn: {
    minHeight: 44,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optionChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: { fontSize: 16 },
  input: {
    minHeight: 48,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  textarea: {
    minHeight: 88,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtnWrap: {
    flex: 1,
  },
});
