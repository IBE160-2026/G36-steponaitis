"""L1. Quiet line: the features menu as a clean transit line diagram on white.

The essence of B (Floor route) without the floor: one thin ink line with seven stops in flow order,
left to right. Done stops are filled ink dots with a white check, the current stop is a larger
yellow disc with an ink ring and the "You are here" tag above it, open and output stops are hollow
rings with their number. Under each stop: the step name, the state in words, one or two count lines,
and the code small and muted. No boxes around steps. One sentence above the line says where you are.
Below the line, a quiet row: the open plan and its plan links on the left, the three views on the right.
Synthetic demo data only, matching mockups/features-menu.svg.

Run: python3 gen_l1_quiet_line.py  (writes L1-quiet-line.svg next to this file)
Toolbar, page behind and helpers copied from ../B-variants/gen_b2_light_floor.py; the defs are
l1_defs.svgfrag, a copy of ../B-variants/b2_light_floor_defs.svgfrag.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DEFS = open(os.path.join(HERE, "l1_defs.svgfrag")).read()

# ---------------------------------------------------------------- tokens (DESIGN.md)
INK, INK2, INK3 = "#1B1E22", "#4A5058", "#6B717A"
GROUND, SURF, BORDER, HAIR, BAND = "#EEEDE8", "#FFFFFF", "#D6D4CD", "#E6E4DE", "#E4E2DB"
TINT, INPUT_B = "#F3EFFD", "#8A9097"
SHELL_EDGE = "#121416"
FLOW_TRACK, FLOW_EDGE = "#16191C", "#3A4046"
ONDARK, ONDARK_NAV, MUTED_D = "#E3E6E9", "#D5D9DD", "#9AA1A8"
CLS = {"F": "#D85144", "M": "#F0B323", "S": "#417DDC", "D": "#8C939A"}
GLY = {"F": "g-fast", "M": "g-med", "S": "g-slow", "D": "g-dead"}
BRAND = "#F0B323"          # fixed brand yellow; here only inside an ink ring (never alone on white)
LB = "lb w7"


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


def keycap(x, y, label):
    w = max(22, tw(label, 12, "lb w7") + 14)
    o = (rect(x, y, w, 22, "#fff", 4, INPUT_B, 1) +
         f'<rect x="{x+1}" y="{y+19}" width="{w-2}" height="2" rx="1" fill="{INPUT_B}" fill-opacity="0.5"/>' +
         t(x + w / 2, y + 15.5, label, 12, INK, "lb w7", "middle"))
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
    o.append(t(202, 45, "Data as of 2026-09-30 · round 1", 11.5, "#4A5058", "b w5"))
    o.append(icon("i-chev-d", 376, 22, 16, "#4A5058"))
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
        o.append(chip(600, y + 18, frm, 112) + icon("i-arrow-r", 721, y + 22, 18, INK) + chip(752, y + 18, to, 112))
        o.append(rect(920, y + 18, 84, 36, "#fff", 6, INK, 1) + t(962, y + 41, "Apply", 14, INK, "b w7", "middle"))
        y += 78
    return "".join(o)


# ---------------------------------------------------------------- the quiet line drawer
DR_TOP, DR_BOT = 64, 448          # drawer bottom at 448 of 900 (half the screen)
PAD = 40                          # side gutter inside the drawer
LINE_Y = 226                      # the line
X_FIRST, X_LAST = 150, 1290       # first and last stop
COL_W = 176                       # text width under a stop
HOVER = "prt"                     # one stop shown in its hover state (subtle tint)
PLAN_TOP = LINE_Y + 146           # hairline above the quiet plan row

# key, code, name, state, state words, count lines
STOPS = [
    ("loc", "LOC", "Locations", "done", "Done", ["2,000 locations"]),
    ("bst", "BST", "Best locations", "done", "Done", ["174 best · 7 empty"]),
    ("rec", "REC", "Recommendations", "current", "Round 1", ["15 to apply"]),
    ("cat", "CAT", "Categories", "open", "Keyword rules and aisle categories", []),
    ("grp", "GRP", "Pick groups", "done", "Done", ["214 pick groups"]),
    ("prt", "PRT", "Parts", "done", "Done", ["1,545 parts", "142 fast-moving"]),
    ("mov", "MOV", "Move list", "output", "Output", []),
]


def stop_x(i):
    return X_FIRST + i * (X_LAST - X_FIRST) / (len(STOPS) - 1)


def search_row():
    o = []
    sx, sy, sw, sh = PAD, 80, 520, 44
    # paper focus ring: 2px white gap, then 2px ink ring (the cursor is in the field on open)
    o.append(rect(sx - 4, sy - 4, sw + 8, sh + 8, "none", 10, INK, 2))
    o.append(rect(sx, sy, sw, sh, "#fff", 6, INPUT_B, 1))
    o.append(icon("i-search", sx + 14, sy + 12, 20, INK))
    o.append(f'<path d="M{sx+44} {sy+12} V{sy+32}" stroke="{INK}" stroke-width="1.5"/>')
    o.append(t(sx + 50, sy + 27, "Search features, actions and plans", 14, INK3))
    _, kw = keys(0, 0, ["Ctrl", "K"])
    k, _ = keys(sx + sw - 12 - kw, sy + 11, ["Ctrl", "K"])
    o.append(k)
    # what search is for: actions live only there
    hx = sx + sw + 28
    o.append(t(hx, sy + 18, "Actions are found by search", 14, INK, "b w6"))
    o.append(t(hx, sy + 38, "Try “round 2”, “apply all”, “undo” or “reset”.", 13, INK2))
    # close: a plain text button with its key
    k, kw = keycap(1400 - 30, sy + 11, "Esc")
    o.append(k)
    cx = 1400 - 30 - 10
    o.append(t(cx, sy + 27, "Close", 14, INK, "b w6", "end"))
    o.append(icon("i-x", cx - tw("Close", 14, "b w6") - 22, sy + 13, 18, INK))
    return "".join(o)


def where_sentence():
    """One sentence that says where you are and what the line is for."""
    y = 164
    return (f'<text x="{PAD}" y="{y}" class="b w4" font-size="16" fill="{INK}">'
            f'You are at <tspan class="b w7">step 3 of 7, Recommendations</tspan>: round 1, 15 to apply. '
            f'<tspan fill="{INK2}">Pick a step to go there.</tspan></text>')


def stop_mark(cx, cy, state, n):
    if state == "done":
        return (f'<circle cx="{cx}" cy="{cy}" r="11" fill="{INK}"/>' +
                icon("i-check", cx - 7.5, cy - 7.5, 15, "#fff"))
    if state == "current":
        # the only yellow in the drawer: a disc inside a 2.5px ink ring, number in ink (9:1 on yellow)
        return (f'<circle cx="{cx}" cy="{cy}" r="17" fill="#fff"/>'
                f'<circle cx="{cx}" cy="{cy}" r="15" fill="{BRAND}" stroke="{INK}" stroke-width="2.5"/>' +
                t(cx, cy + 5.5, str(n), 16, INK, LB, "middle"))
    return (f'<circle cx="{cx}" cy="{cy}" r="11" fill="#fff" stroke="{INK}" stroke-width="2"/>' +
            t(cx, cy + 4.5, str(n), 13, INK, LB, "middle"))


def you_are_here(cx):
    label = "You are here"
    w = tw(label, 12.5, "b w7") + 18
    y = LINE_Y - 50
    return (rect(cx - w / 2, y, w, 24, "#fff", 6, INK, 1.5) +
            t(cx, y + 16.5, label, 12.5, INK, "b w7", "middle") +
            f'<path d="M{cx} {y + 24} V{LINE_Y - 17}" stroke="{INK}" stroke-width="1.5"/>')


def line():
    o = [f'<path d="M{X_FIRST} {LINE_Y} H{X_LAST}" stroke="{INK}" stroke-width="2"/>']
    for i, (key, code, name, state, words, counts) in enumerate(STOPS):
        cx = stop_x(i)
        cur = state == "current"
        if key == HOVER:
            # hover: the whole stop is one target; a quiet tint behind its label block, no frame
            o.insert(0, rect(cx - COL_W / 2 - 6, LINE_Y - 24, COL_W + 12, 160, TINT, 8))
        o.append(stop_mark(cx, LINE_Y, state, i + 1))
        if cur:
            o.append(you_are_here(cx))
        ny = LINE_Y + 46
        o.append(t(cx, ny, name, 16, INK, "b w7" if cur else "b w6", "middle"))
        sy = ny + 22
        for j, ln in enumerate(wrap(words, 13.5, COL_W, "b w5")):
            o.append(t(cx, sy + j * 18, ln, 13.5, INK if cur else INK2, "b w6" if cur else "b w5", "middle"))
        for j, ln in enumerate(counts):
            o.append(t(cx, sy + 20 + j * 18, ln, 13.5, INK, "b w6" if cur else "b w4", "middle"))
        # the code: small and muted, on one shared row (ink-muted is 4.9:1 on white; on the hover
        # tint it would be 4.4:1, so the hovered stop's code steps up to ink-secondary)
        o.append(t(cx, LINE_Y + 126, code, 12, INK2 if key == HOVER else INK3, "lb w6", "middle",
                   ' letter-spacing="1.2"'))
    return "".join(o)


def links(items, lead=0):
    """Text links as tspans in one text run, separated by a muted middle dot (the browser lays them out).
    lead: space before the first link (dx only works on a tspan that has characters)."""
    o = []
    for i, s in enumerate(items):
        if i:
            o.append(f'<tspan fill="{INK3}" dx="7">·</tspan>')
        o.append(f'<tspan dx="{7 if i else lead}" text-decoration="underline">{s}</tspan>')
    return "".join(o)


def plan_row():
    """The quiet row: the open plan and plan links on the left, the three views on the right."""
    top = PLAN_TOP
    o = [rect(PAD, top, 1440 - 2 * PAD, 1, HAIR)]
    y1, y2 = top + 31, top + 58
    # line 1: the open plan
    o.append(f'<text x="{PAD}" y="{y1}" class="b w5" font-size="14" fill="{INK2}">Plan:'
             f'<tspan dx="8" class="lb w7" font-size="17" fill="{INK}">Spring re-slot 2026</tspan>'
             f'<tspan dx="14" class="b w4" font-size="13.5">Data as of 2026-09-30 · round 1</tspan></text>')
    # line 2: switch to another plan, then the plan links after a wider gap
    o.append(f'<text x="{PAD}" y="{y2}" class="b w5" font-size="13.5" fill="{INK}">'
             f'<tspan fill="{INK2}">Switch to:</tspan>'
             + links(["Autumn count 2026", "Aisle G clean-up", "Winter trial, 3 aisles"], 8) +
             f'<tspan dx="22" fill="{BORDER}" class="b w4">|</tspan>'
             + links(["Saved plans", "New Plan", "New Plan from this import", "Settings"], 22) + '</text>')
    # right: the views, as text links
    o.append(f'<text x="{1440 - PAD}" y="{y1}" class="b w6" font-size="14" fill="{INK}" text-anchor="end">'
             f'<tspan class="b w5" fill="{INK2}">Views:</tspan>'
             + links(["Overview", "Before/after", "Location labels"], 8) + '</text>')
    return "".join(o)


def make():
    o = [rec_page(), toolbar()]
    # light scrim: the page stays readable below the drawer
    o.append(rect(0, 64, 1440, 836, INK, extra=' fill-opacity="0.28"'))
    o.append(f'<g filter="url(#pop)">{rect(0, DR_TOP, 1440, DR_BOT - DR_TOP, SURF)}</g>')
    o.append(rect(0, DR_BOT - 1, 1440, 1, BORDER))
    o.append(search_row())
    o.append(where_sentence())
    o.append(line())
    o.append(plan_row())
    body = "\n".join(o)
    title = "Smart Warehouse Planner — Features menu L1: Quiet line"
    desc = ("Features menu variant L1: a white drawer under the toolbar, drawn like a transit line diagram. "
            "Search field with focus and the hint that actions are found by search. One sentence says you are at "
            "step 3 of 7, Recommendations. One thin ink line carries seven stops in flow order: Locations and Best "
            "locations done (ink dots with a check), Recommendations as the larger yellow stop with an ink ring and "
            "the You are here tag (round 1, 15 to apply), Categories open, Pick groups and Parts done, Move list as "
            "the output. Under each stop: name, state in words, counts and the small code. A quiet row below holds "
            "the open plan Spring re-slot 2026, the other plans, Saved plans, New Plan, New Plan from this import, "
            "Settings, and the views Overview, Before/after and Location labels as text links.")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" width="1440" height="900" role="img" '
            f'aria-labelledby="t d"><title id="t">{title}</title><desc id="d">{desc}</desc>\n{DEFS}\n'
            f'<rect x="0" y="0" width="1440" height="900" fill="{GROUND}"/>\n{body}\n</svg>\n')


if __name__ == "__main__":
    out = os.path.join(HERE, "L1-quiet-line.svg")
    with open(out, "w") as f:
        f.write(make())
    print("wrote", out)
