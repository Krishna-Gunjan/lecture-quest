"""python -m lq build LECTURE.mp4 [--title ...]      turn a lecture into a game
python -m lq serve                                  the upload page with live progress
python -m lq check game/public/lectures/<id>        re-run the checks on a built game"""
from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # lecture-quest/
LECTURES = ROOT / "game" / "public" / "lectures"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="lq")
    sub = ap.add_subparsers(dest="cmd", required=True)

    b = sub.add_parser("build", help="lecture video -> playable game spec")
    b.add_argument("video", type=Path)
    b.add_argument("--title", help="lecture title (default: from the file name)")
    b.add_argument("--id", help="folder name under game/public/lectures")
    b.add_argument("--attribution", default="", help="credit line shown in the game (licence, author)")
    b.add_argument("--whisper", default="small", help="faster-whisper model: tiny, base, small, medium, large-v3")
    b.add_argument("--ollama-model", default="qwen3.5:9b")
    b.add_argument("--checker", default="ollama", choices=["ollama", "none"],
                   help="who checks the drafts: a second model (default), or nobody")
    b.add_argument("--check-model", default=None,
                   help="checker model; default qwen3.5:4b (LQ_CHECK_MODEL; use qwen3.5:9b when 7 GB of VRAM is free)")
    b.add_argument("--redo", choices=["ingest", "transcribe", "ocr", "chunk", "extract", "correct", "design"],
                   help="re-run from this stage instead of reusing saved work")

    s = sub.add_parser("serve", help="upload page with live progress")
    s.add_argument("--port", type=int, default=8790)

    c = sub.add_parser("check", help="re-run the checks on a built spec")
    c.add_argument("folder", type=Path)

    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    if args.cmd == "build":
        from .build import build, slug
        if not args.video.exists():
            print(f"no such file: {args.video}", file=sys.stderr)
            return 2
        title = args.title or args.video.stem.replace("_", " ").replace("-", " ").strip().title()
        lid = args.id or slug(title)
        out = LECTURES / lid
        spec = build(args.video, out, title=title, lecture_id=lid, attribution=args.attribution,
                     work=ROOT / "work" / lid,
                     whisper_model=args.whisper, ollama_model=args.ollama_model,
                     checker=args.checker, check_model=args.check_model,
                     redo_from=args.redo,
                     on_event=lambda st, msg, f: print(f"[{st:10}] {msg}", flush=True))
        r = spec.report
        print(f"\nDone: {out / 'spec.json'}\n  {len(spec.levels)} levels, {len(spec.probes)} side quests, "
              f"{len(spec.companion)} companion lines, boss {'yes' if spec.boss else 'no'}\n"
              f"  quotes found in the lecture: {r.evidence_matched}/{r.evidence_total}; "
              f"checked by {r.corrected_by or 'nobody (--checker none)'}: {r.corrections} fixed, {r.removed} removed")
        return 0
    if args.cmd == "serve":
        import uvicorn
        from .server import app
        uvicorn.run(app, host="127.0.0.1", port=args.port)
        return 0
    if args.cmd == "check":
        from .spec import GameSpec
        from .verify import check_spec
        spec = GameSpec.model_validate_json((args.folder / "spec.json").read_text(encoding="utf-8"))
        problems = check_spec(spec)
        print("\n".join(problems) if problems else f"OK: {len(spec.levels)} levels pass")
        return 1 if problems else 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
