import { WebSocket } from 'ws';
import { MapDefinition, MAPS } from '../shared/maps';
import {
  AABB,
  buildMapAABBs,
  getGroundHeightAt,
  NavGrid,
  raycastPlayers,
  raycastWorld,
  resolveCircleAABBs,
} from '../shared/physics';
import {
  BombState,
  BotDifficulty,
  ChatMessage,
  ClientMessage,
  DoorState,
  KillFeedEntry,
  MapId,
  MatchSnapshot,
  PhysicsPropState,
  PlayerState,
  ProjectileState,
  RoomSummary,
  RoundPhase,
  ServerMessage,
  SmokeCloudState,
  TeamId,
  WeaponId,
} from '../shared/types';
import { ARMOR_COST, ARMOR_HELMET_COST, WEAPONS } from '../shared/weapons';
import { BotController } from './BotAI';

const BOT_NAMES_SYNDICATE = ['Kestrel', 'Vandal', 'Raze', 'Cipher', 'Onyx', 'Nomad', 'Specter'];
const BOT_NAMES_VANGUARD = ['Aegis', 'Sentinel', 'Warden', 'Cobalt', 'Bastion', 'Falcon', 'Rook'];

export class MatchRoom {
  readonly roomId: string;
  roomName: string;
  mapId: MapId;
  botDifficulty: BotDifficulty;

  private map: MapDefinition;
  private aabbs: AABB[];
  private nav: NavGrid;
  private bots = new BotController();

  private sockets = new Map<string, WebSocket>();
  private players = new Map<string, PlayerState>();
  private posHistory = new Map<string, Array<{ ts: number; x: number; y: number; z: number; crouching: boolean }>>();
  private lastShotAt = new Map<string, number>();

  private roundNumber = 1;
  private maxRounds = 12;
  private phase: RoundPhase = 'lobby';
  private phaseEndsAt = 0;
  private syndicateScore = 0;
  private vanguardScore = 0;
  private lastRoundWinner: 'syndicate' | 'vanguard' | null = null;
  private lastRoundReason: string | null = null;

  private bomb: BombState = {
    status: 'carried',
    carrierId: null,
    site: null,
    x: 0,
    y: 0,
    z: 0,
    plantTimeRemaining: 35,
  };

  private doors: DoorState[] = [];
  private props: PhysicsPropState[] = [];
  private projectiles: ProjectileState[] = [];
  private smokes: SmokeCloudState[] = [];
  private killFeed: KillFeedEntry[] = [];
  private chat: ChatMessage[] = [];
  private tickHandle: ReturnType<typeof setInterval> | null = null;
  private lastTickAt = Date.now();

  constructor(roomId: string, roomName: string, mapId: MapId, botDifficulty: BotDifficulty) {
    this.roomId = roomId;
    this.roomName = roomName;
    this.mapId = mapId;
    this.botDifficulty = botDifficulty;
    this.map = MAPS[mapId];
    this.aabbs = buildMapAABBs(this.map);
    this.nav = new NavGrid(this.map, this.aabbs);
    this.resetWorldObjects();
  }

  private resetWorldObjects() {
    this.doors = this.map.doors.map((d) => ({
      id: d.id,
      angle: d.closedAngle,
      targetAngle: d.closedAngle,
      isOpen: false,
    }));
    this.props = this.map.physicsProps.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      z: p.z,
      vx: 0,
      vy: 0,
      vz: 0,
      ry: 0,
    }));
    this.projectiles = [];
    this.smokes = [];
  }

  startLoop() {
    if (this.tickHandle) return;
    this.lastTickAt = Date.now();
    this.tickHandle = setInterval(() => this.tick(), 50); // 20 Hz server tick
  }

  stopLoop() {
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }

  getSummary(): RoomSummary {
    let humans = 0;
    for (const p of this.players.values()) if (!p.isBot) humans++;
    return {
      roomId: this.roomId,
      roomName: this.roomName,
      mapId: this.mapId,
      humanCount: humans,
      totalPlayers: this.players.size,
      phase: this.phase,
      roundNumber: this.roundNumber,
      syndicateScore: this.syndicateScore,
      vanguardScore: this.vanguardScore,
      botDifficulty: this.botDifficulty,
    };
  }

  hasHumans(): boolean {
    for (const p of this.players.values()) if (!p.isBot) return true;
    return false;
  }

  addHuman(playerId: string, name: string, ws: WebSocket, preferredTeam?: TeamId) {
    this.sockets.set(playerId, ws);

    let team: TeamId = preferredTeam || 'syndicate';
    if (!preferredTeam) {
      const synHumans = [...this.players.values()].filter((p) => !p.isBot && p.team === 'syndicate').length;
      const vanHumans = [...this.players.values()].filter((p) => !p.isBot && p.team === 'vanguard').length;
      team = synHumans <= vanHumans ? 'syndicate' : 'vanguard';
    }

    const player = this.createPlayer(playerId, name.trim() || 'Operator', team, false);
    this.players.set(playerId, player);
    this.ensureBotFill();
    this.spawnPlayer(player, 0);

    this.sendTo(playerId, { type: 'joined_room', roomId: this.roomId, playerId });
    this.addSystemChat(`${player.name} joined ${team === 'syndicate' ? 'Syndicate' : team === 'vanguard' ? 'Vanguard' : 'Spectators'}.`);
    this.broadcastSnapshot();
  }

  removeHuman(playerId: string) {
    const p = this.players.get(playerId);
    this.sockets.delete(playerId);
    this.posHistory.delete(playerId);
    if (p) {
      if (p.hasBomb) this.dropBombAt(p.x, p.y, p.z);
      this.players.delete(playerId);
      this.addSystemChat(`${p.name} disconnected.`);
    }
    if (this.hasHumans()) {
      this.ensureBotFill();
      this.broadcastSnapshot();
    } else {
      this.stopLoop();
    }
  }

  switchTeam(playerId: string, team: TeamId) {
    const p = this.players.get(playerId);
    if (!p) return;
    if (p.hasBomb) this.dropBombAt(p.x, p.y, p.z);
    p.team = team;
    if (team === 'spectator') {
      p.alive = false;
    } else if (this.phase === 'buy' || this.phase === 'lobby') {
      p.alive = true;
      this.spawnPlayer(p, 0);
    }
    this.ensureBotFill();
    this.broadcastSnapshot();
  }

  private createPlayer(id: string, name: string, team: TeamId, isBot: boolean): PlayerState {
    return {
      id,
      name,
      team,
      isBot,
      alive: team !== 'spectator',
      hp: 100,
      armor: 0,
      hasHelmet: false,
      credits: 3600,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: team === 'syndicate' ? 0 : Math.PI,
      pitch: 0,
      crouching: false,
      grounded: true,
      activeSlot: 1,
      primaryWeapon: 'aegis47',
      secondaryWeapon: 'kestrel9',
      utilityWeapon: 'pulse_frag',
      utilityCount: 1,
      ammoInMag: {
        aegis47: WEAPONS.aegis47.magSize,
        kestrel9: WEAPONS.kestrel9.magSize,
      },
      ammoReserve: {
        aegis47: WEAPONS.aegis47.reserveMax,
        kestrel9: WEAPONS.kestrel9.reserveMax,
      },
      reloadingUntil: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      damageDealt: 0,
      score: 0,
      hasBomb: false,
      plantingProgress: 0,
      defusingProgress: 0,
      ping: isBot ? 0 : 18,
    };
  }

  private ensureBotFill() {
    // Remove excess bots and fill up to 5v5
    for (const team of ['syndicate', 'vanguard'] as const) {
      const teamPlayers = [...this.players.values()].filter((p) => p.team === team);
      const humans = teamPlayers.filter((p) => !p.isBot);
      const bots = teamPlayers.filter((p) => p.isBot);

      const targetTotal = 5;
      if (humans.length + bots.length > targetTotal) {
        let toRemove = humans.length + bots.length - targetTotal;
        for (const b of bots) {
          if (toRemove <= 0) break;
          if (b.hasBomb) this.dropBombAt(b.x, b.y, b.z);
          this.players.delete(b.id);
          toRemove--;
        }
      } else if (humans.length + bots.length < targetTotal) {
        const needed = targetTotal - (humans.length + bots.length);
        const pool = team === 'syndicate' ? BOT_NAMES_SYNDICATE : BOT_NAMES_VANGUARD;
        for (let i = 0; i < needed; i++) {
          const idx = bots.length + i;
          const id = `bot_${team}_${Date.now().toString(36)}_${i}_${Math.floor(Math.random() * 999)}`;
          const botName = `${pool[idx % pool.length]}`;
          const bot = this.createPlayer(id, botName, team, true);
          if (this.phase === 'live' || this.phase === 'planted') {
            bot.alive = false;
          }
          this.players.set(id, bot);
          this.spawnPlayer(bot, idx);
        }
      }
    }
  }

  startMatch() {
    this.roundNumber = 1;
    this.syndicateScore = 0;
    this.vanguardScore = 0;
    this.lastRoundWinner = null;
    this.lastRoundReason = null;
    this.killFeed = [];
    for (const p of this.players.values()) {
      p.kills = 0;
      p.deaths = 0;
      p.assists = 0;
      p.damageDealt = 0;
      p.score = 0;
      p.credits = 3600;
      p.primaryWeapon = 'aegis47';
      p.secondaryWeapon = 'kestrel9';
      p.utilityWeapon = 'pulse_frag';
      p.utilityCount = 1;
      p.armor = 0;
      p.hasHelmet = false;
    }
    this.startRound();
  }

  restartMatch(mapId?: MapId, botDifficulty?: BotDifficulty) {
    if (mapId && MAPS[mapId]) {
      this.mapId = mapId;
      this.map = MAPS[mapId];
      this.aabbs = buildMapAABBs(this.map);
      this.nav = new NavGrid(this.map, this.aabbs);
    }
    if (botDifficulty) {
      this.botDifficulty = botDifficulty;
    }
    this.startMatch();
  }

  private startRound() {
    this.resetWorldObjects();
    this.posHistory.clear();
    this.phase = 'buy';
    this.phaseEndsAt = Date.now() + 5000; // 5s buy phase

    const synPlayers: PlayerState[] = [];
    const vanPlayers: PlayerState[] = [];

    for (const p of this.players.values()) {
      p.hasBomb = false;
      p.plantingProgress = 0;
      p.defusingProgress = 0;
      p.reloadingUntil = 0;
      if (p.team === 'spectator') {
        p.alive = false;
        continue;
      }
      p.alive = true;
      p.hp = 100;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.crouching = false;

      if (!p.primaryWeapon) {
        p.primaryWeapon = 'aegis47';
      }
      if (!p.utilityWeapon || p.utilityCount <= 0) {
        p.utilityWeapon = 'pulse_frag';
        p.utilityCount = 1;
      }

      // Refill mag & reserve for owned weapons
      p.ammoInMag[p.primaryWeapon] = WEAPONS[p.primaryWeapon].magSize;
      p.ammoReserve[p.primaryWeapon] = WEAPONS[p.primaryWeapon].reserveMax;
      p.activeSlot = 1;
      p.ammoInMag[p.secondaryWeapon] = WEAPONS[p.secondaryWeapon].magSize;
      p.ammoReserve[p.secondaryWeapon] = WEAPONS[p.secondaryWeapon].reserveMax;

      if (p.team === 'syndicate') synPlayers.push(p);
      else vanPlayers.push(p);
    }

    synPlayers.forEach((p, idx) => this.spawnPlayer(p, idx));
    vanPlayers.forEach((p, idx) => this.spawnPlayer(p, idx));

    // Assign Resonance Core bomb to a human Syndicate player if available, else bot
    const carrier = synPlayers.find((p) => !p.isBot) ?? synPlayers[0] ?? null;
    if (carrier) {
      carrier.hasBomb = true;
      this.bomb = {
        status: 'carried',
        carrierId: carrier.id,
        site: null,
        x: carrier.x,
        y: carrier.y,
        z: carrier.z,
        plantTimeRemaining: 35,
      };
    }

    this.bots.resetRound([...this.players.values()], this.map);
    this.bots.buyForBots([...this.players.values()]);
    this.broadcastSnapshot();
  }

  private spawnPlayer(p: PlayerState, index: number) {
    if (p.team === 'spectator') return;
    const list = p.team === 'syndicate' ? this.map.syndicateSpawns : this.map.vanguardSpawns;
    const pt = list[index % list.length];
    p.x = pt[0];
    p.y = pt[1];
    p.z = pt[2];
    p.yaw = p.team === 'syndicate' ? 0 : Math.PI;
    p.pitch = 0;
  }

  handleInput(playerId: string, msg: Extract<ClientMessage, { type: 'input' }>) {
    const p = this.players.get(playerId);
    if (!p || !p.alive || p.team === 'spectator') return;

    if (this.phase === 'buy') {
      // Allow look around & slot switching during buy freeze, lock movement inside spawn
      p.yaw = msg.yaw;
      p.pitch = msg.pitch;
      p.crouching = msg.crouching;
      p.activeSlot = msg.activeSlot;
      return;
    }

    // Clamp per-packet step cleanly against walls without silently freezing position on lag
    const dx = msg.x - p.x;
    const dz = msg.z - p.z;
    const stepDist = Math.hypot(dx, dz);
    let targetX = msg.x;
    let targetZ = msg.z;
    if (stepDist > 4.5) {
      targetX = p.x + (dx / stepDist) * 4.5;
      targetZ = p.z + (dz / stepDist) * 4.5;
    }
    const clampedX = Math.max(this.map.bounds.minX + 1, Math.min(this.map.bounds.maxX - 1, targetX));
    const clampedZ = Math.max(this.map.bounds.minZ + 1, Math.min(this.map.bounds.maxZ - 1, targetZ));
    const resolved = resolveCircleAABBs(
      clampedX,
      Math.max(0, Math.min(10, msg.y)),
      clampedZ,
      0.42,
      msg.crouching ? 1.1 : 1.75,
      this.aabbs,
      this.map.doors,
      this.doors,
      this.props,
      this.map.physicsProps
    );
    p.x = resolved.x;
    p.y = Math.max(0, Math.min(10, msg.y));
    p.z = resolved.z;
    p.vx = msg.vx;
    p.vy = msg.vy;
    p.vz = msg.vz;
    p.yaw = msg.yaw;
    p.pitch = msg.pitch;
    p.crouching = msg.crouching;
    p.grounded = msg.grounded;
    p.activeSlot = msg.activeSlot;

    // Bomb pickup if dropped
    if (p.team === 'syndicate' && this.bomb.status === 'dropped') {
      if (Math.hypot(p.x - this.bomb.x, p.z - this.bomb.z) < 1.6) {
        p.hasBomb = true;
        this.bomb.status = 'carried';
        this.bomb.carrierId = p.id;
      }
    }

    // Plant / Defuse progress handled in tick via flags
    (p as PlayerState & { _wantsPlant?: boolean; _wantsDefuse?: boolean })._wantsPlant = msg.planting;
    (p as PlayerState & { _wantsPlant?: boolean; _wantsDefuse?: boolean })._wantsDefuse = msg.defusing;
  }

  handleShoot(playerId: string, weaponId: WeaponId, origin: [number, number, number], dir: [number, number, number]) {
    const shooter = this.players.get(playerId);
    if (!shooter || !shooter.alive || this.phase === 'buy' || this.phase === 'round_end' || this.phase === 'match_end') return;

    const spec = WEAPONS[weaponId];
    if (!spec || spec.category === 'utility') return;

    const now = Date.now();
    const last = this.lastShotAt.get(playerId) ?? 0;
    if (now - last < spec.fireRateMs * 0.8) return;
    if (shooter.reloadingUntil > now) return;

    if (spec.category !== 'melee') {
      const mag = shooter.ammoInMag[weaponId] ?? 0;
      if (mag <= 0) return;
      shooter.ammoInMag[weaponId] = mag - 1;
    }

    this.lastShotAt.set(playerId, now);
    this.bots.notifyShot(shooter, [...this.players.values()], now);

    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const ndir: [number, number, number] = [dir[0] / len, dir[1] / len, dir[2] / len];

    // Push physics props if hit by bullet
    for (let i = 0; i < this.props.length; i++) {
      const prop = this.props[i];
      const def = this.map.physicsProps[i];
      if (!def) continue;
      const toPropX = prop.x - origin[0];
      const toPropY = prop.y + def.height * 0.5 - origin[1];
      const toPropZ = prop.z - origin[2];
      const proj = toPropX * ndir[0] + toPropY * ndir[1] + toPropZ * ndir[2];
      if (proj > 0 && proj < spec.range) {
        const perp = Math.hypot(
          toPropX - ndir[0] * proj,
          toPropY - ndir[1] * proj,
          toPropZ - ndir[2] * proj
        );
        if (perp < def.radius * 1.1) {
          const impulse = (spec.damage / def.mass) * 4.5;
          prop.vx += ndir[0] * impulse;
          prop.vz += ndir[2] * impulse;
        }
      }
    }

    const worldHit = raycastWorld(
      this.aabbs,
      this.map.doors,
      this.doors,
      origin,
      ndir,
      spec.range,
      this.props,
      this.map.physicsProps
    );
    const maxDist = worldHit ? worldHit.dist : spec.range;
    const allPlayers = [...this.players.values()];
    let playerHit = raycastPlayers(origin, ndir, maxDist, allPlayers, shooter.id, shooter.team);

    // Client-render lag compensation for human shots (~60ms visual lerp window, strictly wall-occluded by maxDist)
    if (!playerHit && !shooter.isBot) {
      for (const rewindMs of [60]) {
        const targetTs = now - rewindMs;
        const rewound = allPlayers.map((pl) => {
          if (!pl.alive || pl.id === shooter.id || pl.team === shooter.team) return pl;
          const hist = this.posHistory.get(pl.id);
          if (!hist || hist.length === 0) return pl;
          let sample = hist[0];
          for (let i = hist.length - 1; i >= 0; i--) {
            if (hist[i].ts <= targetTs) {
              const a = hist[i];
              const b = hist[i + 1];
              if (b && b.ts > a.ts) {
                const alpha = Math.max(0, Math.min(1, (targetTs - a.ts) / (b.ts - a.ts)));
                sample = {
                  ts: targetTs,
                  x: a.x + (b.x - a.x) * alpha,
                  y: a.y + (b.y - a.y) * alpha,
                  z: a.z + (b.z - a.z) * alpha,
                  crouching: a.crouching,
                };
              } else {
                sample = a;
              }
              break;
            }
          }
          return { ...pl, x: sample.x, y: sample.y, z: sample.z, crouching: sample.crouching };
        });
        const lagHit = raycastPlayers(origin, ndir, maxDist, rewound, shooter.id, shooter.team);
        if (lagHit) {
          const realVictim = this.players.get(lagHit.player.id);
          if (realVictim && realVictim.alive) {
            playerHit = { ...lagHit, player: realVictim };
            break;
          }
        }
      }
    }

    if (playerHit) {
      const dmg = this.applyDamage(shooter, playerHit.player, spec.damage, spec.headMultiplier, spec.armorPenetration, playerHit.headshot, weaponId);
      this.bots.notifyDamaged(playerHit.player, shooter, now);
      this.sendTo(shooter.id, {
        type: 'hit_confirm',
        targetId: playerHit.player.id,
        damage: dmg,
        headshot: playerHit.headshot,
        killed: !playerHit.player.alive,
      });
      this.sendTo(playerHit.player.id, {
        type: 'damaged',
        attackerId: shooter.id,
        damage: dmg,
        dir: ndir,
      });
      this.broadcast({
        type: 'shot_event',
        shooterId: shooter.id,
        weapon: weaponId,
        origin,
        hitPoint: playerHit.point,
        surface: 'player',
      });
    } else {
      const endPt: [number, number, number] = worldHit
        ? worldHit.point
        : [origin[0] + ndir[0] * spec.range, origin[1] + ndir[1] * spec.range, origin[2] + ndir[2] * spec.range];
      this.broadcast({
        type: 'shot_event',
        shooterId: shooter.id,
        weapon: weaponId,
        origin,
        hitPoint: endPt,
        surface: worldHit ? worldHit.surface : 'concrete',
        normal: worldHit?.normal,
      });
    }
  }

  private applyDamage(
    attacker: PlayerState,
    victim: PlayerState,
    baseDamage: number,
    headMult: number,
    armorPen: number,
    headshot: boolean,
    weaponId: WeaponId | 'bomb'
  ): number {
    if (!victim.alive) return 0;
    let raw = headshot ? baseDamage * headMult : baseDamage;
    if (victim.armor > 0) {
      const protectedByArmor = !headshot || victim.hasHelmet;
      if (protectedByArmor) {
        const armorDrain = raw * (1 - armorPen) * 0.55;
        victim.armor = Math.max(0, Math.round(victim.armor - armorDrain));
        raw = raw * armorPen + (1 - armorPen) * raw * 0.35;
      }
    }
    const finalDmg = Math.max(1, Math.round(raw));
    victim.hp = Math.max(0, victim.hp - finalDmg);
    attacker.damageDealt += finalDmg;
    attacker.score += finalDmg;

    if (victim.hp <= 0) {
      victim.alive = false;
      victim.deaths += 1;
      attacker.kills += 1;
      attacker.score += 100;
      const reward = weaponId === 'bomb' ? 300 : WEAPONS[weaponId].killReward;
      attacker.credits = Math.min(16000, attacker.credits + reward);

      if (victim.hasBomb) {
        this.dropBombAt(victim.x, victim.y, victim.z);
      }

      this.killFeed.unshift({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        killerName: attacker.name,
        killerTeam: attacker.team,
        victimName: victim.name,
        victimTeam: victim.team,
        weapon: weaponId,
        headshot,
        timestamp: Date.now(),
      });
      if (this.killFeed.length > 6) this.killFeed.pop();
    }

    return finalDmg;
  }

  private dropBombAt(x: number, y: number, z: number) {
    for (const p of this.players.values()) p.hasBomb = false;
    if (this.bomb.status === 'carried') {
      this.bomb.status = 'dropped';
      this.bomb.carrierId = null;
      this.bomb.x = x;
      this.bomb.y = y;
      this.bomb.z = z;
    }
  }

  handleReload(playerId: string) {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return;
    const weaponId = p.activeSlot === 1 ? p.primaryWeapon : p.activeSlot === 2 ? p.secondaryWeapon : null;
    if (!weaponId) return;
    const spec = WEAPONS[weaponId];
    const mag = p.ammoInMag[weaponId] ?? 0;
    const res = p.ammoReserve[weaponId] ?? 0;
    if (mag >= spec.magSize || res <= 0 || p.reloadingUntil > Date.now()) return;
    p.reloadingUntil = Date.now() + spec.reloadTimeMs;
  }

  handleBuy(playerId: string, item: WeaponId | 'armor' | 'armor_helmet') {
    const p = this.players.get(playerId);
    if (!p || !p.alive || this.phase !== 'buy') return;

    if (item === 'armor') {
      if (p.credits >= ARMOR_COST && p.armor < 100) {
        p.credits -= ARMOR_COST;
        p.armor = 100;
      }
    } else if (item === 'armor_helmet') {
      const cost = p.armor >= 100 && !p.hasHelmet ? 350 : ARMOR_HELMET_COST;
      if (p.credits >= cost && (!p.hasHelmet || p.armor < 100)) {
        p.credits -= cost;
        p.armor = 100;
        p.hasHelmet = true;
      }
    } else {
      const spec = WEAPONS[item];
      if (!spec || p.credits < spec.cost) return;
      p.credits -= spec.cost;
      if (spec.slot === 1) {
        p.primaryWeapon = spec.id;
        p.ammoInMag[spec.id] = spec.magSize;
        p.ammoReserve[spec.id] = spec.reserveMax;
        p.activeSlot = 1;
      } else if (spec.slot === 2) {
        p.secondaryWeapon = spec.id;
        p.ammoInMag[spec.id] = spec.magSize;
        p.ammoReserve[spec.id] = spec.reserveMax;
        p.activeSlot = 2;
      } else if (spec.slot === 4) {
        p.utilityWeapon = spec.id;
        p.utilityCount = 1;
      }
    }
    this.broadcastSnapshot();
  }

  handleToggleDoor(doorId: string) {
    const idx = this.map.doors.findIndex((d) => d.id === doorId);
    if (idx === -1) return;
    const def = this.map.doors[idx];
    const st = this.doors[idx];
    st.isOpen = !st.isOpen;
    st.targetAngle = st.isOpen ? def.openAngle : def.closedAngle;
  }

  handleThrowUtility(
    playerId: string,
    weapon: 'pulse_frag' | 'cryo_smoke',
    origin: [number, number, number],
    dir: [number, number, number]
  ) {
    const p = this.players.get(playerId);
    if (!p || !p.alive || this.phase === 'buy') return;
    if (p.utilityWeapon !== weapon || p.utilityCount <= 0) return;
    p.utilityCount -= 1;
    if (p.utilityCount <= 0) p.utilityWeapon = null;

    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const speed = 18;
    this.projectiles.push({
      id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: weapon === 'pulse_frag' ? 'frag' : 'smoke',
      ownerId: p.id,
      team: p.team,
      x: origin[0] + (dir[0] / len) * 0.6,
      y: origin[1] + (dir[1] / len) * 0.6,
      z: origin[2] + (dir[2] / len) * 0.6,
      vx: (dir[0] / len) * speed,
      vy: (dir[1] / len) * speed + 3.5,
      vz: (dir[2] / len) * speed,
      detonateAt: Date.now() + (weapon === 'pulse_frag' ? 1800 : 1200),
    });
  }

  handleBumpProp(propId: string, impulse: [number, number, number]) {
    const prop = this.props.find((pr) => pr.id === propId);
    if (!prop) return;
    prop.vx = Math.max(-5, Math.min(5, prop.vx + impulse[0]));
    prop.vz = Math.max(-5, Math.min(5, prop.vz + impulse[2]));
  }

  handleChat(playerId: string, text: string) {
    const p = this.players.get(playerId);
    if (!p) return;
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    this.chat.push({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      sender: p.name,
      team: p.team,
      text: clean,
      timestamp: Date.now(),
    });
    if (this.chat.length > 20) this.chat.shift();
    this.broadcastSnapshot();
  }

  private addSystemChat(text: string) {
    this.chat.push({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      sender: 'MATCH',
      team: 'spectator',
      text,
      timestamp: Date.now(),
    });
    if (this.chat.length > 20) this.chat.shift();
  }

  private tick() {
    const now = Date.now();
    const dt = Math.min(0.1, (now - this.lastTickAt) / 1000);
    this.lastTickAt = now;

    // 1. Finish reloads
    for (const p of this.players.values()) {
      if (p.reloadingUntil > 0 && now >= p.reloadingUntil) {
        p.reloadingUntil = 0;
        const wId = p.activeSlot === 1 ? p.primaryWeapon : p.secondaryWeapon;
        if (wId) {
          const spec = WEAPONS[wId];
          const cur = p.ammoInMag[wId] ?? 0;
          const res = p.ammoReserve[wId] ?? 0;
          const take = Math.min(spec.magSize - cur, res);
          p.ammoInMag[wId] = cur + take;
          p.ammoReserve[wId] = res - take;
        }
      }
    }

    // 2. Smooth door hinges
    for (const d of this.doors) {
      const diff = d.targetAngle - d.angle;
      if (Math.abs(diff) > 0.01) {
        d.angle += diff * Math.min(1, dt * 8);
      } else {
        d.angle = d.targetAngle;
      }
    }

    // 3. Physics props damping & wall clamping
    for (let i = 0; i < this.props.length; i++) {
      const pr = this.props[i];
      const def = this.map.physicsProps[i];
      if (!def) continue;
      if (Math.abs(pr.vx) > 0.01 || Math.abs(pr.vz) > 0.01) {
        const nextX = pr.x + pr.vx * dt;
        const nextZ = pr.z + pr.vz * dt;
        const resolved = resolveCircleAABBs(nextX, pr.y, nextZ, def.radius, def.height, this.aabbs, this.map.doors, this.doors, [], []);
        pr.x = resolved.x;
        pr.z = resolved.z;
        pr.ry += (pr.vx - pr.vz) * dt * 0.4;
        const damp = Math.exp(-5.5 * dt);
        pr.vx *= damp;
        pr.vz *= damp;
      }
    }

    // 4. Projectiles & Smoke clouds
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.vy -= 14 * dt;
      const nx = pr.x + pr.vx * dt;
      const ny = pr.y + pr.vy * dt;
      const nz = pr.z + pr.vz * dt;
      if (ny <= 0.15) {
        pr.y = 0.15;
        pr.vy = Math.abs(pr.vy) * 0.42;
        pr.vx *= 0.65;
        pr.vz *= 0.65;
      } else {
        pr.x = nx;
        pr.y = ny;
        pr.z = nz;
      }

      if (now >= pr.detonateAt) {
        if (pr.kind === 'frag') {
          this.broadcast({ type: 'explosion_event', kind: 'frag', pos: [pr.x, pr.y, pr.z] });
          const owner = this.players.get(pr.ownerId);
          for (const victim of this.players.values()) {
            if (!victim.alive || victim.team === 'spectator') continue;
            const d = Math.hypot(victim.x - pr.x, victim.y + 0.9 - pr.y, victim.z - pr.z);
            if (d < 6.5 && owner) {
              const falloff = 1 - d / 6.5;
              this.applyDamage(owner, victim, Math.round(95 * falloff), 1, 0.72, false, 'pulse_frag');
            }
          }
        } else {
          this.smokes.push({
            id: `smoke_${now}_${i}`,
            x: pr.x,
            y: 0,
            z: pr.z,
            radius: 4.5,
            expiresAt: now + 14000,
          });
        }
        this.projectiles.splice(i, 1);
      }
    }
    this.smokes = this.smokes.filter((s) => now < s.expiresAt);

    // 5. Phase progression
    if (this.phase === 'buy' && now >= this.phaseEndsAt) {
      this.phase = 'live';
      this.phaseEndsAt = now + 90000; // 90s round
    } else if (this.phase === 'live' && now >= this.phaseEndsAt) {
      this.endRound('vanguard', 'Time expired — Vanguard defended the sector.');
    } else if (this.phase === 'planted') {
      this.bomb.plantTimeRemaining = Math.max(0, (this.phaseEndsAt - now) / 1000);
      if (now >= this.phaseEndsAt) {
        this.bomb.status = 'detonated';
        this.broadcast({ type: 'explosion_event', kind: 'bomb', pos: [this.bomb.x, this.bomb.y, this.bomb.z] });
        this.endRound('syndicate', 'Resonance Core detonated.');
      }
    } else if (this.phase === 'round_end' && now >= this.phaseEndsAt) {
      if (this.syndicateScore >= 7 || this.vanguardScore >= 7 || this.roundNumber >= this.maxRounds) {
        this.phase = 'match_end';
      } else {
        this.roundNumber += 1;
        // Halftime side swap after round 6
        if (this.roundNumber === 7) {
          for (const p of this.players.values()) {
            if (p.team === 'syndicate') p.team = 'vanguard';
            else if (p.team === 'vanguard') p.team = 'syndicate';
            p.credits = 3600;
            p.primaryWeapon = 'aegis47';
            p.utilityWeapon = 'pulse_frag';
            p.utilityCount = 1;
            p.armor = 0;
            p.hasHelmet = false;
          }
          const tmp = this.syndicateScore;
          this.syndicateScore = this.vanguardScore;
          this.vanguardScore = tmp;
          this.addSystemChat('HALFTIME — Teams have swapped sides!');
        }
        this.startRound();
      }
    }

    // 6. Update AI bots & server movement for bots
    const allList = [...this.players.values()];
    for (const p of allList) {
      if (p.isBot && p.alive) {
        this.bots.updateBot(
          p,
          allList,
          this.map,
          this.aabbs,
          this.nav,
          this.doors,
          this.props,
          this.bomb,
          this.smokes,
          this.phase,
          this.botDifficulty,
          now,
          dt,
          (bot, w, o, d) => this.handleShoot(bot.id, w, o, d),
          (doorId) => this.handleToggleDoor(doorId)
        );

        const nextX = p.x + p.vx * dt;
        const nextZ = p.z + p.vz * dt;
        const clampedNextX = Math.max(this.map.bounds.minX + 1, Math.min(this.map.bounds.maxX - 1, nextX));
        const clampedNextZ = Math.max(this.map.bounds.minZ + 1, Math.min(this.map.bounds.maxZ - 1, nextZ));
        const resolved = resolveCircleAABBs(
          clampedNextX,
          p.y,
          clampedNextZ,
          0.42,
          p.crouching ? 1.1 : 1.75,
          this.aabbs,
          this.map.doors,
          this.doors,
          this.props,
          this.map.physicsProps
        );
        p.x = Math.max(this.map.bounds.minX + 1, Math.min(this.map.bounds.maxX - 1, resolved.x));
        p.z = Math.max(this.map.bounds.minZ + 1, Math.min(this.map.bounds.maxZ - 1, resolved.z));
        p.y = getGroundHeightAt(this.map, this.aabbs, p.x, p.z, p.y);
      }

      // Sync carried bomb
      if (p.hasBomb && this.bomb.status === 'carried') {
        this.bomb.x = p.x;
        this.bomb.y = p.y;
        this.bomb.z = p.z;
      }

      // Process human + bot bomb planting/defusing
      const ext = p as PlayerState & { _wantsPlant?: boolean; _wantsDefuse?: boolean };
      if (p.alive && this.phase === 'live' && p.hasBomb && (p.isBot ? p.plantingProgress > 0 : ext._wantsPlant)) {
        const site = this.findPlantSite(p.x, p.z);
        if (site) {
          if (!p.isBot) p.plantingProgress = Math.min(1, p.plantingProgress + dt / 3.5);
          if (p.plantingProgress >= 1) {
            p.hasBomb = false;
            p.plantingProgress = 0;
            p.score += 150;
            p.credits = Math.min(16000, p.credits + 300);
            this.bomb = {
              status: 'planted',
              carrierId: null,
              site: site.id,
              x: p.x,
              y: p.y,
              z: p.z,
              plantTimeRemaining: 35,
            };
            this.phase = 'planted';
            this.phaseEndsAt = now + 35000;
            this.addSystemChat(`Resonance Core planted at Site ${site.id}!`);
          }
        } else {
          p.plantingProgress = 0;
        }
      } else if (!p.isBot) {
        p.plantingProgress = 0;
      }

      if (p.alive && this.phase === 'planted' && p.team === 'vanguard' && (p.isBot ? p.defusingProgress > 0 : ext._wantsDefuse)) {
        const dBomb = Math.hypot(p.x - this.bomb.x, p.z - this.bomb.z);
        if (dBomb < 2.6) {
          if (!p.isBot) p.defusingProgress = Math.min(1, p.defusingProgress + dt / 4.0);
          if (p.defusingProgress >= 1) {
            p.defusingProgress = 0;
            p.score += 200;
            p.credits = Math.min(16000, p.credits + 300);
            this.bomb.status = 'defused';
            this.endRound('vanguard', 'Resonance Core defused!');
          }
        } else {
          p.defusingProgress = 0;
        }
      } else if (!p.isBot) {
        p.defusingProgress = 0;
      }
    }

    // 7. Check elimination victory
    if (this.phase === 'live' || this.phase === 'planted') {
      const synAlive = allList.filter((p) => p.team === 'syndicate' && p.alive).length;
      const vanAlive = allList.filter((p) => p.team === 'vanguard' && p.alive).length;
      if (vanAlive === 0 && synAlive > 0) {
        this.endRound('syndicate', 'Vanguard squad eliminated.');
      } else if (synAlive === 0 && this.phase === 'live') {
        this.endRound('vanguard', 'Syndicate squad eliminated.');
      }
    }

    // Record lightweight 350ms position history buffer for lag compensation
    for (const p of allList) {
      if (!p.alive || p.team === 'spectator') continue;
      let hist = this.posHistory.get(p.id);
      if (!hist) {
        hist = [];
        this.posHistory.set(p.id, hist);
      }
      hist.push({ ts: now, x: p.x, y: p.y, z: p.z, crouching: p.crouching });
      while (hist.length > 8 || (hist.length > 1 && now - hist[0].ts > 350)) {
        hist.shift();
      }
    }

    this.broadcastSnapshot();
  }

  private findPlantSite(x: number, z: number) {
    for (const site of [this.map.sites.A, this.map.sites.B]) {
      if (Math.hypot(x - site.x, z - site.z) <= site.radius) return site;
    }
    return null;
  }

  private endRound(winner: 'syndicate' | 'vanguard', reason: string) {
    if (this.phase === 'round_end' || this.phase === 'match_end') return;
    this.phase = 'round_end';
    this.phaseEndsAt = Date.now() + 4500;
    this.lastRoundWinner = winner;
    this.lastRoundReason = reason;

    if (winner === 'syndicate') this.syndicateScore += 1;
    else this.vanguardScore += 1;

    for (const p of this.players.values()) {
      if (p.team === 'spectator') continue;
      const won = p.team === winner;
      p.credits = Math.min(16000, p.credits + (won ? 3250 : 1900));
    }
    this.addSystemChat(`Round ${this.roundNumber}: ${reason}`);
  }

  private getSnapshot(): MatchSnapshot {
    return {
      roomId: this.roomId,
      roomName: this.roomName,
      mapId: this.mapId,
      botDifficulty: this.botDifficulty,
      roundNumber: this.roundNumber,
      maxRounds: this.maxRounds,
      phase: this.phase,
      phaseTimeLeft: Math.max(0, (this.phaseEndsAt - Date.now()) / 1000),
      syndicateScore: this.syndicateScore,
      vanguardScore: this.vanguardScore,
      lastRoundWinner: this.lastRoundWinner,
      lastRoundReason: this.lastRoundReason,
      players: [...this.players.values()].map((p) => ({
        ...p,
        ammoInMag: { ...p.ammoInMag },
        ammoReserve: { ...p.ammoReserve },
      })),
      bomb: { ...this.bomb },
      doors: this.doors.map((d) => ({ ...d })),
      props: this.props.map((pr) => ({ ...pr })),
      projectiles: this.projectiles.map((pr) => ({ ...pr })),
      smokes: this.smokes.map((s) => ({ ...s })),
      killFeed: [...this.killFeed],
      chat: [...this.chat],
      serverTime: Date.now(),
    };
  }

  private sendTo(playerId: string, msg: ServerMessage) {
    const ws = this.sockets.get(playerId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private broadcast(msg: ServerMessage) {
    const raw = JSON.stringify(msg);
    for (const ws of this.sockets.values()) {
      if (ws.readyState === WebSocket.OPEN) ws.send(raw);
    }
  }

  private broadcastSnapshot() {
    this.broadcast({ type: 'snapshot', snapshot: this.getSnapshot() });
  }
}
