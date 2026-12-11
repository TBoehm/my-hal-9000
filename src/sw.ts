/**
 * Service worker (separate build entry, emitted as ./sw.js). Makes the app
 * installable and lets the shell start offline. Conversations still need
 * the network, and API requests are never cached.
 */
import { CACHE_NAME, cacheStrategy } from "./infrastructure/pwa/cachePolicy";

// Minimal typings: the WebWorker lib clashes with the DOM lib in one program.
interface ExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  respondWith(response: Promise<Response>): void;
}
interface ServiceWorkerScope {
  readonly registration: { readonly scope: string };
  skipWaiting(): Promise<void>;
  readonly clients: { claim(): Promise<void> };
  addEventListener(type: "install" | "activate", listener: (event: ExtendableEvent) => void): void;
  addEventListener(type: "fetch", listener: (event: FetchEvent) => void): void;
}

const sw = self as unknown as ServiceWorkerScope;
const scope = sw.registration.scope;

sw.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll([scope, `${scope}manifest.webmanifest`]))
      .then(() => sw.skipWaiting()),
  );
});

sw.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim()),
  );
});

async function networkFirst(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request.mode === "navigate" ? scope : request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request.mode === "navigate" ? scope : request);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

sw.addEventListener("fetch", (event) => {
  const strategy = cacheStrategy(event.request, scope);
  if (strategy === "bypass") return;
  event.respondWith(strategy === "cache-first" ? cacheFirst(event.request) : networkFirst(event.request));
});
