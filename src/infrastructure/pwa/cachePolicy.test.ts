import { cacheStrategy } from "./cachePolicy";

const scope = "https://user.github.io/my-hal-9000/";
const req = (url: string, init: { method?: string; mode?: string } = {}) => ({
  url,
  method: init.method ?? "GET",
  mode: init.mode ?? "no-cors",
});

describe("cacheStrategy", () => {
  it("serves page navigations network-first so updates arrive", () => {
    expect(cacheStrategy(req(scope, { mode: "navigate" }), scope)).toBe("network-first");
  });

  it("serves hashed build assets cache-first", () => {
    expect(cacheStrategy(req(`${scope}assets/index-abc123.js`), scope)).toBe("cache-first");
  });

  it("serves other same-scope files such as the manifest network-first", () => {
    expect(cacheStrategy(req(`${scope}manifest.webmanifest`), scope)).toBe("network-first");
  });

  it("never touches API calls or other origins", () => {
    expect(cacheStrategy(req("https://api.anthropic.com/v1/messages", { method: "POST" }), scope)).toBe("bypass");
    expect(cacheStrategy(req("https://cdn.jsdelivr.net/npm/x.wasm"), scope)).toBe("bypass");
  });

  it("ignores non-GET requests even on the same origin", () => {
    expect(cacheStrategy(req(`${scope}assets/a.js`, { method: "POST" }), scope)).toBe("bypass");
  });

  it("ignores same-origin paths outside the app scope", () => {
    expect(cacheStrategy(req("https://user.github.io/other-app/index.html", { mode: "navigate" }), scope)).toBe("bypass");
  });
});
