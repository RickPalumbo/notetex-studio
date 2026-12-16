import test from "node:test";
import assert from "node:assert/strict";
import type { NoteDocument, TemplateId } from "@notetex/shared-ast";
import {
  compileLatexToPdf,
  generateLatexSource,
  richTextToLatex,
  sanitizeLatexFragment,
  validateTikzSnippet,
} from "../dist/index.js";

function makeSampleDoc(templateId: TemplateId, docsityEnabled = false): NoteDocument {
  const now = new Date().toISOString();
  return {
    id: `sample-${templateId}`,
    title: "Analisi Matematica II: Integrali & Serie",
    courseTag: "Analisi Matematica II",
    templateId,
    watermark: false,
    docsity: {
      enabled: docsityEnabled,
      university: "Politecnico di Milano",
      degreeCourse: "Ingegneria Informatica",
      subject: "Analisi Matematica II",
      professor: "Prof. L. Verdi",
      academicYear: "2025/2026",
      author: "Giulia Neri",
      subtitle: "Teoremi fondamentali, dimostrazioni ed esempi d'esame",
      includeToc: true,
    },
    blocks: [
      { id: "h1", type: "heading", level: 1, text: "Integrali Multipli & Teoremi" },
      {
        id: "p1",
        type: "paragraph",
        text: "In questa sezione studiamo l'**integrabilità** di $f(x,y)$ con il 100% di rigore su domini $D \\subset \\mathbb{R}^2$.",
      },
      {
        id: "c1",
        type: "callout",
        variant: "theorem",
        title: "Teorema di Fubini",
        body: "Sia $f: [a,b]\\times[c,d] \\to \\mathbb{R}$ continua. L'integrale doppio coincide con gli integrali iterati: $$\\iint_R f(x,y)\\,dx\\,dy = \\int_a^b \\left(\\int_c^d f(x,y)\\,dy\\right)dx$$",
      },
      {
        id: "t1",
        type: "table",
        caption: "Confronto tra coordinate cartesiane e polari",
        headers: ["Sistema", "Trasformazione", "Jacobiano"],
        rows: [
          ["Cartesiano", "$(x,y)$", "$1$"],
          ["Polare", "$(\\rho\\cos\\theta, \\rho\\sin\\theta)$", "$\\rho$"],
        ],
      },
      {
        id: "tk1",
        type: "tikz",
        caption: "Dominio di integrazione parabolico",
        validated: true,
        code: "\\begin{tikzpicture}[scale=0.9]\n\\draw[->] (-0.3,0) -- (2.4,0) node[right] {$x$};\n\\draw[->] (0,-0.3) -- (0,2.2) node[above] {$y$};\n\\draw[thick,blue] (0,0) parabola (1.8,1.7);\n\\end{tikzpicture}",
      },
      {
        id: "l1",
        type: "list",
        ordered: true,
        items: [
          "Verificare la continuità su $D$",
          "Scegliere l'ordine di integrazione più semplice",
        ],
      },
    ],
    assets: [],
    sourceType: "demo",
    pageCount: 2,
    createdAt: now,
    updatedAt: now,
  };
}

test("richTextToLatex escapes special characters outside math and keeps formulas intact", () => {
  const out = richTextToLatex("Costo 50% con **nota** e formula $x_1^2 + y_2$!");
  assert.match(out, /50\\%/);
  assert.match(out, /\\textbf\{nota\}/);
  assert.match(out, /\$x_1\^2 \+ y_2\$/);
});

test("sanitizeLatexFragment blocks dangerous TeX primitives", () => {
  const cleaned = sanitizeLatexFragment("\\immediate\\write18{rm -rf /} \\input{/etc/passwd}");
  assert.equal(cleaned.includes("\\write18"), false);
  assert.equal(cleaned.includes("\\input"), false);
});

test("generateLatexSource formats table headers with \\textbf without escaping the command", () => {
  const doc = makeSampleDoc("dispensa-universitaria", false);
  const generated = generateLatexSource(doc);
  assert.match(generated.tex, /\\textbf\{Sistema\} & \\textbf\{Trasformazione\} & \\textbf\{Jacobiano\}/);
  assert.equal(generated.tex.includes("\\textbackslash{}textbf"), false);
});

test("generateLatexSource + compileLatexToPdf compiles all 3 templates cleanly with Tectonic", async () => {
  const configs: Array<{ template: TemplateId; docsity: boolean }> = [
    { template: "dispensa-universitaria", docsity: true },
    { template: "appunti-rapidi", docsity: false },
    { template: "formulario", docsity: true },
  ];

  for (const cfg of configs) {
    const doc = makeSampleDoc(cfg.template, cfg.docsity);
    const generated = generateLatexSource(doc);
    assert.ok(generated.tex.includes("\\begin{document}"));

    const compiled = await compileLatexToPdf({
      tex: generated.tex,
      timeoutMs: 120000,
    });

    assert.equal(
      compiled.success,
      true,
      `Compilazione fallita per ${cfg.template}: ${compiled.errorMessage}\n${compiled.logs}`
    );
    assert.ok(compiled.pdfBuffer && compiled.pdfBuffer.subarray(0, 4).toString() === "%PDF");
  }
});

test("validateTikzSnippet catches invalid TikZ and passes valid TikZ", async () => {
  const valid = await validateTikzSnippet(
    "\\begin{tikzpicture}\\draw (0,0) -- (1,1);\\end{tikzpicture}"
  );
  assert.equal(valid.valid, true);

  const invalid = await validateTikzSnippet(
    "\\begin{tikzpicture}\\undefinedtikzmacro{foo}\\end{tikzpicture}"
  );
  assert.equal(invalid.valid, false);
});
