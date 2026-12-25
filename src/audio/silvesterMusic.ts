/**
 * 4 Lush, Studio-Polished Procedural Silvester Party Music Tracks (pure Web Audio API).
 * Features:
 * - Warm stereo algorithmic Convolver Reverb + subtle Slap/Ping Delay send bus
 * - Master DynamicsCompressor + gentle low-shelf warmth & air rolloff
 * - Authentic kick-driven Sidechain Ducking bus for silky dance-floor bounce
 * - Layered percussion (sub-punch kick + click, tonal snare, 3-tap handclap, crisp closed/open hats, shaker)
 * - Rich dual-oscillator filtered synths, Rhodes electric piano, warm string pads, brass stabs & snappy bass
 * - 100% diatonic, catchy multi-section arrangements across all 4 party genres!
 */
import { soundEngine } from './soundEngine';

export interface PartyTrackMeta {
  id: string;
  title: string;
  style: string;
  durationSec: number;
}

export const SILVESTER_TRACKS: PartyTrackMeta[] = [
  { id: 'disco', title: 'Éjféli Diszkó', style: 'Nu-Diszkó (122 BPM)', durationSec: 132 },
  { id: 'hiphop', title: 'Városi Ütem', style: 'Hip-Hop / Boom-bap (92 BPM)', durationSec: 140 },
  { id: 'electro', title: 'Neon Fesztivál', style: 'Festival House (126 BPM)', durationSec: 128 },
  { id: 'funk', title: 'BUÉK Funk', style: 'Party Funk & Brass (110 BPM)', durationSec: 136 },
];

function hz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

type PartyVoice =
  | 'kick'
  | 'snare'
  | 'ghost_snare'
  | 'hat'
  | 'open_hat'
  | 'clap'
  | 'shaker'
  | 'bass'
  | 'sub'
  | 'slap'
  | 'lead'
  | 'brass'
  | 'pad'
  | 'rhodes'
  | 'stab'
  | 'bell'
  | 'pluck';

interface PartyNote {
  beat: number;
  midi: number;
  durBeats: number;
  voice: PartyVoice;
  vel: number;
  duck?: boolean;
}

/**
 * Track 1: Éjféli Diszkó — 122 BPM Nu-Disco in A minor / C major
 * Harmony: Am9 → Fmaj9 → Cmaj9 → G6/9 (zero out-of-key notes!)
 */
function buildDiscoScore(): { bpm: number; totalBeats: number; notes: PartyNote[] } {
  const bpm = 122;
  const notes: PartyNote[] = [];
  const prog = [
    { root: 45, pad: [57, 60, 64, 71], stab: [60, 64, 67, 71] }, // Am9
    { root: 41, pad: [53, 57, 60, 64], stab: [57, 60, 64, 67] }, // Fmaj9
    { root: 48, pad: [55, 60, 64, 67], stab: [59, 62, 64, 67] }, // Cmaj9
    { root: 43, pad: [55, 59, 62, 69], stab: [57, 59, 62, 67] }, // G6/9
  ];

  // Singing, 100% diatonic C-major / A-minor disco hook (call & response!)
  const verseMelody: Array<Array<[number, number, number]>> = [
    // [beatOffset, midi, durBeats]
    [[0.0, 76, 0.75], [1.0, 72, 0.5], [1.5, 74, 0.5], [2.5, 76, 1.0]], // E5 C5 D5 E5
    [[0.0, 77, 0.75], [1.0, 76, 0.5], [1.5, 74, 0.5], [2.5, 72, 1.0]], // F5 E5 D5 C5
    [[0.0, 79, 0.75], [1.0, 76, 0.5], [1.5, 74, 0.5], [2.5, 76, 1.0]], // G5 E5 D5 E5
    [[0.0, 74, 1.0], [1.5, 71, 0.5], [2.0, 72, 0.5], [2.5, 74, 1.25]], // D5 B4 C5 D5
  ];

  const chorusMelody: Array<Array<[number, number, number]>> = [
    [[0.0, 81, 0.75], [1.0, 79, 0.5], [1.5, 76, 0.75], [2.5, 79, 0.5], [3.0, 81, 0.8]], // A5 G5 E5 G5 A5
    [[0.0, 84, 0.75], [1.0, 81, 0.5], [1.5, 77, 0.75], [2.5, 79, 1.2]], // C6 A5 F5 G5
    [[0.0, 79, 0.6], [0.75, 81, 0.45], [1.5, 83, 0.75], [2.5, 84, 1.2]], // G5 A5 B5 C6
    [[0.0, 83, 0.75], [1.0, 79, 0.5], [1.5, 74, 0.75], [2.5, 79, 1.1]], // B5 G5 D5 G5
  ];

  const totalBars = 68;
  for (let bar = 0; bar < totalBars; bar++) {
    const bb = bar * 4;
    const isIntro = bar < 4;
    const isChorus = (bar >= 12 && bar < 28) || (bar >= 40 && bar < 60);
    const isBreak = bar >= 28 && bar < 36;
    const isOutro = bar >= 60;
    const chord = prog[bar % 4];

    // Driving four-on-the-floor disco groove
    for (let s = 0; s < 4; s++) {
      if (!isBreak && !isOutro) {
        notes.push({ beat: bb + s, midi: 0, durBeats: 0.25, voice: 'kick', vel: isIntro ? 0.34 : 0.46, duck: true });
      }
      if (!isIntro && !isBreak && (s === 1 || s === 3)) {
        notes.push({ beat: bb + s, midi: 0, durBeats: 0.2, voice: 'clap', vel: isChorus ? 0.3 : 0.22 });
        notes.push({ beat: bb + s, midi: 0, durBeats: 0.16, voice: 'snare', vel: 0.16 });
      }
      notes.push({ beat: bb + s + 0.5, midi: 0, durBeats: 0.16, voice: 'open_hat', vel: isBreak ? 0.08 : 0.18 });
      if (!isBreak && !isIntro) {
        notes.push({ beat: bb + s, midi: 0, durBeats: 0.08, voice: 'shaker', vel: 0.09 });
        notes.push({ beat: bb + s + 0.25, midi: 0, durBeats: 0.06, voice: 'shaker', vel: 0.06 });
        notes.push({ beat: bb + s + 0.75, midi: 0, durBeats: 0.06, voice: 'shaker', vel: 0.07 });
      }
    }

    // Lush sidechained disco string pad
    chord.pad.forEach((m) => {
      notes.push({ beat: bb, midi: m, durBeats: 3.9, voice: 'pad', vel: isBreak ? 0.14 : isChorus ? 0.13 : 0.09 });
    });

    // Bouncy filtered octave disco bass with syncopated fill on bar 3
    if (!isBreak && !isOutro) {
      const bassSteps: Array<[number, number]> =
        bar % 4 === 3
          ? [[0, 0], [0.5, 12], [1, 0], [1.5, 12], [2, 0], [2.5, 7], [3, 10 - 10 + 12], [3.5, 7]]
          : [[0, 0], [0.5, 12], [1, 0], [1.5, 12], [2, 0], [2.5, 12], [3, 0], [3.5, 12]];
      bassSteps.forEach(([off, semi]) => {
        notes.push({ beat: bb + off, midi: chord.root + semi, durBeats: 0.36, voice: 'bass', vel: isIntro ? 0.24 : 0.34 });
      });
    }

    // Tight offbeat funky disco chord chops
    if (!isIntro) {
      const chopBeats = isChorus ? [0.5, 1.5, 2.25, 3.0, 3.5] : [0.5, 1.5, 2.5, 3.5];
      chopBeats.forEach((off) => {
        chord.stab.forEach((m) => {
          notes.push({ beat: bb + off, midi: m, durBeats: 0.18, voice: 'stab', vel: isBreak ? 0.09 : 0.1 });
        });
      });
    }

    // Sparkling disco arpeggio on chorus/break
    if (isBreak || isChorus) {
      [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].forEach((off, idx) => {
        const m = chord.stab[idx % chord.stab.length] + 12;
        notes.push({ beat: bb + off, midi: m, durBeats: 0.24, voice: 'pluck', vel: isBreak ? 0.1 : 0.08 });
      });
    }

    // Melodic hook (Verse vs soaring Chorus!)
    if (!isIntro && !isOutro) {
      const phrase = isChorus ? chorusMelody[bar % 4] : verseMelody[bar % 4];
      const v: PartyVoice = isChorus ? 'lead' : 'bell';
      phrase.forEach(([off, midi, dur]) => {
        notes.push({ beat: bb + off, midi, durBeats: dur, voice: v, vel: isChorus ? 0.22 : 0.19 });
        if (isChorus) {
          // Subtle warm octave harmony in chorus!
          notes.push({ beat: bb + off, midi: midi - 12, durBeats: dur, voice: 'brass', vel: 0.085 });
        }
      });
    }
  }
  return { bpm, totalBeats: totalBars * 4, notes };
}

/**
 * Track 2: Városi Ütem — 92 BPM Golden-Era Swung Boom-Bap Hip-Hop in D Dorian
 * Harmony: Dm9 → G13 → Cmaj9 → Am9 (silky rooftop jazz chords!)
 */
function buildHipHopScore(): { bpm: number; totalBeats: number; notes: PartyNote[] } {
  const bpm = 92;
  const swing = 0.055; // Subtle head-nodding J-Dilla / Golden-Era groove pocket!
  const notes: PartyNote[] = [];
  const prog = [
    { root: 38, ch: [50, 53, 57, 60, 64] }, // Dm9
    { root: 43, ch: [47, 53, 57, 60, 64] }, // G13 (warm voicing)
    { root: 36, ch: [48, 52, 55, 59, 62] }, // Cmaj9
    { root: 33, ch: [45, 52, 55, 59, 60] }, // Am9
  ];

  // Soulful D Dorian melody phrases
  const topline: Array<Array<[number, number, number]>> = [
    [[0.5, 69, 0.7], [1.5, 72, 0.5], [2.5, 74, 0.9]],
    [[0.0, 72, 0.6], [1.0, 69, 0.6], [2.5, 67, 1.0]],
    [[0.5, 71, 0.7], [1.5, 72, 0.5], [2.25, 76, 0.95]],
    [[0.0, 74, 0.8], [1.25, 72, 0.5], [2.5, 69, 1.1]],
  ];

  const totalBars = 54;
  for (let bar = 0; bar < totalBars; bar++) {
    const bb = bar * 4;
    const isIntro = bar < 4;
    const isBreak = bar >= 24 && bar < 28;
    const isOutro = bar >= 48;
    const chord = prog[bar % 4];

    // Heavy swung boom-bap drum pocket
    if (!isBreak && !isOutro) {
      notes.push({ beat: bb + 0.0, midi: 0, durBeats: 0.28, voice: 'kick', vel: isIntro ? 0.3 : 0.48, duck: true });
      notes.push({ beat: bb + 1.5 + swing * 0.5, midi: 0, durBeats: 0.25, voice: 'kick', vel: 0.36, duck: true });
      notes.push({ beat: bb + 2.75 + swing, midi: 0, durBeats: 0.25, voice: 'kick', vel: 0.42, duck: true });
      if (bar % 2 === 1) {
        notes.push({ beat: bb + 0.75 + swing, midi: 0, durBeats: 0.2, voice: 'kick', vel: 0.24 });
      }
    }

    if (!isIntro && !isBreak) {
      notes.push({ beat: bb + 1.0, midi: 0, durBeats: 0.24, voice: 'snare', vel: 0.36 });
      notes.push({ beat: bb + 3.0, midi: 0, durBeats: 0.24, voice: 'snare', vel: 0.38 });
      // Soft jazzy ghost snares for real human groove
      notes.push({ beat: bb + 2.25 + swing, midi: 0, durBeats: 0.1, voice: 'ghost_snare', vel: 0.11 });
      if (bar % 2 === 0) {
        notes.push({ beat: bb + 3.75 + swing, midi: 0, durBeats: 0.1, voice: 'ghost_snare', vel: 0.12 });
      }
    }

    for (let i = 0; i < 8; i++) {
      const sw = i % 2 === 1 ? swing : 0;
      const isOpen = i === 6 && bar % 4 === 3;
      notes.push({
        beat: bb + i * 0.5 + sw,
        midi: 0,
        durBeats: isOpen ? 0.2 : 0.08,
        voice: isOpen ? 'open_hat' : 'hat',
        vel: i % 2 === 0 ? 0.14 : 0.09,
      });
    }
    if (bar % 4 === 3 && !isIntro && !isOutro) {
      [3.5, 3.625, 3.75, 3.875].forEach((off, idx) => {
        notes.push({ beat: bb + off, midi: 0, durBeats: 0.05, voice: 'hat', vel: 0.08 + idx * 0.025 });
      });
    }

    // Deep warm sub-bass gliding between root & fifth
    notes.push({ beat: bb, midi: chord.root, durBeats: 1.45, voice: 'sub', vel: isBreak ? 0.26 : 0.4 });
    notes.push({ beat: bb + 2.5 + swing * 0.5, midi: chord.root + 7, durBeats: 1.25, voice: 'sub', vel: 0.32 });

    // Lush electric Rhodes chord comping (warmly staggered slightly for strum feel!)
    const hits = bar % 2 === 0 ? [0.0, 1.75 + swing] : [0.0, 2.5 + swing];
    hits.forEach((off, hi) => {
      chord.ch.forEach((m, ni) => {
        notes.push({
          beat: bb + off + ni * 0.015,
          midi: m,
          durBeats: hi === 0 ? 1.55 : 1.3,
          voice: 'rhodes',
          vel: isBreak ? 0.12 : hi === 0 ? 0.13 : 0.1,
        });
      });
    });

    // Soulful bell/rhodes topline
    if (!isIntro && !isOutro) {
      topline[bar % 4].forEach(([off, midi, dur]) => {
        notes.push({
          beat: bb + off + (off % 1 === 0.5 ? swing : 0),
          midi,
          durBeats: dur,
          voice: bar >= 16 && bar < 40 ? 'lead' : 'bell',
          vel: 0.18,
        });
      });
    }
  }
  return { bpm, totalBeats: totalBars * 4, notes };
}

/**
 * Track 3: Neon Fesztivál — 126 BPM Uplifting Festival Progressive House in E minor / G major
 * Harmony: Em9 → Cmaj9 → Gmaj7 → D6 (huge euphoric New Year's Eve rooftop vibe!)
 */
function buildElectroScore(): { bpm: number; totalBeats: number; notes: PartyNote[] } {
  const bpm = 126;
  const notes: PartyNote[] = [];
  const prog = [
    { root: 40, pad: [59, 62, 64, 67], arp: [64, 67, 71, 74] }, // Em9
    { root: 48, pad: [55, 59, 60, 64], arp: [60, 64, 67, 71] }, // Cmaj9
    { root: 43, pad: [55, 59, 62, 66], arp: [62, 67, 71, 74] }, // Gmaj7
    { root: 50, pad: [57, 62, 64, 66], arp: [62, 66, 69, 74] }, // D6/add9
  ];

  const anthemLead: Array<Array<[number, number, number]>> = [
    [[0.0, 76, 0.75], [0.75, 76, 0.5], [1.5, 79, 0.75], [2.5, 74, 1.25]],
    [[0.0, 72, 0.75], [0.75, 74, 0.5], [1.5, 76, 1.25], [3.0, 79, 0.75]],
    [[0.0, 79, 0.75], [0.75, 78, 0.5], [1.5, 74, 0.75], [2.5, 71, 1.25]],
    [[0.0, 74, 0.75], [0.75, 76, 0.5], [1.5, 78, 1.25], [3.0, 76, 0.75]],
  ];

  const totalBars = 68;
  for (let bar = 0; bar < totalBars; bar++) {
    const bb = bar * 4;
    const isIntro = bar < 8;
    const isBuild = (bar >= 4 && bar < 8) || (bar >= 32 && bar < 36);
    const isDrop = (bar >= 8 && bar < 28) || (bar >= 36 && bar < 60);
    const isBreak = bar >= 28 && bar < 36;
    const chord = prog[bar % 4];

    // Kick & sidechain breathing pump
    for (let s = 0; s < 4; s++) {
      if (isDrop) {
        notes.push({ beat: bb + s, midi: 0, durBeats: 0.25, voice: 'kick', vel: 0.48, duck: true });
        if (s === 1 || s === 3) {
          notes.push({ beat: bb + s, midi: 0, durBeats: 0.2, voice: 'clap', vel: 0.28 });
        }
        notes.push({ beat: bb + s + 0.5, midi: 0, durBeats: 0.16, voice: 'open_hat', vel: 0.17 });
      }
      if (!isDrop && !isIntro && !isBreak) {
        notes.push({ beat: bb + s, midi: 0, durBeats: 0.2, voice: 'kick', vel: 0.34, duck: true });
      }
    }

    // Exciting snare build-up roll before each drop!
    if (isBuild) {
      const subSteps = bar % 4 === 3 ? 16 : bar % 4 === 2 ? 8 : 4;
      for (let k = 0; k < subSteps; k++) {
        notes.push({
          beat: bb + (k / subSteps) * 4,
          midi: 0,
          durBeats: 0.12,
          voice: 'snare',
          vel: 0.1 + (k / subSteps) * 0.22,
        });
      }
    }

    // Lush sidechained wide chord pad
    chord.pad.forEach((m) => {
      notes.push({ beat: bb, midi: m, durBeats: 3.9, voice: 'pad', vel: isBreak ? 0.16 : isDrop ? 0.14 : 0.11 });
    });

    // Pumping rolling bassline in drops
    if (isDrop) {
      [0.5, 1.0, 1.5, 2.5, 3.0, 3.5].forEach((off, idx) => {
        notes.push({
          beat: bb + off,
          midi: chord.root + (idx % 3 === 1 ? 12 : 0),
          durBeats: 0.32,
          voice: 'bass',
          vel: off % 1 === 0.5 ? 0.34 : 0.24,
        });
      });
    }

    // Soft rhythmic pluck arpeggio (gentle, musical, never harsh!)
    [0, 0.75, 1.5, 2.0, 2.75, 3.5].forEach((off, idx) => {
      const m = chord.arp[idx % chord.arp.length];
      notes.push({ beat: bb + off, midi: m, durBeats: 0.26, voice: 'pluck', vel: isBreak ? 0.14 : 0.11 });
    });

    // Euphoric festival anthem lead during drops
    if (isDrop) {
      anthemLead[bar % 4].forEach(([off, midi, dur]) => {
        notes.push({ beat: bb + off, midi, durBeats: dur, voice: 'lead', vel: 0.22 });
        notes.push({ beat: bb + off, midi: midi - 12, durBeats: dur, voice: 'pad', vel: 0.08 });
      });
    }
  }
  return { bpm, totalBeats: totalBars * 4, notes };
}

/**
 * Track 4: BUÉK Funk — 110 BPM Uptown-Style Party Funk & Brass in E Dorian
 * Harmony: Em7 → A9 → Em7 → A9 / Cmaj7 → D9 (tight pocket + joyful horns!)
 */
function buildFunkScore(): { bpm: number; totalBeats: number; notes: PartyNote[] } {
  const bpm = 110;
  const notes: PartyNote[] = [];
  const prog = [
    { root: 40, ch: [55, 59, 62, 66] }, // Em9
    { root: 45, ch: [55, 59, 61, 64] }, // A9
    { root: 40, ch: [55, 59, 62, 64] }, // Em7
    { root: 45, ch: [55, 59, 61, 64] }, // A9
    { root: 40, ch: [55, 59, 62, 66] }, // Em9
    { root: 45, ch: [55, 59, 61, 64] }, // A9
    { root: 48, ch: [55, 59, 60, 64] }, // Cmaj7
    { root: 50, ch: [57, 60, 64, 66] }, // D9
  ];

  const hornHooks: Array<Array<[number, number, number]>> = [
    [[0.0, 76, 0.35], [0.5, 79, 0.25], [1.5, 81, 0.4], [2.5, 79, 0.3], [3.0, 76, 0.45]],
    [[0.0, 73, 0.35], [0.75, 76, 0.35], [1.5, 79, 0.5], [3.0, 76, 0.4]],
    [[0.0, 76, 0.3], [0.5, 79, 0.3], [1.25, 83, 0.45], [2.5, 81, 0.35], [3.25, 79, 0.4]],
    [[0.0, 78, 0.4], [1.0, 79, 0.4], [2.0, 81, 0.5], [3.0, 83, 0.55]],
  ];

  const totalBars = 62;
  for (let bar = 0; bar < totalBars; bar++) {
    const bb = bar * 4;
    const isIntro = bar < 4;
    const isBreak = bar >= 28 && bar < 32;
    const chord = prog[bar % 8];

    // Infectious tight funk drum pocket
    notes.push({ beat: bb + 0.0, midi: 0, durBeats: 0.22, voice: 'kick', vel: isIntro ? 0.32 : 0.46, duck: true });
    if (!isBreak) {
      notes.push({ beat: bb + 1.5, midi: 0, durBeats: 0.2, voice: 'kick', vel: 0.36 });
      notes.push({ beat: bb + 2.5, midi: 0, durBeats: 0.2, voice: 'kick', vel: 0.4 });
    }
    if (!isIntro) {
      notes.push({ beat: bb + 1.0, midi: 0, durBeats: 0.2, voice: 'snare', vel: 0.35 });
      notes.push({ beat: bb + 3.0, midi: 0, durBeats: 0.2, voice: 'snare', vel: 0.38 });
      notes.push({ beat: bb + 1.0, midi: 0, durBeats: 0.16, voice: 'clap', vel: 0.18 });
      notes.push({ beat: bb + 3.0, midi: 0, durBeats: 0.16, voice: 'clap', vel: 0.2 });
      notes.push({ beat: bb + 2.25, midi: 0, durBeats: 0.09, voice: 'ghost_snare', vel: 0.12 });
    }
    for (let i = 0; i < 8; i++) {
      notes.push({ beat: bb + i * 0.5, midi: 0, durBeats: 0.07, voice: 'shaker', vel: i % 2 === 1 ? 0.12 : 0.07 });
      notes.push({
        beat: bb + i * 0.5,
        midi: 0,
        durBeats: i === 6 ? 0.18 : 0.07,
        voice: i === 6 ? 'open_hat' : 'hat',
        vel: i % 2 === 1 ? 0.14 : 0.09,
      });
    }

    // Snappy syncopated slap bass groove
    if (!isBreak) {
      [
        [0.0, 0, 0.32],
        [0.75, 12, 0.24],
        [1.5, 0, 0.28],
        [2.25, 7, 0.24],
        [3.0, 10, 0.26],
        [3.5, 12, 0.24],
      ].forEach(([off, semi, dur]) => {
        notes.push({ beat: bb + off, midi: chord.root + semi, durBeats: dur, voice: 'slap', vel: 0.36 });
      });
    }

    // Crisp funky wah-guitar chord chops on syncopated accents
    const chops = isBreak ? [0.5, 2.5] : [0.5, 1.25, 2.75, 3.5];
    chops.forEach((off) => {
      chord.ch.forEach((m) => {
        notes.push({ beat: bb + off, midi: m, durBeats: 0.16, voice: 'stab', vel: 0.12 });
      });
    });

    // Warm Rhodes backing chord on downbeat
    chord.ch.forEach((m) => {
      notes.push({ beat: bb, midi: m, durBeats: 1.5, voice: 'rhodes', vel: 0.09 });
    });

    // Punchy party brass horn riff!
    if (!isIntro && !isBreak && (bar % 4 < 3 || bar >= 40)) {
      hornHooks[bar % 4].forEach(([off, midi, dur]) => {
        notes.push({ beat: bb + off, midi, durBeats: dur, voice: 'brass', vel: 0.16 });
        notes.push({ beat: bb + off, midi: midi - 12, durBeats: dur, voice: 'brass', vel: 0.09 });
      });
    }
  }
  return { bpm, totalBeats: totalBars * 4, notes };
}

class SilvesterMusicPlayer {
  private trackIndex = 0;
  private isPlaying = false;
  private timerId: number | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private trackStartTime = 0;
  private scheduledUpToBeat = -0.01;
  private currentScore: { bpm: number; totalBeats: number; notes: PartyNote[] } | null = null;

  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private duckBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private onTrackChange?: (idx: number) => void;

  public setOnTrackChange(cb: (idx: number) => void): void {
    this.onTrackChange = cb;
  }

  public getTrackIndex(): number {
    return this.trackIndex;
  }

  public syncGlobalMute(globalMuted: boolean): void {
    if (!this.masterGain) return;
    const ctx = soundEngine.getSharedContext();
    if (!ctx) return;
    const target = globalMuted || !this.isPlaying ? 0.0001 : 0.34;
    this.masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.14);
  }

  private createImpulseResponse(ctx: AudioContext, duration = 1.65, decay = 2.6): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const ir = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.5;
      }
    }
    return ir;
  }

  private ensureBus(ctx: AudioContext): void {
    if (this.masterGain && this.dryBus && this.duckBus && this.reverbSend && this.delaySend) return;

    const master = ctx.createGain();
    master.gain.value = soundEngine.isMuted() ? 0.0001 : 0.34;

    // Gentle warm low-shelf boost + soft air rolloff (no piercing highs!)
    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 105;
    lowShelf.gain.value = 3.2;

    const airLp = ctx.createBiquadFilter();
    airLp.type = 'lowpass';
    airLp.frequency.value = 7600;
    airLp.Q.value = 0.65;

    // Master glue compressor so kick + bass + chords sit tightly together
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 16;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.008;
    comp.release.value = 0.16;

    const dry = ctx.createGain();
    dry.gain.value = 1.0;

    // Sidechain duck bus fed by pads & bass so every kick breathes!
    const duck = ctx.createGain();
    duck.gain.value = 1.0;

    // Warm lush stereo Convolver Reverb send
    const revSend = ctx.createGain();
    revSend.gain.value = 0.24;
    const rev = ctx.createConvolver();
    rev.buffer = this.createImpulseResponse(ctx, 1.65, 2.7);
    const revLp = ctx.createBiquadFilter();
    revLp.type = 'lowpass';
    revLp.frequency.value = 4200;

    // Subtle shimmering echo/delay send for disco/electro leads & bells
    const dlySend = ctx.createGain();
    dlySend.gain.value = 0.18;
    const dly = ctx.createDelay(1.0);
    dly.delayTime.value = 0.245;
    const dlyFb = ctx.createGain();
    dlyFb.gain.value = 0.28;
    const dlyLp = ctx.createBiquadFilter();
    dlyLp.type = 'lowpass';
    dlyLp.frequency.value = 3200;

    dry.connect(lowShelf);
    duck.connect(lowShelf);

    revSend.connect(rev);
    rev.connect(revLp);
    revLp.connect(lowShelf);

    dlySend.connect(dly);
    dly.connect(dlyLp);
    dlyLp.connect(lowShelf);
    dlyLp.connect(dlyFb);
    dlyFb.connect(dly);

    lowShelf.connect(airLp);
    airLp.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);

    this.masterGain = master;
    this.dryBus = dry;
    this.duckBus = duck;
    this.reverbSend = revSend;
    this.delaySend = dlySend;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const len = Math.floor(ctx.sampleRate * 0.35);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  private buildScore(idx: number) {
    if (idx === 0) return buildDiscoScore();
    if (idx === 1) return buildHipHopScore();
    if (idx === 2) return buildElectroScore();
    return buildFunkScore();
  }

  public start(): void {
    const ctx = soundEngine.unlock();
    if (!ctx) return;
    this.ensureBus(ctx);
    if (this.isPlaying) {
      this.syncGlobalMute(soundEngine.isMuted());
      return;
    }
    this.loadTrack(this.trackIndex);
    this.isPlaying = true;
    this.syncGlobalMute(soundEngine.isMuted());
    this.timerId = window.setInterval(() => this.schedulerTick(), 140);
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
      this.masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.14);
    }
  }

  public nextTrack(): number {
    this.trackIndex = (this.trackIndex + 1) % SILVESTER_TRACKS.length;
    this.onTrackChange?.(this.trackIndex);
    if (!this.isPlaying) {
      this.start();
    } else {
      this.loadTrack(this.trackIndex);
    }
    return this.trackIndex;
  }

  private loadTrack(idx: number): void {
    const ctx = soundEngine.getSharedContext();
    if (!ctx) return;
    this.currentScore = this.buildScore(idx);
    this.trackStartTime = ctx.currentTime + 0.1;
    this.scheduledUpToBeat = -0.01;
    this.syncGlobalMute(soundEngine.isMuted());
  }

  private schedulerTick(): void {
    if (!this.isPlaying || !this.currentScore) return;
    const ctx = soundEngine.getSharedContext();
    if (!ctx || ctx.state !== 'running') return;

    const { bpm, totalBeats, notes } = this.currentScore;
    const secPerBeat = 60 / bpm;
    const currentBeat = (ctx.currentTime - this.trackStartTime) / secPerBeat;
    const lookAheadBeat = currentBeat + 0.72 / secPerBeat;

    if (currentBeat >= totalBeats + 1.0) {
      this.trackIndex = (this.trackIndex + 1) % SILVESTER_TRACKS.length;
      this.onTrackChange?.(this.trackIndex);
      this.loadTrack(this.trackIndex);
      return;
    }

    this.ensureBus(ctx);
    for (const n of notes) {
      if (n.beat > this.scheduledUpToBeat && n.beat <= lookAheadBeat) {
        const when = this.trackStartTime + n.beat * secPerBeat;
        this.triggerNote(ctx, n, when, secPerBeat);
      }
    }
    this.scheduledUpToBeat = lookAheadBeat;
  }

  private triggerNote(ctx: AudioContext, n: PartyNote, when: number, secPerBeat: number): void {
    const dry = this.dryBus!;
    const duck = this.duckBus!;
    const rev = this.reverbSend!;
    const dly = this.delaySend!;

    // === 1. PUNCHY LAYERED KICK + SIDECHAIN PUMP ===
    if (n.voice === 'kick') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(155, when);
      osc.frequency.exponentialRampToValueAtTime(46, when + 0.11);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.85, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.24);
      osc.connect(g);
      g.connect(dry);
      osc.start(when);
      osc.stop(when + 0.26);

      // Subtle crisp beater click
      const click = ctx.createOscillator();
      const cg = ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(1100, when);
      click.frequency.exponentialRampToValueAtTime(180, when + 0.025);
      cg.gain.setValueAtTime(n.vel * 0.22, when);
      cg.gain.exponentialRampToValueAtTime(0.0001, when + 0.03);
      click.connect(cg);
      cg.connect(dry);
      click.start(when);
      click.stop(when + 0.035);

      if (n.duck) {
        duck.gain.cancelScheduledValues(when);
        duck.gain.setValueAtTime(0.56, when);
        duck.gain.linearRampToValueAtTime(1.0, when + Math.min(0.28, secPerBeat * 0.58));
      }
      return;
    }

    // === 2. TONAL SNARE / GHOST SNARE ===
    if (n.voice === 'snare' || n.voice === 'ghost_snare') {
      const isGhost = n.voice === 'ghost_snare';
      const body = ctx.createOscillator();
      const bg = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(isGhost ? 210 : 190, when);
      body.frequency.exponentialRampToValueAtTime(125, when + 0.08);
      bg.gain.setValueAtTime(n.vel * (isGhost ? 0.22 : 0.42), when);
      bg.gain.exponentialRampToValueAtTime(0.0001, when + (isGhost ? 0.06 : 0.11));
      body.connect(bg);
      bg.connect(dry);
      body.start(when);
      body.stop(when + 0.12);

      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isGhost ? 2600 : 2100;
      bp.Q.value = 1.05;
      const ng = ctx.createGain();
      const decay = isGhost ? 0.065 : 0.15;
      ng.gain.setValueAtTime(0.0001, when);
      ng.gain.linearRampToValueAtTime(n.vel * 0.52, when + 0.005);
      ng.gain.exponentialRampToValueAtTime(0.0001, when + decay);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(dry);
      if (!isGhost) ng.connect(rev);
      src.start(when);
      src.stop(when + decay + 0.02);
      return;
    }

    // === 3. AUTHENTIC 3-TAP LAYERED HANDCLAP ===
    if (n.voice === 'clap') {
      [0, 0.011, 0.022].forEach((offset, idx) => {
        const src = ctx.createBufferSource();
        src.buffer = this.getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1550 + idx * 140;
        bp.Q.value = 1.25;
        const g = ctx.createGain();
        const t = when + offset;
        const decay = idx === 2 ? 0.17 : 0.045;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(n.vel * (idx === 2 ? 0.48 : 0.3), t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
        src.connect(bp);
        bp.connect(g);
        g.connect(dry);
        if (idx === 2) g.connect(rev);
        src.start(t);
        src.stop(t + decay + 0.02);
      });
      return;
    }

    // === 4. HI-HATS & SHAKER ===
    if (n.voice === 'hat' || n.voice === 'open_hat' || n.voice === 'shaker') {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = n.voice === 'shaker' ? 'bandpass' : 'highpass';
      hp.frequency.value = n.voice === 'shaker' ? 5400 : n.voice === 'open_hat' ? 6800 : 8200;
      hp.Q.value = n.voice === 'shaker' ? 1.4 : 0.7;
      const g = ctx.createGain();
      const decay = n.voice === 'open_hat' ? 0.18 : n.voice === 'shaker' ? 0.045 : 0.05;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.46, when + (n.voice === 'shaker' ? 0.012 : 0.003));
      g.gain.exponentialRampToValueAtTime(0.0001, when + decay);
      src.connect(hp);
      hp.connect(g);
      g.connect(dry);
      src.start(when);
      src.stop(when + decay + 0.02);
      return;
    }

    const dur = Math.max(0.1, n.durBeats * secPerBeat);
    const freq = hz(n.midi);

    // === 5. PUNCHY ENVELOPE-FILTERED BASS / SUB / SLAP ===
    if (n.voice === 'bass' || n.voice === 'sub' || n.voice === 'slap') {
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();

      if (n.voice === 'sub') {
        oscA.type = 'sine';
        oscB.type = 'triangle';
        oscA.frequency.setValueAtTime(freq, when);
        oscB.frequency.setValueAtTime(freq * 2, when);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(280, when);
        const subMix = ctx.createGain();
        subMix.gain.value = 0.22;
        oscA.connect(lp);
        oscB.connect(subMix);
        subMix.connect(lp);
      } else {
        oscA.type = 'sawtooth';
        oscB.type = n.voice === 'slap' ? 'square' : 'triangle';
        oscA.frequency.setValueAtTime(freq, when);
        oscB.frequency.setValueAtTime(freq * (n.voice === 'slap' ? 1 : 0.5), when);
        lp.type = 'lowpass';
        lp.Q.value = n.voice === 'slap' ? 3.5 : 2.1;
        const peak = n.voice === 'slap' ? 2200 : 1450;
        lp.frequency.setValueAtTime(peak, when);
        lp.frequency.exponentialRampToValueAtTime(240, when + Math.min(0.18, dur * 0.85));
        const bMix = ctx.createGain();
        bMix.gain.value = n.voice === 'slap' ? 0.35 : 0.5;
        oscA.connect(lp);
        oscB.connect(bMix);
        bMix.connect(lp);
      }

      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.48, when + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 1.05);
      lp.connect(g);
      g.connect(n.voice === 'bass' ? duck : dry);
      oscA.start(when);
      oscB.start(when);
      oscA.stop(when + dur * 1.08 + 0.03);
      oscB.stop(when + dur * 1.08 + 0.03);
      return;
    }

    // === 6. LUSH CHORUS PAD ===
    if (n.voice === 'pad') {
      [-7, 7].forEach((cents) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, when);
        osc.detune.value = cents;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1150, when);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(n.vel * 0.22, when + Math.min(0.28, dur * 0.35));
        g.gain.setValueAtTime(n.vel * 0.19, when + Math.max(0.3, dur * 0.72));
        g.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.15);
        osc.connect(lp);
        lp.connect(g);
        g.connect(duck);
        g.connect(rev);
        osc.start(when);
        osc.stop(when + dur + 0.2);
      });
      return;
    }

    // === 7. WARM ELECTRIC RHODES PIANO ===
    if (n.voice === 'rhodes') {
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      osc.type = 'sine';
      harm.type = 'triangle';
      osc.frequency.setValueAtTime(freq, when);
      harm.frequency.setValueAtTime(freq * 2, when);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(n.vel * 0.18, when);
      hg.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(0.45, dur * 0.5));
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.42, when + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 1.15);
      osc.connect(g);
      harm.connect(hg);
      hg.connect(g);
      g.connect(dry);
      g.connect(rev);
      osc.start(when);
      harm.start(when);
      osc.stop(when + dur * 1.2 + 0.05);
      harm.stop(when + dur * 1.2 + 0.05);
      return;
    }

    // === 8. TIGHT FILTERED CHORD STAB (Disco guitar / Funk wah chops) ===
    if (n.voice === 'stab') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, when);
      const bp = ctx.createBiquadFilter();
      bp.type = 'lowpass';
      bp.Q.value = 2.6;
      bp.frequency.setValueAtTime(2900, when);
      bp.frequency.exponentialRampToValueAtTime(620, when + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(n.vel * 0.34, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.04);
      osc.connect(bp);
      bp.connect(g);
      g.connect(dry);
      g.connect(rev);
      osc.start(when);
      osc.stop(when + dur + 0.07);
      return;
    }

    // === 9. DETUNED SYNTH LEAD / WARM BRASS SECTION / PLUCK / BELL ===
    if (n.voice === 'lead' || n.voice === 'brass') {
      const isBrass = n.voice === 'brass';
      [-8, 8].forEach((cents) => {
        const osc = ctx.createOscillator();
        osc.type = isBrass ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, when);
        osc.detune.value = cents;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = isBrass ? 1.8 : 1.1;
        lp.frequency.setValueAtTime(isBrass ? 650 : 2800, when);
        lp.frequency.linearRampToValueAtTime(isBrass ? 2600 : 3400, when + Math.min(0.08, dur * 0.35));
        lp.frequency.exponentialRampToValueAtTime(isBrass ? 1100 : 1400, when + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(n.vel * 0.28, when + (isBrass ? 0.025 : 0.01));
        g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 1.08);
        osc.connect(lp);
        lp.connect(g);
        g.connect(dry);
        g.connect(rev);
        if (!isBrass) g.connect(dly);
        osc.start(when);
        osc.stop(when + dur * 1.12 + 0.05);
      });
      return;
    }

    // Sparkling Pluck / Crystalline Bell
    const isPluck = n.voice === 'pluck';
    const osc = ctx.createOscillator();
    osc.type = isPluck ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(freq, when);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(isPluck ? 3600 : 4800, when);
    lp.frequency.exponentialRampToValueAtTime(isPluck ? 780 : 1800, when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(n.vel * 0.42, when + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur * (isPluck ? 1.0 : 1.3));
    osc.connect(lp);
    lp.connect(g);
    g.connect(dry);
    g.connect(rev);
    g.connect(dly);
    osc.start(when);
    osc.stop(when + dur * 1.35 + 0.05);
  }
}

export const silvesterMusic = new SilvesterMusicPlayer();
