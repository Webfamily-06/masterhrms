"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TracesMergeService = void 0;
const child_process_1 = require("child_process");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const util_1 = require("util");
const execFileAsync = (0, util_1.promisify)(child_process_1.execFile);
/**
 * FIX-019: Node wrapper invoking `server/scripts/traces_part_a_merge.py` (uses Python `zipfile` + `pypdf`).
 * Preserves original files, prevents shell injection via `execFile`, and NEVER simulates merge success.
 */
class TracesMergeService {
    static SCRIPT_PATH = path_1.default.resolve(__dirname, "../../../scripts/traces_part_a_merge.py");
    static async mergePartAZipWithPartB(input) {
        if (!fs_1.default.existsSync(this.SCRIPT_PATH)) {
            return { status: "dependency_missing", merged: false, error: "traces_part_a_merge.py script not found." };
        }
        if (!fs_1.default.existsSync(input.tracesZipPath)) {
            return { status: "invalid_input", merged: false, error: "TRACES Part A ZIP file not found." };
        }
        if (!fs_1.default.existsSync(input.partBDir)) {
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
            return JSON.parse(String(stdout || "{}").trim());
        }
        catch (err) {
            // Script prints structured JSON even on exit code 2 (missing pypdf)
            if (err?.stdout) {
                try {
                    return JSON.parse(String(err.stdout).trim());
                }
                catch { }
            }
            return {
                status: "dependency_missing",
                merged: false,
                error: err?.message || "Failed to execute Python TRACES PDF merger.",
            };
        }
    }
}
exports.TracesMergeService = TracesMergeService;
