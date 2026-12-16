// The escape-room world: one room at a time, set in a place that fits the lecture (a garden for
// photosynthesis, a mine for minerals…). Walk with the arrow keys / WASD or by clicking the
// floor; press E (or click) to use what is in reach. Each puzzle object opens one idea's game;
// the TV on the wall replays the lecture's moments; a note on the floor is a side quest. When
// every puzzle in the room is solved the door opens. The last room's way out is held by the
// Muddle (the boss); beat it to escape.
import * as Phaser from 'phaser';
import { GAME_NAME, SCENE_OF, statements } from '../logic';
import { isSolved, resetProgress, shakyConcepts, totalStars } from '../progress';
import type { Level } from '../spec';
import { gameOf, save, session } from '../state';
import {
  bindKey, button, C, drawIcon, drawPanel, H, hdCamera, hex, reducedMotion, rowRight, starRow, text, W, ZOOM,
  type Button,
} from '../theme';
import { DOOR, planRooms, pickTheme, spotsFor, START, topicProps, TV, type RoomPlan, type Spot } from '../world/plan';
import { DRAW, type Footprint, type PropKind } from '../world/props';
import { FLOOR_BOTTOM, SIDE, THEMES, WALL_BOTTOM, WALL_TOP, type Theme } from '../world/themes';
import { Hero, Pip } from '../cast/actors';
import { drawMuddle } from './sprites';
import { lookButton, playMoment } from './ui';

const SPEED = 230;
const REACH = 64;
/** The student's feet sit just below the physics body's centre; it is drawn at this scale. */
const FEET = 4;
const HERO_SCALE = 1.1;

interface Usable {
  id: string;
  x: number; y: number;          // where the player stands to use it is near here
  label(): string;
  ready(): boolean;              // false: shown greyed (e.g. a locked door)
  use(): void;
}

/** The lecture's setting: ?world=<id> in the address wins, else the lecture's own words. */
export function lectureTheme(): Theme {
  const s = session();
  const asked = new URLSearchParams(location.search).get('world');
  if (asked && asked in THEMES) return THEMES[asked as keyof typeof THEMES];
  return THEMES[pickTheme([s.spec.lecture.title, ...s.spec.concepts.flatMap(c => [c.name, c.summary])])];
}

export function lectureRooms(): RoomPlan[] {
  const s = session();
  return planRooms(s.spec.levels.map(l => l.id), !!s.spec.boss);
}

export class RoomScene extends Phaser.Scene {
  private theme!: Theme;
  private plan!: RoomPlan;
  private rooms: RoomPlan[] = [];
  private body!: Phaser.GameObjects.Zone;
  private hero!: Hero;
  private pip!: Pip;
  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private target: Spot | null = null;
  private pending: Usable | null = null;
  private usables: Usable[] = [];
  private prompt!: Phaser.GameObjects.Container;
  private promptText!: Phaser.GameObjects.Text;
  private near: Usable | null = null;
  private modal: Phaser.GameObjects.Container | null = null;
  private doorG!: Phaser.GameObjects.Graphics;
  private stuckFor = 0;
  private lastPos = { x: 0, y: 0 };   // where the body was last frame, to tell walking from pushing
  private confirmReset = false;
  private escapeShown = false;
  /** Fixed while the room is open: stars only change in the games, which leave this scene. */
  private open = false;
  private levels: Level[] = [];

  constructor() { super('room'); }

  create(): void {
    hdCamera(this);
    const s = session();
    this.rooms = lectureRooms();
    this.theme = lectureTheme();
    const index = Math.min(s.roomState?.room ?? s.progress.room ?? 0, this.rooms.length - 1);
    this.plan = this.rooms[index];
    this.levels = this.plan.levelIds.map(id => s.spec.levels.find(l => l.id === id)).filter((l): l is Level => !!l);
    this.open = this.plan.final ? s.progress.bossBeaten : this.levels.every(l => isSolved(s.progress, l.id));
    this.usables = [];
    this.escapeShown = false;
    this.modal = null;
    this.target = null;
    this.pending = null;
    this.solids = this.physics.add.staticGroup();
    this.physics.world.setBounds(SIDE + 6, WALL_BOTTOM - 6, W - SIDE * 2 - 12, FLOOR_BOTTOM - WALL_BOTTOM);

    this.buildRoom();
    this.buildHero(s.roomState?.room === index ? s.roomState : START);
    this.buildHud();
    this.buildPrompt();

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys({ up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', w: 'W', a: 'A', s: 'S', d: 'D' }) as RoomScene['keys'];
    const useKey = () => {
      if (this.modal || !this.near?.ready()) return;
      this.hero.lookAt(this.near.x, this.near.y - 30);
      this.near.use();
    };
    for (const k of ['E', 'SPACE', 'ENTER']) bindKey(this, k, this.hero, useKey);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.modal) return;
      // a click on (or just by) something usable walks there and uses it; else walk to the spot
      const hit = this.usables.find(u => Math.hypot(u.x - p.worldX, u.y - 40 - p.worldY) < 80) ?? null;
      if (!hit && p.worldY < WALL_BOTTOM - 20) return;
      this.target = hit ? { x: hit.x, y: Math.max(hit.y + 14, WALL_BOTTOM + 12) } : { x: p.worldX, y: p.worldY };
      this.pending = hit;
    });
    document.body.classList.add('on-map');
    this.events.once('shutdown', () => document.body.classList.remove('on-map'));
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.maybeMeetPip(index);
  }

  // ---- building the room ------------------------------------------------------------------

  private buildRoom(): void {
    const s = session();
    const t = this.theme, p = t.palette;
    const spots = spotsFor(s.spec.lecture.id, this.plan.index);
    const levels = this.levels;

    // Everything that never changes is drawn once into one HD texture.
    const g = this.make.graphics({}, false);
    g.fillStyle(0x0d1211, 1).fillRect(0, 0, W, H);
    t.floor(g);
    t.wall(g);
    g.fillStyle(p.wallDark, 1).fillRect(0, WALL_TOP, SIDE, FLOOR_BOTTOM - WALL_TOP).fillRect(W - SIDE, WALL_TOP, SIDE, FLOOR_BOTTOM - WALL_TOP);
    g.fillStyle(p.wallDark, 1).fillRect(0, FLOOR_BOTTOM, W, H - FLOOR_BOTTOM);
    g.fillStyle(p.trim, 0.6).fillRect(SIDE, FLOOR_BOTTOM, W - SIDE * 2, 3);
    if (!this.plan.final) this.drawTv(g);

    // Puzzle furniture, one per idea in this room.
    levels.forEach((lv, k) => {
      const at = spots.puzzles[k];
      const { kind, noun } = t.puzzle[lv.data.mechanic];
      const fp = DRAW[kind](g, at.x, at.y, p);
      this.solid(at, fp);
      this.puzzleTag(lv, at, noun);
      this.usables.push({
        id: `puzzle:${lv.id}`, x: at.x, y: at.y + fp.h / 2,
        label: () => `${noun}: ${lv.title} (${GAME_NAME[gameOf(lv)]})`,
        ready: () => true,
        use: () => this.openPuzzle(lv),
      });
    });

    // Objects from the topic itself first, then the setting's own furniture.
    const topic = [...new Set(levels.flatMap(lv => {
      const c = s.spec.concepts.find(x => x.id === lv.concept_id);
      return topicProps(`${lv.title} ${c?.name ?? ''} ${c?.summary ?? ''} ${JSON.stringify(lv.data)}`, 2);
    }))];
    const decor: PropKind[] = [...topic, ...t.decor].slice(0, spots.decor.length);
    decor.forEach((kind, k) => this.solid(spots.decor[k], DRAW[kind](g, spots.decor[k].x, spots.decor[k].y, p)));

    // The final room: the chalk dash machine stands where a puzzle would.
    if (this.plan.final && statements(s.spec).length >= 4) {
      const at = spots.puzzles[0];
      this.solid(at, DRAW.console(g, at.x, at.y, p));
      this.tag(at.x, at.y - 96, 'Chalk dash machine', 'True or false about the lecture', C.yellow);
      this.usables.push({ id: 'dash', x: at.x, y: at.y + 24, label: () => 'Play the chalk dash', ready: () => true,
        use: () => this.leaveTo('dash') });
    }

    // The room looks the same every visit: render its picture once, reuse it after that.
    const key = `room:${s.spec.lecture.id}:${t.id}:${this.plan.index}`;
    if (!this.textures.exists(key)) {
      const tex = this.textures.addDynamicTexture(key, Math.round(W * ZOOM), Math.round(H * ZOOM))!;
      g.setScale(ZOOM);
      tex.draw(g, 0, 0);
      tex.render();
    }
    g.destroy();
    this.add.image(0, 0, key).setOrigin(0).setScale(1 / ZOOM).setDepth(-10);

    // Walls are solid; the door and the TV are live objects.
    this.doorG = this.add.graphics().setDepth(-5);
    this.drawDoor();
    this.usables.push({
      id: 'door', x: DOOR.x, y: WALL_BOTTOM + 10,
      label: () => this.doorOpen() ? (this.plan.final ? 'Escape!' : 'Go through the door')
        : this.plan.final ? 'The Muddle blocks the way out' : `Locked: ${this.unsolved().length} puzzle${this.unsolved().length === 1 ? '' : 's'} still to solve`,
      ready: () => this.doorOpen(),
      use: () => this.throughDoor(),
    });
    if (this.plan.final && s.spec.boss) {
      const m = drawMuddle(this, DOOR.x, WALL_BOTTOM + 40, 0.9).setDepth(5);
      if (s.progress.bossBeaten) m.setVisible(false);
      else {
        if (!reducedMotion()) this.tweens.add({ targets: m, y: m.y - 8, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.usables.push({ id: 'boss', x: DOOR.x, y: WALL_BOTTOM + 70, label: () => `Face ${s.spec.boss!.name}`, ready: () => true,
          use: () => this.leaveTo('boss') });
      }
    }
    if (!this.plan.final) {
      this.usables.push({ id: 'tv', x: TV.x, y: WALL_BOTTOM + 10, label: () => 'Watch the TV: the lecture\'s moments', ready: () => true,
        use: () => this.openTv() });
    }

    // Side quests: a note on the floor beside an idea that is still shaky.
    const shaky = shakyConcepts(s.progress);
    levels.forEach((lv, k) => {
      const probe = s.spec.probes.find(pr => pr.concept_id === lv.concept_id && !s.progress.probesDone.includes(pr.id));
      if (!probe || !shaky.has(lv.concept_id)) return;
      const at = spots.puzzles[k];
      const nx = Phaser.Math.Clamp(at.x + (at.x < W / 2 ? 120 : -120), SIDE + 40, W - SIDE - 40), ny = at.y + 70;
      const note = this.add.graphics().setDepth(1);
      note.fillStyle(C.shadow, 0.35).fillEllipse(nx + 2, ny + 6, 50, 14);
      note.fillStyle(C.paper, 1).fillRect(nx - 20, ny - 14, 40, 28);
      note.lineStyle(2, C.cyan, 1).strokeRect(nx - 20, ny - 14, 40, 28);
      const q = text(this, nx, ny, '?', 18, C.cyan, { hand: true, bold: true }).setOrigin(0.5).setDepth(1);
      if (!reducedMotion()) this.tweens.add({ targets: [note, q], alpha: 0.55, duration: 800, yoyo: true, repeat: -1 });
      this.usables.push({ id: `note:${probe.id}`, x: nx, y: ny, label: () => 'Read the note: a memory shard', ready: () => true,
        use: () => { this.remember(); this.scene.start('probe', { probeId: probe.id }); } });
    });

    // The walls themselves.
    this.solid({ x: W / 2, y: WALL_BOTTOM - 30 }, { w: W, h: 60 });
  }

  private solid(at: Spot, fp: Footprint): void {
    const z = this.add.zone(at.x, at.y, fp.w, fp.h);
    this.physics.add.existing(z, true);
    this.solids.add(z);
  }

  private drawTv(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(C.shadow, 0.5).fillRoundedRect(TV.x - 86, TV.y - 50, 176, 108, 10);
    g.fillStyle(0x15191b, 1).fillRoundedRect(TV.x - 88, TV.y - 56, 176, 106, 10);
    g.fillStyle(0x1d3a40, 1).fillRoundedRect(TV.x - 78, TV.y - 46, 156, 86, 6);
    g.fillStyle(C.cyan, 0.25).fillRoundedRect(TV.x - 78, TV.y - 46, 156, 30, { tl: 6, tr: 6, bl: 0, br: 0 });
    g.fillStyle(C.cyan, 1).fillTriangle(TV.x - 12, TV.y - 16, TV.x - 12, TV.y + 16, TV.x + 16, TV.y);
    g.fillStyle(C.pink, 1).fillCircle(TV.x + 72, TV.y + 44, 3);
  }

  private drawDoor(): void {
    const g = this.doorG.clear();
    const open = this.doorOpen(), x = DOOR.x, top = WALL_TOP + 14, w = 112, h = WALL_BOTTOM - top;
    g.fillStyle(this.theme.palette.woodDark, 1).fillRoundedRect(x - w / 2 - 10, top - 8, w + 20, h + 8, { tl: 60, tr: 60, bl: 0, br: 0 });
    if (open) {
      g.fillStyle(0x070a0a, 1).fillRoundedRect(x - w / 2, top, w, h, { tl: 54, tr: 54, bl: 0, br: 0 });
      g.fillStyle(C.green, 0.18).fillRoundedRect(x - w / 2, top, w, h, { tl: 54, tr: 54, bl: 0, br: 0 });
      g.fillStyle(C.green, 0.35).fillEllipse(x, WALL_BOTTOM + 6, w + 20, 18);
    } else {
      g.fillStyle(this.theme.palette.wood, 1).fillRoundedRect(x - w / 2, top, w, h, { tl: 54, tr: 54, bl: 0, br: 0 });
      g.lineStyle(2, this.theme.palette.woodDark, 0.8).lineBetween(x, top + 4, x, WALL_BOTTOM);
      // the padlock
      g.fillStyle(C.pink, 1).fillRoundedRect(x - 14, top + 60, 28, 22, 4);
      g.lineStyle(4, C.pink, 1).beginPath().arc(x, top + 60, 9, Math.PI, 0).strokePath();
      g.fillStyle(C.boardDeep, 1).fillCircle(x, top + 70, 3);
    }
  }

  private puzzleTag(lv: Level, at: Spot, noun: string): void {
    const done = isSolved(session().progress, lv.id);
    this.tag(at.x, at.y - 100, noun, lv.title, done ? C.green : C.yellow);
    if (done) {
      starRow(this, at.x, at.y - 66, session().progress.stars[lv.id], 3, 16).setDepth(6);
    } else if (!reducedMotion()) {
      // a twinkle says "use me"
      const spark = this.add.graphics().setDepth(6).setPosition(at.x + 56, at.y - 64);
      drawIcon(spark, 'star', 0, 0, 18, C.yellow);
      this.tweens.add({ targets: spark, scale: 0.4, alpha: 0.3, angle: 90, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  /** A two-line name plate floating over an object. */
  private tag(x: number, y: number, title: string, sub: string, color: number): Phaser.GameObjects.Container {
    const a = text(this, 0, -9, title, 15, color, { bold: true }).setOrigin(0.5);
    const b = text(this, 0, 10, sub, 12, C.chalk).setOrigin(0.5);
    const w = Math.max(a.width, b.width) + 22;
    const g = this.add.graphics();
    g.fillStyle(C.boardDeep, 0.88).fillRoundedRect(-w / 2, -22, w, 44, 12);
    g.lineStyle(1.5, color, 0.9).strokeRoundedRect(-w / 2, -22, w, 44, 12);
    return this.add.container(x, y, [g, a, b]).setDepth(6);
  }

  // ---- the player, Pip, and the prompt ------------------------------------------------------

  private buildHero(at: Spot): void {
    this.body = this.add.zone(at.x, at.y, 26, 18);
    this.physics.add.existing(this.body);
    const b = this.body.body as Phaser.Physics.Arcade.Body;
    b.setCollideWorldBounds(true);
    this.physics.add.collider(this.body, this.solids);
    this.hero = new Hero(this, at.x, at.y + FEET, { scale: HERO_SCALE, dust: true }).setDepth(10);
    const pp = this.hero.perch();
    this.pip = new Pip(this, pp.x, pp.y, { scale: 1.2, floor: 88 }).setDepth(11);
  }

  private buildHud(): void {
    const s = session();
    // the strip along the top: where you are on the left, stars and hints on the right
    const name = this.theme.rooms[this.plan.index % this.theme.rooms.length];
    const title = text(this, 40, 26, this.plan.final ? `${name}: the way out` : name, 22, C.chalk, { hand: true }).setOrigin(0, 0.5).setDepth(21);
    text(this, title.x + title.width + 16, 27, `Room ${this.plan.index + 1} of ${this.rooms.length} in ${this.theme.place}`, 14, C.dim)
      .setOrigin(0, 0.5).setDepth(21);

    const starsGot = totalStars(s.progress);
    const right = W - 40;
    const hints = text(this, right, 26, `${s.progress.hints}`, 17, C.yellow, { bold: true }).setOrigin(1, 0.5).setDepth(21);
    const stars = text(this, right - hints.width - 44, 26, `${starsGot} of ${s.spec.levels.length * 3}`, 17, C.chalk, { bold: true }).setOrigin(1, 0.5).setDepth(21);
    const icons = this.add.graphics().setDepth(21);
    drawIcon(icons, 'bulb', right - hints.width - 16, 26, 19, C.yellow);
    drawIcon(icons, 'star', stars.x - stars.width - 16, 26, 20, C.yellow);

    text(this, W / 2 - 40, H - 26, 'Move: arrow keys, WASD or click the floor.   Use: E or Space.', 14, C.dim).setOrigin(0.5).setDepth(21);
    const reset = button(this, 0, H - 26, 'Start over', () => {
      if (!this.confirmReset) { this.confirmReset = true; reset.setLabel('Sure? Click again'); return; }
      s.progress = resetProgress(s.spec.lecture.id);
      s.roomState = undefined;
      this.scene.restart();
    }, { color: C.dim, size: 13 });
    const map = button(this, 0, H - 26, 'Map view', () => { s.home = 'overworld'; this.remember(); this.scene.start('overworld', {}); },
      { color: C.dim, size: 13 });
    const look = lookButton(this, 0, H - 26, {}, () => this.remember());
    rowRight([reset, map, look], W - 40, 10);
    for (const b of [reset, map, look]) b.setDepth(21);
  }

  private buildPrompt(): void {
    const chip = this.add.graphics();
    this.promptText = text(this, 0, 0, '', 15, C.chalk, { bold: true }).setOrigin(0, 0.5);
    const key = text(this, 0, 0, 'E', 13, C.boardDeep, { bold: true }).setOrigin(0.5);
    this.prompt = this.add.container(0, 0, [chip, this.promptText, key]).setDepth(30).setVisible(false);
    this.prompt.setData('chip', chip).setData('key', key);
  }

  private showPrompt(u: Usable | null): void {
    if (!u) { this.prompt.setVisible(false); return; }
    const ready = u.ready();
    const chip = this.prompt.getData('chip') as Phaser.GameObjects.Graphics;
    const key = this.prompt.getData('key') as Phaser.GameObjects.Text;
    this.promptText.setText(u.label()).setColor(hex(ready ? C.chalk : C.pink));
    const w = this.promptText.width + (ready ? 58 : 28), h = 36;
    chip.clear();
    chip.fillStyle(C.shadow, 0.5).fillRoundedRect(-w / 2 + 2, -h / 2 + 4, w, h, h / 2);
    chip.fillStyle(C.boardDeep, 0.95).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    chip.lineStyle(2, ready ? C.yellow : C.pink, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    if (ready) chip.fillStyle(C.yellow, 1).fillRoundedRect(-w / 2 + 8, -11, 24, 22, 6);
    key.setVisible(ready).setPosition(-w / 2 + 20, 0);
    this.promptText.setX(-w / 2 + (ready ? 42 : 14));
    this.prompt.setData('w', w).setVisible(true);
    this.placePrompt();
  }

  /** Keep the prompt over the player's head, inside the room. */
  private placePrompt(): void {
    const w = this.prompt.getData('w') as number;
    const py = Phaser.Math.Clamp(this.body.y - 96, WALL_BOTTOM + 20, FLOOR_BOTTOM - 30);
    this.prompt.setPosition(Phaser.Math.Clamp(this.body.x, w / 2 + 50, W - w / 2 - 50), py);
  }

  update(_t: number, dtMs: number): void {
    const b = this.body.body as Phaser.Physics.Arcade.Body;
    if (this.modal) { b.setVelocity(0, 0); return; }
    const k = this.keys;
    let vx = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
    let vy = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
    if (vx || vy) { this.target = null; this.pending = null; }
    else if (this.target) {
      const dx = this.target.x - this.body.x, dy = this.target.y - this.body.y, d = Math.hypot(dx, dy);
      if (d < 6) this.arrive();
      else {
        vx = dx / d; vy = dy / d;
        // walking into furniture: give up after a moment rather than push forever. Measured by how
        // far the body really moved: its speed reads the velocity asked for, even when blocked.
        const moved = Math.hypot(this.body.x - this.lastPos.x, this.body.y - this.lastPos.y);
        this.stuckFor = moved < 0.5 ? this.stuckFor + dtMs : 0;
        if (this.stuckFor > 350) this.arrive();
      }
    }
    const len = Math.hypot(vx, vy) || 1;
    b.setVelocity((vx / len) * SPEED, (vy / len) * SPEED);
    this.lastPos = { x: this.body.x, y: this.body.y };

    // the student stands on the body and walks the way it is going; Pip flies behind its shoulder
    this.hero.setPosition(this.body.x, this.body.y + FEET);
    this.hero.steer(vx, vy);
    this.pip.follow(this.hero.perch(), dtMs);

    // the nearest thing in reach gets the prompt
    let best: Usable | null = null, bestD = REACH;
    for (const u of this.usables) {
      const d = Math.hypot(u.x - this.body.x, u.y - this.body.y);
      if (d < bestD) { best = u; bestD = d; }
    }
    if (best !== this.near) { this.near = best; this.showPrompt(best); }
    else if (best) this.placePrompt();
    // walking up into an open doorway goes through it
    if (this.doorOpen() && this.body.y < WALL_BOTTOM + 14 && Math.abs(this.body.x - DOOR.x) < 46) this.throughDoor();
  }

  /** Reached the clicked point (or stuck): use what was clicked, if anything. */
  private arrive(): void {
    this.target = null;
    this.stuckFor = 0;
    const u = this.pending;
    this.pending = null;
    if (u && Math.hypot(u.x - this.body.x, u.y - this.body.y) < REACH * 1.6 && u.ready()) {
      this.hero.lookAt(u.x, u.y - 30);
      u.use();
    }
  }

  // ---- using things ------------------------------------------------------------------------

  private unsolved(): string[] {
    const p = session().progress;
    return this.plan.levelIds.filter(id => !isSolved(p, id));
  }

  doorOpen(): boolean {
    return this.open;
  }

  /** Remember the room and where the player stands, for coming back from a game. */
  private remember(): void {
    session().roomState = { room: this.plan.index, x: this.body.x, y: this.body.y };
  }

  private leaveTo(sceneKey: string): void {
    this.remember();
    this.scene.start(sceneKey);
  }

  private openPuzzle(lv: Level): void {
    this.remember();
    this.scene.start(SCENE_OF[gameOf(lv)], { levelId: lv.id });
  }

  /** Through an open door: the next room, or out (the last room). */
  throughDoor(): void {
    if (!this.doorOpen() || this.modal) return;
    const s = session();
    if (this.plan.final) { this.escaped(); return; }
    const next = this.plan.index + 1;
    s.progress.room = Math.max(s.progress.room, next);
    s.roomState = { room: next, x: START.x, y: START.y };
    save();
    this.modal = this.add.container(0, 0);   // freeze while the fade runs
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.restart());
  }

  /** Where each usable thing is, and whether a dialog is open (debug and tests). */
  debugState(): { usables: { id: string; x: number; y: number }[]; modal: boolean; player: Spot; escapePanel: boolean } {
    return { usables: this.usables.map(u => ({ id: u.id, x: u.x, y: u.y })), modal: !!this.modal, player: { x: this.body.x, y: this.body.y },
      escapePanel: this.escapeShown };
  }

  /** Jump to a room (debug and tests). */
  goRoom(i: number): void {
    session().roomState = { room: Phaser.Math.Clamp(i, 0, this.rooms.length - 1), x: START.x, y: START.y };
    this.scene.restart();
  }

  /** The TV: one channel per idea in this room, each replaying its lecture moment. */
  private openTv(): void {
    const levels = this.levels;
    const rows = levels.length;
    const h = 150 + rows * 60;
    const c = this.add.container(W / 2, H / 2).setDepth(40);
    const veil = this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setInteractive();
    const g = this.add.graphics();
    drawPanel(g, 0, 0, 620, h, { stroke: C.cyan, radius: 22 });
    const title = text(this, -280, -h / 2 + 26, 'The TV', 26, C.cyan, { hand: true });
    const sub = text(this, -280, -h / 2 + 64, 'Each channel replays the moment of the lecture behind one puzzle.', 14, C.dim, { width: 560 });
    c.add([veil, g, title, sub]);
    const btns: Button[] = levels.map((lv, k) => {
      return button(this, 0, -h / 2 + 120 + k * 60, `Channel ${k + 1}: ${lv.title}`, () => playMoment(lv.evidence),
        { color: C.cyan, size: 16, icon: 'play', width: 540 });
    });
    const close = button(this, 0, h / 2 - 34, 'Turn it off', () => this.closeModal(), { color: C.dim, size: 14, key: 'ESC' });
    rowRight([close], 280);
    c.add([...btns, close]);
    this.modal = c;
  }

  private closeModal(): void {
    this.modal?.destroy();
    this.modal = null;
  }

  /** Out of the last door: the student cheers, then the escape panel. */
  private escaped(): void {
    const s = session();
    s.progress.escaped = true;
    save();
    this.modal = this.add.container(0, 0);   // hold still while the student cheers
    this.hero.cheer(() => { this.modal?.destroy(); this.showEscape(); });
  }

  private showEscape(): void {
    const s = session();
    this.escapeShown = true;
    const total = totalStars(s.progress);
    const max = s.spec.levels.length * 3;
    const c = this.add.container(W / 2, H / 2).setDepth(40);
    const veil = this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setInteractive();
    const g = this.add.graphics();
    drawPanel(g, 0, 0, 560, 320, { stroke: C.green, radius: 24 });
    const t1 = text(this, 0, -110, `You escaped ${this.theme.place}!`, 34, C.green, { hand: true }).setOrigin(0.5);
    const row = starRow(this, 0, -44, Math.round((total / Math.max(1, max)) * 3), 3, 44);
    const t2 = text(this, 0, 10, `Stars ${total} of ${max}. Every room of this lecture is behind you.`, 16, C.chalk, { width: 480, align: 'center' }).setOrigin(0.5);
    const again = button(this, 0, 96, 'Play again', () => {
      s.progress = resetProgress(s.spec.lecture.id);
      s.roomState = undefined;
      this.scene.restart();
    }, { primary: true, color: C.green, key: 'ENTER' });
    const map = button(this, 0, 96, 'Map view', () => { s.home = 'overworld'; this.scene.start('overworld', {}); }, { color: C.dim, size: 15 });
    rowRight([map, again], 230);
    c.add([veil, g, t1, row, t2, again, map]);
    this.modal = c;
  }

  /** B: on reaching a new room, Pip may have something to say. */
  private maybeMeetPip(index: number): void {
    const s = session();
    if (index === 0 || s.pipRooms.includes(index)) return;
    s.pipRooms.push(index);
    const unseen = s.spec.companion.filter(l => !s.progress.linesSeen.includes(l.id));
    if (!unseen.length) return;
    this.time.delayedCall(500, () => {
      if (!this.scene.isActive()) return;
      this.scene.pause();
      this.scene.launch('companion', { lineId: unseen[0].id, next: () => this.scene.resume() });
    });
  }
}
