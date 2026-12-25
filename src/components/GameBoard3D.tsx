import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ExpeditionScene3D,
  type CameraMode,
  type DiceStyle,
  type DiceVisualMode,
} from '../three/ExpeditionScene3D';
import { SilvesterScene3D } from '../three/SilvesterScene3D';
import type { MapTheme, Player } from '../types/game';
import { GameBoard } from './GameBoard';

export interface GameBoard3DHandle {
  setCameraMode: (mode: CameraMode, focusPlayerId?: string) => void;
  resetCamera: () => void;
  setDiceMode: (mode: DiceVisualMode) => void;
  setDiceStyle: (style: DiceStyle) => void;
  rollDiceTo: (resultValue: number, onSettled?: () => void) => void;
  triggerBurstAtTile: (tileIndex: number, colorHex?: string, count?: number) => void;
  triggerTileClash: (tileIndex: number, challengerId: string, opponentId: string) => void;
  triggerSantaFlyover: (onComplete?: () => void) => void;
  triggerRocketSalvo: (targetTileIndices: number[], onComplete?: () => void) => void;
  triggerVictoryFireworks: (onComplete?: () => void) => void;
}

interface GameBoard3DProps {
  mapTheme: MapTheme;
  players: Player[];
  activePlayerId: string;
  displayPositions: Record<string, number>;
  highlightTileIndex?: number | null;
  isLobbyPreview?: boolean;
  onDiceClick?: () => void;
}

export const GameBoard3D = forwardRef<GameBoard3DHandle, GameBoard3DProps>(
  (
    {
      mapTheme,
      players,
      activePlayerId,
      displayPositions,
      highlightTileIndex = null,
      isLobbyPreview = false,
      onDiceClick,
    },
    ref
  ) => {
    const christmasMountRef = useRef<HTMLDivElement>(null);
    const silvesterMountRef = useRef<HTMLDivElement>(null);
    const christmasSceneRef = useRef<ExpeditionScene3D | null>(null);
    const silvesterSceneRef = useRef<SilvesterScene3D | null>(null);
    const onDiceClickRef = useRef(onDiceClick);
    onDiceClickRef.current = onDiceClick;
    const activeThemeRef = useRef<MapTheme>(mapTheme);
    activeThemeRef.current = mapTheme;
    const latestStateRef = useRef({ players, displayPositions, activePlayerId, highlightTileIndex });
    latestStateRef.current = { players, displayPositions, activePlayerId, highlightTileIndex };
    const cameraModeRef = useRef<{ mode: CameraMode; focusPlayerId?: string }>({ mode: 'title' });
    const [fallback2D, setFallback2D] = useState(false);

    const getActiveScene = () =>
      activeThemeRef.current === 'silvester' ? silvesterSceneRef.current : christmasSceneRef.current;

    const ensureChristmas = () => {
      if (christmasSceneRef.current || !christmasMountRef.current) return christmasSceneRef.current;
      try {
        const s = new ExpeditionScene3D(christmasMountRef.current, {
          onDiceClick: () => onDiceClickRef.current?.(),
          onContextLost: () => setFallback2D(true),
        });
        const st = latestStateRef.current;
        s.syncPlayers(st.players, st.displayPositions, st.activePlayerId);
        s.setHighlightTile(st.highlightTileIndex);
        s.setCameraMode(cameraModeRef.current.mode, cameraModeRef.current.focusPlayerId);
        christmasSceneRef.current = s;
        return s;
      } catch {
        setFallback2D(true);
        return null;
      }
    };

    const ensureSilvester = () => {
      if (silvesterSceneRef.current || !silvesterMountRef.current) return silvesterSceneRef.current;
      try {
        const s = new SilvesterScene3D(silvesterMountRef.current, {
          onDiceClick: () => onDiceClickRef.current?.(),
          onContextLost: () => setFallback2D(true),
        });
        const st = latestStateRef.current;
        s.syncPlayers(st.players, st.displayPositions, st.activePlayerId);
        s.setHighlightTile(st.highlightTileIndex);
        s.setCameraMode(cameraModeRef.current.mode, cameraModeRef.current.focusPlayerId);
        silvesterSceneRef.current = s;
        return s;
      } catch {
        setFallback2D(true);
        return null;
      }
    };

    useImperativeHandle(
      ref,
      () => ({
        setCameraMode: (mode, focusPlayerId) => {
          cameraModeRef.current = { mode, focusPlayerId };
          christmasSceneRef.current?.setCameraMode(mode, focusPlayerId);
          silvesterSceneRef.current?.setCameraMode(mode, focusPlayerId);
        },
        resetCamera: () => getActiveScene()?.resetCamera(),
        setDiceMode: (mode) => getActiveScene()?.setDiceMode(mode),
        setDiceStyle: (style) => getActiveScene()?.setDiceStyle(style),
        rollDiceTo: (value, onSettled) => getActiveScene()?.rollDiceTo(value, onSettled),
        triggerBurstAtTile: (tileIndex, colorHex, count) =>
          getActiveScene()?.triggerBurstAtTile(tileIndex, colorHex, count),
        triggerTileClash: (tileIndex, challengerId, opponentId) =>
          getActiveScene()?.triggerTileClash(tileIndex, challengerId, opponentId),
        triggerSantaFlyover: (onComplete) => {
          if (christmasSceneRef.current && activeThemeRef.current === 'christmas') {
            christmasSceneRef.current.triggerSantaFlyover(onComplete);
          } else {
            onComplete?.();
          }
        },
        triggerRocketSalvo: (targetTileIndices, onComplete) => {
          if (silvesterSceneRef.current && activeThemeRef.current === 'silvester') {
            silvesterSceneRef.current.triggerRocketSalvo(targetTileIndices, onComplete);
          } else {
            onComplete?.();
          }
        },
        triggerVictoryFireworks: (onComplete) => {
          if (silvesterSceneRef.current && activeThemeRef.current === 'silvester') {
            silvesterSceneRef.current.triggerVictoryFireworks(onComplete);
          } else {
            onComplete?.();
          }
        },
      }),
      []
    );

    // Mount active map instantly; while on title/lobby, keep BOTH cached (inactive paused = 0ms switching!)
    useEffect(() => {
      if (mapTheme === 'silvester') {
        const sil = ensureSilvester();
        sil?.setPaused(false);
        christmasSceneRef.current?.setPaused(true);
      } else {
        const xmas = ensureChristmas();
        xmas?.setPaused(false);
        silvesterSceneRef.current?.setPaused(true);
      }

      // Sync latest state on switch without recreating anything
      const active = getActiveScene();
      if (active) {
        const st = latestStateRef.current;
        active.syncPlayers(st.players, st.displayPositions, st.activePlayerId);
        active.setHighlightTile(st.highlightTileIndex);
        active.setCameraMode(cameraModeRef.current.mode, cameraModeRef.current.focusPlayerId);
      }

      // Once gameplay begins, dispose the unused map to free full GPU memory & performance
      if (!isLobbyPreview) {
        if (mapTheme === 'silvester' && christmasSceneRef.current) {
          christmasSceneRef.current.dispose();
          christmasSceneRef.current = null;
        } else if (mapTheme === 'christmas' && silvesterSceneRef.current) {
          silvesterSceneRef.current.dispose();
          silvesterSceneRef.current = null;
        }
      }
    }, [mapTheme, isLobbyPreview]);

    // Pre-warm the alternate map lazily during idle time on the title/lobby screen so switching is instant!
    useEffect(() => {
      if (!isLobbyPreview) return;
      let idleId: number | null = null;
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      const timerId = window.setTimeout(() => {
        const warm = () => {
          if (activeThemeRef.current === 'christmas' && !silvesterSceneRef.current) {
            const s = ensureSilvester();
            s?.setPaused(true);
          } else if (activeThemeRef.current === 'silvester' && !christmasSceneRef.current) {
            const c = ensureChristmas();
            c?.setPaused(true);
          }
        };
        if (win.requestIdleCallback) {
          idleId = win.requestIdleCallback(warm, { timeout: 1500 });
        } else {
          warm();
        }
      }, 650);

      return () => {
        window.clearTimeout(timerId);
        if (idleId !== null && win.cancelIdleCallback) win.cancelIdleCallback(idleId);
      };
    }, [isLobbyPreview]);

    // Dispose any remaining scenes on unmount
    useEffect(() => {
      return () => {
        christmasSceneRef.current?.dispose();
        christmasSceneRef.current = null;
        silvesterSceneRef.current?.dispose();
        silvesterSceneRef.current = null;
      };
    }, []);

    // Sync players & tile positions imperatively without recreating WebGL scenes
    useEffect(() => {
      getActiveScene()?.syncPlayers(players, displayPositions, activePlayerId);
    }, [players, displayPositions, activePlayerId]);

    useEffect(() => {
      getActiveScene()?.setHighlightTile(highlightTileIndex);
    }, [highlightTileIndex]);

    if (fallback2D) {
      return (
        <GameBoard
          players={players}
          activePlayerId={activePlayerId}
          displayPositions={displayPositions}
          highlightTileIndex={highlightTileIndex}
          isLobbyPreview={isLobbyPreview}
        />
      );
    }

    return (
      <div
        className="w-full h-full relative cursor-grab active:cursor-grabbing overflow-hidden"
        aria-label={
          mapTheme === 'silvester'
            ? '3D Szilveszteri város játéktábla'
            : '3D Családi Expedíció játéktábla'
        }
      >
        <div
          ref={christmasMountRef}
          className={`absolute inset-0 transition-opacity duration-200 ${
            mapTheme === 'christmas' ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
          }`}
        />
        <div
          ref={silvesterMountRef}
          className={`absolute inset-0 transition-opacity duration-200 ${
            mapTheme === 'silvester' ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
          }`}
        />
      </div>
    );
  }
);
GameBoard3D.displayName = 'GameBoard3D';
