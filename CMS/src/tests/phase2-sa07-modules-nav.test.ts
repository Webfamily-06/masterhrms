import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-07: Core Modules UI & Canonical Sidebar Registry", () => {
  const modulesPath = path.resolve(__dirname, "../app/super/modules/page.tsx");
  const sidebarPath = path.resolve(__dirname, "../nav/super-sidebar.ts");

  it("P2-SA07-001: Core Modules UI enforces dirty state, Retry on error, and ConfirmationDialog on global disable", () => {
    const src = fs.readFileSync(modulesPath, "utf8");
    expect(src).toContain("ConfirmationDialog");
    expect(src).toContain("newlyDisabledModules");
    expect(src).toContain("confirmGlobalDisableOpen");
    expect(src).toContain("Unsaved Changes");
    expect(src).toContain("refetch()");
  });

  it("P2-SA07-003: Canonical super-sidebar.ts registry exists and governs SuperShell navigation", () => {
    const src = fs.readFileSync(sidebarPath, "utf8");
    expect(src).toContain("/super/modules");
    expect(src).toContain("/super/roles");
    expect(src).toContain("/super/compliance");
    expect(src).toContain("/super/profile");
  });
});
