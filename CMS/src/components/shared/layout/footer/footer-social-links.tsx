'use client';

import { footerSocialLinks } from '@/src/data/footer-links';
import { fetchPlatformSettingsCached } from '@/src/components/shared/layout/footer/platform-settings-cache';
import Image from 'next/image';
import { Fragment, useEffect, useState } from 'react';

interface SocialLinkItem {
  label: string;
  href: string;
  icon: string;
}

const SOCIAL_FIELDS: { key: string; label: string; icon: string }[] = [
  { key: 'socialLinkedin', label: 'LinkedIn', icon: '/images/icons/linkedin-dark.svg' },
  { key: 'socialTwitter', label: 'X (Twitter)', icon: '/images/icons/twitter-auth.svg' },
  { key: 'socialYoutube', label: 'YouTube', icon: '/images/icons/youtube-dark.svg' },
  { key: 'socialInstagram', label: 'Instagram', icon: '/images/icons/instagram-dark.svg' },
  { key: 'socialFacebook', label: 'Facebook', icon: '/images/icons/facebook-dark.svg' },
  { key: 'socialGithub', label: 'GitHub', icon: '/images/icons/github-auth.svg' },
];

export const FooterSocialLinks = () => {
  const [links, setLinks] = useState<SocialLinkItem[]>(footerSocialLinks);

  useEffect(() => {
    let active = true;
    const loadSocialLinks = async () => {
      try {
        const page = await fetchPlatformSettingsCached();
        if (!page) return;
        const c = page?.content || {};
        const hasAnySocialConfig = SOCIAL_FIELDS.some((f) => typeof c[f.key] === 'string');
        if (!hasAnySocialConfig || !active) return;

        const configured = SOCIAL_FIELDS.filter(
          (f) => typeof c[f.key] === 'string' && c[f.key].trim().length > 0
        ).map((f) => ({
          label: f.label,
          href: c[f.key].trim(),
          icon: f.icon,
        }));

        if (active) {
          setLinks(configured);
        }
      } catch {
        // Fallback to default footerSocialLinks
      }
    };

    loadSocialLinks();
    window.addEventListener('focus', loadSocialLinks);
    return () => {
      active = false;
      window.removeEventListener('focus', loadSocialLinks);
    };
  }, []);

  if (links.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-3">
      {links.map((item, index) => (
        <Fragment key={item.label}>
          {index > 0 ? <div className="bg-stroke-3 h-6 w-px" /> : null}
          <a
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className="footer-social-link"
            aria-label={item.label}
            title={item.label}
          >
            <span className="sr-only">{item.label}</span>
            <Image src={item.icon} alt={item.label} width={24} height={24} className="size-6" />
          </a>
        </Fragment>
      ))}
    </div>
  );
};
