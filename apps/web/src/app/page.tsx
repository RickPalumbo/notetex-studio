"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  FileText,
  FolderOpen,
  Loader2,
  Plus,
  Smartphone,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  TEMPLATE_DEFINITIONS,
  type BillingState,
  type NoteDocument,
  type TemplateId,
} from "@notetex/shared-ast";
import { Navbar } from "@/components/Navbar";

interface SampleItem {
  id: string;
  label: string;
  course: string;
  university: string;
  pages: number;
  previewSummary: string;
}

interface SyncEventItem {
  id: string;
  source: string;
  action: string;
  documentId: string;
  documentTitle: string;
  timestamp: string;
}

export default function HomePage() {
  const router = useRouter();
  const [documents, setDocuments] = useState<NoteDocument[]>([]);
  const [samples, setSamples] = useState<SampleItem[]>([]);
  const [billing, setBilling] = useState<BillingState | null>(null);
  const [syncEvents, setSyncEvents] = useState<SyncEventItem[]>([]);
  const [health, setHealth] = useState<{
    tectonicAvailable?: boolean;
    geminiConfigured?: boolean;
  }>({});
  const [loading, setLoading] = useState(true);

  // Upload & conversion state (Steps 1 -> 2)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [courseTag, setCourseTag] = useState("Analisi Matematica I");
  const [templateId, setTemplateId] = useState<TemplateId>("dispensa-universitaria");
  const [converting, setConverting] = useState(false);
  const [convertStage, setConvertStage] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [simulatingMobile, setSimulatingMobile] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const [docsRes, healthRes] = await Promise.all([
        fetch("/api/documents", { cache: "no-store" }),
        fetch("/api/health", { cache: "no-store" }),
      ]);
      if (docsRes.ok) {
        const data = await docsRes.json();
        setDocuments(data.documents ?? []);
        setBilling(data.billing ?? null);
        setSyncEvents(data.syncEvents ?? []);
        setSamples(data.samples ?? []);
      }
      if (healthRes.ok) {
        setHealth(await healthRes.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleFilesAdded = (fileList: FileList | null) => {
    if (!fileList) return;
    setSelectedFiles(Array.from(fileList));
    setErrorMsg(null);
  };

  const handleConvertUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0) {
      setErrorMsg("Seleziona almeno una foto, un PDF, un DOCX o un file Markdown.");
      return;
    }

    setConverting(true);
    setErrorMsg(null);
    setConvertStage("Pre-elaborazione immagini (contrasto & pulizia quadretti)...");

    try {
      const form = new FormData();
      for (const f of selectedFiles) {
        form.append("files", f);
      }
      form.append("courseTag", courseTag);
      form.append("templateId", templateId);

      setTimeout(() => {
        setConvertStage("Estrazione AI di testo, formule LaTeX e box teoremi...");
      }, 650);

      const res = await fetch("/api/convert", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Errore durante la conversione.");
        return;
      }

      router.push(`/documents/${encodeURIComponent(data.document.id)}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Errore di rete");
    } finally {
      setConverting(false);
      setConvertStage("");
    }
  };

  const handleLoadSample = async (sampleId: string) => {
    setConverting(true);
    setConvertStage("Preparazione dispensa universitaria campione...");
    try {
      const res = await fetch("/api/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sampleId }),
      });
      const data = await res.json();
      if (res.ok && data.document) {
        router.push(`/documents/${encodeURIComponent(data.document.id)}`);
      }
    } finally {
      setConverting(false);
      setConvertStage("");
    }
  };

  const handleSyntheticScanTest = async () => {
    setConverting(true);
    setConvertStage("Generazione pagina quaderno + ottimizzazione Sharp + AST...");
    try {
      const res = await fetch("/api/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ syntheticScanTest: true, templateId, courseTag }),
      });
      const data = await res.json();
      if (res.ok && data.document) {
        router.push(`/documents/${encodeURIComponent(data.document.id)}`);
      }
    } finally {
      setConverting(false);
      setConvertStage("");
    }
  };

  const handleSimulateMobileCapture = async () => {
    setSimulatingMobile(true);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      if (res.ok) {
        await loadDashboard();
      }
    } finally {
      setSimulatingMobile(false);
    }
  };

  const handleCreateBlank = async () => {
    const res = await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Nuova Dispensa", courseTag, templateId }),
    });
    const data = await res.json();
    if (res.ok && data.document) {
      router.push(`/documents/${encodeURIComponent(data.document.id)}`);
    }
  };

  const handleDeleteDocument = async (id: string) => {
    const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setDocuments((prev) => prev.filter((d) => d.id !== id));
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar
        billing={billing}
        tectonicAvailable={health.tectonicAvailable}
        geminiConfigured={health.geminiConfigured}
      />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        {/* Linear 4-Step Flow Hero */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                <Sparkles className="h-3.5 w-3.5" />
                Zero curva di apprendimento LaTeX • Pronto per Studio &amp; Docsity
              </div>
              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Trasforma appunti, foto e slide in dispense LaTeX perfette
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Scatta a lezione o carica file dal computer: l&apos;AI struttura formule, teoremi e
                tabelle in un editor visuale che compila sempre un PDF editoriale pronto da
                studiare o pubblicare su Docsity.
              </p>
            </div>

            <button
              type="button"
              onClick={handleCreateBlank}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
            >
              <Plus className="h-4 w-4" />
              Nuovo Documento Vuoto
            </button>
          </div>

          {/* 4-Step Operational Flow Indicator */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { step: "1", title: "Carica / Scatta", desc: "Foto appunti, lavagne, PDF o DOCX" },
              { step: "2", title: "Converti con AI", desc: "OCR testo, formule LaTeX e box teoremi" },
              { step: "3", title: "Scegli Stile", desc: "Editor visuale + anteprima istantanea" },
              { step: "4", title: "Esporta PDF / TeX", desc: "PDF pronto + Kit Docsity-Ready" },
            ].map((item) => (
              <div
                key={item.step}
                className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                  {item.step}
                </span>
                <div>
                  <div className="text-sm font-bold text-slate-900">{item.title}</div>
                  <div className="text-xs text-slate-600">{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Step 1-2 Uploader + Cross-Platform Mobile Sync */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Uploader (2 cols) */}
          <form
            onSubmit={handleConvertUpload}
            className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2"
          >
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">
                  Step 1 &amp; 2 — Carica Appunti o Documenti
                </h2>
                <span className="text-xs font-medium text-slate-500">
                  JPG, PNG, WEBP, PDF, DOCX, Markdown
                </span>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition hover:border-blue-400 hover:bg-blue-50/30">
                <UploadCloud className="h-9 w-9 text-blue-600" />
                <p className="mt-2.5 text-sm font-semibold text-slate-800">
                  Trascina qui i tuoi file oppure clicca per selezionarli
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Supporta caricamenti multi-pagina (1 credito = 1 pagina convertita)
                </p>
                <input
                  type="file"
                  multiple
                  accept="image/*,.pdf,.docx,.md,.txt"
                  onChange={(e) => handleFilesAdded(e.target.files)}
                  className="hidden"
                />
              </label>

              {selectedFiles.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {selectedFiles.map((f, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      {f.name}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Corso / Materia
                  </label>
                  <input
                    type="text"
                    value={courseTag}
                    onChange={(e) => setCourseTag(e.target.value)}
                    placeholder="es. Analisi Matematica II"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Template Iniziale
                  </label>
                  <select
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value as TemplateId)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {(Object.keys(TEMPLATE_DEFINITIONS) as TemplateId[]).map((tid) => (
                      <option key={tid} value={tid}>
                        {TEMPLATE_DEFINITIONS[tid].name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {errorMsg && (
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {errorMsg}
                </div>
              )}

              {converting && (
                <div className="mt-4 flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-800">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  <span>{convertStage || "Elaborazione in corso..."}</span>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={converting}
                onClick={handleSyntheticScanTest}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <Camera className="h-4 w-4 text-teal-600" />
                Prova con Pagina Quaderno Sintetica
              </button>

              <button
                type="submit"
                disabled={converting}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
              >
                {converting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Converti in LaTeX &amp; Apri Editor
              </button>
            </div>
          </form>

          {/* Cross-Platform Mobile Sync Card */}
          <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900">
                    Sync Mobile ↔ Web
                  </h2>
                </div>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Live API
                </span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Scatta foto in aula con l&apos;App Expo (Fase 4) usando il codice di abbinamento{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-800">
                  NTX-POLI-4829
                </code>{" "}
                e rifinisci qui sul computer.
              </p>

              <div className="mt-4 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Attività Recenti
                </div>
                {syncEvents.slice(0, 4).map((ev) => (
                  <Link
                    key={ev.id}
                    href={`/documents/${encodeURIComponent(ev.documentId)}`}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs transition hover:border-blue-200 hover:bg-blue-50/40"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-800">
                        {ev.documentTitle}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {ev.source === "mobile-companion" ? "Da Smartphone" : "Da Web App"} •{" "}
                        {ev.action}
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </Link>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSimulateMobileCapture}
              disabled={simulatingMobile}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 disabled:opacity-60"
            >
              {simulatingMobile ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
              Simula Scatto da Smartphone in Aula
            </button>
          </div>
        </section>

        {/* Demo Samples Quick Launcher */}
        {samples.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Oppure testa subito un set di appunti universitari pronto (0 crediti)
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {samples.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={converting}
                  onClick={() => handleLoadSample(s.id)}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-blue-400 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                        {s.course}
                      </span>
                      <span className="text-[11px] text-slate-400">{s.pages} pagine</span>
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-slate-900">{s.label}</h3>
                    <p className="mt-1 text-xs text-slate-600">{s.previewSummary}</p>
                  </div>
                  <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
                    Apri nello Studio <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* User Library */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-5 w-5 text-slate-700" />
              <h2 className="text-lg font-bold text-slate-900">
                I tuoi Documenti ({documents.length})
              </h2>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Caricamento libreria...
            </div>
          ) : documents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Nessun documento salvato. Carica degli appunti o usa un esempio sopra!
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {documents.map((doc) => {
                const tpl = TEMPLATE_DEFINITIONS[doc.templateId];
                return (
                  <div
                    key={doc.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                          style={{ backgroundColor: tpl.accentHex }}
                        >
                          {tpl.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {doc.docsity.enabled && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" /> Docsity
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteDocument(doc.id)}
                            title="Elimina"
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <h3 className="mt-3 line-clamp-2 text-base font-bold text-slate-900">
                        {doc.title}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-slate-500">
                        {doc.courseTag} • {doc.blocks.length} blocchi • {doc.pageCount} pag.
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="text-[11px] text-slate-400">
                        {doc.lastCompiledAt ? "PDF pronto" : "Bozza editabile"}
                      </span>
                      <Link
                        href={`/documents/${encodeURIComponent(doc.id)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                      >
                        <BookOpen className="h-3.5 w-3.5" /> Apri Editor
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
