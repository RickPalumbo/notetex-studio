import { NextResponse } from "next/server";
import { readDocumentAsset } from "@/lib/store";

type Params = { params: Promise<{ docId: string; filename: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { docId, filename } = await params;
  const buf = await readDocumentAsset(docId, filename);
  if (!buf) {
    return NextResponse.json({ error: "Asset non trovato." }, { status: 404 });
  }

  const ext = filename.split(".").pop()?.toLowerCase();
  const contentType =
    ext === "jpg" || ext === "jpeg"
      ? "image/jpeg"
      : ext === "webp"
        ? "image/webp"
        : "image/png";

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
