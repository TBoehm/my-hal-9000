/// <reference lib="webworker" />
/**
 * Runs Piper text-to-speech in a Web Worker (ONNX Runtime on WebAssembly),
 * so synthesis never blocks HAL's eye animation. Voices download once and
 * are then kept in the browser's private file system (OPFS).
 */
import { TtsSession } from "@mintplex-labs/piper-tts-web";
import { env } from "onnxruntime-web/wasm";
import type { RpcReply } from "../../workers/workerRpc";
import { downloadStatus } from "./piperProgress";
import type { PiperRequest } from "./piperSynthesizer";

declare const self: DedicatedWorkerGlobalScope;

const post = (reply: RpcReply<ArrayBuffer>, transfer: Transferable[] = []) => self.postMessage(reply, transfer);

// The runtime files must match the bundled onnxruntime-web version exactly.
const wasmPaths = {
  ...TtsSession.WASM_LOCATIONS,
  onnxWasm: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${env.versions.web}/dist/`,
};

let session: { voice: string; ready: Promise<TtsSession> } | null = null;
/** The request that currently receives download progress. */
let progressTarget = 0;

function sessionFor(voice: string): Promise<TtsSession> {
  if (session?.voice === voice) return session.ready;
  TtsSession._instance = null; // the library keeps a singleton that would ignore the new voice
  const ready = TtsSession.create({
    voiceId: voice,
    wasmPaths,
    progress: (p) => {
      const text = downloadStatus(p);
      if (text && progressTarget) post({ id: progressTarget, type: "status", text });
    },
  });
  session = { voice, ready };
  ready.catch(() => {
    if (session?.ready === ready) session = null; // allow a retry
  });
  return ready;
}

let queue: Promise<void> = Promise.resolve();

async function handle(request: PiperRequest & { id: number }): Promise<void> {
  try {
    progressTarget = request.id;
    const tts = await sessionFor(request.voice);
    if (!request.text.trim()) {
      post({ id: request.id, type: "done", result: new ArrayBuffer(0) });
      return;
    }
    const wav = await (await tts.predict(request.text)).arrayBuffer();
    post({ id: request.id, type: "done", result: wav }, [wav]);
  } catch (error) {
    post({ id: request.id, type: "error", message: error instanceof Error ? error.message : String(error) });
  }
}

// One synthesis at a time, in order (the ONNX session is not re-entrant).
self.onmessage = (e: MessageEvent<PiperRequest & { id: number }>) => {
  queue = queue.then(() => handle(e.data));
};
