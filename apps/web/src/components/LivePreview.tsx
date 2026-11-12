"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Eye,
  FileCheck2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { generateLatexSource } from "@notetex/latex-compiler/generator";
import {
  CALLOUT_LABELS,
  TEMPLATE_DEFINITIONS,
  type DocumentBlock,
  type NoteDocument,
} from "@notetex/shared-ast";
import { KatexMathBlock, RichMathText } from "./KatexRenderer";

interface LivePreviewProps {
  document: NoteDocument;
  pdfUrl: string | null;
  compilingPdf: boolean;
  compileDurationMs: number | null;
  compileError: string | null;
  onCompilePdf: () => void;
}

export function LivePreview({
  document,
  pdfUrl,
  compilingPdf,
  compileDurationMs,
  compileError,
  onCompilePdf,
}: LivePreviewProps) {
  const [tab, setTab] = useState<"visual" | "pdf" | "tex">("visual");
  const [copiedTex, setCopiedTex] = useState(false);

  const generated = useMemo(() => generateLatexSource(document), [document]);
  const tpl = TEMPLATE_DEFINITIONS[document.templateId];
  const assetById = new Map(document.assets.map((a) => [a.id, a]));

  const headings = document.blocks.filter(
    (b): b is Extract<DocumentBlock, { type: "heading" }> => b.type === "heading"
  );

  const handleCopyTex = async () => {
    await navigator.clipboard.writeText(generated.tex);
    setCopiedTex(true);
    setTimeout(() => setCopiedTex(false), 1800);
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Preview Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab("visual")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              tab === "visual"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Eye className="h-3.5 w-3.5" /> Anteprima Live (0ms)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("pdf");
              if (!pdfUrl && !compilingPdf) onCompilePdf();
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              tab === "pdf"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileCheck2 className="h-3.5 w-3.5" /> PDF Reale
          </button>
          <button
            type="button"
            onClick={() => setTab("tex")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              tab === "tex"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Code2 className="h-3.5 w-3.5" /> .tex
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setTab("pdf");
            onCompilePdf();
          }}
          disabled={compilingPdf}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          {compilingPdf ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Compilo PDF...
            </>
          ) : (
            <>
              <RefreshCw className="h-3.5 w-3.5" /> Aggiorna PDF Reale
            </>
          )}
        </button>
      </div>

      {/* Tab Content */}
      {tab === "visual" && (
        <div className="max-h-[calc(100vh-220px)] overflow-y-auto bg-slate-100/70 p-4 sm:p-6">
          <div
            className={`mx-auto max-w-[740px] rounded-lg border border-slate-200 bg-white p-7 shadow-md sm:p-10 ${
              document.templateId === "dispensa-universitaria" ? "font-serif" : "font-sans"
            }`}
          >
            {/* Simulated Docsity Cover Page */}
            {document.docsity.enabled && document.templateId !== "formulario" && (
              <div className="mb-8 rounded-xl border border-slate-200 bg-slate-50/40 p-6 text-center">
                <div
                  className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-bold"
                  style={{ borderColor: tpl.accentHex, color: tpl.accentHex }}
                >
                  NT
                </div>
                <p
                  className="font-sans text-xs font-bold uppercase tracking-widest"
                  style={{ color: tpl.accentHex }}
                >
                  {document.docsity.university || "Università degli Studi"}
                </p>
                <p className="mt-0.5 font-sans text-xs text-slate-500">
                  {document.docsity.degreeCourse || "Corso di Laurea"}
                </p>
                <hr className="my-4 border-slate-300" />
                <h1 className="font-sans text-2xl font-extrabold text-slate-900">
                  {document.title}
                </h1>
                {document.docsity.subtitle && (
                  <p className="mt-1 text-sm italic text-slate-600">
                    {document.docsity.subtitle}
                  </p>
                )}
                <div className="mx-auto mt-5 max-w-md rounded-lg border border-blue-200 bg-blue-50/50 p-3 text-left font-sans text-xs text-slate-700">
                  <div>
                    <strong>Insegnamento:</strong>{" "}
                    {document.docsity.subject || document.courseTag}
                  </div>
                  <div>
                    <strong>Docente:</strong>{" "}
                    {document.docsity.professor || "Docente del Corso"}
                  </div>
                  <div>
                    <strong>Autore:</strong> {document.docsity.author || "Studente"} •{" "}
                    <strong>A.A.:</strong> {document.docsity.academicYear}
                  </div>
                </div>
              </div>
            )}

            {/* Banner Header when no cover page */}
            {(!document.docsity.enabled || document.templateId === "formulario") && (
              <div
                className="mb-5 rounded-lg border-l-4 p-4"
                style={{
                  borderColor: tpl.accentHex,
                  backgroundColor: `${tpl.accentHex}10`,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h1 className="font-sans text-xl font-extrabold text-slate-900">
                    {document.title}
                  </h1>
                  {document.templateId === "formulario" && (
                    <span
                      className="rounded px-2 py-0.5 font-sans text-[10px] font-bold uppercase text-white"
                      style={{ backgroundColor: tpl.accentHex }}
                    >
                      Formulario
                    </span>
                  )}
                </div>
                <p className="mt-1 font-sans text-xs font-medium text-slate-600">
                  Corso: {document.courseTag}
                </p>
              </div>
            )}

            {/* Simulated Table of Contents */}
            {document.docsity.includeToc &&
              document.templateId !== "formulario" &&
              headings.length > 0 && (
                <div className="mb-6 rounded-lg border border-slate-200 bg-slate-50/70 p-4 font-sans">
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Indice
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {headings.map((h, i) => (
                      <li
                        key={h.id}
                        className={
                          h.level === 1
                            ? "font-semibold"
                            : h.level === 2
                              ? "pl-4"
                              : "pl-8 text-slate-500"
                        }
                      >
                        {i + 1}. {h.text}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            {/* Document Body (2-column if Formulario) */}
            <div
              className={
                document.templateId === "formulario"
                  ? "grid grid-cols-1 gap-4 text-[13px] md:grid-cols-2"
                  : "space-y-4 text-[15px] leading-relaxed"
              }
            >
              {document.blocks.map((block) => {
                if (block.type === "heading") {
                  if (block.level === 1) {
                    return (
                      <h2
                        key={block.id}
                        className="col-span-full border-b pb-1 font-sans text-lg font-bold text-slate-900"
                        style={{ borderColor: `${tpl.accentHex}40` }}
                      >
                        {block.text}
                      </h2>
                    );
                  }
                  if (block.level === 2) {
                    return (
                      <h3
                        key={block.id}
                        className="font-sans text-base font-bold"
                        style={{ color: tpl.accentHex }}
                      >
                        {block.text}
                      </h3>
                    );
                  }
                  return (
                    <h4 key={block.id} className="font-sans text-sm font-bold text-slate-800">
                      {block.text}
                    </h4>
                  );
                }

                if (block.type === "paragraph") {
                  return (
                    <p key={block.id} className="text-slate-800">
                      <RichMathText text={block.text} />
                    </p>
                  );
                }

                if (block.type === "math") {
                  return (
                    <div
                      key={block.id}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
                    >
                      <KatexMathBlock latex={block.latex} />
                      {block.caption && (
                        <p className="mt-1 text-center font-sans text-[11px] italic text-slate-500">
                          {block.caption}
                        </p>
                      )}
                    </div>
                  );
                }

                if (block.type === "callout") {
                  const meta = CALLOUT_LABELS[block.variant];
                  return (
                    <div
                      key={block.id}
                      className="overflow-hidden rounded-lg border"
                      style={{ borderColor: meta.colorHex }}
                    >
                      <div
                        className="px-3 py-1 font-sans text-xs font-bold text-white"
                        style={{ backgroundColor: meta.colorHex }}
                      >
                        {meta.label}
                        {block.title ? `: ${block.title}` : ""}
                      </div>
                      <div className="bg-slate-50/50 px-3.5 py-2.5 text-slate-800">
                        <RichMathText text={block.body} />
                      </div>
                    </div>
                  );
                }

                if (block.type === "list") {
                  const Tag = block.ordered ? "ol" : "ul";
                  return (
                    <Tag
                      key={block.id}
                      className={`space-y-1 pl-5 text-slate-800 ${
                        block.ordered ? "list-decimal" : "list-disc"
                      }`}
                    >
                      {block.items.map((item, k) => (
                        <li key={k}>
                          <RichMathText text={item} />
                        </li>
                      ))}
                    </Tag>
                  );
                }

                if (block.type === "table") {
                  return (
                    <div key={block.id} className="col-span-full overflow-x-auto">
                      <table className="w-full border-collapse text-left font-sans text-xs">
                        <thead>
                          <tr className="border-y-2 border-slate-800 bg-slate-50">
                            {block.headers.map((h, i) => (
                              <th key={i} className="px-2.5 py-2 font-bold text-slate-900">
                                <RichMathText text={h} />
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {block.rows.map((row, r) => (
                            <tr key={r} className="border-b border-slate-200">
                              {block.headers.map((_, c) => (
                                <td key={c} className="px-2.5 py-1.5 text-slate-700">
                                  <RichMathText text={row[c] ?? ""} />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {block.caption && (
                        <p className="mt-1 text-center font-sans text-[11px] italic text-slate-500">
                          {block.caption}
                        </p>
                      )}
                    </div>
                  );
                }

                if (block.type === "tikz") {
                  return (
                    <div
                      key={block.id}
                      className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 text-center font-sans"
                    >
                      <p className="text-xs font-semibold text-emerald-800">
                        Grafico Vettoriale TikZ (renderizzato nel PDF Reale)
                      </p>
                      {block.caption && (
                        <p className="mt-1 text-xs italic text-slate-600">{block.caption}</p>
                      )}
                    </div>
                  );
                }

                if (block.type === "figure") {
                  const asset = assetById.get(block.assetId);
                  return (
                    <div key={block.id} className="text-center font-sans">
                      {asset && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/assets/${encodeURIComponent(
                            document.id
                          )}/${encodeURIComponent(asset.filename)}`}
                          alt={block.caption || "Figura"}
                          className="mx-auto max-h-64 rounded-lg border border-slate-200 object-contain"
                        />
                      )}
                      {block.caption && (
                        <p className="mt-1 text-xs italic text-slate-500">{block.caption}</p>
                      )}
                    </div>
                  );
                }

                if (block.type === "code") {
                  return (
                    <pre
                      key={block.id}
                      className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-3 font-mono text-xs text-slate-100"
                    >
                      <code>{block.code}</code>
                    </pre>
                  );
                }

                return null;
              })}
            </div>
          </div>
        </div>
      )}

      {tab === "pdf" && (
        <div className="flex flex-1 flex-col bg-slate-100 p-3">
          {compileError && (
            <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <strong>Errore compilazione:</strong> {compileError}
            </div>
          )}

          {compileDurationMs !== null && !compileError && (
            <div className="mb-2 flex items-center justify-between px-1 text-xs text-slate-500">
              <span>PDF generato con Tectonic LaTeX in {(compileDurationMs / 1000).toFixed(2)}s</span>
              {pdfUrl && (
                <a
                  href={`${pdfUrl}&download=1`}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  Apri / Scarica PDF
                </a>
              )}
            </div>
          )}

          {pdfUrl ? (
            <iframe
              src={pdfUrl}
              title="Anteprima PDF Reale"
              className="h-[calc(100vh-260px)] w-full rounded-xl border border-slate-200 bg-white"
            />
          ) : (
            <div className="flex h-80 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
              {compilingPdf ? (
                <>
                  <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
                  <p className="mt-3 text-sm font-semibold text-slate-700">
                    Compilazione PDF LaTeX in corso...
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-slate-600">
                    Clicca &ldquo;Aggiorna PDF Reale&rdquo; per compilare il documento con Tectonic.
                  </p>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "tex" && (
        <div className="flex flex-1 flex-col p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Codice LaTeX deterministico generato dall&apos;AST
            </span>
            <button
              type="button"
              onClick={handleCopyTex}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {copiedTex ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedTex ? "Copiato!" : "Copia .tex"}
            </button>
          </div>
          <pre className="max-h-[calc(100vh-260px)] overflow-auto rounded-xl bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
            <code>{generated.tex}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
