import { useState } from 'react';
import { Gamepad2, Maximize2, Music, Play, Users, Volume2, VolumeX } from 'lucide-react';
import { PLAYER_THEMES } from '../data/board';
import { DIFFICULTY_META } from '../data/content';
import type { DifficultyProfile, GameMode, GamepadStatus, MapTheme, Player } from '../types/game';
import { PawnIcon } from './PawnIcon';

interface LobbyProps {
  mapTheme?: MapTheme;
  gameMode: GameMode;
  onChangeMode: (mode: GameMode) => void;
  players: Player[];
  onChangeCount: (count: number) => void;
  onUpdatePlayer: (
    id: string,
    patch: Partial<Pick<Player, 'name' | 'difficulty' | 'colorTheme' | 'controllerEase'>>
  ) => void;
  onToggleTeamMember: (teamId: string, memberName: string) => void;
  onStart: () => void;
  gamepadStatus: GamepadStatus;
  muted: boolean;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  musicTitle: string;
  musicStyle: string;
  onNextTrack: () => void;
}

const DIFFICULTIES: DifficultyProfile[] = ['junior', 'normal', 'profi'];
const FAMILY_NAMES = ['Matyi', 'Venci', 'Joli', 'Atti', 'Moni'];

export function Lobby({
  mapTheme = 'christmas',
  gameMode,
  onChangeMode,
  players,
  onChangeCount,
  onUpdatePlayer,
  onToggleTeamMember,
  onStart,
  gamepadStatus,
  muted,
  onToggleMute,
  onToggleFullscreen,
  musicTitle,
  musicStyle,
  onNextTrack,
}: LobbyProps) {
  const [testingController, setTestingController] = useState(false);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-[#10261D]/50">
      <div
        data-gp-scope="active"
        className="animate-card-enter relative w-full max-w-[1040px] max-h-[94dvh] flex flex-col rounded-[28px] bg-[#FFFBF2] border-[4px] border-[#1F4A36] shadow-[0_30px_80px_rgba(10,22,18,0.52)] overflow-hidden"
      >
        {/* Top utility icons */}
        <div className="flex items-start justify-between gap-4 px-6 sm:px-9 pt-5 sm:pt-6 pb-3 border-b border-[#DCE4DA]">
          <div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#163125] leading-none">
              Családi Expedíció
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-[#4B5E52]">
              {mapTheme === 'silvester'
                ? 'Szilveszteri városi társasjáték · Utcák, Háztetők, Ünnepi tér & Tűzijáték'
                : 'Karácsonyi családi társasjáték · Kvíz, Activity, Minijátékok és Események'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNextTrack}
              aria-label="Következő karácsonyi dal"
              title={`Zene váltása · ${musicTitle} (${musicStyle})`}
              className="focus-ring cursor-pointer inline-flex items-center gap-2 h-11 px-3 rounded-xl bg-[#F3EAD3] hover:bg-[#E7DAB8] text-[#163125] font-bold text-sm transition-colors"
            >
              <Music className="w-4 h-4 text-[#B91C1C] shrink-0" />
              <span className="hidden sm:inline max-w-[140px] truncate">{musicTitle}</span>
            </button>
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label="Teljes képernyő"
              title="Teljes képernyő (F11)"
              className="focus-ring cursor-pointer inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#F3EAD3] hover:bg-[#E7DAB8] text-[#3B2E22] transition-colors"
            >
              <Maximize2 className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Hang bekapcsolása' : 'Némítás'}
              className="focus-ring cursor-pointer inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#F3EAD3] hover:bg-[#E7DAB8] text-[#3B2E22] transition-colors"
            >
              {muted ? <VolumeX className="w-5 h-5 text-[#991B1B]" /> : <Volume2 className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-9 py-4 sm:py-5 space-y-5">
          {/* Game mode switcher: Solo vs 2 Teams */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-[#E5DAC2]">
            <div className="flex items-center gap-2 p-1 bg-[#EFE5CD] rounded-xl" role="group" aria-label="Játékmód">
              <button
                type="button"
                onClick={() => onChangeMode('solo')}
                className={`focus-ring cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg font-extrabold text-sm sm:text-base transition-colors whitespace-nowrap ${
                  gameMode === 'solo'
                    ? 'bg-[#163125] text-[#FDE68A] shadow-sm'
                    : 'text-[#4B3A2C] hover:bg-[#E2D4B3]'
                }`}
              >
                <Users className="w-4 h-4" />
                Egyéni (2–6 fő)
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('teams')}
                className={`focus-ring cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg font-extrabold text-sm sm:text-base transition-colors whitespace-nowrap ${
                  gameMode === 'teams'
                    ? 'bg-[#0F766E] text-white shadow-sm'
                    : 'text-[#4B3A2C] hover:bg-[#E2D4B3]'
                }`}
              >
                <Users className="w-4 h-4" />
                2 csapat (Csapatjáték)
              </button>
            </div>

            {gameMode === 'solo' ? (
              <div className="flex items-center gap-3">
                <span className="text-sm sm:text-base font-bold text-[#1E241E]">
                  Játékosok:
                </span>
                <div className="flex items-center gap-1.5 p-1 bg-[#EFE5CD] rounded-xl" role="group" aria-label="Játékosok száma">
                  {[2, 3, 4, 5, 6].map((cnt) => {
                    const active = players.length === cnt;
                    return (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => onChangeCount(cnt)}
                        className={`focus-ring cursor-pointer min-w-[42px] h-9 rounded-lg font-extrabold text-base tabular-nums transition-colors ${
                          active
                            ? 'bg-[#5C3D2E] text-[#FFFBF2] shadow-sm'
                            : 'text-[#4B3A2C] hover:bg-[#E2D4B3]'
                        }`}
                      >
                        {cnt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="text-sm sm:text-base font-bold text-[#0F766E]">
                2 bábu a pályán + közös csapatjátékok!
              </p>
            )}
          </div>

          {/* Player / Team roster grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {players.map((player, idx) => {
              const takenIds = new Set(
                players.filter((p) => p.id !== player.id).map((p) => p.colorTheme.id)
              );

              return (
                <div
                  key={player.id}
                  className={`flex flex-col gap-2.5 p-3.5 rounded-2xl border ${
                    gameMode === 'teams'
                      ? 'bg-[#ECFDF5] border-[#6EE7B7]'
                      : 'bg-[#F7F0DC] border-[#DDD0B2]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="shrink-0">
                      <PawnIcon theme={player.colorTheme} size={42} />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <label htmlFor={`player-name-${player.id}`} className="sr-only">
                        {gameMode === 'teams' ? `${idx + 1}. csapat neve` : `${idx + 1}. játékos neve`}
                      </label>
                      <input
                        id={`player-name-${player.id}`}
                        type="text"
                        maxLength={18}
                        value={player.name}
                        onChange={(e) => onUpdatePlayer(player.id, { name: e.target.value })}
                        placeholder={gameMode === 'teams' ? `${idx + 1}. Csapat` : `${idx + 1}. játékos`}
                        className="focus-ring w-full bg-[#FFFBF2] border border-[#CFC09F] rounded-xl px-3 py-2 text-base font-bold text-[#1E241E] placeholder:text-[#8E7F6B]"
                      />
                      {gameMode === 'solo' ? (
                        <div className="flex flex-wrap gap-1" role="group" aria-label="Gyors névválasztás">
                          {FAMILY_NAMES.map((preset) => {
                            const isSelected = player.name.trim() === preset;
                            return (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => onUpdatePlayer(player.id, { name: preset })}
                                className={`focus-ring cursor-pointer px-2 py-0.5 rounded-md text-xs font-bold transition-colors ${
                                  isSelected
                                    ? 'bg-[#163125] text-[#FDE68A]'
                                    : 'bg-[#EAE0C5] text-[#4B3A2C] hover:bg-[#DFCFA9]'
                                }`}
                              >
                                {preset}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-[#065F46]">
                            Csapattagok (kattints a választáshoz):
                          </span>
                          <div className="flex flex-wrap gap-1" role="group" aria-label="Csapattagok">
                            {FAMILY_NAMES.map((member) => {
                              const inThisTeam = Boolean(player.members?.includes(member));
                              return (
                                <button
                                  key={member}
                                  type="button"
                                  aria-pressed={inThisTeam}
                                  onClick={() => onToggleTeamMember(player.id, member)}
                                  className={`focus-ring cursor-pointer px-2.5 py-0.5 rounded-md text-xs font-bold transition-colors ${
                                    inThisTeam
                                      ? 'bg-[#0F766E] text-white shadow-sm'
                                      : 'bg-[#FFFBF2] border border-[#A7F3D0] text-[#065F46] hover:bg-[#D1FAE5]'
                                  }`}
                                >
                                  {member}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Pawn color switcher */}
                    <div className="flex items-center gap-1.5" role="group" aria-label="Bábu színe">
                      {PLAYER_THEMES.map((theme) => {
                        const selected = player.colorTheme.id === theme.id;
                        const taken = takenIds.has(theme.id);
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            disabled={taken}
                            title={taken ? `${theme.label} (foglalt)` : theme.label}
                            aria-label={theme.label}
                            onClick={() => onUpdatePlayer(player.id, { colorTheme: theme })}
                            className={`focus-ring w-7 h-7 rounded-full border-2 transition-transform ${
                              selected
                                ? 'border-[#1E241E] scale-110 ring-2 ring-[#F59E0B] cursor-pointer'
                                : taken
                                  ? 'border-transparent opacity-25 cursor-not-allowed'
                                  : 'border-[#FFFBF2] hover:scale-105 cursor-pointer'
                            }`}
                            style={{ backgroundColor: theme.hex }}
                          />
                        );
                      })}
                    </div>

                    {/* Difficulty profile */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="flex items-center gap-1 p-0.5 bg-[#EAE0C5] rounded-lg" role="group" aria-label="Nehézségi profil">
                        {DIFFICULTIES.map((diff) => {
                          const active = player.difficulty === diff;
                          return (
                            <button
                              key={diff}
                              type="button"
                              onClick={() => onUpdatePlayer(player.id, { difficulty: diff })}
                              className={`focus-ring cursor-pointer px-2.5 py-1 rounded-md text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-[#FFFBF2] text-[#1E241E] shadow-sm'
                                  : 'text-[#5C4B3B] hover:text-[#1E241E]'
                              }`}
                            >
                              {DIFFICULTY_META[diff].label}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        aria-pressed={Boolean(player.controllerEase)}
                        onClick={() =>
                          onUpdatePlayer(player.id, { controllerEase: !player.controllerEase })
                        }
                        title="Ha be van kapcsolva, a kontrolleres minijátékok könnyebbek lesznek ennek a játékosnak"
                        className={`focus-ring cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                          player.controllerEase
                            ? 'bg-[#0F766E] border-[#115E59] text-white shadow-sm'
                            : 'bg-[#FFFBF2] border-[#CFC09F] text-[#4B3A2C] hover:bg-[#EAE0C5]'
                        }`}
                      >
                        <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Kontroller könnyítés</span>
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${
                            player.controllerEase ? 'bg-[#86EFAC]' : 'bg-[#C4B597]'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Controller Tester drawer */}
          {testingController && (
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#6EE7B7] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[#065F46] font-extrabold text-base sm:text-lg">
                  <Gamepad2 className="w-5 h-5" />
                  {gamepadStatus.connectedCount > 0
                    ? `Kontroller felismerve! (${gamepadStatus.connectedCount} db)`
                    : 'Nyomj meg egy gombot a kontrolleren a felismeréshez…'}
                </div>
                <p className="text-sm text-[#047857]">
                  {gamepadStatus.connectedCount > 0
                    ? gamepadStatus.names.join(' · ')
                    : 'USB-s vagy Bluetooth-os kontroller csatlakoztatása után a böngésző automatikusan felismeri.'}
                </p>
                {gamepadStatus.connectedCount > 0 && (
                  <p className="text-xs sm:text-sm font-bold text-[#065F46] tabular-nums">
                    Aktív gomb:{' '}
                    {gamepadStatus.pressedLabels.length > 0
                      ? gamepadStatus.pressedLabels.join(', ')
                      : '—'}{' '}
                    · Kar: X {gamepadStatus.axes[0].toFixed(1)} / Y {gamepadStatus.axes[1].toFixed(1)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setTestingController(false)}
                className="focus-ring cursor-pointer self-start sm:self-center px-4 py-2 rounded-xl bg-[#065F46] text-white text-sm font-bold hover:bg-[#064E3B] whitespace-nowrap"
              >
                Bezárás
              </button>
            </div>
          )}
        </div>

        {/* Bottom action bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 sm:px-9 py-4 bg-[#F3EAD3] border-t border-[#DFD2B2]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setTestingController((prev) => !prev)}
              className="focus-ring cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#FFFBF2] hover:bg-[#EFE4C7] border border-[#C6B491] text-[#2F251A] font-bold text-sm sm:text-base px-4 py-2.5 transition-colors whitespace-nowrap"
            >
              <Gamepad2 className="w-5 h-5 text-[#0D9488]" />
              Kontroller tesztelése
            </button>
          </div>

          <button
            type="button"
            data-gp-default="true"
            onClick={onStart}
            className="focus-ring cursor-pointer inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] active:scale-[0.98] text-[#FFFBF2] font-extrabold text-lg sm:text-xl px-8 py-3 shadow-[0_6px_18px_rgba(185,28,28,0.34)] transition-all whitespace-nowrap"
          >
            <Play className="w-5 h-5 fill-current" />
            Játék indítása
          </button>
        </div>
      </div>
    </div>
  );
}
