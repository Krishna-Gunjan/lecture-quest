// The painter: draws one frame of a student or a Pip onto a 2D canvas, in design units with the
// origin at the student's feet (Pip: at its centre). bake.ts scales the canvas up to the screen's
// real pixels first, so curves stay smooth at any size. Shapes get a dark outline and a soft shade
// on the side away from the light (top left), so the cast reads clearly against every room.
import { C } from '../theme';
import type { HeroLook, PipLook } from './looks';
import type { Dir, Pose } from './motion';

type Ctx = CanvasRenderingContext2D;

const OUT = '#141c1a';
const LW = 1.8;
const TAU = Math.PI * 2;

/** A colour as CSS, optionally see-through. */
export function css(n: number, a = 1): string {
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Mix a colour toward white (t > 0) or black (t < 0). */
export function tint(n: number, t: number): number {
  const to = t > 0 ? 255 : 0, k = Math.abs(t);
  const ch = (v: number) => Math.round(v + (to - v) * k);
  return (ch((n >> 16) & 255) << 16) | (ch((n >> 8) & 255) << 8) | ch(n & 255);
}

// ---- drawing helpers ------------------------------------------------------------------------

/** Fill a path, shade it from the lower right, and outline it. */
function shape(ctx: Ctx, path: () => void, fill: number, opts: { shade?: number; lw?: number; line?: string } = {}): void {
  path();
  ctx.fillStyle = css(fill);
  ctx.fill();
  const shade = opts.shade ?? 0.18;
  if (shade > 0) {
    ctx.save();
    path();
    ctx.clip();
    const b = box;
    ctx.fillStyle = `rgba(10,16,14,${shade})`;
    ctx.beginPath();
    ctx.ellipse(b.x + b.w * 0.85, b.y + b.h * 0.95, b.w * 0.75, b.h * 0.7, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  if (opts.lw === 0) return;
  path();
  ctx.lineWidth = opts.lw ?? LW;
  ctx.strokeStyle = opts.line ?? OUT;
  ctx.stroke();
}

// The shade needs the shape's extent: each path helper records its box here as it builds.
let box = { x: 0, y: 0, w: 1, h: 1 };
function setBox(x: number, y: number, w: number, h: number): void { box = { x, y, w, h }; }

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  setBox(x - rx, y - ry, rx * 2, ry * 2);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
}

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  setBox(x, y, w, h);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Move to the first point and draw lines through the rest (no beginPath). */
function trace(ctx: Ctx, pts: number[][]): void {
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

function poly(ctx: Ctx, pts: number[][], close = true): void {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  setBox(Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs) || 1, Math.max(...ys) - Math.min(...ys) || 1);
  ctx.beginPath();
  trace(ctx, pts);
  if (close) ctx.closePath();
}

/** A limb: a thick round-ended line through the points, with an outline. */
function limb(ctx: Ctx, pts: number[][], width: number, color: number): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [w, c] of [[width + LW * 2, OUT], [width, css(color)]] as const) {
    ctx.beginPath();
    trace(ctx, pts);
    ctx.lineWidth = w;
    ctx.strokeStyle = c;
    ctx.stroke();
  }
}

function line(ctx: Ctx, pts: number[][], width: number, color: string): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  trace(ctx, pts);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function dot(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

/** A shape made of overlapping circles with one outline round the whole (curly hair, clouds). */
function cloud(ctx: Ctx, circles: number[][], fill: number): void {
  for (const pass of [0, 1]) {
    for (const [x, y, r] of circles) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      if (pass === 0) { ctx.lineWidth = LW * 2; ctx.strokeStyle = OUT; ctx.stroke(); }
      else { ctx.fillStyle = css(fill); ctx.fill(); }
    }
  }
}

// ---- the student ----------------------------------------------------------------------------

/** Frame size in design units, and where the feet sit in it. */
export const HERO_W = 72, HERO_H = 100, HERO_OX = 36, HERO_OY = 94;

const HIP = -21, SHOULDER = -40, HEAD = -59, HRX = 16.5, HRY = 15.5;

interface Body {
  by: number;          // whole body raise
  hy: number;          // head centre y
  look: HeroLook;
  pose: Pose;
}

export function paintHero(ctx: Ctx, look: HeroLook, dir: Dir, pose: Pose): void {
  const by = pose.bob - pose.breath * 0.35;
  const b: Body = { by, hy: HEAD + by - pose.breath * 0.4, look, pose };
  if (dir === 'down') front(ctx, b);
  else if (dir === 'up') back(ctx, b);
  else side(ctx, b);
}

const legWidth = (l: HeroLook) => (l.topStyle === 'overalls' ? 8 : 7.4);

// Front: the student faces you.
function front(ctx: Ctx, b: Body): void {
  const { look, pose, by } = b;
  if (look.hairStyle === 'long') longHairBack(ctx, b, 'front');
  if (look.gear === 'backpack') { shape(ctx, () => rrect(ctx, -15, SHOULDER + by + 1, 30, 18, 6), tint(look.accent, -0.25)); }

  // legs: the lifted foot rises, the forward one sits a little lower (nearer to you)
  const legs = [0, 1].map(i => {
    const x = i ? 5 : -5;
    const fwd = (i ? -pose.swing : pose.swing) * 1.2;
    return { x, ay: -4 - pose.lift[i] * 4 + fwd };
  }).sort((p, q) => p.ay - q.ay);
  for (const l of legs) {
    limb(ctx, [[l.x, HIP + by], [l.x * 1.06, l.ay]], legWidth(look), look.bottom);
    shape(ctx, () => ellipse(ctx, l.x * 1.1, l.ay + 2.4, 5.2, 3.4), look.shoes, { shade: 0.25 });
  }

  torsoFront(ctx, b);
  arms(ctx, b, 'front');
  neckAndHead(ctx, b, 'front');
}

// Back: walking away from you.
function back(ctx: Ctx, b: Body): void {
  const { look, pose, by } = b;
  arms(ctx, b, 'back');
  for (const i of [0, 1]) {
    const x = i ? 5 : -5;
    const ay = -4 - pose.lift[i] * 4 - (i ? -pose.swing : pose.swing) * 1.2;
    limb(ctx, [[x, HIP + by], [x * 1.06, ay]], legWidth(look), look.bottom);
    shape(ctx, () => ellipse(ctx, x * 1.1, ay + 1.6, 5, 3.2), look.shoes, { shade: 0.25 });
  }
  torsoBack(ctx, b);
  neckAndHead(ctx, b, 'back');
}

// Side: facing right (left is the same frame mirrored).
function side(ctx: Ctx, b: Body): void {
  const { look, pose, by } = b;
  const walking = pose.swing !== 0 || pose.lift[0] + pose.lift[1] > 0;
  const lean = walking ? 1.2 : 0;

  armSide(ctx, b, 1, lean);                                         // far arm, behind
  legSide(ctx, b, 1);                                               // far leg
  if (look.gear === 'backpack') {
    shape(ctx, () => rrect(ctx, -15 + lean, SHOULDER + by + 1, 10, 19, 4), look.accent);
    line(ctx, [[-13 + lean, SHOULDER + by + 6], [-7 + lean, SHOULDER + by + 6]], 1.2, css(tint(look.accent, -0.4)));
  }
  if (look.gear === 'scarf') scarfTail(ctx, b, lean);
  legSide(ctx, b, 0);                                               // near leg
  torsoSide(ctx, b, lean);
  armSide(ctx, b, 0, lean);                                         // near arm, in front
  headSide(ctx, b, lean);
}

function legSide(ctx: Ctx, b: Body, i: 0 | 1): void {
  const { look, pose, by } = b;
  const th = (i ? -pose.swing : pose.swing) * 0.5;                  // thigh angle from straight down
  const sh = th - pose.lift[i] * 0.9;                               // the knee bends as the foot swings through
  const hip = [0, HIP + by];
  const knee = [hip[0] + Math.sin(th) * 9, hip[1] + Math.cos(th) * 9];
  const ankle = [knee[0] + Math.sin(sh) * 8.5, knee[1] + Math.cos(sh) * 8.5];
  const col = i ? tint(look.bottom, -0.18) : look.bottom;
  limb(ctx, [hip, knee, ankle], legWidth(look), col);
  shape(ctx, () => ellipse(ctx, ankle[0] + 2.4, ankle[1] + 1.8, 5.4, 3.1, sh * 0.4), i ? tint(look.shoes, -0.15) : look.shoes, { shade: 0.25 });
}

function armSide(ctx: Ctx, b: Body, i: 0 | 1, lean: number): void {
  const { look, pose, by } = b;
  const top = sleeve(look);
  const sx = lean, sy = SHOULDER + 2.5 + by;
  if (pose.arms !== 'side') {
    const hand = [sx + 6, sy - 14 - (i ? 0 : 3)];
    limb(ctx, [[sx, sy], hand], 5.6, i ? tint(top, -0.18) : top);
    shape(ctx, () => ellipse(ctx, hand[0], hand[1], 3, 3), look.skin, { shade: 0.1 });
    return;
  }
  const a = (i ? pose.swing : -pose.swing) * 0.6;
  const elbow = [sx + Math.sin(a) * 8, sy + Math.cos(a) * 8];
  const a2 = a + Math.max(0, a) * 0.5;                              // the forward arm bends a little
  const hand = [elbow[0] + Math.sin(a2) * 7.5, elbow[1] + Math.cos(a2) * 7.5];
  limb(ctx, [[sx, sy], elbow, hand], 5.6, i ? tint(top, -0.18) : top);
  shape(ctx, () => ellipse(ctx, hand[0], hand[1], 3, 3), i ? tint(look.skin, -0.12) : look.skin, { shade: 0.1 });
}

const sleeve = (l: HeroLook) => (l.topStyle === 'overalls' ? l.top2 : l.top);

function arms(ctx: Ctx, b: Body, view: 'front' | 'back'): void {
  const { look, pose, by } = b;
  const col = sleeve(look);
  for (const i of [0, 1]) {
    const sgn = i ? 1 : -1;
    const sx = sgn * 10.5, sy = SHOULDER + 2.5 + by;
    let hand: number[];
    if (pose.arms === 'up' || (pose.arms === 'wave' && i === 1)) hand = [sgn * 17, sy - 17];
    else if (pose.arms === 'wave') hand = [sgn * 18, sy - 9];
    else {
      const fwd = (i ? pose.swing : -pose.swing) * (view === 'front' ? 1 : -1);    // the arm opposite the leg
      hand = [sgn * (14.5 - Math.max(0, fwd) * 2), sy + 16 - Math.max(0, fwd) * 2.5 + pose.breath * 0.3];
    }
    const elbow = [(sx + hand[0]) / 2 + sgn * 1.5, (sy + hand[1]) / 2];
    limb(ctx, [[sx, sy], elbow, hand], 5.8, col);
    shape(ctx, () => ellipse(ctx, hand[0], hand[1], 3.1, 3.1), look.skin, { shade: 0.1 });
  }
}

function torsoPath(ctx: Ctx, top: number, bottom: number, wt: number, wb: number): void {
  setBox(-wb, top, wb * 2, bottom - top);
  ctx.beginPath();
  ctx.moveTo(-wt + 4, top);
  ctx.lineTo(wt - 4, top);
  ctx.quadraticCurveTo(wt, top, wt + 0.4, top + 4.5);
  ctx.lineTo(wb, bottom - 3);
  ctx.quadraticCurveTo(wb, bottom, wb - 3, bottom);
  ctx.lineTo(-wb + 3, bottom);
  ctx.quadraticCurveTo(-wb, bottom, -wb, bottom - 3);
  ctx.lineTo(-wt - 0.4, top + 4.5);
  ctx.quadraticCurveTo(-wt, top, -wt + 4, top);
  ctx.closePath();
}

function torsoFront(ctx: Ctx, b: Body): void {
  const { look, by } = b;
  const top = SHOULDER + by, bot = HIP + 2 + by;
  const t = look.topStyle;
  const long = t === 'labcoat' ? 10 : 0;
  if (t === 'overalls') {
    shape(ctx, () => torsoPath(ctx, top, bot, 10.5, 11), look.top2);
    for (let y = top + 4; y < bot; y += 4) line(ctx, [[-10, y], [10, y]], 1.1, css(tint(look.top2, -0.25)));
    shape(ctx, () => rrect(ctx, -7.5, top + 7, 15, bot - top - 7 + 0.5, 2.5), look.top);
    shape(ctx, () => rrect(ctx, -11.5, bot - 6, 23, 7, 3), look.top);
    line(ctx, [[-6, top + 7.5], [-9, top + 0.5]], 2.2, css(look.top));
    line(ctx, [[6, top + 7.5], [9, top + 0.5]], 2.2, css(look.top));
    dot(ctx, -5, top + 9.5, 1.2, css(look.accent)); dot(ctx, 5, top + 9.5, 1.2, css(look.accent));
    shape(ctx, () => rrect(ctx, -3.5, top + 12, 7, 5, 1.5), tint(look.top, -0.15), { shade: 0 });
  } else {
    shape(ctx, () => torsoPath(ctx, top, bot + long, 10.5, t === 'labcoat' ? 13 : 11.5), look.top);
    if (t === 'hoodie') {
      shape(ctx, () => rrect(ctx, -7, bot - 9, 14, 6.5, 3), look.top2, { shade: 0 });
      line(ctx, [[-2.5, top + 2], [-3, top + 8]], 1.1, css(look.top2));
      line(ctx, [[2.5, top + 2], [3, top + 8]], 1.1, css(look.top2));
      dot(ctx, -3, top + 8.5, 1, css(look.top2)); dot(ctx, 3, top + 8.5, 1, css(look.top2));
    } else if (t === 'jacket' || t === 'cardigan' || t === 'labcoat') {
      shape(ctx, () => poly(ctx, [[-4, top], [4, top], [3, bot + long], [-3, bot + long]]), look.top2, { shade: 0.1 });
      line(ctx, [[-4.5, top], [-1.5, top + 7], [-5.5, top + 1]], 1.2, OUT);
      line(ctx, [[4.5, top], [1.5, top + 7], [5.5, top + 1]], 1.2, OUT);
      if (t === 'cardigan') for (let y = top + 5; y < bot; y += 4.5) dot(ctx, -4.8, y, 1, css(tint(look.top, -0.4)));
      if (t === 'jacket') { shape(ctx, () => rrect(ctx, -10, bot - 8, 5, 4, 1), tint(look.top, -0.15), { shade: 0 }); shape(ctx, () => rrect(ctx, 5, bot - 8, 5, 4, 1), tint(look.top, -0.15), { shade: 0 }); }
      if (t === 'labcoat') {
        line(ctx, [[0, top + 1], [0, top + 10]], 2.4, css(look.top2));
        shape(ctx, () => rrect(ctx, 5, top + 5, 5, 5, 1), tint(look.top, -0.1), { shade: 0 });
        line(ctx, [[6.5, top + 3.5], [6.5, top + 7]], 1.3, css(C.yellow));
      }
    } else if (t === 'sweater') {
      line(ctx, [[-11, bot - 2], [11, bot - 2]], 1.4, css(look.top2));
      drawStar(ctx, 0, top + 8, 3.4, look.top2);
    }
  }
  // gear across the chest
  if (look.gear === 'backpack') {
    line(ctx, [[-7, top + 0.5], [-7.5, top + 13]], 2.4, css(tint(look.accent, -0.3)));
    line(ctx, [[7, top + 0.5], [7.5, top + 13]], 2.4, css(tint(look.accent, -0.3)));
  } else if (look.gear === 'satchel') {
    line(ctx, [[-8.5, top + 0.5], [9, bot - 3]], 2.2, css(tint(look.accent, -0.2)));
    shape(ctx, () => rrect(ctx, 6.5, bot - 6, 9, 8, 2.5), look.accent);
    line(ctx, [[6.5, bot - 3], [15.5, bot - 3]], 1, OUT);
  } else if (look.gear === 'scarf') {
    shape(ctx, () => rrect(ctx, -9, top - 3, 18, 6, 3), look.accent, { shade: 0.1 });
    shape(ctx, () => rrect(ctx, 2.5, top + 1, 5, 10, 2), tint(look.accent, -0.1), { shade: 0 });
  }
}

function torsoBack(ctx: Ctx, b: Body): void {
  const { look, by } = b;
  const top = SHOULDER + by, bot = HIP + 2 + by;
  const long = look.topStyle === 'labcoat' ? 10 : 0;
  shape(ctx, () => torsoPath(ctx, top, bot + long, 10.5, look.topStyle === 'labcoat' ? 13 : 11.5), look.top);
  if (look.topStyle === 'overalls') {
    line(ctx, [[-6, top + 1], [5, bot - 4]], 2.2, css(tint(look.top, -0.2)));
    line(ctx, [[6, top + 1], [-5, bot - 4]], 2.2, css(tint(look.top, -0.2)));
  }
  if (look.topStyle === 'hoodie') shape(ctx, () => ellipse(ctx, 0, top + 3, 9, 5), tint(look.top, -0.12), { shade: 0.1 });
  if (look.gear === 'backpack') {
    shape(ctx, () => rrect(ctx, -10, top + 2, 20, 19, 6), look.accent);
    shape(ctx, () => rrect(ctx, -7, top + 11, 14, 8, 3), tint(look.accent, -0.15), { shade: 0 });
    line(ctx, [[-4, top + 9], [4, top + 9]], 1.2, css(tint(look.accent, -0.45)));
  } else if (look.gear === 'satchel') {
    line(ctx, [[8.5, top + 0.5], [-9, bot - 3]], 2.2, css(tint(look.accent, -0.2)));
    shape(ctx, () => rrect(ctx, -15.5, bot - 6, 8, 8, 2.5), look.accent);
  } else if (look.gear === 'scarf') {
    shape(ctx, () => rrect(ctx, -9, top - 3, 18, 6, 3), look.accent, { shade: 0.1 });
  }
}

function torsoSide(ctx: Ctx, b: Body, lean: number): void {
  const { look, by } = b;
  const top = SHOULDER + by, bot = HIP + 2 + by;
  const long = look.topStyle === 'labcoat' ? 10 : 0;
  const body = () => {
    setBox(-8, top, 16, bot + long - top);
    ctx.beginPath();
    ctx.moveTo(-6 + lean, top);
    ctx.lineTo(5 + lean, top);
    ctx.quadraticCurveTo(8.5 + lean, top + 1, 8 + lean * 0.5, top + 8);
    ctx.lineTo(look.topStyle === 'labcoat' ? 9 : 7.5, bot + long - 2);
    ctx.quadraticCurveTo(7.5, bot + long, 5, bot + long);
    ctx.lineTo(-6.5, bot + long);
    ctx.quadraticCurveTo(-8, bot + long, -8, bot + long - 2.5);
    ctx.lineTo(-8 + lean * 0.5, top + 4);
    ctx.quadraticCurveTo(-8 + lean, top, -6 + lean, top);
    ctx.closePath();
  };
  shape(ctx, body, look.topStyle === 'overalls' ? look.top2 : look.top);
  const t = look.topStyle;
  if (t === 'overalls') {
    shape(ctx, () => rrect(ctx, -1 + lean * 0.5, top + 7, 8, bot - top - 7, 2), look.top, { shade: 0.1 });
    shape(ctx, () => rrect(ctx, -8, bot - 6, 15.5, 6, 2.5), look.top);
    line(ctx, [[3 + lean, top + 7.5], [1 + lean, top + 0.5]], 2.2, css(look.top));
  } else if (t === 'hoodie') {
    shape(ctx, () => ellipse(ctx, -6 + lean, top + 1, 5, 4), tint(look.top, -0.1), { shade: 0.1 });
    shape(ctx, () => rrect(ctx, 1, bot - 9, 6.5, 6.5, 2.5), look.top2, { shade: 0 });
  } else if (t === 'jacket' || t === 'cardigan' || t === 'labcoat') {
    line(ctx, [[6 + lean, top + 1], [4 + lean, top + 8]], 1.2, OUT);
    if (t === 'labcoat') line(ctx, [[6 + lean, top + 2], [7 + lean, top + 11]], 2.2, css(look.top2));
  } else if (t === 'sweater') {
    line(ctx, [[-8, bot - 2], [7.5, bot - 2]], 1.4, css(look.top2));
  }
  if (look.gear === 'satchel') {
    line(ctx, [[-4 + lean, top + 0.5], [5, bot - 4]], 2.2, css(tint(look.accent, -0.2)));
    shape(ctx, () => rrect(ctx, 2, bot - 6, 9, 8, 2.5), look.accent);
  } else if (look.gear === 'backpack') {
    line(ctx, [[-2 + lean, top + 0.5], [1 + lean, top + 13]], 2.4, css(tint(look.accent, -0.3)));
  } else if (look.gear === 'scarf') {
    shape(ctx, () => rrect(ctx, -6.5 + lean, top - 3, 14, 6, 3), look.accent, { shade: 0.1 });
  }
}

function scarfTail(ctx: Ctx, b: Body, lean: number): void {
  const { look, pose, by } = b;
  const top = SHOULDER + by;
  const flap = pose.swing * 2.5 + (pose.swing !== 0 ? -3 : 0);
  shape(ctx, () => poly(ctx, [[-3 + lean, top - 1], [-13 + flap * 0.5, top + 2 + flap * 0.3], [-17 + flap, top + 6 + flap * 0.6],
    [-14 + flap, top + 9], [-4 + lean, top + 4]]), tint(look.accent, -0.08), { shade: 0.1 });
}

function drawStar(ctx: Ctx, x: number, y: number, r: number, color: number): void {
  const pts: number[][] = [];
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.45 : r;
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  poly(ctx, pts);
  ctx.fillStyle = css(color);
  ctx.fill();
}

// ---- heads ----------------------------------------------------------------------------------

function neckAndHead(ctx: Ctx, b: Body, view: 'front' | 'back'): void {
  const { look, hy, pose } = b;
  shape(ctx, () => rrect(ctx, -3.5, hy + 11, 7, 7, 2), tint(look.skin, -0.12), { shade: 0 });
  const earsShow = !(look.hairStyle === 'long' || look.hairStyle === 'bob');
  if (earsShow) for (const s of [-1, 1]) shape(ctx, () => ellipse(ctx, s * 16, hy + 2, 3.4, 4.4), look.skin, { shade: 0.15 });
  if (look.hairStyle === 'bun') shape(ctx, () => ellipse(ctx, 0, hy - 17.5, 7.5, 6.5), look.hair, { shade: 0.15 });
  if (look.hairStyle === 'bun') pencil(ctx, 4, hy - 22, 0.9);

  if (view === 'back') {
    shape(ctx, () => ellipse(ctx, 0, hy, HRX + 0.8, HRY + 0.8), look.hair);
    hairBackDetail(ctx, b);
    if (look.hairStyle === 'long') longHairBack(ctx, b, 'back');
    headGear(ctx, b, 'back');
    return;
  }
  shape(ctx, () => ellipse(ctx, 0, hy, HRX, HRY), look.skin, { shade: 0.14 });
  // face
  const ey = hy + 1.5;
  for (const s of [-1, 1]) {
    if (pose.blink) line(ctx, [[s * 6.5 - 2.3, ey + 0.4], [s * 6.5, ey + 1.4], [s * 6.5 + 2.3, ey + 0.4]], 1.4, OUT);
    else {
      ctx.beginPath(); ctx.ellipse(s * 6.5, ey, 2.3, 3.1, 0, 0, TAU); ctx.fillStyle = OUT; ctx.fill();
      dot(ctx, s * 6.5 + 0.8, ey - 1.2, 0.9, '#ffffff');
    }
    line(ctx, [[s * 4.5, ey - 5.6], [s * 8.5, ey - 6.1]], 1.2, css(tint(look.hair, -0.2)));
    dot(ctx, s * 10.5, hy + 6.5, 2.2, 'rgba(242,120,140,0.35)');
  }
  if (pose.mouth === 'open') {
    ctx.beginPath(); ctx.ellipse(0, hy + 8.2, 2.6, 2.2, 0, 0, TAU); ctx.fillStyle = '#7a2f35'; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = OUT; ctx.stroke();
  } else line(ctx, [[-2.4, hy + 7.4], [0, hy + 8.8], [2.4, hy + 7.4]], 1.3, OUT);
  hairFront(ctx, b);
  headGear(ctx, b, 'front');
}

function hairFront(ctx: Ctx, b: Body): void {
  const { look, hy } = b;
  const h = look.hair;
  switch (look.hairStyle) {
    case 'short':
    case 'bun':
      shape(ctx, () => {
        setBox(-17, hy - 18, 34, 18);
        ctx.beginPath();
        ctx.ellipse(0, hy - 1, 17.4, 17, 0, Math.PI, TAU);
        ctx.lineTo(17.2, hy + 1);
        ctx.quadraticCurveTo(13, hy - 7, 6, hy - 6);
        ctx.quadraticCurveTo(0, hy - 10.5, -6, hy - 6.5);
        ctx.quadraticCurveTo(-12, hy - 7.5, -17.2, hy + 1);
        ctx.closePath();
      }, h, { shade: 0.12 });
      break;
    case 'curly': {
      const c: number[][] = [];
      for (let a = Math.PI * 0.92; a <= Math.PI * 2.08; a += Math.PI / 7) c.push([Math.cos(a) * 15.5, hy - 2 + Math.sin(a) * 14.5, 6]);
      c.push([0, hy - 10, 9]);
      cloud(ctx, c, h);
      break;
    }
    case 'spiky': {
      const pts: number[][] = [[-17, hy + 1]];
      for (let k = 0; k <= 8; k++) {
        const a = Math.PI + (k / 8) * Math.PI;
        const r = k % 2 ? 23 : 16.5;
        pts.push([Math.cos(a) * r * 1.02, hy - 2 + Math.sin(a) * r]);
      }
      pts.push([17, hy + 1], [11, hy - 5], [4, hy - 3], [-3, hy - 6], [-10, hy - 4]);
      shape(ctx, () => poly(ctx, pts), h, { shade: 0.12 });
      break;
    }
    case 'long':
    case 'bob': {
      const low = look.hairStyle === 'long' ? hy + 14 : hy + 10;
      shape(ctx, () => {
        setBox(-19, hy - 18, 38, low - hy + 18);
        ctx.beginPath();
        ctx.ellipse(0, hy - 1, 18.5, 17.5, 0, Math.PI, TAU);
        ctx.lineTo(19, low);
        ctx.quadraticCurveTo(16, low + 2, 13, low - 1);
        ctx.lineTo(13, hy - 3);
        ctx.quadraticCurveTo(look.hairStyle === 'bob' ? 0 : 6, hy - 8, look.hairStyle === 'bob' ? -13 : -2, hy - 9.5);
        if (look.hairStyle === 'long') ctx.quadraticCurveTo(-10, hy - 6, -13, hy - 2);
        ctx.lineTo(-13, low - 1);
        ctx.quadraticCurveTo(-16, low + 2, -19, low);
        ctx.closePath();
      }, h, { shade: 0.12 });
      break;
    }
  }
}

function hairBackDetail(ctx: Ctx, b: Body): void {
  const { look, hy } = b;
  if (look.hairStyle === 'curly') {
    const c: number[][] = [];
    for (let a = 0; a < TAU; a += TAU / 10) c.push([Math.cos(a) * 14, hy + Math.sin(a) * 13, 6]);
    c.push([0, hy, 10]);
    cloud(ctx, c, look.hair);
  } else if (look.hairStyle === 'spiky') {
    const pts: number[][] = [];
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * TAU, r = k % 2 ? 21 : 16;
      pts.push([Math.cos(a) * r, hy + Math.sin(a) * r * 0.95]);
    }
    shape(ctx, () => poly(ctx, pts), look.hair, { shade: 0.12 });
  } else {
    line(ctx, [[0, hy - 15], [0, hy - 6]], 1, css(tint(look.hair, -0.35)));
  }
}

function longHairBack(ctx: Ctx, b: Body, view: 'front' | 'back'): void {
  const { look, hy } = b;
  const w = view === 'back' ? 15 : 17.5;
  shape(ctx, () => rrect(ctx, -w, hy - 4, w * 2, 31, 8), view === 'back' ? look.hair : tint(look.hair, -0.15), { shade: 0.12 });
  if (view === 'back') line(ctx, [[0, hy + 4], [0, hy + 24]], 1, css(tint(look.hair, -0.35)));
}

function pencil(ctx: Ctx, x: number, y: number, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  shape(ctx, () => rrect(ctx, -1.6, -7, 3.2, 12, 0.8), C.yellow, { shade: 0.1, lw: 1.2 });
  shape(ctx, () => rrect(ctx, -1.6, -9, 3.2, 2.5, 0.8), C.pink, { shade: 0, lw: 1.2 });
  shape(ctx, () => poly(ctx, [[-1.6, 5], [1.6, 5], [0, 8]]), 0xefe6cc, { shade: 0, lw: 1.2 });
  ctx.restore();
}

function headGear(ctx: Ctx, b: Body, view: 'front' | 'back'): void {
  const { look, hy } = b;
  const a = look.accent;
  switch (look.head) {
    case 'bucket':
      shape(ctx, () => ellipse(ctx, 0, hy - 8, 23, 5.5), tint(a, -0.1));
      shape(ctx, () => poly(ctx, [[-14, hy - 9], [-11, hy - 22], [11, hy - 22], [14, hy - 9]]), a);
      line(ctx, [[-13.2, hy - 12], [13.2, hy - 12]], 2.2, css(tint(a, -0.35)));
      break;
    case 'goggles':
      line(ctx, [[-17, hy - 7], [17, hy - 7]], 2.6, '#3a3a3a');
      if (view === 'front') for (const s of [-1, 1]) {
        shape(ctx, () => ellipse(ctx, s * 6.5, hy - 8, 5.2, 4.4), 0x8a8f8c, { shade: 0.1 });
        shape(ctx, () => ellipse(ctx, s * 6.5, hy - 8, 3.4, 2.8), a, { shade: 0, lw: 1 });
        dot(ctx, s * 6.5 - 1, hy - 9, 0.9, 'rgba(255,255,255,0.8)');
      }
      break;
    case 'headphones':
      ctx.beginPath(); ctx.ellipse(0, hy - 1, 19, 18.5, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.lineWidth = 4.6; ctx.strokeStyle = OUT; ctx.stroke();
      ctx.lineWidth = 2.6; ctx.strokeStyle = css(a); ctx.stroke();
      for (const s of [-1, 1]) shape(ctx, () => rrect(ctx, s * 17.5 - 3.5, hy - 3, 7, 10, 3), a);
      break;
    case 'glasses':
      if (view === 'front') {
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 6.5, hy + 1.5, 4.6, 0, TAU); ctx.lineWidth = 1.3; ctx.strokeStyle = css(a); ctx.stroke(); }
        line(ctx, [[-2, hy + 1], [2, hy + 1]], 1.2, css(a));
      }
      break;
  }
}

function headSide(ctx: Ctx, b: Body, lean: number): void {
  const { look, pose } = b;
  const hy = b.hy, hx = 1 + lean;
  shape(ctx, () => rrect(ctx, hx - 4.5, hy + 11, 7, 7, 2), tint(look.skin, -0.12), { shade: 0 });
  if (look.hairStyle === 'long') shape(ctx, () => rrect(ctx, hx - 17, hy - 4, 16, 30, 7), tint(look.hair, -0.1), { shade: 0.12 });
  if (look.hairStyle === 'bun') { shape(ctx, () => ellipse(ctx, hx - 11, hy - 13, 7, 6.5), look.hair); pencil(ctx, hx - 9, hy - 18, 0.5); }
  shape(ctx, () => ellipse(ctx, hx, hy, HRX - 0.5, HRY), look.skin, { shade: 0.14 });
  // nose and face
  shape(ctx, () => ellipse(ctx, hx + 15.5, hy + 3, 2.2, 2), look.skin, { shade: 0, lw: 1.2 });
  const ex = hx + 9, ey = hy + 1.5;
  if (pose.blink) line(ctx, [[ex - 2, ey + 0.5], [ex, ey + 1.4], [ex + 2, ey + 0.5]], 1.4, OUT);
  else { ctx.beginPath(); ctx.ellipse(ex, ey, 2.1, 3, 0, 0, TAU); ctx.fillStyle = OUT; ctx.fill(); dot(ctx, ex + 0.7, ey - 1.2, 0.85, '#fff'); }
  line(ctx, [[ex - 2.5, ey - 5.8], [ex + 2, ey - 6]], 1.2, css(tint(look.hair, -0.2)));
  dot(ctx, hx + 7.5, hy + 6.5, 2.2, 'rgba(242,120,140,0.35)');
  if (pose.mouth === 'open') dot(ctx, hx + 12.5, hy + 8.5, 1.8, '#7a2f35');
  else line(ctx, [[hx + 10.5, hy + 8], [hx + 13, hy + 8.6]], 1.3, OUT);
  // hair: covers the back and top of the head; the ear shows in front of it
  const h = look.hair;
  switch (look.hairStyle) {
    case 'curly': {
      const c: number[][] = [];
      for (let a = Math.PI * 0.6; a <= Math.PI * 1.95; a += Math.PI / 7) c.push([hx - 1 + Math.cos(a) * 15, hy - 1 + Math.sin(a) * 14, 6]);
      c.push([hx - 4, hy - 4, 9]);
      cloud(ctx, c, h);
      break;
    }
    case 'spiky': {
      const pts: number[][] = [[hx + 13, hy - 4]];
      for (let k = 0; k <= 9; k++) {
        const a = -0.25 - (k / 9) * Math.PI * 1.15, r = k % 2 ? 16 : 22;
        pts.push([hx + Math.cos(a) * r, hy - 1 + Math.sin(a) * r]);
      }
      pts.push([hx - 14, hy + 8], [hx - 6, hy + 4], [hx - 2, hy - 3], [hx + 6, hy - 6]);
      shape(ctx, () => poly(ctx, pts), h, { shade: 0.12 });
      break;
    }
    default: {
      const low = look.hairStyle === 'bob' ? hy + 11 : look.hairStyle === 'long' ? hy + 6 : hy + 7;
      shape(ctx, () => {
        setBox(hx - 18, hy - 18, 32, low - hy + 18);
        ctx.beginPath();
        ctx.moveTo(hx + 14, hy - 5);
        ctx.quadraticCurveTo(hx + 12, hy - 18, hx - 1, hy - 17.5);
        ctx.quadraticCurveTo(hx - 18, hy - 16, hx - 17.5, hy + 1);
        ctx.lineTo(hx - 15, low);
        ctx.quadraticCurveTo(hx - 9, low + 1.5, hx - 5, low - 1);
        ctx.lineTo(hx - 3, hy - 4);
        ctx.quadraticCurveTo(hx + 5, hy - 9, hx + 14, hy - 5);
        ctx.closePath();
      }, h, { shade: 0.12 });
    }
  }
  if (look.hairStyle !== 'long' && look.hairStyle !== 'bob') shape(ctx, () => ellipse(ctx, hx - 2, hy + 2, 3.2, 4.2), look.skin, { shade: 0.15 });
  // headgear
  const a = look.accent;
  switch (look.head) {
    case 'bucket':
      shape(ctx, () => ellipse(ctx, hx + 1, hy - 8, 22, 4.5), tint(a, -0.1));
      shape(ctx, () => poly(ctx, [[hx - 13, hy - 9], [hx - 10, hy - 22], [hx + 11, hy - 22], [hx + 14, hy - 9]]), a);
      line(ctx, [[hx - 12.2, hy - 12], [hx + 13.2, hy - 12]], 2.2, css(tint(a, -0.35)));
      break;
    case 'goggles':
      line(ctx, [[hx - 16, hy - 6], [hx + 12, hy - 8]], 2.6, '#3a3a3a');
      shape(ctx, () => ellipse(ctx, hx + 11, hy - 8.5, 4, 4.4), 0x8a8f8c, { shade: 0.1 });
      shape(ctx, () => ellipse(ctx, hx + 12, hy - 8.5, 2.2, 2.8), a, { shade: 0, lw: 1 });
      break;
    case 'headphones':
      ctx.beginPath(); ctx.ellipse(hx, hy - 1, 18, 18.5, 0, Math.PI * 1.15, Math.PI * 1.85);
      ctx.lineWidth = 4.6; ctx.strokeStyle = OUT; ctx.stroke();
      ctx.lineWidth = 2.6; ctx.strokeStyle = css(a); ctx.stroke();
      shape(ctx, () => ellipse(ctx, hx - 2, hy + 1.5, 5.2, 6), a);
      break;
    case 'glasses':
      ctx.beginPath(); ctx.arc(ex + 0.5, ey, 4.4, 0, TAU); ctx.lineWidth = 1.3; ctx.strokeStyle = css(a); ctx.stroke();
      line(ctx, [[ex - 4, ey - 1], [hx - 2, hy]], 1.1, css(a));
      break;
  }
}

// ---- Pip ------------------------------------------------------------------------------------

export const PIP_W = 64, PIP_H = 64, PIP_OX = 32, PIP_OY = 30;

export interface PipPose { phase: number; blink: boolean; talk: boolean }

export function paintPip(ctx: Ctx, look: PipLook, pose: PipPose): void {
  ({ bolt, hoot, wisp, glow, sprout } as const)[look.id](ctx, look, pose);
}

function eyes(ctx: Ctx, x: number, y: number, rx: number, ry: number, gap: number, blink: boolean, color = OUT): void {
  for (const s of [-1, 1]) {
    if (blink) line(ctx, [[x + s * gap - rx, y], [x + s * gap, y + ry * 0.4], [x + s * gap + rx, y]], 1.4, color);
    else {
      ctx.beginPath(); ctx.ellipse(x + s * gap, y, rx, ry, 0, 0, TAU); ctx.fillStyle = color; ctx.fill();
      dot(ctx, x + s * gap + rx * 0.35, y - ry * 0.4, Math.max(0.7, rx * 0.38), '#ffffff');
    }
  }
}

function halo(ctx: Ctx, x: number, y: number, r: number, color: number, a: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(color, a));
  g.addColorStop(1, css(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

function shine(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, -0.5, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
}

function bolt(ctx: Ctx, l: PipLook, p: PipPose): void {
  const w = Math.sin(p.phase * TAU), w2 = Math.sin(p.phase * TAU * 2);
  // thruster flame
  halo(ctx, 0, 17, 9, l.glow, 0.5);
  shape(ctx, () => poly(ctx, [[-4, 12], [4, 12], [0, 20 + w2 * 2.5]]), l.glow, { shade: 0, line: css(tint(l.glow, -0.4)), lw: 1 });
  // fins flap like ears
  for (const s of [-1, 1]) shape(ctx, () => ellipse(ctx, s * 14.5, 1, 3.4, 6.5, s * (0.35 + w * 0.25)), tint(l.main, -0.15));
  // body
  shape(ctx, () => ellipse(ctx, 0, 0, 14, 13.5), l.main, { shade: 0.22 });
  line(ctx, [[-13.4, 4], [13.4, 4]], 1.2, css(tint(l.main, -0.3)));
  shine(ctx, -6, -7, 4, 2.4);
  // screen face
  shape(ctx, () => rrect(ctx, -9.5, -7, 19, 12.5, 5), 0x18211f, { shade: 0, lw: 1.4 });
  for (const s of [-1, 1]) {
    if (p.blink) line(ctx, [[s * 4 - 1.8, -1], [s * 4 + 1.8, -1]], 1.4, css(l.accent));
    else { ctx.beginPath(); ctx.roundRect(s * 4 - 1.6, -4, 3.2, 5.2, 1.4); ctx.fillStyle = css(l.accent); ctx.fill(); }
  }
  if (p.talk) { ctx.beginPath(); ctx.ellipse(0, 3, 2, 1.4 + Math.abs(w) * 0.8, 0, 0, TAU); ctx.fillStyle = css(l.accent); ctx.fill(); }
  else line(ctx, [[-2, 2.6], [0, 3.6], [2, 2.6]], 1.1, css(l.accent));
  // antenna
  line(ctx, [[2, -13], [4, -20]], 1.6, OUT);
  halo(ctx, 4.5, -21.5, 5.5, l.glow, 0.45 + w * 0.25);
  shape(ctx, () => ellipse(ctx, 4.5, -21.5, 2.6, 2.6), l.glow, { shade: 0, lw: 1.2 });
}

function hoot(ctx: Ctx, l: PipLook, p: PipPose): void {
  const flap = (Math.sin(p.phase * TAU * 2) + 1) / 2;
  for (const s of [-1, 1]) shape(ctx, () => ellipse(ctx, s * 13, 2, 5, 9.5, s * (0.25 + flap * 0.6)), tint(l.main, -0.2));
  for (const s of [-1, 1]) shape(ctx, () => poly(ctx, [[s * 5, -11], [s * 12.5, -18.5], [s * 12, -8]]), tint(l.main, -0.1), { shade: 0 });
  shape(ctx, () => ellipse(ctx, 0, 0, 13.5, 14.5), l.main, { shade: 0.22 });
  shape(ctx, () => ellipse(ctx, 0, 5.5, 8.5, 8), l.accent, { shade: 0.1, lw: 1.2 });
  for (const [x, y] of [[-3, 3], [3, 3], [0, 7], [-4, 9], [4, 9]]) line(ctx, [[x - 1.6, y], [x, y + 1.2], [x + 1.6, y]], 0.9, css(tint(l.main, -0.1)));
  for (const s of [-1, 1]) shape(ctx, () => ellipse(ctx, s * 5.2, -4, 5.4, 5.4), 0xf6efe0, { shade: 0, lw: 1.3 });
  eyes(ctx, 0, -4, 2.5, 2.8, 5.2, p.blink);
  if (p.talk) {
    shape(ctx, () => poly(ctx, [[-2, -0.5], [2, -0.5], [0, 1.6]]), l.glow, { shade: 0, lw: 1 });
    shape(ctx, () => poly(ctx, [[-1.6, 2.6], [1.6, 2.6], [0, 4.4]]), l.glow, { shade: 0, lw: 1 });
  } else shape(ctx, () => poly(ctx, [[-2, -0.5], [2, -0.5], [0, 3.2]]), l.glow, { shade: 0, lw: 1 });
  for (const s of [-1, 1]) line(ctx, [[s * 3, 14], [s * 4, 16.5], [s * 5, 14]], 1.4, css(l.glow));
}

function wisp(ctx: Ctx, l: PipLook, p: PipPose): void {
  const w = Math.sin(p.phase * TAU);
  halo(ctx, 0, 0, 24, l.glow, 0.28 + w * 0.08);
  const edge = css(tint(l.accent, -0.45));
  shape(ctx, () => {
    setBox(-13, -15, 26, 38);
    ctx.beginPath();
    ctx.arc(0, -2, 13, Math.PI * 0.95, Math.PI * 0.05);
    ctx.bezierCurveTo(13, 9, 7 + w * 3, 12, 4 + w * 6, 16);
    ctx.quadraticCurveTo(2 + w * 7, 22, -1 + w * 5, 23);
    ctx.quadraticCurveTo(2 + w * 3, 17, -3 + w * 2, 13);
    ctx.bezierCurveTo(-9, 11, -13, 6, -12.9, 0.3);
    ctx.closePath();
  }, l.main, { shade: 0.1, line: edge });
  eyes(ctx, 0, -3, 2.3, 3.4, 4.6, p.blink, '#1d3a40');
  if (p.talk) { ctx.beginPath(); ctx.ellipse(0, 4, 1.8, 1.6 + Math.abs(w), 0, 0, TAU); ctx.fillStyle = '#1d3a40'; ctx.fill(); }
  else line(ctx, [[-1.8, 3.4], [0, 4.4], [1.8, 3.4]], 1.1, '#1d3a40');
  dot(ctx, -8, 1.5, 1.8, css(C.pink, 0.45)); dot(ctx, 8, 1.5, 1.8, css(C.pink, 0.45));
  for (const k of [0, 1]) {
    const a = p.phase * TAU + k * Math.PI;
    sparkle(ctx, Math.cos(a) * 19, Math.sin(a) * 9 - 4, 2.4, l.accent);
  }
}

function sparkle(ctx: Ctx, x: number, y: number, r: number, color: number): void {
  poly(ctx, [[x, y - r * 1.6], [x + r * 0.4, y - r * 0.4], [x + r * 1.6, y], [x + r * 0.4, y + r * 0.4], [x, y + r * 1.6],
    [x - r * 0.4, y + r * 0.4], [x - r * 1.6, y], [x - r * 0.4, y - r * 0.4]]);
  ctx.fillStyle = css(color);
  ctx.fill();
}

function glow(ctx: Ctx, l: PipLook, p: PipPose): void {
  const buzz = Math.sin(p.phase * TAU * 3), pulse = (Math.sin(p.phase * TAU) + 1) / 2;
  halo(ctx, 0, 10, 18, l.glow, 0.35 + pulse * 0.3);
  for (const s of [-1, 1]) {
    const a = s * (0.55 + buzz * 0.35);
    shape(ctx, () => ellipse(ctx, s * 9, -12, 5.5, 10, a), 0xffffff, { shade: 0, line: css(l.accent), lw: 1.1 });
  }
  shape(ctx, () => ellipse(ctx, 0, 9, 8.5, 8), tint(l.glow, -0.1 + pulse * 0.15), { shade: 0.08 });
  line(ctx, [[-7.8, 7], [7.8, 7]], 1.1, css(tint(l.glow, -0.4)));
  line(ctx, [[-7, 11], [7, 11]], 1.1, css(tint(l.glow, -0.4)));
  shape(ctx, () => ellipse(ctx, 0, -3, 11, 10.5), l.main, { shade: 0.2 });
  shine(ctx, -5, -9, 3, 1.8);
  for (const s of [-1, 1]) {
    line(ctx, [[s * 3, -12.5], [s * 6, -19], [s * 9, -20]], 1.3, OUT);
    dot(ctx, s * 9.4, -20.2, 1.8, css(l.glow));
  }
  for (const s of [-1, 1]) shape(ctx, () => ellipse(ctx, s * 4.4, -4, 3.6, 4), 0xffffff, { shade: 0, lw: 1.1 });
  eyes(ctx, 0.6, -3.6, 1.8, 2.4, 4.4, p.blink);
  if (p.talk) dot(ctx, 0, 2.6, 1.7, '#7a2f35');
  else line(ctx, [[-1.8, 2], [0, 3.2], [1.8, 2]], 1.1, css(l.accent));
}

function sprout(ctx: Ctx, l: PipLook, p: PipPose): void {
  const sway = Math.sin(p.phase * TAU) * 0.18;
  line(ctx, [[0, -12], [sway * 6, -19]], 1.8, css(l.accent));
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(sway * 6, -19);
    ctx.rotate(s * (0.9 + sway * s));
    shape(ctx, () => {
      setBox(0, -4, 12, 8);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(s * 6, -6, s * 12, -1);
      ctx.quadraticCurveTo(s * 6, 4, 0, 0);
      ctx.closePath();
    }, l.accent, { shade: 0.1, lw: 1.3 });
    line(ctx, [[0, 0], [s * 9, -1]], 0.8, css(tint(l.accent, -0.35)));
    ctx.restore();
  }
  for (const s of [-1, 1]) line(ctx, [[s * 4, 12], [s * 5.5, 16 + (s > 0 ? sway : -sway) * 6]], 2.4, css(tint(l.main, -0.35)));
  shape(ctx, () => ellipse(ctx, 0, 0, 13, 13.5), l.main, { shade: 0.22 });
  shape(ctx, () => ellipse(ctx, 0, 5, 8, 6.5), tint(l.main, 0.3), { shade: 0, lw: 0 });
  shine(ctx, -6, -6.5, 3.4, 2);
  eyes(ctx, 0, -2, 2.2, 2.9, 4.8, p.blink);
  dot(ctx, -8.5, 2.5, 2, css(l.glow, 0.6)); dot(ctx, 8.5, 2.5, 2, css(l.glow, 0.6));
  if (p.talk) { ctx.beginPath(); ctx.ellipse(0, 4, 2.2, 1.9, 0, 0, TAU); ctx.fillStyle = '#7a2f35'; ctx.fill(); }
  else line(ctx, [[-2, 3.4], [0, 4.8], [2, 3.4]], 1.2, OUT);
}
