# Draft Content

## About

That Ohio is perfectly square has long amazed me. Length 221 mi. Width 221 mi. But no one talks about how square Ohio is. Websites about square states pick a single definition of square and don't justify their approach or offer much beyond their list. Some of them reward rectangles over squares. [TODO: name or link examples, or keep it general.] So I decided to make a website that can put a little emphasis on how square Ohio is, while also enabling visitors to explore the details too.

I added a few ways to measure states, like aspect ratio and bounding box fill. And I added some projections and other options. But Ohio wasn't measuring 221 mi square under any of the combinations. One measurement was 247 mi x 227 mi on a sphere, excluding the Great Lakes. I had to return to the (tertiary) source: Wikipedia. It turns out that the numbers weren't backed by a citation but came from NETSTATE, a state-facts website that reported Ohio is "220 miles long and 220 miles wide at its most distant points" by November 2001. NETSTATE went recently offline, no later than December 2026. It didn't define its approach well: only 8 of its 50 state pages said anything about method, and those just said "at its most distant points". But NETSTATE didn't actually give the 221 mi currently shown on Wikipedia (as of 2026-12-15). So let's follow the game of telephone:

- [TODO: address The World Alamanac info. Do we need to check altitude? Maybe cite where NETSTATE was mentioned on wikipedia and not just in clean searches of the internet?]
- 2003-02-06: Sfmontyo [added](https://en.wikipedia.org/w/index.php?diff=648008&oldid=prev) an overview table to Ohio's article giving its width and length as 355 km, with no source. Its latitude and longitude ranges match NETSTATE's word for word, and its elevations match too. 220 mi is 354.1 km, so 355 is NETSTATE's 220 mi converted and rounded to the nearest 5 km, as in most of the states' tables (35 of 49). The same week, Sfmontyo added tables like it to all 50 state articles.
  - I initially suspected NETSTATE may have measured distances on a physical map with a ruler and that's why the numbers appear to be rounded: 89 of the 99 figures on its state pages (2005 copies) are multiples of 10 mi. Its figures fit that: its lengths generally match states' full extents along a main direction (variously E-W, N-S, or diagonal), and its widths best match a single line across the middle, not the widest point.
- 2006-05-05: MJCdetroit [added](https://en.wikipedia.org/w/index.php?diff=51697280&oldid=prev) miles: 220 × 220, NETSTATE's figure. Converting 355 km would have given 221.
- 2025-09-25: Hike395 [converted](https://en.wikipedia.org/w/index.php?diff=1313231248&oldid=prev) the code that displays the infobox's width and length to Lua ([`Module:ConvertIB`](https://en.wikipedia.org/wiki/Module:ConvertIB)). The new code shows miles converted from the kilometers whenever both are stored, so Ohio has displayed 221 mi since then, even though 220 mi is still stored.

[Toggle, hidden by default: "Show the full history"]

To support the claims of squareness, this site allows you to explore many combinations of options. Over 100! Values used during calculations are generally available on hover, and values measured from a distorted projection are marked [map symbol] and have the real-map values available on hover.

I hope you enjoy this site and learn something about the ways US states are _(or aren't)_ square!

### Full history (behind the toggle)

Details from docs/wikipedia.md that don't change Ohio's numbers but show how they came about. Related discussions are grouped with the change they led to.

- **1978: The World Almanac.** _The World Almanac and Book of Facts 1978_ is the first World Almanac edition to report that Ohio is 220 x 220 mi. The columns are labelled "Extent in miles, Long / Wide (approx. _mean_)".
  - From 1906 (or earlier) through 1977, a different set of lengths and widths had been reported by The World Almanac. Ohio was 230 x 205 mi. And these were defined as "_Extreme_ Breadth" (E-W) and "_Extreme_ Length" (N-S). So the old definition from this publisher was extremes on a compass rose, and the newer one is average. How Ohio's extreme length of 205 mi was increased to an average of 220 mi is a mystery.
  - Caveat: The older numbers made a brief comeback in _The New American Gazetteer_ (1984), _Geo-Data: The World Almanac Gazetteer_ (1983), and _World Data_ (1983), which are Signet, Gale, and World Almanac editions of the same material.
- **~1996-1999: NETSTATE's almanac pages.** NETSTATE's earliest state-specific pages, almanac pages archived in October 1999, give the same state figures as The World Almanac has reported since 1978. For pages that provide attribution, they credit _The World Almanac of the U.S.A._ (1996, from the same publisher).
- **2001: NETSTATE's geography pages.** Its Ohio geography page gives 220 × 220 mi "at its most distant points", the latitude and longitude ranges, and elevations; the earliest archived copy is from 2001-11-09. Only 8 of the 50 geography pages add "at its most distant points", which turns the almanac's mean into a maximum.
- **2003-02-01 to 2003-02-07: tables for all 50 states.** Sfmontyo added overview tables with width and length to every state article in one week ("Finally done with adding overview tables to all 50 states"), none with a source. The first few (California to Idaho) had placeholder text, filled in a day or two later; Hawaii's never was. Colorado's, added on 2003-02-04 and filled in the next day, is the one later traced in the 2005 discussion.
  - Every value is NETSTATE's miles converted to kilometers, mostly rounded to the nearest 5 km (35 of the 49 states with values; a few to the nearest 1 or 10 km). The longer figure is always the "length".
  - Oklahoma's table even has NETSTATE's 2003 figures (400 × 220 mi), which NETSTATE later changed to 478 × 231.
  - On 2003-02-19, twelve days after finishing the tables, Sfmontyo added the same rows to the WikiProject's state template, defining the fields as "the greatest width of the state" and "the greatest length of the state". So the definition was written for values already in place, and the edit's "talk page discussion" was about county lists and city headings, not dimensions.
  - Ohio's table doesn't agree with itself: its own latitude range spans about 391 km north–south, not 355.
- **2004: tables become templates.** Ed g2s converted Ohio's table to the `US state` infobox template on 2004-09-07, keeping 355 km. Other states were converted over the following months (Minnesota by Rick Block on 2004-12-08).
- **2005–2006: where do the numbers come from?** In a WikiProject discussion about showing miles beside kilometers:
  - Rick Block asked whether NETSTATE was "a good enough source" (2005-04-28).
  - Gene Nygaard replied that whoever added the figures started from miles and feet and "converted them--incorrectly in most cases", and asked what width and length even mean for Florida, Alaska or Hawaii.
  - Rick Block traced Colorado's figures to Sfmontyo's 2003 edit, without finding a source (2005-04-29), and asked again in a separate post in June 2005, which got no replies.
  - MJCdetroit filled in the discussion's table of widths and lengths from NETSTATE "for lack of a better one" (2006-01-19), and four months later added Ohio's miles (2006-05-05, the main timeline above).
- **2007-10-07: lat/long sources.** A question about the source of the latitude and longitude ranges got only a guess: "probably come from United States Geological Survey data" (SEWilco).
- **2019-08-19: renamed fields.** TerraCyprus renamed Ohio's fields to today's `width_mi` / `width_km`; values unchanged.
- **2025-09-25: miles shown from kilometers.** See the main timeline.
  - The state infobox has used the general settlement infobox's display code since TerraCyprus made it a wrapper on 2019-08-10. Until 2025, that code showed both stored values as they were: "220 mi (355 km)".
  - Hike395 rewrote the code in Lua over a few days (area on 2025-09-24, length on 2025-09-25). The new length code takes the kilometers whenever they're given and converts them, ignoring the stored miles.
  - No discussion of the change in what's displayed was found; it looks like a side effect of the rewrite. Archived copies of Ohio's article show 220 mi on 2025-09-02 and 221 mi on 2025-10-15.
- **2023-07-28: Iowa loses its values.** Iowa's figures had their labels swapped several times since 2005; Anastasia270 blanked them, with no edit summary, and the empty fields were later removed. Iowa is the one state with no width or length today.
- **Today, across all states** (captured 2026-12-01):
  - 18 of the 47 states with two plain numbers still match NETSTATE exactly.
  - Only four cite a source: Kansas cites NETSTATE, Texas the Texas Almanac, Michigan the _Michigan in Brief_ booklet, and North Carolina a map tool plotting coordinates from another Wikipedia article.
  - 26 of the 49 states with values display something different from what's stored, as Ohio does; most by 1–5 mi, a few by more where the stored miles and kilometers disagree (Indiana stores 278 mi but displays 268). All of these date from the 2025 change. [TODO maybe a little more detail on the alignment of stored mi, km, and displayed mi, as relevant]
  - Compared with measured north–south and east–west extents, the median difference is 9% [TODO: link to the methodology page, once it exists].
- **2026: NETSTATE goes offline.** Last archived 2026-05-16; its pages returned errors by 2026-12-01.
- [TODO: a proposal on Wikipedia, if made (docs/wikipedia.md, "Proposing an Update")]

## Glossary

Context: Some of these might already have hints on them in some places. A glossary can have longer definitions and better place relations between terms. The goal is to be brief but adequately thorough.

What it would do (a later task, not for launch; see TODO.md):

- One entry per term, with an anchor, so hints, hover tips, metric descriptions and table headings can link to it. This would not necessarily replace hover tips, but aggregate terms where they can be reviewed, benefitting someone wanting to see them all at once or relative to each other. Entries link to related terms ("see also", "contrast with"), so the relations live in one place rather than in each hint.
- Grouped by topic (below), with an alphabetical index if the list gets long.
- Small diagrams where words struggle: great vs. small circle, the box types, spherical excess, the diagonal test's lines.
- Says where the site's usage is narrower or looser than the usual one (e.g. "square" on a sphere, "projection" covering the sphere).
- Reachable from the header or an icon on tables; reuses the existing hover-tip text as the short form of each definition, so the two don't drift.

Terms marked (tip) already have a hover-tip definition (`src/ui/sideLegend.ts`); (hint) are described in an option's hint; (desc) in a metric or projection description.

### On the globe

- Latitude
- Longitude
- Meridian (tip)
- Parallel (tip)
- Equator
- Pole; moved pole (boxes drawn around a pole other than the real one) (hint)
- Antimeridian (why Alaska's Aleutians are shifted)
- Great circle
- Small circle (the opposite of a great circle; every parallel but the equator is one)
- Geodesic (tip): the shortest path; a great-circle arc on a sphere, but not on an ellipsoid
- Rhumb line (tip): constant compass bearing; straight on Mercator
- Sphere; ellipsoid (WGS 84; GRS 80 and NAD 83 as the Census data's)
- Centroid (used to center the local projection and the moved pole)
- Graticule (the latitude and longitude lines drawn on maps)

### Maps and projections

- Projection (maybe both for cartography and some math; might cover usage of projection to mean a sphere or ellipsoid)
- Equal-area
- Conformal
- Distortion; map length and map area vs. ground length and area (the [map symbol] values)
- Standard parallel (hint)
- Each projection by name (desc): Albers equal-area conic; Lambert azimuthal equal-area (local); Mercator; equirectangular (plate carrée); Albers USA (the state picker only, never for rankings)

### Boxes

- Bounding box
- Latitude and longitude box (hint)
- Spherical rectangle (hint); spherical parallelogram (hint); spherical isosceles trapezoid (hint); Saccheri quadrilateral (hint)
- Line of symmetry
- Spherical excess (why great-circle boxes have angles over 90°)
- Orientation: aligned to the map; any angle (smallest area) (hint)
- Square, on a sphere (no shape has four equal sides and four equal angles; what "square" means for each box) (hint)
- Box proportions: rectangle or square
- Widest at one latitude; tallest at one longitude; band (hint)

### Metrics and results

- Aspect ratio (desc)
- Fill (desc)
- Diagonal test (desc): long line, short line, crossing parts, average
- Border length; ideal square (the square with the state's area) (desc)
- Box perimeter (desc)
- Compactness (what border length measures, and why circles would win)
- Score; rank; ties (the extra digit on hover)
- Sensitive to outline detail (the hint warnings)

### Data

- Boundary data: Census cartographic boundary files; scale (1:500k, 1:5m, 1:20m)
- Simplified outline (drawing only, not calculations)
- Parts (islands, peninsulas; all kept)
- Land and water (clipped at the coastline, but most inland water and some bays included; Great Lakes excluded)
- Coastline paradox (why border length depends so much on detail)
