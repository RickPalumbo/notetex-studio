# Templates, AST Blocks, Security & Error Recovery Reference

## 1. Editorial LaTeX Templates (`--template`)

| Template ID | Name | Layout | Best For |
| --- | --- | --- | --- |
| `appunti-rapidi` | Appunti Rapidi | Single column, teal accent, compact margins (`2.0cm`) | Daily lecture notes and fast study review |
| `dispensa-universitaria` | Dispensa Universitaria | Single column, Pagella serif + blue accent, optional cover page + TOC (`2.2cm`) | Complete university study guides, Docsity publishing |
| `formulario` | Formulario Esame | Dense 2-column (`twocolumn`, violet accent, scaled `0.86` fonts, unbreakable callouts) | Printable exam formula sheets & cheat sheets |

## 2. Cover & Academic Metadata Flags (`docsity`)

| CLI Flag | Maps To | Effect |
| --- | --- | --- |
| `--cover` | `docsity.enabled = true` | Renders full academic `\begin{titlepage}` with TikZ crest (`dispensa-universitaria`) |
| `--university <name>` | `docsity.university` | University name on cover page and formula-sheet subtitle |
| `--degree <name>` | `docsity.degreeCourse` | Degree program name on cover page |
| `--subject <name>` | `docsity.subject` | Subject name used in header/footer and cover page |
| `--professor <name>` | `docsity.professor` | Professor name on cover page |
| `--year <yyyy/yyyy>` | `docsity.academicYear` | Academic year (default `2025/2026`) |
| `--author <name>` | `docsity.author` | Author name on cover page |
| `--subtitle <text>` | `docsity.subtitle` | Custom subtitle on cover page |
| `--no-toc` | `docsity.includeToc = false` | Disables `\tableofcontents` |

## 3. AST Block Types (`blocks[]`)

All 9 block types supported by `@notetex/shared-ast` (see [ast-schema.json](ast-schema.json)):

- `heading` — `level: 1 | 2 | 3`, `text`
- `paragraph` — `text` (supports `**bold**`, `*italic*`, `` `code` ``, `$inline math$`, `$$display math$$`)
- `math` — `latex` (pure formula without outer `$$`), optional `caption`
- `callout` — `variant: "theorem" | "definition" | "proof" | "example" | "note" | "warning"`, `title`, `body`
- `list` — `ordered: boolean`, `items: string[]`
- `table` — `headers: string[]`, `rows: string[][]`, optional `caption`
- `tikz` — `code` (`\begin{tikzpicture}...\end{tikzpicture}`), optional `caption`, `pageIndex`, `figureBox: [ymin, xmin, ymax, xmax]` (0..1000 fallback crop)
- `figure` — `pageIndex`, `figureBox: [ymin, xmin, ymax, xmax]` (0..1000), optional `caption`
- `code` — `code`, optional `language`, `caption`

Set `confidence < 0.78` on any handwritten/ambiguous block. Those blocks are surfaced in `report.json` under `lowConfidenceBlocks[]`.

## 4. Security Sanitizer (18 Blocked TeX Primitives)

Before writing `.tex` or running Tectonic, `@notetex/latex-compiler` strips dangerous primitives in math/TikZ fragments:

`\write18`, `\immediate`, `\ShellEscape`, `\openin`, `\openout`, `\newwrite`, `\newread`, `\read`, `\readline`, `\catcode`, `\input`, `\include`, `\verbatiminput`, `\lstinputlisting`, `\documentclass`, `\usepackage`, `\directlua`, `\pgfplotstableread`.

Asset filenames are also normalized to safe single-segment names before entering the ephemeral compilation directory.

## 5. Structured Diagnostic Categories (`compilation.diagnostics[]`)

When `compile` / `convert` / `build` returns exit code `2` (`status: "compile_error"`), inspect `compilation.diagnostics[]` and follow the recovery step for each category:

| Category | Typical Cause | Agent Recovery Action |
| --- | --- | --- |
| `missing-binary` | `tectonic` not installed or not on `PATH` | Run `doctor`, verify Tectonic installation or pass `--tectonic-path <path>` / `TECTONIC_PATH` |
| `timeout` | Compilation exceeded `--timeout-ms` or infinite macro/TikZ loop | Inspect `tectonic.log`, simplify complex TikZ, or retry with a larger `--timeout-ms` |
| `undefined-control-sequence` | Typo or unsupported macro (e.g. `\fooBar`) | Fix the macro in `ast.json` (or `.tex`) at `line`/`snippet` using standard `amsmath`/`unicode-math` commands |
| `math-error` | Missing `$`, unmatched `{`/`}`, double subscript/superscript (`x_1_2`) | Fix delimiters/braces in the offending `math`/`paragraph`/`callout` block |
| `tikz-error` | Bad TikZ path/coordinate/library macro | Replace invalid TikZ syntax or set `validated: false` with a cropped `figureBox` PNG fallback |
| `environment-mismatch` | Unclosed `\begin{...}` or stray `\item` | Balance `\begin`/`\end` or move items into a `list` block |
| `missing-package-or-file` | Missing image asset or unavailable TeX package | Ensure required asset files sit in `--assets-dir` / `--out-dir` with safe filenames; avoid extra `\usepackage` calls |
| `network-or-bundle` | Offline cache miss when Tectonic tries to fetch a bundle | Retry without `--offline` (with network access) once to populate the local Tectonic cache |
| `syntax-error` | Unescaped `%`, `&`, `#`, `_`, mismatched table columns | Escape characters in prose or verify row/header column lengths in `ast.json` |
| `unknown` | Unclassified Tectonic error | Read `outputs.logsPath` (`tectonic.log`), patch the relevant block/line, and re-run `compile` |
