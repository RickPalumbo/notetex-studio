"use client";

import React, { useEffect, useRef, useState } from "react";
import { Code2, Sigma } from "lucide-react";

interface MathVisualFieldProps {
  value: string;
  onChange: (nextLatex: string) => void;
}

const MATH_SHORTCUTS = [
  { label: "Frazione", snippet: "\\frac{a}{b}" },
  { label: "Integrale", snippet: "\\int_{a}^{b} f(x)\\,dx" },
  { label: "Sommatoria", snippet: "\\sum_{i=1}^{n} " },
  { label: "Limite", snippet: "\\lim_{x \\to 0} " },
  { label: "Radice", snippet: "\\sqrt{x}" },
  { label: "Parziale", snippet: "\\frac{\\partial f}{\\partial x}" },
  { label: "Vettore", snippet: "\\vec{F}" },
  { label: "ℝ", snippet: "\\mathbb{R}" },
];

export function MathVisualField({ value, onChange }: MathVisualFieldProps) {
  const [mode, setMode] = useState<"visual" | "raw">("visual");
  const [mathLiveReady, setMathLiveReady] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mfRef = useRef<HTMLElement & { value?: string; insert?: (s: string) => void }>(null);

  useEffect(() => {
    let active = true;
    import("mathlive")
      .then(() => {
        if (active) setMathLiveReady(true);
      })
      .catch(() => {
        if (active) setMode("raw");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mathLiveReady || mode !== "visual" || !hostRef.current) return;

    const host = hostRef.current;
    host.innerHTML = "";
    const mf = document.createElement("math-field") as HTMLElement & {
      value: string;
      mathVirtualKeyboardPolicy?: string;
      insert?: (s: string) => void;
    };
    mf.value = value;
    mf.mathVirtualKeyboardPolicy = "manual";

    const handleInput = () => {
      onChange(mf.value || "");
    };
    mf.addEventListener("input", handleInput);
    host.appendChild(mf);
    mfRef.current = mf;

    return () => {
      mf.removeEventListener("input", handleInput);
      mfRef.current = null;
    };
    // Intentionally recreate only when switching mode/readiness, keep value synced in separate effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mathLiveReady, mode]);

  useEffect(() => {
    if (mfRef.current && mfRef.current.value !== value) {
      mfRef.current.value = value;
    }
  }, [value]);

  const insertSnippet = (snippet: string) => {
    if (mode === "visual" && mfRef.current?.insert) {
      mfRef.current.insert(snippet);
      mfRef.current.focus();
      onChange(mfRef.current.value || value);
    } else {
      onChange(value ? `${value} ${snippet}` : snippet);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {MATH_SHORTCUTS.map((sc) => (
            <button
              key={sc.label}
              type="button"
              onClick={() => insertSnippet(sc.snippet)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              + {sc.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setMode((m) => (m === "visual" ? "raw" : "visual"))}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
        >
          {mode === "visual" ? (
            <>
              <Code2 className="h-3 w-3" /> LaTeX diretto
            </>
          ) : (
            <>
              <Sigma className="h-3 w-3" /> Tastiera Visuale
            </>
          )}
        </button>
      </div>

      {mode === "visual" && mathLiveReady ? (
        <div ref={hostRef} className="min-h-[48px]" />
      ) : (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={2}
          placeholder="es. \int_a^b f(x)\,dx = F(b) - F(a)"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
        />
      )}
    </div>
  );
}
