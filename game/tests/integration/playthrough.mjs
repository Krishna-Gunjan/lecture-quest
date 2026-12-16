// Plays every level of a built lecture, from the classic map view, in both of its games with the ?debug=1 driver in headless
// Chrome or Edge, then Pip's encounter, a side quest, the boss and the chalk dash. Fails on any
// page error or any game left unwon.
//   node tests/integration/playthrough.mjs [lectureId] [baseUrl]
// Needs the dev server running (npm run dev). Each step has a time limit, so a hang fails loudly.
import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';

const lecture = process.argv[2] ?? 'photosynthesis';
const base = process.argv[3] ?? 'http://localhost:5173/';
const browserPath = [
  process.env.PAGE_SHOT_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(p => p && existsSync(p));

const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const errors = [];
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.setDefaultTimeout(15000);
  await page.goto(`${base}?lecture=${lecture}&debug=1&mode=map`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.game?.scene?.includes('overworld'));
  /** Open a level in one game, let the driver win it, and report whether the win was recorded. */
  const playLevel = async (id, game, label) => {
    const t = Date.now();
    await page.evaluate(([i, g]) => window.game.enter(i, g), [id, game]);
    await page.waitForFunction(([i, g]) => window.game.phaser.scene.getScenes(true)
      .some(s => s.ready && s.level?.id === i && s.kind === g), [id, game]);
    await page.evaluate(() => window.game.solve());
    const won = await page.waitForFunction(w => window.game.wins().includes(w), `${id}:${game}`, { timeout: 8000 })
      .then(() => true, () => false);
    console.log(`${won ? 'won ' : 'FAIL'} ${label} (${Date.now() - t} ms)`);
    if (!won) failed = true;
  };
  const levels = await page.evaluate(() => window.game.games());
  for (const { id, games } of levels) {
    for (const g of games) await playLevel(id, g, `${id} as ${g}`);
  }
  // Doors, debate and memory, even when this lecture has no definition or argument idea: turn the
  // last level into one in memory (the file on disk is not touched), play it, then reload.
  for (const [mechanic, games] of [['match', ['doors', 'flip']], ['debate', ['debate', 'flip']]]) {
    await page.evaluate(m => {
      const lv = window.game.spec().levels.at(-1);
      lv.data = m === 'match'
        ? { mechanic: 'match', pairs: [{ term: 'A', meaning: 'first letter' }, { term: 'B', meaning: 'second letter' }, { term: 'C', meaning: 'third letter' }] }
        : { mechanic: 'debate', claims: [{ claim: 'Ice floats', support: 'it is less dense than water' }, { claim: 'Metal rusts', support: 'iron reacts with oxygen' }] };
    }, mechanic);
    const id = await page.evaluate(() => window.game.spec().levels.at(-1).id);
    for (const g of games) await playLevel(id, g, `test ${mechanic} level as ${g}`);
  }
  await page.reload();
  await page.waitForFunction(() => window.game?.scene?.includes('overworld'));
  await page.evaluate(() => window.game.enter(window.game.spec().levels[0].id));
  await page.waitForFunction(() => !window.game.scene.includes('overworld'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.game.scene.includes('overworld'));
  await page.evaluate(() => window.game.openPip());
  await page.waitForFunction(() => window.game.scene.includes('companion'));
  await page.keyboard.press('n');
  await page.waitForFunction(() => window.game.phaser.scene.getScene('companion').answered);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !window.game.scene.includes('companion'));
  console.log('ok   Pip asks, takes an answer by key and closes');
  const probe = await page.evaluate(() => window.game.spec().probes[0]?.id);
  if (probe) {
    await page.evaluate(p => window.game.openProbe(p), probe);
    await page.waitForFunction(() => window.game.scene.includes('probe'));
    console.log('ok   side quest opens');
  }
  await page.evaluate(() => window.game.openBoss());
  await page.waitForFunction(() => window.game.scene.includes('boss'));
  console.log('ok   boss opens');
  await page.evaluate(() => window.game.openDash());
  await page.waitForFunction(() => window.game.scene.includes('dash'));
  await page.evaluate(() => window.game.playDash());
  const best = await page.evaluate(() => window.game.progress.dashBest);
  console.log(`${best > 0 ? 'ok  ' : 'FAIL'} chalk dash plays to the end (best ${best})`);
  if (!(best > 0)) failed = true;
} catch (e) {
  failed = true;
  console.log(`FAIL ${e.message.split('\n')[0]}`);
} finally {
  await browser.close();
}
const real = errors.filter(e => !e.includes('favicon'));
if (real.length) { failed = true; console.log('page errors:\n  ' + real.join('\n  ')); }
console.log(failed ? 'PLAYTHROUGH FAILED' : 'PLAYTHROUGH OK');
process.exit(failed ? 1 : 0);
