#!/usr/bin/env python3
"""
Find the Wikipedia edits that introduced a state's infobox width/length values.

Usage:
    python3 scripts/research/wiki_dimension_history.py Ohio [Colorado ...]

For each article, fetches the full revision list once (ids, timestamps, users, summaries), then
binary-searches revision contents for:
  1. the first revision with any width/length field in the infobox, and
  2. the first revision of the *current* run of the current width and length values: the newest
     revision where the value differs from today's, plus one.
Searching from the newest end means older reverts and vandalism don't confuse the result; only an
unreverted change does, and step 2 always finds the edit that set the value as it stands now.

Uses only the standard library. Please keep requests polite: content fetches are spaced out.

Possible speed-up (not done): each search step fetches one revision, so a state takes ~14 serial
content fetches per field plus the revision list, which makes a 30-state run slow. The API
returns up to 50 revisions' content per request (`revids=a|b|…`), and Wikimedia's API etiquette
prefers fewer batched requests made serially over many small ones. A k-ary search fetching 8–16
evenly spaced revisions per round would narrow ~11,000 revisions in about 4 rounds instead of ~14,
and all four fields could share the same rounds. Keep batches modest (16 state-article revisions is
a few MB). Check whether `rvsection=0` works with multiple revids; fetching only the lead section,
which holds the infobox, would shrink each response a lot.

See docs/wikipedia.md for results and context.
"""

from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
import urllib.request

API = "https://en.wikipedia.org/w/api.php"
UA = {"User-Agent": "square-states-research/0.1 (automated research script, run via Claude Code; wikipedia infobox history; low volume)"}
TITLES = {"Georgia": "Georgia (U.S. state)", "Washington": "Washington (state)", "New York": "New York (state)"}

# Infobox parameter names have changed over the years: Template:US state (2004–2006) used bare
# Width/Length for km and WidthUS/LengthUS for miles; today's template uses width_km/width_mi.
# Bare Width/Length must be capitalized: some infoboxes have an unrelated lowercase `| width =`
# (image or map size) above the dimension fields.
FIELD_RE = re.compile(r"\|\s*(?P<name>(?i:(?:width|length)(?:[_ ]?(?:mi|km)|us))|Width|Length)\s*=\s*(?P<value>[^|\n]*)")


def api(params: dict) -> dict:
    params = {**params, "format": "json", "formatversion": "2", "maxlag": "5"}
    url = API + "?" + urllib.parse.urlencode(params)
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                data = json.load(r)
            if data.get("error", {}).get("code") == "maxlag":
                time.sleep(5)
                continue
            return data
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(10 * (attempt + 1))
                continue
            raise
    raise RuntimeError(f"API kept failing for {params}")


def revisions(title: str) -> list[dict]:
    """All revisions, oldest first: revid, timestamp, user, comment, size."""
    out, cont = [], {}
    while True:
        d = api({"action": "query", "prop": "revisions", "titles": title, "rvlimit": "max",
                 "rvdir": "newer", "rvprop": "ids|timestamp|user|comment|size", **cont})
        out += d["query"]["pages"][0].get("revisions", [])
        if "continue" not in d:
            return out
        cont = d["continue"]


_content_cache: dict[int, str] = {}


def content(revid: int) -> str:
    if revid not in _content_cache:
        time.sleep(0.3)
        d = api({"action": "query", "prop": "revisions", "revids": str(revid),
                 "rvprop": "content", "rvslots": "main"})
        rev = d["query"]["pages"][0]["revisions"][0]
        _content_cache[revid] = rev.get("slots", {}).get("main", {}).get("content", "")
    return _content_cache[revid]


def fields(text: str) -> dict[str, str]:
    """Width/length fields of the first infobox-like block, normalized to width_mi etc."""
    found = {}
    for m in FIELD_RE.finditer(text[:20000]):  # infobox is near the top
        name = m["name"].lower().replace(" ", "_")
        dim = "width" if name.startswith("width") else "length"
        unit = "mi" if name.endswith(("mi", "us")) else "km"  # bare Width/Length was km
        key = f"{dim}_{unit}"
        # The value stops at the first "|", which can cut a ref in half; drop any remainder too.
        value = re.sub(r"<ref.*?(</ref>|/>)|<!--.*?-->|\{\{.*?\}\}|<ref.*", "", m["value"], flags=re.S).strip()
        found.setdefault(key, value)
    return found


def first_true(revs: list[dict], pred) -> int | None:
    """Index of the first revision where pred is true, assuming false…false true…true."""
    lo, hi = 0, len(revs) - 1
    if not pred(revs[hi]):
        return None
    while lo < hi:
        mid = (lo + hi) // 2
        if pred(revs[mid]):
            hi = mid
        else:
            lo = mid + 1
    return lo


def last_false(revs: list[dict], pred) -> int | None:
    """Index of the last revision where pred is false, assuming false…false true…true at the end."""
    i = first_true(revs, pred)
    return None if i is None or i == 0 else i - 1


def describe(rev: dict) -> str:
    return (f"{rev['timestamp'][:10]} rev {rev['revid']} by {rev.get('user', '?')} "
            f"https://en.wikipedia.org/w/index.php?diff={rev['revid']}&oldid=prev "
            f"summary: {rev.get('comment', '')[:150]!r}")


def investigate(name: str) -> dict:
    title = TITLES.get(name, name)
    revs = revisions(title)
    now = fields(content(revs[-1]["revid"]))
    print(f"\n## {title}: {len(revs)} revisions; current fields {now}")
    result = {"title": title, "revisions": len(revs), "current": now}

    i = first_true(revs, lambda r: bool(fields(content(r["revid"]))))
    if i is not None:
        print(f"first width/length field: {describe(revs[i])}  {fields(content(revs[i]['revid']))}")
        result["first_field"] = revs[i]

    for key in ("width_mi", "length_mi", "width_km", "length_km"):
        if key not in now:
            continue
        # Search only the recent suffix where the field exists, newest-first semantics.
        j = last_false(revs, lambda r, k=key: fields(content(r["revid"])).get(k) == now[k])
        if j is None:
            print(f"{key} = {now[key]!r}: present since the field first appeared")
            continue
        setter = revs[j + 1]
        before = fields(content(revs[j]["revid"])).get(key)
        print(f"{key} = {now[key]!r} set by {describe(setter)}  (was {before!r})")
        result[key] = {"setter": setter, "before": before}
    return result


if __name__ == "__main__":
    for arg in sys.argv[1:] or ["Ohio"]:
        investigate(arg)
