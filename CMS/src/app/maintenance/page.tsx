'use client';

import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { getPlatformBaseDomain } from "@/lib/platform-domain";
import { useTenantBranding } from "@/lib/useTenantBranding";
import { CompassOtterErrorShell } from "@/components/error-pages/compass-otter-error-shell";
import {
  Clock,
  Home,
  LifeBuoy,
  CheckCircle2,
  Calendar,
  RotateCw,
} from "lucide-react";

interface MaintenanceStatusResponse {
  active: boolean;
  scheduled: boolean;
  status: "active" | "scheduled" | "completed" | "operational";
  startTime: string | null;
  endTime: string | null;
  message: string | null;
  timezone: string;
  supportEmail: string;
  retryAfterSeconds: number | null;
}

function parseValidDate(dateString: string | null): Date | null {
  if (!dateString) return null;
  const parsed = new Date(dateString);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateWithTimezone(date: Date, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "UTC",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(date);
  } catch {
    return date.toUTCString();
  }
}

function CountdownTimer({
  targetDate,
  onComplete,
}: {
  targetDate: Date;
  onComplete: () => void;
}) {
  const [timeLeft, setTimeLeft] = useState(() => calculateTimeLeft(targetDate));

  function calculateTimeLeft(target: Date) {
    const diff = target.getTime() - Date.now();
    if (diff <= 0) {
      return { hours: 0, minutes: 0, seconds: 0, isPast: true };
    }
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);
    return { hours, minutes, seconds, isPast: false };
  }

  useEffect(() => {
    const timer = setInterval(() => {
      const remaining = calculateTimeLeft(targetDate);
      setTimeLeft(remaining);
      if (remaining.isPast) {
        clearInterval(timer);
        onComplete();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [targetDate, onComplete]);

  if (timeLeft.isPast) {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#6E655B]">
        <Clock className="h-3.5 w-3.5 text-[#C45D14]" />
        <span>Maintenance concluding... updating status</span>
      </span>
    );
  }

  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <span
      role="timer"
      aria-live="polite"
      className="inline-flex items-center gap-2 rounded-xl border border-[#2A2012]/12 bg-white/85 px-3.5 py-1.5 font-mono text-xs text-[#2A2012] shadow-xs backdrop-blur-md"
    >
      <Clock className="h-3.5 w-3.5 text-[#C45D14]" aria-hidden="true" />
      <span>
        ETA {pad(timeLeft.hours)}h : {pad(timeLeft.minutes)}m : {pad(timeLeft.seconds)}s
      </span>
    </span>
  );
}

function UnderMaintenancePage() {
  const { branding } = useTenantBranding();
  const {
    data: statusData,
    isLoading,
    refetch,
  } = useQuery<MaintenanceStatusResponse>({
    queryKey: ["platform-maintenance-status"],
    queryFn: async () => {
      return await api.get<MaintenanceStatusResponse>("/system/maintenance-status");
    },
    refetchInterval: 15000,
  });

  const isActive = statusData?.active ?? false;
  const isScheduled = statusData?.scheduled ?? false;
  const status = statusData?.status || (isActive ? "active" : "operational");
  const timezone = statusData?.timezone || "Asia/Kolkata";
  const supportEmail = statusData?.supportEmail || `support@${getPlatformBaseDomain()}`;

  const startDate = parseValidDate(statusData?.startTime || null);
  const endDate = parseValidDate(statusData?.endTime || null);
  const hasFutureEnd = endDate !== null && endDate.getTime() > Date.now();
  const isCompleted = Boolean(statusData) && (status === "completed" || (!isActive && !isScheduled));

  return (
    <CompassOtterErrorShell
      code={isCompleted ? "200" : "503"}
      brandName={branding?.name || "MasterHRMS"}
      brandHref="/"
      topActionLabel="Sign in"
      topActionHref="/auth"
      feetYFraction={startDate || endDate || hasFutureEnd ? 0.67 : 0.72}
      statusBadge={
        isCompleted ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/25 bg-emerald-50/90 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-800 backdrop-blur-md">
            <CheckCircle2 className="h-3.5 w-3.5" />
            ALL SYSTEMS OPERATIONAL
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C45D14]/25 bg-[#FFF4DC]/90 px-3 py-1 font-mono text-[11px] font-semibold text-[#9B450C] backdrop-blur-md">
            <Calendar className="h-3.5 w-3.5" />
            {isScheduled && !isActive ? "SCHEDULED MAINTENANCE" : "MAINTENANCE IN PROGRESS"}
          </span>
        )
      }
      headline={
        isCompleted
          ? "All systems are back online"
          : isScheduled && !isActive
          ? "Scheduled platform maintenance"
          : "Tuning the compass — back shortly"
      }
      subcopy={
        isCompleted
          ? "Maintenance concluded successfully. All MasterHRMS services and databases are running normally."
          : statusData?.message ||
            "We are performing scheduled infrastructure upgrades for peak reliability. Access will resume automatically."
      }
      primaryLabel={isCompleted ? "Go to Workspace" : "Return to Home"}
      primaryHref={isCompleted ? "/hrm-dashboard" : "/"}
      primaryIcon={<Home className="h-[15px] w-[15px]" />}
      secondaryAction={
        <>
          <a
            href={`mailto:${supportEmail}`}
            className="inline-flex h-[46px] items-center justify-center gap-2 rounded-[12px] border border-[#2A2012]/15 bg-white/80 px-4 text-[14px] font-semibold text-[#2A2012] no-underline backdrop-blur-md transition-all hover:bg-white"
          >
            <LifeBuoy className="h-4 w-4" />
            <span>Support</span>
          </a>
          <button
            type="button"
            onClick={() => refetch()}
            title="Refresh maintenance status"
            aria-label="Refresh maintenance status"
            className="inline-flex h-[46px] w-[46px] items-center justify-center rounded-[12px] border border-[#2A2012]/15 bg-white/80 text-[#2A2012] backdrop-blur-md transition-all hover:bg-white cursor-pointer"
          >
            <RotateCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </>
      }
      extraContent={
        !isCompleted && (hasFutureEnd || startDate || endDate) ? (
          <div className="flex flex-col items-center gap-2">
            {hasFutureEnd ? (
              <CountdownTimer targetDate={endDate!} onComplete={() => refetch()} />
            ) : null}
            {startDate || endDate ? (
              <div className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-[#2A2012]/10 bg-white/80 px-3.5 py-1.5 font-mono text-[11px] text-[#5E5245] backdrop-blur-md">
                {startDate ? <span>Start: {formatDateWithTimezone(startDate, timezone)}</span> : null}
                {endDate ? <span>End: {formatDateWithTimezone(endDate, timezone)}</span> : null}
              </div>
            ) : null}
          </div>
        ) : undefined
      }
    />
  );
}

export default UnderMaintenancePage;
