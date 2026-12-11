/// <reference lib="webworker" />
/**
 * Runs the HAL voice in a Web Worker (Piper phonemizer + ONNX Runtime on
 * WebAssembly), so synthesis never blocks HAL's eye. All files download
 * once and are then served from the browser's Cache Storage.
 */
import * as ort from "onnxruntime-web/wasm";
import createPiperPhonemize from "@diffusionstudio/piper-wasm/build/piper_phonemize.js";
import type { RpcReply } from "../../workers/workerRpc";
import { downloadStatus, espeakVoiceFor, HAL_VOICE, parseVoiceConfig, pcmToWav, phonemizeInput, type VoiceConfig } from "./halVoiceModel";
import type { HalVoiceRequest } from "./halVoiceSynthesizer";

declare const self: DedicatedWorkerGlobalScope;

const CACHE = "hal-voice-v1";
/** Uncompressed sizes, for one progress bar across the downloaded files. */
const EXPECTED_BYTES = 63_516_050 + 18_077_249 + 635_212;

interface Voice {
  config: VoiceConfig;
  session: ort.InferenceSession;
  phonemizerWasm: ArrayBuffer;
  phonemizerData: ArrayBuffer;
}

const post = (reply: RpcReply<ArrayBuffer>, transfer: Transferable[] = []) => self.postMessage(reply, transfer);

/** The request that currently receives download progress. */
let progressTarget = 0;
const loaded = new Map<string, number>();

function reportProgress(url: string, bytes: number): void {
  loaded.set(url, bytes);
  const sum = [...loaded.values()].reduce((a, b) => a + b, 0);
  if (progressTarget) post({ id: progressTarget, type: "status", text: downloadStatus(Math.min(sum, EXPECTED_BYTES * 0.99), EXPECTED_BYTES) });
}

async function cachedFetch(url: string): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(url);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`HAL's voice could not be downloaded (${res.status}).`);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    reportProgress(url, received);
  }
  const blob = new Blob(chunks as BlobPart[]);
  await cache.put(url, new Response(blob));
  return blob.arrayBuffer();
}

let voice: Promise<Voice> | null = null;

function loadVoice(): Promise<Voice> {
  voice ??= (async () => {
    // ONNX Runtime's own wasm ships with the app (same origin, cached by the service worker).
    const [configText, model, phonemizerWasm, phonemizerData] = await Promise.all([
      cachedFetch(HAL_VOICE.config),
      cachedFetch(HAL_VOICE.model),
      cachedFetch(HAL_VOICE.phonemizerWasm),
      cachedFetch(HAL_VOICE.phonemizerData),
    ]);
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency) : 1;
    const config = parseVoiceConfig(JSON.parse(new TextDecoder().decode(configText)));
    const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ["wasm"] });
    return { config, session, phonemizerWasm, phonemizerData };
  })();
  voice.catch(() => (voice = null)); // allow a retry after a failed download
  return voice;
}

/** Text → phoneme ids with espeak-ng (a fresh module per call, as piper_phonemize exits after main). */
async function phonemize(v: Voice, text: string, language: string): Promise<number[]> {
  let output = "";
  const module = await createPiperPhonemize({
    print: (line: string) => (output += line),
    printErr: () => undefined,
    wasmBinary: v.phonemizerWasm,
    getPreloadedPackage: () => v.phonemizerData,
  });
  module.callMain(phonemizeInput(espeakVoiceFor(language, v.config.espeakVoice), text));
  const ids = (JSON.parse(output) as { phoneme_ids?: unknown }).phoneme_ids;
  if (!Array.isArray(ids)) throw new Error("HAL's voice could not read this text.");
  return ids as number[];
}

async function synthesize(v: Voice, text: string, language: string): Promise<ArrayBuffer> {
  const ids = await phonemize(v, text, language);
  const feeds: Record<string, ort.Tensor> = {
    input: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
    scales: new ort.Tensor("float32", Float32Array.from(v.config.scales), [3]),
  };
  if (v.config.multiSpeaker) feeds.sid = new ort.Tensor("int64", BigInt64Array.from([0n]), [1]);
  const { output } = await v.session.run(feeds);
  if (!output) throw new Error("HAL's voice produced no audio.");
  return pcmToWav(output.data as Float32Array, v.config.sampleRate);
}

async function handle(request: HalVoiceRequest & { id: number }): Promise<void> {
  try {
    progressTarget = request.id;
    const v = await loadVoice();
    progressTarget = 0;
    const wav = request.text.trim() ? await synthesize(v, request.text, request.language) : new ArrayBuffer(0);
    post({ id: request.id, type: "done", result: wav }, [wav]);
  } catch (error) {
    post({ id: request.id, type: "error", message: error instanceof Error ? error.message : String(error) });
  }
}

// One synthesis at a time, in order (the ONNX session is not re-entrant).
let queue: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent<HalVoiceRequest & { id: number }>) => {
  queue = queue.then(() => handle(e.data));
};
