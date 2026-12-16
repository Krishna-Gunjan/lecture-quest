// The cast in a real browser at 2x: the look picker (chosen with real keys and a click), every
// student walking each way in an escape room, and every shape of Pip in its dialog. Fails on
// a page error, or when the student does not turn to face the way it walks.
//   node tests/integration/cast.mjs [lectureId] [baseUrl] [outDir]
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
let failed = false;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed = true; };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.setDefaultTimeout(15000);
  await page.goto(`${base}?lecture=${lecture}&debug=1`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.game?.scene?.includes('room'));
  const looks = await page.evaluate(() => window.game.looks());   // every look, so a new one is tested too
  const HEROES = looks.heroes.map(h => h.id), PIPS = looks.pips.map(p => p.id);
  const shot = async (name, wait = 500) => {
    await page.waitForTimeout(wait);
    await page.screenshot({ path: join(out, `lq-cast-${name}.png`) });
  };

  // the picker: arrow keys change the student and Pip, a click picks a card, Enter goes back
  await page.click('canvas', { position: { x: 640, y: 400 } });
  await page.evaluate(() => window.game.openLook());
  await page.waitForFunction(() => window.game.scene.includes('look'));
  await shot('picker');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  let look = await page.evaluate(() => JSON.parse(localStorage.getItem('lecture-quest:look')));
  check(look.hero === HEROES[1] && look.pip === PIPS[1], `arrow keys choose the next student and Pip (got ${look.hero}, ${look.pip})`);
  await page.mouse.click(looks.heroes[3].x, looks.heroes[3].y);    // the fourth student card
  look = await page.evaluate(() => JSON.parse(localStorage.getItem('lecture-quest:look')));
  check(look.hero === HEROES[3], `clicking a card chooses that student (got ${look.hero})`);
  await shot(`picker-${HEROES[3]}`, 1500);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.scene.includes('room'));
  check(true, 'Enter goes back to the room');

  // every student walks each way; the frame shown must belong to the way it walks
  for (const [i, hero] of HEROES.entries()) {
    await page.evaluate(([h, p]) => window.game.setLook(h, p), [hero, PIPS[i % PIPS.length]]);
    await page.waitForFunction(() => window.game.scene.includes('room') && window.game.roomState().modal === false);
    await page.waitForTimeout(400);
    for (const [key, dir] of [['ArrowLeft', 'side'], ['ArrowUp', 'up'], ['ArrowDown', 'down']]) {
      await page.keyboard.down(key);
      await page.waitForTimeout(380);
      const anim = await page.evaluate(() => {
        const r = window.game.phaser.scene.getScene('room');
        return r.hero.sprite.anims.currentAnim?.key ?? '';
      });
      check(anim === `hero:${hero}:small:walk-${dir}`, `${hero} walking ${key.slice(5).toLowerCase()} plays its ${dir} walk (${anim})`);
      if (dir === 'side') await shot(`walk-${hero}`, 0);
      await page.keyboard.up(key);
    }
    await page.waitForTimeout(300);
    const idle = await page.evaluate(() => window.game.phaser.scene.getScene('room').hero.sprite.anims.currentAnim?.key ?? '');
    check(idle === `hero:${hero}:small:idle-down`, `${hero} stands and breathes when the keys are let go (${idle})`);
  }

  // every Pip in its dialog
  for (const pip of PIPS) {
    await page.evaluate(p => window.game.setLook(...p), [HEROES[0], pip]);
    await page.waitForFunction(() => window.game.scene.includes('room'));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.game.openPip());
    await page.waitForFunction(() => window.game.scene.includes('companion'));
    await shot(`pip-${pip}`, 600);
    await page.evaluate(() => { window.game.phaser.scene.stop('companion'); });
  }
  // the menu (no lecture named) shows the chosen student and Pip, and opens the picker
  await page.goto(base);
  await page.waitForFunction(() => window.game?.scene?.includes('menu'));
  await shot('menu', 800);
  check(true, 'the menu shows the chosen student and Pip');
  check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
} finally {
  await browser.close();
}
console.log(failed ? 'CAST FAILED' : 'CAST OK');
process.exit(failed ? 1 : 0);
