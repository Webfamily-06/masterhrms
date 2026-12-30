import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const CMS_ROOT = path.resolve(__dirname, "../..");

describe("MasterHRMS Mobile Topbar Responsiveness Regression Guards", () => {
  it("prevents master-hrms.css from hiding ThemeToggle icon spans or notification badges on mobile", () => {
    const css = fs.readFileSync(path.join(CMS_ROOT, "src/styles/master-hrms.css"), "utf8");
    expect(css).not.toContain(".topbar-menu .header-item span:not(.sr-only)");
    expect(css).toContain("overflow: hidden !important;");
    expect(css).toContain("flex: 1 1 auto !important;");
    expect(css).toContain("max-width: 140px !important;");
  });

  it("keeps WorkspaceShell topbar uncluttered on <768px phones with 44px touch targets and profile-menu overflow controls", () => {
    const ws = fs.readFileSync(path.join(CMS_ROOT, "src/components/layout/WorkspaceShell.tsx"), "utf8");
    // Mobile hamburger, copilot, search, avatar use 44px tap targets
    expect(ws).toContain('id="mobile_btn"');
    expect(ws).toContain("size-11 shrink-0");
    // Left brand wrapper shrinks safely on 360px screens
    expect(ws).toContain("min-w-0 flex-1 lg:flex-initial overflow-hidden");
    expect(ws).toContain("max-w-[118px] sm:max-w-[152px]");
    // TenantSuiteSwitcher hidden in <768px topbar and provided in dropdown
    expect(ws).toContain('className="hidden md:flex mx-1 lg:mx-2 shrink-0"');
    expect(ws).toContain('variant="dropdown"');
    // Common Apps deferred to 2xl so 640-1279px viewports never overflow
    expect(ws).toContain('className="header-item hidden 2xl:flex items-center gap-1"');
  });

  it("keeps SuperShell topbar responsive with constrained mobile logo and lg-gated fullscreen control", () => {
    const ss = fs.readFileSync(path.join(CMS_ROOT, "src/components/layout/SuperShell.tsx"), "utf8");
    expect(ss).toContain("min-w-0 flex-1 lg:flex-initial overflow-hidden");
    expect(ss).toContain("max-w-[124px] sm:max-w-[160px]");
    expect(ss).toMatch(/hidden lg:flex[\s\S]*?id="btn_fullscreen"/);
  });

  it("keeps public marketing Navbar, MobileMenu, Notification Bell, and addon sub-nav headers mobile-safe", () => {
    const navbar = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/shared/layout/navbar/navbar.tsx"),
      "utf8",
    );
    expect(navbar).toContain("w-[calc(100%-1rem)]");
    expect(navbar).toContain("max-w-[148px]");

    const mobileMenu = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/shared/layout/mobile-menu/mobile-menu.tsx"),
      "utf8",
    );
    expect(mobileMenu).toContain("h-dvh");

    const notif = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/realtime-notification-drawer.tsx"),
      "utf8",
    );
    expect(notif).toContain("size-11");
    expect(notif).toContain("w-[calc(100vw-1rem)]");

    const webhookNav = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/addons/webhook-nav-header.tsx"),
      "utf8",
    );
    expect(webhookNav).toContain("overflow-x-auto");

    const aiNav = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/ai/ai-assistant-nav-header.tsx"),
      "utf8",
    );
    expect(aiNav).toContain("overflow-x-auto");
  });
});
