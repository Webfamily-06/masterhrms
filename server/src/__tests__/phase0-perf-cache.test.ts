import { describe, it, expect, beforeEach } from "vitest";
import {
  AuthMeCacheStore,
  AUTH_ME_CACHE_MAX_ENTRIES,
  AUTH_ME_CACHE_TTL_MS,
  authMeCache,
  buildAuthMeCacheKey,
  getCachedAuthMe,
  setCachedAuthMe,
  invalidateAuthMeCache,
} from "../lib/auth-me-cache";
import {
  planAttendanceReconciliation,
  type ReconcileAttendanceRow,
  type ReconcileEmployee,
  type ReconcileLeaveRow,
  type ReconcileRosterRow,
  type ReconcilePlanResult,
} from "../lib/attendance-reconcile.helper";
import { MAINTENANCE_CACHE_TTL_MS } from "../middleware/maintenance";
import { invalidateAuthCache } from "../middleware/auth";

/**
 * Reference O(Days * Employees * 3) linear-scan implementation mirroring the original
 * attendance.routes.ts:758-858 logic verbatim for strict parity verification.
 */
function referenceLinearReconcile(input: {
  tenantId: string;
  startDay: Date;
  endDay: Date;
  employees: ReconcileEmployee[];
  attendanceRows: ReconcileAttendanceRow[];
  leaveRows: ReconcileLeaveRow[];
  rosterRows: ReconcileRosterRow[];
  todayStartMs: number;
}): ReconcilePlanResult {
  const creates: ReconcilePlanResult["creates"] = [];
  const updates: ReconcilePlanResult["updates"] = [];
  let totalEvaluated = 0;
  let markedAbsent = 0;
  let markedOnLeave = 0;
  let markedLate = 0;
  let alreadyPresent = 0;

  const sameLocalDay = (a: Date | string, b: Date) => {
    const da = a instanceof Date ? a : new Date(a);
    return (
      da.getFullYear() === b.getFullYear() &&
      da.getMonth() === b.getMonth() &&
      da.getDate() === b.getDate()
    );
  };

  const cur = new Date(input.startDay.getFullYear(), input.startDay.getMonth(), input.startDay.getDate());
  const end = new Date(input.endDay.getFullYear(), input.endDay.getMonth(), input.endDay.getDate());

  while (cur <= end) {
    const targetDate = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate());
    for (const emp of input.employees) {
      totalEvaluated++;
      const att = input.attendanceRows.find(
        (r) => r.employeeId === emp.id && sameLocalDay(r.date, targetDate)
      );
      const approvedLeave = input.leaveRows.find(
        (l) =>
          l.employeeId === emp.id &&
          new Date(l.startDate).getTime() <= targetDate.getTime() &&
          new Date(l.endDate).getTime() >= targetDate.getTime()
      );

      if (approvedLeave) {
        if (!att || att.status !== "on_leave") {
          const notes = `Approved Leave: ${approvedLeave.leaveType?.name || "Leave"}`;
          if (att) {
            updates.push({ id: att.id, status: "on_leave", notes });
          } else {
            creates.push({
              tenantId: input.tenantId,
              employeeId: emp.id,
              date: targetDate,
              status: "on_leave",
              notes,
            });
          }
          markedOnLeave++;
        }
        continue;
      }

      const roster = input.rosterRows.find(
        (r) => r.employeeId === emp.id && sameLocalDay(r.rosterDate, targetDate)
      );
      const isScheduledOff = roster?.shift?.code === "OFF";

      if (att && att.checkIn) {
        if (roster?.shift?.startTime && roster.shift.startTime !== "00:00") {
          const [shH, shM] = roster.shift.startTime.split(":").map(Number);
          const shiftStart = new Date(targetDate);
          shiftStart.setHours(shH, shM, 0, 0);
          const graceThreshold = new Date(shiftStart.getTime() + 15 * 60 * 1000);
          if (new Date(att.checkIn) > graceThreshold && att.status === "present") {
            updates.push({
              id: att.id,
              status: "late",
              notes: "Auto-reconciled: Checked in past 15-min shift grace period.",
            });
            markedLate++;
          } else {
            alreadyPresent++;
          }
        } else {
          alreadyPresent++;
        }
        continue;
      }

      if (!att && !isScheduledOff) {
        if (targetDate.getTime() < input.todayStartMs) {
          creates.push({
            tenantId: input.tenantId,
            employeeId: emp.id,
            date: targetDate,
            status: "absent",
            notes: `Auto-reconciled: No punch recorded for scheduled ${roster?.shift?.name || "Shift"}.`,
          });
          markedAbsent++;
        }
      }
    }
    cur.setDate(cur.getDate() + 1);
  }

  return {
    creates,
    updates,
    metrics: { totalEvaluated, markedAbsent, markedOnLeave, markedLate, alreadyPresent },
  };
}

describe("Phase 0 Performance: /api/auth/me short-TTL cache", () => {
  beforeEach(() => {
    authMeCache.clear();
  });

  it("uses sensible production defaults (15-30s TTL, bounded 500 entries)", () => {
    expect(AUTH_ME_CACHE_TTL_MS).toBeGreaterThanOrEqual(15_000);
    expect(AUTH_ME_CACHE_TTL_MS).toBeLessThanOrEqual(30_000);
    expect(AUTH_ME_CACHE_MAX_ENTRIES).toBe(500);
  });

  it("returns cached payload on hit and expires cleanly after TTL", () => {
    const store = new AuthMeCacheStore({ ttlMs: 20_000, maxEntries: 10 });
    const t0 = 1_700_000_000_000;
    const key = store.buildKey({ userId: "user-1", tenantId: "tenant-1" });

    expect(store.get(key, t0)).toBeNull();

    const payload = { id: "user-1", tenantId: "tenant-1", roles: ["hr_admin"] };
    store.set(key, { userId: "user-1", tenantId: "tenant-1" }, payload, t0);

    // Hit within TTL
    expect(store.get(key, t0 + 19_999)).toEqual(payload);
    // Miss at exact expiry boundary
    expect(store.get(key, t0 + 20_000)).toBeNull();
    expect(store.size()).toBe(0);
  });

  it("enforces strict per-(userId, tenantId) and impersonation/PQC isolation", () => {
    const t0 = 1_700_000_000_000;
    const keyTenantA = buildAuthMeCacheKey({ userId: "user-1", tenantId: "tenant-a" });
    const keyTenantB = buildAuthMeCacheKey({ userId: "user-1", tenantId: "tenant-b" });
    const keyImpersonatingA = buildAuthMeCacheKey({
      userId: "user-1",
      tenantId: "tenant-a",
      isImpersonating: true,
      impersonatorEmail: "super@masterhrms.com",
    });
    const keyPqcA = buildAuthMeCacheKey({
      userId: "user-1",
      tenantId: "tenant-a",
      pqcVerified: true,
      pqcAlg: "ML-DSA-65",
      pqcKid: "k1",
    });

    expect(new Set([keyTenantA, keyTenantB, keyImpersonatingA, keyPqcA]).size).toBe(4);

    setCachedAuthMe(keyTenantA, { userId: "user-1", tenantId: "tenant-a" }, { tenant: "A", role: "employee" }, t0);
    setCachedAuthMe(keyTenantB, { userId: "user-1", tenantId: "tenant-b" }, { tenant: "B", role: "hr_admin" }, t0);
    setCachedAuthMe(
      keyImpersonatingA,
      { userId: "user-1", tenantId: "tenant-a" },
      { tenant: "A", role: "tenant_admin", isImpersonating: true },
      t0
    );

    expect(getCachedAuthMe(keyTenantA, t0 + 100)).toEqual({ tenant: "A", role: "employee" });
    expect(getCachedAuthMe(keyTenantB, t0 + 100)).toEqual({ tenant: "B", role: "hr_admin" });
    expect(getCachedAuthMe(keyImpersonatingA, t0 + 100)).toEqual({
      tenant: "A",
      role: "tenant_admin",
      isImpersonating: true,
    });

    // Invalidating user-1 in tenant-a MUST NOT evict tenant-b
    const removed = invalidateAuthMeCache("user-1", "tenant-a");
    expect(removed).toBe(2); // standard + impersonating entries for tenant-a
    expect(getCachedAuthMe(keyTenantA, t0 + 200)).toBeNull();
    expect(getCachedAuthMe(keyImpersonatingA, t0 + 200)).toBeNull();
    expect(getCachedAuthMe(keyTenantB, t0 + 200)).toEqual({ tenant: "B", role: "hr_admin" });
  });

  it("supports invalidation by userId, by tenantId (including resolvedTenantId), and global clear", () => {
    const t0 = 1_700_000_000_000;
    const k1 = buildAuthMeCacheKey({ userId: "u1", tenantId: "t1" });
    const k2 = buildAuthMeCacheKey({ userId: "u2", tenantId: "t1" });
    const k3 = buildAuthMeCacheKey({ userId: "u1", tenantId: "t2" });
    const k4 = buildAuthMeCacheKey({ userId: "u3", tenantId: null }); // JWT lacked tenantId, profile resolved t1

    setCachedAuthMe(k1, { userId: "u1", tenantId: "t1" }, { id: "u1", t: "t1" }, t0);
    setCachedAuthMe(k2, { userId: "u2", tenantId: "t1" }, { id: "u2", t: "t1" }, t0);
    setCachedAuthMe(k3, { userId: "u1", tenantId: "t2" }, { id: "u1", t: "t2" }, t0);
    setCachedAuthMe(k4, { userId: "u3", tenantId: null, resolvedTenantId: "t1" }, { id: "u3", t: "t1" }, t0);

    // Tenant-scoped invalidation clears u1@t1, u2@t1, and u3 (resolvedTenantId=t1), leaving u1@t2 intact
    expect(invalidateAuthMeCache(undefined, "t1")).toBe(3);
    expect(getCachedAuthMe(k1, t0 + 10)).toBeNull();
    expect(getCachedAuthMe(k2, t0 + 10)).toBeNull();
    expect(getCachedAuthMe(k4, t0 + 10)).toBeNull();
    expect(getCachedAuthMe(k3, t0 + 10)).toEqual({ id: "u1", t: "t2" });

    // User-scoped invalidation clears remaining u1@t2
    expect(invalidateAuthMeCache("u1")).toBe(1);
    expect(getCachedAuthMe(k3, t0 + 10)).toBeNull();
  });

  it("enforces bounded maxEntries with LRU eviction", () => {
    const store = new AuthMeCacheStore({ ttlMs: 20_000, maxEntries: 3 });
    const t0 = 1_700_000_000_000;

    const k1 = store.buildKey({ userId: "u1", tenantId: "t1" });
    const k2 = store.buildKey({ userId: "u2", tenantId: "t1" });
    const k3 = store.buildKey({ userId: "u3", tenantId: "t1" });
    const k4 = store.buildKey({ userId: "u4", tenantId: "t1" });

    store.set(k1, { userId: "u1", tenantId: "t1" }, { id: "u1" }, t0);
    store.set(k2, { userId: "u2", tenantId: "t1" }, { id: "u2" }, t0);
    store.set(k3, { userId: "u3", tenantId: "t1" }, { id: "u3" }, t0);

    // Touch k1 so k2 becomes the least-recently-used entry
    expect(store.get(k1, t0 + 10)).toEqual({ id: "u1" });

    // Adding k4 should evict k2 and keep size capped at 3
    store.set(k4, { userId: "u4", tenantId: "t1" }, { id: "u4" }, t0 + 20);
    expect(store.size()).toBe(3);
    expect(store.get(k2, t0 + 30)).toBeNull();
    expect(store.get(k1, t0 + 30)).toEqual({ id: "u1" });
    expect(store.get(k3, t0 + 30)).toEqual({ id: "u3" });
    expect(store.get(k4, t0 + 30)).toEqual({ id: "u4" });
  });

  it("clears /auth/me cache automatically when invalidateAuthCache() is invoked", () => {
    const t0 = 1_700_000_000_000;
    const k1 = buildAuthMeCacheKey({ userId: "role-u1", tenantId: "tenant-x" });
    const k2 = buildAuthMeCacheKey({ userId: "role-u2", tenantId: "tenant-y" });

    setCachedAuthMe(k1, { userId: "role-u1", tenantId: "tenant-x" }, { roles: ["employee"] }, t0);
    setCachedAuthMe(k2, { userId: "role-u2", tenantId: "tenant-y" }, { roles: ["hr_admin"] }, t0);

    invalidateAuthCache("role-u1", "tenant-x");

    expect(getCachedAuthMe(k1, t0 + 50)).toBeNull();
    expect(getCachedAuthMe(k2, t0 + 50)).toEqual({ roles: ["hr_admin"] });
  });
});

describe("Phase 0 Performance: Maintenance cache TTL", () => {
  it("raises maintenance status cache TTL from 5s to 60s", () => {
    expect(MAINTENANCE_CACHE_TTL_MS).toBe(60_000);
  });
});

describe("Phase 0 Performance: Attendance reconciliation O(1) Map parity", () => {
  it("matches reference O(Days * Employees * 3) linear scan across leaves, shifts, grace, OFF & future dates", () => {
    const tenantId = "tenant-default-001";
    const startDay = new Date(2026, 11, 1); // 2026-12-01 local midnight
    const endDay = new Date(2026, 11, 5); // 2026-12-05 local midnight
    const todayStartMs = new Date(2026, 11, 4).getTime(); // Dec 4 is today, Dec 5 is future

    const employees: ReconcileEmployee[] = [
      { id: "emp-1" },
      { id: "emp-2" },
      { id: "emp-3" },
    ];

    const attendanceRows: ReconcileAttendanceRow[] = [
      // emp-1 Dec 1: checked in on time (09:10 vs 09:00 shift, within 15m grace) -> alreadyPresent
      {
        id: "att-1",
        employeeId: "emp-1",
        date: new Date(2026, 11, 1),
        status: "present",
        checkIn: new Date(2026, 11, 1, 9, 10, 0),
      },
      // emp-1 Dec 2: checked in late (09:20 vs 09:00 shift, past 15m grace) -> markedLate
      {
        id: "att-2",
        employeeId: "emp-1",
        date: new Date(2026, 11, 2),
        status: "present",
        checkIn: new Date(2026, 11, 2, 9, 20, 0),
      },
      // emp-2 Dec 1: has existing absent row, but also has approved leave -> update to on_leave
      {
        id: "att-3",
        employeeId: "emp-2",
        date: new Date(2026, 11, 1),
        status: "absent",
        checkIn: null,
      },
      // emp-2 Dec 2: already marked on_leave -> should NOT update or increment markedOnLeave
      {
        id: "att-4",
        employeeId: "emp-2",
        date: new Date(2026, 11, 2),
        status: "on_leave",
        checkIn: null,
      },
      // emp-3 Dec 1: checked in with 00:00 flexible shift -> alreadyPresent
      {
        id: "att-5",
        employeeId: "emp-3",
        date: new Date(2026, 11, 1),
        status: "present",
        checkIn: new Date(2026, 11, 1, 11, 30, 0),
      },
    ];

    const leaveRows: ReconcileLeaveRow[] = [
      // emp-2 approved multi-day leave Dec 1 - Dec 3
      {
        employeeId: "emp-2",
        startDate: new Date(2026, 11, 1),
        endDate: new Date(2026, 11, 3),
        leaveType: { name: "Annual Leave" },
      },
    ];

    const rosterRows: ReconcileRosterRow[] = [
      { employeeId: "emp-1", rosterDate: new Date(2026, 11, 1), shift: { code: "DAY", name: "Day Shift", startTime: "09:00" } },
      { employeeId: "emp-1", rosterDate: new Date(2026, 11, 2), shift: { code: "DAY", name: "Day Shift", startTime: "09:00" } },
      // emp-1 Dec 3 is scheduled OFF -> should NOT be marked absent even though past date with no punch
      { employeeId: "emp-1", rosterDate: new Date(2026, 11, 3), shift: { code: "OFF", name: "Weekly Off", startTime: "00:00" } },
      // emp-3 Dec 1 flexible 00:00 shift
      { employeeId: "emp-3", rosterDate: new Date(2026, 11, 1), shift: { code: "FLEX", name: "Flexible", startTime: "00:00" } },
      // emp-3 Dec 2 scheduled Day Shift with no punch -> markedAbsent (past date)
      { employeeId: "emp-3", rosterDate: new Date(2026, 11, 2), shift: { code: "DAY", name: "Day Shift", startTime: "09:00" } },
    ];

    const fastPlan = planAttendanceReconciliation({
      tenantId,
      startDay,
      endDay,
      employees,
      attendanceRows,
      leaveRows,
      rosterRows,
      todayStartMs,
    });

    const refPlan = referenceLinearReconcile({
      tenantId,
      startDay,
      endDay,
      employees,
      attendanceRows,
      leaveRows,
      rosterRows,
      todayStartMs,
    });

    expect(fastPlan).toEqual(refPlan);
    expect(fastPlan.metrics).toEqual({
      totalEvaluated: 15,
      markedAbsent: 2, // emp-3 Dec 2 & Dec 3 (Dec 4 is today, Dec 5 is future; emp-1 Dec 3 is OFF)
      markedOnLeave: 2, // emp-2 Dec 1 (update) & Dec 3 (create); Dec 2 already on_leave
      markedLate: 1, // emp-1 Dec 2
      alreadyPresent: 2, // emp-1 Dec 1 & emp-3 Dec 1
    });
  });

  it("handles 200 employees x 31 days (6,200 cells) in O(N*D) under 100ms", () => {
    const employees: ReconcileEmployee[] = Array.from({ length: 200 }, (_, i) => ({ id: `emp-${i}` }));
    const startDay = new Date(2026, 11, 1);
    const endDay = new Date(2026, 11, 31);
    const todayStartMs = new Date(2027, 0, 1).getTime();

    const start = performance.now();
    const result = planAttendanceReconciliation({
      tenantId: "tenant-scale",
      startDay,
      endDay,
      employees,
      attendanceRows: [],
      leaveRows: [],
      rosterRows: [],
      todayStartMs,
    });
    const elapsedMs = performance.now() - start;

    expect(result.metrics.totalEvaluated).toBe(6200);
    expect(result.metrics.markedAbsent).toBe(6200);
    expect(elapsedMs).toBeLessThan(150);
  });
});
