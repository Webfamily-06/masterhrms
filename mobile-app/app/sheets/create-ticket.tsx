import React, { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { AppButton } from '@/components/ui/app-button';
import { AppInput } from '@/components/ui/app-input';
import { AppText } from '@/components/ui/app-text';
import { FilterChipBar } from '@/components/ui/filter-chip-bar';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { type CreateMobileTicketPayload, hrmsApi } from '@/services/hrms-api';
import { type PickedProofAttachment } from '@/utils/attachment-picker';
import { notifyError, notifySuccess } from '@/utils/haptics';

export default function CreateTicketSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const taxonomyQuery = useQuery({
    queryKey: ['helpdesk-taxonomy'],
    queryFn: () => hrmsApi.getHelpdeskTaxonomy(),
    staleTime: 10 * 60_000,
  });

  const categories = useMemo(
    () =>
      taxonomyQuery.data?.categories || [
        'IT & Hardware',
        'Payroll & Salary',
        'Leave & Attendance',
        'HR Policies',
        'Workplace & Facilities',
      ],
    [taxonomyQuery.data]
  );

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<string>('IT & Hardware');
  const [subCategory, setSubCategory] = useState<string>('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [description, setDescription] = useState('');
  const [attachment, setAttachment] = useState<PickedProofAttachment | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [subjectErr, setSubjectErr] = useState<string | null>(null);
  const [descErr, setDescErr] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const subCategories = useMemo(() => {
    return taxonomyQuery.data?.subCategoriesByCategory?.[category] || [];
  }, [taxonomyQuery.data, category]);

  useEffect(() => {
    if (subCategories.length > 0 && !subCategories.includes(subCategory)) {
      setSubCategory(subCategories[0]);
    } else if (subCategories.length === 0) {
      setSubCategory('');
    }
  }, [category, subCategories, subCategory]);

  const priorities = useMemo(
    () =>
      taxonomyQuery.data?.priorities || [
        { key: 'low', label: 'Low', slaHours: 48 },
        { key: 'medium', label: 'Medium', slaHours: 24 },
        { key: 'high', label: 'High', slaHours: 12 },
        { key: 'urgent', label: 'Urgent', slaHours: 4 },
      ],
    [taxonomyQuery.data]
  );

  const createMutation = useMutation({
    mutationFn: async (payload: CreateMobileTicketPayload) => {
      let uploadedUrl: string | undefined;
      if (attachment?.uri) {
        setUploadingFile(true);
        try {
          const uploaded = await hrmsApi.uploadPersonalFile({
            uri: attachment.uri,
            name: attachment.name || 'ticket-attachment',
            mimeType: attachment.mimeType || 'image/jpeg',
            sizeBytes: attachment.size,
          });
          const rec = (uploaded?.data as Record<string, unknown>) || uploaded;
          const url = String(rec?.url || rec?.downloadUrl || rec?.streamUrl || '').trim();
          if (url) uploadedUrl = url;
        } finally {
          setUploadingFile(false);
        }
      }
      return hrmsApi.createMobileTicket({
        ...payload,
        ...(uploadedUrl ? { attachmentUrl: uploadedUrl } : {}),
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      showSuccessToast('Support ticket raised', 'Our support desk has received your request.');
      await queryClient.invalidateQueries({ queryKey: ['mobile-tickets'] });
      router.back();
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Unable to submit ticket.';
      setErrorMsg(msg);
      void notifyError();
      showErrorToast('Ticket submission failed', msg);
    },
  });

  const handleSubmit = () => {
    setErrorMsg(null);
    let valid = true;
    if (subject.trim().length < 3) {
      setSubjectErr('Enter a subject (at least 3 characters).');
      valid = false;
    } else {
      setSubjectErr(null);
    }
    if (description.trim().length < 5) {
      setDescErr('Describe the issue (at least 5 characters).');
      valid = false;
    } else {
      setDescErr(null);
    }
    if (!valid) {
      void notifyError();
      return;
    }
    createMutation.mutate({
      subject: subject.trim(),
      category,
      subCategory: subCategory || undefined,
      priority,
      description: description.trim(),
    });
  };

  return (
    <View
      style={[
        styles.root,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: 'New Support Ticket' }} />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'cancel',
            icon: 'xmark',
            accessibilityLabel: 'Cancel',
            disabled: createMutation.isPending || uploadingFile,
            onPress: () => router.back(),
          },
        ]}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'submit',
            icon: 'checkmark',
            accessibilityLabel: 'Submit Ticket',
            disabled: createMutation.isPending || uploadingFile || !subject.trim() || !description.trim(),
            onPress: handleSubmit,
          },
        ]}
      />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        extraScrollHeight={104}
      >
        <GroupedSection title="Ticket Classification" disableViewToggle>
          <GroupedRow>
            <AppText variant="captionSemiBold">Category</AppText>
            <View style={styles.chipWrap}>
              <FilterChipBar
                options={categories.map((cat) => ({ value: cat, label: cat }))}
                value={category}
                onChange={setCategory}
              />
            </View>
          </GroupedRow>

          {subCategories.length > 0 ? (
            <GroupedRow>
              <AppText variant="captionSemiBold">Sub-Category</AppText>
              <View style={styles.chipWrap}>
                <FilterChipBar
                  options={subCategories.map((sub) => ({ value: sub, label: sub }))}
                  value={subCategory}
                  onChange={setSubCategory}
                />
              </View>
            </GroupedRow>
          ) : null}

          <GroupedRow isLast>
            <AppText variant="captionSemiBold">Priority & Target SLA</AppText>
            <View style={styles.chipWrap}>
              <FilterChipBar
                options={priorities.map((p) => ({
                  value: p.key as 'low' | 'medium' | 'high' | 'urgent',
                  label: `${p.label} (${p.slaHours}h)`,
                }))}
                value={priority}
                onChange={setPriority}
              />
            </View>
          </GroupedRow>
        </GroupedSection>

        <GroupedSection title="Issue Details" disableViewToggle>
          <GroupedRow>
            <AppInput
              label="Subject"
              required
              value={subject}
              onChangeText={(v) => {
                setSubject(v);
                if (subjectErr) setSubjectErr(null);
              }}
              autoCapitalize="sentences"
              maxLength={150}
              showCounter
              returnKeyType="next"
              placeholder="Brief summary of the issue"
              error={subjectErr}
            />
          </GroupedRow>
          <GroupedRow>
            <AppInput
              variant="multiline"
              label="Description"
              required
              value={description}
              onChangeText={(v) => {
                setDescription(v);
                if (descErr) setDescErr(null);
              }}
              autoCapitalize="sentences"
              maxLength={500}
              showCounter
              placeholder="Explain steps, screenshots, or urgency..."
              error={descErr}
            />
          </GroupedRow>
          <GroupedRow isLast>
            <AnimatedMobileFileUpload
              compact
              title="Supporting attachment (Optional)"
              subtitle="Screenshot or PDF document"
              attachment={attachment}
              onAttach={(file) => {
                setAttachment(file);
                setErrorMsg(null);
              }}
              onRemove={() => setAttachment(null)}
              sources={['library', 'camera', 'document']}
              disabled={createMutation.isPending || uploadingFile}
            />
          </GroupedRow>
        </GroupedSection>

        {errorMsg ? (
          <AppText variant="captionSemiBold" color={theme.danger}>
            {errorMsg}
          </AppText>
        ) : null}

        <AppButton
          label={
            uploadingFile
              ? 'Uploading Attachment...'
              : createMutation.isPending
                ? 'Submitting Ticket...'
                : 'Submit Support Ticket'
          }
          variant="primary"
          loading={createMutation.isPending || uploadingFile}
          onPress={handleSubmit}
        />
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 36 },
  chipWrap: { marginTop: 8 },
});
