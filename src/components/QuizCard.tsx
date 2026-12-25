import { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, XCircle } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { DIFFICULTY_META } from '../data/content';
import type { GamepadInputEvent, Player, QuizItem } from '../types/game';
import { PawnIcon } from './PawnIcon';
import { AnswerBurstFX } from './AnswerBurstFX';

interface QuizCardProps {
  player: Player;
  item: QuizItem;
  inputSignal: { seq: number; event: GamepadInputEvent } | null;
  onComplete: (bonusSteps: number, correct: boolean) => void;
}

export function QuizCard({ player, item, inputSignal, onComplete }: QuizCardProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [guessValue, setGuessValue] = useState(() =>
    item.kind === 'estimation' ? Math.round((item.min + item.max) / 2 / item.step) * item.step : 0
  );
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);

  const handleSubmitKnowledge = (choiceIdx: number) => {
    if (submitted || item.kind !== 'knowledge') return;
    setSelectedIdx(choiceIdx);
    const correct = choiceIdx === item.correctIndex;
    setIsCorrect(correct);
    setSubmitted(true);
    if (correct) soundEngine.playSuccessChord();
    else soundEngine.playFailSoft();
  };

  const handleSubmitEstimation = () => {
    if (submitted || item.kind !== 'estimation') return;
    const diff = Math.abs(guessValue - item.answer);
    const correct = diff <= item.tolerance;
    setIsCorrect(correct);
    setSubmitted(true);
    if (correct) soundEngine.playSuccessChord();
    else soundEngine.playFailSoft();
  };

  const handleContinue = () => {
    onComplete(isCorrect ? 2 : 0, isCorrect);
  };

  // Handle Gamepad navigation
  useEffect(() => {
    if (!inputSignal) return;
    const { direction, confirm } = inputSignal.event;

    if (submitted) {
      if (confirm) handleContinue();
      return;
    }

    if (item.kind === 'knowledge') {
      if (direction === 'up' || direction === 'left') {
        soundEngine.playUiNav();
        setSelectedIdx((i) => (i + 3) % 4);
      } else if (direction === 'down' || direction === 'right') {
        soundEngine.playUiNav();
        setSelectedIdx((i) => (i + 1) % 4);
      } else if (confirm) {
        handleSubmitKnowledge(selectedIdx);
      }
    } else {
      if (direction === 'right') {
        setGuessValue((v) => Math.min(item.max, v + item.step));
      } else if (direction === 'left') {
        setGuessValue((v) => Math.max(item.min, v - item.step));
      } else if (direction === 'up') {
        setGuessValue((v) => Math.min(item.max, v + item.step * 5));
      } else if (direction === 'down') {
        setGuessValue((v) => Math.max(item.min, v - item.step * 5));
      } else if (confirm) {
        handleSubmitEstimation();
      }
    }
  }, [inputSignal]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (submitted) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          handleContinue();
        }
        return;
      }

      if (item.kind === 'knowledge') {
        if (e.code === 'ArrowUp' || e.code === 'ArrowLeft' || e.code === 'KeyW' || e.code === 'KeyA') {
          e.preventDefault();
          soundEngine.playUiNav();
          setSelectedIdx((i) => (i + 3) % 4);
        } else if (e.code === 'ArrowDown' || e.code === 'ArrowRight' || e.code === 'KeyS' || e.code === 'KeyD') {
          e.preventDefault();
          soundEngine.playUiNav();
          setSelectedIdx((i) => (i + 1) % 4);
        } else if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
          const idx = Number(e.code.replace('Digit', '')) - 1;
          handleSubmitKnowledge(idx);
        } else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          handleSubmitKnowledge(selectedIdx);
        }
      } else {
        if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          setGuessValue((v) => Math.min(item.max, v + item.step));
        } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          setGuessValue((v) => Math.max(item.min, v - item.step));
        } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          setGuessValue((v) => Math.min(item.max, v + item.step * 5));
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          setGuessValue((v) => Math.max(item.min, v - item.step * 5));
        } else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          handleSubmitEstimation();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const letters = ['A', 'B', 'C', 'D'];

  return (
    <div
      className={`relative space-y-3.5 sm:space-y-4 ${
        submitted ? (isCorrect ? 'animate-answer-correct' : 'animate-answer-wrong') : ''
      }`}
    >
      {submitted && <AnswerBurstFX outcome={isCorrect ? 'correct' : 'wrong'} />}

      {/* Header strip */}
      <div className="flex items-center justify-between gap-3 border-b border-[#E5DAC2] pb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shadow-sm shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#1D4ED8] truncate">
              Kvíz · {item.category} · {DIFFICULTY_META[player.difficulty].label} szint
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E241E] leading-tight">
              {item.kind === 'estimation' ? 'Becslési kihívás' : 'Tudáspróba'}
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

      {/* Question */}
      <p className="text-lg sm:text-2xl font-extrabold text-[#1E241E] leading-snug text-balance">
        {item.question}
      </p>

      {/* Answer area */}
      {item.kind === 'knowledge' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          {item.options.map((opt, idx) => {
            const isChoice = idx === selectedIdx;
            const isRight = idx === item.correctIndex;
            let stateClasses = 'bg-[#F7F0DC] border-[#D7C9AB] text-[#1E241E] hover:bg-[#EFE2C1]';
            if (submitted) {
              if (isRight) {
                stateClasses =
                  'bg-[#DCFCE7] border-[#16A34A] text-[#14532D] scale-[1.015] shadow-[0_0_20px_rgba(22,163,74,0.35)]';
              } else if (isChoice && !isRight) {
                stateClasses =
                  'bg-[#FEE2E2] border-[#DC2626] text-[#7F1D1D] animate-answer-wrong';
              } else {
                stateClasses = 'bg-[#F5EFE0] border-[#E0D5BC] text-[#7B6D5D] opacity-65';
              }
            } else if (isChoice) {
              stateClasses = 'bg-[#DBEAFE] border-[#2563EB] text-[#1E3A8A] gamepad-focused';
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={submitted}
                onClick={() => handleSubmitKnowledge(idx)}
                className={`focus-ring cursor-pointer flex items-center gap-3 rounded-xl border-2 px-4 py-2.5 sm:py-3 text-left text-base sm:text-lg font-bold transition-all ${stateClasses}`}
              >
                <span className="shrink-0 w-8 h-8 rounded-lg bg-white/90 border border-black/10 flex items-center justify-center font-extrabold text-sm text-[#1E241E]">
                  {letters[idx]}
                </span>
                <span className="leading-snug">{opt}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#F7F0DC] border-2 border-[#D7C9AB] px-4 py-3.5 sm:px-5 sm:py-4 space-y-3">
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              disabled={submitted}
              onClick={() => setGuessValue((v) => Math.max(item.min, v - item.step))}
              aria-label="Csökkentés"
              className="focus-ring cursor-pointer w-12 h-12 rounded-xl bg-[#FFFBF2] border-2 border-[#B8A682] hover:bg-[#EFE2C1] flex items-center justify-center text-[#1E241E] disabled:opacity-40"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <div className="min-w-[160px] text-center">
              <div className="text-3xl sm:text-4xl font-extrabold text-[#1E3A8A] tabular-nums">
                {guessValue.toLocaleString('hu-HU')}
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#5C4B3B]">{item.unit}</div>
            </div>
            <button
              type="button"
              disabled={submitted}
              onClick={() => setGuessValue((v) => Math.min(item.max, v + item.step))}
              aria-label="Növelés"
              className="focus-ring cursor-pointer w-12 h-12 rounded-xl bg-[#FFFBF2] border-2 border-[#B8A682] hover:bg-[#EFE2C1] flex items-center justify-center text-[#1E241E] disabled:opacity-40"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          <input
            type="range"
            min={item.min}
            max={item.max}
            step={item.step}
            disabled={submitted}
            value={guessValue}
            onChange={(e) => setGuessValue(Number(e.target.value))}
            className="w-full h-2.5 accent-[#2563EB] cursor-pointer"
          />

          <div className="flex items-center justify-between text-xs font-semibold text-[#5C4B3B] tabular-nums">
            <span>{item.min.toLocaleString('hu-HU')} {item.unit}</span>
            <span>Eltérés: ±{item.tolerance.toLocaleString('hu-HU')} {item.unit}</span>
            <span>{item.max.toLocaleString('hu-HU')} {item.unit}</span>
          </div>

          {!submitted && (
            <div className="flex justify-center pt-0.5">
              <button
                type="button"
                onClick={handleSubmitEstimation}
                className="focus-ring gamepad-focused cursor-pointer rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-extrabold text-base sm:text-lg px-7 py-2.5 transition-colors"
              >
                Tipp beküldése
              </button>
            </div>
          )}
        </div>
      )}

      {/* Compact single-row result banner */}
      {submitted && (
        <div
          className={`rounded-xl border-2 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-card-enter ${
            isCorrect
              ? 'bg-[#ECFDF5] border-[#16A34A] text-[#14532D]'
              : 'bg-[#FEF2F2] border-[#DC2626] text-[#7F1D1D]'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {isCorrect ? (
              <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5 text-[#16A34A]" />
            ) : (
              <XCircle className="w-6 h-6 shrink-0 mt-0.5 text-[#DC2626]" />
            )}
            <div className="min-w-0">
              <p className="font-extrabold text-base sm:text-lg leading-tight">
                {isCorrect
                  ? 'Helyes válasz! +2 bónuszlépés jár!'
                  : item.kind === 'estimation'
                    ? `Sajnos nem talált! Helyes: ${item.answer.toLocaleString('hu-HU')} ${item.unit}.`
                    : 'Ez most nem sikerült (+0 bónuszlépés).'}
              </p>
              <p className="text-xs sm:text-sm mt-0.5 opacity-90 leading-snug line-clamp-2">{item.funFact}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleContinue}
            className="focus-ring gamepad-focused cursor-pointer shrink-0 rounded-xl bg-[#1E241E] hover:bg-[#313B31] text-[#FFFBF2] font-extrabold text-sm sm:text-base px-5 py-2.5 whitespace-nowrap"
          >
            {isCorrect ? 'Bónuszlépés (+2)' : 'Tovább'}
          </button>
        </div>
      )}
    </div>
  );
}
