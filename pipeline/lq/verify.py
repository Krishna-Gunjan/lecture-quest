"""Stage 7b: deterministic checks. Which mechanic a concept can carry, and whether every level,
probe and attack in a finished spec can be won and points at a real moment of the lecture."""
from __future__ import annotations

from .spec import (CausalData, Concept, DebateData, GameSpec, LevelData, MatchData, SequenceData,
                   SortData, SortItem, TimelineData)

PREFERRED = {
    "sequence": "sequence", "procedure": "sequence", "classification": "sort", "comparison": "sort",
    "definition": "match", "system": "causal", "timeline": "timeline", "argument": "debate",
}
FALLBACK = ["sequence", "sort", "match", "causal", "timeline", "debate"]
DIRECTION_WORDS = {"increases", "increase", "decreases", "decrease", "up", "down", "rises", "falls",
                   "goes up", "goes down", "higher", "lower", "more", "less"}


def _clean(xs: list[str]) -> list[str]:
    seen, out = set(), []
    for x in (" ".join(s.split()) for s in xs):
        k = x.lower()
        if x and k not in seen:
            seen.add(k)
            out.append(x)
    return out


def build_data(c: Concept, mechanic: str) -> LevelData | None:
    """The level data for this mechanic from the concept's lists, or None if they cannot make
    a fair level (too few parts, duplicates, an item whose group does not exist...)."""
    if mechanic == "sequence":
        steps = _clean(c.steps)
        return SequenceData(steps=steps[:7]) if len(steps) >= 3 and len(steps) == len(c.steps) else None
    if mechanic == "sort":
        groups = _clean(c.groups)[:4]
        keys = {g.lower(): g for g in groups}
        items, seen = [], set()
        for it in c.items:
            g = keys.get(" ".join(it.group.split()).lower())
            t = " ".join(it.text.split())
            if g and t and t.lower() not in seen:
                seen.add(t.lower())
                items.append(SortItem(text=t, group=g))
        items = items[:10]
        used = {i.group for i in items}
        if len(groups) >= 2 and len(items) >= 4 and used == set(groups):
            return SortData(bins=groups, items=items)
        return None
    if mechanic == "match":
        pairs, terms, meanings = [], set(), set()
        for p in c.pairs:
            t, m = p.term.strip(), p.meaning.strip()
            if t and m and t.lower() not in terms and m.lower() not in meanings:
                terms.add(t.lower()); meanings.add(m.lower()); pairs.append(p)
        return MatchData(pairs=pairs[:6]) if len(pairs) >= 3 else None
    if mechanic == "causal":
        seen, links = set(), []
        for link in c.links:
            k = (link.cause.strip().lower(), link.effect.strip().lower())
            if any(x.strip(" .") in DIRECTION_WORDS for x in k):
                return None  # the model put the direction where the effect belongs: unfair level
            if all(k) and k not in seen and k[0] != k[1]:
                seen.add(k); links.append(link)
        return CausalData(links=links[:6]) if len(links) >= 2 else None
    if mechanic == "timeline":
        labels = _clean([e.label for e in c.events])
        return TimelineData(events=c.events[:7]) if len(labels) == len(c.events) >= 3 else None
    if mechanic == "debate":
        claims = [x for x in c.claims if x.claim.strip() and x.support.strip()]
        supports = {x.support.strip().lower() for x in claims}
        return DebateData(claims=claims[:5]) if len(claims) >= 2 and len(supports) == len(claims) else None
    return None


def choose(c: Concept) -> LevelData | None:
    first = PREFERRED[c.type]
    for m in [first] + [x for x in FALLBACK if x != first]:
        data = build_data(c, m)
        if data:
            return data
    return None


def misconception_ok(wrong: str, right: str) -> bool:
    w, r = " ".join(wrong.split()).lower(), " ".join(right.split()).lower()
    return bool(w and r and w != r)


def check_spec(spec: GameSpec) -> list[str]:
    """Problems that would make the game unfair or ungrounded. An empty list means ship it."""
    problems: list[str] = []
    dur = spec.lecture.duration

    def ev_ok(where: str, evs) -> None:
        if not evs:
            problems.append(f"{where}: no evidence")
        for e in evs:
            if not (0 <= e.t0 < e.t1 <= dur + 0.01):
                problems.append(f"{where}: evidence {e.t0}-{e.t1}s outside 0-{dur:.0f}s")

    for lv in spec.levels:
        ev_ok(f"level {lv.id}", lv.evidence)
        d = lv.data
        if isinstance(d, SequenceData) and len({s.lower() for s in d.steps}) < max(3, len(d.steps)):
            problems.append(f"level {lv.id}: sequence steps repeat or too few")
        if isinstance(d, SortData):
            if {i.group for i in d.items} != set(d.bins):
                problems.append(f"level {lv.id}: a bin is empty or an item has no bin")
        if isinstance(d, MatchData) and len({p.meaning.lower() for p in d.pairs}) != len(d.pairs):
            problems.append(f"level {lv.id}: two terms share a meaning")
    for p in spec.probes:
        ev_ok(f"probe {p.id}", p.evidence)
        if sum(o.correct for o in p.options) != 1:
            problems.append(f"probe {p.id}: needs exactly one right answer")
    if spec.boss:
        for a in spec.boss.attacks:
            ev_ok(f"attack {a.id}", a.evidence)
            if sum(o.correct for o in a.options) != 1:
                problems.append(f"attack {a.id}: needs exactly one counter")
    for line in spec.companion:
        ev_ok(f"companion {line.id}", line.evidence)
    ids = [lv.concept_id for lv in spec.levels]
    known = {c.id for c in spec.concepts}
    problems += [f"level for unknown concept {i}" for i in ids if i not in known]
    return problems
