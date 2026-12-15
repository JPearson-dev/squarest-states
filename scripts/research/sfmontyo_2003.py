#!/usr/bin/env python3
"""
Sfmontyo's original width and length for every state (February 2003 overview tables), compared
with NETSTATE's miles from the Wayback capture nearest that date, to see how the miles were
converted to km and rounded.

Usage:
    python3 scripts/research/sfmontyo_2003.py > out.md

For each state article, finds Sfmontyo's edits from 2003-01-25 to 2003-02-15 and reads the first
one whose table has a width and length. Wikipedia and Wayback responses are cached in
.cache/research/ (gitignored). Standard library only. See docs/wikipedia.md for context.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import netstate_compare as nc  # noqa: E402
import wiki_dimension_history as wh  # noqa: E402

KM_PER_MI = 1.609344
NETSTATE_WHEN = "20030201"
CACHE = nc.CACHE / "sfmontyo"


def edits(title: str, user: str | None = "Sfmontyo", end: str = "2003-02-15") -> list[dict]:
    """Edits to the article from 2003-01-25 to `end`, by `user` (None: anyone), oldest first, at
    most 50 (15 for anyone, as the full text of many revisions can time out; cached)."""
    path = CACHE / f"{title.replace(' ', '_')}_{user or 'all'}_{end}.json"
    if path.exists():
        return json.loads(path.read_text())
    d = wh.api({"action": "query", "prop": "revisions", "titles": title, "rvlimit": "50" if user else "15",
                "rvdir": "newer", "rvstart": "2003-01-25T00:00:00Z", "rvend": f"{end}T00:00:00Z",
                **({"rvuser": user} if user else {}),
                "rvprop": "ids|timestamp|user|comment|content", "rvslots": "main"})
    revs = [{"revid": r["revid"], "timestamp": r["timestamp"], "user": r.get("user", ""),
             "comment": r.get("comment", ""),
             "content": r.get("slots", {}).get("main", {}).get("content", "")}
            for r in d["query"]["pages"][0].get("revisions", [])]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(revs))
    return revs


def table_values(text: str) -> dict | None:
    """Width and length from the overview table: a label cell 'Width<br>Length…' followed by a
    value cell whose first two lines are the values (sometimes the order is Length, Width)."""
    m = re.search(r"<td>\s*((?:Width|Length)\s*<br>\s*(?:Width|Length))(.*?)</td>\s*<td>(.*?)</td>", text, re.S | re.I)
    if not m:
        return None
    labels = re.findall(r"Width|Length", m[1], re.I)
    values = [v.strip() for v in re.split(r"<br\s*/?>", m[3]) if v.strip() and v.strip() != "&nbsp;"]
    return {labels[0].lower(): values[0], labels[1].lower(): values[1]}


def number(v: str) -> tuple[float, str] | None:
    m = re.match(r"(?:about\s*)?([\d,.]+)\s*(km|mi|miles|kilometers)?", v.replace("&nbsp;", " "), re.I)
    return (float(m[1].replace(",", "")), (m[2] or "?").lower()[:2]) if m else None


def main() -> None:
    rows = []
    for code, title in nc.STATES:
        # The first tables (California to Idaho) had placeholder WIDTH and LENGTH text, filled in
        # later; take the first revision with numbers, by Sfmontyo if possible.
        found = None
        for revs in (edits(title), edits(title, None, "2003-04-01")):
            for r in revs:
                vals = table_values(r["content"])
                if vals and all(number(v) for v in vals.values()):
                    found = (r, vals)
                    break
            if found:
                break
        ns = nc.netstate(code, NETSTATE_WHEN)
        rows.append((code, title, found, ns))

    print("| State | First edit with numbers | Width | Length | NETSTATE long × wide (mi, 2003 capture) | NETSTATE × 1.609 (km) |")
    print("| --- | --- | --- | --- | --- | --- |")
    pairs = []
    for code, title, found, ns in rows:
        long_, wide = ns.get("long", ns.get("ew")), ns.get("wide", ns.get("ns"))
        if "ew" in ns and "long" not in ns:
            long_, wide = max(ns["ew"], ns["ns"]), min(ns["ew"], ns["ns"])
        net = f"{long_} × {wide or '—'}" if long_ else "—"
        conv = f"{long_ * KM_PER_MI:.1f} × {wide * KM_PER_MI:.1f}" if long_ and wide else "—"
        if not found:
            print(f"| {code} | placeholders only (WIDTH, LENGTH) | | | {net} | {conv} |")
            continue
        r, vals = found
        by = "" if r["user"] == "Sfmontyo" else f" ({r['user']})"
        link = f"[{r['timestamp'][:10]} rev {r['revid']}](https://en.wikipedia.org/w/index.php?diff={r['revid']}&oldid=prev){by}"
        print(f"| {code} | {link} | {vals.get('width', '')} | {vals.get('length', '')} | {net} | {conv} |")
        w, l = number(vals.get("width", "")), number(vals.get("length", ""))
        if w and l and long_ and wide:
            # Match the larger Wikipedia value with NETSTATE's longer figure.
            big, small = sorted([w, l], key=lambda x: -x[0])
            pairs += [(code, big, long_), (code, small, wide)]

    print("\n## Conversion\n")
    exact = nearest1 = nearest5 = nearest10 = 0
    other = []
    by_factor = {1.609344: 0, 1.6: 0}
    for code, (value, unit), mi in pairs:
        for f in by_factor:
            by_factor[f] += unit == "km" and value == 5 * round(mi * f / 5)
        if unit != "km":
            other.append(f"{code} {value:g} {unit} vs {mi} mi")
            continue
        km = mi * KM_PER_MI
        nearest1 += value == round(km)
        nearest5 += value == 5 * round(km / 5)
        nearest10 += value == 10 * round(km / 10)
        exact += abs(value - km) < 0.5
        if value != round(km) and value != 5 * round(km / 5):
            other.append(f"{code} {value:g} km vs {mi} mi = {km:.1f} km")
    n = sum(1 for _, (v, u), _ in pairs if u == "km")
    print(f"- km values compared: {n}")
    print(f"- equal to NETSTATE × 1.609344 rounded to the nearest 1 km: {nearest1}")
    print(f"- … rounded to the nearest 5 km: {nearest5}")
    print(f"- … rounded to the nearest 10 km: {nearest10}")
    print(f"- neither nearest 1 nor nearest 5 km: {len(other)}")
    for o in other:
        print(f"  - {o}")
    for f, count in by_factor.items():
        print(f"- equal to NETSTATE × {f} rounded to the nearest 5 km: {count}")


if __name__ == "__main__":
    main()
