// Room furniture and topic objects, drawn in code in a soft top-down view: each draw function
// paints one object standing at (x, y) — the middle of its footprint on the floor — and returns
// the footprint's size, which becomes its solid area. Colours come from the room's palette.
import type * as Phaser from 'phaser';
import { C } from '../theme';

export interface Palette {
  floorA: number; floorB: number; wall: number; wallDark: number; trim: number; wood: number; woodDark: number;
  metal: number; accent: number;
}

export interface Footprint { w: number; h: number }
type G = Phaser.GameObjects.Graphics;
export type Draw = (g: G, x: number, y: number, p: Palette) => Footprint;

const shade = (c: number, k: number) => {
  const r = Math.min(255, Math.max(0, Math.round(((c >> 16) & 255) * k)));
  const gg = Math.min(255, Math.max(0, Math.round(((c >> 8) & 255) * k)));
  const b = Math.min(255, Math.max(0, Math.round((c & 255) * k)));
  return (r << 16) | (gg << 8) | b;
};

function shadow(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle(C.shadow, 0.35).fillEllipse(x, y + h * 0.35, w * 1.05, h * 0.7);
}

/** A box seen from above and a little in front: top face, then the front face below it. */
function box(g: G, x: number, y: number, w: number, d: number, tall: number, top: number, front: number, r = 6): void {
  g.fillStyle(front, 1).fillRoundedRect(x - w / 2, y - d / 2 + tall * 0.2, w, d / 2 + tall, { tl: 0, tr: 0, bl: r, br: r });
  g.fillStyle(top, 1).fillRoundedRect(x - w / 2, y - d / 2 - tall * 0.6, w, d, r);
}

// ---- furniture --------------------------------------------------------------------------

const table: Draw = (g, x, y, p) => {
  shadow(g, x, y, 160, 70);
  box(g, x, y, 156, 64, 26, p.wood, p.woodDark, 8);
  g.fillStyle(C.paper, 0.9).fillRect(x - 50, y - 36, 34, 24).fillRect(x + 10, y - 40, 40, 28);
  return { w: 150, h: 54 };
};

const desk: Draw = (g, x, y, p) => {
  shadow(g, x, y, 150, 64);
  box(g, x, y, 144, 58, 30, p.wood, p.woodDark, 6);
  g.fillStyle(p.woodDark, 1).fillRect(x + 20, y - 4, 44, 22);
  g.fillStyle(C.yellow, 1).fillCircle(x + 42, y + 7, 3);
  g.fillStyle(C.paper, 0.9).fillRect(x - 56, y - 38, 46, 30);
  g.lineStyle(1.5, C.ink, 0.5).lineBetween(x - 50, y - 30, x - 18, y - 30).lineBetween(x - 50, y - 22, x - 22, y - 22);
  return { w: 140, h: 50 };
};

const chest: Draw = (g, x, y, p) => {
  shadow(g, x, y, 120, 60);
  box(g, x, y, 112, 52, 34, shade(p.wood, 1.1), p.woodDark, 10);
  g.fillStyle(p.metal, 1).fillRect(x - 56, y - 10, 112, 7).fillRect(x - 6, y - 14, 12, 20);
  g.fillStyle(C.yellow, 1).fillCircle(x, y - 2, 3);
  return { w: 108, h: 46 };
};

const cabinet: Draw = (g, x, y, p) => {
  shadow(g, x, y, 130, 50);
  box(g, x, y, 124, 40, 70, shade(p.metal, 1.15), p.metal, 4);
  for (let i = 0; i < 3; i++) {
    g.lineStyle(2, C.shadow, 0.5).strokeRect(x - 54, y - 28 + i * 24, 108, 20);
    g.fillStyle(C.chalk, 0.8).fillRect(x - 10, y - 20 + i * 24, 20, 4);
  }
  return { w: 120, h: 36 };
};

const shelf: Draw = (g, x, y, p) => {
  shadow(g, x, y, 150, 44);
  box(g, x, y, 146, 34, 86, p.wood, p.woodDark, 4);
  const colors = [C.pink, C.cyan, C.yellow, C.green, 0xc98b5a, C.chalk];
  for (let row = 0; row < 3; row++) {
    let bx = x - 64;
    for (let k = 0; k < 9; k++) {
      const bw = 9 + ((k * 7 + row * 3) % 6);
      g.fillStyle(colors[(k + row * 2) % colors.length], 0.85).fillRect(bx, y - 52 + row * 30, bw, 24);
      bx += bw + 2;
    }
  }
  return { w: 140, h: 30 };
};

const consolePanel: Draw = (g, x, y, p) => {
  shadow(g, x, y, 150, 60);
  box(g, x, y, 146, 54, 40, shade(p.metal, 1.2), p.metal, 8);
  g.fillStyle(C.boardDeep, 1).fillRoundedRect(x - 60, y - 48, 70, 34, 4);
  g.lineStyle(2, p.accent, 0.9).beginPath().moveTo(x - 54, y - 26).lineTo(x - 40, y - 38).lineTo(x - 26, y - 30).lineTo(x - 8, y - 42).strokePath();
  for (let k = 0; k < 3; k++) g.fillStyle([C.green, C.yellow, C.pink][k], 1).fillCircle(x + 26 + k * 16, y - 34, 5);
  g.fillStyle(C.chalk, 0.7).fillRect(x + 20, y - 20, 44, 5);
  return { w: 140, h: 48 };
};

const pedestal: Draw = (g, x, y, p) => {
  shadow(g, x, y, 90, 50);
  box(g, x, y, 76, 40, 44, shade(p.wall, 1.25), shade(p.wall, 0.95), 6);
  g.fillStyle(p.accent, 0.25).fillCircle(x, y - 54, 26);
  g.lineStyle(3, p.accent, 1).strokeCircle(x, y - 54, 20);
  g.lineStyle(2, p.accent, 1).lineBetween(x, y - 54, x + 12, y - 64).lineBetween(x, y - 54, x - 8, y - 46);
  return { w: 74, h: 36 };
};

const bins: Draw = (g, x, y) => {
  shadow(g, x, y, 170, 56);
  [C.green, C.yellow, C.cyan].forEach((c, k) => {
    const bx = x - 52 + k * 52;
    g.fillStyle(shade(c, 0.55), 1).fillRoundedRect(bx - 22, y - 30, 44, 50, { tl: 4, tr: 4, bl: 8, br: 8 });
    g.fillStyle(shade(c, 0.8), 1).fillRoundedRect(bx - 24, y - 36, 48, 12, 4);
  });
  return { w: 160, h: 44 };
};

const globe: Draw = (g, x, y, p) => {
  shadow(g, x, y, 70, 40);
  g.fillStyle(p.woodDark, 1).fillRect(x - 4, y - 30, 8, 34).fillEllipse(x, y + 4, 44, 14);
  g.fillStyle(0x3d6f8f, 1).fillCircle(x, y - 46, 26);
  g.fillStyle(0x7fae6a, 1).fillEllipse(x - 8, y - 52, 20, 14).fillEllipse(x + 10, y - 38, 14, 10);
  g.lineStyle(3, C.yellow, 0.8).beginPath().arc(x, y - 46, 30, Math.PI * 0.7, Math.PI * 2.1).strokePath();
  return { w: 56, h: 30 };
};

const crate: Draw = (g, x, y, p) => {
  shadow(g, x, y, 90, 56);
  box(g, x, y, 84, 48, 40, shade(p.wood, 1.15), p.wood, 4);
  g.lineStyle(3, p.woodDark, 0.8).strokeRect(x - 40, y - 4, 80, 40);
  g.lineBetween(x - 40, y - 4, x + 40, y + 36);
  return { w: 80, h: 42 };
};

const plant: Draw = (g, x, y) => {
  shadow(g, x, y, 60, 36);
  g.fillStyle(0xa0583c, 1).fillRoundedRect(x - 18, y - 16, 36, 30, { tl: 2, tr: 2, bl: 10, br: 10 });
  g.fillStyle(0x4e8a4a, 1).fillEllipse(x - 14, y - 34, 26, 40).fillEllipse(x + 14, y - 36, 26, 40).fillEllipse(x, y - 48, 26, 40);
  g.fillStyle(0x6fae5f, 1).fillEllipse(x, y - 42, 14, 28);
  return { w: 40, h: 26 };
};

// ---- garden ------------------------------------------------------------------------------

const flowerbed: Draw = (g, x, y) => {
  shadow(g, x, y, 170, 64);
  g.fillStyle(0x6b4a33, 1).fillRoundedRect(x - 82, y - 32, 164, 58, 12);
  g.fillStyle(0x4a3424, 1).fillRoundedRect(x - 74, y - 26, 148, 46, 10);
  const petals = [C.pink, C.yellow, 0xe8ece2, 0xb38bd9];
  for (let k = 0; k < 10; k++) {
    const fx = x - 62 + (k % 5) * 31, fy = y - 12 + Math.floor(k / 5) * 22;
    g.fillStyle(0x4e8a4a, 1).fillCircle(fx, fy + 4, 7);
    g.fillStyle(petals[k % petals.length], 1).fillCircle(fx, fy - 2, 6);
    g.fillStyle(C.yellow, 1).fillCircle(fx, fy - 2, 2);
  }
  return { w: 160, h: 52 };
};

const tree: Draw = (g, x, y) => {
  g.fillStyle(C.shadow, 0.35).fillEllipse(x + 6, y + 10, 120, 40);
  g.fillStyle(0x6b4a33, 1).fillRoundedRect(x - 10, y - 40, 20, 52, 6);
  g.fillStyle(0x3f7340, 1).fillCircle(x - 26, y - 64, 34).fillCircle(x + 24, y - 66, 34).fillCircle(x, y - 92, 38);
  g.fillStyle(0x5a9a50, 1).fillCircle(x - 10, y - 86, 18).fillCircle(x + 20, y - 72, 14);
  g.fillStyle(C.pink, 1).fillCircle(x - 30, y - 60, 4).fillCircle(x + 30, y - 80, 4).fillCircle(x + 6, y - 104, 4);
  return { w: 40, h: 24 };
};

const pond: Draw = (g, x, y) => {
  g.fillStyle(0x6c7a72, 1).fillEllipse(x, y, 150, 74);
  g.fillStyle(0x2f6a7a, 1).fillEllipse(x, y, 132, 60);
  g.lineStyle(2, C.cyan, 0.5).strokeEllipse(x - 20, y - 6, 40, 12).strokeEllipse(x + 26, y + 10, 30, 9);
  g.fillStyle(0x4e8a4a, 1).fillCircle(x + 40, y - 14, 9).fillCircle(x - 44, y + 12, 7);
  g.fillStyle(C.pink, 1).fillCircle(x + 40, y - 14, 3);
  return { w: 140, h: 60 };
};

const sundial: Draw = (g, x, y) => {
  shadow(g, x, y, 100, 56);
  g.fillStyle(0x8a8a80, 1).fillRect(x - 12, y - 20, 24, 36);
  g.fillStyle(0xb5b2a4, 1).fillEllipse(x, y - 26, 96, 44);
  g.lineStyle(2, C.ink, 0.6);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    g.lineBetween(x + Math.cos(a) * 34, y - 26 + Math.sin(a) * 14, x + Math.cos(a) * 42, y - 26 + Math.sin(a) * 17);
  }
  g.fillStyle(C.ink, 1).fillTriangle(x, y - 26, x + 30, y - 32, x, y - 50);
  return { w: 90, h: 40 };
};

const seedtrays: Draw = (g, x, y, p) => {
  shadow(g, x, y, 160, 60);
  box(g, x, y, 156, 56, 24, p.wood, p.woodDark, 6);
  for (let k = 0; k < 5; k++) {
    const tx = x - 62 + k * 31;
    g.fillStyle(0x4a3424, 1).fillRoundedRect(tx - 12, y - 46, 24, 30, 3);
    g.fillStyle(0x6fae5f, 1).fillEllipse(tx - 3, y - 40 + (4 - k) * 2, 8, 8 + k * 3).fillEllipse(tx + 4, y - 40 + (4 - k) * 2, 8, 8 + k * 3);
  }
  return { w: 150, h: 48 };
};

const hedge: Draw = (g, x, y) => {
  shadow(g, x, y, 120, 50);
  g.fillStyle(0x3f7340, 1).fillRoundedRect(x - 56, y - 50, 112, 66, 26);
  g.fillStyle(0x5a9a50, 0.8).fillCircle(x - 30, y - 34, 12).fillCircle(x + 6, y - 40, 14).fillCircle(x + 34, y - 26, 10);
  return { w: 110, h: 40 };
};

// ---- mine --------------------------------------------------------------------------------

const minecart: Draw = (g, x, y, p) => {
  shadow(g, x, y, 150, 60);
  g.fillStyle(p.metal, 1).fillRoundedRect(x - 66, y - 44, 132, 54, { tl: 4, tr: 4, bl: 14, br: 14 });
  g.fillStyle(shade(p.metal, 1.3), 1).fillRect(x - 70, y - 48, 140, 10);
  g.fillStyle(0x6b6158, 1).fillCircle(x - 34, y - 52, 16).fillCircle(x, y - 56, 18).fillCircle(x + 34, y - 52, 14);
  g.fillStyle(C.yellow, 0.9).fillCircle(x - 6, y - 60, 4).fillCircle(x + 22, y - 54, 3);
  g.fillStyle(C.ink, 1).fillCircle(x - 42, y + 14, 12).fillCircle(x + 42, y + 14, 12);
  return { w: 140, h: 50 };
};

const orepile: Draw = (g, x, y) => {
  shadow(g, x, y, 160, 56);
  [[-50, 0x6b6158], [0, 0x8a6e4e], [50, 0x5c6a72]].forEach(([dx, c], k) => {
    g.fillStyle(c, 1).fillEllipse(x + dx, y - 10, 58, 44);
    g.fillStyle([C.yellow, C.cyan, C.pink][k], 0.9).fillCircle(x + dx - 8, y - 18, 5).fillCircle(x + dx + 10, y - 6, 4);
  });
  g.fillStyle(0x6b4a33, 1).fillRect(x - 80, y + 8, 160, 8);
  return { w: 150, h: 44 };
};

const beam: Draw = (g, x, y, p) => {
  g.fillStyle(C.shadow, 0.3).fillEllipse(x, y + 8, 60, 18);
  g.fillStyle(p.wood, 1).fillRect(x - 10, y - 110, 20, 120);
  g.fillStyle(p.woodDark, 1).fillRect(x - 40, y - 118, 80, 16);
  g.fillStyle(C.yellow, 0.9).fillCircle(x + 18, y - 80, 7);
  g.fillStyle(C.yellow, 0.18).fillCircle(x + 18, y - 80, 22);
  return { w: 24, h: 16 };
};

// ---- lab ---------------------------------------------------------------------------------

const labbench: Draw = (g, x, y, p) => {
  shadow(g, x, y, 160, 62);
  box(g, x, y, 156, 58, 34, 0xd8dcd6, p.metal, 6);
  const colors = [C.green, C.pink, C.cyan];
  for (let k = 0; k < 3; k++) {
    const fx = x - 50 + k * 42;
    g.fillStyle(0xe8f2f0, 0.5).fillRect(fx - 4, y - 66, 8, 16);
    g.fillStyle(colors[k], 0.85).fillTriangle(fx - 14, y - 30, fx + 14, y - 30, fx, y - 54);
  }
  g.fillStyle(C.ink, 1).fillRect(x + 54, y - 56, 6, 30);
  return { w: 150, h: 48 };
};

const microscope: Draw = (g, x, y, p) => {
  shadow(g, x, y, 110, 54);
  box(g, x, y, 104, 48, 30, 0xd8dcd6, p.metal, 6);
  g.fillStyle(C.ink, 1).fillRoundedRect(x - 22, y - 46, 44, 10, 3).fillRect(x + 4, y - 86, 10, 44);
  g.fillStyle(C.ink, 1).fillRoundedRect(x - 6, y - 98, 26, 18, 6);
  g.fillStyle(C.cyan, 1).fillCircle(x - 2, y - 52, 4);
  return { w: 100, h: 42 };
};

// ---- topic objects -----------------------------------------------------------------------

const sunlamp: Draw = (g, x, y) => {
  g.fillStyle(C.yellow, 0.12).fillCircle(x, y - 70, 46);
  g.fillStyle(C.shadow, 0.3).fillEllipse(x, y + 6, 50, 16);
  g.fillStyle(C.ink, 1).fillRect(x - 3, y - 60, 6, 64).fillEllipse(x, y + 4, 34, 10);
  g.fillStyle(C.yellow, 1).fillCircle(x, y - 70, 16);
  g.lineStyle(3, C.yellow, 0.9);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    g.lineBetween(x + Math.cos(a) * 22, y - 70 + Math.sin(a) * 22, x + Math.cos(a) * 30, y - 70 + Math.sin(a) * 30);
  }
  return { w: 30, h: 14 };
};

const barrel: Draw = (g, x, y, p) => {
  shadow(g, x, y, 70, 40);
  g.fillStyle(p.wood, 1).fillRoundedRect(x - 28, y - 56, 56, 64, 14);
  g.fillStyle(p.metal, 1).fillRect(x - 29, y - 44, 58, 5).fillRect(x - 29, y - 10, 58, 5);
  g.fillStyle(0x2f6a7a, 1).fillEllipse(x, y - 56, 50, 16);
  g.fillStyle(C.cyan, 0.6).fillEllipse(x - 6, y - 58, 18, 5);
  return { w: 56, h: 28 };
};

const leafpot: Draw = (g, x, y, p) => {
  const f = plant(g, x, y, p);
  g.fillStyle(0x6fae5f, 1).fillEllipse(x + 24, y - 30, 22, 12);
  return f;
};

const thermometer: Draw = (g, x, y) => {
  g.fillStyle(C.shadow, 0.3).fillEllipse(x, y + 6, 40, 14);
  g.fillStyle(C.chalk, 1).fillRoundedRect(x - 9, y - 92, 18, 90, 9);
  g.fillStyle(C.pink, 1).fillCircle(x, y - 6, 14).fillRect(x - 4, y - 60, 8, 54);
  g.lineStyle(1.5, C.ink, 0.6);
  for (let k = 0; k < 6; k++) g.lineBetween(x + 4, y - 84 + k * 12, x + 9, y - 84 + k * 12);
  return { w: 30, h: 16 };
};

const clock: Draw = (g, x, y, p) => {
  shadow(g, x, y, 60, 34);
  g.fillStyle(p.woodDark, 1).fillRoundedRect(x - 22, y - 110, 44, 118, 8);
  g.fillStyle(C.paper, 1).fillCircle(x, y - 84, 17);
  g.lineStyle(2, C.ink, 1).lineBetween(x, y - 84, x, y - 96).lineBetween(x, y - 84, x + 9, y - 80);
  g.lineStyle(2, C.yellow, 1).lineBetween(x, y - 60, x, y - 30);
  g.fillStyle(C.yellow, 1).fillCircle(x, y - 26, 7);
  return { w: 44, h: 22 };
};

const gears: Draw = (g, x, y, p) => {
  shadow(g, x, y, 90, 44);
  box(g, x, y, 84, 40, 26, shade(p.metal, 1.2), p.metal, 6);
  const gear = (cx: number, cy: number, r: number, c: number) => {
    g.fillStyle(c, 1).fillCircle(cx, cy, r);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      g.fillCircle(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.28);
    }
    g.fillStyle(C.boardDeep, 1).fillCircle(cx, cy, r * 0.35);
  };
  gear(x - 14, y - 52, 18, C.yellow);
  gear(x + 18, y - 40, 12, 0xc98b5a);
  return { w: 80, h: 34 };
};

const atom: Draw = (g, x, y, p) => {
  pedestal(g, x, y + 10, p);
  g.lineStyle(2, C.cyan, 1).strokeEllipse(x, y - 44, 56, 18);
  g.lineStyle(2, C.pink, 1).strokeEllipse(x, y - 44, 18, 56);
  g.fillStyle(C.yellow, 1).fillCircle(x, y - 44, 7);
  g.fillStyle(C.chalk, 1).fillCircle(x + 28, y - 44, 4).fillCircle(x, y - 72, 4);
  return { w: 74, h: 36 };
};

const crystal: Draw = (g, x, y) => {
  shadow(g, x, y, 100, 44);
  const shard = (dx: number, h: number, w: number, c: number) => {
    g.fillStyle(c, 0.9).fillTriangle(x + dx - w / 2, y, x + dx + w / 2, y, x + dx, y - h);
    g.fillStyle(0xffffff, 0.35).fillTriangle(x + dx - w / 4, y - 4, x + dx, y - 4, x + dx, y - h + 6);
  };
  shard(-26, 52, 24, 0x9b7fd6); shard(22, 60, 26, C.cyan); shard(0, 84, 30, 0xb59af0); shard(-6, 40, 22, C.pink);
  g.fillStyle(0x5c5450, 1).fillEllipse(x, y + 2, 92, 18);
  return { w: 86, h: 26 };
};

const books: Draw = (g, x, y) => {
  shadow(g, x, y, 80, 36);
  const colors = [C.pink, C.cyan, C.yellow, C.green];
  for (let k = 0; k < 4; k++) {
    g.fillStyle(colors[k], 0.9).fillRoundedRect(x - 34 + k * 3, y - 14 - k * 13, 64 - k * 4, 12, 2);
    g.fillStyle(C.paper, 0.8).fillRect(x - 30 + k * 3, y - 11 - k * 13, 56 - k * 4, 3);
  }
  return { w: 64, h: 24 };
};

const battery: Draw = (g, x, y) => {
  shadow(g, x, y, 70, 34);
  g.fillStyle(C.ink, 1).fillRoundedRect(x - 22, y - 66, 44, 72, 8);
  g.fillStyle(C.green, 1).fillRoundedRect(x - 16, y - 40, 32, 40, 4);
  g.fillStyle(C.dim, 1).fillRect(x - 8, y - 74, 16, 10);
  g.fillStyle(C.yellow, 1).fillTriangle(x + 2, y - 60, x - 8, y - 46, x + 4, y - 48);
  return { w: 44, h: 24 };
};

const planet: Draw = (g, x, y, p) => {
  pedestal(g, x, y + 10, p);
  g.fillStyle(0xc98b5a, 1).fillCircle(x, y - 46, 18);
  g.lineStyle(3, C.yellow, 0.9).strokeEllipse(x, y - 46, 58, 16);
  return { w: 74, h: 36 };
};

export const DRAW = {
  table, desk, chest, cabinet, shelf, console: consolePanel, pedestal, bins, globe, crate, plant,
  flowerbed, tree, pond, sundial, seedtrays, hedge, minecart, orepile, beam, labbench, microscope,
  sunlamp, barrel, leafpot, thermometer, clock, gears, atom, crystal, books, battery, planet,
} satisfies Record<string, Draw>;

export type PropKind = keyof typeof DRAW;
