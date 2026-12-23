import * as THREE from 'three';
import { UnderwaterAudio } from './audio';
import { createDiverRig } from './diver';
import { platformAdapter } from './platform';
import { createGlowSpriteTexture } from './textures';
import { buildEchoesWorld } from './world';

type GameState = 'MENU' | 'PLAYING' | 'PAUSED' | 'INVENTORY' | 'COMPLETE' | 'GAME_OVER';

interface Interactable {
  id: string;
  mesh: THREE.Object3D;
  prompt: () => string;
  canUse: () => boolean;
  onUse: () => void;
  scannable: boolean;
  isObjective?: boolean;
}

const audio = new UnderwaterAudio();

const el = (id: string) => document.getElementById(id)!;
const hud = el('hud');
const vignette = el('vignette');
const screenMenu = el('screen-menu');
const screenPause = el('screen-pause');
const screenInv = el('screen-inv');
const screenComplete = el('screen-complete');
const screenOver = el('screen-gameover');
const objCodeEl = el('obj-code');
const objDistEl = el('obj-dist');
const objTitleEl = el('obj-title');
const depthChip = el('depth-chip');
const promptEl = el('prompt');
const notifEl = el('notification');
const audioLogEl = el('audiolog');
const barO2 = el('bar-o2');
const barSuit = el('bar-suit');
const barBat = el('bar-bat');
const invContent = el('inv-content');
const completeSummary = el('complete-summary');

let state: GameState = 'MENU';
let oxygen = 100;
let suit = 100;
let battery = 100;
let flashlightOn = true;
let powerRestored = false;
let hasKeycard = false;
let hasSpecimen = false;
let hasBlackBox = false;
let logFound = false;
let log2Found = false;
let reachedStation = false;
let mainDoorOpen = false;
let innerDoorOpen = false;
let silTriggered = false;
let silActive = false;
let elapsedTime = 0;
let notifTimer = 0;
let logTimer = 0;
let scanPulseTimer = 0;
let lowO2Pulse = 0;

const collectedNames: string[] = [];
const logNotes: string[] = [];

// Three.js Setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x03111c);
scene.fog = new THREE.FogExp2(0x041926, 0.022);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 180);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
el('app').appendChild(renderer.domElement);

// Layered Atmospheric Lighting
const hemi = new THREE.HemisphereLight(0x38bdf8, 0x061b26, 0.9);
scene.add(hemi);
const sunDir = new THREE.DirectionalLight(0x67e8f9, 1.2);
sunDir.position.set(-14, 34, -10);
scene.add(sunDir);

// Build Rich 3D World & Full Articulated Third-Person Diver Rig
const world = buildEchoesWorld(scene);
const diver = createDiverRig(scene);
diver.root.position.set(0, -9.2, 2.0);
// Subtle rim light following diver so character silhouette always pops crisply
const diverRim = new THREE.PointLight(0x67e8f9, 4.5, 8);
diverRim.position.set(0, 1.6, -1.6);
diver.root.add(diverRim);

// Marine Snow
const glowSprite = createGlowSpriteTexture();
const snowCount = 650;
const snowPos = new Float32Array(snowCount * 3);
for (let i = 0; i < snowCount; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 58;
  snowPos[i * 3 + 1] = -13 + Math.random() * 22;
  snowPos[i * 3 + 2] = -14 + Math.random() * 102;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const marineSnow = new THREE.Points(
  snowGeo,
  new THREE.PointsMaterial({ map: glowSprite, color: 0xa5f3fc, size: 0.24, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })
);
scene.add(marineSnow);

// Sleek 3D Expanding Horizontal Sonar Pulse Ring
const sonarRing = new THREE.Mesh(
  new THREE.TorusGeometry(1, 0.06, 12, 64),
  new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
);
sonarRing.rotation.x = Math.PI / 2;
sonarRing.visible = false;
scene.add(sonarRing);

// Interactables
const scanHighlights: THREE.Mesh[] = [];
const interactables: Interactable[] = [
  {
    id: 'extraction',
    mesh: world.extractionMesh,
    scannable: true,
    isObjective: true,
    prompt: () => (hasBlackBox ? '[E] Ascend & Complete Mission' : 'Recover Black-Box Data First'),
    canUse: () => true,
    onUse: () => {
      if (!hasBlackBox) { notify('Extraction denied: recover the black-box core first.'); return; }
      diver.setAction('INTERACT', 1.1);
      audio.chime();
      setState('COMPLETE');
      completeSummary.innerHTML =
        `Mission Time: <b>${(elapsedTime / 60).toFixed(1)} min</b><br/>` +
        `Salvage Recovered: <b>${collectedNames.length}</b><br/>` +
        `Audio Logs Discovered: <b>${logNotes.length} / 2</b><br/><br/><i>The ocean remembers everything.</i>`;
      platformAdapter.reportScore(1000 + collectedNames.length * 250 + logNotes.length * 150);
    },
  },
  {
    id: 'relay',
    mesh: world.relayMesh,
    scannable: true,
    isObjective: true,
    prompt: () => (powerRestored ? 'Power Online' : '[E] Restore Emergency Power'),
    canUse: () => !powerRestored,
    onUse: () => {
      diver.setAction('INTERACT', 1.0);
      powerRestored = true;
      mainDoorOpen = true;
      world.relayIndicatorMat.color.setHex(0x34d399);
      world.relayIndicatorMat.emissive.setHex(0x10b981);
      world.powerConduits.forEach((m) => { m.color.setHex(0x22d3ee); m.emissive.setHex(0x06b6d4); });
      world.emLights.forEach((l) => { l.intensity = 18; });
      audio.powerRumble();
      notify('EMERGENCY POWER RESTORED — Bulkhead Unlocked!');
      updateObjective();
    },
  },
  {
    id: 'audiolog',
    mesh: world.logConsoleMesh,
    scannable: true,
    isObjective: true,
    prompt: () => '[E] Play Log 04: Dr. Mara Lin',
    canUse: () => true,
    onUse: () => {
      diver.setAction('INTERACT', 1.1);
      if (!logFound) {
        logFound = true;
        logNotes.push('Log 04 — Dr. Mara Lin: "The trench answered back using our own voices."');
      }
      audio.ping(720, 0.65, 0.14);
      audioLogEl.innerHTML = '<b>Log 04 — The Hum</b> · Dr. Mara Lin<br/>"The trench didn\'t just reflect our sonar. It answered back using our own voices. We locked the black-box inside the rear chamber before cutting power."';
      audioLogEl.classList.remove('hidden');
      logTimer = 9;
      updateObjective();
    },
  },
  {
    id: 'audiolog2',
    mesh: world.logConsole2Mesh,
    scannable: true,
    prompt: () => '[E] Play Log 09: Chief Eng. Okafor',
    canUse: () => true,
    onUse: () => {
      diver.setAction('INTERACT', 1.1);
      if (!log2Found) {
        log2Found = true;
        logNotes.push('Log 09 — Eng. Okafor: "The keycard fell near the eastern cargo crates."');
      }
      audio.ping(640, 0.65, 0.14);
      audioLogEl.innerHTML = '<b>Log 09 — Lockdown</b> · Chief Eng. Okafor<br/>"Emergency seals held, barely. My restricted wing keycard dropped near the eastern cargo crates by the tank."';
      audioLogEl.classList.remove('hidden');
      logTimer = 9;
    },
  },
  {
    id: 'keycard',
    mesh: world.keycardMesh,
    scannable: true,
    prompt: () => '[E] Collect Restricted Keycard',
    canUse: () => !hasKeycard,
    onUse: () => {
      diver.setAction('INTERACT', 0.9);
      hasKeycard = true;
      innerDoorOpen = true;
      world.keycardMesh.visible = false;
      collectedNames.push('Restricted Wing Keycard');
      audio.chime();
      notify('KEYCARD ACQUIRED — Rear Chamber Bulkhead Opening!');
    },
  },
  {
    id: 'specimen',
    mesh: world.specimenMesh,
    scannable: true,
    prompt: () => '[E] Collect Bioluminescent Core',
    canUse: () => !hasSpecimen,
    onUse: () => {
      diver.setAction('INTERACT', 0.9);
      hasSpecimen = true;
      world.specimenMesh.visible = false;
      collectedNames.push('Bioluminescent Core');
      audio.chime();
      notify('COLLECTED: Bioluminescent Core (1.4 Hz pulse)');
    },
  },
  {
    id: 'blackbox',
    mesh: world.blackBoxMesh,
    scannable: true,
    isObjective: true,
    prompt: () => '[E] Recover Borealis-7 Black-Box',
    canUse: () => !hasBlackBox,
    onUse: () => {
      diver.setAction('INTERACT', 1.2);
      hasBlackBox = true;
      world.blackBoxMesh.visible = false;
      collectedNames.push('Borealis-7 Black-Box');
      audio.chime();
      notify('BLACK-BOX SECURED — Return to Extraction Beacon!');
      scene.fog = new THREE.FogExp2(0x031824, 0.019);
      updateObjective();
    },
  },
];

function getObjectiveTargetPos(): THREE.Vector3 {
  if (!reachedStation) return new THREE.Vector3(0, -10, 28);
  if (!powerRestored) return world.relayMesh.position;
  if (!logFound) return world.logConsoleMesh.position;
  if (!hasBlackBox) return world.blackBoxMesh.position;
  return world.extractionMesh.position;
}

function notify(msg: string): void {
  notifEl.textContent = msg;
  notifEl.classList.remove('hidden');
  notifTimer = 4.2;
}

function updateObjective(): void {
  if (!reachedStation) { objCodeEl.textContent = 'OBJECTIVE 01'; objTitleEl.textContent = 'Reach Station Borealis-7'; }
  else if (!powerRestored) { objCodeEl.textContent = 'OBJECTIVE 02'; objTitleEl.textContent = 'Restore Emergency Power'; }
  else if (!logFound) { objCodeEl.textContent = 'OBJECTIVE 03'; objTitleEl.textContent = 'Play Archive Log 04'; }
  else if (!hasBlackBox) { objCodeEl.textContent = 'OBJECTIVE 04'; objTitleEl.textContent = 'Recover Black-Box Core'; }
  else { objCodeEl.textContent = 'OBJECTIVE 05'; objTitleEl.textContent = 'Return to Extraction Beacon'; }
}

function triggerScan(): void {
  if (state !== 'PLAYING' || scanPulseTimer > 0) return;
  diver.setAction('SCAN', 1.15);
  audio.ping(1180, 1.0, 0.16);
  scanPulseTimer = 2.6;
  sonarRing.position.copy(diver.root.position).y += 0.4;
  sonarRing.scale.setScalar(0.8);
  sonarRing.visible = true;

  scanHighlights.forEach((h) => scene.remove(h));
  scanHighlights.length = 0;

  let count = 0;
  interactables.forEach((it) => {
    if (!it.scannable || !it.mesh.visible) return;
    if (it.mesh.position.distanceTo(diver.root.position) > 44) return;
    count++;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.88, 24),
      new THREE.MeshBasicMaterial({ color: it.isObjective ? 0xfbbf24 : 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthTest: false })
    );
    ring.position.copy(it.mesh.position);
    ring.lookAt(camera.position);
    scene.add(ring);
    scanHighlights.push(ring);
  });
  notify(`SONAR PULSE: ${count} signature${count === 1 ? '' : 's'} detected`);
}

function safePointerLock(): void {
  try {
    const p = renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch { /* ignore */ }
}

function setState(next: GameState): void {
  state = next;
  screenMenu.classList.toggle('hidden', next !== 'MENU');
  hud.classList.toggle('hidden', next !== 'PLAYING');
  screenPause.classList.toggle('hidden', next !== 'PAUSED');
  screenInv.classList.toggle('hidden', next !== 'INVENTORY');
  screenComplete.classList.toggle('hidden', next !== 'COMPLETE');
  screenOver.classList.toggle('hidden', next !== 'GAME_OVER');

  if (next === 'PLAYING') safePointerLock();
  else { try { document.exitPointerLock?.(); } catch { /* ignore */ } }

  if (next === 'INVENTORY') {
    invContent.innerHTML =
      `<p><b>Salvage (${collectedNames.length}):</b></p><ul>${collectedNames.length ? collectedNames.map((n) => `<li>${n}</li>`).join('') : '<li>None yet</li>'}</ul>` +
      `<p><b>Audio Logs (${logNotes.length}/2):</b></p><ul>${logNotes.length ? logNotes.map((n) => `<li>${n}</li>`).join('') : '<li>None discovered yet</li>'}</ul>`;
  }
  expose();
}

// Camera orbit angles (third-person behind diver looking toward +Z)
let camYaw = 0; // 0 = looking along +Z (toward Borealis-7!)
let camPitch = 0.22;
let diverFacingYaw = 0;
let diverSpeedNorm = 0;

function resetRun(): void {
  oxygen = 100; suit = 100; battery = 100; flashlightOn = true;
  powerRestored = false; hasKeycard = false; hasSpecimen = false; hasBlackBox = false;
  logFound = false; log2Found = false; reachedStation = false; mainDoorOpen = false; innerDoorOpen = false;
  silTriggered = false; silActive = false; elapsedTime = 0;
  collectedNames.length = 0; logNotes.length = 0;
  world.keycardMesh.visible = true; world.specimenMesh.visible = true; world.blackBoxMesh.visible = true;
  world.mainDoorLeft.position.x = -1.75; world.mainDoorRight.position.x = 1.75;
  world.innerDoorLeft.position.x = -1.75; world.innerDoorRight.position.x = 1.75;
  world.relayIndicatorMat.color.setHex(0xef4444); world.relayIndicatorMat.emissive.setHex(0xdc2626);
  world.powerConduits.forEach((m) => { m.color.setHex(0xef4444); m.emissive.setHex(0xdc2626); });
  world.emLights.forEach((l) => { l.intensity = 0; });
  world.leviathan.position.set(-28, -2.5, 22);
  diver.root.position.set(0, -9.2, 2.0);
  diver.root.rotation.set(0, 0, 0);
  camYaw = 0; camPitch = 0.22; diverFacingYaw = 0;
  updateObjective();
}

// Controls
const keys = new Set<string>();
let activeTarget: Interactable | null = null;

window.addEventListener('keydown', (e) => {
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (state === 'PLAYING') {
    if (e.code === 'KeyF') flashlightOn = !flashlightOn;
    else if (e.code === 'KeyQ') triggerScan();
    else if (e.code === 'KeyE' && activeTarget?.canUse()) activeTarget.onUse();
    else if (e.code === 'Tab') setState('INVENTORY');
    else if (e.code === 'Escape' || e.code === 'KeyP') setState('PAUSED');
  } else if (state === 'INVENTORY' && (e.code === 'Tab' || e.code === 'Escape')) setState('PLAYING');
  else if (state === 'PAUSED' && (e.code === 'Escape' || e.code === 'KeyP')) setState('PLAYING');
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

renderer.domElement.addEventListener('mousedown', (e) => {
  if (state !== 'PLAYING') return;
  audio.unlock();
  if (e.button === 2) { triggerScan(); return; }
  if (document.pointerLockElement !== renderer.domElement) safePointerLock();
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('mousemove', (e) => {
  if (state !== 'PLAYING') return;
  if (document.pointerLockElement === renderer.domElement || e.buttons === 1) {
    camYaw -= e.movementX * 0.004;
    camPitch = THREE.MathUtils.clamp(camPitch + e.movementY * 0.0035, -0.35, 0.95);
  }
});

// Buttons
el('btn-play').addEventListener('click', () => { audio.unlock(); resetRun(); setState('PLAYING'); platformAdapter.reportGameStart(); notify('OBJECTIVE 01 — Swim through the arch to Borealis-7'); });
el('btn-sound').addEventListener('click', () => { audio.unlock(); audio.setMuted(!audio.muted); el('btn-sound').textContent = audio.muted ? 'SOUND: OFF' : 'SOUND: ON'; });
el('btn-resume').addEventListener('click', () => setState('PLAYING'));
el('btn-restart').addEventListener('click', () => { resetRun(); setState('PLAYING'); });
el('btn-menu').addEventListener('click', () => setState('MENU'));
el('btn-close-inv').addEventListener('click', () => setState('PLAYING'));
el('btn-replay').addEventListener('click', () => { resetRun(); setState('PLAYING'); });
el('btn-complete-menu').addEventListener('click', () => setState('MENU'));
el('btn-retry').addEventListener('click', () => { resetRun(); setState('PLAYING'); });
el('btn-scan-hud').addEventListener('click', triggerScan);
el('btn-inv-hud').addEventListener('click', () => setState('INVENTORY'));
el('btn-pause-hud').addEventListener('click', () => setState('PAUSED'));

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function expose(): void {
  (window as unknown as Record<string, unknown>).__ECHOES_BELOW__ = { state, oxygen: Math.round(oxygen), powerRestored, hasBlackBox };
}

platformAdapter.init({
  onPause: () => { audio.setMuted(true); if (state === 'PLAYING') setState('PAUSED'); },
  onResume: () => { audio.setMuted(false); },
});
platformAdapter.reportLoading(100);
void platformAdapter.reportLoaded();

let lastTime = performance.now();
const desiredCamPos = new THREE.Vector3();
const lookTarget = new THREE.Vector3();

function animate(now: number): void {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const t = now * 0.001;

  // Scroll caustics & animate world life
  world.caustics.offset.x = (t * 0.03) % 1;
  world.caustics.offset.y = (t * 0.022) % 1;
  world.kelps.forEach((k, i) => { k.rotation.z = Math.sin(t * 1.15 + i * 0.8) * 0.14; });
  world.jellyfish.forEach((j) => {
    j.group.position.y = j.baseY + Math.sin(t * 0.9 + j.phase) * 0.7;
    const pulse = 1 + Math.sin(t * 2.4 + j.phase) * 0.08;
    j.group.scale.set(pulse, 1 / pulse, pulse);
  });
  world.fish.forEach((f) => {
    f.angle += dt * f.speed;
    const nx = f.center.x + Math.cos(f.angle) * f.radius;
    const nz = f.center.z + Math.sin(f.angle) * f.radius;
    const ny = f.center.y + Math.sin(t * 2.1 + f.bobPhase) * 0.35;
    f.group.lookAt(nx, ny, nz);
    f.group.position.set(nx, ny, nz);
  });
  const vbAttr = world.ventBubbles.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < vbAttr.count; i++) {
    let y = vbAttr.getY(i) + dt * (1.8 + (i % 4) * 0.3);
    if (y > 2) y = -10.5;
    vbAttr.setY(i, y);
  }
  vbAttr.needsUpdate = true;
  world.holoRing.rotation.z += dt * 0.5;
  world.holoRing.rotation.x += dt * 0.25;
  world.holoRing2.rotation.y -= dt * 0.65;
  world.blackBoxMesh.rotation.y += dt * 0.9;
  marineSnow.position.y = Math.sin(t * 0.2) * 0.65;
  world.leviathanSegments.forEach((seg, idx) => { seg.position.z = Math.sin(t * 2.2 - idx * 0.55) * (0.2 + idx * 0.14); });

  // Menu Hero Showcase: frames the full articulated 3D diver protagonist + Borealis-7!
  if (state === 'MENU') {
    diver.root.position.set(0, -9.2, 2.0);
    diver.root.rotation.y = Math.sin(t * 0.35) * 0.25;
    diver.update(dt, t, 0.05, 0, false, true);
    camera.position.set(Math.sin(t * 0.2) * 2.8, -7.8 + Math.sin(t * 0.4) * 0.3, -2.8);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, -8.3, 18);
    renderer.render(scene, camera);
    return;
  }

  if (state === 'PLAYING') {
    elapsedTime += dt;

    // Camera-relative movement along horizontal plane + 3D vertical swim
    const forward = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const right = new THREE.Vector3(-Math.cos(camYaw), 0, Math.sin(camYaw));
    const move = new THREE.Vector3();
    if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(forward);
    if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(forward);
    if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);
    const verticalInput = (keys.has('Space') ? 1 : 0) - ((keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC')) ? 1 : 0);
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');

    const isMoving = move.lengthSq() > 0.001;
    const speed = sprint ? 10.6 : 6.0;
    const targetSpeedNorm = isMoving || verticalInput !== 0 ? (sprint ? 1.0 : 0.65) : 0.0;
    diverSpeedNorm = THREE.MathUtils.lerp(diverSpeedNorm, targetSpeedNorm, Math.min(1, dt * 8));

    if (isMoving) {
      move.normalize();
      diver.root.position.addScaledVector(move, speed * dt);
      const targetYaw = Math.atan2(move.x, move.z);
      // Shortest-angle turn interpolation
      let diff = targetYaw - diverFacingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      diverFacingYaw += diff * Math.min(1, dt * 9);
      diver.root.rotation.y = diverFacingYaw;
    }
    if (verticalInput !== 0) {
      diver.root.position.y += verticalInput * 4.8 * dt;
    }

    // Bounds clamping
    diver.root.position.x = THREE.MathUtils.clamp(diver.root.position.x, -16, 16);
    diver.root.position.y = THREE.MathUtils.clamp(diver.root.position.y, -12.0, 2.0);
    diver.root.position.z = THREE.MathUtils.clamp(diver.root.position.z, -8, 74);

    // Update articulated character animation rig!
    diver.update(dt, t, diverSpeedNorm, verticalInput, sprint && (isMoving || verticalInput !== 0), flashlightOn);

    // Smooth Third-Person Over-the-Shoulder Follow Camera
    const camDist = sprint && isMoving ? 5.9 : 5.0;
    const horizDist = Math.cos(camPitch) * camDist;
    const camX = diver.root.position.x - Math.sin(camYaw) * horizDist;
    const camZ = diver.root.position.z - Math.cos(camYaw) * horizDist;
    const camY = Math.max(-12.2, diver.root.position.y + 1.45 + Math.sin(camPitch) * camDist * 0.72);
    desiredCamPos.set(camX, camY, camZ);
    camera.position.lerp(desiredCamPos, Math.min(1, dt * 9));
    lookTarget.set(diver.root.position.x, diver.root.position.y + 0.55, diver.root.position.z);
    camera.up.set(0, 1, 0);
    camera.lookAt(lookTarget);

    // Sprint FOV boost
    const targetFov = sprint && isMoving ? 75 : 68;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 6);
      camera.updateProjectionMatrix();
    }

    const depthMeters = Math.round(1420 + (diver.root.position.y < -8 ? (-8 - diver.root.position.y) * 14 : (diver.root.position.y + 8) * -10));
    depthChip.textContent = `DEPTH ${depthMeters}m`;
    objDistEl.textContent = `${Math.round(diver.root.position.distanceTo(getObjectiveTargetPos()))}m`;

    // Silhouette & Objective 01
    if (!silTriggered && diver.root.position.z > 8) {
      silTriggered = true; silActive = true;
      notify('...massive silhouette crossing the trench ahead.');
    }
    if (silActive) {
      world.leviathan.position.x += dt * 7.8;
      if (world.leviathan.position.x > 46) silActive = false;
    }
    if (!reachedStation && diver.root.position.z > 22) {
      reachedStation = true;
      audio.chime();
      notify('Station Borealis-7 reached. Restore emergency power!');
      updateObjective();
    }

    // Doors & flicker
    world.mainDoorLeft.position.x = THREE.MathUtils.lerp(world.mainDoorLeft.position.x, mainDoorOpen ? -5.1 : -1.75, dt * 2.2);
    world.mainDoorRight.position.x = THREE.MathUtils.lerp(world.mainDoorRight.position.x, mainDoorOpen ? 5.1 : 1.75, dt * 2.2);
    world.innerDoorLeft.position.x = THREE.MathUtils.lerp(world.innerDoorLeft.position.x, innerDoorOpen ? -5.1 : -1.75, dt * 2.2);
    world.innerDoorRight.position.x = THREE.MathUtils.lerp(world.innerDoorRight.position.x, innerDoorOpen ? 5.1 : 1.75, dt * 2.2);
    if (powerRestored) world.emLights[0].intensity = 15 + Math.sin(t * 16) * 3.5;

    // Sonar Pulse Wave
    if (scanPulseTimer > 0) {
      scanPulseTimer -= dt;
      const p = 1 - scanPulseTimer / 2.6;
      sonarRing.scale.setScalar(1 + p * 36);
      (sonarRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.42);
      if (scanPulseTimer <= 0) {
        sonarRing.visible = false;
        scanHighlights.forEach((h) => scene.remove(h));
        scanHighlights.length = 0;
      }
    }
    scanHighlights.forEach((h) => h.lookAt(camera.position));

    // Oxygen & Battery
    const refilling = world.refillPads.some((p) => p.distanceTo(diver.root.position) < 3.6);
    if (refilling) {
      oxygen = Math.min(100, oxygen + dt * 32);
      suit = Math.min(100, suit + dt * 15);
    } else {
      oxygen = Math.max(0, oxygen - dt * (sprint ? 1.45 : 0.72));
      if (oxygen <= 0) {
        suit = Math.max(0, suit - dt * 8);
        if (suit <= 0) setState('GAME_OVER');
      }
    }
    if (flashlightOn) {
      battery = Math.max(0, battery - dt * 0.5);
      if (battery <= 0) flashlightOn = false;
    } else battery = Math.min(100, battery + dt * 1.4);

    barO2.style.width = `${oxygen}%`;
    barSuit.style.width = `${suit}%`;
    barBat.style.width = `${battery}%`;

    if (oxygen < 25) {
      lowO2Pulse += dt;
      if (lowO2Pulse > 1.3) { lowO2Pulse = 0; audio.ping(190, 0.3, 0.14); }
      vignette.style.background = `radial-gradient(circle, transparent 52%, rgba(220,38,38,${0.18 + 0.12 * Math.sin(t * 5)}))`;
    } else vignette.style.background = 'none';

    activeTarget = null;
    let bestDist = 5.4;
    for (const it of interactables) {
      if (!it.mesh.visible || !it.canUse()) continue;
      const d = it.mesh.position.distanceTo(diver.root.position);
      if (d < bestDist) { bestDist = d; activeTarget = it; }
    }
    if (activeTarget) { promptEl.textContent = activeTarget.prompt(); promptEl.classList.remove('hidden'); }
    else promptEl.classList.add('hidden');

    if (notifTimer > 0) { notifTimer -= dt; if (notifTimer <= 0) notifEl.classList.add('hidden'); }
    if (logTimer > 0) { logTimer -= dt; if (logTimer <= 0) audioLogEl.classList.add('hidden'); }
  }

  renderer.render(scene, camera);
}

updateObjective();
expose();
requestAnimationFrame(animate);
