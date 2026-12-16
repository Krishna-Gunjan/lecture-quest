// Buttons that several screens share and that need the session: replaying a lecture moment.
import type * as Phaser from 'phaser';
import { playClip } from '../clip';
import type { Evidence } from '../spec';
import { session } from '../state';
import { button, C, type Button } from '../theme';

/** "Watch the moment": replays the first evidence moment (key W). */
export function watchButton(scene: Phaser.Scene, x: number, y: number, evidence: Evidence[]): Button {
  return button(scene, x, y, 'Watch the moment', () => playMoment(evidence), { color: C.cyan, size: 15, icon: 'play', key: 'W' });
}

/** Replay the first evidence moment of something, if it has one. */
export function playMoment(evidence: Evidence[]): void {
  if (evidence[0]) playClip(session().video, evidence[0]);
}

/** "Change look": opens the picker, which comes back to this scene with the same data. */
export function lookButton(scene: Phaser.Scene, x: number, y: number, data: object = {}, before?: () => void): Button {
  return button(scene, x, y, 'Change look', () => {
    before?.();
    scene.scene.start('look', { from: scene.scene.key, data });
  }, { color: C.dim, size: 13 });
}

/** What the way back is called: the room in escape mode, the map in map view. */
export function backLabel(): string {
  return session().home === 'room' ? 'Back to the room' : 'Back to map';
}
