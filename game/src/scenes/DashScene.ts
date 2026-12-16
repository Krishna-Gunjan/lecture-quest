// Bonus game -> chalk dash: up to ten statements about the lecture, one at a time; call each
// true or false. The statements are ones the game file already judges (logic.statements), so
// nothing is made up here. Each answer counts toward that idea's mastery.
import * as Phaser from 'phaser';
import { closeClip } from '../clip';
import { stars, statements, type Statement } from '../logic';
import { record } from '../progress';
import { save, session } from '../state';
import { answerTile, board, button, C, card, drawIcon, drawPanel, H, hdCamera, rowRight, starRow, text, W, type Card } from '../theme';
import { backLabel, watchButton } from './ui';

export class DashScene extends Phaser.Scene {
  private items: Statement[] = [];
  private at = 0;
  private right = 0;
  private streak = 0;
  private answered = false;
  private note: Card | null = null;
  private dots!: Phaser.GameObjects.Graphics;
  private score!: Phaser.GameObjects.Container;
  private answers!: Phaser.GameObjects.Container;
  private result!: Phaser.GameObjects.Container;
  private results: boolean[] = [];

  constructor() { super('dash'); }

  init(): void {
    this.items = statements(session().spec);
    this.at = 0;
    this.right = 0;
    this.streak = 0;
    this.results = [];
  }

  create(): void {
    hdCamera(this);
    board(this);
    text(this, 40, 26, 'Chalk dash', 34, C.yellow, { hand: true });
    text(this, 42, 80, `True or false? ${this.items.length} statements about the lecture. Keys: T or →, F or ←.`, 18, C.dim);
    this.score = this.add.container(W - 40, 46);
    this.dots = this.add.graphics();
    this.answers = this.add.container(0, 0);
    this.result = this.add.container(0, 0);
    this.answers.add([
      answerTile(this, W / 2 - 170, 500, 300, 76, { label: 'False', icon: 'cross', color: C.pink, keys: ['F', 'LEFT'] }, () => this.call(false)),
      answerTile(this, W / 2 + 170, 500, 300, 76, { label: 'True', icon: 'check', color: C.green, keys: ['T', 'RIGHT'] }, () => this.call(true)),
    ]);
    const back = button(this, 0, H - 50, backLabel(), () => this.leave(), { color: C.dim, size: 15, key: 'ESC' });
    back.setX(W - 40 - back.width / 2);
    this.show();
    this.cameras.main.fadeIn(250, 24, 33, 31);
  }

  private drawStatus(): void {
    const n = this.items.length, gap = 26;
    const g = this.dots.clear();
    for (let i = 0; i < n; i++) {
      const x = W / 2 + (i - (n - 1) / 2) * gap, y = 160;
      if (i < this.results.length) g.fillStyle(this.results[i] ? C.green : C.pink, 1).fillCircle(x, y, 8);
      else g.lineStyle(2, i === this.at ? C.yellow : C.faint, 1).strokeCircle(x, y, 8);
    }
    this.score.removeAll(true);
    const sg = this.add.graphics();
    const streak = text(this, 0, 0, `${this.streak}`, 18, this.streak >= 3 ? C.yellow : C.dim, { bold: true }).setOrigin(1, 0.5);
    drawIcon(sg, 'bolt', -streak.width - 14, 0, 22, this.streak >= 3 ? C.yellow : C.dim);
    const right = text(this, -streak.width - 40, 0, `Right ${this.right}`, 16, C.dim).setOrigin(1, 0.5);
    this.score.add([sg, streak, right]);
  }

  private show(): void {
    this.note?.destroy();
    this.result.removeAll(true);
    this.drawStatus();
    if (this.at >= this.items.length) return this.end();
    this.answered = false;
    this.answers.setVisible(true);
    const s = this.items[this.at];
    this.note = card(this, W / 2, 310, 800, 190, s.text, { seed: this.at + 500, style: 'paper', size: 26 });
    this.note.hit.disableInteractive();
    this.note.setAngle(this.at % 2 ? 1 : -1).setAlpha(0).setY(296);
    this.tweens.add({ targets: this.note, alpha: 1, y: 310, duration: 200, ease: 'Cubic.easeOut' });
  }

  private call(saysTrue: boolean): void {
    if (this.answered || this.at >= this.items.length) return;
    this.answered = true;
    const s = this.items[this.at];
    const ok = saysTrue === s.isTrue;
    record(session().progress, s.conceptId, ok);
    this.results.push(ok);
    if (ok) { this.right++; this.streak++; } else this.streak = 0;
    save();
    this.note?.mark(ok ? 'right' : 'wrong');
    this.answers.setVisible(false);
    this.drawStatus();

    const head = text(this, W / 2 - 400, 438, `${ok ? 'Right' : 'Not quite'}: it is ${s.isTrue ? 'true' : 'false'}.`, 24, ok ? C.green : C.pink, { hand: true });
    const why = text(this, W / 2 - 400, 478, s.why, 17, C.chalk, { width: 800 });
    const rowY = Math.min(H - 110, why.y + why.height + 36);
    const next = button(this, 0, rowY, this.at + 1 < this.items.length ? 'Next' : 'See the score', () => { this.at++; this.show(); },
      { key: 'ENTER', primary: true, size: 16 });
    next.setX(W / 2 + 400 - next.width / 2);
    this.result.add([head, why, next]);
    if (!ok && s.evidence[0]) {
      const watch = watchButton(this, 0, rowY, s.evidence);
      rowRight([next, watch], W / 2 + 400);
      this.result.add(watch);
    }
  }

  /** Answer every statement left correctly (debug and tests only). */
  autoPlay(): void {
    while (this.at < this.items.length) {
      this.call(this.items[this.at].isTrue);
      this.at++;
      this.answered = false;
    }
    this.show();
  }

  private end(): void {
    this.answers.setVisible(false);
    const p = session().progress;
    const best = Math.max(p.dashBest, this.right);
    const isBest = this.right > p.dashBest;
    p.dashBest = best;
    save();
    const g = this.add.graphics();
    drawPanel(g, W / 2, 380, 520, 300, { stroke: C.yellow });
    text(this, W / 2, 268, `${this.right} of ${this.items.length} right`, 36, C.yellow, { hand: true }).setOrigin(0.5);
    starRow(this, W / 2, 336, stars(this.items.length - this.right), 3, 44);
    text(this, W / 2, 390, isBest ? 'Your best dash so far.' : `Your best: ${best} of ${this.items.length}.`, 17, C.dim).setOrigin(0.5);
    const again = button(this, 0, 460, 'Dash again', () => this.scene.restart(), { primary: true, key: 'ENTER' });
    const back = button(this, 0, 460, backLabel(), () => this.leave(), { color: C.dim, size: 16 });
    again.setX(W / 2 - 8 - again.width / 2);
    back.setX(W / 2 + 8 + back.width / 2);
  }

  private leave(): void {
    closeClip();
    this.scene.start(session().home, {});
  }
}
