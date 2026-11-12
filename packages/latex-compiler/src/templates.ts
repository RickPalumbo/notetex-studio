import {
  CALLOUT_LABELS,
  type CalloutVariant,
  type DocsityMetadata,
  type TemplateId,
} from "@notetex/shared-ast";
import { escapePlainLatex } from "./escape.js";

export interface TemplateBuilderContext {
  title: string;
  courseTag: string;
  templateId: TemplateId;
  watermark: boolean;
  docsity: DocsityMetadata;
}

function buildFontSetup(scaleFactor = 1): string {
  const scaleOpt = scaleFactor === 1 ? "" : `\n  Scale=${scaleFactor.toFixed(2)},`;
  const mathScaleOpt = scaleFactor === 1 ? "" : `[Scale=${scaleFactor.toFixed(2)}]`;
  return String.raw`\usepackage{fontspec}
\usepackage{unicode-math}
\setmainfont{texgyrepagella-regular.otf}[${scaleOpt}
  BoldFont=texgyrepagella-bold.otf,
  ItalicFont=texgyrepagella-italic.otf,
  BoldItalicFont=texgyrepagella-bolditalic.otf
]
\setsansfont{texgyreheros-regular.otf}[${scaleOpt}
  BoldFont=texgyreheros-bold.otf,
  ItalicFont=texgyreheros-italic.otf,
  BoldItalicFont=texgyreheros-bolditalic.otf
]
\setmonofont{texgyreheros-regular.otf}[
  Scale=${(scaleFactor * 0.92).toFixed(2)},
  BoldFont=texgyreheros-bold.otf
]
\setmathfont{texgyrepagella-math.otf}${mathScaleOpt}`;
}

function buildPalette(templateId: TemplateId): string {
  switch (templateId) {
    case "appunti-rapidi":
      return String.raw`\definecolor{ntPrimary}{HTML}{0F766E}
\definecolor{ntPrimarySoft}{HTML}{F0FDFA}
\definecolor{ntSecondary}{HTML}{1E293B}
\definecolor{ntMuted}{HTML}{64748B}`;
    case "formulario":
      return String.raw`\definecolor{ntPrimary}{HTML}{6D28D9}
\definecolor{ntPrimarySoft}{HTML}{F5F3FF}
\definecolor{ntSecondary}{HTML}{1E1B4B}
\definecolor{ntMuted}{HTML}{64748B}`;
    case "dispensa-universitaria":
    default:
      return String.raw`\definecolor{ntPrimary}{HTML}{1D4ED8}
\definecolor{ntPrimarySoft}{HTML}{EFF6FF}
\definecolor{ntSecondary}{HTML}{0F172A}
\definecolor{ntMuted}{HTML}{475569}`;
  }
}

function buildCalloutEnvironments(compact: boolean): string {
  const padding = compact
    ? "left=5pt,right=5pt,top=3pt,bottom=3pt,boxsep=2pt,toptitle=2pt,bottomtitle=2pt"
    : "left=10pt,right=10pt,top=7pt,bottom=7pt,boxsep=4pt,toptitle=4pt,bottomtitle=4pt";

  const envs: Array<{ variant: CalloutVariant; bg: string; frame: string }> = [
    { variant: "theorem", bg: "blue!4!white", frame: "blue!65!black" },
    { variant: "definition", bg: "teal!5!white", frame: "teal!65!black" },
    { variant: "proof", bg: "gray!5!white", frame: "gray!60!black" },
    { variant: "example", bg: "amber!5!white", frame: "orange!70!black" },
    { variant: "note", bg: "violet!5!white", frame: "violet!65!black" },
    { variant: "warning", bg: "red!5!white", frame: "red!65!black" },
  ];

  // Ensure amber color is defined cleanly
  const header = String.raw`\definecolor{amber}{HTML}{F59E0B}
`;
  const defs = envs
    .map(({ variant, bg, frame }) => {
      const label = CALLOUT_LABELS[variant].label;
      const envName = `nt${variant}`;
      const breakable = compact ? "unbreakable," : "breakable,";
      return String.raw`\newtcolorbox{${envName}}[1][]{
  ${breakable}
  enhanced,
  colback=${bg},
  colframe=${frame},
  coltitle=white,
  fonttitle=\sffamily\bfseries${compact ? "\\footnotesize" : "\\small"},
  title={${label}\ifstrempty{#1}{}{: #1}},
  arc=3pt,
  boxrule=0.8pt,
  leftrule=2.5pt,
  ${padding}
}`;
    })
    .join("\n");

  return header + defs;
}

export function buildPreamble(ctx: TemplateBuilderContext): string {
  const isTwoCol = ctx.templateId === "formulario";
  const isRapid = ctx.templateId === "appunti-rapidi";
  const docClass = isTwoCol
    ? String.raw`\documentclass[11pt,a4paper,twocolumn]{article}`
    : String.raw`\documentclass[11pt,a4paper]{article}`;

  const geometry = isTwoCol
    ? String.raw`\geometry{margin=1.1cm,columnsep=0.65cm,top=1.3cm,bottom=1.4cm}`
    : isRapid
      ? String.raw`\geometry{margin=2.0cm,top=2.2cm,bottom=2.2cm}`
      : String.raw`\geometry{margin=2.2cm,top=2.5cm,bottom=2.5cm}`;

  const courseSafe = escapePlainLatex(ctx.docsity.subject || ctx.courseTag || ctx.title);
  const titleSafe = escapePlainLatex(ctx.title);
  const footerLeft = ctx.watermark
    ? String.raw`\footnotesize\color{ntMuted}Creato con NoteTeX Studio (Free)`
    : String.raw`\footnotesize\color{ntMuted}${courseSafe}`;

  const headingsStyle = isRapid || isTwoCol
    ? String.raw`\titleformat{\section}{\sffamily\Large\bfseries\color{ntPrimary}}{\thesection.}{0.5em}{}`
    : String.raw`\titleformat{\section}{\sffamily\Large\bfseries\color{ntSecondary}}{\color{ntPrimary}\thesection}{0.7em}{}[{\color{ntPrimary}\titlerule[0.8pt]}]`;

  const subHeadingsStyle = String.raw`\titleformat{\subsection}{\sffamily\large\bfseries\color{ntPrimary}}{\thesubsection}{0.5em}{}
\titleformat{\subsubsection}{\sffamily\normalsize\bfseries\color{ntSecondary}}{\thesubsubsection}{0.5em}{}`;

  const spacing = isTwoCol
    ? String.raw`\setlength{\parindent}{0pt}
\setlength{\parskip}{3pt}`
    : String.raw`\setlength{\parindent}{0pt}
\setlength{\parskip}{6pt}`;

  return [
    docClass,
    String.raw`\usepackage[italian]{babel}`,
    buildFontSetup(isTwoCol ? 0.86 : 1),
    String.raw`\usepackage{amsmath}`,
    String.raw`\usepackage{xcolor}`,
    buildPalette(ctx.templateId),
    String.raw`\usepackage[most]{tcolorbox}`,
    String.raw`\usepackage{tikz}`,
    String.raw`\usepackage{geometry}`,
    geometry,
    String.raw`\usepackage{fancyhdr}`,
    String.raw`\usepackage{titlesec}`,
    String.raw`\usepackage{booktabs}`,
    String.raw`\usepackage{tabularx}`,
    String.raw`\usepackage{enumitem}`,
    String.raw`\usepackage{listings}`,
    String.raw`\usepackage{graphicx}`,
    String.raw`\usepackage{etoolbox}`,
    String.raw`\usepackage[hidelinks,pdftitle={${titleSafe}}]{hyperref}`,
    headingsStyle,
    subHeadingsStyle,
    spacing,
    String.raw`\lstset{basicstyle=\ttfamily\small,breaklines=true,frame=single,backgroundcolor=\color{gray!5},rulecolor=\color{gray!35}}`,
    String.raw`\pagestyle{fancy}
\fancyhf{}
\fancyhead[L]{\footnotesize\sffamily\color{ntMuted}${titleSafe}}
\fancyhead[R]{\footnotesize\sffamily\color{ntMuted}${courseSafe}}
\fancyfoot[L]{${footerLeft}}
\fancyfoot[R]{\footnotesize\sffamily\color{ntMuted}Pag. \thepage}
\renewcommand{\headrulewidth}{0.4pt}
\renewcommand{\footrulewidth}{0.2pt}`,
    buildCalloutEnvironments(isTwoCol),
  ].join("\n");
}

export function buildOpeningSection(ctx: TemplateBuilderContext): string {
  const titleSafe = escapePlainLatex(ctx.title);
  const courseSafe = escapePlainLatex(ctx.courseTag);

  if (ctx.templateId === "formulario") {
    const subtitle = ctx.docsity.enabled && ctx.docsity.university
      ? `${escapePlainLatex(ctx.docsity.university)} $\\cdot$ ${courseSafe}`
      : courseSafe;
    return String.raw`\twocolumn[{
\begin{tcolorbox}[colback=ntPrimarySoft,colframe=ntPrimary,arc=4pt,boxrule=1pt,left=10pt,right=10pt,top=6pt,bottom=6pt]
  {\sffamily\Large\bfseries\color{ntSecondary} ${titleSafe}} \hfill {\sffamily\small\bfseries\color{ntPrimary} FORMULARIO} \\[2pt]
  {\sffamily\footnotesize\color{ntMuted} ${subtitle}}
\end{tcolorbox}
\vspace{4pt}
}]`;
  }

  if (ctx.docsity.enabled) {
    const uni = escapePlainLatex(ctx.docsity.university || "Università degli Studi");
    const degree = escapePlainLatex(ctx.docsity.degreeCourse || "Corso di Laurea");
    const subject = escapePlainLatex(ctx.docsity.subject || ctx.courseTag || ctx.title);
    const prof = escapePlainLatex(ctx.docsity.professor || "Docente del Corso");
    const year = escapePlainLatex(ctx.docsity.academicYear || "2025/2026");
    const author = escapePlainLatex(ctx.docsity.author || "Studente");
    const subtitle = ctx.docsity.subtitle
      ? escapePlainLatex(ctx.docsity.subtitle)
      : "Dispensa completa, teoremi, dimostrazioni ed esempi svolti";

    const cover = String.raw`\begin{titlepage}
\thispagestyle{empty}
\begin{center}
  \vspace*{0.6cm}
  \begin{tikzpicture}
    \draw[ntPrimary, line width=1.4pt, fill=ntPrimarySoft] (0,0) circle (0.95cm);
    \node[ntPrimary, font=\sffamily\bfseries\Large] at (0,0) {NT};
  \end{tikzpicture}
  \vspace{0.5cm}

  {\sffamily\large\bfseries\color{ntPrimary}\MakeUppercase{${uni}}}\\[0.2cm]
  {\sffamily\normalsize\color{ntMuted} ${degree}}

  \vspace{1.6cm}
  \rule{\textwidth}{1.5pt}\\[0.5cm]
  {\sffamily\Huge\bfseries\color{ntSecondary} ${titleSafe}}\\[0.35cm]
  {\large\itshape\color{ntMuted} ${subtitle}}\\[0.3cm]
  \rule{\textwidth}{1.5pt}

  \vspace{1.6cm}
  \begin{tcolorbox}[colback=ntPrimarySoft,colframe=ntPrimary,arc=5pt,boxrule=0.8pt,width=0.88\textwidth,left=14pt,right=14pt,top=10pt,bottom=10pt]
    \sffamily
    \begin{tabularx}{\linewidth}{@{}lX@{}}
      \textbf{\color{ntPrimary} Insegnamento:} & ${subject} \\[4pt]
      \textbf{\color{ntPrimary} Docente:} & ${prof} \\[4pt]
      \textbf{\color{ntPrimary} Autore:} & ${author} \\[4pt]
      \textbf{\color{ntPrimary} Anno Accademico:} & ${year} \\
    \end{tabularx}
  \end{tcolorbox}

  \vfill
  {\sffamily\footnotesize\color{ntMuted} Documento impaginato in qualità editoriale con NoteTeX Studio}
\end{center}
\end{titlepage}`;

    const toc = ctx.docsity.includeToc
      ? String.raw`\tableofcontents
\vspace{0.6cm}
\hrule
\vspace{0.6cm}`
      : "";

    return [cover, toc].filter(Boolean).join("\n\n");
  }

  // Standard opening header (Appunti Rapidi or Dispensa without full cover)
  const banner = String.raw`\begin{tcolorbox}[colback=ntPrimarySoft,colframe=ntPrimary,arc=4pt,boxrule=0.8pt,leftrule=3.5pt,left=12pt,right=12pt,top=8pt,bottom=8pt]
  {\sffamily\LARGE\bfseries\color{ntSecondary} ${titleSafe}}\\[3pt]
  {\sffamily\small\color{ntPrimary} \textbf{Corso:} ${courseSafe}}
\end{tcolorbox}
\vspace{0.3cm}`;

  const toc = ctx.templateId === "dispensa-universitaria" && ctx.docsity.includeToc
    ? String.raw`\tableofcontents
\vspace{0.4cm}`
    : "";

  return [banner, toc].filter(Boolean).join("\n\n");
}
