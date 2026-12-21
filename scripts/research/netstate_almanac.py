#!/usr/bin/env python3
"""
NETSTATE's state almanac pages (1999–2001), which predate its geography pages, compared with the
geography pages' dimensions. The almanac pages credit "The World Almanac of the U.S.A." (Allan
Carpenter and Carl Provorse, World Almanac Books, 1996) for some of their data.

Usage:
    python3 scripts/research/netstate_almanac.py > out.md

Uses each state's earliest Wayback capture of states/alma/<code>_alma.htm, and the geography page
nearest 2003-02-01 (as scripts/research/sfmontyo_2003.py does). Responses are cached in
.cache/research/ (gitignored). Standard library only. See docs/wikipedia.md for context.
"""

from __future__ import annotations

import json
import re
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import netstate_compare as nc  # noqa: E402

# "Extent in miles, Long / Wide (approx. mean)" from "States: Settled, Capitals, Entry Into Union,
# Area, Rank" in The World Almanac and Book of Facts 1996 (archive.org item worldalmanacbo1996fami),
# transcribed by hand. Hawaii and DC are "...". Alaska's footnote: "Aleutian Islands and Alexander
# Archipelago are not considered in these lengths." The 1978 edition (archive.org item worldalmanacboo00newy, p. 456)
# has identical extents for all 49 states; only its areas differ.
WORLD_ALMANAC_1996 = {
    "AL": (330, 190), "AK": (1480, 810), "AZ": (400, 310), "AR": (260, 240), "CA": (770, 250),
    "CO": (380, 280), "CT": (110, 70), "DE": (100, 30), "FL": (500, 160), "GA": (300, 230),
    "HI": None, "ID": (570, 300), "IL": (390, 210), "IN": (270, 140), "IA": (310, 200),
    "KS": (400, 210), "KY": (380, 140), "LA": (380, 130), "ME": (320, 190), "MD": (250, 90),
    "MA": (190, 50), "MI": (490, 240), "MN": (400, 250), "MS": (340, 170), "MO": (300, 240),
    "MT": (630, 280), "NE": (430, 210), "NV": (490, 320), "NH": (190, 70), "NJ": (150, 70),
    "NM": (370, 343), "NY": (330, 283), "NC": (500, 150), "ND": (340, 211), "OH": (220, 220),
    "OK": (400, 220), "OR": (360, 261), "PA": (283, 160), "RI": (40, 30), "SC": (260, 200),
    "SD": (380, 210), "TN": (440, 120), "TX": (790, 660), "UT": (350, 270), "VT": (160, 80),
    "VA": (430, 200), "WA": (360, 240), "WV": (240, 130), "WI": (310, 260), "WY": (360, 280),
}

CDX = ("https://web.archive.org/cdx/search/cdx?url=netstate.com/states/alma/&matchType=prefix"
       "&filter=original:.*_alma.htm&filter=statuscode:200&collapse=urlkey&output=json&fl=timestamp,original")


def earliest_captures() -> dict[str, str]:
    path = nc.CACHE / "netstate" / "alma_cdx.json"
    if not path.exists():
        time.sleep(1)
        with urllib.request.urlopen(urllib.request.Request(CDX, headers=nc.UA), timeout=120) as r:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(r.read())
    rows = json.loads(path.read_text())[1:]
    out: dict[str, str] = {}
    for ts, url in rows:
        if m := re.search(r"/(\w\w)_alma\.htm", url):
            out.setdefault(m[1].upper(), ts)
    return out


def almanac(code: str, ts: str) -> dict:
    t = nc.plain(nc.fetch(f"https://web.archive.org/web/{ts}id_/http://www.netstate.com/states/alma/{code.lower()}_alma.htm",
                          f"netstate/{code.lower()}_alma_early.html", 2.0))
    # Hawaii gives a length only.
    m = re.search(r"Length\s+(?:about\s+)?([\d,]+)\s*miles(?:\s+Width\s+(?:about\s+)?([\d,]+)\s*miles)?", t)
    return {
        "length": int(m[1].replace(",", "")) if m else None,
        "width": int(m[2].replace(",", "")) if m and m[2] else None,
        "credits": "World Almanac" in t,
    }


def main() -> None:
    caps = earliest_captures()
    print("| State | Almanac capture | Almanac length × width (mi) | Credits the World Almanac | Geography page, 2003 (mi) | Same | World Almanac 1996, long × wide (mi) | Same as the almanac page |")
    print("| --- | --- | --- | --- | --- | --- | --- | --- |")
    same = compared = credited = wa_same = wa_compared = 0
    for code, _ in nc.STATES:
        ts = caps.get(code)
        geo = nc.netstate(code, "20030201")
        # long/wide where the page has them; otherwise its north–south and east–west figures.
        pair = (geo.get("long"), geo.get("wide")) if "long" in geo else (geo.get("ns"), geo.get("ew"))
        g = sorted([v for v in pair if v], reverse=True)
        if not ts:
            print(f"| {code} | none | | | {' × '.join(map(str, g))} | |")
            continue
        a = almanac(code, ts)
        credited += a["credits"]
        dims = [v for v in (a["length"], a["width"]) if v]
        match = ""
        if dims and g:
            compared += 1
            match = "yes" if sorted(dims, reverse=True) == g else "no"
            same += match == "yes"
        wa = WORLD_ALMANAC_1996.get(code)
        wa_match = ""
        if wa and dims:
            wa_compared += 1
            wa_match = "yes" if sorted(dims, reverse=True) == sorted(wa, reverse=True) else "no"
            wa_same += wa_match == "yes"
        wa_text = f"{wa[0]} × {wa[1]}" if wa else "…"
        print(f"| {code} | {ts[:4]}-{ts[4:6]}-{ts[6:8]} | {a['length']} × {a['width'] or '—'} | {'yes' if a['credits'] else 'no'} | {' × '.join(map(str, g))} | {match} | {wa_text} | {wa_match} |")
    print(f"\n- Almanac pages crediting the World Almanac of the U.S.A.: {credited} of {len(caps)}")
    print(f"- Same two figures as the 2003 geography page: {same} of {compared}")
    print(f"- Same figures as The World Almanac and Book of Facts 1996: {wa_same} of {wa_compared}")


if __name__ == "__main__":
    main()
