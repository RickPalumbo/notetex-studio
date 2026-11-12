# NoteTeX Studio — Architettura & Blueprint di Sviluppo

## Visione del Prodotto
**NoteTeX Studio** trasforma foto di appunti scritti a mano, lavagne, slide e documenti (PDF, DOCX, immagini) in documenti editoriali **LaTeX (`.tex`)** e **PDF pronti per la stampa o la vendita su Docsity**, attraverso un flusso lineare in **4 passaggi** senza richiedere alcuna conoscenza di sintassi LaTeX.

---

## Principi Architetturali (Condivisi)
1. **Rappresentazione Intermedia a Blocchi (`DocumentAST` JSON):**
   - L'AI non genera `.tex` grezzo fragile, ma un AST tipizzato e validato con Zod (`packages/shared-ast`).
   - L'editor visuale modifica l'AST (blocchi stile Notion + tastiera matematica **MathLive**).
   - Il compilatore deterministico (`packages/latex-compiler`) traduce l'AST in codice LaTeX sintatticamente garantito e compilabile in PDF completo.
2. **Pipeline AI/OCR Ibrida con Fallback Sicuro (`packages/ai-pipeline`):**
   - Modello multimodale **Gemini 3.8 Flash** via `@google/genai` (Interactions API + Structured JSON Output) per testo, formule matematiche, tabelle e classificazione semantica (*Teorema, Definizione, Dimostrazione, Esempio*).
   - Pre-processing immagini con `sharp` (auto-orientamento, normalizzazione contrasto, rimozione sfondi a quadretti/righe, ritaglio automatico figure).
   - **TikZ con Sandbox & Fallback:** Gli schemi semplici generati in TikZ vengono compilati isolatamente; in caso di errore o per disegni complessi, fallback automatico all'immagine ritagliata e pulita.
   - **Modalità Offline / Demo Integrata:** Se `GEMINI_API_KEY` non è impostata, la pipeline elabora comunque file DOCX/Markdown/Testo e campioni immagine realistici per consentire sviluppo, test ed esplorazione locale completa.
3. **Doppia Anteprima Ibrida:**
   - **Istantanea (0ms):** Rendering HTML/CSS + **KaTeX** sincronizzato al 100% con il template selezionato (*Appunti Rapidi*, *Dispensa Universitaria*, *Formulario*).
   - **PDF Reale in Cloud/Locale:** Compilazione asincrona tramite **Tectonic** in sandbox isolata per anteprima tipografica esatta e download del PDF completo (e `.zip` con `.tex` + asset).
4. **Monorepo TypeScript (Web + Mobile Ready):**
   - `packages/shared-ast`: Modelli dati, schemi Zod, tipi API, costanti template e piani tariffari.
   - `packages/latex-compiler`: Generatore `.tex` deterministico, sanitizzatore/escaping sicuro, sandbox compiler runner (Tectonic).
   - `packages/ai-pipeline`: Preprocessing immagini (`sharp`), client `@google/genai`, parser DOCX/Testo, pipeline conversione con fallback.
   - `apps/web`: Web App **Next.js (App Router)** completa (Dashboard, Uploader 4-step, Editor Split-Screen, Kit Docsity-Ready, Pricing & Crediti, API REST/Sync).
   - `apps/mobile` *(Fase 4)*: App **Expo (React Native)** che riusa `@notetex/shared-ast` e gli endpoint `/api/sync` e `/api/convert`.

---

## Roadmap di Implementazione
- **Fase 1 (Completata in questo repo):** Monorepo, `shared-ast`, `latex-compiler` deterministico con 3 template + Kit Docsity-Ready + compiler runner Tectonic + suite di test.
- **Fase 2 (Completata in questo repo):** `ai-pipeline` multimodale Gemini 3.8 Flash (`@google/genai`) + pre-processing `sharp` + parser DOCX + TikZ sandbox validation con fallback immagine + sistema crediti/piani.
- **Fase 3 (Completata in questo repo):** Web App Next.js completa con flusso 4-step, editor a blocchi + MathLive, anteprima live KaTeX + PDF viewer reale, modale Docsity-Ready con generatore SEO, pagina Pricing Freemium Ibrido e API sync.
- **Fase 4 (Prossimo step):** App Mobile Expo (`apps/mobile`) con scanner multi-pagina, push notifications e RevenueCat.
- **Fase 5 (Prossimo step):** Beta universitaria, deploy produzione (Vercel + Worker Docker Tectonic + Supabase + Stripe).
