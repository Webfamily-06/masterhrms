import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { ApprovalStepper, type ApprovalStepItem } from '@/components/ui/approval-stepper';
import { AppBadge } from '@/components/ui/badge';
import { CircularProgress } from '@/components/ui/circular-progress';
import { CanonicalFileIcon, resolveCanonicalFileKind } from '@/components/ui/file-type-icon';
import { RadioCardGroup } from '@/components/ui/radio-card';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import type { PickedProofAttachment } from '@/utils/attachment-picker';
import { openProtectedOrExternalUrl } from '@/utils/external-links';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { asNum, asStr, formatCurrency, formatShortDate, statusTone } from './helpers';

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export interface TaxProofRow {
  id: string;
  section: string;
  fileName: string;
  fileUrl: string;
  declaredAmount?: number | string;
  status?: string;
}

export interface IndianTaxWizardProps {
  financialYear: string;
  declarationStatus: string;
  taxRegime: 'new' | 'old';
  onChangeTaxRegime: (next: 'new' | 'old') => void;
  sec80C: string;
  onChangeSec80C: (val: string) => void;
  sec80D: string;
  onChangeSec80D: (val: string) => void;
  sec80G: string;
  onChangeSec80G: (val: string) => void;
  homeLoanInterest: string;
  onChangeHomeLoanInterest: (val: string) => void;
  hraRent: string;
  onChangeHraRent: (val: string) => void;
  otherIncome: string;
  onChangeOtherIncome: (val: string) => void;
  landlordName: string;
  onChangeLandlordName: (val: string) => void;
  landlordPan: string;
  onChangeLandlordPan: (val: string) => void;
  proofs: TaxProofRow[];
  submitting: boolean;
  errorText?: string | null;
  savedNote?: string | null;
  onSubmit: () => void;
  onProofChanged: () => void;
}

const PROOF_SECTIONS = [
  { code: '80C', label: 'Sec 80C (PPF / ELSS / LIC)' },
  { code: '80D', label: 'Sec 80D (Health Insurance)' },
  { code: 'HRA', label: 'HRA Rent Receipts' },
  { code: 'SEC24', label: 'Sec 24(b) Home Loan' },
] as const;

export function IndianTaxDeclarationWizard(props: IndianTaxWizardProps) {
  const theme = useAppTheme();
  const [stepIndex, setStepIndex] = useState(0); // 0: Regime, 1: Deductions, 2: Proofs, 3: Review
  const [proofSection, setProofSection] = useState<(typeof PROOF_SECTIONS)[number]['code']>('80C');
  const [pickedProof, setPickedProof] = useState<PickedProofAttachment | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [deletingProofId, setDeletingProofId] = useState<string | null>(null);
  const [validationErr, setValidationErr] = useState<string | null>(null);

  const num80C = Number(props.sec80C.replace(/,/g, '')) || 0;
  const num80D = Number(props.sec80D.replace(/,/g, '')) || 0;
  const num80G = Number(props.sec80G.replace(/,/g, '')) || 0;
  const numSec24 = Number(props.homeLoanInterest.replace(/,/g, '')) || 0;
  const numHra = Number(props.hraRent.replace(/,/g, '')) || 0;
  const numOther = Number(props.otherIncome.replace(/,/g, '')) || 0;
  const totalDeclared = num80C + num80D + num80G + numSec24;
  const landlordPanRequired = numHra > 100000;
  const cleanLandlordPan = props.landlordPan.trim().toUpperCase();
  const landlordPanInvalid =
    (landlordPanRequired && !PAN_REGEX.test(cleanLandlordPan)) ||
    (cleanLandlordPan.length > 0 && !PAN_REGEX.test(cleanLandlordPan));

  const wizardSteps: ApprovalStepItem[] = [
    {
      id: 'regime',
      title: 'Regime',
      status: stepIndex > 0 ? 'completed' : 'current',
    },
    {
      id: 'deductions',
      title: '80C / HRA',
      status: stepIndex > 1 ? 'completed' : stepIndex === 1 ? 'current' : 'pending',
    },
    {
      id: 'proofs',
      title: 'Proofs',
      status: stepIndex > 2 ? 'completed' : stepIndex === 2 ? 'current' : 'pending',
    },
    {
      id: 'review',
      title: 'Submit',
      status: stepIndex === 3 ? 'current' : 'pending',
    },
  ];

  const handleNext = () => {
    setValidationErr(null);
    if (stepIndex === 1) {
      if (num80C < 0 || num80D < 0 || num80G < 0 || numSec24 < 0 || numHra < 0 || numOther < 0) {
        setValidationErr('All INR investment amounts must be zero or greater.');
        void notifyError();
        return;
      }
      if (landlordPanRequired && !cleanLandlordPan) {
        setValidationErr(
          'Landlord PAN is mandatory under the Indian Income Tax Act when annual house rent exceeds ₹1,00,000.'
        );
        void notifyError();
        return;
      }
      if (landlordPanInvalid) {
        setValidationErr('Enter a valid 10-character Indian PAN (e.g., ABCDE1234F).');
        void notifyError();
        return;
      }
    }
    impactLight();
    setStepIndex((i) => Math.min(3, i + 1));
  };

  const handleUploadProof = async (file: PickedProofAttachment) => {
    setPickedProof(file);
    setUploadingProof(true);
    try {
      let fileUrl = file.dataUrl || '';
      if (file.uri) {
        try {
          const uploaded = await hrmsApi.uploadPersonalFile({
            uri: file.uri,
            name: file.name || `tax-proof-${proofSection}.pdf`,
            mimeType: file.mimeType || 'application/pdf',
            sizeBytes: file.size,
          });
          const rec = (uploaded?.data as Record<string, unknown>) || uploaded;
          const resolved = String(rec?.url || rec?.downloadUrl || rec?.streamUrl || '').trim();
          if (resolved) fileUrl = resolved;
        } catch {
          // Keep safe fallback if personal file upload is unavailable in preview
        }
      }
      if (!fileUrl) {
        throw new Error('Unable to obtain uploaded proof URL. Please pick the file again.');
      }
      const amountBySec: Record<string, number> = {
        '80C': num80C,
        '80D': num80D,
        HRA: numHra,
        SEC24: numSec24,
      };
      await hrmsApi.uploadMyTaxProof({
        financialYear: props.financialYear,
        section: proofSection,
        fileName: file.name || `Proof-${proofSection}.pdf`,
        fileUrl,
        fileType: file.mimeType || 'application/pdf',
        declaredAmount: amountBySec[proofSection] || 0,
      });
      void notifySuccess();
      showSuccessToast('Investment proof attached', `Saved under Section ${proofSection}.`);
      setPickedProof(null);
      props.onProofChanged();
    } catch (err: unknown) {
      void notifyError();
      showErrorToast(
        'Proof upload failed',
        err instanceof Error ? err.message : 'Unable to attach investment proof.'
      );
    } finally {
      setUploadingProof(false);
    }
  };

  const handleDeleteProof = async (proofId: string) => {
    setDeletingProofId(proofId);
    try {
      await hrmsApi.deleteMyTaxProof(proofId);
      void notifySuccess();
      showSuccessToast('Proof removed');
      props.onProofChanged();
    } catch (err: unknown) {
      void notifyError();
      showErrorToast(
        'Delete failed',
        err instanceof Error ? err.message : 'Verified proofs cannot be removed.'
      );
    } finally {
      setDeletingProofId(null);
    }
  };

  return (
    <AppCard padding={16} style={styles.wizardCard}>
      <View style={styles.rowBetween}>
        <View style={styles.flex}>
          <AppText variant="cardTitle">Indian Tax Declaration Wizard</AppText>
          <AppText variant="caption" color={theme.textSecondary}>
            FY {props.financialYear} · Step {stepIndex + 1} of 4
          </AppText>
        </View>
        <AppBadge
          label={asStr(props.declarationStatus, 'DRAFT').toUpperCase()}
          tone={statusTone(props.declarationStatus)}
        />
      </View>

      <ApprovalStepper steps={wizardSteps} orientation="horizontal" />

      {stepIndex === 0 ? (
        <View style={styles.sectionGap}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            Choose your Income Tax Regime for TDS projection
          </AppText>
          <RadioCardGroup
            value={props.taxRegime}
            onChange={(val) => props.onChangeTaxRegime(val as 'new' | 'old')}
            options={[
              {
                value: 'new',
                title: 'New Tax Regime (ITA 2025 Default)',
                subtitle: 'Lower slab rates · ₹75,000 standard deduction · Rebate up to ₹12L',
                badgeText: 'Default',
                icon: 'sparkles',
              },
              {
                value: 'old',
                title: 'Old Tax Regime (With Exemptions)',
                subtitle: 'Claim Chapter VI-A (80C, 80D, 80G), HRA & Sec 24(b) home loan interest',
                icon: 'shield',
              },
            ]}
          />
        </View>
      ) : null}

      {stepIndex === 1 ? (
        <View style={styles.sectionGap}>
          <AppInput
            variant="currency"
            label="Section 80C (EPF, PPF, ELSS, LIC)"
            labelBadge="Max ₹1.5L"
            value={props.sec80C}
            onChangeText={props.onChangeSec80C}
            placeholder="0"
            helperText={
              num80C > 150000
                ? 'Statutory TDS cap is ₹1,50,000 under Section 80C.'
                : 'Statutory maximum ceiling: ₹1,50,000 per FY'
            }
          />
          <AppInput
            variant="currency"
            label="Section 80D (Health Insurance)"
            labelBadge="₹25K–₹1L"
            value={props.sec80D}
            onChangeText={props.onChangeSec80D}
            placeholder="0"
            helperText="Self/Family up to ₹25,000; Senior parents up to ₹50,000."
          />
          <AppInput
            variant="currency"
            label="Section 80G (Eligible Donations)"
            value={props.sec80G}
            onChangeText={props.onChangeSec80G}
            placeholder="0"
          />
          <AppInput
            variant="currency"
            label="Section 24(b) Home Loan Interest"
            labelBadge="Max ₹2L"
            value={props.homeLoanInterest}
            onChangeText={props.onChangeHomeLoanInterest}
            placeholder="0"
            helperText="Self-occupied housing loan interest limit: ₹2,00,000."
          />
          <AppInput
            variant="currency"
            label="Annual House Rent Paid (HRA)"
            value={props.hraRent}
            onChangeText={props.onChangeHraRent}
            placeholder="0"
            helperText="Landlord PAN is mandatory if annual rent exceeds ₹1,00,000."
          />
          {numHra > 0 ? (
            <>
              <AppInput
                label="Landlord Full Name"
                value={props.landlordName}
                onChangeText={props.onChangeLandlordName}
                placeholder="Full name on rental agreement"
                autoCapitalize="words"
              />
              <AppInput
                label="Landlord PAN"
                required={landlordPanRequired}
                value={props.landlordPan}
                onChangeText={(v) => props.onChangeLandlordPan(v.toUpperCase())}
                placeholder="ABCDE1234F"
                autoCapitalize="characters"
                maxLength={10}
                error={
                  landlordPanInvalid
                    ? landlordPanRequired && !cleanLandlordPan
                      ? 'Mandatory for annual rent above ₹1,00,000.'
                      : 'Invalid Indian PAN format (e.g. ABCDE1234F).'
                    : null
                }
              />
            </>
          ) : null}
          <AppInput
            variant="currency"
            label="Other Taxable Income (Optional)"
            value={props.otherIncome}
            onChangeText={props.onChangeOtherIncome}
            placeholder="0"
          />
        </View>
      ) : null}

      {stepIndex === 2 ? (
        <View style={styles.sectionGap}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            Attach Proof of Investment (POI) receipts for Payroll verification
          </AppText>
          <View style={styles.chipWrap}>
            {PROOF_SECTIONS.map((sec) => {
              const active = proofSection === sec.code;
              return (
                <Pressable
                  key={sec.code}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    impactLight();
                    setProofSection(sec.code);
                  }}
                  style={[
                    styles.pillChip,
                    {
                      backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                      borderColor: active ? theme.brandPrimary : theme.border,
                    },
                  ]}
                >
                  <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                    {sec.code}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <AnimatedMobileFileUpload
            compact
            title={`Upload ${proofSection} proof`}
            subtitle="PDF receipt, LIC bond, rent agreement or photo"
            attachment={pickedProof}
            onAttach={(file) => void handleUploadProof(file)}
            onRemove={() => setPickedProof(null)}
            sources={['library', 'camera', 'document']}
            disabled={uploadingProof}
          />

          {props.proofs.length > 0 ? (
            <View style={styles.proofList}>
              {props.proofs.map((pf) => {
                const isVerified = String(pf.status || '').toLowerCase() === 'verified';
                return (
                  <View
                    key={pf.id}
                    style={[
                      styles.proofRow,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                    ]}
                  >
                    <CanonicalFileIcon kind={resolveCanonicalFileKind(pf.fileName) || 'pdf'} size={20} />
                    <View style={styles.flex}>
                      <AppText variant="captionSemiBold" numberOfLines={1}>
                        {pf.fileName}
                      </AppText>
                      <AppText variant="micro" color={theme.textSecondary}>
                        Sec {pf.section} · {formatCurrency(asNum(pf.declaredAmount, 0))} ·{' '}
                        {asStr(pf.status, 'PENDING').toUpperCase()}
                      </AppText>
                    </View>
                    {!isVerified ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${pf.fileName}`}
                        disabled={deletingProofId === pf.id}
                        onPress={() => void handleDeleteProof(pf.id)}
                        style={styles.iconActionBtn}
                      >
                        <AppSymbol name="trash" size={16} color={theme.danger} />
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : (
            <AppText variant="caption" color={theme.textSecondary}>
              No POI documents attached yet. You can still submit your declaration and attach proofs later.
            </AppText>
          )}
        </View>
      ) : null}

      {stepIndex === 3 ? (
        <View style={styles.sectionGap}>
          <View style={[styles.summaryBox, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <AppText variant="caption" color={theme.textSecondary}>Selected Regime</AppText>
              <AppBadge label={`${props.taxRegime.toUpperCase()} REGIME`} tone="brand" />
            </View>
            <View style={styles.rowBetween}>
              <AppText variant="caption" color={theme.textSecondary}>Chapter VI-A & Sec 24(b)</AppText>
              <AppText variant="bodySemiBold" tabular>{formatCurrency(totalDeclared)}</AppText>
            </View>
            <View style={styles.rowBetween}>
              <AppText variant="caption" color={theme.textSecondary}>Annual HRA Rent</AppText>
              <AppText variant="captionSemiBold" tabular>{formatCurrency(numHra)}</AppText>
            </View>
            <View style={styles.rowBetween}>
              <AppText variant="caption" color={theme.textSecondary}>Attached POI Proofs</AppText>
              <AppText variant="captionSemiBold" tabular>{props.proofs.length} file(s)</AppText>
            </View>
          </View>
        </View>
      ) : null}

      {validationErr || props.errorText ? (
        <AppText variant="captionSemiBold" color={theme.danger}>
          {validationErr || props.errorText}
        </AppText>
      ) : null}
      {props.savedNote ? (
        <AppText variant="captionSemiBold" color={theme.success}>
          {props.savedNote}
        </AppText>
      ) : null}

      <View style={styles.wizardFooter}>
        {stepIndex > 0 ? (
          <View style={styles.flex}>
            <AppButton
              label="Back"
              variant="outline"
              onPress={() => {
                impactLight();
                setValidationErr(null);
                setStepIndex((i) => Math.max(0, i - 1));
              }}
            />
          </View>
        ) : null}
        <View style={styles.flex}>
          {stepIndex < 3 ? (
            <AppButton label="Continue" variant="primary" onPress={handleNext} />
          ) : (
            <AppButton
              label={props.submitting ? 'Submitting...' : 'Submit Tax Declaration'}
              variant="primary"
              loading={props.submitting}
              onPress={props.onSubmit}
            />
          )}
        </View>
      </View>
    </AppCard>
  );
}

export interface ExpenseSummaryData {
  totalClaimed: number;
  approvedAmount: number;
  pendingAmount: number;
  paidAmount: number;
  rejectedAmount: number;
  claimCount: number;
  byCategory: Array<{ category: string; amount: number; count: number; pct: number }>;
}

const CATEGORY_SWATCHES = ['#059669', '#0284C7', '#D97706', '#7C3AED', '#DC2626'] as const;

export function ExpenseDonutAndPayoutCard({
  summary,
}: {
  summary: ExpenseSummaryData;
}) {
  const theme = useAppTheme();
  const approvedRatio =
    summary.totalClaimed > 0
      ? Math.min(1, Math.max(0, summary.approvedAmount / summary.totalClaimed))
      : 0;
  const approvedPct = Math.round(approvedRatio * 100);

  return (
    <AppCard padding={16} style={styles.wizardCard}>
      <View style={styles.rowBetween}>
        <View style={styles.flex}>
          <AppText variant="cardTitle">Expense Breakdown & Payout</AppText>
          <AppText variant="caption" color={theme.textSecondary}>
            {summary.claimCount} total claim(s) · INR settlement overview
          </AppText>
        </View>
        <CircularProgress
          progress={approvedRatio}
          size={68}
          strokeWidth={7}
          color={theme.brandPrimary}
          accessibilityLabel={`Expense approval rate ${approvedPct} percent`}
        >
          <AppText variant="captionSemiBold" tabular>
            {approvedPct}%
          </AppText>
          <AppText variant="micro" color={theme.textSecondary}>
            Appr.
          </AppText>
        </CircularProgress>
      </View>

      <View style={styles.kpiRow}>
        <View style={[styles.kpiTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
          <AppText variant="micro" color={theme.textSecondary}>Claimed</AppText>
          <AppText variant="captionSemiBold" tabular numberOfLines={1}>
            {formatCurrency(summary.totalClaimed)}
          </AppText>
        </View>
        <View style={[styles.kpiTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
          <AppText variant="micro" color={theme.textSecondary}>Approved</AppText>
          <AppText variant="captionSemiBold" color={theme.success} tabular numberOfLines={1}>
            {formatCurrency(summary.approvedAmount)}
          </AppText>
        </View>
        <View style={[styles.kpiTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
          <AppText variant="micro" color={theme.textSecondary}>Pending</AppText>
          <AppText variant="captionSemiBold" color={theme.warning} tabular numberOfLines={1}>
            {formatCurrency(summary.pendingAmount)}
          </AppText>
        </View>
      </View>

      {summary.byCategory.length > 0 ? (
        <View style={styles.catLegend}>
          {summary.byCategory.slice(0, 5).map((item, idx) => {
            const swatch = CATEGORY_SWATCHES[idx % CATEGORY_SWATCHES.length];
            return (
              <View key={item.category} style={styles.catRow}>
                <View style={[styles.swatchDot, { backgroundColor: swatch }]} />
                <AppText variant="caption" style={styles.flex} numberOfLines={1}>
                  {item.category} ({item.count})
                </AppText>
                <AppText variant="captionSemiBold" tabular>
                  {formatCurrency(item.amount)} · {item.pct}%
                </AppText>
              </View>
            );
          })}
        </View>
      ) : null}
    </AppCard>
  );
}

export function ExpenseClaimDetailModal({
  claim,
  visible,
  onClose,
}: {
  claim: Record<string, unknown> | null;
  visible: boolean;
  onClose: () => void;
}) {
  const theme = useAppTheme();
  const payoutSteps = useMemo<ApprovalStepItem[]>(() => {
    if (!claim) return [];
    const st = String(claim.status || 'pending').toLowerCase();
    const isRejected = st === 'rejected' || st === 'cancelled';
    const isPaid = st === 'paid' || st === 'settled' || st === 'reimbursed';
    const isApproved = st === 'approved' || isPaid;

    return [
      {
        id: 'submitted',
        title: 'Claim Submitted',
        subtitle: formatShortDate(claim.expenseDate || claim.createdAt),
        status: 'completed',
      },
      {
        id: 'manager',
        title: 'Manager Verification',
        subtitle: isRejected ? 'Returned / Rejected' : isApproved ? 'Approved' : 'Pending manager review',
        status: isRejected ? 'rejected' : isApproved ? 'completed' : 'current',
      },
      {
        id: 'finance',
        title: 'Finance & Payroll Audit',
        subtitle: isPaid ? 'Cleared for payout' : isApproved ? 'Queued for next payroll / NEFT cycle' : 'Awaiting approval',
        status: isPaid ? 'completed' : isApproved ? 'current' : 'pending',
      },
      {
        id: 'neft',
        title: 'NEFT / IMPS Disbursed',
        subtitle: isPaid ? 'Credited to salary bank account' : 'Pending settlement',
        status: isPaid ? 'completed' : 'pending',
      },
    ];
  }, [claim]);

  if (!claim) return null;
  const receiptUrl = asStr(claim.receiptUrl);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <AppText variant="h3" numberOfLines={1}>
                {asStr(claim.title, 'Expense Claim')}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {asStr(claim.claimCode, 'Claim')} · {formatCurrency(asNum(claim.amount, 0))}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close claim details"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <AppSymbol name="xmark" size={18} color={theme.textPrimary} weight="semibold" />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
            <View style={styles.rowBetween}>
              <AppBadge label={asStr(claim.status, 'PENDING').toUpperCase()} tone={statusTone(claim.status)} />
              <AppText variant="caption" color={theme.textSecondary}>
                {formatShortDate(claim.expenseDate || claim.createdAt)}
              </AppText>
            </View>

            {asStr(claim.merchant) ? (
              <AppText variant="caption" color={theme.textSecondary}>
                Vendor: {asStr(claim.merchant)}
              </AppText>
            ) : null}
            {asStr(claim.description) ? (
              <AppText variant="body" color={theme.textPrimary}>
                {asStr(claim.description)}
              </AppText>
            ) : null}

            <View style={styles.sectionGap}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                NEFT / IMPS Reimbursement Tracker
              </AppText>
              <ApprovalStepper steps={payoutSteps} orientation="vertical" />
            </View>

            {receiptUrl ? (
              <AppButton
                label="View Attached Receipt"
                variant="outline"
                onPress={async () => {
                  const res = await openProtectedOrExternalUrl(
                    receiptUrl,
                    `${asStr(claim.claimCode, 'receipt')}-receipt`
                  );
                  if (!res.opened) {
                    notifyError();
                    showErrorToast(
                      'Unable to open receipt',
                      res.fallbackMessage || 'Could not load attached receipt.'
                    );
                  }
                }}
              />
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function DocumentPreviewModal({
  documents,
  activeIndex,
  visible,
  onChangeIndex,
  onClose,
}: {
  documents: Record<string, unknown>[];
  activeIndex: number;
  visible: boolean;
  onChangeIndex: (next: number) => void;
  onClose: () => void;
}) {
  const theme = useAppTheme();
  const safeIdx = Math.max(0, Math.min(activeIndex, Math.max(0, documents.length - 1)));
  const doc = documents[safeIdx];
  if (!doc) return null;

  const title = asStr(doc.title || doc.name || doc.fileName, 'HR Document');
  const fileUrl = asStr(doc.fileUrl || doc.downloadUrl || doc.url);
  const category = asStr(doc.category || doc.documentType, 'HR Document');
  const status = asStr(doc.status, 'VERIFIED').toUpperCase();
  const expiry = doc.expiryDate ? formatShortDate(doc.expiryDate) : null;

  const handleShare = async () => {
    try {
      await Share.share({
        title,
        message: fileUrl ? `${title}\n${fileUrl}` : title,
      });
    } catch {
      // cancelled
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <AppText variant="h3" numberOfLines={1}>{title}</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {category} {expiry ? `· Exp ${expiry}` : ''}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close document preview"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <AppSymbol name="xmark" size={18} color={theme.textPrimary} weight="semibold" />
            </Pressable>
          </View>

          <View style={[styles.docPreviewFrame, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
            <CanonicalFileIcon kind={resolveCanonicalFileKind(asStr(doc.fileName || fileUrl || title)) || 'doc'} size={44} />
            <AppText variant="bodySemiBold" numberOfLines={2} style={styles.centerText}>
              {asStr(doc.fileName || title)}
            </AppText>
            <AppBadge label={status} tone={statusTone(status)} />
          </View>

          {documents.length > 1 ? (
            <View style={styles.pagerRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous document"
                disabled={safeIdx <= 0}
                onPress={() => {
                  impactLight();
                  onChangeIndex(Math.max(0, safeIdx - 1));
                }}
                style={[
                  styles.pagerBtn,
                  {
                    backgroundColor: theme.bgCanvas,
                    borderColor: theme.border,
                    opacity: safeIdx <= 0 ? 0.4 : 1,
                  },
                ]}
              >
                <AppSymbol name="chevron.left" size={16} color={theme.textPrimary} />
              </Pressable>
              <AppText variant="captionSemiBold" tabular>
                {safeIdx + 1} / {documents.length}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next document"
                disabled={safeIdx >= documents.length - 1}
                onPress={() => {
                  impactLight();
                  onChangeIndex(Math.min(documents.length - 1, safeIdx + 1));
                }}
                style={[
                  styles.pagerBtn,
                  {
                    backgroundColor: theme.bgCanvas,
                    borderColor: theme.border,
                    opacity: safeIdx >= documents.length - 1 ? 0.4 : 1,
                  },
                ]}
              >
                <AppSymbol name="chevron.right" size={16} color={theme.textPrimary} />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.wizardFooter}>
            {fileUrl ? (
              <View style={styles.flex}>
                <AppButton
                  label="Open / Download"
                  variant="primary"
                  onPress={async () => {
                    const res = await openProtectedOrExternalUrl(
                      fileUrl,
                      asStr(doc.fileName || title)
                    );
                    if (!res.opened) {
                      notifyError();
                      showErrorToast(
                        'Unable to open document',
                        res.fallbackMessage || 'Could not download this document.'
                      );
                    }
                  }}
                />
              </View>
            ) : null}
            <View style={styles.flex}>
              <AppButton
                label="Share"
                variant="outline"
                onPress={() => void handleShare()}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wizardCard: { gap: 14 },
  sectionGap: { gap: 12 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pillChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  proofList: { gap: 8 },
  proofRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  iconActionBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBox: {
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  wizardFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiTile: {
    flex: 1,
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  catLegend: { gap: 8 },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  swatchDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 14,
    maxHeight: '85%',
  },
  modalBody: { gap: 14, paddingBottom: 12 },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docPreviewFrame: {
    padding: 24,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 10,
  },
  centerText: { textAlign: 'center' },
  pagerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  pagerBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
