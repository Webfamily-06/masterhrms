import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import Link from 'next/link';

const ServicesHero = () => {
  return (
    <section className="overflow-hidden pt-[175px]">
      <div className="main-container">
        <div className="space-y-10 md:space-y-14">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Implementation &amp; HR Services</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                Enterprise rollout, migration &amp; statutory payroll onboarding
              </h1>
            </TextReveal>

            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-secondary/65 mx-auto max-w-[600px]">
                From legacy spreadsheet migration and ZKTeco/eSSL biometric setup to parallel India
                payroll verification and TallyPrime integration — our specialists guarantee a
                zero-disruption go-live.
              </p>
            </TextReveal>
          </div>

          <RevealAnimation delay={0.3} asChild={false} className="flex items-center justify-center">
            <Link href="/book-demo">
              <ButtonWhite
                className="w-full md:w-auto"
                textClassName="text-center text-nowrap max-sm:flex-1 max-sm:pr-8!"
              >
                Talk to our HR implementation team
              </ButtonWhite>
            </Link>
          </RevealAnimation>
        </div>
      </div>
    </section>
  );
};

export default ServicesHero;
