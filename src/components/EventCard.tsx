import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Compass, Play, Sparkles, Wind } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import type { EventCardData, GamepadInputEvent, Player } from '../types/game';
import { PawnIcon } from './PawnIcon';
import { AnswerBurstFX } from './AnswerBurstFX';

interface EventCardProps {
  player: Player;
  otherPlayers: Player[];
  event: EventCardData;
  inputSignal: { seq: number; event: GamepadInputEvent } | null;
  onComplete: (result: { stepDelta?: number; swapWithPlayerId?: string }) => void;
}

export function EventCard({
  player,
  otherPlayers,
  event,
  inputSignal,
  onComplete,
}: EventCardProps) {
  const [swapIdx, setSwapIdx] = useState(0);

  // Családi Joker state (30s, 5 items)
  const [jokerPhase, setJokerPhase] = useState<'ready' | 'running' | 'done' | 'failed'>('ready');
  const [jokerSeconds, setJokerSeconds] = useState(30);
  const [jokerCount, setJokerCount] = useState(0);
  const jokerSecRef = useRef(30);
  const jokerCountRef = useRef(0);

  useEffect(() => {
    if (event.kind === 'tailwind' || event.kind === 'shortcut') {
      soundEngine.playEventWhoosh(true);
    } else if (event.kind === 'headwind') {
      soundEngine.playEventWhoosh(false);
    } else {
      soundEngine.playUiNav();
    }
  }, [event.id]);

  // Joker timer — side effects safely outside state updater
  useEffect(() => {
    if (event.kind !== 'joker' || jokerPhase !== 'running') return;
    jokerSecRef.current = 30;
    setJokerSeconds(30);
    const interval = window.setInterval(() => {
      const next = jokerSecRef.current - 1;
      jokerSecRef.current = Math.max(0, next);
      if (next <= 0) {
        window.clearInterval(interval);
        setJokerSeconds(0);
        soundEngine.playTimerEnd();
        setJokerPhase('failed');
        return;
      }
      setJokerSeconds(next);
      if (next <= 10) {
        soundEngine.playTimerTick(next);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [event.kind, jokerPhase]);

  const handleAddJokerItem = () => {
    if (jokerCountRef.current >= 5) return;
    const next = jokerCountRef.current + 1;
    jokerCountRef.current = next;
    setJokerCount(next);
    soundEngine.playPawnHop(next - 1, false);
    if (next >= 5) {
      soundEngine.playSuccessChord();
      setJokerPhase('done');
    }
  };

  // Gamepad input
  useEffect(() => {
    if (!inputSignal) return;
    const { direction, confirm } = inputSignal.event;

    if (event.kind === 'swap') {
      if (direction === 'left' || direction === 'up') {
        soundEngine.playUiNav();
        setSwapIdx((i) => (i + otherPlayers.length - 1) % otherPlayers.length);
      } else if (direction === 'right' || direction === 'down') {
        soundEngine.playUiNav();
        setSwapIdx((i) => (i + 1) % otherPlayers.length);
      } else if (confirm && otherPlayers[swapIdx]) {
        soundEngine.playEventWhoosh(true);
        onComplete({ swapWithPlayerId: otherPlayers[swapIdx].id });
      }
    } else if (event.kind === 'joker') {
      if (jokerPhase === 'ready' && confirm) {
        setJokerPhase('running');
      } else if (jokerPhase === 'running' && confirm) {
        handleAddJokerItem();
      } else if (jokerPhase === 'done' && confirm) {
        onComplete({ stepDelta: 2 });
      } else if (jokerPhase === 'failed' && confirm) {
        onComplete({ stepDelta: 0 });
      }
    } else if (confirm) {
      onComplete({ stepDelta: event.stepDelta ?? 0 });
    }
  }, [inputSignal]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (event.kind === 'swap') {
        if (e.code === 'ArrowLeft' || e.code === 'ArrowUp' || e.code === 'KeyA') {
          e.preventDefault();
          setSwapIdx((i) => (i + otherPlayers.length - 1) % otherPlayers.length);
        } else if (e.code === 'ArrowRight' || e.code === 'ArrowDown' || e.code === 'KeyD') {
          e.preventDefault();
          setSwapIdx((i) => (i + 1) % otherPlayers.length);
        } else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (otherPlayers[swapIdx]) {
            soundEngine.playEventWhoosh(true);
            onComplete({ swapWithPlayerId: otherPlayers[swapIdx].id });
          }
        }
      } else if (event.kind === 'joker') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (jokerPhase === 'ready') setJokerPhase('running');
          else if (jokerPhase === 'running') handleAddJokerItem();
          else if (jokerPhase === 'done') onComplete({ stepDelta: 2 });
          else onComplete({ stepDelta: 0 });
        }
      } else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        onComplete({ stepDelta: event.stepDelta ?? 0 });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const Icon =
    event.kind === 'swap'
      ? ArrowLeftRight
      : event.kind === 'joker'
        ? Sparkles
        : event.kind === 'shortcut'
          ? Compass
          : Wind;

  const badgeBg =
    event.kind === 'headwind'
      ? '#DC2626'
      : event.kind === 'swap'
        ? '#7E22CE'
        : event.kind === 'joker'
          ? '#D97706'
          : '#16A34A';

  return (
    <div
      className={`relative space-y-4 ${
        event.kind === 'joker' && jokerPhase === 'done'
          ? 'animate-answer-correct'
          : event.kind === 'joker' && jokerPhase === 'failed'
            ? 'animate-answer-wrong'
            : ''
      }`}
    >
      {event.kind === 'joker' && jokerPhase === 'done' && <AnswerBurstFX outcome="correct" />}
      {event.kind === 'joker' && jokerPhase === 'failed' && <AnswerBurstFX outcome="wrong" />}

      <div className="flex items-center justify-between gap-3 border-b border-[#E5DAC2] pb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-sm shrink-0"
            style={{ backgroundColor: badgeBg }}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#6B21A8]">Eseménymező</p>
            <h2 className="font-display text-xl sm:text-3xl font-bold text-[#1E241E] leading-tight truncate">
              {event.title}
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <PawnIcon theme={player.colorTheme} size={30} />
          <span className="font-extrabold text-sm sm:text-base text-[#1E241E] hidden sm:inline">
            {player.name}
          </span>
        </div>
      </div>

      <p className="text-lg sm:text-xl font-bold text-[#2F251A] leading-snug">
        {event.description}
      </p>

      {/* Swap target selection */}
      {event.kind === 'swap' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {otherPlayers.map((p, idx) => {
            const focused = idx === swapIdx;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  soundEngine.playEventWhoosh(true);
                  onComplete({ swapWithPlayerId: p.id });
                }}
                className={`focus-ring cursor-pointer flex items-center justify-between gap-2.5 rounded-xl border-2 px-3.5 py-2.5 transition-all ${
                  focused
                    ? 'bg-[#F3E8FF] border-[#7E22CE] gamepad-focused scale-[1.02]'
                    : 'bg-[#F7F0DC] border-[#D7C9AB] hover:bg-[#EFE2C1]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PawnIcon theme={p.colorTheme} size={30} />
                  <span className="font-extrabold text-base text-[#1E241E] truncate">{p.name}</span>
                </div>
                <span className="text-xs font-bold text-[#5C4B3B] tabular-nums shrink-0">
                  {p.position}. mező
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Családi Joker 30s 5-item checklist */}
      {event.kind === 'joker' && (
        <div className="rounded-2xl bg-[#FEF3C7] border-2 border-[#D97706] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#92400E]">Kategória</p>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#451A03]">
                {event.jokerCategory}
              </h3>
            </div>
            <div className="text-center rounded-xl bg-white/90 border border-[#F59E0B] px-4 py-1.5">
              <div
                className={`text-3xl font-extrabold tabular-nums ${
                  jokerSeconds <= 5 && jokerPhase === 'running' ? 'text-[#DC2626]' : 'text-[#78350F]'
                }`}
              >
                {jokerSeconds}
              </div>
              <div className="text-xs font-bold text-[#92400E]">mp</div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2.5">
            {[1, 2, 3, 4, 5].map((n) => {
              const filled = n <= jokerCount;
              return (
                <div
                  key={n}
                  className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl border-2 flex items-center justify-center text-lg font-extrabold tabular-nums transition-all ${
                    filled
                      ? 'bg-[#16A34A] border-[#15803D] text-white scale-105'
                      : 'bg-white/80 border-[#D97706]/50 text-[#92400E]'
                  }`}
                >
                  {filled ? <CheckCircle2 className="w-6 h-6" /> : n}
                </div>
              );
            })}
          </div>

          <div className="flex justify-center">
            {jokerPhase === 'ready' && (
              <button
                type="button"
                onClick={() => setJokerPhase('running')}
                className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-extrabold text-xl px-8 py-3.5"
              >
                <Play className="w-5 h-5 fill-current" />
                Indítás (30 mp)
              </button>
            )}
            {jokerPhase === 'running' && (
              <button
                type="button"
                onClick={handleAddJokerItem}
                className="focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-xl px-8 py-3.5"
              >
                +1 jó válasz ({jokerCount}/5)
              </button>
            )}
            {jokerPhase === 'done' && (
              <button
                type="button"
                onClick={() => onComplete({ stepDelta: 2 })}
                className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-xl px-8 py-3.5"
              >
                Sikerült! Bónuszlépés (+2)
              </button>
            )}
            {jokerPhase === 'failed' && (
              <button
                type="button"
                onClick={() => onComplete({ stepDelta: 0 })}
                className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#1E241E] hover:bg-[#313B31] text-white font-extrabold text-lg px-8 py-3"
              >
                Lejárt az idő — Tovább
              </button>
            )}
          </div>
        </div>
      )}

      {/* Simple step event CTA */}
      {event.kind !== 'swap' && event.kind !== 'joker' && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => onComplete({ stepDelta: event.stepDelta ?? 0 })}
            className={`focus-ring gamepad-focused cursor-pointer rounded-xl text-white font-extrabold text-xl px-9 py-3.5 shadow-sm ${
              (event.stepDelta ?? 0) >= 0
                ? 'bg-[#16A34A] hover:bg-[#15803D]'
                : 'bg-[#DC2626] hover:bg-[#B91C1C]'
            }`}
          >
            {(event.stepDelta ?? 0) > 0
              ? `Előre lépés (+${event.stepDelta})`
              : `${event.stepDelta} lépés végrehajtása`}
          </button>
        </div>
      )}
    </div>
  );
}
