// Ember Vale Roamer — a small open-world game in one canvas.
// One traversable valley: walk or drive anywhere, three landmarks
// (lighthouse, windmill, stone bridge), one quest loop: relight the
// three ember beacons, then bring the ember home to the village shrine.
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const WORLD = { w: 3200, h: 2200 };

// ---------- deterministic scenery ----------
let seed = 20261226;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const trees = [], rocks = [], flowers = [], houses = [];
for (let i = 0; i < 260; i++) trees.push({ x: 80 + rnd() * (WORLD.w - 160), y: 80 + rnd() * (WORLD.h - 160), s: 0.7 + rnd() * 0.8, hue: rnd() });
for (let i = 0; i < 70; i++) rocks.push({ x: 60 + rnd() * (WORLD.w - 120), y: 60 + rnd() * (WORLD.h - 120), s: 0.6 + rnd() * 1.1 });
for (let i = 0; i < 420; i++) flowers.push({ x: rnd() * WORLD.w, y: rnd() * WORLD.h, c: ['#ffd166', '#ef476f', '#f8f4e3', '#c77dff'][i % 4] });
const village = { x: 620, y: 1620 };
for (let i = 0; i < 9; i++) houses.push({ x: village.x - 260 + (i % 3) * 240 + rnd() * 40, y: village.y - 300 + Math.floor(i / 3) * 230 + rnd() * 40, w: 110, h: 84, roof: ['#b5523c', '#8c5a3b', '#6d7f5e'][i % 3] });

// river: a sine band running north-south, crossed by the stone bridge
const riverX = (y) => 2050 + Math.sin(y / 420) * 260;
const bridge = { x: riverX(1080), y: 1080 };

// roads: village -> bridge -> lighthouse; village -> windmill
const roads = [
  [{ x: village.x, y: village.y }, { x: 1200, y: 1400 }, { x: bridge.x - 320, y: 1150 }, { x: bridge.x, y: bridge.y }, { x: bridge.x + 420, y: 900 }, { x: 2850, y: 520 }],
  [{ x: village.x, y: village.y }, { x: 700, y: 1050 }, { x: 620, y: 560 }],
  [{ x: 1200, y: 1400 }, { x: 1500, y: 1750 }, { x: 2350, y: 1800 }],
];

const landmarks = [
  { id: 'lighthouse', name: 'Ember Lighthouse', x: 2880, y: 430 },
  { id: 'windmill', name: 'Old Windmill', x: 620, y: 470 },
  { id: 'bridge', name: 'Stone Bridge', x: bridge.x, y: bridge.y },
];
const beacons = [
  { name: 'Windmill Beacon', x: 760, y: 560, lit: false },
  { name: 'Bridge Beacon', x: bridge.x + 150, y: 980, lit: false },
  { name: 'Lighthouse Beacon', x: 2760, y: 560, lit: false },
];
const shrine = { x: village.x, y: village.y - 60 };

// ---------- state ----------
const player = { x: village.x, y: village.y + 140, vx: 0, vy: 0, dir: -Math.PI / 2, walk: 0, inCar: false };
const car = { x: village.x + 360, y: village.y + 30, angle: -0.4, speed: 0 };
let mode = 'title'; // title | play | done
let questStage = 0; // 0 light beacons, 1 return to shrine, 2 done
let toast = '', toastT = 0, timeMs = 0, startedAt = 0, finishMs = 0;
const keys = {};
addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ') keys.space = true;
  if (mode === 'title' && (e.key === 'Enter' || e.key === ' ')) startGame();
  else if (mode === 'done' && e.key === 'Enter') location.reload();
  else if (mode === 'play' && (e.key.toLowerCase() === 'e')) toggleCar();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; if (e.key === ' ') keys.space = false; });
cv.addEventListener('click', () => { if (mode === 'title') startGame(); });

function startGame() { mode = 'play'; startedAt = performance.now(); say('Relight the three ember beacons. Follow the gold marker!'); }
function say(t) { toast = t; toastT = 4200; }
function toggleCar() {
  if (!player.inCar && Math.hypot(player.x - car.x, player.y - car.y) < 90) { player.inCar = true; say('Driving! WASD to drive, E to step out.'); }
  else if (player.inCar) { player.inCar = false; player.x = car.x + Math.cos(car.angle + Math.PI / 2) * 46; player.y = car.y + Math.sin(car.angle + Math.PI / 2) * 46; car.speed = 0; say('On foot again.'); }
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function inRiver(x, y) { return Math.abs(x - riverX(y)) < 95 && Math.abs(y - bridge.y) > 70; }
function blocked(x, y) {
  if (x < 50 || y < 50 || x > WORLD.w - 50 || y > WORLD.h - 50) return true;
  if (inRiver(x, y)) return true;
  for (const h of houses) if (Math.abs(x - h.x) < h.w / 2 && Math.abs(y - h.y) < h.h / 2) return true;
  return false;
}
function questTarget() {
  if (questStage === 0) return beacons.find((b) => !b.lit) || shrine;
  return shrine;
}

function update(dt) {
  timeMs += dt;
  if (toastT > 0) toastT -= dt * 1000;
  if (mode !== 'play') return;
  const up = keys.w || keys.arrowup, down = keys.s || keys.arrowdown, left = keys.a || keys.arrowleft, right = keys.d || keys.arrowright;
  if (player.inCar) {
    if (up) car.speed = Math.min(car.speed + 340 * dt, 430);
    else if (down) car.speed = Math.max(car.speed - 380 * dt, -150);
    else car.speed *= Math.pow(0.35, dt);
    if (Math.abs(car.speed) > 8) car.angle += ((left ? -1 : 0) + (right ? 1 : 0)) * 1.9 * dt * Math.sign(car.speed) * Math.min(1, Math.abs(car.speed) / 160);
    const nx = car.x + Math.cos(car.angle) * car.speed * dt;
    const ny = car.y + Math.sin(car.angle) * car.speed * dt;
    if (!blocked(nx, ny)) { car.x = nx; car.y = ny; } else car.speed *= -0.25;
    player.x = car.x; player.y = car.y; player.dir = car.angle;
  } else {
    let mx = (right ? 1 : 0) - (left ? 1 : 0), my = (down ? 1 : 0) - (up ? 1 : 0);
    const len = Math.hypot(mx, my) || 1;
    const sp = keys.shift ? 300 : 205;
    if (mx || my) {
      player.dir = Math.atan2(my, mx);
      player.walk += dt * 11;
      const nx = player.x + (mx / len) * sp * dt, ny = player.y + (my / len) * sp * dt;
      if (!blocked(nx, player.y)) player.x = nx;
      if (!blocked(player.x, ny)) player.y = ny;
    }
  }
  // quest
  if (questStage === 0) {
    for (const b of beacons) if (!b.lit && dist(player, b) < 85) {
      b.lit = true;
      const leftN = beacons.filter((x) => !x.lit).length;
      say(leftN ? `${b.name} lit! ${leftN} to go.` : 'All beacons lit! Bring the ember home to the shrine.');
      if (!leftN) questStage = 1;
    }
  } else if (questStage === 1 && dist(player, shrine) < 95) {
    questStage = 2; mode = 'done'; finishMs = performance.now() - startedAt;
  }
}

// ---------- drawing ----------
function cam() {
  const cx = Math.max(0, Math.min(WORLD.w - W, player.x - W / 2));
  const cy = Math.max(0, Math.min(WORLD.h - H, player.y - H / 2));
  return { x: cx, y: cy };
}
function drawWorld(c) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#7fae5a'); g.addColorStop(1, '#5d8f47');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // meadow patches
  ctx.fillStyle = 'rgba(255,240,180,0.10)';
  for (let i = 0; i < 14; i++) { const px = ((i * 733) % WORLD.w) - c.x, py = ((i * 389) % WORLD.h) - c.y; ctx.beginPath(); ctx.ellipse(px, py, 260, 120, i, 0, 7); ctx.fill(); }
  // flowers
  for (const f of flowers) { const x = f.x - c.x, y = f.y - c.y; if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue; ctx.fillStyle = f.c; ctx.fillRect(x, y, 4, 4); }
  // river
  ctx.strokeStyle = '#4a90c2'; ctx.lineWidth = 190; ctx.lineCap = 'round'; ctx.beginPath();
  for (let y = -100; y <= WORLD.h + 100; y += 60) { const x = riverX(y) - c.x, yy = y - c.y; y === -100 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 8; ctx.beginPath();
  for (let y = -100; y <= WORLD.h + 100; y += 60) { const x = riverX(y) - 40 + Math.sin(timeMs / 600 + y / 90) * 14 - c.x, yy = y - c.y; y === -100 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
  ctx.stroke();
  // roads
  for (const road of roads) {
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 54; ctx.lineJoin = 'round'; ctx.beginPath();
    road.forEach((p, i) => i ? ctx.lineTo(p.x - c.x, p.y - c.y) : ctx.moveTo(p.x - c.x, p.y - c.y)); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,230,0.5)'; ctx.lineWidth = 4; ctx.setLineDash([26, 30]); ctx.beginPath();
    road.forEach((p, i) => i ? ctx.lineTo(p.x - c.x, p.y - c.y) : ctx.moveTo(p.x - c.x, p.y - c.y)); ctx.stroke(); ctx.setLineDash([]);
  }
  // bridge deck
  const bx = bridge.x - c.x, by = bridge.y - c.y;
  ctx.fillStyle = '#9a8f7d'; ctx.fillRect(bx - 230, by - 62, 460, 124);
  ctx.fillStyle = '#7d7261'; for (let i = -4; i <= 4; i++) ctx.fillRect(bx + i * 52 - 4, by - 62, 8, 124);
  ctx.fillStyle = '#6b5d4f'; ctx.fillRect(bx - 230, by - 74, 460, 14); ctx.fillRect(bx - 230, by + 60, 460, 14);
  // houses
  for (const h of houses) {
    const x = h.x - c.x, y = h.y - c.y; if (x < -160 || y < -160 || x > W + 160 || y > H + 160) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x - h.w / 2 + 8, y - h.h / 2 + 12, h.w, h.h);
    ctx.fillStyle = '#f3e5c8'; ctx.fillRect(x - h.w / 2, y - h.h / 2, h.w, h.h);
    ctx.fillStyle = h.roof; ctx.beginPath(); ctx.moveTo(x - h.w / 2 - 10, y - h.h / 2 + 6); ctx.lineTo(x, y - h.h / 2 - 44); ctx.lineTo(x + h.w / 2 + 10, y - h.h / 2 + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5b4232'; ctx.fillRect(x - 13, y + 8, 26, 34);
    ctx.fillStyle = '#ffe9a3'; ctx.fillRect(x - 40, y - 18, 20, 20); ctx.fillRect(x + 20, y - 18, 20, 20);
  }
  // shrine
  const sx = shrine.x - c.x, sy = shrine.y - c.y;
  ctx.fillStyle = '#8d8577'; ctx.beginPath(); ctx.arc(sx, sy, 52, 0, 7); ctx.fill();
  ctx.fillStyle = '#a89c88'; ctx.beginPath(); ctx.arc(sx, sy, 38, 0, 7); ctx.fill();
  const flame = 16 + Math.sin(timeMs / 160) * 4;
  ctx.fillStyle = questStage >= 1 ? '#ffb703' : '#c96f2e';
  ctx.beginPath(); ctx.moveTo(sx, sy - flame - 22); ctx.quadraticCurveTo(sx + 16, sy - 4, sx, sy + 12); ctx.quadraticCurveTo(sx - 16, sy - 4, sx, sy - flame - 22); ctx.fill();
  label(sx, sy - 78, 'Village Shrine');
  // windmill
  const wm = landmarks[1], wx = wm.x - c.x, wy = wm.y - c.y;
  ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.moveTo(wx - 52, wy + 90); ctx.lineTo(wx - 30, wy - 90); ctx.lineTo(wx + 30, wy - 90); ctx.lineTo(wx + 52, wy + 90); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8c5a3b'; ctx.beginPath(); ctx.moveTo(wx - 40, wy - 88); ctx.lineTo(wx, wy - 140); ctx.lineTo(wx + 40, wy - 88); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(wx, wy - 70); ctx.rotate(timeMs / 1400);
  ctx.fillStyle = 'rgba(248,244,227,0.92)';
  for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(-7, -118, 14, 112); }
  ctx.restore();
  ctx.fillStyle = '#5b4232'; ctx.beginPath(); ctx.arc(wx, wy - 70, 11, 0, 7); ctx.fill();
  label(wx, wy - 168, 'Old Windmill');
  // lighthouse
  const lh = landmarks[0], lx = lh.x - c.x, ly = lh.y - c.y;
  ctx.fillStyle = 'rgba(255,214,120,0.20)';
  ctx.beginPath(); ctx.moveTo(lx, ly - 150);
  const ba = timeMs / 900;
  ctx.lineTo(lx + Math.cos(ba) * 520, ly - 150 + Math.sin(ba) * 200);
  ctx.lineTo(lx + Math.cos(ba + 0.35) * 520, ly - 150 + Math.sin(ba + 0.35) * 200);
  ctx.closePath(); ctx.fill();
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#e63946' : '#f8f4e3'; const wdt = 64 - i * 7; ctx.fillRect(lx - wdt / 2, ly + 80 - i * 46, wdt, 46); }
  ctx.fillStyle = '#333'; ctx.fillRect(lx - 24, ly - 182, 48, 34);
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(lx, ly - 165, 13 + Math.sin(timeMs / 200) * 2, 0, 7); ctx.fill();
  label(lx, ly - 208, 'Ember Lighthouse');
  label(bx, by - 100, 'Stone Bridge');
  // beacons
  for (const b of beacons) {
    const x = b.x - c.x, y = b.y - c.y;
    ctx.fillStyle = '#6b5d4f'; ctx.fillRect(x - 9, y - 34, 18, 52);
    ctx.fillStyle = b.lit ? '#ffb703' : '#4a4a52';
    ctx.beginPath(); ctx.arc(x, y - 48, b.lit ? 17 + Math.sin(timeMs / 150) * 3 : 13, 0, 7); ctx.fill();
    if (b.lit) { ctx.fillStyle = 'rgba(255,183,3,0.25)'; ctx.beginPath(); ctx.arc(x, y - 48, 44, 0, 7); ctx.fill(); }
  }
  // rocks + trees (sorted-ish by y for depth)
  const deco = [...rocks.map((r) => ({ ...r, k: 'r' })), ...trees.map((t) => ({ ...t, k: 't' }))].sort((a, b) => a.y - b.y);
  for (const d of deco) {
    const x = d.x - c.x, y = d.y - c.y; if (x < -80 || y < -110 || x > W + 80 || y > H + 80) continue;
    if (d.k === 'r') { ctx.fillStyle = '#8d9299'; ctx.beginPath(); ctx.ellipse(x, y, 22 * d.s, 15 * d.s, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#a7adb5'; ctx.beginPath(); ctx.ellipse(x - 6 * d.s, y - 6 * d.s, 12 * d.s, 8 * d.s, 0, 0, 7); ctx.fill(); }
    else {
      ctx.fillStyle = '#5b4232'; ctx.fillRect(x - 4, y - 6, 8, 22);
      ctx.fillStyle = d.hue > 0.75 ? '#c96f2e' : '#2e6b34';
      ctx.beginPath(); ctx.arc(x, y - 34 * d.s, 30 * d.s, 0, 7); ctx.fill();
      ctx.fillStyle = d.hue > 0.75 ? '#e08a3c' : '#3c8a44';
      ctx.beginPath(); ctx.arc(x - 12 * d.s, y - 48 * d.s, 20 * d.s, 0, 7); ctx.fill();
    }
  }
  drawCar(c);
  if (!player.inCar) drawPlayer(c);
  // world border cliffs
  ctx.strokeStyle = 'rgba(70,58,44,0.85)'; ctx.lineWidth = 26; ctx.strokeRect(-c.x, -c.y, WORLD.w, WORLD.h);
}
function label(x, y, t) {
  ctx.font = '600 19px Georgia'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,26,18,0.55)'; const w = ctx.measureText(t).width + 22;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 20, w, 30, 8); ctx.fill();
  ctx.fillStyle = '#fff7dd'; ctx.fillText(t, x, y + 2);
}
function drawCar(c) {
  const x = car.x - c.x, y = car.y - c.y;
  ctx.save(); ctx.translate(x, y); ctx.rotate(car.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.roundRect(-42, -20, 92, 46, 14); ctx.fill();
  ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.roundRect(-46, -24, 92, 48, 14); ctx.fill();
  ctx.fillStyle = '#e74c3c'; ctx.beginPath(); ctx.roundRect(-46, -24, 92, 20, 10); ctx.fill();
  ctx.fillStyle = '#2c3e50'; ctx.beginPath(); ctx.roundRect(-16, -19, 38, 38, 8); ctx.fill();
  ctx.fillStyle = '#aed6f1'; ctx.fillRect(14, -17, 7, 34);
  ctx.fillStyle = '#1c1c1c';
  for (const [wx, wy] of [[-30, -27], [28, -27], [-30, 21], [28, 21]]) { ctx.beginPath(); ctx.roundRect(wx, wy, 20, 9, 4); ctx.fill(); }
  ctx.fillStyle = '#ffe9a3'; ctx.fillRect(43, -18, 5, 10); ctx.fillRect(43, 8, 5, 10);
  ctx.restore();
  if (!player.inCar && dist(player, car) < 110 && mode === 'play') label(x, y - 58, 'E — drive');
}
function drawPlayer(c) {
  const x = player.x - c.x, y = player.y - c.y;
  const bob = Math.abs(Math.sin(player.walk)) * 4;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 20, 17, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#33415c'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  const sw = Math.sin(player.walk) * 11;
  ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + sw * 0.6, y + 20); ctx.moveTo(x, y + 4); ctx.lineTo(x - sw * 0.6, y + 20); ctx.stroke();
  ctx.fillStyle = '#e9c46a'; ctx.beginPath(); ctx.roundRect(x - 13, y - 22 - bob, 26, 30, 9); ctx.fill();
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(x, y - 34 - bob, 12, 0, 7); ctx.fill();
  ctx.fillStyle = '#b5523c'; ctx.beginPath(); ctx.arc(x, y - 39 - bob, 13, Math.PI, 0); ctx.fill();
  ctx.fillRect(x - 17, y - 40 - bob, 34, 5);
  // ember lantern in hand
  const hx = x + Math.cos(player.dir) * 22, hy = y - 8 - bob + Math.sin(player.dir) * 8;
  ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.arc(hx, hy, 7 + Math.sin(timeMs / 180) * 1.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#5b4232'; ctx.lineWidth = 2; ctx.strokeRect(hx - 7, hy - 9, 14, 18);
}
function drawHUD(c) {
  // quest panel
  ctx.fillStyle = 'rgba(24,30,24,0.78)'; ctx.beginPath(); ctx.roundRect(22, 20, 430, 96, 12); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.font = '700 21px Georgia'; ctx.textAlign = 'left';
  ctx.fillText('Quest: The Three Embers', 42, 52);
  ctx.fillStyle = '#f8f4e3'; ctx.font = '18px Georgia';
  const lit = beacons.filter((b) => b.lit).length;
  ctx.fillText(questStage === 0 ? `Relight the beacons  (${lit} / 3)` : questStage === 1 ? 'Bring the ember home to the shrine' : 'Quest complete!', 42, 82);
  ctx.fillStyle = '#cfe3c0'; ctx.font = '15px Georgia';
  ctx.fillText(player.inCar ? 'Driving — WASD drive · E step out' : 'WASD walk · Shift run · E drive the red car', 42, 104);
  // compass arrow to target
  const t = questTarget();
  const ang = Math.atan2(t.y - player.y, t.x - player.x);
  const d = Math.round(dist(player, t) / 10);
  ctx.save(); ctx.translate(492, 68); ctx.rotate(ang);
  ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-12, -11); ctx.lineTo(-6, 0); ctx.lineTo(-12, 11); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff7dd'; ctx.font = '600 16px Georgia'; ctx.textAlign = 'center';
  ctx.fillText(`${d}m`, 492, 108);
  // gold marker in world if on screen
  const mx = t.x - c.x, my = t.y - c.y;
  if (mx > 0 && mx < W && my > 0 && my < H) {
    const bounce = Math.sin(timeMs / 220) * 7;
    ctx.fillStyle = '#ffb703'; ctx.beginPath();
    ctx.moveTo(mx, my - 92 + bounce); ctx.lineTo(mx - 15, my - 122 + bounce); ctx.lineTo(mx + 15, my - 122 + bounce); ctx.closePath(); ctx.fill();
  }
  // minimap
  const mw = 240, mh = 165, mx0 = W - mw - 22, my0 = 20;
  ctx.fillStyle = 'rgba(24,30,24,0.78)'; ctx.beginPath(); ctx.roundRect(mx0 - 8, my0 - 8, mw + 16, mh + 16, 12); ctx.fill();
  ctx.fillStyle = '#6d9a52'; ctx.fillRect(mx0, my0, mw, mh);
  ctx.strokeStyle = '#4a90c2'; ctx.lineWidth = 9; ctx.beginPath();
  for (let y = 0; y <= WORLD.h; y += 120) { const px = mx0 + (riverX(y) / WORLD.w) * mw, py = my0 + (y / WORLD.h) * mh; y ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.stroke();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 4;
  for (const road of roads) { ctx.beginPath(); road.forEach((p, i) => { const px = mx0 + (p.x / WORLD.w) * mw, py = my0 + (p.y / WORLD.h) * mh; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke(); }
  for (const b of beacons) { ctx.fillStyle = b.lit ? '#ffb703' : '#555'; ctx.beginPath(); ctx.arc(mx0 + (b.x / WORLD.w) * mw, my0 + (b.y / WORLD.h) * mh, 6, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mx0 + (shrine.x / WORLD.w) * mw, my0 + (shrine.y / WORLD.h) * mh, 5, 0, 7); ctx.fill();
  ctx.fillStyle = '#e63946'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(mx0 + (player.x / WORLD.w) * mw, my0 + (player.y / WORLD.h) * mh, 7, 0, 7); ctx.fill(); ctx.stroke();
  // toast
  if (toastT > 0) {
    ctx.font = '600 22px Georgia'; const w = ctx.measureText(toast).width + 44;
    ctx.fillStyle = 'rgba(24,30,24,0.85)'; ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H - 86, w, 48, 12); ctx.fill();
    ctx.fillStyle = '#fff7dd'; ctx.textAlign = 'center'; ctx.fillText(toast, W / 2, H - 55);
  }
}
function drawTitle(c) {
  drawWorld(c);
  ctx.fillStyle = 'rgba(18,24,32,0.45)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '700 84px Georgia';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 18;
  ctx.fillText('Ember Vale Roamer', W / 2, 240);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#f8f4e3'; ctx.font = '26px Georgia';
  ctx.fillText('One valley to roam — walk it, drive it, relight its three embers.', W / 2, 300);
  ctx.font = '21px Georgia'; ctx.fillStyle = '#cfe3c0';
  ctx.fillText('WASD / arrows — walk      Shift — run      E — drive the red car', W / 2, 356);
  ctx.fillText('Visit the windmill, the stone bridge and the lighthouse. Then come home.', W / 2, 392);
  const pulse = 0.75 + Math.sin(timeMs / 300) * 0.25;
  ctx.globalAlpha = pulse; ctx.fillStyle = '#ffb703'; ctx.font = '700 30px Georgia';
  ctx.fillText('Press Enter to roam', W / 2, 486); ctx.globalAlpha = 1;
}
function drawDone(c) {
  drawWorld(c); drawHUD(c);
  ctx.fillStyle = 'rgba(18,24,32,0.5)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '700 72px Georgia';
  ctx.fillText('The Vale Glows Again', W / 2, 270);
  ctx.fillStyle = '#f8f4e3'; ctx.font = '27px Georgia';
  const s = Math.round(finishMs / 1000);
  ctx.fillText(`All three beacons lit and the ember brought home in ${Math.floor(s / 60)}m ${s % 60}s.`, W / 2, 336);
  ctx.font = '22px Georgia'; ctx.fillStyle = '#cfe3c0';
  ctx.fillText('Press Enter to roam again', W / 2, 420);
}

// screenshot staging: ?shot=title|village|drive|bridge|done
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'village') { mode = 'play'; player.x = village.x - 60; player.y = village.y + 60; say('Relight the three ember beacons. Follow the gold marker!'); }
if (shot === 'drive') { mode = 'play'; player.inCar = true; car.x = 1500; car.y = 1330; car.angle = -0.35; player.x = car.x; player.y = car.y; beacons[0].lit = true; say('Driving! WASD to drive, E to step out.'); }
if (shot === 'bridge') { mode = 'play'; player.x = bridge.x - 260; player.y = bridge.y + 40; beacons[0].lit = true; beacons[1].lit = true; }
if (shot === 'done') { mode = 'done'; beacons.forEach((b) => (b.lit = true)); questStage = 2; finishMs = 184000; player.x = shrine.x; player.y = shrine.y + 120; }

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt);
  const c = cam();
  if (mode === 'title') drawTitle(c);
  else if (mode === 'done') drawDone(c);
  else { drawWorld(c); drawHUD(c); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
