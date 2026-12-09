import { spawnSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: { out: { type: "string", short: "o" } } });
const root = fileURLToPath(new URL("../../", import.meta.url));
const extension = resolve(root, "extension");
const { name, version } = JSON.parse(await readFile(resolve(extension, "package.json"), "utf8"));
const output = values.out ? resolve(process.cwd(), values.out) : resolve(extension, `${name}-${version}.vsix`);
if (!output.toLowerCase().endsWith(".vsix")) {
  throw new Error("The output filename must end in .vsix.");
}

await import("./build-vscode.mjs");
await mkdir(dirname(output), { recursive: true });

const pnpm = resolve(root, "node_modules/pnpm/bin/pnpm.cjs");
const result = spawnSync(process.execPath, [
  pnpm, "--config.ignore-scripts=true", "dlx", "@vscode/vsce@3.7.1", "package", "--no-dependencies", "--out", output
], { cwd: extension, stdio: "inherit" });

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
