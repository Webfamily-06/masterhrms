import React, { useCallback, useMemo, useState } from 'react';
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
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertCircle,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Package,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  User,
  Wallet,
  X,
} from 'lucide-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  hrmsApi,
  type CreateMobileSalePayload,
  type MobileSaleRecord,
} from '@/services/hrms-api';
import { DarkTheme, LightTheme, Radius, Shadows, type ThemePalette } from '@/theme/tokens';

// ── Hoisted Intl formatters (vercel-react-native-skills: js-hoist-intl) ──
const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const compactCurrencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const orderDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

type PaymentStatusKey = 'paid' | 'partial' | 'unpaid';
type PaymentStatusFilter = 'all' | PaymentStatusKey;
type PaymentModeOption = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';

interface NormalizedSale {
  id: string;
  referenceNo: string;
  orderTypeLabel: string;
  customerName: string;
  itemCount: number;
  itemCountLabel: string;
  primaryItemName: string;
  total: number;
  totalLabel: string;
  paidAmount: number;
  balanceAmount: number;
  balanceLabel: string;
  paymentStatus: PaymentStatusKey;
  paymentMode: string;
  dateLabel: string;
  searchHaystack: string;
}

const PAYMENT_FILTERS: readonly { key: PaymentStatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'paid', label: 'Paid' },
  { key: 'partial', label: 'Partial' },
  { key: 'unpaid', label: 'Unpaid' },
];

const ORDER_PAYMENT_STATUSES: readonly { key: PaymentStatusKey; label: string }[] = [
  { key: 'paid', label: 'Paid' },
  { key: 'partial', label: 'Partial' },
  { key: 'unpaid', label: 'Unpaid' },
];

const PAYMENT_MODES: readonly PaymentModeOption[] = ['Cash', 'UPI', 'Card', 'Bank Transfer'];

function safeNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function formatMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return currencyFormatter.format(safe);
}

function formatCompactMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (Math.abs(safe) < 10000) {
    return currencyFormatter.format(safe);
  }
  return compactCurrencyFormatter.format(safe);
}

function formatOrderDate(raw?: string): string {
  if (!raw || !raw.trim()) return 'Recent';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw.trim();
  return orderDateFormatter.format(parsed);
}

function normalizePaymentStatus(raw?: string): PaymentStatusKey {
  const s = (raw || '').trim().toLowerCase();
  if (s === 'unpaid' || s === 'pending' || s === 'due' || s === 'overdue') return 'unpaid';
  if (s === 'partial' || s === 'partially_paid' || s === 'partially paid') return 'partial';
  return 'paid';
}

function paymentStatusTone(status: PaymentStatusKey): BadgeTone {
  switch (status) {
    case 'paid':
      return 'success';
    case 'partial':
      return 'warning';
    case 'unpaid':
    default:
      return 'danger';
  }
}

function paymentStatusLabel(status: PaymentStatusKey): string {
  switch (status) {
    case 'paid':
      return 'PAID';
    case 'partial':
      return 'PARTIAL';
    case 'unpaid':
    default:
      return 'UNPAID';
  }
}

function normalizeSaleRecord(record: MobileSaleRecord, idx: number): NormalizedSale {
  const referenceNo =
    (typeof record.invoiceNo === 'string' && record.invoiceNo.trim()) ||
    (typeof record.receiptNo === 'string' && record.receiptNo.trim()) ||
    `ORD-${idx + 1}`;
  const customerName =
    (typeof record.customerName === 'string' && record.customerName.trim()) ||
    (typeof record.customer === 'string' && record.customer.trim()) ||
    'Walk-in Customer';
  const items = Array.isArray(record.items) ? record.items : [];
  const itemCount = items.reduce((sum, item) => {
    const qty = safeNumber(item?.qty ?? item?.quantity, 1);
    return sum + (qty > 0 ? qty : 1);
  }, 0);
  const resolvedCount = itemCount > 0 ? itemCount : items.length;
  const itemCountLabel =
    resolvedCount === 1 ? '1 item' : `${resolvedCount} items`;
  const primaryItemName =
    typeof items[0]?.name === 'string' && items[0].name.trim()
      ? items[0].name.trim()
      : '';

  const total = Math.max(0, safeNumber(record.total ?? record.amount, 0));
  const paymentStatus = normalizePaymentStatus(record.paymentStatus);
  const rawPaid =
    record.paidAmount !== undefined && record.paidAmount !== null
      ? Math.max(0, safeNumber(record.paidAmount, 0))
      : paymentStatus === 'paid'
        ? total
        : 0;
  const paidAmount = Math.min(total, rawPaid);
  const balanceAmount = Math.max(0, total - paidAmount);
  const paymentMode =
    typeof record.paymentMode === 'string' && record.paymentMode.trim()
      ? record.paymentMode.trim()
      : 'Cash';
  const orderTypeLabel =
    typeof record.type === 'string' && record.type.trim().toLowerCase() === 'invoice'
      ? 'INVOICE'
      : 'POS';
  const dateLabel = formatOrderDate(record.date || record.completedAt);

  const itemNamesText = items
    .map((item) => (typeof item?.name === 'string' ? item.name : ''))
    .join(' ');
  const searchHaystack = `${referenceNo} ${customerName} ${paymentMode} ${orderTypeLabel} ${itemNamesText}`.toLowerCase();

  return {
    id: record.id || `sale-${idx}`,
    referenceNo,
    orderTypeLabel,
    customerName,
    itemCount: resolvedCount,
    itemCountLabel,
    primaryItemName,
    total,
    totalLabel: formatMoney(total),
    paidAmount,
    balanceAmount,
    balanceLabel: balanceAmount > 0 ? formatMoney(balanceAmount) : '',
    paymentStatus,
    paymentMode,
    dateLabel,
    searchHaystack,
  };
}

function createThemeStyles(theme: ThemePalette) {
  return StyleSheet.create({
    safe: { backgroundColor: theme.bgCanvas },
    headerAction: {
      backgroundColor: theme.brandPrimary,
    },
    searchBox: {
      backgroundColor: theme.bgSurface,
      borderColor: theme.border,
    },
    searchInput: {
      color: theme.textPrimary,
    },
    cardSurface: {
      backgroundColor: theme.bgSurface,
      borderColor: theme.border,
    },
    kpiCard: {
      backgroundColor: theme.bgSurface,
      borderColor: theme.border,
    },
    kpiIconInfo: { backgroundColor: theme.bgInfoSoft },
    kpiIconSuccess: { backgroundColor: theme.bgSuccessSoft },
    kpiIconWarning: { backgroundColor: theme.bgWarningSoft },
    filterActive: {
      backgroundColor: theme.brandPrimary,
      borderColor: theme.brandPrimary,
    },
    filterInactive: {
      backgroundColor: theme.bgSurface,
      borderColor: theme.border,
    },
    typeChip: {
      backgroundColor: theme.bgSurfaceAlt,
      borderColor: theme.borderSubtle,
    },
    divider: {
      backgroundColor: theme.borderSubtle,
    },
    successBanner: {
      backgroundColor: theme.bgSuccessSoft,
      borderColor: theme.success,
    },
    errorBanner: {
      backgroundColor: theme.bgDangerSoft,
      borderColor: theme.danger,
    },
    modalContainer: {
      backgroundColor: theme.bgCanvas,
    },
    modalHeaderBorder: {
      borderBottomColor: theme.border,
      backgroundColor: theme.bgSurface,
    },
    modalCloseBtn: {
      backgroundColor: theme.bgSurfaceAlt,
      borderColor: theme.border,
    },
    input: {
      backgroundColor: theme.bgSurface,
      color: theme.textPrimary,
      borderColor: theme.border,
    },
    summaryPreview: {
      backgroundColor: theme.bgBrandSoft,
      borderColor: theme.brandPrimary,
    },
    modePillActive: {
      backgroundColor: theme.accentInfo,
      borderColor: theme.accentInfo,
    },
    modePillInactive: {
      backgroundColor: theme.bgSurface,
      borderColor: theme.border,
    },
    modalFooter: {
      borderTopColor: theme.border,
      backgroundColor: theme.bgSurface,
    },
  });
}

const THEME_STYLES = {
  light: createThemeStyles(LightTheme),
  dark: createThemeStyles(DarkTheme),
} as const;

interface SaleRowProps {
  referenceNo: string;
  orderTypeLabel: string;
  customerName: string;
  itemCountLabel: string;
  primaryItemName: string;
  totalLabel: string;
  balanceLabel: string;
  paymentStatus: PaymentStatusKey;
  paymentMode: string;
  dateLabel: string;
  themeMode: 'light' | 'dark';
}

const SaleRow = React.memo(function SaleRow({
  referenceNo,
  orderTypeLabel,
  customerName,
  itemCountLabel,
  primaryItemName,
  totalLabel,
  balanceLabel,
  paymentStatus,
  paymentMode,
  dateLabel,
  themeMode,
}: SaleRowProps) {
  const palette = themeMode === 'dark' ? DarkTheme : LightTheme;
  const tStyles = THEME_STYLES[themeMode];

  return (
    <View style={[styles.saleCard, tStyles.cardSurface, Shadows.cardSm]}>
      <View style={styles.saleTopRow}>
        <View style={styles.refCluster}>
          <Receipt size={15} color={palette.brandPrimary} />
          <AppText variant="bodySemiBold" color={palette.textPrimary} numberOfLines={1} tabular>
            {referenceNo}
          </AppText>
          <View style={[styles.typeChip, tStyles.typeChip]}>
            <AppText variant="micro" color={palette.textSecondary}>
              {orderTypeLabel}
            </AppText>
          </View>
        </View>
        <AppBadge
          label={paymentStatusLabel(paymentStatus)}
          tone={paymentStatusTone(paymentStatus)}
        />
      </View>

      <View style={styles.customerBlock}>
        <View style={styles.customerRow}>
          <User size={15} color={palette.textSecondary} />
          <AppText
            variant="cardTitle"
            color={palette.textPrimary}
            numberOfLines={1}
            style={styles.flex}
          >
            {customerName}
          </AppText>
          <AppText variant="h3" color={palette.textPrimary} tabular>
            {totalLabel}
          </AppText>
        </View>

        <View style={styles.subMetaRow}>
          <View style={styles.metaItem}>
            <Package size={14} color={palette.textMuted} />
            <AppText variant="caption" color={palette.textSecondary} numberOfLines={1}>
              {primaryItemName
                ? `${itemCountLabel} · ${primaryItemName}`
                : itemCountLabel}
            </AppText>
          </View>
          {balanceLabel ? (
            <AppText variant="micro" color={palette.danger} tabular>
              Due {balanceLabel}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={[styles.divider, tStyles.divider]} />

      <View style={styles.saleFooterRow}>
        <View style={styles.metaItem}>
          <Calendar size={13} color={palette.textMuted} />
          <AppText variant="caption" color={palette.textSecondary}>
            {dateLabel}
          </AppText>
        </View>
        <View style={styles.metaItem}>
          <CreditCard size={13} color={palette.textMuted} />
          <AppText variant="caption" color={palette.textSecondary}>
            {paymentMode}
          </AppText>
        </View>
      </View>
    </View>
  );
});

const SaleSeparator = React.memo(function SaleSeparator() {
  return <View style={styles.separator} />;
});

export default function FieldSalesScreen() {
  const theme = useAppTheme();
  const tStyles = THEME_STYLES[theme.mode];
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<PaymentStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  // Quick Field Order modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [itemDescInput, setItemDescInput] = useState('');
  const [quantityInput, setQuantityInput] = useState('1');
  const [unitPriceInput, setUnitPriceInput] = useState('');
  const [orderPaymentStatus, setOrderPaymentStatus] = useState<PaymentStatusKey>('paid');
  const [partialPaidInput, setPartialPaidInput] = useState('');
  const [orderPaymentMode, setOrderPaymentMode] = useState<PaymentModeOption>('Cash');
  const [notesInput, setNotesInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const {
    data: rawSales = [],
    isLoading,
    isError,
    error,
    isRefetching,
    refetch,
  } = useQuery<MobileSaleRecord[]>({
    queryKey: ['mobile-sales', statusFilter],
    queryFn: () =>
      hrmsApi.getMobileSales({
        paymentStatus: statusFilter === 'all' ? undefined : statusFilter,
      }),
  });

  const normalizedSales = useMemo<NormalizedSale[]>(() => {
    if (!Array.isArray(rawSales)) return [];
    return rawSales.map((record, idx) => normalizeSaleRecord(record, idx));
  }, [rawSales]);

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return normalizedSales;
    return normalizedSales.filter((sale) => sale.searchHaystack.includes(q));
  }, [normalizedSales, searchQuery]);

  const kpis = useMemo(() => {
    let paidRevenue = 0;
    let pendingBalance = 0;
    for (const sale of filteredSales) {
      paidRevenue += sale.paidAmount;
      pendingBalance += sale.balanceAmount;
    }
    return {
      totalOrders: filteredSales.length,
      paidRevenueLabel: formatCompactMoney(paidRevenue),
      pendingBalanceLabel: formatCompactMoney(pendingBalance),
    };
  }, [filteredSales]);

  const computedPreviewTotal = useMemo(() => {
    const qty = Number(quantityInput);
    const price = Number(unitPriceInput);
    if (!Number.isFinite(qty) || !Number.isFinite(price) || qty <= 0 || price <= 0) {
      return 0;
    }
    return qty * price;
  }, [quantityInput, unitPriceInput]);

  const createSaleMutation = useMutation({
    mutationFn: (payload: CreateMobileSalePayload) => hrmsApi.createMobileSale(payload),
    onSuccess: async (_res, variables) => {
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setCustomerNameInput('');
      setItemDescInput('');
      setQuantityInput('1');
      setUnitPriceInput('');
      setOrderPaymentStatus('paid');
      setPartialPaidInput('');
      setOrderPaymentMode('Cash');
      setNotesInput('');
      setFormError(null);
      setModalVisible(false);
      setBannerNotice(
        `Order recorded for ${variables.customerName} (${formatMoney(variables.total)}).`
      );
      await queryClient.invalidateQueries({ queryKey: ['mobile-sales'] });
    },
    onError: (err: unknown) => {
      setFormError(
        err instanceof Error ? err.message : 'Unable to submit field order. Please try again.'
      );
    },
  });

  const handleRefresh = useCallback(() => {
    setBannerNotice(null);
    void refetch();
  }, [refetch]);

  const handleOpenModal = useCallback(() => {
    setFormError(null);
    setModalVisible(true);
  }, []);

  const handleCloseModal = useCallback(() => {
    if (createSaleMutation.isPending) return;
    setModalVisible(false);
    setFormError(null);
  }, [createSaleMutation.isPending]);

  const handleSubmitOrder = useCallback(() => {
    if (createSaleMutation.isPending) return;

    const trimmedCustomer = customerNameInput.trim();
    const trimmedItem = itemDescInput.trim();
    const parsedQty = Number(quantityInput);
    const parsedPrice = Number(unitPriceInput);

    if (!trimmedCustomer) {
      setFormError('Customer name is required.');
      return;
    }
    if (!trimmedItem) {
      setFormError('Item description is required.');
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setFormError('Quantity must be a valid number greater than 0.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('Unit price must be a valid amount greater than 0.');
      return;
    }

    const total = Number((parsedQty * parsedPrice).toFixed(2));
    let paidAmount = total;
    if (orderPaymentStatus === 'unpaid') {
      paidAmount = 0;
    } else if (orderPaymentStatus === 'partial') {
      const trimmedPartial = partialPaidInput.trim();
      const parsedPartial = trimmedPartial ? Number(trimmedPartial) : Number((total * 0.5).toFixed(2));
      if (!Number.isFinite(parsedPartial) || parsedPartial < 0 || parsedPartial > total) {
        setFormError(
          `Partial paid amount must be between 0 and ${formatMoney(total)}.`
        );
        return;
      }
      paidAmount = Number(parsedPartial.toFixed(2));
    }

    setFormError(null);
    const payload: CreateMobileSalePayload = {
      customerName: trimmedCustomer,
      customer: trimmedCustomer,
      type: 'pos',
      paymentStatus: orderPaymentStatus,
      paymentMode: orderPaymentMode,
      paymentMethod: orderPaymentMode,
      subtotal: total,
      total,
      paidAmount,
      notes: notesInput.trim() || undefined,
      items: [
        {
          name: trimmedItem,
          qty: parsedQty,
          quantity: parsedQty,
          price: parsedPrice,
          unitPrice: parsedPrice,
        },
      ],
    };

    createSaleMutation.mutate(payload);
  }, [
    createSaleMutation,
    customerNameInput,
    itemDescInput,
    notesInput,
    orderPaymentMode,
    orderPaymentStatus,
    partialPaidInput,
    quantityInput,
    unitPriceInput,
  ]);

  const keyExtractor = useCallback((item: NormalizedSale) => item.id, []);

  const renderSaleItem = useCallback(
    ({ item }: ListRenderItemInfo<NormalizedSale>) => (
      <SaleRow
        referenceNo={item.referenceNo}
        orderTypeLabel={item.orderTypeLabel}
        customerName={item.customerName}
        itemCountLabel={item.itemCountLabel}
        primaryItemName={item.primaryItemName}
        totalLabel={item.totalLabel}
        balanceLabel={item.balanceLabel}
        paymentStatus={item.paymentStatus}
        paymentMode={item.paymentMode}
        dateLabel={item.dateLabel}
        themeMode={theme.mode}
      />
    ),
    [theme.mode]
  );

  const listHeader = useMemo(() => {
    return (
      <View style={styles.listHeader}>
        {/* Top KPI Strip */}
        <View style={styles.kpiRow}>
          <View style={[styles.kpiCard, tStyles.kpiCard, Shadows.cardSm]}>
            <View style={[styles.kpiIconBox, tStyles.kpiIconInfo]}>
              <ShoppingBag size={16} color={theme.accentInfo} />
            </View>
            <AppText variant="h3" color={theme.textPrimary} tabular numberOfLines={1}>
              {kpis.totalOrders}
            </AppText>
            <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
              Total Orders
            </AppText>
          </View>

          <View style={[styles.kpiCard, tStyles.kpiCard, Shadows.cardSm]}>
            <View style={[styles.kpiIconBox, tStyles.kpiIconSuccess]}>
              <Wallet size={16} color={theme.success} />
            </View>
            <AppText variant="h3" color={theme.success} tabular numberOfLines={1}>
              {kpis.paidRevenueLabel}
            </AppText>
            <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
              Paid Revenue
            </AppText>
          </View>

          <View style={[styles.kpiCard, tStyles.kpiCard, Shadows.cardSm]}>
            <View style={[styles.kpiIconBox, tStyles.kpiIconWarning]}>
              <Clock size={16} color={theme.warning} />
            </View>
            <AppText variant="h3" color={theme.warning} tabular numberOfLines={1}>
              {kpis.pendingBalanceLabel}
            </AppText>
            <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
              Pending Balance
            </AppText>
          </View>
        </View>

        {/* Horizontal Payment Status Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChipsRow}
        >
          {PAYMENT_FILTERS.map((f) => {
            const isSelected = statusFilter === f.key;
            return (
              <Pressable
                key={f.key}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => setStatusFilter(f.key)}
                style={({ pressed }) => [
                  styles.filterChip,
                  isSelected ? tStyles.filterActive : tStyles.filterInactive,
                  pressed ? styles.pressedOpacity : undefined,
                ]}
              >
                <AppText
                  variant="micro"
                  color={isSelected ? theme.textOnBrand : theme.textSecondary}
                >
                  {f.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Inline Confirmation Banner */}
        {bannerNotice ? (
          <View style={[styles.noticeBanner, tStyles.successBanner]}>
            <CheckCircle2 size={16} color={theme.success} />
            <AppText variant="caption" color={theme.success} style={styles.flex}>
              {bannerNotice}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss notice"
              onPress={() => setBannerNotice(null)}
              hitSlop={8}
            >
              <X size={15} color={theme.success} />
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  }, [
    bannerNotice,
    kpis.paidRevenueLabel,
    kpis.pendingBalanceLabel,
    kpis.totalOrders,
    statusFilter,
    tStyles,
    theme,
  ]);

  const listEmpty = useMemo(() => {
    if (isLoading) {
      return <LoadingState message="Loading field sales & POS ledger..." />;
    }
    if (isError) {
      return (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Unable to fetch sales orders.'
          }
          onRetry={handleRefresh}
        />
      );
    }
    const hasFilter = Boolean(searchQuery.trim()) || statusFilter !== 'all';
    return (
      <EmptyState
        title={hasFilter ? 'No Matching Orders' : 'No Sales Orders Yet'}
        message={
          hasFilter
            ? 'Try adjusting your search query or payment status filter.'
            : 'Record your first quick field order or POS receipt to see live revenue.'
        }
        actionLabel={hasFilter ? 'Reset Filters' : 'Quick Field Order'}
        onAction={
          hasFilter
            ? () => {
                setSearchQuery('');
                setStatusFilter('all');
              }
            : handleOpenModal
        }
      />
    );
  }, [error, handleOpenModal, handleRefresh, isError, isLoading, searchQuery, statusFilter]);

  return (
    <SafeAreaView style={[styles.safe, tStyles.safe]} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title="Field Sales & Orders"
        subtitle="POS receipts, invoices & quick orders"
        rightSlot={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create quick field order"
            onPress={handleOpenModal}
            style={({ pressed }) => [
              styles.headerActionBtn,
              tStyles.headerAction,
              pressed ? styles.pressedOpacity : undefined,
            ]}
          >
            <Plus size={16} color={theme.textOnBrand} />
            <AppText variant="captionSemiBold" color={theme.textOnBrand}>
              New Order
            </AppText>
          </Pressable>
        }
      />

      <OfflineBanner />

      {/* Persistent Search Bar (outside FlashList to preserve keyboard focus) */}
      <View style={styles.searchWrap}>
        <View style={[styles.searchBox, tStyles.searchBox]}>
          <Search size={16} color={theme.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search invoice, customer, or item..."
            placeholderTextColor={theme.textMuted}
            autoCorrect={false}
            returnKeyType="search"
            style={[styles.searchInput, tStyles.searchInput]}
          />
          {searchQuery ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearchQuery('')}
              hitSlop={8}
            >
              <X size={16} color={theme.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.listContainer}>
        <FlashList
          data={filteredSales}
          renderItem={renderSaleItem}
          keyExtractor={keyExtractor}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={listEmpty}
          ItemSeparatorComponent={SaleSeparator}
          contentContainerStyle={styles.listContent}
          refreshing={isRefetching}
          onRefresh={handleRefresh}
          keyboardShouldPersistTaps="handled"
        />
      </View>

      {/* Native PageSheet Quick Field Order Modal */}
      <Modal
        visible={modalVisible}
        presentationStyle="pageSheet"
        animationType="slide"
        onRequestClose={handleCloseModal}
      >
        <SafeAreaView style={[styles.safe, tStyles.modalContainer]} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={[styles.modalHeader, tStyles.modalHeaderBorder]}>
              <View style={styles.flex}>
                <AppText variant="h3" color={theme.textPrimary}>
                  Quick Field Order
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Generate instant POS receipt &amp; sync ledger
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close quick field order modal"
                onPress={handleCloseModal}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.modalCloseBtn,
                  tStyles.modalCloseBtn,
                  pressed ? styles.pressedOpacity : undefined,
                ]}
              >
                <X size={18} color={theme.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalBody}
              keyboardShouldPersistTaps="handled"
            >
              {formError ? (
                <View style={[styles.noticeBanner, tStyles.errorBanner]}>
                  <AlertCircle size={16} color={theme.danger} />
                  <AppText variant="caption" color={theme.danger} style={styles.flex}>
                    {formError}
                  </AppText>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <User size={14} color={theme.textSecondary} />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Customer Name *
                  </AppText>
                </View>
                <TextInput
                  value={customerNameInput}
                  onChangeText={setCustomerNameInput}
                  placeholder="e.g., Acme Retail Pvt Ltd"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, tStyles.input]}
                  returnKeyType="next"
                />
              </View>

              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <Package size={14} color={theme.textSecondary} />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Item Description *
                  </AppText>
                </View>
                <TextInput
                  value={itemDescInput}
                  onChangeText={setItemDescInput}
                  placeholder="e.g., Enterprise Biometric Terminal"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, tStyles.input]}
                  returnKeyType="next"
                />
              </View>

              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Quantity *
                  </AppText>
                  <TextInput
                    value={quantityInput}
                    onChangeText={setQuantityInput}
                    placeholder="1"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    style={[styles.input, tStyles.input]}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Unit Price (INR) *
                  </AppText>
                  <TextInput
                    value={unitPriceInput}
                    onChangeText={setUnitPriceInput}
                    placeholder="0.00"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="decimal-pad"
                    style={[styles.input, tStyles.input]}
                  />
                </View>
              </View>

              {/* Live Order Total Preview */}
              <View style={[styles.summaryPreview, tStyles.summaryPreview]}>
                <View style={styles.fieldLabelRow}>
                  <Banknote size={16} color={theme.brandPrimary} />
                  <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                    Order Total
                  </AppText>
                </View>
                <AppText variant="h2" color={theme.brandPrimary} tabular>
                  {formatMoney(computedPreviewTotal)}
                </AppText>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textPrimary}>
                  Payment Status
                </AppText>
                <View style={styles.optionRow}>
                  {ORDER_PAYMENT_STATUSES.map((opt) => {
                    const isSelected = orderPaymentStatus === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setOrderPaymentStatus(opt.key)}
                        style={({ pressed }) => [
                          styles.optionPill,
                          isSelected ? tStyles.filterActive : tStyles.filterInactive,
                          pressed ? styles.pressedOpacity : undefined,
                        ]}
                      >
                        <AppText
                          variant="micro"
                          color={isSelected ? theme.textOnBrand : theme.textSecondary}
                        >
                          {opt.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {orderPaymentStatus === 'partial' ? (
                <View style={styles.fieldGroup}>
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Amount Received Now (Optional, defaults to 50%)
                  </AppText>
                  <TextInput
                    value={partialPaidInput}
                    onChangeText={setPartialPaidInput}
                    placeholder={
                      computedPreviewTotal > 0
                        ? String(Number((computedPreviewTotal * 0.5).toFixed(2)))
                        : '0.00'
                    }
                    placeholderTextColor={theme.textMuted}
                    keyboardType="decimal-pad"
                    style={[styles.input, tStyles.input]}
                  />
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <CreditCard size={14} color={theme.textSecondary} />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Payment Mode
                  </AppText>
                </View>
                <View style={styles.modeGrid}>
                  {PAYMENT_MODES.map((mode) => {
                    const isSelected = orderPaymentMode === mode;
                    return (
                      <Pressable
                        key={mode}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setOrderPaymentMode(mode)}
                        style={({ pressed }) => [
                          styles.modePill,
                          isSelected ? tStyles.modePillActive : tStyles.modePillInactive,
                          pressed ? styles.pressedOpacity : undefined,
                        ]}
                      >
                        <AppText
                          variant="micro"
                          color={isSelected ? theme.textOnBrand : theme.textSecondary}
                        >
                          {mode}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <FileText size={14} color={theme.textSecondary} />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Notes
                  </AppText>
                </View>
                <TextInput
                  value={notesInput}
                  onChangeText={setNotesInput}
                  placeholder="Delivery location, PO reference, or payment remarks..."
                  placeholderTextColor={theme.textMuted}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  style={[styles.input, styles.textArea, tStyles.input]}
                />
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, tStyles.modalFooter]}>
              <AppButton
                label="Cancel"
                variant="outline"
                onPress={handleCloseModal}
                disabled={createSaleMutation.isPending}
                style={styles.flex}
              />
              <AppButton
                label={createSaleMutation.isPending ? 'Submitting...' : 'Submit Order'}
                variant="primary"
                loading={createSaleMutation.isPending}
                onPress={handleSubmitOrder}
                icon={<CheckCircle2 size={16} color={theme.textOnBrand} />}
                style={styles.flex}
              />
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
  listContainer: { flex: 1 },
  headerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: Radius.full,
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 8,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  listHeader: {
    gap: 12,
    marginBottom: 14,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiCard: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  kpiIconBox: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  filterChipsRow: {
    gap: 8,
    paddingRight: 4,
  },
  filterChip: {
    paddingHorizontal: 16,
    minHeight: 36,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  separator: {
    height: 12,
  },
  saleCard: {
    padding: 14,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    gap: 10,
  },
  saleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  refCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  typeChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  customerBlock: {
    gap: 6,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  subMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  divider: {
    height: 1,
  },
  saleFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pressedOpacity: {
    opacity: 0.78,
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
  modalBody: {
    padding: 16,
    gap: 16,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    minHeight: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textArea: {
    minHeight: 86,
  },
  summaryPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  optionPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modePill: {
    paddingHorizontal: 14,
    minHeight: 38,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
  },
});
