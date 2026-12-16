"""Stage 5: concepts from each chunk, written by the local model (Ollama)."""
from __future__ import annotations

import logging
from collections.abc import Callable
from pathlib import Path

from . import ollama
from .spec import Chunk, Concept, ExtractResult

log = logging.getLogger(__name__)
PROMPT = (Path(__file__).parent / "prompts" / "extract.md").read_text(encoding="utf-8")


def _user(chunk: Chunk, title: str) -> str:
    slides = f"\n\nSLIDE TEXT SHOWN DURING THIS EXCERPT:\n{chunk.slide_text}" if chunk.slide_text else ""
    return (f"LECTURE: {title}\nEXCERPT {chunk.index + 1} "
            f"({chunk.t0:.0f}s-{chunk.t1:.0f}s), SPOKEN TEXT:\n{chunk.text}{slides}")


def extract(chunks: list[Chunk], title: str, model: str,
            progress: Callable[[int, int], None] | None = None) -> list[Concept]:
    ollama.check(model)
    concepts: list[Concept] = []
    for i, chunk in enumerate(chunks):
        if progress:
            progress(i, len(chunks))
        try:
            result = ollama.chat_json(model, PROMPT, _user(chunk, title), ExtractResult)
        except ValueError as e:
            log.error("chunk %d skipped: %s", chunk.index, str(e)[:200])
            continue
        for n, draft in enumerate(result.concepts[:4]):
            concepts.append(Concept(**draft.model_dump(), id=f"c{chunk.index}-{n}", chunk=chunk.index))
    if progress:
        progress(len(chunks), len(chunks))
    return concepts
