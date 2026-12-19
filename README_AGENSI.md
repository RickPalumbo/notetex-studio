# NoteTeX Studio — Agensi.io Agent Skill

> **Listing summary:** Convert handwritten lecture notes, whiteboard photos, PDFs, DOCX, and Markdown into publication-grade LaTeX (`.tex`) and Tectonic-compiled PDFs — powered by a deterministic Block AST, TikZ self-healing, and structured error diagnostics, with **zero required local API keys**.

**Compatible agents:** Claude Code, OpenAI Codex, Cursor, and any MCP host connected to **Agensi.io** (`mcp.agensi.io`).

---

## Why This Skill?

Naive LLM → raw `.tex` generation breaks on a single stray `%`, unmatched brace, or hallucinated TikZ command. NoteTeX Studio fixes that at the architecture level:

1. **Typed Zod Block AST** (`heading`, `paragraph`, `math`, `callout`, `list`, `table`, `tikz`, `figure`, `code`) decouples extraction from LaTeX generation.
2. **Deterministic LaTeX codegen & security sanitizer** escapes prose outside math spans and strips 18 dangerous TeX primitives (`\write18`, `\immediate`, `\input`, `\directlua`, etc.).
3. **Self-healing TikZ diagrams** validate every snippet in an isolated Tectonic sandbox; failing diagrams automatically fall back to a Sharp contrast-enhanced bounding-box crop so the PDF still compiles.
4. **Structured compiler diagnostics** turn raw Tectonic logs into JSON (`severity`, `category`, `line`, `snippet`, `hint`) for fast automated self-repair.
5. **Zero mandatory local API keys** — works out-of-the-box with DOCX/Markdown/TXT, host-agent vision, or Agensi.io managed MCP tools (`GEMINI_API_KEY` is strictly optional).

## Included Editorial Templates

- **`appunti-rapidi`** — Clean single-column notes for fast daily review.
- **`dispensa-universitaria`** — Academic manual layout (Pagella serif, numbered callouts, optional title page & navigable TOC, study-guide SEO metadata).
- **`formulario`** — High-density 2-column exam formula sheet.

## Prerequisites

- **Node.js** `>= 22` and `npm`
- **Tectonic** installed on `PATH` (or set via `TECTONIC_PATH` / `--tectonic-path`)

Build once after installing the skill repository:

```bash
npm ci
npm run build:packages
node scripts/notetex-skill.mjs doctor
```

## Example Prompts (Natural Language)

- *"Convert `lecture-notes.md` into a university study guide PDF using the `dispensa-universitaria` template with a cover page for Politecnico di Milano."*
- *"Turn these three whiteboard photos into a clean 2-column `formulario` exam sheet PDF and flag any handwriting you're unsure about."*
- *"Extract `paper-notes.docx` into `.tex` and `.pdf`, keeping all equations and callout boxes intact."*
- *"Compile `draft.tex` with Tectonic, read the structured diagnostics, and fix any undefined control sequences."*

## Direct Headless CLI Examples

### 1. Markdown / DOCX → `.tex` + `.pdf` (Zero API keys)

```bash
node scripts/notetex-skill.mjs convert \
  --input ./notes.md \
  --out-dir ./out \
  --template dispensa-universitaria \
  --course "Analisi Matematica II" \
  --cover \
  --university "Politecnico di Milano"
```

### 2. Handwritten Photo / Scan → 2-Stage Zero-Key Pipeline

```bash
# Stage 1: Local Sharp preprocessing (contrast boost + grid suppression)
node scripts/notetex-skill.mjs prepare \
  --input ./page1.jpg --input ./page2.jpg \
  --out-dir ./work/prepared

# Stage 2: After extracting OCR JSON via host-agent vision or Agensi.io MCP OCR tool
node scripts/notetex-skill.mjs build \
  --manifest ./work/prepared/manifest.json \
  --ocr-json ./work/ocr-payload.json \
  --ocr-engine agent-vision \
  --out-dir ./out \
  --template formulario
```

### 3. Recompile Existing AST or `.tex` with Structured Diagnostics

```bash
node scripts/notetex-skill.mjs compile \
  --ast ./out/ast.json \
  --out-dir ./out
```

## Output Files & Exit Codes

Every run emits strict JSON to `stdout` and writes:

- `<slug>.tex` — standalone sanitized LaTeX source
- `<slug>.pdf` — compiled PDF (when Tectonic succeeds)
- `ast.json` — editable validated `NoteDocument` AST
- `*.png` — cropped figures / TikZ fallback assets
- `tectonic.log` — raw compiler logs (when emitted)
- `report.json` — warnings, `lowConfidenceBlocks[]`, SEO suggestions, and `compilation.diagnostics[]`

Exit codes: `0` = `ok`, `1` = `error`, `2` = `compile_error`, `3` = `needs_ocr`.

## Optional Platform Integrations (Agensi.io MCP)

When connected to `mcp.agensi.io`, agents can optionally pair this skill with Agensi-managed tools — with no local vendor API keys — for:
- **OCR / document layout extraction** (`--ocr-engine agensi-tool`)
- **Academic citation & web search** to enrich study-guide references
- **Diagram cleanup or illustration generation** saved as local PNG assets and embedded via `figure` blocks

## License

MIT — see [LICENSE](LICENSE). The original full-stack NoteTeX Studio web app documentation remains intact in [README.md](README.md).
