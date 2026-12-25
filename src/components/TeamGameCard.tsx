import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Flame, Play, Shield, Trophy, Users, XCircle } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import type { GamepadInputEvent, Player, TeamGameData } from '../types/game';
import { PawnIcon } from './PawnIcon';

interface TeamGameCardProps {
  activeTeam: Player;
  otherTeam: Player;
  game: TeamGameData;
  inputSignal: { seq: number; event: GamepadInputEvent } | null;
  onComplete: (winnerTeamId: string | null) => void;
}

export function TeamGameCard({
  activeTeam,
  otherTeam,
  game,
  inputSignal,
  onComplete,
}: TeamGameCardProps) {
  const isVersus = game.kind === 'versus';
  const totalSec = game.timerSeconds;
  const [phase, setPhase] = useState<'ready' | 'running' | 'pick_result'>('ready');
  const [secondsLeft, setSecondsLeft] = useState(totalSec);
  // coop: 0 = success, 1 = fail | versus: 0 = activeTeam, 1 = otherTeam, 2 = tie
  const [focusIdx, setFocusIdx] = useState(0);
  const secondsRef = useRef(totalSec);
  const phaseEnteredAtRef = useRef(performance.now());

  const enterPhase = (next: 'ready' | 'running' | 'pick_result') => {
    phaseEnteredAtRef.current = performance.now();
    if (next === 'ready') {
      secondsRef.current = totalSec;
      setSecondsLeft(totalSec);
    }
    setFocusIdx(0);
    setPhase(next);
  };

  useEffect(() => {
    if (phase !== 'running') return;
    secondsRef.current = totalSec;
    setSecondsLeft(totalSec);
    const interval = window.setInterval(() => {
      const next = secondsRef.current - 1;
      secondsRef.current = Math.max(0, next);
      if (next <= 0) {
        window.clearInterval(interval);
        setSecondsLeft(0);
        soundEngine.playTimerEnd();
        enterPhase('pick_result');
        return;
      }
      setSecondsLeft(next);
      if (next <= 10) {
        soundEngine.playTimerTick(next);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [phase, totalSec]);

  const confirmResult = (idx: number) => {
    if (!isVersus) {
      if (idx === 0) {
        soundEngine.playSuccessChord();
        onComplete(activeTeam.id);
      } else {
        soundEngine.playFailSoft();
        onComplete(null);
      }
      return;
    }

    if (idx === 0) {
      soundEngine.playSuccessChord();
      onComplete(activeTeam.id);
    } else if (idx === 1) {
      soundEngine.playSuccessChord();
      onComplete(otherTeam.id);
    } else {
      soundEngine.playUiNav();
      onComplete(null);
    }
  };

  const optionCount = isVersus ? 3 : 2;

  useEffect(() => {
    if (!inputSignal) return;
    const { direction, confirm } = inputSignal.event;
    const elapsed = performance.now() - phaseEnteredAtRef.current;

    if (phase === 'ready') {
      if (confirm && elapsed >= 900) {
        soundEngine.playUiNav();
        enterPhase('running');
      }
      return;
    }
    if (phase === 'running') {
      if (confirm && elapsed >= 500) {
        soundEngine.playUiNav();
        enterPhase('pick_result');
      }
      return;
    }
    if (direction === 'left' || direction === 'up') {
      soundEngine.playUiNav();
      setFocusIdx((i) => (i + optionCount - 1) % optionCount);
    } else if (direction === 'right' || direction === 'down') {
      soundEngine.playUiNav();
      setFocusIdx((i) => (i + 1) % optionCount);
    } else if (confirm && elapsed >= 450) {
      confirmResult(focusIdx);
    }
  }, [inputSignal]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const elapsed = performance.now() - phaseEnteredAtRef.current;
      if (phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        if (elapsed < 900) return;
        soundEngine.playUiNav();
        enterPhase('running');
      } else if (phase === 'running' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        if (elapsed < 500) return;
        soundEngine.playUiNav();
        enterPhase('pick_result');
      } else if (phase === 'pick_result') {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          soundEngine.playUiNav();
          setFocusIdx((i) => (i + optionCount - 1) % optionCount);
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          soundEngine.playUiNav();
          setFocusIdx((i) => (i + 1) % optionCount);
        } else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (elapsed < 450) return;
          confirmResult(focusIdx);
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
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#E5DAC2] pb-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0F766E] to-[#115E59] text-[#FEF08A] flex items-center justify-center shadow-sm shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-[#0F766E] tracking-wide uppercase">
              {isVersus ? 'Csapat-párbaj · Mindkét csapat!' : 'Közös csapatjáték · Összjáték!'}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E241E] leading-tight">
              {game.title}
            </h2>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 rounded-xl bg-[#ECFDF5] border border-[#10B981] px-3 py-1.5 font-extrabold text-xs text-[#065F46] shrink-0">
          <Trophy className="w-3.5 h-3.5" />
          Jutalom: +2 lépés
        </div>
      </div>

      {/* Team showcase banner */}
      {isVersus ? (
        <div className="rounded-2xl border-[3px] border-[#0F766E] bg-gradient-to-r from-[#163125] via-[#0F4C5C] to-[#1E3A8A] p-3.5 sm:p-4 text-[#FFFBF2] shadow-md">
          <div className="flex items-center justify-between gap-3 sm:gap-5">
            {[activeTeam, otherTeam].map((team, idx) => (
              <div key={team.id} className="contents">
                <div className="flex-1 flex flex-col items-center text-center gap-1 min-w-0">
                  <div className="p-1.5 rounded-full bg-white/15 ring-2 ring-[#FDE68A]/70">
                    <PawnIcon theme={team.colorTheme} size={38} />
                  </div>
                  <span className="font-display text-lg sm:text-xl font-bold truncate max-w-full">
                    {team.name}
                  </span>
                  {team.members && team.members.length > 0 && (
                    <span className="text-xs font-semibold text-[#FEF3C7] truncate max-w-full">
                      {team.members.join(' · ')}
                    </span>
                  )}
                </div>
                {idx === 0 && (
                  <div className="shrink-0 w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-br from-[#FCD34D] to-[#D97706] border-[3px] border-[#FFFBF2] flex items-center justify-center shadow-[0_0_20px_rgba(250,204,21,0.5)]">
                    <span className="font-display text-lg sm:text-xl font-black text-[#451A03]">VS</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div
          className="rounded-2xl border-[3px] border-[#FFFBF2] p-3.5 sm:p-4 text-[#FFFBF2] shadow-md flex flex-col sm:flex-row items-center justify-center gap-3 text-center sm:text-left"
          style={{
            background: `linear-gradient(135deg, ${activeTeam.colorTheme.darkHex} 0%, ${activeTeam.colorTheme.hex} 65%, ${activeTeam.colorTheme.darkHex} 100%)`,
          }}
        >
          <div className="rounded-full bg-[#FFFBF2] p-1.5 shadow-md">
            <PawnIcon theme={activeTeam.colorTheme} size={40} />
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#FEF08A]">
              Következő csapatfeladat
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-bold leading-tight">{activeTeam.name}</h3>
            {activeTeam.members && activeTeam.members.length > 0 && (
              <p className="text-xs sm:text-sm font-bold text-[#FFFBF2]/92">
                Tagok: {activeTeam.members.join(' · ')}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Rules */}
      <div className="rounded-2xl bg-[#F7F0DC] border-2 border-[#D7C9AB] px-4 py-3.5 space-y-1.5 text-center">
        <p className="text-xs sm:text-sm font-extrabold text-[#0F766E] flex items-center justify-center gap-1.5">
          <Flame className="w-4 h-4" />
          {game.tagline}
        </p>
        <p className="text-base sm:text-xl font-bold text-[#1E241E] leading-snug">{game.rules}</p>
        {game.bonusPrompt && (
          <p className="text-xs sm:text-sm font-semibold text-[#5C4B3B]">
            „{game.bonusPrompt}”
          </p>
        )}
      </div>

      {/* Timer & Start / Stop */}
      {phase !== 'pick_result' && (
        <div className="flex flex-col items-center gap-3">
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
                  isCritical ? 'bg-[#DC2626]' : isUrgent ? 'bg-[#EA580C]' : 'bg-[#0F766E]'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, progress * 100))}%` }}
              />
            </div>
          </div>

          {phase === 'ready' ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-xs sm:text-sm font-bold text-[#5C4B3B]">
                Először olvassátok el nyugodtan a szabályokat! A visszaszámlálás csak a Start után indul el.
              </p>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiNav();
                  enterPhase('running');
                }}
                className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] active:scale-[0.98] text-white font-extrabold text-lg sm:text-xl px-8 py-3 shadow-lg transition-transform"
              >
                <Play className="w-5 h-5 fill-current" />
                Start — Csapatjáték indítása ({totalSec} mp)
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiNav();
                enterPhase('pick_result');
              }}
              className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-lg px-8 py-3 shadow-md"
            >
              {isVersus ? 'Megvan a győztes csapat!' : 'Végeztünk — Értékelés!'}
            </button>
          )}
        </div>
      )}

      {/* Result picker */}
      {phase === 'pick_result' && (
        <div className="space-y-4">
          <p className="text-center text-base sm:text-lg font-extrabold text-[#163125]">
            {isVersus
              ? 'Melyik csapat nyerte meg a feladatot?'
              : `Sikerült a csapatjáték a(z) ${activeTeam.name} csapatnak?`}
          </p>

          {isVersus ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <button
                type="button"
                onClick={() => confirmResult(0)}
                className={`focus-ring cursor-pointer flex items-center justify-center gap-3 rounded-2xl border-[3px] px-4 py-4 font-extrabold text-lg transition-all ${
                  focusIdx === 0
                    ? 'bg-[#DCFCE7] border-[#16A34A] text-[#14532D] gamepad-focused scale-[1.03]'
                    : 'bg-[#F7F0DC] border-[#D7C9AB] text-[#1E241E] hover:bg-[#EFE2C1]'
                }`}
              >
                <PawnIcon theme={activeTeam.colorTheme} size={32} />
                <span className="truncate">{activeTeam.name} (+2)</span>
              </button>
              <button
                type="button"
                onClick={() => confirmResult(1)}
                className={`focus-ring cursor-pointer flex items-center justify-center gap-3 rounded-2xl border-[3px] px-4 py-4 font-extrabold text-lg transition-all ${
                  focusIdx === 1
                    ? 'bg-[#DCFCE7] border-[#16A34A] text-[#14532D] gamepad-focused scale-[1.03]'
                    : 'bg-[#F7F0DC] border-[#D7C9AB] text-[#1E241E] hover:bg-[#EFE2C1]'
                }`}
              >
                <PawnIcon theme={otherTeam.colorTheme} size={32} />
                <span className="truncate">{otherTeam.name} (+2)</span>
              </button>
              <button
                type="button"
                onClick={() => confirmResult(2)}
                className={`focus-ring cursor-pointer flex items-center justify-center gap-2 rounded-2xl border-[3px] px-4 py-4 font-extrabold text-base transition-all ${
                  focusIdx === 2
                    ? 'bg-[#E2E8F0] border-[#475569] text-[#0F172A] gamepad-focused scale-[1.03]'
                    : 'bg-[#F7F0DC] border-[#D7C9AB] text-[#5C4B3B] hover:bg-[#EFE2C1]'
                }`}
              >
                <Shield className="w-5 h-5" />
                Döntetlen (+0)
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => confirmResult(0)}
                className={`focus-ring cursor-pointer flex items-center justify-center gap-2.5 rounded-2xl border-[3px] px-6 py-4 font-extrabold text-xl transition-all ${
                  focusIdx === 0
                    ? 'bg-[#16A34A] border-[#14532D] text-white gamepad-focused scale-[1.02]'
                    : 'bg-[#DCFCE7] border-[#16A34A] text-[#14532D] hover:bg-[#BBF7D0]'
                }`}
              >
                <CheckCircle2 className="w-6 h-6" />
                Sikerült! (+2 bónuszlépés)
              </button>
              <button
                type="button"
                onClick={() => confirmResult(1)}
                className={`focus-ring cursor-pointer flex items-center justify-center gap-2.5 rounded-2xl border-[3px] px-6 py-4 font-extrabold text-lg transition-all ${
                  focusIdx === 1
                    ? 'bg-[#E2E8F0] border-[#475569] text-[#0F172A] gamepad-focused scale-[1.02]'
                    : 'bg-[#F7F0DC] border-[#D7C9AB] text-[#4B3A2C] hover:bg-[#EFE2C1]'
                }`}
              >
                <XCircle className="w-6 h-6" />
                Most nem sikerült (+0)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
