# Wikipedia's state dimensions

Research notes on where the "Length" and "Width" in Wikipedia's US state infoboxes come from (e.g. Ohio: 220 mi / 355 km each way), and whether they can be reproduced as a metric. The summary and decision are in [DECISIONS.md](../DECISIONS.md) ("Wikipedia's state dimensions"); this file keeps the details and the trail.

## Tools

- **[WikiBlame](https://wikipedia.ramselehof.de/wikiblame.php)** and **[XTools Blame](https://xtools.wmcloud.org/blame)** find the revision that added a given piece of text. Both work well when the text was added once and kept.
- **[scripts/research/wiki_dimension_history.py](../scripts/research/wiki_dimension_history.py)** (this repo) does the same for the infobox fields specifically, handling the parameter renames over the years (`Width` → `WidthUS`/`Width` → `width_mi`/`width_km`). It fetches the revision list once, then binary-searches revision contents, so an article with ~6,000 revisions needs about 15 content fetches per question. Run with `python3 scripts/research/wiki_dimension_history.py Ohio Colorado …`.
- **[scripts/research/netstate_compare.py](../scripts/research/netstate_compare.py)** (this repo) produces the tables below: NETSTATE's figures (from 2005 Wayback captures) vs measured extents, the current infobox values (stored and rendered), and the length/width method experiment. Downloads are cached in `.cache/research/`. Run with `python3 scripts/research/netstate_compare.py > out.md`.
  - Binary search assumes a value appears once and stays. Vandalism that was reverted can break that assumption in the middle of the history. The script searches for the newest revision where the value differs from today's, so it reliably finds the edit that set the _current_ value; for older history, check the result by hand.

## Ohio: full history of 355 km / 220 mi

| Date | Revision | Editor | Change |
| --- | --- | --- | --- |
| 2003-02-06 | [648008](https://en.wikipedia.org/w/index.php?diff=648008&oldid=prev) | Sfmontyo | Added a hand-written overview table: `Width 355 km`, `Length 355 km`, latitude 38°27'N to 41°58'N, longitude 80°32'W to 84°49'W, highest/mean/lowest elevation. Summary: "added lat, long and elevations". No source given. |
| 2004-09-07 | [5705358](https://en.wikipedia.org/w/index.php?diff=5705358&oldid=prev) | Ed g2s | Converted the table to `Template:US state`: `Width = 355`, `Length = 355` (km). |
| 2006-05-05 | [51697280](https://en.wikipedia.org/w/index.php?diff=51697280&oldid=prev) | MJCdetroit | Added miles: `WidthUS = 220`, `LengthUS = 220`. Summary: "Infobox and conversions per WP:MOSNUM". So **220 mi is a conversion of 355 km**, not an independent figure. |
| 2019-08-19 | [911601591](https://en.wikipedia.org/w/index.php?diff=911601591&oldid=prev) | TerraCyprus | Renamed to the standard `width_mi = 220`, `width_km = 355` (and length). Values unchanged. |

The article currently _displays_ 221 mi (355 km), but the stored value is still `width_mi = 220`: the infobox passes both values to `Module:ConvertIB`, which shows miles converted from the km value (355 km = 220.6 mi). So 221 is a display effect, not an edit.

So the number goes back to one unsourced edit in February 2003, and that edit's data matches NETSTATE (below).

### The 2003 edit

- Sfmontyo added overview tables with width and length to **all 50 state articles between 2003-02-01 and 2003-02-07** ("Finally done with adding overview tables to all 50 states", Wyoming, 2003-02-07). No edit summary or talk-page post from that period names a source for width and length. A 2007 thread, ["Source for latitude and longitude?"](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive1#Source_for_latitude_and_longitude?) on the WikiProject talk archive, also went unanswered beyond "The boundary coordinates probably come from United States Geological Survey data" (SEWilco, 7 October 2007).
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
- **Comparison with today's infoboxes** (stored wikitext values, not the rendered page; NETSTATE 2005 captures): of the 47 states where both give two plain numbers, 18 still match NETSTATE exactly in either order (AL, AZ, CO, CT, ID, IL, KS, MO, MS, NE, OH, SD, TN, UT, VA, VT, WA, WV). The other 3 can't be compared that way: Hawaii's NETSTATE page gives only the island chain's length (1,523 mi); Iowa's infobox has had no values since 2023 (see the appendix); and Minnesota's stores `length_mi = about 400` and a range, `width_mi = 200–350`, which agrees with NETSTATE's 400 × 250. Many of the rest differ only slightly (Delaware 96 × 30 vs NETSTATE 100 × 30; Pennsylvania 283 × 170 vs 283 × 160; Oklahoma 468 × 230 vs 478 × 231; Georgia 298 × 229 vs 300 × 230), which suggests later editors replaced some values with figures from other sources. A few differ a lot (Alaska's width 2,261 mi vs NETSTATE 810; Florida 447 × 361 vs 500 × 160).

### How NETSTATE's figures relate to measured extents

NETSTATE pages also give each state's latitude and longitude range, so its dimensions can be checked against both its own coordinates and our measurement (Census 1:500k land boundary; north–south = latitude span × 69.05 mi/°, east–west = longitude span × 69.17 mi/° × cos(middle latitude)).

- **Its coordinates are accurate:** the extents implied by its own latitude/longitude ranges agree with our measurement within 3% for about 40 of 50 states (median ratio 0.999 north–south, 0.998 east–west).
- **Its dimensions weren't computed from those coordinates with a wrong formula.** Measuring east–west with equator-length degrees (ignoring cos(latitude)) would overstate widths by 30–50%; no state's figure fits that.
- **Its longer dimension usually matches the true extent; its shorter one is often too small.** Comparing each NETSTATE figure with the measured side it corresponds to: for the longer side, median ratio 0.99 and 38 of 49 within 10%; for the shorter side, median ratio 0.91, and 21 of 49 more than 10% short (California 250 vs 566 mi, West Virginia 130 vs 265, Michigan 240 vs 392, Missouri 240 vs 362). The errors follow which side is shorter, not which direction.
- This fits "length" being the longest dimension (sometimes along the state's main axis, e.g. California's 770 mi diagonal) and "width" being a typical width across it, not the full bounding extent. NETSTATE doesn't say.
- Caveat: most pages say only "long" and "wide", so each pair was assigned to north–south/east–west by whichever order fits the measured extents best. Oklahoma and Pennsylvania state the directions explicitly.

NETSTATE figures are assigned to north–south/east–west by whichever order best fits the measured extents, except where the page states the direction (marked *).

| State | NETSTATE N–S (mi) | NETSTATE E–W (mi) | Measured N–S | Measured E–W | NETSTATE ÷ measured, N–S | NETSTATE ÷ measured, E–W | From NETSTATE's own lat/long, N–S × E–W |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AL | 330 | 190 | 330 | 209 | 1.00 | 0.91 | 330 × 211 |
| AK | 1,480 | 810 | 1393 | 1912 | 1.06 | 0.42 | 1185 × 1775 |
| AZ | 400 | 310 | 392 | 330 | 1.02 | 0.94 | 391 × 331 |
| AR | 240 | 260 | 241 | 283 | 0.99 | 0.92 | 242 × 285 |
| CA | 770 | 250 | 654 | 566 | 1.18 | 0.44 | 656 × 565 |
| CO | 280 | 380 | 277 | 377 | 1.01 | 1.01 | 276 × 376 |
| CT | 70 | 110 | 74 | 101 | 0.95 | 1.09 | 75 × 101 |
| DE | 100 | 30 | 96 | 40 | 1.04 | 0.76 | 96 × 40 |
| FL | 160 | 500 | 447 | 465 | 0.36 | 1.07 | 449 × 480 |
| GA | 300 | 230 | 321 | 277 | 0.94 | 0.83 | 345 × 233 |
| HI | — | — | 655 | 1491 | — | — | 420 × 477 |
| ID | 479 | 305 | 484 | 301 | 0.99 | 1.01 | 483 × 291 |
| IL | 390 | 210 | 382 | 214 | 1.02 | 0.98 | 382 × 213 |
| IN | 270 | 140 | 275 | 176 | 0.98 | 0.79 | 275 × 173 |
| IA | 200 | 310 | 216 | 334 | 0.93 | 0.93 | 200 × 382 |
| KS | 210 | 400 | 208 | 404 | 1.01 | 0.99 | 207 × 400 |
| KY | 140 | 380 | 183 | 416 | 0.77 | 0.91 | 183 × 415 |
| LA | 130 | 380 | 282 | 310 | 0.46 | 1.23 | 276 × 296 |
| ME | 320 | 190 | 309 | 201 | 1.03 | 0.94 | 304 × 203 |
| MD | 90 | 250 | 125 | 239 | 0.72 | 1.05 | 127 × 242 |
| MA | 50 | 190 | 114 | 184 | 0.44 | 1.03 | 119 × 182 |
| MI | 490 | 240 | 452 | 392 | 1.08 | 0.61 | 453 × 396 |
| MN | 400 | 250 | 406 | 369 | 0.98 | 0.68 | 402 × 364 |
| MS | 340 | 170 | 333 | 207 | 1.02 | 0.82 | 330 × 208 |
| MO | 300 | 240 | 319 | 362 | 0.94 | 0.66 | 316 × 358 |
| MT | 280 | 630 | 321 | 570 | 0.87 | 1.11 | 315 × 569 |
| NE | 210 | 430 | 207 | 453 | 1.01 | 0.95 | 207 × 445 |
| NV | 490 | 320 | 483 | 323 | 1.01 | 0.99 | 483 × 325 |
| NH | 190 | 70 | 180 | 97 | 1.05 | 0.72 | 182 × 100 |
| NJ | 150 | 70 | 168 | 88 | 0.89 | 0.79 | 168 × 89 |
| NM | 370 | 343 | 391 | 346 | 0.95 | 0.99 | 391 × 343 |
| NY | 283 | 330 | 312 | 402 | 0.91 | 0.82 | 312 × 405 |
| NC | 150 | 500 | 190 | 501 | 0.79 | 1.00 | 162 × 495 |
| ND | 211 | 340 | 212 | 350 | 1.00 | 0.97 | 213 × 327 |
| OH | 220 | 220 | 247 | 227 | 0.89 | 0.97 | 243 × 226 |
| OK | 231* | 478* | 234 | 484 | 0.99 | 0.99 | 236 × 481 |
| OR | 261 | 360 | 297 | 402 | 0.88 | 0.90 | 293 × 385 |
| PA | 160* | 283* | 176 | 304 | 0.91 | 0.93 | 158 × 303 |
| RI | 30 | 40 | 60 | 38 | 0.50 | 1.04 | 49 × 39 |
| SC | 200 | 260 | 219 | 277 | 0.91 | 0.94 | 216 × 278 |
| SD | 210 | 380 | 239 | 378 | 0.88 | 1.01 | 238 × 276 |
| TN | 120 | 440 | 117 | 486 | 1.03 | 0.91 | 116 × 496 |
| TX | 660 | 790 | 736 | 778 | 0.90 | 1.02 | 737 × 776 |
| UT | 350 | 270 | 346 | 268 | 1.01 | 1.01 | 345 × 267 |
| VT | 160 | 80 | 158 | 98 | 1.01 | 0.81 | 157 × 98 |
| VA | 200 | 430 | 202 | 460 | 0.99 | 0.94 | 214 × 457 |
| WA | 240 | 360 | 239 | 368 | 1.00 | 0.98 | 239 × 368 |
| WV | 240 | 130 | 237 | 265 | 1.01 | 0.49 | 242 × 269 |
| WI | 310 | 260 | 317 | 299 | 0.98 | 0.87 | 314 × 299 |
| WY | 280 | 360 | 277 | 354 | 1.01 | 1.02 | 276 × 354 |

Longer measured side: median ratio 0.99, 38/49 within 10%. Shorter measured side: median ratio 0.91, 21/49 more than 10% short.

Measured values are from our data; "NETSTATE ÷ measured" above 1 means NETSTATE's figure is larger. Hawaii has no width on NETSTATE. Alaska's longitude range crosses 180° (130°W to 173°E) and is treated as contiguous.

### Reproducing NETSTATE's figures

To test what NETSTATE's "long" and "wide" might mean, the script measures each state in a local equal-area projection along three candidate main axes, then tries several definitions of width across that axis:

- **Axes:** _cardinal_ (whichever of north–south or east–west is longer), _min-rect_ (long side of the smallest-area rotated rectangle), _diameter_ (the line between the two farthest-apart points).
- **Length:** the state's full extent along the axis.
- **Widths:** the full extent across the axis; area ÷ length (the average width); the median of 200 cross-sections taken perpendicular to the axis; and the single cross-section through the middle of the length. Each cross-section is measured two ways: only the parts inside the state, or from first entry to last exit (including gaps such as bays or the space between two lobes).
- These use the 1:20m outlines (the projection is centered using the 1:500k extents). At NETSTATE's 10-mile rounding, the outline detail doesn't matter.

The longer NETSTATE figure is compared with each axis's length, the shorter with each width method. Ratio is NETSTATE ÷ method; NETSTATE rounds to 10 mi.

| Axis | Quantity | NETSTATE figure | Median ratio | Within 10% | Within 10 mi |
| --- | --- | --- | --- | --- | --- |
| cardinal | length | longer | 0.98 | 39/49 | 22/49 |
| cardinal | full extent across axis | shorter | 0.90 | 24/49 | 19/49 |
| cardinal | area ÷ length | shorter | 1.28 | 12/49 | 6/49 |
| cardinal | median cross-section (inside only) | shorter | 1.15 | 20/49 | 16/49 |
| cardinal | median cross-section (entry to exit) | shorter | 1.15 | 21/49 | 17/49 |
| cardinal | cross-section at middle (inside only) | shorter | 1.03 | 28/49 | 22/49 |
| cardinal | cross-section at middle (entry to exit) | shorter | 1.03 | 29/49 | 23/49 |
| min-rect | length | longer | 0.98 | 37/49 | 20/49 |
| min-rect | full extent across axis | shorter | 0.90 | 25/49 | 21/49 |
| min-rect | area ÷ length | shorter | 1.34 | 10/49 | 5/49 |
| min-rect | median cross-section (inside only) | shorter | 1.19 | 19/49 | 16/49 |
| min-rect | median cross-section (entry to exit) | shorter | 1.19 | 20/49 | 18/49 |
| min-rect | cross-section at middle (inside only) | shorter | 1.06 | 25/49 | 23/49 |
| min-rect | cross-section at middle (entry to exit) | shorter | 1.06 | 25/49 | 23/49 |
| diameter | length | longer | 0.88 | 17/49 | 10/49 |
| diameter | full extent across axis | shorter | 0.73 | 5/49 | 2/49 |
| diameter | area ÷ length | shorter | 1.47 | 1/49 | 4/49 |
| diameter | median cross-section (inside only) | shorter | 1.37 | 10/49 | 8/49 |
| diameter | median cross-section (entry to exit) | shorter | 1.37 | 10/49 | 8/49 |
| diameter | cross-section at middle (inside only) | shorter | 1.01 | 16/49 | 8/49 |
| diameter | cross-section at middle (entry to exit) | shorter | 1.01 | 15/49 | 8/49 |

Findings:

- **Length:** NETSTATE's longer figure matches the full extent along the cardinal or min-rect axis (median 0.98, 37–39 of 49 within 10%). The diameter is too long (median 0.88), so NETSTATE isn't measuring the longest possible line.
- **Width:** the best match is the **single cross-section through the middle** (median 1.03 on the cardinal axis, 29 of 49 within 10%). The full extent across the axis is too wide (median 0.90), and averages (area ÷ length, median cross-section) are too narrow for NETSTATE (medians 1.15–1.34, i.e. NETSTATE's figure is larger than the average width). Whether a cross-section includes gaps makes little difference.
- This is consistent with someone measuring a map with a ruler: length end to end, width across somewhere near the middle, rounded to 10 miles. It can't prove that, and a third of states still don't fit any method within 10% (e.g. Florida's 500 × 160 and Louisiana's 380 × 130 look like the length of the peninsula or the "boot" and the width of its narrow part).

### Infobox values: stored vs rendered

The infobox stores a miles and a km value for each dimension, but the rendered page shows miles **converted from the km value** (`Module:ConvertIB`), so the two can differ. In 26 of the 49 states with values, the rendered miles differ from the stored miles, usually by 1–5 mi from rounding, but by more where the stored km and mi disagree: Indiana stores 278 × 149 mi but displays 268 × 144; Louisiana's width 130 displays as 144; Washington's length 240 displays as 250; Massachusetts' 190 as 184. The comparisons in this document use the stored values unless they say otherwise.

Only four states cite a source for these values in the infobox: Kansas cites NETSTATE ("Kansas Geography from NETSTATE"); North Carolina cites a source labelled "Open Street Maps" whose URL is the osm4wiki Toolforge tool plotting the coordinates from Wikipedia's own "List of extreme points of U.S. states and territories" (accessed 2025-01-31), so it effectively cites another Wikipedia article, which WP:CIRCULAR doesn't allow; Texas cites the Texas Almanac (2008); and Michigan cites a PDF (ref name "MiB-pdf").

| State | Stored length × width | Rendered length × width | NETSTATE long × wide | Cited source (stored values) |
| --- | --- | --- | --- | --- |
| AL | 330 × 190 | 330 × 190 | 330 × 190 |  |
| AK | 1,420 × 2,261 | 1,420 × 2,261 | 1480 × 810 |  |
| AZ | 400 × 310 | 401 × 310 | 400 × 310 |  |
| AR | 240 × 270 | 240 × 270 | 260 × 240 |  |
| CA | 760 × 250 | 760 × 250 | 770 × 250 |  |
| CO | 280 × 380 | 280 × 380 | 380 × 280 |  |
| CT | 70 × 110 | 70 × 110 | 110 × 70 |  |
| DE | 96 × 30 | 96 × 30 | 100 × 30 |  |
| FL | 447 × 361 | 448 × 362 | 500 × 160 |  |
| GA | 298 × 229 | 300 × 230 | 300 × 230 |  |
| HI | 1,522 × — | 1,520 × — | — |  |
| ID | 479 × 305 | 479 × 305 | 479 × 305 |  |
| IL | 390 × 210 | 390 × 210 | 390 × 210 |  |
| IN | 278 × 149 | 268 × 144 | 270 × 140 |  |
| IA | — × — | — × — | 310 × 200 |  |
| KS | 210 × 400 | 210 × 400 | 400 × 210 | Kansas Geography from NETSTATE; netstate.com |
| KY | 397 × 187 | 400 × 188 | 380 × 140 |  |
| LA | 379 × 130 | 380 × 144 | 380 × 130 |  |
| ME | 320 × 205 | 320 × 210 | 320 × 190 |  |
| MD | 200 × 125 | 200 × 120 | 250 × 90 |  |
| MA | 190 × 115 | 184 × 114 | 190 × 50 |  |
| MI | 456 × 386 | 456 × 386 | 490 × 240 | MiB-pdf |
| MN | about 400 × 200–350 | 400 × 200–350 | 400 × 250 |  |
| MS | 340 × 170 | 339 × 171 | 340 × 170 |  |
| MO | 300 × 240 | 300 × 240 | 300 × 240 |  |
| MT | 255 × 630 | 250 × 631 | 630 × 280 |  |
| NE | 430 × 210 | 430 × 210 | 430 × 210 |  |
| NV | 492 × 322 | 489 × 322 | 490 × 320 |  |
| NH | 190 × 68 | 190 × 68 | 190 × 70 |  |
| NJ | 170 × 70 | 170 × 70 | 150 × 70 |  |
| NM | 371 × 344 | 370 × 343 | 370 × 343 |  |
| NY | 330 × 285 | 330 × 283 | 330 × 283 |  |
| NC | 503 × 191 | 500 × 191 | 500 × 150 | List of extreme points of US states and territories; auto |
| ND | 300 × 200 | 300 × 199 | 340 × 211 |  |
| OH | 220 × 220 | 221 × 221 | 220 × 220 |  |
| OK | 468 × 230 | 470 × 230 | 478 × 231 |  |
| OR | 360 × 400 | 360 × 400 | 360 × 261 |  |
| PA | 283 × 170 | 283 × 170 | 283 × 160 |  |
| RI | 48 × 37 | 48 × 37 | 40 × 30 |  |
| SC | 260 × 205 | 260 × 204 | 260 × 200 |  |
| SD | 380 × 210 | 380 × 210 | 380 × 210 |  |
| TN | 440 × 120 | 440 × 121 | 440 × 120 |  |
| TX | 801 × 773 | 801 × 773 | 790 × 660 | Environment; Texas Almanac-2008 |
| UT | 350 × 270 | 350 × 270 | 350 × 270 |  |
| VT | 160 × 80 | 160 × 81 | 160 × 80 |  |
| VA | 430 × 200 | 430 × 200 | 430 × 200 |  |
| WA | 240 × 360 | 250 × 360 | 360 × 240 |  |
| WV | 240 × 130 | 239 × 130 | 240 × 130 |  |
| WI | 311 × 260 | 315 × 265 | 310 × 260 |  |
| WY | 371.8 × 279 | 372 × 280 | 360 × 280 |  |

## Comparison with measured extents

Measured from the Census 1:500k land boundary (see `src/lib/boundaries`):

| Source | North–south | East–west |
| --- | --- | --- |
| Census land boundary (our data) | 397 km | 365 km |
| Including Lake Erie to the Canadian border (Wikidata extreme points; Commons `Data:Ohio.map`) | 436 km | 367 km |
| Wikipedia infobox | 355 km | 355 km |

Ohio's land reaches 41.98°N at the Pennsylvania line near Conneaut; the Census file clips at the shoreline correctly.

Across all states, the infobox values match "greatest north–south × east–west extent" within 5% for only 16 of 46 states (median difference 10%), with large outliers (California's length runs along its diagonal; for Minnesota, Louisiana and West Virginia the measured extent is 1.8–2× the infobox value, i.e. the infobox gives about half). See DECISIONS.md for the full comparison.

## Wikidata

- Ohio ([Q1397](https://www.wikidata.org/wiki/Q1397)) has northernmost/southernmost/easternmost/westernmost points (P1332–P1335), all without references. The northernmost point (42.33°N, 80.52°W) is in Lake Erie at the Ohio–Pennsylvania–Ontario corner, so these include water.
- Its geoshape (P3896) is [Data:Ohio.map](https://commons.wikimedia.org/wiki/Data:Ohio.map): a 55-point outline from Natural Earth Admin 1, also including Lake Erie.

## Where to ask

- [Template talk:Infobox U.S. state](https://en.wikipedia.org/wiki/Template_talk:Infobox_U.S._state): what the fields mean, and whether they can be sourced or defined.
- [WikiProject United States](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_United_States) and its [state-level projects](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_United_States/State-level_WikiProjects) (the old WikiProject U.S. states redirects there), e.g. [WikiProject Ohio](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_Ohio).
- [WikiProject Geography](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_Geography); on Wikidata, [WikiProject Country subdivision](https://www.wikidata.org/wiki/Wikidata:WikiProject_Country_subdivision).

## Proposing an Update

- The current definitions on the 50 states are from varied places and methods. Some are from NETSTATE, while others are from various almanacs or other sources, including an indirect self-reference. They should be more consistently defined, correctly sourced, and the measurements should be replicatible.
- WP:CALC allows routine calculations from sourced data. This could include using the N,S,E,W-most lattidudes and longitudes and calculating their distance.
  - Something clever, even it matches NETSTATE and is relatively easy to calculate, would likely count as original research. For instance: "Width across the main axis at the midpoint".
  - A published secondary source might be preferable, if one exists.
  - Some choices are unavoidable:
    - Whether to include water or not (Maintainer's choice: not)
    - How to calculate the East-West dimension
      - The issue is that we want the largest "legitimate" width, which might vary by state. Averages won't work. Picking the max of multiple metrics risks the worst behavior of each method. Picking the second best of multiple metrics risks skipping an actually good definition. A per-state human choice risks accusation of original research or bias. Even with an automated choice between multiple rules, the choice of where those rules are applied could be difficult to justify.
      - Candidate: Place a line at every lattitude and pick the largest, including any portion of that line that might pass outside of the state. (Maintainer's choice)
      - Candidate: A pair of longitudes have a distance that varies by lattitude. Pick longitudes by east and west-most extents, then measure halfway between north- and south-most lattitudes.
      - Candidate: Something that is more shape-aware and might "round off" small things in a corner or where the width doesn't represent width at any given longitude. For instance, Missouri, Florida, and California are sort of diagonal. Anything that tries to round off of any side risks missing a the reasonable width definition. For instance, Oklahoma's panhandle makes a lot of sense to include, even though it isn't used for most of the north-south length.
    - Which exact data to use: TIGER or cartographic files (Maintainer's choice: higher detail)
    - Level of rounding (Maintainer's choice: nearest mile and nearest kilometer)
- Process
  - Draft a propoal as a separate .md file
  - Get agreement: propose method on `Template talk:Infobox U.S. state` and notify `WikiProject United States`. Use table(s) of knowledge, options, etc.
  - Make edits manually

## Open questions

- Which edits replaced NETSTATE's values in the states that no longer match, and what sources did they use? Running the script over those states would show this.
- Where did NETSTATE get its figures? Its pages don't cite sources for dimensions; older almanacs are a likely origin.
- Are similar properties on info boxes for counties in the US? What about territories in other large countries? If so, how are they calculated?
- Are there existing, durablely accessible secondary sources of good quality and clear methodology?

## Appendix: timeline of relevant edits and discussions

Timestamps are UTC from the page histories. "rev" links open the diff for that revision.

| Date | Page | Who | What | Link |
| --- | --- | --- | --- | --- |
| 2001-11-09 | NETSTATE Ohio geography | — | Earliest Wayback capture; already "220 miles long and 220 miles wide at its most distant points" | [capture](https://web.archive.org/web/20011109000000/http://www.netstate.com/states/geography/oh_geography.htm) |
| 2003-02-01 to 2003-02-07 | All 50 state articles | Sfmontyo | Overview tables with width, length, lat/long ranges and elevations added to every state ("Finally done with adding overview tables to all 50 states", Wyoming, 2003-02-07 00:24) | [contributions](https://en.wikipedia.org/wiki/Special:Contributions/Sfmontyo) |
| 2003-02-04 18:41 | Colorado | Sfmontyo | Colorado's measurements added, in km (identified in the 2005 discussion) | [rev 642007](https://en.wikipedia.org/w/index.php?title=Colorado&diff=642007&oldid=641913) |
| 2003-02-06 22:03 | Ohio | Sfmontyo | `Width 355 km`, `Length 355 km` added | [rev 648008](https://en.wikipedia.org/w/index.php?diff=648008&oldid=prev) |
| 2003-02 (around 2003-02-19) | Wikipedia:WikiProject U.S. states | Sfmontyo and others | State template defines width/length as "the greatest width/length of the state" | [archive](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_U.S._states/Archive1) |
| 2004-09-07 | Ohio | Ed g2s | Table converted to `Template:US state` (`Width = 355`) | [rev 5705358](https://en.wikipedia.org/w/index.php?diff=5705358&oldid=prev) |
| 2004-12-08 | Minnesota | Rick Block | Converted to `Template:US state`; first template width/length fields | [rev 8261161](https://en.wikipedia.org/w/index.php?diff=8261161&oldid=prev) |
| 2005-04-11 to 2005-04-28 | WikiProject talk, "width, length, mean elevation" | Rick Block, Gene Nygaard | Figures traced to Sfmontyo; source unknown; NETSTATE proposed (2005-04-28 04:28) | [Archive 2](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive_2) |
| 2006-01-19 19:29 | same thread | MJCdetroit | Filled in the thread's width/length/mean-elevation table from NETSTATE "for lack of a better one" | [Archive 2](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive_2) |
| 2006-05-05 | Ohio | MJCdetroit | Added miles `WidthUS = 220`, `LengthUS = 220` ("Infobox and conversions per WP:MOSNUM") | [rev 51697280](https://en.wikipedia.org/w/index.php?diff=51697280&oldid=prev) |
| 2007-10-07 06:50 | WikiProject talk, "Source for latitude and longitude?" | SEWilco | "probably come from United States Geological Survey data"; no source found | [Archive 1](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive1#Source_for_latitude_and_longitude?) |
| 2019-08-19 | Ohio | TerraCyprus | Parameters renamed to `width_mi`/`width_km`; values unchanged | [rev 911601591](https://en.wikipedia.org/w/index.php?diff=911601591&oldid=prev) |
| 2005 to 2023 | Iowa | various | Values present (`Width = 320`, `Length = 500` in 2005; later `LengthUS = 199`, `310`, `width_mi = 200`, then `240`) with labels swapped several times | — |
| 2023-07-28 | Iowa | Anastasia270 | `width_mi` (240) and the other dimension values blanked, no edit summary; the empty fields were removed by 2026 | [rev 1167623428](https://en.wikipedia.org/w/index.php?diff=1167623428&oldid=prev) |
