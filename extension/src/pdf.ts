import { execFile } from "node:child_process";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const maxImageBytes = 5 * 1024 * 1024;
const citation = '#resume-preview [data-scope="cross-ref"][data-part="definition"]';

// WeasyPrint cannot lay out generated content inside an outside list marker.
export const pdfPrintStyles = `
${citation}::marker { content: none !important; }
${citation}::before { content: attr(data-label); float: left; margin-left: -1.2em; }
`;

async function fetchImage(url: string) {
  if (!/^https:\/\//i.test(url)) return "";
  try {
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(2500) });
    const type = response.headers.get("content-type")?.split(";")[0] ?? "";
    if (!response.ok || !/^image\/[a-z0-9.+-]+$/i.test(type) || !response.body) return "";

    let size = 0;
    const chunks: Uint8Array[] = [];
    const reader = response.body.getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxImageBytes) return "";
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    return `data:${type};base64,${Buffer.concat(chunks).toString("base64")}`;
  } catch {
    return "";
  }
}

export async function inlinePdfImages(pages: string, urls: string[]) {
  const images = await Promise.all(urls.map(fetchImage));
  return pages.replace(/\ssrc="ohmycv-pdf-image:(\d+)"/g, (_match, index) =>
    images[index] ? ` src="${images[index]}"` : ""
  );
}

async function findWeasyPrint(configuredPath: string) {
  if (configuredPath) {
    if (!isAbsolute(configuredPath)) {
      throw new Error("Set Oh My CV: WeasyPrint Path to the absolute path of the executable.");
    }
    await access(configuredPath, constants.X_OK);
    return configuredPath;
  }

  const directories = (process.env.PATH ?? "").split(delimiter).filter(isAbsolute);
  if (process.platform === "darwin") directories.push("/opt/homebrew/bin", "/usr/local/bin");
  const executable = process.platform === "win32" ? "weasyprint.exe" : "weasyprint";
  for (const directory of directories) {
    const path = join(directory, executable);
    if (await access(path, constants.X_OK).then(() => true, () => false)) return path;
  }
  throw new Error("PDF export requires WeasyPrint 70 or later. Install it or set Oh My CV: WeasyPrint Path.");
}

export async function renderPdf(html: string, configuredPath: string) {
  const renderer = await findWeasyPrint(configuredPath.trim());
  const directory = await mkdtemp(join(tmpdir(), "ohmycv-pdf-"));
  try {
    const input = join(directory, "resume.html");
    const output = join(directory, "resume.pdf");
    await writeFile(input, html);
    try {
      await run(renderer, [
        "--allowed-protocols", "data",
        input, output
      ], { timeout: 30_000, windowsHide: true });
    } catch (error) {
      const result = error as { stderr?: string; signal?: string; code?: string | number; killed?: boolean };
      if (result.stderr?.includes("unrecognized arguments")) {
        throw new Error("Update WeasyPrint to version 70 or later to export PDFs.");
      }
      throw new Error(result.killed
        ? "PDF export timed out."
        : `WeasyPrint failed to generate the PDF (${result.signal ?? result.code ?? "unknown error"}).`);
    }

    const pdf = await readFile(output).catch(() => undefined);
    if (!pdf || pdf.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new Error("WeasyPrint did not produce a PDF.");
    }
    return pdf;
  } finally {
    await rm(directory, { recursive: true, force: true, maxRetries: 3 });
  }
}
