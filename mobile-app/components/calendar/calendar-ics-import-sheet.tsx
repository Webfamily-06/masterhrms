import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ApiError } from '@/services/api';
import { hrmsApi, type IcsImportResponse } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { formatDateLongInTimeZone, formatTimeInTimeZone } from '@/utils/calendar';
import {
  formatByteSizeLabel,
  formatIcsImportSummaryText,
  mapIcsImportErrorMessage,
  MAX_ICS_CLIENT_BYTES,
  validateIcsContentClient,
} from '@/utils/calendar-wave6-helpers';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

interface CalendarIcsImportSheetProps {
  visible: boolean;
  viewerTimeZone: string;
  availableCategories: string[];
  onClose: () => void;
  onImported?: (result: IcsImportResponse) => void;
}

const VISIBILITY_OPTIONS: ReadonlyArray<{
  value: 'team' | 'private' | 'organization';
  label: string;
}> = [
  { value: 'team', label: 'Team' },
  { value: 'private', label: 'Private' },
  { value: 'organization', label: 'Organization' },
];

export function CalendarIcsImportSheet({
  visible,
  viewerTimeZone,
  availableCategories,
  onClose,
  onImported,
}: CalendarIcsImportSheetProps) {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const [inputMode, setInputMode] = useState<'file' | 'paste'>('file');
  const [icsContent, setIcsContent] = useState('');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [readingFile, setReadingFile] = useState(false);

  const [category, setCategory] = useState('Events');
  const [visibility, setVisibility] = useState<'team' | 'private' | 'organization'>('team');

  const [bannerError, setBannerError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<IcsImportResponse | null>(null);

  const categoryChoices = useMemo(() => {
    const base = ['Events', 'Meetings', 'Training', 'Holidays', 'Leave', 'Birthdays'];
    const merged = new Set<string>(base);
    for (const c of availableCategories) {
      if (c && merged.size < 7) merged.add(c);
    }
    return Array.from(merged);
  }, [availableCategories]);

  const clientValidation = useMemo(
    () => (icsContent.trim() ? validateIcsContentClient(icsContent) : null),
    [icsContent]
  );

  const currentStep = useMemo(() => {
    if (lastResult && !lastResult.dryRun) return 3;
    if (lastResult && lastResult.dryRun) return 2;
    return 1;
  }, [lastResult]);

  const stepLabel =
    currentStep === 3
      ? 'Step 3 of 3 · Import complete'
      : currentStep === 2
        ? 'Step 2 of 3 · Review dry-run preview'
        : 'Step 1 of 3 · Select or paste .ics file';

  const handleReset = () => {
    setIcsContent('');
    setSelectedFileName(null);
    setBannerError(null);
    setLastResult(null);
  };

  const handlePickIcsFile = async () => {
    setBannerError(null);
    setReadingFile(true);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['text/calendar', 'application/octet-stream', '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) {
        return;
      }

      const asset = picked.assets[0];
      if (typeof asset.size === 'number' && asset.size > MAX_ICS_CLIENT_BYTES) {
        setBannerError(
          `Selected file (${formatByteSizeLabel(asset.size)}) exceeds the 2 MB maximum limit.`
        );
        void notifyError();
        return;
      }

      let rawText = '';
      if (Platform.OS === 'web') {
        const webFile = (asset as { file?: { text?: () => Promise<string> } }).file;
        if (webFile && typeof webFile.text === 'function') {
          rawText = await webFile.text();
        } else if (asset.uri) {
          const resp = await fetch(asset.uri);
          rawText = await resp.text();
        }
      } else if (asset.uri) {
        rawText = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.UTF8,
        });
      }

      const validation = validateIcsContentClient(rawText);
      setSelectedFileName(asset.name || 'calendar.ics');
      setIcsContent(rawText);
      setLastResult(null);
      if (!validation.valid) {
        setBannerError(validation.error || 'Selected file is not a valid RFC 5545 .ics file.');
        void notifyError();
      } else {
        void impactLight();
      }
    } catch (err) {
      void notifyError();
      setBannerError(
        err instanceof Error ? err.message : 'Unable to read the selected .ics file.'
      );
    } finally {
      setReadingFile(false);
    }
  };

  const importMutation = useMutation({
    mutationFn: async (dryRun: boolean) => {
      const validation = validateIcsContentClient(icsContent);
      if (!validation.valid) {
        throw new Error(validation.error || 'Invalid .ics content.');
      }
      return hrmsApi.importCalendarIcs({
        icsContent,
        category,
        defaultTimezone: viewerTimeZone,
        visibility,
        dryRun,
      });
    },
    onSuccess: async (res) => {
      setBannerError(null);
      setLastResult(res);
      if (!res.dryRun) {
        await notifySuccess();
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['calendar-events'] }),
          queryClient.invalidateQueries({ queryKey: ['calendar-composite-events'] }),
          queryClient.invalidateQueries({ queryKey: ['calendar-categories'] }),
          queryClient.invalidateQueries({ queryKey: ['hr-meetings-list'] }),
          queryClient.invalidateQueries({ queryKey: ['ess-my-meetings'] }),
        ]);
        onImported?.(res);
      } else {
        void impactLight();
      }
    },
    onError: async (err) => {
      await notifyError();
      if (err instanceof ApiError) {
        setBannerError(
          mapIcsImportErrorMessage({
            code: err.code,
            status: err.status,
            message: err.message,
          })
        );
        return;
      }
      setBannerError(err instanceof Error ? err.message : 'Unable to import .ics calendar.');
    },
  });

  const canSubmit = Boolean(icsContent.trim()) && !readingFile && !importMutation.isPending;
  const isDryRunPending = importMutation.isPending && importMutation.variables === true;
  const isRealImportPending = importMutation.isPending && importMutation.variables === false;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: theme.scrim }]}
          onPress={onClose}
        >
          <Pressable
            style={[
              styles.sheet,
              { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleRow}>
                <View style={[styles.headerIconBox, { backgroundColor: theme.bgBrandSoft }]}>
                  <AppSymbol name="arrow.up.doc" size={18} color={theme.brandPrimary} />
                </View>
                <View style={styles.flex1}>
                  <AppText variant="cardTitle">Import .ICS Calendar</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    Built-in RFC 5545 bulk import (up to 2 MB / 500 events)
                  </AppText>
                </View>
              </View>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close ICS import sheet"
                style={styles.closeBtn}
              >
                <AppSymbol name="xmark.circle.fill" size={24} color={theme.textMuted} />
              </Pressable>
            </View>

            {/* Step Progress Visibility (UX Rule #10) */}
            <View style={styles.progressWrap}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                {stepLabel}
              </AppText>
              <View style={[styles.progressTrack, { backgroundColor: theme.bgSurfaceAlt }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor:
                        currentStep === 3 ? theme.success : theme.brandPrimary,
                      width:
                        currentStep === 3 ? '100%' : currentStep === 2 ? '66%' : '33%',
                    },
                  ]}
                />
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.scrollBody}
              contentContainerStyle={styles.scrollContent}
            >
              {/* Source Section */}
              <View style={styles.sectionGroup}>
                <SegmentedControl
                  options={[
                    { key: 'file', label: 'Pick .ics File' },
                    { key: 'paste', label: 'Paste .ics Text' },
                  ]}
                  value={inputMode}
                  onChange={(next) => {
                    void impactLight();
                    setInputMode(next);
                  }}
                />

                {inputMode === 'file' ? (
                  <AppCard padding={14} style={styles.innerCard}>
                    <View style={styles.fileCardHeader}>
                      <View style={styles.flex1}>
                        <AppText variant="bodySemiBold">
                          {selectedFileName || 'Choose an .ics file from device'}
                        </AppText>
                        <AppText variant="caption" color={theme.textSecondary}>
                          {clientValidation
                            ? `${formatByteSizeLabel(clientValidation.byteLength)} · ${clientValidation.eventCountEstimate} ${
                                clientValidation.eventCountEstimate === 1 ? 'event' : 'events'
                              } detected`
                            : 'Supports Google, Outlook, Apple iCloud, and RFC 5545 exports.'}
                        </AppText>
                      </View>
                      {selectedFileName ? (
                        <Pressable
                          onPress={handleReset}
                          accessibilityRole="button"
                          accessibilityLabel="Clear selected ICS file"
                          style={styles.clearBtn}
                        >
                          <AppText variant="captionSemiBold" color={theme.danger}>
                            Clear
                          </AppText>
                        </Pressable>
                      ) : null}
                    </View>

                    <AppButton
                      label={readingFile ? 'Reading .ics file...' : selectedFileName ? 'Choose Different .ics File' : 'Select .ics File'}
                      variant="outline"
                      loading={readingFile}
                      icon={<AppSymbol name="folder" size={16} color={theme.textPrimary} />}
                      onPress={() => {
                        void handlePickIcsFile();
                      }}
                    />
                  </AppCard>
                ) : (
                  <View style={styles.fieldBlock}>
                    <View style={styles.fieldLabelRow}>
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        Raw RFC 5545 .ics Content
                      </AppText>
                      {icsContent.trim() ? (
                        <Pressable
                          onPress={handleReset}
                          accessibilityRole="button"
                          accessibilityLabel="Clear pasted ICS content"
                          style={styles.inlineTextBtn}
                        >
                          <AppText variant="captionSemiBold" color={theme.danger}>
                            Clear
                          </AppText>
                        </Pressable>
                      ) : null}
                    </View>
                    <TextInput
                      value={icsContent}
                      onChangeText={(txt) => {
                        setIcsContent(txt);
                        setSelectedFileName(null);
                        setBannerError(null);
                        setLastResult(null);
                      }}
                      placeholder={'BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nSUMMARY:Quarterly Review\nDTSTART:20261222T100000Z\nDTEND:20261222T110000Z\nEND:VEVENT\nEND:VCALENDAR'}
                      placeholderTextColor={theme.textMuted}
                      multiline
                      autoCapitalize="none"
                      autoCorrect={false}
                      textAlignVertical="top"
                      style={[
                        styles.icsTextArea,
                        {
                          color: theme.textPrimary,
                          backgroundColor: theme.bgSurfaceAlt,
                          borderColor:
                            clientValidation && !clientValidation.valid
                              ? theme.danger
                              : theme.border,
                        },
                      ]}
                    />
                    {clientValidation && clientValidation.valid ? (
                      <AppText variant="caption" color={theme.success}>
                        Ready: {clientValidation.eventCountEstimate}{' '}
                        {clientValidation.eventCountEstimate === 1 ? 'event' : 'events'} (
                        {formatByteSizeLabel(clientValidation.byteLength)})
                      </AppText>
                    ) : null}
                  </View>
                )}
              </View>

              {/* Co-located Import Defaults Card (UX Rules #7 & #9) */}
              <AppCard padding={14} style={styles.innerCard}>
                <View style={styles.defaultsHeaderRow}>
                  <AppText variant="bodySemiBold">Import Defaults</AppText>
                  <View style={[styles.tzBadge, { backgroundColor: theme.bgSurfaceAlt }]}>
                    <AppSymbol name="globe" size={13} color={theme.brandPrimary} />
                    <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                      {viewerTimeZone}
                    </AppText>
                  </View>
                </View>

                <View style={styles.fieldBlock}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>
                    Category
                  </AppText>
                  <View style={styles.chipWrap}>
                    {categoryChoices.map((cat) => {
                      const active = category.toLowerCase() === cat.toLowerCase();
                      return (
                        <Pressable
                          key={cat}
                          onPress={() => {
                            void impactLight();
                            setCategory(cat);
                          }}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                              borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                            },
                          ]}
                        >
                          <AppText
                            variant="captionSemiBold"
                            color={active ? theme.brandPrimary : theme.textSecondary}
                          >
                            {cat}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.fieldBlock}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>
                    Visibility
                  </AppText>
                  <View style={styles.visibilityRow}>
                    {VISIBILITY_OPTIONS.map((opt) => {
                      const active = visibility === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() => {
                            void impactLight();
                            setVisibility(opt.value);
                          }}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          style={[
                            styles.visibilityPill,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                              borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                            },
                          ]}
                        >
                          <AppText
                            variant="captionSemiBold"
                            color={active ? theme.textOnBrand : theme.textSecondary}
                          >
                            {opt.label}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </AppCard>

              {/* Inline Loading Notice (UX Rule #4) */}
              {importMutation.isPending ? (
                <View style={[styles.statusBanner, { backgroundColor: theme.bgInfoSoft }]}>
                  <ActivityIndicator size="small" color={theme.accentInfo} />
                  <AppText variant="captionSemiBold" color={theme.accentInfo} style={styles.flex1}>
                    {isDryRunPending
                      ? 'Parsing RFC 5545 events & checking duplicates...'
                      : 'Importing events into your MasterHRMS calendar...'}
                  </AppText>
                </View>
              ) : null}

              {/* Error Banner */}
              {bannerError ? (
                <View
                  style={[
                    styles.statusBanner,
                    { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger, borderWidth: 1 },
                  ]}
                >
                  <AppSymbol name="exclamationmark.triangle" size={18} color={theme.danger} />
                  <AppText variant="captionSemiBold" color={theme.danger} style={styles.flex1}>
                    {bannerError}
                  </AppText>
                </View>
              ) : null}

              {/* Dry-Run Preview / Import Result Summary */}
              {lastResult ? (
                <AppCard
                  padding={14}
                  style={{
                    gap: 12,
                    borderColor: lastResult.dryRun ? theme.brandPrimary : theme.success,
                  }}
                >
                  <View style={styles.resultHeaderRow}>
                    <AppSymbol
                      name={lastResult.dryRun ? 'info.circle' : 'checkmark.circle.fill'}
                      size={20}
                      color={lastResult.dryRun ? theme.brandPrimary : theme.success}
                      filled={!lastResult.dryRun}
                    />
                    <View style={styles.flex1}>
                      <AppText variant="bodySemiBold">
                        {lastResult.dryRun ? 'Dry-Run Preview Ready' : 'Calendar Import Complete'}
                      </AppText>
                      <AppText variant="caption" color={theme.textSecondary}>
                        {formatIcsImportSummaryText(lastResult)}
                      </AppText>
                    </View>
                    <AppBadge
                      label={lastResult.dryRun ? 'Dry Run' : 'Imported'}
                      tone={lastResult.dryRun ? 'info' : 'success'}
                    />
                  </View>

                  {lastResult.calendarName ? (
                    <AppText variant="caption" color={theme.textSecondary}>
                      Source Calendar: {lastResult.calendarName}
                    </AppText>
                  ) : null}

                  <View style={styles.metricsGrid}>
                    <View style={[styles.metricTile, { backgroundColor: theme.bgSurfaceAlt }]}>
                      <AppText variant="cardTitle" tabular>
                        {lastResult.summary.totalParsed}
                      </AppText>
                      <AppText variant="micro" color={theme.textSecondary}>
                        Parsed
                      </AppText>
                    </View>
                    <View style={[styles.metricTile, { backgroundColor: theme.bgSuccessSoft }]}>
                      <AppText variant="cardTitle" color={theme.success} tabular>
                        {lastResult.dryRun
                          ? lastResult.summary.wouldImport
                          : lastResult.summary.imported}
                      </AppText>
                      <AppText variant="micro" color={theme.success}>
                        {lastResult.dryRun ? 'Will Import' : 'Imported'}
                      </AppText>
                    </View>
                    <View style={[styles.metricTile, { backgroundColor: theme.bgWarningSoft }]}>
                      <AppText variant="cardTitle" color={theme.warning} tabular>
                        {lastResult.summary.skippedDuplicates}
                      </AppText>
                      <AppText variant="micro" color={theme.warning}>
                        Duplicates
                      </AppText>
                    </View>
                    <View style={[styles.metricTile, { backgroundColor: theme.bgDangerSoft }]}>
                      <AppText variant="cardTitle" color={theme.danger} tabular>
                        {lastResult.summary.skippedInvalid}
                      </AppText>
                      <AppText variant="micro" color={theme.danger}>
                        Invalid
                      </AppText>
                    </View>
                  </View>

                  {lastResult.summary.errors.length > 0 ? (
                    <View style={[styles.errorsBox, { backgroundColor: theme.bgDangerSoft }]}>
                      <AppText variant="captionSemiBold" color={theme.danger}>
                        Skipped Entry Warnings ({lastResult.summary.errors.length})
                      </AppText>
                      {lastResult.summary.errors.slice(0, 5).map((errItem, idx) => (
                        <AppText
                          key={`ics-err-${errItem.index}-${idx}`}
                          variant="caption"
                          color={theme.danger}
                        >
                          • Entry #{errItem.index + 1}
                          {errItem.uid ? ` (${errItem.uid})` : ''}: {errItem.reason}
                        </AppText>
                      ))}
                      {lastResult.summary.errors.length > 5 ? (
                        <AppText variant="micro" color={theme.danger}>
                          +{lastResult.summary.errors.length - 5} more warnings
                        </AppText>
                      ) : null}
                    </View>
                  ) : null}

                  {lastResult.events.length > 0 ? (
                    <View style={styles.previewEventsWrap}>
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        Sample Events ({Math.min(6, lastResult.events.length)} of{' '}
                        {lastResult.events.length})
                      </AppText>
                      {lastResult.events.slice(0, 6).map((ev, idx) => {
                        const isDup = ev.action === 'skip_duplicate';
                        const dateStr = formatDateLongInTimeZone(ev.startDate, viewerTimeZone);
                        const timeStr = ev.allDay
                          ? 'All Day'
                          : formatTimeInTimeZone(ev.startDate, viewerTimeZone);
                        return (
                          <View
                            key={`${ev.sourceId || ev.uid}-${idx}`}
                            style={[
                              styles.previewEventRow,
                              { borderBottomColor: theme.borderSubtle },
                            ]}
                          >
                            <View style={styles.flex1}>
                              <AppText variant="bodySemiBold" numberOfLines={1}>
                                {ev.title}
                              </AppText>
                              <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                                {dateStr} · {timeStr}
                              </AppText>
                            </View>
                            <AppBadge
                              label={isDup ? 'Duplicate' : lastResult.dryRun ? 'Ready' : 'Imported'}
                              tone={isDup ? 'warning' : 'success'}
                            />
                          </View>
                        );
                      })}
                    </View>
                  ) : null}
                </AppCard>
              ) : null}
            </ScrollView>

            {/* Footer CTA Row (UX Rules #1 & #8 + Von Restorff single accent CTA) */}
            <View style={[styles.footerRow, { borderTopColor: theme.borderSubtle }]}>
              <AppButton
                label={isDryRunPending ? 'Previewing...' : 'Dry-Run Preview'}
                variant="outline"
                loading={isDryRunPending}
                disabled={!canSubmit}
                onPress={() => importMutation.mutate(true)}
                style={styles.flex1}
              />
              {lastResult && !lastResult.dryRun ? (
                <AppButton
                  label="Done"
                  variant="primary"
                  onPress={onClose}
                  style={styles.flex1}
                />
              ) : (
                <AppButton
                  label={isRealImportPending ? 'Importing...' : 'Import Events'}
                  variant="primary"
                  loading={isRealImportPending}
                  disabled={!canSubmit}
                  onPress={() => importMutation.mutate(false)}
                  style={styles.flex1}
                />
              )}
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  sheetTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressWrap: {
    gap: 6,
    marginBottom: 12,
  },
  progressTrack: {
    height: 6,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: Radius.full,
  },
  scrollBody: {
    maxHeight: 480,
  },
  scrollContent: {
    gap: 18,
    paddingBottom: 8,
  },
  sectionGroup: {
    gap: 12,
  },
  innerCard: {
    gap: 14,
  },
  fileCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  clearBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  inlineTextBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  fieldBlock: {
    gap: 6,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  icsTextArea: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 132,
    fontSize: 16,
  },
  defaultsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tzBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    maxWidth: 180,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  visibilityRow: {
    flexDirection: 'row',
    gap: 8,
  },
  visibilityPill: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.md,
  },
  resultHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metricTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: Radius.md,
    gap: 2,
  },
  errorsBox: {
    padding: 10,
    borderRadius: Radius.md,
    gap: 4,
  },
  previewEventsWrap: {
    gap: 6,
  },
  previewEventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 14,
    marginTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
