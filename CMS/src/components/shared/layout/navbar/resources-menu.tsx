'use client';

import newArrowWhite from '@/public/images/icons/new-arrow-white.svg';
import whatsNewImage from '@/public/images/product/mobile-ess-modules.png';
import {
  AnalyticsIconV2,
  BlogIcon,
  CaseStudyICon,
  IntegrationIconV2,
  PricingIcon,
  SecurityIcon,
  SupportIconV2,
  WhitePaperIconV2,
  WhyChooseUsIcon,
} from '@/src/components/shared/icon/menu-icon';
import { InnerPagesMenuLink } from '@/src/components/shared/layout/navbar/inner-pages-menu-link';
import { cn } from '@/src/utils/cn';
import Image from 'next/image';
import Link from 'next/link';
import type { ComponentType } from 'react';

const MENU_RESOURCES_ID = 'resources-mega-menu-v2';

type NavLinkItem = {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
};

const learnLinks: NavLinkItem[] = [
  { label: 'Resources & Playbooks Hub', href: '/resources', icon: WhitePaperIconV2 },
  { label: 'HR & Payroll Blog', href: '/blog', icon: BlogIcon },
  { label: 'Customer Case Studies', href: '/customer-stories', icon: CaseStudyICon },
  { label: 'Frequently Asked Questions', href: '/faq', icon: SupportIconV2 },
];

const toolsLinks: NavLinkItem[] = [
  { label: 'CTC & In-Hand Salary Calc', href: '/tools/ctc-payroll-calculator', icon: PricingIcon },
  { label: 'PF, ESI & Gratuity Calc', href: '/tools/pf-esi-gratuity-calculator', icon: AnalyticsIconV2 },
  { label: 'Compare vs Keka & greytHR', href: '/compare/keka', icon: WhyChooseUsIcon },
  { label: 'Verify Certificate Portal', href: '/verify-certificate', icon: SecurityIcon },
];

const technicalLinks: NavLinkItem[] = [
  { label: 'Product Documentation', href: '/docs', icon: WhitePaperIconV2 },
  { label: 'Developer API & Webhooks', href: '/developer', icon: IntegrationIconV2 },
  { label: 'Help Center', href: '/help-center', icon: SupportIconV2 },
];

interface ResourcesMenuProps {
  menuDropdownId: string | null;
  setMenuDropdownId: (id: string | null) => void;
}

export const ResourcesMenu = ({ menuDropdownId, setMenuDropdownId }: ResourcesMenuProps) => {
  const handleClose = () => setMenuDropdownId(null);
  const isOpen = menuDropdownId === MENU_RESOURCES_ID;

  return (
    <div>
      <div className="dropdown-menu-bridge pointer-events-none fixed top-full left-1/2 z-40 h-3 w-full -translate-x-1/2 bg-transparent transition-opacity duration-700 ease-out lg:w-[1160px]" />
      <div
        id={MENU_RESOURCES_ID}
        className={cn(
          'dropdown-menu border-stroke-1 fixed top-full left-1/2 z-50 mt-2 w-full -translate-x-1/2 rounded-[20px] border bg-white p-4 transition-all duration-700 ease-out lg:w-[1160px]',
          isOpen && 'active'
        )}
      >
        <div className="grid grid-cols-12 items-start gap-y-6 md:gap-x-5">
          <div className="col-span-12 lg:col-span-3">
            <p className="text-tagline-2 text-secondary/60 px-3 pt-2 pb-1 font-medium">Learn &amp; Guides</p>
            <ul>
              {learnLinks.map((link) => (
                <InnerPagesMenuLink key={link.href} {...link} onClose={handleClose} />
              ))}
            </ul>
          </div>

          <div className="col-span-12 lg:col-span-3">
            <p className="text-tagline-2 text-secondary/60 px-3 pt-2 pb-1 font-medium">Tools &amp; Comparisons</p>
            <ul>
              {toolsLinks.map((link) => (
                <InnerPagesMenuLink key={link.href} {...link} onClose={handleClose} />
              ))}
            </ul>
          </div>

          <div className="col-span-12 lg:col-span-3">
            <p className="text-tagline-2 text-secondary/60 px-3 pt-2 pb-1 font-medium">Technical &amp; Support</p>
            <ul>
              {technicalLinks.map((link) => (
                <InnerPagesMenuLink key={link.href} {...link} onClose={handleClose} />
              ))}
            </ul>
          </div>

          <div className="col-span-12 lg:col-span-3">
            <p className="text-tagline-2 text-secondary/60 px-1 pt-2 pb-2 font-medium">Free India Payroll Tool</p>
            <Link href="/tools/ctc-payroll-calculator" onClick={handleClose} className="block">
              <article className="group border-stroke-1 space-y-3 rounded-2xl border bg-white p-3">
                <figure className="relative h-[120px] w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  <Image
                    src={whatsNewImage}
                    alt="MasterHRMS Employee Self-Service & Payroll Tools"
                    fill
                    className="rounded-lg object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                    sizes="280px"
                  />
                </figure>
                <div className="space-y-3">
                  <div>
                    <p className="text-tagline-1 text-secondary font-medium">CTC &amp; Tax Calculator</p>
                    <p className="text-tagline-2 text-secondary/70 mt-1 font-normal">
                      Compare Old vs New Tax Regime, EPF, ESIC &amp; Take-Home instantly.
                    </p>
                  </div>
                  <span className="bg-secondary group-hover:bg-primary-500 ring-background-12 relative flex h-9.5 w-16 items-center justify-center overflow-hidden rounded-full px-5 py-2 ring-[6px] transition-all duration-700 ease-out">
                    <span className="relative flex size-6 items-center justify-center overflow-hidden">
                      <Image
                        src={newArrowWhite}
                        alt=""
                        width={24}
                        height={24}
                        className="absolute inset-0 size-full -translate-x-6 object-cover transition-transform duration-700 ease-out group-hover:translate-x-1"
                      />
                      <Image
                        src={newArrowWhite}
                        alt=""
                        width={24}
                        height={24}
                        className="size-full object-cover transition-transform duration-700 ease-out group-hover:translate-x-6"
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
