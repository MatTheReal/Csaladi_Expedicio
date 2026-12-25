import type { CSSProperties } from 'react';
import { Check, Sparkles, X } from 'lucide-react';

interface AnswerBurstFXProps {
  outcome: 'correct' | 'wrong';
}

const CORRECT_PARTICLES = Array.from({ length: 18 }).map((_, i) => {
  const angle = (i / 18) * Math.PI * 2 + (i % 2 === 0 ? 0.08 : -0.06);
  const dist = 120 + (i % 3) * 48;
  const colors = ['#FACC15', '#22C55E', '#38BDF8', '#F97316', '#A855F7', '#4ADE80'];
  return {
    id: i,
    bx: `${Math.round(Math.cos(angle) * dist)}px`,
    by: `${Math.round(Math.sin(angle) * dist * 0.72 - 18)}px`,
    br: `${(i % 2 === 0 ? 1 : -1) * (220 + (i * 29) % 240)}deg`,
    bd: `${680 + (i % 4) * 90}ms`,
    color: colors[i % colors.length],
    shape: i % 3 === 0 ? 'rounded-full w-3.5 h-3.5' : i % 3 === 1 ? 'rounded-sm w-4 h-2.5' : 'rotate-45 w-3 h-3',
  };
});

const WRONG_PARTICLES = Array.from({ length: 10 }).map((_, i) => {
  const angle = (i / 10) * Math.PI * 2;
  const dist = 85 + (i % 2) * 35;
  return {
    id: i,
    bx: `${Math.round(Math.cos(angle) * dist)}px`,
    by: `${Math.round(Math.sin(angle) * dist * 0.65 + 24)}px`,
    br: `${(i % 2 === 0 ? 1 : -1) * 140}deg`,
    bd: `${560 + (i % 3) * 80}ms`,
    color: i % 2 === 0 ? '#EF4444' : '#F97316',
  };
});

export function AnswerBurstFX({ outcome }: AnswerBurstFXProps) {
  if (outcome === 'correct') {
    return (
      <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-[22px]">
        {/* Soft radiant emerald/gold ring pulse */}
        <div
          className="animate-card-flash-correct absolute inset-0 rounded-[22px]"
          style={{
            boxShadow: 'inset 0 0 0 6px #22C55E, inset 0 0 60px rgba(250, 204, 21, 0.35)',
          }}
        />
        {/* Expanding shockwave ring */}
        <div className="animate-shockwave-expand absolute left-1/2 top-1/2 w-36 h-36 rounded-full border-[#22C55E]" />
        <div
          className="animate-shockwave-expand absolute left-1/2 top-1/2 w-24 h-24 rounded-full border-[#FACC15]"
          style={{ animationDelay: '70ms' }}
        />

        {/* Bursting confetti & stars */}
        {CORRECT_PARTICLES.map((p) => (
          <span
            key={p.id}
            className={`animate-burst-fly absolute left-1/2 top-1/2 ${p.shape}`}
            style={
              {
                backgroundColor: p.color,
                '--bx': p.bx,
                '--by': p.by,
                '--br': p.br,
                '--bd': p.bd,
              } as CSSProperties
            }
          />
        ))}

        {/* Quick floating emblem */}
        <div
          className="animate-burst-fly absolute left-1/2 top-1/2 flex items-center justify-center w-16 h-16 rounded-full bg-[#16A34A] border-4 border-[#FEF08A] text-white shadow-2xl"
          style={
            {
              '--bx': '0px',
              '--by': '-56px',
              '--br': '0deg',
              '--bd': '820ms',
            } as CSSProperties
          }
        >
          <Check className="w-9 h-9 stroke-[3.5]" />
        </div>
        <div
          className="animate-burst-fly absolute left-1/2 top-1/2 text-[#F59E0B]"
          style={
            {
              '--bx': '68px',
              '--by': '-64px',
              '--br': '90deg',
              '--bd': '760ms',
            } as CSSProperties
          }
        >
          <Sparkles className="w-7 h-7 fill-current" />
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-[22px]">
      <div
        className="animate-card-flash-wrong absolute inset-0 rounded-[22px]"
        style={{
          boxShadow: 'inset 0 0 0 6px #DC2626, inset 0 0 54px rgba(220, 38, 38, 0.25)',
        }}
      />
      <div className="animate-shockwave-expand absolute left-1/2 top-1/2 w-28 h-28 rounded-full border-[#DC2626]" />
      {WRONG_PARTICLES.map((p) => (
        <span
          key={p.id}
          className="animate-burst-fly absolute left-1/2 top-1/2 w-3 h-3 rounded-sm rotate-45"
          style={
            {
              backgroundColor: p.color,
              '--bx': p.bx,
              '--by': p.by,
              '--br': p.br,
              '--bd': p.bd,
            } as CSSProperties
          }
        />
      ))}
      <div
        className="animate-burst-fly absolute left-1/2 top-1/2 flex items-center justify-center w-16 h-16 rounded-full bg-[#DC2626] border-4 border-[#FECACA] text-white shadow-2xl"
        style={
          {
            '--bx': '0px',
            '--by': '-40px',
            '--br': '0deg',
            '--bd': '740ms',
          } as CSSProperties
        }
      >
        <X className="w-9 h-9 stroke-[3.5]" />
      </div>
    </div>
  );
}
