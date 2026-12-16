// definition / argument, second game -> memory: every term (or claim) and its meaning (or
// reason) lies face down. Turn two at a time to find the pairs. A miss counts as a mistake only
// when the first card's partner had already been seen (logic.avoidableMiss): guessing is fair.
import * as Phaser from 'phaser';
import { avoidableMiss, hashSeed, pairsOf, partnerOf, rng, shuffle } from '../logic';
import { C, H, HAND, hex, W, card, reducedMotion, text, type Card } from '../theme';
import { LevelScene } from './LevelScene';

interface Tile { id: string; box: Phaser.GameObjects.Container; back: Card; front: Card; up: boolean; matched: boolean }

export class FlipScene extends LevelScene {
  private tiles = new Map<string, Tile>();
  private seen = new Set<string>();
  private first: string | null = null;
  private firstKnown = false;
  private busy = false;
  private turns = 0;
  private n = 0;
  private turnText!: Phaser.GameObjects.Text;

  constructor() { super('flip'); }

  protected instructions(): string {
    return this.level.data.mechanic === 'debate'
      ? 'Find each claim and the reason that backs it. Turn two cards at a time.'
      : 'Find each term and its meaning. Turn two cards at a time; remember what you see.';
  }

  protected build(): void {
    const d = this.level.data;
    const pairs = pairsOf(d);
    this.n = pairs.length;
    this.tiles = new Map();
    this.seen = new Set();
    this.first = null;
    this.busy = false;
    this.turns = 0;
    const ids = shuffle(pairs.flatMap((_, i) => [`L${i}`, `R${i}`]), rng(hashSeed(this.level.id + ':flip')));
    const count = ids.length;
    const cols = count <= 8 ? 4 : count <= 15 ? 5 : 6;
    const rows = Math.ceil(count / cols);
    const areaTop = 170, bottom = H - 100, gap = 18;
    const ch = Math.min(124, (bottom - areaTop - gap * (rows - 1)) / rows);
    const top = areaTop + Math.max(0, (bottom - areaTop - (ch * rows + gap * (rows - 1))) / 2);   // centre the grid
    const cw = Math.min(250, (W - 140 - gap * (cols - 1)) / cols);
    ids.forEach((id, k) => {
      const row = Math.floor(k / cols), col = k % cols;
      const inRow = Math.min(cols, count - row * cols);
      const x = W / 2 + (col - (inRow - 1) / 2) * (cw + gap);
      const y = top + ch / 2 + row * (ch + gap);
      const i = Number(id.slice(1));
      const isLeft = id[0] === 'L';
      const front = card(this, 0, 0, cw, ch, pairs[i][isLeft ? 0 : 1],
        { seed: k + 300, style: isLeft ? 'slate' : 'paper', size: isLeft ? 18 : 15, bold: isLeft });
      front.setVisible(false);
      const back = card(this, 0, 0, cw, ch, '?', { seed: k + 200, style: 'slate', size: 44 });
      back.label.setFontFamily(HAND).setColor(hex(C.yellow));
      const pattern = this.add.graphics();
      pattern.lineStyle(1.5, C.yellow, 0.25).strokeRoundedRect(-cw / 2 + 10, -ch / 2 + 10, cw - 20, ch - 20, 8);
      back.addAt(pattern, 1);
      const box = this.add.container(x, y, [back, front]);
      back.hit.on('pointerup', () => this.flip(id));
      this.tiles.set(id, { id, box, back, front, up: false, matched: false });
    });
    this.turnText = text(this, W - 40, 140, 'Turns 0', 16, C.dim).setOrigin(1, 0);
  }

  /** Turn a card face up or down, with a quick squash so it reads as a flip. */
  private turn(t: Tile, up: boolean, instant = false): void {
    t.up = up;
    if (instant || reducedMotion()) {
      t.back.setVisible(!up);
      t.front.setVisible(up);
      return;
    }
    this.tweens.add({
      targets: t.box, scaleX: 0, duration: 110, ease: 'Quad.easeIn',
      onComplete: () => {
        t.back.setVisible(!up);
        t.front.setVisible(up);
        this.tweens.add({ targets: t.box, scaleX: 1, duration: 110, ease: 'Quad.easeOut' });
      },
    });
  }

  private flip(id: string): void {
    const t = this.tiles.get(id);
    if (!t || this.done || this.busy || t.up || t.matched) return;
    this.turn(t, true);
    if (this.first === null) {
      this.first = id;
      this.firstKnown = avoidableMiss(this.seen, id);
      this.seen.add(id);
      t.front.mark('selected');
      return;
    }
    const first = this.tiles.get(this.first)!;
    const knew = this.firstKnown;
    this.first = null;
    this.seen.add(id);
    this.turns++;
    this.turnText.setText(`Turns ${this.turns}`);
    if (partnerOf(first.id) === id) {
      this.match(first, t, false);
    } else {
      // A blind guess is not judged at all; a miss the player could have avoided is a mistake.
      if (knew) this.judged(false, t.box.x, t.box.y - 70);
      first.front.mark('wrong');
      t.front.mark('wrong');
      this.busy = true;
      this.time.delayedCall(950, () => {
        first.front.mark('idle');
        t.front.mark('idle');
        this.turn(first, false);
        this.turn(t, false);
        this.busy = false;
      });
    }
  }

  private match(a: Tile, b: Tile, quiet: boolean): void {
    a.matched = b.matched = true;
    a.front.mark('locked');
    b.front.mark('locked');
    if (!quiet) this.judged(true, b.box.x, b.box.y - 70);
    if ([...this.tiles.values()].every(x => x.matched)) this.time.delayedCall(450, () => this.finish());
  }

  protected hint(): boolean {
    if (this.busy) return false;
    // Finish the open pair if one card is up; otherwise show a whole pair.
    const open = this.first ? this.tiles.get(this.first)! : [...this.tiles.values()].find(t => !t.matched);
    if (!open) return false;
    const mate = this.tiles.get(partnerOf(open.id))!;
    this.first = null;
    this.turn(open, true);
    this.turn(mate, true);
    this.seen.add(open.id).add(mate.id);
    this.match(open, mate, true);
    return true;
  }

  autoSolve(): void {
    this.first = null;
    this.busy = false;
    for (let i = 0; i < this.n; i++) {
      const a = this.tiles.get(`L${i}`)!, b = this.tiles.get(`R${i}`)!;
      if (a.matched) continue;
      this.turn(a, true, true);
      this.turn(b, true, true);
      this.match(a, b, false);
    }
  }
}
