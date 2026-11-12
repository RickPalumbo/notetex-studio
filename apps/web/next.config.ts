import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@notetex/shared-ast",
    "@notetex/latex-compiler",
    "@notetex/ai-pipeline",
  ],
  serverExternalPackages: ["sharp", "@google/genai", "mammoth"],
};

export default nextConfig;
