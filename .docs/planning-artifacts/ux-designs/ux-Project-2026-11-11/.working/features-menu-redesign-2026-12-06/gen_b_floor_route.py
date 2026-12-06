"""B. Floor route: the features menu drawn as the warehouse floor seen from above.

The seven flow steps are stations along a painted pick route (yellow floor tape); the plans sit
in an office the route starts from, OVR, B/A and LBL in a side zone, and the route ends at a
dispatch zone after the move list. Synthetic demo data only, matching mockups/features-menu.svg.

Run: python3 gen_b_floor_route.py  (writes B-floor-route.svg next to this file)
Helpers are copied from ../alternatives-2026-11-14/features-menu/fm_common.py and
../landing-redesign/gen_landing.py; the defs are a copy of ../landing-redesign/defs.svgfrag.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DEFS = open(os.path.join(HERE, "b_floor_route_defs.svgfrag")).read()

# ---------------------------------------------------------------- tokens (DESIGN.md)
INK, INK2, INK3 = "#1B1E22", "#4A5058", "#6B717A"
GROUND, SURF, BORDER, HAIR, BAND = "#EEEDE8", "#FFFFFF", "#D6D4CD", "#E6E4DE", "#E4E2DB"
TINT, INPUT_B = "#F3EFFD", "#8A9097"
SHELL, SHELL_EDGE = "#262A2E", "#121416"
FLOW_TRACK, FLOW_EDGE = "#16191C", "#3A4046"
WALL, WALL_SLAT, WALL_EDGE, BEAM, UPRIGHT = "#30353A", "#3A4046", "#1A1D20", "#1F2326", "#454B52"
SLOT_EMPTY, SLOT_LINE = "#141719", "#2C3136"
ONDARK, ONDARK2, ONDARK_NAV, MUTED_D = "#E3E6E9", "#C9CED3", "#D5D9DD", "#9AA1A8"
CLS = {"F": "#D85144", "M": "#F0B323", "S": "#417DDC", "D": "#8C939A"}
GLY = {"F": "g-fast", "M": "g-med", "S": "g-slow", "D": "g-dead"}
ACCENT = "#9466F0"
BRAND = "#F0B323"          # fixed brand yellow of the product mark; never follows a Key colour
FLOOR = BEAM               # the floor slab under the menu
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
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"{s}{extra}/>'


def icon(name, x, y, size=18, color=INK):
    return f'<use href="#{name}" x="{x}" y="{y}" width="{size}" height="{size}" stroke="{color}" color="{color}"/>'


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
    # flow bar: seven steps spread over the track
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


# ---------------------------------------------------------------- the floor route menu
OV_TOP, OV_BOT = 64, 812          # overlay (menu) top and bottom
HEAD_BOT = 140                    # search band bottom; the floor starts here
COLS_X = [312 + i * 262 for i in range(4)]   # bay columns on the floor
PW, PH = 238, 150                 # station plate (launcher-plate 238 wide)
TAPE1, TAPE2 = 186, 606           # the two straight runs of the route
ROW1_Y = TAPE1 + 26               # plates hang below run 1
ROW2_Y = TAPE2 - 26 - PH          # plates stand above run 2
TURN_X = 1386                     # the run turns down at the far wall
TAPE_W = 8

# key, code, name, state, count lines, icon, (row, col)
STATIONS = [
    ("locations", "LOC", "Locations", "done", ["2,000 locations"], "i-wall", (0, 0)),
    ("best", "BST", "Best locations", "done", ["174 best · 7 empty"], "i-ribbon", (0, 1)),
    ("rec", "REC", "Recommendations", "current", ["Round 1 · 15 to apply"], "i-lift", (0, 2)),
    ("cat", "CAT", "Categories", "shared", [], "i-tag", (0, 3)),
    ("grp", "GRP", "Pick groups", "done", ["214 pick groups"], "i-link", (1, 3)),
    ("prt", "PRT", "Parts", "done", ["1,545 parts", "142 fast-moving"], "i-box", (1, 2)),
    ("mov", "MOV", "Move list", "output", [], "i-print", (1, 1)),
]
STATE_TEXT = {"done": "Done", "current": "You are here", "shared": "Keyword rules and aisle categories",
              "output": "Output"}


def floor():
    """Floor slab with expansion joints, under the whole menu."""
    o = [rect(0, OV_TOP, 1440, OV_BOT - OV_TOP, FLOOR)]
    # search band: a slightly darker strip, like the loading apron in front of the office
    o.append(rect(0, OV_TOP, 1440, HEAD_BOT - OV_TOP, FLOW_TRACK))
    o.append(rect(0, HEAD_BOT, 1440, 1, FLOW_EDGE))
    # slab joints every 128px
    for x in range(128, 1440, 128):
        o.append(f'<path d="M{x} {HEAD_BOT+1} V{OV_BOT}" stroke="{SLOT_LINE}" stroke-width="1"/>')
    for y in range(HEAD_BOT + 128, OV_BOT, 128):
        o.append(f'<path d="M0 {y} H1440" stroke="{SLOT_LINE}" stroke-width="1"/>')
    o.append(rect(0, OV_BOT - 1, 1440, 1, SHELL_EDGE))
    return "".join(o)


def search_band():
    o = []
    sx, sy, sw, sh = 24, 80, 640, 44
    # focus ring on graphite: 2px dark inner, 2px white outer (cursor is in the field on open)
    o.append(rect(sx - 4, sy - 4, sw + 8, sh + 8, "none", 9, "#FFFFFF", 2))
    o.append(rect(sx - 2, sy - 2, sw + 4, sh + 4, "none", 8, "#141719", 2))
    o.append(rect(sx, sy, sw, sh, "#fff", 6, INPUT_B, 1))
    o.append(icon("i-search", sx + 14, sy + 12, 20, INK))
    o.append(f'<path d="M{sx+44} {sy+12} V{sy+32}" stroke="{INK}" stroke-width="1.5"/>')
    o.append(t(sx + 50, sy + 27, "Search features, actions and plans", 14, INK3))
    k, kw = keys(0, 0, ["Ctrl", "K"])
    k, _ = keys(sx + sw - 12 - kw, sy + 11, ["Ctrl", "K"])
    o.append(k)
    # what search is for: actions live only there
    o.append(t(688, 99, "Actions are found by search", 14, ONDARK, "b w6"))
    o.append(t(688, 119, "Try “round 2”, “apply all”, “undo” or “reset”.", 13, ONDARK2))
    # close
    k, kw = keycap(0, 0, "Esc", dark=True)
    k, kw = keycap(1300 - 14, 91, "Esc", dark=True)
    o.append(k)
    o.append(t(1300 + kw - 6, 107, "Close", 13, ONDARK2, "b w5"))
    o.append(rect(1372, 84, 36, 36, FLOW_TRACK, 6, FLOW_EDGE, 1))
    o.append(icon("i-x", 1381, 93, 18, ONDARK))
    return "".join(o)


def office():
    """The office the route starts from: open plan, recent plans, SAV/NEW/SET."""
    x0, y0, x1, y1 = 24, 156, 284, 796
    door0, door1 = TAPE1 - 22, TAPE1 + 22
    wall = MUTED_D
    o = [rect(x0, y0, x1 - x0, y1 - y0, "#23272B")]
    # walls (floor-plan lines) with a door gap in the right wall where the route leaves
    o.append(f'<path d="M{x1} {door0} V{y0} H{x0} V{y1} H{x1} V{door1}" fill="none" stroke="{wall}" '
             f'stroke-width="3" stroke-linejoin="miter"/>')
    # door leaf and swing, opening into the room
    o.append(f'<path d="M{x1} {door1} H{x1-40}" stroke="{wall}" stroke-width="2"/>')
    o.append(f'<path d="M{x1-40} {door1} A40 40 0 0 1 {x1} {door1-40}" fill="none" stroke="{wall}" '
             f'stroke-width="1.2" stroke-dasharray="3 3"/>')
    ix = x0 + 16
    iw = x1 - x0 - 32
    o.append(t(ix, y0 + 30, "Office", 20, ONDARK, LB))
    o.append(t(ix, y0 + 50, "Plans and settings", 12.5, ONDARK2, "b w5"))
    # the open plan, as the plan plate
    py = y0 + 82
    o.append(t(ix, py, "Open plan", 12, MUTED_D, "b w6"))
    o.append(rect(ix, py + 8, iw, 48, "#fff", 3) + rect(ix, py + 8, 6, 48, INK))
    o.append(t(ix + 16, py + 28, "Spring re-slot 2026", 16, INK, LB))
    o.append(t(ix + 16, py + 46, "Data as of 2026-09-30 · round 1", 11.5, INK2, "b w5"))
    # recent saved plans (links on graphite)
    ry = py + 86
    o.append(t(ix, ry, "Recent plans", 12, MUTED_D, "b w6"))
    for i, name in enumerate(("Autumn count 2026", "Aisle G clean-up", "Winter trial, 3 aisles")):
        yy = ry + 26 + i * 28
        o.append(t(ix, yy, name, 13.5, ONDARK, "b w6", extra=' text-decoration="underline"'))
    # SAV, NEW, NEW, SET as desks
    entries = [("SAV", "Saved plans", "Every saved plan, most recently edited first"),
               ("NEW", "New Plan", "Start a plan from the three export files"),
               ("NEW", "New Plan from this import", "A new plan on this plan's import"),
               ("SET", "Settings", "This plan's analysis settings")]
    cy = ry + 120
    for code, name, desc in entries:
        lines = wrap(desc, 12, iw - 24)
        h = 48 + 16 * len(lines)
        o.append(rect(ix, cy, iw, h, "#fff", 4))
        cw = tw(code, 13.5, LB) + 12
        o.append(rect(ix + 12, cy + 12, cw, 20, "none", 2, INK, 1.2))
        o.append(t(ix + 12 + cw / 2, cy + 26.5, code, 13.5, INK, LB, "middle"))
        o.append(t(ix + 20 + cw, cy + 27, name, 14, INK, "b w6"))
        for j, line in enumerate(lines):
            o.append(t(ix + 12, cy + 52 + j * 16, line, 12, INK2))
        cy += h + 10
    return "".join(o), cy


def disc_x(col):
    return COLS_X[col] + 34


def tape():
    """The painted route: from the office door, along run 1, down the far wall, back along run 2."""
    r = 28
    end_x = COLS_X[0] + 60
    d = (f"M284 {TAPE1} H{TURN_X - r} A{r} {r} 0 0 1 {TURN_X} {TAPE1 + r} "
         f"V{TAPE2 - r} A{r} {r} 0 0 1 {TURN_X - r} {TAPE2} H{end_x}")
    o = [f'<path d="{d}" fill="none" stroke="{BRAND}" stroke-width="{TAPE_W}" stroke-linejoin="round"/>']
    # arrowhead painted at the end, into the dispatch zone
    o.append(f'<path d="M{end_x} {TAPE2 - 11} L{end_x - 18} {TAPE2} L{end_x} {TAPE2 + 11}Z" fill="{BRAND}"/>')
    # walking-direction chevrons painted on the tape, kept clear of the station markers
    stops1 = [disc_x(c) for c in range(4)]
    stops2 = [disc_x(c) for c in (3, 2, 1)]

    def clear(x, stops):
        return all(abs(x - s) > 34 for s in stops)
    for x in range(330, TURN_X - r - 10, 44):
        if clear(x, stops1):
            o.append(f'<path d="M{x-3} {TAPE1-3} L{x+1} {TAPE1} L{x-3} {TAPE1+3}" fill="none" stroke="{BEAM}" '
                     f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')
    for y in range(TAPE1 + r + 30, TAPE2 - r - 10, 44):
        o.append(f'<path d="M{TURN_X-3} {y-3} L{TURN_X} {y+1} L{TURN_X+3} {y-3}" fill="none" stroke="{BEAM}" '
                 f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')
    for x in range(TURN_X - r - 20, end_x + 20, -44):
        if clear(x, stops2):
            o.append(f'<path d="M{x+3} {TAPE2-3} L{x-1} {TAPE2} L{x+3} {TAPE2+3}" fill="none" stroke="{BEAM}" '
                     f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')
    # "Start" stencil at the door
    o.append(t(296, TAPE1 - 14, "Start", 12, ONDARK2, "b w6"))
    return "".join(o)


def bay_marks(x, y, w, h, current=False):
    """Floor-marking corners around a bay; the current bay is outlined in full."""
    if current:
        return rect(x, y, w, h, "none", 2, "#FFFFFF", 2)
    L = 16
    c = MUTED_D
    p = (f"M{x} {y+L} V{y} H{x+L} M{x+w-L} {y} H{x+w} V{y+L} "
         f"M{x+w} {y+h-L} V{y+h} H{x+w-L} M{x+L} {y+h} H{x} V{y+h-L}")
    return f'<path d="{p}" fill="none" stroke="{c}" stroke-width="2"/>'


def marker(cx, cy, state, n):
    """The station marker on the tape: done check, map pin (you are here), or a numbered ring."""
    if state == "done":
        return (f'<circle cx="{cx}" cy="{cy}" r="14" fill="{SLOT_EMPTY}"/>'
                f'<circle cx="{cx}" cy="{cy}" r="12" fill="{ONDARK_NAV}"/>' +
                icon("i-check", cx - 9, cy - 9, 18, INK))
    if state == "current":
        tip = cy + 4
        top = tip - 46
        r = 15
        c = top + r
        pin = (f"M{cx} {tip} C{cx-5} {tip-9} {cx-r} {c+12} {cx-r} {c} A{r} {r} 0 1 1 {cx+r} {c} "
               f"C{cx+r} {c+12} {cx+5} {tip-9} {cx} {tip}Z")
        return (f'<ellipse cx="{cx}" cy="{tip}" rx="9" ry="3.5" fill="{SLOT_EMPTY}"/>'
                f'<path d="{pin}" fill="#FFFFFF" stroke="{SLOT_EMPTY}" stroke-width="2"/>'
                f'<circle cx="{cx}" cy="{c}" r="10" fill="{INK}"/>' +
                t(cx, c + 5, str(n), 14, "#fff", LB, "middle"))
    return (f'<circle cx="{cx}" cy="{cy}" r="14" fill="{SLOT_EMPTY}"/>'
            f'<circle cx="{cx}" cy="{cy}" r="12" fill="{FLOOR}" stroke="{ONDARK2}" stroke-width="1.6"/>' +
            t(cx, cy + 5, str(n), 14, ONDARK, LB, "middle"))


def station(i, s):
    key, code, name, state, counts, ic, (row, col) = s
    x = COLS_X[col]
    y = ROW1_Y if row == 0 else ROW2_Y
    cur = state == "current"
    o = [bay_marks(x - 8, y - 8, PW + 16, PH + 16, cur)]
    # the shelf-label plate
    o.append(rect(x, y, PW, PH, TINT if cur else "#fff", 4))
    if cur:
        o.append(rect(x + 0.75, y + 0.75, PW - 1.5, PH - 1.5, "none", 3.5, INK, 1.5))
    o.append(t(x + 16, y + 46, code, 36, INK, LB))
    # step badge: ring with the step number, filled for the current step
    bx, by = x + PW - 30, y + 28
    if cur:
        o.append(f'<circle cx="{bx}" cy="{by}" r="13" fill="{INK}"/>' + t(bx, by + 5, str(i + 1), 14, "#fff", LB, "middle"))
    else:
        o.append(f'<circle cx="{bx}" cy="{by}" r="13" fill="none" stroke="{INK}" stroke-width="1.5"/>' +
                 t(bx, by + 5, str(i + 1), 14, INK, LB, "middle"))
    o.append(icon(ic, bx - 44, by - 9, 18, INK2))
    o.append(t(x + 16, y + 74, name, 15, INK, "b w6"))
    sy = y + 98
    if cur:
        w = tw(STATE_TEXT[state], 12, "b w7") + 14
        o.append(rect(x + 16, sy - 15, w, 22, "#fff", 3, INK, 1.5))
        o.append(t(x + 16 + w / 2, sy + 1, STATE_TEXT[state], 12, INK, "b w7", "middle"))
    elif state == "done":
        o.append(icon("i-check", x + 14, sy - 13, 16, INK2) + t(x + 34, sy, "Done", 12.5, INK2, "b w5"))
    else:
        for j, line in enumerate(wrap(STATE_TEXT[state], 12.5, PW - 32, "b w5")):
            o.append(t(x + 16, sy + j * 17, line, 12.5, INK2, "b w5"))
    for j, line in enumerate(counts):
        o.append(t(x + 16, sy + 22 + j * 18, line, 13, INK, "b w7" if cur else "b w5"))
    # tape marker for this station
    tape_y = TAPE1 if row == 0 else TAPE2
    o.append(marker(disc_x(col), tape_y, state, i + 1))
    return "".join(o)


def dispatch():
    """Where the route ends: the printed move list leaves the floor."""
    x, y, w, h = COLS_X[0] - 8, ROW2_Y - 8, PW + 16, PH + 16
    o = [f'<clipPath id="dz"><rect x="{x}" y="{y}" width="{w}" height="{h}"/></clipPath>']
    stripes = "".join(f'<path d="M{x + k} {y} l-{h} {h}" stroke="#2F3439" stroke-width="7"/>'
                      for k in range(0, w + h, 18))
    o.append(f'<g clip-path="url(#dz)">{rect(x, y, w, h, "#24282C")}{stripes}</g>')
    o.append(rect(x, y, w, h, "none", 2, MUTED_D, 1.6, ' stroke-dasharray="6 4"'))
    o.append(rect(x + 14, y + 16, 150, 30, FLOOR, 3))
    o.append(icon("i-print", x + 22, y + 22, 18, ONDARK))
    o.append(t(x + 48, y + 37, "Dispatch", 17, ONDARK, LB))
    o.append(rect(x + 14, y + 56, w - 28, 44, FLOOR, 3))
    o.append(t(x + 22, y + 74, "End of the route: the move", 12.5, ONDARK2, "b w5"))
    o.append(t(x + 22, y + 92, "list goes out to the aisles.", 12.5, ONDARK2, "b w5"))
    return "".join(o)


def rack():
    """A back-to-back shelf run between the two rows, seen from above (no bins: decor only)."""
    x0, x1 = COLS_X[1] - 8, COLS_X[3] + PW + 8
    y0 = ROW1_Y + PH + 22
    y1 = ROW2_Y - 22
    o = [rect(x0, y0, x1 - x0, y1 - y0, WALL, 3, WALL_EDGE, 1)]
    mid = (y0 + y1) / 2
    o.append(f'<path d="M{x0} {mid} H{x1}" stroke="{BEAM}" stroke-width="3"/>')
    for x in range(int(x0), int(x1) + 1, 96):
        o.append(rect(min(x, x1 - 5), y0, 5, y1 - y0, UPRIGHT))
    return "".join(o)


def route_note():
    """A floor stencil between the two runs, so the return run reads in order."""
    y = (ROW1_Y + PH + ROW2_Y) / 2 + 5
    cx = (COLS_X[1] + COLS_X[3] + PW) / 2
    return (t(cx, y, "The route runs in flow order, 1 to 7: out along the top, back along the bottom",
              12.5, ONDARK2, "b w5", "middle"))


def side_zone():
    x0, x1 = COLS_X[0] - 8, COLS_X[3] + PW + 8
    y0 = TAPE2 + 30
    o = [t(x0, y0 + 20, "Side zone", 17, ONDARK, LB),
         t(x0 + 78, y0 + 20, "Plan views beside the route, not steps on it", 12.5, ONDARK2, "b w5")]
    zy = y0 + 34
    zh = 128
    o.append(rect(x0, zy, x1 - x0, zh, "none", 4, MUTED_D, 1.6, ' stroke-dasharray="6 4"'))
    plates = [("OVR", "Overview", "This plan's data, movement classes and settings", "i-grid"),
              ("B/A", "Before/after", "Each aisle before and after this plan's moves", "i-compare"),
              ("LBL", "Location labels", "Print a QR label for every part stocked in an aisle", "i-qr")]
    gap = 14
    pw = (x1 - x0 - 2 * 14 - 2 * gap) / 3
    for i, (code, name, desc, ic) in enumerate(plates):
        px = x0 + 14 + i * (pw + gap)
        py = zy + 14
        ph = zh - 28
        o.append(rect(px, py, pw, ph, "#fff", 4))
        o.append(t(px + 14, py + 42, code, 34, INK, LB))
        nx = px + 100
        o.append(t(nx, py + 28, name, 14, INK, "b w6"))
        for j, line in enumerate(wrap(desc, 12, pw - 100 - 14)):
            o.append(t(nx, py + 48 + j * 16, line, 12, INK2))
        o.append(icon(ic, px + 14, py + ph - 30, 18, INK2))
    return "".join(o)


def make():
    o = [rec_page(), toolbar()]
    o.append(rect(0, 64, 1440, 836, INK, extra=' fill-opacity="0.55"'))
    o.append(f'<g filter="url(#pop)">{rect(0, OV_TOP, 1440, OV_BOT - OV_TOP, FLOOR)}</g>')
    o.append(floor())
    o.append(search_band())
    off, _ = office()
    o.append(off)
    o.append(route_note())
    o.append(dispatch())
    o.append(tape())
    for i, s in enumerate(STATIONS):
        o.append(station(i, s))
    o.append(side_zone())
    body = "\n".join(o)
    title = "Smart Warehouse Planner — Features menu B: Floor route"
    desc = ("Features menu redesign B: the launcher opens as the warehouse floor seen from above. A yellow pick-route "
            "tape leaves the office (open plan, recent plans, SAV, NEW, SET) and passes the seven flow steps as "
            "stations with shelf-label plates: LOC and BST done, a You are here pin at REC (round 1, 15 to apply), "
            "CAT, GRP and PRT, and MOV as the output before the dispatch zone. OVR, B/A and LBL sit in a side zone. "
            "The search field at the top is the only way to actions.")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" width="1440" height="900" role="img" '
            f'aria-labelledby="t d"><title id="t">{title}</title><desc id="d">{desc}</desc>\n{DEFS}\n'
            f'<rect x="0" y="0" width="1440" height="900" fill="{GROUND}"/>\n{body}\n</svg>\n')


if __name__ == "__main__":
    out = os.path.join(HERE, "B-floor-route.svg")
    with open(out, "w") as f:
        f.write(make())
    print("wrote", out)
