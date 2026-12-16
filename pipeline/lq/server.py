"""The demo's upload page: drop a lecture, watch each stage, then play. Local only (127.0.0.1),
one job at a time because the GPU is shared between Whisper and the local model."""
from __future__ import annotations

import asyncio
import json
import os
import threading
import time
import uuid
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import HTMLResponse, StreamingResponse

from .__main__ import LECTURES, ROOT
from .build import build, slug

ALLOWED = {".mp4", ".webm", ".mov", ".mkv", ".m4v"}
GAME_URL = os.environ.get("LQ_GAME_URL", "http://localhost:5173/")
UPLOADS = ROOT / "uploads"

app = FastAPI(title="Lecture Quest")
jobs: dict[str, dict] = {}
gpu = threading.Lock()


def _run(job_id: str, video: Path, title: str, attribution: str, check: bool) -> None:
    job = jobs[job_id]

    def on_event(stage: str, msg: str, frac: float) -> None:
        job["events"].append({"stage": stage, "msg": msg, "frac": round(frac, 3), "t": time.time()})

    job["events"].append({"stage": "queue", "msg": "Waiting for the GPU", "frac": 0, "t": time.time()})
    with gpu:
        try:
            lid = job["lecture_id"]
            spec = build(video, LECTURES / lid, title=title, lecture_id=lid, attribution=attribution,
                         work=ROOT / "work" / lid,
                         checker="ollama" if check else "none", on_event=on_event)
            job["result"] = {"play": f"{GAME_URL}?lecture={lid}", "review": f"{GAME_URL}review.html?lecture={lid}",
                             "levels": len(spec.levels), "report": spec.report.model_dump()}
            job["status"] = "done"
        except Exception as e:  # shown on the page; the full trace is in the server log
            job["status"] = "error"
            job["error"] = f"{type(e).__name__}: {e}"
            raise


@app.post("/api/jobs")
async def create_job(file: UploadFile = File(...), title: str = Form(""), attribution: str = Form(""),
                     check: bool = Form(True)) -> dict:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED:
        raise HTTPException(400, f"use a video file ({', '.join(sorted(ALLOWED))})")
    title = title.strip() or Path(file.filename or "lecture").stem.replace("_", " ").title()
    job_id = uuid.uuid4().hex[:10]
    folder = UPLOADS / job_id
    folder.mkdir(parents=True, exist_ok=True)
    video = folder / f"upload{suffix}"
    with video.open("wb") as f:
        while chunk := await file.read(1 << 20):
            f.write(chunk)
    jobs[job_id] = {"status": "running", "events": [], "lecture_id": f"{slug(title)}-{job_id[:4]}",
                    "title": title}
    threading.Thread(target=_run, args=(job_id, video, title, attribution, check), daemon=True).start()
    return {"job": job_id}


@app.get("/api/jobs/{job_id}/events")
async def events(job_id: str) -> StreamingResponse:
    if job_id not in jobs:
        raise HTTPException(404, "no such job")

    async def stream():
        sent = 0
        while True:
            job = jobs[job_id]
            while sent < len(job["events"]):
                yield f"data: {json.dumps(job['events'][sent])}\n\n"
                sent += 1
            if job["status"] != "running":
                final = {"status": job["status"], "result": job.get("result"), "error": job.get("error")}
                yield f"event: end\ndata: {json.dumps(final)}\n\n"
                return
            await asyncio.sleep(0.5)

    return StreamingResponse(stream(), media_type="text/event-stream")


@app.get("/api/lectures")
def lectures() -> list:
    p = LECTURES / "index.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else []


@app.get("/", response_class=HTMLResponse)
def page() -> str:
    return (Path(__file__).parent / "upload.html").read_text(encoding="utf-8").replace("@GAME_URL@", GAME_URL)
