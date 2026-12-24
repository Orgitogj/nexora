import type { QueryParams } from "./types.js";

export function buildUrl(baseUrl: string, path: string, query?: QueryParams): string {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;

  const normalizedPath = path.replace(/^\/+/, "");

  const url = new URL(normalizedPath, normalizedBase);

  // Full URLs are explicit about their target; relative paths must not climb out of the base path.
  const base = new URL(normalizedBase);
  if (
    !/^https?:\/\//i.test(normalizedPath) &&
    url.origin === base.origin &&
    !url.pathname.startsWith(base.pathname)
  ) {
    throw new Error("Request path must stay within the baseUrl path");
  }

  if (query !== undefined) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== null && value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}
