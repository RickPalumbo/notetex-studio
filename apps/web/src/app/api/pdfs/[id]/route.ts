import { NextResponse } from "next/server";
import {
  compileLatexToPdf,
  generateLatexSource,
  sanitizeAssetFilename,
} from "@notetex/latex-compiler";
import {
  getDocumentById,
  readCompiledPdf,
  readDocumentAsset,
  saveCompiledPdf,
} from "@/lib/store";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Params) {
  const { id } = await params;
  const url = new URL(req.url);
  const download = url.searchParams.get("download") === "1";

  const doc = await getDocumentById(id);
  if (!doc) {
    return NextResponse.json({ error: "Documento non trovato." }, { status: 404 });
  }

  let pdfBuffer = await readCompiledPdf(id);

  // Compile on-the-fly if not yet cached
  if (!pdfBuffer) {
    const generated = generateLatexSource(doc);
    const assets: Array<{ filename: string; buffer: Buffer }> = [];
    for (const asset of generated.requiredAssets) {
      const buf = await readDocumentAsset(doc.id, asset.filename);
      if (buf) assets.push({ filename: sanitizeAssetFilename(asset.filename), buffer: buf });
    }
    const compiled = await compileLatexToPdf({ tex: generated.tex, assets });
    if (!compiled.success || !compiled.pdfBuffer) {
      return NextResponse.json(
        { error: compiled.errorMessage || "Compilazione non riuscita", logs: compiled.logs },
        { status: 500 }
      );
    }
    pdfBuffer = compiled.pdfBuffer;
    await saveCompiledPdf(id, pdfBuffer);
  }

  const safeSlug = sanitizeAssetFilename(
    doc.title.toLowerCase().replace(/\s+/g, "-").slice(0, 48) || doc.id
  );

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeSlug}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
