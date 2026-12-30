import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const CMS_ROOT = path.resolve(__dirname, "../..");

describe("coss ui (Base UI) Phase C-0 + C-1 Foundation & MasterHRMS UX Compliance", () => {
  it("installs @base-ui/react, registers @coss in components.json, and enforces root stacking isolation", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(CMS_ROOT, "package.json"), "utf8"));
    expect(pkg.dependencies["@base-ui/react"]).toBeDefined();

    const componentsJson = JSON.parse(fs.readFileSync(path.join(CMS_ROOT, "components.json"), "utf8"));
    expect(componentsJson.registries?.["@coss"]).toBe("https://coss.com/ui/r/{name}.json");

    const layoutTsx = fs.readFileSync(path.join(CMS_ROOT, "src/app/layout.tsx"), "utf8");
    expect(layoutTsx).toMatch(/<body[^>]*className="[^"]*\bisolate\b/);
  });

  it("isolates all 11 coss ui primitives under src/components/coss/ with zero leftover registry paths", () => {
    const cossDir = path.join(CMS_ROOT, "src/components/coss");
    const expected = [
      "button.tsx",
      "combobox.tsx",
      "dialog.tsx",
      "field.tsx",
      "fieldset.tsx",
      "index.ts",
      "input.tsx",
      "label.tsx",
      "menu.tsx",
      "number-field.tsx",
      "scroll-area.tsx",
      "spinner.tsx",
    ];
    for (const file of expected) {
      const fullPath = path.join(cossDir, file);
      expect(fs.existsSync(fullPath)).toBe(true);
      const src = fs.readFileSync(fullPath, "utf8");
      expect(src).not.toContain("@/registry/default/");
    }
  });

  it("enforces MasterHRMS mandatory UX overrides (44px tap targets, 16px inputs, 4px proximity, z-index parity, red destructive text)", () => {
    const cossDir = path.join(CMS_ROOT, "src/components/coss");

    const numberField = fs.readFileSync(path.join(cossDir, "number-field.tsx"), "utf8");
    expect(numberField).toContain("min-h-11 min-w-11");
    expect(numberField).toContain("text-base");
    expect(numberField).not.toContain("sm:text-sm");
    expect(numberField).toContain("gap-1");

    const input = fs.readFileSync(path.join(cossDir, "input.tsx"), "utf8");
    expect(input).toContain("min-h-11");
    expect(input).toContain("text-base");
    expect(input).not.toContain("sm:text-sm");

    const button = fs.readFileSync(path.join(cossDir, "button.tsx"), "utf8");
    expect(button).toContain("min-h-11");
    expect(button).not.toContain("text-destructive-foreground");

    const field = fs.readFileSync(path.join(cossDir, "field.tsx"), "utf8");
    expect(field).toContain("gap-1");
    expect(field).toContain("text-destructive");
    expect(field).not.toContain("text-destructive-foreground");

    const dialog = fs.readFileSync(path.join(cossDir, "dialog.tsx"), "utf8");
    expect(dialog).toContain("z-[10000]");
    expect(dialog).toContain("z-[10001]");

    const combobox = fs.readFileSync(path.join(cossDir, "combobox.tsx"), "utf8");
    expect(combobox).toContain("z-[10050]");
    expect(combobox).toContain("min-h-11");

    const menu = fs.readFileSync(path.join(cossDir, "menu.tsx"), "utf8");
    expect(menu).toContain("z-[10050]");
    expect(menu).toContain("min-h-11");
    expect(menu).not.toContain("text-destructive-foreground");
  });

  it("pilots Base UI NumberField + Field on both Indian statutory payroll calculators", () => {
    const ctcCalc = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/tools/ctc-payroll-calculator/page.tsx"),
      "utf8",
    );
    expect(ctcCalc).toContain('from \'@/components/coss\'');
    expect(ctcCalc).toContain("NumberField");
    expect(ctcCalc).toContain('locale="en-IN"');

    const pfCalc = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/tools/pf-esi-gratuity-calculator/page.tsx"),
      "utf8",
    );
    expect(pfCalc).toContain('from \'@/components/coss\'');
    expect(pfCalc).toContain("NumberField");
    expect(pfCalc).toContain('locale="en-IN"');
  });
});
