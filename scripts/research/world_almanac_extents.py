#!/usr/bin/env python3
"""
The World Almanac's two sets of state extents, compared: the older "extreme" figures (1891 to
1977) and the "approx. mean" figures that replaced them in 1978, plus the 2025 edition's revisions.

Usage:
    python3 scripts/research/world_almanac_extents.py > out.md

All values transcribed by hand from page images. Standard library only, no network. See
docs/world-almanac.md and docs/wikipedia.md for context.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from netstate_almanac import WORLD_ALMANAC_1996  # noqa: E402  (same figures as 1978)

# "State and Territorial Statistics", The World Almanac 1891, p. 248 (archive.org item
# worldalmanac1891newy). Columns "Extreme Breadth, Miles" then "Extreme Length, Miles"; from 1894
# a footnote says "Breadth is from east to west. Length is from north to south." So each pair is
# (east-west, north-south). The Dakotas and Oklahoma Territory are "..."; Hawaii isn't listed.
# Also listed: District of Columbia 9 x 10, Indian Territory 310 x 230.
WORLD_ALMANAC_1891 = {"AL": (200, 330), "AK": (800, 1100), "AZ": (335, 390), "AR": (275, 240), "CA": (375, 770), "CO": (390, 270), "CT": (90, 75), "DE": (35, 110), "FL": (400, 460), "GA": (250, 315), "HI": None, "ID": (305, 490), "IL": (205, 380), "IN": (160, 265), "IA": (300, 210), "KS": (400, 200), "KY": (350, 175), "LA": (280, 275), "ME": (205, 235), "MD": (200, 120), "MA": (190, 110), "MI": (310, 400), "MN": (350, 400), "MS": (180, 340), "MO": (300, 280), "MT": (580, 315), "NE": (415, 205), "NV": (315, 485), "NH": (90, 185), "NJ": (70, 160), "NM": (350, 390), "NY": (320, 310), "NC": (520, 200), "ND": None, "OH": (230, 205), "OK": None, "OR": (375, 290), "PA": (300, 180), "RI": (35, 50), "SC": (235, 215), "SD": None, "TN": (430, 120), "TX": (760, 620), "UT": (275, 345), "VT": (90, 155), "VA": (425, 205), "WA": (340, 230), "WV": (200, 225), "WI": (290, 300), "WY": (365, 275)}

# "Extent in Miles, Long / Wide" (no "approx. mean"), The World Almanac and Book of Facts 1977,
# p. 456 (archive.org item worldalmanacbook0000vari_n0x8, lending only; from a screenshot). Hawaii
# and DC are "...". Alaska's footnote (a): "Aleutian Islands and Alexander Archipelago are not
# considered in these lengths."
WORLD_ALMANAC_1977 = {"AL": (330, 200), "AK": (900, 800), "AZ": (390, 335), "AR": (275, 240), "CA": (770, 375), "CO": (390, 270), "CT": (90, 75), "DE": (110, 35), "FL": (460, 400), "GA": (315, 250), "HI": None, "ID": (490, 305), "IL": (380, 205), "IN": (265, 160), "IA": (300, 210), "KS": (400, 200), "KY": (350, 175), "LA": (280, 275), "ME": (235, 205), "MD": (200, 120), "MA": (190, 110), "MI": (400, 310), "MN": (400, 350), "MS": (340, 180), "MO": (300, 280), "MT": (580, 315), "NE": (415, 205), "NV": (485, 315), "NH": (185, 90), "NJ": (160, 70), "NM": (390, 350), "NY": (320, 310), "NC": (520, 200), "ND": (360, 210), "OH": (230, 205), "OK": (585, 210), "OR": (375, 290), "PA": (300, 180), "RI": (50, 35), "SC": (285, 215), "SD": (380, 245), "TN": (430, 120), "TX": (760, 620), "UT": (345, 275), "VT": (155, 90), "VA": (425, 205), "WA": (340, 230), "WV": (225, 200), "WI": (300, 290), "WY": (365, 275)}

# "Extent (mi), Length / Width (approx. mean)", The World Almanac and Book of Facts 2025, p. 446
# (paperback, from a photo). Hawaii and DC are "NA". Alaska's footnote (2): "Does not include
# Aleutian Islands or Alexander Archipelago." Same as 1978-2005 except DE, FL, ID, SD and TN.
WORLD_ALMANAC_2025 = {**WORLD_ALMANAC_1996, "DE": (96, 30), "FL": (447, 361), "ID": (479, 305), "SD": (370, 210), "TN": (491, 115)}


def fmt(pair: tuple[int, int] | None) -> str:
    return "…" if pair is None else f"{pair[0]:,} × {pair[1]:,}"


def main() -> None:
    print("| State | 1891, E–W × N–S (mi) | 1977, long × wide (mi) | 1977 = 1891 | 1978–2005, long × wide (mi) | 1978 = 1977 | 2025, length × width (mi) |")
    print("| --- | --- | --- | --- | --- | --- | --- |")
    same_old = changed_old = same_new = changed_2025 = 0
    for code in sorted(WORLD_ALMANAC_1977):
        a, b, c = WORLD_ALMANAC_1891[code], WORLD_ALMANAC_1977[code], WORLD_ALMANAC_1996[code]
        if a and b:
            # 1977 orders each pair longer first, whatever the direction.
            old = "yes" if tuple(sorted(a, reverse=True)) == b else "**no**"
            same_old += old == "yes"
            changed_old += old != "yes"
        else:
            old = "—"
        new = ("yes" if b == c else "no") if b and c else "—"
        same_new += new == "yes"
        d = WORLD_ALMANAC_2025[code]
        # Bold where 2025 differs from 1978-2005.
        late = fmt(d) if d == c else f"**{fmt(d)}**"
        changed_2025 += d != c
        print(f"| {code} | {fmt(a)} | {fmt(b)} | {old} | {fmt(c)} | {new} | {late} |")
    print()
    print(f"1977 same as 1891 (longer figure first): {same_old}; different: {changed_old}.")
    print(f"1978 same as 1977: {same_new}. 2025 different from 1978–2005 (bold): {changed_2025}.")


if __name__ == "__main__":
    main()
