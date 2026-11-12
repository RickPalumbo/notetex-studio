import type { DocumentAsset, NoteDocument, TemplateId } from "@notetex/shared-ast";
import { convertDocxToAst, convertPlainTextToAst } from "./docx-parser.js";
import { convertMediaWithGemini, type GeminiConversionInputItem } from "./gemini-ocr.js";
import { preprocessNoteImage } from "./image-preprocess.js";

export interface UploadedInputFile {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}

export interface PipelineConversionOptions {
  documentId: string;
  templateId?: TemplateId;
  courseTag?: string;
  watermark?: boolean;
  geminiApiKey?: string;
  geminiModel?: string;
  validateTikz?: boolean;
}

export interface PipelineConversionOutput {
  document: NoteDocument;
  assetBuffers: Array<{ asset: DocumentAsset; buffer: Buffer }>;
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

export async function convertUploadedFilesToDocument(
  files: UploadedInputFile[],
  options: PipelineConversionOptions
): Promise<PipelineConversionOutput> {
  if (files.length === 0) {
    throw new Error("Nessun file caricato per la conversione.");
  }

  const now = new Date().toISOString();
  const warnings: string[] = [];
  const assetBuffers: Array<{ asset: DocumentAsset; buffer: Buffer }> = [];

  const first = files[0]!;
  const templateId = options.templateId ?? "dispensa-universitaria";
  const courseTag = options.courseTag?.trim() || "Appunti Universitari";

  // 1. DOCX path (100% deterministic local extraction via mammoth)
  if (isDocx(first.mimeType, first.filename)) {
    const parsed = await convertDocxToAst(first.buffer, first.filename);
    warnings.push(...parsed.warnings);

    const doc: NoteDocument = {
      id: options.documentId,
      title: parsed.title,
      courseTag,
      templateId,
      watermark: options.watermark ?? false,
      docsity: {
        enabled: false,
        university: "",
        degreeCourse: "",
        subject: courseTag,
        professor: "",
        academicYear: "2025/2026",
        author: "",
        includeToc: true,
      },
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

    return { document: doc, assetBuffers, warnings };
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
      title: parsed.title,
      courseTag,
      templateId,
      watermark: options.watermark ?? false,
      docsity: {
        enabled: false,
        university: "",
        degreeCourse: "",
        subject: courseTag,
        professor: "",
        academicYear: "2025/2026",
        author: "",
        includeToc: true,
      },
      blocks: parsed.blocks,
      assets: [],
      sourceType: "manual",
      pageCount: Math.max(1, Math.ceil(parsed.blocks.length / 8)),
      ocrEngine: "local-fallback",
      createdAt: now,
      updatedAt: now,
    };

    return { document: doc, assetBuffers, warnings };
  }

  // 3. Images / PDF path -> Preprocess images with Sharp + Gemini 3.8 Flash (or smart local fallback)
  const mediaInputs: GeminiConversionInputItem[] = [];

  for (let i = 0; i < files.length; i += 1) {
    const f = files[i]!;
    if (isImageMime(f.mimeType, f.filename)) {
      const processed = await preprocessNoteImage(f.buffer, { highContrastScan: true });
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

  if (mediaInputs.length === 0) {
    throw new Error("Nessun file immagine, PDF o DOCX valido fornito.");
  }

  const apiKey = options.geminiApiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (apiKey) {
    const geminiResult = await convertMediaWithGemini(mediaInputs, {
      apiKey,
      model: options.geminiModel,
      validateTikz: options.validateTikz,
    });

    warnings.push(...geminiResult.warnings);
    assetBuffers.push(...geminiResult.extraAssets);

    const doc: NoteDocument = {
      id: options.documentId,
      title: geminiResult.title,
      courseTag: options.courseTag?.trim() || geminiResult.courseTag,
      templateId: options.templateId ?? geminiResult.suggestedTemplate,
      watermark: options.watermark ?? false,
      docsity: {
        enabled: false,
        university: "",
        degreeCourse: "",
        subject: options.courseTag?.trim() || geminiResult.courseTag,
        professor: "",
        academicYear: "2025/2026",
        author: "",
        includeToc: true,
      },
      blocks: geminiResult.blocks,
      assets: assetBuffers.map((a) => a.asset),
      sourceType: mediaInputs[0]?.kind === "pdf" ? "pdf" : "image",
      pageCount: files.length,
      ocrEngine: "gemini-3.8-flash",
      createdAt: now,
      updatedAt: now,
    };

    return { document: doc, assetBuffers, warnings };
  }

  // Local fallback when GEMINI_API_KEY is not configured yet:
  // Preserves real Sharp-enhanced page scans + provides structured editable template blocks
  warnings.push(
    "GEMINI_API_KEY non configurata: pre-elaborazione immagine eseguita localmente con Sharp. Aggiungi GEMINI_API_KEY in .env per attivare l'OCR multimodale Gemini 3.8 Flash."
  );

  const fallbackBlocks: NoteDocument["blocks"] = [
    {
      id: "fb-h1",
      type: "heading",
      level: 1,
      text: first.filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") || "Appunti Acquisiti",
      confidence: 0.9,
    },
    {
      id: "fb-note",
      type: "callout",
      variant: "note",
      title: "Modalità Locale Attiva (OCR AI non collegato)",
      body: "Le immagini caricate sono state ripulite automaticamente (contrasto e correzione sfondo). Configura `GEMINI_API_KEY` in `.env` per estrarre automaticamente testo manoscritto, formule e teoremi, oppure modifica e aggiungi blocchi qui sotto.",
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
    title: first.filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") || "Appunti Scansionati",
    courseTag,
    templateId,
    watermark: options.watermark ?? false,
    docsity: {
      enabled: false,
      university: "",
      degreeCourse: "",
      subject: courseTag,
      professor: "",
      academicYear: "2025/2026",
      author: "",
      includeToc: true,
    },
    blocks: fallbackBlocks,
    assets: assetBuffers.map((a) => a.asset),
    sourceType: mediaInputs[0]?.kind === "pdf" ? "pdf" : "image",
    pageCount: files.length,
    ocrEngine: "local-fallback",
    createdAt: now,
    updatedAt: now,
  };

  return { document: doc, assetBuffers, warnings };
}
