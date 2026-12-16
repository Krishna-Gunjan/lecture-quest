// B, the filler encounter: Pip, the companion, says something about the lecture. Sometimes it
// is right and sometimes it repeats a common mistake. Judge it: catching a mistake teaches Pip,
// which earns a hint. Runs as an overlay on the map. The panel is sized to what it holds:
// Pip and the speech bubble on top, the two answers (later the verdict) below.
import * as Phaser from 'phaser';
import { record } from '../progress';
import type { CompanionLine } from '../spec';
import { save, session } from '../state';
import { answerTile, button, C, drawBubble, drawIcon, drawPanel, H, hdCamera, rowRight, text, toast, W, type Button } from '../theme';
import { Pip } from '../cast/actors';
import { watchButton } from './ui';

const PANEL_W = 860;
const PAD = 34;
const GAP = 26;

export class CompanionScene extends Phaser.Scene {
  private line!: CompanionLine;
  private next!: () => void;
  private answered = false;
  private frameG!: Phaser.GameObjects.Graphics;
  private top!: Phaser.GameObjects.Container;
  private lower!: Phaser.GameObjects.Container;
  private topH = 0;
  private pip!: Pip;

  constructor() { super('companion'); }

  init(data: { lineId: string; next: () => void }): void {
    const l = session().spec.companion.find(x => x.id === data.lineId);
    if (!l) throw new Error(`no companion line ${data.lineId}`);
    this.line = l;
    this.next = data.next;
    this.answered = false;
  }

  create(): void {
    hdCamera(this);
    this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive();
    this.frameG = this.add.graphics();
    this.top = this.add.container(0, 0);
    this.lower = this.add.container(0, 0);
    this.buildTop();
    this.showQuestion();
    this.cameras.main.fadeIn(180, 0, 0, 0);
  }

  /** Pip in its ring, the name under it, and the speech bubble pointing at it. */
  private buildTop(): void {
    const left = -PANEL_W / 2 + PAD;
    const ring = this.add.graphics();
    ring.fillStyle(C.panel, 1).fillCircle(left + 62, 62, 62);
    ring.lineStyle(3, C.cyan, 1).strokeCircle(left + 62, 62, 62);
    this.pip = new Pip(this, left + 62, 66, { scale: 2.3, size: 'large' });
    this.pip.talk(true);
    this.time.delayedCall(1800, () => this.pip.talk(false));
    const name = text(this, left + 62, 136, 'Pip', 20, C.cyan, { hand: true }).setOrigin(0.5, 0);
    const bx = left + 124 + 40, bw = PANEL_W / 2 - PAD - bx;
    const words = text(this, bx + 28, 0, `"${this.line.line}"`, 24, C.chalk, { width: bw - 56 });
    const bh = Math.max(96, words.height + 44);
    words.setY((bh - words.height) / 2);
    const bubble = this.add.graphics();
    drawBubble(bubble, bx, 0, bw, bh, { side: 'left', at: Math.min(62, bh / 2) }, C.cyan);
    this.top.add([ring, this.pip, name, bubble, words]);
    this.topH = Math.max(bh, 170);
  }

  /** Redraw the panel round the top part and a lower part of the given height; centre it. */
  private frame(lowerH: number): void {
    const h = PAD + this.topH + GAP + lowerH + PAD;
    const y0 = H / 2 - h / 2;
    this.frameG.clear();
    drawPanel(this.frameG, W / 2, H / 2, PANEL_W, h, { stroke: C.cyan, radius: 24 });
    this.top.setPosition(W / 2, y0 + PAD);
    this.lower.setPosition(W / 2, y0 + PAD + this.topH + GAP);
  }

  private showQuestion(): void {
    this.lower.removeAll(true);
    const ask = text(this, 0, 0, 'Is Pip right?', 22, C.chalk, { hand: true }).setOrigin(0.5, 0);
    const tw = (PANEL_W - PAD * 2 - 24) / 2;
    const yes = answerTile(this, -tw / 2 - 12, 52 + 36, tw, 72, { label: 'Pip is right', sub: 'It matches the lecture', icon: 'check', color: C.green, keys: ['Y'] }, () => this.answer(true));
    const no = answerTile(this, tw / 2 + 12, 52 + 36, tw, 72, { label: 'Not quite, Pip', sub: 'That is a mistake', icon: 'cross', color: C.pink, keys: ['N'] }, () => this.answer(false));
    this.lower.add([ask, yes, no]);
    this.frame(52 + 72);
  }

  private answer(saysTrue: boolean): void {
    if (this.answered) return;
    this.answered = true;
    const ok = saysTrue === this.line.is_true;
    const p = session().progress;
    record(p, this.line.concept_id, ok);
    p.linesSeen.push(this.line.id);
    p.movesSinceCompanion = 0;
    if (ok && !this.line.is_true) p.hints++;
    save();

    const heading = ok
      ? (this.line.is_true ? 'Right: Pip has it.' : 'You taught Pip.')
      : (this.line.is_true ? 'Pip was right this time.' : 'That one is a common mistake.');
    const color = ok ? C.green : C.pink;
    this.lower.removeAll(true);
    const g = this.add.graphics();
    g.fillStyle(color, 1).fillCircle(-PANEL_W / 2 + PAD + 20, 18, 18);
    drawIcon(g, ok ? 'check' : 'cross', -PANEL_W / 2 + PAD + 20, 18, 22, C.boardDeep);
    const head = text(this, -PANEL_W / 2 + PAD + 52, 0, heading, 26, color, { hand: true });
    const why = text(this, -PANEL_W / 2 + PAD + 52, head.height + 6, this.line.explanation, 17, C.chalk, { width: PANEL_W - PAD * 2 - 52 });
    const rowY = why.y + why.height + 40;
    const buttons: Button[] = [];
    if (!ok) {
      buttons.push(watchButton(this, 0, rowY, this.line.evidence));
    }
    buttons.push(button(this, 0, rowY, 'Walk on', () => this.close(), { key: 'ENTER', primary: true, size: 16 }));
    rowRight(buttons.reverse(), PANEL_W / 2 - PAD);
    this.lower.add([g, head, why, ...buttons]);
    this.frame(rowY + 24);
    if (ok) {
      this.pip.hop();
      if (!this.line.is_true) toast(this, W / 2 - PANEL_W / 2 + PAD + 62, this.top.y - 10, '+1 hint', C.yellow);
    }
  }

  private close(): void {
    this.scene.stop();
    this.next();
  }
}
