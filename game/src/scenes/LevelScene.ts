// What every core level shares: header, mistakes, hints, the lecture replay, mastery updates,
// switching to the level's other game, and the finish panel. Each game draws its own board in
// build() and says how to win in autoSolve() (used only by ?debug=1 checks).
import * as Phaser from 'phaser';
import { closeClip } from '../clip';
import { GAME_NAME, otherGame, SCENE_OF, stars, type GameKind } from '../logic';
import { record } from '../progress';
import type { Level } from '../spec';
import { concept, gameOf, save, session } from '../state';
import { board, button, C, drawIcon, drawPanel, H, hdCamera, hex, rowRight, starRow, text, toast, W, type Button } from '../theme';
import { backLabel, watchButton } from './ui';

export abstract class LevelScene extends Phaser.Scene {
  protected level!: Level;
  protected kind!: GameKind;
  protected mistakes = 0;
  protected assists = 0;
  protected done = false;
  /** True once create() has finished (the debug checks wait for it). */
  ready = false;
  private status!: { icons: Phaser.GameObjects.Graphics; hints: Phaser.GameObjects.Text; miss: Phaser.GameObjects.Text; label: Phaser.GameObjects.Text };
  private hintBtn!: Button;
  private actionX = 40;

  init(data: { levelId: string }): void {
    const lv = session().spec.levels.find(l => l.id === data.levelId);
    if (!lv) throw new Error(`no level ${data.levelId}`);
    this.level = lv;
    this.kind = gameOf(lv);
    this.mistakes = 0;
    this.assists = 0;
    this.done = false;
    this.ready = false;
    this.actionX = 40;
  }

  create(): void {
    hdCamera(this);
    board(this);
    const c = concept(this.level.concept_id);
    text(this, 40, 26, this.level.title, 34, C.chalk, { hand: true });
    text(this, 42, 80, this.instructions(), 18, C.dim, { width: 900 });
    if (c) text(this, 42, 108, c.summary, 14, C.dim, { width: 860 }).setAlpha(0.7);
    this.status = {
      icons: this.add.graphics(),
      hints: text(this, W - 40, 46, '', 18, C.yellow, { bold: true }).setOrigin(1, 0.5),
      miss: text(this, 0, 46, '', 18, C.dim, { bold: true }).setOrigin(1, 0.5),
      label: text(this, 0, 46, 'Mistakes', 14, C.dim).setOrigin(1, 0.5),
    };
    // Footer, right to left: leave, replay, hint, switch game.
    const other = otherGame(this.level.data.mechanic, this.kind);
    this.hintBtn = button(this, 0, H - 50, 'Hint', () => this.useHint(), { color: C.yellow, size: 15, key: 'H', icon: 'bulb',
      whyDisabled: () => this.done ? null : 'No hints left: catch one of Pip\'s mistakes to earn one' });
    rowRight([
      button(this, 0, H - 50, backLabel(), () => this.leave(), { color: C.dim, size: 15, key: 'ESC' }),
      watchButton(this, 0, H - 50, this.level.evidence),
      this.hintBtn,
      button(this, 0, H - 50, `Play as ${GAME_NAME[other]}`, () => this.switchGame(other), { color: C.dim, size: 15 }),
    ], W - 40);
    this.build();
    this.refresh();
    this.cameras.main.fadeIn(250, 24, 33, 31);
    this.ready = true;
  }

  /** The one line under the title that says how to play this game. */
  protected abstract instructions(): string;
  protected abstract build(): void;
  /** Give the player one correct move. Returns false when there is nothing left to give. */
  protected abstract hint(): boolean;
  /** Win the level with correct moves (debug and tests only). */
  abstract autoSolve(): void;

  /** A main action button, laid out left to right in the footer. */
  protected action(label: string, onClick: () => void, opts: { key?: string; primary?: boolean; color?: number; whyDisabled?: () => string | null } = {}): Button {
    const b = button(this, 0, H - 50, label, onClick, { size: 17, primary: opts.primary ?? true, key: opts.key, color: opts.color, whyDisabled: opts.whyDisabled });
    b.setX(this.actionX + b.width / 2);
    this.actionX += b.width + 12;
    return b;
  }

  protected refresh(): void {
    const p = session().progress;
    const { icons, hints, miss, label } = this.status;
    const missColor = this.mistakes ? C.pink : C.dim;
    hints.setText(`${p.hints}`);
    const mx = W - 40 - hints.width - 48;
    miss.setText(`${this.mistakes}`).setX(mx).setColor(hex(missColor));
    label.setX(mx - miss.width - 30);
    icons.clear();
    drawIcon(icons, 'bulb', W - 40 - hints.width - 16, 46, 20, C.yellow);
    drawIcon(icons, 'cross', mx - miss.width - 14, 46, 18, missColor);
    this.hintBtn.setEnabled(p.hints > 0 && !this.done);
  }

  /** Every judged move goes through here: mastery, counters, feedback. */
  protected judged(correct: boolean, x: number, y: number): void {
    record(session().progress, this.level.concept_id, correct);
    if (!correct) {
      this.mistakes++;
      toast(this, x, y, 'Not quite', C.pink);
    }
    this.refresh();
  }

  private useHint(): void {
    const p = session().progress;
    if (p.hints <= 0 || this.done) return;
    if (this.hint()) {
      p.hints--;
      this.assists++;
      save();
      this.refresh();
    }
  }

  private switchGame(to: GameKind): void {
    if (this.done) return;
    const s = session();
    s.swapped[this.level.id] = !(s.swapped[this.level.id] ?? false);
    closeClip();
    this.scene.start(SCENE_OF[to], { levelId: this.level.id });
  }

  protected finish(): void {
    if (this.done) return;
    this.done = true;
    const s = session();
    const got = stars(this.mistakes + this.assists);
    s.progress.stars[this.level.id] = Math.max(s.progress.stars[this.level.id] ?? 0, got);
    if (!s.progress.attempted.includes(this.level.concept_id)) s.progress.attempted.push(this.level.concept_id);
    const idx = s.spec.levels.findIndex(l => l.id === this.level.id);
    s.progress.node = Math.max(s.progress.node, idx + 1);
    s.wins.push(`${this.level.id}:${this.kind}`);
    save();
    this.refresh();

    const veil = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.45).setDepth(39).setInteractive();
    const panel = this.add.container(W / 2, H / 2).setDepth(40);
    const g = this.add.graphics();
    drawPanel(g, 0, 0, 480, 280, { stroke: C.green });
    const title = text(this, 0, -92, 'Level cleared', 34, C.green, { hand: true }).setOrigin(0.5);
    const row = starRow(this, 0, -26, got, 3, 46);
    const note = text(this, 0, 30,
      this.mistakes === 0 && this.assists === 0 ? 'No mistakes.' :
        `${this.mistakes} mistake${this.mistakes === 1 ? '' : 's'}${this.assists ? `, ${this.assists} hint${this.assists === 1 ? '' : 's'}` : ''}.`,
      17, C.dim).setOrigin(0.5);
    const go = button(this, 0, 92, 'Continue', () => this.leave(), { key: 'ENTER', primary: true, color: C.green, width: 200 });
    panel.add([g, title, row, note, go]);
    panel.setScale(0.92).setAlpha(0);
    veil.setAlpha(0);
    this.tweens.add({ targets: veil, alpha: 1, duration: 200 });
    this.tweens.add({ targets: panel, scale: 1, alpha: 1, duration: 240, ease: 'Back.easeOut' });
  }

  protected leave(): void {
    closeClip();
    this.scene.start(session().home, { from: this.level.id });
  }
}
