import { NextResponse } from "next/server";
import {
  convertUploadedFilesToDocument,
  generateSyntheticNotebookPng,
} from "@notetex/ai-pipeline";
import { getSyncFeed, listDocuments, saveDocumentAsset, upsertDocument } from "@/lib/store";

export async function GET() {
  const [syncEvents, docs] = await Promise.all([getSyncFeed(), listDocuments()]);
  return NextResponse.json({
    pairingCode: "NTX-POLI-4829",
    connectedMobileDevice: "Expo Companion Ready (Fase 4 API)",
    documentsCount: docs.length,
    syncEvents,
  });
}

export async function POST() {
  // Simulates an instant photo capture pushed from the iOS/Android Companion App in classroom
  const pngBuffer = await generateSyntheticNotebookPng();
  const docId = `mob-${Date.now().toString(36)}`;
  const converted = await convertUploadedFilesToDocument(
    [{ filename: "lavagna_lezione_live.png", mimeType: "image/png", buffer: pngBuffer }],
    {
      documentId: docId,
      templateId: "appunti-rapidi",
      courseTag: "Analisi Matematica I (Scatto Live)",
      watermark: false,
    }
  );

  for (const asset of converted.assetBuffers) {
    await saveDocumentAsset(docId, asset.asset.filename, asset.buffer);
  }

  const saved = await upsertDocument(converted.document, "mobile-companion", "captured");
  return NextResponse.json({ document: saved, syncEvents: await getSyncFeed() }, { status: 201 });
}
