'use client';

import newArrowWhite from '@/public/images/icons/new-arrow-white.svg';
import platformCardOne from '@/public/images/product/onboarding-company-setup.png';
import {
  AnalyticsIconV2,
  DownloadIcon,
  FeatureIcon,
  IntegrationIconV2,
  PricingIcon,
  ProcessICon,
  SecurityIcon,
  ServiceIcon,
  TeamIcon,
  UseCaseIcon,
  WhitePaperIconV2,
} from '@/src/components/shared/icon/menu-icon';
import { InnerPagesMenuLink } from '@/src/components/shared/layout/navbar/inner-pages-menu-link';
import { cn } from '@/src/utils/cn';
import Image from 'next/image';
import Link from 'next/link';
import type { ComponentType } from 'react';

const MENU_PRODUCT_ID = 'product-mega-menu-v2';

type NavLinkItem = {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
};

const coreSuiteLinks: NavLinkItem[] = [
  { label: 'Core HR & Org Structure', href: '/modules/core-hr', icon: TeamIcon },
  { label: 'Payroll & India Compliance', href: '/modules/payroll-compliance', icon: PricingIcon },
  { label: 'Attendance & Biometric Sync', href: '/modules/attendance-biometric', icon: ProcessICon },
  { label: 'Leave & Sandwich Rules', href: '/modules/leave-management', icon: UseCaseIcon },
  { label: 'Recruitment, ATS & Preboarding', href: '/modules/recruitment-onboarding', icon: ServiceIcon },
  { label: 'Performance, Appraisals & OKRs', href: '/modules/performance-okrs', icon: AnalyticsIconV2 },
];

const intelligenceLinks: NavLinkItem[] = [
  { label: 'Employee Self-Service & ESS', href: '/modules/employee-self-service', icon: TeamIcon },
  { label: 'People Analytics & AI Copilot', href: '/modules/people-analytics-ai', icon: AnalyticsIconV2 },
  { label: 'Enterprise Add-ons', href: '/enterprise-addons', icon: FeatureIcon },
  { label: 'Full Feature Matrix', href: '/features', icon: WhitePaperIconV2 },
];

const ecosystemLinks: NavLinkItem[] = [
  { label: 'Product Overview', href: '/product', icon: FeatureIcon },
  { label: 'Integrations & Webhooks', href: '/ecosystem', icon: IntegrationIconV2 },
  { label: 'Biometric App & Downloads', href: '/downloads', icon: DownloadIcon },
  { label: 'Security & Trust Center', href: '/security', icon: SecurityIcon },
];

interface ProductMenuProps {
  menuDropdownId: string | null;
  setMenuDropdownId: (id: string | null) => void;
}

export const ProductMenu = ({ menuDropdownId, setMenuDropdownId }: ProductMenuProps) => {
  const handleClose = () => setMenuDropdownId(null);
  const isOpen = menuDropdownId === MENU_PRODUCT_ID;

  return (
    <div>
      <div className="dropdown-menu-bridge pointer-events-none fixed top-full left-1/2 z-40 h-3 w-full -translate-x-1/2 bg-transparent transition-opacity duration-700 ease-out lg:w-[1220px]" />
      <div
        id={MENU_PRODUCT_ID}
        className={cn(
          'dropdown-menu border-stroke-1 fixed top-full left-1/2 z-50 mt-2 w-full -translate-x-1/2 rounded-[20px] border bg-white p-4 transition-all duration-700 ease-out lg:w-[1220px]',
          isOpen && 'active'
        )}
      >
        <div className="grid grid-cols-12 items-start gap-y-6 md:gap-x-5">
          <div className="col-span-12 lg:col-span-3">
            <p className="text-tagline-2 text-secondary/60 px-3 pt-2 pb-1 font-medium">Core HRMS Suite</p>
            <ul>
              {coreSuiteLinks.map((link) => (
                <InnerPagesMenuLink key={link.href} {...link} onClose={handleClose} />
              ))}
            </ul>
          </div>

          <div className="col-span-12 lg:col-span-3">
            <p className="text-tagline-2 text-secondary/60 px-3 pt-2 pb-1 font-medium">Employee &amp; Intelligence</p>
            <ul>
              {intelligenceLinks.map((link) => (
                <InnerPagesMenuLink key={link.href} {...link} onClose={handleClose} />
              ))}
            </ul>
          </div>

          <div className="col-span-12 lg:col-span-3">
            <p className="text-tagline-2 text-secondary/60 px-3 pt-2 pb-1 font-medium">Ecosystem &amp; Platform</p>
            <ul>
              {ecosystemLinks.map((link) => (
                <InnerPagesMenuLink key={link.href} {...link} onClose={handleClose} />
              ))}
            </ul>
          </div>

          <div className="col-span-12 lg:col-span-3">
            <Link href="/enterprise-addons" onClick={handleClose} className="block">
              <article className="group border-stroke-1 space-y-3 rounded-2xl border p-3">
                <figure className="relative h-[135px] overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  <Image
                    src={platformCardOne}
                    alt="MasterHRMS Enterprise Onboarding & Add-ons"
                    fill
                    className="rounded-lg object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                    sizes="280px"
                  />
                </figure>
                <div className="space-y-4">
                  <div>
                    <p className="text-heading-6 text-secondary font-normal">Enterprise Add-ons</p>
                    <p className="text-tagline-2 text-secondary/60 mt-1 font-normal">
                      WhatsApp ESS, Plant Ops, CLRA, POSH, EWA, Appraisals &amp; People AI.
                    </p>
                  </div>
                  <span className="bg-secondary group-hover:bg-primary-500 ring-background-12 relative flex h-9.5 w-16 items-center justify-center overflow-hidden rounded-full px-5 py-2 ring-[6px] transition-all duration-500 ease-in-out">
                    <span className="relative flex size-6 items-center justify-center overflow-hidden">
                      <Image
                        src={newArrowWhite}
                        alt=""
                        width={24}
                        height={24}
                        className="absolute inset-0 size-full -translate-x-6 object-cover transition-transform duration-400 ease-in-out group-hover:translate-x-1"
                      />
                      <Image
                        src={newArrowWhite}
                        alt=""
                        width={24}
                        height={24}
                        className="size-full object-cover transition-transform duration-400 ease-in-out group-hover:translate-x-6"
                      />
                    </span>
                  </span>
                </div>
              </article>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
