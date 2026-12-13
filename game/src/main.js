// The Ninth Tide — Tactics of Vessal.
// A complete turn-based tactics game: five heroes hold a reef city against the rising tide.
// Grid movement with AP, hit/damage/counter forecasts, terrain (spire/rock/coral/wall/basin),
// a tide gauge that submerges low ground from round 3, enemy intents, linked attacks, status
// effects, destructible cover, reinforcements, a two-phase boss with telegraphed AoE,
// three missions (rout / hold the spires / slay the boss), difficulty select, undo, and
// synthesized WebAudio. Keyboard + mouse, fully offline, no assets.
import { COLS, ROWS, TERRAIN, HEROES, FOES, DIFFICULTY, MISSIONS, tideAt, tideLabel } from './data.js';
import { drawTile, drawUnit, drawWater, hashSeed } from './art.js';

const W = 1280, H = 800;
const BX = 18, BY = 104, TILE = 61;              // board origin + tile size (12x9)
const PX = 766, PW = 496;                        // right panel
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
let rngState = (parseInt(params.get('seed') || '1', 10) * 2654435761) >>> 0;
function rnd() { rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0; return rngState / 4294967296; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const key = (c, r) => c + ',' + r;
const dist = (a, b) => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
const inBoard = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS;

const G = {
  screen: 'title', missionIdx: 0, diffIdx: 1, round: 1, phase: 'player',
  units: [], selected: null, hover: null, cursor: { col: 5, row: 7 },
  log: [], score: 0, kills: 0, coverHp: {}, telegraph: [], bossPhase2: false,
  undoSnap: null, speed: 1, muted: false, abilityMode: false, showDanger: true,
  floaters: [], particles: [], buttons: [], result: null, spireHeldRounds: 0,
  shake: 0, time: 0, enemyQueue: [], banner: '', bannerUntil: 0,
};

function mission() { return MISSIONS[G.missionIdx]; }
function terrainAt(c, r) { return TERRAIN[mission().map[r][c]]; }
function charAt(c, r) { return mission().map[r][c]; }
function submerged(c, r) { return tideAt(G.round) >= terrainAt(c, r).surgeAt; }
function unitAt(c, r) { return G.units.find(u => u.alive && u.col === c && u.row === r); }
function heroes() { return G.units.filter(u => u.side === 'hero' && u.alive); }
function foes() { return G.units.filter(u => u.side === 'foe' && u.alive); }
function say(msg) { G.log.push(msg); if (G.log.length > 40) G.log.shift(); statusEl.textContent = msg; }
function banner(text) { G.banner = text; G.bannerUntil = G.time + 2200; }

let uidSeq = 1;
function makeHero(def, col, row) {
  return { uid: uidSeq++, id: def.id, type: def.id, name: def.name, title: def.title, side: 'hero',
    col, row, px: col, py: row, hp: def.hp, maxhp: def.hp, atk: def.atk, def: def.def,
    move: def.move, range: def.range, hit: def.hit, crit: def.crit, spd: def.spd,
    color: def.color, dark: def.dark, weapon: def.weapon, ability: def.ability,
    acted: false, moved: false, alive: true, status: {}, intent: '' };
}
function makeFoe(type, col, row) {
  const def = FOES[type], diff = DIFFICULTY[G.diffIdx];
  const hp = Math.round(def.hp * diff.foeHp);
  return { uid: uidSeq++, id: type, type, name: def.name, title: type === 'boss' ? 'Devourer of Tides' : 'Reef Horror',
    side: 'foe', col, row, px: col, py: row, hp, maxhp: hp, atk: def.atk + diff.foeAtk, def: def.def,
    move: def.move, range: def.range, hit: def.hit, crit: def.crit, spd: def.spd,
    color: def.color, dark: def.dark, weapon: '', ability: null,
    acted: false, moved: false, alive: true, status: {}, intent: '' };
}

function startMission(idx, diffIdx) {
  G.missionIdx = idx; if (diffIdx !== undefined) G.diffIdx = diffIdx;
  const m = mission();
  G.screen = 'play'; G.round = 1; G.phase = 'player'; G.selected = null; G.abilityMode = false;
  G.log = []; G.score = 0; G.kills = 0; G.telegraph = []; G.bossPhase2 = false;
  G.undoSnap = null; G.result = null; G.spireHeldRounds = 0; G.floaters = []; G.particles = [];
  G.coverHp = {};
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const ch = m.map[r][c];
    if (ch === 'R') G.coverHp[key(c, r)] = 18;
    if (ch === 'C') G.coverHp[key(c, r)] = 12;
  }
  G.units = [
    ...HEROES.map((h, i) => makeHero(h, m.heroes[i][0], m.heroes[i][1])),
    ...m.foes.map(([t, c, r]) => makeFoe(t, c, r)),
  ];
  say(m.intro);
  say('Objective: ' + m.objective);
  say('Click a hero, then a blue tile to move. Click a foe in range to attack.');
  computeIntents();
  banner(m.name);
  sfx('start');
}

// ---------- rules ----------
function losBlocked(c1, r1, c2, r2) {
  const steps = Math.max(Math.abs(c2 - c1), Math.abs(r2 - r1)) * 2;
  for (let i = 1; i < steps; i++) {
    const c = Math.round(c1 + (c2 - c1) * i / steps), r = Math.round(r1 + (r2 - r1) * i / steps);
    if ((c !== c1 || r !== r1) && (c !== c2 || r !== r2) && charAt(c, r) === 'W') return true;
  }
  return false;
}
function effRange(u) { return u.range + (charAt(u.col, u.row) === 'S' ? 1 : 0); }
function canHit(att, def) {
  return dist(att, def) <= effRange(att) && dist(att, def) >= 1 && !losBlocked(att.col, att.row, def.col, def.row);
}
function reachable(u) {
  const out = new Map(); // key -> {cost, path:[{col,row}]}
  if (u.status.rooted) { out.set(key(u.col, u.row), { cost: 0, path: [] }); return out; }
  const budget = u.moved ? 0 : u.move;
  const seen = new Map([[key(u.col, u.row), 0]]);
  const queue = [{ col: u.col, row: u.row, cost: 0, path: [] }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const k = key(cur.col, cur.row);
    if (!out.has(k) || cur.cost < out.get(k).cost) out.set(k, { cost: cur.cost, path: cur.path });
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = cur.col + dc, r = cur.row + dr;
      if (!inBoard(c, r)) continue;
      const t = terrainAt(c, r);
      if (t.move > 90) continue;
      const occ = unitAt(c, r);
      if (occ && occ.side !== u.side) continue;               // cannot pass through foes
      let step = t.move + (submerged(c, r) && charAt(c, r) !== '~' ? 1 : 0);
      const cost = cur.cost + step;
      if (cost > budget) continue;
      if (seen.has(key(c, r)) && seen.get(key(c, r)) <= cost) continue;
      seen.set(key(c, r), cost);
      queue.push({ col: c, row: r, cost, path: [...cur.path, { col: c, row: r }] });
    }
  }
  for (const [k] of [...out]) { const [c, r] = k.split(',').map(Number); if (unitAt(c, r) && unitAt(c, r) !== u) out.delete(k); }
  return out;
}
function dangerTiles() {
  const set = new Set();
  for (const f of foes()) {
    const reach = reachable({ ...f, moved: false, status: {} });
    for (const [k] of reach) {
      const [c, r] = k.split(',').map(Number);
      for (let dc = -f.range; dc <= f.range; dc++) for (let dr = -f.range; dr <= f.range; dr++) {
        if (Math.abs(dc) + Math.abs(dr) > f.range || (dc === 0 && dr === 0)) continue;
        const tc = c + dc, tr = r + dr;
        if (inBoard(tc, tr) && !losBlocked(c, r, tc, tr)) set.add(key(tc, tr));
      }
    }
  }
  return set;
}
function linkedBonus(att, def) {
  // an ally standing beside the target joins the strike: +2 damage, shown in the forecast
  return G.units.some(u => u.alive && u.side === att.side && u !== att && dist(u, def) === 1) ? 2 : 0;
}
function forecast(att, def, opts = {}) {
  const tDef = terrainAt(def.col, def.row);
  const elevDiff = terrainAt(att.col, att.row).elev - tDef.elev;
  const soaked = def.status.soaked ? 2 : 0;
  const marked = def.status.marked ? 2 : 0;
  const linked = opts.noLinked ? 0 : linkedBonus(att, def);
  const ignoreDef = opts.ignoreDef ? def.def + tDef.def : 0;
  const dmg = Math.max(1, att.atk - def.def - tDef.def + ignoreDef + linked + marked + soaked + (elevDiff > 0 ? 1 : 0));
  const hit = clamp(att.hit + elevDiff * 5 + (charAt(att.col, att.row) === 'S' ? 10 : 0) - tDef.def * 3, 35, 98);
  const critDmg = Math.round(dmg * 1.5);
  const killChance = dmg >= def.hp + (def.status.shield || 0) ? hit : (critDmg >= def.hp + (def.status.shield || 0) ? Math.round(hit * att.crit / 100) : 0);
  let counter = null;
  if (def.alive && canHit(def, att) && !opts.noCounter) {
    const cDmg = Math.max(1, def.atk - att.def - terrainAt(att.col, att.row).def);
    const cHit = clamp(def.hit - elevDiff * 5, 35, 98);
    counter = { dmg: cDmg, hit: cHit };
  }
  return { hit, dmg, crit: att.crit, critDmg, linked, elevDiff, killChance, counter };
}
function computeIntents() {
  for (const f of foes()) {
    let best = null, bestD = 99;
    for (const h of heroes()) { const d = dist(f, h); if (d < bestD) { bestD = d; best = h; } }
    if (!best) { f.intent = ''; continue; }
    const fc = forecast(f, best, { noCounter: true, noLinked: true });
    f.intentTarget = best.name;
    f.intent = bestD <= f.move + f.range ? `→ ${best.name} ${fc.dmg}` : `→ ${best.name}`;
  }
}
function applyDamage(target, amount, sourceName) {
  let left = amount;
  if (target.status.shield) {
    const absorbed = Math.min(target.status.shield, left);
    target.status.shield -= absorbed; left -= absorbed;
    if (absorbed) floater(target, `shield -${absorbed}`, '#9fd8ff');
    if (!target.status.shield) delete target.status.shield;
  }
  target.hp -= left;
  floater(target, `-${left}`, target.side === 'hero' ? '#ff8a7a' : '#ffd75e');
  burst(target, target.side === 'hero' ? '#ff8a7a' : '#ffd75e');
  if (target.hp <= 0 && target.alive) {
    target.hp = 0; target.alive = false;
    say(`${target.name} falls${sourceName ? ' to ' + sourceName : ''}.`);
    burst(target, '#ffffff', 22);
    if (target.side === 'foe') { G.kills++; G.score += target.type === 'boss' ? 500 : 100; }
    if (G.selected === target) G.selected = null;
  }
  checkBossPhase();
}
function checkBossPhase() {
  const boss = G.units.find(u => u.type === 'boss' && u.alive);
  if (boss && !G.bossPhase2 && boss.hp <= boss.maxhp / 2) {
    G.bossPhase2 = true;
    banner('VESSKAR ENRAGES — the Maw opens wider!');
    say('Vesskar phase 2: it will telegraph a Maw Slam (purple tiles) each round. Move out!');
    boss.atk += 3; boss.move += 1;
    sfx('boss');
    telegraphMaw(boss);
  }
}
function telegraphMaw(boss) {
  // 3x3 around the hero cluster densest in range of the boss
  let best = null, bestN = -1;
  for (const h of heroes()) {
    const n = heroes().filter(o => Math.abs(o.col - h.col) <= 1 && Math.abs(o.row - h.row) <= 1).length;
    if (n > bestN) { bestN = n; best = h; }
  }
  if (!best) return;
  G.telegraph = [];
  for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
    const c = best.col + dc, r = best.row + dr;
    if (inBoard(c, r)) G.telegraph.push({ col: c, row: r });
  }
  say(`Vesskar telegraphs Maw Slam around ${best.name} — it lands at your next round start (10 dmg).`);
}
function floater(u, text, color) {
  G.floaters.push({ col: u.col, row: u.row, text, color, born: G.time, dx: (rnd() - 0.5) * 22 });
}
function burst(u, color, n = 12) {
  for (let i = 0; i < n; i++) G.particles.push({
    x: BX + (u.col + 0.5) * TILE, y: BY + (u.row + 0.4) * TILE,
    vx: (rnd() - 0.5) * 130, vy: -40 - rnd() * 110, born: G.time, life: 550 + rnd() * 400, color,
  });
}

// ---------- actions ----------
function selectUnit(u) {
  G.selected = u; G.abilityMode = false;
  if (u) { G.cursor = { col: u.col, row: u.row }; sfx('select'); }
}
function doMove(u, c, r) {
  G.undoSnap = { uid: u.uid, col: u.col, row: u.row };
  u.col = c; u.row = r; u.moved = true;
  say(`${u.name} moves to ${terrainAt(c, r).name}${submerged(c, r) ? ' (submerged!)' : ''}.`);
  sfx('move');
}
function undoMove() {
  const s = G.undoSnap; if (!s) return;
  const u = G.units.find(x => x.uid === s.uid);
  if (u && u.alive && !u.acted) { u.col = s.col; u.row = s.row; u.moved = false; say(`${u.name} undoes the move.`); }
  G.undoSnap = null;
}
function strike(att, def, opts = {}) {
  const fc = forecast(att, def, opts);
  const roll = rnd() * 100;
  if (roll > fc.hit) {
    floater(def, 'MISS', '#cfe8ef'); say(`${att.name} attacks ${def.name} — miss (${fc.hit}% hit).`); sfx('miss');
    return fc;
  }
  const crit = rnd() * 100 < fc.crit;
  const dmg = crit ? fc.critDmg : fc.dmg;
  say(`${att.name} hits ${def.name} for ${dmg}${crit ? ' CRIT' : ''}${fc.linked ? ' (linked +2)' : ''}. ${def.name} HP ${Math.max(0, def.hp - dmg)}/${def.maxhp}.`);
  applyDamage(def, dmg, att.name);
  sfx(crit ? 'crit' : 'hit');
  if (att.side === 'hero') G.score += dmg * 2;
  return fc;
}
function doAttack(att, def) {
  strike(att, def);
  att.acted = true; G.undoSnap = null;
  if (def.alive && canHit(def, att)) {
    say(`${def.name} counters!`);
    setTimeout(() => { if (def.alive && att.alive) strike(def, att, { noCounter: true }); afterAction(); }, 340 / G.speed);
  } else afterAction();
}
function attackCover(u, c, r) {
  const k = key(c, r), ch = charAt(c, r);
  G.coverHp[k] -= Math.max(2, u.atk - 2);
  u.acted = true; G.undoSnap = null;
  say(`${u.name} smashes the ${terrainAt(c, r).name} (${Math.max(0, G.coverHp[k])} HP left).`);
  burst({ col: c, row: r }, ch === 'C' ? '#f2708a' : '#b8ab94', 16);
  sfx('hit');
  if (G.coverHp[k] <= 0) { say(`The ${terrainAt(c, r).name} crumbles — cover gone.`); G.coverHp[k] = 0; }
  afterAction();
}
function coverAlive(c, r) { const k = key(c, r); return G.coverHp[k] === undefined || G.coverHp[k] > 0; }

function doAbility(u, c, r) {
  const target = unitAt(c, r);
  if (u.id === 'sefin') {                       // Tide Surge: 3x3 AoE + rooted + soaked
    if (Math.abs(c - u.col) + Math.abs(r - u.row) > 3) return false;
    say(`Sefin calls the Tide Surge!`);
    for (const f of foes()) if (Math.abs(f.col - c) <= 1 && Math.abs(f.row - r) <= 1) {
      f.status.rooted = 1; f.status.soaked = 2;
      applyDamage(f, 7, 'Tide Surge');
    }
    for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++)
      if (inBoard(c + dc, r + dr)) burst({ col: c + dc, row: r + dr }, '#6fe3f2', 8);
    sfx('wave');
  } else if (u.id === 'marra') {                // Dragline: pull + mark
    if (!target || target.side !== 'foe' || dist(u, target) > 3) return false;
    target.status.marked = 2;
    applyDamage(target, 8, 'Dragline');
    if (target.alive) {
      const dc = Math.sign(u.col - target.col), dr = Math.sign(u.row - target.row);
      const nc = target.col + (Math.abs(u.col - target.col) >= Math.abs(u.row - target.row) ? dc : 0);
      const nr = target.row + (Math.abs(u.col - target.col) >= Math.abs(u.row - target.row) ? 0 : dr);
      if (inBoard(nc, nr) && !unitAt(nc, nr) && terrainAt(nc, nr).move < 90) { target.col = nc; target.row = nr; }
      say(`Marra drags ${target.name} in and Marks it (+2 damage taken).`);
    }
    sfx('hit');
  } else if (u.id === 'bould') {                // Aegis Wall: instant, no target
    for (const h of heroes()) if (dist(u, h) <= 1) { h.status.shield = (h.status.shield || 0) + 10; floater(h, '+10 shield', '#9fd8ff'); }
    for (const f of foes()) if (dist(u, f) === 1) { f.status.rooted = 1; floater(f, 'ROOTED', '#ffd75e'); }
    say('Bould raises the Aegis Wall — shields up, adjacent foes rooted.');
    sfx('shield');
  } else if (u.id === 'ilya') {                 // Piercing Gale: ignore defence + mark
    if (!target || target.side !== 'foe' || dist(u, target) > 5 || losBlocked(u.col, u.row, c, r)) return false;
    target.status.marked = 2;
    strike(u, target, { ignoreDef: true, noCounter: true });
    say(`Ilya's Piercing Gale Marks ${target.name}.`);
  } else if (u.id === 'noor') {                 // Lantern Bloom: heal + cleanse + shield
    if (!target || target.side !== 'hero' || dist(u, target) > 3) return false;
    const healed = Math.min(14, target.maxhp - target.hp);
    target.hp += healed; delete target.status.rooted; delete target.status.soaked;
    target.status.shield = (target.status.shield || 0) + 4;
    floater(target, `+${healed} HP`, '#8affb0'); burst(target, '#8affb0', 14);
    say(`Noor's Lantern Bloom heals ${target.name} for ${healed} and cleanses it.`);
    sfx('heal');
  } else return false;
  u.acted = true; G.abilityMode = false; G.undoSnap = null; G.score += 15;
  afterAction();
  return true;
}
function afterAction() { computeIntents(); checkEnd(); }

function endPlayerTurn() {
  if (G.phase !== 'player' || G.screen !== 'play') return;
  const m = mission();
  if (m.kind === 'hold') {
    const onSpire = heroes().some(h => charAt(h.col, h.row) === 'S');
    if (onSpire) { G.spireHeldRounds++; say(`Spires held: ${G.spireHeldRounds}/${m.surviveRounds} rounds.`); }
    else say('WARNING: no hero on a spire this round — the song falters!');
  }
  G.phase = 'enemy'; G.selected = null; G.abilityMode = false; G.undoSnap = null;
  banner('Enemy phase');
  sfx('enemy');
  G.enemyQueue = foes().sort((a, b) => b.spd - a.spd);
  setTimeout(enemyStep, 500 / G.speed);
}
function enemyStep() {
  if (G.screen !== 'play') return;
  const f = G.enemyQueue.shift();
  if (!f) return startRound();
  if (!f.alive || !heroes().length) return setTimeout(enemyStep, 60);
  // choose the hero this foe can hurt most / reach soonest
  let target = null, bestScore = -1e9;
  for (const h of heroes()) {
    const s = -dist(f, h) * 10 + (h.maxhp - h.hp) * 0.6 + (charAt(h.col, h.row) === 'S' ? 6 : 0);
    if (s > bestScore) { bestScore = s; target = h; }
  }
  // move to the reachable tile that best enables an attack (prefer cover/high ground)
  const reach = reachable({ ...f, moved: false });
  let bestTile = { col: f.col, row: f.row }, bestTileScore = -1e9;
  for (const [k] of reach) {
    const [c, r] = k.split(',').map(Number);
    const d = Math.abs(c - target.col) + Math.abs(r - target.row);
    let s = -d * 12 + terrainAt(c, r).def * 3 + terrainAt(c, r).elev * 2 - (submerged(c, r) ? 9 : 0);
    if (d <= f.range && d >= 1 && !losBlocked(c, r, target.col, target.row)) s += 60;
    if (s > bestTileScore) { bestTileScore = s; bestTile = { col: c, row: r }; }
  }
  f.col = bestTile.col; f.row = bestTile.row; f.moved = true;
  const delay = 420 / G.speed;
  setTimeout(() => {
    if (f.alive && target.alive && canHit(f, target)) {
      strike(f, target, { noLinked: true });
      if (f.type === 'spitter' && target.alive) { target.status.soaked = 2; floater(target, 'SOAKED', '#bfe86a'); }
      if (f.type === 'crab' && target.alive && rnd() < 0.3) { target.status.rooted = 1; floater(target, 'ROOTED', '#ffd75e'); say(`${target.name} is pinned by the crab!`); }
      if (target.alive && canHit(target, f)) setTimeout(() => { if (target.alive && f.alive) strike(target, f, { noCounter: true }); }, 300 / G.speed);
    } else if (f.type === 'boss' && G.bossPhase2) {
      telegraphMaw(f);
    }
    checkEnd();
    setTimeout(enemyStep, delay);
  }, delay);
}
function startRound() {
  if (G.screen !== 'play') return;
  G.round++;
  G.phase = 'player';
  const m = mission();
  // Maw Slam lands
  if (G.telegraph.length) {
    say('The Maw Slam lands!');
    G.shake = 9; sfx('slam');
    for (const t of G.telegraph) {
      burst({ col: t.col, row: t.row }, '#e86aa8', 10);
      const u = unitAt(t.col, t.row);
      if (u && u.side === 'hero') applyDamage(u, 10, 'Maw Slam');
    }
    G.telegraph = [];
  }
  // tide + terrain upkeep
  banner(`Round ${G.round} — ${tideLabel(G.round)}`);
  say(`Round ${G.round}. ${tideLabel(G.round)}.`);
  for (const u of G.units.filter(x => x.alive)) {
    const ch = charAt(u.col, u.row);
    if (submerged(u.col, u.row) && ch !== 'S') {
      const dmg = ch === '~' ? 4 : 3;
      say(`${u.name} is caught by the surge (-${dmg}).`);
      applyDamage(u, dmg, 'the tide');
    }
    if (ch === 'C' && coverAlive(u.col, u.row) && u.alive && u.hp < u.maxhp) {
      u.hp = Math.min(u.maxhp, u.hp + 3); floater(u, '+3 coral', '#8affb0');
    }
    for (const s of ['rooted', 'marked', 'soaked']) if (u.status[s]) { u.status[s]--; if (!u.status[s]) delete u.status[s]; }
    u.acted = false; u.moved = false;
  }
  for (const wave of m.waves || []) if (wave.round === G.round) {
    for (const [t, c, r] of wave.foes) if (!unitAt(c, r)) { G.units.push(makeFoe(t, c, r)); burst({ col: c, row: r }, '#ff9a8a', 14); }
    say('Reinforcements crawl from the channels!');
    banner('Reinforcements!');
    sfx('enemy');
  }
  computeIntents();
  checkEnd();
  sfx('turn');
}
function checkEnd() {
  if (G.screen !== 'play') return;
  const m = mission();
  const bossDead = m.kind === 'boss' && !G.units.some(u => u.type === 'boss' && u.alive);
  const routed = m.kind === 'rout' && foes().length === 0 && !(m.waves || []).some(w => w.round > G.round);
  const held = m.kind === 'hold' && G.spireHeldRounds >= m.surviveRounds;
  if (bossDead || routed || held) return finish(true);
  if (heroes().length === 0) return finish(false);
  if (m.kind === 'hold' && G.round > m.surviveRounds + 3 && G.spireHeldRounds < m.surviveRounds) return finish(false);
}
function finish(won) {
  G.screen = 'end';
  const hpLeft = heroes().reduce((s, h) => s + h.hp, 0);
  G.score += won ? 300 + hpLeft * 3 + Math.max(0, (mission().par + 3 - G.round)) * 40 : 0;
  G.result = { won, rounds: G.round, kills: G.kills, hpLeft, score: G.score,
    heroesAlive: heroes().length, mission: mission().name };
  say(won ? 'Victory! Vessal stands.' : 'The tide takes Vessal...');
  sfx(won ? 'win' : 'lose');
}

// ---------- audio: tiny synth, no assets ----------
let AC = null, masterGain = null;
function audio() {
  if (AC) return AC;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = AC.createGain(); masterGain.gain.value = G.muted ? 0 : 0.5; masterGain.connect(AC.destination);
  } catch { AC = null; }
  return AC;
}
function tone(freq, dur, type = 'sine', vol = 0.16, slide = 0, delay = 0) {
  const ac = audio(); if (!ac || G.muted) return;
  const t0 = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(masterGain); o.start(t0); o.stop(t0 + dur + 0.02);
}
function sfx(name) {
  if (params.get('shot')) return;
  switch (name) {
    case 'select': tone(660, 0.07, 'triangle', 0.08); break;
    case 'move': tone(330, 0.12, 'sine', 0.1, 140); break;
    case 'hit': tone(180, 0.16, 'square', 0.12, -90); tone(90, 0.2, 'sine', 0.18, -40); break;
    case 'crit': tone(880, 0.2, 'square', 0.1, 440); tone(140, 0.25, 'sine', 0.2, -70); break;
    case 'miss': tone(520, 0.14, 'sine', 0.07, -260); break;
    case 'heal': [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.1, 0, i * 0.09)); break;
    case 'wave': tone(220, 0.5, 'sine', 0.16, 330); tone(440, 0.4, 'triangle', 0.08, 220, 0.08); break;
    case 'shield': tone(392, 0.3, 'triangle', 0.12); tone(587, 0.3, 'triangle', 0.08, 0, 0.07); break;
    case 'enemy': tone(196, 0.35, 'sawtooth', 0.06, -60); break;
    case 'turn': tone(587, 0.16, 'triangle', 0.1); tone(880, 0.2, 'triangle', 0.08, 0, 0.1); break;
    case 'boss': tone(98, 0.8, 'sawtooth', 0.14, 60); tone(147, 0.8, 'square', 0.06, 40, 0.1); break;
    case 'slam': tone(70, 0.6, 'sine', 0.3, -35); tone(120, 0.4, 'square', 0.1, -60); break;
    case 'start': [392, 523, 659].forEach((f, i) => tone(f, 0.25, 'triangle', 0.1, 0, i * 0.1)); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, 0, i * 0.14)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'sine', 0.12, 0, i * 0.18)); break;
  }
}

// ---------- rendering ----------
function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  const scale = Math.min(innerWidth / W, innerHeight / H);
  G.view = { scale, ox: (innerWidth - W * scale) / 2, oy: (innerHeight - H * scale) / 2, dpr };
}
addEventListener('resize', fitCanvas); fitCanvas();

function rr(x, y, w, h, rad) {
  ctx.beginPath();
  ctx.moveTo(x + rad, y); ctx.arcTo(x + w, y, x + w, y + h, rad); ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad); ctx.arcTo(x, y, x + w, y, rad); ctx.closePath();
}
function text(str, x, y, size = 14, color = '#eaf6f8', align = 'left', weight = '600', font = 'system-ui, sans-serif') {
  ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function panel(x, y, w, h, fill = 'rgba(8,38,50,0.88)') {
  ctx.fillStyle = fill; rr(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(127,216,220,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function button(x, y, w, h, label, fn, opts = {}) {
  const hov = G.mouse && G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.fillStyle = opts.disabled ? 'rgba(60,80,90,0.7)' : opts.primary ? (hov ? '#2fa8b8' : '#1d7d8c') : (hov ? 'rgba(47,140,160,0.85)' : 'rgba(16,70,88,0.9)');
  rr(x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = opts.primary ? '#aef2f7' : 'rgba(127,216,220,0.5)'; ctx.lineWidth = opts.primary ? 2 : 1.2; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 15, opts.disabled ? '#8aa4ac' : '#ffffff', 'center', '700');
  if (!opts.disabled) G.buttons.push({ x, y, w, h, fn });
}
function tileXY(c, r) { return [BX + c * TILE, BY + r * TILE]; }

function drawBackground() {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0a3444'); grad.addColorStop(0.55, '#072636'); grad.addColorStop(1, '#041a26');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // distant reef silhouettes + god rays
  ctx.fillStyle = 'rgba(20,90,110,0.35)';
  for (let i = 0; i < 7; i++) {
    const x = i * 200 + hashSeed(i, 3, 9) * 80;
    ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + 40, H - 130 - hashSeed(i, 5, 1) * 160);
    ctx.lineTo(x + 90, H); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(160,235,245,0.05)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); const x = 150 + i * 320;
    ctx.moveTo(x, 0); ctx.lineTo(x + 90, 0); ctx.lineTo(x + 260, H); ctx.lineTo(x + 60, H); ctx.closePath(); ctx.fill();
  }
  // drifting plankton motes
  ctx.fillStyle = 'rgba(200,245,250,0.5)';
  for (let i = 0; i < 46; i++) {
    const x = (hashSeed(i, 11, 2) * W + G.time / 90 * (1 + hashSeed(i, 1, 1))) % W;
    const y = (hashSeed(i, 7, 4) * H + Math.sin(G.time / 900 + i) * 9 + H) % H;
    ctx.beginPath(); ctx.arc(x, y, 1.4, 0, 7); ctx.fill();
  }
}

function drawHeader() {
  panel(12, 8, W - 24, 50);
  text('THE NINTH TIDE', 28, 34, 25, '#aef2f7', 'left', '800', 'Georgia, serif');
  text(mission().name, 300, 34, 16, '#eaf6f8', 'left', '700');
  text(`Round ${G.round}`, 700, 26, 15, '#ffd75e', 'center', '800');
  text(G.phase === 'player' ? 'Your phase' : 'Enemy phase', 700, 46, 12, G.phase === 'player' ? '#8affb0' : '#ff9a8a', 'center', '700');
  // tide gauge: 9 segments + 3-round forecast
  text('TIDE', 766, 24, 11, '#9fd8e8', 'left', '800');
  for (let i = 0; i < 9; i++) {
    const x = 812 + i * 26;
    ctx.fillStyle = i < tideAt(G.round) ? (i >= 6 ? '#e86a5a' : '#2fb7c9') : 'rgba(120,160,175,0.3)';
    rr(x, 14, 21, 17, 4); ctx.fill();
    text(String(i + 1), x + 10.5, 23, 10, '#06222e', 'center', '800');
  }
  text(tideLabel(G.round), 812, 46, 12.5, '#cfe8ef', 'left', '600');
  const fc = [1, 2, 3].map(d => `R${G.round + d}: tide ${tideAt(G.round + d)}`).join('   ');
  text('Forecast  ' + fc, W - 28, 46, 12, '#9fd8e8', 'right', '600');
  text(`Score ${G.score}`, W - 28, 22, 15, '#ffd75e', 'right', '800');
}

function drawTurnStrip() {
  const order = [...G.units].filter(u => u.alive).sort((a, b) => b.spd - a.spd);
  text('TURN', 20, 79, 11, '#9fd8e8', 'left', '800');
  let x = 66;
  for (const u of order) {
    const w = u.side === 'hero' ? 104 : 100;
    if (x + w > W - 16) break;
    const done = u.side === 'hero' && u.acted;
    ctx.fillStyle = u.side === 'hero' ? (done ? 'rgba(40,80,70,0.75)' : 'rgba(24,110,90,0.9)') : 'rgba(120,44,52,0.9)';
    rr(x, 63, w, 32, 8); ctx.fill();
    ctx.strokeStyle = G.selected === u ? '#ffd75e' : 'rgba(255,255,255,0.25)'; ctx.lineWidth = G.selected === u ? 2.5 : 1; ctx.stroke();
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(x + 15, 79, 8, 0, 7); ctx.fill();
    text(u.name.split(',')[0].replace('Brine ','').replace('Barnacle ','').replace('Reef ',''), x + 27, 73, 12, '#ffffff', 'left', '700');
    text(`HP ${u.hp} · SPD ${u.spd}`, x + 27, 88, 10.5, '#cfe8ef', 'left', '600');
    x += w + 7;
  }
}

function drawBoard() {
  const m = mission();
  // board frame with elevation shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(BX - 7, BY - 4, COLS * TILE + 14, ROWS * TILE + 16, 14); ctx.fill();
  const sel = G.selected;
  const reach = sel && sel.side === 'hero' && G.phase === 'player' && !sel.acted ? reachable(sel) : null;
  const danger = G.showDanger && G.phase === 'player' ? dangerTiles() : new Set();
  const hoverPath = reach && G.hover && reach.has(key(G.hover.col, G.hover.row)) ? reach.get(key(G.hover.col, G.hover.row)).path : null;

  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const [x, y] = tileXY(c, r), ch = m.map[r][c];
    drawTile(ctx, x, y, TILE, ch, c, r, submerged(c, r), G.time, G.coverHp[key(c, r)]);
    if ((ch === 'R' || ch === 'C') && !coverAlive(c, r)) {
      ctx.fillStyle = 'rgba(70,60,50,0.55)'; ctx.fillRect(x + 4, y + TILE - 16, TILE - 8, 12);
      text('rubble', x + TILE / 2, y + TILE - 10, 10, '#d8cbb2', 'center', '700');
    }
  }
  // danger zone (enemy threat) under movement so both stay readable
  for (const k of danger) {
    const [c, r] = k.split(',').map(Number); const [x, y] = tileXY(c, r);
    ctx.fillStyle = 'rgba(230,60,50,0.11)'; ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(230,60,50,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 3, y + TILE - 3); ctx.lineTo(x + TILE - 3, y + 3); ctx.stroke();
  }
  if (reach) for (const [k] of reach) {
    const [c, r] = k.split(',').map(Number); const [x, y] = tileXY(c, r);
    ctx.fillStyle = 'rgba(70,160,255,0.52)'; rr(x + 3, y + 3, TILE - 6, TILE - 6, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(x + TILE / 2, y + TILE / 2, 3.4, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(210,240,255,0.95)'; ctx.lineWidth = 2.4; ctx.stroke();
  }
  if (sel && sel.side === 'hero' && !sel.acted) { // attack range ring tiles
    for (const f of foes()) if (canHit(sel, f)) {
      const [x, y] = tileXY(f.col, f.row);
      ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 3; rr(x + 3, y + 3, TILE - 6, TILE - 6, 9); ctx.stroke();
    }
    if (G.abilityMode) {
      const rad = sel.id === 'ilya' ? 5 : 3;
      for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++)
        if (Math.abs(c - sel.col) + Math.abs(r - sel.row) <= rad) {
          const [x, y] = tileXY(c, r);
          ctx.fillStyle = 'rgba(255,215,94,0.20)'; ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
        }
    }
  }
  // boss telegraph
  for (const t of G.telegraph) {
    const [x, y] = tileXY(t.col, t.row);
    const pulse = 0.3 + Math.sin(G.time / 180) * 0.16;
    ctx.fillStyle = `rgba(200,60,160,${pulse})`; ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = '#ff8ad0'; ctx.lineWidth = 2.5; rr(x + 3, y + 3, TILE - 6, TILE - 6, 8); ctx.stroke();
    text('!', x + TILE / 2, y + 13, 17, '#ffd2ec', 'center', '900');
  }
  if (hoverPath && hoverPath.length) { // path preview dots + cost
    ctx.fillStyle = '#ffffff';
    for (const p of hoverPath) {
      const [x, y] = tileXY(p.col, p.row);
      ctx.beginPath(); ctx.arc(x + TILE / 2, y + TILE / 2, 5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#1d7d8c'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  // cursor + hover
  const cur = G.hover || G.cursor;
  if (cur && inBoard(cur.col, cur.row)) {
    const [x, y] = tileXY(cur.col, cur.row);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; rr(x + 1.5, y + 1.5, TILE - 3, TILE - 3, 9); ctx.stroke();
  }

  // units sorted back-to-front, tweened toward their tile
  const sorted = [...G.units].filter(u => u.alive).sort((a, b) => a.py - b.py);
  for (const u of sorted) {
    u.px += (u.col - u.px) * 0.22; u.py += (u.row - u.py) * 0.22;
    const cx = BX + (u.px + 0.5) * TILE, cy = BY + (u.py + 0.5) * TILE;
    if (G.selected === u) {
      ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.ellipse(cx, cy + TILE * 0.36, 24, 9, 0, 0, 7); ctx.stroke();
    }
    if (u.side === 'hero' && u.acted) ctx.globalAlpha = 0.55;
    drawUnit(ctx, u, cx, cy, TILE, G.time);
    ctx.globalAlpha = 1;
    // name plate + HP bar + status chips
    const bw = u.type === 'boss' ? 74 : 52, bx = cx - bw / 2, by = cy + TILE * 0.40;
    ctx.fillStyle = 'rgba(6,26,34,0.82)'; rr(bx - 2, by - 3, bw + 4, 17, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(bx, by + 7, bw, 5);
    const frac = clamp(u.hp / u.maxhp, 0, 1);
    ctx.fillStyle = frac > 0.5 ? '#4fce7d' : frac > 0.25 ? '#e8b23a' : '#e8543c';
    ctx.fillRect(bx, by + 7, bw * frac, 5);
    if (u.status.shield) { ctx.fillStyle = '#9fd8ff'; ctx.fillRect(bx, by + 4, bw * clamp(u.status.shield / u.maxhp, 0, 1), 3); }
    text(`${u.name.split(',')[0]} ${u.hp}`, cx, by + 1.5, 10.5, '#ffffff', 'center', '800');
    const chips = [];
    if (u.status.rooted) chips.push(['ROOT', '#ffd75e']);
    if (u.status.marked) chips.push(['MARK', '#ff8ad0']);
    if (u.status.soaked) chips.push(['SOAK', '#bfe86a']);
    if (u.status.shield) chips.push([`SH ${u.status.shield}`, '#9fd8ff']);
    chips.forEach(([label, color], i) => {
      const cxp = cx - (chips.length - 1) * 21 + i * 42;
      ctx.fillStyle = 'rgba(6,26,34,0.88)'; rr(cxp - 19, by - 21, 38, 15, 7); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.stroke();
      text(label, cxp, by - 13, 9.5, color, 'center', '800');
    });
    // enemy intent bubble
    if (u.side === 'foe' && u.intent) {
      const label = '⚔ ' + u.intent;
      ctx.font = '700 11px system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 14;
      const ix = clamp(cx - tw / 2, BX, BX + COLS * TILE - tw), iy = Math.max(BY + 2, cy - TILE * 0.78);
      ctx.fillStyle = 'rgba(90,18,26,0.9)'; rr(ix, iy, tw, 19, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(255,150,140,0.7)'; ctx.lineWidth = 1.2; ctx.stroke();
      text(label, ix + tw / 2, iy + 10, 11, '#ffd9d2', 'center', '700');
    }
    if (u.side === 'hero' && !u.acted && G.phase === 'player') {
      ctx.fillStyle = '#ffd75e'; ctx.beginPath(); ctx.arc(cx + 22, cy - TILE * 0.42, 4.5, 0, 7); ctx.fill();
    }
  }
  // particles + floaters
  for (const p of G.particles) {
    const age = (G.time - p.born) / 1000;
    ctx.globalAlpha = clamp(1 - (G.time - p.born) / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x + p.vx * age, p.y + p.vy * age + 190 * age * age, 3.2, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  G.particles = G.particles.filter(p => G.time - p.born < p.life);
  for (const f of G.floaters) {
    const age = (G.time - f.born) / 1000;
    ctx.globalAlpha = clamp(1.15 - age, 0, 1);
    const x = BX + (f.col + 0.5) * TILE + f.dx, y = BY + f.row * TILE + 6 - age * 42;
    ctx.font = '900 19px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(6,26,34,0.9)'; ctx.lineWidth = 4; ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1;
  G.floaters = G.floaters.filter(f => G.time - f.born < 1150);
}

function wrap(str, x, y, maxW, size = 13, color = '#d9edf2', lh = 17, weight = '600') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  const words = str.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { text(line, x, yy, size, color, 'left', weight); line = ''; yy += lh; }
    line += w + ' ';
  }
  if (line) text(line, x, yy, size, color, 'left', weight);
  return yy + lh;
}

function drawPanel() {
  panel(PX, BY, PW, 688);
  const m = mission();
  let y = BY + 22;
  text('OBJECTIVE', PX + 18, y, 12, '#9fd8e8', 'left', '800'); y += 19;
  y = wrap(m.objective, PX + 18, y, PW - 36, 14.5, '#ffffff', 19, '700');
  const progress = m.kind === 'rout' ? `Foes left: ${foes().length}   Kills: ${G.kills}`
    : m.kind === 'hold' ? `Spires held: ${G.spireHeldRounds}/${m.surviveRounds} rounds   Foes: ${foes().length}`
    : `Vesskar HP: ${(G.units.find(u => u.type === 'boss') || {}).hp ?? 0}   Foes: ${foes().length}${G.bossPhase2 ? '   PHASE 2' : ''}`;
  text(progress, PX + 18, y + 2, 13.5, '#ffd75e', 'left', '700'); y += 26;
  ctx.strokeStyle = 'rgba(127,216,220,0.3)'; ctx.beginPath(); ctx.moveTo(PX + 16, y); ctx.lineTo(PX + PW - 16, y); ctx.stroke(); y += 14;

  const sel = G.selected;
  const hoverUnit = G.hover ? unitAt(G.hover.col, G.hover.row) : null;
  const focus = hoverUnit && hoverUnit.side === 'foe' ? hoverUnit : sel;
  if (focus) {
    // portrait medallion with the real unit art, big
    ctx.fillStyle = 'rgba(20,80,100,0.65)'; rr(PX + 16, y, 104, 104, 12); ctx.fill();
    ctx.strokeStyle = focus.color; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.save(); ctx.beginPath(); rr(PX + 16, y, 104, 104, 12); ctx.clip();
    drawWater(ctx, PX + 16, y + 62, 104, 3, 3, G.time, false);
    const fake = { ...focus, col: 0, row: 0 };
    drawUnit(ctx, fake, PX + 68, y + 52, 96, G.time);
    ctx.restore();
    const tx = PX + 134;
    text(focus.name, tx, y + 13, focus.name.length > 18 ? 17 : 21, '#ffffff', 'left', '800', 'Georgia, serif');
    text(focus.title + (focus.weapon ? ' · ' + focus.weapon : ''), tx, y + 35, 13, '#9fd8e8', 'left', '600');
    text(`HP ${focus.hp}/${focus.maxhp}`, tx, y + 57, 15, focus.hp / focus.maxhp > 0.35 ? '#8affb0' : '#ff9a8a', 'left', '800');
    const bw = 190;
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; rr(tx + 92, y + 51, bw, 11, 5); ctx.fill();
    ctx.fillStyle = '#4fce7d'; rr(tx + 92, y + 51, bw * clamp(focus.hp / focus.maxhp, 0, 1), 11, 5); ctx.fill();
    text(`ATK ${focus.atk}   DEF ${focus.def}   MOV ${focus.move}   RNG ${focus.range}   HIT ${focus.hit}%   CRIT ${focus.crit}%`, tx, y + 79, 13.5, '#eaf6f8', 'left', '700');
    const ap = focus.side === 'hero' ? `AP: move ${focus.moved ? 'used' : 'ready'} · action ${focus.acted ? 'used' : 'ready'}` : `Intent: ${focus.intent || '—'}`;
    text(ap, tx, y + 98, 13, '#ffd75e', 'left', '700');
    y += 118;
    if (focus.ability) {
      ctx.fillStyle = 'rgba(255,215,94,0.12)'; rr(PX + 16, y, PW - 32, 46, 10); ctx.fill();
      ctx.strokeStyle = 'rgba(255,215,94,0.55)'; ctx.stroke();
      text('★ ' + focus.ability.name, PX + 28, y + 14, 14.5, '#ffd75e', 'left', '800');
      wrap(focus.ability.desc, PX + 28, y + 32, PW - 56, 12.5, '#f2e8c8', 15);
      y += 56;
    }
  } else {
    y = wrap('Select a hero to see their card. Blue tiles are movement, red-hatched tiles are enemy danger, red outlines are foes in range. Hover a foe for the combat forecast.', PX + 18, y + 8, PW - 36, 14, '#d9edf2', 19);
    y += 8;
  }

  // forecast panel: selected hero vs hovered foe (or the boss in staging)
  const foeFocus = hoverUnit && hoverUnit.side === 'foe' ? hoverUnit : null;
  if (sel && sel.side === 'hero' && foeFocus && !sel.acted) {
    const fc = forecast(sel, foeFocus);
    ctx.fillStyle = 'rgba(120,30,40,0.45)'; rr(PX + 16, y, PW - 32, 108, 12); ctx.fill();
    ctx.strokeStyle = '#ff8a7a'; ctx.lineWidth = 2; ctx.stroke();
    text(`FORECAST — ${sel.name} → ${foeFocus.name}`, PX + 28, y + 17, 15, '#ffd9d2', 'left', '800');
    text(`Hit ${fc.hit}%`, PX + 28, y + 43, 20, '#ffffff', 'left', '900');
    text(`Damage ${fc.dmg}`, PX + 150, y + 43, 20, '#ffd75e', 'left', '900');
    text(`Crit ${fc.crit}% (${fc.critDmg})`, PX + 300, y + 43, 16, '#ffb0e0', 'left', '800');
    const bits = [];
    if (fc.linked) bits.push('linked attack +2');
    if (fc.elevDiff > 0) bits.push('high ground +1 dmg/+hit');
    if (foeFocus.status.marked) bits.push('marked +2');
    if (foeFocus.status.soaked) bits.push('soaked +2');
    if (fc.killChance) bits.push(`kill chance ${fc.killChance}%`);
    text(bits.length ? bits.join(' · ') : 'no bonuses', PX + 28, y + 68, 13, '#f2d8d2', 'left', '600');
    text(fc.counter ? `Counter: ${foeFocus.name} hits back ${fc.counter.dmg} dmg at ${fc.counter.hit}%` : 'No counter — target cannot reach back.', PX + 28, y + 90, 13.5, fc.counter ? '#ff9a8a' : '#8affb0', 'left', '700');
    y += 120;
  } else if (G.hover && inBoard(G.hover.col, G.hover.row)) {
    const ch = charAt(G.hover.col, G.hover.row), t = terrainAt(G.hover.col, G.hover.row);
    ctx.fillStyle = 'rgba(20,80,100,0.5)'; rr(PX + 16, y, PW - 32, 62, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(127,216,220,0.4)'; ctx.stroke();
    text(`${t.name}${submerged(G.hover.col, G.hover.row) ? ' — SUBMERGED' : ''}`, PX + 28, y + 17, 15, '#aef2f7', 'left', '800');
    wrap(t.blurb + ((ch === 'R' || ch === 'C') ? ` Cover HP ${Math.max(0, G.coverHp[key(G.hover.col, G.hover.row)] ?? 0)}.` : ''), PX + 28, y + 38, PW - 56, 12.5, '#d9edf2', 15);
    y += 74;
  }

  // action buttons
  const by = BY + 688 - 196;
  const canAct = sel && sel.side === 'hero' && !sel.acted && G.phase === 'player';
  button(PX + 16, by, 224, 46, G.abilityMode ? '★ Pick a target…' : '★ Ability', () => {
    if (!sel) return;
    if (sel.id === 'bould') doAbility(sel, sel.col, sel.row);
    else { G.abilityMode = !G.abilityMode; say(G.abilityMode ? `${sel.ability.name}: click a target in the gold area.` : 'Ability cancelled.'); }
  }, { disabled: !canAct, primary: G.abilityMode });
  button(PX + 252, by, 110, 46, '↩ Undo', undoMove, { disabled: !G.undoSnap });
  button(PX + 374, by, 106, 46, 'Wait', () => { if (sel) { sel.acted = true; sel.moved = true; say(`${sel.name} waits.`); G.selected = null; afterAction(); } }, { disabled: !canAct });
  button(PX + 16, by + 56, 224, 52, '▶ END TURN  (E)', endPlayerTurn, { primary: true, disabled: G.phase !== 'player', size: 18 });
  button(PX + 252, by + 56, 110, 52, G.showDanger ? 'Danger: ON' : 'Danger: OFF', () => { G.showDanger = !G.showDanger; }, { size: 13 });
  button(PX + 374, by + 56, 106, 52, `Speed ×${G.speed}`, () => { G.speed = G.speed === 1 ? 2 : 1; }, { size: 14 });
  button(PX + 16, by + 118, 150, 40, G.muted ? '🔇 Sound off' : '🔊 Sound on', () => { G.muted = !G.muted; if (masterGain) masterGain.gain.value = G.muted ? 0 : 0.5; }, { size: 13 });
  button(PX + 178, by + 118, 150, 40, '↻ Restart', () => startMission(G.missionIdx), { size: 14 });
  button(PX + 340, by + 118, 140, 40, '☰ Missions', () => { G.screen = 'title'; }, { size: 14 });

  // event log above the buttons
  const logTop = Math.min(y + 6, by - 128);
  text('EVENT LOG', PX + 18, logTop, 11, '#9fd8e8', 'left', '800');
  const lines = G.log.slice(-6);
  lines.forEach((line, i) => {
    ctx.font = '600 12.5px system-ui, sans-serif';
    let s = line;
    while (ctx.measureText(s).width > PW - 40 && s.length > 4) s = s.slice(0, -2);
    if (s !== line) s += '…';
    text(s, PX + 18, logTop + 19 + i * 17, 12.5, i === lines.length - 1 ? '#ffffff' : '#a9c8d2', 'left', '600');
  });
}

function drawBottomBar() {
  const y = BY + ROWS * TILE + 14;
  panel(BX - 6, y, COLS * TILE + 12, H - y - 10);
  text('Tide forecast:', BX + 10, y + 20, 13, '#9fd8e8', 'left', '800');
  for (let d = 0; d < 4; d++) {
    const round = G.round + d, t = tideAt(round);
    const x = BX + 128 + d * 148;
    ctx.fillStyle = d === 0 ? 'rgba(47,183,201,0.35)' : 'rgba(20,70,90,0.6)';
    rr(x, y + 7, 138, 27, 8); ctx.fill();
    ctx.strokeStyle = t >= 7 ? '#e86a5a' : 'rgba(127,216,220,0.4)'; ctx.stroke();
    text(`R${round} · tide ${t}${t >= 3 && t < 5 ? ' · basins' : t >= 5 && t < 7 ? ' · shallows' : t >= 7 ? ' · NINTH' : ' · dry'}`, x + 69, y + 21, 12.5, '#eaf6f8', 'center', '700');
  }
  text('Click hero → blue tile moves · red foe attacks · ★ ability · E end · U undo · F speed · M mute · D danger',
    BX + 10, y + 56, 13, '#a9c8d2', 'left', '600');
  const legend = [['#4a9eff', 'move'], ['#e63c32', 'danger'], ['#ffd75e', 'ability'], ['#c83ca0', 'Maw Slam']];
  let lx = BX + 10;
  for (const [color, label] of legend) {
    ctx.fillStyle = color; rr(lx, y + 74, 16, 12, 3); ctx.fill();
    text(label, lx + 21, y + 81, 12, '#d9edf2', 'left', '600');
    lx += 21 + ctx.measureText(label).width + 26;
  }
  text(`Heroes standing: ${heroes().length}/5 · Foes: ${foes().length} · Kills: ${G.kills}`, BX + COLS * TILE - 4, y + 81, 13, '#ffd75e', 'right', '700');
}

function drawPlay() {
  drawHeader(); drawTurnStrip(); drawBoard(); drawBottomBar(); drawPanel();
  if (G.banner && G.time < G.bannerUntil) {
    const a = clamp((G.bannerUntil - G.time) / 500, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(6,30,42,0.88)'; rr(W / 2 - 360, 316, 720, 64, 16); ctx.fill();
    ctx.strokeStyle = '#7fd8dc'; ctx.lineWidth = 2; ctx.stroke();
    text(G.banner, W / 2, 349, 27, '#ffffff', 'center', '800', 'Georgia, serif');
    ctx.globalAlpha = 1;
  }
}

function drawTitle() {
  // living backdrop: mission I board, dimmed, with heroes posed on it
  if (!G.units.length) { G.missionIdx = 0; startMission(0); G.screen = 'title'; }
  ctx.save(); ctx.globalAlpha = 0.42; ctx.translate(256, 70); drawBoard(); ctx.restore();
  const veil = ctx.createLinearGradient(0, 0, 0, H);
  veil.addColorStop(0, 'rgba(4,26,38,0.72)'); veil.addColorStop(0.6, 'rgba(4,26,38,0.55)'); veil.addColorStop(1, 'rgba(4,26,38,0.9)');
  ctx.fillStyle = veil; ctx.fillRect(0, 0, W, H);
  text('THE NINTH TIDE', W / 2, 74, 64, '#aef2f7', 'center', '900', 'Georgia, serif');
  text('TACTICS OF VESSAL — hold the reef city against the rising sea', W / 2, 118, 19, '#ffd75e', 'center', '700');
  text('Five heroes. Three missions. On round 3 the basins surge — by the ninth tide only the spires are safe.',
    W / 2, 146, 15.5, '#d9edf2', 'center', '600');
  // hero roster with real silhouettes
  HEROES.forEach((h, i) => {
    const x = 96 + i * 222, y = 172;
    panel(x, y, 204, 158, 'rgba(8,38,50,0.92)');
    ctx.strokeStyle = h.color; ctx.lineWidth = 2; rr(x, y, 204, 158, 12); ctx.stroke();
    drawUnit(ctx, { ...h, side: 'hero', type: h.id, col: i, row: 0 }, x + 102, y + 62, 92, G.time);
    text(h.name, x + 102, y + 112, 19, '#ffffff', 'center', '800', 'Georgia, serif');
    text(h.title + ' · ★ ' + h.ability.name, x + 102, y + 134, 12.5, h.color, 'center', '700');
    text(`HP ${h.hp} ATK ${h.atk} RNG ${h.range}`, x + 102, y + 150, 11.5, '#a9c8d2', 'center', '600');
  });
  // mission cards
  MISSIONS.forEach((m, i) => {
    const x = 96 + i * 372, y = 352;
    panel(x, y, 348, 168, 'rgba(8,38,50,0.94)');
    ctx.strokeStyle = i === 2 ? '#e86aa8' : 'rgba(127,216,220,0.6)'; ctx.lineWidth = 2; rr(x, y, 348, 168, 12); ctx.stroke();
    text(m.name, x + 174, y + 28, 18, '#ffffff', 'center', '800', 'Georgia, serif');
    wrap(m.intro, x + 22, y + 58, 304, 13.5, '#d9edf2', 18);
    text(m.kind === 'rout' ? '⚔ Rout all foes' : m.kind === 'hold' ? '♜ Hold spires 7 rounds' : '☠ Slay Vesskar, phase 2 boss',
      x + 174, y + 104, 14, '#ffd75e', 'center', '800');
    button(x + 74, y + 120, 200, 38, '▶  Play mission', () => startMission(i), { primary: true, size: 16 });
  });
  // difficulty select
  text('Difficulty:', W / 2 - 250, 562, 16, '#eaf6f8', 'right', '700');
  DIFFICULTY.forEach((d, i) => {
    button(W / 2 - 230 + i * 168, 542, 154, 40, (G.diffIdx === i ? '● ' : '○ ') + d.name,
      () => { G.diffIdx = i; }, { primary: G.diffIdx === i, size: 15 });
  });
  text(DIFFICULTY[G.diffIdx].blurb, W / 2, 604, 14, '#9fd8e8', 'center', '600');
  panel(196, 628, W - 392, 132, 'rgba(8,38,50,0.92)');
  text('HOW TO PLAY', W / 2, 652, 15, '#ffd75e', 'center', '800');
  const how = [
    'Click a hero → blue tiles move (path preview on hover, U undoes) → click a red-outlined foe to attack. Hover any foe for hit / damage / crit / counter forecast.',
    'Red-hatched tiles are enemy danger. Intent bubbles show who each foe will hunt. An ally beside your target adds a linked +2. Spires give +1 range and never surge.',
    'Terrain matters: reef rock +2 defence, coral heals, seagrass slows, walls block sight, basins drown from round 3. Cover can be smashed. Keys: E end · F speed · M mute.',
  ];
  how.forEach((line, i) => text(line, W / 2, 680 + i * 26, 13.5, '#d9edf2', 'center', '600'));
}

function drawEnd() {
  ctx.save(); ctx.globalAlpha = 0.4; ctx.translate(256, 70); drawBoard(); ctx.restore();
  ctx.fillStyle = 'rgba(4,26,38,0.78)'; ctx.fillRect(0, 0, W, H);
  const r = G.result || { won: true, rounds: G.round, kills: G.kills, hpLeft: 0, score: G.score, heroesAlive: heroes().length, mission: mission().name };
  text(r.won ? '✦ VICTORY ✦' : 'THE TIDE PREVAILS', W / 2, 150, 62, r.won ? '#ffd75e' : '#ff9a8a', 'center', '900', 'Georgia, serif');
  text(r.won ? 'Vessal stands. The ninth wave breaks — and recedes.' : 'The spires go silent beneath the ninth wave.',
    W / 2, 200, 19, '#eaf6f8', 'center', '600');
  text(r.mission, W / 2, 232, 16, '#9fd8e8', 'center', '700');
  // surviving heroes take a bow
  const lineup = G.units.filter(u => u.side === 'hero');
  lineup.forEach((h, i) => {
    const x = W / 2 + (i - 2) * 150;
    ctx.globalAlpha = h.alive ? 1 : 0.35;
    drawUnit(ctx, h, x, 330, 110, G.time);
    text(h.name, x, 392, 16, '#ffffff', 'center', '800', 'Georgia, serif');
    text(h.alive ? `HP ${h.hp}/${h.maxhp}` : 'fallen', x, 414, 13, h.alive ? '#8affb0' : '#ff9a8a', 'center', '700');
    ctx.globalAlpha = 1;
  });
  panel(W / 2 - 270, 448, 540, 150, 'rgba(8,38,50,0.95)');
  const rows = [
    ['Rounds taken', r.rounds], ['Foes defeated', r.kills],
    ['Heroes standing', `${r.heroesAlive}/5`], ['Party HP remaining', r.hpLeft],
    ['FINAL SCORE', r.score],
  ];
  rows.forEach(([label, value], i) => {
    const y = 478 + i * 27;
    text(label, W / 2 - 220, y, 16, i === 4 ? '#ffd75e' : '#d9edf2', 'left', i === 4 ? '900' : '600');
    text(String(value), W / 2 + 220, y, i === 4 ? 22 : 16, i === 4 ? '#ffd75e' : '#ffffff', 'right', '800');
  });
  button(W / 2 - 330, 632, 300, 54, '↻ Play again', () => startMission(G.missionIdx), { primary: true, size: 18 });
  button(W / 2 + 30, 632, 300, 54, '☰ Mission select', () => { G.screen = 'title'; G.units = []; }, { size: 18 });
  const next = G.missionIdx + 1;
  if (r.won && next < MISSIONS.length)
    button(W / 2 - 190, 700, 380, 48, `▶ Next: ${MISSIONS[next].name.split('—')[1].trim()}`, () => startMission(next), { primary: true, size: 16 });
}

// ---------- input ----------
function toGame(ev) {
  const v = G.view;
  return { x: (ev.clientX - v.ox) / v.scale, y: (ev.clientY - v.oy) / v.scale };
}
function tileFromPoint(p) {
  const c = Math.floor((p.x - BX) / TILE), r = Math.floor((p.y - BY) / TILE);
  return inBoard(c, r) ? { col: c, row: r } : null;
}
canvas.addEventListener('mousemove', ev => {
  const p = toGame(ev); G.mouse = p;
  G.hover = G.screen === 'play' ? tileFromPoint(p) : null;
  if (G.hover) G.cursor = G.hover;
});
canvas.addEventListener('click', ev => {
  audio();
  const p = toGame(ev); G.mouse = p;
  for (const b of [...G.buttons].reverse())
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.fn(); return; }
  if (G.screen !== 'play' || G.phase !== 'player') return;
  const t = tileFromPoint(p); if (!t) return;
  clickTile(t.col, t.row);
});
function clickTile(c, r) {
  const u = unitAt(c, r), sel = G.selected;
  if (G.abilityMode && sel && !sel.acted) { if (doAbility(sel, c, r)) return; say('Invalid ability target.'); return; }
  if (u && u.side === 'hero') { selectUnit(u); return; }
  if (!sel || sel.side !== 'hero' || sel.acted) { if (u) selectUnit(u); return; }
  if (u && u.side === 'foe') {
    if (canHit(sel, u)) { doAttack(sel, u); return; }
    say(`${u.name} is out of ${sel.name}'s range (${effRange(sel)}). Move closer or pick another target.`);
    selectUnit(u); G.selected = sel; return;
  }
  const ch = charAt(c, r);
  if ((ch === 'R' || ch === 'C') && coverAlive(c, r) && Math.abs(c - sel.col) + Math.abs(r - sel.row) <= effRange(sel)
      && !losBlocked(sel.col, sel.row, c, r)) { attackCover(sel, c, r); return; }
  const reach = reachable(sel);
  if (reach.has(key(c, r)) && !(c === sel.col && r === sel.row)) { doMove(sel, c, r); computeIntents(); return; }
  say('That tile is not reachable this turn.');
}
addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (k === 'm') { G.muted = !G.muted; if (masterGain) masterGain.gain.value = G.muted ? 0 : 0.5; return; }
  if (G.screen !== 'play') return;
  if (k === 'e') endPlayerTurn();
  else if (k === 'u') undoMove();
  else if (k === 'f') G.speed = G.speed === 1 ? 2 : 1;
  else if (k === 'd') G.showDanger = !G.showDanger;
  else if (k === 'escape') { G.abilityMode = false; G.selected = null; }
  else if (k.startsWith('arrow')) {
    ev.preventDefault();
    const dc = k === 'arrowleft' ? -1 : k === 'arrowright' ? 1 : 0;
    const dr = k === 'arrowup' ? -1 : k === 'arrowdown' ? 1 : 0;
    G.cursor = { col: clamp(G.cursor.col + dc, 0, COLS - 1), row: clamp(G.cursor.row + dr, 0, ROWS - 1) };
    G.hover = G.cursor;
  } else if (k === 'enter' || k === ' ') { ev.preventDefault(); if (G.phase === 'player') clickTile(G.cursor.col, G.cursor.row); }
  else if (k === 'tab') {
    ev.preventDefault();
    const ready = heroes().filter(h => !h.acted);
    if (ready.length) selectUnit(ready[(ready.indexOf(G.selected) + 1) % ready.length]);
  }
});

// ---------- deterministic screenshot staging (?shot=start|play|boss|end&seed=1) ----------
function stageShot(name) {
  if (name === 'start') { G.screen = 'title'; G.units = []; return; }
  if (name === 'play') {
    startMission(0, 1);
    G.round = 3; G.banner = ''; G.bannerUntil = 0;
    const at = (id) => G.units.find(u => u.id === id);
    const place = (u, c, r, hp) => { u.col = c; u.row = r; u.px = c; u.py = r; if (hp) u.hp = hp; };
    place(at('ilya'), 5, 4);                       // on the spire, +1 range
    place(at('marra'), 4, 5, 26); place(at('bould'), 6, 5, 38);
    place(at('sefin'), 3, 6); place(at('noor'), 8, 6, 24);
    place(at('husk'), 6, 3, 27);                   // forecast target, in Ilya's range
    const lancer = G.units.filter(u => u.type === 'lancer')[0]; place(lancer, 7, 4, 18);
    const crab = G.units.filter(u => u.type === 'crab')[0]; place(crab, 5, 6, 14);
    at('husk').status.marked = 2; at('bould').status.shield = 8;
    at('marra').status.soaked = 2;
    G.kills = 1; G.score = 214;
    G.log = ['Round 3. Rising — basins submerged.', 'Marra hits Reef Crab for 9 (linked +2). Reef Crab HP 14/22.',
      'Brine Spitter soaks Marra!', 'Ilya marks the Barnacle Husk from the spire.', 'Bould raises the Aegis Wall — shields up.'];
    selectUnit(at('ilya'));
    G.hover = { col: 6, row: 3 }; G.cursor = G.hover;
    computeIntents();
    return;
  }
  if (name === 'boss') {
    startMission(2, 1);
    G.round = 6; G.banner = ''; G.bannerUntil = 0;
    const at = (id) => G.units.find(u => u.id === id);
    const place = (u, c, r, hp) => { u.col = c; u.row = r; u.px = c; u.py = r; if (hp) u.hp = hp; };
    const boss = at('boss'); place(boss, 6, 3, 38); boss.maxhp = 95;
    G.bossPhase2 = true; boss.atk += 3;
    place(at('bould'), 5, 5, 31); place(at('marra'), 6, 5, 22);
    place(at('sefin'), 5, 4, 24); place(at('ilya'), 7, 4); place(at('noor'), 8, 6, 19);
    const husk = G.units.filter(u => u.type === 'husk')[0]; place(husk, 4, 3, 25);
    const spitter = G.units.filter(u => u.type === 'spitter')[0]; place(spitter, 9, 4, 12);
    at('bould').status.shield = 6; boss.status.marked = 2;
    G.telegraph = [];
    for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++)
      G.telegraph.push({ col: 6 + dc, row: 5 + dr });
    G.kills = 3; G.score = 486;
    G.log = ['Round 6. High tide — shallows submerged.', 'VESSKAR ENRAGES — the Maw opens wider!',
      'Vesskar telegraphs Maw Slam around Marra — move out!', 'Ilya marks Vesskar. Noor heals Bould for 14.'];
    selectUnit(at('sefin'));
    G.hover = { col: 6, row: 3 }; G.cursor = G.hover;
    computeIntents();
    return;
  }
  if (name === 'end') {
    startMission(2, 1);
    G.round = 7; G.kills = 7; G.score = 612;
    const hp = [18, 22, 31, 27, 15];
    heroes().forEach((h, i) => { h.hp = hp[i]; });
    G.units.filter(u => u.side === 'foe').forEach(u => { u.alive = false; });
    G.result = { won: true, rounds: 7, kills: 7, hpLeft: hp.reduce((a, b) => a + b, 0), score: 612 + 300 + hp.reduce((a, b) => a + b, 0) * 3, heroesAlive: 5, mission: MISSIONS[2].name };
    G.screen = 'end';
  }
}

// ---------- main loop ----------
function frame(now) {
  G.time = now;
  const v = G.view;
  ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  ctx.fillStyle = '#041a26'; ctx.fillRect(0, 0, innerWidth, innerHeight);
  ctx.translate(v.ox, v.oy); ctx.scale(v.scale, v.scale);
  if (G.shake > 0) { ctx.translate((rnd() - 0.5) * G.shake, (rnd() - 0.5) * G.shake); G.shake *= 0.86; if (G.shake < 0.4) G.shake = 0; }
  G.buttons = [];
  drawBackground();
  if (G.screen === 'title') drawTitle();
  else if (G.screen === 'end') drawEnd();
  else drawPlay();
  requestAnimationFrame(frame);
}
const shot = params.get('shot');
if (shot) stageShot(shot); else G.screen = 'title';
window.__ninthTide = { G, startMission, endPlayerTurn, clickTile, forecast, reachable, heroes, foes };
requestAnimationFrame(frame);
