// How the cast moves, as numbers: the pose for each frame of a walk, idle or cheer; which way a
// walker faces; where Pip hovers; and the spring that carries Pip there. No drawing here.

export type Dir = 'down' | 'up' | 'side';

/** Which way a walker looks: a direction, and for side, whether it is mirrored to face left. */
export interface Facing { dir: Dir; flip: boolean }

export interface Pose {
  /** Body raise in design units (negative is up): highest as the legs pass, lowest on contact. */
  bob: number;
  /** Breathing, -1..1. */
  breath: number;
  /** Leg swing, -1..1: positive puts leg 0 forward (and arm 0 back). */
  swing: number;
  /** How far each foot is lifted off the floor, 0..1 (it is also the knee bend). */
  lift: [number, number];
  blink: boolean;
  arms: 'side' | 'up' | 'wave';
  mouth: 'smile' | 'open';
}

export const WALK_FRAMES = 8;
export const IDLE_FRAMES = 4;
/** The walk frames where a foot lands, for footstep dust. */
export const CONTACT_FRAMES = [2, 6] as const;

const TAU = Math.PI * 2;

export function walkPose(i: number, n = WALK_FRAMES): Pose {
  const a = (i / n) * TAU;
  const s = Math.sin(a), c = Math.cos(a);
  return {
    bob: -2.2 * (1 - Math.abs(s)),
    breath: 0,
    swing: s,
    lift: [Math.max(0, c), Math.max(0, -c)],
    blink: false, arms: 'side', mouth: 'smile',
  };
}

export function idlePose(i: number, n = IDLE_FRAMES, blink = false): Pose {
  return { bob: 0, breath: Math.sin((i / n) * TAU), swing: 0, lift: [0, 0], blink, arms: 'side', mouth: 'smile' };
}

export function cheerPose(i: number): Pose {
  return { bob: i % 2 ? -3 : -1, breath: 0, swing: 0, lift: [0, 0], blink: false, arms: i % 2 ? 'wave' : 'up', mouth: 'open' };
}

/**
 * The way to face when moving by (vx, vy). The larger axis wins, but only by a clear margin:
 * on a near-diagonal the walker keeps its last facing, so it does not flicker between two.
 */
export function facing(vx: number, vy: number, prev: Facing): Facing {
  const ax = Math.abs(vx), ay = Math.abs(vy);
  if (!ax && !ay) return prev;
  if (ax > ay * 1.2) return { dir: 'side', flip: vx < 0 };
  if (ay > ax * 1.2) return { dir: vy < 0 ? 'up' : 'down', flip: prev.flip };
  // diagonal: keep the last facing if it still points along the move, else take the larger axis
  if (prev.dir === 'side' && (vx < 0) === prev.flip) return prev;
  if (prev.dir === 'up' && vy < 0) return prev;
  if (prev.dir === 'down' && vy > 0) return prev;
  return ax >= ay ? { dir: 'side', flip: vx < 0 } : { dir: vy < 0 ? 'up' : 'down', flip: prev.flip };
}

/** Where Pip hovers, relative to the walker's feet: behind its shoulder, never in its path. */
export function perch(f: Facing, scale = 1): { x: number; y: number } {
  const side = f.dir === 'side' ? (f.flip ? 1 : -1) : f.dir === 'down' ? 1 : -1;
  return { x: side * 44 * scale, y: -96 * scale };
}

/**
 * One step of a critically damped spring (no overshoot): move p toward target, carrying the
 * velocity v. omega is the stiffness (larger arrives sooner); dt is in seconds.
 */
export function springStep(p: number, v: number, target: number, dt: number, omega: number): [number, number] {
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = p - target;
  const temp = (v + omega * change) * dt;
  return [target + (change + temp) * decay, (v - omega * temp) * decay];
}
