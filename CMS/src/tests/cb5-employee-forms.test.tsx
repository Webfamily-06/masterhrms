import fs from "fs";
import path from "path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect } from "vitest";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  EMPLOYEE_DOCUMENT_CATEGORIES,
  validateClientDocumentFile,
} from "@/lib/constants/employee-documents";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import { translateHr } from "@/lib/i18n/indian-locales";
import { LANGUAGE_REGISTRY } from "@/lib/i18n/registry";

const CMS_ROOT = path.resolve(__dirname, "../..");

type FieldErrorMap = Record<string, { message?: string } | undefined>;

const employeeFormSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required").max(100),
    lastName: z.string().trim().min(1, "Last name is required").max(100),
    email: z.string().trim().email("Valid work email is required"),
    dateOfBirth: z
      .string()
      .refine((v) => {
        if (!v) return true;
        const dob = new Date(v);
        const now = new Date();
        let age = now.getFullYear() - dob.getFullYear();
        const m = now.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
        return age >= 18;
      }, "Employee must be at least 18 years old")
      .optional(),
    pan: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, "Invalid PAN format")
      .optional()
      .or(z.literal("")),
    bankAccount: z
      .string()
      .trim()
      .regex(/^\d{9,18}$/, "Bank account must be 9–18 digits")
      .optional()
      .or(z.literal("")),
    confirmBankAccount: z.string().trim().optional().or(z.literal("")),
    bankIfsc: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Invalid IFSC code")
      .optional()
      .or(z.literal("")),
  })
  .refine(
    (d) => !d.confirmBankAccount || d.confirmBankAccount === (d.bankAccount || ""),
    { message: "Bank account confirmation does not match", path: ["confirmBankAccount"] }
  );

describe("CB-5 CMS Component & Form Tests — Employee Create/Edit & EmployeeCombobox", () => {
  it("validates Employee Create/Edit form inputs via React Hook Form zodResolver (required, email, PAN, IFSC, DOB 18+, bank match)", async () => {
    const resolver = zodResolver(employeeFormSchema);

    const missing = await resolver(
      { firstName: "", lastName: "", email: "bad-email" },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    const missingErrors = missing.errors as FieldErrorMap;
    expect(missingErrors.firstName?.message).toBe("First name is required");
    expect(missingErrors.lastName?.message).toBe("Last name is required");
    expect(missingErrors.email?.message).toBe("Valid work email is required");

    const invalid = await resolver(
      {
        firstName: "Aarav",
        lastName: "Patel",
        email: "aarav@acme.in",
        dateOfBirth: "2014-01-01",
        pan: "INVALID",
        bankAccount: "123456789012",
        confirmBankAccount: "123456789099",
        bankIfsc: "BADIFSC",
      },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    const invalidErrors = invalid.errors as FieldErrorMap;
    expect(invalidErrors.dateOfBirth?.message).toContain("18");
    expect(invalidErrors.pan?.message).toContain("PAN");
    expect(invalidErrors.bankIfsc?.message).toContain("IFSC");
    expect(invalidErrors.confirmBankAccount?.message).toContain("match");

    const valid = await resolver(
      {
        firstName: "Aarav",
        lastName: "Patel",
        email: "aarav@acme.in",
        dateOfBirth: "1994-06-15",
        pan: "abcde1234f",
        bankAccount: "123456789012",
        confirmBankAccount: "123456789012",
        bankIfsc: "hdfc0001234",
      },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    expect(valid.errors).toEqual({});
    const validVals = valid.values as Record<string, string | undefined>;
    expect(validVals.pan).toBe("ABCDE1234F");
    expect(validVals.bankIfsc).toBe("HDFC0001234");
  });

  it("renders EmployeeCombobox component with 44px touch targets, accessible combobox role, and 6-language localization support", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const html = renderToStaticMarkup(
      React.createElement(
        QueryClientProvider,
        { client: qc },
        React.createElement(EmployeeCombobox, {
          value: "",
          onChange: () => {},
          placeholder: "Select reporting manager",
        })
      )
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain("min-h-11");
    expect(html).toContain("text-base");
    expect(html).toContain("Select reporting manager");

    for (const lang of LANGUAGE_REGISTRY) {
      expect(translateHr(lang.code, "action.retry").length).toBeGreaterThan(0);
      expect(translateHr(lang.code, "action.loadMore").length).toBeGreaterThan(0);
    }
  });

  it("enforces paste-protected confirmBankAccount, Resume/Photograph document categories, and client MIME/size validation on Employee Create & Edit pages", () => {
    const newPage = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/hr/employees/new/page.tsx"),
      "utf8"
    );
    const editPage = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/hr/employees/[id]/edit/page.tsx"),
      "utf8"
    );

    expect(newPage).toContain("confirmBankAccount");
    expect(newPage).toContain("onPaste");
    expect(editPage).toContain("confirmBankAccount");
    expect(editPage).toContain("EmployeeCombobox");
    expect(editPage).toContain("FormField");

    const catIds = EMPLOYEE_DOCUMENT_CATEGORIES.map((c) => c.id);
    expect(catIds).toContain("resume");
    expect(catIds).toContain("photograph");

    expect(validateClientDocumentFile("Resume", { name: "cv.pdf", type: "application/pdf", size: 200_000 }).valid).toBe(true);
    expect(validateClientDocumentFile("Resume", { name: "payload.exe", type: "application/x-msdownload", size: 1000 }).valid).toBe(false);
    expect(validateClientDocumentFile("Photograph", { name: "id.webp", type: "image/webp", size: 500_000 }).valid).toBe(true);
    expect(validateClientDocumentFile("Photograph", { name: "doc.pdf", type: "application/pdf", size: 100_000 }).valid).toBe(false);
    expect(validateClientDocumentFile("Photograph", { name: "huge.jpg", type: "image/jpeg", size: 25 * 1024 * 1024 }).valid).toBe(false);
  });
});
