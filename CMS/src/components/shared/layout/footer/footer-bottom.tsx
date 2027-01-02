'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { useCmsPage } from '@/src/hooks/use-cms-page';
import { fetchPlatformSettingsCached } from '@/src/components/shared/layout/footer/platform-settings-cache';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export const FooterBottom = () => {
  const { content } = useCmsPage('footer');
  const [settingsCopyright, setSettingsCopyright] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      try {
        const page = await fetchPlatformSettingsCached();
        if (!page) return;
        const text = page?.content?.footerText;
        if (
          active &&
          typeof text === 'string' &&
          text.trim().length > 0 &&
          !text.includes('Apex HRMS') &&
          !text.includes('Pixels71')
        ) {
          setSettingsCopyright(text.trim());
        }
      } catch {
        // Fallback to default copyright
      }
    };
    loadSettings();
    window.addEventListener('focus', loadSettings);
    return () => {
      active = false;
      window.removeEventListener('focus', loadSettings);
    };
  }, []);

  const defaultCopyright = `© ${new Date().getFullYear()} MasterHRMS by Webfamily Tech Solutions. All rights reserved.`;
  const rawCopyright = settingsCopyright || content?.copyright;
  const copyright =
    rawCopyright &&
      !rawCopyright.includes('Pixels71') &&
      !rawCopyright.includes('Nexsas') &&
      !rawCopyright.includes('Apex HRMS')
      ? rawCopyright
      : defaultCopyright;

  return (
    <RevealAnimation delay={0.5} offset={10} start="top 105%">
      <div className="relative flex flex-col items-center justify-between gap-4 pt-[26px] pb-[42px] text-center md:flex-row md:text-left">
        <div className="bg-stroke-3 absolute top-0 right-0 left-0 mx-auto h-px origin-center" />
        <p className="text-tagline-2 text-secondary/80 font-normal">{copyright}</p>
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-tagline-3 text-secondary/60">
          <Link href="/legal/privacy-policy" className="hover:text-secondary transition-colors">
            Privacy
          </Link>
          <Link href="/legal/terms-of-service" className="hover:text-secondary transition-colors">
            Terms
          </Link>
          <Link href="/legal/sla" className="hover:text-secondary transition-colors">
            SLA
          </Link>
          <Link href="/legal/subprocessors" className="hover:text-secondary transition-colors">
            Subprocessors
          </Link>
          <Link href="/legal/grievance-compliance" className="hover:text-secondary transition-colors">
            Grievance Officer
          </Link>
        </div>
      </div>
    </RevealAnimation>
  );
};
