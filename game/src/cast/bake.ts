// Turn a look into textures and animations: each frame is painted onto a canvas at the screen's
// real pixel density (ZOOM) times the size a scene shows it, so the cast stays sharp. There are
// two sizes: 'small' for walking round a room or the map, 'large' for close-ups (the picker's
// stage, the menu, Pip's dialog). Each direction is baked the first time it is played.
import type * as Phaser from 'phaser';
import { ZOOM } from '../theme';
import type { HeroLook, PipLook } from './looks';
import { cheerPose, idlePose, IDLE_FRAMES, walkPose, WALK_FRAMES, type Dir, type Pose } from './motion';
import { HERO_H, HERO_OX, HERO_OY, HERO_W, paintHero, paintPip, PIP_H, PIP_OX, PIP_OY, PIP_W, type PipPose } from './paint';

export type Size = 'small' | 'large';

/** Texture pixels per design unit, over ZOOM: the largest scale each size is shown at. */
export const HERO_RES: Record<Size, number> = { small: 1.15, large: 2.1 };
export const PIP_RES: Record<Size, number> = { small: 1.25, large: 2.4 };
export const PIP_PHASES = 8;

export const heroKey = (id: string, dir: Dir, size: Size) => `hero:${id}:${size}:${dir}`;
export const heroAnim = (id: string, what: 'idle' | 'walk', dir: Dir, size: Size) => `hero:${id}:${size}:${what}-${dir}`;
export const cheerAnim = (id: string, size: Size) => `hero:${id}:${size}:cheer`;
export const pipKey = (id: string, size: Size) => `pip:${id}:${size}`;
export const pipAnim = (id: string, what: 'idle' | 'talk', size: Size) => `pip:${id}:${size}:${what}`;

export const HERO_ORIGIN = { x: HERO_OX / HERO_W, y: HERO_OY / HERO_H };
export const PIP_ORIGIN = { x: PIP_OX / PIP_W, y: PIP_OY / PIP_H };

interface Cell<P> { name: string; pose: P }

/** Paint frames in two rows on one canvas texture and name each one. */
function sheet<P>(scene: Phaser.Scene, key: string, cells: Cell<P>[], w: number, h: number, ox: number, oy: number,
                  k: number, paint: (ctx: CanvasRenderingContext2D, pose: P) => void): void {
  const fw = Math.ceil(w * k), fh = Math.ceil(h * k);
  const cols = Math.ceil(cells.length / 2);
  const tex = scene.textures.createCanvas(key, cols * fw, 2 * fh)!;
  const ctx = tex.getContext();
  cells.forEach((c, i) => {
    const x = (i % cols) * fw, y = Math.floor(i / cols) * fh;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, fw, fh);
    ctx.clip();
    ctx.setTransform(k, 0, 0, k, x + ox * k, y + oy * k);
    paint(ctx, c.pose);
    ctx.restore();
    tex.add(c.name, 0, x, y, fw, fh);
  });
  tex.refresh();
}

function heroCells(dir: Dir): Cell<Pose>[] {
  const cells: Cell<Pose>[] = [];
  for (let i = 0; i < IDLE_FRAMES; i++) cells.push({ name: `i${i}`, pose: idlePose(i) });
  cells.push({ name: 'ib', pose: idlePose(2, IDLE_FRAMES, true) });
  for (let i = 0; i < WALK_FRAMES; i++) cells.push({ name: `w${i}`, pose: walkPose(i) });
  if (dir === 'down') for (let i = 0; i < 2; i++) cells.push({ name: `c${i}`, pose: cheerPose(i) });
  return cells;
}

/** Bake one direction of a student (its idle, walk and, facing you, cheer) if not baked yet. */
export function ensureHero(scene: Phaser.Scene, look: HeroLook, dir: Dir, size: Size): void {
  const key = heroKey(look.id, dir, size);
  if (scene.textures.exists(key)) return;
  sheet(scene, key, heroCells(dir), HERO_W, HERO_H, HERO_OX, HERO_OY, HERO_RES[size] * ZOOM, (ctx, pose) => paintHero(ctx, look, dir, pose));
  const f = (names: string[]) => names.map(frame => ({ key, frame }));
  // breathe, and blink about every two seconds
  scene.anims.create({ key: heroAnim(look.id, 'idle', dir, size), frameRate: 6, repeat: -1,
    frames: f(['i0', 'i1', 'i2', 'i3', 'i0', 'i1', 'i2', 'i3', 'i0', 'i1', 'ib', 'i3']) });
  scene.anims.create({ key: heroAnim(look.id, 'walk', dir, size), frameRate: 14, repeat: -1,
    frames: f(Array.from({ length: WALK_FRAMES }, (_, i) => `w${i}`)) });
  if (dir === 'down') scene.anims.create({ key: cheerAnim(look.id, size), frameRate: 6, repeat: 3, frames: f(['c0', 'c1']) });
}

/** Bake a Pip's frames: a hover loop with a blink, and a two-frame talk. */
export function ensurePip(scene: Phaser.Scene, look: PipLook, size: Size): void {
  const key = pipKey(look.id, size);
  if (scene.textures.exists(key)) return;
  const cells: Cell<PipPose>[] = [];
  for (let i = 0; i < PIP_PHASES; i++) cells.push({ name: `f${i}`, pose: { phase: i / PIP_PHASES, blink: false, talk: false } });
  cells.push({ name: 'b', pose: { phase: 4 / PIP_PHASES, blink: true, talk: false } });
  cells.push({ name: 't0', pose: { phase: 0, blink: false, talk: true } });
  cells.push({ name: 't1', pose: { phase: 0.25, blink: false, talk: true } });
  sheet(scene, key, cells, PIP_W, PIP_H, PIP_OX, PIP_OY, PIP_RES[size] * ZOOM, (ctx, pose) => paintPip(ctx, look, pose));
  const loop = Array.from({ length: PIP_PHASES }, (_, i) => `f${i}`);
  scene.anims.create({ key: pipAnim(look.id, 'idle', size), frameRate: 10, repeat: -1,
    frames: [...loop, ...loop.slice(0, 4), 'b', ...loop.slice(5)].map(frame => ({ key, frame })) });
  scene.anims.create({ key: pipAnim(look.id, 'talk', size), frameRate: 7, repeat: -1, frames: ['t0', 't1'].map(frame => ({ key, frame })) });
}

/** Drop every baked texture and animation of the looks not in keep (after the picker closes). */
export function forgetLooks(scene: Phaser.Scene, keep: { hero: string; pip: string }): void {
  const stale = (key: string) =>
    (key.startsWith('hero:') && !key.startsWith(`hero:${keep.hero}:`)) || (key.startsWith('pip:') && !key.startsWith(`pip:${keep.pip}:`));
  for (const { key } of scene.anims.toJSON().anims) if (stale(key)) scene.anims.remove(key);
  for (const key of scene.textures.getTextureKeys()) if (stale(key)) scene.textures.remove(key);
}
