import { describe, expect, it } from 'vitest';
import { cycle, heroLook, HEROES, parseChoice, pipLook, PIPS } from '../../src/cast/looks';
import {
  CONTACT_FRAMES, facing, idlePose, perch, springStep, walkPose, WALK_FRAMES, type Facing,
} from '../../src/cast/motion';

const DOWN: Facing = { dir: 'down', flip: false };
const RIGHT: Facing = { dir: 'side', flip: false };
const LEFT: Facing = { dir: 'side', flip: true };

describe('the looks you can pick', () => {
  it('every student and every Pip has a different id', () => {
    expect(new Set(HEROES.map(h => h.id)).size).toBe(HEROES.length);
    expect(new Set(PIPS.map(p => p.id)).size).toBe(PIPS.length);
    expect(HEROES.length).toBeGreaterThanOrEqual(6);
    expect(PIPS.length).toBeGreaterThanOrEqual(5);
  });

  it('an unknown id falls back to the first look', () => {
    expect(heroLook('nobody').id).toBe(HEROES[0].id);
    expect(pipLook(undefined).id).toBe(PIPS[0].id);
  });

  it('stepping through the looks wraps round at both ends', () => {
    expect(cycle(HEROES, HEROES[HEROES.length - 1].id, 1).id).toBe(HEROES[0].id);
    expect(cycle(HEROES, HEROES[0].id, -1).id).toBe(HEROES[HEROES.length - 1].id);
    expect(cycle(PIPS, PIPS[1].id, 1).id).toBe(PIPS[2].id);
  });

  it('a saved choice is read back; a broken or stale one gives the defaults', () => {
    expect(parseChoice(JSON.stringify({ hero: 'mira', pip: 'hoot' }))).toEqual({ hero: 'mira', pip: 'hoot' });
    expect(parseChoice('{not json')).toEqual({ hero: HEROES[0].id, pip: PIPS[0].id });
    expect(parseChoice(JSON.stringify({ hero: 'gone' }))).toEqual({ hero: HEROES[0].id, pip: PIPS[0].id });
    expect(parseChoice(null)).toEqual({ hero: HEROES[0].id, pip: PIPS[0].id });
  });
});

describe('the walk cycle', () => {
  it('the body is highest as the legs pass and lowest when a foot lands', () => {
    const bobs = Array.from({ length: WALK_FRAMES }, (_, i) => walkPose(i).bob);
    for (const c of CONTACT_FRAMES) expect(bobs[c]).toBeCloseTo(0);
    expect(walkPose(0).bob).toBeLessThan(walkPose(1).bob);
    expect(Math.min(...bobs)).toBe(walkPose(0).bob);
  });

  it('the legs swing in turn: one lifts while the other carries the weight', () => {
    for (let i = 0; i < WALK_FRAMES; i++) {
      const [a, b] = walkPose(i).lift;
      expect(Math.min(a, b)).toBe(0);
    }
    expect(walkPose(0).lift[0]).toBeGreaterThan(0);
    expect(walkPose(4).lift[1]).toBeGreaterThan(0);
    expect(walkPose(2).swing).toBeCloseTo(1);
    expect(walkPose(6).swing).toBeCloseTo(-1);
  });

  it('standing still breathes but does not walk', () => {
    const p = idlePose(1);
    expect(p.swing).toBe(0);
    expect(p.lift).toEqual([0, 0]);
    expect(p.breath).toBeCloseTo(1);
    expect(idlePose(0, 4, true).blink).toBe(true);
  });
});

describe('which way the walker faces', () => {
  it('the clearly larger axis decides', () => {
    expect(facing(1, 0, DOWN)).toEqual(RIGHT);
    expect(facing(-1, 0.2, DOWN)).toEqual(LEFT);
    expect(facing(0, -1, RIGHT).dir).toBe('up');
    expect(facing(0.1, 1, LEFT).dir).toBe('down');
  });

  it('on a diagonal it keeps facing the way it was going, instead of flickering', () => {
    expect(facing(1, 1, RIGHT)).toEqual(RIGHT);
    expect(facing(1, 1, DOWN)).toEqual(DOWN);
    expect(facing(-1, -1, { dir: 'up', flip: false }).dir).toBe('up');
  });

  it('on a diagonal against its last facing it turns to the larger axis', () => {
    expect(facing(-1, 0.95, RIGHT)).toEqual(LEFT);
    expect(facing(0.95, -1, DOWN).dir).toBe('up');
  });

  it('standing still keeps the last facing', () => {
    expect(facing(0, 0, LEFT)).toBe(LEFT);
  });
});

describe('where Pip flies', () => {
  it('Pip hovers behind the walker, above its head', () => {
    expect(perch(RIGHT).x).toBeLessThan(0);
    expect(perch(LEFT).x).toBeGreaterThan(0);
    expect(perch(DOWN).y).toBeLessThan(0);
    expect(perch(RIGHT, 2).x).toBe(perch(RIGHT).x * 2);
  });

  it('the spring arrives without overshooting, at any frame rate', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
      let p = 0, v = 0;
      for (let t = 0; t < 2; t += dt) {
        [p, v] = springStep(p, v, 100, dt, 9);
        expect(p).toBeLessThanOrEqual(100 + 1e-9);
      }
      expect(p).toBeGreaterThan(99.5);
    }
  });

  it('the spring holds still at its target', () => {
    expect(springStep(5, 0, 5, 1 / 60, 9)).toEqual([5, 0]);
  });
});
