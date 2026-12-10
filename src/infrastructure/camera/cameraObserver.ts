import type { FaceLandmarker, GestureRecognizer } from "@mediapipe/tasks-vision";
import { CueTracker, describeCues, type CueEvent, type UserCues } from "../../domain/userCues";
import type { Settings } from "../../domain/settings";
import type { CameraObservation, Observer } from "../../application/ports";

// Must match the pinned npm version so JS and WASM fit together.
const MEDIAPIPE_VERSION = "1.3.0";
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const FACE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const GESTURE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task";
const ANALYSIS_INTERVAL_MS = 66; // ~15 fps is plenty for expressions and gestures
const SNAPSHOT_WIDTH = 512;

/**
 * HAL's "eye": analyses face expression and hand gestures locally in the
 * browser (MediaPipe). Only text cues – and optionally a small snapshot when
 * the user speaks – are ever sent to the language model.
 */
export class CameraObserver implements Observer {
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private face: FaceLandmarker | null = null;
  private gestures: GestureRecognizer | null = null;
  private tracker = new CueTracker();
  private timer: number | null = null;
  private lastTs = 0;
  private readonly listeners = new Set<(e: CueEvent, cues: UserCues) => void>();

  constructor(private readonly settings: () => Settings) {}

  get running(): boolean {
    return this.stream !== null;
  }

  get cues(): UserCues {
    return this.tracker.cues;
  }

  onEvent(listener: (e: CueEvent, cues: UserCues) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Starts the camera stream. Resolves as soon as the picture is live; face
   * and gesture analysis load in the background (see `analysis`).
   */
  async start(preview: HTMLVideoElement): Promise<void> {
    if (this.running) return;
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      audio: false,
    });
    this.video = preview;
    preview.srcObject = this.stream;
    preview.muted = true;
    preview.playsInline = true;
    await preview.play();
    this.analysis = this.startAnalysis();
  }

  /** Settles when expression/gesture analysis is running (or failed to load). */
  analysis: Promise<void> = Promise.resolve();

  private async startAnalysis(): Promise<void> {
    if (!this.face) {
      const vision = await import("@mediapipe/tasks-vision");
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
      [this.face, this.gestures] = await Promise.all([
        vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: FACE_MODEL, delegate: "GPU" },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
        }),
        vision.GestureRecognizer.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: GESTURE_MODEL, delegate: "GPU" },
          runningMode: "VIDEO",
          numHands: 1,
        }),
      ]);
    }
    if (!this.running) return;
    this.tracker = new CueTracker();
    this.timer = window.setInterval(() => this.analyse(), ANALYSIS_INTERVAL_MS);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
  }

  observe(): CameraObservation {
    if (!this.running) return { description: null, snapshot: null };
    return {
      description: describeCues(this.tracker.cues),
      snapshot: this.settings().sendSnapshots ? this.snapshot() : null,
    };
  }

  private analyse(): void {
    const video = this.video;
    if (!video || !this.face || !this.gestures || video.readyState < 2) return;
    const now = performance.now();
    const ts = Math.max(now, this.lastTs + 1); // MediaPipe needs strictly increasing timestamps
    this.lastTs = ts;

    const faceResult = this.face.detectForVideo(video, ts);
    const gestureResult = this.gestures.recognizeForVideo(video, ts);
    const landmarks = faceResult.faceLandmarks[0];
    const blendshapes: Record<string, number> = {};
    for (const c of faceResult.faceBlendshapes[0]?.categories ?? []) blendshapes[c.categoryName] = c.score;
    let faceCenter: { x: number; y: number } | null = null;
    if (landmarks && landmarks.length > 0) {
      const sum = landmarks.reduce((a, p) => ({ x: a.x + p.x, y: a.y + p.y }), { x: 0, y: 0 });
      // Mirror horizontally: the user sees themselves like in a mirror.
      faceCenter = { x: 1 - sum.x / landmarks.length, y: sum.y / landmarks.length };
    }
    const top = gestureResult.gestures[0]?.[0];
    const events = this.tracker.update(
      {
        faceVisible: Boolean(landmarks),
        faceCenter,
        blendshapes,
        gesture: top && top.score > 0.6 ? top.categoryName : null,
      },
      now,
    );
    const cues = this.tracker.cues;
    for (const e of events) this.listeners.forEach((l) => l(e, cues));
  }

  private snapshot(): CameraObservation["snapshot"] {
    const video = this.video;
    if (!video || video.videoWidth === 0) return null;
    const canvas = document.createElement("canvas");
    canvas.width = SNAPSHOT_WIDTH;
    canvas.height = Math.round((video.videoHeight / video.videoWidth) * SNAPSHOT_WIDTH);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.7).split(",")[1];
    return data ? { mediaType: "image/jpeg", data } : null;
  }
}
