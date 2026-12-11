#!/usr/bin/env python3
"""
Squarest States favicon generator.

Builds the two round-2 picks from real state outlines:

  pin        Square-head map pin with the state cut out of the head
             (default: Missouri, blueprint palette, state at 82% of the head,
             corner radius 5, shadow on; --no-tile drops the background,
             --outline draws a line around the pin in the tile's color)
  graticule  The state on an exaggerated conic grid
             (default: Missouri, survey palette, medium curve, favicon keeps
             only the four edge lines, favicon line weight 0.8)

Running with no arguments builds both picks into ./favicons/.

Each design comes in two cuts, as on the design canvas:
  full     100-unit mark for 64 px and up (logo.svg, apple-touch, manifest icons;
           with --no-tile, logo.svg is trimmed to the pin)
  favicon  32-unit simplified cut for 16-48 px (favicon.svg, favicon.ico)

Outputs per design:
  logo.svg, favicon.svg, favicon.ico (16/32/48), favicon-16/32/48.png,
  apple-touch-icon.png (180, square corners), icon-192.png, icon-512.png,
  site.webmanifest, head.html

Geometry source: us-atlas@3 states-10m.json (Census cartographic boundaries,
TopoJSON). Pass --topojson PATH to use a local copy, or --geojson PATH
[--name-field FIELD] to use your own outlines. With neither, the script
downloads us-atlas once from jsDelivr and caches it next to this file.

Requirements: Python 3.8+, standard library only for the SVG and ICO files.
PNG and ICO output needs cairosvg (pip install cairosvg) or rsvg-convert on
PATH; without either, only the SVG files are written.

Examples:
  python squarest_favicons.py
  python squarest_favicons.py pin --state Minnesota --size 0.85 --radius 0 --no-shadow
  python squarest_favicons.py graticule --curve strong --grid 2 --weight 1.0
  python squarest_favicons.py pin --palette survey -o out/pin-survey
  python squarest_favicons.py pin --no-tile --outline 2 -o favicons/pin-blueprint-outline
"""

import argparse
import json
import math
import os
import shutil
import struct
import subprocess
import sys
import urllib.request

US_ATLAS_URL = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json"
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".us-atlas-states-10m.json")

PALETTES = {
    "blueprint": {
        "tile": "#164E87",
        "paper_grid": True,          # faint 10-unit grid on the full mark
        "pin": "#FFFFFF", "hole": "#164E87", "shadow": ("#0B2C4F", 0.6),
        "land_fill": "#FFFFFF", "land_stroke": "#FFFFFF",
        "grat": ("#8DB6E2", 0.55), "frame_full": ("#FFFFFF", 0.85),
        "grat_fav": ("#8DB6E2", 0.6), "frame_fav": ("#8DB6E2", 1.0),
    },
    "survey": {
        "tile": "#F4EEDF",
        "paper_grid": False,
        "pin": "#2A2520", "hole": "#DEC896", "shadow": ("#9C8F78", 0.45),
        "land_fill": "#DEC896", "land_stroke": "#4A3B25",
        "grat": ("#9C8F78", 0.6), "frame_full": ("#2A2520", 0.8),
        "grat_fav": ("#9C8F78", 0.6), "frame_fav": ("#2A2520", 0.7),
    },
}
CURVES = {"subtle": 6.0, "medium": 12.0, "strong": 20.0}  # half-angle of the state's longitude span, degrees


# --------------------------------------------------------------------------- data

def load_states(args):
    """Return {state name: [outer ring, ...]} with rings as [(lon, lat), ...]."""
    if args.geojson:
        with open(args.geojson, encoding="utf-8") as f:
            gj = json.load(f)
        out = {}
        for feat in gj.get("features", []):
            props = feat.get("properties") or {}
            name = props.get(args.name_field) if args.name_field else next(
                (props[k] for k in ("name", "NAME", "STATE_NAME", "state", "State") if k in props), None)
            geom = feat.get("geometry") or {}
            polys = [geom["coordinates"]] if geom.get("type") == "Polygon" else geom.get("coordinates", [])
            if name:
                out[name] = [[tuple(p[:2]) for p in poly[0]] for poly in polys]
        return out

    path = args.topojson
    if not path:
        path = CACHE
        if not os.path.exists(path):
            print(f"Downloading {US_ATLAS_URL} ...", file=sys.stderr)
            try:
                urllib.request.urlretrieve(US_ATLAS_URL, path)
            except Exception as e:  # noqa: BLE001
                sys.exit(f"Could not download us-atlas ({e}). Download states-10m.json from "
                         f"{US_ATLAS_URL} (or `npm install us-atlas`) and pass --topojson PATH.")
    with open(path, encoding="utf-8") as f:
        topo = json.load(f)
    return decode_topojson(topo, "states")


def decode_topojson(topo, obj_name):
    tr = topo.get("transform")
    arcs = []
    for arc in topo["arcs"]:
        if tr:
            (sx, sy), (tx, ty) = tr["scale"], tr["translate"]
            x = y = 0
            pts = []
            for dx, dy in arc:
                x += dx
                y += dy
                pts.append((x * sx + tx, y * sy + ty))
        else:
            pts = [tuple(p) for p in arc]
        arcs.append(pts)

    def ring(indices):
        pts = []
        for i in indices:
            a = arcs[i] if i >= 0 else arcs[~i][::-1]
            pts.extend(a if not pts else a[1:])
        return pts

    out = {}
    for g in topo["objects"][obj_name]["geometries"]:
        name = (g.get("properties") or {}).get("name")
        if g["type"] == "Polygon":
            polys = [g["arcs"]]
        elif g["type"] == "MultiPolygon":
            polys = g["arcs"]
        else:
            continue
        out[name] = [ring(p[0]) for p in polys]   # outer rings only
    return out


# --------------------------------------------------------------------------- geometry helpers

def ring_area(r):
    a = 0.0
    for i in range(len(r)):
        x1, y1 = r[i]
        x2, y2 = r[(i + 1) % len(r)]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2


def centroid(rings):
    """Area-weighted planar centroid in lon/lat (close to d3.geoCentroid at state scale)."""
    A = cx = cy = 0.0
    for r in rings:
        for i in range(len(r)):
            x1, y1 = r[i]
            x2, y2 = r[(i + 1) % len(r)]
            c = x1 * y2 - x2 * y1
            A += c
            cx += (x1 + x2) * c
            cy += (y1 + y2) * c
    A /= 2
    return cx / (6 * A), cy / (6 * A)


def densify(r, step=0.05):
    out = []
    for i in range(len(r) - 1):
        (x1, y1), (x2, y2) = r[i], r[i + 1]
        n = max(1, math.ceil(math.hypot(x2 - x1, y2 - y1) / step))
        for k in range(n):
            out.append((x1 + (x2 - x1) * k / n, y1 + (y2 - y1) * k / n))
    return out


def keep_main(rings, frac=0.002):
    big = max(ring_area(r) for r in rings)
    return [r for r in rings if ring_area(r) >= big * frac]


def bbox(rings):
    xs = [p[0] for r in rings for p in r]
    ys = [p[1] for r in rings for p in r]
    return min(xs), min(ys), max(xs), max(ys)


def fit(b, box):
    """Map bbox b into box (x, y, w, h), preserving aspect, centered."""
    x0, y0, x1, y1 = b
    bx, by, bw, bh = box
    s = min(bw / (x1 - x0), bh / (y1 - y0))
    ox = bx + (bw - (x1 - x0) * s) / 2
    oy = by + (bh - (y1 - y0) * s) / 2
    return lambda p: (ox + (p[0] - x0) * s, oy + (p[1] - y0) * s)


def simplify(pts, tol):
    """Douglas-Peucker on an open polyline (first and last points kept)."""
    if len(pts) < 3:
        return list(pts)
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    t2 = tol * tol
    while stack:
        a, b = stack.pop()
        (ax, ay), (bx, by) = pts[a], pts[b]
        dx, dy = bx - ax, by - ay
        L = dx * dx + dy * dy
        best, idx = 0.0, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            if L == 0:
                d = (px - ax) ** 2 + (py - ay) ** 2
            else:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / L))
                d = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2
            if d > best:
                best, idx = d, i
        if best > t2:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(pts, keep) if k]


def num(v):
    s = f"{round(v, 1):.1f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def poly_d(pts, tol, close):
    p = simplify(pts, tol)
    return "M" + "L".join(f"{num(x)} {num(y)}" for x, y in p) + ("Z" if close else "")


def rings_d(rings, T, tol):
    return "".join(poly_d([T(p) for p in r], tol, True) for r in rings)


def inside_rounded(x, y, S, rx, inset):
    if x < inset or y < inset or x > S - inset or y > S - inset:
        return False
    cx = rx if x < rx else (S - rx if x > S - rx else x)
    cy = rx if y < rx else (S - rx if y > S - rx else y)
    return math.hypot(x - cx, y - cy) <= rx - inset


def clipped_lines_d(lines, T, S, rx, inset, tol):
    d = ""
    for line in lines:
        run = []
        for p in line:
            q = T(p)
            if inside_rounded(q[0], q[1], S, rx, inset):
                run.append(q)
            else:
                if len(run) > 1:
                    d += poly_d(run, tol, False)
                run = []
        if len(run) > 1:
            d += poly_d(run, tol, False)
    return d


def rounded_rect_d(x0, y0, x1, y1, r):
    if r <= 0:
        return f"M{num(x0)} {num(y0)}H{num(x1)}V{num(y1)}H{num(x0)}Z"
    return (f"M{num(x0 + r)} {num(y0)}H{num(x1 - r)}A{num(r)} {num(r)} 0 0 1 {num(x1)} {num(y0 + r)}"
            f"V{num(y1 - r)}A{num(r)} {num(r)} 0 0 1 {num(x1 - r)} {num(y1)}H{num(x0 + r)}"
            f"A{num(r)} {num(r)} 0 0 1 {num(x0)} {num(y1 - r)}V{num(y0 + r)}A{num(r)} {num(r)} 0 0 1 {num(x0 + r)} {num(y0)}Z")


# --------------------------------------------------------------------------- projections

def albers_outline(lonlat_rings):
    """State outline in an Albers equal-area conic (29.5/45.5) centred on the state,
    normalised so its longer side is 100 units, y down."""
    rings = keep_main(lonlat_rings)
    lon0, lat0 = centroid(rings)
    p1, p2 = math.radians(29.5), math.radians(45.5)
    n = (math.sin(p1) + math.sin(p2)) / 2
    C = math.cos(p1) ** 2 + 2 * n * math.sin(p1)
    rho = lambda phi: math.sqrt(C - 2 * n * math.sin(phi)) / n
    rho0 = rho(math.radians(lat0))

    def P(ll):
        th = n * math.radians(ll[0] - lon0)
        r = rho(math.radians(ll[1]))
        return r * math.sin(th), -(rho0 - r * math.cos(th))

    proj = [[P(p) for p in densify(r)] for r in rings]
    x0, y0, x1, y1 = bbox(proj)
    s = 100 / max(x1 - x0, y1 - y0)
    norm = [[((x - x0) * s, (y - y0) * s) for x, y in r] for r in proj]
    return norm, (x1 - x0) * s, (y1 - y0) * s


def exaggerated_conic(lonlat_rings, half_angle_deg):
    """Equidistant conic with an exaggerated cone so parallels visibly curve.
    Returns projected rings, a projector, and the state's lon/lat bounds."""
    rings = keep_main(lonlat_rings)
    lon0, lat0 = centroid(rings)
    lonmin, latmin, lonmax, latmax = bbox(rings)
    lon_span, lat_span = lonmax - lonmin, latmax - latmin
    k = math.radians(half_angle_deg) / (lon_span / 2)
    R0 = math.cos(math.radians(lat0)) / k - lat_span / 2   # keeps true E-W scale mid-state

    def X(ll):
        a = (ll[0] - lon0) * k
        r = R0 + (latmax - ll[1])
        return r * math.sin(a), r * math.cos(a)

    return [[X(p) for p in densify(r)] for r in rings], X, (lonmin, latmin, lonmax, latmax)


# --------------------------------------------------------------------------- SVG building

def path(d, fill="none", stroke=None, width=None, fill_opacity=None, stroke_opacity=None, dash=None):
    if not d:
        return ""
    a = [f'd="{d}"', f'fill="{fill}"']
    if fill_opacity is not None:
        a.append(f'fill-opacity="{fill_opacity:g}"')
    if stroke:
        a += [f'stroke="{stroke}"', f'stroke-width="{width:g}"', 'stroke-linejoin="round"']
        if stroke_opacity is not None:
            a.append(f'stroke-opacity="{stroke_opacity:g}"')
        if dash:
            a.append(f'stroke-dasharray="{dash}"')
    return f"<path {' '.join(a)}/>"


def svg_doc(size, body, title, crop=None):
    """`crop` (x, y, w, h) trims the canvas to that part, e.g. to drop empty sides around a
    mark with no tile."""
    x, y, w, h = crop or (0, 0, size, size)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{num(x)} {num(y)} {num(w)} {num(h)}" '
            f'width="{num(w)}" height="{num(h)}"><title>{title}</title>{body}</svg>\n')


def tile(mode, pal, square=False):
    S, rx = (100, 9) if mode == "full" else (32, 4)
    out = path(rounded_rect_d(0, 0, S, S, 0 if square else rx), fill=pal["tile"])
    if mode == "full" and pal["paper_grid"]:
        d = "".join(f"M{v} 3V97M3 {v}H97" for v in range(10, 100, 10))
        out += path(d, stroke="#FFFFFF", width=0.35, stroke_opacity=0.12)
    return out


def build_pin(rings, pal, size=0.82, radius=5.0, shadow=True, tiled=True, outline=0.0):
    """`tiled=False` leaves the background transparent (the apple-touch icon keeps it, as iOS
    fills transparency with black); `outline` is a line around the pin in the tile's color,
    in full-mark units (the favicon cut gets 0.6 of it, so it holds up at 16 px)."""
    norm, w, h = albers_outline(rings)
    r = max(0.0, min(15.0, radius))

    def pin_d(x0, y0, x1, y1, tl, tip, tr, tip_y, rad):
        q = lambda v: num(v)
        if rad <= 0:
            return f"M{x0} {y0}H{x1}V{y1}H{tr}L{tip} {tip_y}L{tl} {y1}H{x0}Z"
        return (f"M{q(x0 + rad)} {y0}H{q(x1 - rad)}A{q(rad)} {q(rad)} 0 0 1 {x1} {q(y0 + rad)}"
                f"V{q(y1 - rad)}A{q(rad)} {q(rad)} 0 0 1 {q(x1 - rad)} {y1}H{tr}L{tip} {tip_y}L{tl} {y1}"
                f"H{q(x0 + rad)}A{q(rad)} {q(rad)} 0 0 1 {x0} {q(y1 - rad)}V{q(y0 + rad)}"
                f"A{q(rad)} {q(rad)} 0 0 1 {q(x0 + rad)} {y0}Z")

    def hole(cx, cy, side, norm_tol):
        # norm_tol is in the outline's 100-unit space, so detail scales with the hole
        k = size * side / max(w, h)
        ox, oy = cx - w * k / 2, cy - h * k / 2
        return rings_d(norm, lambda p: (ox + p[0] * k, oy + p[1] * k), norm_tol * k)

    def pin(d, width):
        if outline > 0:
            return path(d, fill=pal["pin"], stroke=pal["tile"], width=round(width, 2))
        return path(d, fill=pal["pin"])

    def body(mode, square=False):
        if mode == "full":
            b = tile("full", pal, square) if tiled or square else ""
            if shadow:
                b += path("M40 91.5A10 2.6 0 1 0 60 91.5A10 2.6 0 1 0 40 91.5Z",
                          fill=pal["shadow"][0], fill_opacity=pal["shadow"][1])
            b += pin(pin_d(24, 6, 76, 58, 39, 50, 61, 86, r), outline)
            b += path(hole(50, 32, 52, 0.35), fill=pal["hole"])
            return b
        b = tile("fav", pal, square) if tiled or square else ""
        b += pin(pin_d(6, 1, 26, 21, 12, 16, 20, 31, r * 20 / 52), outline * 0.6)
        b += path(hole(16, 11, 20, 1.6), fill=pal["hole"])
        return b

    if not tiled:
        # Without a tile, logo.svg is trimmed to the pin (plus its outline and shadow). The
        # favicon cut stays square for browsers; its pin already spans the full height.
        pad = outline / 2
        bottom = 91.5 + 2.6 if shadow else 86 + pad
        body.crop = (24 - pad, 6 - pad, 52 + 2 * pad, bottom - (6 - pad))
    return body


def build_graticule(rings, pal, curve="medium", grid="frame", weight=0.8, fill=0.3):
    proj, X, (lonmin, latmin, lonmax, latmax) = exaggerated_conic(rings, CURVES[curve])
    b = bbox(proj)

    def mer(lo):
        return [X((lo, latmin - 10 + i * 0.1)) for i in range(int((latmax - latmin + 20) / 0.1) + 1)]

    def par(la):
        return [X((lonmin - 16 + i * 0.1, la)) for i in range(int((lonmax - lonmin + 32) / 0.1) + 1)]

    def lines(step):
        out = []
        lo = math.ceil((lonmin - 14) / step) * step
        while lo <= lonmax + 14:
            out.append(mer(lo))
            lo += step
        la = math.ceil((latmin - 9) / step) * step
        while la <= latmax + 9:
            out.append(par(la))
            la += step
        return out

    frame = [mer(lonmin), mer(lonmax), par(latmin), par(latmax)]
    blueprint = pal["paper_grid"]

    def land(d, width):
        if blueprint:
            return path(d, fill=pal["land_fill"], fill_opacity=fill, stroke=pal["land_stroke"], width=width)
        return path(d, fill=pal["land_fill"], stroke=pal["land_stroke"], width=width)

    def body(mode, square=False):
        if mode == "full":
            T = fit(b, (20, 20, 60, 60))
            out = tile("full", pal, square)
            out += path(clipped_lines_d(lines(1), T, 100, 9, 2.5, 0.25), stroke=pal["grat"][0], width=0.45,
                        stroke_opacity=pal["grat"][1])
            out += path(clipped_lines_d(frame, T, 100, 9, 2.5, 0.2), stroke=pal["frame_full"][0], width=0.9,
                        stroke_opacity=pal["frame_full"][1], dash="2.2 1.6")
            out += land(rings_d(proj, T, 0.2), 1.3 if blueprint else 1.1)
            return out
        T = fit(b, (4, 4, 24, 24))
        out = tile("fav", pal, square)
        if grid in ("1", "2"):
            out += path(clipped_lines_d(lines(int(grid)), T, 32, 4, 1, 0.3), stroke=pal["grat_fav"][0],
                        width=round(0.6 * weight, 2), stroke_opacity=pal["grat_fav"][1])
        out += path(clipped_lines_d(frame, T, 32, 4, 1, 0.25), stroke=pal["frame_fav"][0],
                    width=round(1.1 * weight, 2), stroke_opacity=pal["frame_fav"][1])
        out += land(rings_d(proj, T, 0.3), round(1.1 * weight, 2))
        return out

    return body


# --------------------------------------------------------------------------- rasters and ICO

def rasterizer():
    try:
        import cairosvg  # noqa: F401
        return "cairosvg"
    except ImportError:
        pass
    if shutil.which("rsvg-convert"):
        return "rsvg-convert"
    return None


def render_png(svg_text, px, kind):
    if kind == "cairosvg":
        import cairosvg
        return cairosvg.svg2png(bytestring=svg_text.encode("utf-8"), output_width=px, output_height=px)
    res = subprocess.run(["rsvg-convert", "-w", str(px), "-h", str(px)], input=svg_text.encode("utf-8"),
                         capture_output=True, check=True)
    return res.stdout


def write_ico(path_out, pngs):
    """PNG-compressed ICO; every current browser reads it."""
    header = struct.pack("<HHH", 0, 1, len(pngs))
    offset = 6 + 16 * len(pngs)
    entries, data = b"", b""
    for px, blob in pngs:
        dim = 0 if px >= 256 else px
        entries += struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(blob), offset + len(data))
        data += blob
    with open(path_out, "wb") as f:
        f.write(header + entries + data)


# --------------------------------------------------------------------------- main

def emit(body, outdir, title, settings):
    os.makedirs(outdir, exist_ok=True)
    full_svg = svg_doc(100, body("full"), title)
    logo_svg = svg_doc(100, body("full"), title, getattr(body, "crop", None))
    fav_svg = svg_doc(32, body("fav"), title)
    touch_svg = svg_doc(100, body("full", square=True), title)
    with open(os.path.join(outdir, "logo.svg"), "w", encoding="utf-8") as f:
        f.write(logo_svg)
    with open(os.path.join(outdir, "favicon.svg"), "w", encoding="utf-8") as f:
        f.write(fav_svg)
    with open(os.path.join(outdir, "settings.json"), "w", encoding="utf-8") as f:
        json.dump(settings, f, indent=2)
    with open(os.path.join(outdir, "site.webmanifest"), "w", encoding="utf-8") as f:
        json.dump({"name": "Squarest States", "short_name": "Squarest", "icons": [
            {"src": "/icon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png"}],
            "theme_color": settings["tile"], "background_color": settings["tile"], "display": "standalone"}, f, indent=2)
    with open(os.path.join(outdir, "head.html"), "w", encoding="utf-8") as f:
        f.write('<link rel="icon" href="/favicon.ico" sizes="32x32">\n'
                '<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n'
                '<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n'
                '<link rel="manifest" href="/site.webmanifest">\n')
    kind = rasterizer()
    if not kind:
        print(f"{outdir}: SVGs written; install cairosvg or rsvg-convert for PNG/ICO.", file=sys.stderr)
        return
    pngs = []
    for px in (16, 32, 48):
        blob = render_png(fav_svg, px, kind)
        pngs.append((px, blob))
        with open(os.path.join(outdir, f"favicon-{px}.png"), "wb") as f:
            f.write(blob)
    write_ico(os.path.join(outdir, "favicon.ico"), pngs)
    for name, px, svg in (("apple-touch-icon.png", 180, touch_svg), ("icon-192.png", 192, full_svg),
                          ("icon-512.png", 512, full_svg)):
        with open(os.path.join(outdir, name), "wb") as f:
            f.write(render_png(svg, px, kind))
    print(f"{outdir}: written ({kind})")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("design", nargs="?", choices=["both", "pin", "graticule"], default="both")
    ap.add_argument("-o", "--out", help="output folder (default: favicons/<design>-<palette>)")
    ap.add_argument("--state", default="Missouri")
    ap.add_argument("--palette", choices=list(PALETTES), help="default: blueprint for pin, survey for graticule")
    ap.add_argument("--topojson", help="local us-atlas states-10m.json")
    ap.add_argument("--geojson", help="your own state outlines (Polygon/MultiPolygon features)")
    ap.add_argument("--name-field", help="GeoJSON property holding the state name")
    g = ap.add_argument_group("pin")
    g.add_argument("--size", type=float, default=0.82, help="state width or height as a share of the head (0.6-0.95)")
    g.add_argument("--radius", type=float, default=5.0, help="head corner radius in full-mark units (0-15)")
    g.add_argument("--no-shadow", action="store_true")
    g.add_argument("--no-tile", action="store_true", help="transparent background (apple-touch icon keeps it)")
    g.add_argument("--outline", type=float, default=0.0,
                   help="line around the pin in the tile's color, full-mark units (e.g. 2; 0 = none)")
    g = ap.add_argument_group("graticule")
    g.add_argument("--curve", choices=list(CURVES), default="medium")
    g.add_argument("--grid", choices=["frame", "2", "1"], default="frame",
                   help="favicon grid: the state's four edge lines only, or a line every 2 or 1 degree")
    g.add_argument("--weight", type=float, default=0.8, help="favicon line weight multiplier (0.5-2)")
    g.add_argument("--fill", type=float, default=0.3, help="blueprint state fill opacity (0-1)")
    args = ap.parse_args()

    states = load_states(args)
    if args.state not in states:
        sys.exit(f"No state named {args.state!r}. Known: {', '.join(sorted(k for k in states if k))}")
    rings = states[args.state]

    jobs = ["pin", "graticule"] if args.design == "both" else [args.design]
    for job in jobs:
        pal_name = args.palette or ("blueprint" if job == "pin" else "survey")
        pal = PALETTES[pal_name]
        outdir = args.out if (args.out and len(jobs) == 1) else os.path.join(args.out or "favicons", f"{job}-{pal_name}")
        if job == "pin":
            body = build_pin(rings, pal, args.size, args.radius, not args.no_shadow, not args.no_tile,
                             args.outline)
            settings = {"design": "pin", "state": args.state, "palette": pal_name, "size": args.size,
                        "radius": args.radius, "shadow": not args.no_shadow, "tile_shown": not args.no_tile,
                        "outline": args.outline}
        else:
            body = build_graticule(rings, pal, args.curve, args.grid, args.weight, args.fill)
            settings = {"design": "graticule", "state": args.state, "palette": pal_name, "curve": args.curve,
                        "grid": args.grid, "weight": args.weight, "fill": args.fill}
        settings["tile"] = pal["tile"]
        emit(body, outdir, f"Squarest States: {args.state} {job}", settings)


if __name__ == "__main__":
    main()
