// Click-or-drag for cards: a short press selects (then click a target), a drag drops on a target.
// Pointer positions are read in world (board) coordinates: the canvas itself is HD-sized.
import type * as Phaser from 'phaser';
import type { Card } from '../theme';

export function makeMovable(scene: Phaser.Scene, c: Card, handlers: {
  onClick: () => void;
  onDrop: (x: number, y: number) => void;
  canMove: () => boolean;
}): void {
  let offX = 0, offY = 0, moved = false, startX = 0, startY = 0;
  scene.input.setDraggable(c.hit);
  c.hit.on('dragstart', (p: Phaser.Input.Pointer) => {
    moved = false;
    startX = p.worldX; startY = p.worldY;
    offX = p.worldX - c.x; offY = p.worldY - c.y;
    if (handlers.canMove()) c.setDepth(20);
  });
  c.hit.on('drag', (p: Phaser.Input.Pointer) => {
    if (!handlers.canMove()) return;
    if (Math.hypot(p.worldX - startX, p.worldY - startY) > 6) moved = true;
    if (moved) c.setPosition(p.worldX - offX, p.worldY - offY);
  });
  c.hit.on('dragend', (p: Phaser.Input.Pointer) => {
    c.setDepth(5);
    if (!handlers.canMove()) return;
    if (moved) handlers.onDrop(p.worldX, p.worldY);
  });
  c.hit.on('pointerup', () => {
    if (!moved && handlers.canMove()) handlers.onClick();
    moved = false;
  });
}

export function hitTest(x: number, y: number, cx: number, cy: number, w: number, h: number): boolean {
  return Math.abs(x - cx) <= w / 2 && Math.abs(y - cy) <= h / 2;
}
