import CounterNumberOnScroll from '@/src/components/animation/counter-number-on-scroll';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import Image from 'next/image';
import Link from 'next/link';

const AboutUs = () => {
  return (
    <section className="py-24 lg:py-32">
      <div className="main-container">
        <div className="grid grid-cols-12 items-start gap-8 lg:gap-10">
          {/* Left Real Mobile Product Screen (Replaces Stock Office Photo ns-img-6.jpg) */}
          <RevealAnimation
            duration={0.7}
            delay={0.08}
            offset={28}
            className="col-span-12 lg:col-span-5"
          >
            <div className="border-stroke-1 overflow-hidden rounded-2xl border bg-white p-6">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  Native Employee Mobile App
                </span>
                <span className="border-stroke-1 rounded-full border bg-[#FAFBFD] px-3 py-0.5 text-sm text-slate-600">
                  iOS &amp; Android
                </span>
              </div>
              <figure className="border-stroke-1 relative h-[360px] w-full overflow-hidden rounded-xl border bg-[#FAFBFD] lg:h-[420px]">
                <Image
                  src="/images/product/mobile-core-tabs.png"
                  alt="MasterHRMS real iOS and Android Employee Self-Service screens"
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-contain p-3"
                />
              </figure>
            </div>
          </RevealAnimation>

          {/* Right Narrative + Real Metrics + Real Onboarding Screen (Replaces ns-img-7.jpg) */}
          <div className="col-span-12 space-y-10 lg:col-span-7">
            <RevealAnimation duration={0.7} delay={0.14} offset={24}>
              <div className="space-y-6">
                <BadgePrimary>Why MasterHRMS</BadgePrimary>
                <TextReveal delay={0.15}>
                  <h2>Built for real HR, payroll &amp; plant-floor scale</h2>
                </TextReveal>
                <p className="max-w-[620px] text-base leading-relaxed text-slate-600">
                  We engineered MasterHRMS to replace disconnected payroll bureaus, biometric
                  spreadsheets, ATS tools, and employee portals with one compliant, multi-tenant
                  platform covering 208 HR workflows, 100 ESS screens, and 17 enterprise add-ons.
                </p>
                <div className="pt-1">
                  <Link href="/why-masterhrms">
                    <ButtonWhite>Why choose MasterHRMS</ButtonWhite>
                  </Link>
                </div>
              </div>
            </RevealAnimation>

            {/* 4-Column Metric Row on Strict Grid */}
            <RevealAnimation duration={0.7} delay={0.2} offset={24}>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="border-stroke-1 rounded-2xl border bg-white p-5">
                  <p className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-slate-950 tabular-nums">
                    <CounterNumberOnScroll
                      value={99.9}
                      format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
                    />
                    %
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500">Statutory Accuracy</p>
                </div>
                <div className="border-stroke-1 rounded-2xl border bg-white p-5">
                  <p className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-slate-950 tabular-nums">
                    <CounterNumberOnScroll value={17} />+
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500">Enterprise Add-ons</p>
                </div>
                <div className="border-stroke-1 rounded-2xl border bg-white p-5">
                  <p className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-slate-950 tabular-nums">
                    <CounterNumberOnScroll
                      value={4.9}
                      format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
                    />
                    /5
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500">HR Leader Rating</p>
                </div>
                <div className="border-stroke-1 rounded-2xl border bg-white p-5">
                  <p className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-slate-950 tabular-nums">
                    <CounterNumberOnScroll value={6} />
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500">Indian ESS Languages</p>
                </div>
              </div>
            </RevealAnimation>

            {/* Real Tenant Company Onboarding Screen */}
            <RevealAnimation duration={0.7} delay={0.25} offset={24}>
              <div className="border-stroke-1 overflow-hidden rounded-2xl border bg-white p-4">
                <figure className="border-stroke-1 relative h-[220px] w-full overflow-hidden rounded-xl border bg-[#FAFBFD]">
                  <Image
                    src="/images/product/onboarding-company-setup.png"
                    alt="MasterHRMS guided multi-tenant workspace onboarding setup"
                    fill
                    sizes="(max-width: 1024px) 100vw, 56vw"
                    className="object-cover object-top"
                  />
                </figure>
              </div>
            </RevealAnimation>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AboutUs;
