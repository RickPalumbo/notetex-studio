"use client";

import React, { useMemo } from "react";
import katex from "katex";

function renderLatexToHtml(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return `<code>${escapeHtml(latex)}</code>`;
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatProseHtml(segment: string): string {
  let html = escapeHtml(segment);
  html = html.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  html = html.replace(
    /`([^`\n]+)`/g,
    '<code class="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.88em] text-slate-800">$1</code>'
  );
  html = html.replace(/\n/g, "<br/>");
  return html;
}

export function richTextToPreviewHtml(input: string): string {
  if (!input) return "";
  const ESCAPED_DOLLAR = "\u0000DOLLAR\u0000";
  const normalized = input.replace(/\\\$/g, ESCAPED_DOLLAR);
  const mathRegex = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;

  let out = "";
  let lastIdx = 0;

  for (const match of normalized.matchAll(mathRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIdx) {
      const prose = normalized.slice(lastIdx, idx).replaceAll(ESCAPED_DOLLAR, "$");
      out += formatProseHtml(prose);
    }
    const token = match[0].replaceAll(ESCAPED_DOLLAR, "\\$");
    if (token.startsWith("$$")) {
      const inner = token.slice(2, -2).trim();
      out += `<div class="my-2 overflow-x-auto text-center">${renderLatexToHtml(inner, true)}</div>`;
    } else {
      const inner = token.slice(1, -1).trim();
      out += renderLatexToHtml(inner, false);
    }
    lastIdx = idx + match[0].length;
  }

  if (lastIdx < normalized.length) {
    const tail = normalized.slice(lastIdx).replaceAll(ESCAPED_DOLLAR, "$");
    out += formatProseHtml(tail);
  }

  return out;
}

export function KatexMathBlock({ latex }: { latex: string }) {
  const html = useMemo(() => renderLatexToHtml(latex, true), [latex]);
  return (
    <div
      className="overflow-x-auto py-1 text-center"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function RichMathText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const html = useMemo(() => richTextToPreviewHtml(text), [text]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
