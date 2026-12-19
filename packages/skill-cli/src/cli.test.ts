import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OCR_EXTRACTION_JSON_SCHEMA, generateSyntheticNotebookPng } from "@notetex/ai-pipeline";
import { runBuild, runCompile, runConvert, runDoctor, runPrepare } from "../dist/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");

async function withTempDir(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "notetex-skill-test-"));
  try {
    await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

test("runDoctor returns environment status, templates, and schema path", async () => {
  const res = await runDoctor();
  assert.equal(res.ok, true);
  assert.equal(res.exitCode, 0);
  assert.equal(res.command, "doctor");
  assert.equal(res.ocrModes.localDeterministic, true);
  assert.equal(res.ocrModes.agentVisionOrPlatformOcr, true);
  assert.equal(res.templates.length, 3);
  assert.equal(res.schemaExists, true);
});

test("runConvert converts Markdown to .tex, ast.json, report.json, and compiled PDF with zero API keys", async () => {
  await withTempDir(async (tmpDir) => {
    const mdPath = path.join(tmpDir, "notes.md");
    const outDir = path.join(tmpDir, "out");
    await fs.writeFile(
      mdPath,
      [
        "# Analisi Matematica II",
        "## Teoremi sugli Integrali",
        "Teorema (Fubini): Per funzioni continue su rettangoli $R = [a,b] \\times [c,d]$, gli integrali iterati coincidono.",
        "$$\\iint_R f(x,y)\\,dx\\,dy = \\int_a^b \\left(\\int_c^d f(x,y)\\,dy\\right)dx$$",
        "- Verifica continuità",
        "- Scegli l'ordine migliore",
      ].join("\n\n"),
      "utf8"
    );

    const res = await runConvert({
      inputs: [mdPath],
      outDir,
      templateId: "appunti-rapidi",
      courseTag: "Analisi II",
      timeoutMs: 120000,
    });

    assert.equal(res.ok, true, JSON.stringify(res));
    assert.equal(res.status, "ok");
    assert.equal(res.exitCode, 0);
    assert.ok(res.outputs?.texPath);
    assert.ok(res.outputs?.pdfPath);
    assert.ok(res.outputs?.astPath);
    assert.ok(res.outputs?.reportPath);

    const pdfBuf = await fs.readFile(res.outputs.pdfPath!);
    assert.equal(pdfBuf.subarray(0, 4).toString(), "%PDF");
  });
});

test("runConvert returns needs_ocr (exit 3) for image without API key or --ocr-json", async () => {
  await withTempDir(async (tmpDir) => {
    const savedGemini = process.env.GEMINI_API_KEY;
    const savedGoogle = process.env.GOOGLE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;

    try {
      const imgPath = path.join(tmpDir, "page.png");
      const outDir = path.join(tmpDir, "out");
      await fs.writeFile(imgPath, await generateSyntheticNotebookPng());

      const res = await runConvert({
        inputs: [imgPath],
        outDir,
      });

      assert.equal(res.ok, false);
      assert.equal(res.status, "needs_ocr");
      assert.equal(res.exitCode, 3);
      assert.ok(res.preparedManifestPath);
      assert.ok(res.preparedPages && res.preparedPages.length === 1);

      const manifestRaw = await fs.readFile(res.preparedManifestPath!, "utf8");
      const manifest = JSON.parse(manifestRaw);
      assert.equal(manifest.pages.length, 1);
    } finally {
      if (savedGemini !== undefined) process.env.GEMINI_API_KEY = savedGemini;
      if (savedGoogle !== undefined) process.env.GOOGLE_API_KEY = savedGoogle;
    }
  });
});

test("2-stage zero-key flow: prepare -> external OCR JSON with invalid TikZ -> build crops fallback and compiles PDF", async () => {
  await withTempDir(async (tmpDir) => {
    const imgPath = path.join(tmpDir, "scan.png");
    const prepDir = path.join(tmpDir, "prep");
    const outDir = path.join(tmpDir, "out");
    const ocrJsonPath = path.join(tmpDir, "ocr-payload.json");

    await fs.writeFile(imgPath, await generateSyntheticNotebookPng());

    const prep = await runPrepare({ inputs: [imgPath], outDir: prepDir });
    assert.equal(prep.ok, true, JSON.stringify(prep));
    assert.ok(prep.preparedManifestPath);

    await fs.writeFile(
      ocrJsonPath,
      JSON.stringify(
        {
          title: "Appunti di Analisi I",
          courseTag: "Analisi Matematica I",
          suggestedTemplate: "appunti-rapidi",
          blocks: [
            { type: "heading", level: 1, text: "Somme e Integrali", confidence: 0.95 },
            {
              type: "math",
              latex: "\\int_0^1 x^2\\,dx = \\frac{1}{3}",
              confidence: 0.72,
            },
            {
              type: "tikz",
              code: "\\begin{tikzpicture}\\nonexistenttikzmacro{foo}\\end{tikzpicture}",
              caption: "Grafico recuperato da ritaglio",
              pageIndex: 0,
              figureBox: [450, 520, 930, 950],
              confidence: 0.8,
            },
          ],
        },
        null,
        2
      ),
      "utf8"
    );

    const built = await runBuild({
      ocrJsonPath,
      manifestPath: prep.preparedManifestPath,
      outDir,
      ocrEngine: "agent-vision",
      timeoutMs: 120000,
    });

    assert.equal(built.ok, true, JSON.stringify(built));
    assert.equal(built.exitCode, 0);
    assert.equal(built.document?.ocrEngine, "agent-vision");
    assert.ok(built.lowConfidenceBlocks && built.lowConfidenceBlocks.length === 1);
    assert.ok(built.outputs?.assetPaths && built.outputs.assetPaths.length === 1);
    assert.ok(built.outputs?.pdfPath);

    const pdfBuf = await fs.readFile(built.outputs.pdfPath!);
    assert.equal(pdfBuf.subarray(0, 4).toString(), "%PDF");
  });
});

test("runCompile --tex returns compile_error (exit 2) with structured diagnostics on invalid LaTeX", async () => {
  await withTempDir(async (tmpDir) => {
    const texPath = path.join(tmpDir, "broken.tex");
    const outDir = path.join(tmpDir, "out");
    await fs.writeFile(
      texPath,
      [
        String.raw`\documentclass{article}`,
        String.raw`\begin{document}`,
        String.raw`\totallyundefinedskillmacro{123}`,
        String.raw`\end{document}`,
      ].join("\n"),
      "utf8"
    );

    const res = await runCompile({
      texPath,
      outDir,
      timeoutMs: 60000,
    });

    assert.equal(res.ok, false);
    assert.equal(res.status, "compile_error");
    assert.equal(res.exitCode, 2);
    assert.ok(res.compilation?.diagnostics && res.compilation.diagnostics.length > 0);
    const errDiag = res.compilation.diagnostics.find((d) => d.severity === "error");
    assert.ok(errDiag);
    assert.equal(errDiag.category, "undefined-control-sequence");
    assert.equal(errDiag.line, 3);
  });
});

test("references/ast-schema.json stays in parity with OCR_EXTRACTION_JSON_SCHEMA", async () => {
  const schemaPath = path.join(REPO_ROOT, "references", "ast-schema.json");
  const diskSchema = JSON.parse(await fs.readFile(schemaPath, "utf8"));
  assert.deepEqual(diskSchema, OCR_EXTRACTION_JSON_SCHEMA);
});
