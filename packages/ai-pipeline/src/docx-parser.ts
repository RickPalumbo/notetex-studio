import type { CalloutVariant, DocumentBlock } from "@notetex/shared-ast";
import mammoth from "mammoth";

const KEYWORD_TO_CALLOUT: Record<string, { variant: CalloutVariant; defaultTitle: string }> = {
  teorema: { variant: "theorem", defaultTitle: "Teorema" },
  theorem: { variant: "theorem", defaultTitle: "Teorema" },
  definizione: { variant: "definition", defaultTitle: "Definizione" },
  definition: { variant: "definition", defaultTitle: "Definizione" },
  dimostrazione: { variant: "proof", defaultTitle: "Dimostrazione" },
  proof: { variant: "proof", defaultTitle: "Dimostrazione" },
  esempio: { variant: "example", defaultTitle: "Esempio" },
  example: { variant: "example", defaultTitle: "Esempio" },
  nota: { variant: "note", defaultTitle: "Nota" },
  osservazione: { variant: "note", defaultTitle: "Osservazione" },
  note: { variant: "note", defaultTitle: "Nota" },
  attenzione: { variant: "warning", defaultTitle: "Attenzione" },
  warning: { variant: "warning", defaultTitle: "Attenzione" },
};

function nextId(prefix: string, idx: number): string {
  return `${prefix}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
}

export function convertPlainTextToAst(
  rawText: string,
  fallbackTitle = "Appunti Convertiti"
): { title: string; blocks: DocumentBlock[] } {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const blocks: DocumentBlock[] = [];
  let title = fallbackTitle;
  let blockIdx = 1;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Code block ```lang ... ```
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim() || undefined;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      i += 1; // skip closing ```
      blocks.push({
        id: nextId("code", blockIdx++),
        type: "code",
        language: lang,
        code: codeLines.join("\n"),
        confidence: 0.98,
      });
      continue;
    }

    // Display math $$ ... $$
    if (trimmed.startsWith("$$")) {
      const mathLines: string[] = [];
      if (trimmed.endsWith("$$") && trimmed.length > 4) {
        mathLines.push(trimmed.slice(2, -2).trim());
        i += 1;
      } else {
        const firstRest = trimmed.slice(2).trim();
        if (firstRest) mathLines.push(firstRest);
        i += 1;
        while (i < lines.length && !(lines[i] ?? "").trim().endsWith("$$")) {
          mathLines.push(lines[i] ?? "");
          i += 1;
        }
        if (i < lines.length) {
          const closing = (lines[i] ?? "").trim().slice(0, -2).trim();
          if (closing) mathLines.push(closing);
          i += 1;
        }
      }
      blocks.push({
        id: nextId("math", blockIdx++),
        type: "math",
        latex: mathLines.join("\n").trim(),
        confidence: 0.95,
      });
      continue;
    }

    // Markdown headings # / ## / ###
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      const text = headingMatch[2].trim();
      if (level === 1 && title === fallbackTitle && blocks.length === 0) {
        title = text;
      } else {
        blocks.push({
          id: nextId("head", blockIdx++),
          type: "heading",
          level,
          text,
          confidence: 0.99,
        });
      }
      i += 1;
      continue;
    }

    // Bullet / ordered lists
    if (/^[-*•]\s+/.test(trimmed) || /^\d+[.)]\s+/.test(trimmed)) {
      const ordered = /^\d+[.)]\s+/.test(trimmed);
      const items: string[] = [];
      while (i < lines.length) {
        const curr = (lines[i] ?? "").trim();
        const m = ordered ? curr.match(/^\d+[.)]\s+(.+)$/) : curr.match(/^[-*•]\s+(.+)$/);
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      blocks.push({
        id: nextId("list", blockIdx++),
        type: "list",
        ordered,
        items,
        confidence: 0.96,
      });
      continue;
    }

    // Callouts like "Teorema: ..." or "Definizione (Limite): ..."
    const colonSplit = trimmed.match(
      /^(Teorema|Theorem|Definizione|Definition|Dimostrazione|Proof|Esempio|Example|Nota|Osservazione|Note|Attenzione|Warning)(?:\s*\(([^)]+)\))?\s*:\s*(.*)$/i
    );
    if (colonSplit) {
      const keyword = colonSplit[1].toLowerCase();
      const customName = (colonSplit[2] ?? "").trim();
      const inlineBody = (colonSplit[3] ?? "").trim();
      const matched = KEYWORD_TO_CALLOUT[keyword];
      const variant = matched?.variant ?? "note";
      const bodyParts = inlineBody ? [inlineBody] : [];
      i += 1;
      while (i < lines.length && (lines[i] ?? "").trim() !== "" && !/^[#\-*`]/.test((lines[i] ?? "").trim())) {
        const nextLine = (lines[i] ?? "").trim();
        if (/^(Teorema|Definizione|Dimostrazione|Esempio|Nota|Osservazione|Attenzione)\b/i.test(nextLine)) {
          break;
        }
        bodyParts.push(nextLine);
        i += 1;
      }
      blocks.push({
        id: nextId("call", blockIdx++),
        type: "callout",
        variant,
        title: customName || matched?.defaultTitle || "Nota",
        body: bodyParts.join(" ").trim() || "Contenuto da completare.",
        confidence: 0.94,
      });
      continue;
    }

    // Markdown table | a | b |
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) {
        tableLines.push((lines[i] ?? "").trim());
        i += 1;
      }
      const parsedRows = tableLines
        .filter((r) => !/^\|[\s:-]+\|$/.test(r.replace(/\|/g, "|").replace(/[^|\s:-]/g, "")))
        .filter((r) => !/^\|(?:\s*:?-+:?\s*\|)+$/.test(r))
        .map((r) =>
          r
            .slice(1, -1)
            .split("|")
            .map((cell) => cell.trim())
        );
      if (parsedRows.length > 0) {
        blocks.push({
          id: nextId("tbl", blockIdx++),
          type: "table",
          headers: parsedRows[0] ?? [],
          rows: parsedRows.slice(1),
          confidence: 0.95,
        });
      }
      continue;
    }

    // Regular paragraph (group contiguous non-empty lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = (lines[i] ?? "").trim();
      if (
        !next ||
        next.startsWith("#") ||
        next.startsWith("$$") ||
        next.startsWith("```") ||
        next.startsWith("|") ||
        /^[-*•]\s+/.test(next) ||
        /^\d+[.)]\s+/.test(next) ||
        /^(Teorema|Definizione|Dimostrazione|Esempio|Nota|Osservazione|Attenzione)\b.*:/i.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }

    blocks.push({
      id: nextId("para", blockIdx++),
      type: "paragraph",
      text: paraLines.join(" "),
      confidence: 0.97,
    });
  }

  return { title, blocks };
}

export async function convertDocxToAst(
  docxBuffer: Buffer,
  filename: string
): Promise<{ title: string; blocks: DocumentBlock[]; warnings: string[] }> {
  const result = await mammoth.extractRawText({ buffer: docxBuffer });
  const baseTitle = filename.replace(/\.docx$/i, "").replace(/[_-]+/g, " ").trim() || "Documento DOCX";
  const parsed = convertPlainTextToAst(result.value, baseTitle);
  return {
    title: parsed.title,
    blocks: parsed.blocks,
    warnings: result.messages.map((m) => m.message),
  };
}
