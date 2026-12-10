'use client';

import { motion } from "motion/react";
import { Activity } from "lucide-react";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";

const RADII = [32, 23, 14];

/** MasterHrms HR Â· small. Live Workforce Pulse concentric rings (Present, Active, Open Reqs Fill) â€” completes the 4x4 flush HR Bento Grid. */
export function WorkforcePulseWidget({
  presentToday,
  activeEmployees,
  onLeaveToday,
  pendingApprovals,
  index = 0,
}: {
  presentToday: number;
  activeEmployees: number;
  onLeaveToday: number;
  pendingApprovals: number;
  index?: number;
}) {
  const delay = 0.3 + index * 0.06;
  const denom = Math.max(activeEmployees, 1);
  const presentRatio = Math.min(0.999, Math.max(0.04, presentToday / denom));
  const inOfficeRatio = Math.min(0.999, Math.max(0.04, (activeEmployees - onLeaveToday) / denom));
  const clearRatio = Math.min(0.999, Math.max(0.08, pendingApprovals === 0 ? 1 : Math.max(0.15, 1 - pendingApprovals / Math.max(denom, 10))));

  const rows = [
    { label: "Present", value: presentToday, suffix: `/${activeEmployees}`, color: "var(--ios-green)", textClass: "MasterHrms-text-green", ratio: presentRatio },
    { label: "On Duty", value: Math.max(0, activeEmployees - onLeaveToday), suffix: `/${activeEmployees}`, color: "var(--ios-blue)", textClass: "MasterHrms-text-blue", ratio: inOfficeRatio },
    { label: "Pending", value: pendingApprovals, suffix: " reqs", color: "var(--ios-orange)", textClass: "MasterHrms-text-orange", ratio: clearRatio },
  ];

  const presentPct = activeEmployees > 0 ? Math.round((presentToday / activeEmployees) * 100) : 0;

  return (
    <MasterHrmsWidget
      size="small"
      index={index}
      label="Workforce pulse"
      glow={{ mode: "rotate", colors: ["#30D158", "#0A84FF", "#FF9F0A", "#30D158"], blur: 20, duration: 7 }}
    >
      <MasterHrmsWidgetHeader
        icon={<Activity className="size-4" />}
        tint="var(--ios-blue)"
        title="Live Pulse"
        subtitle={`${presentPct}% checked in today`}
      />

      <div className="mt-auto flex items-center gap-2.5 pt-2">
        <div className="size-[74px] shrink-0">
          <svg viewBox="0 0 80 80" className="size-full -rotate-90">
            {RADII.map((r, i) => {
              const C = 2 * Math.PI * r;
              const color = rows[i].color;
              return (
                <g key={r}>
                  <circle cx={40} cy={40} r={r} fill="none" strokeWidth={7.5} stroke={color} strokeOpacity={0.2} />
                  <motion.circle
                    cx={40}
                    cy={40}
                    r={r}
                    fill="none"
                    strokeWidth={7.5}
                    strokeLinecap="round"
                    stroke={color}
                    strokeDasharray={C}
                    initial={{ strokeDashoffset: C }}
                    animate={{ strokeDashoffset: C * (1 - rows[i].ratio) }}
                    transition={{ type: "spring", stiffness: 70, damping: 16, delay: delay + i * 0.08 }}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        <div className="flex min-w-0 flex-col gap-1 leading-none whitespace-nowrap">
          {rows.map((r) => (
            <div key={r.label}>
              <div className="text-[10px]" style={{ color: "var(--widget-tertiary)" }}>
                {r.label}
              </div>
              <div className={`text-[14px] font-semibold tracking-tight ${r.textClass}`}>
                <AnimatedNumber value={r.value} />
                <span className="text-[10.5px] font-medium" style={{ color: "var(--widget-tertiary)" }}>
                  {r.suffix}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </MasterHrmsWidget>
  );
}
