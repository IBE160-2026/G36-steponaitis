"""B4. Compact band: variant of B "Floor route" that covers only the top of the page.

The graphite floor drops down from the toolbar as a band about 350px tall. Search sits in the top
row; the yellow floor tape runs once, straight from left to right, past seven compact station
plates (the flow bar unfolded onto the floor); the office and side zone collapse into one strip of
small plates under the route. The dimmed Recommendations page stays visible below the band.
Synthetic demo data only, matching mockups/features-menu.svg.

Run: python3 gen_b4_compact_band.py  (writes B4-compact-band.svg next to this file)
Started from a copy of ../gen_b_floor_route.py; defs copied to b4_compact_band_defs.svgfrag.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DEFS = open(os.path.join(HERE, "b4_compact_band_defs.svgfrag")).read()

# ---------------------------------------------------------------- tokens (DESIGN.md)
INK, INK2, INK3 = "#1B1E22", "#4A5058", "#6B717A"
GROUND, SURF, BORDER, HAIR, BAND = "#EEEDE8", "#FFFFFF", "#D6D4CD", "#E6E4DE", "#E4E2DB"
TINT, INPUT_B = "#F3EFFD", "#8A9097"
SHELL, SHELL_EDGE = "#262A2E", "#121416"
FLOW_TRACK, FLOW_EDGE = "#16191C", "#3A4046"
BEAM = "#1F2326"
SLOT_EMPTY = "#141719"
ONDARK, ONDARK2, ONDARK_NAV, MUTED_D = "#E3E6E9", "#C9CED3", "#D5D9DD", "#9AA1A8"
CLS = {"F": "#D85144", "M": "#F0B323", "S": "#417DDC", "D": "#8C939A"}
GLY = {"F": "g-fast", "M": "g-med", "S": "g-slow", "D": "g-dead"}
BRAND = "#F0B323"          # fixed brand yellow of the product mark; never follows a Key colour
FLOOR = BEAM               # the floor slab under the menu
LB = "lb w7"


# ---------------------------------------------------------------- helpers (copied from B)
def t(x, y, s, size, fill=INK, cls="b w4", anchor=None, extra=""):
    a = f' text-anchor="{anchor}"' if anchor else ""
    return f'<text x="{x:.1f}" y="{y:.1f}" class="{cls}" font-size="{size}" fill="{fill}"{a}{extra}>{s}</text>'


def tw(s, size, cls="b w4"):
    """Rough text width for layout checks."""
    if "lb" in cls:
        k = 0.47
    elif "w6" in cls or "w7" in cls:
        k = 0.57
    else:
        k = 0.53
    return len(s) * size * k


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
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}"{s}{extra}/>'


def icon(name, x, y, size=18, color=INK):
    return (f'<use href="#{name}" x="{x:.1f}" y="{y:.1f}" width="{size}" height="{size}" '
            f'stroke="{color}" color="{color}"/>')


def keycap(x, y, label, dark=False):
    w = max(22, tw(label, 12, "lb w7") + 14)
    fill, fg, edge = ("#2F3439", "#fff", "#5A6168") if dark else ("#fff", INK, INPUT_B)
    o = (rect(x, y, w, 22, fill, 4, edge, 1) +
         f'<rect x="{x+1}" y="{y+19}" width="{w-2}" height="2" rx="1" fill="{edge}" fill-opacity="0.5"/>' +
         t(x + w / 2, y + 15.5, label, 12, fg, "lb w7", "middle"))
    return o, w


def keys(x, y, labels, dark=False, gap=4):
    o, cx = "", x
    for lab in labels:
        s, w = keycap(cx, y, lab, dark)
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


# ---------------------------------------------------------------- app toolbar (7 flow steps, as in B)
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
    ("#9", "F", "7712408", "Timing belt kit - Opel Astra", "Fast-moving: 25 picks in the period (24 or more)", "D-06-02-03", "A-20-01-02"),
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


# ---------------------------------------------------------------- the compact band
BAND_TOP, BAND_BOT = 64, 414      # the band: 350px including the search row
SEARCH_BOT = 120                  # search row bottom; the floor starts here
TAPE_Y = 162                      # the one straight run of the route
TAPE_W = 8
GAP, PH = 12, 108                 # compact station plates
PW = (1392 - 6 * GAP) / 7
ROW_X0 = 24 + (1392 - (7 * PW + 6 * GAP)) / 2
PLATE_Y = TAPE_Y + 24             # plates hang just below the tape
STRIP_LABEL_Y = 322               # baseline of the strip's group labels
STRIP_Y, STRIP_H = 332, 66        # the strip of small plates

# key, code, name, state, count lines
STATIONS = [
    ("locations", "LOC", "Locations", "done", ["2,000 locations"]),
    ("best", "BST", "Best locations", "done", ["174 best · 7 empty"]),
    ("rec", "REC", "Recommendations", "current", ["Round 1 · 15 to apply"]),
    ("cat", "CAT", "Categories", "shared", ["Keyword rules and aisle categories"]),
    ("grp", "GRP", "Pick groups", "done", ["214 pick groups"]),
    ("prt", "PRT", "Parts", "done", ["1,545 parts", "142 fast-moving"]),
    ("mov", "MOV", "Move list", "output", []),
]
STATE_TEXT = {"done": "Done", "current": "You are here", "shared": None, "output": "Output"}


def plate_x(i):
    return ROW_X0 + i * (PW + GAP)


def marker_x(i):
    return plate_x(i) + 24


def band():
    o = [f'<g filter="url(#pop)">{rect(0, BAND_TOP, 1440, BAND_BOT - BAND_TOP, FLOOR)}</g>']
    o.append(rect(0, BAND_TOP, 1440, SEARCH_BOT - BAND_TOP, FLOW_TRACK))
    o.append(rect(0, SEARCH_BOT, 1440, 1, FLOW_EDGE))
    o.append(rect(0, BAND_BOT - 1, 1440, 1, SHELL_EDGE))
    return "".join(o)


def search_row():
    o = []
    sx, sy, sw, sh = 24, 74, 600, 36
    # focus ring on graphite: 2px dark inner, 2px white outer (cursor is in the field on open)
    o.append(rect(sx - 4, sy - 4, sw + 8, sh + 8, "none", 9, "#FFFFFF", 2))
    o.append(rect(sx - 2, sy - 2, sw + 4, sh + 4, "none", 8, "#141719", 2))
    o.append(rect(sx, sy, sw, sh, "#fff", 6, INPUT_B, 1))
    o.append(icon("i-search", sx + 12, sy + 9, 18, INK))
    o.append(f'<path d="M{sx+40} {sy+9} V{sy+27}" stroke="{INK}" stroke-width="1.5"/>')
    o.append(t(sx + 46, sy + 23, "Search features, actions and plans", 14, INK3))
    _, kw = keys(0, 0, ["Ctrl", "K"])
    k, _ = keys(sx + sw - 8 - kw, sy + 7, ["Ctrl", "K"])
    o.append(k)
    # what search is for: actions live only there
    o.append(t(652, 88, "Actions are found by search", 14, ONDARK, "b w6"))
    o.append(t(652, 107, "Try “round 2”, “apply all”, “undo” or “reset”.", 13, ONDARK2))
    k, kw = keycap(1286, 81, "Esc", dark=True)
    o.append(k)
    o.append(t(1286 + kw + 8, 97, "Close", 13, ONDARK2, "b w5"))
    o.append(rect(1380, 74, 36, 36, FLOW_TRACK, 6, FLOW_EDGE, 1))
    o.append(icon("i-x", 1389, 83, 18, ONDARK))
    return "".join(o)


def tape():
    """One straight run, left to right in flow order, ending in an arrow past MOV."""
    x0, x1 = 24, 1414
    o = [f'<path d="M{x0} {TAPE_Y} H{x1 - 14}" stroke="{BRAND}" stroke-width="{TAPE_W}" stroke-linecap="butt"/>']
    o.append(f'<path d="M{x1 - 16} {TAPE_Y - 10} L{x1 + 2} {TAPE_Y} L{x1 - 16} {TAPE_Y + 10}Z" fill="{BRAND}"/>')
    stops = [marker_x(i) for i in range(7)]
    # walking chevrons, kept clear of the markers and their state labels
    clear_until = []
    for i, s in enumerate(STATIONS):
        lab = STATE_TEXT[s[3]]
        right = marker_x(i) + 22 + (tw(lab, 12.5, "b w6") + 18 if lab else 0)
        clear_until.append((marker_x(i) - 26, right))
    for x in range(44, x1 - 30, 40):
        if all(not (a <= x <= b) for a, b in clear_until):
            o.append(f'<path d="M{x-3} {TAPE_Y-3} L{x+1} {TAPE_Y} L{x-3} {TAPE_Y+3}" fill="none" stroke="{BEAM}" '
                     f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')
    return "".join(o), stops


def marker(cx, cy, state, n):
    """Marker on the tape: done check, map pin (you are here), or a numbered ring."""
    if state == "done":
        return (f'<circle cx="{cx}" cy="{cy}" r="13" fill="{SLOT_EMPTY}"/>'
                f'<circle cx="{cx}" cy="{cy}" r="11" fill="{ONDARK_NAV}"/>' +
                icon("i-check", cx - 8, cy - 8, 16, INK))
    if state == "current":
        tip = cy + 3
        r = 13
        c = tip - 40 + r
        pin = (f"M{cx} {tip} C{cx-5} {tip-8} {cx-r} {c+11} {cx-r} {c} A{r} {r} 0 1 1 {cx+r} {c} "
               f"C{cx+r} {c+11} {cx+5} {tip-8} {cx} {tip}Z")
        return (f'<ellipse cx="{cx}" cy="{tip}" rx="8" ry="3" fill="{SLOT_EMPTY}"/>'
                f'<path d="{pin}" fill="#FFFFFF" stroke="{SLOT_EMPTY}" stroke-width="2"/>'
                f'<circle cx="{cx}" cy="{c}" r="9" fill="{INK}"/>' +
                t(cx, c + 4.5, str(n), 13, "#fff", LB, "middle"))
    return (f'<circle cx="{cx}" cy="{cy}" r="13" fill="{SLOT_EMPTY}"/>'
            f'<circle cx="{cx}" cy="{cy}" r="11" fill="{FLOOR}" stroke="{ONDARK2}" stroke-width="1.6"/>' +
            t(cx, cy + 4.5, str(n), 13, ONDARK, LB, "middle"))


def state_label(i, state):
    """The state word sits on the floor right of the marker, above the tape (like the flow bar)."""
    lab = STATE_TEXT[state]
    if not lab:
        return ""
    x = marker_x(i) + 20
    if state == "current":
        w = tw(lab, 12, "b w7") + 14
        return (rect(x, TAPE_Y - 30, w, 22, "#fff", 3, INK, 1.5) +
                t(x + w / 2, TAPE_Y - 14.5, lab, 12, INK, "b w7", "middle"))
    return t(x, TAPE_Y - 10, lab, 12.5, ONDARK2, "b w6")


def station(i, s):
    key, code, name, state, counts = s
    x, y = plate_x(i), PLATE_Y
    cur = state == "current"
    o = []
    if cur:   # the current bay is outlined in full on the floor
        o.append(rect(x - 5, y - 5, PW + 10, PH + 10, "none", 6, "#FFFFFF", 2))
    o.append(rect(x, y, PW, PH, TINT if cur else "#fff", 4))
    if cur:
        o.append(rect(x + 0.75, y + 0.75, PW - 1.5, PH - 1.5, "none", 3.5, INK, 1.5))
    o.append(t(x + 14, y + 36, code, 32, INK, LB))
    # step number, filled for the current step
    bx, by = x + PW - 22, y + 22
    if cur:
        o.append(f'<circle cx="{bx}" cy="{by}" r="11" fill="{INK}"/>' + t(bx, by + 4.5, str(i + 1), 13, "#fff", LB, "middle"))
    else:
        o.append(f'<circle cx="{bx}" cy="{by}" r="11" fill="none" stroke="{INK}" stroke-width="1.4"/>' +
                 t(bx, by + 4.5, str(i + 1), 13, INK, LB, "middle"))
    o.append(t(x + 14, y + 60, name, 14, INK, "b w6"))
    lines = []
    for c in counts:
        lines += wrap(c, 12.5, PW - 28, "b w5")
    for j, line in enumerate(lines[:2]):
        o.append(t(x + 14, y + 82 + j * 17, line, 13 if cur else 12.5, INK if cur else INK2, "b w7" if cur else "b w5"))
    o.append(marker(marker_x(i), TAPE_Y, state, i + 1))
    o.append(state_label(i, state))
    return "".join(o)


def group_label(x0, x1, label):
    w = tw(label, 12, "b w6") + 10
    return (t(x0, STRIP_LABEL_Y, label, 12, MUTED_D, "b w6") +
            f'<path d="M{x0 + w:.1f} {STRIP_LABEL_Y - 4} H{x1:.1f}" stroke="{FLOW_EDGE}" stroke-width="1"/>')


def small_plate(x, w, code, name, ic):
    y, h = STRIP_Y, STRIP_H
    o = [rect(x, y, w, h, "#fff", 4)]
    o.append(t(x + 12, y + 25, code, 22, INK, LB))
    o.append(icon(ic, x + w - 26, y + 9, 16, INK2))
    for j, line in enumerate(wrap(name, 12.5, w - 22, "b w5")[:2]):
        o.append(t(x + 12, y + 44 + j * 14.5, line, 12.5, INK, "b w6"))
    return "".join(o)


def strip():
    """Office and side zone, collapsed into one strip of small plates."""
    x0, x1 = 24, 1416
    gap, ggap = 10, 28
    plan_w, more_w = 236, 168
    sw =(x1 - x0 - plan_w - more_w - ggap - 8 * gap) / 7
    o = []
    x = x0
    plans_end = x0 + plan_w + more_w + 4 * sw + 6 * gap
    o.append(group_label(x0, plans_end, "Plans"))
    # the open plan, as the plan plate
    y, h = STRIP_Y, STRIP_H
    o.append(rect(x, y, plan_w, h, "#fff", 3) + rect(x + 4, y + 4, 5, h - 8, INK, 1))
    o.append(t(x + 18, y + 18, "Open plan", 11.5, INK2, "b w6"))
    o.append(t(x + 18, y + 39, "Spring re-slot 2026", 17, INK, LB))
    o.append(t(x + 18, y + 56, "Data as of 2026-09-30 · round 1", 11.5, INK2, "b w5"))
    x += plan_w + gap
    # the recent plans, reduced to one entry on the floor
    o.append(rect(x, y, more_w, h, FLOW_TRACK, 4, MUTED_D, 1.2))
    o.append(t(x + 14, y + 24, "3 more plans", 15, ONDARK, "b w6"))
    o.append(icon("i-chev-r", x + more_w - 28, y + 13, 18, ONDARK))
    o.append(t(x + 14, y + 43, "Autumn count 2026,", 12, ONDARK2, "b w5"))
    o.append(t(x + 14, y + 58, "Aisle G clean-up …", 12, ONDARK2, "b w5"))
    x += more_w + gap
    for code, name, ic in (("SAV", "Saved plans", "i-stack"), ("NEW", "New Plan", "i-plus"),
                           ("NEW", "New Plan from this import", "i-upload"), ("SET", "Settings", "i-sliders")):
        o.append(small_plate(x, sw, code, name, ic))
        x += sw + gap
    x += ggap - gap
    o.append(group_label(x, x1, "Plan views"))
    for code, name, ic in (("OVR", "Overview", "i-grid"), ("B/A", "Before/after", "i-compare"),
                           ("LBL", "Location labels", "i-qr")):
        o.append(small_plate(x, sw, code, name, ic))
        x += sw + gap
    return "".join(o)


def make():
    o = [rec_page(), toolbar()]
    o.append(rect(0, 64, 1440, 836, INK, extra=' fill-opacity="0.45"'))
    o.append(band())
    o.append(search_row())
    tp, _ = tape()
    o.append(tp)
    for i, s in enumerate(STATIONS):
        o.append(station(i, s))
    o.append(strip())
    body = "\n".join(o)
    title = "Smart Warehouse Planner — Features menu B4: Compact band"
    desc = ("Features menu variant B4: the floor-route launcher as a compact graphite band, about 350px tall, under "
            "the toolbar. Search at the top; one straight yellow floor tape runs left to right past seven compact "
            "station plates: LOC and BST done, a You are here pin at REC (round 1, 15 to apply), CAT, GRP and PRT "
            "done, and MOV as the output. A strip below holds the open plan, 3 more plans, SAV, NEW, SET and the "
            "plan views OVR, B/A and LBL. The dimmed Recommendations page stays visible below the band.")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" width="1440" height="900" role="img" '
            f'aria-labelledby="t d"><title id="t">{title}</title><desc id="d">{desc}</desc>\n{DEFS}\n'
            f'<rect x="0" y="0" width="1440" height="900" fill="{GROUND}"/>\n{body}\n</svg>\n')


if __name__ == "__main__":
    out = os.path.join(HERE, "B4-compact-band.svg")
    with open(out, "w") as f:
        f.write(make())
    print("wrote", out)
