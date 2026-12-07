# Wikipedia's state dimensions

Research notes on where the "Length" and "Width" in Wikipedia's US state infoboxes come from (e.g. Ohio: 220 mi / 355 km each way), and whether they can be reproduced as a metric. The summary and decision are in [DECISIONS.md](../DECISIONS.md) ("Wikipedia's state dimensions"); this file keeps the details and the trail.

State counts used below:

- **NETSTATE:** pages for all 50 states; 49 give two figures (Hawaii gives only the island chain's length).
- **Wikipedia infoboxes** (captured 2026-12-01): 49 states have values (Iowa has none); 47 have two plain numbers (Hawaii has a length only; Minnesota has "about 400" and a range).
- **Both, comparable as two plain numbers:** 47 (all but Hawaii, Iowa and Minnesota).
- **Measured** (Census 1:500k): all 50.

## Tools

- **[WikiBlame](https://wikipedia.ramselehof.de/wikiblame.php)** and **[XTools Blame](https://xtools.wmcloud.org/blame)** find the revision that added a given piece of text. Both work well when the text was added once and kept.
- **[scripts/research/wiki_dimension_history.py](../scripts/research/wiki_dimension_history.py)** (this repo) does the same for the infobox fields specifically, handling the parameter renames over the years (`Template:US state` used `Width`/`Length` for km and `WidthUS`/`LengthUS` for miles; today's template uses `width_km`/`width_mi`). The 2003 hand-written tables aren't template parameters, so for those it finds the first template field, not the original edit. It fetches the revision list once, then binary-searches revision contents, so an article with ~6,000 revisions needs about 15 content fetches per question. Run with `python3 scripts/research/wiki_dimension_history.py Ohio Colorado …`.
  - Binary search assumes a value appears once and stays. Vandalism that was reverted can break that assumption in the middle of the history. The script searches for the newest revision where the value differs from today's, so it reliably finds the edit that set the _current_ value; for older history, check the result by hand.
- **[scripts/research/netstate_compare.py](../scripts/research/netstate_compare.py)** (this repo) produces the tables below: NETSTATE's figures (from 2005 Wayback captures) vs measured extents, the current infobox values (stored and rendered), and the length/width method experiment. Downloads are cached in `.cache/research/`. Run with `python3 scripts/research/netstate_compare.py > out.md`; add `--detail` to run the method experiment on the 1:500k boundaries (slower).

## Ohio: full history of 355 km / 220 mi

| Date | Revision | Editor | Change |
| --- | --- | --- | --- |
| 2003-02-06 | [648008](https://en.wikipedia.org/w/index.php?diff=648008&oldid=prev) | Sfmontyo | Added a hand-written overview table: `Width 355 km`, `Length 355 km`, latitude 38°27'N to 41°58'N, longitude 80°32'W to 84°49'W, elevation highest 472 m, mean 260 m, lowest 139 m. Summary: "added lat, long and elevations". No source given. |
| 2004-09-07 | [5705358](https://en.wikipedia.org/w/index.php?diff=5705358&oldid=prev) | Ed g2s | Converted the table to `Template:US state`: `Width = 355`, `Length = 355` (km). |
| 2006-05-05 | [51697280](https://en.wikipedia.org/w/index.php?diff=51697280&oldid=prev) | MJCdetroit | Added miles: `WidthUS = 220`, `LengthUS = 220`. Summary: "Infobox and conversions per WP:MOSNUM". 220 is NETSTATE's figure; converting 355 km would give 221 (see below). |
| 2019-08-19 | [911601591](https://en.wikipedia.org/w/index.php?diff=911601591&oldid=prev) | TerraCyprus | Renamed to the standard `width_mi = 220`, `width_km = 355` (and length). Values unchanged. |

The article currently _displays_ 221 mi (355 km), but the stored value is still `width_mi = 220`: the infobox passes both values to [`Module:ConvertIB`](https://en.wikipedia.org/wiki/Module:ConvertIB), which shows miles converted from the km value (355 km = 220.6 mi). So 221 is a display effect, not an edit.

So the number goes back to one unsourced edit in February 2003, and that edit's data matches NETSTATE (below). NETSTATE gives 220 mi; 220 mi is 354 km, which the 2003 edit gives as 355 km (rounded to 5 km). The 2006 miles, 220, match NETSTATE directly rather than a conversion of 355 km, which fits MJCdetroit having used NETSTATE a few months earlier (see the 2005 discussion below). For how 355 km compares with Ohio's measured extents and Wikidata's coordinates, see [Ohio measured extents](#ohio) and [Wikidata](#wikidata).

### The 2003 edit

- Sfmontyo added overview tables with width and length to **all 50 state articles between 2003-02-01 and 2003-02-07** ("Finally done with adding overview tables to all 50 states", Wyoming, 2003-02-07). No edit summary or talk-page post from that period names a source for width and length. A 2007 thread, ["Source for latitude and longitude?"](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive1#Source_for_latitude_and_longitude?) on the WikiProject talk archive, also went unanswered beyond "The boundary coordinates probably come from United States Geological Survey data" (SEWilco, 7 October 2007).
- The WikiProject U.S. states structure page from early 2003 ([Archive1, "Structure"](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_U.S._states/Archive1#Structure)), which lists Sfmontyo as a participant, defines the fields as **"the greatest width of the state"** and **"the greatest length of the state"**. The archive doesn't show whether that text was written before or after the tables were added.
- Sfmontyo's Ohio table gives latitude 38°27'N to 41°58'N, which spans 3°31', about **391 km**, so its 355 km "length" doesn't follow from its own coordinates. Its longitude range, 80°32'W to 84°49'W, spans about 365 km at 40°N, also not 355.
- The source is almost certainly NETSTATE; see the next section.

## The source: NETSTATE

NETSTATE (netstate.com) was a state-facts website. It's offline now: HTTPS doesn't connect and HTTP returns 404 for its pages (checked 2026-12-01). The Wayback Machine has yearly captures of its Ohio geography page from 2001-11-09 to 2026-05-16, e.g. [the 2001 capture](https://web.archive.org/web/20011109000000/http://www.netstate.com/states/geography/oh_geography.htm).

- **The 2001 capture predates the 2003 Wikipedia edit and matches every figure in it:**
  - "Longitude: 80° 32' W to 84° 49' W" and "Latitude: 38° 27' N to 41° 58' N", word for word as Wikipedia had them.
  - "Ohio is 220 miles long and 220 miles wide at its most distant points" (220 mi = 354 km, given as 355).
  - Elevations: highest 1,549 ft (472 m), mean 850 ft (259 m, Wikipedia's 260), lowest 455 ft (139 m). Wikipedia had 472, 260 and 139 m.
- **The 2005 WikiProject discussion** ([Archive 2, "units in the infoboxes"](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive_2#units_in_the_infoboxes)) started from a request to show miles alongside km. Rick Block asked whether NETSTATE was "a good enough source" (2005-04-28). Gene Nygaard replied that whoever added the figures "started out with the figures in miles and feet, and converted them--incorrectly in most cases", and asked what "width" and "length" even mean for Florida, Alaska or Hawaii. Rick Block then traced Colorado's figures to Sfmontyo's 2003 edit ([rev 642007](https://en.wikipedia.org/w/index.php?title=Colorado&diff=642007&oldid=641913)), which added them in km, without finding a source. In January 2006, MJCdetroit filled in the thread's table of width, length and mean elevation from NETSTATE "for lack of a better one", and in May 2006 the same editor added Ohio's miles (`WidthUS = 220`, [51697280](https://en.wikipedia.org/w/index.php?diff=51697280&oldid=prev)). So both the 2003 km values and the 2006 miles trace to NETSTATE. (A separate, unanswered June 2005 post by Rick Block, "width, length, mean elevation", asks the same question.)
- **NETSTATE's own method is unstated.** Only 8 of its 50 geography pages describe the figures at all, as "at its most distant points" (AL, CA, FL, MA, MI, OH, PA, TX); Oklahoma's heading says "Greatest Length x Width"; the rest just say "long" and "wide", some with "about". Its values are rounded: 89 of the 99 figures in its 2005 pages are multiples of 10 miles. Its "long" is the longer dimension, not a fixed direction (Colorado: "380 miles long and 280 miles wide").
- **Comparison with today's infoboxes** (stored values; see the state counts above): of the 47 comparable states, 18 still match NETSTATE exactly in either order (AL, AZ, CO, CT, ID, IL, KS, MO, MS, NE, OH, SD, TN, UT, VA, VT, WA, WV). Of the 3 that can't be compared, Minnesota's `length_mi = about 400` and `width_mi = 200–350` agree with NETSTATE's 400 × 250. Some of the rest differ only by a unit round trip: Georgia stores 480 × 370 km, and its 298 × 229 mi are those km converted back (NETSTATE: 300 × 230). Others look like replacements from other sources, not yet traced (Delaware 96 × 30 vs NETSTATE 100 × 30; Pennsylvania 283 × 170 vs 283 × 160; Oklahoma 468 × 230 vs 478 × 231). A few differ a lot (Alaska's width 2,261 mi vs NETSTATE 810; Florida 447 × 361 vs 500 × 160).

### How NETSTATE's figures relate to measured extents

NETSTATE pages also give each state's latitude and longitude range, so its dimensions can be checked against both its own coordinates and our measurement (Census 1:500k land boundary; north–south = latitude span × 69.05 mi/°, east–west = longitude span × 69.17 mi/° × cos(middle latitude)).

- **Its coordinates are accurate:** the extents implied by its own latitude/longitude ranges agree with our measurement within 3% for 41 of 50 states north–south and 40 of 50 east–west (35 of 50 in both; median ratio 0.999 north–south, 0.998 east–west).
- **Its dimensions weren't computed from those coordinates with a wrong formula.** Measuring east–west with equator-length degrees (ignoring cos(latitude)) would overstate widths by about 10% in Florida, 30% at 40°N and 50% along the northern border (about 2× in Alaska). No state's figures follow that pattern; the only near-fits are coincidences (Arizona's uncorrected east–west span, about 400 mi, happens to equal its north–south figure, not its 310 mi east–west one; Florida's 500 is about as close to the correct width as to the uncorrected one).
- **Its longer dimension usually matches the true extent; its shorter one is often too small.** Each NETSTATE figure is paired with a measured direction (see the caveat below), then grouped by whether that direction is the state's longer or shorter measured side. Longer side: median ratio 0.99, 38 of 49 within 10%. Shorter side: median ratio 0.91, and 21 of 49 more than 10% short (California 250 vs 566 mi, West Virginia 130 vs 265, Michigan 240 vs 392, Missouri 240 vs 362). The shortfall happens whichever way the shorter side runs: north–south in 28 states (median 0.93, 10 more than 10% short), east–west in 21 (median 0.87, 11 short).
- This fits "length" being the longest dimension (sometimes along the state's main axis, e.g. California's 770 mi diagonal) and "width" being a typical width across it, not the full bounding extent. NETSTATE doesn't say.
- Caveat: most pages say only "long" and "wide", so each pair was assigned to north–south/east–west by whichever order fits the measured extents best (marked * where the page states the direction: Oklahoma and Pennsylvania). That pairing can put NETSTATE's longer figure on the shorter measured side, as for Alaska, Missouri, Rhode Island and West Virginia.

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
- The table uses the 1:500k boundaries (`--detail`). The faster default, the simplified display outlines (`public/data/states-display.topo.json`), gives medians within 0.02 and counts within 1 of these, and the Census 1:20m file gave medians within 0.03 and counts within 2, so outline detail doesn't change the findings.

The longer NETSTATE figure is compared with each axis's length, the shorter with each width method. Ratio is NETSTATE ÷ method; NETSTATE rounds to 10 mi.

| Axis | Quantity | NETSTATE figure | Median ratio | Within 10% | Within 10 mi |
| --- | --- | --- | --- | --- | --- |
| cardinal | length | longer | 0.98 | 39/49 | 22/49 |
| cardinal | full extent across axis | shorter | 0.90 | 24/49 | 19/49 |
| cardinal | area ÷ length | shorter | 1.31 | 11/49 | 4/49 |
| cardinal | median cross-section (inside only) | shorter | 1.15 | 20/49 | 16/49 |
| cardinal | median cross-section (entry to exit) | shorter | 1.15 | 21/49 | 17/49 |
| cardinal | cross-section at middle (inside only) | shorter | 1.04 | 29/49 | 22/49 |
| cardinal | cross-section at middle (entry to exit) | shorter | 1.03 | 29/49 | 24/49 |
| min-rect | length | longer | 0.98 | 37/49 | 19/49 |
| min-rect | full extent across axis | shorter | 0.90 | 25/49 | 21/49 |
| min-rect | area ÷ length | shorter | 1.34 | 10/49 | 4/49 |
| min-rect | median cross-section (inside only) | shorter | 1.19 | 19/49 | 16/49 |
| min-rect | median cross-section (entry to exit) | shorter | 1.19 | 20/49 | 18/49 |
| min-rect | cross-section at middle (inside only) | shorter | 1.07 | 25/49 | 22/49 |
| min-rect | cross-section at middle (entry to exit) | shorter | 1.04 | 26/49 | 23/49 |
| diameter | length | longer | 0.88 | 17/49 | 10/49 |
| diameter | full extent across axis | shorter | 0.71 | 5/49 | 1/49 |
| diameter | area ÷ length | shorter | 1.47 | 0/49 | 2/49 |
| diameter | median cross-section (inside only) | shorter | 1.37 | 10/49 | 9/49 |
| diameter | median cross-section (entry to exit) | shorter | 1.35 | 10/49 | 9/49 |
| diameter | cross-section at middle (inside only) | shorter | 1.02 | 17/49 | 8/49 |
| diameter | cross-section at middle (entry to exit) | shorter | 1.01 | 16/49 | 8/49 |

Findings:

- **Length:** NETSTATE's longer figure matches the full extent along the cardinal or min-rect axis (median 0.98, 37–39 of 49 within 10%). The diameter is too long (median 0.88), so NETSTATE isn't measuring the longest possible line.
- **Width:** the best match is the **single cross-section through the middle** (median 1.03–1.04 on the cardinal axis, 29 of 49 within 10%). The full extent across the axis is too wide (median 0.90 on cardinal and min-rect), and averages (area ÷ length, median cross-section) are too narrow for NETSTATE (medians 1.15–1.34 on cardinal and min-rect, 1.35–1.47 on diameter; NETSTATE's figure is larger than the average width). Whether a cross-section includes gaps makes little difference.
- This is consistent with someone measuring a map with a ruler: length end to end, width across somewhere near the middle, rounded to 10 miles. It can't prove that. Even the best method misses 20 of 49 states by more than 10%. Allowing any axis and any width method per state, 9 states' shorter figure still fits none (DE, FL, KY, MI, MN, NH, NC, RI, VT), and for 14 no single axis fits both figures (those 9 plus AK, CA, MO, NY, OH). Florida's 500 × 160, for example, looks like the length and width of the peninsula alone.

## Current Wikipedia infoboxes

### Stored vs rendered

The infobox stores a miles and a km value for each dimension. Where both are plain numbers, the rendered page shows miles **converted from the km value** ([`Module:ConvertIB`](https://en.wikipedia.org/wiki/Module:ConvertIB)), so the two can differ. Pennsylvania stores no km, so its stored miles are shown; Missouri's km fields are `{{convert}}` of its miles, so they always agree. In 26 of the 49 states with values, a stored number renders differently (27 counting Minnesota's "about 400" shown as 400). Most differences are 1–5 mi: rounding in the conversion (Georgia, Kentucky, North Carolina) or km and mi that were rounded separately (Nevada, Wisconsin). Bigger ones are where the stored km and mi disagree: Indiana stores 278 × 149 mi but 432 × 232 km, so it displays 268 × 144; Louisiana's width is 130 mi but 231 km (displays 144); Washington's length 240 mi but 400 km (displays 250); Massachusetts' length 190 mi but 296 km (displays 184). The comparisons in this document use the stored miles unless they say otherwise.

Only four states cite a source for these values in the infobox: Kansas cites NETSTATE ("Kansas Geography from NETSTATE"); North Carolina cites a source labelled "Open Street Maps" whose URL is the osm4wiki Toolforge tool plotting the coordinates from Wikipedia's own "List of extreme points of U.S. states and territories" (accessed 2025-01-31), so it effectively cites another Wikipedia article, which WP:CIRCULAR doesn't allow; Texas cites the Texas Almanac's "Environment" page (2008); and Michigan cites _Michigan in Brief_ (Library of Michigan, PDF archived 2006).

| State | Stored mi, length × width | Stored km, length × width | Rendered mi, length × width | NETSTATE long × wide (mi) | Cited source |
| --- | --- | --- | --- | --- | --- |
| AL | 330 × 190 | 531 × 305 | 330 × 190 | 330 × 190 |  |
| AK | 1,420 × 2,261 | 2,285 × 3,639 | 1,420 × 2,261 | 1480 × 810 |  |
| AZ | 400 × 310 | 645 × 500 | 401 × 310 | 400 × 310 |  |
| AR | 240 × 270 | 386 × 435 | 240 × 270 | 260 × 240 |  |
| CA | 760 × 250 | 1,220 × 400 | 760 × 250 | 770 × 250 |  |
| CO | 280 × 380 | 451 × 612 | 280 × 380 | 380 × 280 |  |
| CT | 70 × 110 | 113 × 177 | 70 × 110 | 110 × 70 |  |
| DE | 96 × 30 | 154 × 48 | 96 × 30 | 100 × 30 |  |
| FL | 447 × 361 | 721 × 582 | 448 × 362 | 500 × 160 |  |
| GA | 298 × 229 | 480 × 370 | 300 × 230 | 300 × 230 |  |
| HI | 1,522 × — | 2,450 × — | 1,520 × — | — |  |
| ID | 479 × 305 | 771 × 491 | 479 × 305 | 479 × 305 |  |
| IL | 390 × 210 | 628 × 338 | 390 × 210 | 390 × 210 |  |
| IN | 278 × 149 | 432 × 232 | 268 × 144 | 270 × 140 |  |
| IA | — × — | — × — | — × — | 310 × 200 |  |
| KS | 210 × 400 | 340 × 640 | 210 × 400 | 400 × 210 | Kansas Geography from NETSTATE |
| KY | 397 × 187 | 640 × 302 | 400 × 188 | 380 × 140 |  |
| LA | 379 × 130 | 610 × 231 | 380 × 144 | 380 × 130 |  |
| ME | 320 × 205 | 515 × 330 | 320 × 210 | 320 × 190 |  |
| MD | 200 × 125 | 320 × 200 | 200 × 120 | 250 × 90 |  |
| MA | 190 × 115 | 296 × 184 | 184 × 114 | 190 × 50 |  |
| MI | 456 × 386 | 734 × 621 | 456 × 386 | 490 × 240 | Michigan in Brief: Information About the State of Michigan, Library of Michigan |
| MN | about 400 × 200–350 | 640 × 320–560 | 400 × 200–350 | 400 × 250 |  |
| MS | 340 × 170 | 545 × 275 | 339 × 171 | 340 × 170 |  |
| MO | 300 × 240 | (300 mi converted) × (240 mi converted) | 300 × 240 | 300 × 240 |  |
| MT | 255 × 630 | 410 × 1,015 | 250 × 631 | 630 × 280 |  |
| NE | 430 × 210 | 690 × 340 | 430 × 210 | 430 × 210 |  |
| NV | 492 × 322 | 787 × 519 | 489 × 322 | 490 × 320 |  |
| NH | 190 × 68 | 305 × 110 | 190 × 68 | 190 × 70 |  |
| NJ | 170 × 70 | 273 × 112 | 170 × 70 | 150 × 70 |  |
| NM | 371 × 344 | 596 × 552 | 370 × 343 | 370 × 343 |  |
| NY | 330 × 285 | 530 × 455 | 330 × 283 | 330 × 283 |  |
| NC | 503 × 191 | 810 × 307 | 500 × 191 | 500 × 150 | List of extreme points of US states and territories, Open Street Maps |
| ND | 300 × 200 | 482 × 321 | 300 × 199 | 340 × 211 |  |
| OH | 220 × 220 | 355 × 355 | 221 × 221 | 220 × 220 |  |
| OK | 468 × 230 | 756 × 370 | 470 × 230 | 478 × 231 |  |
| OR | 360 × 400 | 580 × 640 | 360 × 400 | 360 × 261 |  |
| PA | 283 × 170 | — × — | 283 × 170 | 283 × 160 |  |
| RI | 48 × 37 | 77 × 60 | 48 × 37 | 40 × 30 |  |
| SC | 260 × 205 | 420 × 328 | 260 × 204 | 260 × 200 |  |
| SD | 380 × 210 | 610 × 340 | 380 × 210 | 380 × 210 |  |
| TN | 440 × 120 | 710 × 195 | 440 × 121 | 440 × 120 |  |
| TX | 801 × 773 | 1,289 × 1,244 | 801 × 773 | 790 × 660 | Environment, Texas Almanac |
| UT | 350 × 270 | 560 × 435 | 350 × 270 | 350 × 270 |  |
| VT | 160 × 80 | 260 × 130 | 160 × 81 | 160 × 80 |  |
| VA | 430 × 200 | 690 × 320 | 430 × 200 | 430 × 200 |  |
| WA | 240 × 360 | 400 × 580 | 250 × 360 | 360 × 240 |  |
| WV | 240 × 130 | 385 × 210 | 239 × 130 | 240 × 130 |  |
| WI | 311 × 260 | 507 × 427 | 315 × 265 | 310 × 260 |  |
| WY | 371.8 × 279 | 599 × 451 | 372 × 280 | 360 × 280 |  |

### Values vs measured extents

#### Ohio

North–south is the latitude span; east–west is the longitude span at the middle latitude, both on a sphere.

| Source                                                         | North–south | East–west |
| -------------------------------------------------------------- | ----------- | --------- |
| Census 1:500k land boundary (our data)                         | 397 km      | 365 km    |
| Wikidata extreme points (includes Lake Erie)                   | 436 km      | 365 km    |
| Commons `Data:Ohio.map` (55-point outline, includes Lake Erie) | 434 km      | 365 km    |
| Wikipedia infobox                                              | 355 km      | 355 km    |

The north–south difference is Lake Erie. Wikidata's northernmost point is in the lake at the Canadian border (42.33°N; coordinates and map details under [Wikidata](#wikidata)), while Ohio's northernmost land is at the Pennsylvania line near Conneaut (41.98°N), which the Census file includes, so the land figure isn't cut short. East–west is the same in all three. The infobox's 355 km ([Ohio edit history](#ohio-full-history-of-355-km--220-mi)) is below every version.

#### All states

Stored infobox miles vs the measured north–south × east–west extent, for the 47 states with two plain numbers. Each pair is assigned to north–south/east–west the same way as the NETSTATE table (the order with the smaller total error), and a state's difference is that of its worse side: median 9%; 16 within 5%, 25 within 10%. The largest differences:

- California's 760 mi length runs along its diagonal (north–south extent is 654 mi), and its 250 mi width is under half the 566 mi east–west extent.
- Louisiana's 130 mi is about half its 282 mi north–south extent (2.2×), and West Virginia's 130 mi about half its 265 mi east–west extent (2.0×).
- Missouri's 240 mi vs 362 mi east–west (1.5×); New Hampshire's 68 mi vs 97; Delaware's 30 vs 40; Florida's 361 vs 465; Oregon's 360 vs 297 north–south.
- Minnesota (not in the 47) gives a width range, 200–350 mi; its east–west extent is 369 mi.

## Wikidata

- Ohio ([Q1397](https://www.wikidata.org/wiki/Q1397)) has northernmost/southernmost/easternmost/westernmost points (P1332–P1335), all without references: north 42.33°N 80.52°W, in Lake Erie at the Ohio–Pennsylvania–Ontario corner, so these include water; south 38.40°N 82.55°W; east 40.00°N 80.52°W; west 39.11°N 84.82°W. Those give the [436 × 365 km above](#ohio).
- Its geoshape (P3896) is [Data:Ohio.map](https://commons.wikimedia.org/wiki/Data:Ohio.map): a 55-point outline from Natural Earth Admin 1, also including Lake Erie.

## Where to ask

- [Template talk:Infobox U.S. state](https://en.wikipedia.org/wiki/Template_talk:Infobox_U.S._state): what the fields mean, and whether they can be sourced or defined.
- [WikiProject United States](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_United_States) and its [state-level projects](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_United_States/State-level_WikiProjects) (the old WikiProject U.S. states redirects there), e.g. [WikiProject Ohio](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_Ohio).
- [WikiProject Geography](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_Geography); on Wikidata, [WikiProject Country subdivision](https://www.wikidata.org/wiki/Wikidata:WikiProject_Country_subdivision).

## Proposing an Update

- The current definitions on the 50 states are from varied places and methods. Most trace to NETSTATE; four cite a source (NETSTATE, the Texas Almanac, the _Michigan in Brief_ booklet, and an indirect self-reference to another Wikipedia article), and the sources of the rest are untraced. They should be more consistently defined, correctly sourced, and the measurements should be replicable.
- WP:CALC allows routine calculations from sourced data. This could include using the N,S,E,W-most latitudes and longitudes and calculating their distance.
  - Something clever, even it matches NETSTATE and is relatively easy to calculate, would likely count as original research. For instance: "Width across the main axis at the midpoint".
  - A published secondary source might be preferable, if one exists.
  - Some choices are unavoidable:
    - Whether to include all water, inland water, oceanic water, or follow the cartographic map's choices (generally: excludes great lakes and oceans). It matters: Ohio is 397 km north–south on land and 436 km to the Canadian border in Lake Erie. (Maintainer's choice: cartographic, since most people look at maps that show land boundaries. Personally, I think of the water as a "bonus" off of the shoreline, since coastal waters almost always are defined roughly by the coast and then competing claims. Existing precedent exists for showing area including and excluding water in the infobox. Some states have 3mi vs 9mi off shore of ocean territory.)
    - How to calculate the East-West dimension
      - The issue is that we want the largest "legitimate" width, which might vary by state. Averages won't work. Picking the max of multiple metrics risks the worst behavior of each method. Picking the second best of multiple metrics risks skipping an actually good definition. A per-state human choice risks accusation of original research or bias. Even with an automated choice between multiple rules, the choice of where those rules are applied could be difficult to justify.
      - Candidate: Place a line at every latitude and pick the largest, including any portion of that line that might pass outside of the state. (Maintainer's choice)
        - Note on WP:CALC: "the longest east–west line across the state" is a plain reading of the old WikiProject definition, "the greatest width of the state", with no tuning or per-state judgment, which is a better case for routine calculation than the midpoint width (chosen because it matched NETSTATE). The proposal should still say so explicitly, since computing it needs GIS data rather than four published coordinates.
      - Candidate: A pair of longitudes have a distance that varies by latitude. Pick longitudes by east and west-most extents, then measure halfway between north- and south-most latitudes. (This is what this app's 3D width uses.)
      - Candidate: Something that is more shape-aware and might "round off" small things in a corner or where the width doesn't represent width at any given latitude. For instance, Missouri, Florida, and California are sort of diagonal. Anything that tries to round off of any side risks missing a reasonable width definition. For instance, Oklahoma's panhandle makes a lot of sense to include, even though it isn't used for most of the north-south length.
    - Which exact data to use: TIGER or cartographic files (Maintainer's choice: highest detail that excludes water: 1:500k cartographic file, unless TIGER is clipped with Census water layers)
    - Level of rounding (Maintainer's choice: nearest mile and nearest kilometer)
- Process
  - Draft a proposal as a separate .md file
  - Get agreement: propose method on `Template talk:Infobox U.S. state` and notify `WikiProject United States`. Use table(s) of knowledge, options, etc.
  - Make edits manually
  - Note: it's possible that even raising the topic will cause the fields to be dropped from the info table. The fact that nobody noticed the errors in general for so long might be used as proof of this. On the other hand, a general idea of a state's size makes a lot of sense to keep there, at least to me.
    - Approach in proposal: Default to updating the field values using a defined method. Alternatives are removing the fields and adding missing sources when it matches a known source or stating it is unknown.

## Open questions

- Which edits replaced NETSTATE's values in the states that no longer match, and what sources did they use? Running `wiki_dimension_history.py` over those states would show this. Delaware, Oklahoma, Pennsylvania and Alaska's 2,261 mi width are good first cases.
- Where did Minnesota's width range (200–350 mi) come from?
- Did Sfmontyo round NETSTATE's miles to 5 km in every state, as for Ohio (220 mi → 355 km)? Colorado's 2003 edit (rev 642007) would be a quick check.
- Where did NETSTATE get its figures? Its pages don't cite sources for dimensions; older almanacs are a likely origin.
- Are similar properties on info boxes for counties in the US? What about territories in other large countries? If so, how are they calculated?
- Are there existing, durably accessible secondary sources of good quality and clear methodology?

## Appendix: timeline of relevant edits and discussions

Timestamps are UTC from the page histories. "rev" links open the diff for that revision.

| Date | Page | Who | What | Link |
| --- | --- | --- | --- | --- |
| 2001-11-09 | NETSTATE Ohio geography | — | Earliest Wayback capture; already "220 miles long and 220 miles wide at its most distant points" | [capture](https://web.archive.org/web/20011109000000/http://www.netstate.com/states/geography/oh_geography.htm) |
| 2003-02-01 to 2003-02-07 | All 50 state articles | Sfmontyo | Overview tables with width, length, lat/long ranges and elevations added to every state ("Finally done with adding overview tables to all 50 states", Wyoming, 2003-02-07 00:24) | [contributions](https://en.wikipedia.org/wiki/Special:Contributions/Sfmontyo) |
| 2003-02-04 18:41 | Colorado | Sfmontyo | Colorado's measurements added, in km (traced by Rick Block in the 2005 discussion) | [rev 642007](https://en.wikipedia.org/w/index.php?title=Colorado&diff=642007&oldid=641913) |
| 2003-02-06 22:03 | Ohio | Sfmontyo | `Width 355 km`, `Length 355 km` added | [rev 648008](https://en.wikipedia.org/w/index.php?diff=648008&oldid=prev) |
| 2003-02 (around 2003-02-19; not confirmed) | Wikipedia:WikiProject U.S. states | Sfmontyo and others | Structure page defines width/length as "the greatest width/length of the state" | [archive](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_U.S._states/Archive1#Structure) |
| 2004-09-07 | Ohio | Ed g2s | Table converted to `Template:US state` (`Width = 355`) | [rev 5705358](https://en.wikipedia.org/w/index.php?diff=5705358&oldid=prev) |
| 2004-12-08 | Minnesota | Rick Block | Minnesota converted to `Template:US state`, giving it template width/length fields (Ohio's conversion, above, was earlier) | [rev 8261161](https://en.wikipedia.org/w/index.php?diff=8261161&oldid=prev) |
| 2005 to 2023 | Iowa | various | Values present (`Width = 320`, `Length = 500` in 2005; later `LengthUS = 199`, `310`, `width_mi = 200`, then `240`) with labels swapped several times; sampled by year, individual edits not traced | — |
| 2005-04-11 to 2005-04-29 | WikiProject talk, "units in the infoboxes" | Rick Block, Gene Nygaard | Rick Block asks whether NETSTATE is good enough (2005-04-28 04:28); Gene Nygaard says the figures were converted from miles, mostly incorrectly; Rick Block traces Colorado to Sfmontyo, source unknown (2005-04-29 14:25) | [Archive 2](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive_2#units_in_the_infoboxes) |
| 2005-06-16 02:46 | WikiProject talk, "width, length, mean elevation" | Rick Block | Asks where the figures came from; no replies | [Archive 2](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive_2#width,_length,_mean_elevation) |
| 2006-01-19 19:29 | "units in the infoboxes" thread | MJCdetroit | Filled in Rick Block's width/length/mean-elevation table from NETSTATE "for lack of a better one" | [Archive 2](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive_2#units_in_the_infoboxes) |
| 2006-05-05 | Ohio | MJCdetroit | Added miles `WidthUS = 220`, `LengthUS = 220` ("Infobox and conversions per WP:MOSNUM") | [rev 51697280](https://en.wikipedia.org/w/index.php?diff=51697280&oldid=prev) |
| 2007-10-07 06:50 | WikiProject talk, "Source for latitude and longitude?" | SEWilco | "probably come from United States Geological Survey data"; no source found | [Archive 1](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive1#Source_for_latitude_and_longitude?) |
| 2019-08-19 | Ohio | TerraCyprus | Parameters renamed to `width_mi`/`width_km`; values unchanged | [rev 911601591](https://en.wikipedia.org/w/index.php?diff=911601591&oldid=prev) |
| 2023-07-28 | Iowa | Anastasia270 | `width_mi` (240) and the other dimension values blanked, no edit summary; the empty fields were removed later (edit not traced) | [rev 1167623428](https://en.wikipedia.org/w/index.php?diff=1167623428&oldid=prev) |
