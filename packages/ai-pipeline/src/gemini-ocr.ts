import { GoogleGenAI } from "@google/genai";
import { validateTikzSnippet } from "@notetex/latex-compiler";
import type {
  CalloutVariant,
  DocumentAsset,
  DocumentBlock,
  TemplateId,
} from "@notetex/shared-ast";
import { z } from "zod";
import { cropFigureRegion } from "./image-preprocess.js";

const GeminiBlockSchema = z.object({
  type: z.enum(["heading", "paragraph", "math", "callout", "list", "table", "tikz", "figure", "code"]),
  confidence: z.number().min(0).max(1).optional(),
  level: z.number().int().min(1).max(3).optional(),
  text: z.string().optional(),
  latex: z.string().optional(),
  caption: z.string().optional(),
  variant: z.enum(["theorem", "definition", "proof", "example", "note", "warning"]).optional(),
  title: z.string().optional(),
  body: z.string().optional(),
  ordered: z.boolean().optional(),
  items: z.array(z.string()).optional(),
  headers: z.array(z.string()).optional(),
  rows: z.array(z.array(z.string())).optional(),
  code: z.string().optional(),
  language: z.string().optional(),
  pageIndex: z.number().int().min(0).optional(),
  figureBox: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
});

const GeminiResponseSchema = z.object({
  title: z.string().min(1),
  courseTag: z.string().min(1),
  suggestedTemplate: z
    .enum(["appunti-rapidi", "dispensa-universitaria", "formulario"])
    .optional(),
  blocks: z.array(GeminiBlockSchema).min(1),
});

const GEMINI_JSON_SCHEMA = {
  type: "object",
  required: ["title", "courseTag", "blocks"],
  properties: {
    title: {
      type: "string",
      description: "Titolo accademico sintetico e chiaro del documento in italiano (o lingua degli appunti).",
    },
    courseTag: {
      type: "string",
      description: "Nome breve della materia universitaria, es. 'Analisi Matematica II', 'Fisica I', 'Economia'.",
    },
    suggestedTemplate: {
      type: "string",
      enum: ["appunti-rapidi", "dispensa-universitaria", "formulario"],
    },
    blocks: {
      type: "array",
      items: {
        type: "object",
        required: ["type"],
        properties: {
          type: {
            type: "string",
            enum: ["heading", "paragraph", "math", "callout", "list", "table", "tikz", "figure", "code"],
          },
          confidence: {
            type: "number",
            description: "Confidenza OCR stimata tra 0 e 1 (abbassa sotto 0.78 se la grafia è ambigua).",
          },
          level: { type: "integer", description: "Livello titolo 1, 2 o 3 (per heading)." },
          text: {
            type: "string",
            description: "Testo con eventuale matematica inline racchiusa tra $...$ (per heading o paragraph).",
          },
          latex: {
            type: "string",
            description: "Formula matematica LaTeX pura senza $$ esterni (per block math).",
          },
          caption: { type: "string" },
          variant: {
            type: "string",
            enum: ["theorem", "definition", "proof", "example", "note", "warning"],
          },
          title: { type: "string", description: "Titolo del box (es. 'Teorema di Stokes')." },
          body: { type: "string", description: "Corpo del callout, supporta formule inline $...$." },
          ordered: { type: "boolean" },
          items: { type: "array", items: { type: "string" } },
          headers: { type: "array", items: { type: "string" } },
          rows: { type: "array", items: { type: "array", items: { type: "string" } } },
          code: {
            type: "string",
            description: "Codice TikZ (iniziando con \\begin{tikzpicture}) oppure codice sorgente (per type='code').",
          },
          language: { type: "string" },
          pageIndex: {
            type: "integer",
            description: "Indice 0-based della pagina di input da cui proviene eventuale figura/schema.",
          },
          figureBox: {
            type: "array",
            items: { type: "number" },
            description: "Bounding box normalizzato [ymin, xmin, ymax, xmax] tra 0 e 1000 dell'eventuale disegno.",
          },
        },
      },
    },
  },
};

export interface GeminiConversionInputItem {
  kind: "image" | "pdf";
  buffer: Buffer;
  mimeType: string;
  filename: string;
}

export interface GeminiConversionResult {
  title: string;
  courseTag: string;
  suggestedTemplate: TemplateId;
  blocks: DocumentBlock[];
  extraAssets: Array<{ asset: DocumentAsset; buffer: Buffer }>;
  warnings: string[];
}

const SYSTEM_PROMPT = `Sei un assistente EdTech specializzato nella trascrizione di appunti universitari (manoscritti, lavagne, slide, libri, PDF) in un AST strutturato pronto per LaTeX editoriale.
Regole rigorose:
1. Trascrivi con massima fedeltà tutto il testo, gli enunciati e le formule matematiche usando LaTeX standard ($...$ inline, blocco 'math' per equazioni isolate).
2. Riconosci automaticamente blocchi semantici universitari (Teorema, Definizione, Dimostrazione, Esempio, Nota, Attenzione) e usa type="callout" con variant appropriata.
3. Per schemi/grafici semplici (assi cartesiani, diagrammi a blocchi, alberi, triangoli, circuiti elementari) genera codice TikZ valido (\\begin{tikzpicture}...\\end{tikzpicture}) in type="tikz", indicando sempre anche pageIndex e figureBox [ymin,xmin,ymax,xmax] 0..1000 come fallback di sicurezza.
4. Per disegni complessi o fotografie non convertibili fedelmente in TikZ, usa type="figure" indicando pageIndex, figureBox [ymin,xmin,ymax,xmax] e caption descrittiva.
5. Imposta confidence < 0.78 sui blocchi dove la scrittura a mano è poco leggibile o incerta.`;

export async function convertMediaWithGemini(
  items: GeminiConversionInputItem[],
  options?: {
    apiKey?: string;
    model?: string;
    validateTikz?: boolean;
  }
): Promise<GeminiConversionResult> {
  const apiKey = options?.apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY mancante.");
  }

  const model = options?.model || process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const ai = new GoogleGenAI({ apiKey });

  const inputParts: Array<
    | { type: "text"; text: string }
    | { type: "image"; data: string; mime_type: string }
    | { type: "document"; data: string; mime_type: "application/pdf" }
  > = [
    {
      type: "text",
      text: `Converti questi ${items.length} file di appunti universitari in blocchi JSON strutturati. Mantieni l'ordine logico delle pagine.`,
    },
  ];

  for (const item of items) {
    const base64 = item.buffer.toString("base64");
    if (item.kind === "pdf") {
      inputParts.push({
        type: "document",
        data: base64,
        mime_type: "application/pdf",
      });
    } else {
      inputParts.push({
        type: "image",
        data: base64,
        mime_type: item.mimeType,
      });
    }
  }

  const interaction = await ai.interactions.create({
    model,
    system_instruction: SYSTEM_PROMPT,
    input: inputParts as never,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: GEMINI_JSON_SCHEMA,
    },
  });

  const rawText = interaction.output_text;
  if (!rawText) {
    throw new Error("Gemini non ha restituito output testuale strutturato.");
  }

  const parsedJson = JSON.parse(rawText);
  const validated = GeminiResponseSchema.parse(parsedJson);

  const warnings: string[] = [];
  const extraAssets: Array<{ asset: DocumentAsset; buffer: Buffer }> = [];
  const blocks: DocumentBlock[] = [];
  const shouldValidateTikz = options?.validateTikz ?? true;

  for (let i = 0; i < validated.blocks.length; i += 1) {
    const raw = validated.blocks[i]!;
    const id = `blk-${i + 1}-${Math.random().toString(36).slice(2, 6)}`;
    const confidence = raw.confidence ?? 0.92;

    if (raw.type === "heading") {
      const lvl = (raw.level === 1 || raw.level === 2 || raw.level === 3 ? raw.level : 1) as 1 | 2 | 3;
      blocks.push({ id, type: "heading", level: lvl, text: raw.text || raw.title || "Sezione", confidence });
    } else if (raw.type === "paragraph") {
      blocks.push({ id, type: "paragraph", text: raw.text || "", confidence });
    } else if (raw.type === "math") {
      blocks.push({
        id,
        type: "math",
        latex: raw.latex || raw.text || "",
        caption: raw.caption,
        confidence,
      });
    } else if (raw.type === "callout") {
      blocks.push({
        id,
        type: "callout",
        variant: (raw.variant ?? "note") as CalloutVariant,
        title: raw.title || "Nota",
        body: raw.body || raw.text || "",
        confidence,
      });
    } else if (raw.type === "list") {
      blocks.push({
        id,
        type: "list",
        ordered: Boolean(raw.ordered),
        items: raw.items ?? [],
        confidence,
      });
    } else if (raw.type === "table") {
      blocks.push({
        id,
        type: "table",
        caption: raw.caption,
        headers: raw.headers ?? [],
        rows: raw.rows ?? [],
        confidence,
      });
    } else if (raw.type === "code") {
      blocks.push({
        id,
        type: "code",
        language: raw.language,
        code: raw.code || raw.text || "",
        caption: raw.caption,
        confidence,
      });
    } else if (raw.type === "figure") {
      const pageIdx = raw.pageIndex ?? 0;
      const sourceItem = items[pageIdx];
      if (sourceItem && sourceItem.kind === "image" && raw.figureBox) {
        const cropped = await cropFigureRegion(sourceItem.buffer, raw.figureBox);
        const assetId = `crop-${i + 1}-${Date.now().toString(36)}`;
        const filename = `${assetId}.png`;
        extraAssets.push({
          asset: {
            id: assetId,
            filename,
            mimeType: "image/png",
            kind: "figure-crop",
            width: cropped.width,
            height: cropped.height,
          },
          buffer: cropped.enhancedBuffer,
        });
        blocks.push({
          id,
          type: "figure",
          assetId,
          caption: raw.caption || "Schema estratto dagli appunti",
          widthRatio: 0.78,
          confidence,
        });
      }
    } else if (raw.type === "tikz") {
      const tikzCode = raw.code || "";
      let tikzValid = true;

      if (shouldValidateTikz && tikzCode.trim()) {
        const check = await validateTikzSnippet(tikzCode);
        tikzValid = check.valid;
        if (!check.valid) {
          warnings.push(`TikZ al blocco ${i + 1} non compilabile (${check.error ?? "errore sintassi"}): attivato fallback immagine.`);
        }
      }

      let fallbackAssetId: string | undefined;
      const pageIdx = raw.pageIndex ?? 0;
      const sourceItem = items[pageIdx];
      if (!tikzValid && sourceItem && sourceItem.kind === "image" && raw.figureBox) {
        const cropped = await cropFigureRegion(sourceItem.buffer, raw.figureBox);
        fallbackAssetId = `tikz-fb-${i + 1}-${Date.now().toString(36)}`;
        extraAssets.push({
          asset: {
            id: fallbackAssetId,
            filename: `${fallbackAssetId}.png`,
            mimeType: "image/png",
            kind: "figure-crop",
            width: cropped.width,
            height: cropped.height,
          },
          buffer: cropped.enhancedBuffer,
        });
      }

      if (tikzValid || fallbackAssetId) {
        blocks.push({
          id,
          type: "tikz",
          code: tikzCode,
          caption: raw.caption,
          validated: tikzValid,
          fallbackAssetId,
          confidence,
        });
      }
    }
  }

  return {
    title: validated.title,
    courseTag: validated.courseTag,
    suggestedTemplate: validated.suggestedTemplate ?? "dispensa-universitaria",
    blocks,
    extraAssets,
    warnings,
  };
}
