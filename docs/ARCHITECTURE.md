# NoteTeX Studio — System Architecture

## 1. Design Philosophy

**NoteTeX Studio** bridges unstructured academic inputs (handwritten notebooks, whiteboard photos, PDFs, DOCX, Markdown) and strict typographic output (`.tex` and compiled PDFs) without exposing end users to LaTeX syntax errors.

Rather than prompting an LLM to emit raw `.tex` directly, the system enforces a **typed compiler boundary**:

1. **Structured Extraction**: Multimodal AI (`@google/genai`) and deterministic document parsers (`mammoth`, Markdown parser) produce a Zod-validated **Block AST** (`NoteDocument`).
2. **Visual Refinement**: Users edit blocks in a split-screen React editor backed by **MathLive** and a **0ms KaTeX preview**, with low-confidence OCR blocks (`confidence < 0.78`) surfaced explicitly for review.
3. **Deterministic Codegen & Sandboxed Compilation**: `@notetex/latex-compiler` translates the AST into safe `.tex` and compiles it inside an isolated temporary directory via **Tectonic**.

---

## 2. System Data Flow

```mermaid
flowchart TD
  subgraph Ingestion["1. Ingestion & Preprocessing (packages/ai-pipeline)"]
    U["Multipart Upload / Demo / Sync Capture"] --> T{"File Type"}
    T -->|"DOCX"| M["mammoth Raw Text -> PlainText AST"]
    T -->|"MD / TXT"| P["convertPlainTextToAst()"]
    T -->|"Image / PDF"| S["Sharp preprocessNoteImage()<br/>(EXIF rotate, resize, contrast, sharpen)"]
    S --> G{"GEMINI_API_KEY?"}
    G -->|"Present"| AI["Gemini 3.8 Flash Interactions API<br/>(Structured JSON Schema)"]
    G -->|"Absent"| FB["Local Fallback AST + Cleaned Page Asset"]
  end

  subgraph SelfHeal["2. TikZ Self-Healing"]
    AI --> TK{"Block type == tikz?"}
    TK -->|"Yes"| TV["validateTikzSnippet()<br/>(Isolated Tectonic 60s timeout)"]
    TV -->|"Valid"| AST["NoteDocument (Zod-validated)"]
    TV -->|"Compile Error + figureBox"| CR["cropFigureRegion() via Sharp -> PNG Asset"] --> AST
    TK -->|"No"| AST
    M --> AST
    P --> AST
    FB --> AST
  end

  subgraph Studio["3. Web Studio & Compilation (apps/web + packages/latex-compiler)"]
    AST --> Store["Filesystem Store (data/db.json + assets + pdfs)"]
    Store --> UI["Split-Screen Editor + MathLive + 0ms KaTeX Preview"]
    UI --> Gen["generateLatexSource()<br/>(Escaping + 18 blocked TeX primitives)"]
    Gen --> Tec["compileLatexToPdf()<br/>(Isolated os.tmpdir + Tectonic)"]
    Tec --> Out["PDF Viewer / .pdf / .tex / .zip Kit"]
  end
```

---

## 3. Package Responsibilities

### `@notetex/shared-ast` (`packages/shared-ast`)
Single source of truth shared between backend routes, compiler, AI pipeline, and React client components:
- **`NoteDocumentSchema`**: Zod schema defining document metadata, `DocsityMetadata` (university, degree course, subject, professor, academic year, author, TOC toggle, SEO fields), `DocumentAsset`, and a discriminated union of **9 block types**:
  - `heading` (levels 1–3), `paragraph`, `math`, `callout` (`theorem`, `definition`, `proof`, `example`, `note`, `warning`), `list` (ordered/unordered), `table`, `tikz`, `figure`, and `code`.
- **Template Registry (`TEMPLATE_DEFINITIONS`)**: Metadata for `appunti-rapidi`, `dispensa-universitaria`, and `formulario`.
- **Metering & SEO (`BillingStateSchema`, `consumeCredits`, `generateDocsitySeoSuggestions`)**: Deducts monthly plan credits before non-expiring bonus credits and synthesizes SEO metadata from document headings and course attributes.

### `@notetex/latex-compiler` (`packages/latex-compiler`)
Deterministic AST-to-PDF engine:
- **Context-Aware Escaping (`escape.ts`)**:
  - `richTextToLatex` splits prose from inline `$...$` and display `$$...$$` math, converting `**bold**`, `*italic*`, and `` `code` `` while escaping LaTeX control characters (`#`, `$`, `%`, `&`, `_`, `{`, `}`, `~`, `^`, `\`) outside math spans.
  - `sanitizeLatexFragment` strips 18 dangerous TeX primitives (`\write18`, `\immediate`, `\ShellEscape`, `\openin`, `\openout`, `\newwrite`, `\newread`, `\read`, `\readline`, `\catcode`, `\input`, `\include`, `\verbatiminput`, `\lstinputlisting`, `\documentclass`, `\usepackage`, `\directlua`, `\pgfplotstableread`).
  - `sanitizeAssetFilename` normalizes paths to safe single-segment filenames before writing to the compilation sandbox.
- **Template Engine (`templates.ts` & `generator.ts`)**:
  - Configures XeTeX-compatible OpenType fonts (`texgyrepagella`, `texgyreheros`, `unicode-math`) and `tcolorbox` environments (`nttheorem`, `ntdefinition`, `ntproof`, `ntexample`, `ntnote`, `ntwarning`).
  - Supports 3 distinct layouts: clean single-column notes, academic manual with optional `\begin{titlepage}` + `\tableofcontents`, and a dense 2-column formula sheet (`twocolumn` + scaled fonts).
- **Sandboxed Runner (`compiler.ts`)**:
  - Creates a fresh ephemeral directory under `os.tmpdir()` (`notetex-compile-*`), writes `document.tex` plus required binary assets, spawns `tectonic` with `windowsHide: true` and timeout enforcement, automatically retries online if an offline cache run fails (unless `TECTONIC_OFFLINE=true`), and cleans up the temp directory in `finally`.

### `@notetex/ai-pipeline` (`packages/ai-pipeline`)
Multimodal ingestion and document parsing:
- **Image Preprocessing (`image-preprocess.ts`)**: Uses `sharp` to auto-orient via EXIF, cap width at `2000px`, normalize histogram, apply linear contrast (`1.22`, `-26`) to suppress lined/grid notebook paper, sharpen ink strokes, and crop normalized `[ymin, xmin, ymax, xmax]` regions (`0..1000`).
- **Gemini 3.8 Flash OCR (`gemini-ocr.ts`)**: Calls `ai.interactions.create(...)` with `system_instruction` and a strict JSON schema (`GEMINI_JSON_SCHEMA`). Validates every TikZ block via `validateTikzSnippet`; falls back to cropping `figureBox` from the source page when TikZ fails compilation.
- **DOCX & Plaintext/Markdown Parser (`docx-parser.ts`)**: Extracts text with `mammoth` and structurally groups headings, fenced code blocks, `$$...$$` display math, ordered/unordered lists, Markdown tables, and callout prefixes (`Teorema:`, `Definizione:`, `Dimostrazione:`, `Esempio:`, `Nota:`, `Attenzione:`).
- **Demo & Synthetic Test Fixtures (`samples.ts`)**: Provides 3 seeded university documents and `generateSyntheticNotebookPng()` (an SVG-rendered lined notebook page rasterized through `sharp`) for offline E2E testing.

### `apps/web` (`apps/web`)
Next.js 16 App Router application:
- **UI Components**: `Navbar`, `BlockEditor`, `MathVisualField` (MathLive wrapper), `KatexRenderer`, `LivePreview` (0ms HTML/KaTeX, real PDF iframe, `.tex` source viewer), `TemplateSidebar`, and `ExportModal`.
- **Local Store (`apps/web/src/lib/store.ts`)**: Mutex-serialized JSON database (`data/db.json`) plus local `data/assets/` and `data/pdfs/` directories, auto-seeded on first boot and overrideable via `NOTETEX_DATA_DIR`.

---

## 4. TikZ Self-Healing Sequence

```mermaid
sequenceDiagram
  participant User
  participant Web as Next.js /api/convert
  participant Sharp as Sharp Preprocessor
  participant Gemini as Gemini 3.8 Flash
  participant Compiler as Isolated Tectonic

  User->>Web: Upload handwritten notes photo
  Web->>Sharp: preprocessNoteImage(buffer)
  Sharp-->>Web: Contrast-enhanced PNG
  Web->>Gemini: Interactions API (image + JSON Schema)
  Gemini-->>Web: AST with tikz block + figureBox [ymin,xmin,ymax,xmax]
  Web->>Compiler: validateTikzSnippet(tikzCode)
  alt TikZ compiles cleanly
    Compiler-->>Web: { valid: true }
    Web-->>User: Keeps native vector TikZ block
  else TikZ syntax/macro error
    Compiler-->>Web: { valid: false, error }
    Web->>Sharp: cropFigureRegion(pageBuffer, figureBox)
    Sharp-->>Web: Cropped figure PNG asset
    Web-->>User: Attaches fallbackAssetId + warning (PDF guaranteed to compile)
  end
```

---

## 5. Key Engineering Trade-offs

- **AST Boundary vs. Raw LLM LaTeX**: Constraining the VLM to a typed Zod block AST trades arbitrary LaTeX macro expressiveness for **guaranteed compilability**, instant HTML/KaTeX live preview without invoking a TeX binary on every keystroke, and structured block-level editing.
- **Tectonic vs. Full TeX Live Docker Images**: Using Tectonic (~single binary + on-demand cached TeX bundles) reduces local setup and CI runner spin-up time from gigabytes to seconds while maintaining modern OpenType font and `tikz`/`tcolorbox` support.
- **Filesystem Store vs. Managed DB in MVP**: `apps/web/src/lib/store.ts` uses an in-process async mutex over atomic temp-file writes (`db.json.tmp` → `rename`) so evaluators can run the entire stack locally with zero external databases, while cleanly isolating persistence behind async repository functions ready for Postgres/S3 in production.
