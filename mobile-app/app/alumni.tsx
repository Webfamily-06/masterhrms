import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, formatShortDate, statusTone } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { LiquidScrollView, SpringPressable } from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { PayrollSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  type AlumniDocumentType,
  phase3Service,
} from '@/services/phase3.service';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { concentricRadius, Radius } from '@/theme/tokens';
import { htmlToReadableText } from '@/utils/contract-helpers';
import { downloadAuthenticatedPdf } from '@/utils/file-download';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

type AlumniScope = 'payslips' | 'tax' | 'fnf' | 'letters';

const DOC_TYPE_OPTIONS: readonly { key: AlumniDocumentType; label: string }[] = [
  { key: 'FORM_16', label: 'Form 16' },
  { key: 'TAX_PACK', label: 'Full Tax Pack' },
  { key: 'RELIEVING_LETTER', label: 'Relieving' },
  { key: 'EXPERIENCE_LETTER', label: 'Experience' },
  { key: 'FNF_STATEMENT', label: 'F&F Statement' },
];

export default function AlumniPortalScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const [scope, setScope] = useState<AlumniScope>('payslips');
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [expandedLetterId, setExpandedLetterId] = useState<string | null>(null);

  // Tracked Re-issuance request state
  const [docType, setDocType] = useState<AlumniDocumentType>('FORM_16');
  const [financialYear, setFinancialYear] = useState('2025-26');
  const [deliveryEmail, setDeliveryEmail] = useState('');
  const [purpose, setPurpose] = useState('');

  const overviewQuery = useQuery({
    queryKey: ['phase3-alumni-overview'],
    queryFn: () => phase3Service.getAlumniOverview(),
  });

  const taxPackMutation = useMutation({
    mutationFn: () =>
      phase3Service.requestAlumniTaxPack({
        documentType: docType,
        financialYear: financialYear.trim() || undefined,
        deliveryEmail: deliveryEmail.trim() || undefined,
        purpose: purpose.trim() || undefined,
      }),
    onSuccess: async () => {
      void notifySuccess();
      setPurpose('');
      showFloatingNotice({
        title: 'Re-Issuance Request Logged',
        message: `${docType.replace(/_/g, ' ')} request is tracked by HR Payroll.`,
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['phase3-alumni-overview'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      showFloatingNotice({
        title: 'Request Failed',
        message: err instanceof Error ? err.message : 'Unable to submit re-issuance request.',
        tone: 'danger',
      });
    },
  });

  const handleDownloadPdf = async (key: string, apiUrl: string, fileName: string) => {
    setDownloadingKey(key);
    try {
      const result = await downloadAuthenticatedPdf(apiUrl, fileName);
      if (result.ok) {
        void notifySuccess();
        showFloatingNotice({ title: 'Document Ready', message: result.fileName, tone: 'success' });
      } else {
        void notifyError();
        showFloatingNotice({
          title: 'Download Failed',
          message: result.error || 'Unable to download document.',
          tone: 'danger',
        });
      }
    } finally {
      setDownloadingKey(null);
    }
  };

  const data = overviewQuery.data;

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Alumni Archive' }} />

      <LiquidScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        refreshControl={
          <RefreshControl
            refreshing={overviewQuery.isRefetching}
            onRefresh={() => void overviewQuery.refetch()}
          />
        }
      >
        <OfflineBanner />

        {overviewQuery.isLoading ? (
          <PayrollSkeleton />
        ) : overviewQuery.isError || !data ? (
          <ErrorState
            message={
              overviewQuery.error instanceof Error
                ? overviewQuery.error.message
                : 'Unable to load Read-Only Alumni Portal archive.'
            }
            onRetry={() => void overviewQuery.refetch()}
          />
        ) : (
          <>
            {/* Strict Read-Only Archive Banner */}
            <AppCard padding={16} style={styles.cardGap}>
              <View style={styles.rowBetween}>
                <View style={styles.rowCenterGap}>
                  <View style={[styles.iconCircle, { backgroundColor: theme.bgWarningSoft }]}>
                    <AppSymbol name="lock" size={18} color={theme.warning} filled />
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="h2">{data.profile.fullName}</AppText>
                    <AppText variant="caption" color={theme.textSecondary}>
                      {data.profile.designationName || 'Alumni'}
                      {data.profile.employeeCode ? ` · ${data.profile.employeeCode}` : ''}
                    </AppText>
                  </View>
                </View>
                <AppBadge label={data.accessMode || 'READ_ONLY'} tone="warning" />
              </View>

              <View
                style={[
                  styles.noticeBox,
                  { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                ]}
              >
                <AppSymbol name="info.circle" size={15} color={theme.accentInfo} />
                <AppText variant="caption" color={theme.textSecondary} style={styles.flex}>
                  {data.readOnlyNotice}
                </AppText>
              </View>

              <View style={styles.metaGrid}>
                <View style={[styles.metaCell, { backgroundColor: theme.bgSurfaceAlt }]}>
                  <AppText variant="micro" color={theme.textSecondary}>
                    PAN (Masked)
                  </AppText>
                  <AppText variant="captionSemiBold">
                    {data.profile.maskedPan || 'Not recorded'}
                  </AppText>
                </View>
                <View style={[styles.metaCell, { backgroundColor: theme.bgSurfaceAlt }]}>
                  <AppText variant="micro" color={theme.textSecondary}>
                    Last Working Day
                  </AppText>
                  <AppText variant="captionSemiBold">
                    {data.exitSummary?.lastWorkingDay
                      ? formatShortDate(data.exitSummary.lastWorkingDay)
                      : 'Active / N/A'}
                  </AppText>
                </View>
              </View>
            </AppCard>

            <SegmentedControl<AlumniScope>
              scrollable
              value={scope}
              onChange={setScope}
              options={[
                { key: 'payslips', label: 'Payslips', count: data.historicalPayslips.length },
                { key: 'tax', label: 'Form 16 & Tax' },
                { key: 'fnf', label: 'F&F & Post-F&F' },
                { key: 'letters', label: 'Letters & Req', count: data.letters.length },
              ]}
            />

            {/* ── 1. HISTORICAL PAYSLIPS ── */}
            {scope === 'payslips' ? (
              data.historicalPayslips.length === 0 ? (
                <EmptyState
                  illustration="receipts"
                  title="No Historical Payslips"
                  message="Published historical payslips will remain downloadable here permanently."
                />
              ) : (
                <GroupedSection header="Historical Published Payslips" disableViewToggle>
                  {data.historicalPayslips.map((slip, idx, arr) => {
                    const periodLabel = `${slip.periodYear}-${String(slip.periodMonth).padStart(2, '0')}`;
                    const busy = downloadingKey === slip.id;
                    return (
                      <GroupedRow
                        key={slip.id}
                        title={`Payslip · ${periodLabel}`}
                        subtitle={`Gross ${formatCurrency(slip.grossSalary)} · Deductions ${formatCurrency(slip.deductions)}`}
                        leading={
                          <View style={[styles.iconCircle, { backgroundColor: theme.bgBrandSoft }]}>
                            <AppSymbol name="doc" size={17} color={theme.brandPrimary} />
                          </View>
                        }
                        trailing={
                          <View style={styles.rowCenterTight}>
                            <AppText variant="bodySemiBold" tabular>
                              {formatCurrency(slip.netSalary)}
                            </AppText>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Download payslip ${periodLabel}`}
                              disabled={busy}
                              onPress={() =>
                                void handleDownloadPdf(
                                  slip.id,
                                  slip.downloadPdfUrl,
                                  `Alumni_Payslip_${periodLabel}.pdf`
                                )
                              }
                              style={[styles.iconTapBtn, { backgroundColor: theme.bgInfoSoft }]}
                            >
                              <AppSymbol name="arrow.down.circle" size={18} color={theme.accentInfo} />
                            </Pressable>
                          </View>
                        }
                        isLast={idx === arr.length - 1}
                      />
                    );
                  })}
                </GroupedSection>
              )
            ) : null}

            {/* ── 2. FORM 16, TAX DOWNLOADS & RE-ISSUANCE REQUEST ── */}
            {scope === 'tax' ? (
              <>
                {(data.taxAndForm16.statutoryDownloads || []).length > 0 ? (
                  <GroupedSection header="Form 16 & Statutory Downloads" disableViewToggle>
                    {data.taxAndForm16.statutoryDownloads.map((item, idx, arr) => {
                      const dlKey = item.id || `${item.formType}-${item.financialYear}`;
                      const busy = downloadingKey === dlKey;
                      return (
                        <GroupedRow
                          key={dlKey}
                          title={item.title || `${item.formType} (${item.financialYear})`}
                          subtitle={`Financial Year ${item.financialYear}`}
                          leading={
                            <View style={[styles.iconCircle, { backgroundColor: theme.bgInfoSoft }]}>
                              <AppSymbol name="doc" size={17} color={theme.accentInfo} />
                            </View>
                          }
                          trailing={
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Download ${item.title}`}
                              disabled={busy}
                              onPress={() =>
                                void handleDownloadPdf(
                                  dlKey,
                                  item.downloadUrl,
                                  `${item.formType}_${item.financialYear}.pdf`
                                )
                              }
                              style={[styles.iconTapBtn, { backgroundColor: theme.bgInfoSoft }]}
                            >
                              <AppSymbol name="arrow.down.circle" size={18} color={theme.accentInfo} />
                            </Pressable>
                          }
                          isLast={idx === arr.length - 1}
                        />
                      );
                    })}
                  </GroupedSection>
                ) : null}

                {/* Tracked Tax-Pack / Letter Re-Issuance Request Card */}
                <AppCard padding={16} style={styles.cardGap}>
                  <View style={styles.rowBetween}>
                    <AppText variant="h3">Request Tax Pack / Letter Re-Issuance</AppText>
                    <AppBadge label="TRACKED" tone="info" />
                  </View>

                  <View style={styles.chipWrap}>
                    {DOC_TYPE_OPTIONS.map((opt) => {
                      const active = docType === opt.key;
                      return (
                        <Pressable
                          key={opt.key}
                          accessibilityRole="button"
                          onPress={() => {
                            impactLight();
                            setDocType(opt.key);
                          }}
                          style={[
                            styles.selectChip,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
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

                  <View style={styles.twoCol}>
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                        Financial Year
                      </AppText>
                      <TextInput
                        value={financialYear}
                        onChangeText={setFinancialYear}
                        placeholder="2025-26"
                        placeholderTextColor={theme.textMuted}
                        style={[
                          styles.textInput,
                          { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                        ]}
                      />
                    </View>
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                        Delivery Email (Optional)
                      </AppText>
                      <TextInput
                        value={deliveryEmail}
                        onChangeText={setDeliveryEmail}
                        placeholder={data.profile.email || 'personal@email.com'}
                        placeholderTextColor={theme.textMuted}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        style={[
                          styles.textInput,
                          { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                        ]}
                      />
                    </View>
                  </View>

                  <TextInput
                    value={purpose}
                    onChangeText={setPurpose}
                    placeholder="Reason / note (e.g. ITR filing copy)"
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.textInput,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                    ]}
                  />

                  <AppButton
                    testID="alumni-request-tax-pack-btn"
                    label={
                      taxPackMutation.isPending
                        ? 'Submitting Request...'
                        : 'Submit Re-Issuance Request'
                    }
                    variant="info"
                    loading={taxPackMutation.isPending}
                    onPress={() => taxPackMutation.mutate()}
                    icon={<AppSymbol name="paperplane" size={16} color={theme.textOnBrand} />}
                  />
                </AppCard>
              </>
            ) : null}

            {/* ── 3. F&F SETTLEMENT & POST-F&F ADJUSTMENTS ── */}
            {scope === 'fnf' ? (
              <>
                {data.fnfAndPostAdjustments.fnfSettlement ? (
                  <AppCard padding={16} style={styles.cardGap}>
                    <View style={styles.rowBetween}>
                      <AppText variant="h3">Full & Final Settlement</AppText>
                      <AppBadge
                        label={data.fnfAndPostAdjustments.fnfSettlement.status.toUpperCase()}
                        tone={statusTone(data.fnfAndPostAdjustments.fnfSettlement.status)}
                      />
                    </View>

                    <View style={styles.metaGrid}>
                      <View style={[styles.metaCell, { backgroundColor: theme.bgSuccessSoft }]}>
                        <AppText variant="micro" color={theme.textSecondary}>
                          Net Payable
                        </AppText>
                        <AppText variant="h3" color={theme.success} tabular>
                          {formatCurrency(data.fnfAndPostAdjustments.fnfSettlement.netPayable)}
                        </AppText>
                      </View>
                      <View style={[styles.metaCell, { backgroundColor: theme.bgInfoSoft }]}>
                        <AppText variant="micro" color={theme.textSecondary}>
                          Leave Encashment
                        </AppText>
                        <AppText variant="bodySemiBold" color={theme.accentInfo} tabular>
                          {formatCurrency(data.fnfAndPostAdjustments.fnfSettlement.leaveEncashment)}
                        </AppText>
                      </View>
                      <View style={[styles.metaCell, { backgroundColor: theme.bgVioletSoft }]}>
                        <AppText variant="micro" color={theme.textSecondary}>
                          Gratuity
                        </AppText>
                        <AppText variant="bodySemiBold" color={theme.accentViolet} tabular>
                          {formatCurrency(data.fnfAndPostAdjustments.fnfSettlement.gratuityAmount)}
                        </AppText>
                      </View>
                      <View style={[styles.metaCell, { backgroundColor: theme.bgDangerSoft }]}>
                        <AppText variant="micro" color={theme.textSecondary}>
                          Total Deducted
                        </AppText>
                        <AppText variant="bodySemiBold" color={theme.danger} tabular>
                          {formatCurrency(data.fnfAndPostAdjustments.fnfSettlement.totalDeducted)}
                        </AppText>
                      </View>
                    </View>
                  </AppCard>
                ) : (
                  <EmptyState
                    illustration="receipts"
                    title="No F&F Statement Recorded"
                    message="Once Full & Final settlement is computed during offboarding, the itemized statement appears here."
                  />
                )}

                {(data.fnfAndPostAdjustments.postFnfAdjustments || []).length > 0 ? (
                  <GroupedSection header="Post-F&F Adjustments" disableViewToggle>
                    {data.fnfAndPostAdjustments.postFnfAdjustments.map((adj, idx, arr) => (
                      <GroupedRow
                        key={adj.id}
                        title={adj.title}
                        subtitle={`${adj.type.replace(/_/g, ' ').toUpperCase()} · ${adj.taxTreatment.replace(/_/g, ' ')}${adj.payoutReference ? ` · Ref ${adj.payoutReference}` : ''}`}
                        trailing={
                          <View style={styles.trailingCol}>
                            <AppText
                              variant="bodySemiBold"
                              color={adj.signedNetImpact < 0 ? theme.danger : theme.success}
                              tabular
                            >
                              {adj.signedNetImpact < 0 ? '-' : '+'}
                              {formatCurrency(Math.abs(adj.signedNetImpact))}
                            </AppText>
                            <AppBadge label={adj.status.toUpperCase()} tone={statusTone(adj.status)} />
                          </View>
                        }
                        isLast={idx === arr.length - 1}
                      />
                    ))}
                  </GroupedSection>
                ) : null}
              </>
            ) : null}

            {/* ── 4. RELIEVING / EXPERIENCE LETTERS & TRACKED REQUESTS ── */}
            {scope === 'letters' ? (
              <>
                {data.letters.length === 0 ? (
                  <EmptyState
                    illustration="assignments"
                    title="No Issued Letters Yet"
                    message="Issued relieving and experience letters will appear here. You can request re-issuance in the Form 16 & Tax tab."
                  />
                ) : (
                  data.letters.map((letter) => {
                    const expanded = expandedLetterId === letter.id;
                    return (
                      <AppCard key={letter.id} padding={16} style={styles.cardGap}>
                        <View style={styles.rowBetween}>
                          <View style={styles.flex}>
                            <AppText variant="h3">{letter.title}</AppText>
                            <AppText variant="caption" color={theme.textSecondary}>
                              {letter.letterType.replace(/_/g, ' ')} · Issued{' '}
                              {formatShortDate(letter.issuedAt)}
                            </AppText>
                          </View>
                          <SpringPressable
                            accessibilityRole="button"
                            onPress={() =>
                              setExpandedLetterId(expanded ? null : letter.id)
                            }
                            style={[styles.miniBtn, { backgroundColor: theme.bgInfoSoft }]}
                          >
                            <AppText variant="captionSemiBold" color={theme.accentInfo}>
                              {expanded ? 'Hide' : 'Read'}
                            </AppText>
                          </SpringPressable>
                        </View>
                        {expanded && letter.contentHtml ? (
                          <View
                            style={[
                              styles.letterBody,
                              { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                            ]}
                          >
                            <AppText variant="body" color={theme.textPrimary}>
                              {htmlToReadableText(letter.contentHtml)}
                            </AppText>
                          </View>
                        ) : null}
                      </AppCard>
                    );
                  })
                )}

                {data.documentRequests.length > 0 ? (
                  <GroupedSection header="Tracked Re-Issuance Requests" disableViewToggle>
                    {data.documentRequests.map((req, idx, arr) => (
                      <GroupedRow
                        key={req.id}
                        title={req.letterType.replace(/_/g, ' ')}
                        subtitle={`${req.purpose}${req.financialYear ? ` · FY ${req.financialYear}` : ''}`}
                        trailing={
                          <AppBadge label={req.status.toUpperCase()} tone={statusTone(req.status)} />
                        }
                        isLast={idx === arr.length - 1}
                      />
                    ))}
                  </GroupedSection>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </LiquidScrollView>
      <LiquidGlassBackdrop />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 60,
    gap: 14,
  },
  cardGap: { gap: 12 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowCenterGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  rowCenterTight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: concentricRadius(Radius.xl, 16),
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconTapBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  metaCell: {
    width: '48.5%',
    padding: 10,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    gap: 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  selectChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  fieldLabel: {
    marginBottom: 4,
  },
  textInput: {
    minHeight: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  trailingCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  miniBtn: {
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterBody: {
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
