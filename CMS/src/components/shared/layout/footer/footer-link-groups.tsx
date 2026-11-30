import RevealAnimation from '@/src/components/animation/reveal-animation';
import { footerNavColumns } from '@/src/data/footer-links';
import Link from 'next/link';

export const FooterLinkGroups = () => {
  return (
    <div className="col-span-12 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-5 xl:col-span-9">
      {footerNavColumns.map((column, columnIndex) => (
        <div key={column.title}>
          <RevealAnimation delay={0.15 + columnIndex * 0.08}>
            <div className="space-y-6">
              <p className="sm:text-heading-6 text-tagline-1 text-secondary font-normal">
                {column.title}
              </p>
              <ul className="space-y-3.5">
                {column.links.map((link) => (
                  <li key={`${column.title}-${link.label}`}>
                    <Link href={link.href} className="footer-link-v2 text-tagline-2">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </RevealAnimation>
        </div>
      ))}
    </div>
  );
};
