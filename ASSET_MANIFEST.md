# Asset Manifest — VANGUARD: ZERO HOUR

All 3D models, PBR texture maps, and HDRI skyboxes below were downloaded into `public/assets/` and are actively loaded into the Three.js WebGL2 engine. All audio effects (weapons, surface-dependent footsteps, bomb cues, UI clicks, ambient soundscapes) are procedurally synthesized in real time via Web Audio API with 3D spatial `PannerNode` attenuation.

| Asset Name | Category | Source | License | Source URL |
| :--- | :--- | :--- | :--- | :--- |
| `Soldier.glb` | Rigged Skeletal Character (`Idle`, `Walk`, `Run`, `TPose`) | Three.js Examples (`mrdoob/three.js`) | MIT License | https://github.com/mrdoob/three.js/blob/dev/examples/models/gltf/Soldier.glb |
| `Xbot.glb` | Rigged Skeletal Character (`idle`, `walk`, `run`) | Three.js Examples (`mrdoob/three.js`) | MIT License | https://github.com/mrdoob/three.js/blob/dev/examples/models/gltf/Xbot.glb |
| `soldier_ct.glb` | Rigged Vanguard Tactical Operator (`Idle`, `Walk_Shoot`, `Run_Shoot`, `Duck`, `Death`) | Quaternius Toon Shooter Kit (via `guyz/tinystrike`) | CC0 1.0 Public Domain | https://quaternius.com/packs/toonshootergamekit.html |
| `soldier_t.glb` | Rigged Syndicate Striker (`Idle`, `Walk_Shoot`, `Run_Shoot`, `Duck`, `Death`) | Quaternius Toon Shooter Kit (via `guyz/tinystrike`) | CC0 1.0 Public Domain | https://quaternius.com/packs/toonshootergamekit.html |
| `hazmat.glb` | Rigged Heavy Breacher Specialist (`Idle`, `Walk_Shoot`, `Run_Shoot`, `Duck`, `Death`) | Quaternius Toon Shooter Kit | CC0 1.0 Public Domain | https://quaternius.com/packs/toonshootergamekit.html |
| `service_pistol` | 3D Service Pistol + 9mm Bullet + 1K PBR Textures (`Kestrel-9`) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/service_pistol |
| `bolt_action_rifle_7_62` | 3D Bolt-Action Sniper Rifle + Scope + 7.62mm Cartridge + 1K PBR Textures (`Helios-SR`) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/bolt_action_rifle_7_62 |
| `machete` | 3D Tactical Blade + 1K PBR Textures (`Arc-Blade`) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/machete |
| `FpsRig.glb` | Animated First-Person Arms & AKM Viewmodel (`Idle`, `Shoot`, `Reload`) | J-Toastie via Poly Pizza / `Footprintarts/ThreeJS_FPS_2.0` | CC-BY 4.0 | https://github.com/Footprintarts/ThreeJS_FPS_2.0 |
| `ak47.glb`, `m4a1.glb`, `mp5.glb`, `awp.glb`, `deagle.glb`, `usp.glb`, `knife.glb`, `hegrenade.glb`, `smokegrenade.glb` | Original Multi-Part 3D Weapon & Equipment Viewmodels | `guyz/tinystrike` | ISC License | https://github.com/guyz/tinystrike |
| `scope_holo.glb`, `scope_acog.glb`, `scope_reflex.glb` | 3D Holographic, ACOG & Micro-Reflex Weapon Optics | Quaternius Weapons Pack (`Touhid-HZ/shooter-asset-library`) | CC0 1.0 Public Domain | https://quaternius.com |
| `ammo_rifle.glb`, `ammo_sniper.glb`, `ammo_uzi.glb` | 3D Ammunition & Bullet Cartridge Models | Kenney Weapon Kit (`kenney.nl`) | CC0 1.0 Public Domain | https://kenney.nl |
| `concrete_road_barrier` | 3D Concrete Jersey Barrier (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/concrete_road_barrier |
| `old_military_crate` | 3D Weathered Military Crate (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/old_military_crate |
| `wooden_military_crate` | 3D Prop (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/wooden_military_crate |
| `ammo_box` | 3D Prop (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/ammo_box |
| `Barrel_01` | 3D Prop (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/Barrel_01 |
| `Barrel_02` | 3D Prop (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/Barrel_02 |
| `utility_box_01` | 3D Prop (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/utility_box_01 |
| `street_lamp_01` | 3D Prop (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/street_lamp_01 |
| `small_lpg_tank` | 3D Prop (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/small_lpg_tank |
| `stone_01` | 3D Rock / Natural Perimeter (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/stone_01 |
| `wooden_ladder` | 3D Prop (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/wooden_ladder |
| `worn_metal_rack` | 3D Prop (GLTF + PBR) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/worn_metal_rack |
| `asphalt_02`, `brushed_concrete`, `cracked_concrete_wall` | PBR Surface Texture Sets (`Diffuse`, `nor_gl`, `Rough`) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/textures |
| `brick_4`, `corrugated_iron_02`, `large_sandstone_blocks`, `aerial_grass_rock` | PBR Surface Texture Sets (`Diffuse`, `nor_gl`, `Rough`) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/textures |
| `metal_plate`, `oak_wood_planks`, `fabric_pattern_07`, `brown_leather` | PBR Weapon, Arm, Crate & Metal Texture Sets (`Diffuse`, `nor_gl`, `Rough`) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/textures |
| `kloofendal_48d_partly_cloudy_puresky` | HDRI Skybox (`.hdr`) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky |
| `sunflowers_puresky` | HDRI Skybox (`.hdr`) | Poly Haven | CC0 1.0 Public Domain | https://polyhaven.com/a/sunflowers_puresky |
| Bullet Impact Decals & Ballistic FX | Cracked Concrete, Wood & Metal Impact Textures, Tracer Cores | In-House Procedural (`Three.js`) | Original / Apache-2.0 | Canvas2D PBR impact textures & `LatheGeometry` projectiles |
| Tactical Audio Engine | Spatial Weapons, Bullet Whiz, Impacts, Footsteps, Bomb, UI SFX | In-House Procedural (`Web Audio API`) | Original / Apache-2.0 | Synthesized cleanly in browser with zero external audio files |
