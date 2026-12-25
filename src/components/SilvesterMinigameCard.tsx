import { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Compass,
  Crosshair,
  Disc3,
  Flame,
  Gamepad2,
  Music2,
  PartyPopper,
  Play,
  Rocket,
  Sparkles,
  Zap,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { DIFFICULTY_META } from '../data/content';
import type { GamepadInputEvent, Player, SilvesterMinigameId } from '../types/game';
import { FireworkMatchGame, OddSymbolGame } from './ExtraMinigames';
import { PawnIcon } from './PawnIcon';

interface SilvesterMinigameCardProps {
  player: Player;
  minigameId: SilvesterMinigameId;
  inputSignal: { seq: number; event: GamepadInputEvent } | null;
  axesRef: React.MutableRefObject<[number, number]>;
  onComplete: (bonusSteps: number, label: string) => void;
}

const META: Record<
  SilvesterMinigameId,
  { title: string; subtitle: string; controls: string; icon: typeof Gamepad2; accent: string }
> = {
  countdown_stop: {
    title: 'Éjféli Visszaszámlálás',
    subtitle: 'Állítsd meg a neon órát pontosan 00.00-nél — 3 kör!',
    controls: 'A / Szóköz / Kattintás',
    icon: Clock,
    accent: '#D97706',
  },
  champagne_pop: {
    title: 'Pezsgős Dugó-kilövés',
    subtitle: 'Állítsd meg a nyomásmérőt a csillogó arany zónában — 3 próbálkozás!',
    controls: 'A / Szóköz / Kattintás',
    icon: PartyPopper,
    accent: '#E11D48',
  },
  confetti_sweep: {
    title: 'Konfetti-vadászat',
    subtitle: 'Törj össze minél több arany diszkócsempét a 3×3-as parketten (kerüld a pirosat)!',
    controls: 'D-pad / Nyilak + A / Kattintás',
    icon: Sparkles,
    accent: '#7C3AED',
  },
  disco_beat: {
    title: 'Diszkó-ritmus',
    subtitle: 'Üsd le a neon ütemjelzőket pontosan az arany vonalon!',
    controls: '◄ Bal · ▼ Le / A · ► Jobb',
    icon: Music2,
    accent: '#DB2777',
  },
  neon_dodge: {
    title: 'Tető-futás',
    subtitle: 'Gyűjtsd a neon csillagokat és kerüld el a repülő szikragolyókat!',
    controls: 'Bal kar / D-pad / Nyilak / Egér',
    icon: Zap,
    accent: '#0284C7',
  },
  balloon_pop: {
    title: 'Lufi-pukkasztó',
    subtitle: 'Pukkassz ki minél több lebegő buli-lufit (arany lufi = +2 pont)!',
    controls: 'D-pad / Nyilak + A / Kattintás',
    icon: Crosshair,
    accent: '#EA580C',
  },
  dj_turntable: {
    title: 'DJ-keverő',
    subtitle: 'Tartsd a fénylő tűt az arany basszus-sávban a klub lüktetése ellen!',
    controls: 'Bal kar / D-pad ◄ ► / Nyilak',
    icon: Disc3,
    accent: '#0D9488',
  },
  sparkler_codes: {
    title: 'Csillagszóró-kód',
    subtitle: 'Jegyezd meg a felvillanó neon reklámfény sorrendjét és ismételd meg!',
    controls: 'D-pad (▲ ▼ ◄ ►) / Nyilak / Kattintás',
    icon: Flame,
    accent: '#9333EA',
  },
  midnight_sprint: {
    title: 'Rakéta-gyújtás',
    subtitle: 'Nyomd gyorsan a gombot, hogy 12 mp alatt feltöltsd a rakéta gyújtózsinórját!',
    controls: 'Gyorsan: A / Szóköz / Enter / Koppintás',
    icon: Rocket,
    accent: '#DC2626',
  },
  rooftop_compass: {
    title: 'Városi Neon-jelző',
    subtitle: 'Kövesd villámgyorsan a felvillanó neon irányokat a tetők felett!',
    controls: 'D-pad (▲ ▼ ◄ ►) / Nyilak / Kattintás',
    icon: Compass,
    accent: '#4F46E5',
  },
  firework_match: {
    title: 'Tűzijáték-párkereső',
    subtitle: 'Találd meg mind a 4 szilveszteri párt az idő lejárta előtt!',
    controls: '',
    icon: Sparkles,
    accent: '#7C3AED',
  },
  odd_symbol: {
    title: 'Kakukktojás-villám',
    subtitle: 'Keresd meg 3 körben a kilógó, más neon ikont a 3×3-as rácson!',
    controls: '',
    icon: Crosshair,
    accent: '#E11D48',
  },
};

function getBonusLabel(steps: number): string {
  if (steps >= 3) return 'Fergeteges! +3 bónuszlépés!';
  if (steps === 2) return 'Szuper buli! +2 bónuszlépés!';
  if (steps === 1) return 'Szép volt! +1 bónuszlépés!';
  return 'Ez most nem jött össze (+0 bónuszlépés).';
}

/* 1. COUNTDOWN STOP — stop falling timer right on 00.00 */
function CountdownStopGame({ player, inputSignal, onComplete }: Omit<SilvesterMinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const speed = (player.difficulty === 'junior' ? 1.05 : player.difficulty === 'normal' ? 1.45 : 1.95) * (ease ? 0.72 : 1);
  const perfectTol = (player.difficulty === 'junior' ? 0.14 : player.difficulty === 'normal' ? 0.095 : 0.065) * (ease ? 1.4 : 1);
  const goodTol = perfectTol * 2.1;

  const [round, setRound] = useState(0);
  const [val, setVal] = useState(2.5);
  const [running, setRunning] = useState(false);
  const [errors, setErrors] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const valRef = useRef(2.5);
  const guardRef = useRef(false);

  useEffect(() => {
    if (!running || done) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      valRef.current -= dt * speed;
      if (valRef.current < -1.0) valRef.current = 2.5;
      setVal(valRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, done, speed]);

  const totalScore = errors.reduce(
    (sum, err) => sum + (err <= perfectTol ? 2 : err <= goodTol ? 1 : 0),
    0
  );
  const bonus = totalScore >= 5 ? 3 : totalScore >= 3 ? 2 : totalScore >= 1 ? 1 : 0;

  const act = () => {
    if (done) {
      if (guardRef.current) onComplete(bonus, getBonusLabel(bonus));
      return;
    }
    if (!running) {
      soundEngine.playUiNav();
      valRef.current = 2.5;
      setVal(2.5);
      setRunning(true);
      return;
    }
    const err = Math.abs(valRef.current);
    const nextErrors = [...errors, err];
    setErrors(nextErrors);
    setRunning(false);
    if (err <= perfectTol) soundEngine.playSuccessChord();
    else if (err <= goodTol) soundEngine.playSleighBell(0.08, 0);
    else soundEngine.playFailSoft();

    if (round + 1 >= 3) {
      setDone(true);
      guardRef.current = false;
      window.setTimeout(() => { guardRef.current = true; }, 450);
    } else {
      setRound(round + 1);
    }
  };

  useEffect(() => {
    if (inputSignal?.event.confirm) act();
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        act();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const display = `${val < 0 ? '-' : ''}${Math.abs(val).toFixed(2)}`;
  return (
    <div className="space-y-4">
      <div className="flex justify-between font-extrabold text-[#163125] tabular-nums">
        <span>Kör: {Math.min(3, round + 1)} / 3</span>
        <span>Pontszám: {totalScore} / 6</span>
      </div>
      <div className="rounded-3xl bg-gradient-to-b from-[#0F172A] to-[#1E1B4B] border-[4px] border-[#FACC15] p-8 text-center space-y-5">
        <p className="text-xs sm:text-sm font-bold text-[#FDE047] uppercase tracking-widest">
          Állítsd meg 0.00-nál!
        </p>
        <div
          className={`font-display text-6xl sm:text-7xl font-black tabular-nums ${
            Math.abs(val) <= perfectTol ? 'text-[#4ADE80]' : 'text-[#FFFBF2]'
          }`}
        >
          {display}
        </div>
        <button
          type="button"
          onClick={act}
          className="focus-ring gamepad-focused cursor-pointer rounded-2xl bg-[#F59E0B] hover:bg-[#D97706] text-[#451A03] font-extrabold text-xl px-10 py-3.5 shadow-xl"
        >
          {done ? 'Tovább' : running ? 'STOP!' : `${round + 1}. kör indítása`}
        </button>
      </div>
      {done && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-extrabold text-xl text-[#14532D]">{getBonusLabel(bonus)}</p>
          <button type="button" onClick={() => onComplete(bonus, getBonusLabel(bonus))} className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] text-white font-extrabold px-6 py-2.5">
            {bonus > 0 ? `+${bonus} lépés` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* 2. CHAMPAGNE POP — moving golden pressure bar */
function ChampagnePopGame({ player, inputSignal, onComplete }: Omit<SilvesterMinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const speed = (player.difficulty === 'junior' ? 0.95 : player.difficulty === 'normal' ? 1.32 : 1.75) * (ease ? 0.72 : 1);
  const targetMin = ease ? 0.56 : 0.62;
  const targetMax = ease ? 0.88 : 0.82;

  const [round, setRound] = useState(0);
  const [pos, setPos] = useState(0.1);
  const [running, setRunning] = useState(false);
  const [hits, setHits] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const posRef = useRef(0.1);
  const dirRef = useRef(1);
  const guardRef = useRef(false);

  useEffect(() => {
    if (!running || done) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      posRef.current += dirRef.current * speed * dt;
      if (posRef.current >= 1) { posRef.current = 1; dirRef.current = -1; }
      if (posRef.current <= 0) { posRef.current = 0; dirRef.current = 1; }
      setPos(posRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, done, speed]);

  const points = hits.reduce((s, v) => s + v, 0);
  const bonus = points >= 5 ? 3 : points >= 3 ? 2 : points >= 1 ? 1 : 0;

  const act = () => {
    if (done) {
      if (guardRef.current) onComplete(bonus, getBonusLabel(bonus));
      return;
    }
    if (!running) {
      soundEngine.playUiNav();
      posRef.current = 0.08;
      dirRef.current = 1;
      setRunning(true);
      return;
    }
    const p = posRef.current;
    const inGold = p >= targetMin && p <= targetMax;
    const close = p >= targetMin - 0.1 && p <= targetMax + 0.1;
    const pts = inGold ? 2 : close ? 1 : 0;
    if (pts === 2) soundEngine.playFireworkBoom(0.5);
    else if (pts === 1) soundEngine.playSleighBell(0.08, 0);
    else soundEngine.playFailSoft();
    setHits([...hits, pts]);
    setRunning(false);
    if (round + 1 >= 3) {
      setDone(true);
      guardRef.current = false;
      window.setTimeout(() => { guardRef.current = true; }, 450);
    } else {
      setRound(round + 1);
    }
  };

  useEffect(() => { if (inputSignal?.event.confirm) act(); }, [inputSignal]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); act(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-between font-extrabold text-[#163125] tabular-nums">
        <span>Dugó: {Math.min(3, round + 1)} / 3</span>
        <span>Pontszám: {points} / 6</span>
      </div>
      <div className="rounded-3xl bg-gradient-to-r from-[#4C0519] via-[#881337] to-[#4C0519] border-[4px] border-[#FB7185] p-6 space-y-5">
        <div className="relative h-14 rounded-2xl bg-black/40 border-2 border-white/30 overflow-hidden">
          <div className="absolute top-0 bottom-0 bg-[#FACC15]/40 border-x-4 border-[#FEF08A]" style={{ left: `${targetMin * 100}%`, width: `${(targetMax - targetMin) * 100}%` }} />
          <div className="absolute top-1 bottom-1 w-4 -ml-2 rounded-full bg-white shadow-[0_0_16px_#FFF]" style={{ left: `${pos * 100}%` }} />
        </div>
        <div className="flex justify-center">
          <button type="button" onClick={act} className="focus-ring gamepad-focused cursor-pointer rounded-2xl bg-[#FDE047] hover:bg-[#FACC15] text-[#451A03] font-extrabold text-xl px-10 py-3.5 shadow-xl">
            {done ? 'Tovább' : running ? 'PUKK!' : `${round + 1}. rázás indítása`}
          </button>
        </div>
      </div>
      {done && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-extrabold text-xl text-[#14532D]">{getBonusLabel(bonus)}</p>
          <button type="button" onClick={() => onComplete(bonus, getBonusLabel(bonus))} className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] text-white font-extrabold px-6 py-2.5">
            {bonus > 0 ? `+${bonus} lépés` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* 3. CONFETTI SWEEP — 3x3 dancefloor whack-a-tile with red hazards */
function ConfettiSweepGame({ player, inputSignal, onComplete }: Omit<SilvesterMinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const goldGoal = Math.max(5, (player.difficulty === 'junior' ? 8 : player.difficulty === 'normal' ? 10 : 12) - (ease ? 2 : 0));
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState(18);
  const [cursor, setCursor] = useState(4);
  const [goldIdx, setGoldIdx] = useState(0);
  const [badIdx, setBadIdx] = useState(8);
  const [score, setScore] = useState(0);
  const guardRef = useRef(false);

  const reroll = (prevGold: number) => {
    const g = (prevGold + 1 + Math.floor(Math.random() * 8)) % 9;
    let b = Math.floor(Math.random() * 9);
    if (b === g) b = (b + 1) % 9;
    setGoldIdx(g);
    setBadIdx(b);
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const endAt = performance.now() + 18000;
    const iv = window.setInterval(() => {
      const rem = Math.max(0, (endAt - performance.now()) / 1000);
      setTimeLeft(Math.ceil(rem));
      if (rem <= 0) {
        window.clearInterval(iv);
        setPhase('done');
        guardRef.current = false;
        window.setTimeout(() => { guardRef.current = true; }, 450);
      }
    }, 100);
    return () => window.clearInterval(iv);
  }, [phase]);

  const bonus = score >= goldGoal ? 3 : score >= Math.max(3, goldGoal - 3) ? 2 : score >= 2 ? 1 : 0;

  useEffect(() => {
    if (phase === 'done') soundEngine.playMinigameHit(bonus as 0 | 1 | 2 | 3);
  }, [phase, bonus]);

  const hit = (idx: number) => {
    if (phase !== 'playing') return;
    setCursor(idx);
    if (idx === goldIdx) {
      soundEngine.playSleighBell(0.08, 0);
      setScore((s) => s + 1);
      reroll(goldIdx);
    } else if (idx === badIdx) {
      soundEngine.playFailSoft();
      setScore((s) => Math.max(0, s - 1));
      reroll(goldIdx);
    } else {
      soundEngine.playUiNav();
    }
  };

  useEffect(() => {
    if (!inputSignal) return;
    if (phase === 'ready' && inputSignal.event.confirm) { setPhase('playing'); return; }
    if (phase === 'done' && inputSignal.event.confirm && guardRef.current) { onComplete(bonus, getBonusLabel(bonus)); return; }
    if (phase === 'playing') {
      if (inputSignal.event.direction) {
        const d = inputSignal.event.direction;
        setCursor((p) => {
          const r = Math.floor(p / 3), c = p % 3;
          if (d === 'up') return Math.max(0, r - 1) * 3 + c;
          if (d === 'down') return Math.min(2, r + 1) * 3 + c;
          if (d === 'left') return r * 3 + Math.max(0, c - 1);
          return r * 3 + Math.min(2, c + 1);
        });
      }
      if (inputSignal.event.confirm) hit(cursor);
    }
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); setPhase('playing'); return; }
      if (phase === 'done' && (e.code === 'Space' || e.code === 'Enter') && guardRef.current) { e.preventDefault(); onComplete(bonus, getBonusLabel(bonus)); return; }
      if (phase !== 'playing') return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); setCursor((p) => Math.max(0, Math.floor(p / 3) - 1) * 3 + (p % 3)); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); setCursor((p) => Math.min(2, Math.floor(p / 3) + 1) * 3 + (p % 3)); }
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); setCursor((p) => Math.floor(p / 3) * 3 + Math.max(0, (p % 3) - 1)); }
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); setCursor((p) => Math.floor(p / 3) * 3 + Math.min(2, (p % 3) + 1)); }
      else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); hit(cursor); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-between font-extrabold text-[#163125] tabular-nums">
        <span>Idő: {timeLeft} mp</span>
        <span>Arany: {score} / {goldGoal}</span>
      </div>
      <div className="relative rounded-3xl bg-gradient-to-b from-[#2E1065] to-[#1E1B4B] border-[4px] border-[#C084FC] p-5">
        <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
          {Array.from({ length: 9 }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => hit(idx)}
              className={`h-20 sm:h-24 rounded-2xl border-4 cursor-pointer font-black text-2xl transition-all ${
                phase === 'playing' && idx === goldIdx
                  ? 'bg-[#FACC15] border-white text-[#451A03] shadow-[0_0_24px_#FACC15]'
                  : phase === 'playing' && idx === badIdx
                    ? 'bg-[#DC2626] border-[#FCA5A5] text-white'
                    : 'bg-white/15 border-white/25 text-white'
              } ${phase === 'playing' && cursor === idx ? 'gamepad-focused ring-4 ring-[#67E8F9]' : ''}`}
            >
              {phase === 'playing' && idx === goldIdx ? '★' : phase === 'playing' && idx === badIdx ? '✕' : ''}
            </button>
          ))}
        </div>
        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#1E1B4B]/80 rounded-2xl flex items-center justify-center">
            <button type="button" onClick={() => setPhase('playing')} className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#9333EA] text-white font-extrabold text-xl px-9 py-3.5">
              <Play className="w-5 h-5 fill-current" /> Indítás (18 mp)
            </button>
          </div>
        )}
      </div>
      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-extrabold text-xl text-[#14532D]">{getBonusLabel(bonus)}</p>
          <button type="button" onClick={() => onComplete(bonus, getBonusLabel(bonus))} className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] text-white font-extrabold px-6 py-2.5">
            {bonus > 0 ? `+${bonus} lépés` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* 4. DISCO BEAT — 3-lane falling neon beats */
function DiscoBeatGame({ player, inputSignal, onComplete }: Omit<SilvesterMinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const speed = (player.difficulty === 'junior' ? 0.42 : player.difficulty === 'normal' ? 0.56 : 0.72) * (ease ? 0.75 : 1);
  const totalNotes = ease ? 8 : 10;
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [hits, setHits] = useState(0);
  const [notes, setNotes] = useState<Array<{ id: number; lane: 0 | 1 | 2; y: number; done: boolean }>>([]);
  const notesRef = useRef(notes);
  const guardRef = useRef(false);

  useEffect(() => {
    if (phase !== 'playing') return;
    const seq = Array.from({ length: totalNotes }).map((_, i) => ({
      id: i,
      lane: (Math.floor(Math.random() * 3) as 0 | 1 | 2),
      y: -i * 0.45,
      done: false,
    }));
    notesRef.current = seq;
    setNotes(seq);
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      notesRef.current = notesRef.current.map((n) => (n.done ? n : { ...n, y: n.y + dt * speed }));
      setNotes([...notesRef.current]);
      const allPast = notesRef.current.every((n) => n.done || n.y > 1.18);
      if (allPast) {
        setPhase('done');
        guardRef.current = false;
        window.setTimeout(() => { guardRef.current = true; }, 450);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, speed, totalNotes]);

  const ratio = hits / totalNotes;
  const bonus = ratio >= 0.78 ? 3 : ratio >= 0.52 ? 2 : ratio >= 0.25 ? 1 : 0;

  useEffect(() => {
    if (phase === 'done') soundEngine.playMinigameHit(bonus as 0 | 1 | 2 | 3);
  }, [phase, bonus]);

  const pressLane = (lane: 0 | 1 | 2) => {
    if (phase !== 'playing') return;
    const win = ease ? 0.24 : 0.17;
    const idx = notesRef.current.findIndex((n) => !n.done && n.lane === lane && Math.abs(n.y - 0.85) <= win);
    if (idx >= 0) {
      notesRef.current[idx] = { ...notesRef.current[idx], done: true };
      setHits((h) => h + 1);
      soundEngine.playSleighBell(0.09, 0);
    } else {
      soundEngine.playFailSoft();
    }
  };

  useEffect(() => {
    if (!inputSignal) return;
    if (phase === 'ready' && inputSignal.event.confirm) { setPhase('playing'); return; }
    if (phase === 'done' && inputSignal.event.confirm && guardRef.current) { onComplete(bonus, getBonusLabel(bonus)); return; }
    if (phase === 'playing') {
      if (inputSignal.event.direction === 'left') pressLane(0);
      else if (inputSignal.event.direction === 'down' || inputSignal.event.confirm) pressLane(1);
      else if (inputSignal.event.direction === 'right') pressLane(2);
    }
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); setPhase('playing'); return; }
      if (phase === 'done' && (e.code === 'Space' || e.code === 'Enter') && guardRef.current) { e.preventDefault(); onComplete(bonus, getBonusLabel(bonus)); return; }
      if (phase !== 'playing') return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') pressLane(0);
      else if (e.code === 'ArrowDown' || e.code === 'Space' || e.code === 'KeyS') { e.preventDefault(); pressLane(1); }
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') pressLane(2);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const colors = ['#38BDF8', '#FACC15', '#E879F9'];
  return (
    <div className="space-y-4">
      <div className="flex justify-between font-extrabold text-[#163125] tabular-nums">
        <span>Ütem találat: {hits} / {totalNotes}</span>
      </div>
      <div className="relative h-64 rounded-3xl bg-[#0F172A] border-[4px] border-[#DB2777] overflow-hidden grid grid-cols-3">
        {[0, 1, 2].map((lane) => (
          <div key={lane} className="relative border-r last:border-r-0 border-white/15">
            <div className="absolute inset-x-2 h-3 rounded-full bg-[#FDE047]/65" style={{ top: '84%' }} />
            {notes.filter((n) => !n.done && n.lane === lane && n.y >= -0.05 && n.y <= 1.05).map((n) => (
              <div
                key={n.id}
                className="absolute left-1/2 -translate-x-1/2 w-12 h-8 rounded-xl border-2 border-white shadow-lg"
                style={{ top: `${n.y * 100}%`, backgroundColor: colors[lane] }}
              />
            ))}
          </div>
        ))}
        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#0F172A]/80 flex items-center justify-center">
            <button type="button" onClick={() => setPhase('playing')} className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#DB2777] text-white font-extrabold text-xl px-9 py-3.5">
              <Play className="w-5 h-5 fill-current" /> Zene indul!
            </button>
          </div>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {(['◄ Bal', '▼ Közép / A', '► Jobb'] as const).map((lbl, idx) => (
          <button key={lbl} type="button" onClick={() => pressLane(idx as 0 | 1 | 2)} className="cursor-pointer rounded-xl bg-[#1E293B] hover:bg-[#334155] text-white font-bold py-2.5">
            {lbl}
          </button>
        ))}
      </div>
      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-extrabold text-xl text-[#14532D]">{getBonusLabel(bonus)}</p>
          <button type="button" onClick={() => onComplete(bonus, getBonusLabel(bonus))} className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] text-white font-extrabold px-6 py-2.5">
            {bonus > 0 ? `+${bonus} lépés` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* 5. NEON DODGE — dodge falling sparks while collecting neon stars */
function NeonDodgeGame({ player, inputSignal, axesRef, onComplete }: Omit<SilvesterMinigameCardProps, 'minigameId'>) {
  const ease = Boolean(player.controllerEase);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState(18);
  const [px, setPx] = useState(320);
  const [score, setScore] = useState(0);
  const [objs, setObjs] = useState<Array<{ id: number; x: number; y: number; bad: boolean }>>([]);
  const pxRef = useRef(320);
  const objsRef = useRef(objs);
  const scoreRef = useRef(0);
  const keysRef = useRef({ l: false, r: false });
  const idRef = useRef(1);
  const guardRef = useRef(false);
  const goal = ease ? 6 : 8;

  useEffect(() => {
    const d = (e: KeyboardEvent) => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.l = true; if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.r = true; };
    const u = (e: KeyboardEvent) => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.l = false; if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.r = false; };
    window.addEventListener('keydown', d); window.addEventListener('keyup', u);
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    pxRef.current = 320; objsRef.current = []; scoreRef.current = 0; setScore(0);
    const endAt = performance.now() + 18000;
    let last = performance.now(), acc = 0, raf = 0;
    const speed = (player.difficulty === 'junior' ? 130 : player.difficulty === 'normal' ? 170 : 210) * (ease ? 0.72 : 1);
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const rem = Math.max(0, (endAt - now) / 1000); setTimeLeft(Math.ceil(rem));
      const ax = Math.abs(axesRef.current[0]) > 0.12 ? axesRef.current[0] : (keysRef.current.r ? 1 : 0) - (keysRef.current.l ? 1 : 0);
      pxRef.current = Math.max(30, Math.min(610, pxRef.current + ax * 390 * dt)); setPx(pxRef.current);
      acc += dt * 1000;
      if (acc >= (ease ? 800 : 620)) {
        acc = 0;
        objsRef.current.push({ id: idRef.current++, x: 36 + Math.random() * 568, y: -15, bad: Math.random() < 0.35 });
      }
      const next: typeof objsRef.current = [];
      for (const o of objsRef.current) {
        const ny = o.y + speed * dt;
        if (Math.abs(ny - 260) < 24 && Math.abs(o.x - pxRef.current) < 34) {
          if (o.bad) { scoreRef.current = Math.max(0, scoreRef.current - 1); soundEngine.playFailSoft(); }
          else { scoreRef.current += 1; soundEngine.playSleighBell(0.08, 0); }
          setScore(scoreRef.current);
          continue;
        }
        if (ny < 310) next.push({ ...o, y: ny });
      }
      objsRef.current = next; setObjs(next);
      if (rem <= 0) {
        setPhase('done'); guardRef.current = false; window.setTimeout(() => { guardRef.current = true; }, 450);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, player.difficulty, ease, axesRef]);

  const bonus = score >= goal ? 3 : score >= Math.max(3, goal - 3) ? 2 : score >= 1 ? 1 : 0;
  useEffect(() => { if (phase === 'done') soundEngine.playMinigameHit(bonus as 0 | 1 | 2 | 3); }, [phase, bonus]);
  useEffect(() => {
    if (!inputSignal) return;
    if (phase === 'ready' && inputSignal.event.confirm) setPhase('playing');
    else if (phase === 'done' && inputSignal.event.confirm && guardRef.current) onComplete(bonus, getBonusLabel(bonus));
    else if (phase === 'playing') {
      if (inputSignal.event.direction === 'left') pxRef.current = Math.max(30, pxRef.current - 48);
      else if (inputSignal.event.direction === 'right') pxRef.current = Math.min(610, pxRef.current + 48);
    }
  }, [inputSignal]);

  return (
    <div className="space-y-4">
      <div className="flex justify-between font-extrabold text-[#163125] tabular-nums">
        <span>Idő: {timeLeft} mp</span>
        <span>Neon csillagok: {score} / {goal}</span>
      </div>
      <div className="relative rounded-3xl overflow-hidden border-[4px] border-[#38BDF8]">
        <svg viewBox="0 0 640 290" className="w-full h-auto block bg-[#0B1228]" onPointerMove={(e) => {
          if (phase !== 'playing') return;
          const r = e.currentTarget.getBoundingClientRect();
          pxRef.current = Math.max(30, Math.min(610, ((e.clientX - r.left) / r.width) * 640));
        }}>
          {objs.map((o) => o.bad ? (
            <circle key={o.id} cx={o.x} cy={o.y} r="13" fill="#F43F5E" stroke="#FECDD3" strokeWidth="3" />
          ) : (
            <circle key={o.id} cx={o.x} cy={o.y} r="13" fill="#FACC15" stroke="#FEF9C3" strokeWidth="3" />
          ))}
          <rect x={px - 28} y="248" width="56" height="22" rx="10" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="3" />
        </svg>
        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#0B1228]/75 flex items-center justify-center">
            <button type="button" onClick={() => setPhase('playing')} className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#0284C7] text-white font-extrabold text-xl px-9 py-3.5">
              <Play className="w-5 h-5 fill-current" /> Futás! (18 mp)
            </button>
          </div>
        )}
      </div>
      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-extrabold text-xl text-[#14532D]">{getBonusLabel(bonus)}</p>
          <button type="button" onClick={() => onComplete(bonus, getBonusLabel(bonus))} className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] text-white font-extrabold px-6 py-2.5">
            {bonus > 0 ? `+${bonus} lépés` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* 6. BALLOON POP — tap/aim rising party balloons */
function BalloonPopGame({ player, inputSignal, onComplete }: Omit<SilvesterMinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const goal = ease ? 7 : 10;
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState(16);
  const [score, setScore] = useState(0);
  const [balloons, setBalloons] = useState<Array<{ id: number; x: number; y: number; gold: boolean; color: string }>>([]);
  const idRef = useRef(1);
  const guardRef = useRef(false);

  useEffect(() => {
    if (phase !== 'playing') return;
    setScore(0);
    setBalloons([
      { id: idRef.current++, x: 20, y: 78, gold: false, color: '#F43F5E' },
      { id: idRef.current++, x: 52, y: 92, gold: true, color: '#FACC15' },
      { id: idRef.current++, x: 78, y: 65, gold: false, color: '#38BDF8' },
    ]);
    const endAt = performance.now() + 16000;
    const iv = window.setInterval(() => {
      const rem = Math.max(0, (endAt - performance.now()) / 1000);
      setTimeLeft(Math.ceil(rem));
      setBalloons((prev) => {
        const moved = prev.map((b) => ({ ...b, y: b.y - 4.2 })).filter((b) => b.y > -10);
        if (moved.length < 5 && Math.random() < 0.45) {
          const isGold = Math.random() < 0.25;
          moved.push({
            id: idRef.current++,
            x: 12 + Math.random() * 76,
            y: 96,
            gold: isGold,
            color: isGold ? '#FACC15' : ['#F43F5E', '#38BDF8', '#A855F7', '#10B981'][Math.floor(Math.random() * 4)],
          });
        }
        return moved;
      });
      if (rem <= 0) {
        window.clearInterval(iv);
        setPhase('done');
        guardRef.current = false;
        window.setTimeout(() => { guardRef.current = true; }, 450);
      }
    }, 110);
    return () => window.clearInterval(iv);
  }, [phase]);

  const bonus = score >= goal ? 3 : score >= Math.max(4, goal - 3) ? 2 : score >= 2 ? 1 : 0;
  useEffect(() => { if (phase === 'done') soundEngine.playMinigameHit(bonus as 0 | 1 | 2 | 3); }, [phase, bonus]);

  const pop = (id: number, isGold: boolean) => {
    if (phase !== 'playing') return;
    soundEngine.playFireworkBoom(0.32);
    setScore((s) => s + (isGold ? 2 : 1));
    setBalloons((prev) => prev.filter((b) => b.id !== id));
  };

  useEffect(() => {
    if (!inputSignal?.event.confirm) return;
    if (phase === 'ready') setPhase('playing');
    else if (phase === 'done' && guardRef.current) onComplete(bonus, getBonusLabel(bonus));
    else if (phase === 'playing' && balloons.length > 0) {
      const target = balloons.find((b) => b.gold) ?? balloons[0];
      pop(target.id, target.gold);
    }
  }, [inputSignal]);

  return (
    <div className="space-y-4">
      <div className="flex justify-between font-extrabold text-[#163125] tabular-nums">
        <span>Idő: {timeLeft} mp</span>
        <span>Pontszám: {score} / {goal}</span>
      </div>
      <div className="relative h-64 rounded-3xl bg-gradient-to-b from-[#1E1B4B] to-[#312E81] border-[4px] border-[#FB923C] overflow-hidden">
        {balloons.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => pop(b.id, b.gold)}
            style={{ left: `${b.x}%`, top: `${b.y}%`, backgroundColor: b.color }}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-14 h-16 rounded-full border-4 border-white shadow-xl cursor-pointer font-black text-white flex items-center justify-center"
          >
            {b.gold ? '+2' : '+1'}
          </button>
        ))}
        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#1E1B4B]/80 flex items-center justify-center">
            <button type="button" onClick={() => setPhase('playing')} className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#EA580C] text-white font-extrabold text-xl px-9 py-3.5">
              <Play className="w-5 h-5 fill-current" /> Indítás (16 mp)
            </button>
          </div>
        )}
      </div>
      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-extrabold text-xl text-[#14532D]">{getBonusLabel(bonus)}</p>
          <button type="button" onClick={() => onComplete(bonus, getBonusLabel(bonus))} className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] text-white font-extrabold px-6 py-2.5">
            {bonus > 0 ? `+${bonus} lépés` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* 7. DJ TURNTABLE — balance needle inside golden bass zone */
function DjTurntableGame({ player, inputSignal, axesRef, onComplete }: Omit<SilvesterMinigameCardProps, 'minigameId'>) {
  const ease = Boolean(player.controllerEase);
  const safeHalf = ease ? 0.24 : 0.17;
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState(14);
  const [pos, setPos] = useState(0.5);
  const [pct, setPct] = useState(100);
  const posRef = useRef(0.5);
  const inRef = useRef(0);
  const totRef = useRef(0);
  const keysRef = useRef({ l: false, r: false });
  const guardRef = useRef(false);

  useEffect(() => {
    const d = (e: KeyboardEvent) => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.l = true; if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.r = true; };
    const u = (e: KeyboardEvent) => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.l = false; if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.r = false; };
    window.addEventListener('keydown', d); window.addEventListener('keyup', u);
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    posRef.current = 0.5; inRef.current = 0; totRef.current = 0;
    const start = performance.now(), endAt = start + 14000;
    let last = start, raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const rem = Math.max(0, (endAt - now) / 1000); setTimeLeft(Math.ceil(rem));
      const drift = Math.sin((now - start) / 720) * (ease ? 0.35 : 0.52);
      const ax = Math.abs(axesRef.current[0]) > 0.12 ? axesRef.current[0] : (keysRef.current.r ? 1 : 0) - (keysRef.current.l ? 1 : 0);
      posRef.current = Math.max(0.04, Math.min(0.96, posRef.current + (drift + ax * 0.92) * dt));
      setPos(posRef.current);
      totRef.current += dt;
      if (Math.abs(posRef.current - 0.5) <= safeHalf) inRef.current += dt;
      setPct(Math.round((inRef.current / Math.max(0.01, totRef.current)) * 100));
      if (rem <= 0) {
        setPhase('done'); guardRef.current = false; window.setTimeout(() => { guardRef.current = true; }, 450);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, ease, safeHalf, axesRef]);

  const bonus = pct >= 80 ? 3 : pct >= 58 ? 2 : pct >= 34 ? 1 : 0;
  useEffect(() => { if (phase === 'done') soundEngine.playMinigameHit(bonus as 0 | 1 | 2 | 3); }, [phase, bonus]);
  useEffect(() => {
    if (!inputSignal?.event.confirm) return;
    if (phase === 'ready') setPhase('playing');
    else if (phase === 'done' && guardRef.current) onComplete(bonus, getBonusLabel(bonus));
  }, [inputSignal]);

  return (
    <div className="space-y-4">
      <div className="flex justify-between font-extrabold text-[#163125] tabular-nums">
        <span>Idő: {timeLeft} mp</span>
        <span>Basszus-sávban: {pct}%</span>
      </div>
      <div className="relative h-28 rounded-3xl bg-[#115E59] border-[4px] border-[#5EEAD4] overflow-hidden">
        <div className="absolute top-0 bottom-0 bg-[#FACC15]/35 border-x-4 border-[#FEF08A]" style={{ left: `${(0.5 - safeHalf) * 100}%`, width: `${safeHalf * 200}%` }} />
        <div className="absolute top-1/2 -translate-y-1/2 -ml-7 w-14 h-14 rounded-full bg-white border-4 border-[#0D9488] flex items-center justify-center shadow-xl font-black text-[#0D9488]" style={{ left: `${pos * 100}%` }}>DJ</div>
        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#115E59]/80 flex items-center justify-center">
            <button type="button" onClick={() => setPhase('playing')} className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#0D9488] text-white font-extrabold text-xl px-9 py-3.5">
              <Play className="w-5 h-5 fill-current" /> Keverés indul!
            </button>
          </div>
        )}
      </div>
      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-extrabold text-xl text-[#14532D]">{getBonusLabel(bonus)}</p>
          <button type="button" onClick={() => onComplete(bonus, getBonusLabel(bonus))} className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] text-white font-extrabold px-6 py-2.5">
            {bonus > 0 ? `+${bonus} lépés` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* 8. SPARKLER CODES — neon billboard memory sequence */
const DIRS: Array<'up' | 'down' | 'left' | 'right'> = ['up', 'down', 'left', 'right'];
const DIR_ARR = { up: '▲', down: '▼', left: '◄', right: '►' };

function SparklerCodesGame({ player, inputSignal, onComplete }: Omit<SilvesterMinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const len = Math.max(3, (player.difficulty === 'junior' ? 4 : player.difficulty === 'normal' ? 5 : 6) - (ease ? 1 : 0));
  const [phase, setPhase] = useState<'ready' | 'showing' | 'input' | 'done'>('ready');
  const [seq, setSeq] = useState<Array<'up' | 'down' | 'left' | 'right'>>([]);
  const [lit, setLit] = useState<string | null>(null);
  const [inpIdx, setInpIdx] = useState(0);
  const [correct, setCorrect] = useState(0);
  const guardRef = useRef(false);

  const startShow = () => {
    const s = Array.from({ length: len }).map(() => DIRS[Math.floor(Math.random() * 4)]);
    setSeq(s);
    setInpIdx(0);
    setCorrect(0);
    setPhase('showing');
    s.forEach((d, i) => {
      window.setTimeout(() => { setLit(d); soundEngine.playSleighBell(0.06, 0); }, 300 + i * 620);
      window.setTimeout(() => setLit(null), 650 + i * 620);
    });
    window.setTimeout(() => setPhase('input'), 400 + s.length * 620);
  };

  const bonus = correct >= len ? 3 : correct >= len - 1 ? 2 : correct >= 2 ? 1 : 0;

  const guess = (d: 'up' | 'down' | 'left' | 'right') => {
    if (phase !== 'input') return;
    setLit(d);
    window.setTimeout(() => setLit(null), 180);
    if (d === seq[inpIdx]) {
      soundEngine.playSleighBell(0.08, 0);
      const nc = correct + 1;
      setCorrect(nc);
      if (inpIdx + 1 >= seq.length) {
        setPhase('done'); soundEngine.playMinigameHit(3); guardRef.current = false; window.setTimeout(() => { guardRef.current = true; }, 450);
      } else {
        setInpIdx(inpIdx + 1);
      }
    } else {
      soundEngine.playFailSoft();
      setPhase('done'); guardRef.current = false; window.setTimeout(() => { guardRef.current = true; }, 450);
    }
  };

  useEffect(() => {
    if (!inputSignal) return;
    if (phase === 'ready' && inputSignal.event.confirm) startShow();
    else if (phase === 'done' && inputSignal.event.confirm && guardRef.current) onComplete(bonus, getBonusLabel(bonus));
    else if (phase === 'input' && inputSignal.event.direction) guess(inputSignal.event.direction);
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); startShow(); return; }
      if (phase === 'done' && (e.code === 'Space' || e.code === 'Enter') && guardRef.current) { e.preventDefault(); onComplete(bonus, getBonusLabel(bonus)); return; }
      if (phase !== 'input') return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') guess('up');
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') guess('down');
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') guess('left');
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') guess('right');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-between font-extrabold text-[#163125] tabular-nums">
        <span>{phase === 'showing' ? 'Figyeld a sorrendet!' : phase === 'input' ? `Add meg: ${inpIdx} / ${len}` : `Eltalált: ${correct} / ${len}`}</span>
      </div>
      <div className="rounded-3xl bg-[#2E1065] border-[4px] border-[#C084FC] p-6 flex flex-col items-center gap-4">
        <div className="grid grid-cols-3 gap-2.5 w-60">
          <div />
          <button type="button" onClick={() => guess('up')} className={`h-14 rounded-2xl border-2 font-black text-2xl cursor-pointer ${lit === 'up' ? 'bg-[#FACC15] text-[#451A03] border-white shadow-[0_0_24px_#FACC15]' : 'bg-white/15 text-white border-white/30'}`}>{DIR_ARR.up}</button>
          <div />
          <button type="button" onClick={() => guess('left')} className={`h-14 rounded-2xl border-2 font-black text-2xl cursor-pointer ${lit === 'left' ? 'bg-[#38BDF8] text-[#082F49] border-white shadow-[0_0_24px_#38BDF8]' : 'bg-white/15 text-white border-white/30'}`}>{DIR_ARR.left}</button>
          <button type="button" onClick={() => guess('down')} className={`h-14 rounded-2xl border-2 font-black text-2xl cursor-pointer ${lit === 'down' ? 'bg-[#E879F9] text-[#4A044E] border-white shadow-[0_0_24px_#E879F9]' : 'bg-white/15 text-white border-white/30'}`}>{DIR_ARR.down}</button>
          <button type="button" onClick={() => guess('right')} className={`h-14 rounded-2xl border-2 font-black text-2xl cursor-pointer ${lit === 'right' ? 'bg-[#4ADE80] text-[#052E16] border-white shadow-[0_0_24px_#4ADE80]' : 'bg-white/15 text-white border-white/30'}`}>{DIR_ARR.right}</button>
        </div>
        {phase === 'ready' && (
          <button type="button" onClick={startShow} className="focus-ring gamepad-focused cursor-pointer rounded-2xl bg-[#9333EA] text-white font-extrabold text-xl px-8 py-3">
            Sorrend indítása ({len} jel)
          </button>
        )}
      </div>
      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-extrabold text-xl text-[#14532D]">{getBonusLabel(bonus)}</p>
          <button type="button" onClick={() => onComplete(bonus, getBonusLabel(bonus))} className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] text-white font-extrabold px-6 py-2.5">
            {bonus > 0 ? `+${bonus} lépés` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* 9. MIDNIGHT SPRINT — mash to ignite the giant firework fuse */
function MidnightSprintGame({ player, inputSignal, onComplete }: Omit<SilvesterMinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const goal = Math.max(14, Math.round((player.difficulty === 'junior' ? 26 : player.difficulty === 'normal' ? 35 : 45) * (ease ? 0.75 : 1)));
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState(12);
  const [taps, setTaps] = useState(0);
  const tapsRef = useRef(0);
  const guardRef = useRef(false);

  useEffect(() => {
    if (phase !== 'playing') return;
    tapsRef.current = 0; setTaps(0);
    const endAt = performance.now() + 12000;
    const iv = window.setInterval(() => {
      const rem = Math.max(0, (endAt - performance.now()) / 1000); setTimeLeft(Math.ceil(rem));
      if (rem <= 0) { window.clearInterval(iv); setPhase('done'); guardRef.current = false; window.setTimeout(() => { guardRef.current = true; }, 500); }
    }, 80);
    return () => window.clearInterval(iv);
  }, [phase]);

  const bonus = taps >= goal ? 3 : taps >= Math.round(goal * 0.72) ? 2 : taps >= Math.round(goal * 0.42) ? 1 : 0;
  useEffect(() => { if (phase === 'done') soundEngine.playMinigameHit(bonus as 0 | 1 | 2 | 3); }, [phase, bonus]);

  const tap = () => {
    if (phase !== 'playing') return;
    tapsRef.current += 1; setTaps(tapsRef.current);
    if (tapsRef.current % 5 === 0) soundEngine.playSleighBell(0.06, 0); else soundEngine.playUiNav();
  };

  useEffect(() => {
    if (!inputSignal?.event.confirm) return;
    if (phase === 'ready') setPhase('playing');
    else if (phase === 'playing') tap();
    else if (phase === 'done' && guardRef.current) onComplete(bonus, getBonusLabel(bonus));
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.code !== 'Space' && e.code !== 'Enter')) return;
      e.preventDefault();
      if (phase === 'ready') setPhase('playing');
      else if (phase === 'playing') tap();
      else if (phase === 'done' && guardRef.current) onComplete(bonus, getBonusLabel(bonus));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const pct = Math.min(100, Math.round((taps / goal) * 100));
  return (
    <div className="space-y-4">
      <div className="flex justify-between font-extrabold text-[#163125] tabular-nums">
        <span>Idő: {timeLeft} mp</span>
        <span>Gyújtózsinór: {taps} / {goal}</span>
      </div>
      <div className="rounded-3xl bg-gradient-to-b from-[#7F1D1D] to-[#450A0A] border-[4px] border-[#FACC15] p-6 space-y-5">
        <div className="h-10 rounded-2xl bg-black/40 border-2 border-white/25 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-[#F59E0B] via-[#FACC15] to-[#FEF08A] transition-all duration-75" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex justify-center">
          <button type="button" onClick={() => (phase === 'ready' ? setPhase('playing') : tap())} disabled={phase === 'done'} className="focus-ring gamepad-focused cursor-pointer rounded-3xl bg-[#FACC15] hover:bg-[#EAB308] text-[#451A03] font-black text-2xl px-12 py-4 shadow-xl">
            {phase === 'ready' ? 'Indítás (12 mp)' : phase === 'done' ? 'BUMM!' : 'GYÚJTSD! (A / SZÓKÖZ)'}
          </button>
        </div>
      </div>
      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-extrabold text-xl text-[#14532D]">{getBonusLabel(bonus)}</p>
          <button type="button" onClick={() => onComplete(bonus, getBonusLabel(bonus))} className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] text-white font-extrabold px-6 py-2.5">
            {bonus > 0 ? `+${bonus} lépés` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* 10. ROOFTOP COMPASS — rapid neon arrows */
function RooftopCompassGame({ player, inputSignal, onComplete }: Omit<SilvesterMinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const total = ease ? 7 : 9;
  const limitMs = Math.round((player.difficulty === 'junior' ? 2300 : player.difficulty === 'normal' ? 1750 : 1250) * (ease ? 1.38 : 1));
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [roundIdx, setRoundIdx] = useState(0);
  const [dir, setDir] = useState<'up' | 'down' | 'left' | 'right'>('up');
  const [hits, setHits] = useState(0);
  const [ratio, setRatio] = useState(1);
  const hitsRef = useRef(0);
  const guardRef = useRef(false);
  const lockedRef = useRef(false);

  const next = (ok: boolean) => {
    if (lockedRef.current) return;
    lockedRef.current = true;
    if (ok) { hitsRef.current += 1; setHits(hitsRef.current); soundEngine.playSleighBell(0.08, 0); }
    else soundEngine.playFailSoft();
    window.setTimeout(() => {
      if (roundIdx + 1 >= total) {
        setPhase('done'); guardRef.current = false; window.setTimeout(() => { guardRef.current = true; }, 450);
      } else {
        setRoundIdx((r) => r + 1);
        setDir(DIRS[Math.floor(Math.random() * 4)]);
        lockedRef.current = false;
      }
    }, 170);
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const s = performance.now(); let raf = 0;
    const tick = (now: number) => {
      const rem = Math.max(0, 1 - (now - s) / limitMs);
      setRatio(rem);
      if (rem <= 0) { next(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, roundIdx, limitMs]);

  const acc = hits / total;
  const bonus = acc >= 0.8 ? 3 : acc >= 0.55 ? 2 : acc >= 0.3 ? 1 : 0;
  useEffect(() => { if (phase === 'done') soundEngine.playMinigameHit(bonus as 0 | 1 | 2 | 3); }, [phase, bonus]);
  useEffect(() => {
    if (!inputSignal) return;
    if (phase === 'ready' && inputSignal.event.confirm) { setPhase('playing'); hitsRef.current = 0; setHits(0); setRoundIdx(0); lockedRef.current = false; return; }
    if (phase === 'done' && inputSignal.event.confirm && guardRef.current) { onComplete(bonus, getBonusLabel(bonus)); return; }
    if (phase === 'playing' && inputSignal.event.direction) next(inputSignal.event.direction === dir);
  }, [inputSignal]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); setPhase('playing'); hitsRef.current = 0; setHits(0); setRoundIdx(0); lockedRef.current = false; return; }
      if (phase === 'done' && (e.code === 'Space' || e.code === 'Enter') && guardRef.current) { e.preventDefault(); onComplete(bonus, getBonusLabel(bonus)); return; }
      if (phase !== 'playing') return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') next('up' === dir);
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') next('down' === dir);
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') next('left' === dir);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') next('right' === dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-between font-extrabold text-[#163125] tabular-nums">
        <span>Jelzés: {Math.min(total, roundIdx + 1)} / {total}</span>
        <span>Helyes: {hits}</span>
      </div>
      <div className="relative rounded-3xl bg-[#1E1B4B] border-[4px] border-[#818CF8] p-6 space-y-4 flex flex-col items-center">
        <div className="w-full h-3 rounded-full bg-white/15 overflow-hidden">
          <div className="h-full bg-[#FDE047]" style={{ width: `${ratio * 100}%` }} />
        </div>
        <div className="w-28 h-28 rounded-full bg-[#FEF3C7] border-4 border-[#FACC15] flex items-center justify-center text-5xl font-black text-[#312E81]">
          {DIR_ARR[dir]}
        </div>
        {phase === 'ready' && (
          <button type="button" onClick={() => { setPhase('playing'); hitsRef.current = 0; setHits(0); setRoundIdx(0); lockedRef.current = false; }} className="focus-ring gamepad-focused cursor-pointer rounded-2xl bg-[#4F46E5] text-white font-extrabold text-xl px-9 py-3.5">
            Indítás ({total} jel)
          </button>
        )}
      </div>
      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex items-center justify-between gap-4">
          <p className="font-extrabold text-xl text-[#14532D]">{getBonusLabel(bonus)}</p>
          <button type="button" onClick={() => onComplete(bonus, getBonusLabel(bonus))} className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] text-white font-extrabold px-6 py-2.5">
            {bonus > 0 ? `+${bonus} lépés` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

export function SilvesterMinigameCard({
  player,
  minigameId,
  inputSignal,
  axesRef,
  onComplete,
}: SilvesterMinigameCardProps) {
  const meta = META[minigameId];
  const Icon = meta.icon;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 border-b border-[#E5DAC2] pb-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-sm shrink-0" style={{ backgroundColor: meta.accent }}>
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate" style={{ color: meta.accent }}>
              Szilveszteri minijáték · {DIFFICULTY_META[player.difficulty].label} nehézség
              {player.controllerEase ? ' · Könnyítés aktív' : ''}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E241E] leading-tight truncate">{meta.title}</h2>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <PawnIcon theme={player.colorTheme} size={28} />
          <span className="font-extrabold text-sm sm:text-base text-[#1E241E] hidden sm:inline">{player.name}</span>
        </div>
      </div>

      <p className="text-sm sm:text-base font-semibold text-[#4A3D30] leading-snug">{meta.subtitle}</p>

      {minigameId === 'countdown_stop' && <CountdownStopGame player={player} inputSignal={inputSignal} onComplete={onComplete} />}
      {minigameId === 'champagne_pop' && <ChampagnePopGame player={player} inputSignal={inputSignal} onComplete={onComplete} />}
      {minigameId === 'confetti_sweep' && <ConfettiSweepGame player={player} inputSignal={inputSignal} onComplete={onComplete} />}
      {minigameId === 'disco_beat' && <DiscoBeatGame player={player} inputSignal={inputSignal} onComplete={onComplete} />}
      {minigameId === 'neon_dodge' && <NeonDodgeGame player={player} inputSignal={inputSignal} axesRef={axesRef} onComplete={onComplete} />}
      {minigameId === 'balloon_pop' && <BalloonPopGame player={player} inputSignal={inputSignal} onComplete={onComplete} />}
      {minigameId === 'dj_turntable' && <DjTurntableGame player={player} inputSignal={inputSignal} axesRef={axesRef} onComplete={onComplete} />}
      {minigameId === 'sparkler_codes' && <SparklerCodesGame player={player} inputSignal={inputSignal} onComplete={onComplete} />}
      {minigameId === 'midnight_sprint' && <MidnightSprintGame player={player} inputSignal={inputSignal} onComplete={onComplete} />}
      {minigameId === 'rooftop_compass' && <RooftopCompassGame player={player} inputSignal={inputSignal} onComplete={onComplete} />}
      {minigameId === 'firework_match' && <FireworkMatchGame player={player} inputSignal={inputSignal} onComplete={onComplete} />}
      {minigameId === 'odd_symbol' && <OddSymbolGame player={player} inputSignal={inputSignal} onComplete={onComplete} />}
    </div>
  );
}
