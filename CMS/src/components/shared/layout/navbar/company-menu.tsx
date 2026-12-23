'use client';

import whatsNewImage from '@/public/images/product/enterprise-auth-portal.png';
import {
  AboutIcon,
  AffiliateProgramIcon,
  CareerIcon,
  ContactIcon,
  ProcessICon,
  ServiceIcon,
  WhyChooseUsIcon,
} from '@/src/components/shared/icon/menu-icon';
import {
  CompanyMenuLink,
  type CompanyMenuLinkProps,
} from '@/src/components/shared/layout/navbar/company-menu-link';
import { cn } from '@/src/utils/cn';
import Image from 'next/image';
import Link from 'next/link';

const MENU_COMPANY_ID = 'company-mega-menu-v2';

type CompanyLink = Omit<CompanyMenuLinkProps, 'onClose'>;

const aboutLinks: CompanyLink[] = [
  {
    title: 'About Us',
    description: 'Our mission, architecture & India-first HR focus',
    href: '/about',
    icon: AboutIcon,
  },
  {
    title: 'Why MasterHRMS',
    description: 'All-in-one HRMS + Payroll + Enterprise Add-ons',
    href: '/why-masterhrms',
    icon: WhyChooseUsIcon,
  },
  {
    title: 'Implementation Services',
    description: 'Migration, biometric rollout & statutory setup',
    href: '/services',
    icon: ServiceIcon,
  },
  {
    title: 'Implementation Process',
    description: '4-stage zero-downtime enterprise onboarding',
    href: '/process',
    icon: ProcessICon,
  },
];

const connectLinks: CompanyLink[] = [
  {
    title: 'Careers',
    description: 'Explore open roles & join our engineering team',
    href: '/careers',
    icon: CareerIcon,
  },
  {
    title: 'Partner & CA Program',
    description: 'Reseller, payroll consultant & SI partnerships',
    href: '/partners',
    icon: AffiliateProgramIcon,
  },
  {
    title: 'Contact Sales & Support',
    description: 'Talk to our HR & Payroll specialists',
    href: '/contact',
    icon: ContactIcon,
  },
];

interface CompanyMenuProps {
  menuDropdownId: string | null;
  setMenuDropdownId: (id: string | null) => void;
}

export const CompanyMenu = ({ menuDropdownId, setMenuDropdownId }: CompanyMenuProps) => {
  const handleClose = () => setMenuDropdownId(null);
  const isOpen = menuDropdownId === MENU_COMPANY_ID;

  return (
    <div>
      <div className="dropdown-menu-bridge pointer-events-none fixed top-full left-1/2 z-40 h-3 w-full -translate-x-1/2 bg-transparent transition-opacity duration-700 ease-out lg:w-[960px]" />
      <div
        id={MENU_COMPANY_ID}
        className={cn(
          'dropdown-menu border-stroke-1 fixed top-full left-1/2 z-50 mt-2 flex w-full -translate-x-1/2 items-start gap-y-6 rounded-[20px] border bg-white p-4 transition-all duration-700 ease-out md:gap-x-6 lg:w-[960px]',
          isOpen && 'active'
        )}
      >
        <div className="flex-1 space-y-2">
          <p className="text-tagline-2 text-secondary/60 px-3 pt-1 font-medium">About MasterHRMS</p>
          <ul className="space-y-1">
            {aboutLinks.map((link) => (
              <CompanyMenuLink key={link.href} {...link} onClose={handleClose} />
            ))}
          </ul>
        </div>
        <div className="flex-1 space-y-2">
          <p className="text-tagline-2 text-secondary/60 px-3 pt-1 font-medium">Connect &amp; Growth</p>
          <ul className="space-y-1">
            {connectLinks.map((link) => (
              <CompanyMenuLink key={link.href} {...link} onClose={handleClose} />
            ))}
          </ul>
        </div>
        <div className="w-full flex-1 space-y-3">
          <p className="text-tagline-2 text-secondary/60 pt-1 font-medium">What&apos;s New</p>
          <Link href="/changelog" onClick={handleClose} className="block">
            <article className="group border-stroke-1 space-y-3 rounded-2xl border bg-white p-3">
              <figure className="relative h-[135px] w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                <Image
                  src={whatsNewImage}
                  alt="MasterHRMS Enterprise Workspace Changelog"
                  fill
                  className="rounded-lg object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                  sizes="320px"
                />
              </figure>
              <div className="space-y-1">
                <p className="text-tagline-1 text-secondary font-medium">MasterHRMS Changelog</p>
                <p className="text-tagline-2 text-secondary/70 font-normal">
                  India 4 Labour Codes, Enterprise Power Add-ons, WhatsApp ESS &amp; Plant Ops.
                </p>
              </div>
            </article>
          </Link>
        </div>
      </div>
    </div>
  );
};
