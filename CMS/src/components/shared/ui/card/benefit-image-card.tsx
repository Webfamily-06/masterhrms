import { cn } from '@/src/utils/cn';
import Image from 'next/image';
import type { HTMLAttributes } from 'react';

export type BenefitImageCardProps = HTMLAttributes<HTMLDivElement>;

export const BenefitImageCard = ({ className, ...props }: BenefitImageCardProps) => {
  return (
    <div
      className={cn(
        'border-stroke-1 relative h-[273px] overflow-hidden rounded-2xl border bg-white p-3',
        className
      )}
      {...props}
    >
      <div className="relative size-full overflow-hidden rounded-xl bg-[#FAFBFD]">
        <Image
          src="/images/product/mobile-ess-modules.png"
          alt="MasterHRMS Employee Self-Service mobile interface"
          fill
          className="object-contain p-2"
          sizes="(max-width: 768px) 100vw, 25vw"
        />
      </div>
    </div>
  );
};
