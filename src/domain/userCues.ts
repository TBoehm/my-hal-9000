/**
 * Turns noisy per-frame face/hand analysis into stable, debounced "cues"
 * (smiling, frowning, gestures, presence, gaze) plus discrete events.
 */
export interface FaceFrame {
  faceVisible: boolean;
  /** Face centre in normalised image coordinates (0..1, already mirrored). */
  faceCenter: { x: number; y: number } | null;
  /** MediaPipe face blendshape scores by category name. */
  blendshapes: Record<string, number>;
  /** MediaPipe gesture category name (e.g. "Open_Palm") or null. */
  gesture: string | null;
}

export interface UserCues {
  present: boolean;
  seen: boolean;
  smiling: boolean;
  frowning: boolean;
  surprised: boolean;
  gesture: string | null;
  gaze: { x: number; y: number };
}

export type CueEvent = "user-arrived" | "user-left" | `gesture:${string}`;

const ARRIVE_MS = 200;
const LEAVE_MS = 1500;
const GESTURE_HOLD_MS = 300;
const GESTURE_RELEASE_MS = 400;

const avg = (b: Record<string, number>, ...keys: string[]) =>
  keys.reduce((sum, k) => sum + (b[k] ?? 0), 0) / keys.length;

export class CueTracker {
  private smile = 0;
  private frown = 0;
  private surprise = 0;
  private visibleSince: number | null = null;
  private hiddenSince: number | null = null;
  private candidate: string | null = null;
  private candidateSince = 0;
  private mismatchSince: number | null = null;
  private state: UserCues = {
    present: false,
    seen: false,
    smiling: false,
    frowning: false,
    surprised: false,
    gesture: null,
    gaze: { x: 0.5, y: 0.5 },
  };

  get cues(): UserCues {
    return { ...this.state, gaze: { ...this.state.gaze } };
  }

  update(frame: FaceFrame, now: number): CueEvent[] {
    const events: CueEvent[] = [];
    this.updatePresence(frame, now, events);
    this.updateExpression(frame);
    this.updateGesture(frame.gesture, now, events);
    if (frame.faceVisible && frame.faceCenter) {
      const g = this.state.gaze;
      g.x += (frame.faceCenter.x - g.x) * 0.15;
      g.y += (frame.faceCenter.y - g.y) * 0.15;
    }
    return events;
  }

  private updatePresence(frame: FaceFrame, now: number, events: CueEvent[]) {
    if (frame.faceVisible) {
      this.hiddenSince = null;
      this.visibleSince ??= now;
      if (!this.state.present && now - this.visibleSince >= ARRIVE_MS) {
        this.state.present = true;
        this.state.seen = true;
        events.push("user-arrived");
      }
    } else {
      this.visibleSince = null;
      this.hiddenSince ??= now;
      if (this.state.present && now - this.hiddenSince >= LEAVE_MS) {
        this.state.present = false;
        events.push("user-left");
      }
    }
  }

  private updateExpression(frame: FaceFrame) {
    const b = frame.faceVisible ? frame.blendshapes : {};
    const ema = (cur: number, target: number) => cur + (target - cur) * 0.25;
    this.smile = ema(this.smile, avg(b, "mouthSmileLeft", "mouthSmileRight"));
    this.frown = ema(
      this.frown,
      Math.max(avg(b, "browDownLeft", "browDownRight"), avg(b, "mouthFrownLeft", "mouthFrownRight")),
    );
    this.surprise = ema(this.surprise, Math.min(b.browInnerUp ?? 0, (b.jawOpen ?? 0) + 0.2));
    const hysteresis = (on: boolean, v: number) => (on ? v > 0.35 : v > 0.5);
    this.state.smiling = hysteresis(this.state.smiling, this.smile);
    this.state.frowning = hysteresis(this.state.frowning, this.frown);
    this.state.surprised = hysteresis(this.state.surprised, this.surprise);
  }

  private updateGesture(raw: string | null, now: number, events: CueEvent[]) {
    const gesture = raw && raw !== "None" ? raw : null;
    if (gesture !== this.candidate) {
      this.candidate = gesture;
      this.candidateSince = now;
    }
    const stable = this.state.gesture;
    if (gesture !== null && gesture !== stable && now - this.candidateSince >= GESTURE_HOLD_MS) {
      this.state.gesture = gesture;
      this.mismatchSince = null;
      events.push(`gesture:${gesture}`);
      return;
    }
    if (stable !== null && gesture !== stable) {
      this.mismatchSince ??= now;
      if (now - this.mismatchSince >= GESTURE_RELEASE_MS) {
        this.state.gesture = null;
        this.mismatchSince = null;
      }
    } else {
      this.mismatchSince = null;
    }
  }
}

const GESTURE_TEXT: Record<string, string> = {
  Thumb_Up: "zeigt einen Daumen nach oben",
  Thumb_Down: "zeigt einen Daumen nach unten",
  Open_Palm: "hebt die offene Hand",
  Closed_Fist: "ballt eine Faust",
  Victory: "zeigt das Victory-Zeichen",
  Pointing_Up: "zeigt mit dem Finger nach oben",
  ILoveYou: "zeigt das I-love-you-Handzeichen",
};

/** One German sentence for the language model, or null if nothing notable. */
export function describeCues(cues: UserCues): string | null {
  if (!cues.present) {
    return cues.seen ? "Kamera-Beobachtung: Niemand ist vor der Kamera zu sehen." : null;
  }
  const parts: string[] = [];
  if (cues.smiling) parts.push("lächelt");
  if (cues.frowning) parts.push("runzelt die Stirn");
  if (cues.surprised) parts.push("wirkt überrascht");
  const gestureText = cues.gesture ? GESTURE_TEXT[cues.gesture] : undefined;
  if (gestureText) parts.push(gestureText);
  if (parts.length === 0) return null;
  return `Kamera-Beobachtung: Der Nutzer ${parts.join(" und ")}.`;
}
