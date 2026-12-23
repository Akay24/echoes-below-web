import * as THREE from 'three';
import {
  createCausticsTexture,
  createGlowSpriteTexture,
  createGrateTexture,
  createHullTextures,
  createRockTextures,
  createSandTextures,
  createScreenTexture,
  createSignTexture,
} from './textures';

export interface AnimatedWorldRefs {
  caustics: THREE.CanvasTexture;
  kelps: THREE.Group[];
  jellyfish: Array<{ group: THREE.Group; baseY: number; phase: number }>;
  fish: Array<{ group: THREE.Group; angle: number; radius: number; speed: number; center: THREE.Vector3; bobPhase: number }>;
  ventBubbles: THREE.Points;
  ventBasePositions: Float32Array;
  leviathan: THREE.Group;
  leviathanSegments: THREE.Object3D[];
  holoRing: THREE.Mesh;
  holoRing2: THREE.Mesh;
  powerConduits: THREE.MeshStandardMaterial[];
  emLights: THREE.PointLight[];
  mainDoorLeft: THREE.Mesh;
  mainDoorRight: THREE.Mesh;
  innerDoorLeft: THREE.Mesh;
  innerDoorRight: THREE.Mesh;
  relayIndicatorMat: THREE.MeshStandardMaterial;
  extractionMesh: THREE.Object3D;
  relayMesh: THREE.Object3D;
  logConsoleMesh: THREE.Object3D;
  logConsole2Mesh: THREE.Object3D;
  keycardMesh: THREE.Object3D;
  specimenMesh: THREE.Object3D;
  blackBoxMesh: THREE.Object3D;
  refillPads: THREE.Vector3[];
}

export function buildEchoesWorld(scene: THREE.Scene): AnimatedWorldRefs {
  const sandTex = createSandTextures();
  const rockTex = createRockTextures();
  const hullTex = createHullTextures(false);
  const rustTex = createHullTextures(true);
  const grateTex = createGrateTexture();
  const caustics = createCausticsTexture();
  const glowTex = createGlowSpriteTexture();

  const mSeabed = new THREE.MeshStandardMaterial({ map: sandTex.map, bumpMap: sandTex.bumpMap, bumpScale: 0.35, roughness: 0.92, metalness: 0.05 });
  const mRock = new THREE.MeshStandardMaterial({ map: rockTex.map, bumpMap: rockTex.bumpMap, bumpScale: 0.65, roughness: 0.88, metalness: 0.08 });
  const mHull = new THREE.MeshStandardMaterial({ map: hullTex.map, bumpMap: hullTex.bumpMap, bumpScale: 0.2, roughness: 0.44, metalness: 0.72 });
  const mRust = new THREE.MeshStandardMaterial({ map: rustTex.map, bumpMap: rustTex.bumpMap, bumpScale: 0.28, roughness: 0.62, metalness: 0.52 });
  const mGrate = new THREE.MeshStandardMaterial({ map: grateTex.map, bumpMap: grateTex.bumpMap, bumpScale: 0.2, roughness: 0.48, metalness: 0.78 });
  const mGlass = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, roughness: 0.06, metalness: 0.1 });
  const mBeacon = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.9, roughness: 0.25 });
  const mBio = new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x14b8a6, emissiveIntensity: 1.5, roughness: 0.3 });
  const mCoral = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.7, roughness: 0.65 });
  const mWarn = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.5, roughness: 0.3 });
  const mCableOff = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.4, roughness: 0.3 });
  const mShaft = new THREE.MeshBasicMaterial({ color: 0x45c8f0, transparent: true, opacity: 0.065, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mKelp = new THREE.MeshStandardMaterial({ color: 0x0f5138, roughness: 0.78, side: THREE.DoubleSide });
  const mDarkMetal = new THREE.MeshStandardMaterial({ color: 0x1a262e, roughness: 0.55, metalness: 0.8 });

  const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };

  // === 1. SCULPTED SEABED WITH DUNES & CAUSTICS OVERLAY ===
  const floorGeo = new THREE.PlaneGeometry(120, 150, 64, 80);
  floorGeo.rotateX(-Math.PI / 2);
  const fPos = floorGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fPos.count; i++) {
    const x = fPos.getX(i);
    const z = fPos.getZ(i);
    const canyon = Math.pow(Math.max(0, Math.abs(x) - 10) / 18, 1.8) * 6.5;
    const flatStation = z > 20 && z < 84 && Math.abs(x) < 16 ? 0.1 : 1;
    const dune = (Math.sin(x * 0.22) * 0.55 + Math.cos(z * 0.18) * 0.6) * flatStation;
    fPos.setY(i, -13.6 + dune + canyon);
  }
  floorGeo.computeVertexNormals();
  const floor = new THREE.Mesh(floorGeo, mSeabed);
  floor.position.z = 36;
  scene.add(floor);

  const causticPlane = new THREE.Mesh(
    floorGeo,
    new THREE.MeshBasicMaterial({ map: caustics, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  causticPlane.position.set(0, 0.08, 36);
  scene.add(causticPlane);

  // === 2. JAGGED CANYON WALLS, BOULDERS & NATURAL ROCK ARCH ===
  const makeBoulder = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
    const g = new THREE.DodecahedronGeometry(r, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const n = 0.8 + 0.35 * Math.sin(vx * 1.7 + z) * Math.cos(vy * 1.3 + x);
      p.setXYZ(i, vx * n, vy * n, vz * n);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mRock);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set(x * 0.1, z * 0.2, y * 0.05);
    scene.add(m);
    return m;
  };
  for (let i = 0; i < 18; i++) {
    const z = -12 + i * 5.2;
    makeBoulder(4.8 + (i % 3) * 1.8, -22 - (i % 2) * 3, -6 + (i % 3) * 2.5, z, 1.3, 2.2, 1.5);
    makeBoulder(4.8 + ((i + 1) % 3) * 1.6, 22 + (i % 2) * 3, -6 + ((i + 1) % 3) * 2.5, z, 1.3, 2.1, 1.5);
  }
  // Dramatic overhead natural rock archframing Station Borealis-7
  const arch = new THREE.Mesh(new THREE.TorusGeometry(15, 2.6, 10, 28, Math.PI), mRock);
  arch.position.set(0, -10.5, 16);
  arch.scale.set(1.1, 0.95, 1.4);
  scene.add(arch);

  // === 3. VOLUMETRIC GOD-RAYS ===
  for (let i = 0; i < 8; i++) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 4.4, 34, 14, 1, true), mShaft);
    shaft.position.set(Math.sin(i * 1.7) * 10, 1.5, -6 + i * 5.5);
    shaft.rotation.set(0.22, 0, -0.18);
    scene.add(shaft);
  }

  // === 4. HYDROTHERMAL VENTS WITH RISING GLOWING BUBBLES ===
  const ventCoords = [new THREE.Vector3(-10, -13.6, 4), new THREE.Vector3(11, -13.6, 14), new THREE.Vector3(-12, -13.6, 23)];
  ventCoords.forEach((vc) => {
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.35, 3.2, 10), mRock);
    chimney.position.set(vc.x, vc.y + 1.4, vc.z);
    scene.add(chimney);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.14, 8, 12), mWarn);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(vc.x, vc.y + 3.0, vc.z);
    scene.add(rim);
    const vl = new THREE.PointLight(0xf97316, 6, 9);
    vl.position.set(vc.x, vc.y + 3.6, vc.z);
    scene.add(vl);
  });
  const vbCount = 120;
  const vbPos = new Float32Array(vbCount * 3);
  for (let i = 0; i < vbCount; i++) {
    const v = ventCoords[i % ventCoords.length];
    vbPos[i * 3] = v.x + (Math.random() - 0.5) * 0.9;
    vbPos[i * 3 + 1] = v.y + 3.0 + Math.random() * 11;
    vbPos[i * 3 + 2] = v.z + (Math.random() - 0.5) * 0.9;
  }
  const vbGeo = new THREE.BufferGeometry();
  vbGeo.setAttribute('position', new THREE.BufferAttribute(vbPos, 3));
  const ventBubbles = new THREE.Points(
    vbGeo,
    new THREE.PointsMaterial({ map: glowTex, color: 0x99f6e4, size: 0.42, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  scene.add(ventBubbles);

  // === 5. KELP FOREST & BRANCHING BIOLUMINESCENT CORAL ===
  const kelps: THREE.Group[] = [];
  for (let i = 0; i < 24; i++) {
    const x = (i % 2 === 0 ? -1 : 1) * (5.5 + (i % 5) * 2.4);
    const z = -8 + (i * 1.65) % 34;
    const g = new THREE.Group();
    g.position.set(x, -13.6, z);
    const h = 4.5 + (i % 4) * 1.8;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, h, 6), mKelp);
    stalk.position.y = h / 2;
    g.add(stalk);
    for (let lf = 0; lf < 5; lf++) {
      const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.34, 3, 1), mKelp);
      blade.position.set((lf % 2 === 0 ? 1 : -1) * 0.42, 1.0 + lf * (h * 0.17), 0);
      blade.rotation.set(0.2, lf * 1.2, (lf % 2 === 0 ? -0.35 : 0.35));
      g.add(blade);
    }
    scene.add(g);
    kelps.push(g);

    if (i % 3 === 0) {
      const cg = new THREE.Group();
      cg.position.set(x * 0.85, -13.4, z + 1.2);
      for (let br = 0; br < 4; br++) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.1 + br * 0.35, 8), br % 2 === 0 ? mBio : mCoral);
        tube.position.set(Math.cos(br * 1.6) * 0.45, 0.55 + br * 0.15, Math.sin(br * 1.6) * 0.45);
        tube.rotation.z = Math.cos(br) * 0.28;
        cg.add(tube);
      }
      scene.add(cg);
    }
  }

  // === 6. ANIMATED DEEP-SEA LIFE (JELLYFISH, FISH SCHOOL, LEVIATHAN) ===
  const jellyfish: AnimatedWorldRefs['jellyfish'] = [];
  for (let i = 0; i < 6; i++) {
    const jg = new THREE.Group();
    const bell = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x22d3ee, emissiveIntensity: 1.35, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    jg.add(bell);
    for (let t = 0; t < 5; t++) {
      const tent = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.01, 1.9, 5), mBio);
      tent.position.set(Math.cos(t * 1.25) * 0.32, -0.95, Math.sin(t * 1.25) * 0.32);
      jg.add(tent);
    }
    const baseY = -6.5 + (i % 3) * 1.9;
    jg.position.set((i % 2 === 0 ? -1 : 1) * (6 + i * 1.3), baseY, 1 + i * 4.2);
    scene.add(jg);
    jellyfish.push({ group: jg, baseY, phase: i * 1.1 });
  }

  const fish: AnimatedWorldRefs['fish'] = [];
  const fMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.85 });
  for (let i = 0; i < 18; i++) {
    const fg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 6), fMat);
    body.rotation.x = Math.PI / 2;
    fg.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 3), fMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.34;
    fg.add(tail);
    scene.add(fg);
    fish.push({
      group: fg,
      angle: (i / 18) * Math.PI * 2,
      radius: 4.5 + (i % 4) * 1.6,
      speed: 0.45 + (i % 3) * 0.14,
      center: new THREE.Vector3((i % 2 === 0 ? -2 : 2), -8.2 + (i % 3) * 1.4, 8 + (i % 3) * 5),
      bobPhase: i * 0.7,
    });
  }

  // Articulated multi-segment Leviathan silhouette
  const leviathan = new THREE.Group();
  const leviathanSegments: THREE.Object3D[] = [];
  const levMat = new THREE.MeshBasicMaterial({ color: 0x030c14 });
  for (let s = 0; s < 9; s++) {
    const r = Math.max(0.45, 2.3 - Math.abs(s - 2) * 0.34);
    const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), levMat);
    seg.scale.set(1.4, 0.72, 0.85);
    seg.position.set(-s * 2.4, 0, 0);
    if (s === 0) {
      const eye1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), mBeacon);
      eye1.position.set(1.2, 0.25, 0.85);
      const eye2 = eye1.clone();
      eye2.position.z = -0.85;
      seg.add(eye1, eye2);
    }
    if (s === 1) {
      const finL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 4.8), levMat);
      finL.position.set(0, -0.3, 3.2); finL.rotation.y = -0.45;
      const finR = finL.clone(); finR.position.z = -3.2; finR.rotation.y = 0.45;
      seg.add(finL, finR);
    }
    if (s % 2 === 1) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), mBio);
      dot.position.set(0, 0.1, r * 0.78);
      seg.add(dot);
    }
    leviathan.add(seg);
    leviathanSegments.push(seg);
  }
  leviathan.position.set(-28, -2.5, 22);
  scene.add(leviathan);

  // === 7. EXTRACTION BEACON & OXYGEN REFILL RIGS ===
  const extractionMesh = new THREE.Group();
  extractionMesh.position.set(0, -13.6, -5);
  extractionMesh.add(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 0.7, 12), mHull));
  const beaconMast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 7.5, 10), mDarkMetal);
  beaconMast.position.y = 4;
  extractionMesh.add(beaconMast);
  const beaconCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), mBeacon);
  beaconCore.position.y = 8.1;
  extractionMesh.add(beaconCore);
  const exRing = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.12, 8, 28), mBeacon);
  exRing.rotation.x = Math.PI / 2;
  exRing.position.y = 0.65;
  extractionMesh.add(exRing);
  scene.add(extractionMesh);
  const exLight = new THREE.PointLight(0x22d3ee, 18, 22);
  exLight.position.set(0, -5.4, -5);
  scene.add(exLight);

  // Guiding Tether Buoy Cable running to the station
  for (let i = 0; i < 4; i++) {
    const bx = Math.sin(i * 1.1) * 1.8;
    const bz = -1 + i * 7.5;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.6, 8), mDarkMetal);
    post.position.set(bx, -12.3, bz);
    scene.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), mBeacon);
    bulb.position.set(bx, -10.8, bz);
    scene.add(bulb);
    const bl = new THREE.PointLight(0x22d3ee, 8, 13);
    bl.position.copy(bulb.position);
    scene.add(bl);
  }

  // Oxygen Refill Pads
  const refillPads = [new THREE.Vector3(4.2, -13.1, -2.5), new THREE.Vector3(-9.2, -12.8, 42)];
  refillPads.forEach((p) => {
    const rig = new THREE.Group();
    rig.position.copy(p);
    rig.add(new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.45, 16), mHull));
    const tankL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.8, 10), mBio);
    tankL.position.set(-0.6, 1.1, 0);
    const tankR = tankL.clone(); tankR.position.x = 0.6;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.08, 8, 24), mBio);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.28;
    rig.add(tankL, tankR, ring);
    scene.add(rig);
    const pl = new THREE.PointLight(0x2dd4bf, 10, 12);
    pl.position.set(p.x, p.y + 1.8, p.z);
    scene.add(pl);
  });

  // === 8. STATION BOREALIS-7 (DETAILED EXTERIOR & INTERIOR) ===
  const sz = 36;
  // Grated metal floor & ribbed vaulted roof
  addBox(28, 1, 52, 0, -13.5, sz + 18, mGrate);
  addBox(28, 1, 52, 0, -4.5, sz + 18, mHull);
  addBox(1, 9, 52, -13.5, -9, sz + 18, mRust);
  addBox(1, 9, 52, 13.5, -9, sz + 18, mRust);
  addBox(28, 9, 1, 0, -9, sz + 44, mHull);
  addBox(10, 9, 1, -8.5, -9, sz - 8, mHull);
  addBox(10, 9, 1, 8.5, -9, sz - 8, mHull);
  addBox(0.3, 4.6, 14, -12.8, -8.8, sz + 12, mGlass); // Lab viewport

  // Structural rib arches inside station
  for (let rz = sz - 6; rz <= sz + 40; rz += 6.5) {
    addBox(26, 0.55, 0.75, 0, -5.2, rz, mDarkMetal);
    addBox(0.75, 8.5, 0.75, -12.7, -9, rz, mDarkMetal);
    addBox(0.75, 8.5, 0.75, 12.7, -9, rz, mDarkMetal);
  }

  // External ballast tanks & scaffolding trusses on facade
  for (const sx of [-11, 11]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 9, 14), mRust);
    tank.position.set(sx, -8.5, sz - 10);
    scene.add(tank);
  }

  // Glowing "BOREALIS-7" signage banner right above the airlock!
  const signTex = createSignTexture('BOREALIS-7', 'DEEP TRENCH RESEARCH FACILITY // SECTOR 04');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.8), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, -4.6, sz - 8.65);
  sign.rotation.y = Math.PI;
  scene.add(sign);

  // Exterior warning beacons flanking airlock
  for (const sx of [-4.2, 4.2]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), mWarn);
    b.position.set(sx, -5.8, sz - 8.8);
    scene.add(b);
  }
  const facadeSpot = new THREE.PointLight(0x38bdf8, 18, 22);
  facadeSpot.position.set(0, -6.2, sz - 12.5);
  scene.add(facadeSpot);

  // Sliding Dual-Leaf Blast Doors (Main & Restricted Wing)
  const mainDoorLeft = addBox(3.5, 7.6, 0.65, -1.75, -9.5, sz - 8, mHull);
  const mainDoorRight = addBox(3.5, 7.6, 0.65, 1.75, -9.5, sz - 8, mHull);
  const innerDoorLeft = addBox(3.5, 7.6, 0.65, -1.75, -9.5, sz + 22, mRust);
  const innerDoorRight = addBox(3.5, 7.6, 0.65, 1.75, -9.5, sz + 22, mRust);
  // Door wheel emblem
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.09, 8, 16), mWarn);
  wheel.position.set(0, 0, -0.45);
  mainDoorLeft.add(wheel);

  // Power Relay Switch & Glowing Conduit Cables running to door
  const relayMesh = new THREE.Group();
  relayMesh.position.set(6.2, -12.8, sz - 10.2);
  relayMesh.add(new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.4, 0.9), mRust));
  const relayIndicatorMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.8 });
  const ind = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), relayIndicatorMat);
  ind.position.set(0, 1.5, 0);
  relayMesh.add(ind);
  scene.add(relayMesh);

  const conduitMat = mCableOff.clone();
  const c1 = addBox(6.2, 0.2, 0.2, 3.1, -12.8, sz - 9.2, conduitMat);
  const c2 = addBox(0.2, 3.6, 0.2, 6.2, -11.4, sz - 9.2, conduitMat);
  const c3 = addBox(28, 0.2, 0.2, 0, -12.9, sz + 6, conduitMat);
  void c1; void c2; void c3;

  // Interior Research Lab Props: Desks + Glowing Terminal Screens
  const screen1 = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), new THREE.MeshBasicMaterial({ map: createScreenTexture('ARCHIVE LOG 04') }));
  const logConsoleMesh = new THREE.Group();
  logConsoleMesh.position.set(-5.2, -12.4, sz + 9.5);
  logConsoleMesh.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 1.3), mHull));
  screen1.position.set(0, 1.2, -0.4);
  screen1.rotation.y = Math.PI;
  logConsoleMesh.add(screen1);
  scene.add(logConsoleMesh);

  const screen2 = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), new THREE.MeshBasicMaterial({ map: createScreenTexture('SONAR ECHO 09', '#fbbf24') }));
  const logConsole2Mesh = new THREE.Group();
  logConsole2Mesh.position.set(5.4, -12.4, sz + 3.5);
  logConsole2Mesh.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 1.2), mHull));
  screen2.position.set(0, 1.2, -0.4);
  screen2.rotation.y = Math.PI;
  logConsole2Mesh.add(screen2);
  scene.add(logConsole2Mesh);

  // Storage Crates & Fallen Debris
  for (const [cx, cz, ry] of [[-9.5, sz + 15, 0.4], [-8.2, sz + 16.5, -0.2], [9.5, sz + 12, 0.5], [10, sz + 17, 0.1]]) {
    const crate = addBox(1.8, 1.4, 1.6, cx, -12.3, cz, mRust);
    crate.rotation.y = ry;
  }

  // Specimen Containment Tank
  const tankGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 4.4, 16), mGlass);
  tankGlass.position.set(8.6, -10.8, sz + 8);
  scene.add(tankGlass);
  const specimenMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), mBio);
  specimenMesh.position.set(8.6, -11.1, sz + 8);
  scene.add(specimenMesh);

  // Access Keycard
  const keycardMesh = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.5), mBeacon);
  keycardMesh.position.set(7.2, -11.8, sz + 15.2);
  scene.add(keycardMesh);

  // Emergency Lights
  const emLight1 = new THREE.PointLight(0xfb923c, 0, 26);
  emLight1.position.set(0, -6.2, sz + 8);
  scene.add(emLight1);
  const emLight2 = new THREE.PointLight(0xfb923c, 0, 26);
  emLight2.position.set(0, -6.2, sz + 32);
  scene.add(emLight2);

  // === 9. FINAL DISCOVERY CHAMBER: ROTATING HOLO-REACTOR & BLACK-BOX ===
  const blackBoxMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), mBeacon);
  blackBoxMesh.position.set(0, -10.5, sz + 34);
  scene.add(blackBoxMesh);
  const holoRing = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.08, 10, 48), mBeacon);
  holoRing.position.copy(blackBoxMesh.position);
  scene.add(holoRing);
  const holoRing2 = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.06, 10, 48), mBio);
  holoRing2.position.copy(blackBoxMesh.position);
  holoRing2.rotation.x = Math.PI / 2;
  scene.add(holoRing2);
  const bbLight = new THREE.PointLight(0x22d3ee, 20, 24);
  bbLight.position.set(0, -9.8, sz + 34);
  scene.add(bbLight);

  return {
    caustics,
    kelps,
    jellyfish,
    fish,
    ventBubbles,
    ventBasePositions: new Float32Array(vbPos),
    leviathan,
    leviathanSegments,
    holoRing,
    holoRing2,
    powerConduits: [conduitMat],
    emLights: [emLight1, emLight2],
    mainDoorLeft,
    mainDoorRight,
    innerDoorLeft,
    innerDoorRight,
    relayIndicatorMat,
    extractionMesh,
    relayMesh,
    logConsoleMesh,
    logConsole2Mesh,
    keycardMesh,
    specimenMesh,
    blackBoxMesh,
    refillPads,
  };
}
