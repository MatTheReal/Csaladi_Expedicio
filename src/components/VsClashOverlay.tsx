import type { CSSProperties } from 'react';
import { Swords, Zap } from 'lucide-react';
import type { Player } from '../types/game';
import { PawnIcon } from './PawnIcon';

interface VsClashOverlayProps {
  challenger: Player;
  opponent: Player;
  tileNumber: number;
}

const CLASH_SPARKS = Array.from({ length: 16 }).map((_, i) => {
  const angle = (i / 16) * Math.PI * 2;
  const dist = 110 + (i % 3) * 58;
  const colors = ['#FEF08A', '#F97316', '#EF4444', '#38BDF8', '#FFFFFF'];
  return {
    id: i,
    bx: `${Math.round(Math.cos(angle) * dist)}px`,
    by: `${Math.round(Math.sin(angle) * dist)}px`,
    br: `${(i % 2 === 0 ? 1 : -1) * 260}deg`,
    color: colors[i % colors.length],
    delay: `${490 + (i % 4) * 30}ms`,
  };
});

/**
 * Dramatic solid-scrim collision overlay (NO backdrop-blur over WebGL!)
 * played when one player lands on the exact same board tile as another.
 */
export function VsClashOverlay({ challenger, opponent, tileNumber }: VsClashOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#120D1A]/68 animate-turn-backdrop">
      <div className="animate-clash-shake relative flex flex-col items-center justify-center gap-5 px-4 w-full max-w-3xl">
        {/* Top banner */}
        <div className="animate-clash-vs inline-flex items-center gap-2 rounded-2xl bg-[#B91C1C] border-[3px] border-[#FEF08A] px-6 py-2 text-[#FFFBF2] shadow-2xl">
          <Swords className="w-6 h-6 text-[#FEF08A]" />
          <span className="font-display text-xl sm:text-3xl font-bold tracking-wide">
            Ugyanaz a mező! ({tileNumber}. mező)
          </span>
        </div>

        {/* Center slamming arena */}
        <div className="relative flex items-center justify-center gap-4 sm:gap-10 w-full">
          {/* Shockwave rings on impact */}
          <div
            className="animate-shockwave-expand absolute left-1/2 top-1/2 w-40 h-40 rounded-full border-[#FDE047]"
            style={{ animationDelay: '480ms' }}
          />
          <div
            className="animate-shockwave-expand absolute left-1/2 top-1/2 w-32 h-32 rounded-full border-[#F97316]"
            style={{ animationDelay: '560ms' }}
          />
          {CLASH_SPARKS.map((s) => (
            <span
              key={s.id}
              className="animate-burst-fly absolute left-1/2 top-1/2 w-3.5 h-3.5 rounded-sm rotate-45"
              style={
                {
                  backgroundColor: s.color,
                  animationDelay: s.delay,
                  opacity: 0,
                  '--bx': s.bx,
                  '--by': s.by,
                  '--br': s.br,
                  '--bd': '760ms',
                } as CSSProperties
              }
            />
          ))}

          {/* Left challenger */}
          <div
            className="animate-clash-left flex-1 max-w-[260px] rounded-3xl border-[4px] border-[#FFFBF2] p-4 sm:p-5 flex flex-col items-center gap-2 text-white shadow-2xl"
            style={{
              background: `linear-gradient(135deg, ${challenger.colorTheme.darkHex}, ${challenger.colorTheme.hex})`,
            }}
          >
            <div className="rounded-full bg-white/95 p-2 shadow-lg">
              <PawnIcon theme={challenger.colorTheme} size={58} />
            </div>
            <span className="font-display text-2xl sm:text-3xl font-bold truncate max-w-full">
              {challenger.name}
            </span>
          </div>

          {/* Central explosive VS emblem */}
          <div className="animate-clash-vs shrink-0 relative z-10 flex flex-col items-center justify-center">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-[#FEF08A] via-[#F59E0B] to-[#DC2626] border-[4px] border-[#FFFBF2] flex flex-col items-center justify-center shadow-[0_0_40px_rgba(250,204,21,0.8)]">
              <Zap className="w-5 h-5 text-[#451A03] fill-current -mb-1" />
              <span className="font-display text-3xl sm:text-4xl font-black text-[#451A03] leading-none">
                VS
              </span>
            </div>
          </div>

          {/* Right opponent */}
          <div
            className="animate-clash-right flex-1 max-w-[260px] rounded-3xl border-[4px] border-[#FFFBF2] p-4 sm:p-5 flex flex-col items-center gap-2 text-white shadow-2xl"
            style={{
              background: `linear-gradient(135deg, ${opponent.colorTheme.darkHex}, ${opponent.colorTheme.hex})`,
            }}
          >
            <div className="rounded-full bg-white/95 p-2 shadow-lg">
              <PawnIcon theme={opponent.colorTheme} size={58} />
            </div>
            <span className="font-display text-2xl sm:text-3xl font-bold truncate max-w-full">
              {opponent.name}
            </span>
          </div>
        </div>

        {/* Subtitle */}
        <p className="animate-clash-vs text-base sm:text-xl font-extrabold text-[#FEF08A] tracking-wide">
          Párbaj a +2 bónuszlépésért!
        </p>
      </div>
    </div>
  );
}
