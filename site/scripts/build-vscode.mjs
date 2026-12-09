import { copyFile, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { build } from "vite";

const root = fileURLToPath(new URL("../../", import.meta.url));
const extension = resolve(root, "extension");
const source = resolve(extension, "src");
const output = resolve(extension, "dist");
const debug = process.argv.includes("--debug");
// Pass the raw config so Vite can compile shared site sources without running Nuxt prepare.
const esbuild = { tsconfigRaw: await readFile(resolve(root, "tsconfig.base.json"), "utf8") };
const alias = {
  "katex/dist/katex.min.css": fileURLToPath(import.meta.resolve("katex/dist/katex.min.css")),
  "~": resolve(root, "site/src"),
  ...Object.fromEntries([
    "dynamic-css",
    "front-matter",
    "markdown-it-cross-ref",
    "markdown-it-katex",
    "markdown-it-latex-cmds"
  ].map((name) => [`@ohmycv/${name}`, resolve(root, "packages", name, "src/index.ts")])),
  "@renovamen/utils": resolve(root, "packages/utils/src/index.ts")
};

await build({
  configFile: false,
  root: source,
  esbuild,
  resolve: { alias },
  build: {
    outDir: output,
    emptyOutDir: true,
    sourcemap: debug,
    minify: !debug,
    lib: {
      entry: resolve(source, "extension.ts"),
      formats: ["cjs"],
      fileName: () => "extension.cjs"
    },
    target: "node20",
    rollupOptions: { external: [/^node:/, "vscode"] }
  }
});

await build({
  configFile: false,
  root: source,
  base: "./",
  esbuild,
  resolve: { alias },
  build: {
    outDir: resolve(output, "webview"),
    emptyOutDir: true,
    sourcemap: debug,
    minify: !debug
  }
});

await copyFile(resolve(root, "LICENSE"), resolve(extension, "LICENSE"));
