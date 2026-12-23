'use client';

import { useButtonHoverAnimation } from '@/src/hooks/use-button-hover-animation';
import { cn } from '@/src/utils/cn';
import { forwardRef, useRef, type ButtonHTMLAttributes } from 'react';
import { ButtonIcon, buttonHoverTransitionStyle } from './button-icon';

export type ButtonPrimaryProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  textClassName?: string;
};

export const ButtonPrimary = forwardRef<HTMLButtonElement, ButtonPrimaryProps>(
  function ButtonPrimary({ className, textClassName, children, type = 'button', ...props }, ref) {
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
          'bg-primary-600 hover:bg-primary-700 button group button-inner text-tagline-1 flex h-12 w-fit cursor-pointer items-center rounded-full p-1 font-semibold text-white transition-colors duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] first-letter:uppercase',
          className
        )}
        {...props}
      >
        <ButtonIcon ref={iconRef} wrapperClassName="bg-white/15" iconClassName="fill-white" />
        <span
          ref={textRef}
          style={buttonHoverTransitionStyle}
          className={cn('shrink-0 stroke-0 px-4', textClassName)}
        >
          {children}
        </span>
      </button>
    );
  }
);

ButtonPrimary.displayName = 'ButtonPrimary';
