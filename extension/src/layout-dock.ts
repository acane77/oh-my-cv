import { useConstant, type Font } from "~/composables/constant";
import type { ResumeStyles } from "~/composables/stores/style";

type ChangeStyle = <K extends keyof ResumeStyles>(key: K, value: ResumeStyles[K]) => void;
type NumericSetting = "fontSize" | "marginV" | "marginH" | "paragraphSpace" | "lineHeight";

const { COLOR, DEFAULT, FONT, PAPER } = useConstant();
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hexPattern = /^#[0-9a-f]{6}$/i;

export function layoutDock(callbacks: {
  preview: ChangeStyle;
  commit: ChangeStyle;
  setOpen: (open: boolean) => void;
}) {
  const dock = byId("layout-dock");
  const toggle = byId<HTMLButtonElement>("layout-toggle");
  const workspace = byId("preview-workspace");
  const paper = byId<HTMLSelectElement>("paper-size");
  const picker = byId<HTMLInputElement>("theme-picker");
  const hex = byId<HTMLInputElement>("theme-hex");
  let themeColor = DEFAULT.STYLES.themeColor;

  function open(value: boolean) {
    dock.hidden = !value;
    workspace.toggleAttribute("data-dock-open", value);
    toggle.setAttribute("aria-expanded", String(value));
    callbacks.setOpen(value);
  }

  function close() {
    open(false);
    toggle.focus();
  }

  toggle.addEventListener("click", () => open(dock.hidden));
  byId("layout-close").addEventListener("click", close);
  dock.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.defaultPrevented) close();
  });

  for (const size of Object.keys(PAPER.SIZES)) {
    paper.add(new Option(size === "letter" ? "Letter" : size, size));
  }
  paper.addEventListener("change", () => callbacks.commit("paper", paper.value as ResumeStyles["paper"]));

  const swatches = COLOR.PRESET.map((color) => {
    const button = document.createElement("button");
    button.type = "button";
    button.style.backgroundColor = color;
    button.setAttribute("aria-label", color.toUpperCase());
    button.addEventListener("click", () => commitColor(color));
    return button;
  });
  byId("theme-presets").append(...swatches);

  function showColor(color: string) {
    themeColor = color;
    hex.value = color.toUpperCase();
    picker.value = hexPattern.test(color) ? color.toLowerCase() : DEFAULT.STYLES.themeColor;
    swatches.forEach((button, index) => {
      button.setAttribute("aria-pressed", String(COLOR.PRESET[index].toLowerCase() === color.toLowerCase()));
    });
  }

  function commitColor(color: string) {
    showColor(color);
    callbacks.commit("themeColor", color);
  }

  picker.addEventListener("input", () => {
    showColor(picker.value);
    callbacks.preview("themeColor", picker.value);
  });
  picker.addEventListener("change", () => commitColor(picker.value));
  hex.addEventListener("change", () => {
    const color = `#${hex.value.trim().replace(/^#/, "")}`;
    if (hexPattern.test(color)) commitColor(color.toUpperCase());
    else showColor(themeColor);
  });

  const cjkFonts = FONT.LOCAL.CJK.concat(
    Object.entries(FONT.GF.CJK_FAMILY_TO_NAME).map(([fontFamily, name]) => ({ name, fontFamily })),
    { name: "Asta Sans" }
  );
  function fontInput(id: string, key: "fontCJK" | "fontEN", fonts: Font[]) {
    const input = byId<HTMLInputElement>(id);
    byId(`${id}-options`).append(...fonts.map(({ name }) => new Option(name, name)));
    let name = DEFAULT.STYLES[key].name;
    input.addEventListener("change", () => {
      const value = input.value.trim();
      if (!value) {
        input.value = name;
        return;
      }
      const font = fonts.find((font) => [font.name, font.fontFamily].includes(value)) ?? { name: value };
      name = input.value = font.name;
      callbacks.commit(key, font);
    });
    return (style: ResumeStyles) => { name = input.value = style[key].name; };
  }

  const showCjk = fontInput("font-cjk", "fontCJK", cjkFonts);
  const showLatin = fontInput("font-en", "fontEN", FONT.LOCAL.EN);

  function slider(section: string, key: NumericSetting, label: string, min: number, max: number, step = 1, unit = "px") {
    const field = document.createElement("div");
    field.className = "dock-range";
    const heading = document.createElement("div");
    const name = document.createElement("label");
    name.htmlFor = `layout-${key}`;
    name.textContent = label;
    const output = document.createElement("output");
    output.setAttribute("for", name.htmlFor);
    heading.append(name, output);

    const input = document.createElement("input");
    input.id = name.htmlFor;
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    const ticks = document.createElement("div");
    ticks.setAttribute("aria-hidden", "true");
    for (const tick of [min, (max + min) / 2, max]) {
      const text = document.createElement("span");
      text.textContent = `${tick}${unit}`;
      ticks.append(text);
    }
    field.append(heading, input, ticks);
    byId(section).append(field);

    input.addEventListener("input", () => {
      output.value = `${input.value}${unit}`;
      callbacks.preview(key, input.valueAsNumber);
    });
    input.addEventListener("change", () => callbacks.commit(key, input.valueAsNumber));
    return (styles: ResumeStyles) => {
      input.value = String(styles[key]);
      output.value = `${styles[key]}${unit}`;
    };
  }

  const showRanges = [
    slider("font-size-settings", "fontSize", "Font size", 12, 20),
    slider("margin-settings", "marginV", "Top and bottom", 0, 100),
    slider("margin-settings", "marginH", "Left and right", 0, 100),
    slider("paragraph-settings", "paragraphSpace", "Paragraph spacing", 0, 50),
    slider("line-settings", "lineHeight", "Line spacing", 1, 2, 0.05, "")
  ];

  return {
    open,
    show(styles?: ResumeStyles) {
      toggle.disabled = !styles;
      if (!styles) return;
      paper.value = styles.paper;
      showColor(styles.themeColor);
      showCjk(styles);
      showLatin(styles);
      showRanges.forEach((update) => update(styles));
    }
  };
}
