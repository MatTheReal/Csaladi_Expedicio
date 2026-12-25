import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Hand, MessageCircle, Music, Pencil, Play, XCircle } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ACTIVITY_MODE_META, DIFFICULTY_META } from '../data/content';
import type { ActivityItem, GamepadInputEvent, Player } from '../types/game';
import { PawnIcon } from './PawnIcon';
import { AnswerBurstFX } from './AnswerBurstFX';

interface ActivityCardProps {
  player: Player;
  otherPlayers: Player[];
  item: ActivityItem;
  inputSignal: { seq: number; event: GamepadInputEvent } | null;
  onComplete: (helperId: string | null) => void;
}

const TOTAL_SECONDS = 45;

export function ActivityCard({
  player,
  otherPlayers,
  item,
  inputSignal,
  onComplete,
}: ActivityCardProps) {
  // Starts in 'blindfold' so the active player (who rolled) closes their eyes BEFORE the word appears!
  const [phase, setPhase] = useState<'blindfold' | 'ready' | 'running' | 'pick_guesser' | 'failed'>('blindfold');
  const [revealed, setRevealed] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const [selectedGuesserIdx, setSelectedGuesserIdx] = useState(0);
  const [runningActionIdx, setRunningActionIdx] = useState<0 | 1>(0);
  const secondsRef = useRef<number>(TOTAL_SECONDS);
  const phaseEnteredAtRef = useRef<number>(performance.now());

  const enterPhase = (next: 'blindfold' | 'ready' | 'running' | 'pick_guesser' | 'failed') => {
    phaseEnteredAtRef.current = performance.now();
    setPhase(next);
  };

  const modeMeta = ACTIVITY_MODE_META[item.mode];

  const ModeIcon =
    item.mode === 'mutogatas'
      ? Hand
      : item.mode === 'koruliras'
        ? MessageCircle
        : item.mode === 'rajzolas'
          ? Pencil
          : Music;

  // Countdown timer loop — side effects safely outside state updater
  useEffect(() => {
    if (phase !== 'running') return;
    secondsRef.current = TOTAL_SECONDS;
    setSecondsLeft(TOTAL_SECONDS);
    const interval = window.setInterval(() => {
      const next = secondsRef.current - 1;
      secondsRef.current = Math.max(0, next);
      if (next <= 0) {
        window.clearInterval(interval);
        setSecondsLeft(0);
        soundEngine.playTimerEnd();
        enterPhase('failed');
        return;
      }
      setSecondsLeft(next);
      if (next <= 10) {
        soundEngine.playTimerTick(next);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [phase]);

  const handleRevealWord = () => {
    soundEngine.playUiNav();
    setRevealed(true);
    enterPhase('ready');
  };

  const handleStartTimer = () => {
    soundEngine.playUiNav();
    enterPhase('running');
  };

  const handleGuessed = () => {
    soundEngine.playSuccessChord();
    if (player.isTeam) {
      onComplete(player.id);
      return;
    }
    setSelectedGuesserIdx(0);
    enterPhase('pick_guesser');
  };

  const handleFail = () => {
    soundEngine.playFailSoft();
    enterPhase('failed');
  };

  // Gamepad input with short transition guard
  useEffect(() => {
    if (!inputSignal) return;
    const { direction, confirm, cancel, alt } = inputSignal.event;
    const elapsed = performance.now() - phaseEnteredAtRef.current;

    if (phase === 'blindfold') {
      if (confirm && elapsed >= 400) handleRevealWord();
    } else if (phase === 'ready') {
      if (confirm && elapsed >= 450) handleStartTimer();
      else if (alt) setRevealed((r) => !r);
    } else if (phase === 'running') {
      if (direction === 'left' || direction === 'right' || direction === 'up' || direction === 'down') {
        soundEngine.playUiNav();
        setRunningActionIdx((prev) => (prev === 0 ? 1 : 0));
      } else if (confirm && elapsed >= 400) {
        if (runningActionIdx === 0) handleGuessed();
        else handleFail();
      } else if (cancel) handleFail();
      else if (alt) setRevealed((r) => !r);
    } else if (phase === 'pick_guesser') {
      if (direction === 'left' || direction === 'up') {
        soundEngine.playUiNav();
        setSelectedGuesserIdx((i) => (i + otherPlayers.length - 1) % otherPlayers.length);
      } else if (direction === 'right' || direction === 'down') {
        soundEngine.playUiNav();
        setSelectedGuesserIdx((i) => (i + 1) % otherPlayers.length);
      } else if (confirm && elapsed >= 350 && otherPlayers[selectedGuesserIdx]) {
        onComplete(otherPlayers[selectedGuesserIdx].id);
      }
    } else if (phase === 'failed') {
      if (confirm && elapsed >= 350) onComplete(null);
    }
  }, [inputSignal]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase === 'blindfold' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        handleRevealWord();
      } else if (phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        handleStartTimer();
      } else if (phase === 'running') {
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') {
          e.preventDefault();
          soundEngine.playUiNav();
          setRunningActionIdx((prev) => (prev === 0 ? 1 : 0));
        } else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (runningActionIdx === 0) handleGuessed();
          else handleFail();
        } else if (e.code === 'Escape') {
          handleFail();
        }
      } else if (phase === 'pick_guesser') {
        if (e.code === 'ArrowLeft' || e.code === 'ArrowUp' || e.code === 'KeyA') {
          e.preventDefault();
          setSelectedGuesserIdx((i) => (i + otherPlayers.length - 1) % otherPlayers.length);
        } else if (e.code === 'ArrowRight' || e.code === 'ArrowDown' || e.code === 'KeyD') {
          e.preventDefault();
          setSelectedGuesserIdx((i) => (i + 1) % otherPlayers.length);
        } else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (otherPlayers[selectedGuesserIdx]) {
            onComplete(otherPlayers[selectedGuesserIdx].id);
          }
        }
      } else if (phase === 'failed' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        onComplete(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const progress = secondsLeft / TOTAL_SECONDS;
  const ringCircumference = 2 * Math.PI * 52;
  const isUrgent = secondsLeft <= 10 && phase === 'running';
  const isCritical = secondsLeft <= 3 && phase === 'running';

  return (
    <div
      className={`relative space-y-3.5 sm:space-y-4 ${
        phase === 'pick_guesser'
          ? 'animate-answer-correct'
          : phase === 'failed'
            ? 'animate-answer-wrong'
            : ''
      }`}
    >
      {phase === 'pick_guesser' && <AnswerBurstFX outcome="correct" />}
      {phase === 'failed' && <AnswerBurstFX outcome="wrong" />}

      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#E5DAC2] pb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-sm shrink-0"
            style={{ backgroundColor: modeMeta.accent }}
          >
            <ModeIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold truncate" style={{ color: modeMeta.accent }}>
              Activity · {modeMeta.label} · {DIFFICULTY_META[player.difficulty].label} szint
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E241E] leading-tight truncate">
              {phase === 'blindfold'
                ? 'Készüljetek a magyarázáshoz!'
                : modeMeta.instruction}
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <PawnIcon theme={player.colorTheme} size={30} />
          <span className="font-extrabold text-sm sm:text-base text-[#1E241E] hidden sm:inline">
            {player.name}
          </span>
        </div>
      </div>

      {/* STEP 1: Blindfold privacy warning BEFORE showing the secret word! */}
      {phase === 'blindfold' ? (
        <div className="rounded-2xl bg-[#163125] border-[3px] border-[#F59E0B] px-5 sm:px-8 py-6 sm:py-8 text-center space-y-4 text-[#FFFBF2] shadow-lg">
          <div className="mx-auto w-16 h-16 rounded-full bg-[#F59E0B]/20 border-2 border-[#FCD34D] flex items-center justify-center">
            <EyeOff className="w-9 h-9 text-[#FDE68A]" />
          </div>

          <div className="space-y-1.5">
            <h3 className="font-display text-2xl sm:text-4xl font-bold text-[#FDE68A] tracking-tight">
              {player.name}, hunyd be a szemed!
            </h3>
            <p className="text-base sm:text-xl font-semibold text-[#E2ECE6] max-w-2xl mx-auto leading-snug">
              Ne nézz a képernyőre! A többiek fogják elmagyarázni és bemutatni neked a feladványt ({modeMeta.label}, 45 mp).
            </p>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={handleRevealWord}
              className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2.5 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] active:scale-[0.98] border-2 border-[#FFFBF2] text-white font-extrabold text-base sm:text-xl px-7 py-3 shadow-xl transition-all"
            >
              <Eye className="w-5 h-5" />
              Csukva van a szeme — Mutasd a szót!
            </button>
          </div>
        </div>
      ) : phase !== 'pick_guesser' ? (
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] items-center gap-4">
          {/* Prompt card — ONLY visible for the other players! */}
          <div className="rounded-2xl bg-[#F7F0DC] border-2 border-[#D7C9AB] px-5 py-5 text-center space-y-2.5">
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <span className="text-xs sm:text-sm font-bold text-[#5C4B3B]">
                Csak a többiek nézzék · {player.name} csukott szemmel találgat!
              </span>
              <button
                type="button"
                onClick={() => setRevealed((r) => !r)}
                className="focus-ring cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-lg bg-[#FFFBF2] border border-[#CBBBA0] text-[#45382B] hover:bg-[#EFE2C1]"
              >
                {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {revealed ? 'Elrejtés' : 'Mutatás'}
              </button>
            </div>
            {revealed ? (
              <>
                <p className="font-display text-3xl sm:text-4xl font-bold text-[#1E241E] tracking-tight">
                  {item.prompt}
                </p>
                <p className="text-xs sm:text-sm text-[#6A5A48]">Tipp a többieknek: {item.hint}</p>
              </>
            ) : (
              <p className="font-display text-2xl sm:text-3xl font-bold text-[#8A7A65] py-3">
                Csak a segítők nézzék meg!
              </p>
            )}
          </div>

          {/* 45s SVG countdown ring */}
          <div className="flex flex-col items-center justify-center shrink-0">
            <div className="relative w-28 h-28 sm:w-32 sm:h-32">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <circle cx="60" cy="60" r="52" fill="none" stroke="#E5DAC2" strokeWidth="10" />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke={isCritical ? '#DC2626' : isUrgent ? '#EA580C' : '#0D9488'}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - progress)}
                  style={{ transition: 'stroke-dashoffset 0.35s linear' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  className={`text-3xl sm:text-4xl font-extrabold tabular-nums ${
                    isCritical ? 'text-[#DC2626]' : isUrgent ? 'text-[#EA580C]' : 'text-[#1E241E]'
                  }`}
                >
                  {secondsLeft}
                </span>
                <span className="text-xs font-bold text-[#5C4B3B]">mp</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#16A34A] p-4 sm:p-5 space-y-3.5">
          <div className="text-center">
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#14532D]">
              Ki magyarázott / segített a legjobban?
            </h3>
            <p className="text-sm sm:text-base text-[#166534]">
              {player.name} kap <strong>+2 bónuszlépést</strong>, a segítő játékos pedig <strong>+1 bónuszlépést</strong>!
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {otherPlayers.map((p, idx) => {
              const focused = idx === selectedGuesserIdx;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onComplete(p.id)}
                  className={`focus-ring cursor-pointer flex items-center gap-2.5 rounded-xl border-2 px-3.5 py-2.5 font-extrabold text-base transition-all ${
                    focused
                      ? 'bg-white border-[#16A34A] text-[#14532D] gamepad-focused scale-[1.02]'
                      : 'bg-white/80 border-[#BBF7D0] text-[#1E241E] hover:bg-white'
                  }`}
                >
                  <PawnIcon theme={p.colorTheme} size={30} />
                  <span className="truncate">{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Action buttons */}
      {phase === 'ready' && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleStartTimer}
            className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-extrabold text-lg px-7 py-3 shadow-sm"
          >
            <Play className="w-5 h-5 fill-current" />
            Időzítő indítása (45 mp)
          </button>
        </div>
      )}

      {phase === 'running' && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleGuessed}
            className={`focus-ring cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-base sm:text-lg px-6 py-3 transition-all ${
              runningActionIdx === 0 ? 'gamepad-focused scale-[1.02]' : ''
            }`}
          >
            <CheckCircle2 className="w-5 h-5" />
            {player.isTeam ? 'Kitaláltuk! (+2)' : 'Kitalálta! (+2 / +1)'}
          </button>
          <button
            type="button"
            onClick={handleFail}
            className={`focus-ring cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#EFE5CD] hover:bg-[#E1D2B1] text-[#3B2E22] font-bold text-base px-5 py-3 transition-all ${
              runningActionIdx === 1 ? 'gamepad-focused scale-[1.02]' : ''
            }`}
          >
            <XCircle className="w-5 h-5" />
            Nem sikerült
          </button>
        </div>
      )}

      {phase === 'failed' && (
        <div className="rounded-xl bg-[#FEF2F2] border-2 border-[#DC2626] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[#7F1D1D]">
          <p className="font-extrabold text-base sm:text-lg">
            Lejárt az idő vagy passzoltátok — most nem jár bónuszlépés (+0).
          </p>
          <button
            type="button"
            onClick={() => onComplete(null)}
            className="focus-ring gamepad-focused cursor-pointer shrink-0 rounded-xl bg-[#1E241E] hover:bg-[#313B31] text-[#FFFBF2] font-extrabold text-base px-5 py-2.5"
          >
            Tovább
          </button>
        </div>
      )}
    </div>
  );
}
