import test from "node:test";
import assert from "node:assert/strict";
import {
  NoteDocumentSchema,
  canConvertPages,
  consumeCredits,
  createDefaultBillingState,
  generateDocsitySeoSuggestions,
} from "./index.ts";

test("NoteDocumentSchema validates a complete structured AST document", () => {
  const parsed = NoteDocumentSchema.parse({
    id: "doc-1",
    title: "Analisi Matematica II",
    courseTag: "Analisi II",
    templateId: "dispensa-universitaria",
    watermark: false,
    docsity: {
      enabled: true,
      university: "Politecnico di Milano",
      degreeCourse: "Ingegneria Informatica",
      subject: "Analisi Matematica II",
      professor: "Rossi",
      academicYear: "2025/2026",
      author: "Marco Bianchi",
      includeToc: true,
    },
    blocks: [
      { id: "b1", type: "heading", level: 1, text: "Integrali Multipli" },
      {
        id: "b2",
        type: "callout",
        variant: "theorem",
        title: "Teorema di Fubini",
        body: "Sia $f$ continua su $R = [a,b] \\times [c,d]$.",
      },
      {
        id: "b3",
        type: "math",
        latex: "\\iint_R f(x,y)\\,dx\\,dy = \\int_a^b \\left(\\int_c^d f(x,y)\\,dy\\right)dx",
      },
    ],
    assets: [],
    sourceType: "demo",
    pageCount: 2,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  assert.equal(parsed.blocks.length, 3);
  const seo = generateDocsitySeoSuggestions(parsed);
  assert.match(seo.title, /Analisi Matematica II/);
  assert.match(seo.description, /Integrali Multipli/);
});

test("Billing credits deduct monthly allowance before bonus credits", () => {
  let state = createDefaultBillingState();
  state.monthlyCreditsLimit = 10;
  state.monthlyCreditsUsed = 8;
  state.bonusCredits = 5;

  assert.equal(canConvertPages(state, 7), true);
  assert.equal(canConvertPages(state, 8), false);

  state = consumeCredits(state, 4);
  assert.equal(state.monthlyCreditsUsed, 10);
  assert.equal(state.bonusCredits, 3);
});
