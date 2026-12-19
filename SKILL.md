---
name: notetex-studio
description: Converts handwritten lecture notes, whiteboard photos, PDFs, DOCX, Markdown, and structured AST JSON into publication-grade LaTeX (.tex), compiled PDFs via Tectonic, and structured error diagnostics with zero required local API keys. Use when a user asks to transcribe notes into LaTeX/PDF, build academic study guides or 2-column formula sheets, compile/repair LaTeX documents, or prepare study-guide metadata.
license: MIT
compatibility: Requires Node.js >= 22, npm, and Tectonic installed on PATH (or TECTONIC_PATH). Works with zero local API keys using deterministic local parsers, host-agent vision, or Agensi.io managed MCP tools.
metadata:
  author: RickPalumbo
  version: "0.3.0"
  repository: https://github.com/RickPalumbo/notetex-studio
  platform: agensi.io
allowed-tools: Bash Read Write Edit
---

# NoteTeX Studio — Agent Skill

Convert handwritten notes, whiteboard photos, PDFs, DOCX, Markdown, and plain text into clean, deterministic LaTeX (`.tex`) and Tectonic-compiled PDFs via a **typed Zod Block AST** (`NoteDocument`). Never emit fragile raw LaTeX straight from an LLM when converting documents — go through the deterministic AST → sanitizer → Tectonic pipeline.

## Prerequisites & Health Check

Always run `doctor` before the first conversion in a new workspace:

```bash
node scripts/notetex-skill.mjs doctor
```

If the CLI reports `PACKAGES_NOT_BUILT`, build once from the repository root:

```bash
npm ci
npm run build:packages
```

Verify in the JSON output:
- `tectonic.available === true` (if `false`, install Tectonic or pass `--tectonic-path <path>` / set `TECTONIC_PATH`).
- `ocrModes.localDeterministic === true` (DOCX/MD/TXT work locally with zero keys).
- `ocrModes.agentVisionOrPlatformOcr === true` (images/PDFs work with zero local API keys via host-agent vision or Agensi.io managed MCP tools).
- `ocrModes.localGeminiConfigured` indicates whether an optional local `GEMINI_API_KEY` is present.

## Non-Interactive Workflows

### Path A — Deterministic Inputs (`.docx`, `.md`, `.markdown`, `.txt`, AST `.json`)

Zero external AI or API keys required:

```bash
node scripts/notetex-skill.mjs convert \
  --input "<source-file>" \
  --out-dir "<output-dir>" \
  --template dispensa-universitaria \
  --course "<Course Name>"
```

Optional cover & TOC flags (great for `dispensa-universitaria`):
`--cover --university "<Uni>" --degree "<Degree>" --subject "<Subject>" --professor "<Prof>" --year "2025/2026" --author "<Author>" --subtitle "<Subtitle>"` (add `--no-toc` to hide the TOC).

### Path B — Images & PDFs with Zero Local API Keys (Recommended for Agensi.io / Claude Code / Codex / Cursor)

1. **Preprocess locally with Sharp** (or let `convert` do this automatically — it returns exit code `3` and `status: "needs_ocr"` when no local key or `--ocr-json` is provided):

   ```bash
   node scripts/notetex-skill.mjs prepare \
     --input "<page1.jpg>" --input "<page2.png>" \
     --out-dir "<work-dir>/prepared"
   ```

   Outputs `<work-dir>/prepared/pages/page-N.png` (EXIF-rotated, contrast-enhanced, grid-suppressed) and `<work-dir>/prepared/manifest.json`.

2. **Extract the structured OCR JSON** conforming strictly to [references/ast-schema.json](references/ast-schema.json):
   - **Option B1 (Host Agent Vision):** Inspect each `preparedPages[].preparedPath` using your host agent's native image/document vision capability and write `<work-dir>/ocr-payload.json`.
   - **Option B2 (Agensi.io Managed MCP Tools):** When connected to `mcp.agensi.io` without local API keys, call an Agensi-managed OCR/document-layout tool (search Agensi via `find_tools` for OCR/layout extraction if you do not have a pinned tool ID) to transcribe the prepared pages, then map the result into `<work-dir>/ocr-payload.json`.
   - Transcription rules:
     - Keep the source document's original language.
     - Use `$...$` for inline math and `type: "math"` (no outer `$$`) for display equations.
     - Tag academic boxes as `type: "callout"` (`theorem`, `definition`, `proof`, `example`, `note`, `warning`).
     - For simple diagrams, emit `type: "tikz"` **and always include `pageIndex` + `figureBox: [ymin, xmin, ymax, xmax]` (0..1000)** so the compiler automatically crops the source PNG if TikZ fails isolated validation.
     - For complex drawings/photos, emit `type: "figure"` with `pageIndex` + `figureBox`.
     - Lower `confidence` below `0.78` on ambiguous handwriting so `report.json` flags it under `lowConfidenceBlocks[]`.

3. **Build, self-heal TikZ, generate `.tex`, and compile PDF:**

   ```bash
   node scripts/notetex-skill.mjs build \
     --manifest "<work-dir>/prepared/manifest.json" \
     --ocr-json "<work-dir>/ocr-payload.json" \
     --ocr-engine agent-vision \
     --out-dir "<output-dir>" \
     --template dispensa-universitaria
   ```

   Use `--ocr-engine agensi-tool` when OCR came from an Agensi.io managed tool.

### Optional Agensi.io Platform Tool Integrations (Zero Local Keys)

When running in an MCP host connected to `mcp.agensi.io`:
- **Citation / Reference Enrichment:** Discover a search/citation tool via Agensi (e.g., `find_tools` for web/academic search) to verify theorem references, papers, or bibliography details before embedding them into AST blocks.
- **Diagram Cleanup / Generation:** For illegible diagrams or conceptual illustrations requested by the user, discover an Agensi image generation/upscaling tool, save the PNG in `<output-dir>`, and reference it as a `figure` block before running `compile --ast`.

These integrations are optional; the core pipeline always works standalone without them.

### Path C — Optional Local `GEMINI_API_KEY`

If the user has explicitly configured `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) locally, you may run single-step OCR + compilation:

```bash
node scripts/notetex-skill.mjs convert \
  --input "<page1.png>" \
  --ocr-provider gemini \
  --out-dir "<output-dir>" \
  --template appunti-rapidi
```

To force local Sharp fallback without external OCR (producing editable placeholder blocks + cleaned page figure): pass `--ocr-provider local` or `--allow-fallback`.

## Output Contract & Exit Codes

Every command prints strict JSON to `stdout`. On `convert`, `build`, and `compile`, files written to `<output-dir>` include:

| File | Description |
| --- | --- |
| `<slug>.tex` | Deterministic, sanitized LaTeX source (standalone-compilable with sibling assets) |
| `<slug>.pdf` | Compiled PDF (present when compilation runs and succeeds) |
| `ast.json` | Validated `NoteDocument` AST (for deterministic editing & recompilation) |
| `*.png` | Required cropped figures / TikZ-fallback PNGs referenced by `\includegraphics` |
| `tectonic.log` | Raw Tectonic stdout/stderr (when Tectonic ran and emitted logs) |
| `report.json` | Full structured JSON report (`outputs`, `warnings`, `lowConfidenceBlocks`, `seo`, `compilation.diagnostics`) |

| Exit Code | `status` | Meaning |
| --- | --- | --- |
| `0` | `"ok"` | Completed successfully (PDF compiled unless `--no-compile` was passed) |
| `1` | `"error"` | Invalid arguments, missing input/schema, or runtime error |
| `2` | `"compile_error"` | Tectonic failed — `.tex`, `ast.json`, `tectonic.log`, and `compilation.diagnostics[]` are preserved on disk |
| `3` | `"needs_ocr"` | Media input in `auto` mode without local key or `--ocr-json` — images were preprocessed into `prepared/` |

## Handling Compilation Errors (Self-Repair Loop)

When a command exits with code `2` (`status: "compile_error"`):

1. Parse `compilation.diagnostics[]` in stdout / `report.json` (each entry has `severity`, `category`, `message`, optional `line`, `file`, `snippet`, and `hint`). Consult [references/templates-and-errors.md](references/templates-and-errors.md) for category-specific fixes.
2. Prefer fixing the offending block in `ast.json` (for invalid math, unescaped characters, or broken TikZ) rather than hand-patching `.tex` directly.
3. Recompile:

   ```bash
   node scripts/notetex-skill.mjs compile --ast "<output-dir>/ast.json" --out-dir "<output-dir>"
   ```

   If the user provided a raw `.tex` file directly, fix that `.tex` file and run:

   ```bash
   node scripts/notetex-skill.mjs compile --tex "<file.tex>" --assets-dir "<assets-dir>" --out-dir "<output-dir>"
   ```

4. Cap automatic retries at **3 attempts**. If still failing (for example, `missing-binary` or `network-or-bundle`), stop and surface the exact diagnostic and `tectonic.log` path to the user.
5. Always report any `lowConfidenceBlocks[]` from `report.json` so the user can double-check ambiguous handwritten text or formulas.
