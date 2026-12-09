import * as localForage from "localforage";
import type { ValidVersion } from "~/composables/constant";
import type { ResumeStyles } from "~/composables/stores/style";
import type { DbResume } from "./db";

/**
 * Write resume styles from local storage to the store
 *
 * @param styles resume styles
 */
const setResumeStyles = async (styles: ResumeStyles) => {
  const { setStyle } = useStyleStore();

  for (const [key, value] of Object.entries(styles)) {
    await setStyle(key as keyof ResumeStyles, value);
  }
};

/**
 * Write resume data from local storage to the store
 *
 * @param data resume data
 */
export const setResume = async (data: DbResume) => {
  const { setData } = useDataStore();

  setData("resumeId", data.id);
  setData("resumeName", data.name);

  setData("markdown", data.markdown);
  setData("css", data.css);

  await setResumeStyles(data.styles);
};

export { IsValid } from "./validation";

export class StorageVersion {
  static get = async (): Promise<ValidVersion | null> => {
    const { VERSION } = useConstant();
    return await localForage.getItem<ValidVersion>(VERSION.VERSION_KEY);
  };

  static update = async () => {
    const { VERSION } = useConstant();
    await localForage.setItem(VERSION.VERSION_KEY, VERSION.CURRENT);
    return VERSION.CURRENT;
  };
}
