// The student and Pip as game objects. A Hero stands where its feet are: tween it or set its
// position, and call steer() with the way it is moving so it faces that way and walks (or
// breathes when still). A Pip hovers by itself; follow() carries it on a spring, tilting into
// the turn, and hero.perch() says where it should go. Both are Containers, so scenes can tween,
// scale and layer them like any object.
import * as Phaser from 'phaser';
import { C, reducedMotion, ZOOM } from '../theme';
import {
  cheerAnim, ensureHero, ensurePip, HERO_ORIGIN, HERO_RES, heroAnim, heroKey, PIP_ORIGIN, PIP_RES, pipAnim, pipKey, type Size,
} from './bake';
import { heroLook, loadChoice, pipLook, type HeroLook, type PipLook } from './looks';
import { CONTACT_FRAMES, facing, perch, springStep, type Facing } from './motion';

export interface HeroOptions {
  scale?: number;
  look?: HeroLook;
  /** 'large' for close-ups shown bigger than about 1.1 (sharper, more memory). */
  size?: Size;
  shadow?: boolean;
  /** Kick up chalk dust on each footstep. */
  dust?: boolean;
}

export class Hero extends Phaser.GameObjects.Container {
  readonly look: HeroLook;
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly size: Size;
  private face: Facing = { dir: 'down', flip: false };
  private walking = false;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: HeroOptions = {}) {
    super(scene, x, y);
    this.look = opts.look ?? heroLook(loadChoice().hero);
    this.size = opts.size ?? 'small';
    ensureHero(scene, this.look, 'down', this.size);
    if (opts.shadow !== false) this.add(scene.add.ellipse(0, 0, 32, 9, C.shadow, 0.45));
    this.sprite = scene.add.sprite(0, 0, heroKey(this.look.id, 'down', this.size), 'i0')
      .setOrigin(HERO_ORIGIN.x, HERO_ORIGIN.y).setScale(1 / (HERO_RES[this.size] * ZOOM));
    this.add(this.sprite);
    this.setScale(opts.scale ?? 1);
    if (opts.dust && !reducedMotion()) {
      this.sprite.on(Phaser.Animations.Events.ANIMATION_UPDATE,
        (_a: unknown, frame: Phaser.Animations.AnimationFrame) => this.dustAt(frame));
    }
    scene.add.existing(this);
    this.stand();
  }

  get facing(): Facing { return this.face; }

  /** Where Pip should hover for this student: behind its shoulder, scaled with it. */
  perch(): { x: number; y: number } {
    const p = perch(this.face, this.scaleX);
    return { x: this.x + p.x, y: this.y + p.y };
  }

  /** Move by (vx, vy) this frame (any scale): face that way and walk; (0, 0) stands still. */
  steer(vx: number, vy: number): void {
    if (!vx && !vy) { if (this.walking) this.stand(); return; }
    const f = facing(vx, vy, this.face);
    if (this.walking && f.dir === this.face.dir && f.flip === this.face.flip) return;
    this.show(f, 'walk');
  }

  /** Stand and breathe, facing the given way (or the way it last faced). */
  stand(f: Facing = this.face): void { this.show(f, 'idle'); }

  /** Turn to look at a point (it stays where it is). */
  lookAt(x: number, y: number): void {
    this.stand(facing(x - this.x, y - this.y, this.face));
  }

  /** Arms up and a little jump (a door opened, the way out); then done, if given, runs. */
  cheer(done?: () => void): void {
    this.walking = false;
    this.face = { dir: 'down', flip: false };
    this.sprite.setFlipX(false).play(cheerAnim(this.look.id, this.size));
    this.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => { this.stand(); done?.(); });
    if (!reducedMotion()) this.scene.tweens.add({ targets: this.sprite, y: -10, duration: 170, yoyo: true, repeat: 2, ease: 'Sine.easeOut' });
  }

  private show(f: Facing, what: 'idle' | 'walk'): void {
    ensureHero(this.scene, this.look, f.dir, this.size);
    this.face = f;
    this.walking = what === 'walk';
    this.sprite.setFlipX(f.dir === 'side' && f.flip);
    this.sprite.play(heroAnim(this.look.id, what, f.dir, this.size), true);
  }

  private dustAt(frame: Phaser.Animations.AnimationFrame): void {
    const name = String(frame.textureFrame);
    const n = Number(name.slice(1));
    if (!this.walking || name[0] !== 'w' || !(CONTACT_FRAMES as readonly number[]).includes(n)) return;
    const s = this.scaleX;
    const foot = this.face.dir === 'side' ? (this.face.flip ? 4 : -4) : (n === CONTACT_FRAMES[0] ? -5 : 5);
    const puff = this.scene.add.ellipse(this.x + foot * s, this.y - 1, 9 * s, 4.5 * s, C.chalk, 0.28).setDepth(this.depth - 0.1);
    this.scene.tweens.add({ targets: puff, scale: 1.9, alpha: 0, y: puff.y - 4, duration: 420, ease: 'Quad.easeOut', onComplete: () => puff.destroy() });
  }
}

export interface PipOptions {
  scale?: number;
  look?: PipLook;
  size?: Size;
  /** How far below Pip the floor is (design units), for its shadow; leave out for no shadow. */
  floor?: number;
}

export class Pip extends Phaser.GameObjects.Container {
  readonly look: PipLook;
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly size: Size;
  private shadow?: Phaser.GameObjects.Ellipse;
  private vx = 0;
  private vy = 0;
  private t0 = Math.random() * 1000;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: PipOptions = {}) {
    super(scene, x, y);
    this.look = opts.look ?? pipLook(loadChoice().pip);
    this.size = opts.size ?? 'small';
    ensurePip(scene, this.look, this.size);
    if (opts.floor !== undefined) {
      this.shadow = scene.add.ellipse(0, opts.floor, 22, 6, C.shadow, 0.35);
      this.add(this.shadow);
    }
    this.sprite = scene.add.sprite(0, 0, pipKey(this.look.id, this.size), 'f0')
      .setOrigin(PIP_ORIGIN.x, PIP_ORIGIN.y).setScale(1 / (PIP_RES[this.size] * ZOOM));
    this.add(this.sprite);
    this.setScale(opts.scale ?? 1);
    this.sprite.play(pipAnim(this.look.id, 'idle', this.size));
    scene.add.existing(this);
    if (!reducedMotion()) {
      scene.events.on(Phaser.Scenes.Events.UPDATE, this.hover, this);
      this.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.UPDATE, this.hover, this));
    }
  }

  /** Bob up and down; the shadow shrinks as Pip rises. */
  private hover(time: number): void {
    const s = Math.sin((time + this.t0) / 330);
    this.sprite.y = s * 3;
    this.shadow?.setScale(1 - s * 0.08);
  }

  /** Fly toward a point on a spring, tilting into the move and facing where it goes. */
  follow(to: { x: number; y: number }, dtMs: number): void {
    const dt = Math.min(dtMs, 50) / 1000;
    [this.x, this.vx] = springStep(this.x, this.vx, to.x, dt, 7);
    [this.y, this.vy] = springStep(this.y, this.vy, to.y, dt, 7);
    this.sprite.setRotation(Phaser.Math.Clamp(this.vx * 0.0011, -0.3, 0.3));
    if (Math.abs(this.vx) > 25) this.sprite.setFlipX(this.vx < 0);
  }

  /** Pip talks (mouth moving) or goes back to hovering. */
  talk(on: boolean): void {
    this.sprite.play(pipAnim(this.look.id, on ? 'talk' : 'idle', this.size), true);
  }

  /** A happy bounce, for a right answer. */
  hop(): void {
    if (reducedMotion()) return;
    this.scene.tweens.add({ targets: this, y: this.y - 12 * this.scaleY, duration: 160, yoyo: true, repeat: 1, ease: 'Sine.easeOut' });
  }
}
