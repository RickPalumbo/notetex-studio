import { NextResponse } from "next/server";
import {
  buildDemoNoteDocument,
  convertUploadedFilesToDocument,
  generateSyntheticNotebookPng,
  type UploadedInputFile,
} from "@notetex/ai-pipeline";
import {
  TemplateIdSchema,
  canConvertPages,
  consumeCredits,
} from "@notetex/shared-ast";
import {
  getBillingState,
  mutateBillingState,
  saveDocumentAsset,
  upsertDocument,
} from "@/lib/store";

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    const documentId = `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    // JSON mode: quick demo sample or synthetic image test
    if (contentType.includes("application/json")) {
      const body = (await req.json()) as {
        sampleId?: string;
        syntheticScanTest?: boolean;
        templateId?: string;
        courseTag?: string;
      };

      if (body.syntheticScanTest) {
        const pngBuffer = await generateSyntheticNotebookPng();
        const result = await convertUploadedFilesToDocument(
          [{ filename: "appunti_quaderno_lezione.png", mimeType: "image/png", buffer: pngBuffer }],
          {
            documentId,
            templateId: body.templateId ? TemplateIdSchema.parse(body.templateId) : "dispensa-universitaria",
            courseTag: body.courseTag || "Analisi Matematica I",
            watermark: false,
          }
        );

        for (const item of result.assetBuffers) {
          await saveDocumentAsset(documentId, item.asset.filename, item.buffer);
        }
        const saved = await upsertDocument(result.document, "mobile-companion", "captured");
        const billing = await getBillingState();
        return NextResponse.json({
          document: saved,
          warnings: result.warnings,
          billing,
        });
      }

      if (body.sampleId) {
        const demoDoc = buildDemoNoteDocument(body.sampleId, documentId);
        if (body.templateId) {
          demoDoc.templateId = TemplateIdSchema.parse(body.templateId);
        }
        const saved = await upsertDocument(demoDoc, "web", "created");
        const billing = await getBillingState();
        return NextResponse.json({
          document: saved,
          warnings: [],
          billing,
        });
      }

      return NextResponse.json({ error: "Richiesta JSON non valida." }, { status: 400 });
    }

    // Multipart upload mode (Images, PDF, DOCX, TXT/MD)
    const formData = await req.formData();
    const rawFiles = formData.getAll("files");
    const templateRaw = formData.get("templateId");
    const courseRaw = formData.get("courseTag");
    const syncSourceRaw = formData.get("syncSource");

    const parsedFiles: UploadedInputFile[] = [];
    for (const item of rawFiles) {
      if (item instanceof File && item.size > 0) {
        const ab = await item.arrayBuffer();
        parsedFiles.push({
          filename: item.name || "appunti.png",
          mimeType: item.type || "application/octet-stream",
          buffer: Buffer.from(ab),
        });
      }
    }

    if (parsedFiles.length === 0) {
      return NextResponse.json(
        { error: "Carica almeno un file (JPG, PNG, PDF, DOCX o Markdown)." },
        { status: 400 }
      );
    }

    const billing = await getBillingState();
    const pageCost = parsedFiles.length;
    if (!canConvertPages(billing, pageCost)) {
      return NextResponse.json(
        {
          error: "Crediti mensili esauriti. Attiva Student Pro o un Exam Pack per continuare.",
          code: "INSUFFICIENT_CREDITS",
          billing,
        },
        { status: 402 }
      );
    }

    const templateId =
      typeof templateRaw === "string" && templateRaw
        ? TemplateIdSchema.parse(templateRaw)
        : "dispensa-universitaria";
    const courseTag =
      typeof courseRaw === "string" && courseRaw.trim() ? courseRaw.trim() : "Corso Universitario";
    const syncSource = syncSourceRaw === "mobile-companion" ? "mobile-companion" : "web";

    const result = await convertUploadedFilesToDocument(parsedFiles, {
      documentId,
      templateId,
      courseTag,
      watermark: billing.plan === "free" && !billing.unlockedDocsityExports,
    });

    for (const item of result.assetBuffers) {
      await saveDocumentAsset(documentId, item.asset.filename, item.buffer);
    }

    const saved = await upsertDocument(
      result.document,
      syncSource,
      syncSource === "mobile-companion" ? "captured" : "created"
    );

    const updatedBilling = await mutateBillingState((curr) => consumeCredits(curr, pageCost));

    return NextResponse.json({
      document: saved,
      warnings: result.warnings,
      billing: updatedBilling,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Errore durante la conversione" },
      { status: 500 }
    );
  }
}
