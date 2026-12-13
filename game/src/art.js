// Procedural art for The Ninth Tide: textured reef tiles and distinct class silhouettes.
// No image assets — every shell, crack and harpoon is drawn with canvas paths, seeded per tile
// so the board is stable between frames and screenshots.

export function hashSeed(a, b, c) {
  let h = (a * 374761393 + b * 668265263 + c * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0; h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
function rngFor(col, row, salt) {
  let s = (col * 1000003 + row * 9176 + salt * 131) >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

const SAND = ['#d9bd8a', '#cdb07c', '#e3c894', '#c4a671'];
const BASIN = ['#b49b6d', '#a98e60', '#bda678'];
const GRASS = ['#7fae7a', '#74a26e', '#8ab884'];

export function drawTile(ctx, x, y, s, ch, col, row, submerged, time, coverHp) {
  const r = rngFor(col, row, 7);
  const checker = (col + row) % 2 === 0;
  let base = SAND[Math.floor(r() * SAND.length)];
  if (ch === ',') base = BASIN[Math.floor(r() * BASIN.length)];
  if (ch === 'g') base = GRASS[Math.floor(r() * GRASS.length)];
  if (ch === '~') base = '#1d6f8e';
  if (ch === '^') base = checker ? '#c9b18c' : '#bfa67f';
  if (ch === 'S') base = '#9db8b4';
  ctx.fillStyle = base; ctx.fillRect(x, y, s, s);
  if (checker && ch !== '~') { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x, y, s, s); }

  // sand speckle + tiny pebbles on every dry tile: no plain tiles anywhere
  for (let i = 0; i < 26; i++) {
    const px = x + r() * s, py = y + r() * s;
    ctx.fillStyle = r() > 0.5 ? 'rgba(90,64,32,0.20)' : 'rgba(255,246,220,0.35)';
    ctx.fillRect(px, py, 2, 2);
  }
  // cracks
  ctx.strokeStyle = 'rgba(96,70,40,0.35)'; ctx.lineWidth = 1;
  for (let i = 0; i < 2; i++) {
    let px = x + 6 + r() * (s - 12), py = y + 6 + r() * (s - 12);
    ctx.beginPath(); ctx.moveTo(px, py);
    for (let k = 0; k < 3; k++) { px += (r() - 0.5) * 16; py += (r() - 0.5) * 16; ctx.lineTo(px, py); }
    ctx.stroke();
  }
  // shells
  for (let i = 0; i < 2; i++) {
    if (r() < 0.45) continue;
    const px = x + 8 + r() * (s - 16), py = y + 8 + r() * (s - 16);
    ctx.fillStyle = r() > 0.5 ? '#f2e3d5' : '#e8b7c8';
    ctx.beginPath(); ctx.arc(px, py, 3.4, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,80,80,0.5)'; ctx.stroke();
  }

  if (ch === 'g') { // seagrass blades
    for (let i = 0; i < 14; i++) {
      const px = x + 4 + r() * (s - 8), py = y + s - 4 - r() * 10, h = 12 + r() * 18;
      ctx.strokeStyle = r() > 0.4 ? '#3f7d4a' : '#57a05e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + Math.sin(time / 700 + px) * 3, py - h * 0.6, px + (r() - 0.5) * 8, py - h);
      ctx.stroke();
    }
  }
  if (ch === '^') { // stone steps: three treads with worn edges
    for (let i = 0; i < 3; i++) {
      const yy = y + 8 + i * ((s - 16) / 3);
      ctx.fillStyle = i % 2 ? 'rgba(70,52,30,0.18)' : 'rgba(255,244,214,0.20)';
      ctx.fillRect(x + 5, yy, s - 10, (s - 16) / 3 - 2);
      ctx.fillStyle = 'rgba(60,44,24,0.55)'; ctx.fillRect(x + 5, yy + (s - 16) / 3 - 3, s - 10, 2);
    }
    ctx.strokeStyle = 'rgba(60,44,24,0.6)'; ctx.lineWidth = 2; ctx.strokeRect(x + 4, y + 4, s - 8, s - 8);
  }
  if (ch === 'W') { // ruin wall: brick courses, moss, broken top
    ctx.fillStyle = '#8a7a68'; ctx.fillRect(x + 2, y + 6, s - 4, s - 8);
    ctx.fillStyle = '#776652'; ctx.fillRect(x + 2, y + 6, s - 4, 8);
    ctx.strokeStyle = 'rgba(40,30,20,0.55)'; ctx.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + 2, y + 6 + i * (s - 14) / 4); ctx.lineTo(x + s - 2, y + 6 + i * (s - 14) / 4); ctx.stroke(); }
    for (let i = 0; i < 5; i++) {
      const bx = x + 6 + r() * (s - 12);
      ctx.beginPath(); ctx.moveTo(bx, y + 8 + r() * (s - 20)); ctx.lineTo(bx, y + 20 + r() * (s - 28)); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(70,140,80,0.65)';
    for (let i = 0; i < 7; i++) ctx.beginPath(), ctx.arc(x + 6 + r() * (s - 12), y + 8 + r() * (s - 16), 3 + r() * 4, 0, 7), ctx.fill();
    ctx.fillStyle = '#a08a70';
    ctx.beginPath(); ctx.moveTo(x + 2, y + 8); ctx.lineTo(x + s * 0.35, y + 1); ctx.lineTo(x + s * 0.6, y + 7); ctx.lineTo(x + s - 2, y + 2); ctx.lineTo(x + s - 2, y + 9); ctx.lineTo(x + 2, y + 9); ctx.closePath(); ctx.fill();
  }
  if (ch === 'R') { // reef rock cluster (destructible cover)
    const hurt = coverHp !== undefined && coverHp < 14;
    const rocks = [[0.32, 0.62, 0.30], [0.62, 0.55, 0.36], [0.48, 0.36, 0.26]];
    for (const [fx, fy, fr] of rocks) {
      const cx = x + fx * s, cy = y + fy * s, rad = fr * s;
      ctx.fillStyle = hurt ? '#7d7468' : '#8d8272';
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2, rr = rad * (0.75 + hashSeed(col * 9 + i, row, fx * 100) * 0.4);
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.8;
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(40,32,22,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = 'rgba(255,240,210,0.35)';
      ctx.beginPath(); ctx.ellipse(cx - rad * 0.3, cy - rad * 0.35, rad * 0.4, rad * 0.2, -0.5, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#e88bb0';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x + 8 + r() * (s - 16), y + 10 + r() * (s - 20), 2.4, 0, 7); ctx.fill(); }
    if (hurt) { ctx.strokeStyle = 'rgba(30,20,14,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 12, y + 10); ctx.lineTo(x + s / 2, y + s / 2); ctx.lineTo(x + s - 14, y + s - 12); ctx.stroke(); }
  }
  if (ch === 'C') { // living coral: branching fans in pink/orange/violet
    const cols = ['#f2708a', '#f59a4e', '#b478e0'];
    for (let b = 0; b < 4; b++) {
      const bx = x + 10 + r() * (s - 20), by = y + s - 8;
      ctx.strokeStyle = cols[b % 3]; ctx.lineCap = 'round';
      const branch = (px, py, ang, len, w, depth) => {
        if (depth === 0 || len < 4) { ctx.fillStyle = '#ffd9e2'; ctx.beginPath(); ctx.arc(px, py, 2.6, 0, 7); ctx.fill(); return; }
        const nx = px + Math.cos(ang) * len, ny = py + Math.sin(ang) * len;
        ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nx, ny); ctx.stroke();
        branch(nx, ny, ang - 0.45 - r() * 0.3, len * 0.72, Math.max(1, w - 1.4), depth - 1);
        branch(nx, ny, ang + 0.45 + r() * 0.3, len * 0.72, Math.max(1, w - 1.4), depth - 1);
      };
      branch(bx, by, -Math.PI / 2 + (r() - 0.5) * 0.5, 13 + r() * 7, 4.5, 3);
    }
    if (coverHp !== undefined && coverHp < 10) {
      ctx.fillStyle = 'rgba(60,50,50,0.45)'; ctx.fillRect(x + 6, y + s - 14, s - 12, 8);
    }
  }
  if (ch === 'S') { // tide spire: crystal monolith with rune ring
    ctx.fillStyle = 'rgba(30,60,66,0.35)';
    ctx.beginPath(); ctx.ellipse(x + s / 2, y + s - 9, s * 0.34, 7, 0, 0, 7); ctx.fill();
    const cx = x + s / 2;
    const grad = ctx.createLinearGradient(x, y, x + s, y);
    grad.addColorStop(0, '#3d8f96'); grad.addColorStop(0.5, '#7fd8dc'); grad.addColorStop(1, '#2c6e78');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - 13, y + s - 10); ctx.lineTo(cx - 7, y + 18); ctx.lineTo(cx, y + 4);
    ctx.lineTo(cx + 8, y + 18); ctx.lineTo(cx + 14, y + s - 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(16,50,58,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 2, y + 12); ctx.lineTo(cx - 5, y + s - 14); ctx.stroke();
    ctx.strokeStyle = `rgba(140,240,240,${0.55 + Math.sin(time / 400 + col) * 0.3})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, y + s - 10, 17, 5.5, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#dffcff';
    ctx.beginPath(); ctx.arc(cx, y + 16 + Math.sin(time / 500 + row) * 2, 3.2, 0, 7); ctx.fill();
  }
  if (ch === ',') { // basin: wet sheen rings + stranded starfish
    ctx.strokeStyle = 'rgba(110,86,52,0.4)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x + s / 2, y + s / 2, s * 0.36, s * 0.26, 0, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + s / 2, y + s / 2, s * 0.24, s * 0.16, 0, 0, 7); ctx.stroke();
    if (r() > 0.35) {
      const px = x + 14 + r() * (s - 28), py = y + 14 + r() * (s - 28);
      ctx.fillStyle = '#e8863c';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rad = i % 2 ? 3 : 7;
        const qx = px + Math.cos(a) * rad, qy = py + Math.sin(a) * rad;
        i === 0 ? ctx.moveTo(qx, qy) : ctx.lineTo(qx, qy);
      }
      ctx.closePath(); ctx.fill();
    }
  }

  if (submerged || ch === '~') drawWater(ctx, x, y, s, col, row, time, ch === '~');
  ctx.strokeStyle = 'rgba(38,52,44,0.28)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
}

export function drawWater(ctx, x, y, s, col, row, time, deep) {
  const grad = ctx.createLinearGradient(x, y, x, y + s);
  if (deep) { grad.addColorStop(0, 'rgba(20,110,150,0.92)'); grad.addColorStop(1, 'rgba(10,70,110,0.95)'); }
  else { grad.addColorStop(0, 'rgba(46,160,190,0.62)'); grad.addColorStop(1, 'rgba(24,110,155,0.72)'); }
  ctx.fillStyle = grad; ctx.fillRect(x, y, s, s);
  // moving wave arcs + foam flecks
  ctx.strokeStyle = 'rgba(230,250,255,0.75)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const wy = y + 12 + i * (s / 3) + Math.sin(time / 600 + col * 1.7 + row + i * 2) * 3;
    const wx = x + 8 + ((time / 40 + (col * 31 + row * 17 + i * 23)) % (s - 30));
    ctx.beginPath(); ctx.arc(wx, wy, 7, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.beginPath(); ctx.arc(wx + 13, wy + 3, 5, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  const r = rngFor(col, row, 21);
  for (let i = 0; i < 6; i++) {
    const fx = x + r() * s, fy = y + r() * s + Math.sin(time / 500 + i) * 1.5;
    ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, 7); ctx.fill();
  }
  // foam edge along the top of the tile
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let px = 0; px <= s; px += 6) {
    const py = y + 3 + Math.sin(time / 450 + (x + px) / 14) * 2;
    px === 0 ? ctx.moveTo(x + px, py) : ctx.lineTo(x + px, py);
  }
  ctx.stroke();
}

// ---------- units: one readable silhouette per class ----------
function shadow(ctx, cx, cy, rx) {
  ctx.fillStyle = 'rgba(20,34,30,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, rx * 0.32, 0, 0, 7); ctx.fill();
}
function body(ctx, cx, cy, w, h, color, dark) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy); ctx.quadraticCurveTo(cx - w / 2, cy - h, cx, cy - h);
  ctx.quadraticCurveTo(cx + w / 2, cy - h, cx + w / 2, cy); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(18,26,24,0.75)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = dark; ctx.fillRect(cx - w / 2 + 3, cy - 7, w - 6, 5); // belt / hem
}
function head(ctx, cx, cy, r, skin = '#f0c297') {
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(18,26,24,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#26303a';
  ctx.beginPath(); ctx.arc(cx - r * 0.34, cy, 1.7, 0, 7); ctx.arc(cx + r * 0.34, cy, 1.7, 0, 7); ctx.fill();
}
function limb(ctx, x1, y1, x2, y2, color, w = 5) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

export function drawUnit(ctx, u, cx, cy, s, time) {
  const bob = Math.sin(time / 480 + (u.col * 3 + u.row * 5)) * 1.6;
  const base = cy + s * 0.34;
  const top = base + bob;
  const big = u.type === 'boss' ? 1.45 : u.type === 'husk' ? 1.18 : 1;
  shadow(ctx, cx, base + 4, 17 * big);
  ctx.save();
  ctx.translate(cx, top); ctx.scale(big, big); ctx.translate(-cx, -top);
  const c = u.color, d = u.dark;
  if (u.id === 'sefin') {           // Tidecaller: pointed hat, robe, orb staff
    limb(ctx, cx + 13, top - 30, cx + 19, top - 52, '#6e4a26', 4);
    ctx.fillStyle = '#8ff2ff'; ctx.beginPath(); ctx.arc(cx + 20, top - 56, 6.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#dffcff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx + 20, top - 56, 9.5, time / 300, time / 300 + 4); ctx.stroke();
    body(ctx, cx, top, 30, 34, c, d);
    ctx.fillStyle = '#e8fbff'; ctx.beginPath(); ctx.moveTo(cx - 4, top - 32); ctx.lineTo(cx + 4, top - 32); ctx.lineTo(cx, top - 18); ctx.closePath(); ctx.fill();
    head(ctx, cx, top - 40, 9);
    ctx.fillStyle = d; ctx.beginPath(); ctx.moveTo(cx - 13, top - 44); ctx.lineTo(cx + 13, top - 44); ctx.lineTo(cx + 3, top - 66); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(18,26,24,0.7)'; ctx.stroke();
    ctx.fillStyle = '#ffd75e'; ctx.beginPath(); ctx.arc(cx + 3, top - 66, 3, 0, 7); ctx.fill();
  } else if (u.id === 'marra') {    // Harpooner: ponytail, long harpoon, sash
    limb(ctx, cx + 12, top - 6, cx + 26, top - 58, '#7a5a34', 3.5);
    ctx.fillStyle = '#dfe9ee'; ctx.beginPath(); ctx.moveTo(cx + 26, top - 58); ctx.lineTo(cx + 21, top - 48); ctx.lineTo(cx + 30, top - 50); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f2e3c8'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx + 24, top - 52); ctx.quadraticCurveTo(cx + 34, top - 30, cx + 16, top - 14); ctx.stroke();
    body(ctx, cx, top, 27, 33, c, d);
    ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx - 11, top - 30); ctx.lineTo(cx + 11, top - 12); ctx.stroke();
    head(ctx, cx, top - 40, 9, '#c98a5e');
    ctx.fillStyle = '#3a2418'; ctx.beginPath(); ctx.arc(cx, top - 44, 9.5, Math.PI, 0); ctx.fill();
    limb(ctx, cx - 8, top - 46, cx - 17, top - 22, '#3a2418', 6);
    ctx.fillStyle = '#ffd75e'; ctx.beginPath(); ctx.arc(cx - 9, top - 47, 3, 0, 7); ctx.fill();
  } else if (u.id === 'bould') {    // Reefguard: horned helm, tower shield, maul
    limb(ctx, cx - 16, top - 26, cx - 24, top - 46, '#6e4a26', 5);
    ctx.fillStyle = '#9fb4bc'; ctx.fillRect(cx - 33, top - 58, 17, 14);
    ctx.strokeStyle = 'rgba(18,26,24,0.7)'; ctx.lineWidth = 2; ctx.strokeRect(cx - 33, top - 58, 17, 14);
    body(ctx, cx, top, 36, 36, c, d);
    head(ctx, cx, top - 43, 10, '#a9714b');
    ctx.fillStyle = '#c7d3d9'; ctx.beginPath(); ctx.arc(cx, top - 46, 11, Math.PI, 0); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#e8eef0'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 10, top - 50); ctx.quadraticCurveTo(cx - 20, top - 56, cx - 19, top - 64); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 10, top - 50); ctx.quadraticCurveTo(cx + 20, top - 56, cx + 19, top - 64); ctx.stroke();
    // tower shield front-right with wave crest
    ctx.fillStyle = '#2e7d8c';
    ctx.beginPath(); ctx.moveTo(cx + 8, top - 38); ctx.lineTo(cx + 27, top - 38); ctx.lineTo(cx + 27, top - 10);
    ctx.quadraticCurveTo(cx + 17, top - 2, cx + 8, top - 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#173f47'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = '#bff3f7'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx + 17, top - 24, 6, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 17, top - 17, 6, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  } else if (u.id === 'ilya') {     // Stormbow: hood, tall bow, quiver
    ctx.strokeStyle = '#5a3d8c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx + 18, top - 32, 24, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#e8e2ff'; ctx.lineWidth = 1.4;
    const bx = cx + 18 + Math.cos(1.25) * 24, by1 = top - 32 - Math.sin(1.25) * 24, by2 = top - 32 + Math.sin(1.25) * 24;
    ctx.beginPath(); ctx.moveTo(bx, by1); ctx.lineTo(bx, by2); ctx.stroke();
    ctx.fillStyle = '#7a4a26'; ctx.save(); ctx.translate(cx - 14, top - 30); ctx.rotate(0.5); ctx.fillRect(-4, -12, 8, 22); ctx.restore();
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 19, top - 44); ctx.lineTo(cx - 16, top - 36); ctx.moveTo(cx - 15, top - 45); ctx.lineTo(cx - 13, top - 37); ctx.stroke();
    body(ctx, cx, top, 26, 33, c, d);
    head(ctx, cx, top - 40, 9, '#f2d3b8');
    ctx.fillStyle = d; ctx.beginPath(); ctx.moveTo(cx - 12, top - 34); ctx.quadraticCurveTo(cx - 13, top - 56, cx, top - 57);
    ctx.quadraticCurveTo(cx + 13, top - 56, cx + 12, top - 34); ctx.quadraticCurveTo(cx, top - 44, cx - 12, top - 34); ctx.fill();
    ctx.fillStyle = '#ffd75e'; ctx.beginPath(); ctx.arc(cx, top - 57, 2.6, 0, 7); ctx.fill();
  } else if (u.id === 'noor') {     // Mender: lantern crook, veil, satchel
    limb(ctx, cx - 14, top - 8, cx - 18, top - 54, '#6e4a26', 4);
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx - 13, top - 54, 6, Math.PI, 0); ctx.stroke();
    const glow = ctx.createRadialGradient(cx - 8, top - 46, 2, cx - 8, top - 46, 20);
    glow.addColorStop(0, 'rgba(255,230,150,0.95)'); glow.addColorStop(1, 'rgba(255,210,90,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx - 8, top - 46, 20, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffdf8a'; ctx.fillRect(cx - 13, top - 52, 10, 13);
    ctx.strokeStyle = '#7a5a1e'; ctx.lineWidth = 2; ctx.strokeRect(cx - 13, top - 52, 10, 13);
    body(ctx, cx, top, 28, 34, c, d);
    ctx.fillStyle = '#fff6dd'; ctx.beginPath(); ctx.moveTo(cx - 5, top - 32); ctx.lineTo(cx + 5, top - 32); ctx.lineTo(cx, top - 16); ctx.closePath(); ctx.fill();
    head(ctx, cx, top - 40, 9, '#8a5a3b');
    ctx.fillStyle = 'rgba(240,255,244,0.92)';
    ctx.beginPath(); ctx.moveTo(cx - 11, top - 46); ctx.quadraticCurveTo(cx, top - 58, cx + 11, top - 46);
    ctx.lineTo(cx + 13, top - 28); ctx.quadraticCurveTo(cx, top - 36, cx - 13, top - 28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b46a34'; ctx.fillRect(cx + 9, top - 20, 11, 12);
    ctx.strokeStyle = 'rgba(18,26,24,0.6)'; ctx.strokeRect(cx + 9, top - 20, 11, 12);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(cx + 14.5, top - 17); ctx.lineTo(cx + 14.5, top - 11); ctx.moveTo(cx + 11.5, top - 14); ctx.lineTo(cx + 17.5, top - 14); ctx.stroke();
  } else if (u.type === 'crab') {   // Reef Crab: shell, eye stalks, big claws
    ctx.strokeStyle = d; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const sgn of [-1, 1]) for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(cx + sgn * 13, top - 8 - i * 3);
      ctx.lineTo(cx + sgn * (24 + i * 2), top - 2 - i * 6); ctx.stroke();
    }
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(cx, top - 16, 20, 14, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(40,16,10,0.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = d; ctx.beginPath(); ctx.ellipse(cx, top - 22, 13, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,190,0.5)';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(cx - 12 + i * 6, top - 18 - (i % 2) * 5, 2, 0, 7); ctx.fill(); }
    for (const sgn of [-1, 1]) { // claws
      const kx = cx + sgn * 24, ky = top - 26 + Math.sin(time / 350 + sgn) * 2;
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(kx, ky, 9, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f6e8da'; ctx.beginPath();
      ctx.moveTo(kx, ky - 3); ctx.lineTo(kx + sgn * 11, ky - 9); ctx.lineTo(kx + sgn * 4, ky + 1); ctx.closePath(); ctx.fill();
    }
    limb(ctx, cx - 5, top - 28, cx - 7, top - 40, d, 3); limb(ctx, cx + 5, top - 28, cx + 7, top - 40, d, 3);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - 7, top - 42, 4.4, 0, 7); ctx.arc(cx + 7, top - 42, 4.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#1c1410'; ctx.beginPath(); ctx.arc(cx - 7, top - 42, 2.1, 0, 7); ctx.arc(cx + 7, top - 42, 2.1, 0, 7); ctx.fill();
  } else if (u.type === 'lancer') { // Eel Lancer: serpent body, fin crest, spear
    ctx.strokeStyle = c; ctx.lineWidth = 13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 14, top - 2);
    ctx.quadraticCurveTo(cx + 12, top - 6, cx + 2, top - 24);
    ctx.quadraticCurveTo(cx - 4, top - 36, cx + 4, top - 46); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,255,248,0.55)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx - 10, top - 6); ctx.quadraticCurveTo(cx + 8, top - 10, cx, top - 26); ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    for (let i = 0; i < 4; i++) {
      const fy = top - 16 - i * 9;
      ctx.beginPath(); ctx.moveTo(cx - 4, fy); ctx.lineTo(cx - 15, fy - 7); ctx.lineTo(cx - 3, fy - 11); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(cx + 7, top - 48, 10, 7.5, 0.3, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(14,40,32,0.8)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + 11, top - 51, 3.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#10201a'; ctx.beginPath(); ctx.arc(cx + 12, top - 51, 1.7, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(cx + 14, top - 44); ctx.lineTo(cx + 17, top - 40); ctx.lineTo(cx + 11, top - 41); ctx.closePath(); ctx.fill();
    limb(ctx, cx + 14, top - 8, cx + 24, top - 52, '#7a5a34', 3.5);
    ctx.fillStyle = '#dfe9ee'; ctx.beginPath(); ctx.moveTo(cx + 24, top - 60); ctx.lineTo(cx + 19, top - 50); ctx.lineTo(cx + 28, top - 51); ctx.closePath(); ctx.fill();
  } else if (u.type === 'spitter') { // Brine Spitter: swollen sac, tube snout, spines
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(cx, top - 18, 18, 19, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(50,48,14,0.8)'; ctx.lineWidth = 2; ctx.stroke();
    const sac = ctx.createRadialGradient(cx - 5, top - 28, 3, cx, top - 18, 20);
    sac.addColorStop(0, 'rgba(255,255,200,0.75)'); sac.addColorStop(1, 'rgba(255,255,200,0)');
    ctx.fillStyle = sac; ctx.beginPath(); ctx.ellipse(cx, top - 18, 18, 19, 0, 0, 7); ctx.fill();
    ctx.fillStyle = d;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(cx - 12 + (i % 3) * 11, top - 12 - Math.floor(i / 3) * 13, 3.4, 0, 7); ctx.fill(); }
    ctx.strokeStyle = d; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.15 + i * 0.18);
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 15, top - 18 - Math.sin(a) * 16);
      ctx.lineTo(cx + Math.cos(a) * 23, top - 18 - Math.sin(a) * 25); ctx.stroke();
    }
    ctx.fillStyle = d; ctx.beginPath(); ctx.ellipse(cx + 15, top - 34, 9, 6, -0.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#2c2a10'; ctx.beginPath(); ctx.ellipse(cx + 21, top - 38, 4.4, 3.4, -0.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#bfe86a'; ctx.beginPath(); ctx.arc(cx + 24, top - 44 + Math.sin(time / 300) * 2, 3.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - 6, top - 36, 4, 0, 7); ctx.arc(cx + 4, top - 38, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#1c1a0c'; ctx.beginPath(); ctx.arc(cx - 5, top - 36, 2, 0, 7); ctx.arc(cx + 5, top - 38, 2, 0, 7); ctx.fill();
    limb(ctx, cx - 12, top - 4, cx - 17, top + 1, d, 5); limb(ctx, cx + 12, top - 4, cx + 17, top + 1, d, 5);
  } else if (u.type === 'husk') {   // Barnacle Husk: bulky shell brute, barnacle clusters
    body(ctx, cx, top, 40, 40, c, d);
    ctx.fillStyle = d; ctx.beginPath(); ctx.ellipse(cx, top - 26, 17, 15, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#e6ddf2';
    const barn = [[-13, -34, 6], [2, -40, 7.5], [14, -32, 5.5], [-6, -24, 5], [10, -20, 4.5], [-16, -18, 4.5]];
    for (const [ox, oy, rr] of barn) {
      ctx.beginPath(); ctx.arc(cx + ox, top + oy, rr, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(52,40,84,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#5a4a80'; ctx.beginPath(); ctx.arc(cx + ox, top + oy, rr * 0.42, 0, 7); ctx.fill();
      ctx.fillStyle = '#e6ddf2';
    }
    ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(cx - 6, top - 30, 2.8, 0, 7); ctx.arc(cx + 6, top - 30, 2.8, 0, 7); ctx.fill();
    limb(ctx, cx - 19, top - 30, cx - 28, top - 10, d, 10); limb(ctx, cx + 19, top - 30, cx + 28, top - 10, d, 10);
    ctx.fillStyle = '#cfc2e8'; ctx.beginPath(); ctx.arc(cx - 28, top - 8, 7, 0, 7); ctx.arc(cx + 28, top - 8, 7, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(40,30,66,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
  } else if (u.type === 'boss') {   // Vesskar: the Ninth Mouth — ring of teeth, tentacles, crown spines
    ctx.strokeStyle = d; ctx.lineWidth = 8; ctx.lineCap = 'round';
    for (const sgn of [-1, 1]) for (let i = 0; i < 3; i++) {
      const sway = Math.sin(time / 420 + i * 1.6 + sgn) * 5;
      ctx.beginPath(); ctx.moveTo(cx + sgn * 16, top - 12 - i * 8);
      ctx.quadraticCurveTo(cx + sgn * 34, top - 20 - i * 10, cx + sgn * (30 + sway), top - 40 - i * 12);
      ctx.stroke();
      ctx.fillStyle = '#f2b8d0'; ctx.beginPath(); ctx.arc(cx + sgn * (30 + sway), top - 40 - i * 12, 4, 0, 7); ctx.fill();
    }
    const flesh = ctx.createRadialGradient(cx - 8, top - 44, 6, cx, top - 30, 34);
    flesh.addColorStop(0, '#d65a8c'); flesh.addColorStop(1, '#8c2450');
    ctx.fillStyle = flesh; ctx.beginPath(); ctx.ellipse(cx, top - 30, 27, 30, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(60,12,34,0.85)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.12 + i * 0.19);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 20 - 4, top - 30 - Math.sin(a) * 27);
      ctx.lineTo(cx + Math.cos(a) * 27, top - 30 - Math.sin(a) * 40);
      ctx.lineTo(cx + Math.cos(a) * 20 + 4, top - 30 - Math.sin(a) * 27);
      ctx.closePath(); ctx.fill();
    }
    // the mouth: dark maw ringed with teeth
    ctx.fillStyle = '#2a0a18'; ctx.beginPath(); ctx.ellipse(cx, top - 28, 16, 18, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7e1f47'; ctx.beginPath(); ctx.ellipse(cx, top - 20, 10, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff6e8';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const tx = cx + Math.cos(a) * 15, ty = top - 28 + Math.sin(a) * 17;
      const ix = cx + Math.cos(a) * 9.5, iy = top - 28 + Math.sin(a) * 11;
      ctx.beginPath(); ctx.moveTo(tx - 2.6, ty); ctx.lineTo(tx + 2.6, ty); ctx.lineTo(ix, iy); ctx.closePath(); ctx.fill();
    }
    for (const sgn of [-1, 1]) {
      ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(cx + sgn * 19, top - 50, 4.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a0a18'; ctx.beginPath(); ctx.arc(cx + sgn * 19, top - 50, 2.2, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}
