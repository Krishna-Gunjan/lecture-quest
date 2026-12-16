"""Stage 7a: find each quote an LLM gave in the real transcript or slide text.

Timestamps never come from a model: a quote either matches what was said (or shown), and gets
the time it was said, or it is reported as unsupported. The evidence keeps the transcript's own
words, not the model's copy of them."""
from __future__ import annotations

import re
from difflib import SequenceMatcher

from .spec import Concept, Evidence, Segment, Slide

_WORD = re.compile(r"[a-z0-9]+(?:'[a-z0-9]+)?")
MATCH_MIN = 0.8
PAD = 1.5          # seconds of context around a clip
CLIP_MIN = 6.0     # shortest replay


def words(text: str) -> list[str]:
    return _WORD.findall(text.lower().replace("’", "'"))


class Index:
    """Every spoken word with an estimated time (segment time spread across its words)."""

    def __init__(self, segments: list[Segment], slides: list[Slide], duration: float):
        self.duration = duration
        self.slides = slides
        self.w: list[str] = []
        self.raw: list[str] = []
        self.t: list[tuple[float, float]] = []
        for s in segments:
            raw = s.text.split()
            norm = [words(x) for x in raw]
            n = max(1, sum(len(x) for x in norm))
            k = 0
            for r, parts in zip(raw, norm):
                for p in parts:
                    a = s.t0 + (s.t1 - s.t0) * k / n
                    b = s.t0 + (s.t1 - s.t0) * (k + 1) / n
                    self.w.append(p)
                    self.raw.append(r)
                    self.t.append((a, b))
                    k += 1
                    r = ""  # punctuation-carrying raw token only once

    def _span(self, t0: float, t1: float) -> tuple[int, int]:
        lo = next((i for i, (a, _) in enumerate(self.t) if a >= t0), len(self.t))
        hi = next((i for i, (_, b) in enumerate(self.t) if b > t1), len(self.t))
        return lo, hi

    def find_speech(self, quote: str, t0: float = 0.0, t1: float | None = None) -> Evidence | None:
        q = words(quote)
        if len(q) < 3:
            return None
        lo, hi = self._span(t0, self.duration if t1 is None else t1)
        best = (0.0, 0, 0)
        n = len(q)
        for i in range(lo, max(lo + 1, hi - n + 1)):
            window = self.w[i:i + n]
            m = SequenceMatcher(None, q, window, autojunk=False)
            if m.real_quick_ratio() < best[0] or m.quick_ratio() < best[0]:
                continue
            r = m.ratio()
            if r > best[0]:
                best = (r, i, i + n)
        score, i, j = best
        if score < MATCH_MIN:
            return None
        text = " ".join(x for x in self.raw[i:j] if x).strip()
        return self._evidence(self.t[i][0], self.t[j - 1][1], text, "speech", score)

    def find_slide(self, quote: str) -> Evidence | None:
        q = words(quote)
        if len(q) < 3:
            return None
        for s in self.slides:
            sw = words(s.text)
            if len(sw) < len(q):
                continue
            for i in range(len(sw) - len(q) + 1):
                r = SequenceMatcher(None, q, sw[i:i + len(q)], autojunk=False).ratio()
                if r >= MATCH_MIN + 0.05:
                    return self._evidence(s.t0, min(s.t1, s.t0 + 20), quote.strip(), "slide", r)
        return None

    def _evidence(self, a: float, b: float, text: str, source: str, score: float) -> Evidence:
        a, b = max(0.0, a - PAD), min(self.duration, b + PAD)
        if b - a < CLIP_MIN:
            extra = (CLIP_MIN - (b - a)) / 2
            a, b = max(0.0, a - extra), min(self.duration, b + extra)
        return Evidence(t0=round(a, 2), t1=round(b, 2), quote=text, source=source, score=round(score, 3))  # type: ignore[arg-type]


def attach_evidence(concepts: list[Concept], index: Index, chunk_spans: dict[int, tuple[float, float]]) -> tuple[int, int]:
    """Sets concept.evidence from its quotes. Returns (matched, total)."""
    matched = total = 0
    for c in concepts:
        c.evidence = []
        a, b = chunk_spans.get(c.chunk, (0.0, index.duration))
        for q in c.quotes:
            total += 1
            ev = (index.find_speech(q, a - 30, b + 30) or index.find_speech(q) or index.find_slide(q))
            if ev:
                matched += 1
                c.evidence.append(ev)
        c.flags = [f for f in c.flags if f != "no-evidence"]
        if not c.evidence:
            c.flags.append("no-evidence")
    return matched, total
