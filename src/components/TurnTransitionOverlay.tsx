import { BIOME_LABELS, BOARD_TILES } from '../data/board';
import { DIFFICULTY_META } from '../data/content';
import type { Player } from '../types/game';
import { PawnIcon } from './PawnIcon';

interface TurnTransitionOverlayProps {
  player: Player;
  round: number;
}

export function TurnTransitionOverlay({ player, round }: TurnTransitionOverlayProps) {
  const tile = BOARD_TILES[Math.max(0, Math.min(35, player.position))];
  const biomeLabel = BIOME_LABELS[tile.biome];

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center overflow-hidden">
      {/* Subtle darkening wash (no backdrop-blur over WebGL!) */}
      <div className="absolute inset-0 bg-[#142016]/32 animate-turn-backdrop" />

      {/* Dramatic sweeping turn ribbon */}
      <div
        className="animate-turn-sweep relative w-full max-w-[780px] mx-4 rounded-[28px] border-[4px] border-[#FFFBF2] shadow-[0_28px_72px_rgba(0,0,0,0.48)] px-8 sm:px-12 py-6 sm:py-8 flex flex-col sm:flex-row items-center justify-center gap-6"
        style={{
          background: `linear-gradient(135deg, ${player.colorTheme.darkHex} 0%, ${player.colorTheme.hex} 62%, ${player.colorTheme.darkHex} 100%)`,
        }}
      >
        <div className="animate-turn-pawn shrink-0 rounded-full bg-[#FFFBF2] p-2.5 shadow-[0_12px_28px_rgba(0,0,0,0.32)]">
          <PawnIcon theme={player.colorTheme} size={74} />
        </div>

        <div className="text-center sm:text-left text-[#FFFBF2]">
          <p className="text-sm sm:text-base font-extrabold tracking-wide text-[#FEF08A]">
            {round}. kör · {player.isTeam ? 'Következő csapat' : 'Következő játékos'}
          </p>
          <h2 className="font-display text-4xl sm:text-6xl font-bold leading-tight drop-shadow-[0_4px_10px_rgba(0,0,0,0.28)]">
            {player.name}
          </h2>
          {player.members && player.members.length > 0 && (
            <p className="mt-1 text-base sm:text-lg font-extrabold text-[#FEF3C7]">
              {player.members.join(' · ')}
            </p>
          )}
          <p className="mt-1 text-sm sm:text-base font-bold text-[#FFFBF2]/92 tabular-nums">
            {DIFFICULTY_META[player.difficulty].label} · {player.position}. mező · {biomeLabel}
          </p>
        </div>
      </div>
    </div>
  );
}
