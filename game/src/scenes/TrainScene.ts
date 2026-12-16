// sequence / timeline, second game -> the train: couple the cars one at a time, always picking
// the step (or event) that comes next. Unlike the bridge, every pick is judged at once, so it
// tests "what follows this?" rather than the whole order at the end.
import type * as Phaser from 'phaser';
import { hashSeed, orderItems, rng, scramble } from '../logic';
import { bindKey, C, W, card, chalkLine, hex, NUM_KEYS, reducedMotion, shake, text, type Card } from '../theme';
import { LevelScene } from './LevelScene';

const TRACK_Y = 330;

export class TrainScene extends LevelScene {
  private labels: string[] = [];
  private whens: string[] = [];
  private cars: Card[] = [];
  private yardOrder: number[] = [];
  private coupled = 0;
  private train!: Phaser.GameObjects.Container;
  private cw = 0;
  private ch = 84;
  private leaving = false;

  constructor() { super('train'); }

  protected instructions(): string {
    return this.level.data.mechanic === 'timeline'
      ? 'Couple the cars in time order: pick the event that comes next, earliest first.'
      : 'Couple the cars in order: pick the step that comes next after the last car.';
  }

  protected build(): void {
    const d = this.level.data;
    ({ labels: this.labels, whens: this.whens } = orderItems(d));
    const n = this.labels.length;
    this.coupled = 0;
    this.leaving = false;
    this.cw = Math.min(176, Math.floor((W - 300) / n) - 12);

    // track: two rails on sleepers, the full width of the board
    const g = this.add.graphics();
    const railY = TRACK_Y + this.ch / 2 + 22;
    for (let x = 30; x < W - 30; x += 34) g.fillStyle(C.woodDark, 1).fillRect(x, railY - 4, 20, 16);
    chalkLine(g, 20, railY, W - 20, railY, C.dim, 3, 5);
    chalkLine(g, 20, railY + 8, W - 20, railY + 8, C.dim, 2, 6, 0.6);

    this.train = this.add.container(0, 0).setDepth(6);
    this.train.add(this.locomotive(120, TRACK_Y));

    // the yard: every car, shuffled, with its number key
    text(this, W / 2, 470, 'The yard', 16, C.dim, { hand: true }).setOrigin(0.5);
    this.yardOrder = scramble(this.labels.map((_, i) => i), rng(hashSeed(this.level.id + ':train')));
    this.cars = [];
    this.yardOrder.forEach((idx, k) => {
      const x = W / 2 + (k - (n - 1) / 2) * (this.cw + 18);
      const c = card(this, x, 560, this.cw, this.ch, this.labels[idx], { seed: idx + 40, style: 'wood', size: 15 }).setDepth(5);
      this.wheels(c);
      const badge = this.add.graphics();
      badge.fillStyle(C.yellow, 1).fillCircle(-this.cw / 2 + 4, -this.ch / 2 + 4, 12);
      const num = text(this, -this.cw / 2 + 4, -this.ch / 2 + 4, `${k + 1}`, 13, C.boardDeep, { bold: true }).setOrigin(0.5);
      c.add([badge, num]);
      c.setData('badge', [badge, num]);
      c.hit.on('pointerup', () => this.pick(idx));
      if (NUM_KEYS[k]) bindKey(this, NUM_KEYS[k], c, () => this.pick(idx));
      this.cars[idx] = c;
    });
  }

  /** The engine: cab, boiler, chimney, cow-catcher and wheels. */
  private locomotive(x: number, y: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    const b = y + this.ch / 2;
    g.fillStyle(C.shadow, 0.4).fillRoundedRect(x - 88, y - 26, 176, this.ch / 2 + 30, 10);
    g.fillStyle(C.yellow, 1).fillRoundedRect(x - 90, y - 30, 70, this.ch / 2 + 30, 8);          // cab
    g.fillStyle(C.boardDeep, 1).fillRoundedRect(x - 78, y - 20, 46, 26, 5);                       // window
    g.fillStyle(C.yellow, 0.85).fillRoundedRect(x - 24, y - 2, 104, b - y + 2, { tl: 4, tr: 24, bl: 4, br: 4 });  // boiler
    g.fillStyle(C.woodDark, 1).fillRect(x + 36, y - 28, 18, 28);                                  // chimney
    g.fillStyle(C.woodDark, 1).fillRect(x + 30, y - 34, 30, 8);
    g.fillStyle(C.chalk, 0.25).fillCircle(x + 50, y - 50, 10).fillCircle(x + 66, y - 66, 14);    // steam
    g.fillStyle(C.dim, 1).fillTriangle(x + 80, b - 18, x + 98, b + 8, x + 80, b + 8);            // cow-catcher
    for (const wx of [x - 64, x - 8, x + 44]) {
      g.fillStyle(C.ink, 1).fillCircle(wx, b + 8, 13);
      g.lineStyle(2, C.dim, 1).strokeCircle(wx, b + 8, 13);
    }
    return g.setScale(-1, 1).setX(2 * x);   // mirrored to face left: the cars couple behind it, reading left to right
  }

  private wheels(c: Card): void {
    const g = this.add.graphics();
    for (const wx of [-this.cw / 2 + 24, this.cw / 2 - 24]) {
      g.fillStyle(C.ink, 1).fillCircle(wx, this.ch / 2 + 9, 10);
      g.lineStyle(2, C.dim, 1).strokeCircle(wx, this.ch / 2 + 9, 10);
    }
    c.addAt(g, 0);
  }

  private slotX(i: number): number {
    return 230 + i * (this.cw + 14) + this.cw / 2;
  }

  private pick(idx: number, quiet = false): void {
    if (this.done || this.leaving || idx < this.coupled) return;
    const c = this.cars[idx];
    if (idx === this.coupled) {
      if (!quiet) this.judged(true, c.x, c.y - 60);
      this.couple(idx);
    } else {
      this.judged(false, c.x, c.y - 60);
      c.mark('wrong');
      shake(this, c);
      this.time.delayedCall(550, () => c.active && c.mark('idle'));
    }
  }

  /** Move a car onto the track behind the last one. `instant` skips the roll (debug solve). */
  private couple(idx: number, instant = false): void {
    const c = this.cars[idx];
    this.coupled++;
    (c.getData('badge') as Phaser.GameObjects.GameObject[]).forEach(o => o.destroy());
    c.mark('locked');
    c.hit.disableInteractive();
    const x = this.slotX(idx);
    this.tweens.add({
      targets: c, x, y: TRACK_Y, duration: instant || reducedMotion() ? 0 : 320, ease: 'Cubic.easeOut',
      onComplete: () => {
        this.train.add(c);
        const coupler = this.add.graphics();
        coupler.fillStyle(C.dim, 1).fillRect(x - this.cw / 2 - 14, TRACK_Y + this.ch / 2 - 10, 14, 5);
        this.train.add(coupler);
        if (this.whens[idx]) {
          const tag = text(this, x, TRACK_Y - this.ch / 2 - 22, this.whens[idx], 17, C.cyan, { hand: true }).setOrigin(0.5);
          tag.setStroke(hex(C.boardDeep), 4);
          this.train.add(tag);
        }
        if (this.coupled === this.labels.length) this.depart();
      },
    });
  }

  private depart(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.tweens.add({ targets: this.train, x: -(W + 200), duration: reducedMotion() ? 1 : 1600, ease: 'Quad.easeIn',
      onComplete: () => this.finish() });
  }

  protected hint(): boolean {
    if (this.coupled >= this.labels.length || this.leaving) return false;
    this.pick(this.coupled, true);
    return true;
  }

  autoSolve(): void {
    while (this.coupled < this.labels.length) {
      this.judged(true, 0, 0);
      this.couple(this.coupled, true);
    }
  }
}
