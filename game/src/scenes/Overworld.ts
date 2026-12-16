// The map: the lecture laid out as a chalk path, one stop per idea in the order it was taught,
// the Muddle at the end. Side quests (?) appear beside ideas the player found hard. Pip walks
// along and now and then says something worth checking.
import * as Phaser from 'phaser';
import { GAME_NAME, hashSeed, rng, SCENE_OF, statements } from '../logic';
import { mastery, resetProgress, shakyConcepts, totalStars } from '../progress';
import { gameOf, save, session } from '../state';
import { board, button, C, chalkLine, drawIcon, H, hdCamera, reducedMotion, starRow, text, W } from '../theme';
import { Hero, Pip } from '../cast/actors';
import { drawMuddle } from './sprites';
import { lookButton } from './ui';

/** Where the student's feet stand, relative to a stop. Pip hovers at the student's perch. */
const HERO_AT = { x: -6, y: -30 };

export class Overworld extends Phaser.Scene {
  private points: { x: number; y: number }[] = [];
  private standing = 0;
  private student!: Hero;
  private pip!: Pip;
  private walking = false;
  private confirmReset = false;

  constructor() { super('overworld'); }

  create(): void {
    hdCamera(this);
    const s = session();
    const levels = s.spec.levels;
    const total = levels.length + (s.spec.boss ? 1 : 0);
    board(this);
    text(this, 40, 26, s.spec.lecture.title, 34, C.chalk, { hand: true });
    const starCount = totalStars(s.progress);
    const hud = this.add.graphics();
    const hintsT = text(this, W - 40, 44, `${s.progress.hints}`, 18, C.yellow, { bold: true }).setOrigin(1, 0.5);
    drawIcon(hud, 'bulb', W - 40 - hintsT.width - 16, 44, 20, C.yellow);
    const starsT = text(this, W - 40 - hintsT.width - 44, 44, `${starCount} of ${levels.length * 3}`, 18, C.chalk, { bold: true }).setOrigin(1, 0.5);
    drawIcon(hud, 'star', W - 40 - hintsT.width - 44 - starsT.width - 16, 44, 22, C.yellow);
    if (s.spec.report.corrected_by === '') {
      text(this, W - 40, 66, 'Draft: facts not yet checked a second time', 14, C.pink).setOrigin(1, 0);
    }

    this.points = layout(total);
    const g = this.add.graphics();
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1], b = this.points[i];
      const color = i <= s.progress.node ? C.chalk : C.faint;
      if (Math.abs(a.x - b.x) < 1) {
        // A turn down to the next row: go round the outside, clear of the stop's title and chip
        // (titles are 180 wide, centred on the stop).
        const side = a.x > W / 2 ? 1 : -1, out = a.x + side * 108;
        chalkLine(g, a.x + side * 28, a.y, out, a.y, color, 3, i * 7);
        chalkLine(g, out, a.y, out, b.y, color, 3, i * 7 + 1);
        chalkLine(g, out, b.y, b.x + side * 28, b.y, color, 3, i * 7 + 2);
      } else {
        chalkLine(g, a.x, a.y, b.x, b.y, color, 3, i * 7);
      }
    }

    const shaky = shakyConcepts(s.progress);
    levels.forEach((lv, i) => {
      const p = this.points[i];
      const open = i <= s.progress.node;
      const got = s.progress.stars[lv.id] ?? 0;
      const color = got ? C.green : open ? C.yellow : C.faint;
      const node = this.stop(p.x, p.y, 28, color, open, got > 0);
      text(this, p.x, p.y, `${i + 1}`, 22, open ? color : C.dim, { hand: true }).setOrigin(0.5);
      const title = text(this, p.x, p.y + 38, lv.title, 15, open ? C.chalk : C.dim, { width: 180, align: 'center', bold: open }).setOrigin(0.5, 0);
      if (!open) title.setAlpha(0.55);
      const below = title.y + title.height + 12;
      if (got) starRow(this, p.x, below, got, 3, 16);
      else this.chip(p.x, below, GAME_NAME[gameOf(lv)], open ? C.yellow : C.faint);
      if (open) {
        node.setInteractive({ useHandCursor: true });
        node.on('pointerup', () => this.goTo(i));
      }
      // C: a side quest beside an idea that is still shaky.
      const probe = s.spec.probes.find(pr => pr.concept_id === lv.concept_id && !s.progress.probesDone.includes(pr.id));
      if (probe && shaky.has(lv.concept_id)) {
        const q = this.add.container(p.x + 34, p.y - 40);
        const d = this.add.graphics();
        d.lineStyle(3, C.cyan, 1).beginPath();
        d.moveTo(0, -16); d.lineTo(16, 0); d.lineTo(0, 16); d.lineTo(-16, 0); d.closePath(); d.strokePath();
        const mark = text(this, 0, 0, '?', 18, C.cyan, { hand: true }).setOrigin(0.5);
        const hit = this.add.rectangle(0, 0, 36, 36, 0, 0.001).setInteractive({ useHandCursor: true });
        hit.on('pointerup', () => !this.walking && this.scene.start('probe', { probeId: probe.id }));
        q.add([d, mark, hit]);
        if (!reducedMotion()) this.tweens.add({ targets: q, scale: 1.12, duration: 700, yoyo: true, repeat: -1 });
        text(this, p.x + 54, p.y - 48, `${Math.round(mastery(s.progress, lv.concept_id) * 100)}%`, 12, C.cyan);
      }
    });

    if (s.spec.boss) {
      const p = this.points[total - 1];
      const open = s.progress.node >= levels.length;
      const color = s.progress.bossBeaten ? C.green : open ? C.pink : C.faint;
      const node = this.stop(p.x, p.y, 38, color, open, s.progress.bossBeaten);
      drawMuddle(this, p.x, p.y, 0.55).setAlpha(open ? 1 : 0.4);
      text(this, p.x, p.y + 46, s.spec.boss.name, 17, color, { hand: true }).setOrigin(0.5, 0);
      if (open) {
        node.setInteractive({ useHandCursor: true });
        node.on('pointerup', () => this.goTo(total - 1));
      }
    }

    this.standing = Math.min(this.registry.get('standing') ?? s.progress.node, total - 1);
    const at = this.points[this.standing];
    this.student = new Hero(this, at.x + HERO_AT.x, at.y + HERO_AT.y, { scale: 0.72 }).setDepth(10);
    const pp = this.student.perch();
    this.pip = new Pip(this, pp.x, pp.y, { scale: 0.9 }).setDepth(10);

    text(this, 40, H - 112, 'Each stop is one idea from the lecture, in the order it was taught. A ? is a side quest: a moment\nyou may have misunderstood. Pip sometimes says something about the lecture: decide if it is true.',
      14, C.dim);
    const credit = s.spec.lecture.attribution;
    if (credit) text(this, 40, H - 70, credit, 12, C.dim).setAlpha(0.7);
    const reset = button(this, W - 110, H - 46, 'Start over', () => {
      if (!this.confirmReset) { this.confirmReset = true; reset.setLabel('Sure? Click again'); return; }
      s.progress = resetProgress(s.spec.lecture.id);
      this.registry.set('standing', 0);
      this.scene.restart();
    }, { color: C.dim, size: 14 });
    reset.setX(W - 40 - reset.width / 2);
    const roomView = button(this, 0, 30, 'Room view', () => { s.home = 'room'; this.scene.start('room'); }, { color: C.dim, size: 13 });
    roomView.setPosition(W - 40 - roomView.width / 2, 100);
    const look = lookButton(this, 0, 30);
    look.setPosition(roomView.x - roomView.width / 2 - 10 - look.width / 2, 100);
    // Bonus: the chalk dash, once a stop is cleared and there are enough judged statements.
    if (statements(s.spec).length >= 4) {
      const ready = s.progress.node >= 1;
      const dash = button(this, 0, H - 46, ready ? `Chalk dash${s.progress.dashBest ? `  (best ${s.progress.dashBest})` : ''}` : 'Chalk dash: clear a stop first',
        () => !this.walking && this.scene.start('dash'), { color: C.yellow, size: 15, icon: 'bolt', key: ready ? 'D' : undefined });
      dash.setX(reset.x - reset.width / 2 - 14 - dash.width / 2).setEnabled(ready);
    }
    // The map's keys rest while Pip is talking over it, or a key meant for Pip moves the player too.
    const free = () => !this.walking && !this.scene.isActive('companion');
    this.input.keyboard?.on('keydown-RIGHT', () => free() && this.goTo(Math.min(this.standing + 1, this.lastOpen())));
    this.input.keyboard?.on('keydown-LEFT', () => free() && this.goTo(Math.max(this.standing - 1, 0)));
    this.input.keyboard?.on('keydown-ENTER', () => free() && this.enter(this.standing));
    // The page's review link shows on the map only, where it cannot cover a level's buttons.
    document.body.classList.add('on-map');
    this.events.once('shutdown', () => document.body.classList.remove('on-map'));
    this.cameras.main.fadeIn(250, 24, 33, 31);
  }

  /** A stop on the path: a raised disc, ringed in its state's colour. Clickable when open. */
  private stop(x: number, y: number, r: number, color: number, open: boolean, done: boolean): Phaser.GameObjects.Arc {
    const g = this.add.graphics();
    g.fillStyle(C.shadow, 0.5).fillCircle(x + 2, y + 6, r);
    g.fillStyle(done ? 0x2d3f33 : C.panel, 1).fillCircle(x, y, r);
    g.fillStyle(0xffffff, 0.05).fillCircle(x - r * 0.25, y - r * 0.3, r * 0.55);
    g.lineStyle(open ? 3.5 : 2.5, color, open ? 1 : 0.7).strokeCircle(x, y, r);
    if (open && !done) g.lineStyle(6, color, 0.15).strokeCircle(x, y, r + 6);
    return this.add.circle(x, y, r + 4, 0, 0.001);
  }

  /** A small rounded label, e.g. the game a stop plays. */
  private chip(x: number, y: number, label: string, color: number): void {
    const t = text(this, x, y, label, 12, color, { bold: true }).setOrigin(0.5);
    const g = this.add.graphics();
    g.fillStyle(color, 0.12).fillRoundedRect(x - t.width / 2 - 9, y - 10, t.width + 18, 20, 10);
    g.lineStyle(1.5, color, 0.6).strokeRoundedRect(x - t.width / 2 - 9, y - 10, t.width + 18, 20, 10);
    this.children.bringToTop(t);
  }

  private lastOpen(): number {
    const s = session();
    const levelsOpen = Math.min(s.progress.node, s.spec.levels.length - 1);
    return s.spec.boss && s.progress.node >= s.spec.levels.length ? s.spec.levels.length : levelsOpen;
  }

  /** Walk to a stop (along the path), maybe meet Pip on the way, then enter it. */
  goTo(target: number): void {
    if (this.walking) return;
    if (target === this.standing) { this.enter(target); return; }
    this.walking = true;
    const path: { x: number; y: number }[] = [];
    const step = target > this.standing ? 1 : -1;
    for (let i = this.standing + step; step > 0 ? i <= target : i >= target; i += step) path.push(this.points[i]);
    const hop = reducedMotion() ? 1 : 260;
    let from = { x: this.student.x, y: this.student.y };
    this.tweens.chain({
      targets: this.student,
      tweens: path.map(p => {
        const to = { x: p.x + HERO_AT.x, y: p.y + HERO_AT.y };
        const leg = { dx: to.x - from.x, dy: to.y - from.y };
        from = to;
        return { ...to, duration: hop, ease: 'Sine.easeInOut', onStart: () => this.student.steer(leg.dx, leg.dy) };
      }),
      onComplete: () => {
        this.student.stand();
        this.standing = target;
        this.registry.set('standing', target);
        this.walking = false;
        this.maybeMeetPip(() => this.enter(target));
      },
    });
  }

  /** Pip flies after the student on its spring. */
  update(_t: number, dtMs: number): void {
    this.pip.follow(this.student.perch(), dtMs);
  }

  /** B: every few moves, Pip may say something to judge. */
  private maybeMeetPip(then: () => void): void {
    const s = session();
    s.progress.movesSinceCompanion++;
    save();
    const unseen = s.spec.companion.filter(l => !s.progress.linesSeen.includes(l.id));
    const roll = rng(hashSeed(`${s.spec.lecture.id}:${s.progress.linesSeen.length}:${s.progress.movesSinceCompanion}`))();
    if (unseen.length && s.progress.movesSinceCompanion >= 2 && roll < 0.6) {
      this.scene.launch('companion', { lineId: unseen[0].id, next: then });
      return;
    }
    then();
  }

  enter(i: number): void {
    const s = session();
    if (i < s.spec.levels.length) {
      const lv = s.spec.levels[i];
      this.scene.start(SCENE_OF[gameOf(lv)], { levelId: lv.id });
    } else if (s.spec.boss) {
      this.scene.start('boss');
    }
  }
}

/** A serpentine path: rows of up to five stops, alternating direction. */
function layout(n: number): { x: number; y: number }[] {
  const perRow = Math.min(5, Math.max(2, Math.ceil(n / Math.ceil(n / 5))));
  const rows = Math.ceil(n / perRow);
  const top = 190, bottom = H - 222;   // the last row's titles stay clear of the help text
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / perRow), col = i % perRow;
    const c = row % 2 === 0 ? col : perRow - 1 - col;
    const x = 170 + (c * (W - 340)) / Math.max(1, perRow - 1);
    const y = rows === 1 ? (top + bottom) / 2 : top + (row * (bottom - top)) / (rows - 1);
    pts.push({ x, y: y + (c % 2 ? 18 : -6) });
  }
  return pts;
}
