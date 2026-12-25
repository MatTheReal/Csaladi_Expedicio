import { RotateCcw, Trophy, Users } from 'lucide-react';
import { DIFFICULTY_META } from '../data/content';
import type { MapTheme, Player } from '../types/game';
import { PawnIcon } from './PawnIcon';

interface VictoryModalProps {
  mapTheme?: MapTheme;
  players: Player[];
  winner: Player;
  roundCount: number;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}

const CONFETTI_COLORS = ['#F59E0B', '#DC2626', '#2563EB', '#16A34A', '#9333EA', '#0D9488'];

export function VictoryModal({
  mapTheme = 'christmas',
  players,
  winner,
  roundCount,
  onPlayAgain,
  onBackToLobby,
}: VictoryModalProps) {
  const ranked = [...players].sort((a, b) => {
    if (b.position !== a.position) return b.position - a.position;
    return b.stats.totalBonusSteps - a.stats.totalBonusSteps;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#18221A]/65 overflow-hidden">
      {/* Celebratory SVG/CSS confetti */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {Array.from({ length: 28 }).map((_, i) => {
          const left = (i * 3.7) % 100;
          const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
          const delay = (i % 7) * 0.38;
          const dur = 3.1 + (i % 4) * 0.55;
          return (
            <div
              key={i}
              className="animate-confetti-fall fixed top-0 w-3.5 h-5 rounded-sm"
              style={
                {
                  left: `${left}%`,
                  backgroundColor: color,
                  '--fall-delay': `${delay}s`,
                  '--fall-duration': `${dur}s`,
                } as React.CSSProperties
              }
            />
          );
        })}
      </div>

      <div
        data-gp-scope="active"
        className="animate-card-enter relative z-10 w-full max-w-[820px] rounded-[28px] bg-[#FFFBF2] border-[4px] border-[#5C3D2E] shadow-[0_32px_80px_rgba(0,0,0,0.55)] overflow-hidden"
      >
        <div className="bg-gradient-to-b from-[#FEF3C7] to-[#FFFBF2] px-7 sm:px-10 pt-8 pb-5 text-center border-b border-[#E5DAC2]">
          <div className="mx-auto mb-3 w-16 h-16 rounded-2xl bg-[#F59E0B] text-[#451A03] flex items-center justify-center shadow-md">
            <Trophy className="w-9 h-9" />
          </div>
          <p className="text-sm font-bold text-[#92400E] tabular-nums">
            Az expedíció {roundCount} kör alatt ért célba
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-bold text-[#1E241E] mt-1">
            Gratulálunk, {winner.name}!
          </h2>
          <p className="text-base sm:text-lg text-[#5C4B3B] mt-1.5">
            {mapTheme === 'silvester'
              ? 'Elsőként érted el az Ünnepi teret! Boldog Új Évet!'
              : 'Elsőként érted el a Kilátó-csúcsot!'}
          </p>
        </div>

        <div className="px-6 sm:px-10 py-6 space-y-3 max-h-[45dvh] overflow-y-auto">
          {ranked.map((p, idx) => (
            <div
              key={p.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 border ${
                idx === 0
                  ? 'bg-[#FEF9C3] border-[#F59E0B]'
                  : 'bg-[#F7F0DC] border-[#DDD0B2]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 text-center font-display text-2xl font-bold text-[#5C3D2E] tabular-nums">
                  {idx + 1}.
                </span>
                <PawnIcon theme={p.colorTheme} size={36} />
                <div className="min-w-0">
                  <p className="font-extrabold text-lg text-[#1E241E] truncate">
                    {p.name}
                    {p.members && p.members.length > 0 ? (
                      <span className="ml-2 text-sm font-semibold text-[#5C4B3B]">
                        ({p.members.join(', ')})
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs sm:text-sm text-[#5C4B3B] tabular-nums">
                    {DIFFICULTY_META[p.difficulty].label} · Kvíz: {p.stats.quizCorrect}/{p.stats.quizTotal} · Activity: {p.stats.activityWon}
                  </p>
                </div>
              </div>
              <div className="text-right tabular-nums shrink-0">
                <div className="text-xl font-extrabold text-[#1E241E]">{p.position} / 35</div>
                <div className="text-xs font-bold text-[#0F766E]">
                  +{p.stats.totalBonusSteps} bónuszlépés
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 px-6 sm:px-10 py-5 bg-[#F3EAD3] border-t border-[#DFD2B2]">
          <button
            type="button"
            onClick={onBackToLobby}
            className="focus-ring cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#FFFBF2] hover:bg-[#EFE2C1] border border-[#C6B491] text-[#2F251A] font-bold text-base sm:text-lg px-6 py-3"
          >
            <Users className="w-5 h-5" />
            Előcsarnok
          </button>
          <button
            type="button"
            data-gp-default="true"
            onClick={onPlayAgain}
            className="focus-ring cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-[#FFFBF2] font-extrabold text-lg sm:text-xl px-8 py-3 shadow-sm"
          >
            <RotateCcw className="w-5 h-5" />
            Új expedíció
          </button>
        </div>
      </div>
    </div>
  );
}
