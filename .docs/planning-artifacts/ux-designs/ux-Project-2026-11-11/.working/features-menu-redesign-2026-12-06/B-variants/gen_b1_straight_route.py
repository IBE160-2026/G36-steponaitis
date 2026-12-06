"""B1. Straight route: variant of B. Floor route with the pick route as one left-to-right line.

The seven flow steps are stations in a single row above one straight run of yellow floor tape.
The tape comes up out of the Office door at the left edge and ends in a Dispatch bay at the right
edge after MOV. The Office (plans) and the Side zone (OVR, B/A, LBL) sit as two floor areas in a
row below the route, and the overlay stops above the page bottom. Synthetic demo data only.

Run: python3 gen_b1_straight_route.py  (writes B1-straight-route.svg next to this file)
Copied from ../gen_b_floor_route.py; the defs are a copy of ../b_floor_route_defs.svgfrag.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DEFS = open(os.path.join(HERE, "b1_straight_route_defs.svgfrag")).read()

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




# ---------------------------------------------------------------- the straight route menu
OV_TOP = 64                       # overlay (menu) top
HEAD_BOT = 140                    # search band bottom; the floor starts here
PX0, PW, PG, PH = 24, 168, 14, 150   # station plates: one row of seven, narrower than B's 238
PLATE_Y = 164
TAPE_Y = 370                      # the single straight run of the route, under the plates
TAPE_W = 8
BAY = 4                           # floor-marking corners sit this far outside a plate
DISP_X0, DISP_X1 = PX0 + 7 * (PW + PG), 1416   # dispatch bay at the right edge, after MOV
ZONE_Y0 = 420                     # office and side zone: a row of floor areas below the route
ZONE_H = 292
ZONE_Y1 = ZONE_Y0 + ZONE_H
OV_BOT = ZONE_Y1 + 22             # the overlay ends here; the dimmed page shows below
OFF_X0, OFF_X1 = 24, 836          # office
SIDE_X0, SIDE_X1 = 856, 1416      # side zone
DOOR0, DOOR1 = 32, 64             # door gap in the office's top wall, where the route leaves
SPUR_X = (DOOR0 + DOOR1) // 2

# key, code, name, state, count lines, icon
STATIONS = [
    ("locations", "LOC", "Locations", "done", ["2,000 locations"], "i-wall"),
    ("best", "BST", "Best locations", "done", ["174 best · 7 empty"], "i-ribbon"),
    ("rec", "REC", "Recommendations", "current", ["Round 1 · 15 to apply"], "i-lift"),
    ("cat", "CAT", "Categories", "shared", [], "i-tag"),
    ("grp", "GRP", "Pick groups", "done", ["214 pick groups"], "i-link"),
    ("prt", "PRT", "Parts", "done", ["1,545 parts", "142 fast-moving"], "i-box"),
    ("mov", "MOV", "Move list", "output", [], "i-print"),
]
STATE_TEXT = {"done": "Done", "current": "You are here", "shared": "Keyword rules and aisle categories",
              "output": "Output"}


def plate_x(i):
    return PX0 + i * (PW + PG)


def disc_x(i):
    return plate_x(i) + PW / 2


def floor():
    """Floor slab with expansion joints, under the whole menu."""
    o = [rect(0, OV_TOP, 1440, OV_BOT - OV_TOP, FLOOR)]
    o.append(rect(0, OV_TOP, 1440, HEAD_BOT - OV_TOP, FLOW_TRACK))
    o.append(rect(0, HEAD_BOT, 1440, 1, FLOW_EDGE))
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
    _, kw = keys(0, 0, ["Ctrl", "K"])
    k, _ = keys(sx + sw - 12 - kw, sy + 11, ["Ctrl", "K"])
    o.append(k)
    # what search is for: actions live only there
    o.append(t(688, 99, "Actions are found by search", 14, ONDARK, "b w6"))
    o.append(t(688, 119, "Try “round 2”, “apply all”, “undo” or “reset”.", 13, ONDARK2))
    _, kw = keycap(0, 0, "Esc", dark=True)
    k, kw = keycap(1300 - 14, 91, "Esc", dark=True)
    o.append(k)
    o.append(t(1300 + kw - 6, 107, "Close", 13, ONDARK2, "b w5"))
    o.append(rect(1372, 84, 36, 36, FLOW_TRACK, 6, FLOW_EDGE, 1))
    o.append(icon("i-x", 1381, 93, 18, ONDARK))
    return "".join(o)


def zone_head(x, y, title, sub):
    return t(x, y + 30, title, 20, ONDARK, LB) + t(x, y + 50, sub, 12.5, ONDARK2, "b w5")


def office():
    """The office the route starts from (bottom left): open plan, recent plans, SAV/NEW/SET desks."""
    x0, y0, x1, y1 = OFF_X0, ZONE_Y0, OFF_X1, ZONE_Y1
    wall = MUTED_D
    o = [rect(x0, y0, x1 - x0, y1 - y0, "#23272B")]
    # walls (floor-plan lines) with a door gap in the top wall where the route leaves
    o.append(f'<path d="M{DOOR1} {y0} H{x1} V{y1} H{x0} V{y0} H{DOOR0}" fill="none" stroke="{wall}" '
             f'stroke-width="3" stroke-linejoin="miter"/>')
    # door leaf hinged on the left jamb, swinging into the room
    o.append(f'<path d="M{DOOR0} {y0} V{y0+32}" stroke="{wall}" stroke-width="2"/>')
    o.append(f'<path d="M{DOOR0} {y0+32} A32 32 0 0 0 {DOOR1} {y0}" fill="none" stroke="{wall}" '
             f'stroke-width="1.2" stroke-dasharray="3 3"/>')
    o.append(zone_head(80, y0, "Office", "Plans and settings"))
    # left column (aligned with the title, clear of the door swing): the open plan, then recent plans
    ix, iw = 80, 320
    py = y0 + 84
    o.append(t(ix, py, "Open plan", 12, MUTED_D, "b w6"))
    o.append(rect(ix, py + 8, iw, 48, "#fff", 3) + rect(ix, py + 8, 6, 48, INK))
    o.append(t(ix + 16, py + 28, "Spring re-slot 2026", 16, INK, LB))
    o.append(t(ix + 16, py + 46, "Data as of 2026-09-30 · round 1", 11.5, INK2, "b w5"))
    ry = py + 88
    o.append(t(ix, ry, "Recent plans", 12, MUTED_D, "b w6"))
    for i, name in enumerate(("Autumn count 2026", "Aisle G clean-up", "Winter trial, 3 aisles")):
        o.append(t(ix, ry + 26 + i * 28, name, 13.5, ONDARK, "b w6", extra=' text-decoration="underline"'))
    # right column: SAV, NEW, NEW, SET as desks along the far wall
    entries = [("SAV", "Saved plans", "Every saved plan, most recently edited first"),
               ("NEW", "New Plan", "Start a plan from the three export files"),
               ("NEW", "New Plan from this import", "A new plan on this plan's import"),
               ("SET", "Settings", "This plan's analysis settings")]
    dx, dw, dh, gap = ix + iw + 24, x1 - 16 - (ix + iw + 24), 58, 8
    dy = y0 + 18
    for code, name, desc in entries:
        o.append(rect(dx, dy, dw, dh, "#fff", 4))
        cw = tw(code, 13.5, LB) + 12
        o.append(rect(dx + 12, dy + 11, cw, 20, "none", 2, INK, 1.2))
        o.append(t(dx + 12 + cw / 2, dy + 25.5, code, 13.5, INK, LB, "middle"))
        o.append(t(dx + 20 + cw, dy + 26, name, 14, INK, "b w6"))
        o.append(t(dx + 12, dy + 47, desc, 12, INK2))
        dy += dh + gap
    return "".join(o)


def tape():
    """The painted route: up out of the office door, then one straight run left to right into dispatch."""
    r = 20
    end_x = DISP_X0 + 30
    d = f"M{SPUR_X} {ZONE_Y0 + 1} V{TAPE_Y + r} A{r} {r} 0 0 1 {SPUR_X + r} {TAPE_Y} H{end_x}"
    o = [f'<path d="{d}" fill="none" stroke="{BRAND}" stroke-width="{TAPE_W}" stroke-linejoin="round"/>']
    # arrowhead painted at the end, into the dispatch bay
    o.append(f'<path d="M{end_x} {TAPE_Y - 11} L{end_x + 18} {TAPE_Y} L{end_x} {TAPE_Y + 11}Z" fill="{BRAND}"/>')
    stops = [disc_x(i) for i in range(7)]
    for x in range(SPUR_X + r + 26, end_x - 16, 44):
        if all(abs(x - s) > 32 for s in stops):
            o.append(f'<path d="M{x-3} {TAPE_Y-3} L{x+1} {TAPE_Y} L{x-3} {TAPE_Y+3}" fill="none" stroke="{BEAM}" '
                     f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')
    # one chevron on the spur, pointing up out of the door
    cy = ZONE_Y0 - 16
    o.append(f'<path d="M{SPUR_X-3} {cy+2} L{SPUR_X} {cy-2} L{SPUR_X+3} {cy+2}" fill="none" stroke="{BEAM}" '
             f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')
    # "Start" stencil beside the door
    o.append(t(SPUR_X + 20, TAPE_Y + 33, "Start", 12, ONDARK2, "b w6"))
    return "".join(o)


def bay_marks(x, y, w, h, current=False):
    """Floor-marking corners around a bay; the current bay is outlined in full."""
    if current:
        return rect(x, y, w, h, "none", 2, "#FFFFFF", 2)
    L = 10
    p = (f"M{x} {y+L} V{y} H{x+L} M{x+w-L} {y} H{x+w} V{y+L} "
         f"M{x+w} {y+h-L} V{y+h} H{x+w-L} M{x+L} {y+h} H{x} V{y+h-L}")
    return f'<path d="{p}" fill="none" stroke="{MUTED_D}" stroke-width="2"/>'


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
    key, code, name, state, counts, ic = s
    x, y = plate_x(i), PLATE_Y
    cur = state == "current"
    o = [bay_marks(x - BAY, y - BAY, PW + 2 * BAY, PH + 2 * BAY, cur)]
    # floor line from the bay down to its marker on the tape
    cx = disc_x(i)
    y_end = TAPE_Y - (42 if cur else 14)
    o.append(f'<path d="M{cx} {y + PH + BAY + 1} V{y_end}" stroke="{MUTED_D}" stroke-width="1.6" '
             f'stroke-dasharray="3 3"/>')
    # the shelf-label plate
    o.append(rect(x, y, PW, PH, TINT if cur else "#fff", 4))
    if cur:
        o.append(rect(x + 0.75, y + 0.75, PW - 1.5, PH - 1.5, "none", 3.5, INK, 1.5))
    o.append(t(x + 14, y + 46, code, 36, INK, LB))
    bx, by = x + PW - 26, y + 28
    if cur:
        o.append(f'<circle cx="{bx}" cy="{by}" r="13" fill="{INK}"/>' + t(bx, by + 5, str(i + 1), 14, "#fff", LB, "middle"))
    else:
        o.append(f'<circle cx="{bx}" cy="{by}" r="13" fill="none" stroke="{INK}" stroke-width="1.5"/>' +
                 t(bx, by + 5, str(i + 1), 14, INK, LB, "middle"))
    o.append(icon(ic, bx - 42, by - 9, 18, INK2))
    o.append(t(x + 14, y + 74, name, 15, INK, "b w6"))
    sy = y + 98
    if cur:
        w = tw(STATE_TEXT[state], 12, "b w7") + 14
        o.append(rect(x + 14, sy - 15, w, 22, "#fff", 3, INK, 1.5))
        o.append(t(x + 14 + w / 2, sy + 1, STATE_TEXT[state], 12, INK, "b w7", "middle"))
    elif state == "done":
        o.append(icon("i-check", x + 12, sy - 13, 16, INK2) + t(x + 32, sy, "Done", 12.5, INK2, "b w5"))
    else:
        for j, line in enumerate(wrap(STATE_TEXT[state], 12.5, PW - 28, "b w5")):
            o.append(t(x + 14, sy + j * 17, line, 12.5, INK2, "b w5"))
    for j, line in enumerate(counts):
        o.append(t(x + 14, sy + 22 + j * 18, line, 13, INK, "b w7" if cur else "b w5"))
    o.append(marker(cx, TAPE_Y, state, i + 1))
    return "".join(o)


def dispatch():
    """Where the route ends, at the right edge: the printed move list leaves the floor."""
    x, y, w, h = DISP_X0, PLATE_Y - BAY, DISP_X1 - DISP_X0, TAPE_Y + 30 - (PLATE_Y - BAY)
    o = [f'<clipPath id="dz"><rect x="{x}" y="{y}" width="{w}" height="{h}"/></clipPath>']
    stripes = "".join(f'<path d="M{x + k} {y} l-{h} {h}" stroke="#2F3439" stroke-width="7"/>'
                      for k in range(0, w + h, 18))
    o.append(f'<g clip-path="url(#dz)">{rect(x, y, w, h, "#24282C")}{stripes}</g>')
    o.append(rect(x, y, w, h, "none", 2, MUTED_D, 1.6, ' stroke-dasharray="6 4"'))
    o.append(rect(x + 10, y + 12, w - 20, 30, FLOOR, 3))
    o.append(icon("i-print", x + 16, y + 18, 18, ONDARK))
    o.append(t(x + 40, y + 33, "Dispatch", 17, ONDARK, LB))
    lines = wrap("End of the route: the move list goes out to the aisles.", 12.5, w - 36, "b w5")
    o.append(rect(x + 10, y + 50, w - 20, 16 + 18 * len(lines), FLOOR, 3))
    for j, line in enumerate(lines):
        o.append(t(x + 18, y + 70 + j * 18, line, 12.5, ONDARK2, "b w5"))
    return "".join(o)


def side_zone():
    """OVR, B/A and LBL: a marked floor area beside the route, not stations on it."""
    x0, y0, x1, y1 = SIDE_X0, ZONE_Y0, SIDE_X1, ZONE_Y1
    o = [rect(x0, y0, x1 - x0, y1 - y0, "none", 4, MUTED_D, 1.6, ' stroke-dasharray="6 4"')]
    o.append(zone_head(x0 + 16, y0, "Side zone", "Plan views beside the route, not steps on it"))
    plates = [("OVR", "Overview", "This plan's data, movement classes and settings", "i-grid"),
              ("B/A", "Before/after", "Each aisle before and after this plan's moves", "i-compare"),
              ("LBL", "Location labels", "Print a QR label for every part stocked in an aisle", "i-qr")]
    px, pw, ph, gap = x0 + 14, x1 - x0 - 28, 64, 10
    py = y1 - 14 - 3 * ph - 2 * gap
    for code, name, desc, ic in plates:
        o.append(rect(px, py, pw, ph, "#fff", 4))
        o.append(t(px + 14, py + 45, code, 34, INK, LB))
        o.append(t(px + 92, py + 27, name, 14, INK, "b w6"))
        o.append(t(px + 92, py + 46, desc, 12, INK2))
        o.append(icon(ic, px + pw - 32, py + 23, 18, INK2))
        py += ph + gap
    return "".join(o)


def make():
    o = [rec_page(), toolbar()]
    o.append(rect(0, 64, 1440, 836, INK, extra=' fill-opacity="0.55"'))
    o.append(f'<g filter="url(#pop)">{rect(0, OV_TOP, 1440, OV_BOT - OV_TOP, FLOOR)}</g>')
    o.append(floor())
    o.append(search_band())
    o.append(office())
    o.append(side_zone())
    o.append(dispatch())
    o.append(tape())
    for i, s in enumerate(STATIONS):
        o.append(station(i, s))
    body = "\n".join(o)
    title = "Smart Warehouse Planner — Features menu B1: Straight route"
    desc = ("Features menu variant B1 of the floor route: the launcher opens as the warehouse floor seen from above. "
            "A yellow pick-route tape comes up out of the office door at the left edge and runs in one straight line "
            "left to right under seven station plates: LOC and BST done, a You are here pin at REC (round 1, 15 to "
            "apply), CAT, GRP and PRT done, and MOV as the output, ending in the dispatch bay at the right edge. "
            "Below the route sit the office (open plan, recent plans, SAV, NEW, NEW from this import, SET) and the "
            "side zone (OVR, B/A, LBL). The search field at the top is the only way to actions; the overlay ends "
            "above the page bottom, which shows dimmed below.")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" width="1440" height="900" role="img" '
            f'aria-labelledby="t d"><title id="t">{title}</title><desc id="d">{desc}</desc>\n{DEFS}\n'
            f'<rect x="0" y="0" width="1440" height="900" fill="{GROUND}"/>\n{body}\n</svg>\n')


if __name__ == "__main__":
    out = os.path.join(HERE, "B1-straight-route.svg")
    with open(out, "w") as f:
        f.write(make())
    print("wrote", out)
