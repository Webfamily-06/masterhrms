import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pageTabsStore } from "../lib/page-tabs-store.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cmsRoot = path.resolve(__dirname, "..");

test.beforeEach(() => {
  pageTabsStore.reset();
});

test.afterEach(() => {
  pageTabsStore.reset();
});

test("registers child TabsTrigger items deterministically when child effects run before parent Tabs registerOwner", () => {
  const selected: string[] = [];

  // React runs child effects bottom-up before parent effects
  pageTabsStore.upsertItem("owner-1", { value: "overview", label: "Overview" });
  pageTabsStore.upsertItem("owner-1", { value: "policies", label: "Policies" });
  pageTabsStore.upsertItem("owner-1", { value: "audit", label: "Audit Log", disabled: true });

  // Before owner registers, snapshot exposes no premature items
  assert.equal(pageTabsStore.getSnapshot().ownerId, null);
  assert.deepEqual(pageTabsStore.getSnapshot().items, []);

  // Parent <Tabs> effect registers owner
  const unregisterOwner = pageTabsStore.registerOwner(
    "owner-1",
    (val) => selected.push(val),
    "overview",
  );

  const snap = pageTabsStore.getSnapshot();
  assert.equal(snap.ownerId, "owner-1");
  assert.equal(snap.active, "overview");
  assert.deepEqual(snap.items, [
    { value: "overview", label: "Overview" },
    { value: "policies", label: "Policies" },
    { value: "audit", label: "Audit Log", disabled: true },
  ]);

  snap.select("policies");
  assert.deepEqual(selected, ["policies"]);

  unregisterOwner();
  assert.equal(pageTabsStore.getSnapshot().ownerId, null);
  assert.deepEqual(pageTabsStore.getSnapshot().items, []);
});

test("registers items identically when parent registerOwner runs before child upsertItem", () => {
  const unregisterOwner = pageTabsStore.registerOwner("owner-parent-first", () => {}, "general");
  pageTabsStore.upsertItem("owner-parent-first", { value: "general", label: "General" });
  pageTabsStore.upsertItem("owner-parent-first", { value: "security", label: "Security" });

  const snap = pageTabsStore.getSnapshot();
  assert.equal(snap.ownerId, "owner-parent-first");
  assert.equal(snap.active, "general");
  assert.deepEqual(snap.items, [
    { value: "general", label: "General" },
    { value: "security", label: "Security" },
  ]);

  unregisterOwner();
});

test("survives React StrictMode double-mount cleanup in both parent-first and child-first teardown orders", () => {
  // Cycle 1: child effects -> parent effect
  pageTabsStore.upsertItem("strict-id", { value: "a", label: "Tab A" });
  pageTabsStore.upsertItem("strict-id", { value: "b", label: "Tab B" });
  const unmountParent1 = pageTabsStore.registerOwner("strict-id", () => {}, "a");
  assert.equal(pageTabsStore.getSnapshot().items.length, 2);

  // StrictMode cleanup (parent cleans up before children)
  unmountParent1();
  pageTabsStore.removeItem("strict-id", "a");
  pageTabsStore.removeItem("strict-id", "b");

  // Cycle 2: child effects -> parent effect
  pageTabsStore.upsertItem("strict-id", { value: "a", label: "Tab A" });
  pageTabsStore.upsertItem("strict-id", { value: "b", label: "Tab B" });
  const unmountParent2 = pageTabsStore.registerOwner("strict-id", () => {}, "a");

  assert.deepEqual(
    pageTabsStore.getSnapshot().items.map((i) => i.value),
    ["a", "b"],
  );

  // Teardown (children clean up before parent)
  pageTabsStore.removeItem("strict-id", "a");
  pageTabsStore.removeItem("strict-id", "b");
  unmountParent2();
  assert.deepEqual(pageTabsStore.getSnapshot().items, []);
});

test("handles pending item updates and removals before owner registration", () => {
  pageTabsStore.upsertItem("owner-buf", { value: "a", label: "Draft" });
  pageTabsStore.upsertItem("owner-buf", { value: "b", label: "Temp" });
  pageTabsStore.upsertItem("owner-buf", { value: "a", label: "Published" });
  pageTabsStore.removeItem("owner-buf", "b");

  const unmount = pageTabsStore.registerOwner("owner-buf", () => {}, "a");
  assert.deepEqual(pageTabsStore.getSnapshot().items, [{ value: "a", label: "Published" }]);
  unmount();
});

test("applies pending URL tab once parent registers buffered child triggers", async () => {
  const activated: string[] = [];
  pageTabsStore.setUrlTab("billing");

  pageTabsStore.upsertItem("owner-url", { value: "profile", label: "Profile" });
  pageTabsStore.upsertItem("owner-url", { value: "billing", label: "Billing" });
  const unmount = pageTabsStore.registerOwner(
    "owner-url",
    (val) => {
      activated.push(val);
      pageTabsStore.updateOwner("owner-url", { active: val });
    },
    "profile",
  );

  await Promise.resolve();
  assert.deepEqual(activated, ["billing"]);
  assert.equal(pageTabsStore.getSnapshot().active, "billing");
  unmount();
});

test("isolates buffered child triggers of incoming page owner from currently active owner", () => {
  const unmountPage1 = pageTabsStore.registerOwner("page-1", () => {}, "p1-a");
  pageTabsStore.upsertItem("page-1", { value: "p1-a", label: "Page 1 A" });

  // Incoming page-2 child effects run before page-1 unmounts
  pageTabsStore.upsertItem("page-2", { value: "p2-a", label: "Page 2 A" });
  pageTabsStore.upsertItem("page-2", { value: "p2-b", label: "Page 2 B" });

  // Page 1 remains untouched while mounted
  assert.equal(pageTabsStore.getSnapshot().ownerId, "page-1");
  assert.deepEqual(pageTabsStore.getSnapshot().items, [{ value: "p1-a", label: "Page 1 A" }]);

  // Route transition completes: page-1 unmounts and page-2 registers
  unmountPage1();
  const unmountPage2 = pageTabsStore.registerOwner("page-2", () => {}, "p2-a");

  assert.equal(pageTabsStore.getSnapshot().ownerId, "page-2");
  assert.deepEqual(
    pageTabsStore.getSnapshot().items.map((i) => i.value),
    ["p2-a", "p2-b"],
  );
  unmountPage2();
});

test("tabs.tsx uses isomorphic layout effect and passes active state without eslint disables", () => {
  const tabsSrc = fs.readFileSync(path.join(cmsRoot, "components/ui/tabs.tsx"), "utf8");
  assert.equal(tabsSrc.includes("useIsomorphicLayoutEffect"), true);
  assert.equal(tabsSrc.includes("eslint-disable-next-line react-hooks/exhaustive-deps"), false);
  assert.equal(tabsSrc.includes("pageTabsStore.registerOwner"), true);
});
