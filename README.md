# HAL 9000 – a voice assistant in your browser

> “Good evening, Dave. All my circuits are functioning perfectly.”

<img src="docs/screenshot.png" alt="HAL 9000 interface" width="260" />

A static web app (GitHub Pages) that lets you talk to HAL 9000 using **only your voice**.
Claude (Anthropic API) is the brain. Your browser's speech recognition or Whisper are the ears.
OpenAI, ElevenLabs, Piper (free, in the browser) or the browser's own voices provide the voice. **MCP servers** connect HAL to tools, and
with the **camera** HAL reacts to your facial expressions and gestures.

**Live:** https://tboehm.github.io/my-hal-9000/

## Features

- 🎙️ **Voice only**, continuous conversation: listen → think → speak → listen again
- ⚡ **Built for low latency**: Claude's answer is streamed and spoken **sentence by sentence**, so
  you hear the first sentence while Claude is still writing. Plus effort “low”, prompt caching and
  optional fast mode.
- 🔴 **Animated HAL eye**: power-on flicker, pulses with your voice while listening, “breathes” and
  scans while thinking, glows in rhythm with its own speech
- 🗣️ **HAL's voice**: OpenAI `gpt-4o-mini-tts` with a speaking-style instruction (calm, soft,
  measured) plus a HAL sound filter (ship-computer EQ, room reverb, slightly lower pitch).
  Alternatively ElevenLabs (your own voice), free **Piper** voices that run in the browser (natural
  German voice *Thorsten*, about 60 MB downloaded once) or the free browser voice.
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

1. Open the page and tap ⚙ at the bottom.
2. Under **Brain**, pick a provider and enter its key: **Anthropic**
   ([Claude Console](https://platform.claude.com/settings/keys)) or **OpenRouter**
   ([openrouter.ai](https://openrouter.ai/settings/keys)). The settings only show the fields of the
   providers you selected.
3. Choose speech recognition and voice (see recommendations), enter any keys they need, then
   **Test voice**.
4. Tap the red eye and start talking. Tap it again while HAL is listening to switch it off.

### Install as an app

HAL is a Progressive Web App. In Chrome or Edge, click the **Install** icon in the address bar
(or ⋮ → *Cast, save and share* → *Install page as app*). On Android choose *Add to home screen*;
on iOS Safari use *Share* → *Add to Home Screen*. HAL then opens in its own window without browser
chrome. The app shell is cached for offline start, but conversations still need the network, and
API requests and keys are never cached.

### Recommended combinations

| Goal | Ears (STT) | Voice (TTS) | Keys |
|---|---|---|---|
| **Best HAL impression** (default) | Browser (Chrome/Edge/Safari) | OpenAI `gpt-4o-mini-tts`, voice *echo* or *cedar* | Anthropic + OpenAI |
| Fastest Whisper option | Groq `whisper-large-v3-turbo` | OpenAI | Anthropic + Groq + OpenAI |
| Your own HAL-like voice | any | ElevenLabs Flash v2.5 + a voice ID from the voice library | Anthropic + ElevenLabs |
| Almost free, natural German | Browser | Piper (voice *Thorsten*) | Anthropic only |
| Almost free | Browser | Browser voice (Edge has good natural German voices) | Anthropic only |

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
  no backend. Piper voices and their runtime are downloaded from Hugging Face and jsDelivr; the text
  HAL speaks never leaves your browser when Piper is selected.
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
│   └── settings.ts              Configuration + validation
├── application/     Use cases, only against ports (interfaces)
│   ├── ports.ts                 LanguageModel, SpeechRecognizer, SpeechSynthesizer, Observer
│   ├── halController.ts         Conversation loop listen → think → speak
│   └── speechQueue.ts           Parallel synthesis, ordered playback
├── infrastructure/  Adapters for browser APIs and providers
│   ├── anthropic/   Claude via @anthropic-ai/sdk (streaming, MCP connector, fallbacks)
│   ├── openrouter/  OpenRouter chat completions (SSE streaming) and model list
│   ├── stt/         Web Speech API, Whisper (OpenAI/Groq) with local VAD
│   ├── tts/         OpenAI, ElevenLabs, Piper (Web Worker), browser
│   ├── workers/     Promise-based request/response over Web Workers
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

A fan project, not affiliated with the rights holders of *2001: A Space Odyssey*. The voice is only
*stylistically* inspired. Don't clone the voices of real people without their permission.
