# Wikipedia's state dimensions

Research notes on where the "Length" and "Width" in Wikipedia's US state infoboxes come from (e.g. Ohio: 220 mi / 355 km each way), and whether they can be reproduced as a metric. The summary and decision are in [DECISIONS.md](../DECISIONS.md) ("Wikipedia's state dimensions"); this file keeps the details and the trail.

## Tools

- **[WikiBlame](https://wikipedia.ramselehof.de/wikiblame.php)** and **[XTools Blame](https://xtools.wmcloud.org/blame)** find the revision that added a given piece of text. Both work well when the text was added once and kept.
- **[scripts/research/wiki_dimension_history.py](../scripts/research/wiki_dimension_history.py)** (this repo) does the same for the infobox fields specifically, handling the parameter renames over the years (`Width` → `WidthUS`/`Width` → `width_mi`/`width_km`). It fetches the revision list once, then binary-searches revision contents, so an article with ~6,000 revisions needs about 15 content fetches per question. Run with `python3 scripts/research/wiki_dimension_history.py Ohio Colorado …`.
  - Binary search assumes a value appears once and stays. Vandalism that was reverted can break that assumption in the middle of the history. The script searches for the newest revision where the value differs from today's, so it reliably finds the edit that set the _current_ value; for older history, check the result by hand.

## Ohio: full history of 355 km / 220 mi

| Date | Revision | Editor | Change |
| --- | --- | --- | --- |
| 2003-02-06 | [648008](https://en.wikipedia.org/w/index.php?diff=648008&oldid=prev) | Sfmontyo | Added a hand-written overview table: `Width 355 km`, `Length 355 km`, latitude 38°27'N to 41°58'N, longitude 80°32'W to 84°49'W, highest/mean/lowest elevation. Summary: "added lat, long and elevations". No source given. |
| 2004-09-07 | [5705358](https://en.wikipedia.org/w/index.php?diff=5705358&oldid=prev) | Ed g2s | Converted the table to `Template:US state`: `Width = 355`, `Length = 355` (km). |
| 2006-05-05 | [51697280](https://en.wikipedia.org/w/index.php?diff=51697280&oldid=prev) | MJCdetroit | Added miles: `WidthUS = 220`, `LengthUS = 220`. Summary: "Infobox and conversions per WP:MOSNUM". So **220 mi is a conversion of 355 km**, not an independent figure. |
| 2019-08-19 | [911601591](https://en.wikipedia.org/w/index.php?diff=911601591&oldid=prev) | TerraCyprus | Renamed to the standard `width_mi = 220`, `width_km = 355` (and length). Values unchanged. |

So the number goes back to one unsourced edit in February 2003, and that edit's data matches NETSTATE (below).

### The 2003 edit

- Sfmontyo added overview tables with width and length to **all 50 state articles between 2003-02-01 and 2003-02-07** ("Finally done with adding overview tables to all 50 states", Wyoming, 2003-02-07). No edit summary or talk-page post from that period names a source for width and length. A 2007 thread on the WikiProject talk archive, "Source for latitude and longitude?", also went unanswered beyond "probably USGS".
- The table format came from the WikiProject U.S. states template of the time ([Wikipedia:WikiProject U.S. states/Archive1](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_U.S._states/Archive1)), which defined the fields as **"the greatest width of the state"** and **"the greatest length of the state"**.
- The same edit's own latitude range, 38°27'N to 41°58'N, spans 3°31', about **391 km**, so its 355 km "length" doesn't follow from its own coordinates. Its longitude range at 40°N spans about 365 km, also not 355.
- 355 km is 220.6 mi: a conversion of 220 mi. The source is almost certainly NETSTATE; see the next section.

## The source: NETSTATE

NETSTATE (netstate.com) was a state-facts website. It's offline now: HTTPS doesn't connect and HTTP returns 404 for its pages (checked 2026-12-01). The Wayback Machine has yearly captures of its Ohio geography page from 2001-11-09 to 2026-05-16, e.g. [the 2001 capture](https://web.archive.org/web/20011109000000/http://www.netstate.com/states/geography/oh_geography.htm).

- **The 2001 capture predates the 2003 Wikipedia edit and matches every figure in it:**
  - "Longitude: 80° 32' W to 84° 49' W" and "Latitude: 38° 27' N to 41° 58' N", word for word as Wikipedia had them.
  - "Ohio is 220 miles long and 220 miles wide at its most distant points" (220 mi = 355 km).
  - Elevations: highest 1,549 ft (472 m), mean 850 ft (259 m, Wikipedia's 260), lowest 455 ft (139 m).
- **The 2005 WikiProject discussion** ([Archive 2](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive_2), "width, length, mean elevation") traced the same figures back to Sfmontyo without finding a source. Gene Nygaard suspected the numbers "started out with the figures in miles and feet, and converted them--incorrectly in most cases". In January 2006, MJCdetroit filled in the thread's table of width, length and mean elevation from NETSTATE "for lack of a better one", and in May 2006 the same editor added Ohio's miles (`WidthUS = 220`, [51697280](https://en.wikipedia.org/w/index.php?diff=51697280&oldid=prev)). So both the 2003 km values and the 2006 miles trace to NETSTATE.
- **NETSTATE's own method is unstated.** "At its most distant points" is the only description. Its values are rounded: 86 of the 92 width/length figures in its 2005 pages are multiples of 10 miles, matching the rounding visible in the 2005 discussion's table. Its "long" is the longer dimension, not a fixed direction (Colorado: "380 miles long and 280 miles wide").
- **Comparison with today's infoboxes** (NETSTATE 2005 captures; DE, HI, OK and PA use different wording and weren't parsed): 18 of 44 states still match NETSTATE exactly in either order, e.g. AL, AZ, CO, ID, IL, KS, MO, OH, TN, UT, VA, WA, WV. Many others differ only slightly (Georgia 298 × 229 vs NETSTATE 300 × 230; New Mexico 371 × 344 vs 370 × 343), which suggests later editors replaced some values with figures from other sources. A few differ a lot (Alaska's width 2,261 mi vs NETSTATE 810; Florida 447 × 361 vs 500 × 160).

## Comparison with measured extents

Measured from the Census 1:500k land boundary (see `src/lib/boundaries`):

| Source | North–south | East–west |
| --- | --- | --- |
| Census land boundary (our data) | 397 km | 365 km |
| Including Lake Erie to the Canadian border (Wikidata extreme points; Commons `Data:Ohio.map`) | 436 km | 367 km |
| Wikipedia infobox | 355 km | 355 km |

Ohio's land reaches 41.98°N at the Pennsylvania line near Conneaut; the Census file clips at the shoreline correctly.

Across all states, the infobox values match "greatest north–south × east–west extent" within 5% for only 16 of 46 states (median difference 10%), with large outliers (California's length runs along its diagonal; Minnesota, Louisiana and West Virginia are off by 80–100%). See DECISIONS.md for the full comparison.

## Wikidata

- Ohio ([Q1397](https://www.wikidata.org/wiki/Q1397)) has northernmost/southernmost/easternmost/westernmost points (P1332–P1335), all without references. The northernmost point (42.33°N, 80.52°W) is in Lake Erie at the Ohio–Pennsylvania–Ontario corner, so these include water.
- Its geoshape (P3896) is [Data:Ohio.map](https://commons.wikimedia.org/wiki/Data:Ohio.map): a 55-point outline from Natural Earth Admin 1, also including Lake Erie.

## Where to ask

- [Template talk:Infobox U.S. state](https://en.wikipedia.org/wiki/Template_talk:Infobox_U.S._state): what the fields mean, and whether they can be sourced or defined.
- [WikiProject United States](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_United_States) and its [state-level projects](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_United_States/State-level_WikiProjects) (the old WikiProject U.S. states redirects there), e.g. [WikiProject Ohio](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_Ohio).
- [WikiProject Geography](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_Geography); on Wikidata, [WikiProject Country subdivision](https://www.wikidata.org/wiki/Wikidata:WikiProject_Country_subdivision).

## Open questions

- Which edits replaced NETSTATE's values in the states that no longer match, and what sources did they use? Running the script over those states would show this.
- Where did NETSTATE get its figures? Its pages don't cite sources for dimensions; older almanacs are a likely origin.
