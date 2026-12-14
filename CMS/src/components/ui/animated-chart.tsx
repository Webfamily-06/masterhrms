"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { motion, useReducedMotion } from "motion/react";
import type { ApexOptions } from "apexcharts";
import { ChartCardSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const ReactApexChart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
  loading: () => <ChartCardSkeleton height={220} />,
});

/**
 * Tracks live document light/dark theme so every ApexChart smoothly re-themes
 * immediately when the user triggers ThemeToggle or Command Palette theme switch.
 */
export function useLiveChartTheme(): { isDark: boolean; primaryHex: string } {
  const [state, setState] = React.useState<{ isDark: boolean; primaryHex: string }>({
    isDark: false,
    primaryHex: "#0d6efd",
  });

  React.useEffect(() => {
    const read = () => {
      if (typeof document === "undefined") return;
      const root = document.documentElement;
      const isDark =
        root.classList.contains("dark") ||
        root.getAttribute("data-theme") === "dark";
      const computedPrimary =
        getComputedStyle(root).getPropertyValue("--primary-hex").trim() ||
        getComputedStyle(root).getPropertyValue("--primary").trim() ||
        "#0d6efd";
      setState({ isDark, primaryHex: computedPrimary });
    };

    read();
    window.addEventListener("theme-change", read);
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    });
    return () => {
      window.removeEventListener("theme-change", read);
      observer.disconnect();
    };
  }, []);

  return state;
}

/**
 * Enriches any ApexOptions with studio-grade smooth entry + dynamic value update animations,
 * root Public Sans font inheritance, live dark/light theming, and prefers-reduced-motion compliance.
 */
export function withAnimatedChartOptions(
  options: ApexOptions,
  isDark: boolean,
  reducedMotion: boolean | null,
): ApexOptions {
  const animate = !reducedMotion;
  const mutedLabel = isDark ? "#94a3b8" : "#64748b";
  const gridBorder = isDark ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 23, 42, 0.08)";

  return {
    ...options,
    chart: {
      fontFamily: "inherit",
      background: "transparent",
      toolbar: { show: false },
      ...options.chart,
      animations: {
        enabled: animate,
        speed: 620,
        animateGradually: {
          enabled: animate,
          delay: 42,
        },
        dynamicAnimation: {
          enabled: animate,
          speed: 340,
        },
        ...(options.chart?.animations || {}),
      },
    },
    theme: {
      mode: isDark ? "dark" : "light",
      ...(options.theme || {}),
    },
    grid: {
      borderColor: gridBorder,
      strokeDashArray: 4,
      ...(options.grid || {}),
    },
    tooltip: {
      theme: isDark ? "dark" : "light",
      ...(options.tooltip || {}),
    },
    xaxis: options.xaxis
      ? {
          ...options.xaxis,
          labels: {
            ...options.xaxis.labels,
            style: {
              colors: mutedLabel,
              fontFamily: "inherit",
              ...(options.xaxis.labels?.style || {}),
            },
          },
        }
      : undefined,
    legend: options.legend
      ? {
          ...options.legend,
          labels: {
            colors: isDark ? "#cbd5e1" : "#334155",
            ...(options.legend.labels || {}),
          },
        }
      : undefined,
  };
}

export interface AnimatedApexChartProps {
  type:
    | "line"
    | "area"
    | "bar"
    | "pie"
    | "donut"
    | "radialBar"
    | "scatter"
    | "bubble"
    | "heatmap"
    | "candlestick"
    | "boxPlot"
    | "radar"
    | "polarArea"
    | "rangeBar"
    | "rangeArea"
    | "treemap";
  series: ApexAxisChartSeries | ApexNonAxisChartSeries;
  options: ApexOptions;
  height?: number | string;
  width?: number | string;
  isLoading?: boolean;
  className?: string;
}

/**
 * Authoritative Animated Chart wrapper for Master HRMS Webapp.
 * Combines Skeleton -> Live Data reveal, viewport entrance, smooth Apex animations,
 * live dark/light re-theming, and `prefers-reduced-motion` safety.
 */
export function AnimatedApexChart({
  type,
  series,
  options,
  height = 260,
  width = "100%",
  isLoading = false,
  className,
}: AnimatedApexChartProps) {
  const reducedMotion = useReducedMotion();
  const { isDark } = useLiveChartTheme();

  const mergedOptions = React.useMemo(
    () => withAnimatedChartOptions(options, isDark, reducedMotion),
    [options, isDark, reducedMotion],
  );

  if (isLoading) {
    return (
      <ChartCardSkeleton
        height={typeof height === "number" ? height : 220}
        className={className}
      />
    );
  }

  return (
    <motion.div
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0.14 : 0.36, ease: [0.22, 1, 0.36, 1] }}
      className={cn("w-full min-w-0", className)}
    >
      <ReactApexChart
        key={`${type}-${isDark ? "dark" : "light"}`}
        type={type}
        series={series}
        options={mergedOptions}
        height={height}
        width={width}
      />
    </motion.div>
  );
}
