import { CueTracker, describeCues, type FaceFrame } from "./userCues";

const neutral: FaceFrame = { faceVisible: true, faceCenter: { x: 0.5, y: 0.5 }, blendshapes: {}, gesture: null };
const smiling: FaceFrame = { ...neutral, blendshapes: { mouthSmileLeft: 0.9, mouthSmileRight: 0.85 } };

function run(tracker: CueTracker, frame: FaceFrame, from: number, to: number, step = 50) {
  const events: string[] = [];
  for (let t = from; t <= to; t += step) events.push(...tracker.update(frame, t));
  return events;
}

describe("CueTracker", () => {
  it("detects a sustained smile but not a single frame", () => {
    const t = new CueTracker();
    t.update(smiling, 0);
    expect(t.cues.smiling).toBe(false);
    run(t, smiling, 50, 800);
    expect(t.cues.smiling).toBe(true);
  });

  it("detects frowning and surprise", () => {
    const t = new CueTracker();
    run(t, { ...neutral, blendshapes: { browDownLeft: 0.8, browDownRight: 0.8 } }, 0, 800);
    expect(t.cues.frowning).toBe(true);
    const s = new CueTracker();
    run(s, { ...neutral, blendshapes: { browInnerUp: 0.8, jawOpen: 0.6 } }, 0, 800);
    expect(s.cues.surprised).toBe(true);
  });

  it("emits a gesture event once when the gesture is held", () => {
    const t = new CueTracker();
    const events = run(t, { ...neutral, gesture: "Open_Palm" }, 0, 2000);
    expect(events.filter((e) => e === "gesture:Open_Palm")).toHaveLength(1);
    expect(t.cues.gesture).toBe("Open_Palm");
  });

  it("does not emit a gesture for a flicker", () => {
    const t = new CueTracker();
    expect(t.update({ ...neutral, gesture: "Thumb_Up" }, 0)).toEqual([]);
    expect(t.update(neutral, 50)).toEqual([]);
    expect(t.cues.gesture).toBeNull();
  });

  it("can emit the same gesture again after it was released", () => {
    const t = new CueTracker();
    const palm = { ...neutral, gesture: "Open_Palm" };
    run(t, palm, 0, 1000);
    run(t, neutral, 1050, 2000);
    expect(run(t, palm, 2050, 3000)).toContain("gesture:Open_Palm");
  });

  it("reports presence changes", () => {
    const t = new CueTracker();
    expect(run(t, neutral, 0, 500)).toContain("user-arrived");
    expect(t.cues.present).toBe(true);
    expect(run(t, { ...neutral, faceVisible: false }, 550, 3000)).toContain("user-left");
    expect(t.cues.present).toBe(false);
  });

  it("smooths the gaze target", () => {
    const t = new CueTracker();
    run(t, { ...neutral, faceCenter: { x: 0.9, y: 0.5 } }, 0, 2000);
    expect(t.cues.gaze.x).toBeGreaterThan(0.8);
  });
});

describe("describeCues", () => {
  it("returns null when nothing notable is going on", () => {
    expect(describeCues(new CueTracker().cues)).toBeNull();
  });

  it("describes expression and gesture in one sentence", () => {
    const t = new CueTracker();
    run(t, { ...smiling, gesture: "Thumb_Up" }, 0, 1500);
    expect(describeCues(t.cues)).toBe("Kamera-Beobachtung: Der Nutzer lächelt und zeigt einen Daumen nach oben.");
  });

  it("mentions when nobody is visible", () => {
    const t = new CueTracker();
    run(t, neutral, 0, 500);
    run(t, { ...neutral, faceVisible: false }, 550, 3000);
    expect(describeCues(t.cues)).toBe("Kamera-Beobachtung: Niemand ist vor der Kamera zu sehen.");
  });
});
