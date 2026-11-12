import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { buildDemoNoteDocument } from "@notetex/ai-pipeline";
import { sanitizeAssetFilename } from "@notetex/latex-compiler";
import {
  type BillingState,
  type NoteDocument,
  NoteDocumentSchema,
  createDefaultBillingState,
} from "@notetex/shared-ast";

export interface SyncEvent {
  id: string;
  source: "web" | "mobile-companion" | "api";
  action: "created" | "updated" | "compiled" | "captured";
  documentId: string;
  documentTitle: string;
  timestamp: string;
}

interface DatabaseState {
  documents: NoteDocument[];
  billing: BillingState;
  syncEvents: SyncEvent[];
}

function resolveDataDir(): string {
  if (process.env.NOTETEX_DATA_DIR) {
    return path.resolve(process.env.NOTETEX_DATA_DIR);
  }
  const cwd = process.cwd();
  // If launched from apps/web, anchor data dir at monorepo root/data for consistency
  if (existsSync(path.join(cwd, "../../packages/shared-ast"))) {
    return path.resolve(cwd, "../../data");
  }
  return path.resolve(cwd, "data");
}

const DATA_DIR = resolveDataDir();
const DB_PATH = path.join(DATA_DIR, "db.json");
const ASSETS_DIR = path.join(DATA_DIR, "assets");
const PDFS_DIR = path.join(DATA_DIR, "pdfs");

// Simple in-process mutex to prevent concurrent JSON write races
let writeQueue: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => undefined);
  return next;
}

async function ensureDirs(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(ASSETS_DIR, { recursive: true });
  await fs.mkdir(PDFS_DIR, { recursive: true });
}

function createInitialSeed(): DatabaseState {
  const analisi = buildDemoNoteDocument("analisi-2-polimi", "demo-analisi-2");
  const fisica = buildDemoNoteDocument("fisica-2-elettromagnetismo", "demo-fisica-2");
  const micro = buildDemoNoteDocument("microeconomia-bocconi", "demo-micro-1");
  const now = new Date().toISOString();

  return {
    documents: [analisi, fisica, micro],
    billing: createDefaultBillingState(),
    syncEvents: [
      {
        id: "sync-seed-1",
        source: "mobile-companion",
        action: "captured",
        documentId: analisi.id,
        documentTitle: analisi.title,
        timestamp: now,
      },
      {
        id: "sync-seed-2",
        source: "web",
        action: "updated",
        documentId: fisica.id,
        documentTitle: fisica.title,
        timestamp: now,
      },
    ],
  };
}

async function readDbUnsafe(): Promise<DatabaseState> {
  await ensureDirs();
  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    return {
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      billing: parsed.billing ?? createDefaultBillingState(),
      syncEvents: Array.isArray(parsed.syncEvents) ? parsed.syncEvents : [],
    };
  } catch {
    const seed = createInitialSeed();
    await fs.writeFile(DB_PATH, JSON.stringify(seed, null, 2), "utf8");
    return seed;
  }
}

async function writeDbUnsafe(state: DatabaseState): Promise<void> {
  await ensureDirs();
  const tmpPath = `${DB_PATH}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(state, null, 2), "utf8");
  await fs.rename(tmpPath, DB_PATH);
}

export async function listDocuments(): Promise<NoteDocument[]> {
  return withLock(async () => {
    const db = await readDbUnsafe();
    return [...db.documents].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  });
}

export async function getDocumentById(id: string): Promise<NoteDocument | null> {
  return withLock(async () => {
    const db = await readDbUnsafe();
    return db.documents.find((d) => d.id === id) ?? null;
  });
}

export async function upsertDocument(
  doc: NoteDocument,
  syncSource: SyncEvent["source"] = "web",
  syncAction: SyncEvent["action"] = "updated"
): Promise<NoteDocument> {
  const validated = NoteDocumentSchema.parse({
    ...doc,
    updatedAt: new Date().toISOString(),
  });

  return withLock(async () => {
    const db = await readDbUnsafe();
    const idx = db.documents.findIndex((d) => d.id === validated.id);
    if (idx >= 0) {
      db.documents[idx] = validated;
    } else {
      db.documents.unshift(validated);
    }
    db.syncEvents.unshift({
      id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      source: syncSource,
      action: syncAction,
      documentId: validated.id,
      documentTitle: validated.title,
      timestamp: validated.updatedAt,
    });
    db.syncEvents = db.syncEvents.slice(0, 30);
    await writeDbUnsafe(db);
    return validated;
  });
}

export async function deleteDocumentById(id: string): Promise<boolean> {
  return withLock(async () => {
    const db = await readDbUnsafe();
    const before = db.documents.length;
    db.documents = db.documents.filter((d) => d.id !== id);
    if (db.documents.length === before) return false;
    await writeDbUnsafe(db);
    const safeId = sanitizeAssetFilename(id);
    await fs.rm(path.join(ASSETS_DIR, safeId), { recursive: true, force: true }).catch(() => undefined);
    await fs.rm(path.join(PDFS_DIR, `${safeId}.pdf`), { force: true }).catch(() => undefined);
    return true;
  });
}

export async function saveDocumentAsset(
  docId: string,
  filename: string,
  buffer: Buffer
): Promise<string> {
  const safeDoc = sanitizeAssetFilename(docId);
  const safeFile = sanitizeAssetFilename(filename);
  const dir = path.join(ASSETS_DIR, safeDoc);
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, safeFile);
  await fs.writeFile(target, buffer);
  return target;
}

export async function readDocumentAsset(docId: string, filename: string): Promise<Buffer | null> {
  const safeDoc = sanitizeAssetFilename(docId);
  const safeFile = sanitizeAssetFilename(filename);
  try {
    return await fs.readFile(path.join(ASSETS_DIR, safeDoc, safeFile));
  } catch {
    return null;
  }
}

export async function saveCompiledPdf(docId: string, pdfBuffer: Buffer): Promise<void> {
  await ensureDirs();
  const safeDoc = sanitizeAssetFilename(docId);
  await fs.writeFile(path.join(PDFS_DIR, `${safeDoc}.pdf`), pdfBuffer);
}

export async function readCompiledPdf(docId: string): Promise<Buffer | null> {
  const safeDoc = sanitizeAssetFilename(docId);
  try {
    return await fs.readFile(path.join(PDFS_DIR, `${safeDoc}.pdf`));
  } catch {
    return null;
  }
}

export async function getBillingState(): Promise<BillingState> {
  return withLock(async () => {
    const db = await readDbUnsafe();
    return db.billing;
  });
}

export async function mutateBillingState(
  updater: (current: BillingState) => BillingState
): Promise<BillingState> {
  return withLock(async () => {
    const db = await readDbUnsafe();
    db.billing = updater(db.billing);
    await writeDbUnsafe(db);
    return db.billing;
  });
}

export async function getSyncFeed(): Promise<SyncEvent[]> {
  return withLock(async () => {
    const db = await readDbUnsafe();
    return db.syncEvents;
  });
}
