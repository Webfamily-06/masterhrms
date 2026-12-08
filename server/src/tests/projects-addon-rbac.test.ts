import { describe, it, expect } from "vitest";
import { getAllPermissionDefinitions, ERP_MODULES } from "../lib/erp-modules.js";
import { getRelatedSlugs } from "../routes/addons.routes.js";
import { CANONICAL_CATALOG_REGISTRY } from "../services/unified-catalog.service.js";
import {
  DEFAULT_INTEGRATION_CATALOG,
  DEFAULT_TAGS_CATALOG,
  DEFAULT_TASK_STATES,
  hasSuperAdminRole,
  personMatchesTaskList,
} from "../routes/projects-workspace.routes.js";

describe("Projects Workspace Add-on — RBAC Matrix & Catalog Registration", () => {
  it("registers complete page-by-page CRUD permissions under project module", () => {
    const projectModule = ERP_MODULES.find((m) => m.key === "project");
    expect(projectModule).toBeDefined();
    expect(projectModule?.route).toBe("/projects");

    const codes = new Set(getAllPermissionDefinitions().map((p) => p.code));
    const expected = [
      "project.dashboard.view",
      "project.projects.view",
      "project.projects.create",
      "project.projects.edit",
      "project.projects.delete",
      "project.projects.manage",
      "project.tasks.view",
      "project.tasks.create",
      "project.tasks.edit",
      "project.tasks.delete",
      "project.tasks.manage",
      "project.milestones.view",
      "project.discussions.view",
      "project.discussions.create",
      "project.discussions.manage",
      "project.members.view",
      "project.members.manage",
      "project.files.view",
      "project.files.create",
      "project.files.edit",
      "project.files.delete",
      "project.notifications.view",
      "project.notifications.manage",
      "project.integrations.view",
      "project.integrations.manage",
      "project.analytics.view",
    ];
    for (const code of expected) {
      expect(codes.has(code)).toBe(true);
    }
  });

  it("registers Projects Workspace in Unified Catalog & resolves project add-on aliases", () => {
    const entry = CANONICAL_CATALOG_REGISTRY.find((c) => c.slug === "projects");
    expect(entry).toBeDefined();
    expect(entry?.navigationRoute).toBe("/projects");

    const related = getRelatedSlugs("projects");
    expect(related).toContain("projects");
    expect(related).toContain("project-workspace");
  });

  it("ships default Kanban states, tags, and all 10 Management & Communications integrations", () => {
    expect(DEFAULT_TASK_STATES.map((s) => s.key)).toEqual(["todo", "in_progress", "done"]);
    expect(DEFAULT_TAGS_CATALOG.length).toBeGreaterThanOrEqual(5);
    expect(DEFAULT_INTEGRATION_CATALOG.map((i) => i.providerKey)).toEqual([
      "github",
      "clickup",
      "asana",
      "jira",
      "trello",
      "microsoft_todo",
      "wrike",
      "slack",
      "telegram",
      "whatsapp",
    ]);
  });

  it("identifies super_admin variants to strictly exclude from organization projects", () => {
    expect(hasSuperAdminRole(["super_admin"])).toBe(true);
    expect(hasSuperAdminRole([{ role: "Super Admin" }])).toBe(true);
    expect(hasSuperAdminRole([{ role: "superadministrator" }])).toBe(true);
    expect(hasSuperAdminRole(["hr_admin", "employee"])).toBe(false);
    expect(hasSuperAdminRole([])).toBe(false);
  });

  it("matches assigned employees & viewers by userId or normalized email for portal visibility", () => {
    const assignees = [
      { userId: "emp-u1", email: "Priya@Acme.com", name: "Priya" },
      { userId: null, email: "arjun@acme.com", name: "Arjun" },
    ];
    expect(personMatchesTaskList(assignees, "emp-u1", "other@acme.com")).toBe(true);
    expect(personMatchesTaskList(assignees, "wrong-id", "priya@acme.com")).toBe(true);
    expect(personMatchesTaskList(assignees, null, "ARJUN@ACME.COM")).toBe(true);
    expect(personMatchesTaskList(assignees, "other-id", "outsider@other.com")).toBe(false);
    expect(personMatchesTaskList([], "emp-u1", "priya@acme.com")).toBe(false);
  });
});
