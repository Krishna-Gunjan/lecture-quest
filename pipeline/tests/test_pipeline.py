"""Pipeline tests that need no GPU, no network and no model: the deterministic stages."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from lq import align, chunk, design, verify  # noqa: E402
from lq.ollama import inline_refs  # noqa: E402
from lq.spec import (Concept, ExtractResult, GameSpec, Lecture, Link, Misconception, Pair, Segment,  # noqa: E402
                     Slide, SortItem)

SEGMENTS = [
    Segment(t0=0.0, t1=4.0, text="Welcome. Today we look at photosynthesis."),
    Segment(t0=4.0, t1=12.0, text="Photosynthesis takes in carbon dioxide, water and light energy."),
    Segment(t0=12.0, t1=18.0, text="It gives out glucose and oxygen."),
    Segment(t0=18.0, t1=30.0, text="More light increases the rate, until something else becomes limiting."),
    Segment(t0=30.0, t1=40.0, text="Many people think plants get their mass from the soil. This is wrong."),
]
SLIDES = [Slide(t0=0.0, t1=40.0, text="Inputs and outputs In: carbon dioxide, water, light energy Out: glucose, oxygen")]


def concept(**kw) -> Concept:
    base = dict(id="c0-0", chunk=0, name="Inputs and outputs", type="classification",
                summary="What goes in and what comes out.", key_fact="It gives out glucose and oxygen.",
                steps=[], groups=[], items=[], pairs=[], links=[], events=[], claims=[],
                misconceptions=[Misconception(wrong="Plants get their mass from the soil.",
                                              right="Most mass comes from carbon dioxide in the air.",
                                              why="Van Helmont's soil barely lost weight.")],
                quotes=["It gives out glucose and oxygen."])
    base.update(kw)
    return Concept(**base)


def index() -> align.Index:
    return align.Index(SEGMENTS, SLIDES, duration=40.0)


def test_chunks_cut_at_sentence_ends_and_keep_slide_text():
    chunks = chunk.make_chunks(SEGMENTS, SLIDES, target=15, hard_max=25)
    assert len(chunks) >= 2
    assert all(c.text.rstrip().endswith((".", "?", "!")) for c in chunks[:-1])
    assert "glucose" in chunks[0].slide_text
    assert chunks[0].t0 == 0.0 and chunks[-1].t1 == 40.0


def test_a_real_quote_gets_the_time_it_was_said():
    ev = index().find_speech("It gives out glucose and oxygen.")
    assert ev is not None and ev.score >= 0.95
    assert ev.t0 <= 12.0 and ev.t1 >= 18.0  # padded around 12-18 s


def test_a_slightly_misheard_quote_still_matches():
    ev = index().find_speech("photosynthesis takes in carbon dioxide water and the light energy")
    assert ev is not None


def test_an_invented_quote_is_not_evidence():
    assert index().find_speech("Chlorophyll is made of iron and absorbs blue light only.") is None
    c = concept(quotes=["Chlorophyll is made of iron and absorbs blue light only."])
    matched, total = align.attach_evidence([c], index(), {0: (0.0, 40.0)})
    assert (matched, total) == (0, 1)
    assert "no-evidence" in c.flags


def test_slide_text_counts_as_evidence():
    ev = index().find_slide("Out: glucose, oxygen")
    assert ev is None or ev.source == "slide"  # too short to trust (under 3 words) or a slide match
    ev = index().find_slide("In: carbon dioxide, water, light energy")
    assert ev is not None and ev.source == "slide"


def test_sort_level_needs_every_group_used():
    good = concept(groups=["In", "Out"], items=[SortItem(text="Water", group="In"), SortItem(text="Light", group="In"),
                                                SortItem(text="Glucose", group="Out"), SortItem(text="Oxygen", group="out")])
    data = verify.build_data(good, "sort")
    assert data is not None and {i.group for i in data.items} == {"In", "Out"}
    empty_bin = concept(groups=["In", "Out", "Waste"], items=good.items)
    assert verify.build_data(empty_bin, "sort") is None


def test_a_causal_link_with_the_direction_as_its_effect_is_rejected():
    broken = concept(type="system", links=[Link(cause="More light", effect="increases", direction="increases"),
                                           Link(cause="More CO2", effect="increases", direction="increases")])
    assert verify.build_data(broken, "causal") is None
    fine = concept(type="system", links=[Link(cause="More light", effect="Rate", direction="increases"),
                                         Link(cause="More CO2", effect="Rate", direction="increases")])
    assert verify.build_data(fine, "causal") is not None


def test_a_concept_falls_back_to_a_mechanic_its_lists_can_carry():
    c = concept(type="sequence", steps=["only one step"],
                pairs=[Pair(term="Stomata", meaning="Leaf pores"), Pair(term="Xylem", meaning="Water tubes"),
                       Pair(term="Chlorophyll", meaning="Green pigment")])
    data = verify.choose(c)
    assert data is not None and data.mechanic == "match"


def test_design_dedupes_twins_and_builds_a_checked_spec():
    idx = index()
    a = concept(id="c0-0", name="Limiting factors", type="system",
                links=[Link(cause="More light", effect="Rate", direction="increases"),
                       Link(cause="Too hot", effect="Rate", direction="decreases")],
                quotes=["More light increases the rate, until something else becomes limiting."])
    b = concept(id="c1-0", chunk=1, name="Photosynthesis limiting factors", type="system", links=a.links,
                misconceptions=[Misconception(wrong="Heat always speeds it up.", right="Above 40 C the rate falls.",
                                              why="Enzymes are damaged.")],
                quotes=["More light increases the rate"])
    c = concept(id="c0-1", groups=["In", "Out"], items=[SortItem(text="Water", group="In"), SortItem(text="Light", group="In"),
                                                        SortItem(text="Glucose", group="Out"), SortItem(text="Oxygen", group="Out")])
    align.attach_evidence([a, b, c], idx, {0: (0.0, 40.0), 1: (0.0, 40.0)})
    spec = design.build([a, b, c], Lecture(id="t", title="T", duration=40.0, video="v.mp4"))
    assert isinstance(spec, GameSpec)
    assert len(spec.levels) == 2  # the two limiting-factor drafts became one
    merged = next(x for x in spec.concepts if "limiting" in x.name.lower())
    assert merged
    assert any("Heat always" in p.options[0].text or any("Heat always" in o.text for o in p.options) for p in spec.probes)
    assert verify.check_spec(spec) == []


def test_check_spec_catches_evidence_outside_the_video():
    c = concept(groups=["In", "Out"], items=[SortItem(text="Water", group="In"), SortItem(text="Light", group="In"),
                                             SortItem(text="Glucose", group="Out"), SortItem(text="Oxygen", group="Out")])
    align.attach_evidence([c], index(), {0: (0.0, 40.0)})
    spec = design.build([c], Lecture(id="t", title="T", duration=40.0, video="v.mp4"))
    spec.levels[0].evidence[0].t1 = 99.0
    assert any("outside" in p for p in verify.check_spec(spec))


def test_companion_lines_are_one_sentence():
    assert design.first_sentence("First this. Then that.") == "First this."


def test_the_llm_schema_has_no_refs_left():
    schema = inline_refs(ExtractResult.model_json_schema())
    assert "$ref" not in str(schema) and "$defs" not in schema
