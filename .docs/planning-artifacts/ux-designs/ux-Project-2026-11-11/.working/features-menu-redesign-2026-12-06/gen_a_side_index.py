"""Features menu redesign, direction A: "Side index" (2026-12-06).

The launcher as a narrow sheet from the left edge, under the graphite toolbar, over a lightly
dimmed Recommendations page. Run: python3 gen_a_side_index.py (writes A-side-index.svg here).

a_defs.svgfrag (fonts, glyphs, icon set, patterns) and a_page.svgfrag (the Recommendations page
behind the menu) were copied once from ../../mockups/features-menu.svg, so this script does not
depend on that file changing. Synthetic demo data only, consistent with the current mockup.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))

# Tokens (DESIGN.md frontmatter)
INK, INK2, INK3, INK_DIS = "#1B1E22", "#4A5058", "#6B717A", "#8A9097"
GROUND, SURF, BORDER, HAIR, TINT = "#EEEDE8", "#FFFFFF", "#D6D4CD", "#E6E4DE", "#F3EFFD"
PANEL = "#F7F6F2"
ON_NAV, MUTED_D = "#D5D9DD", "#9AA1A8"
LB = "lb w7"

SHEET_W = 420
PAD = 20
X0, X1 = PAD, SHEET_W - PAD  # content edges


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, s, size, fill=INK, cls="b w4", anchor=None, extra=""):
    a = f' text-anchor="{anchor}"' if anchor else ""
    return f'<text x="{x}" y="{y}" class="{cls}" font-size="{size}" fill="{fill}"{a}{extra}>{esc(s)}</text>'


def rect(x, y, w, h, fill, rx=0, stroke=None, sw=1, extra=""):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"{s}{extra}/>'


def icon(name, x, y, size=18, color=INK):
    return f'<use href="#{name}" x="{x}" y="{y}" width="{size}" height="{size}" stroke="{color}" color="{color}"/>'


def tw(s, size, cls="b w4"):
    """Rough text width, for layout only."""
    k = 0.47 if "lb" in cls else (0.57 if ("w6" in cls or "w7" in cls) else 0.53)
    return len(s) * size * k


def keycap(x, y, label):
    w = max(22, tw(label, 12, LB) + 14)
    return (rect(x, y, w, 22, SURF, 4, INK_DIS, 1)
            + rect(x + 1, y + 19, w - 2, 2, INK_DIS, 1, extra=' fill-opacity="0.5"')
            + t(x + w / 2, y + 15.5, label, 12, INK, LB, "middle")), w


def code_tag(x, y, code):
    w = 34
    return rect(x, y, w, 20, "none", 3, INK, 1.2) + t(x + w / 2, y + 14.5, code, 12.5, INK, LB, "middle")


# ------------------------------------------------------------------ toolbar (7-step flow bar)
FLOW = [("Locations", "done"), ("Best locations", "done"), ("Recommendations", "current"),
        ("Categories", "todo"), ("Pick groups", "todo"), ("Parts", "todo"), ("Move list", "todo")]


def toolbar():
    o = ['<rect x="0" y="0" width="1440" height="64" fill="url(#louvre)"/>',
         '<line x1="0" y1="63.5" x2="1440" y2="63.5" stroke="#121416" stroke-width="1"/>']
    # product mark + name
    o.append('<g><rect x="22" y="17" width="30" height="30" rx="2" fill="#F0B323"/>'
             '<rect x="22" y="17" width="30" height="3.5" rx="1.5" fill="#000" fill-opacity="0.22"/>'
             '<rect x="25" y="26" width="24" height="13" rx="1" fill="#fff"/>'
             '<use href="#g-med" x="32.5" y="28" width="9" height="9"/></g>')
    o.append(t(62, 29, "Smart Warehouse", 15, "#fff", LB) + t(62, 46, "Planner", 15, "#fff", LB))
    # plan plate
    o.append(rect(186, 11, 214, 42, SURF, 3) + rect(186, 11, 6, 42, INK))
    o.append(t(202, 29, "Spring re-slot 2026", 15, INK, LB))
    o.append(t(202, 45, "Data as of 2026-09-30 · round 1", 11.5, INK2, "b w5"))
    o.append(icon("i-chev-d", 376, 22, 16, INK2))
    # flow bar
    bx, bw = 416, 881
    o.append(rect(bx, 13, bw, 38, "#16191C", 7, "#3A4046", 1))
    widths = [14 + 6 + (tw(n, 13, "b w6") + 6 if s == "current" else tw(n, 13, "b w5") * 0.93) for n, s in FLOW]
    gap = (bw - 24 - sum(widths)) / (len(FLOW) - 1)
    x = bx + 12
    for i, ((name, state), w) in enumerate(zip(FLOW, widths)):
        cx = x + 7
        if state == "current":
            o.append(rect(x - 6, 17, w + 14, 30, SURF, 5))
            o.append(f'<circle cx="{cx}" cy="32" r="7" fill="none" stroke="{INK}" stroke-width="1.2"/>')
            o.append(t(cx, 35.85, str(i + 1), 11, INK, LB, "middle"))
            o.append(t(cx + 13, 36.5, name, 13, INK, "b w6"))
        elif state == "done":
            o.append(f'<circle cx="{cx}" cy="32" r="7" fill="{ON_NAV}"/>')
            o.append(icon("i-check", cx - 5.04, 26.96, 10.08, INK))
            o.append(t(cx + 13, 36.5, name, 13, ON_NAV, "b w5"))
        else:
            o.append(f'<circle cx="{cx}" cy="32" r="7" fill="none" stroke="{MUTED_D}" stroke-width="1.2"/>')
            o.append(t(cx, 35.85, str(i + 1), 11, MUTED_D, LB, "middle"))
            o.append(t(cx + 13, 36.5, name, 13, ON_NAV, "b w5"))
        x += w + gap
    # launcher button, pressed (white) while the sheet is open
    o.append(rect(1334, 14, 36, 36, SURF, 6) + icon("i-menu", 1343, 23, 18, INK))
    o.append(f'<circle cx="1398" cy="32" r="17" fill="#E3E6E9"/>' + t(1398, 37, "JS", 13, INK, LB, "middle"))
    return "".join(o)


# ------------------------------------------------------------------ the sheet
STEPS = [
    # code, name, state, right-hand state text, lines under the name
    ("LOC", "Locations", "done", "Done", ["2,000 locations"]),
    ("BST", "Best locations", "done", "Done", ["174 best · 7 empty"]),
    ("REC", "Recommendations", "current", "You are here", ["Round 1 · 15 to apply", "1 outdated · 31 no space"]),
    ("CAT", "Categories", "rules", "All plans", ["Keyword rules and aisle categories"]),
    ("GRP", "Pick groups", "todo", "Not done yet", ["214 pick groups"]),
    ("PRT", "Parts", "todo", "Not done yet", ["1,545 parts · 142 fast-moving"]),
    ("MOV", "Move list", "output", "Output", ["3 moves · 1 round"]),
]

OTHER_PLANS = [
    ("Autumn count 2026", "2026-08-31 · round 2"),
    ("Aisle A trial", "2026-09-30 · round 1"),
    ("Winter re-slot 2025", "2025-12-31 · round 3"),
]

ENTRIES = [("SAV", "Saved plans"), ("NEW", "New Plan"), ("NEW", "From this import"), ("SET", "Settings")]

VIEWS = [("OVR", "Overview", 112), ("B/A", "Before/after", 120), ("LBL", "Location labels", 132)]

DISC_X = 40


def section_head(y, label, right=None):
    o = t(X0, y, label, 12, INK3, LB, extra=' letter-spacing="1.3"')
    if right:
        o += t(X1, y, right, 11.5, INK3, "b w5", "end")
    return o


def disc(cx, cy, n, state):
    r = 13
    if state == "done":
        return (f'<circle cx="{cx}" cy="{cy}" r="{r + 3}" fill="{SURF}"/>'
                f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{INK}"/>'
                + icon("i-check", cx - 7.5, cy - 7.5, 15, "#fff"))
    if state == "current":
        return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{INK}"/>'
                + t(cx, cy + 5, str(n), 14, "#fff", LB, "middle"))
    ring = INK if state != "output" else INK3
    dash = ' stroke-dasharray="3 2.4"' if state == "output" else ""
    return (f'<circle cx="{cx}" cy="{cy}" r="{r + 3}" fill="{SURF}"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{SURF}" stroke="{ring}" stroke-width="1.5"{dash}/>'
            + t(cx, cy + 5, str(n), 14, INK if state != "output" else INK2, LB, "middle"))


def sheet():
    o = []
    top = 64
    # dim the page on the right only lightly; the sheet itself with a soft shadow to the right
    o.append(rect(SHEET_W, top, 1440 - SHEET_W, 900 - top, INK, extra=' fill-opacity="0.28"'))
    o.append(f'<g filter="url(#sheet)">{rect(0, top, SHEET_W, 900 - top, SURF)}</g>')
    o.append(rect(SHEET_W - 1, top, 1, 900 - top, BORDER))

    # header: the open plan as the index card's title, and a close button
    o.append(t(X0, 100, "Spring re-slot 2026", 22, INK, LB))
    o.append(t(X0, 119, "Data as of 2026-09-30 · uploaded 2026-10-02 · round 1", 11.5, INK2, "b w5"))
    o.append(rect(X1 - 32, 78, 32, 32, SURF, 6, BORDER, 1) + icon("i-x", X1 - 25, 85, 18, INK))

    # search field, focused (on-paper focus ring: 2px white gap, 2px ink ring) with the caret
    sy, sh = 136, 40
    o.append(rect(X0 - 4, sy - 4, X1 - X0 + 8, sh + 8, "none", 9, INK, 2))
    o.append(rect(X0, sy, X1 - X0, sh, SURF, 6, INK_DIS, 1))
    o.append(icon("i-search", X0 + 12, sy + 11, 18, INK2))
    o.append(rect(X0 + 39, sy + 10, 1.5, 20, INK))
    o.append(t(X0 + 44, sy + 25, "Search features, actions and plans", 13.5, INK3))
    k1, w1 = keycap(0, 0, "Ctrl")
    k2, w2 = keycap(0, 0, "K")
    kx = X1 - 9 - w1 - 4 - w2
    o.append(keycap(kx, sy + 9, "Ctrl")[0] + keycap(kx + w1 + 4, sy + 9, "K")[0])
    o.append(icon("i-info", X0, sy + sh + 10, 15, INK3))
    o.append(t(X0 + 21, sy + sh + 22, "Actions such as Undo last move are found by typing.", 12, INK2))

    # flow: seven steps on a vertical track
    y = 224
    o.append(section_head(y, "FLOW", "Step 3 of 7"))
    y += 12
    rows = []
    for i, (code, name, state, right, lines) in enumerate(STEPS):
        h = 68 if state == "current" else 48
        rows.append((y, h))
        y += h
    centers = [ry + (24 if STEPS[i][2] == "current" else 19) for i, (ry, rh) in enumerate(rows)]
    cur = 2
    # track: solid ink through the done steps to You are here, dashed after
    o.append(f'<path d="M{DISC_X} {centers[0]} V{centers[cur]}" stroke="{INK}" stroke-width="2.5"/>')
    o.append(f'<path d="M{DISC_X} {centers[cur]} V{centers[-1]}" stroke="{INK3}" stroke-width="1.6" stroke-dasharray="4 4"/>')
    for i, ((code, name, state, right, lines), (ry, rh), cy) in enumerate(zip(STEPS, rows, centers)):
        if state == "current":
            o.append(rect(X0 - 8, ry + 1, X1 - X0 + 16, rh - 2, TINT, 4, INK, 1.5))
        else:
            # hairline between rows, starting after the track
            o.append(rect(70, ry + rh - 0.5, X1 - 70, 1, HAIR) if i < len(STEPS) - 1 and STEPS[i + 1][2] != "current" else "")
        o.append(disc(DISC_X, cy, i + 1, state))
        base = cy + 5
        o.append(t(70, base, code, 13.5, INK, LB))
        o.append(t(106, base, name, 14, INK, "b w6" if state != "current" else "b w7"))
        if state == "current":
            tag_w = 84
            o.append(rect(X1 - tag_w, cy - 11, tag_w, 22, SURF, 3, INK, 1.5))
            o.append(t(X1 - tag_w / 2, cy + 4, right, 11.5, INK, "b w7", "middle"))
        else:
            col = INK2 if state == "done" else INK3
            o.append(t(X1, base, right, 11.5, col, "b w5", "end"))
        for j, line in enumerate(lines):
            strong = state == "current" and j == 0
            o.append(t(106, base + 17 + 16 * j, line, 12 if not strong else 12.5,
                       INK if strong or state == "done" else INK2, "b w7" if strong else "b w5"))
    y = rows[-1][0] + rows[-1][1] + 10

    # plan views: three small plates
    o.append(rect(X0, y, X1 - X0, 1, HAIR))
    y += 22
    o.append(section_head(y, "PLAN VIEWS"))
    y += 10
    x = X0
    for code, name, w in VIEWS:
        o.append(rect(x, y, w, 50, SURF, 4, BORDER, 1.4))
        o.append(t(x + 12, y + 23, code, 22, INK, LB))
        o.append(t(x + 12, y + 41, name, 12.5, INK, "b w6"))
        x += w + 8
    y += 50 + 14

    # other plans + SAV / NEW / SET
    o.append(rect(X0, y, X1 - X0, 1, HAIR))
    y += 22
    o.append(section_head(y, "OTHER PLANS", "Shared by all users"))
    y += 8
    for name, meta in OTHER_PLANS:
        o.append(icon("i-file", X0, y + 5, 16, INK2))
        o.append(t(X0 + 24, y + 18, name, 13.5, INK, "b w6", extra=' text-decoration="underline"'))
        o.append(t(X1, y + 18, meta, 11.5, INK3, "b w5", "end"))
        y += 25
    y += 6
    cw = (X1 - X0 - 8) / 2
    for k, (code, name) in enumerate(ENTRIES):
        cx = X0 + (k % 2) * (cw + 8)
        cy = y + (k // 2) * 34
        o.append(rect(cx, cy, cw, 28, PANEL, 4, BORDER, 1))
        o.append(code_tag(cx + 6, cy + 4, code))
        o.append(t(cx + 48, cy + 18.5, name, 13, INK, "b w6"))
    return "".join(o), y + 62


def main():
    defs = open(os.path.join(HERE, "a_defs.svgfrag")).read()
    page = open(os.path.join(HERE, "a_page.svgfrag")).read()
    extra_defs = ('<filter id="sheet" x="-10%" y="-5%" width="130%" height="110%">'
                  '<feDropShadow dx="6" dy="0" stdDeviation="9" flood-color="#1B1E22" flood-opacity="0.22"/></filter>')
    body, bottom = sheet()
    assert bottom <= 890, f"sheet content runs to {bottom}px"
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" width="1440" height="900" role="img" '
        'aria-labelledby="t d"><title id="t">Smart Warehouse Planner — Features menu A: Side index</title>'
        '<desc id="d">Redesign direction A for the launcher: a 420px sheet slides in from the left under the '
        'toolbar over a lightly dimmed Recommendations page. Top: the open plan and a focused search field '
        '(actions are found by search only). Then the seven flow steps on a vertical track with state and live '
        'counts, Recommendations marked You are here; then the plan views OVR, B/A and LBL as small plates; then '
        'the other saved plans with SAV, NEW and SET. No Keyboard box.</desc>\n'
        f'<defs>\n{defs}{extra_defs}\n</defs>\n'
        f'{rect(0, 0, 1440, 900, GROUND)}\n{page}'
        f'{toolbar()}\n{body}\n</svg>\n'
    )
    out = os.path.join(HERE, "A-side-index.svg")
    with open(out, "w") as f:
        f.write(svg)
    print("wrote", out, "content bottom", bottom)


if __name__ == "__main__":
    main()
