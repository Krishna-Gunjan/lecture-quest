"""Stage 8: a second model checks the drafted concepts against the excerpt they came from and
returns them corrected, as a validated CorrectionResult.

The checker is a model run through Ollama with its reasoning turned on. The drafting pass runs
with reasoning off, so the check is the slower, careful pass.
"""
from __future__ import annotations

import json
import logging
import os
from collections.abc import Callable
from pathlib import Path

from pydantic import BaseModel, Field

from .spec import Chunk, Concept, ConceptDraft, CorrectedConcept, CorrectionResult

log = logging.getLogger(__name__)
PROMPT = (Path(__file__).parent / "prompts" / "correct.md").read_text(encoding="utf-8")
# 4B by default: with Windows and open apps holding about 4 GB of an 8 GB GPU, the 9B model half
# runs on the CPU (about 5 tokens a second, minutes a concept); the 4B one fits and takes ~30 s.
DEFAULT_LOCAL_MODEL = os.environ.get("LQ_CHECK_MODEL", "qwen3.5:4b")
DRAFT_FIELDS = set(ConceptDraft.model_fields)
Checker = Callable[[Chunk, list[Concept]], CorrectionResult]


class LocalReview(BaseModel):
    """The local checker's reply: a short review first (written before the correction, so the
    model reasons on the page), then the one concept, corrected."""
    # max_length becomes part of Ollama's grammar: the model must close the review and move on.
    # Without it the 4B model sometimes "thinks aloud" here for 15,000 characters and never finishes.
    review: str = Field(max_length=700, description="First, in at most 100 words: for each step, item, pair, "
                                                    "link, event, claim and misconception, say whether the excerpt supports it")
    concept: CorrectedConcept


LOCAL_SUFFIX = ("\n\nYou get one concept. Write `review` first: check each part against the excerpt, briefly. "
                "Then write `concept`: the corrected concept, with its id unchanged. Keep its `type`: "
                "fix the facts inside its list rather than changing the kind of level.")
LIST_FIELDS = ("steps", "groups", "items", "pairs", "links", "events", "claims")
THINK = os.environ.get("LQ_CHECK_THINK") == "1"  # open-ended reasoning too: far slower, rarely better


OWN_LISTS = {"sequence": ("steps",), "procedure": ("steps",), "classification": ("groups", "items"),
             "comparison": ("groups", "items"), "definition": ("pairs",), "system": ("links",),
             "timeline": ("events",), "argument": ("claims",)}


def keep_shape(checked: CorrectedConcept, draft: Concept) -> CorrectedConcept:
    """A small local model fixes facts well and redesigns levels badly: it turned inputs and
    outputs into a "sequence" with no real order, and filled steps into a definition. So it may
    fix facts anywhere, but the level keeps its shape: the draft's type, the draft's other lists,
    and its own list only if the fixed version still makes a fair level."""
    from .verify import PREFERRED, build_data

    data = checked.model_dump()
    notes = []
    if checked.type != draft.type:
        notes.append(f"Change of level type to {checked.type} not applied (kept {draft.type})")
    own = OWN_LISTS[draft.type]
    data["type"] = draft.type
    for f in LIST_FIELDS:
        if f not in own:
            data[f] = getattr(draft, f)
    trial = Concept(**{k: v for k, v in data.items() if k not in ("status", "changes")}, chunk=draft.chunk)
    mech = PREFERRED[draft.type]
    if build_data(trial, mech) is None and build_data(draft, mech) is not None:
        for f in own:
            data[f] = getattr(draft, f)
        notes.append(f"Fix to the {'/'.join(own)} list not applied: it would not make a fair level")
    data["changes"] = checked.changes + notes
    return CorrectedConcept(**data)


class CorrectionFailed(RuntimeError):
    """This chunk could not be checked; its drafts stay, flagged."""


class CheckerUnavailable(RuntimeError):
    """No chunk can be checked (no credentials, no server): stop and say why."""


def payload(chunk: Chunk, concepts: list[Concept], title: str) -> str:
    drafts = [{"id": c.id, **c.model_dump(include=DRAFT_FIELDS)} for c in concepts]
    slides = f"\n\nSLIDE TEXT SHOWN DURING IT:\n{chunk.slide_text}" if chunk.slide_text else ""
    return (f"LECTURE: {title}\n\nEXCERPT ({chunk.t0:.0f}s-{chunk.t1:.0f}s):\n{chunk.text}{slides}\n\n"
            f"DRAFT CONCEPTS:\n{json.dumps(drafts, ensure_ascii=False, indent=1)}")


# ---------------------------------------------------------------- checkers
def local_checker(title: str, model: str = DEFAULT_LOCAL_MODEL) -> Checker:
    from . import ollama

    try:
        ollama.check(model)
    except ollama.OllamaUnavailable as e:
        raise CheckerUnavailable(str(e)) from e

    def check(chunk: Chunk, drafts: list[Concept]) -> CorrectionResult:
        # One concept per call: the excerpt plus one draft fits an 8k context, which keeps a 9B
        # model wholly in 8 GB of VRAM (a 16k context spills part of it to the CPU and is many
        # times slower). The reply starts with a short written review, so the model reasons before
        # it corrects; open-ended thinking took about ten minutes a concept on an RTX 4060.
        checked = []
        for d in drafts:
            try:
                result = ollama.chat_json(model, PROMPT + LOCAL_SUFFIX, payload(chunk, [d], title), LocalReview,
                                          think=THINK, num_ctx=8192, num_predict=4000, temperature=0.1,
                                          timeout=600, retries=1)
                if result.concept.id == d.id:
                    checked.append(keep_shape(result.concept, d))
            except Exception as e:  # invalid JSON, a timeout, a dropped connection: this one stays unchecked
                log.warning("concept %s not checked: %s", d.id, f"{type(e).__name__}: {str(e)[:160]}")
        if not checked:
            raise CorrectionFailed("no concept in this part could be checked")
        return CorrectionResult(concepts=checked)

    return check


# ---------------------------------------------------------------- the stage
def merge(drafts: list[Concept], result: CorrectionResult) -> list[Concept]:
    """The checker's concepts in place of the drafts, matched by id. An id the checker invented
    is ignored; a draft it left out stays, flagged `unchecked`."""
    given = {c.id: c for c in drafts}
    out: list[Concept] = []
    for rc in result.concepts:
        base = given.pop(rc.id, None)
        if base is None:
            continue
        out.append(Concept(**rc.model_dump(include=DRAFT_FIELDS), id=base.id, chunk=base.chunk,
                           flags=list(base.flags), status=rc.status, changes=rc.changes))
    for c in given.values():
        c.flags.append("unchecked")
        out.append(c)
    return out


def correct(concepts: list[Concept], chunks: list[Chunk], check: Checker,
            progress: Callable[[int, int], None] | None = None) -> list[Concept]:
    """Every chunk's drafts through the checker. A chunk that could not be checked keeps its
    drafts, flagged `unchecked`, so the run still finishes."""
    by_chunk: dict[int, list[Concept]] = {}
    for c in concepts:
        by_chunk.setdefault(c.chunk, []).append(c)
    chunk_of = {ch.index: ch for ch in chunks}
    out: list[Concept] = []
    todo = sorted(by_chunk)
    for n, idx in enumerate(todo):
        if progress:
            progress(n, len(todo))
        drafts = by_chunk[idx]
        try:
            out += merge(drafts, check(chunk_of[idx], drafts))
        except CorrectionFailed as e:
            log.warning("chunk %d not checked: %s", idx, e)
            for c in drafts:
                c.flags.append("unchecked")
            out += drafts
    if progress:
        progress(len(todo), len(todo))
    return out


def keep_grounded(checked: list[Concept], drafts: list[Concept]) -> int:
    """A check must not cost a concept its grounding. Where a fixed concept's quotes no longer
    match the lecture but the draft's did, the draft comes back, flagged. Call after evidence has
    been attached to both lists. Returns how many were reverted."""
    by_id = {d.id: d for d in drafts}
    reverted = 0
    for i, c in enumerate(checked):
        d = by_id.get(c.id)
        if c.status == "fixed" and not c.evidence and d is not None and d.evidence:
            restored = d.model_copy(deep=True)
            restored.status = "ok"
            restored.flags = [f for f in restored.flags if f != "no-evidence"] + ["fix-reverted"]
            restored.changes = [f"Fix reverted: its quotes were not in the lecture ({'; '.join(c.changes)[:200]})"]
            checked[i] = restored
            reverted += 1
    return reverted
