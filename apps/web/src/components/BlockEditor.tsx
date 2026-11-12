"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Code2,
  Heading1,
  ListOrdered,
  Network,
  Plus,
  Sigma,
  Table2,
  Trash2,
  Type,
} from "lucide-react";
import {
  CALLOUT_LABELS,
  type CalloutVariant,
  type DocumentAsset,
  type DocumentBlock,
} from "@notetex/shared-ast";
import { MathVisualField } from "./MathVisualField";

interface BlockEditorProps {
  docId: string;
  blocks: DocumentBlock[];
  assets: DocumentAsset[];
  highlightedBlockId?: string | null;
  onChangeBlocks: (nextBlocks: DocumentBlock[]) => void;
}

function makeBlockId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function BlockEditor({
  docId,
  blocks,
  assets,
  highlightedBlockId,
  onChangeBlocks,
}: BlockEditorProps) {
  const assetById = new Map(assets.map((a) => [a.id, a]));

  const updateBlock = (index: number, patch: Partial<DocumentBlock>) => {
    const next = blocks.map((b, i) => (i === index ? ({ ...b, ...patch } as DocumentBlock) : b));
    onChangeBlocks(next);
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    const [removed] = copy.splice(index, 1);
    if (removed) {
      copy.splice(target, 0, removed);
      onChangeBlocks(copy);
    }
  };

  const deleteBlock = (index: number) => {
    onChangeBlocks(blocks.filter((_, i) => i !== index));
  };

  const addBlock = (type: DocumentBlock["type"]) => {
    let created: DocumentBlock;
    switch (type) {
      case "heading":
        created = { id: makeBlockId("h"), type: "heading", level: 2, text: "Nuovo Argomento" };
        break;
      case "paragraph":
        created = {
          id: makeBlockId("p"),
          type: "paragraph",
          text: "Scrivi qui il testo. Puoi inserire formule inline come $E = mc^2$ oppure **grassetto**.",
        };
        break;
      case "math":
        created = {
          id: makeBlockId("m"),
          type: "math",
          latex: "\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)",
          caption: "Formula principale",
        };
        break;
      case "callout":
        created = {
          id: makeBlockId("c"),
          type: "callout",
          variant: "theorem",
          title: "Nuovo Teorema",
          body: "Enunciato chiaro con eventuale formula $f(x) \\ge 0$.",
        };
        break;
      case "list":
        created = {
          id: makeBlockId("l"),
          type: "list",
          ordered: false,
          items: ["Primo punto chiave", "Secondo punto chiave"],
        };
        break;
      case "table":
        created = {
          id: makeBlockId("t"),
          type: "table",
          caption: "Tabella riepilogativa",
          headers: ["Grandezza", "Formula", "Unità"],
          rows: [
            ["Energia", "$E = \\frac{1}{2}mv^2$", "J"],
            ["Quantità di moto", "$p = mv$", "kg·m/s"],
          ],
        };
        break;
      case "tikz":
        created = {
          id: makeBlockId("tk"),
          type: "tikz",
          validated: true,
          caption: "Schema cartesiano",
          code: "\\begin{tikzpicture}[scale=0.9]\n\\draw[->] (-0.2,0) -- (2.5,0) node[right] {$x$};\n\\draw[->] (0,-0.2) -- (0,2.2) node[above] {$y$};\n\\draw[thick,blue] (0,0) -- (2,1.6);\n\\end{tikzpicture}",
        };
        break;
      case "code":
        created = {
          id: makeBlockId("cd"),
          type: "code",
          language: "python",
          caption: "Esempio implementazione",
          code: "def f(x):\n    return x ** 2",
        };
        break;
      default:
        created = { id: makeBlockId("p"), type: "paragraph", text: "" };
    }
    onChangeBlocks([...blocks, created]);
  };

  return (
    <div className="space-y-3">
      {blocks.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-600">
            Nessun blocco nel documento. Aggiungi il primo elemento qui sotto.
          </p>
        </div>
      )}

      {blocks.map((block, idx) => {
        const lowConfidence = typeof block.confidence === "number" && block.confidence < 0.78;
        const isHighlighted = highlightedBlockId === block.id;

        return (
          <div
            key={block.id}
            id={`editor-block-${block.id}`}
            className={`group rounded-2xl border bg-white p-4 shadow-xs transition ${
              isHighlighted
                ? "border-blue-500 ring-2 ring-blue-200"
                : lowConfidence
                  ? "border-amber-300 bg-amber-50/20"
                  : "border-slate-200 hover:border-slate-300"
            }`}
          >
            {/* Block Header Controls */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  {block.type === "callout"
                    ? CALLOUT_LABELS[block.variant].label
                    : block.type === "heading"
                      ? `Titolo H${block.level}`
                      : block.type === "math"
                        ? "Formula MathLive"
                        : block.type}
                </span>

                {lowConfidence && (
                  <button
                    type="button"
                    onClick={() => updateBlock(idx, { confidence: 0.99 })}
                    title="Clicca per confermare che il testo OCR è corretto"
                    className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    Verifica OCR ({Math.round((block.confidence ?? 0.7) * 100)}%) • Conferma{" "}
                    <Check className="h-3 w-3" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveBlock(idx, -1)}
                  disabled={idx === 0}
                  title="Sposta su"
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => moveBlock(idx, 1)}
                  disabled={idx === blocks.length - 1}
                  title="Sposta giù"
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteBlock(idx)}
                  title="Elimina blocco"
                  className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Block Body Editors */}
            {block.type === "heading" && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  value={block.level}
                  onChange={(e) =>
                    updateBlock(idx, { level: Number(e.target.value) as 1 | 2 | 3 })
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value={1}>Capitolo (H1)</option>
                  <option value={2}>Sezione (H2)</option>
                  <option value={3}>Sottosezione (H3)</option>
                </select>
                <input
                  type="text"
                  value={block.text}
                  onChange={(e) => updateBlock(idx, { text: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-base font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                  placeholder="Titolo sezione..."
                />
              </div>
            )}

            {block.type === "paragraph" && (
              <div className="space-y-1.5">
                <textarea
                  value={block.text}
                  onChange={(e) => updateBlock(idx, { text: e.target.value })}
                  rows={3}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none"
                  placeholder="Testo del paragrafo (usa $...$ per formule inline, **testo** per grassetto)..."
                />
                <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-500">
                  <button
                    type="button"
                    onClick={() => updateBlock(idx, { text: `${block.text} $x^2$` })}
                    className="rounded bg-slate-100 px-2 py-0.5 hover:bg-slate-200"
                  >
                    + Formula inline $...$
                  </button>
                  <button
                    type="button"
                    onClick={() => updateBlock(idx, { text: `${block.text} **importante**` })}
                    className="rounded bg-slate-100 px-2 py-0.5 hover:bg-slate-200"
                  >
                    + Grassetto
                  </button>
                </div>
              </div>
            )}

            {block.type === "math" && (
              <div className="space-y-2">
                <MathVisualField
                  value={block.latex}
                  onChange={(latex) => updateBlock(idx, { latex })}
                />
                <input
                  type="text"
                  value={block.caption ?? ""}
                  onChange={(e) => updateBlock(idx, { caption: e.target.value })}
                  placeholder="Didascalia formula opzionale..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-1 text-xs text-slate-600 focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            {block.type === "callout" && (
              <div className="space-y-2.5">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    value={block.variant}
                    onChange={(e) =>
                      updateBlock(idx, { variant: e.target.value as CalloutVariant })
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    {(Object.keys(CALLOUT_LABELS) as CalloutVariant[]).map((v) => (
                      <option key={v} value={v}>
                        {CALLOUT_LABELS[v].label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={block.title}
                    onChange={(e) => updateBlock(idx, { title: e.target.value })}
                    placeholder="Titolo del box (es. Teorema di Lagrange)..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <textarea
                  value={block.body}
                  onChange={(e) => updateBlock(idx, { body: e.target.value })}
                  rows={3}
                  placeholder="Contenuto del box (supporta formule inline $...$ e blocco $$...$$)..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            {block.type === "list" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={block.ordered}
                      onChange={(e) => updateBlock(idx, { ordered: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    Elenco numerato (1, 2, 3...)
                  </label>
                  <button
                    type="button"
                    onClick={() => updateBlock(idx, { items: [...block.items, "Nuovo elemento"] })}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    + Aggiungi voce
                  </button>
                </div>
                {block.items.map((item, itemIdx) => (
                  <div key={itemIdx} className="flex items-center gap-2">
                    <span className="w-5 text-right text-xs font-semibold text-slate-400">
                      {block.ordered ? `${itemIdx + 1}.` : "•"}
                    </span>
                    <input
                      type="text"
                      value={item}
                      onChange={(e) => {
                        const items = [...block.items];
                        items[itemIdx] = e.target.value;
                        updateBlock(idx, { items });
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateBlock(idx, {
                          items: block.items.filter((_, k) => k !== itemIdx),
                        })
                      }
                      className="rounded p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {block.type === "table" && (
              <div className="space-y-2">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr>
                        {block.headers.map((hdr, cIdx) => (
                          <th key={cIdx} className="border border-slate-200 bg-slate-50 p-1">
                            <input
                              type="text"
                              value={hdr}
                              onChange={(e) => {
                                const headers = [...block.headers];
                                headers[cIdx] = e.target.value;
                                updateBlock(idx, { headers });
                              }}
                              className="w-full bg-transparent px-1.5 py-1 font-semibold text-slate-800 focus:outline-none"
                            />
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {block.headers.map((_, cIdx) => (
                            <td key={cIdx} className="border border-slate-200 p-1">
                              <input
                                type="text"
                                value={row[cIdx] ?? ""}
                                onChange={(e) => {
                                  const rows = block.rows.map((r) => [...r]);
                                  if (!rows[rIdx]) rows[rIdx] = [];
                                  rows[rIdx]![cIdx] = e.target.value;
                                  updateBlock(idx, { rows });
                                }}
                                className="w-full px-1.5 py-1 text-slate-700 focus:outline-none"
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateBlock(idx, {
                          rows: [...block.rows, block.headers.map(() => "")],
                        })
                      }
                      className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      + Riga
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateBlock(idx, {
                          headers: [...block.headers, `Col ${block.headers.length + 1}`],
                          rows: block.rows.map((r) => [...r, ""]),
                        })
                      }
                      className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      + Colonna
                    </button>
                  </div>
                  <input
                    type="text"
                    value={block.caption ?? ""}
                    onChange={(e) => updateBlock(idx, { caption: e.target.value })}
                    placeholder="Didascalia tabella..."
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600"
                  />
                </div>
              </div>
            )}

            {block.type === "tikz" && (
              <div className="space-y-2">
                <textarea
                  value={block.code}
                  onChange={(e) => updateBlock(idx, { code: e.target.value, validated: true })}
                  rows={4}
                  className="w-full rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 font-mono text-xs text-emerald-300 focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={block.caption ?? ""}
                  onChange={(e) => updateBlock(idx, { caption: e.target.value })}
                  placeholder="Didascalia grafico TikZ..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-1 text-xs text-slate-600"
                />
              </div>
            )}

            {block.type === "figure" && (
              <div className="space-y-2">
                {assetById.get(block.assetId) && (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/assets/${encodeURIComponent(docId)}/${encodeURIComponent(
                        assetById.get(block.assetId)!.filename
                      )}`}
                      alt={block.caption || "Figura appunti"}
                      className="mx-auto max-h-56 rounded-lg object-contain"
                    />
                  </div>
                )}
                <input
                  type="text"
                  value={block.caption ?? ""}
                  onChange={(e) => updateBlock(idx, { caption: e.target.value })}
                  placeholder="Didascalia figura..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-1 text-xs text-slate-600"
                />
              </div>
            )}

            {block.type === "code" && (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={block.language ?? ""}
                    onChange={(e) => updateBlock(idx, { language: e.target.value })}
                    placeholder="Linguaggio (es. python, c)"
                    className="w-40 rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-700"
                  />
                  <input
                    type="text"
                    value={block.caption ?? ""}
                    onChange={(e) => updateBlock(idx, { caption: e.target.value })}
                    placeholder="Didascalia codice..."
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600"
                  />
                </div>
                <textarea
                  value={block.code}
                  onChange={(e) => updateBlock(idx, { code: e.target.value })}
                  rows={4}
                  className="w-full rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100"
                />
              </div>
            )}
          </div>
        );
      })}

      {/* Add Block Palette */}
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-3">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <Plus className="h-3.5 w-3.5" />
          Aggiungi blocco al documento
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => addBlock("heading")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
          >
            <Heading1 className="h-3.5 w-3.5 text-blue-600" /> Titolo
          </button>
          <button
            type="button"
            onClick={() => addBlock("paragraph")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
          >
            <Type className="h-3.5 w-3.5 text-slate-600" /> Paragrafo
          </button>
          <button
            type="button"
            onClick={() => addBlock("math")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
          >
            <Sigma className="h-3.5 w-3.5 text-indigo-600" /> Formula
          </button>
          <button
            type="button"
            onClick={() => addBlock("callout")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
          >
            <BookOpen className="h-3.5 w-3.5 text-teal-600" /> Box Teorema / Def.
          </button>
          <button
            type="button"
            onClick={() => addBlock("list")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
          >
            <ListOrdered className="h-3.5 w-3.5 text-amber-600" /> Elenco
          </button>
          <button
            type="button"
            onClick={() => addBlock("table")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
          >
            <Table2 className="h-3.5 w-3.5 text-violet-600" /> Tabella
          </button>
          <button
            type="button"
            onClick={() => addBlock("tikz")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
          >
            <Network className="h-3.5 w-3.5 text-emerald-600" /> Grafico TikZ
          </button>
          <button
            type="button"
            onClick={() => addBlock("code")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
          >
            <Code2 className="h-3.5 w-3.5 text-slate-600" /> Codice
          </button>
        </div>
      </div>
    </div>
  );
}
