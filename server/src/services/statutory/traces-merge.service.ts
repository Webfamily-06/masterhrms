import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export interface TracesMergeResult {
  status: "ok" | "dependency_missing" | "invalid_input" | "error";
  merged: boolean;
  mergedCount?: number;
  mergedFiles?: Array<{ pan: string; outputPath: string }>;
  unmatchedPartA?: string[];
  originalsPreserved?: boolean;
  error?: string;
}

/**
 * FIX-019: Node wrapper invoking `server/scripts/traces_part_a_merge.py` (uses Python `zipfile` + `pypdf`).
 * Preserves original files, prevents shell injection via `execFile`, and NEVER simulates merge success.
 */
export class TracesMergeService {
  private static readonly SCRIPT_PATH = path.resolve(__dirname, "../../../scripts/traces_part_a_merge.py");

  static async mergePartAZipWithPartB(input: {
    tracesZipPath: string;
    partBDir: string;
    outputDir: string;
    zipPassword?: string;
    pythonBin?: string;
  }): Promise<TracesMergeResult> {
    if (!fs.existsSync(this.SCRIPT_PATH)) {
      return { status: "dependency_missing", merged: false, error: "traces_part_a_merge.py script not found." };
    }
    if (!fs.existsSync(input.tracesZipPath)) {
      return { status: "invalid_input", merged: false, error: "TRACES Part A ZIP file not found." };
    }
    if (!fs.existsSync(input.partBDir)) {
      return { status: "invalid_input", merged: false, error: "Part B directory not found." };
    }

    const pythonBin = input.pythonBin || process.env.TRACES_PYTHON_BIN || (process.platform === "win32" ? "py" : "python3");
    const args = [
      this.SCRIPT_PATH,
      "--traces-zip",
      input.tracesZipPath,
      "--part-b-dir",
      input.partBDir,
      "--output-dir",
      input.outputDir,
    ];
    if (input.zipPassword) {
      args.push("--password", input.zipPassword);
    }

    try {
      const { stdout } = await execFileAsync(pythonBin, args, { timeout: 60_000 });
      return JSON.parse(String(stdout || "{}").trim()) as TracesMergeResult;
    } catch (err: any) {
      // Script prints structured JSON even on exit code 2 (missing pypdf)
      if (err?.stdout) {
        try {
          return JSON.parse(String(err.stdout).trim()) as TracesMergeResult;
        } catch {}
      }
      return {
        status: "dependency_missing",
        merged: false,
        error: err?.message || "Failed to execute Python TRACES PDF merger.",
      };
    }
  }
}

