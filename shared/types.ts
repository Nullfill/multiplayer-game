export type TeamId = 'syndicate' | 'vanguard' | 'spectator';
export type MapId = 'foundry' | 'bastion';
export type BotDifficulty = 'recruit' | 'tactical' | 'veteran' | 'elite';
export type RoundPhase = 'lobby' | 'buy' | 'live' | 'planted' | 'round_end' | 'match_end';
export type SurfaceMaterial = 'asphalt' | 'concrete' | 'metal' | 'sandstone' | 'wood' | 'dirt';

export type WeaponId =
  | 'kestrel9'
  | 'viper45'
  | 'aegis47'
  | 'helios_sr'
  | 'arc_knife'
  | 'pulse_frag'
  | 'cryo_smoke';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  category: 'sidearm' | 'smg' | 'rifle' | 'marksman' | 'melee' | 'utility';
  slot: 1 | 2 | 3 | 4;
  cost: number;
  damage: number;
  headMultiplier: number;
  armorPenetration: number;
  fireRateMs: number;
  magSize: number;
  reserveMax: number;
  reloadTimeMs: number;
  moveSpeedMultiplier: number;
  baseSpread: number;
  moveSpread: number;
  recoilPerShot: number;
  range: number;
  automatic: boolean;
  killReward: number;
  zoomFov?: number;
  description: string;
}

export interface PlayerState {
  id: string;
  name: string;
  team: TeamId;
  isBot: boolean;
  alive: boolean;
  hp: number;
  armor: number;
  hasHelmet: boolean;
  credits: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  grounded: boolean;
  activeSlot: 1 | 2 | 3 | 4;
  primaryWeapon: WeaponId | null;
  secondaryWeapon: WeaponId;
  utilityWeapon: WeaponId | null;
  utilityCount: number;
  ammoInMag: Record<string, number>;
  ammoReserve: Record<string, number>;
  reloadingUntil: number;
  kills: number;
  deaths: number;
  assists: number;
  damageDealt: number;
  score: number;
  hasBomb: boolean;
  plantingProgress: number;
  defusingProgress: number;
  ping: number;
}

export interface BombState {
  status: 'carried' | 'dropped' | 'planted' | 'defused' | 'detonated';
  carrierId: string | null;
  site: 'A' | 'B' | null;
  x: number;
  y: number;
  z: number;
  plantTimeRemaining: number;
}

export interface DoorState {
  id: string;
  angle: number;
  targetAngle: number;
  isOpen: boolean;
}

export interface PhysicsPropState {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ry: number;
}

export interface ProjectileState {
  id: string;
  kind: 'frag' | 'smoke';
  ownerId: string;
  team: TeamId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  detonateAt: number;
}

export interface SmokeCloudState {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  expiresAt: number;
}

export interface KillFeedEntry {
  id: string;
  killerName: string;
  killerTeam: TeamId;
  victimName: string;
  victimTeam: TeamId;
  weapon: WeaponId | 'bomb';
  headshot: boolean;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  sender: string;
  team: TeamId;
  text: string;
  timestamp: number;
}

export interface MatchSnapshot {
  roomId: string;
  roomName: string;
  mapId: MapId;
  botDifficulty: BotDifficulty;
  roundNumber: number;
  maxRounds: number;
  phase: RoundPhase;
  phaseTimeLeft: number;
  syndicateScore: number;
  vanguardScore: number;
  lastRoundWinner: 'syndicate' | 'vanguard' | null;
  lastRoundReason: string | null;
  players: PlayerState[];
  bomb: BombState;
  doors: DoorState[];
  props: PhysicsPropState[];
  projectiles: ProjectileState[];
  smokes: SmokeCloudState[];
  killFeed: KillFeedEntry[];
  chat: ChatMessage[];
  serverTime: number;
}

export interface RoomSummary {
  roomId: string;
  roomName: string;
  mapId: MapId;
  humanCount: number;
  totalPlayers: number;
  phase: RoundPhase;
  roundNumber: number;
  syndicateScore: number;
  vanguardScore: number;
  botDifficulty: BotDifficulty;
}

export type ClientMessage =
  | { type: 'list_rooms' }
  | { type: 'create_room'; roomName: string; mapId: MapId; botDifficulty: BotDifficulty; playerName: string }
  | { type: 'join_room'; roomId: string; playerName: string; team?: TeamId }
  | { type: 'leave_room' }
  | { type: 'switch_team'; team: TeamId }
  | { type: 'start_match' }
  | { type: 'restart_match'; mapId?: MapId; botDifficulty?: BotDifficulty }
  | {
      type: 'input';
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      yaw: number;
      pitch: number;
      crouching: boolean;
      grounded: boolean;
      activeSlot: 1 | 2 | 3 | 4;
      planting: boolean;
      defusing: boolean;
    }
  | { type: 'shoot'; weapon: WeaponId; origin: [number, number, number]; dir: [number, number, number] }
  | { type: 'reload' }
  | { type: 'buy'; item: WeaponId | 'armor' | 'armor_helmet' }
  | { type: 'toggle_door'; doorId: string }
  | { type: 'throw_utility'; weapon: 'pulse_frag' | 'cryo_smoke'; origin: [number, number, number]; dir: [number, number, number] }
  | { type: 'bump_prop'; propId: string; impulse: [number, number, number] }
  | { type: 'chat'; text: string };

export type ServerMessage =
  | { type: 'welcome'; playerId: string }
  | { type: 'rooms_list'; rooms: RoomSummary[] }
  | { type: 'joined_room'; roomId: string; playerId: string }
  | { type: 'snapshot'; snapshot: MatchSnapshot }
  | { type: 'hit_confirm'; targetId: string; damage: number; headshot: boolean; killed: boolean }
  | { type: 'damaged'; attackerId: string; damage: number; dir: [number, number, number] }
  | { type: 'shot_event'; shooterId: string; weapon: WeaponId; origin: [number, number, number]; hitPoint: [number, number, number]; surface: SurfaceMaterial | 'player'; normal?: [number, number, number] }
  | { type: 'explosion_event'; kind: 'frag' | 'bomb'; pos: [number, number, number] }
  | { type: 'error'; message: string };
