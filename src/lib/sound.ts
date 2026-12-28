/** What the Hush stole, in the order it comes back. */
export const SONG_PARTS = ['Drums', 'Bass', 'Melody', 'Harmony'] as const;
const PART_AT = [0.16, 0.4, 0.66, 0.92];
const MUSIC_VOL = 0.55;

class ArcticSoundEngine {
  private ctx: AudioContext | null = null;
  private isMuted = false;
  private sfx: GainNode | null = null;
  private music: GainNode | null = null;

  public get muted(): boolean {
    return this.isMuted;
  }

  /** Silences music and engines straight away, not just the next effect. */
  public set muted(value: boolean) {
    this.isMuted = value;
    if (!this.ctx) return;
    if (value) this.ctx.suspend().catch(() => {});
    else this.ctx.resume().catch(() => {});
  }

  /** Everything passes one limiter so layered hits never clip. */
  private bus(ctx: AudioContext): GainNode {
    if (!this.sfx) this.buildMixer(ctx);
    return this.sfx!;
  }

  private buildMixer(ctx: AudioContext): void {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 6;
    limiter.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 1.35;
    this.sfx.connect(limiter);
    this.music = ctx.createGain();
    this.music.gain.value = MUSIC_VOL;
    this.veil = ctx.createBiquadFilter();
    this.veil.type = 'lowpass';
    this.veil.frequency.value = 420;
    this.music.connect(this.veil);
    this.veil.connect(limiter);
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private pickupRun = 0;
  private lastPickup = 0;

  /** A rising note for each trick in a chain. */
  public playChain(step: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const root = 392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(8, Math.max(1, step)) - 1] / 12);
    [1, 1.5].forEach((ratio, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = root * ratio;
      gain.gain.setValueAtTime(0.0001, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.09, now + i * 0.05 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.05 + 0.24);
      osc.connect(gain);
      gain.connect(this.bus(ctx));
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.26);
    });
  }

  public playPickup(kind: 'drop' | 'gem' | 'power'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Coins taken in quick succession climb the scale
    this.pickupRun = now - this.lastPickup < 0.8 ? Math.min(14, this.pickupRun + 1) : 0;
    this.lastPickup = now;
    const lift = 2 ** ([0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24][this.pickupRun] / 12);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === 'drop') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520 * lift, now);
      osc.frequency.exponentialRampToValueAtTime(880 * lift, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    } else if (kind === 'gem') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(990, now + 0.05);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 0.14);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(1046, now + 0.22);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    }

    osc.connect(gain);
    gain.connect(this.bus(ctx));
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playDash(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(130, now + 0.15);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.bus(ctx));
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playThrow(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.09);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.bus(ctx));
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playHit(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.14);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.bus(ctx));
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playRoundEnd(victory: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = victory ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 349.23, 293.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.bus(ctx));
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playEmote(kind: 'wave' | 'dance'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = kind === 'wave' ? [587.33, 880.0] : [523.25, 659.25, 783.99, 987.77];
    const step = kind === 'wave' ? 0.085 : 0.075;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'wave' ? 'sine' : 'triangle';
      const t = now + idx * step;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.bus(ctx));
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playWellRitual(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(this.bus(ctx));
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }
  public playBlaster(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.085);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(this.bus(ctx));
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playBoost(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.22);
    gain.gain.setValueAtTime(0.095, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.bus(ctx));
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playLap(finalLap = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = finalLap ? [659.25, 880, 1046.5, 1318.5] : [523.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(this.bus(ctx));
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playPunch(heavy = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 210 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 52 : 95, now + (heavy ? 0.14 : 0.08));
    gain.gain.setValueAtTime(heavy ? 0.12 : 0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.09));
    osc.connect(gain);
    gain.connect(this.bus(ctx));
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playSlam(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.bus(ctx));
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playBell(rings = 1): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    for (let i = 0; i < rings; i++) {
      const t = now + i * 0.18;
      [880, 1318.5].forEach((freq, j) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(j === 0 ? 0.1 : 0.06, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        osc.connect(gain);
        gain.connect(this.bus(ctx));
        osc.start(t);
        osc.stop(t + 0.34);
      });
    }
  }

  public playPinTick(count: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420 + count * 120, now);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.bus(ctx));
    osc.start(now);
    osc.stop(now + 0.13);
  }
  private noiseBuffer: AudioBuffer | null = null;
  private lastStepMs = 0;

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  public playFootstep(
    surface: 'snow' | 'ice' | 'metal' | 'stone' = 'snow',
    speedNorm = 0.6
  ): void {
    const nowMs = performance.now();
    if (nowMs - this.lastStepMs < 95) return;
    this.lastStepMs = nowMs;

    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1.25, speedNorm));
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const jitter = 0.9 + Math.random() * 0.22;

    if (surface === 'ice') {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1900 * jitter, now);
      gain.gain.setValueAtTime(0.022 * clamped, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    } else if (surface === 'metal') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(620 * jitter, now);
      filter.Q.setValueAtTime(4.5, now);
      gain.gain.setValueAtTime(0.032 * clamped, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    } else if (surface === 'stone') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(480 * jitter, now);
      filter.Q.setValueAtTime(2.2, now);
      gain.gain.setValueAtTime(0.028 * clamped, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    } else {
      // Crisp packed-snow crunch
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1050 * jitter, now);
      filter.Q.setValueAtTime(1.4, now);
      gain.gain.setValueAtTime(0.028 * clamped, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    }

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus(ctx));
    src.start(now);
    src.stop(now + 0.085);
  }

  public playLand(
    intensity = 0.5,
    surface: 'snow' | 'ice' | 'metal' | 'stone' = 'snow'
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const strength = Math.max(0.18, Math.min(1, intensity));

    // Soft low thud
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = surface === 'metal' ? 145 : surface === 'ice' ? 170 : 105;
    osc.frequency.setValueAtTime(baseFreq + strength * 30, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    oscGain.gain.setValueAtTime(0.055 * strength, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(oscGain);
    oscGain.connect(this.bus(ctx));
    osc.start(now);
    osc.stop(now + 0.13);

    // Matching crunch burst
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(surface === 'ice' ? 2100 : surface === 'metal' ? 760 : 900, now);
    filter.Q.setValueAtTime(surface === 'metal' ? 3.5 : 1.1, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.042 * strength, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.bus(ctx));
    src.start(now);
    src.stop(now + 0.11);
  }

  /** Filtered noise burst: the body of every whoosh, blast and crunch. */
  private burst(
    ctx: AudioContext, at: number, type: BiquadFilterType, from: number, to: number,
    dur: number, vol: number, q = 1
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.02, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus(ctx));
    src.start(at, Math.random() * 0.1);
    src.stop(at + dur + 0.02);
  }

  private tone(
    ctx: AudioContext, at: number, type: OscillatorType, from: number, to: number, dur: number, vol: number,
    out: AudioNode = this.bus(ctx)
  ): void {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain);
    gain.connect(out);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  /** Blade cutting air; later combo steps swing heavier. */
  public playSlash(step = 1): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const weight = Math.min(3, step);
    this.burst(ctx, t, 'bandpass', 3200 - weight * 450, 620, 0.13 + weight * 0.03, 0.16 + weight * 0.03, 1.6);
    this.tone(ctx, t, 'sine', 2100 - weight * 200, 900, 0.09, 0.018);
  }

  /** Steel meeting a body or armour. */
  public playBladeHit(heavy = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(ctx, t, 'highpass', 4200, 1600, 0.07, 0.2);
    this.tone(ctx, t, 'triangle', heavy ? 170 : 230, heavy ? 44 : 70, heavy ? 0.2 : 0.12, heavy ? 0.24 : 0.16);
    for (const f of [2637, 3951, 5274]) this.tone(ctx, t, 'sine', f * (0.98 + Math.random() * 0.04), f * 0.96, 0.24, 0.022);
  }

  public playClash(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(ctx, t, 'highpass', 6000, 2600, 0.05, 0.22);
    for (const f of [1760, 2489, 3520, 4186]) this.tone(ctx, t, 'square', f, f * 0.985, 0.32, 0.016);
  }

  /** Crack of the shot, low thump, then the room's tail. */
  public playGunshot(kind: 'pistol' | 'cannon' | 'burst' = 'pistol'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const big = kind === 'cannon';
    const vol = kind === 'burst' ? 0.15 : big ? 0.34 : 0.22;
    this.burst(ctx, t, 'highpass', 5200, 1300, 0.045, vol);
    this.burst(ctx, t, 'lowpass', big ? 2400 : 3600, 180, big ? 0.34 : 0.14, vol * 0.85);
    this.tone(ctx, t, 'sine', big ? 150 : 210, big ? 34 : 60, big ? 0.26 : 0.1, vol * 0.9);
  }

  public playExplosion(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(ctx, t, 'lowpass', 3200, 70, 0.6, 0.38);
    this.tone(ctx, t, 'sine', 120, 26, 0.5, 0.34);
  }

  public playIceShatter(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(ctx, t, 'highpass', 2600, 6500, 0.16, 0.13);
    for (let i = 0; i < 5; i++) {
      const f = 1800 + Math.random() * 3200;
      this.tone(ctx, t + i * 0.022, 'triangle', f, f * 0.8, 0.09, 0.03);
    }
  }

  public playGrowl(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(ctx, t, 'sawtooth', 118, 62, 0.34, 0.07);
    this.burst(ctx, t, 'bandpass', 420, 210, 0.32, 0.1, 3);
  }

  public playNitro(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(ctx, t, 'bandpass', 480, 3400, 0.7, 0.2, 0.8);
    this.tone(ctx, t, 'sawtooth', 90, 380, 0.5, 0.06);
  }

  public playSkid(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.burst(ctx, ctx.currentTime, 'bandpass', 1500, 700, 0.28, 0.13, 2.4);
  }

  public playFire(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(ctx, t, 'bandpass', 300, 1500, 0.55, 0.22, 0.7);
    [392, 523.25, 659.25].forEach((f, i) => this.tone(ctx, t + 0.12 + i * 0.09, 'triangle', f, f, 0.35, 0.07));
  }

  private motor: { a: OscillatorNode; b: OscillatorNode; filter: BiquadFilterNode; gain: GainNode } | null = null;

  /** Continuous motor note. `revs` 0..1 follows speed, `load` 0..1 the throttle. */
  public setEngine(revs: number, load: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    if (!this.motor) {
      const a = ctx.createOscillator();
      const b = ctx.createOscillator();
      a.type = 'sawtooth';
      b.type = 'square';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 2;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      a.connect(filter);
      b.connect(filter);
      filter.connect(gain);
      gain.connect(this.bus(ctx));
      a.start();
      b.start();
      this.motor = { a, b, filter, gain };
    }
    // Three gears: the note climbs, drops back and climbs again
    const r = Math.max(0, Math.min(1.3, revs)) * 3;
    const gear = Math.min(2, Math.floor(r));
    const hz = 46 + gear * 9 + (r - gear) * 46;
    const t = ctx.currentTime;
    this.motor.a.frequency.setTargetAtTime(hz, t, 0.05);
    this.motor.b.frequency.setTargetAtTime(hz * 0.502, t, 0.05);
    this.motor.filter.frequency.setTargetAtTime(260 + load * 900 + revs * 700, t, 0.06);
    this.motor.gain.gain.setTargetAtTime(0.035 + load * 0.035, t, 0.08);
  }

  public stopEngine(): void {
    if (!this.motor || !this.ctx) return;
    const { a, b, gain } = this.motor;
    const t = this.ctx.currentTime;
    gain.gain.setTargetAtTime(0, t, 0.06);
    a.stop(t + 0.4);
    b.stop(t + 0.4);
    this.motor = null;
  }

  private song: { timer: number; step: number; nextAt: number; score: Score; intensity: number } | null = null;

  /** Muffles everything while the song is still missing. */
  private veil: BiquadFilterNode | null = null;
  private returned = 0;
  private lastStrike = 0;
  private lastLoss = 0;
  private outro = 0;
  private songListeners = new Set<() => void>();
  public songParts = 0;

  /** 0 = hushed, 1 = the whole song is back. */
  public get songReturned(): number {
    return this.returned;
  }

  public onSong = (listener: () => void): (() => void) => {
    this.songListeners.add(listener);
    return () => { this.songListeners.delete(listener); };
  };

  private setReturned(value: number): void {
    this.returned = Math.max(0, Math.min(1, value));
    if (this.veil && this.ctx) this.veil.frequency.setTargetAtTime(420 * 40 ** this.returned, this.ctx.currentTime, 0.4);
    const parts = PART_AT.filter((at) => this.returned >= at).length;
    if (parts === this.songParts) return;
    const gained = parts > this.songParts;
    this.songParts = parts;
    const ctx = this.song ? this.ensureCtx() : null;
    if (ctx) {
      const s = this.song!.score;
      const notes = gained ? [0, s.minor ? 3 : 4, 7, 12] : [7, 0];
      notes.forEach((n, i) => {
        const hz = s.root * 4 * 2 ** (n / 12);
        this.tone(ctx, ctx.currentTime + i * 0.07, 'triangle', hz, gained ? hz : hz * 0.8, 0.34, gained ? 0.06 : 0.05);
      });
    }
    this.songListeners.forEach((l) => l());
  }

  /** A new attempt starts in silence. */
  public hushSong(): void {
    this.lastLoss = 0;
    this.outro = 0;
    this.setReturned(0);
  }

  /** Sets how much of the song plays, for scenes that lead it themselves. */
  public setSong(value: number): void {
    if (this.song && Math.abs(value - this.returned) > 0.008) this.setReturned(value);
  }

  /** Something the player did gives a little of the song back. */
  public wakeSong(kind: 'coin' | 'move' | 'strike' | 'boom' | 'power'): void {
    if (!this.song || this.outro) return;
    if (kind === 'strike' || kind === 'move') {
      const now = performance.now();
      if (now - this.lastStrike < 400) return;
      this.lastStrike = now;
    }
    this.setReturned(this.returned + { coin: 0.022, move: 0.006, strike: 0.008, boom: 0.03, power: 0.07 }[kind]);
  }

  /** Getting hurt costs the newest part, at most once every few seconds. */
  public loseSongPart(): void {
    const now = performance.now();
    if (!this.song || this.outro || now - this.lastLoss < 4000) return;
    this.lastLoss = now;
    this.setReturned(this.songParts ? PART_AT[this.songParts - 1] - 0.07 : this.returned * 0.5);
  }

  /** Being further along pulls the song back too, so the last stretch always plays in full. */
  public leadSong(progress: number, dt: number): void {
    if (!this.song || this.outro) return;
    const final = progress >= 0.85;
    const goal = final ? 1 : progress * 0.9;
    if (this.returned < goal) this.setReturned(Math.min(goal, this.returned + dt * (final ? 0.14 : 0.03)));
  }

  /** The fight gets its own score, with whatever parts are already back. */
  public bossMusic(): void {
    if (this.song) Object.assign(this.song, { score: SCORES.boss_finale, step: 0 });
  }

  /** Two short notes just before a boss strikes. */
  public playWarning(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    for (const i of [0, 1]) this.tone(ctx, ctx.currentTime + i * 0.13, 'square', 740, 740, 0.09, 0.06);
  }

  /** A win lets the finished song play on under the results. */
  public resolveSong(): void {
    if (!this.song) return;
    this.setReturned(1);
    this.outro = 1;
  }

  /** Loops a generated score for the level's theme until `stopMusic`. */
  public startMusic(tag: string, tempo: 'calm' | 'drive' = 'drive'): void {
    this.stopMusic(true);
    if (this.music && this.ctx) {
      this.music.gain.cancelScheduledValues(this.ctx.currentTime);
      this.music.gain.setValueAtTime(MUSIC_VOL, this.ctx.currentTime);
    }
    const base = SCORES[tag] ?? SCORES.alpine_dawn;
    const score = { ...base, bpm: tempo === 'drive' ? base.bpm : Math.round(base.bpm * 0.84) };
    this.song = {
      timer: window.setInterval(() => this.scheduleMusic(), 60),
      step: 0, nextAt: 0, score, intensity: 0,
    };
    this.scheduleMusic();
  }

  public stopMusic(now = false): void {
    if (!this.song) return;
    if (this.outro === 1 && !now && this.music && this.ctx?.state === 'running') {
      // Step back for the fanfare, swell, then fade
      this.outro = 2;
      const { song, music } = this;
      const t = this.ctx.currentTime;
      music.gain.setTargetAtTime(0.16, t, 0.08);
      music.gain.setTargetAtTime(MUSIC_VOL, t + 1.3, 0.5);
      music.gain.setTargetAtTime(0, t + 6.5, 0.9);
      window.setTimeout(() => {
        if (this.song === song) this.stopMusic(true);
      }, 9500);
      return;
    }
    this.outro = 0;
    window.clearInterval(this.song.timer);
    this.song = null;
  }

  /** 0 = exploring, 1 = boss or final stretch: adds drums and a second voice. */
  public setMusicIntensity(value: number): void {
    if (this.song) this.song.intensity = Math.max(0, Math.min(1, value));
  }

  private scheduleMusic(): void {
    const song = this.song;
    const ctx = song && !document.hidden ? this.ensureCtx() : null;
    if (!song || !ctx || ctx.state !== 'running') return;
    if (!this.music) this.buildMixer(ctx);
    const out = this.music!;
    const sixteenth = 60 / song.score.bpm / 4;
    if (song.nextAt < ctx.currentTime) song.nextAt = ctx.currentTime + 0.05;
    while (song.nextAt < ctx.currentTime + 0.22) {
      this.playStep(ctx, out, song.score, song.step, song.nextAt, sixteenth, song.intensity, this.songParts);
      song.step += 1;
      song.nextAt += sixteenth;
    }
  }

  private playStep(
    ctx: AudioContext, out: GainNode, s: Score, step: number, at: number, len: number, intensity: number, parts: number
  ): void {
    const beat = step % 16;
    const bar = Math.floor(step / 16);
    const chord = s.chords[bar % s.chords.length];
    const hz = (semi: number) => s.root * 2 ** (semi / 12);

    if (beat === 0) {
      // Slow pad breathing under the whole bar
      for (const [i, n] of [0, s.minor ? 3 : 4, 7].entries()) {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = hz(chord + n + 12);
        osc.detune.value = (i - 1) * 9;
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(s.bright * 0.5, at);
        lp.frequency.linearRampToValueAtTime(s.bright, at + len * 8);
        lp.frequency.linearRampToValueAtTime(s.bright * 0.5, at + len * 16);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(0.022, at + len * 4);
        g.gain.linearRampToValueAtTime(0.0001, at + len * 17);
        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(at);
        osc.stop(at + len * 17);
      }
    }
    if (parts > 1 && s.bass.includes(beat)) this.tone(ctx, at, 'triangle', hz(chord - 12), hz(chord - 12), len * 1.8, 0.13, out);
    const lead = s.lead[(step + (bar % 4 === 3 ? 5 : 0)) % s.lead.length];
    if (parts > 2 && lead !== null && (bar % 8 !== 7 || beat < 8)) {
      this.tone(ctx, at, s.voice, hz(chord + lead + 24), hz(chord + lead + 24), len * 2.6, 0.032, out);
      if (parts > 3 || intensity > 0.6) this.tone(ctx, at + len / 2, s.voice, hz(chord + lead + 12), hz(chord + lead + 12), len, 0.02, out);
    }
    const drums = parts > 0;
    if (drums && (beat % 8 === 0 || (intensity > 0.6 && beat % 4 === 0))) this.tone(ctx, at, 'sine', 128, 40, 0.16, 0.2, out);
    if (drums && beat % 8 === 4) this.drumNoise(ctx, out, at, 1700, 0.11, 0.07);
    if (drums && beat % (intensity > 0.6 ? 1 : 2) === 0) this.drumNoise(ctx, out, at, 7200, 0.03, beat % 4 === 2 ? 0.035 : 0.018);
  }

  private drumNoise(ctx: AudioContext, out: GainNode, at: number, freq: number, dur: number, vol: number): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(out);
    src.start(at);
    src.stop(at + dur + 0.01);
  }
}

interface Score {
  bpm: number;
  root: number;
  minor: boolean;
  /** Chord roots in semitones, one per bar. */
  chords: number[];
  /** Sixteenths the bass lands on. */
  bass: number[];
  /** Semitones above the chord, or a rest. */
  lead: (number | null)[];
  voice: OscillatorType;
  bright: number;
  drums: boolean;
}

const r = null;
/** One score per level theme. */
const SCORES: Record<string, Score> = {
  alpine_dawn: { bpm: 104, root: 98, minor: false, chords: [0, 7, 9, 5], bass: [0, 6, 8, 14], lead: [0, r, 4, r, 7, r, 12, r, 11, r, 7, r, 4, r, 7, r], voice: 'triangle', bright: 900, drums: true },
  night_wind: { bpm: 92, root: 82.4, minor: true, chords: [0, 0, -4, -2], bass: [0, 10], lead: [r, r, 7, r, r, 12, r, r, 10, r, r, 7, r, 3, r, r], voice: 'sine', bright: 620, drums: false },
  aurora_synth: { bpm: 112, root: 87.3, minor: true, chords: [0, 3, -4, -2], bass: [0, 3, 8, 11], lead: [0, 7, 12, 7, 15, 12, 7, 12, 0, 7, 10, 7, 14, 10, 7, 10], voice: 'triangle', bright: 1300, drums: true },
  crystal_cave: { bpm: 88, root: 110, minor: true, chords: [0, -2, -4, -2], bass: [0], lead: [12, r, r, 19, r, r, 15, r, r, r, 24, r, 19, r, r, r], voice: 'sine', bright: 700, drums: false },
  glacier_pulse: { bpm: 118, root: 73.4, minor: true, chords: [0, 0, 3, -2], bass: [0, 2, 6, 8, 10, 14], lead: [0, r, r, 3, r, r, 7, r, 10, r, r, 7, r, r, 3, r], voice: 'square', bright: 850, drums: true },
  ember_drive: { bpm: 124, root: 82.4, minor: true, chords: [0, 1, 0, -2], bass: [0, 3, 6, 8, 11, 14], lead: [0, r, 1, r, 4, r, 7, r, 8, 7, r, 4, r, 1, r, r], voice: 'square', bright: 780, drums: true },
  storm_drums: { bpm: 128, root: 77.8, minor: true, chords: [0, -4, -2, 0], bass: [0, 4, 7, 10, 12], lead: [7, r, r, 7, r, 10, r, r, 12, r, r, 10, r, 7, r, r], voice: 'triangle', bright: 720, drums: true },
  synthwave_race: { bpm: 126, root: 87.3, minor: true, chords: [0, -4, 3, -2], bass: [0, 2, 4, 6, 8, 10, 12, 14], lead: [0, r, 12, r, 7, r, 15, 14, r, 12, r, 7, 10, r, 7, r], voice: 'sawtooth', bright: 1500, drums: true },
  orbital_drift: { bpm: 100, root: 92.5, minor: false, chords: [0, 2, 7, 5], bass: [0, 8], lead: [7, r, r, 14, r, r, 12, r, 19, r, r, 14, r, r, 11, r], voice: 'sine', bright: 1200, drums: true },
  boss_finale: { bpm: 138, root: 73.4, minor: true, chords: [0, 1, -4, -1], bass: [0, 2, 3, 6, 8, 10, 11, 14], lead: [0, 3, r, 7, r, 6, r, 3, 12, r, 11, r, 7, r, 6, 3], voice: 'square', bright: 1000, drums: true },
};

export const soundEngine = new ArcticSoundEngine();
