import { rms } from "./levels";

/**
 * Owns the AudioContext: HAL voice effect chain, output/mic level metering.
 * Must be unlocked from a user gesture (browser autoplay policies).
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private input!: GainNode;
  private dry!: GainNode;
  private wet!: GainNode;
  private shaping: { node: BiquadFilterNode; gain: number }[] = [];
  private outAnalyser!: AnalyserNode;
  private micAnalyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private readonly buf = new Float32Array(1024);
  private halFilter = true;
  pitch = 0.94;

  get context(): AudioContext {
    if (!this.ctx) throw new Error("Audio not initialised");
    return this.ctx;
  }

  async unlock(): Promise<void> {
    const ctx = this.ctx ?? this.build();
    if (ctx.state === "suspended") await ctx.resume();
  }

  setHalFilter(enabled: boolean): void {
    this.halFilter = enabled;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wet.gain.setTargetAtTime(enabled ? 0.22 : 0, t, 0.05);
    this.shaping.forEach((s) => (s.node.gain.value = enabled ? s.gain : 0));
  }

  async decode(data: ArrayBuffer): Promise<AudioBuffer> {
    return this.context.decodeAudioData(data);
  }

  /** Playback speed applied by play() (the HAL pitch shift slows the voice down). */
  get playbackRate(): number {
    return this.halFilter ? this.pitch : 1;
  }

  /** Plays a buffer through the HAL chain; resolves when done or aborted. */
  play(buffer: AudioBuffer, signal: AbortSignal): Promise<void> {
    const ctx = this.context;
    return new Promise((resolve) => {
      if (signal.aborted) return resolve();
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = this.playbackRate;
      src.connect(this.input);
      const finish = () => {
        signal.removeEventListener("abort", onAbort);
        src.disconnect();
        resolve();
      };
      const onAbort = () => {
        try {
          src.stop();
        } catch {
          /* already stopped */
        }
        finish();
      };
      src.onended = finish;
      signal.addEventListener("abort", onAbort, { once: true });
      src.start();
    });
  }

  outputLevel(): number {
    if (!this.ctx) return 0;
    this.outAnalyser.getFloatTimeDomainData(this.buf);
    return rms(this.buf);
  }

  async microphone(): Promise<MediaStream> {
    if (this.micStream?.active) return this.micStream;
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const ctx = this.context;
    this.micAnalyser = ctx.createAnalyser();
    this.micAnalyser.fftSize = 1024;
    ctx.createMediaStreamSource(this.micStream).connect(this.micAnalyser);
    return this.micStream;
  }

  /** Stops the microphone so the browser's recording indicator goes off too. */
  releaseMicrophone(): void {
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
    this.micAnalyser?.disconnect();
    this.micAnalyser = null;
  }

  micLevel(): number {
    if (!this.micAnalyser) return 0;
    this.micAnalyser.getFloatTimeDomainData(this.buf);
    return rms(this.buf);
  }

  private build(): AudioContext {
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.outAnalyser = ctx.createAnalyser();
    this.outAnalyser.fftSize = 1024;

    // Gentle "ship computer" EQ: trim rumble, warm low-mids, soft presence, tame hiss.
    const mk = (type: BiquadFilterType, freq: number, gain: number, q = 0.8) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      f.gain.value = gain;
      return { node: f, gain };
    };
    const highpass = mk("highpass", 85, 0, 0.7).node;
    this.shaping = [mk("peaking", 220, 2.5), mk("peaking", 2800, 1.5), mk("highshelf", 7500, -6)];
    const convolver = ctx.createConvolver();
    convolver.buffer = makeRoomImpulse(ctx, 1.1);

    this.input.connect(highpass);
    let node: AudioNode = highpass;
    for (const { node: f } of this.shaping) {
      node.connect(f);
      node = f;
    }
    node.connect(this.dry);
    node.connect(convolver);
    convolver.connect(this.wet);
    this.dry.connect(this.outAnalyser);
    this.wet.connect(this.outAnalyser);
    this.outAnalyser.connect(ctx.destination);
    this.setHalFilter(this.halFilter);
    return ctx;
  }
}

/** Synthetic small-room impulse response (no external assets needed). */
function makeRoomImpulse(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.2);
    }
  }
  return impulse;
}
