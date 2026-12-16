# Lecture Quest

A lecture video in, a 2D game out, where the rules of each level carry an idea from the lecture
and every fact links back to the moment it was said.

**Play it in your browser:** https://krishna-gunjan.github.io/lecture-quest/

**Try it on five subjects:** `photosynthesis` (a garden), `rocks` (a mine), `space` (a space station),
`acids` (a lab) and `printing` (an old library) are built in: pick one on the menu, or open `?lecture=<id>`.

- **Escape rooms (the default):** the lecture becomes a run of rooms set in a place that fits
  the topic, picked from the lecture's own words: a garden (plants, photosynthesis), a mine (rocks,
  minerals), a laboratory (chemistry, cells), a space station (planets, gravity), an old library
  (history, literature), or a classroom when nothing matches. `?world=mine` in the address
  overrides it. Walk with the arrow keys, WASD or by clicking; press E or Space to use what is in
  reach.
  - Each room holds about two ideas. Each idea is a piece of furniture named for the setting (seed
    trays, a mine cart, a lab bench…) that opens that idea's game; solving them all opens the door.
  - The TV on the wall replays the lecture moment behind each puzzle in the room.
  - Objects from the topic stand around: a sun lamp when the lecture talks about light, a water
    barrel for water, an atom for carbon dioxide, crystals for minerals, and so on.
  - A note on the floor appears beside an idea you found hard: it is the side quest.
  - Pip speaks up as you enter a new room.
  - The last room's way out is held by the Muddle (the boss); the chalk dash machine stands there
    too. Beat the Muddle and walk out to escape.
  - `?mode=map` (or "Map view") gives the classic map of stops instead; "Room view" goes back.
- **Core levels:** each concept becomes a level whose game fits its shape. Every kind of idea has
  two games that test it differently. Stops 1, 3, 5… open with the second game and 2, 4, 6… with
  the first, and any level can be switched to its other game.

  | Idea | First game | Second game |
  |---|---|---|
  | Ordered steps | Bridge: lay the planks in order, then test | Train: couple the next car, judged at each pick |
  | Dates | River: set the stones in time order | Train, with each car's date shown once coupled |
  | Categories | Gates: route each falling note through its gate | Bubbles: pop every bubble of the named group |
  | Causes and effects | Machine: wire levers to gauges, raise or lower | Gauges: pull one lever, call which way the needle swings |
  | Terms | Doors: open each door with its meaning | Memory: turn cards to find term and meaning |
  | Claims | Debate: back each claim with its reason | Memory, with claims and reasons |

- **Chalk dash (bonus):** true or false on up to ten statements the game file already judges (Pip's lines and the side quests' options), once a stop is cleared.
- **Side quests:** when you struggle with an idea, a "memory shard" appears beside it. It asks one question aimed at the likely misunderstanding. A wrong answer explains why and replays the exact lecture moment.
- **Companion encounters:** Pip, the companion, sometimes says something about the lecture, and sometimes it's a common mistake. Catching the mistake teaches Pip and earns a hint.
- **Boss:** at the end, the Muddle attacks with the lecture's misconceptions. You counter each one with what the lecture says.

The whole pipeline runs on your machine; nothing is sent anywhere:

```
video ─ ffmpeg ─┬─ audio ─ faster-whisper ─ timestamped transcript ─┐
                └─ keyframes at slide changes ─ RapidOCR ─ slides ──┴─ chunks
chunks ─ Ollama (qwen3.5:9b) drafts concepts, with verbatim quotes
       ─ every quote located in the transcript or slides ─ timestamps (never from a model)
       ─ a second pass (qwen3.5:4b by default) checks each concept against its excerpt and
         fixes or removes it; a fix that loses its lecture quote is reverted
       ─ deterministic design + checks ─ game/public/lectures/<id>/spec.json ─ Phaser 4 game
```

## The cast

You play one of six students (Sam, Juno, Kit, Mira, Theo, Ada), and Pip can take one of five shapes (robot, owl, chalk wisp, firefly, seedling). Choose with "Change look" in the room, on the map or on the menu; the choice is kept for every lecture. The characters are painted in code (`src/cast/paint.ts`) onto canvases at the screen's real pixel density, in two sizes (`src/cast/bake.ts`): students walk in four directions with an 8-frame cycle, breathe and blink when still, kick up chalk dust on each step and cheer at the way out; Pip hovers, blinks, talks in its dialog and follows the student on a spring. A new look is a new entry in `src/cast/looks.ts`.

## Setup

You need:

- Python 3.12, Node 22 or newer (`node --version`), and ffmpeg on the PATH (`ffmpeg -version`)
- Chrome or Edge, only for the browser checks
  (or set `PAGE_SHOT_BROWSER` to a browser's path)
- [Ollama](https://ollama.com) with `ollama pull qwen3.5:9b` and `ollama pull qwen3.5:4b`, only to
  build a game from a new lecture. The five included games play without it.

```bash
git clone https://github.com/Krishna-Gunjan/lecture-quest.git
cd lecture-quest

# Python pipeline (one time)
python -m venv .venv
.venv/Scripts/python -m pip install -r pipeline/requirements.txt    # macOS/Linux: .venv/bin/python

# game (one time)
cd game
npm ci
npx playwright install chromium    # macOS/Linux only, for the browser checks; Windows uses the installed Chrome or Edge
cd ..
```

On macOS and Linux, write `.venv/bin/python` wherever this README says `.venv/Scripts/python`.

## Play the included lecture

```bash
cd game && npm run dev    # open http://localhost:5173/?lecture=photosynthesis
                          # teacher review: http://localhost:5173/review.html?lecture=photosynthesis
```

## Build a game from your own lecture

Start Ollama first (the pipeline never starts or stops it). The first run also downloads the
faster-whisper and RapidOCR models.

```bash
cd pipeline
../.venv/Scripts/python -m lq build path/to/lecture.mp4 --title "My lecture" --attribution "Source, licence"
#   --checker none   skip the second check (the game is marked as a draft)
#   --redo correct   re-run from a stage; earlier stages are reused from work/<id>/
cd ../game && npm run dev    # http://localhost:5173/?lecture=<id>

# or the upload page with live progress (for a demo)
cd ../pipeline && ../.venv/Scripts/python -m lq serve      # http://127.0.0.1:8790/
```

`samples/make_sample.py [id ...]` builds the sample lectures in `samples/` (photosynthesis, rocks,
space, printing, acids): original 3 to 4-minute lectures with slides and narration from the Windows
built-in voice, so everything can be tried without third-party video.

## Checks

```bash
cd pipeline && ../.venv/Scripts/python -m pytest -q tests   # pipeline stages; every model mocked
cd game && npm test                                         # rules, mastery, loader, every built lecture
cd game && npx tsc --noEmit
cd game && npm run build                                    # production build in game/dist
cd game && npm run rooms                                    # with npm run dev running: walks and clicks through every escape room, solves them, beats the boss and escapes, at 2x pixel density
cd game && npm run screens                                  # with npm run dev running: every screen at 2x pixel density, plus a real mouse drag, saved as lq-hd-*.png
cd game && npm run cast                                     # with npm run dev running: the look picker by keys and click, every student walking each way, every Pip in its dialog, saved as lq-cast-*.png
cd game && npm run playthrough -- photosynthesis               # with npm run dev running: wins every level in both its games, plus doors, debate and memory on a test level, Pip, a side quest, the boss and the chalk dash, in headless Chrome
```

The browser checks take `<lecture> <base url> <screenshot folder>` as optional arguments
(defaults: `photosynthesis`, `http://localhost:5173/`, `test-results`).

`?debug=1` in the game's address puts a driver on `window.game` (`enter(level, game?)`, `solve`,
`games`, `wins`, `openProbe`, `openBoss`, `openPip`, `openDash`, `playDash`, `room`, `roomState`,
`goRoom`, `useDoor`, `bossWin`), which the browser
checks use to prove every level can be won in each of its games.

## Notes

- The game is laid out on a 1280 x 720 board but drawn at the screen's real resolution (screen
  size times pixel density, up to 3x): the canvas is that large, every camera zooms to fit and
  text is rendered at the same density, so nothing is drawn small and stretched. The density is
  read when the page loads; after moving the window to a different screen, reload.

- Transcription runs on the CPU unless CUDA 12's cuBLAS and cuDNN 9 libraries are installed
  (faster-whisper then uses the GPU by itself).
- Ollama is reached at `OLLAMA_HOST` (or localhost:11434). The pipeline never starts or stops it.
- The check uses `qwen3.5:4b` by default: about 30 s a concept (6 minutes for a 4-minute lecture).
  With Windows and open apps holding about 4 GB of an 8 GB GPU, the 9B model half runs on the CPU
  at about 5 tokens a second. Close GPU-heavy apps and pass `--check-model qwen3.5:9b` for a
  stronger check. The local checker fixes facts, quotes and misconceptions but keeps each level's
  type and shape; when speech and slides disagree on a term, the slide wins.
- Use only lectures whose licence allows it, and credit them with `--attribution`
  (see `samples/ATTRIBUTION.md`).
