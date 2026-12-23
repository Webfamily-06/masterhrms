import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_INTEGRATIONS } from '@/src/data/hrms-site-data';
import Link from 'next/link';

const Integration = () => {
  return (
    <section className="relative py-24 lg:py-32">
      <div className="main-container relative overflow-hidden">
        <div className="space-y-14">
          <div className="space-y-6 text-center">
            <RevealAnimation delay={0.1}>
              <BadgePrimary>Integrations Ecosystem</BadgePrimary>
            </RevealAnimation>

            <div className="space-y-3">
              <TextReveal delay={0.2}>
                <h2 className="mx-auto max-w-[680px]">
                  Connected to your biometrics, banks, Tally &amp; communication stack
                </h2>
              </TextReveal>
              <TextReveal delay={0.3}>
                <p className="text-background-14/60 mx-auto max-w-[600px]">
                  Sync ZKTeco/eSSL devices, WhatsApp Business, TallyPrime XML, Bank H2H payouts,
                  Razorpay, Zoom, SSO/SCIM, S3/R2 storage, and custom webhooks natively.
                </p>
              </TextReveal>
            </div>

            <RevealAnimation delay={0.4} className="flex flex-wrap items-center justify-center gap-3">
              <Link href="/ecosystem">
                <ButtonWhite>Explore all integrations</ButtonWhite>
              </Link>
              <Link href="/developer">
                <ButtonWhite>Developer API &amp; Webhooks</ButtonWhite>
              </Link>
            </RevealAnimation>
          </div>

          <RevealAnimation delay={0.45}>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {HRMS_INTEGRATIONS.slice(0, 8).map((item) => (
                <div
                  key={item.name}
                  className="border-stroke-1 flex flex-col justify-between rounded-2xl border bg-white p-6 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-secondary/35"
                >
                  <div className="space-y-2.5">
                    <span className="border-stroke-1 text-tagline-3 inline-block rounded-full border bg-[#FAFBFD] px-3 py-1 font-medium text-slate-700">
                      {item.category}
                    </span>
                    <h3 className="pt-1 text-slate-950">{item.name}</h3>
                    <p className="text-sm leading-relaxed text-slate-600">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </RevealAnimation>
        </div>
      </div>
    </section>
  );
};

export default Integration;
