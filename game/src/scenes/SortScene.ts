// classification / comparison -> notes drop down the board; send each through the right gate
// (click the gate or press its number) before it lands. A wrong gate sends it round again.
import type * as Phaser from 'phaser';
import { checkSort, hashSeed, rng, shuffle } from '../logic';
import type { SortItem } from '../spec';
import { bindKey, C, W, card, fit, NUM_KEYS, reducedMotion, text, toast, type Card } from '../theme';
import { LevelScene } from './LevelScene';

const GATE_TOP = 455;
const GATE_H = 170;
const FALL_FROM = 205;
const FALL_TO = GATE_TOP - 50;

export class SortScene extends LevelScene {
  private bins: string[] = [];
  private queue: SortItem[] = [];
  private current: { item: SortItem; c: Card; fall: Phaser.Tweens.Tween } | null = null;
  private gates: { x: number; g: Phaser.GameObjects.Graphics; count: Phaser.GameObjects.Text; n: number }[] = [];
  private left!: Phaser.GameObjects.Text;
  private gw = 0;

  constructor() { super('sort'); }

  protected instructions(): string {
    return 'Send each falling note through the gate it belongs to: click the gate or press its number.';
  }

  protected build(): void {
    const d = this.level.data;
    if (d.mechanic !== 'sort') return;
    this.bins = d.bins;
    this.queue = shuffle(d.items, rng(hashSeed(this.level.id)));
    this.current = null;
    const n = this.bins.length;
    this.gw = Math.min(250, (W - 160) / n - 28);
    this.gates = this.bins.map((b, i) => {
      const x = W / 2 + (i - (n - 1) / 2) * (this.gw + 30);
      const g = this.add.graphics();
      this.drawGate(g, x, C.chalk);
      const name = text(this, x, GATE_TOP + 66, b, 19, C.chalk, { hand: true, width: this.gw - 44, align: 'center' }).setOrigin(0.5);
      fit(name, 64, 13);
      this.add.graphics().fillStyle(C.yellow, 1).fillCircle(x, GATE_TOP - 4, 15);
      text(this, x, GATE_TOP - 4, `${i + 1}`, 15, C.boardDeep, { bold: true }).setOrigin(0.5);
      const count = text(this, x, GATE_TOP + GATE_H - 26, '', 14, C.green, { bold: true }).setOrigin(0.5);
      const zone = this.add.rectangle(x, GATE_TOP + GATE_H / 2, this.gw, GATE_H, 0, 0.001).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => this.route(i));
      if (NUM_KEYS[i]) bindKey(this, NUM_KEYS[i], zone, () => this.route(i));
      return { x, g, count, n: 0 };
    });
    this.left = text(this, W - 40, 150, '', 16, C.dim).setOrigin(1, 0);
    this.next();
  }

  /** An arch: two stone pillars, a round top, and a dark way through. */
  private drawGate(g: Phaser.GameObjects.Graphics, x: number, color: number, width = 3): void {
    const w = this.gw, l = x - w / 2, r = w / 2;
    g.clear();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(l + 2, GATE_TOP + 6, w, GATE_H, { tl: r, tr: r, bl: 6, br: 6 });
    g.fillStyle(C.stone, 1).fillRoundedRect(l, GATE_TOP, w, GATE_H, { tl: r, tr: r, bl: 6, br: 6 });
    const inset = 18;
    g.fillStyle(C.boardDeep, 1).fillRoundedRect(l + inset, GATE_TOP + inset, w - inset * 2, GATE_H - inset,
      { tl: r - inset, tr: r - inset, bl: 0, br: 0 });
    // stone joints on the pillars
    g.lineStyle(1.5, C.shadow, 0.5);
    for (let y = GATE_TOP + 70; y < GATE_TOP + GATE_H - 10; y += 28) {
      g.lineBetween(l + 2, y, l + inset - 2, y);
      g.lineBetween(l + w - inset + 2, y, l + w - 2, y);
    }
    g.lineStyle(width, color, 0.95).strokeRoundedRect(l, GATE_TOP, w, GATE_H, { tl: r, tr: r, bl: 6, br: 6 });
  }

  private next(): void {
    this.left.setText(`${this.queue.length} left to sort`);
    const item = this.queue.shift();
    if (!item) { this.finish(); return; }
    const c = card(this, W / 2, FALL_FROM, 320, 78, item.text, { seed: item.text.length, style: 'paper', size: 17 }).setDepth(10);
    c.setAngle(-2);
    const ms = reducedMotion() ? 30000 : 9000 + item.text.length * 120;
    const fall = this.tweens.add({
      targets: c, y: FALL_TO, angle: 2, duration: ms, ease: 'Linear',
      onComplete: () => {
        toast(this, W / 2, FALL_TO - 40, 'Too slow, it comes round again', C.dim);
        this.queue.push(item);
        c.destroy();
        this.current = null;
        this.next();
      },
    });
    this.current = { item, c, fall };
  }

  private route(bin: number): void {
    const cur = this.current;
    if (!cur || this.done) return;
    cur.fall.stop();
    this.current = null;
    const ok = checkSort(cur.item.group, this.bins[bin]);
    const gate = this.gates[bin];
    this.judged(ok, gate.x, GATE_TOP - 40);
    if (ok) {
      gate.n++;
      gate.count.setText(`${gate.n} in`);
      this.flash(bin, C.green);
      this.tweens.add({ targets: cur.c, x: gate.x, y: GATE_TOP + 110, scale: 0.3, alpha: 0, angle: 0, duration: 280,
        onComplete: () => { cur.c.destroy(); this.next(); } });
    } else {
      this.flash(bin, C.pink);
      cur.c.mark('wrong');
      const right = this.bins.findIndex(b => checkSort(cur.item.group, b));
      if (right >= 0) this.flash(right, C.green);
      this.queue.push(cur.item);
      this.tweens.add({ targets: cur.c, alpha: 0, duration: 400, delay: 600,
        onComplete: () => { cur.c.destroy(); this.next(); } });
    }
  }

  private flash(bin: number, color: number): void {
    const gate = this.gates[bin];
    this.drawGate(gate.g, gate.x, color, 5);
    this.time.delayedCall(700, () => this.drawGate(gate.g, gate.x, C.chalk));
  }

  protected hint(): boolean {
    if (!this.current) return false;
    const right = this.bins.findIndex(b => checkSort(this.current!.item.group, b));
    this.route(right);
    return true;
  }

  autoSolve(): void {
    // Route everything left straight into its gate. No tween is forced to finish: completing the
    // stopped fall tween fires its "too slow" handler and sends the item round again.
    const items = [...(this.current ? [this.current.item] : []), ...this.queue];
    if (this.current) { this.current.fall.stop(); this.current.c.destroy(); this.current = null; }
    this.queue = [];
    for (const it of items) {
      const gate = this.gates[this.bins.findIndex(b => checkSort(it.group, b))];
      this.judged(true, gate.x, GATE_TOP - 40);
      gate.n++;
      gate.count.setText(`${gate.n} in`);
    }
    this.finish();
  }
}
