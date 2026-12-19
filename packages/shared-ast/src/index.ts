import { z } from "zod";

export const TemplateIdSchema = z.enum([
  "appunti-rapidi",
  "dispensa-universitaria",
  "formulario",
]);
export type TemplateId = z.infer<typeof TemplateIdSchema>;

export const CalloutVariantSchema = z.enum([
  "theorem",
  "definition",
  "proof",
  "example",
  "note",
  "warning",
]);
export type CalloutVariant = z.infer<typeof CalloutVariantSchema>;

const BaseBlockFields = {
  id: z.string().min(1),
  confidence: z.number().min(0).max(1).optional(),
};

export const HeadingBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("heading"),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  text: z.string(),
});

export const ParagraphBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("paragraph"),
  text: z.string(),
});

export const MathBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("math"),
  latex: z.string(),
  caption: z.string().optional(),
  label: z.string().optional(),
});

export const CalloutBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("callout"),
  variant: CalloutVariantSchema,
  title: z.string(),
  body: z.string(),
});

export const ListBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("list"),
  ordered: z.boolean(),
  items: z.array(z.string()),
});

export const TableBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("table"),
  caption: z.string().optional(),
  headers: z.array(z.string()),
  rows: z.array(z.array(z.string())),
});

export const TikzBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("tikz"),
  code: z.string(),
  caption: z.string().optional(),
  fallbackAssetId: z.string().optional(),
  validated: z.boolean().optional(),
});

export const FigureBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("figure"),
  assetId: z.string(),
  caption: z.string().optional(),
  widthRatio: z.number().min(0.2).max(1).optional(),
});

export const CodeBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("code"),
  language: z.string().optional(),
  code: z.string(),
  caption: z.string().optional(),
});

export const DocumentBlockSchema = z.discriminatedUnion("type", [
  HeadingBlockSchema,
  ParagraphBlockSchema,
  MathBlockSchema,
  CalloutBlockSchema,
  ListBlockSchema,
  TableBlockSchema,
  TikzBlockSchema,
  FigureBlockSchema,
  CodeBlockSchema,
]);
export type DocumentBlock = z.infer<typeof DocumentBlockSchema>;

export const DocumentAssetSchema = z.object({
  id: z.string().min(1),
  filename: z.string().min(1),
  mimeType: z.string().min(1),
  kind: z.enum(["source-page", "figure-crop"]),
  localPath: z.string().optional(),
  dataUrl: z.string().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});
export type DocumentAsset = z.infer<typeof DocumentAssetSchema>;

export const DocsityMetadataSchema = z.object({
  enabled: z.boolean().default(false),
  university: z.string().default(""),
  degreeCourse: z.string().default(""),
  subject: z.string().default(""),
  professor: z.string().default(""),
  academicYear: z.string().default("2025/2026"),
  author: z.string().default(""),
  subtitle: z.string().optional(),
  includeToc: z.boolean().default(true),
  generatedSeoTitle: z.string().optional(),
  generatedSeoDescription: z.string().optional(),
  generatedTags: z.array(z.string()).optional(),
});
export type DocsityMetadata = z.infer<typeof DocsityMetadataSchema>;

export const NoteDocumentSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  courseTag: z.string().default("Generale"),
  templateId: TemplateIdSchema.default("dispensa-universitaria"),
  watermark: z.boolean().default(false),
  docsity: DocsityMetadataSchema.default({
    enabled: false,
    university: "",
    degreeCourse: "",
    subject: "",
    professor: "",
    academicYear: "2025/2026",
    author: "",
    includeToc: true,
  }),
  blocks: z.array(DocumentBlockSchema),
  assets: z.array(DocumentAssetSchema).default([]),
  sourceType: z.enum(["image", "pdf", "docx", "demo", "manual"]).default("manual"),
  pageCount: z.number().int().min(1).default(1),
  ocrEngine: z
    .enum([
      "gemini-3.8-flash",
      "docx-parser",
      "local-fallback",
      "manual",
      "agent-vision",
      "agensi-tool",
      "external-ocr",
    ])
    .optional(),
  lastCompiledAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type NoteDocument = z.infer<typeof NoteDocumentSchema>;

export const PlanTierSchema = z.enum(["free", "student_pro"]);
export type PlanTier = z.infer<typeof PlanTierSchema>;

export const BillingStateSchema = z.object({
  plan: PlanTierSchema,
  monthlyCreditsLimit: z.number().int().nonnegative(),
  monthlyCreditsUsed: z.number().int().nonnegative(),
  bonusCredits: z.number().int().nonnegative(),
  examPacksPurchased: z.number().int().nonnegative(),
  unlockedDocsityExports: z.boolean(),
  updatedAt: z.string(),
});
export type BillingState = z.infer<typeof BillingStateSchema>;

export interface TemplateDefinition {
  id: TemplateId;
  name: string;
  tagline: string;
  description: string;
  badge: string;
  accentHex: string;
  supportsTwoColumn: boolean;
  isProRecommended: boolean;
}

export const TEMPLATE_DEFINITIONS: Record<TemplateId, TemplateDefinition> = {
  "appunti-rapidi": {
    id: "appunti-rapidi",
    name: "Appunti Rapidi",
    tagline: "Pulito, moderno e veloce per il ripasso quotidiano",
    description:
      "Tipografia lineare sans-serif, box essenziali e margini equilibrati. Ideale per riordinare le lezioni della settimana.",
    badge: "Free & Pro",
    accentHex: "#0f766e",
    supportsTwoColumn: false,
    isProRecommended: false,
  },
  "dispensa-universitaria": {
    id: "dispensa-universitaria",
    name: "Dispensa Universitaria",
    tagline: "Qualità editoriale da manuale accademico, pronta per Docsity",
    description:
      "Font graziato Pagella, box numerati per Teoremi/Definizioni/Dimostrazioni, testatine con nome corso e frontespizio accademico.",
    badge: "Docsity-Ready",
    accentHex: "#1d4ed8",
    supportsTwoColumn: false,
    isProRecommended: true,
  },
  formulario: {
    id: "formulario",
    name: "Formulario Esame",
    tagline: "Layout compatto a 2 colonne ad alta densità di formule",
    description:
      "Ottimizzato per condensare teoremi, equazioni chiave e schemi in poche pagine stampabili prima dell'esame.",
    badge: "2 Colonne",
    accentHex: "#7c3aed",
    supportsTwoColumn: true,
    isProRecommended: true,
  },
};

export const CALLOUT_LABELS: Record<CalloutVariant, { label: string; colorHex: string }> = {
  theorem: { label: "Teorema", colorHex: "#1d4ed8" },
  definition: { label: "Definizione", colorHex: "#0f766e" },
  proof: { label: "Dimostrazione", colorHex: "#475569" },
  example: { label: "Esempio", colorHex: "#b45309" },
  note: { label: "Nota", colorHex: "#6d28d9" },
  warning: { label: "Attenzione", colorHex: "#be123c" },
};

export interface PricingTierInfo {
  id: "free" | "student_pro" | "exam_pack_100" | "exam_pack_300";
  name: string;
  priceLabel: string;
  periodLabel: string;
  creditsIncluded: string;
  highlight?: boolean;
  features: string[];
}

export const PRICING_CATALOG: PricingTierInfo[] = [
  {
    id: "free",
    name: "Free",
    priceLabel: "€0",
    periodLabel: "per sempre",
    creditsIncluded: "10 pagine / mese",
    features: [
      "Conversione AI foto, PDF e DOCX",
      "Editor visuale a blocchi + MathLive",
      "Template Appunti Rapidi",
      "Download PDF completo (con footer discreto)",
    ],
  },
  {
    id: "student_pro",
    name: "Student Pro",
    priceLabel: "€7,99",
    periodLabel: "al mese (o €59,99/anno)",
    creditsIncluded: "250 pagine / mese",
    highlight: true,
    features: [
      "Tutti i template: Dispensa Universitaria & Formulario",
      "Kit Docsity-Ready completo (frontespizio + indice + SEO)",
      "Export codice sorgente .tex + pacchetto .zip",
      "Nessun watermark e priorità di compilazione",
    ],
  },
  {
    id: "exam_pack_100",
    name: "Exam Pack 100",
    priceLabel: "€4,99",
    periodLabel: "una tantum",
    creditsIncluded: "+100 pagine senza scadenza",
    features: [
      "Ideale sotto sessione d'esame senza abbonamento",
      "Sblocca export .tex e Kit Docsity-Ready",
      "Crediti cumulabili che non scadono mai",
    ],
  },
  {
    id: "exam_pack_300",
    name: "Exam Pack 300",
    priceLabel: "€9,99",
    periodLabel: "una tantum",
    creditsIncluded: "+300 pagine senza scadenza",
    features: [
      "Massima convenienza per intere dispense del semestre",
      "Sblocca export .tex e Kit Docsity-Ready",
      "Crediti cumulabili che non scadono mai",
    ],
  },
];

export function getRemainingMonthlyCredits(billing: BillingState): number {
  return Math.max(0, billing.monthlyCreditsLimit - billing.monthlyCreditsUsed);
}

export function getTotalAvailableCredits(billing: BillingState): number {
  return getRemainingMonthlyCredits(billing) + billing.bonusCredits;
}

export function canConvertPages(billing: BillingState, pages: number): boolean {
  return getTotalAvailableCredits(billing) >= Math.max(1, pages);
}

export function consumeCredits(billing: BillingState, pages: number): BillingState {
  const cost = Math.max(1, pages);
  if (!canConvertPages(billing, cost)) {
    throw new Error(
      `Crediti insufficienti: richiesti ${cost}, disponibili ${getTotalAvailableCredits(billing)}.`
    );
  }
  const monthlyRemaining = getRemainingMonthlyCredits(billing);
  const usedFromMonthly = Math.min(monthlyRemaining, cost);
  const usedFromBonus = cost - usedFromMonthly;

  return {
    ...billing,
    monthlyCreditsUsed: billing.monthlyCreditsUsed + usedFromMonthly,
    bonusCredits: billing.bonusCredits - usedFromBonus,
    updatedAt: new Date().toISOString(),
  };
}

export function canExportTex(billing: BillingState): boolean {
  return billing.plan === "student_pro" || billing.unlockedDocsityExports;
}

export function canUseDocsityKit(billing: BillingState): boolean {
  return billing.plan === "student_pro" || billing.unlockedDocsityExports;
}

export function generateDocsitySeoSuggestions(doc: NoteDocument): {
  title: string;
  description: string;
  tags: string[];
} {
  const subject = doc.docsity.subject.trim() || doc.courseTag || doc.title;
  const university = doc.docsity.university.trim();
  const prof = doc.docsity.professor.trim();
  const headings = doc.blocks
    .filter((b): b is Extract<DocumentBlock, { type: "heading" }> => b.type === "heading")
    .slice(0, 6)
    .map((h) => h.text.trim())
    .filter(Boolean);

  const titleParts = [
    `Dispensa completa di ${subject}`,
    university ? `- ${university}` : "",
    prof ? `(Prof. ${prof})` : "",
  ].filter(Boolean);

  const topicsSummary =
    headings.length > 0
      ? `Argomenti principali trattati: ${headings.join(", ")}.`
      : "Appunti completi di teoria, formule ed esempi svolti.";

  const description = [
    `Appunti completi e impaginati in qualità editoriale LaTeX per l'esame di ${subject}${university ? ` (${university})` : ""}${prof ? `, corso del Prof. ${prof}` : ""}.`,
    topicsSummary,
    "Documento comprensivo di indice navigabile, box evidenziati per teoremi, definizioni e dimostrazioni, formule matematiche nitide ed esempi pratici.",
  ].join(" ");

  const rawTags = [
    subject,
    doc.courseTag,
    university,
    doc.docsity.degreeCourse,
    "dispensa",
    "appunti universitari",
    "teoremi e formule",
  ]
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  return {
    title: titleParts.join(" ").slice(0, 110),
    description,
    tags: Array.from(new Set(rawTags)).slice(0, 8),
  };
}

export function createDefaultBillingState(): BillingState {
  return {
    plan: "free",
    monthlyCreditsLimit: 10,
    monthlyCreditsUsed: 0,
    bonusCredits: 5, // 5 crediti di benvenuto per provare subito il flusso completo
    examPacksPurchased: 0,
    unlockedDocsityExports: true, // In ambiente locale consente di testare subito il Kit Docsity-Ready; su Stripe/prod parte da false per Free
    updatedAt: new Date().toISOString(),
  };
}
