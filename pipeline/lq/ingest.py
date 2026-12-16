"""ffmpeg: duration, 16 kHz mono audio, and keyframes at scene changes (slide changes)."""
from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path


class IngestError(RuntimeError):
    pass


def _tool(name: str) -> str:
    path = shutil.which(name)
    if not path:
        raise IngestError(f"{name} not found on PATH; install ffmpeg (it ships ffprobe)")
    return path


def duration(video: Path) -> float:
    out = subprocess.run(
        [_tool("ffprobe"), "-v", "error", "-show_entries", "format=duration", "-of", "json", str(video)],
        capture_output=True, text=True, check=True,
    )
    return float(json.loads(out.stdout)["format"]["duration"])


def extract_audio(video: Path, wav: Path) -> Path:
    wav.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        # async=1 + first_pts=0 fills gaps in the audio track with silence, so the WAV's clock is
        # the video's clock and transcript times line up with what the player sees.
        [_tool("ffmpeg"), "-y", "-v", "error", "-i", str(video), "-vn", "-ac", "1", "-ar", "16000",
         "-af", "aresample=async=1:first_pts=0", str(wav)],
        check=True,
    )
    return wav


_PTS = re.compile(r"pts_time:([0-9.]+)")


def keyframes(video: Path, out_dir: Path, threshold: float = 0.02, min_gap: float = 3.0,
              width: int = 1280) -> list[tuple[float, Path]]:
    """The first frame plus frames where the picture changes, at least min_gap seconds apart.
    Slides that differ only in their text score about 0.03-0.08 on ffmpeg's scene measure, so
    the threshold is low; the gap bounds the frame count on busy video, and OCR merges repeats.
    Returns (time, png)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("k*.png"):
        old.unlink()
    vf = (f"select='eq(n\\,0)+gt(scene\\,{threshold})*gte(t-prev_selected_t\\,{min_gap})',"
          f"scale='min({width},iw)':-2,showinfo")
    proc = subprocess.run(
        [_tool("ffmpeg"), "-y", "-i", str(video), "-vf", vf, "-fps_mode", "vfr", str(out_dir / "k%04d.png")],
        capture_output=True, text=True,
    )
    if proc.returncode != 0:
        raise IngestError(f"ffmpeg keyframes failed: {proc.stderr[-800:]}")
    times = [float(m.group(1)) for line in proc.stderr.splitlines() if "showinfo" in line
             for m in [_PTS.search(line)] if m]
    frames = sorted(out_dir.glob("k*.png"))
    return list(zip(times, frames))
