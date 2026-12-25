/**
 * Dual-Style Adaptive Title Screen Music (pure Web Audio API).
 * Both Christmas ("christmas") and New Year's Eve ("silvester") arrangements share the
 * EXACT same 136 BPM clock, 32-bar (128-beat) structure, and harmonic timeline so
 * switching themes on the Title Screen seamlessly crossfades styles right on the exact beat!
 *
 * - Christmas: Upbeat festive swing-pop with sleigh bells, sparkling glockenspiel/celesta,
 *   warm tubular bell chimes, bouncy tuba bass, crisp claps, and joyful marimba comping.
 * - Silvester: High-energy festival electro-dance with pumping four-on-the-floor kick,
 *   snappy disco claps, sizzling hi-hats, bright party synth-brass lead, octave bassline,
 *   sparkling arpeggios, cowbell groove, and celebratory whistle/shimmer accents.
 */
import type { MapTheme } from '../types/game';
import { soundEngine } from './soundEngine';

function hz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

type VoiceKind =
  // Christmas palette
  | 'sleighBell'
  | 'glock'
  | 'chime'
  | 'marimba'
  | 'xmasBass'
  | 'xmasChord'
  | 'xmasKick'
  | 'xmasClap'
  // Silvester palette
  | 'partyBrass'
  | 'synthArp'
  | 'discoBass'
  | 'partyStab'
  | 'nyKick'
  | 'nyClap'
  | 'nyHat'
  | 'cowbell'
  | 'partyWhistle'
  | 'nyRiser';

interface TitleNote {
  beat: number;
  midi: number;
  durBeats: number;
  voice: VoiceKind;
  vel: number;
  bus: MapTheme;
  slide?: number;
}

interface ScoreData {
  bpm: number;
  totalBeats: number;
  notes: TitleNote[];
}

function buildDualTitleScore(): ScoreData {
  const bpm = 136;
  const totalBeats = 32 * 4; // 128 beats (~56.47s seamless loop for BOTH styles!)
  const notes: TitleNote[] = [];

  // Shared upbeat bright chord table: [bassRoot, bassFifth, [triad midis]]
  const chords: Record<string, [number, number, number[]]> = {
    C: [48, 55, [60, 64, 67]],
    G: [43, 50, [59, 62, 67]],
    G7: [43, 50, [59, 62, 65]],
    Am: [45, 52, [60, 64, 69]],
    Em: [40, 47, [59, 64, 67]],
    F: [41, 48, [60, 65, 69]],
    Dm: [50, 45, [62, 65, 69]],
    D7: [50, 45, [60, 66, 69]],
  };

  // Helper: schedule BOTH Christmas and Silvester accompaniment for a bar simultaneously
  const addDualBar = (bar: number, chordName: string, energy = 1, isLift = false) => {
    const bb = bar * 4;
    const [root, fifth, triad] = chords[chordName];
    const xRoot = root >= 48 ? root - 12 : root;
    const xFifth = fifth >= 48 ? fifth - 12 : fifth;

    // ───────── CHRISTMAS GROOVE (festive sleigh-pop swing!) ─────────
    notes.push({ beat: bb, midi: xRoot, durBeats: 0.45, voice: 'xmasBass', vel: 0.46 * energy, bus: 'christmas' });
    notes.push({ beat: bb + 1.5, midi: xRoot + 7, durBeats: 0.35, voice: 'xmasBass', vel: 0.28 * energy, bus: 'christmas' });
    notes.push({ beat: bb + 2, midi: xFifth, durBeats: 0.45, voice: 'xmasBass', vel: 0.4 * energy, bus: 'christmas' });
    notes.push({ beat: bb + 3.5, midi: xRoot, durBeats: 0.32, voice: 'xmasBass', vel: 0.32 * energy, bus: 'christmas' });

    // Bouncy marimba/piano offbeat festive chords
    [0.5, 1.5, 2.5, 3.5].forEach((off, idx) => {
      triad.forEach((m) => {
        notes.push({
          beat: bb + off,
          midi: m,
          durBeats: 0.26,
          voice: 'xmasChord',
          vel: (idx % 2 === 0 ? 0.14 : 0.12) * energy,
          bus: 'christmas',
        });
      });
    });

    // Cheerful festive tubular chime on downbeat of phrase bars
    if (bar % 2 === 0) {
      notes.push({
        beat: bb,
        midi: triad[0] + 12,
        durBeats: 1.8,
        voice: 'chime',
        vel: 0.16 * energy,
        bus: 'christmas',
      });
    }

    // Crisp sleigh bells shaking every beat + peppy 8th shimmer
    for (let s = 0; s < 4; s++) {
      notes.push({ beat: bb + s, midi: 0, durBeats: 0.14, voice: 'sleighBell', vel: 0.22 * energy, bus: 'christmas' });
      notes.push({ beat: bb + s + 0.5, midi: 0, durBeats: 0.1, voice: 'sleighBell', vel: 0.15 * energy, bus: 'christmas' });
    }
    // Bouncy kick + joyful clap on 2 & 4
    notes.push({ beat: bb, midi: 0, durBeats: 0.18, voice: 'xmasKick', vel: 0.44 * energy, bus: 'christmas' });
    notes.push({ beat: bb + 1, midi: 0, durBeats: 0.18, voice: 'xmasKick', vel: 0.24 * energy, bus: 'christmas' });
    notes.push({ beat: bb + 2, midi: 0, durBeats: 0.18, voice: 'xmasKick', vel: 0.42 * energy, bus: 'christmas' });
    notes.push({ beat: bb + 3, midi: 0, durBeats: 0.18, voice: 'xmasKick', vel: 0.28 * energy, bus: 'christmas' });
    notes.push({ beat: bb + 1, midi: 0, durBeats: 0.16, voice: 'xmasClap', vel: 0.32 * energy, bus: 'christmas' });
    notes.push({ beat: bb + 3, midi: 0, durBeats: 0.16, voice: 'xmasClap', vel: 0.34 * energy, bus: 'christmas' });

    // ───────── SILVESTER GROOVE (peppy New Year's dance-party!) ─────────
    // Four-on-the-floor festival kick
    for (let s = 0; s < 4; s++) {
      notes.push({ beat: bb + s, midi: 0, durBeats: 0.18, voice: 'nyKick', vel: 0.5 * energy, bus: 'silvester' });
      notes.push({ beat: bb + s + 0.5, midi: 0, durBeats: 0.1, voice: 'nyHat', vel: (isLift ? 0.2 : 0.16) * energy, bus: 'silvester' });
    }
    // Snappy party clap on 2 & 4 + syncopated cowbell sparkle
    notes.push({ beat: bb + 1, midi: 0, durBeats: 0.16, voice: 'nyClap', vel: 0.36 * energy, bus: 'silvester' });
    notes.push({ beat: bb + 3, midi: 0, durBeats: 0.16, voice: 'nyClap', vel: 0.38 * energy, bus: 'silvester' });
    notes.push({ beat: bb + 0.5, midi: 79, durBeats: 0.08, voice: 'cowbell', vel: 0.14 * energy, bus: 'silvester' });
    notes.push({ beat: bb + 2.5, midi: 79, durBeats: 0.08, voice: 'cowbell', vel: 0.14 * energy, bus: 'silvester' });
    if (isLift) {
      notes.push({ beat: bb + 3.5, midi: 84, durBeats: 0.08, voice: 'cowbell', vel: 0.15 * energy, bus: 'silvester' });
    }

    // Pumping disco octave bass on every 8th note!
    for (let e = 0; e < 8; e++) {
      const oct = e % 2 === 1 ? 12 : 0;
      const m = root > 48 ? root - 12 + oct : root + oct;
      notes.push({
        beat: bb + e * 0.5,
        midi: m,
        durBeats: 0.36,
        voice: 'discoBass',
        vel: (e % 2 === 0 ? 0.34 : 0.28) * energy,
        bus: 'silvester',
      });
    }

    // Sparkling fast 8th-note party arpeggios
    for (let e = 0; e < 8; e++) {
      const arpNote = triad[e % 3] + (e >= 4 ? 12 : 0);
      notes.push({
        beat: bb + e * 0.5,
        midi: arpNote,
        durBeats: 0.22,
        voice: 'synthArp',
        vel: (isLift ? 0.13 : 0.1) * energy,
        bus: 'silvester',
      });
    }

    // Punchy syncopated synth-horn chord stabs
    [0, 1.5, 3].forEach((off, idx) => {
      triad.forEach((m) => {
        notes.push({
          beat: bb + off,
          midi: m,
          durBeats: idx === 1 ? 0.22 : 0.28,
          voice: 'partyStab',
          vel: (isLift ? 0.14 : 0.11) * energy,
          bus: 'silvester',
        });
      });
    });
  };

  // Shared melody emitter: plays the exact SAME infectious melody in both holiday voices simultaneously!
  const addDualMelody = (
    bar: number,
    events: Array<[number, number, number, number?]>, // [offsetInBar, midi, durBeats, slide?]
    harmonyUp = false
  ) => {
    const bb = bar * 4;
    events.forEach(([off, midi, dur, slide]) => {
      // Christmas: bright twinkling glockenspiel + bouncy marimba doubling an octave lower
      notes.push({
        beat: bb + off,
        midi,
        durBeats: Math.max(0.28, dur * 1.15),
        voice: 'glock',
        vel: 0.34,
        bus: 'christmas',
      });
      notes.push({
        beat: bb + off,
        midi: midi - 12,
        durBeats: Math.max(0.24, dur * 0.9),
        voice: 'marimba',
        vel: 0.28,
        bus: 'christmas',
      });
      if (harmonyUp) {
        notes.push({
          beat: bb + off,
          midi: midi + 4,
          durBeats: Math.max(0.24, dur),
          voice: 'glock',
          vel: 0.16,
          bus: 'christmas',
        });
      }

      // Silvester: bright joyful party brass lead + sparkle octave on lift bars
      notes.push({
        beat: bb + off,
        midi,
        durBeats: Math.max(0.24, dur * 0.95),
        voice: 'partyBrass',
        vel: 0.26,
        bus: 'silvester',
        slide,
      });
      if (harmonyUp) {
        notes.push({
          beat: bb + off,
          midi: midi + 12,
          durBeats: Math.max(0.2, dur * 0.8),
          voice: 'synthArp',
          vel: 0.15,
          bus: 'silvester',
        });
      }
    });
  };

  // ───────── INTRO (Bars 0–3): Energetic sparkling ramp-in! ─────────
  addDualBar(0, 'C', 0.72);
  addDualBar(1, 'G', 0.78);
  addDualBar(2, 'Am', 0.88);
  addDualBar(3, 'G7', 0.96, true);

  addDualMelody(0, [[0, 72, 0.4], [0.5, 76, 0.35], [1, 79, 0.5], [2, 84, 0.75]]);
  addDualMelody(1, [[0, 83, 0.4], [0.5, 79, 0.35], [1, 74, 0.5], [2, 79, 0.75]]);
  addDualMelody(2, [[0, 81, 0.4], [0.5, 76, 0.35], [1, 72, 0.45], [2, 76, 0.4], [3, 81, 0.45]]);
  addDualMelody(3, [[0, 79, 0.35], [0.5, 81, 0.35], [1, 83, 0.35], [1.5, 84, 0.35], [2, 86, 0.9, 0.4]]);

  // Pre-chorus excitement cue on bar 3 beat 3.0!
  notes.push({ beat: 3 * 4 + 2, midi: 0, durBeats: 1.9, voice: 'nyRiser', vel: 0.22, bus: 'silvester' });
  notes.push({ beat: 3 * 4 + 3.5, midi: 91, durBeats: 0.35, voice: 'partyWhistle', vel: 0.2, bus: 'silvester', slide: 2 });
  notes.push({ beat: 3 * 4 + 3, midi: 84, durBeats: 0.7, voice: 'chime', vel: 0.24, bus: 'christmas' });

  // ───────── CHORUS A (Bars 4–11): Catchy, super peppy holiday hook! ─────────
  const progA = ['C', 'G', 'Am', 'F', 'C', 'F', 'G', 'G7'];
  const melA: Array<Array<[number, number, number, number?]>> = [
    [[0, 76, 0.35], [0.5, 79, 0.35], [1, 84, 0.5], [2, 84, 0.35], [2.5, 83, 0.35], [3, 79, 0.5]],
    [[0, 74, 0.35], [0.5, 79, 0.35], [1, 83, 0.55], [2, 79, 0.4], [3, 74, 0.4]],
    [[0, 76, 0.35], [0.5, 81, 0.35], [1, 84, 0.5], [2, 81, 0.4], [2.5, 79, 0.35], [3, 76, 0.45]],
    [[0, 81, 0.45], [1, 84, 0.45], [2, 89, 0.7, 0.3], [3, 86, 0.4]],

    [[0, 84, 0.4], [0.5, 83, 0.35], [1, 79, 0.45], [2, 76, 0.35], [2.5, 79, 0.35], [3, 84, 0.5]],
    [[0, 81, 0.4], [0.5, 84, 0.35], [1, 86, 0.5], [2, 84, 0.45], [3, 81, 0.4]],
    [[0, 79, 0.45], [0.5, 83, 0.35], [1, 86, 0.55], [2, 83, 0.45], [3, 79, 0.4]],
    [[0, 77, 0.35], [0.5, 79, 0.35], [1, 81, 0.4], [2, 83, 0.45], [3, 86, 0.6, 0.4]],
  ];

  progA.forEach((ch, i) => {
    const bar = 4 + i;
    addDualBar(bar, ch, 1.0, i % 2 === 1);
    addDualMelody(bar, melA[i], false);
  });

  // ───────── CHORUS A' (Bars 12–19): Bigger festive energy with harmonies! ─────────
  const melA2: Array<Array<[number, number, number, number?]>> = [
    [[0, 84, 0.35], [0.5, 79, 0.3], [1, 84, 0.45], [1.5, 88, 0.35], [2, 86, 0.4], [3, 84, 0.45]],
    [[0, 83, 0.4], [0.5, 86, 0.35], [1, 83, 0.45], [2, 79, 0.4], [2.5, 83, 0.35], [3, 86, 0.45]],
    [[0, 84, 0.4], [0.5, 81, 0.3], [1, 84, 0.45], [2, 81, 0.4], [2.5, 79, 0.35], [3, 76, 0.45]],
    [[0, 77, 0.35], [0.5, 81, 0.35], [1, 84, 0.4], [1.5, 86, 0.35], [2, 89, 0.8, 0.4]],

    [[0, 88, 0.4], [0.5, 86, 0.3], [1, 84, 0.45], [2, 79, 0.4], [2.5, 84, 0.35], [3, 88, 0.45]],
    [[0, 86, 0.4], [0.5, 84, 0.35], [1, 81, 0.45], [2, 84, 0.45], [3, 81, 0.4]],
    [[0, 79, 0.4], [0.5, 83, 0.35], [1, 86, 0.5], [2, 91, 0.65, 0.3], [3, 86, 0.4]],
    [[0, 83, 0.35], [0.5, 81, 0.35], [1, 79, 0.45], [2, 77, 0.45], [3, 79, 0.55]],
  ];

  progA.forEach((ch, i) => {
    const bar = 12 + i;
    addDualBar(bar, ch, 1.08, true);
    addDualMelody(bar, melA2[i], true);
  });
  notes.push({ beat: 12 * 4, midi: 91, durBeats: 0.45, voice: 'partyWhistle', vel: 0.16, bus: 'silvester', slide: 1.5 });

  // ───────── BRIDGE B (Bars 20–27): Joyful call-and-response lift! ─────────
  const progB = ['F', 'G', 'Em', 'Am', 'Dm', 'G7', 'C', 'G7'];
  const melB: Array<Array<[number, number, number, number?]>> = [
    [[0, 81, 0.5], [1, 84, 0.4], [1.5, 86, 0.35], [2, 89, 0.7], [3, 86, 0.4]],
    [[0, 83, 0.5], [1, 86, 0.4], [1.5, 88, 0.35], [2, 91, 0.7], [3, 86, 0.4]],
    [[0, 88, 0.45], [1, 86, 0.35], [2, 83, 0.5], [3, 79, 0.45]],
    [[0, 81, 0.45], [0.5, 84, 0.35], [1, 88, 0.6], [2, 84, 0.45], [3, 81, 0.4]],

    [[0, 86, 0.45], [0.5, 84, 0.35], [1, 81, 0.45], [2, 77, 0.45], [3, 81, 0.45]],
    [[0, 83, 0.45], [0.5, 81, 0.35], [1, 79, 0.5], [2, 83, 0.45], [3, 86, 0.5, 0.3]],
    [[0, 84, 0.45], [0.5, 86, 0.3], [1, 88, 0.5], [2, 84, 0.45], [3, 79, 0.45]],
    [[0, 79, 0.35], [0.5, 81, 0.35], [1, 83, 0.35], [1.5, 84, 0.35], [2, 86, 0.75, 0.5]],
  ];

  progB.forEach((ch, i) => {
    const bar = 20 + i;
    addDualBar(bar, ch, 1.04, i >= 4);
    addDualMelody(bar, melB[i], i % 2 === 1);
  });

  // ───────── FINALE / TURNAROUND (Bars 28–31): Big bouncy loop back to Bar 0! ─────────
  addDualBar(28, 'F', 1.08, true);
  addDualBar(29, 'G', 1.1, true);
  addDualBar(30, 'C', 1.12, true);
  addDualBar(31, 'G7', 1.05, true);

  addDualMelody(28, [[0, 81, 0.4], [0.5, 84, 0.35], [1, 86, 0.45], [2, 89, 0.65], [3, 86, 0.4]], true);
  addDualMelody(29, [[0, 83, 0.4], [0.5, 86, 0.35], [1, 88, 0.45], [2, 91, 0.65], [3, 88, 0.4]], true);
  addDualMelody(30, [[0, 84, 0.4], [0.5, 88, 0.35], [1, 91, 0.6], [2, 88, 0.35], [3, 84, 0.45]], true);
  addDualMelody(31, [[0, 79, 0.35], [0.5, 83, 0.35], [1, 86, 0.4], [2, 84, 0.4], [3, 79, 0.45]]);

  notes.push({ beat: 31 * 4 + 2, midi: 0, durBeats: 1.8, voice: 'nyRiser', vel: 0.2, bus: 'silvester' });
  notes.push({ beat: 30 * 4, midi: 84, durBeats: 1.8, voice: 'chime', vel: 0.28, bus: 'christmas' });
  notes.push({ beat: 31 * 4 + 3.5, midi: 93, durBeats: 0.3, voice: 'partyWhistle', vel: 0.19, bus: 'silvester', slide: 2 });

  return { bpm, totalBeats, notes };
}

class TitleThemeMusicPlayer {
  private isPlaying = false;
  private activeTheme: MapTheme = 'christmas';
  private timerId: number | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private scoreStartTime = 0;
  private scheduledUpToBeat = -0.01;
  private score = buildDualTitleScore();

  private masterGain: GainNode | null = null;
  private christmasBus: GainNode | null = null;
  private silvesterBus: GainNode | null = null;
  private muted = false;

  public start(theme?: MapTheme): void {
    if (theme) this.activeTheme = theme;
    const ctx = soundEngine.unlock();
    if (!ctx) return;
    this.ensureBuses(ctx);
    this.muted = soundEngine.isMuted();

    if (this.isPlaying) {
      this.applyThemeCrossfade(ctx, 0.14);
      this.syncMute(this.muted);
      return;
    }

    this.score = buildDualTitleScore();
    this.scoreStartTime = ctx.currentTime + 0.06;
    this.scheduledUpToBeat = -0.01;
    this.isPlaying = true;
    this.applyThemeCrossfade(ctx, 0.02);
    this.syncMute(this.muted);
    this.timerId = window.setInterval(() => this.schedulerTick(), 100);
  }

  /** Instantly crossfade between Christmas and Silvester right on the current beat! */
  public setTheme(theme: MapTheme): void {
    this.activeTheme = theme;
    const ctx = soundEngine.getSharedContext();
    if (!ctx || !this.christmasBus || !this.silvesterBus) return;
    this.applyThemeCrossfade(ctx, 0.11);
  }

  public stop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.isPlaying = false;
    const ctx = soundEngine.getSharedContext();
    if (ctx && this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
    }
  }

  public syncMute(isMuted: boolean): void {
    this.muted = isMuted;
    if (!this.masterGain) return;
    const ctx = soundEngine.getSharedContext();
    if (!ctx) return;
    const target = isMuted || !this.isPlaying ? 0.0001 : 0.34;
    this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
    this.masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
  }

  private applyThemeCrossfade(ctx: AudioContext, timeConst: number): void {
    if (!this.christmasBus || !this.silvesterBus) return;
    const now = ctx.currentTime;
    const xTarget = this.activeTheme === 'christmas' ? 1.0 : 0.0001;
    const sTarget = this.activeTheme === 'silvester' ? 1.0 : 0.0001;
    this.christmasBus.gain.cancelScheduledValues(now);
    this.silvesterBus.gain.cancelScheduledValues(now);
    this.christmasBus.gain.setTargetAtTime(xTarget, now, timeConst);
    this.silvesterBus.gain.setTargetAtTime(sTarget, now, timeConst);
  }

  private ensureBuses(ctx: AudioContext): void {
    if (this.masterGain && this.christmasBus && this.silvesterBus) return;

    const master = ctx.createGain();
    master.gain.value = 0.0001;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.01;
    comp.release.value = 0.18;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 7200;
    lp.Q.value = 0.55;

    master.connect(comp);
    comp.connect(lp);
    lp.connect(ctx.destination);

    const xBus = ctx.createGain();
    xBus.gain.value = this.activeTheme === 'christmas' ? 1.0 : 0.0001;
    xBus.connect(master);

    const sBus = ctx.createGain();
    sBus.gain.value = this.activeTheme === 'silvester' ? 1.0 : 0.0001;
    sBus.connect(master);

    this.masterGain = master;
    this.christmasBus = xBus;
    this.silvesterBus = sBus;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  private schedulerTick(): void {
    if (!this.isPlaying) return;
    const ctx = soundEngine.getSharedContext();
    if (!ctx || ctx.state !== 'running') return;

    const { bpm, totalBeats, notes } = this.score;
    const secPerBeat = 60 / bpm;
    const currentBeat = (ctx.currentTime - this.scoreStartTime) / secPerBeat;
    const lookAheadBeat = currentBeat + 0.42 / secPerBeat;

    if (currentBeat >= totalBeats) {
      // Exact beat-locked seamless loop!
      this.scoreStartTime += totalBeats * secPerBeat;
      this.scheduledUpToBeat = -0.01;
      return;
    }

    this.ensureBuses(ctx);
    for (const n of notes) {
      if (n.beat > this.scheduledUpToBeat && n.beat <= lookAheadBeat) {
        const when = this.scoreStartTime + n.beat * secPerBeat;
        const bus = n.bus === 'silvester' ? this.silvesterBus! : this.christmasBus!;
        this.triggerNote(ctx, bus, n, when, secPerBeat);
      }
    }
    this.scheduledUpToBeat = lookAheadBeat;
  }

  private triggerNote(
    ctx: AudioContext,
    bus: GainNode,
    n: TitleNote,
    when: number,
    secPerBeat: number
  ): void {
    const dur = Math.max(0.08, n.durBeats * secPerBeat);

    // ─── Percussion & FX ───
    if (n.voice === 'xmasKick' || n.voice === 'nyKick') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const startF = n.voice === 'nyKick' ? 168 : 138;
      const endF = n.voice === 'nyKick' ? 44 : 50;
      osc.frequency.setValueAtTime(startF, when);
      osc.frequency.exponentialRampToValueAtTime(endF, when + 0.11);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.72, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + (n.voice === 'nyKick' ? 0.19 : 0.15));
      osc.connect(g);
      g.connect(bus);
      osc.start(when);
      osc.stop(when + 0.21);
      return;
    }

    if (n.voice === 'xmasClap' || n.voice === 'nyClap') {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = n.voice === 'nyClap' ? 1750 : 2100;
      bp.Q.value = 1.1;
      const g = ctx.createGain();
      // Slight double-hit sparkle for authentic festive clap
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.55, when + 0.004);
      g.gain.exponentialRampToValueAtTime(n.vel * 0.22, when + 0.018);
      g.gain.linearRampToValueAtTime(n.vel * 0.5, when + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.13);
      src.connect(bp);
      bp.connect(g);
      g.connect(bus);
      src.start(when);
      src.stop(when + 0.15);
      return;
    }

    if (n.voice === 'sleighBell') {
      // Shimmering metallic sleigh-bell jingle!
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 7800;
      hp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.42, when + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.09);
      src.connect(hp);
      hp.connect(g);
      g.connect(bus);
      src.start(when);
      src.stop(when + 0.11);

      // Tiny metallic bell ping partials
      [4186, 5274].forEach((f) => {
        const o = ctx.createOscillator();
        const og = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        og.gain.setValueAtTime(0.0001, when);
        og.gain.linearRampToValueAtTime(n.vel * 0.075, when + 0.003);
        og.gain.exponentialRampToValueAtTime(0.0001, when + 0.085);
        o.connect(og);
        og.connect(bus);
        o.start(when);
        o.stop(when + 0.1);
      });
      return;
    }

    if (n.voice === 'nyHat') {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 8200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.45, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.085);
      src.connect(hp);
      hp.connect(g);
      g.connect(bus);
      src.start(when);
      src.stop(when + 0.1);
      return;
    }

    if (n.voice === 'nyRiser') {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.6;
      bp.frequency.setValueAtTime(380, when);
      bp.frequency.exponentialRampToValueAtTime(5200, when + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(n.vel * 0.42, when + dur * 0.92);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.06);
      src.connect(bp);
      bp.connect(g);
      g.connect(bus);
      src.start(when);
      src.stop(when + dur + 0.08);
      return;
    }

    if (n.voice === 'cowbell') {
      const f = hz(n.midi);
      [f, f * 1.498].forEach((cf) => {
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = cf;
        bp.type = 'bandpass';
        bp.frequency.value = cf;
        bp.Q.value = 3.2;
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(n.vel * 0.25, when + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
        osc.connect(bp);
        bp.connect(g);
        g.connect(bus);
        osc.start(when);
        osc.stop(when + 0.085);
      });
      return;
    }

    if (n.voice === 'partyWhistle') {
      const f = hz(n.midi);
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.92, when);
      osc.frequency.exponentialRampToValueAtTime(f * (n.slide ? Math.pow(2, n.slide / 12) : 1.08), when + dur * 0.7);
      lfo.type = 'sine';
      lfo.frequency.value = 22;
      lfoG.gain.value = f * 0.03;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.36, when + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(g);
      g.connect(bus);
      osc.start(when);
      lfo.start(when);
      osc.stop(when + dur + 0.03);
      lfo.stop(when + dur + 0.03);
      return;
    }

    const freq = hz(n.midi);

    // ─── Christmas Pitched Voices ───
    if (n.voice === 'xmasBass') {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, when);
      lp.frequency.exponentialRampToValueAtTime(220, when + dur);
      osc.frequency.setValueAtTime(freq, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.56, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(bus);
      osc.start(when);
      osc.stop(when + dur + 0.03);
      return;
    }

    if (n.voice === 'xmasChord') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.48, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(g);
      g.connect(bus);
      osc.start(when);
      osc.stop(when + dur + 0.03);
      return;
    }

    if (n.voice === 'glock') {
      // Sparkling festive glockenspiel / celesta
      [1, 2.756].forEach((mult, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq * mult;
        const amp = idx === 0 ? n.vel * 0.62 : n.vel * 0.16;
        const decay = idx === 0 ? Math.max(0.26, dur * 1.1) : 0.09;
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(amp, when + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, when + decay);
        osc.connect(g);
        g.connect(bus);
        osc.start(when);
        osc.stop(when + decay + 0.03);
      });
      return;
    }

    if (n.voice === 'chime') {
      // Warm shimmering holiday tubular bell
      [1, 2.0, 3.01].forEach((mult, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq * mult;
        const amp = n.vel * (idx === 0 ? 0.55 : idx === 1 ? 0.22 : 0.11);
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(amp, when + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, when + dur * (idx === 0 ? 1 : 0.6));
        osc.connect(g);
        g.connect(bus);
        osc.start(when);
        osc.stop(when + dur + 0.04);
      });
      return;
    }

    if (n.voice === 'marimba') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.58, when + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.16, dur * 0.9));
      osc.connect(g);
      g.connect(bus);
      osc.start(when);
      osc.stop(when + dur + 0.04);
      return;
    }

    // ─── Silvester Pitched Voices ───
    if (n.voice === 'discoBass') {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, when);
      lp.frequency.exponentialRampToValueAtTime(260, when + dur * 0.85);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.55, when + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(bus);
      osc.start(when);
      osc.stop(when + dur + 0.03);
      return;
    }

    if (n.voice === 'synthArp') {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3400, when);
      lp.frequency.exponentialRampToValueAtTime(1100, when + dur);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.4, when + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(bus);
      osc.start(when);
      osc.stop(when + dur + 0.03);
      return;
    }

    if (n.voice === 'partyStab') {
      [-7, 7].forEach((cents) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = cents;
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2600, when);
        lp.frequency.exponentialRampToValueAtTime(850, when + dur);
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(n.vel * 0.25, when + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        osc.connect(lp);
        lp.connect(g);
        g.connect(bus);
        osc.start(when);
        osc.stop(when + dur + 0.03);
      });
      return;
    }

    // 'partyBrass' — punchy, bright celebratory festival synth-horn lead!
    [-6, 6].forEach((cents) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const startF = n.slide ? freq * Math.pow(2, -n.slide / 12) : freq;
      osc.frequency.setValueAtTime(startF, when);
      osc.frequency.exponentialRampToValueAtTime(freq, when + 0.045);
      osc.detune.value = cents;
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3800, when);
      lp.frequency.exponentialRampToValueAtTime(1600, when + dur);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.36, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 1.05);
      osc.connect(lp);
      lp.connect(g);
      g.connect(bus);
      osc.start(when);
      osc.stop(when + dur * 1.1 + 0.03);
    });
  }
}

export const titleThemeMusic = new TitleThemeMusicPlayer();
