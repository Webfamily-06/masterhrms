import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Folder,
  LifeBuoy,
  MessageSquare,
  Plus,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  type CreateMobileTicketPayload,
  hrmsApi,
  type MobileSupportTicket,
  type MobileTicketComment,
} from '@/services/hrms-api';
import { Radius, type ThemePalette } from '@/theme/tokens';

type TicketStatusFilter = 'all' | 'open' | 'in_progress' | 'resolved';
type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';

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
  theme: ThemePalette;
  themeStyles: ThemeStyles;
  onSelect: (ticket: MobileSupportTicket) => void;
}

const TicketRow = memo(function TicketRow({
  ticket,
  theme,
  themeStyles,
  onSelect,
}: TicketRowProps) {
  const sla = computeSlaInfo(ticket);
  const code = ticket.ticketCode || `TICK-${ticket.id.slice(0, 6).toUpperCase()}`;
  const replyCount = Array.isArray(ticket.comments) ? ticket.comments.length : 0;
  const createdLabel = formatShortDate(ticket.createdAt);

  const handlePress = useCallback(() => {
    onSelect(ticket);
  }, [onSelect, ticket]);

  return (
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
            <Folder size={13} color={theme.textMuted} />
            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
              {ticket.category || 'General Support'}
            </AppText>
          </View>
          {ticket.assignedAgent ? (
            <View style={styles.metaInline}>
              <UserCheck size={13} color={theme.textMuted} />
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
              <AlertTriangle size={12} color={theme.danger} />
            ) : (
              <Clock size={12} color={sla.met ? theme.success : theme.textSecondary} />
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
            <View style={styles.metaInline}>
              <MessageSquare size={13} color={theme.textMuted} />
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
  );
});

export default function SupportTicketsScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const themeStyles = useMemo(() => createThemeStyles(theme), [theme]);

  const [statusFilter, setStatusFilter] = useState<TicketStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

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
  });

  const stats = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let highPriority = 0;
    let resolved = 0;

    for (const ticket of tickets) {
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
      all: tickets.length,
      open,
      in_progress: inProgress,
      highPriority,
      resolved,
    };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((ticket) => {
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
  }, [searchQuery, statusFilter, tickets]);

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
    setSelectedTicketId(ticket.id);
    setSelectedSnapshot(ticket);
    setOptimisticComments([]);
    setReplyText('');
    setReplyError(null);
  }, []);

  const handleCloseDetail = useCallback(() => {
    if (replyMutation.isPending) return;
    setSelectedTicketId(null);
    setSelectedSnapshot(null);
    setOptimisticComments([]);
    setReplyText('');
    setReplyError(null);
  }, [replyMutation.isPending]);

  const handleOpenCreate = useCallback(() => {
    setCreateError(null);
    setCreateOpen(true);
  }, []);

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

  const renderTicketItem = useCallback(
    ({ item }: ListRenderItemInfo<MobileSupportTicket>) => (
      <TicketRow
        ticket={item}
        theme={theme}
        themeStyles={themeStyles}
        onSelect={handleSelectTicket}
      />
    ),
    [handleSelectTicket, theme, themeStyles]
  );

  const listExtraData = useMemo(() => theme.mode, [theme.mode]);
  const activeSla = activeTicket ? computeSlaInfo(activeTicket) : null;

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, themeStyles.canvas]}>
      <OfflineBanner />
      <ScreenHeader
        title="Support Tickets"
        subtitle="Helpdesk queue, SLA status & instant replies"
        rightSlot={
          <Pressable
            testID="tickets-new-btn"
            accessibilityRole="button"
            accessibilityLabel="Create support ticket"
            onPress={handleOpenCreate}
            style={[styles.headerActionBtn, themeStyles.brandChip]}
          >
            <Plus size={16} color={theme.textOnBrand} />
            <AppText variant="captionSemiBold" color={theme.textOnBrand}>
              New Ticket
            </AppText>
          </Pressable>
        }
      />

      <View style={styles.controlsContainer}>
        {/* 2x2 KPI Strip */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpiRow}>
            <AppCard padding={10} style={styles.kpiCard}>
              <View style={[styles.kpiIconWrap, themeStyles.kpiWarning]}>
                <LifeBuoy size={16} color={theme.warning} />
              </View>
              <View style={styles.flex}>
                <AppText variant="h3" tabular>
                  {stats.open}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  Open
                </AppText>
              </View>
            </AppCard>

            <AppCard padding={10} style={styles.kpiCard}>
              <View style={[styles.kpiIconWrap, themeStyles.kpiInfo]}>
                <Clock size={16} color={theme.accentInfo} />
              </View>
              <View style={styles.flex}>
                <AppText variant="h3" color={theme.accentInfo} tabular>
                  {stats.in_progress}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  In Progress
                </AppText>
              </View>
            </AppCard>
          </View>

          <View style={styles.kpiRow}>
            <AppCard padding={10} style={styles.kpiCard}>
              <View style={[styles.kpiIconWrap, themeStyles.kpiDanger]}>
                <ShieldAlert size={16} color={theme.danger} />
              </View>
              <View style={styles.flex}>
                <AppText variant="h3" color={theme.danger} tabular>
                  {stats.highPriority}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  High Priority
                </AppText>
              </View>
            </AppCard>

            <AppCard padding={10} style={styles.kpiCard}>
              <View style={[styles.kpiIconWrap, themeStyles.kpiSuccess]}>
                <CheckCircle2 size={16} color={theme.success} />
              </View>
              <View style={styles.flex}>
                <AppText variant="h3" color={theme.success} tabular>
                  {stats.resolved}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  Resolved
                </AppText>
              </View>
            </AppCard>
          </View>
        </View>

        {/* Search Input */}
        <View style={[styles.searchBar, themeStyles.surface]}>
          <Search size={17} color={theme.textMuted} />
          <TextInput
            testID="tickets-search-input"
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search ticket ID, subject, category..."
            placeholderTextColor={theme.textMuted}
            returnKeyType="search"
            style={[styles.searchInput, themeStyles.searchInput]}
          />
          {searchQuery.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear ticket search"
              hitSlop={8}
              onPress={handleClearSearch}
            >
              <X size={16} color={theme.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {/* Horizontal Status Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterPillsRow}
        >
          {STATUS_FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt.key;
            const count = stats[opt.key];
            return (
              <Pressable
                key={opt.key}
                testID={`tickets-filter-${opt.key}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setStatusFilter(opt.key)}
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
      </View>

      {/* Tickets FlashList */}
      <View style={styles.listContainer}>
        {isLoading ? (
          <View style={styles.stateWrap}>
            <LoadingState message="Loading support ticket queue..." />
          </View>
        ) : isError ? (
          <View style={styles.stateWrap}>
            <ErrorState
              message={error instanceof Error ? error.message : 'Unable to fetch support tickets.'}
              onRetry={handleRefresh}
            />
          </View>
        ) : (
          <FlashList
            data={filteredTickets}
            renderItem={renderTicketItem}
            keyExtractor={ticketKeyExtractor}
            extraData={listExtraData}
            ItemSeparatorComponent={TicketItemSeparator}
            contentContainerStyle={styles.listContent}
            refreshing={isRefetching}
            onRefresh={handleRefresh}
            keyboardDismissMode="on-drag"
            ListEmptyComponent={
              <EmptyState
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
      </View>

      {/* Native Sheet Modal — Create Ticket */}
      <Modal
        visible={createOpen}
        presentationStyle="pageSheet"
        animationType="slide"
        onRequestClose={handleCloseCreate}
      >
        <SafeAreaView style={[styles.modalSafe, themeStyles.canvas]}>
          <View style={[styles.modalHeader, themeStyles.modalHeader]}>
            <View style={styles.flex}>
              <AppText variant="h3">Create Support Ticket</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Route your issue directly to IT, HR, or Payroll specialists
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close create ticket modal"
              hitSlop={8}
              onPress={handleCloseCreate}
              style={[styles.modalCloseBtn, themeStyles.surface]}
            >
              <X size={18} color={theme.textPrimary} />
            </Pressable>
          </View>

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.flex}
          >
            <ScrollView
              contentContainerStyle={styles.modalScroll}
              keyboardShouldPersistTaps="handled"
            >
              {createError ? (
                <View style={[styles.errorBanner, themeStyles.errorBanner]}>
                  <AppText variant="caption" color={theme.danger} style={styles.flex}>
                    {createError}
                  </AppText>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold">Subject *</AppText>
                <TextInput
                  testID="ticket-input-subject"
                  value={subject}
                  onChangeText={setSubject}
                  placeholder="e.g. Corporate VPN certificate renewal"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.modalInput, themeStyles.input]}
                />
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold">Category</AppText>
                <View style={styles.selectorWrap}>
                  {TICKET_CATEGORIES.map((cat) => {
                    const selected = category === cat;
                    return (
                      <Pressable
                        key={cat}
                        onPress={() => setCategory(cat)}
                        style={[
                          styles.selectorChip,
                          selected ? themeStyles.brandChip : themeStyles.inactiveChip,
                        ]}
                      >
                        <AppText
                          variant="captionSemiBold"
                          color={selected ? theme.textOnBrand : theme.textSecondary}
                        >
                          {cat}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold">Priority & SLA Target</AppText>
                <View style={styles.selectorWrap}>
                  {TICKET_PRIORITIES.map((opt) => {
                    const selected = priority === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => setPriority(opt.key)}
                        style={[
                          styles.selectorChip,
                          selected ? themeStyles.brandChip : themeStyles.inactiveChip,
                        ]}
                      >
                        <AppText
                          variant="captionSemiBold"
                          color={selected ? theme.textOnBrand : theme.textSecondary}
                        >
                          {`${opt.label} (${opt.slaLabel})`}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold">Description *</AppText>
                <TextInput
                  testID="ticket-input-description"
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Provide steps, context, or error details..."
                  placeholderTextColor={theme.textMuted}
                  multiline
                  textAlignVertical="top"
                  style={[styles.modalTextarea, themeStyles.input]}
                />
              </View>

              <View style={styles.modalActions}>
                <AppButton
                  label="Cancel"
                  variant="outline"
                  onPress={handleCloseCreate}
                  disabled={createTicketMutation.isPending}
                  style={styles.flex}
                />
                <AppButton
                  testID="ticket-submit-btn"
                  label={createTicketMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
                  variant="primary"
                  loading={createTicketMutation.isPending}
                  onPress={handleSubmitTicket}
                  icon={<Plus size={16} color={theme.textOnBrand} />}
                  style={styles.flex}
                />
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* Native Sheet Modal — Ticket Detail & Reply Composer */}
      <Modal
        visible={Boolean(activeTicket)}
        presentationStyle="pageSheet"
        animationType="slide"
        onRequestClose={handleCloseDetail}
      >
        <SafeAreaView style={[styles.modalSafe, themeStyles.canvas]}>
          <View style={[styles.modalHeader, themeStyles.modalHeader]}>
            <View style={styles.flex}>
              <AppText variant="micro" color={theme.textMuted} tabular>
                {activeTicket?.ticketCode || 'SUPPORT TICKET'}
              </AppText>
              <AppText variant="h3" numberOfLines={2}>
                {activeTicket?.subject || 'Ticket Details'}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close ticket detail modal"
              hitSlop={8}
              onPress={handleCloseDetail}
              style={[styles.modalCloseBtn, themeStyles.surface]}
            >
              <X size={18} color={theme.textPrimary} />
            </Pressable>
          </View>

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.flex}
          >
            <ScrollView
              contentContainerStyle={styles.modalScroll}
              keyboardShouldPersistTaps="handled"
            >
              {activeTicket ? (
                <>
                  <AppCard padding={14} style={styles.detailCard}>
                    <View style={styles.badgeWrapRow}>
                      <AppBadge
                        label={getStatusLabel(activeTicket.status)}
                        tone={getStatusTone(activeTicket.status)}
                      />
                      <AppBadge
                        label={(activeTicket.priority || 'medium').toUpperCase()}
                        tone={getPriorityTone(activeTicket.priority)}
                      />
                      <AppBadge
                        label={activeTicket.category || 'General'}
                        tone="neutral"
                      />
                    </View>

                    {activeSla ? (
                      <View
                        style={[
                          styles.slaPill,
                          activeSla.breached
                            ? themeStyles.slaBreachPill
                            : activeSla.met
                              ? themeStyles.slaOkPill
                              : themeStyles.slaNormalPill,
                        ]}
                      >
                        {activeSla.breached ? (
                          <AlertTriangle size={13} color={theme.danger} />
                        ) : (
                          <Clock
                            size={13}
                            color={activeSla.met ? theme.success : theme.textSecondary}
                          />
                        )}
                        <AppText
                          variant="micro"
                          color={
                            activeSla.breached
                              ? theme.danger
                              : activeSla.met
                                ? theme.success
                                : theme.textSecondary
                          }
                        >
                          {activeSla.label}
                        </AppText>
                      </View>
                    ) : null}

                    <AppText variant="body" color={theme.textPrimary}>
                      {activeTicket.description}
                    </AppText>

                    <View style={styles.metaRow}>
                      {activeTicket.assignedAgent ? (
                        <View style={styles.metaInline}>
                          <UserCheck size={13} color={theme.textMuted} />
                          <AppText variant="caption" color={theme.textSecondary}>
                            {activeTicket.assignedAgent}
                          </AppText>
                        </View>
                      ) : null}
                      {activeTicket.createdAt ? (
                        <AppText variant="caption" color={theme.textMuted}>
                          {formatDateTime(activeTicket.createdAt)}
                        </AppText>
                      ) : null}
                    </View>
                  </AppCard>

                  <View style={styles.threadSection}>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      {`CONVERSATION (${activeComments.length})`}
                    </AppText>

                    {activeComments.length === 0 ? (
                      <AppCard padding={16} style={styles.emptyThreadCard}>
                        <AppText variant="caption" color={theme.textSecondary}>
                          No replies yet. Send a message below to update the support team.
                        </AppText>
                      </AppCard>
                    ) : (
                      activeComments.map((comment, idx) => (
                        <View
                          key={comment.id || `comment-${idx}`}
                          style={[
                            styles.commentBubble,
                            comment.isStaff
                              ? themeStyles.staffBubble
                              : themeStyles.userBubble,
                          ]}
                        >
                          <View style={styles.rowBetween}>
                            <AppText
                              variant="captionSemiBold"
                              color={comment.isStaff ? theme.accentInfo : theme.textPrimary}
                            >
                              {comment.authorName || (comment.isStaff ? 'Support Agent' : 'You')}
                            </AppText>
                            {comment.createdAt ? (
                              <AppText variant="micro" color={theme.textMuted}>
                                {formatDateTime(comment.createdAt)}
                              </AppText>
                            ) : null}
                          </View>
                          <AppText variant="body" color={theme.textPrimary}>
                            {comment.message}
                          </AppText>
                        </View>
                      ))
                    )}
                  </View>
                </>
              ) : null}
            </ScrollView>

            {/* Reply Composer */}
            <View style={[styles.replyComposerBar, themeStyles.replyBar]}>
              {replyError ? (
                <AppText variant="caption" color={theme.danger}>
                  {replyError}
                </AppText>
              ) : null}
              <View style={styles.replyRow}>
                <TextInput
                  testID="ticket-reply-input"
                  value={replyText}
                  onChangeText={setReplyText}
                  placeholder="Write a reply..."
                  placeholderTextColor={theme.textMuted}
                  multiline
                  style={[styles.replyInput, themeStyles.input]}
                />
                <Pressable
                  testID="ticket-reply-send-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Send ticket reply"
                  disabled={!replyText.trim() || replyMutation.isPending}
                  onPress={handleSendReply}
                  style={[
                    styles.sendBtn,
                    !replyText.trim() || replyMutation.isPending
                      ? themeStyles.surfaceAlt
                      : themeStyles.brandChip,
                  ]}
                >
                  <Send
                    size={17}
                    color={
                      !replyText.trim() || replyMutation.isPending
                        ? theme.textMuted
                        : theme.textOnBrand
                    }
                  />
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  headerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: Radius.full,
    borderWidth: 1,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  filterPillsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
    borderWidth: 1,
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
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    borderWidth: 1,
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
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  modalTextarea: {
    minHeight: 112,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  selectorWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  selectorChip: {
    minHeight: 36,
    paddingHorizontal: 13,
    borderRadius: Radius.full,
    borderWidth: 1,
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
    borderWidth: 1,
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
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
