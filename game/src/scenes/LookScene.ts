// Choose your look: which student you play and which shape Pip takes. The big stage on the
// left shows the choice walking every way; the cards on the right are the choices. The pick is
// saved at once and kept for every lecture. Done (or Esc) goes back to the scene that opened
// this one, with the data it was opened with (see lookButton in ui.ts).
import * as Phaser from 'phaser';
import { Hero, Pip } from '../cast/actors';
import { forgetLooks } from '../cast/bake';
import { cycle, heroLook, HEROES, loadChoice, pipLook, PIPS, saveChoice, type Choice } from '../cast/looks';
import type { Facing } from '../cast/motion';
import { bindKey, board, button, C, drawPanel, hdCamera, rowRight, text, W } from '../theme';

const STAGE = { x: 270, y: 380, w: 400, h: 500 };
interface Row { w: number; h: number; y: number; x0: number; gap: number }
export const HERO_ROW: Row = { w: 112, h: 168, y: 268, x0: 520, gap: 10 };
export const PIP_ROW: Row = { w: 134, h: 132, y: 510, x0: 520, gap: 12 };
/** The stage walks the student round every direction, one beat each. */
const TOUR: Facing[] = [
  { dir: 'down', flip: false }, { dir: 'side', flip: false }, { dir: 'up', flip: false }, { dir: 'side', flip: true },
];

/** The centre of card i in a row. */
export const cardX = (row: Row, i: number) => row.x0 + row.w / 2 + i * (row.w + row.gap);

export class LookScene extends Phaser.Scene {
  private choice!: Choice;
  private from = 'room';
  private back: object = {};
  private stage!: Phaser.GameObjects.Container;
  private stageHero: Hero | null = null;
  private cardG!: Phaser.GameObjects.Graphics;
  private tourAt = 0;

  constructor() { super('look'); }

  create(data: { from?: string; data?: object }): void {
    hdCamera(this);
    board(this);
    this.from = data.from ?? 'room';
    this.back = data.data ?? {};
    this.choice = loadChoice();
    text(this, 60, 44, 'Choose your look', 40, C.chalk, { hand: true });
    text(this, 60, 100, 'Who you play, and the shape Pip takes. You can change it any time.', 16, C.dim);

    const g = this.add.graphics();
    drawPanel(g, STAGE.x, STAGE.y, STAGE.w, STAGE.h, { stroke: C.faint, radius: 26 });
    g.fillStyle(C.panelHi, 1).fillEllipse(STAGE.x, STAGE.y + 150, 260, 54);
    g.lineStyle(2, C.faint, 1).strokeEllipse(STAGE.x, STAGE.y + 150, 260, 54);
    this.stage = this.add.container(0, 0);
    this.cardG = this.add.graphics();

    this.row(HERO_ROW, 'hero', 'You', '← →', C.yellow, HEROES, 60, (x, h) => new Hero(this, x, HERO_ROW.y + 44, { look: h, scale: 0.95 }));
    this.row(PIP_ROW, 'pip', 'Pip', '↑ ↓', C.cyan, PIPS, 34, (x, p) => new Pip(this, x, PIP_ROW.y - 14, { look: p, scale: 1.3 }));

    const done = button(this, 0, 650, 'Done', () => this.leave(), { primary: true, key: 'ENTER' });
    rowRight([done], W - 60);
    bindKey(this, 'ESC', done, () => this.leave());
    for (const [key, hero, step] of [['RIGHT', true, 1], ['LEFT', true, -1], ['DOWN', false, 1], ['UP', false, -1]] as const) {
      bindKey(this, key, done, () => this.pick(hero
        ? { ...this.choice, hero: cycle(HEROES, this.choice.hero, step).id }
        : { ...this.choice, pip: cycle(PIPS, this.choice.pip, step).id }));
    }
    this.time.addEvent({ delay: 1400, loop: true, callback: () => this.turn() });
    // only the chosen look's frames stay in memory once the picker closes
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => forgetLooks(this, this.choice));
    this.show();
  }

  /** A row of cards: its heading and keys, then one card per look, drawn by draw, named below. */
  private row<T extends { id: string; name: string }>(row: Row, field: keyof Choice, title: string, keys: string, color: number,
                                                       list: readonly T[], labelDy: number, draw: (x: number, item: T) => void): void {
    const head = text(this, row.x0, row.y - row.h / 2 - 34, title, 22, color, { hand: true });
    text(this, head.x + head.width + 14, row.y - row.h / 2 - 30, keys, 14, C.dim);
    list.forEach((item, i) => {
      const x = cardX(row, i);
      draw(x, item);
      text(this, x, row.y + labelDy, item.name, 15, C.chalk, { bold: true }).setOrigin(0.5, 0);
      this.add.rectangle(x, row.y, row.w, row.h, 0, 0.001).setInteractive({ useHandCursor: true })
        .on('pointerup', () => this.pick({ ...this.choice, [field]: item.id }));
    });
  }

  /** Choose, save, and show it. */
  pick(c: Choice): void {
    if (c.hero === this.choice.hero && c.pip === this.choice.pip) return;
    this.choice = c;
    saveChoice(c);
    this.show();
  }

  /** Draw the cards (the chosen ones lit) and put the choice on the stage. */
  private show(): void {
    const g = this.cardG.clear();
    HEROES.forEach((h, i) => this.card(g, cardX(HERO_ROW, i), HERO_ROW, h.id === this.choice.hero, C.yellow));
    PIPS.forEach((p, i) => this.card(g, cardX(PIP_ROW, i), PIP_ROW, p.id === this.choice.pip, C.cyan));

    this.stage.removeAll(true);
    const hero = heroLook(this.choice.hero), pip = pipLook(this.choice.pip);
    this.stageHero = new Hero(this, STAGE.x - 20, STAGE.y + 150, { look: hero, scale: 2.1, size: 'large' });
    const p = new Pip(this, STAGE.x + 110, STAGE.y - 60, { look: pip, scale: 2.2, size: 'large' });
    const name = text(this, STAGE.x, STAGE.y - STAGE.h / 2 + 30, hero.name, 30, C.yellow, { hand: true }).setOrigin(0.5, 0);
    const blurb = text(this, STAGE.x, name.y + 48, `${hero.blurb}. Pip: ${pip.name.toLowerCase()}.`, 15, C.dim,
      { width: STAGE.w - 50, align: 'center' }).setOrigin(0.5, 0);
    this.stage.add([this.stageHero, p, name, blurb]);
    this.tourAt = 0;
    this.turn();
  }

  private card(g: Phaser.GameObjects.Graphics, x: number, row: Row, on: boolean, color: number): void {
    const { w, h, y } = row;
    g.fillStyle(C.shadow, 0.4).fillRoundedRect(x - w / 2 + 2, y - h / 2 + 6, w, h, 16);
    g.fillStyle(on ? C.panelHi : C.panel, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, 16);
    if (on) g.lineStyle(8, color, 0.15).strokeRoundedRect(x - w / 2 - 4, y - h / 2 - 4, w + 8, h + 8, 19);
    g.lineStyle(on ? 3 : 1.5, on ? color : C.faint, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 16);
  }

  /** The stage's student walks in place, turning to the next direction each beat. */
  private turn(): void {
    const f = TOUR[this.tourAt++ % TOUR.length];
    if (f.dir === 'side') this.stageHero?.steer(f.flip ? -1 : 1, 0);
    else this.stageHero?.steer(0, f.dir === 'up' ? -1 : 1);
  }

  private leave(): void {
    this.scene.start(this.from, this.back);
  }
}
