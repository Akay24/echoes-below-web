import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeTex(c: HTMLCanvasElement, repeatX = 1, repeatY = 1, isColor = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface PBRSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createSandTextures(): PBRSet {
  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#0d2630';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  // Rippled ocean floor dunes
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin((y / 512) * Math.PI * 12);
    const v = Math.floor(24 + wave * 12);
    ctx.fillStyle = `rgb(${Math.floor(v * 0.48)}, ${Math.floor(v * 1.45)}, ${Math.floor(v * 1.8)})`;
    ctx.fillRect(0, y, 512, 2);
    const bv = Math.floor(128 + wave * 70);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, 512, 2);
  }
  // Organic sand grains & pebbles
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = Math.random() * 2.2;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(62,140,165,0.18)' : 'rgba(5,16,22,0.28)';
    ctx.fillRect(x, y, r, r);
    bctx.fillStyle = Math.random() > 0.5 ? 'rgba(220,220,220,0.22)' : 'rgba(40,40,40,0.25)';
    bctx.fillRect(x, y, r, r);
  }
  return { map: finalizeTex(c, 8, 12, true), bumpMap: finalizeTex(b, 8, 12, false) };
}

export function createRockTextures(): PBRSet {
  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#14242d';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, 512, 512);

  // Layered basalt strata
  for (let i = 0; i < 42; i++) {
    const y = Math.random() * 512;
    const h = 6 + Math.random() * 28;
    const lum = 18 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${lum}, ${lum + 14}, ${lum + 22})`;
    ctx.fillRect(0, y, 512, h);
    const bl = 70 + Math.floor(Math.random() * 130);
    bctx.fillStyle = `rgb(${bl},${bl},${bl})`;
    bctx.fillRect(0, y, 512, h);
  }
  // Vertical fractures
  for (let i = 0; i < 80; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.strokeStyle = 'rgba(4,10,14,0.65)';
    ctx.lineWidth = 1 + Math.random() * 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 40, y + 40 + Math.random() * 80);
    ctx.stroke();
    bctx.strokeStyle = 'rgba(15,15,15,0.85)';
    bctx.lineWidth = 2 + Math.random() * 3;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + (Math.random() - 0.5) * 40, y + 40 + Math.random() * 80);
    bctx.stroke();
  }
  return { map: finalizeTex(c, 3, 2, true), bumpMap: finalizeTex(b, 3, 2, false) };
}

export function createHullTextures(rusty = false): PBRSet {
  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(512, 512);
  ctx.fillStyle = rusty ? '#3a4248' : '#2f4552';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, 512, 512);

  // Subtle brushed metal streaks
  for (let i = 0; i < 900; i++) {
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, 512, 1 + Math.random() * 2);
  }
  // Panel grid seams
  const step = 128;
  ctx.strokeStyle = '#0e1920';
  ctx.lineWidth = 4;
  bctx.strokeStyle = '#202020';
  bctx.lineWidth = 6;
  for (let x = 0; x <= 512; x += step) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
    bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x, 512); bctx.stroke();
  }
  for (let y = 0; y <= 512; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(512, y); bctx.stroke();
  }
  // Rivets around every panel
  for (let px = 0; px < 512; px += step) {
    for (let py = 0; py < 512; py += step) {
      for (let r = 16; r < step; r += 32) {
        const pts = [[px + r, py + 12], [px + r, py + step - 12], [px + 12, py + r], [px + step - 12, py + r]];
        for (const [rx, ry] of pts) {
          ctx.fillStyle = '#5c7280';
          ctx.beginPath(); ctx.arc(rx, ry, 3.2, 0, Math.PI * 2); ctx.fill();
          bctx.fillStyle = '#ececec';
          bctx.beginPath(); bctx.arc(rx, ry, 3.5, 0, Math.PI * 2); bctx.fill();
        }
      }
    }
  }
  // Hazard stripe along bottom seam
  if (!rusty) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 468, 512, 22); ctx.clip();
    ctx.fillStyle = '#b45309';
    ctx.fillRect(0, 468, 512, 22);
    ctx.fillStyle = '#12181c';
    for (let x = -32; x < 544; x += 36) {
      ctx.beginPath(); ctx.moveTo(x, 468); ctx.lineTo(x + 18, 468); ctx.lineTo(x + 2, 490); ctx.lineTo(x - 16, 490); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // Corrosion streaks
  const rustCount = rusty ? 160 : 40;
  for (let i = 0; i < rustCount; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 10 + Math.random() * 34;
    const h = 18 + Math.random() * 68;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, Math.max(w, h) * 0.6);
    grad.addColorStop(0, rusty ? 'rgba(130,58,24,0.68)' : 'rgba(120,62,28,0.28)');
    grad.addColorStop(1, 'rgba(90,40,20,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - w, y - h, w * 2, h * 2);
  }
  return { map: finalizeTex(c, 3, 2, true), bumpMap: finalizeTex(b, 3, 2, false) };
}

export function createGrateTexture(): PBRSet {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#0e181e'; ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#303030'; bctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#36505e'; ctx.lineWidth = 5;
  bctx.strokeStyle = '#d4d4d4'; bctx.lineWidth = 6;
  for (let i = -256; i < 512; i += 24) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 256, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i + 256, 0); ctx.lineTo(i, 256); ctx.stroke();
    bctx.beginPath(); bctx.moveTo(i, 0); bctx.lineTo(i + 256, 256); bctx.stroke();
    bctx.beginPath(); bctx.moveTo(i + 256, 0); bctx.lineTo(i, 256); bctx.stroke();
  }
  return { map: finalizeTex(c, 6, 10, true), bumpMap: finalizeTex(b, 6, 10, false) };
}

export function createCausticsTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(110, 235, 255, 0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 38; i++) {
    const cx = Math.random() * 256;
    const cy = Math.random() * 256;
    const r = 16 + Math.random() * 34;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2; a += 0.3) {
      const rr = r + Math.sin(a * 4 + i) * 7;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  return finalizeTex(c, 10, 14, true);
}

export function createSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);
  ctx.fillStyle = '#0b1e29';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 1004, 236);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(28, 28, 24, 200);
  ctx.fillRect(972, 28, 24, 200);
  ctx.fillStyle = '#e0fbff';
  ctx.font = 'bold 92px -apple-system, BlinkMacSystemFont, Segoe UI, Arial';
  ctx.textAlign = 'center';
  ctx.fillText(title, 512, 134);
  ctx.fillStyle = '#67e8f9';
  ctx.font = '600 34px monospace';
  ctx.fillText(subtitle, 512, 198);
  return finalizeTex(c, 1, 1, true);
}

export function createScreenTexture(label: string, accent = '#22d3ee'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 160);
  ctx.fillStyle = '#03131d';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 148);
  ctx.fillStyle = accent;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(label, 18, 34);
  // Sonar / waveform readout
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 18; x < 238; x += 6) {
    const y = 94 + Math.sin(x * 0.11) * 20 + Math.cos(x * 0.27) * 8;
    if (x === 18) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(180,245,255,0.65)';
  ctx.font = '12px monospace';
  ctx.fillText('DEPTH: 1420m  SIGNAL: ECHO', 18, 138);
  return finalizeTex(c, 1, 1, true);
}

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(210, 250, 255, 1)');
  g.addColorStop(0.35, 'rgba(80, 220, 240, 0.55)');
  g.addColorStop(1, 'rgba(20, 120, 160, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return finalizeTex(c, 1, 1, true);
}
