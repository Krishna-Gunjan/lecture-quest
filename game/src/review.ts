// The teacher's review page: every concept, level, side quest, companion line and boss attack,
// each with the quote and timestamp it rests on, and the checker's corrections when there were any.
import { fmt } from './clip';
import { loadSpec, videoUrl, type Evidence, type GameSpec, type LevelData, type Option } from './spec';

interface Correction { id: string; name: string; status: string; changes: string[]; flags: string[] }

const id = new URLSearchParams(location.search).get('lecture') ?? '';
const main = document.getElementById('main')!;
const video = document.getElementById('video') as HTMLVideoElement;
let stopAt = Infinity;
video.addEventListener('timeupdate', () => { if (video.currentTime >= stopAt) { video.pause(); stopAt = Infinity; } });

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

function evidence(evs: Evidence[]): HTMLElement {
  const box = el('div');
  for (const ev of evs) {
    const b = el('button', { type: 'button', textContent: `▶ ${fmt(ev.t0)}–${fmt(ev.t1)}` });
    b.setAttribute('aria-label', `Play the lecture from ${fmt(ev.t0)} to ${fmt(ev.t1)}`);
    b.addEventListener('click', () => { video.currentTime = ev.t0; stopAt = ev.t1; void video.play(); });
    box.append(el('div', { className: 'ev' }, b, el('span', { textContent: `“${ev.quote}”${ev.source === 'slide' ? ' (slide)' : ''}` })));
  }
  return box;
}

function levelBody(d: LevelData): HTMLElement {
  switch (d.mechanic) {
    case 'sequence': return el('ol', {}, ...d.steps.map(s => el('li', { textContent: s })));
    case 'timeline': return el('ol', {}, ...d.events.map(e => el('li', { textContent: `${e.when}: ${e.label}` })));
    case 'sort': return el('ul', {}, ...d.bins.map(b => el('li', { textContent: `${b}: ${d.items.filter(i => i.group === b).map(i => i.text).join(', ')}` })));
    case 'match': return el('ul', {}, ...d.pairs.map(p => el('li', { textContent: `${p.term} — ${p.meaning}` })));
    case 'debate': return el('ul', {}, ...d.claims.map(c => el('li', { textContent: `${c.claim} — because ${c.support}` })));
    case 'causal': return el('ul', {}, ...d.links.map(l => el('li', { textContent: `${l.cause} ${l.direction} ${l.effect}` })));
  }
}

function options(opts: Option[]): HTMLElement {
  return el('ul', {}, ...opts.map(o => el('li', { className: o.correct ? 'right' : 'wrong', textContent: `${o.correct ? '✓' : '✗'} ${o.text}${o.why ? ` — ${o.why}` : ''}` })));
}

function render(spec: GameSpec, corrections: Correction[]): void {
  const r = spec.report;
  document.title = `Review: ${spec.lecture.title}`;
  document.getElementById('title')!.textContent = spec.lecture.title;
  video.src = videoUrl(spec);
  const stats = document.getElementById('stats')!;
  const stat = (label: string, value: string, warn = false) => stats.append(el('span', { className: warn ? 'warn' : '' }, `${label} `, el('b', { textContent: value })));
  stat('Concepts kept', `${r.concepts_kept} of ${r.concepts_extracted}`);
  stat('Quotes found in the lecture', `${r.evidence_matched} of ${r.evidence_total}`, r.evidence_matched < r.evidence_total);
  stat('Checked by', r.corrected_by || 'nobody yet (draft)', !r.corrected_by);
  if (r.corrected_by) stat('Fixed / removed', `${r.corrections} / ${r.removed}`);
  const play = el('a', { href: `./?lecture=${encodeURIComponent(spec.lecture.id)}`, textContent: 'Play this lecture' });
  stats.append(play);

  main.replaceChildren();
  const byId = new Map(corrections.map(c => [c.id, c]));
  main.append(el('h2', { textContent: `Levels (${spec.levels.length})` }));
  for (const lv of spec.levels) {
    const c = spec.concepts.find(x => x.id === lv.concept_id);
    const fix = byId.get(lv.concept_id);
    const h = el('h3', { textContent: `${lv.id}. ${lv.title}` }, el('span', { className: 'tag', textContent: lv.data.mechanic }));
    if (fix?.status === 'fixed') h.append(el('span', { className: 'tag fixed', textContent: 'corrected' }));
    if (fix?.flags.includes('unchecked') || !r.corrected_by) h.append(el('span', { className: 'tag unchecked', textContent: 'unchecked' }));
    const art = el('article', {}, h, el('p', { className: 'meta', textContent: c?.summary ?? '' }), levelBody(lv.data), evidence(lv.evidence));
    if (fix?.changes.length) art.append(el('ul', { className: 'changes' }, ...fix.changes.map(x => el('li', { textContent: `Checker: ${x}` }))));
    main.append(art);
  }
  const removed = corrections.filter(c => c.status === 'removed');
  if (removed.length) {
    main.append(el('h2', { textContent: `Removed by the check (${removed.length})` }));
    for (const c of removed) main.append(el('article', {}, el('h3', { textContent: c.name }), el('ul', { className: 'changes' }, ...c.changes.map(x => el('li', { textContent: x })))));
  }
  main.append(el('h2', { textContent: `Side quests (${spec.probes.length})` }));
  for (const p of spec.probes) main.append(el('article', {}, el('h3', { textContent: p.prompt }), options(p.options), evidence(p.evidence)));
  main.append(el('h2', { textContent: `Companion lines (${spec.companion.length})` }));
  for (const l of spec.companion) {
    main.append(el('article', {}, el('h3', { className: l.is_true ? 'right' : 'wrong', textContent: `${l.is_true ? 'True' : 'False'}: “${l.line}”` }),
      el('p', { className: 'meta', textContent: l.explanation }), evidence(l.evidence)));
  }
  if (spec.boss) {
    main.append(el('h2', { textContent: `${spec.boss.name}: attacks (${spec.boss.attacks.length})` }));
    for (const a of spec.boss.attacks) main.append(el('article', {}, el('h3', { className: 'wrong', textContent: `“${a.attack}”` }), options(a.options), evidence(a.evidence)));
  }
  if (spec.lecture.attribution) main.append(el('p', { className: 'meta', textContent: spec.lecture.attribution }));
}

(async () => {
  try {
    const spec = await loadSpec(id);
    const r = await fetch(`lectures/${encodeURIComponent(id)}/corrections.json`, { cache: 'no-cache' });
    render(spec, r.ok ? await r.json() : []);
  } catch (e) {
    main.replaceChildren(el('p', { className: 'warn', textContent: (e as Error).message }));
  }
})();
