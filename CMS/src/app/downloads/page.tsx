import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = buildMeta(
  'Downloads — Biometric Device Manager & Kiosk Setup | MasterHRMS',
  'Download the official MasterHRMS Biometric Device Manager for Windows, Linux, and macOS to sync ZKTeco and eSSL attendance machines directly with cloud payroll.',
  'https://www.masterhrms.com/downloads'
);

const PACKAGES = [
  {
    badge: 'Windows 10 / 11 & Server',
    title: 'MasterHRMS Biometric Device Manager (Windows)',
    version: 'v2.4 · Official Build',
    href: '/downloads/MasterHRMS-Device-Manager.zip',
    filename: 'MasterHRMS-Device-Manager.zip',
    summary:
      'Native Windows service bridge for connecting local-network ZKTeco, eSSL, and BioTime fingerprint/face attendance terminals to your MasterHRMS cloud tenant.',
    features: [
      'Auto-discovers LAN biometric devices over TCP/IP port 4370',
      'Encrypted HTTPS cloud push directly into your MasterHRMS attendance workspace',
      'Offline buffer queue & automatic duplicate punch filtering',
      'Runs silently as a Windows background service across plant restarts',
    ],
  },
  {
    badge: 'Linux / macOS / Docker Host',
    title: 'MasterHRMS Device Manager (Cross-Platform)',
    version: 'v2.4 · Cross-Platform Archive',
    href: '/downloads/MasterHRMS-Device-Manager-CrossPlatform.zip',
    filename: 'MasterHRMS-Device-Manager-CrossPlatform.zip',
    summary:
      'Lightweight cross-platform runtime for Ubuntu/Debian servers, Raspberry Pi plant gateways, and macOS branch offices synchronizing multi-gate biometric hardware.',
    features: [
      'Zero external middleware or static public IP required on site',
      'Supports multi-branch device mapping & health heartbeat telemetry',
      'Configurable sync intervals (real-time push or scheduled 5-min pull)',
      'Signed tenant API token authentication with instant key rotation',
    ],
  },
];

export default function DownloadsPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-14">
          {/* Hero */}
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Official Hardware &amp; Edge Utilities</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                Biometric Device Manager &amp; Shop-Floor Kiosk Downloads
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                Connect existing ZKTeco and eSSL office/factory terminals directly to MasterHRMS —
                or launch zero-install tablet kiosks and 6-language worker self-service.
              </p>
            </TextReveal>
          </div>

          {/* Direct Download Packages */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {PACKAGES.map((pkg, idx) => (
              <RevealAnimation key={pkg.filename} delay={0.1 * idx}>
                <div className="border-stroke-1 flex h-full flex-col justify-between rounded-[20px] border bg-white p-7 md:p-8">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <Image
                          src={idx === 0 ? '/addons-icons/BiometricAttendance.png' : '/addons-icons/APIModule.png'}
                          alt={pkg.title}
                          width={40}
                          height={40}
                          className="border-stroke-1 size-10 rounded-xl border bg-background-4 object-contain p-1.5"
                        />
                        <span className="text-tagline-3 text-primary-700 rounded-full bg-primary-50 px-3 py-1 font-medium">
                          {pkg.badge}
                        </span>
                      </div>
                      <span className="border-stroke-1 text-tagline-3 text-secondary/70 rounded-full border bg-background-4 px-3 py-1">
                        {pkg.version}
                      </span>
                    </div>
                    <h2 className="text-heading-4 text-secondary">{pkg.title}</h2>
                    <p className="text-tagline-2 text-background-14/65">{pkg.summary}</p>
                    <ul className="space-y-2.5 pt-2">
                      {pkg.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <span className="border-stroke-3 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-background-4">
                            <CheckIcon className="stroke-secondary size-3" />
                          </span>
                          <span className="text-tagline-2 text-secondary/85">{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="border-stroke-1 mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-5">
                    <code className="text-tagline-3 text-secondary/70 rounded-lg bg-background-4 px-3 py-1.5">
                      {pkg.filename}
                    </code>
                    <a href={pkg.href} download={pkg.filename}>
                      <ButtonPrimary>Download ZIP</ButtonPrimary>
                    </a>
                  </div>
                </div>
              </RevealAnimation>
            ))}
          </div>

          {/* 3-Step Setup Guide */}
          <div className="border-stroke-1 space-y-6 rounded-[20px] border bg-white p-7 md:p-8">
            <div className="space-y-2">
              <BadgePrimary>5-Minute Setup</BadgePrimary>
              <h2 className="text-heading-3 text-secondary">
                How to link your office or factory biometric machine
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {[
                {
                  num: '01',
                  title: 'Generate Sync Token',
                  detail:
                    'Sign in to your MasterHRMS workspace, navigate to Tenant Admin → Biometric Sync, and create a branch-scoped sync key.',
                },
                {
                  num: '02',
                  title: 'Extract & Configure IP',
                  detail:
                    'Extract the downloaded Device Manager on any PC sharing the LAN with your ZKTeco/eSSL terminal and paste your tenant URL + key.',
                },
                {
                  num: '03',
                  title: 'Verify Live Punches',
                  detail:
                    'Test a punch and watch it stream immediately into Attendance Live, shift schedules, overtime calculations, and monthly payroll.',
                },
              ].map((step) => (
                <div key={step.num} className="rounded-2xl bg-background-4 p-5 space-y-2">
                  <span className="text-tagline-3 text-primary-700 font-semibold">
                    Step {step.num}
                  </span>
                  <h3 className="text-heading-6 text-secondary">{step.title}</h3>
                  <p className="text-tagline-3 text-background-14/65">{step.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Zero-Install Alternatives */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="border-stroke-1 space-y-3 rounded-[20px] border bg-white p-7">
              <BadgePrimary>No Hardware Needed</BadgePrimary>
              <h3 className="text-heading-5 text-secondary">
                Smart Selfie + GPS Geo-Fence &amp; Tablet Kiosk
              </h3>
              <p className="text-tagline-2 text-background-14/65">
                Deploy any Android or iPad tablet as a shared shop-floor attendance kiosk, or enable
                liveness selfie + geo-fenced check-in for distributed retail and field teams right
                in the browser.
              </p>
              <div className="pt-2">
                <Link href="/modules/attendance-biometric">
                  <ButtonWhite>Explore Attendance &amp; Biometrics</ButtonWhite>
                </Link>
              </div>
            </div>

            <div className="border-stroke-1 space-y-3 rounded-[20px] border bg-white p-7">
              <BadgePrimary>Frontline Access</BadgePrimary>
              <h3 className="text-heading-5 text-secondary">
                WhatsApp ESS Bot &amp; 6-Language Worker Mode
              </h3>
              <p className="text-tagline-2 text-background-14/65">
                Eliminate app-store install friction completely. Employees download PDF payslips,
                apply leave, and view shifts via WhatsApp or in Hindi, Tamil, Telugu, Kannada,
                Marathi, and Bengali.
              </p>
              <div className="pt-2">
                <Link href="/modules/employee-self-service">
                  <ButtonWhite>Explore Employee Self-Service</ButtonWhite>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
