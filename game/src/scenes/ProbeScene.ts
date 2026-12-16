// C, the side quest: a memory shard. One question aimed at a likely misunderstanding. A wrong
// answer explains why and replays the exact moment of the lecture; then the player tries again.
// One panel holds it all and grows to fit the explanation once there is one.
import * as Phaser from 'phaser';
import { closeClip, playClip } from '../clip';
import { record } from '../progress';
import type { Probe } from '../spec';
import { concept, save, session } from '../state';
import { board, button, C, drawPanel, H, hdCamera, hex, rowRight, text, W, type Button } from '../theme';
import { choiceList, listBottom, type Choice } from './choices';
import { backLabel } from './ui';

const PANEL_W = 940;
const PAD = 36;

export class ProbeScene extends Phaser.Scene {
  private probe!: Probe;
  private tiles: Choice[] = [];
  private tried = new Set<number>();
  private solved = false;
  private why!: Phaser.GameObjects.Text;
  private frameG!: Phaser.GameObjects.Graphics;
  private body!: Phaser.GameObjects.Container;
  private row!: Phaser.GameObjects.Container;
  private watch!: Button;

  constructor() { super('probe'); }

  init(data: { probeId: string }): void {
    const p = session().spec.probes.find(x => x.id === data.probeId);
    if (!p) throw new Error(`no probe ${data.probeId}`);
    this.probe = p;
    this.tried = new Set();
    this.solved = false;
  }

  create(): void {
    hdCamera(this);
    board(this);
    const c = concept(this.probe.concept_id);
    this.frameG = this.add.graphics();
    this.body = this.add.container(W / 2, 0);
    const left = -PANEL_W / 2 + PAD;
    const shard = this.add.graphics();
    shard.fillStyle(C.cyan, 0.18).fillTriangle(left + 20, 0, left + 40, 26, left + 20, 56).fillTriangle(left + 20, 0, left, 26, left + 20, 56);
    shard.lineStyle(2.5, C.cyan, 1).strokeTriangle(left + 20, 0, left + 40, 26, left + 20, 56).strokeTriangle(left + 20, 0, left, 26, left + 20, 56);
    const title = text(this, left + 60, -4, 'Side quest: a memory shard', 30, C.cyan, { hand: true });
    const sub = text(this, left + 62, 46, `Something about "${c?.name ?? 'this idea'}" may have slipped.`, 16, C.dim, { width: PANEL_W - PAD * 2 - 62 });
    const prompt = text(this, left, sub.y + sub.height + 26, this.probe.prompt, 24, C.chalk, { width: PANEL_W - PAD * 2, bold: true });
    this.tiles = choiceList(this, 0, prompt.y + prompt.height + 18, PANEL_W - PAD * 2, this.probe.options, i => this.pick(i));
    this.why = text(this, left, listBottom(this.tiles) + 18, '', 17, C.chalk, { width: PANEL_W - PAD * 2 });
    this.body.add([shard, title, sub, prompt, ...this.tiles, this.why]);
    this.row = this.add.container(W / 2, 0);
    this.watch = button(this, 0, 0, 'Watch the moment', () => this.replay(), { color: C.cyan, size: 15, key: 'W', icon: 'play' });
    const back = button(this, 0, 0, backLabel(), () => this.leave(), { color: C.dim, size: 15, key: 'ESC' });
    this.row.add([this.watch, back]);
    rowRight([back, this.watch], PANEL_W / 2 - PAD);
    this.relayout();
    this.cameras.main.fadeIn(250, 24, 33, 31);
  }

  /** Size the panel to its content and centre it on the board. */
  private relayout(): void {
    const contentH = (this.why.text ? this.why.y + this.why.height : listBottom(this.tiles)) + 30 + 44;
    const h = PAD + contentH + PAD - 10;
    const y0 = Math.max(24, H / 2 - h / 2);
    this.frameG.clear();
    drawPanel(this.frameG, W / 2, y0 + h / 2, PANEL_W, h, { stroke: C.cyan, radius: 24, fill: C.boardDeep });
    this.body.setY(y0 + PAD);
    this.row.setY(y0 + h - PAD - 12);
  }

  private pick(i: number): void {
    if (this.solved || this.tried.has(i)) return;
    const o = this.probe.options[i];
    record(session().progress, this.probe.concept_id, o.correct);
    if (o.correct) {
      this.solved = true;
      this.tiles[i].mark('right');
      this.why.setText(`Right. ${o.why}`).setColor(hex(C.green));
      const p = session().progress;
      if (!p.probesDone.includes(this.probe.id)) p.probesDone.push(this.probe.id);
      // A cleared shard is real evidence of understanding: count it twice.
      record(p, this.probe.concept_id, true);
      save();
      const go = button(this, 0, 0, 'Shard restored: continue', () => this.leave(), { color: C.green, key: 'ENTER', primary: true, size: 15 });
      this.row.removeAll(true);
      this.row.add(go);
      rowRight([go], PANEL_W / 2 - PAD);
    } else {
      this.tried.add(i);
      this.tiles[i].mark('wrong');
      this.why.setText(`Not quite. ${o.why}  Watch the moment from the lecture, then try again.`).setColor(hex(C.pink));
      save();
      this.time.delayedCall(700, () => this.replay());
    }
    this.relayout();
  }

  private replay(): void {
    const ev = this.probe.evidence[0];
    if (ev) playClip(session().video, ev);
    if (this.watch.active) this.watch.setEnabled(true);
  }

  private leave(): void {
    closeClip();
    this.scene.start(session().home, {});
  }
}
