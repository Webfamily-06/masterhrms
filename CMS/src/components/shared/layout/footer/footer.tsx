'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { FooterBottom } from '@/src/components/shared/layout/footer/footer-bottom';
import { FooterLinkGroups } from '@/src/components/shared/layout/footer/footer-link-groups';
import { FooterSocialLinks } from '@/src/components/shared/layout/footer/footer-social-links';
import { fetchPlatformSettingsCached } from '@/src/components/shared/layout/footer/platform-settings-cache';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

const DEFAULT_TAGLINE =
  'Enterprise HRMS, India Statutory Payroll, Biometric Attendance, Employee Self-Service, and modular Enterprise Workforce Add-ons — unified in one multi-tenant platform.';

const Footer = () => {
  const pathname = usePathname();
  const [tagline, setTagline] = useState(DEFAULT_TAGLINE);

  useEffect(() => {
    let active = true;
    const loadTagline = async () => {
      try {
        const page = await fetchPlatformSettingsCached();
        if (!page) return;
        const t = page?.content?.footerTagline;
        if (active && typeof t === 'string' && t.trim().length > 10) {
          setTagline(t.trim());
        }
      } catch {
        // Fallback to DEFAULT_TAGLINE
      }
    };
    loadTagline();
    window.addEventListener('focus', loadTagline);
    return () => {
      active = false;
      window.removeEventListener('focus', loadTagline);
    };
  }, []);

  if (pathname?.startsWith('/dashboard') || pathname === '/login') {
    return null;
  }
  return (
    <footer className="footer bg-background-13 relative z-0 overflow-hidden">
      <div className="main-container">
        <div className="grid grid-cols-12 justify-between gap-x-0 gap-y-14 pb-12 pt-24 lg:pt-32">
          <div className="col-span-12 xl:col-span-3">
            <RevealAnimation delay={0.1}>
              <div className="max-w-[306px]">
                <Link href="/" aria-label="MasterHRMS Home">
                  <span className="relative flex h-10 w-auto max-w-[198px] items-center">
                    <Image
                      src="/images/logo/logo.webp"
                      alt="MasterHRMS"
                      width={180}
                      height={40}
                      className="h-10 w-auto object-contain object-left"
                    />
                  </span>
                </Link>
                <p className="text-background-14/60 text-tagline-2 mt-4 mb-5 font-normal">
                  {tagline}
                </p>
                <div className="mb-6 flex flex-wrap gap-2">
                  <span className="border-stroke-1 text-tagline-3 text-secondary/75 rounded-full border bg-white px-3 py-1 font-normal">
                    DPDP Act Ready
                  </span>
                  <span className="border-stroke-1 text-tagline-3 text-secondary/75 rounded-full border bg-white px-3 py-1 font-normal">
                    4 Labour Codes
                  </span>
                  <span className="border-stroke-1 text-tagline-3 text-secondary/75 rounded-full border bg-white px-3 py-1 font-normal">
                    99.9% SLA
                  </span>
                </div>
                <FooterSocialLinks />
              </div>
            </RevealAnimation>
          </div>
          <FooterLinkGroups />
        </div>
        <FooterBottom />
      </div>
    </footer>
  );
};

export default Footer;
