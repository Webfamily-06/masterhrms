'use client';

import { Slot } from '@radix-ui/react-slot';
import gsap from 'gsap';
import ScrollTrigger from 'gsap/ScrollTrigger';
import SplitText from 'gsap/SplitText';
import { ComponentPropsWithoutRef, RefCallback, useLayoutEffect, useRef } from 'react';

gsap.registerPlugin(SplitText, ScrollTrigger);

type TextRevealProps = {
  asChild?: boolean;
  delay?: number;
  immediate?: boolean;
} & ComponentPropsWithoutRef<'div'>;

export function TextReveal({
  asChild = true,
  children,
  delay = 0,
  immediate = false,
  ...props
}: TextRevealProps) {
  const Component = asChild ? Slot : 'div';
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || immediate) return;

    // Respect user reduced-motion preferences and avoid forced reflows for above-the-fold LCP
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    // aria: 'none' prevents GSAP SplitText from injecting prohibited aria-label attributes
    // on <p> elements (WCAG 4.1.2 / Lighthouse aria-prohibited-attr & agent-accessibility-tree).
    const split = SplitText.create(el, {
      type: 'lines',
      mask: 'lines',
      linesClass: 'text-reveal-line',
      aria: 'none',
    });

    const ctx = gsap.context(() => {
      gsap.fromTo(
        split.lines,
        {
          yPercent: 110,
          opacity: 0,
        },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.75,
          stagger: 0.07,
          ease: 'power3.out',
          delay,
          scrollTrigger: {
            trigger: el,
            start: 'top 92%',
            once: true,
          },
          onStart: () => {
            if (ref.current) {
              gsap.set(ref.current, { opacity: 1 });
            }
          },
        }
      );
    }, ref);

    return () => {
      split.revert();
      ctx.revert();
    };
  }, [delay, immediate]);

  const setRef: RefCallback<Element> = (node) => {
    ref.current = node as HTMLElement | null;
  };

  return (
    <Component ref={setRef} data-text-reveal {...props}>
      {children}
    </Component>
  );
}
