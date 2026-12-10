'use client';

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { AccountBalanceWidget } from "./finance/account-balance";
import { CashFlowWidget } from "./finance/cash-flow";
import { SpendingWidget } from "./finance/spending";
import { UpcomingBillsWidget } from "./finance/upcoming-bills";
import { SavingsGoalWidget } from "./finance/savings-goal";
import type { FinanceMasterHrmsWidgetsPayload, MasterHrmsUpcomingBillItem } from "./types";

export function FinanceMasterHrmsWidgetsDeck({
  title = "Live Finance & Treasury Pulse",
}: {
  title?: string;
}) {
  const queryClient = useQueryClient();

  const { data, isLoading, isFetching, refetch } = useQuery<FinanceMasterHrmsWidgetsPayload>({
    queryKey: ["finance-masterhrms-widgets-realtime"],
    queryFn: async () => {
      const res = await api.get<any>("/dashboard/masterhrms-widgets/finance");
      return (res?.data || res) as FinanceMasterHrmsWidgetsPayload;
    },
    refetchInterval: 20000,
    staleTime: 10000,
  });

  const handlePayBill = useCallback(
    async (bill: MasterHrmsUpcomingBillItem) => {
      try {
        await api.post(`/dashboard/masterhrms-widgets/finance/bills/${bill.id}/pay`, { kind: bill.kind });
        toast.success(`Settled ${bill.name}`);
        void queryClient.invalidateQueries({ queryKey: ["finance-masterhrms-widgets-realtime"] });
      } catch (err: any) {
        toast.error(err?.response?.data?.error || err?.message || "Failed to settle payable");
        throw err;
      }
    },
    [queryClient]
  );

  const handleContribute = useCallback(
    async (goalId: string, amount: number) => {
      try {
        await api.post(`/dashboard/masterhrms-widgets/finance/goal/${goalId}/contribute`, { amount });
        toast.success("Reserve contribution recorded");
        void queryClient.invalidateQueries({ queryKey: ["finance-masterhrms-widgets-realtime"] });
      } catch (err: any) {
        toast.error(err?.response?.data?.error || err?.message || "Failed to update goal");
        throw err;
      }
    },
    [queryClient]
  );

  if (isLoading || !data) {
    return (
      <section className="space-y-3" aria-label={title}>
        <div className="mh-shelf">
          <div className="mh-bento">
            <div className="mh-corner mh-span-large animate-pulse bg-muted/60" />
            <div className="mh-corner mh-span-small animate-pulse bg-muted/60" />
            <div className="mh-corner mh-span-small animate-pulse bg-muted/60" />
            <div className="mh-corner mh-span-medium animate-pulse bg-muted/60" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
          </span>
          <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Real-time sync
          </span>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border/70 bg-card px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <RefreshCw className={`size-3 ${isFetching ? "animate-spin" : ""}`} />
          Sync live
        </button>
      </div>

      {/* Exact flush 4x3 Finance Bento Grid:
          Cols 1-2 Rows 1-2: SpendingWidget (2x2)
          Col 3 Row 1: AccountBalanceWidget (1x1) | Col 4 Row 1: SavingsGoalWidget (1x1)
          Cols 3-4 Row 2: CashFlowWidget (2x1)
          Row 3: UpcomingBillsWidget (full-width 4x1 clean band) */}
      <div className="mh-shelf">
        <div className="mh-bento">
          <SpendingWidget data={data.spending} currency={data.currency} index={0} />
          <AccountBalanceWidget data={data.accountBalance} currency={data.currency} index={1} />
          <SavingsGoalWidget
            data={data.savingsGoal}
            currency={data.currency}
            index={2}
            onContribute={handleContribute}
          />
          <CashFlowWidget
            subtitle={data.cashFlow.subtitle}
            months={data.cashFlow.months}
            currency={data.currency}
            index={3}
          />
          <div className="mh-span-full">
            <UpcomingBillsWidget
              subtitle={data.upcomingBills.subtitle}
              spanDays={data.upcomingBills.spanDays}
              bills={data.upcomingBills.bills}
              currency={data.currency}
              index={4}
              onPayBill={handlePayBill}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
