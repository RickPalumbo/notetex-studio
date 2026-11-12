import type { NoteDocument } from "@notetex/shared-ast";
import sharp from "sharp";

export interface DemoSampleMeta {
  id: string;
  label: string;
  course: string;
  university: string;
  pages: number;
  previewSummary: string;
}

export const DEMO_SAMPLES_CATALOG: DemoSampleMeta[] = [
  {
    id: "analisi-2-polimi",
    label: "Appunti Analisi II — Integrali Multipli & Stokes",
    course: "Analisi Matematica II",
    university: "Politecnico di Milano",
    pages: 4,
    previewSummary: "Teorema di Fubini, cambio di variabili polari, grafico TikZ e tabella Jacobiani.",
  },
  {
    id: "fisica-2-elettromagnetismo",
    label: "Lavagna Fisica II — Equazioni di Maxwell",
    course: "Fisica Generale II",
    university: "Università di Bologna",
    pages: 3,
    previewSummary: "Legge di Gauss, Faraday-Lenz, forma differenziale/integrale e note sulle onde EM.",
  },
  {
    id: "microeconomia-bocconi",
    label: "Slide + Appunti Microeconomia — Teoria del Consumatore",
    course: "Microeconomia",
    university: "Università Commerciale Luigi Bocconi",
    pages: 3,
    previewSummary: "Vincolo di bilancio, SMS, funzioni di utilità Cobb-Douglas e tabella elasticità.",
  },
];

export function buildDemoNoteDocument(sampleId: string, newDocId: string): NoteDocument {
  const now = new Date().toISOString();

  if (sampleId === "fisica-2-elettromagnetismo") {
    return {
      id: newDocId,
      title: "Equazioni di Maxwell ed Elettromagnetismo",
      courseTag: "Fisica Generale II",
      templateId: "dispensa-universitaria",
      watermark: false,
      docsity: {
        enabled: true,
        university: "Alma Mater Studiorum - Università di Bologna",
        degreeCourse: "Ingegneria Elettronica e Telecomunicazioni",
        subject: "Fisica Generale II",
        professor: "Prof.ssa E. Conti",
        academicYear: "2025/2026",
        author: "Luca Ferretti",
        subtitle: "Dalla legge di Gauss alle onde elettromagnetiche nel vuoto",
        includeToc: true,
      },
      blocks: [
        { id: "f-h1", type: "heading", level: 1, text: "Le Quattro Equazioni di Maxwell", confidence: 0.99 },
        {
          id: "f-p1",
          type: "paragraph",
          text: "Le equazioni di Maxwell unificano elettricità e magnetismo descrivendo come i campi $\\vec{E}$ e $\\vec{B}$ vengono generati da cariche, correnti e dalla loro reciproca variazione temporale.",
          confidence: 0.97,
        },
        {
          id: "f-c1",
          type: "callout",
          variant: "definition",
          title: "Legge di Faraday-Neumann-Lenz",
          body: "La forza elettromotrice indotta in un circuito chiuso è pari all'opposto della derivata temporale del flusso magnetico concatentato: $$\\mathcal{E} = -\\frac{d\\Phi_B}{dt} = \\oint_{\\partial\\Sigma} \\vec{E}\\cdot d\\vec{l}$$",
          confidence: 0.94,
        },
        {
          id: "f-t1",
          type: "table",
          caption: "Forma locale (differenziale) delle equazioni di Maxwell nel vuoto",
          headers: ["Equazione", "Forma Differenziale", "Significato Fisico"],
          rows: [
            ["Gauss Elettrico", "$\\nabla \\cdot \\vec{E} = \\frac{\\rho}{\\varepsilon_0}$", "Sorgenti di $\\vec{E}$ sono le cariche"],
            ["Gauss Magnetico", "$\\nabla \\cdot \\vec{B} = 0$", "Assenza di monopoli magnetici"],
            ["Faraday-Lenz", "$\\nabla \\times \\vec{E} = -\\frac{\\partial \\vec{B}}{\\partial t}$", "Campo $\\vec{B}$ variabile induce $\\vec{E}$"],
            ["Ampère-Maxwell", "$\\nabla \\times \\vec{B} = \\mu_0\\vec{J} + \\mu_0\\varepsilon_0\\frac{\\partial \\vec{E}}{\\partial t}$", "Correnti e $\\vec{E}$ variabile generano $\\vec{B}$"],
          ],
          confidence: 0.96,
        },
        {
          id: "f-h2",
          type: "heading",
          level: 2,
          text: "Velocità di propagazione nel vuoto",
          confidence: 0.98,
        },
        {
          id: "f-m1",
          type: "math",
          latex: "c = \\frac{1}{\\sqrt{\\mu_0 \\varepsilon_0}} \\approx 2.998 \\times 10^8\\,\\text{m/s}",
          caption: "Equazione delle onde elettromagnetiche nel vuoto",
          confidence: 0.99,
        },
      ],
      assets: [],
      sourceType: "demo",
      pageCount: 3,
      ocrEngine: "gemini-3.8-flash",
      createdAt: now,
      updatedAt: now,
    };
  }

  if (sampleId === "microeconomia-bocconi") {
    return {
      id: newDocId,
      title: "Teoria del Consumatore ed Elasticità",
      courseTag: "Microeconomia",
      templateId: "appunti-rapidi",
      watermark: false,
      docsity: {
        enabled: true,
        university: "Università Commerciale Luigi Bocconi",
        degreeCourse: "Economia e Management (CLEAM)",
        subject: "Microeconomia",
        professor: "Prof. M. Rinaldi",
        academicYear: "2025/2026",
        author: "Chiara De Santis",
        subtitle: "Preferenze, vincolo di bilancio e scelta ottima",
        includeToc: true,
      },
      blocks: [
        { id: "m-h1", type: "heading", level: 1, text: "Vincolo di Bilancio e Scelta Ottima", confidence: 0.98 },
        {
          id: "m-c1",
          type: "callout",
          variant: "definition",
          title: "Saggio Marginale di Sostituzione (SMS)",
          body: "Il **Saggio Marginale di Sostituzione** misura a quante unità del bene $y$ il consumatore è disposto a rinunciare per ottenere un'unità aggiuntiva del bene $x$ mantenendo costante l'utilità: $$SMS_{x,y} = \\frac{MU_x}{MU_y} = \\left|\\frac{dy}{dx}\\right|_{\\bar{U}}$$",
          confidence: 0.96,
        },
        {
          id: "m-c2",
          type: "callout",
          variant: "example",
          title: "Ottimo con Utilità Cobb-Douglas",
          body: "Data $U(x,y) = x^\\alpha y^\\beta$ e reddito $R = p_x x + p_y y$, le domande marshalliane risultano $x^* = \\frac{\\alpha}{\\alpha+\\beta}\\frac{R}{p_x}$ e $y^* = \\frac{\\beta}{\\alpha+\\beta}\\frac{R}{p_y}$.",
          confidence: 0.93,
        },
        {
          id: "m-tk1",
          type: "tikz",
          validated: true,
          caption: "Equilibrio del consumatore: tangenza tra retta di bilancio e curva di indifferenza",
          code: "\\begin{tikzpicture}[scale=0.95]\n\\draw[->] (0,0) -- (4.2,0) node[right] {$x$};\n\\draw[->] (0,0) -- (0,3.6) node[above] {$y$};\n\\draw[thick,teal] (0,2.8) -- (3.5,0);\n\\draw[thick,blue] (0.7,3.1) .. controls (1.3,1.5) and (2.2,0.9) .. (3.7,0.6);\n\\filldraw[red] (1.62,1.50) circle (2pt) node[above right] {$(x^*, y^*)$};\n\\draw[dashed,gray] (1.62,0) -- (1.62,1.50) -- (0,1.50);\n\\end{tikzpicture}",
          confidence: 0.9,
        },
        {
          id: "m-l1",
          type: "list",
          ordered: false,
          items: [
            "Se $\\varepsilon_{D,p} < -1$ la domanda è **elastica** rispetto al prezzo.",
            "Se $\\varepsilon_{D,p} = -1$ la spesa totale è massima.",
            "Per i beni di Giffen la curva di domanda ha pendenza positiva.",
          ],
          confidence: 0.97,
        },
      ],
      assets: [],
      sourceType: "demo",
      pageCount: 3,
      ocrEngine: "gemini-3.8-flash",
      createdAt: now,
      updatedAt: now,
    };
  }

  // Default: Analisi Matematica II (Politecnico di Milano)
  return {
    id: newDocId,
    title: "Analisi Matematica II — Integrali Multipli e Teoremi Vettoriali",
    courseTag: "Analisi Matematica II",
    templateId: "dispensa-universitaria",
    watermark: false,
    docsity: {
      enabled: true,
      university: "Politecnico di Milano",
      degreeCourse: "Ingegneria Informatica",
      subject: "Analisi Matematica II",
      professor: "Prof. A. Bianchi",
      academicYear: "2025/2026",
      author: "Matteo Rossi",
      subtitle: "Appunti completi di lezione con dimostrazioni ed esempi svolti",
      includeToc: true,
    },
    blocks: [
      { id: "a-h1", type: "heading", level: 1, text: "Integrali Doppi su Domini Normali", confidence: 0.99 },
      {
        id: "a-p1",
        type: "paragraph",
        text: "Un dominio piano $D \\subset \\mathbb{R}^2$ si dice **normale rispetto all'asse $x$** se è esprimibile come $D = \\{(x,y) : a \\le x \\le b,\\; g_1(x) \\le y \\le g_2(x)\\}$ con $g_1, g_2$ continue su $[a,b]$.",
        confidence: 0.98,
      },
      {
        id: "a-c1",
        type: "callout",
        variant: "theorem",
        title: "Formula di Riduzione (Fubini-Tonelli)",
        body: "Se $f$ è continua su un dominio $x$-semplice $D$, allora vale la riduzione agli integrali iterati: $$\\iint_D f(x,y)\\,dx\\,dy = \\int_a^b \\left(\\int_{g_1(x)}^{g_2(x)} f(x,y)\\,dy\\right)dx$$",
        confidence: 0.97,
      },
      {
        id: "a-c2",
        type: "callout",
        variant: "note",
        title: "Attenzione al Cambio di Variabili",
        body: "Passando da $(x,y)$ a $(u,v) = \\Phi^{-1}(x,y)$, ricordarsi sempre di moltiplicare l'integranda per il valore assoluto del determinante della matrice **Jacobiana**: $|\\det J_\\Phi(u,v)|$.",
        confidence: 0.74, // Intentional <0.78 demo indicator to showcase low-confidence OCR highlight!
      },
      {
        id: "a-t1",
        type: "table",
        caption: "Cambi di coordinate più frequenti nei temi d'esame",
        headers: ["Coordinate", "Trasformazione", "Elemento di Volume / Area"],
        rows: [
          ["Polari (2D)", "$x = \\rho\\cos\\theta,\\; y = \\rho\\sin\\theta$", "$dx\\,dy = \\rho\\,d\\rho\\,d\\theta$"],
          ["Cilindriche (3D)", "$x = \\rho\\cos\\theta,\\; y = \\rho\\sin\\theta,\\; z=z$", "$dx\\,dy\\,dz = \\rho\\,d\\rho\\,d\\theta\\,dz$"],
          ["Sferiche (3D)", "$x = r\\sin\\varphi\\cos\\theta,\\; y = r\\sin\\varphi\\sin\\theta,\\; z = r\\cos\\varphi$", "$dV = r^2\\sin\\varphi\\,dr\\,d\\varphi\\,d\\theta$"],
        ],
        confidence: 0.96,
      },
      {
        id: "a-tk1",
        type: "tikz",
        validated: true,
        caption: "Esempio di dominio normale tra le curve $y = x^2$ e $y = \\sqrt{x}$",
        code: "\\begin{tikzpicture}[scale=1.1]\n\\draw[->] (-0.2,0) -- (2.2,0) node[right] {$x$};\n\\draw[->] (0,-0.2) -- (0,2.0) node[above] {$y$};\n\\fill[blue!12] plot[domain=0:1,samples=40] (\\x,{\\x*\\x}) -- plot[domain=1:0,samples=40] (\\x,{sqrt(\\x)}) -- cycle;\n\\draw[thick,blue] plot[domain=0:1.25,samples=50] (\\x,{\\x*\\x}) node[right] {$y=x^2$};\n\\draw[thick,teal] plot[domain=0:1.35,samples=50] (\\x,{sqrt(\\x)}) node[right] {$y=\\sqrt{x}$};\n\\node[below] at (1,0) {$1$};\n\\draw[dashed] (1,0) -- (1,1);\n\\end{tikzpicture}",
        confidence: 0.92,
      },
      {
        id: "a-h2",
        type: "heading",
        level: 2,
        text: "Teorema della Divergenza e di Stokes",
        confidence: 0.98,
      },
      {
        id: "a-m1",
        type: "math",
        latex: "\\iiint_\\Omega (\\nabla \\cdot \\vec{F})\\,dV = \\iint_{\\partial\\Omega} \\vec{F} \\cdot \\hat{n}\\,dS",
        caption: "Teorema della Divergenza (Gauss-Ostrogradskij)",
        confidence: 0.99,
      },
    ],
    assets: [],
    sourceType: "demo",
    pageCount: 4,
    ocrEngine: "gemini-3.8-flash",
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Generates a realistic synthetic handwritten-style PNG test image (for offline/test verification of Sharp preprocessing).
 */
export async function generateSyntheticNotebookPng(): Promise<Buffer> {
  const svg = `<svg width="900" height="520" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="#f8f6ee"/>
    <g stroke="#d7e3ef" stroke-width="1">
      <line x1="0" y1="80" x2="900" y2="80"/>
      <line x1="0" y1="140" x2="900" y2="140"/>
      <line x1="0" y1="200" x2="900" y2="200"/>
      <line x1="0" y1="260" x2="900" y2="260"/>
      <line x1="0" y1="320" x2="900" y2="320"/>
      <line x1="0" y1="380" x2="900" y2="380"/>
    </g>
    <text x="48" y="65" font-size="28" font-family="Georgia" fill="#1e293b">Teorema Fondamentale del Calcolo</text>
    <text x="48" y="130" font-size="22" font-family="Georgia" fill="#334155">Sia f continua in [a, b]. Allora F'(x) = f(x).</text>
    <text x="120" y="210" font-size="26" font-family="Georgia" fill="#1d4ed8">Integrale(a..b) f(x) dx = F(b) - F(a)</text>
    <g transform="translate(520,250)">
      <line x1="20" y1="160" x2="260" y2="160" stroke="#0f172a" stroke-width="2.5"/>
      <line x1="40" y1="180" x2="40" y2="20" stroke="#0f172a" stroke-width="2.5"/>
      <path d="M 50 140 Q 140 40 230 90" fill="none" stroke="#2563eb" stroke-width="3"/>
    </g>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
