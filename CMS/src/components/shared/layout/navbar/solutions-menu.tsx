'use client';

import newArrowWhite from '@/public/images/icons/new-arrow-white.svg';
import platformCardTwo from '@/public/images/product/mobile-core-tabs.png';
import {
  AnalyticsIconV2,
  CustomersIcon,
  FeatureIcon,
  PricingIcon,
  ProcessICon,
  SecurityIcon,
  ServiceIcon,
  TeamIcon,
  UseCaseIcon,
} from '@/src/components/shared/icon/menu-icon';
import { InnerPagesMenuLink } from '@/src/components/shared/layout/navbar/inner-pages-menu-link';
import { cn } from '@/src/utils/cn';
import Image from 'next/image';
import Link from 'next/link';
import type { ComponentType } from 'react';

const MENU_SOLUTIONS_ID = 'solutions-mega-menu-v2';

type NavLinkItem = {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
};

const industryColOne: NavLinkItem[] = [
  { label: 'IT & Software Services', href: '/industries/it-software', icon: FeatureIcon },
  { label: 'Manufacturing & Plant Ops', href: '/industries/manufacturing', icon: ServiceIcon },
  { label: 'Retail & Multi-Outlet POS', href: '/industries/retail-multi-outlet', icon: CustomersIcon },
  { label: 'Healthcare & Hospitals', href: '/industries/healthcare', icon: SecurityIcon },
  { label: 'Staffing & Contract Labour', href: '/industries/staffing-contract-labour', icon: TeamIcon },
];

const industryColTwo: NavLinkItem[] = [
  { label: 'BFSI & Fintech', href: '/industries/bfsi-fintech', icon: SecurityIcon },
  { label: 'Logistics & Field Force', href: '/industries/logistics-field-force', icon: ProcessICon },
  { label: 'Construction & Infrastructure', href: '/industries/construction-infrastructure', icon: ServiceIcon },
  { label: 'Education & Institutions', href: '/industries/education', icon: UseCaseIcon },
  { label: 'Startups & Growing SMBs', href: '/industries/startups-smb', icon: AnalyticsIconV2 },
];

const roleLinks: NavLinkItem[] = [
  { label: 'For HR Leaders & CHROs', href: '/solutions/hr-leaders', icon: TeamIcon },
  { label: 'For Payroll & Finance Teams', href: '/solutions/payroll-finance', icon: PricingIcon },
  { label: 'For Plant & Operations Heads', href: '/solutions/operations-plant', icon: ProcessICon },
  { label: 'For Employees (ESS & WhatsApp)', href: '/solutions/employees', icon: CustomersIcon },
];

interface SolutionsMenuProps {
  menuDropdownId: string | null;
  setMenuDropdownId: (id: string | null) => void;
}

export const SolutionsMenu = ({ menuDropdownId, setMenuDropdownId }: SolutionsMenuProps) => {
  const handleClose = () => setMenuDropdownId(null);
  const isOpen = menuDropdownId === MENU_SOLUTIONS_ID;

  return (
    <div>
      <div className="dropdown-menu-bridge pointer-events-none fixed top-full left-1/2 z-40 h-3 w-full -translate-x-1/2 bg-transparent transition-opacity duration-700 ease-out lg:w-[1220px]" />
      <div
        id={MENU_SOLUTIONS_ID}
        className={cn(
          'dropdown-menu border-stroke-1 fixed top-full left-1/2 z-50 mt-2 w-full -translate-x-1/2 rounded-[20px] border bg-white p-4 transition-all duration-700 ease-out lg:w-[1220px]',
          isOpen && 'active'
        )}
      >
        <div className="grid grid-cols-12 items-start gap-y-6 md:gap-x-5">
          <div className="col-span-12 lg:col-span-3">
            <p className="text-tagline-2 text-secondary/60 px-3 pt-2 pb-1 font-medium">By Industry</p>
            <ul>
              {industryColOne.map((link) => (
                <InnerPagesMenuLink key={link.href} {...link} onClose={handleClose} />
              ))}
            </ul>
          </div>

          <div className="col-span-12 lg:col-span-3">
            <p className="text-tagline-2 text-secondary/60 px-3 pt-2 pb-1 font-medium">More Industries</p>
            <ul>
              {industryColTwo.map((link) => (
                <InnerPagesMenuLink key={link.href} {...link} onClose={handleClose} />
              ))}
            </ul>
          </div>

          <div className="col-span-12 lg:col-span-3">
            <p className="text-tagline-2 text-secondary/60 px-3 pt-2 pb-1 font-medium">By Role &amp; Workflow</p>
            <ul>
              {roleLinks.map((link) => (
                <InnerPagesMenuLink key={link.href} {...link} onClose={handleClose} />
              ))}
            </ul>
          </div>

          <div className="col-span-12 lg:col-span-3">
            <Link href="/industries" onClick={handleClose} className="block">
              <article className="group border-stroke-1 space-y-3 rounded-2xl border p-3">
                <figure className="relative h-[135px] overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  <Image
                    src={platformCardTwo}
                    alt="MasterHRMS Mobile App & Industry Workflows"
                    fill
                    className="rounded-lg object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                    sizes="280px"
                  />
                </figure>
                <div className="space-y-4">
                  <div>
                    <p className="text-heading-6 text-secondary font-normal">Built for 10+ Industries</p>
                    <p className="text-tagline-2 text-secondary/60 mt-1 font-normal">
                      Industry-specific rosters, CLRA, Factories Act, POSH &amp; vernacular ESS.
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
