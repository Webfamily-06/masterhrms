"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NsdlFvuRunnerService = void 0;
const child_process_1 = require("child_process");
const fs_1 = __importDefault(require("fs"));
const os_1 = __importDefault(require("os"));
const path_1 = __importDefault(require("path"));
const util_1 = require("util");
const execFileAsync = (0, util_1.promisify)(child_process_1.execFile);
class NsdlFvuRunnerService {
    static async checkJavaVersion(javaBin = process.env.NSDL_FVU_JAVA_BIN || "java") {
        try {
            const { stdout, stderr } = await execFileAsync(javaBin, ["-version"], { timeout: 10_000 });
            const raw = `${stdout || ""}\n${stderr || ""}`.trim();
            const firstLine = raw.split(/\r?\n/)[0] || null;
            return { ok: true, version: firstLine };
        }
        catch {
            return { ok: false, version: null };
        }
    }
    /**
     * Validates prerequisites and stages immutable copies of Form 24Q `.txt` and `.csi` files
     * for execution in the official Protean/NSDL FVU standalone GUI utility.
     * Never mutates original files and never fabricates `.fvu` output.
     */
    static async prepareOfficialFvuValidation(input) {
        const javaBin = input.javaBin || process.env.NSDL_FVU_JAVA_BIN || "java";
        const fvuJarPath = input.fvuJarPath || process.env.NSDL_FVU_JAR_PATH || null;
        if (!input.form24qTxtPath || !fs_1.default.existsSync(input.form24qTxtPath)) {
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
        const txtContent = fs_1.default.readFileSync(input.form24qTxtPath, "utf8");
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
                fvuJarExists: Boolean(fvuJarPath && fs_1.default.existsSync(fvuJarPath)),
                preservedOriginalInput: input.form24qTxtPath,
                message: "Java runtime not found. Install JRE/JDK and configure NSDL_FVU_JAVA_BIN.",
            };
        }
        const jarExists = Boolean(fvuJarPath && fs_1.default.existsSync(fvuJarPath));
        if (!jarExists) {
            return {
                status: "binary_missing",
                fvuValidated: false,
                javaBinary: javaBin,
                javaVersion: javaCheck.version,
                fvuJarPath,
                fvuJarExists: false,
                preservedOriginalInput: input.form24qTxtPath,
                message: "Official Protean/NSDL TDS_FVU_STANDALONE.jar is not installed or NSDL_FVU_JAR_PATH is unset. Cannot simulate official FVU validation.",
            };
        }
        if (input.csiFilePath && !fs_1.default.existsSync(input.csiFilePath)) {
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
        const stageDir = fs_1.default.mkdtempSync(path_1.default.join(os_1.default.tmpdir(), "masterhrms-fvu-"));
        const stagedInputPath = path_1.default.join(stageDir, path_1.default.basename(input.form24qTxtPath));
        fs_1.default.copyFileSync(input.form24qTxtPath, stagedInputPath);
        let stagedCsiPath;
        if (input.csiFilePath) {
            stagedCsiPath = path_1.default.join(stageDir, path_1.default.basename(input.csiFilePath));
            fs_1.default.copyFileSync(input.csiFilePath, stagedCsiPath);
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
            message: "Official Protean/NSDL FVU JAR is GUI-only (no official headless CLI arguments). Open the JAR with Java inside its extracted directory and validate the staged input/CSI copies.",
        };
    }
}
exports.NsdlFvuRunnerService = NsdlFvuRunnerService;
