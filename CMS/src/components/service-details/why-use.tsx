import RevealAnimation from '@/src/components/animation/reveal-animation';

const WhyUse = () => {
  return (
    <div className="space-y-6">
      <RevealAnimation delay={0.1}>
        <h2 className="text-heading-4 text-secondary">
          Why partner with MasterHRMS implementation engineers?
        </h2>
      </RevealAnimation>
      <RevealAnimation delay={0.2}>
        <p className="text-tagline-1 text-secondary/70">
          Every enterprise deployment follows a structured 4-stage rollout — covering clean data
          validation, RBAC role mapping, biometric connectivity, and parallel statutory payroll
          verification — so HR and Finance teams go live with 100% confidence.
        </p>
      </RevealAnimation>
      <RevealAnimation delay={0.25}>
        <h3 className="text-heading-5 text-secondary pt-2">Deliverables &amp; Outcomes</h3>
        <ul className="text-tagline-2 text-secondary/75 mt-3 list-disc space-y-2 pl-5">
          <li>Validated Employee Master, branch org tree, and salary component structures</li>
          <li>Verified EPF ECR, ESIC, PT, LWF, TDS, and Labour Code registers before payday</li>
          <li>Live ZKTeco/eSSL biometric sync, shift rosters, and Leave Sandwich Rule policies</li>
          <li>Hands-on training for HR Admins, Payroll Officers, Managers, and Employee ESS</li>
        </ul>
      </RevealAnimation>
    </div>
  );
};

export default WhyUse;
