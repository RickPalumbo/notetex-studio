import { NextResponse } from "next/server";
import { NoteDocumentSchema } from "@notetex/shared-ast";
import { deleteDocumentById, getDocumentById, upsertDocument } from "@/lib/store";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const doc = await getDocumentById(id);
  if (!doc) {
    return NextResponse.json({ error: "Documento non trovato." }, { status: 404 });
  }
  return NextResponse.json({ document: doc });
}

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const existing = await getDocumentById(id);
  if (!existing) {
    return NextResponse.json({ error: "Documento non trovato." }, { status: 404 });
  }

  try {
    const patch = (await req.json()) as Record<string, unknown>;
    const merged = NoteDocumentSchema.parse({
      ...existing,
      ...patch,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    });

    const saved = await upsertDocument(merged, "web", "updated");
    return NextResponse.json({ document: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Payload aggiornamento non valido" },
      { status: 400 }
    );
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const deleted = await deleteDocumentById(id);
  if (!deleted) {
    return NextResponse.json({ error: "Documento non trovato." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
