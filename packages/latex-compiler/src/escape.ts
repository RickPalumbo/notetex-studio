const DANGEROUS_LATEX_PATTERNS: RegExp[] = [
  /\\write18\b/gi,
  /\\immediate\b/gi,
  /\\ShellEscape\b/gi,
  /\\openin\b/gi,
  /\\openout\b/gi,
  /\\newwrite\b/gi,
  /\\newread\b/gi,
  /\\read\b/gi,
  /\\readline\b/gi,
  /\\catcode\b/gi,
  /\\input\b/gi,
  /\\include\b/gi,
  /\\verbatiminput\b/gi,
  /\\lstinputlisting\b/gi,
  /\\documentclass\b/gi,
  /\\usepackage\b/gi,
  /\\directlua\b/gi,
  /\\pgfplotstableread\b/gi,
];

export function sanitizeLatexFragment(raw: string): string {
  let clean = raw ?? "";
  for (const pattern of DANGEROUS_LATEX_PATTERNS) {
    clean = clean.replace(pattern, "\\text{[blocked]}");
  }
  return clean;
}

export function escapePlainLatex(text: string): string {
  if (!text) return "";
  return text
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([#$%&_{}])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

export function sanitizeMathLatex(latex: string): string {
  const sanitized = sanitizeLatexFragment(latex.trim());
  // Strip outer $$...$$ or \[...\] if accidentally pasted into math block
  return sanitized
    .replace(/^\$\$([\s\S]*)\$\$$/, "$1")
    .replace(/^\\\[([\s\S]*)\\\]$/, "$1")
    .replace(/^\$([\s\S]*)\$$/, "$1")
    .trim();
}

export function sanitizeTikzCode(code: string): string {
  const sanitized = sanitizeLatexFragment(code.trim());
  if (/\\begin\{tikzpicture\}/.test(sanitized)) {
    return sanitized;
  }
  return `\\begin{tikzpicture}\n${sanitized}\n\\end{tikzpicture}`;
}

export function sanitizeAssetFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? "asset.png";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_");
  return cleaned.length > 0 ? cleaned : "asset.png";
}

function formatProseSegment(segment: string): string {
  // Handle inline **bold**, *italic*, `code` safely while escaping surrounding plain text
  const tokenRegex = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;
  let result = "";
  let lastIndex = 0;

  for (const match of segment.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      result += escapePlainLatex(segment.slice(lastIndex, idx));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      result += `\\textbf{${escapePlainLatex(token.slice(2, -2))}}`;
    } else if (token.startsWith("*") && token.endsWith("*")) {
      result += `\\textit{${escapePlainLatex(token.slice(1, -1))}}`;
    } else if (token.startsWith("`") && token.endsWith("`")) {
      result += `\\texttt{${escapePlainLatex(token.slice(1, -1))}}`;
    }
    lastIndex = idx + token.length;
  }

  if (lastIndex < segment.length) {
    result += escapePlainLatex(segment.slice(lastIndex));
  }
  return result;
}

/**
 * Converts rich user text containing inline math ($...$), display math ($$...$$),
 * bold (**...**), italic (*...*), and inline code (`...`) into safe LaTeX.
 */
export function richTextToLatex(input: string): string {
  if (!input) return "";

  // Temporarily protect escaped \$ in prose
  const ESCAPED_DOLLAR = "\u0000DOLLAR\u0000";
  const normalized = input.replace(/\\\$/g, ESCAPED_DOLLAR);

  // Split on $$...$$ or $...$
  const mathRegex = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
  let out = "";
  let lastIdx = 0;

  for (const match of normalized.matchAll(mathRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIdx) {
      const prose = normalized.slice(lastIdx, idx).replaceAll(ESCAPED_DOLLAR, "$");
      out += formatProseSegment(prose);
    }
    const mathToken = match[0].replaceAll(ESCAPED_DOLLAR, "\\$");
    if (mathToken.startsWith("$$")) {
      const inner = sanitizeMathLatex(mathToken.slice(2, -2));
      out += `\n\\[\n${inner}\n\\]\n`;
    } else {
      const inner = sanitizeMathLatex(mathToken.slice(1, -1));
      out += `$${inner}$`;
    }
    lastIdx = idx + match[0].length;
  }

  if (lastIdx < normalized.length) {
    const tail = normalized.slice(lastIdx).replaceAll(ESCAPED_DOLLAR, "$");
    out += formatProseSegment(tail);
  }

  return out;
}
