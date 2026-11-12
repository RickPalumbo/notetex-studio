import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NoteTeX Studio — Da Appunti a LaTeX & PDF Docsity-Ready",
  description:
    "Converti foto di appunti, lavagne, PDF e DOCX in dispense LaTeX editoriali e PDF pronti per lo studio o la vendita su Docsity.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="it">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
