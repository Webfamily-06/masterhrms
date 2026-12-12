import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import {
  formatCompactCurrency,
  MasterHrmsCard,
  MasterHrmsHeader,
  useMasterHrmsColors,
} from './primitives';
import type {
  FinanceMasterHrmsWidgetsPayload,
  MasterHrmsCashFlowMonth,
  MasterHrmsUpcomingBillItem,
} from './types';

/* ============================================================================
 * 1. ACCOUNT BALANCE (Small 1x1 — tilted treasury card + tap to privacy blur)
 * ========================================================================== */
export function NativeAccountBalanceWidget({
  data,
  currency = 'INR',
  index = 0,
  cardWidth,
}: {
  data: FinanceMasterHrmsWidgetsPayload['accountBalance'];
  currency?: string;
  index?: number;
  cardWidth?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [hidden, setHidden] = useState(false);
  const positive = data.monthDelta >= 0;

  return (
    <MasterHrmsCard
      index={index}
      pressable
      onPress={() => {
        impactLight();
        setHidden((h) => !h);
      }}
      style={[styles.smallCard, cardWidth ? { width: cardWidth } : null]}
    >
      <View style={styles.balanceTopRow}>
        <View style={[styles.miniCard, { backgroundColor: c.indigo }]}>
          <View style={[styles.cardChip, { backgroundColor: c.yellow }]} />
          <AppText variant="caption" color={theme.textOnBrand} tabular style={styles.cardDigits}>
            {hidden ? '••••' : `••${data.cardLast4}`}
          </AppText>
        </View>
        <View style={[styles.eyeCircle, { backgroundColor: c.fillSoft }]}>
          <AppSymbol name={hidden ? 'eye.slash' : 'eye'} size={14} color={theme.textSecondary} />
        </View>
      </View>

      <View style={styles.balanceBottom}>
        <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel} numberOfLines={1}>
          {data.label}
        </AppText>
        <AppText variant="h2" color={theme.textPrimary} tabular numberOfLines={1} style={styles.bigNum}>
          {hidden ? '••••••' : formatCompactCurrency(data.balance, currency)}
        </AppText>
        <AppText variant="caption" color={theme.textMuted} numberOfLines={1} style={styles.tinyLabel}>
          <AppText variant="caption" color={positive ? c.greenText : c.red} tabular style={styles.tinyBold}>
            {positive ? '▲ ' : '▼ '}
            {hidden ? '••••' : formatCompactCurrency(Math.abs(data.monthDelta), currency)}
          </AppText>{' '}
          this month
        </AppText>
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 2. SAVINGS / RESERVE GOAL (Small 1x1 — interactive +Add contribution)
 * ========================================================================== */
export function NativeSavingsGoalWidget({
  data,
  currency = 'INR',
  index = 1,
  cardWidth,
  onContribute,
}: {
  data: FinanceMasterHrmsWidgetsPayload['savingsGoal'];
  currency?: string;
  index?: number;
  cardWidth?: number;
  onContribute?: (goalId: string, amount: number) => Promise<void> | void;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [saved, setSaved] = useState(data.saved);

  useEffect(() => {
    setSaved(data.saved);
  }, [data.saved]);

  const goal = Math.max(1, data.goal);
  const pct = Math.min(1, saved / goal);
  const reached = saved >= goal;

  const handleAdd = () => {
    if (reached) return;
    impactLight();
    setSaved((s) => s + data.depositStep);
    if (data.goalId && onContribute) {
      Promise.resolve(onContribute(data.goalId, data.depositStep))
        .then(() => notifySuccess())
        .catch(() => {
          setSaved((s) => Math.max(0, s - data.depositStep));
          notifyError();
        });
    }
  };

  return (
    <MasterHrmsCard
      index={index}
      glowColor={c.mint}
      glowActive={reached}
      style={[styles.smallCard, cardWidth ? { width: cardWidth } : null]}
    >
      <MasterHrmsHeader
        symbol="wallet"
        tint={c.mint}
        title={data.title}
        subtitle={`Goal ${formatCompactCurrency(goal, currency)}`}
      />

      <AppText variant="h2" color={theme.textPrimary} tabular numberOfLines={1} style={styles.bigNum}>
        {formatCompactCurrency(saved, currency)}
      </AppText>

      <View style={styles.goalBarTrackWrap}>
        <View style={[styles.goalTrack, { backgroundColor: c.fillTrack }]}>
          <View style={[styles.goalFill, { width: `${Math.round(pct * 100)}%`, backgroundColor: c.mint }]} />
        </View>
        <AppText variant="caption" color={theme.textMuted} tabular style={styles.tinyLabel}>
          <AppText variant="caption" color={c.tealText} style={styles.tinyBold}>
            {Math.round(pct * 100)}%
          </AppText>{' '}
          · {reached ? 'Target reached' : `${formatCompactCurrency(Math.max(0, goal - saved), currency)} left`}
        </AppText>
      </View>

      <Pressable
        onPress={handleAdd}
        disabled={reached}
        style={[
          styles.addGoalBtn,
          {
            backgroundColor: reached ? 'rgba(52,199,89,0.15)' : 'rgba(0,199,190,0.16)',
          },
        ]}
      >
        <AppSymbol name={reached ? 'checkmark' : 'plus'} size={12} color={reached ? c.greenText : c.tealText} />
        <AppText variant="caption" color={reached ? c.greenText : c.tealText} style={styles.tinyBold}>
          {reached ? 'Done' : `Add ${formatCompactCurrency(data.depositStep, currency)}`}
        </AppText>
      </Pressable>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 3. CASH FLOW (Medium 2x1 — 6-month Inflow vs Outflow dual bars)
 * ========================================================================== */
export function NativeCashFlowWidget({
  subtitle,
  months,
  currency = 'INR',
  index = 2,
}: {
  subtitle: string;
  months: MasterHrmsCashFlowMonth[];
  currency?: string;
  index?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const list = months.length > 0 ? months : [{ m: 'Now', name: 'Current', inflow: 0, outflow: 0 }];
  const [selected, setSelected] = useState(Math.max(0, list.length - 1));
  const sel = Math.min(list.length - 1, selected);
  const cur = list[sel];
  const net = cur.inflow - cur.outflow;
  const positive = net >= 0;
  const scale = Math.max(1, ...list.map((m) => Math.max(m.inflow, m.outflow)));
  const HALF = 34;

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader symbol="chart.bar.fill" tint={c.green} title="Cash Flow" subtitle={subtitle} />

      <View style={styles.cashRow}>
        <View style={styles.cashMetaCol}>
          <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel} numberOfLines={1}>
            Net · {cur.name}
          </AppText>
          <AppText
            variant="h3"
            color={positive ? c.greenText : c.red}
            tabular
            numberOfLines={1}
            style={styles.boldText}
          >
            {positive ? '+' : '−'}
            {formatCompactCurrency(Math.abs(net), currency)}
          </AppText>
          <View style={styles.cashInOut}>
            <AppText variant="caption" color={c.greenText} tabular style={styles.tinyLabel}>
              In: {formatCompactCurrency(cur.inflow, currency)}
            </AppText>
            <AppText variant="caption" color={c.orangeText} tabular style={styles.tinyLabel}>
              Out: {formatCompactCurrency(cur.outflow, currency)}
            </AppText>
          </View>
        </View>

        <View style={styles.cashBarsWrap}>
          {list.map((x, i) => {
            const on = i === sel;
            const inH = Math.max(x.inflow > 0 ? 4 : 0, Math.round((x.inflow / scale) * HALF));
            const outH = Math.max(x.outflow > 0 ? 4 : 0, Math.round((x.outflow / scale) * HALF));
            return (
              <Pressable
                key={`${x.m}-${i}`}
                onPress={() => {
                  impactLight();
                  setSelected(i);
                }}
                style={[styles.cashBarCol, on && { backgroundColor: c.fillSubtle }]}
              >
                <View style={[styles.halfBarSlot, { height: HALF, justifyContent: 'flex-end' }]}>
                  <View
                    style={[
                      styles.barIn,
                      { height: inH, backgroundColor: c.green, opacity: on ? 1 : 0.45 },
                    ]}
                  />
                </View>
                <View style={[styles.axisHairline, { backgroundColor: c.ringBorder }]} />
                <View style={[styles.halfBarSlot, { height: HALF, justifyContent: 'flex-start' }]}>
                  <View
                    style={[
                      styles.barOut,
                      { height: outH, backgroundColor: c.orange, opacity: on ? 1 : 0.45 },
                    ]}
                  />
                </View>
                <AppText
                  variant="caption"
                  color={on ? theme.textPrimary : theme.textMuted}
                  style={styles.tinyLabel}
                >
                  {x.m}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 4. EXPENSE SPENDING (Medium/Large — interactive category pills + stacked bars)
 * ========================================================================== */
export function NativeSpendingWidget({
  data,
  currency = 'INR',
  index = 3,
}: {
  data: FinanceMasterHrmsWidgetsPayload['spending'];
  currency?: string;
  index?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [period, setPeriod] = useState<'Week' | 'Month'>('Month');
  const [disabled, setDisabled] = useState<Set<'travel' | 'meals' | 'software' | 'office'>>(new Set());

  const cats = [
    { key: 'travel' as const, label: 'Travel', color: c.blue },
    { key: 'meals' as const, label: 'Meals', color: c.orange },
    { key: 'software' as const, label: 'Software', color: c.purple },
    { key: 'office' as const, label: 'Office', color: c.mint },
  ];
  const activeCats = cats.filter((k) => !disabled.has(k.key));
  const rows = period === 'Week' ? data.week : data.month;
  const budget = period === 'Week' ? data.budget.week : data.budget.month;

  const total = useMemo(
    () => rows.reduce((s, r) => s + activeCats.reduce((a, k) => a + r[k.key], 0), 0),
    [rows, activeCats]
  );
  const maxBar = Math.max(
    1,
    ...rows.map((r) => activeCats.reduce((a, k) => a + r[k.key], 0))
  );
  const share = budget > 0 ? total / budget : 0;

  const toggleCat = (k: 'travel' | 'meals' | 'software' | 'office') => {
    impactLight();
    setDisabled((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else if (activeCats.length > 1) next.add(k);
      return next;
    });
  };

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader
        symbol="creditcard"
        tint={c.blue}
        title={data.title}
        subtitle={data.subtitle}
        extra={
          <View style={[styles.segWrap, { backgroundColor: c.fillSoft }]}>
            {(['Week', 'Month'] as const).map((opt) => (
              <Pressable
                key={opt}
                onPress={() => {
                  impactLight();
                  setPeriod(opt);
                }}
                style={[styles.segBtn, period === opt && { backgroundColor: theme.bgSurface }]}
              >
                <AppText
                  variant="caption"
                  color={period === opt ? theme.textPrimary : theme.textMuted}
                  style={styles.tinyBold}
                >
                  {opt}
                </AppText>
              </Pressable>
            ))}
          </View>
        }
      />

      <AppText variant="h1" color={theme.textPrimary} tabular style={styles.spendTotal}>
        {formatCompactCurrency(total, currency)}
      </AppText>

      <View style={styles.catChipsRow}>
        {cats.map((cat) => {
          const on = !disabled.has(cat.key);
          return (
            <Pressable
              key={cat.key}
              onPress={() => toggleCat(cat.key)}
              style={[
                styles.catChip,
                {
                  backgroundColor: on ? c.fillSoft : 'transparent',
                  borderColor: c.ringBorder,
                  borderWidth: on ? 0 : 1,
                },
              ]}
            >
              <View style={[styles.catDot, { backgroundColor: cat.color, opacity: on ? 1 : 0.35 }]} />
              <AppText variant="caption" color={on ? theme.textPrimary : theme.textMuted} style={styles.tinyBold}>
                {cat.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.stackedBarsRow}>
        {rows.map((r, i) => (
          <View key={`${r.d}-${i}`} style={styles.stackedCol}>
            <View style={styles.stackedTrack}>
              {activeCats.map((cat) => {
                const v = r[cat.key];
                if (v <= 0) return null;
                return (
                  <View
                    key={cat.key}
                    style={[
                      styles.stackedSeg,
                      {
                        height: Math.max(4, Math.round((v / maxBar) * 64)),
                        backgroundColor: cat.color,
                      },
                    ]}
                  />
                );
              })}
            </View>
            <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
              {r.d}
            </AppText>
          </View>
        ))}
      </View>

      <View style={styles.budgetFooter}>
        <View style={styles.budgetLabels}>
          <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
            Budget {formatCompactCurrency(budget, currency)}
          </AppText>
          <AppText variant="caption" color={share > 0.9 ? c.red : theme.textSecondary} tabular style={styles.tinyBold}>
            {Math.round(share * 100)}%
          </AppText>
        </View>
        <View style={[styles.goalTrack, { backgroundColor: c.fillTrack }]}>
          <View
            style={[
              styles.goalFill,
              {
                width: `${Math.min(100, Math.round(share * 100))}%`,
                backgroundColor: share > 0.9 ? c.red : c.blue,
              },
            ]}
          />
        </View>
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 5. UPCOMING BILLS / PAYABLES (Medium 2x1 — live Pay action)
 * ========================================================================== */
export function NativeUpcomingBillsWidget({
  subtitle,
  bills,
  currency = 'INR',
  index = 4,
  onPayBill,
}: {
  subtitle: string;
  bills: MasterHrmsUpcomingBillItem[];
  currency?: string;
  index?: number;
  onPayBill?: (bill: MasterHrmsUpcomingBillItem) => Promise<void> | void;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [paid, setPaid] = useState<Set<string>>(new Set());

  const next = bills.find((b) => !paid.has(b.id));
  const total = bills.reduce((s, b) => s + (paid.has(b.id) ? 0 : b.amount), 0);

  const handlePay = () => {
    if (!next) return;
    const target = next;
    impactLight();
    setPaid((p) => new Set(p).add(target.id));
    if (onPayBill) {
      Promise.resolve(onPayBill(target))
        .then(() => notifySuccess())
        .catch(() => {
          setPaid((p) => {
            const copy = new Set(p);
            copy.delete(target.id);
            return copy;
          });
          notifyError();
        });
    }
  };

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader symbol="receipt" tint={c.red} title="Upcoming Payables" subtitle={subtitle} />

      <View style={styles.billsTopRow}>
        <View style={styles.flexOne}>
          <AppText variant="h2" color={theme.textPrimary} tabular style={styles.bigNum}>
            {formatCompactCurrency(total, currency)}
          </AppText>
          <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
            {bills.length - paid.size} payable(s) due
          </AppText>
        </View>

        {next ? (
          <Pressable onPress={handlePay} style={[styles.payBtn, { backgroundColor: c.blue }]}>
            <AppText variant="caption" color={theme.textOnBrand} style={styles.tinyBold}>
              Pay {formatCompactCurrency(next.amount, currency)}
            </AppText>
          </Pressable>
        ) : (
          <View style={[styles.caughtUpPill, { backgroundColor: 'rgba(52,199,89,0.15)' }]}>
            <AppSymbol name="checkmark" size={12} color={c.greenText} />
            <AppText variant="caption" color={c.greenText} style={styles.tinyBold}>
              Caught up
            </AppText>
          </View>
        )}
      </View>

      {bills.length > 0 ? (
        <View style={styles.billsRow}>
          {bills.map((b) => {
            const isPaid = paid.has(b.id);
            return (
              <View
                key={b.id}
                style={[
                  styles.billPill,
                  { backgroundColor: isPaid ? 'rgba(52,199,89,0.12)' : c.fillSubtle },
                ]}
              >
                <AppText variant="caption" color={theme.textPrimary} numberOfLines={1} style={styles.tinyBold}>
                  {b.name}
                </AppText>
                <AppText variant="caption" color={isPaid ? c.greenText : theme.textMuted} tabular style={styles.tinyLabel}>
                  {isPaid ? 'Paid' : `${b.date} · ${formatCompactCurrency(b.amount, currency)}`}
                </AppText>
              </View>
            );
          })}
        </View>
      ) : null}
    </MasterHrmsCard>
  );
}

const styles = StyleSheet.create({
  smallCard: {
    minHeight: 196,
    justifyContent: 'space-between',
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  boldText: {
    fontWeight: '700',
  },
  tinyLabel: {
    fontSize: 10,
    lineHeight: 13,
  },
  tinyBold: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  bigNum: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '700',
  },
  balanceTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  miniCard: {
    width: 66,
    height: 42,
    borderRadius: 8,
    borderCurve: 'continuous',
    padding: 6,
    justifyContent: 'space-between',
    transform: [{ rotate: '-4deg' }],
  },
  cardChip: {
    width: 12,
    height: 8,
    borderRadius: 2,
  },
  cardDigits: {
    fontSize: 9,
    fontWeight: '700',
  },
  eyeCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceBottom: {
    marginTop: 12,
    gap: 2,
  },
  goalBarTrackWrap: {
    gap: 4,
    marginTop: 8,
  },
  goalTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  goalFill: {
    height: 6,
    borderRadius: 3,
  },
  addGoalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 999,
    paddingVertical: 6,
    marginTop: 8,
  },
  cashRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  cashMetaCol: {
    width: 96,
    gap: 2,
  },
  cashInOut: {
    marginTop: 4,
    gap: 2,
  },
  cashBarsWrap: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cashBarCol: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 8,
    paddingVertical: 4,
  },
  halfBarSlot: {
    width: '100%',
    alignItems: 'center',
  },
  barIn: {
    width: 10,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  barOut: {
    width: 10,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  axisHairline: {
    height: StyleSheet.hairlineWidth,
    width: '80%',
    marginVertical: 2,
  },
  segWrap: {
    flexDirection: 'row',
    borderRadius: 8,
    padding: 2,
  },
  segBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  spendTotal: {
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '700',
    marginTop: 10,
  },
  catChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  catDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  stackedBarsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 12,
    height: 82,
  },
  stackedCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  stackedTrack: {
    height: 64,
    justifyContent: 'flex-end',
    gap: 1.5,
    width: 14,
  },
  stackedSeg: {
    width: 14,
    borderRadius: 3,
  },
  budgetFooter: {
    marginTop: 10,
    gap: 4,
  },
  budgetLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  billsTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  payBtn: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  caughtUpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  billsRow: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
    marginTop: 10,
  },
  billPill: {
    width: '48.5%',
    minWidth: 0,
    borderRadius: 10,
    borderCurve: 'continuous',
    padding: 8,
    gap: 2,
  },
});
