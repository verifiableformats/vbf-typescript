/**
 * The address of the file a page opens: the one in `?file=`, else the one the page was built with, which sits beside
 * it and is named by `<meta name="vbf-file">`. With neither, the person picks a file.
 */
export function fileAddress(search: string, built: string | null | undefined): string | undefined {
  const given = new URLSearchParams(search).get("file");
  if (given) return given;
  return built?.trim() || undefined;
}
