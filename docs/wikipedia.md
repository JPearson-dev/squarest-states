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
- **[scripts/research/sfmontyo_2003.py](../scripts/research/sfmontyo_2003.py)** (this repo) produces the table of [Sfmontyo's original values](#sfmontyos-original-values-february-2003): for each state, the first February 2003 revision whose overview table has numbers, compared with NETSTATE's figures from the Wayback capture nearest 2003-02-01. Run with `python3 scripts/research/sfmontyo_2003.py > out.md`.
- **[scripts/research/netstate_almanac.py](../scripts/research/netstate_almanac.py)** (this repo) produces the table of [NETSTATE's almanac pages](#before-the-geography-pages-netstates-almanac-pages-1999): each state's earliest captured almanac page, whether it credits the World Almanac of the U.S.A., and whether its length and width match the 2003 geography page. Run with `python3 scripts/research/netstate_almanac.py > out.md`.
- **[scripts/research/world_almanac_extents.py](../scripts/research/world_almanac_extents.py)** (this repo) compares the World Almanac's older extreme extents (1891 and 1977, hand-transcribed) with the 1978–2005 "approx. mean" set. No network. Run with `python3 scripts/research/world_almanac_extents.py > out.md`.
- **[scripts/research/netstate_compare.py](../scripts/research/netstate_compare.py)** (this repo) produces the tables below: NETSTATE's figures (from 2005 Wayback captures) vs measured extents, the current infobox values (stored and rendered), and the length/width method experiment. Downloads are cached in `.cache/research/`. Run with `python3 scripts/research/netstate_compare.py > out.md`; add `--detail` to run the method experiment on the 1:500k boundaries (slower).

## Ohio: full history of 355 km / 220 mi

| Date | Revision | Editor | Change |
| --- | --- | --- | --- |
| 2003-02-06 | [648008](https://en.wikipedia.org/w/index.php?diff=648008&oldid=prev) | Sfmontyo | Added a hand-written overview table: `Width 355 km`, `Length 355 km`, latitude 38°27'N to 41°58'N, longitude 80°32'W to 84°49'W, elevation highest 472 m, mean 260 m, lowest 139 m. Summary: "added lat, long and elevations". No source given. |
| 2004-09-07 | [5705358](https://en.wikipedia.org/w/index.php?diff=5705358&oldid=prev) | Ed g2s | Converted the table to `Template:US state`: `Width = 355`, `Length = 355` (km). |
| 2006-05-05 | [51697280](https://en.wikipedia.org/w/index.php?diff=51697280&oldid=prev) | MJCdetroit | Added miles: `WidthUS = 220`, `LengthUS = 220`. Summary: "Infobox and conversions per WP:MOSNUM". 220 is NETSTATE's figure; converting 355 km would give 221 (see below). |
| 2019-08-19 | [911601591](https://en.wikipedia.org/w/index.php?diff=911601591&oldid=prev) | TerraCyprus | Renamed to the standard `width_mi = 220`, `width_km = 355` (and length). Values unchanged. |
| 2025-09-25 | [Template rev 1313231248](https://en.wikipedia.org/w/index.php?diff=1313231248&oldid=prev) | Hike395 | Not an edit to Ohio: `Template:Infobox settlement/lengthdisp`, which displays the infobox's width and length, was converted to Lua (`Module:ConvertIB`). It shows miles converted from the km value whenever km is given, so Ohio's display changed from 220 mi to 221 mi. See below. |

The article currently _displays_ 221 mi (355 km), but the stored value is still `width_mi = 220`: the infobox passes both values to [`Module:ConvertIB`](https://en.wikipedia.org/wiki/Module:ConvertIB), which shows miles converted from the km value (355 km = 220.6 mi). So 221 is a display effect, not an edit to Ohio.

**When the display changed: 2025-09-25.** `Template:Infobox U.S. state` has passed its fields to `Template:Infobox settlement` since TerraCyprus made it a wrapper on [2019-08-10](https://en.wikipedia.org/w/index.php?diff=910209621&oldid=prev) (after a 2019 Templates for discussion). Infobox settlement shows width and length through `Template:Infobox settlement/lengthdisp`:

- **Until 2025-09-25** `lengthdisp` was wikitext that showed each stored value as it was and only converted when one was missing: `metv` was the km value if given, else miles × 1.609344; `impv` was the miles value if given, else km ÷ 1.609344 (last wikitext version: [rev 921636470](https://en.wikipedia.org/w/index.php?oldid=921636470), 2019). Ohio showed "220 mi (355 km)".
- **On 2025-09-25** Hike395 added a `length` function to `Module:ConvertIB` ([rev 1313230072](https://en.wikipedia.org/w/index.php?diff=1313230072&oldid=prev), 01:46 UTC, "implement Template:Infobox settlement/lengthdisp by wrapping Template:Convert") and replaced `lengthdisp` with a call to it ([rev 1313231248](https://en.wikipedia.org/w/index.php?diff=1313231248&oldid=prev), 01:53, "convert to Lua"), the day after doing the same for area. The function passes the first unit it finds, in the order km, mi, m, ft, to `{{convert}}`, so a stored mile value is ignored whenever km is given.
- **Wayback captures of the Ohio article** confirm it: the 2025-09-02 capture shows "220 mi (355 km)", the 2025-10-15 capture "221 mi (355 km)".
- No discussion of the change in display was found on Template talk:Infobox settlement (archives 33–35 cover 2024–2026) or Module talk:ConvertIB. It looks like a side effect of moving the templates to Lua, rather than a decision about which value to trust. It changed the display of every infobox that stores both km and mi with values that don't convert exactly, which is why 26 of the 49 states with values now [display something other than what's stored](#stored-vs-rendered).

So the number goes back to one unsourced edit in February 2003, and that edit's data matches NETSTATE (below). NETSTATE gives 220 mi; 220 mi is 354.1 km, which the 2003 edit gives as 355 km: rounded to the nearest 5 km, as in 35 of the 49 states with figures ([Sfmontyo's original values](#sfmontyos-original-values-february-2003)). The 2006 miles, 220, match NETSTATE directly rather than a conversion of 355 km, which fits MJCdetroit having used NETSTATE a few months earlier (see the 2005 discussion below). For how 355 km compares with Ohio's measured extents and Wikidata's coordinates, see [Ohio measured extents](#ohio) and [Wikidata](#wikidata).

### The 2003 edit

- Sfmontyo added overview tables with width and length to **all 50 state articles between 2003-02-01 and 2003-02-07** ("Finally done with adding overview tables to all 50 states", Wyoming, 2003-02-07). No edit summary or talk-page post from that period names a source for width and length. A 2007 thread, ["Source for latitude and longitude?"](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive1#Source_for_latitude_and_longitude?) on the WikiProject talk archive, also went unanswered beyond "The boundary coordinates probably come from United States Geological Survey data" (SEWilco, 7 October 2007).
- The WikiProject U.S. states structure page from early 2003 ([Archive1, "Structure"](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_U.S._states/Archive1#Structure)), which lists Sfmontyo as a participant, defines the fields as **"the greatest width of the state"** and **"the greatest length of the state"**. Sfmontyo wrote that text on [2003-02-19](https://en.wikipedia.org/w/index.php?diff=681853&oldid=681849), twelve days after finishing the tables, in the same edit that added the overview table's rows (latitude and longitude, width, length and elevation, in km and meters) to the project's state template. The edit summary, "made changes to template based on talk page discussion", refers to Sfmontyo's questions of 2003-02-18 about county lists and city headings; dimensions weren't discussed. So the definitions describe fields already filled in, rather than guiding how they were filled.
- Sfmontyo's Ohio table gives latitude 38°27'N to 41°58'N, which spans 3°31', about **391 km**, so its 355 km "length" doesn't follow from its own coordinates. Its longitude range, 80°32'W to 84°49'W, spans about 365 km at 40°N, also not 355.
- The source is almost certainly NETSTATE; see the next section.

### Sfmontyo's original values (February 2003)

What each state's overview table first said, from [scripts/research/sfmontyo_2003.py](../scripts/research/sfmontyo_2003.py): the first revision whose table has numbers, compared with NETSTATE's figures in the Wayback capture nearest 2003-02-01. All are Sfmontyo's edits. The first tables, California to Idaho (2003-02-03 to 2003-02-05), were added with placeholder text (`WIDTH`, `LENGTH`, `HIGH ELEV`) and filled in a day or two later; Hawaii's placeholders were never filled in (still there after 500 revisions, in August 2004). Missouri's table, the first (2003-02-01), also gives miles in parentheses. Massachusetts' revision has a modern id because it was imported into the page history later.

| State | First revision with numbers | Width | Length | NETSTATE long × wide (mi, 2003 capture) | NETSTATE × 1.609344 (km) |
| --- | --- | --- | --- | --- | --- |
| AL | [2003-02-05 rev 644134](https://en.wikipedia.org/w/index.php?diff=644134&oldid=prev) | 306 km | 531 km | 330 × 190 | 531.1 × 305.8 |
| AK | [2003-02-05 rev 647944](https://en.wikipedia.org/w/index.php?diff=647944&oldid=prev) | 1,300 km | 2380 km | 1480 × 810 | 2381.8 × 1303.6 |
| AZ | [2003-02-05 rev 644660](https://en.wikipedia.org/w/index.php?diff=644660&oldid=prev) | 500 km | 645 km | 400 × 310 | 643.7 × 498.9 |
| AR | [2003-02-05 rev 644578](https://en.wikipedia.org/w/index.php?diff=644578&oldid=prev) | 385 km | 420 km | 260 × 240 | 418.4 × 386.2 |
| CA | [2003-02-05 rev 644715](https://en.wikipedia.org/w/index.php?diff=644715&oldid=prev) | 402.5 km | 1,240 km | 770 × 250 | 1239.2 × 402.3 |
| CO | [2003-02-05 rev 644710](https://en.wikipedia.org/w/index.php?diff=644710&oldid=prev) | 451 km | 612 km | 380 × 280 | 611.6 × 450.6 |
| CT | [2003-02-05 rev 643919](https://en.wikipedia.org/w/index.php?diff=643919&oldid=prev) | 113 km | 177 km | 110 × 70 | 177.0 × 112.7 |
| DE | [2003-02-05 rev 659385](https://en.wikipedia.org/w/index.php?diff=659385&oldid=prev) | 48 km | 161 km | 100 × 30 | 160.9 × 48.3 |
| FL | [2003-02-05 rev 644579](https://en.wikipedia.org/w/index.php?diff=644579&oldid=prev) | 260 km | 800 km | 500 × 160 | 804.7 × 257.5 |
| GA | [2003-02-05 rev 644000](https://en.wikipedia.org/w/index.php?diff=644000&oldid=prev) | 370 km | 480 km | 300 × 230 | 482.8 × 370.1 |
| HI | placeholders only (WIDTH, LENGTH) |  |  | 1523 × — | — |
| ID | [2003-02-05 rev 648431](https://en.wikipedia.org/w/index.php?diff=648431&oldid=prev) | 491 km | 771 km | 479 × 305 | 770.9 × 490.8 |
| IL | [2003-02-05 rev 645274](https://en.wikipedia.org/w/index.php?diff=645274&oldid=prev) | 340 km | 630 km | 390 × 210 | 627.6 × 338.0 |
| IN | [2003-02-05 rev 647973](https://en.wikipedia.org/w/index.php?diff=647973&oldid=prev) | 225 km | 435 km | 270 × 140 | 434.5 × 225.3 |
| IA | [2003-02-05 rev 647975](https://en.wikipedia.org/w/index.php?diff=647975&oldid=prev) | 320 km | 500 km | 310 × 200 | 498.9 × 321.9 |
| KS | [2003-02-05 rev 644849](https://en.wikipedia.org/w/index.php?diff=644849&oldid=prev) | 340 km | 645 km | 400 × 210 | 643.7 × 338.0 |
| KY | [2003-02-05 rev 647980](https://en.wikipedia.org/w/index.php?diff=647980&oldid=prev) | 225 km | 610 km | 380 × 140 | 611.6 × 225.3 |
| LA | [2003-02-05 rev 644954](https://en.wikipedia.org/w/index.php?diff=644954&oldid=prev) | 210 km | 610 km | 380 × 130 | 611.6 × 209.2 |
| ME | [2003-02-05 rev 647984](https://en.wikipedia.org/w/index.php?diff=647984&oldid=prev) | 305 km | 515 km | 320 × 190 | 515.0 × 305.8 |
| MD | [2003-02-06 rev 647985](https://en.wikipedia.org/w/index.php?diff=647985&oldid=prev) | 145 km | 400 km | 250 × 90 | 402.3 × 144.8 |
| MA | [2003-02-06 rev 1278870513](https://en.wikipedia.org/w/index.php?diff=1278870513&oldid=prev) | 80 km | 305 km | 190 × 50 | 305.8 × 80.5 |
| MI | [2003-02-06 rev 647478](https://en.wikipedia.org/w/index.php?diff=647478&oldid=prev) | 385 km | 790 km | 490 × 240 | 788.6 × 386.2 |
| MN | [2003-02-06 rev 647989](https://en.wikipedia.org/w/index.php?diff=647989&oldid=prev) | 400 km | 645 km | 400 × 250 | 643.7 × 402.3 |
| MS | [2003-02-06 rev 647991](https://en.wikipedia.org/w/index.php?diff=647991&oldid=prev) | 275 km | 545 km | 340 × 170 | 547.2 × 273.6 |
| MO | [2003-02-01 rev 636912](https://en.wikipedia.org/w/index.php?diff=636912&oldid=prev) | 385 km (240 miles) | 480 km (300 miles) | 300 × 240 | 482.8 × 386.2 |
| MT | [2003-02-06 rev 647992](https://en.wikipedia.org/w/index.php?diff=647992&oldid=prev) | 450 km | 1015 km | 630 × 280 | 1013.9 × 450.6 |
| NE | [2003-02-06 rev 647993](https://en.wikipedia.org/w/index.php?diff=647993&oldid=prev) | 340 km | 690 km | 430 × 210 | 692.0 × 338.0 |
| NV | [2003-02-06 rev 647994](https://en.wikipedia.org/w/index.php?diff=647994&oldid=prev) | 515 km | 790 km | 490 × 320 | 788.6 × 515.0 |
| NH | [2003-02-06 rev 647328](https://en.wikipedia.org/w/index.php?diff=647328&oldid=prev) | 110 km | 305 km | 190 × 70 | 305.8 × 112.7 |
| NJ | [2003-02-06 rev 647998](https://en.wikipedia.org/w/index.php?diff=647998&oldid=prev) | 110 km | 240 km | 150 × 70 | 241.4 × 112.7 |
| NM | [2003-02-06 rev 648000](https://en.wikipedia.org/w/index.php?diff=648000&oldid=prev) | 550 km | 595 km | 370 × 343 | 595.5 × 552.0 |
| NY | [2003-02-06 rev 647467](https://en.wikipedia.org/w/index.php?diff=647467&oldid=prev) | 455 km | 530 km | 330 × 283 | 531.1 × 455.4 |
| NC | [2003-02-06 rev 647372](https://en.wikipedia.org/w/index.php?diff=647372&oldid=prev) | 240 km | 805 km | 500 × 150 | 804.7 × 241.4 |
| ND | [2003-02-06 rev 648005](https://en.wikipedia.org/w/index.php?diff=648005&oldid=prev) | 340 km | 545 km | 340 × 211 | 547.2 × 339.6 |
| OH | [2003-02-06 rev 648008](https://en.wikipedia.org/w/index.php?diff=648008&oldid=prev) | 355 km | 355 km | 220 × 220 | 354.1 × 354.1 |
| OK | [2003-02-06 rev 648010](https://en.wikipedia.org/w/index.php?diff=648010&oldid=prev) | 355 km | 645 km | 400 × 220 | 643.7 × 354.1 |
| OR | [2003-02-06 rev 647421](https://en.wikipedia.org/w/index.php?diff=647421&oldid=prev) | 420 km | 580 km | 360 × 261 | 579.4 × 420.0 |
| PA | [2003-02-06 rev 648014](https://en.wikipedia.org/w/index.php?diff=648014&oldid=prev) | 255 km | 455 km | 283 × 160 | 455.4 × 257.5 |
| RI | [2003-02-06 rev 648015](https://en.wikipedia.org/w/index.php?diff=648015&oldid=prev) | 50 km | 65 km | 40 × 30 | 64.4 × 48.3 |
| SC | [2003-02-06 rev 648016](https://en.wikipedia.org/w/index.php?diff=648016&oldid=prev) | 320 km | 420 km | 260 × 200 | 418.4 × 321.9 |
| SD | [2003-02-06 rev 648018](https://en.wikipedia.org/w/index.php?diff=648018&oldid=prev) | 340 km | 610 km | 380 × 210 | 611.6 × 338.0 |
| TN | [2003-02-06 rev 648020](https://en.wikipedia.org/w/index.php?diff=648020&oldid=prev) | 195 km | 710 km | 440 × 120 | 708.1 × 193.1 |
| TX | [2003-02-06 rev 648021](https://en.wikipedia.org/w/index.php?diff=648021&oldid=prev) | 1,065 km | 1,270 km | 790 × 660 | 1271.4 × 1062.2 |
| UT | [2003-02-06 rev 648026](https://en.wikipedia.org/w/index.php?diff=648026&oldid=prev) | 435 km | 565 km | 350 × 270 | 563.3 × 434.5 |
| VT | [2003-02-06 rev 648027](https://en.wikipedia.org/w/index.php?diff=648027&oldid=prev) | 130 km | 260 km | 160 × 80 | 257.5 × 128.7 |
| VA | [2003-02-06 rev 648029](https://en.wikipedia.org/w/index.php?diff=648029&oldid=prev) | 320 km | 690 km | 430 × 200 | 692.0 × 321.9 |
| WA | [2003-02-06 rev 648032](https://en.wikipedia.org/w/index.php?diff=648032&oldid=prev) | 385 km | 580 km | 360 × 240 | 579.4 × 386.2 |
| WV | [2003-02-07 rev 648033](https://en.wikipedia.org/w/index.php?diff=648033&oldid=prev) | 210 km | 385 km | 240 × 130 | 386.2 × 209.2 |
| WI | [2003-02-07 rev 648036](https://en.wikipedia.org/w/index.php?diff=648036&oldid=prev) | 420 km | 500 km | 310 × 260 | 498.9 × 418.4 |
| WY | [2003-02-07 rev 647763](https://en.wikipedia.org/w/index.php?diff=647763&oldid=prev) | 450 km | 580 km | 360 × 280 | 579.4 × 450.6 |

- **Every value is NETSTATE's miles converted to km** (× 1.609344), with the larger figure always as "length". None needs another source.
- **Rounding was mostly to the nearest 5 km:** both values in 35 of the 49 states with figures, Ohio included (220 mi = 354.1 km → 355). The rest:
  - **Nearest 1 km in 5 states** filled in on 2003-02-05, the first batch: Alabama (531, 306), Colorado (612, 451), Connecticut (177, 113), Delaware (161, 48) and Idaho (771, 491).
  - **California:** 1,240 km and 402.5 km (402.3 exactly).
  - **Florida:** 800 km and 260 km, the nearest 10 km.
  - **One value a step off the nearest 5 km in 7 states:** Alaska 1,300 (1,303.6), Georgia 480 (482.8), Missouri 480 (482.8), New Hampshire and New Jersey 110 (112.7), Texas 1,065 (1,062.2) and Vermont 260 (257.5). Some fit a factor of 1.6 instead (300 mi × 1.6 = 480; 70 × 1.6 = 112 → 110); Texas and Vermont fit neither.
- **Oklahoma confirms NETSTATE as the source:** NETSTATE's 2003 page gave 400 × 220 mi, and Sfmontyo's table has 645 × 355 km, those converted. By 2005 NETSTATE had changed Oklahoma to 478 × 231, which is what the comparisons with today's infoboxes below use; today's infobox, 468 × 230, is closer to the later figures.
- So the km values add their own rounding on top of NETSTATE's 10-mile rounding, and converting them back to miles, as the infobox now does for display, doesn't give NETSTATE's figures back (Ohio: 355 km → 221 mi).

## The source: NETSTATE

NETSTATE (netstate.com) was a state-facts website. It's offline now: HTTPS doesn't connect and HTTP returns 404 for its pages (checked 2026-12-01). The Wayback Machine has yearly captures of its Ohio geography page from 2001-11-09 to 2026-05-16, e.g. [the 2001 capture](https://web.archive.org/web/20011109000000/http://www.netstate.com/states/geography/oh_geography.htm).

- **The site is older than its geography pages.** The home page was first archived on 1998-12-12, but the first geography pages only in August 2001 (Alaska and Pennsylvania on 2001-08-20; Ohio's on 2001-11-09). Before then, each state's dimensions were on an almanac page; see [the next section](#before-the-geography-pages-netstates-almanac-pages-1999).
- **No named author.** Page footers credit only the company, "Copyright © 2001–2003 by NSTATE, LLC" (plus a separate "Copyright 1998"), and the pages' author tag says "NSTATE Web Site Design & Development". The only contact given is `webmaster@netstate.com`, probably dead with the domain; the home page links to no About or Contact page. The one personal name, James Bynum, is a photo credit (Colorado, Utah). Checked in the cached state pages and the 2005 home page only, not in outside records.
- **The 2001 capture predates the 2003 Wikipedia edit and matches every figure in it:**
  - "Longitude: 80° 32' W to 84° 49' W" and "Latitude: 38° 27' N to 41° 58' N", word for word as Wikipedia had them.
  - "Ohio is 220 miles long and 220 miles wide at its most distant points" (220 mi = 354 km, given as 355).
  - Elevations: highest 1,549 ft (472 m), mean 850 ft (259 m, Wikipedia's 260), lowest 455 ft (139 m). Wikipedia had 472, 260 and 139 m.
- **The 2005 WikiProject discussion** ([Archive 2, "units in the infoboxes"](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive_2#units_in_the_infoboxes)) started from a request to show miles alongside km. Rick Block asked whether NETSTATE was "a good enough source" (2005-04-28). Gene Nygaard replied that whoever added the figures "started out with the figures in miles and feet, and converted them--incorrectly in most cases", and asked what "width" and "length" even mean for Florida, Alaska or Hawaii. Rick Block then traced Colorado's figures to Sfmontyo's 2003 edit ([rev 642007](https://en.wikipedia.org/w/index.php?title=Colorado&diff=642007&oldid=641913)), without finding a source. That edit added the table with placeholders; Sfmontyo filled in the km values the next day ([rev 644710](https://en.wikipedia.org/w/index.php?diff=644710&oldid=prev)). In January 2006, MJCdetroit filled in the thread's table of width, length and mean elevation from NETSTATE "for lack of a better one", and in May 2006 the same editor added Ohio's miles (`WidthUS = 220`, [51697280](https://en.wikipedia.org/w/index.php?diff=51697280&oldid=prev)). So both the 2003 km values and the 2006 miles trace to NETSTATE. (A separate, unanswered June 2005 post by Rick Block, "width, length, mean elevation", asks the same question.)
- **NETSTATE's own method is unstated.** Only 8 of its 50 geography pages describe the figures at all, as "at its most distant points" (AL, CA, FL, MA, MI, OH, PA, TX); Oklahoma's heading says "Greatest Length x Width"; the rest just say "long" and "wide", some with "about". Its values are rounded: 89 of the 99 figures in its 2005 pages are multiples of 10 miles. Its "long" is the longer dimension, not a fixed direction (Colorado: "380 miles long and 280 miles wide").
- **Comparison with today's infoboxes** (stored values; see the state counts above): of the 47 comparable states, 18 still match NETSTATE exactly in either order (AL, AZ, CO, CT, ID, IL, KS, MO, MS, NE, OH, SD, TN, UT, VA, VT, WA, WV). Of the 3 that can't be compared, Minnesota's `length_mi = about 400` and `width_mi = 200–350` agree with NETSTATE's 400 × 250. Some of the rest differ only by a unit round trip: Georgia stores 480 × 370 km, and its 298 × 229 mi are those km converted back (NETSTATE: 300 × 230). Others are later replacements (Delaware 96 × 30 vs NETSTATE 100 × 30; Pennsylvania 283 × 170 vs 283 × 160; Oklahoma 468 × 230 vs 478 × 231); see [where they came from](#where-the-values-that-differ-from-netstate-came-from). A few differ a lot (Alaska's width 2,261 mi vs NETSTATE 810; Florida 447 × 361 vs 500 × 160).

### Before the geography pages: NETSTATE's almanac pages (1999)

NETSTATE's earliest state pages with dimensions are almanac pages (`states/alma/oh_alma.htm` and so on), first archived on 1999-10-08 and 1999-10-09. Ohio's [1999 capture](https://web.archive.org/web/19991009180955/http://www.netstate.com/states/alma/oh_alma.htm) already gives "Length 220 miles Width 220 miles", in a list with area, extreme elevations, record temperatures, population (1995) and income (1993–1994).

- **Every almanac page names a source:** "We've gathered some of this information from 'The World Almanac of the U.S.A.' by Allan Carpenter and Carl Provorse, published by World Almanac Books … Copyright 1996." All 50 say so. It doesn't say which figures came from the book.
- **The dimensions carried over:** 48 of 50 almanac pages give the same length and width as the geography page in 2003, Oklahoma's 400 × 220 included (NETSTATE changed it by 2005). Idaho's almanac has 570 × 300 mi against 479 × 305 on the geography page, and Hawaii's a length of 1,600 mi against 1,523.
- **The figures are the World Almanac's.** _The World Almanac and Book of Facts 1996_ ([Internet Archive](https://archive.org/details/worldalmanacbo1996fami), table "States: Settled, Capitals, Entry Into Union, Area, Rank" on pg 542) gives the same length and width as NETSTATE's almanac pages for all 49 states it lists, Idaho's 570 × 300 included; Hawaii is "…" there. Ohio's areas match too (40,953 land, 3,875 inland water, 44,828 total square miles). It's the publisher's general almanac, not the _World Almanac of the U.S.A._ NETSTATE credits, but both come from World Almanac Books, so the U.S.A. volume most likely reprints the same table. Values transcribed by automated hand into [scripts/research/netstate_almanac.py](../scripts/research/netstate_almanac.py). The same table in _The World Almanac and Book of Facts 1978_ ([Internet Archive](https://archive.org/details/worldalmanacboo00newy/page/456/mode/2up), p. 456), the first edition with these figures, has identical extents for all 49 states, the same headings and the same Alaska footnote, and Hawaii is "…" there too; only the areas differ (Ohio 40,975 land, 247 inland water, 41,222 total), so the areas were revised between editions but the extents weren't.
- **The almanac defines them, loosely:** the columns are headed "Extent in miles", "Long" and "Wide", with "(approx. mean)" under them, so the figures are approximate **mean** length and width, not greatest extents. A footnote on Alaska's 1,480 × 810 says "Aleutian Islands and Alexander Archipelago are not considered in these lengths." That fits [the method experiment](#reproducing-netstates-figures) only in part: widths there matched a single cross-section through the middle best, and the averages tried (area ÷ length, median cross-section) came out narrower than the almanac's (medians 1.15–1.34). A mean taken another way may fit better; see the open questions.
- **NETSTATE then changed the wording:** its geography pages (2001) present the same numbers as "long" and "wide", 8 of them "at its most distant points", which is the opposite of a mean. Wikipedia's "greatest width/length" (2003) follows NETSTATE's wording, not the almanac's.
- **Later editions revised a few states.** The 2025 edition (p. 446, from a photo; table now "Extent (mi)", "Length" / "Width", "(approx. mean)") keeps the 1978 figures except five: Delaware 96 × 30, Florida 447 × 361, Idaho 479 × 305, South Dakota 370 × 210 and Tennessee 491 × 115. The first three equal Wikipedia's current values (Delaware's 96 from a 2007 unsourced edit, Florida's from the state's quick facts page in 2007, Idaho's from NETSTATE's geography page); South Dakota's and Tennessee's don't match Wikipedia or NETSTATE. The revisions came in two steps: none through 2012 (2005, 2009 and 2012 checked); Delaware and Florida by 2015; Idaho, South Dakota and Tennessee by 2017; nothing further by 2025. (2013, 2014 and 2016 aren't available to borrow on the Internet Archive.) Full table in [world-almanac.md](world-almanac.md).

| State | Almanac capture | Almanac length × width (mi) | Credits the World Almanac | Geography page, 2003 (mi) | Same | World Almanac 1996, long × wide (mi) | Same as the almanac page |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AL | 1999-10-08 | 330 × 190 | yes | 330 × 190 | yes | 330 × 190 | yes |
| AK | 1999-10-08 | 1480 × 810 | yes | 1480 × 810 | yes | 1480 × 810 | yes |
| AZ | 1999-10-08 | 400 × 310 | yes | 400 × 310 | yes | 400 × 310 | yes |
| AR | 2000-02-08 | 260 × 240 | yes | 260 × 240 | yes | 260 × 240 | yes |
| CA | 1999-10-08 | 770 × 250 | yes | 770 × 250 | yes | 770 × 250 | yes |
| CO | 1999-10-08 | 380 × 280 | yes | 380 × 280 | yes | 380 × 280 | yes |
| CT | 1999-10-08 | 110 × 70 | yes | 110 × 70 | yes | 110 × 70 | yes |
| DE | 1999-10-08 | 100 × 30 | yes | 100 × 30 | yes | 100 × 30 | yes |
| FL | 1999-10-08 | 500 × 160 | yes | 500 × 160 | yes | 500 × 160 | yes |
| GA | 1999-10-08 | 300 × 230 | yes | 300 × 230 | yes | 300 × 230 | yes |
| HI | 1999-10-08 | 1600 × — | yes | 1523 | no | … |  |
| ID | 1999-10-08 | 570 × 300 | yes | 479 × 305 | no | 570 × 300 | yes |
| IL | 1999-10-08 | 390 × 210 | yes | 390 × 210 | yes | 390 × 210 | yes |
| IN | 1999-10-08 | 270 × 140 | yes | 270 × 140 | yes | 270 × 140 | yes |
| IA | 1999-10-08 | 310 × 200 | yes | 310 × 200 | yes | 310 × 200 | yes |
| KS | 1999-09-02 | 400 × 210 | yes | 400 × 210 | yes | 400 × 210 | yes |
| KY | 1999-10-08 | 380 × 140 | yes | 380 × 140 | yes | 380 × 140 | yes |
| LA | 1999-10-08 | 380 × 130 | yes | 380 × 130 | yes | 380 × 130 | yes |
| ME | 1999-05-28 | 320 × 190 | yes | 320 × 190 | yes | 320 × 190 | yes |
| MD | 1999-10-09 | 250 × 90 | yes | 250 × 90 | yes | 250 × 90 | yes |
| MA | 1999-10-08 | 190 × 50 | yes | 190 × 50 | yes | 190 × 50 | yes |
| MI | 1999-10-09 | 490 × 240 | yes | 490 × 240 | yes | 490 × 240 | yes |
| MN | 1999-10-09 | 400 × 250 | yes | 400 × 250 | yes | 400 × 250 | yes |
| MS | 1999-10-09 | 340 × 170 | yes | 340 × 170 | yes | 340 × 170 | yes |
| MO | 1999-10-09 | 300 × 240 | yes | 300 × 240 | yes | 300 × 240 | yes |
| MT | 1999-10-09 | 630 × 280 | yes | 630 × 280 | yes | 630 × 280 | yes |
| NE | 1999-10-09 | 430 × 210 | yes | 430 × 210 | yes | 430 × 210 | yes |
| NV | 1999-10-09 | 490 × 320 | yes | 490 × 320 | yes | 490 × 320 | yes |
| NH | 1999-10-09 | 190 × 70 | yes | 190 × 70 | yes | 190 × 70 | yes |
| NJ | 1999-10-09 | 150 × 70 | yes | 150 × 70 | yes | 150 × 70 | yes |
| NM | 1999-10-09 | 370 × 343 | yes | 370 × 343 | yes | 370 × 343 | yes |
| NY | 1999-10-09 | 330 × 283 | yes | 330 × 283 | yes | 330 × 283 | yes |
| NC | 1999-10-09 | 500 × 150 | yes | 500 × 150 | yes | 500 × 150 | yes |
| ND | 1999-10-09 | 340 × 211 | yes | 340 × 211 | yes | 340 × 211 | yes |
| OH | 1999-10-09 | 220 × 220 | yes | 220 × 220 | yes | 220 × 220 | yes |
| OK | 1999-10-09 | 400 × 220 | yes | 400 × 220 | yes | 400 × 220 | yes |
| OR | 1999-10-09 | 360 × 261 | yes | 360 × 261 | yes | 360 × 261 | yes |
| PA | 1999-10-09 | 283 × 160 | yes | 283 × 160 | yes | 283 × 160 | yes |
| RI | 1999-10-09 | 40 × 30 | yes | 40 × 30 | yes | 40 × 30 | yes |
| SC | 1999-10-10 | 260 × 200 | yes | 260 × 200 | yes | 260 × 200 | yes |
| SD | 1999-10-10 | 380 × 210 | yes | 380 × 210 | yes | 380 × 210 | yes |
| TN | 1999-10-10 | 440 × 120 | yes | 440 × 120 | yes | 440 × 120 | yes |
| TX | 1999-10-11 | 790 × 660 | yes | 790 × 660 | yes | 790 × 660 | yes |
| UT | 1999-10-11 | 350 × 270 | yes | 350 × 270 | yes | 350 × 270 | yes |
| VT | 1999-10-11 | 160 × 80 | yes | 160 × 80 | yes | 160 × 80 | yes |
| VA | 1999-11-03 | 430 × 200 | yes | 430 × 200 | yes | 430 × 200 | yes |
| WA | 1999-10-12 | 360 × 240 | yes | 360 × 240 | yes | 360 × 240 | yes |
| WV | 1999-10-12 | 240 × 130 | yes | 240 × 130 | yes | 240 × 130 | yes |
| WI | 1999-10-12 | 310 × 260 | yes | 310 × 260 | yes | 310 × 260 | yes |
| WY | 2000-06-01 | 360 × 280 | yes | 360 × 280 | yes | 360 × 280 | yes |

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
- Minnesota (not in the 47) gives a width range, 200–350 mi, from the state tourism agency; its east–west extent is 369 mi.

### Where the values that differ from NETSTATE came from

Traced 2026-12-20 with [wiki_dimension_history.py](../scripts/research/wiki_dimension_history.py) for the 29 comparable states that no longer match NETSTATE, plus Minnesota. Where the edit found was only a revert, swap or reformat, the value was followed back further. "Stored mi" is length × width as stored today.

| State | Stored mi | Edit that set the value | Source given |
| --- | --- | --- | --- |
| AK | 1,420 × 2,261 | Agentfll, 2009-09-18, all four values at once (was 1,479 × 808) [rev 314738501](https://en.wikipedia.org/w/index.php?diff=314738501&oldid=prev) | None |
| AR | 240 × 270 | KylieTastic, 2016-09-13 [rev 739301507](https://en.wikipedia.org/w/index.php?diff=739301507&oldid=prev) | "fix size from google maps" |
| CA | 760 × 250 | Length: Binksternet, 2022-07-14 [rev 1098241884](https://en.wikipedia.org/w/index.php?diff=1098241884&oldid=prev) | William A. Selby, _Rediscovering the Golden State_ (2018), north–south distance |
| DE | 96 × 30 | Length: HokieRNB, 2007-10-16, 100 → 96 [rev 164945091](https://en.wikipedia.org/w/index.php?diff=164945091&oldid=prev) | None |
| FL | 447 × 361 | Jjames3000, 2007-03-02 [rev 111954169](https://en.wikipedia.org/w/index.php?diff=111954169&oldid=prev) | State of Florida quick facts page (`dhr.dos.state.fl.us/facts/stats/quick/`) |
| GA | 298 × 229 | MJCdetroit, 2006, miles converted from Ed g2s's 2004 km (480 × 370) | Unit round trip of NETSTATE's 300 × 230 |
| IN | 278 × 149 | IP, 2024-12-24, 270 × 140 → 278 × 149 [rev 1264917848](https://en.wikipedia.org/w/index.php?diff=1264917848&oldid=prev) | None |
| KY | 397 × 187 | IP, 2021-09-10, 395 × 185 → 397 × 187 [rev 1043541959](https://en.wikipedia.org/w/index.php?diff=1043541959&oldid=prev) (later revisions hidden as a copyright violation) | None |
| ME | 320 × 205 | Width: IP, 2019-01-22, "Fix width" [rev 879563744](https://en.wikipedia.org/w/index.php?diff=879563744&oldid=prev) | None |
| MD | 200 × 125 | Adavidb, 2025-06-29 [rev 1297931787](https://en.wikipedia.org/w/index.php?diff=1297931787&oldid=prev) | _Maryland Manual_ ([msa.maryland.gov](https://msa.maryland.gov/msa/mdmanual/01glance/html/area.html)), rounded to 5 mi |
| MA | 190 × 115 | IP, 2020-03-30 [rev 948194589](https://en.wikipedia.org/w/index.php?diff=948194589&oldid=prev) | "approximate numbers from distance measurements on Google Maps" |
| MI | 456 × 386 | Phizzy, 2008-09-25 (was 491 × 239) [rev 240941033](https://en.wikipedia.org/w/index.php?diff=240941033&oldid=prev) | None |
| MN | about 400 × 200–350 | Kablammo, 2009-07-22, "correct tabular dimensions, per talk" [rev 303604865](https://en.wikipedia.org/w/index.php?diff=303604865&oldid=prev); "c." dropped by an IP in 2020 | Explore Minnesota (state tourism agency), "All About Minnesota" PDF, 2007; see below |
| MT | 255 × 630 | IP, 2011-05-07, swapped length and width [rev 427863581](https://en.wikipedia.org/w/index.php?diff=427863581&oldid=prev); the values date from Rick Block's 2004 km and MJCdetroit's 2006 miles | None |
| NV | 492 × 322 | Length: Tmvcj, 2011-02-15, 490 → 492 [rev 413973024](https://en.wikipedia.org/w/index.php?diff=413973024&oldid=prev); width converted from km in 2006 | None |
| NJ | 170 × 70 | Length: Kumkwat, 2011-03-29, 150 → 170, "Edited the stats of the land." [rev 421286465](https://en.wikipedia.org/w/index.php?diff=421286465&oldid=prev) | None |
| NM | 371 × 344 | IP, 2019-03-26, 370 × 343 → 371 × 344, "Minor corrections" [rev 889514388](https://en.wikipedia.org/w/index.php?diff=889514388&oldid=prev) | None |
| NY, NH, LA | 330 × 285, 190 × 68, 379 × 130 | MJCdetroit, 2006, miles converted from the 2004–2005 km | Unit round trips of NETSTATE's figures |
| NC | 503 × 191 | Length: IP, 2025-08-12, 501 → 503, "Correction" [rev 1305462602](https://en.wikipedia.org/w/index.php?diff=1305462602&oldid=prev) | None (the infobox cites osm4wiki) |
| ND | 300 × 200 | Utahsucstbh, 2019-04-09, 315 × 211 → 300 × 200, summary "Fixed some small grammar issues" [rev 891647857](https://en.wikipedia.org/w/index.php?diff=891647857&oldid=prev) | None |
| OK | 468 × 230 | Length: Mr. Sean2001, 2016-05-13, 298 → about 465, "a more accurate rounding" [rev 720014036](https://en.wikipedia.org/w/index.php?diff=720014036&oldid=prev); IP, 2023-01-06, 465 → 468 [rev 1131853858](https://en.wikipedia.org/w/index.php?diff=1131853858&oldid=prev) | None |
| OR | 360 × 400 | Width: IP, 2011-01-07, 260 → 400, "corrected an inaccurate width" [rev 406570560](https://en.wikipedia.org/w/index.php?diff=406570560&oldid=prev) | None |
| PA | 283 × 170 | IP, 2018-05-30, 280 × 160 → 283 × 170, "The state is obviously much wider than it is in length" [rev 843660629](https://en.wikipedia.org/w/index.php?diff=843660629&oldid=prev); Dcshedrick, 2025-10-31, swapped the fields and blanked the km [rev 1319737788](https://en.wikipedia.org/w/index.php?diff=1319737788&oldid=prev) | None |
| RI | 48 × 37 | MJCdetroit, 2006-05-07 | None |
| SC | 260 × 205 | Width: temporary account, 2026-01-06, 200 → 205 [rev 1331496112](https://en.wikipedia.org/w/index.php?diff=1331496112&oldid=prev) | None |
| TX | 801 × 773 | Length: Carlstak, 2020-06-28, 790 → 801 [rev 964956170](https://en.wikipedia.org/w/index.php?diff=964956170&oldid=prev) | _Texas Almanac_ (already cited) |
| WI | 311 × 260 | Length: Wreckalec, 2018-03-16, 310 → 311, "Made the length more accurate" [rev 830767686](https://en.wikipedia.org/w/index.php?diff=830767686&oldid=prev) | None |
| WY | 371.8 × 279 | IP, 2022-03-10, 372.8 × 280 → 371.8 × 279 [rev 1076350167](https://en.wikipedia.org/w/index.php?diff=1076350167&oldid=prev); SarahRMadden, 2023-03-14, swapped so length is the longer [rev 1144641953](https://en.wikipedia.org/w/index.php?diff=1144641953&oldid=prev) | None |

- **Six edits name a source:** Florida's state facts page (2007), Explore Minnesota (2009), Google Maps (Arkansas 2016, Massachusetts 2020), the _Texas Almanac_ (2020), Selby's _California Geography_ (2022) and the _Maryland Manual_ (2025). Only Texas's source is cited in the infobox itself.
- **Most changes are unsourced nudges** of 1–10 mi by anonymous editors (Indiana, Kentucky, New Mexico, North Carolina, Oklahoma, Wisconsin, Wyoming), or a few larger unexplained replacements (Alaska, Michigan, New Jersey, North Dakota, Oregon).
- **Several are unit round trips:** 2004–2005 km values converted back to miles in 2006 (Georgia, Louisiana, New Hampshire, New York).
- **Orientation keeps flipping:** Montana (2011), Pennsylvania (2018, 2025) and Wyoming (2023) had length and width swapped, sometimes to put the longer figure first, sometimes the reverse.
- **Alaska's 2,261 mi width** arrived with no summary in 2009. It's far beyond the mainland's east–west extent and may include the Aleutians, which the almanac's 1,480 × 810 explicitly excludes; not confirmed.
- **Minnesota's range:** an IP asked on [Talk:Minnesota](https://en.wikipedia.org/wiki/Talk:Minnesota/Archive_7#Dimensions) (2009-07-22) about the source of 400 × 250, since the state is "a full 400 miles wide" at the Arrowhead. Kablammo replied that Explore Minnesota "gives the width range at 200-350", noted that Google Maps scales about 360 mi from Pigeon Point due west to North Dakota "but there likely is some projectional error", and changed the infobox to match the tourism agency.

## Wikidata

- Ohio ([Q1397](https://www.wikidata.org/wiki/Q1397)) has northernmost/southernmost/easternmost/westernmost points (P1332–P1335), all without references: north 42.33°N 80.52°W, in Lake Erie at the Ohio–Pennsylvania–Ontario corner, so these include water; south 38.40°N 82.55°W; east 40.00°N 80.52°W; west 39.11°N 84.82°W. Those give the [436 × 365 km above](#ohio).
- Its geoshape (P3896) is [Data:Ohio.map](https://commons.wikimedia.org/wiki/Data:Ohio.map): a 55-point outline from Natural Earth Admin 1, also including Lake Erie.

## Possible sources

- Could the USGS have published length or width historically and later dropped it? Apparently not. None of its boundary and area series gives state lengths or widths: Gannett's _Boundaries of the United States and of the Several States and Territories_ (Bulletins 171, 1900, and 226, 1904), _The Areas of the United States, the States, and the Territories_ (Bulletin 302, 1906), Douglas's _Boundaries, Areas, Geographic Centers and Altitudes_ (Bulletins 689, 1923, and 817, 1930), Van Zandt's revisions (Bulletin 1212, 1966, and Professional Paper 909, 1976), and the _Elevations and Distances in the United States_ booklet. They give areas, geographic centers, extreme altitudes and extreme points; the only lengths and widths are for islands and outlying areas (Hawaii's islands, Puerto Rico, Guam and so on). Gannett's state gazetteers mention dimensions in passing, for example _A Gazetteer of Colorado_ (Bulletin 291, 1906): "its length from north to south is 4° of latitude or 276 miles … The length of its north boundary is 366 miles, and of its south boundary 387 miles." All on [pubs.usgs.gov](https://pubs.usgs.gov/) as `bul/NNNN/report.pdf` and `pp/0909/report.pdf`.
- What USGS maps or other resources might they have used in 1977 or earlier when preparing the 1978 edition? Not found. Professional Paper 909 (1976) came out just before the change, but it has no lengths or widths, and its area table (from the 1962 _Statistical Abstract_: Ohio 41,315 total, 41,065 land, 250 water) doesn't match the 1978 almanac's areas (41,222, 40,975, 247) either. Two hints that the figures really are means, which may help the reproduction pass:
  - Colorado: the almanac's 380 × 280 fits the mean of Gannett's north and south boundaries ((366 + 387) ÷ 2 = 376.5) and the 276 mi north–south span.
  - Oregon: 360 × 261 is far below its greatest extents (about 395 east–west and 295 north–south), as expected if the Columbia River boundary pulls the mean north–south span down.
  - "Long" and "Wide" seem to mean the longer and shorter dimension, not north–south and east–west: Colorado's and Oregon's "long" figures are east–west.

## Other published reference materials

- Worldmark Encyclopedia of the States **1995**
  - [Pg 468](https://archive.org/details/worldmarkencyclo00hoeh/page/468/mode/2up): Ohio. "The state's total area is 41,330 sq mi (107,044 sq km), of which land comprises 41,004 sq mi (106,201 sq km) and inland water 326 sq mi (823 sq km). Ohio extends about 210 mi (338 km) E-W; its _maximum_ N-S extension is 230 mi (370 km)." N-S matches older World Almanac value.
  - Pg 487: Oklahoma. "Oklahoma extends 464 mi (747 km) E-W including the panhandle in the NW, which is about 165 mi (266 km) long. The maximum N-S extension is 230 mi (370 km)." No World Almanac values match.
  - The first edition was published in 1981, which is after The World Almanac had updated their values.
- [Geography of Ohio](https://ohiomemory.org/digital/collection/p16007coll33/id/115050) (1923). Author: Roderick Peattie. Publisher: Geological Survey of Ohio (a state agency)
  - "**Nearly square in shape**, of uniform and moderate climate throughout, having no area without a rich natural endowment, its 40,740 square miles support some 5,759,394 people in harmony and prosperity."
  - No relevent length, width, breadth, or extent was located.
- Encyclopaedia Britannica
  - Organized by alphabetical name and split into volumes.
  - Encyclopaedia Britannica 1973, Vol 4
    - [Pg 641](https://archive.org/details/encyclopaediabri0004unse_q8m4/page/n691/mode/2up): "the principal figures are summarized annually in the States Statistical Supplement of the Britannica Book of the Year."
    - Pg 631: "the state extends from latitude 32°30 to 42° N. Extreme longitudinal limits are approximately 114° and 124°29 W. Length of its north-south medial line is 770 mi. (1,239 km.) and its breadth varies from 150 to a maximum of 589 mi. (241 to 948 km.) in an east-west direction." 770 mi matches all versions of the World Almanac, while World Almanac had an extreme of 375 mi and now an average of 250 mi.
  - Britannica Book of the Year 2009
    - [Pg 726](https://archive.org/details/2009britannicabookoftheyearbyencyclopediabritannicaeditorial/page/725/mode/2up): United States in the World Data section. Has tables of state area (sq km and sq mi) and population. No state dimensions located.
  - The New Encyclopaedia Britannica, 2007, Vol 29 Macropaedia
    - US Geography has a map with approximate midpoint coordinates for states and cities on the map. No relevant table for the whole US located.
    - States are grouped by region of the US. Checked Delaware and Washington (pg 448) states. The Physical and Human Geography sections contain descriptions of state regions, including beach lengths, altitude of various planes, valleys, basins, and mountains, and things like that, but not overall state dimensions. State area is mentioned in the intro.
  - Encyclopaedia Britannica Almanac 2005
    - [Pg 770](https://archive.org/details/encyclopaediabri00ency/page/770/mode/2up): States and Other Areas of the United States. The Natural Features section for each state does not have dimensions and only has highest point, not lowest point. No relevant tables found.
    - Apparently condominium, croissant, luge, and catamaran have been winning national spelling bee words.
  - [Encyclopædia Britannica: Discover America](https://archive.org/details/encyclopdiabrita0035unse/mode/2up) (2005)
    - Area is mentioned, but dimensions are not. Overall light on numbers because it is for kids.
  - The Micropaedia (not checked)
- Rand McNally atlases (not checked)
- Information Please Almanac (not checked)

## Territory dimensions for territories other than US states

- Are similar properties on info boxes for counties in the US? What about territories in other large countries? If so, how are they calculated? Mostly not, and rarely with a stated method (checked 2026-12-20):
  - **On Wikipedia:** `Template:Infobox settlement` has had `length_km`, `width_km`, `length_mi`, `width_mi` and `dimensions_footnotes` since 2012-04-18, added by Jimp at Calliopejen1's request for Maldives islands ([request](https://en.wikipedia.org/wiki/Template_talk:Infobox_settlement/Archive_21#Request:_add_length,_width_in_geography_section), [announcement](https://en.wikipedia.org/wiki/Template_talk:Infobox_settlement/Archive_22#Length_and_width)). A search finds 548 articles that fill them in. Of the 485 fetched: 195 Maldives islands, 49 U.S. states, 21 Indian states and union territories, a cluster of Algerian villages, and scattered islands, Chinese counties, regions and neighbourhoods. Only 14 give `dimensions_footnotes`.
  - **US counties:** none. `Infobox U.S. county` has no length or width parameter (0 of 2,966 county articles). Lake County, Indiana, which uses `Infobox settlement` instead, gives 36 × 16 mi, sourced to an 1873 county history.
  - **Countries:** `Infobox country` has no length or width parameter. National extents appear in prose and in official yearbooks instead.
  - **Indian states:** 21 have values, all unsourced in the infobox, with no consistent orientation: Karnataka 489 × 767 and Odisha 500 × 1,030 put the longer figure in `width`, Kerala 560 × 70 doesn't. Some look wrong (Assam 725 × 30).
  - **Official statistics with a defined measure:**
    - Portugal: Statistics Portugal (INE) publishes "Maximum length North/South" and "East/West" (km) for every NUTS region and municipality, from the Directorate-General of Territory's 1:50,000 maps and official administrative map (CAOP). Caldas da Rainha's infobox cites it. The exact computation isn't stated on the pages found.
    - Poland: the statistical yearbook (_Mały Rocznik Statystyczny_) gives the meridional extent, 5°50′ = 649 km, and the latitudinal extent measured along the 52nd parallel, 10°02′ = 689 km: extents in degrees, converted along a line.
    - India: the government's [Know India](https://knowindia.india.gov.in/profile/) portal gives the mainland as about 3,214 km north–south and 2,933 km east–west, "between the extreme latitudes" and longitudes.
    - Canada: Statistics Canada gives the longest east–west distance (5,514 km, Cape Spear to the Yukon–Alaska boundary) and north–south (4,634 km, Cape Columbia to Middle Island) between named points. No per-province figures found.
    - Brazil: IBGE's yearbook tabulates the extreme points and the distances between them.
    - China: county gazetteers (县志) customarily give 东西长 / 南北宽 (east–west length, north–south width) in km, sometimes with the extreme points; two Chinese counties' infoboxes cite their government's figures. No standard method found.
  - **Common pattern:** when a method is stated, it's the distance between extreme points or along one meridian or parallel, a bounding-box measure. None found uses a mean like the World Almanac's.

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

- Where did the World Almanac get these extents? They first appear in the 1978 edition (1977 still has the older 230 × 205 for Ohio), and five states were revised in 2013–2017 ([details](#before-the-geography-pages-netstates-almanac-pages-1999)). The table's "approx. mean" might suggest measurement on maps.
- What "approx. mean" length and width reproduce the almanac's figures after rounding to 10 mi? Candidates for a future pass: slices along lines of latitude (for width) and longitude (for length), averaged with each slice weighted by its length, since meridian slices aren't the same width from top to bottom, which is easier by computer than by hand; possibly dropping a small share of outlying slices at the state's edges. Some figures may also have been eyeballed, with the more precise ones (New Mexico's 343, New York's 283, North Dakota's 211, Oregon's 261, Pennsylvania's 283) from another source.
- Are there existing, durably accessible secondary sources of good quality and clear methodology?

## Appendix: timeline of relevant edits and discussions

Timestamps are UTC from the page histories. "rev" links open the diff for that revision.

| Date | Page | Who | What | Link |
| --- | --- | --- | --- | --- |
| 1978 | _The World Almanac and Book of Facts 1978_ | — | First edition with "Extent in miles, Long / Wide (approx. mean)" at Ohio 220 × 220 (1977: 230 × 205); extents identical to the 1996 edition for all 49 listed states | [Internet Archive](https://archive.org/details/worldalmanacboo00newy/page/456/mode/2up) |
| 1996 | _The World Almanac and Book of Facts 1996_ | — | Same extents as 1978; every listed state matches NETSTATE's almanac pages. (NETSTATE credits the same publisher's _World Almanac of the U.S.A._, 1996.) | [Internet Archive](https://archive.org/details/worldalmanacbo1996fami) |
| 1999-10-09 | NETSTATE Ohio almanac | — | Earliest capture of Ohio's almanac page: "Length 220 miles Width 220 miles" | [capture](https://web.archive.org/web/19991009180955/http://www.netstate.com/states/alma/oh_alma.htm) |
| 2001-11-09 | NETSTATE Ohio geography | — | Earliest Wayback capture; already "220 miles long and 220 miles wide at its most distant points" | [capture](https://web.archive.org/web/20011109000000/http://www.netstate.com/states/geography/oh_geography.htm) |
| 2003-02-01 to 2003-02-07 | All 50 state articles | Sfmontyo | Overview tables with width, length, lat/long ranges and elevations added to every state ("Finally done with adding overview tables to all 50 states", Wyoming, 2003-02-07 00:24) | [contributions](https://en.wikipedia.org/wiki/Special:Contributions/Sfmontyo) |
| 2003-02-04 18:41 | Colorado | Sfmontyo | Colorado's table added with placeholder width and length, filled in on 2003-02-05 as 612 × 451 km ([rev 644710](https://en.wikipedia.org/w/index.php?diff=644710&oldid=prev)); the 2005 discussion traced Colorado's figures to this edit | [rev 642007](https://en.wikipedia.org/w/index.php?title=Colorado&diff=642007&oldid=641913) |
| 2003-02-06 22:03 | Ohio | Sfmontyo | `Width 355 km`, `Length 355 km` added | [rev 648008](https://en.wikipedia.org/w/index.php?diff=648008&oldid=prev) |
| 2003-02-19 14:44 | Wikipedia:WikiProject U.S. states | Sfmontyo | Project's state template gains the overview rows, with width/length defined as "the greatest width/length of the state", after the tables were added | [rev 681853](https://en.wikipedia.org/w/index.php?diff=681853&oldid=681849) |
| 2004-09-07 | Ohio | Ed g2s | Table converted to `Template:US state` (`Width = 355`) | [rev 5705358](https://en.wikipedia.org/w/index.php?diff=5705358&oldid=prev) |
| 2004-12-08 | Minnesota | Rick Block | Minnesota converted to `Template:US state`, giving it template width/length fields (Ohio's conversion, above, was earlier) | [rev 8261161](https://en.wikipedia.org/w/index.php?diff=8261161&oldid=prev) |
| 2005 to 2023 | Iowa | various | Values present (`Width = 320`, `Length = 500` in 2005; later `LengthUS = 199`, `310`, `width_mi = 200`, then `240`) with labels swapped several times; sampled by year, individual edits not traced | — |
| 2005-04-11 to 2005-04-29 | WikiProject talk, "units in the infoboxes" | Rick Block, Gene Nygaard | Rick Block asks whether NETSTATE is good enough (2005-04-28 04:28); Gene Nygaard says the figures were converted from miles, mostly incorrectly; Rick Block traces Colorado to Sfmontyo, source unknown (2005-04-29 14:25) | [Archive 2](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive_2#units_in_the_infoboxes) |
| 2005-06-16 02:46 | WikiProject talk, "width, length, mean elevation" | Rick Block | Asks where the figures came from; no replies | [Archive 2](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive_2#width,_length,_mean_elevation) |
| 2006-01-19 19:29 | "units in the infoboxes" thread | MJCdetroit | Filled in Rick Block's width/length/mean-elevation table from NETSTATE "for lack of a better one" | [Archive 2](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive_2#units_in_the_infoboxes) |
| 2006-05-05 | Ohio | MJCdetroit | Added miles `WidthUS = 220`, `LengthUS = 220` ("Infobox and conversions per WP:MOSNUM") | [rev 51697280](https://en.wikipedia.org/w/index.php?diff=51697280&oldid=prev) |
| 2007-03-02 | Florida | Jjames3000 | Replaces NETSTATE's 500 × 160 with 447 × 361, citing the State of Florida's quick facts page | [rev 111954169](https://en.wikipedia.org/w/index.php?diff=111954169&oldid=prev) |
| 2007-10-07 06:50 | WikiProject talk, "Source for latitude and longitude?" | SEWilco | "probably come from United States Geological Survey data"; no source found | [Archive 1](https://en.wikipedia.org/wiki/Wikipedia_talk:WikiProject_U.S._states/Archive1#Source_for_latitude_and_longitude?) |
| 2009-07-22 | Minnesota | Kablammo | After an IP questions 400 × 250 on the talk page, changes the width to 200–350 mi from Explore Minnesota | [rev 303604865](https://en.wikipedia.org/w/index.php?diff=303604865&oldid=prev), [talk](https://en.wikipedia.org/wiki/Talk:Minnesota/Archive_7#Dimensions) |
| 2012-04-18 | Template:Infobox settlement | Jimp | Adds `length_km`, `width_km`, `length_mi`, `width_mi` and `dimensions_footnotes`, requested on 2012-03-01 by Calliopejen1 for Maldives islands | [announcement](https://en.wikipedia.org/wiki/Template_talk:Infobox_settlement/Archive_22#Length_and_width) |
| 2013–2015 | _The World Almanac and Book of Facts_ | — | Revises Delaware to 96 × 30 and Florida to 447 × 361 (2012 still has the 1978 figures; 2015 has the new ones) | [2015, pg 434](https://archive.org/details/worldalmanacbook0000unse/page/434/mode/2up) |
| 2016-09-13 | Arkansas | KylieTastic | 240 × 270 "from google maps" | [rev 739301507](https://en.wikipedia.org/w/index.php?diff=739301507&oldid=prev) |
| 2016–2017 | _The World Almanac and Book of Facts_ | — | Revises Idaho to 479 × 305, South Dakota to 370 × 210 and Tennessee to 491 × 115; unchanged through 2025 | [2017, pg 453](https://archive.org/details/worldalmanacbook2017unse/page/452/mode/2up) |
| 2019-08-10 12:53 | Template:Infobox U.S. state | TerraCyprus | Made a wrapper of Infobox settlement, after a Templates for discussion; dimensions now displayed by `Infobox settlement/lengthdisp` | [rev 910209621](https://en.wikipedia.org/w/index.php?diff=910209621&oldid=prev) |
| 2019-08-19 | Ohio | TerraCyprus | Parameters renamed to `width_mi`/`width_km`; values unchanged | [rev 911601591](https://en.wikipedia.org/w/index.php?diff=911601591&oldid=prev) |
| 2020-06-28 | Texas | Carlstak | Length 790 → 801 mi per the _Texas Almanac_ | [rev 964956170](https://en.wikipedia.org/w/index.php?diff=964956170&oldid=prev) |
| 2022-07-14 | California | Binksternet | Length 769 → 760 mi per Selby's _Rediscovering the Golden State_ (2018) | [rev 1098241884](https://en.wikipedia.org/w/index.php?diff=1098241884&oldid=prev) |
| 2023-07-28 | Iowa | Anastasia270 | `width_mi` (240) and the other dimension values blanked, no edit summary; the empty fields were removed later (edit not traced) | [rev 1167623428](https://en.wikipedia.org/w/index.php?diff=1167623428&oldid=prev) |
| 2025-06-29 | Maryland | Adavidb | 200 × 125 mi per the _Maryland Manual_, rounded to 5 mi | [rev 1297931787](https://en.wikipedia.org/w/index.php?diff=1297931787&oldid=prev) |
| 2025-09-25 01:46–01:53 | Module:ConvertIB, Template:Infobox settlement/lengthdisp | Hike395 | `lengthdisp` converted to Lua; displays miles converted from km whenever km is given, so Ohio shows 221 mi instead of the stored 220 | [module rev 1313230072](https://en.wikipedia.org/w/index.php?diff=1313230072&oldid=prev), [template rev 1313231248](https://en.wikipedia.org/w/index.php?diff=1313231248&oldid=prev) |
