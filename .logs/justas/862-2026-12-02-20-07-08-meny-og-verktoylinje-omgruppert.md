# Meny og verktøylinje omgruppert

## 2026-12-02 kl. 20:07 — Justas

### Oppgave
Justas ba om at Overview og Before/after flyttes ved siden av CAT og LBL i menyen (launcheren), og at funksjonene grupperes i denne rekkefølgen: Locations, Best locations, Recommendations, Categories, Pick groups, Parts, Move list.

### Plan
- To ting var uklare, og jeg spurte før jeg endret noe. Justas svarte: Categories skal bare stå i den øverste raden (ikke også som stor boks nederst), og den mørke stegbaren i verktøylinja skal følge samme rekkefølge som menyen.
- Stegene defineres ett sted (`frontend/lib/view-state/steps.ts`) og brukes av menyen, stegbaren, «sist åpnet visning» og backendens plan-sammendrag. Jeg endret definisjonen der og lot resten følge etter.
- Oppdatere enhetstester, e2e, README og planleggingsdokumentene, og kjøre hele e2e-porten i fire nettlesere.
- Forrige økt om menyen: [871 launcher-rec-kolonne-uten-handlinger](871-2026-11-29-08-15-16-launcher-rec-kolonne-uten-handlinger.md).

### Resultat
Commit `57c5775` på `main`, pushet (se «Commit og push» nederst i Resultat).

**Hva brukeren ser**
- Menyen (rutenettknappen eller `Ctrl+K`) har sju nummererte kolonner: 1 LOC Locations, 2 BST Best locations, 3 REC Recommendations, 4 CAT Categories, 5 GRP Pick groups, 6 PRT Parts, 7 MOV Move list.
- De store boksene ved siden av Keyboard-boksen er nå OVR Overview, B/A Before/after og LBL Location labels (CAT er flyttet opp til kolonnene).
- Stegbaren i verktøylinja viser de samme sju stegene i samme rekkefølge og med samme nummer. Smal skjerm: «Step 3 of 7 · Recommendations».
- Overview og Before/after er ikke lenger steg. På de sidene er ingen steg markert i stegbaren. De åpnes fra menyen (boksene, eller søk «overview» / «before»). En ny plan åpner fortsatt på Overview.
- Category check-siden markerer Categories som gjeldende steg.
- Categories-kolonnen har ingen «Done»-tilstand, fordi kategorireglene deles av alle planer. Den viser teksten «Keyword rules and aisle categories» (teksten den store CAT-boksen hadde). Dette er mitt valg, se Åpne punkter.
- Søk i menyen: «CAT», «category» og «keyword rules» finner Categories under Steps (før under Actions). OVR og B/A står under Actions, som LBL.
- Sist åpnet visning: Categories huskes nå (med fanen), og Overview og Before/after huskes fortsatt.

**Kode**
- `frontend/lib/view-state/steps.ts`: `FLOW_STEPS` er de sju stegene i ny rekkefølge. Ny `PLAN_VIEWS` (stegene pluss Overview og Before/after) med `ViewKey`, `viewSegment`, `viewFromSegment`, `viewFromKey`. `stepFromSegment` gir nå bare steg, og `categories/check` gir `categories`.
- `frontend/lib/view-state/urls.ts`: `planStepHref` tar `ViewKey`; `planCategoriesHref` bygger på den; sist åpnet visning bruker visningene.
- `frontend/lib/launcher/index.ts`: `STEP_CODES` for de sju, søkeord for Categories-steget, `OVERVIEW_ENTRY`, `BEFORE_AFTER_ENTRY`, `PLATE_ENTRIES` (erstatter `STAGE2_ENTRIES`; `CATEGORIES_ENTRY` er fjernet), `PLATES_LABEL = "More features"` (gruppens tilgjengelige navn, før «Stage 2»), `STEP_CATEGORIES`.
- `frontend/modules/launcher/launcher.tsx`: sju kolonner (`xl:grid-cols-7`), `PlatesBand`.
- `frontend/components/common/app-shell/flow-bar.tsx` og `toolbar.tsx`: bare kommentarer og en type.
- Backend `backend/swp/domain/views/summary.py`: `steps` i plan-sammendraget er de sju stegene i ny rekkefølge. `categories` er aldri avkrysset og har ingen telling; `overview` og `before-after` er ute. `frontend/lib/api/schema.ts` er generert på nytt (`npm run gen:api`).
- Tester: `frontend/tests/launcher.test.tsx`, `components.test.tsx`, `move-list.test.tsx`, `view-state.test.ts`; `backend/tests/domain/test_plan_summary.py`, `backend/tests/app/test_plan_summary.py`.
- E2E: stegnummer og rekkefølge i 13 spec-filer; ny hjelper `openPlate(page, "OVR" | "B/A" | "LBL")` i `frontend/e2e/support/launcher.ts` for sidene som ikke lenger har lenke i stegbaren.

**Dokumenter**
- `README.md`: demosteg 10 (Before/after åpnes fra menyen) og 12 (Categories åpnes fra verktøylinja).
- `EXPERIENCE.md`: nytt avsnitt «Flow order (user decision 2026-12-02)», tabellen over sider, Flow bar- og Launcher-radene, «Step 3 of 7». `DESIGN.md`: Launcher-komponenten. `epics.md`: UX-DR6 og UX-DR7.
- Ikke endret: mockupen `features-menu.svg`, brukerreisene og akseptkriteriene i de gamle historiene (Story 1.4 og 6.5) viser fortsatt åtte steg. `EXPERIENCE.md` og `DESIGN.md` sier det uttrykkelig.

**Verifisert**
- `npm run test:web`: 875 bestått. `npm run test:py`: 1364 bestått, 2 hoppet over (som før).
- `npm run typecheck`, `npm run lint`, `npm run lint:py`, `ruff format --check`, `npm run lint:imports` og `npm run trace`: rene.
- `npm run e2e` (chromium, firefox, msedge, webkit): 656 bestått, 0 feilet, 0 flaky, 0 hoppet over.
- Skjermbilder av menyen (1440 og 1100 px bred) og verktøylinja på Overview sett over: sju kolonner i riktig rekkefølge, tre bokser ved Keyboard-boksen.

**Commit og push (kl. 20:08):** Justas ba meg committe og pushe. Koden, testene, README og dokumentene er commit `57c5775` (33 filer); `c6c04ea..57c5775` er pushet til `main` sammen med loggcommiten `2ac8762`. Ingen CI-kjøring startet for pushen: GitHub Actions hadde «major outage» på githubstatus.com da jeg sjekket (ca. 20:11), og API-et viste 0 kjøringer for `57c5775` omtrent tre minutter etter pushen. Lokalt er alt CI kjører grønt, se «Verifisert».

**Bekreftet av Justas (kl. 20:15):** Justas skrev «everything works fine» etter pushen. Jeg leser det som at omgrupperingen er godtatt slik den er, også teksten «Keyword rules and aisle categories» under Categories (min tolkning: teksten ble ikke nevnt særskilt). Lukker det punktet i `issues.md`. CI hadde fortsatt ikke startet kl. 20:15.

**CI (kl. 20:27):** Justas ba meg fikse det siste åpne punktet. Loggcommiten `dd24cfe` ble pushet først (Justas ba om det). GitHub Actions var oppe igjen, men pushene under nedetiden hadde ikke gitt noen kjøring, så jeg startet CI manuelt med `gh workflow run CI --ref main`. Kjøring 46949773215 på `dd24cfe` (som inneholder `57c5775`) er grønn i alle fire jobber: Python på SQLite, `tests/app` på Postgres 17, frontend og Playwright i Chromium. Lukker CI-punktet i `issues.md`.

### Åpne punkter
Ingen.
