// The chalkboard: slate board, chalk-white lines, and four coloured chalks that each mean one
// thing everywhere. Yellow = what you can act on now. Green = right / done. Pink = wrong /
// danger. Cyan = the lecture itself (evidence, replays, the companion's teaching).
// Things the player handles are made of a material that says what they are: wooden planks
// and train cars for steps in order, paper notes for definitions and statements, stones for
// dates, slate tiles for everything else. Every shape is drawn here, so scenes stay small.
import * as Phaser from 'phaser';
import { clipBusy } from './clip';

export const W = 1280;
export const H = 720;

/** Device pixels drawn per game pixel. The game is laid out on a 1280 x 720 board, but the
 * canvas is made as large as the screen can show it (screen size x pixel density, capped at 3x),
 * and every camera zooms to fit, so nothing is drawn small and then stretched. */
export const ZOOM = (() => {
  if (typeof window === 'undefined') return 1;
  const fit = Math.min(window.screen.width / W, window.screen.height / H) * (window.devicePixelRatio || 1);
  return Math.min(3, Math.max(1, Math.round(fit * 4) / 4));
})();

/** Point a scene's camera at the whole board at the HD zoom. Call first in every create(). */
export function hdCamera(scene: Phaser.Scene): void {
  scene.cameras.main.setZoom(ZOOM).centerOn(W / 2, H / 2);
}

export const C = {
  board: 0x1f2b2a,
  boardDeep: 0x18211f,
  panel: 0x26332f,
  panelHi: 0x2e3d38,
  chalk: 0xe8ece2,
  dim: 0x8fa39b,
  faint: 0x3d4d48,
  yellow: 0xf2d16b,
  green: 0x9ad37a,
  pink: 0xf29bb2,
  cyan: 0x7fd3e0,
  wood: 0x8a6142,
  woodDark: 0x5e412c,
  woodLight: 0xa77b55,
  paper: 0xefe6cc,
  ink: 0x26302d,
  stone: 0x5f6d68,
  stoneLight: 0x7b8a84,
  shadow: 0x0b100f,
} as const;

export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export const HAND = '"Segoe Print", "Bradley Hand", "Comic Neue", cursive';
export const BODY = '"Segoe UI", system-ui, -apple-system, sans-serif';

export function text(scene: Phaser.Scene, x: number, y: number, s: string, size = 20,
                     color: number = C.chalk,
                     opts: { width?: number; hand?: boolean; align?: string; bold?: boolean } = {}) {
  return scene.add.text(x, y, s, {
    fontFamily: opts.hand ? HAND : BODY,
    fontSize: `${size}px`,
    fontStyle: opts.bold ? '600' : 'normal',
    color: hex(color),
    align: opts.align ?? 'left',
    wordWrap: opts.width ? { width: opts.width, useAdvancedWrap: true } : undefined,
    lineSpacing: 4,
    resolution: ZOOM,   // text is drawn at the canvas's real pixel density, not 1x and stretched
  });
}

/** Shrink a text until it fits a height. */
export function fit(t: Phaser.GameObjects.Text, maxH: number, min = 11): Phaser.GameObjects.Text {
  let s = parseInt(String(t.style.fontSize), 10);
  while (t.height > maxH && s > min) { s -= 1; t.setFontSize(s); }
  return t;
}

function seeded(seed: number) {
  let s = Math.max(1, Math.floor(Math.abs(seed)) % 2147483646);
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

/** A chalk line that wobbles a little, so shapes look drawn by hand. Seeded: no flicker. */
export function chalkLine(g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number,
                          color: number = C.chalk, width = 3, seed = 1, alpha = 0.9): void {
  const r = seeded(seed);
  const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 24));
  g.lineStyle(width, color, alpha);
  g.beginPath();
  g.moveTo(x1, y1);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const j = i === n ? 0 : 1.6;
    g.lineTo(x1 + (x2 - x1) * t + (r() - 0.5) * j, y1 + (y2 - y1) * t + (r() - 0.5) * j);
  }
  g.strokePath();
}

export function chalkRect(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number,
                          color: number = C.chalk, width = 3, seed = 1): void {
  chalkLine(g, x, y, x + w, y, color, width, seed);
  chalkLine(g, x + w, y, x + w, y + h, color, width, seed + 1);
  chalkLine(g, x + w, y + h, x, y + h, color, width, seed + 2);
  chalkLine(g, x, y + h, x, y, color, width, seed + 3);
}

/** The board itself: deep edge, faint smudges, a wooden ledge with chalk on it. Drawn once into
 * a texture that every scene shows as an image (a Graphics would be re-drawn every frame). */
export function board(scene: Phaser.Scene): void {
  if (!scene.textures.exists('board')) {
    const g = scene.make.graphics({}, false);
    drawBoard(g, ZOOM);
    g.generateTexture('board', Math.round(W * ZOOM), Math.round(H * ZOOM));
    g.destroy();
  }
  scene.add.image(0, 0, 'board').setOrigin(0).setScale(1 / ZOOM);
}

/** The board drawn k times larger, so its texture has as many pixels as the screen shows. */
function drawBoard(g: Phaser.GameObjects.Graphics, k: number): void {
  g.fillStyle(C.boardDeep, 1).fillRect(0, 0, W * k, H * k);
  g.fillStyle(C.board, 1).fillRect(14 * k, 14 * k, (W - 28) * k, (H - 28) * k);
  const r = seeded(7);
  for (let i = 0; i < 26; i++) {
    g.fillStyle(0xffffff, 0.006 + r() * 0.012);
    g.fillEllipse(r() * W * k, r() * H * k, (120 + r() * 320) * k, (30 + r() * 90) * k);
  }
  g.fillStyle(C.woodDark, 1).fillRect(0, (H - 14) * k, W * k, 14 * k);
  g.fillStyle(C.wood, 1).fillRect(0, (H - 14) * k, W * k, 4 * k);
  g.fillStyle(C.chalk, 0.85).fillRoundedRect((W - 330) * k, (H - 19) * k, 46 * k, 7 * k, 3 * k);
  g.fillStyle(C.yellow, 0.85).fillRoundedRect((W - 270) * k, (H - 19) * k, 30 * k, 7 * k, 3 * k);
}

// ---- panels, bubbles, small drawings -----------------------------------------------------

/** A raised slate panel with a soft shadow, centred on (x, y) in the graphics' space. */
export function drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number,
                          opts: { stroke?: number; fill?: number; radius?: number; alpha?: number } = {}): void {
  const r = opts.radius ?? 18;
  g.fillStyle(C.shadow, 0.45).fillRoundedRect(x - w / 2 + 2, y - h / 2 + 8, w, h, r);
  g.fillStyle(opts.fill ?? C.boardDeep, opts.alpha ?? 0.98).fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
  g.fillStyle(0xffffff, 0.035).fillRoundedRect(x - w / 2 + 3, y - h / 2 + 3, w - 6, Math.min(40, h / 3),
    { tl: r - 3, tr: r - 3, bl: 0, br: 0 });
  if (opts.stroke !== undefined) g.lineStyle(2.5, opts.stroke, 0.9).strokeRoundedRect(x - w / 2, y - h / 2, w, h, r);
}

/** A speech bubble (top-left at x, y) with a tail pointing at the speaker. */
export function drawBubble(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number,
                           tail: { side: 'left' | 'bottom'; at: number }, color: number, fill: number = C.panel): void {
  const r = 22;
  g.fillStyle(C.shadow, 0.4).fillRoundedRect(x + 2, y + 7, w, h, r);
  g.fillStyle(fill, 1).fillRoundedRect(x, y, w, h, r);
  g.lineStyle(3, color, 0.95).strokeRoundedRect(x, y, w, h, r);
  g.fillStyle(fill, 1);
  g.lineStyle(3, color, 0.95);
  g.beginPath();
  if (tail.side === 'left') {
    const ty = y + tail.at;
    g.moveTo(x + 1.5, ty - 14); g.lineTo(x - 26, ty + 10); g.lineTo(x + 1.5, ty + 14);
  } else {
    const tx = x + tail.at;
    g.moveTo(tx - 16, y + h - 1.5); g.lineTo(tx - 6, y + h + 26); g.lineTo(tx + 16, y + h - 1.5);
  }
  g.fillPath();
  g.strokePath();
  // Cover the bubble's outline where the tail joins it.
  g.fillStyle(fill, 1);
  if (tail.side === 'left') g.fillRect(x, y + tail.at - 12, 4, 24);
  else g.fillRect(x + tail.at - 14, y + h - 4, 28, 4);
}

export type IconKind = 'check' | 'cross' | 'heart' | 'bolt' | 'bulb' | 'play' | 'up' | 'down' | 'star';

/** Small line icons, drawn so they match the chalk. */
export function drawIcon(g: Phaser.GameObjects.Graphics, kind: IconKind, x: number, y: number, s: number,
                         color: number, filled = true): void {
  g.lineStyle(Math.max(2, s / 7), color, 1);
  g.fillStyle(color, 1);
  const path = (pts: [number, number][], close = false) => {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(x + px * s, y + py * s) : g.moveTo(x + px * s, y + py * s)));
    if (close) g.closePath();
  };
  switch (kind) {
    case 'check': path([[-0.42, 0.02], [-0.12, 0.32], [0.45, -0.32]]); g.strokePath(); break;
    case 'cross': path([[-0.32, -0.32], [0.32, 0.32]]); g.strokePath(); path([[0.32, -0.32], [-0.32, 0.32]]); g.strokePath(); break;
    case 'up': path([[-0.4, 0.22], [0, -0.26], [0.4, 0.22]], true); if (filled) g.fillPath(); else g.strokePath(); break;
    case 'down': path([[-0.4, -0.22], [0, 0.26], [0.4, -0.22]], true); if (filled) g.fillPath(); else g.strokePath(); break;
    case 'play': path([[-0.25, -0.35], [0.38, 0], [-0.25, 0.35]], true); g.fillPath(); break;
    case 'bolt': path([[0.1, -0.5], [-0.3, 0.06], [0, 0.06], [-0.1, 0.5], [0.3, -0.08], [0, -0.08]], true); g.fillPath(); break;
    case 'heart':
      path([[0, 0.42], [-0.45, -0.02], [-0.42, -0.3], [-0.22, -0.42], [0, -0.26], [0.22, -0.42], [0.42, -0.3], [0.45, -0.02]], true);
      if (filled) g.fillPath(); else g.strokePath();
      break;
    case 'star': {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 0.22 : 0.5;
        pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      path(pts, true);
      if (filled) g.fillPath(); else g.strokePath();
      break;
    }
    case 'bulb':
      g.strokeCircle(x, y - 0.08 * s, 0.3 * s);
      g.lineBetween(x - 0.14 * s, y + 0.32 * s, x + 0.14 * s, y + 0.32 * s);
      g.lineBetween(x - 0.1 * s, y + 0.44 * s, x + 0.1 * s, y + 0.44 * s);
      break;
  }
}

/** A row of drawn stars, centred on (x, y): `got` filled out of `of`. */
export function starRow(scene: Phaser.Scene, x: number, y: number, got: number, of = 3, size = 22): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  for (let i = 0; i < of; i++) {
    drawIcon(g, 'star', x + (i - (of - 1) / 2) * size * 1.05, y, size, i < got ? C.yellow : C.faint, i < got);
  }
  return g;
}

// ---- buttons -----------------------------------------------------------------------------

export interface Button extends Phaser.GameObjects.Container {
  setEnabled(on: boolean): Button;
  setLabel(s: string): Button;
}

/** Number keys, in order, for lists the player can pick from with 1, 2, 3… */
export const NUM_KEYS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN'] as const;

/** Bind a key to a handler for as long as `owner` lives (so a destroyed button's key goes too).
 * While the lecture replay is open, or just closed, the game ignores keys. */
export function bindKey(scene: Phaser.Scene, key: string, owner: Phaser.GameObjects.GameObject, fn: () => void): void {
  const ev = `keydown-${key}`;
  const handler = () => { if (owner.active && !clipBusy()) fn(); };
  scene.input.keyboard?.on(ev, handler);
  owner.once('destroy', () => scene.input.keyboard?.off(ev, handler));
}

export const KEY_NAME: Record<string, string> = { ENTER: 'Enter', ESC: 'Esc', SPACE: 'Space', LEFT: '←', RIGHT: '→', UP: '↑', DOWN: '↓' };

/** A pill button. `primary` fills it with its colour. Pass `key` (e.g. 'ENTER') to also
 * trigger it from the keyboard; the key is shown on the button. A disabled button still answers
 * a click or its key: it shakes, and `whyDisabled` (if given) says what is missing. */
export function button(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void,
                       opts: { color?: number; width?: number; size?: number; key?: string; primary?: boolean; icon?: IconKind; whyDisabled?: () => string | null } = {}): Button {
  const color = opts.color ?? C.yellow;
  const size = opts.size ?? 18;
  const primary = opts.primary ?? false;
  const h = size + 24;
  const t = text(scene, 0, 0, label, size, color, { bold: true }).setOrigin(0.5);
  const keyLabel = opts.key ? (KEY_NAME[opts.key] ?? opts.key) : '';
  const k = keyLabel ? text(scene, 0, 0, keyLabel, 12, color, { bold: true }).setOrigin(0.5) : null;
  const iconW = opts.icon ? size + 8 : 0;
  const keyW = k ? k.width + 14 : 0;
  const inner = iconW + t.width + (k ? keyW + 10 : 0);
  const w = opts.width ?? Math.max(110, inner + 44);
  const left = -inner / 2;
  t.setX(left + iconW + t.width / 2);
  if (k) k.setX(left + iconW + t.width + 10 + keyW / 2);
  const g = scene.add.graphics();
  const ig = scene.add.graphics();
  const hit = scene.add.rectangle(0, 0, w, h, 0x000000, 0.001);
  let enabled = true;
  let hover = false;
  const draw = () => {
    const filled = primary && enabled;
    const c = enabled ? (hover && !primary ? C.chalk : color) : C.faint;
    const fg = filled ? C.boardDeep : c;
    g.clear();
    g.fillStyle(C.shadow, enabled ? 0.45 : 0.2).fillRoundedRect(-w / 2 + 1, -h / 2 + 4, w, h, h / 2);
    if (filled) {
      g.fillStyle(hover ? C.chalk : color, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
      g.fillStyle(0xffffff, 0.18).fillRoundedRect(-w / 2 + 4, -h / 2 + 3, w - 8, h / 2 - 3,
        { tl: h / 2 - 4, tr: h / 2 - 4, bl: 0, br: 0 });
    } else {
      g.fillStyle(C.boardDeep, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
      g.fillStyle(c, hover ? 0.16 : 0.07).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
      g.lineStyle(2, c, enabled ? 0.95 : 0.6).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    }
    if (k) {
      g.fillStyle(fg, 0.15).fillRoundedRect(k.x - keyW / 2, -10, keyW, 20, 6);
      k.setColor(hex(fg));
    }
    ig.clear();
    if (opts.icon) drawIcon(ig, opts.icon, left + iconW / 2 - 2, 0, size, fg);
    t.setColor(hex(fg));
  };
  draw();
  const box = scene.add.container(x, y, [g, ig, t, ...(k ? [k] : []), hit]) as Button;
  hit.setInteractive({ useHandCursor: true });
  hit.on('pointerover', () => { hover = true; draw(); });
  hit.on('pointerout', () => { hover = false; box.setScale(1); draw(); });
  hit.on('pointerdown', () => enabled && box.setScale(0.97));
  let shaking = false;   // one shake at a time, so repeated presses cannot walk the button sideways
  const refuse = () => {
    if (shaking) return;
    shaking = true;
    scene.time.delayedCall(450, () => { shaking = false; });
    shake(scene, box);
    const why = opts.whyDisabled?.();
    if (why) toast(scene, Math.min(Math.max(box.x, 200), W - 200), box.y - 44, why, C.chalk);   // kept on the board
  };
  hit.on('pointerup', () => { box.setScale(1); if (enabled) onClick(); else refuse(); });
  if (opts.key) bindKey(scene, opts.key, box, () => { if (!box.visible) return; if (enabled) onClick(); else refuse(); });
  box.setEnabled = (on: boolean) => { enabled = on; draw(); return box; };
  box.setLabel = (s: string) => { t.setText(s); return box; };
  box.setSize(w, h);
  return box;
}

/** Lay buttons out in a row from a right edge (given right to left) or a left edge. */
export function rowRight(buttons: Button[], right: number, gap = 12): void {
  for (const b of buttons) { b.setX(right - b.width / 2); right -= b.width + gap; }
}
export function rowLeft(buttons: Button[], left: number, gap = 12): void {
  for (const b of buttons) { b.setX(left + b.width / 2); left += b.width + gap; }
}

/** A big answer tile: an icon disc, a label (and an optional smaller line), and its key. */
export function answerTile(scene: Phaser.Scene, x: number, y: number, w: number, h: number,
                           opts: { label: string; sub?: string; icon: IconKind; color: number; keys: string[] },
                           onPick: () => void): Phaser.GameObjects.Container {
  const { color, icon } = opts;
  const g = scene.add.graphics();
  const disc = Math.min(22, h / 3.2);
  const keyLabel = KEY_NAME[opts.keys[0]] ?? opts.keys[0];
  const k = text(scene, w / 2 - 22, 0, keyLabel, 14, color, { bold: true }).setOrigin(1, 0.5);
  const kw = k.width + 14;
  const draw = (hover: boolean) => {
    g.clear();
    g.fillStyle(C.shadow, 0.45).fillRoundedRect(-w / 2 + 2, -h / 2 + 6, w, h, 18);
    g.fillStyle(C.panel, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 18);
    g.fillStyle(color, hover ? 0.22 : 0.08).fillRoundedRect(-w / 2, -h / 2, w, h, 18);
    g.lineStyle(hover ? 3 : 2, color, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 18);
    g.fillStyle(color, 1).fillCircle(-w / 2 + 18 + disc, 0, disc);
    drawIcon(g, icon, -w / 2 + 18 + disc, 0, disc * 1.25, C.boardDeep);
    g.fillStyle(color, 0.16).fillRoundedRect(w / 2 - 15 - kw, -12, kw, 24, 7);
  };
  draw(false);
  const lx = -w / 2 + 36 + disc * 2;
  const label = text(scene, lx, opts.sub ? -12 : 0, opts.label, Math.round(Math.min(24, h / 3.2)), color, { bold: true }).setOrigin(0, 0.5);
  const parts: Phaser.GameObjects.GameObject[] = [g, label, k];
  if (opts.sub) parts.push(text(scene, lx, 14, opts.sub, 14, C.dim).setOrigin(0, 0.5));
  const hit = scene.add.rectangle(0, 0, w, h, 0, 0.001).setInteractive({ useHandCursor: true });
  hit.on('pointerover', () => draw(true));
  hit.on('pointerout', () => draw(false));
  hit.on('pointerup', onPick);
  const box = scene.add.container(x, y, [...parts, hit]);
  for (const key of opts.keys) bindKey(scene, key, box, () => { if (box.visible && (box.parentContainer?.visible ?? true)) onPick(); });
  return box;
}

// ---- cards -------------------------------------------------------------------------------

export type CardStyle = 'slate' | 'paper' | 'wood' | 'stone' | 'door';
export type CardState = 'idle' | 'selected' | 'right' | 'wrong' | 'locked';

export interface Card extends Phaser.GameObjects.Container {
  hit: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  mark(state: CardState): Card;
  cardW: number;
  cardH: number;
}

export const STATE_COLOR: Record<CardState, number> = { idle: C.chalk, selected: C.yellow, right: C.green, wrong: C.pink, locked: C.green };

function stonePoints(w: number, h: number, seed: number, dx = 0, dy = 0): Phaser.Math.Vector2[] {
  const r = seeded(seed * 31 + 5);
  const pts: Phaser.Math.Vector2[] = [];
  // a few gentle bumps round an oval, so stones look worn rather than cut
  const b1 = r() * Math.PI * 2, b2 = r() * Math.PI * 2;
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const k = 0.95 + 0.03 * Math.sin(a * 3 + b1) + 0.02 * Math.sin(a * 5 + b2);
    pts.push(new Phaser.Math.Vector2(dx + Math.cos(a) * (w / 2) * k, dy + Math.sin(a) * (h / 2) * k));
  }
  return pts;
}

function drawBody(g: Phaser.GameObjects.Graphics, style: CardStyle, w: number, h: number, seed: number): void {
  const x = -w / 2, y = -h / 2;
  if (style === 'stone') {
    g.fillStyle(C.shadow, 0.45).fillPoints(stonePoints(w, h, seed, 2, 6), true);
    g.fillStyle(C.stone, 1).fillPoints(stonePoints(w, h, seed), true);
    g.fillStyle(0xffffff, 0.09).fillEllipse(-w * 0.12, -h * 0.2, w * 0.6, h * 0.34);
    return;
  }
  if (style === 'door') {
    const top = { tl: 22, tr: 22, bl: 4, br: 4 };
    g.fillStyle(C.shadow, 0.45).fillRoundedRect(x + 2, y + 5, w, h, top);
    g.fillStyle(C.woodDark, 1).fillRoundedRect(x, y, w, h, top);
    g.fillStyle(C.wood, 1).fillRoundedRect(x + 6, y + 6, w - 12, h - 10, { tl: 17, tr: 17, bl: 2, br: 2 });
    g.lineStyle(1.5, C.woodDark, 0.6);
    for (let i = 1; i < 4; i++) g.lineBetween(x + 6 + ((w - 12) * i) / 4, y + 10, x + 6 + ((w - 12) * i) / 4, y + h - 6);
    g.fillStyle(C.yellow, 1).fillCircle(x + w - 22, 0, 5);          // the handle
    g.fillStyle(C.boardDeep, 1).fillCircle(x + w - 22, 12, 3).fillRect(x + w - 23.5, 12, 3, 8);   // keyhole
    return;
  }
  const r = style === 'wood' ? 6 : style === 'paper' ? 4 : 12;
  g.fillStyle(C.shadow, 0.45).fillRoundedRect(x + 2, y + 5, w, h, r);
  if (style === 'wood') {
    g.fillStyle(C.wood, 1).fillRoundedRect(x, y, w, h, r);
    g.fillStyle(C.woodLight, 0.35).fillRoundedRect(x + 3, y + 3, w - 6, 6, 3);
    const rr = seeded(seed + 17);
    for (let i = 0; i < 4; i++) {
      const gy = y + 14 + (i + 0.5) * ((h - 22) / 4) + (rr() - 0.5) * 4;
      chalkLine(g, x + 12, gy, x + w - 12, gy + (rr() - 0.5) * 6, C.woodDark, 1.5, seed * 7 + i, 0.5);
    }
    g.fillStyle(C.woodDark, 1).fillCircle(x + 9, y + 9, 2.4).fillCircle(x + w - 9, y + 9, 2.4)
      .fillCircle(x + 9, y + h - 9, 2.4).fillCircle(x + w - 9, y + h - 9, 2.4);
  } else if (style === 'paper') {
    g.fillStyle(C.paper, 1).fillRoundedRect(x, y, w, h, r);
    g.fillStyle(0x000000, 0.05).fillRect(x, y + h - 6, w, 6);
    g.fillStyle(C.yellow, 0.45).fillRect(-22, y - 7, 44, 15);   // a strip of tape
  } else {
    g.fillStyle(C.panel, 1).fillRoundedRect(x, y, w, h, r);
    g.fillStyle(0xffffff, 0.04).fillRoundedRect(x + 3, y + 3, w - 6, h * 0.4, { tl: r - 2, tr: r - 2, bl: 0, br: 0 });
  }
}

function drawOutline(g: Phaser.GameObjects.Graphics, style: CardStyle, w: number, h: number, seed: number,
                     color: number, width: number, alpha: number): void {
  g.lineStyle(width, color, alpha);
  if (style === 'stone') g.strokePoints(stonePoints(w, h, seed), true);
  else if (style === 'door') g.strokeRoundedRect(-w / 2, -h / 2, w, h, { tl: 22, tr: 22, bl: 4, br: 4 });
  else g.strokeRoundedRect(-w / 2, -h / 2, w, h, style === 'wood' ? 6 : style === 'paper' ? 4 : 12);
}

/** A card the player handles. Its style says what kind of thing it is (see the file note). */
export function card(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string,
                     opts: { size?: number; seed?: number; style?: CardStyle; bold?: boolean } = {}): Card {
  const style = opts.style ?? 'slate';
  const seed = opts.seed ?? label.length;
  const g = scene.add.graphics();
  const ring = scene.add.graphics();
  const pad = style === 'stone' ? w * 0.17 : style === 'door' ? 36 : 16;
  const t = text(scene, 0, 0, label, opts.size ?? 17, style === 'paper' ? C.ink : C.chalk,
    { width: w - pad * 2, align: 'center', bold: opts.bold ?? style !== 'paper' }).setOrigin(0.5);
  if (style === 'wood' || style === 'door') t.setStroke(hex(C.woodDark), 3);
  fit(t, h - (style === 'stone' ? h * 0.32 : 14));
  const hit = scene.add.rectangle(0, 0, w, h, 0x000000, 0.001);
  const c = scene.add.container(x, y, [g, ring, t, hit]) as Card;
  drawBody(g, style, w, h, seed);
  c.mark = (state) => {
    ring.clear();
    const col = STATE_COLOR[state];
    if (state === 'idle') {
      if (style === 'slate') drawOutline(ring, style, w, h, seed, C.chalk, 1.5, 0.35);
    } else {
      drawOutline(ring, style, w + 10, h + 10, seed, col, 6, 0.22);
      drawOutline(ring, style, w, h, seed, col, 3, 1);
      if (state !== 'selected') {
        const bx = w / 2 - 6, by = -h / 2 + 6;
        ring.fillStyle(col, 1).fillCircle(bx, by, 11);
        drawIcon(ring, state === 'wrong' ? 'cross' : 'check', bx, by, state === 'wrong' ? 13 : 15, C.boardDeep);
      }
    }
    return c;
  };
  c.mark('idle');
  hit.setInteractive({ useHandCursor: true });
  c.hit = hit;
  c.label = t;
  c.cardW = w;
  c.cardH = h;
  c.setSize(w, h);
  return c;
}

/** Brief floating text, e.g. "+1 hint". */
export function toast(scene: Phaser.Scene, x: number, y: number, s: string, color: number = C.green): void {
  const t = text(scene, x, y, s, 22, color, { hand: true }).setOrigin(0.5).setDepth(50).setStroke(hex(C.boardDeep), 5);
  scene.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
}

export function shake(scene: Phaser.Scene, target: Phaser.GameObjects.Container): void {
  const x = target.x;
  scene.tweens.add({ targets: target, x: x + 8, duration: 50, yoyo: true, repeat: 3, onComplete: () => target.setX(x) });
}

export const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A dashed outline for an empty place: a rounded box, or an oval for stones. */
export function dashedOutline(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number,
                              color: number = C.faint, oval = false): void {
  g.lineStyle(2, color, 0.9);
  const pts: [number, number][] = [];
  if (oval) {
    for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; pts.push([x + Math.cos(a) * w / 2, y + Math.sin(a) * h / 2]); }
  } else {
    const l = x - w / 2, t = y - h / 2;
    pts.push([l, t], [l + w, t], [l + w, t + h], [l, t + h], [l, t]);
  }
  // walk the outline, drawing 10 px on, 7 px off
  let on = true, left = 10;
  for (let i = 1; i < pts.length; i++) {
    let [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    let seg = Math.hypot(bx - ax, by - ay);
    while (seg > 0) {
      const step = Math.min(seg, left);
      const nx = ax + ((bx - ax) * step) / seg, ny = ay + ((by - ay) * step) / seg;
      if (on) g.lineBetween(ax, ay, nx, ny);
      ax = nx; ay = ny; seg -= step; left -= step;
      if (left <= 0) { on = !on; left = on ? 10 : 7; }
    }
  }
}
