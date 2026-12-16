// system -> the control room: wire each lever (a cause) to the gauge it moves (an effect), and
// say whether it raises or lowers it. Then run the machine to see which wires hold.
import type * as Phaser from 'phaser';
import { causalParts, checkWires, norm, type Wire } from '../logic';
import type { Link } from '../spec';
import { C, H, W, card, drawIcon, hex, text, toast, type Card } from '../theme';
import { LevelScene } from './LevelScene';

/** A wire from a lever to a gauge button: a cubic curve, flat at both ends. */
function drawWire(g: Phaser.GameObjects.Graphics, fx: number, fy: number, tx: number, ty: number,
                  color: number, width: number): void {
  g.lineStyle(width, color, 0.95);
  g.beginPath();
  g.moveTo(fx, fy);
  const steps = 32;
  for (let s = 1; s <= steps; s++) {
    const t = s / steps, u = 1 - t;
    g.lineTo(u * u * u * fx + 3 * u * u * t * (fx + 160) + 3 * u * t * t * (tx - 160) + t * t * t * tx,
             u * u * u * fy + 3 * u * u * t * fy + 3 * u * t * t * ty + t * t * t * ty);
  }
  g.strokePath();
}

const CAUSE_X = 300, CAUSE_W = 290, EFFECT_X = 1000, KNOB_X = 800, WIRE_TO = KNOB_X - 20;

/** A lever on its base, leaning forward. */
function drawLever(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  g.fillStyle(C.stone, 1).fillRoundedRect(x - 20, y + 10, 40, 14, 5);
  g.lineStyle(5, C.dim, 1).lineBetween(x, y + 14, x + 12, y - 18);
  g.fillStyle(C.yellow, 1).fillCircle(x + 12, y - 20, 7);
}

/** A round gauge face with a needle at rest. */
function drawGauge(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  g.fillStyle(C.shadow, 0.45).fillCircle(x + 1, y + 4, 30);
  g.fillStyle(C.paper, 1).fillCircle(x, y, 30);
  g.lineStyle(3, C.stone, 1).strokeCircle(x, y, 30);
  for (let k = 0; k <= 6; k++) {
    const a = Math.PI * (0.85 + (k / 6) * 1.3);
    g.lineStyle(2, C.ink, 0.8).lineBetween(x + Math.cos(a) * 22, y + Math.sin(a) * 22, x + Math.cos(a) * 27, y + Math.sin(a) * 27);
  }
  g.lineStyle(3, C.pink, 1).lineBetween(x, y, x, y - 20);
  g.fillStyle(C.ink, 1).fillCircle(x, y, 4);
}

interface Placed extends Wire { gfx: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text; locked: boolean }

export class CausalScene extends LevelScene {
  private links: Link[] = [];
  private causes: Card[] = [];
  private causeNames: string[] = [];
  private effectNames: string[] = [];
  private effectY: number[] = [];
  private wires: Placed[] = [];
  private selected = -1;
  private hintNote!: Phaser.GameObjects.Text;

  constructor() { super('causal'); }

  protected instructions(): string {
    return 'Pick a lever, then press raise or lower beside the gauge it moves. Run the machine to test.';
  }

  protected build(): void {
    const d = this.level.data;
    if (d.mechanic !== 'causal') return;
    this.links = d.links;
    const { causes, effects } = causalParts(d.links);
    this.causeNames = causes;
    this.effectNames = effects;
    this.wires = [];
    this.selected = -1;
    const top = 250, area = H - 400;
    const cy = (i: number, n: number) => top + (n === 1 ? area / 2 : (area * i) / (n - 1));

    text(this, CAUSE_X, top - 62, 'Levers (causes)', 17, C.dim, { hand: true }).setOrigin(0.5);
    text(this, EFFECT_X + 40, top - 62, 'Gauges (effects)', 17, C.dim, { hand: true }).setOrigin(0.5);
    const deco = this.add.graphics();
    this.causes = causes.map((name, i) => {
      const y = cy(i, causes.length);
      drawLever(deco, CAUSE_X - CAUSE_W / 2 - 46, y);
      const c = card(this, CAUSE_X, y, CAUSE_W, 64, name, { seed: i + 7, size: 16 });
      c.hit.on('pointerup', () => this.pick(i));
      return c;
    });
    this.effectY = effects.map((name, i) => {
      const y = cy(i, effects.length);
      card(this, EFFECT_X, y, 250, 64, name, { seed: i + 17, size: 16 });
      drawGauge(deco, EFFECT_X + 125 + 52, y);
      this.knob(KNOB_X, y - 22, 'up', C.green, 'raises', () => this.connect(i, 'increases'));
      this.knob(KNOB_X, y + 22, 'down', C.pink, 'lowers', () => this.connect(i, 'decreases'));
      return y;
    });
    this.hintNote = text(this, W / 2, top - 62, '', 16, C.dim).setOrigin(0.5);
    this.action('Run the machine', () => this.run(), { key: 'ENTER' });
    this.action('Clear wires', () => this.clear(), { primary: false, color: C.dim });
  }

  /** A round raise / lower button beside a gauge, with its word next to it. */
  private knob(x: number, y: number, icon: 'up' | 'down', color: number, word: string, onClick: () => void): void {
    const g = this.add.graphics();
    const draw = (hover: boolean) => {
      g.clear();
      g.fillStyle(C.shadow, 0.45).fillCircle(x + 1, y + 3, 17);
      g.fillStyle(hover ? color : C.panel, 1).fillCircle(x, y, 17);
      g.lineStyle(2, color, 1).strokeCircle(x, y, 17);
      drawIcon(g, icon, x, y + (icon === 'up' ? -1 : 1), 20, hover ? C.boardDeep : color);
    };
    draw(false);
    text(this, x + 24, y, word, 13, color, { bold: true }).setOrigin(0, 0.5);
    const hit = this.add.circle(x, y, 19, 0, 0.001).setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => draw(true));
    hit.on('pointerout', () => draw(false));
    hit.on('pointerup', onClick);
  }

  private pick(i: number): void {
    if (this.done) return;
    if (this.selected >= 0) this.causes[this.selected].mark('idle');
    this.selected = this.selected === i ? -1 : i;
    if (this.selected >= 0) this.causes[i].mark('selected');
  }

  private connect(effect: number, direction: Wire['direction'], quiet = false): Placed | null {
    if (this.done || this.selected < 0) {
      if (!quiet) toast(this, KNOB_X, this.effectY[effect] - 50, 'Pick a lever first', C.dim);
      return null;
    }
    const cause = this.causeNames[this.selected], eff = this.effectNames[effect];
    const old = this.wires.findIndex(w => norm(w.cause) === norm(cause) && norm(w.effect) === norm(eff));
    if (old >= 0) {
      if (this.wires[old].locked) return null;
      this.drop(old);
    }
    const from = this.causes[this.selected];
    const fx = from.x + CAUSE_W / 2, fy = from.y, tx = WIRE_TO, ty = this.effectY[effect] + (direction === 'increases' ? -22 : 22);
    const color = direction === 'increases' ? C.green : C.pink;
    const gfx = this.add.graphics().setDepth(2);
    drawWire(gfx, fx, fy, tx, ty, C.yellow, 3);
    const label = text(this, (fx + tx) / 2, (fy + ty) / 2 - 14, direction === 'increases' ? '+' : '−', 22, color, { hand: true }).setOrigin(0.5);
    const w: Placed = { cause, effect: eff, direction, gfx, label, locked: false };
    this.wires.push(w);
    this.causes[this.selected].mark('idle');
    this.selected = -1;
    return w;
  }

  private drop(i: number): void {
    this.wires[i].gfx.destroy();
    this.wires[i].label.destroy();
    this.wires.splice(i, 1);
  }

  private clear(): void {
    for (let i = this.wires.length - 1; i >= 0; i--) if (!this.wires[i].locked) this.drop(i);
  }

  private run(): void {
    if (this.done) return;
    const { right, missing } = checkWires(this.links, this.wires);
    const wrong: number[] = [];
    right.forEach((ok, i) => {
      const w = this.wires[i];
      if (w.locked) return;
      this.judged(ok, w.label.x, w.label.y - 20);
      if (ok) {
        w.locked = true;
        w.gfx.clear();
        w.label.setColor(hex(C.green));
        w.gfx.lineStyle(4, C.green, 1);
      } else wrong.push(i);
    });
    // Redraw locked wires green by re-tinting their label; remove wrong ones after a beat.
    for (const i of wrong) this.wires[i].label.setColor(hex(C.pink));
    this.time.delayedCall(600, () => { for (const i of wrong.sort((a, b) => b - a)) this.drop(i); });
    this.redrawLocked();
    if (missing === 0 && wrong.length === 0) {
      this.hintNote.setText('The machine runs.').setColor(hex(C.green));
      this.time.delayedCall(500, () => this.finish());
    } else if (missing > 0) {
      this.hintNote.setText(`${missing} link${missing === 1 ? '' : 's'} still missing.`).setColor(hex(C.yellow));
      if (wrong.length === 0) { this.mistakes++; this.refresh(); }
    }
  }

  private redrawLocked(): void {
    for (const w of this.wires.filter(x => x.locked)) {
      const ci = this.causeNames.findIndex(c => norm(c) === norm(w.cause));
      const ei = this.effectNames.findIndex(e => norm(e) === norm(w.effect));
      const fx = this.causes[ci].x + CAUSE_W / 2, fy = this.causes[ci].y;
      const tx = WIRE_TO, ty = this.effectY[ei] + (w.direction === 'increases' ? -22 : 22);
      w.gfx.clear();
      drawWire(w.gfx, fx, fy, tx, ty, C.green, 4);
    }
  }

  protected hint(): boolean {
    const { right } = checkWires(this.links, this.wires);
    const have = new Set(this.wires.filter((_, i) => right[i]).map(w => `${norm(w.cause)}|${norm(w.effect)}`));
    const link = this.links.find(l => !have.has(`${norm(l.cause)}|${norm(l.effect)}`));
    if (!link) return false;
    this.selected = this.causeNames.findIndex(c => norm(c) === norm(link.cause));
    const w = this.connect(this.effectNames.findIndex(e => norm(e) === norm(link.effect)), link.direction, true);
    if (w) { w.locked = true; w.label.setColor(hex(C.green)); this.redrawLocked(); }
    if (checkWires(this.links, this.wires).missing === 0 && this.wires.every(x => x.locked)) this.time.delayedCall(400, () => this.finish());
    return true;
  }

  autoSolve(): void {
    this.clear();
    for (const l of this.links) {
      this.selected = this.causeNames.findIndex(c => norm(c) === norm(l.cause));
      this.connect(this.effectNames.findIndex(e => norm(e) === norm(l.effect)), l.direction, true);
    }
    this.run();
  }
}
