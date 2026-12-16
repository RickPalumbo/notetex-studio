import type { DocumentAsset, DocumentBlock, NoteDocument } from "@notetex/shared-ast";
import {
  escapePlainLatex,
  richTextToLatex,
  sanitizeAssetFilename,
  sanitizeMathLatex,
  sanitizeTikzCode,
} from "./escape.js";
import { buildOpeningSection, buildPreamble } from "./templates.js";

export interface GeneratedLatexResult {
  tex: string;
  requiredAssets: DocumentAsset[];
  warnings: string[];
}

function renderBlock(
  block: DocumentBlock,
  assetById: Map<string, DocumentAsset>,
  requiredAssetIds: Set<string>,
  warnings: string[],
  isTwoColumn: boolean
): string {
  switch (block.type) {
    case "heading": {
      const safe = escapePlainLatex(block.text.trim() || "Sezione");
      if (block.level === 1) return `\\section{${safe}}`;
      if (block.level === 2) return `\\subsection{${safe}}`;
      return `\\subsubsection{${safe}}`;
    }

    case "paragraph": {
      const content = richTextToLatex(block.text);
      return content.trim() ? `${content}\n` : "";
    }

    case "math": {
      const clean = sanitizeMathLatex(block.latex);
      if (!clean) return "";
      const caption = block.caption
        ? `\n\\begin{center}\\footnotesize\\textit{${escapePlainLatex(block.caption)}}\\end{center}`
        : "";
      return `\\[\n${clean}\n\\]${caption}`;
    }

    case "callout": {
      const title = escapePlainLatex(block.title.trim());
      const body = richTextToLatex(block.body.trim());
      const envName = `nt${block.variant}`;
      return `\\begin{${envName}}[${title}]\n${body}\n\\end{${envName}}`;
    }

    case "list": {
      const items = block.items.filter((i) => i.trim().length > 0);
      if (items.length === 0) return "";
      const env = block.ordered ? "enumerate" : "itemize";
      const renderedItems = items
        .map((item) => `  \\item ${richTextToLatex(item)}`)
        .join("\n");
      return `\\begin{${env}}[leftmargin=*,itemsep=2pt]\n${renderedItems}\n\\end{${env}}`;
    }

    case "table": {
      const cols = Math.max(block.headers.length, ...block.rows.map((r) => r.length), 1);
      const colSpec = Array.from({ length: cols }, () => "X").join(" ");
      const padRow = (row: string[]) =>
        Array.from({ length: cols }, (_, i) => richTextToLatex(row[i] ?? "")).join(" & ");
      const padHeaderRow = (row: string[]) =>
        Array.from({ length: cols }, (_, i) => `\\textbf{${richTextToLatex(row[i] ?? "")}}`).join(" & ");

      const headerLine =
        block.headers.length > 0
          ? `${padHeaderRow(block.headers)} \\\\\n\\midrule`
          : "";
      const bodyLines = block.rows.map((r) => `${padRow(r)} \\\\`).join("\n");
      const caption = block.caption
        ? `\n\\par\\smallskip\\footnotesize\\textit{${escapePlainLatex(block.caption)}}`
        : "";

      return [
        "\\begin{center}",
        `\\begin{tabularx}{\\linewidth}{${colSpec}}`,
        "\\toprule",
        headerLine,
        bodyLines,
        "\\bottomrule",
        "\\end{tabularx}",
        caption,
        "\\end{center}",
      ]
        .filter(Boolean)
        .join("\n");
    }

    case "tikz": {
      if (block.validated === false && block.fallbackAssetId) {
        const asset = assetById.get(block.fallbackAssetId);
        if (asset) {
          requiredAssetIds.add(asset.id);
          const safeFile = sanitizeAssetFilename(asset.filename);
          const caption = block.caption
            ? `\n\\par\\smallskip\\footnotesize\\textit{${escapePlainLatex(block.caption)}}`
            : "";
          warnings.push(
            `Blocco TikZ "${block.id}" sostituito con il ritaglio immagine sicuro "${safeFile}".`
          );
          return `\\begin{center}\n\\includegraphics[width=0.82\\linewidth]{${safeFile}}${caption}\n\\end{center}`;
        }
      }

      const tikzCode = sanitizeTikzCode(block.code);
      const caption = block.caption
        ? `\n\\par\\smallskip\\footnotesize\\textit{${escapePlainLatex(block.caption)}}`
        : "";
      return `\\begin{center}\n${tikzCode}${caption}\n\\end{center}`;
    }

    case "figure": {
      const asset = assetById.get(block.assetId);
      if (!asset) {
        warnings.push(`Asset "${block.assetId}" non trovato per il blocco figura "${block.id}".`);
        return "";
      }
      requiredAssetIds.add(asset.id);
      const safeFile = sanitizeAssetFilename(asset.filename);
      const ratio = block.widthRatio ?? (isTwoColumn ? 0.92 : 0.78);
      const caption = block.caption
        ? `\n\\par\\smallskip\\footnotesize\\textit{${escapePlainLatex(block.caption)}}`
        : "";
      return `\\begin{center}\n\\includegraphics[width=${ratio.toFixed(2)}\\linewidth]{${safeFile}}${caption}\n\\end{center}`;
    }

    case "code": {
      const caption = block.caption
        ? `\\par\\noindent{\\sffamily\\footnotesize\\textbf{${escapePlainLatex(block.caption)}}}\\par\\smallskip\n`
        : "";
      const safeCode = block.code.replace(/\\end\{lstlisting\}/g, "\\end {lstlisting}");
      return `${caption}\\begin{lstlisting}\n${safeCode}\n\\end{lstlisting}`;
    }
  }
}

export function generateLatexSource(doc: NoteDocument): GeneratedLatexResult {
  const warnings: string[] = [];
  const assetById = new Map<string, DocumentAsset>();
  for (const asset of doc.assets) {
    assetById.set(asset.id, asset);
  }
  const requiredAssetIds = new Set<string>();
  const isTwoColumn = doc.templateId === "formulario";

  const preamble = buildPreamble({
    title: doc.title,
    courseTag: doc.courseTag,
    templateId: doc.templateId,
    watermark: doc.watermark,
    docsity: doc.docsity,
  });

  const opening = buildOpeningSection({
    title: doc.title,
    courseTag: doc.courseTag,
    templateId: doc.templateId,
    watermark: doc.watermark,
    docsity: doc.docsity,
  });

  const bodyBlocks = doc.blocks
    .map((block) => renderBlock(block, assetById, requiredAssetIds, warnings, isTwoColumn))
    .filter((chunk) => chunk.trim().length > 0)
    .join("\n\n");

  const tex = [
    preamble,
    "",
    "\\begin{document}",
    opening,
    bodyBlocks || "\\textit{Documento vuoto. Aggiungi blocchi nell'editor visuale.}",
    "\\end{document}",
    "",
  ].join("\n");

  const requiredAssets = doc.assets.filter((a) => requiredAssetIds.has(a.id));

  return { tex, requiredAssets, warnings };
}
