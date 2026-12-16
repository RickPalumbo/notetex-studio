# NoteTeX Studio

**Multimodal AI workspace that converts handwritten lecture notes, whiteboard photos, PDFs, and DOCX files into publication-grade LaTeX (`.tex`) and compiled PDFs — with zero LaTeX learning curve.**

[![CI](https://github.com/RickPalumbo/notetex-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/RickPalumbo/notetex-studio/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![Tectonic](https://img.shields.io/badge/LaTeX-Tectonic%200.17-008080)
![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)

> *Built initially for European/Italian STEM university students and academic study-guide publishing (e.g., Politecnico di Milano & Docsity workflows — reflected in the Italian-language product UI and sample documents), engineered as a modular TypeScript monorepo with a deterministic compiler core.*

---

## Product Showcase

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/dashboard.png" alt="NoteTeX Studio Dashboard & Upload Flow" />
      <p align="center"><sub><b>Dashboard &amp; Ingestion:</b> Multi-page upload (Photo/PDF/DOCX/Markdown), synthetic notebook scan test, and Mobile-to-Web sync feed.</sub></p>
    </td>
    <td width="50%">
      <img src="docs/assets/editor-live-preview.png" alt="Split-Screen Block Editor and Live KaTeX Preview" />
      <p align="center"><sub><b>Split-Screen Studio:</b> Notion-style block editor with OCR confidence flags alongside a 0ms KaTeX preview and academic templates.</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/assets/export-docsity-kit.png" alt="Docsity-Ready Publishing & Export Modal" width="76%" />
      <p align="center"><sub><b>Academic Publishing Kit:</b> Automated cover page, navigable TOC, SEO title/description/tag generator, and <code>.pdf</code> / <code>.tex</code> / <code>.zip</code> bundle export.</sub></p>
    </td>
  </tr>
</table>

---

## Why NoteTeX Studio? (The Engineering Problem)

Naive **LLM → raw `.tex`** pipelines break constantly in production: a single unescaped `%`, unmatched brace, hallucinated package, or malformed TikZ macro crashes the LaTeX compiler and leaves students with broken source code they cannot debug.

NoteTeX Studio solves this with a **compiler-grade intermediate representation**:

1. **Typed Block AST (`@notetex/shared-ast`)**: Multimodal extraction outputs a strict Zod-validated JSON tree (`NoteDocument` across 9 block types: headings, paragraphs, display math, semantic callouts, lists, tables, TikZ diagrams, cropped figures, and code blocks) — never raw fragile TeX strings.
2. **Deterministic LaTeX Codegen & Security Sanitizer (`@notetex/latex-compiler`)**: Converts the AST into clean `.tex` using context-aware escaping (`richTextToLatex` preserves inline `$...$` and display `$$...$$` math while escaping special characters in prose) and strips **18 dangerous TeX primitives** (`\write18`, `\immediate`, `\ShellEscape`, `\input`, `\include`, `\catcode`, `\directlua`, etc.) before running **Tectonic** inside an isolated temporary workspace with enforced timeouts.
3. **Self-Healing TikZ Pipeline**: AI-generated TikZ snippets are pre-compiled in isolation (`validateTikzSnippet`); if a generated diagram fails to compile, the pipeline automatically swaps in a **Sharp-cropped, contrast-enhanced PNG** from the normalized `[ymin, xmin, ymax, xmax]` source region so the final PDF always succeeds.
4. **Dual-Engine Preview**: Instant **0ms HTML + KaTeX** editing with a **MathLive** visual math keyboard, paired with on-demand **real Tectonic PDF compilation** and `.tex` / `.zip` source export.

---

## Architecture Overview

```mermaid
flowchart LR
  Input["Photos / Whiteboard / PDF / DOCX / Markdown"] --> Pre["Sharp Image Pipeline<br/>(EXIF orient, contrast, grid suppression)"]
  Pre --> Router{"Source Type"}
  Router -->|"DOCX / MD / TXT"| DetParser["Deterministic Parser<br/>(mammoth + Markdown AST)"]
  Router -->|"Images / PDF (API Key)"| Gemini["Gemini 3.8 Flash<br/>(Structured JSON Output)"]
  Router -->|"No API Key"| Fallback["Local Scan + Editable Fallback"]
  Gemini --> TikzCheck{"TikZ Pre-Validation<br/>(Isolated Tectonic)"}
  TikzCheck -->|"Valid"| AST["Zod NoteDocument AST<br/>(@notetex/shared-ast)"]
  TikzCheck -->|"Invalid"| Crop["Sharp Bounding-Box Crop<br/>(Image Fallback)"] --> AST
  DetParser --> AST
  Fallback --> AST
  AST --> Editor["Next.js Block Editor + MathLive<br/>(0ms KaTeX Live Preview)"]
  AST --> Gen["Deterministic .tex Generator<br/>(3 Templates + Anti-Injection Sanitizer)"]
  Gen --> Tectonic["Sandboxed Tectonic Runner"]
  Tectonic --> Output["Compiled PDF / .tex / .zip Kit"]
```

For deep-dive design details, data schemas, and security trade-offs, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Core Technical Capabilities

- **Multimodal Ingestion & Image Preprocessing (`packages/ai-pipeline`)**
  - **Sharp pipeline**: EXIF auto-orientation, max-width normalization, contrast boosting and background whitening (`normalize` + `linear` + `sharpen`) to suppress notebook grid/ruled lines, and normalized `[0..1000]` figure bounding-box cropping.
  - **Gemini 3.8 Flash (`@google/genai`)**: Interactions API with strict JSON Schema output, semantic callout detection (`theorem`, `definition`, `proof`, `example`, `note`, `warning`), OCR confidence scoring (`< 0.78` triggers a review badge in the UI), and multi-page PDF/image support.
  - **Deterministic Local Parsers**: Real `.docx` extraction via `mammoth` and Markdown/plain-text parser supporting math blocks, tables, lists, fenced code, and academic callout keywords.
- **Deterministic LaTeX Compiler & 3 Editorial Templates (`packages/latex-compiler`)**
  - **`appunti-rapidi`** (*Quick Notes*): Clean single-column layout optimized for rapid study review.
  - **`dispensa-universitaria`** (*University Study Guide*): Classic manual typography (`texgyrepagella` + `unicode-math`), optional cover page (`\begin{titlepage}` with TikZ crest), and automatic table of contents.
  - **`formulario`** (*Formula Sheet*): Compact 2-column high-density exam cheat-sheet layout (`twocolumn` + scaled typography + unbreakable compact callouts).
- **Web Studio & API (`apps/web`)**
  - **4-Step Linear Workflow**: Upload/Capture → AI/Local Conversion → Template & Block Editing → PDF / `.tex` / `.zip` Export.
  - **Academic Publishing & SEO Kit**: Generates structured title, description, and up to 8 course/university tags for study-guide sharing.
  - **Hybrid Freemium Metering & Sync API**: Monthly page quota + non-expiring Exam Packs, plus `/api/sync` endpoints prepared for a mobile companion scanner.
  - **Zero-Key Local Mode**: Runs out-of-the-box without `GEMINI_API_KEY` or `STRIPE_SECRET_KEY` using 3 pre-built university demos, a synthetic notebook PNG test generator, and real DOCX/Markdown/Tectonic PDF compilation.

---

## 60-Second Quick Start

### Prerequisites
- **Node.js** `>= 22` and `npm`
- **Tectonic** installed on `PATH` (or configured via `TECTONIC_PATH` in `.env`) — [install guide](https://tectonic-typesetting.github.io/)

### 1. Clone & Install
```bash
git clone https://github.com/RickPalumbo/notetex-studio.git
cd notetex-studio
npm ci
```

### 2. Environment Configuration (Optional)
```bash
cp .env.example .env
```
- **With `GEMINI_API_KEY`**: Enables live multimodal OCR on uploaded photos, whiteboard snaps, and PDFs via Gemini 3.8 Flash.
- **Without `GEMINI_API_KEY`**: Runs immediately in local mode with 3 seeded university demo documents, synthetic notebook PNG conversion, real DOCX/Markdown parsing, and full Tectonic PDF compilation.

### 3. Build, Typecheck & Run Tests
```bash
npm run build:packages
npm run typecheck
npm test
```

### 4. Start the Web App
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

---

## Monorepo Layout & Tech Stack

```text
notetex-studio/
├── apps/
│   └── web/                    # Next.js 16 (App Router, React 19, Tailwind v4, KaTeX, MathLive)
├── packages/
│   ├── shared-ast/             # Zod schemas, NoteDocument AST, credit/billing logic, SEO helper
│   ├── latex-compiler/         # Deterministic AST -> .tex generator, sanitizer, Tectonic runner
│   └── ai-pipeline/            # Sharp image preprocessing, Gemini 3.8 Flash OCR, DOCX/MD parser
├── docs/
│   ├── ARCHITECTURE.md         # System design, security model, and API contracts
│   └── assets/                 # Verified UI screenshots
└── .github/workflows/ci.yml    # Automated Tectonic + TypeScript + Next.js build & test CI
```

| Layer | Technology |
| --- | --- |
| Frontend & API | Next.js 16.4 (App Router / Turbopack), React 19, TypeScript 5.8, Tailwind CSS 4 |
| Rich Math & Preview | KaTeX 0.19, MathLive 0.111, Lucide Icons, JSZip |
| AI & Image Processing | `@google/genai` (Gemini 3.8 Flash), Sharp 0.35, Mammoth 1.13 |
| Typesetting Engine | Tectonic 0.17 (`fontspec`, `unicode-math`, `tcolorbox`, `tikz`, `tabularx`) |
| Validation & Testing | Zod 3.24, Node.js native test runner (`node --experimental-strip-types --test`) |

---

## API Surface (`apps/web/src/app/api`)

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Checks Tectonic binary availability, Gemini key presence, and Stripe mode |
| `/api/convert` | `POST` | Multipart upload (Images, PDF, DOCX, MD/TXT) or JSON demo/synthetic scan conversion |
| `/api/compile` | `POST` | Compiles AST to real PDF (`preview`/`pdf`), raw `.tex`, or bundled `-latex-kit.zip` |
| `/api/documents` | `GET`, `POST` | Lists library documents, billing state, sync feed, and demo catalog; creates documents |
| `/api/documents/[id]` | `GET`, `PATCH`, `DELETE` | Fetches, updates, or deletes a document and its generated assets/PDFs |
| `/api/pdfs/[id]` | `GET` | Streams or downloads cached/on-demand compiled PDFs |
| `/api/assets/[docId]/[filename]` | `GET` | Serves preprocessed source pages and cropped figures |
| `/api/billing` | `GET`, `POST` | Reads or mutates local sandbox subscription/Exam Pack credits |
| `/api/sync` | `GET`, `POST` | Mobile-to-Web pairing metadata, sync feed, and simulated live capture push |

---

## Verification & CI

Every push and pull request runs [.github/workflows/ci.yml](.github/workflows/ci.yml) on Ubuntu with Tectonic installed and cached:
- **Unit & Schema Tests (`@notetex/shared-ast`)**: Zod `NoteDocument` validation, SEO suggestion generation, and credit deduction rules.
- **Compiler & Security Tests (`@notetex/latex-compiler`)**: Escaping/math preservation, 18-primitive injection blocking, table header formatting, real Tectonic PDF compilation across all 3 templates, and isolated TikZ pass/fail validation.
- **End-to-End Pipeline Tests (`@notetex/ai-pipeline`)**: Markdown/text AST parsing, Sharp preprocessing + bounding-box cropping on a synthetic notebook PNG, and full image → AST → LaTeX → Tectonic PDF compilation with embedded image assets.

---

## Roadmap

- **Mobile Companion (`apps/mobile`)**: Expo / React Native multi-page scanner syncing directly into `/api/sync` and `/api/convert`.
- **Production Persistence & Billing**: Swap the local JSON/filesystem store (`apps/web/src/lib/store.ts`) for Postgres + object storage and live Stripe webhooks.
- **Isolated Compilation Worker**: Offload Tectonic PDF compilation to a dedicated containerized worker pool with queue-based status streaming.

---

## License

MIT — see [LICENSE](LICENSE).
