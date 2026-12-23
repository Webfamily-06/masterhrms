import missionImg from '@/public/images/product/onboarding-company-setup.png';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import Image from 'next/image';

const OurMission = () => {
  return (
    <section className="overflow-hidden pt-20 md:pt-25 lg:pt-39">
      <div className="main-container">
        <div className="space-y-12 md:space-y-18">
          <div className="grid grid-cols-12 items-center gap-y-12 md:gap-x-16 lg:gap-x-20 xl:gap-x-25">
            <div className="col-span-12 space-y-3 md:col-span-6 md:space-y-4">
              <RevealAnimation delay={0.1}>
                <BadgePrimary>Our Mission &amp; Vision</BadgePrimary>
              </RevealAnimation>

              <div className="space-y-3">
                <TextReveal delay={0.2}>
                  <h2>Empowering every HR team &amp; every worker</h2>
                </TextReveal>
                <TextReveal delay={0.3}>
                  <p className="text-background-14/65">
                    From corporate headquarters to factory shop floors, we believe HR software
                    should eliminate compliance anxiety and elevate employee trust.
                  </p>
                </TextReveal>
              </div>
            </div>

            <RevealAnimation
              asChild={false}
              delay={0.3}
              offset={50}
              className="col-span-12 space-y-2 md:col-span-3"
            >
              <h3>Vision</h3>
              <p className="text-background-14/65">
                To be the unified operating system for workforce operations, statutory payroll, and
                people growth across India and emerging enterprises.
              </p>
            </RevealAnimation>

            <RevealAnimation
              asChild={false}
              delay={0.4}
              direction="right"
              offset={50}
              className="col-span-12 space-y-2 md:col-span-3"
            >
              <h3>Mission</h3>
              <p className="text-background-14/65">
                Deliver bank-grade, multi-tenant HR technology that goes live in days — uniting
                biometrics, compliance, WhatsApp ESS, and modular enterprise add-ons.
              </p>
            </RevealAnimation>
          </div>

          <RevealAnimation delay={0.3} offset={80}>
            <figure className="max-h-[650px] overflow-hidden rounded-[20px] border border-slate-200 bg-slate-50 shadow-sm">
              <Image
                src={missionImg}
                alt="MasterHRMS real company setup and workspace configuration"
                className="size-full object-cover object-top"
              />
            </figure>
          </RevealAnimation>
        </div>
      </div>
    </section>
  );
};

export default OurMission;
