#!/usr/bin/env node
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { DocsityMetadata, NoteDocument } from "@notetex/shared-ast";
import type { OcrMode } from "@notetex/ai-pipeline";
import {
  runBuild,
  runCompile,
  runConvert,
  runDoctor,
  runPrepare,
  validateTemplateId,
} from "./runner.js";

const VALID_OCR_MODES = new Set<OcrMode>(["auto", "local", "external", "gemini"]);
const VALID_OCR_ENGINES = new Set<NonNullable<NoteDocument["ocrEngine"]>>([
  "gemini-3.8-flash",
  "docx-parser",
  "local-fallback",
  "manual",
  "agent-vision",
  "agensi-tool",
  "external-ocr",
]);

function printJson(payload: unknown): void {
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}

function buildUsage() {
  return {
    name: "notetex-skill",
    description:
      "Non-interactive NoteTeX Studio Agent Skill CLI (input -> AST -> LaTeX -> Tectonic PDF).",
    commands: {
      doctor: "Check Node.js, Tectonic binary/cache, OCR modes, templates, and AST schema path.",
      prepare:
        "Preprocess handwritten note images/PDFs locally with Sharp and emit pages + manifest.json for agent-vision or Agensi OCR tools.",
      convert:
        "Convert DOCX/MD/TXT/AST JSON/images/PDF into .tex, ast.json, optional .pdf, tectonic.log, and report.json.",
      build:
        "Build .tex, ast.json, and .pdf from an OCR JSON payload (plus optional prepare manifest.json for Sharp figure crops and TikZ fallback).",
      compile:
        "Compile an existing ast.json or raw .tex file with Tectonic and return structured diagnostics.",
    },
    exitCodes: {
      0: "ok",
      1: "input or runtime error",
      2: "latex/tectonic compile_error (check compilation.diagnostics)",
      3: "needs_ocr (images preprocessed; supply --ocr-json via build)",
    },
  };
}

function buildDocsityFromFlags(values: Record<string, unknown>): Partial<DocsityMetadata> | undefined {
  const cover = Boolean(values.cover);
  const university = typeof values.university === "string" ? values.university : undefined;
  const degreeCourse = typeof values.degree === "string" ? values.degree : undefined;
  const subject = typeof values.subject === "string" ? values.subject : undefined;
  const professor = typeof values.professor === "string" ? values.professor : undefined;
  const academicYear = typeof values.year === "string" ? values.year : undefined;
  const author = typeof values.author === "string" ? values.author : undefined;
  const subtitle = typeof values.subtitle === "string" ? values.subtitle : undefined;
  const noToc = Boolean(values["no-toc"]);

  const anySet =
    cover ||
    university !== undefined ||
    degreeCourse !== undefined ||
    subject !== undefined ||
    professor !== undefined ||
    academicYear !== undefined ||
    author !== undefined ||
    subtitle !== undefined ||
    noToc;

  if (!anySet) return undefined;

  return {
    enabled: cover ? true : undefined,
    university,
    degreeCourse,
    subject,
    professor,
    academicYear,
    author,
    subtitle,
    includeToc: noToc ? false : undefined,
  };
}

function parseTimeoutMs(raw: unknown): number | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid --timeout-ms value: "${raw}"`);
  }
  return parsed;
}

function parseOcrMode(raw: unknown): OcrMode | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  if (!VALID_OCR_MODES.has(raw as OcrMode)) {
    throw new Error(
      `Invalid --ocr-provider value: "${raw}". Expected one of: auto, local, external, gemini.`
    );
  }
  return raw as OcrMode;
}

function parseOcrEngine(raw: unknown): NonNullable<NoteDocument["ocrEngine"]> | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  if (!VALID_OCR_ENGINES.has(raw as NonNullable<NoteDocument["ocrEngine"]>)) {
    throw new Error(
      `Invalid --ocr-engine value: "${raw}". Expected one of: ${Array.from(VALID_OCR_ENGINES).join(", ")}.`
    );
  }
  return raw as NonNullable<NoteDocument["ocrEngine"]>;
}

export async function runCli(argv: string[]): Promise<number> {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        help: { type: "boolean", short: "h" },
        input: { type: "string", short: "i", multiple: true },
        "out-dir": { type: "string", short: "o" },
        template: { type: "string", short: "t" },
        title: { type: "string" },
        course: { type: "string" },
        slug: { type: "string" },
        "ocr-provider": { type: "string" },
        "ocr-json": { type: "string" },
        "ocr-engine": { type: "string" },
        manifest: { type: "string" },
        ast: { type: "string" },
        tex: { type: "string" },
        "assets-dir": { type: "string" },
        "allow-fallback": { type: "boolean" },
        "no-compile": { type: "boolean" },
        "no-validate-tikz": { type: "boolean" },
        watermark: { type: "boolean" },
        "tectonic-path": { type: "string" },
        offline: { type: "boolean" },
        "timeout-ms": { type: "string" },
        "max-width": { type: "string" },
        "no-high-contrast": { type: "boolean" },
        cover: { type: "boolean" },
        university: { type: "string" },
        degree: { type: "string" },
        subject: { type: "string" },
        professor: { type: "string" },
        year: { type: "string" },
        author: { type: "string" },
        subtitle: { type: "string" },
        "no-toc": { type: "boolean" },
      },
    });

    if (values.help || positionals.length === 0) {
      printJson(buildUsage());
      return 0;
    }

    const command = positionals[0]!;
    const extraPositionals = positionals.slice(1);
    const inputList = [...(values.input ?? []), ...extraPositionals];
    const outDir = values["out-dir"] || path.resolve(process.cwd(), "notetex-output");
    const templateId = validateTemplateId(values.template);
    const docsity = buildDocsityFromFlags(values);
    const timeoutMs = parseTimeoutMs(values["timeout-ms"]);
    const ocrProvider = parseOcrMode(values["ocr-provider"]);
    const ocrEngine = parseOcrEngine(values["ocr-engine"]);

    if (command === "doctor") {
      const result = await runDoctor({ tectonicPath: values["tectonic-path"] });
      printJson(result);
      return result.exitCode;
    }

    if (command === "prepare") {
      const maxWidthRaw = values["max-width"];
      const maxWidth = maxWidthRaw ? Number.parseInt(maxWidthRaw, 10) : undefined;
      const result = await runPrepare({
        inputs: inputList,
        outDir,
        highContrastScan: !values["no-high-contrast"],
        maxWidth: maxWidth && Number.isFinite(maxWidth) && maxWidth > 0 ? maxWidth : undefined,
      });
      printJson(result);
      return result.exitCode;
    }

    if (command === "convert") {
      const result = await runConvert({
        inputs: inputList,
        outDir,
        templateId,
        title: values.title,
        courseTag: values.course,
        docsity,
        ocrProvider,
        ocrJsonPath: values["ocr-json"],
        ocrEngine,
        allowFallback: Boolean(values["allow-fallback"]),
        compile: !values["no-compile"],
        validateTikz: !values["no-validate-tikz"],
        watermark: Boolean(values.watermark),
        slug: values.slug,
        tectonicPath: values["tectonic-path"],
        offline: values.offline ? true : undefined,
        timeoutMs,
      });
      printJson(result);
      return result.exitCode;
    }

    if (command === "build") {
      if (!values["ocr-json"]) {
        printJson({
          ok: false,
          status: "error",
          exitCode: 1,
          command: "build",
          error: {
            code: "MISSING_OCR_JSON",
            message: "The `build` command requires --ocr-json <path-to-ocr-payload.json>.",
          },
        });
        return 1;
      }

      const result = await runBuild({
        ocrJsonPath: values["ocr-json"],
        manifestPath: values.manifest,
        outDir,
        templateId,
        title: values.title,
        courseTag: values.course,
        docsity,
        ocrEngine,
        compile: !values["no-compile"],
        validateTikz: !values["no-validate-tikz"],
        watermark: Boolean(values.watermark),
        slug: values.slug,
        tectonicPath: values["tectonic-path"],
        offline: values.offline ? true : undefined,
        timeoutMs,
      });
      printJson(result);
      return result.exitCode;
    }

    if (command === "compile") {
      const result = await runCompile({
        astPath: values.ast,
        texPath: values.tex,
        assetsDir: values["assets-dir"],
        outDir,
        templateId,
        title: values.title,
        courseTag: values.course,
        docsity,
        watermark: values.watermark ? true : undefined,
        slug: values.slug,
        tectonicPath: values["tectonic-path"],
        offline: values.offline ? true : undefined,
        timeoutMs,
      });
      printJson(result);
      return result.exitCode;
    }

    printJson({
      ok: false,
      status: "error",
      exitCode: 1,
      error: {
        code: "UNKNOWN_COMMAND",
        message: `Unknown command "${command}". Expected one of: doctor, prepare, convert, build, compile.`,
      },
    });
    return 1;
  } catch (err) {
    printJson({
      ok: false,
      status: "error",
      exitCode: 1,
      error: {
        code: "RUNTIME_ERROR",
        message: err instanceof Error ? err.message : String(err),
      },
    });
    return 1;
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
