/**
 * End-to-end smoke test in a real (headless) Chromium.
 * Fake microphone + mocked provider APIs: Groq (STT) → Claude (SSE) → OpenAI (TTS).
 * Usage: npm run build && npm run e2e   (needs the `playwright` package/browser)
 */
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { createRequire } from "node:module";

// require() also honours NODE_PATH, so a globally installed Playwright works too.
const { chromium } = createRequire(import.meta.url)("playwright");

const DIST = new URL("../dist/", import.meta.url).pathname;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".map": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml" };
const server = createServer(async (req, res) => {
  const path = join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  try {
    res.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream" });
    res.end(await readFile(path));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(4173, r));

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };

function silentWav(ms = 300, rate = 24000) {
  const n = Math.floor((rate * ms) / 1000);
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  return b;
}

function sse(texts) {
  const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  return (
    ev("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 1 } } }) +
    ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } }) +
    texts.map((t) => ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: t } })).join("") +
    ev("content_block_stop", { index: 0 }) +
    ev("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } }) +
    ev("message_stop", {})
  );
}

// Chromium's default fake mic only emits short beeps (correctly ignored by the VAD as clicks),
// so feed a "voice": 1.2 s of modulated tone followed by 2 s of silence, looped.
function utteranceWav(rate = 16000) {
  const voiced = Math.floor(rate * 1.2);
  const total = voiced + rate * 2;
  const b = silentWav(0, rate);
  const data = Buffer.alloc(total * 2);
  for (let i = 0; i < voiced; i++) {
    const t = i / rate;
    const v = Math.sin(2 * Math.PI * 180 * t) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 4 * t)) * 0.6;
    data.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  const header = b.subarray(0, 44);
  header.writeUInt32LE(36 + data.length, 4);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}
const fakeVoice = join(tmpdir(), "hal-e2e-voice.wav");
await writeFile(fakeVoice, utteranceWav());

const browser = await chromium.launch({
  args: [`--use-file-for-fake-audio-capture=${fakeVoice}`, "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
});
const context = await browser.newContext({ permissions: ["microphone", "camera"], deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));

const calls = { stt: 0, claude: [], tts: [] };
await page.route("https://api.groq.com/**", (route) => {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  calls.stt++;
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ text: "Hello HAL, how are you?" }) });
});
await page.route("https://api.anthropic.com/**", (route) => {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  calls.claude.push({ headers: route.request().headers(), body: JSON.parse(route.request().postData()) });
  return route.fulfill({ status: 200, headers: cors, contentType: "text/event-stream", body: sse(["Good evening, Dave. ", "I am feeling ", "excellent."]) });
});
await page.route("https://api.openai.com/**", (route) => {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  calls.tts.push(JSON.parse(route.request().postData()).input);
  return route.fulfill({ status: 200, headers: cors, contentType: "audio/wav", body: silentWav() });
});

await page.addInitScript(() => {
  localStorage.setItem("hal9000.settings", JSON.stringify({
    anthropicKey: "sk-ant-test", openaiKey: "sk-test", groqKey: "gsk-test",
    sttProvider: "groq", ttsProvider: "openai", greeting: false, micSensitivity: 1, silenceMs: 400,
    mcpServers: [{ name: "Notes", url: "https://mcp.example.com/mcp", token: "t0k" }],
  }));
});

await page.goto("http://localhost:4173/");

// First start: the speech setup was never checked, so the system check opens right away.
const setupOpenedAtStart = await page.waitForSelector("#setup[open]", { timeout: 5000 }).then(() => true, () => false);
const hintHiddenWithKey = await page.$eval("[data-openrouter-hint]", (el) => el.hidden);
await page.click("#btn-setup-test");
await page.waitForSelector('#setup [data-item="ears"][data-status="passed"]', { timeout: 20000 });
const speechCheck = await page.evaluate(() => ({
  voice: document.querySelector('#setup [data-item="voice"]')?.dataset.status,
  ears: document.querySelector('#setup [data-item="ears"] .checklist__detail')?.textContent,
  button: document.querySelector("#btn-setup-test")?.textContent,
  ttsLine: null,
}));
speechCheck.ttsLine = calls.tts[0];
await page.screenshot({ path: process.env.SHOT_SETUP ?? "/tmp/hal-setup.png" });
await page.click("#btn-setup-test"); // "Done"
const storedCheck = await page.evaluate(() => JSON.parse(localStorage.getItem("hal9000.settings") ?? "{}").speechCheck);
const setupClosed = await page.$eval("#setup", (d) => !d.open);
calls.tts.length = 0;
calls.stt = 0;

await page.screenshot({ path: process.env.SHOT_OFF ?? "/tmp/hal-off.png" });
await page.click("#eye");
try {
  await page.waitForFunction(() => document.querySelectorAll("#transcript-list li").length >= 2, null, { timeout: 20000 });
} catch (e) {
  const debug = await page.evaluate(() => ({
    state: document.body.dataset.state,
    status: document.querySelector("#status")?.textContent,
    toast: document.querySelector("#toast")?.textContent,
    log: [...document.querySelectorAll("#transcript-list li")].map((l) => l.textContent),
  }));
  console.error(JSON.stringify({ debug, calls: { stt: calls.stt, claude: calls.claude.length, tts: calls.tts }, errors }, null, 2));
  throw e;
}
// Mic state is spelled out, the live badge and level meter show while recording.
const live = await page.evaluate(() => ({
  mic: document.querySelector("#btn-mic")?.dataset.device,
  micLabel: document.querySelector("#btn-mic .label")?.textContent,
  camLabel: document.querySelector("#btn-camera .label")?.textContent,
  badge: !document.querySelector("#live")?.hidden && !document.querySelector('[data-live="mic"]')?.hidden,
  meter: !document.querySelector("#mic-meter")?.hidden,
  dialog: document.querySelector("#permissions")?.open,
}));
await page.click("#btn-transcript");
await page.waitForTimeout(400);
await page.screenshot({ path: process.env.SHOT_ON ?? "/tmp/hal-on.png" });

// Installability: manifest with icons, and a service worker controlling the app.
const pwa = await page.evaluate(async () => {
  const link = document.querySelector('link[rel="manifest"]');
  const manifest = link ? await (await fetch(link.href)).json() : null;
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 5000))]);
  return { manifest, swActive: Boolean(reg?.active) };
});
const iconSizes = (pwa.manifest?.icons ?? []).map((i) => i.sizes);

// Layout: the camera reflection covers the whole lens glass instead of showing as a small picture.
const layout = await page.evaluate(() => {
  const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
  const glass = box(".eye__glass");
  const refl = box(".eye__reflection");
  return { glass: glass && [glass.x, glass.y, glass.width, glass.height], refl: refl && [refl.x, refl.y, refl.width, refl.height] };
});
const sameBox = (a, b) => Boolean(a && b) && a.every((v, i) => Math.abs(v - b[i]) < 2);

// Turn the camera on too, so switching off must stop both devices.
// The face/gesture models are not needed here: hold their downloads so no network error is logged.
await page.route(/cdn\.jsdelivr\.net|storage\.googleapis\.com\/mediapipe/, () => new Promise(() => {}));
await page.click("#btn-camera");
const cameraWasOn = await page.waitForFunction(() => document.querySelector("#btn-camera")?.dataset.device === "on", null, { timeout: 5000 }).then(() => true, () => false);
// Tapping the eye while HAL listens switches it off, releasing the mic and hiding the live indicators.
await page.click("#btn-transcript");
await page.waitForFunction(() => document.body.dataset.state === "listening", null, { timeout: 10000 });
await page.click("#eye");
await page.waitForTimeout(200);
const afterOff = await page.evaluate(() => ({
  mic: document.querySelector("#btn-mic")?.dataset.device,
  camera: document.querySelector("#btn-camera")?.dataset.device,
  state: document.body.dataset.state,
  badge: !document.querySelector("#live")?.hidden,
  meter: !document.querySelector("#mic-meter")?.hidden,
}));

const transcript = await page.$$eval("#transcript-list li", (lis) => lis.map((l) => `${l.dataset.role}: ${l.textContent}`));
const req = calls.claude[0];
const checks = {
  "system check opens on first start": setupOpenedAtStart,
  "no OpenRouter hint when a key is set": hintHiddenWithKey,
  "speech check: HAL speaks, then hears the user":
    speechCheck.voice === "passed" && speechCheck.ears === "Heard: “Hello HAL, how are you?”" &&
    /^Good evening, Dave\. This is a speech check/.test(speechCheck.ttsLine ?? ""),
  "speech check passed is remembered": storedCheck === "groq|openai|en-US" && speechCheck.button === "Done" && setupClosed,
  "user transcript shown": transcript[0] === "user: Hello HAL, how are you?",
  "HAL answer shown": transcript[1] === "hal: Good evening, Dave. I am feeling excellent.",
  "speech synthesized sentence by sentence": JSON.stringify(calls.tts) === JSON.stringify(["Good evening, Dave.", "I am feeling excellent."]),
  "browser access header sent": req?.headers["anthropic-dangerous-direct-browser-access"] === "true",
  "MCP beta + fallback beta sent": /mcp-client-2025-11-20/.test(req?.headers["anthropic-beta"] ?? "") && /server-side-fallback/.test(req?.headers["anthropic-beta"] ?? ""),
  "MCP server wired": req?.body.mcp_servers?.[0]?.name === "notes" && req?.body.tools?.[0]?.type === "mcp_toolset",
  "model + effort": req?.body.model === "claude-opus-5-5" && req?.body.output_config?.effort === "low",
  "streaming": req?.body.stream === true,
  "installable manifest": pwa.manifest?.display === "standalone" && iconSizes.includes("192x192") && iconSizes.includes("512x512"),
  "service worker active": pwa.swActive,
  "reflection fills the lens": sameBox(layout.glass, layout.refl),
  "granted mic: no permission prompt": live.dialog === false,
  "mic shown as on while listening": live.mic === "on" && live.micLabel === "Mic on" && live.camLabel === "Camera off",
  "live badge + level meter while recording": live.badge && live.meter,
  "tapping the eye switches HAL off, stopping mic and camera": cameraWasOn && afterOff.state === "off" && afterOff.mic === "off" && afterOff.camera === "off" && !afterOff.badge && !afterOff.meter,
  "no page errors": errors.length === 0,
};
console.log(JSON.stringify({ transcript, sttCalls: calls.stt, tts: calls.tts, errors }, null, 2));

// Second run: the same voice loop through OpenRouter (OpenAI-compatible SSE).
const orPage = await context.newPage();
orPage.on("pageerror", (e) => errors.push(`pageerror (openrouter): ${e.message}`));
const orCalls = [];
await orPage.route("https://api.groq.com/**", (route) => {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ text: "Open the pod bay doors." }) });
});
await orPage.route("https://api.openai.com/**", (route) => {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  return route.fulfill({ status: 200, headers: cors, contentType: "audio/wav", body: silentWav() });
});
await orPage.route("https://openrouter.ai/**", (route) => {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  orCalls.push({ headers: route.request().headers(), body: JSON.parse(route.request().postData()) });
  const chunk = (delta, finish = null) => `data: ${JSON.stringify({ choices: [{ delta, finish_reason: finish }] })}\n\n`;
  const body = ": OPENROUTER PROCESSING\n\n" + chunk({ content: "I'm sorry, Dave. " }) + chunk({ content: "I'm afraid I can't do that." }) + chunk({}, "stop") + "data: [DONE]\n\n";
  return route.fulfill({ status: 200, headers: cors, contentType: "text/event-stream", body });
});
await orPage.addInitScript(() => {
  localStorage.setItem("hal9000.settings", JSON.stringify({
    llmProvider: "openrouter", openrouterKey: "sk-or-test", openaiKey: "sk-test", groqKey: "gsk-test",
    sttProvider: "groq", ttsProvider: "openai", greeting: false, micSensitivity: 1, silenceMs: 400,
    speechCheck: "groq|openai|en-US",
  }));
});
await orPage.goto("http://localhost:4173/");
await orPage.click("#eye");
await orPage.waitForFunction(() => document.querySelectorAll("#transcript-list li").length >= 2, null, { timeout: 20000 });
const orTranscript = await orPage.$$eval("#transcript-list li", (lis) => lis.map((l) => `${l.dataset.role}: ${l.textContent}`));
const orReq = orCalls[0];
checks["OpenRouter: answer shown"] = orTranscript[1] === "hal: I'm sorry, Dave. I'm afraid I can't do that.";
checks["OpenRouter: bearer key + default model + streaming"] =
  orReq?.headers.authorization === "Bearer sk-or-test" && orReq?.body.model === "anthropic/claude-sonnet-5.5" && orReq?.body.stream === true;
checks["OpenRouter: system prompt first"] = orReq?.body.messages?.[0]?.role === "system";
checks["OpenRouter: no system check once set up"] = await orPage.$eval("#setup", (d) => !d.open);

// Fresh install: no keys. The check opens and points to OpenRouter; so does trying to switch HAL on.
const newcomer = await (await browser.newContext({ deviceScaleFactor: 1 })).newPage();
newcomer.on("pageerror", (e) => errors.push(`pageerror (newcomer): ${e.message}`));
await newcomer.goto("http://localhost:4173/");
await newcomer.waitForSelector("#setup[open]", { timeout: 5000 });
const newcomerBrain = await newcomer.evaluate(() => ({
  status: document.querySelector('#setup [data-item="brain"]')?.dataset.status,
  hint: !document.querySelector("[data-openrouter-hint]")?.hidden,
  link: document.querySelector("[data-openrouter-hint] a")?.getAttribute("href"),
}));
await newcomer.screenshot({ path: process.env.SHOT_FRESH ?? "/tmp/hal-newcomer.png" });
await newcomer.click("#btn-setup-later");
await newcomer.click("#eye");
const reopenedOnActivate = await newcomer.waitForSelector("#setup[open]", { timeout: 3000 }).then(() => true, () => false);
checks["fresh install: OpenRouter account suggested"] =
  newcomerBrain.status === "missing" && newcomerBrain.hint && newcomerBrain.link === "https://openrouter.ai/";
checks["fresh install: activating HAL opens the check"] = reopenedOnActivate;

// Third run: "Test voice" in the settings shows a countdown, and a second press cuts off the first sample.
const vtPage = await context.newPage();
vtPage.on("pageerror", (e) => errors.push(`pageerror (voice test): ${e.message}`));
const vtInputs = [];
await vtPage.route("https://api.openai.com/**", (route) => {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  vtInputs.push(JSON.parse(route.request().postData()).voice);
  return route.fulfill({ status: 200, headers: cors, contentType: "audio/wav", body: silentWav(3000) });
});
await vtPage.addInitScript(() => {
  localStorage.setItem("hal9000.settings", JSON.stringify({ anthropicKey: "sk-ant-test", openaiKey: "sk-test", ttsProvider: "openai", halFilter: false, speechCheck: "browser|openai|en-US" }));
});
await vtPage.goto("http://localhost:4173/");
await vtPage.click("#btn-settings");
await vtPage.click("#btn-test-voice");
await vtPage.waitForFunction(() => /left$/.test(document.querySelector("#voice-test-time")?.textContent ?? ""), null, { timeout: 5000 });
const firstLabel = await vtPage.textContent("#voice-test-time");
await vtPage.waitForTimeout(1200);
const laterLabel = await vtPage.textContent("#voice-test-time");
const voiceSelect = await vtPage.$('select[data-setting="openaiVoice"]');
if (voiceSelect) await voiceSelect.selectOption({ index: 1 });
await vtPage.click("#btn-test-voice");
await vtPage.waitForFunction(() => document.querySelector("#voice-test-time")?.textContent === "0:03 left", null, { timeout: 5000 });
await vtPage.waitForFunction(() => document.querySelector("#voice-test-time")?.textContent === "", null, { timeout: 6000 });
const barHidden = await vtPage.$eval("#voice-test-progress", (el) => el.hidden);
checks["Voice test: countdown shown"] = firstLabel === "0:03 left" && /^0:0[12] left$/.test(laterLabel ?? "");
checks["Voice test: second press restarts with the new voice"] = vtInputs.length === 2 && (!voiceSelect || vtInputs[0] !== vtInputs[1]);
checks["Voice test: progress hidden when done"] = barHidden;

// Fourth run: the default HAL voice asks for private-use consent, then speaks with the real model in the browser.
const VOICE_FILES = join(tmpdir(), "hal-e2e-voice-model");
const PIPER_BUILD = new URL("../node_modules/@diffusionstudio/piper-wasm/build/", import.meta.url).pathname;
async function voiceFile(url) {
  const path = join(VOICE_FILES, url.split("/").pop());
  try {
    return await readFile(path);
  } catch {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`voice download failed: ${res.status} ${url}`);
    const body = Buffer.from(await res.arrayBuffer());
    await (await import("node:fs/promises")).mkdir(VOICE_FILES, { recursive: true });
    await writeFile(path, body);
    return body;
  }
}
async function halVoicePage(init, setup = async () => undefined) {
  const p = await context.newPage();
  await setup(p);
  p.on("pageerror", (e) => errors.push(`pageerror (hal voice): ${e.message}`));
  await p.route("https://raw.githubusercontent.com/dividebysandwich/**", async (route) =>
    route.fulfill({ status: 200, headers: cors, body: await voiceFile(route.request().url()) }));
  await p.route("https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/*", async (route) =>
    route.fulfill({ status: 200, headers: cors, body: await readFile(PIPER_BUILD + route.request().url().split("/").pop()) }));
  await p.addInitScript(init);
  await p.goto("http://localhost:4173/");
  return p;
}
const halPage = await halVoicePage(() => {
  localStorage.removeItem("hal9000.halVoiceConsent");
  localStorage.setItem("hal9000.settings", JSON.stringify({ anthropicKey: "sk-ant-test", speechCheck: "browser|hal|en-US" }));
  window.__speech = [];
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = async function (data, ...rest) {
    const buffer = await decode.call(this, data, ...rest);
    const pcm = buffer.getChannelData(0);
    window.__speech.push({ seconds: buffer.duration, rms: Math.sqrt(pcm.reduce((a, v) => a + v * v, 0) / pcm.length) });
    return buffer;
  };
});
await halPage.click("#btn-settings");
await halPage.click("#btn-test-voice");
const halNotice = await halPage.waitForSelector("#hal-voice-notice[open]", { timeout: 5000 }).then(() => true, () => false);
await halPage.click('#hal-voice-notice button[value="accept"]');
const halSpoke = await halPage.waitForFunction(() => window.__speech.length > 0, null, { timeout: 90000 }).then(() => true, () => false);
const halSpeech = await halPage.evaluate(() => window.__speech[0]);
await halPage.click("#btn-test-voice"); // a second sample: no second notice, voice already loaded
const halAgain = await halPage.waitForFunction(() => window.__speech.length > 1, null, { timeout: 30000 }).then(() => true, () => false);
const consentStored = await halPage.evaluate(() => localStorage.getItem("hal9000.halVoiceConsent"));
checks["HAL voice: private-use notice before the download"] = halNotice && consentStored === "1";
checks["HAL voice: speaks in the browser"] = halSpoke && halSpeech?.seconds > 2 && halSpeech?.rms > 0.01;
checks["HAL voice: second sample without asking again"] = halAgain;
await halPage.close();

// German uses HAL's voice too (the browser voice would never decode audio).
const germanPage = await halVoicePage(() => {
  localStorage.setItem("hal9000.halVoiceConsent", "1");
  localStorage.setItem("hal9000.settings", JSON.stringify({ anthropicKey: "sk-ant-test", language: "de-DE", speechCheck: "browser|hal|de-DE" }));
  window.__decoded = 0;
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (...args) {
    window.__decoded++;
    return decode.apply(this, args);
  };
});
await germanPage.click("#btn-settings");
await germanPage.click("#btn-test-voice");
checks["HAL voice: speaks German with HAL's voice"] = await germanPage
  .waitForFunction(() => window.__decoded > 0, null, { timeout: 60000 })
  .then(() => true, () => false);
await germanPage.close();

// Asked to switch to English, HAL answers in English: the HAL voice pronounces it as English, not German.
const switchPage = await halVoicePage(() => {
  localStorage.setItem("hal9000.halVoiceConsent", "1");
  localStorage.setItem("hal9000.settings", JSON.stringify({
    anthropicKey: "sk-ant-test", groqKey: "gsk-test", sttProvider: "groq", language: "de-DE",
    greeting: false, micSensitivity: 1, silenceMs: 400, speechCheck: "groq|hal|de-DE",
  }));
  window.__voiceLanguages = [];
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (message, ...rest) {
    if (message && typeof message.text === "string" && message.text) window.__voiceLanguages.push([message.language, message.text]);
    return post.call(this, message, ...rest);
  };
}, async (p) => {
  await p.route("https://api.groq.com/**", (route) => route.request().method() === "OPTIONS"
    ? route.fulfill({ status: 204, headers: cors })
    : route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ text: "Bitte sprich ab jetzt Englisch." }) }));
  await p.route("https://api.anthropic.com/**", (route) => route.request().method() === "OPTIONS"
    ? route.fulfill({ status: 204, headers: cors })
    : route.fulfill({ status: 200, headers: cors, contentType: "text/event-stream", body: sse(["Of course, Dave. ", "I will speak English from now on."]) }));
});
await switchPage.click("#eye");
await switchPage.waitForFunction(() => window.__voiceLanguages.length >= 2, null, { timeout: 60000 }).catch(() => undefined);
const voiceLanguages = await switchPage.evaluate(() => window.__voiceLanguages);
checks["HAL voice: English reply pronounced as English while the speech language is German"] =
  voiceLanguages.length >= 2 && voiceLanguages.every(([language]) => language === "en-US");
console.log(JSON.stringify({ voiceLanguages }));
await switchPage.close();

const declinePage = await halVoicePage(() => {
  localStorage.removeItem("hal9000.halVoiceConsent");
  localStorage.setItem("hal9000.settings", JSON.stringify({ anthropicKey: "sk-ant-test", speechCheck: "browser|hal|en-US" }));
});
await declinePage.click("#btn-settings");
await declinePage.click("#btn-test-voice");
await declinePage.waitForSelector("#hal-voice-notice[open]", { timeout: 5000 });
await declinePage.click('#hal-voice-notice button[value="browser"]');
await declinePage.waitForTimeout(300);
const declined = await declinePage.evaluate(() => JSON.parse(localStorage.getItem("hal9000.settings") ?? "{}").ttsProvider);
checks["HAL voice: declining switches to the browser voice"] = declined === "browser";
await declinePage.close();
console.log(JSON.stringify({ voiceTest: { firstLabel, laterLabel, vtInputs } }));

checks["no page errors"] = errors.length === 0;
// First run without a granted mic: HAL explains access before the browser asks.
const fresh = await browser.newContext({ deviceScaleFactor: 1 });
const freshPage = await fresh.newPage();
await freshPage.addInitScript(() => {
  localStorage.setItem("hal9000.settings", JSON.stringify({
    anthropicKey: "sk-ant-test", openaiKey: "sk-test", groqKey: "gsk-test",
    sttProvider: "groq", ttsProvider: "openai", greeting: false, speechCheck: "groq|openai|en-US",
  }));
});
await freshPage.goto("http://localhost:4173/");
const micPermission = await freshPage.evaluate(async () => (await navigator.permissions.query({ name: "microphone" })).state);
await freshPage.click("#eye");
const promptShown = await freshPage.waitForFunction(() => document.querySelector("#permissions")?.open, null, { timeout: 3000 }).then(() => true, () => false);
if (promptShown) await freshPage.screenshot({ path: process.env.SHOT_PROMPT ?? "/tmp/hal-permissions.png" });
await freshPage.click('#permissions button[value="mic"]').catch(() => undefined);
await fresh.grantPermissions(["microphone"]);
const micOnAfterPrompt = await freshPage.waitForFunction(() => document.querySelector("#btn-mic")?.dataset.device === "on", null, { timeout: 5000 }).then(() => true, () => false);
checks["first run: permission prompt explains access"] = micPermission !== "prompt" || promptShown;
checks["first run: mic on after choosing \"Mic only\""] = !promptShown || micOnAfterPrompt;
await fresh.close();

let ok = true;
for (const [name, pass] of Object.entries(checks)) {
  console.log(`${pass ? "✓" : "✗"} ${name}`);
  ok &&= pass;
}
await browser.close();
server.close();
process.exit(ok ? 0 : 1);
