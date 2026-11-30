import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_INTEGRATIONS } from '@/src/data/hrms-site-data';
import Link from 'next/link';

const Integration = () => {
  return (
    <section className="relative pt-20 md:pt-25 lg:pt-39">
      <div className="main-container relative overflow-hidden">
        <div className="space-y-12">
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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {HRMS_INTEGRATIONS.slice(0, 8).map((item) => (
                <div
                  key={item.name}
                  className="border-stroke-1 flex flex-col justify-between rounded-[20px] border bg-white p-6 transition-all duration-300 hover:border-secondary/30"
                >
                  <div className="space-y-2">
                    <span className="text-tagline-3 text-primary-600 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                      {item.category}
                    </span>
                    <h3 className="text-heading-6 text-secondary pt-1">{item.name}</h3>
                    <p className="text-tagline-2 text-background-14/60">{item.description}</p>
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
