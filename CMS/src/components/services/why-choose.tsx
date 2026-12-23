import avatarImgOne from '@/public/images/product/onboarding-company-setup.png';
import avatarImgTwo from '@/public/images/product/mobile-core-tabs.png';
import avatarImgThree from '@/public/images/product/enterprise-auth-portal.png';
import featureImg from '@/public/images/product/mobile-ess-modules.png';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import Image from 'next/image';
import Link from 'next/link';

const WhyChoose = () => {
  return (
    <section className="pt-20 md:pt-25 lg:pt-39">
      <div className="main-container space-y-10 md:space-y-14">
        <TextReveal delay={0.1}>
          <h2 className="text-center">Why roll out with MasterHRMS specialists?</h2>
        </TextReveal>

        <RevealAnimation
          asChild={false}
          delay={0.2}
          className="relative grid w-full grid-cols-1 gap-8 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-2 md:p-8 lg:grid-cols-4"
        >
          <RevealAnimation delay={0.2} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <figure className="h-full">
              <Image
                src={avatarImgOne}
                alt="MasterHRMS Company Setup Workspace"
                className="size-full object-cover object-top"
              />
            </figure>
          </RevealAnimation>

          <RevealAnimation delay={0.3} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <figure className="h-full">
              <Image
                src={avatarImgTwo}
                alt="MasterHRMS Mobile Core Workforce App"
                className="size-full object-cover object-top"
              />
            </figure>
          </RevealAnimation>

          <RevealAnimation
            asChild={false}
            delay={0.4}
            className="flex flex-col justify-end rounded-xl border border-slate-200 bg-white p-6"
          >
            <TextReveal delay={0.2}>
              <h3 className="text-heading-5 text-secondary/90">
                Zero-downtime migration from Excel, Keka, or greytHR
              </h3>
            </TextReveal>
          </RevealAnimation>

          <RevealAnimation
            asChild={false}
            delay={0.5}
            className="flex flex-col justify-end rounded-xl border border-slate-200 bg-white p-6"
          >
            <TextReveal delay={0.3}>
              <h3 className="text-heading-5 text-secondary/90">
                Parallel payroll dry-run validating PF, ESIC, PT &amp; TDS
              </h3>
            </TextReveal>
          </RevealAnimation>

          <RevealAnimation
            asChild={false}
            delay={0.2}
            className="flex flex-col justify-end rounded-xl border border-slate-200 bg-white p-6"
          >
            <TextReveal delay={0.4}>
              <h3 className="text-heading-5 text-secondary/90">
                On-site &amp; remote ZKTeco / eSSL biometric synchronization
              </h3>
            </TextReveal>
          </RevealAnimation>

          <RevealAnimation
            asChild={false}
            delay={0.3}
            className="flex flex-col justify-end rounded-xl border border-slate-200 bg-white p-6"
          >
            <TextReveal delay={0.5}>
              <h3 className="text-heading-5 text-secondary/90">
                Role-based HR, Manager &amp; Shop-Floor adoption training
              </h3>
            </TextReveal>
          </RevealAnimation>

          <RevealAnimation delay={0.4} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <figure className="h-full">
              <Image
                src={featureImg}
                alt="MasterHRMS Mobile Employee Self-Service"
                className="size-full object-cover object-top"
              />
            </figure>
          </RevealAnimation>

          <RevealAnimation delay={0.5} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <figure className="h-full">
              <Image
                src={avatarImgThree}
                alt="MasterHRMS Enterprise Workspace Sign-in"
                className="size-full object-cover object-top"
              />
            </figure>
          </RevealAnimation>
        </RevealAnimation>

        <RevealAnimation delay={0.1} asChild={false} className="flex justify-center">
          <Link href="/book-demo">
            <ButtonWhite
              className="mx-auto w-[80%]! md:w-fit!"
              textClassName="text-center text-nowrap max-sm:flex-1 max-sm:pr-8!"
            >
              Schedule your rollout call
            </ButtonWhite>
          </Link>
        </RevealAnimation>
      </div>
    </section>
  );
};

export default WhyChoose;
