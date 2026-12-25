import { Gift, Sparkles } from 'lucide-react';

export function SantaFlyoverOverlay({ rollNumber }: { rollNumber: number }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 sm:top-24 z-30 flex justify-center px-4">
      <div className="animate-card-enter max-w-2xl w-full rounded-[26px] border-[4px] border-[#FDE047] bg-gradient-to-r from-[#7F1D1D]/95 via-[#991B1B]/95 to-[#7F1D1D]/95 px-7 py-5 text-center shadow-[0_24px_64px_rgba(69,10,10,0.62)] text-[#FFFBEB]">
        <div className="flex items-center justify-center gap-2.5 text-[#FDE047] text-sm sm:text-base font-extrabold uppercase tracking-wider">
          <Sparkles className="w-5 h-5" />
          <span>{rollNumber}. dobás · Különleges esemény!</span>
          <Sparkles className="w-5 h-5" />
        </div>
        <h2 className="mt-1 font-display text-3xl sm:text-5xl font-bold tracking-tight drop-shadow">
          Megérkezett a Mikulás!
        </h2>
        <p className="mt-1.5 flex items-center justify-center gap-2 text-base sm:text-xl font-bold text-[#FEF3C7]">
          <Gift className="w-5 h-5 shrink-0 text-[#FDE047]" />
          Élő VS-játékot hoz — a győztest az Aranykocka (4–6) várja!
        </p>
      </div>
    </div>
  );
}
