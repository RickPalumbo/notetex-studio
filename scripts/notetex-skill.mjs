#!/usr/bin/env node
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cliDistPath = path.resolve(__dirname, "../packages/skill-cli/dist/cli.js");

if (!existsSync(cliDistPath)) {
  process.stdout.write(
    `${JSON.stringify(
      {
        ok: false,
        status: "error",
        exitCode: 1,
        error: {
          code: "PACKAGES_NOT_BUILT",
          message: `Built CLI entrypoint not found at ${cliDistPath}.`,
          hint: "Run `npm ci && npm run build:packages` from the repository root first.",
        },
      },
      null,
      2
    )}\n`
  );
  process.exitCode = 1;
} else {
  const { runCli } = await import(pathToFileURL(cliDistPath).href);
  process.exitCode = await runCli(process.argv.slice(2));
}
