import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Crown, Dices, Home, Maximize2, Minimize2, Music, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { CHRISTMAS_TRACKS, christmasMusic } from './audio/christmasMusic';
import { SILVESTER_TRACKS, silvesterMusic } from './audio/silvesterMusic';
import { soundEngine } from './audio/soundEngine';
import { titleThemeMusic } from './audio/titleThemeMusic';
import { ActivityCard } from './components/ActivityCard';
import { EventCard } from './components/EventCard';
import { FireworksFinaleOverlay } from './components/FireworksFinaleOverlay';
import { GameBoard3D, type GameBoard3DHandle } from './components/GameBoard3D';
import { Lobby } from './components/Lobby';
import { MinigameCard } from './components/MinigameCard';
import { PawnIcon } from './components/PawnIcon';
import { QuizCard } from './components/QuizCard';
import { RocketSalvoOverlay } from './components/RocketSalvoOverlay';
import { SantaFlyoverOverlay } from './components/SantaFlyoverOverlay';
import { SilvesterMinigameCard } from './components/SilvesterMinigameCard';
import { TeamGameCard } from './components/TeamGameCard';
import { TitleScreen } from './components/TitleScreen';
import { TurnTransitionOverlay } from './components/TurnTransitionOverlay';
import { VictoryModal } from './components/VictoryModal';
import { VsClashOverlay } from './components/VsClashOverlay';
import { VsDuelCard } from './components/VsDuelCard';
import { BOARD_TILES, LAST_TILE_INDEX, PLAYER_THEMES } from './data/board';
import {
  SILVESTER_MINIGAME_ORDER,
  SILVESTER_TILES,
  getSilvesterStageStart,
} from './data/silvesterBoard';
import {
  ACTIVITY_BANK,
  BASE_EVENTS,
  DIFFICULTY_META,
  JOKER_CATEGORIES,
  QUIZ_BANK,
  SANTA_VS_GAMES,
  TEAM_GAMES,
  VS_DUELS,
} from './data/content';
import {
  SILVESTER_ACTIVITY_BANK,
  SILVESTER_BASE_EVENTS,
  SILVESTER_QUIZ_BANK,
  SILVESTER_TEAM_GAMES,
  SILVESTER_VS_DUELS,
} from './data/silvesterContent';
import { useGamepad } from './hooks/useGamepad';
import { controllerNav } from './utils/gamepadSpatialNav';
import { secureRandomInt } from './utils/random';
import type {
  ActiveTaskState,
  ChristmasMinigameId,
  DifficultyProfile,
  EventCardData,
  GameMode,
  GamePhase,
  GamepadInputEvent,
  MapTheme,
  Player,
  SilvesterMinigameId,
} from './types/game';

function createDefaultPlayers(count: number): Player[] {
  const defaultNames = ['Matyi', 'Venci', 'Joli', 'Atti', 'Moni', 'Vendég'];
  const defaultDiffs: DifficultyProfile[] = ['junior', 'junior', 'normal', 'normal', 'profi', 'normal'];

  return Array.from({ length: count }).map((_, idx) => ({
    id: `p-${idx + 1}`,
    name: defaultNames[idx] ?? `${idx + 1}. játékos`,
    difficulty: defaultDiffs[idx] ?? 'normal',
    controllerEase: false,
    colorTheme: PLAYER_THEMES[idx % PLAYER_THEMES.length],
    position: 0,
    stats: {
      quizCorrect: 0,
      quizTotal: 0,
      activityWon: 0,
      activityGuessed: 0,
      minigameBonus: 0,
      vsWins: 0,
      totalBonusSteps: 0,
    },
  }));
}

function createDefaultTeams(): Player[] {
  const emptyStats = {
    quizCorrect: 0,
    quizTotal: 0,
    activityWon: 0,
    activityGuessed: 0,
    minigameBonus: 0,
    vsWins: 0,
    totalBonusSteps: 0,
  };
  return [
    {
      id: 'team-1',
      name: '1. Csapat',
      difficulty: 'normal',
      controllerEase: false,
      isTeam: true,
      members: ['Matyi', 'Joli', 'Moni'],
      colorTheme: PLAYER_THEMES[0],
      position: 0,
      stats: { ...emptyStats },
    },
    {
      id: 'team-2',
      name: '2. Csapat',
      difficulty: 'normal',
      controllerEase: false,
      isTeam: true,
      members: ['Venci', 'Atti'],
      colorTheme: PLAYER_THEMES[1] ?? PLAYER_THEMES[0],
      position: 0,
      stats: { ...emptyStats },
    },
  ];
}

function resetPlayerStats(p: Player): Player {
  return {
    ...p,
    position: 0,
    stats: {
      quizCorrect: 0,
      quizTotal: 0,
      activityWon: 0,
      activityGuessed: 0,
      minigameBonus: 0,
      vsWins: 0,
      totalBonusSteps: 0,
    },
  };
}

function pickRandomUnused<T extends { id: string }>(pool: T[], used: Set<string>): T {
  const available = pool.filter((item) => !used.has(item.id));
  if (available.length === 0) {
    pool.forEach((item) => used.delete(item.id));
    return pool[secureRandomInt(0, pool.length - 1)];
  }
  const picked = available[secureRandomInt(0, available.length - 1)];
  used.add(picked.id);
  return picked;
}

const MINIGAME_ORDER: ChristmasMinigameId[] = [
  'precision',
  'target_shoot',
  'memory_seq',
  'catch_gifts',
  'reaction',
  'mash_race',
  'rhythm_tap',
  'compass_match',
  'dodger',
  'balance',
  'gift_memory',
  'snowflake_math',
];

export default function App() {
  const boardRef = useRef<GameBoard3DHandle>(null);

  const [mapTheme, setMapTheme] = useState<MapTheme>('christmas');
  const [gameMode, setGameMode] = useState<GameMode>('solo');
  const [phase, setPhase] = useState<GamePhase>('title');
  const [players, setPlayers] = useState<Player[]>(() => createDefaultPlayers(5));
  const soloPlayersRef = useRef<Player[] | null>(null);
  const teamPlayersRef = useRef<Player[] | null>(null);
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>(() => ({
    'p-1': 0,
    'p-2': 0,
    'p-3': 0,
    'p-4': 0,
    'p-5': 0,
  }));
  const [activeIdx, setActiveIdx] = useState(0);
  const [round, setRound] = useState(1);
  const [rolledValue, setRolledValue] = useState<number | null>(null);
  const [activeTask, setActiveTask] = useState<ActiveTaskState | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [winner, setWinner] = useState<Player | null>(null);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [trackIdx, setTrackIdx] = useState(() => christmasMusic.getTrackIndex());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [goldenRollPlayerId, setGoldenRollPlayerId] = useState<string | null>(null);
  const [goldenRolling, setGoldenRolling] = useState(false);
  const [santaRollNumber, setSantaRollNumber] = useState(5);
  const [clashPair, setClashPair] = useState<{
    challenger: Player;
    opponent: Player;
    tileNumber: number;
  } | null>(null);
  const [controllerActive, setControllerActive] = useState(false);

  const usedQuizRef = useRef<Set<string>>(new Set());
  const usedActivityRef = useRef<Set<string>>(new Set());
  const usedEventRef = useRef<Set<string>>(new Set());
  const usedVsRef = useRef<Set<string>>(new Set());
  const usedSantaVsRef = useRef<Set<string>>(new Set());
  const usedTeamGameRef = useRef<Set<string>>(new Set());
  const usedSantaPlayersRef = useRef<Set<string>>(new Set());
  const usedSantaPairsRef = useRef<Set<string>>(new Set());
  const lastSalvoRoundRef = useRef(0);
  const teamTurnToggleRef = useRef(0);
  const rollCountRef = useRef(0);
  const usedMinigameRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const handoffTimerRef = useRef<number | null>(null);
  const animCancelledRef = useRef(false);

  const [inputSignal, setInputSignal] = useState<{ seq: number; event: GamepadInputEvent } | null>(null);
  const inputSeqRef = useRef(1);

  const activePlayer = players[activeIdx] ?? players[0];

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2150);
  }, []);

  useEffect(() => {
    animCancelledRef.current = false;
    christmasMusic.setOnTrackChange((idx) => {
      if (mapTheme === 'christmas') setTrackIdx(idx);
    });
    silvesterMusic.setOnTrackChange((idx) => {
      if (mapTheme === 'silvester') setTrackIdx(idx);
    });
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      animCancelledRef.current = true;
      if (handoffTimerRef.current) window.clearTimeout(handoffTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [mapTheme]);

  const toggleFullscreen = useCallback(() => {
    soundEngine.unlock();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const activeTracks = mapTheme === 'silvester' ? SILVESTER_TRACKS : CHRISTMAS_TRACKS;

  const toggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
    christmasMusic.syncGlobalMute(nextMuted);
    silvesterMusic.syncGlobalMute(nextMuted);
    titleThemeMusic.syncMute(nextMuted);
  }, []);

  const mapThemeRef = useRef<MapTheme>(mapTheme);
  mapThemeRef.current = mapTheme;

  const handleChangeMapTheme = useCallback((nextTheme: MapTheme) => {
    soundEngine.unlock();
    soundEngine.playUiNav();
    setMapTheme(nextTheme);
    titleThemeMusic.setTheme(nextTheme);
    setTrackIdx(
      nextTheme === 'silvester' ? silvesterMusic.getTrackIndex() : christmasMusic.getTrackIndex()
    );
  }, []);

  const handleEnterLobby = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playUiNav();
    titleThemeMusic.stop();
    if (mapTheme === 'silvester') {
      christmasMusic.stop();
      silvesterMusic.start();
      setTrackIdx(silvesterMusic.getTrackIndex());
    } else {
      silvesterMusic.stop();
      christmasMusic.start();
      setTrackIdx(christmasMusic.getTrackIndex());
    }
    boardRef.current?.setCameraMode('lobby');
    setPhase('lobby');
  }, [mapTheme]);

  // Play peppy dual-style adaptive title music while on the Title Screen (unlocks on first gesture if autoplay is blocked)
  useEffect(() => {
    if (phase !== 'title') {
      titleThemeMusic.stop();
      return;
    }
    titleThemeMusic.start(mapThemeRef.current);
    const unlockAndPlay = () => {
      titleThemeMusic.start(mapThemeRef.current);
    };
    window.addEventListener('pointerdown', unlockAndPlay, { once: true });
    window.addEventListener('keydown', unlockAndPlay, { once: true });
    window.addEventListener('touchstart', unlockAndPlay, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAndPlay);
      window.removeEventListener('keydown', unlockAndPlay);
      window.removeEventListener('touchstart', unlockAndPlay);
      titleThemeMusic.stop();
    };
  }, [phase]);

  const handleNextTrack = useCallback(() => {
    soundEngine.unlock();
    const next = mapTheme === 'silvester' ? silvesterMusic.nextTrack() : christmasMusic.nextTrack();
    setTrackIdx(next);
    const meta = (mapTheme === 'silvester' ? SILVESTER_TRACKS : CHRISTMAS_TRACKS)[next];
    if (meta) {
      showToast(`♪ ${meta.title}`);
    }
  }, [mapTheme, showToast]);

  // Trigger dramatic Turn Handoff animation -> 3D Camera swoop -> Giant Floating 3D Die!
  const beginPlayerTurn = useCallback(
    (targetPlayerId: string) => {
      if (handoffTimerRef.current) window.clearTimeout(handoffTimerRef.current);
      setInputSignal(null);
      setRolledValue(null);
      setActiveTask(null);
      setStatusMessage(null);
      setPhase('turn_handoff');
      soundEngine.playTurnStart();

      // Hide die while announcing next player and swoop camera to their pawn
      boardRef.current?.setDiceStyle('classic');
      boardRef.current?.setDiceMode('hidden');
      boardRef.current?.setCameraMode('turn_focus', targetPlayerId);

      handoffTimerRef.current = window.setTimeout(() => {
        if (animCancelledRef.current) return;
        setPhase('idle');
        boardRef.current?.setCameraMode('roll', targetPlayerId);
        boardRef.current?.setDiceMode('ready');
      }, 1500);
    },
    []
  );

  // Sync 3D camera when switching top-level screens
  useEffect(() => {
    if (phase === 'lobby') {
      boardRef.current?.setDiceMode('hidden');
      boardRef.current?.setCameraMode('lobby');
    } else if (phase === 'victory') {
      boardRef.current?.setDiceMode('hidden');
      boardRef.current?.setCameraMode('victory');
    }
  }, [phase]);

  // Animate a single pawn hopping tile-by-tile across the 3D terrain
  const animateHopSteps = useCallback(
    async (playerId: string, startPos: number, targetPos: number): Promise<number> => {
      const clampedTarget = Math.max(0, Math.min(LAST_TILE_INDEX, targetPos));
      if (clampedTarget === startPos) return clampedTarget;

      boardRef.current?.setCameraMode('follow_pawn', playerId);
      const stepDir = clampedTarget > startPos ? 1 : -1;
      let curr = startPos;
      let stepCount = 0;

      while (curr !== clampedTarget) {
        if (animCancelledRef.current) break;
        curr += stepDir;
        stepCount += 1;

        soundEngine.playPawnHop(stepCount, stepDir < 0);
        setDisplayPositions((prev) => ({ ...prev, [playerId]: curr }));
        await new Promise((r) => window.setTimeout(r, 340));
      }

      setPlayers((prev) =>
        prev.map((p) => (p.id === playerId ? { ...p, position: clampedTarget } : p))
      );
      return clampedTarget;
    },
    []
  );

  const checkVictory = useCallback(
    (playerId: string, finalPos: number) => {
      if (finalPos >= LAST_TILE_INDEX) {
        soundEngine.playVictoryFanfare();
        boardRef.current?.setDiceMode('hidden');
        boardRef.current?.setCameraMode('victory');
        setPlayers((prev) => {
          const found = prev.find((p) => p.id === playerId);
          if (found) setWinner({ ...found, position: LAST_TILE_INDEX });
          return prev;
        });
        if (mapTheme === 'silvester') {
          setPhase('fireworks_finale');
          boardRef.current?.triggerVictoryFireworks(() => {
            if (!animCancelledRef.current) {
              setPhase('victory');
            }
          });
        } else {
          setPhase('victory');
        }
        return true;
      }
      return false;
    },
    [mapTheme]
  );

  const advanceTurn = useCallback(() => {
    setActiveTask(null);
    setStatusMessage(null);
    const nextIdx = (activeIdx + 1) % players.length;
    const nextRound = nextIdx === 0 ? round + 1 : round;
    if (nextIdx === 0) setRound(nextRound);
    setActiveIdx(nextIdx);
    const nextPlayer = players[nextIdx];
    if (!nextPlayer) return;

    // Silvester map special event: every 5th round, rockets fire from the festive plaza!
    if (
      mapTheme === 'silvester' &&
      nextRound % 5 === 0 &&
      lastSalvoRoundRef.current !== nextRound
    ) {
      lastSalvoRoundRef.current = nextRound;
      const occupied = Array.from(
        new Set(players.filter((p) => p.position > 0 && p.position < LAST_TILE_INDEX).map((p) => p.position))
      );
      const targets: number[] = [];
      // Pick up to 2 occupied tiles for real suspense, then top up to 3 total with random board tiles
      const shuffledOccupied = [...occupied].sort(() => Math.random() - 0.5);
      for (const pos of shuffledOccupied) {
        if (targets.length >= 2) break;
        targets.push(pos);
      }
      let guard = 0;
      while (targets.length < 3 && guard < 40) {
        guard += 1;
        const candidate = 2 + Math.floor(Math.random() * (LAST_TILE_INDEX - 3));
        if (!targets.includes(candidate)) targets.push(candidate);
      }

      setPhase('rocket_salvo');
      setStatusMessage(`${nextRound}. kör · Rakétaeső!`);
      soundEngine.playRocketAlert();
      boardRef.current?.setDiceMode('hidden');
      boardRef.current?.setCameraMode('overview');
      boardRef.current?.triggerRocketSalvo(targets, async () => {
        if (animCancelledRef.current) return;
        const hitPlayers = players.filter(
          (p) => p.position > 0 && p.position < LAST_TILE_INDEX && targets.includes(p.position)
        );
        if (hitPlayers.length > 0) {
          const names = hitPlayers.map((p) => p.name).join(', ');
          showToast(`Találat! ${names} visszakerül a szakasza elejére!`);
          for (const hp of hitPlayers) {
            if (animCancelledRef.current) return;
            const stageStart = getSilvesterStageStart(hp.position);
            await animateHopSteps(hp.id, hp.position, stageStart);
          }
          await new Promise((r) => window.setTimeout(r, 420));
        } else {
          showToast('Szerencse! Egyetlen rakéta sem talált el senkit!');
          await new Promise((r) => window.setTimeout(r, 520));
        }
        if (animCancelledRef.current) return;
        beginPlayerTurn(nextPlayer.id);
      });
      return;
    }

    beginPlayerTurn(nextPlayer.id);
  }, [activeIdx, players, round, mapTheme, beginPlayerTurn, animateHopSteps, showToast]);

  const openTaskForTile = useCallback(
    (tileIndex: number, player: Player) => {
      const boardTiles = mapTheme === 'silvester' ? SILVESTER_TILES : BOARD_TILES;
      const tile = boardTiles[tileIndex];
      if (!tile || tile.type === 'start' || tile.type === 'goal') {
        advanceTurn();
        return;
      }

      boardRef.current?.setDiceMode('hidden');
      boardRef.current?.setCameraMode('overview');
      setInputSignal(null);

      const isSilv = mapTheme === 'silvester';
      const activeTeamPool = isSilv ? SILVESTER_TEAM_GAMES : TEAM_GAMES;
      const activeEventPool = isSilv ? SILVESTER_BASE_EVENTS : BASE_EVENTS;
      const activeQuizBank = isSilv ? SILVESTER_QUIZ_BANK : QUIZ_BANK;
      const activeActivityBank = isSilv ? SILVESTER_ACTIVITY_BANK : ACTIVITY_BANK;
      const activeMgOrder = isSilv ? SILVESTER_MINIGAME_ORDER : MINIGAME_ORDER;

      if (tile.type === 'event') {
        // In 2-Team mode, alternate Event cards and real-life Team Games!
        if (gameMode === 'teams') {
          teamTurnToggleRef.current += 1;
          if (teamTurnToggleRef.current % 2 === 1) {
            const tg = pickRandomUnused(activeTeamPool, usedTeamGameRef.current);
            soundEngine.playVsClash();
            setActiveTask({ tileIndex, type: 'team_game', teamGame: tg });
            setPhase('task');
            return;
          }
        }
        const rawEvent = pickRandomUnused(activeEventPool, usedEventRef.current);
        const eventData: EventCardData =
          rawEvent.kind === 'joker'
            ? {
                ...rawEvent,
                jokerCategory:
                  JOKER_CATEGORIES[Math.floor(Math.random() * JOKER_CATEGORIES.length)],
              }
            : rawEvent;
        setActiveTask({ tileIndex, type: 'event', eventData });
        setPhase('task');
      } else if (tile.type === 'quiz') {
        // In 2-Team mode, occasionally swap a Quiz tile for a lively Team Game (every 3rd quiz)!
        if (gameMode === 'teams' && rollCountRef.current % 3 === 2) {
          const tg = pickRandomUnused(activeTeamPool, usedTeamGameRef.current);
          soundEngine.playVsClash();
          setActiveTask({ tileIndex, type: 'team_game', teamGame: tg });
          setPhase('task');
          return;
        }
        const quizItem = pickRandomUnused(activeQuizBank[player.difficulty], usedQuizRef.current);
        setActiveTask({ tileIndex, type: 'quiz', quizItem });
        setPhase('task');
      } else if (tile.type === 'activity') {
        const activityItem = pickRandomUnused(
          activeActivityBank[player.difficulty],
          usedActivityRef.current
        );
        setActiveTask({ tileIndex, type: 'activity', activityItem });
        setPhase('task');
      } else if (tile.type === 'minigame') {
        const available = activeMgOrder.filter((id) => !usedMinigameRef.current.has(id));
        if (available.length === 0) {
          activeMgOrder.forEach((id) => usedMinigameRef.current.delete(id));
        }
        const pool = available.length > 0 ? available : activeMgOrder;
        const mgId = pool[secureRandomInt(0, pool.length - 1)];
        usedMinigameRef.current.add(mgId);
        setActiveTask({ tileIndex, type: 'minigame', minigameId: mgId });
        setPhase('task');
      }
    },
    [advanceTurn, gameMode, mapTheme]
  );

  // Physics-driven 3D Die Throw -> Hold Result -> Hide Die -> 3D Pawn Hops!
  const handleRollDice = useCallback(() => {
    if (phase !== 'idle' || !activePlayer) return;
    soundEngine.unlock();
    if (mapTheme === 'silvester') {
      christmasMusic.stop();
      silvesterMusic.start();
    } else {
      silvesterMusic.stop();
      christmasMusic.start();
    }
    setPhase('rolling');
    setRolledValue(null);
    setStatusMessage('A kocka gurul...');

    const finalRoll = secureRandomInt(1, 6);
    rollCountRef.current += 1;
    const thisRollNum = rollCountRef.current;
    boardRef.current?.setDiceStyle('classic');
    soundEngine.playDiceThrow();

    boardRef.current?.rollDiceTo(finalRoll, async () => {
      if (animCancelledRef.current) return;
      setRolledValue(finalRoll);
      showToast(`${activePlayer.name} dobott: ${finalRoll}!`);
      setStatusMessage(`${activePlayer.name} dobott: ${finalRoll}`);

      // Pause briefly so the gleaming 3D rolled face is unmistakably readable on TV
      await new Promise((r) => window.setTimeout(r, 950));
      if (animCancelledRef.current) return;

      boardRef.current?.setDiceMode('hidden');
      setPhase('moving');
      setStatusMessage(`${activePlayer.name} lép ${finalRoll} mezőt...`);

      const startPos = activePlayer.position;
      const targetPos = Math.min(LAST_TILE_INDEX, startPos + finalRoll);
      const landedPos = await animateHopSteps(activePlayer.id, startPos, targetPos);

      if (checkVictory(activePlayer.id, landedPos)) return;
      if (animCancelledRef.current) return;

      // Every 5th roll on CHRISTMAS map -> Dramatic Santa Sleigh Flyover & fair rotating VS pair!
      if (mapTheme === 'christmas' && thisRollNum % 5 === 0 && players.length >= 2) {
        let pool1 = players.filter((p) => !usedSantaPlayersRef.current.has(p.id));
        if (pool1.length === 0) {
          usedSantaPlayersRef.current.clear();
          pool1 = [...players];
        }
        const fighter1 = pool1[Math.floor(Math.random() * pool1.length)];
        usedSantaPlayersRef.current.add(fighter1.id);

        const pairKey = (a: string, b: string) => [a, b].sort().join('|');
        const remaining = players.filter((p) => p.id !== fighter1.id);
        let pool2 = remaining.filter((p) => !usedSantaPairsRef.current.has(pairKey(fighter1.id, p.id)));
        if (pool2.length === 0) {
          remaining.forEach((p) => usedSantaPairsRef.current.delete(pairKey(fighter1.id, p.id)));
          pool2 = remaining;
        }
        const unseenSecond = pool2.filter((p) => !usedSantaPlayersRef.current.has(p.id));
        const finalPool2 = unseenSecond.length > 0 ? unseenSecond : pool2;
        const fighter2 = finalPool2[Math.floor(Math.random() * finalPool2.length)];
        usedSantaPlayersRef.current.add(fighter2.id);
        usedSantaPairsRef.current.add(pairKey(fighter1.id, fighter2.id));

        setSantaRollNumber(thisRollNum);
        setPhase('santa_flyover');
        setStatusMessage('Megérkezett a Mikulás!');
        soundEngine.playSantaArrival();
        boardRef.current?.setDiceMode('hidden');
        boardRef.current?.setCameraMode('overview');
        boardRef.current?.triggerSantaFlyover(() => {
          if (animCancelledRef.current) return;
          const santaDuel = pickRandomUnused(SANTA_VS_GAMES, usedSantaVsRef.current);
          soundEngine.playVsClash();
          boardRef.current?.triggerBurstAtTile(landedPos, '#FDE047', 34);
          showToast(`Mikulás VS! ${fighter1.name} vs ${fighter2.name}!`);
          setInputSignal(null);
          setActiveTask({
            tileIndex: landedPos,
            type: 'vs_duel',
            vsDuel: santaDuel,
            vsChallengerId: fighter1.id,
            vsOpponentId: fighter2.id,
            isSantaDuel: true,
          });
          setPhase('task');
        });
        return;
      }

      // Check if another player is already standing on this exact tile -> Real-Life VS Duel!
      const opponent =
        landedPos > 0 && landedPos < LAST_TILE_INDEX
          ? players.find((p) => p.id !== activePlayer.id && p.position === landedPos)
          : undefined;

      await new Promise((r) => window.setTimeout(r, 340));
      if (animCancelledRef.current) return;
      if (opponent) {
        const duelPool = mapTheme === 'silvester' ? SILVESTER_VS_DUELS : VS_DUELS;
        const duel = pickRandomUnused(duelPool, usedVsRef.current);
        soundEngine.playVsClash();
        boardRef.current?.setDiceMode('hidden');
        boardRef.current?.setCameraMode('turn_focus', activePlayer.id);
        boardRef.current?.triggerTileClash(landedPos, activePlayer.id, opponent.id);
        setInputSignal(null);
        setClashPair({
          challenger: { ...activePlayer, position: landedPos },
          opponent,
          tileNumber: landedPos + 1,
        });
        setPhase('vs_clash');
        setStatusMessage(`Ugyanaz a mező! ${activePlayer.name} vs ${opponent.name}`);
        await new Promise((r) => window.setTimeout(r, 1650));
        if (animCancelledRef.current) return;
        setClashPair(null);
        showToast(`VS Párbaj! ${activePlayer.name} vs ${opponent.name}!`);
        setActiveTask({
          tileIndex: landedPos,
          type: 'vs_duel',
          vsDuel: duel,
          vsChallengerId: activePlayer.id,
          vsOpponentId: opponent.id,
          isSantaDuel: false,
        });
        setPhase('task');
        return;
      }

      openTaskForTile(landedPos, { ...activePlayer, position: landedPos });
    });
  }, [phase, activePlayer, players, mapTheme, animateHopSteps, checkVictory, openTaskForTile, showToast]);

  // Bonus step rewards executed directly on the 3D board!
  const handleQuizComplete = useCallback(
    async (bonusSteps: number, correct: boolean) => {
      const p = activePlayer;
      setActiveTask(null);
      setPlayers((prev) =>
        prev.map((item) =>
          item.id === p.id
            ? {
                ...item,
                stats: {
                  ...item.stats,
                  quizTotal: item.stats.quizTotal + 1,
                  quizCorrect: item.stats.quizCorrect + (correct ? 1 : 0),
                  totalBonusSteps: item.stats.totalBonusSteps + bonusSteps,
                },
              }
            : item
        )
      );

      if (bonusSteps > 0) {
        setPhase('bonus_moving');
        setStatusMessage(`Bónuszlépés: +${bonusSteps}`);
        showToast(`${p.name}: +${bonusSteps} bónuszlépés!`);
        boardRef.current?.triggerBurstAtTile(p.position, '#FDE047', 18);
        const landed = await animateHopSteps(p.id, p.position, p.position + bonusSteps);
        if (animCancelledRef.current || checkVictory(p.id, landed)) return;
        await new Promise((r) => window.setTimeout(r, 320));
        if (animCancelledRef.current) return;
      }

      advanceTurn();
    },
    [activePlayer, animateHopSteps, checkVictory, advanceTurn, showToast]
  );

  const handleActivityComplete = useCallback(
    async (guesserId: string | null) => {
      const presenter = activePlayer;
      setActiveTask(null);

      if (!guesserId) {
        advanceTurn();
        return;
      }

      // In 2-Team mode, the active team itself gets +2 bonus steps (no rival helper bonus)!
      if (guesserId === presenter.id) {
        setPlayers((prev) =>
          prev.map((item) =>
            item.id === presenter.id
              ? {
                  ...item,
                  stats: {
                    ...item.stats,
                    activityWon: item.stats.activityWon + 1,
                    totalBonusSteps: item.stats.totalBonusSteps + 2,
                  },
                }
              : item
          )
        );
        setPhase('bonus_moving');
        setStatusMessage(`${presenter.name}: +2 bónuszlépés`);
        showToast(`${presenter.name}: +2 bónuszlépés!`);
        const landedPresenter = await animateHopSteps(
          presenter.id,
          presenter.position,
          presenter.position + 2
        );
        if (animCancelledRef.current || checkVictory(presenter.id, landedPresenter)) return;
        await new Promise((r) => window.setTimeout(r, 320));
        if (animCancelledRef.current) return;
        advanceTurn();
        return;
      }

      const guesser = players.find((p) => p.id === guesserId);
      setPlayers((prev) =>
        prev.map((item) => {
          if (item.id === presenter.id) {
            return {
              ...item,
              stats: {
                ...item.stats,
                activityWon: item.stats.activityWon + 1,
                totalBonusSteps: item.stats.totalBonusSteps + 2,
              },
            };
          }
          if (item.id === guesserId) {
            return {
              ...item,
              stats: {
                ...item.stats,
                activityGuessed: item.stats.activityGuessed + 1,
                totalBonusSteps: item.stats.totalBonusSteps + 1,
              },
            };
          }
          return item;
        })
      );

      setPhase('bonus_moving');
      setStatusMessage(`${presenter.name}: +2 bónuszlépés`);
      showToast(`${presenter.name} (+2) · ${guesser?.name ?? ''} (+1)!`);
      const landedPresenter = await animateHopSteps(
        presenter.id,
        presenter.position,
        presenter.position + 2
      );
      if (animCancelledRef.current || checkVictory(presenter.id, landedPresenter)) return;

      if (guesser) {
        setStatusMessage(`${guesser.name}: +1 bónuszlépés`);
        const landedGuesser = await animateHopSteps(
          guesser.id,
          guesser.position,
          guesser.position + 1
        );
        if (animCancelledRef.current || checkVictory(guesser.id, landedGuesser)) return;
      }

      await new Promise((r) => window.setTimeout(r, 320));
      if (animCancelledRef.current) return;
      advanceTurn();
    },
    [activePlayer, players, animateHopSteps, checkVictory, advanceTurn, showToast]
  );

  const handleMinigameComplete = useCallback(
    async (bonusSteps: number, label: string) => {
      const p = activePlayer;
      setActiveTask(null);
      setPlayers((prev) =>
        prev.map((item) =>
          item.id === p.id
            ? {
                ...item,
                stats: {
                  ...item.stats,
                  minigameBonus: item.stats.minigameBonus + bonusSteps,
                  totalBonusSteps: item.stats.totalBonusSteps + bonusSteps,
                },
              }
            : item
        )
      );

      if (bonusSteps > 0) {
        setPhase('bonus_moving');
        setStatusMessage(`Minijáték jutalom: +${bonusSteps}`);
        showToast(label);
        const landed = await animateHopSteps(p.id, p.position, p.position + bonusSteps);
        if (animCancelledRef.current || checkVictory(p.id, landed)) return;
        await new Promise((r) => window.setTimeout(r, 320));
        if (animCancelledRef.current) return;
      }

      advanceTurn();
    },
    [activePlayer, animateHopSteps, checkVictory, advanceTurn, showToast]
  );

  const handleEventComplete = useCallback(
    async (result: { stepDelta?: number; swapWithPlayerId?: string }) => {
      const p = activePlayer;
      setActiveTask(null);

      if (result.swapWithPlayerId) {
        const target = players.find((item) => item.id === result.swapWithPlayerId);
        if (target) {
          setPhase('bonus_moving');
          setStatusMessage(`Helycsere: ${p.name} ↔ ${target.name}`);
          showToast(`Helycsere! ${p.name} ↔ ${target.name}`);
          boardRef.current?.setCameraMode('overview');
          const posA = p.position;
          const posB = target.position;
          setDisplayPositions((prev) => ({ ...prev, [p.id]: posB, [target.id]: posA }));
          await new Promise((r) => window.setTimeout(r, 750));
          if (animCancelledRef.current) return;
          setPlayers((prev) =>
            prev.map((item) => {
              if (item.id === p.id) return { ...item, position: posB };
              if (item.id === target.id) return { ...item, position: posA };
              return item;
            })
          );
          if (checkVictory(p.id, posB) || checkVictory(target.id, posA)) return;
        }
      } else if (result.stepDelta && result.stepDelta !== 0) {
        setPhase('bonus_moving');
        const label = result.stepDelta > 0 ? `+${result.stepDelta}` : `${result.stepDelta}`;
        setStatusMessage(`Esemény: ${label} lépés`);
        showToast(`${p.name}: ${label} lépés`);
        if (result.stepDelta > 0) {
          setPlayers((prev) =>
            prev.map((item) =>
              item.id === p.id
                ? {
                    ...item,
                    stats: {
                      ...item.stats,
                      totalBonusSteps: item.stats.totalBonusSteps + result.stepDelta!,
                    },
                  }
                : item
            )
          );
        }
        const landed = await animateHopSteps(p.id, p.position, p.position + result.stepDelta);
        if (animCancelledRef.current || checkVictory(p.id, landed)) return;
        await new Promise((r) => window.setTimeout(r, 320));
        if (animCancelledRef.current) return;
      }

      advanceTurn();
    },
    [activePlayer, players, animateHopSteps, checkVictory, advanceTurn, showToast]
  );

  const handleGoldenRoll = useCallback(() => {
    if (phase !== 'golden_roll' || goldenRolling || !goldenRollPlayerId) return;
    const roller = players.find((p) => p.id === goldenRollPlayerId);
    if (!roller) {
      setGoldenRollPlayerId(null);
      advanceTurn();
      return;
    }

    soundEngine.unlock();
    setGoldenRolling(true);
    setRolledValue(null);
    setStatusMessage(`${roller.name} az Aranykockával dob...`);
    soundEngine.playGoldenDiceCharge();

    // Strictly 4, 5, or 6! (unbiased cryptographically random)
    const goldenVal = secureRandomInt(4, 6);
    boardRef.current?.rollDiceTo(goldenVal, async () => {
      if (animCancelledRef.current) return;
      setRolledValue(goldenVal);
      showToast(`Aranykocka! ${roller.name}: +${goldenVal} lépés!`);
      setStatusMessage(`Aranykocka: +${goldenVal} lépés!`);
      boardRef.current?.triggerBurstAtTile(roller.position, '#FDE047', 38);

      await new Promise((r) => window.setTimeout(r, 1150));
      if (animCancelledRef.current) return;

      boardRef.current?.setDiceMode('hidden');
      boardRef.current?.setDiceStyle('classic');
      setPhase('bonus_moving');
      setPlayers((prev) =>
        prev.map((item) =>
          item.id === roller.id
            ? {
                ...item,
                stats: {
                  ...item.stats,
                  totalBonusSteps: item.stats.totalBonusSteps + goldenVal,
                },
              }
            : item
        )
      );

      const landed = await animateHopSteps(roller.id, roller.position, roller.position + goldenVal);
      setGoldenRolling(false);
      setGoldenRollPlayerId(null);
      if (animCancelledRef.current || checkVictory(roller.id, landed)) return;
      await new Promise((r) => window.setTimeout(r, 340));
      if (animCancelledRef.current) return;
      advanceTurn();
    });
  }, [phase, goldenRolling, goldenRollPlayerId, players, animateHopSteps, checkVictory, advanceTurn, showToast]);

  const handleVsDuelComplete = useCallback(
    async (winnerId: string | null) => {
      const wasSantaDuel = Boolean(activeTask?.isSantaDuel);
      setActiveTask(null);

      if (!winnerId) {
        showToast(
          wasSantaDuel ? 'Döntetlen — a Mikulás tovább repül!' : 'Döntetlen párbaj — folytassuk!'
        );
        advanceTurn();
        return;
      }

      const duelWinner = players.find((item) => item.id === winnerId);
      if (!duelWinner) {
        advanceTurn();
        return;
      }

      if (wasSantaDuel) {
        // Winner of Santa's controller-free VS game immediately rolls the royal Golden Die (4–6)!
        setPlayers((prev) =>
          prev.map((item) =>
            item.id === winnerId
              ? { ...item, stats: { ...item.stats, vsWins: item.stats.vsWins + 1 } }
              : item
          )
        );
        setGoldenRollPlayerId(winnerId);
        setGoldenRolling(false);
        setRolledValue(null);
        setStatusMessage(`${duelWinner.name} megkapta az Aranykockát (4–6)!`);
        showToast(`${duelWinner.name} nyerte az Aranykockát!`);
        boardRef.current?.triggerBurstAtTile(duelWinner.position, '#FDE047', 30);
        boardRef.current?.setDiceStyle('gold');
        boardRef.current?.setCameraMode('roll', winnerId);
        boardRef.current?.setDiceMode('ready');
        setPhase('golden_roll');
        return;
      }

      setPlayers((prev) =>
        prev.map((item) =>
          item.id === winnerId
            ? {
                ...item,
                stats: {
                  ...item.stats,
                  vsWins: item.stats.vsWins + 1,
                  totalBonusSteps: item.stats.totalBonusSteps + 2,
                },
              }
            : item
        )
      );

      setPhase('bonus_moving');
      setStatusMessage(`${duelWinner.name} nyerte a VS-párbajt! +2 lépés`);
      showToast(`${duelWinner.name} nyerte a párbajt! (+2)`);
      boardRef.current?.triggerBurstAtTile(duelWinner.position, '#FACC15', 26);
      const landed = await animateHopSteps(duelWinner.id, duelWinner.position, duelWinner.position + 2);
      if (animCancelledRef.current || checkVictory(duelWinner.id, landed)) return;
      await new Promise((r) => window.setTimeout(r, 320));
      if (animCancelledRef.current) return;
      advanceTurn();
    },
    [activeTask?.isSantaDuel, players, animateHopSteps, checkVictory, advanceTurn, showToast]
  );

  const handleTeamGameComplete = useCallback(
    async (winnerTeamId: string | null) => {
      setActiveTask(null);
      setInputSignal(null);

      if (!winnerTeamId) {
        showToast('Csapatjáték: most nem járt bónuszlépés!');
        advanceTurn();
        return;
      }

      const team = players.find((item) => item.id === winnerTeamId);
      if (!team) {
        advanceTurn();
        return;
      }

      setPlayers((prev) =>
        prev.map((item) =>
          item.id === winnerTeamId
            ? {
                ...item,
                stats: {
                  ...item.stats,
                  vsWins: item.stats.vsWins + 1,
                  totalBonusSteps: item.stats.totalBonusSteps + 2,
                },
              }
            : item
        )
      );

      setPhase('bonus_moving');
      setStatusMessage(`${team.name} nyerte a csapatjátékot! +2 lépés`);
      showToast(`${team.name}: +2 bónuszlépés!`);
      boardRef.current?.triggerBurstAtTile(team.position, '#2DD4BF', 28);
      const landed = await animateHopSteps(team.id, team.position, team.position + 2);
      if (animCancelledRef.current || checkVictory(team.id, landed)) return;
      await new Promise((r) => window.setTimeout(r, 320));
      if (animCancelledRef.current) return;
      advanceTurn();
    },
    [players, animateHopSteps, checkVictory, advanceTurn, showToast]
  );

  // Unified Gamepad handler with global glowing menu navigation
  const handleGamepadInput = useCallback(
    (event: GamepadInputEvent) => {
      soundEngine.unlock();
      setControllerActive(true);

      if (phase === 'task') {
        inputSeqRef.current += 1;
        setInputSignal({ seq: inputSeqRef.current, event });
        return;
      }

      if (phase === 'title') {
        titleThemeMusic.start();
        if (event.direction === 'left' || event.direction === 'right') {
          handleChangeMapTheme(mapTheme === 'christmas' ? 'silvester' : 'christmas');
          return;
        }
      }

      if (
        phase === 'title' ||
        phase === 'lobby' ||
        phase === 'victory' ||
        phase === 'idle' ||
        phase === 'golden_roll'
      ) {
        if (event.direction) {
          if (controllerNav.move(event.direction)) {
            soundEngine.playUiNav();
          }
          return;
        }
        if (event.confirm) {
          if (phase === 'golden_roll' && goldenRolling) return;
          controllerNav.confirm();
          return;
        }
        if (event.cancel) {
          if (document.activeElement instanceof HTMLInputElement) {
            document.activeElement.blur();
          }
          if (phase === 'idle' || phase === 'golden_roll') {
            controllerNav.clear();
            controllerNav.ensureFocus(true);
            soundEngine.playUiNav();
          }
        }
      }
    },
    [phase, goldenRolling, mapTheme, handleChangeMapTheme]
  );

  const { status: gamepadStatus, axesRef } = useGamepad(
    handleGamepadInput,
    phase === 'title' || phase === 'lobby'
  );

  // Activate persistent glowing focus indicator as soon as any controller is detected
  useEffect(() => {
    if (gamepadStatus.connectedCount > 0) {
      setControllerActive(true);
    }
  }, [gamepadStatus.connectedCount]);

  // Keep the glowing controller highlight synced to the active screen's default control
  useEffect(() => {
    if (
      phase === 'task' ||
      phase === 'moving' ||
      phase === 'bonus_moving' ||
      phase === 'rolling' ||
      phase === 'turn_handoff' ||
      phase === 'vs_clash' ||
      phase === 'santa_flyover' ||
      phase === 'rocket_salvo' ||
      phase === 'fireworks_finale' ||
      (phase === 'golden_roll' && goldenRolling)
    ) {
      controllerNav.clear();
      return;
    }

    if (!controllerActive) return;

    const raf = window.requestAnimationFrame(() => {
      controllerNav.ensureFocus(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [phase, controllerActive, goldenRolling]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLButtonElement
      ) {
        return;
      }
      if (e.code === 'KeyM') {
        toggleMute();
        return;
      }
      if (phase === 'title' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
        e.preventDefault();
        handleChangeMapTheme(mapTheme === 'christmas' ? 'silvester' : 'christmas');
      } else if (phase === 'title' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        handleEnterLobby();
      } else if (phase === 'idle' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        handleRollDice();
      } else if (phase === 'golden_roll' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        handleGoldenRoll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, mapTheme, handleChangeMapTheme, handleEnterLobby, handleRollDice, handleGoldenRoll, toggleMute]);

  const handleChangeCount = (count: number) => {
    soundEngine.playUiNav();
    setPlayers((prev) => {
      if (count === prev.length) return prev;
      if (count < prev.length) return prev.slice(0, count);
      const next = [...prev];
      const taken = new Set(next.map((p) => p.colorTheme.id));
      while (next.length < count) {
        const theme = PLAYER_THEMES.find((t) => !taken.has(t.id)) ?? PLAYER_THEMES[next.length % 6];
        taken.add(theme.id);
        next.push({
          id: `p-${Date.now()}-${next.length}`,
          name: `${next.length + 1}. játékos`,
          difficulty: 'normal',
          controllerEase: false,
          colorTheme: theme,
          position: 0,
          stats: {
            quizCorrect: 0,
            quizTotal: 0,
            activityWon: 0,
            activityGuessed: 0,
            minigameBonus: 0,
            vsWins: 0,
            totalBonusSteps: 0,
          },
        });
      }
      return next;
    });
  };

  const handleChangeMode = (mode: GameMode) => {
    if (mode === gameMode) return;
    soundEngine.playUiNav();
    if (mode === 'teams') {
      soloPlayersRef.current = players;
      const nextTeams = teamPlayersRef.current ?? createDefaultTeams();
      setPlayers(nextTeams);
      const posMap: Record<string, number> = {};
      nextTeams.forEach((t) => {
        posMap[t.id] = 0;
      });
      setDisplayPositions(posMap);
    } else {
      teamPlayersRef.current = players;
      const nextSolo = soloPlayersRef.current ?? createDefaultPlayers(5);
      setPlayers(nextSolo);
      const posMap: Record<string, number> = {};
      nextSolo.forEach((p) => {
        posMap[p.id] = 0;
      });
      setDisplayPositions(posMap);
    }
    setActiveIdx(0);
    setGameMode(mode);
  };

  const handleToggleTeamMember = (teamId: string, memberName: string) => {
    soundEngine.playUiNav();
    setPlayers((prev) =>
      prev.map((team) => {
        const curr = team.members ?? [];
        if (team.id === teamId) {
          return curr.includes(memberName)
            ? { ...team, members: curr.filter((m) => m !== memberName) }
            : { ...team, members: [...curr, memberName] };
        }
        // Keep each family member cleanly on at most one team
        return { ...team, members: curr.filter((m) => m !== memberName) };
      })
    );
  };

  const handleUpdatePlayer = (
    id: string,
    patch: Partial<Pick<Player, 'name' | 'difficulty' | 'colorTheme' | 'controllerEase'>>
  ) => {
    setPlayers((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const startNewGame = (keepPlayers = true) => {
    soundEngine.unlock();
    if (mapTheme === 'silvester') {
      christmasMusic.stop();
      silvesterMusic.start();
    } else {
      silvesterMusic.stop();
      christmasMusic.start();
    }
    soundEngine.playSuccessChord();
    animCancelledRef.current = false;
    usedQuizRef.current.clear();
    usedActivityRef.current.clear();
    usedEventRef.current.clear();
    usedVsRef.current.clear();
    usedSantaVsRef.current.clear();
    usedTeamGameRef.current.clear();
    usedSantaPlayersRef.current.clear();
    usedSantaPairsRef.current.clear();
    lastSalvoRoundRef.current = 0;
    teamTurnToggleRef.current = 0;
    rollCountRef.current = 0;
    usedMinigameRef.current.clear();
    setGoldenRollPlayerId(null);
    setGoldenRolling(false);
    boardRef.current?.setDiceStyle('classic');

    let firstId = 'p-1';
    setPlayers((prev) => {
      const cleaned = keepPlayers
        ? prev.map((p, i) => ({
            ...resetPlayerStats(p),
            name: p.name.trim() || `${i + 1}. játékos`,
          }))
        : createDefaultPlayers(prev.length);
      firstId = cleaned[0]?.id ?? 'p-1';
      const posMap: Record<string, number> = {};
      cleaned.forEach((p) => {
        posMap[p.id] = 0;
      });
      setDisplayPositions(posMap);
      return cleaned;
    });

    setActiveIdx(0);
    setRound(1);
    setRolledValue(null);
    setActiveTask(null);
    setClashPair(null);
    setWinner(null);
    setStatusMessage(null);

    // Kick off first turn with dramatic player transition & 3D die reveal!
    if (handoffTimerRef.current) window.clearTimeout(handoffTimerRef.current);
    setInputSignal(null);
    handoffTimerRef.current = window.setTimeout(() => beginPlayerTurn(firstId), 60);
  };

  const returnToLobby = () => {
    soundEngine.playUiNav();
    animCancelledRef.current = true;
    if (handoffTimerRef.current) window.clearTimeout(handoffTimerRef.current);
    setInputSignal(null);
    boardRef.current?.setDiceStyle('classic');
    boardRef.current?.setDiceMode('hidden');
    boardRef.current?.setCameraMode('lobby');
    setGoldenRollPlayerId(null);
    setGoldenRolling(false);
    setActiveTask(null);
    setClashPair(null);
    setWinner(null);
    setStatusMessage(null);
    setRolledValue(null);
    setPhase('lobby');
  };

  const returnToTitle = () => {
    soundEngine.playUiNav();
    animCancelledRef.current = true;
    if (handoffTimerRef.current) window.clearTimeout(handoffTimerRef.current);
    setInputSignal(null);
    christmasMusic.stop();
    silvesterMusic.stop();
    boardRef.current?.setDiceStyle('classic');
    boardRef.current?.setDiceMode('hidden');
    boardRef.current?.setCameraMode('title');
    setGoldenRollPlayerId(null);
    setGoldenRolling(false);
    setActiveTask(null);
    setClashPair(null);
    setWinner(null);
    setStatusMessage(null);
    setRolledValue(null);
    setPhase('title');
  };

  const otherPlayers = useMemo(
    () => players.filter((p) => p.id !== activePlayer?.id),
    [players, activePlayer?.id]
  );

  return (
    <div className="relative w-full h-dvh flex flex-col bg-[#B5CFE2] overflow-hidden">
      {/* Compact Top Status Bar during active play (solid/translucent, NO backdrop-blur over WebGL!) */}
      {phase !== 'title' && phase !== 'lobby' && (
        <header className="relative z-20 shrink-0 h-14 px-4 sm:px-6 flex items-center justify-between gap-4 bg-[#163125]/95 border-b border-[#3A5A46] text-[#FFFBF2]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-lg sm:text-xl font-bold tracking-tight whitespace-nowrap shrink-0 text-[#FDE68A]">
              Családi Expedíció
            </span>
            <span className="text-[#8CA08A] hidden sm:inline" aria-hidden="true">·</span>
            <div className="flex items-center gap-2 min-w-0">
              <PawnIcon theme={activePlayer.colorTheme} size={26} className="shrink-0" />
              <span className="font-extrabold text-sm sm:text-base truncate max-w-[180px]">
                {activePlayer.name}
              </span>
              <span className="text-xs sm:text-sm text-[#D6E0D3] hidden md:inline whitespace-nowrap">
                ({DIFFICULTY_META[activePlayer.difficulty].label})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <span className="text-sm sm:text-base font-bold text-[#F3EAD3] tabular-nums whitespace-nowrap">
              {round}. kör
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleNextTrack}
                title={`Következő dal: ${activeTracks[trackIdx]?.title} — ${activeTracks[trackIdx]?.style}`}
                aria-label={mapTheme === 'silvester' ? 'Következő szilveszteri dal' : 'Következő karácsonyi dal'}
                className="focus-ring cursor-pointer h-9 px-2.5 rounded-lg bg-[#244A39] hover:bg-[#2F5F4A] flex items-center gap-1.5 transition-colors text-[#FDE68A]"
              >
                <Music className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline text-xs font-bold text-[#FFFBF2] max-w-[130px] truncate">
                  {activeTracks[trackIdx]?.title}
                </span>
                <SkipForward className="w-3.5 h-3.5 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => boardRef.current?.resetCamera()}
                title="Kamera alaphelyzetbe"
                aria-label="Kamera alaphelyzetbe"
                className="focus-ring cursor-pointer w-9 h-9 rounded-lg bg-[#244A39] hover:bg-[#2F5F4A] flex items-center justify-center transition-colors"
              >
                <Compass className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                title="Teljes képernyő (F11)"
                aria-label="Teljes képernyő váltása"
                className="focus-ring cursor-pointer w-9 h-9 rounded-lg bg-[#244A39] hover:bg-[#2F5F4A] flex items-center justify-center transition-colors"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={returnToTitle}
                title="Kezdőképernyő"
                aria-label="Vissza a kezdőképernyőre"
                className="focus-ring cursor-pointer w-9 h-9 rounded-lg bg-[#244A39] hover:bg-[#2F5F4A] flex items-center justify-center transition-colors"
              >
                <Home className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggleMute}
                title={muted ? 'Hang bekapcsolása (M)' : 'Némítás (M)'}
                aria-label={muted ? 'Hang bekapcsolása' : 'Némítás'}
                className="focus-ring cursor-pointer w-9 h-9 rounded-lg bg-[#244A39] hover:bg-[#2F5F4A] flex items-center justify-center transition-colors"
              >
                {muted ? <VolumeX className="w-4 h-4 text-[#FCA5A5]" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Full-Viewport 3D Three.js Diorama Engine & Hero 3D Dice */}
      <main className="relative flex-1 min-h-0 overflow-hidden">
        <GameBoard3D
          ref={boardRef}
          mapTheme={mapTheme}
          players={players}
          activePlayerId={activePlayer?.id ?? ''}
          displayPositions={displayPositions}
          highlightTileIndex={activeTask?.tileIndex ?? null}
          isLobbyPreview={phase === 'title' || phase === 'lobby'}
          onDiceClick={phase === 'golden_roll' ? handleGoldenRoll : handleRollDice}
        />

        {/* Theatrical Roll Call-to-Action right beneath the floating 3D die! */}
        {(phase === 'idle' || phase === 'golden_roll' || (phase === 'rolling' && rolledValue !== null)) && (
          <div className="pointer-events-none absolute inset-x-0 bottom-20 sm:bottom-24 flex justify-center z-20 px-4">
            {phase === 'golden_roll' ? (
              goldenRolling && rolledValue !== null ? (
                <div className="rounded-2xl bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#78350F] border-[3px] border-[#FEF08A] text-[#FFFBEB] font-display text-3xl sm:text-4xl font-bold px-9 py-3 shadow-[0_12px_40px_rgba(245,158,11,0.55)] tabular-nums">
                  Aranykocka: +{rolledValue}!
                </div>
              ) : !goldenRolling ? (
                <button
                  type="button"
                  data-gp-default="true"
                  onClick={handleGoldenRoll}
                  className="pointer-events-auto focus-ring cursor-pointer inline-flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#D97706] hover:brightness-110 active:scale-[0.97] border-[3px] border-[#FFFBEB] text-[#451A03] font-extrabold text-xl sm:text-2xl px-9 py-4 shadow-[0_16px_42px_rgba(245,158,11,0.58)] transition-all whitespace-nowrap"
                >
                  <Crown className="w-7 h-7" />
                  {players.find((p) => p.id === goldenRollPlayerId)?.name ?? activePlayer.name} — Aranykocka dobás (4–6)!
                </button>
              ) : null
            ) : phase === 'idle' ? (
              <button
                type="button"
                data-gp-default="true"
                onClick={handleRollDice}
                className="pointer-events-auto focus-ring cursor-pointer inline-flex items-center gap-3 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] active:scale-[0.97] border-[3px] border-[#FFFBF2] text-[#FFFBF2] font-extrabold text-xl sm:text-2xl px-9 py-3.5 shadow-[0_14px_34px_rgba(24,18,12,0.42)] transition-all whitespace-nowrap"
              >
                <Dices className="w-7 h-7" />
                {activePlayer.name} — Dobás!
              </button>
            ) : (
              <div className="rounded-2xl bg-[#1E241E]/92 border-2 border-[#F59E0B] text-[#FFFBF2] font-display text-3xl sm:text-4xl font-bold px-8 py-2.5 shadow-2xl tabular-nums">
                Dobás: {rolledValue}!
              </div>
            )}
          </div>
        )}

        {/* Unified Bottom Player Progress Dock (zero side-panel clutter!) */}
        {phase !== 'title' && phase !== 'lobby' && phase !== 'victory' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 px-3 sm:px-5 flex items-center justify-center z-10">
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-[#FFFBF2]/94 border-2 border-[#7C5B3E]/65 shadow-[0_10px_28px_rgba(20,20,14,0.28)] px-3 py-2 max-w-[96vw]">
              {players.map((p, i) => {
                const isCurr = i === activeIdx;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1 transition-all ${
                      isCurr
                        ? 'bg-[#FEF3C7] ring-2 ring-[#D97706] text-[#1E241E]'
                        : 'text-[#4A3E32]'
                    }`}
                  >
                    <PawnIcon theme={p.colorTheme} size={22} />
                    <span className="text-xs sm:text-sm font-extrabold truncate max-w-[92px] hidden sm:inline">
                      {p.name}
                    </span>
                    <span className="text-xs sm:text-sm font-bold tabular-nums">
                      {p.position}
                    </span>
                  </div>
                );
              })}
              {statusMessage && phase !== 'idle' && (
                <span className="pl-2 border-l border-[#D5C7A7] text-xs sm:text-sm font-bold text-[#5C4B3B] whitespace-nowrap">
                  {statusMessage}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Brief Toast Feedback */}
        {toastMessage && (
          <div
            key={toastMessage}
            className="animate-toast-pop pointer-events-none fixed left-1/2 top-20 z-30 rounded-2xl bg-[#1E241E]/95 border border-[#F59E0B]/80 text-[#FFFBF2] px-6 py-2.5 font-extrabold text-lg sm:text-xl shadow-2xl whitespace-nowrap"
          >
            {toastMessage}
          </div>
        )}
      </main>

      {/* Theatrical Next Player Turn Transition Overlay */}
      {phase === 'turn_handoff' && (
        <TurnTransitionOverlay player={activePlayer} round={round} />
      )}

      {/* Dramatic Same-Tile Collision VS Clash Overlay */}
      {phase === 'vs_clash' && clashPair && (
        <VsClashOverlay
          challenger={clashPair.challenger}
          opponent={clashPair.opponent}
          tileNumber={clashPair.tileNumber}
        />
      )}

      {/* Dramatic Santa Flyover Banner Overlay every 5th roll on Christmas map */}
      {phase === 'santa_flyover' && (
        <SantaFlyoverOverlay rollNumber={santaRollNumber} />
      )}

      {/* Silvester 5th-round Rocket Salvo Overlay */}
      {phase === 'rocket_salvo' && (
        <RocketSalvoOverlay roundNumber={round} />
      )}

      {/* Silvester Victory Fireworks Finale Overlay */}
      {phase === 'fireworks_finale' && winner && (
        <FireworksFinaleOverlay winnerName={winner.name} />
      )}

      {/* Title Screen Overlay */}
      {phase === 'title' && (
        <TitleScreen
          mapTheme={mapTheme}
          onChangeMapTheme={handleChangeMapTheme}
          onStart={handleEnterLobby}
          muted={muted}
          isFullscreen={isFullscreen}
          onToggleMute={toggleMute}
          onToggleFullscreen={toggleFullscreen}
        />
      )}

      {/* Lobby Overlay */}
      {phase === 'lobby' && (
        <Lobby
          mapTheme={mapTheme}
          gameMode={gameMode}
          onChangeMode={handleChangeMode}
          players={players}
          onChangeCount={handleChangeCount}
          onUpdatePlayer={handleUpdatePlayer}
          onToggleTeamMember={handleToggleTeamMember}
          onStart={() => startNewGame(true)}
          gamepadStatus={gamepadStatus}
          muted={muted}
          onToggleMute={toggleMute}
          onToggleFullscreen={toggleFullscreen}
          musicTitle={activeTracks[trackIdx]?.title ?? ''}
          musicStyle={activeTracks[trackIdx]?.style ?? ''}
          onNextTrack={handleNextTrack}
        />
      )}

      {/* Centered TV-Readable Task Card Overlay */}
      {phase === 'task' && activeTask && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-[#10261D]/55">
          <div className="animate-card-enter w-full max-w-[960px] max-h-[95dvh] overflow-y-auto rounded-[24px] bg-[#FFFBF2] border-[4px] border-[#1F4A36] shadow-[0_32px_90px_rgba(12,24,18,0.58)] p-4 sm:p-5 lg:p-6">
            {activeTask.type === 'quiz' && activeTask.quizItem && (
              <QuizCard
                key={`quiz-${activeTask.tileIndex}-${activeTask.quizItem.id}`}
                player={activePlayer}
                item={activeTask.quizItem}
                inputSignal={inputSignal}
                onComplete={handleQuizComplete}
              />
            )}

            {activeTask.type === 'activity' && activeTask.activityItem && (
              <ActivityCard
                key={`activity-${activeTask.tileIndex}-${activeTask.activityItem.id}`}
                player={activePlayer}
                otherPlayers={otherPlayers}
                item={activeTask.activityItem}
                inputSignal={inputSignal}
                onComplete={handleActivityComplete}
              />
            )}

            {activeTask.type === 'minigame' && activeTask.minigameId && (
              mapTheme === 'silvester' ? (
                <SilvesterMinigameCard
                  key={`smg-${activeTask.tileIndex}-${activeTask.minigameId}`}
                  player={activePlayer}
                  minigameId={activeTask.minigameId as SilvesterMinigameId}
                  inputSignal={inputSignal}
                  axesRef={axesRef}
                  onComplete={handleMinigameComplete}
                />
              ) : (
                <MinigameCard
                  key={`mg-${activeTask.tileIndex}-${activeTask.minigameId}`}
                  player={activePlayer}
                  minigameId={activeTask.minigameId as ChristmasMinigameId}
                  inputSignal={inputSignal}
                  axesRef={axesRef}
                  onComplete={handleMinigameComplete}
                />
              )
            )}

            {activeTask.type === 'event' && activeTask.eventData && (
              <EventCard
                key={`event-${activeTask.tileIndex}-${activeTask.eventData.id}`}
                player={activePlayer}
                otherPlayers={otherPlayers}
                event={activeTask.eventData}
                inputSignal={inputSignal}
                onComplete={handleEventComplete}
              />
            )}

            {activeTask.type === 'vs_duel' && activeTask.vsDuel && activeTask.vsOpponentId && (
              (() => {
                const opp = players.find((p) => p.id === activeTask.vsOpponentId);
                const challenger =
                  (activeTask.vsChallengerId
                    ? players.find((p) => p.id === activeTask.vsChallengerId)
                    : undefined) ?? activePlayer;
                if (!opp) return null;
                return (
                  <VsDuelCard
                    key={`vs-${activeTask.isSantaDuel ? 'santa' : 'classic'}-${activeTask.tileIndex}-${activeTask.vsDuel.id}`}
                    challenger={challenger}
                    opponent={opp}
                    duel={activeTask.vsDuel}
                    variant={activeTask.isSantaDuel ? 'santa' : 'classic'}
                    inputSignal={inputSignal}
                    onComplete={handleVsDuelComplete}
                  />
                );
              })()
            )}

            {activeTask.type === 'team_game' && activeTask.teamGame && (
              (() => {
                const otherTeam = players.find((p) => p.id !== activePlayer.id) ?? activePlayer;
                return (
                  <TeamGameCard
                    key={`tg-${activeTask.tileIndex}-${activeTask.teamGame.id}`}
                    activeTeam={activePlayer}
                    otherTeam={otherTeam}
                    game={activeTask.teamGame}
                    inputSignal={inputSignal}
                    onComplete={handleTeamGameComplete}
                  />
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* Victory Finale */}
      {phase === 'victory' && winner && (
        <VictoryModal
          mapTheme={mapTheme}
          players={players}
          winner={winner}
          roundCount={round}
          onPlayAgain={() => startNewGame(true)}
          onBackToLobby={returnToLobby}
        />
      )}
    </div>
  );
}
