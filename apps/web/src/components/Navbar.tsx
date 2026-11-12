"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CreditCard, FileCode2, Sparkles, Zap } from "lucide-react";
import { getTotalAvailableCredits, type BillingState } from "@notetex/shared-ast";

interface NavbarProps {
  billing?: BillingState | null;
  tectonicAvailable?: boolean;
  geminiConfigured?: boolean;
}

export function Navbar({ billing, tectonicAvailable, geminiConfigured }: NavbarProps) {
  const pathname = usePathname();
  const totalCredits = billing ? getTotalAvailableCredits(billing) : null;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <FileCode2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  NoteTeX Studio
                </span>
                <span className="hidden rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 sm:inline-block">
                  MVP v0.3
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-500 sm:block">
                Appunti Universitari → LaTeX &amp; PDF Docsity-Ready
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <Link
              href="/"
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                pathname === "/"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <BookOpen className="h-4 w-4" />
              Libreria &amp; Carica
            </Link>
            <Link
              href="/pricing"
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                pathname === "/pricing"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <CreditCard className="h-4 w-4" />
              Piani &amp; Crediti
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {typeof tectonicAvailable === "boolean" && (
            <span
              title={
                tectonicAvailable
                  ? "Motore PDF Tectonic attivo"
                  : "Tectonic non trovato nel PATH"
              }
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium lg:inline-flex ${
                tectonicAvailable
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-200 bg-amber-50 text-amber-700"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  tectonicAvailable ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {tectonicAvailable ? "PDF Tectonic Ready" : "PDF Offline"}
            </span>
          )}

          {typeof geminiConfigured === "boolean" && (
            <span
              title={
                geminiConfigured
                  ? "OCR Multimodale Gemini 3.8 Flash attivo"
                  : "Modalità locale/demo (aggiungi GEMINI_API_KEY in .env per OCR foto live)"
              }
              className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium xl:inline-flex ${
                geminiConfigured
                  ? "border-blue-200 bg-blue-50 text-blue-700"
                  : "border-slate-200 bg-slate-50 text-slate-600"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {geminiConfigured ? "Gemini 3.8 Flash" : "OCR Locale/Demo"}
            </span>
          )}

          {billing && totalCredits !== null && (
            <Link
              href="/pricing"
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/40"
            >
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              <span>{totalCredits} pag.</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] uppercase ${
                  billing.plan === "student_pro"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {billing.plan === "student_pro" ? "Pro" : "Free"}
              </span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
