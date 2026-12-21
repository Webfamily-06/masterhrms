import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import {
  CanonicalFileIcon,
  DocFileIcon,
  PdfFileIcon,
  resolveCanonicalFileKind,
} from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import {
  MorphSegmentedControl,
  MotionLayoutView,
  RollingNumber,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { DatePickerField } from '@/components/ui/picker-fields';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { resolveFileTypeAsset } from '@/constants/masterhrms-assets';
import {
  ApprovalCardSkeleton,
  CalendarSkeleton,
  EmployeeRowSkeleton,
  ProfileSkeleton,
  SkeletonCrossfade,
} from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import type { PickedProofAttachment } from '@/utils/attachment-picker';
import { openMailComposer, openPhoneDialer } from '@/utils/external-links';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { extractAvatarUrl } from '@/utils/media-url';
import { isEssSubTabEnabled } from '@/utils/permissions';
import {
  ProfileChangeCategory,
  ProfileChangeInitialDraft,
  ProfileChangeRequestForm,
} from './ProfileChangeRequestForm';
import { asNum, asStr, employeeDisplayName, formatShortDate, statusTone, todayIsoDate } from './helpers';

const LETTER_PRESETS = [
  'NOC Letter',
  'Employment Verification',
  'Salary Certificate',
  'Address Proof',
  'Experience Letter',
] as const;

const ASSET_URGENCIES = ['low', 'normal', 'high', 'urgent'] as const;

export function EssDocumentsPanel({ initialTab }: { initialTab?: string } = {}) {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const resolvedInitTab: 'vault' | 'requests' | 'contracts' | 'policies' =
    initialTab === 'requests' || initialTab === 'contracts' || initialTab === 'policies'
      ? initialTab
      : 'vault';
  const [tab, setTab] = useState<'vault' | 'requests' | 'contracts' | 'policies'>(resolvedInitTab);
  const [letterTitle, setLetterTitle] = useState('');
  const [letterNotes, setLetterNotes] = useState('');
  const [letterErr, setLetterErr] = useState<string | null>(null);
  const [policyInput, setPolicyInput] = useState('');
  const [policyAnswer, setPolicyAnswer] = useState<string | null>(null);
  const [renewStatus, setRenewStatus] = useState<string | null>(null);
  const [renewTargetDocId, setRenewTargetDocId] = useState<string | null>(null);
  const [renewedAttachment, setRenewedAttachment] = useState<PickedProofAttachment | null>(null);

  const docsQuery = useQuery({ queryKey: ['ess-documents'], queryFn: () => hrmsApi.getDocuments(), enabled: tab === 'vault' });
  const complianceQuery = useQuery({
    queryKey: ['ess-doc-compliance'],
    queryFn: () => hrmsApi.getMyDocumentCompliance(),
    enabled: tab === 'vault',
  });
  const reqsQuery = useQuery({ queryKey: ['ess-doc-requests'], queryFn: () => hrmsApi.getMyDocumentRequests(), enabled: tab === 'requests' });
  const contractsQuery = useQuery({ queryKey: ['ess-contracts'], queryFn: () => hrmsApi.getMyContracts(), enabled: tab === 'contracts' });
  const acksQuery = useQuery({ queryKey: ['ess-doc-acks'], queryFn: () => hrmsApi.getMyDocumentAcknowledgements(), enabled: tab === 'policies' });

  const ownDocuments = useMemo(
    () => (docsQuery.data || []).filter((doc) => Boolean(doc.employeeId && asStr(doc.id))),
    [docsQuery.data]
  );

  const activeRenewDoc = useMemo(() => {
    if (ownDocuments.length === 0) return null;
    if (renewTargetDocId) {
      const matched = ownDocuments.find((doc) => asStr(doc.id) === renewTargetDocId);
      if (matched) return matched;
    }
    return ownDocuments[0];
  }, [ownDocuments, renewTargetDocId]);

  const activeRenewDocId = activeRenewDoc ? asStr(activeRenewDoc.id) : '';
  const activeRenewDocTitle = activeRenewDoc
    ? asStr(activeRenewDoc.title || activeRenewDoc.name || activeRenewDoc.fileName, 'Document')
    : '';

  const renewMutation = useMutation({
    mutationFn: async ({ docId, file }: { docId: string; file: PickedProofAttachment }) =>
      hrmsApi.renewMyDocument(docId, {
        fileName: file.name,
        fileUrl: file.dataUrl,
        notes: 'Submitted renewal from MasterHRMS mobile app',
      }),
    onSuccess: async (_res, vars) => {
      setRenewedAttachment(vars.file);
      void notifySuccess();
      setRenewStatus('Document renewal uploaded and sent to HR for verification.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-documents'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-doc-compliance'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setRenewStatus(err instanceof Error ? err.message : 'Unable to upload renewal.');
    },
  });

  const policyStats = useMemo(() => {
    const list = acksQuery.data || [];
    const acked = list.filter((a) => Boolean(a.acknowledgedAt || asStr(a.status).toLowerCase() === 'acknowledged')).length;
    return { total: list.length, acknowledged: acked, pending: Math.max(0, list.length - acked) };
  }, [acksQuery.data]);

  const createReqMutation = useMutation({
    mutationFn: () => hrmsApi.createMyDocumentRequest({ title: letterTitle.trim(), notes: letterNotes.trim() }),
    onSuccess: async () => {
      setLetterTitle('');
      setLetterNotes('');
      setLetterErr(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-doc-requests'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setLetterErr(err instanceof Error ? err.message : 'Unable to request HR letter.');
    },
  });

  const ackMutation = useMutation({
    mutationFn: (docId: string) => hrmsApi.acknowledgeMyDocument(docId),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-doc-acks'] });
    },
    onError: () => void notifyError(),
  });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'vault', label: 'Vault' },
          { key: 'requests', label: 'Letters' },
          { key: 'contracts', label: 'Contracts' },
          { key: 'policies', label: 'Policies' },
        ]}
      />

      <SwipeTabView
        tabs={['vault', 'requests', 'contracts', 'policies'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'vault' ? (
        docsQuery.isLoading ? (
          <EmployeeRowSkeleton count={4} />
        ) : (
          <>
            {complianceQuery.data && (complianceQuery.data.totalRequired !== undefined || complianceQuery.data.complianceScore !== undefined) ? (
              <AppCard padding={14} style={styles.formCard}>
                <View style={styles.rowBetween}>
                  <AppText variant="cardTitle">Document Compliance</AppText>
                  <AppBadge
                    label={`${asNum(complianceQuery.data.complianceScore ?? complianceQuery.data.completionPercentage, 100)}%`}
                    tone={asNum(complianceQuery.data.complianceScore ?? complianceQuery.data.completionPercentage, 100) >= 80 ? 'success' : 'warning'}
                  />
                </View>
                <AppText variant="caption" color={theme.textSecondary}>
                  Verified: {asNum(complianceQuery.data.verifiedCount ?? complianceQuery.data.completedCount, 0)} · Missing/Expiring:{' '}
                  {asNum(complianceQuery.data.missingCount ?? complianceQuery.data.expiredCount, 0)}
                </AppText>
              </AppCard>
            ) : null}

            {renewStatus ? (
              <AppText variant="captionSemiBold" color={theme.accentInfo}>
                {renewStatus}
              </AppText>
            ) : null}

            {ownDocuments.length > 0 && activeRenewDocId ? (
              <AppCard padding={14} style={styles.formCard}>
                <View style={styles.rowBetween}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>
                    Document Renewal
                  </AppText>
                  <AppBadge label={activeRenewDocTitle} tone="info" />
                </View>
                {ownDocuments.length > 1 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    {ownDocuments.map((doc, idx) => {
                      const id = asStr(doc.id);
                      const label = asStr(doc.title || doc.name || doc.fileName, `Document ${idx + 1}`);
                      const active = id === activeRenewDocId;
                      return (
                        <Pressable
                          key={id || String(idx)}
                          onPress={() => {
                            impactLight();
                            setRenewTargetDocId(id);
                            setRenewedAttachment(null);
                            setRenewStatus(null);
                          }}
                          style={[
                            styles.chipBtn,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                            {label}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}
                <AnimatedMobileFileUpload
                  compact
                  title="Upload renewed document"
                  subtitle="Photo or PDF copy"
                  sources={['library', 'camera', 'document']}
                  attachment={renewedAttachment}
                  disabled={renewMutation.isPending}
                  onAttach={async (picked) => {
                    setRenewStatus(null);
                    await renewMutation.mutateAsync({ docId: activeRenewDocId, file: picked });
                  }}
                  onRemove={() => setRenewedAttachment(null)}
                  testID="document-renewal-upload"
                />
              </AppCard>
            ) : null}

            {(docsQuery.data || []).length === 0 ? (
              <EmptyState title="No Documents Shared" message="Employment letters and policies will appear here." />
            ) : (
              <GroupedSection header="My Documents">
                {(docsQuery.data || []).map((doc, idx) => {
                  const docId = asStr(doc.id);
                  const expiry = doc.expiryDate ? formatShortDate(doc.expiryDate) : null;
                  const isOwnDoc = Boolean(doc.employeeId);
                  const isSelectedForRenew = isOwnDoc && docId === activeRenewDocId;
                  const st = asStr(doc.status, 'VERIFIED').toUpperCase();
                  const fileHint = asStr(doc.fileName || doc.fileUrl || doc.title);
                  const canonicalKind = resolveCanonicalFileKind(fileHint);
                  return (
                    <GroupedRow
                      key={docId || String(idx)}
                      title={asStr(doc.title || doc.name || doc.fileName, 'Document')}
                      subtitle={[asStr(doc.category || doc.documentType, 'HR Document'), expiry ? `Exp ${expiry}` : null].filter(Boolean).join(' · ')}
                      leading={
                        canonicalKind ? (
                          <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                            <CanonicalFileIcon kind={canonicalKind} size={22} />
                          </View>
                        ) : (
                          <MasterHrmsAssetIcon
                            name={resolveFileTypeAsset(fileHint)}
                            size={22}
                            containerSize={36}
                            backgroundColor={theme.bgBrandSoft}
                            radius={Radius.sm}
                          />
                        )
                      }
                      trailing={
                        <View style={styles.trailingRow}>
                          <AppBadge label={st} tone={statusTone(st)} />
                          {isOwnDoc && docId ? (
                            <Pressable
                              disabled={renewMutation.isPending}
                              onPress={() => {
                                impactLight();
                                setRenewTargetDocId(docId);
                                setRenewedAttachment(null);
                                setRenewStatus(null);
                              }}
                              style={[
                                styles.miniBtn,
                                { backgroundColor: isSelectedForRenew ? theme.brandPrimary : theme.bgInfoSoft },
                              ]}
                            >
                              <AppText
                                variant="micro"
                                color={isSelectedForRenew ? theme.textOnBrand : theme.accentInfo}
                              >
                                {isSelectedForRenew ? 'Renewing' : 'Renew'}
                              </AppText>
                            </Pressable>
                          ) : null}
                        </View>
                      }
                      isLast={idx === (docsQuery.data || []).length - 1}
                    />
                  );
                })}
              </GroupedSection>
            )}
          </>
        )
      ) : null}

      {tab === 'requests' ? (
        <>
          <AppCard padding={16} style={styles.formCard}>
            <AppText variant="cardTitle">Request HR Letter (NOC / Experience / Address Proof)</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {LETTER_PRESETS.map((preset) => {
                const active = letterTitle === preset;
                return (
                  <Pressable
                    key={preset}
                    onPress={() => {
                      impactLight();
                      setLetterTitle(preset);
                    }}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                      {preset}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
            <TextInput
              value={letterTitle}
              onChangeText={setLetterTitle}
              placeholder="Letter type (e.g. Employment Verification / NOC)"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={letterNotes}
              onChangeText={setLetterNotes}
              placeholder="Purpose or recipient details..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
              multiline
              style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {letterErr ? <AppText variant="caption" color={theme.danger}>{letterErr}</AppText> : null}
            <AppButton
              label={createReqMutation.isPending ? 'Submitting...' : 'Request Letter'}
              variant="primary"
              loading={createReqMutation.isPending}
              disabled={!letterTitle.trim()}
              onPress={() => createReqMutation.mutate()}
            />
          </AppCard>
          {(reqsQuery.data || []).length > 0 ? (
            <GroupedSection header="Letter Requests">
              {(reqsQuery.data || []).map((r, idx) => (
                <GroupedRow
                  key={asStr(r.id) || String(idx)}
                  title={asStr(r.title || r.documentType || r.letterType, 'Letter Request')}
                  subtitle={formatShortDate(r.createdAt)}
                  leading={
                    <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                      <DocFileIcon size={20} />
                    </View>
                  }
                  trailing={<AppBadge label={asStr(r.status, 'PENDING').toUpperCase()} tone={statusTone(r.status)} />}
                  isLast={idx === (reqsQuery.data || []).length - 1}
                />
              ))}
            </GroupedSection>
          ) : null}
        </>
      ) : null}

      {tab === 'contracts' ? (
        contractsQuery.isLoading ? (
          <EmployeeRowSkeleton count={4} />
        ) : (contractsQuery.data || []).length === 0 ? (
          <EmptyState title="No Active Contracts" message="Signed employment agreements will appear here." />
        ) : (
          <GroupedSection header="Employment Contracts">
            {(contractsQuery.data || []).map((c, idx) => (
              <GroupedRow
                key={asStr(c.id) || String(idx)}
                title={asStr(c.title || c.contractName, 'Employment Contract')}
                subtitle={`${formatShortDate(c.startDate)} → ${formatShortDate(c.endDate, 'Ongoing')}`}
                leading={
                  <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                    <PdfFileIcon size={20} />
                  </View>
                }
                trailing={<AppBadge label={asStr(c.status, 'ACTIVE').toUpperCase()} tone={statusTone(c.status)} />}
                isLast={idx === (contractsQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'policies' ? (
        <>
          <AppCard padding={14} style={styles.formCard}>
            <AppText variant="cardTitle">Ask HR Policy Assistant</AppText>
            <TextInput
              value={policyInput}
              onChangeText={setPolicyInput}
              placeholder="Ask about leave carryover, WFH, or notice period..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="send"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <AppButton
              label="Ask Assistant"
              variant="info"
              disabled={!policyInput.trim()}
              onPress={async () => {
                try {
                  const res = await hrmsApi.askPolicyAssistant(policyInput.trim());
                  const ans = asStr(res.answer) || asStr(res.reply) || asStr((res.data as Record<string, unknown> | undefined)?.answer, 'Guidance received.');
                  setPolicyAnswer(ans);
                  void notifySuccess();
                } catch (e: unknown) {
                  void notifyError();
                  setPolicyAnswer(e instanceof Error ? e.message : 'Assistant unavailable.');
                }
              }}
            />
            {policyAnswer ? <AppText variant="body" color={theme.textPrimary}>{policyAnswer}</AppText> : null}
          </AppCard>
          {policyStats.total > 0 ? (
            <View style={styles.statGrid3}>
              <AppCard padding={12} style={styles.statCard}>
                <AppText variant="h3" color={theme.textPrimary} tabular>{policyStats.total}</AppText>
                <AppText variant="micro" color={theme.textSecondary}>Total</AppText>
              </AppCard>
              <AppCard padding={12} style={styles.statCard}>
                <AppText variant="h3" color={theme.warning} tabular>{policyStats.pending}</AppText>
                <AppText variant="micro" color={theme.textSecondary}>Pending</AppText>
              </AppCard>
              <AppCard padding={12} style={styles.statCard}>
                <AppText variant="h3" color={theme.success} tabular>{policyStats.acknowledged}</AppText>
                <AppText variant="micro" color={theme.textSecondary}>Signed</AppText>
              </AppCard>
            </View>
          ) : null}

          {(acksQuery.data || []).length > 0 ? (
            <GroupedSection header="Policy Acknowledgements">
              {(acksQuery.data || []).map((a, idx) => {
                const docId = asStr(a.documentId || a.id);
                const acked = Boolean(a.acknowledgedAt || asStr(a.status).toLowerCase() === 'acknowledged');
                return (
                  <GroupedRow
                    key={docId || String(idx)}
                    title={asStr(a.title || (a.document as Record<string, unknown> | undefined)?.title, 'Company Policy')}
                    subtitle={acked ? `Acknowledged ${formatShortDate(a.acknowledgedAt)}` : 'Acknowledgement required'}
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgVioletSoft }]}>
                        <DocFileIcon size={20} />
                      </View>
                    }
                    trailing={
                      acked ? (
                        <AppBadge label="SIGNED" tone="success" />
                      ) : docId ? (
                        <Pressable
                          onPress={() => ackMutation.mutate(docId)}
                          style={[styles.miniBtn, { backgroundColor: theme.bgBrandSoft }]}
                        >
                          <AppText variant="micro" color={theme.brandPrimary}>
                            Acknowledge
                          </AppText>
                        </Pressable>
                      ) : null
                    }
                    isLast={idx === (acksQuery.data || []).length - 1}
                  />
                );
              })}
            </GroupedSection>
          ) : null}
        </>
      ) : null}
      </SwipeTabView>
    </View>
  );
}

export function EssAssetsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'assigned' | 'requests'>('assigned');
  const [requestMode, setRequestMode] = useState<'new' | 'repair'>('new');
  const [assetType, setAssetType] = useState('');
  const [urgency, setUrgency] = useState<(typeof ASSET_URGENCIES)[number]>('normal');
  const [reason, setReason] = useState('');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const assetsQuery = useQuery({ queryKey: ['ess-assets'], queryFn: () => hrmsApi.getAssets(), enabled: tab === 'assigned' });
  const reqsQuery = useQuery({ queryKey: ['ess-asset-requests'], queryFn: () => hrmsApi.getMyAssetRequests(), enabled: tab === 'requests' });
  const assetTypesQuery = useQuery({
    queryKey: ['ess-asset-types'],
    queryFn: () => hrmsApi.getMyAssetTypes(),
    enabled: tab === 'requests',
  });

  const categorySuggestions = useMemo(() => {
    const names = (assetTypesQuery.data || [])
      .map((c) => asStr(c.name || c.title))
      .filter(Boolean);
    return names.length > 0 ? names : ['Laptop', 'External Monitor', 'Keyboard & Mouse', 'Headset', 'Mobile Device'];
  }, [assetTypesQuery.data]);

  const ackMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.acknowledgeMyAsset(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-assets'] });
    },
    onError: () => void notifyError(),
  });

  const reqMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createMyAssetRequest({
        assetType: assetType.trim(),
        title:
          requestMode === 'repair'
            ? `Issue / Repair: ${assetType.trim()}`
            : assetType.trim(),
        reason:
          requestMode === 'repair'
            ? `[REPORT ISSUE / REPAIR] ${reason.trim()}`
            : reason.trim(),
        urgency,
      }),
    onSuccess: async () => {
      setAssetType('');
      setReason('');
      setUrgency('normal');
      setErrMsg(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-asset-requests'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrMsg(err instanceof Error ? err.message : 'Unable to submit asset request.');
    },
  });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'assigned', label: 'Assigned Assets' },
          { key: 'requests', label: 'Requests & Repairs' },
        ]}
      />

      <SwipeTabView
        tabs={['assigned', 'requests'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'assigned' ? (
        assetsQuery.isLoading ? (
          <EmployeeRowSkeleton count={4} />
        ) : (assetsQuery.data || []).length === 0 ? (
          <EmptyState title="No Assets Assigned" message="Company laptops and accessories assigned to you will appear here." />
        ) : (
          <GroupedSection header="Assigned Equipment">
            {(assetsQuery.data || []).map((asset, idx) => {
              const id = asStr(asset.assignmentId || asset.id);
              const nested = asset.asset as Record<string, unknown> | undefined;
              const name = asStr(asset.name || asset.assetName || nested?.name, 'Hardware Asset');
              const tag = asStr(asset.assetTag || nested?.assetTag || asset.serialNumber || nested?.serialNumber, 'Assigned');
              const serial = asStr(asset.serialNumber || nested?.serialNumber);
              const cond = asStr(asset.condition || nested?.condition);
              const acked = Boolean(asset.acknowledgedAt);
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={name}
                  subtitle={[`Tag: ${tag}`, serial && serial !== tag ? `SN: ${serial}` : null, cond ? cond.toUpperCase() : null].filter(Boolean).join(' · ')}
                  leading={
                    <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                      <AppSymbol name="laptop" size={18} color={theme.accentInfo} weight="medium" />
                    </View>
                  }
                  trailing={
                    <View style={styles.trailingRow}>
                      <Pressable
                        onPress={() => {
                          impactLight();
                          setRequestMode('repair');
                          setAssetType(`${name} (${tag})`);
                          setTab('requests');
                        }}
                        style={[styles.miniBtn, { backgroundColor: theme.bgWarningSoft }]}
                      >
                        <AppText variant="micro" color={theme.warning}>
                          Issue
                        </AppText>
                      </Pressable>
                      {acked ? (
                        <AppBadge label="SIGNED" tone="success" />
                      ) : id ? (
                        <Pressable onPress={() => ackMutation.mutate(id)} style={[styles.miniBtn, { backgroundColor: theme.bgBrandSoft }]}>
                          <AppText variant="micro" color={theme.brandPrimary}>
                            Ack
                          </AppText>
                        </Pressable>
                      ) : (
                        <AppBadge label="ASSIGNED" tone="info" />
                      )}
                    </View>
                  }
                  isLast={idx === (assetsQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : (
        <>
          <AppCard padding={16} style={styles.formCard}>
            <AppText variant="cardTitle">
              {requestMode === 'repair' ? 'Report Asset Damage or Repair' : 'Request New Equipment'}
            </AppText>
            <SegmentedControl
              value={requestMode}
              onChange={setRequestMode}
              options={[
                { key: 'new', label: 'New Equipment' },
                { key: 'repair', label: 'Report Issue / Repair' },
              ]}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {categorySuggestions.map((cat) => {
                const active = assetType === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => {
                      impactLight();
                      setAssetType(cat);
                    }}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                      {cat}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
            <TextInput
              value={assetType}
              onChangeText={setAssetType}
              placeholder={requestMode === 'repair' ? 'Asset name & tag (e.g. MacBook Pro · AST-104)' : 'Equipment (e.g. External Monitor, Keyboard)'}
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="words"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <View style={styles.chipWrap}>
              {ASSET_URGENCIES.map((u) => {
                const active = urgency === u;
                return (
                  <Pressable
                    key={u}
                    onPress={() => {
                      impactLight();
                      setUrgency(u);
                    }}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                      {u.toUpperCase()}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder={requestMode === 'repair' ? 'Describe the hardware issue, damage, or error...' : 'Business justification or specs needed...'}
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
              multiline
              style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {errMsg ? <AppText variant="caption" color={theme.danger}>{errMsg}</AppText> : null}
            <AppButton
              label={
                reqMutation.isPending
                  ? 'Submitting...'
                  : requestMode === 'repair'
                    ? 'Submit Repair / Issue Report'
                    : 'Submit Asset Request'
              }
              variant={requestMode === 'repair' ? 'danger' : 'primary'}
              loading={reqMutation.isPending}
              disabled={!assetType.trim() || !reason.trim()}
              onPress={() => reqMutation.mutate()}
            />
          </AppCard>
          {(reqsQuery.data || []).length > 0 ? (
            <GroupedSection header="My Asset Requests">
              {(reqsQuery.data || []).map((r, idx) => (
                <GroupedRow
                  key={asStr(r.id) || String(idx)}
                  title={asStr(r.title || r.assetType, 'Asset Request')}
                  subtitle={asStr(r.reason, formatShortDate(r.createdAt))}
                  trailing={<AppBadge label={asStr(r.status, 'PENDING').toUpperCase()} tone={statusTone(r.status)} />}
                  isLast={idx === (reqsQuery.data || []).length - 1}
                />
              ))}
            </GroupedSection>
          ) : null}
        </>
      )}
      </SwipeTabView>
    </View>
  );
}

export function EssPeoplePanel({ initialTab }: { initialTab?: string } = {}) {
  const theme = useAppTheme();
  const user = useAppStore((s) => s.user);
  const kudosEnabled = isEssSubTabEnabled(user, 'engagement-suite');
  const queryClient = useQueryClient();
  const resolvedInitTab: 'directory' | 'announcements' | 'holidays' | 'kudos' =
    initialTab === 'announcements' || initialTab === 'holidays' || (initialTab === 'kudos' && kudosEnabled)
      ? initialTab
      : 'directory';
  const [tab, setTab] = useState<'directory' | 'announcements' | 'holidays' | 'kudos'>(resolvedInitTab);
  const [search, setSearch] = useState('');

  const dirQuery = useQuery({ queryKey: ['ess-directory'], queryFn: () => hrmsApi.getDirectory(), enabled: tab === 'directory' });
  const chatContactsQuery = useQuery({
    queryKey: ['chat-contacts'],
    queryFn: () => chatApi.getContacts(),
    enabled: tab === 'directory',
    staleTime: 60_000,
  });
  const annQuery = useQuery({ queryKey: ['ess-announcements'], queryFn: () => hrmsApi.getOrgAnnouncements(), enabled: tab === 'announcements' });
  const holQuery = useQuery({ queryKey: ['ess-holidays'], queryFn: () => hrmsApi.getOrgHolidays(), enabled: tab === 'holidays' });
  const engQuery = useQuery({ queryKey: ['ess-engagement'], queryFn: () => hrmsApi.getMyEngagementHub(), enabled: tab === 'kudos' });

  const ackAnnMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.acknowledgeAnnouncement(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-announcements'] });
    },
    onError: () => void notifyError(),
  });

  const contactAvatarMap = useMemo(() => {
    const byEmail = new Map<string, string>();
    const byName = new Map<string, string>();
    for (const c of chatContactsQuery.data || []) {
      if (!c.avatarUrl) continue;
      if (c.email) byEmail.set(c.email.trim().toLowerCase(), c.avatarUrl);
      if (c.name) byName.set(c.name.trim().toLowerCase(), c.avatarUrl);
    }
    return { byEmail, byName };
  }, [chatContactsQuery.data]);

  const filteredDirectory = useMemo(() => {
    const list = dirQuery.data || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) => {
      const desigName =
        asStr((p.designation as Record<string, unknown> | undefined)?.name) ||
        asStr(p.designation) ||
        asStr(p.position);
      const deptName =
        asStr((p.department as Record<string, unknown> | undefined)?.name) ||
        asStr(p.department);
      return `${employeeDisplayName(p)} ${desigName} ${deptName} ${asStr(p.email)}`
        .toLowerCase()
        .includes(q);
    });
  }, [dirQuery.data, search]);

  const kudosFeed = useMemo(() => {
    const raw = engQuery.data || {};
    const list = (raw.kudos || raw.wallPosts || raw.feed || []) as Record<string, unknown>[];
    return Array.isArray(list) ? list : [];
  }, [engQuery.data]);

  return (
    <MotionLayoutView style={styles.stack}>
      <MorphSegmentedControl<'directory' | 'announcements' | 'holidays' | 'kudos'>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'directory', label: 'Directory' },
          { value: 'announcements', label: 'News' },
          { value: 'holidays', label: 'Holidays' },
          ...(kudosEnabled ? [{ value: 'kudos' as const, label: 'Kudos' }] : []),
        ]}
      />

      <SwipeTabView
        tabs={kudosEnabled ? (['directory', 'announcements', 'holidays', 'kudos'] as const) : (['directory', 'announcements', 'holidays'] as const)}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'directory' ? (
        <MotionLayoutView style={styles.stack}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search colleagues by name or role..."
            placeholderTextColor={theme.textMuted}
            autoComplete="off"
            textContentType="none"
            autoCapitalize="none"
            returnKeyType="search"
            style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
          />
          <SkeletonCrossfade isLoading={dirQuery.isLoading} skeleton={<EmployeeRowSkeleton count={6} />}>
            {filteredDirectory.length === 0 ? (
              <EmptyState
                illustration="teams"
                appearance="filled"
                accent="primary"
                backdrop="floor"
                title="No Colleagues Found"
                message="Try another name or department search."
              />
            ) : (
              <GroupedSection
                header="Directory"
                headerRight={
                  <RollingNumber
                    value={filteredDirectory.length}
                    variant="micro"
                    color={theme.brandPrimary}
                  />
                }
                disableViewToggle
              >
                {filteredDirectory.slice(0, 40).map((person, idx) => {
                  const name = employeeDisplayName(person, 'Colleague');
                  const desigObj = person.designation as Record<string, unknown> | undefined;
                  const deptObj = person.department as Record<string, unknown> | undefined;
                  const role =
                    asStr(desigObj?.name) ||
                    asStr(person.position || person.jobTitle) ||
                    asStr(deptObj?.name) ||
                    'Employee';
                  const email = asStr(person.email);
                  const phone = asStr(person.phone || person.mobile);
                  const avatarUrl =
                    extractAvatarUrl(person) ||
                    (email ? contactAvatarMap.byEmail.get(email.toLowerCase()) || null : null) ||
                    contactAvatarMap.byName.get(name.toLowerCase()) ||
                    null;
                  return (
                    <StaggerReveal key={asStr(person.id) || String(idx)} index={Math.min(idx, 7)}>
                      <GroupedRow
                        title={name}
                        subtitle={role}
                        leading={
                          <TalentoAvatar
                            name={name}
                            avatarUrl={avatarUrl}
                            index={idx}
                            size={40}
                          />
                        }
                        trailing={
                          <View style={styles.trailingRow}>
                            {phone ? (
                              <Pressable
                                accessibilityLabel={`Call ${name}`}
                                onPress={() => void openPhoneDialer(phone)}
                                style={[styles.contactBtn, { backgroundColor: theme.bgSuccessSoft }]}
                              >
                                <AppSymbol name="phone" size={16} color={theme.success} weight="medium" />
                              </Pressable>
                            ) : null}
                            {email ? (
                              <Pressable
                                accessibilityLabel={`Email ${name}`}
                                onPress={() => void openMailComposer(email)}
                                style={[styles.contactBtn, { backgroundColor: theme.bgInfoSoft }]}
                              >
                                <AppSymbol name="envelope" size={16} color={theme.accentInfo} weight="medium" />
                              </Pressable>
                            ) : null}
                          </View>
                        }
                        isLast={idx === Math.min(filteredDirectory.length, 40) - 1}
                      />
                    </StaggerReveal>
                  );
                })}
              </GroupedSection>
            )}
          </SkeletonCrossfade>
        </MotionLayoutView>
      ) : null}

      {tab === 'announcements' ? (
        annQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : (annQuery.data || []).length === 0 ? (
          <EmptyState title="No Announcements" message="Company-wide broadcasts from HR will appear here." />
        ) : (
          <GroupedSection header="Announcements">
            {(annQuery.data || []).map((ann, idx) => {
              const id = asStr(ann.id);
              const acked = Boolean(ann.acknowledged || ann.isAcknowledged);
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={asStr(ann.title, 'Announcement')}
                  subtitle={asStr(ann.summary || ann.content, formatShortDate(ann.publishDate || ann.createdAt))}
                  leading={
                    <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                      <AppSymbol name="megaphone" size={18} color={theme.brandPrimary} weight="medium" />
                    </View>
                  }
                  trailing={
                    acked ? (
                      <AppBadge label="READ" tone="success" />
                    ) : id ? (
                      <Pressable onPress={() => ackAnnMutation.mutate(id)} style={[styles.miniBtn, { backgroundColor: theme.bgBrandSoft }]}>
                        <AppText variant="micro" color={theme.brandPrimary}>
                          Ack
                        </AppText>
                      </Pressable>
                    ) : null
                  }
                  isLast={idx === (annQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'holidays' ? (
        holQuery.isLoading ? (
          <CalendarSkeleton />
        ) : (holQuery.data || []).length === 0 ? (
          <EmptyState title="No Holidays Listed" message="Upcoming company holidays will appear here." />
        ) : (
          <GroupedSection header="Holiday Calendar">
            {(holQuery.data || []).map((h, idx) => (
              <GroupedRow
                key={asStr(h.id) || String(idx)}
                title={asStr(h.name || h.title, 'Holiday')}
                subtitle={formatShortDate(h.date || h.holidayDate)}
                leading={
                  <View style={[styles.iconTile, { backgroundColor: theme.bgSuccessSoft }]}>
                    <AppSymbol name="calendar" size={18} color={theme.success} weight="medium" />
                  </View>
                }
                trailing={<AppBadge label={asStr(h.type, 'PUBLIC').toUpperCase()} tone="info" />}
                isLast={idx === (holQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'kudos' ? (
        engQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : kudosFeed.length === 0 ? (
          <EmptyState title="No Kudos Posted Yet" message="Peer shoutouts and team celebrations will appear here." />
        ) : (
          <GroupedSection header="Peer Kudos & Social Wall">
            {kudosFeed.map((k, idx) => (
              <GroupedRow
                key={asStr(k.id) || String(idx)}
                title={asStr(k.coreValue || k.title, 'Peer Recognition')}
                subtitle={asStr(k.message || k.content, 'Team appreciation')}
                leading={
                  <View style={[styles.iconTile, { backgroundColor: theme.bgVioletSoft }]}>
                    <AppSymbol name="star" size={18} color={theme.accentViolet} weight="medium" filled />
                  </View>
                }
                trailing={<AppBadge label={`+${asStr(String(k.points || 25))} pts`} tone="violet" />}
                isLast={idx === kudosFeed.length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}
      </SwipeTabView>
    </MotionLayoutView>
  );
}

export function EssSupportPanel() {
  const theme = useAppTheme();
  const user = useAppStore((s) => s.user);
  const poshEnabled = isEssSubTabEnabled(user, 'posh-compliance');
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'helpdesk' | 'posh'>('helpdesk');
  const [subject, setSubject] = useState('');
  const [desc, setDesc] = useState('');
  const [ticketErr, setTicketErr] = useState<string | null>(null);

  // POSH Safe Space fields
  const [respondent, setRespondent] = useState('');
  const [incidentDate, setIncidentDate] = useState(todayIsoDate);
  const [summary, setSummary] = useState('');
  const [poshErr, setPoshErr] = useState<string | null>(null);

  const ticketsQuery = useQuery({ queryKey: ['ess-tickets'], queryFn: () => hrmsApi.getTickets(), enabled: tab === 'helpdesk' });
  const poshQuery = useQuery({
    queryKey: ['ess-posh-cases'],
    queryFn: () => hrmsApi.getMyPoshCases(),
    enabled: tab === 'posh',
    staleTime: 0,
    gcTime: 60_000,
  });

  const ticketMutation = useMutation({
    mutationFn: () => hrmsApi.createTicket(subject.trim(), desc.trim() || subject.trim()),
    onSuccess: async () => {
      setSubject('');
      setDesc('');
      setTicketErr(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-tickets'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setTicketErr(err instanceof Error ? err.message : 'Unable to create ticket.');
    },
  });

  const poshMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createMyPoshCase({
        respondentName: respondent.trim(),
        incidentDate: incidentDate.trim(),
        summary: summary.trim(),
      }),
    onSuccess: async () => {
      setRespondent('');
      setSummary('');
      setPoshErr(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-posh-cases'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setPoshErr(err instanceof Error ? err.message : 'Unable to submit confidential POSH case.');
    },
  });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'helpdesk', label: 'HR / IT Helpdesk' },
          ...(poshEnabled ? [{ key: 'posh' as const, label: 'POSH Safe Space' }] : []),
        ]}
      />

      <SwipeTabView
        tabs={poshEnabled ? (['helpdesk', 'posh'] as const) : (['helpdesk'] as const)}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'helpdesk' ? (
        <>
          <AppCard padding={16} style={styles.formCard}>
            <AppText variant="cardTitle">Raise HR / IT Support Ticket</AppText>
            <TextInput
              value={subject}
              onChangeText={setSubject}
              placeholder="Ticket subject"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={desc}
              onChangeText={setDesc}
              placeholder="Describe your request..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
              multiline
              style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {ticketErr ? <AppText variant="caption" color={theme.danger}>{ticketErr}</AppText> : null}
            <AppButton
              label={ticketMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
              variant="primary"
              loading={ticketMutation.isPending}
              disabled={!subject.trim()}
              onPress={() => ticketMutation.mutate()}
            />
          </AppCard>
          {(ticketsQuery.data || []).length > 0 ? (
            <GroupedSection header="Recent Tickets">
              {(ticketsQuery.data || []).map((tk, idx) => (
                <GroupedRow
                  key={asStr(tk.id) || String(idx)}
                  title={asStr(tk.subject || tk.title, 'Support Ticket')}
                  subtitle={formatShortDate(tk.createdAt)}
                  trailing={<AppBadge label={asStr(tk.status, 'OPEN').toUpperCase()} tone={statusTone(tk.status)} />}
                  isLast={idx === (ticketsQuery.data || []).length - 1}
                />
              ))}
            </GroupedSection>
          ) : null}
        </>
      ) : (
        <>
          <AppCard padding={16} style={styles.formCard}>
            <View style={styles.rowGap}>
              <AppSymbol name="shield.alert" size={20} color={theme.danger} weight="semibold" />
              <AppText variant="cardTitle">Confidential POSH ICC Filing</AppText>
            </View>
            <AppText variant="caption" color={theme.textSecondary}>
              Submissions go directly to the Internal Complaints Committee (ICC) with strict confidentiality.
            </AppText>
            <TextInput
              value={respondent}
              onChangeText={setRespondent}
              placeholder="Respondent name"
              placeholderTextColor={theme.textMuted}
              autoComplete="name"
              textContentType="name"
              autoCapitalize="words"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <DatePickerField
              label="Incident Date"
              value={incidentDate}
              onChange={setIncidentDate}
            />
            <TextInput
              value={summary}
              onChangeText={setSummary}
              placeholder="Incident summary & details..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
              multiline
              style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {poshErr ? <AppText variant="caption" color={theme.danger}>{poshErr}</AppText> : null}
            <AppButton
              label={poshMutation.isPending ? 'Filing...' : 'Submit Confidential Report'}
              variant="danger"
              loading={poshMutation.isPending}
              disabled={!respondent.trim() || !summary.trim()}
              onPress={() => poshMutation.mutate()}
            />
          </AppCard>
          {(poshQuery.data || []).length > 0 ? (
            <GroupedSection header="My Confidential Filings">
              {(poshQuery.data || []).map((c, idx) => (
                <GroupedRow
                  key={asStr(c.id) || String(idx)}
                  title={asStr(c.caseNumber || c.caseCode, 'ICC Case')}
                  subtitle={formatShortDate(c.incidentDate || c.createdAt)}
                  trailing={<AppBadge label={asStr(c.status, 'FILED').toUpperCase()} tone={statusTone(c.status)} />}
                  isLast={idx === (poshQuery.data || []).length - 1}
                />
              ))}
            </GroupedSection>
          ) : null}
        </>
      )}
      </SwipeTabView>
    </View>
  );
}

function normalizeChangeCategory(raw: unknown): ProfileChangeCategory {
  const val = String(raw || '').toLowerCase();
  if (val === 'address' || val === 'emergency_contact' || val === 'banking' || val === 'tax_identity') {
    return val;
  }
  return 'personal';
}

function asStringRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v !== null && v !== undefined && String(v).trim()) {
      out[k] = String(v);
    }
  }
  return out;
}

export function EssProfileRequestsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'CORRECTION_REQUESTED' | 'DRAFT' | 'APPROVED'>('ALL');
  const [editingDraft, setEditingDraft] = useState<ProfileChangeInitialDraft | null>(null);
  const [cancelErr, setCancelErr] = useState<string | null>(null);

  const reqsQuery = useQuery({
    queryKey: ['ess-profile-requests', statusFilter],
    queryFn: () =>
      hrmsApi.getMyProfileChangeRequests(
        statusFilter === 'ALL' ? undefined : { status: statusFilter }
      ),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.cancelMyProfileChangeRequest(id, 'Cancelled by employee on mobile'),
    onSuccess: async () => {
      setCancelErr(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-profile-requests'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setCancelErr(err instanceof Error ? err.message : 'Unable to cancel change request.');
    },
  });

  return (
    <View style={styles.stack}>
      <AppCard padding={16} style={styles.formCard}>
        <AppText variant="cardTitle">Request Profile Update</AppText>
        <ProfileChangeRequestForm
          initialDraft={editingDraft}
          onCancelEdit={() => setEditingDraft(null)}
          onCompleted={() => setEditingDraft(null)}
        />
      </AppCard>

      <SegmentedControl
        scrollable
        value={statusFilter}
        onChange={setStatusFilter}
        options={[
          { key: 'ALL', label: 'All' },
          { key: 'PENDING', label: 'Pending' },
          { key: 'CORRECTION_REQUESTED', label: 'Correction' },
          { key: 'DRAFT', label: 'Drafts' },
          { key: 'APPROVED', label: 'Approved' },
        ]}
      />

      {cancelErr ? <AppText variant="caption" color={theme.danger}>{cancelErr}</AppText> : null}

      {reqsQuery.isLoading ? (
        <ProfileSkeleton />
      ) : reqsQuery.isError ? (
        <ErrorState message="Unable to load profile requests." onRetry={() => void reqsQuery.refetch()} />
      ) : (reqsQuery.data || []).length === 0 ? (
        <EmptyState title="No Change Requests" message="Submitted HR profile updates will appear here." />
      ) : (
        <View style={styles.stack}>
          {(reqsQuery.data || []).map((r, idx) => {
            const id = asStr(r.id, `cr-${idx}`);
            const status = asStr(r.status, 'PENDING').toUpperCase();
            const cat = normalizeChangeCategory(r.fieldCategory || r.category);
            const newVals = asStringRecord(r.newValues);
            const oldVals = asStringRecord(r.oldValues);
            const diffEntries = Object.entries(newVals);
            const canEdit = status === 'DRAFT' || status === 'CORRECTION_REQUESTED';
            const canCancel = status === 'DRAFT' || status === 'PENDING' || status === 'SUBMITTED' || status === 'CORRECTION_REQUESTED';
            return (
              <AppCard key={id} padding={14} style={styles.formCard}>
                <View style={styles.rowGap}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="bodySemiBold">{cat.replace('_', ' ').toUpperCase()}</AppText>
                    <AppText variant="caption" color={theme.textSecondary}>
                      {asStr(r.reason, formatShortDate(r.createdAt))}
                    </AppText>
                  </View>
                  <AppBadge label={status} tone={statusTone(status)} />
                </View>

                {diffEntries.length > 0 ? (
                  <View style={{ gap: 4 }}>
                    {diffEntries.slice(0, 5).map(([k, nextV]) => (
                      <AppText key={k} variant="caption" color={theme.textSecondary}>
                        {k}: {oldVals[k] ? `${oldVals[k]} -> ` : ''}{nextV}
                      </AppText>
                    ))}
                  </View>
                ) : null}

                {asStr(r.reviewComments) ? (
                  <AppText variant="caption" color={theme.warning}>
                    Reviewer note: {asStr(r.reviewComments)}
                  </AppText>
                ) : null}

                {(canEdit || canCancel) ? (
                  <View style={styles.rowGap}>
                    {canEdit ? (
                      <View style={{ flex: 1 }}>
                        <AppButton
                          label={status === 'CORRECTION_REQUESTED' ? 'Fix & Resubmit' : 'Edit Draft'}
                          variant="primary"
                          onPress={() =>
                            setEditingDraft({
                              id,
                              category: cat,
                              changes: newVals,
                              reason: asStr(r.reason),
                              proofMediaId: asStr(r.proofMediaId),
                            })
                          }
                        />
                      </View>
                    ) : null}
                    {canCancel ? (
                      <View style={{ flex: 1 }}>
                        <AppButton
                          label="Cancel"
                          variant="outline"
                          disabled={cancelMutation.isPending}
                          onPress={() => cancelMutation.mutate(id)}
                        />
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </AppCard>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  formCard: { gap: 12 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  trailingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
  },
  textArea: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minHeight: 82,
    textAlignVertical: 'top',
    fontSize: 16,
  },
  miniBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  chipRow: { gap: 8, paddingVertical: 2 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statGrid3: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, alignItems: 'center', gap: 3 },
});
