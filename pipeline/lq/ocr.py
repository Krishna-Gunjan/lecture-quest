"""Slide text from keyframes with RapidOCR (ONNX, runs on the CPU, no system install)."""
from __future__ import annotations

from pathlib import Path

from .spec import Slide


def read_slides(frames: list[tuple[float, Path]], duration: float, min_score: float = 0.6) -> list[Slide]:
    if not frames:
        return []
    from rapidocr_onnxruntime import RapidOCR

    engine = RapidOCR()
    slides: list[Slide] = []
    for i, (t, png) in enumerate(frames):
        t_next = frames[i + 1][0] if i + 1 < len(frames) else duration
        result, _ = engine(str(png))
        lines = [text for _box, text, score in (result or []) if float(score) >= min_score]
        text = " ".join(" ".join(lines).split())
        if slides and text and text == slides[-1].text:  # same slide, a camera cut
            slides[-1].t1 = round(t_next, 2)
            continue
        slides.append(Slide(t0=round(t, 2), t1=round(t_next, 2), text=text, image=png.name))
    return [s for s in slides if s.text]
