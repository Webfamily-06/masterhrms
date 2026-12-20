'use client';

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { CalendarDays, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AnimatedNumber,
  MasterHrmsAvatar,
  MasterHrmsTooltip,
  MasterHrmsWidget,
  MasterHrmsWidgetHeader,
} from "../primitives";
import type { MasterHrmsWhosOutData, WhosOutReason } from "../types";

const REASON: Record<WhosOutReason, { label: string; dotColor: string }> = {
  vacation: { label: "Vacation", dotColor: "var(--ios-teal)" },
  sick: { label: "Sick", dotColor: "var(--ios-orange)" },
  parental: { label: "Parental leave", dotColor: "var(--ios-pink)" },
  travel: { label: "Business trip", dotColor: "var(--ios-indigo)" },
};

const SLOTS = 8;

/** MasterHrms HR Â· small. Real-time Who's Out widget with avatar grid, colored reason dots & paged Today/Tomorrow/Friday view. */
export function WhosOutWidget({
  data,
  title = "Who's Out",
  index = 0,
}: {
  data: MasterHrmsWhosOutData;
  title?: string;
  index?: number;
}) {
  const [page, setPage] = useState(0);
  const [paged, setPaged] = useState(false);

  const rawPages = Array.isArray(data?.pages) ? data.pages : [];
  const pages = rawPages.length > 0 ? rawPages : [{ label: "Today", date: "Today", people: [] }];
  const safePage = page % pages.length;
  const p = pages[safePage] ?? { label: "Today", date: "Today", people: [] };
  const people = Array.isArray(p.people) ? p.people : [];
  const staffCount = Number.isFinite(data?.staffCount) ? data.staffCount : 0;
  const staff = Math.max(staffCount, 1);
  const overflow = people.length > SLOTS;
  const shown = overflow ? people.slice(0, SLOTS - 1) : people;
  const delay = paged ? 0 : 0.3 + index * 0.06;

  return (
    <MasterHrmsWidget
      size="small"
      index={index}
      label={title}
      pressable
      onPress={() => {
        setPage((n) => (n + 1) % pages.length);
        setPaged(true);
      }}
    >
      <MasterHrmsWidgetHeader
        icon={<CalendarDays className="size-4" />}
        tint="var(--ios-teal)"
        title={title}
        subtitle={p.date}
      />

      <div className="mt-2 flex items-center gap-2 whitespace-nowrap">
        <AnimatedNumber
          value={people.length}
          className="text-[30px] leading-none font-semibold tracking-tight"
          style={{ color: "var(--widget-heading)" }}
        />
        <div className="text-[11px] leading-[14px]" style={{ color: "var(--widget-tertiary)" }}>
          <motion.div
            key={p.label}
            initial={{ opacity: 0, y: 4, filter: "blur(3px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            className="font-semibold MasterHrms-text-teal"
          >
            {p.label}
          </motion.div>
          <div>
            <AnimatedNumber
              value={people.length / staff}
              format={{ style: "percent", maximumFractionDigits: 0 }}
              className="font-medium"
              style={{ color: "var(--widget-secondary)" }}
            />{" "}
            of {staffCount}
          </div>
        </div>
      </div>

      <div className="relative mt-auto h-[68px]">
        <AnimatePresence mode="popLayout" initial={false}>
          {people.length === 0 ? (
            <motion.div
              key={`empty-${safePage}`}
              className="absolute inset-0 flex items-center gap-2 rounded-lg px-2.5"
              style={{ backgroundColor: "var(--widget-fill-quaternary)" }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <CheckCircle2 className="size-4 shrink-0 MasterHrms-text-green" />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[11.5px] font-semibold" style={{ color: "var(--widget-heading)" }}>
                  Full team in
                </div>
                <div className="truncate text-[10px]" style={{ color: "var(--widget-tertiary)" }}>
                  No leaves {p.label.toLowerCase()}
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key={safePage}
              className="absolute inset-0 grid grid-cols-4 content-end justify-items-center gap-x-1 gap-y-1.5"
              exit={{ opacity: 0, x: -16, filter: "blur(3px)", transition: { duration: 0.18 } }}
            >
              {shown.map((person, i) => {
                const r = REASON[person.reason] || REASON.vacation;
                return (
                  <MasterHrmsTooltip key={person.id} title={`${person.name} · ${person.leaveTypeName || r.label} · ${person.back}`}>
                    <motion.span
                      className="relative block"
                      initial={{ opacity: 0, scale: 0.4 }}
                      animate={{ opacity: 1, scale: 1 }}
                      whileHover={{ scale: 1.12 }}
                      transition={{ type: "spring", stiffness: 420, damping: 20, delay: delay + i * 0.04 }}
                    >
                      <MasterHrmsAvatar
                        name={person.name}
                        src={person.avatarUrl}
                        size={30}
                        indicatorPosition="bottom-end"
                        indicator={
                          <span
                            className="block size-[7px] rounded-full"
                            style={{
                              backgroundColor: r.dotColor,
                              boxShadow: "0 0 0 1.5px var(--widget-surface)",
                            }}
                          />
                        }
                      />
                    </motion.span>
                  </MasterHrmsTooltip>
                );
              })}
              {overflow ? (
                <MasterHrmsTooltip
                  title={people
                    .slice(SLOTS - 1)
                    .map((x) => x.name)
                    .join(", ")}
                >
                  <motion.span
                    className="grid size-[30px] place-items-center rounded-full text-[11px] font-semibold MasterHrms-tabular"
                    style={{
                      backgroundColor: "var(--widget-fill-tertiary)",
                      color: "var(--widget-secondary)",
                    }}
                    initial={{ opacity: 0, scale: 0.4 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ type: "spring", stiffness: 420, damping: 20, delay: delay + shown.length * 0.04 }}
                  >
                    +{people.length - shown.length}
                  </motion.span>
                </MasterHrmsTooltip>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-2 flex justify-center gap-1">
        {pages.map((x, i) => (
          <motion.span
            key={x.label}
            layout
            className={cn("h-1.5 rounded-full")}
            style={{
              width: i === safePage ? 14 : 6,
              backgroundColor: i === safePage ? "var(--ios-teal)" : "var(--widget-fill)",
            }}
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
          />
        ))}
      </div>
    </MasterHrmsWidget>
  );
}
