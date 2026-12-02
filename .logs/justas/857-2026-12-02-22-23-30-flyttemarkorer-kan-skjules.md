# Flyttemarkører på Locations-veggen kan velges og skjules

## 2026-12-02 kl. 22:23 — Justas

### Oppgave
Justas ba om at det i Locations skal gå an å velge hvilke merker som vises på veggen. Deler får et merke når anbefalinger kjøres eller deler flyttes fra kategorisjekken: et tall eller bokstaven «M». Ved siden av «Open as list» skal det være en knapp der merkene kan velges, eller slås helt av.

### Plan
- Filtrere flyttene i felles veggkode (`AisleWall`), slik at markør, løftet kasse, stiplet mål og omriss forsvinner sammen.
- En menyknapp ved siden av Open as list (samme menytype som Label type), med valget lagret per plan i nettleseren.
- Tester (Vitest og e2e i fire nettlesere), dokumenter, portene.
- Ingen spec: gjort direkte, som de siste øktene.

Tolkninger jeg (Claude) valgte uten å spørre (står som åpent punkt):
- Fire typer i stedet for to: Recommendations (tallene; «to decide» og «kept in place»), Applied moves (haken), Manual moves («M») og Outdated recommendations (det grå tallet).
- En type som er slått av, tegnes ikke i det hele tatt: heller ikke den løftede kassen, det stiplede målet eller omrisset, og cellens navn nevner ikke flyttet.
- Det valgte flyttet tegnes alltid, slik at et flytt valgt i skuffen eller fra en lenke fortsatt viser hvor det går.
- Valget gjelder per plan i denne nettleseren, ikke for alle planer.
- Knappen heter «Move markers», fordi «marks» i verktøyet allerede betyr best-location marks (lenken ved siden av).
- Bare veggen i One aisle berøres. Whole warehouse, Open as list, veggutsnittene i Recommendations og merkeveggen i Best locations er som før.

### Resultat
Committet som `9a3f184` og pushet til `origin/main` etter at Justas skrev «commit and push».

- **Knappen:** «Move markers ▾» (tertiær, som Open as list) står mellom Open as list og Edit best-location marks. Menyen har fire avkrysningsvalg, hvert ved siden av sin ekte markør, deretter «Show all» og «Hide all» og linjen «The selected move is always shown.» Menyen står åpen mens typer slås av og på. Ny fil `frontend/modules/locations/marker-menu.tsx`.
- **Knappen sier hva som vises:** «Move markers», «Move markers (2 of 4)» eller «Move markers (off)».
- **Lagring:** `swp:plan:<id>:wall-markers` i localStorage, `{hidden: [...]}`. Ingenting lagret, sperret lagring eller ugyldig innhold viser alle markører. Ny fil `frontend/modules/locations/marker-choice.ts`.
- **Felles veggkode:** `MarkerGroup`, `markerGroup` og `shownMoves` i `frontend/components/common/wall/moves.ts`, `hiddenMarkers` på `AisleWall`, og `MoveMarkerSwatch` i `moves-layer.tsx`.
- **Uendret:** planen, antall flytt på gangfanen og skuffen «Moves touching aisle» (den lister fortsatt alle flytt).
- **Rettet samtidig, ikke bedt om:** markøren for et anvendt flytt (haken) er nå en rund brikke, slik `DESIGN.md` `move-marker` sier. Den ble tegnet som en bred pille fordi bredden fulgte ordet «applied». Det gjelder også veggen og veggutsnittene.
- **Tester:** fem nye Vitest-tester i `frontend/tests/wall-moves.test.tsx` (`fr42_marker_groups_…`, `fr42_hidden_marker_groups_…`, `fr42_the_selected_move_is_drawn_…`, `fr42_move_markers_button_…`, `fr42_hidden_marker_kinds_are_kept_per_plan_…`), en påstand om runde brikker i `uxdr44_wall_markers_by_status`, og e2e-testen `uj1 fr42 the Move markers menu chooses which markers the wall draws and remembers the choice`.
- **Dokumenter:** FR-42 i `prd.md` med linje i `.memlog.md`, «Move markers» i `EXPERIENCE.md` med linje i `.memlog.md`, FR-42-linjen og Story 10.4 i `epics.md`.
- **Verifisert før commit:** `npm run test:web` 883 av 883; ESLint, tsc og `npm run trace` rene; den nye e2e-testen besto i chromium, firefox, msedge og webkit. Skjermbildet av den åpne menyen er sett med øynene (før brikken for anvendt flytt ble gjort rund).
- **Ikke ferdig da det ble pushet:** hele e2e-porten (`npm run e2e`, 664 tester i fire nettlesere) kjørte fortsatt, og CI-kjøring 46973801196 på `9a3f184` sto i kø.
- **Ikke kjørt:** `npm run test:py` og ruff; ingen backend-fil er endret.

### Åpne punkter
- Justas bekrefter eller endrer tolkningene: fire typer, at en skjult type også tar med seg løftet kasse og stiplet mål, at valget gjelder per plan, og navnet «Move markers».
- Hele e2e-porten og CI for `9a3f184` var ikke ferdige da det ble pushet; resultatet må kontrolleres.

## 2026-12-02 kl. 22:26 — Justas

### Oppgave
Justas meldte tilbake etter at Move markers var pushet: «all works good. push it».

### Plan
- Lukke punktet som ventet på Justas' bekreftelse, og pushe loggcommiten.

### Resultat
- **Bekreftet av Justas i økten:** «all works good». Min lesning (Claude): det dekker tolkningene som ventet på ham, og alt beholdes som bygget: fire typer, at en skjult type også tar med seg løftet kasse og stiplet mål, at valget gjelder per plan, og navnet «Move markers». Han kommenterte ikke den runde brikken for anvendt flytt særskilt.
- Punktet er lukket i `issues.md`.
- Loggcommitene pushes til `origin/main` etter at Justas skrev «push it».
- **Status da dette ble skrevet:** hele e2e-porten hadde 147 av 664 bestått og ingen feilet; CI-kjøring 46973801196 på `9a3f184` var i gang. Ingen av dem var ferdige.

### Åpne punkter
- Fortsatt åpent: hele e2e-porten og CI for `9a3f184` må kontrolleres når de er ferdige.

## 2026-12-02 kl. 22:50 — Justas

### Oppgave
Justas ba om å få kontrollert resultatet av e2e-porten og CI for Move markers.

### Plan
- Lese loggen fra `npm run e2e` og `gh run list --branch main`, og lukke punktet i `issues.md`.

### Resultat
- **E2e-porten:** `npm run e2e` ga 664 bestått, 0 feilet, 0 ustabile og 0 hoppet over i chromium, firefox, msedge og webkit (27,4 min). Kjøringen startet etter siste kodeendring, altså på treet som ble committet som `9a3f184`.
- **CI:** kjøring 46973801196 på `9a3f184` og kjøring 46974420817 på `bd0940c` er begge grønne.
- **Sett med øynene:** skjermbildet av den åpne menyen fra portkjøringen viser den runde brikken for anvendt flytt, både i menyen og på veggen.
- Punktet er lukket i `issues.md`. Denne loggcommiten er ikke pushet.

### Åpne punkter
- Ingen.
