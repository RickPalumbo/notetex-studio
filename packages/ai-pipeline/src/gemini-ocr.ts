import { GoogleGenAI } from "@google/genai";
import {
  OCR_EXTRACTION_JSON_SCHEMA,
  OCR_SYSTEM_PROMPT,
  OcrRawPayloadSchema,
  finalizeOcrPayload,
  type OcrExtractionInputItem,
  type OcrExtractionResult,
  type OcrProvider,
} from "./ocr-provider.js";

export type GeminiConversionInputItem = OcrExtractionInputItem;
export type GeminiConversionResult = OcrExtractionResult;

export interface GeminiOcrProviderOptions {
  apiKey?: string;
  model?: string;
}

export function createGeminiOcrProvider(options?: GeminiOcrProviderOptions): OcrProvider {
  const apiKey = options?.apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY mancante.");
  }

  const model = options?.model || process.env.GEMINI_MODEL || "gemini-3.8-flash";

  return {
    id: `gemini:${model}`,
    engineName: "gemini-3.8-flash",
    async extract(items: OcrExtractionInputItem[]) {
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
        system_instruction: OCR_SYSTEM_PROMPT,
        input: inputParts as never,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: OCR_EXTRACTION_JSON_SCHEMA,
        },
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        throw new Error("Gemini non ha restituito output testuale strutturato.");
      }

      const parsedJson = JSON.parse(rawText);
      return OcrRawPayloadSchema.parse(parsedJson);
    },
  };
}

export async function convertMediaWithGemini(
  items: GeminiConversionInputItem[],
  options?: {
    apiKey?: string;
    model?: string;
    validateTikz?: boolean;
    tectonicPath?: string;
    offline?: boolean;
  }
): Promise<GeminiConversionResult> {
  const provider = createGeminiOcrProvider({
    apiKey: options?.apiKey,
    model: options?.model,
  });

  const payload = await provider.extract(items);
  return finalizeOcrPayload(payload, items, {
    validateTikz: options?.validateTikz,
    tectonicPath: options?.tectonicPath,
    offline: options?.offline,
  });
}
