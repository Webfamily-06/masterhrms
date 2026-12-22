"use client";

import * as React from "react";
import { Label } from "./label";
import { cn } from "@/lib/utils";

export interface FormFieldProps {
  id?: string;
  label?: React.ReactNode;
  required?: boolean;
  error?: string | null;
  helperText?: string | null;
  className?: string;
  children: React.ReactElement<Record<string, any>>;
}

/**
 * Standardized accessible FormField primitive (CHK-01.04, CHK-03.04).
 * Automatically links `<Label htmlFor>`, `aria-invalid`, and `aria-describedby` to child Input/Textarea/Select.
 */
export function FormField({
  id,
  label,
  required,
  error,
  helperText,
  className,
  children,
}: FormFieldProps) {
  const autoId = React.useId();
  const fieldId = id || (children.props as any)?.id || autoId;
  const errorId = error ? `${fieldId}-error` : undefined;
  const helperId = helperText && !error ? `${fieldId}-helper` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(" ") || undefined;

  const enhancedChild = React.cloneElement(children, {
    id: fieldId,
    "aria-invalid": error ? true : (children.props as any)?.["aria-invalid"],
    "aria-describedby": describedBy || (children.props as any)?.["aria-describedby"],
  });

  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? (
        <Label htmlFor={fieldId} className="text-sm font-medium text-foreground">
          {label}
          {required ? (
            <span className="ml-0.5 text-destructive" aria-hidden="true">
              *
            </span>
          ) : null}
        </Label>
      ) : null}
      {enhancedChild}
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-muted-foreground">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
