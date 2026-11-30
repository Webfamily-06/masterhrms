import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import ContactForm from '@/src/components/contact/contact-form';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { generateMetadata } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Image from 'next/image';

export const metadata: Metadata = {
  ...generateMetadata(
    'Book a Personalized Demo — MasterHRMS',
    'Schedule a live MasterHRMS walkthrough tailored to your headcount, India statutory payroll, biometric devices, and enterprise add-ons.',
    'https://www.masterhrms.com/book-demo'
  ),
};

const DEMO_HIGHLIGHTS = [
  'Live walkthrough of Core HR, Payroll Runs, India 4 Labour Codes & Form 16',
  'Hands-on preview of Biometric Sync, Smart Selfie Kiosk & Leave Sandwich Rules',
  'Employee Self-Service Portal, WhatsApp ESS Bot & 6-Language Vernacular Mode',
  'Custom rollout plan, data migration estimate & parallel payroll guarantee',
];

export default function BookDemoPage() {
  return (
    <section className="pt-[175px] pb-24">
      <div className="main-container space-y-12">
        <div className="space-y-4 text-center">
          <RevealAnimation delay={0.05}>
            <BadgePrimary>Book a Live Demo</BadgePrimary>
          </RevealAnimation>
          <TextReveal delay={0.1}>
            <h1 className="mx-auto max-w-[780px]">
              See MasterHRMS configured for your workforce
            </h1>
          </TextReveal>
          <TextReveal delay={0.2}>
            <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[600px]">
              Get a 30-minute personalized session with an HR &amp; Payroll product specialist — no
              generic slide decks, strictly live workspace demos.
            </p>
          </TextReveal>
        </div>

        <div className="grid grid-cols-12 items-start gap-8">
          <RevealAnimation delay={0.15} className="col-span-12 lg:col-span-5">
            <div className="border-stroke-1 space-y-6 rounded-[20px] border bg-white p-8">
              <div className="border-stroke-1 relative h-44 w-full overflow-hidden rounded-2xl border bg-background-4">
                <Image
                  src="/images/hrms/banner-book-demo.svg"
                  alt="MasterHRMS Live Workspace Walkthrough"
                  fill
                  className="object-cover object-top"
                />
              </div>
              <div className="space-y-3">
                <h2 className="text-heading-5 text-secondary">What we&apos;ll cover in 30 minutes</h2>
                <p className="text-tagline-2 text-background-14/65">
                  Tell us your industry and headcount — we prepare a realistic tenant environment
                  before the call.
                </p>
              </div>

              <ul className="space-y-4">
                {DEMO_HIGHLIGHTS.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <span className="border-stroke-3 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border bg-background-4">
                      <CheckIcon className="stroke-secondary size-3.5" />
                    </span>
                    <span className="text-tagline-2 text-secondary/85">{item}</span>
                  </li>
                ))}
              </ul>

              <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="rounded-xl bg-background-4 p-3.5 text-center">
                  <p className="text-heading-6 text-secondary font-medium">99.98%</p>
                  <p className="text-tagline-3 text-background-14/60">Payroll Accuracy</p>
                </div>
                <div className="rounded-xl bg-background-4 p-3.5 text-center">
                  <p className="text-heading-6 text-secondary font-medium">5–15 Days</p>
                  <p className="text-tagline-3 text-background-14/60">Typical Go-Live</p>
                </div>
                <div className="rounded-xl bg-background-4 p-3.5 text-center">
                  <p className="text-heading-6 text-secondary font-medium">17+</p>
                  <p className="text-tagline-3 text-background-14/60">Enterprise Add-ons</p>
                </div>
              </div>
            </div>
          </RevealAnimation>

          <RevealAnimation delay={0.2} className="col-span-12 lg:col-span-7">
            <div className="border-stroke-1 rounded-[20px] border bg-white p-6 md:p-8">
              <ContactForm mode="demo" />
            </div>
          </RevealAnimation>
        </div>
      </div>
    </section>
  );
}
