import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Clock,
  Crown,
  Flame,
  Gift,
  Music,
  PartyPopper,
  Rocket,
  Snowflake,
  Sparkles,
  Star,
  TreePine,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import type { GamepadInputEvent, Player } from '../types/game';
import { secureRandomInt, secureShuffle } from '../utils/random';

interface ExtraMinigameProps {
  player: Player;
  inputSignal: { seq: number; event: GamepadInputEvent } | null;
  onComplete: (bonusSteps: number, label: string) => void;
}

function getBonusLabel(steps: number, isSilvester = false): string {
  if (steps >= 3) return isSilvester ? 'Fergeteges! +3 bónuszlépés!' : 'Kiváló! +3 bónuszlépés!';
  if (steps === 2) return isSilvester ? 'Szuper buli! +2 bónuszlépés!' : 'Nagyszerű! +2 bónuszlépés!';
  if (steps === 1) return 'Szép volt! +1 bónuszlépés!';
  return 'Ez most nem sikerült (+0 bónuszlépés).';
}

/* =========================================================================
 * SHARED 4×2 PAIR MEMORY GAME (Christmas & Silvester themes!)
 * ========================================================================= */
const XMAS_PAIR_ICONS = [
  { key: 'gift', label: 'Ajándék', Icon: Gift, bg: '#DC2626' },
  { key: 'tree', label: 'Fenyő', Icon: TreePine, bg: '#15803D' },
  { key: 'star', label: 'Csillag', Icon: Star, bg: '#D97706' },
  { key: 'bell', label: 'Csengő', Icon: Bell, bg: '#7C3AED' },
];

const SILV_PAIR_ICONS = [
  { key: 'rocket', label: 'Rakéta', Icon: Rocket, bg: '#E11D48' },
  { key: 'party', label: 'Konfetti', Icon: PartyPopper, bg: '#7C3AED' },
  { key: 'music', label: 'Zene', Icon: Music, bg: '#0284C7' },
  { key: 'crown', label: 'Korona', Icon: Crown, bg: '#D97706' },
];

function PairMatchGame({
  player,
  inputSignal,
  onComplete,
  theme,
}: ExtraMinigameProps & { theme: 'christmas' | 'silvester' }) {
  const ease = Boolean(player.controllerEase);
  const timeLimit =
    (player.difficulty === 'junior' ? 28 : player.difficulty === 'normal' ? 22 : 17) +
    (ease ? 6 : 0);

  const deck = useMemo(() => {
    const base = theme === 'silvester' ? SILV_PAIR_ICONS : XMAS_PAIR_ICONS;
    return secureShuffle([...base, ...base].map((item, idx) => ({ ...item, uid: `${item.key}-${idx}` })));
  }, [theme]);

  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [cursor, setCursor] = useState(0);
  const [moves, setMoves] = useState(0);
  const [timeLeft, setTimeLeft] = useState(timeLimit);
  const [finished, setFinished] = useState(false);
  const [locked, setLocked] = useState(false);
  const lastSeqRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const finishGame = useCallback(
    (pairsFound: number, totalMoves: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setFinished(true);
      const steps =
        pairsFound === 4
          ? totalMoves <= 6
            ? 3
            : totalMoves <= 8
              ? 2
              : 1
          : pairsFound >= 2
            ? 1
            : 0;
      if (steps > 0) soundEngine.playSuccessChord();
      else soundEngine.playFailSoft();
      window.setTimeout(
        () => onComplete(steps, getBonusLabel(steps, theme === 'silvester')),
        1250
      );
    },
    [onComplete, theme]
  );

  useEffect(() => {
    if (finished) return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          finishGame(matched.length / 2, moves);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [finished, finishGame, matched.length, moves]);

  const pickCard = useCallback(
    (idx: number) => {
      if (finished || locked || matched.includes(idx) || flipped.includes(idx)) return;
      soundEngine.playUiNav();
      const next = [...flipped, idx];
      setFlipped(next);
      if (next.length === 2) {
        const nextMoves = moves + 1;
        setMoves(nextMoves);
        setLocked(true);
        const [a, b] = next;
        if (deck[a].key === deck[b].key) {
          soundEngine.playMinigameHit(2);
          const nextMatched = [...matched, a, b];
          window.setTimeout(() => {
            setMatched(nextMatched);
            setFlipped([]);
            setLocked(false);
            if (nextMatched.length === deck.length) {
              finishGame(4, nextMoves);
            }
          }, 340);
        } else {
          window.setTimeout(() => {
            setFlipped([]);
            setLocked(false);
          }, 620);
        }
      }
    },
    [deck, finished, flipped, locked, matched, moves, finishGame]
  );

  useEffect(() => {
    if (!inputSignal || finished || lastSeqRef.current === inputSignal.seq) return;
    lastSeqRef.current = inputSignal.seq;
    const { direction, confirm } = inputSignal.event;
    if (direction === 'left') setCursor((c) => (c % 4 === 0 ? c + 3 : c - 1));
    else if (direction === 'right') setCursor((c) => (c % 4 === 3 ? c - 3 : c + 1));
    else if (direction === 'up' || direction === 'down') setCursor((c) => (c + 4) % 8);
    else if (confirm) pickCard(cursor);
  }, [cursor, finished, inputSignal, pickCard]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (finished) return;
      if (e.code === 'ArrowLeft') setCursor((c) => (c % 4 === 0 ? c + 3 : c - 1));
      else if (e.code === 'ArrowRight') setCursor((c) => (c % 4 === 3 ? c - 3 : c + 1));
      else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') setCursor((c) => (c + 4) % 8);
      else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        pickCard(cursor);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cursor, finished, pickCard]);

  const cardBack = theme === 'silvester' ? 'from-[#312E81] to-[#6D28D9]' : 'from-[#14532D] to-[#166534]';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm sm:text-base font-extrabold text-[#1E241E]">
        <span>Párok: {matched.length / 2} / 4</span>
        <span>Lépések: {moves}</span>
        <span className={`inline-flex items-center gap-1 tabular-nums ${timeLeft <= 5 ? 'text-[#DC2626]' : 'text-[#0F766E]'}`}>
          <Clock className="w-4 h-4" /> {timeLeft} mp
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
        {deck.map((card, idx) => {
          const isOpen = flipped.includes(idx) || matched.includes(idx);
          const isMatched = matched.includes(idx);
          const isFocus = cursor === idx && !finished;
          const Icon = card.Icon;
          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => {
                setCursor(idx);
                pickCard(idx);
              }}
              className={`cursor-pointer h-24 sm:h-28 rounded-2xl border-[3px] flex flex-col items-center justify-center gap-1 transition-all duration-200 ${
                isOpen
                  ? isMatched
                    ? 'bg-[#DCFCE7] border-[#16A34A] scale-[0.98]'
                    : 'bg-[#FFFBF2] border-[#F59E0B] scale-105 shadow-md'
                  : `bg-gradient-to-br ${cardBack} border-[#FEF08A]/60 text-[#FEF08A] hover:brightness-110`
              } ${isFocus ? 'ring-4 ring-[#38BDF8]' : ''}`}
            >
              {isOpen ? (
                <>
                  <span
                    className="w-11 h-11 rounded-xl text-white flex items-center justify-center shadow-sm"
                    style={{ backgroundColor: card.bg }}
                  >
                    <Icon className="w-6 h-6" />
                  </span>
                  <span className="text-xs font-extrabold text-[#1E241E]">{card.label}</span>
                </>
              ) : (
                <Sparkles className="w-7 h-7 opacity-85" />
              )}
            </button>
          );
        })}
      </div>
      {finished && (
        <p className="text-center font-display text-xl font-bold text-[#14532D]">
          {matched.length === 8 ? 'Mind a 4 pár megvan!' : 'Lejárt az idő!'}
        </p>
      )}
    </div>
  );
}

export function GiftMemoryGame(props: ExtraMinigameProps) {
  return <PairMatchGame {...props} theme="christmas" />;
}

export function FireworkMatchGame(props: ExtraMinigameProps) {
  return <PairMatchGame {...props} theme="silvester" />;
}

/* =========================================================================
 * CHRISTMAS 12: SNOWFLAKE SPEED MATH (3 rapid rounds!)
 * ========================================================================= */
interface MathRound {
  prompt: string;
  options: number[];
  answer: number;
}

function generateMathRound(difficulty: Player['difficulty']): MathRound {
  const op = difficulty === 'junior' ? (secureRandomInt(0, 1) === 0 ? '+' : '-') : ['+', '-', '×'][secureRandomInt(0, 2)];
  let a = 0;
  let b = 0;
  let answer = 0;
  if (op === '+') {
    const max = difficulty === 'junior' ? 12 : difficulty === 'normal' ? 28 : 55;
    a = secureRandomInt(3, max);
    b = secureRandomInt(2, max);
    answer = a + b;
  } else if (op === '-') {
    const max = difficulty === 'junior' ? 14 : difficulty === 'normal' ? 35 : 65;
    a = secureRandomInt(6, max);
    b = secureRandomInt(2, a - 1);
    answer = a - b;
  } else {
    const max = difficulty === 'normal' ? 9 : 12;
    a = secureRandomInt(3, max);
    b = secureRandomInt(2, max);
    answer = a * b;
  }
  const set = new Set<number>([answer]);
  while (set.size < 4) {
    const offset = secureRandomInt(1, Math.max(4, Math.round(Math.abs(answer) * 0.25) + 2));
    const candidate = Math.max(0, answer + (secureRandomInt(0, 1) === 0 ? offset : -offset));
    set.add(candidate);
  }
  return {
    prompt: `${a} ${op} ${b} = ?`,
    options: secureShuffle(Array.from(set)),
    answer,
  };
}

export function SnowflakeMathGame({ player, inputSignal, onComplete }: ExtraMinigameProps) {
  const perRoundSec = (player.difficulty === 'junior' ? 10 : player.difficulty === 'normal' ? 8 : 6) + (player.controllerEase ? 3 : 0);
  const [rounds] = useState<MathRound[]>(() => [
    generateMathRound(player.difficulty),
    generateMathRound(player.difficulty),
    generateMathRound(player.difficulty),
  ]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [timeLeft, setTimeLeft] = useState(perRoundSec);
  const [feedback, setFeedback] = useState<'none' | 'ok' | 'bad'>('none');
  const lastSeqRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  const current = rounds[idx];

  const advance = useCallback(
    (isCorrect: boolean) => {
      if (feedback !== 'none' || doneRef.current) return;
      const nextScore = score + (isCorrect ? 1 : 0);
      setScore(nextScore);
      setFeedback(isCorrect ? 'ok' : 'bad');
      if (isCorrect) soundEngine.playMinigameHit(2);
      else soundEngine.playFailSoft();

      window.setTimeout(() => {
        if (idx >= 2) {
          doneRef.current = true;
          const steps = nextScore;
          if (steps > 0) soundEngine.playSuccessChord();
          onComplete(steps, getBonusLabel(steps, false));
        } else {
          setIdx((p) => p + 1);
          setCursor(0);
          setTimeLeft(perRoundSec);
          setFeedback('none');
        }
      }, 650);
    },
    [feedback, idx, onComplete, perRoundSec, score]
  );

  useEffect(() => {
    if (feedback !== 'none' || doneRef.current) return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          advance(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [advance, feedback]);

  useEffect(() => {
    if (!inputSignal || feedback !== 'none' || lastSeqRef.current === inputSignal.seq) return;
    lastSeqRef.current = inputSignal.seq;
    const { direction, confirm } = inputSignal.event;
    if (direction === 'left') setCursor((c) => (c % 2 === 0 ? c + 1 : c - 1));
    else if (direction === 'right') setCursor((c) => (c % 2 === 1 ? c - 1 : c + 1));
    else if (direction === 'up' || direction === 'down') setCursor((c) => (c + 2) % 4);
    else if (confirm) advance(current.options[cursor] === current.answer);
  }, [advance, current, cursor, feedback, inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (feedback !== 'none') return;
      if (e.code === 'ArrowLeft') setCursor((c) => (c % 2 === 0 ? c + 1 : c - 1));
      else if (e.code === 'ArrowRight') setCursor((c) => (c % 2 === 1 ? c - 1 : c + 1));
      else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') setCursor((c) => (c + 2) % 4);
      else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        advance(current.options[cursor] === current.answer);
      } else if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
        const pick = Number(e.code.replace('Digit', '')) - 1;
        setCursor(pick);
        advance(current.options[pick] === current.answer);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, current, cursor, feedback]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm font-extrabold text-[#1E241E]">
        <span>Feladvány: {idx + 1} / 3</span>
        <span>Helyes: {score}</span>
        <span className={`inline-flex items-center gap-1 tabular-nums ${timeLeft <= 3 ? 'text-[#DC2626]' : 'text-[#0284C7]'}`}>
          <Clock className="w-4 h-4" /> {timeLeft} mp
        </span>
      </div>
      <div
        className={`rounded-2xl border-[3px] px-5 py-6 text-center transition-colors ${
          feedback === 'ok'
            ? 'bg-[#DCFCE7] border-[#16A34A] animate-answer-correct'
            : feedback === 'bad'
              ? 'bg-[#FEE2E2] border-[#DC2626] animate-answer-wrong'
              : 'bg-[#EFF6FF] border-[#93C5FD]'
        }`}
      >
        <div className="inline-flex items-center gap-3 font-display text-4xl sm:text-5xl font-bold text-[#1E3A8A] tabular-nums">
          <Snowflake className="w-8 h-8 text-[#0284C7]" />
          {current.prompt}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {current.options.map((opt, oIdx) => (
          <button
            key={`${idx}-${opt}`}
            type="button"
            disabled={feedback !== 'none'}
            onClick={() => {
              setCursor(oIdx);
              advance(opt === current.answer);
            }}
            className={`cursor-pointer rounded-2xl border-[3px] py-3.5 font-display text-2xl sm:text-3xl font-bold tabular-nums transition-all ${
              feedback !== 'none' && opt === current.answer
                ? 'bg-[#16A34A] border-[#14532D] text-white'
                : 'bg-[#FFFBF2] hover:bg-[#FEF3C7] border-[#C9B99B] text-[#1E241E]'
            } ${cursor === oIdx && feedback === 'none' ? 'ring-4 ring-[#0284C7]' : ''}`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}

/* =========================================================================
 * SILVESTER 12: ODD SYMBOL SPOTTER (3 fast rounds!)
 * ========================================================================= */
const ODD_SETS = [
  { main: Star, odd: Sparkles, color: '#D97706' },
  { main: Rocket, odd: Flame, color: '#E11D48' },
  { main: PartyPopper, odd: Crown, color: '#7C3AED' },
  { main: Music, odd: Bell, color: '#0284C7' },
];

export function OddSymbolGame({ player, inputSignal, onComplete }: ExtraMinigameProps) {
  const perRoundSec = (player.difficulty === 'junior' ? 9 : player.difficulty === 'normal' ? 7 : 5) + (player.controllerEase ? 3 : 0);
  const [rounds] = useState(() =>
    Array.from({ length: 3 }).map(() => {
      const set = ODD_SETS[secureRandomInt(0, ODD_SETS.length - 1)];
      return { set, oddIndex: secureRandomInt(0, 8) };
    })
  );
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [cursor, setCursor] = useState(4);
  const [timeLeft, setTimeLeft] = useState(perRoundSec);
  const [feedback, setFeedback] = useState<'none' | 'ok' | 'bad'>('none');
  const lastSeqRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  const cur = rounds[idx];

  const choose = useCallback(
    (cell: number) => {
      if (feedback !== 'none' || doneRef.current) return;
      const isOk = cell === cur.oddIndex;
      const nextScore = score + (isOk ? 1 : 0);
      setScore(nextScore);
      setFeedback(isOk ? 'ok' : 'bad');
      if (isOk) soundEngine.playMinigameHit(2);
      else soundEngine.playFailSoft();

      window.setTimeout(() => {
        if (idx >= 2) {
          doneRef.current = true;
          if (nextScore > 0) soundEngine.playSuccessChord();
          onComplete(nextScore, getBonusLabel(nextScore, true));
        } else {
          setIdx((p) => p + 1);
          setCursor(4);
          setTimeLeft(perRoundSec);
          setFeedback('none');
        }
      }, 650);
    },
    [cur.oddIndex, feedback, idx, onComplete, perRoundSec, score]
  );

  useEffect(() => {
    if (feedback !== 'none' || doneRef.current) return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          choose(-1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [choose, feedback]);

  useEffect(() => {
    if (!inputSignal || feedback !== 'none' || lastSeqRef.current === inputSignal.seq) return;
    lastSeqRef.current = inputSignal.seq;
    const { direction, confirm } = inputSignal.event;
    if (direction === 'left') setCursor((c) => (c % 3 === 0 ? c + 2 : c - 1));
    else if (direction === 'right') setCursor((c) => (c % 3 === 2 ? c - 2 : c + 1));
    else if (direction === 'up') setCursor((c) => (c - 3 + 9) % 9);
    else if (direction === 'down') setCursor((c) => (c + 3) % 9);
    else if (confirm) choose(cursor);
  }, [choose, cursor, feedback, inputSignal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (feedback !== 'none') return;
      if (e.code === 'ArrowLeft') setCursor((c) => (c % 3 === 0 ? c + 2 : c - 1));
      else if (e.code === 'ArrowRight') setCursor((c) => (c % 3 === 2 ? c - 2 : c + 1));
      else if (e.code === 'ArrowUp') setCursor((c) => (c - 3 + 9) % 9);
      else if (e.code === 'ArrowDown') setCursor((c) => (c + 3) % 9);
      else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        choose(cursor);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choose, cursor, feedback]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm font-extrabold text-[#1E241E]">
        <span>Kör: {idx + 1} / 3</span>
        <span>Találat: {score}</span>
        <span className={`inline-flex items-center gap-1 tabular-nums ${timeLeft <= 2 ? 'text-[#DC2626]' : 'text-[#7C3AED]'}`}>
          <Clock className="w-4 h-4" /> {timeLeft} mp
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {Array.from({ length: 9 }).map((_, cell) => {
          const isOdd = cell === cur.oddIndex;
          const Icon = isOdd ? cur.set.odd : cur.set.main;
          return (
            <button
              key={`${idx}-${cell}`}
              type="button"
              disabled={feedback !== 'none'}
              onClick={() => {
                setCursor(cell);
                choose(cell);
              }}
              className={`cursor-pointer h-20 sm:h-24 rounded-2xl border-[3px] flex items-center justify-center transition-all ${
                feedback !== 'none' && isOdd
                  ? 'bg-[#DCFCE7] border-[#16A34A] scale-105'
                  : 'bg-[#1E1B4B] border-[#6366F1]/50 hover:border-[#FDE047]'
              } ${cursor === cell && feedback === 'none' ? 'ring-4 ring-[#FDE047] scale-105' : ''}`}
            >
              <Icon
                className="w-9 h-9"
                style={{ color: feedback !== 'none' && isOdd ? '#16A34A' : cur.set.color }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
