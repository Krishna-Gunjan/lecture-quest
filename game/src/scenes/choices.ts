// A stack of answer tiles for the side quest and the boss: a number badge (keys 1-4 pick too),
// the answer's text, and a height that follows the text so short and long answers both sit well.
import type * as Phaser from 'phaser';
import type { Option } from '../spec';
import { bindKey, C, drawIcon, hex, NUM_KEYS, STATE_COLOR, text, type CardState } from '../theme';

export interface Choice extends Phaser.GameObjects.Container {
  mark(state: CardState): Choice;
  tileH: number;
}

/** Tiles stacked downward from top (x is the centre). Returns them in option order. */
export function choiceList(scene: Phaser.Scene, x: number, top: number, w: number, options: Option[],
                           onPick: (i: number) => void, gap = 12): Choice[] {
  let y = top;
  const tiles = options.map((o, i) => {
    const t = text(scene, -w / 2 + 70, 0, o.text, 18, C.chalk, { width: w - 100 }).setOrigin(0, 0.5);
    const h = Math.max(58, t.height + 26);
    const g = scene.add.graphics();
    const badge = scene.add.graphics();
    const num = text(scene, -w / 2 + 36, 0, `${i + 1}`, 15, C.yellow, { bold: true }).setOrigin(0.5);
    let state: CardState = 'idle';
    let hover = false;
    const draw = () => {
      const col = state === 'idle' ? (hover ? C.yellow : C.chalk) : STATE_COLOR[state];
      g.clear();
      g.fillStyle(C.shadow, 0.45).fillRoundedRect(-w / 2 + 2, -h / 2 + 5, w, h, 14);
      g.fillStyle(C.panel, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
      if (state !== 'idle' || hover) g.fillStyle(col, 0.1).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
      g.lineStyle(state === 'idle' ? 1.5 : 3, col, state === 'idle' && !hover ? 0.35 : 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
      badge.clear();
      if (state === 'right' || state === 'wrong') {
        badge.fillStyle(col, 1).fillCircle(-w / 2 + 36, 0, 16);
        drawIcon(badge, state === 'right' ? 'check' : 'cross', -w / 2 + 36, 0, 18, C.boardDeep);
        num.setVisible(false);
      } else {
        badge.lineStyle(2, C.yellow, 0.9).strokeCircle(-w / 2 + 36, 0, 16);
        num.setVisible(true);
      }
      t.setColor(hex(state === 'wrong' ? C.dim : C.chalk));
    };
    const hit = scene.add.rectangle(0, 0, w, h, 0, 0.001).setInteractive({ useHandCursor: true });
    const c = scene.add.container(x, y + h / 2, [g, badge, num, t, hit]) as Choice;
    c.tileH = h;
    c.mark = (s) => { state = s; draw(); return c; };
    hit.on('pointerover', () => { hover = true; draw(); });
    hit.on('pointerout', () => { hover = false; draw(); });
    hit.on('pointerup', () => onPick(i));
    if (NUM_KEYS[i]) bindKey(scene, NUM_KEYS[i], c, () => onPick(i));
    draw();
    y += h + gap;
    return c;
  });
  return tiles;
}

/** The y just below the last tile. */
export function listBottom(tiles: Choice[]): number {
  const last = tiles[tiles.length - 1];
  return last ? last.y + last.tileH / 2 : 0;
}
