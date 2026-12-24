import * as THREE from 'three';
import { createGlowSpriteTexture } from './textures';

export type DiverAnimState = 'IDLE' | 'SWIM' | 'SPRINT' | 'INTERACT' | 'SCAN';

export interface DiverRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  flashlight: THREE.SpotLight;
  tankBubbles: THREE.Points;
  tankBubbleBase: Float32Array;
  scannerGlowMat: THREE.MeshStandardMaterial;
  setAction: (action: 'INTERACT' | 'SCAN', duration?: number) => void;
  update: (dt: number, time: number, speedNorm: number, verticalInput: number, sprinting: boolean, flashlightOn: boolean) => void;
}

/**
 * Fully articulated, hierarchically rigged 3D deep-sea diver protagonist.
 * Features neoprene suit, armored harness, dual oxygen tanks, hoses,
 * transparent reflective helmet visor, headlamp, handheld flashlight,
 * forearm sonar scanner, diving gloves, boots, swim fins, and smooth
 * procedural animation blending (Idle, Swim, Sprint, Vertical, Interact, Scan).
 */
export function createDiverRig(scene: THREE.Scene): DiverRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // PBR Materials
  const mSuit = new THREE.MeshStandardMaterial({ color: 0x16222c, roughness: 0.72, metalness: 0.14 });
  const mArmor = new THREE.MeshStandardMaterial({ color: 0x263946, roughness: 0.38, metalness: 0.65 });
  const mTrim = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, metalness: 0.25 }); // rescue amber
  const mTank = new THREE.MeshStandardMaterial({ color: 0xd1dbe2, roughness: 0.26, metalness: 0.85 });
  const mGlove = new THREE.MeshStandardMaterial({ color: 0x0f1820, roughness: 0.6, metalness: 0.2 });
  const mVisor = new THREE.MeshPhysicalMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.65,
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.78,
  });
  const mCyanGlow = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x22d3ee, emissiveIntensity: 2.0 });
  const scannerGlowMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.0 });

  // Pelvis / Belt
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.26, 12), mSuit);
  pelvis.position.y = 0;
  bodyPivot.add(pelvis);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 12), mArmor);
  belt.position.y = 0.05;
  bodyPivot.add(belt);
  // Weight belt pouches
  for (const bx of [-0.21, 0.21]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.14), mTrim);
    pouch.position.set(bx, 0.05, 0.14);
    bodyPivot.add(pouch);
  }

  // Torso (child of bodyPivot so chest leans/breathes naturally)
  const torso = new THREE.Group();
  torso.position.y = 0.14;
  bodyPivot.add(torso);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.24, 0.62, 14), mSuit);
  chest.position.y = 0.31;
  torso.add(chest);

  // Armored chest harness + glowing depth gauge
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.34), mArmor);
  plate.position.set(0, 0.36, 0.06);
  torso.add(plate);

  const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.05), mCyanGlow);
  gauge.position.set(0, 0.42, 0.23);
  torso.add(gauge);

  // Rescue amber shoulder straps
  for (const sx of [-0.17, 0.17]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.4), mTrim);
    strap.position.set(sx, 0.36, 0.0);
    torso.add(strap);
  }

  // Dual Oxygen Tanks on back
  for (const tx of [-0.14, 0.14]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.62, 12), mTank);
    tank.position.set(tx, 0.38, -0.27);
    torso.add(tank);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), mTrim);
    cap.position.set(tx, 0.69, -0.27);
    torso.add(cap);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.05, 12), mArmor);
    band.position.set(tx, 0.22, -0.27);
    torso.add(band);
  }
  const manifold = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.12), mArmor);
  manifold.position.set(0, 0.72, -0.27);
  torso.add(manifold);

  // Head & Diving Helmet
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0.02);
  torso.add(head);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 10, 18), mArmor);
  collar.rotation.x = Math.PI / 2;
  head.add(collar);

  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.23, 18, 14), mArmor);
  helmetShell.position.y = 0.19;
  head.add(helmetShell);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.2, Math.PI * 0.55), mVisor);
  visor.position.set(0, 0.19, 0.09);
  head.add(visor);

  const lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.11, 10), mTrim);
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 0.36, 0.2);
  head.add(lampHousing);

  const lampLens = new THREE.Mesh(new THREE.CircleGeometry(0.045, 10), mCyanGlow);
  lampLens.position.set(0, 0.36, 0.26);
  head.add(lampLens);

  // Left Arm (carries forearm sonar scanner)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 0.56, 0);
  torso.add(leftArm);
  const lPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mArmor);
  leftArm.add(lPauldron);
  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.34, 10), mSuit);
  lUpper.position.y = -0.17;
  leftArm.add(lUpper);

  const leftForearm = new THREE.Group();
  leftForearm.position.set(0, -0.34, 0);
  leftArm.add(leftForearm);
  const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.32, 10), mSuit);
  lFore.position.y = -0.16;
  leftForearm.add(lFore);
  const scannerPad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.045), scannerGlowMat);
  scannerPad.position.set(-0.04, -0.2, 0.07);
  leftForearm.add(scannerPad);
  const lGlove = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mGlove);
  lGlove.position.y = -0.34;
  leftForearm.add(lGlove);

  // Right Arm (carries handheld diver spotlight)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 0.56, 0);
  torso.add(rightArm);
  const rPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mArmor);
  rightArm.add(rPauldron);
  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.34, 10), mSuit);
  rUpper.position.y = -0.17;
  rightArm.add(rUpper);

  const rightForearm = new THREE.Group();
  rightForearm.position.set(0, -0.34, 0);
  rightArm.add(rightForearm);
  const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.32, 10), mSuit);
  rFore.position.y = -0.16;
  rightForearm.add(rFore);
  const rGlove = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mGlove);
  rGlove.position.y = -0.34;
  rightForearm.add(rGlove);
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.24, 10), mTrim);
  torch.rotation.x = Math.PI / 2;
  torch.position.set(0, -0.34, 0.14);
  rightForearm.add(torch);

  // Attached Flashlight Spotlight on right hand aiming forward + Volumetric Beam Cone
  const flashlight = new THREE.SpotLight(0xe0faff, 18, 48, Math.PI / 3.9, 0.42, 0.95);
  flashlight.position.set(0, -0.34, 0.26);
  flashlight.target.position.set(0, -0.34, 10);
  rightForearm.add(flashlight, flashlight.target);

  const beamGeo = new THREE.ConeGeometry(1.5, 7.0, 18, 1, true);
  beamGeo.translate(0, -3.5, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMesh = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0x99f6e4,
      transparent: true,
      opacity: 0.048,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  beamMesh.position.set(0, -0.34, 0.28);
  rightForearm.add(beamMesh);

  // Legs + Knees + Boots + Swim Flippers
  const buildLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.14, -0.12, 0);
    bodyPivot.add(hip);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.088, 0.42, 10), mSuit);
    thigh.position.y = -0.21;
    hip.add(thigh);
    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mArmor);
    kneePad.position.set(0, -0.42, 0.04);
    hip.add(kneePad);

    const shin = new THREE.Group();
    shin.position.set(0, -0.42, 0);
    hip.add(shin);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.42, 10), mSuit);
    calf.position.y = -0.21;
    shin.add(calf);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.24), mArmor);
    boot.position.set(0, -0.44, 0.06);
    shin.add(boot);
    const flipper = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.025, 0.44), mTrim);
    flipper.position.set(0, -0.46, 0.28);
    shin.add(flipper);
    return { hip, shin };
  };

  const left = buildLeg(-1);
  const right = buildLeg(1);

  // Exhaust Bubbles streaming from oxygen tank manifold
  const bCount = 26;
  const bPos = new Float32Array(bCount * 3);
  for (let i = 0; i < bCount; i++) {
    bPos[i * 3] = (Math.random() - 0.5) * 0.3;
    bPos[i * 3 + 1] = 0.8 + Math.random() * 2.2;
    bPos[i * 3 + 2] = -0.25 + (Math.random() - 0.5) * 0.25;
  }
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  const tankBubbles = new THREE.Points(
    bGeo,
    new THREE.PointsMaterial({
      map: createGlowSpriteTexture(),
      color: 0xcffafe,
      size: 0.18,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  torso.add(tankBubbles);

  scene.add(root);

  // Procedural Animation State Machine
  let actionType: 'INTERACT' | 'SCAN' | null = null;
  let actionTimer = 0;

  const setAction = (action: 'INTERACT' | 'SCAN', duration = 0.95) => {
    actionType = action;
    actionTimer = duration;
  };

  const lerp = THREE.MathUtils.lerp;

  const update = (dt: number, time: number, speedNorm: number, verticalInput: number, sprinting: boolean, flashlightOn: boolean) => {
    flashlight.visible = flashlightOn;
    beamMesh.visible = flashlightOn;

    if (actionTimer > 0) {
      actionTimer -= dt;
      if (actionTimer <= 0) actionType = null;
    }

    const blend = Math.min(1, dt * 8);
    const kickFreq = sprinting ? 9.5 : speedNorm > 0.1 ? 5.6 : 1.7;
    const kickAmp = sprinting ? 0.58 : speedNorm > 0.1 ? 0.36 : 0.11;

    // Lean torso forward while swimming + pitch gently with vertical motion
    const targetPitch = (sprinting ? 0.92 : speedNorm * 0.62) - verticalInput * 0.35;
    bodyPivot.rotation.x = lerp(bodyPivot.rotation.x, targetPitch, blend);
    bodyPivot.rotation.z = lerp(bodyPivot.rotation.z, Math.sin(time * kickFreq * 0.5) * 0.06 * speedNorm, blend);

    // Subtle breathing / floating bob
    bodyPivot.position.y = Math.sin(time * 2.1) * 0.07;

    // Head stabilizes forward against torso pitch
    head.rotation.x = lerp(head.rotation.x, -targetPitch * 0.55 + Math.sin(time * 1.4) * 0.04, blend);

    // Flutter-kick legs & knees
    const phaseL = Math.sin(time * kickFreq);
    const phaseR = Math.sin(time * kickFreq + Math.PI);
    left.hip.rotation.x = lerp(left.hip.rotation.x, phaseL * kickAmp, blend);
    left.shin.rotation.x = lerp(left.shin.rotation.x, Math.max(0, -phaseL) * 0.38 + 0.12, blend);
    right.hip.rotation.x = lerp(right.hip.rotation.x, phaseR * kickAmp, blend);
    right.shin.rotation.x = lerp(right.shin.rotation.x, Math.max(0, -phaseR) * 0.38 + 0.12, blend);

    // Right arm aims flashlight forward or reaches out on INTERACT
    if (actionType === 'INTERACT') {
      rightArm.rotation.x = lerp(rightArm.rotation.x, -1.65, dt * 12);
      rightForearm.rotation.x = lerp(rightForearm.rotation.x, -0.2, dt * 12);
    } else {
      rightArm.rotation.x = lerp(rightArm.rotation.x, -1.15 - targetPitch * 0.55 + Math.sin(time * 2.2) * 0.06, blend);
      rightForearm.rotation.x = lerp(rightForearm.rotation.x, -0.28, blend);
    }

    // Left arm swings naturally or raises sonar scanner on SCAN
    if (actionType === 'SCAN') {
      leftArm.rotation.x = lerp(leftArm.rotation.x, -1.45, dt * 12);
      leftArm.rotation.z = lerp(leftArm.rotation.z, 0.35, dt * 12);
      leftForearm.rotation.x = lerp(leftForearm.rotation.x, -0.65, dt * 12);
      scannerGlowMat.emissiveIntensity = 3.2 + Math.sin(time * 18) * 1.0;
    } else {
      leftArm.rotation.x = lerp(leftArm.rotation.x, phaseR * (0.28 + speedNorm * 0.25) - 0.18, blend);
      leftArm.rotation.z = lerp(leftArm.rotation.z, -0.18 - (1 - speedNorm) * 0.12, blend);
      leftForearm.rotation.x = lerp(leftForearm.rotation.x, -0.35, blend);
      scannerGlowMat.emissiveIntensity = 0.85;
    }

    // Rising tank exhaust bubbles
    const attr = tankBubbles.geometry.attributes.position as THREE.BufferAttribute;
    const rate = sprinting ? 2.4 : 1.15;
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) + dt * rate;
      if (y > 2.9) y = 0.72;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;
  };

  return {
    root,
    bodyPivot,
    torso,
    head,
    leftArm,
    leftForearm,
    rightArm,
    rightForearm,
    leftLeg: left.hip,
    leftShin: left.shin,
    rightLeg: right.hip,
    rightShin: right.shin,
    flashlight,
    tankBubbles,
    tankBubbleBase: new Float32Array(bPos),
    scannerGlowMat,
    setAction,
    update,
  };
}
