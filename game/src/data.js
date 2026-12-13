// The Ninth Tide — static definitions: heroes, foes, terrain and the three missions of Vessal.
// Everything here is plain data; main.js owns the rules, art.js owns the drawing.

export const COLS = 12;
export const ROWS = 9;

// Terrain legend for the mission maps below.
//   .  wet sand        ,  tidal basin (submerges first)   g  seagrass shallows
//   S  tide spire      R  reef rock                    C  living coral (destructible)
//   W  ruin wall       ^  stone steps (raised)         ~  deep channel
export const TERRAIN = {
  '.': { name: 'Wet Sand',      elev: 0, def: 0, move: 1, surgeAt: 6,  blurb: 'Open reef sand.' },
  ',': { name: 'Tidal Basin',   elev: -1, def: 0, move: 1, surgeAt: 3, blurb: 'Submerges on round 3. Standing in surge: 3 drown damage.' },
  'g': { name: 'Seagrass',      elev: 0, def: 1, move: 2, surgeAt: 5, blurb: '+1 defence, slow going, submerges late.' },
  'S': { name: 'Tide Spire',    elev: 2, def: 1, move: 2, surgeAt: 99, blurb: 'High ground: +1 range, +10 hit, never submerges.' },
  'R': { name: 'Reef Rock',     elev: 1, def: 2, move: 2, surgeAt: 7, blurb: '+2 defence cover, raised. Destructible.' },
  'C': { name: 'Living Coral',  elev: 0, def: 1, move: 2, surgeAt: 4, blurb: '+1 defence and heals 3 HP at round start. Destructible.' },
  'W': { name: 'Ruin Wall',     elev: 2, def: 0, move: 99, surgeAt: 99, blurb: 'Blocks movement and line of sight.' },
  '^': { name: 'Stone Steps',   elev: 1, def: 1, move: 1, surgeAt: 8, blurb: 'Raised terrace: elevation bonus.' },
  '~': { name: 'Deep Channel',  elev: -1, def: 0, move: 3, surgeAt: 1, blurb: 'Always submerged. Slow and dangerous.' },
};

export const HEROES = [
  { id: 'sefin', name: 'Sefin', title: 'Tidecaller', hp: 30, atk: 9,  def: 2, move: 4, range: 3, hit: 85, crit: 10, spd: 7,
    color: '#2fb7c9', dark: '#14606e', weapon: 'Tide Staff',
    ability: { name: 'Tide Surge', desc: 'AoE 7 dmg + Rooted on a 3x3 area, range 3. Soaks targets.' },
    quote: 'The ninth wave answers to me.' },
  { id: 'marra', name: 'Marra', title: 'Harpooner', hp: 34, atk: 11, def: 3, move: 5, range: 2, hit: 90, crit: 15, spd: 9,
    color: '#e8643c', dark: '#8c3319', weapon: 'Barbed Harpoon',
    ability: { name: 'Dragline', desc: 'Harpoon a foe at range 3: 8 dmg, pull it 1 tile toward Marra, Marked.' },
    quote: 'Everything in the reef can be hauled in.' },
  { id: 'bould', name: 'Bould', title: 'Reefguard', hp: 46, atk: 10, def: 6, move: 4, range: 1, hit: 88, crit: 5, spd: 4,
    color: '#e8b23a', dark: '#8a6414', weapon: 'Coral Maul',
    ability: { name: 'Aegis Wall', desc: 'Shield self and adjacent allies for 10. Adjacent foes are Rooted.' },
    quote: 'The reef does not move. Neither do I.' },
  { id: 'ilya', name: 'Ilya', title: 'Stormbow', hp: 27, atk: 10, def: 2, move: 5, range: 4, hit: 92, crit: 20, spd: 10,
    color: '#9a6ee8', dark: '#54388f', weapon: 'Stormbow',
    ability: { name: 'Piercing Gale', desc: 'Shot at range 5 that ignores defence and Marks the target.' },
    quote: 'Wind first. Arrow second. Thunder last.' },
  { id: 'noor', name: 'Noor', title: 'Mender', hp: 29, atk: 7,  def: 3, move: 5, range: 2, hit: 88, crit: 5, spd: 8,
    color: '#4fce7d', dark: '#1f7a45', weapon: 'Lantern Crook',
    ability: { name: 'Lantern Bloom', desc: 'Heal an ally 14 HP at range 3 and cleanse Rooted/Soaked, +Shield 4.' },
    quote: 'Hold still. The light is coming.' },
];

export const FOES = {
  crab:    { name: 'Reef Crab',      hp: 22, atk: 8,  def: 4, move: 4, range: 1, hit: 82, crit: 5,  spd: 5, color: '#d94f3d', dark: '#7e2417' },
  lancer:  { name: 'Eel Lancer',     hp: 24, atk: 10, def: 2, move: 6, range: 2, hit: 86, crit: 10, spd: 9, color: '#3fae8a', dark: '#1c5c47' },
  spitter: { name: 'Brine Spitter',  hp: 20, atk: 9,  def: 1, move: 4, range: 3, hit: 84, crit: 10, spd: 6, color: '#c9c23a', dark: '#6e6a17' },
  husk:    { name: 'Barnacle Husk',  hp: 40, atk: 11, def: 5, move: 3, range: 1, hit: 80, crit: 5,  spd: 3, color: '#8d7bb8', dark: '#4a3d6e' },
  boss:    { name: 'Vesskar, the Ninth Mouth', hp: 95, atk: 14, def: 5, move: 3, range: 2, hit: 88, crit: 15, spd: 6, color: '#b83a6e', dark: '#5e1736' },
};

export const DIFFICULTY = [
  { id: 'story',  name: 'Story',  foeHp: 0.8, foeAtk: -2, blurb: 'A gentler tide.' },
  { id: 'normal', name: 'Normal', foeHp: 1.0, foeAtk: 0,  blurb: 'The tide as written.' },
  { id: 'hard',   name: 'Hard',   foeHp: 1.25, foeAtk: 2, blurb: 'The ninth wave, angry.' },
];

// Maps are 12x9 strings. heroAt / foeAt use [col,row].
export const MISSIONS = [
  {
    id: 'rout', name: 'Mission I — The Drowned Market', objective: 'Rout every foe in the market basin.',
    kind: 'rout', par: 6,
    map: [
      '..g..WW..g..',
      '.C..,..,.R..',
      '..^.,CC.,^..',
      'g..,....,..g',
      '..R.,SS.,R..',
      '....,..,....',
      '.C..^..^..C.',
      '..g.,..,.g..',
      '....R..R....',
    ],
    heroes: [[1, 7], [3, 8], [5, 7], [8, 8], [10, 7]],
    foes: [['crab', 2, 2], ['crab', 9, 2], ['lancer', 5, 1], ['spitter', 10, 3], ['lancer', 1, 4], ['husk', 6, 3], ['spitter', 3, 0]],
    waves: [{ round: 4, foes: [['lancer', 0, 0], ['crab', 11, 1]] }],
    intro: 'The market submerges at the third bell. Clear it before the stalls go under.',
  },
  {
    id: 'hold', name: 'Mission II — Hold the Spires', objective: 'Survive 7 rounds. Keep at least one hero on a spire tile at each round end.',
    kind: 'hold', par: 7, surviveRounds: 7,
    map: [
      '.g..R..R..g.',
      '..,......,..',
      '.W..S..S..W.',
      '...,,..,,...',
      'g..C.~~.C..g',
      '...,,..,,...',
      '.^..S..S..^.',
      '..,......,..',
      '.g..R..R..g.',
    ],
    heroes: [[4, 6], [2, 7], [5, 7], [9, 6], [6, 7]],
    foes: [['crab', 1, 1], ['crab', 10, 1], ['lancer', 5, 0], ['spitter', 0, 4], ['spitter', 11, 4], ['husk', 6, 1]],
    waves: [
      { round: 3, foes: [['lancer', 0, 0], ['lancer', 11, 0]] },
      { round: 5, foes: [['husk', 5, 0], ['crab', 0, 8], ['crab', 11, 8]] },
    ],
    intro: 'Four tide spires sing the sea back. Stand on one, every round, or Vessal drowns.',
  },
  {
    id: 'boss', name: 'Mission III — The Ninth Mouth', objective: 'Slay Vesskar, the Ninth Mouth, before the high tide takes the shrine.',
    kind: 'boss', par: 8,
    map: [
      '..g.W~~W.g..',
      '.C...~~...C.',
      '..^.,~~.,^..',
      'g...,..,...g',
      '..R..SS..R..',
      '....,..,....',
      '.C..^..^..C.',
      '..g.,..,.g..',
      '....R..R....',
    ],
    heroes: [[1, 7], [3, 8], [5, 7], [8, 8], [10, 7]],
    foes: [['boss', 6, 1], ['husk', 4, 2], ['husk', 8, 2], ['spitter', 2, 3], ['spitter', 10, 3], ['lancer', 5, 3]],
    waves: [{ round: 4, foes: [['crab', 0, 5], ['crab', 11, 5]] }],
    intro: 'It has eaten eight tides. The ninth is ours to refuse.',
  },
];

// Tide height per round (0..9): basin submerges at 3, seagrass at 5, sand at 6, rock at 7.
export function tideAt(round) { return Math.min(9, round); }
export function tideLabel(round) {
  const t = tideAt(round);
  if (t < 3) return 'Low tide — basins still dry';
  if (t < 5) return 'Rising — basins submerged';
  if (t < 7) return 'High tide — shallows submerged';
  return 'NINTH TIDE — only spires and steps are safe';
}
