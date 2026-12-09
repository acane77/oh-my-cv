import { readFile, readdir } from "node:fs/promises";
import * as vscode from "vscode";
import { CV_FILE_EXTENSION } from "~/utils/storage/file";
import { defaultMarkdown, readCv } from "./format";
import { inlinePdfImages, pdfPrintStyles, renderPdf } from "./pdf";
import { styleEdit } from "./style-edit";

const viewType = "ohmycv.resume";
const printMimeTypes: Record<string, string> = {
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf"
};

async function printStyles(assets: vscode.Uri, fonts: string[]) {
  const directory = vscode.Uri.joinPath(assets, "assets");
  const files = await readdir(directory.fsPath);
  let css = (await Promise.all(
    files.filter((file) => file.endsWith(".css")).map((file) =>
      readFile(vscode.Uri.joinPath(directory, file).fsPath, "utf8")
    )
  )).join("\n");
  css = css.replace(/@font-face\s*\{[^}]+\}/g, (face) => {
    const name = /font-family:\s*["']?([^;"'}]+)/.exec(face)?.[1].trim();
    return name && (name.startsWith("KaTeX_") || fonts.includes(name)) ? face : "";
  });
  for (const match of new Set(css.match(/url\(["']?\.\/[\w.-]+["']?\)/g))) {
    const file = match.match(/\.\/([\w.-]+)/)![1];
    const mime = printMimeTypes[file.split(".").at(-1)!];
    if (!mime || !files.includes(file)) continue;
    const bytes = await readFile(vscode.Uri.joinPath(directory, file).fsPath);
    css = css.replaceAll(match, `url("data:${mime};base64,${bytes.toString("base64")}")`);
  }
  return css;
}

async function createPrintHtml(
  assets: vscode.Uri,
  message: { name: string; styles: string; pages: string; fonts: string[] }
) {
  const styles = (await printStyles(assets, message.fonts)) + "\n" + message.styles;
  const escapedTitle = message.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https:; font-src data:; base-uri 'none'; form-action 'none';">
<title>${escapedTitle}</title>
<style>${styles.replace(/<\/style/gi, "<\\/style")}</style>
<div id="resume-preview">${message.pages}</div>
</html>
`;
}

class ResumePreview implements vscode.CustomTextEditorProvider {
  constructor(private readonly extensionUri: vscode.Uri) {}

  async resolveCustomTextEditor(
    document: vscode.TextDocument,
    panel: vscode.WebviewPanel
  ) {
    const assets = vscode.Uri.joinPath(this.extensionUri, "dist", "webview");
    const { webview } = panel;
    webview.options = { enableScripts: true, localResourceRoots: [assets] };

    const sendDocument = async (error?: string) => {
      const version = document.version;
      try {
        const { data } = await readCv(document.getText());
        if (version === document.version) {
          await webview.postMessage({ type: "document", data, version, error });
        }
      } catch (cause) {
        if (version === document.version) {
          await webview.postMessage({
            type: "document",
            version,
            error: cause instanceof Error ? cause.message : String(cause)
          });
        }
      }
    };

    let queue = Promise.resolve();
    const listener = webview.onDidReceiveMessage((message) => {
      queue = queue.then(async () => {
        switch (message.type) {
          case "ready":
            await sendDocument();
            break;
          case "setStyle": {
            try {
              const version = document.version;
              const eol = document.eol === vscode.EndOfLine.CRLF ? "\r\n" : "\n";
              const { start, end, contents } = await styleEdit(document.getText(), message.id, message.key, message.value, eol);
              if (version !== document.version) throw new Error("The resume changed. Try applying the setting again.");
              const edit = new vscode.WorkspaceEdit();
              edit.replace(document.uri, new vscode.Range(document.positionAt(start), document.positionAt(end)), contents);
              if (!(await vscode.workspace.applyEdit(edit))) throw new Error("Could not apply the layout setting.");
            } catch (error) {
              await sendDocument(error instanceof Error ? error.message : String(error));
            }
            break;
          }
          case "openLink": {
            const href = String(message.href);
            if (/^(https?:\/\/|mailto:)/i.test(href)) {
              await vscode.env.openExternal(vscode.Uri.parse(href));
            }
            break;
          }
          case "exportPrint":
          case "exportPdf": {
            const format = message.type === "exportPdf" ? "pdf" : "html";
            const target = await chooseExportPath(document.uri, message.name, format);
            if (!target) break;
            const pages = format === "pdf" ? await inlinePdfImages(message.pages, message.images) : message.pages;
            const styles = format === "pdf" ? `${message.styles}\n${pdfPrintStyles}` : message.styles;
            const html = await createPrintHtml(assets, { ...message, pages, styles });
            const contents = format === "pdf"
              ? await renderPdf(html, vscode.workspace.getConfiguration("ohmycv").get("weasyPrintPath", ""))
              : Buffer.from(html);
            await vscode.workspace.fs.writeFile(target, contents);
            break;
          }
          case "exportMarkdown": {
            const { data } = await readCv(document.getText());
            if (!Object.hasOwn(data, message.id)) return;
            const resume = data[message.id];
            const target = await chooseExportPath(document.uri, resume.name, "md");
            if (target) await vscode.workspace.fs.writeFile(target, Buffer.from(resume.markdown));
            break;
          }
        }
      }).catch((cause) => {
        void vscode.window.showErrorMessage(`Oh My CV! ${String(cause)}`);
      });
    });

    const changeListener = vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.uri.toString() === document.uri.toString() && event.contentChanges.length) {
        void sendDocument();
      }
    });
    panel.onDidDispose(() => {
      listener.dispose();
      changeListener.dispose();
    });

    const html = await readFile(vscode.Uri.joinPath(assets, "index.html").fsPath, "utf8");
    webview.html = html
      .replace(/\b(src|href)="\.\/assets\/([^"]+)"/g, (_match, attribute, path) =>
        `${attribute}="${webview.asWebviewUri(vscode.Uri.joinPath(assets, "assets", path))}"`
      )
      .replaceAll("__WEBVIEW_SOURCE__", webview.cspSource);
  }
}

async function chooseExportPath(source: vscode.Uri, name: string, extension: "md" | "html" | "pdf") {
  const filename = (name.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, "_") || "Resume") + "." + extension;
  const uri = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.joinPath(source, "..", filename),
    filters: { [extension.toUpperCase()]: [extension] }
  });
  if (!uri) return;
  if (uri.path.toLowerCase().endsWith(CV_FILE_EXTENSION)) {
    throw new Error(`Choose a .${extension} filename for the export.`);
  }
  if (extension === "pdf" && !uri.path.toLowerCase().endsWith(".pdf")) {
    throw new Error("Choose a filename ending in .pdf.");
  }
  return uri;
}

async function createResume() {
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
  const uri = await vscode.window.showSaveDialog({
    defaultUri: folder && vscode.Uri.joinPath(folder, `Resume${CV_FILE_EXTENSION}`),
    filters: { "Oh My CV!": [CV_FILE_EXTENSION.slice(1)] },
    saveLabel: "Create Resume"
  });
  if (!uri) return;

  const target = uri.path.endsWith(CV_FILE_EXTENSION)
    ? uri
    : uri.with({ path: uri.path + CV_FILE_EXTENSION });
  const edit = new vscode.WorkspaceEdit();
  edit.createFile(target, { contents: Buffer.from(defaultMarkdown) });
  if (await vscode.workspace.applyEdit(edit)) {
    const document = await vscode.workspace.openTextDocument(target);
    await vscode.window.showTextDocument(document);
    await openPreview(target);
  } else {
    void vscode.window.showErrorMessage("Oh My CV! could not create the file. Choose a new filename.");
  }
}

async function openPreview(uri = vscode.window.activeTextEditor?.document.uri) {
  if (!uri || !uri.path.toLowerCase().endsWith(CV_FILE_EXTENSION)) return;
  await vscode.commands.executeCommand("vscode.openWith", uri, viewType, {
    viewColumn: vscode.ViewColumn.Beside,
    preserveFocus: true
  });
}

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(viewType, new ResumePreview(context.extensionUri), {
      webviewOptions: { retainContextWhenHidden: true }
    }),
    vscode.commands.registerCommand("ohmycv.newResume", createResume),
    vscode.commands.registerCommand("ohmycv.openPreview", openPreview)
  );
}
