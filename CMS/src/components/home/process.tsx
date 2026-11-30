import processCardOneImg from '@/public/images/ns-img-1.png';
import processCardOneOverlay from '@/public/images/ns-img-12.svg';
import processCardTwoOverlay from '@/public/images/ns-img-13.png';
import processCardThreeOverlay from '@/public/images/ns-img-14.svg';
import processCardFourOverlay from '@/public/images/ns-img-15.svg';
import processCardFourImg from '@/public/images/ns-img-16.jpg';
import processCardThreeImg from '@/public/images/ns-img-17.jpg';
import processCardTwoImg from '@/public/images/ns-img-18.jpg';
import {
  CardRevealWithProcess,
  CardsWrapper,
  ProcessCard,
  ProcessContent,
  ProcessImg,
  ProcessImgWrapper,
  ProcessStep,
  ProcessTimeline,
} from '@/src/components/animation/card-reveal-with-process';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import { StaticImageData } from 'next/image';
import Link from 'next/link';

type ProcessCardData = {
  image: StaticImageData | string;
  imageAlt: string;
  overlay: StaticImageData | string;
  overlayAlt: string;
  title: string;
  description: string;
  details: { title: string; description: string }[];
};

const processCards: ProcessCardData[] = [
  {
    image: processCardOneImg,
    imageAlt: 'Workspace and Org Setup',
    overlay: processCardOneOverlay,
    overlayAlt: 'Workspace setup overlay',
    title: 'Configure Workspace & Org Tree',
    description:
      'Launch your branded subdomain with branches, departments, designations, RBAC roles, and India statutory templates pre-seeded.',
    details: [
      {
        title: 'Multi-Branch & Policy Templates',
        description: 'Configure shift rosters, leave Sandwich Rules, and holiday calendars in minutes.',
      },
      {
        title: 'Granular Workspace RBAC',
        description: 'Separate Super Admin, Workspace Admin, HR Manager, and Employee Self-Service access.',
      },
    ],
  },
  {
    image: processCardTwoImg,
    imageAlt: 'Data Migration and Biometric Sync',
    overlay: processCardTwoOverlay,
    overlayAlt: 'Biometric sync overlay',
    title: 'Import Employees & Sync Biometrics',
    description:
      'Bulk-import employee master records, salary structures, and leave balances while connecting ZKTeco/eSSL terminals.',
    details: [
      {
        title: 'Validated Bulk Import',
        description: 'Auto-provision employee logins, strong credentials, and KYC documents cleanly.',
      },
      {
        title: 'Biometric & Geo-Fence Ready',
        description: 'Link plant biometrics via Device Manager or activate mobile selfie & kiosk punches.',
      },
    ],
  },
  {
    image: processCardThreeImg,
    imageAlt: 'Parallel Payroll Verification',
    overlay: processCardThreeOverlay,
    overlayAlt: 'Payroll verification overlay',
    title: 'Verify Parallel Payroll & Compliance',
    description:
      'Run a dry-run payroll comparing EPF, ESIC, PT, TDS, overtime, and LOP outputs line-by-line before payday.',
    details: [
      {
        title: 'India Statutory Accuracy',
        description: 'Validate ECR, ESIC, Form 24Q, Old vs New Tax Regime, and Labour Code registers.',
      },
      {
        title: 'Bank H2H & TallyPrime XML',
        description: 'Verify salary transfer sheets and automated accounting voucher exports.',
      },
    ],
  },
  {
    image: processCardFourImg,
    imageAlt: 'Enterprise Rollout and Add-ons',
    overlay: processCardFourOverlay,
    overlayAlt: 'Scale add-ons overlay',
    title: 'Go Live & Activate Enterprise Add-ons',
    description:
      'Roll out Employee Self-Service, WhatsApp Bot, and 6-language Worker Mode — expanding with modular add-ons as you grow.',
    details: [
      {
        title: 'Instant ESS & WhatsApp Adoption',
        description: 'Employees download payslips, apply leave, and chat without heavy training.',
      },
      {
        title: 'Modular Enterprise Growth',
        description: 'Activate Appraisals, CLRA, POSH, EWA, Plant Ops, or People AI anytime.',
      },
    ],
  },
];

const Process = () => {
  return (
    <section className="pt-20 md:pt-25 lg:pt-39">
      <div className="main-container">
        <div className="space-y-10 lg:space-y-18">
          <div className="flex w-auto flex-col items-center justify-center gap-x-18 md:mx-auto md:w-[500px] lg:w-auto lg:flex-row">
            <div className="space-y-5 text-center lg:w-1/2 lg:text-left">
              <RevealAnimation delay={0.1}>
                <BadgePrimary>Implementation</BadgePrimary>
              </RevealAnimation>
              <TextReveal delay={0.2}>
                <h2>From spreadsheets to live payroll — in 4 guided steps</h2>
              </TextReveal>
            </div>
            <div className="space-y-8 text-center lg:w-1/2 lg:text-left">
              <TextReveal delay={0.3}>
                <p className="text-background-14/65">
                  Go live in days, not months, with zero-downtime data migration, parallel payroll
                  verification, and dedicated HR implementation engineers.
                </p>
              </TextReveal>
              <RevealAnimation delay={0.4} className="inline-block w-full md:w-auto">
                <Link href="/process">
                  <ButtonWhite className="mx-auto w-[80%]! md:w-fit!">
                    See implementation process
                  </ButtonWhite>
                </Link>
              </RevealAnimation>
            </div>
          </div>

          <RevealAnimation delay={0.5}>
            <CardRevealWithProcess cardCount={processCards.length}>
              <ProcessTimeline className="flex w-full flex-row items-center justify-center md:hidden">
                {processCards.map((card, index) => (
                  <ProcessStep
                    key={card.title}
                    index={index}
                    label={String(index + 1).padStart(2, '0')}
                  />
                ))}
              </ProcessTimeline>

              <CardsWrapper>
                {processCards.map((card, index) => (
                  <ProcessCard key={card.title} index={index}>
                    <ProcessImgWrapper>
                      <ProcessImg
                        index={index}
                        image={card.image}
                        imageAlt={card.imageAlt}
                        overlay={card.overlay}
                        overlayAlt={card.overlayAlt}
                      />
                    </ProcessImgWrapper>
                    <ProcessContent
                      index={index}
                      title={card.title}
                      description={card.description}
                      details={card.details}
                    />
                  </ProcessCard>
                ))}
              </CardsWrapper>

              <ProcessTimeline className="hidden w-[5%] flex-col items-center justify-center md:flex">
                {processCards.map((card, index) => (
                  <ProcessStep
                    key={card.title}
                    index={index}
                    label={String(index + 1).padStart(2, '0')}
                  />
                ))}
              </ProcessTimeline>
            </CardRevealWithProcess>
          </RevealAnimation>
        </div>
      </div>
    </section>
  );
};

export default Process;
