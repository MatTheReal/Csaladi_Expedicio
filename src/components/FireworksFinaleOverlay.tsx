import { Sparkles } from 'lucide-react';

export function FireworksFinaleOverlay({ winnerName }: { winnerName: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-14 sm:top-16 z-30 flex justify-center px-4">
      <div className="animate-card-enter max-w-2xl w-full rounded-[28px] border-[4px] border-[#FDE047] bg-gradient-to-r from-[#0F172A]/90 via-[#4C1D95]/90 to-[#0F172A]/90 px-8 py-5 text-center shadow-[0_24px_64px_rgba(0,0,0,0.65)] text-[#FFFBEB]">
        <div className="flex items-center justify-center gap-2 text-[#FDE047] text-sm sm:text-base font-extrabold uppercase tracking-widest">
          <Sparkles className="w-5 h-5" />
          <span>00:00 · BOLDOG ÚJ ÉVET!</span>
          <Sparkles className="w-5 h-5" />
        </div>
        <h2 className="mt-1 font-display text-3xl sm:text-5xl font-bold tracking-tight">
          {winnerName} elsőként ért célba!
        </h2>
        <p className="mt-1 text-base sm:text-lg font-bold text-[#FEF3C7]">
          Nagy tűzijáték-finálé az Ünnepi téren!
        </p>
      </div>
    </div>
  );
}
