import env from "../env";

/**
 * Parses a single URL, comma-separated URL string, or URL array into a
 * deduplicated list of normalized application URLs without trailing slashes.
 *
 * @param raw the raw URL value or list of URLs.
 * @returns normalized application URLs in order.
 */
export function parseAppUrls(
  raw: string | readonly string[] | undefined
): string[] {
  if (!raw) {
    return [];
  }

  const entries = typeof raw === "string" ? raw.split(",") : raw;
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const entry of entries) {
    const normalized = entry.trim().replace(/\/+$/, "");
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      urls.push(normalized);
    }
  }

  return urls;
}

/**
 * Returns all configured application URLs for the current runtime.
 * Falls back to `env.URL` when `env.URL` was mutated independently of
 * `env.URLS`, such as in unit tests.
 *
 * @returns the list of configured application URLs.
 */
export function getAppUrls(): string[] {
  const fromUrl = parseAppUrls(env.URL);
  const fromUrls = parseAppUrls(env.URLS);

  if (
    fromUrls.length > 0 &&
    (fromUrl.length === 0 || fromUrls.includes(fromUrl[0]))
  ) {
    return fromUrls;
  }

  return fromUrl;
}

/**
 * Returns the active single application URL for the current runtime:
 * the matched entry URL in the browser, or the primary configured URL on the
 * server.
 *
 * @returns the active application URL, or an empty string if unset.
 */
export function getAppUrl(): string {
  return parseAppUrls(env.URL)[0] ?? getAppUrls()[0] ?? "";
}
