"""The whole pipeline: video -> GameSpec. Each stage saves its output in <out>/work/, and a later
run reuses it unless asked to redo that stage, so a failed or tuned run does not repeat the
slow parts (transcription, the local model)."""
from __future__ import annotations

import json
import logging
import re
import shutil
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

from pydantic import TypeAdapter

from . import align, chunk, design, ingest, verify
from .spec import Chunk, Concept, GameSpec, Lecture, Report, Segment, Slide

log = logging.getLogger(__name__)
STAGES = ["ingest", "transcribe", "ocr", "chunk", "extract", "correct", "design"]
Event = Callable[[str, str, float], None]  # (stage, message, fraction 0-1)


def slug(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s[:48] or "lecture"


def _save(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if hasattr(data, "model_dump_json"):
        path.write_text(data.model_dump_json(indent=1), encoding="utf-8")
    else:
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1, default=lambda o: o.model_dump()),
                        encoding="utf-8")


def _load(path: Path, kind: Any) -> Any:
    return TypeAdapter(kind).validate_json(path.read_text(encoding="utf-8"))


def build(video: Path, out: Path, *, title: str, lecture_id: str, attribution: str = "", work: Path | None = None,
          whisper_model: str = "small", ollama_model: str = "qwen3.5:9b", checker: str = "ollama",
          check_model: str | None = None, redo_from: str | None = None,
          on_event: Event | None = None) -> GameSpec:
    """checker: "ollama" (the default) or "none"."""
    emit = on_event or (lambda stage, msg, frac: log.info("[%s] %s", stage, msg))
    work = work or out.parent.parent.parent.parent / "work" / lecture_id  # not inside the served folder
    work.mkdir(parents=True, exist_ok=True)
    redo = set(STAGES[STAGES.index(redo_from):]) if redo_from else set()
    report = Report()

    def stage(name: str, path: Path) -> bool:
        """True when this stage must run."""
        return name in redo or not path.exists()

    def timed(name: str, fn: Callable[[], Any]) -> Any:
        t = time.perf_counter()
        result = fn()
        report.stage_seconds[name] = round(time.perf_counter() - t, 1)
        return result

    # 1. ingest
    meta_p, wav, frames_dir = work / "meta.json", work / "audio.wav", work / "frames"
    if stage("ingest", meta_p):
        emit("ingest", "Reading the video", 0.0)

        def do_ingest() -> dict:
            dur = ingest.duration(video)
            ingest.extract_audio(video, wav)
            frames = ingest.keyframes(video, frames_dir, min_gap=max(3.0, dur / 400))
            return {"duration": dur, "frames": [[t, p.name] for t, p in frames]}

        _save(meta_p, timed("ingest", do_ingest))
    meta = json.loads(meta_p.read_text(encoding="utf-8"))
    duration = meta["duration"]
    frames = [(t, frames_dir / name) for t, name in meta["frames"]]
    emit("ingest", f"{duration / 60:.1f} min, {len(frames)} keyframes", 1.0)

    # 2. transcribe
    seg_p = work / "transcript.json"
    if stage("transcribe", seg_p):
        emit("transcribe", f"Transcribing with Whisper {whisper_model}", 0.0)
        from . import transcribe
        _save(seg_p, timed("transcribe", lambda: transcribe.transcribe(wav, whisper_model)))
    segments: list[Segment] = _load(seg_p, list[Segment])
    emit("transcribe", f"{len(segments)} segments", 1.0)

    # 3. ocr
    slide_p = work / "slides.json"
    if stage("ocr", slide_p):
        emit("ocr", "Reading slide text", 0.0)
        from . import ocr
        _save(slide_p, timed("ocr", lambda: ocr.read_slides(frames, duration)))
    slides: list[Slide] = _load(slide_p, list[Slide])
    emit("ocr", f"{len(slides)} slides with text", 1.0)

    # 4. chunk
    chunk_p = work / "chunks.json"
    if stage("chunk", chunk_p):
        # About five parts for a short talk, four-minute parts for a long one.
        target = max(75.0, min(240.0, duration / 5))
        _save(chunk_p, chunk.make_chunks(segments, slides, target=target, hard_max=target * 1.5))
    chunks: list[Chunk] = _load(chunk_p, list[Chunk])
    emit("chunk", f"{len(chunks)} parts", 1.0)
    spans = {c.index: (c.t0, c.t1) for c in chunks}
    index = align.Index(segments, slides, duration)

    # 5. extract (local model)
    draft_p = work / "concepts.draft.json"
    if stage("extract", draft_p):
        from . import extract
        emit("extract", f"Drafting concepts with {ollama_model}", 0.0)
        drafts = timed("extract", lambda: extract.extract(
            chunks, title, ollama_model,
            progress=lambda i, n: emit("extract", f"Part {min(i + 1, n)} of {n}", i / max(n, 1))))
        _save(draft_p, drafts)
    concepts: list[Concept] = _load(draft_p, list[Concept])
    report.concepts_extracted = len(concepts)
    m, t = align.attach_evidence(concepts, index, spans)
    emit("extract", f"{len(concepts)} concepts; {m} of {t} quotes found in the lecture", 1.0)

    # 6. check: a second, careful pass over every draft
    final_p = work / "concepts.final.json"
    corrections_p = out / "corrections.json"
    if checker != "none":
        if stage("correct", final_p):
            from . import correct
            model = check_model or correct.DEFAULT_LOCAL_MODEL
            check = correct.local_checker(title, model)
            label = f"{model} (local)"
            emit("correct", f"Checking every concept with {label}", 0.0)
            drafts_before = [c.model_copy(deep=True) for c in concepts]
            checked = timed("correct", lambda: correct.correct(
                concepts, chunks, check,
                progress=lambda i, n: emit("correct", f"Part {min(i + 1, n)} of {n}", i / max(n, 1))))
            align.attach_evidence(checked, index, spans)
            reverted = correct.keep_grounded(checked, drafts_before)
            if reverted:
                emit("correct", f"{reverted} fix{'es' if reverted != 1 else ''} reverted: their quotes were not in the lecture", 0.9)
            _save(corrections_p, [
                {"id": c.id, "name": c.name, "status": c.status, "changes": c.changes, "flags": c.flags}
                for c in checked])
            _save(final_p, checked)
            (work / "corrected_by.txt").write_text(label, encoding="utf-8")
        concepts = _load(final_p, list[Concept])
        report.corrected_by = (work / "corrected_by.txt").read_text(encoding="utf-8").strip()
        report.corrections = sum(c.status == "fixed" for c in concepts)
        report.removed = sum(c.status == "removed" for c in concepts)
        emit("correct", f"{report.corrections} fixed, {report.removed} removed", 1.0)
    else:
        emit("correct", "Check off: the drafts are unchecked", 1.0)
        corrections_p.unlink(missing_ok=True)  # a previous run's corrections no longer apply
        for c in concepts:
            if "unchecked" not in c.flags:
                c.flags.append("unchecked")

    report.evidence_matched, report.evidence_total = align.attach_evidence(concepts, index, spans)

    # 7. design + checks
    emit("design", "Building levels", 0.0)
    video_name = "video" + video.suffix.lower()
    lecture = Lecture(id=lecture_id, title=title, duration=round(duration, 2), video=video_name,
                      attribution=attribution)
    spec = design.build(concepts, lecture, report)
    problems = verify.check_spec(spec)
    if problems:
        raise RuntimeError("the built game failed its checks:\n- " + "\n- ".join(problems))
    _save(out / "spec.json", spec)
    target = out / video_name
    if not target.exists() or target.stat().st_size != video.stat().st_size:
        shutil.copy2(video, target)
    _write_index(out.parent)
    emit("design", f"{len(spec.levels)} levels, {len(spec.probes)} side quests, "
                   f"{len(spec.companion)} companion lines", 1.0)
    return spec


def _write_index(lectures_dir: Path) -> None:
    """lectures/index.json: every built lecture, for the game's menu."""
    items = []
    for p in sorted(lectures_dir.glob("*/spec.json")):
        s = GameSpec.model_validate_json(p.read_text(encoding="utf-8"))
        items.append({"id": p.parent.name, "title": s.lecture.title, "levels": len(s.levels),
                      "duration": s.lecture.duration})
    _save(lectures_dir / "index.json", items)
