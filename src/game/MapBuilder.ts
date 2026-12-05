import * as THREE from 'three';
import { MapDefinition } from '../../shared/maps';
import { AssetLoader } from './AssetLoader';

export interface BuiltMapHandles {
  root: THREE.Group;
  doors: Map<string, THREE.Group>;
  physicsProps: Map<string, THREE.Group>;
  bombGroup: THREE.Group;
  bombLight: THREE.PointLight;
  siteMarkers: THREE.Group[];
  dispose: () => void;
}

export function buildMapScene(
  map: MapDefinition,
  assets: AssetLoader,
  enableShadows: boolean
): BuiltMapHandles {
  const root = new THREE.Group();
  const doors = new Map<string, THREE.Group>();
  const physicsProps = new Map<string, THREE.Group>();
  const siteMarkers: THREE.Group[] = [];
  const disposables: { dispose: () => void }[] = [];

  // 1. Static Architectural Geometry & PBR Floors/Walls
  for (const col of map.colliders) {
    let geo: THREE.BufferGeometry;
    if (col.isRamp) {
      // Wedge ramp rising from +Z to -Z
      geo = new THREE.BoxGeometry(col.w, col.h, col.d);
    } else {
      geo = new THREE.BoxGeometry(col.w, col.h, col.d);
    }
    const mat = assets.getPBRMaterial(
      col.texture,
      col.repeatX ?? Math.max(1, Math.round(col.w / 4)),
      col.repeatY ?? Math.max(1, Math.round(Math.max(col.h, col.d) / 4)),
      col.colorTint
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(col.x, col.y, col.z);
    if (col.isRamp) {
      mesh.rotation.x = Math.atan2(col.h * 2, col.d);
    }
    mesh.castShadow = enableShadows && col.castShadow !== false;
    mesh.receiveShadow = enableShadows;
    root.add(mesh);
    disposables.push(geo, mat);
  }

  // 2. Decorative Architectural Trims & Indoor Ceiling Fixtures
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.7 });
  const lampEmissiveMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fbbf24',
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  disposables.push(trimMat, lampEmissiveMat);

  for (const zone of map.zones) {
    if (zone.indoor) {
      const cx = (zone.minX + zone.maxX) / 2;
      const cz = (zone.minZ + zone.maxZ) / 2;
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.8), lampEmissiveMat);
      fixture.position.set(cx, 6.82, cz);
      root.add(fixture);
      const indoorLight = new THREE.PointLight('#fff1d6', 24, 28, 1.5);
      indoorLight.position.set(cx, 6.2, cz);
      root.add(indoorLight);
    }
  }

  // 3. Downloaded Poly Haven GLTF Props
  for (const prop of map.props) {
    const model = assets.cloneModel(prop.model);
    if (model) {
      model.position.set(prop.x, prop.y, prop.z);
      model.rotation.y = prop.ry;
      model.scale.setScalar(prop.scale);
      root.add(model);
    } else {
      // Composite fallback if model failed
      const fb = new THREE.Mesh(
        new THREE.BoxGeometry(1.2 * prop.scale, 1.0 * prop.scale, 1.2 * prop.scale),
        trimMat
      );
      fb.position.set(prop.x, prop.y + 0.5 * prop.scale, prop.z);
      fb.rotation.y = prop.ry;
      root.add(fb);
    }
  }

  // 4. Natural Outdoor Perimeter Tree Groves & Ridges (so horizon never looks empty)
  const treePositions: [number, number, number][] = [
    [-56, 0, -45],
    [-64, 0, -10],
    [-58, 0, 12],
    [-66, 0, 38],
    [56, 0, -44],
    [64, 0, -8],
    [58, 0, 16],
    [65, 0, 40],
    [-25, 0, -64],
    [22, 0, -66],
    [-28, 0, 65],
    [28, 0, 64],
  ];
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.92, metalness: 0.02 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: map.id === 'bastion' ? '#5e6b43' : '#354f36',
    roughness: 0.85,
    metalness: 0.02,
  });
  const ridgeMat = assets.getPBRMaterial('grass', 6, 3, map.id === 'bastion' ? '#a89268' : '#4a5542');
  disposables.push(trunkMat, leafMat, ridgeMat);

  for (let i = 0; i < treePositions.length; i++) {
    const [tx, ty, tz] = treePositions[i];
    const treeGroup = buildProceduralTree(trunkMat, leafMat, 0.85 + (i % 3) * 0.25);
    treeGroup.position.set(tx, ty, tz);
    treeGroup.rotation.y = i * 1.1;
    root.add(treeGroup);
  }

  // Perimeter earth/stone berms beyond arena walls
  const bermSpecs: [number, number, number, number, number, number][] = [
    [0, 2.5, -76, 150, 7, 18],
    [0, 2.5, 76, 150, 7, 18],
    [-74, 2.5, 0, 18, 7, 160],
    [74, 2.5, 0, 18, 7, 160],
  ];
  for (const [bx, by, bz, bw, bh, bd] of bermSpecs) {
    const berm = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), ridgeMat);
    berm.position.set(bx, by, bz);
    berm.receiveShadow = enableShadows;
    root.add(berm);
  }

  // 5. Interactive Hinged Blast Doors
  const doorBodyMat = assets.getPBRMaterial('metal', 2, 2, '#64748b');
  const doorStripeMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5, metalness: 0.3 });
  disposables.push(doorBodyMat, doorStripeMat);

  for (const d of map.doors) {
    const pivot = new THREE.Group();
    pivot.position.set(d.hingeX, d.hingeY, d.hingeZ);
    pivot.rotation.y = d.closedAngle;

    const panel = new THREE.Mesh(new THREE.BoxGeometry(d.width, d.height, d.thickness), doorBodyMat);
    panel.position.set(d.width / 2, d.height / 2, 0);
    panel.castShadow = enableShadows;
    panel.receiveShadow = enableShadows;
    pivot.add(panel);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(d.width * 0.9, 0.22, d.thickness + 0.03), doorStripeMat);
    stripe.position.set(d.width / 2, 1.25, 0);
    pivot.add(stripe);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.35, d.thickness + 0.14), trimMat);
    handle.position.set(d.width - 0.35, 1.15, 0);
    pivot.add(handle);

    root.add(pivot);
    doors.set(d.id, pivot);
  }

  // 6. Movable Physics Props
  for (const pp of map.physicsProps) {
    const g = assets.cloneModel(pp.model) ?? new THREE.Group();
    if (g.children.length === 0) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(pp.radius, pp.radius, pp.height, 14), doorStripeMat);
      m.position.y = pp.height / 2;
      g.add(m);
    }
    g.position.set(pp.x, pp.y, pp.z);
    g.scale.setScalar(pp.model === 'wooden_military_crate' ? 1.25 : 1.15);
    root.add(g);
    physicsProps.set(pp.id, g);
  }

  // 7. Site A & B Tactical Floor Markers
  for (const site of [map.sites.A, map.sites.B]) {
    const marker = new THREE.Group();
    marker.position.set(site.x, 0.055, site.z);
    const ringGeo = new THREE.RingGeometry(site.radius - 0.35, site.radius, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: site.id === 'A' ? '#f59e0b' : '#06b6d4',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    marker.add(ring);

    const innerPad = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      createSiteDecalMaterial(site.id)
    );
    innerPad.rotation.x = -Math.PI / 2;
    innerPad.position.y = 0.01;
    marker.add(innerPad);

    root.add(marker);
    siteMarkers.push(marker);
  }

  // 8. Resonance Core (Bomb) 3D Composite Model
  const bombGroup = new THREE.Group();
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.22, 0.3),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.8 })
  );
  chassis.position.y = 0.11;
  bombGroup.add(chassis);

  const coreCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.28, 12),
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 2.2,
      roughness: 0.2,
    })
  );
  coreCylinder.rotation.z = Math.PI / 2;
  coreCylinder.position.set(0, 0.24, 0);
  bombGroup.add(coreCylinder);

  const bombLight = new THREE.PointLight('#ef4444', 0, 10, 1.5);
  bombLight.position.set(0, 0.4, 0);
  bombGroup.add(bombLight);
  bombGroup.visible = false;
  root.add(bombGroup);

  return {
    root,
    doors,
    physicsProps,
    bombGroup,
    bombLight,
    siteMarkers,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

function buildProceduralTree(
  trunkMat: THREE.Material,
  leafMat: THREE.Material,
  scale: number
): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 3.6, 8), trunkMat);
  trunk.position.y = 1.8;
  g.add(trunk);

  const canopies: [number, number, number, number][] = [
    [0, 4.3, 0, 1.9],
    [-1.0, 3.7, 0.6, 1.3],
    [1.1, 3.9, -0.5, 1.4],
    [0.2, 5.4, 0.2, 1.35],
  ];
  for (const [cx, cy, cz, cr] of canopies) {
    const c = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 1), leafMat);
    c.position.set(cx, cy, cz);
    g.add(c);
  }
  g.scale.setScalar(scale);
  return g;
}

function createSiteDecalMaterial(letter: 'A' | 'B'): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = letter === 'A' ? '#f59e0b' : '#06b6d4';
  ctx.lineWidth = 14;
  ctx.strokeRect(12, 12, 232, 232);
  ctx.fillStyle = letter === 'A' ? '#fbbf24' : '#22d3ee';
  ctx.font = '700 148px Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 128, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
}
