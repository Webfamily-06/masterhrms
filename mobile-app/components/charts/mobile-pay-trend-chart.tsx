import React, { useMemo } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Area } from "@/components/charts/area";
import { AreaChart } from "@/components/charts/area-chart";
import { ChartTooltip } from "@/components/charts/chart-tooltip";
import { Grid } from "@/components/charts/grid";
import { XAxis } from "@/components/charts/x-axis";
import { buildMasterHrmsChartTheme } from "@/components/charts/masterhrms-theme";
import { asNum, asStr, formatCurrency } from "@/components/ess/helpers";
import { AppCard } from "@/components/ui/app-card";
import { AppText } from "@/components/ui/app-text";
import { useAppTheme } from "@/hooks/use-app-theme";

export type MobilePayslipChartInput = {
  id?: string | number;
  monthLabel?: string;
  period?: string;
  payDate?: string;
  createdAt?: string;
  netPay?: number | string;
  netSalary?: number | string;
};

type PayTrendRow = {
  date: Date;
  netPay: number;
};

function parseSlipDate(slip: MobilePayslipChartInput, idx: number, total: number): Date {
  const raw = asStr(slip.payDate || slip.createdAt);
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const label = asStr(slip.monthLabel || slip.period);
  if (label) {
    const parsed = new Date(`${label} 15, 12:00:00 UTC`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const now = new Date();
  const offset = Math.max(0, total - 1 - idx);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1, 12, 0, 0));
}

export function MobilePayTrendChart({
  payslips,
  balanceHidden = false,
}: {
  payslips: MobilePayslipChartInput[];
  balanceHidden?: boolean;
}) {
  const theme = useAppTheme();
  const chartTheme = useMemo(() => buildMasterHrmsChartTheme(theme), [theme]);

  const series = useMemo<PayTrendRow[]>(() => {
    const recent = [...payslips].slice(0, 6).reverse();
    return recent.map((slip, idx) => ({
      date: parseSlipDate(slip, idx, recent.length),
      netPay: asNum(slip.netPay ?? slip.netSalary, 0),
    }));
  }, [payslips]);

  if (series.length < 2) {
    return null;
  }

  return (
    <AppCard padding={16} style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <AppText variant="h3">Net Pay Trend</AppText>
          <AppText variant="caption" color={theme.textSecondary}>
            Last {series.length} published payslips · Drag to inspect
          </AppText>
        </View>
      </View>

      {balanceHidden ? (
        <View style={[styles.maskedBox, { backgroundColor: theme.bgSurfaceAlt }]}>
          <AppText variant="body" color={theme.textSecondary}>
            Unhide balance above to inspect your net pay chart.
          </AppText>
        </View>
      ) : Platform.OS === "web" ? (
        <View style={[styles.maskedBox, { backgroundColor: theme.bgSurfaceAlt }]}>
          <AppText variant="caption" color={theme.textSecondary}>
            Interactive Skia chart renders on iOS & Android builds (latest:{" "}
            {formatCurrency(series[series.length - 1]?.netPay ?? 0)}).
          </AppText>
        </View>
      ) : (
        <View style={styles.chartWrap}>
          <AreaChart
            data={series}
            xDataKey="date"
            height={190}
            margin={{ top: 16, right: 14, bottom: 38, left: 14 }}
            theme={chartTheme}
          >
            <Grid horizontal />
            <Area
              dataKey="netPay"
              label="Net Pay"
              fill={chartTheme.linePrimary}
              stroke={chartTheme.linePrimary}
              fillOpacity={0.3}
              strokeWidth={2.25}
            />
            <XAxis />
            <ChartTooltip formatValue={(v) => formatCurrency(v)} />
          </AreaChart>
        </View>
      )}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  chartWrap: {
    width: "100%",
    minHeight: 190,
  },
  maskedBox: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});
