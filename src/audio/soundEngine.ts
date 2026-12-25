/**
 * Pure Web Audio API procedural sound engine for Családi Expedíció.
 * Rich, warm, family-friendly SFX with zero external audio files.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;

  constructor() {
    try {
      const saved = localStorage.getItem('csaladi_expedicio_muted');
      if (saved === 'true') this.muted = true;
    } catch {
      // Ignore storage access errors
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem('csaladi_expedicio_muted', String(muted));
    } catch {
      // Ignore storage access errors
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playUiNav();
    }
    return this.muted;
  }

  public unlock(): AudioContext | null {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  public getSharedContext(): AudioContext | null {
    return this.ensureContext();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const length = ctx.sampleRate * 0.6;
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = buf;
    return buf;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    startOffset = 0,
    endFreq?: number
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  /** Crisp festive sleigh-bell shimmer burst */
  public playSleighBell(volume = 0.08, startOffset = 0): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(6800 + Math.random() * 900, now);
    hp.Q.setValueAtTime(3.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.16);
  }

  /** Subtle UI focus / navigation click */
  public playUiNav(): void {
    this.playTone(560, 0.05, 'triangle', 0.06, 0, 460);
  }

  /** Cheerful sleigh-bell chime announcing the next player's turn! */
  public playTurnStart(): void {
    this.playSleighBell(0.075, 0.0);
    this.playSleighBell(0.055, 0.11);
    const notes: Array<[number, number]> = [
      [392.0, 0.0], // G4
      [493.88, 0.08], // B4
      [587.33, 0.16], // D5
      [783.99, 0.25], // G5
    ];
    notes.forEach(([f, off], idx) => {
      this.playTone(f, idx === 3 ? 0.55 : 0.22, 'triangle', idx === 3 ? 0.15 : 0.11, off);
      this.playTone(f * 2, idx === 3 ? 0.45 : 0.15, 'sine', 0.045, off + 0.01);
    });
  }

  /** Energetic wooden cup shake + lift whoosh when throwing the 3D die */
  public playDiceThrow(): void {
    this.playDiceRollTick();
    this.playTone(210, 0.16, 'sine', 0.09, 0, 480);
    this.playSleighBell(0.04, 0.06);
  }

  /** Crisp woody rattle click as the die tumbles & bounces */
  public playDiceRollTick(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'square';
    const base = 260 + Math.random() * 210;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.048);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980 + Math.random() * 680, now);
    filter.Q.setValueAtTime(2.8, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Satisfying wooden thud + bright chime sparkle when the die settles on its face */
  public playDiceLand(): void {
    this.playTone(155, 0.14, 'triangle', 0.22, 0, 62);
    this.playTone(587.33, 0.18, 'sine', 0.09, 0.015, 783.99);
    this.playSleighBell(0.055, 0.02);
  }

  /** Soft marimba-like hop note as a pawn jumps from tile to tile */
  public playPawnHop(stepIndex = 0, backwards = false): void {
    const scale = [330, 370, 392, 440, 494, 523.25, 587.33, 659.25];
    const base = backwards
      ? Math.max(185, 340 - stepIndex * 32)
      : scale[stepIndex % scale.length];
    this.playTone(base * 0.88, 0.1, 'triangle', 0.13, 0, base * 1.14);
    this.playTone(base * 1.98, 0.07, 'sine', 0.04, 0.01, base * 1.6);
  }

  /** Dramatic timpani boom + twin bell ring when 2 players land on the same tile for a VS duel! */
  public playVsClash(): void {
    this.playTone(125, 0.42, 'triangle', 0.26, 0, 48);
    this.playTone(523.25, 0.35, 'triangle', 0.14, 0.04);
    this.playTone(622.25, 0.38, 'triangle', 0.13, 0.12);
    this.playTone(783.99, 0.55, 'sine', 0.14, 0.2);
    this.playSleighBell(0.08, 0.05);
    this.playSleighBell(0.07, 0.2);
  }

  /**
   * Countdown tick for last 10 seconds.
   * For <= 3 seconds, plays higher pitch double tick for urgency.
   */
  public playTimerTick(secondsLeft: number): void {
    if (secondsLeft <= 0 || secondsLeft > 10) return;
    if (secondsLeft <= 3) {
      this.playTone(1046, 0.065, 'triangle', 0.15, 0, 920);
      this.playTone(1318, 0.07, 'triangle', 0.13, 0.2, 1180);
    } else {
      const pitch = 620 + (10 - secondsLeft) * 32;
      this.playTone(pitch, 0.055, 'triangle', 0.095, 0, pitch * 0.86);
    }
  }

  /** Soft double bell when timer runs out */
  public playTimerEnd(): void {
    this.playTone(349.23, 0.24, 'triangle', 0.15, 0, 300);
    this.playTone(261.63, 0.36, 'triangle', 0.16, 0.16, 200);
  }

  /** Sparkling Christmas glockenspiel cascade + warm major-9th chord when winning/answering right */
  public playSuccessChord(): void {
    this.playSleighBell(0.07, 0.02);
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.65 : 0.38, 'triangle', 0.125, idx * 0.052);
      this.playTone(n * 0.5, 0.5, 'sine', 0.045, idx * 0.052);
    });
  }

  /** Gentle descending comedic horn sigh for misses / losses (warm & family-friendly) */
  public playFailSoft(): void {
    this.playTone(329.63, 0.18, 'triangle', 0.12, 0, 293.66);
    this.playTone(277.18, 0.22, 'triangle', 0.11, 0.15, 246.94);
    this.playTone(220.0, 0.36, 'sine', 0.13, 0.32, 168);
  }

  /** Event wind sweep (Hátszél / Szembeszél / Helycsere) */
  public playEventWhoosh(positive = true): void {
    if (positive) {
      this.playTone(280, 0.24, 'sine', 0.11, 0, 680);
      this.playTone(420, 0.28, 'triangle', 0.09, 0.06, 920);
      this.playSleighBell(0.05, 0.08);
    } else {
      this.playTone(540, 0.28, 'sine', 0.12, 0, 210);
    }
  }

  /** Minigame reward chime scaled by tier (0..3) */
  public playMinigameHit(tier: 0 | 1 | 2 | 3): void {
    if (tier === 0) {
      this.playFailSoft();
    } else if (tier === 1) {
      this.playTone(523.25, 0.18, 'triangle', 0.13);
      this.playSleighBell(0.04, 0.02);
    } else if (tier === 2) {
      this.playTone(523.25, 0.15, 'triangle', 0.13, 0);
      this.playTone(659.25, 0.26, 'triangle', 0.14, 0.08);
      this.playSleighBell(0.055, 0.09);
    } else {
      this.playSuccessChord();
    }
  }

  /** Grand festive Christmas victory fanfare with sleigh-bell finale */
  public playVictoryFanfare(): void {
    const seq: Array<[number, number, number]> = [
      [523.25, 0.15, 0.0],
      [659.25, 0.15, 0.12],
      [783.99, 0.15, 0.24],
      [1046.5, 0.34, 0.36],
      [783.99, 0.14, 0.62],
      [987.77, 0.14, 0.74],
      [1046.5, 0.28, 0.86],
      [1318.5, 0.75, 1.08],
    ];
    seq.forEach(([freq, dur, offset]) => {
      this.playTone(freq, dur, 'triangle', 0.15, offset);
      this.playTone(freq * 0.5, dur + 0.12, 'sine', 0.075, offset);
    });
    this.playSleighBell(0.08, 0.0);
    this.playSleighBell(0.08, 0.36);
    this.playSleighBell(0.09, 0.86);
    this.playSleighBell(0.09, 1.08);
  }

  /** Dramatic festive sleigh-bell flurry & warm brass chord announcing Santa's flyover! */
  public playSantaArrival(): void {
    [0, 0.14, 0.28, 0.44, 0.62, 0.82].forEach((off, i) => {
      this.playSleighBell(i % 2 === 0 ? 0.11 : 0.08, off);
    });
    // Cheerful bouncy Ho-Ho-Ho brassy intervals
    const fanfare: Array<[number, number, number]> = [
      [293.66, 0.18, 0.05], // D4
      [369.99, 0.18, 0.22], // F#4
      [440.0, 0.24, 0.39], // A4
      [587.33, 0.55, 0.58], // D5
      [739.99, 0.65, 0.72], // F#5
      [880.0, 0.78, 0.85], // A5
    ];
    fanfare.forEach(([freq, dur, off]) => {
      this.playTone(freq, dur, 'triangle', 0.14, off);
      this.playTone(freq * 0.5, dur + 0.08, 'sine', 0.06, off);
    });
  }

  /** Shimmering ascending golden harp glissando when throwing Santa's Golden Die! */
  public playGoldenDiceCharge(): void {
    this.playDiceThrow();
    const arp = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    arp.forEach((f, idx) => {
      this.playTone(f, 0.32, 'sine', 0.09, idx * 0.045);
    });
    this.playSleighBell(0.08, 0.08);
    this.playSleighBell(0.09, 0.22);
  }

  /** Radiant royal chime burst when the Golden Die lands on 4, 5, or 6! */
  public playGoldenDiceLand(): void {
    this.playTone(130.81, 0.28, 'triangle', 0.22, 0, 58);
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((f, idx) => {
      this.playTone(f, 0.65, 'triangle', 0.12, idx * 0.035);
    });
    this.playSleighBell(0.11, 0.02);
    this.playSleighBell(0.09, 0.16);
  }

  /** Exciting party siren/horn alert before every 5th-round Silvester rocket salvo */
  public playRocketAlert(): void {
    [0, 0.22, 0.44].forEach((off, i) => {
      this.playTone(440 + i * 110, 0.18, 'triangle', 0.15, off, 660 + i * 120);
    });
    this.playTone(880, 0.35, 'sine', 0.12, 0.68, 1320);
  }

  /** Whooshing rocket whistle launching up into the night sky */
  public playRocketLaunch(pitchOffset = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    // Ascending whistle
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320 + pitchOffset, now);
    osc.frequency.exponentialRampToValueAtTime(1480 + pitchOffset * 1.4, now + 0.55);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.66);

    // Fizzing propellant noise burst
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1800, now);
    bp.frequency.exponentialRampToValueAtTime(4200, now + 0.5);
    bp.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.09, now + 0.05);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.56);
  }

  /** Warm booming firework explosion with crackling sparkle tail */
  public playFireworkBoom(intensity = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    // Deep punchy thump
    const bass = ctx.createOscillator();
    const bg = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(135, now);
    bass.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.linearRampToValueAtTime(0.24 * intensity, now + 0.012);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    bass.connect(bg);
    bg.connect(ctx.destination);
    bass.start(now);
    bass.stop(now + 0.52);

    // Burst roar
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3400, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + 0.55);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.22 * intensity, now + 0.01);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.6);

    // Sparkling high crackles
    [0.08, 0.16, 0.27, 0.36].forEach((off, idx) => {
      this.playTone(
        1900 + idx * 380 + Math.random() * 400,
        0.09,
        'triangle',
        0.032 * intensity,
        off,
        900
      );
    });
  }
}

export const soundEngine = new SoundEngine();
