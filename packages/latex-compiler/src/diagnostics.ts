export type LatexDiagnosticSeverity = "error" | "warning";

export type LatexDiagnosticCategory =
  | "missing-binary"
  | "timeout"
  | "syntax-error"
  | "undefined-control-sequence"
  | "missing-package-or-file"
  | "math-error"
  | "tikz-error"
  | "environment-mismatch"
  | "network-or-bundle"
  | "unknown";

export interface LatexDiagnostic {
  severity: LatexDiagnosticSeverity;
  category: LatexDiagnosticCategory;
  message: string;
  line?: number;
  file?: string;
  snippet?: string;
  hint?: string;
}

export interface ParseTectonicDiagnosticsOptions {
  spawnError?: string;
  timedOut?: boolean;
  tectonicCmd?: string;
}

function classifyBangError(
  message: string,
  contextText: string
): { category: LatexDiagnosticCategory; hint: string } {
  const lower = `${message}\n${contextText}`.toLowerCase();

  if (lower.includes("undefined control sequence")) {
    if (lower.includes("tikz") || lower.includes("pgf") || lower.includes("\\draw") || lower.includes("\\node")) {
      return {
        category: "tikz-error",
        hint: "Invalid or unsupported TikZ/PGF command. Fix the TikZ snippet or replace the block with a cropped figure asset.",
      };
    }
    return {
      category: "undefined-control-sequence",
      hint: "A LaTeX command is not defined in the preamble. Check spelling, escape stray backslashes in prose, or use standard amsmath/unicode-math commands.",
    };
  }

  if (
    lower.includes("package tikz") ||
    lower.includes("package pgf") ||
    lower.includes("pgfkeys") ||
    lower.includes("pgfmath")
  ) {
    return {
      category: "tikz-error",
      hint: "TikZ/PGF diagram error. Verify coordinates, node syntax, and library usage, or fall back to a figure crop.",
    };
  }

  if (
    lower.includes("missing $ inserted") ||
    lower.includes("extra }") ||
    lower.includes("missing }") ||
    lower.includes("double superscript") ||
    lower.includes("double subscript") ||
    lower.includes("bad math environment") ||
    lower.includes("display math should end") ||
    lower.includes("limit controls must follow") ||
    lower.includes("package amsmath error")
  ) {
    return {
      category: "math-error",
      hint: "Check balanced braces, math delimiters ($...$, \\[...\\]), and subscript/superscript syntax.",
    };
  }

  if (
    (lower.includes("environment") && lower.includes("undefined")) ||
    (lower.includes("\\begin{") && lower.includes("ended by \\end{")) ||
    lower.includes("extra \\endgroup") ||
    lower.includes("lonely \\item") ||
    lower.includes("missing \\begin{document}")
  ) {
    return {
      category: "environment-mismatch",
      hint: "Ensure every \\begin{env} has a matching \\end{env} and \\item appears only inside itemize/enumerate.",
    };
  }

  if (
    lower.includes("not found") ||
    lower.includes("cannot load") ||
    lower.includes("cannot open") ||
    lower.includes("file `") ||
    lower.includes("unable to load picture") ||
    lower.includes("division by 0") === false && lower.includes("no such file")
  ) {
    return {
      category: "missing-package-or-file",
      hint: "Verify referenced image/asset filenames exist in the output directory and required TeX packages are available in Tectonic.",
    };
  }

  if (
    lower.includes("illegal parameter number") ||
    lower.includes("misplaced alignment tab") ||
    lower.includes("runaway argument") ||
    lower.includes("forbidden control sequence") ||
    lower.includes("missing number, treated as zero") ||
    lower.includes("dimension too large") ||
    lower.includes("too many }'s") ||
    lower.includes("paragraph ended before") ||
    lower.includes("emergency stop")
  ) {
    return {
      category: "syntax-error",
      hint: "Check unescaped special characters (%, &, #, _), brace matching, and table column counts.",
    };
  }

  return {
    category: "syntax-error",
    hint: "Inspect the referenced line in the generated .tex file and tectonic.log, fix the AST/TeX block, and recompile.",
  };
}

function classifyTectonicErrorLine(message: string): {
  category: LatexDiagnosticCategory;
  hint: string;
} {
  const lower = message.toLowerCase();

  if (
    lower.includes("offline") ||
    lower.includes("cache") ||
    lower.includes("bundle") ||
    lower.includes("network") ||
    lower.includes("dns") ||
    lower.includes("http") ||
    lower.includes("connect") ||
    lower.includes("download")
  ) {
    return {
      category: "network-or-bundle",
      hint: "Tectonic could not access its TeX bundle cache or network. Run once online to populate the cache, or disable --offline.",
    };
  }

  if (
    lower.includes("not found") ||
    lower.includes("no such file") ||
    lower.includes("failed to open") ||
    lower.includes("cannot read")
  ) {
    return {
      category: "missing-package-or-file",
      hint: "Check that the .tex file and all referenced assets exist in the compilation directory.",
    };
  }

  if (lower.includes("halted on potentially-recoverable error") || lower.includes("xetex")) {
    return {
      category: "syntax-error",
      hint: "Check the preceding LaTeX error diagnostic and line number to resolve the root cause.",
    };
  }

  return {
    category: "unknown",
    hint: "Inspect tectonic.log for full compiler output and rerun compile after fixing the reported issue.",
  };
}

function extractFileFromLogContext(lines: string[], startIndex: number): string | undefined {
  for (let i = Math.min(startIndex, lines.length - 1); i >= Math.max(0, startIndex - 20); i -= 1) {
    const line = lines[i] ?? "";
    const match = line.match(/error:\s+([^\s:()]+\.tex):(\d+):/i);
    if (match?.[1]) {
      return match[1];
    }
    const parenMatch = line.match(/\(([./\\a-zA-Z0-9_-]+\.tex)\b/);
    if (parenMatch?.[1]) {
      return parenMatch[1];
    }
  }
  return undefined;
}

export function parseTectonicDiagnostics(
  logs: string,
  options?: ParseTectonicDiagnosticsOptions
): LatexDiagnostic[] {
  const diagnostics: LatexDiagnostic[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (diag: LatexDiagnostic) => {
    const key = `${diag.severity}|${diag.category}|${diag.line ?? ""}|${diag.message.trim().toLowerCase()}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    diagnostics.push(diag);
  };

  if (options?.timedOut) {
    pushUnique({
      severity: "error",
      category: "timeout",
      message: options.spawnError || "Tectonic compilation timed out.",
      hint: "Increase --timeout-ms, check for infinite LaTeX/TikZ loops, or ensure the Tectonic bundle is already cached locally.",
    });
  } else if (options?.spawnError) {
    const errLower = options.spawnError.toLowerCase();
    const isMissingBinary =
      errLower.includes("enoent") ||
      errLower.includes("not found") ||
      errLower.includes("cannot find") ||
      errLower.includes("is not recognized");
    const cmdLabel = options.tectonicCmd || "tectonic";
    pushUnique({
      severity: "error",
      category: isMissingBinary ? "missing-binary" : "unknown",
      message: isMissingBinary
        ? `Tectonic binary not found (${cmdLabel}): ${options.spawnError}`
        : `Failed to start Tectonic (${cmdLabel}): ${options.spawnError}`,
      hint: isMissingBinary
        ? "Install Tectonic (https://tectonic-typesetting.github.io/), add it to PATH, or set the TECTONIC_PATH environment variable."
        : "Verify Tectonic executable permissions and system environment.",
    });
  }

  if (!logs || !logs.trim()) {
    return diagnostics;
  }

  const lines = logs.split(/\r?\n/);
  const capturedBangMessages = new Set<string>();

  // 1. Parse standard TeX "! ..." error blocks and following "l.<line> <snippet>"
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();
    if (!trimmed.startsWith("!")) continue;

    const message = trimmed.slice(1).trim();
    if (!message) continue;

    let lineNumber: number | undefined;
    let snippet: string | undefined;
    const contextLines: string[] = [];

    const maxLookahead = Math.min(lines.length, i + 5);
    for (let j = i + 1; j < maxLookahead; j += 1) {
      const next = (lines[j] ?? "").trim();
      if (!next) continue;
      contextLines.push(next);
      const locMatch = next.match(/^l\.(\d+)\s*(.*)$/);
      if (locMatch) {
        lineNumber = Number.parseInt(locMatch[1]!, 10);
        snippet = locMatch[2]?.trim() || undefined;
        break;
      }
      if (next.startsWith("!")) break;
    }

    const { category, hint } = classifyBangError(message, contextLines.join("\n"));
    const file = extractFileFromLogContext(lines, i);
    capturedBangMessages.add(message.toLowerCase());

    pushUnique({
      severity: "error",
      category,
      message,
      line: lineNumber,
      file,
      snippet,
      hint,
    });
  }

  // 2. Parse Tectonic-formatted "error: ..." lines
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = (lines[i] ?? "").trim();
    const errMatch = trimmed.match(/^error:\s*(.+)$/i);
    if (!errMatch) continue;

    const rawBody = errMatch[1]!.trim();
    if (!rawBody) continue;

    // Support "error: document.tex:42: Undefined control sequence"
    const fileLineMatch = rawBody.match(/^([^\s:()]+\.tex):(\d+):\s*(.+)$/i);
    const file = fileLineMatch?.[1];
    const lineNumber = fileLineMatch ? Number.parseInt(fileLineMatch[2]!, 10) : undefined;
    const message = fileLineMatch ? fileLineMatch[3]!.trim() : rawBody;

    const msgLower = message.toLowerCase();
    // Skip duplicate if already captured from a TeX "! ..." line
    if (
      capturedBangMessages.has(msgLower) ||
      Array.from(capturedBangMessages).some((m) => msgLower.includes(m) || m.includes(msgLower))
    ) {
      continue;
    }

    const bangClassified = classifyBangError(message, "");
    const tecClassified = classifyTectonicErrorLine(message);
    const useBangClassification =
      bangClassified.category !== "syntax-error" ||
      msgLower.includes("undefined control sequence") ||
      msgLower.includes("missing $") ||
      msgLower.includes("environment") ||
      msgLower.includes("runaway") ||
      msgLower.includes("illegal parameter");
    const chosen =
      tecClassified.category === "network-or-bundle"
        ? tecClassified
        : useBangClassification && tecClassified.category !== "missing-package-or-file"
          ? bangClassified
          : tecClassified;

    pushUnique({
      severity: "error",
      category: chosen.category,
      message,
      line: lineNumber,
      file,
      hint: chosen.hint,
    });
  }

  // 3. Parse LaTeX / Package / Tectonic warnings
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = (lines[i] ?? "").trim();
    const warningMatch = trimmed.match(
      /^(?:warning:\s*|LaTeX Warning:\s*|Package\s+([^\s]+)\s+Warning:\s*)(.+)$/i
    );
    if (!warningMatch) continue;

    const pkg = warningMatch[1]?.trim();
    const body = warningMatch[2]!.trim();
    if (!body) continue;

    const message = pkg ? `Package ${pkg} Warning: ${body}` : body;
    const lineMatch = body.match(/on input line (\d+)/i);
    const lineNumber = lineMatch ? Number.parseInt(lineMatch[1]!, 10) : undefined;
    const lower = message.toLowerCase();

    let category: LatexDiagnosticCategory = "unknown";
    if (lower.includes("tikz") || lower.includes("pgf")) {
      category = "tikz-error";
    } else if (lower.includes("file") || lower.includes("not found") || lower.includes("font")) {
      category = "missing-package-or-file";
    } else if (lower.includes("offline") || lower.includes("cache") || lower.includes("bundle")) {
      category = "network-or-bundle";
    }

    pushUnique({
      severity: "warning",
      category,
      message,
      line: lineNumber,
      file: extractFileFromLogContext(lines, i),
    });
  }

  return diagnostics;
}
