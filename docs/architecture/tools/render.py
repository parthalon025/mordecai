#!/usr/bin/env python3
"""Draw the Mordecai architecture views with official Microsoft icons.

Content comes from ../mordecai_architecture_0.1.spec.json (labels, details,
edges, notes). Positions, icons and edge routes come from layout.py. Icons
are in icons/ (sources and terms in icons/SOURCES.md).

Writes, for every view in the spec:
  ../mordecai_architecture_0.1_previews/NN_<view>.svg   standalone picture
  ../mordecai_architecture_0.1.drawio                    same geometry, editable
  the diagram inside <section id='v-<view>'> of ../mordecai_architecture_0.1.html

Run it after archmap.py build, which rewrites those three outputs:
  python3 docs/architecture/tools/render.py
It needs only the Python standard library. It stops with an error when a
spec node or edge has no place in layout.py, and prints a warning when a
label or line overlaps a card.
"""
import base64
import html
import json
import math
import pathlib
import re
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import layout as L  # noqa: E402

ARCH = HERE.parent
STEM = "mordecai_architecture_0.1"
SPEC = ARCH / f"{STEM}.spec.json"
PREVIEWS = ARCH / f"{STEM}_previews"
DRAWIO = ARCH / f"{STEM}.drawio"
HTML = ARCH / f"{STEM}.html"

W, H = L.CANVAS
FONT = "Segoe UI, Helvetica, Arial, sans-serif"

# ---------------------------------------------------------------- text width
# Arial-metric advance widths (units per 1000) for ASCII 32..126, so text can
# be measured without a font library. Segoe UI runs a little wider: SLACK.
_REG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584]
_BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584]
SLACK = 1.06


def tw(text, size, bold=False):
    table = _BOLD if bold else _REG
    units = sum(table[ord(c) - 32] if 32 <= ord(c) < 127 else 600 for c in text)
    return units * size / 1000 * SLACK


def wrap(text, size, width, bold=False):
    words, lines, cur = text.split(), [], ""
    for w_ in words:
        trial = (cur + " " + w_).strip()
        if cur and tw(trial, size, bold) > width:
            lines.append(cur)
            cur = w_
        else:
            cur = trial
    if cur:
        lines.append(cur)
    return lines or [""]


def esc(s):
    return html.escape(str(s), quote=True)


# ---------------------------------------------------------------- styles
INK, MUTED, FAINT, LINE = "#0F172A", "#475569", "#94A3B8", "#CBD5E1"

KIND = {  # node kind -> (accent, tile tint, legend name)
    "actor": ("#0284C7", "#E0F2FE", "Person"),
    "service": ("#2563EB", "#DBEAFE", "Service or app"),
    "compute": ("#2563EB", "#DBEAFE", "Service or app"),
    "data": ("#059669", "#D1FAE5", "Data store"),
    "external": ("#64748B", "#F1F5F9", "Outside service"),
    "security": ("#7C3AED", "#EDE9FE", "Security control"),
    "capability": ("#2563EB", "#FFFFFF", "Capability"),
}

BOUNDARY = {  # kind -> fill, stroke, dash, tag, label colour
    "tenant": ("#F8FAFC", "#94A3B8", None, "TENANT", "#334155"),
    "environment": ("#EFF6FF", "#60A5FA", None, "RUNTIME", "#1D4ED8"),
    "application": ("#DBEAFE", "#2563EB", None, "APPLICATION", "#1D4ED8"),
    "trust": ("#FFF7F7", "#DC2626", "8 5", "TRUST BOUNDARY", "#B91C1C"),
    "external": ("#FFFFFF", "#64748B", "4 4", "EXTERNAL", "#334155"),
}

EDGE = {  # type -> colour, width, dash, legend name
    "request": ("#1D4ED8", 2.2, None, "Request or call"),
    "data": ("#047857", 2.6, None, "Data flow"),
    "admin": ("#7C3AED", 2.2, "9 6", "Admin or policy"),
    "event": ("#EA580C", 2.2, "9 6", "Event or trigger"),
    "telemetry": ("#64748B", 2.2, "2 5", "Telemetry"),
    "response": ("#1D4ED8", 1.8, "7 5", "Response"),
    "command": ("#334155", 2.2, None, "Command"),
}

LAYER_COLOURS = ["#2563EB", "#7C3AED", "#0891B2", "#DB2777", "#EA580C", "#059669", "#475569"]


# ---------------------------------------------------------------- icons
class Icons:
    def __init__(self):
        self.cache = {}

    def data_uri(self, name, drawio=False):
        path = next((p for p in (HERE / "icons" / f"{name}.svg", HERE / "icons" / f"{name}.png") if p.exists()), None)
        if path is None:
            raise SystemExit(f"layout names icon {name!r}, which is not in tools/icons/")
        mime = "image/svg+xml" if path.suffix == ".svg" else "image/png"
        b64 = base64.b64encode(path.read_bytes()).decode()
        # draw.io styles cannot hold ';' so it takes data:<mime>,<base64>
        return f"data:{mime},{b64}" if drawio else f"data:{mime};base64,{b64}"


ICONS = Icons()


# ---------------------------------------------------------------- geometry
class Box:
    def __init__(self, x, y, w, h):
        self.x, self.y, self.w, self.h = x, y, w, h

    @property
    def cx(self):
        return self.x + self.w / 2

    @property
    def cy(self):
        return self.y + self.h / 2

    def port(self, side, at=None):
        if side == "R":
            return (self.x + self.w, self.cy if at is None else at)
        if side == "L":
            return (self.x, self.cy if at is None else at)
        if side == "T":
            return (self.cx if at is None else at, self.y)
        if side == "B":
            return (self.cx if at is None else at, self.y + self.h)
        raise ValueError(side)

    def hits_rect(self, x0, y0, x1, y1, pad=0):
        return not (x1 <= self.x - pad or x0 >= self.x + self.w + pad or y1 <= self.y - pad or y0 >= self.y + self.h + pad)


def route(src, dst, spec):
    s_side, s_at = spec.get("s", ("R", None))
    t_side, t_at = spec.get("t", ("L", None))
    start, end = src.port(s_side, s_at), dst.port(t_side, t_at)
    via = list(spec.get("via", []))
    horiz_s, horiz_t = s_side in "LR", t_side in "LR"
    if not via:
        if horiz_s and horiz_t and start[1] != end[1]:
            via = [("x", (start[0] + end[0]) / 2)]
        elif not horiz_s and not horiz_t and start[0] != end[0]:
            via = [("y", (start[1] + end[1]) / 2)]
        elif horiz_s and not horiz_t:
            via = [("x", end[0])]
        elif not horiz_s and horiz_t:
            via = [("y", end[1])]
    pts, cur = [start], start
    for axis, v in via:
        cur = (v, cur[1]) if axis == "x" else (cur[0], v)
        pts.append(cur)
    if horiz_t:
        if cur[1] != end[1]:
            pts.append((cur[0], end[1]))
    else:
        if cur[0] != end[0]:
            pts.append((end[0], cur[1]))
    pts.append(end)
    out = []
    for p in pts:
        if out and abs(out[-1][0] - p[0]) < 0.01 and abs(out[-1][1] - p[1]) < 0.01:
            continue
        out.append(p)
    # drop collinear middle points
    clean = [out[0]]
    for i in range(1, len(out) - 1):
        a, b, c = clean[-1], out[i], out[i + 1]
        if (abs(a[0] - b[0]) < 0.01 and abs(b[0] - c[0]) < 0.01) or (abs(a[1] - b[1]) < 0.01 and abs(b[1] - c[1]) < 0.01):
            continue
        clean.append(b)
    clean.append(out[-1])
    return clean


def rounded_path(pts, r=12):
    d = f"M{pts[0][0]:.1f},{pts[0][1]:.1f}"
    for i in range(1, len(pts) - 1):
        p0, p1, p2 = pts[i - 1], pts[i], pts[i + 1]
        l1 = math.dist(p0, p1)
        l2 = math.dist(p1, p2)
        rr = min(r, l1 / 2, l2 / 2)
        a = (p1[0] + (p0[0] - p1[0]) * rr / l1, p1[1] + (p0[1] - p1[1]) * rr / l1)
        b = (p1[0] + (p2[0] - p1[0]) * rr / l2, p1[1] + (p2[1] - p1[1]) * rr / l2)
        d += f" L{a[0]:.1f},{a[1]:.1f} Q{p1[0]:.1f},{p1[1]:.1f} {b[0]:.1f},{b[1]:.1f}"
    d += f" L{pts[-1][0]:.1f},{pts[-1][1]:.1f}"
    return d


def along(pts, frac):
    segs = [math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
    total = sum(segs)
    goal = total * frac
    for i, s in enumerate(segs):
        if goal <= s or i == len(segs) - 1:
            t = 0 if s == 0 else goal / s
            return (pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t)
        goal -= s


def project(pts, q):
    """Closest point on the polyline to q, as a fraction of its length."""
    segs = [math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
    total, run, best = sum(segs), 0.0, (1e18, 0.5, pts[0])
    for i, s in enumerate(segs):
        a, b = pts[i], pts[i + 1]
        t = 0.0 if s == 0 else max(0.0, min(1.0, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / (s * s)))
        p = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        dd = math.dist(p, q)
        if dd < best[0]:
            best = (dd, (run + s * t) / total if total else 0.5, p)
        run += s
    return best[1], best[2]


# ---------------------------------------------------------------- SVG pieces
class Canvas:
    def __init__(self, prefix):
        self.p = prefix
        self.parts = []
        self.icons_used = []
        self.markers = set()
        self.clips = 0

    def add(self, s):
        self.parts.append(s)

    def icon(self, name, x, y, size):
        if name not in self.icons_used:
            self.icons_used.append(name)
        return f'<use href="#{self.p}ic-{name}" x="{x:.1f}" y="{y:.1f}" width="{size}" height="{size}"/>'

    def marker(self, etype):
        self.markers.add(etype)
        return f"url(#{self.p}ar-{etype})"

    def text(self, x, y, s, size, colour=INK, weight=400, anchor="start", extra=""):
        return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{colour}" font-weight="{weight}" '
                f'text-anchor="{anchor}"{extra}>{esc(s)}</text>')

    def defs(self):
        out = [f'<filter id="{self.p}sh" x="-10%" y="-10%" width="120%" height="140%">'
               '<feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0F172A" flood-opacity="0.12"/></filter>']
        for et in sorted(self.markers):
            col = EDGE[et][0]
            if et == "response":
                out.append(f'<marker id="{self.p}ar-{et}" viewBox="0 0 12 12" refX="10.5" refY="6" markerWidth="11" markerHeight="11" '
                           f'markerUnits="userSpaceOnUse" orient="auto"><path d="M1,1 L11,6 L1,11" fill="none" stroke="{col}" stroke-width="1.8"/></marker>')
            else:
                out.append(f'<marker id="{self.p}ar-{et}" viewBox="0 0 12 12" refX="10.5" refY="6" markerWidth="13" markerHeight="13" '
                           f'markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0.8 L12,6 L0,11.2 z" fill="{col}"/></marker>')
        for name in self.icons_used:
            out.append(f'<symbol id="{self.p}ic-{name}" viewBox="0 0 64 64"><image width="64" height="64" '
                       f'preserveAspectRatio="xMidYMid meet" href="{ICONS.data_uri(name)}"/></symbol>')
        return "<defs>" + "".join(out) + "</defs>"

    def svg(self):
        body = "\n".join(self.parts)
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
                f'font-family="{FONT}">{self.defs()}<rect width="{W}" height="{H}" fill="#FFFFFF"/>\n{body}\n</svg>')


# ---------------------------------------------------------------- draw.io pieces
class Drawio:
    def __init__(self, vid):
        self.vid = vid
        self.cells = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>']
        self.n = 0

    def nid(self, hint):
        self.n += 1
        return f"{self.vid}-{re.sub(r'[^A-Za-z0-9_]', '_', hint)}-{self.n}"

    def vertex(self, cid, value, style, x, y, w, h, parent="1"):
        self.cells.append(f'<mxCell id="{esc(cid)}" value="{esc(value)}" style="{esc(style)}" vertex="1" parent="{esc(parent)}">'
                          f'<mxGeometry x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" as="geometry"/></mxCell>')
        return cid

    def edge(self, value, style, pts, src=None, dst=None, label_at=None):
        cid = self.nid("e")
        attrs = f'id="{esc(cid)}" value="{esc(value)}" style="{esc(style)}" edge="1" parent="1"'
        if src:
            attrs += f' source="{esc(src)}"'
        if dst:
            attrs += f' target="{esc(dst)}"'
        geo_x, off = 0.0, (0.0, 0.0)
        if label_at is not None:
            frac, p = project(pts, label_at)
            geo_x = frac * 2 - 1
            off = (label_at[0] - p[0], label_at[1] - p[1])
        inner = (f'<mxPoint x="{pts[0][0]:.1f}" y="{pts[0][1]:.1f}" as="sourcePoint"/>'
                 f'<mxPoint x="{pts[-1][0]:.1f}" y="{pts[-1][1]:.1f}" as="targetPoint"/>')
        if len(pts) > 2:
            inner += '<Array as="points">' + "".join(f'<mxPoint x="{x:.1f}" y="{y:.1f}"/>' for x, y in pts[1:-1]) + "</Array>"
        inner += f'<mxPoint x="{off[0]:.1f}" y="{off[1]:.1f}" as="offset"/>'
        self.cells.append(f'<mxCell {attrs}><mxGeometry x="{geo_x:.3f}" relative="1" as="geometry">{inner}</mxGeometry></mxCell>')

    def xml(self, name):
        return (f'<diagram id="{esc(self.vid)}" name="{esc(name)}"><mxGraphModel dx="{W}" dy="{H}" grid="1" gridSize="10" guides="1" '
                f'tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="{W}" pageHeight="{H}" math="0" shadow="0">'
                f'<root>{"".join(self.cells)}</root></mxGraphModel></diagram>')


def frac_port(box, pt):
    return ((pt[0] - box.x) / box.w, (pt[1] - box.y) / box.h)


# ---------------------------------------------------------------- view frame
def draw_frame(cv, dx, spec, view, index, total, legend_edges, legend_kinds, legend_bounds):
    meta = spec["meta"]
    title = f"{index}  {view['title']}"
    cv.add(cv.text(40, 56, title, 30, INK, 700))
    cv.add(cv.text(40, 88, view.get("question", ""), 16, MUTED))
    chips = [f"{meta['workload']} architecture", f"v{meta['version']}", meta["status"], meta["date"], f"View {index} of {total}"]
    x = W - 40
    for c in reversed(chips):
        wdt = tw(c, 13, True) + 26
        x -= wdt
        fill, col = ("#FEF3C7", "#92400E") if c == meta["status"] else ("#F1F5F9", "#334155")
        cv.add(f'<rect x="{x:.1f}" y="34" width="{wdt:.1f}" height="28" rx="14" fill="{fill}"/>')
        cv.add(cv.text(x + wdt / 2, 53, c, 13, col, 700, "middle"))
        x -= 8
    cv.add(f'<rect x="0" y="0" width="{W}" height="6" fill="#1D4ED8"/>')
    cv.add(f'<line x1="32" y1="{L.TOP - 12}" x2="{W - 32}" y2="{L.TOP - 12}" stroke="#E2E8F0" stroke-width="1.5"/>')
    dx.vertex(dx.nid("title"), f"<b style='font-size:26px'>{esc(title)}</b><br><span style='font-size:15px;color:{MUTED}'>{esc(view.get('question', ''))}</span>",
              "text;html=1;align=left;verticalAlign=top;whiteSpace=wrap;", 32, 20, W - 520, 80)
    dx.vertex(dx.nid("chips"), esc("  ·  ".join(chips)), f"text;html=1;align=right;verticalAlign=top;fontSize=13;fontColor=#334155;", W - 520, 30, 488, 30)

    # bottom strip: legend and notes
    y0, y1 = L.STRIP
    notes = view.get("notes", [])
    lw = L.LEGEND_W if notes else W - 64
    cv.add(f'<rect x="32" y="{y0}" width="{lw}" height="{y1 - y0}" rx="12" fill="#F8FAFC" stroke="#E2E8F0"/>')
    cv.add(cv.text(52, y0 + 28, "LEGEND", 12, MUTED, 700, extra=' letter-spacing="1.5"'))
    lx, ly = 52, y0 + 56
    items = []
    for et in legend_edges:
        items.append(("edge", et))
    for k in legend_kinds:
        items.append(("kind", k))
    for b in legend_bounds:
        items.append(("bound", b))
    rows = min(3, len(items)) or 1
    ncols_l = math.ceil(len(items) / rows)
    col_w = min((lw - 40) / max(ncols_l, 1), 300)
    row_h = 26
    legend_lines = []
    for i, (what, key) in enumerate(items):
        cx_ = lx + (i // rows) * col_w
        cy_ = ly + (i % rows) * row_h
        if what == "edge":
            col, wdt, dash, name = EDGE[key]
            da = f' stroke-dasharray="{dash}"' if dash else ""
            cv.add(f'<line x1="{cx_:.1f}" y1="{cy_:.1f}" x2="{cx_ + 40:.1f}" y2="{cy_:.1f}" stroke="{col}" stroke-width="{wdt}"{da} marker-end="{cv.marker(key)}"/>')
            cv.add(cv.text(cx_ + 52, cy_ + 5, name, 13.5, INK))
            legend_lines.append(f"<font color='{col}'>━━▶</font> {esc(name)}")
        elif what == "kind":
            acc, tint, name = KIND[key]
            cv.add(f'<rect x="{cx_:.1f}" y="{cy_ - 10:.1f}" width="40" height="20" rx="5" fill="#FFFFFF" stroke="{LINE}"/>'
                   f'<rect x="{cx_:.1f}" y="{cy_ - 10:.1f}" width="6" height="20" rx="2" fill="{acc}"/>')
            cv.add(cv.text(cx_ + 52, cy_ + 5, name, 13.5, INK))
            legend_lines.append(f"<font color='{acc}'>▌</font> {esc(name)}")
        else:
            fill, stroke, dash, tag, lc = BOUNDARY[key]
            da = f' stroke-dasharray="{dash}"' if dash else ""
            cv.add(f'<rect x="{cx_:.1f}" y="{cy_ - 10:.1f}" width="40" height="20" rx="4" fill="{fill}" stroke="{stroke}" stroke-width="1.5"{da}/>')
            cv.add(cv.text(cx_ + 52, cy_ + 5, tag.capitalize(), 13.5, INK))
            legend_lines.append(f"<font color='{stroke}'>▢</font> {esc(tag.capitalize())}")
    nx = 32 + lw + 20
    nw = W - 32 - nx
    # notes are sentence fragments that may run over lines: join, then split on sentences
    joined, sentences = " ".join(notes), []
    for s in re.split(r"(?<=[.)])\s+(?=[A-Z])", joined):
        if s.strip():
            sentences.append(s.strip())
    def plan(ncols, size):
        colw_ = (nw - 40) / ncols
        lead_ = size + 5
        heights = [len(wrap(t, size, colw_ - 30)) * lead_ + 5 for t in sentences]
        cuts = [len(sentences)] if ncols == 1 else range(1, len(sentences))
        best = None
        for k in cuts:
            groups = [sentences[:k], sentences[k:]] if ncols == 2 else [sentences]
            tall = max(sum(heights[:k]), sum(heights[k:])) if ncols == 2 else sum(heights)
            if best is None or tall < best[0]:
                best = (tall, groups)
        return colw_, lead_, best[0] - 5 - lead_ + 64, best[1]

    for ncols, size in ((1, 14), (2, 14), (1, 13), (2, 13), (2, 12)):
        if ncols > len(sentences):
            continue
        colw, lead, need, groups = plan(ncols, size)
        if need <= y1 - y0:
            break
    if notes:
        cv.add(f'<rect x="{nx}" y="{y0}" width="{nw}" height="{y1 - y0}" rx="12" fill="#FFFBEB" stroke="#FDE68A"/>')
        cv.add(cv.text(nx + 20, y0 + 28, "NOTES", 12, "#92400E", 700, extra=' letter-spacing="1.5"'))
    for ci, group in enumerate(groups if sentences else []):
        yy = y0 + 54
        for s in group:
            lines = wrap(s, size, colw - 30)
            cv.add(f'<circle cx="{nx + 24 + ci * colw:.1f}" cy="{yy - 5:.1f}" r="3" fill="#B45309"/>')
            for ln in lines:
                cv.add(cv.text(nx + 36 + ci * colw, yy, ln, size, "#422006"))
                yy += lead
            yy += 5
    per_col = rows
    cols_html = ["<br>".join(legend_lines[c:c + per_col]) for c in range(0, len(legend_lines), per_col)]
    table = "<table style='font-size:12px'><tr>" + "".join(f"<td style='padding-right:22px;vertical-align:top'>{c}</td>" for c in cols_html) + "</tr></table>"
    dx.vertex(dx.nid("legend"), "<b>Legend</b>" + table,
              "rounded=1;arcSize=6;whiteSpace=wrap;html=1;fillColor=#F8FAFC;strokeColor=#E2E8F0;align=left;verticalAlign=top;spacingLeft=14;spacingTop=8;fontSize=12;",
              32, y0, lw, y1 - y0)
    if notes:
        dx.vertex(dx.nid("notes"), "<b>Notes</b><br>" + "<br>".join("• " + esc(s) for s in sentences),
                  "rounded=1;arcSize=6;whiteSpace=wrap;html=1;fillColor=#FFFBEB;strokeColor=#FDE68A;align=left;verticalAlign=top;spacingLeft=14;spacingTop=8;fontSize=13;",
                  nx, y0, nw, y1 - y0)
    owner = meta.get("owner", "")
    foot = f"{meta['workload']} architecture v{meta['version']} · {meta['status']} · Owner: {owner} · Source: {STEM}.spec.json · Icons: Microsoft architecture and connector icons"
    cv.add(cv.text(32, H - 14, foot, 12, FAINT))
    dx.vertex(dx.nid("foot"), esc(foot), f"text;html=1;align=left;fontSize=11;fontColor={FAINT};", 32, H - 30, W - 64, 22)


# ---------------------------------------------------------------- cards
def is_hero(lay):
    return lay.get("h", 0) >= 240 and bool(lay.get("icon"))


def card_text_layout(node, w, lay):
    hero = is_hero(lay)
    tile = (lay.get("tile", 136) if hero else lay.get("tile", 76)) if lay.get("icon") else 0
    tx = 18 + tile + (16 if tile else 0)
    width = (w - 48) if hero else (w - tx - 16)
    lsize = lay.get("font", 22 if hero else 17)
    lab = wrap(node["label"], lsize, width, True)
    dsize = 15 if hero else 13.5
    det = wrap(node.get("detail", ""), dsize, width) if node.get("detail") else []
    req = node.get("requirement")
    return tile, tx, lsize, lab, det, req


def card_height(node, lay):
    w = lay.get("w", L.CARD_W)
    tile, tx, lsize, lab, det, req = card_text_layout(node, w, lay)
    text_h = len(lab) * (lsize + 4) + len(det) * 18 + (30 if req else 0)
    return max(lay.get("h", 0), tile + 22, text_h + 26)


def draw_card(cv, dx, node, box, lay, accent=None):
    kind = node.get("kind", "service")
    acc, tint, _ = KIND.get(kind, KIND["service"])
    acc = accent or acc
    hero = is_hero(lay)
    tile, tx, lsize, lab, det, req = card_text_layout(node, box.w, lay)
    x, y, w, h = box.x, box.y, box.w, box.h
    cv.add(f'<g filter="url(#{cv.p}sh)"><rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="12" fill="#FFFFFF" stroke="{LINE}" stroke-width="1.2"/></g>')
    cv.clips += 1
    cid = f"{cv.p}cl{cv.clips}"
    if hero:
        cv.add(f'<clipPath id="{cid}"><rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="12"/></clipPath>'
               f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="7" fill="{acc}" clip-path="url(#{cid})"/>')
    else:
        cv.add(f'<clipPath id="{cid}"><rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="12"/></clipPath>'
               f'<rect x="{x:.1f}" y="{y:.1f}" width="7" height="{h:.1f}" fill="{acc}" clip-path="url(#{cid})"/>')
    dsize = 15 if hero else 13.5
    dlead = 20 if hero else 18
    text_h = len(lab) * (lsize + 4) + len(det) * dlead + (30 if req else 0)
    if hero:
        block = tile + 24 + text_h
        ty_tile = y + (h - block) / 2
        tx_tile = x + (w - tile) / 2
        cv.add(f'<rect x="{tx_tile:.1f}" y="{ty_tile:.1f}" width="{tile}" height="{tile}" rx="24" fill="{tint}"/>')
        cv.add(cv.icon(lay["icon"], tx_tile + 14, ty_tile + 14, tile - 28))
        ty = ty_tile + tile + 24 + lsize
        for ln in lab:
            cv.add(cv.text(x + w / 2, ty, ln, lsize, INK, 700, "middle"))
            ty += lsize + 4
        ty += 2
        for ln in det:
            cv.add(cv.text(x + w / 2, ty, ln, dsize, MUTED, 400, "middle"))
            ty += dlead
    else:
        ty = y + (h - text_h) / 2 + lsize
        if tile:
            ty_tile = y + (h - tile) / 2
            cv.add(f'<rect x="{x + 18:.1f}" y="{ty_tile:.1f}" width="{tile}" height="{tile}" rx="14" fill="{tint}"/>')
            isz = tile - 12
            cv.add(cv.icon(lay["icon"], x + 18 + 6, ty_tile + 6, isz))
            if lay.get("badge"):
                cv.add(f'<rect x="{x + 18 + tile - 26:.1f}" y="{ty_tile + tile - 26:.1f}" width="32" height="32" rx="8" fill="#FFFFFF" stroke="{LINE}"/>')
                cv.add(cv.icon(lay["badge"], x + 18 + tile - 24, ty_tile + tile - 24, 28))
        for ln in lab:
            cv.add(cv.text(x + tx, ty, ln, lsize, INK, 700))
            ty += lsize + 4
        ty += 1
        for ln in det:
            cv.add(cv.text(x + tx, ty, ln, dsize, MUTED))
            ty += dlead
    if req:
        rw = tw(req, 12, True) + 20
        rx_ = (x + w / 2 - rw / 2) if hero else (x + tx)
        cv.add(f'<rect x="{rx_:.1f}" y="{ty - 6:.1f}" width="{rw:.1f}" height="22" rx="11" fill="#EEF2FF" stroke="#C7D2FE"/>')
        cv.add(cv.text(rx_ + rw / 2, ty + 9, req, 12, "#3730A3", 700, "middle"))
    # draw.io
    val = f"<b style='font-size:{lsize - 1}px'>{esc(node['label'])}</b>"
    if node.get("detail"):
        val += f"<br><span style='font-size:12px;color:{MUTED}'>{esc(node['detail'])}</span>"
    if req:
        val += f"<br><span style='font-size:11px;color:#3730A3;background:#EEF2FF'>&nbsp;{esc(req)}&nbsp;</span>"
    if hero:
        pad = (h - (tile + 24 + text_h)) / 2
        style = (f"rounded=1;arcSize=4;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor={acc};strokeWidth=1.5;shadow=1;"
                 f"align=center;verticalAlign=top;spacingTop={pad + tile + 10:.0f};fontSize=14;")
        cell = dx.vertex(dx.nid(node["id"]), val, style, x, y, w, h)
        dx.vertex(dx.nid(node["id"] + "_icon"), "", f"shape=image;html=1;image={ICONS.data_uri(lay['icon'], drawio=True)};",
                  (w - tile) / 2 + 14, pad + 14, tile - 28, tile - 28, parent=cell)
        return cell
    else:
        style = (f"rounded=1;arcSize=8;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor={acc};strokeWidth=1.5;shadow=1;"
                 f"align=left;verticalAlign=middle;spacingLeft={tx - 4 if tile else 14};fontSize=13;")
        if tile:
            style = ("shape=label;" + style + f"image={ICONS.data_uri(lay['icon'], drawio=True)};imageWidth={tile - 12};imageHeight={tile - 12};"
                     "imageAlign=left;imageVerticalAlign=middle;imageSpacingLeft=8;")
    return dx.vertex(dx.nid(node["id"]), val, style, x, y, w, h)


def draw_boundary(cv, dx, b, rect, lay):
    fill, stroke, dash, tag, lc = BOUNDARY.get(b["kind"], BOUNDARY["tenant"])
    x, y, w, h = rect
    da = f' stroke-dasharray="{dash}"' if dash else ""
    cv.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="16" fill="{fill}" stroke="{stroke}" stroke-width="1.8"{da}/>')
    maxw = lay.get("label_w", w - 40)
    lines = wrap(b["label"], 15, maxw, True)
    ty = y + 28
    for i, ln in enumerate(lines):
        cv.add(cv.text(x + 18, ty, ln, 15, lc, 700))
        if i == 0:
            tag_x = x + 18 + tw(ln, 15, True) + 10
        ty += 19
    if lay.get("tag", True):
        if len(lines) > 1:
            tag_x = x + 18
        else:
            ty -= 19
        tag_y = ty - 14 if len(lines) == 1 else ty - 10
        twd = tw(tag, 10, True) + 14
        cv.add(f'<rect x="{tag_x:.1f}" y="{tag_y:.1f}" width="{twd:.1f}" height="18" rx="9" fill="#FFFFFF" stroke="{stroke}" stroke-width="1"/>')
        cv.add(cv.text(tag_x + twd / 2, tag_y + 13, tag, 10, lc, 700, "middle", extra=' letter-spacing="0.8"'))
    style = (f"rounded=1;arcSize=3;whiteSpace=wrap;html=1;fillColor={fill};strokeColor={stroke};strokeWidth=1.8;"
             f"{'dashed=1;dashPattern=' + dash.replace(' ', ' ') + ';' if dash else ''}align=left;verticalAlign=top;spacingLeft=14;spacingTop=6;"
             f"fontStyle=1;fontSize=14;fontColor={lc};container=0;")
    dx.vertex(dx.nid(b["id"]), f"{esc(b['label'])} <span style='font-size:10px;font-weight:normal'>[{tag.lower()}]</span>", style, x, y, w, h)


def pill_size(e):
    lw_ = tw(e["label"], 13.5, True)
    pw = tw(e.get("protocol", ""), 11.5) if e.get("protocol") else 0
    return max(lw_, pw) + 22, (40 if e.get("protocol") else 26)


def draw_pill(cv, e, cx, cy):
    col = EDGE.get(e.get("type", "request"), EDGE["request"])[0]
    w, h = pill_size(e)
    x, y = cx - w / 2, cy - h / 2
    cv.add(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h}" rx="10" fill="#FFFFFF" stroke="{col}" stroke-width="1.3"/>')
    if e.get("protocol"):
        cv.add(cv.text(cx, y + 17, e["label"], 13.5, INK, 700, "middle"))
        cv.add(cv.text(cx, y + 33, e["protocol"], 11.5, col, 600, "middle"))
    else:
        cv.add(cv.text(cx, y + 18, e["label"], 13.5, INK, 700, "middle"))
    return (x, y, x + w, y + h)


def edge_style(etype, sequence=False):
    col, wdt, dash, _ = EDGE.get(etype, EDGE["request"])
    st = (f"edgeStyle=none;html=1;rounded=1;endArrow={'open' if etype == 'response' else 'block'};endFill={'0' if etype == 'response' else '1'};"
          f"strokeColor={col};strokeWidth={wdt};fontSize=12;fontColor={INK};labelBackgroundColor=#FFFFFF;")
    if dash:
        st += f"dashed=1;dashPattern={dash};"
    return st


# ---------------------------------------------------------------- graph views
def render_graph(view, spec, index, total):
    vid = view["id"]
    lay = L.VIEWS[vid]
    cv, dx = Canvas(f"{vid}-"), Drawio(vid)
    warnings = []
    nodes = {n["id"]: n for n in view.get("nodes", [])}
    for nid_ in nodes:
        if nid_ not in lay["nodes"]:
            raise SystemExit(f"{vid}: node {nid_} has no place in layout.py")
    boxes = {}
    for nid_, n in nodes.items():
        nl = lay["nodes"][nid_]
        w = nl.get("w", L.CARD_W)
        h = card_height(n, nl)
        cx, cy = nl["c"]
        boxes[nid_] = Box(cx - w / 2, cy - h / 2, w, h)

    used_bounds = []
    for b in view.get("boundaries", []):
        bl = lay["boundaries"].get(b["id"])
        if bl is None:
            raise SystemExit(f"{vid}: boundary {b['id']} has no place in layout.py")
        draw_boundary(cv, dx, b, bl["r"], bl)
        if b["kind"] not in used_bounds:
            used_bounds.append(b["kind"])

    # edges under cards, pills over everything
    pills, used_edges, edge_cells = [], [], []
    for e in view.get("edges", []):
        key = f"{e['from']}>{e['to']}"
        rl = lay["edges"].get(key)
        if rl is None:
            raise SystemExit(f"{vid}: edge {key} has no route in layout.py")
        pts = route(boxes[e["from"]], boxes[e["to"]], rl)
        etype = e.get("type", "request")
        col, wdt, dash, _ = EDGE.get(etype, EDGE["request"])
        da = f' stroke-dasharray="{dash}"' if dash else ""
        cv.add(f'<path d="{rounded_path(pts)}" fill="none" stroke="{col}" stroke-width="{wdt}"{da} stroke-linejoin="round" marker-end="{cv.marker(etype)}"/>')
        if etype not in used_edges:
            used_edges.append(etype)
        if "lab" in rl:
            lp = rl["lab"]
        else:
            seg = rl.get("seg")
            if seg is None:
                lens = [math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
                seg = lens.index(max(lens))
            a, b_ = pts[seg], pts[seg + 1]
            t = rl.get("frac", 0.5)
            lp = (a[0] + (b_[0] - a[0]) * t, a[1] + (b_[1] - a[1]) * t)
        pills.append((e, lp))
        edge_cells.append((e, pts, lp))
        # lines through other cards
        for i in range(len(pts) - 1):
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]
            for oid, ob in boxes.items():
                if oid in (e["from"], e["to"]):
                    continue
                if ob.hits_rect(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)):
                    warnings.append(f"{vid}: edge {key} crosses card {oid}")

    cells = {}
    for nid_, n in nodes.items():
        cells[nid_] = draw_card(cv, dx, n, boxes[nid_], lay["nodes"][nid_])

    rects = []
    for e, lp in pills:
        r = draw_pill(cv, e, *lp)
        key = f"{e['from']}>{e['to']}"
        for oid, ob in boxes.items():
            if ob.hits_rect(*r, pad=-1):
                warnings.append(f"{vid}: label of {key} overlaps card {oid}")
        for k2, r2 in rects:
            if not (r[2] <= r2[0] or r[0] >= r2[2] or r[3] <= r2[1] or r[1] >= r2[3]):
                warnings.append(f"{vid}: label of {key} overlaps label of {k2}")
        rects.append((key, r))

    for e, pts, lp in edge_cells:
        sb, tb = boxes[e["from"]], boxes[e["to"]]
        ex, ey = frac_port(sb, pts[0])
        nx_, ny_ = frac_port(tb, pts[-1])
        st = edge_style(e.get("type", "request")) + f"exitX={ex:.4f};exitY={ey:.4f};exitDx=0;exitDy=0;exitPerimeter=0;entryX={nx_:.4f};entryY={ny_:.4f};entryDx=0;entryDy=0;entryPerimeter=0;"
        val = f"<b>{esc(e['label'])}</b>" + (f"<br><font style='font-size:10px'>{esc(e['protocol'])}</font>" if e.get("protocol") else "")
        dx.edge(val, st, pts, cells[e["from"]], cells[e["to"]], lp)

    kinds = []
    for n in nodes.values():
        k = n.get("kind", "service")
        name = KIND.get(k, KIND["service"])[2]
        if name not in [KIND[x][2] for x in kinds]:
            kinds.append(k)
    draw_frame(cv, dx, spec, view, index, total, used_edges, kinds, used_bounds)
    return cv, dx, warnings


# ---------------------------------------------------------------- capability view
def render_layers(view, spec, index, total):
    vid = view["id"]
    lay = L.VIEWS[vid]
    cv, dx = Canvas(f"{vid}-"), Drawio(vid)
    layers = view.get("boundaries", [])
    x0, x1 = 32, W - 32
    y0, y1 = L.TOP, L.STRIP[0] - 16
    gap = 12
    bh = (y1 - y0 - gap * (len(layers) - 1)) / len(layers)
    head_w = lay.get("head_w", 300)
    for i, b in enumerate(layers):
        col = LAYER_COLOURS[i % len(LAYER_COLOURS)]
        by = y0 + i * (bh + gap)
        cv.add(f'<rect x="{x0}" y="{by:.1f}" width="{x1 - x0}" height="{bh:.1f}" rx="14" fill="{col}" fill-opacity="0.06" stroke="{col}" stroke-opacity="0.35" stroke-width="1.5"/>')
        cv.add(f'<rect x="{x0}" y="{by:.1f}" width="{head_w}" height="{bh:.1f}" rx="14" fill="{col}"/>')
        lines = wrap(b["label"], 18, head_w - 40, True)
        ty = by + bh / 2 - (len(lines) - 1) * 12 + 6
        for ln in lines:
            cv.add(cv.text(x0 + 22, ty, ln, 18, "#FFFFFF", 700))
            ty += 24
        dx.vertex(dx.nid(b["id"]), f"<b>{esc(b['label'])}</b>",
                  f"rounded=1;arcSize=6;whiteSpace=wrap;html=1;fillColor={col};fontColor=#FFFFFF;strokeColor=none;align=left;spacingLeft=18;fontSize=16;",
                  x0, by, head_w, bh)
        dx.vertex(dx.nid(b["id"] + "_band"), "", f"rounded=1;arcSize=6;html=1;fillColor={col};opacity=8;strokeColor={col};",
                  x0 + head_w + 6, by, x1 - x0 - head_w - 6, bh)
        members = [n for n in view["nodes"] if n.get("in") == b["id"]]
        start, stop = x0 + head_w + 24, x1 - 24
        slot = (stop - start) / 3
        cw = slot - 28
        for j, n in enumerate(members):
            cx = start + slot * (j + 0.5)
            nl = {"w": cw, "font": 18}
            h = min(bh - 20, max(80, card_height(n, nl)))
            box = Box(cx - cw / 2, by + (bh - h) / 2, cw, h)
            draw_card(cv, dx, dict(n, kind="capability"), box, nl, accent=col)
    draw_frame(cv, dx, spec, view, index, total, [], ["capability"], [])
    return cv, dx, []


# ---------------------------------------------------------------- sequence views
def render_sequence(view, spec, index, total):
    vid = view["id"]
    lay = L.VIEWS[vid]
    cv, dx = Canvas(f"{vid}-"), Drawio(vid)
    parts = view["participants"]
    steps = view["steps"]
    n = len(parts)
    x0, x1 = 32, W - 32
    span = (x1 - x0) / n
    xs = {p["id"]: x0 + span * (i + 0.5) for i, p in enumerate(parts)}
    hw, hh = min(span - 24, 236), 84
    top = L.TOP + 4
    y_first = top + hh + 56
    y_last = L.STRIP[0] - 40
    # steps that open a frame or a frame section get extra room above them
    extra_at = set()
    for fr in lay.get("frames", []):
        extra_at.add(fr["steps"][0])
        extra_at |= {at for at, _ in fr.get("dividers", [])}
    EXTRA = 30
    step_h = (y_last - y_first - EXTRA * len(extra_at)) / max(len(steps) - 1, 1)
    ys, y = [], y_first
    for i in range(len(steps)):
        if i + 1 in extra_at:
            y += EXTRA
        ys.append(y)
        y += step_h
    bottom = L.STRIP[0] - 18

    # frames first (behind)
    for fr in lay.get("frames", []):
        a, b = fr["steps"]
        ids = set()
        for s in steps[a - 1:b]:
            ids |= {s["from"], s["to"]}
        fx0 = min(xs[i] for i in ids) - fr.get("pad_l", 150)
        fx1 = max(xs[i] for i in ids) + fr.get("pad_r", 150)
        fy0 = ys[a - 1] - 58
        fy1 = ys[b - 1] + 24
        cv.add(f'<rect x="{fx0:.1f}" y="{fy0:.1f}" width="{fx1 - fx0:.1f}" height="{fy1 - fy0:.1f}" rx="6" fill="#F8FAFC" fill-opacity="0.65" stroke="#64748B" stroke-width="1.4"/>')
        tagw = tw(fr["kind"], 13, True) + 26
        cv.add(f'<path d="M{fx0:.1f},{fy0:.1f} h{tagw:.1f} v16 l-10,10 h{-tagw + 10:.1f} z" fill="#334155"/>')
        cv.add(cv.text(fx0 + 10, fy0 + 18, fr["kind"], 13, "#FFFFFF", 700))
        halo = ' font-style="italic" stroke="#FFFFFF" stroke-width="4" paint-order="stroke"'
        cv.add(cv.text(fx0 + tagw + 12, fy0 + 19, fr["guard"], 13, "#334155", 700, extra=halo))
        dx.vertex(dx.nid("frame"), f"{esc(fr['kind'])}", f"shape=umlFrame;whiteSpace=wrap;html=1;width={tagw:.0f};height=26;fillColor=#334155;fontColor=#FFFFFF;fontStyle=1;swimlaneFillColor=#F8FAFC;",
                  fx0, fy0, fx1 - fx0, fy1 - fy0)
        dx.vertex(dx.nid("guard"), esc(fr["guard"]), "text;html=1;fontStyle=3;fontSize=12;align=left;", fx0 + tagw + 8, fy0 + 2, 360, 22)
        for at, guard in fr.get("dividers", []):
            dy = ys[at - 1] - 54
            cv.add(f'<line x1="{fx0:.1f}" y1="{dy:.1f}" x2="{fx1:.1f}" y2="{dy:.1f}" stroke="#64748B" stroke-width="1.4" stroke-dasharray="8 5"/>')
            cv.add(cv.text(fx0 + 12, dy + 19, guard, 13, "#334155", 700, extra=halo))
            dx.edge("", "endArrow=none;dashed=1;strokeColor=#64748B;html=1;", [(fx0, dy), (fx1, dy)])
            dx.vertex(dx.nid("guard"), esc(guard), "text;html=1;fontStyle=3;fontSize=12;align=left;", fx0 + 8, dy + 2, 360, 22)

    cells = {}
    for p in parts:
        cx = xs[p["id"]]
        cv.add(f'<line x1="{cx:.1f}" y1="{top + hh:.1f}" x2="{cx:.1f}" y2="{bottom:.1f}" stroke="#94A3B8" stroke-width="1.6" stroke-dasharray="6 6"/>')
        dx.edge("", "endArrow=none;dashed=1;strokeColor=#94A3B8;html=1;", [(cx, top + hh), (cx, bottom)])
    for p in parts:
        cx = xs[p["id"]]
        pl = lay["participants"].get(p["id"], {})
        node = {"id": p["id"], "label": p["label"], "kind": pl.get("kind", "service")}
        nl = {"w": hw, "font": 16, "tile": 60 if pl.get("icon") else 0, "icon": pl.get("icon")}
        if not pl.get("icon"):
            nl.pop("icon")
        box = Box(cx - hw / 2, top, hw, hh)
        cells[p["id"]] = draw_card(cv, dx, node, box, nl)

    for i, s in enumerate(steps):
        y = ys[i]
        etype = s.get("type", "request")
        col, wdt, dash, _ = EDGE[etype]
        xa, xb = xs[s["from"]], xs[s["to"]]
        d = 1 if xb > xa else -1
        x_start, x_end = xa + d * 4, xb - d * 4
        da = f' stroke-dasharray="{dash}"' if dash else ""
        cv.add(f'<line x1="{x_start:.1f}" y1="{y:.1f}" x2="{x_end:.1f}" y2="{y:.1f}" stroke="{col}" stroke-width="{wdt}"{da} marker-end="{cv.marker(etype)}"/>')
        label = f"{s['label']}"
        proto = s.get("protocol", "")
        lw_ = tw(label, 14.5, True) + (tw("  " + proto, 12.5) if proto else 0)
        mid = (xa + xb) / 2
        # the label starts at the step number and runs the way the arrow goes
        lx = xa + 22 if d > 0 else xa - 22 - lw_
        lx = max(40, min(lx, W - 40 - lw_))
        halo = ' stroke="#FFFFFF" stroke-width="5" paint-order="stroke" stroke-linejoin="round"'
        cv.add(f'<text x="{lx:.1f}" y="{y - 10:.1f}" font-size="14.5" font-weight="700" fill="{INK}"{halo}>{esc(label)}'
               + (f'<tspan font-size="12.5" font-weight="600" fill="{col}">  {esc(proto)}</tspan>' if proto else "") + "</text>")
        bx = xa
        cv.add(f'<circle cx="{bx:.1f}" cy="{y:.1f}" r="13" fill="{col}" stroke="#FFFFFF" stroke-width="2"/>')
        cv.add(cv.text(bx, y + 5, str(i + 1), 13, "#FFFFFF", 700, "middle"))
        val = f"<b>{i + 1}. {esc(label)}</b>" + (f" <font color='{col}' style='font-size:11px'>{esc(proto)}</font>" if proto else "")
        dx.edge(val, edge_style(etype, True) + "verticalAlign=bottom;", [(x_start, y), (x_end, y)], label_at=(mid, y - 14))
        dx.vertex(dx.nid("n"), str(i + 1), f"ellipse;html=1;fillColor={col};strokeColor=#FFFFFF;fontColor=#FFFFFF;fontStyle=1;fontSize=12;", bx - 13, y - 13, 26, 26)
    used = []
    for s in steps:
        t = s.get("type", "request")
        if t not in used:
            used.append(t)
    draw_frame(cv, dx, spec, view, index, total, used, [], [])
    return cv, dx, []


# ---------------------------------------------------------------- main
def replace_html_diagram(page, vid, svg):
    pat = re.compile(r"(<section id='v-" + re.escape(vid) + r"'>.*?<div class='diagram'>)(.*?)(</div>)", re.S)
    m = pat.search(page)
    if not m:
        raise SystemExit(f"HTML has no diagram for view {vid}")
    inner = svg.replace('width="%d" height="%d"' % (W, H), 'width="100%" height="auto"', 1)
    return page[:m.start(2)] + inner + page[m.end(2):]


def main():
    spec = json.loads(SPEC.read_text())
    views = spec["views"]
    pages, warnings = [], []
    page = HTML.read_text()
    PREVIEWS.mkdir(exist_ok=True)
    for i, v in enumerate(views, 1):
        if v["id"] not in L.VIEWS:
            raise SystemExit(f"view {v['id']} has no layout in layout.py")
        vtype = v.get("type")
        if vtype == "sequence":
            cv, dx, w = render_sequence(v, spec, i, len(views))
        elif vtype == "logical_capability":
            cv, dx, w = render_layers(v, spec, i, len(views))
        else:
            cv, dx, w = render_graph(v, spec, i, len(views))
        warnings += w
        svg = cv.svg()
        name = f"{i:02d}_{v['id']}.svg"
        (PREVIEWS / name).write_text(svg)
        pages.append(dx.xml(f"{i} {v['title']}"))
        page = replace_html_diagram(page, v["id"], svg)
    DRAWIO.write_text(f'<mxfile host="mordecai-render" version="0.1">{"".join(pages)}</mxfile>\n')
    HTML.write_text(page)
    for w in warnings:
        print("warning:", w)
    print(f"wrote {len(views)} views: previews, {DRAWIO.name}, {HTML.name}")
    # The README's pictures of the maps (docs/architecture/images/*.png) come from the previews just written.
    pictures = pathlib.Path(__file__).with_name("pictures.mjs")
    try:
        subprocess.run(["node", str(pictures)], check=True)
    except (OSError, subprocess.CalledProcessError) as err:
        print(f"warning: README pictures not updated ({err}); run: node {pictures}")


if __name__ == "__main__":
    main()
