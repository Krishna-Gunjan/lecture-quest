// definition -> doors and notes: each door (a term) opens for the note with its meaning.
// argument -> claims and reasons: back each claim with the reason the lecture gives.
import { checkPair, hashSeed, pairsOf, rng, scramble } from '../logic';
import { C, H, card, chalkLine, shake, text, type Card } from '../theme';
import { LevelScene } from './LevelScene';
import { hitTest, makeMovable } from './drag';

export class PairScene extends LevelScene {
  private lefts: Card[] = [];
  private rights: Card[] = [];
  private rightHome: { x: number; y: number }[] = [];
  private matched = new Set<number>();
  private selected = -1;
  private n = 0;

  constructor() { super('pair'); }

  protected instructions(): string {
    return this.level.data.mechanic === 'debate'
      ? 'Back each claim with the reason the lecture gives: drag a reason onto its claim, or click one then the other.'
      : 'Open each door with its meaning: drag a note onto its door, or click the note and then the door.';
  }

  protected build(): void {
    const d = this.level.data;
    const pairs = pairsOf(d);
    this.n = pairs.length;
    this.matched = new Set();
    this.selected = -1;
    const debate = d.mechanic === 'debate';
    const top = 210, rowH = Math.min(88, (H - 300) / this.n);
    const ch = rowH - 14;
    const lx = 290, rx = 870, lw = debate ? 420 : 340, rw = 520;
    text(this, lx, top - 46, debate ? 'Claim' : 'Door', 17, C.dim, { hand: true }).setOrigin(0.5);
    text(this, rx, top - 46, debate ? 'The lecture\'s reason' : 'Meaning', 17, C.dim, { hand: true }).setOrigin(0.5);

    this.lefts = pairs.map(([l], i) => {
      const c = card(this, lx, top + 20 + i * rowH, lw, ch, l, { seed: i + 70, size: 18, style: debate ? 'slate' : 'door' });
      c.hit.on('pointerup', () => this.tryPair(this.selected, i));
      return c;
    });
    const order = scramble(pairs.map((_, i) => i), rng(hashSeed(this.level.id)));
    this.rights = [];
    this.rightHome = [];
    order.forEach((idx, row) => {
      const home = { x: rx, y: top + 20 + row * rowH };
      this.rightHome[idx] = home;
      const c = card(this, home.x, home.y, rw, ch, pairs[idx][1], { seed: idx + 90, size: 16, style: 'paper' }).setDepth(5);
      this.rights[idx] = c;
      makeMovable(this, c, {
        canMove: () => !this.matched.has(idx) && !this.done,
        onClick: () => this.select(idx),
        onDrop: (x, y) => {
          const left = this.lefts.findIndex(lc => hitTest(x, y, lc.x, lc.y, lw, ch + 8));
          if (left >= 0) this.tryPair(idx, left); else this.back(idx);
        },
      });
    });
  }

  private select(i: number): void {
    if (this.selected >= 0 && !this.matched.has(this.selected)) this.rights[this.selected].mark('idle');
    this.selected = this.selected === i ? -1 : i;
    if (this.selected >= 0) this.rights[i].mark('selected');
  }

  private back(i: number): void {
    this.tweens.add({ targets: this.rights[i], x: this.rightHome[i].x, y: this.rightHome[i].y, duration: 160 });
  }

  private tryPair(rightIdx: number, leftIdx: number): void {
    if (rightIdx < 0 || this.done || this.matched.has(rightIdx)) return;
    if (this.matched.has(leftIdx)) { this.back(rightIdx); return; }
    const ok = checkPair(leftIdx, rightIdx);
    const l = this.lefts[leftIdx], r = this.rights[rightIdx];
    this.judged(ok, l.x, l.y - 30);
    this.selected = -1;
    if (ok) {
      this.matched.add(rightIdx);
      l.mark('locked');
      r.mark('locked');
      this.tweens.add({ targets: r, x: this.rightHome[rightIdx].x, y: l.y, duration: 160 });
      const g = this.add.graphics();
      chalkLine(g, l.x + l.cardW / 2, l.y, this.rightHome[rightIdx].x - r.cardW / 2, l.y, C.green, 3, rightIdx + 5);
      // Rows swap so the matched meaning sits beside its term.
      const displaced = this.rights.findIndex((_, k) => k !== rightIdx && !this.matched.has(k) && Math.abs(this.rightHome[k].y - l.y) < 2);
      if (displaced >= 0) {
        this.rightHome[displaced] = { ...this.rightHome[rightIdx] };
        this.back(displaced);
      }
      this.rightHome[rightIdx] = { x: this.rightHome[rightIdx].x, y: l.y };
      if (this.matched.size === this.n) this.time.delayedCall(400, () => this.finish());
    } else {
      r.mark('wrong');
      shake(this, l);
      this.back(rightIdx);
      this.time.delayedCall(500, () => !this.matched.has(rightIdx) && r.mark('idle'));
    }
  }

  protected hint(): boolean {
    for (let i = 0; i < this.n; i++) {
      if (!this.matched.has(i)) {
        this.tryPair(i, i);   // a right pair: never counts as a mistake
        return true;
      }
    }
    return false;
  }

  autoSolve(): void {
    for (let i = 0; i < this.n; i++) this.tryPair(i, i);
  }
}
