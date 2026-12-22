import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    const hasLargerText =
      typeof className === "string" && /\btext-(?:lg|[2-9]?xl)\b/.test(className);
    return (
      <input
        type={type}
        className={cn(
          "flex min-h-[44px] sm:min-h-[36px] w-full rounded-lg border border-input bg-transparent px-3.5 py-2 text-base md:text-sm shadow-xs transition-all duration-150 file:border-0 file:bg-transparent file:text-base md:file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 disabled:cursor-not-allowed disabled:opacity-50",
          className,
          !hasLargerText && "text-base md:text-sm",
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
