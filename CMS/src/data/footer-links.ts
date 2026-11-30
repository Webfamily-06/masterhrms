export interface FooterLinkItem {
  label: string;
  href: string;
}

export interface FooterLinkColumn {
  title: string;
  links: FooterLinkItem[];
}

export const footerNavColumns: FooterLinkColumn[] = [
  {
    title: 'Product',
    links: [
      { label: 'Core HR', href: '/modules/core-hr' },
      { label: 'Payroll & Compliance', href: '/modules/payroll-compliance' },
      { label: 'Attendance & Biometric', href: '/modules/attendance-biometric' },
      { label: 'Recruitment & ATS', href: '/modules/recruitment-onboarding' },
      { label: 'Enterprise Add-ons', href: '/enterprise-addons' },
      { label: 'Integrations', href: '/ecosystem' },
      { label: 'Pricing', href: '/pricing' },
    ],
  },
  {
    title: 'Industries',
    links: [
      { label: 'IT & Software', href: '/industries/it-software' },
      { label: 'Manufacturing & Plants', href: '/industries/manufacturing' },
      { label: 'Retail & Multi-Outlet', href: '/industries/retail-multi-outlet' },
      { label: 'Healthcare & Hospitals', href: '/industries/healthcare' },
      { label: 'Staffing & CLRA', href: '/industries/staffing-contract-labour' },
      { label: 'BFSI & Fintech', href: '/industries/bfsi-fintech' },
      { label: 'All 10 Industries', href: '/industries' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'HR & Payroll Blog', href: '/blog' },
      { label: 'Resources & Guides', href: '/resources' },
      { label: 'Customer Stories', href: '/customer-stories' },
      { label: 'CTC Salary Calculator', href: '/tools/ctc-payroll-calculator' },
      { label: 'PF, ESI & Gratuity Calc', href: '/tools/pf-esi-gratuity-calculator' },
      { label: 'Documentation & API', href: '/docs' },
      { label: 'Help Center & FAQ', href: '/faq' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About Us', href: '/about' },
      { label: 'Why MasterHRMS', href: '/why-masterhrms' },
      { label: 'Implementation Services', href: '/services' },
      { label: 'Partner & CA Program', href: '/partners' },
      { label: 'Careers', href: '/careers' },
      { label: 'Contact & Book Demo', href: '/book-demo' },
    ],
  },
  {
    title: 'Legal & Trust',
    links: [
      { label: 'Privacy Policy', href: '/legal/privacy-policy' },
      { label: 'Terms of Service', href: '/legal/terms-of-service' },
      { label: 'Refund Policy', href: '/legal/refund-policy' },
      { label: 'Cookie Policy', href: '/legal/cookie-policy' },
      { label: 'DPA & SLA', href: '/legal/dpa' },
      { label: 'GDPR & India DPDP', href: '/legal/gdpr-dpdp' },
      { label: 'Security & Trust Center', href: '/security' },
    ],
  },
];

export interface FooterSocialLink {
  label: string;
  href: string;
  icon: string;
}

export const footerSocialLinks: FooterSocialLink[] = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com', icon: '/images/icons/linkedin-dark.svg' },
  { label: 'YouTube', href: 'https://www.youtube.com', icon: '/images/icons/youtube-dark.svg' },
  { label: 'Instagram', href: 'https://www.instagram.com', icon: '/images/icons/instagram-dark.svg' },
  { label: 'Facebook', href: 'https://www.facebook.com', icon: '/images/icons/facebook-dark.svg' },
];
