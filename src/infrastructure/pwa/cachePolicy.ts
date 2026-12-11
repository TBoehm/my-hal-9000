/** How the service worker answers a request. Pure, so it is unit-tested. */
export type CacheStrategy = "network-first" | "cache-first" | "bypass";

export interface RequestInfo {
  readonly url: string;
  readonly method: string;
  readonly mode: string;
}

/** Bump to drop every cache written by older service workers. */
export const CACHE_NAME = "hal9000-shell-v1";

/**
 * Only the app's own files are cached. API calls (keys!), CDN models and
 * anything outside the app scope always go straight to the network.
 */
export function cacheStrategy(request: RequestInfo, scope: string): CacheStrategy {
  if (request.method !== "GET" || !request.url.startsWith(scope)) return "bypass";
  if (request.mode === "navigate") return "network-first";
  // Vite puts content-hashed, immutable files under assets/.
  if (request.url.slice(scope.length).startsWith("assets/")) return "cache-first";
  return "network-first";
}
