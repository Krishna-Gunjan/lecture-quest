// system, second game -> the gauge test: one lever at a time. Pull it and call which way its
// gauge swings. The machine game asks the player to find the links; this one gives each link
// and asks for its direction, so it trains "more of this means more or less of that".
import * as Phaser from 'phaser';
import { hashSeed, rng, shuffle } from '../logic';
import type { Link } from '../spec';
import { answerTile, C, W, card, drawIcon, hex, reducedMotion, text, type Card } from '../theme';
import { LevelScene } from './LevelScene';

const STAGE_Y = 330;
const LEVER_X = 330;
const GAUGE_X = 950;
const SWING = 62; // degrees the needle turns for "up" (right) or "down" (left)

export class GaugeScene extends LevelScene {
  private tests: Link[] = [];
  private at = 0;
  private answered = false;
  private stick!: Phaser.GameObjects.Graphics;
  private needle!: Phaser.GameObjects.Graphics;
  private causeCard: Card | null = null;
  private effectCard: Card | null = null;
  private counter!: Phaser.GameObjects.Text;
  private log!: Phaser.GameObjects.Container;
  private logged = 0;

  constructor() { super('gauges'); }

  protected instructions(): string {
    return 'Pull each lever and call the gauge: does its effect go up or down?';
  }

  protected build(): void {
    const d = this.level.data;
    if (d.mechanic !== 'causal') return;
    this.tests = shuffle(d.links, rng(hashSeed(this.level.id + ':gauges')));
    this.at = 0;
    this.logged = 0;
    this.answered = false;

    // the lever on its base
    const base = this.add.graphics();
    base.fillStyle(C.shadow, 0.45).fillRoundedRect(LEVER_X - 62, STAGE_Y + 38, 124, 30, 10);
    base.fillStyle(C.stone, 1).fillRoundedRect(LEVER_X - 64, STAGE_Y + 34, 128, 30, 10);
    base.fillStyle(C.stoneLight, 1).fillRoundedRect(LEVER_X - 64, STAGE_Y + 34, 128, 8, { tl: 10, tr: 10, bl: 0, br: 0 });
    this.stick = this.add.graphics().setPosition(LEVER_X, STAGE_Y + 40);
    this.stick.lineStyle(10, C.dim, 1).lineBetween(0, 0, 0, -110);
    this.stick.fillStyle(C.yellow, 1).fillCircle(0, -118, 17);
    this.stick.setAngle(-28);

    // the gauge face
    const face = this.add.graphics();
    const R = 112;
    face.fillStyle(C.shadow, 0.45).fillCircle(GAUGE_X + 2, STAGE_Y + 8, R);
    face.fillStyle(C.paper, 1).fillCircle(GAUGE_X, STAGE_Y, R);
    face.lineStyle(6, C.stone, 1).strokeCircle(GAUGE_X, STAGE_Y, R);
    for (let k = -6; k <= 6; k++) {
      const a = Phaser.Math.DegToRad(-90 + k * (SWING / 5));
      const long = k % 3 === 0;
      face.lineStyle(long ? 3 : 2, C.ink, 0.85)
        .lineBetween(GAUGE_X + Math.cos(a) * (R - (long ? 26 : 18)), STAGE_Y + Math.sin(a) * (R - (long ? 26 : 18)),
          GAUGE_X + Math.cos(a) * (R - 10), STAGE_Y + Math.sin(a) * (R - 10));
    }
    drawIcon(face, 'down', GAUGE_X - 70, STAGE_Y - 34, 22, C.pink);
    drawIcon(face, 'up', GAUGE_X + 70, STAGE_Y - 34, 22, C.green);
    this.needle = this.add.graphics().setPosition(GAUGE_X, STAGE_Y);
    this.needle.fillStyle(C.ink, 1).fillTriangle(-6, 0, 6, 0, 0, -(R - 22));
    this.needle.fillStyle(C.ink, 1).fillCircle(0, 0, 11);

    this.counter = text(this, W / 2, 182, '', 16, C.dim).setOrigin(0.5);
    this.log = this.add.container(40, 548);
    // the two calls sit between the lever and the gauge, up above down
    answerTile(this, W / 2 - 4, STAGE_Y - 42, 270, 64, { label: 'Goes up', icon: 'up', color: C.green, keys: ['UP'] }, () => this.call('increases'));
    answerTile(this, W / 2 - 4, STAGE_Y + 42, 270, 64, { label: 'Goes down', icon: 'down', color: C.pink, keys: ['DOWN'] }, () => this.call('decreases'));
    this.showTest();
  }

  private showTest(): void {
    this.causeCard?.destroy();
    this.effectCard?.destroy();
    if (this.at >= this.tests.length) return;
    const l = this.tests[this.at];
    this.answered = false;
    this.counter.setText(`Lever ${this.at + 1} of ${this.tests.length}`);
    this.causeCard = card(this, LEVER_X, STAGE_Y + 118, 330, 60, l.cause, { seed: this.at + 3, style: 'slate', size: 17 });
    this.effectCard = card(this, GAUGE_X, STAGE_Y + 150, 330, 60, l.effect, { seed: this.at + 9, style: 'paper', size: 17 });
    this.causeCard.hit.disableInteractive();
    this.effectCard.hit.disableInteractive();
    this.stick.setAngle(-28);
    this.needle.setAngle(0);
  }

  private call(direction: Link['direction'], quiet = false): void {
    if (this.done || this.answered || this.at >= this.tests.length) return;
    this.answered = true;
    const l = this.tests[this.at];
    const ok = direction === l.direction;
    if (!quiet || !ok) this.judged(ok, GAUGE_X, STAGE_Y - 150);
    const truth = l.direction === 'increases' ? SWING : -SWING;
    const fast = reducedMotion();
    this.tweens.add({ targets: this.stick, angle: 28, duration: fast ? 1 : 260, ease: 'Back.easeOut' });
    if (ok) {
      this.tweens.add({ targets: this.needle, angle: truth, duration: fast ? 1 : 520, ease: 'Back.easeOut', delay: fast ? 0 : 180 });
      this.effectCard?.mark('right');
    } else {
      // swing the way the player said, then snap to the truth
      this.tweens.chain({ targets: this.needle, tweens: [
        { angle: -truth * 0.6, duration: fast ? 1 : 320, ease: 'Sine.easeOut', delay: fast ? 0 : 180 },
        { angle: truth, duration: fast ? 1 : 520, ease: 'Back.easeOut' },
      ] });
      this.effectCard?.mark('wrong');
    }
    this.addLog(l, ok);
    this.time.delayedCall(fast ? 300 : ok ? 1100 : 1700, () => {
      this.at++;
      if (this.at >= this.tests.length) this.finish();
      else this.showTest();
    });
  }

  /** A line in the lab notebook for each lever tested. */
  private addLog(l: Link, ok: boolean): void {
    const arrow = l.direction === 'increases' ? '↑' : '↓';
    const t = text(this, 0, this.logged * 22, `${l.cause}  →  ${l.effect} ${arrow}`, 14, ok ? C.green : C.pink, { width: 420 });
    t.setStroke(hex(C.board), 3);
    if (this.logged === 0) this.log.add(text(this, 0, -26, 'Tested', 14, C.dim, { hand: true }));
    this.log.add(t);
    this.logged++;
  }

  protected hint(): boolean {
    if (this.answered || this.at >= this.tests.length) return false;
    this.call(this.tests[this.at].direction, true);
    return true;
  }

  autoSolve(): void {
    for (let i = this.at; i < this.tests.length; i++) this.judged(true, 0, 0);
    this.at = this.tests.length;
    this.finish();
  }
}
