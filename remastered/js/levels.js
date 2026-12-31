// Campaign data. Rooms are rectangles of 4 m cells (x, y = top-left interior cell). Corridors are polylines between
// points inside rooms; where a corridor crosses a room's wall a door is cut. Every room and every stretch of corridor
// between doors becomes an "area" that only wakes up (spawns its hostiles) when the player first steps into it.

export const CELL = 4;

export const ALL_LEVELS = [
  {
    id: 'foundry', name: 'OUTER WORKS', place: 'FOUNDRY 9 · SURFACE LEVEL', w: 44, h: 36, wallH: 6, roof: false,
    brief: 'Foundry 9 stopped answering three days ago. Since then it has been building war machines, and they take their orders from a signal somewhere above the clouds. The freight lift down to the cargo rail has no power. Recover three power cells from the foundry floor and ride the lift down.',
    outro: 'The cargo rail under the foundry is still live, and the machines\' control signal is coming from orbit: from the object the news has been calling the Veil. The rail can put you on it.',
    objective: { item: 'POWER CELL', verb: 'Recover', count: 3, exit: 'Ride the freight lift down' },
    theme: {
      sky: [[0.95, 0.38, 0.2], [0.3, 0.1, 0.25], [0.02, 0.02, 0.06]], fog: 0x24141a, fogD: 0.018, hemi: [0x6a5a7a, 0x2a1a10, 0.6], sun: [0xffc8a0, 1.4],
      floor: 0x8a8580, wall: [86, 72, 64], accent: 0xff7a20, accent2: 0x30d8ff, light: 0xffb070, weather: 'rain', deco: 'industrial', ceiling: null,
      tex: { floor: 'concrete_floor_worn_001', wall: 'factory_wall', pillar: 'rusty_metal_sheet', plate: 'metal_plate_02', door: 'painted_metal_shutter' },
      tint: { floor: 0xffffff, wall: 0x8a9a8a, pillar: 0xffffff, door: 0xb8c0c8 },
    },
    skin: { body: 0x4a4f58, dark: 0x16181c, eye: 0xff3020, rim: 0xff4a20, extra: null, names: {} },
    music: 0.3, ambience: 'amb_foundry', enemyModels: ['trooper', 'juggernaut', 'spitter', 'ripper', 'volatile'], art: 'assets/art/foundry.jpg',
    rooms: [
      { name: 'LANDING PAD', x: 2, y: 2, w: 5, h: 5, start: true, items: ['ammo'] },
      { name: 'LOADING DOCK', x: 12, y: 1, w: 8, h: 6, enemies: { trooper: 2, ripper: 2 }, items: ['health', 'ammo'], weapon: 'rifle', crates: 4 },
      { name: 'SMELTER FLOOR', x: 10, y: 12, w: 9, h: 7, enemies: { trooper: 3, ripper: 2, volatile: 2 }, wave2: { ripper: 3, volatile: 2 }, obj: 1, crates: 5, pillars: 2, items: ['armor'] },
      { name: 'CONTROL ROOM', x: 26, y: 12, w: 6, h: 5, enemies: { trooper: 2, spitter: 1 }, items: ['health', 'grenade'], weapon: 'shotgun', crates: 2 },
      { name: 'COOLANT TANKS', x: 25, y: 22, w: 8, h: 6, enemies: { spitter: 2, trooper: 2, volatile: 2 }, obj: 1, crates: 4, pillars: 2, items: ['ammo'] },
      { name: 'STORAGE YARD', x: 8, y: 24, w: 8, h: 7, enemies: { ripper: 3, volatile: 2, trooper: 2 }, obj: 1, weapon: 'launcher', crates: 6, items: ['health', 'ammo'] },
      { name: 'FREIGHT LIFT', x: 36, y: 28, w: 5, h: 5, exit: true, enemies: { trooper: 3, spitter: 1 }, wave2: { juggernaut: 1 }, items: ['health'] },
    ],
    corridors: [
      { path: [[4, 4], [16, 4]] },
      { path: [[16, 4], [16, 15]], enemies: { ripper: 1 } },
      { path: [[14, 15], [29, 15]], enemies: { ripper: 2 } },
      { path: [[29, 14], [29, 25]] },
      { path: [[14, 15], [14, 27]], enemies: { volatile: 1 } },
      { path: [[29, 25], [38, 25], [38, 30]], enemies: { trooper: 1 } },
    ],
  },
  {
    id: 'veil', name: 'THE VEIL', place: 'DERELICT VESSEL · HIGH ORBIT', w: 42, h: 33, wallH: 6, roof: false,
    brief: 'The freight lift ran down to Foundry 9\'s cargo rail, and the rail threw you into orbit, onto the hull of the Veil: the alien ship that has been steering the foundry\'s machines. Its crew are not machines. Pull three nav shards from its star-chart chambers, take the airlock sigil and get to an escape pod.',
    outro: 'The nav shards hold the Veil\'s flight log. It has been here before: thirty years ago it dropped a scout pod onto the Kharon reactor. The meltdown was no accident, and the pod is still down there, still transmitting.',
    objective: { item: 'NAV SHARD', verb: 'Pull', count: 3, exit: 'Reach the escape pod', key: 'AIRLOCK SIGIL' },
    enemySet: 'veil', enemyModels: ['veilborn', 'acolyte', 'veilstalker', 'veilbrute', 'drifter', 'brooddrifter', 'sporemine'], art: 'assets/art/veil.jpg',
    theme: {
      sky: [[0.08, 0.1, 0.3], [0.03, 0.02, 0.1], [0.0, 0.0, 0.02]], space: 1, fog: 0x0c0818, fogD: 0.02, hemi: [0x8a70d0, 0x10081a, 0.7], sun: [0xbfd4ff, 1.5],
      floor: 0x6a6080, wall: [70, 50, 96], accent: 0x30e0ff, accent2: 0xb050ff, light: 0x9ab0ff, weather: 'motes', deco: 'alien', ceiling: null,
      tex: { floor: 'blue_metal_plate', wall: 'dark_rock', pillar: 'dark_rock', plate: 'metal_plate_02', door: 'painted_metal_shutter' },
      tint: { floor: 0x9088b8, wall: 0x6a4a9a, pillar: 0x8060b0, door: 0x8a80b0 },
    },
    skin: { body: 0x3a2a50, dark: 0x120a1a, eye: 0x30e0ff, rim: 0x40c0ff, extra: null, names: { trooper: 'VEILBORN', spitter: 'VEIL ACOLYTE', ripper: 'VEIL STALKER', juggernaut: 'VEIL BRUTE', wasp: 'DRIFTER', hive: 'BROOD DRIFTER', volatile: 'SPORE MINE' } },
    music: 0.35, ambience: 'amb_lab',
    rooms: [
      { name: 'BREACH HATCH', x: 2, y: 14, w: 4, h: 4, start: true, items: ['ammo'] },
      { name: 'OUTER RIBCAGE', x: 9, y: 12, w: 7, h: 7, enemies: { trooper: 2, wasp: 2 }, items: ['health', 'ammo'], weapon: 'plasma', crates: 3 },
      { name: 'STAR-CHART CHAMBER', x: 8, y: 2, w: 8, h: 6, enemies: { spitter: 2, trooper: 2, ripper: 1 }, obj: 1, crates: 4, items: ['armor'] },
      { name: 'SIGNAL SPIRE', x: 20, y: 2, w: 7, h: 6, enemies: { wasp: 3, trooper: 2 }, weapon: 'sniper', pillars: 4, items: ['ammo'] },
      { name: 'BROOD HALL', x: 20, y: 12, w: 8, h: 8, enemies: { hive: 1, trooper: 3, spitter: 1 }, wave2: { ripper: 3, volatile: 2 }, obj: 1, pillars: 4, items: ['health', 'grenade'] },
      { name: 'HYDROPONIC WOMB', x: 9, y: 24, w: 8, h: 6, enemies: { ripper: 2, spitter: 2, volatile: 2 }, obj: 1, weapon: 'cryo', crates: 4, items: ['ammo'] },
      { name: 'SIGIL VAULT', x: 22, y: 25, w: 6, h: 5, enemies: { juggernaut: 1, trooper: 2 }, key: true, crates: 2, items: ['health', 'armor'] },
      { name: 'ESCAPE POD BAY', x: 33, y: 14, w: 6, h: 6, exit: true, enemies: { juggernaut: 1, ripper: 2, wasp: 2 }, wave2: { trooper: 3, volatile: 2 }, items: ['health'] },
    ],
    corridors: [
      { path: [[4, 16], [12, 16]] },
      { path: [[12, 15], [12, 5]], enemies: { trooper: 1 } },
      { path: [[12, 5], [23, 5]], enemies: { wasp: 1 } },
      { path: [[23, 5], [23, 16]] },
      { path: [[12, 15], [24, 15]], enemies: { volatile: 1 } },
      { path: [[12, 15], [12, 27]], enemies: { ripper: 1 } },
      { path: [[13, 27], [25, 27]], enemies: { trooper: 1 } },
      { path: [[24, 16], [36, 16]], lock: 'key' },
    ],
  },
  {
    id: 'ashfall', name: 'ASHFALL', place: 'KHARON EXCLUSION ZONE · REACTOR 4', w: 38, h: 35, wallH: 6, roof: false,
    brief: 'The escape pod came down where the Veil\'s scout pod did, inside the Kharon exclusion zone. Thirty years of its radiation have turned everything that lived here into something else. The isotope cells that powered Foundry 9 were mined from this reactor. Recover three of the pod\'s isotope cells, find the reactor access card and reach the VTOL.',
    outro: 'The scout pod\'s cells were all tuned to one frequency, aimed straight down: the Hadal Trench, 10,900 metres under the Pacific. Something at the bottom of the sea has been calling the Veil home. That is where this ends.',
    objective: { item: 'ISOTOPE CELL', verb: 'Recover', count: 3, exit: 'Reach the VTOL', key: 'REACTOR ACCESS CARD' },
    enemySet: 'ashfall', enemyModels: ['ghoul', 'glowspitter', 'hound', 'bloater', 'behemoth'], art: 'assets/art/ashfall.jpg',
    theme: {
      sky: [[0.75, 0.42, 0.12], [0.3, 0.3, 0.12], [0.08, 0.09, 0.05]], fog: 0x3a3820, fogD: 0.026, hemi: [0xc0b080, 0x2a2814, 0.75], sun: [0xffc080, 1.25],
      floor: 0x8a8670, wall: [110, 100, 80], accent: 0x8aff30, accent2: 0xffa030, light: 0xffd090, weather: 'ash', deco: 'fallout', ceiling: null,
      tex: { floor: 'concrete_floor_damaged_01', wall: 'broken_brick_wall', pillar: 'rusty_corrugated_iron', plate: 'concrete_debris', door: 'rusty_metal_shutter' },
      tint: { floor: 0xb0a890, wall: 0xa09a88, pillar: 0xffffff, door: 0xd0c8b0 },
    },
    skin: { body: 0x5a5a40, dark: 0x1a1a10, eye: 0x9aff30, rim: 0x90ff40, extra: null, names: { trooper: 'GHOUL', spitter: 'GLOWSPITTER', ripper: 'RAD HOUND', volatile: 'BLOATER', juggernaut: 'BEHEMOTH' } },
    music: 0.4, ambience: 'amb_foundry',
    rooms: [
      { name: 'CRASH SITE', x: 2, y: 2, w: 5, h: 5, start: true, items: ['ammo'] },
      { name: 'CHECKPOINT', x: 11, y: 2, w: 9, h: 7, enemies: { trooper: 3, ripper: 2 }, weapon: 'flame', crates: 5, items: ['ammo', 'health'] },
      { name: 'WORKERS\' CANTEEN', x: 24, y: 3, w: 6, h: 5, enemies: { volatile: 3, ripper: 2 }, crates: 3, items: ['health', 'armor'] },
      { name: 'TURBINE HALL', x: 9, y: 13, w: 10, h: 8, enemies: { juggernaut: 1, trooper: 2, spitter: 2 }, wave2: { ripper: 3, volatile: 2 }, obj: 1, pillars: 4, items: ['ammo', 'grenade'] },
      { name: 'COOLING POND', x: 24, y: 13, w: 7, h: 6, enemies: { spitter: 3, trooper: 2 }, weapon: 'tesla', obj: 1, crates: 3, items: ['health'] },
      { name: 'DOSIMETRY LAB', x: 3, y: 25, w: 8, h: 6, enemies: { spitter: 2, ripper: 2, trooper: 1 }, key: true, crates: 4, items: ['armor', 'ammo'] },
      { name: 'REACTOR 4', x: 15, y: 26, w: 8, h: 6, enemies: { juggernaut: 1, spitter: 1, volatile: 2 }, obj: 1, weapon: 'rocket', pillars: 2, items: ['health'] },
      { name: 'VTOL PAD', x: 28, y: 25, w: 6, h: 6, exit: true, enemies: { juggernaut: 1, trooper: 2, spitter: 1 }, wave2: { ripper: 4 }, items: ['health', 'ammo'] },
    ],
    corridors: [
      { path: [[4, 4], [15, 4]] },
      { path: [[15, 5], [27, 5]], enemies: { ripper: 1 } },
      { path: [[15, 5], [15, 17]], enemies: { volatile: 1 } },
      { path: [[14, 17], [27, 17]], enemies: { trooper: 1 } },
      { path: [[27, 5], [27, 16]] },
      { path: [[10, 19], [10, 27]], enemies: { ripper: 2 } },
      { path: [[16, 19], [16, 29]] },
      { path: [[19, 29], [31, 29]], lock: 'key', enemies: { volatile: 1 } },
    ],
  },
  {
    id: 'abyss', name: 'THE DROWNED SPIRE', place: 'HADAL TRENCH · 10,900 M', w: 40, h: 37, wallH: 9, roof: true,
    brief: 'A flooded research station clings to an alien spire at the bottom of the Hadal Trench. Under it sleeps the thing that called the Veil to Earth: the Mother. Plant demolition charges on three resonance pylons to cut its signal, then breach its chamber and kill it. The bathysphere surfaces when it dies.',
    outro: 'The Mother is dead and the signal has gone silent. Far above, the Veil is breaking orbit, and every machine in Foundry 9 has stopped where it stood.',
    objective: { item: 'RESONANCE PYLON', verb: 'Plant charges on', count: 3, exit: 'Reach the bathysphere', boss: true },
    enemySet: 'abyss', enemyModels: ['deepone', 'brinecaster', 'trenchstalker', 'abyssalhulk', 'lantern', 'broodqueen', 'bloommine', 'mother'], art: 'assets/art/abyss.jpg',
    theme: {
      sky: null, fog: 0x04161c, fogD: 0.03, hemi: [0x40a0b0, 0x020a10, 0.7], sun: [0x80e0ff, 0.5],
      floor: 0x506a70, wall: [40, 70, 80], accent: 0x20ffd0, accent2: 0x40a0ff, light: 0x60e0ff, weather: 'bubbles', deco: 'abyss', ceiling: 0x10282e,
      tex: { floor: 'coral_ground_02', wall: 'coral_stone_wall', pillar: 'green_metal_rust', plate: 'metal_grate_rusty', door: 'rusty_metal_shutter' },
      tint: { floor: 0x7a9aa0, wall: 0x6a8a94, pillar: 0x9ab0b0, door: 0x8aa0a8 },
    },
    skin: { body: 0x1a3a44, dark: 0x061014, eye: 0x20ffd0, rim: 0x30e0ff, extra: null, names: { trooper: 'DEEP ONE', spitter: 'BRINE CASTER', ripper: 'TRENCH STALKER', juggernaut: 'ABYSSAL HULK', wasp: 'LANTERN MAW', hive: 'BROOD QUEEN', volatile: 'BLOOM MINE', colossus: 'THE MOTHER' } },
    music: 0.5, ambience: 'amb_hive',
    rooms: [
      { name: 'MOON POOL', x: 2, y: 12, w: 5, h: 5, start: true, items: ['ammo', 'health'] },
      { name: 'PRESSURE LOCK', x: 10, y: 10, w: 8, h: 8, enemies: { trooper: 3, ripper: 2, volatile: 2 }, pillars: 4, items: ['ammo', 'health'] },
      { name: 'KELP GALLERY', x: 10, y: 1, w: 9, h: 6, enemies: { spitter: 3, wasp: 3, hive: 1 }, obj: 1, weapon: 'rail', crates: 4, items: ['armor'] },
      { name: 'SPIRE ROOT', x: 22, y: 2, w: 7, h: 6, enemies: { ripper: 3, wasp: 2, trooper: 1 }, obj: 1, pillars: 3, items: ['ammo', 'grenade'] },
      { name: 'BROOD GROTTO', x: 22, y: 11, w: 9, h: 9, enemies: { juggernaut: 1, spitter: 2, trooper: 3 }, wave2: { ripper: 4, volatile: 3 }, obj: 1, weapon: 'minigun', pillars: 4, items: ['health', 'ammo'] },
      { name: 'DROWNED ARCHIVE', x: 10, y: 22, w: 8, h: 5, enemies: { juggernaut: 1, wasp: 2, ripper: 2 }, crates: 3, items: ['health', 'armor', 'ammo'] },
      { name: 'THE MOTHER\'S DEEP', x: 24, y: 24, w: 12, h: 10, exit: true, boss: 'colossus', enemies: {}, wave2: { trooper: 2, ripper: 3 }, pillars: 4, items: ['health', 'ammo', 'armor'] },
    ],
    corridors: [
      { path: [[4, 14], [14, 14]] },
      { path: [[14, 14], [14, 4]], enemies: { wasp: 1 } },
      { path: [[14, 4], [25, 4]] },
      { path: [[25, 4], [25, 15]], enemies: { ripper: 2 } },
      { path: [[14, 14], [26, 14]], enemies: { volatile: 1 } },
      { path: [[14, 14], [14, 24]], enemies: { spitter: 1 } },
      { path: [[14, 24], [29, 24]], lock: 'obj' },
    ],
  },
];

export const LEVELS = ALL_LEVELS;

// ---------- rasterizer ----------
// Cell codes: 0 wall, 1 floor, 2 door
export function rasterize(def) {
  const W = def.w, H = def.h;
  const grid = new Uint8Array(W * H);
  const roomOf = new Int16Array(W * H).fill(-1);
  const idx = (x, y) => y * W + x;
  def.rooms.forEach((r, ri) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { grid[idx(x, y)] = 1; roomOf[idx(x, y)] = ri; }
  });
  const inRing = (x, y) => def.rooms.findIndex(r => x >= r.x - 1 && x <= r.x + r.w && y >= r.y - 1 && y <= r.y + r.h && !(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h));
  const doors = [];
  def.corridors.forEach((c, ci) => {
    const cells = [];
    for (let i = 0; i < c.path.length - 1; i++) {
      const [x0, y0] = c.path[i], [x1, y1] = c.path[i + 1];
      const sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0), n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let k = 0; k <= n; k++) cells.push([x0 + sx * k, y0 + sy * k]);
    }
    c.cells = [];
    const lastRoom = roomOf[idx(...c.path[c.path.length - 1])];
    for (const [x, y] of cells) {
      const i = idx(x, y);
      if (roomOf[i] >= 0) continue;
      const ring = inRing(x, y);
      if (ring >= 0) {
        if (grid[i] !== 2) { grid[i] = 2; doors.push({ x, y, corridor: ci, room: ring, lock: c.lock && ring === lastRoom ? c.lock : null }); }
      } else { grid[i] = 1; c.cells.push([x, y]); }
    }
  });
  return { grid, roomOf, doors, W, H };
}
