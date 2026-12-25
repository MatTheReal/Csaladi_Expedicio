import { useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Play,
  Sparkles,
  TreePine,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MapTheme } from '../types/game';

interface TitleScreenProps {
  mapTheme: MapTheme;
  onChangeMapTheme: (theme: MapTheme) => void;
  onStart: () => void;
  muted: boolean;
  isFullscreen: boolean;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
}

const THEMES: Array<{
  id: MapTheme;
  label: string;
  subtitle: string;
  accent: string;
  badgeBg: string;
}> = [
  {
    id: 'christmas',
    label: 'Karácsony',
    subtitle: 'Havas fenyves & Mikulás',
    accent: '#DC2626',
    badgeBg: 'from-[#14532D]/92 to-[#166534]/92 border-[#FDE047]',
  },
  {
    id: 'silvester',
    label: 'Szilveszter',
    subtitle: 'Éjszakai város & Rakéták',
    accent: '#7C3AED',
    badgeBg: 'from-[#1E1B4B]/92 to-[#4C1D95]/92 border-[#38BDF8]',
  },
];

export function TitleScreen({
  mapTheme,
  onChangeMapTheme,
  onStart,
  muted,
  isFullscreen,
  onToggleMute,
  onToggleFullscreen,
}: TitleScreenProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const currentIdx = THEMES.findIndex((t) => t.id === mapTheme);
  const activeMeta = THEMES[currentIdx] ?? THEMES[0];

  const selectByIndex = (idx: number) => {
    const wrapped = (idx + THEMES.length) % THEMES.length;
    onChangeMapTheme(THEMES[wrapped].id);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col justify-between p-5 sm:p-8 pointer-events-none select-none"
      onWheel={(e) => {
        if (Math.abs(e.deltaX) > 18 || Math.abs(e.deltaY) > 30) {
          const dir = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) > 0 ? 1 : -1;
          selectByIndex(currentIdx + dir);
        }
      }}
    >
      {/* Subtle non-blur vignette so the title reads crisply over both snow and night city */}
      <div
        className={`pointer-events-none fixed inset-0 transition-colors duration-500 ${
          mapTheme === 'silvester'
            ? 'bg-[radial-gradient(ellipse_at_center,rgba(15,23,42,0.18)_0%,rgba(8,12,28,0.56)_100%)]'
            : 'bg-[radial-gradient(ellipse_at_center,rgba(12,38,28,0.22)_0%,rgba(10,30,24,0.52)_100%)]'
        }`}
        aria-hidden="true"
      />

      {/* Top-right minimal TV controls */}
      <div className="relative z-10 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onToggleFullscreen}
          title="Teljes képernyő (F11)"
          aria-label="Teljes képernyő váltása"
          className="pointer-events-auto focus-ring cursor-pointer w-11 h-11 rounded-xl bg-[#163125]/90 hover:bg-[#1F4A36] border-2 border-[#FEF08A]/50 text-[#FFFBF2] flex items-center justify-center shadow-lg transition-colors"
        >
          {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          title={muted ? 'Hang bekapcsolása (M)' : 'Némítás (M)'}
          aria-label={muted ? 'Hang bekapcsolása' : 'Némítás'}
          className="pointer-events-auto focus-ring cursor-pointer w-11 h-11 rounded-xl bg-[#163125]/90 hover:bg-[#1F4A36] border-2 border-[#FEF08A]/50 text-[#FFFBF2] flex items-center justify-center shadow-lg transition-colors"
        >
          {muted ? (
            <VolumeX className="w-5 h-5 text-[#FCA5A5]" />
          ) : (
            <Volume2 className="w-5 h-5 text-[#FEF08A]" />
          )}
        </button>
      </div>

      {/* Centered Hero Title + Scrollable Theme Switcher + Start Button */}
      <div className="relative z-10 flex flex-col items-center text-center gap-6 sm:gap-7 -mt-4">
        <div className="flex flex-col items-center gap-3">
          <div
            className={`inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full border-[4px] border-[#FFFBF2] shadow-[0_14px_38px_rgba(0,0,0,0.42)] ${
              mapTheme === 'silvester'
                ? 'bg-gradient-to-b from-[#38BDF8] to-[#7C3AED]'
                : 'bg-gradient-to-b from-[#FEF08A] to-[#D97706]'
            }`}
          >
            {mapTheme === 'silvester' ? (
              <Sparkles className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
            ) : (
              <TreePine className="w-7 h-7 sm:w-8 sm:h-8 text-[#14532D]" />
            )}
          </div>

          <h1
            className="font-display font-bold tracking-tight text-[#FFFBF2] text-5xl sm:text-7xl lg:text-8xl leading-[1.04]"
            style={{
              textShadow:
                mapTheme === 'silvester'
                  ? '0 6px 0 #1E1B4B, 0 14px 36px rgba(10, 10, 32, 0.8), 0 0 30px rgba(56, 189, 248, 0.35)'
                  : '0 6px 0 #163125, 0 14px 36px rgba(8, 22, 16, 0.72), 0 0 28px rgba(253, 224, 71, 0.28)',
            }}
          >
            Családi Expedíció
          </h1>
        </div>

        {/* Horizontal Scrollable Map Theme Carousel (Karácsony <-> Szilveszter) */}
        <div className="pointer-events-auto flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => selectByIndex(currentIdx - 1)}
            aria-label="Előző pálya"
            className="focus-ring cursor-pointer w-11 h-11 rounded-full bg-black/50 hover:bg-black/70 border-2 border-white/40 text-white flex items-center justify-center shadow-lg transition-transform active:scale-95"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <div
            ref={scrollerRef}
            className="flex items-center gap-3 overflow-x-auto snap-x snap-mandatory px-1 py-1"
            style={{ scrollbarWidth: 'none' }}
          >
            {THEMES.map((item) => {
              const selected = item.id === mapTheme;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeMapTheme(item.id)}
                  className={`focus-ring snap-center cursor-pointer shrink-0 rounded-2xl border-[3px] px-5 sm:px-7 py-2.5 sm:py-3 text-left transition-all flex items-center gap-3 shadow-xl ${
                    selected
                      ? `bg-gradient-to-r ${item.badgeBg} text-white scale-105`
                      : 'bg-[#0F172A]/60 border-white/25 text-white/75 hover:text-white hover:bg-[#0F172A]/80 scale-95'
                  }`}
                >
                  {item.id === 'christmas' ? (
                    <TreePine className="w-6 h-6 shrink-0 text-[#FDE047]" />
                  ) : (
                    <Sparkles className="w-6 h-6 shrink-0 text-[#38BDF8]" />
                  )}
                  <div>
                    <p className="font-extrabold text-base sm:text-lg leading-tight whitespace-nowrap">
                      {item.label}
                    </p>
                    <p className="text-[11px] sm:text-xs font-semibold text-white/85 whitespace-nowrap">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => selectByIndex(currentIdx + 1)}
            aria-label="Következő pálya"
            className="focus-ring cursor-pointer w-11 h-11 rounded-full bg-black/50 hover:bg-black/70 border-2 border-white/40 text-white flex items-center justify-center shadow-lg transition-transform active:scale-95"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>

        {/* Big Luminous Start Button */}
        <button
          type="button"
          data-gp-default="true"
          onClick={onStart}
          className={`pointer-events-auto focus-ring gamepad-focused cursor-pointer inline-flex items-center gap-3.5 rounded-3xl active:scale-[0.96] border-[4px] border-[#FEF08A] text-[#FFFBF2] font-extrabold text-2xl sm:text-4xl px-12 sm:px-16 py-4 sm:py-5 shadow-[0_20px_52px_rgba(0,0,0,0.52)] transition-all tracking-wide ${
            mapTheme === 'silvester'
              ? 'bg-gradient-to-b from-[#9333EA] to-[#581C87] hover:from-[#A855F7] hover:to-[#6B21A8]'
              : 'bg-gradient-to-b from-[#DC2626] to-[#991B1B] hover:from-[#EF4444] hover:to-[#B91C1C]'
          }`}
        >
          <Play className="w-7 h-7 sm:w-9 sm:h-9 fill-current" />
          Indítás · {activeMeta.label}
        </button>
      </div>

      <div className="h-4" aria-hidden="true" />
    </div>
  );
}
