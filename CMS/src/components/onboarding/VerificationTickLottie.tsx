"use client";

import React from "react";
import { LottieLight } from "lottie-react";
import { useReducedMotion } from "motion/react";
import verificationTickData from "@/public/animations/verification-tick.json";

interface VerificationTickLottieProps {
  size?: number;
  className?: string;
}

/**
 * Vector Lottie Verification Tick Animation (`/public/animations/verification-tick.json`).
 * Plays concentric ring draw -> emerald pop -> smooth checkmark stroke draw ->
 * radial pulse halo once and settles cleanly on the final verified state.
 */
export function VerificationTickLottie({
  size = 96,
  className,
}: VerificationTickLottieProps) {
  const prefersReduced = useReducedMotion();

  return (
    <div
      className={className}
      style={{ width: size, height: size }}
      data-testid="verification-tick-lottie"
      aria-label="Workspace verified"
      role="img"
    >
      <LottieLight
        src={verificationTickData}
        loop={false}
        autoplay
        segment={prefersReduced ? ([83, 84] as const) : ([0, 84] as const)}
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}
