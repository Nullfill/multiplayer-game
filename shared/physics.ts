import { BoxCollider, DoorDef, MapDefinition } from './maps';
import { DoorState, PhysicsPropState, PlayerState, SurfaceMaterial } from './types';

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  surface: SurfaceMaterial;
  isFloor?: boolean;
  isRamp?: boolean;
}

export function buildMapAABBs(map: MapDefinition): AABB[] {
  const boxes: AABB[] = [];
  for (const c of map.colliders) {
    boxes.push({
      id: c.id,
      minX: c.x - c.w / 2,
      maxX: c.x + c.w / 2,
      minY: c.y - c.h / 2,
      maxY: c.y + c.h / 2,
      minZ: c.z - c.d / 2,
      maxZ: c.z + c.d / 2,
      surface: c.surface,
      isFloor: c.isFloor,
      isRamp: c.isRamp,
    });
  }
  for (const p of map.props) {
    if (!p.collider) continue;
    const { w, h, d, surface } = p.collider;
    boxes.push({
      id: p.id,
      minX: p.x - w / 2,
      maxX: p.x + w / 2,
      minY: p.y,
      maxY: p.y + h,
      minZ: p.z - d / 2,
      maxZ: p.z + d / 2,
      surface,
    });
  }
  return boxes;
}

export function getDoorAABB(def: DoorDef, state?: DoorState): AABB {
  const angle = state ? state.angle : def.closedAngle;
  // Door extends along local +X from hinge (hingeX, hingeY, hingeZ) rotated by angle around Y
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const endX = def.hingeX + cos * def.width;
  const endZ = def.hingeZ - sin * def.width;
  const pad = def.thickness * 0.6;
  return {
    id: def.id,
    minX: Math.min(def.hingeX, endX) - pad,
    maxX: Math.max(def.hingeX, endX) + pad,
    minY: def.hingeY,
    maxY: def.hingeY + def.height,
    minZ: Math.min(def.hingeZ, endZ) - pad,
    maxZ: Math.max(def.hingeZ, endZ) + pad,
    surface: 'metal',
  };
}

export function getGroundHeightAt(map: MapDefinition, aabbs: AABB[], x: number, z: number, currentY: number): number {
  let ground = 0;
  for (const b of aabbs) {
    if (b.isFloor) continue;
    if (x >= b.minX - 0.25 && x <= b.maxX + 0.25 && z >= b.minZ - 0.25 && z <= b.maxZ + 0.25) {
      if (b.isRamp) {
        // Sloped ramp ascending toward -Z
        const t = Math.max(0, Math.min(1, (b.maxZ - z) / Math.max(0.1, b.maxZ - b.minZ)));
        const rampH = b.minY + t * (b.maxY - b.minY) * 2.0;
        if (rampH <= currentY + 0.85 && rampH > ground) {
          ground = rampH;
        }
      } else if (b.maxY <= currentY + 0.65 && b.maxY > ground) {
        ground = b.maxY;
      }
    }
  }
  return ground;
}

export function getSurfaceAt(map: MapDefinition, x: number, z: number): SurfaceMaterial {
  for (const zone of map.zones) {
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return zone.surface;
    }
  }
  return map.id === 'bastion' ? 'sandstone' : 'asphalt';
}

export function isIndoorAt(map: MapDefinition, x: number, z: number): boolean {
  for (const zone of map.zones) {
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return zone.indoor;
    }
  }
  return false;
}

export function resolveCircleAABBs(
  x: number,
  y: number,
  z: number,
  radius: number,
  playerHeight: number,
  aabbs: AABB[],
  doors: DoorDef[],
  doorStates: DoorState[],
  props: PhysicsPropState[],
  propDefs: MapDefinition['physicsProps']
): { x: number; z: number } {
  let nx = x;
  let nz = z;

  const checkBox = (b: AABB) => {
    if (b.isFloor || b.isRamp) return;
    // Allow stepping onto low blocks <= 0.55m above feet, skip if completely above head or below feet
    if (b.maxY <= y + 0.55 || b.minY >= y + playerHeight) return;

    const closestX = Math.max(b.minX, Math.min(nx, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(nz, b.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        // Inside AABB: push out along shallowest axis
        const penLeft = Math.abs(nx - b.minX);
        const penRight = Math.abs(b.maxX - nx);
        const penTop = Math.abs(nz - b.minZ);
        const penBottom = Math.abs(b.maxZ - nz);
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);
        if (minPen === penLeft) nx = b.minX - radius;
        else if (minPen === penRight) nx = b.maxX + radius;
        else if (minPen === penTop) nz = b.minZ - radius;
        else nz = b.maxZ + radius;
      }
    }
  };

  for (let iter = 0; iter < 2; iter++) {
    for (const b of aabbs) checkBox(b);
    for (let i = 0; i < doors.length; i++) {
      checkBox(getDoorAABB(doors[i], doorStates[i]));
    }
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      const def = propDefs[i];
      if (!def) continue;
      if (y + playerHeight <= p.y || y >= p.y + def.height) continue;
      const dx = nx - p.x;
      const dz = nz - p.z;
      const minD = radius + def.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = (minD - d) * 0.6;
        nx += (dx / d) * push;
        nz += (dz / d) * push;
      }
    }
  }

  return { x: nx, z: nz };
}

export interface WorldHit {
  dist: number;
  point: [number, number, number];
  normal: [number, number, number];
  surface: SurfaceMaterial;
  hitId: string;
}

export function raycastAABB(
  origin: [number, number, number],
  dir: [number, number, number],
  maxDist: number,
  box: AABB
): { dist: number; normal: [number, number, number] } | null {
  let tmin = 0;
  let tmax = maxDist;
  let hitNormal: [number, number, number] = [0, 1, 0];

  const mins = [box.minX, box.minY, box.minZ];
  const maxs = [box.maxX, box.maxY, box.maxZ];

  for (let i = 0; i < 3; i++) {
    const o = origin[i];
    const d = dir[i];
    if (Math.abs(d) < 1e-8) {
      if (o < mins[i] || o > maxs[i]) return null;
    } else {
      let t1 = (mins[i] - o) / d;
      let t2 = (maxs[i] - o) / d;
      let nSign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        nSign = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        hitNormal = [0, 0, 0];
        hitNormal[i] = nSign;
      }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }

  if (tmin < 0 || tmin > maxDist) return null;
  return { dist: tmin, normal: hitNormal };
}

export function raycastWorld(
  aabbs: AABB[],
  doors: DoorDef[],
  doorStates: DoorState[],
  origin: [number, number, number],
  dir: [number, number, number],
  maxDist: number,
  props?: PhysicsPropState[],
  propDefs?: MapDefinition['physicsProps']
): WorldHit | null {
  let best: WorldHit | null = null;
  let bestDist = maxDist;

  for (const b of aabbs) {
    const res = raycastAABB(origin, dir, bestDist, b);
    if (res && res.dist < bestDist) {
      bestDist = res.dist;
      best = {
        dist: res.dist,
        point: [
          origin[0] + dir[0] * res.dist,
          origin[1] + dir[1] * res.dist,
          origin[2] + dir[2] * res.dist,
        ],
        normal: res.normal,
        surface: b.surface,
        hitId: b.id,
      };
    }
  }

  for (let i = 0; i < doors.length; i++) {
    const dBox = getDoorAABB(doors[i], doorStates[i]);
    const res = raycastAABB(origin, dir, bestDist, dBox);
    if (res && res.dist < bestDist) {
      bestDist = res.dist;
      best = {
        dist: res.dist,
        point: [
          origin[0] + dir[0] * res.dist,
          origin[1] + dir[1] * res.dist,
          origin[2] + dir[2] * res.dist,
        ],
        normal: res.normal,
        surface: 'metal',
        hitId: doors[i].id,
      };
    }
  }

  if (props && propDefs) {
    for (let i = 0; i < props.length; i++) {
      const pr = props[i];
      const def = propDefs[i];
      if (!def) continue;
      const box: AABB = {
        id: pr.id,
        minX: pr.x - def.radius,
        maxX: pr.x + def.radius,
        minY: pr.y,
        maxY: pr.y + def.height,
        minZ: pr.z - def.radius,
        maxZ: pr.z + def.radius,
        surface: def.model === 'wooden_military_crate' ? 'wood' : 'metal',
      };
      const res = raycastAABB(origin, dir, bestDist, box);
      if (res && res.dist < bestDist) {
        bestDist = res.dist;
        best = {
          dist: res.dist,
          point: [
            origin[0] + dir[0] * res.dist,
            origin[1] + dir[1] * res.dist,
            origin[2] + dir[2] * res.dist,
          ],
          normal: res.normal,
          surface: box.surface,
          hitId: pr.id,
        };
      }
    }
  }

  return best;
}

export interface PlayerHit {
  player: PlayerState;
  dist: number;
  point: [number, number, number];
  headshot: boolean;
}

export function raycastPlayers(
  origin: [number, number, number],
  dir: [number, number, number],
  maxDist: number,
  players: PlayerState[],
  ignoreId: string,
  ignoreTeam?: string
): PlayerHit | null {
  let best: PlayerHit | null = null;
  let bestDist = maxDist;

  for (const p of players) {
    if (!p.alive || p.id === ignoreId || p.team === 'spectator') continue;
    if (ignoreTeam && p.team === ignoreTeam) continue;

    // Head sphere hitbox aligned tightly to standing (1.65m) and crouching (1.12m) camera eye levels
    const headCenter: [number, number, number] = [
      p.x,
      p.y + (p.crouching ? 1.03 : 1.54),
      p.z,
    ];
    const headRadius = p.crouching ? 0.19 : 0.21;
    const hDist = raySphere(origin, dir, headCenter, headRadius);
    if (hDist !== null && hDist < bestDist) {
      bestDist = hDist;
      best = {
        player: p,
        dist: hDist,
        point: [origin[0] + dir[0] * hDist, origin[1] + dir[1] * hDist, origin[2] + dir[2] * hDist],
        headshot: true,
      };
    }

    // Body box hitbox (0.33m half-width prevents corner-wall hits while player camera is behind cover)
    const bodyBox: AABB = {
      id: p.id,
      minX: p.x - 0.33,
      maxX: p.x + 0.33,
      minY: p.y,
      maxY: p.y + (p.crouching ? 0.96 : 1.44),
      minZ: p.z - 0.33,
      maxZ: p.z + 0.33,
      surface: 'concrete',
    };
    const bHit = raycastAABB(origin, dir, bestDist, bodyBox);
    if (bHit && bHit.dist < bestDist) {
      bestDist = bHit.dist;
      best = {
        player: p,
        dist: bHit.dist,
        point: [
          origin[0] + dir[0] * bHit.dist,
          origin[1] + dir[1] * bHit.dist,
          origin[2] + dir[2] * bHit.dist,
        ],
        headshot: false,
      };
    }
  }

  return best;
}

function raySphere(
  origin: [number, number, number],
  dir: [number, number, number],
  center: [number, number, number],
  radius: number
): number | null {
  const ocX = origin[0] - center[0];
  const ocY = origin[1] - center[1];
  const ocZ = origin[2] - center[2];
  const b = ocX * dir[0] + ocY * dir[1] + ocZ * dir[2];
  const c = ocX * ocX + ocY * ocY + ocZ * ocZ - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const t1 = -b - sqrtD;
  if (t1 >= 0) return t1;
  const t2 = -b + sqrtD;
  return t2 >= 0 ? 0.01 : null;
}

// 1.5m grid A* Navigation Mesh for AI Opponents
export class NavGrid {
  readonly cellSize = 1.5;
  readonly cols: number;
  readonly rows: number;
  readonly minX: number;
  readonly minZ: number;
  readonly blocked: Uint8Array;

  constructor(map: MapDefinition, aabbs: AABB[]) {
    this.minX = map.bounds.minX;
    this.minZ = map.bounds.minZ;
    this.cols = Math.ceil((map.bounds.maxX - map.bounds.minX) / this.cellSize);
    this.rows = Math.ceil((map.bounds.maxZ - map.bounds.minZ) / this.cellSize);
    this.blocked = new Uint8Array(this.cols * this.rows);

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cellMinX = this.minX + c * this.cellSize;
        const cellMaxX = cellMinX + this.cellSize;
        const cellMinZ = this.minZ + r * this.cellSize;
        const cellMaxZ = cellMinZ + this.cellSize;
        let isBlocked = false;
        for (const b of aabbs) {
          if (b.isFloor || b.isRamp) continue;
          if (b.maxY <= 0.55 || b.minY >= 1.8) continue;
          const pad = 0.22;
          if (
            cellMaxX >= b.minX - pad &&
            cellMinX <= b.maxX + pad &&
            cellMaxZ >= b.minZ - pad &&
            cellMinZ <= b.maxZ + pad
          ) {
            isBlocked = true;
            break;
          }
        }
        this.blocked[r * this.cols + c] = isBlocked ? 1 : 0;
      }
    }
  }

  private toCell(x: number, z: number): [number, number] {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.minX) / this.cellSize)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.minZ) / this.cellSize)));
    return [c, r];
  }

  private toWorld(c: number, r: number): [number, number] {
    return [this.minX + (c + 0.5) * this.cellSize, this.minZ + (r + 0.5) * this.cellSize];
  }

  private findNearestWalkable(c: number, r: number): [number, number] {
    if (!this.blocked[r * this.cols + c]) return [c, r];
    for (let rad = 1; rad <= 4; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc >= 0 && nc < this.cols && nr >= 0 && nr < this.rows && !this.blocked[nr * this.cols + nc]) {
            return [nc, nr];
          }
        }
      }
    }
    return [c, r];
  }

  findPath(startX: number, startZ: number, goalX: number, goalZ: number): [number, number][] {
    const [sc0, sr0] = this.toCell(startX, startZ);
    const [gc0, gr0] = this.toCell(goalX, goalZ);
    const [sc, sr] = this.findNearestWalkable(sc0, sr0);
    const [gc, gr] = this.findNearestWalkable(gc0, gr0);

    const startIdx = sr * this.cols + sc;
    const goalIdx = gr * this.cols + gc;
    if (startIdx === goalIdx) return [[goalX, goalZ]];

    const total = this.cols * this.rows;
    const gScore = new Float32Array(total).fill(1e9);
    const fScore = new Float32Array(total).fill(1e9);
    const cameFrom = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const open: number[] = [startIdx];

    gScore[startIdx] = 0;
    fScore[startIdx] = Math.hypot(gc - sc, gr - sr);

    const dirs = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, 1.414],
      [-1, 1, 1.414],
      [1, -1, 1.414],
      [-1, -1, 1.414],
    ];

    let iterations = 0;
    while (open.length > 0 && iterations < 8000) {
      iterations++;
      let bestPos = 0;
      for (let i = 1; i < open.length; i++) {
        if (fScore[open[i]] < fScore[open[bestPos]]) bestPos = i;
      }
      const current = open[bestPos];
      open.splice(bestPos, 1);

      if (current === goalIdx) {
        const path: [number, number][] = [];
        let cur = current;
        while (cur !== -1 && cur !== startIdx) {
          const cr = Math.floor(cur / this.cols);
          const cc = cur % this.cols;
          path.push(this.toWorld(cc, cr));
          cur = cameFrom[cur];
        }
        path.reverse();
        return path;
      }

      closed[current] = 1;
      const cr = Math.floor(current / this.cols);
      const cc = current % this.cols;

      for (const [dc, dr, cost] of dirs) {
        const nc = cc + dc;
        const nr = cr + dr;
        if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
        const nIdx = nr * this.cols + nc;
        if (closed[nIdx] || this.blocked[nIdx]) continue;

        const tentativeG = gScore[current] + cost;
        if (tentativeG < gScore[nIdx]) {
          cameFrom[nIdx] = current;
          gScore[nIdx] = tentativeG;
          fScore[nIdx] = tentativeG + Math.hypot(gc - nc, gr - nr);
          if (!open.includes(nIdx)) open.push(nIdx);
        }
      }
    }

    return [[goalX, goalZ]];
  }
}
