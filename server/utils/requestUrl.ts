import type { Context } from "koa";
import env from "@server/env";
import type { Team } from "@server/models";

type RequestHostContext = Pick<Context, "protocol" | "host" | "hostname">;

/**
 * Returns the deduplicated list of allowed origins derived from configured
 * application URLs.
 *
 * @returns allowed origin strings.
 */
export function getAllowedOrigins(): string[] {
  const origins = new Set<string>();
  for (const entry of env.URLS) {
    try {
      origins.add(new URL(entry).origin);
    } catch {
      // Ignore malformed entries during tests or startup validation.
    }
  }
  return Array.from(origins);
}

/**
 * Checks whether an HTTP or WebSocket Origin header exactly matches a
 * configured application origin.
 *
 * @param origin the incoming Origin header value.
 * @returns true if the origin is explicitly configured.
 */
export function isAllowedOrigin(origin: string | undefined): boolean {
  return !!origin && getAllowedOrigins().includes(origin);
}

/**
 * Matches the incoming request against configured application URLs.
 * Prefers an exact origin match (protocol + host + port), and falls back to a
 * unique (protocol + hostname) match when a reverse proxy omits the public port.
 *
 * @param ctx the Koa request context.
 * @returns the matched configured application URL, or undefined.
 */
export function matchConfiguredAppUrl(
  ctx: RequestHostContext
): string | undefined {
  const protocol = `${ctx.protocol.toLowerCase()}:`;
  const host = ctx.host.toLowerCase();
  const hostname = ctx.hostname.toLowerCase();

  let requestOrigin: string;
  try {
    requestOrigin = new URL(`${protocol}//${host}`).origin;
  } catch {
    return undefined;
  }

  const parsedEntries = env.URLS.flatMap((raw) => {
    try {
      return [{ raw, url: new URL(raw) }];
    } catch {
      return [];
    }
  });

  const exact = parsedEntries.find(({ url }) => url.origin === requestOrigin);
  if (exact) {
    return exact.raw;
  }

  // Fallback when a proxy strips a non-default port from Host / X-Forwarded-Host.
  if (host === hostname) {
    const byHost = parsedEntries.filter(
      ({ url }) => url.protocol === protocol && url.hostname === hostname
    );
    if (byHost.length === 1) {
      return byHost[0].raw;
    }
  }

  return undefined;
}

/**
 * Returns the trusted application URL for the current request.
 * Always returns an entry from `env.URLS`, falling back to the primary `env.URL`.
 *
 * @param ctx the Koa request context.
 * @returns the trusted application URL.
 */
export function getRequestAppUrl(ctx: RequestHostContext): string {
  if (env.isCloudHosted) {
    return env.URL;
  }

  return matchConfiguredAppUrl(ctx) ?? env.URL;
}

/**
 * Returns the workspace base URL to redirect to for the current request.
 * On self-hosted deployments without a custom team domain, keeps users on the
 * current trusted entry URL.
 *
 * @param ctx the Koa request context.
 * @param team the team model.
 * @returns the workspace URL for this request.
 */
export function getTeamUrlForRequest(
  ctx: RequestHostContext,
  team: Pick<Team, "domain" | "url">
): string {
  if (!env.isCloudHosted && !team.domain) {
    return getRequestAppUrl(ctx);
  }

  return team.url;
}

/**
 * Rewrites a primary-URL-prefixed URL (such as a LocalStorage signed URL) to
 * the current trusted entry URL while leaving external or S3 URLs untouched.
 *
 * @param url the URL to localize.
 * @param ctx the Koa request context.
 * @returns the localized URL.
 */
export function localizeAppUrl(url: string, ctx: RequestHostContext): string {
  if (env.isCloudHosted) {
    return url;
  }

  const requestUrl = getRequestAppUrl(ctx);
  if (requestUrl === env.URL) {
    return url;
  }

  if (
    url === env.URL ||
    url.startsWith(`${env.URL}/`) ||
    url.startsWith(`${env.URL}?`) ||
    url.startsWith(`${env.URL}#`)
  ) {
    return `${requestUrl}${url.slice(env.URL.length)}`;
  }

  return url;
}
