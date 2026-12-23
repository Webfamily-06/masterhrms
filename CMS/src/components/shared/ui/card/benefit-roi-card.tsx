'use client';

import CounterNumberOnScroll from '@/src/components/animation/counter-number-on-scroll';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/src/utils/cn';
import type { HTMLAttributes } from 'react';

export type BenefitRoiCardProps = HTMLAttributes<HTMLDivElement>;

export const BenefitRoiCard = ({ className, ...props }: BenefitRoiCardProps) => {
  return (
    <div
      className={cn(
        'bg-secondary relative flex h-[350px] flex-col justify-between overflow-hidden rounded-2xl p-8 text-white md:h-[550px]',
        className
      )}
      {...props}
    >
      <div className="flex items-center justify-between">
        <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-sm font-medium text-white/85">
          Measured Payroll ROI
        </span>
        <span className="bg-primary-600 flex size-10 items-center justify-center rounded-full text-white">
          <ArrowUpRight className="size-4" />
        </span>
      </div>

      <div className="space-y-6">
        <div className="space-y-2">
          <p className="text-[44px] leading-none font-semibold tracking-[-0.035em] text-white tabular-nums">
            <CounterNumberOnScroll value={70} />%
          </p>
          <p className="text-base font-medium text-white/90">Faster monthly pay runs</p>
          <p className="text-sm leading-relaxed text-white/65">
            Automated attendance-to-payroll reconciliation with zero manual Excel formulas.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-white/15 pt-5">
          <div>
            <p className="text-base font-semibold text-white tabular-nums">
              +<CounterNumberOnScroll value={18} /> hrs/wk
            </p>
            <p className="text-sm text-white/65">HR time saved</p>
          </div>
          <div>
            <p className="text-base font-semibold text-white tabular-nums">
              <CounterNumberOnScroll value={99} />.9% SLA
            </p>
            <p className="text-sm text-white/65">Uptime guarantee</p>
          </div>
        </div>
      </div>
    </div>
  );
};
