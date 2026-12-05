import { MapId, SurfaceMaterial } from './types';

export interface BoxCollider {
  id: string;
  x: number; // center x
  y: number; // center y
  z: number; // center z
  w: number; // width (x)
  h: number; // height (y)
  d: number; // depth (z)
  texture:
    | 'concrete'
    | 'cracked_concrete'
    | 'brick'
    | 'corrugated'
    | 'asphalt'
    | 'sandstone'
    | 'grass'
    | 'wood'
    | 'metal';
  surface: SurfaceMaterial;
  repeatX?: number;
  repeatY?: number;
  colorTint?: string;
  castShadow?: boolean;
  isFloor?: boolean;
  isRamp?: boolean;
}

export interface PropPlacement {
  id: string;
  model:
    | 'wooden_military_crate'
    | 'old_military_crate'
    | 'concrete_road_barrier'
    | 'ammo_box'
    | 'Barrel_01'
    | 'Barrel_02'
    | 'utility_box_01'
    | 'street_lamp_01'
    | 'small_lpg_tank'
    | 'stone_01'
    | 'wooden_ladder'
    | 'worn_metal_rack';
  x: number;
  y: number; // bottom Y
  z: number;
  ry: number; // rotation Y radians
  scale: number;
  collider?: { w: number; h: number; d: number; surface: SurfaceMaterial };
}

export interface DoorDef {
  id: string;
  hingeX: number;
  hingeY: number;
  hingeZ: number;
  width: number;
  height: number;
  thickness: number;
  closedAngle: number;
  openAngle: number;
  axis: 'x' | 'z';
}

export interface PhysicsPropDef {
  id: string;
  model: 'Barrel_01' | 'Barrel_02' | 'wooden_military_crate';
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  mass: number;
}

export interface ZoneVolume {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  indoor: boolean;
  surface: SurfaceMaterial;
}

export interface SiteZone {
  id: 'A' | 'B';
  label: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  hdri: string;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunPosition: [number, number, number];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  syndicateSpawns: [number, number, number][];
  vanguardSpawns: [number, number, number][];
  sites: { A: SiteZone; B: SiteZone };
  colliders: BoxCollider[];
  props: PropPlacement[];
  doors: DoorDef[];
  physicsProps: PhysicsPropDef[];
  zones: ZoneVolume[];
  waypoints: { id: string; x: number; y: number; z: number; zone: 'A' | 'B' | 'Mid' | 'T' | 'CT' }[];
}

export const MAPS: Record<MapId, MapDefinition> = {
  foundry: {
    id: 'foundry',
    name: 'Ironworks Foundry',
    subtitle: 'Industrial Rail Yard & Reactor Warehouse',
    hdri: '/assets/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr',
    skyColor: '#9fb4c7',
    fogColor: '#8ea3b7',
    fogDensity: 0.0085,
    sunColor: '#fff2dc',
    sunPosition: [42, 58, -32],
    bounds: { minX: -46, maxX: 46, minZ: -52, maxZ: 52 },
    syndicateSpawns: [
      [-6, 0, 42],
      [-2, 0, 44],
      [2, 0, 42],
      [6, 0, 44],
      [0, 0, 46],
    ],
    vanguardSpawns: [
      [-6, 0, -42],
      [-2, 0, -44],
      [2, 0, -42],
      [6, 0, -44],
      [0, 0, -46],
    ],
    sites: {
      A: { id: 'A', label: 'Reactor Bay A', x: -26, y: 0, z: -16, radius: 7.5 },
      B: { id: 'B', label: 'Loading Dock B', x: 26, y: 0, z: -14, radius: 7.5 },
    },
    zones: [
      { name: 'Syndicate Yard', minX: -18, maxX: 18, minZ: 32, maxZ: 50, indoor: false, surface: 'asphalt' },
      { name: 'Reactor Bay A', minX: -42, maxX: -14, minZ: -32, maxZ: -2, indoor: true, surface: 'concrete' },
      { name: 'Mid Corridor', minX: -10, maxX: 10, minZ: -28, maxZ: 30, indoor: false, surface: 'asphalt' },
      { name: 'Loading Dock B', minX: 14, maxX: 42, minZ: -30, maxZ: 0, indoor: false, surface: 'concrete' },
      { name: 'Vanguard Plaza', minX: -20, maxX: 20, minZ: -50, maxZ: -32, indoor: false, surface: 'concrete' },
    ],
    colliders: [
      // Outer terrain & main arena floor
      { id: 'floor_outer', x: 0, y: -0.5, z: 0, w: 220, h: 1, d: 220, texture: 'grass', surface: 'dirt', repeatX: 40, repeatY: 40, isFloor: true, castShadow: false },
      { id: 'floor_asphalt_mid', x: 0, y: 0.01, z: 0, w: 90, h: 0.04, d: 102, texture: 'asphalt', surface: 'asphalt', repeatX: 18, repeatY: 20, isFloor: true, castShadow: false },
      { id: 'floor_site_a', x: -28, y: 0.03, z: -17, w: 28, h: 0.06, d: 30, texture: 'concrete', surface: 'concrete', repeatX: 7, repeatY: 7, isFloor: true, castShadow: false },
      { id: 'floor_site_b', x: 28, y: 0.03, z: -15, w: 28, h: 0.06, d: 30, texture: 'concrete', surface: 'concrete', repeatX: 7, repeatY: 7, isFloor: true, castShadow: false },
      { id: 'floor_ct', x: 0, y: 0.03, z: -41, w: 40, h: 0.06, d: 18, texture: 'concrete', surface: 'concrete', repeatX: 8, repeatY: 4, isFloor: true, castShadow: false },

      // Perimeter Arena Walls
      { id: 'wall_n', x: 0, y: 3.5, z: -51, w: 92, h: 7, d: 2, texture: 'concrete', surface: 'concrete', repeatX: 16, repeatY: 2 },
      { id: 'wall_s', x: 0, y: 3.5, z: 51, w: 92, h: 7, d: 2, texture: 'concrete', surface: 'concrete', repeatX: 16, repeatY: 2 },
      { id: 'wall_w', x: -45, y: 3.5, z: 0, w: 2, h: 7, d: 102, texture: 'brick', surface: 'concrete', repeatX: 18, repeatY: 2 },
      { id: 'wall_e', x: 45, y: 3.5, z: 0, w: 2, h: 7, d: 102, texture: 'brick', surface: 'concrete', repeatX: 18, repeatY: 2 },

      // Reactor Bay A Building (Indoor Site A with roof + doorway openings)
      { id: 'a_roof', x: -28, y: 7.2, z: -17, w: 28, h: 0.6, d: 30, texture: 'corrugated', surface: 'metal', repeatX: 6, repeatY: 6 },
      { id: 'a_east_wall_1', x: -14, y: 3.5, z: -26, w: 1.2, h: 7, d: 12, texture: 'corrugated', surface: 'metal', repeatX: 3, repeatY: 2 },
      { id: 'a_east_wall_2', x: -14, y: 3.5, z: -7, w: 1.2, h: 7, d: 10, texture: 'corrugated', surface: 'metal', repeatX: 2, repeatY: 2 },
      // Door lintel above Mid->A connector (z=-16..-12)
      { id: 'a_east_lintel', x: -14, y: 5.5, z: -14, w: 1.2, h: 3, d: 8, texture: 'corrugated', surface: 'metal', repeatX: 2, repeatY: 1 },
      // A South wall (separates A Long from Site A with wide entry)
      { id: 'a_south_wall_w', x: -37, y: 3.5, z: -2, w: 14, h: 7, d: 1.2, texture: 'brick', surface: 'concrete', repeatX: 3, repeatY: 2 },
      { id: 'a_south_wall_e', x: -18, y: 3.5, z: -2, w: 8, h: 7, d: 1.2, texture: 'brick', surface: 'concrete', repeatX: 2, repeatY: 2 },
      { id: 'a_north_wall_w', x: -37, y: 3.5, z: -32, w: 14, h: 7, d: 1.2, texture: 'concrete', surface: 'concrete', repeatX: 3, repeatY: 2 },
      { id: 'a_north_wall_e', x: -18, y: 3.5, z: -32, w: 8, h: 7, d: 1.2, texture: 'concrete', surface: 'concrete', repeatX: 2, repeatY: 2 },

      // Reactor Bay A Platform + Ramp + Pillars
      { id: 'a_platform', x: -36, y: 0.75, z: -22, w: 10, h: 1.5, d: 12, texture: 'metal', surface: 'metal', repeatX: 3, repeatY: 3, colorTint: '#64748b' },
      { id: 'a_ramp', x: -36, y: 0.38, z: -14, w: 4, h: 0.75, d: 4.5, texture: 'metal', surface: 'metal', colorTint: '#475569', isRamp: true },
      { id: 'a_pillar_1', x: -24, y: 3.5, z: -12, w: 2.2, h: 7, d: 2.2, texture: 'concrete', surface: 'concrete' },
      { id: 'a_cover_box', x: -27, y: 0.9, z: -18, w: 2.4, h: 1.8, d: 2.4, texture: 'wood', surface: 'wood', colorTint: '#7c5c3e' },

      // A-Main / West Lane Buildings
      { id: 'a_main_divider', x: -26, y: 3.0, z: 20, w: 18, h: 6, d: 10, texture: 'brick', surface: 'concrete', repeatX: 4, repeatY: 2 },
      { id: 'a_main_cover', x: -36, y: 0.85, z: 12, w: 2.6, h: 1.7, d: 3.4, texture: 'cracked_concrete', surface: 'concrete' },

      // Mid Lane Structures (Cargo Containers & Sniper Nest)
      { id: 'mid_wall_w', x: -10, y: 2.8, z: 12, w: 2.4, h: 5.6, d: 22, texture: 'brick', surface: 'concrete', repeatX: 5, repeatY: 2 },
      { id: 'mid_wall_e', x: 10, y: 2.8, z: 12, w: 2.4, h: 5.6, d: 22, texture: 'brick', surface: 'concrete', repeatX: 5, repeatY: 2 },
      { id: 'mid_container_1', x: -3.2, y: 1.35, z: 2, w: 3.0, h: 2.7, d: 6.5, texture: 'corrugated', surface: 'metal', colorTint: '#b45309', repeatX: 2, repeatY: 1 },
      { id: 'mid_container_2', x: 4.2, y: 1.35, z: -8, w: 3.0, h: 2.7, d: 6.5, texture: 'corrugated', surface: 'metal', colorTint: '#1e40af', repeatX: 2, repeatY: 1 },
      { id: 'mid_window_base', x: 0, y: 0.575, z: -31, w: 12, h: 1.15, d: 2, texture: 'cracked_concrete', surface: 'concrete', repeatX: 3, repeatY: 1 },
      { id: 'mid_window_side_l', x: -7.5, y: 3.2, z: -31, w: 5, h: 6.4, d: 2, texture: 'concrete', surface: 'concrete' },
      { id: 'mid_window_side_r', x: 7.5, y: 3.2, z: -31, w: 5, h: 6.4, d: 2, texture: 'concrete', surface: 'concrete' },

      // Loading Dock B Structures
      { id: 'b_west_wall_1', x: 14, y: 3.5, z: -24, w: 1.4, h: 7, d: 12, texture: 'concrete', surface: 'concrete', repeatX: 3, repeatY: 2 },
      { id: 'b_west_wall_2', x: 14, y: 3.5, z: -6, w: 1.4, h: 7, d: 10, texture: 'concrete', surface: 'concrete', repeatX: 3, repeatY: 2 },
      { id: 'b_south_wall_w', x: 19, y: 3.5, z: 0, w: 8, h: 7, d: 1.4, texture: 'brick', surface: 'concrete', repeatX: 2, repeatY: 2 },
      { id: 'b_south_wall_e', x: 37, y: 3.5, z: 0, w: 14, h: 7, d: 1.4, texture: 'brick', surface: 'concrete', repeatX: 3, repeatY: 2 },
      { id: 'b_north_wall_e', x: 35, y: 3.5, z: -30, w: 18, h: 7, d: 1.4, texture: 'concrete', surface: 'concrete', repeatX: 4, repeatY: 2 },
      { id: 'b_container', x: 29, y: 1.4, z: -20, w: 6.5, h: 2.8, d: 3.2, texture: 'corrugated', surface: 'metal', colorTint: '#0f766e', repeatX: 2, repeatY: 1 },
      { id: 'b_tunnel_block', x: 26, y: 3.0, z: 20, w: 16, h: 6, d: 10, texture: 'cracked_concrete', surface: 'concrete', repeatX: 4, repeatY: 2 },
      { id: 'b_cover_ledge', x: 21, y: 0.9, z: -12, w: 2.8, h: 1.8, d: 2.2, texture: 'cracked_concrete', surface: 'concrete' },

      // Spawn Cover Blocks
      { id: 't_spawn_cover_l', x: -8, y: 1.0, z: 36, w: 3.5, h: 2.0, d: 1.6, texture: 'cracked_concrete', surface: 'concrete', repeatX: 2, repeatY: 1 },
      { id: 't_spawn_cover_r', x: 8, y: 1.0, z: 36, w: 3.5, h: 2.0, d: 1.6, texture: 'cracked_concrete', surface: 'concrete', repeatX: 2, repeatY: 1 },
      { id: 'ct_spawn_cover_l', x: -12, y: 1.0, z: -38, w: 3.5, h: 2.0, d: 1.6, texture: 'cracked_concrete', surface: 'concrete', repeatX: 2, repeatY: 1 },
      { id: 'ct_spawn_cover_r', x: 12, y: 1.0, z: -38, w: 3.5, h: 2.0, d: 1.6, texture: 'cracked_concrete', surface: 'concrete', repeatX: 2, repeatY: 1 },
    ],
    doors: [
      {
        id: 'door_a_mid',
        hingeX: -14,
        hingeY: 0,
        hingeZ: -17.5,
        width: 3.0,
        height: 3.6,
        thickness: 0.22,
        closedAngle: Math.PI / 2,
        openAngle: 0,
        axis: 'z',
      },
      {
        id: 'door_b_mid',
        hingeX: 14,
        hingeY: 0,
        hingeZ: -16.5,
        width: 3.0,
        height: 3.6,
        thickness: 0.22,
        closedAngle: Math.PI / 2,
        openAngle: Math.PI,
        axis: 'z',
      },
    ],
    physicsProps: [
      { id: 'phys_barrel_a1', model: 'Barrel_01', x: -20, y: 0, z: -20, radius: 0.45, height: 1.1, mass: 35 },
      { id: 'phys_barrel_mid', model: 'Barrel_02', x: 1.5, y: 0, z: 12, radius: 0.45, height: 1.1, mass: 35 },
      { id: 'phys_barrel_b1', model: 'Barrel_01', x: 24, y: 0, z: -9, radius: 0.45, height: 1.1, mass: 35 },
      { id: 'phys_crate_b2', model: 'wooden_military_crate', x: 34, y: 0, z: -12, radius: 0.65, height: 0.9, mass: 50 },
    ],
    props: [
      { id: 'crate_a1', model: 'wooden_military_crate', x: -26, y: 0, z: -15, ry: 0.2, scale: 1.5, collider: { w: 1.5, h: 1.1, d: 1.1, surface: 'wood' } },
      { id: 'ammo_a1', model: 'ammo_box', x: -24.5, y: 0, z: -16.4, ry: 0.8, scale: 2.2, collider: { w: 0.9, h: 0.7, d: 0.6, surface: 'metal' } },
      { id: 'rack_a1', model: 'worn_metal_rack', x: -41, y: 0, z: -24, ry: Math.PI / 2, scale: 1.1, collider: { w: 1.2, h: 2.2, d: 2.6, surface: 'metal' } },
      { id: 'ladder_a1', model: 'wooden_ladder', x: -31, y: 0, z: -26, ry: Math.PI / 2, scale: 1.1 },
      { id: 'lpg_b1', model: 'small_lpg_tank', x: 37, y: 0, z: -22, ry: 0.4, scale: 1.8, collider: { w: 1.1, h: 1.6, d: 1.1, surface: 'metal' } },
      { id: 'crate_b1', model: 'wooden_military_crate', x: 27, y: 0, z: -15, ry: -0.35, scale: 1.6, collider: { w: 1.6, h: 1.2, d: 1.2, surface: 'wood' } },
      { id: 'ammo_b1', model: 'ammo_box', x: 28.8, y: 0, z: -14.2, ry: 0.2, scale: 2.4, collider: { w: 0.9, h: 0.7, d: 0.6, surface: 'metal' } },
      { id: 'util_mid1', model: 'utility_box_01', x: -8.6, y: 0, z: 6, ry: Math.PI / 2, scale: 1.4, collider: { w: 0.9, h: 1.8, d: 1.2, surface: 'metal' } },
      { id: 'util_ct1', model: 'utility_box_01', x: 11.5, y: 0, z: -49.5, ry: 0, scale: 1.4, collider: { w: 1.2, h: 1.8, d: 0.9, surface: 'metal' } },
      { id: 'barrier_mid_1', model: 'concrete_road_barrier', x: 3.6, y: 0, z: 16.5, ry: 0.25, scale: 1.15, collider: { w: 2.2, h: 0.95, d: 0.7, surface: 'concrete' } },
      { id: 'barrier_mid_2', model: 'concrete_road_barrier', x: -3.5, y: 0, z: -17.5, ry: -0.2, scale: 1.15, collider: { w: 2.2, h: 0.95, d: 0.7, surface: 'concrete' } },
      { id: 'old_crate_t1', model: 'old_military_crate', x: -12, y: 0, z: 39, ry: 0.4, scale: 1.35, collider: { w: 1.3, h: 0.9, d: 0.9, surface: 'wood' } },
      { id: 'lamp_t1', model: 'street_lamp_01', x: -16, y: 0, z: 40, ry: Math.PI / 2, scale: 1.2 },
      { id: 'lamp_t2', model: 'street_lamp_01', x: 16, y: 0, z: 40, ry: -Math.PI / 2, scale: 1.2 },
      { id: 'lamp_b1', model: 'street_lamp_01', x: 40, y: 0, z: -6, ry: -Math.PI / 2, scale: 1.2 },
      { id: 'lamp_ct1', model: 'street_lamp_01', x: -18, y: 0, z: -44, ry: Math.PI / 2, scale: 1.2 },
      // Natural outer perimeter boulders
      { id: 'stone_out_1', model: 'stone_01', x: -58, y: 0, z: -30, ry: 0.5, scale: 4.5 },
      { id: 'stone_out_2', model: 'stone_01', x: -62, y: 0, z: 18, ry: 1.4, scale: 5.5 },
      { id: 'stone_out_3', model: 'stone_01', x: 60, y: 0, z: -22, ry: 2.1, scale: 5.0 },
      { id: 'stone_out_4', model: 'stone_01', x: 58, y: 0, z: 28, ry: 0.9, scale: 4.8 },
    ],
    waypoints: [
      { id: 'wp_t', x: 0, y: 0, z: 38, zone: 'T' },
      { id: 'wp_t_a', x: -24, y: 0, z: 34, zone: 'A' },
      { id: 'wp_a_long', x: -37, y: 0, z: 16, zone: 'A' },
      { id: 'wp_a_entry', x: -26, y: 0, z: 2, zone: 'A' },
      { id: 'wp_a_site', x: -26, y: 0, z: -16, zone: 'A' },
      { id: 'wp_a_ct', x: -26, y: 0, z: -36, zone: 'CT' },
      { id: 'wp_mid_s', x: 0, y: 0, z: 18, zone: 'Mid' },
      { id: 'wp_mid_c', x: 0, y: 0, z: -2, zone: 'Mid' },
      { id: 'wp_mid_n', x: 0, y: 0, z: -22, zone: 'Mid' },
      { id: 'wp_t_b', x: 24, y: 0, z: 34, zone: 'B' },
      { id: 'wp_b_long', x: 37, y: 0, z: 16, zone: 'B' },
      { id: 'wp_b_entry', x: 26, y: 0, z: 2, zone: 'B' },
      { id: 'wp_b_site', x: 26, y: 0, z: -14, zone: 'B' },
      { id: 'wp_b_ct', x: 24, y: 0, z: -36, zone: 'CT' },
      { id: 'wp_ct', x: 0, y: 0, z: -42, zone: 'CT' },
    ],
  },

  bastion: {
    id: 'bastion',
    name: 'Sunlit Bastion',
    subtitle: 'Sandstone Citadel & Civic Courtyard',
    hdri: '/assets/hdri/sunflowers_puresky_1k.hdr',
    skyColor: '#c9d9e8',
    fogColor: '#d2cbb8',
    fogDensity: 0.0075,
    sunColor: '#ffe8c2',
    sunPosition: [-38, 62, 28],
    bounds: { minX: -46, maxX: 46, minZ: -52, maxZ: 52 },
    syndicateSpawns: [
      [-6, 0, 42],
      [-2, 0, 44],
      [2, 0, 42],
      [6, 0, 44],
      [0, 0, 46],
    ],
    vanguardSpawns: [
      [-6, 0, -42],
      [-2, 0, -44],
      [2, 0, -42],
      [6, 0, -44],
      [0, 0, -46],
    ],
    sites: {
      A: { id: 'A', label: 'Cloister A', x: -27, y: 0, z: -18, radius: 7.5 },
      B: { id: 'B', label: 'Vault B', x: 27, y: 0, z: -16, radius: 7.5 },
    },
    zones: [
      { name: 'Syndicate Approach', minX: -20, maxX: 20, minZ: 32, maxZ: 50, indoor: false, surface: 'sandstone' },
      { name: 'Cloister A', minX: -42, maxX: -14, minZ: -32, maxZ: -4, indoor: false, surface: 'sandstone' },
      { name: 'Fountain Courtyard', minX: -12, maxX: 12, minZ: -28, maxZ: 28, indoor: false, surface: 'sandstone' },
      { name: 'Vault B', minX: 14, maxX: 42, minZ: -32, maxZ: -2, indoor: true, surface: 'concrete' },
      { name: 'Vanguard Citadel', minX: -22, maxX: 22, minZ: -50, maxZ: -32, indoor: false, surface: 'sandstone' },
    ],
    colliders: [
      { id: 'floor_outer', x: 0, y: -0.5, z: 0, w: 220, h: 1, d: 220, texture: 'grass', surface: 'dirt', repeatX: 40, repeatY: 40, colorTint: '#c2b280', isFloor: true, castShadow: false },
      { id: 'floor_courtyard', x: 0, y: 0.01, z: 0, w: 90, h: 0.04, d: 102, texture: 'sandstone', surface: 'sandstone', repeatX: 18, repeatY: 20, isFloor: true, castShadow: false },
      { id: 'floor_vault_b', x: 28, y: 0.03, z: -17, w: 28, h: 0.06, d: 30, texture: 'concrete', surface: 'concrete', repeatX: 7, repeatY: 7, isFloor: true, castShadow: false },

      // Perimeter Citadel Walls
      { id: 'wall_n', x: 0, y: 4.0, z: -51, w: 92, h: 8, d: 2, texture: 'sandstone', surface: 'sandstone', repeatX: 16, repeatY: 2 },
      { id: 'wall_s', x: 0, y: 4.0, z: 51, w: 92, h: 8, d: 2, texture: 'sandstone', surface: 'sandstone', repeatX: 16, repeatY: 2 },
      { id: 'wall_w', x: -45, y: 4.0, z: 0, w: 2, h: 8, d: 102, texture: 'sandstone', surface: 'sandstone', repeatX: 18, repeatY: 2 },
      { id: 'wall_e', x: 45, y: 4.0, z: 0, w: 2, h: 8, d: 102, texture: 'sandstone', surface: 'sandstone', repeatX: 18, repeatY: 2 },

      // Site A Cloister Walls & Terrace
      { id: 'a_east_wall_n', x: -14, y: 3.5, z: -26, w: 1.5, h: 7, d: 12, texture: 'sandstone', surface: 'sandstone', repeatX: 3, repeatY: 2 },
      { id: 'a_east_wall_s', x: -14, y: 3.5, z: -8, w: 1.5, h: 7, d: 10, texture: 'sandstone', surface: 'sandstone', repeatX: 3, repeatY: 2 },
      { id: 'a_south_w', x: -37, y: 3.5, z: -2, w: 14, h: 7, d: 1.5, texture: 'sandstone', surface: 'sandstone', repeatX: 3, repeatY: 2 },
      { id: 'a_south_e', x: -18, y: 3.5, z: -2, w: 8, h: 7, d: 1.5, texture: 'sandstone', surface: 'sandstone', repeatX: 2, repeatY: 2 },
      { id: 'a_north_w', x: -37, y: 3.5, z: -32, w: 14, h: 7, d: 1.5, texture: 'sandstone', surface: 'sandstone', repeatX: 3, repeatY: 2 },
      { id: 'a_terrace', x: -38, y: 0.7, z: -18, w: 8, h: 1.4, d: 16, texture: 'sandstone', surface: 'sandstone', repeatX: 2, repeatY: 4 },
      { id: 'a_ramp', x: -38, y: 0.35, z: -8, w: 4, h: 0.7, d: 4.5, texture: 'sandstone', surface: 'sandstone', isRamp: true },
      { id: 'a_pillar_c', x: -24, y: 3.5, z: -16, w: 2.2, h: 7, d: 2.2, texture: 'sandstone', surface: 'sandstone' },

      // Central Fountain & Courtyard Archways
      { id: 'mid_fountain_base', x: 0, y: 0.65, z: 0, w: 5.2, h: 1.3, d: 5.2, texture: 'sandstone', surface: 'sandstone', repeatX: 2, repeatY: 1 },
      { id: 'mid_fountain_spire', x: 0, y: 1.9, z: 0, w: 1.6, h: 2.4, d: 1.6, texture: 'sandstone', surface: 'sandstone' },
      { id: 'mid_west_block', x: -12, y: 3.0, z: 14, w: 3.0, h: 6, d: 22, texture: 'sandstone', surface: 'sandstone', repeatX: 5, repeatY: 2 },
      { id: 'mid_east_block', x: 12, y: 3.0, z: 14, w: 3.0, h: 6, d: 22, texture: 'sandstone', surface: 'sandstone', repeatX: 5, repeatY: 2 },
      { id: 'mid_arch_l', x: -6, y: 3.0, z: -26, w: 6, h: 6, d: 2, texture: 'sandstone', surface: 'sandstone' },
      { id: 'mid_arch_r', x: 6, y: 3.0, z: -26, w: 6, h: 6, d: 2, texture: 'sandstone', surface: 'sandstone' },
      { id: 'mid_arch_top', x: 0, y: 5.0, z: -26, w: 18, h: 2.4, d: 2, texture: 'sandstone', surface: 'sandstone' },

      // Vault B Indoor Building
      { id: 'b_roof', x: 28, y: 7.2, z: -17, w: 28, h: 0.6, d: 30, texture: 'brick', surface: 'concrete', repeatX: 6, repeatY: 6 },
      { id: 'b_west_1', x: 14, y: 3.5, z: -25, w: 1.5, h: 7, d: 12, texture: 'brick', surface: 'concrete', repeatX: 3, repeatY: 2 },
      { id: 'b_west_2', x: 14, y: 3.5, z: -6, w: 1.5, h: 7, d: 10, texture: 'brick', surface: 'concrete', repeatX: 3, repeatY: 2 },
      { id: 'b_west_lintel', x: 14, y: 5.5, z: -15, w: 1.5, h: 3, d: 8, texture: 'brick', surface: 'concrete' },
      { id: 'b_south_w', x: 19, y: 3.5, z: -2, w: 8, h: 7, d: 1.5, texture: 'sandstone', surface: 'sandstone' },
      { id: 'b_south_e', x: 37, y: 3.5, z: -2, w: 14, h: 7, d: 1.5, texture: 'sandstone', surface: 'sandstone' },
      { id: 'b_north_w', x: 19, y: 3.5, z: -32, w: 8, h: 7, d: 1.5, texture: 'sandstone', surface: 'sandstone' },
      { id: 'b_north_e', x: 37, y: 3.5, z: -32, w: 14, h: 7, d: 1.5, texture: 'sandstone', surface: 'sandstone' },
      { id: 'b_vault_pillar', x: 28, y: 3.5, z: -20, w: 2.4, h: 7, d: 2.4, texture: 'brick', surface: 'concrete' },

      // Long Lanes Cover Blocks
      { id: 'a_long_block', x: -28, y: 3.0, z: 18, w: 16, h: 6, d: 10, texture: 'sandstone', surface: 'sandstone', repeatX: 4, repeatY: 2 },
      { id: 'b_long_block', x: 28, y: 3.0, z: 18, w: 16, h: 6, d: 10, texture: 'sandstone', surface: 'sandstone', repeatX: 4, repeatY: 2 },
      { id: 't_wall_l', x: -8, y: 1.0, z: 36, w: 3.8, h: 2.0, d: 1.6, texture: 'sandstone', surface: 'sandstone' },
      { id: 't_wall_r', x: 8, y: 1.0, z: 36, w: 3.8, h: 2.0, d: 1.6, texture: 'sandstone', surface: 'sandstone' },
      { id: 'ct_wall_l', x: -11, y: 1.0, z: -38, w: 3.8, h: 2.0, d: 1.6, texture: 'sandstone', surface: 'sandstone' },
      { id: 'ct_wall_r', x: 11, y: 1.0, z: -38, w: 3.8, h: 2.0, d: 1.6, texture: 'sandstone', surface: 'sandstone' },
    ],
    doors: [
      {
        id: 'door_vault_b',
        hingeX: 14,
        hingeY: 0,
        hingeZ: -17.5,
        width: 3.0,
        height: 3.6,
        thickness: 0.22,
        closedAngle: Math.PI / 2,
        openAngle: Math.PI,
        axis: 'z',
      },
    ],
    physicsProps: [
      { id: 'phys_crate_a', model: 'wooden_military_crate', x: -29, y: 0, z: -15, radius: 0.65, height: 0.9, mass: 50 },
      { id: 'phys_barrel_mid', model: 'Barrel_02', x: -4.5, y: 0, z: 5, radius: 0.45, height: 1.1, mass: 35 },
      { id: 'phys_barrel_b', model: 'Barrel_01', x: 24, y: 0, z: -12, radius: 0.45, height: 1.1, mass: 35 },
    ],
    props: [
      { id: 'crate_a1', model: 'wooden_military_crate', x: -27, y: 0, z: -19, ry: 0.3, scale: 1.6, collider: { w: 1.6, h: 1.2, d: 1.2, surface: 'wood' } },
      { id: 'ammo_a1', model: 'ammo_box', x: -25.2, y: 0, z: -19.5, ry: 1.1, scale: 2.2 },
      { id: 'crate_b1', model: 'wooden_military_crate', x: 26, y: 0, z: -15, ry: -0.4, scale: 1.6, collider: { w: 1.6, h: 1.2, d: 1.2, surface: 'wood' } },
      { id: 'rack_b1', model: 'worn_metal_rack', x: 40, y: 0, z: -22, ry: -Math.PI / 2, scale: 1.1, collider: { w: 1.2, h: 2.2, d: 2.6, surface: 'metal' } },
      { id: 'lpg_b1', model: 'small_lpg_tank', x: 36, y: 0, z: -10, ry: 0.2, scale: 1.8, collider: { w: 1.1, h: 1.6, d: 1.1, surface: 'metal' } },
      { id: 'barrier_mid_b1', model: 'concrete_road_barrier', x: 5.5, y: 0, z: 14, ry: -0.3, scale: 1.15, collider: { w: 2.2, h: 0.95, d: 0.7, surface: 'concrete' } },
      { id: 'old_crate_b1', model: 'old_military_crate', x: -24, y: 0, z: 30, ry: 0.5, scale: 1.35, collider: { w: 1.3, h: 0.9, d: 0.9, surface: 'wood' } },
      { id: 'lamp_c1', model: 'street_lamp_01', x: -9, y: 0, z: -9, ry: Math.PI / 4, scale: 1.2 },
      { id: 'lamp_c2', model: 'street_lamp_01', x: 9, y: 0, z: 9, ry: -Math.PI * 0.75, scale: 1.2 },
      { id: 'stone_out_1', model: 'stone_01', x: -60, y: 0, z: -20, ry: 0.3, scale: 5.5 },
      { id: 'stone_out_2', model: 'stone_01', x: 60, y: 0, z: 12, ry: 1.7, scale: 5.2 },
      { id: 'stone_out_3', model: 'stone_01', x: -56, y: 0, z: 32, ry: 2.5, scale: 4.5 },
      { id: 'stone_out_4', model: 'stone_01', x: 58, y: 0, z: -34, ry: 0.9, scale: 4.8 },
    ],
    waypoints: [
      { id: 'wp_t', x: 0, y: 0, z: 38, zone: 'T' },
      { id: 'wp_t_a', x: -24, y: 0, z: 34, zone: 'A' },
      { id: 'wp_a_long', x: -39, y: 0, z: 16, zone: 'A' },
      { id: 'wp_a_entry', x: -27, y: 0, z: 2, zone: 'A' },
      { id: 'wp_a_site', x: -27, y: 0, z: -18, zone: 'A' },
      { id: 'wp_a_ct', x: -26, y: 0, z: -36, zone: 'CT' },
      { id: 'wp_mid_s', x: 0, y: 0, z: 18, zone: 'Mid' },
      { id: 'wp_mid_c', x: -4.5, y: 0, z: 0, zone: 'Mid' },
      { id: 'wp_mid_n', x: 0, y: 0, z: -20, zone: 'Mid' },
      { id: 'wp_t_b', x: 24, y: 0, z: 34, zone: 'B' },
      { id: 'wp_b_long', x: 39, y: 0, z: 16, zone: 'B' },
      { id: 'wp_b_entry', x: 27, y: 0, z: 2, zone: 'B' },
      { id: 'wp_b_site', x: 27, y: 0, z: -16, zone: 'B' },
      { id: 'wp_b_ct', x: 26, y: 0, z: -36, zone: 'CT' },
      { id: 'wp_ct', x: 0, y: 0, z: -42, zone: 'CT' },
    ],
  },
};
