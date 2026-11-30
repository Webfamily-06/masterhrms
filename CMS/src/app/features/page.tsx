import FeaturesSection from '@/src/components/features/features';
import WorkFlow from '@/src/components/features/work-flow';
import Testimonial from '@/src/components/home/testimonial';
import CTA from '@/src/components/shared/cta';
import { generateMetadata } from '@/src/utils/generateMetaData';
import { Metadata } from 'next';

export const metadata: Metadata = {
  ...generateMetadata(
    'Features & Capabilities — MasterHRMS',
    'Explore all MasterHRMS capabilities: Core HR, India Statutory Payroll, Biometric & Smart Attendance, ATS & Preboarding, 360° Appraisals, WhatsApp ESS, and Enterprise Add-ons.',
    'https://www.masterhrms.com/features'
  ),
};

const FeaturesPage = () => {
  return (
    <>
      <div className="pt-20">
        <FeaturesSection />
      </div>
      <WorkFlow />
      <Testimonial />
      <CTA />
    </>
  );
};

export default FeaturesPage;
