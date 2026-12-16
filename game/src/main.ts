// The page: load the lecture named in the address (?lecture=<id>), or show the menu.
// ?debug=1 puts a driver on window.game so a browser check can play every level.
import * as Phaser from 'phaser';
import { closeClip } from './clip';
import { HEROES, PIPS, saveChoice } from './cast/looks';
import { loadIndex, loadSpec, videoUrl } from './spec';
import { gameFor, GAMES, SCENE_OF, type GameKind } from './logic';
import { isSolved } from './progress';
import { gameOf, session, startSession } from './state';
import { BossScene } from './scenes/BossScene';
import { BubbleScene } from './scenes/BubbleScene';
import { CausalScene } from './scenes/CausalScene';
import { CompanionScene } from './scenes/CompanionScene';
import { DashScene } from './scenes/DashScene';
import { FlipScene } from './scenes/FlipScene';
import { GaugeScene } from './scenes/GaugeScene';
import { LevelScene } from './scenes/LevelScene';
import { cardX, HERO_ROW, LookScene, PIP_ROW } from './scenes/LookScene';
import { Menu } from './scenes/Menu';
import { OrderScene } from './scenes/OrderScene';
import { Overworld } from './scenes/Overworld';
import { PairScene } from './scenes/PairScene';
import { ProbeScene } from './scenes/ProbeScene';
import { lectureRooms, lectureTheme, RoomScene } from './scenes/RoomScene';
import { SortScene } from './scenes/SortScene';
import { TrainScene } from './scenes/TrainScene';
import { board, C, H, hdCamera, text, W, ZOOM } from './theme';

const params = new URLSearchParams(location.search);
const lectureId = params.get('lecture');
const debug = params.get('debug') === '1';
const home = params.get('mode') === 'map' ? 'overworld' : 'room';

class Boot extends Phaser.Scene {
  constructor() { super('boot'); }
  create(): void {
    hdCamera(this);
    board(this);
    const msg = text(this, W / 2, H / 2, 'Opening the lecture…', 24, C.dim, { hand: true }).setOrigin(0.5);
    void (async () => {
      try {
        if (!lectureId) {
          this.scene.start('menu', { lectures: await loadIndex() });
          return;
        }
        const spec = await loadSpec(lectureId);
        startSession(spec, videoUrl(spec), debug, home);
        document.title = `${spec.lecture.title} · Lecture Quest`;
        const review = document.getElementById('review-link') as HTMLAnchorElement | null;
        if (review) { review.href = `review.html?lecture=${encodeURIComponent(spec.lecture.id)}`; review.hidden = false; }
        this.scene.start(home, {});
      } catch (e) {
        msg.destroy();
        this.scene.start('menu', { lectures: await loadIndex(), error: (e as Error).message });
      }
    })();
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'stage',
  width: Math.round(W * ZOOM),
  height: Math.round(H * ZOOM),
  backgroundColor: '#18211f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  audio: { noAudio: true },
  banner: false,
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [Boot, Menu, RoomScene, Overworld, OrderScene, TrainScene, SortScene, BubbleScene, PairScene, FlipScene, CausalScene, GaugeScene,
    ProbeScene, CompanionScene, BossScene, DashScene, LookScene],
});

window.addEventListener('popstate', closeClip);

declare global {
  interface Window { game?: unknown }
}

function activeScene(): Phaser.Scene | undefined {
  return game.scene.getScenes(true).filter(s => s.scene.key !== 'companion')[0];
}

window.game = {
  get scene() { return game.scene.getScenes(true).map(s => s.scene.key); },
  get progress() { try { return session().progress; } catch { return null; } },
  ...(debug ? {
    /** Open a level by id, in its current game or in the one named. */
    enter(levelId: string, game?: GameKind) {
      const s = session();
      const lv = s.spec.levels.find(l => l.id === levelId);
      if (!lv) throw new Error(`no level ${levelId}`);
      if (game) {
        if (!GAMES[lv.data.mechanic].includes(game)) throw new Error(`${levelId} cannot be played as ${game}`);
        s.swapped[levelId] = game !== gameFor(lv.data.mechanic, s.spec.levels.indexOf(lv));
      }
      activeScene()?.scene.start(SCENE_OF[gameOf(lv)], { levelId });
    },
    /** The two games each level can be played as. */
    games() { return session().spec.levels.map(l => ({ id: l.id, games: [...GAMES[l.data.mechanic]] })); },
    wins() { return session().wins; },
    /** Win the open level with correct moves. */
    solve() {
      const s = activeScene();
      if (s instanceof LevelScene) s.autoSolve();
      else throw new Error(`not in a level (${s?.scene.key})`);
    },
    openProbe(probeId: string) { activeScene()?.scene.start('probe', { probeId }); },
    openBoss() { activeScene()?.scene.start('boss'); },
    openDash() { activeScene()?.scene.start('dash'); },
    /** The escape room the player is in: its setting, ideas, which are solved, and the door. */
    room() {
      const s = session();
      const r = game.scene.getScene('room') as RoomScene;
      const rooms = lectureRooms();
      const i = Math.min(s.roomState?.room ?? s.progress.room, rooms.length - 1);
      return { index: i, rooms: rooms.length, theme: lectureTheme().id, levels: rooms[i].levelIds, final: rooms[i].final,
        solved: rooms[i].levelIds.filter(id => isSolved(s.progress, id)), doorOpen: r.scene.isActive() ? r.doorOpen() : null,
        escaped: s.progress.escaped };
    },
    goRoom(i: number) {
      const r = game.scene.getScene('room') as RoomScene;
      if (r.scene.isActive()) r.goRoom(i);
      else { session().roomState = { room: i, x: 640, y: 560 }; activeScene()?.scene.start('room'); }
    },
    useDoor() { (game.scene.getScene('room') as RoomScene).throughDoor(); },
    roomState() { return (game.scene.getScene('room') as RoomScene).debugState(); },
    /** Win the open boss fight at once. */
    bossWin() {
      const s = activeScene();
      if (s instanceof BossScene) s.autoWin();
      else throw new Error(`not in the boss fight (${s?.scene.key})`);
    },
    /** Answer the open chalk dash correctly to the end. */
    playDash() {
      const s = activeScene();
      if (s instanceof DashScene) s.autoPlay();
      else throw new Error(`not in the dash (${s?.scene.key})`);
    },
    /** Open Pip's encounter over the map with the given line (or the first). */
    openPip(lineId?: string) {
      const id = lineId ?? session().spec.companion[0]?.id;
      game.scene.getScene(session().home).scene.launch('companion', { lineId: id, next: () => {} });
    },
    /** Choose the student and Pip (ids from cast/looks.ts) and reopen the current scene. */
    setLook(hero: string, pip: string) {
      saveChoice({ hero, pip });
      const s = activeScene();
      s?.scene.restart(s.scene.key === 'room' ? {} : undefined);
    },
    /** Every look's id, and where its card sits in the picker. */
    looks() {
      return {
        heroes: HEROES.map((h, i) => ({ id: h.id, x: cardX(HERO_ROW, i), y: HERO_ROW.y })),
        pips: PIPS.map((p, i) => ({ id: p.id, x: cardX(PIP_ROW, i), y: PIP_ROW.y })),
      };
    },
    /** Open the look picker over the current home scene. */
    openLook() { activeScene()?.scene.start('look', { from: session().home }); },
    spec() { return session().spec; },
    phaser: game,
  } : {}),
};
