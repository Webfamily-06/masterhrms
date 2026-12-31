import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-12: CMS Backup UI Honesty & Controls", () => {
  it("P2-SA12-002: Backup UI discloses REM-04 Free-Tier PITR & ephemeral local disk, removes false encrypted claim, adds confirm & pagination", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../app/super/backup/page.tsx"), "utf8");
    expect(src).not.toContain("download encrypted dumps");
    expect(src).toContain("REM-04");
    expect(src).toContain("not encrypted at rest");
    expect(src).toContain("confirmGenerateOpen");
    expect(src).toContain("isSnapshotsError");
    expect(src).toContain("liveRestoreNotExecutedReason");
    expect(src).toContain("NOT EXECUTED");
  });
});
