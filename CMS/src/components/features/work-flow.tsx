import workflowImg from '@/public/images/product/mobile-ess-modules.png';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import Image from 'next/image';
import Link from 'next/link';

const listItemClass =
  "relative pl-4 text-tagline-2 text-secondary/70 before:absolute before:left-0 before:top-1/2 before:size-1.5 before:-translate-y-1/2 before:rounded-full before:bg-secondary/60 before:content-['']";

const workflowCards = [
  {
    title: 'For HR & Talent Teams',
    titleClassName: 'text-heading-5 text-secondary/85',
    items: [
      'Multi-branch Org Tree, 5-step employee onboarding & digital contracts',
      'End-to-end ATS pipeline, Pre-boarding KYC/BGV & 360° Appraisal Cycles',
      'POSH/ICC governance, eNPS Engagement, Succession Matrix & Exit 2.0',
    ],
  },
  {
    title: 'For Payroll & Finance Teams',
    titleClassName: 'text-heading-4 text-secondary/85',
    items: [
      'Attendance-linked monthly pay runs, overtime, LOP & arrears automation',
      'India Statutory Compliance: EPF ECR, ESIC, PT, LWF, TDS Form 24Q & Form 16',
      'One-click TallyPrime XML vouchers, Bank H2H payouts & EWA recovery',
    ],
  },
];

const WorkFlow = () => {
  return (
    <section className="overflow-hidden pt-20 pb-20 md:pt-25 md:pb-25 lg:pt-39 lg:pb-39">
      <div className="main-container space-y-10 md:space-y-14">
        <div className="space-y-3 text-center md:pb-4">
          <div className="space-y-2 text-center md:space-y-3">
            <TextReveal delay={0.1}>
              <h2>Purpose-built workflows for every department</h2>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-secondary/60 mx-auto max-w-[600px]">
                Whether you manage hybrid engineers, hospital wards, retail stores, or multi-plant
                shop floors, MasterHRMS adapts without workarounds.
              </p>
            </TextReveal>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <div className="space-y-8">
            {workflowCards.map((card, index) => (
              <RevealAnimation
                asChild={false}
                key={card.title}
                delay={0.1 + index * 0.1}
                className="border-stroke-1 bg-accent space-y-7 rounded-xl border-8 p-7 text-left lg:p-10.5"
              >
                <TextReveal delay={0.1}>
                  <h3 className={card.titleClassName}>{card.title}</h3>
                </TextReveal>
                <RevealAnimation asChild={false} delay={0.2}>
                  <ul className="space-y-2">
                    {card.items.map((item) => (
                      <li key={item} className={listItemClass}>
                        {item}
                      </li>
                    ))}
                  </ul>
                </RevealAnimation>
              </RevealAnimation>
            ))}
          </div>

          <RevealAnimation
            asChild={false}
            delay={0.3}
            className="border-stroke-1 bg-accent space-y-7 rounded-xl border-8 p-7 text-left lg:p-10.5"
          >
            <TextReveal delay={0.1}>
              <h3 className="text-heading-4 text-secondary/85">For Plant Ops &amp; Frontline Teams</h3>
            </TextReveal>
            <RevealAnimation delay={0.2}>
              <ul className="space-y-2">
                <li className={listItemClass}>
                  ZKTeco/eSSL biometric sync, tablet face-match kiosks &amp; GPS geo-fencing
                </li>
                <li className={listItemClass}>
                  Contract Labour (CLRA) registers, Visitor Gate Pass, Canteen &amp; PPE tracking
                </li>
                <li className={listItemClass}>
                  WhatsApp Self-Service Bot &amp; 6-Indian-language Vernacular Worker Mode
                </li>
                <li className="mt-4 max-h-[250px] overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  <Image
                    src={workflowImg}
                    alt="MasterHRMS Mobile Employee Self-Service Workflows"
                    className="size-full object-cover object-top"
                  />
                </li>
              </ul>
            </RevealAnimation>
          </RevealAnimation>
        </div>

        <RevealAnimation delay={0.4} asChild={false} className="flex flex-wrap items-center justify-center gap-4">
          <Link href="/book-demo">
            <ButtonWhite
              className="w-full md:w-auto"
              textClassName="text-center text-nowrap max-sm:flex-1 max-sm:pr-8!"
            >
              Book a guided walkthrough
            </ButtonWhite>
          </Link>
          <Link href="/enterprise-addons">
            <ButtonWhite
              className="w-full md:w-auto"
              textClassName="text-center text-nowrap max-sm:flex-1 max-sm:pr-8!"
            >
              Explore Enterprise Add-ons
            </ButtonWhite>
          </Link>
        </RevealAnimation>
      </div>
    </section>
  );
};

export default WorkFlow;
