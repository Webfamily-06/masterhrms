import RevealAnimation from '@/src/components/animation/reveal-animation';

const ECOSYSTEM_BADGES = [
  'India 4 Labour Codes',
  'EPFO & ESIC Ready',
  'ZKTeco & eSSL Biometrics',
  'TallyPrime XML Bridge',
  'Bank H2H Payouts',
  'WhatsApp ESS Bot',
  '6-Language Vernacular Mode',
  'India DPDP Act 2023',
  'SAML 2.0 SSO & 2FA',
  '99.9% Enterprise SLA',
];

const AboutClients = () => {
  return (
    <section className="pt-16 md:pt-20 lg:pt-24">
      <RevealAnimation
        asChild={false}
        delay={0.1}
        offset={40}
        className="main-container space-y-6"
      >
        <p className="text-tagline-3 text-secondary/60 text-center font-medium uppercase tracking-wider">
          Engineered for India Statutory Compliance, Biometric Hardware &amp; Enterprise Security
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {ECOSYSTEM_BADGES.map((badge) => (
            <span
              key={badge}
              className="border-stroke-1 text-tagline-2 text-secondary/80 rounded-full border bg-white px-4 py-2 font-medium"
            >
              {badge}
            </span>
          ))}
        </div>
      </RevealAnimation>
    </section>
  );
};

export default AboutClients;
