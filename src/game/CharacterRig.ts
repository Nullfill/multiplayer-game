import * as THREE from 'three';
import { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { TeamId, WeaponId } from '../../shared/types';
import type { AssetLoader, CharacterModelKey } from './AssetLoader';
import { buildWeaponMesh } from './WeaponModels';

const _tmpPos = new THREE.Vector3();

function findRigNode(root: THREE.Object3D, name: string): THREE.Object3D | null {
  return root.getObjectByName(name) ?? root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name)) ?? null;
}

const QUATERNIUS_GUN_NODES = [
  'AK',
  'Pistol',
  'SMG',
  'Sniper',
  'Knife_1',
  'Knife_2',
  'Revolver',
  'Revolver_Small',
  'RocketLauncher',
  'ShortCannon',
  'Shotgun',
  'GrenadeLauncher',
];

export function selectCharacterModelKey(playerId: string, team: TeamId): CharacterModelKey {
  let hash = 0;
  for (let i = 0; i < playerId.length; i++) {
    hash = (hash * 31 + playerId.charCodeAt(i)) >>> 0;
  }
  const slot = hash % 3;
  if (team === 'vanguard') {
    if (slot === 0) return 'soldier_ct';
    if (slot === 1) return 'soldier';
    return 'hazmat';
  }
  if (slot === 0) return 'soldier_t';
  if (slot === 1) return 'hazmat';
  return 'soldier';
}

export class CharacterRig {
  readonly root = new THREE.Group();
  private model: THREE.Object3D;
  private modelKey: CharacterModelKey;
  private isQuaternius: boolean;
  private assets: AssetLoader | null;

  private mixer: THREE.AnimationMixer | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private runAction: THREE.AnimationAction | null = null;
  private duckAction: THREE.AnimationAction | null = null;

  private spineBone: THREE.Object3D | null = null;
  private handBone: THREE.Object3D | null = null;
  private quaterniusGuns = new Map<string, THREE.Object3D>();
  private activeQuaterniusGun: THREE.Object3D | null = null;

  private attachedWeapon: THREE.Group | null = null;
  private attachedWeaponId: WeaponId | null = null;
  private muzzleFlashMesh: THREE.Mesh | null = null;
  private muzzleFlashTimer = 0;
  private currentClip: 'idle' | 'walk' | 'run' | 'duck' = 'idle';
  private wasVisible = false;

  constructor(
    gltf: GLTF | null,
    team: TeamId,
    modelKey: CharacterModelKey = 'soldier',
    assets: AssetLoader | null = null
  ) {
    this.modelKey = modelKey;
    this.isQuaternius = modelKey !== 'soldier';
    this.assets = assets;

    const primaryColor = team === 'syndicate' ? '#b45309' : '#1d4ed8';
    const visorColor = team === 'syndicate' ? '#f59e0b' : '#22d3ee';

    if (gltf) {
      this.model = SkeletonUtils.clone(gltf.scene);
      this.model.scale.setScalar(1.0);
      this.model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const origMat = mesh.material as THREE.MeshStandardMaterial;
          if (origMat) {
            const cloned = origMat.clone();
            const mName = origMat.name.toLowerCase();
            if (mName.includes('visor')) {
              cloned.color.set(visorColor);
              cloned.emissive.set(visorColor);
              cloned.emissiveIntensity = 0.85;
            } else if (modelKey === 'hazmat') {
              if (mName.includes('hazmat_main')) {
                cloned.color.set(team === 'syndicate' ? '#8b5e2b' : '#2f4b6e');
                cloned.roughness = 0.65;
              }
            } else if (modelKey === 'soldier') {
              cloned.color.lerp(new THREE.Color(primaryColor), 0.18);
            } else if (modelKey === 'soldier_ct' && mName.includes('character_main')) {
              cloned.color.lerp(new THREE.Color('#2563eb'), 0.22);
            } else if (modelKey === 'soldier_t' && mName.includes('enemy_red')) {
              cloned.color.lerp(new THREE.Color('#d97706'), 0.28);
            }
            mesh.material = cloned;
          }
        }
      });

      if (this.isQuaternius) {
        // Quaternius models face +Z -> rotate PI around Y so they face -Z forward
        this.model.rotation.set(0, Math.PI, 0);
        this.spineBone = findRigNode(this.model, 'Torso');
        this.handBone = findRigNode(this.model, 'LowerArm.R');

        for (const gunName of QUATERNIUS_GUN_NODES) {
          const node = this.model.getObjectByName(gunName);
          if (node) {
            node.visible = false;
            this.quaterniusGuns.set(gunName, node);
          }
        }

        this.mixer = new THREE.AnimationMixer(this.model);
        const clips = gltf.animations;
        const idleClip =
          THREE.AnimationClip.findByName(clips, 'Idle_Shoot') ??
          THREE.AnimationClip.findByName(clips, 'Idle');
        const walkClip =
          THREE.AnimationClip.findByName(clips, 'Walk_Shoot') ??
          THREE.AnimationClip.findByName(clips, 'Walk');
        const runClip =
          THREE.AnimationClip.findByName(clips, 'Run_Shoot') ??
          THREE.AnimationClip.findByName(clips, 'Run_Gun') ??
          THREE.AnimationClip.findByName(clips, 'Run');
        const duckClip = THREE.AnimationClip.findByName(clips, 'Duck');

        if (idleClip) {
          this.idleAction = this.mixer.clipAction(idleClip);
          this.idleAction.play();
        }
        if (walkClip) this.walkAction = this.mixer.clipAction(walkClip);
        if (runClip) this.runAction = this.mixer.clipAction(runClip);
        if (duckClip) this.duckAction = this.mixer.clipAction(duckClip);
      } else {
        // Soldier.glb already faces -Z by default
        this.model.rotation.set(0, 0, 0);
        this.spineBone = findRigNode(this.model, 'mixamorig:Spine1');
        this.handBone = findRigNode(this.model, 'mixamorig:RightHand');

        this.mixer = new THREE.AnimationMixer(this.model);
        const clips = gltf.animations;
        const idleClip = THREE.AnimationClip.findByName(clips, 'Idle');
        const walkClip = THREE.AnimationClip.findByName(clips, 'Walk');
        const runClip = THREE.AnimationClip.findByName(clips, 'Run');

        if (idleClip) {
          this.idleAction = this.mixer.clipAction(idleClip);
          this.idleAction.play();
        }
        if (walkClip) this.walkAction = this.mixer.clipAction(walkClip);
        if (runClip) this.runAction = this.mixer.clipAction(runClip);
      }
    } else {
      this.model = buildFallbackOperator(primaryColor, visorColor);
      this.model.rotation.set(0, 0, 0);
    }

    this.root.rotation.order = 'YXZ';
    this.root.add(this.model);
  }

  setWeapon(weaponId: WeaponId) {
    if (this.attachedWeaponId === weaponId) return;
    this.attachedWeaponId = weaponId;

    if (this.attachedWeapon && this.handBone) {
      this.handBone.remove(this.attachedWeapon);
      this.attachedWeapon = null;
    }
    if (this.activeQuaterniusGun) {
      this.activeQuaterniusGun.visible = false;
      if (this.muzzleFlashMesh && this.muzzleFlashMesh.parent === this.activeQuaterniusGun) {
        this.activeQuaterniusGun.remove(this.muzzleFlashMesh);
      }
      this.activeQuaterniusGun = null;
    }
    this.muzzleFlashMesh = null;

    if (this.isQuaternius && this.quaterniusGuns.size > 0) {
      const preferred: Record<WeaponId, string[]> = {
        kestrel9: ['Pistol', 'Revolver'],
        viper45: ['SMG', 'Shotgun', 'AK'],
        aegis47: ['AK', 'Shotgun'],
        helios_sr: ['Sniper', 'AK'],
        arc_knife: ['Knife_1', 'Knife_2'],
        pulse_frag: ['Pistol'],
        cryo_smoke: ['Pistol'],
      };
      let chosen: THREE.Object3D | undefined;
      for (const name of preferred[weaponId] ?? ['AK']) {
        const candidate = this.quaterniusGuns.get(name);
        if (candidate) {
          chosen = candidate;
          break;
        }
      }
      if (chosen) {
        chosen.visible = true;
        this.activeQuaterniusGun = chosen;
        if (weaponId !== 'arc_knife' && weaponId !== 'pulse_frag' && weaponId !== 'cryo_smoke') {
          const flash = createThirdPersonFlash();
          flash.position.set(0, 0.25, -1.2);
          chosen.add(flash);
          this.muzzleFlashMesh = flash;
        }
        return;
      }
    }

    if (!this.handBone) return;
    const mesh = buildWeaponMesh(weaponId, this.assets ?? undefined);
    mesh.scale.setScalar(1.2);
    mesh.position.set(0.02, 0.03, 0.06);
    mesh.rotation.set(Math.PI - 0.25, 0, 0);

    if (weaponId !== 'arc_knife' && weaponId !== 'pulse_frag' && weaponId !== 'cryo_smoke') {
      const flash = createThirdPersonFlash();
      flash.position.set(0, 0.03, weaponId === 'kestrel9' ? -0.24 : weaponId === 'helios_sr' ? -0.92 : -0.74);
      mesh.add(flash);
      this.muzzleFlashMesh = flash;
    }

    this.handBone.add(mesh);
    this.attachedWeapon = mesh;
  }

  triggerMuzzleFlash() {
    if (!this.muzzleFlashMesh) return;
    this.muzzleFlashTimer = 0.055;
    this.muzzleFlashMesh.visible = true;
    this.muzzleFlashMesh.scale.setScalar(0.85 + Math.random() * 0.55);
  }

  getMuzzleWorldPos(out: THREE.Vector3): boolean {
    if (this.muzzleFlashMesh && this.root.visible) {
      this.root.updateMatrixWorld(true);
      this.muzzleFlashMesh.getWorldPosition(out);
      return true;
    }
    if (this.root.visible) {
      out.set(this.root.position.x, this.root.position.y + 1.38, this.root.position.z);
      return true;
    }
    return false;
  }

  update(
    dt: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    speed: number,
    crouching: boolean,
    alive: boolean
  ) {
    this.root.visible = alive;
    if (!alive) {
      this.wasVisible = false;
      return;
    }

    if (!this.wasVisible) {
      this.root.position.set(x, y, z);
      this.wasVisible = true;
    } else {
      this.root.position.lerp(_tmpPos.set(x, y, z), Math.min(1, dt * 28));
    }
    this.root.rotation.set(0, yaw, 0);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0 && this.muzzleFlashMesh) {
        this.muzzleFlashMesh.visible = false;
      }
    }

    // Smooth crouch posture (native Duck clip for Quaternius, Y scale fallback for Mixamo Soldier)
    if (!this.duckAction) {
      const targetScaleY = crouching ? 0.72 : 1.0;
      this.model.scale.y += (targetScaleY - this.model.scale.y) * Math.min(1, dt * 14);
    }

    // Upper-body aim pitch
    if (this.spineBone) {
      this.spineBone.rotation.x = THREE.MathUtils.clamp(-pitch * 0.38, -0.45, 0.45);
    }

    // Smooth animation crossfading & footstep speed sync
    if (this.mixer) {
      let nextClip: 'idle' | 'walk' | 'run' | 'duck' = 'idle';
      if (crouching && this.duckAction && speed < 1.2) nextClip = 'duck';
      else if (speed > 4.9) nextClip = 'run';
      else if (speed > 0.35) nextClip = 'walk';

      if (this.walkAction && nextClip === 'walk') {
        this.walkAction.timeScale = Math.max(0.7, Math.min(1.85, speed / 2.6));
      }
      if (this.runAction && nextClip === 'run') {
        this.runAction.timeScale = Math.max(0.85, Math.min(1.3, speed / 5.5));
      }

      if (nextClip !== this.currentClip) {
        const getAct = (c: 'idle' | 'walk' | 'run' | 'duck') =>
          c === 'idle'
            ? this.idleAction
            : c === 'walk'
            ? this.walkAction
            : c === 'run'
            ? this.runAction
            : this.duckAction;

        const prevAction = getAct(this.currentClip);
        const nextAction = getAct(nextClip) ?? this.idleAction;

        if (nextAction) {
          nextAction.reset().fadeIn(0.16).play();
          if (prevAction && prevAction !== nextAction) {
            prevAction.fadeOut(0.16);
          }
        }
        this.currentClip = nextClip;
      }

      this.mixer.update(dt);
    }
  }

  dispose() {
    this.mixer?.stopAllAction();
  }
}

function createThirdPersonFlash(): THREE.Mesh {
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshBasicMaterial({
      color: '#ffd97d',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  flash.visible = false;
  return flash;
}

function buildFallbackOperator(armorColor: string, visorColor: string): THREE.Group {
  const g = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({ color: armorColor, roughness: 0.65, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.8, metalness: 0.1 });
  const visorMat = new THREE.MeshStandardMaterial({ color: visorColor, emissive: visorColor, emissiveIntensity: 0.7 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, 0.26), darkMat);
  legs.position.y = 0.425;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.30), armorMat);
  torso.position.y = 1.15;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.26), armorMat);
  head.position.y = 1.62;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.08, 0.05), visorMat);
  visor.position.set(0, 1.64, 0.12);
  g.add(legs, torso, head, visor);
  return g;
}
