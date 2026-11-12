import test from "node:test";
import assert from "node:assert/strict";
import { compileLatexToPdf, generateLatexSource } from "@notetex/latex-compiler";
import {
  buildDemoNoteDocument,
  convertPlainTextToAst,
  convertUploadedFilesToDocument,
  cropFigureRegion,
  generateSyntheticNotebookPng,
  preprocessNoteImage,
} from "../dist/index.js";

test("convertPlainTextToAst parses headings, math, callouts, lists, and tables", () => {
  const sample = `# Analisi I
## Limiti Notevoli

Teorema (Unicità del limite): Se una funzione ammette limite finito $l$, tale limite è unico.

$$\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$$

- Primo punto
- Secondo punto con $e^x$

| Funzione | Limite per $x \\to 0$ |
| --- | --- |
| $\\sin x / x$ | $1$ |
`;

  const parsed = convertPlainTextToAst(sample);
  assert.equal(parsed.title, "Analisi I");
  assert.ok(parsed.blocks.some((b) => b.type === "callout" && b.variant === "theorem"));
  assert.ok(parsed.blocks.some((b) => b.type === "math"));
  assert.ok(parsed.blocks.some((b) => b.type === "list"));
  assert.ok(parsed.blocks.some((b) => b.type === "table"));
});

test("preprocessNoteImage and cropFigureRegion process a synthetic notebook PNG via Sharp", async () => {
  const rawPng = await generateSyntheticNotebookPng();
  const processed = await preprocessNoteImage(rawPng, { highContrastScan: true });
  assert.equal(processed.mimeType, "image/png");
  assert.ok(processed.width > 0 && processed.height > 0);

  const cropped = await cropFigureRegion(processed.enhancedBuffer, [450, 550, 950, 950]);
  assert.ok(cropped.enhancedBuffer.length > 500);
  assert.ok(cropped.width < processed.width);
});

test("Full end-to-end: synthetic note image -> pipeline -> AST -> LaTeX -> Tectonic PDF with embedded PNG", async () => {
  const rawPng = await generateSyntheticNotebookPng();
  const res = await convertUploadedFilesToDocument(
    [{ filename: "appunti_lezione_1.png", mimeType: "image/png", buffer: rawPng }],
    { documentId: "e2e-img-1", templateId: "appunti-rapidi", courseTag: "Analisi I" }
  );

  assert.equal(res.document.blocks.length >= 3, true);
  assert.equal(res.assetBuffers.length, 1);

  const generated = generateLatexSource(res.document);
  const compiled = await compileLatexToPdf({
    tex: generated.tex,
    assets: res.assetBuffers.map((a) => ({ filename: a.asset.filename, buffer: a.buffer })),
    offline: true,
    timeoutMs: 45000,
  });

  assert.equal(compiled.success, true, compiled.errorMessage ?? compiled.logs);
  assert.ok(compiled.pdfBuffer && compiled.pdfBuffer.subarray(0, 4).toString() === "%PDF");
});

test("Demo sample builds and compiles cleanly", async () => {
  const doc = buildDemoNoteDocument("analisi-2-polimi", "demo-analisi-2");
  const { tex } = generateLatexSource(doc);
  const compiled = await compileLatexToPdf({ tex, offline: true, timeoutMs: 45000 });
  assert.equal(compiled.success, true, compiled.errorMessage ?? compiled.logs);
});
