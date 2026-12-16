"""Builds the sample lectures in samples/: original short lectures (slides drawn with Pillow,
narration spoken by the Windows built-in voice), so the pipeline can be tested end to end with
videos that have no rights issues, on several subjects. Windows only (System.Speech).

    python samples/make_sample.py                  # photosynthesis
    python samples/make_sample.py rocks space      # others by id; see LECTURES
"""
from __future__ import annotations

import subprocess
import sys
import tempfile
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
Slide = tuple[str, list[str], str]

PHOTOSYNTHESIS: list[Slide] = [
    ("Photosynthesis", ["How plants make food from light"],
     "Welcome. Today we look at photosynthesis, the process plants use to turn light into food. "
     "By the end you will know what goes in, what comes out, how it happens, and what limits it."),
    ("Inputs and outputs", ["In: carbon dioxide, water, light energy", "Out: glucose, oxygen"],
     "Photosynthesis takes in carbon dioxide, water and light energy. It gives out glucose and oxygen. "
     "Carbon dioxide enters the leaf through tiny pores called stomata. "
     "Water travels up from the roots through the xylem. "
     "Light is absorbed by chlorophyll, the green pigment inside chloroplasts. "
     "The products are glucose, which the plant uses for energy and growth, and oxygen, which is released into the air."),
    ("Key terms", ["Chlorophyll: green pigment that absorbs light", "Stomata: pores that let gases in and out",
                   "Chloroplast: organelle where photosynthesis happens", "Xylem: tubes that carry water up from roots"],
     "Let us fix some key terms. Chlorophyll is the green pigment that absorbs light. "
     "Stomata are the pores in the leaf that let gases in and out. "
     "A chloroplast is the organelle where photosynthesis happens. "
     "Xylem is the set of tubes that carry water up from the roots."),
    ("How it happens", ["1. Chlorophyll absorbs light", "2. Water is split, oxygen released",
                        "3. Energy stored in ATP and NADPH", "4. Calvin cycle fixes carbon dioxide",
                        "5. Sugar becomes glucose and starch"],
     "Now the steps, in order. First, chlorophyll absorbs light energy. "
     "Second, that energy is used to split water molecules, which releases oxygen. "
     "Third, the energy is stored in carrier molecules called ATP and NADPH. "
     "Fourth, in the Calvin cycle, the plant uses ATP and NADPH to fix carbon dioxide into sugar. "
     "Finally, the sugar is turned into glucose, and stored as starch or built into cellulose."),
    ("Limiting factors", ["More light: rate goes up", "More carbon dioxide: rate goes up",
                          "Above about 40 degrees C: rate goes down", "Too little water: stomata close, rate goes down"],
     "The rate of photosynthesis depends on limiting factors. "
     "More light increases the rate, until something else becomes limiting. "
     "More carbon dioxide also increases the rate. "
     "Warmer temperatures increase the rate up to an optimum, but above about forty degrees Celsius "
     "the enzymes are damaged and the rate decreases. "
     "A shortage of water makes the stomata close, which decreases the rate."),
    ("A short history", ["1640s: van Helmont's willow tree", "1771: Priestley, plants restore air",
                         "1779: Ingenhousz, only in light", "1950s: Calvin traces carbon"],
     "Some history. In the sixteen forties, Jan van Helmont grew a willow tree in a pot "
     "and found that the soil barely lost any weight. "
     "In seventeen seventy one, Joseph Priestley showed that a plant could restore air that a candle had used up. "
     "In seventeen seventy nine, Jan Ingenhousz showed that plants only do this in light. "
     "In the nineteen fifties, Melvin Calvin traced the path of carbon through the Calvin cycle."),
    ("Common mistakes", ["Mass comes from the air, not the soil", "Oxygen comes from water, not carbon dioxide",
                         "Plants respire day and night"],
     "Finally, three common mistakes. Many people think plants get their mass from the soil. "
     "Van Helmont's experiment showed this is wrong: most of a plant's mass comes from carbon dioxide in the air. "
     "Another mistake is that the oxygen plants release comes from carbon dioxide. "
     "In fact, the oxygen comes from splitting water. "
     "And plants do not only photosynthesise. They also respire, day and night, just like animals. "
     "That is photosynthesis. Thank you for listening."),
]

ROCKS: list[Slide] = [
    ("The rock cycle", ["How rocks form, change and wear away"],
     "Welcome. Today in geology we look at the rock cycle: how the three kinds of rock form, "
     "how they change into one another, and how to tell them apart."),
    ("Three kinds of rock", ["Igneous: granite, basalt, obsidian", "Sedimentary: sandstone, limestone, shale",
                             "Metamorphic: marble, slate, quartzite"],
     "Every rock belongs to one of three groups. Igneous rocks form when melted rock cools and hardens. "
     "Granite, basalt and obsidian are igneous rocks. "
     "Sedimentary rocks form from layers of sediment pressed together. Sandstone, limestone and shale are sedimentary rocks. "
     "Metamorphic rocks form when heat and pressure change an existing rock. "
     "Marble, slate and quartzite are metamorphic rocks."),
    ("Key terms", ["Magma: melted rock below the surface", "Lava: melted rock that reaches the surface",
                   "Sediment: small pieces of rock, sand and shell", "Erosion: water, wind and ice carrying rock away"],
     "Some key terms. Magma is melted rock below the surface. "
     "Lava is melted rock that reaches the surface, for example from a volcano. "
     "Sediment is small pieces of rock, sand and shell. "
     "Erosion is water, wind and ice carrying rock away."),
    ("Round the cycle", ["1. Magma cools into igneous rock", "2. Weathering breaks rock into pieces",
                         "3. Sediment settles in layers", "4. Layers are pressed into sedimentary rock",
                         "5. Heat and pressure make metamorphic rock"],
     "Now one trip round the rock cycle, in order. First, magma cools and hardens into igneous rock. "
     "Second, weathering breaks the rock at the surface into pieces, and erosion carries them away. "
     "Third, the sediment settles in layers, often at the bottom of a lake or the sea. "
     "Fourth, the layers are buried, pressed and cemented into sedimentary rock. "
     "Fifth, buried deeper, heat and pressure turn it into metamorphic rock. "
     "If that rock melts, it becomes magma, and the cycle starts again."),
    ("What changes a rock", ["Faster cooling: smaller crystals", "Slower cooling: larger crystals",
                             "More pressure: denser, layered rock", "More heat: rock melts into magma"],
     "Some causes and effects. When lava cools quickly at the surface, crystals have little time to grow, "
     "so faster cooling gives smaller crystals. That is why basalt has tiny crystals. "
     "When magma cools slowly underground, the crystals grow larger, which is why granite has big crystals. "
     "More pressure squeezes a rock, making it denser and often layered, like slate. "
     "And enough heat melts a rock completely, turning it back into magma."),
    ("Common mistakes", ["Rocks do change, over millions of years", "Metamorphic rock forms without melting",
                         "Fossils are found in sedimentary rock"],
     "Finally, three common mistakes. Many people think rocks never change. "
     "In fact every rock is slowly changing, over millions of years. "
     "Another mistake is that metamorphic rock forms by melting. It does not: "
     "the rock stays solid while heat and pressure change it. If it melts, it becomes magma instead. "
     "And people often look for fossils in granite. Fossils are almost always found in sedimentary rock, "
     "because the heat that forms igneous rock destroys them. That is the rock cycle. Thank you for listening."),
]

SPACE: list[Slide] = [
    ("Gravity and the solar system", ["Why the planets orbit the Sun"],
     "Welcome. Today in astronomy we look at gravity, the force that holds the solar system together, "
     "and at the planets that orbit the Sun."),
    ("The planets", ["Rocky planets: Mercury, Venus, Earth, Mars", "Gas giants: Jupiter, Saturn",
                     "Ice giants: Uranus, Neptune"],
     "In order from the Sun, the planets are Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune. "
     "They fall into three groups. Mercury, Venus, Earth and Mars are rocky planets, with solid surfaces. "
     "Jupiter and Saturn are gas giants, made mostly of hydrogen and helium. "
     "Uranus and Neptune are ice giants, with a lot of water, ammonia and methane ice."),
    ("What gravity depends on", ["More mass: stronger pull", "More distance: weaker pull",
                                 "Closer to the Sun: faster orbit", "Further from the Sun: longer year"],
     "Gravity is a pull between any two objects that have mass. The more mass an object has, the stronger its pull. "
     "That is why the Sun, with almost all the mass of the solar system, holds every planet in orbit. "
     "The further apart two objects are, the weaker the pull. "
     "Planets closer to the Sun move faster in their orbits. Planets further away move more slowly and travel further, "
     "so their year is longer. A year on Mercury lasts eighty eight days. A year on Neptune lasts about one hundred and sixty five Earth years."),
    ("Key terms", ["Orbit: the curved path of one body around another", "Mass: how much matter an object has",
                   "Weight: the pull of gravity on a mass", "Moon: a natural satellite of a planet"],
     "Some key terms. An orbit is the curved path of one body around another. "
     "Mass is how much matter an object has. Weight is the pull of gravity on that mass. "
     "A moon is a natural satellite of a planet."),
    ("Exploring space", ["1957: Sputnik 1, the first satellite", "1961: Yuri Gagarin, the first person in space",
                         "1969: Apollo 11 lands on the Moon", "1990: the Hubble telescope is launched",
                         "2021: the James Webb telescope is launched"],
     "Some history of space exploration. In nineteen fifty seven, Sputnik one became the first satellite to orbit the Earth. "
     "In nineteen sixty one, Yuri Gagarin became the first person in space. "
     "In nineteen sixty nine, Apollo eleven landed the first people on the Moon. "
     "In nineteen ninety, the Hubble space telescope was launched. "
     "And in twenty twenty one, the James Webb space telescope was launched."),
    ("Common mistakes", ["Astronauts float because they are falling", "Seasons come from Earth's tilt",
                         "On the Moon weight changes, mass does not"],
     "Finally, three common mistakes. Astronauts on the space station float, but not because there is no gravity there. "
     "Gravity at that height is still about nine tenths as strong as on the ground. "
     "They float because they are falling around the Earth, together with the station. "
     "Another mistake is that summer happens when the Earth is closest to the Sun. "
     "Seasons come from the tilt of Earth's axis. In fact the Earth is closest to the Sun in early January. "
     "And on the Moon your weight drops to about one sixth, but your mass stays the same. "
     "That is gravity and the solar system. Thank you for listening."),
]

PRINTING: list[Slide] = [
    ("The printing press", ["How print changed history"],
     "Welcome. Today in history we look at the printing press, one of the inventions that most changed "
     "the fifteenth century and the centuries after it, and at how it spread ideas, religion and revolution across Europe."),
    ("A timeline", ["About 1450: Gutenberg's press in Mainz", "1455: the Gutenberg Bible is finished",
                    "1476: William Caxton prints in England", "1517: Luther's theses spread in print",
                    "1605: the first printed newspaper"],
     "First, a timeline. In about fourteen fifty, Johannes Gutenberg was printing with movable metal type in Mainz, in Germany. "
     "By fourteen fifty five, the Gutenberg Bible was finished. "
     "In fourteen seventy six, William Caxton set up the first printing press in England. "
     "In fifteen seventeen, Martin Luther's ninety five theses were printed and spread across Germany within weeks. "
     "And in sixteen oh five, the first printed newspaper appeared, in Strasbourg."),
    ("How the press worked", ["1. Metal letters are set in a frame", "2. Ink is spread over the type",
                              "3. Damp paper is laid on top", "4. The screw press pushes paper onto the type",
                              "5. The printed sheet is hung up to dry"],
     "How did the press work? Here are the steps, in order. First, metal letters are set in a frame to make the page. "
     "Second, ink is spread over the type. Third, a sheet of damp paper is laid on top. "
     "Fourth, the screw press pushes the paper down onto the type. "
     "Fifth, the printed sheet is hung up to dry, and the next sheet goes on."),
    ("Causes and effects", ["More presses: cheaper books", "Cheaper books: more readers",
                            "Faster copying: ideas spread further", "More printing: fewer scribes needed"],
     "What did the press change? As more presses opened, books became cheaper. "
     "Cheaper books meant more people could own them and learn to read. "
     "Faster copying meant ideas spread further and faster than ever before. "
     "And as printing grew, fewer scribes were needed to copy books by hand."),
    ("Key terms", ["Movable type: single letters that can be rearranged", "Scribe: a person who copied books by hand",
                   "Pamphlet: a short, cheap printed booklet", "Literacy: the ability to read and write"],
     "Some key terms. Movable type means single letters that can be set and rearranged for each page. "
     "A scribe was a person who copied books by hand. A pamphlet is a short, cheap printed booklet. "
     "Literacy is the ability to read and write."),
    ("Was it a revolution?", ["Print helped the Reformation spread", "Print made texts more reliable",
                              "Print did not change every life at once"],
     "Historians argue about how much the press changed. Here are three claims, each with its reason. "
     "Print helped the Reformation spread, because Luther's pamphlets could be printed quickly and sold cheaply. "
     "Print made texts more reliable, because every copy of a printed page was the same, while scribes added new errors. "
     "But print did not change every life at once, because most people in Europe still could not read."),
    ("Common mistakes", ["Printing began in China, centuries earlier", "Movable type was first made by Bi Sheng",
                         "Gutenberg's big change was metal type and the press"],
     "Finally, some common mistakes. Gutenberg did not invent printing. "
     "Printing from carved wooden blocks began in China centuries earlier. "
     "Movable type was not first made in Europe either: in China, Bi Sheng made movable type from clay around ten forty. "
     "Gutenberg's big change was combining metal movable type with a press. "
     "That is the printing press. Thank you for listening."),
]

ACIDS: list[Slide] = [
    ("Acids and bases", ["Measuring with the pH scale"],
     "Welcome. Today in chemistry we look at acids and bases, how we measure them with the pH scale, "
     "and what happens in the reaction between them."),
    ("Key terms", ["Acid: a substance with a pH below 7", "Base: a substance with a pH above 7",
                   "Indicator: a dye that changes colour with pH", "Neutralisation: acid and base make salt and water"],
     "Some key terms. An acid is a substance with a pH below seven. A base is a substance with a pH above seven. "
     "An indicator is a dye that changes colour with pH. "
     "Neutralisation is the reaction of an acid with a base, which makes a salt and water."),
    ("Acidic, neutral or basic?", ["Acidic: lemon juice, vinegar, stomach acid", "Neutral: pure water, salt water",
                                   "Basic: soap, baking soda, bleach"],
     "Everyday substances fall into three groups. Lemon juice, vinegar and stomach acid are acidic. "
     "Pure water and salt water are neutral, with a pH of seven. "
     "Soap, baking soda and bleach are basic."),
    ("Changing the pH", ["Add acid: pH goes down", "Add base: pH goes up",
                         "Add water to an acid: pH rises towards 7", "Stronger acid: lower pH"],
     "How does the pH change? Adding acid to a solution makes the pH go down. "
     "Adding a base makes the pH go up. "
     "Adding water to an acid dilutes it, so its pH rises towards seven. "
     "And the stronger the acid, the lower its pH."),
    ("Testing with an indicator", ["1. Pour a small sample into a test tube", "2. Add a few drops of universal indicator",
                                   "3. Watch the colour change", "4. Match the colour to the pH chart",
                                   "5. Record the pH"],
     "Here is the experiment to test a substance, in order. First, pour a small sample into a test tube. "
     "Second, add a few drops of universal indicator. Third, watch the colour change. "
     "Fourth, match the colour to the pH chart. Fifth, record the pH."),
    ("Common mistakes", ["Not every acid is dangerous", "Bases can burn too",
                         "pH 7 means neutral, not pure"],
     "Finally, three common mistakes. Many people think every acid is dangerous. "
     "In fact we eat weak acids every day, like the citric acid in oranges. "
     "Another mistake is that only acids burn. Strong bases, like oven cleaner, can burn skin too. "
     "And a pH of seven means neutral, not pure: salt water is neutral too. "
     "That is acids and bases. Thank you for listening."),
]

# id -> (slide accent colour, slides)
LECTURES: dict[str, tuple[tuple[int, int, int], list[Slide]]] = {
    "photosynthesis": ((46, 125, 50), PHOTOSYNTHESIS),
    "rocks": ((140, 98, 57), ROCKS),
    "space": ((48, 63, 159), SPACE),
    "printing": ((123, 31, 52), PRINTING),
    "acids": ((0, 121, 107), ACIDS),
}

W, H = 1280, 720


def font(size: int) -> ImageFont.FreeTypeFont:
    for name in ("segoeui.ttf", "arial.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def slide_png(title: str, lines: list[str], n: int, total: int, accent: tuple[int, int, int], path: Path) -> None:
    img = Image.new("RGB", (W, H), (246, 244, 236))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 12], fill=accent)
    d.text((80, 70), title, font=font(64), fill=(27, 38, 30))
    y = 200
    for line in lines:
        for part in textwrap.wrap(line, 46):
            d.text((90, y), part, font=font(40), fill=(40, 52, 44))
            y += 58
        y += 14
    d.text((W - 160, H - 60), f"{n} / {total}", font=font(24), fill=(120, 120, 110))
    img.save(path)


def speak(text: str, wav: Path) -> None:
    ps = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = 0; "
        f"$s.SetOutputToWaveFile('{wav}'); $s.Speak([Console]::In.ReadToEnd()); $s.Dispose()"
    )
    subprocess.run(["powershell", "-NoProfile", "-Command", ps], input=text, text=True, check=True)


def build(lecture_id: str) -> Path:
    accent, slides = LECTURES[lecture_id]
    out = HERE / f"{lecture_id}.mp4"
    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp)
        parts = []
        for i, (title, lines, narration) in enumerate(slides, 1):
            png, wav, mp4 = t / f"s{i}.png", t / f"s{i}.wav", t / f"s{i}.mp4"
            slide_png(title, lines, i, len(slides), accent, png)
            speak(narration, wav)
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-loop", "1", "-i", str(png), "-i", str(wav),
                            "-af", "apad=pad_dur=1", "-c:v", "libx264", "-tune", "stillimage", "-pix_fmt", "yuv420p",
                            "-r", "10", "-c:a", "aac", "-b:a", "96k", "-shortest", str(mp4)], check=True)
            parts.append(mp4)
        # The concat filter re-encodes, so audio and video share one clock with no gaps.
        inputs = [a for p in parts for a in ("-i", str(p))]
        streams = "".join(f"[{i}:v][{i}:a]" for i in range(len(parts)))
        subprocess.run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex",
                        f"{streams}concat=n={len(parts)}:v=1:a=1[v][a]", "-map", "[v]", "-map", "[a]",
                        "-c:v", "libx264", "-tune", "stillimage", "-pix_fmt", "yuv420p", "-r", "10",
                        "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", str(out)], check=True)
    return out


def main() -> int:
    if sys.platform != "win32":
        print("needs the Windows built-in voice (System.Speech)", file=sys.stderr)
        return 2
    ids = sys.argv[1:] or ["photosynthesis"]
    unknown = [i for i in ids if i not in LECTURES]
    if unknown:
        print(f"unknown lecture: {', '.join(unknown)}; choose from {', '.join(LECTURES)}", file=sys.stderr)
        return 2
    for lecture_id in ids:
        print(build(lecture_id))
    return 0


if __name__ == "__main__":
    sys.exit(main())
