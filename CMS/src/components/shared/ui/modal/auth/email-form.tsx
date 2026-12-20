'use client';

import emailAuth from '@/public/images/icons/email-auth.svg';
import { ButtonIcon } from '@/src/components/shared/ui/button/button-icon';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState, type Ref } from 'react';

export function EmailForm({ ref }: Readonly<{ ref?: Ref<HTMLFormElement> }>) {
  const router = useRouter();
  const [email, setEmail] = useState('');

  return (
    <form
      ref={ref}
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = email.trim();
        router.push(trimmed ? `/login?email=${encodeURIComponent(trimmed)}` : '/login');
      }}
    >
      <div className="relative">
        <Image
          src={emailAuth}
          alt=""
          width={20}
          height={20}
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2"
        />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@example.com"
          aria-label="Work email address"
          className="h-12 w-full rounded-full border border-secondary/10 bg-white pr-14 pl-10 text-base text-secondary outline-secondary placeholder:text-secondary/70 focus-visible:outline-1"
        />
        <button
          type="submit"
          aria-label="Continue to sign in"
          className="group absolute top-1/2 right-1 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-secondary/20 bg-secondary transition-transform duration-300"
        >
          <ButtonIcon
            wrapperClassName="flex size-full items-center justify-center overflow-hidden rounded-full bg-transparent"
            iconClassName="size-5 fill-white"
          />
        </button>
      </div>
    </form>
  );
}
