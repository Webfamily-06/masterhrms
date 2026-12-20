'use client';

import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { Network, Plus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AnimatedNumber,
  MasterHrmsAvatar,
  MasterHrmsTooltip,
  MasterHrmsWidget,
  MasterHrmsWidgetHeader,
} from "../primitives";
import type { MasterHrmsOrgChartData, MasterHrmsOrgSeat } from "../types";

const COLOR_MAP = {
  blue: { color: "var(--ios-blue)", textClass: "MasterHrms-text-blue" },
  pink: { color: "var(--ios-pink)", textClass: "MasterHrms-text-pink" },
  teal: { color: "var(--ios-teal)", textClass: "MasterHrms-text-teal" },
} as const;

const W = 376;

/** MasterHrms HR Â· large. Live interactive SVG Org Tree with animated path connectors, team focus dimming, open seat badges & rolling department metrics. */
export function OrgChartWidget({
  data,
  index = 0,
}: {
  data: MasterHrmsOrgChartData;
  index?: number;
}) {
  const [focus, setFocus] = useState<number | null>(null);
  const delay = 0.3 + index * 0.06;

  const rawTeams = Array.isArray(data?.teams) ? data.teams : [];
  const teams = rawTeams.slice(0, 3);
  const teamCount = Math.max(teams.length, 1);
  const cxList = teams.map((_, i) => ((i + 0.5) / teamCount) * W);
  const trunk = `M ${W / 2} 38 V 52`;
  const rail = teamCount > 1 ? `M ${cxList[0]} 52 H ${cxList[cxList.length - 1]}` : "";
  const drops = cxList.map((cx) => `M ${cx} 52 V 60`);

  const activeTeam = focus !== null && teams[focus] ? teams[focus] : null;
  const fallbackTotals = data?.totals ?? { people: 0, open: 0, tenure: 0, enps: null };
  const stats = activeTeam
    ? {
        people: activeTeam.peopleCount ?? 0,
        open: activeTeam.openSeatsCount ?? 0,
        tenure: activeTeam.tenure ?? 0,
        enps: activeTeam.enps ?? null,
      }
    : fallbackTotals;

  return (
    <MasterHrmsWidget size="large" index={index} label="Org chart">
      <MasterHrmsWidgetHeader
        icon={<Network className="size-4" />}
        tint="var(--ios-indigo)"
        title={data?.orgTitle || "Organization"}
        subtitle="Tap a team to focus"
        extra={
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={activeTeam ? activeTeam.name : "all"}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85 }}
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                activeTeam ? COLOR_MAP[activeTeam.colorKey].textClass : ""
              )}
              style={{
                backgroundColor: "var(--widget-fill-tertiary)",
                color: activeTeam ? undefined : "var(--widget-secondary)",
              }}
            >
              {activeTeam ? `${activeTeam.name} team` : "All teams"}
            </motion.span>
          </AnimatePresence>
        }
      />

      {teams.length === 0 ? (
        <div
          className="mt-4 flex flex-1 flex-col items-center justify-center rounded-2xl text-center"
          style={{ backgroundColor: "var(--widget-fill-quaternary)" }}
        >
          <Network className="mb-1.5 size-6 MasterHrms-text-indigo" />
          <div className="text-[13px] font-semibold" style={{ color: "var(--widget-heading)" }}>
            Org tree ready
          </div>
          <div className="text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
            Assign employees to departments to visualize live teams
          </div>
        </div>
      ) : (
        <div className="relative mt-3 min-h-[268px] flex-1">
          <svg
            viewBox={`0 0 ${W} 70`}
            className="pointer-events-none absolute inset-x-0 top-0 h-[70px] w-full"
            fill="none"
          >
            {[trunk, ...(rail ? [rail] : []), ...drops].map((d, i) => (
              <motion.path
                key={`${d}-${i}`}
                d={d}
                strokeWidth="1.5"
                strokeLinecap="round"
                style={{ stroke: "var(--widget-fill)" }}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{
                  duration: 0.45,
                  ease: "easeOut",
                  delay: delay + 0.15 + (i === 0 ? 0 : i === 1 ? 0.2 : 0.4),
                }}
              />
            ))}
            {focus !== null && cxList[focus] !== undefined && teams[focus] ? (
              <motion.path
                key={`hl-${focus}`}
                d={`M ${W / 2} 38 V 52 H ${cxList[focus]} V 60`}
                strokeWidth="2"
                strokeLinecap="round"
                stroke={COLOR_MAP[teams[focus].colorKey].color}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
              />
            ) : null}
          </svg>

          {data?.head ? (
            <MasterHrmsTooltip title={`${data.head.name} · ${data.head.role}`}>
              <motion.button
                type="button"
                onClick={() => setFocus(null)}
                className="absolute top-0 left-1/2 -ml-[18px] block cursor-pointer rounded-full"
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                whileHover={{ scale: 1.08 }}
                transition={{ type: "spring", stiffness: 380, damping: 20, delay }}
              >
                <MasterHrmsAvatar
                  name={data.head.name}
                  src={data.head.avatarUrl}
                  size={36}
                  style={{ boxShadow: "0 0 0 2px var(--widget-surface), 0 0 0 3.5px var(--ios-indigo)" }}
                />
              </motion.button>
            </MasterHrmsTooltip>
          ) : null}

          <div
            className="absolute inset-x-0 top-[66px] bottom-0 grid gap-1"
            style={{ gridTemplateColumns: `repeat(${teamCount}, minmax(0, 1fr))` }}
          >
            {teams.map((team, ti) => {
              const on = focus === ti;
              const dim = focus !== null && !on;
              const palette = COLOR_MAP[team.colorKey] ?? COLOR_MAP.blue;
              const leadName = team.lead?.name || "Team Lead";
              const seats = Array.isArray(team.seats) ? team.seats : [];
              return (
                <motion.button
                  key={team.id}
                  type="button"
                  onClick={() => setFocus(on ? null : ti)}
                  aria-pressed={on}
                  aria-label={`${team.name} team`}
                  className="flex cursor-pointer flex-col items-center rounded-2xl px-1 pb-1 transition-colors"
                  style={{ backgroundColor: on ? "var(--widget-fill-quaternary)" : "transparent" }}
                  animate={{ opacity: dim ? 0.32 : 1 }}
                  transition={{ duration: 0.25 }}
                >
                  <motion.span
                    className="block rounded-full"
                    style={{ boxShadow: `0 0 0 2px var(--widget-surface), 0 0 0 3.5px ${palette.color}` }}
                    initial={{ opacity: 0, scale: 0.4 }}
                    animate={{ opacity: 1, scale: on ? 1.08 : 1 }}
                    transition={{ type: "spring", stiffness: 380, damping: 20, delay: delay + 0.55 + ti * 0.08 }}
                  >
                    <MasterHrmsAvatar name={leadName} src={team.lead?.avatarUrl ?? null} size={32} />
                  </motion.span>
                  <span
                    className="mt-1.5 max-w-full truncate text-[11px] leading-[14px] font-semibold"
                    style={{ color: "var(--widget-heading)" }}
                  >
                    {leadName}
                  </span>
                  <span className={cn("max-w-full truncate text-[10px] leading-[12px] font-medium", palette.textClass)}>
                    {team.name} · {team.peopleCount}
                  </span>

                  <div className="mt-2 grid grid-cols-3 gap-[6px]">
                    {seats.slice(0, 12).map((s, si) => (
                      <SeatDot
                        key={s.id}
                        seat={s}
                        color={palette.color}
                        textClass={palette.textClass}
                        delay={delay + 0.75 + ti * 0.08 + si * 0.03}
                      />
                    ))}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      <div
        className="mt-auto grid grid-cols-4 gap-2 pt-2"
        style={{ borderTop: "0.5px solid var(--widget-split)" }}
      >
        <OrgStat label="People" value={<AnimatedNumber value={stats.people} />} />
        <OrgStat
          label="Open seats"
          value={<AnimatedNumber value={stats.open} className="MasterHrms-text-orange" />}
        />
        <OrgStat
          label="Avg tenure"
          value={
            <AnimatedNumber
              value={stats.tenure}
              format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
              suffix=" yrs"
            />
          }
        />
        <OrgStat
          label="eNPS"
          value={
            stats.enps !== null ? (
              <AnimatedNumber value={stats.enps} format={{ signDisplay: "always" }} />
            ) : (
              <span style={{ color: "var(--widget-tertiary)" }}>—</span>
            )
          }
        />
      </div>
    </MasterHrmsWidget>
  );
}

function SeatDot({
  seat,
  color,
  textClass,
  delay,
}: {
  seat: MasterHrmsOrgSeat;
  color: string;
  textClass: string;
  delay: number;
}) {
  const anim = {
    initial: { opacity: 0, scale: 0.3 },
    animate: { opacity: 1, scale: 1 },
    whileHover: { scale: 1.15, zIndex: 2 },
    transition: { type: "spring" as const, stiffness: 420, damping: 22, delay },
  };
  if (seat.kind === "open") {
    return (
      <MasterHrmsTooltip title={`Open seat · ${seat.role} · ${seat.detail}`}>
        <motion.span
          {...anim}
          className={cn("grid size-7 place-items-center rounded-full border-[1.5px] border-dashed", textClass)}
          style={{ borderColor: color }}
        >
          <Plus className="size-3" />
        </motion.span>
      </MasterHrmsTooltip>
    );
  }
  return (
    <MasterHrmsTooltip title={`${seat.name} · ${seat.role}${seat.detail ? ` · ${seat.detail}` : ""}`}>
      <motion.span {...anim} className="relative block">
        <MasterHrmsAvatar
          name={seat.name}
          src={seat.avatarUrl}
          size={28}
          indicatorPosition={seat.note === "new" ? "top-end" : "bottom-end"}
          indicator={
            seat.note === "new" ? (
              <span
                className="bg-ios-yellow-deep grid size-[13px] place-items-center rounded-full text-white"
                style={{ boxShadow: "0 0 0 1.5px var(--widget-surface)" }}
              >
                <Sparkles className="size-[8px]" />
              </span>
            ) : seat.note === "leaving" ? (
              <span
                className="block size-[7px] rounded-full"
                style={{
                  backgroundColor: "var(--ios-orange)",
                  boxShadow: "0 0 0 1.5px var(--widget-surface)",
                }}
              />
            ) : undefined
          }
        />
      </motion.span>
    </MasterHrmsTooltip>
  );
}

function OrgStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 leading-tight">
      <div className="truncate text-[10px]" style={{ color: "var(--widget-tertiary)" }}>
        {label}
      </div>
      <div className="text-[15px] font-semibold whitespace-nowrap" style={{ color: "var(--widget-heading)" }}>
        {value}
      </div>
    </div>
  );
}
