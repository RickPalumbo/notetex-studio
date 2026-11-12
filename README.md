# NoteTeX Studio

Applicazione EdTech per convertire foto di appunti, lavagne, PDF, DOCX e file Markdown in **documenti LaTeX editoriali (`.tex`)** e **PDF compilati pronti per lo studio o la pubblicazione su Docsity**, senza alcuna curva di apprendimento LaTeX.

---

## Stato di Avanzamento (Fasi 1–3 Completate)

- **Fase 1 — Core AST & Compilatore LaTeX (`packages/shared-ast`, `packages/latex-compiler`)**:
  - Modello intermedio a blocchi `NoteDocument` validato con Zod.
  - Compilatore deterministico `AST → .tex` con escaping sicuro e sanitizzazione anti-injection.
  - 3 template editoriali: **Appunti Rapidi**, **Dispensa Universitaria (Docsity-Ready)** e **Formulario (2 colonne)**.
  - Runner sandbox per **Tectonic** + validatore snippet **TikZ** isolato con fallback immagine automatico.
- **Fase 2 — Pipeline AI/OCR & Pre-processing (`packages/ai-pipeline`)**:
  - Pre-processing immagini con **Sharp** (auto-orientamento, miglioramento contrasto, riduzione sfondo a quadretti/righe, ritaglio bounding-box figure).
  - Integrazione **Gemini 3.8 Flash** (`@google/genai` Interactions API + Structured JSON Output) per immagini multi-pagina e PDF.
  - Parser reale **DOCX (`mammoth`)** e Markdown/Testo con rilevamento automatico di formule, tabelle, elenchi e box (*Teorema, Definizione, Dimostrazione, Esempio*).
  - Fallback locale intelligente quando `GEMINI_API_KEY` non è impostata.
- **Fase 3 — Web App Next.js (`apps/web`)**:
  - Flusso lineare in 4 passaggi: **Carica/Scatta → Converti → Scegli Stile → Esporta PDF/TeX**.
  - Editor visuale a blocchi stile Notion + tastiera matematica **MathLive**.
  - Doppia anteprima: **Live Preview HTML + KaTeX (0ms)** + **Anteprima PDF Reale (Tectonic)** + sorgente **`.tex`**.
  - **Kit Docsity-Ready**: frontespizio accademico, indice navigabile, generatore titolo/descrizione/tag SEO, export `.pdf`, `.tex` e `.zip`.
  - Sistema **Freemium Ibrido** (Free 10 pag/mese, Student Pro 250 pag/mese, Exam Pack senza scadenza) e API Sync Mobile↔Web pronta per Fase 4 (Expo).

---

## Avvio Rapido in Locale

### Prerequisiti
- **Node.js** `>= 22` e `npm`
- **Tectonic** (`tectonic` nel `PATH`, oppure impostato via `TECTONIC_PATH` in `.env`)

### 1. Configurazione Ambiente (opzionale)
Copia `.env.example` in `.env` (o `apps/web/.env.local`):
```bash
cp .env.example .env
```
- Se imposti `GEMINI_API_KEY=...`, la pipeline attiva l'OCR multimodale **Gemini 3.8 Flash** su foto e PDF caricati.
- Senza `GEMINI_API_KEY`, puoi comunque usare subito i **3 set di appunti demo**, il **test con pagina quaderno sintetica**, i file **DOCX/Markdown/TXT** e la **compilazione PDF reale con Tectonic**.

### 2. Installazione & Build
```bash
npm install
npm run build:packages
```

### 3. Test Automatici (Core AST, Tectonic PDF, Sharp & Pipeline)
```bash
npm test
```

### 4. Avvio Web App
```bash
npm run dev
```
Apri [http://localhost:3000](http://localhost:3000).
