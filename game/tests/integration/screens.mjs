// Screenshots of every screen as a high-density display shows them (2 device pixels per CSS
// pixel), so blur from a stretched canvas shows up. Also drags one plank with the real mouse,
// which checks that pointer positions survive the HD camera zoom.
//   node tests/integration/screens.mjs [lectureId] [baseUrl] [outDir]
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
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.setDefaultTimeout(15000);
  await page.goto(`${base}?lecture=${lecture}&debug=1`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.game?.scene?.includes('room'));
  await page.goto(`${base}?lecture=${lecture}&debug=1&mode=map`);
  await page.waitForFunction(() => window.game?.scene?.includes('overworld'));
  const canvas = await page.evaluate(() => { const c = document.querySelector('canvas'); return `${c.width}x${c.height}`; });
  console.log(`canvas ${canvas} (want 2560x1440 at 2x)`);
  if (canvas !== '2560x1440') failed = true;

  const shot = async (name) => {
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(out, `lq-hd-${name}.png`) });
  };
  await shot('map');
  await page.evaluate(() => window.game.openPip());
  await shot('pip');
  await page.evaluate(() => window.game.phaser.scene.stop('companion'));
  for (const [id, game] of [['L1', 'gauges'], ['L2', 'bridge'], ['L2', 'train'], ['L3', 'bubbles'], ['L3', 'gates'], ['L5', 'river']]) {
    await page.evaluate(([i, g]) => window.game.enter(i, g), [id, game]);
    await page.waitForFunction(([i, g]) => window.game.phaser.scene.getScenes(true).some(s => s.ready && s.level?.id === i && s.kind === g), [id, game]);
    await shot(game);
    if (game === 'bridge') {
      // drag the plank that belongs first onto slot 1, with the mouse, in CSS pixels
      const pos = await page.evaluate(() => {
        const s = window.game.phaser.scene.getScene('order');
        const c = s.cards[0], slot = s.slots[0];
        const r = document.querySelector('canvas').getBoundingClientRect();
        const k = r.width / 1280;
        return { from: [r.left + c.x * k, r.top + c.y * k], to: [r.left + slot.x * k, r.top + slot.y * k] };
      });
      await page.mouse.move(...pos.from);
      await page.mouse.down();
      await page.mouse.move(pos.from[0] + 20, pos.from[1] - 20, { steps: 4 });
      await page.mouse.move(...pos.to, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(300);
      const placed = await page.evaluate(() => window.game.phaser.scene.getScene('order').slots[0].card);
      console.log(`${placed === 0 ? 'ok  ' : 'FAIL'} mouse drag puts the plank in slot 1 (slot holds ${placed})`);
      if (placed !== 0) failed = true;
      await shot('bridge-dragged');
    }
  }
  // the first escape room in every setting (?world= picks it)
  for (const world of ['garden', 'mine', 'lab', 'space', 'library', 'classroom']) {
    await page.goto(`${base}?lecture=${lecture}&debug=1&world=${world}`);
    await page.waitForFunction(() => window.game?.scene?.includes('room'));
    await page.evaluate(() => window.game.goRoom(0));
    await page.waitForFunction(w => window.game.scene.includes('room') && window.game.room().theme === w, world);
    await shot(`world-${world}`);
  }
  await page.goto(`${base}?lecture=${lecture}&debug=1&mode=map`);
  await page.waitForFunction(() => window.game?.scene?.includes('overworld'));
  await page.evaluate(() => window.game.openProbe(window.game.spec().probes[0].id));
  await shot('probe');
  await page.evaluate(() => window.game.openBoss());
  await shot('boss');
  await page.evaluate(() => window.game.openDash());
  await shot('dash');
  if (errors.length) { failed = true; console.log('page errors:\n  ' + errors.join('\n  ')); }
} catch (e) {
  failed = true;
  console.log(`FAIL ${e.message.split('\n')[0]}`);
} finally {
  await browser.close();
}
console.log(failed ? 'SCREENS FAILED' : `SCREENS OK: ${out}`);
process.exit(failed ? 1 : 0);
