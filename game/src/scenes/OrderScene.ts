// sequence -> a bridge across a gap: lay the steps (wooden planks) in the order they happen,
// then test it. timeline -> stepping stones across a river: set events in time order; each
// stone shows its date once it holds.
import { checkOrder, hashSeed, orderItems, rng, scramble } from '../logic';
import { C, W, card, chalkLine, dashedOutline, text, type Button, type Card } from '../theme';
import { LevelScene } from './LevelScene';
import { hitTest, makeMovable } from './drag';
import { Hero } from '../cast/actors';

interface Slot { x: number; y: number; card: number }

const DECK_Y = 330;

export class OrderScene extends LevelScene {
  private labels: string[] = [];
  private whens: string[] = [];
  private cards: Card[] = [];
  private home: { x: number; y: number }[] = [];
  private slots: Slot[] = [];
  private locked = new Set<number>();
  private selected = -1;
  private testBtn!: Button;
  private river = false;
  private cw = 0;
  private ch = 0;

  constructor() { super('order'); }

  protected instructions(): string {
    return this.level.data.mechanic === 'timeline'
      ? 'Set the stones in time order, earliest on the left, then cross the river.'
      : 'Lay the planks in the order the steps happen, then test the bridge.';
  }

  protected build(): void {
    const d = this.level.data;
    this.river = d.mechanic === 'timeline';
    ({ labels: this.labels, whens: this.whens } = orderItems(d));
    const n = this.labels.length;
    this.locked = new Set();
    this.selected = -1;
    this.cw = Math.min(196, Math.floor((W - 260) / n) - 14);
    this.ch = this.river ? 104 : 92;
    const gapL = 120, gapR = W - 120;
    this.drawScenery(gapL, gapR);

    const span = (gapR - gapL) / n;
    this.slots = this.labels.map((_, i) => {
      const sx = gapL + span * (i + 0.5);
      const sg = this.add.graphics();
      dashedOutline(sg, sx, DECK_Y, this.cw, this.ch, C.dim, this.river);
      if (!this.river) text(this, sx, DECK_Y + this.ch / 2 + 30, `${i + 1}`, 15, C.dim, { bold: true }).setOrigin(0.5, 0);
      const zone = this.add.rectangle(sx, DECK_Y, this.cw, this.ch, 0x000000, 0.001).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => this.clickSlot(i));
      return { x: sx, y: DECK_Y, card: -1 };
    });

    const order = scramble(this.labels.map((_, i) => i), rng(hashSeed(this.level.id)));
    const perRow = Math.min(n, 7);   // one row up to seven: a second row would meet the footer
    this.cards = [];
    this.home = [];
    order.forEach((cardIdx, k) => {
      const row = Math.floor(k / perRow), col = k % perRow;
      const inRow = Math.min(perRow, n - row * perRow);
      const hx = W / 2 + (col - (inRow - 1) / 2) * (this.cw + 22);
      const hy = 545 + row * (this.ch + 14);
      this.home[cardIdx] = { x: hx, y: hy };
      const c = card(this, hx, hy, this.cw, this.ch, this.labels[cardIdx],
        { seed: cardIdx + 3, style: this.river ? 'stone' : 'wood', size: 16 }).setDepth(5);
      this.cards[cardIdx] = c;
      makeMovable(this, c, {
        canMove: () => !this.locked.has(cardIdx) && !this.done,
        onClick: () => this.select(cardIdx),
        onDrop: (x, y2) => {
          const slot = this.slots.findIndex(s => hitTest(x, y2, s.x, s.y, this.cw + 10, this.ch + 10));
          if (slot >= 0) this.place(cardIdx, slot); else this.toHome(cardIdx);
        },
      });
    });
    this.testBtn = this.action(this.river ? 'Cross the river' : 'Test the bridge', () => this.test(), {
      key: 'ENTER',
      whyDisabled: () => {
        const left = this.slots.filter(x => x.card < 0).length;
        if (!left || this.done) return null;
        const what = this.river ? (left === 1 ? 'stone' : 'stones') : (left === 1 ? 'plank' : 'planks');
        return `${this.river ? 'Set' : 'Lay'} ${left} more ${what} first`;
      },
    });
    this.testBtn.setEnabled(false);
  }

  /** Cliffs and a rope bridge frame, or two banks and a river. */
  private drawScenery(gapL: number, gapR: number): void {
    const g = this.add.graphics();
    if (this.river) {
      // the river runs through the row of stones; grassy banks on each side
      const top = DECK_Y - this.ch / 2 - 10, bottom = DECK_Y + this.ch / 2 + 30;
      g.fillStyle(C.cyan, 0.1).fillRect(14, top, W - 28, bottom - top);
      for (let i = 0; i < 5; i++) {
        const wy = top + 14 + i * ((bottom - top - 20) / 4);
        for (let x = 30 + (i % 2) * 34; x < W - 60; x += 74) chalkLine(g, x, wy, x + 32, wy + 3, C.cyan, 2, x + i, 0.4);
      }
      g.fillStyle(0x2b3a2f, 1).fillRoundedRect(14, top - 6, gapL - 30, bottom - top + 12, { tl: 0, tr: 16, bl: 0, br: 16 });
      g.fillRoundedRect(gapR + 16, top - 6, W - 14 - gapR - 16, bottom - top + 12, { tl: 16, tr: 0, bl: 16, br: 0 });
      chalkLine(g, gapL - 16, top, gapL - 16, bottom, C.green, 3, 11);
      chalkLine(g, gapR + 16, top, gapR + 16, bottom, C.green, 3, 13);
      text(this, (14 + gapL - 16) / 2, DECK_Y, 'earliest', 15, C.dim, { hand: true }).setOrigin(0.5);
      text(this, (gapR + 16 + W - 14) / 2, DECK_Y, 'latest', 15, C.dim, { hand: true }).setOrigin(0.5);
      return;
    }
    const ground = DECK_Y + this.ch / 2 + 6;
    // two cliffs with chalk edges, rope rails sagging across the gap, posts at each end
    g.fillStyle(0x2c3431, 1);
    g.fillRoundedRect(14, ground, gapL - 18, 150, { tl: 0, tr: 14, bl: 0, br: 0 });
    g.fillRoundedRect(gapR + 4, ground, W - 14 - gapR - 4, 150, { tl: 14, tr: 0, bl: 0, br: 0 });
    chalkLine(g, 14, ground, gapL - 6, ground, C.chalk, 3, 11);
    chalkLine(g, gapR + 6, ground, W - 14, ground, C.chalk, 3, 13);
    for (const off of [-this.ch / 2 - 18, this.ch / 2 + 10]) {
      g.lineStyle(3, C.woodLight, 0.9);
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, x = gapL - 8 + (gapR - gapL + 16) * t;
        const y = DECK_Y + off + Math.sin(t * Math.PI) * 16;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokePath();
    }
    g.fillStyle(C.woodDark, 1);
    for (const x of [gapL - 14, gapR + 2]) g.fillRoundedRect(x, DECK_Y - this.ch / 2 - 30, 12, this.ch + 40, 4);
    text(this, (14 + gapL) / 2, ground + 14, 'start', 15, C.dim, { hand: true }).setOrigin(0.5, 0);
    text(this, (gapR + W - 14) / 2, ground + 14, 'end', 15, C.dim, { hand: true }).setOrigin(0.5, 0);
  }

  private select(i: number): void {
    if (this.selected >= 0 && !this.locked.has(this.selected)) this.cards[this.selected].mark('idle');
    this.selected = this.selected === i ? -1 : i;
    if (this.selected >= 0) this.cards[i].mark('selected');
  }

  private clickSlot(slot: number): void {
    if (this.selected >= 0) {
      this.place(this.selected, slot);
      this.selected = -1;
    }
  }

  private place(cardIdx: number, slot: number): void {
    if (this.locked.has(cardIdx)) return; // a laid plank stays where it is
    const s = this.slots[slot];
    if (s.card >= 0 && this.locked.has(s.card)) { this.toHome(cardIdx); return; }
    const from = this.slots.findIndex(x => x.card === cardIdx);
    if (from >= 0) this.slots[from].card = -1;
    if (s.card >= 0) {
      const other = s.card;
      if (from >= 0) { this.slots[from].card = other; this.move(other, this.slots[from].x, this.slots[from].y); }
      else this.toHome(other);
    }
    s.card = cardIdx;
    this.cards[cardIdx].mark('idle');
    this.move(cardIdx, s.x, s.y);
    this.testBtn.setEnabled(this.slots.every(x => x.card >= 0));
  }

  private toHome(cardIdx: number): void {
    if (this.locked.has(cardIdx)) return;
    const from = this.slots.findIndex(x => x.card === cardIdx);
    if (from >= 0) this.slots[from].card = -1;
    this.cards[cardIdx].mark('idle');
    this.move(cardIdx, this.home[cardIdx].x, this.home[cardIdx].y);
    this.testBtn.setEnabled(false);
  }

  private move(cardIdx: number, x: number, y: number): void {
    this.tweens.add({ targets: this.cards[cardIdx], x, y, duration: 160, ease: 'Cubic.easeOut' });
  }

  private lock(slot: number): void {
    const cardIdx = this.slots[slot].card;
    this.locked.add(cardIdx);
    this.cards[cardIdx].mark('locked');
    if (this.whens[cardIdx]) {
      const tag = text(this, this.slots[slot].x, this.slots[slot].y - this.ch / 2 - 24, this.whens[cardIdx], 17, C.cyan,
        { hand: true }).setOrigin(0.5);
      tag.setAlpha(0);
      this.tweens.add({ targets: tag, alpha: 1, y: tag.y - 4, duration: 240 });
    }
  }

  private test(): void {
    if (this.done || !this.slots.every(s => s.card >= 0)) return;
    const result = checkOrder(this.slots.map(s => s.card));
    result.forEach((ok, slot) => {
      const cardIdx = this.slots[slot].card;
      if (this.locked.has(cardIdx)) return;
      this.judged(ok, this.slots[slot].x, this.slots[slot].y - 70);
      if (ok) this.lock(slot); else this.toHome(cardIdx);
    });
    if (result.every(Boolean)) this.cross();
  }

  private cross(): void {
    const walker = new Hero(this, 60, DECK_Y - this.ch / 2 + 2, { scale: 0.85 }).setDepth(30);
    walker.steer(1, 0);
    this.tweens.add({ targets: walker, x: W - 60, duration: 1600, ease: 'Sine.easeInOut', onComplete: () => { walker.cheer(); this.finish(); } });
  }

  protected hint(): boolean {
    const slot = this.slots.findIndex(s => !this.locked.has(s.card) || s.card < 0);
    if (slot < 0) return false;
    this.place(slot, slot);
    this.lock(slot);
    if (this.slots.every(s => s.card >= 0 && this.locked.has(s.card))) this.cross();
    return true;
  }

  autoSolve(): void {
    this.labels.forEach((_, i) => { if (!this.locked.has(i)) this.place(i, i); });
    this.test();
  }
}
