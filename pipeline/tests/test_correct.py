"""The check stage with every model mocked: how a checker's reply is merged into the concepts,
what each checker sends, and the guard that keeps a "fix" from costing a concept its grounding."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from lq import align, correct, ollama  # noqa: E402
from lq.spec import Chunk, Concept, CorrectedConcept, CorrectionResult, Pair, Segment, SortItem  # noqa: E402

CHUNK = Chunk(index=0, t0=0, t1=60, text="Photosynthesis takes in carbon dioxide, water and light energy.")


def draft(cid: str, name: str, quotes: list[str] | None = None) -> Concept:
    return Concept(id=cid, chunk=0, name=name, type="classification", summary="s", key_fact="k", steps=[], groups=[],
                   items=[], pairs=[], links=[], events=[], claims=[], misconceptions=[], quotes=quotes or [])


def corrected(cid: str, name: str, status: str, changes: list[str] | None = None,
              quotes: list[str] | None = None) -> CorrectedConcept:
    return CorrectedConcept(**draft(cid, name, quotes).model_dump(include=correct.DRAFT_FIELDS), id=cid,
                            status=status, changes=changes or [])


def fixed_checker(result: CorrectionResult):
    return lambda chunk, drafts: result


# ---------------------------------------------------------------- merging
def test_a_fixed_concept_replaces_its_draft_and_keeps_its_id():
    result = CorrectionResult(concepts=[corrected("c0-0", "Inputs and outputs (fixed)", "fixed", ["NADF -> NADPH, per the slide"]),
                                        corrected("c0-1", "Gone", "removed", ["not in the excerpt"])])
    out = correct.correct([draft("c0-0", "Inputs"), draft("c0-1", "Gone")], [CHUNK], fixed_checker(result))
    assert [(c.id, c.status) for c in out] == [("c0-0", "fixed"), ("c0-1", "removed")]
    assert out[0].name == "Inputs and outputs (fixed)" and out[0].changes == ["NADF -> NADPH, per the slide"]


def test_an_invented_id_is_ignored_and_a_dropped_concept_stays_flagged():
    out = correct.correct([draft("c0-0", "Kept")], [CHUNK],
                          fixed_checker(CorrectionResult(concepts=[corrected("c9-9", "Invented", "ok")])))
    assert [c.id for c in out] == ["c0-0"] and "unchecked" in out[0].flags


def test_a_chunk_that_cannot_be_checked_keeps_its_drafts_unchecked():
    def failing(chunk, drafts):
        raise correct.CorrectionFailed("the model never produced valid JSON")
    out = correct.correct([draft("c0-0", "A")], [CHUNK], failing)
    assert out[0].status == "draft" and out[0].flags == ["unchecked"]


# ---------------------------------------------------------------- the local checker
def test_the_local_checker_reasons_first_and_uses_the_correction_schema(monkeypatch):
    calls = []
    monkeypatch.setattr(ollama, "check", lambda model: None)

    def fake_chat_json(model, system, user, out, **kw):
        calls.append((model, system, user, out, kw))
        return correct.LocalReview(review="all supported", concept=corrected("c0-0", "A", "ok"))
    monkeypatch.setattr(ollama, "chat_json", fake_chat_json)
    out = correct.correct([draft("c0-0", "A"), draft("c0-1", "B")], [CHUNK],
                          correct.local_checker("Photosynthesis", "qwen3.5:9b"))
    model, system, user, schema, kw = calls[0]
    assert len(calls) == 2  # one concept per call, so the context fits in VRAM
    assert model == "qwen3.5:9b" and schema is correct.LocalReview and system.startswith(correct.PROMPT)
    assert kw["num_ctx"] <= 8192 and kw["num_predict"]
    assert "Photosynthesis takes in carbon dioxide" in user and '"id": "c0-0"' in user and '"id": "c0-1"' not in user
    assert out[0].status == "ok" and "unchecked" in out[1].flags  # the reply for c0-1 named c0-0: not trusted"


def test_the_local_checker_reports_a_stopped_ollama_before_any_chunk(monkeypatch):
    def down(model):
        raise ollama.OllamaUnavailable("Ollama is not answering")
    monkeypatch.setattr(ollama, "check", down)
    with pytest.raises(correct.CheckerUnavailable, match="not answering"):
        correct.local_checker("T")


def test_invalid_json_from_the_local_model_fails_only_that_chunk(monkeypatch):
    monkeypatch.setattr(ollama, "check", lambda model: None)

    def bad(*a, **k):
        raise ValueError("Ollama could not produce valid CorrectionResult")
    monkeypatch.setattr(ollama, "chat_json", bad)
    out = correct.correct([draft("c0-0", "A")], [CHUNK], correct.local_checker("T"))
    assert out[0].flags == ["unchecked"]


# ---------------------------------------------------------------- grounding guard
def test_a_fix_whose_quotes_are_not_in_the_lecture_is_reverted_to_the_draft():
    index = align.Index([Segment(t0=0, t1=10, text="Photosynthesis takes in carbon dioxide, water and light energy.")], [], 10.0)
    before = [draft("c0-0", "Inputs", quotes=["Photosynthesis takes in carbon dioxide, water and light energy."])]
    align.attach_evidence(before, index, {0: (0, 10)})
    checked = [Concept(**corrected("c0-0", "Inputs, rewritten", "fixed", ["reworded"],
                                   quotes=["Plants breathe in sunlight through their roots every night."]).model_dump(
        include=correct.DRAFT_FIELDS), id="c0-0", chunk=0, status="fixed", changes=["reworded"])]
    align.attach_evidence(checked, index, {0: (0, 10)})
    assert correct.keep_grounded(checked, before) == 1
    assert checked[0].name == "Inputs" and checked[0].evidence and "fix-reverted" in checked[0].flags


def test_a_grounded_fix_is_kept():
    index = align.Index([Segment(t0=0, t1=10, text="Photosynthesis takes in carbon dioxide, water and light energy.")], [], 10.0)
    before = [draft("c0-0", "Inputs", quotes=["Photosynthesis takes in carbon dioxide, water and light energy."])]
    checked = [Concept(**corrected("c0-0", "Inputs and outputs", "fixed", ["renamed"],
                                   quotes=["takes in carbon dioxide, water and light energy"]).model_dump(
        include=correct.DRAFT_FIELDS), id="c0-0", chunk=0, status="fixed", changes=["renamed"])]
    align.attach_evidence(before + checked, index, {0: (0, 10)})
    assert correct.keep_grounded(checked, before) == 0
    assert checked[0].name == "Inputs and outputs"


def test_the_local_checker_keeps_the_level_type_but_keeps_its_fact_fixes():
    d = draft("c0-0", "Inputs and outputs")
    d.type, d.groups = "classification", ["In", "Out"]
    d.items = [SortItem(text=t, group=g) for t, g in [("Water", "In"), ("Light", "In"), ("Glucose", "Out"), ("Oxygen", "Out")]]
    redesigned = corrected("c0-0", "Inputs and outputs (NADPH fixed)", "fixed", ["fixed a term"])
    redesigned.type, redesigned.steps = "sequence", ["Carbon dioxide enters", "Water rises", "Light is absorbed"]
    redesigned.groups, redesigned.items = d.groups, d.items
    kept = correct.keep_shape(redesigned, d)
    assert kept.type == "classification" and kept.groups == ["In", "Out"] and kept.steps == []
    assert kept.name == "Inputs and outputs (NADPH fixed)"
    assert kept.changes[-1].startswith("Change of level type to sequence not applied")


def test_the_local_checker_cannot_fill_a_list_that_is_not_its_types():
    d = draft("c3-0", "Key terms")
    d.type, d.pairs = "definition", [Pair(term=a, meaning=b) for a, b in [("Stomata", "Leaf pores"), ("Xylem", "Water tubes"), ("Chlorophyll", "Green pigment")]]
    filled = corrected("c3-0", "Key terms", "fixed", ["added steps"])
    filled.type, filled.pairs, filled.steps = "definition", d.pairs, ["one", "two", "three"]
    kept = correct.keep_shape(filled, d)
    assert kept.steps == [] and kept.pairs == d.pairs


def test_a_fix_that_breaks_the_level_keeps_the_drafts_list():
    d = draft("c1-0", "Steps")
    d.type, d.steps = "sequence", ["Light is absorbed", "Water is split", "Energy is stored"]
    broken = corrected("c1-0", "Steps", "fixed", ["merged steps"])
    broken.type, broken.steps = "sequence", ["Light is absorbed and water is split"]
    kept = correct.keep_shape(broken, d)
    assert kept.steps == d.steps and "would not make a fair level" in kept.changes[-1]
