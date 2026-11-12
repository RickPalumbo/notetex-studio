import JSZip from "jszip";
import { NextResponse } from "next/server";
import {
  compileLatexToPdf,
  generateLatexSource,
  sanitizeAssetFilename,
} from "@notetex/latex-compiler";
import { NoteDocumentSchema, canExportTex } from "@notetex/shared-ast";
import {
  getBillingState,
  getDocumentById,
  readDocumentAsset,
  saveCompiledPdf,
  upsertDocument,
} from "@/lib/store";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      documentId?: string;
      document?: unknown;
      mode?: "preview" | "pdf" | "tex" | "zip";
    };

    const mode = body.mode ?? "preview";

    let doc = body.documentId ? await getDocumentById(body.documentId) : null;
    if (body.document) {
      doc = NoteDocumentSchema.parse(body.document);
      await upsertDocument(doc, "web", "updated");
    }

    if (!doc) {
      return NextResponse.json({ error: "Documento non trovato." }, { status: 404 });
    }

    const billing = await getBillingState();
    const generated = generateLatexSource(doc);
    const safeSlug = sanitizeAssetFilename(
      doc.title.toLowerCase().replace(/\s+/g, "-").slice(0, 48) || doc.id
    );

    if (mode === "tex") {
      if (!canExportTex(billing)) {
        return NextResponse.json(
          { error: "L'export .tex richiede Student Pro o un Exam Pack.", code: "PRO_REQUIRED" },
          { status: 402 }
        );
      }
      return new NextResponse(generated.tex, {
        status: 200,
        headers: {
          "Content-Type": "application/x-tex; charset=utf-8",
          "Content-Disposition": `attachment; filename="${safeSlug}.tex"`,
        },
      });
    }

    // Load required binary assets for Tectonic or ZIP export
    const assetsPayload: Array<{ filename: string; buffer: Buffer }> = [];
    for (const asset of generated.requiredAssets) {
      const buf = await readDocumentAsset(doc.id, asset.filename);
      if (buf) {
        assetsPayload.push({ filename: sanitizeAssetFilename(asset.filename), buffer: buf });
      }
    }

    if (mode === "zip") {
      if (!canExportTex(billing)) {
        return NextResponse.json(
          { error: "L'export sorgente .zip richiede Student Pro o un Exam Pack.", code: "PRO_REQUIRED" },
          { status: 402 }
        );
      }
      const zip = new JSZip();
      zip.file("main.tex", generated.tex);
      for (const a of assetsPayload) {
        zip.file(a.filename, a.buffer);
      }
      const zipBuf = await zip.generateAsync({ type: "nodebuffer" });
      return new NextResponse(new Uint8Array(zipBuf), {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${safeSlug}-latex-kit.zip"`,
        },
      });
    }

    // Compile PDF via Tectonic sandbox
    const compiled = await compileLatexToPdf({
      tex: generated.tex,
      assets: assetsPayload,
      timeoutMs: 45000,
    });

    if (!compiled.success || !compiled.pdfBuffer) {
      return NextResponse.json(
        {
          success: false,
          tex: generated.tex,
          warnings: generated.warnings,
          durationMs: compiled.durationMs,
          errorMessage: compiled.errorMessage || "Compilazione PDF fallita.",
          logs: compiled.logs,
        },
        { status: 422 }
      );
    }

    await saveCompiledPdf(doc.id, compiled.pdfBuffer);
    await upsertDocument(
      {
        ...doc,
        lastCompiledAt: new Date().toISOString(),
      },
      "web",
      "compiled"
    );

    if (mode === "pdf") {
      return new NextResponse(new Uint8Array(compiled.pdfBuffer), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${safeSlug}.pdf"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json({
      success: true,
      tex: generated.tex,
      pdfUrl: `/api/pdfs/${encodeURIComponent(doc.id)}?t=${Date.now()}`,
      warnings: generated.warnings,
      durationMs: compiled.durationMs,
      pdfSizeBytes: compiled.pdfBuffer.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Errore compilazione" },
      { status: 500 }
    );
  }
}
