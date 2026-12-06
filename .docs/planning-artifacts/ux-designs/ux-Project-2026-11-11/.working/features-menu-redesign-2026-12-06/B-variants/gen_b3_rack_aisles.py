"""B3. Rack aisles: variant of B (Floor route) with a more literal floor plan.

Seen from above, seven parallel rack rows stand side by side; each flow step is the white
shelf-label plate on a rack END-CAP, and the yellow route tape runs left to right along the
cross-aisle in front of the end-caps, so it reads in one direction. The current rack row (REC)
is lit. The Office is a walled room at the left end; OVR, B/A and LBL sit on a mezzanine along
the bottom, and the route ends in a dispatch dock. Synthetic demo data only.

Run: python3 gen_b3_rack_aisles.py  (writes B3-rack-aisles.svg next to this file)
Started from a copy of ../gen_b_floor_route.py; the defs are a copy of ../b_floor_route_defs.svgfrag
plus one gradient (b3lit) for the lit rack row.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DEFS = open(os.path.join(HERE, "b3_rack_aisles_defs.svgfrag")).read()

# ---------------------------------------------------------------- tokens (DESIGN.md)
INK, INK2, INK3 = "#1B1E22", "#4A5058", "#6B717A"
GROUND, SURF, BORDER, HAIR, BAND = "#EEEDE8", "#FFFFFF", "#D6D4CD", "#E6E4DE", "#E4E2DB"
TINT, INPUT_B = "#F3EFFD", "#8A9097"
SHELL, SHELL_EDGE = "#262A2E", "#121416"
FLOW_TRACK, FLOW_EDGE = "#16191C", "#3A4046"
WALL, WALL_SLAT, WALL_EDGE, BEAM, UPRIGHT = "#30353A", "#3A4046", "#1A1D20", "#1F2326", "#454B52"
SLOT_EMPTY, SLOT_LINE, SLOT_RIM = "#141719", "#2C3136", "#8A9097"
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


# ---------------------------------------------------------------- geometry of the rack-aisle floor
OV_TOP, OV_BOT = 64, 828          # overlay (menu) top and bottom
HEAD_BOT = 140                    # search band bottom; the floor starts here
BLD_X0, BLD_X1 = 24, 1424         # building walls, left and right
BLD_Y0, BLD_Y1 = 154, 814         # building walls, top and bottom
OFF_X1 = 284                      # office right wall (with the door the route leaves by)
FX0, FX1 = 300, 1414              # the rack floor between the office and the far wall
PW, PH = 146, 150                 # end-cap plate
GAP = (FX1 - FX0 - 7 * PW) / 6    # between plates
PITCH = PW + GAP
RW = 96                           # rack row depth seen from above (back-to-back, two bin faces)
RACK_Y0 = 166                     # rack rows start just inside the back wall
ENDCAP_Y = 410                    # end-cap frame (the rack row stops here)
PLATE_Y = 428                     # the label plate hangs from the end-cap frame
TAPE_Y = 634                      # the route, along the cross-aisle in front of the end-caps
TAPE_W = 8
MEZZ_Y0, MEZZ_Y1 = 668, 806       # mezzanine and dispatch dock along the front wall
DOCK_X0 = 1270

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


def px(i):
    return FX0 + i * PITCH


def cx_of(i):
    return px(i) + PW / 2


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
    k, kw = keys(0, 0, ["Ctrl", "K"])
    k, _ = keys(sx + sw - 12 - kw, sy + 11, ["Ctrl", "K"])
    o.append(k)
    # what search is for: actions live only there
    o.append(t(688, 99, "Actions are found by search", 14, ONDARK, "b w6"))
    o.append(t(688, 119, "Try “round 2”, “apply all”, “undo” or “reset”.", 13, ONDARK2))
    # close
    k, kw = keycap(1300 - 14, 91, "Esc", dark=True)
    o.append(k)
    o.append(t(1300 + kw - 6, 107, "Close", 13, ONDARK2, "b w5"))
    o.append(rect(1372, 84, 36, 36, FLOW_TRACK, 6, FLOW_EDGE, 1))
    o.append(icon("i-x", 1381, 93, 18, ONDARK))
    return "".join(o)


def building():
    """Outer walls (floor-plan lines): back wall behind the racks, far wall, front wall with the dock door."""
    w = MUTED_D
    dock0, dock1 = MEZZ_Y0 + 14, MEZZ_Y1 - 8
    o = [f'<path d="M{BLD_X0} {BLD_Y0} H{BLD_X1} V{dock0}" fill="none" stroke="{w}" stroke-width="3"/>',
         f'<path d="M{BLD_X1} {dock1} V{BLD_Y1} H{BLD_X0} V{BLD_Y0}" fill="none" stroke="{w}" stroke-width="3"/>']
    # dock door jambs in the far wall
    for y in (dock0, dock1):
        o.append(rect(BLD_X1 - 5, y - 2, 10, 4, w))
    return "".join(o)


def office():
    """The walled office at the left end: open plan, recent plans, SAV/NEW/SET."""
    x0, y0, x1, y1 = BLD_X0, BLD_Y0, OFF_X1, BLD_Y1
    door0, door1 = TAPE_Y - 24, TAPE_Y + 24
    wall = MUTED_D
    o = [rect(x0 + 1.5, y0 + 1.5, x1 - x0 - 3, y1 - y0 - 3, "#23272B")]
    # the office's own right wall, with the door the route leaves by
    o.append(f'<path d="M{x1} {y0} V{door0} M{x1} {door1} V{y1}" fill="none" stroke="{wall}" stroke-width="3"/>')
    # sliding door leaf parked along the wall, and the door jambs
    o.append(f'<path d="M{x1-5} {door1+2} V{door1+42}" stroke="{wall}" stroke-width="2"/>')
    for y in (door0, door1):
        o.append(rect(x1 - 5, y - 2, 10, 4, wall))
    ix = x0 + 16
    iw = x1 - x0 - 32
    o.append(t(ix, y0 + 32, "Office", 20, ONDARK, LB))
    o.append(t(ix, y0 + 52, "Plans and settings", 12.5, ONDARK2, "b w5"))
    py = y0 + 84
    o.append(t(ix, py, "Open plan", 12, MUTED_D, "b w6"))
    o.append(rect(ix, py + 8, iw, 48, "#fff", 3) + rect(ix, py + 8, 6, 48, INK))
    o.append(t(ix + 16, py + 28, "Spring re-slot 2026", 16, INK, LB))
    o.append(t(ix + 16, py + 46, "Data as of 2026-09-30 · round 1", 11.5, INK2, "b w5"))
    ry = py + 86
    o.append(t(ix, ry, "Recent plans", 12, MUTED_D, "b w6"))
    for i, name in enumerate(("Autumn count 2026", "Aisle G clean-up", "Winter trial, 3 aisles")):
        yy = ry + 26 + i * 28
        o.append(t(ix, yy, name, 13.5, ONDARK, "b w6", extra=' text-decoration="underline"'))
    entries = [("SAV", "Saved plans", "Every saved plan, most recently edited first"),
               ("NEW", "New Plan", "Start a plan from the three export files"),
               ("NEW", "New Plan from this import", "A new plan on this plan's import"),
               ("SET", "Settings", "This plan's analysis settings")]
    cy = ry + 118
    for code, name, desc in entries:
        lines = wrap(desc, 12, iw - 24)
        h = 46 + 16 * len(lines)
        o.append(rect(ix, cy, iw, h, "#fff", 4))
        cw = tw(code, 13.5, LB) + 12
        o.append(rect(ix + 12, cy + 12, cw, 20, "none", 2, INK, 1.2))
        o.append(t(ix + 12 + cw / 2, cy + 26.5, code, 13.5, INK, LB, "middle"))
        o.append(t(ix + 20 + cw, cy + 27, name, 14, INK, "b w6"))
        for j, line in enumerate(lines):
            o.append(t(ix + 12, cy + 51 + j * 16, line, 12, INK2))
        cy += h + 8
    return "".join(o), cy


def lit_row(i):
    """The current rack row is lit: a pool of light over its row and both half-aisles, down to the route."""
    x = cx_of(i) - PITCH / 2
    return rect(round(x, 1), BLD_Y0 + 2, round(PITCH, 1), TAPE_Y + 22 - BLD_Y0 - 2, "url(#b3lit)")


def rack(i, lit=False):
    """One rack row seen from above: two bin faces back to back, uprights across, a few open bin slots."""
    c = cx_of(i)
    x0, x1 = c - RW / 2, c + RW / 2
    y0, y1 = RACK_Y0, ENDCAP_Y
    o = [rect(x0, y0, RW, y1 - y0, "url(#louvre2)", 2, WALL_EDGE, 1.5)]
    # flue between the two faces
    o.append(f'<path d="M{c} {y0} V{y1}" stroke="{BEAM}" stroke-width="3"/>')
    # upright frames across the row at each bay (top view), bays of 48px; two pallet positions per
    # face in each bay, drawn as quiet cells; a few positions are open slots (neutral: no class colours)
    sec = 48
    ys = list(range(int(y0), int(y1) - 10, sec))
    fw = RW / 2 - 9
    open_slots = {(1, 0, 1), (2, 1, 0), (4, 0, 0), (3, 1, 1)} if i % 2 else {(0, 1, 1), (2, 0, 0), (3, 1, 0), (4, 1, 1)}
    for b, y in enumerate(ys):
        o.append(rect(x0, y, RW, 4, UPRIGHT))
        for side in (0, 1):
            fx = x0 + 5 if side == 0 else c + 4
            for k in range(2):
                cy = y + 8 + k * 19
                if (b, side, k) in open_slots:
                    o.append(rect(round(fx, 1), cy, round(fw, 1), 15, SLOT_EMPTY, 1.5, "#5A6168", 1))
                else:
                    o.append(rect(round(fx, 1), cy, round(fw, 1), 15, "none", 1.5, WALL_EDGE, 1))
    # end-cap frame: the heavy upright pair at the cross-aisle end, with the plate hangers
    o.append(rect(x0 - 3, y1 - 6, RW + 6, 8, UPRIGHT, 1.5, WALL_EDGE, 1))
    if lit:
        o.append(rect(x0 - 1, y0 - 1, RW + 2, y1 - y0 + 4, "none", 3, "#FFFFFF", 1.5))
    for hx in (c - 34, c + 24):
        o.append(rect(hx, y1 + 2, 10, PLATE_Y - y1 - 2 + 4, WALL_EDGE, 1.5))
    return "".join(o)


def plate(i, s):
    key, code, name, state, counts, ic = s
    x, y = round(px(i), 1), PLATE_Y
    cur = state == "current"
    o = [rect(x, y, PW, PH, TINT if cur else "#fff", 4)]
    if cur:
        o.append(rect(x + 0.75, y + 0.75, PW - 1.5, PH - 1.5, "none", 3.5, INK, 1.5))
    pad = 12
    o.append(t(x + pad, y + 40, code, 32, INK, LB))
    bx, by = x + PW - 24, y + 25
    if cur:
        o.append(f'<circle cx="{bx}" cy="{by}" r="13" fill="{INK}"/>' + t(bx, by + 5, str(i + 1), 14, "#fff", LB, "middle"))
    else:
        o.append(f'<circle cx="{bx}" cy="{by}" r="13" fill="none" stroke="{INK}" stroke-width="1.5"/>' +
                 t(bx, by + 5, str(i + 1), 14, INK, LB, "middle"))
    o.append(icon(ic, bx - 42, by - 9, 18, INK2))
    o.append(t(x + pad, y + 66, name, 14, INK, "b w6"))
    sy = y + 90
    if cur:
        w = tw(STATE_TEXT[state], 12, "b w7") + 8
        o.append(rect(x + pad, sy - 15, w, 22, "#fff", 3, INK, 1.5))
        o.append(t(x + pad + w / 2, sy + 1, STATE_TEXT[state], 12, INK, "b w7", "middle"))
        cy0 = sy + 26
    elif state == "done":
        o.append(icon("i-check", x + pad - 2, sy - 13, 16, INK2) + t(x + pad + 18, sy, "Done", 12.5, INK2, "b w5"))
        cy0 = sy + 22
    else:
        lines = wrap(STATE_TEXT[state], 12.5, PW - 2 * pad + 10, "b w5")
        for j, line in enumerate(lines):
            o.append(t(x + pad, sy + j * 17, line, 12.5, INK2, "b w5"))
        cy0 = sy + 22 + 17 * (len(lines) - 1)
    for j, line in enumerate(counts):
        o.append(t(x + pad, cy0 + j * 18, line, 13, INK, "b w7" if cur else "b w5"))
    return "".join(o)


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


TURN_X = 1398                     # after MOV the route turns down into the dispatch dock
END_Y = MEZZ_Y0 + 30


def tape():
    """The painted route along the cross-aisle: from the office door, left to right, into the dock."""
    r = 18
    d = f"M{OFF_X1} {TAPE_Y} H{TURN_X - r} A{r} {r} 0 0 1 {TURN_X} {TAPE_Y + r} V{END_Y - 14}"
    o = [f'<path d="{d}" fill="none" stroke="{BRAND}" stroke-width="{TAPE_W}" stroke-linejoin="round"/>']
    o.append(f'<path d="M{TURN_X - 11} {END_Y - 16} L{TURN_X} {END_Y + 2} L{TURN_X + 11} {END_Y - 16}Z" fill="{BRAND}"/>')
    stops = [cx_of(i) for i in range(7)]
    for x in range(OFF_X1 + 52, TURN_X - r - 8, 36):
        if all(abs(x - s) > 30 for s in stops):
            o.append(f'<path d="M{x-3} {TAPE_Y-3} L{x+1} {TAPE_Y} L{x-3} {TAPE_Y+3}" fill="none" stroke="{BEAM}" '
                     f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')
    o.append(t(OFF_X1 + 12, TAPE_Y - 14, "Start", 12, ONDARK2, "b w6"))
    for i, s in enumerate(STATIONS):
        o.append(marker(round(cx_of(i), 1), TAPE_Y, s[3], i + 1))
    return "".join(o)


def mezzanine():
    """OVR, B/A and LBL on a raised mezzanine along the front wall: plan views beside the route."""
    x0, x1 = FX0, DOCK_X0 - 14
    y0, y1 = MEZZ_Y0, MEZZ_Y1
    o = [rect(x0, y0, x1 - x0, y1 - y0, "url(#louvre2)", 2)]
    # railing on the open edge (facing the cross-aisle), with posts; open where the stair lands
    stair_w = 34
    rx0 = x0 + stair_w + 6
    o.append(f'<path d="M{rx0} {y0+1.5} H{x1}" stroke="{MUTED_D}" stroke-width="3"/>')
    o.append(f'<path d="M{x1-1.5} {y0} V{y1}" stroke="{MUTED_D}" stroke-width="3"/>')
    for x in range(int(rx0), int(x1) + 1, 64):
        o.append(rect(min(x, x1 - 6), y0 - 1.5, 6, 6, MUTED_D, 1))
    # stair down to the floor at the office end
    o.append(rect(x0, y0, stair_w, y1 - y0, FLOW_TRACK, 2, MUTED_D, 1.2))
    for y in range(int(y0) + 12, int(y1) - 4, 10):
        o.append(f'<path d="M{x0+4} {y} H{x0+stair_w-4}" stroke="{UPRIGHT}" stroke-width="2"/>')
    o.append(f'<path d="M{x0 + stair_w/2} {y1-14} V{y0+18} M{x0 + stair_w/2 - 5} {y0+24} L{x0 + stair_w/2} {y0+18} '
             f'L{x0 + stair_w/2 + 5} {y0+24}" fill="none" stroke="{ONDARK2}" stroke-width="1.6" '
             f'stroke-linecap="round" stroke-linejoin="round"/>')
    tx = rx0 + 10
    o.append(t(tx, y0 + 28, "Mezzanine", 17, ONDARK, LB))
    o.append(t(tx + 88, y0 + 28, "Plan views above the floor, not steps on the route", 12.5, ONDARK2, "b w5"))
    plates = [("OVR", "Overview", "This plan's data, movement classes and settings", "i-grid"),
              ("B/A", "Before/after", "Each aisle before and after this plan's moves", "i-compare"),
              ("LBL", "Location labels", "Print a QR label for every part stocked in an aisle", "i-qr")]
    gap = 12
    ax0, ax1 = rx0 + 10, x1 - 12
    pw = (ax1 - ax0 - 2 * gap) / 3
    ph = 88
    py = y1 - 10 - ph
    for i, (code, name, desc, ic) in enumerate(plates):
        ppx = round(ax0 + i * (pw + gap), 1)
        o.append(rect(ppx, py, round(pw, 1), ph, "#fff", 4))
        o.append(t(ppx + 14, py + 40, code, 32, INK, LB))
        o.append(icon(ic, ppx + 14, py + ph - 28, 18, INK2))
        nx = ppx + 92
        o.append(t(nx, py + 26, name, 14, INK, "b w6"))
        for j, line in enumerate(wrap(desc, 12, pw - 92 - 12)):
            o.append(t(nx, py + 46 + j * 16, line, 12, INK2))
    return "".join(o)


def dock():
    """Where the route ends: the dispatch dock in the far corner, its door in the far wall."""
    x, y, w, h = DOCK_X0, MEZZ_Y0, BLD_X1 - 8 - DOCK_X0, MEZZ_Y1 - MEZZ_Y0
    o = [f'<clipPath id="b3dz"><rect x="{x}" y="{y}" width="{w}" height="{h}"/></clipPath>']
    stripes = "".join(f'<path d="M{x + k} {y} l-{h} {h}" stroke="#2F3439" stroke-width="7"/>'
                      for k in range(0, w + h, 18))
    o.append(f'<g clip-path="url(#b3dz)">{rect(x, y, w, h, "#24282C")}{stripes}</g>')
    o.append(rect(x, y, w, h, "none", 2, MUTED_D, 1.6, ' stroke-dasharray="6 4"'))
    o.append(rect(x + 10, y + 42, 98, 30, FLOOR, 3))
    o.append(icon("i-print", x + 18, y + 48, 18, ONDARK))
    o.append(t(x + 42, y + 63, "Dispatch", 17, ONDARK, LB))
    o.append(rect(x + 10, y + 80, 108, 46, FLOOR, 3))
    o.append(t(x + 18, y + 98, "The move list", 12.5, ONDARK2, "b w5"))
    o.append(t(x + 18, y + 116, "leaves the floor", 12.5, ONDARK2, "b w5"))
    return "".join(o)


def make():
    o = [rec_page(), toolbar()]
    o.append(rect(0, 64, 1440, 836, INK, extra=' fill-opacity="0.55"'))
    o.append(f'<g filter="url(#pop)">{rect(0, OV_TOP, 1440, OV_BOT - OV_TOP, FLOOR)}</g>')
    o.append(floor())
    o.append(search_band())
    cur = next(i for i, s in enumerate(STATIONS) if s[3] == "current")
    o.append(lit_row(cur))
    o.append(building())
    off, _ = office()
    o.append(off)
    for i in range(7):
        o.append(rack(i, lit=(i == cur)))
    for i, s in enumerate(STATIONS):
        o.append(plate(i, s))
    o.append(mezzanine())
    o.append(dock())
    o.append(tape())
    body = "\n".join(o)
    title = "Smart Warehouse Planner — Features menu B3: Rack aisles"
    desc = ("Features menu variant B3: the launcher opens as the warehouse floor seen from above, with seven parallel "
            "rack rows. Each flow step is the white label plate on a rack end-cap: LOC and BST done, REC lit with a "
            "You are here pin (round 1, 15 to apply), CAT, GRP and PRT, and MOV as the output. The yellow route tape "
            "runs left to right along the cross-aisle from the office door (open plan, recent plans, SAV, NEW, SET) "
            "into a dispatch dock. OVR, B/A and LBL sit on a mezzanine. The search field is the only way to actions.")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" width="1440" height="900" role="img" '
            f'aria-labelledby="t d"><title id="t">{title}</title><desc id="d">{desc}</desc>\n{DEFS}\n'
            f'<rect x="0" y="0" width="1440" height="900" fill="{GROUND}"/>\n{body}\n</svg>\n')


if __name__ == "__main__":
    out = os.path.join(HERE, "B3-rack-aisles.svg")
    with open(out, "w") as f:
        f.write(make())
    print("wrote", out)
