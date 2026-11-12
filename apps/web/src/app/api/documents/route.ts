import { NextResponse } from "next/server";
import { DEMO_SAMPLES_CATALOG, buildDemoNoteDocument } from "@notetex/ai-pipeline";
import { NoteDocumentSchema, type NoteDocument } from "@notetex/shared-ast";
import { getBillingState, getSyncFeed, listDocuments, upsertDocument } from "@/lib/store";

export async function GET() {
  const [documents, billing, syncEvents] = await Promise.all([
    listDocuments(),
    getBillingState(),
    getSyncFeed(),
  ]);
  return NextResponse.json({
    documents,
    billing,
    syncEvents,
    samples: DEMO_SAMPLES_CATALOG,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      sampleId?: string;
      title?: string;
      courseTag?: string;
      templateId?: NoteDocument["templateId"];
    };

    const newId = `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    if (body.sampleId) {
      const demoDoc = buildDemoNoteDocument(body.sampleId, newId);
      const saved = await upsertDocument(demoDoc, "web", "created");
      return NextResponse.json({ document: saved }, { status: 201 });
    }

    const now = new Date().toISOString();
    const fresh: NoteDocument = NoteDocumentSchema.parse({
      id: newId,
      title: body.title?.trim() || "Nuovi Appunti Universitari",
      courseTag: body.courseTag?.trim() || "Corso Universitario",
      templateId: body.templateId ?? "dispensa-universitaria",
      watermark: false,
      docsity: {
        enabled: false,
        university: "",
        degreeCourse: "",
        subject: body.courseTag?.trim() || "",
        professor: "",
        academicYear: "2025/2026",
        author: "",
        includeToc: true,
      },
      blocks: [
        {
          id: "blk-1",
          type: "heading",
          level: 1,
          text: "Introduzione e Concetti Chiave",
        },
        {
          id: "blk-2",
          type: "paragraph",
          text: "Inizia a modificare questi appunti oppure aggiungi **teoremi**, **formule** e **tabelle** usando i pulsanti qui sotto.",
        },
        {
          id: "blk-3",
          type: "callout",
          variant: "definition",
          title: "Definizione Fondamentale",
          body: "Sia $f: A \\subseteq \\mathbb{R} \\to \\mathbb{R}$ una funzione continua nell'intervallo $[a,b]$.",
        },
      ],
      assets: [],
      sourceType: "manual",
      pageCount: 1,
      ocrEngine: "manual",
      createdAt: now,
      updatedAt: now,
    });

    const saved = await upsertDocument(fresh, "web", "created");
    return NextResponse.json({ document: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Errore creazione documento" },
      { status: 400 }
    );
  }
}
