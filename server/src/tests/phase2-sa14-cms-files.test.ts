import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-14: CMS, Blogs & Files Backend Hardening", () => {
  const cmsRoutesPath = path.resolve(__dirname, "../routes/cms.routes.ts");
  let cmsSrc = "";

  beforeAll(() => {
    cmsSrc = fs.readFileSync(cmsRoutesPath, "utf8");
  });

  it("P2-SA14-001: scopes GET/PUT/DELETE /blogs/:id strictly to blog-* / resource-blogs and blocks internal slugs", () => {
    const getIdx = cmsSrc.indexOf('cmsRouter.get("/blogs/:id"');
    const postIdx = cmsSrc.indexOf('cmsRouter.post("/blogs"');
    expect(getIdx).toBeGreaterThan(-1);
    expect(postIdx).toBeGreaterThan(getIdx);

    const getBlock = cmsSrc.slice(getIdx, postIdx);
    expect(getBlock).toContain('startsWith: "blog-"');
    expect(getBlock).toContain('slug: "resource-blogs"');
    expect(getBlock).toContain("isInternalCmsSlug(blog.slug)");

    const putIdx = cmsSrc.indexOf('cmsRouter.put("/blogs/:id"');
    const delIdx = cmsSrc.indexOf('cmsRouter.delete("/blogs/:id"');
    const putBlock = cmsSrc.slice(putIdx, delIdx);
    expect(putBlock).toContain('startsWith: "blog-"');
    expect(putBlock).toContain("isInternalCmsSlug(existing.slug)");

    const delBlock = cmsSrc.slice(delIdx, delIdx + 1200);
    expect(delBlock).toContain('startsWith: "blog-"');
    expect(delBlock).toContain("PROTECTED_CMS_SLUGS.has(existing.slug)");
  });

  it("P2-SA14-002: recognizes HttpOnly auth cookie in cmsRouter.use, redacts GET /pages, and strips secrets on PUT /pages/:slug", () => {
    expect(cmsSrc).toContain("extractRequestAuthToken(req)");
    expect(cmsSrc).toContain("redactPlatformSettingsContent");
    expect(cmsSrc).toContain("stripSecretsFromPlatformCmsContent");

    const listIdx = cmsSrc.indexOf('cmsRouter.get("/pages"');
    const byIdIdx = cmsSrc.indexOf('cmsRouter.get("/pages/by-id/:id"');
    const listBlock = cmsSrc.slice(listIdx, byIdIdx);
    expect(listBlock).toContain("redactPlatformSettingsContent");

    const putSlugIdx = cmsSrc.indexOf('cmsRouter.put(["/pages/:slug"');
    const delSlugIdx = cmsSrc.indexOf('cmsRouter.delete("/pages/:slug"');
    expect(putSlugIdx).toBeGreaterThan(-1);
    const putSlugBlock = cmsSrc.slice(putSlugIdx, delSlugIdx);
    expect(putSlugBlock).toContain("stripSecretsFromPlatformCmsContent");
  });

  it("P2-SA14-004: protects critical system slugs on DELETE /pages/:slug and logs super admin audit events", () => {
    expect(cmsSrc).toContain('"system-platform-integrations"');
    expect(cmsSrc).toContain('"system-platform-digital-wallet"');
    expect(cmsSrc).toContain('"system-support-agents"');
    expect(cmsSrc).toContain('"system-sla-policies"');
    expect(cmsSrc).toContain('"system-escalation-rules"');

    const delSlugIdx = cmsSrc.indexOf('cmsRouter.delete("/pages/:slug"');
    const delBlock = cmsSrc.slice(delSlugIdx, delSlugIdx + 1000);
    expect(delBlock).toContain("PROTECTED_CMS_SLUGS.has(slug) || isInternalCmsSlug(slug)");
    expect(delBlock).toContain("409");
    expect(delBlock).toContain("writeSuperAuditLog");

    expect(cmsSrc).toContain('action: "cms.blog_create"');
    expect(cmsSrc).toContain('action: "cms.blog_update"');
    expect(cmsSrc).toContain('action: "cms.blog_delete"');
    expect(cmsSrc).toContain('action: "cms.page_upsert"');
    expect(cmsSrc).toContain('action: "cms.page_delete"');
  });
});
