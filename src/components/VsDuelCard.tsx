import { useEffect, useRef, useState } from 'react';
import { Flame, Play, Shield, Swords, Trophy } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import type { GamepadInputEvent, Player, VsDuelData } from '../types/game';
import { PawnIcon } from './PawnIcon';

interface VsDuelCardProps {
  challenger: Player;
  opponent: Player;
  duel: VsDuelData;
  variant?: 'classic' | 'santa';
  inputSignal: { seq: number; event: GamepadInputEvent } | null;
  onComplete: (winnerId: string | null) => void;
}

export function VsDuelCard({
  challenger,
  opponent,
  duel,
  variant = 'classic',
  inputSignal,
  onComplete,
}: VsDuelCardProps) {
  const isSanta = variant === 'santa';
  const hasTimer = Boolean(duel.timerSeconds && duel.timerSeconds > 0);
  const totalSec = duel.timerSeconds ?? 30;
  const [phase, setPhase] = useState<'ready' | 'running' | 'pick_winner'>('ready');
  const [secondsLeft, setSecondsLeft] = useState(totalSec);
  // 0 = challenger, 1 = opponent, 2 = tie/skip
  const [focusIdx, setFocusIdx] = useState(0);
  const secondsRef = useRef(totalSec);
  const phaseEnteredAtRef = useRef(performance.now());

  const enterPhase = (next: 'ready' | 'running' | 'pick_winner') => {
    phaseEnteredAtRef.current = performance.now();
    if (next === 'ready') {
      secondsRef.current = totalSec;
      setSecondsLeft(totalSec);
    }
    setPhase(next);
  };

  // VS clash sound effect is triggered once in App.tsx when the duel opens.

  // Countdown loop for timed real-life duels — ONLY runs after explicit Start click!
  useEffect(() => {
    if (!hasTimer || phase !== 'running') return;
    secondsRef.current = totalSec;
    setSecondsLeft(totalSec);
    const interval = window.setInterval(() => {
      const next = secondsRef.current - 1;
      secondsRef.current = Math.max(0, next);
      if (next <= 0) {
        window.clearInterval(interval);
        setSecondsLeft(0);
        soundEngine.playTimerEnd();
        enterPhase('pick_winner');
        return;
      }
      setSecondsLeft(next);
      if (next <= 10) {
        soundEngine.playTimerTick(next);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasTimer, phase, totalSec]);

  const confirmSelection = (idx: number) => {
    if (idx === 0) {
      soundEngine.playSuccessChord();
      onComplete(challenger.id);
    } else if (idx === 1) {
      soundEngine.playSuccessChord();
      onComplete(opponent.id);
    } else {
      soundEngine.playUiNav();
      onComplete(null);
    }
  };

  // Gamepad controls (D-pad Left/Right + A confirm) with accidental-press read guard
  useEffect(() => {
    if (!inputSignal) return;
    const { direction, confirm } = inputSignal.event;
    const elapsedSinceEnter = performance.now() - phaseEnteredAtRef.current;

    if (phase === 'ready') {
      if (confirm && elapsedSinceEnter >= 900) {
        soundEngine.playUiNav();
        enterPhase('running');
      }
      return;
    }
    if (phase === 'running') {
      if (confirm && elapsedSinceEnter >= 500) {
        soundEngine.playUiNav();
        enterPhase('pick_winner');
      }
      return;
    }
    if (direction === 'left' || direction === 'up') {
      soundEngine.playUiNav();
      setFocusIdx((i) => (i + 2) % 3);
    } else if (direction === 'right' || direction === 'down') {
      soundEngine.playUiNav();
      setFocusIdx((i) => (i + 1) % 3);
    } else if (confirm && elapsedSinceEnter >= 450) {
      confirmSelection(focusIdx);
    }
  }, [inputSignal]);

  // Keyboard shortcuts with accidental-press read guard
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const elapsedSinceEnter = performance.now() - phaseEnteredAtRef.current;
      if (phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        if (elapsedSinceEnter < 900) return;
        soundEngine.playUiNav();
        enterPhase('running');
      } else if (phase === 'running' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        if (elapsedSinceEnter < 500) return;
        soundEngine.playUiNav();
        enterPhase('pick_winner');
      } else if (phase === 'pick_winner') {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          soundEngine.playUiNav();
          setFocusIdx((i) => (i + 2) % 3);
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          soundEngine.playUiNav();
          setFocusIdx((i) => (i + 1) % 3);
        } else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (elapsedSinceEnter < 450) return;
          confirmSelection(focusIdx);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const progress = secondsLeft / totalSec;
  const isUrgent = secondsLeft <= 10 && phase === 'running';
  const isCritical = secondsLeft <= 3 && phase === 'running';

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* Header banner */}
      <div className="flex items-center justify-between gap-3 border-b border-[#E5DAC2] pb-2.5">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm shrink-0 ${
              isSanta
                ? 'bg-gradient-to-br from-[#F59E0B] via-[#DC2626] to-[#991B1B] text-[#FFFBEB]'
                : 'bg-gradient-to-br from-[#DC2626] to-[#991B1B] text-[#FEF08A]'
            }`}
          >
            <Swords className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-[#B91C1C] tracking-wide uppercase">
              {isSanta
                ? 'A Mikulás VS-játéka · Kontroller nélkül!'
                : 'Élő VS-Párbaj! · Ugyanaz a mező!'}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E241E] leading-tight">
              {duel.title}
            </h2>
          </div>
        </div>
        <div
          className={`hidden sm:flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-extrabold text-xs border shrink-0 ${
            isSanta
              ? 'bg-gradient-to-r from-[#FEF3C7] to-[#FDE68A] border-[#D97706] text-[#78350F] shadow-sm'
              : 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" />
          {isSanta ? 'Győztes: Aranykocka (4–6)!' : 'Győztes: +2 lépés'}
        </div>
      </div>

      {/* Face-off banner */}
      <div className="relative rounded-2xl overflow-hidden border-[3px] border-[#1F4A36] bg-gradient-to-r from-[#7F1D1D] via-[#163125] to-[#1E3A8A] p-3.5 sm:p-4 text-[#FFFBF2] shadow-md">
        <div className="flex items-center justify-between gap-3 sm:gap-5">
          <div className="flex-1 flex flex-col items-center text-center gap-1 min-w-0">
            <div className="p-1.5 rounded-full bg-white/15 ring-2 ring-[#FDE68A]/70">
              <PawnIcon theme={challenger.colorTheme} size={42} />
            </div>
            <span className="font-display text-lg sm:text-2xl font-bold truncate max-w-full">
              {challenger.name}
            </span>
          </div>

          <div className="shrink-0 flex flex-col items-center justify-center">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-[#FCD34D] to-[#D97706] border-[3px] border-[#FFFBF2] flex items-center justify-center shadow-[0_0_24px_rgba(250,204,21,0.55)]">
              <span className="font-display text-xl sm:text-2xl font-black text-[#451A03] tracking-tighter">
                VS
              </span>
            </div>
          </div>

          <div className="flex-1 flex flex-col items-center text-center gap-1 min-w-0">
            <div className="p-1.5 rounded-full bg-white/15 ring-2 ring-[#FDE68A]/70">
              <PawnIcon theme={opponent.colorTheme} size={42} />
            </div>
            <span className="font-display text-lg sm:text-2xl font-bold truncate max-w-full">
              {opponent.name}
            </span>
          </div>
        </div>
      </div>

      {/* Rules panel */}
      <div className="rounded-2xl bg-[#F7F0DC] border-2 border-[#D7C9AB] px-4 py-3.5 space-y-1.5 text-center">
        <p className="text-xs sm:text-sm font-extrabold text-[#B91C1C] flex items-center justify-center gap-1.5">
          <Flame className="w-4 h-4" />
          {duel.tagline}
        </p>
        <p className="text-base sm:text-xl font-bold text-[#1E241E] leading-snug">
          {duel.rules}
        </p>
        {duel.bonusPrompt && (
          <p className="text-xs sm:text-sm font-semibold text-[#5C4B3B]">
            „{duel.bonusPrompt}”
          </p>
        )}
      </div>

      {/* Start / Timer / Finish controls — every VS game always starts via explicit Start click! */}
      {phase !== 'pick_winner' && (
        <div className="flex flex-col items-center gap-3">
          {hasTimer && (
            <div className="w-full max-w-md space-y-1.5">
              <div className="flex items-center justify-between text-sm font-extrabold tabular-nums">
                <span className="text-[#5C4B3B]">Időzítő</span>
                <span
                  className={
                    isCritical
                      ? 'text-[#DC2626] text-xl'
                      : isUrgent
                        ? 'text-[#EA580C] text-xl'
                        : 'text-[#163125] text-xl'
                  }
                >
                  {secondsLeft} mp
                </span>
              </div>
              <div className="h-3 rounded-full bg-[#E5DAC2] overflow-hidden border border-[#CBBBA0]">
                <div
                  className={`h-full transition-all duration-300 ${
                    isCritical ? 'bg-[#DC2626]' : isUrgent ? 'bg-[#EA580C]' : 'bg-[#16A34A]'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, progress * 100))}%` }}
                />
              </div>
            </div>
          )}

          {phase === 'ready' ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-xs sm:text-sm font-bold text-[#5C4B3B]">
                Először olvassátok el nyugodtan a szabályokat! A visszaszámlálás csak a Start gomb után indul el.
              </p>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiNav();
                  enterPhase('running');
                }}
                className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] active:scale-[0.98] text-white font-extrabold text-lg sm:text-xl px-8 py-3 shadow-lg transition-transform"
              >
                <Play className="w-5 h-5 fill-current" />
                {hasTimer ? `Start — Párbaj indítása (${totalSec} mp)` : 'Start — Párbaj indítása!'}
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              {!hasTimer && (
                <p className="text-sm sm:text-base font-extrabold text-[#163125]">
                  A párbaj folyamatban! Ha végeztetek:
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiNav();
                  enterPhase('pick_winner');
                }}
                className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-lg px-8 py-3 shadow-md"
              >
                Megvan a győztes!
              </button>
            </div>
          )}
        </div>
      )}

      {/* Controller-free friendly winner picker */}
      {phase === 'pick_winner' && (
        <div className="space-y-4">
          <p className="text-center text-base sm:text-lg font-extrabold text-[#163125]">
            {isSanta
              ? 'Ki nyerte a Mikulás-játékot? A győztes az Aranykockával (4–6) dobhat!'
              : 'Ki nyerte meg a párbajt?'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <button
              type="button"
              onClick={() => confirmSelection(0)}
              className={`focus-ring cursor-pointer flex items-center justify-center gap-3 rounded-2xl border-[3px] px-4 py-4 font-extrabold text-lg transition-all ${
                focusIdx === 0
                  ? isSanta
                    ? 'bg-[#FEF3C7] border-[#D97706] text-[#78350F] gamepad-focused scale-[1.03]'
                    : 'bg-[#DCFCE7] border-[#16A34A] text-[#14532D] gamepad-focused scale-[1.03]'
                  : 'bg-[#F7F0DC] border-[#D7C9AB] text-[#1E241E] hover:bg-[#EFE2C1]'
              }`}
            >
              <PawnIcon theme={challenger.colorTheme} size={34} />
              <span className="truncate">
                {challenger.name} {isSanta ? '(Aranykocka)' : '(+2)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => confirmSelection(1)}
              className={`focus-ring cursor-pointer flex items-center justify-center gap-3 rounded-2xl border-[3px] px-4 py-4 font-extrabold text-lg transition-all ${
                focusIdx === 1
                  ? isSanta
                    ? 'bg-[#FEF3C7] border-[#D97706] text-[#78350F] gamepad-focused scale-[1.03]'
                    : 'bg-[#DCFCE7] border-[#16A34A] text-[#14532D] gamepad-focused scale-[1.03]'
                  : 'bg-[#F7F0DC] border-[#D7C9AB] text-[#1E241E] hover:bg-[#EFE2C1]'
              }`}
            >
              <PawnIcon theme={opponent.colorTheme} size={34} />
              <span className="truncate">
                {opponent.name} {isSanta ? '(Aranykocka)' : '(+2)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => confirmSelection(2)}
              className={`focus-ring cursor-pointer flex items-center justify-center gap-2 rounded-2xl border-[3px] px-4 py-4 font-extrabold text-base transition-all ${
                focusIdx === 2
                  ? 'bg-[#E2E8F0] border-[#475569] text-[#0F172A] gamepad-focused scale-[1.03]'
                  : 'bg-[#F7F0DC] border-[#D7C9AB] text-[#5C4B3B] hover:bg-[#EFE2C1]'
              }`}
            >
              <Shield className="w-5 h-5" />
              {isSanta ? 'Újra / Döntetlen' : 'Döntetlen (+0)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
