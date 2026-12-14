'use client';

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { RefreshCw } from "lucide-react";
import { PipelineFunnelWidget } from "./sales/pipeline-funnel";
import { ClosingDealsWidget } from "./sales/closing-deals";
import { QuotaAttainmentWidget } from "./sales/quota-attainment";
import { WinRateWidget } from "./sales/win-rate";
import { RepLeaderboardWidget } from "./sales/rep-leaderboard";
import { ForecastWidget } from "./sales/forecast";
import type { SalesCrmMasterHrmsWidgetsPayload } from "./types";

export function SalesCrmMasterHrmsWidgetsDeck({
  title = "Live Sales & CRM Intelligence",
}: {
  title?: string;
}) {
  const { data, isLoading, isFetching, refetch } = useQuery<SalesCrmMasterHrmsWidgetsPayload>({
    queryKey: ["sales-crm-masterhrms-widgets-realtime"],
    queryFn: async () => {
      const res = await api.get<any>("/dashboard/masterhrms-widgets/sales-crm");
      return (res?.data || res) as SalesCrmMasterHrmsWidgetsPayload;
    },
    refetchInterval: 20000,
    staleTime: 10000,
  });

  if (isLoading || !data || !data.quotaAttainment || !data.winRate || !data.closingDeals || !data.repLeaderboard) {
    return (
      <section className="space-y-3" aria-label={title}>
        <div className="mh-shelf">
          <div className="mh-bento">
            <div className="mh-corner mh-span-small animate-pulse bg-muted/60" />
            <div className="mh-corner mh-span-small animate-pulse bg-muted/60" />
            <div className="mh-corner mh-span-medium animate-pulse bg-muted/60" />
            <div className="mh-corner mh-span-medium animate-pulse bg-muted/60" />
            <div className="mh-corner mh-span-medium animate-pulse bg-muted/60" />
          </div>
        </div>
      </section>
    );
  }

  const resolvedCurrency = data.currency || "INR";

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

      {/* Exact flush 4-column Sales & CRM Bento Grid:
          Row 1: Quota (1x1) + Win Rate (1x1) + Pipeline Funnel (2x1) = 4
          Row 2: Closing Deals (2x1) + Quarter Forecast (2x1) = 4
          Row 3: Rep Leaderboard (full or 2x1 + summary) -> full-width clean when odd */}
      <div className="mh-shelf">
        <div className="mh-bento">
          <QuotaAttainmentWidget periods={data.quotaAttainment.periods || []} currency={resolvedCurrency} index={0} />
          <WinRateWidget subtitle={data.winRate.subtitle} segments={data.winRate.segments || []} index={1} />
          <PipelineFunnelWidget data={data.pipelineFunnel} index={2} />

          <ClosingDealsWidget
            monthLabel={data.closingDeals.monthLabel}
            deals={data.closingDeals.deals || []}
            currency={resolvedCurrency}
            index={3}
          />
          <ForecastWidget data={data.forecast} currency={resolvedCurrency} index={4} />

          <div className="mh-span-full">
            <RepLeaderboardWidget
              subtitle={data.repLeaderboard.subtitle}
              reps={data.repLeaderboard.reps || []}
              currency={resolvedCurrency}
              index={5}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
