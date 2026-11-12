"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BookMarked,
  Check,
  Download,
  Loader2,
  Save,
} from "lucide-react";
import type {
  BillingState,
  DocsityMetadata,
  DocumentBlock,
  NoteDocument,
  TemplateId,
} from "@notetex/shared-ast";
import { BlockEditor } from "@/components/BlockEditor";
import { ExportModal } from "@/components/ExportModal";
import { LivePreview } from "@/components/LivePreview";
import { Navbar } from "@/components/Navbar";
import { TemplateSidebar } from "@/components/TemplateSidebar";

export default function DocumentStudioPage() {
  const params = useParams<{ id: string }>();
  const docId = params.id;

  const [doc, setDoc] = useState<NoteDocument | null>(null);
  const [billing, setBilling] = useState<BillingState | null>(null);
  const [health, setHealth] = useState<{
    tectonicAvailable?: boolean;
    geminiConfigured?: boolean;
  }>({});
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty">("saved");

  // Compilation & PDF Preview state
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [compilingPdf, setCompilingPdf] = useState(false);
  const [compileDurationMs, setCompileDurationMs] = useState<number | null>(null);
  const [compileError, setCompileError] = useState<string | null>(null);

  // Export & Docsity modal
  const [exportOpen, setExportOpen] = useState(false);
  const [downloadingMode, setDownloadingMode] = useState<"pdf" | "tex" | "zip" | null>(null);
  const [highlightedBlockId, setHighlightedBlockId] = useState<string | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [docRes, billRes, healthRes] = await Promise.all([
          fetch(`/api/documents/${encodeURIComponent(docId)}`, { cache: "no-store" }),
          fetch("/api/billing", { cache: "no-store" }),
          fetch("/api/health", { cache: "no-store" }),
        ]);
        if (active && docRes.ok) {
          const data = await docRes.json();
          setDoc(data.document);
          if (data.document?.lastCompiledAt) {
            setPdfUrl(`/api/pdfs/${encodeURIComponent(docId)}`);
          }
        }
        if (active && billRes.ok) {
          const bData = await billRes.json();
          setBilling(bData.billing);
        }
        if (active && healthRes.ok) {
          setHealth(await healthRes.json());
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [docId]);

  const persistDocument = useCallback(async (nextDoc: NoteDocument) => {
    setSaveState("saving");
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(nextDoc.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextDoc),
      });
      if (res.ok) {
        setSaveState("saved");
      }
    } catch {
      setSaveState("dirty");
    }
  }, []);

  const updateDocument = (updater: (prev: NoteDocument) => NoteDocument) => {
    setDoc((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      setSaveState("dirty");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        persistDocument(next);
      }, 600);
      return next;
    });
  };

  const handleCompilePdf = async () => {
    if (!doc) return;
    setCompilingPdf(true);
    setCompileError(null);
    try {
      const res = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: doc.id, document: doc, mode: "preview" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setCompileError(data.errorMessage || data.error || "Errore compilazione PDF.");
        return;
      }
      setPdfUrl(data.pdfUrl);
      setCompileDurationMs(data.durationMs ?? null);
      setSaveState("saved");
    } catch (err) {
      setCompileError(err instanceof Error ? err.message : "Errore di rete compilazione");
    } finally {
      setCompilingPdf(false);
    }
  };

  const handleDownload = async (mode: "pdf" | "tex" | "zip") => {
    if (!doc) return;
    setDownloadingMode(mode);
    setCompileError(null);
    try {
      const res = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: doc.id, document: doc, mode }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        alert(errData.errorMessage || errData.error || "Errore durante l'esportazione.");
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = window.document.createElement("a");
      const slug = doc.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48) || doc.id;
      a.href = url;
      a.download =
        mode === "pdf"
          ? `${slug}.pdf`
          : mode === "tex"
            ? `${slug}.tex`
            : `${slug}-latex-kit.zip`;
      window.document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      if (mode === "pdf") {
        setPdfUrl(`/api/pdfs/${encodeURIComponent(doc.id)}?t=${Date.now()}`);
      }
    } finally {
      setDownloadingMode(null);
    }
  };

  const handleSelectBlock = (blockId: string) => {
    setHighlightedBlockId(blockId);
    const el = window.document.getElementById(`editor-block-${blockId}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => setHighlightedBlockId(null), 1800);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar billing={billing} />
        <div className="flex items-center justify-center py-24 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Caricamento Studio...
        </div>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar billing={billing} />
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <h1 className="text-xl font-bold text-slate-900">Documento non trovato</h1>
          <Link
            href="/"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Torna alla Libreria
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar
        billing={billing}
        tectonicAvailable={health.tectonicAvailable}
        geminiConfigured={health.geminiConfigured}
      />

      {/* Workspace Top Bar (Step 3 -> Step 4) */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link
              href="/"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
              title="Torna alla libreria"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={doc.title}
                onChange={(e) => updateDocument((d) => ({ ...d, title: e.target.value }))}
                className="w-full truncate bg-transparent text-base font-bold text-slate-900 focus:outline-none sm:text-lg"
              />
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>Step 3: Scegli Stile &amp; Rifinisci → Step 4: Esporta</span>
                <span>•</span>
                <input
                  type="text"
                  value={doc.courseTag}
                  onChange={(e) => updateDocument((d) => ({ ...d, courseTag: e.target.value }))}
                  className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-600">
              {saveState === "saving" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Salvataggio...
                </>
              ) : saveState === "dirty" ? (
                <>
                  <Save className="h-3.5 w-3.5 text-amber-600" /> Modifiche...
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" /> Salvato
                </>
              )}
            </span>

            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
            >
              <BookMarked className="h-4 w-4" />
              Kit Docsity-Ready &amp; .tex
            </button>

            <button
              type="button"
              disabled={downloadingMode !== null}
              onClick={() => handleDownload("pdf")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
            >
              {downloadingMode === "pdf" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Scarica PDF
            </button>
          </div>
        </div>
      </div>

      {/* 3-Pane Studio Workspace */}
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-12">
        {/* Left Sidebar: Templates & Outline */}
        <div className="lg:col-span-3 xl:col-span-2">
          <TemplateSidebar
            document={doc}
            onChangeTemplate={(templateId: TemplateId) =>
              updateDocument((d) => ({ ...d, templateId }))
            }
            onToggleDocsity={(enabled: boolean) =>
              updateDocument((d) => ({ ...d, docsity: { ...d.docsity, enabled } }))
            }
            onToggleToc={(includeToc: boolean) =>
              updateDocument((d) => ({ ...d, docsity: { ...d.docsity, includeToc } }))
            }
            onOpenExportModal={() => setExportOpen(true)}
            onSelectBlock={handleSelectBlock}
          />
        </div>

        {/* Center Pane: Visual Block Editor */}
        <div className="lg:col-span-5 xl:col-span-5">
          <BlockEditor
            docId={doc.id}
            blocks={doc.blocks}
            assets={doc.assets}
            highlightedBlockId={highlightedBlockId}
            onChangeBlocks={(blocks: DocumentBlock[]) =>
              updateDocument((d) => ({ ...d, blocks }))
            }
          />
        </div>

        {/* Right Pane: Instant KaTeX + Real Tectonic PDF + .tex */}
        <div className="lg:col-span-4 xl:col-span-5">
          <div className="lg:sticky lg:top-20">
            <LivePreview
              document={doc}
              pdfUrl={pdfUrl}
              compilingPdf={compilingPdf}
              compileDurationMs={compileDurationMs}
              compileError={compileError}
              onCompilePdf={handleCompilePdf}
            />
          </div>
        </div>
      </div>

      <ExportModal
        open={exportOpen}
        document={doc}
        onClose={() => setExportOpen(false)}
        onUpdateDocsity={(docsity: DocsityMetadata) =>
          updateDocument((d) => ({ ...d, docsity }))
        }
        onDownload={handleDownload}
        downloadingMode={downloadingMode}
      />
    </div>
  );
}
