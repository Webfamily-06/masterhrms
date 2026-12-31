import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { FolderFileIcon } from '@/components/ui/file-type-icon';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { LiquidGlassBackdrop, type ListViewMode, ViewModeToggle } from '@/components/ui/liquid-glass';
import {
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  RollingNumber,
  SpringDraggableCard,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { ApprovalCardSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  type CreateMobileTicketPayload,
  hrmsApi,
  type MobileSupportTicket,
  type MobileTicketComment,
} from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius, type ThemePalette } from '@/theme/tokens';
import { normalizeHelpdeskStatus } from '@/utils/contract-helpers';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { canAccessSuperAppModule, hasAnyPermission, isWorkspaceAdmin } from '@/utils/permissions';
import { isHrUser } from '@/utils/roles';

type TicketStatusFilter = 'all' | 'open' | 'in_progress' | 'resolved';
type TicketStage = 'open' | 'in_progress' | 'resolved';
type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';

const STAGE_ORDER: readonly TicketStage[] = ['open', 'in_progress', 'resolved'];

// Hoisted Intl formatters (vercel-react-native-skills: js-hoist-intl)
const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  month: 'short',
  day: 'numeric',
});

const STATUS_FILTER_OPTIONS: readonly { key: TicketStatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'resolved', label: 'Resolved' },
];

const TICKET_CATEGORIES: readonly string[] = [
  'IT & Hardware',
  'Payroll & Salary',
  'Leave & Attendance',
  'HR Policies',
  'Workplace & Facilities',
];

const TICKET_PRIORITIES: readonly { key: TicketPriority; label: string; slaLabel: string }[] = [
  { key: 'low', label: 'Low', slaLabel: '48h' },
  { key: 'medium', label: 'Medium', slaLabel: '24h' },
  { key: 'high', label: 'High', slaLabel: '12h' },
  { key: 'urgent', label: 'Urgent', slaLabel: '4h' },
];

function normalizeTicketStatus(raw?: string): 'open' | 'in_progress' | 'resolved' | 'closed' {
  const value = (raw || 'open').trim().toLowerCase();
  if (value === 'in_progress' || value === 'in progress' || value === 'pending') {
    return 'in_progress';
  }
  if (value === 'resolved') return 'resolved';
  if (value === 'closed') return 'closed';
  return 'open';
}

function getStatusLabel(raw?: string): string {
  const status = normalizeTicketStatus(raw);
  switch (status) {
    case 'in_progress':
      return 'In Progress';
    case 'resolved':
      return 'Resolved';
    case 'closed':
      return 'Closed';
    case 'open':
    default:
      return 'Open';
  }
}

function getStatusTone(raw?: string): BadgeTone {
  const status = normalizeTicketStatus(raw);
  switch (status) {
    case 'in_progress':
      return 'info';
    case 'resolved':
    case 'closed':
      return 'success';
    case 'open':
    default:
      return 'warning';
  }
}

function getPriorityTone(raw?: string): BadgeTone {
  const value = (raw || 'medium').trim().toLowerCase();
  if (value === 'urgent') return 'danger';
  if (value === 'high') return 'brand';
  if (value === 'low') return 'neutral';
  return 'info';
}

function formatDateTime(raw?: string): string {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  return DATE_TIME_FORMATTER.format(dt);
}

function formatShortDate(raw?: string): string {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  return SHORT_DATE_FORMATTER.format(dt);
}

interface SlaInfo {
  label: string;
  breached: boolean;
  met: boolean;
}

function computeSlaInfo(ticket: MobileSupportTicket): SlaInfo {
  const status = normalizeTicketStatus(ticket.status);
  const slaHours = typeof ticket.slaHours === 'number' && ticket.slaHours > 0 ? ticket.slaHours : 24;

  if (status === 'resolved' || status === 'closed') {
    return { label: `SLA ${slaHours}h · Met`, breached: false, met: true };
  }

  if (!ticket.createdAt) {
    return { label: `SLA Target ${slaHours}h`, breached: false, met: false };
  }

  const createdMs = new Date(ticket.createdAt).getTime();
  if (Number.isNaN(createdMs)) {
    return { label: `SLA Target ${slaHours}h`, breached: false, met: false };
  }

  const deadlineMs = createdMs + slaHours * 3600 * 1000;
  const remainingHours = (deadlineMs - Date.now()) / (3600 * 1000);
  if (remainingHours <= 0) {
    const overdueHours = Math.max(1, Math.ceil(Math.abs(remainingHours)));
    return { label: `SLA Breached (${overdueHours}h)`, breached: true, met: false };
  }

  if (remainingHours < 1) {
    const mins = Math.max(1, Math.ceil(remainingHours * 60));
    return { label: `SLA ${mins}m left`, breached: false, met: false };
  }

  return {
    label: `SLA ${Math.ceil(remainingHours)}h / ${slaHours}h`,
    breached: false,
    met: false,
  };
}

function ticketKeyExtractor(item: MobileSupportTicket): string {
  return item.id;
}

function TicketItemSeparator() {
  return <View style={styles.listSeparator} />;
}

function createThemeStyles(theme: ThemePalette) {
  return StyleSheet.create({
    canvas: { backgroundColor: theme.bgCanvas },
    surface: { backgroundColor: theme.bgSurface, borderColor: theme.border },
    surfaceAlt: { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
    input: {
      backgroundColor: theme.bgCanvas,
      color: theme.textPrimary,
      borderColor: theme.border,
    },
    searchInput: { color: theme.textPrimary },
    brandChip: { backgroundColor: theme.brandPrimary, borderColor: theme.brandPrimary },
    inactiveChip: { backgroundColor: theme.bgSurface, borderColor: theme.border },
    divider: { backgroundColor: theme.borderSubtle },
    errorBanner: { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger },
    modalHeader: { borderBottomColor: theme.border },
    replyBar: { backgroundColor: theme.bgSurface, borderTopColor: theme.border },
    staffBubble: { backgroundColor: theme.bgInfoSoft, borderColor: theme.border },
    userBubble: { backgroundColor: theme.bgSurface, borderColor: theme.border },
    slaOkPill: { backgroundColor: theme.bgSuccessSoft },
    slaNormalPill: { backgroundColor: theme.bgSurfaceAlt },
    slaBreachPill: { backgroundColor: theme.bgDangerSoft },
    kpiWarning: { backgroundColor: theme.bgWarningSoft },
    kpiInfo: { backgroundColor: theme.bgInfoSoft },
    kpiDanger: { backgroundColor: theme.bgDangerSoft },
    kpiSuccess: { backgroundColor: theme.bgSuccessSoft },
  });
}

type ThemeStyles = ReturnType<typeof createThemeStyles>;

interface TicketRowProps {
  ticket: MobileSupportTicket;
  index: number;
  theme: ThemePalette;
  themeStyles: ThemeStyles;
  canSwipeStatus: boolean;
  onSelect: (ticket: MobileSupportTicket) => void;
  onMoveStage: (ticket: MobileSupportTicket, direction: 1 | -1) => void;
}

const TicketRow = memo(function TicketRow({
  ticket,
  index,
  theme,
  themeStyles,
  canSwipeStatus,
  onSelect,
  onMoveStage,
}: TicketRowProps) {
  const sla = computeSlaInfo(ticket);
  const code = ticket.ticketCode || `TICK-${ticket.id.slice(0, 6).toUpperCase()}`;
  const replyCount = Array.isArray(ticket.comments) ? ticket.comments.length : 0;
  const createdLabel = formatShortDate(ticket.createdAt);
  const normalizedStage = normalizeTicketStatus(ticket.status);
  const canAdvance = canSwipeStatus && normalizedStage !== 'resolved' && normalizedStage !== 'closed';
  const canRewind = canSwipeStatus && normalizedStage !== 'open';

  const handlePress = useCallback(() => {
    onSelect(ticket);
  }, [onSelect, ticket]);

  const handleSwipeRight = useCallback(() => {
    onMoveStage(ticket, 1);
  }, [onMoveStage, ticket]);

  const handleSwipeLeft = useCallback(() => {
    onMoveStage(ticket, -1);
  }, [onMoveStage, ticket]);

  return (
    <StaggerReveal index={Math.min(index, 7)} layout>
      <SpringDraggableCard
        onSwipeRight={canAdvance ? handleSwipeRight : undefined}
        onSwipeLeft={canRewind ? handleSwipeLeft : undefined}
      >
        <Pressable
          testID={`ticket-row-${ticket.id}`}
          accessibilityRole="button"
          accessibilityLabel={`Open ticket ${code}: ${ticket.subject}`}
          onPress={handlePress}
        >
          <AppCard padding={14} style={styles.ticketCard}>
            <View style={styles.rowBetween}>
              <View style={styles.codeBadgeGroup}>
                <AppText variant="micro" color={theme.textMuted} tabular>
                  {code}
                </AppText>
                <AppBadge
                  label={(ticket.priority || 'medium').toUpperCase()}
                  tone={getPriorityTone(ticket.priority)}
                />
              </View>
              <AppBadge label={getStatusLabel(ticket.status)} tone={getStatusTone(ticket.status)} />
            </View>

            <AppText variant="cardTitle" numberOfLines={2}>
              {ticket.subject}
            </AppText>

            {ticket.description ? (
              <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
                {ticket.description}
              </AppText>
            ) : null}

            <View style={styles.metaRow}>
              <View style={styles.metaInline}>
                <FolderFileIcon size={14} />
                <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                  {ticket.category || 'General Support'}
                </AppText>
              </View>
              {ticket.assignedAgent ? (
                <View style={styles.metaInline}>
                  <AppSymbol name="person.check" size={13} color={theme.textMuted} weight="medium" />
                  <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                    {ticket.assignedAgent}
                  </AppText>
                </View>
              ) : null}
            </View>

            <View style={[styles.cardDivider, themeStyles.divider]} />

            <View style={styles.rowBetween}>
              <View
                style={[
                  styles.slaPill,
                  sla.breached
                    ? themeStyles.slaBreachPill
                    : sla.met
                      ? themeStyles.slaOkPill
                      : themeStyles.slaNormalPill,
                ]}
              >
                {sla.breached ? (
                  <AppSymbol name="exclamationmark.triangle" size={12} color={theme.danger} weight="medium" />
                ) : (
                  <AppSymbol name="clock" size={12} color={sla.met ? theme.success : theme.textSecondary} weight="medium" />
                )}
                <AppText
                  variant="micro"
                  color={
                    sla.breached
                      ? theme.danger
                      : sla.met
                        ? theme.success
                        : theme.textSecondary
                  }
                >
                  {sla.label}
                </AppText>
              </View>

              <View style={styles.footerRight}>
                {canSwipeStatus ? (
                  <AppText variant="micro" color={theme.textMuted}>
                    {canAdvance ? 'Swipe →' : '← Reopen'}
                  </AppText>
                ) : null}
                <View style={styles.metaInline}>
                  <AppSymbol name="bubble.and.bubble" size={13} color={theme.textMuted} weight="medium" />
                  <AppText variant="micro" color={theme.textSecondary} tabular>
                    {replyCount}
                  </AppText>
                </View>
                {createdLabel ? (
                  <AppText variant="micro" color={theme.textMuted}>
                    {createdLabel}
                  </AppText>
                ) : null}
              </View>
            </View>
          </AppCard>
        </Pressable>
      </SpringDraggableCard>
    </StaggerReveal>
  );
});

export default function SupportTicketsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const mobileBootstrap = useAppStore((s) => s.mobileBootstrap);
  const moduleAllowed = canAccessSuperAppModule(user, 'tickets', mobileBootstrap);
  const canManageTicketStatus = useMemo(
    () =>
      isWorkspaceAdmin(user) ||
      isHrUser(user) ||
      hasAnyPermission(user, [
        'support.tickets.manage',
        'support.tickets.approve',
        'hrm.helpdesk.manage',
        'helpdesk.manage',
      ]),
    [user]
  );
  const themeStyles = useMemo(() => createThemeStyles(theme), [theme]);

  const [statusFilter, setStatusFilter] = useState<TicketStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ListViewMode>('list');
  const [stageOverrides, setStageOverrides] = useState<Record<string, TicketStage>>({});
  const [stageBanner, setStageBanner] = useState<{
    ticketId: string;
    prevStage: TicketStage;
    nextStage: TicketStage;
    code: string;
  } | null>(null);

  // Create Ticket modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<string>(TICKET_CATEGORIES[0]);
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [description, setDescription] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Ticket Detail & Reply modal state
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedSnapshot, setSelectedSnapshot] = useState<MobileSupportTicket | null>(null);
  const [optimisticComments, setOptimisticComments] = useState<MobileTicketComment[]>([]);
  const [replyText, setReplyText] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);

  const {
    data: tickets = [],
    isLoading,
    isError,
    error,
    isRefetching,
    refetch,
  } = useQuery<MobileSupportTicket[]>({
    queryKey: ['mobile-tickets'],
    queryFn: () => hrmsApi.getMobileTickets(),
    enabled: moduleAllowed,
  });

  const effectiveTickets = useMemo(() => {
    return tickets.map((t) =>
      stageOverrides[t.id] ? { ...t, status: stageOverrides[t.id] } : t
    );
  }, [stageOverrides, tickets]);

  const stats = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let highPriority = 0;
    let resolved = 0;

    for (const ticket of effectiveTickets) {
      const status = normalizeTicketStatus(ticket.status);
      if (status === 'open') open += 1;
      else if (status === 'in_progress') inProgress += 1;
      else resolved += 1;

      const pri = (ticket.priority || '').toLowerCase();
      if (pri === 'high' || pri === 'urgent') {
        highPriority += 1;
      }
    }

    return {
      all: effectiveTickets.length,
      open,
      in_progress: inProgress,
      highPriority,
      resolved,
    };
  }, [effectiveTickets]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return effectiveTickets.filter((ticket) => {
      const status = normalizeTicketStatus(ticket.status);
      if (statusFilter === 'open' && status !== 'open') return false;
      if (statusFilter === 'in_progress' && status !== 'in_progress') return false;
      if (statusFilter === 'resolved' && status !== 'resolved' && status !== 'closed') {
        return false;
      }

      if (!q) return true;
      const haystack = [
        ticket.ticketCode,
        ticket.subject,
        ticket.category,
        ticket.description,
        ticket.assignedAgent,
        ticket.priority,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [effectiveTickets, searchQuery, statusFilter]);

  const activeTicket = useMemo(() => {
    if (!selectedTicketId) return null;
    return tickets.find((t) => t.id === selectedTicketId) ?? selectedSnapshot;
  }, [selectedSnapshot, selectedTicketId, tickets]);

  const activeComments = useMemo(() => {
    const serverComments = Array.isArray(activeTicket?.comments) ? activeTicket.comments : [];
    if (optimisticComments.length === 0) return serverComments;
    const seen = new Set(serverComments.map((c) => `${c.id}:${c.message}`));
    const extras = optimisticComments.filter((c) => !seen.has(`${c.id}:${c.message}`));
    return [...serverComments, ...extras];
  }, [activeTicket, optimisticComments]);

  const createTicketMutation = useMutation({
    mutationFn: (payload: CreateMobileTicketPayload) => hrmsApi.createMobileTicket(payload),
    onSuccess: async () => {
      setCreateOpen(false);
      setSubject('');
      setCategory(TICKET_CATEGORIES[0]);
      setPriority('medium');
      setDescription('');
      setCreateError(null);
      await queryClient.invalidateQueries({ queryKey: ['mobile-tickets'] });
    },
    onError: (err: unknown) => {
      setCreateError(err instanceof Error ? err.message : 'Unable to create support ticket.');
    },
  });

  const replyMutation = useMutation({
    mutationFn: ({ ticketId, message }: { ticketId: string; message: string }) =>
      hrmsApi.replyMobileTicket(ticketId, message),
    onSuccess: async (comment, variables) => {
      setReplyText('');
      setReplyError(null);
      const fallbackComment: MobileTicketComment = {
        id: comment.id || `local-${Date.now()}`,
        ticketId: variables.ticketId,
        authorName: comment.authorName || 'You',
        message: comment.message || variables.message,
        isStaff: Boolean(comment.isStaff),
        createdAt: comment.createdAt || new Date().toISOString(),
      };
      setOptimisticComments((prev) => [...prev, fallbackComment]);
      await queryClient.invalidateQueries({ queryKey: ['mobile-tickets'] });
    },
    onError: (err: unknown) => {
      setReplyError(err instanceof Error ? err.message : 'Unable to send reply.');
    },
  });

  const handleSelectTicket = useCallback((ticket: MobileSupportTicket) => {
    router.push({ pathname: '/apps/ticket-detail', params: { id: ticket.id, code: ticket.ticketCode || '' } });
  }, [router]);

  const handleCloseDetail = useCallback(() => {
    if (replyMutation.isPending) return;
    setSelectedTicketId(null);
    setSelectedSnapshot(null);
    setOptimisticComments([]);
    setReplyText('');
    setReplyError(null);
  }, [replyMutation.isPending]);

  const handleOpenCreate = useCallback(() => {
    router.push('/sheets/create-ticket');
  }, [router]);

  const handleCloseCreate = useCallback(() => {
    if (createTicketMutation.isPending) return;
    setCreateOpen(false);
  }, [createTicketMutation.isPending]);

  const handleSubmitTicket = useCallback(() => {
    const cleanSubject = subject.trim();
    const cleanDescription = description.trim();
    if (!cleanSubject) {
      setCreateError('Please enter a ticket subject.');
      return;
    }
    if (!cleanDescription) {
      setCreateError('Please describe the issue or request.');
      return;
    }

    setCreateError(null);
    createTicketMutation.mutate({
      subject: cleanSubject,
      category,
      priority,
      description: cleanDescription,
    });
  }, [category, createTicketMutation, description, priority, subject]);

  const handleSendReply = useCallback(() => {
    const cleanReply = replyText.trim();
    if (!activeTicket || !cleanReply || replyMutation.isPending) return;
    setReplyError(null);
    replyMutation.mutate({ ticketId: activeTicket.id, message: cleanReply });
  }, [activeTicket, replyMutation, replyText]);

  const handleRefresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  const handleMoveStage = useCallback(
    (ticket: MobileSupportTicket, direction: 1 | -1) => {
      const rawStage = normalizeTicketStatus(ticket.status);
      const currentStage: TicketStage = rawStage === 'closed' ? 'resolved' : rawStage;
      const idx = STAGE_ORDER.indexOf(currentStage);
      const nextIdx = Math.max(0, Math.min(STAGE_ORDER.length - 1, idx + direction));
      const nextStage = STAGE_ORDER[nextIdx];
      if (nextStage === currentStage) return;

      setStageOverrides((prev) => ({ ...prev, [ticket.id]: nextStage }));
      setStageBanner({
        ticketId: ticket.id,
        prevStage: currentStage,
        nextStage,
        code: ticket.ticketCode || `TICK-${ticket.id.slice(0, 6).toUpperCase()}`,
      });

      void hrmsApi
        .updateMobileTicketStatus(ticket.id, normalizeHelpdeskStatus(nextStage))
        .then(() => {
          void notifySuccess();
          return queryClient.invalidateQueries({ queryKey: ['mobile-tickets'] });
        })
        .catch((err: unknown) => {
          void notifyError();
          setStageOverrides((prev) => {
            const copy = { ...prev };
            delete copy[ticket.id];
            return copy;
          });
          setStageBanner((cur) => (cur?.ticketId === ticket.id ? null : cur));
          showFloatingNotice({
            title: 'Unable to Update Ticket Status',
            message: err instanceof Error ? err.message : 'Ticket status update failed.',
            tone: 'danger',
          });
        });
    },
    [queryClient]
  );

  const handleUndoStage = useCallback(() => {
    if (!stageBanner) return;
    const { ticketId, prevStage, nextStage } = stageBanner;
    void impactLight();
    setStageOverrides((prev) => ({ ...prev, [ticketId]: prevStage }));
    setStageBanner(null);

    void hrmsApi
      .updateMobileTicketStatus(ticketId, normalizeHelpdeskStatus(prevStage))
      .then(() => queryClient.invalidateQueries({ queryKey: ['mobile-tickets'] }))
      .catch((err: unknown) => {
        void notifyError();
        setStageOverrides((prev) => ({ ...prev, [ticketId]: nextStage }));
        showFloatingNotice({
          title: 'Unable to Undo Stage Change',
          message: err instanceof Error ? err.message : 'Could not restore previous ticket status.',
          tone: 'danger',
        });
      });
  }, [queryClient, stageBanner]);

  const renderTicketItem = useCallback(
    ({ item, index }: ListRenderItemInfo<MobileSupportTicket>) => (
      <TicketRow
        ticket={item}
        index={index}
        theme={theme}
        themeStyles={themeStyles}
        canSwipeStatus={canManageTicketStatus}
        onSelect={handleSelectTicket}
        onMoveStage={handleMoveStage}
      />
    ),
    [canManageTicketStatus, handleMoveStage, handleSelectTicket, theme, themeStyles]
  );

  const listExtraData = useMemo(
    () => `${theme.mode}-${Object.keys(stageOverrides).length}`,
    [stageOverrides, theme.mode]
  );
  const activeSla = activeTicket ? computeSlaInfo(activeTicket) : null;

  if (!moduleAllowed) {
    return (
      <View style={[styles.safe, themeStyles.canvas]}>
        <Stack.Screen options={{ title: 'Support Tickets' }} />
        <View style={styles.controlsContainer}>
          <EmptyState
            illustration="permissions"
            title="Module Not Enabled"
            message="Support Tickets is not enabled for your workspace or account role."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, themeStyles.canvas]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Support Tickets' }} />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'add-ticket',
            icon: 'plus',
            accessibilityLabel: 'Create support ticket',
            onPress: handleOpenCreate,
          },
        ]}
      />
      <OfflineBanner />

      <MotionLayoutView style={styles.controlsContainer}>
        {/* 2x2 Rolling KPI Strip */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpiRow}>
            <StaggerReveal index={0} style={styles.flex}>
              <AppCard padding={10} style={styles.kpiCard}>
                <View style={[styles.kpiIconWrap, themeStyles.kpiWarning]}>
                  <AppSymbol name="lifepreserver" size={16} color={theme.warning} weight="medium" />
                </View>
                <View style={styles.flex}>
                  <RollingNumber value={stats.open} variant="h3" />
                  <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                    Open
                  </AppText>
                </View>
              </AppCard>
            </StaggerReveal>

            <StaggerReveal index={1} style={styles.flex}>
              <AppCard padding={10} style={styles.kpiCard}>
                <View style={[styles.kpiIconWrap, themeStyles.kpiInfo]}>
                  <AppSymbol name="clock" size={16} color={theme.accentInfo} weight="medium" />
                </View>
                <View style={styles.flex}>
                  <RollingNumber value={stats.in_progress} variant="h3" color={theme.accentInfo} />
                  <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                    In Progress
                  </AppText>
                </View>
              </AppCard>
            </StaggerReveal>
          </View>

          <View style={styles.kpiRow}>
            <StaggerReveal index={2} style={styles.flex}>
              <AppCard padding={10} style={styles.kpiCard}>
                <View style={[styles.kpiIconWrap, themeStyles.kpiDanger]}>
                  <AppSymbol name="shield.alert" size={16} color={theme.danger} weight="medium" />
                </View>
                <View style={styles.flex}>
                  <RollingNumber value={stats.highPriority} variant="h3" color={theme.danger} />
                  <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                    High Priority
                  </AppText>
                </View>
              </AppCard>
            </StaggerReveal>

            <StaggerReveal index={3} style={styles.flex}>
              <AppCard padding={10} style={styles.kpiCard}>
                <View style={[styles.kpiIconWrap, themeStyles.kpiSuccess]}>
                  <AppSymbol name="checkmark.circle" size={16} color={theme.success} weight="medium" filled />
                </View>
                <View style={styles.flex}>
                  <RollingNumber value={stats.resolved} variant="h3" color={theme.success} />
                  <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                    Resolved
                  </AppText>
                </View>
              </AppCard>
            </StaggerReveal>
          </View>
        </View>

        {/* Search Input + List/Grid Toggle */}
        <View style={styles.searchToolbar}>
          <View style={[styles.searchBar, styles.flex, themeStyles.surface]}>
            <AppSymbol name="magnifyingglass" size={17} color={theme.textMuted} weight="medium" />
            <TextInput
              testID="tickets-search-input"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search ticket ID, subject, category..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="none"
              returnKeyType="search"
              style={[styles.searchInput, themeStyles.searchInput]}
            />
            <MotionPresence visible={searchQuery.length > 0}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear ticket search"
                hitSlop={8}
                onPress={handleClearSearch}
              >
                <AppSymbol name="xmark" size={16} color={theme.textMuted} weight="medium" />
              </Pressable>
            </MotionPresence>
          </View>
          <ViewModeToggle value={viewMode} onChange={setViewMode} testIDPrefix="tickets-view" />
        </View>

        {/* Morphing Stage Board Segmented Control */}
        <MorphSegmentedControl<TicketStatusFilter>
          testID="tickets-stage-segmented"
          value={statusFilter}
          onChange={setStatusFilter}
          options={STATUS_FILTER_OPTIONS.map((opt) => ({
            value: opt.key,
            label: `${opt.label} (${stats[opt.key]})`,
          }))}
        />

        {/* Swipe Stage Move Confirmation & Undo Banner */}
        <MotionPresence visible={Boolean(stageBanner)}>
          {stageBanner ? (
            <View
              style={[
                styles.stageBanner,
                { backgroundColor: theme.bgSuccessSoft, borderColor: theme.border },
              ]}
            >
              <AppSymbol name="checkmark.circle" filled size={15} color={theme.success} />
              <AppText variant="captionSemiBold" color={theme.success} numberOfLines={1} style={styles.flex}>
                {`${stageBanner.code} moved to ${getStatusLabel(stageBanner.nextStage)}`}
              </AppText>
              <SpringPressable
                accessibilityRole="button"
                accessibilityLabel="Undo ticket stage move"
                onPress={handleUndoStage}
                pressScale={0.94}
                style={[styles.undoStageBtn, { backgroundColor: theme.bgSurface }]}
              >
                <AppSymbol name="arrow.uturn.backward" size={12} color={theme.textPrimary} weight="semibold" />
                <AppText variant="micro" color={theme.textPrimary}>
                  Undo
                </AppText>
              </SpringPressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss stage notice"
                hitSlop={8}
                onPress={() => setStageBanner(null)}
              >
                <AppSymbol name="xmark" size={13} color={theme.success} weight="semibold" />
              </Pressable>
            </View>
          ) : null}
        </MotionPresence>
      </MotionLayoutView>

      {/* Tickets Interactive Board List with SkeletonCrossfade */}
      <MotionLayoutView style={styles.listContainer}>
        <SkeletonCrossfade
          isLoading={isLoading}
          skeleton={
            <View style={styles.stateWrap}>
              <ApprovalCardSkeleton count={3} />
            </View>
          }
          style={styles.flex}
        >
          {isError ? (
            <View style={styles.stateWrap}>
              <ErrorState
                message={error instanceof Error ? error.message : 'Unable to fetch support tickets.'}
                onRetry={handleRefresh}
              />
            </View>
          ) : (
            <FlashList
              key={viewMode}
              numColumns={viewMode === 'grid' ? 2 : 1}
              data={filteredTickets}
              renderItem={(info) => (
                <View style={viewMode === 'grid' ? styles.gridItemCell : undefined}>
                  {renderTicketItem(info)}
                </View>
              )}
              keyExtractor={ticketKeyExtractor}
              extraData={`${listExtraData}-${viewMode}`}
              ItemSeparatorComponent={TicketItemSeparator}
              contentContainerStyle={styles.listContent}
              refreshing={isRefetching}
              onRefresh={handleRefresh}
              keyboardDismissMode="on-drag"
              ListEmptyComponent={
                <EmptyState
                  illustration="cases"
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  title="No Support Tickets"
                  message={
                    searchQuery.trim() || statusFilter !== 'all'
                      ? 'Try adjusting your search or switching ticket status tabs.'
                      : 'Create a helpdesk ticket for IT, HR, payroll, or facilities support.'
                  }
                  actionLabel="Create Ticket"
                  onAction={handleOpenCreate}
                />
              }
            />
          )}
        </SkeletonCrossfade>
      </MotionLayoutView>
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
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  controlsContainer: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
    gap: 10,
  },
  kpiGrid: {
    gap: 8,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  kpiIconWrap: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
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
  listContainer: {
    flex: 1,
  },
  stageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  undoStageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.full,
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
  ticketCard: {
    gap: 9,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  codeBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  metaInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  cardDivider: {
    height: 1,
  },
  slaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
    paddingBottom: 28,
  },
  fieldGroup: {
    gap: 6,
  },
  modalInput: {
    height: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  modalTextarea: {
    minHeight: 112,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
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
  detailCard: {
    gap: 10,
  },
  badgeWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  threadSection: {
    gap: 10,
  },
  emptyThreadCard: {
    alignItems: 'center',
  },
  commentBubble: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 6,
  },
  replyComposerBar: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 6,
  },
  replyRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  replyInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 100,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
