// Pick a built lecture (when the address names none).
import * as Phaser from 'phaser';
import type { LectureEntry } from '../spec';
import { board, button, C, hdCamera, text, W } from '../theme';
import { Hero, Pip } from '../cast/actors';
import { drawMuddle } from './sprites';
import { lookButton } from './ui';

export class Menu extends Phaser.Scene {
  constructor() { super('menu'); }

  create(data: { lectures: LectureEntry[]; error?: string }): void {
    hdCamera(this);
    board(this);
    text(this, W / 2, 110, 'Lecture Quest', 64, C.chalk, { hand: true }).setOrigin(0.5);
    text(this, W / 2, 180, 'A lecture, turned into a game you can only win by understanding it.', 20, C.dim).setOrigin(0.5);
    new Hero(this, 240, 628, { scale: 1.45, size: 'large' });
    new Pip(this, 338, 526, { scale: 1.9, size: 'large' });
    lookButton(this, 290, 668, data);
    drawMuddle(this, 1040, 570, 1.4);
    if (data.error) text(this, W / 2, 230, data.error, 16, C.pink, { width: 900, align: 'center' }).setOrigin(0.5, 0);
    const list = data.lectures ?? [];
    if (!list.length) {
      text(this, W / 2, 330,
        'No lectures built yet.\n\nIn lecture-quest/pipeline run:\n  python -m lq build path/to/lecture.mp4\nor start the upload page:  python -m lq serve',
        18, C.chalk, { align: 'center' }).setOrigin(0.5, 0);
      return;
    }
    text(this, W / 2, 270, 'Choose a lecture', 22, C.yellow, { hand: true }).setOrigin(0.5);
    list.slice(0, 6).forEach((l, i) => {
      const mins = Math.max(1, Math.round(l.duration / 60));
      button(this, W / 2, 340 + i * 64, `${l.title}   ·   ${l.levels} levels   ·   ${mins} min`, () => {
        location.search = `?lecture=${encodeURIComponent(l.id)}`;
      }, { width: 620, size: 18, key: i === 0 ? 'ENTER' : undefined });
    });
  }
}
