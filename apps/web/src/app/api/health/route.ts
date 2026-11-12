import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { NextResponse } from "next/server";

const execFileAsync = promisify(execFile);

export async function GET() {
  const tectonicCmd = process.env.TECTONIC_PATH || "tectonic";
  let tectonicVersion: string | null = null;

  try {
    const { stdout } = await execFileAsync(tectonicCmd, ["--version"], { timeout: 5000 });
    tectonicVersion = stdout.trim();
  } catch {
    tectonicVersion = null;
  }

  return NextResponse.json({
    ok: true,
    tectonicAvailable: Boolean(tectonicVersion),
    tectonicVersion,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
    geminiModel: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
    timestamp: new Date().toISOString(),
  });
}
