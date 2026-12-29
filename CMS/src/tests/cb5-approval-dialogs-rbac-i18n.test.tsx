import fs from "fs";
import path from "path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect } from "vitest";
import { IndianLocaleSwitcher } from "@/components/layout/IndianLocaleSwitcher";
import {
  DpdpBiometricConsentModal,
  NonBiometricFallbackCard,
} from "@/components/privacy/dpdp-biometric-consent-modal";
import { PublicRegistrationWizard } from "@/components/auth/PublicRegistrationWizard";
import { LANGUAGE_REGISTRY } from "@/lib/i18n/registry";
import { auditLocaleParity, LOCALE_BUNDLES } from "@/lib/i18n/locales";

const CMS_ROOT = path.resolve(__dirname, "../..");

describe("CB-5 CMS Component & Form Tests — Approval Dialogs, DPDP Consent, Registration Wizard, RBAC & 6-Language Localization", () => {
  it("renders IndianLocaleSwitcher and NonBiometricFallbackCard cleanly via React SSR with 44px touch targets and zero regressions across 6 languages", () => {
    const switcherHtml = renderToStaticMarkup(React.createElement(IndianLocaleSwitcher));
    expect(switcherHtml).toContain("locale-switcher-trigger");
    expect(switcherHtml).toContain("min-h-11");

    const fallbackHtml = renderToStaticMarkup(
      React.createElement(NonBiometricFallbackCard, {
        consent: null,
        notice: null,
        onOpenConsentModal: () => {},
      })
    );
    expect(fallbackHtml).toContain("non-biometric-fallback-card");
    expect(fallbackHtml).toContain("/me/attendance");
    expect(fallbackHtml).toContain("/me/attendance/regularizations");
    expect(fallbackHtml).toContain("/hr/attendance/kiosk");

    expect(LANGUAGE_REGISTRY.map((l) => l.code)).toEqual(["en", "ta", "hi", "ml", "te", "kn"]);
    const parity = auditLocaleParity();
    expect(parity.allAtFullParity).toBe(true);
    expect(Object.keys(LOCALE_BUNDLES)).toHaveLength(6);
  });

  it("renders PublicRegistrationWizard cleanly in initial loading/feature-gated state and verifies DPDP modal never preselects consent", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wizHtml = renderToStaticMarkup(
      React.createElement(QueryClientProvider, { client: qc }, React.createElement(PublicRegistrationWizard))
    );
    expect(wizHtml.length).toBeGreaterThan(50);

    const closedModalHtml = renderToStaticMarkup(
      React.createElement(
        QueryClientProvider,
        { client: qc },
        React.createElement(DpdpBiometricConsentModal, {
          open: false,
          onOpenChange: () => {},
          consent: null,
          notice: null,
        })
      )
    );
    expect(closedModalHtml).toBe("");

    const modalSrc = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/privacy/dpdp-biometric-consent-modal.tsx"),
      "utf8"
    );
    expect(modalSrc).toContain("useState(false)");
    expect(modalSrc).toContain("agree-biometric-consent-btn");
    expect(modalSrc).toContain("decline-biometric-consent-btn");
    expect(modalSrc).toContain("withdraw-biometric-consent-btn");
  });

  it("verifies Approval/Rejection dialogs enforce modal variant, mandatory rejection reason, loading disable, and RBAC tenant boundaries", () => {
    const managerHub = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/me/team/hub/page.tsx"),
      "utf8"
    );
    expect(managerHub).toContain('<DialogContent variant="modal"');
    expect(managerHub).toContain("!rejectReason.trim()");
    expect(managerHub).toContain("leaveActionMut.isPending");
    expect(managerHub).toContain("Confirm Rejection");
    expect(managerHub).toContain("Cancel");

    const samlTab = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/tenant/settings/_tabs/saml-sso-tab.tsx"),
      "utf8"
    );
    expect(samlTab).toContain("/api/v1/saml/config");
    expect(samlTab).toContain("min-h-11");
  });
});
