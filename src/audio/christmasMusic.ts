/**
 * 4 Distinct Procedural Christmas Background Music Pieces (pure Web Audio API).
 * Each piece has a full multi-section arrangement lasting ~2 to 3 minutes,
 * softly filtered and mixed low so it never overpowers conversation or SFX.
 */
import { soundEngine } from './soundEngine';

export interface MusicTrackMeta {
  id: string;
  title: string;
  style: string;
  durationSec: number;
}

export const CHRISTMAS_TRACKS: MusicTrackMeta[] = [
  { id: 'waltz', title: 'Hóesés a Fenyvesben', style: 'Zenedoboz-keringő (3/4)', durationSec: 148 },
  { id: 'polka', title: 'Száncsengő a Völgyben', style: 'Vidám száncsengő-polka (4/4)', durationSec: 136 },
  { id: 'jazz', title: 'Kandalló Mellett', style: 'Meleg kandalló-jazz (4/4)', durationSec: 162 },
  { id: 'chimes', title: 'Csillagfényes Éjszaka', style: 'Alpesi harangok és kórus (6/8)', durationSec: 168 },
];

// Helper: MIDI note number -> Hz
function hz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface ScheduledNote {
  beat: number;
  midi: number;
  durBeats: number;
  voice: 'celesta' | 'harp' | 'bass' | 'bell' | 'rhodes' | 'flute' | 'pad' | 'sleigh';
  vel: number;
}

function buildWaltzScore(): { bpm: number; totalBeats: number; notes: ScheduledNote[] } {
  // "Hóesés a Fenyvesben" — F Major Music Box Waltz (3/4, 92 BPM, 76 bars ≈ 148.7s = 2:29 min)
  const bpm = 92;
  const notes: ScheduledNote[] = [];

  // Chord roots & triads (F, Dm, Bb, C, Gm, Am, C7)
  const chords: Record<string, [number, number, number, number]> = {
    F: [41, 53, 57, 60],
    Dm: [38, 50, 53, 57],
    Bb: [46, 58, 62, 65],
    C: [48, 55, 60, 64],
    Gm: [43, 55, 58, 62],
    Am: [45, 52, 57, 60],
    C7: [48, 55, 58, 64],
  };

  const themeA = [
    [77, 79, 81], [77, 76, 74], [74, 72, 70], [72, 0, 72],
    [74, 77, 81], [79, 77, 76], [76, 74, 72], [72, 0, 0],
    [77, 81, 84], [82, 81, 79], [77, 79, 81], [79, 0, 76],
    [74, 77, 79], [76, 74, 72], [74, 72, 70], [69, 0, 0],
  ];
  const progA = ['F', 'Dm', 'Bb', 'C', 'Bb', 'C', 'Am', 'C7', 'F', 'Gm', 'Dm', 'C', 'Bb', 'C', 'Gm', 'F'];

  const themeB = [
    [81, 82, 84], [84, 81, 77], [79, 81, 82], [82, 79, 76],
    [77, 79, 81], [81, 77, 74], [76, 74, 72], [72, 0, 74],
    [77, 81, 86], [84, 82, 81], [79, 77, 74], [76, 0, 79],
    [81, 79, 77], [74, 72, 70], [72, 74, 76], [77, 0, 0],
  ];
  const progB = ['F', 'Dm', 'Gm', 'C7', 'F', 'Bb', 'C', 'Am', 'Bb', 'F', 'Gm', 'C', 'F', 'Bb', 'C7', 'F'];

  const pushSection = (startBar: number, melody: number[][], prog: string[], octaveShift = 0, velMul = 1) => {
    for (let b = 0; b < prog.length; b++) {
      const barBeat = (startBar + b) * 3;
      const ch = chords[prog[b]];
      // Soft pizzicato bass on beat 1
      notes.push({ beat: barBeat, midi: ch[0], durBeats: 1.6, voice: 'bass', vel: 0.28 * velMul });
      // Delicate harp waltz accompaniment on beats 2 & 3
      notes.push({ beat: barBeat + 1, midi: ch[1] + 12, durBeats: 1.2, voice: 'harp', vel: 0.16 * velMul });
      notes.push({ beat: barBeat + 1.5, midi: ch[2] + 12, durBeats: 1.1, voice: 'harp', vel: 0.13 * velMul });
      notes.push({ beat: barBeat + 2, midi: ch[3] + 12, durBeats: 1.3, voice: 'harp', vel: 0.15 * velMul });
      // Celesta melody
      melody[b].forEach((m, i) => {
        if (m > 0) {
          notes.push({
            beat: barBeat + i,
            midi: m + octaveShift,
            durBeats: 1.5,
            voice: 'celesta',
            vel: 0.24 * velMul,
          });
        }
      });
    }
  };

  // Intro (4 bars gentle harp arpeggio)
  ['F', 'Bb', 'Gm', 'C'].forEach((name, b) => {
    const ch = chords[name];
    const barBeat = b * 3;
    notes.push({ beat: barBeat, midi: ch[1], durBeats: 2.5, voice: 'harp', vel: 0.15 });
    notes.push({ beat: barBeat + 1, midi: ch[2] + 12, durBeats: 2.0, voice: 'harp', vel: 0.14 });
    notes.push({ beat: barBeat + 2, midi: ch[3] + 12, durBeats: 2.0, voice: 'celesta', vel: 0.16 });
  });

  // Full ~2:28 min structure: Intro(4) + A(16) + B(16) + A(oct+12,16) + B(16) + Outro(8) = 76 bars
  pushSection(4, themeA, progA, 0, 1.0);
  pushSection(20, themeB, progB, 0, 1.0);
  pushSection(36, themeA, progA, 12, 0.9);
  pushSection(52, themeB, progB, 0, 0.95);

  // Soft music-box outro (8 bars)
  ['F', 'Dm', 'Bb', 'C', 'F', 'Bb', 'C7', 'F'].forEach((name, i) => {
    const ch = chords[name];
    const barBeat = (68 + i) * 3;
    notes.push({ beat: barBeat, midi: ch[0], durBeats: 2.8, voice: 'bass', vel: 0.2 * (1 - i * 0.08) });
    notes.push({ beat: barBeat + 0.5, midi: ch[3] + 12, durBeats: 2.4, voice: 'celesta', vel: 0.17 * (1 - i * 0.08) });
    if (i === 7) {
      notes.push({ beat: barBeat, midi: 77, durBeats: 3.0, voice: 'bell', vel: 0.22 });
    }
  });

  return { bpm, totalBeats: 76 * 3, notes };
}

function buildPolkaScore(): { bpm: number; totalBeats: number; notes: ScheduledNote[] } {
  // "Száncsengő a Völgyben" — Upbeat Sleigh-Bell Polka (4/4, 120 BPM, 68 bars ≈ 136s = 2:16 min)
  const bpm = 120;
  const notes: ScheduledNote[] = [];

  const chords: Record<string, [number, number, number]> = {
    G: [43, 55, 59],
    C: [48, 60, 64],
    D: [38, 50, 54],
    Em: [40, 52, 55],
    Am: [45, 57, 60],
  };

  const themeA = [
    [71, 71, 71, 0], [71, 71, 71, 0], [71, 74, 67, 69], [71, 0, 0, 0],
    [72, 72, 72, 72], [72, 71, 71, 71], [71, 69, 69, 71], [69, 0, 74, 0],
    [71, 71, 71, 0], [71, 71, 71, 0], [71, 74, 67, 69], [71, 0, 0, 0],
    [72, 72, 72, 72], [72, 71, 71, 71], [74, 74, 72, 69], [67, 0, 0, 0],
  ];
  const progA = ['G', 'G', 'G', 'G', 'C', 'G', 'D', 'D', 'G', 'G', 'G', 'G', 'C', 'G', 'D', 'G'];

  const themeB = [
    [74, 79, 78, 76], [74, 71, 67, 0], [72, 76, 74, 72], [71, 0, 0, 0],
    [69, 74, 72, 71], [69, 67, 66, 0], [67, 71, 74, 76], [74, 0, 0, 0],
    [74, 79, 78, 76], [74, 71, 67, 0], [72, 76, 79, 76], [74, 0, 71, 0],
    [69, 72, 76, 74], [71, 74, 72, 69], [67, 71, 74, 71], [67, 0, 0, 0],
  ];
  const progB = ['G', 'Em', 'C', 'G', 'Am', 'D', 'Em', 'D', 'G', 'Em', 'C', 'G', 'Am', 'D', 'G', 'G'];

  const pushPolka = (startBar: number, melody: number[][], prog: string[], shift = 0, velMul = 1) => {
    for (let b = 0; b < prog.length; b++) {
      const barBeat = (startBar + b) * 4;
      const ch = chords[prog[b]];
      // Bouncy oom-pah bass & rhythmic sleigh bells
      notes.push({ beat: barBeat, midi: ch[0], durBeats: 0.75, voice: 'bass', vel: 0.3 * velMul });
      notes.push({ beat: barBeat + 1, midi: ch[1], durBeats: 0.45, voice: 'harp', vel: 0.16 * velMul });
      notes.push({ beat: barBeat + 2, midi: ch[0] + 7, durBeats: 0.75, voice: 'bass', vel: 0.27 * velMul });
      notes.push({ beat: barBeat + 3, midi: ch[2], durBeats: 0.45, voice: 'harp', vel: 0.16 * velMul });
      // Crisp sleigh bell pulse on every beat & upbeat
      for (let s = 0; s < 4; s++) {
        notes.push({ beat: barBeat + s, midi: 0, durBeats: 0.2, voice: 'sleigh', vel: (s % 2 === 0 ? 0.1 : 0.06) * velMul });
      }
      melody[b].forEach((m, i) => {
        if (m > 0) {
          notes.push({
            beat: barBeat + i,
            midi: m + shift,
            durBeats: 0.85,
            voice: 'bell',
            vel: 0.19 * velMul,
          });
        }
      });
    }
  };

  // Intro (4 bars sleigh bells building into melody)
  for (let b = 0; b < 4; b++) {
    for (let s = 0; s < 4; s++) {
      notes.push({ beat: b * 4 + s, midi: 0, durBeats: 0.2, voice: 'sleigh', vel: 0.08 + b * 0.01 });
    }
    notes.push({ beat: b * 4, midi: 55, durBeats: 0.8, voice: 'bass', vel: 0.2 });
    notes.push({ beat: b * 4 + 2, midi: 62, durBeats: 0.8, voice: 'bass', vel: 0.18 });
  }

  // 4 + 16 + 16 + 16 + 16 = 68 bars (~136s = 2:16 min)
  pushPolka(4, themeA, progA, 0, 0.95);
  pushPolka(20, themeB, progB, 0, 1.0);
  pushPolka(36, themeA, progA, 12, 0.82);
  pushPolka(52, themeB, progB, 0, 0.92);

  return { bpm, totalBeats: 68 * 4, notes };
}

function buildJazzScore(): { bpm: number; totalBeats: number; notes: ScheduledNote[] } {
  // "Kandalló Mellett" — Cozy Fireside Rhodes Ballad (4/4, 72 BPM, 48 bars ≈ 160s = 2:40 min)
  const bpm = 72;
  const notes: ScheduledNote[] = [];

  const chords: Array<[string, number[], number]> = [
    ['Cmaj7', [60, 64, 67, 71], 48],
    ['Am7', [57, 60, 64, 67], 45],
    ['Dm7', [62, 65, 69, 72], 50],
    ['G7', [55, 59, 62, 65], 43],
    ['Em7', [59, 62, 64, 67], 40],
    ['A7', [57, 61, 64, 67], 45],
    ['Fmaj7', [57, 60, 64, 65], 41],
    ['Fm6', [56, 60, 62, 65], 41],
  ];
  const byName = Object.fromEntries(chords.map(([k, v, r]) => [k, { voicing: v, root: r }]));

  const prog = [
    'Cmaj7', 'Am7', 'Dm7', 'G7',
    'Em7', 'A7', 'Dm7', 'G7',
    'Fmaj7', 'Fm6', 'Em7', 'A7',
    'Dm7', 'G7', 'Cmaj7', 'G7',
  ];

  const leadA = [
    [76, 0, 74, 72], [72, 0, 69, 0], [74, 0, 72, 69], [71, 0, 0, 67],
    [74, 0, 71, 67], [73, 0, 71, 69], [72, 0, 69, 65], [67, 0, 71, 74],
    [76, 0, 77, 79], [77, 0, 74, 72], [76, 0, 74, 71], [73, 0, 76, 0],
    [74, 0, 72, 69], [71, 0, 74, 72], [72, 0, 0, 0], [0, 0, 67, 71],
  ];

  for (let pass = 0; pass < 3; pass++) {
    const startBar = pass * 16;
    for (let b = 0; b < 16; b++) {
      const barBeat = (startBar + b) * 4;
      const ch = byName[prog[b]];
      // Silky Rhodes chord swell
      ch.voicing.forEach((m, idx) => {
        notes.push({
          beat: barBeat + idx * 0.08,
          midi: m,
          durBeats: 3.6,
          voice: 'rhodes',
          vel: 0.14,
        });
      });
      // Soft walking bass
      notes.push({ beat: barBeat, midi: ch.root, durBeats: 1.9, voice: 'bass', vel: 0.25 });
      notes.push({ beat: barBeat + 2, midi: ch.root + 7, durBeats: 1.8, voice: 'bass', vel: 0.2 });

      // Gentle flute lead melody (shifted softly in pass 2)
      const shift = pass === 1 ? 12 : 0;
      leadA[b].forEach((m, s) => {
        if (m > 0) {
          notes.push({
            beat: barBeat + s,
            midi: m + shift,
            durBeats: 1.65,
            voice: pass === 2 ? 'celesta' : 'flute',
            vel: pass === 1 ? 0.16 : 0.19,
          });
        }
      });
    }
  }

  return { bpm, totalBeats: 48 * 4, notes };
}

function buildChimesScore(): { bpm: number; totalBeats: number; notes: ScheduledNote[] } {
  // "Csillagfényes Éjszaka" — Alpine Cathedral Chimes & Choir Pad (6/8 feel = 3 beat bars, 64 BPM, 62 bars ≈ 174s = 2:54 min)
  const bpm = 64;
  const notes: ScheduledNote[] = [];

  const chords: Record<string, { pad: number[]; bell: number }> = {
    D: { pad: [50, 57, 62, 66], bell: 74 },
    A: { pad: [45, 52, 57, 61], bell: 73 },
    G: { pad: [43, 50, 55, 59], bell: 71 },
    Bm: { pad: [47, 54, 59, 62], bell: 74 },
    Em: { pad: [40, 47, 52, 55], bell: 76 },
    A7: { pad: [45, 52, 55, 61], bell: 76 },
  };

  const prog = [
    'D', 'D', 'G', 'D',
    'A', 'A7', 'Bm', 'A',
    'G', 'D', 'Em', 'A7',
    'D', 'G', 'A', 'D',
  ];

  // Intro 4 bars
  ['D', 'G', 'Em', 'A'].forEach((name, b) => {
    const ch = chords[name];
    ch.pad.forEach((m) => notes.push({ beat: b * 3, midi: m, durBeats: 3.1, voice: 'pad', vel: 0.1 }));
  });

  // 3 soaring variations = 4 + 48 + 10 = 62 bars
  for (let pass = 0; pass < 3; pass++) {
    const startBar = 4 + pass * 16;
    for (let b = 0; b < 16; b++) {
      const barBeat = (startBar + b) * 3;
      const ch = chords[prog[b]];
      // Lush slow-breathing choir pad chord
      ch.pad.forEach((m) =>
        notes.push({ beat: barBeat, midi: m, durBeats: 3.2, voice: 'pad', vel: 0.11 })
      );
      // Sweeping harp shimmer
      ch.pad.forEach((m, idx) =>
        notes.push({
          beat: barBeat + idx * 0.45,
          midi: m + 12,
          durBeats: 2.2,
          voice: 'harp',
          vel: 0.12,
        })
      );
      // Crystalline cathedral bells ringing slow alpine melody
      notes.push({
        beat: barBeat,
        midi: ch.bell + (pass === 1 ? 12 : 0),
        durBeats: 2.8,
        voice: 'bell',
        vel: 0.16,
      });
      if (b % 2 === 1) {
        notes.push({
          beat: barBeat + 1.5,
          midi: ch.bell + 4,
          durBeats: 1.9,
          voice: 'celesta',
          vel: 0.14,
        });
      }
    }
  }

  // Serene outro fade (10 bars)
  for (let i = 0; i < 10; i++) {
    const ch = chords[i % 2 === 0 ? 'D' : 'G'];
    const fade = Math.max(0.25, 1 - i * 0.08);
    ch.pad.forEach((m) =>
      notes.push({ beat: (52 + i) * 3, midi: m, durBeats: 3.2, voice: 'pad', vel: 0.095 * fade })
    );
    if (i === 9) {
      notes.push({ beat: (52 + i) * 3, midi: 86, durBeats: 4.5, voice: 'bell', vel: 0.14 });
    }
  }

  return { bpm, totalBeats: 62 * 3, notes };
}

class ChristmasMusicPlayer {
  private trackIndex = 0;
  private isPlaying = false;
  private musicMuted = false;
  private timerId: number | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private trackStartTime = 0;
  private scheduledUpToBeat = -0.01;
  private currentScore: { bpm: number; totalBeats: number; notes: ScheduledNote[] } | null = null;
  private masterGain: GainNode | null = null;
  private onTrackChange?: (idx: number) => void;

  constructor() {
    try {
      const saved = localStorage.getItem('csaladi_expedicio_music_muted');
      if (saved === 'true') this.musicMuted = true;
    } catch {
      // Ignore storage error
    }
  }

  public setOnTrackChange(cb: (idx: number) => void): void {
    this.onTrackChange = cb;
  }

  public getTrackIndex(): number {
    return this.trackIndex;
  }

  public isMuted(): boolean {
    return this.musicMuted;
  }

  public toggleMute(): boolean {
    this.musicMuted = !this.musicMuted;
    try {
      localStorage.setItem('csaladi_expedicio_music_muted', String(this.musicMuted));
    } catch {
      // Ignore storage error
    }
    this.updateMasterGain();
    if (!this.musicMuted && !this.isPlaying) {
      this.start();
    }
    return this.musicMuted;
  }

  public syncGlobalMute(globalMuted: boolean): void {
    if (!this.masterGain) return;
    const ctx = soundEngine.getSharedContext();
    if (!ctx) return;
    const target = globalMuted || this.musicMuted ? 0.0001 : 0.28;
    this.masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.15);
  }

  private updateMasterGain(): void {
    if (!this.masterGain) return;
    const ctx = soundEngine.getSharedContext();
    if (!ctx) return;
    const target = this.musicMuted || soundEngine.isMuted() ? 0.0001 : 0.28;
    this.masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.18);
  }

  private ensureBus(ctx: AudioContext): GainNode {
    if (this.masterGain) return this.masterGain;
    const g = ctx.createGain();
    g.gain.value = this.musicMuted || soundEngine.isMuted() ? 0.0001 : 0.28;
    // Soft low-pass filter so Christmas synth music always sounds warm, rounded & non-fatiguing!
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3400;
    lp.Q.value = 0.7;
    g.connect(lp);
    lp.connect(ctx.destination);
    this.masterGain = g;
    return g;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  private buildScore(idx: number) {
    if (idx === 0) return buildWaltzScore();
    if (idx === 1) return buildPolkaScore();
    if (idx === 2) return buildJazzScore();
    return buildChimesScore();
  }

  public start(): void {
    const ctx = soundEngine.unlock();
    if (!ctx) return;
    this.ensureBus(ctx);
    if (this.isPlaying) {
      this.updateMasterGain();
      return;
    }
    this.loadTrack(this.trackIndex);
    this.isPlaying = true;
    this.timerId = window.setInterval(() => this.schedulerTick(), 180);
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    const ctx = soundEngine.getSharedContext();
    if (this.masterGain && ctx) {
      this.masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
    }
  }

  public nextTrack(): number {
    this.trackIndex = (this.trackIndex + 1) % CHRISTMAS_TRACKS.length;
    this.onTrackChange?.(this.trackIndex);
    if (!this.isPlaying) {
      this.start();
    } else {
      this.loadTrack(this.trackIndex);
    }
    return this.trackIndex;
  }

  public selectTrack(idx: number): void {
    this.trackIndex = ((idx % CHRISTMAS_TRACKS.length) + CHRISTMAS_TRACKS.length) % CHRISTMAS_TRACKS.length;
    this.onTrackChange?.(this.trackIndex);
    if (!this.isPlaying) {
      this.start();
    } else {
      this.loadTrack(this.trackIndex);
    }
  }

  private loadTrack(idx: number): void {
    const ctx = soundEngine.getSharedContext();
    if (!ctx) return;
    this.currentScore = this.buildScore(idx);
    this.trackStartTime = ctx.currentTime + 0.12;
    this.scheduledUpToBeat = -0.01;
    this.updateMasterGain();
  }

  private schedulerTick(): void {
    if (!this.isPlaying || !this.currentScore) return;
    const ctx = soundEngine.getSharedContext();
    if (!ctx || ctx.state !== 'running') return;

    const { bpm, totalBeats, notes } = this.currentScore;
    const secPerBeat = 60 / bpm;
    const currentBeat = (ctx.currentTime - this.trackStartTime) / secPerBeat;
    const lookAheadBeat = currentBeat + 0.9 / secPerBeat;

    if (currentBeat >= totalBeats + 1.5) {
      // Advance smoothly to the next distinct Christmas piece!
      this.trackIndex = (this.trackIndex + 1) % CHRISTMAS_TRACKS.length;
      this.onTrackChange?.(this.trackIndex);
      this.loadTrack(this.trackIndex);
      return;
    }

    const bus = this.ensureBus(ctx);
    for (const n of notes) {
      if (n.beat > this.scheduledUpToBeat && n.beat <= lookAheadBeat) {
        const when = this.trackStartTime + n.beat * secPerBeat;
        this.triggerNote(ctx, bus, n, when, secPerBeat);
      }
    }
    this.scheduledUpToBeat = lookAheadBeat;
  }

  private triggerNote(
    ctx: AudioContext,
    bus: GainNode,
    n: ScheduledNote,
    when: number,
    secPerBeat: number
  ): void {
    if (n.voice === 'sleigh') {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(7200 + Math.random() * 800, when);
      bp.Q.value = 3.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.45, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.13);
      src.connect(bp);
      bp.connect(g);
      g.connect(bus);
      src.start(when);
      src.stop(when + 0.15);
      return;
    }

    const freq = hz(n.midi);
    const dur = Math.max(0.18, n.durBeats * secPerBeat);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    if (n.voice === 'celesta') {
      osc.type = 'sine';
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.55, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 1.15);
    } else if (n.voice === 'bell') {
      osc.type = 'triangle';
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.45, when + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 1.35);
    } else if (n.voice === 'harp') {
      osc.type = 'triangle';
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.36, when + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 0.95);
    } else if (n.voice === 'bass') {
      osc.type = 'sine';
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.52, when + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 0.92);
    } else if (n.voice === 'rhodes') {
      osc.type = 'sine';
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.42, when + 0.055);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 1.1);
    } else if (n.voice === 'flute') {
      osc.type = 'sine';
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.45, when + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 1.05);
    } else {
      // 'pad' — slow breathing warm alpine strings/choir
      osc.type = 'triangle';
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.34, when + dur * 0.32);
      g.gain.linearRampToValueAtTime(n.vel * 0.25, when + dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 1.18);
    }

    osc.frequency.setValueAtTime(freq, when);
    osc.connect(g);
    g.connect(bus);
    osc.start(when);
    osc.stop(when + dur * 1.38 + 0.05);
  }
}

export const christmasMusic = new ChristmasMusicPlayer();
