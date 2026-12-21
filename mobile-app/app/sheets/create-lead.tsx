import React, { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { type CreateMobileLeadPayload, hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

const STAGES = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost'] as const;
const PRIORITIES = ['low', 'medium', 'high'] as const;
const LEAD_SOURCES = ['Inbound', 'Website', 'Referral', 'Outbound', 'Partner', 'LinkedIn'] as const;

export default function CreateLeadSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { leadId } = useLocalSearchParams<{ leadId?: string }>();
  const editLeadId = typeof leadId === 'string' && leadId.trim() ? leadId.trim() : undefined;

  const [title, setTitle] = useState('');
  const [contactName, setContactName] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [value, setValue] = useState('');
  const [stage, setStage] = useState<(typeof STAGES)[number]>('new');
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>('medium');
  const [source, setSource] = useState<string>('Inbound');
  const [nextFollowUp, setNextFollowUp] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const editLeadQuery = useQuery({
    queryKey: ['mobile-lead-detail', editLeadId],
    enabled: Boolean(editLeadId),
    queryFn: () => hrmsApi.getMobileLeadDetail(editLeadId!),
  });

  useEffect(() => {
    const ld = editLeadQuery.data;
    if (!ld) return;
    if (ld.title || ld.name) setTitle(String(ld.title || ld.name));
    if (ld.contactName || ld.name) setContactName(String(ld.contactName || ld.name));
    if (ld.company) setCompany(String(ld.company));
    if (ld.phone) setPhone(String(ld.phone));
    if (ld.email) setEmail(String(ld.email));
    if (ld.value !== undefined) setValue(String(ld.value || ''));
    if (ld.stage) {
      const normalized = String(ld.stage).toLowerCase();
      if ((STAGES as readonly string[]).includes(normalized)) {
        setStage(normalized as (typeof STAGES)[number]);
      }
    }
    if (ld.priority && (PRIORITIES as readonly string[]).includes(String(ld.priority).toLowerCase())) {
      setPriority(String(ld.priority).toLowerCase() as (typeof PRIORITIES)[number]);
    }
    if (ld.source) setSource(String(ld.source));
    if (ld.notes) setNotes(String(ld.notes));
  }, [editLeadQuery.data]);

  const createMutation = useMutation({
    mutationFn: async (payload: CreateMobileLeadPayload): Promise<unknown> =>
      editLeadId
        ? hrmsApi.updateMobileLead(editLeadId, payload)
        : hrmsApi.createMobileLead(payload),
    onSuccess: async () => {
      notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['mobile-leads'] });
      router.back();
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save lead.');
      notifyError();
    },
  });

  const handleSubmit = () => {
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg('Lead title is required.');
      notifyError();
      return;
    }
    const numericValue = value.trim() ? Number(value.replace(/[^0-9.]/g, '')) : undefined;
    createMutation.mutate({
      title: title.trim(),
      contactName: contactName.trim() || undefined,
      company: company.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      value: Number.isFinite(numericValue) ? numericValue : undefined,
      stage,
      priority,
      source,
      nextFollowUp: nextFollowUp.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <View
      style={[
        styles.root,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: editLeadId ? 'Edit CRM Lead' : 'Add CRM Lead' }} />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'cancel',
            icon: 'xmark',
            accessibilityLabel: 'Cancel',
            disabled: createMutation.isPending,
            onPress: () => router.back(),
          },
        ]}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'save',
            icon: 'checkmark',
            accessibilityLabel: 'Save Lead',
            disabled: createMutation.isPending || !title.trim(),
            onPress: handleSubmit,
          },
        ]}
      />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        extraScrollHeight={104}
      >
          <GroupedSection title="Lead Details">
            <GroupedRow>
              <AppText variant="captionSemiBold">Deal / Lead Title *</AppText>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. Enterprise HRMS Annual License"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="sentences"
                returnKeyType="next"
                style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
            <GroupedRow>
              <AppText variant="captionSemiBold">Contact Name</AppText>
              <TextInput
                value={contactName}
                onChangeText={setContactName}
                placeholder="Primary contact"
                placeholderTextColor={theme.textMuted}
                autoComplete="name"
                textContentType="name"
                autoCapitalize="words"
                returnKeyType="next"
                style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
            <GroupedRow>
              <AppText variant="captionSemiBold">Company</AppText>
              <TextInput
                value={company}
                onChangeText={setCompany}
                placeholder="Organization name"
                placeholderTextColor={theme.textMuted}
                autoComplete="organization"
                textContentType="organizationName"
                autoCapitalize="words"
                returnKeyType="next"
                style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
            <GroupedRow>
              <View style={styles.rowTwo}>
                <View style={styles.flex}>
                  <AppText variant="captionSemiBold">Phone</AppText>
                  <TextInput
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    textContentType="telephoneNumber"
                    returnKeyType="next"
                    placeholder="+91..."
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={styles.flex}>
                  <AppText variant="captionSemiBold">Deal Value</AppText>
                  <TextInput
                    value={value}
                    onChangeText={setValue}
                    keyboardType="numeric"
                    returnKeyType="next"
                    placeholder="50000"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>
            </GroupedRow>
            <GroupedRow>
              <AppText variant="captionSemiBold">Email</AppText>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                placeholder="contact@company.com"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
          </GroupedSection>

          <GroupedSection title="Stage & Priority">
            <GroupedRow>
              <View style={styles.chipRow}>
                {STAGES.map((st) => {
                  const active = stage === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setStage(st)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {st.toUpperCase()}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </GroupedRow>
            <GroupedRow>
              <View style={styles.chipRow}>
                {PRIORITIES.map((pr) => {
                  const active = priority === pr;
                  return (
                    <Pressable
                      key={pr}
                      onPress={() => setPriority(pr)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                          borderColor: active ? theme.accentInfo : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {pr.toUpperCase()}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </GroupedRow>
            <GroupedRow>
              <AppText variant="captionSemiBold">Lead Source</AppText>
              <View style={styles.chipRow}>
                {LEAD_SOURCES.map((src) => {
                  const active = source === src;
                  return (
                    <Pressable
                      key={src}
                      onPress={() => setSource(src)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {src}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </GroupedRow>
            <GroupedRow>
              <AppText variant="captionSemiBold">Next Follow-Up Date (Optional)</AppText>
              <TextInput
                value={nextFollowUp}
                onChangeText={setNextFollowUp}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
            <GroupedRow>
              <AppText variant="captionSemiBold">Notes</AppText>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                multiline
                autoCapitalize="sentences"
                placeholder="Context, requirements, next follow-up..."
                placeholderTextColor={theme.textMuted}
                style={[styles.textArea, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
          </GroupedSection>

          {errorMsg ? (
            <AppText variant="captionSemiBold" color={theme.danger}>
              {errorMsg}
            </AppText>
          ) : null}

          {Platform.OS === 'web' ? (
            <AppButton
              label={createMutation.isPending ? 'Saving Lead...' : editLeadId ? 'Update Lead' : 'Create Lead'}
              variant="primary"
              loading={createMutation.isPending}
              onPress={handleSubmit}
            />
          ) : null}
        </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 36 },
  rowTwo: { flexDirection: 'row', gap: 10 },
  input: {
    height: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  textArea: {
    minHeight: 76,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
