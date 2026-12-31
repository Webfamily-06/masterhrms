import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { asStr, formatShortDate, statusTone } from '@/components/ess/helpers';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { useAppTheme } from '@/hooks/use-app-theme';
import { apiUpload } from '@/services/api';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { type PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import {
  BUG_REPORT_CATEGORIES,
  collectSafeDiagnostics,
  submitBugReport,
  type BugReportCategory,
  type BugReportSeverity,
} from '@/common-flows/bug-report/bug-report-service';

const SEVERITIES: Array<{ id: BugReportSeverity; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'critical', label: 'Critical' },
];

const MAX_BUG_SCREENSHOT_BYTES = 5 * 1024 * 1024;
const ALLOWED_SCREENSHOT_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const ALLOWED_SCREENSHOT_EXT_RE = /\.(png|jpe?g|webp)$/i;

export default function BugReportSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<BugReportCategory>('other');
  const [severity, setSeverity] = useState<BugReportSeverity>('medium');
  const [screenshotFile, setScreenshotFile] = useState<PickedProofAttachment | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [uploadingShot, setUploadingShot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const historyQuery = useQuery({
    queryKey: ['my-bug-reports'],
    queryFn: () => hrmsApi.getMyBugReports(),
    retry: false,
  });

  const diagnostics = React.useMemo(() => collectSafeDiagnostics('/sheets/bug-report'), []);

  const handleUploadScreenshot = async (picked: PickedProofAttachment) => {
    setErrorMsg(null);
    const cleanMime = String(picked.mimeType || '').trim().toLowerCase();
    const cleanName = String(picked.name || '').trim();
    if (typeof picked.size === 'number' && picked.size > MAX_BUG_SCREENSHOT_BYTES) {
      const msg = 'Screenshot must be 5 MB or smaller.';
      setErrorMsg(msg);
      throw new Error(msg);
    }
    if (
      (cleanMime && !ALLOWED_SCREENSHOT_MIMES.has(cleanMime)) ||
      (!cleanMime && cleanName && !ALLOWED_SCREENSHOT_EXT_RE.test(cleanName))
    ) {
      const msg = 'Only PNG, JPEG, or WebP screenshots are supported.';
      setErrorMsg(msg);
      throw new Error(msg);
    }

    setUploadingShot(true);
    try {
      const fd = new FormData();
      const sourceUri = picked.uri || picked.dataUrl;
      if (Platform.OS === 'web') {
        const blob = await fetch(sourceUri).then((r) => r.blob());
        if (blob.size > MAX_BUG_SCREENSHOT_BYTES) {
          throw new Error('Screenshot must be 5 MB or smaller.');
        }
        fd.append('screenshot', blob, picked.name || `bug-${Date.now()}.png`);
      } else {
        fd.append('screenshot', {
          uri: sourceUri,
          name: picked.name || `bug-${Date.now()}.jpg`,
          type: picked.mimeType || 'image/jpeg',
        } as unknown as Blob);
      }

      const json = await apiUpload<{ data?: { screenshotUrl?: string }; error?: string }>(
        '/api/v1/common/bug-reports/upload-screenshot',
        fd
      );
      if (!json?.data?.screenshotUrl) {
        throw new Error(json?.error || 'Screenshot upload failed');
      }
      setScreenshotUrl(json.data.screenshotUrl);
      setScreenshotFile(picked);
    } catch (err: unknown) {
      setScreenshotFile(null);
      setScreenshotUrl(null);
      const message = err instanceof Error ? err.message : 'Unable to attach screenshot.';
      setErrorMsg(message);
      throw new Error(message);
    } finally {
      setUploadingShot(false);
    }
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (title.trim().length < 3) {
      setErrorMsg('Please enter a short bug title (at least 3 characters).');
      void notifyError();
      return;
    }
    if (description.trim().length < 10) {
      setErrorMsg('Please describe what happened in at least 10 characters.');
      void notifyError();
      return;
    }
    setBusy(true);
    try {
      const res = await submitBugReport({
        title: title.trim(),
        description: description.trim(),
        category,
        severity,
        affectedModule: category,
        screenshotUrl,
        diagnostics,
      });
      setSubmittedRef(res.referenceId);
      await queryClient.invalidateQueries({ queryKey: ['my-bug-reports'] });
      void notifySuccess();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit bug report right now.');
      void notifyError();
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheetFrame
      title="Report a Bug"
      variant="sheet"
      onClose={() => router.canGoBack() && router.back()}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {submittedRef ? (
            <AppCard padding={20} style={styles.successCard}>
              <View style={[styles.successIcon, { backgroundColor: theme.bgSuccessSoft }]}>
                <AppSymbol name="checkmark.circle" size={34} color={theme.success} weight="semibold" filled />
              </View>
              <AppText variant="h2" style={styles.center}>
                Bug Report Submitted
              </AppText>
              <AppText variant="body" color={theme.textSecondary} style={styles.center}>
                Thank you for helping improve Master HRMS. Our engineering team received your safe diagnostic report.
              </AppText>
              <AppBadge label={`REF: ${submittedRef}`} tone="success" />
              <AppButton
                label="Done"
                variant="primary"
                onPress={() => router.canGoBack() && router.back()}
              />
            </AppCard>
          ) : (
            <>
              <View style={styles.field}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Category
                </AppText>
                <View style={styles.chipWrap}>
                  {BUG_REPORT_CATEGORIES.map((c) => {
                    const active = category === c.id;
                    return (
                      <Pressable
                        key={c.id}
                        accessibilityRole="button"
                        onPress={() => {
                          void impactLight();
                          setCategory(c.id);
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="micro"
                          color={active ? theme.textOnBrand : theme.textPrimary}
                        >
                          {c.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.field}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Severity
                </AppText>
                <View style={styles.sevRow}>
                  {SEVERITIES.map((s) => {
                    const active = severity === s.id;
                    return (
                      <Pressable
                        key={s.id}
                        accessibilityRole="button"
                        onPress={() => {
                          void impactLight();
                          setSeverity(s.id);
                        }}
                        style={[
                          styles.sevPill,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="micro"
                          color={active ? theme.textOnBrand : theme.textPrimary}
                        >
                          {s.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.field}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Summary Title *
                </AppText>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g., Attendance punch button unresponsive"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  autoCapitalize="sentences"
                  returnKeyType="next"
                  maxLength={180}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.bgSurface,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  What happened? *
                </AppText>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Steps to reproduce and what you expected to happen..."
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  autoCapitalize="sentences"
                  returnKeyType="default"
                  maxLength={4000}
                  style={[
                    styles.textarea,
                    {
                      backgroundColor: theme.bgSurface,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
              </View>

              {/* Optional Screenshot Attachment */}
              <AnimatedMobileFileUpload
                compact
                title="Attach screenshot"
                subtitle="Upload an image showing the issue"
                attachment={screenshotFile}
                onAttach={handleUploadScreenshot}
                onRemove={() => {
                  setScreenshotFile(null);
                  setScreenshotUrl(null);
                }}
                sources={['library', 'camera']}
                disabled={uploadingShot || busy}
              />

              {/* Transparent Safe Diagnostic Summary (Zero PII/Tokens) */}
              <AppCard padding={14} style={styles.diagCard}>
                <View style={styles.diagHeader}>
                  <AppSymbol name="shield.checkmark" size={16} color={theme.accentInfo} weight="medium" />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Safe Diagnostics Attached (No passwords or tokens)
                  </AppText>
                </View>
                <AppText variant="micro" color={theme.textSecondary}>
                  App v{diagnostics.appVersion} · {diagnostics.platform.toUpperCase()} ({diagnostics.osVersion}) ·{' '}
                  {diagnostics.deviceModel} · Network: {diagnostics.networkStatus}
                </AppText>
              </AppCard>

              {errorMsg ? (
                <View style={[styles.errBox, { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger }]}>
                  <AppText variant="captionSemiBold" color={theme.danger}>
                    {errorMsg}
                  </AppText>
                </View>
              ) : null}

              <AppButton
                label="Submit Bug Report"
                variant="primary"
                loading={busy}
                disabled={uploadingShot}
                onPress={() => void handleSubmit()}
              />

              {(historyQuery.data || []).length > 0 ? (
                <AppCard padding={14} style={{ gap: 10 }}>
                  <AppText variant="cardTitle">Your Recent Bug Reports</AppText>
                  {(historyQuery.data || []).slice(0, 8).map((rep, idx) => {
                    const st = asStr(rep.status, 'OPEN').toUpperCase();
                    return (
                      <View
                        key={asStr(rep.id) || String(idx)}
                        style={{
                          paddingVertical: 8,
                          borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                          borderTopColor: theme.border,
                          gap: 4,
                        }}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <AppText variant="bodySemiBold" style={styles.flex} numberOfLines={1}>
                            {asStr(rep.title, 'Bug Report')}
                          </AppText>
                          <AppBadge label={st} tone={statusTone(st)} />
                        </View>
                        <AppText variant="micro" color={theme.textMuted}>
                          {asStr(rep.referenceId, 'REF')} · {asStr(rep.severity, 'medium').toUpperCase()} · {formatShortDate(rep.createdAt)}
                        </AppText>
                      </View>
                    );
                  })}
                </AppCard>
              ) : null}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: 20, gap: 16, paddingBottom: 40 },
  field: { gap: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sevRow: { flexDirection: 'row', gap: 8 },
  sevPill: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  textarea: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 108,
    fontSize: 16,
  },
  diagCard: { gap: 8 },
  diagHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  errBox: {
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  successCard: { alignItems: 'center', gap: 12 },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { textAlign: 'center' },
});
