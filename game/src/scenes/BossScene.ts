// The end of the map: the Muddle, made of the lecture's misconceptions. It states each one as
// fact (in a speech bubble); counter it with the statement the lecture supports. Three wrong
// counters and it wins.
import * as Phaser from 'phaser';
import { closeClip } from '../clip';
import { record, totalStars } from '../progress';
import type { BossAttack } from '../spec';
import { save, session } from '../state';
import { board, button, C, drawBubble, drawIcon, H, hdCamera, rowLeft, starRow, text, W, type Button } from '../theme';
import { choiceList, listBottom, type Choice } from './choices';
import { drawMuddle } from './sprites';
import { backLabel, watchButton } from './ui';

const LIVES = 3;
const STAGE_X = 380;          // where the bubble and the answers start
const STAGE_W = W - STAGE_X - 50;

export class BossScene extends Phaser.Scene {
  private attacks: BossAttack[] = [];
  private i = 0;
  private lives = LIVES;
  private bars!: Phaser.GameObjects.Graphics;
  private layer!: Phaser.GameObjects.Container;
  private muddle!: Phaser.GameObjects.Container;
  private backBtn!: Button;

  constructor() { super('boss'); }

  init(): void {
    this.attacks = session().spec.boss?.attacks ?? [];
    this.i = 0;
    this.lives = LIVES;
  }

  create(): void {
    hdCamera(this);
    board(this);
    const name = session().spec.boss?.name ?? 'The Muddle';
    text(this, 40, 26, name, 36, C.pink, { hand: true });
    text(this, 42, 82, 'It is made of the mistakes people make about this lecture. Counter each one.', 18, C.dim);
    this.bars = this.add.graphics();
    // the Muddle on a smudge of pink chalk dust
    const dust = this.add.graphics();
    dust.fillStyle(C.pink, 0.06).fillCircle(180, 340, 150).fillCircle(180, 340, 105);
    dust.fillStyle(C.shadow, 0.5).fillEllipse(180, 470, 200, 26);
    this.muddle = drawMuddle(this, 180, 340, 1.9);
    this.tweens.add({ targets: this.muddle, y: 326, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.backBtn = button(this, 0, H - 50, backLabel(), () => this.leave(), { color: C.dim, size: 15, key: 'ESC' });
    this.backBtn.setX(W - 40 - this.backBtn.width / 2);
    this.layer = this.add.container(0, 0);
    this.show();
  }

  /** The Muddle's health (pink segments, under it) and the player's hearts (top right). */
  private drawBars(): void {
    const g = this.bars.clear();
    const n = this.attacks.length, left = n - this.i;
    const segW = Math.min(36, 220 / Math.max(1, n)), x0 = 180 - (n * (segW + 4)) / 2;
    for (let k = 0; k < n; k++) {
      g.fillStyle(k < left ? C.pink : C.faint, 1).fillRoundedRect(x0 + k * (segW + 4), 500, segW, 12, 4);
    }
    for (let k = 0; k < LIVES; k++) drawIcon(g, 'heart', W - 60 - k * 34, 48, 28, k < this.lives ? C.green : C.faint, k < this.lives);
  }

  private show(): void {
    this.layer.removeAll(true);
    this.drawBars();
    if (this.i >= this.attacks.length) return this.win();
    const a = this.attacks[this.i];
    const words = text(this, STAGE_X + 30, 0, `"${a.attack}"`, 25, C.pink, { width: STAGE_W - 60, hand: true });
    const bh = words.height + 36;
    const by = 140;
    words.setY(by + 18);
    const bubble = this.add.graphics();
    drawBubble(bubble, STAGE_X, by, STAGE_W, bh, { side: 'left', at: Math.min(50, bh / 2) }, C.pink, C.boardDeep);
    const prompt = text(this, STAGE_X, by + bh + 22, 'Counter it with what the lecture says:', 17, C.dim);
    let answered = false;
    const tiles: Choice[] = choiceList(this, STAGE_X + STAGE_W / 2, prompt.y + 34, STAGE_W, a.options, (k) => {
      if (answered) return;
      answered = true;
      const o = a.options[k];
      record(session().progress, a.concept_id, o.correct);
      const right = a.options.findIndex(x => x.correct);
      tiles[k].mark(o.correct ? 'right' : 'wrong');
      if (!o.correct) tiles[right].mark('right');
      const why = text(this, STAGE_X, listBottom(tiles) + 16, (o.correct ? 'Hit! ' : 'It shrugs that off. ') + (a.options[right].why || o.why),
        17, o.correct ? C.green : C.pink, { width: STAGE_W });
      this.layer.add(why);
      if (o.correct) {
        this.tweens.add({ targets: this.muddle, scale: 1.6, duration: 120, yoyo: true });
        this.i++;
      } else {
        this.lives--;
        this.cameras.main.shake(200, 0.006);
      }
      this.drawBars();
      save();
      const rowY = Math.min(H - 110, why.y + why.height + 34);
      const btns: Button[] = [];
      if (this.lives <= 0) btns.push(button(this, 0, rowY, 'Try again', () => this.scene.restart(), { key: 'ENTER', primary: true, size: 16 }));
      else btns.push(button(this, 0, rowY, 'Next', () => this.show(), { key: 'ENTER', primary: true, size: 16 }));
      if (!o.correct) {
        btns.push(watchButton(this, 0, rowY, a.evidence));
      }
      rowLeft(btns, STAGE_X);
      this.layer.add(btns);
    });
    this.layer.add([bubble, words, prompt, ...tiles]);
  }

  /** Beat the boss straight away (debug and tests only). */
  autoWin(): void {
    this.i = this.attacks.length;
    this.show();
  }

  private win(): void {
    const p = session().progress;
    p.bossBeaten = true;
    save();
    this.tweens.killTweensOf(this.muddle);
    this.tweens.add({ targets: this.muddle, alpha: 0, scale: 0.2, angle: 90, duration: 900 });
    const total = totalStars(p);
    const levels = session().spec.levels;
    const max = levels.length * 3;
    const cx = STAGE_X + STAGE_W / 2;
    text(this, cx, 230, 'The Muddle is cleared.', 46, C.green, { hand: true }).setOrigin(0.5);
    starRow(this, cx, 310, Math.round((total / Math.max(1, max)) * 3), 3, 44);
    const left = levels.filter(l => !p.stars[l.id]).length;
    text(this, cx, 360, left ? `Stars ${total} of ${max}. ${left} idea${left === 1 ? '' : 's'} still to play on the map.`
      : `Stars ${total} of ${max}. Every idea in this lecture has been played.`, 19, C.chalk).setOrigin(0.5);
    this.backBtn.setVisible(false);
    button(this, cx, 440, session().home === 'room' ? 'Back to the room: the way out is open' : 'Back to the map', () => this.leave(), { key: 'ENTER', primary: true });
  }

  private leave(): void {
    closeClip();
    this.scene.start(session().home, {});
  }
}
