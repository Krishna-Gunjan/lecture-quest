"""Stage 6: concepts -> GameSpec, with no model involved, so a given set of concepts always
builds the same game. A: one core level per concept whose lists make a fair level. C: a
side-quest probe per misconception. B: companion lines, a true one and a false one per
concept, met at random. The boss attacks with the misconceptions."""
from __future__ import annotations

import random
import re

from .spec import (Boss, BossAttack, CompanionLine, Concept, ConceptCard, GameSpec, Lecture, Level,
                   Option, Probe, Report)
from .verify import choose, misconception_ok

_SENT = re.compile(r"(?<=[.!?])\s+")


def first_sentence(text: str, max_words: int = 28) -> str:
    s = _SENT.split(" ".join(text.split()), maxsplit=1)[0]
    w = s.split()
    return s if len(w) <= max_words else " ".join(w[:max_words]) + "…"

BRIEFS = {
    "sequence": "Build the bridge: lay the steps in the order they happen.",
    "sort": "Route each item through the right gate.",
    "match": "Each door opens for the meaning of its term.",
    "causal": "Wire each cause to its effect, and say whether it pushes it up or down.",
    "timeline": "Set the stones on the river in time order.",
    "debate": "Answer each claim with the reason the lecture gives.",
}


_STOP = {"the", "of", "and", "a", "an", "in", "to", "for", "on", "how", "what", "why"}


def _name_words(name: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", name.lower()) if w not in _STOP}


def dedupe(concepts: list[Concept], threshold: float = 0.6) -> list[Concept]:
    """Chunks overlap in topic, so the same idea can be drafted twice ("Limiting factors" in one
    part, "Photosynthesis limiting factors" in the next). Keep the better-evidenced copy and give
    it the other's misconceptions, so no side quest is lost."""
    kept: list[Concept] = []
    for c in concepts:
        words = _name_words(c.name)
        twin = next((k for k in kept if words and _name_words(k.name)
                     and len(words & _name_words(k.name)) / len(words | _name_words(k.name)) >= threshold), None)
        if twin is None:
            kept.append(c)
            continue
        best, other = (c, twin) if len(c.evidence) > len(twin.evidence) else (twin, c)
        seen = {m.wrong.lower() for m in best.misconceptions}
        best.misconceptions += [m for m in other.misconceptions if m.wrong.lower() not in seen]
        kept[kept.index(twin)] = best
    return kept


def build(concepts: list[Concept], lecture: Lecture, report: Report | None = None, seed: int = 7) -> GameSpec:
    rng = random.Random(seed)
    kept = dedupe([c for c in concepts if c.status != "removed" and c.evidence])
    cards = [ConceptCard(id=c.id, name=c.name, type=c.type, summary=c.summary, evidence=c.evidence) for c in kept]

    levels: list[Level] = []
    for c in kept:
        data = choose(c)
        if data is None:
            continue
        levels.append(Level(id=f"L{len(levels) + 1}", concept_id=c.id, title=c.name,
                            brief=BRIEFS[data.mechanic], data=data, evidence=c.evidence))

    probes: list[Probe] = []
    companion: list[CompanionLine] = []
    attacks: list[BossAttack] = []
    all_rights = [(c.id, m.right) for c in kept for m in c.misconceptions if misconception_ok(m.wrong, m.right)]
    all_wrongs = [(c.id, m.wrong) for c in kept for m in c.misconceptions if misconception_ok(m.wrong, m.right)]

    for c in kept:
        good = [m for m in c.misconceptions if misconception_ok(m.wrong, m.right)]
        for k, m in enumerate(good[:2]):
            opts = [Option(text=m.right, correct=True, why=m.why),
                    Option(text=m.wrong, correct=False, why=m.why)]
            others = [w for cid, w in all_wrongs if cid != c.id]
            if others:
                opts.append(Option(text=rng.choice(others), correct=False,
                                   why="That is a different misconception, and it is also false."))
            rng.shuffle(opts)
            probes.append(Probe(id=f"P{len(probes) + 1}", concept_id=c.id,
                                prompt="Which of these is true?", options=opts, evidence=c.evidence))
            if k == 0:
                companion.append(CompanionLine(id=f"B{len(companion) + 1}", concept_id=c.id, line=m.wrong,
                                               is_true=False, explanation=f"{m.why} {m.right}".strip(),
                                               evidence=c.evidence))
        if c.key_fact.strip():
            companion.append(CompanionLine(id=f"B{len(companion) + 1}", concept_id=c.id,
                                           line=first_sentence(c.key_fact), is_true=True,
                                           explanation=c.summary, evidence=c.evidence))
        if good:
            m = good[0]
            opts = [Option(text=m.right, correct=True, why=m.why)]
            off_topic = [r for cid, r in all_rights if cid != c.id]
            if off_topic:
                opts.append(Option(text=rng.choice(off_topic), correct=False,
                                   why="True, but it does not answer this claim."))
            other_wrong = [w for cid, w in all_wrongs if cid != c.id]
            if other_wrong:
                opts.append(Option(text=rng.choice(other_wrong), correct=False,
                                   why="That is another misconception."))
            rng.shuffle(opts)
            attacks.append(BossAttack(id=f"A{len(attacks) + 1}", concept_id=c.id, attack=m.wrong,
                                      options=opts, evidence=c.evidence))

    rng.shuffle(companion)
    boss = Boss(name="The Muddle", attacks=attacks[:6]) if attacks else None
    rep = report or Report()
    rep.concepts_kept = len(kept)
    return GameSpec(lecture=lecture, concepts=cards, levels=levels, probes=probes,
                    companion=companion, boss=boss, report=rep)
