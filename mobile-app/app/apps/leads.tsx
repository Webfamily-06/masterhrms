import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSheetStore } from '@/store/sheet-store';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { ModuleEmailModal } from '@/components/email/ModuleEmailModal';
import { LiquidGlassBackdrop, type ListViewMode, ViewModeToggle } from '@/components/ui/liquid-glass';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { NativeSalesCrmMasterHrmsDeck } from '@/components/masterhrms-widgets/sales-crm-deck';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  type CreateMobileLeadPayload,
  hrmsApi,
  type MobileCrmLead,
} from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius, type ThemePalette } from '@/theme/tokens';
import { isSafeHttpUrl, openMailComposer, openPhoneDialer } from '@/utils/external-links';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { canAccessSuperAppModule } from '@/utils/permissions';

type CanonicalLeadStage = 'new' | 'qualified' | 'proposal' | 'won' | 'lost';
type StageFilterKey = 'all' | CanonicalLeadStage;
type LeadPriority = 'low' | 'medium' | 'high';

// Hoisted Intl formatters (vercel-react-native-skills: js-hoist-intl)
const CURRENCY_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const COMPACT_CURRENCY_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  month: 'short',
  day: 'numeric',
});

const STAGE_FILTER_OPTIONS: readonly { key: StageFilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'new', label: 'New' },
  { key: 'qualified', label: 'Qualified' },
  { key: 'proposal', label: 'Proposal' },
  { key: 'won', label: 'Won' },
  { key: 'lost', label: 'Lost' },
];

const LEAD_SOURCE_OPTIONS: readonly string[] = [
  'Inbound',
  'Referral',
  'Outbound',
  'Website',
  'Partner',
];

const LEAD_PRIORITY_OPTIONS: readonly { key: LeadPriority; label: string }[] = [
  { key: 'low', label: 'Low' },
  { key: 'medium', label: 'Medium' },
  { key: 'high', label: 'High' },
];

function normalizeLeadStage(raw?: string): CanonicalLeadStage {
  const value = (raw || '').trim().toLowerCase();
  if (value === 'qualified' || value === 'contacted' || value === 'discovery') {
    return 'qualified';
  }
  if (value === 'proposal' || value === 'negotiation' || value === 'quote') {
    return 'proposal';
  }
  if (value === 'won' || value === 'closed_won' || value === 'converted') {
    return 'won';
  }
  if (value === 'lost' || value === 'closed_lost' || value === 'disqualified') {
    return 'lost';
  }
  return 'new';
}

function getNextLeadStage(stage: CanonicalLeadStage): CanonicalLeadStage | null {
  switch (stage) {
    case 'new':
      return 'qualified';
    case 'qualified':
      return 'proposal';
    case 'proposal':
      return 'won';
    case 'won':
    case 'lost':
    default:
      return null;
  }
}

function getStageLabel(stage: CanonicalLeadStage): string {
  switch (stage) {
    case 'new':
      return 'New';
    case 'qualified':
      return 'Qualified';
    case 'proposal':
      return 'Proposal';
    case 'won':
      return 'Won';
    case 'lost':
      return 'Lost';
  }
}

function getStageTone(stage: CanonicalLeadStage): BadgeTone {
  switch (stage) {
    case 'new':
      return 'info';
    case 'qualified':
      return 'violet';
    case 'proposal':
      return 'warning';
    case 'won':
      return 'success';
    case 'lost':
      return 'danger';
  }
}

function getPriorityTone(priority?: string): BadgeTone {
  const normalized = (priority || 'medium').toLowerCase();
  if (normalized === 'high' || normalized === 'urgent') return 'danger';
  if (normalized === 'low') return 'neutral';
  return 'warning';
}

function formatCurrency(value: number): string {
  return CURRENCY_FORMATTER.format(Number.isFinite(value) ? value : 0);
}

function formatCompactCurrency(value: number): string {
  return COMPACT_CURRENCY_FORMATTER.format(Number.isFinite(value) ? value : 0);
}

function formatShortDate(raw?: string): string {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  return DATE_FORMATTER.format(dt);
}

function sanitizeTelNumber(phone: string): string {
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

function sanitizeWhatsappDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

function sanitizeEmail(email: string): string {
  const trimmed = email.trim();
  if (!trimmed || /\s/.test(trimmed) || !trimmed.includes('@')) return '';
  return trimmed;
}

function leadKeyExtractor(item: MobileCrmLead): string {
  return item.id;
}

function LeadItemSeparator() {
  return <View style={styles.listSeparator} />;
}

function createThemeStyles(theme: ThemePalette) {
  return StyleSheet.create({
    canvas: { backgroundColor: theme.bgCanvas },
    surface: { backgroundColor: theme.bgSurface, borderColor: theme.border },
    surfaceAlt: { backgroundColor: theme.bgSurfaceAlt },
    input: {
      backgroundColor: theme.bgCanvas,
      color: theme.textPrimary,
      borderColor: theme.border,
    },
    searchInput: { color: theme.textPrimary },
    brandChip: { backgroundColor: theme.brandPrimary, borderColor: theme.brandPrimary },
    inactiveChip: { backgroundColor: theme.bgSurface, borderColor: theme.border },
    actionSoftInfo: { backgroundColor: theme.bgInfoSoft },
    actionSoftBrand: { backgroundColor: theme.bgBrandSoft },
    actionSoftSuccess: { backgroundColor: theme.bgSuccessSoft },
    actionDisabled: { backgroundColor: theme.bgSurfaceAlt, opacity: 0.5 },
    advanceBtn: { backgroundColor: theme.brandPrimary },
    advanceBtnBusy: { backgroundColor: theme.brandPressed, opacity: 0.7 },
    divider: { backgroundColor: theme.borderSubtle },
    errorBanner: { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger },
    modalHeader: { borderBottomColor: theme.border },
    kpiIconBrand: { backgroundColor: theme.bgBrandSoft },
    kpiIconInfo: { backgroundColor: theme.bgInfoSoft },
    kpiIconSuccess: { backgroundColor: theme.bgSuccessSoft },
  });
}

type ThemeStyles = ReturnType<typeof createThemeStyles>;

interface LeadRowProps {
  lead: MobileCrmLead;
  theme: ThemePalette;
  themeStyles: ThemeStyles;
  isAdvancing: boolean;
  onCall: (lead: MobileCrmLead) => void;
  onEmail: (lead: MobileCrmLead) => void;
  onWhatsApp: (lead: MobileCrmLead) => void;
  onAdvanceStage: (lead: MobileCrmLead, nextStage: CanonicalLeadStage) => void;
  onEditLead: (lead: MobileCrmLead) => void;
  onDeleteLead: (lead: MobileCrmLead) => void;
}

const LeadRow = memo(function LeadRow({
  lead,
  theme,
  themeStyles,
  isAdvancing,
  onCall,
  onEmail,
  onWhatsApp,
  onAdvanceStage,
  onEditLead,
  onDeleteLead,
}: LeadRowProps) {
  const stage = normalizeLeadStage(lead.stage);
  const nextStage = getNextLeadStage(stage);
  const hasPhone = sanitizeTelNumber(lead.phone || '').length > 0;
  const hasEmail = sanitizeEmail(lead.email || '').length > 0;
  const contactDisplay = (lead.contactName || lead.name || '').trim();
  const companyDisplay = (lead.company || '').trim();
  const sourceDisplay = (lead.source || '').trim();
  const createdLabel = formatShortDate(lead.createdAt);

  const handleCallPress = useCallback(() => {
    onCall(lead);
  }, [lead, onCall]);

  const handleEmailPress = useCallback(() => {
    onEmail(lead);
  }, [lead, onEmail]);

  const handleWhatsAppPress = useCallback(() => {
    onWhatsApp(lead);
  }, [lead, onWhatsApp]);

  const handleAdvancePress = useCallback(() => {
    const targetStage = getNextLeadStage(normalizeLeadStage(lead.stage));
    if (!targetStage || isAdvancing) return;
    onAdvanceStage(lead, targetStage);
  }, [isAdvancing, lead, onAdvanceStage]);

  return (
    <AppCard padding={14} style={styles.leadCard}>
      <View style={styles.rowBetween}>
        <View style={styles.leadTitleBlock}>
          <AppText variant="cardTitle" numberOfLines={1}>
            {lead.title || lead.name || 'Untitled Lead'}
          </AppText>
          {companyDisplay ? (
            <View style={styles.metaInline}>
              <AppSymbol name="building" size={13} color={theme.textMuted}  weight="medium" />
              <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                {companyDisplay}
              </AppText>
            </View>
          ) : null}
        </View>
        <AppBadge label={getStageLabel(stage)} tone={getStageTone(stage)} />
      </View>

      <View style={styles.leadMetaRow}>
        {contactDisplay ? (
          <View style={styles.metaInline}>
            <AppSymbol name="person" size={13} color={theme.textMuted}  weight="medium" />
            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
              {contactDisplay}
            </AppText>
          </View>
        ) : null}
        {sourceDisplay ? (
          <AppBadge label={sourceDisplay} tone="neutral" />
        ) : null}
        {lead.priority ? (
          <AppBadge
            label={lead.priority.toUpperCase()}
            tone={getPriorityTone(lead.priority)}
          />
        ) : null}
      </View>

      <View style={styles.valueRow}>
        <View style={styles.valueColumn}>
          <AppText variant="micro" color={theme.textMuted}>
            DEAL VALUE
          </AppText>
          <AppText variant="h3" color={theme.brandPrimary} tabular>
            {formatCurrency(Number(lead.value || 0))}
          </AppText>
        </View>
        {createdLabel ? (
          <AppText variant="caption" color={theme.textMuted}>
            {createdLabel}
          </AppText>
        ) : null}
      </View>

      <View style={[styles.cardDivider, themeStyles.divider]} />

      <View style={styles.actionsRow}>
        <View style={styles.quickContactGroup}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Call ${contactDisplay || lead.title}`}
            disabled={!hasPhone}
            onPress={handleCallPress}
            style={[
              styles.contactActionBtn,
              hasPhone ? themeStyles.actionSoftInfo : themeStyles.actionDisabled,
            ]}
          >
            <AppSymbol name="phone" size={15} color={hasPhone ? theme.accentInfo : theme.textMuted}  weight="medium" />
            <AppText
              variant="micro"
              color={hasPhone ? theme.accentInfo : theme.textMuted}
            >
              Call
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Email ${contactDisplay || lead.title}`}
            disabled={!hasEmail}
            onPress={handleEmailPress}
            style={[
              styles.contactActionBtn,
              hasEmail ? themeStyles.actionSoftBrand : themeStyles.actionDisabled,
            ]}
          >
            <AppSymbol name="envelope" size={15} color={hasEmail ? theme.brandPrimary : theme.textMuted}  weight="medium" />
            <AppText
              variant="micro"
              color={hasEmail ? theme.brandPrimary : theme.textMuted}
            >
              Email
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Edit ${lead.title || 'lead'}`}
            onPress={() => onEditLead(lead)}
            style={[styles.contactActionBtn, { backgroundColor: theme.bgSurfaceAlt }]}
          >
            <AppSymbol name="pencil" size={14} color={theme.textSecondary} weight="medium" />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete ${lead.title || 'lead'}`}
            onPress={() => onDeleteLead(lead)}
            style={[styles.contactActionBtn, { backgroundColor: theme.bgDangerSoft }]}
          >
            <AppSymbol name="trash" size={14} color={theme.danger} weight="medium" />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`WhatsApp ${contactDisplay || lead.title}`}
            disabled={!hasPhone}
            onPress={handleWhatsAppPress}
            style={[
              styles.contactActionBtn,
              hasPhone ? themeStyles.actionSoftSuccess : themeStyles.actionDisabled,
            ]}
          >
            <AppSymbol name="bubble"
              size={15}
              color={hasPhone ? theme.success : theme.textMuted}
             weight="medium" />
            <AppText
              variant="micro"
              color={hasPhone ? theme.success : theme.textMuted}
            >
              WA
            </AppText>
          </Pressable>
        </View>

        {nextStage ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Advance lead stage to ${getStageLabel(nextStage)}`}
            disabled={isAdvancing}
            onPress={handleAdvancePress}
            style={[
              styles.advanceBtn,
              isAdvancing ? themeStyles.advanceBtnBusy : themeStyles.advanceBtn,
            ]}
          >
            <AppText variant="micro" color={theme.textOnBrand}>
              {isAdvancing ? 'Saving...' : getStageLabel(nextStage)}
            </AppText>
            <AppSymbol name="arrow.right" size={14} color={theme.textOnBrand}  weight="medium" />
          </Pressable>
        ) : (
          <AppBadge
            label={stage === 'won' ? 'Closed Won' : 'Closed Lost'}
            tone={stage === 'won' ? 'success' : 'danger'}
          />
        )}
      </View>
    </AppCard>
  );
});

export default function CrmLeadsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const mobileBootstrap = useAppStore((s) => s.mobileBootstrap);
  const moduleAllowed = canAccessSuperAppModule(user, 'leads', mobileBootstrap);
  const themeStyles = useMemo(() => createThemeStyles(theme), [theme]);

  const [stageFilter, setStageFilter] = useState<StageFilterKey>('all');
  const [viewMode, setViewMode] = useState<ListViewMode>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [advancingLeadId, setAdvancingLeadId] = useState<string | null>(null);

  // Add Lead modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [contactName, setContactName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dealValue, setDealValue] = useState('');
  const [source, setSource] = useState('Inbound');
  const [priority, setPriority] = useState<LeadPriority>('medium');
  const [formError, setFormError] = useState<string | null>(null);
  const [emailLeadTarget, setEmailLeadTarget] = useState<MobileCrmLead | null>(null);

  const {
    data: leads = [],
    isLoading,
    isError,
    error,
    isRefetching,
    refetch,
  } = useQuery<MobileCrmLead[]>({
    queryKey: ['mobile-leads'],
    queryFn: () => hrmsApi.getMobileLeads(),
    enabled: moduleAllowed,
  });

  const stats = useMemo(() => {
    let totalPipeline = 0;
    let wonDeals = 0;
    const stageCounts: Record<StageFilterKey, number> = {
      all: leads.length,
      new: 0,
      qualified: 0,
      proposal: 0,
      won: 0,
      lost: 0,
    };

    for (const lead of leads) {
      const stage = normalizeLeadStage(lead.stage);
      stageCounts[stage] += 1;
      const numericValue = Number(lead.value || 0);
      if (stage !== 'lost' && Number.isFinite(numericValue)) {
        totalPipeline += numericValue;
      }
      if (stage === 'won') {
        wonDeals += 1;
      }
    }

    return {
      totalLeads: leads.length,
      totalPipeline,
      wonDeals,
      stageCounts,
    };
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      const stage = normalizeLeadStage(lead.stage);
      if (stageFilter !== 'all' && stage !== stageFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        lead.title,
        lead.name,
        lead.contactName,
        lead.company,
        lead.email,
        lead.phone,
        lead.source,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [leads, searchQuery, stageFilter]);

  const stageMutation = useMutation({
    mutationFn: ({ leadId, nextStage }: { leadId: string; nextStage: CanonicalLeadStage }) =>
      hrmsApi.updateMobileLeadStage(leadId, nextStage),
    onMutate: ({ leadId }) => {
      setActionError(null);
      setAdvancingLeadId(leadId);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['mobile-leads'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : 'Unable to advance lead stage.');
    },
    onSettled: () => {
      setAdvancingLeadId(null);
    },
  });

  const createLeadMutation = useMutation({
    mutationFn: (payload: CreateMobileLeadPayload) => hrmsApi.createMobileLead(payload),
    onSuccess: async () => {
      setModalOpen(false);
      setTitle('');
      setContactName('');
      setCompany('');
      setEmail('');
      setPhone('');
      setDealValue('');
      setSource('Inbound');
      setPriority('medium');
      setFormError(null);
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['mobile-leads'] });
    },
    onError: (err: unknown) => {
      setFormError(err instanceof Error ? err.message : 'Unable to create lead.');
    },
  });

  const openExternalUrl = useCallback(async (url: string, fallbackError: string) => {
    if (!isSafeHttpUrl(url)) {
      setActionError('Blocked unsafe or unsupported URL.');
      return;
    }
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        setActionError(fallbackError);
        return;
      }
      await Linking.openURL(url);
    } catch {
      setActionError(fallbackError);
    }
  }, []);

  const handleCallLead = useCallback(
    (lead: MobileCrmLead) => {
      const cleaned = sanitizeTelNumber(lead.phone || '');
      if (!cleaned) {
        setActionError('No valid phone number on this lead.');
        return;
      }
      setActionError(null);
      void openPhoneDialer(cleaned).then((res) => {
        if (!res.opened && res.fallbackMessage) {
          setActionError(res.fallbackMessage);
        }
      });
    },
    []
  );

  const handleEmailLead = useCallback((lead: MobileCrmLead) => {
    setActionError(null);
    setEmailLeadTarget(lead);
  }, []);

  const handleWhatsAppLead = useCallback(
    (lead: MobileCrmLead) => {
      const digits = sanitizeWhatsappDigits(lead.phone || '');
      if (!digits) {
        setActionError('No valid phone number for WhatsApp on this lead.');
        return;
      }
      setActionError(null);
      void openExternalUrl(
        `https://wa.me/${digits}`,
        'WhatsApp could not be opened on this device.'
      );
    },
    [openExternalUrl]
  );

  const handleAdvanceStage = useCallback(
    (lead: MobileCrmLead, nextStage: CanonicalLeadStage) => {
      if (stageMutation.isPending) return;
      stageMutation.mutate({ leadId: lead.id, nextStage });
    },
    [stageMutation]
  );

  const handleOpenCreateModal = useCallback(() => {
    router.push('/sheets/create-lead');
  }, [router]);

  const deleteLeadMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.deleteMobileLead(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['mobile-leads'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setActionError(err instanceof Error ? err.message : 'Unable to delete lead.');
    },
  });

  const handleEditLead = useCallback(
    (lead: MobileCrmLead) => {
      router.push(`/sheets/create-lead?leadId=${encodeURIComponent(lead.id)}`);
    },
    [router]
  );

  const handleDeleteLead = useCallback(
    (lead: MobileCrmLead) => {
      useSheetStore.getState().setConfirmAction({
        title: 'Delete Lead',
        message: `Remove "${lead.title || lead.name || 'this lead'}" from the CRM pipeline?`,
        confirmLabel: 'Delete Lead',
        cancelLabel: 'Cancel',
        tone: 'danger',
        icon: 'trash',
        onConfirm: async () => {
          await deleteLeadMutation.mutateAsync(lead.id);
          router.back();
        },
      });
      router.push('/sheets/confirm-action' as never);
    },
    [deleteLeadMutation, router]
  );

  const handleCloseCreateModal = useCallback(() => {
    if (createLeadMutation.isPending) return;
    setModalOpen(false);
  }, [createLeadMutation.isPending]);

  const handleSubmitLead = useCallback(() => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Lead title is required.');
      return;
    }
    const parsedValue = Number(dealValue.replace(/[^0-9.]/g, ''));
    const safeValue = Number.isFinite(parsedValue) && parsedValue >= 0 ? parsedValue : 0;

    setFormError(null);
    createLeadMutation.mutate({
      title: cleanTitle,
      contactName: contactName.trim() || undefined,
      name: contactName.trim() || cleanTitle,
      company: company.trim() || undefined,
      email: email.trim() || undefined,
      phone: phone.trim() || undefined,
      value: safeValue,
      stage: 'new',
      priority,
      source: source.trim() || 'Inbound',
    });
  }, [
    company,
    contactName,
    createLeadMutation,
    dealValue,
    email,
    phone,
    priority,
    source,
    title,
  ]);

  const handleRefresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  const handleDismissError = useCallback(() => {
    setActionError(null);
  }, []);

  const renderLeadItem = useCallback(
    ({ item }: ListRenderItemInfo<MobileCrmLead>) => (
      <LeadRow
        lead={item}
        theme={theme}
        themeStyles={themeStyles}
        isAdvancing={advancingLeadId === item.id}
        onCall={handleCallLead}
        onEmail={handleEmailLead}
        onWhatsApp={handleWhatsAppLead}
        onAdvanceStage={handleAdvanceStage}
        onEditLead={handleEditLead}
        onDeleteLead={handleDeleteLead}
      />
    ),
    [
      advancingLeadId,
      handleAdvanceStage,
      handleCallLead,
      handleDeleteLead,
      handleEditLead,
      handleEmailLead,
      handleWhatsAppLead,
      theme,
      themeStyles,
    ]
  );

  const listExtraData = useMemo(
    () => ({ advancingLeadId, mode: theme.mode }),
    [advancingLeadId, theme.mode]
  );

  if (!moduleAllowed) {
    return (
      <View style={[styles.safe, themeStyles.canvas]}>
        <Stack.Screen options={{ title: 'CRM Leads Pipeline' }} />
        <View style={styles.controlsContainer}>
          <EmptyState
            illustration="permissions"
            title="Module Not Enabled"
            message="CRM & Leads is not enabled for your workspace or account role."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, themeStyles.canvas]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'CRM Leads Pipeline' }} />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'add-lead',
            icon: 'plus',
            accessibilityLabel: 'Add new CRM lead',
            onPress: handleOpenCreateModal,
          },
        ]}
      />
      <OfflineBanner />

      <View style={styles.controlsContainer}>
        {/* KPI Strip */}
        <View style={styles.kpiRow}>
          <AppCard padding={12} style={styles.kpiCard}>
            <View style={[styles.kpiIconWrap, themeStyles.kpiIconInfo]}>
              <AppSymbol name="person.2" size={16} color={theme.accentInfo}  weight="medium" />
            </View>
            <AppText variant="h3" tabular>
              {stats.totalLeads}
            </AppText>
            <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
              Total Leads
            </AppText>
          </AppCard>

          <AppCard padding={12} style={styles.kpiCard}>
            <View style={[styles.kpiIconWrap, themeStyles.kpiIconBrand]}>
              <AppSymbol name="chart.line.uptrend" size={16} color={theme.brandPrimary}  weight="medium" />
            </View>
            <AppText variant="h3" color={theme.brandPrimary} tabular numberOfLines={1}>
              {formatCompactCurrency(stats.totalPipeline)}
            </AppText>
            <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
              Pipeline Value
            </AppText>
          </AppCard>

          <AppCard padding={12} style={styles.kpiCard}>
            <View style={[styles.kpiIconWrap, themeStyles.kpiIconSuccess]}>
              <AppSymbol name="trophy" size={16} color={theme.success}  weight="medium" />
            </View>
            <AppText variant="h3" color={theme.success} tabular>
              {stats.wonDeals}
            </AppText>
            <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
              Won Deals
            </AppText>
          </AppCard>
        </View>

        {/* Search Input + List/Grid Toggle */}
        <View style={styles.searchToolbar}>
          <View style={[styles.searchBar, styles.flex, themeStyles.surface]}>
            <AppSymbol name="magnifyingglass" size={17} color={theme.textMuted}  weight="medium" />
            <TextInput
              testID="leads-search-input"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search leads, companies, contacts..."
              placeholderTextColor={theme.textMuted}
              returnKeyType="search"
              style={[styles.searchInput, themeStyles.searchInput]}
            />
            {searchQuery.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={8}
                onPress={handleClearSearch}
              >
                <AppSymbol name="xmark" size={16} color={theme.textMuted}  weight="medium" />
              </Pressable>
            ) : null}
          </View>
          <ViewModeToggle value={viewMode} onChange={setViewMode} testIDPrefix="leads-view" />
        </View>

        {/* Horizontal Stage Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterPillsRow}
        >
          {STAGE_FILTER_OPTIONS.map((opt) => {
            const active = stageFilter === opt.key;
            const count = stats.stageCounts[opt.key];
            return (
              <Pressable
                key={opt.key}
                testID={`leads-filter-${opt.key}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setStageFilter(opt.key)}
                style={[
                  styles.filterPill,
                  active ? themeStyles.brandChip : themeStyles.inactiveChip,
                ]}
              >
                <AppText
                  variant="captionSemiBold"
                  color={active ? theme.textOnBrand : theme.textSecondary}
                >
                  {`${opt.label} (${count})`}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {actionError ? (
          <View style={[styles.errorBanner, themeStyles.errorBanner]}>
            <AppText variant="caption" color={theme.danger} style={styles.flex}>
              {actionError}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss error"
              hitSlop={8}
              onPress={handleDismissError}
            >
              <AppSymbol name="xmark" size={15} color={theme.danger}  weight="medium" />
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Leads Pipeline FlashList */}
      <View style={styles.listContainer}>
        {isLoading ? (
          <View style={styles.stateWrap}>
            <ApprovalCardSkeleton count={3} />
          </View>
        ) : isError ? (
          <View style={styles.stateWrap}>
            <ErrorState
              message={error instanceof Error ? error.message : 'Unable to load CRM leads.'}
              onRetry={handleRefresh}
            />
          </View>
        ) : (
          <FlashList
            key={viewMode}
            numColumns={viewMode === 'grid' ? 2 : 1}
            data={filteredLeads}
            renderItem={(info) => (
              <View style={viewMode === 'grid' ? styles.gridItemCell : undefined}>
                {renderLeadItem(info)}
              </View>
            )}
            keyExtractor={leadKeyExtractor}
            extraData={`${listExtraData}-${viewMode}`}
            ListHeaderComponent={<NativeSalesCrmMasterHrmsDeck title="Live CRM Pipeline Pulse" mode="crm" />}
            ItemSeparatorComponent={LeadItemSeparator}
            contentContainerStyle={styles.listContent}
            refreshing={isRefetching}
            onRefresh={handleRefresh}
            keyboardDismissMode="on-drag"
            ListEmptyComponent={
              <EmptyState
                title="No Leads in Pipeline"
                message={
                  searchQuery.trim() || stageFilter !== 'all'
                    ? 'Try clearing your search or selecting another pipeline stage.'
                    : 'Add your first CRM prospect to begin tracking deal conversions.'
                }
                actionLabel="Add New Lead"
                onAction={handleOpenCreateModal}
              />
            }
          />
        )}
      </View>

      <ModuleEmailModal
        visible={Boolean(emailLeadTarget)}
        onClose={() => setEmailLeadTarget(null)}
        module="crm"
        title={`Email ${emailLeadTarget?.contactName || emailLeadTarget?.name || emailLeadTarget?.title || 'Lead'}`}
        description="Dispatched through MasterHRMS Hybrid Mail using your CRM routing, preferred sender, or Default Mail."
        defaultTo={emailLeadTarget?.email || ''}
        defaultSubject={
          emailLeadTarget
            ? `Following up — ${emailLeadTarget.title || emailLeadTarget.company || emailLeadTarget.contactName || 'Opportunity'}`
            : ''
        }
        defaultBody={
          emailLeadTarget
            ? `Hello ${emailLeadTarget.contactName || emailLeadTarget.name || 'there'},\n\n`
            : ''
        }
        sourceResourceId={emailLeadTarget?.id}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  searchToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gridItemCell: {
    flex: 1,
    paddingHorizontal: 4,
  },
  headerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    minHeight: 44,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  controlsContainer: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
    gap: 10,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    gap: 4,
  },
  kpiIconWrap: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  searchBar: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    height: '100%',
  },
  filterPillsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  listContainer: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
  },
  listSeparator: {
    height: 12,
  },
  stateWrap: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  leadCard: {
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  leadTitleBlock: {
    flex: 1,
    gap: 3,
  },
  metaInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  leadMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  valueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  valueColumn: {
    gap: 2,
  },
  cardDivider: {
    height: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  quickContactGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contactActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  advanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  modalSafe: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  modalCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  fieldGroup: {
    gap: 6,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalInput: {
    height: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  selectorWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  selectorChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
});
