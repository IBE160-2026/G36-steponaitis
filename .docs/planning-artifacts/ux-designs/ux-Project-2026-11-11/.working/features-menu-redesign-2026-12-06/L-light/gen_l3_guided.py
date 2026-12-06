"""L3. Guided: the features menu as a friendly guide, light and minimal.

A white drawer under the toolbar opens with one plain sentence in large type that says where you are
("You are on step 3 of 7: Recommendations. 15 moves are ready to apply.") and one primary button,
"Continue with Recommendations", which opens the step (navigation, not an action). Under it the seven
flow steps are a horizontal checklist on one thin line, kept from B (Floor route): the line is a slim
strip of the brand tape (yellow core between ink edges, because yellow alone is 1.6:1 on white). Big
round markers say the state at a glance (ink disc with a check = done, ink ring with the number = not
yet, the current step larger on a selected-tint column with the "You are here" tag); the name sits
beneath with its code small and muted, then the state word and counts in small muted text. A short
"Also" area holds the plan, the other plans, Saved plans / New Plan / New Plan from this import /
Settings and the three views as plain links with small icons. The search field sits top-right, small,
with the hint that actions are found there. The drawer stops at half the screen; the page below is
lightly dimmed. Synthetic demo data only, matching mockups/features-menu.svg.

Run: python3 gen_l3_guided.py  (writes L3-guided.svg next to this file)
Toolbar, page-behind and helpers copied from ../B-variants/gen_b2_light_floor.py; the defs are
../B-variants/b2_light_floor_defs.svgfrag without its two floor patterns, copied as l3_defs.svgfrag.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DEFS = open(os.path.join(HERE, "l3_defs.svgfrag")).read()

# ---------------------------------------------------------------- tokens (DESIGN.md)
INK, INK2, INK3 = "#1B1E22", "#4A5058", "#6B717A"
GROUND, SURF, BORDER, HAIR, BAND = "#EEEDE8", "#FFFFFF", "#D6D4CD", "#E6E4DE", "#E4E2DB"
TINT, INPUT_B = "#F3EFFD", "#8A9097"
SHELL_EDGE = "#121416"
FLOW_TRACK, FLOW_EDGE = "#16191C", "#3A4046"
ONDARK, ONDARK_NAV, MUTED_D = "#E3E6E9", "#D5D9DD", "#9AA1A8"
CLS = {"F": "#D85144", "M": "#F0B323", "S": "#417DDC", "D": "#8C939A"}
GLY = {"F": "g-fast", "M": "g-med", "S": "g-slow", "D": "g-dead"}
BRAND = "#F0B323"          # fixed brand yellow; here only as the thin tape core between ink edges
LB = "lb w7"


# ---------------------------------------------------------------- helpers
def t(x, y, s, size, fill=INK, cls="b w4", anchor=None, extra=""):
    a = f' text-anchor="{anchor}"' if anchor else ""
    return f'<text x="{x}" y="{y}" class="{cls}" font-size="{size}" fill="{fill}"{a}{extra}>{s}</text>'


def tw(s, size, cls="b w4"):
    """Rough text width for layout checks."""
    if "lb" in cls:
        k = 0.47
    elif "w6" in cls or "w7" in cls:
        k = 0.54
    else:
        k = 0.51
    return len(s) * size * k


def rect(x, y, w, h, fill, rx=0, stroke=None, sw=1, extra=""):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"{s}{extra}/>'


def icon(name, x, y, size=18, color=INK):
    return f'<use href="#{name}" x="{x}" y="{y}" width="{size}" height="{size}" stroke="{color}" color="{color}"/>'


def keycap(x, y, label):
    w = max(20, tw(label, 11.5, "lb w7") + 12)
    o = (rect(x, y, w, 20, "#fff", 4, INPUT_B, 1) +
         f'<rect x="{x+1}" y="{y+17}" width="{w-2}" height="2" rx="1" fill="{INPUT_B}" fill-opacity="0.5"/>' +
         t(x + w / 2, y + 14, label, 11.5, INK, "lb w7", "middle"))
    return o, w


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


# ---------------------------------------------------------------- the guided drawer
DR_TOP, DR_BOT = 64, 512          # drawer: 448px, just under half of the 900px screen
LEFT, RIGHT = 48, 1392            # content edges
LINE_Y = 290                      # the checklist line
COL_W = (RIGHT - LEFT) / 7
CX = [LEFT + COL_W / 2 + i * COL_W for i in range(7)]

# code, name, state, state line, detail lines
STEPS = [
    ("LOC", "Locations", "done", "Done", ["2,000 locations"]),
    ("BST", "Best locations", "done", "Done", ["174 best · 7 empty"]),
    ("REC", "Recommendations", "current", "Round 1 · 15 to apply", []),
    ("CAT", "Categories", "todo", None, ["Keyword rules and", "aisle categories"]),
    ("GRP", "Pick groups", "done", "Done", ["214 pick groups"]),
    ("PRT", "Parts", "done", "Done", ["1,545 parts", "142 fast-moving"]),
    ("MOV", "Move list", "todo", "Output", []),
]


def headline():
    """One plain sentence that says where you are, and the one next thing to do."""
    o = [t(LEFT, 112, 'You are on step 3 of 7: <tspan class="b w7">Recommendations.</tspan>', 28, INK, "b w5")]
    o.append(t(LEFT, 143, '<tspan class="b w6" fill="#1B1E22">15 moves</tspan> are ready to apply.', 19, INK2, "b w4"))
    # primary button: opens the step (navigation)
    label = "Continue with Recommendations"
    bw = 18 + tw(label, 14, "b w6") + 10 + 18 + 16
    by, bh = 162, 40
    o.append(rect(LEFT, by, bw, bh, INK, 6))
    o.append(t(LEFT + 18, by + 25, label, 14, "#fff", "b w6"))
    o.append(icon("i-arrow-r", LEFT + bw - 16 - 18, by + 11, 18, "#fff"))
    o.append(t(LEFT + bw + 18, by + 25, "or pick any step below", 13, INK2, "b w4"))
    return "".join(o)


def search():
    """Small search, top right, focused on open; actions live only here."""
    sx, sy, sw, sh = 1000, 84, 340, 36
    o = [rect(sx - 4, sy - 4, sw + 8, sh + 8, "none", 9, INK, 2),
         rect(sx - 2, sy - 2, sw + 4, sh + 4, "none", 8, "#FFFFFF", 2),
         rect(sx, sy, sw, sh, "#fff", 6, INPUT_B, 1)]
    o.append(icon("i-search", sx + 11, sy + 9, 18, INK))
    o.append(f'<path d="M{sx+37} {sy+9} V{sy+27}" stroke="{INK}" stroke-width="1.5"/>')
    o.append(t(sx + 42, sy + 23, "Search steps, plans and actions", 13, INK3))
    k1, w1 = keycap(0, 0, "Ctrl")
    k2, w2 = keycap(0, 0, "K")
    kx = sx + sw - 10 - w1 - 4 - w2
    o.append(keycap(kx, sy + 8, "Ctrl")[0] + keycap(kx + w1 + 4, sy + 8, "K")[0])
    # close
    o.append(rect(1356, 84, 36, 36, "#fff", 6, BORDER, 1))
    o.append(icon("i-x", 1365, 93, 18, INK))
    # the hint
    o.append(t(sx, 148, "Looking for an action? Search for it.", 13, INK, "b w6"))
    o.append(t(sx, 167, "Try “round 2”, “apply all”, “undo” or “reset”.", 12.5, INK2))
    return "".join(o)


def marker(cx, cy, state, n):
    if state == "done":
        return (f'<circle cx="{cx}" cy="{cy}" r="18" fill="{INK}" stroke="#fff" stroke-width="3"/>' +
                icon("i-check", cx - 11, cy - 11, 22, "#fff"))
    if state == "current":
        return (f'<circle cx="{cx}" cy="{cy}" r="23" fill="#fff" stroke="{INK}" stroke-width="3"/>' +
                t(cx, cy + 7, str(n), 20, INK, LB, "middle"))
    return (f'<circle cx="{cx}" cy="{cy}" r="18" fill="#fff" stroke="{INK}" stroke-width="2"/>' +
            t(cx, cy + 6, str(n), 17, INK, LB, "middle"))


def checklist():
    o = []
    # the current step's column: selected tint with an ink frame, and the You are here tag
    ci = 2
    cw = COL_W - 16
    cx0 = CX[ci] - cw / 2
    o.append(rect(cx0, 222, cw, 162, TINT, 8, INK, 1.5))
    tag = "You are here"
    tgw = 14 + 4 + tw(tag, 12, "b w7") + 20
    tx = CX[ci] - tgw / 2
    o.append(rect(tx, 233, tgw, 24, "#fff", 3, INK, 1.5))
    o.append(icon("i-pin", tx + 9, 238, 14, INK))
    o.append(t(tx + 27, 249.5, tag, 12, INK, "b w7"))
    # the line: a slim strip of brand tape, yellow between 1px ink edges
    x0, x1 = CX[0], CX[-1]
    o.append(rect(x0, LINE_Y - 3, x1 - x0, 6, INK))
    o.append(rect(x0, LINE_Y - 2, x1 - x0, 4, BRAND))
    for i, (code, name, state, line, details) in enumerate(STEPS):
        cx = CX[i]
        cur = state == "current"
        o.append(marker(cx, LINE_Y, state, i + 1))
        # name, with the code small and muted after it
        o.append(f'<text x="{cx}" y="342" text-anchor="middle" class="b w6" font-size="15" fill="{INK}">{name}'
                 f'<tspan class="lb w6" font-size="12" fill="{INK2 if cur else INK3}" dx="6" letter-spacing="0.6">{code}</tspan></text>')
        y = 362
        if line:
            o.append(t(cx, y, line, 12.5, INK if cur else INK2, "b w7" if cur else "b w6", "middle"))
            y += 18
        for d in details:
            o.append(t(cx, y, d, 12.5, INK2, "b w4", "middle"))
            y += 18
    return "".join(o)


# link widths measured in Chromium (Figtree 600, 13.5px), so the gaps between links are even
MEASURED = {"Autumn count 2026": 125.4, "Aisle G clean-up": 100.3, "Winter trial, 3 aisles": 120.8,
            "Saved plans": 73.2, "New Plan": 57.8, "New Plan from this import": 160.9, "Settings": 51.6,
            "Overview": 58.9, "Before/after": 76.3, "Location labels": 92.0}
LINK_GAP = 28


def link(x, y, label, ic=None, size=13.5):
    """A plain text link, optionally with a small outline icon before it; returns (svg, end x)."""
    o = ""
    if ic:
        o += icon(ic, x, y - 13, 16, INK2)
        x += 22
    o += t(x, y, label, size, INK, "b w6", extra=' text-decoration="underline"')
    return o, x + MEASURED.get(label, tw(label, size, "b w6"))


def also():
    """Plan and views, as two quiet lines of links under a hairline."""
    o = [rect(LEFT, 422, RIGHT - LEFT, 1, HAIR)]
    l1, l2 = 456, 486
    c2 = 768                     # second group starts here on both lines
    lab = lambda x, y, s: t(x, y, s, 11.5, INK3, "b w6")
    # line 1: your plan, and the plans you can switch to
    o.append(lab(LEFT, l1, "Your plan"))
    o.append(t(140, l1, "Spring re-slot 2026", 16, INK, LB))
    o.append(t(140 + 125.1 + 12, l1, "Data as of 2026-09-30 · round 1", 12, INK2, "b w5"))
    o.append(lab(c2, l1, "Switch to"))
    x = c2 + 72
    for name in ("Autumn count 2026", "Aisle G clean-up", "Winter trial, 3 aisles"):
        s, x = link(x, l1, name)
        o.append(s)
        x += LINK_GAP
    # line 2: plan pages, then the views
    o.append(lab(LEFT, l2, "Plans"))
    x = 140
    for name, ic in (("Saved plans", "i-stack"), ("New Plan", "i-plus"),
                     ("New Plan from this import", "i-upload"), ("Settings", "i-sliders")):
        s, x = link(x, l2, name, ic)
        o.append(s)
        x += LINK_GAP
    o.append(lab(c2, l2, "Views"))
    x = c2 + 72
    for name, ic in (("Overview", "i-eye"), ("Before/after", "i-compare"), ("Location labels", "i-qr")):
        s, x = link(x, l2, name, ic)
        o.append(s)
        x += LINK_GAP
    return "".join(o)


def make():
    o = [rec_page(), toolbar()]
    # light scrim over the page; the drawer covers the top half
    o.append(rect(0, 64, 1440, 836, INK, extra=' fill-opacity="0.28"'))
    o.append(f'<g filter="url(#pop)">{rect(0, DR_TOP, 1440, DR_BOT - DR_TOP, SURF)}</g>')
    o.append(rect(0, DR_BOT - 1, 1440, 1, BORDER))
    o.append(headline())
    o.append(search())
    o.append(checklist())
    o.append(also())
    body = "\n".join(o)
    title = "Smart Warehouse Planner — Features menu L3: Guided"
    desc = ("Features menu variant L3, Guided: a white drawer under the toolbar that covers half the screen. It opens "
            "with one plain sentence, You are on step 3 of 7: Recommendations. 15 moves are ready to apply, and one "
            "primary button, Continue with Recommendations. Below, the seven flow steps as a horizontal checklist on a "
            "thin yellow-and-ink line: Locations, Best locations, Pick groups and Parts done with ink check markers, "
            "Recommendations highlighted with You are here, Categories and Move list as numbered rings. Under a "
            "hairline, the open plan with the plans to switch to, Saved plans, New Plan, New Plan from this import, "
            "Settings and the views Overview, Before/after and Location labels as links. A small focused search field "
            "at the top right is where actions are found.")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" width="1440" height="900" role="img" '
            f'aria-labelledby="t d"><title id="t">{title}</title><desc id="d">{desc}</desc>\n{DEFS}\n'
            f'<rect x="0" y="0" width="1440" height="900" fill="{GROUND}"/>\n{body}\n</svg>\n')


if __name__ == "__main__":
    out = os.path.join(HERE, "L3-guided.svg")
    with open(out, "w") as f:
        f.write(make())
    print("wrote", out)
