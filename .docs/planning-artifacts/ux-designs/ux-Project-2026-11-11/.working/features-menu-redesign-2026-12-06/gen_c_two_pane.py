"""C: Two-pane navigator. A centred dialog: search + step list + plan items on the left, a large
preview of the highlighted item on the right. Synthetic demo data only.

Run: python3 gen_c_two_pane.py   (writes C-two-pane.svg next to this file)

Helpers are copied and adapted from ../alternatives-2026-11-14/features-menu/fm_common.py and
../landing-redesign/gen_landing.py; the defs (fonts, glyphs, 1.6px outline icons, patterns,
filters) are a copy of ../landing-redesign/defs.svgfrag, the same defs mockups/features-menu.svg uses.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DEFS = open(os.path.join(HERE, "c_two_pane_defs.svgfrag")).read()
OUT = os.path.join(HERE, "C-two-pane.svg")

# ------------------------------------------------------------------ tokens (DESIGN.md frontmatter)
INK, INK2, INK3 = "#1B1E22", "#4A5058", "#6B717A"
GROUND, SURF, BORDER, HAIR, BAND = "#EEEDE8", "#FFFFFF", "#D6D4CD", "#E6E4DE", "#E4E2DB"
ROW_QUIET = "#FAFAF7"
ONDARK, ONDARK_NAV, MUTED_D = "#E3E6E9", "#D5D9DD", "#9AA1A8"
FLOW_TRACK, FLOW_EDGE = "#16191C", "#3A4046"
RAIL = "#454B52"            # launcher-rail
TINT = "#F3EFFD"            # selected-tint
INPUT_B = "#8A9097"         # input-border
PANEL = "#F7F6F2"           # quiet panel inside a white surface
HATCH = "#D9D7D0"
CLS = {"F": "#D85144", "M": "#F0B323", "S": "#417DDC", "D": "#8C939A"}
GLY = {"F": "g-fast", "M": "g-med", "S": "g-slow", "D": "g-dead"}
BEST, BEST_L, ACCENT = "#3DAE6B", "#267A4B", "#9466F0"
LB = "lb w7"

# The seven flow steps (frontend/lib/view-state/steps.ts, codes from lib/launcher/index.ts).
STEPS = [
    ("LOC", "Locations"), ("BST", "Best locations"), ("REC", "Recommendations"), ("CAT", "Categories"),
    ("GRP", "Pick groups"), ("PRT", "Parts"), ("MOV", "Move list"),
]
CURRENT = 3  # Recommendations
# List state per step (stepState in lib/launcher; CAT has no done state, its rules are shared by every plan).
STATE = ["done", "done", "current", "Shared rules", "Not done yet", "Not done yet", "Output"]


# ------------------------------------------------------------------ primitives
def t(x, y, s, size, fill=INK, cls="b w4", anchor=None, extra=""):
    a = f' text-anchor="{anchor}"' if anchor else ""
    return f'<text x="{x}" y="{y}" class="{cls}" font-size="{size}" fill="{fill}"{a}{extra}>{s}</text>'


def tw(s, size, cls="b w4"):
    """Rough text width for layout checks."""
    if "lb" in cls:
        k = 0.47
    elif "w6" in cls or "w7" in cls:
        k = 0.57
    else:
        k = 0.53
    return len(s) * size * k


def rect(x, y, w, h, fill, rx=0, stroke=None, sw=1, extra=""):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"{s}{extra}/>'


def icon(name, x, y, size=18, color=INK, extra=""):
    return (f'<use href="#{name}" x="{x}" y="{y}" width="{size}" height="{size}" '
            f'stroke="{color}" color="{color}"{extra}/>')


def head(x, y, s, fill=INK2, anchor=None):
    """Column head: Figtree 11.5 / 600, upper case, tracked."""
    return t(x, y, s, 11.5, fill, "b w6", anchor, ' letter-spacing="0.08em"')


def logo(x=22, y=17):
    return (f'<g><rect x="{x}" y="{y}" width="30" height="30" rx="2" fill="#F0B323"/>'
            f'<rect x="{x}" y="{y}" width="30" height="3.5" rx="1.5" fill="#000" fill-opacity="0.22"/>'
            f'<rect x="{x+3}" y="{y+9}" width="24" height="13" rx="1" fill="#fff"/>'
            f'<use href="#g-med" x="{x+10.5}" y="{y+11}" width="9" height="9"/></g>')


def keycap(x, y, label=None, dark=False, ico=None, flip=False):
    """A keyboard key with a text label or an icon (no Unicode arrows). Returns (svg, width)."""
    w = 22 if ico else max(22, tw(label, 12, "lb w7") + 14)
    fill, fg, edge = ("#2F3439", "#fff", "#5A6168") if dark else ("#fff", INK, INPUT_B)
    o = rect(x, y, w, 22, fill, 4, edge, 1)
    o += f'<rect x="{x+1}" y="{y+19}" width="{w-2}" height="2" rx="1" fill="{edge}" fill-opacity="0.5"/>'
    if ico:
        tr = f' transform="rotate(180 {x + w/2} {y + 10.5})"' if flip else ""
        o += icon(ico, x + 4, y + 2.5, 14, fg, tr)
    else:
        o += t(x + w / 2, y + 15.5, label, 12, fg, "lb w7", "middle")
    return o, w


def swatch(x, y, c, s=26):
    """Bin in miniature: class colour + glyph in a white label window."""
    return (rect(x, y, s, s, CLS[c], 2.5) +
            rect(x, y, s, s * 0.14, "#000", 1.5, extra=' fill-opacity="0.22"') +
            rect(x + s * 0.14, y + s * 0.3, s * 0.72, s * 0.5, "#fff", 1.2) +
            f'<use href="#{GLY[c]}" x="{x + s*0.34:.1f}" y="{y + s*0.38:.1f}" width="{s*0.32:.1f}" height="{s*0.32:.1f}"/>')


def chip(x, y, code, w):
    return rect(x, y, w, 26, "#fff", 3, INK, 1) + t(x + 9, y + 18, code, 13.5, INK, "lb w7")


def step_disc(cx, cy, n, state, r=7, dark=True):
    """state: done | current | todo. dark = on the graphite flow track."""
    if state == "done":
        f, g = (ONDARK_NAV, INK) if dark else (INK, "#fff")
        return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{f}"/>' +
                icon("i-check", cx - r * 0.72, cy - r * 0.72, r * 1.44, g))
    if state == "current":
        f, fg = ("none", INK) if dark else (INK, "#fff")
        return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{f}" stroke="{INK}" stroke-width="{1.2 if dark else 1.5}"/>' +
                t(cx, cy + r * 0.45, str(n), 11 if dark else 11.5, fg, LB, "middle"))
    c = MUTED_D if dark else INK
    return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{"none" if dark else "#fff"}" stroke="{c}" '
            f'stroke-width="{1.2 if dark else 1.5}"/>' +
            t(cx, cy + r * 0.45, str(n), 11 if dark else 11.5, c, LB, "middle"))


# ------------------------------------------------------------------ app toolbar (seven-step flow bar)
def toolbar():
    o = ['<rect x="0" y="0" width="1440" height="64" fill="url(#louvre)"/>',
         '<line x1="0" y1="63.5" x2="1440" y2="63.5" stroke="#121416" stroke-width="1"/>',
         logo(22, 17),
         t(62, 29, "Smart Warehouse", 15, "#fff", LB), t(62, 46, "Planner", 15, "#fff", LB)]
    # plan plate (ink edge)
    o.append(rect(186, 11, 214, 42, "#fff", 3) + rect(186, 11, 6, 42, INK))
    o.append(t(202, 29, "Spring re-slot 2026", 15, INK, LB))
    o.append(t(202, 45, "Data as of 2026-09-30 · round 1", 11.5, INK2, "b w5"))
    o.append(icon("i-chev-d", 376, 22, 16, INK2))
    # flow bar: seven steps spread over the track
    x0, x1 = 416, 1297
    o.append(rect(x0, 13, x1 - x0, 38, FLOW_TRACK, 8, FLOW_EDGE, 1))
    widths = [14 + 7 + tw(name, 13, "b w6" if i + 1 == CURRENT else "b w5") + 20 for i, (_, name) in enumerate(STEPS)]
    gap = (x1 - x0 - 12 - sum(widths)) / (len(STEPS) - 1)
    x = x0 + 6
    for i, (_, name) in enumerate(STEPS):
        n, w = i + 1, widths[i]
        cx, tx = x + 17, x + 31
        if n == CURRENT:
            o.append(rect(x, 17, w, 30, "#fff", 4))
            o.append(step_disc(cx, 32, n, "current"))
            o.append(t(tx, 36.5, name, 13, INK, "b w6"))
        else:
            o.append(step_disc(cx, 32, n, "done" if n < CURRENT else "todo"))
            o.append(t(tx, 36.5, name, 13, ONDARK_NAV, "b w5"))
        x += w + gap
    # launcher button, pressed: white with ink grid icon
    o.append(rect(1334, 14, 36, 36, "#fff", 6))
    o.append(icon("i-menu", 1343, 23, 18, INK))
    # avatar
    o.append(f'<circle cx="1398" cy="32" r="17" fill="{ONDARK}"/>' + t(1398, 37, "JS", 13, INK, LB, "middle"))
    return "".join(o)


# ------------------------------------------------------------------ the page behind (Recommendations)
REC_ROWS = [
    ("#1", "F", "4410281", "Brake pads, front - VW Golf", "Fast-moving: 61 picks in the period (24 or more)", "G-14-04-02", "A-02-01-01", "open"),
    ("#2", "F", "9723950", "Headlight bulb H7 - Peugeot 308", "Fast-moving: 44 picks in the period (24 or more)", "A-03-04-02", "A-05-01-03", "applied"),
    ("#3", "F", "5315766", "Air filter - Audi A4", "Fast-moving: 37 picks in the period (24 or more)", "C-05-02-01", "A-11-02-02", "outdated"),
    ("#4", "F", "8044172", "Oil filter - Toyota Corolla", "Fast-moving: 33 picks in the period (24 or more)", "A-12-04-02", "A-14-02-01", "selected"),
    ("#5", "F", "2555849", "Brake hose - Toyota Corolla", "Fast-moving: 29 picks in the period (24 or more)", "E-10-01-03", "A-17-01-02", "open"),
    ("#6", "F", "1180342", "Spark plug set - VW Golf", "Fast-moving: 28 picks in the period (24 or more)", "F-02-03-01", "A-18-01-01", "open"),
    ("#7", "F", "6620913", "Cabin filter - Skoda Octavia", "Fast-moving: 27 picks in the period (24 or more)", "B-09-04-02", "A-19-01-03", "open"),
    ("#8", "F", "3390277", "Wiper blade set - Ford Focus", "Fast-moving: 26 picks in the period (24 or more)", "C-14-03-02", "A-19-02-01", "open"),
]


def rec_page():
    o = [t(40, 124, "Recommendations", 30, INK, LB)]
    o.append(rect(282, 100, 96, 34, "#fff", 3, INK, 1.2) + rect(282, 100, 5, 34, INK))
    o.append(t(336, 123, "Round 1", 15, INK, LB, "middle"))
    o.append(t(398, 114, "Run 2026-11-11 09:42 by Justas · 19 recommendations", 14, INK, "b w6"))
    o.append(t(398, 133, "The next run starts round 2 and uses the planning copy as it is then.", 13, INK2))
    x = 1400
    for lab, kind, w in (("Run recommendations", "p", 178), ("Apply all (15)", "s", 128),
                         ("Undo last move", "s", 136), ("Reset…", "s", 76)):
        x -= w
        if kind == "p":
            o.append(rect(x, 100, w, 36, INK, 6) + t(x + w / 2, 123, lab, 13.5, "#fff", "b w7", "middle"))
        else:
            o.append(rect(x, 100, w, 36, "#fff", 6, INK, 1) + t(x + w / 2, 123, lab, 13.5, INK, "b w6", "middle"))
        x -= 10
    tx = 40
    for lab, n in (("All", 19), ("Rule 1", 9), ("Rule 2", 6), ("Rule 3", 4), ("No space", 31),
                   ("Kept in place", 3), ("Outdated", 1)):
        sel = lab == "All"
        o.append(t(tx, 180, lab, 15, INK if sel else INK2, "b w6" if sel else "b w5"))
        px = tx + tw(lab, 15, "b w6") + 8
        o.append(f'<rect x="{px}" y="167" width="26" height="18" rx="9" fill="{INK if sel else "#fff"}" '
                 f'stroke="{INK if sel else BORDER}"/>')
        o.append(t(px + 13, 180.5, str(n), 11.5, "#fff" if sel else INK, LB, "middle"))
        if sel:
            o.append(rect(tx - 4, 194, px + 30 - tx, 3, INK))
        tx = px + 48
    o.append(rect(24, 197, 1392, 1, BORDER))
    o.append(rect(24, 210, 1392, 40, BAND))
    o.append(rect(40, 220, 54, 20, INK, 3) + t(67, 234.5, "Rule 1", 12, "#fff", LB, "middle"))
    o.append(t(108, 235, "Fast-moving parts into best locations", 15, INK, "b w7"))
    y = 250
    for rank, c, pn, desc, why, frm, to, st in REC_ROWS:
        h = 78
        bg = TINT if st == "selected" else ("url(#hatch)" if st == "outdated" else "#fff")
        o.append(rect(24, y, 1392, h, bg))
        if st == "selected":
            o.append(rect(24, y, 5, h, ACCENT))
        o.append(rect(24, y + h - 1, 1392, 1, HAIR))
        o.append(t(48, y + 32, rank, 20, INK, LB) + t(48, y + 50, "of 9", 11.5, INK2))
        o.append(swatch(96, y + 16, c, 30))
        o.append(t(144, y + 33, pn, 16, INK, LB) + t(214, y + 33, desc, 15, INK, "b w6"))
        o.append(t(144, y + 55, why, 13, INK2))
        o.append(chip(600, y + 18, frm, 112) + icon("i-arrow-r", 721, y + 22, 18, INK) + chip(752, y + 18, to, 112))
        o.append(t(600, y + 62, "not best", 12, INK2))
        o.append(t(752, y + 62, "no longer empty" if st == "outdated" else "best · level 1, aisle A", 12, INK2))
        if st == "applied":
            o.append(icon("i-check", 920, y + 20, 18, INK) + t(944, y + 34, "Applied · move 3, round 1", 14, INK, "b w7"))
            o.append(t(944, y + 54, "In the planning copy", 12.5, INK2))
        elif st == "outdated":
            o.append(icon("i-clock", 920, y + 20, 18, INK) + t(944, y + 34, "Outdated", 14, INK, "b w7"))
            o.append(t(944, y + 54, "A-11-02-02 was filled by a manual move.", 12.5, INK2))
        else:
            o.append(rect(920, y + 18, 84, 36, INK if st == "selected" else "#fff", 6, INK, 1))
            o.append(t(962, y + 41, "Apply", 14, "#fff" if st == "selected" else INK, "b w7", "middle"))
            o.append(rect(1014, y + 18, 132, 36, "#fff", 6, INK, 1) + t(1028, y + 41, "Other location", 13.5, INK, "b w6"))
            o.append(icon("i-chev-d", 1124, y + 28, 15, INK))
            o.append(t(1162, y + 41, "Keep in place", 13.5, INK, "b w6", extra=' text-decoration="underline"'))
        y += h
    return "".join(o)


# ------------------------------------------------------------------ the navigator dialog
DX, DY, DW, DH = 220, 126, 1000, 644      # dialog
LW = 328                                   # left pane width
FH = 46                                    # footer height
LX0, LX1 = DX + 16, DX + LW - 16           # left pane content edges
RX0, RX1 = DX + LW + 32, DX + DW - 32      # right pane content edges
FY = DY + DH - FH                          # footer top


def search_field():
    x, y, w, h = LX0, DY + 18, LX1 - LX0, 40
    o = [rect(x - 3, y - 3, w + 6, h + 6, "none", 9, INK, 2),       # paper focus ring: ink ...
         rect(x - 1, y - 1, w + 2, h + 2, "none", 7, "#fff", 2),     # ... outside a white gap
         rect(x, y, w, h, "#fff", 6, INPUT_B, 1),
         icon("i-search", x + 11, y + 11, 18, INK2),
         rect(x + 37, y + 11, 1.6, 18, INK),                          # caret: Ctrl/Cmd K puts it here
         t(x + 43, y + 25.5, "Search features, actions and plans", 13, INK3, "b w4")]
    return "".join(o)


def step_list():
    o = []
    y0, rh = DY + 104, 34
    o.append(head(LX0, y0 - 12, "STEPS · IN FLOW ORDER"))
    cx = LX0 + 15
    # highlighted row (active option; also "You are here")
    hy = y0 + (CURRENT - 1) * rh
    o.append(rect(DX + 8, hy + 1, LW - 16, rh - 2, TINT, 4, INK, 1.5))
    # rail behind the discs, like the flow track
    o.append(f'<line x1="{cx}" y1="{y0 + rh/2}" x2="{cx}" y2="{y0 + 6.5*rh}" stroke="{RAIL}" stroke-width="2"/>')
    for i, (code, name) in enumerate(STEPS):
        y = y0 + i * rh
        cy = y + rh / 2
        st = STATE[i]
        disc = "done" if st == "done" else ("current" if st == "current" else "todo")
        o.append(step_disc(cx, cy, i + 1, disc, r=10, dark=False))
        o.append(t(LX0 + 33, cy + 5, code, 13.5, INK, LB))
        o.append(t(LX0 + 67, cy + 5, name, 14, INK, "b w6"))
        if st == "current":
            tag_w = 72
            o.append(rect(LX1 - 4 - tag_w, cy - 10, tag_w, 20, "#fff", 3, INK, 1.5))
            o.append(t(LX1 - 4 - tag_w / 2, cy + 4, "You are here", 11, INK, LB, "middle"))
        else:
            o.append(t(LX1 - 4, cy + 4.5, "Done" if st == "done" else st, 11.5, INK2, "b w5", "end"))
    return "".join(o), y0 + 7 * rh


def plan_items(top):
    o = [rect(LX0, top, LX1 - LX0, 1, HAIR)]
    # the open plan, as a plate
    py = top + 14
    o.append(rect(LX0, py, LX1 - LX0, 42, "#fff", 3, BORDER, 1) + rect(LX0, py, 6, 42, INK))
    o.append(head(LX0 + 16, py + 17, "OPEN PLAN", INK3))
    o.append(t(LX0 + 16, py + 34, "Spring re-slot 2026", 15, INK, LB))
    o.append(t(LX1 - 10, py + 34, "round 1", 11.5, INK2, "b w5", "end"))
    # two columns: views of this plan | plans
    hy = py + 42 + 24
    cw = (LX1 - LX0 - 8) / 2
    o.append(head(LX0, hy, "VIEWS") + head(LX0 + cw + 8, hy, "PLANS"))
    cols = [[("OVR", "Overview"), ("B/A", "Before/after"), ("LBL", "Location labels")],
            [("SAV", "Saved plans"), ("NEW", "New Plan"), ("SET", "Settings")]]
    ty0 = hy + 10
    for ci, col in enumerate(cols):
        x = LX0 + ci * (cw + 8)
        for ri, (code, name) in enumerate(col):
            y = ty0 + ri * 48
            o.append(rect(x, y, cw, 42, "#fff", 4, BORDER, 1))
            o.append(t(x + 10, y + 18, code, 13.5, INK, LB))
            o.append(t(x + 10, y + 34, name, 12.5, INK, "b w6"))
            if code == "SAV":   # the other saved plans: count pill
                o.append(rect(x + cw - 34, y + 6, 26, 18, "#fff", 9, BORDER, 1) +
                         t(x + cw - 21, y + 19, "4", 11.5, INK, LB, "middle"))
    return "".join(o), ty0 + 3 * 48 - 6


def mini_bin(x, y, c, w, h):
    return (rect(x, y, w, h, CLS[c], 2) +
            rect(x, y, w, h * 0.13, "#000", 1.5, extra=' fill-opacity="0.22"') +
            rect(x + 2.5, y + h * 0.3, w - 5, h * 0.44, "#fff", 1) +
            f'<use href="#{GLY[c]}" x="{x + w/2 - h*0.16:.1f}" y="{y + h*0.36:.1f}" width="{h*0.32:.1f}" height="{h*0.32:.1f}"/>')


def mini_slot(x, y, w, h):
    return (rect(x, y, w, h, "#141719", 2) +
            rect(x + w * 0.28, y + 2.5, w * 0.44, 2, "#3A4046", 1) +
            f'<path d="M{x+2} {y+h-2.5} H{x+w-2}" stroke="#2C3136" stroke-width="1"/>')


def thumbnail(x, y, w, h):
    """A miniature of the Recommendations page: the ranked list and the lifted bin on the wall."""
    o = [rect(x, y, w, h, GROUND, 8, BORDER, 1)]
    # ranked list card
    lx, ly, lw = x + 14, y + 14, 316
    rows = [("1", "F", "open"), ("2", "F", "applied"), ("3", "F", "outdated"), ("4", "F", "selected"), ("5", "M", "open")]
    rh = 30
    o.append(rect(lx, ly, lw, 20 + len(rows) * rh, "#fff", 6, BORDER, 1))
    o.append(rect(lx + 1, ly + 1, lw - 2, 19, BAND, 5))
    o.append(rect(lx + 1, ly + 12, lw - 2, 8, BAND))
    o.append(rect(lx + 10, ly + 5, 30, 10, INK, 2) + t(lx + 25, ly + 13, "Rule 1", 8, "#fff", LB, "middle"))
    o.append(rect(lx + 48, ly + 8, 120, 4, INK2, 2))
    for i, (rk, c, st) in enumerate(rows):
        ry = ly + 20 + i * rh
        if st == "selected":
            o.append(rect(lx + 1, ry, lw - 2, rh, TINT) + rect(lx + 1, ry, 3, rh, ACCENT))
        elif st == "outdated":
            o.append(rect(lx + 1, ry, lw - 2, rh, "url(#hatch)"))
        if i < len(rows) - 1:
            o.append(rect(lx + 1, ry + rh - 1, lw - 2, 1, HAIR))
        o.append(t(lx + 12, ry + 19, "#" + rk, 11, INK, LB))
        o.append(swatch(lx + 32, ry + 8, c, 14))
        o.append(rect(lx + 54, ry + 10, [74, 92, 60, 82, 68][i], 4, INK, 2))
        o.append(rect(lx + 54, ry + 18, [96, 88, 100, 90, 94][i], 3, BORDER, 1.5))
        o.append(rect(lx + 166, ry + 8, 40, 14, "#fff", 2, INK, 0.9) + rect(lx + 172, ry + 13.5, 26, 3, INK, 1.5))
        o.append(f'<path d="M{lx+210} {ry+15} h8" stroke="{INK}" stroke-width="1.2" marker-end="url(#ahk)"/>')
        o.append(rect(lx + 224, ry + 8, 40, 14, "#fff", 2, INK, 0.9) + rect(lx + 230, ry + 13.5, 26, 3, INK, 1.5))
        if st == "applied":
            o.append(icon("i-check", lx + 274, ry + 7, 15, INK))
        elif st == "outdated":
            o.append(icon("i-clock", lx + 274, ry + 7, 15, INK2))
        else:
            sel = st == "selected"
            o.append(rect(lx + 272, ry + 7, 34, 16, INK if sel else "#fff", 3, INK, 0.9))
            o.append(t(lx + 289, ry + 18.5, "Apply", 8.5, "#fff" if sel else INK, "b w7", "middle"))
    # aisle strip: two levels, a best rail on L1, the lifted bin for #4 with the violet arrow
    wx, wy = lx + lw + 14, ly
    ww, wh = x + w - 14 - wx, 20 + len(rows) * rh
    o.append(rect(wx, wy, ww, wh, "url(#louvre2)", 6))
    o.append(t(wx + 10, wy + 18, "Aisle A", 11.5, ONDARK, LB))
    lab = 34
    n, gap = 7, 3
    bw = (ww - 12 - lab - (n - 1) * gap) / n
    bh = 28
    levels = [("L2", "FMSMFSD", False), ("L1", "FMF.S.F", True)]
    pos = {}
    for li, (ln, cells, best) in enumerate(levels):
        by = wy + 40 + li * (bh + 32)
        o.append(t(wx + 10, by + 12, ln, 11, ONDARK, LB))
        if best:
            o.append(rect(wx + 6, by + 16, 28, 12, BEST, 2) + t(wx + 20, by + 25.5, "BEST", 8.5, INK, LB, "middle"))
        for ci in range(n):
            ch = cells[ci]
            bx = wx + lab + 6 + ci * (bw + gap)
            pos[(li, ci)] = (bx, by)
            if li == 0 and ci == 1:      # the slot the lifted bin left
                o.append(mini_slot(bx, by, bw, bh))
                o.append(rect(bx + 1, by + 1, bw - 2, bh - 2, "none", 2, "#fff", 1, ' stroke-dasharray="2 2"'))
            elif ch == ".":
                o.append(mini_slot(bx, by, bw, bh))
            else:
                o.append(mini_bin(bx, by, ch, bw, bh))
        beam = BEST if best else "#1F2326"
        o.append(rect(wx + lab + 3, by + bh + 3, ww - lab - 9, 4, beam, 1))
    # target: the empty slot on L1 (position 1), framed in accent inside a dark casing
    tx, ty = pos[(1, 3)]
    o.append(rect(tx - 3.5, ty - 3.5, bw + 7, bh + 7, "none", 3.5, "#141719", 5))
    o.append(rect(tx - 3.5, ty - 3.5, bw + 7, bh + 7, "none", 3.5, ACCENT, 2))
    # lifted bin, up and to the left of its slot on L2
    sx, sy = pos[(0, 1)]
    lbx, lby = sx - 5, sy - 9
    o.append(f'<g filter="url(#lift)">{rect(lbx, lby, bw * 1.15, bh * 1.15, CLS["F"], 2)}</g>')
    o.append(mini_bin(lbx, lby, "F", bw * 1.15, bh * 1.15))
    o.append(rect(lbx - 2.5, lby - 2.5, bw * 1.15 + 5, bh * 1.15 + 5, "none", 3, ACCENT, 2))
    # arrow from the lifted bin down to the target (accent inside a dark casing)
    ax0, ay0 = lbx + bw * 1.15 + 3, lby + bh * 0.55
    ex, ey = tx + bw / 2, ty - 9
    path = f"M{ax0:.1f} {ay0:.1f} C{ax0+34:.1f} {ay0:.1f} {ex:.1f} {ey-34:.1f} {ex:.1f} {ey:.1f}"
    o.append(f'<path d="{path}" fill="none" stroke="#141719" stroke-width="5" stroke-linecap="round"/>')
    o.append(f'<path d="{path}" fill="none" stroke="{ACCENT}" stroke-width="2.5" stroke-linecap="round"/>')
    o.append(f'<path d="M{ex-5.5:.1f} {ey-2:.1f} L{ex+5.5:.1f} {ey-2:.1f} L{ex:.1f} {ey+5:.1f}Z" fill="{ACCENT}" '
             f'stroke="#141719" stroke-width="1" stroke-linejoin="round"/>')
    # move marker 4 on the lifted bin
    mx, my = lbx + bw * 1.15 + 2, lby - 1
    o.append(f'<circle cx="{mx:.1f}" cy="{my:.1f}" r="8" fill="#fff" stroke="{ACCENT}" stroke-width="2"/>')
    o.append(t(f"{mx:.1f}", f"{my + 3.6:.1f}", "4", 10.5, INK, LB, "middle"))
    return "".join(o)


def preview():
    o = []
    x0, x1 = RX0, RX1
    # close button
    o.append(rect(x1 - 30, DY + 16, 34, 34, "#fff", 6) + icon("i-x", x1 - 22, DY + 24, 18, INK2))
    # head line
    y = DY + 44
    o.append(head(x0, y, "STEP 3 OF 7"))
    tagx = x0 + 96
    o.append(rect(tagx, y - 15, 80, 21, "#fff", 3, INK, 1.5) + t(tagx + 40, y - 0.5, "You are here", 12, INK, LB, "middle"))
    # plate + name + description
    py = y + 18
    o.append(rect(x0, py, 112, 72, "#fff", 4, INK, 1.4))
    o.append(rect(x0 + 24, py - 6, 10, 6, "#1A1D20", 1) + rect(x0 + 78, py - 6, 10, 6, "#1A1D20", 1))  # hangers
    o.append(t(x0 + 56, py + 50, "REC", 36, INK, LB, "middle"))
    nx = x0 + 136
    o.append(t(nx, py + 30, "Recommendations", 28, INK, LB))
    o.append(t(nx, py + 58, "Suggested moves for this round, ranked by the three rules.", 15, INK2, "b w4"))
    # stat row: the live counts
    sy = py + 100
    stats = [("1", "Round"), ("15", "To apply"), ("19", "Recommendations"), ("31", "No space")]
    cw = (x1 - x0) / len(stats)
    o.append(rect(x0, sy, x1 - x0, 1, HAIR) + rect(x0, sy + 70, x1 - x0, 1, HAIR))
    for i, (v, lab) in enumerate(stats):
        cx = x0 + i * cw
        if i:
            o.append(rect(cx, sy + 14, 1, 42, HAIR))
        px = cx + (0 if i == 0 else 20)
        o.append(t(px, sy + 40, v, 30, INK, LB))
        o.append(t(px, sy + 58, lab, 12, INK2, "b w5"))
    # thumbnail of the screen
    ty = sy + 104
    o.append(head(x0, ty, "ON THIS SCREEN"))
    o.append(thumbnail(x0, ty + 12, x1 - x0, 192))
    # open
    by = ty + 12 + 192 + 26
    bw = 272
    o.append(rect(x0, by, bw, 42, INK, 6))
    o.append(t(x0 + 18, by + 26.5, "Open Recommendations", 14, "#fff", "b w7"))
    k, kw = keycap(x0 + bw - 12 - 50, by + 10, "Enter", dark=True)
    o.append(k)
    o.append(t(x0 + bw + 24, by + 26.5, "To run, apply or undo, type what you want in search.", 13, INK2, "b w4"))
    return "".join(o), by + 42


def footer():
    o = [rect(DX, FY, DW, FH, ROW_QUIET), rect(DX, FY, DW, 1, HAIR)]
    y = FY + 12
    x = LX0
    for keys_, label in (((("i-chev-d", True), ("i-chev-d", False)), "Move"),
                         ((("Enter", None),), "Open"),
                         ((("Esc", None),), "Close")):
        for kk, flip in keys_:
            if kk.startswith("i-"):
                s, w = keycap(x, y, ico=kk, flip=flip)
            else:
                s, w = keycap(x, y, kk)
            o.append(s)
            x += w + 4
        o.append(t(x + 4, y + 15.5, label, 12.5, INK2, "b w5"))
        x += 4 + tw(label, 12.5, "b w5") + 22
    # right: how it opens
    label = "or the grid button opens this menu"
    lx = RX1 - tw(label, 12.5, "b w4")
    o.append(t(lx, y + 15.5, label, 12.5, INK2, "b w4"))
    s2, w2 = keycap(lx - 8 - 22, y, "K")
    s1, w1 = keycap(lx - 8 - 22 - 4 - 40, y, "Ctrl")
    o.append(s1 + s2)
    return "".join(o)


def dialog():
    o = [f'<defs><clipPath id="dlg"><rect x="{DX}" y="{DY}" width="{DW}" height="{DH}" rx="8"/></clipPath></defs>',
         f'<rect x="{DX}" y="{DY}" width="{DW}" height="{DH}" rx="8" fill="#fff" filter="url(#pop)"/>',
         '<g clip-path="url(#dlg)">',
         rect(DX, DY, LW, DH, PANEL),
         rect(DX + LW, DY, 1, DH, BORDER)]
    o.append(search_field())
    s, bottom = step_list()
    o.append(s)
    p, pbottom = plan_items(bottom + 10)
    o.append(p)
    pv, vbottom = preview()
    o.append(pv)
    o.append(footer())
    o.append("</g>")
    assert pbottom < FY - 8, f"left pane overflows the footer: {pbottom} >= {FY - 8}"
    assert vbottom < FY - 8, f"preview overflows the footer: {vbottom} >= {FY - 8}"
    return "".join(o)


def main():
    title = "Smart Warehouse Planner — Features menu C: Two-pane navigator"
    desc = ("Alternative C for the features menu (2026-12-06): a centred navigator dialog over the dimmed "
            "Recommendations page. Left: the search field with the cursor in it, the seven flow steps "
            "(LOC, BST, REC, CAT, GRP, PRT, MOV) as a list with state, then the open plan and the views "
            "OVR, B/A, LBL and the plans entries SAV, NEW, SET. Right: a preview of the highlighted step "
            "REC (You are here): code plate, a one-line purpose, the live counts, a miniature of the "
            "screen and one Open button. Arrow keys move the highlight, Enter opens. No action lists, no "
            "Keyboard box.")
    body = (toolbar() + rec_page() +
            f'<rect x="0" y="64" width="1440" height="836" fill="{INK}" fill-opacity="0.45"/>' +
            dialog())
    doc = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" width="1440" height="900" role="img" '
           f'aria-labelledby="t d"><title id="t">{title}</title><desc id="d">{desc}</desc>\n{DEFS}\n'
           f'<rect x="0" y="0" width="1440" height="900" fill="{GROUND}"/>\n{body}\n</svg>\n')
    with open(OUT, "w") as f:
        f.write(doc)
    print("wrote", OUT)


if __name__ == "__main__":
    main()
