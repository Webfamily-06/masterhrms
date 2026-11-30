'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { format } from 'date-fns';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';

interface VerificationResult {
  valid: boolean;
  status?: 'ACTIVE' | 'REVOKED';
  certificateNumber?: string;
  awardTitle?: string;
  awardCategory?: string;
  recipientName?: string;
  awardDate?: string;
  issuingOrganization?: string;
  issuedAt?: string;
  revokedAt?: string;
  revocationReason?: string;
  message?: string;
}

function VerifyCertificateContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get('code') || '';
  const [codeInput, setCodeInput] = useState(initialCode);
  const [isVerifying, setIsVerifying] = useState(false);
  const [hasVerified, setHasVerified] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);

  const performVerification = async (codeToVerify: string) => {
    const trimmed = codeToVerify.trim();
    if (!trimmed) return;

    setIsVerifying(true);
    setHasVerified(true);
    try {
      const res = await fetch(`/api/awards/certificates/verify/${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (res.ok && data?.success && data?.data) {
        setResult(data.data);
      } else {
        setResult(data || { valid: false, message: 'No matching certificate record found.' });
      }
    } catch {
      setResult({
        valid: false,
        message:
          'Unable to verify this certificate right now. Please confirm the certificate code and try again.',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    if (initialCode && initialCode.trim().length > 0) {
      performVerification(initialCode);
    }
  }, [initialCode]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    performVerification(codeInput);
  };

  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          {/* Breadcrumbs */}
          <nav
            aria-label="Breadcrumb"
            className="text-tagline-3 text-secondary/60 flex items-center justify-center gap-2"
          >
            <Link href="/" className="hover:text-secondary">
              Home
            </Link>
            <span>/</span>
            <Link href="/resources" className="hover:text-secondary">
              Resources
            </Link>
            <span>/</span>
            <span className="text-secondary">Verify Certificate</span>
          </nav>

          {/* Hero */}
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Official Verification Registry</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[780px]">
                Verify MasterHRMS Certificate Authenticity
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[640px]">
                Instantly confirm the active validity, issuing organization, and recipient details
                of any experience letter, training credential, or recognition award issued via
                MasterHRMS.
              </p>
            </TextReveal>
          </div>

          {/* Search Verification Card */}
          <RevealAnimation delay={0.15}>
            <div className="border-stroke-1 mx-auto max-w-3xl space-y-6 rounded-[20px] border bg-white p-7 md:p-10">
              <div className="flex flex-col items-center gap-3 text-center">
                <Image
                  src="/addons-icons/DigitalCertificate.png"
                  alt="Certificate Verification"
                  width={52}
                  height={52}
                  className="border-stroke-1 size-13 rounded-2xl border bg-background-4 object-contain p-2"
                />
                <h2 className="text-heading-4 text-secondary">Search Certificate Registry</h2>
                <p className="text-tagline-2 text-background-14/65 max-w-lg">
                  Enter the unique Certificate Serial Number (for example{' '}
                  <code className="rounded bg-background-4 px-1.5 py-0.5 text-secondary">
                    CERT-2026-...
                  </code>
                  ) or scan the QR code printed on the certificate.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Enter Certificate Number or Verification Code..."
                  aria-label="Certificate Number or Verification Code"
                  className="border-stroke-1 text-tagline-1 text-secondary placeholder:text-secondary/45 flex-1 rounded-full border bg-background-4 px-5 py-3 font-mono uppercase focus:border-secondary/60 focus:outline-none"
                  autoFocus
                />
                <ButtonPrimary
                  type="submit"
                  disabled={isVerifying || !codeInput.trim()}
                  className="shrink-0"
                >
                  {isVerifying ? 'Verifying...' : 'Verify Authenticity'}
                </ButtonPrimary>
              </form>
            </div>
          </RevealAnimation>

          {/* Verification Result */}
          {hasVerified && result && (
            <div className="mx-auto max-w-3xl">
              {result.valid ? (
                <div className="border-stroke-1 overflow-hidden rounded-[20px] border bg-white">
                  <div className="bg-secondary flex flex-wrap items-center justify-between gap-2 px-7 py-4 text-white">
                    <div className="flex items-center gap-2.5">
                      <span className="bg-primary-500 flex size-6 items-center justify-center rounded-full">
                        <CheckIcon className="size-3.5 stroke-white" />
                      </span>
                      <span className="text-tagline-2 font-medium tracking-wide">
                        Authentic &amp; Active Certificate
                      </span>
                    </div>
                    <span className="rounded-full bg-white/15 px-3 py-1 font-mono text-xs text-white">
                      ACTIVE
                    </span>
                  </div>

                  <div className="space-y-6 p-7 md:p-9">
                    <div className="border-stroke-1 space-y-2 border-b pb-6 text-center">
                      <p className="text-tagline-3 text-secondary/60 uppercase tracking-wider">
                        Official Recipient
                      </p>
                      <h3 className="text-heading-3 text-secondary">{result.recipientName}</h3>
                      <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3.5 py-1 font-medium">
                        Verified against issuing organization registry
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {[
                        { label: 'Award / Credential Title', value: result.awardTitle },
                        { label: 'Issuing Organization', value: result.issuingOrganization },
                        { label: 'Conferred Date', value: result.awardDate },
                        { label: 'Certificate Serial', value: result.certificateNumber, mono: true },
                      ].map((row) => (
                        <div
                          key={row.label}
                          className="border-stroke-1 rounded-2xl border bg-background-4 p-4"
                        >
                          <p className="text-tagline-3 text-secondary/60">{row.label}</p>
                          <p
                            className={`text-tagline-1 text-secondary mt-1 font-medium ${
                              row.mono ? 'font-mono' : ''
                            }`}
                          >
                            {row.value || '—'}
                          </p>
                        </div>
                      ))}
                    </div>

                    {result.issuedAt && (
                      <p className="text-tagline-3 text-secondary/60 text-center font-mono">
                        Issued Timestamp: {format(new Date(result.issuedAt), 'PPPppp')}
                      </p>
                    )}
                  </div>
                </div>
              ) : result.status === 'REVOKED' ? (
                <div className="border-stroke-1 overflow-hidden rounded-[20px] border bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-600 px-7 py-4 text-white">
                    <span className="text-tagline-2 font-medium">
                      Certificate Officially Revoked
                    </span>
                    <span className="rounded-full bg-white/20 px-3 py-1 font-mono text-xs">
                      REVOKED
                    </span>
                  </div>
                  <div className="space-y-5 p-7 md:p-9">
                    <div className="space-y-1 text-center">
                      <p className="text-tagline-3 text-secondary/60 uppercase tracking-wider">
                        Originally Issued To
                      </p>
                      <h3 className="text-heading-4 text-secondary">{result.recipientName}</h3>
                      <p className="text-tagline-2 text-rose-600">
                        This certificate was revoked by {result.issuingOrganization} and is no
                        longer valid.
                      </p>
                    </div>

                    <div className="border-stroke-1 space-y-2.5 rounded-2xl border bg-background-4 p-5 text-tagline-2">
                      <div className="flex justify-between gap-4">
                        <span className="text-secondary/65">Title</span>
                        <span className="text-secondary font-medium">{result.awardTitle}</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-secondary/65">Serial Number</span>
                        <span className="text-secondary font-mono">{result.certificateNumber}</span>
                      </div>
                      {result.revocationReason && (
                        <div className="flex justify-between gap-4">
                          <span className="text-secondary/65">Revocation Reason</span>
                          <span className="font-medium text-rose-600">
                            {result.revocationReason}
                          </span>
                        </div>
                      )}
                      {result.revokedAt && (
                        <div className="flex justify-between gap-4">
                          <span className="text-secondary/65">Revocation Date</span>
                          <span className="text-secondary font-mono">
                            {format(new Date(result.revokedAt), 'PPP')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="border-stroke-1 space-y-3 rounded-[20px] border bg-white p-9 text-center">
                  <span className="text-tagline-3 inline-block rounded-full bg-amber-50 px-3.5 py-1 font-medium text-amber-700">
                    Record Not Found
                  </span>
                  <h3 className="text-heading-5 text-secondary">No Matching Certificate Found</h3>
                  <p className="text-tagline-2 text-background-14/65 mx-auto max-w-md">
                    {result.message ||
                      'The identifier entered does not match any active record in the MasterHRMS registry. Double-check the serial number or scan the QR code again.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* How Digital Certificate Verification Works */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Tamper-Evident Serial IDs',
                detail:
                  'Every experience letter, recognition award, and training badge issued in MasterHRMS receives a unique verification code and QR code.',
              },
              {
                step: '02',
                title: 'Instant Employer Background Checks',
                detail:
                  'Background-check agencies, recruiters, and auditors can validate authenticity online in seconds without emailing HR.',
              },
              {
                step: '03',
                title: 'Real-Time Revocation Control',
                detail:
                  'Issuing organizations retain full lifecycle control to mark superseded or withdrawn credentials immediately.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="border-stroke-1 space-y-3 rounded-[20px] border bg-white p-7"
              >
                <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                  Step {item.step}
                </span>
                <h3 className="text-heading-6 text-secondary">{item.title}</h3>
                <p className="text-tagline-2 text-background-14/65">{item.detail}</p>
              </div>
            ))}
          </div>

          <div className="flex justify-center gap-3">
            <Link href="/modules/core-hr">
              <ButtonWhite>Explore Core HR &amp; Certificates</ButtonWhite>
            </Link>
            <Link href="/book-demo">
              <ButtonPrimary>Book a Live Demo</ButtonPrimary>
            </Link>
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}

export default function VerifyCertificatePage() {
  return (
    <Suspense
      fallback={
        <section className="pt-[175px] pb-24">
          <div className="main-container text-center">
            <p className="text-tagline-1 text-secondary/60">Loading certificate registry...</p>
          </div>
        </section>
      }
    >
      <VerifyCertificateContent />
    </Suspense>
  );
}
