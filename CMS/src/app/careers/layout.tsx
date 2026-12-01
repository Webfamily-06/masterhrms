import React from "react";
import type { Metadata } from "next";
import { generateMetadata as buildMeta } from "@/src/utils/generateMetaData";

export const metadata: Metadata = buildMeta(
  "Careers & Open Positions — MasterHRMS",
  "Explore open roles across engineering, HR operations, payroll compliance, product design, and customer success. Apply directly online.",
  "https://www.masterhrms.com/careers"
);

export default function PublicCareersLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/regular/style.css" />
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/duotone/style.css" />
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/fill/style.css" />
      <div className="min-h-screen bg-[#f8fafc] dark:bg-background text-foreground">
        {children}
      </div>
    </>
  );
}
