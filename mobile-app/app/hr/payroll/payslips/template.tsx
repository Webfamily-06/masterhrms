import React, { useEffect, useRef, useState } from 'react';
import {
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asStr } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCurrency,
  PaydeskSectionCard,
  PaydeskSettingRow,
  PaydeskStatusPill,
} from '@/components/payroll-ui';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { PdfFileIcon } from '@/components/ui/file-type-icon';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MorphSegmentedControl,
  MotionPresence,
  RollingNumber,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { DarkTheme, FontFamily, LightTheme, Radius, Spacing } from '@/theme/tokens';

type TemplateToggleKey =
  | 'showYtdTotals'
  | 'showOvertimeDetail'
  | 'showLeaveBalance'
  | 'showEmployerStatutory'
  | 'showMaskedBank'
  | 'showAuthorizedSignature'
  | 'showHrNote'
  | 'showQrVerify';

const TEMPLATE_SWITCHES: Array<{
  key: TemplateToggleKey;
  title: string;
  subtitle: string;
  icon: AppSymbolName;
}> = [
  {
    key: 'showYtdTotals',
    title: 'Year-to-Date (YTD) Strip',
    subtitle: 'Display cumulative fiscal year gross, tax & net totals',
    icon: 'chart.line.uptrend',
  },
  {
    key: 'showOvertimeDetail',
    title: 'Overtime & Shift Breakdown',
    subtitle: 'Itemize approved overtime hours and shift allowances',
    icon: 'clock',
  },
  {
    key: 'showLeaveBalance',
    title: 'Leave Balance Summary',
    subtitle: 'Show remaining paid, sick, and casual leave days',
    icon: 'calendar',
  },
  {
    key: 'showEmployerStatutory',
    title: 'Employer Statutory Section',
    subtitle: 'Include employer EPF, ESIC, and gratuity accrual contributions',
    icon: 'shield.checkmark',
  },
  {
    key: 'showMaskedBank',
    title: 'Masked Bank Account',
    subtitle: 'Display last 4 digits of bank account and routing code',
    icon: 'creditcard',
  },
  {
    key: 'showAuthorizedSignature',
    title: 'Authorized Signatory Block',
    subtitle: 'Stamp digital payroll signatory name at footer',
    icon: 'pencil',
  },
  {
    key: 'showHrNote',
    title: 'Custom HR Message',
    subtitle: 'Append payroll team note or quarterly announcement',
    icon: 'megaphone',
  },
  {
    key: 'showQrVerify',
    title: 'QR Authenticity Stamp',
    subtitle: 'Embed tamper-evident verification QR code on PDF',
    icon: 'qrcode',
  },
];

// Brand document accent swatches (persisted as template.accentColor)
const ACCENT_SWATCHES = [
  { hex: '#0D6EFD', label: 'Primary Blue' },
  { hex: '#FF6B00', label: 'Brand Orange' },
  { hex: '#7C3AED', label: 'Royal Violet' },
  { hex: '#10B981', label: 'Emerald' },
  { hex: '#0284C7', label: 'Ocean Sky' },
  { hex: '#E11D48', label: 'Crimson' },
  { hex: '#D97706', label: 'Amber' },
  { hex: '#141519', label: 'Obsidian' },
] as const;

export default function PayslipTemplateScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const [previewMode, setPreviewMode] = useState<'pdf' | 'email'>('pdf');
  const rootAccentHex = (theme.mode === 'dark' ? DarkTheme : LightTheme).brandPrimary;
  const [accentColor, setAccentColor] = useState<string>(rootAccentHex);
  const [signatureName, setSignatureName] = useState('Authorized Payroll Signatory');
  const [hrNoteText, setHrNoteText] = useState('Thank you for your contributions.');
  const [emailSubject, setEmailSubject] = useState('Your Payslip for {{period}} is Ready');
  const [toggles, setToggles] = useState<Record<TemplateToggleKey, boolean>>({
    showYtdTotals: true,
    showOvertimeDetail: true,
    showLeaveBalance: true,
    showEmployerStatutory: true,
    showMaskedBank: true,
    showAuthorizedSignature: true,
    showHrNote: true,
    showQrVerify: true,
  });
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const lastNoticeRef = useRef<{ tone: 'success' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;
  const [saveState, setSaveState] = useState<MorphButtonState>('idle');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const templateQuery = useQuery({
    queryKey: ['paydesk-payslip-template'],
    queryFn: () => paydeskApi.getPayslipTemplate(),
    staleTime: 20_000,
  });

  useEffect(() => {
    const tpl = templateQuery.data;
    if (!tpl) return;
    if (asStr(tpl.accentColor)) setAccentColor(asStr(tpl.accentColor));
    if (asStr(tpl.signatureName)) setSignatureName(asStr(tpl.signatureName));
    if (asStr(tpl.hrNoteText)) setHrNoteText(asStr(tpl.hrNoteText));
    if (asStr(tpl.emailSubject)) setEmailSubject(asStr(tpl.emailSubject));
    setToggles({
      showYtdTotals: tpl.showYtdTotals !== false,
      showOvertimeDetail: tpl.showOvertimeDetail !== false,
      showLeaveBalance: tpl.showLeaveBalance !== false,
      showEmployerStatutory: tpl.showEmployerStatutory !== false,
      showMaskedBank: tpl.showMaskedBank !== false,
      showAuthorizedSignature: tpl.showAuthorizedSignature !== false,
      showHrNote: tpl.showHrNote !== false,
      showQrVerify: tpl.showQrVerify !== false,
    });
  }, [templateQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      paydeskApi.updatePayslipTemplate({
        accentColor,
        signatureName: signatureName.trim() || 'Authorized Payroll Signatory',
        hrNoteText: hrNoteText.trim(),
        emailSubject: emailSubject.trim() || 'Your Payslip for {{period}} is Ready',
        ...toggles,
      }),
    onMutate: () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setSaveState('loading');
    },
    onSuccess: async () => {
      setSaveState('success');
      saveTimerRef.current = setTimeout(() => setSaveState('idle'), 2200);
      setNotice({ tone: 'success', text: 'Payslip template saved and applied to future dispatches.' });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-payslip-template'] });
    },
    onError: (err: unknown) => {
      setSaveState('error');
      saveTimerRef.current = setTimeout(() => setSaveState('idle'), 2600);
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to save payslip template.',
      });
    },
  });

  const enabledCount = Object.values(toggles).filter(Boolean).length;

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'Payslip Template',
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={templateQuery.isRefetching}
            onRefresh={() => void templateQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <MotionPresence visible={Boolean(notice)}>
          {lastNoticeRef.current ? (
            <ExplainabilityNote
              tone={lastNoticeRef.current.tone === 'success' ? 'success' : 'danger'}
              message={lastNoticeRef.current.text}
              actionLabel="Dismiss"
              onActionPress={() => setNotice(null)}
            />
          ) : null}
        </MotionPresence>

        <SkeletonCrossfade isLoading={templateQuery.isLoading} skeleton={<PayrollSkeleton />}>
          {templateQuery.isError ? (
            <ErrorState
              message={
                templateQuery.error instanceof Error
                  ? templateQuery.error.message
                  : 'Unable to load payslip template.'
              }
              onRetry={() => void templateQuery.refetch()}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Live PDF | Email Preview Card */}
              <StaggerReveal index={0}>
                <PaydeskSectionCard
                  title="Live Preview"
                  subtitle="Instant visual preview reflecting accent color & toggles"
                  icon={previewMode === 'pdf' ? undefined : 'envelope'}
                  iconNode={previewMode === 'pdf' ? <PdfFileIcon size={18} /> : undefined}
                >
                  <MorphSegmentedControl<'pdf' | 'email'>
                    value={previewMode}
                    onChange={setPreviewMode}
                    options={[
                      { value: 'pdf', label: 'PDF Slip', icon: 'doc' },
                      { value: 'email', label: 'Email Dispatch', icon: 'envelope' },
                    ]}
                  />

                  {previewMode === 'pdf' ? (
                    <View
                      style={[
                        styles.previewSheet,
                        { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
                      ]}
                    >
                      <View style={[styles.previewAccentBar, { backgroundColor: accentColor }]} />
                      <View style={styles.previewBody}>
                        <View style={styles.previewTopRow}>
                          <View>
                            <AppText variant="bodySemiBold" color={theme.textPrimary}>
                              Master HRMS Enterprise
                            </AppText>
                            <AppText variant="micro" color={theme.textMuted}>
                              PAYSLIP · SAMPLE EMPLOYEE (EMP-1024)
                            </AppText>
                          </View>
                          <PaydeskStatusPill label="VERIFIED" tone="ready" showDot={false} />
                        </View>

                        <View
                          style={[
                            styles.previewNetBox,
                            { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
                          ]}
                        >
                          <AppText variant="micro" color={theme.textMuted}>
                            NET TAKE-HOME
                          </AppText>
                          <RollingNumber
                            formatted={formatCurrency(92450, 'INR')}
                            variant="h2"
                            color={accentColor}
                          />
                        </View>

                        <View style={styles.previewMetaGrid}>
                          {toggles.showYtdTotals ? (
                            <AppText variant="micro" color={theme.textSecondary}>
                              • YTD Net: {formatCurrency(832050, 'INR')}
                            </AppText>
                          ) : null}
                          {toggles.showOvertimeDetail ? (
                            <AppText variant="micro" color={theme.textSecondary}>
                              • Overtime: 6.5h @ 2.0x multiplier
                            </AppText>
                          ) : null}
                          {toggles.showLeaveBalance ? (
                            <AppText variant="micro" color={theme.textSecondary}>
                              • Leave Balance: 11.5 Paid Days Remaining
                            </AppText>
                          ) : null}
                          {toggles.showEmployerStatutory ? (
                            <AppText variant="micro" color={theme.textSecondary}>
                              • Employer EPF + Gratuity: {formatCurrency(4850, 'INR')}
                            </AppText>
                          ) : null}
                          {toggles.showMaskedBank ? (
                            <AppText variant="micro" color={theme.textSecondary}>
                              • Credited to HDFC ••••••4912
                            </AppText>
                          ) : null}
                        </View>

                        <View style={styles.previewFooterRow}>
                          <View style={styles.flexOne}>
                            {toggles.showAuthorizedSignature ? (
                              <AppText variant="micro" color={theme.textPrimary}>
                                Signed: {signatureName || 'Authorized Signatory'}
                              </AppText>
                            ) : null}
                            {toggles.showHrNote && hrNoteText ? (
                              <AppText variant="micro" color={theme.textMuted} numberOfLines={2}>
                                {hrNoteText}
                              </AppText>
                            ) : null}
                          </View>
                          {toggles.showQrVerify ? (
                            <View
                              style={[
                                styles.qrBadge,
                                { backgroundColor: theme.bgSurface, borderColor: theme.border },
                              ]}
                            >
                              <AppSymbol name="qrcode" size={22} color={theme.textPrimary} />
                            </View>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.previewSheet,
                        { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
                      ]}
                    >
                      <View style={[styles.previewAccentBar, { backgroundColor: accentColor }]} />
                      <View style={styles.previewBody}>
                        <AppText variant="micro" color={theme.textMuted}>
                          SUBJECT
                        </AppText>
                        <AppText variant="bodySemiBold" color={theme.textPrimary}>
                          {emailSubject.replace('{{period}}', 'Current Cycle')}
                        </AppText>
                        <AppText variant="caption" color={theme.textSecondary}>
                          Hi Priya, your payslip is published and ready to download in the Master
                          HRMS mobile app.
                        </AppText>
                        <View style={[styles.emailCtaMock, { backgroundColor: accentColor }]}>
                          <PdfFileIcon size={15} />
                          <AppText variant="captionSemiBold" color={theme.textOnBrand}>
                            View & Download Payslip PDF
                          </AppText>
                        </View>
                        {toggles.showHrNote && hrNoteText ? (
                          <AppText variant="micro" color={theme.textMuted}>
                            {hrNoteText}
                          </AppText>
                        ) : null}
                      </View>
                    </View>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Accent Color Swatches */}
              <StaggerReveal index={1}>
                <PaydeskSectionCard
                  title="Accent Color"
                  subtitle="Applied to PDF header strip, totals, and email CTA"
                  icon="star"
                >
                  <View style={styles.swatchGrid}>
                    {ACCENT_SWATCHES.map((swatch) => {
                      const active = accentColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <SpringPressable
                          key={swatch.hex}
                          accessibilityRole="button"
                          accessibilityLabel={`Select ${swatch.label}`}
                          accessibilityState={{ selected: active }}
                          onPress={() => setAccentColor(swatch.hex)}
                          style={[
                            styles.swatchItem,
                            {
                              backgroundColor: theme.bgSurfaceAlt,
                              borderColor: active ? swatch.hex : theme.border,
                              borderWidth: active ? 2 : StyleSheet.hairlineWidth,
                            },
                          ]}
                        >
                          <View style={[styles.swatchCircle, { backgroundColor: swatch.hex }]}>
                            {active ? (
                              <AppSymbol
                                name="checkmark"
                                size={12}
                                color={theme.textOnBrand}
                                weight="bold"
                              />
                            ) : null}
                          </View>
                          <AppText variant="micro" color={theme.textPrimary} numberOfLines={1}>
                            {swatch.label}
                          </AppText>
                        </SpringPressable>
                      );
                    })}
                  </View>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* 8 Visibility Switches */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Payslip Visibility Controls"
                  subtitle={`${enabledCount} of ${TEMPLATE_SWITCHES.length} sections visible on employee slips`}
                  icon="slider.horizontal.3"
                  noPadding
                >
                  {TEMPLATE_SWITCHES.map((sw, idx) => (
                    <PaydeskSettingRow
                      key={sw.key}
                      title={sw.title}
                      subtitle={sw.subtitle}
                      icon={sw.icon}
                      iconTone={toggles[sw.key] ? 'ready' : 'neutral'}
                      value={toggles[sw.key]}
                      onValueChange={(next) =>
                        setToggles((prev) => ({ ...prev, [sw.key]: next }))
                      }
                      showSeparator={idx < TEMPLATE_SWITCHES.length - 1}
                    />
                  ))}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Copy & Signatory Inputs */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="Signatory & Messaging"
                  subtitle="Customize PDF footer signatory and dispatch email subject"
                  icon="pencil"
                >
                  <View style={styles.fieldGroup}>
                    <AppText variant="captionSemiBold" color={theme.textPrimary}>
                      Authorized Signatory Name
                    </AppText>
                    <TextInput
                      value={signatureName}
                      onChangeText={setSignatureName}
                      placeholder="Authorized Payroll Signatory"
                      placeholderTextColor={theme.textMuted}
                      autoComplete="name"
                      textContentType="name"
                      keyboardType="default"
                      autoCapitalize="words"
                      returnKeyType="next"
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.bgSurfaceAlt,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <AppText variant="captionSemiBold" color={theme.textPrimary}>
                      Email Subject Line
                    </AppText>
                    <TextInput
                      value={emailSubject}
                      onChangeText={setEmailSubject}
                      placeholder="Your Payslip for {{period}} is Ready"
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      keyboardType="default"
                      autoCapitalize="sentences"
                      returnKeyType="next"
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.bgSurfaceAlt,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <AppText variant="captionSemiBold" color={theme.textPrimary}>
                      HR Footer Note
                    </AppText>
                    <TextInput
                      value={hrNoteText}
                      onChangeText={setHrNoteText}
                      placeholder="Thank you for your contributions."
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      keyboardType="default"
                      autoCapitalize="sentences"
                      returnKeyType="done"
                      multiline
                      style={[
                        styles.textarea,
                        {
                          backgroundColor: theme.bgSurfaceAlt,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                  </View>
                </PaydeskSectionCard>
              </StaggerReveal>

              <StaggerReveal index={4}>
                <MorphActionButton
                  state={saveState}
                  idleLabel="Save Payslip Template"
                  loadingLabel="Saving Template…"
                  successLabel="Template Saved"
                  errorLabel="Retry Save"
                  icon="checkmark.circle"
                  onPress={() => saveMutation.mutate()}
                />
              </StaggerReveal>
            </View>
          )}
        </SkeletonCrossfade>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 44,
    gap: Spacing.lg,
  },
  contentStack: {
    gap: Spacing.lg,
  },
  modeToggle: {
    flexDirection: 'row',
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 3,
    gap: 2,
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  previewSheet: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  previewAccentBar: {
    height: 6,
    width: '100%',
  },
  previewBody: {
    padding: 14,
    gap: 10,
  },
  previewTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  previewNetBox: {
    padding: 12,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  previewMetaGrid: {
    gap: 4,
  },
  previewFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingTop: 4,
  },
  flexOne: {
    flex: 1,
    gap: 2,
  },
  qrBadge: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emailCtaMock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  swatchItem: {
    width: '23%',
    flexGrow: 1,
    minWidth: 74,
    padding: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    gap: 6,
  },
  swatchCircle: {
    width: 26,
    height: 26,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldGroup: {
    gap: 6,
  },
  input: {
    height: 42,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontFamily: FontFamily.regular,
    fontSize: 14,
  },
  textarea: {
    minHeight: 74,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.regular,
    fontSize: 14,
    textAlignVertical: 'top',
  },
});
