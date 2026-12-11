/**
 * Composition root: wires infrastructure adapters into the application
 * layer and the UI. No business logic lives here.
 */
import { eyeAction, eyeLabel } from "./application/eyeAction";
import { HalController, type HalState } from "./application/halController";
import { VoicePreview } from "./application/voicePreview";
import { classifyMediaError, mediaErrorMessage, permissionPrompt } from "./domain/mediaAccess";
import { effectivePitch, missingRequirements, type Settings } from "./domain/settings";
import { SpokenLanguageTracker } from "./domain/textLanguage";
import { browserAdvice, setupComplete, setupItems, speechCheckLine, speechSignature } from "./domain/setupCheck";
import { AudioEngine } from "./infrastructure/audio/audioEngine";
import { sensitivityToThreshold } from "./infrastructure/audio/levels";
import { ClaudeLanguageModel } from "./infrastructure/anthropic/claudeLanguageModel";
import { OpenRouterLanguageModel } from "./infrastructure/openrouter/openRouterLanguageModel";
import { fetchOpenRouterModels } from "./infrastructure/openrouter/openRouterModels";
import { RoutingLanguageModel } from "./infrastructure/routingLanguageModel";
import { CameraObserver } from "./infrastructure/camera/cameraObserver";
import { onboarding, queryPermission, requestAccess } from "./infrastructure/mediaPermissions";
import { detectCapabilities } from "./infrastructure/platform/capabilities";
import { registerServiceWorker } from "./infrastructure/pwa/registerServiceWorker";
import { SettingsStore } from "./infrastructure/storage/settingsStore";
import { RoutingRecognizer } from "./infrastructure/stt/routingRecognizer";
import { WebSpeechRecognizer } from "./infrastructure/stt/webSpeechRecognizer";
import { WhisperRecognizer } from "./infrastructure/stt/whisperRecognizer";
import { availableBrowserVoices, BrowserSynthesizer } from "./infrastructure/tts/browserSynthesizer";
import { halVoiceConsent } from "./infrastructure/tts/halVoice/halVoiceConsent";
import { HalVoiceSynthesizer } from "./infrastructure/tts/halVoice/halVoiceSynthesizer";
import { HttpSynthesizer } from "./infrastructure/tts/httpSynthesizer";
import { RoutingSynthesizer } from "./infrastructure/tts/routingSynthesizer";
import { elevenLabsSpeechRequest, openAiSpeechRequest } from "./infrastructure/tts/speechRequests";
import { requireElement } from "./ui/dom";
import { EyeView } from "./ui/eyeView";
import { HalVoiceNotice } from "./ui/halVoiceNotice";
import { LensReflection } from "./ui/lensReflection";
import { LevelMeter } from "./ui/levelMeter";
import { MediaControls } from "./ui/mediaControls";
import { PermissionDialog } from "./ui/permissionDialog";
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
// HAL may answer in another language than the speech language (e.g. when asked to); voices follow each sentence.
const spokenLanguage = new SpokenLanguageTracker(() => settings.language);
const languageOf = (text: string) => spokenLanguage.languageOf(text);
const browserVoice = new BrowserSynthesizer(getSettings, languageOf);
const halVoice = new HalVoiceSynthesizer(audio, languageOf, browserVoice, () => askHalVoiceConsent(), (text) => showVoiceStatus(text));
const synthesizer = new RoutingSynthesizer(getSettings, {
  hal: halVoice,
  openai: new HttpSynthesizer("OpenAI", audio, getSettings, openAiSpeechRequest),
  elevenlabs: new HttpSynthesizer("ElevenLabs", audio, getSettings, elevenLabsSpeechRequest),
  browser: browserVoice,
});

// ---------- UI ----------
const statusEl = $("#status");
const interimEl = $("#interim");
const toastEl = $("#toast");
const cueEl = $("#cue");
const videoEl = $<HTMLVideoElement>("#camera");
const transcript = new TranscriptView($<HTMLOListElement>("#transcript-list"));
const media = new MediaControls({ mic: $("#btn-mic"), camera: $("#btn-camera"), live: $("#live") });
const permissionDialog = new PermissionDialog($<HTMLDialogElement>("#permissions"));
const halVoiceNotice = new HalVoiceNotice($<HTMLDialogElement>("#hal-voice-notice"));

const STATUS: Record<HalState, string> = {
  off: "Touch the eye to activate HAL.",
  listening: "Listening · touch the eye to switch off",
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
      $("#eye").setAttribute("aria-label", eyeLabel(state));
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

new LevelMeter($("#mic-meter"), () => ({
  active: media.state("mic") === "on",
  level: audio.micLevel(),
  threshold: sensitivityToThreshold(settings.micSensitivity),
})).start();

new LensReflection(
  $<HTMLCanvasElement>(".eye__reflection"),
  () => (camera.running ? videoEl : null),
  () => settings.lensReflection,
).start();

const dialog = new SettingsDialog($<HTMLDialogElement>("#settings"), {
  onSave(next) {
    saveSettings(next);
    applyAudioSettings();
    if (controller.state === "off") {
      statusEl.textContent = missingRequirements(settings).length > 0 ? "Configure me first: ⚙ below." : STATUS.off;
    }
  },
  async onTestVoice(draft) {
    // Keep the saved settings aside while samples play; a new sample replaces the old one.
    settingsBeforeVoiceTest ??= settings;
    settings = draft;
    try {
      await audio.unlock();
      applyAudioSettings();
      const line =
        draft.language === "de-DE"
          ? `Guten Abend, ${draft.userName}. Ich bin ein HAL 9000 Computer. Ich bin voll funktionsfähig.`
          : `Good evening, ${draft.userName}. I am a HAL 9000 computer. I am completely operational.`;
      const outcome = await voicePreview.play(line);
      if (outcome === "finished") restoreSettingsAfterVoiceTest();
    } catch (e) {
      restoreSettingsAfterVoiceTest();
      toast(e instanceof Error ? e.message : String(e));
    }
  },
  onStopVoiceTest() {
    voicePreview.stop();
    restoreSettingsAfterVoiceTest();
  },
  onClose() {
    if (setup.isOpen) refreshSetup();
  },
  openRouterModels: () => fetchOpenRouterModels(),
  browserVoices: (lang) => availableBrowserVoices(lang).map((v) => ({ name: v.name, lang: v.lang })),
});

let settingsBeforeVoiceTest: Settings | null = null;
const voicePreview = new VoicePreview(
  synthesizer,
  {
    now: () => performance.now(),
    every: (ms, cb) => {
      const id = setInterval(cb, ms);
      return () => clearInterval(id);
    },
  },
  (status) => dialog.showVoicePreview(status),
);

function restoreSettingsAfterVoiceTest(): void {
  if (!settingsBeforeVoiceTest || voicePreview.active) return;
  settings = settingsBeforeVoiceTest;
  settingsBeforeVoiceTest = null;
  applyAudioSettings();
}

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
        if (!(await confirmMediaAccess())) throw new Error("HAL needs the microphone to hear you.");
        if (settings.sttProvider !== "browser") await audio.microphone();
        const heard = await recognizer.listen(timeout, (text) =>
          setup.mark("ears", "testing", text ? `“${text}”` : "Listening …"),
        );
        earsOk = Boolean(heard);
        if (heard) setup.mark("ears", "passed", `Heard: “${heard}”`);
        else setup.mark("ears", "failed", "Nothing heard. Check the microphone and speak a little louder.");
      } catch (e) {
        const failure = e instanceof DOMException ? classifyMediaError(e) : null;
        setup.mark("ears", "failed", failure ? mediaErrorMessage("mic", failure) : errorText(e));
      }
    }
  } finally {
    setup.busy(false);
  }
  if (voiceOk && earsOk && settings.sttProvider === checked.sttProvider) {
    saveSettings({ ...settings, speechCheck: speechSignature(settings) });
    if (missingRequirements(settings).length === 0) {
      setup.setDone(true);
      statusEl.textContent = STATUS[controller.state];
    }
  }
}

function applyAudioSettings(): void {
  audio.pitch = effectivePitch(settings);
  try {
    audio.setHalFilter(settings.halFilter);
  } catch {
    /* audio not unlocked yet – applied on unlock */
  }
}
applyAudioSettings();

// ---------- actions ----------
function saveSettings(next: Settings): void {
  settings = next;
  store.save(next);
}

/** Explains mic/camera access on the first start (or when blocked) before the browser asks. */
async function confirmMediaAccess(): Promise<boolean> {
  for (;;) {
    const variant = permissionPrompt({ onboarded: onboarding.done(), mic: await queryPermission("microphone") });
    if (variant === "none") return true;
    const choice = await permissionDialog.ask(variant);
    if (choice === "cancel") return false;
    if (choice === "retry") continue;
    onboarding.complete();
    const withCamera = choice === "mic+camera";
    saveSettings({ ...settings, cameraEnabled: withCamera });
    try {
      await requestAccess({ audio: true, video: withCamera });
    } catch {
      /* reported below when the device is opened */
    }
    return true;
  }
}

// ---------- HAL voice ----------
let consentQuestion: Promise<boolean> | null = null;

/** Private-use notice before HAL's fan-made voice downloads for the first time. */
function askHalVoiceConsent(): Promise<boolean> {
  if (halVoiceConsent.given()) return Promise.resolve(true);
  consentQuestion ??= halVoiceNotice.ask().then((choice) => {
    consentQuestion = null;
    if (choice === "accept") halVoiceConsent.give();
    if (choice === "browser") useBrowserVoice();
    return choice === "accept";
  });
  return consentQuestion;
}

/** Switches the saved settings (and a voice test draft, if one is playing) to the browser voice. */
function useBrowserVoice(): void {
  if (settingsBeforeVoiceTest) {
    settingsBeforeVoiceTest = { ...settingsBeforeVoiceTest, ttsProvider: "browser" };
    store.save(settingsBeforeVoiceTest);
    settings = { ...settings, ttsProvider: "browser" };
  } else {
    saveSettings({ ...settings, ttsProvider: "browser" });
  }
  applyAudioSettings();
}

/** Download progress of HAL's voice, below the eye and in the system check. */
function showVoiceStatus(text: string): void {
  interimEl.textContent = text;
  if (text && setup.isOpen) setup.mark("voice", "testing", text);
}

async function powerOn(): Promise<void> {
  const missing = missingRequirements(settings);
  if (missing.length > 0) {
    openSetup();
    return;
  }
  if (!(await confirmMediaAccess())) return;
  media.set("mic", "starting");
  try {
    await audio.unlock();
    applyAudioSettings();
    await audio.microphone();
  } catch (e) {
    const failure = classifyMediaError(e);
    media.set("mic", failure === "blocked" ? "blocked" : "off");
    toast(mediaErrorMessage("mic", failure));
    return;
  }
  media.set("mic", "on");
  if (settings.ttsProvider === "hal" && halVoiceConsent.given()) halVoice.preload();
  eye.boot();
  if (settings.cameraEnabled) void toggleCamera(true);
  await controller.start();
}

function powerOff(): void {
  controller.stop();
  audio.releaseMicrophone();
  media.set("mic", "off");
  void toggleCamera(false);
}

function onEye(): void {
  const action = eyeAction(controller.state);
  if (action === "power-on") void powerOn();
  else if (action === "power-off") powerOff();
  else controller.interrupt();
}

async function toggleCamera(force?: boolean): Promise<void> {
  const on = force ?? !camera.running;
  if (!on) {
    camera.stop();
    if (media.state("camera") !== "blocked") media.set("camera", "off");
    return;
  }
  try {
    media.set("camera", "starting");
    await camera.start(videoEl);
    media.set("camera", "on");
    camera.analysis.catch((e: unknown) =>
      toast(
        `Expression and gesture recognition unavailable: ${
          e instanceof Error ? e.message : "models could not be loaded (network/firewall?)"
        }`,
      ),
    );
  } catch (e) {
    camera.stop();
    const failure = classifyMediaError(e);
    media.set("camera", failure === "blocked" ? "blocked" : "off");
    toast(mediaErrorMessage("camera", failure));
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
$("#btn-mic").addEventListener("click", () => (controller.state === "off" ? void powerOn() : powerOff()));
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
  if (e.code !== "Space" || document.querySelector("dialog[open]")) return;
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
