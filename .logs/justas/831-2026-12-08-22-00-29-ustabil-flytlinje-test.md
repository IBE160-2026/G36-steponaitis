# Ustabil flytlinje-test

## 2026-12-08 kl. 22:00 — Justas

### Oppgave
Justas ba om å pushe loggen fra den fulle e2e-kjøringen og rette den ustabile e2e-testen `uj1 ux_dr5 the flow bar keeps its place while the plan plate loads` (`frontend/e2e/plan-overview.spec.ts`). Testen hadde feilet én gang under parallell last, med Move list 14 px til venstre.

### Plan
- Feilen kom ikke fra plateplassen: den er fast 240 px (`PLATE_SLOT_CLASS`).
- Produktnavnet i verktøylinja bruker webfonten Barlow Semi Condensed 700. Reserveskriftene (Arial Narrow, Helvetica Neue) er bredere. Kommer fonten sent, byttes skriften etter første måling, og alt til høyre flytter seg mot venstre.
- Rettelse: vent på `document.fonts.ready` før begge målingene. Liten testendring, gjort direkte uten bmad-build.

### Resultat
- Push `2ac4ca8..b4a7844` (loggen fra den fulle e2e-kjøringen).
- Commit `8edde07`: testen venter på `document.fonts.ready` før målingen før og etter at platen kommer.
- Sjekk: `npm run e2e -- plan-overview -g "flow bar keeps its place" --repeat-each=10` ga 40 bestått, 10 i hver av de fire nettleserne. ESLint og tsc er rene.
- Lukket punktet om den ustabile testen i `issues.md`.

### Åpne punkter
Ingen.
