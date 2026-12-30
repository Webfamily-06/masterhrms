'use client';

import MobileMenu from '@/src/components/shared/layout/mobile-menu/mobile-menu';
import { CompanyMenu } from '@/src/components/shared/layout/navbar/company-menu';
import { NavChevron } from '@/src/components/shared/layout/navbar/nav-chevron';
import { NavbarMobileMenuButton } from '@/src/components/shared/layout/navbar/navbar-mobile-menu-button';
import { ProductMenu } from '@/src/components/shared/layout/navbar/product-menu';
import { ResourcesMenu } from '@/src/components/shared/layout/navbar/resources-menu';
import { SolutionsMenu } from '@/src/components/shared/layout/navbar/solutions-menu';
import { ButtonPrimary } from '@/src/components/shared/ui/button';
import { mobileMenuData } from '@/src/data/mobile-meu';
import { useNavbarScroll } from '@/src/hooks/useScrollHeader';
import { cn } from '@/src/utils/cn';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { hasActiveAuthSession } from '@/src/lib/api';

const navLinkClass =
  'hover:border-stroke-2 text-tagline-2 text-secondary/75 hover:text-secondary flex items-center gap-1 rounded-full border border-transparent px-4 py-2 font-medium transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]';

const Navbar = () => {
  const pathname = usePathname();
  const [menuDropdownId, setMenuDropdownId] = useState<string | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const scroll = useNavbarScroll(100);

  useEffect(() => {
    const syncSignedIn = () => {
      try {
        setIsSignedIn(hasActiveAuthSession());
      } catch {
        setIsSignedIn(false);
      }
    };
    syncSignedIn();
    window.addEventListener('auth-token-changed', syncSignedIn);
    window.addEventListener('storage', syncSignedIn);
    return () => {
      window.removeEventListener('auth-token-changed', syncSignedIn);
      window.removeEventListener('storage', syncSignedIn);
    };
  }, [pathname]);

  if (pathname?.startsWith('/dashboard') || pathname === '/login') {
    return null;
  }

  return (
    <header onMouseLeave={() => setMenuDropdownId(null)}>
      <div
        className={cn(
          'fixed left-1/2 z-50 mx-auto w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] max-w-[1280px] -translate-x-1/2 rounded-full border border-stroke-1/90 bg-white/95 shadow-[0_8px_30px_-16px_rgba(15,23,42,0.12)] backdrop-blur-md transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] lg:w-[calc(100%-4rem)]',
          scroll.isScrolled ? 'top-2.5 sm:top-3' : 'top-3 sm:top-5'
        )}
      >
        <div className="flex w-full min-w-0 items-center justify-between gap-2 rounded-full px-3 py-1.5 sm:px-4 sm:py-2 lg:px-6 xl:py-1">
          <div className="min-w-0 px-1 py-0.5 sm:px-2 sm:py-1">
            <Link href="/" className="flex min-w-0 items-center" aria-label="MasterHRMS Home">
              <span className="relative flex h-8 w-auto max-w-[148px] items-center sm:h-10 sm:max-w-[198px]">
                <Image
                  src="/images/logo/logo.webp"
                  alt="MasterHRMS"
                  width={180}
                  height={40}
                  className="h-8 max-w-full w-auto object-contain object-left sm:h-10"
                  priority
                />
              </span>
            </Link>
          </div>

            <nav className="hidden items-center xl:flex" aria-label="Main">
              <ul className="flex items-center">
                <li
                  className={cn(
                    'nav-item relative cursor-pointer py-2.5',
                    menuDropdownId === 'product-mega-menu-v2' && 'active menu-active'
                  )}
                  data-menu="product-mega-menu-v2"
                  onMouseEnter={() => setMenuDropdownId('product-mega-menu-v2')}
                >
                  <Link href="/product" className={navLinkClass}>
                    <span>Product</span>
                    <NavChevron open={menuDropdownId === 'product-mega-menu-v2'} />
                  </Link>
                  <ProductMenu
                    menuDropdownId={menuDropdownId}
                    setMenuDropdownId={setMenuDropdownId}
                  />
                </li>

                <li
                  className={cn(
                    'nav-item relative cursor-pointer py-2.5',
                    menuDropdownId === 'solutions-mega-menu-v2' && 'active menu-active'
                  )}
                  data-menu="solutions-mega-menu-v2"
                  onMouseEnter={() => setMenuDropdownId('solutions-mega-menu-v2')}
                >
                  <Link href="/solutions" className={navLinkClass}>
                    <span>Solutions</span>
                    <NavChevron open={menuDropdownId === 'solutions-mega-menu-v2'} />
                  </Link>
                  <SolutionsMenu
                    menuDropdownId={menuDropdownId}
                    setMenuDropdownId={setMenuDropdownId}
                  />
                </li>

                <li
                  className={cn(
                    'nav-item relative cursor-pointer py-2.5',
                    menuDropdownId === 'resources-mega-menu-v2' && 'active menu-active'
                  )}
                  data-menu="resources-mega-menu-v2"
                  onMouseEnter={() => setMenuDropdownId('resources-mega-menu-v2')}
                >
                  <Link href="/resources" className={navLinkClass}>
                    <span>Resources</span>
                    <NavChevron open={menuDropdownId === 'resources-mega-menu-v2'} />
                  </Link>
                  <ResourcesMenu
                    menuDropdownId={menuDropdownId}
                    setMenuDropdownId={setMenuDropdownId}
                  />
                </li>

                <li
                  className="nav-item relative cursor-pointer py-2.5"
                  onMouseEnter={() => setMenuDropdownId(null)}
                >
                  <Link
                    href="/pricing"
                    className={cn(
                      navLinkClass,
                      pathname === '/pricing' && 'border-stroke-2 text-secondary'
                    )}
                  >
                    <span>Pricing</span>
                  </Link>
                </li>

                <li
                  className={cn(
                    'nav-item relative cursor-pointer py-2.5',
                    menuDropdownId === 'company-mega-menu-v2' && 'active menu-active'
                  )}
                  data-menu="company-mega-menu-v2"
                  onMouseEnter={() => setMenuDropdownId('company-mega-menu-v2')}
                >
                  <Link href="/about" className={navLinkClass}>
                    <span>Company</span>
                    <NavChevron open={menuDropdownId === 'company-mega-menu-v2'} />
                  </Link>
                  <CompanyMenu
                    menuDropdownId={menuDropdownId}
                    setMenuDropdownId={setMenuDropdownId}
                  />
                </li>
              </ul>
            </nav>

            <div className="hidden items-center justify-center gap-3 xl:flex">
              {isSignedIn ? (
                <Link
                  href="/dashboard"
                  className="border-stroke-1 text-secondary hover:bg-background-4 inline-flex min-h-11 items-center justify-center rounded-full border bg-white px-5 text-sm font-semibold transition-colors"
                >
                  Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="text-secondary/85 hover:text-secondary inline-flex min-h-11 items-center px-4 text-sm font-medium transition-colors"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/book-demo"
                    className="border-stroke-1 text-secondary hover:bg-background-4 inline-flex min-h-11 items-center justify-center rounded-full border bg-white px-5 text-sm font-semibold transition-colors"
                  >
                    Book Demo
                  </Link>
                </>
              )}
            </div>
            <NavbarMobileMenuButton />
        </div>
      </div>
      <MobileMenu menuData={mobileMenuData} />
    </header>
  );
};

export default Navbar;
