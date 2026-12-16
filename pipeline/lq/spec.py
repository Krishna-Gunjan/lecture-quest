"""The data contract of Lecture Quest.

Two layers:
- *Drafts* (ConceptDraft, ExtractResult, CorrectionResult): what an LLM writes. Flat, every
  list always present (empty when it does not apply), no free-form dicts, so the same schema
  works as Ollama's `format`.
- *GameSpec*: what the game reads. Built by design.py from checked concepts, with every
  statement carrying evidence (a verbatim transcript or slide quote and its timestamps).
"""
from __future__ import annotations

from typing import Annotated, Literal, Union

from pydantic import BaseModel, Field

ConceptType = Literal[
    "sequence",        # ordered stages of something that happens
    "procedure",       # ordered steps a person carries out
    "system",          # causes and effects between quantities
    "classification",  # things sorted into kinds
    "comparison",      # two or more things contrasted on properties
    "definition",      # terms and what they mean
    "timeline",        # dated events
    "argument",        # claims and the evidence or reasons for them
]


# ---------------------------------------------------------------- LLM drafts
class SortItem(BaseModel):
    text: str = Field(description="A short item, at most 8 words")
    group: str = Field(description="Exactly one of the concept's groups")


class Pair(BaseModel):
    term: str
    meaning: str = Field(description="The meaning in at most 14 words")


class Link(BaseModel):
    cause: str
    effect: str
    direction: Literal["increases", "decreases"]


class Event(BaseModel):
    label: str
    when: str = Field(description="The date or period as the lecture states it")


class Claim(BaseModel):
    claim: str
    support: str = Field(description="The reason or evidence the lecture gives for it")


class Misconception(BaseModel):
    wrong: str = Field(description="A belief learners commonly hold that is false, stated as if true")
    right: str = Field(description="The correct statement, from the lecture")
    why: str = Field(description="One sentence on why the wrong belief is wrong")


class ConceptDraft(BaseModel):
    name: str = Field(description="2-6 words")
    type: ConceptType
    summary: str = Field(description="1-2 sentences, faithful to the lecture")
    key_fact: str = Field(description="One true, specific sentence the lecture states")
    steps: list[str] = Field(description="sequence/procedure only: steps in the correct order, else []")
    groups: list[str] = Field(description="classification/comparison only: 2-4 group names, else []")
    items: list[SortItem] = Field(description="classification/comparison only: 4-10 items, else []")
    pairs: list[Pair] = Field(description="definition only: 3-6 term/meaning pairs, else []")
    links: list[Link] = Field(description="system only: 2-6 cause/effect links, else []")
    events: list[Event] = Field(description="timeline only: 3-7 events in time order, else []")
    claims: list[Claim] = Field(description="argument only: 2-5 claims with support, else []")
    misconceptions: list[Misconception] = Field(description="1-2 common wrong beliefs about this concept")
    quotes: list[str] = Field(description="1-4 VERBATIM sentences copied from the excerpt that support this concept")


class ExtractResult(BaseModel):
    concepts: list[ConceptDraft]


class CorrectedConcept(ConceptDraft):
    id: str = Field(description="The id given in the input, unchanged")
    status: Literal["ok", "fixed", "removed"]
    changes: list[str] = Field(description="Each change made and why, citing the excerpt; [] when ok")


class CorrectionResult(BaseModel):
    concepts: list[CorrectedConcept]


# ---------------------------------------------------------------- pipeline-internal
class Segment(BaseModel):
    t0: float
    t1: float
    text: str


class Slide(BaseModel):
    t0: float
    t1: float
    text: str
    image: str = ""


class Chunk(BaseModel):
    index: int
    t0: float
    t1: float
    text: str
    slide_text: str = ""


class Evidence(BaseModel):
    t0: float
    t1: float
    quote: str
    source: Literal["speech", "slide"] = "speech"
    score: float = Field(1.0, description="How closely the quote matched the transcript, 0-1")


class Concept(ConceptDraft):
    id: str
    chunk: int
    evidence: list[Evidence] = []
    flags: list[str] = []
    status: Literal["draft", "ok", "fixed", "removed"] = "draft"
    changes: list[str] = []


# ---------------------------------------------------------------- game spec
class SequenceData(BaseModel):
    mechanic: Literal["sequence"] = "sequence"
    steps: list[str]


class SortData(BaseModel):
    mechanic: Literal["sort"] = "sort"
    bins: list[str]
    items: list[SortItem]


class MatchData(BaseModel):
    mechanic: Literal["match"] = "match"
    pairs: list[Pair]


class CausalData(BaseModel):
    mechanic: Literal["causal"] = "causal"
    links: list[Link]


class TimelineData(BaseModel):
    mechanic: Literal["timeline"] = "timeline"
    events: list[Event]


class DebateData(BaseModel):
    mechanic: Literal["debate"] = "debate"
    claims: list[Claim]


LevelData = Annotated[
    Union[SequenceData, SortData, MatchData, CausalData, TimelineData, DebateData],
    Field(discriminator="mechanic"),
]


class Level(BaseModel):
    id: str
    concept_id: str
    title: str
    brief: str
    data: LevelData
    evidence: list[Evidence]


class Option(BaseModel):
    text: str
    correct: bool
    why: str = ""


class Probe(BaseModel):
    """Side quest (C): finds a misunderstanding, then replays the lecture moment."""
    id: str
    concept_id: str
    prompt: str
    options: list[Option]
    evidence: list[Evidence]


class CompanionLine(BaseModel):
    """Filler encounter (B): the companion says something; the player judges and teaches."""
    id: str
    concept_id: str
    line: str
    is_true: bool
    explanation: str
    evidence: list[Evidence]


class BossAttack(BaseModel):
    id: str
    concept_id: str
    attack: str
    options: list[Option]
    evidence: list[Evidence]


class Boss(BaseModel):
    name: str
    attacks: list[BossAttack]


class ConceptCard(BaseModel):
    id: str
    name: str
    type: ConceptType
    summary: str
    evidence: list[Evidence]


class Lecture(BaseModel):
    id: str
    title: str
    duration: float
    video: str
    attribution: str = ""


class Report(BaseModel):
    concepts_extracted: int = 0
    concepts_kept: int = 0
    evidence_matched: int = 0
    evidence_total: int = 0
    corrected_by: str = ""
    corrections: int = 0
    removed: int = 0
    stage_seconds: dict[str, float] = {}


class GameSpec(BaseModel):
    version: Literal[1] = 1
    lecture: Lecture
    concepts: list[ConceptCard]
    levels: list[Level]
    probes: list[Probe]
    companion: list[CompanionLine]
    boss: Boss | None
    report: Report = Report()
