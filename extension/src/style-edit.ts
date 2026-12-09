import { isMap, parseDocument } from "yaml";
import type { ResumeStyles } from "~/composables/stores/style";
import { isJsonBackup, isStyleSetting, readCv, validStyle } from "./format";

const openingFence = /^(?:\uFEFF)?(---|= yaml =)[ \t]*\r?\n/;

export async function styleEdit(text: string, id: unknown, key: unknown, value: unknown, eol: string) {
  if (typeof id !== "string" || !isStyleSetting(key) || !validStyle(key, value)) {
    throw new Error("Choose a valid resume setting.");
  }
  const setting = value as ResumeStyles[typeof key];
  if (isJsonBackup(text)) {
    const cv = await readCv(text);
    if (!Object.hasOwn(cv.data, id)) throw new Error("The selected resume no longer exists.");
    const resume = cv.data[id];
    resume.styles = { ...resume.styles, [key]: setting };
    resume.updated_at = String(Date.now());
    return { start: 0, end: text.length, contents: JSON.stringify(cv, null, 2).replaceAll("\n", eol) + eol };
  }

  if (id !== "0") throw new Error("The selected resume no longer exists.");
  const opening = openingFence.exec(text);
  const start = opening?.[0].length ?? 0;
  const closing = opening && new RegExp(`^(?:${opening[1]}|\\.\\.\\.)[ \\t]*\\r?$`, "m").exec(text.slice(start));
  if (opening && !closing) throw new Error("Close the YAML front matter before changing layout settings.");
  const end = start + (closing?.index ?? 0);
  const yaml = parseDocument(text.slice(start, end));
  const styles = yaml.get("styles", true);
  if (yaml.errors.length || (yaml.contents && !isMap(yaml.contents)) || (styles && !isMap(styles))) {
    throw new Error("Fix the YAML front matter before changing layout settings.");
  }
  yaml.setIn(["styles", key], setting);
  const header = yaml.toString({ lineWidth: 0 }).replaceAll("\n", eol);
  return {
    start,
    end,
    contents: opening ? header : `---${eol}${header}---${eol}${eol}`
  };
}
