import * as THREE from 'three';
import { MapDefinition, MAPS } from '../../shared/maps';
import {
  AABB,
  buildMapAABBs,
  getGroundHeightAt,
  getSurfaceAt,
  isIndoorAt,
  raycastWorld,
  resolveCircleAABBs,
} from '../../shared/physics';
import {
  ClientMessage,
  MapId,
  MatchSnapshot,
  PlayerState,
  SurfaceMaterial,
  WeaponId,
} from '../../shared/types';
import { WEAPONS } from '../../shared/weapons';
import { AssetLoader } from './AssetLoader';
import { CharacterRig, selectCharacterModelKey } from './CharacterRig';
import { buildMapScene, BuiltMapHandles } from './MapBuilder';
import { SoundEngine } from './SoundEngine';
import { ViewModelRig } from './WeaponModels';

export interface GameSettings {
  graphicsQuality: 'low' | 'medium' | 'high';
  fov: number;
  mouseSensitivity: number;
  masterVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  crosshairColor: string;
}

export interface LocalHudState {
  pointerLocked: boolean;
  spread: number;
  zoomed: boolean;
  activeSlot: 1 | 2 | 3 | 4;
  nearbyDoorId: string | null;
  canPlant: boolean;
  canDefuse: boolean;
  spectatingName: string | null;
  hitMarkerUntil: number;
  hitMarkerHeadshot: boolean;
  damageFlashUntil: number;
  damageAngleRad: number;
  zoneName: string;
}

interface TracerFX {
  group: THREE.Group;
  dir: THREE.Vector3;
  distRemaining: number;
  speed: number;
  expiresAt: number;
}

interface ParticleFX {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  gravity: number;
  expiresAt: number;
}

interface ShellFX {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  expiresAt: number;
}

interface BulletHoleFX {
  mesh: THREE.Mesh;
  expiresAt: number;
}

// Pre-allocated math helpers & pooled FX geometries (zero per-frame/per-shot geo allocation)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _dirVec = new THREE.Vector3();
const _normVec = new THREE.Vector3();
const _tracerBulletGeo = (() => {
  const pts = [
    new THREE.Vector2(0.0, 0.09), // spitzer tip (+Z after rotateX)
    new THREE.Vector2(0.014, 0.055),
    new THREE.Vector2(0.017, 0.02),
    new THREE.Vector2(0.017, -0.045),
    new THREE.Vector2(0.012, -0.055), // boat-tail base
    new THREE.Vector2(0.0, -0.055),
  ];
  const g = new THREE.LatheGeometry(pts, 10);
  g.rotateX(Math.PI / 2);
  return g;
})();
const _tracerCoreGeo = new THREE.CylinderGeometry(0.008, 0.013, 0.95, 6);
_tracerCoreGeo.rotateX(Math.PI / 2);
_tracerCoreGeo.translate(0, 0, -0.52);
const _tracerWakeGeo = new THREE.CylinderGeometry(0.002, 0.022, 3.4, 6);
_tracerWakeGeo.rotateX(Math.PI / 2);
_tracerWakeGeo.translate(0, 0, -2.15);
const _shellGeo = (() => {
  // Bottleneck brass cartridge with extractor rim, neck, and shoulder
  const pts = [
    new THREE.Vector2(0.0, -0.022),
    new THREE.Vector2(0.0085, -0.022), // rim
    new THREE.Vector2(0.0085, -0.019),
    new THREE.Vector2(0.0068, -0.018), // extractor groove
    new THREE.Vector2(0.0082, -0.016),
    new THREE.Vector2(0.0082, 0.006), // body
    new THREE.Vector2(0.0058, 0.013), // shoulder
    new THREE.Vector2(0.0058, 0.023), // neck
    new THREE.Vector2(0.0044, 0.023),
  ];
  return new THREE.LatheGeometry(pts, 10);
})();
const _holeGeo = new THREE.PlaneGeometry(0.16, 0.16);
const _sparkGeo = new THREE.BoxGeometry(0.036, 0.036, 0.065);
const _dustGeo = new THREE.DodecahedronGeometry(0.09, 0);

function createBulletHoleTexture(kind: 'concrete' | 'wood' | 'metal'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const cx = 64;
  const cy = 64;

  // Outer scorched powder halo
  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 56);
  halo.addColorStop(0, 'rgba(10, 12, 16, 0.9)');
  halo.addColorStop(0.28, kind === 'metal' ? 'rgba(160, 175, 190, 0.55)' : 'rgba(55, 52, 48, 0.55)');
  halo.addColorStop(0.65, 'rgba(20, 20, 20, 0.18)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);

  // Radial fractures / splinters
  const rays = kind === 'wood' ? 8 : 11;
  for (let i = 0; i < rays; i++) {
    const baseAngle = (i / rays) * Math.PI * 2 + (i % 2) * 0.22;
    const len = kind === 'wood' ? (Math.abs(Math.sin(baseAngle)) > 0.65 ? 48 : 22) : 26 + ((i * 17) % 24);
    ctx.strokeStyle = kind === 'metal' ? 'rgba(203, 213, 225, 0.65)' : 'rgba(15, 18, 22, 0.78)';
    ctx.lineWidth = kind === 'metal' ? 1.5 : 2.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(baseAngle) * 7, cy + Math.sin(baseAngle) * 7);
    const midX = cx + Math.cos(baseAngle + 0.08) * (len * 0.55);
    const midY = cy + Math.sin(baseAngle + 0.08) * (len * 0.55);
    ctx.lineTo(midX, midY);
    ctx.lineTo(cx + Math.cos(baseAngle - 0.05) * len, cy + Math.sin(baseAngle - 0.05) * len);
    ctx.stroke();
  }

  // Chipped inner rim highlight
  ctx.fillStyle = kind === 'metal' ? 'rgba(195, 208, 224, 0.85)' : kind === 'wood' ? 'rgba(148, 110, 72, 0.8)' : 'rgba(130, 130, 126, 0.72)';
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 14 + ((i * 7) % 5);
    if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();

  // Deep dark puncture cavity
  ctx.fillStyle = '#07090d';
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = 8 + ((i * 5) % 4);
    if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _holeTextures: Record<'concrete' | 'wood' | 'metal', THREE.CanvasTexture> = {
  concrete: createBulletHoleTexture('concrete'),
  wood: createBulletHoleTexture('wood'),
  metal: createBulletHoleTexture('metal'),
};

const isSoftwareGl = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
})();

export class FPSGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private viewModel: ViewModelRig;
  readonly assets = new AssetLoader();
  readonly sound = new SoundEngine();

  private currentMapId: MapId = 'foundry';
  private mapDef: MapDefinition = MAPS.foundry;
  private aabbs: AABB[] = [];
  private builtMap: BuiltMapHandles | null = null;

  private remoteRigs = new Map<string, CharacterRig>();
  private projectileMeshes = new Map<string, THREE.Object3D>();
  private smokeMeshes = new Map<string, THREE.Group>();
  private tracers: TracerFX[] = [];
  private particles: ParticleFX[] = [];
  private shells: ShellFX[] = [];
  private bulletHoles: BulletHoleFX[] = [];

  private settings: GameSettings;
  private sendNet: (msg: ClientMessage) => void;
  private onHud: (hud: LocalHudState) => void;

  private snapshot: MatchSnapshot | null = null;
  private localPlayerId: string | null = null;
  private inMatch = false;
  private menuOpen = true;

  // Local player physics & camera state
  private px = 0;
  private py = 0;
  private pz = 42;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = 0;
  private pitch = 0;
  private eyeHeight = 1.65;
  private grounded = true;
  private activeSlot: 1 | 2 | 3 | 4 = 1;
  private zoomed = false;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private recoilSpread = 0;
  private lastShotClientAt = 0;
  private lastWheelSwitchAt = 0;
  private footstepDist = 0;
  private headBobPhase = 0;
  private landCameraDip = 0;
  private strafeTilt = 0;
  private strafeInput = 0;
  private lastBombBeepAt = 0;
  private spectateIdx = 0;

  private hitMarkerUntil = 0;
  private hitMarkerHeadshot = false;
  private damageFlashUntil = 0;
  private damageAngleRad = 0;
  private hitPunchPitch = 0;
  private hitPunchRoll = 0;

  private keys = new Set<string>();
  private mouseDown = false;
  private lastNetSendAt = 0;
  private lastHudAt = 0;
  private lastRoundPhase = '';

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private previewAngle = 0;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    sendNet: (msg: ClientMessage) => void,
    onHud: (hud: LocalHudState) => void
  ) {
    this.container = container;
    this.settings = initialSettings;
    this.sendNet = sendNet;
    this.onHud = onHud;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && initialSettings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.applyQualitySettings();
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      initialSettings.fov,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.08,
      260
    );
    this.scene.add(this.camera);

    this.viewModel = new ViewModelRig();
    this.camera.add(this.viewModel.group);
    this.viewModel.group.visible = false;

    this.hemiLight = new THREE.HemisphereLight('#c8dff7', '#4a4035', 0.75);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2dc', 2.2);
    this.sunLight.castShadow = !isSoftwareGl && initialSettings.graphicsQuality !== 'low';
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -56;
    this.sunLight.shadow.camera.right = 56;
    this.sunLight.shadow.camera.top = 56;
    this.sunLight.shadow.camera.bottom = -56;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 160;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.assets.init(this.renderer);
    this.bindEvents();
  }

  async initialize(onProgress?: (pct: number, label: string) => void) {
    await this.assets.preloadAll(onProgress);
    this.viewModel.attachAssets(this.assets);
    await this.loadMap('foundry');
    if (!isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.startLoop();
  }

  async loadMap(mapId: MapId) {
    this.currentMapId = mapId;
    this.mapDef = MAPS[mapId];
    this.aabbs = buildMapAABBs(this.mapDef);

    if (this.builtMap) {
      this.scene.remove(this.builtMap.root);
      this.builtMap.dispose();
    }

    this.scene.fog = new THREE.FogExp2(this.mapDef.fogColor, this.mapDef.fogDensity);
    this.sunLight.color.set(this.mapDef.sunColor);
    this.sunLight.position.set(...this.mapDef.sunPosition);

    const shadows = !isSoftwareGl && this.settings.graphicsQuality !== 'low';
    this.builtMap = buildMapScene(this.mapDef, this.assets, shadows);
    this.scene.add(this.builtMap.root);

    await this.assets.applyEnvironmentHDRI(
      this.renderer,
      this.scene,
      this.mapDef.hdri,
      this.mapDef.skyColor
    );
  }

  setSettings(next: GameSettings) {
    const qualityChanged = next.graphicsQuality !== this.settings.graphicsQuality;
    this.settings = next;
    const zoomFov = WEAPONS[this.getActiveWeaponId()]?.zoomFov;
    this.camera.fov = this.zoomed && zoomFov ? zoomFov : next.fov;
    this.camera.updateProjectionMatrix();
    this.sound.setVolumes(next.masterVolume, next.sfxVolume, next.ambientVolume);
    if (qualityChanged) {
      this.applyQualitySettings();
    }
  }

  private applyQualitySettings() {
    const q = this.settings.graphicsQuality;
    const pr = isSoftwareGl ? 1 : q === 'low' ? 1 : q === 'medium' ? Math.min(window.devicePixelRatio, 1.5) : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(pr);
    const useShadows = !isSoftwareGl && q !== 'low';
    this.renderer.shadowMap.enabled = useShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (this.sunLight) {
      this.sunLight.castShadow = useShadows;
    }
  }

  setMatchMode(inMatch: boolean, menuOpen: boolean, localPlayerId: string | null) {
    this.inMatch = inMatch;
    this.menuOpen = menuOpen;
    this.localPlayerId = localPlayerId;
    if (!inMatch) {
      this.viewModel.group.visible = false;
      this.exitPointerLock();
      this.clearRemoteRigs();
    }
  }

  setMenuOpen(open: boolean) {
    this.menuOpen = open;
    if (open) {
      this.keys.clear();
      this.mouseDown = false;
      this.zoomed = false;
      this.exitPointerLock();
    }
  }

  requestPointerLock() {
    if (this.inMatch && !this.menuOpen && document.pointerLockElement !== this.renderer.domElement) {
      this.sound.unlock();
      this.renderer.domElement.requestPointerLock?.();
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  async applySnapshot(snap: MatchSnapshot) {
    if (snap.mapId !== this.currentMapId) {
      await this.loadMap(snap.mapId);
    }

    const prevPrimary = this.getLocalPlayer()?.primaryWeapon ?? null;
    const isFirstSnap = !this.snapshot;
    const prevPhase = this.lastRoundPhase;
    this.lastRoundPhase = snap.phase;
    this.snapshot = snap;

    const me = snap.players.find((p) => p.id === this.localPlayerId);
    if (me && (isFirstSnap || (prevPhase !== 'buy' && snap.phase === 'buy'))) {
      // Snap local player cleanly to spawn on first join or new round buy freeze
      this.px = me.x;
      this.py = me.y;
      this.pz = me.z;
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      this.yaw = me.yaw;
      this.pitch = me.pitch;
      this.recoilPitch = 0;
      this.recoilYaw = 0;
      this.recoilSpread = 0;
      this.activeSlot = me.activeSlot;
      this.zoomed = false;
      this.camera.up.set(0, 1, 0);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(me.pitch, me.yaw, 0);
      if (prevPhase !== 'buy' && snap.phase === 'buy') {
        this.clearBulletHoles();
      }
    } else if (me && snap.phase === 'buy' && prevPrimary !== me.primaryWeapon) {
      this.activeSlot = me.activeSlot;
      this.zoomed = false;
    }

    if (prevPhase !== 'round_end' && snap.phase === 'round_end' && me) {
      this.sound.playRoundChime(snap.lastRoundWinner === me.team);
    }
  }

  onHitConfirm(headshot: boolean) {
    this.hitMarkerUntil = performance.now() + 180;
    this.hitMarkerHeadshot = headshot;
    this.sound.playHitConfirm(headshot);
  }

  onDamaged(dir?: [number, number, number], damage = 25) {
    this.damageFlashUntil = performance.now() + 450;
    this.sound.playDamaged(damage >= 45);
    this.hitPunchPitch = Math.min(0.055, this.hitPunchPitch + Math.min(0.035, damage * 0.0008));
    this.hitPunchRoll = (Math.random() - 0.5) * 0.04;
    if (dir) {
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const dotFwd = dir[0] * sinY + dir[2] * cosY;
      const dotRight = dir[2] * sinY - dir[0] * cosY;
      this.damageAngleRad = Math.atan2(dotRight, dotFwd);
    }
  }

  onShotEvent(
    shooterId: string,
    weapon: WeaponId,
    origin: [number, number, number],
    hitPoint: [number, number, number],
    surface: SurfaceMaterial | 'player',
    normal?: [number, number, number]
  ) {
    const isLocal = shooterId === this.localPlayerId;
    if (!isLocal) {
      this.sound.playShot(weapon, origin);
      this.remoteRigs.get(shooterId)?.triggerMuzzleFlash();

      // Supersonic bullet flyby crack if an enemy shot passes close to our camera
      if (weapon !== 'arc_knife') {
        const sDist = Math.hypot(origin[0] - this.camera.position.x, origin[1] - this.camera.position.y, origin[2] - this.camera.position.z);
        if (sDist > 4.0) {
          const cx = hitPoint[0] - origin[0];
          const cy = hitPoint[1] - origin[1];
          const cz = hitPoint[2] - origin[2];
          const lenSq = cx * cx + cy * cy + cz * cz;
          if (lenSq > 0.1) {
            const t = Math.max(0, Math.min(1, ((this.camera.position.x - origin[0]) * cx + (this.camera.position.y - origin[1]) * cy + (this.camera.position.z - origin[2]) * cz) / lenSq));
            const px = origin[0] + cx * t;
            const py = origin[1] + cy * t;
            const pz = origin[2] + cz * t;
            const flybyDist = Math.hypot(px - this.camera.position.x, py - this.camera.position.y, pz - this.camera.position.z);
            if (flybyDist < 3.4 && flybyDist > 0.35) {
              this.sound.playBulletWhiz([px, py, pz]);
            }
          }
        }
      }
    }

    if (weapon !== 'arc_knife') {
      let startOrigin: [number, number, number] = origin;
      let resolvedHit: [number, number, number] = hitPoint;
      const doors = this.snapshot?.doors ?? [];
      const props = this.snapshot?.props ?? [];

      // Clamp visual hitPoint if a closed door or wall sits in front of it
      const ox = hitPoint[0] - origin[0];
      const oy = hitPoint[1] - origin[1];
      const oz = hitPoint[2] - origin[2];
      const oLen = Math.hypot(ox, oy, oz);
      if (oLen > 0.15) {
        const wallBlock = raycastWorld(
          this.aabbs,
          this.mapDef.doors,
          doors,
          origin,
          [ox / oLen, oy / oLen, oz / oLen],
          oLen - 0.05,
          props,
          this.mapDef.physicsProps
        );
        if (wallBlock) {
          resolvedHit = wallBlock.point;
        }
      }

      if (isLocal) {
        const isSniperScoped = this.zoomed && weapon === 'helios_sr';
        if (!isSniperScoped && this.viewModel.getMuzzleWorldPos(_vecA)) {
          startOrigin = [_vecA.x, _vecA.y, _vecA.z];
          this.spawnMuzzleSmoke(_vecA);
        }
        if (this.viewModel.getEjectionWorldPos(_vecB)) {
          this.spawnShellCasing(_vecB);
        }
      } else if (this.remoteRigs.get(shooterId)?.getMuzzleWorldPos(_vecA)) {
        // Only draw tracer from 3rd-person weapon muzzle if unobstructed by walls; otherwise use server eye origin
        const mx = resolvedHit[0] - _vecA.x;
        const my = resolvedHit[1] - _vecA.y;
        const mz = resolvedHit[2] - _vecA.z;
        const mLen = Math.hypot(mx, my, mz);
        const muzzleBlocked =
          mLen > 0.15 &&
          !!raycastWorld(
            this.aabbs,
            this.mapDef.doors,
            doors,
            [_vecA.x, _vecA.y, _vecA.z],
            [mx / mLen, my / mLen, mz / mLen],
            mLen - 0.05,
            props,
            this.mapDef.physicsProps
          );
        if (!muzzleBlocked) {
          startOrigin = [_vecA.x, _vecA.y, _vecA.z];
        }
      }

      this.spawnTracer(startOrigin, resolvedHit, weapon);
      this.spawnImpactSparks(resolvedHit, surface === 'player', undefined, 3.8, normal, surface);
      if (surface !== 'player') {
        this.sound.playSurfaceImpact(surface, resolvedHit);
        if (normal) {
          this.spawnBulletHole(resolvedHit, normal, surface);
        }
      }
    }
  }

  onExplosionEvent(kind: 'frag' | 'bomb', pos: [number, number, number]) {
    this.sound.playExplosion(pos, kind === 'bomb');
    for (let i = 0; i < (kind === 'bomb' ? 24 : 14); i++) {
      this.spawnImpactSparks(pos, false, '#fb923c', 7.5);
    }
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onContextRestored = () => {
    this.loadMap(this.currentMapId);
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.inMatch && !this.menuOpen) e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.inMatch || this.menuOpen) return;
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

    this.keys.add(e.code);

    if (e.code === 'Digit1') this.switchSlot(1);
    else if (e.code === 'Digit2') this.switchSlot(2);
    else if (e.code === 'Digit3') this.switchSlot(3);
    else if (e.code === 'Digit4') this.switchSlot(4);
    else if (e.code === 'KeyR') {
      this.sound.playReload();
      this.sendNet({ type: 'reload' });
    } else if (e.code === 'KeyF') {
      const doorId = this.findNearbyDoor();
      if (doorId) {
        this.sound.playUIClick();
        this.sendNet({ type: 'toggle_door', doorId });
      }
    } else if (e.code === 'Space' && this.grounded) {
      const me = this.getLocalPlayer();
      if (me && !me.alive) {
        this.spectateIdx++;
      } else if (this.snapshot?.phase !== 'buy') {
        this.vy = 6.2;
        this.grounded = false;
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.inMatch || this.menuOpen) return;
    if (document.pointerLockElement !== this.renderer.domElement) return;

    const sens = 0.0021 * this.settings.mouseSensitivity * (this.zoomed ? 0.45 : 1);
    const dyaw = e.movementX * sens;
    const dpitch = e.movementY * sens;
    this.yaw -= dyaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dpitch, -1.48, 1.48);
    this.viewModel.addLookSway(dyaw, dpitch);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.inMatch || this.menuOpen) return;
    if (document.pointerLockElement !== this.renderer.domElement) {
      if (e.target === this.renderer.domElement) {
        this.requestPointerLock();
      }
      return;
    }

    if (e.button === 0) {
      this.mouseDown = true;
      this.tryFireWeapon(true);
    } else if (e.button === 2) {
      const me = this.getLocalPlayer();
      const wId = this.getActiveWeaponId();
      if (WEAPONS[wId]?.zoomFov && !(me && me.reloadingUntil > Date.now())) {
        this.zoomed = !this.zoomed;
        this.sound.playUIClick();
      }
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseDown = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.inMatch || this.menuOpen) return;
    if (document.pointerLockElement !== this.renderer.domElement) return;
    if (Math.abs(e.deltaY) < 1) return;

    const now = performance.now();
    if (now - this.lastWheelSwitchAt < 75) return;

    const me = this.getLocalPlayer();
    if (!me || !me.alive) return;

    const slots: Array<1 | 2 | 3 | 4> = [];
    if (me.primaryWeapon) slots.push(1);
    slots.push(2);
    slots.push(3);
    if (me.utilityWeapon && me.utilityCount > 0) slots.push(4);
    if (slots.length <= 1) return;

    const curIdx = Math.max(0, slots.indexOf(this.activeSlot));
    const step = e.deltaY > 0 ? 1 : -1;
    const nextIdx = (curIdx + step + slots.length) % slots.length;
    const nextSlot = slots[nextIdx];
    if (nextSlot !== this.activeSlot) {
      this.lastWheelSwitchAt = now;
      this.switchSlot(nextSlot);
    }
  };

  private switchSlot(slot: 1 | 2 | 3 | 4) {
    const me = this.getLocalPlayer();
    if (!me) return;
    if (slot === 1 && !me.primaryWeapon) return;
    if (slot === 4 && (!me.utilityWeapon || me.utilityCount <= 0)) return;
    this.activeSlot = slot;
    this.zoomed = false;
    this.sound.playEquip();
  }

  private getLocalPlayer(): PlayerState | undefined {
    return this.snapshot?.players.find((p) => p.id === this.localPlayerId);
  }

  private getActiveWeaponId(): WeaponId {
    const me = this.getLocalPlayer();
    if (!me) return 'kestrel9';
    if (this.activeSlot === 1 && me.primaryWeapon) return me.primaryWeapon;
    if (this.activeSlot === 2) return me.secondaryWeapon;
    if (this.activeSlot === 3) return 'arc_knife';
    if (this.activeSlot === 4 && me.utilityWeapon) return me.utilityWeapon;
    return me.secondaryWeapon;
  }

  private tryFireWeapon(isInitialClick: boolean) {
    const me = this.getLocalPlayer();
    if (!me || !me.alive || !this.snapshot) return;
    if (this.snapshot.phase === 'buy' || this.snapshot.phase === 'round_end' || this.snapshot.phase === 'match_end') return;

    const wId = this.getActiveWeaponId();
    const spec = WEAPONS[wId];
    if (!spec) return;
    if (!spec.automatic && !isInitialClick) return;

    const now = performance.now();
    if (now - this.lastShotClientAt < spec.fireRateMs) return;
    if (me.reloadingUntil > Date.now()) return;

    if (spec.category === 'utility') {
      if (me.utilityCount <= 0) return;
      this.lastShotClientAt = now;
      this.camera.getWorldDirection(_dirVec);
      this.sendNet({
        type: 'throw_utility',
        weapon: wId as 'pulse_frag' | 'cryo_smoke',
        origin: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
        dir: [_dirVec.x, _dirVec.y, _dirVec.z],
      });
      this.activeSlot = me.primaryWeapon ? 1 : 2;
      return;
    }

    if (spec.category !== 'melee') {
      const mag = me.ammoInMag[wId] ?? 0;
      if (mag <= 0) {
        this.sound.playReload();
        this.sendNet({ type: 'reload' });
        return;
      }
    }

    this.lastShotClientAt = now;
    this.sound.playShot(wId);
    this.viewModel.triggerFire(spec.recoilPerShot, spec.category === 'melee');

    // Compute accurate spread + velocity inaccuracy using a perpendicular circular cone
    const speed = Math.hypot(this.vx, this.vz);
    const totalSpread =
      (this.zoomed ? (wId === 'helios_sr' ? 0.0004 : spec.baseSpread * 0.22) : spec.baseSpread) +
      (speed / 6.0) * spec.moveSpread +
      this.recoilSpread +
      (!this.grounded ? 0.035 : 0);

    this.camera.getWorldDirection(_dirVec);
    if (totalSpread > 0.0001) {
      _right.setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
      _vecA.setFromMatrixColumn(this.camera.matrixWorld, 1).normalize();
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * totalSpread;
      _dirVec.addScaledVector(_right, Math.cos(angle) * radius).addScaledVector(_vecA, Math.sin(angle) * radius);
    }
    _dirVec.normalize();

    this.sendNet({
      type: 'shoot',
      weapon: wId,
      origin: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
      dir: [_dirVec.x, _dirVec.y, _dirVec.z],
    });

    this.recoilPitch = Math.min(0.11, this.recoilPitch + spec.recoilPerShot);
    this.recoilYaw = THREE.MathUtils.clamp(
      this.recoilYaw + (Math.random() - 0.5) * spec.recoilPerShot * 0.32,
      -0.035,
      0.035
    );
    this.recoilSpread = Math.min(0.028, this.recoilSpread + spec.recoilPerShot * 0.25);
  }

  private findNearbyDoor(): string | null {
    for (const d of this.mapDef.doors) {
      if (Math.hypot(this.px - d.hingeX, this.pz - d.hingeZ) < 3.4) {
        return d.id;
      }
    }
    return null;
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number) {
    const now = performance.now();
    const wallNow = Date.now();

    if (!this.inMatch || !this.snapshot) {
      // Main menu rotating showcase camera over the 3D map
      this.previewAngle += dt * 0.14;
      const r = 38;
      this.camera.up.set(0, 1, 0);
      this.camera.position.set(Math.cos(this.previewAngle) * r, 22, Math.sin(this.previewAngle) * r);
      this.camera.lookAt(0, 2, -6);
      this.viewModel.group.visible = false;
      return;
    }

    // Automatic firing
    if (this.mouseDown && !this.menuOpen && document.pointerLockElement === this.renderer.domElement) {
      this.tryFireWeapon(false);
    }

    // Recoil, FOV zoom, landing dip & hit-flinch recovery
    this.recoilPitch *= Math.exp(-11 * dt);
    this.recoilYaw *= Math.exp(-12 * dt);
    this.recoilSpread *= Math.exp(-12 * dt);
    this.landCameraDip *= Math.exp(-12 * dt);
    this.hitPunchPitch *= Math.exp(-16 * dt);
    this.hitPunchRoll *= Math.exp(-16 * dt);
    if (Math.abs(this.hitPunchPitch) < 0.0005) this.hitPunchPitch = 0;
    if (Math.abs(this.hitPunchRoll) < 0.0005) this.hitPunchRoll = 0;

    const me = this.getLocalPlayer();
    const isReloading = !!me && me.reloadingUntil > wallNow;
    if (isReloading && this.zoomed) {
      this.zoomed = false;
    }
    const activeZoomFov = WEAPONS[this.getActiveWeaponId()]?.zoomFov;
    const targetFov = this.zoomed && activeZoomFov ? activeZoomFov : this.settings.fov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 16);
      this.camera.updateProjectionMatrix();
    }

    const doors = this.snapshot.doors;
    const props = this.snapshot.props;

    // Update map door hinges & physics props visuals
    if (this.builtMap) {
      for (const d of doors) {
        const g = this.builtMap.doors.get(d.id);
        if (g) g.rotation.y += (d.angle - g.rotation.y) * Math.min(1, dt * 16);
      }
      for (const pr of props) {
        const g = this.builtMap.physicsProps.get(pr.id);
        if (g) {
          g.position.lerp(_vecA.set(pr.x, pr.y, pr.z), Math.min(1, dt * 18));
          g.rotation.y = pr.ry;
        }
      }

      // Resonance Core bomb rendering + beeps
      const b = this.snapshot.bomb;
      if (b.status === 'dropped' || b.status === 'planted') {
        this.builtMap.bombGroup.visible = true;
        this.builtMap.bombGroup.position.set(b.x, b.y, b.z);
        if (b.status === 'planted') {
          const beepPeriod = b.plantTimeRemaining < 6 ? 240 : b.plantTimeRemaining < 15 ? 500 : 950;
          if (wallNow - this.lastBombBeepAt > beepPeriod) {
            this.lastBombBeepAt = wallNow;
            this.sound.playBombBeep([b.x, b.y + 0.3, b.z]);
          }
          this.builtMap.bombLight.intensity = wallNow - this.lastBombBeepAt < 120 ? 8 : 0.4;
        } else {
          this.builtMap.bombLight.intensity = 1.2;
        }
      } else {
        this.builtMap.bombGroup.visible = false;
      }
    }

    // Sync thrown projectiles & cryo smoke clouds
    this.syncProjectilesAndSmokes(wallNow, dt);

    // Local Player Physics OR Spectator Follow Camera
    let spectatingName: string | null = null;
    if (me && me.alive && me.team !== 'spectator') {
      const crouching = this.keys.has('ControlLeft') || this.keys.has('KeyC');
      const walkingSlow = this.keys.has('ShiftLeft');
      const wId = this.getActiveWeaponId();
      const moveMult = WEAPONS[wId]?.moveSpeedMultiplier ?? 1;

      const targetEye = crouching ? 1.12 : 1.65;
      this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 14);
      this.strafeInput = 0;

      if (this.snapshot.phase === 'buy') {
        this.vx = 0;
        this.vz = 0;
      } else if (!this.menuOpen) {
        const fwdInput = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
        const sideInput = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
        this.strafeInput = sideInput;

        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        _fwd.set(-sinY, 0, -cosY);
        _right.set(cosY, 0, -sinY);

        _vecA.set(0, 0, 0).addScaledVector(_fwd, fwdInput).addScaledVector(_right, sideInput);
        if (_vecA.lengthSq() > 0) _vecA.normalize();

        const maxSpeed = (crouching ? 3.1 : walkingSlow ? 3.6 : 6.1) * moveMult;
        const accel = this.grounded ? 14 : 4.5;
        const targetVx = _vecA.x * maxSpeed;
        const targetVz = _vecA.z * maxSpeed;

        this.vx += (targetVx - this.vx) * Math.min(1, accel * dt);
        this.vz += (targetVz - this.vz) * Math.min(1, accel * dt);

        // Gravity & ground height
        this.vy -= 18.5 * dt;
        let nextX = this.px + this.vx * dt;
        let nextZ = this.pz + this.vz * dt;
        let nextY = this.py + this.vy * dt;

        // Bump physics props on body contact
        for (let i = 0; i < props.length; i++) {
          const pr = props[i];
          const def = this.mapDef.physicsProps[i];
          if (!def) continue;
          const dx = pr.x - nextX;
          const dz = pr.z - nextZ;
          const dist = Math.hypot(dx, dz);
          if (dist < def.radius + 0.48 && dist > 0.01) {
            this.sendNet({
              type: 'bump_prop',
              propId: pr.id,
              impulse: [(dx / dist) * 2.5, 0, (dz / dist) * 2.5],
            });
          }
        }

        const resolved = resolveCircleAABBs(
          nextX,
          this.py,
          nextZ,
          0.42,
          crouching ? 1.1 : 1.75,
          this.aabbs,
          this.mapDef.doors,
          doors,
          props,
          this.mapDef.physicsProps
        );
        nextX = Math.max(this.mapDef.bounds.minX + 1, Math.min(this.mapDef.bounds.maxX - 1, resolved.x));
        nextZ = Math.max(this.mapDef.bounds.minZ + 1, Math.min(this.mapDef.bounds.maxZ - 1, resolved.z));

        const groundY = getGroundHeightAt(this.mapDef, this.aabbs, nextX, nextZ, this.py);
        if (nextY <= groundY) {
          if (!this.grounded && this.vy < -2.8) {
            const impact = Math.abs(this.vy);
            this.landCameraDip = -Math.min(0.11, impact * 0.012);
            this.viewModel.triggerLand(impact);
            this.sound.playFootstep(getSurfaceAt(this.mapDef, nextX, nextZ), false);
          }
          nextY = groundY;
          this.vy = 0;
          this.grounded = true;
        } else {
          this.grounded = false;
        }

        const stepDist = Math.hypot(nextX - this.px, nextZ - this.pz);
        this.px = nextX;
        this.py = nextY;
        this.pz = nextZ;

        if (this.grounded && stepDist > 0.005 && !walkingSlow) {
          this.footstepDist += stepDist;
          if (this.footstepDist >= (crouching ? 1.85 : 2.15)) {
            this.footstepDist = 0;
            this.sound.playFootstep(getSurfaceAt(this.mapDef, this.px, this.pz), crouching);
          }
        }
      }

      const speed = Math.hypot(this.vx, this.vz);
      if (this.grounded && speed > 0.45) {
        this.headBobPhase += dt * (5.2 + speed * 0.95);
      }
      const headBobY = this.grounded && speed > 0.45 ? Math.sin(this.headBobPhase * 2) * Math.min(0.022, speed * 0.0034) : 0;
      const targetStrafeTilt = -this.strafeInput * (this.grounded ? 0.012 : 0.006);
      this.strafeTilt += (targetStrafeTilt - this.strafeTilt) * Math.min(1, dt * 10);
      if (Math.abs(this.strafeTilt) < 0.0003 && this.strafeInput === 0) this.strafeTilt = 0;

      // Camera & Viewmodel update
      this.camera.up.set(0, 1, 0);
      this.camera.position.set(this.px, this.py + this.eyeHeight + this.landCameraDip + headBobY, this.pz);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(
        THREE.MathUtils.clamp(this.pitch + this.recoilPitch + this.hitPunchPitch, -1.5, 1.5),
        this.yaw + this.recoilYaw,
        this.hitPunchRoll + this.strafeTilt
      );

      this.viewModel.setWeapon(wId);
      this.viewModel.update(dt, speed, this.grounded, me.reloadingUntil > wallNow, this.zoomed, this.strafeInput);

      // Send 45Hz local player position updates so stepping behind cover syncs immediately
      if (now - this.lastNetSendAt > 22) {
        this.lastNetSendAt = now;
        const holdingE = this.keys.has('KeyE');
        this.sendNet({
          type: 'input',
          x: this.px,
          y: this.py,
          z: this.pz,
          vx: this.vx,
          vy: this.vy,
          vz: this.vz,
          yaw: this.yaw,
          pitch: this.pitch,
          crouching,
          grounded: this.grounded,
          activeSlot: this.activeSlot,
          planting: holdingE && me.hasBomb && this.snapshot.phase === 'live',
          defusing: holdingE && me.team === 'vanguard' && this.snapshot.phase === 'planted',
        });
      }
    } else {
      // Spectator mode (third-person follow alive operator)
      this.viewModel.group.visible = false;
      const aliveTargets = this.snapshot.players.filter((p) => p.alive && p.team !== 'spectator');
      if (aliveTargets.length > 0) {
        const target = aliveTargets[this.spectateIdx % aliveTargets.length];
        spectatingName = target.name;
        const backX = Math.sin(target.yaw) * 3.4;
        const backZ = Math.cos(target.yaw) * 3.4;
        this.camera.up.set(0, 1, 0);
        _vecA.set(target.x + backX, target.y + 2.35, target.z + backZ);
        this.camera.position.lerp(_vecA, Math.min(1, dt * 8));
        this.camera.lookAt(target.x, target.y + 1.45, target.z);
      }
    }

    // Update Web Audio 3D listener + indoor acoustic check
    this.camera.getWorldDirection(_vecB);
    this.sound.setListenerTransform(
      this.camera.position,
      _vecB,
      _up,
      isIndoorAt(this.mapDef, this.camera.position.x, this.camera.position.z)
    );

    // Sync Remote Players (Skeletal Soldier.glb rigs)
    this.syncRemotePlayers(dt);

    // Update Tracers & Impact Sparks
    this.updateFX(wallNow, dt);

    // Throttled HUD state callback (~25 Hz)
    if (now - this.lastHudAt > 40) {
      this.lastHudAt = now;
      const wId = this.getActiveWeaponId();
      const spec = WEAPONS[wId];
      const speed = Math.hypot(this.vx, this.vz);
      const canPlant =
        !!me?.alive &&
        !!me.hasBomb &&
        this.snapshot.phase === 'live' &&
        (Math.hypot(this.px - this.mapDef.sites.A.x, this.pz - this.mapDef.sites.A.z) <= this.mapDef.sites.A.radius ||
          Math.hypot(this.px - this.mapDef.sites.B.x, this.pz - this.mapDef.sites.B.z) <= this.mapDef.sites.B.radius);
      const canDefuse =
        !!me?.alive &&
        me.team === 'vanguard' &&
        this.snapshot.phase === 'planted' &&
        Math.hypot(this.px - this.snapshot.bomb.x, this.pz - this.snapshot.bomb.z) < 2.6;

      this.onHud({
        pointerLocked: document.pointerLockElement === this.renderer.domElement,
        spread: (spec?.baseSpread ?? 0.01) + (speed / 6) * (spec?.moveSpread ?? 0.02) + this.recoilSpread,
        zoomed: this.zoomed,
        activeSlot: this.activeSlot,
        nearbyDoorId: me?.alive ? this.findNearbyDoor() : null,
        canPlant,
        canDefuse,
        spectatingName,
        hitMarkerUntil: this.hitMarkerUntil,
        hitMarkerHeadshot: this.hitMarkerHeadshot,
        damageFlashUntil: this.damageFlashUntil,
        damageAngleRad: this.damageAngleRad,
        zoneName: this.getZoneName(this.camera.position.x, this.camera.position.z),
      });
    }
  }

  private getZoneName(x: number, z: number): string {
    for (const zDef of this.mapDef.zones) {
      if (x >= zDef.minX && x <= zDef.maxX && z >= zDef.minZ && z <= zDef.maxZ) return zDef.name;
    }
    return this.mapDef.name;
  }

  private syncRemotePlayers(dt: number) {
    if (!this.snapshot) return;
    const seen = new Set<string>();

    for (const p of this.snapshot.players) {
      if (p.id === this.localPlayerId && p.alive) continue;
      if (p.team === 'spectator') continue;
      seen.add(p.id);

      let rig = this.remoteRigs.get(p.id);
      if (!rig) {
        const modelKey = selectCharacterModelKey(p.id, p.team);
        const charGltf = this.assets.getCharacterGLTF(modelKey);
        rig = new CharacterRig(charGltf, p.team, modelKey, this.assets);
        this.scene.add(rig.root);
        this.remoteRigs.set(p.id, rig);
      }

      const wId: WeaponId =
        p.activeSlot === 1 && p.primaryWeapon ? p.primaryWeapon : p.activeSlot === 3 ? 'arc_knife' : p.secondaryWeapon;
      rig.setWeapon(wId);
      const speed = Math.hypot(p.vx, p.vz);
      rig.update(dt, p.x, p.y, p.z, p.yaw, p.pitch, speed, p.crouching, p.alive);
    }

    for (const [id, rig] of this.remoteRigs.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(rig.root);
        rig.dispose();
        this.remoteRigs.delete(id);
      }
    }
  }

  private clearRemoteRigs() {
    for (const rig of this.remoteRigs.values()) {
      this.scene.remove(rig.root);
      rig.dispose();
    }
    this.remoteRigs.clear();
  }

  private syncProjectilesAndSmokes(now: number, dt: number) {
    if (!this.snapshot) return;

    const projIds = new Set<string>();
    for (const pr of this.snapshot.projectiles) {
      projIds.add(pr.id);
      let m = this.projectileMeshes.get(pr.id);
      if (!m) {
        const downloaded = this.assets.cloneWeapon(pr.kind === 'frag' ? 'pulse_frag' : 'cryo_smoke');
        if (downloaded) {
          downloaded.scale.setScalar(1.45);
          m = downloaded;
        } else {
          m = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10),
            new THREE.MeshStandardMaterial({
              color: pr.kind === 'frag' ? '#f59e0b' : '#22d3ee',
              emissive: pr.kind === 'frag' ? '#f59e0b' : '#22d3ee',
              emissiveIntensity: 1.2,
            })
          );
        }
        this.scene.add(m);
        this.projectileMeshes.set(pr.id, m);
      }
      m.position.lerp(_vecA.set(pr.x, pr.y, pr.z), Math.min(1, dt * 20));
      m.rotation.x += dt * 9;
      m.rotation.z += dt * 6;
    }
    for (const [id, m] of this.projectileMeshes.entries()) {
      if (!projIds.has(id)) {
        this.scene.remove(m);
        this.projectileMeshes.delete(id);
      }
    }

    const smokeIds = new Set<string>();
    for (const s of this.snapshot.smokes) {
      smokeIds.add(s.id);
      let g = this.smokeMeshes.get(s.id);
      if (!g) {
        g = new THREE.Group();
        const smokeMat = new THREE.MeshStandardMaterial({
          color: '#cbd5e1',
          roughness: 1,
          metalness: 0,
          transparent: true,
          opacity: 0.88,
        });
        for (let i = 0; i < 6; i++) {
          const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(s.radius * (0.55 + (i % 3) * 0.14), 1), smokeMat);
          puff.position.set(
            Math.cos(i * 1.1) * 1.4,
            1.2 + (i % 3) * 0.9,
            Math.sin(i * 1.1) * 1.4
          );
          g.add(puff);
        }
        g.position.set(s.x, s.y, s.z);
        this.scene.add(g);
        this.smokeMeshes.set(s.id, g);
      }
      const remaining = Math.max(0, (s.expiresAt - now) / 14000);
      g.rotation.y += dt * 0.15;
      g.scale.setScalar(remaining < 0.15 ? remaining / 0.15 : 1);
    }
    for (const [id, g] of this.smokeMeshes.entries()) {
      if (!smokeIds.has(id)) {
        this.scene.remove(g);
        this.smokeMeshes.delete(id);
      }
    }
  }

  private spawnTracer(origin: [number, number, number], end: [number, number, number], weapon?: WeaponId) {
    const start = new THREE.Vector3(origin[0], origin[1], origin[2]);
    const target = new THREE.Vector3(end[0], end[1], end[2]);
    const dir = target.clone().sub(start);
    const totalDist = dir.length();
    if (totalDist < 0.25) return;
    dir.divideScalar(totalDist);

    const group = new THREE.Group();

    // Real sculpted 3D FMJ copper-jacketed ogive bullet projectile
    const bulletMat = new THREE.MeshStandardMaterial({
      color: weapon === 'helios_sr' ? '#eab308' : '#d98a4e',
      metalness: 0.92,
      roughness: 0.2,
      emissive: weapon === 'helios_sr' ? '#38bdf8' : '#ff8c2a',
      emissiveIntensity: 0.6,
    });
    const bulletHead = new THREE.Mesh(_tracerBulletGeo, bulletMat);
    if (weapon === 'helios_sr') bulletHead.scale.set(1.25, 1.25, 1.35);

    const coreMat = new THREE.MeshBasicMaterial({
      color: weapon === 'helios_sr' ? '#bae6fd' : '#fff3b0',
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wakeMat = new THREE.MeshBasicMaterial({
      color: weapon === 'helios_sr' ? '#38bdf8' : '#fbbf24',
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(_tracerCoreGeo, coreMat);
    const wakeMesh = new THREE.Mesh(_tracerWakeGeo, wakeMat);
    group.add(bulletHead, coreMesh, wakeMesh);
    group.position.copy(start).addScaledVector(dir, Math.min(totalDist * 0.35, 0.65));
    group.lookAt(target);
    this.scene.add(group);

    this.tracers.push({
      group,
      dir,
      distRemaining: Math.max(0, totalDist - 0.65),
      speed: weapon === 'helios_sr' ? 210 : weapon === 'aegis47' ? 155 : weapon === 'viper45' ? 130 : 115,
      expiresAt: Date.now() + 340,
    });
  }

  private spawnShellCasing(pos: THREE.Vector3) {
    const mat = new THREE.MeshStandardMaterial({ color: '#e6b84c', roughness: 0.22, metalness: 0.94 });
    const mesh = new THREE.Mesh(_shellGeo, mat);
    mesh.scale.setScalar(1.35);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const ejectSpeed = 2.4 + Math.random() * 0.9;
    this.shells.push({
      mesh,
      vel: new THREE.Vector3(
        rightX * ejectSpeed + this.vx * 0.35 + (Math.random() - 0.5) * 0.4,
        1.7 + Math.random() * 0.7,
        rightZ * ejectSpeed + this.vz * 0.35 + (Math.random() - 0.5) * 0.4
      ),
      rotVel: new THREE.Vector3(Math.random() * 18, Math.random() * 18, Math.random() * 18),
      expiresAt: Date.now() + 1250,
    });
  }

  private spawnMuzzleSmoke(pos: THREE.Vector3) {
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.26, depthWrite: false });
      const mesh = new THREE.Mesh(_dustGeo, mat);
      mesh.position.copy(pos);
      mesh.scale.setScalar(0.55 + Math.random() * 0.35);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.55 + Math.random() * 0.35, (Math.random() - 0.5) * 0.4),
        gravity: -0.25,
        expiresAt: Date.now() + 280,
      });
    }
  }

  private spawnBulletHole(
    point: [number, number, number],
    normal: [number, number, number],
    surface: SurfaceMaterial
  ) {
    if (this.bulletHoles.length >= 64) {
      const oldest = this.bulletHoles.shift()!;
      this.scene.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
    const decalKind: 'concrete' | 'wood' | 'metal' =
      surface === 'wood' ? 'wood' : surface === 'metal' ? 'metal' : 'concrete';
    const mat = new THREE.MeshBasicMaterial({
      map: _holeTextures[decalKind],
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const mesh = new THREE.Mesh(_holeGeo, mat);
    _normVec.set(normal[0], normal[1], normal[2]);
    mesh.position.set(point[0] + normal[0] * 0.015, point[1] + normal[1] * 0.015, point[2] + normal[2] * 0.015);
    mesh.lookAt(point[0] + normal[0], point[1] + normal[1], point[2] + normal[2]);
    mesh.rotation.z = Math.random() * Math.PI * 2;
    this.scene.add(mesh);
    this.bulletHoles.push({ mesh, expiresAt: Date.now() + 18000 });
  }

  private clearBulletHoles() {
    for (const h of this.bulletHoles) {
      this.scene.remove(h.mesh);
      (h.mesh.material as THREE.Material).dispose();
    }
    this.bulletHoles = [];
  }

  private spawnImpactSparks(
    point: [number, number, number],
    isPlayer: boolean,
    customColor?: string,
    speedMult = 3.4,
    normal?: [number, number, number],
    surface?: SurfaceMaterial | 'player'
  ) {
    const sparkCount = isPlayer ? 6 : 5;
    const col = customColor ?? (isPlayer ? '#dc2626' : surface === 'metal' ? '#fef08a' : '#f59e0b');
    const nx = normal?.[0] ?? 0;
    const ny = normal?.[1] ?? 0.4;
    const nz = normal?.[2] ?? 0;

    for (let i = 0; i < sparkCount; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(_sparkGeo, mat);
      mesh.position.set(point[0], point[1], point[2]);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          nx * speedMult * 0.75 + (Math.random() - 0.5) * speedMult,
          ny * speedMult * 0.65 + Math.random() * speedMult * 0.55 + 0.35,
          nz * speedMult * 0.75 + (Math.random() - 0.5) * speedMult
        ),
        gravity: 11.5,
        expiresAt: Date.now() + 290,
      });
    }

    if (!isPlayer && !customColor) {
      const dustCol = surface === 'sandstone' ? '#d6c7a9' : surface === 'wood' ? '#9a7b56' : '#94a3b8';
      for (let i = 0; i < 3; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: dustCol, transparent: true, opacity: 0.48, depthWrite: false });
        const mesh = new THREE.Mesh(_dustGeo, mat);
        mesh.position.set(
          point[0] + nx * 0.06 + (Math.random() - 0.5) * 0.08,
          point[1] + ny * 0.06 + 0.04,
          point[2] + nz * 0.06 + (Math.random() - 0.5) * 0.08
        );
        mesh.scale.setScalar(0.8 + Math.random() * 0.7);
        this.scene.add(mesh);
        this.particles.push({
          mesh,
          vel: new THREE.Vector3(
            nx * 1.1 + (Math.random() - 0.5) * 0.85,
            ny * 0.8 + 0.75 + Math.random() * 0.65,
            nz * 1.1 + (Math.random() - 0.5) * 0.85
          ),
          gravity: -0.35,
          expiresAt: Date.now() + 380,
        });
      }
    }
  }

  private updateFX(now: number, dt: number) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      const step = Math.min(tr.distRemaining, tr.speed * dt);
      tr.group.position.addScaledVector(tr.dir, step);
      tr.distRemaining -= step;
      if (tr.distRemaining <= 0.05 || now >= tr.expiresAt) {
        this.scene.remove(tr.group);
        for (const child of tr.group.children) {
          ((child as THREE.Mesh).material as THREE.Material).dispose();
        }
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.vel.y -= 13.5 * dt;
      sh.mesh.position.addScaledVector(sh.vel, dt);
      sh.mesh.rotation.x += sh.rotVel.x * dt;
      sh.mesh.rotation.y += sh.rotVel.y * dt;
      sh.mesh.rotation.z += sh.rotVel.z * dt;
      if (sh.mesh.position.y <= 0.02 && sh.vel.y < 0) {
        sh.mesh.position.y = 0.02;
        sh.vel.y = Math.abs(sh.vel.y) * 0.38;
        sh.vel.x *= 0.65;
        sh.vel.z *= 0.65;
      }
      if (now >= sh.expiresAt) {
        this.scene.remove(sh.mesh);
        (sh.mesh.material as THREE.Material).dispose();
        this.shells.splice(i, 1);
      }
    }

    for (let i = this.bulletHoles.length - 1; i >= 0; i--) {
      if (now >= this.bulletHoles[i].expiresAt) {
        this.scene.remove(this.bulletHoles[i].mesh);
        (this.bulletHoles[i].mesh.material as THREE.Material).dispose();
        this.bulletHoles.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (now >= p.expiresAt) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.clearRemoteRigs();
    this.builtMap?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
