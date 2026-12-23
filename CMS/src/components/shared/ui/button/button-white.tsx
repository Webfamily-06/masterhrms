'use client';

import { useButtonHoverAnimation } from '@/src/hooks/use-button-hover-animation';
import { cn } from '@/src/utils/cn';
import { forwardRef, useRef, type ButtonHTMLAttributes } from 'react';
import { ButtonIcon, buttonHoverTransitionStyle } from './button-icon';

export type ButtonWhiteProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  textClassName?: string;
};

export const ButtonWhite = forwardRef<HTMLButtonElement, ButtonWhiteProps>(function ButtonWhite(
  { className, textClassName, children, type = 'button', ...props },
  ref
) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const iconRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const { onMouseEnter, onMouseLeave } = useButtonHoverAnimation(buttonRef, iconRef, textRef);

  return (
    <button
      ref={(node) => {
        buttonRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      type={type}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={cn(
        'button group button-inner text-tagline-1 flex h-12 cursor-pointer items-center rounded-full border border-slate-200 bg-white p-1 font-medium text-slate-900 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-slate-300 hover:bg-slate-50 first-letter:uppercase',
        className
      )}
      {...props}
    >
      <ButtonIcon
        ref={iconRef}
        wrapperClassName="bg-slate-100 group-hover:bg-slate-200 transition-colors duration-700 ease-out"
        iconClassName="fill-slate-900"
      />
      <span
        ref={textRef}
        style={buttonHoverTransitionStyle}
        className={cn('shrink-0 stroke-0 px-4', textClassName)}
      >
        {children}
      </span>
    </button>
  );
});

ButtonWhite.displayName = 'ButtonWhite';
