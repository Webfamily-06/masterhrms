import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getApiBaseUrl } from '@/services/env';
import { getSecureItem, STORAGE_KEYS } from '@/services/storage';
import { Radius } from '@/theme/tokens';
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

export default function BugReportSheet() {
  const theme = useAppTheme();
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<BugReportCategory>('other');
  const [severity, setSeverity] = useState<BugReportSeverity>('medium');
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [screenshotPreviewUri, setScreenshotPreviewUri] = useState<string | null>(null);
  const [uploadingShot, setUploadingShot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const diagnostics = React.useMemo(() => collectSafeDiagnostics('/sheets/bug-report'), []);

  const handleAttachScreenshot = async () => {
    setErrorMsg(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
        allowsMultipleSelection: false,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setScreenshotPreviewUri(asset.uri);
      setUploadingShot(true);

      const token = await getSecureItem(STORAGE_KEYS.AUTH_TOKEN);
      const base = getApiBaseUrl().replace(/\/+$/, '');
      const fd = new FormData();
      if (Platform.OS === 'web') {
        const blob = await fetch(asset.uri).then((r) => r.blob());
        fd.append('screenshot', blob, asset.fileName || `bug-${Date.now()}.png`);
      } else {
        fd.append('screenshot', {
          uri: asset.uri,
          name: asset.fileName || `bug-${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
        } as unknown as Blob);
      }

      const resp = await fetch(`${base}/api/v1/common/bug-reports/upload-screenshot`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd,
      });
      const json = (await resp.json().catch(() => null)) as { data?: { screenshotUrl?: string }; error?: string } | null;
      if (!resp.ok || !json?.data?.screenshotUrl) {
        throw new Error(json?.error || 'Screenshot upload failed');
      }
      setScreenshotUrl(json.data.screenshotUrl);
      void notifySuccess();
    } catch (err: unknown) {
      setScreenshotPreviewUri(null);
      setScreenshotUrl(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to attach screenshot.');
      void notifyError();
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
              <AppCard padding={14} style={styles.diagCard}>
                <View style={styles.shotHeader}>
                  <View style={styles.diagHeader}>
                    <AppSymbol name="photo" size={16} color={theme.brandPrimary} weight="medium" />
                    <AppText variant="captionSemiBold" color={theme.textPrimary}>
                      Screenshot (Optional)
                    </AppText>
                  </View>
                  <View style={styles.shotActions}>
                    <AppButton
                      label={uploadingShot ? 'Uploading...' : screenshotUrl ? 'Replace' : 'Attach'}
                      variant="outline"
                      loading={uploadingShot}
                      onPress={() => void handleAttachScreenshot()}
                    />
                    {screenshotUrl ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setScreenshotUrl(null);
                          setScreenshotPreviewUri(null);
                        }}
                      >
                        <AppText variant="micro" color={theme.danger}>
                          Remove
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
                {screenshotPreviewUri ? (
                  <Image
                    source={{ uri: screenshotPreviewUri }}
                    style={[styles.shotPreview, { borderColor: theme.border }]}
                    contentFit="cover"
                  />
                ) : (
                  <AppText variant="micro" color={theme.textSecondary}>
                    Attach a screenshot from your device so Super Admin &amp; Engineering can reproduce faster.
                  </AppText>
                )}
              </AppCard>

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
                onPress={() => void handleSubmit()}
              />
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
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sevRow: { flexDirection: 'row', gap: 8 },
  sevPill: {
    flex: 1,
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
    fontSize: 15,
  },
  textarea: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 108,
    fontSize: 15,
  },
  diagCard: { gap: 8 },
  diagHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shotHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  shotActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shotPreview: {
    width: '100%',
    height: 140,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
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
