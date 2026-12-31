"""
Makes public/fonts/CoilaNumbers.woff2: Squada One's numbers with a 1 that has a flag, so it isn't read as an I (nor as a 7).
Squada One is under the SIL Open Font License (public/fonts/SquadaOne-OFL.txt), which asks a changed copy to go by another name.

    pip install fonttools brotli && python3 scripts/number-font.py
"""
from pathlib import Path
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

FONTS = Path(__file__).resolve().parent.parent / "public" / "fonts"
# The 1, clockwise from the top right, and how much room it takes.
ONE, WIDTH = [(264, 647), (264, 0), (134, 0), (134, 478), (36, 432), (36, 556), (166, 647)], 322

font = TTFont(FONTS / "SquadaOne-Regular.ttf")
options = Options(layout_features=[], name_IDs=[0, 13, 14], notdef_outline=True, hinting=False)
sub = Subsetter(options)
sub.populate(text="0123456789")
sub.subset(font)

pen = TTGlyphPen(None)
pen.moveTo(ONE[0])
for point in ONE[1:]:
    pen.lineTo(point)
pen.closePath()
one = font.getBestCmap()[ord("1")]
font["glyf"][one] = pen.glyph()
font["glyf"][one].recalcBounds(font["glyf"])
font["hmtx"][one] = (WIDTH, 36)

for i, words in {1: "Coila Numbers", 2: "Regular", 3: "Coila Numbers 1", 4: "Coila Numbers", 6: "CoilaNumbers"}.items():
    font["name"].setName(words, i, 3, 1, 0x409)
font.flavor = "woff2"
font.save(FONTS / "CoilaNumbers.woff2")
