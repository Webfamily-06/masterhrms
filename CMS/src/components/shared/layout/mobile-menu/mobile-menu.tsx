'use client';

import MenuCloseButton from '@/src/components/shared/layout/mobile-menu/menu-close-button';
import MobileMenuItem from '@/src/components/shared/layout/mobile-menu/mobile-menu-item';
import { ButtonPrimary } from '@/src/components/shared/ui/button';
import { useMobileMenuContext } from '@/src/context/MobileMenuContext';
import { cn } from '@/src/utils/cn';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface MobileMenuItem {
  id: string;
  label: string;
  href: string;
}

export interface MobileMenuGroup {
  id: string;
  title: string;
  submenu: MobileMenuItem[];
}

const MobileMenu = ({ menuData }: { menuData: MobileMenuGroup[] }) => {
  const { isOpen, closeMenu } = useMobileMenuContext();
  const pathname = usePathname();

  const isActiveLink = (href: string) =>
    pathname === href || (href !== '#' && pathname.startsWith(href + '/'));

  return (
    <aside
      aria-hidden={!isOpen}
      className={cn(
        'mobile-menu-drawer scroll-bar border-stroke-3/18 fixed top-0 right-0 z-[9999] h-dvh max-h-dvh w-full max-w-full translate-x-full border-l bg-white transition-all duration-300 sm:w-[380px] sm:rounded-l-xl xl:hidden',
        isOpen ? 'translate-x-0 visible pointer-events-auto' : 'invisible pointer-events-none'
      )}
    >
      <div className="flex h-full flex-col p-5 sm:p-8 lg:p-9">
        <div className="flex items-center justify-between">
          <Link href="/" onClick={closeMenu}>
            <span className="sr-only">MasterHRMS Home</span>
            <figure className="flex max-w-[140px] items-center">
              <Image
                src="/images/logo/logo.webp"
                alt="MasterHRMS"
                width={140}
                height={36}
                className="h-8 w-auto object-contain"
              />
            </figure>
          </Link>
          <MenuCloseButton />
        </div>

        <div className="scroll-bar mt-6 flex-1 w-full overflow-x-hidden overflow-y-auto pb-6">
          <ul className="space-y-2">
            {menuData.map((item) => (
              <MobileMenuItem
                key={item.id}
                id={item.id}
                title={item.title}
                hasSubmenu={item.submenu.length > 0}
              >
                {item.submenu.map((subItem, idx) => (
                  <li key={subItem.id}>
                    <Link
                      href={subItem.href}
                      onClick={closeMenu}
                      data-selected={isActiveLink(subItem.href) ? true : undefined}
                      className={cn(
                        'text-tagline-3 text-secondary/80 hover:text-secondary/90 ml-4 block text-left font-normal transition-colors duration-200 data-[selected=true]:font-medium data-[selected=true]:text-secondary',
                        idx === 0 ? 'py-1.5' : 'py-2.5'
                      )}
                    >
                      {subItem.label}
                    </Link>
                  </li>
                ))}
              </MobileMenuItem>
            ))}
          </ul>
        </div>

        <div className="border-stroke-1 flex flex-col gap-3 border-t pt-4">
          <Link
            href="/login"
            onClick={closeMenu}
            className="border-stroke-1 text-tagline-2 text-secondary rounded-full border py-2.5 text-center font-medium"
          >
            Sign in to Workspace
          </Link>
          <Link href="/book-demo" onClick={closeMenu} className="block">
            <ButtonPrimary className="w-full" textClassName="text-center flex-1 pr-8!">
              Book a Demo
            </ButtonPrimary>
          </Link>
        </div>
      </div>
    </aside>
  );
};

MobileMenu.displayName = 'MobileMenu';
export default MobileMenu;
