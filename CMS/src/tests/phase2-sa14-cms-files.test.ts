import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-14: CMS, Blogs & Files Frontend Verification", () => {
  it("P2-SA14-003: Unified File Manager sends credentials:'include' and checks res.ok on Batch ZIP and Malware Scan", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../components/apps/file-manager/unified-file-manager.tsx"),
      "utf8"
    );
    const zipIdx = src.indexOf("const handleBatchDownloadZip");
    const scanIdx = src.indexOf("const handleBatchScan");
    const starIdx = src.indexOf("const handleToggleStar");

    const zipBlock = src.slice(zipIdx, scanIdx);
    expect(zipBlock).toContain('credentials: "include"');

    const scanBlock = src.slice(scanIdx, starIdx);
    expect(scanBlock).toContain('credentials: "include"');
    expect(scanBlock).toContain("if (!res.ok)");
  });

  it("P2-SA14-004 & P2-SA14-005: CMS Studio protects all live system slugs, adds grid actions/pagination, and guards filtered reorder", () => {
    const cmsSrc = fs.readFileSync(path.resolve(__dirname, "../app/super/cms/page.tsx"), "utf8");
    expect(cmsSrc).toContain('"system-platform-integrations"');
    expect(cmsSrc).toContain('"system-platform-digital-wallet"');
    expect(cmsSrc).toContain('"system-support-agents"');
    expect(cmsSrc).toContain('"system-sla-policies"');
    expect(cmsSrc).toContain('"system-escalation-rules"');
    expect(cmsSrc).toContain("isFaqFilterActive");
    expect(cmsSrc).toContain("isTestimonialsFilterActive");
    expect(cmsSrc).toContain("isFaqError");
    expect(cmsSrc).toContain("isTestimonialsError");

    const guideSrc = fs.readFileSync(path.resolve(__dirname, "../components/cms/guide-manager-studio.tsx"), "utf8");
    expect(guideSrc).toContain("isFilterActive");
    expect(guideSrc).toContain("slugManuallyEdited");
    expect(guideSrc).toContain("isError");

    const csSrc = fs.readFileSync(path.resolve(__dirname, "../app/super/case-studies/page.tsx"), "utf8");
    expect(csSrc).toContain("/cms/pages/by-id/");
    expect(csSrc).toContain("slugManuallyEdited");
    expect(csSrc).toContain("1.5 * 1024 * 1024");
    expect(csSrc).toContain("isError");

    const enqSrc = fs.readFileSync(path.resolve(__dirname, "../app/super/enquiries/page.tsx"), "utf8");
    expect(enqSrc).toContain("paginatedEnquiries");
    expect(enqSrc).toContain("isError");
  });

  it("P2-SA14-006: Blog Manager Studio reads ?category= deep-link, removes dead inline editor modal, and surfaces errors", () => {
    const blogSrc = fs.readFileSync(path.resolve(__dirname, "../components/cms/blog-manager-studio.tsx"), "utf8");
    expect(blogSrc).toContain("new URLSearchParams(window.location.search).get('category')");
    expect(blogSrc).not.toContain("Reference A: Blog Settings & Publication Editor Dialog");
    expect(blogSrc).toContain("isBlogsError");
    expect(blogSrc).toContain("Automation Insights");

    const catSrc = fs.readFileSync(path.resolve(__dirname, "../app/super/blogs/categories/page.tsx"), "utf8");
    expect(catSrc).toContain("isCatsError");

    const idSrc = fs.readFileSync(path.resolve(__dirname, "../app/super/blogs/[id]/page.tsx"), "utf8");
    expect(idSrc).toContain("router.replace(");
  });
});
