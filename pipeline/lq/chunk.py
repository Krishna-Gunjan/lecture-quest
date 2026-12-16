"""Topic-sized chunks of the lecture: cut near a target length, at a sentence end, preferring a
slide change. Each chunk keeps the text of the slides shown during it."""
from __future__ import annotations

from .spec import Chunk, Segment, Slide

_ENDS = (".", "?", "!", "…")


def make_chunks(segments: list[Segment], slides: list[Slide], target: float = 240.0,
                hard_max: float = 360.0) -> list[Chunk]:
    slide_starts = [s.t0 for s in slides]
    chunks: list[Chunk] = []
    cur: list[Segment] = []

    def near_slide_change(t: float) -> bool:
        return any(abs(t - s) < 8.0 for s in slide_starts)

    def flush() -> None:
        if not cur:
            return
        t0, t1 = cur[0].t0, cur[-1].t1
        shown = [s.text for s in slides if s.t0 < t1 and s.t1 > t0]
        chunks.append(Chunk(index=len(chunks), t0=t0, t1=t1,
                            text=" ".join(s.text for s in cur), slide_text="\n".join(shown)))
        cur.clear()

    for seg in segments:
        cur.append(seg)
        length = cur[-1].t1 - cur[0].t0
        sentence_end = seg.text.rstrip().endswith(_ENDS)
        if length >= hard_max or (length >= target and sentence_end) or (
            length >= target * 0.75 and sentence_end and near_slide_change(seg.t1)
        ):
            flush()
    flush()
    # A short tail joins the chunk before it.
    if len(chunks) > 1 and chunks[-1].t1 - chunks[-1].t0 < target * 0.3:
        tail = chunks.pop()
        prev = chunks[-1]
        chunks[-1] = Chunk(index=prev.index, t0=prev.t0, t1=tail.t1, text=prev.text + " " + tail.text,
                           slide_text="\n".join(x for x in (prev.slide_text, tail.slide_text) if x))
    return chunks
