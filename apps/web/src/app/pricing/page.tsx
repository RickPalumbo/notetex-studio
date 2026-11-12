"use client";

import React, { useEffect, useState } from "react";
import { Check, CreditCard, Loader2, RotateCcw, Sparkles, Zap } from "lucide-react";
import {
  PRICING_CATALOG,
  getRemainingMonthlyCredits,
  getTotalAvailableCredits,
  type BillingState,
} from "@notetex/shared-ast";
import { Navbar } from "@/components/Navbar";

export default function PricingPage() {
  const [billing, setBilling] = useState<BillingState | null>(null);
  const [stripeLive, setStripeLive] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadBilling = async () => {
    const res = await fetch("/api/billing", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setBilling(data.billing);
      setStripeLive(Boolean(data.stripeLiveMode));
    }
  };

  useEffect(() => {
    loadBilling();
  }, []);

  const triggerAction = async (
    action: "upgrade_pro" | "downgrade_free" | "buy_pack_100" | "buy_pack_300" | "reset_demo",
    successMsg: string
  ) => {
    setBusyAction(action);
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        const data = await res.json();
        setBilling(data.billing);
        setToast(successMsg);
        setTimeout(() => setToast(null), 3000);
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar billing={billing} />

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <CreditCard className="h-3.5 w-3.5" />
            Modello Freemium Ibrido • Pensato per Studenti &amp; Creator Docsity
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
            Scegli il piano giusto per i tuoi esami
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
            Inizia gratis ogni mese, passa a <strong>Student Pro</strong> per dispense editoriali
            illimitate nel semestre o acquista un <strong>Exam Pack</strong> senza scadenza prima
            della sessione.
          </p>
        </div>

        {toast && (
          <div className="mx-auto max-w-lg rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-sm font-semibold text-emerald-800">
            {toast}
          </div>
        )}

        {/* Current Account Credits Summary */}
        {billing && (
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900">
                  Stato Account Corrente:
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                    billing.plan === "student_pro"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-200 text-slate-800"
                  }`}
                >
                  {billing.plan === "student_pro" ? "Student Pro" : "Free"}
                </span>
                {!stripeLive && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                    Modalità Sandbox Locale
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                Crediti mensili residui:{" "}
                <strong>
                  {getRemainingMonthlyCredits(billing)} / {billing.monthlyCreditsLimit}
                </strong>{" "}
                • Crediti Exam Pack senza scadenza: <strong>{billing.bonusCredits}</strong> •
                Totale disponibile: <strong>{getTotalAvailableCredits(billing)} pagine</strong>
              </p>
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => triggerAction("reset_demo", "Account demo ripristinato.")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Ripristina Demo
            </button>
          </div>
        )}

        {/* Pricing Grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {PRICING_CATALOG.map((tier) => {
            const isCurrent =
              (tier.id === "free" && billing?.plan === "free") ||
              (tier.id === "student_pro" && billing?.plan === "student_pro");

            const actionMap = {
              free: {
                action: "downgrade_free" as const,
                label: isCurrent ? "Piano Attivo" : "Passa a Free",
                msg: "Piano impostato su Free.",
              },
              student_pro: {
                action: "upgrade_pro" as const,
                label: isCurrent ? "Pro Attivo" : "Attiva Student Pro",
                msg: "Student Pro attivato! 250 pagine/mese sbloccate.",
              },
              exam_pack_100: {
                action: "buy_pack_100" as const,
                label: "Acquista +100 Pagine",
                msg: "+100 pagine aggiunte ai crediti senza scadenza!",
              },
              exam_pack_300: {
                action: "buy_pack_300" as const,
                label: "Acquista +300 Pagine",
                msg: "+300 pagine aggiunte ai crediti senza scadenza!",
              },
            }[tier.id];

            return (
              <div
                key={tier.id}
                className={`flex flex-col justify-between rounded-3xl border p-6 shadow-xs ${
                  tier.highlight
                    ? "border-blue-500 bg-white ring-2 ring-blue-100"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-slate-900">{tier.name}</h2>
                    {tier.highlight && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                        <Sparkles className="h-3 w-3" /> Consigliato
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-slate-900">
                      {tier.priceLabel}
                    </span>
                    <span className="text-xs text-slate-500">{tier.periodLabel}</span>
                  </div>

                  <div className="mt-2 inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    <Zap className="h-3.5 w-3.5 text-amber-500" />
                    {tier.creditsIncluded}
                  </div>

                  <ul className="mt-5 space-y-2.5">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-xs text-slate-600">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={busyAction !== null || isCurrent}
                  onClick={() => triggerAction(actionMap.action, actionMap.msg)}
                  className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                    isCurrent
                      ? "cursor-default bg-slate-100 text-slate-500"
                      : tier.highlight
                        ? "bg-blue-600 text-white hover:bg-blue-700"
                        : "border border-slate-200 bg-slate-900 text-white hover:bg-slate-800"
                  }`}
                >
                  {busyAction === actionMap.action && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {actionMap.label}
                </button>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
