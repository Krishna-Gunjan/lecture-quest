// Plays the escape rooms of a built lecture in headless Chrome with real input where it matters:
// walks with the arrow keys, clicks the TV and a puzzle object (the player walks there and uses
// it), wins every puzzle, goes through each door, beats the boss and escapes. Saves a screenshot
// of every room. Fails on any page error or any step that does not happen.
//   node tests/integration/rooms.mjs [lectureId] [baseUrl] [outDir]
// Needs the dev server running (npm run dev).
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const lecture = process.argv[2] ?? 'photosynthesis';
const base = process.argv[3] ?? 'http://localhost:5173/';
const out = process.argv[4] ?? 'test-results';
mkdirSync(out, { recursive: true });
const browserPath = [
  process.env.PAGE_SHOT_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(p => p && existsSync(p));

const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const errors = [];
let failed = false;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed = true; };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.setDefaultTimeout(15000);
  await page.goto(`${base}?lecture=${lecture}&debug=1`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.game?.scene?.includes('room'));
  const info = await page.evaluate(() => window.game.room());
  check(info.index === 0 && info.rooms >= 2, `starts in room 1 of ${info.rooms}, set in the ${info.theme}`);

  /** Board coordinates to page coordinates. */
  const toPage = (x, y) => page.evaluate(([bx, by]) => {
    const r = document.querySelector('canvas').getBoundingClientRect();
    return [r.left + bx * r.width / 1280, r.top + by * r.height / 720];
  }, [x, y]);
  const state = () => page.evaluate(() => window.game.roomState());
  const shot = (name) => page.screenshot({ path: join(out, `lq-room-${name}.png`) });
  /** Pip may speak on entering a room: answer and walk on. */
  const settlePip = async () => {
    await page.waitForTimeout(900);
    if (await page.evaluate(() => window.game.scene.includes('companion'))) {
      await page.keyboard.press('n');
      await page.waitForFunction(() => window.game.phaser.scene.getScene('companion').answered);
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !window.game.scene.includes('companion'));
      console.log('ok   Pip spoke on entering the room and walked on');
    }
  };
  /** Win a level in its current game, press Continue, and come back to the room. */
  const winLevel = async (id) => {
    await page.evaluate(i => window.game.enter(i), id);
    await page.waitForFunction(i => window.game.phaser.scene.getScenes(true).some(s => s.ready && s.level?.id === i), id);
    await page.evaluate(() => window.game.solve());
    await page.waitForFunction(i => (window.game.progress.stars[i] ?? 0) > 0, id);
    await page.waitForTimeout(400);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.game.scene.includes('room'));
  };

  await page.waitForTimeout(600);
  await shot('1');

  // walk left with the keyboard
  const before = (await state()).player;
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(400); await page.keyboard.up('ArrowLeft');
  const after = (await state()).player;
  check(after.x < before.x - 40, `arrow keys walk the player (x ${Math.round(before.x)} -> ${Math.round(after.x)})`);

  // click the TV: the player walks over and it opens
  const tv = (await state()).usables.find(u => u.id === 'tv');
  await page.mouse.click(...await toPage(tv.x, tv.y - 60));
  await page.waitForFunction(() => window.game.roomState().modal, null, { timeout: 8000 }).catch(() => {});
  check((await state()).modal, 'clicking the TV walks there and turns it on');
  await page.waitForTimeout(300);
  await shot('tv');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.game.roomState().modal);

  // click the first puzzle object: the player walks there and its game opens
  const first = info.levels[0];
  const prop = (await state()).usables.find(u => u.id === `puzzle:${first}`);
  await page.mouse.click(...await toPage(prop.x, prop.y - 50));
  const opened = await page.waitForFunction(i => window.game.phaser.scene.getScenes(true).some(s => s.level?.id === i), first, { timeout: 8000 })
    .then(() => true, () => false);
  check(opened, `clicking the ${first} object walks there and opens its game`);
  if (opened) {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.game.scene.includes('room'));
  }

  // every room: win its puzzles, see the door open, go through
  for (let r = 0; r < info.rooms; r++) {
    const room = await page.evaluate(() => window.game.room());
    if (room.final) break;
    check(room.doorOpen === false, `room ${r + 1}: the door is locked at first`);
    for (const id of room.levels) await winLevel(id);
    const open = await page.evaluate(() => window.game.room().doorOpen);
    check(open === true, `room ${r + 1}: solving ${room.levels.join(' and ')} opens the door`);
    await page.waitForTimeout(500);
    await shot(`${r + 1}-solved`);
    await page.evaluate(() => window.game.useDoor());
    await page.waitForFunction(n => window.game.scene.includes('room') && window.game.room().index === n, r + 1);
    await settlePip();
  }

  const last = await page.evaluate(() => window.game.room());
  check(last.final && last.doorOpen === false, 'the last room: the way out is held by the boss');
  await page.waitForTimeout(400);
  await shot('final');
  await page.evaluate(() => window.game.openBoss());
  await page.waitForFunction(() => window.game.scene.includes('boss'));
  await page.evaluate(() => window.game.bossWin());
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.scene.includes('room'));
  check(await page.evaluate(() => window.game.room().doorOpen), 'beating the boss opens the way out');
  await page.evaluate(() => window.game.useDoor());
  await page.waitForFunction(() => window.game.progress.escaped === true);
  check(true, 'going through the last door escapes');
  await page.waitForFunction(() => window.game.roomState().escapePanel);   // after the student's cheer
  await page.waitForTimeout(500);
  await shot('escaped');
} catch (e) {
  failed = true;
  console.log(`FAIL ${e.message.split('\n')[0]}`);
} finally {
  await browser.close();
}
const real = errors.filter(e => !e.includes('favicon'));
if (real.length) { failed = true; console.log('page errors:\n  ' + real.join('\n  ')); }
console.log(failed ? 'ROOMS FAILED' : 'ROOMS OK');
process.exit(failed ? 1 : 0);
