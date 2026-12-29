import { safeJsonLd } from "@/lib/safe-json-ld";
import type { Metadata } from "next";
import React from "react";
import { resolveServerApiUrl } from "@/lib/api";

interface JobSeoPayload {
  job?: {
    id: string;
    title?: string;
    description?: string;
    location?: string;
    employmentType?: string;
    department?: string;
    salaryMin?: number | null;
    salaryMax?: number | null;
    currency?: string;
    createdAt?: string;
    closingDate?: string | null;
  };
  tenant?: {
    name?: string;
    slug?: string;
    logoUrl?: string;
  };
}

async function fetchPublicJobSeo(id: string): Promise<JobSeoPayload | null> {
  try {
    const base = resolveServerApiUrl();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${base}/public/jobs/default/${encodeURIComponent(id)}`, {
      signal: controller.signal,
      next: { revalidate: 300 },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data || json) as JobSeoPayload;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const payload = await fetchPublicJobSeo(id);
  const title = payload?.job?.title
    ? `${payload.job.title} — ${payload.tenant?.name || "MasterHRMS Careers"}`
    : "Open Role — MasterHRMS Careers";
  const rawDesc = (payload?.job?.description || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const description =
    rawDesc.slice(0, 155) ||
    "Explore open roles and apply directly through the MasterHRMS Careers portal.";
  const canonicalUrl = `https://www.masterhrms.com/careers/${encodeURIComponent(id)}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function CareerJobDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const payload = await fetchPublicJobSeo(id);
  const job = payload?.job;

  const jobPostingJsonLd = job
    ? {
        "@context": "https://schema.org",
        "@type": "JobPosting",
        title: job.title || "Open Role",
        description: (job.description || "").replace(/<[^>]+>/g, " ").trim().slice(0, 2000),
        datePosted: job.createdAt || new Date().toISOString(),
        ...(job.closingDate ? { validThrough: job.closingDate } : {}),
        employmentType: (job.employmentType || "FULL_TIME").toUpperCase(),
        hiringOrganization: {
          "@type": "Organization",
          name: payload?.tenant?.name || "MasterHRMS",
          sameAs: "https://www.masterhrms.com",
        },
        jobLocation: {
          "@type": "Place",
          address: {
            "@type": "PostalAddress",
            addressLocality: job.location || "Remote",
          },
        },
      }
    : null;

  return (
    <>
      {jobPostingJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: safeJsonLd(jobPostingJsonLd).replace(/</g, "\\u003c"),
          }}
        />
      ) : null}
      {children}
    </>
  );
}
