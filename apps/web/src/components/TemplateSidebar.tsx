"use client";

import React from "react";
import { BookMarked, CheckCircle2, FileText, Layers, ListTree } from "lucide-react";
import {
  TEMPLATE_DEFINITIONS,
  type DocumentBlock,
  type NoteDocument,
  type TemplateId,
} from "@notetex/shared-ast";

interface TemplateSidebarProps {
  document: NoteDocument;
  onChangeTemplate: (templateId: TemplateId) => void;
  onToggleDocsity: (enabled: boolean) => void;
  onToggleToc: (includeToc: boolean) => void;
  onOpenExportModal: () => void;
  onSelectBlock: (blockId: string) => void;
}

export function TemplateSidebar({
  document,
  onChangeTemplate,
  onToggleDocsity,
  onToggleToc,
  onOpenExportModal,
  onSelectBlock,
}: TemplateSidebarProps) {
  const headings = document.blocks.filter(
    (b): b is Extract<DocumentBlock, { type: "heading" }> => b.type === "heading"
  );

  return (
    <aside className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div>
        <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
          <Layers className="h-3.5 w-3.5" />
          Stile &amp; Template
        </div>
        <div className="space-y-2">
          {(Object.keys(TEMPLATE_DEFINITIONS) as TemplateId[]).map((tid) => {
            const tpl = TEMPLATE_DEFINITIONS[tid];
            const active = document.templateId === tid;
            return (
              <button
                key={tid}
                type="button"
                onClick={() => onChangeTemplate(tid)}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  active
                    ? "border-blue-500 bg-blue-50/70 ring-1 ring-blue-500"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: tpl.accentHex }}
                    />
                    <span className="text-sm font-semibold text-slate-900">{tpl.name}</span>
                  </div>
                  {active && <CheckCircle2 className="h-4 w-4 text-blue-600" />}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{tpl.tagline}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4">
        <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
          <BookMarked className="h-3.5 w-3.5" />
          Kit Docsity-Ready
        </div>
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-slate-700">
            <span>Frontespizio Accademico</span>
            <input
              type="checkbox"
              checked={document.docsity.enabled}
              onChange={(e) => onToggleDocsity(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-slate-700">
            <span>Sommario Automatico (TOC)</span>
            <input
              type="checkbox"
              checked={document.docsity.includeToc}
              onChange={(e) => onToggleToc(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
          </label>
          <button
            type="button"
            onClick={onOpenExportModal}
            className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
          >
            Configura Università, Corso &amp; SEO →
          </button>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <ListTree className="h-3.5 w-3.5" />
            Indice ({headings.length})
          </div>
          <span className="text-[11px] text-slate-400">{document.blocks.length} blocchi</span>
        </div>

        {headings.length === 0 ? (
          <p className="text-xs text-slate-400">
            Aggiungi un blocco Titolo per generare automaticamente il sommario.
          </p>
        ) : (
          <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
            {headings.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => onSelectBlock(h.id)}
                  className={`flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-xs transition hover:bg-slate-100 ${
                    h.level === 1
                      ? "font-semibold text-slate-800"
                      : h.level === 2
                        ? "pl-4 font-medium text-slate-600"
                        : "pl-6 text-slate-500"
                  }`}
                >
                  <FileText className="h-3 w-3 shrink-0 text-slate-400" />
                  <span className="truncate">{h.text || "Senza titolo"}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
