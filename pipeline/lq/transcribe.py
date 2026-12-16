"""Speech to timestamped text with faster-whisper, on the GPU when it works, else the CPU."""
from __future__ import annotations

import gc
import logging
import wave
from pathlib import Path

import numpy as np

from .spec import Segment

log = logging.getLogger(__name__)


def load_wav(path: Path) -> np.ndarray:
    """The 16 kHz mono 16-bit WAV that ingest.py writes, as float32 in [-1, 1]. Decoding it here
    keeps PyAV out of the way (its newer releases broke faster-whisper's decoder call)."""
    with wave.open(str(path), "rb") as w:
        if w.getnchannels() != 1 or w.getframerate() != 16000 or w.getsampwidth() != 2:
            raise ValueError(f"{path} must be 16 kHz mono 16-bit; re-run the ingest stage")
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
    return pcm.astype(np.float32) / 32768.0


def _is_cuda_problem(e: Exception) -> bool:
    msg = str(e).lower()
    return any(k in msg for k in ("cuda", "cublas", "cudnn", "gpu", "device", "dll"))


def _run(audio: np.ndarray, model_name: str, device: str, compute_type: str, language: str | None) -> list[Segment]:
    from faster_whisper import WhisperModel

    model = WhisperModel(model_name, device=device, compute_type=compute_type)
    try:
        segments, info = model.transcribe(audio, language=language, vad_filter=True, beam_size=5)
        out = [Segment(t0=round(s.start, 2), t1=round(s.end, 2), text=s.text.strip()) for s in segments]
        log.info("transcribed %.0fs of %s audio on %s", info.duration, info.language, device)
        return [s for s in out if s.text]
    finally:
        del model  # frees VRAM before the LLM stages
        gc.collect()


def transcribe(wav: Path, model_name: str = "small", device: str = "auto", language: str | None = None) -> list[Segment]:
    """device: auto tries CUDA first. CUDA needs cuBLAS 12 and cuDNN 9 libraries; when they are
    missing the error can come at the first decode, so the whole run is retried on the CPU.
    Errors that are not about the GPU are raised, not hidden by the retry."""
    audio = load_wav(wav)
    if device in ("auto", "cuda"):
        try:
            return _run(audio, model_name, "cuda", "float16", language)
        except Exception as e:
            if device == "cuda" or not _is_cuda_problem(e):
                raise
            log.warning("GPU transcription unavailable (%s); using the CPU", str(e).splitlines()[0][:160])
    return _run(audio, model_name, "cpu", "int8", language)
