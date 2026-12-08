import { MapDefinition } from '../shared/maps';
import { AABB, NavGrid, raycastWorld } from '../shared/physics';
import {
  BombState,
  BotDifficulty,
  DoorState,
  PhysicsPropState,
  PlayerState,
  RoundPhase,
  SmokeCloudState,
  TeamId,
  WeaponId,
} from '../shared/types';
import { WEAPONS } from '../shared/weapons';

interface BotMemory {
  path: [number, number][];
  nextRepathAt: number;
  targetPos: [number, number];
  assignedSite: 'A' | 'B' | 'Mid';
  role: 'escort' | 'entry' | 'anchor';
  nextShotAt: number;
  strafeDir: number;
  nextStrafeFlipAt: number;
  reactionReadyAt: number;
  lastSeenEnemyId: string | null;
  lastSeenAnyAt: number;
  alertPos: [number, number] | null;
  alertUntil: number;
  lastX: number;
  lastZ: number;
  stuckAccum: number;
  unstickUntil: number;
  unstickDirX: number;
  unstickDirZ: number;
  scanPhase: number;
}

interface TeamCallout {
  pos: [number, number];
  expiresAt: number;
}

const DIFFICULTY_TUNING: Record<
  BotDifficulty,
  { reactionMs: number; aimJitter: number; fireIntervalMult: number; burstChance: number; maxEngageDist: number }
> = {
  recruit: { reactionMs: 680, aimJitter: 0.145, fireIntervalMult: 2.35, burstChance: 0.45, maxEngageDist: 45 },
  tactical: { reactionMs: 490, aimJitter: 0.095, fireIntervalMult: 1.75, burstChance: 0.62, maxEngageDist: 62 },
  veteran: { reactionMs: 320, aimJitter: 0.055, fireIntervalMult: 1.35, burstChance: 0.78, maxEngageDist: 80 },
  elite: { reactionMs: 190, aimJitter: 0.028, fireIntervalMult: 1.1, burstChance: 0.9, maxEngageDist: 95 },
};

export class BotController {
  private memory = new Map<string, BotMemory>();
  private teamCallouts: Record<'syndicate' | 'vanguard', TeamCallout | null> = {
    syndicate: null,
    vanguard: null,
  };

  resetRound(players: PlayerState[], map: MapDefinition) {
    this.teamCallouts.syndicate = null;
    this.teamCallouts.vanguard = null;

    const synFocus: 'A' | 'B' = Math.random() < 0.55 ? 'A' : 'B';
    const vanOrder: ('A' | 'B' | 'Mid')[] = ['A', 'B', 'Mid', 'A', 'B'];

    let sIdx = 0;
    let vIdx = 0;
    for (const p of players) {
      if (!p.isBot) continue;
      let assigned: 'A' | 'B' | 'Mid' = 'Mid';
      let role: 'escort' | 'entry' | 'anchor' = 'entry';

      if (p.team === 'syndicate') {
        if (sIdx < 2) {
          assigned = synFocus;
          role = 'escort';
        } else if (sIdx === 2) {
          assigned = 'Mid';
          role = 'entry';
        } else {
          assigned = synFocus;
          role = 'entry';
        }
        sIdx++;
      } else if (p.team === 'vanguard') {
        assigned = vanOrder[vIdx % vanOrder.length];
        role = vIdx === 2 ? 'entry' : 'anchor';
        vIdx++;
      }

      const site = assigned === 'B' ? map.sites.B : assigned === 'A' ? map.sites.A : { x: 0, z: -8 };
      this.initBotMemory(p, site.x, site.z, assigned, role);
    }
  }

  private initBotMemory(
    p: PlayerState,
    targetX: number,
    targetZ: number,
    assignedSite: 'A' | 'B' | 'Mid',
    role: 'escort' | 'entry' | 'anchor'
  ): BotMemory {
    const mem: BotMemory = {
      path: [],
      nextRepathAt: 0,
      targetPos: [targetX, targetZ],
      assignedSite,
      role,
      nextShotAt: 0,
      strafeDir: Math.random() < 0.5 ? 1 : -1,
      nextStrafeFlipAt: 0,
      reactionReadyAt: 0,
      lastSeenEnemyId: null,
      lastSeenAnyAt: 0,
      alertPos: null,
      alertUntil: 0,
      lastX: p.x,
      lastZ: p.z,
      stuckAccum: 0,
      unstickUntil: 0,
      unstickDirX: 0,
      unstickDirZ: 0,
      scanPhase: Math.random() * Math.PI * 2,
    };
    this.memory.set(p.id, mem);
    return mem;
  }

  notifyShot(shooter: PlayerState, allPlayers: PlayerState[], now: number) {
    const enemyTeam: 'syndicate' | 'vanguard' | null =
      shooter.team === 'syndicate' ? 'vanguard' : shooter.team === 'vanguard' ? 'syndicate' : null;
    if (!enemyTeam) return;

    this.teamCallouts[enemyTeam] = {
      pos: [shooter.x, shooter.z],
      expiresAt: now + 4000,
    };

    for (const p of allPlayers) {
      if (!p.isBot || !p.alive || p.team !== enemyTeam) continue;
      const dist = Math.hypot(p.x - shooter.x, p.z - shooter.z);
      if (dist < 38) {
        const mem = this.memory.get(p.id);
        if (mem) {
          mem.alertPos = [shooter.x, shooter.z];
          mem.alertUntil = now + 3500;
        }
      }
    }
  }

  notifyDamaged(victim: PlayerState, attacker: PlayerState, now: number) {
    if (victim.team === 'syndicate' || victim.team === 'vanguard') {
      this.teamCallouts[victim.team] = {
        pos: [attacker.x, attacker.z],
        expiresAt: now + 4500,
      };
    }
    if (!victim.isBot) return;
    const mem = this.memory.get(victim.id);
    if (mem) {
      mem.alertPos = [attacker.x, attacker.z];
      mem.alertUntil = now + 4500;
      mem.nextRepathAt = 0;
    }
  }

  buyForBots(players: PlayerState[]) {
    for (const p of players) {
      if (!p.isBot || !p.alive) continue;
      if (p.credits >= 3200 && p.primaryWeapon !== 'helios_sr' && Math.random() < 0.16) {
        p.credits -= WEAPONS.helios_sr.cost;
        p.primaryWeapon = 'helios_sr';
        p.ammoInMag.helios_sr = WEAPONS.helios_sr.magSize;
        p.ammoReserve.helios_sr = WEAPONS.helios_sr.reserveMax;
        p.activeSlot = 1;
      } else if (p.credits >= 1400 && !p.primaryWeapon) {
        const pick: WeaponId = Math.random() < 0.35 ? 'viper45' : 'aegis47';
        const chosen = p.credits >= WEAPONS[pick].cost ? pick : 'viper45';
        p.credits -= WEAPONS[chosen].cost;
        p.primaryWeapon = chosen;
        p.ammoInMag[chosen] = WEAPONS[chosen].magSize;
        p.ammoReserve[chosen] = WEAPONS[chosen].reserveMax;
        p.activeSlot = 1;
      } else if (p.primaryWeapon === 'aegis47' && Math.random() < 0.28 && p.credits >= WEAPONS.viper45.cost) {
        // Give roughly a quarter of bots fast-push SMGs for weapon variety
        p.credits -= WEAPONS.viper45.cost;
        p.primaryWeapon = 'viper45';
        p.ammoInMag.viper45 = WEAPONS.viper45.magSize;
        p.ammoReserve.viper45 = WEAPONS.viper45.reserveMax;
        p.activeSlot = 1;
      } else if (p.primaryWeapon) {
        p.activeSlot = 1;
      } else {
        p.activeSlot = 2;
      }

      if (p.armor < 100 && p.credits >= 1000) {
        p.credits -= 1000;
        p.armor = 100;
        p.hasHelmet = true;
      } else if (p.armor < 60 && p.credits >= 650) {
        p.credits -= 650;
        p.armor = 100;
      }
    }
  }

  updateBot(
    bot: PlayerState,
    allPlayers: PlayerState[],
    map: MapDefinition,
    aabbs: AABB[],
    nav: NavGrid,
    doors: DoorState[],
    props: PhysicsPropState[],
    bomb: BombState,
    smokes: SmokeCloudState[],
    phase: RoundPhase,
    difficulty: BotDifficulty,
    now: number,
    dt: number,
    onShoot: (bot: PlayerState, weapon: WeaponId, origin: [number, number, number], dir: [number, number, number]) => void,
    onToggleDoor: (doorId: string) => void
  ) {
    if (!bot.alive) return;
    if (phase === 'buy' || phase === 'round_end' || phase === 'match_end' || phase === 'lobby') {
      bot.vx = 0;
      bot.vz = 0;
      return;
    }

    let mem = this.memory.get(bot.id);
    if (!mem) {
      mem = this.initBotMemory(bot, map.sites.A.x, map.sites.A.z, 'A', 'entry');
    }

    const tuning = DIFFICULTY_TUNING[difficulty];
    const eyeOrigin: [number, number, number] = [bot.x, bot.y + (bot.crouching ? 1.15 : 1.56), bot.z];

    // 1. Strict Line-of-Sight enemy scan (must clear walls, doors, physics props, AND smoke)
    let visibleEnemy: PlayerState | null = null;
    let bestEnemyDist = tuning.maxEngageDist;

    for (const other of allPlayers) {
      if (!other.alive || other.team === bot.team || other.team === 'spectator') continue;
      // Aim & verify visibility against enemy center-of-mass (chest), never head-glitch through waist cover
      const chestPos: [number, number, number] = [other.x, other.y + (other.crouching ? 0.78 : 1.16), other.z];
      const dx = chestPos[0] - eyeOrigin[0];
      const dy = chestPos[1] - eyeOrigin[1];
      const dz = chestPos[2] - eyeOrigin[2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist > bestEnemyDist || dist < 0.25) continue;

      const dir: [number, number, number] = [dx / dist, dy / dist, dz / dist];

      // Check smoke occlusion
      let blockedBySmoke = false;
      for (const s of smokes) {
        if (now > s.expiresAt) continue;
        if (rayPointDist(eyeOrigin, dir, dist, [s.x, s.y + 1.4, s.z]) < s.radius * 0.85) {
          blockedBySmoke = true;
          break;
        }
      }
      if (blockedBySmoke) continue;

      // Strict raycast: BOTH center chest and slightly inset shoulder rays must clear solid walls/doors/props
      const wallHit = raycastWorld(aabbs, map.doors, doors, eyeOrigin, dir, dist, props, map.physicsProps);
      if (!wallHit) {
        bestEnemyDist = dist;
        visibleEnemy = other;
      }
    }

    // 2. Determine tactical objective position (objective + human ally escort + squad callouts)
    const teamKey: TeamId = bot.team;
    const callout = teamKey === 'syndicate' || teamKey === 'vanguard' ? this.teamCallouts[teamKey] : null;
    const activeCallout = callout && now < callout.expiresAt ? callout.pos : null;
    const humanAlly = allPlayers.find((p) => !p.isBot && p.alive && p.team === bot.team);

    let goalX = mem.targetPos[0];
    let goalZ = mem.targetPos[1];
    let wantsPlant = false;
    let wantsDefuse = false;

    if (bot.team === 'syndicate') {
      if (bomb.status === 'planted' && bomb.site) {
        const site = map.sites[bomb.site];
        const ang = (parseInt(bot.id.slice(-2), 36) || 1) % 6;
        goalX = site.x + Math.cos(ang) * 4.5;
        goalZ = site.z + Math.sin(ang) * 4.5;
      } else if (bomb.status === 'dropped') {
        goalX = bomb.x;
        goalZ = bomb.z;
      } else if (bot.hasBomb) {
        const site = mem.assignedSite === 'B' ? map.sites.B : map.sites.A;
        goalX = site.x;
        goalZ = site.z;
        const dSite = Math.hypot(bot.x - site.x, bot.z - site.z);
        if (dSite < site.radius * 0.65 && !visibleEnemy) {
          wantsPlant = true;
        }
      } else if (mem.alertPos && now < mem.alertUntil) {
        goalX = mem.alertPos[0];
        goalZ = mem.alertPos[1];
      } else if (mem.role === 'escort' && humanAlly && Math.hypot(humanAlly.x, humanAlly.z - 42) > 6) {
        // Escort human teammate by advancing slightly ahead toward enemy territory
        goalX = humanAlly.x + (bot.id.endsWith('0') ? -3.5 : 3.5);
        goalZ = Math.max(map.bounds.minZ + 6, humanAlly.z - 6);
      } else if (activeCallout && Math.hypot(bot.x - activeCallout[0], bot.z - activeCallout[1]) < 42) {
        goalX = activeCallout[0];
        goalZ = activeCallout[1];
      } else {
        const site = mem.assignedSite === 'B' ? map.sites.B : map.sites.A;
        goalX = mem.assignedSite === 'Mid' ? 0 : site.x;
        goalZ = mem.assignedSite === 'Mid' ? -14 : site.z + 3;
      }
    } else {
      // Vanguard (Defenders)
      if (bomb.status === 'planted' && bomb.site) {
        goalX = bomb.x;
        goalZ = bomb.z;
        const dBomb = Math.hypot(bot.x - bomb.x, bot.z - bomb.z);
        if (dBomb < 2.3 && !visibleEnemy) {
          wantsDefuse = true;
        }
      } else if (mem.alertPos && now < mem.alertUntil) {
        goalX = mem.alertPos[0];
        goalZ = mem.alertPos[1];
      } else if (activeCallout && Math.hypot(bot.x - activeCallout[0], bot.z - activeCallout[1]) < 36) {
        goalX = activeCallout[0];
        goalZ = activeCallout[1];
      } else {
        const site = mem.assignedSite === 'B' ? map.sites.B : map.sites.A;
        goalX = mem.assignedSite === 'Mid' ? 0 : site.x;
        goalZ = mem.assignedSite === 'Mid' ? -12 : site.z - 2;
      }
    }

    // Check nearby closed doors and open them
    for (let i = 0; i < map.doors.length; i++) {
      const d = map.doors[i];
      const st = doors[i];
      if (!st.isOpen && Math.hypot(bot.x - d.hingeX, bot.z - d.hingeZ) < 3.2) {
        onToggleDoor(d.id);
      }
    }

    // 3. Recompute A* path periodically
    if (now >= mem.nextRepathAt || mem.path.length === 0) {
      mem.nextRepathAt = now + 650 + Math.random() * 300;
      mem.path = nav.findPath(bot.x, bot.z, goalX, goalZ);
    }

    // 4. Weapon selection & auto-reload
    const activeWeaponId: WeaponId =
      bot.primaryWeapon && ((bot.ammoInMag[bot.primaryWeapon] ?? 0) > 0 || (bot.ammoReserve[bot.primaryWeapon] ?? 0) > 0)
        ? bot.primaryWeapon
        : bot.secondaryWeapon;
    bot.activeSlot = activeWeaponId === bot.primaryWeapon ? 1 : 2;
    const weapon = WEAPONS[activeWeaponId];

    if ((bot.ammoInMag[activeWeaponId] ?? 0) <= 0 && (bot.ammoReserve[activeWeaponId] ?? 0) > 0 && bot.reloadingUntil <= now) {
      bot.reloadingUntil = now + weapon.reloadTimeMs;
    }

    if (wantsPlant && bot.hasBomb && bomb.status === 'carried') {
      bot.vx = 0;
      bot.vz = 0;
      bot.crouching = true;
      bot.plantingProgress = Math.min(1, bot.plantingProgress + dt / 3.5);
      bot.defusingProgress = 0;
      return;
    } else if (wantsDefuse && bomb.status === 'planted') {
      bot.vx = 0;
      bot.vz = 0;
      bot.crouching = true;
      bot.defusingProgress = Math.min(1, bot.defusingProgress + dt / 4.0);
      bot.plantingProgress = 0;
      return;
    } else {
      bot.crouching = false;
      bot.plantingProgress = 0;
      bot.defusingProgress = 0;
    }

    if (visibleEnemy) {
      if (mem.lastSeenEnemyId !== visibleEnemy.id) {
        mem.lastSeenEnemyId = visibleEnemy.id;
        // Full reaction on fresh contact, short re-acquire delay if peeking back from behind cover
        if (now - mem.lastSeenAnyAt > 1100) {
          mem.reactionReadyAt = now + tuning.reactionMs;
        } else {
          mem.reactionReadyAt = Math.max(mem.reactionReadyAt, now + Math.min(220, tuning.reactionMs * 0.45));
        }
      }
      mem.lastSeenAnyAt = now;
      mem.alertPos = [visibleEnemy.x, visibleEnemy.z];
      mem.alertUntil = now + 3500;

      if (teamKey === 'syndicate' || teamKey === 'vanguard') {
        this.teamCallouts[teamKey] = { pos: [visibleEnemy.x, visibleEnemy.z], expiresAt: now + 3500 };
      }

      const targetY = visibleEnemy.y + (visibleEnemy.crouching ? 0.78 : 1.16);
      const dx = visibleEnemy.x - bot.x;
      const dy = targetY - eyeOrigin[1];
      const dz = visibleEnemy.z - bot.z;
      const horiz = Math.hypot(dx, dz) || 1;

      const targetYaw = Math.atan2(-dx, -dz);
      const targetPitch = Math.atan2(dy, horiz);
      bot.yaw = lerpAngle(bot.yaw, targetYaw, Math.min(1, dt * 12));
      bot.pitch = bot.pitch + (targetPitch - bot.pitch) * Math.min(1, dt * 12);

      // Wall-aware tactical strafe during gunfights (avoid strafing blindly behind walls)
      if (now > mem.nextStrafeFlipAt) {
        mem.nextStrafeFlipAt = now + 550 + Math.random() * 550;
        mem.strafeDir = Math.random() < 0.5 ? 1 : -1;
      }
      const rightX = Math.cos(bot.yaw);
      const rightZ = -Math.sin(bot.yaw);
      const leftOpen = !raycastWorld(
        aabbs,
        map.doors,
        doors,
        eyeOrigin,
        [-rightX, 0, -rightZ],
        1.2,
        props,
        map.physicsProps
      );
      const rightOpen = !raycastWorld(
        aabbs,
        map.doors,
        doors,
        eyeOrigin,
        [rightX, 0, rightZ],
        1.2,
        props,
        map.physicsProps
      );
      if (mem.strafeDir > 0 && !rightOpen && leftOpen) mem.strafeDir = -1;
      else if (mem.strafeDir < 0 && !leftOpen && rightOpen) mem.strafeDir = 1;
      const strafeSpeed = (!leftOpen && !rightOpen) ? 0 : (bestEnemyDist < 12 ? 2.1 : 1.1);
      bot.vx = rightX * mem.strafeDir * strafeSpeed;
      bot.vz = rightZ * mem.strafeDir * strafeSpeed;

      // Fire weapon if ready and shot ray strictly clears all walls/cover up to target
      if (
        now >= mem.reactionReadyAt &&
        now >= mem.nextShotAt &&
        bot.reloadingUntil <= now &&
        (bot.ammoInMag[activeWeaponId] ?? 0) > 0 &&
        Math.random() < tuning.burstChance
      ) {
        const dist = Math.hypot(dx, dy, dz) || 1;
        const distSpreadBoost = 1 + Math.min(0.6, dist / 55);
        const jx = (Math.random() - 0.5) * tuning.aimJitter * distSpreadBoost;
        const jy = (Math.random() - 0.5) * tuning.aimJitter * 0.75 * distSpreadBoost;
        const jz = (Math.random() - 0.5) * tuning.aimJitter * distSpreadBoost;
        const rx = dx / dist + jx;
        const ry = dy / dist + jy;
        const rz = dz / dist + jz;
        const rl = Math.hypot(rx, ry, rz) || 1;
        const shotDir: [number, number, number] = [rx / rl, ry / rl, rz / rl];

        // Strictly reject shot if the actual jittered ray hits ANY wall before reaching target
        const muzzleClear = raycastWorld(aabbs, map.doors, doors, eyeOrigin, shotDir, dist, props, map.physicsProps);
        if (!muzzleClear) {
          mem.nextShotAt = now + weapon.fireRateMs * tuning.fireIntervalMult;
          onShoot(bot, activeWeaponId, eyeOrigin, shotDir);
        }
      }
    } else {
      mem.lastSeenEnemyId = null;

      // Follow A* path
      while (mem.path.length > 0 && Math.hypot(mem.path[0][0] - bot.x, mem.path[0][1] - bot.z) < 1.1) {
        mem.path.shift();
      }

      const nextPt = mem.path[0] ?? [goalX, goalZ];
      const dx = nextPt[0] - bot.x;
      const dz = nextPt[1] - bot.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.55) {
        const moved = Math.hypot(bot.x - mem.lastX, bot.z - mem.lastZ);
        mem.lastX = bot.x;
        mem.lastZ = bot.z;
        if (moved < 0.06) {
          mem.stuckAccum += dt;
        } else {
          mem.stuckAccum = Math.max(0, mem.stuckAccum - dt * 2.5);
        }

        const moveSpeed = 5.6 * weapon.moveSpeedMultiplier;
        const dirX = dx / dist;
        const dirZ = dz / dist;

        // Probe ahead at waist height for crates/barrels/corners not caught by coarse A* grid
        const waistOrigin: [number, number, number] = [bot.x, bot.y + 0.75, bot.z];
        const probeDist = Math.min(1.05, Math.max(0.45, dist - 0.12));
        const aheadBlocked = !!raycastWorld(
          aabbs,
          map.doors,
          doors,
          waistOrigin,
          [dirX, 0, dirZ],
          probeDist,
          props,
          map.physicsProps
        );

        if (mem.stuckAccum > 0.4 || (aheadBlocked && now > mem.unstickUntil)) {
          if (mem.stuckAccum > 0.4 && mem.path.length > 1) {
            mem.path.shift();
          }
          mem.stuckAccum = 0;
          mem.nextRepathAt = now + 500;
          mem.strafeDir = -mem.strafeDir;
          const sideA: [number, number] = [-dirZ * mem.strafeDir, dirX * mem.strafeDir];
          const sideB: [number, number] = [dirZ * mem.strafeDir, -dirX * mem.strafeDir];
          const hitA = raycastWorld(aabbs, map.doors, doors, waistOrigin, [sideA[0], 0, sideA[1]], 1.8, props, map.physicsProps);
          const hitB = raycastWorld(aabbs, map.doors, doors, waistOrigin, [sideB[0], 0, sideB[1]], 1.8, props, map.physicsProps);
          const chosen = !hitA || (hitB && hitA.dist >= hitB.dist) ? sideA : sideB;
          mem.unstickDirX = chosen[0] * 0.85 - dirX * 0.25;
          mem.unstickDirZ = chosen[1] * 0.85 - dirZ * 0.25;
          const uLen = Math.hypot(mem.unstickDirX, mem.unstickDirZ) || 1;
          mem.unstickDirX /= uLen;
          mem.unstickDirZ /= uLen;
          mem.unstickUntil = now + 550;
        }

        if (now < mem.unstickUntil) {
          bot.vx = mem.unstickDirX * moveSpeed;
          bot.vz = mem.unstickDirZ * moveSpeed;
        } else {
          bot.vx = dirX * moveSpeed;
          bot.vz = dirZ * moveSpeed;
        }

        // Gentle personal-space separation so bots never stack or wedge together in doorways
        for (const other of allPlayers) {
          if (!other.alive || other.id === bot.id) continue;
          const sx = bot.x - other.x;
          const sz = bot.z - other.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.01 && sd < 0.95) {
            const push = ((0.95 - sd) / 0.95) * 2.6;
            bot.vx += (sx / sd) * push;
            bot.vz += (sz / sd) * push;
          }
        }

        // Look toward alert threat if nearby, otherwise look along movement path
        if (mem.alertPos && now < mem.alertUntil) {
          const ax = mem.alertPos[0] - bot.x;
          const az = mem.alertPos[1] - bot.z;
          bot.yaw = lerpAngle(bot.yaw, Math.atan2(-ax, -az), Math.min(1, dt * 10));
        } else {
          bot.yaw = lerpAngle(bot.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 8));
        }
        bot.pitch = bot.pitch * (1 - Math.min(1, dt * 6));
      } else {
        bot.vx = 0;
        bot.vz = 0;
        if (mem.alertPos && now < mem.alertUntil) {
          const ax = mem.alertPos[0] - bot.x;
          const az = mem.alertPos[1] - bot.z;
          bot.yaw = lerpAngle(bot.yaw, Math.atan2(-ax, -az), Math.min(1, dt * 10));
        } else {
          // Sweep angles toward enemy side instead of staring statically
          mem.scanPhase += dt * 1.1;
          const baseYaw = bot.team === 'syndicate' ? 0 : Math.PI;
          const targetScanYaw = baseYaw + Math.sin(mem.scanPhase) * 0.65;
          bot.yaw = lerpAngle(bot.yaw, targetScanYaw, Math.min(1, dt * 4));
        }
      }
    }
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  const twoPi = Math.PI * 2;
  const diff = ((((b - a + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
  return a + diff * t;
}

function rayPointDist(
  origin: [number, number, number],
  dir: [number, number, number],
  maxDist: number,
  point: [number, number, number]
): number {
  const vx = point[0] - origin[0];
  const vy = point[1] - origin[1];
  const vz = point[2] - origin[2];
  const proj = Math.max(0, Math.min(maxDist, vx * dir[0] + vy * dir[1] + vz * dir[2]));
  const cx = origin[0] + dir[0] * proj;
  const cy = origin[1] + dir[1] * proj;
  const cz = origin[2] + dir[2] * proj;
  return Math.hypot(point[0] - cx, point[1] - cy, point[2] - cz);
}
