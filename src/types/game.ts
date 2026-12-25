export type DifficultyProfile = 'junior' | 'normal' | 'profi';

export type GameMode = 'solo' | 'teams';

export type MapTheme = 'christmas' | 'silvester';

export type TileType = 'start' | 'quiz' | 'activity' | 'minigame' | 'event' | 'goal';

export type BiomeType = 'meadow' | 'forest' | 'river' | 'mountain' | 'summit';

export type SilvesterStage = 'streets' | 'rooftops' | 'plaza';

export type PawnShapeId = 'compass' | 'telescope' | 'leaf' | 'peak' | 'lantern' | 'boat';

export type ActivityMode = 'mutogatas' | 'koruliras' | 'rajzolas' | 'dudolas';

export type GamePhase =
  | 'title'
  | 'lobby'
  | 'turn_handoff'
  | 'idle'
  | 'rolling'
  | 'moving'
  | 'vs_clash'
  | 'santa_flyover'
  | 'rocket_salvo'
  | 'task'
  | 'golden_roll'
  | 'bonus_moving'
  | 'fireworks_finale'
  | 'victory';

export type ChristmasMinigameId =
  | 'precision'
  | 'reaction'
  | 'dodger'
  | 'memory_seq'
  | 'rhythm_tap'
  | 'balance'
  | 'target_shoot'
  | 'catch_gifts'
  | 'mash_race'
  | 'compass_match'
  | 'gift_memory'
  | 'snowflake_math';

export type SilvesterMinigameId =
  | 'countdown_stop'
  | 'champagne_pop'
  | 'confetti_sweep'
  | 'disco_beat'
  | 'neon_dodge'
  | 'balloon_pop'
  | 'dj_turntable'
  | 'sparkler_codes'
  | 'midnight_sprint'
  | 'rooftop_compass'
  | 'firework_match'
  | 'odd_symbol';

export type MinigameId = ChristmasMinigameId | SilvesterMinigameId;

export interface PlayerColorTheme {
  id: PawnShapeId;
  label: string;
  hex: string;
  darkHex: string;
  lightHex: string;
}

export interface PlayerStats {
  quizCorrect: number;
  quizTotal: number;
  activityWon: number;
  activityGuessed: number;
  minigameBonus: number;
  vsWins: number;
  totalBonusSteps: number;
}

export interface Player {
  id: string;
  name: string;
  difficulty: DifficultyProfile;
  controllerEase?: boolean;
  isTeam?: boolean;
  members?: string[];
  colorTheme: PlayerColorTheme;
  position: number;
  stats: PlayerStats;
}

export interface BoardTile {
  index: number;
  x: number;
  y: number;
  type: TileType;
  biome: BiomeType;
  label?: string;
}

export interface QuizKnowledgeItem {
  id: string;
  kind: 'knowledge';
  category: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  funFact: string;
}

export interface QuizEstimationItem {
  id: string;
  kind: 'estimation';
  category: string;
  question: string;
  answer: number;
  unit: string;
  tolerance: number;
  min: number;
  max: number;
  step: number;
  funFact: string;
}

export type QuizItem = QuizKnowledgeItem | QuizEstimationItem;

export interface ActivityItem {
  id: string;
  mode: ActivityMode;
  prompt: string;
  hint: string;
}

export type EventKind = 'tailwind' | 'headwind' | 'swap' | 'joker' | 'shortcut';

export interface EventCardData {
  id: string;
  kind: EventKind;
  title: string;
  description: string;
  stepDelta?: number;
  jokerCategory?: string;
}

export interface VsDuelData {
  id: string;
  title: string;
  tagline: string;
  rules: string;
  timerSeconds?: number;
  bonusPrompt?: string;
}

export interface TeamGameData {
  id: string;
  title: string;
  tagline: string;
  rules: string;
  kind: 'coop' | 'versus';
  timerSeconds: number;
  bonusPrompt?: string;
}

export interface ActiveTaskState {
  tileIndex: number;
  type: 'quiz' | 'activity' | 'minigame' | 'event' | 'vs_duel' | 'team_game';
  quizItem?: QuizItem;
  activityItem?: ActivityItem;
  minigameId?: MinigameId;
  eventData?: EventCardData;
  vsDuel?: VsDuelData;
  vsChallengerId?: string;
  vsOpponentId?: string;
  isSantaDuel?: boolean;
  teamGame?: TeamGameData;
}

export interface PendingMove {
  playerId: string;
  delta: number;
  reason?: string;
}

export interface GamepadInputEvent {
  direction?: 'up' | 'down' | 'left' | 'right';
  confirm?: boolean;
  cancel?: boolean;
  alt?: boolean;
}

export interface GamepadStatus {
  connectedCount: number;
  names: string[];
  pressedLabels: string[];
  axes: [number, number];
}
