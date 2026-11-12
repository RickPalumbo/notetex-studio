"use client";

import React, { useState } from "react";
import {
  BookMarked,
  Check,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import {
  generateDocsitySeoSuggestions,
  type DocsityMetadata,
  type NoteDocument,
} from "@notetex/shared-ast";

interface ExportModalProps {
  open: boolean;
  document: NoteDocument;
  onClose: () => void;
  onUpdateDocsity: (next: DocsityMetadata) => void;
  onDownload: (mode: "pdf" | "tex" | "zip") => Promise<void>;
  downloadingMode: "pdf" | "tex" | "zip" | null;
}

export function ExportModal({
  open,
  document,
  onClose,
  onUpdateDocsity,
  onDownload,
  downloadingMode,
}: ExportModalProps) {
  const [copiedSeo, setCopiedSeo] = useState(false);

  if (!open) return null;

  const d = document.docsity;

  const handleGenerateSeo = () => {
    const seo = generateDocsitySeoSuggestions(document);
    onUpdateDocsity({
      ...d,
      enabled: true,
      generatedSeoTitle: seo.title,
      generatedSeoDescription: seo.description,
      generatedTags: seo.tags,
    });
  };

  const handleCopySeo = async () => {
    const text = `${d.generatedSeoTitle ?? ""}\n\n${d.generatedSeoDescription ?? ""}\n\nTag: ${(
      d.generatedTags ?? []
    ).join(", ")}`;
    await navigator.clipboard.writeText(text);
    setCopiedSeo(true);
    setTimeout(() => setCopiedSeo(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <BookMarked className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Kit di Esportazione &ldquo;Docsity-Ready&rdquo;
              </h2>
              <p className="text-xs text-slate-500">
                Configura frontespizio accademico, sommario e descrizione per monetizzare i tuoi appunti.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-blue-200 bg-blue-50/50 p-3.5">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Includi Frontespizio Universitario Professionale
              </div>
              <div className="text-xs text-slate-600">
                Aggiunge copertina dedicata con stemma geometrico, corso, docente e sommario navigabile.
              </div>
            </div>
            <input
              type="checkbox"
              checked={d.enabled}
              onChange={(e) => onUpdateDocsity({ ...d, enabled: e.target.checked })}
              className="h-5 w-5 rounded border-slate-300 text-blue-600"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Università</label>
              <input
                type="text"
                value={d.university}
                onChange={(e) => onUpdateDocsity({ ...d, university: e.target.value })}
                placeholder="es. Politecnico di Milano"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Corso di Laurea
              </label>
              <input
                type="text"
                value={d.degreeCourse}
                onChange={(e) => onUpdateDocsity({ ...d, degreeCourse: e.target.value })}
                placeholder="es. Ingegneria Informatica"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Insegnamento / Esame
              </label>
              <input
                type="text"
                value={d.subject}
                onChange={(e) => onUpdateDocsity({ ...d, subject: e.target.value })}
                placeholder="es. Analisi Matematica II"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Docente</label>
              <input
                type="text"
                value={d.professor}
                onChange={(e) => onUpdateDocsity({ ...d, professor: e.target.value })}
                placeholder="es. Prof. A. Bianchi"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Autore</label>
              <input
                type="text"
                value={d.author}
                onChange={(e) => onUpdateDocsity({ ...d, author: e.target.value })}
                placeholder="Il tuo nome o nickname"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Anno Accademico
              </label>
              <input
                type="text"
                value={d.academicYear}
                onChange={(e) => onUpdateDocsity({ ...d, academicYear: e.target.value })}
                placeholder="es. 2025/2026"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* SEO Generator for Docsity listing */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Assistente Scheda Vendita Docsity
              </div>
              <button
                type="button"
                onClick={handleGenerateSeo}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Sparkles className="h-3.5 w-3.5" /> Genera Titolo &amp; Descrizione SEO
              </button>
            </div>

            {d.generatedSeoTitle && (
              <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-white p-3 text-xs">
                <div className="font-bold text-slate-900">{d.generatedSeoTitle}</div>
                <p className="leading-relaxed text-slate-600">{d.generatedSeoDescription}</p>
                {d.generatedTags && d.generatedTags.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {d.generatedTags.map((t) => (
                      <span
                        key={t}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleCopySeo}
                  className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                >
                  {copiedSeo ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedSeo ? "Testo copiato!" : "Copia scheda per Docsity"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Download Actions */}
        <div className="mt-6 flex flex-col gap-2.5 border-t border-slate-100 pt-4 sm:flex-row">
          <button
            type="button"
            disabled={downloadingMode !== null}
            onClick={() => onDownload("pdf")}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
          >
            {downloadingMode === "pdf" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Scarica PDF Completo
          </button>

          <button
            type="button"
            disabled={downloadingMode !== null}
            onClick={() => onDownload("tex")}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
          >
            {downloadingMode === "tex" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileCode2 className="h-4 w-4" />
            )}
            Esporta .tex
          </button>

          <button
            type="button"
            disabled={downloadingMode !== null}
            onClick={() => onDownload("zip")}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
          >
            {downloadingMode === "zip" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileArchive className="h-4 w-4" />
            )}
            Kit .zip
          </button>
        </div>
      </div>
    </div>
  );
}
