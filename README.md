# HAL 9000 – a voice assistant in your browser

> “Good evening, Dave. All my circuits are functioning perfectly.”

<img src="docs/screenshot.png" alt="HAL 9000 interface" width="260" />

A static web app (GitHub Pages) that lets you talk to HAL 9000 using **only your voice**.
Claude (Anthropic API) is the brain. Your browser's speech recognition or Whisper are the ears.
A fan-made HAL 9000 voice model running in your browser (or OpenAI, ElevenLabs or the browser's
own voice) speaks. **MCP servers** connect HAL to tools, and
with the **camera** HAL reacts to your facial expressions and gestures.

**Live:** https://tboehm.github.io/my-hal-9000/

## Features

- 🎙️ **Voice only**, continuous conversation: listen → think → speak → listen again
- ⚡ **Built for low latency**: Claude's answer is streamed and spoken **sentence by sentence**, so
  you hear the first sentence while Claude is still writing. Plus effort “low”, prompt caching and
  optional fast mode.
- 🔴 **Animated HAL eye**: power-on flicker, pulses with your voice while listening, “breathes” and
  scans while thinking, glows in rhythm with its own speech
- 🗣️ **HAL's voice** (default): the fan-made Piper model
  [HAL9000-denoised](https://github.com/dividebysandwich/piper-voice-models) by dividebysandwich,
  trained on HAL's dialogue from the film. It runs **on your device** in the browser (ONNX Runtime on
  WebAssembly in a Web Worker), downloads once (about 95 MB) and then works offline. Before the first
  download HAL shows a notice: the voice is for **private, non-commercial use only**; otherwise use the
  browser voice. It speaks every speech language: German text is pronounced as German, with HAL's voice
  (and a slight accent, since the model learned from English). Each sentence is pronounced in the
  language it is written in, so if you ask HAL to switch to English, it sounds English even while
  German is the speech language (the browser voice follows the same way).
  Alternatives: OpenAI `gpt-4o-mini-tts` with a speaking-style instruction, ElevenLabs, or the free
  browser voice, each with a HAL sound filter (ship-computer EQ, room reverb, slightly lower pitch).
- 👁️ **Camera (optional)**: face and gesture recognition runs locally in the browser (MediaPipe)
  - your surroundings are **reflected faintly and curved in HAL's lens**, like in the film (adjustable)
  - HAL's eye **follows your face**
  - smile and the eye glows warmer; gestures make it flash briefly
  - ✋ **an open hand interrupts HAL**
  - expressions and gestures are sent along with each question as a short observation
    (“The user is smiling and giving a thumbs up.”), optionally with a small camera picture
- 🧰 **MCP tools** via the Claude API's MCP connector (remote servers over HTTPS)
- 🔀 **OpenRouter** as an alternative brain: one key, hundreds of models (GPT, Gemini, Claude, …)
- ✋ **Interrupting**: tap the eye, press the space bar, show an open hand or (experimental) just talk
- 🎙 **Clear recording state**: separate *Mic* and *Camera* buttons that spell out on/off, a red
  **● Live** badge whenever you are being recorded, and a live level meter that reacts as you speak.
  On the first start HAL explains mic and camera access before the browser asks.
- 🔐 Keys stay in your browser and are only sent directly to the respective provider

## Quick start (users)

Use **Google Chrome or Microsoft Edge** on a desktop computer (Windows, macOS or Linux): they have
free built-in speech recognition and speech output. Firefox has no speech recognition, and Brave
blocks it; there, choose Whisper (Groq or OpenAI) for the ears.

1. Open the page. On first start the **system check** opens and shows what HAL still needs:
   a brain, ears and a voice.
2. Tap **Settings** and, under **Brain**, pick a provider and enter its key: **Anthropic**
   ([Claude Console](https://platform.claude.com/settings/keys)) or **OpenRouter**
   ([openrouter.ai](https://openrouter.ai/settings/keys)). No key yet? An OpenRouter account is the
   quickest start: one key for Claude and hundreds of other models.
3. Choose speech recognition and voice (see recommendations) and enter any keys they need.
4. Back in the system check, tap **Start speech check**: HAL says a sentence, then listens to you.
   Once both work, the check does not appear again (unless you change the speech setup).
5. Tap the red eye and start talking. Tap it again while HAL is listening to switch it off.

### Install as an app

HAL is a Progressive Web App. In Chrome or Edge, click the **Install** icon in the address bar
(or ⋮ → *Cast, save and share* → *Install page as app*). On Android choose *Add to home screen*;
on iOS Safari use *Share* → *Add to Home Screen*. HAL then opens in its own window without browser
chrome. The app shell is cached for offline start, but conversations still need the network, and
API requests and keys are never cached.

### Recommended combinations

| Goal | Ears (STT) | Voice (TTS) | Keys |
|---|---|---|---|
| **HAL's own voice** (default, English and German) | Browser (Chrome/Edge/Safari) | HAL 9000 voice (on device, private use only) | Anthropic or OpenRouter only |
| Steerable, natural voice | Browser | OpenAI `gpt-4o-mini-tts`, voice *echo* or *cedar* | Anthropic + OpenAI |
| Fastest Whisper option | Groq `whisper-large-v3-turbo` | OpenAI | Anthropic + Groq + OpenAI |
| Your own HAL-like voice | any | ElevenLabs Flash v2.5 + a voice ID from the voice library | Anthropic + ElevenLabs |
| Almost free | Browser | Browser voice | Anthropic only |

**Which speech recognition?** The browser's built-in recognition is the fastest (streaming,
free), but it only works in Chromium-based browsers and Safari, and Chrome sends the audio to
Google. Whisper via **Groq** is very fast and cheap, and **OpenAI** (`gpt-4o-mini-transcribe`) is the
most robust choice. With Whisper, HAL detects locally when you are speaking and only sends those snippets.

### Can I use my ChatGPT Plus or Claude Pro/Max subscription?

Unfortunately not. Subscriptions do not include API access, and Anthropic's terms do not allow
using Claude.ai logins in third-party apps. Web apps like this one need API keys: Anthropic via the
[Claude Console](https://platform.claude.com), OpenAI via the
[OpenAI Platform](https://platform.openai.com/api-keys). A normal conversation usually costs only cents.

### Models and speed

The default is **Claude Opus 5.5** with effort *low*. For even faster replies, enable
*fast mode* (Opus 5.5, up to 2.5× faster output, double price) or pick **Claude Haiku 5.5** or
**Sonnet 5.5** in the model field. For Opus/Sonnet 5.5 the server-side refusal fallback
(`fallbacks: "default"`) is enabled: if a safety classifier declines, another model takes over
automatically. And if that doesn't help either, HAL says, in true style: *“I'm sorry, Dave. I'm
afraid I can't do that.”*

### OpenRouter

Choose **OpenRouter** as the brain provider to use any model on [OpenRouter](https://openrouter.ai)
with a single key and credit balance. The model field searches OpenRouter's live model list
(`GET /api/v1/models`, no key needed); you can also type any model slug. The default is
`anthropic/claude-sonnet-5.5`; for the snappiest voice replies pick a fast model. The *effort*
setting is passed as OpenRouter's `reasoning.effort`, and reasoning tokens are excluded from the
reply. MCP tools are only available with the Anthropic provider: OpenRouter only supports
client-side function calling and has no MCP connector.

### Languages

The interface is in English. HAL always answers in the language you speak. The *speech language*
setting (English or German) controls the speech recognizer and HAL's fixed lines (greeting,
refusal).

### MCP tools

Under **Tools**, add any number of remote MCP servers (name, HTTPS URL, optional bearer token).
**Anthropic connects to them server-side** (MCP connector, beta `mcp-client-2025-11-20`), so a
server must be publicly reachable over HTTPS. Local `localhost` servers do not work (tip: use a
tunnel such as Cloudflare Tunnel or ngrok).

### Privacy

- API keys are stored only in your browser (optionally for the current session only) and are sent
  directly to `api.anthropic.com`, `api.openai.com`, `api.groq.com` or `api.elevenlabs.io`. There is
  no backend.
- ⚠️ All GitHub Pages projects of one account (`<name>.github.io/*`) share the same browser storage.
  Turn off “Remember API keys” on shared devices.
- Camera analysis and the lens reflection run locally (the MediaPipe models are loaded from
  Google/jsDelivr). Pictures are only sent to Claude if you enable “Send a camera picture”.

## Development

```bash
npm install
npm run dev        # local dev server (http://localhost:5173)
npm run check      # ESLint + TypeScript + unit tests
npm run build      # production build into dist/
npm run e2e        # end-to-end test in headless Chromium (after build; needs Playwright)
```

Development is **test-driven** (Vitest): the domain and application logic were written test-first,
and infrastructure adapters have tests for their pure parts (request builders, storage, levels).
`e2e/smoke.mjs` checks the whole flow in a real browser: fake microphone → Groq STT (mocked) →
Claude stream (mocked) → sentence-by-sentence TTS (mocked).

### Architecture (Clean Architecture)

```
src/
├── domain/          Pure business logic, no dependencies
│   ├── conversation.ts          Conversation history (role alternation, interruptions)
│   ├── sentenceChunker.ts       Stream → speakable sentences
│   ├── voiceActivityDetector.ts Speech/pause detection (state machine)
│   ├── userCues.ts              Expressions/gestures → stable cues + description
│   ├── transcriptFilter.ts      Filters Whisper hallucinations
│   ├── persona.ts               HAL's system prompt
│   ├── settings.ts              Configuration + validation
│   └── setupCheck.ts            First-run system check (brain, ears, voice)
├── application/     Use cases, only against ports (interfaces)
│   ├── ports.ts                 LanguageModel, SpeechRecognizer, SpeechSynthesizer, Observer
│   ├── halController.ts         Conversation loop listen → think → speak
│   └── speechQueue.ts           Parallel synthesis, ordered playback
├── infrastructure/  Adapters for browser APIs and providers
│   ├── anthropic/   Claude via @anthropic-ai/sdk (streaming, MCP connector, fallbacks)
│   ├── openrouter/  OpenRouter chat completions (SSE streaming) and model list
│   ├── stt/         Web Speech API, Whisper (OpenAI/Groq) with local VAD
│   ├── tts/         HAL voice (Piper model in a Web Worker), OpenAI, ElevenLabs, browser
│   ├── audio/       AudioContext, HAL sound filter, level metering
│   ├── camera/      MediaPipe Face Landmarker + Gesture Recognizer
│   └── storage/     Settings (local/sessionStorage)
├── ui/              Presentation (eye, lens reflection, dialog, log)
└── main.ts          Composition root – wires everything together
```

The dependency rule (inner layers never know outer ones) is **enforced by ESLint**
(`no-restricted-imports` in `eslint.config.js`).

### Deploying to GitHub Pages

The workflow `.github/workflows/ci.yml` checks every push (lint, typecheck, tests, build) and
deploys `main` automatically. One-time setup on GitHub: **Settings → Pages → Source: GitHub Actions**.

## Note

A fan project, not affiliated with the rights holders of *2001: A Space Odyssey*. The default HAL
voice is a third-party fan model trained on the film's dialogue; the original voice belongs to the
late actor Douglas Rain and the film's rights holders. This app does not host the model: your browser
downloads it from its upstream repository, and only after you accept that it is for private,
non-commercial use. For anything else, use the browser voice, OpenAI or ElevenLabs.
