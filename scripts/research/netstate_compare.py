#!/usr/bin/env python3
"""
Compare NETSTATE's state dimensions (via Wayback Machine captures) with measured extents, the
current Wikipedia infobox values (stored and rendered), and several "length × width" methods.

Usage:
    python3 scripts/research/netstate_compare.py [--no-wiki] [--detail] > out.md

--detail runs the length/width method experiment on the 1:500k boundaries instead of the simplified
outlines. It's much slower in pure Python (minutes rather than seconds).

Downloads are cached in .cache/research/ (gitignored), so re-runs are offline and fast.
Measurements use the repo's committed boundary files in public/data/. Standard library only.
See docs/wikipedia.md for context and conclusions.
"""

from __future__ import annotations

import html
import json
import math
import re
import statistics as st
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache" / "research"
UA = {"User-Agent": "square-states-research/0.1 (automated research script, run via Claude Code; state dimension comparison; low volume)"}
R_MI = 3958.76  # mean Earth radius, miles
MI_PER_DEG_LAT = 69.05
MI_PER_DEG_LON_EQ = 69.17
STATES = [
    ("AL", "Alabama"), ("AK", "Alaska"), ("AZ", "Arizona"), ("AR", "Arkansas"), ("CA", "California"),
    ("CO", "Colorado"), ("CT", "Connecticut"), ("DE", "Delaware"), ("FL", "Florida"),
    ("GA", "Georgia (U.S. state)"), ("HI", "Hawaii"), ("ID", "Idaho"), ("IL", "Illinois"),
    ("IN", "Indiana"), ("IA", "Iowa"), ("KS", "Kansas"), ("KY", "Kentucky"), ("LA", "Louisiana"),
    ("ME", "Maine"), ("MD", "Maryland"), ("MA", "Massachusetts"), ("MI", "Michigan"),
    ("MN", "Minnesota"), ("MS", "Mississippi"), ("MO", "Missouri"), ("MT", "Montana"),
    ("NE", "Nebraska"), ("NV", "Nevada"), ("NH", "New Hampshire"), ("NJ", "New Jersey"),
    ("NM", "New Mexico"), ("NY", "New York (state)"), ("NC", "North Carolina"),
    ("ND", "North Dakota"), ("OH", "Ohio"), ("OK", "Oklahoma"), ("OR", "Oregon"),
    ("PA", "Pennsylvania"), ("RI", "Rhode Island"), ("SC", "South Carolina"),
    ("SD", "South Dakota"), ("TN", "Tennessee"), ("TX", "Texas"), ("UT", "Utah"), ("VT", "Vermont"),
    ("VA", "Virginia"), ("WA", "Washington (state)"), ("WV", "West Virginia"), ("WI", "Wisconsin"),
    ("WY", "Wyoming"),
]


# ---------------------------------------------------------------------------------------------
# Fetching (cached, polite)

def fetch(url: str, cache_name: str, delay: float = 1.0) -> str:
    path = CACHE / cache_name
    if path.exists():
        return path.read_text(encoding="utf-8", errors="replace")
    for attempt in range(5):
        time.sleep(delay)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                text = r.read().decode("utf-8", errors="replace")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8")
            return text
        except urllib.error.HTTPError as e:
            if e.code in (429, 503):
                time.sleep(10 * (attempt + 1))
                continue
            raise
        except urllib.error.URLError:
            # archive.org refuses connections for a while after many requests; back off.
            time.sleep(30 * (attempt + 1))
    raise RuntimeError(f"Giving up on {url}")


def plain(text: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", text)))


# ---------------------------------------------------------------------------------------------
# Boundary data: decode the committed TopoJSON (no dependencies)

def load_states(path: Path) -> dict[str, list[list[tuple[float, float]]]]:
    """USPS code → list of rings (exterior and holes) as (lon, lat), longitudes unwrapped."""
    topo = json.loads(path.read_text())
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)

    def ring(indices):
        out = []
        for i in indices:
            pts = arcs[i] if i >= 0 else arcs[~i][::-1]
            out.extend(pts if not out else pts[1:])
        return out

    states = {}
    for g in topo["objects"]["states"]["geometries"]:
        polys = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
        rings = [ring(r) for p in polys for r in p]
        lons = [p[0] for r in rings for p in r]
        if max(lons) - min(lons) > 180:  # Alaska: make contiguous across the antimeridian
            rings = [[(lon - 360 if lon > 0 else lon, lat) for lon, lat in r] for r in rings]
        states[g["properties"]["STUSPS"]] = rings
    return states


def extents(rings) -> dict:
    """North–south and east–west extents in miles (latitude span; longitude span at mid-latitude)."""
    lons = [p[0] for r in rings for p in r]
    lats = [p[1] for r in rings for p in r]
    mid = math.radians((max(lats) + min(lats)) / 2)
    return {
        "ns": (max(lats) - min(lats)) * MI_PER_DEG_LAT,
        "ew": (max(lons) - min(lons)) * MI_PER_DEG_LON_EQ * math.cos(mid),
        "center": ((max(lons) + min(lons)) / 2, (max(lats) + min(lats)) / 2),
    }


def project(rings, center):
    """Lambert azimuthal equal-area centered on `center`, in miles (true areas, near-true lengths)."""
    l0, p0 = map(math.radians, center)
    sp0, cp0 = math.sin(p0), math.cos(p0)
    out = []
    for r in rings:
        pr = []
        for lon, lat in r:
            l, p = math.radians(lon), math.radians(lat)
            cl = math.cos(l - l0)
            k = math.sqrt(2 / (1 + sp0 * math.sin(p) + cp0 * math.cos(p) * cl))
            pr.append((R_MI * k * math.cos(p) * math.sin(l - l0), R_MI * k * (cp0 * math.sin(p) - sp0 * math.cos(p) * cl)))
        out.append(pr)
    return out


# ---------------------------------------------------------------------------------------------
# Plane geometry for the width experiment

def ring_area(r):
    return abs(sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1))) / 2


def hull(points):
    pts = sorted(set(points))
    if len(pts) < 3:
        return pts
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


def span(points, theta):
    c, s = math.cos(theta), math.sin(theta)
    vals = [x * c + y * s for x, y in points]
    return min(vals), max(vals)


def axes(h, proj_rings) -> dict[str, float]:
    """Candidate main-axis angles (radians)."""
    # Cardinal: whichever of east–west (0) or north–south (π/2) is longer.
    ew = span(h, 0)
    ns = span(h, math.pi / 2)
    cardinal = 0.0 if ew[1] - ew[0] >= ns[1] - ns[0] else math.pi / 2
    # Diameter: direction between the two farthest-apart points.
    best = (0, 0.0)
    for i in range(len(h)):
        for j in range(i + 1, len(h)):
            d = math.dist(h[i], h[j])
            if d > best[0]:
                best = (d, math.atan2(h[j][1] - h[i][1], h[j][0] - h[i][0]))
    # Minimum-area rectangle: its long side's direction.
    rect = (math.inf, 0.0)
    for i in range(len(h)):
        a = math.atan2(h[(i + 1) % len(h)][1] - h[i][1], h[(i + 1) % len(h)][0] - h[i][0])
        lu, hu = span(h, a)
        lv, hv = span(h, a + math.pi / 2)
        area = (hu - lu) * (hv - lv)
        if area < rect[0]:
            rect = (area, a if hu - lu >= hv - lv else a + math.pi / 2)
    return {"cardinal": cardinal, "diameter": best[1], "min-rect": rect[1]}


def chords(proj_rings, theta, t):
    """Cross-section of the state along the line perpendicular to the axis at position t:
    (total length inside the state, distance from first entry to last exit)."""
    c, s = math.cos(theta), math.sin(theta)
    vs = []
    for r in proj_rings:
        for (x0, y0), (x1, y1) in zip(r, r[1:]):
            u0, u1 = x0 * c + y0 * s, x1 * c + y1 * s
            if (u0 <= t < u1) or (u1 <= t < u0):
                f = (t - u0) / (u1 - u0)
                vs.append((-x0 * s + y0 * c) + f * ((-x1 * s + y1 * c) - (-x0 * s + y0 * c)))
    if len(vs) < 2:
        return 0.0, 0.0
    vs.sort()
    inside = sum(vs[i + 1] - vs[i] for i in range(0, len(vs) - 1, 2))
    return inside, vs[-1] - vs[0]


def length_width_methods(rings, center, samples=200) -> dict:
    pr = project(rings, center)
    h = hull([p for r in pr for p in r])
    area = sum(ring_area(r) for r in pr)  # no state has holes in this data
    out = {}
    for axis_name, theta in axes(h, pr).items():
        lo, hi = span(h, theta)
        L = hi - lo
        lv, hv = span(h, theta + math.pi / 2)
        cs = [chords(pr, theta, lo + (k + 0.5) / samples * L) for k in range(samples)]
        inside = [c[0] for c in cs]
        spans = [c[1] for c in cs]
        out[axis_name] = {
            "length": L,
            "width: full extent across axis": hv - lv,
            "width: area ÷ length": area / L,
            "width: median cross-section (inside only)": st.median(inside),
            "width: median cross-section (entry to exit)": st.median(spans),
            "width: cross-section at middle (inside only)": inside[samples // 2],
            "width: cross-section at middle (entry to exit)": spans[samples // 2],
        }
    return out


# ---------------------------------------------------------------------------------------------
# Sources

def angle(s: str) -> tuple[float, str | None]:
    s = s.replace('30"W', "30'W")  # South Carolina page typo: 78° 30"W means 78°30'W
    m = re.match(r"\s*(\d+(?:\.\d+)?)\s*°\s*(?:(\d+(?:\.\d+)?)\s*'\s*)?(?:(\d+(?:\.\d+)?)\s*\"\s*)?([NSEW])?", s)
    return float(m[1]) + float(m[2] or 0) / 60 + float(m[3] or 0) / 3600, m[4]


def netstate(code: str, when: str = "2005") -> dict:
    """NETSTATE's figures from the Wayback capture nearest `when` (a Wayback timestamp prefix)."""
    url = f"https://web.archive.org/web/{when}id_/http://www.netstate.com/states/geography/{code.lower()}_geography.htm"
    t = plain(fetch(url, f"netstate/{code.lower()}_{when}.html"))
    out: dict = {}
    m = re.search(r"is (?:only )?(?:about |approximately )?([\d,]+) miles long(, from east to west,)? and (?:about |approximately )?([\d,]+) miles wide", t, re.I)
    m2 = re.search(r"([\d,]+) miles, east to west and ([\d,]+) miles north to south", t)
    if m2:
        out.update(ew=int(m2[1].replace(",", "")), ns=int(m2[2].replace(",", "")))
    elif m:
        a, b = int(m[1].replace(",", "")), int(m[3].replace(",", ""))
        out.update(long=a, wide=b)
        if m[2]:
            out.update(ew=a, ns=b)
    elif mm := re.search(r"is ([\d,]+) miles long", t):
        out["long"] = int(mm[1].replace(",", ""))
    lo = re.search(r"Longitude:\s*(.+?)\s+to\s+(.+?)\s+Latitude", t)
    la = re.search(r"Latitude:\s*(.+?)\s+to\s+(.+?)\s+(?:Greatest )?Length", t)
    if lo and la:
        try:
            (lo1, h1), (lo2, h2) = angle(lo[1]), angle(lo[2])
            (la1, _), (la2, _) = angle(la[1]), angle(la[2].replace("TD>", ""))
        except TypeError:  # coordinates in a format `angle` doesn't read (some older captures)
            return out
        x1 = -lo1 if (h1 or "W") == "W" else lo1 - 360
        x2 = -lo2 if (h2 or h1 or "W") == "W" else lo2 - 360
        mid = math.radians((la1 + la2) / 2)
        out["own"] = {"ns": abs(la2 - la1) * MI_PER_DEG_LAT, "ew": abs(x2 - x1) * MI_PER_DEG_LON_EQ * math.cos(mid)}
    return out


def wikipedia(code: str, title: str) -> dict:
    q = urllib.parse.quote(title.replace(" ", "_"))
    raw = fetch(f"https://en.wikipedia.org/w/index.php?title={q}&action=raw", f"wiki/{code}.wikitext", 0.5)
    rendered = plain(fetch(f"https://en.wikipedia.org/api/rest_v1/page/html/{q}", f"wiki/{code}.html", 0.5))
    out = {"stored": {}, "stored_km": {}, "rendered": {}, "cited": {}}
    for dim in ("length", "width"):
        if m := re.search(rf"^\s*\|\s*{dim}_km\s*=(.*?)(?=^\s*\||^\s*\}}\}})", raw, re.M | re.S | re.I):
            out["stored_km"][dim] = re.sub(r"<ref[^>]*?/>|<ref.*?</ref>|<!--.*?-->", "", m[1], flags=re.S).strip()
        # The field's text runs until the next line that starts a new parameter ("|"); refs can span lines.
        if m := re.search(rf"^\s*\|\s*{dim}_mi\s*=(.*?)(?=^\s*\||^\s*\}}\}})", raw, re.M | re.S | re.I):
            seg = m[1]
            out["stored"][dim] = re.sub(r"<ref[^>]*?/>|<ref.*?</ref>|<!--.*?-->", "", seg, flags=re.S).strip()
            if "<ref" in seg:
                out["cited"][dim] = citation(seg, raw)
        if m := re.search(rf"\b{dim.capitalize()}\s+([^()]*?)\s*mi\b", rendered):
            out["rendered"][dim] = m[1].strip()
    return out


def citation(seg: str, raw: str) -> str:
    """Title and website/publisher of the first ref in `seg`, following a named ref to its definition."""
    body = seg
    if not re.search(r"\|\s*title\s*=", seg):
        if (m := re.search(r'<ref name\s*=\s*"?([^">/]+?)"?\s*/?>', seg)) and \
                (d := re.search(rf'<ref name\s*=\s*"?{re.escape(m[1])}"?\s*>(.*?)</ref>', raw, re.S)):
            body = d[1]
    title = re.search(r"\|\s*title\s*=\s*([^|}]+)", body)
    site = re.search(r"\|\s*(?:website|publisher|work)\s*=\s*([^|}]+)", body)
    parts = [x[1].strip() for x in (title, site) if x]
    return ", ".join(parts) or "yes"


def num(s: str | None) -> float | None:
    """A plain number, or None for ranges, approximations or blanks."""
    if not s or not re.fullmatch(r"[\d,.]+", s):
        return None
    return float(s.replace(",", ""))


# ---------------------------------------------------------------------------------------------

def summarize(pairs: list[tuple[float, float]]) -> str:
    ratios = [a / b for a, b in pairs]
    w10 = sum(abs(r - 1) <= 0.10 for r in ratios)
    w10mi = sum(abs(a - b) <= 10 for a, b in pairs)
    return f"{st.median(ratios):.2f} | {w10}/{len(pairs)} | {w10mi}/{len(pairs)}"


def main():
    use_wiki = "--no-wiki" not in sys.argv
    detail = "--detail" in sys.argv
    calc = load_states(ROOT / "public/data/states-500k.topo.json")
    display = load_states(ROOT / "public/data/states-display.topo.json")
    rows = []
    for code, title in STATES:
        e = extents(calc[code])
        rows.append({
            "code": code,
            "measured": e,
            "methods": length_width_methods((calc if detail else display)[code], e["center"]),
            "netstate": netstate(code),
            "wiki": wikipedia(code, title) if use_wiki else None,
        })

    print("## NETSTATE vs measured extents\n")
    print("NETSTATE figures are assigned to north–south/east–west by whichever order best fits the measured extents, except where the page states the direction (marked *).\n")
    print("| State | NETSTATE N–S (mi) | NETSTATE E–W (mi) | Measured N–S | Measured E–W | NETSTATE ÷ measured, N–S | NETSTATE ÷ measured, E–W | From NETSTATE's own lat/long, N–S × E–W |")
    print("| --- | --- | --- | --- | --- | --- | --- | --- |")
    longer, shorter, by_dir, own_ok = [], [], {"ns": [], "ew": []}, {"ns": 0, "ew": 0, "both": 0, "n": 0}
    for r in rows:
        n, m = r["netstate"], r["measured"]
        own = f"{n['own']['ns']:.0f} × {n['own']['ew']:.0f}" if "own" in n else "—"
        if "own" in n:
            ok = {k: abs(n["own"][k] / m[k] - 1) <= 0.03 for k in ("ns", "ew")}
            own_ok["n"] += 1
            own_ok["ns"] += ok["ns"]
            own_ok["ew"] += ok["ew"]
            own_ok["both"] += ok["ns"] and ok["ew"]
        if "ew" in n:
            ns, ew, mark = n["ns"], n["ew"], "*"
        elif "wide" in n:
            a, b = n["long"], n["wide"]
            fit_ab = abs(a / m["ew"] - 1) + abs(b / m["ns"] - 1)
            fit_ba = abs(a / m["ns"] - 1) + abs(b / m["ew"] - 1)
            ew, ns = (a, b) if fit_ab <= fit_ba else (b, a)
            mark = ""
        else:
            print(f"| {r['code']} | — | — | {m['ns']:.0f} | {m['ew']:.0f} | — | — | {own} |")
            continue
        rn, rw = ns / m["ns"], ew / m["ew"]
        (longer if m["ns"] >= m["ew"] else shorter).append(rn)
        (shorter if m["ns"] >= m["ew"] else longer).append(rw)
        by_dir["ns" if m["ns"] < m["ew"] else "ew"].append(rn if m["ns"] < m["ew"] else rw)
        print(f"| {r['code']} | {ns:,}{mark} | {ew:,}{mark} | {m['ns']:.0f} | {m['ew']:.0f} | {rn:.2f} | {rw:.2f} | {own} |")
    print(f"\nLonger measured side: median ratio {st.median(longer):.2f}, {sum(abs(x - 1) <= 0.1 for x in longer)}/{len(longer)} within 10%. "
          f"Shorter measured side: median ratio {st.median(shorter):.2f}, {sum(x < 0.9 for x in shorter)}/{len(shorter)} more than 10% short.")
    for k, label in (("ns", "north–south"), ("ew", "east–west")):
        v = by_dir[k]
        print(f"Shorter side runs {label}: {len(v)} states, median ratio {st.median(v):.2f}, {sum(x < 0.9 for x in v)} more than 10% short.")
    print(f"\nNETSTATE's own lat/long ranges vs measured, within 3%: north–south {own_ok['ns']}/{own_ok['n']}, east–west {own_ok['ew']}/{own_ok['n']}, both {own_ok['both']}/{own_ok['n']}.")
    nums = []
    for n in (r["netstate"] for r in rows):
        if "ew" in n:
            nums += [n["ew"], n["ns"]]
        elif "wide" in n:
            nums += [n["long"], n["wide"]]
        elif "long" in n:
            nums.append(n["long"])
    print(f"NETSTATE figures that are multiples of 10 mi: {sum(x % 10 == 0 for x in nums)}/{len(nums)}.")

    if use_wiki:
        print("\n## Wikipedia infobox: stored vs rendered (miles)\n")
        print("| State | Stored mi, length × width | Stored km, length × width | Rendered mi, length × width | NETSTATE long × wide (mi) | Cited source |")
        print("| --- | --- | --- | --- | --- | --- |")
        for r in rows:
            s, d, n = r["wiki"]["stored"], r["wiki"]["rendered"], r["netstate"]
            nd = f"{max(n['ew'], n['ns'])} × {min(n['ew'], n['ns'])}" if "ew" in n else (f"{n['long']} × {n['wide']}" if "wide" in n else "—")
            cited = "; ".join(sorted(set(r["wiki"]["cited"].values()))) or ""
            k = r["wiki"]["stored_km"]
            km = re.sub(r"\{\{convert\|([\d,.]+)\|mi\|km[^}]*\}\}", r"(\1 mi converted)", f"{k.get('length', '—') or '—'} × {k.get('width', '—') or '—'}")
            print(f"| {r['code']} | {s.get('length', '—') or '—'} × {s.get('width', '—') or '—'} | {km} | {d.get('length', '—')} × {d.get('width', '—')} | {nd} | {cited} |")
        differ = [r["code"] for r in rows if r["wiki"]["stored"] and
                  any(r["wiki"]["stored"].get(x) != r["wiki"]["rendered"].get(x) for x in ("length", "width"))]
        numeric = [r["code"] for r in rows if r["wiki"]["stored"] and
                   any(num(r["wiki"]["stored"].get(x)) is not None and num(r["wiki"]["stored"].get(x)) != num(r["wiki"]["rendered"].get(x))
                       for x in ("length", "width"))]
        print(f"\nRendered text differs from stored: {len(differ)} states ({', '.join(differ)}); "
              f"a plain stored number renders differently: {len(numeric)}.")

        # Stored values vs measured north–south × east–west extent, either order.
        diffs = []
        for r in rows:
            a, b = (num(r["wiki"]["stored"].get(x)) for x in ("length", "width"))
            if a is None or b is None:
                continue
            m = r["measured"]
            # Pair sides as in the NETSTATE table (smaller total error), then report the worse side.
            e1 = (abs(a / m["ns"] - 1), abs(b / m["ew"] - 1))
            e2 = (abs(b / m["ns"] - 1), abs(a / m["ew"] - 1))
            (ns, ew), e = ((a, b), e1) if sum(e1) <= sum(e2) else ((b, a), e2)
            diffs.append((max(e), r["code"], (ns, ew), (m["ns"], m["ew"])))
        diffs.sort()
        print(f"\nStored values vs measured N–S × E–W extent (paired by smaller total error, as above; worse of the two sides), {len(diffs)} states with two plain numbers: "
              f"median {st.median(d for d, *_ in diffs):.0%}, within 5%: {sum(d <= 0.05 for d, *_ in diffs)}, within 10%: {sum(d <= 0.10 for d, *_ in diffs)}.")
        print("Worst (N–S × E–W): " + "; ".join(f"{c} stored {x:g} × {y:g} vs measured {mx:.0f} × {my:.0f}" for d, c, (x, y), (mx, my) in diffs[-8:]))

    # Method experiment: NETSTATE's longer figure vs length, shorter figure vs each width method.
    with_both = [r for r in rows if ("wide" in r["netstate"] or "ew" in r["netstate"])]
    print(f"\n## Reproducing NETSTATE's figures ({len(with_both)} states with two figures)\n")
    print("The longer NETSTATE figure is compared with each axis's length, the shorter with each width method. Ratio is NETSTATE ÷ method; NETSTATE rounds to 10 mi.\n")
    print("| Axis | Quantity | NETSTATE figure | Median ratio | Within 10% | Within 10 mi |")
    print("| --- | --- | --- | --- | --- | --- |")
    for axis in ("cardinal", "min-rect", "diameter"):
        keys = [k for k in with_both[0]["methods"][axis] if k.startswith("width")]
        longs = []
        for r in with_both:
            n = r["netstate"]
            a, b = (n["ew"], n["ns"]) if "ew" in n else (n["long"], n["wide"])
            longs.append((max(a, b), r["methods"][axis]["length"]))
        print(f"| {axis} | length | longer | {summarize(longs)} |")
        for k in keys:
            shorts = []
            for r in with_both:
                n = r["netstate"]
                a, b = (n["ew"], n["ns"]) if "ew" in n else (n["long"], n["wide"])
                shorts.append((min(a, b), r["methods"][axis][k]))
            print(f"| {axis} | {k.removeprefix('width: ')} | shorter | {summarize(shorts)} |")

    def close(a, b):
        return abs(a / b - 1) <= 0.10

    no_width, no_pair = [], []
    for r in with_both:
        n = r["netstate"]
        a, b = (n["ew"], n["ns"]) if "ew" in n else (n["long"], n["wide"])
        lo, hi = min(a, b), max(a, b)
        ms = r["methods"]
        if not any(close(lo, v) for ax in ms.values() for k, v in ax.items() if k.startswith("width")):
            no_width.append(r["code"])
        if not any(close(hi, ax["length"]) and any(close(lo, v) for k, v in ax.items() if k.startswith("width"))
                   for ax in ms.values()):
            no_pair.append(r["code"])
    print(f"\nShorter figure not within 10% of any width method on any axis: {len(no_width)} ({', '.join(no_width)}).")
    print(f"No single axis fits both figures within 10% (length, and any width method): {len(no_pair)} ({', '.join(no_pair)}).")


if __name__ == "__main__":
    main()
