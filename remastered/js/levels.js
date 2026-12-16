// Campaign data. Rooms are rectangles of 4 m cells (x, y = top-left interior cell). Corridors are polylines between
// points inside rooms; where a corridor crosses a room's wall a door is cut. Every room and every stretch of corridor
// between doors becomes an "area" that only wakes up (spawns its hostiles) when the player first steps into it.

export const CELL = 4;

export const ALL_LEVELS = [
  {
    id: 'foundry', name: 'OUTER WORKS', place: 'FOUNDRY 9 · SURFACE LEVEL', w: 44, h: 36, wallH: 6, roof: false,
    brief: 'The freight lift is the only way down into the facility, and it has no power. Recover three power cells from the foundry floor and ride the lift down.',
    objective: { item: 'POWER CELL', verb: 'Recover', count: 3, exit: 'Ride the freight lift down' },
    theme: {
      sky: [[0.95, 0.38, 0.2], [0.3, 0.1, 0.25], [0.02, 0.02, 0.06]], fog: 0x24141a, fogD: 0.018, hemi: [0x6a5a7a, 0x2a1a10, 0.6], sun: [0xffc8a0, 1.4],
      floor: 0x8a8580, wall: [86, 72, 64], accent: 0xff7a20, accent2: 0x30d8ff, light: 0xffb070, weather: 'rain', deco: 'industrial', ceiling: null,
    },
    skin: { body: 0x4a4f58, dark: 0x16181c, eye: 0xff3020, rim: 0xff4a20, extra: null, names: {} },
    music: 0.3, ambience: 'amb_foundry',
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
    id: 'labs', name: 'SUBLEVEL 3', place: 'HELIX BIOLABS', w: 42, h: 33, wallH: 5, roof: true,
    brief: 'The machines came from the Helix labs. Recover three gene samples from the specimen wings, take the security keycard from the guard office and reach the vault lift.',
    objective: { item: 'GENE SAMPLE', verb: 'Secure', count: 3, exit: 'Unlock the vault and take the lift', key: 'SECURITY KEYCARD' },
    theme: {
      sky: null, fog: 0x0e1a1e, fogD: 0.022, hemi: [0x9fd8e0, 0x203038, 0.75], sun: [0xd8f4ff, 0.6],
      floor: 0xd0d8dc, wall: [176, 190, 196], accent: 0x30ffd0, accent2: 0x7affb0, light: 0xd8fff8, weather: 'dust', deco: 'lab', ceiling: 0xc8d4d8,
    },
    skin: { body: 0xd8dde2, dark: 0x2a3036, eye: 0x50ff90, rim: 0x40ff70, extra: 'antenna', names: { trooper: 'ORDERLY', spitter: 'BIOHAZARD', phantom: 'SPECTER', watcher: 'OBSERVER', bulwark: 'WARDEN', wasp: 'SURGEON DRONE' } },
    music: 0.35, ambience: 'amb_lab',
    rooms: [
      { name: 'DECON AIRLOCK', x: 2, y: 14, w: 4, h: 4, start: true, items: ['ammo'] },
      { name: 'RECEPTION', x: 9, y: 12, w: 7, h: 7, enemies: { trooper: 3, wasp: 2 }, items: ['health', 'ammo'], weapon: 'plasma', crates: 3 },
      { name: 'SPECIMEN LAB A', x: 8, y: 2, w: 8, h: 6, enemies: { spitter: 2, trooper: 2, phantom: 1 }, obj: 1, crates: 4, items: ['armor'] },
      { name: 'SERVER CORE', x: 20, y: 2, w: 7, h: 6, enemies: { watcher: 2, trooper: 2, wasp: 2 }, weapon: 'sniper', pillars: 4, items: ['ammo'] },
      { name: 'CONTAINMENT', x: 20, y: 12, w: 8, h: 8, enemies: { bulwark: 1, trooper: 3, spitter: 2 }, wave2: { phantom: 2, wasp: 2 }, obj: 1, pillars: 4, items: ['health', 'grenade'] },
      { name: 'CRYO STORAGE', x: 9, y: 24, w: 8, h: 6, enemies: { phantom: 2, spitter: 2, bulwark: 1 }, obj: 1, weapon: 'cryo', crates: 4, items: ['ammo'] },
      { name: 'SECURITY OFFICE', x: 22, y: 25, w: 6, h: 5, enemies: { watcher: 1, trooper: 2, bulwark: 1 }, key: true, crates: 2, items: ['health', 'armor'] },
      { name: 'VAULT LIFT', x: 33, y: 14, w: 6, h: 6, exit: true, enemies: { bulwark: 2, phantom: 2, watcher: 1 }, wave2: { trooper: 3, wasp: 2 }, items: ['health'] },
    ],
    corridors: [
      { path: [[4, 16], [12, 16]] },
      { path: [[12, 15], [12, 5]], enemies: { trooper: 1 } },
      { path: [[12, 5], [23, 5]], enemies: { wasp: 1 } },
      { path: [[23, 5], [23, 16]] },
      { path: [[12, 15], [24, 15]], enemies: { spitter: 1 } },
      { path: [[12, 15], [12, 27]], enemies: { phantom: 1 } },
      { path: [[13, 27], [25, 27]], enemies: { trooper: 1 } },
      { path: [[24, 16], [36, 16]], lock: 'key' },
    ],
  },
  {
    id: 'cryo', name: 'KESSEL STATION', place: 'POLAR RELAY · 78°N', w: 38, h: 35, wallH: 6, roof: false,
    brief: 'The hive is broadcasting from the Kessel polar relay. Pull three thermal cores to bring the station down, find the hangar keycard and reach the extraction lift.',
    objective: { item: 'THERMAL CORE', verb: 'Extract', count: 3, exit: 'Reach the extraction lift', key: 'HANGAR KEYCARD' },
    theme: {
      sky: [[0.55, 0.75, 0.95], [0.12, 0.25, 0.45], [0.01, 0.03, 0.09]], fog: 0x9fb4c8, fogD: 0.03, hemi: [0xcfe6ff, 0x3a4a5a, 0.85], sun: [0xe6f2ff, 1.3],
      floor: 0xc8d8e8, wall: [120, 140, 160], accent: 0x60c8ff, accent2: 0xffffff, light: 0xbfe6ff, weather: 'snow', deco: 'ice', ceiling: null,
    },
    skin: { body: 0xe8f2ff, dark: 0x3a5070, eye: 0x40d0ff, rim: 0x60b0ff, extra: 'spikes', names: { ripper: 'FROST RIPPER', wasp: 'ICE WASP', bulwark: 'GLACIER', juggernaut: 'YETI', hive: 'COLD HIVE', trooper: 'SNOW SENTINEL', volatile: 'CRYOMINE' } },
    music: 0.4, ambience: 'amb_cryo',
    rooms: [
      { name: 'ICE SHELF', x: 2, y: 2, w: 5, h: 5, start: true, items: ['ammo'] },
      { name: 'HANGAR', x: 11, y: 2, w: 9, h: 7, enemies: { ripper: 3, wasp: 2, trooper: 2 }, weapon: 'flame', crates: 5, items: ['ammo', 'health'] },
      { name: 'MESS HALL', x: 24, y: 3, w: 6, h: 5, enemies: { volatile: 3, ripper: 2 }, crates: 3, items: ['health', 'armor'] },
      { name: 'GENERATOR BAY', x: 9, y: 13, w: 10, h: 8, enemies: { juggernaut: 1, trooper: 2, wasp: 2 }, wave2: { ripper: 3, volatile: 2 }, obj: 1, pillars: 4, items: ['ammo', 'grenade'] },
      { name: 'COMMS TOWER', x: 24, y: 13, w: 7, h: 6, enemies: { hive: 1, wasp: 2, trooper: 2 }, weapon: 'tesla', obj: 1, crates: 3, items: ['health'] },
      { name: 'FROZEN LABS', x: 3, y: 25, w: 8, h: 6, enemies: { bulwark: 2, ripper: 2, trooper: 1 }, key: true, crates: 4, items: ['armor', 'ammo'] },
      { name: 'THERMAL CORE', x: 15, y: 26, w: 8, h: 6, enemies: { bulwark: 1, juggernaut: 1, volatile: 2 }, obj: 1, weapon: 'rocket', pillars: 2, items: ['health'] },
      { name: 'EXTRACTION LIFT', x: 28, y: 25, w: 6, h: 6, exit: true, enemies: { juggernaut: 1, hive: 1, wasp: 2 }, wave2: { ripper: 4 }, items: ['health', 'ammo'] },
    ],
    corridors: [
      { path: [[4, 4], [15, 4]] },
      { path: [[15, 5], [27, 5]], enemies: { ripper: 1 } },
      { path: [[15, 5], [15, 17]], enemies: { wasp: 1 } },
      { path: [[14, 17], [27, 17]], enemies: { trooper: 1 } },
      { path: [[27, 5], [27, 16]] },
      { path: [[10, 19], [10, 27]], enemies: { ripper: 2 } },
      { path: [[16, 19], [16, 29]] },
      { path: [[19, 29], [31, 29]], lock: 'key', enemies: { volatile: 1 } },
    ],
  },
  {
    id: 'hive', name: 'THE CORE', place: 'HIVE HEART · 900 M BELOW', w: 40, h: 37, wallH: 9, roof: true,
    brief: 'This is where the machines are grown. Plant demolition charges on three nerve nodes, then breach the Overmind chamber and destroy it. Extraction opens when it dies.',
    objective: { item: 'NERVE NODE', verb: 'Plant charges on', count: 3, exit: 'Reach the extraction pad', boss: true },
    theme: {
      sky: null, fog: 0x1a0612, fogD: 0.026, hemi: [0x8a3060, 0x200810, 0.7], sun: [0xff80b0, 0.5],
      floor: 0x7a4a5a, wall: [100, 50, 70], accent: 0xff2a7a, accent2: 0xb040ff, light: 0xff6aa0, weather: 'spores', deco: 'organic', ceiling: 0x3a1828,
    },
    skin: { body: 0x3a2236, dark: 0x120810, eye: 0xff40c0, rim: 0xff30a0, extra: 'pods', names: { trooper: 'THRALL', ripper: 'FLAYER', volatile: 'BLOATER', spitter: 'SPEWER', wasp: 'STINGER', bulwark: 'CARAPACE', watcher: 'SEER', phantom: 'WRAITH', hive: 'BROODMOTHER', juggernaut: 'BEHEMOTH', colossus: 'OVERMIND' } },
    music: 0.5, ambience: 'amb_hive',
    rooms: [
      { name: 'BREACH POINT', x: 2, y: 12, w: 5, h: 5, start: true, items: ['ammo', 'health'] },
      { name: 'OSSUARY', x: 10, y: 10, w: 8, h: 8, enemies: { ripper: 3, volatile: 2, spitter: 2 }, pillars: 4, items: ['ammo', 'health'] },
      { name: 'SPORE GARDENS', x: 10, y: 1, w: 9, h: 6, enemies: { spitter: 3, wasp: 3, hive: 1 }, obj: 1, weapon: 'rail', crates: 4, items: ['armor'] },
      { name: 'NERVE TUNNELS', x: 22, y: 2, w: 7, h: 6, enemies: { phantom: 3, watcher: 2 }, obj: 1, pillars: 3, items: ['ammo', 'grenade'] },
      { name: 'BROOD CHAMBER', x: 22, y: 11, w: 9, h: 9, enemies: { juggernaut: 1, bulwark: 2, trooper: 3 }, wave2: { ripper: 4, volatile: 3 }, obj: 1, weapon: 'minigun', pillars: 4, items: ['health', 'ammo'] },
      { name: 'MEMBRANE GATE', x: 10, y: 22, w: 8, h: 5, enemies: { bulwark: 2, phantom: 2, watcher: 1 }, crates: 3, items: ['health', 'armor', 'ammo'] },
      { name: 'OVERMIND CHAMBER', x: 24, y: 24, w: 12, h: 10, exit: true, boss: 'colossus', enemies: {}, wave2: { trooper: 2, ripper: 3 }, pillars: 4, items: ['health', 'ammo', 'armor'] },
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

// The remaster starts with Mission 1 only; the other missions are kept above for later.
export const LEVELS = ALL_LEVELS.slice(0, 1);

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
