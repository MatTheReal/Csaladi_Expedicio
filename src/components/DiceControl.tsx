import type { Player } from '../types/game';
import { PawnIcon } from './PawnIcon';

interface DiceControlProps {
  activePlayer: Player;
  diceValue: number;
  isRolling: boolean;
  canRoll: boolean;
  statusMessage?: string | null;
  onRoll: () => void;
}

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

export function DiceControl({
  activePlayer,
  diceValue,
  isRolling,
  canRoll,
  statusMessage,
  onRoll,
}: DiceControlProps) {
  const pips = PIP_POSITIONS[diceValue] ?? PIP_POSITIONS[1];

  return (
    <div className="pointer-events-auto flex items-center gap-4 rounded-2xl bg-[#FFFBF2]/95 border-2 border-[#7C5B3E]/70 shadow-[0_14px_34px_rgba(24,20,14,0.34)] px-4 py-3 sm:px-5 sm:py-3.5">
      {/* Animated SVG Die */}
      <button
        type="button"
        onClick={onRoll}
        disabled={!canRoll}
        aria-label={`Dobás a kockával (${diceValue})`}
        className={`relative shrink-0 w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-2xl transition-transform focus-ring ${
          canRoll ? 'cursor-pointer hover:scale-105 active:scale-95' : 'opacity-90 cursor-default'
        } ${isRolling ? 'animate-dice-shake' : ''}`}
      >
        <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <rect x="4" y="4" width="92" height="92" rx="20" fill="#FFFDF7" stroke="#5C3D2E" strokeWidth="6" />
          <rect x="10" y="10" width="80" height="80" rx="15" fill="none" stroke="#E7DCC2" strokeWidth="2.5" />
          {pips.map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={diceValue === 1 ? 11.5 : 8.5}
              fill={diceValue === 1 ? '#DC2626' : '#1E241E'}
            />
          ))}
        </svg>
      </button>

      {/* Active turn summary + Roll CTA */}
      <div className="flex flex-col gap-1.5 min-w-[168px] sm:min-w-[205px]">
        <div className="flex items-center gap-2">
          <PawnIcon theme={activePlayer.colorTheme} size={24} className="shrink-0" />
          <span className="text-base sm:text-lg font-extrabold text-[#1E241E] truncate max-w-[180px]">
            {activePlayer.name}
          </span>
        </div>

        {canRoll ? (
          <button
            type="button"
            onClick={onRoll}
            className="focus-ring cursor-pointer inline-flex items-center justify-center gap-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] active:scale-[0.98] text-[#FFFBF2] font-extrabold text-base sm:text-lg px-5 py-2 shadow-sm transition-colors whitespace-nowrap"
          >
            Dobás
            <span className="text-xs font-semibold text-amber-100/90 hidden sm:inline">· Szóköz / A</span>
          </button>
        ) : (
          <div className="text-sm sm:text-base font-bold text-[#5C4B3B] px-1 py-1 whitespace-nowrap">
            {statusMessage || (isRolling ? 'Kocka gurul...' : 'Lépés folyamatban...')}
          </div>
        )}
      </div>
    </div>
  );
}
