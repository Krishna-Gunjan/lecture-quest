// classification / comparison, second game -> bubbles: every item floats in a bubble. Each
// round names one group; pop every bubble that belongs to it and leave the rest. The gates game
// asks "where does this go?"; this one asks "which of these are X?".
import * as Phaser from 'phaser';
import { checkSort, hashSeed, rng, shuffle } from '../logic';
import type { SortItem } from '../spec';
import { C, H, W, drawIcon, fit, reducedMotion, shake, text, toast } from '../theme';
import { LevelScene } from './LevelScene';

interface Bubble { item: SortItem; box: Phaser.GameObjects.Container; ring: Phaser.GameObjects.Graphics; popped: boolean; r: number }

export class BubbleScene extends LevelScene {
  private bins: string[] = [];
  private round = 0;
  private bubbles: Bubble[] = [];
  private banner!: Phaser.GameObjects.Container;
  private chips!: Phaser.GameObjects.Container;

  constructor() { super('bubbles'); }

  protected instructions(): string {
    return 'Pop every bubble that belongs to the group named in the round. Leave the others floating.';
  }

  protected build(): void {
    const d = this.level.data;
    if (d.mechanic !== 'sort') return;
    this.bins = d.bins;
    this.round = 0;
    const items = shuffle(d.items, rng(hashSeed(this.level.id + ':bubbles')));
    const n = items.length;
    const r = n <= 4 ? 100 : n <= 6 ? 86 : n <= 9 ? 74 : n <= 12 ? 64 : 54;
    const cols = Math.min(n, Math.floor((W - 120) / (r * 2 + 18)));
    const rows = Math.ceil(n / cols);
    const areaTop = 250, bottom = H - 96;
    const rowGap = rows > 1 ? Math.min(r * 2 + 10, (bottom - areaTop - r * 2) / (rows - 1)) : 0;
    const top = areaTop + Math.max(0, (bottom - areaTop - (r * 2 + (rows - 1) * rowGap)) / 2);   // centre the field
    const rand = rng(hashSeed(this.level.id + ':float'));
    this.bubbles = items.map((item, k) => {
      const row = Math.floor(k / cols), col = k % cols;
      const inRow = Math.min(cols, n - row * cols);
      const x = W / 2 + (col - (inRow - 1) / 2) * (r * 2 + 18) + (row % 2 ? r * 0.35 : 0);
      const y = top + r + row * rowGap + (rand() - 0.5) * 14;
      const g = this.add.graphics();
      g.fillStyle(C.chalk, 0.06).fillCircle(0, 0, r);
      g.lineStyle(2.5, C.chalk, 0.75).strokeCircle(0, 0, r);
      g.lineStyle(4, 0xffffff, 0.35).beginPath().arc(0, 0, r - 10, Math.PI * 1.1, Math.PI * 1.45).strokePath();
      g.fillStyle(0xffffff, 0.5).fillCircle(-r * 0.5, -r * 0.55, 4);
      const ring = this.add.graphics();
      const t = text(this, 0, 0, item.text, r > 90 ? 18 : r > 70 ? 16 : 14, C.chalk, { width: r * 1.5, align: 'center', bold: true }).setOrigin(0.5);
      fit(t, r * 1.35, 10);
      const hit = this.add.circle(0, 0, r, 0, 0.001).setInteractive({ useHandCursor: true });
      const box = this.add.container(x, y, [g, ring, t, hit]);
      const b: Bubble = { item, box, ring, popped: false, r };
      hit.on('pointerup', () => this.tap(b));
      if (!reducedMotion()) {
        this.tweens.add({ targets: box, y: y - 8 - rand() * 6, duration: 1700 + rand() * 900, yoyo: true, repeat: -1,
          ease: 'Sine.easeInOut', delay: rand() * 800 });
      }
      return b;
    });
    this.banner = this.add.container(W / 2, 196);
    this.chips = this.add.container(W - 40, 150);
    this.showRound();
  }

  /** The round's group on a plate, and every group as a chip (done ones ticked). */
  private showRound(): void {
    this.banner.removeAll(true);
    const name = this.bins[this.round];
    const g = this.add.graphics();
    const label = text(this, 0, 0, 'Pop every', 18, C.dim).setOrigin(1, 0.5);
    const word = text(this, 0, 0, name, 28, C.boardDeep, { hand: true }).setOrigin(0, 0.5);
    const w = word.width + 44;
    label.setX(-w / 2 - 12);
    word.setX(-w / 2 + 22);
    g.fillStyle(C.shadow, 0.45).fillRoundedRect(-w / 2 + 2, -22, w, 52, 26);
    g.fillStyle(C.yellow, 1).fillRoundedRect(-w / 2, -26, w, 52, 26);
    this.banner.add([g, label, word]);
    this.banner.setX(W / 2 + (label.width + 12) / 2);

    this.chips.removeAll(true);
    let x = 0;
    for (let i = this.bins.length - 1; i >= 0; i--) {
      const done = i < this.round, now = i === this.round;
      const t = text(this, x, 0, this.bins[i], 14, done ? C.green : now ? C.yellow : C.dim, { bold: now }).setOrigin(1, 0.5);
      const cg = this.add.graphics();
      if (done) drawIcon(cg, 'check', x - t.width - 12, 0, 14, C.green);
      this.chips.add([t, cg]);
      x -= t.width + (done ? 34 : 20);
    }
  }

  private belongs(b: Bubble): boolean {
    return checkSort(b.item.group, this.bins[this.round]);
  }

  private tap(b: Bubble): void {
    if (this.done || b.popped) return;
    if (this.belongs(b)) {
      this.judged(true, b.box.x, b.box.y - b.r - 10);
      this.pop(b);
    } else {
      this.judged(false, b.box.x, b.box.y - b.r - 10);
      b.ring.clear().lineStyle(4, C.pink, 1).strokeCircle(0, 0, b.r);
      shake(this, b.box);
      this.time.delayedCall(600, () => b.box.active && b.ring.clear());
    }
  }

  /** Burst the bubble; when the round's last one goes, move to the next group. */
  private pop(b: Bubble, instant = false): void {
    b.popped = true;
    this.tweens.killTweensOf(b.box);
    if (instant || reducedMotion()) b.box.destroy();
    else {
      const bits = this.add.graphics().setPosition(b.box.x, b.box.y);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        bits.fillStyle(C.green, 1).fillCircle(Math.cos(a) * b.r * 0.9, Math.sin(a) * b.r * 0.9, 4);
      }
      this.tweens.add({ targets: bits, scale: 1.5, alpha: 0, duration: 380, onComplete: () => bits.destroy() });
      this.tweens.add({ targets: b.box, scale: 1.25, alpha: 0, duration: 200, onComplete: () => b.box.destroy() });
    }
    if (this.bubbles.some(x => !x.popped && this.belongs(x))) return;
    if (!instant) toast(this, W / 2, 250, `Every ${this.bins[this.round]} found`, C.green);
    this.round++;
    if (this.round >= this.bins.length) {
      if (instant) this.finish(); else this.time.delayedCall(500, () => this.finish());
    } else this.showRound();
  }

  protected hint(): boolean {
    const b = this.bubbles.find(x => !x.popped && this.belongs(x));
    if (!b || this.done) return false;
    this.pop(b);
    return true;
  }

  autoSolve(): void {
    while (!this.done && this.round < this.bins.length) {
      const b = this.bubbles.find(x => !x.popped && this.belongs(x));
      if (!b) break;
      this.judged(true, 0, 0);
      this.pop(b, true);
    }
  }
}
