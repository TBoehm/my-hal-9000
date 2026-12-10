# HAL 9000 – Sprach-Assistent im Browser

> „Guten Abend, Dave. Alle meine Schaltkreise funktionieren einwandfrei.“

<img src="docs/screenshot.png" alt="HAL 9000 Oberfläche" width="260" />

Eine statische Web-App (GitHub Pages), mit der du dich **nur per Stimme** mit HAL 9000 unterhältst.
Das Gehirn ist Claude (Anthropic API), die Ohren sind Browser-Spracherkennung oder Whisper, die
Stimme kommt von OpenAI, ElevenLabs oder dem Browser. Über **MCP-Server** lässt sich HAL an Werkzeuge
anbinden, und mit der **Kamera** reagiert HAL auf Mimik und Gesten.

## Funktionen

- 🎙️ **Nur Spracheingabe**, durchgehendes Gespräch: zuhören → denken → sprechen → wieder zuhören
- ⚡ **Auf Latenz optimiert**: Claude-Antwort wird gestreamt und **satzweise** vertont. Der erste Satz
  ist schon zu hören, während Claude noch schreibt. Dazu Effort „low“, Prompt-Caching und optional Fast Mode.
- 🔴 **Animiertes HAL-Auge**: Einschalt-Flackern, pulsiert beim Zuhören mit deiner Stimme, „atmet“
  und scannt beim Nachdenken, glüht im Rhythmus der eigenen Sprache
- 🗣️ **HAL-Stimme**: OpenAI `gpt-4o-mini-tts` mit Sprechstil-Anweisung (ruhig, sanft, gemessen) plus
  HAL-Klangfilter (Bordcomputer-EQ, Raumhall, leicht tiefere Tonhöhe). Alternativ ElevenLabs (eigene
  Stimme) oder kostenlose Browser-Stimme.
- 👁️ **Kamera (optional)**: Gesichts- und Gestenerkennung lokal im Browser (MediaPipe)
  - deine Umgebung **spiegelt sich dezent und gewölbt in HALs Linse** wie im Film (Stärke einstellbar)
  - HALs Auge **folgt deinem Gesicht**
  - lächelst du, glüht das Auge wärmer; Gesten lassen es kurz aufblitzen
  - ✋ **offene Hand unterbricht HAL**
  - Mimik und Gesten gehen als kurze Beobachtung mit jeder Frage an Claude („Der Nutzer lächelt und
    zeigt einen Daumen nach oben.“), optional auch ein kleines Kamerabild
- 🧰 **MCP-Werkzeuge** über den MCP-Connector der Claude API (Remote-Server per HTTPS)
- ✋ **Unterbrechen**: Auge antippen, Leertaste, Handgeste oder (experimentell) einfach reinsprechen
- 🔐 Keys bleiben im Browser und gehen nur direkt an die jeweiligen Anbieter

## Schnellstart (Nutzer)

1. Seite öffnen, unten rechts ⚙ antippen.
2. **Anthropic API-Key** eintragen ([Claude Console](https://platform.claude.com/settings/keys)).
3. Spracherkennung und Stimme wählen (siehe Empfehlung), ggf. Keys eintragen, **Stimme testen**.
4. Auf das rote Auge tippen und sprechen.

### Empfohlene Kombinationen

| Ziel | Ohren (STT) | Stimme (TTS) | Keys |
|---|---|---|---|
| **Bester HAL-Eindruck** (Standard) | Browser (Chrome/Edge/Safari) | OpenAI `gpt-4o-mini-tts`, Stimme *echo* oder *cedar* | Anthropic + OpenAI |
| Schnellste Whisper-Variante | Groq `whisper-large-v3-turbo` | OpenAI | Anthropic + Groq + OpenAI |
| Eigene HAL-ähnliche Stimme | beliebig | ElevenLabs Flash v2.5 + Voice-ID aus der Voice Library | Anthropic + ElevenLabs |
| Fast kostenlos | Browser | Browser-Stimme | nur Anthropic |

**Welche Spracherkennung?** Die eingebaute Browser-Erkennung ist am schnellsten (streamend, kostenlos),
läuft aber nur in Chromium-Browsern und Safari, und Chrome schickt das Audio an Google. Whisper über
**Groq** ist sehr schnell und günstig, **OpenAI** (`gpt-4o-mini-transcribe`) ist die robusteste Wahl.
Bei Whisper erkennt HAL lokal, wann du sprichst, und schickt nur diese Ausschnitte.

### Kann ich mein ChatGPT-Plus- oder Claude-Pro/Max-Abo verwenden?

Leider nein. Die Abos enthalten keinen API-Zugang, und Anthropic verbietet in seinen Bedingungen,
Claude.ai-Logins in Apps von Drittanbietern zu nutzen. Für Web-Apps wie diese braucht es API-Keys:
Anthropic über die [Claude Console](https://platform.claude.com), OpenAI über die
[OpenAI Platform](https://platform.openai.com/api-keys). Ein normales Gespräch kostet dabei meist nur Cent-Beträge.

### Modelle und Geschwindigkeit

Standard ist **Claude Opus 5.5** mit Effort *niedrig*. Für noch schnellere Antworten:
*Fast Mode* (Opus 5.5, bis zu 2,5× schnellere Ausgabe, doppelter Preis) oder **Claude Haiku 5.5**
bzw. **Sonnet 5.5** im Modellfeld wählen. Bei Opus/Sonnet 5.5 ist der serverseitige Refusal-Fallback
(`fallbacks: "default"`) aktiv. Lehnt ein Sicherheitsfilter ab, übernimmt automatisch ein anderes
Modell, und falls nicht, sagt HAL stilecht: *„Ich fürchte, das kann ich nicht tun.“*

### MCP-Werkzeuge

Unter **Werkzeuge** beliebig viele Remote-MCP-Server (Name, HTTPS-URL, optional Bearer-Token)
eintragen. Die Verbindung baut **Anthropic serverseitig** auf (MCP-Connector,
Beta `mcp-client-2025-11-20`). Der Server muss deshalb öffentlich per HTTPS erreichbar sein, lokale
`localhost`-Server funktionieren nicht (Tipp: Tunnel wie Cloudflare Tunnel oder ngrok).

### Datenschutz

- API-Keys liegen nur im Browser (wahlweise nur für die Sitzung) und gehen direkt an
  `api.anthropic.com`, `api.openai.com`, `api.groq.com` bzw. `api.elevenlabs.io`. Es gibt kein Backend.
- ⚠️ Alle GitHub-Pages-Projekte eines Accounts (`<name>.github.io/*`) teilen sich denselben
  Browser-Speicher. Auf geteilten Geräten „Keys dauerhaft speichern“ deaktivieren.
- Kamera-Analyse läuft lokal (MediaPipe-Modelle werden von Google/jsDelivr geladen). Bilder gehen
  nur an Claude, wenn du „Kamerabild senden“ aktivierst.

## Entwicklung

```bash
npm install
npm run dev        # lokaler Dev-Server (http://localhost:5173)
npm run check      # ESLint + TypeScript + Unit-Tests
npm run build      # Produktions-Build nach dist/
npm run e2e        # End-to-End-Test im Headless-Chromium (nach build; braucht Playwright)
```

Entwickelt wird **testgetrieben** (Vitest): Domain- und Application-Logik entstanden test-first,
Infrastruktur-Adapter haben Tests für ihre reinen Teile (Request-Builder, Speicher, Pegel).
`e2e/smoke.mjs` prüft den gesamten Ablauf im echten Browser: Fake-Mikrofon → Groq-STT (gemockt) →
Claude-Stream (gemockt) → satzweise TTS (gemockt).

### Architektur (Clean Architecture)

```
src/
├── domain/          Reine Geschäftslogik, keine Abhängigkeiten
│   ├── conversation.ts          Gesprächsverlauf (Rollen-Alternation, Unterbrechungen)
│   ├── sentenceChunker.ts       Stream → sprechbare Sätze
│   ├── voiceActivityDetector.ts Sprachpausen-Erkennung (Zustandsautomat)
│   ├── userCues.ts              Mimik/Gesten → stabile Signale + Beschreibung
│   ├── transcriptFilter.ts      Whisper-Halluzinationen filtern
│   ├── persona.ts               HALs System-Prompt
│   └── settings.ts              Konfiguration + Validierung
├── application/     Anwendungsfälle, nur gegen Ports (Interfaces)
│   ├── ports.ts                 LanguageModel, SpeechRecognizer, SpeechSynthesizer, Observer
│   ├── halController.ts         Gesprächsschleife hören → denken → sprechen
│   └── speechQueue.ts           paralleles Synthetisieren, geordnetes Abspielen
├── infrastructure/  Adapter zu Browser-APIs und Anbietern
│   ├── anthropic/   Claude via @anthropic-ai/sdk (Streaming, MCP-Connector, Fallbacks)
│   ├── stt/         Web Speech API, Whisper (OpenAI/Groq) mit lokalem VAD
│   ├── tts/         OpenAI, ElevenLabs, Browser
│   ├── audio/       AudioContext, HAL-Klangfilter, Pegelmessung
│   ├── camera/      MediaPipe Face Landmarker + Gesture Recognizer
│   └── storage/     Einstellungen (local/sessionStorage)
├── ui/              Darstellung (Auge, Dialog, Logbuch)
└── main.ts          Composition Root – verdrahtet alles
```

Die Abhängigkeitsregel (innen kennt außen nicht) wird von **ESLint erzwungen**
(`no-restricted-imports` in `eslint.config.js`).

### Deployment auf GitHub Pages

Der Workflow `.github/workflows/ci.yml` prüft jeden Push (Lint, Typecheck, Tests, Build) und deployt
`main` automatisch. Einmalig in GitHub: **Settings → Pages → Source: GitHub Actions**.

## Hinweis

Fan-Projekt, nicht verbunden mit den Rechteinhabern von *2001: Odyssee im Weltraum*. Die Stimme ist
bewusst nur *stilistisch* angelehnt. Klone keine Stimmen realer Personen ohne deren Erlaubnis.
