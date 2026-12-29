"use client";

import React from "react";

export type RehireScreeningState =
  | "none"
  | "former_employee_eligible"
  | "rehire_restricted"
  | "manual_verification_required";

export interface CandidateRehireScreening {
  state: RehireScreeningState;
  matched: boolean;
  rehireEligible: boolean | null;
  requiresManualHrReview: boolean;
  matchCount: number;
  matchBasis: "email" | "phone" | "email_and_phone" | "none";
  formerEmployeeCode: string | null;
  lastWorkingDate: string | null;
  readOnly: true;
  label: string;
  message: string;
}

export function getRehireWarningPresentation(screening?: CandidateRehireScreening | null) {
  if (!screening || !screening.matched || screening.state === "none") {
    return null;
  }

  switch (screening.state) {
    case "rehire_restricted":
      return {
        shortLabel: "Rehire Restricted",
        heading: "Rehire Eligibility Restricted",
        badgeClass:
          "bg-rose-50 text-rose-900 border-rose-300 dark:bg-rose-950/60 dark:text-rose-100 dark:border-rose-700",
        bannerClass:
          "bg-rose-50 text-rose-950 border-rose-300 dark:bg-rose-950/40 dark:text-rose-100 dark:border-rose-800",
        iconClass: "ph-warning-octagon text-rose-700 dark:text-rose-300",
      };
    case "manual_verification_required":
      return {
        shortLabel: "HR Rehire Review",
        heading: "Manual HR Verification Required",
        badgeClass:
          "bg-amber-50 text-amber-950 border-amber-300 dark:bg-amber-950/60 dark:text-amber-100 dark:border-amber-700",
        bannerClass:
          "bg-amber-50 text-amber-950 border-amber-300 dark:bg-amber-950/40 dark:text-amber-100 dark:border-amber-800",
        iconClass: "ph-warning text-amber-800 dark:text-amber-300",
      };
    case "former_employee_eligible":
      return {
        shortLabel: "Former Employee",
        heading: "Potential Former Employee Match",
        badgeClass:
          "bg-sky-50 text-sky-950 border-sky-300 dark:bg-sky-950/60 dark:text-sky-100 dark:border-sky-700",
        bannerClass:
          "bg-sky-50 text-sky-950 border-sky-300 dark:bg-sky-950/40 dark:text-sky-100 dark:border-sky-800",
        iconClass: "ph-info text-sky-800 dark:text-sky-300",
      };
    default:
      return null;
  }
}

export function RehireWarningBadge({
  screening,
}: {
  screening?: CandidateRehireScreening | null;
}) {
  const presentation = getRehireWarningPresentation(screening);
  if (!presentation || !screening) return null;

  return (
    <span
      role="status"
      data-testid="rehire-warning-badge"
      data-rehire-state={screening.state}
      title={screening.message}
      className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded border text-[11px] font-semibold leading-tight ${presentation.badgeClass}`}
    >
      <i className={`ph-bold ${presentation.iconClass} text-xs shrink-0`} aria-hidden="true" />
      <span>{presentation.shortLabel}</span>
    </span>
  );
}

export function RehireWarningBanner({
  screening,
}: {
  screening?: CandidateRehireScreening | null;
}) {
  const presentation = getRehireWarningPresentation(screening);
  if (!presentation || !screening) return null;

  return (
    <div
      role="status"
      data-testid="rehire-warning-banner"
      data-rehire-state={screening.state}
      className={`mx-6 mt-5 rounded-xl border p-4 flex items-start gap-3 ${presentation.bannerClass}`}
    >
      <i className={`ph-bold ${presentation.iconClass} text-lg mt-0.5 shrink-0`} aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-bold leading-snug">{presentation.heading}</p>
          <span className="inline-flex items-center px-2 py-0.5 rounded border border-current/25 text-[11px] font-semibold">
            Read-Only Screening Notice
          </span>
        </div>
        <p className="text-sm leading-relaxed">{screening.message}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs font-medium opacity-90">
          {screening.formerEmployeeCode && (
            <span>Former Employee ID: {screening.formerEmployeeCode}</span>
          )}
          {screening.lastWorkingDate && (
            <span>Last Working Date: {screening.lastWorkingDate}</span>
          )}
          {screening.matchBasis !== "none" && (
            <span>
              Matched via:{" "}
              {screening.matchBasis === "email_and_phone"
                ? "Email & Phone"
                : screening.matchBasis === "email"
                  ? "Email"
                  : "Phone"}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
