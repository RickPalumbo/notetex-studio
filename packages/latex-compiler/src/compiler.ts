import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { sanitizeAssetFilename, sanitizeTikzCode } from "./escape.js";

export interface CompilePdfOptions {
  tex: string;
  assets?: Array<{ filename: string; buffer: Buffer }>;
  tectonicPath?: string;
  offline?: boolean;
  timeoutMs?: number;
}

export interface CompilePdfResult {
  success: boolean;
  pdfBuffer?: Buffer;
  logs: string;
  durationMs: number;
  errorMessage?: string;
}

async function hasTectonicCache(): Promise<boolean> {
  const candidates = [
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "TectonicProject") : "",
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Tectonic") : "",
    path.join(os.homedir(), ".cache", "Tectonic"),
  ].filter(Boolean);

  for (const dir of candidates) {
    try {
      await fs.access(dir);
      return true;
    } catch {
      // ignore missing path
    }
  }
  return false;
}

function runTectonicProcess(
  tectonicCmd: string,
  args: string[],
  cwd: string,
  timeoutMs: number
): Promise<{ code: number | null; stdout: string; stderr: string; spawnError?: string }> {
  return new Promise((resolve) => {
    const child = spawn(tectonicCmd, args, {
      cwd,
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr, spawnError: err.message });
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) {
        resolve({
          code: -1,
          stdout,
          stderr: `${stderr}\nTimeout compilazione superato (${timeoutMs} ms).`,
          spawnError: `Timeout compilazione superato (${timeoutMs} ms).`,
        });
        return;
      }
      resolve({ code, stdout, stderr });
    });
  });
}

export async function compileLatexToPdf(options: CompilePdfOptions): Promise<CompilePdfResult> {
  const startedAt = Date.now();
  const tectonicCmd = options.tectonicPath || process.env.TECTONIC_PATH || "tectonic";
  const timeoutMs = options.timeoutMs ?? 45000;

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "notetex-compile-"));

  try {
    const texFile = path.join(tmpDir, "document.tex");
    await fs.writeFile(texFile, options.tex, "utf8");

    if (options.assets) {
      for (const asset of options.assets) {
        const safeName = sanitizeAssetFilename(asset.filename);
        await fs.writeFile(path.join(tmpDir, safeName), asset.buffer);
      }
    }

    const useOffline =
      options.offline ??
      (process.env.TECTONIC_OFFLINE === "true" || (await hasTectonicCache()));

    const buildArgs = (offlineFlag: boolean) => {
      const args = ["--outdir", tmpDir];
      if (offlineFlag) args.unshift("-C");
      args.push(texFile);
      return args;
    };

    let run = await runTectonicProcess(tectonicCmd, buildArgs(useOffline), tmpDir, timeoutMs);

    if (
      run.code !== 0 &&
      useOffline &&
      process.env.TECTONIC_OFFLINE !== "true" &&
      options.offline !== true
    ) {
      const onlineRun = await runTectonicProcess(tectonicCmd, buildArgs(false), tmpDir, timeoutMs);
      if (onlineRun.code === 0) {
        run = onlineRun;
      }
    }

    const logs = [run.stdout, run.stderr].filter(Boolean).join("\n").trim();

    if (run.spawnError) {
      return {
        success: false,
        logs,
        durationMs: Date.now() - startedAt,
        errorMessage: `Impossibile avviare Tectonic (${tectonicCmd}): ${run.spawnError}`,
      };
    }

    if (run.code !== 0) {
      return {
        success: false,
        logs,
        durationMs: Date.now() - startedAt,
        errorMessage: extractRelevantLatexError(logs) || `Tectonic terminato con codice ${run.code}.`,
      };
    }

    const pdfPath = path.join(tmpDir, "document.pdf");
    const pdfBuffer = await fs.readFile(pdfPath);

    return {
      success: true,
      pdfBuffer,
      logs,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function validateTikzSnippet(
  tikzCode: string,
  options?: { tectonicPath?: string; offline?: boolean }
): Promise<{ valid: boolean; error?: string }> {
  const safeTikz = sanitizeTikzCode(tikzCode);
  const standaloneTex = [
    String.raw`\documentclass[11pt,a4paper]{article}`,
    String.raw`\usepackage[italian]{babel}`,
    String.raw`\usepackage{fontspec}`,
    String.raw`\usepackage{unicode-math}`,
    String.raw`\setmainfont{texgyrepagella-regular.otf}`,
    String.raw`\setmathfont{texgyrepagella-math.otf}`,
    String.raw`\usepackage{tikz}`,
    String.raw`\pagestyle{empty}`,
    String.raw`\begin{document}`,
    safeTikz,
    String.raw`\end{document}`,
  ].join("\n");

  const res = await compileLatexToPdf({
    tex: standaloneTex,
    tectonicPath: options?.tectonicPath,
    offline: options?.offline,
    timeoutMs: 20000,
  });

  return {
    valid: res.success,
    error: res.errorMessage,
  };
}

function extractRelevantLatexError(logs: string): string | undefined {
  const lines = logs.split(/\r?\n/);
  const errLine = lines.find((l) => l.startsWith("!") || l.startsWith("error:"));
  return errLine?.trim();
}
