import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Compass,
  Crosshair,
  Flame,
  Gamepad2,
  Gift,
  Music2,
  Play,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { DIFFICULTY_META } from '../data/content';
import type { ChristmasMinigameId, GamepadInputEvent, Player } from '../types/game';
import { GiftMemoryGame, SnowflakeMathGame } from './ExtraMinigames';
import { PawnIcon } from './PawnIcon';

interface MinigameCardProps {
  player: Player;
  minigameId: ChristmasMinigameId;
  inputSignal: { seq: number; event: GamepadInputEvent } | null;
  axesRef: React.MutableRefObject<[number, number]>;
  onComplete: (bonusSteps: number, label: string) => void;
}

const MINIGAME_META: Record<
  ChristmasMinigameId,
  { title: string; subtitle: string; controls: string; icon: typeof Gamepad2; accent: string }
> = {
  precision: {
    title: 'Precíziós megállítás',
    subtitle: 'Állítsd meg a fénylő mutatót a zöld célzónában — 3 próbálkozás!',
    controls: 'Kontroller A / Szóköz / Kattintás',
    icon: Crosshair,
    accent: '#0D9488',
  },
  reaction: {
    title: 'Villámreflex',
    subtitle: 'Amint zöldre vált a téli lámpa, csapj le rá villámgyorsan — 3 kör!',
    controls: 'Kontroller A / Szóköz / Kattintás',
    icon: Zap,
    accent: '#EA580C',
  },
  dodger: {
    title: 'Csillaggyűjtő expedíció',
    subtitle: 'Gyűjtsd az arany csillagokat és kerüld el a guruló hógolyókat 20 mp alatt!',
    controls: 'Bal kar / D-pad / Nyilak / Egér',
    icon: Sparkles,
    accent: '#2563EB',
  },
  memory_seq: {
    title: 'Fényjáték-emlékezet',
    subtitle: 'Figyeld, milyen sorrendben villannak fel a karácsonyi lámpások, és ismételd el!',
    controls: 'D-pad (▲ ▼ ◄ ►) / Nyilak / Kattintás',
    icon: Bell,
    accent: '#B91C1C',
  },
  rhythm_tap: {
    title: 'Ritmus-csengő',
    subtitle: 'Üsd le a hulló szán-csengőket pontosan akkor, amikor az arany sávhoz érnek!',
    controls: '◄ Bal · ▼ Le / A · ► Jobb',
    icon: Music2,
    accent: '#7E22CE',
  },
  balance: {
    title: 'Hógolyó-egyensúly',
    subtitle: 'Tartsd a fénylő hógolyót az arany zónában a téli széllökések ellen 15 mp-ig!',
    controls: 'Bal kar / D-pad ◄ ► / Nyilak',
    icon: Compass,
    accent: '#0F766E',
  },
  target_shoot: {
    title: 'Hógolyó-célbalövés',
    subtitle: 'Válaszd ki a felvillanó célpontot a 3×3 téli rácson, és dobd el a hógolyót!',
    controls: 'D-pad / Nyilak + A / Szóköz / Kattintás',
    icon: Target,
    accent: '#0284C7',
  },
  catch_gifts: {
    title: 'Ajándék-elkapó szán',
    subtitle: 'Kapd el a hulló ajándékdobozokat, és kerüld el a csillogó jégcsapokat!',
    controls: 'Bal kar / D-pad ◄ ► / Nyilak / Egér',
    icon: Gift,
    accent: '#C2410C',
  },
  mash_race: {
    title: 'Szán-sprint',
    subtitle: 'Nyomd gyorsan a gombot 12 mp-ig, hogy a Mikulás-szán felérjen a hegycsúcsra!',
    controls: 'Gyorsan: A / Szóköz / Enter / Koppintás',
    icon: Flame,
    accent: '#BE123C',
  },
  compass_match: {
    title: 'Északi iránytű',
    subtitle: 'Kövesd a felvillanó téli irányokat, mielőtt lejár a fénylő gyűrű ideje!',
    controls: 'D-pad (▲ ▼ ◄ ►) / Nyilak / Kattintás',
    icon: Compass,
    accent: '#4338CA',
  },
  gift_memory: {
    title: 'Ajándék-párkereső',
    subtitle: 'Találd meg mind a 4 karácsonyi párt minél kevesebb lépésből!',
    controls: '',
    icon: Gift,
    accent: '#15803D',
  },
  snowflake_math: {
    title: 'Hópehely-villámMatek',
    subtitle: 'Oldj meg 3 gyors téli fejszámolási feladványt az idő lejárta előtt!',
    controls: '',
    icon: Sparkles,
    accent: '#0284C7',
  },
};

function getBonusLabel(steps: number): string {
  if (steps >= 3) return 'Kiváló! +3 bónuszlépés!';
  if (steps === 2) return 'Nagyszerű! +2 bónuszlépés!';
  if (steps === 1) return 'Szép volt! +1 bónuszlépés!';
  return 'Ez most nem sikerült (+0 bónuszlépés).';
}

/* ---------------- 1. PRECISION STOP ---------------- */
function PrecisionGame({
  player,
  inputSignal,
  onComplete,
}: Omit<MinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const baseCfg =
    player.difficulty === 'junior'
      ? { speed: 0.72, perfect: 0.085, good: 0.165, ok: 0.255 }
      : player.difficulty === 'normal'
        ? { speed: 1.05, perfect: 0.058, good: 0.12, ok: 0.195 }
        : { speed: 1.42, perfect: 0.038, good: 0.082, ok: 0.14 };
  const cfg = ease
    ? {
        speed: baseCfg.speed * 0.72,
        perfect: Math.min(0.14, baseCfg.perfect * 1.45),
        good: Math.min(0.24, baseCfg.good * 1.4),
        ok: Math.min(0.35, baseCfg.ok * 1.35),
      }
    : baseCfg;

  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  const [needlePos, setNeedlePos] = useState(0);
  const [targetCenter, setTargetCenter] = useState(0.5);
  const [roundFeedback, setRoundFeedback] = useState<{ text: string; pts: number } | null>(null);
  const [finished, setFinished] = useState(false);

  const posRef = useRef(0);
  const dirRef = useRef(1);
  const pausedRef = useRef(false);
  const advanceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!started || finished) return;
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!pausedRef.current) {
        let next = posRef.current + dirRef.current * cfg.speed * dt;
        if (next >= 1) {
          next = 1;
          dirRef.current = -1;
        } else if (next <= 0) {
          next = 0;
          dirRef.current = 1;
        }
        posRef.current = next;
        setNeedlePos(next);
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [started, finished, cfg.speed]);

  const stopNeedle = () => {
    if (!started) {
      soundEngine.playUiNav();
      setStarted(true);
      setTargetCenter(0.28 + Math.random() * 0.44);
      return;
    }
    if (finished || pausedRef.current) return;

    pausedRef.current = true;
    const dist = Math.abs(posRef.current - targetCenter);
    let pts: 0 | 1 | 2 | 3 = 0;
    let text = 'Mellé! (0 pont)';
    if (dist <= cfg.perfect) {
      pts = 3;
      text = 'Telitalálat! (3 pont)';
    } else if (dist <= cfg.good) {
      pts = 2;
      text = 'Jó találat! (2 pont)';
    } else if (dist <= cfg.ok) {
      pts = 1;
      text = 'Majdnem! (1 pont)';
    }

    soundEngine.playMinigameHit(pts);
    setRoundFeedback({ text, pts });
    const updated = [...scores, pts];
    setScores(updated);

    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = window.setTimeout(() => {
      if (updated.length >= 3) {
        setFinished(true);
      } else {
        setRound((r) => r + 1);
        setTargetCenter(0.22 + Math.random() * 0.56);
        setRoundFeedback(null);
        pausedRef.current = false;
      }
    }, 650);
  };

  const totalScore = scores.reduce((a, b) => a + b, 0);
  const bonusSteps = totalScore >= 8 ? 3 : totalScore >= 5 ? 2 : totalScore >= 2 ? 1 : 0;

  const finishGame = () => onComplete(bonusSteps, getBonusLabel(bonusSteps));

  useEffect(() => {
    if (!inputSignal?.event.confirm) return;
    if (finished) finishGame();
    else stopNeedle();
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (finished) finishGame();
        else stopNeedle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const leftOk = Math.max(0, (targetCenter - cfg.ok) * 100);
  const widthOk = Math.min(100 - leftOk, cfg.ok * 200);
  const leftGood = Math.max(0, (targetCenter - cfg.good) * 100);
  const widthGood = Math.min(100 - leftGood, cfg.good * 200);
  const leftPerf = Math.max(0, (targetCenter - cfg.perfect) * 100);
  const widthPerf = Math.min(100 - leftPerf, cfg.perfect * 200);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between text-base sm:text-lg font-extrabold text-[#163125] tabular-nums">
        <div className="flex items-center gap-2">
          <span>Kör:</span>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-black border-2 transition-all ${
                i < scores.length
                  ? scores[i] >= 2
                    ? 'bg-[#16A34A] border-[#14532D] text-white'
                    : scores[i] === 1
                      ? 'bg-[#F59E0B] border-[#92400E] text-white'
                      : 'bg-[#DC2626] border-[#7F1D1D] text-white'
                  : i === round
                    ? 'bg-[#FEF3C7] border-[#D97706] text-[#92400E] scale-110'
                    : 'bg-[#EFE5CD] border-[#CBBBA0] text-[#7A6B58]'
              }`}
            >
              {i < scores.length ? scores[i] : i + 1}
            </span>
          ))}
        </div>
        <span>Összpont: {totalScore} / 9</span>
      </div>

      {/* Upgraded luminous gauge */}
      <div className="relative h-24 rounded-3xl bg-gradient-to-b from-[#163125] to-[#0F231A] border-[4px] border-[#1F4A36] overflow-hidden shadow-[inset_0_4px_14px_rgba(0,0,0,0.5)]">
        <div
          className="absolute top-0 bottom-0 bg-[#FACC15]/85"
          style={{ left: `${leftOk}%`, width: `${widthOk}%` }}
        />
        <div
          className="absolute top-0 bottom-0 bg-[#2DD4BF]/90"
          style={{ left: `${leftGood}%`, width: `${widthGood}%` }}
        />
        <div
          className="absolute top-0 bottom-0 bg-[#22C55E] shadow-[0_0_24px_rgba(34,197,94,0.85)]"
          style={{ left: `${leftPerf}%`, width: `${widthPerf}%` }}
        />
        {/* Crisp center diamond marker */}
        <div
          className="absolute top-1/2 -translate-y-1/2 -ml-2 w-4 h-4 rotate-45 bg-[#FEF08A] border-2 border-[#78350F] shadow"
          style={{ left: `${targetCenter * 100}%` }}
        />
        {/* Moving glowing needle */}
        <div
          className="absolute top-0 bottom-0 w-3 -ml-[6px] bg-white rounded-full shadow-[0_0_16px_rgba(255,255,255,0.95),0_0_0_2px_#0F172A]"
          style={{ left: `${needlePos * 100}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-5 text-sm font-bold text-[#45382B]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-4 rounded-md bg-[#22C55E] border border-[#14532D] inline-block" /> Telitalálat (3 p)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-4 rounded-md bg-[#2DD4BF] border border-[#0F766E] inline-block" /> Jó (2 p)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-4 rounded-md bg-[#FACC15] border border-[#A16207] inline-block" /> Majdnem (1 p)
        </span>
      </div>

      {roundFeedback && !finished && (
        <p
          className={`text-center text-2xl sm:text-3xl font-extrabold animate-toast-pop ${
            roundFeedback.pts >= 2
              ? 'text-[#15803D]'
              : roundFeedback.pts === 1
                ? 'text-[#B45309]'
                : 'text-[#B91C1C]'
          }`}
        >
          {roundFeedback.text}
        </p>
      )}

      {!finished ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={stopNeedle}
            className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2.5 rounded-2xl bg-[#0D9488] hover:bg-[#0F766E] active:scale-[0.97] text-white font-extrabold text-xl px-11 py-4 shadow-lg transition-all"
          >
            {started ? 'MEGÁLLÍT!' : (
              <>
                <Play className="w-5 h-5 fill-current" />
                Indítás
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-[#14532D]">
            <p className="font-extrabold text-xl sm:text-2xl">{getBonusLabel(bonusSteps)}</p>
            <p className="text-sm font-semibold tabular-nums">
              Eredményed: {scores.join(' + ')} = {totalScore} / 9 pont
            </p>
          </div>
          <button
            type="button"
            onClick={finishGame}
            className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] hover:bg-[#1F4A36] text-white font-extrabold text-lg px-7 py-3 whitespace-nowrap"
          >
            {bonusSteps > 0 ? `Bónuszlépés (+${bonusSteps})` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 2. REACTION REFLEX ---------------- */
function ReactionGame({
  player,
  inputSignal,
  onComplete,
}: Omit<MinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const baseThresholds =
    player.difficulty === 'junior'
      ? { gold: 460, silver: 640, bronze: 880 }
      : player.difficulty === 'normal'
        ? { gold: 340, silver: 490, bronze: 690 }
        : { gold: 260, silver: 370, bronze: 510 };
  const thresholds = ease
    ? {
        gold: baseThresholds.gold + 160,
        silver: baseThresholds.silver + 210,
        bronze: baseThresholds.bronze + 260,
      }
    : baseThresholds;

  const [state, setState] = useState<'intro' | 'waiting' | 'go' | 'result' | 'too_early' | 'done'>('intro');
  const [roundTimes, setRoundTimes] = useState<number[]>([]);
  const [lastMs, setLastMs] = useState<number | null>(null);
  const goTimeRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const startRound = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setState('waiting');
    const delay = 1400 + Math.random() * 2400;
    timerRef.current = window.setTimeout(() => {
      goTimeRef.current = performance.now();
      soundEngine.playUiNav();
      setState('go');
    }, delay);
  };

  const handleAction = () => {
    if (state === 'intro') {
      startRound();
    } else if (state === 'waiting') {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      soundEngine.playFailSoft();
      setState('too_early');
      timerRef.current = window.setTimeout(() => startRound(), 950);
    } else if (state === 'go') {
      const elapsed = Math.round(performance.now() - goTimeRef.current);
      setLastMs(elapsed);
      const updated = [...roundTimes, elapsed];
      setRoundTimes(updated);
      soundEngine.playMinigameHit(
        elapsed <= thresholds.gold ? 3 : elapsed <= thresholds.silver ? 2 : elapsed <= thresholds.bronze ? 1 : 0
      );
      if (updated.length >= 3) {
        setState('done');
      } else {
        setState('result');
        timerRef.current = window.setTimeout(() => startRound(), 950);
      }
    }
  };

  const avgMs =
    roundTimes.length > 0 ? Math.round(roundTimes.reduce((a, b) => a + b, 0) / roundTimes.length) : 999;
  const bonusSteps =
    avgMs <= thresholds.gold ? 3 : avgMs <= thresholds.silver ? 2 : avgMs <= thresholds.bronze ? 1 : 0;

  const finishGame = () => onComplete(bonusSteps, getBonusLabel(bonusSteps));

  useEffect(() => {
    if (!inputSignal?.event.confirm) return;
    if (state === 'done') finishGame();
    else handleAction();
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (state === 'done') finishGame();
        else handleAction();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const panelStyle =
    state === 'go'
      ? 'bg-gradient-to-br from-[#22C55E] to-[#15803D] border-[#14532D] text-white shadow-[0_0_40px_rgba(34,197,94,0.55)] scale-[1.01]'
      : state === 'waiting'
        ? 'bg-gradient-to-br from-[#FBBF24] to-[#D97706] border-[#92400E] text-[#451A03]'
        : state === 'too_early'
          ? 'bg-gradient-to-br from-[#EF4444] to-[#B91C1C] border-[#7F1D1D] text-white'
          : 'bg-gradient-to-br from-[#163125] to-[#1E4032] border-[#1F4A36] text-[#FFFBF2]';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-base font-extrabold text-[#163125] tabular-nums">
        <span>Mérés: {Math.min(3, roundTimes.length + (state === 'done' ? 0 : 1))} / 3</span>
        <span>
          Cél: ≤ {thresholds.gold} ms (+3) · ≤ {thresholds.silver} ms (+2)
        </span>
      </div>

      <button
        type="button"
        onClick={state === 'done' ? finishGame : handleAction}
        className={`focus-ring gamepad-focused cursor-pointer w-full h-48 sm:h-56 rounded-3xl border-[4px] flex flex-col items-center justify-center gap-2 transition-all ${panelStyle}`}
      >
        {state === 'intro' && (
          <>
            <div className="w-16 h-16 rounded-full bg-[#F59E0B]/25 border-2 border-[#FCD34D] flex items-center justify-center">
              <Zap className="w-9 h-9 text-[#FDE68A]" />
            </div>
            <span className="font-display text-2xl sm:text-3xl font-bold px-4">
              Indítás!
            </span>
          </>
        )}
        {state === 'waiting' && (
          <>
            <span className="font-display text-4xl sm:text-5xl font-bold">Várj… még ne!</span>
            <span className="text-lg font-bold opacity-85">Figyeld, mikor villan zöldre!</span>
          </>
        )}
        {state === 'go' && (
          <span className="font-display text-6xl font-black tracking-wider animate-pulse">MOST!</span>
        )}
        {state === 'too_early' && (
          <span className="font-display text-3xl sm:text-4xl font-bold">Túl korai! Újra próbáljuk…</span>
        )}
        {state === 'result' && (
          <span className="font-display text-5xl font-bold tabular-nums text-[#FDE68A]">{lastMs} ms!</span>
        )}
        {state === 'done' && (
          <>
            <span className="font-display text-4xl sm:text-5xl font-bold tabular-nums text-[#FDE68A]">
              Átlag: {avgMs} ms
            </span>
            <span className="text-xl font-extrabold text-[#BBF7D0]">{getBonusLabel(bonusSteps)}</span>
          </>
        )}
      </button>

      {roundTimes.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-3 text-sm sm:text-base font-bold tabular-nums">
          {roundTimes.map((t, i) => (
            <span
              key={i}
              className="px-4 py-1.5 rounded-xl bg-[#F7F0DC] border border-[#D7C9AB] text-[#163125]"
            >
              {i + 1}.: {t} ms
            </span>
          ))}
        </div>
      )}

      {state === 'done' && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={finishGame}
            className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] hover:bg-[#1F4A36] text-white font-extrabold text-lg px-9 py-3"
          >
            {bonusSteps > 0 ? `Bónuszlépés (+${bonusSteps})` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 3. WINTER STAR COLLECTOR / DODGER ---------------- */
interface ArenaEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'star' | 'snowball';
  r: number;
}

const ARENA_W = 640;
const ARENA_H = 300;
const GAME_DURATION = 20;

function DodgerGame({
  player,
  inputSignal,
  axesRef,
  onComplete,
}: Omit<MinigameCardProps, 'minigameId'>) {
  const ease = Boolean(player.controllerEase);
  const baseCfg =
    player.difficulty === 'junior'
      ? { rockSpeed: 105, spawnMs: 1120, goldCoins: 5, silverCoins: 3 }
      : player.difficulty === 'normal'
        ? { rockSpeed: 148, spawnMs: 830, goldCoins: 7, silverCoins: 4 }
        : { rockSpeed: 195, spawnMs: 640, goldCoins: 9, silverCoins: 6 };
  const cfg = ease
    ? {
        rockSpeed: Math.round(baseCfg.rockSpeed * 0.7),
        spawnMs: Math.round(baseCfg.spawnMs * 1.35),
        goldCoins: Math.max(3, baseCfg.goldCoins - 2),
        silverCoins: Math.max(2, baseCfg.silverCoins - 1),
        playerSpeed: 335,
      }
    : { ...baseCfg, playerSpeed: 280 };

  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [collected, setCollected] = useState(0);
  const [hits, setHits] = useState(0);
  const [hitFlash, setHitFlash] = useState(false);
  const [renderPos, setRenderPos] = useState({ x: ARENA_W / 2, y: ARENA_H / 2 });
  const [entities, setEntities] = useState<ArenaEntity[]>([]);

  const keysRef = useRef<Set<string>>(new Set());
  const playerPosRef = useRef({ x: ARENA_W / 2, y: ARENA_H / 2 });
  const entRef = useRef<ArenaEntity[]>([]);
  const idRef = useRef(1);
  const hitFlashRef = useRef(0);

  useEffect(() => {
    const down = (e: KeyboardEvent) => keysRef.current.add(e.code);
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    const blur = () => keysRef.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let spawnAcc = 0;
    let coinAcc = 0;
    let localCoins = 0;
    let localHits = 0;

    entRef.current = [
      { id: idRef.current++, x: 140, y: 110, vx: 0, vy: 0, kind: 'star', r: 16 },
      { id: idRef.current++, x: 500, y: 190, vx: 0, vy: 0, kind: 'star', r: 16 },
    ];

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;
      spawnAcc += dt * 1000;
      coinAcc += dt * 1000;

      if (elapsed >= GAME_DURATION) {
        setTimeLeft(0);
        setCollected(localCoins);
        setHits(localHits);
        setPhase('done');
        const net = Math.max(0, localCoins - localHits);
        soundEngine.playMinigameHit(
          net >= cfg.goldCoins ? 3 : net >= cfg.silverCoins ? 2 : net >= 1 ? 1 : 0
        );
        return;
      }

      let mx = axesRef.current[0];
      let my = axesRef.current[1];
      if (keysRef.current.has('ArrowLeft') || keysRef.current.has('KeyA')) mx -= 1;
      if (keysRef.current.has('ArrowRight') || keysRef.current.has('KeyD')) mx += 1;
      if (keysRef.current.has('ArrowUp') || keysRef.current.has('KeyW')) my -= 1;
      if (keysRef.current.has('ArrowDown') || keysRef.current.has('KeyS')) my += 1;

      const len = Math.hypot(mx, my);
      if (len > 1) {
        mx /= len;
        my /= len;
      }

      const speed = cfg.playerSpeed;
      playerPosRef.current.x = Math.max(24, Math.min(ARENA_W - 24, playerPosRef.current.x + mx * speed * dt));
      playerPosRef.current.y = Math.max(24, Math.min(ARENA_H - 24, playerPosRef.current.y + my * speed * dt));

      if (spawnAcc >= cfg.spawnMs) {
        spawnAcc = 0;
        const fromLeft = Math.random() > 0.5;
        entRef.current.push({
          id: idRef.current++,
          x: fromLeft ? -18 : ARENA_W + 18,
          y: 28 + Math.random() * (ARENA_H - 56),
          vx: (fromLeft ? 1 : -1) * (cfg.rockSpeed + Math.random() * 45),
          vy: (Math.random() - 0.5) * 42,
          kind: 'snowball',
          r: 15,
        });
      }

      const starCount = entRef.current.filter((e) => e.kind === 'star').length;
      if (starCount < 2 && coinAcc > 420) {
        coinAcc = 0;
        entRef.current.push({
          id: idRef.current++,
          x: 44 + Math.random() * (ARENA_W - 88),
          y: 44 + Math.random() * (ARENA_H - 88),
          vx: 0,
          vy: 0,
          kind: 'star',
          r: 16,
        });
      }

      if (hitFlashRef.current > 0) {
        hitFlashRef.current -= dt;
        setHitFlash(true);
      } else {
        setHitFlash(false);
      }

      const nextEnts: ArenaEntity[] = [];
      for (const e of entRef.current) {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.kind === 'snowball' && (e.x < -40 || e.x > ARENA_W + 40)) continue;

        const d = Math.hypot(e.x - playerPosRef.current.x, e.y - playerPosRef.current.y);
        if (d < e.r + 18) {
          if (e.kind === 'star') {
            localCoins += 1;
            soundEngine.playPawnHop(localCoins, false);
            setCollected(localCoins);
            continue;
          } else if (hitFlashRef.current <= 0) {
            localHits += 1;
            hitFlashRef.current = 0.55;
            soundEngine.playFailSoft();
            setHits(localHits);
            continue;
          }
        }
        nextEnts.push(e);
      }
      entRef.current = nextEnts;

      setTimeLeft(Math.ceil(GAME_DURATION - elapsed));
      setRenderPos({ ...playerPosRef.current });
      setEntities([...entRef.current]);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [phase, cfg.rockSpeed, cfg.spawnMs, cfg.goldCoins, cfg.silverCoins, cfg.playerSpeed, axesRef]);

  const netScore = Math.max(0, collected - hits);
  const bonusSteps =
    netScore >= cfg.goldCoins ? 3 : netScore >= cfg.silverCoins ? 2 : netScore >= 1 ? 1 : 0;

  useEffect(() => {
    if (!inputSignal?.event.confirm) return;
    if (phase === 'ready') {
      soundEngine.playUiNav();
      setPhase('playing');
    } else if (phase === 'done') {
      onComplete(bonusSteps, getBonusLabel(bonusSteps));
    }
  }, [inputSignal]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-base font-extrabold text-[#163125] tabular-nums">
        <span>Idő: {timeLeft} mp</span>
        <span>Csillag: {collected} · Hógolyó: {hits}</span>
        <span>Pont: {netScore} (+3-hoz: {cfg.goldCoins})</span>
      </div>

      <div
        className="relative w-full rounded-3xl overflow-hidden border-[4px] border-[#1F4A36] bg-[#0F2A3F] select-none touch-none shadow-inner"
        onPointerMove={(e) => {
          if (phase !== 'playing' || e.buttons !== 1) return;
          const rect = e.currentTarget.getBoundingClientRect();
          playerPosRef.current.x = Math.max(
            24,
            Math.min(ARENA_W - 24, ((e.clientX - rect.left) / rect.width) * ARENA_W)
          );
          playerPosRef.current.y = Math.max(
            24,
            Math.min(ARENA_H - 24, ((e.clientY - rect.top) / rect.height) * ARENA_H)
          );
        }}
      >
        <svg viewBox={`0 0 ${ARENA_W} ${ARENA_H}`} className="w-full h-auto block max-h-[300px]">
          <defs>
            <linearGradient id="snowSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0F2C3D" />
              <stop offset="55%" stopColor="#1B4D5C" />
              <stop offset="100%" stopColor="#D9ECF5" />
            </linearGradient>
          </defs>
          <rect width={ARENA_W} height={ARENA_H} fill="url(#snowSky)" />
          {/* Soft aurora arc */}
          <path
            d="M 0 60 Q 180 20, 360 72 T 640 48"
            fill="none"
            stroke="#34D399"
            strokeWidth="22"
            opacity="0.2"
          />
          {/* Decorative distant snowflakes */}
          {[40, 115, 200, 290, 385, 465, 560, 610].map((sx, i) => (
            <circle
              key={sx}
              cx={sx}
              cy={34 + ((i * 53) % 190)}
              r={i % 2 === 0 ? 2.5 : 1.7}
              fill="#FFFFFF"
              opacity="0.65"
            />
          ))}
          <path
            d="M 0 185 Q 160 155, 320 190 T 640 175 L 640 300 L 0 300 Z"
            fill="#E8F4FA"
            opacity="0.92"
          />

          {entities.map((e) =>
            e.kind === 'star' ? (
              <g key={e.id} transform={`translate(${e.x} ${e.y})`}>
                <circle r="21" fill="#FDE047" opacity="0.25" />
                <polygon
                  points="0,-16 4.5,-5 16,-4.5 7,3 10,14.5 0,8 -10,14.5 -7,3 -16,-4.5 -4.5,-5"
                  fill="#FACC15"
                  stroke="#FFFBEB"
                  strokeWidth="2.5"
                />
              </g>
            ) : (
              <g key={e.id} transform={`translate(${e.x} ${e.y})`}>
                <circle r="15" fill="#F1F5F9" stroke="#64748B" strokeWidth="3" />
                <circle cx="-4" cy="-4" r="5" fill="#FFFFFF" />
                <circle cx="5" cy="5" r="3" fill="#CBD5E1" />
              </g>
            )
          )}

          {/* Player token */}
          <g transform={`translate(${renderPos.x} ${renderPos.y})`}>
            {hitFlash && <circle r="26" fill="#EF4444" opacity="0.45" />}
            <circle r="19" fill={player.colorTheme.hex} stroke="#FFFBF2" strokeWidth="4" />
            <circle r="6" fill="#FEF08A" />
          </g>
        </svg>

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#10261D]/62 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="text-white text-xl font-extrabold max-w-md">
              Használd a bal kart, D-padet, nyilakat vagy az egeret/ujjadat!
            </p>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiNav();
                setPhase('playing');
              }}
              className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-extrabold text-xl px-9 py-3.5 shadow-lg"
            >
              <Play className="w-5 h-5 fill-current" />
              Indítás (20 mp)
            </button>
          </div>
        )}
      </div>

      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-[#14532D]">
            <p className="font-extrabold text-xl sm:text-2xl">{getBonusLabel(bonusSteps)}</p>
            <p className="text-sm font-semibold tabular-nums">
              Csillag: {collected}, ütközés: {hits}, végső pontszám: {netScore}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onComplete(bonusSteps, getBonusLabel(bonusSteps))}
            className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] hover:bg-[#1F4A36] text-white font-extrabold text-lg px-7 py-3 whitespace-nowrap"
          >
            {bonusSteps > 0 ? `Bónuszlépés (+${bonusSteps})` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 4. NEW: MEMORY LANTERN SEQUENCE (D-PAD CROSS) ---------------- */
type DirKey = 'up' | 'left' | 'right' | 'down';

const LANTERNS: Record<DirKey, { label: string; arrow: string; bg: string; glow: string }> = {
  up: { label: 'Arany', arrow: '▲', bg: '#D97706', glow: '#FEF08A' },
  left: { label: 'Piros', arrow: '◄', bg: '#DC2626', glow: '#FCA5A5' },
  right: { label: 'Kék', arrow: '►', bg: '#2563EB', glow: '#93C5FD' },
  down: { label: 'Zöld', arrow: '▼', bg: '#16A34A', glow: '#86EFAC' },
};

const DIR_KEYS: DirKey[] = ['up', 'left', 'right', 'down'];

function MemorySeqGame({
  player,
  inputSignal,
  onComplete,
}: Omit<MinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const baseStartLen = player.difficulty === 'junior' ? 2 : player.difficulty === 'normal' ? 3 : 4;
  const startLen = ease ? Math.max(2, baseStartLen - 1) : baseStartLen;
  const flashMs = ease ? 540 : 420;
  const stepMs = ease ? 880 : 680;
  const maxRounds = 3;

  const [phase, setPhase] = useState<'intro' | 'showing' | 'input' | 'won_round' | 'done'>('intro');
  const [roundIdx, setRoundIdx] = useState(0); // 0..2
  const [wins, setWins] = useState(0);
  const [seq, setSeq] = useState<DirKey[]>([]);
  const [inputStep, setInputStep] = useState(0);
  const [litKey, setLitKey] = useState<DirKey | null>(null);
  const [statusMsg, setStatusMsg] = useState('Nyomd meg az Indítást!');
  const timerIds = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timerIds.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const flashLantern = (k: DirKey, ms = 360) => {
    setLitKey(k);
    soundEngine.playPawnHop(DIR_KEYS.indexOf(k) + 1, false);
    const tid = window.setTimeout(() => setLitKey((curr) => (curr === k ? null : curr)), ms);
    timerIds.current.push(tid);
  };

  const playRound = (rIdx: number) => {
    timerIds.current.forEach((id) => window.clearTimeout(id));
    timerIds.current = [];
    const len = startLen + rIdx;
    const nextSeq: DirKey[] = Array.from({ length: len }).map(
      () => DIR_KEYS[Math.floor(Math.random() * 4)]
    );
    setSeq(nextSeq);
    setInputStep(0);
    setPhase('showing');
    setStatusMsg('Figyeld a sorrendet!');

    nextSeq.forEach((dir, i) => {
      const tid = window.setTimeout(() => {
        flashLantern(dir, flashMs);
      }, 480 + i * stepMs);
      timerIds.current.push(tid);
    });

    const endTid = window.setTimeout(() => {
      setPhase('input');
      setStatusMsg('Most te jössz! Ismételd el D-paddel / nyilakkal!');
    }, 480 + nextSeq.length * stepMs + 220);
    timerIds.current.push(endTid);
  };

  const handlePress = (dir: DirKey) => {
    if (phase !== 'input') return;
    flashLantern(dir, 240);
    if (seq[inputStep] === dir) {
      const nextStep = inputStep + 1;
      if (nextStep >= seq.length) {
        soundEngine.playSuccessChord();
        const nextWins = wins + 1;
        setWins(nextWins);
        if (roundIdx + 1 >= maxRounds) {
          setPhase('done');
          setStatusMsg('Mind a 3 kör kész!');
        } else {
          setPhase('won_round');
          setStatusMsg('Hibátlan! Következik a következő kör…');
          const tid = window.setTimeout(() => {
            setRoundIdx((r) => r + 1);
            playRound(roundIdx + 1);
          }, 850);
          timerIds.current.push(tid);
        }
      } else {
        setInputStep(nextStep);
      }
    } else {
      soundEngine.playFailSoft();
      if (roundIdx + 1 >= maxRounds) {
        setPhase('done');
        setStatusMsg('Ajjaj, eltévesztetted — vége a játéknak!');
      } else {
        setPhase('won_round');
        setStatusMsg('Hoppá, eltévesztetted! Jön a következő kör…');
        const tid = window.setTimeout(() => {
          setRoundIdx((r) => r + 1);
          playRound(roundIdx + 1);
        }, 900);
        timerIds.current.push(tid);
      }
    }
  };

  const bonusSteps = wins >= 3 ? 3 : wins === 2 ? 2 : wins === 1 ? 1 : 0;

  useEffect(() => {
    if (!inputSignal) return;
    const { direction, confirm } = inputSignal.event;
    if (phase === 'intro' && confirm) {
      playRound(0);
    } else if (phase === 'done' && confirm) {
      onComplete(bonusSteps, getBonusLabel(bonusSteps));
    } else if (phase === 'input' && direction) {
      handlePress(direction);
    }
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'intro' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        playRound(0);
      } else if (phase === 'done' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        onComplete(bonusSteps, getBonusLabel(bonusSteps));
      } else if (phase === 'input') {
        if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          handlePress('up');
        } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          handlePress('left');
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          handlePress('right');
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          handlePress('down');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const renderBtn = (k: DirKey) => {
    const l = LANTERNS[k];
    const lit = litKey === k;
    return (
      <button
        type="button"
        disabled={phase !== 'input'}
        onClick={() => handlePress(k)}
        className={`focus-ring cursor-pointer w-24 h-24 sm:w-28 sm:h-28 rounded-3xl border-[4px] flex flex-col items-center justify-center text-white font-black transition-all ${
          lit ? 'scale-110 brightness-125' : 'opacity-85 hover:opacity-100'
        }`}
        style={{
          backgroundColor: l.bg,
          borderColor: lit ? '#FFFBEB' : 'rgba(255,255,255,0.45)',
          boxShadow: lit ? `0 0 32px ${l.glow}` : '0 8px 18px rgba(0,0,0,0.2)',
        }}
      >
        <span className="text-3xl sm:text-4xl leading-none">{l.arrow}</span>
        <span className="text-xs font-extrabold mt-1 opacity-90">{l.label}</span>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-base font-extrabold text-[#163125] tabular-nums">
        <span>Kör: {Math.min(maxRounds, roundIdx + 1)} / {maxRounds}</span>
        <span>Sikeres körök: {wins} / {maxRounds}</span>
      </div>

      <p className="text-center text-lg font-extrabold text-[#B91C1C]">{statusMsg}</p>

      {/* Cross / D-pad layout matching Xbox/PlayStation controllers! */}
      <div className="flex flex-col items-center gap-3 py-2">
        <div>{renderBtn('up')}</div>
        <div className="flex items-center gap-12 sm:gap-16">
          {renderBtn('left')}
          {renderBtn('right')}
        </div>
        <div>{renderBtn('down')}</div>
      </div>

      {phase === 'intro' && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => playRound(0)}
            className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-extrabold text-xl px-9 py-3.5 shadow-lg"
          >
            <Play className="w-5 h-5 fill-current" />
            Indítás
          </button>
        </div>
      )}

      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-[#14532D]">
            <p className="font-extrabold text-xl sm:text-2xl">{getBonusLabel(bonusSteps)}</p>
            <p className="text-sm font-semibold tabular-nums">
              Helyes sorozatok: {wins} / {maxRounds}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onComplete(bonusSteps, getBonusLabel(bonusSteps))}
            className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] hover:bg-[#1F4A36] text-white font-extrabold text-lg px-7 py-3"
          >
            {bonusSteps > 0 ? `Bónuszlépés (+${bonusSteps})` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 5. NEW: RHYTHM SLEIGH BELLS ---------------- */
interface RhythmNote {
  id: number;
  lane: 0 | 1 | 2; // 0 = left, 1 = down/A, 2 = right
  progress: number; // 0 top -> 1 target line -> 1.18 miss
  hit: boolean;
}

function RhythmTapGame({
  player,
  inputSignal,
  onComplete,
}: Omit<MinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const baseCfg =
    player.difficulty === 'junior'
      ? { total: 8, speed: 0.48, window: 0.14, interval: 1.15 }
      : player.difficulty === 'normal'
        ? { total: 10, speed: 0.62, window: 0.11, interval: 0.92 }
        : { total: 12, speed: 0.78, window: 0.088, interval: 0.72 };
  const cfg = ease
    ? {
        total: Math.max(6, baseCfg.total - 2),
        speed: baseCfg.speed * 0.72,
        window: baseCfg.window * 1.55,
        interval: baseCfg.interval * 1.32,
      }
    : baseCfg;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [notes, setNotes] = useState<RhythmNote[]>([]);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [laneFlash, setLaneFlash] = useState<number | null>(null);

  const notesRef = useRef<RhythmNote[]>([]);
  const hitsRef = useRef(0);
  const missesRef = useRef(0);
  const spawnedRef = useRef(0);

  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let lastTime = performance.now();
    let spawnAcc = 0.5;
    let nextId = 1;
    notesRef.current = [];
    hitsRef.current = 0;
    missesRef.current = 0;
    spawnedRef.current = 0;

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      spawnAcc += dt;

      if (spawnedRef.current < cfg.total && spawnAcc >= cfg.interval) {
        spawnAcc = 0;
        spawnedRef.current += 1;
        notesRef.current.push({
          id: nextId++,
          lane: Math.floor(Math.random() * 3) as 0 | 1 | 2,
          progress: 0,
          hit: false,
        });
      }

      const active: RhythmNote[] = [];
      for (const n of notesRef.current) {
        if (n.hit) continue;
        n.progress += cfg.speed * dt;
        if (n.progress > 1.18) {
          missesRef.current += 1;
          setMisses(missesRef.current);
          continue;
        }
        active.push(n);
      }
      notesRef.current = active;
      setNotes([...active]);

      if (spawnedRef.current >= cfg.total && active.length === 0) {
        setPhase('done');
        const ratio = hitsRef.current / cfg.total;
        soundEngine.playMinigameHit(ratio >= 0.8 ? 3 : ratio >= 0.55 ? 2 : ratio >= 0.3 ? 1 : 0);
        return;
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [phase, cfg.speed, cfg.total, cfg.interval]);

  const strikeLane = (lane: 0 | 1 | 2) => {
    if (phase !== 'playing') return;
    setLaneFlash(lane);
    window.setTimeout(() => setLaneFlash((c) => (c === lane ? null : c)), 140);

    const candidate = notesRef.current.find(
      (n) => !n.hit && n.lane === lane && Math.abs(n.progress - 1.0) <= cfg.window
    );
    if (candidate) {
      candidate.hit = true;
      hitsRef.current += 1;
      setHits(hitsRef.current);
      soundEngine.playPawnHop(lane + 2, false);
    } else {
      soundEngine.playFailSoft();
    }
  };

  const ratio = hits / cfg.total;
  const bonusSteps = ratio >= 0.8 ? 3 : ratio >= 0.55 ? 2 : ratio >= 0.3 ? 1 : 0;

  useEffect(() => {
    if (!inputSignal) return;
    const { direction, confirm } = inputSignal.event;
    if (phase === 'ready' && confirm) {
      setPhase('playing');
    } else if (phase === 'done' && confirm) {
      onComplete(bonusSteps, getBonusLabel(bonusSteps));
    } else if (phase === 'playing') {
      if (direction === 'left') strikeLane(0);
      else if (direction === 'down' || confirm) strikeLane(1);
      else if (direction === 'right') strikeLane(2);
    }
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        setPhase('playing');
      } else if (phase === 'done' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        onComplete(bonusSteps, getBonusLabel(bonusSteps));
      } else if (phase === 'playing') {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          strikeLane(0);
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'Space') {
          e.preventDefault();
          strikeLane(1);
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          strikeLane(2);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const laneMeta = [
    { label: '◄ Bal', color: '#DC2626' },
    { label: '▼ Le / A', color: '#D97706' },
    { label: '► Jobb', color: '#2563EB' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-base font-extrabold text-[#163125] tabular-nums">
        <span>Találat: {hits} / {cfg.total}</span>
        <span>Kihagyott: {misses}</span>
      </div>

      <div className="relative grid grid-cols-3 gap-3 h-64 rounded-3xl bg-gradient-to-b from-[#1E1B4B] to-[#312E81] border-[4px] border-[#4338CA] p-3 overflow-hidden">
        {/* Golden hit bar */}
        <div className="pointer-events-none absolute inset-x-3 bottom-12 h-11 rounded-xl border-2 border-[#FDE047] bg-[#FACC15]/18" />

        {[0, 1, 2].map((laneIdx) => (
          <div key={laneIdx} className="relative flex flex-col justify-end items-center">
            {notes
              .filter((n) => n.lane === laneIdx)
              .map((n) => (
                <div
                  key={n.id}
                  className="absolute w-14 h-14 rounded-full border-[3px] border-[#FFFBEB] flex items-center justify-center shadow-[0_0_18px_rgba(253,224,71,0.75)]"
                  style={{
                    backgroundColor: laneMeta[laneIdx].color,
                    top: `${Math.min(108, n.progress * 74)}%`,
                  }}
                >
                  <Bell className="w-6 h-6 text-[#FEF08A]" />
                </div>
              ))}
            <button
              type="button"
              onClick={() => strikeLane(laneIdx as 0 | 1 | 2)}
              className={`focus-ring cursor-pointer z-10 w-full py-2.5 rounded-xl font-extrabold text-sm sm:text-base text-white border-2 transition-all ${
                laneFlash === laneIdx ? 'scale-105 brightness-125 border-white' : 'border-white/40'
              }`}
              style={{ backgroundColor: laneMeta[laneIdx].color }}
            >
              {laneMeta[laneIdx].label}
            </button>
          </div>
        ))}

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#1E1B4B]/70 flex flex-col items-center justify-center gap-3 z-20 p-4 text-center">
            <p className="text-white text-xl font-extrabold">
              Nyomd a D-pad ◄ / ▼ / ► vagy A gombot ritmusra!
            </p>
            <button
              type="button"
              onClick={() => setPhase('playing')}
              className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#7E22CE] hover:bg-[#6B21A8] text-white font-extrabold text-xl px-9 py-3.5 shadow-lg"
            >
              <Play className="w-5 h-5 fill-current" />
              Indítás
            </button>
          </div>
        )}
      </div>

      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-[#14532D]">
            <p className="font-extrabold text-xl sm:text-2xl">{getBonusLabel(bonusSteps)}</p>
            <p className="text-sm font-semibold tabular-nums">
              Ritmus-találat: {hits} / {cfg.total} ({Math.round(ratio * 100)}%)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onComplete(bonusSteps, getBonusLabel(bonusSteps))}
            className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] hover:bg-[#1F4A36] text-white font-extrabold text-lg px-7 py-3"
          >
            {bonusSteps > 0 ? `Bónuszlépés (+${bonusSteps})` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 6. NEW: SNOWBALL WIND BALANCE ---------------- */
const BAL_DURATION = 15;

function BalanceGame({
  player,
  inputSignal,
  axesRef,
  onComplete,
}: Omit<MinigameCardProps, 'minigameId'>) {
  const ease = Boolean(player.controllerEase);
  const baseCfg =
    player.difficulty === 'junior'
      ? { gust: 0.42, safeHalf: 0.23 }
      : player.difficulty === 'normal'
        ? { gust: 0.62, safeHalf: 0.17 }
        : { gust: 0.85, safeHalf: 0.13 };
  const cfg = ease
    ? {
        gust: baseCfg.gust * 0.6,
        safeHalf: Math.min(0.32, baseCfg.safeHalf * 1.45),
      }
    : baseCfg;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [ballX, setBallX] = useState(0.5);
  const [timeLeft, setTimeLeft] = useState(BAL_DURATION);
  const [inZonePct, setInZonePct] = useState(100);
  const [windDir, setWindDir] = useState<'left' | 'right'>('right');

  const keysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const down = (e: KeyboardEvent) => keysRef.current.add(e.code);
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    const blur = () => keysRef.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let x = 0.5;
    let vx = 0;
    let goodTime = 0;

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      if (elapsed >= BAL_DURATION) {
        const pct = Math.round((goodTime / BAL_DURATION) * 100);
        setInZonePct(pct);
        setTimeLeft(0);
        setPhase('done');
        soundEngine.playMinigameHit(pct >= 82 ? 3 : pct >= 60 ? 2 : pct >= 35 ? 1 : 0);
        return;
      }

      // Dynamic shifting winter wind
      const gust = Math.sin(elapsed * 1.4) * cfg.gust + Math.cos(elapsed * 2.7) * (cfg.gust * 0.45);
      setWindDir(gust >= 0 ? 'right' : 'left');

      let steer = axesRef.current[0];
      if (keysRef.current.has('ArrowLeft') || keysRef.current.has('KeyA')) steer -= 1;
      if (keysRef.current.has('ArrowRight') || keysRef.current.has('KeyD')) steer += 1;
      steer = Math.max(-1, Math.min(1, steer));

      vx = (vx + (gust + steer * 1.15) * dt) * Math.pow(0.24, dt);
      x = Math.max(0.04, Math.min(0.96, x + vx * dt));

      if (Math.abs(x - 0.5) <= cfg.safeHalf) goodTime += dt;

      setBallX(x);
      setInZonePct(Math.round((goodTime / Math.max(0.1, elapsed)) * 100));
      setTimeLeft(Math.ceil(BAL_DURATION - elapsed));
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [phase, cfg.gust, cfg.safeHalf, axesRef]);

  const bonusSteps = inZonePct >= 82 ? 3 : inZonePct >= 60 ? 2 : inZonePct >= 35 ? 1 : 0;
  const isInside = Math.abs(ballX - 0.5) <= cfg.safeHalf;

  useEffect(() => {
    if (!inputSignal?.event.confirm) return;
    if (phase === 'ready') {
      soundEngine.playUiNav();
      setPhase('playing');
    } else if (phase === 'done') {
      onComplete(bonusSteps, getBonusLabel(bonusSteps));
    }
  }, [inputSignal]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-base font-extrabold text-[#163125] tabular-nums">
        <span>Idő: {timeLeft} mp</span>
        <span>
          Szél iránya: {windDir === 'right' ? 'Jobbra →' : '← Balra'}
        </span>
        <span>Zónában: {inZonePct}%</span>
      </div>

      <div
        className="relative h-28 rounded-3xl bg-gradient-to-b from-[#0C4A6E] to-[#1E3A5F] border-[4px] border-[#0369A1] overflow-hidden shadow-inner select-none"
        onPointerMove={(e) => {
          if (phase !== 'playing' || e.buttons !== 1) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const norm = (e.clientX - rect.left) / rect.width;
          axesRef.current[0] = norm < 0.45 ? -1 : norm > 0.55 ? 1 : 0;
        }}
        onPointerUp={() => {
          axesRef.current[0] = 0;
        }}
      >
        {/* Golden safe center zone */}
        <div
          className="absolute top-0 bottom-0 bg-[#FACC15]/30 border-x-[3px] border-[#FDE047]"
          style={{
            left: `${(0.5 - cfg.safeHalf) * 100}%`,
            width: `${cfg.safeHalf * 200}%`,
          }}
        />
        {/* Icy ridge track */}
        <div className="absolute inset-x-4 top-1/2 h-2 -translate-y-1/2 rounded-full bg-white/30" />

        {/* Glowing snowball */}
        <div
          className={`absolute top-1/2 -translate-y-1/2 -ml-7 w-14 h-14 rounded-full border-4 flex items-center justify-center transition-colors ${
            isInside
              ? 'bg-[#F0F9FF] border-[#22C55E] shadow-[0_0_24px_rgba(34,197,94,0.8)]'
              : 'bg-[#FEE2E2] border-[#DC2626] shadow-[0_0_24px_rgba(220,38,38,0.8)]'
          }`}
          style={{ left: `${ballX * 100}%` }}
        >
          <span className="text-xl font-black text-[#0C4A6E]">●</span>
        </div>

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#0C4A6E]/75 flex items-center justify-center p-4">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiNav();
                setPhase('playing');
              }}
              className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white font-extrabold text-xl px-9 py-3.5 shadow-lg"
            >
              <Play className="w-5 h-5 fill-current" />
              Indítás (15 mp)
            </button>
          </div>
        )}
      </div>

      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-[#14532D]">
            <p className="font-extrabold text-xl sm:text-2xl">{getBonusLabel(bonusSteps)}</p>
            <p className="text-sm font-semibold tabular-nums">
              Arany zónában töltött idő: {inZonePct}%
            </p>
          </div>
          <button
            type="button"
            onClick={() => onComplete(bonusSteps, getBonusLabel(bonusSteps))}
            className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] hover:bg-[#1F4A36] text-white font-extrabold text-lg px-7 py-3"
          >
            {bonusSteps > 0 ? `Bónuszlépés (+${bonusSteps})` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 7. TARGET SHOOT (3x3 SNOWBALL) ---------------- */
function TargetShootGame({
  player,
  inputSignal,
  onComplete,
}: Omit<MinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const baseCfg =
    player.difficulty === 'junior'
      ? { jumpMs: 2300, gold: 9, silver: 6, bronze: 3 }
      : player.difficulty === 'normal'
        ? { jumpMs: 1750, gold: 11, silver: 8, bronze: 4 }
        : { jumpMs: 1300, gold: 13, silver: 10, bronze: 6 };
  const cfg = ease
    ? {
        jumpMs: Math.round(baseCfg.jumpMs * 1.35),
        gold: Math.max(5, baseCfg.gold - 2),
        silver: Math.max(3, baseCfg.silver - 2),
        bronze: Math.max(2, baseCfg.bronze - 1),
      }
    : baseCfg;

  const DURATION_S = 18;
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState(DURATION_S);
  const [cursor, setCursor] = useState(4);
  const [target, setTarget] = useState(1);
  const [score, setScore] = useState(0);
  const [misses, setMisses] = useState(0);
  const [flash, setFlash] = useState<{ idx: number; ok: boolean } | null>(null);
  const canConfirmDoneRef = useRef(false);
  const flashTimerRef = useRef<number | null>(null);
  const hopTimerRef = useRef<number | null>(null);

  const pickNextTarget = (current: number) => {
    let next = Math.floor(Math.random() * 9);
    if (next === current) next = (next + 1 + Math.floor(Math.random() * 8)) % 9;
    return next;
  };

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (hopTimerRef.current !== null) window.clearTimeout(hopTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    const endAt = performance.now() + DURATION_S * 1000;
    const id = window.setInterval(() => {
      const rem = Math.max(0, (endAt - performance.now()) / 1000);
      setTimeLeft(Math.ceil(rem));
      if (rem <= 0) {
        window.clearInterval(id);
        setPhase('done');
        canConfirmDoneRef.current = false;
        window.setTimeout(() => {
          canConfirmDoneRef.current = true;
        }, 450);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'playing') return;
    if (hopTimerRef.current !== null) window.clearTimeout(hopTimerRef.current);
    hopTimerRef.current = window.setTimeout(() => {
      setTarget((prev) => pickNextTarget(prev));
    }, cfg.jumpMs);
    return () => {
      if (hopTimerRef.current !== null) window.clearTimeout(hopTimerRef.current);
    };
  }, [phase, target, cfg.jumpMs]);

  const bonusSteps =
    score >= cfg.gold ? 3 : score >= cfg.silver ? 2 : score >= cfg.bronze ? 1 : 0;

  useEffect(() => {
    if (phase === 'done') {
      soundEngine.playMinigameHit(bonusSteps as 0 | 1 | 2 | 3);
    }
  }, [phase, bonusSteps]);

  const fireAt = (idx: number) => {
    if (phase !== 'playing') return;
    setCursor(idx);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    if (idx === target) {
      soundEngine.playPawnHop(Math.min(5, score), false);
      setScore((s) => s + 1);
      setFlash({ idx, ok: true });
      setTarget((prev) => pickNextTarget(prev));
    } else {
      soundEngine.playFailSoft();
      setMisses((m) => m + 1);
      setFlash({ idx, ok: false });
    }
    flashTimerRef.current = window.setTimeout(() => setFlash(null), 220);
  };

  const moveCursor = (dir: 'up' | 'down' | 'left' | 'right') => {
    soundEngine.playUiNav();
    setCursor((prev) => {
      const row = Math.floor(prev / 3);
      const col = prev % 3;
      if (dir === 'up') return Math.max(0, row - 1) * 3 + col;
      if (dir === 'down') return Math.min(2, row + 1) * 3 + col;
      if (dir === 'left') return row * 3 + Math.max(0, col - 1);
      return row * 3 + Math.min(2, col + 1);
    });
  };

  useEffect(() => {
    if (!inputSignal) return;
    if (phase === 'ready') {
      if (inputSignal.event.confirm) {
        soundEngine.playUiNav();
        setTarget(Math.floor(Math.random() * 9));
        setPhase('playing');
      }
      return;
    }
    if (phase === 'done') {
      if (inputSignal.event.confirm && canConfirmDoneRef.current) {
        onComplete(bonusSteps, getBonusLabel(bonusSteps));
      }
      return;
    }
    if (inputSignal.event.direction) moveCursor(inputSignal.event.direction);
    if (inputSignal.event.confirm) fireAt(cursor);
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'ready') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          soundEngine.playUiNav();
          setTarget(Math.floor(Math.random() * 9));
          setPhase('playing');
        }
        return;
      }
      if (phase === 'done') {
        if ((e.code === 'Space' || e.code === 'Enter') && canConfirmDoneRef.current) {
          e.preventDefault();
          onComplete(bonusSteps, getBonusLabel(bonusSteps));
        }
        return;
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        moveCursor('up');
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        moveCursor('down');
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        moveCursor('left');
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        moveCursor('right');
      } else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        fireAt(cursor);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-base font-extrabold text-[#163125] tabular-nums">
        <span>Idő: {timeLeft} mp</span>
        <span>Találat: {score} db</span>
        <span>Mellé: {misses}</span>
        <span className="text-xs sm:text-sm text-[#0369A1]">
          +3 lépés: {cfg.gold}+ · +2: {cfg.silver}+ · +1: {cfg.bronze}+
        </span>
      </div>

      <div className="relative rounded-3xl bg-gradient-to-b from-[#0C4A6E] to-[#1E3A5F] border-[4px] border-[#0284C7] p-4 shadow-inner">
        <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
          {Array.from({ length: 9 }).map((_, idx) => {
            const isTarget = phase === 'playing' && target === idx;
            const isCursor = phase === 'playing' && cursor === idx;
            const isFlashOk = flash?.idx === idx && flash.ok;
            const isFlashBad = flash?.idx === idx && !flash.ok;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => fireAt(idx)}
                className={`h-20 sm:h-24 rounded-2xl border-4 transition-all cursor-pointer flex items-center justify-center relative ${
                  isFlashOk
                    ? 'bg-[#DCFCE7] border-[#22C55E] scale-95'
                    : isFlashBad
                      ? 'bg-[#FEE2E2] border-[#DC2626] scale-95'
                      : isTarget
                        ? 'bg-[#FEF3C7] border-[#F59E0B] shadow-[0_0_24px_rgba(250,204,21,0.75)]'
                        : 'bg-white/15 border-white/25 hover:bg-white/25'
                } ${isCursor ? 'gamepad-focused ring-4 ring-[#FDE047]' : ''}`}
                aria-label={`Célmező ${idx + 1}`}
              >
                {isTarget && (
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#DC2626] border-4 border-white flex items-center justify-center shadow-lg">
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white flex items-center justify-center">
                      <div className="w-3 h-3 rounded-full bg-[#DC2626]" />
                    </div>
                  </div>
                )}
                {!isTarget && isCursor && (
                  <Crosshair className="w-8 h-8 text-[#FDE047]" />
                )}
              </button>
            );
          })}
        </div>

        {phase === 'ready' && (
          <div className="absolute inset-0 rounded-2xl bg-[#0C4A6E]/80 flex items-center justify-center p-4">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiNav();
                setTarget(Math.floor(Math.random() * 9));
                setPhase('playing');
              }}
              className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-extrabold text-xl px-9 py-3.5 shadow-lg"
            >
              <Play className="w-5 h-5 fill-current" />
              Indítás ({DURATION_S} mp)
            </button>
          </div>
        )}
      </div>

      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-[#14532D]">
            <p className="font-extrabold text-xl sm:text-2xl">{getBonusLabel(bonusSteps)}</p>
            <p className="text-sm font-semibold tabular-nums">
              Találatok: {score} db · Mellédobások: {misses} db
            </p>
          </div>
          <button
            type="button"
            onClick={() => onComplete(bonusSteps, getBonusLabel(bonusSteps))}
            className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] hover:bg-[#1F4A36] text-white font-extrabold text-lg px-7 py-3"
          >
            {bonusSteps > 0 ? `Bónuszlépés (+${bonusSteps})` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 8. CATCH GIFTS SLEIGH ---------------- */
interface FallingItem {
  id: number;
  x: number;
  y: number;
  kind: 'gift' | 'ice';
  color: string;
}

const GIFT_COLORS = ['#DC2626', '#16A34A', '#EAB308', '#7C3AED'];

function CatchGiftsGame({
  player,
  inputSignal,
  axesRef,
  onComplete,
}: Omit<MinigameCardProps, 'minigameId'>) {
  const ease = Boolean(player.controllerEase);
  const baseCfg =
    player.difficulty === 'junior'
      ? { fallSpeed: 125, spawnMs: 920, iceChance: 0.22, gold: 8, silver: 5, bronze: 2 }
      : player.difficulty === 'normal'
        ? { fallSpeed: 165, spawnMs: 700, iceChance: 0.28, gold: 10, silver: 7, bronze: 4 }
        : { fallSpeed: 210, spawnMs: 540, iceChance: 0.34, gold: 12, silver: 8, bronze: 5 };
  const cfg = ease
    ? {
        fallSpeed: baseCfg.fallSpeed * 0.72,
        spawnMs: Math.round(baseCfg.spawnMs * 1.3),
        iceChance: baseCfg.iceChance * 0.75,
        gold: Math.max(5, baseCfg.gold - 2),
        silver: Math.max(3, baseCfg.silver - 1),
        bronze: Math.max(1, baseCfg.bronze - 1),
      }
    : baseCfg;

  const ARENA_W = 640;
  const ARENA_H = 300;
  const SLEIGH_Y = 262;
  const SLEIGH_HALF_W = ease ? 52 : 44;
  const DURATION_S = 18;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState(DURATION_S);
  const [sleighX, setSleighX] = useState(ARENA_W / 2);
  const [items, setItems] = useState<FallingItem[]>([]);
  const [score, setScore] = useState(0);
  const [iceHits, setIceHits] = useState(0);
  const [hitFlash, setHitFlash] = useState<'none' | 'good' | 'bad'>('none');

  const sleighXRef = useRef(ARENA_W / 2);
  const itemsRef = useRef<FallingItem[]>([]);
  const nextIdRef = useRef(1);
  const scoreRef = useRef(0);
  const keysRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });
  const canConfirmDoneRef = useRef(false);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.right = true;
      if (phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        soundEngine.playUiNav();
        setPhase('playing');
      } else if (
        phase === 'done' &&
        (e.code === 'Space' || e.code === 'Enter') &&
        canConfirmDoneRef.current
      ) {
        e.preventDefault();
        const b =
          scoreRef.current >= cfg.gold
            ? 3
            : scoreRef.current >= cfg.silver
              ? 2
              : scoreRef.current >= cfg.bronze
                ? 1
                : 0;
        onComplete(b, getBonusLabel(b));
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.right = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [phase, cfg.gold, cfg.silver, cfg.bronze, onComplete]);

  useEffect(() => {
    if (phase !== 'playing') return;
    sleighXRef.current = ARENA_W / 2;
    itemsRef.current = [];
    scoreRef.current = 0;
    setSleighX(ARENA_W / 2);
    setItems([]);
    setScore(0);
    setIceHits(0);

    const endAt = performance.now() + DURATION_S * 1000;
    let last = performance.now();
    let spawnAcc = 0;
    let rafId = 0;

    const triggerFlash = (kind: 'good' | 'bad') => {
      setHitFlash(kind);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setHitFlash('none'), 220);
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const rem = Math.max(0, (endAt - now) / 1000);
      setTimeLeft(Math.ceil(rem));

      const keyAxis = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
      const axis = Math.abs(axesRef.current[0]) > 0.12 ? axesRef.current[0] : keyAxis;
      const moveSpeed = ease ? 410 : 370;
      sleighXRef.current = Math.max(
        SLEIGH_HALF_W + 6,
        Math.min(ARENA_W - SLEIGH_HALF_W - 6, sleighXRef.current + axis * moveSpeed * dt)
      );
      setSleighX(sleighXRef.current);

      spawnAcc += dt * 1000;
      if (spawnAcc >= cfg.spawnMs) {
        spawnAcc = 0;
        const isIce = Math.random() < cfg.iceChance;
        itemsRef.current.push({
          id: nextIdRef.current++,
          x: 42 + Math.random() * (ARENA_W - 84),
          y: -18,
          kind: isIce ? 'ice' : 'gift',
          color: GIFT_COLORS[Math.floor(Math.random() * GIFT_COLORS.length)],
        });
      }

      const nextItems: FallingItem[] = [];
      for (const item of itemsRef.current) {
        const ny = item.y + cfg.fallSpeed * dt;
        const caught =
          ny >= SLEIGH_Y - 18 &&
          ny <= SLEIGH_Y + 24 &&
          Math.abs(item.x - sleighXRef.current) <= SLEIGH_HALF_W + 14;
        if (caught) {
          if (item.kind === 'gift') {
            scoreRef.current += 1;
            setScore(scoreRef.current);
            soundEngine.playSleighBell(0.08, 0);
            triggerFlash('good');
          } else {
            scoreRef.current = Math.max(0, scoreRef.current - 1);
            setScore(scoreRef.current);
            setIceHits((h) => h + 1);
            soundEngine.playFailSoft();
            triggerFlash('bad');
          }
          continue;
        }
        if (ny < ARENA_H + 30) {
          nextItems.push({ ...item, y: ny });
        }
      }
      itemsRef.current = nextItems;
      setItems(nextItems);

      if (rem <= 0) {
        setPhase('done');
        canConfirmDoneRef.current = false;
        window.setTimeout(() => {
          canConfirmDoneRef.current = true;
        }, 450);
        const b =
          scoreRef.current >= cfg.gold
            ? 3
            : scoreRef.current >= cfg.silver
              ? 2
              : scoreRef.current >= cfg.bronze
                ? 1
                : 0;
        soundEngine.playMinigameHit(b as 0 | 1 | 2 | 3);
        return;
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [phase, cfg.fallSpeed, cfg.spawnMs, cfg.iceChance, cfg.gold, cfg.silver, cfg.bronze, ease, SLEIGH_HALF_W, axesRef]);

  const bonusSteps =
    score >= cfg.gold ? 3 : score >= cfg.silver ? 2 : score >= cfg.bronze ? 1 : 0;

  useEffect(() => {
    if (!inputSignal) return;
    if (phase === 'ready' && inputSignal.event.confirm) {
      soundEngine.playUiNav();
      setPhase('playing');
    } else if (phase === 'done' && inputSignal.event.confirm && canConfirmDoneRef.current) {
      onComplete(bonusSteps, getBonusLabel(bonusSteps));
    } else if (phase === 'playing') {
      if (inputSignal.event.direction === 'left') {
        sleighXRef.current = Math.max(SLEIGH_HALF_W + 6, sleighXRef.current - 54);
      } else if (inputSignal.event.direction === 'right') {
        sleighXRef.current = Math.min(ARENA_W - SLEIGH_HALF_W - 6, sleighXRef.current + 54);
      }
    }
  }, [inputSignal]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-base font-extrabold text-[#163125] tabular-nums">
        <span>Idő: {timeLeft} mp</span>
        <span>Ajándék: {score} db</span>
        <span>Jégcsap találat: {iceHits}</span>
        <span className="text-xs sm:text-sm text-[#C2410C]">
          +3 lépés: {cfg.gold}+ · +2: {cfg.silver}+ · +1: {cfg.bronze}+
        </span>
      </div>

      <div
        className={`relative rounded-3xl overflow-hidden border-[4px] shadow-inner select-none transition-colors ${
          hitFlash === 'bad'
            ? 'border-[#DC2626]'
            : hitFlash === 'good'
              ? 'border-[#22C55E]'
              : 'border-[#0369A1]'
        }`}
      >
        <svg
          viewBox={`0 0 ${ARENA_W} ${ARENA_H}`}
          className="w-full h-auto block bg-gradient-to-b from-[#0C2D48] via-[#144272] to-[#2C74B3]"
          onPointerMove={(e) => {
            if (phase !== 'playing') return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * ARENA_W;
            sleighXRef.current = Math.max(
              SLEIGH_HALF_W + 6,
              Math.min(ARENA_W - SLEIGH_HALF_W - 6, relX)
            );
          }}
        >
          {/* Decorative stars */}
          <circle cx="80" cy="40" r="2.2" fill="#FEF08A" opacity="0.85" />
          <circle cx="190" cy="65" r="1.8" fill="#FFFFFF" opacity="0.7" />
          <circle cx="330" cy="28" r="2.5" fill="#FEF08A" opacity="0.9" />
          <circle cx="480" cy="52" r="2" fill="#FFFFFF" opacity="0.75" />
          <circle cx="570" cy="36" r="2.4" fill="#FEF08A" opacity="0.85" />
          {/* Snow ground */}
          <rect x="0" y={ARENA_H - 22} width={ARENA_W} height="22" fill="#F0F9FF" />

          {/* Falling gifts & icicles */}
          {items.map((item) =>
            item.kind === 'gift' ? (
              <g key={item.id} transform={`translate(${item.x}, ${item.y})`}>
                <rect
                  x="-14"
                  y="-14"
                  width="28"
                  height="28"
                  rx="5"
                  fill={item.color}
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                />
                <rect x="-3" y="-14" width="6" height="28" fill="#FDE047" />
                <rect x="-14" y="-3" width="28" height="6" fill="#FDE047" />
                <circle cx="-5" cy="-16" r="4" fill="#FDE047" />
                <circle cx="5" cy="-16" r="4" fill="#FDE047" />
              </g>
            ) : (
              <g key={item.id} transform={`translate(${item.x}, ${item.y})`}>
                <polygon
                  points="0,20 -11,-14 0,-8 11,-14"
                  fill="#7DD3FC"
                  stroke="#E0F2FE"
                  strokeWidth="2"
                />
              </g>
            )
          )}

          {/* Wooden Sleigh */}
          <g transform={`translate(${sleighX}, ${SLEIGH_Y})`}>
            <path
              d={`M ${-SLEIGH_HALF_W} 14 L ${SLEIGH_HALF_W + 6} 14 Q ${SLEIGH_HALF_W + 18} 10 ${SLEIGH_HALF_W + 14} -2`}
              fill="none"
              stroke="#FDE047"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <rect
              x={-SLEIGH_HALF_W}
              y="-14"
              width={SLEIGH_HALF_W * 2}
              height="22"
              rx="8"
              fill="#991B1B"
              stroke="#FEF08A"
              strokeWidth="2.5"
            />
            <rect
              x={-SLEIGH_HALF_W + 10}
              y="-22"
              width={SLEIGH_HALF_W * 2 - 20}
              height="10"
              rx="4"
              fill="#F59E0B"
            />
          </g>
        </svg>

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#0C2D48]/75 flex items-center justify-center p-4">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiNav();
                setPhase('playing');
              }}
              className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-xl px-9 py-3.5 shadow-lg"
            >
              <Play className="w-5 h-5 fill-current" />
              Indítás ({DURATION_S} mp)
            </button>
          </div>
        )}
      </div>

      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-[#14532D]">
            <p className="font-extrabold text-xl sm:text-2xl">{getBonusLabel(bonusSteps)}</p>
            <p className="text-sm font-semibold tabular-nums">
              Elkapott ajándékok: {score} db · Jégcsapok: {iceHits} db
            </p>
          </div>
          <button
            type="button"
            onClick={() => onComplete(bonusSteps, getBonusLabel(bonusSteps))}
            className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] hover:bg-[#1F4A36] text-white font-extrabold text-lg px-7 py-3"
          >
            {bonusSteps > 0 ? `Bónuszlépés (+${bonusSteps})` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 9. MASH RACE (SZÁN-SPRINT) ---------------- */
function MashRaceGame({
  player,
  inputSignal,
  onComplete,
}: Omit<MinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const baseCfg =
    player.difficulty === 'junior'
      ? { goal: 26, silver: 18, bronze: 10 }
      : player.difficulty === 'normal'
        ? { goal: 36, silver: 26, bronze: 16 }
        : { goal: 46, silver: 34, bronze: 22 };
  const cfg = ease
    ? {
        goal: Math.max(12, Math.round(baseCfg.goal * 0.75)),
        silver: Math.max(8, Math.round(baseCfg.silver * 0.75)),
        bronze: Math.max(5, Math.round(baseCfg.bronze * 0.75)),
      }
    : baseCfg;

  const DURATION_S = 12;
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState(DURATION_S);
  const [presses, setPresses] = useState(0);
  const [pulse, setPulse] = useState(false);
  const canConfirmDoneRef = useRef(false);
  const pulseTimerRef = useRef<number | null>(null);
  const pressesRef = useRef(0);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    pressesRef.current = 0;
    setPresses(0);
    const endAt = performance.now() + DURATION_S * 1000;
    const id = window.setInterval(() => {
      const rem = Math.max(0, (endAt - performance.now()) / 1000);
      setTimeLeft(Math.ceil(rem));
      if (rem <= 0) {
        window.clearInterval(id);
        setPhase('done');
        canConfirmDoneRef.current = false;
        window.setTimeout(() => {
          canConfirmDoneRef.current = true;
        }, 500);
        const b =
          pressesRef.current >= cfg.goal
            ? 3
            : pressesRef.current >= cfg.silver
              ? 2
              : pressesRef.current >= cfg.bronze
                ? 1
                : 0;
        soundEngine.playMinigameHit(b as 0 | 1 | 2 | 3);
      }
    }, 80);
    return () => window.clearInterval(id);
  }, [phase, cfg.goal, cfg.silver, cfg.bronze]);

  const registerTap = () => {
    if (phase !== 'playing') return;
    pressesRef.current += 1;
    setPresses(pressesRef.current);
    if (pressesRef.current % 4 === 0) {
      soundEngine.playSleighBell(0.06, 0);
    } else {
      soundEngine.playUiNav();
    }
    setPulse(true);
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setPulse(false), 90);
  };

  const bonusSteps =
    presses >= cfg.goal ? 3 : presses >= cfg.silver ? 2 : presses >= cfg.bronze ? 1 : 0;
  const progressPct = Math.min(100, Math.round((presses / cfg.goal) * 100));

  useEffect(() => {
    if (!inputSignal?.event.confirm) return;
    if (phase === 'ready') {
      soundEngine.playUiNav();
      setPhase('playing');
    } else if (phase === 'playing') {
      registerTap();
    } else if (phase === 'done' && canConfirmDoneRef.current) {
      onComplete(bonusSteps, getBonusLabel(bonusSteps));
    }
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      e.preventDefault();
      if (phase === 'ready') {
        soundEngine.playUiNav();
        setPhase('playing');
      } else if (phase === 'playing') {
        registerTap();
      } else if (phase === 'done' && canConfirmDoneRef.current) {
        onComplete(bonusSteps, getBonusLabel(bonusSteps));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-base font-extrabold text-[#163125] tabular-nums">
        <span>Idő: {timeLeft} mp</span>
        <span>Gombnyomások: {presses} / {cfg.goal}</span>
        <span className="text-xs sm:text-sm text-[#BE123C]">
          +3: {cfg.goal}+ · +2: {cfg.silver}+ · +1: {cfg.bronze}+
        </span>
      </div>

      <div className="relative rounded-3xl bg-gradient-to-b from-[#4C0519] via-[#881337] to-[#BE123C] border-[4px] border-[#FB7185] p-6 space-y-5 shadow-inner overflow-hidden">
        {/* Progress mountain track */}
        <div className="relative h-14 rounded-2xl bg-black/30 border-2 border-white/25 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#F59E0B] via-[#FACC15] to-[#FEF08A] transition-all duration-75"
            style={{ width: `${progressPct}%` }}
          />
          <div
            className="absolute top-1/2 -translate-y-1/2 -ml-6 w-12 h-10 rounded-xl bg-white border-2 border-[#B91C1C] flex items-center justify-center shadow-lg transition-all duration-75 text-xl font-black text-[#B91C1C]"
            style={{ left: `max(24px, min(calc(100% - 28px), ${progressPct}%))` }}
          >
            »
          </div>
          <div className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-black text-[#FEF08A]">
            CSÚCS
          </div>
        </div>

        <div className="flex justify-center">
          {phase === 'ready' ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiNav();
                setPhase('playing');
              }}
              className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#FACC15] hover:bg-[#EAB308] text-[#451A03] font-extrabold text-xl px-10 py-4 shadow-xl"
            >
              <Play className="w-6 h-6 fill-current" />
              Rajt ({DURATION_S} mp)
            </button>
          ) : (
            <button
              type="button"
              onClick={registerTap}
              disabled={phase === 'done'}
              className={`focus-ring gamepad-focused cursor-pointer rounded-3xl px-12 py-5 text-2xl sm:text-3xl font-black shadow-2xl border-4 transition-transform ${
                phase === 'done'
                  ? 'bg-white/25 border-white/40 text-white/70 cursor-default'
                  : pulse
                    ? 'bg-[#FEF08A] border-white text-[#9F1239] scale-95'
                    : 'bg-[#FACC15] border-[#FEF9C3] text-[#7F1D1D] hover:scale-105'
              }`}
            >
              {phase === 'done' ? 'Célba értél!' : 'GYORSAN! (A / SZÓKÖZ)'}
            </button>
          )}
        </div>
      </div>

      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-[#14532D]">
            <p className="font-extrabold text-xl sm:text-2xl">{getBonusLabel(bonusSteps)}</p>
            <p className="text-sm font-semibold tabular-nums">
              Összes gombnyomás: {presses} ({progressPct}% a csúcsból)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onComplete(bonusSteps, getBonusLabel(bonusSteps))}
            className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] hover:bg-[#1F4A36] text-white font-extrabold text-lg px-7 py-3"
          >
            {bonusSteps > 0 ? `Bónuszlépés (+${bonusSteps})` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 10. COMPASS MATCH (ÉSZAKI IRÁNYTŰ) ---------------- */
type CompassDir = 'up' | 'down' | 'left' | 'right';
const COMPASS_DIRS: CompassDir[] = ['up', 'down', 'left', 'right'];
const COMPASS_META: Record<CompassDir, { label: string; arrow: string }> = {
  up: { label: 'Észak', arrow: '▲' },
  down: { label: 'Dél', arrow: '▼' },
  left: { label: 'Nyugat', arrow: '◄' },
  right: { label: 'Kelet', arrow: '►' },
};

function CompassMatchGame({
  player,
  inputSignal,
  onComplete,
}: Omit<MinigameCardProps, 'minigameId' | 'axesRef'>) {
  const ease = Boolean(player.controllerEase);
  const baseCfg =
    player.difficulty === 'junior'
      ? { total: 8, limitMs: 2400 }
      : player.difficulty === 'normal'
        ? { total: 10, limitMs: 1800 }
        : { total: 12, limitMs: 1300 };
  const cfg = ease
    ? {
        total: Math.max(6, baseCfg.total - 2),
        limitMs: Math.round(baseCfg.limitMs * 1.38),
      }
    : baseCfg;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [roundIdx, setRoundIdx] = useState(0);
  const [promptDir, setPromptDir] = useState<CompassDir>('up');
  const [hits, setHits] = useState(0);
  const [timeRatio, setTimeRatio] = useState(1);
  const [feedback, setFeedback] = useState<'none' | 'ok' | 'bad'>('none');

  const lockedRef = useRef(false);
  const advanceTimerRef = useRef<number | null>(null);
  const canConfirmDoneRef = useRef(false);
  const hitsRef = useRef(0);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
    };
  }, []);

  const pickNextDir = (prev: CompassDir): CompassDir => {
    const others = COMPASS_DIRS.filter((d) => d !== prev);
    return Math.random() < 0.8 ? others[Math.floor(Math.random() * others.length)] : prev;
  };

  const ratio = cfg.total > 0 ? hits / cfg.total : 0;
  const bonusSteps = ratio >= 0.8 ? 3 : ratio >= 0.55 ? 2 : ratio >= 0.3 ? 1 : 0;

  const advanceRound = (wasHit: boolean) => {
    if (lockedRef.current) return;
    lockedRef.current = true;
    if (wasHit) {
      hitsRef.current += 1;
      setHits(hitsRef.current);
      setFeedback('ok');
      soundEngine.playSleighBell(0.085, 0);
    } else {
      setFeedback('bad');
      soundEngine.playFailSoft();
    }
    advanceTimerRef.current = window.setTimeout(() => {
      setFeedback('none');
      setRoundIdx((prev) => {
        const next = prev + 1;
        if (next >= cfg.total) {
          setPhase('done');
          canConfirmDoneRef.current = false;
          window.setTimeout(() => {
            canConfirmDoneRef.current = true;
          }, 450);
          const finalRatio = hitsRef.current / cfg.total;
          const b = finalRatio >= 0.8 ? 3 : finalRatio >= 0.55 ? 2 : finalRatio >= 0.3 ? 1 : 0;
          soundEngine.playMinigameHit(b as 0 | 1 | 2 | 3);
          return prev;
        }
        setPromptDir((d) => pickNextDir(d));
        lockedRef.current = false;
        return next;
      });
    }, wasHit ? 160 : 250);
  };

  useEffect(() => {
    if (phase !== 'playing' || feedback !== 'none') return;
    const start = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const elapsed = now - start;
      const rem = Math.max(0, 1 - elapsed / cfg.limitMs);
      setTimeRatio(rem);
      if (rem <= 0) {
        advanceRound(false);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, roundIdx, feedback, cfg.limitMs]);

  const handleGuess = (dir: CompassDir) => {
    if (phase !== 'playing' || lockedRef.current) return;
    advanceRound(dir === promptDir);
  };

  useEffect(() => {
    if (!inputSignal) return;
    if (phase === 'ready' && inputSignal.event.confirm) {
      soundEngine.playUiNav();
      hitsRef.current = 0;
      setHits(0);
      setRoundIdx(0);
      setPromptDir(COMPASS_DIRS[Math.floor(Math.random() * 4)]);
      lockedRef.current = false;
      setPhase('playing');
      return;
    }
    if (phase === 'done' && inputSignal.event.confirm && canConfirmDoneRef.current) {
      onComplete(bonusSteps, getBonusLabel(bonusSteps));
      return;
    }
    if (phase === 'playing' && inputSignal.event.direction) {
      handleGuess(inputSignal.event.direction);
    }
  }, [inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        soundEngine.playUiNav();
        hitsRef.current = 0;
        setHits(0);
        setRoundIdx(0);
        setPromptDir(COMPASS_DIRS[Math.floor(Math.random() * 4)]);
        lockedRef.current = false;
        setPhase('playing');
        return;
      }
      if (
        phase === 'done' &&
        (e.code === 'Space' || e.code === 'Enter') &&
        canConfirmDoneRef.current
      ) {
        e.preventDefault();
        onComplete(bonusSteps, getBonusLabel(bonusSteps));
        return;
      }
      if (phase !== 'playing') return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        handleGuess('up');
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        handleGuess('down');
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        handleGuess('left');
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        handleGuess('right');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-base font-extrabold text-[#163125] tabular-nums">
        <span>
          Parancs: {Math.min(cfg.total, roundIdx + 1)} / {cfg.total}
        </span>
        <span>Helyes: {hits} db</span>
        <span className="text-xs sm:text-sm text-[#4338CA]">
          +3: 80%+ · +2: 55%+ · +1: 30%+
        </span>
      </div>

      <div className="relative rounded-3xl bg-gradient-to-b from-[#1E1B4B] via-[#312E81] to-[#3730A3] border-[4px] border-[#818CF8] p-5 shadow-inner space-y-5">
        {/* Timer bar */}
        <div className="h-3 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full transition-all duration-75"
            style={{
              width: `${phase === 'playing' ? timeRatio * 100 : 100}%`,
              backgroundColor:
                timeRatio > 0.45 ? '#FDE047' : timeRatio > 0.2 ? '#FB923C' : '#F87171',
            }}
          />
        </div>

        {/* Center glowing prompt */}
        <div className="flex flex-col items-center gap-3">
          <div
            className={`w-28 h-28 rounded-full border-4 flex flex-col items-center justify-center shadow-xl transition-transform ${
              feedback === 'ok'
                ? 'bg-[#DCFCE7] border-[#22C55E] text-[#14532D] scale-105'
                : feedback === 'bad'
                  ? 'bg-[#FEE2E2] border-[#DC2626] text-[#991B1B] scale-95'
                  : 'bg-[#FEF3C7] border-[#FDE047] text-[#312E81]'
            }`}
          >
            <span className="text-5xl font-black leading-none">
              {COMPASS_META[promptDir].arrow}
            </span>
            <span className="text-xs font-extrabold mt-1">
              {COMPASS_META[promptDir].label}
            </span>
          </div>

          {/* Interactive directional buttons */}
          <div className="grid grid-cols-3 gap-2 w-56">
            <div />
            <button
              type="button"
              onClick={() => handleGuess('up')}
              className="focus-ring cursor-pointer h-12 rounded-xl bg-white/15 hover:bg-white/30 border-2 border-white/30 text-white font-black text-xl"
            >
              ▲
            </button>
            <div />
            <button
              type="button"
              onClick={() => handleGuess('left')}
              className="focus-ring cursor-pointer h-12 rounded-xl bg-white/15 hover:bg-white/30 border-2 border-white/30 text-white font-black text-xl"
            >
              ◄
            </button>
            <button
              type="button"
              onClick={() => handleGuess('down')}
              className="focus-ring cursor-pointer h-12 rounded-xl bg-white/15 hover:bg-white/30 border-2 border-white/30 text-white font-black text-xl"
            >
              ▼
            </button>
            <button
              type="button"
              onClick={() => handleGuess('right')}
              className="focus-ring cursor-pointer h-12 rounded-xl bg-white/15 hover:bg-white/30 border-2 border-white/30 text-white font-black text-xl"
            >
              ►
            </button>
          </div>
        </div>

        {phase === 'ready' && (
          <div className="absolute inset-0 rounded-2xl bg-[#1E1B4B]/80 flex items-center justify-center p-4">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiNav();
                hitsRef.current = 0;
                setHits(0);
                setRoundIdx(0);
                setPromptDir(COMPASS_DIRS[Math.floor(Math.random() * 4)]);
                lockedRef.current = false;
                setPhase('playing');
              }}
              className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-extrabold text-xl px-9 py-3.5 shadow-lg"
            >
              <Play className="w-5 h-5 fill-current" />
              Indítás ({cfg.total} parancs)
            </button>
          </div>
        )}
      </div>

      {phase === 'done' && (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-[#14532D]">
            <p className="font-extrabold text-xl sm:text-2xl">{getBonusLabel(bonusSteps)}</p>
            <p className="text-sm font-semibold tabular-nums">
              Helyes irányok: {hits} / {cfg.total} ({Math.round(ratio * 100)}%)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onComplete(bonusSteps, getBonusLabel(bonusSteps))}
            className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#163125] hover:bg-[#1F4A36] text-white font-extrabold text-lg px-7 py-3"
          >
            {bonusSteps > 0 ? `Bónuszlépés (+${bonusSteps})` : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- WRAPPER CARD ---------------- */
export function MinigameCard({
  player,
  minigameId,
  inputSignal,
  axesRef,
  onComplete,
}: MinigameCardProps) {
  const meta = MINIGAME_META[minigameId];
  const Icon = meta.icon;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 border-b border-[#E5DAC2] pb-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-sm shrink-0"
            style={{ backgroundColor: meta.accent }}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate" style={{ color: meta.accent }}>
              Kontrolleres minijáték · {DIFFICULTY_META[player.difficulty].label} nehézség
              {player.controllerEase ? ' · Könnyítés aktív' : ''}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E241E] leading-tight truncate">
              {meta.title}
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <PawnIcon theme={player.colorTheme} size={28} />
          <span className="font-extrabold text-sm sm:text-base text-[#1E241E] hidden sm:inline">
            {player.name}
          </span>
        </div>
      </div>

      <p className="text-sm sm:text-base font-semibold text-[#4A3D30] leading-snug">{meta.subtitle}</p>

      {minigameId === 'precision' && (
        <PrecisionGame player={player} inputSignal={inputSignal} onComplete={onComplete} />
      )}
      {minigameId === 'reaction' && (
        <ReactionGame player={player} inputSignal={inputSignal} onComplete={onComplete} />
      )}
      {minigameId === 'dodger' && (
        <DodgerGame player={player} inputSignal={inputSignal} axesRef={axesRef} onComplete={onComplete} />
      )}
      {minigameId === 'memory_seq' && (
        <MemorySeqGame player={player} inputSignal={inputSignal} onComplete={onComplete} />
      )}
      {minigameId === 'rhythm_tap' && (
        <RhythmTapGame player={player} inputSignal={inputSignal} onComplete={onComplete} />
      )}
      {minigameId === 'balance' && (
        <BalanceGame player={player} inputSignal={inputSignal} axesRef={axesRef} onComplete={onComplete} />
      )}
      {minigameId === 'target_shoot' && (
        <TargetShootGame player={player} inputSignal={inputSignal} onComplete={onComplete} />
      )}
      {minigameId === 'catch_gifts' && (
        <CatchGiftsGame player={player} inputSignal={inputSignal} axesRef={axesRef} onComplete={onComplete} />
      )}
      {minigameId === 'mash_race' && (
        <MashRaceGame player={player} inputSignal={inputSignal} onComplete={onComplete} />
      )}
      {minigameId === 'compass_match' && (
        <CompassMatchGame player={player} inputSignal={inputSignal} onComplete={onComplete} />
      )}
      {minigameId === 'gift_memory' && (
        <GiftMemoryGame player={player} inputSignal={inputSignal} onComplete={onComplete} />
      )}
      {minigameId === 'snowflake_math' && (
        <SnowflakeMathGame player={player} inputSignal={inputSignal} onComplete={onComplete} />
      )}
    </div>
  );
}
