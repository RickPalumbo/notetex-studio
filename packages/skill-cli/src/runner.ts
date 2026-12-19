import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  OcrRawPayloadSchema,
  convertUploadedFilesToDocument,
  finalizeOcrPayload,
  prepareMediaFiles,
  type OcrExtractionInputItem,
  type OcrMode,
  type UploadedInputFile,
} from "@notetex/ai-pipeline";
import {
  checkTectonicAvailability,
  compileLatexToPdf,
  generateLatexSource,
  parseTectonicDiagnostics,
  sanitizeAssetFilename,
  type LatexDiagnostic,
} from "@notetex/latex-compiler";
import {
  NoteDocumentSchema,
  TEMPLATE_DEFINITIONS,
  TemplateIdSchema,
  generateDocsitySeoSuggestions,
  type DocsityMetadata,
  type DocumentAsset,
  type NoteDocument,
  type TemplateId,
} from "@notetex/shared-ast";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// packages/skill-cli/dist -> repo root (3 levels up)
const REPO_ROOT = path.resolve(__dirname, "../../..");

export const DEFAULT_SCHEMA_PATH = path.join(REPO_ROOT, "references", "ast-schema.json");
export const LOW_CONFIDENCE_THRESHOLD = 0.78;

export type SkillStatus = "ok" | "error" | "compile_error" | "needs_ocr";

export interface PreparedPageEntry {
  pageIndex: number;
  kind: "image" | "pdf";
  originalPath: string;
  originalFilename: string;
  preparedPath: string;
  filename: string;
  mimeType: string;
  assetId?: string;
  width?: number;
  height?: number;
}

export interface PreparedManifest {
  version: "1";
  createdAt: string;
  outDir: string;
  schemaPath: string;
  pages: PreparedPageEntry[];
  warnings: string[];
}

export interface LowConfidenceBlockSummary {
  id: string;
  type: string;
  confidence: number;
  preview: string;
}

export interface CompilationSummary {
  compiled: boolean;
  success: boolean;
  durationMs?: number;
  exitCode?: number | null;
  errorMessage?: string;
  diagnostics: LatexDiagnostic[];
  logsPath?: string;
}

export interface SkillReport {
  ok: boolean;
  status: SkillStatus;
  exitCode: 0 | 1 | 2 | 3;
  command: "doctor" | "prepare" | "convert" | "build" | "compile";
  document?: {
    id: string;
    title: string;
    courseTag: string;
    templateId: TemplateId;
    sourceType: NoteDocument["sourceType"];
    ocrEngine?: NoteDocument["ocrEngine"];
    blockCount: number;
    pageCount: number;
  };
  outputs?: {
    outDir: string;
    texPath?: string;
    pdfPath?: string;
    astPath?: string;
    logsPath?: string;
    reportPath?: string;
    manifestPath?: string;
    assetPaths?: string[];
  };
  seo?: {
    title: string;
    description: string;
    tags: string[];
  };
  lowConfidenceBlocks?: LowConfidenceBlockSummary[];
  warnings?: string[];
  compilation?: CompilationSummary;
  preparedManifestPath?: string;
  preparedPages?: PreparedPageEntry[];
  schemaPath?: string;
  nextCommand?: string;
  message?: string;
  error?: {
    code: string;
    message: string;
    hint?: string;
  };
}

export interface DoctorResult {
  ok: true;
  status: "ok";
  exitCode: 0;
  command: "doctor";
  nodeVersion: string;
  tectonic: {
    available: boolean;
    command: string;
    version?: string;
    cacheDetected: boolean;
    error?: string;
  };
  ocrModes: {
    localDeterministic: true;
    agentVisionOrPlatformOcr: true;
    localGeminiConfigured: boolean;
    geminiModel: string;
  };
  templates: Array<{
    id: TemplateId;
    name: string;
    supportsTwoColumn: boolean;
  }>;
  schemaPath: string;
  schemaExists: boolean;
}

export interface PrepareCommandOptions {
  inputs: string[];
  outDir: string;
  highContrastScan?: boolean;
  maxWidth?: number;
}

export interface ConvertCommandOptions {
  inputs: string[];
  outDir: string;
  templateId?: TemplateId;
  title?: string;
  courseTag?: string;
  docsity?: Partial<DocsityMetadata>;
  ocrProvider?: OcrMode;
  ocrJsonPath?: string;
  ocrEngine?: NoteDocument["ocrEngine"];
  allowFallback?: boolean;
  compile?: boolean;
  validateTikz?: boolean;
  watermark?: boolean;
  slug?: string;
  tectonicPath?: string;
  offline?: boolean;
  timeoutMs?: number;
}

export interface BuildCommandOptions {
  ocrJsonPath: string;
  manifestPath?: string;
  outDir: string;
  templateId?: TemplateId;
  title?: string;
  courseTag?: string;
  docsity?: Partial<DocsityMetadata>;
  ocrEngine?: NoteDocument["ocrEngine"];
  compile?: boolean;
  validateTikz?: boolean;
  watermark?: boolean;
  slug?: string;
  tectonicPath?: string;
  offline?: boolean;
  timeoutMs?: number;
}

export interface CompileCommandOptions {
  astPath?: string;
  texPath?: string;
  assetsDir?: string;
  outDir: string;
  templateId?: TemplateId;
  title?: string;
  courseTag?: string;
  docsity?: Partial<DocsityMetadata>;
  watermark?: boolean;
  slug?: string;
  tectonicPath?: string;
  offline?: boolean;
  timeoutMs?: number;
}

function guessMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".webp":
      return "image/webp";
    case ".heic":
      return "image/heic";
    case ".pdf":
      return "application/pdf";
    case ".docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case ".md":
    case ".markdown":
      return "text/markdown";
    case ".txt":
      return "text/plain";
    case ".json":
      return "application/json";
    case ".tex":
      return "application/x-tex";
    default:
      return "application/octet-stream";
  }
}

function isMediaFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return [".png", ".jpg", ".jpeg", ".webp", ".heic", ".pdf"].includes(ext);
}

function isDeterministicFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return [".docx", ".md", ".markdown", ".txt"].includes(ext);
}

function toSafeSlug(raw: string, fallback = "document"): string {
  const base = raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return sanitizeAssetFilename(base || fallback).replace(/\.[^.]+$/, "") || fallback;
}

function makeDocId(): string {
  return `skill-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function extractLowConfidenceBlocks(doc: NoteDocument): LowConfidenceBlockSummary[] {
  const out: LowConfidenceBlockSummary[] = [];
  for (const block of doc.blocks) {
    if (typeof block.confidence === "number" && block.confidence < LOW_CONFIDENCE_THRESHOLD) {
      let preview = "";
      switch (block.type) {
        case "heading":
        case "paragraph":
          preview = block.text;
          break;
        case "math":
          preview = block.latex;
          break;
        case "callout":
          preview = `${block.title}: ${block.body}`;
          break;
        case "list":
          preview = block.items.join(" | ");
          break;
        case "table":
          preview = block.headers.join(" | ");
          break;
        case "tikz":
        case "code":
          preview = block.code;
          break;
        case "figure":
          preview = block.caption || block.assetId;
          break;
      }
      out.push({
        id: block.id,
        type: block.type,
        confidence: block.confidence,
        preview: preview.replace(/\s+/g, " ").trim().slice(0, 100),
      });
    }
  }
  return out;
}

function buildDocsityMetadata(
  courseTag: string,
  override?: Partial<DocsityMetadata>,
  base?: DocsityMetadata
): DocsityMetadata {
  return {
    enabled: override?.enabled ?? base?.enabled ?? false,
    university: override?.university ?? base?.university ?? "",
    degreeCourse: override?.degreeCourse ?? base?.degreeCourse ?? "",
    subject: override?.subject?.trim() || base?.subject || courseTag,
    professor: override?.professor ?? base?.professor ?? "",
    academicYear: override?.academicYear ?? base?.academicYear ?? "2025/2026",
    author: override?.author ?? base?.author ?? "",
    subtitle: override?.subtitle ?? base?.subtitle,
    includeToc: override?.includeToc ?? base?.includeToc ?? true,
    generatedSeoTitle: override?.generatedSeoTitle ?? base?.generatedSeoTitle,
    generatedSeoDescription: override?.generatedSeoDescription ?? base?.generatedSeoDescription,
    generatedTags: override?.generatedTags ?? base?.generatedTags,
  };
}

function mergeDocsityOverride(
  doc: NoteDocument,
  overrides: {
    templateId?: TemplateId;
    title?: string;
    courseTag?: string;
    docsity?: Partial<DocsityMetadata>;
    watermark?: boolean;
  }
): NoteDocument {
  const courseTag = overrides.courseTag?.trim() || doc.courseTag;
  return {
    ...doc,
    title: overrides.title?.trim() || doc.title,
    courseTag,
    templateId: overrides.templateId ?? doc.templateId,
    watermark: overrides.watermark ?? doc.watermark,
    docsity: buildDocsityMetadata(courseTag, overrides.docsity, doc.docsity),
    updatedAt: new Date().toISOString(),
  };
}

async function readAssetBuffersFromDir(
  dir: string,
  assets: DocumentAsset[]
): Promise<Array<{ asset: DocumentAsset; buffer: Buffer }>> {
  const loaded: Array<{ asset: DocumentAsset; buffer: Buffer }> = [];
  for (const asset of assets) {
    const safeName = sanitizeAssetFilename(asset.filename);
    const candidates = [
      asset.localPath ? path.resolve(asset.localPath) : "",
      path.join(dir, safeName),
      path.join(dir, "assets", safeName),
    ].filter(Boolean);

    for (const candidate of candidates) {
      try {
        const buffer = await fs.readFile(candidate);
        loaded.push({ asset: { ...asset, filename: safeName }, buffer });
        break;
      } catch {
        // try next candidate
      }
    }
  }
  return loaded;
}

async function readAllImageAssetsFromDir(
  dir: string
): Promise<Array<{ filename: string; buffer: Buffer }>> {
  const out: Array<{ filename: string; buffer: Buffer }> = [];
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!/\.(png|jpe?g|webp|pdf|eps|svg)$/i.test(entry.name)) continue;
    const safeName = sanitizeAssetFilename(entry.name);
    const buf = await fs.readFile(path.join(dir, entry.name)).catch(() => null);
    if (buf) {
      out.push({ filename: safeName, buffer: buf });
    }
  }
  return out;
}

async function emitAndCompileDocument(params: {
  command: "convert" | "build" | "compile";
  doc: NoteDocument;
  assetBuffers: Array<{ asset: DocumentAsset; buffer: Buffer }>;
  outDir: string;
  slug?: string;
  compile?: boolean;
  warnings: string[];
  tectonicPath?: string;
  offline?: boolean;
  timeoutMs?: number;
}): Promise<SkillReport> {
  const outDir = path.resolve(params.outDir);
  await fs.mkdir(outDir, { recursive: true });

  const slug = toSafeSlug(params.slug || params.doc.title || params.doc.id, "document");
  const generated = generateLatexSource(params.doc);
  const warnings = [...params.warnings, ...generated.warnings];

  const texPath = path.join(outDir, `${slug}.tex`);
  const astPath = path.join(outDir, "ast.json");
  const reportPath = path.join(outDir, "report.json");
  const pdfPath = path.join(outDir, `${slug}.pdf`);
  const logsPath = path.join(outDir, "tectonic.log");

  await fs.writeFile(texPath, generated.tex, "utf8");

  // Write assets directly into outDir with safe filenames so standalone `tectonic <slug>.tex` works
  const assetById = new Map<string, { asset: DocumentAsset; buffer: Buffer }>();
  for (const item of params.assetBuffers) {
    assetById.set(item.asset.id, item);
  }

  const assetPaths: string[] = [];
  const compilerAssets: Array<{ filename: string; buffer: Buffer }> = [];
  const writtenAssetNames = new Set<string>();

  for (const required of generated.requiredAssets) {
    const match = assetById.get(required.id);
    if (!match) {
      warnings.push(`Required asset "${required.id}" (${required.filename}) buffer is missing.`);
      continue;
    }
    const safeName = sanitizeAssetFilename(required.filename);
    if (!writtenAssetNames.has(safeName)) {
      const target = path.join(outDir, safeName);
      await fs.writeFile(target, match.buffer);
      assetPaths.push(target);
      writtenAssetNames.add(safeName);
    }
    compilerAssets.push({ filename: safeName, buffer: match.buffer });
  }

  // Also persist non-required source pages only if explicitly provided and not already written
  const shouldCompile = params.compile ?? true;
  let compilation: CompilationSummary = {
    compiled: false,
    success: false,
    diagnostics: [],
  };

  let docToSave: NoteDocument = params.doc;

  if (shouldCompile) {
    const compiled = await compileLatexToPdf({
      tex: generated.tex,
      assets: compilerAssets,
      tectonicPath: params.tectonicPath,
      offline: params.offline,
      timeoutMs: params.timeoutMs ?? 60000,
    });

    if (compiled.logs) {
      await fs.writeFile(logsPath, compiled.logs, "utf8");
    }

    const diagnostics =
      compiled.diagnostics ?? parseTectonicDiagnostics(compiled.logs);

    compilation = {
      compiled: true,
      success: compiled.success,
      durationMs: compiled.durationMs,
      exitCode: compiled.exitCode,
      errorMessage: compiled.errorMessage,
      diagnostics,
      logsPath: compiled.logs ? logsPath : undefined,
    };

    if (compiled.success && compiled.pdfBuffer) {
      await fs.writeFile(pdfPath, compiled.pdfBuffer);
      docToSave = {
        ...params.doc,
        lastCompiledAt: new Date().toISOString(),
      };
    }
  }

  await fs.writeFile(astPath, JSON.stringify(docToSave, null, 2), "utf8");

  const lowConfidenceBlocks = extractLowConfidenceBlocks(docToSave);
  const seo = generateDocsitySeoSuggestions(docToSave);
  const compileFailed = shouldCompile && !compilation.success;

  const report: SkillReport = {
    ok: !compileFailed,
    status: compileFailed ? "compile_error" : "ok",
    exitCode: compileFailed ? 2 : 0,
    command: params.command,
    document: {
      id: docToSave.id,
      title: docToSave.title,
      courseTag: docToSave.courseTag,
      templateId: docToSave.templateId,
      sourceType: docToSave.sourceType,
      ocrEngine: docToSave.ocrEngine,
      blockCount: docToSave.blocks.length,
      pageCount: docToSave.pageCount,
    },
    outputs: {
      outDir,
      texPath,
      pdfPath: shouldCompile && compilation.success ? pdfPath : undefined,
      astPath,
      logsPath: compilation.logsPath,
      reportPath,
      assetPaths,
    },
    seo,
    lowConfidenceBlocks,
    warnings,
    compilation,
  };

  await fs.writeFile(reportPath, JSON.stringify(report, null, 2), "utf8");
  return report;
}

export async function runDoctor(options?: { tectonicPath?: string }): Promise<DoctorResult> {
  const tectonic = await checkTectonicAvailability(options?.tectonicPath);
  const templates = (Object.values(TEMPLATE_DEFINITIONS) as Array<{
    id: TemplateId;
    name: string;
    supportsTwoColumn: boolean;
  }>).map((t) => ({
    id: t.id,
    name: t.name,
    supportsTwoColumn: t.supportsTwoColumn,
  }));

  return {
    ok: true,
    status: "ok",
    exitCode: 0,
    command: "doctor",
    nodeVersion: process.version,
    tectonic,
    ocrModes: {
      localDeterministic: true,
      agentVisionOrPlatformOcr: true,
      localGeminiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
      geminiModel: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    },
    templates,
    schemaPath: DEFAULT_SCHEMA_PATH,
    schemaExists: existsSync(DEFAULT_SCHEMA_PATH),
  };
}

export async function runPrepare(options: PrepareCommandOptions): Promise<SkillReport> {
  if (options.inputs.length === 0) {
    return {
      ok: false,
      status: "error",
      exitCode: 1,
      command: "prepare",
      error: {
        code: "MISSING_INPUTS",
        message: "Provide at least one image or PDF file to prepare.",
      },
    };
  }

  const outDir = path.resolve(options.outDir);
  const pagesDir = path.join(outDir, "pages");
  await fs.mkdir(pagesDir, { recursive: true });

  const uploadedFiles: UploadedInputFile[] = [];
  const originalPaths: string[] = [];

  for (const inputPath of options.inputs) {
    const abs = path.resolve(inputPath);
    const buffer = await fs.readFile(abs);
    uploadedFiles.push({
      filename: path.basename(abs),
      mimeType: guessMimeType(abs),
      buffer,
    });
    originalPaths.push(abs);
  }

  const prepared = await prepareMediaFiles(uploadedFiles, {
    highContrastScan: options.highContrastScan ?? true,
    maxWidth: options.maxWidth,
  });

  if (prepared.mediaInputs.length === 0) {
    return {
      ok: false,
      status: "error",
      exitCode: 1,
      command: "prepare",
      error: {
        code: "NO_SUPPORTED_MEDIA",
        message: "No valid image or PDF files were found in inputs.",
      },
    };
  }

  const pages: PreparedPageEntry[] = [];
  let imageCounter = 0;

  for (let i = 0; i < prepared.mediaInputs.length; i += 1) {
    const item = prepared.mediaInputs[i]!;
    const safeFilename =
      item.kind === "pdf"
        ? `page-${i + 1}-${sanitizeAssetFilename(item.filename)}`
        : `page-${i + 1}.png`;
    const targetPath = path.join(pagesDir, safeFilename);
    await fs.writeFile(targetPath, item.buffer);

    let assetId: string | undefined;
    let width: number | undefined;
    let height: number | undefined;
    if (item.kind === "image") {
      const assetEntry = prepared.assetBuffers[imageCounter];
      assetId = assetEntry?.asset.id;
      width = assetEntry?.asset.width;
      height = assetEntry?.asset.height;
      imageCounter += 1;
    }

    pages.push({
      pageIndex: i,
      kind: item.kind,
      originalPath: originalPaths[i] || item.filename,
      originalFilename: path.basename(originalPaths[i] || item.filename),
      preparedPath: targetPath,
      filename: safeFilename,
      mimeType: item.mimeType,
      assetId,
      width,
      height,
    });
  }

  const manifest: PreparedManifest = {
    version: "1",
    createdAt: new Date().toISOString(),
    outDir,
    schemaPath: DEFAULT_SCHEMA_PATH,
    pages,
    warnings: prepared.warnings,
  };

  const manifestPath = path.join(outDir, "manifest.json");
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), "utf8");

  return {
    ok: true,
    status: "ok",
    exitCode: 0,
    command: "prepare",
    outputs: {
      outDir,
      manifestPath,
      assetPaths: pages.map((p) => p.preparedPath),
    },
    preparedManifestPath: manifestPath,
    preparedPages: pages,
    schemaPath: DEFAULT_SCHEMA_PATH,
    warnings: prepared.warnings,
    nextCommand: `node scripts/notetex-skill.mjs build --manifest "${manifestPath}" --ocr-json "<ocr-payload.json>" --out-dir "${outDir}"`,
  };
}

export async function runConvert(options: ConvertCommandOptions): Promise<SkillReport> {
  if (options.inputs.length === 0) {
    return {
      ok: false,
      status: "error",
      exitCode: 1,
      command: "convert",
      error: {
        code: "MISSING_INPUTS",
        message: "Provide at least one input file (--input <path>).",
      },
    };
  }

  const outDir = path.resolve(options.outDir);
  const absInputs = options.inputs.map((p) => path.resolve(p));
  const firstInput = absInputs[0]!;
  const firstExt = path.extname(firstInput).toLowerCase();

  // Case 1: Single AST JSON document -> validate & compile directly
  if (absInputs.length === 1 && firstExt === ".json") {
    const raw = JSON.parse(await fs.readFile(firstInput, "utf8"));
    const parsedDoc = NoteDocumentSchema.parse(raw);
    const mergedDoc = mergeDocsityOverride(parsedDoc, {
      templateId: options.templateId,
      title: options.title,
      courseTag: options.courseTag,
      docsity: options.docsity,
      watermark: options.watermark,
    });
    const assetBuffers = await readAssetBuffersFromDir(path.dirname(firstInput), mergedDoc.assets);
    return emitAndCompileDocument({
      command: "convert",
      doc: mergedDoc,
      assetBuffers,
      outDir,
      slug: options.slug,
      compile: options.compile,
      warnings: [],
      tectonicPath: options.tectonicPath,
      offline: options.offline,
      timeoutMs: options.timeoutMs,
    });
  }

  const hasMedia = absInputs.some(isMediaFile);
  const hasDeterministic = absInputs.some(isDeterministicFile);
  const ocrMode: OcrMode = options.ocrProvider ?? (options.ocrJsonPath ? "external" : "auto");
  const hasLocalGeminiKey = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);

  // Case 2: Media input in auto mode without external OCR JSON and without local API key -> prepare + return needs_ocr (exit 3)
  if (
    hasMedia &&
    !hasDeterministic &&
    ocrMode === "auto" &&
    !options.ocrJsonPath &&
    !hasLocalGeminiKey &&
    !options.allowFallback
  ) {
    const prepOutDir = path.join(outDir, "prepared");
    const prep = await runPrepare({
      inputs: absInputs,
      outDir: prepOutDir,
    });
    if (!prep.ok) {
      return { ...prep, command: "convert" };
    }

    const reportPath = path.join(outDir, "report.json");
    const needsOcrReport: SkillReport = {
      ok: false,
      status: "needs_ocr",
      exitCode: 3,
      command: "convert",
      outputs: {
        outDir,
        manifestPath: prep.preparedManifestPath,
        reportPath,
        assetPaths: prep.outputs?.assetPaths,
      },
      preparedManifestPath: prep.preparedManifestPath,
      preparedPages: prep.preparedPages,
      schemaPath: DEFAULT_SCHEMA_PATH,
      warnings: prep.warnings,
      message:
        "No local GEMINI_API_KEY or --ocr-json provided. Images have been preprocessed locally with Sharp. Extract the structured JSON AST using the host agent's vision or an Agensi.io managed OCR tool, then run the `build` command.",
      nextCommand: `node scripts/notetex-skill.mjs build --manifest "${prep.preparedManifestPath}" --ocr-json "${path.join(outDir, "ocr-payload.json")}" --out-dir "${outDir}"${options.templateId ? ` --template ${options.templateId}` : ""}`,
    };

    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(reportPath, JSON.stringify(needsOcrReport, null, 2), "utf8");
    return needsOcrReport;
  }

  let externalOcrPayload: ReturnType<typeof OcrRawPayloadSchema.parse> | undefined;
  if (options.ocrJsonPath) {
    const rawJson = JSON.parse(await fs.readFile(path.resolve(options.ocrJsonPath), "utf8"));
    externalOcrPayload = OcrRawPayloadSchema.parse(rawJson);
  }

  const uploadedFiles: UploadedInputFile[] = [];
  for (const abs of absInputs) {
    const buffer = await fs.readFile(abs);
    uploadedFiles.push({
      filename: path.basename(abs),
      mimeType: guessMimeType(abs),
      buffer,
    });
  }

  const result = await convertUploadedFilesToDocument(uploadedFiles, {
    documentId: makeDocId(),
    title: options.title,
    templateId: options.templateId,
    courseTag: options.courseTag,
    watermark: options.watermark,
    docsity: options.docsity,
    ocrMode,
    externalOcrPayload,
    ocrEngineName: options.ocrEngine ?? (externalOcrPayload ? "agent-vision" : undefined),
    validateTikz: options.validateTikz ?? true,
    tectonicPath: options.tectonicPath,
    offline: options.offline,
  });

  return emitAndCompileDocument({
    command: "convert",
    doc: result.document,
    assetBuffers: result.assetBuffers,
    outDir,
    slug: options.slug,
    compile: options.compile,
    warnings: result.warnings,
    tectonicPath: options.tectonicPath,
    offline: options.offline,
    timeoutMs: options.timeoutMs,
  });
}

export async function runBuild(options: BuildCommandOptions): Promise<SkillReport> {
  const ocrAbs = path.resolve(options.ocrJsonPath);
  const rawJson = JSON.parse(await fs.readFile(ocrAbs, "utf8"));
  const payload = OcrRawPayloadSchema.parse(rawJson);

  const mediaInputs: OcrExtractionInputItem[] = [];
  const assetBuffers: Array<{ asset: DocumentAsset; buffer: Buffer }> = [];
  const warnings: string[] = [];
  let sourceType: NoteDocument["sourceType"] = "image";

  if (options.manifestPath) {
    const manifestAbs = path.resolve(options.manifestPath);
    const manifest = JSON.parse(await fs.readFile(manifestAbs, "utf8")) as PreparedManifest;
    warnings.push(...(manifest.warnings ?? []));

    for (const page of manifest.pages) {
      const buffer = await fs.readFile(path.resolve(page.preparedPath));
      mediaInputs.push({
        kind: page.kind,
        buffer,
        mimeType: page.mimeType,
        filename: page.filename,
      });
      if (page.kind === "image") {
        const asset: DocumentAsset = {
          id: page.assetId || `page-${page.pageIndex + 1}`,
          filename: sanitizeAssetFilename(page.filename),
          mimeType: page.mimeType,
          kind: "source-page",
          width: page.width,
          height: page.height,
        };
        assetBuffers.push({ asset, buffer });
      }
    }

    if (manifest.pages[0]?.kind === "pdf") {
      sourceType = "pdf";
    }
  }

  const ocrResult = await finalizeOcrPayload(payload, mediaInputs, {
    validateTikz: options.validateTikz ?? true,
    tectonicPath: options.tectonicPath,
    offline: options.offline,
  });

  warnings.push(...ocrResult.warnings);
  assetBuffers.push(...ocrResult.extraAssets);

  const now = new Date().toISOString();
  const resolvedCourseTag = options.courseTag?.trim() || ocrResult.courseTag;
  const resolvedTemplate = options.templateId ?? ocrResult.suggestedTemplate;
  const doc: NoteDocument = {
    id: makeDocId(),
    title: options.title?.trim() || ocrResult.title,
    courseTag: resolvedCourseTag,
    templateId: resolvedTemplate,
    watermark: options.watermark ?? false,
    docsity: buildDocsityMetadata(resolvedCourseTag, options.docsity),
    blocks: ocrResult.blocks,
    assets: assetBuffers.map((a) => a.asset),
    sourceType,
    pageCount: Math.max(1, mediaInputs.length),
    ocrEngine: options.ocrEngine ?? "agent-vision",
    createdAt: now,
    updatedAt: now,
  };

  return emitAndCompileDocument({
    command: "build",
    doc,
    assetBuffers,
    outDir: options.outDir,
    slug: options.slug,
    compile: options.compile,
    warnings,
    tectonicPath: options.tectonicPath,
    offline: options.offline,
    timeoutMs: options.timeoutMs,
  });
}

export async function runCompile(options: CompileCommandOptions): Promise<SkillReport> {
  if (!options.astPath && !options.texPath) {
    return {
      ok: false,
      status: "error",
      exitCode: 1,
      command: "compile",
      error: {
        code: "MISSING_SOURCE",
        message: "Provide either --ast <ast.json> or --tex <file.tex>.",
      },
    };
  }

  const outDir = path.resolve(options.outDir);

  if (options.astPath) {
    const astAbs = path.resolve(options.astPath);
    const raw = JSON.parse(await fs.readFile(astAbs, "utf8"));
    const parsed = NoteDocumentSchema.parse(raw);
    const merged = mergeDocsityOverride(parsed, {
      templateId: options.templateId,
      title: options.title,
      courseTag: options.courseTag,
      docsity: options.docsity,
      watermark: options.watermark,
    });
    const assetsDir = options.assetsDir ? path.resolve(options.assetsDir) : path.dirname(astAbs);
    const assetBuffers = await readAssetBuffersFromDir(assetsDir, merged.assets);

    return emitAndCompileDocument({
      command: "compile",
      doc: merged,
      assetBuffers,
      outDir,
      slug: options.slug,
      compile: true,
      warnings: [],
      tectonicPath: options.tectonicPath,
      offline: options.offline,
      timeoutMs: options.timeoutMs,
    });
  }

  const texAbs = path.resolve(options.texPath!);
  const texSource = await fs.readFile(texAbs, "utf8");
  const assetsDir = options.assetsDir ? path.resolve(options.assetsDir) : path.dirname(texAbs);
  const assets = await readAllImageAssetsFromDir(assetsDir);

  await fs.mkdir(outDir, { recursive: true });
  const slug = toSafeSlug(options.slug || path.basename(texAbs, path.extname(texAbs)), "document");
  const pdfPath = path.join(outDir, `${slug}.pdf`);
  const logsPath = path.join(outDir, "tectonic.log");
  const reportPath = path.join(outDir, "report.json");
  const outTexPath = path.join(outDir, `${slug}.tex`);

  if (path.resolve(outTexPath) !== texAbs) {
    await fs.writeFile(outTexPath, texSource, "utf8");
  }

  const compiled = await compileLatexToPdf({
    tex: texSource,
    assets,
    tectonicPath: options.tectonicPath,
    offline: options.offline,
    timeoutMs: options.timeoutMs ?? 60000,
  });

  if (compiled.logs) {
    await fs.writeFile(logsPath, compiled.logs, "utf8");
  }

  const diagnostics = compiled.diagnostics ?? parseTectonicDiagnostics(compiled.logs);
  if (compiled.success && compiled.pdfBuffer) {
    await fs.writeFile(pdfPath, compiled.pdfBuffer);
  }

  const report: SkillReport = {
    ok: compiled.success,
    status: compiled.success ? "ok" : "compile_error",
    exitCode: compiled.success ? 0 : 2,
    command: "compile",
    outputs: {
      outDir,
      texPath: outTexPath,
      pdfPath: compiled.success ? pdfPath : undefined,
      logsPath: compiled.logs ? logsPath : undefined,
      reportPath,
    },
    compilation: {
      compiled: true,
      success: compiled.success,
      durationMs: compiled.durationMs,
      exitCode: compiled.exitCode,
      errorMessage: compiled.errorMessage,
      diagnostics,
      logsPath: compiled.logs ? logsPath : undefined,
    },
  };

  await fs.writeFile(reportPath, JSON.stringify(report, null, 2), "utf8");
  return report;
}

export function validateTemplateId(raw?: string): TemplateId | undefined {
  if (!raw) return undefined;
  return TemplateIdSchema.parse(raw);
}
