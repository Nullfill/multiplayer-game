import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { WeaponId } from '../../shared/types';
import type { AssetLoader } from './AssetLoader';

export function buildWeaponMesh(weaponId: WeaponId, assets?: AssetLoader): THREE.Group {
  const downloaded = assets?.cloneWeapon(weaponId);
  if (downloaded) {
    return downloaded;
  }
  return buildFallbackWeaponMesh(weaponId);
}

function buildFallbackWeaponMesh(weaponId: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const gunmetal = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.88 });
  const brushedSteel = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.24, metalness: 0.94 });
  const darkPolymer = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.68, metalness: 0.16 });
  const matteOlive = new THREE.MeshStandardMaterial({ color: '#2b332c', roughness: 0.62, metalness: 0.22 });
  const barrelSteel = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.22, metalness: 0.92 });
  const accentAmber = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    emissive: '#f59e0b',
    emissiveIntensity: 0.85,
  });
  const accentCyan = new THREE.MeshStandardMaterial({
    color: '#06b6d4',
    emissive: '#06b6d4',
    emissiveIntensity: 0.95,
  });

  if (weaponId === 'kestrel9') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, 0.23), brushedSteel);
    slide.position.set(0, 0.04, -0.025);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.026, 0.19), darkPolymer);
    frame.position.set(0, 0.012, -0.01);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.115, 0.046), darkPolymer);
    grip.position.set(0, -0.048, 0.056);
    grip.rotation.x = 0.24;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.065, 10), barrelSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, -0.148);
    g.add(slide, frame, grip, barrel);
  } else if (weaponId === 'viper45') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.34), gunmetal);
    receiver.position.set(0, 0.02, -0.04);
    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.15, 14), matteOlive);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.022, -0.32);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.175, 0.034), brushedSteel);
    mag.position.set(0, -0.095, -0.09);
    mag.rotation.x = -0.16;
    g.add(receiver, suppressor, mag);
  } else if (weaponId === 'aegis47') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.076, 0.42), gunmetal);
    receiver.position.set(0, 0.018, -0.055);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.062, 0.28), matteOlive);
    handguard.position.set(0, 0.022, -0.37);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.25, 12), barrelSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.026, -0.58);
    g.add(receiver, handguard, barrel);
  } else if (weaponId === 'helios_sr') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.078, 0.58), matteOlive);
    chassis.position.set(0, 0.01, -0.06);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.018, 0.56, 12), barrelSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, -0.58);
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.3, 14), gunmetal);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.088, -0.09);
    g.add(chassis, barrel, scopeTube);
  } else if (weaponId === 'arc_knife') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.13, 10), darkPolymer);
    handle.rotation.x = Math.PI / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.036, 0.23), brushedSteel);
    blade.position.set(0, 0.006, -0.165);
    g.add(handle, blade);
  } else {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.13, 14),
      weaponId === 'pulse_frag' ? gunmetal : barrelSteel
    );
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, 0.025, 14),
      weaponId === 'pulse_frag' ? accentAmber : accentCyan
    );
    g.add(body, band);
  }
  return g;
}

const MUZZLE_OFFSETS: Record<WeaponId, [number, number, number]> = {
  kestrel9: [0.152, -0.130, -0.47],
  viper45: [0.152, -0.138, -0.80],
  aegis47: [0.146, -0.115, -1.04],
  helios_sr: [0.152, -0.145, -1.13],
  arc_knife: [0.155, -0.20, -0.58],
  pulse_frag: [0.145, -0.19, -0.35],
  cryo_smoke: [0.145, -0.19, -0.35],
};

const EJECTION_OFFSETS: Record<WeaponId, [number, number, number]> = {
  kestrel9: [0.185, -0.135, -0.28],
  viper45: [0.188, -0.155, -0.32],
  aegis47: [0.19, -0.105, -0.44],
  helios_sr: [0.19, -0.15, -0.33],
  arc_knife: [0.18, -0.20, -0.34],
  pulse_frag: [0.18, -0.20, -0.34],
  cryo_smoke: [0.18, -0.20, -0.34],
};

// Camera-space viewmodel shift when ADS (aligns each weapon's 3D optic reticle directly to screen center 0,0)
const ADS_OFFSETS: Partial<Record<WeaponId, [number, number, number]>> = {
  kestrel9: [-0.152, 0.0961, 0.055],
  viper45: [-0.152, 0.0352, 0.075],
  aegis47: [-0.1459, 0.0433, 0.095],
};

// Placement of non-AKM 3D weapon models inside FpsRig viewmodel space (trigger & grip aligned inside sculpted right hand)
interface HandWeaponPlacement {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: number;
}

const FPS_HAND_PLACEMENTS: Partial<Record<WeaponId, HandWeaponPlacement>> = {
  kestrel9: { pos: [0.152, -0.204, -0.250], rot: [0, 0, 0], scale: 1.05 },
  viper45: { pos: [0.152, -0.215, -0.265], rot: [0, 0, 0], scale: 1.0 },
  helios_sr: { pos: [0.152, -0.205, -0.290], rot: [0, 0, 0], scale: 1.0 },
  arc_knife: { pos: [0.155, -0.235, -0.255], rot: [0.18, 0.06, -0.22], scale: 1.0 },
  pulse_frag: { pos: [0.145, -0.215, -0.245], rot: [0.15, 0.25, 0.1], scale: 0.95 },
  cryo_smoke: { pos: [0.145, -0.215, -0.245], rot: [0.15, 0.25, 0.1], scale: 0.95 },
};

function findNode(root: THREE.Object3D, ...names: string[]): THREE.Object3D | null {
  for (const name of names) {
    const exact = root.getObjectByName(name);
    if (exact) return exact;
    const sanitized = root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
    if (sanitized) return sanitized;
  }
  return null;
}

// Left-arm skeletal Euler offsets (in degrees) applied on top of Armature|Idle rest quaternions
interface LeftArmPoseDeg {
  upper: [number, number, number];
  lower: [number, number, number];
  hand: [number, number, number];
}

const LEFT_ARM_POSES: Record<WeaponId, LeftArmPoseDeg> = {
  aegis47: { upper: [0, 0, 0], lower: [0, 0, 0], hand: [0, 0, 0] },
  helios_sr: { upper: [-30, -20, 5], lower: [20, 0, -10], hand: [0, 0, 0] },
  viper45: { upper: [0, -20, 25], lower: [-30, 0, -20], hand: [0, 0, 0] },
  kestrel9: { upper: [30, 30, -10], lower: [-50, 0, -30], hand: [-20, 40, -30] },
  arc_knife: { upper: [30, 40, 60], lower: [-50, 0, -10], hand: [0, 0, 0] },
  pulse_frag: { upper: [30, 40, 60], lower: [-50, 0, -10], hand: [0, 0, 0] },
  cryo_smoke: { upper: [30, 40, 60], lower: [-50, 0, -10], hand: [0, 0, 0] },
};

const DEG2RAD = Math.PI / 180;
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpMatA = new THREE.Matrix4();
const _tmpMatB = new THREE.Matrix4();
const _tmpVec = new THREE.Vector3();
const _tmpScale = new THREE.Vector3();

export class ViewModelRig {
  readonly group = new THREE.Group();
  private fallbackAnchor = new THREE.Group();
  private fallbackMesh: THREE.Group | null = null;

  // Sculpted rigged human FPS arms + weapon attachments (FpsRig.glb)
  private fpsRigRoot: THREE.Group | null = null;
  private akmMeshNode: THREE.Object3D | null = null;
  private fpsScopeNode: THREE.Group | null = null;
  private fpsWeaponMount: THREE.Group | null = null;
  private handRightBone: THREE.Object3D | null = null;
  private handRightIdleInvMat = new THREE.Matrix4();
  private upperArmLeftBone: THREE.Object3D | null = null;
  private lowerArmLeftBone: THREE.Object3D | null = null;
  private handLeftBone: THREE.Object3D | null = null;
  private restUpperLeftQuat = new THREE.Quaternion();
  private restLowerLeftQuat = new THREE.Quaternion();
  private restHandLeftQuat = new THREE.Quaternion();

  private fpsMixer: THREE.AnimationMixer | null = null;
  private fpsIdleAction: THREE.AnimationAction | null = null;
  private fpsShootAction: THREE.AnimationAction | null = null;
  private fpsReloadAction: THREE.AnimationAction | null = null;
  private wasReloading = false;

  private currentMountedWeapon: THREE.Group | null = null;
  private pistolSlideNode: THREE.Object3D | null = null;
  private pistolSlideRestX = 0;
  private boltNode: THREE.Object3D | null = null;
  private boltRestX = 0;

  private assets: AssetLoader | null = null;
  private currentWeaponId: WeaponId | null = null;
  private muzzleLight = new THREE.PointLight('#ffaa44', 0, 8, 2);
  private muzzleFlashGroup = new THREE.Group();

  private adsBlend = 0;
  private recoilOffset = 0;
  private recoilRot = 0;
  private slideKick = 0;
  private reloadDip = 0;
  private drawDip = 0;
  private landDip = 0;
  private swayYaw = 0;
  private swayPitch = 0;
  private strafeCant = 0;
  private bobTime = 0;
  private flashTimer = 0;

  // Smoothed bone offset angles for left hand transitions
  private curUpperDeg: [number, number, number] = [0, 0, 0];
  private curLowerDeg: [number, number, number] = [0, 0, 0];
  private curHandDeg: [number, number, number] = [0, 0, 0];

  constructor() {
    // Lightweight fallback weapon-only anchor until preload finishes
    this.fallbackAnchor.position.set(0.16, -0.15, -0.36);
    this.group.add(this.fallbackAnchor);

    // Multi-fin starburst muzzle flash
    const flashMat = new THREE.MeshBasicMaterial({
      color: '#ffdf8e',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const finGeo = new THREE.PlaneGeometry(0.18, 0.055);
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(finGeo, flashMat);
      fin.rotation.z = (i * Math.PI) / 3;
      this.muzzleFlashGroup.add(fin);
    }
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95 })
    );
    this.muzzleFlashGroup.add(core);
    this.muzzleFlashGroup.position.set(0.146, -0.115, -1.04);
    this.muzzleFlashGroup.visible = false;
    this.muzzleLight.position.set(0.146, -0.09, -1.04);
    this.group.add(this.muzzleFlashGroup, this.muzzleLight);
  }

  attachAssets(assets: AssetLoader) {
    this.assets = assets;

    // Initialize FpsRig.glb sculpted human arms + rigged hands for ALL weapons
    const fpsGltf = assets.getFpsRigGLTF();
    if (fpsGltf && !this.fpsRigRoot) {
      const clone = SkeletonUtils.clone(fpsGltf.scene) as THREE.Group;
      clone.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.frustumCulled = false;
          obj.castShadow = false;
          obj.receiveShadow = true;
        }
      });
      clone.scale.set(0.08, 0.08, 0.08);
      clone.rotation.set(0, Math.PI / 2, 0);
      clone.position.set(0.01, -0.21, -0.46);

      this.akmMeshNode = findNode(clone, 'AKM_model');
      this.handRightBone = findNode(clone, 'Hand.R.001', 'HandR001');
      this.upperArmLeftBone = findNode(clone, 'UpperArm.L', 'UpperArmL');
      this.lowerArmLeftBone = findNode(clone, 'LowerArm.L', 'LowerArmL');
      this.handLeftBone = findNode(clone, 'Hand.L', 'HandL');
      const rootBone = findNode(clone, 'Root');

      this.fpsMixer = new THREE.AnimationMixer(clone);
      const idleClip = THREE.AnimationClip.findByName(fpsGltf.animations, 'Armature|Idle');
      const shootClip = THREE.AnimationClip.findByName(fpsGltf.animations, 'Armature|Shoot');
      const reloadClip = THREE.AnimationClip.findByName(fpsGltf.animations, 'Armature|Reload');

      if (idleClip) {
        this.fpsIdleAction = this.fpsMixer.clipAction(idleClip);
        this.fpsIdleAction.play();
      }
      if (shootClip) {
        this.fpsShootAction = this.fpsMixer.clipAction(shootClip);
        this.fpsShootAction.setLoop(THREE.LoopOnce, 1);
        this.fpsShootAction.clampWhenFinished = false;
      }
      if (reloadClip) {
        this.fpsReloadAction = this.fpsMixer.clipAction(reloadClip);
        this.fpsReloadAction.setLoop(THREE.LoopOnce, 1);
        this.fpsReloadAction.clampWhenFinished = false;
      }

      // Evaluate Idle t=0 pose once to capture exact bone rest quaternions & world matrices
      this.fpsMixer.update(0);
      clone.updateMatrixWorld(true);
      if (this.upperArmLeftBone) this.restUpperLeftQuat.copy(this.upperArmLeftBone.quaternion);
      if (this.lowerArmLeftBone) this.restLowerLeftQuat.copy(this.lowerArmLeftBone.quaternion);
      if (this.handLeftBone) this.restHandLeftQuat.copy(this.handLeftBone.quaternion);

      // Attach ACOG optical sight directly onto AKM Root bone so it moves with AKM animations
      if (rootBone) {
        const acog = assets.cloneOptic('acog');
        if (acog) {
          _tmpQuat.setFromEuler(_tmpEuler.set(0, Math.PI / 2, 0));
          _tmpMatA.compose(
            _tmpVec.set(0.1459, -0.061, -0.44),
            _tmpQuat,
            _tmpScale.setScalar(0.095)
          );
          _tmpMatB.copy(rootBone.matrixWorld).invert().multiply(_tmpMatA);
          _tmpMatB.decompose(acog.position, acog.quaternion, acog.scale);
          rootBone.add(acog);
          this.fpsScopeNode = acog;
        }
      }

      // Create right-hand attachment container for non-AKM weapons (pistol, SMG, sniper, knife, grenades)
      if (this.handRightBone) {
        this.handRightIdleInvMat.copy(this.handRightBone.matrixWorld).invert();
        this.fpsWeaponMount = new THREE.Group();
        this.handRightBone.add(this.fpsWeaponMount);
      }

      this.fpsRigRoot = clone;
      this.fallbackAnchor.visible = false;
      this.group.add(clone);
    }

    // Force rebuild of currently equipped weapon using the newly loaded 3D assets
    if (this.currentWeaponId) {
      const id = this.currentWeaponId;
      this.currentWeaponId = null;
      this.setWeapon(id);
    }
  }

  setWeapon(weaponId: WeaponId) {
    if (this.currentWeaponId === weaponId) return;
    this.currentWeaponId = weaponId;
    this.drawDip = -0.18;
    this.pistolSlideNode = null;
    this.boltNode = null;

    if (this.fpsRigRoot) {
      this.fallbackAnchor.visible = false;
      this.fpsRigRoot.visible = true;

      if (this.currentMountedWeapon && this.fpsWeaponMount) {
        this.fpsWeaponMount.remove(this.currentMountedWeapon);
        this.currentMountedWeapon = null;
      }

      if (weaponId === 'aegis47') {
        if (this.akmMeshNode) this.akmMeshNode.visible = true;
        if (this.fpsScopeNode) this.fpsScopeNode.visible = true;
      } else {
        if (this.akmMeshNode) this.akmMeshNode.visible = false;
        if (this.fpsScopeNode) this.fpsScopeNode.visible = false;

        if (this.fpsWeaponMount) {
          const weaponMesh = buildWeaponMesh(weaponId, this.assets ?? undefined);
          weaponMesh.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) {
              o.frustumCulled = false;
              o.castShadow = false;
            }
          });

          const placement = FPS_HAND_PLACEMENTS[weaponId] ?? {
            pos: [0.146, -0.155, -0.32],
            rot: [0, 0, 0],
            scale: 1.0,
          };
          _tmpQuat.setFromEuler(_tmpEuler.set(placement.rot[0], placement.rot[1], placement.rot[2]));
          _tmpMatA.compose(
            _tmpVec.set(placement.pos[0], placement.pos[1], placement.pos[2]),
            _tmpQuat,
            _tmpScale.setScalar(placement.scale)
          );
          _tmpMatB.copy(this.handRightIdleInvMat).multiply(_tmpMatA);
          _tmpMatB.decompose(weaponMesh.position, weaponMesh.quaternion, weaponMesh.scale);

          this.fpsWeaponMount.add(weaponMesh);
          this.currentMountedWeapon = weaponMesh;

          if (weaponId === 'kestrel9') {
            this.pistolSlideNode = weaponMesh.getObjectByName('service_pistol_slide_a') ?? null;
            this.pistolSlideRestX = this.pistolSlideNode?.position.x ?? 0;
          } else if (weaponId === 'helios_sr') {
            this.boltNode = weaponMesh.getObjectByName('bolt_action_rifle_7_62_bolt_a') ?? null;
            this.boltRestX = this.boltNode?.position.x ?? 0;
          }
        }
      }

      if (this.fpsIdleAction) {
        this.fpsShootAction?.stop();
        this.fpsReloadAction?.stop();
        this.fpsIdleAction.reset().play();
      }
    } else {
      // Fallback only before preload completes
      this.fallbackAnchor.visible = true;
      if (this.fallbackMesh) {
        this.fallbackAnchor.remove(this.fallbackMesh);
      }
      this.fallbackMesh = buildWeaponMesh(weaponId, this.assets ?? undefined);
      this.fallbackAnchor.add(this.fallbackMesh);
    }

    const tip = MUZZLE_OFFSETS[weaponId] ?? MUZZLE_OFFSETS.aegis47;
    this.muzzleFlashGroup.position.set(tip[0], tip[1], tip[2]);
    this.muzzleLight.position.set(tip[0], tip[1] + 0.03, tip[2]);
  }

  triggerFire(recoilAmount: number, isMelee: boolean) {
    this.recoilOffset = Math.min(0.11, this.recoilOffset + recoilAmount * 1.45);
    this.recoilRot = Math.min(0.18, this.recoilRot + recoilAmount * 2.0);
    this.slideKick = 1.0;

    if (this.fpsRigRoot && this.fpsShootAction && this.fpsIdleAction) {
      this.fpsShootAction.reset().setEffectiveTimeScale(1.45).play();
      this.fpsShootAction.crossFadeFrom(this.fpsIdleAction, 0.03, false);
    }

    if (!isMelee) {
      this.flashTimer = 0.042;
      this.muzzleFlashGroup.visible = true;
      this.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
      const s = 0.78 + Math.random() * 0.45;
      this.muzzleFlashGroup.scale.setScalar(s);
      this.muzzleLight.intensity = 7.5;
    }
  }

  triggerLand(impactSpeed: number) {
    this.landDip = Math.max(-0.075, -Math.min(0.075, impactSpeed * 0.008));
  }

  addLookSway(deltaYaw: number, deltaPitch: number) {
    this.swayYaw = THREE.MathUtils.clamp(this.swayYaw - deltaYaw * 0.65, -0.06, 0.06);
    this.swayPitch = THREE.MathUtils.clamp(this.swayPitch - deltaPitch * 0.55, -0.045, 0.045);
  }

  getMuzzleWorldPos(out: THREE.Vector3): boolean {
    if (!this.group.parent) return false;
    const tip = MUZZLE_OFFSETS[this.currentWeaponId ?? 'aegis47'];
    out.set(tip[0], tip[1], tip[2]);
    this.group.updateMatrixWorld(true);
    out.applyMatrix4(this.group.matrixWorld);
    return true;
  }

  getEjectionWorldPos(out: THREE.Vector3): boolean {
    if (!this.group.parent) return false;
    const port = EJECTION_OFFSETS[this.currentWeaponId ?? 'aegis47'];
    out.set(port[0], port[1], port[2]);
    this.group.updateMatrixWorld(true);
    out.applyMatrix4(this.group.matrixWorld);
    return true;
  }

  update(
    dt: number,
    speed: number,
    grounded: boolean,
    reloading: boolean,
    zoomed: boolean,
    strafeInput = 0
  ) {
    const wId = this.currentWeaponId ?? 'kestrel9';
    const isSniperScope = zoomed && wId === 'helios_sr';
    const isOpticalAds = zoomed && !isSniperScope && !!ADS_OFFSETS[wId];

    // Hide 3D viewmodel only when using Helios-SR full telescopic scope overlay
    this.group.visible = !isSniperScope;

    const targetAds = isOpticalAds ? 1 : 0;
    this.adsBlend += (targetAds - this.adsBlend) * Math.min(1, dt * 14);

    if (this.fpsRigRoot && this.fpsMixer) {
      if (reloading && !this.wasReloading && this.fpsReloadAction && this.fpsIdleAction) {
        this.fpsReloadAction.reset().play();
        this.fpsReloadAction.crossFadeFrom(this.fpsIdleAction, 0.1, false);
      } else if (
        this.fpsShootAction &&
        this.fpsIdleAction &&
        !this.fpsShootAction.isRunning() &&
        !this.fpsReloadAction?.isRunning() &&
        !this.fpsIdleAction.isRunning()
      ) {
        this.fpsIdleAction.reset().fadeIn(0.12).play();
      }
      this.fpsMixer.update(dt);

      // Pose sculpted human left arm cleanly from rest quaternions (never cumulative!)
      const isReloadAnimRunning = this.fpsReloadAction?.isRunning() ?? false;
      const targetPose =
        wId === 'aegis47' && isReloadAnimRunning
          ? LEFT_ARM_POSES.aegis47
          : LEFT_ARM_POSES[wId] ?? LEFT_ARM_POSES.kestrel9;

      const blendK = Math.min(1, dt * 14);
      for (let i = 0; i < 3; i++) {
        this.curUpperDeg[i] += (targetPose.upper[i] - this.curUpperDeg[i]) * blendK;
        this.curLowerDeg[i] += (targetPose.lower[i] - this.curLowerDeg[i]) * blendK;
        this.curHandDeg[i] += (targetPose.hand[i] - this.curHandDeg[i]) * blendK;
      }

      if (!(wId === 'aegis47' && isReloadAnimRunning)) {
        if (this.upperArmLeftBone) {
          _tmpEuler.set(this.curUpperDeg[0] * DEG2RAD, this.curUpperDeg[1] * DEG2RAD, this.curUpperDeg[2] * DEG2RAD);
          _tmpQuat.setFromEuler(_tmpEuler);
          this.upperArmLeftBone.quaternion.copy(this.restUpperLeftQuat).multiply(_tmpQuat);
        }
        if (this.lowerArmLeftBone) {
          _tmpEuler.set(this.curLowerDeg[0] * DEG2RAD, this.curLowerDeg[1] * DEG2RAD, this.curLowerDeg[2] * DEG2RAD);
          _tmpQuat.setFromEuler(_tmpEuler);
          this.lowerArmLeftBone.quaternion.copy(this.restLowerLeftQuat).multiply(_tmpQuat);
        }
        if (this.handLeftBone) {
          _tmpEuler.set(this.curHandDeg[0] * DEG2RAD, this.curHandDeg[1] * DEG2RAD, this.curHandDeg[2] * DEG2RAD);
          _tmpQuat.setFromEuler(_tmpEuler);
          this.handLeftBone.quaternion.copy(this.restHandLeftQuat).multiply(_tmpQuat);
        }
      }
    }
    this.wasReloading = reloading;

    // Pistol slide & rifle bolt mechanical cycle
    this.slideKick *= Math.exp(-24 * dt);
    if (this.pistolSlideNode) {
      this.pistolSlideNode.position.x = this.pistolSlideRestX - this.slideKick * 0.036;
    }
    if (this.boltNode) {
      this.boltNode.position.x = this.boltRestX - this.slideKick * 0.045;
    }

    // Smooth decay of recoil, equip draw, landing dip, look sway, and strafe cant
    this.recoilOffset *= Math.exp(-18 * dt);
    this.recoilRot *= Math.exp(-15 * dt);
    this.drawDip *= Math.exp(-11 * dt);
    this.landDip *= Math.exp(-12 * dt);
    this.swayYaw *= Math.exp(-12 * dt);
    this.swayPitch *= Math.exp(-12 * dt);
    const targetCant = -strafeInput * 0.038 * (1 - 0.8 * this.adsBlend);
    this.strafeCant += (targetCant - this.strafeCant) * Math.min(1, dt * 10);

    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.muzzleFlashGroup.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    const targetDip = reloading && !this.fpsRigRoot ? -0.24 : 0;
    this.reloadDip += (targetDip - this.reloadDip) * Math.min(1, dt * 10);

    if (grounded && speed > 0.35) {
      this.bobTime += dt * (4.8 + speed * 0.92);
    } else {
      this.bobTime += dt * 1.4;
    }

    const adsDamp = 1 - 0.96 * this.adsBlend;
    const bobAmp = (grounded && speed > 0.35 ? Math.min(0.015, speed * 0.0024) : 0.0018) * adsDamp;
    const bobX = Math.cos(this.bobTime) * bobAmp;
    const bobY = Math.abs(Math.sin(this.bobTime)) * bobAmp * 1.15;

    const adsOff = ADS_OFFSETS[wId];
    const adsX = adsOff ? adsOff[0] * this.adsBlend : 0;
    const adsY = adsOff ? adsOff[1] * this.adsBlend : 0;
    const adsZ = adsOff ? adsOff[2] * this.adsBlend : 0;

    this.group.position.set(
      adsX + bobX + this.swayYaw * 0.45 * adsDamp,
      adsY + bobY + this.reloadDip + this.drawDip + this.landDip + this.swayPitch * 0.45 * adsDamp,
      adsZ + this.recoilOffset * (1 - 0.35 * this.adsBlend)
    );
    this.group.rotation.set(
      this.recoilRot * (1 - 0.45 * this.adsBlend) +
        (reloading && !this.fpsRigRoot ? -0.35 : 0) +
        this.drawDip * 1.2 +
        this.swayPitch * adsDamp,
      this.swayYaw * adsDamp,
      this.strafeCant - this.swayYaw * 0.5 * adsDamp
    );
  }
}
