import React, { Suspense } from "react";
import type { Metadata } from "next";
import { PublicBookingClient } from "@/components/calendar/public-booking-client";

export const metadata: Metadata = {
  title: "Book an Appointment",
  description: "Schedule an appointment directly via MasterHRMS public calendar booking.",
  robots: { index: false, follow: false },
};

export default async function PublicBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string; slug: string }>;
  searchParams: Promise<{ cancelToken?: string }>;
}) {
  const { tenantId, slug } = await params;
  const { cancelToken } = await searchParams;

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          Loading booking calendar...
        </div>
      }
    >
      <PublicBookingClient
        tenantId={decodeURIComponent(tenantId)}
        slug={decodeURIComponent(slug)}
        initialCancelToken={cancelToken}
      />
    </Suspense>
  );
}
