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
    print("| State | Almanac capture | Almanac length × width (mi) | Credits the World Almanac | Geography page, 2003 (mi) | Same |")
    print("| --- | --- | --- | --- | --- | --- |")
    same = compared = credited = 0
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
        print(f"| {code} | {ts[:4]}-{ts[4:6]}-{ts[6:8]} | {a['length']} × {a['width'] or '—'} | {'yes' if a['credits'] else 'no'} | {' × '.join(map(str, g))} | {match} |")
    print(f"\n- Almanac pages crediting the World Almanac of the U.S.A.: {credited} of {len(caps)}")
    print(f"- Same two figures as the 2003 geography page: {same} of {compared}")


if __name__ == "__main__":
    main()
