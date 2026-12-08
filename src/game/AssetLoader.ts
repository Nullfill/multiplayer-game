import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WeaponId } from '../../shared/types';

export interface PBRTextureSet {
  map: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
}

export type CharacterModelKey = 'soldier' | 'soldier_ct' | 'soldier_t' | 'hazmat';
export type OpticKind = 'holo' | 'acog' | 'reflex';

const OPTIC_PATHS: Record<OpticKind, string> = {
  holo: '/assets/models/weapons/optics/scope_holo.glb',
  acog: '/assets/models/weapons/optics/scope_acog.glb',
  reflex: '/assets/models/weapons/optics/scope_reflex.glb',
};

const TEXTURE_PATHS: Record<string, string> = {
  asphalt: '/assets/textures/asphalt_02',
  concrete: '/assets/textures/brushed_concrete',
  cracked_concrete: '/assets/textures/cracked_concrete_wall',
  brick: '/assets/textures/brick_4',
  corrugated: '/assets/textures/corrugated_iron_02',
  sandstone: '/assets/textures/large_sandstone_blocks',
  grass: '/assets/textures/aerial_grass_rock',
  metal: '/assets/textures/metal_plate',
  wood: '/assets/textures/oak_wood_planks',
  fabric: '/assets/textures/fabric_pattern_07',
  leather: '/assets/textures/brown_leather',
};

const MODEL_PATHS: Record<string, string> = {
  wooden_military_crate: '/assets/models/wooden_military_crate/wooden_military_crate_1k.gltf',
  old_military_crate: '/assets/models/old_military_crate/old_military_crate_1k.gltf',
  concrete_road_barrier: '/assets/models/concrete_road_barrier/concrete_road_barrier_1k.gltf',
  ammo_box: '/assets/models/ammo_box/ammo_box_1k.gltf',
  Barrel_01: '/assets/models/Barrel_01/Barrel_01_1k.gltf',
  Barrel_02: '/assets/models/Barrel_02/Barrel_02_1k.gltf',
  utility_box_01: '/assets/models/utility_box_01/utility_box_01_1k.gltf',
  street_lamp_01: '/assets/models/street_lamp_01/street_lamp_01_1k.gltf',
  small_lpg_tank: '/assets/models/small_lpg_tank/small_lpg_tank_1k.gltf',
  stone_01: '/assets/models/stone_01/stone_01_1k.gltf',
  wooden_ladder: '/assets/models/wooden_ladder/wooden_ladder_1k.gltf',
  worn_metal_rack: '/assets/models/worn_metal_rack/worn_metal_rack_1k.gltf',
};

const CHARACTER_PATHS: Record<CharacterModelKey, string> = {
  soldier: '/assets/models/Soldier.glb',
  soldier_ct: '/assets/models/characters/soldier_ct.glb',
  soldier_t: '/assets/models/characters/soldier_t.glb',
  hazmat: '/assets/models/characters/hazmat.glb',
};

const WEAPON_PATHS: Record<WeaponId, string> = {
  kestrel9: '/assets/models/weapons/service_pistol/service_pistol_1k.gltf',
  viper45: '/assets/models/weapons/mp5.glb',
  aegis47: '/assets/models/weapons/ak47.glb',
  helios_sr: '/assets/models/weapons/bolt_action_rifle_7_62/bolt_action_rifle_7_62_1k.gltf',
  arc_knife: '/assets/models/weapons/machete/machete_1k.gltf',
  pulse_frag: '/assets/models/weapons/hegrenade.glb',
  cryo_smoke: '/assets/models/weapons/smokegrenade.glb',
};

export class AssetLoader {
  private gltfLoader = new GLTFLoader();
  private texLoader = new THREE.TextureLoader();
  private rgbeLoader = new RGBELoader();

  private models = new Map<string, THREE.Group>();
  private characters = new Map<CharacterModelKey, GLTF>();
  private weaponTemplates = new Map<WeaponId, THREE.Group>();
  private opticTemplates = new Map<OpticKind, THREE.Group>();
  private fpsRigGltf: GLTF | null = null;
  private bulletTemplates = new Map<'pistol' | 'rifle', THREE.Object3D>();
  private textures = new Map<string, PBRTextureSet>();
  private hdris = new Map<string, THREE.Texture>();
  private maxAnisotropy = 4;

  init(renderer: THREE.WebGLRenderer) {
    this.maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }

  async preloadAll(onProgress?: (pct: number, label: string) => void): Promise<void> {
    const modelKeys = Object.keys(MODEL_PATHS);
    const texKeys = Object.keys(TEXTURE_PATHS);
    const charKeys = Object.keys(CHARACTER_PATHS) as CharacterModelKey[];
    const opticKeys = Object.keys(OPTIC_PATHS) as OpticKind[];
    const weaponKeys = Object.keys(WEAPON_PATHS) as WeaponId[];
    const total = charKeys.length + 1 + opticKeys.length + weaponKeys.length + modelKeys.length + texKeys.length;
    let done = 0;

    const tick = (label: string) => {
      done++;
      onProgress?.(Math.min(100, Math.round((done / total) * 100)), label);
    };

    // Load PBR textures first so weapons/arms can immediately use fabric, leather, wood, and metal maps
    await Promise.all(
      texKeys.map(async (k) => {
        await this.loadTextureSet(k).catch(() => null);
        tick(`PBR: ${k}`);
      })
    );

    // Load all 4 rigged operator models
    await Promise.all(
      charKeys.map(async (k) => {
        await this.loadCharacter(k).catch(() => null);
        tick(`Operator: ${k}`);
      })
    );

    // Load 3D optical sights before weapons so weapons can mount them immediately
    await Promise.all(
      opticKeys.map(async (o) => {
        await this.loadOptic(o).catch(() => null);
        tick(`Optic: ${o}`);
      })
    );

    // Load animated FPS hands + AKM rig + all 3D weapon GLTF/GLB assets
    await this.loadFpsRig().catch(() => null);
    tick('FPS Rig');

    await Promise.all(
      weaponKeys.map(async (w) => {
        await this.loadWeapon(w).catch(() => null);
        tick(`Weapon: ${w}`);
      })
    );

    // Load Poly Haven 3D environment props
    await Promise.all(
      modelKeys.map(async (k) => {
        await this.loadModel(k).catch(() => null);
        tick(`3D Prop: ${k}`);
      })
    );
  }

  private async loadCharacter(key: CharacterModelKey): Promise<GLTF | null> {
    if (this.characters.has(key)) return this.characters.get(key)!;
    const url = CHARACTER_PATHS[key];
    return new Promise((resolve) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const m = obj as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
              const mat = m.material as THREE.MeshStandardMaterial;
              if (mat && mat.map) {
                mat.map.colorSpace = THREE.SRGBColorSpace;
                mat.map.anisotropy = this.maxAnisotropy;
              }
            }
          });
          this.characters.set(key, gltf);
          resolve(gltf);
        },
        undefined,
        () => resolve(null)
      );
    });
  }

  getCharacterGLTF(key: CharacterModelKey): GLTF | null {
    return this.characters.get(key) ?? this.characters.get('soldier') ?? null;
  }

  getSoldierGLTF(): GLTF | null {
    return this.getCharacterGLTF('soldier');
  }

  private async loadFpsRig(): Promise<GLTF | null> {
    if (this.fpsRigGltf) return this.fpsRigGltf;
    return new Promise((resolve) => {
      this.gltfLoader.load(
        '/assets/models/weapons/FpsRig.glb',
        (gltf) => {
          const fabricSet = this.textures.get('fabric');
          const leatherSet = this.textures.get('leather');
          const woodSet = this.textures.get('wood');
          const metalSet = this.textures.get('metal');

          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = false;
              mesh.receiveShadow = true;
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const mat of mats) {
                const std = mat as THREE.MeshStandardMaterial;
                if (!std || !std.isMeshStandardMaterial) continue;
                const n = std.name.toLowerCase();
                std.envMapIntensity = 1.15;
                if (n.includes('shirt') && fabricSet) {
                  std.map = fabricSet.map;
                  std.normalMap = fabricSet.normalMap ?? null;
                  std.roughnessMap = fabricSet.roughnessMap ?? null;
                  std.roughness = 0.88;
                  std.metalness = 0.04;
                  std.color.set('#364336');
                } else if (n.includes('glove') && leatherSet) {
                  std.normalMap = leatherSet.normalMap ?? null;
                  std.roughnessMap = leatherSet.roughnessMap ?? null;
                  std.roughness = 0.62;
                  std.metalness = 0.08;
                  std.color.set('#1f242d');
                } else if (n.includes('skin')) {
                  std.color.set('#c99372');
                  std.metalness = 0.02;
                  std.roughness = 0.62;
                } else if (n.includes('wood') && woodSet) {
                  std.map = woodSet.map;
                  std.normalMap = woodSet.normalMap ?? null;
                  std.roughnessMap = woodSet.roughnessMap ?? null;
                  std.color.set('#b87449');
                  std.metalness = 0.05;
                  std.roughness = 0.65;
                } else if (n.includes('metal') && metalSet) {
                  std.normalMap = metalSet.normalMap ?? null;
                  std.roughnessMap = metalSet.roughnessMap ?? null;
                  std.metalness = 0.86;
                  std.roughness = 0.34;
                } else if (n.includes('bullet')) {
                  std.metalness = 0.92;
                  std.roughness = 0.22;
                }
                std.needsUpdate = true;
              }
            }
          });
          this.fpsRigGltf = gltf;
          resolve(gltf);
        },
        undefined,
        () => resolve(null)
      );
    });
  }

  getFpsRigGLTF(): GLTF | null {
    return this.fpsRigGltf;
  }

  private async loadOptic(kind: OpticKind): Promise<THREE.Group | null> {
    if (this.opticTemplates.has(kind)) return this.opticTemplates.get(kind)!;
    const url = OPTIC_PATHS[kind];
    const metalSet = this.textures.get('metal');

    return new Promise((resolve) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          const root = gltf.scene;
          root.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = false;
              mesh.receiveShadow = true;
              const name = mesh.name.toLowerCase();
              if (name.includes('glass')) {
                mesh.material = new THREE.MeshPhysicalMaterial({
                  color: kind === 'holo' ? '#a7f3d0' : '#93c5fd',
                  transparent: true,
                  opacity: 0.22,
                  roughness: 0.05,
                  metalness: 0.1,
                  depthWrite: false,
                  side: THREE.DoubleSide,
                });
                mesh.renderOrder = 2;
              } else {
                mesh.material = new THREE.MeshStandardMaterial({
                  color: name.includes('dark') ? '#242b35' : '#12161d',
                  normalMap: metalSet?.normalMap ?? null,
                  roughnessMap: metalSet?.roughnessMap ?? null,
                  metalness: 0.78,
                  roughness: 0.36,
                });
              }
            }
          });

          // Illuminated optical reticle emitter inside lens center (y ≈ 0.20)
          const reticleColor = kind === 'holo' ? '#22d3ee' : kind === 'acog' ? '#f59e0b' : '#ef4444';
          const reticleMat = new THREE.MeshBasicMaterial({
            color: reticleColor,
            transparent: true,
            opacity: 0.95,
            depthTest: true,
          });
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), reticleMat);
          dot.position.set(0, 0.20, 0);
          dot.renderOrder = 3;
          root.add(dot);

          if (kind === 'holo') {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.0055, 6, 20), reticleMat);
            ring.rotation.y = Math.PI / 2;
            ring.position.set(0, 0.20, 0);
            ring.renderOrder = 3;
            root.add(ring);
          } else if (kind === 'acog') {
            const stadiaH = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.005, 0.12), reticleMat);
            stadiaH.position.set(0, 0.20, 0);
            const stadiaV = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.08, 0.005), reticleMat);
            stadiaV.position.set(0, 0.16, 0);
            root.add(stadiaH, stadiaV);
          }

          this.opticTemplates.set(kind, root);
          resolve(root);
        },
        undefined,
        () => resolve(null)
      );
    });
  }

  cloneOptic(kind: OpticKind): THREE.Group | null {
    const src = this.opticTemplates.get(kind);
    return src ? src.clone(true) : null;
  }

  private async loadWeapon(weaponId: WeaponId): Promise<THREE.Group | null> {
    if (this.weaponTemplates.has(weaponId)) return this.weaponTemplates.get(weaponId)!;
    const url = WEAPON_PATHS[weaponId];
    return new Promise((resolve) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          const normalized = this.normalizeWeaponScene(weaponId, gltf.scene);
          this.weaponTemplates.set(weaponId, normalized);
          resolve(normalized);
        },
        undefined,
        () => resolve(null)
      );
    });
  }

  private normalizeWeaponScene(weaponId: WeaponId, rawScene: THREE.Group): THREE.Group {
    const out = new THREE.Group();
    const metalSet = this.textures.get('metal');
    const woodSet = this.textures.get('wood');

    rawScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          const std = mat as THREE.MeshStandardMaterial;
          if (!std) continue;
          std.envMapIntensity = 1.25;
          if (std.map) {
            std.map.colorSpace = THREE.SRGBColorSpace;
            std.map.anisotropy = this.maxAnisotropy;
          }
          // Apply Poly Haven PBR normal/roughness maps to non-textured weapon meshes
          if (!std.normalMap && metalSet) {
            const mName = std.name.toLowerCase();
            if (mName.includes('wood') && woodSet) {
              std.map = woodSet.map;
              std.normalMap = woodSet.normalMap ?? null;
              std.roughnessMap = woodSet.roughnessMap ?? null;
              std.metalness = 0.05;
              std.roughness = 0.68;
            } else if (mName.includes('gunmetal') || mName.includes('metal') || mName.includes('chrome') || mName.includes('steel') || mName.includes('blade')) {
              std.normalMap = metalSet.normalMap ?? null;
              std.roughnessMap = metalSet.roughnessMap ?? null;
              std.metalness = mName.includes('chrome') ? 0.94 : 0.85;
              std.roughness = mName.includes('chrome') ? 0.22 : 0.34;
            }
          }
          std.needsUpdate = true;
        }
      }
    });

    if (weaponId === 'kestrel9') {
      // Poly Haven service_pistol_1k.gltf contains _a and _b variants + loose bullet/mags.
      // Extract the real 9mm bullet prefab, and keep only pistol_a + slide_a + hammer_a + trigger_a.
      const bulletObj = rawScene.getObjectByName('service_pistol_bullet');
      if (bulletObj) {
        const b = bulletObj.clone(true);
        b.position.set(0, 0, 0);
        this.bulletTemplates.set('pistol', b);
      }

      const keep = new Set([
        'service_pistol_pistol_a',
        'service_pistol_slide_a',
        'service_pistol_hammer_a',
        'service_pistol_trigger_a',
      ]);
      const inner = new THREE.Group();
      for (const child of [...rawScene.children]) {
        if (keep.has(child.name)) {
          inner.add(child);
        }
      }
      // Barrel points along +X -> rotate +PI/2 around Y so barrel points along -Z forward
      const reflexOptic = this.cloneOptic('reflex');
      const slideNode = inner.getObjectByName('service_pistol_slide_a');
      if (reflexOptic && slideNode) {
        reflexOptic.position.set(-0.025, 0.0172, 0);
        reflexOptic.scale.setScalar(0.036);
        slideNode.add(reflexOptic);
      }

      inner.rotation.y = Math.PI / 2;
      inner.scale.setScalar(1.38);
      inner.position.set(0, -0.015, 0.03);
      out.add(inner);
    } else if (weaponId === 'helios_sr') {
      // Poly Haven bolt_action_rifle_7_62_1k.gltf: extract 7.62x54mm round prefab
      const bulletObj = rawScene.getObjectByName('bolt_action_rifle_7_62_bullet_54mm');
      if (bulletObj) {
        const b = bulletObj.clone(true);
        b.position.set(0, 0, 0);
        bulletObj.visible = false;
        this.bulletTemplates.set('rifle', b);
      }
      const inner = new THREE.Group();
      inner.add(rawScene);
      inner.rotation.y = Math.PI / 2;
      inner.scale.setScalar(0.95);
      // Trigger raw x=0.275 rotates to -0.261 Z; shift +0.26 Z so trigger/wrist sit near local origin
      inner.position.set(0, -0.02, 0.26);
      out.add(inner);
    } else if (weaponId === 'arc_knife') {
      // Poly Haven machete_1k.gltf: blade extends along +Y -> rotate -PI/2 around X only so blade points -Z forward
      const inner = new THREE.Group();
      inner.add(rawScene);
      inner.rotation.order = 'YXZ';
      inner.rotation.set(-Math.PI / 2, 0, 0);
      inner.scale.setScalar(0.58);
      inner.position.set(0, 0, -0.06);
      out.add(inner);
    } else if (weaponId === 'viper45') {
      // mp5.glb already points along -Z; mount holographic sight atop receiver
      const holoOptic = this.cloneOptic('holo');
      if (holoOptic) {
        holoOptic.position.set(0, 0.152, -0.11);
        holoOptic.rotation.y = Math.PI / 2;
        holoOptic.scale.setScalar(0.088);
        rawScene.add(holoOptic);
      }
      rawScene.scale.setScalar(1.12);
      rawScene.position.set(0, -0.01, 0.02);
      out.add(rawScene);
    } else if (weaponId === 'aegis47') {
      // ak47.glb already points along -Z; mount ACOG optical sight atop dustcover
      const acogOptic = this.cloneOptic('acog');
      if (acogOptic) {
        acogOptic.position.set(0, 0.21, -0.12);
        acogOptic.rotation.y = Math.PI / 2;
        acogOptic.scale.setScalar(0.09);
        rawScene.add(acogOptic);
      }
      rawScene.scale.setScalar(1.06);
      rawScene.position.set(0, -0.015, 0.04);
      out.add(rawScene);
    } else {
      // hegrenade.glb / smokegrenade.glb
      rawScene.scale.setScalar(1.18);
      rawScene.position.set(0, -0.04, 0);
      out.add(rawScene);
    }

    return out;
  }

  cloneWeapon(weaponId: WeaponId): THREE.Group | null {
    const src = this.weaponTemplates.get(weaponId);
    return src ? src.clone(true) : null;
  }

  cloneBullet(kind: 'pistol' | 'rifle'): THREE.Object3D | null {
    const src = this.bulletTemplates.get(kind);
    return src ? src.clone(true) : null;
  }

  private async loadModel(key: string): Promise<THREE.Group | null> {
    if (this.models.has(key)) return this.models.get(key)!;
    const url = MODEL_PATHS[key];
    if (!url) return null;

    return new Promise((resolve) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          const root = gltf.scene;
          const box = new THREE.Box3().setFromObject(root);
          const center = box.getCenter(new THREE.Vector3());
          root.children.forEach((c) => {
            c.position.x -= center.x;
            c.position.z -= center.z;
            c.position.y -= box.min.y;
          });
          root.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const m = obj as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
              const mat = m.material as THREE.MeshStandardMaterial;
              if (mat && mat.map) {
                mat.map.colorSpace = THREE.SRGBColorSpace;
                mat.map.anisotropy = this.maxAnisotropy;
              }
            }
          });
          this.models.set(key, root);
          resolve(root);
        },
        undefined,
        () => resolve(null)
      );
    });
  }

  cloneModel(key: string): THREE.Group | null {
    const src = this.models.get(key);
    if (!src) return null;
    return src.clone(true);
  }

  private async loadTextureSet(key: string): Promise<PBRTextureSet> {
    if (this.textures.has(key)) return this.textures.get(key)!;
    const base = TEXTURE_PATHS[key];
    if (!base) {
      const fb = this.createFallbackTexture(key);
      this.textures.set(key, fb);
      return fb;
    }

    const loadTex = (path: string, srgb: boolean): Promise<THREE.Texture | undefined> =>
      new Promise((resolve) => {
        this.texLoader.load(
          path,
          (tex) => {
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.anisotropy = this.maxAnisotropy;
            if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
            resolve(tex);
          },
          undefined,
          () => resolve(undefined)
        );
      });

    const [diff, nor, rough] = await Promise.all([
      loadTex(`${base}/diff.jpg`, true),
      loadTex(`${base}/nor.jpg`, false),
      loadTex(`${base}/rough.jpg`, false),
    ]);

    const set: PBRTextureSet = diff
      ? { map: diff, normalMap: nor, roughnessMap: rough }
      : this.createFallbackTexture(key);

    this.textures.set(key, set);
    return set;
  }

  getTextureSet(key: string): PBRTextureSet | undefined {
    return this.textures.get(key);
  }

  getPBRMaterial(
    key: string,
    repeatX = 1,
    repeatY = 1,
    colorTint?: string
  ): THREE.MeshStandardMaterial {
    const baseSet = this.textures.get(key) ?? this.createFallbackTexture(key);

    const cloneTex = (t?: THREE.Texture) => {
      if (!t) return undefined;
      const c = t.clone();
      c.repeat.set(repeatX, repeatY);
      c.needsUpdate = true;
      return c;
    };

    const isMetallic = key === 'metal' || key === 'corrugated';

    return new THREE.MeshStandardMaterial({
      color: colorTint ? new THREE.Color(colorTint) : new THREE.Color(0xffffff),
      map: cloneTex(baseSet.map),
      normalMap: cloneTex(baseSet.normalMap),
      roughnessMap: cloneTex(baseSet.roughnessMap),
      roughness: key === 'metal' ? 0.38 : key === 'corrugated' ? 0.52 : key === 'wood' ? 0.76 : 0.88,
      metalness: isMetallic ? 0.72 : 0.05,
    });
  }

  async applyEnvironmentHDRI(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    hdriUrl: string,
    fallbackColor: string
  ) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const studioEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = studioEnv;
    scene.background = new THREE.Color(fallbackColor);

    if (this.hdris.has(hdriUrl)) {
      const cached = this.hdris.get(hdriUrl)!;
      scene.environment = cached;
      scene.background = cached;
      scene.backgroundBlurriness = 0.06;
      pmrem.dispose();
      return;
    }

    await new Promise<void>((resolve) => {
      this.rgbeLoader.load(
        hdriUrl,
        (tex) => {
          tex.mapping = THREE.EquirectangularReflectionMapping;
          const envMap = pmrem.fromEquirectangular(tex).texture;
          this.hdris.set(hdriUrl, envMap);
          scene.environment = envMap;
          scene.background = envMap;
          scene.backgroundBlurriness = 0.06;
          tex.dispose();
          pmrem.dispose();
          resolve();
        },
        undefined,
        () => {
          pmrem.dispose();
          resolve();
        }
      );
    });
  }

  private createFallbackTexture(kind: string): PBRTextureSet {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const colors: Record<string, string> = {
      asphalt: '#2a2e35',
      concrete: '#777b82',
      cracked_concrete: '#6e7278',
      brick: '#6e453b',
      corrugated: '#535b66',
      sandstone: '#b89f78',
      grass: '#4d5c42',
      metal: '#5c6673',
      wood: '#78563a',
      fabric: '#2b362b',
      leather: '#241c18',
    };
    ctx.fillStyle = colors[kind] ?? '#666b73';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return { map: tex };
  }
}
