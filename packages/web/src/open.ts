/**
 * Which file a page of the runtime opens: the one its address names in `?file=`, else the one served beside the page,
 * so that a host serves an app as the runtime and its file, at an address of their own.
 */

/** The name of the file a host serves beside the page, as the app that page is. */
export const BESIDE = "app.vbf.json";

/**
 * The address of the file to open, read from the page's `search`; `undefined` when it names none and `has` finds none
 * beside the page, so the person picks one.
 */
export async function whichFile(search: string, has: (address: string) => Promise<boolean>): Promise<string | undefined> {
  const named = new URLSearchParams(search).get("file");
  if (named) return named;
  try {
    return (await has(BESIDE)) ? BESIDE : undefined;
  } catch {
    return undefined;
  }
}
