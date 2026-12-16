// The Muddle (pink: the mistakes), drawn in chalk scribbles so it belongs to the board. The
// student and Pip are painted characters with animations: see cast/actors.ts.
import type * as Phaser from 'phaser';
import { C } from '../theme';

function wobble(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
}

export function drawMuddle(scene: Phaser.Scene, x: number, y: number, scale = 1): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  const r = wobble(91);
  g.lineStyle(3, C.pink, 0.9);
  for (let k = 0; k < 9; k++) {                     // a knot of scribbled loops
    g.beginPath();
    const cx = r() * 50, cy = r() * 34, rad = 26 + r() * 22;
    for (let a = 0; a <= Math.PI * 2.2; a += 0.35) {
      const px = cx + Math.cos(a) * rad * (1 + r() * 0.25);
      const py = cy + Math.sin(a) * rad * 0.72 * (1 + r() * 0.25);
      if (a === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.strokePath();
  }
  g.fillStyle(C.chalk, 1).fillCircle(-16, -6, 6).fillCircle(16, -6, 6);
  g.fillStyle(C.boardDeep, 1).fillCircle(-14, -4, 3).fillCircle(18, -4, 3);
  g.lineStyle(3, C.chalk, 1);
  g.lineBetween(-26, -18, -8, -12);                 // cross brows
  g.lineBetween(26, -18, 8, -12);
  return scene.add.container(x, y, [g]).setScale(scale);
}
