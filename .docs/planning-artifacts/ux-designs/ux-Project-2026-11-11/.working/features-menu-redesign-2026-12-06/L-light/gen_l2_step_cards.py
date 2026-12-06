"""L2. Step cards: a light, minimal features menu built from seven equal step cards.

The essence of B (Floor route) is kept: the seven flow steps sit on one line in flow order, left to
right, with the current step marked. The route is reduced to a 3px progress line above the cards
(ink for done, yellow with ink edges for the current step, a pale line for steps not done), and the
floor plan is gone: a white drawer, seven quiet cards with a hairline border, and two small groups
below ("Your plan" and "Views"). Each card explains its step in plain words; the code (LOC, BST ...)
is only a small mark in the corner. The drawer stops at about half the screen height, so the
Recommendations page stays visible below under a light scrim.
Synthetic demo data only, matching mockups/features-menu.svg.

Run: python3 gen_l2_step_cards.py  (writes L2-step-cards.svg next to this file)
Toolbar, page behind and helpers copied from ../B-variants/gen_b2_light_floor.py; the defs are a copy
of ../B-variants/b2_light_floor_defs.svgfrag in l2_step_cards_defs.svgfrag.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DEFS = open(os.path.join(HERE, "l2_step_cards_defs.svgfrag")).read()

# ---------------------------------------------------------------- tokens (DESIGN.md)
INK, INK2, INK3 = "#1B1E22", "#4A5058", "#6B717A"
GROUND, SURF, BORDER, HAIR, BAND = "#EEEDE8", "#FFFFFF", "#D6D4CD", "#E6E4DE", "#E4E2DB"
ROW_QUIET = "#FAFAF7"
TINT, INPUT_B = "#F3EFFD", "#8A9097"
SHELL_EDGE = "#121416"
FLOW_TRACK, FLOW_EDGE = "#16191C", "#3A4046"
ONDARK, ONDARK_NAV, MUTED_D = "#E3E6E9", "#D5D9DD", "#9AA1A8"
CLS = {"F": "#D85144", "M": "#F0B323", "S": "#417DDC", "D": "#8C939A"}
GLY = {"F": "g-fast", "M": "g-med", "S": "g-slow", "D": "g-dead"}
BRAND = "#F0B323"          # fixed brand yellow; only a thin accent here, always edged in ink
LB = "lb w7"


# ---------------------------------------------------------------- helpers
def t(x, y, s, size, fill=INK, cls="b w4", anchor=None, extra=""):
    a = f' text-anchor="{anchor}"' if anchor else ""
    return f'<text x="{x:g}" y="{y:g}" class="{cls}" font-size="{size}" fill="{fill}"{a}{extra}>{s}</text>'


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
    return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{rx}" fill="{fill}"{s}{extra}/>'


def icon(name, x, y, size=18, color=INK):
    return (f'<use href="#{name}" x="{x:g}" y="{y:g}" width="{size}" height="{size}" '
            f'stroke="{color}" color="{color}"/>')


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
        o.append(t(cx + 22, 36.5, name, 13, INK if st == "current" else ONDARK_NAV,
                   "b w6" if st == "current" else "b w5"))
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


# ---------------------------------------------------------------- the drawer
DR_TOP, DR_BOT = 64, 518          # the drawer stops at ~50% of the 900px screen
X0, X1 = 24, 1416                 # content edges
GAP = 12                          # gap between cards (and between progress segments)
CW = (X1 - X0 - 6 * GAP) / 7      # card width, about 188.6
LINE_Y = 196                      # progress line (3px)
CARD_Y, CARD_H = 210, 192
PAD = 16

# code, name, what it is for, state, count lines
STEPS = [
    ("LOC", "Locations", "Every shelf place in the warehouse", "done", ["2,000 locations"]),
    ("BST", "Best locations", "The easiest places to pick from", "done", ["174 best · 7 empty"]),
    ("REC", "Recommendations", "Suggested moves, ranked", "current", ["Round 1 · 15 to apply"]),
    ("CAT", "Categories", "Which aisle each part belongs in", "none", []),
    ("GRP", "Pick groups", "Parts that are picked together", "done", ["214 pick groups"]),
    ("PRT", "Parts", "Every part and how often it is picked", "done", ["1,545 parts", "142 fast-moving"]),
    ("MOV", "Move list", "The moves, printed for the aisles", "output", []),
]
CAT_NOTE = "Keyword rules and aisle categories"


def card_x(i):
    return X0 + i * (CW + GAP)


def search_band():
    o = []
    sx, sy, sw, sh = X0, 82, 640, 44
    # paper focus ring: 2px white gap, then 2px ink ring (the cursor is in the field on open)
    o.append(rect(sx - 4, sy - 4, sw + 8, sh + 8, "none", 9, INK, 2))
    o.append(rect(sx - 2, sy - 2, sw + 4, sh + 4, "none", 8, "#FFFFFF", 2))
    o.append(rect(sx, sy, sw, sh, "#fff", 6, INPUT_B, 1))
    o.append(icon("i-search", sx + 14, sy + 12, 20, INK))
    o.append(f'<path d="M{sx+44} {sy+12} V{sy+32}" stroke="{INK}" stroke-width="1.5"/>')
    o.append(t(sx + 50, sy + 27, "Search steps, actions and plans", 14, INK3))
    _, kw = keys(0, 0, ["Ctrl", "K"])
    k, _ = keys(sx + sw - 12 - kw, sy + 11, ["Ctrl", "K"])
    o.append(k)
    # what search is for: actions live only there
    o.append(t(688, 100, "Actions are found by search", 14, INK, "b w6"))
    o.append(t(688, 120, "Try “round 2”, “apply all”, “undo” or “reset”.", 13, INK2))
    # close
    k, kw = keycap(1286, 93, "Esc")
    o.append(k)
    o.append(t(1286 + kw + 8, 109, "Close", 13, INK2, "b w5"))
    o.append(rect(1372, 86, 36, 36, "#fff", 6, INPUT_B, 1))
    o.append(icon("i-x", 1381, 95, 18, INK))
    return "".join(o)


def where_line():
    """One sentence that says where you are, above the progress line."""
    o = [t(X0, 178, "Step 3 of 7", 17, INK, LB)]
    o.append(t(X0 + tw("Step 3 of 7", 17, LB) + 14, 178,
               "You are on Recommendations. The steps run left to right, from your locations to the move list.",
               14, INK2))
    o.append(t(X1, 178, "Click a step to open it", 13, INK3, "b w5", "end"))
    return "".join(o)


def progress():
    """The route reduced to a progress line: one segment per card, in the card's column."""
    o = []
    for i, (_, _, _, state, _) in enumerate(STEPS):
        x = card_x(i)
        if state == "done":
            o.append(rect(x, LINE_Y, CW, 3, INK, 1.5))
        elif state == "current":
            # yellow core with a 1.5px ink edge each side: never yellow on white alone
            o.append(rect(x, LINE_Y - 1.5, CW, 6, INK, 2))
            o.append(rect(x + 1.5, LINE_Y, CW - 3, 3, BRAND, 1))
        else:
            o.append(rect(x, LINE_Y, CW, 3, BORDER, 1.5))
    return "".join(o)


def card(i, s):
    code, name, purpose, state, counts = s
    x, y = card_x(i), CARD_Y
    cur, done = state == "current", state == "done"
    o = []
    if cur:
        o.append(rect(x + 1, y + 1, CW - 2, CARD_H - 2, TINT, 6, INK, 2))
    elif done:
        o.append(rect(x + 0.5, y + 0.5, CW - 1, CARD_H - 1, ROW_QUIET, 6, BORDER, 1))
    else:
        o.append(rect(x + 0.5, y + 0.5, CW - 1, CARD_H - 1, "#fff", 6, BORDER, 1))
    ix = x + PAD
    # step number (filled ink for the current step) and the code, small, in the corner
    cx, cy = ix + 11, y + 26
    if cur:
        o.append(f'<circle cx="{cx:g}" cy="{cy}" r="11" fill="{INK}"/>' +
                 t(cx, cy + 4.5, str(i + 1), 13, "#fff", LB, "middle"))
    else:
        o.append(f'<circle cx="{cx:g}" cy="{cy}" r="10.25" fill="none" stroke="{INK2}" stroke-width="1.5"/>' +
                 t(cx, cy + 4.5, str(i + 1), 13, INK2, LB, "middle"))
    o.append(t(x + CW - PAD, y + 30, code, 11.5, INK2 if cur else INK3, LB, "end", ' letter-spacing="0.4"'))
    # name and what the step is for
    o.append(t(ix, y + 64, name, 17, INK, "b w6"))
    for j, line in enumerate(wrap(purpose, 13, CW - 2 * PAD)):
        o.append(t(ix, y + 86 + j * 18, line, 13, INK2))
    # state, in words
    sy = y + 132
    if cur:
        w = tw("You are here", 12, "b w7") + 16
        o.append(rect(ix, sy - 15, w, 22, INK, 3))
        o.append(t(ix + w / 2, sy + 0.5, "You are here", 12, "#fff", "b w7", "middle"))
    elif done:
        o.append(icon("i-check", ix - 1, sy - 13, 16, INK2) + t(ix + 19, sy, "Done", 13, INK2, "b w5"))
    elif state == "output":
        o.append(f'<circle cx="{ix + 6}" cy="{sy - 4.5}" r="4.25" fill="none" stroke="{INK2}" stroke-width="1.5"/>' +
                 t(ix + 19, sy, "Output", 13, INK2, "b w5"))
    else:
        # Categories has no state: one plain line about what it holds
        for j, line in enumerate(wrap(CAT_NOTE, 13, CW - 2 * PAD, "b w5")):
            o.append(t(ix, sy + j * 18, line, 13, INK2, "b w5"))
    # count line(s), Barlow
    for j, line in enumerate(counts):
        o.append(t(ix, sy + 24 + j * 18, line, 15, INK, "lb w7" if cur else "lb w6"))
    return "".join(o)


def button(x, y, label, ic=None, h=36):
    """Tertiary button: white, border outline, ink text, optional 1.6px outline icon."""
    w = len(label) * 13.5 * 0.5 + 30 + (24 if ic else 0)   # Figtree 600 is about 0.5em a character
    o = rect(x + 0.5, y + 0.5, w - 1, h - 1, "#fff", 6, INPUT_B, 1)
    tx = x + 14
    if ic:
        o += icon(ic, tx, y + (h - 18) / 2, 18, INK)
        tx += 24
    o += t(tx, y + h / 2 + 5, label, 13.5, INK, "b w6")
    return o, w


def lower_groups():
    """Two small groups under the cards: Your plan, and Views."""
    o = []
    gy = 438                       # group title baseline
    ry = gy + 14                   # row top
    # --- Your plan
    o.append(t(X0, gy, "Your plan", 15, INK, LB))
    px, pw, ph = X0, 230, 42
    o.append(rect(px, ry, pw, ph, "#fff", 3, INPUT_B, 1) + rect(px, ry, 6, ph, INK, 1))
    o.append(t(px + 16, ry + 18, "Spring re-slot 2026", 15, INK, LB))
    o.append(t(px + 16, ry + 34, "Data as of 2026-09-30 · round 1", 11.5, INK2, "b w5"))
    bx = px + pw + 12
    by = ry + 3
    for label, ic in (("Saved plans", "i-list"), ("New Plan", "i-plus"),
                      ("New Plan from this import", "i-upload"), ("Settings", "i-sliders")):
        b, w = button(bx, by, label, ic)
        o.append(b)
        bx += w + 8
    plan_right = bx - 8
    # other plans: plain links on the title line, like the note beside "Views"
    ly = gy
    sx0 = X0 + tw("Your plan", 15, LB) + 12
    o.append(t(sx0, ly, "Switch to", 13, INK2))
    lx = sx0 + tw("Switch to", 13) + 10
    sep = f'<tspan fill="{INK3}" font-weight="400">  ·  </tspan>'
    links = sep.join(f'<tspan text-decoration="underline">{n}</tspan>'
                     for n in ("Autumn count 2026", "Aisle G clean-up", "Winter trial, 3 aisles"))
    o.append(f'<text x="{lx:g}" y="{ly}" class="b w6" font-size="13.5" fill="{INK}" '
             f'xml:space="preserve">{links}</text>')
    # --- Views
    vx = max(plan_right + 56, 0)
    views = (("Overview", "i-grid"), ("Before/after", "i-compare"), ("Location labels", "i-qr"))
    total = sum(button(0, 0, lab, ic)[1] for lab, ic in views) + 8 * (len(views) - 1)
    vx = X1 - total
    # a single hairline divides the groups
    o.append(f'<path d="M{vx - 28} {gy - 14} V{ry + ph}" stroke="{HAIR}" stroke-width="1"/>')
    o.append(t(vx, gy, "Views", 15, INK, LB))
    o.append(t(vx + tw("Views", 15, LB) + 12, gy, "Ways to look at this plan", 13, INK2))
    for lab, ic in views:
        b, w = button(vx, by, lab, ic)
        o.append(b)
        vx += w + 8
    return "".join(o), plan_right


def make():
    o = [rec_page(), toolbar()]
    # light scrim over the page; the drawer covers the top half
    o.append(rect(0, 64, 1440, 836, INK, extra=' fill-opacity="0.30"'))
    o.append(f'<g filter="url(#pop)">{rect(0, DR_TOP, 1440, DR_BOT - DR_TOP, SURF)}</g>')
    o.append(rect(0, DR_BOT - 1, 1440, 1, BORDER))
    o.append(search_band())
    o.append(where_line())
    o.append(progress())
    for i, s in enumerate(STEPS):
        o.append(card(i, s))
    groups, _ = lower_groups()
    o.append(groups)
    body = "\n".join(o)
    title = "Smart Warehouse Planner — Features menu L2: Step cards"
    desc = ("Features menu variant L2: a white drawer under the toolbar covering the top half of the screen. Under "
            "the search field, one sentence says Step 3 of 7, you are on Recommendations. A thin progress line runs "
            "over seven equal cards in flow order: Locations, Best locations, Recommendations (tinted, ink frame, You "
            "are here, round 1, 15 to apply), Categories, Pick groups, Parts and Move list, each with its number, "
            "its name, what it is for in plain words, its state in words and its counts; the code sits small in the "
            "corner. Below, Your plan (open plan, Saved plans, New Plan, New Plan from this import, Settings, and "
            "three other plans) and Views (Overview, Before/after, Location labels).")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" width="1440" height="900" role="img" '
            f'aria-labelledby="t d"><title id="t">{title}</title><desc id="d">{desc}</desc>\n{DEFS}\n'
            f'<rect x="0" y="0" width="1440" height="900" fill="{GROUND}"/>\n{body}\n</svg>\n')


if __name__ == "__main__":
    out = os.path.join(HERE, "L2-step-cards.svg")
    with open(out, "w") as f:
        f.write(make())
    print("wrote", out)
