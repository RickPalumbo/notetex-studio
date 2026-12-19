import type {
  DocsityMetadata,
  DocumentAsset,
  NoteDocument,
  TemplateId,
} from "@notetex/shared-ast";
import { convertDocxToAst, convertPlainTextToAst } from "./docx-parser.js";
import { createGeminiOcrProvider } from "./gemini-ocr.js";
import { preprocessNoteImage } from "./image-preprocess.js";
import {
  createStaticPayloadOcrProvider,
  finalizeOcrPayload,
  type OcrExtractionInputItem,
  type OcrProvider,
  type OcrRawPayload,
} from "./ocr-provider.js";

export interface UploadedInputFile {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}

export type OcrMode = "auto" | "local" | "external" | "gemini";

export interface PipelineConversionOptions {
  documentId: string;
  title?: string;
  templateId?: TemplateId;
  courseTag?: string;
  watermark?: boolean;
  docsity?: Partial<DocsityMetadata>;
  geminiApiKey?: string;
  geminiModel?: string;
  validateTikz?: boolean;
  ocrProvider?: OcrProvider;
  externalOcrPayload?: OcrRawPayload;
  ocrEngineName?: NoteDocument["ocrEngine"];
  ocrMode?: OcrMode;
  tectonicPath?: string;
  offline?: boolean;
}

export interface PipelineConversionOutput {
  document: NoteDocument;
  assetBuffers: Array<{ asset: DocumentAsset; buffer: Buffer }>;
  warnings: string[];
}

export interface PreparedMediaResult {
  assetBuffers: Array<{ asset: DocumentAsset; buffer: Buffer }>;
  mediaInputs: OcrExtractionInputItem[];
  warnings: string[];
}

function isImageMime(mime: string, filename: string): boolean {
  return mime.startsWith("image/") || /\.(png|jpe?g|webp|heic)$/i.test(filename);
}

function isDocx(mime: string, filename: string): boolean {
  return (
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    /\.docx$/i.test(filename)
  );
}

function isPdf(mime: string, filename: string): boolean {
  return mime === "application/pdf" || /\.pdf$/i.test(filename);
}

function buildDocsityMetadata(
  courseTag: string,
  override?: Partial<DocsityMetadata>
): DocsityMetadata {
  return {
    enabled: override?.enabled ?? false,
    university: override?.university ?? "",
    degreeCourse: override?.degreeCourse ?? "",
    subject: override?.subject?.trim() || courseTag,
    professor: override?.professor ?? "",
    academicYear: override?.academicYear ?? "2025/2026",
    author: override?.author ?? "",
    subtitle: override?.subtitle,
    includeToc: override?.includeToc ?? true,
    generatedSeoTitle: override?.generatedSeoTitle,
    generatedSeoDescription: override?.generatedSeoDescription,
    generatedTags: override?.generatedTags,
  };
}

export async function prepareMediaFiles(
  files: UploadedInputFile[],
  options?: { highContrastScan?: boolean; maxWidth?: number }
): Promise<PreparedMediaResult> {
  const warnings: string[] = [];
  const assetBuffers: Array<{ asset: DocumentAsset; buffer: Buffer }> = [];
  const mediaInputs: OcrExtractionInputItem[] = [];

  for (let i = 0; i < files.length; i += 1) {
    const f = files[i]!;
    if (isImageMime(f.mimeType, f.filename)) {
      const processed = await preprocessNoteImage(f.buffer, {
        highContrastScan: options?.highContrastScan ?? true,
        maxWidth: options?.maxWidth,
      });
      const assetId = `page-${i + 1}-${Date.now().toString(36)}`;
      const asset: DocumentAsset = {
        id: assetId,
        filename: `${assetId}.png`,
        mimeType: "image/png",
        kind: "source-page",
        width: processed.width,
        height: processed.height,
      };
      assetBuffers.push({ asset, buffer: processed.enhancedBuffer });
      mediaInputs.push({
        kind: "image",
        buffer: processed.enhancedBuffer,
        mimeType: "image/png",
        filename: asset.filename,
      });
    } else if (isPdf(f.mimeType, f.filename)) {
      mediaInputs.push({
        kind: "pdf",
        buffer: f.buffer,
        mimeType: "application/pdf",
        filename: f.filename,
      });
    } else {
      warnings.push(`Formato non riconosciuto per "${f.filename}", ignorato.`);
    }
  }

  return { assetBuffers, mediaInputs, warnings };
}

function resolveOcrProvider(options: PipelineConversionOptions): OcrProvider | null {
  if (options.ocrProvider) {
    return options.ocrProvider;
  }

  if (options.externalOcrPayload) {
    return createStaticPayloadOcrProvider(
      options.externalOcrPayload,
      options.ocrEngineName ?? "agent-vision"
    );
  }

  const mode = options.ocrMode ?? "auto";
  if (mode === "local") {
    return null;
  }

  if (mode === "external") {
    throw new Error(
      "ocrMode='external' richiede un ocrProvider oppure externalOcrPayload (JSON conforme allo schema AST)."
    );
  }

  const apiKey = options.geminiApiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (mode === "gemini") {
    return createGeminiOcrProvider({
      apiKey,
      model: options.geminiModel,
    });
  }

  // mode === "auto"
  if (apiKey) {
    return createGeminiOcrProvider({
      apiKey,
      model: options.geminiModel,
    });
  }

  return null;
}

export async function convertUploadedFilesToDocument(
  files: UploadedInputFile[],
  options: PipelineConversionOptions
): Promise<PipelineConversionOutput> {
  if (files.length === 0) {
    throw new Error("Nessun file caricato per la conversione.");
  }

  const now = new Date().toISOString();
  const warnings: string[] = [];

  const first = files[0]!;
  const templateId = options.templateId ?? "dispensa-universitaria";
  const courseTag = options.courseTag?.trim() || "Appunti Universitari";

  // 1. DOCX path (100% deterministic local extraction via mammoth)
  if (isDocx(first.mimeType, first.filename)) {
    const parsed = await convertDocxToAst(first.buffer, first.filename);
    warnings.push(...parsed.warnings);

    const doc: NoteDocument = {
      id: options.documentId,
      title: options.title?.trim() || parsed.title,
      courseTag,
      templateId,
      watermark: options.watermark ?? false,
      docsity: buildDocsityMetadata(courseTag, options.docsity),
      blocks:
        parsed.blocks.length > 0
          ? parsed.blocks
          : [{ id: "empty-1", type: "paragraph", text: "Documento DOCX vuoto." }],
      assets: [],
      sourceType: "docx",
      pageCount: Math.max(1, Math.ceil(parsed.blocks.length / 8)),
      ocrEngine: "docx-parser",
      createdAt: now,
      updatedAt: now,
    };

    return { document: doc, assetBuffers: [], warnings };
  }

  // 2. Plain text / Markdown path
  if (
    first.mimeType.startsWith("text/") ||
    /\.(txt|md|markdown)$/i.test(first.filename)
  ) {
    const rawText = first.buffer.toString("utf8");
    const baseTitle = first.filename.replace(/\.(txt|md|markdown)$/i, "").replace(/[_-]+/g, " ");
    const parsed = convertPlainTextToAst(rawText, baseTitle || "Appunti");

    const doc: NoteDocument = {
      id: options.documentId,
      title: options.title?.trim() || parsed.title,
      courseTag,
      templateId,
      watermark: options.watermark ?? false,
      docsity: buildDocsityMetadata(courseTag, options.docsity),
      blocks: parsed.blocks,
      assets: [],
      sourceType: "manual",
      pageCount: Math.max(1, Math.ceil(parsed.blocks.length / 8)),
      ocrEngine: "local-fallback",
      createdAt: now,
      updatedAt: now,
    };

    return { document: doc, assetBuffers: [], warnings };
  }

  // 3. Images / PDF path -> Preprocess images with Sharp + decoupled OCR provider (or smart local fallback)
  const prepared = await prepareMediaFiles(files, { highContrastScan: true });
  warnings.push(...prepared.warnings);
  const assetBuffers = [...prepared.assetBuffers];

  if (prepared.mediaInputs.length === 0) {
    throw new Error("Nessun file immagine, PDF o DOCX valido fornito.");
  }

  const provider = resolveOcrProvider(options);
  if (provider) {
    const rawPayload = await provider.extract(prepared.mediaInputs);
    const ocrResult = await finalizeOcrPayload(rawPayload, prepared.mediaInputs, {
      validateTikz: options.validateTikz,
      tectonicPath: options.tectonicPath,
      offline: options.offline,
    });

    warnings.push(...ocrResult.warnings);
    assetBuffers.push(...ocrResult.extraAssets);

    const resolvedCourseTag = options.courseTag?.trim() || ocrResult.courseTag;
    const doc: NoteDocument = {
      id: options.documentId,
      title: options.title?.trim() || ocrResult.title,
      courseTag: resolvedCourseTag,
      templateId: options.templateId ?? ocrResult.suggestedTemplate,
      watermark: options.watermark ?? false,
      docsity: buildDocsityMetadata(resolvedCourseTag, options.docsity),
      blocks: ocrResult.blocks,
      assets: assetBuffers.map((a) => a.asset),
      sourceType: prepared.mediaInputs[0]?.kind === "pdf" ? "pdf" : "image",
      pageCount: files.length,
      ocrEngine: options.ocrEngineName ?? provider.engineName,
      createdAt: now,
      updatedAt: now,
    };

    return { document: doc, assetBuffers, warnings };
  }

  // Local fallback when no external OCR provider / API key is configured:
  // Preserves real Sharp-enhanced page scans + provides structured editable template blocks
  warnings.push(
    "Nessun provider OCR esterno configurato: pre-elaborazione immagine eseguita localmente con Sharp. Fornisci un payload OCR JSON da agent-vision o tool gestiti Agensi.io (senza API key locali), oppure imposta GEMINI_API_KEY in .env."
  );

  const fallbackTitle =
    options.title?.trim() ||
    first.filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") ||
    "Appunti Acquisiti";

  const fallbackBlocks: NoteDocument["blocks"] = [
    {
      id: "fb-h1",
      type: "heading",
      level: 1,
      text: fallbackTitle,
      confidence: 0.9,
    },
    {
      id: "fb-note",
      type: "callout",
      variant: "note",
      title: "Modalità Locale Attiva (OCR Esterno non collegato)",
      body: "Le immagini caricate sono state ripulite localmente con Sharp (contrasto e correzione sfondo). Usa `prepare` + estrazione OCR tramite vision dell'agente o tool gestiti Agensi.io, oppure configura `GEMINI_API_KEY` per l'OCR automatico.",
      confidence: 0.7,
    },
    {
      id: "fb-math",
      type: "math",
      latex: "\\int_a^b f(x)\\,dx = F(b) - F(a)",
      caption: "Esempio blocco formula modificabile con MathLive",
      confidence: 0.95,
    },
  ];

  for (const item of assetBuffers) {
    fallbackBlocks.push({
      id: `fb-fig-${item.asset.id}`,
      type: "figure",
      assetId: item.asset.id,
      caption: `Pagina acquisita e ottimizzata (${item.asset.width ?? "?"}x${item.asset.height ?? "?"} px)`,
      widthRatio: 0.85,
      confidence: 0.99,
    });
  }

  const doc: NoteDocument = {
    id: options.documentId,
    title: fallbackTitle,
    courseTag,
    templateId,
    watermark: options.watermark ?? false,
    docsity: buildDocsityMetadata(courseTag, options.docsity),
    blocks: fallbackBlocks,
    assets: assetBuffers.map((a) => a.asset),
    sourceType: prepared.mediaInputs[0]?.kind === "pdf" ? "pdf" : "image",
    pageCount: files.length,
    ocrEngine: "local-fallback",
    createdAt: now,
    updatedAt: now,
  };

  return { document: doc, assetBuffers, warnings };
}
