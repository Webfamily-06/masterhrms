import { execFile } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

/**
 * FIX-019: Official Protean (formerly NSDL) e-TDS FVU Utility Integration.
 *
 * IMPORTANT FACT (Verified against official Protean docs):
 * Protean's standalone `TDS_FVU_STANDALONE.jar` (e.g., 9.x) is designed strictly as a
 * Swing GUI utility and does NOT expose official headless CLI arguments for input/output paths.
 * Therefore:
 *   - This service NEVER simulates or fakes official FVU validation success.
 *   - It verifies Java & JAR existence securely via `execFile` (no shell injection),
 *     validates input file integrity in an isolated temp workspace (preserving originals),
 *     and reports exact readiness status so operators/desktop automation know whether the
 *     official FVU binary is installed and requires GUI completion.
 */

export type FvuValidationStatus =
  | "binary_missing"
  | "java_missing"
  | "invalid_input"
  | "gui_only_manual_required"
  | "error";

export interface FvuReadinessResult {
  status: FvuValidationStatus;
  fvuValidated: false;
  javaBinary: string | null;
  javaVersion: string | null;
  fvuJarPath: string | null;
  fvuJarExists: boolean;
  stagedInputPath?: string;
  stagedCsiPath?: string;
  preservedOriginalInput: string;
  message: string;
}

export class NsdlFvuRunnerService {
  static async checkJavaVersion(javaBin = process.env.NSDL_FVU_JAVA_BIN || "java"): Promise<{ ok: boolean; version: string | null }> {
    try {
      const { stdout, stderr } = await execFileAsync(javaBin, ["-version"], { timeout: 10_000 });
      const raw = `${stdout || ""}\n${stderr || ""}`.trim();
      const firstLine = raw.split(/\r?\n/)[0] || null;
      return { ok: true, version: firstLine };
    } catch {
      return { ok: false, version: null };
    }
  }

  /**
   * Validates prerequisites and stages immutable copies of Form 24Q `.txt` and `.csi` files
   * for execution in the official Protean/NSDL FVU standalone GUI utility.
   * Never mutates original files and never fabricates `.fvu` output.
   */
  static async prepareOfficialFvuValidation(input: {
    form24qTxtPath: string;
    csiFilePath?: string;
    fvuJarPath?: string;
    javaBin?: string;
  }): Promise<FvuReadinessResult> {
    const javaBin = input.javaBin || process.env.NSDL_FVU_JAVA_BIN || "java";
    const fvuJarPath = input.fvuJarPath || process.env.NSDL_FVU_JAR_PATH || null;

    if (!input.form24qTxtPath || !fs.existsSync(input.form24qTxtPath)) {
      return {
        status: "invalid_input",
        fvuValidated: false,
        javaBinary: javaBin,
        javaVersion: null,
        fvuJarPath,
        fvuJarExists: false,
        preservedOriginalInput: input.form24qTxtPath,
        message: "Form 24Q input text file does not exist.",
      };
    }

    const txtContent = fs.readFileSync(input.form24qTxtPath, "utf8");
    if (!txtContent.includes("^FH^") || !txtContent.includes("^BH^")) {
      return {
        status: "invalid_input",
        fvuValidated: false,
        javaBinary: javaBin,
        javaVersion: null,
        fvuJarPath,
        fvuJarExists: false,
        preservedOriginalInput: input.form24qTxtPath,
        message: "Input file is missing mandatory NSDL FH/BH header records.",
      };
    }

    const javaCheck = await this.checkJavaVersion(javaBin);
    if (!javaCheck.ok) {
      return {
        status: "java_missing",
        fvuValidated: false,
        javaBinary: javaBin,
        javaVersion: null,
        fvuJarPath,
        fvuJarExists: Boolean(fvuJarPath && fs.existsSync(fvuJarPath)),
        preservedOriginalInput: input.form24qTxtPath,
        message: "Java runtime not found. Install JRE/JDK and configure NSDL_FVU_JAVA_BIN.",
      };
    }

    const jarExists = Boolean(fvuJarPath && fs.existsSync(fvuJarPath));
    if (!jarExists) {
      return {
        status: "binary_missing",
        fvuValidated: false,
        javaBinary: javaBin,
        javaVersion: javaCheck.version,
        fvuJarPath,
        fvuJarExists: false,
        preservedOriginalInput: input.form24qTxtPath,
        message:
          "Official Protean/NSDL TDS_FVU_STANDALONE.jar is not installed or NSDL_FVU_JAR_PATH is unset. Cannot simulate official FVU validation.",
      };
    }

    if (input.csiFilePath && !fs.existsSync(input.csiFilePath)) {
      return {
        status: "invalid_input",
        fvuValidated: false,
        javaBinary: javaBin,
        javaVersion: javaCheck.version,
        fvuJarPath,
        fvuJarExists: true,
        preservedOriginalInput: input.form24qTxtPath,
        message: "Provided .csi Challan Status Inquiry file does not exist.",
      };
    }

    // Stage immutable copies in an isolated temp directory (never overwrite original files)
    const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), "masterhrms-fvu-"));
    const stagedInputPath = path.join(stageDir, path.basename(input.form24qTxtPath));
    fs.copyFileSync(input.form24qTxtPath, stagedInputPath);

    let stagedCsiPath: string | undefined;
    if (input.csiFilePath) {
      stagedCsiPath = path.join(stageDir, path.basename(input.csiFilePath));
      fs.copyFileSync(input.csiFilePath, stagedCsiPath);
    }

    return {
      status: "gui_only_manual_required",
      fvuValidated: false,
      javaBinary: javaBin,
      javaVersion: javaCheck.version,
      fvuJarPath,
      fvuJarExists: true,
      stagedInputPath,
      stagedCsiPath,
      preservedOriginalInput: input.form24qTxtPath,
      message:
        "Official Protean/NSDL FVU JAR is GUI-only (no official headless CLI arguments). Open the JAR with Java inside its extracted directory and validate the staged input/CSI copies.",
    };
  }
}

