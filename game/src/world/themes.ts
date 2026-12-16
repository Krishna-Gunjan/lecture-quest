// The six settings a lecture can be set in. Each gives the rooms a floor, a back wall, a palette,
// names, the furniture that holds each kind of puzzle, and the furniture that stands around.
import type * as Phaser from 'phaser';
import { rng as seeded } from '../logic';
import type { Mechanic } from '../spec';
import { C, W } from '../theme';
import type { Palette, PropKind } from './props';
import type { ThemeId } from './plan';

type G = Phaser.GameObjects.Graphics;

export interface Theme {
  id: ThemeId;
  /** Where the player is: "the garden". */
  place: string;
  rooms: string[];
  palette: Palette;
  /** The furniture that holds each kind of puzzle, and what the player calls it. */
  puzzle: Record<Mechanic, { kind: PropKind; noun: string }>;
  decor: PropKind[];
  floor(g: G): void;
  wall(g: G): void;
}

export const WALL_TOP = 52;   // above it: the strip that holds the room's name and counters
export const WALL_BOTTOM = 170;
export const FLOOR_BOTTOM = 668;
export const SIDE = 36;


/** Fill the floor area with a base colour. */
function floorBase(g: G, c: number): void {
  g.fillStyle(c, 1).fillRect(SIDE, WALL_BOTTOM, W - SIDE * 2, FLOOR_BOTTOM - WALL_BOTTOM);
}

/** A checkerboard floor of square tiles. */
function checker(g: G, p: Palette, size: number): void {
  floorBase(g, p.floorA);
  for (let y = WALL_BOTTOM; y < FLOOR_BOTTOM; y += size) {
    for (let x = SIDE; x < W - SIDE; x += size) {
      if (((x - SIDE) / size + (y - WALL_BOTTOM) / size) % 2 === 0) g.fillStyle(p.floorB, 1).fillRect(x, y, size, size);
    }
  }
}

/** The wall band along the top, with a skirting line where it meets the floor. */
function wallBase(g: G, p: Palette): void {
  g.fillStyle(p.wall, 1).fillRect(SIDE, WALL_TOP, W - SIDE * 2, WALL_BOTTOM - WALL_TOP);
  g.fillStyle(p.wallDark, 1).fillRect(SIDE, WALL_BOTTOM - 12, W - SIDE * 2, 12);
  g.fillStyle(p.trim, 1).fillRect(SIDE, WALL_BOTTOM - 14, W - SIDE * 2, 3);
}

const garden: Theme = {
  id: 'garden', place: 'the garden',
  rooms: ['The potting shed', 'The greenhouse', 'The vegetable patch', 'The orchard', 'The pond walk', 'The garden gate'],
  palette: { floorA: 0x35553a, floorB: 0x3e6343, wall: 0x7b8f86, wallDark: 0x55665e, trim: 0xd8e4dc, wood: 0x8a6142, woodDark: 0x5e412c, metal: 0x6f7c78, accent: C.green },
  puzzle: {
    sequence: { kind: 'seedtrays', noun: 'Seed trays' }, timeline: { kind: 'sundial', noun: 'Sundial' },
    sort: { kind: 'flowerbed', noun: 'Flower beds' }, causal: { kind: 'console', noun: 'Greenhouse controls' },
    match: { kind: 'chest', noun: 'Seed chest' }, debate: { kind: 'table', noun: 'Garden table' },
  },
  decor: ['tree', 'pond', 'hedge', 'plant', 'barrel', 'tree'],
  floor(g) {
    floorBase(g, this.palette.floorA);
    const r = seeded(11);
    for (let i = 0; i < 260; i++) {
      g.fillStyle(r() > 0.5 ? this.palette.floorB : 0x2d4a32, 0.9);
      const x = SIDE + r() * (W - SIDE * 2), y = WALL_BOTTOM + r() * (FLOOR_BOTTOM - WALL_BOTTOM);
      g.fillTriangle(x, y, x + 3, y - 9, x + 6, y);
    }
    // a stone path from the bottom up to the door
    for (let k = 0; k < 9; k++) {
      const y = FLOOR_BOTTOM - 30 - k * 54, x = 640 + (k / 8) * 400 + Math.sin(k) * 18;
      g.fillStyle(0x8f9a90, 1).fillEllipse(x, y, 62, 30);
      g.fillStyle(0xa9b2a8, 1).fillEllipse(x - 4, y - 3, 46, 18);
    }
  },
  wall(g) {
    wallBase(g, this.palette);
    // greenhouse glass: panes with white frames
    g.fillStyle(0xbfe0d8, 0.35).fillRect(SIDE + 8, WALL_TOP + 8, W - SIDE * 2 - 16, WALL_BOTTOM - WALL_TOP - 30);
    g.lineStyle(4, this.palette.trim, 0.9);
    for (let x = SIDE + 8; x <= W - SIDE - 8; x += 88) g.lineBetween(x, WALL_TOP + 8, x, WALL_BOTTOM - 22);
    g.lineBetween(SIDE + 8, WALL_TOP + 60, W - SIDE - 8, WALL_TOP + 60);
    g.fillStyle(0x4e8a4a, 0.8);
    for (let x = SIDE + 30; x < W - SIDE; x += 140) g.fillEllipse(x, WALL_BOTTOM - 26, 60, 26);
  },
};

const mine: Theme = {
  id: 'mine', place: 'the mine',
  rooms: ['The entrance tunnel', 'The crystal cavern', 'The deep shaft', 'The ore chamber', 'The flooded gallery', 'The lift to the surface'],
  palette: { floorA: 0x3b3431, floorB: 0x463e3a, wall: 0x4f4642, wallDark: 0x342e2b, trim: 0x8a6142, wood: 0x7a5538, woodDark: 0x4e3524, metal: 0x5f6468, accent: C.yellow },
  puzzle: {
    sequence: { kind: 'minecart', noun: 'Mine cart' }, timeline: { kind: 'pedestal', noun: 'Fossil case' },
    sort: { kind: 'orepile', noun: 'Ore sorter' }, causal: { kind: 'console', noun: 'Pump controls' },
    match: { kind: 'chest', noun: 'Tool chest' }, debate: { kind: 'table', noun: "Foreman's table" },
  },
  decor: ['crystal', 'beam', 'crate', 'crystal', 'barrel', 'beam'],
  floor(g) {
    floorBase(g, this.palette.floorA);
    const r = seeded(23);
    for (let i = 0; i < 180; i++) {
      g.fillStyle(r() > 0.5 ? this.palette.floorB : 0x2e2826, 1)
        .fillEllipse(SIDE + r() * (W - SIDE * 2), WALL_BOTTOM + r() * (FLOOR_BOTTOM - WALL_BOTTOM), 10 + r() * 26, 6 + r() * 12);
    }
    // rails across the floor
    for (let x = SIDE; x < W - SIDE; x += 30) g.fillStyle(0x5e412c, 1).fillRect(x, 452, 16, 46);
    g.fillStyle(0x8a8f92, 1).fillRect(SIDE, 460, W - SIDE * 2, 5).fillRect(SIDE, 486, W - SIDE * 2, 5);
  },
  wall(g) {
    wallBase(g, this.palette);
    const r = seeded(5);
    for (let i = 0; i < 60; i++) {
      g.fillStyle(r() > 0.5 ? 0x5c524d : 0x403835, 1)
        .fillEllipse(SIDE + r() * (W - SIDE * 2), WALL_TOP + 10 + r() * 100, 30 + r() * 50, 18 + r() * 26);
    }
    for (let x = SIDE + 120; x < W - SIDE; x += 260) {
      g.fillStyle(this.palette.wood, 1).fillRect(x, WALL_TOP, 16, WALL_BOTTOM - WALL_TOP - 12);
      g.fillStyle(C.yellow, 0.18).fillCircle(x + 30, WALL_TOP + 50, 26);
      g.fillStyle(C.yellow, 1).fillCircle(x + 30, WALL_TOP + 50, 6);
    }
    g.fillStyle(this.palette.wood, 1).fillRect(SIDE, WALL_TOP, W - SIDE * 2, 12);
  },
};

const lab: Theme = {
  id: 'lab', place: 'the laboratory',
  rooms: ['The prep room', 'The chemistry lab', 'The clean room', 'The specimen store', 'The reactor hall', 'The airlock'],
  palette: { floorA: 0x2c3a40, floorB: 0x324349, wall: 0x9aa8a8, wallDark: 0x6e7c7c, trim: 0xe8ece2, wood: 0x7a6a58, woodDark: 0x52463a, metal: 0x6a7a80, accent: C.cyan },
  puzzle: {
    sequence: { kind: 'labbench', noun: 'Lab bench' }, timeline: { kind: 'shelf', noun: 'Notebook shelf' },
    sort: { kind: 'cabinet', noun: 'Sample cabinet' }, causal: { kind: 'console', noun: 'Control panel' },
    match: { kind: 'microscope', noun: 'Microscope' }, debate: { kind: 'desk', noun: 'Lab desk' },
  },
  decor: ['plant', 'crate', 'books', 'gears', 'battery', 'plant'],
  floor(g) { checker(g, this.palette, 48); },
  wall(g) {
    wallBase(g, this.palette);
    for (let x = SIDE + 300; x < W - SIDE - 200; x += 220) {
      g.fillStyle(0xd8dcd6, 1).fillRoundedRect(x, WALL_TOP + 18, 150, 80, 6);
      g.lineStyle(2, C.ink, 0.5).lineBetween(x + 14, WALL_TOP + 40, x + 120, WALL_TOP + 40).lineBetween(x + 14, WALL_TOP + 58, x + 100, WALL_TOP + 58);
    }
  },
};

const space: Theme = {
  id: 'space', place: 'the space station',
  rooms: ['The docking bay', 'The observation deck', 'The engine room', 'The cargo hold', 'The bridge', 'The escape pod'],
  palette: { floorA: 0x2a3038, floorB: 0x323a44, wall: 0x1c2230, wallDark: 0x141824, trim: 0x7fd3e0, wood: 0x5a6270, woodDark: 0x3a404c, metal: 0x606a78, accent: C.cyan },
  puzzle: {
    sequence: { kind: 'console', noun: 'Launch console' }, timeline: { kind: 'pedestal', noun: 'Star chart' },
    sort: { kind: 'bins', noun: 'Cargo bins' }, causal: { kind: 'console', noun: 'Reactor panel' },
    match: { kind: 'chest', noun: 'Supply locker' }, debate: { kind: 'desk', noun: "Captain's desk" },
  },
  decor: ['crate', 'planet', 'battery', 'crate', 'gears', 'planet'],
  floor(g) {
    floorBase(g, this.palette.floorA);
    for (let y = WALL_BOTTOM; y < FLOOR_BOTTOM; y += 80) {
      for (let x = SIDE; x < W - SIDE; x += 120) {
        g.lineStyle(2, this.palette.floorB, 1).strokeRect(x + 2, y + 2, 116, 76);
        g.fillStyle(this.palette.metal, 1).fillCircle(x + 8, y + 8, 2).fillCircle(x + 112, y + 8, 2);
      }
    }
  },
  wall(g) {
    wallBase(g, this.palette);
    const r = seeded(31);
    for (let x = SIDE + 340; x < W - SIDE - 220; x += 200) {
      g.fillStyle(0x05070c, 1).fillCircle(x, WALL_TOP + 58, 40);
      for (let k = 0; k < 14; k++) g.fillStyle(0xffffff, 0.4 + r() * 0.6).fillCircle(x - 32 + r() * 64, WALL_TOP + 26 + r() * 64, 1 + r());
      g.lineStyle(5, this.palette.metal, 1).strokeCircle(x, WALL_TOP + 58, 40);
    }
  },
};

const library: Theme = {
  id: 'library', place: 'the old library',
  rooms: ['The reading room', 'The map room', 'The archive', 'The study', 'The rare books vault', 'The great doors'],
  palette: { floorA: 0x4a3526, floorB: 0x553d2c, wall: 0x5a3f2e, wallDark: 0x3f2c20, trim: 0xc9a35a, wood: 0x7a5538, woodDark: 0x4e3524, metal: 0x8a7a5a, accent: C.yellow },
  puzzle: {
    sequence: { kind: 'desk', noun: 'Writing desk' }, timeline: { kind: 'shelf', noun: 'History shelf' },
    sort: { kind: 'cabinet', noun: 'Card catalogue' }, causal: { kind: 'pedestal', noun: 'Orrery' },
    match: { kind: 'chest', noun: 'Archive chest' }, debate: { kind: 'table', noun: 'Reading table' },
  },
  decor: ['globe', 'books', 'plant', 'clock', 'globe', 'books'],
  floor(g) {
    floorBase(g, this.palette.floorA);
    for (let y = WALL_BOTTOM; y < FLOOR_BOTTOM; y += 26) {
      g.fillStyle(this.palette.floorB, 1).fillRect(SIDE, y, W - SIDE * 2, 2);
      for (let x = SIDE + ((y / 26) % 2) * 90; x < W - SIDE; x += 180) g.fillRect(x, y, 2, 26);
    }
    g.fillStyle(0x7a2e2e, 0.85).fillRoundedRect(440, 380, 400, 210, 18);
    g.lineStyle(4, C.yellow, 0.6).strokeRoundedRect(456, 394, 368, 182, 12);
  },
  wall(g) {
    wallBase(g, this.palette);
    const colors = [0x8a3a3a, 0x3a5a7a, 0x4a6a3a, 0xc9a35a, 0x6a4a7a];
    for (let x = SIDE + 320; x < W - SIDE - 200; x += 170) {
      g.fillStyle(this.palette.woodDark, 1).fillRect(x, WALL_TOP + 6, 150, WALL_BOTTOM - WALL_TOP - 20);
      for (let row = 0; row < 3; row++) {
        for (let k = 0; k < 11; k++) g.fillStyle(colors[(k + row) % colors.length], 1).fillRect(x + 6 + k * 13, WALL_TOP + 12 + row * 36, 10, 30);
      }
    }
  },
};

const classroom: Theme = {
  id: 'classroom', place: 'the school',
  rooms: ['The classroom', 'The science corner', 'The library nook', 'The art room', 'The hall', 'The front door'],
  palette: { floorA: 0x4a4038, floorB: 0x544a40, wall: 0x2e4a44, wallDark: 0x22362f, trim: 0xe8ece2, wood: 0x8a6142, woodDark: 0x5e412c, metal: 0x6f7c78, accent: C.yellow },
  puzzle: {
    sequence: { kind: 'desk', noun: 'Desk' }, timeline: { kind: 'shelf', noun: 'Timeline shelf' },
    sort: { kind: 'bins', noun: 'Sorting bins' }, causal: { kind: 'console', noun: 'Projector desk' },
    match: { kind: 'cabinet', noun: 'Lockers' }, debate: { kind: 'table', noun: 'Debate table' },
  },
  decor: ['plant', 'globe', 'books', 'clock', 'plant', 'crate'],
  floor(g) { checker(g, this.palette, 40); },
  wall(g) {
    wallBase(g, this.palette);
    g.fillStyle(0x1f2b2a, 1).fillRect(430, WALL_TOP + 14, 420, 96);
    g.lineStyle(6, this.palette.wood, 1).strokeRect(430, WALL_TOP + 14, 420, 96);
    g.lineStyle(2, C.chalk, 0.6).lineBetween(460, WALL_TOP + 44, 640, WALL_TOP + 44).lineBetween(460, WALL_TOP + 70, 760, WALL_TOP + 70);
  },
};

export const THEMES: Record<ThemeId, Theme> = { garden, mine, lab, space, library, classroom };
