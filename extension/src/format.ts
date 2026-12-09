import { FrontMatterParser } from "@ohmycv/front-matter";
import { useConstant } from "~/composables/constant";
import { MigrateService } from "~/utils/storage/migrate";
import { IsValid } from "~/utils/storage/validation";
import type { StorageJson, StorageJsonData } from "~/utils/storage/db";
import type { ResumeStyles } from "~/composables/stores/style";

const { DEFAULT, PAPER, VERSION } = useConstant();
const frontMatterParser = new FrontMatterParser<{
  name?: unknown;
  css?: unknown;
  styles?: Partial<ResumeStyles>;
}>({
  errorBehavior: "empty"
});

export const defaultMarkdown = DEFAULT.MD_CONTENT;

export function isStyleSetting(key: unknown): key is keyof ResumeStyles {
  return typeof key === "string" && Object.hasOwn(DEFAULT.STYLES, key);
}

export function validStyle(key: keyof ResumeStyles, value: unknown) {
  switch (key) {
    case "paper":
      return typeof value === "string" && Object.hasOwn(PAPER.SIZES, value);
    case "themeColor":
      return typeof value === "string";
    case "fontEN":
    case "fontCJK":
      return IsValid.font(value);
    default:
      return typeof value === "number" && Number.isFinite(value);
  }
}

export function previewStyles(styles?: Partial<ResumeStyles>): ResumeStyles {
  const result = { ...DEFAULT.STYLES };
  const copyStyle = <K extends keyof ResumeStyles>(key: K) => {
    const value = styles?.[key];
    if (value !== undefined && validStyle(key, value)) result[key] = value;
  };
  (Object.keys(result) as Array<keyof ResumeStyles>).forEach(copyStyle);
  return result;
}

export async function readCv(text: string): Promise<StorageJson> {
  if (!isJsonBackup(text)) return readMarkdownCv(text);

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("This file does not contain valid .cv-json or Oh My CV! resume Markdown.");
  }
  const parsed = IsValid.importedJson(json);
  if (!parsed) throw new Error("This file is not an Oh My CV! resume backup.");

  if (parsed.version === VERSION.CURRENT) {
    return { ...parsed, data: parsed.data as StorageJsonData };
  }

  const migrated = await new MigrateService(parsed.version).migrate(parsed.data);
  return { version: migrated.to, data: migrated.data };
}

export function isJsonBackup(text: string) {
  return text.trimStart().startsWith("{");
}

function readMarkdownCv(text: string): StorageJson {
  const { frontMatter } = frontMatterParser.parse(text.replaceAll("\r\n", "\n"));
  const name = typeof frontMatter.name === "string" ? frontMatter.name.trim() : "";
  const css = typeof frontMatter.css === "string" ? `\n${frontMatter.css}` : "";
  return {
    version: VERSION.CURRENT,
    data: {
      "0": {
        name: name || DEFAULT.RESUME_NAME,
        markdown: text,
        css: DEFAULT.CSS_CONTENT + css,
        styles: previewStyles(frontMatter.styles),
        created_at: "0",
        updated_at: "0"
      }
    }
  };
}
