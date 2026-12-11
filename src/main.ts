/**
 * Composition root: wires infrastructure adapters into the application
 * layer and the UI. No business logic lives here.
 */
import { HalController, type HalState } from "./application/halController";
import { missingRequirements, type Settings } from "./domain/settings";
import { browserAdvice, setupComplete, setupItems, speechCheckLine, speechSignature } from "./domain/setupCheck";
import { AudioEngine } from "./infrastructure/audio/audioEngine";
import { sensitivityToThreshold } from "./infrastructure/audio/levels";
import { ClaudeLanguageModel } from "./infrastructure/anthropic/claudeLanguageModel";
import { OpenRouterLanguageModel } from "./infrastructure/openrouter/openRouterLanguageModel";
import { fetchOpenRouterModels } from "./infrastructure/openrouter/openRouterModels";
import { RoutingLanguageModel } from "./infrastructure/routingLanguageModel";
import { CameraObserver } from "./infrastructure/camera/cameraObserver";
import { detectCapabilities } from "./infrastructure/platform/capabilities";
import { registerServiceWorker } from "./infrastructure/pwa/registerServiceWorker";
import { SettingsStore } from "./infrastructure/storage/settingsStore";
import { RoutingRecognizer } from "./infrastructure/stt/routingRecognizer";
import { WebSpeechRecognizer } from "./infrastructure/stt/webSpeechRecognizer";
import { WhisperRecognizer } from "./infrastructure/stt/whisperRecognizer";
import { availableBrowserVoices, BrowserSynthesizer } from "./infrastructure/tts/browserSynthesizer";
import { HttpSynthesizer } from "./infrastructure/tts/httpSynthesizer";
import { RoutingSynthesizer } from "./infrastructure/tts/routingSynthesizer";
import { elevenLabsSpeechRequest, openAiSpeechRequest } from "./infrastructure/tts/speechRequests";
import { requireElement } from "./ui/dom";
import { EyeView } from "./ui/eyeView";
import { LensReflection } from "./ui/lensReflection";
import { SettingsDialog } from "./ui/settingsDialog";
import { SetupView } from "./ui/setupView";
import { TranscriptView } from "./ui/transcriptView";

const $ = <T extends HTMLElement>(sel: string) => requireElement<T>(sel);

registerServiceWorker();

// ---------- state & adapters ----------
const store = new SettingsStore(localStorage, sessionStorage);
let settings: Settings = store.load();
const getSettings = () => settings;

const audio = new AudioEngine();
const camera = new CameraObserver(getSettings);
const whisper = new WhisperRecognizer(audio, getSettings);
const recognizer = new RoutingRecognizer(getSettings, {
  browser: new WebSpeechRecognizer(getSettings),
  openai: whisper,
  groq: whisper,
});
const synthesizer = new RoutingSynthesizer(getSettings, {
  openai: new HttpSynthesizer("OpenAI", audio, getSettings, openAiSpeechRequest),
  elevenlabs: new HttpSynthesizer("ElevenLabs", audio, getSettings, elevenLabsSpeechRequest),
  browser: new BrowserSynthesizer(getSettings),
});

// ---------- UI ----------
const statusEl = $("#status");
const interimEl = $("#interim");
const toastEl = $("#toast");
const cueEl = $("#cue");
const videoEl = $<HTMLVideoElement>("#camera");
const transcript = new TranscriptView($<HTMLOListElement>("#transcript-list"));

const STATUS: Record<HalState, string> = {
  off: "Touch the eye to activate HAL.",
  listening: "Listening",
  thinking: "Processing",
  speaking: "HAL is speaking · touch to interrupt",
};

let toastTimer: number | undefined;
function toast(message: string): void {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), 7000);
}

const controller = new HalController({
  recognizer,
  languageModel: new RoutingLanguageModel(getSettings, {
    anthropic: new ClaudeLanguageModel(getSettings),
    openrouter: new OpenRouterLanguageModel(getSettings),
  }),
  synthesizer,
  observer: { observe: () => camera.observe() },
  settings: getSettings,
  events: {
    onState(state) {
      document.body.dataset.state = state;
      statusEl.textContent = STATUS[state];
      if (state !== "listening") interimEl.textContent = "";
      $("#eye").setAttribute("aria-label", state === "off" ? "Switch HAL on" : "Interrupt HAL");
    },
    onInterim: (text) => (interimEl.textContent = text),
    onTranscript(role, text) {
      transcript.add(role, text, settings.userName);
      interimEl.textContent = role === "user" ? `“${text}”` : "";
    },
    onError: toast,
  },
});

const eye = new EyeView(document.documentElement, $("#eye"), () => ({
  state: controller.state,
  levels: { mic: audio.micLevel(), out: audio.outputLevel() },
  cues: camera.running ? camera.cues : null,
}));
eye.start();

new LensReflection(
  $<HTMLCanvasElement>(".eye__reflection"),
  () => (camera.running ? videoEl : null),
  () => settings.lensReflection,
).start();

const dialog = new SettingsDialog($<HTMLDialogElement>("#settings"), {
  onSave(next) {
    // The speech check result has no form field; keep it (it is tied to the speech setup anyway).
    settings = { ...next, speechCheck: settings.speechCheck };
    store.save(settings);
    applyAudioSettings();
    if (controller.state === "off") {
      statusEl.textContent = missingRequirements(settings).length > 0 ? "Configure me first: ⚙ below." : STATUS.off;
    }
  },
  async onTestVoice(draft) {
    const previous = settings;
    settings = draft;
    try {
      await audio.unlock();
      applyAudioSettings();
      const line =
        draft.language === "de-DE"
          ? `Guten Abend, ${draft.userName}. Ich bin ein HAL 9000 Computer. Ich bin voll funktionsfähig.`
          : `Good evening, ${draft.userName}. I am a HAL 9000 computer. I am completely operational.`;
      const speech = await synthesizer.prepare(line, new AbortController().signal);
      await speech.play(new AbortController().signal);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      settings = previous;
      applyAudioSettings();
    }
  },
  onClose() {
    if (setup.isOpen) refreshSetup();
  },
  openRouterModels: () => fetchOpenRouterModels(),
  browserVoices: (lang) => availableBrowserVoices(lang).map((v) => ({ name: v.name, lang: v.lang })),
});

// ---------- system check ----------
const setup = new SetupView($<HTMLDialogElement>("#setup"), {
  onOpenSettings: () => dialog.open(settings),
  onRunCheck: () => void runSpeechCheck(),
});

function openSetup(): void {
  const caps = detectCapabilities();
  setup.open(setupItems(settings, caps), browserAdvice(caps));
}

function refreshSetup(): void {
  const caps = detectCapabilities();
  setup.render(setupItems(settings, caps), browserAdvice(caps));
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** HAL speaks a sentence, then listens once: tests voice and ears with the real providers. */
async function runSpeechCheck(): Promise<void> {
  const items = setupItems(settings, detectCapabilities());
  const ready = (id: string) => items.find((i) => i.id === id)?.status === "ready";
  const checked = settings;
  let voiceOk = false;
  let earsOk = false;
  setup.busy(true);
  try {
    await audio.unlock();
    applyAudioSettings();
    if (ready("voice")) {
      setup.mark("voice", "testing", "HAL is speaking …");
      try {
        const speech = await synthesizer.prepare(speechCheckLine(settings), new AbortController().signal);
        await speech.play(new AbortController().signal);
        voiceOk = true;
        setup.mark("voice", "passed", "HAL spoke. If you heard nothing, check the volume and output device.");
      } catch (e) {
        setup.mark("voice", "failed", errorText(e));
      }
    }
    if (ready("ears")) {
      setup.mark("ears", "testing", "Listening … say a short sentence.");
      const timeout = AbortSignal.timeout(12_000);
      try {
        if (settings.sttProvider !== "browser") await audio.microphone();
        const heard = await recognizer.listen(timeout, (text) =>
          setup.mark("ears", "testing", text ? `“${text}”` : "Listening …"),
        );
        earsOk = Boolean(heard);
        if (heard) setup.mark("ears", "passed", `Heard: “${heard}”`);
        else setup.mark("ears", "failed", "Nothing heard. Check the microphone and speak a little louder.");
      } catch (e) {
        const denied = e instanceof DOMException && e.name === "NotAllowedError";
        setup.mark("ears", "failed", denied ? "Microphone access was denied. Allow it in the address bar." : errorText(e));
      }
    }
  } finally {
    setup.busy(false);
  }
  if (voiceOk && earsOk && settings === checked) {
    settings = { ...settings, speechCheck: speechSignature(settings) };
    store.save(settings);
    if (missingRequirements(settings).length === 0) {
      setup.setDone(true);
      statusEl.textContent = STATUS[controller.state];
    }
  }
}

function applyAudioSettings(): void {
  audio.pitch = settings.pitch;
  try {
    audio.setHalFilter(settings.halFilter);
  } catch {
    /* audio not unlocked yet – applied on unlock */
  }
}
applyAudioSettings();

// ---------- actions ----------
async function powerOn(): Promise<void> {
  const missing = missingRequirements(settings);
  if (missing.length > 0) {
    openSetup();
    return;
  }
  try {
    await audio.unlock();
    applyAudioSettings();
    await audio.microphone();
  } catch {
    toast("I cannot hear you without a microphone. Please allow access.");
    return;
  }
  eye.boot();
  if (settings.cameraEnabled) void toggleCamera(true);
  await controller.start();
}

function powerOff(): void {
  controller.stop();
  camera.stop();
  $("#btn-camera").setAttribute("aria-pressed", "false");
}

function onEye(): void {
  if (controller.state === "off") void powerOn();
  else if (controller.state === "thinking" || controller.state === "speaking") controller.interrupt();
}

async function toggleCamera(force?: boolean): Promise<void> {
  const on = force ?? !camera.running;
  const btn = $("#btn-camera");
  if (!on) {
    camera.stop();
    btn.setAttribute("aria-pressed", "false");
    return;
  }
  try {
    cueEl.textContent = "Starting camera …";
    await camera.start(videoEl);
    btn.setAttribute("aria-pressed", "true");
    cueEl.textContent = "";
    camera.analysis.catch((e: unknown) =>
      toast(
        `Expression and gesture recognition unavailable: ${
          e instanceof Error ? e.message : "models could not be loaded (network/firewall?)"
        }`,
      ),
    );
  } catch (e) {
    camera.stop();
    cueEl.textContent = "";
    toast(`Camera unavailable: ${e instanceof Error ? e.message : String(e)}`);
  }
}

const GESTURE_LABEL: Record<string, string> = {
  Open_Palm: "✋ Stop",
  Thumb_Up: "👍",
  Thumb_Down: "👎",
  Victory: "✌",
  Pointing_Up: "☝",
  Closed_Fist: "✊",
  ILoveYou: "🤟",
};

let cueTimer: number | undefined;
camera.onEvent((event) => {
  if (!event.startsWith("gesture:")) return;
  const gesture = event.slice("gesture:".length);
  eye.pulse();
  cueEl.textContent = GESTURE_LABEL[gesture] ?? gesture;
  clearTimeout(cueTimer);
  cueTimer = window.setTimeout(() => (cueEl.textContent = ""), 1500);
  const busy = controller.state === "thinking" || controller.state === "speaking";
  if (gesture === "Open_Palm" && settings.gestureInterrupt && busy) controller.interrupt();
});

// Barge-in: interrupt HAL when the user talks over it (needs echo cancellation/headphones).
let loudSince = 0;
setInterval(() => {
  if (!settings.bargeIn || controller.state !== "speaking") {
    loudSince = 0;
    return;
  }
  const loud = audio.micLevel() > sensitivityToThreshold(settings.micSensitivity) * 2.5;
  const now = performance.now();
  if (!loud) loudSince = 0;
  else if (!loudSince) loudSince = now;
  else if (now - loudSince > 300) {
    loudSince = 0;
    controller.interrupt();
  }
}, 30);

// ---------- wiring ----------
$("#eye").addEventListener("click", onEye);
$("#btn-power").addEventListener("click", () => (controller.state === "off" ? void powerOn() : powerOff()));
$("#btn-camera").addEventListener("click", () => void toggleCamera());
$("#btn-settings").addEventListener("click", () => dialog.open(settings));
$("#btn-reset").addEventListener("click", () => {
  controller.resetConversation();
  transcript.clear();
  toast("Conversation reset.");
});
$("#btn-transcript").addEventListener("click", (e) => {
  const panel = $("#transcript");
  panel.hidden = !panel.hidden;
  (e.currentTarget as HTMLElement).setAttribute("aria-pressed", String(!panel.hidden));
});
document.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || $<HTMLDialogElement>("#settings").open) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  e.preventDefault();
  onEye();
});
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => undefined;

if (missingRequirements(settings).length > 0) {
  statusEl.textContent = "Configure me first: ⚙ below.";
}
// Not set up yet (keys missing or speech never checked): run the system check right away.
if (!setupComplete(settings)) openSetup();
