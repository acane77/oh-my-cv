import "katex/dist/katex.min.css";
import "~/assets/css/fonts.css";
import "./webview.css";
import { breakPage, setWidthAndMargins } from "../../packages/vue-smart-pages/src/dom";
import { useConstant } from "~/composables/constant";
import type { ResumeStyles } from "~/composables/stores/style";
import { dynamicCssService } from "~/utils/css";
import { markdownService } from "~/utils/markdown";
import type { StorageJsonData } from "~/utils/storage/db";
import { previewStyles } from "./format";
import { layoutDock } from "./layout-dock";

type PreviewState = { selected?: string; layoutOpen?: boolean };

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
  getState(): PreviewState | undefined;
  setState(state: PreviewState): void;
};

type Snapshot = {
  type: "document";
  data?: StorageJsonData;
  version: number;
  error?: string;
};

const vscode = acquireVsCodeApi();
const { PAPER, RENDER } = useConstant();

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const resume = element<HTMLSelectElement>("resume");
const status = element("status");
const exportMarkdown = element<HTMLButtonElement>("export");
const pdf = element<HTMLButtonElement>("pdf");
const print = element<HTMLButtonElement>("print");
const preview = element("resume-preview");
const pane = element("preview-pane");
const workspace = element("preview-workspace");

let data: StorageJsonData = {};
let selected = vscode.getState()?.selected ?? "";
let layoutOpen = vscode.getState()?.layoutOpen ?? false;
let version = 0;

window.addEventListener("message", ({ data: message }: MessageEvent<Snapshot>) => {
  if (message.type !== "document" || message.version < version) return;
  version = message.version;
  data = message.data ?? {};

  const ids = Object.keys(data);
  if (!Object.hasOwn(data, selected)) selected = ids[0] ?? "";
  resume.replaceChildren(...ids.map((id) => new Option(data[id].name, id)));
  resume.value = selected;
  resume.parentElement!.hidden = ids.length < 2;

  const current = data[selected];
  workspace.hidden = exportMarkdown.disabled = pdf.disabled = print.disabled = !current;
  status.textContent = message.error ?? (current ? "" : "This file contains no resumes.");
  status.hidden = !status.textContent;
  updatePreview();
});

function updatePreview() {
  const current = data[selected];
  if (current) {
    const styles = previewStyles(current.styles);
    layout.show(styles);
    vscode.setState({ selected, layoutOpen });
    queuePreview(current.markdown, current.css, styles);
  } else {
    layout.show();
    renderKey = undefined;
    cancelAnimationFrame(frame);
    preview.replaceChildren();
  }
}

function previewStyle<K extends keyof ResumeStyles>(key: K, value: ResumeStyles[K]) {
  const current = data[selected];
  if (current) {
    const styles = { ...previewStyles(current.styles), [key]: value };
    queuePreview(current.markdown, current.css, styles);
  }
}

resume.addEventListener("change", () => {
  selected = resume.value;
  updatePreview();
});
exportMarkdown.addEventListener("click", () => {
  vscode.postMessage({ type: "exportMarkdown", id: selected });
});

let renderKey: string | undefined;
let previewTask = Promise.resolve();
let frame = 0;
let pageWidth = 1;
let activeFonts: string[] = [];

function fitPreview() {
  const zoom = Math.min(1, Math.max(1, pane.clientWidth - 24) / pageWidth);
  preview.style.setProperty("zoom", String(zoom));
}

function queuePreview(source: string, customCss: string, styles: ResumeStyles) {
  const key = JSON.stringify([source, customCss, styles]);
  if (renderKey === key) return;

  renderKey = key;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    previewTask = renderPreview(source, customCss, styles);
  });
}

async function renderPreview(source: string, customCss: string, styles: ResumeStyles) {
  const key = renderKey;
  // The two style sheets keep the same order as the web editor.
  dynamicCssService.injectCssEditor(customCss);
  dynamicCssService.injectToolbar(styles);

  const size = { width: PAPER.SIZES[styles.paper].w, height: PAPER.sizeToPx(styles.paper, "h") };
  const margins = {
    top: styles.marginV,
    right: styles.marginH,
    bottom: Math.max(styles.marginV - 10, RENDER.PRINT_BOTTOM),
    left: styles.marginH
  };
  const copy = document.createElement("div");
  copy.id = preview.id;
  copy.className = "measuring";
  try {
    copy.innerHTML = markdownService.renderResume(source.replaceAll("\r\n", "\n"));
    preparePreview(copy);
    setWidthAndMargins(copy, size, margins);
    document.body.appendChild(copy);
    await Promise.allSettled([
      document.fonts.ready,
      Promise.race([
        Promise.allSettled(Array.from(copy.querySelectorAll("img"), (img) => img.decode())),
        new Promise((resolve) => setTimeout(resolve, 600))
      ])
    ]);
    if (key !== renderKey) return;
    breakPage(copy, size, margins);
    preview.replaceChildren(...copy.children);
    activeFonts = [styles.fontEN.fontFamily || styles.fontEN.name, styles.fontCJK.fontFamily || styles.fontCJK.name];
    pageWidth = PAPER.sizeToPx(styles.paper, "w");
    fitPreview();
  } catch (error) {
    if (key === renderKey) preview.textContent = String(error);
  } finally {
    copy.remove();
  }
}

function preparePreview(root: HTMLElement) {
  root.querySelectorAll("script, iframe, frame, object, embed, meta, base, form, link").forEach((node) => node.remove());
  for (const node of root.querySelectorAll("*")) {
    for (const attribute of [...node.attributes]) {
      if (attribute.name.startsWith("on") || attribute.name === "srcdoc") {
        node.removeAttribute(attribute.name);
      }
    }
  }
  for (const anchor of root.querySelectorAll("a")) {
    const href = anchor.getAttribute("href") ?? "";
    if (!/^(https?:\/\/|mailto:|#)/i.test(href)) anchor.removeAttribute("href");
    anchor.rel = "noopener noreferrer";
  }
  for (const icon of root.querySelectorAll<HTMLElement>(".iconify[data-icon]")) {
    const name = icon.dataset.icon ?? "";
    if (!/^[a-z0-9-]+:[a-z0-9-]+$/i.test(name)) continue;
    const img = document.createElement("img");
    img.className = "iconify";
    img.src = `https://api.iconify.design/${name.replace(":", "/")}.svg`;
    img.alt = "";
    icon.replaceWith(img);
  }
}

preview.addEventListener("click", (event) => {
  const link = (event.target as Element).closest("a");
  const href = link?.getAttribute("href");
  if (!href) return;
  event.preventDefault();
  if (href.startsWith("#")) {
    const match = [...preview.querySelectorAll("[id]")].find(({ id }) => id === href.slice(1));
    match?.scrollIntoView();
  } else {
    vscode.postMessage({ type: "openLink", href });
  }
});

new ResizeObserver(fitPreview).observe(pane);

async function exportPreview(type: "exportPrint" | "exportPdf") {
  const current = data[selected];
  if (!current) return;
  await new Promise(requestAnimationFrame);
  const task = previewTask;
  await task;
  if (current !== data[selected] || task !== previewTask || !preview.firstElementChild) return;
  const dynamicStyles = [...document.querySelectorAll("style[data-dynamic-css-id]")]
    .map((sheet) => sheet.textContent)
    .join("\n");
  const copy = preview.cloneNode(true) as HTMLElement;
  const images: string[] = [];
  if (type === "exportPdf") {
    for (const image of copy.querySelectorAll("img")) {
      const url = image.getAttribute("src") ?? "";
      if (!/^https:\/\//i.test(url)) continue;
      let index = images.indexOf(url);
      if (index === -1) index = images.push(url) - 1;
      image.setAttribute("src", `ohmycv-pdf-image:${index}`);
    }
  }
  vscode.postMessage({
    type,
    name: current.name,
    fonts: activeFonts,
    styles: dynamicStyles,
    pages: copy.innerHTML,
    images
  });
}

print.addEventListener("click", () => void exportPreview("exportPrint"));
pdf.addEventListener("click", () => void exportPreview("exportPdf"));

const layout = layoutDock({
  preview: previewStyle,
  commit(key, value) {
    if (!data[selected]) return;
    previewStyle(key, value);
    vscode.postMessage({ type: "setStyle", id: selected, key, value });
  },
  setOpen(open) {
    layoutOpen = open;
    vscode.setState({ selected, layoutOpen });
  }
});
layout.open(layoutOpen);

vscode.postMessage({ type: "ready" });
