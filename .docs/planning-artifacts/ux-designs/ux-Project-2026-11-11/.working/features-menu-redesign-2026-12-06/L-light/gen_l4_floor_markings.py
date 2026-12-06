"""L4. Floor markings: the light, minimal version of B (Floor route) with the most warehouse character.

The drawer is a pale concrete floor (ground token) with no slab grid. One straight floor tape runs
across it, yellow with a thin ink edge: the only strong element. The seven steps are painted on the
floor below the tape like floor markings: a big stencil step number in ink muted, the code small
beside it, then the name, the state in words and the counts. No plates or cards, except the current
step, which gets a white plate with an ink frame and a "You are here" pin on the tape. Done steps
have a small ink check on the tape. Plans and views share one painted zone with a dashed outline
below the steps. One sentence under the search field says where you are.
Synthetic demo data only, matching mockups/features-menu.svg.

Run: python3 gen_l4_floor_markings.py  (writes L4-floor-markings.svg next to this file)
Toolbar, page behind and helpers copied from ../B-variants/gen_b2_light_floor.py; the defs are a copy
of ../B-variants/b2_light_floor_defs.svgfrag in l4_floor_markings_defs.svgfrag.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DEFS = open(os.path.join(HERE, "l4_floor_markings_defs.svgfrag")).read()

# ---------------------------------------------------------------- tokens (DESIGN.md)
INK, INK2, INK3 = "#1B1E22", "#4A5058", "#6B717A"
GROUND, SURF, BORDER, HAIR, BAND = "#EEEDE8", "#FFFFFF", "#D6D4CD", "#E6E4DE", "#E4E2DB"
INPUT_B = "#8A9097"
SHELL_EDGE = "#121416"
FLOW_TRACK, FLOW_EDGE = "#16191C", "#3A4046"
ONDARK, ONDARK_NAV, MUTED_D = "#E3E6E9", "#D5D9DD", "#9AA1A8"
CLS = {"F": "#D85144", "M": "#F0B323", "S": "#417DDC", "D": "#8C939A"}
GLY = {"F": "g-fast", "M": "g-med", "S": "g-slow", "D": "g-dead"}
BRAND = "#F0B323"          # fixed brand yellow; on the floor only as the tape, always inside an ink edge
LB = "lb w7"
SPACED = ' letter-spacing="1.4"'


# ---------------------------------------------------------------- helpers
def t(x, y, s, size, fill=INK, cls="b w4", anchor=None, extra=""):
    a = f' text-anchor="{anchor}"' if anchor else ""
    return f'<text x="{x}" y="{y}" class="{cls}" font-size="{size}" fill="{fill}"{a}{extra}>{s}</text>'


def tw(s, size, cls="b w4", spacing=0):
    """Rough text width for layout checks."""
    if "lb" in cls:
        k = 0.47
    elif "w6" in cls or "w7" in cls:
        k = 0.57
    else:
        k = 0.53
    return len(s) * size * k + len(s) * spacing


def label(x, y, s, fill=INK2):
    """A small painted zone label: Barlow 700 capitals, spaced out."""
    return t(x, y, s.upper(), 12, fill, LB, None, SPACED)


def wrap(s, size, width, cls="b w4"):
    out, line = [], ""
    for word in s.split():
        cand = (line + " " + word).strip()
        if tw(cand, size, cls) > width and line:
            out.append(line)
            line = word
        else:
            line = cand
    out.append(line)
    return out


def rect(x, y, w, h, fill, rx=0, stroke=None, sw=1, extra=""):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"{s}{extra}/>'


def icon(name, x, y, size=18, color=INK):
    return f'<use href="#{name}" x="{x}" y="{y}" width="{size}" height="{size}" stroke="{color}" color="{color}"/>'


def keycap(x, y, label_, dark=False):
    w = max(22, tw(label_, 12, "lb w7") + 14)
    fill, fg, edge = ("#2F3439", "#fff", "#5A6168") if dark else ("#fff", INK, INPUT_B)
    o = (rect(x, y, w, 22, fill, 4, edge, 1) +
         f'<rect x="{x+1}" y="{y+19}" width="{w-2}" height="2" rx="1" fill="{edge}" fill-opacity="0.5"/>' +
         t(x + w / 2, y + 15.5, label_, 12, fg, "lb w7", "middle"))
    return o, w


def keys(x, y, labels, gap=4):
    o, cx = "", x
    for lab in labels:
        s, w = keycap(cx, y, lab)
        o += s
        cx += w + gap
    return o, cx - gap - x


def logo(x=22, y=17):
    return (f'<g><rect x="{x}" y="{y}" width="30" height="30" rx="2" fill="{BRAND}"/>'
            f'<rect x="{x}" y="{y}" width="30" height="3.5" rx="1.5" fill="#000" fill-opacity="0.22"/>'
            f'<rect x="{x+3}" y="{y+9}" width="24" height="13" rx="1" fill="#fff"/>'
            f'<use href="#g-med" x="{x+10.5}" y="{y+11}" width="9" height="9"/></g>')


def swatch(x, y, c, s=26):
    return (rect(x, y, s, s, CLS[c], 2.5) +
            rect(x, y, s, s * 0.14, "#000", 1.5, extra=' fill-opacity="0.22"') +
            rect(x + s * 0.14, y + s * 0.3, s * 0.72, s * 0.5, "#fff", 1.2) +
            f'<use href="#{GLY[c]}" x="{x + s*0.34:.1f}" y="{y + s*0.38:.1f}" width="{s*0.32:.1f}" height="{s*0.32:.1f}"/>')


def chip(x, y, code, w):
    return rect(x, y, w, 26, "#fff", 3, INK, 1) + t(x + 9, y + 18, code, 13.5, INK, "lb w7")


# ---------------------------------------------------------------- app toolbar (7 flow steps, 2026-12-02)
FLOW = ["Locations", "Best locations", "Recommendations", "Categories", "Pick groups", "Parts", "Move list"]
FLOW_STATE = ["done", "done", "current", "todo", "done", "done", "todo"]


def toolbar_disc(cx, cy, n, state, r=7):
    if state == "done":
        return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{ONDARK_NAV}"/>' +
                icon("i-check", cx - r * 0.72, cy - r * 0.72, r * 1.44, INK))
    if state == "current":
        return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{INK}" stroke-width="1.2"/>' +
                t(cx, cy + 3.9, str(n), 11, INK, LB, "middle"))
    return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{MUTED_D}" stroke-width="1.2"/>' +
            t(cx, cy + 3.9, str(n), 11, MUTED_D, LB, "middle"))


def toolbar():
    o = ['<rect x="0" y="0" width="1440" height="64" fill="url(#louvre)"/>',
         f'<line x1="0" y1="63.5" x2="1440" y2="63.5" stroke="{SHELL_EDGE}" stroke-width="1"/>',
         logo(22, 17),
         t(62, 29, "Smart Warehouse", 15, "#fff", LB), t(62, 46, "Planner", 15, "#fff", LB)]
    o.append(rect(186, 11, 214, 42, "#fff", 3) + rect(186, 11, 6, 42, INK))
    o.append(t(202, 29, "Spring re-slot 2026", 15, INK, LB))
    o.append(t(202, 45, "Data as of 2026-09-30 · round 1", 11.5, INK2, "b w5"))
    o.append(icon("i-chev-d", 376, 22, 16, INK2))
    x0, x1 = 416, 1297
    o.append(rect(x0, 13, x1 - x0, 38, FLOW_TRACK, 7, FLOW_EDGE, 1))
    widths = [14 + 8 + tw(n, 13, "b w6" if s == "current" else "b w5") for n, s in zip(FLOW, FLOW_STATE)]
    pad = (x1 - x0 - sum(widths)) / (len(FLOW) + 1)
    cx = x0 + pad
    for i, (name, st) in enumerate(zip(FLOW, FLOW_STATE)):
        if st == "current":
            o.append(rect(cx - 9, 17, widths[i] + 20, 30, "#fff", 4))
        o.append(toolbar_disc(cx + 7, 32, i + 1, st))
        o.append(t(cx + 22, 36.5, name, 13, INK if st == "current" else ONDARK_NAV, "b w6" if st == "current" else "b w5"))
        cx += widths[i] + pad
    # launcher button, pressed (open)
    o.append(rect(1334, 14, 36, 36, "#fff", 6))
    o.append(icon("i-grid", 1343, 23, 18, INK))
    o.append(f'<circle cx="1398" cy="32" r="17" fill="{ONDARK}"/>' + t(1398, 37, "JS", 13, INK, LB, "middle"))
    return "".join(o)


# ---------------------------------------------------------------- the page behind (Recommendations, step 3)
REC_ROWS = [
    ("#1", "F", "4410281", "Brake pads, front - VW Golf", "Fast-moving: 61 picks in the period (24 or more)", "G-14-04-02", "A-02-01-01"),
    ("#2", "F", "9723950", "Headlight bulb H7 - Peugeot 308", "Fast-moving: 44 picks in the period (24 or more)", "A-03-04-02", "A-05-01-03"),
    ("#3", "F", "5315766", "Air filter - Audi A4", "Fast-moving: 37 picks in the period (24 or more)", "C-05-02-01", "A-11-02-02"),
    ("#4", "F", "8044172", "Oil filter - Toyota Corolla", "Fast-moving: 33 picks in the period (24 or more)", "A-12-04-02", "A-14-02-01"),
    ("#5", "F", "2555849", "Brake hose - Toyota Corolla", "Fast-moving: 29 picks in the period (24 or more)", "E-10-01-03", "A-17-01-02"),
    ("#6", "F", "1180342", "Spark plug set - VW Golf", "Fast-moving: 28 picks in the period (24 or more)", "F-02-03-01", "A-18-01-01"),
    ("#7", "F", "6620913", "Cabin filter - Skoda Octavia", "Fast-moving: 27 picks in the period (24 or more)", "B-09-04-02", "A-19-01-03"),
    ("#8", "F", "3390277", "Wiper blade set - Ford Focus", "Fast-moving: 26 picks in the period (24 or more)", "C-14-03-02", "A-19-02-01"),
]


def rec_page():
    o = [t(40, 124, "Recommendations", 30, INK, LB)]
    o.append(rect(262, 100, 96, 34, "#fff", 3, INK, 1.2) + rect(262, 100, 5, 34, INK))
    o.append(t(316, 123, "Round 1", 15, INK, LB, "middle"))
    o.append(rect(24, 210, 1392, 40, BAND))
    y = 250
    for rank, c, pn, desc, why, frm, to in REC_ROWS:
        o.append(rect(24, y, 1392, 78, "#fff") + rect(24, y + 77, 1392, 1, HAIR))
        o.append(t(48, y + 32, rank, 20, INK, LB) + t(48, y + 50, "of 9", 11.5, INK2))
        o.append(swatch(96, y + 16, c, 30))
        o.append(t(144, y + 33, pn, 16, INK, LB) + t(214, y + 33, desc, 15, INK, "b w6"))
        o.append(t(144, y + 55, why, 13, INK2))
        o.append(chip(600, y + 18, frm, 112) + t(724, y + 36, "→", 15, INK) + chip(752, y + 18, to, 112))
        o.append(rect(920, y + 18, 84, 36, "#fff", 6, INK, 1) + t(962, y + 41, "Apply", 14, INK, "b w7", "middle"))
        y += 78
    return "".join(o)


# ---------------------------------------------------------------- the floor-markings drawer
OV_TOP, OV_BOT = 64, 512          # drawer: 448px, half of the 900px screen at most
TAPE_Y = 222                      # the one floor tape
TAPE_W, EDGE_W = 8, 1.5           # yellow core, thin ink edge each side
COL_X = [40 + i * 196 for i in range(7)]   # where each step's marking starts
MARK_DX = 14                      # tape marker sits over the step number
ZONE_Y, ZONE_H = 404, 92          # the painted plans and views zone

# number, code, name, state, lines (state text first, then counts)
STEPS = [
    (1, "LOC", "Locations", "done", ["2,000 locations"]),
    (2, "BST", "Best locations", "done", ["174 best · 7 empty"]),
    (3, "REC", "Recommendations", "current", ["Round 1 · 15 to apply"]),
    (4, "CAT", "Categories", "none", []),
    (5, "GRP", "Pick groups", "done", ["214 pick groups"]),
    (6, "PRT", "Parts", "done", ["1,545 parts", "142 fast-moving"]),
    (7, "MOV", "Move list", "output", []),
]
STATE_TEXT = {"done": "Done", "current": "You are here", "output": "Output",
              "none": "Keyword rules and aisle categories"}


def drawer_floor():
    o = [f'<g filter="url(#pop)">{rect(0, OV_TOP, 1440, OV_BOT - OV_TOP, GROUND)}</g>']
    o.append(rect(0, OV_BOT - 1, 1440, 1, BORDER))
    return "".join(o)


def search_row():
    o = []
    sx, sy, sw, sh = 24, 80, 640, 44
    # paper focus ring: 2px white gap, then 2px ink ring (the cursor is in the field on open)
    o.append(rect(sx - 4, sy - 4, sw + 8, sh + 8, "none", 9, INK, 2))
    o.append(rect(sx - 2, sy - 2, sw + 4, sh + 4, "none", 8, "#FFFFFF", 2))
    o.append(rect(sx, sy, sw, sh, "#fff", 6, INPUT_B, 1))
    o.append(icon("i-search", sx + 14, sy + 12, 20, INK))
    o.append(f'<path d="M{sx+44} {sy+12} V{sy+32}" stroke="{INK}" stroke-width="1.5"/>')
    o.append(t(sx + 50, sy + 27, "Search features, actions and plans", 14, INK3))
    _, kw = keys(0, 0, ["Ctrl", "K"])
    k, _ = keys(sx + sw - 12 - kw, sy + 11, ["Ctrl", "K"])
    o.append(k)
    # what search is for: actions live only there
    o.append(t(688, 99, "Actions are found by search", 14, INK, "b w6"))
    o.append(t(688, 119, "Try “round 2”, “apply all”, “undo” or “reset”.", 13, INK2))
    # close
    k, kw = keycap(1286, 91, "Esc")
    o.append(k)
    o.append(t(1286 + kw + 8, 107, "Close", 13, INK2, "b w5"))
    o.append(rect(1372, 84, 36, 36, "#fff", 6, INPUT_B, 1))
    o.append(icon("i-x", 1381, 93, 18, INK))
    return "".join(o)


def where_sentence():
    """The one sentence that says where you are."""
    return (f'<text x="40" y="160" class="b w4" font-size="15" fill="{INK2}">You are at step 3 of 7, '
            f'<tspan class="b w7" fill="{INK}">Recommendations</tspan>, in the plan '
            f'<tspan class="b w7" fill="{INK}">Spring re-slot 2026</tspan>. '
            f'The steps run left to right along the tape.</text>')


def tape():
    """One straight floor tape: yellow core inside a thin ink edge, arrowhead at the far end."""
    x0, x1 = 24, 1388
    y = TAPE_Y
    h = TAPE_W + 2 * EDGE_W
    o = [rect(x0, y - h / 2, x1 - x0, h, INK), rect(x0, y - TAPE_W / 2, x1 - x0, TAPE_W, BRAND)]
    # painted arrowhead: the flow goes on to the next stage out of the drawer
    o.append(f'<path d="M{x1-2} {y-11} L{x1+18} {y} L{x1-2} {y+11}Z" fill="{BRAND}" stroke="{INK}" '
             f'stroke-width="{EDGE_W}" stroke-linejoin="round"/>')
    o.append(rect(x1 - 4, y - TAPE_W / 2, 5, TAPE_W, BRAND))
    return "".join(o)


def marker(cx, cy, state):
    if state == "done":
        return (f'<circle cx="{cx}" cy="{cy}" r="10" fill="{INK}"/>' +
                icon("i-check", cx - 7.5, cy - 7.5, 15, "#fff"))
    if state == "current":
        # small pin on the tape: tag "You are here" with a pointer down to an ink dot
        tag = "You are here"
        w = tw(tag, 12.5, "b w7") + 40
        tx, ty, th = cx - w / 2, cy - 48, 28
        return (f'<circle cx="{cx}" cy="{cy}" r="7" fill="{INK}" stroke="#fff" stroke-width="2"/>' +
                f'<path d="M{cx-7} {ty+th-1} L{cx} {ty+th+9} L{cx+7} {ty+th-1}Z" fill="{INK}"/>' +
                rect(tx, ty, w, th, "#fff", 4, INK, 1.5) +
                icon("i-pin", tx + 9, ty + 6, 16, INK) +
                t(tx + 29, ty + 18.5, tag, 12.5, INK, "b w7"))
    # not done / not a state: a quiet white ring, so the tape still shows a stop
    return f'<circle cx="{cx}" cy="{cy}" r="6" fill="#fff" stroke="{INK}" stroke-width="1.5"/>'


def step(num, code, name, state, counts):
    x = COL_X[num - 1]
    y = TAPE_Y
    cur = state == "current"
    o = []
    if cur:
        o.append(rect(x - 14, y + 18, 186, 136, "#fff", 4, INK, 1.5))
    # stencil-style number painted on the floor, code small beside it
    o.append(t(x, y + 66, str(num), 48, INK if cur else INK3, LB))
    o.append(t(x + 34, y + 66, code, 12, INK2, LB, None, SPACED))
    o.append(t(x, y + 94, name, 16, INK, "b w6"))
    ly = y + 116
    if cur:
        o.append(t(x, ly, STATE_TEXT[state], 13, INK, "b w7"))
    else:
        for j, line in enumerate(wrap(STATE_TEXT[state], 13, 168, "b w5")):
            o.append(t(x, ly + j * 18, line, 13, INK2, "b w5"))
    for j, line in enumerate(counts):
        o.append(t(x, y + 136 + j * 18, line, 13, INK, "b w6" if cur else "b w4"))
    o.append(marker(x + MARK_DX, y, state))
    return "".join(o)


def link_w(s, size):
    """Per-character width estimate for Figtree 600, close enough to space links evenly."""
    w = 0
    for ch in s:
        if ch in "il.,'|j ":
            w += 0.27
        elif ch in "tfr-/":
            w += 0.36
        elif ch in "mwMW":
            w += 0.84
        elif ch.isupper():
            w += 0.64
        elif ch.isdigit():
            w += 0.57
        else:
            w += 0.55
    return w * size


def link_row(x, y, items, gap=24, size=13.5):
    """Icon + underlined-on-hover link row; returns markup and right end."""
    o, cx = [], x
    for ic, txt in items:
        if ic:
            o.append(icon(ic, cx, y - 13, 17, INK2))
            cx += 23
        o.append(t(cx, y, txt, size, INK, "b w6"))
        cx += link_w(txt, size) + gap
    return "".join(o), cx - gap


def zone():
    """Plans and views: one painted floor zone with a dashed outline."""
    x0, x1 = 24, 1416
    y0 = ZONE_Y
    o = [rect(x0, y0, x1 - x0, ZONE_H, "none", 3, INK3, 1.5, ' stroke-dasharray="7 5"')]
    r1, r2 = y0 + 54, y0 + 78
    # the open plan
    ax = 44
    o.append(label(ax, y0 + 26, "Plan"))
    o.append(t(ax, r1, "Spring re-slot 2026", 18, INK, LB))
    o.append(t(ax, r2, "Data as of 2026-09-30 · round 1", 12, INK2, "b w5"))
    # other plans and plan actions
    bx = 330
    o.append(label(bx, y0 + 26, "Switch plan"))
    s, _ = link_row(bx, r1, [(None, "Autumn count 2026"), (None, "Aisle G clean-up"),
                             (None, "Winter trial, 3 aisles")], gap=26)
    o.append(s.replace('class="b w6"', 'class="b w6" text-decoration="underline"'))
    s, _ = link_row(bx, r2 + 2, [("i-stack", "Saved plans"), ("i-plus", "New Plan"),
                                 ("i-upload", "New Plan from this import"), ("i-sliders", "Settings")], gap=26)
    o.append(s)
    # views of this plan
    cx = 1012
    o.append(label(cx, y0 + 26, "Views"))
    s, _ = link_row(cx, r1, [("i-grid", "Overview"), ("i-compare", "Before/after"), ("i-qr", "Location labels")],
                    gap=26)
    o.append(s)
    o.append(t(cx, r2, "Pages beside the steps, not steps themselves", 12, INK2, "b w5"))
    return "".join(o)


def make():
    o = [rec_page(), toolbar()]
    # light scrim: the page stays readable below the drawer
    o.append(rect(0, 64, 1440, 836, INK, extra=' fill-opacity="0.22"'))
    o.append(drawer_floor())
    o.append(search_row())
    o.append(where_sentence())
    o.append(tape())
    for s in STEPS:
        o.append(step(*s))
    o.append(zone())
    body = "\n".join(o)
    title = "Smart Warehouse Planner — Features menu L4: Floor markings"
    desc = ("Features menu variant L4: a pale concrete drawer under half the screen high. One straight yellow "
            "floor tape with a thin ink edge runs across it; the seven steps are painted on the floor below it "
            "as big step numbers with name, state and counts: 1 Locations done, 2 Best locations done, "
            "3 Recommendations on a white plate with a You are here pin (round 1, 15 to apply), 4 Categories, "
            "5 Pick groups done, 6 Parts done, 7 Move list output. A dashed floor zone below holds the open plan, "
            "other plans, Saved plans, New Plan, New Plan from this import, Settings and the views Overview, "
            "Before/after and Location labels. The search field is the only way to actions.")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" width="1440" height="900" role="img" '
            f'aria-labelledby="t d"><title id="t">{title}</title><desc id="d">{desc}</desc>\n{DEFS}\n'
            f'<rect x="0" y="0" width="1440" height="900" fill="{GROUND}"/>\n{body}\n</svg>\n')


if __name__ == "__main__":
    out = os.path.join(HERE, "L4-floor-markings.svg")
    with open(out, "w") as f:
        f.write(make())
    print("wrote", out)
