# Pick groups: ny sidetittel og delenes lokasjoner

## 2026-11-28 kl. 22:12 — Justas

### Oppgave
Justas ba om to endringer på siden man kommer til via «Pick groups»: overskriften skal være «Overview of parts often picked together», og tabellen skal vise lokasjonen til del A og del B i stedet for gangen (aisle).

### Plan
- Backend: `GET /api/plans/{id}/pick-groups` sender hver dels `current_location` (samme `LocationRef` som Parts-visningen bruker); `aisle` og `same_aisle` beholdes.
- Frontend: ny overskrift, kolonnene «Location of part A» og «Location of part B» med lokasjonskoden.
- Oppdatere enhetstester og e2e-spesifikasjoner, og kjøre hele e2e-porten i hovedøkten.
- Forrige økt samme dag: [873 import-date-range](873-2026-11-28-19-19-22-import-date-range.md).

### Resultat
Commit `af757b6` (pushet, se nederst i Resultat).

- `backend/swp/domain/views/pick_groups.py`: `PickGroupPart` har fått `current_location: LocationRef | None`. Lokasjonen er delens nåværende lokasjon i planleggingskopien (den med mest beholdning), altså den samme som gangen ble hentet fra før.
- `frontend/lib/api/schema.ts` er generert på nytt med `npm run gen:api`.
- `frontend/modules/pick-groups/pick-groups-page.tsx`: overskriften er «Overview of parts often picked together»; kolonnene «Aisle of part A/B» er erstattet med «Location of part A/B» som viser lokasjonskoden (f.eks. `D-05-01-02`), eller «No current location».
- Uendret med vilje: stegnavnet «Pick groups» i navigasjonen, tabellens tilgjengelige navn «Pick groups», tellelinjen («10 pick groups») og kolonnen «Same aisle».
- Tester: `test_fr20_current_location_from_planning_copy` (domene), API-testen sjekker det nye feltet, `frontend/tests/pick-groups.test.tsx` og e2e-spesifikasjonene `pick-groups`, `sm2-flow`, `views-follow-planning-copy` og `user-journeys` (uj6) følger ny overskrift og lokasjonskolonner.

Verifisert: `npm test` (pytest 1268 bestått, 2 hoppet over; Vitest 796 bestått), `npm run lint:py`, `ruff format --check`, `npm run lint:imports`, `npm run typecheck`, `npm run lint` og `npm run trace` er rene. `npm run e2e` (chromium, firefox, msedge): 456 bestått, 0 feilet, 0 flaky, 0 hoppet over.

**Planleggingsdokumentene (kl. 22:20):** Justas ba meg oppdatere dem. PRD FR-20, `EXPERIENCE.md` (Pick groups-raden i informasjonsarkitekturen og UJ-6), `epics.md` (FR-20, UX-DR29 og kriteriene i Story 2.5) og `epic-2-context.md` sier nå «current location» i stedet for gang, og nevner overskriften «Overview of parts often picked together». `spec-2-5-pick-groups-table.md` er ikke endret, den er historikken for hvordan Story 2.5 ble bygget. Lukker punktet om planleggingsdokumentene i `issues.md`.

**Commit, push og CI (kl. 22:35):** Justas ba meg committe og pushe. Kode og dokumenter er commit `af757b6`; `74c56d6..af757b6` er pushet til `main`. CI-kjøring 46191620187 startet omtrent ni minutter etter pushen og er grønn i alle fire jobber: Python på SQLite, `tests/app` på Postgres 17, frontend og Playwright i Chromium.

**Andre lokasjoner i tabellen (kl. 22:57):** Justas ba meg løse det åpne punktet. Commit `6ee4691` (pushet, se under).

- `backend/swp/domain/views/pick_groups.py`: `PickGroupPart` har fått `other_locations: list[LocationRef]`, delens andre lokasjoner med beholdning i lokasjonskode-rekkefølge (samme `other_locations` som Parts-visningen bruker). `same_aisle` følger fortsatt bare de nåværende lokasjonene.
- `frontend/modules/pick-groups/pick-groups-page.tsx`: lokasjonscellen viser nåværende lokasjon først, og for en del med flere lokasjoner en andre linje «Other locations: H-17-01-02» (entall «Other location: …» ved én). Kolonneoverskriftene er uendret.
- `frontend/lib/api/schema.ts` generert på nytt. Eksempeldataene har to slike deler i pick groups (`8691429` og `4198436`), så e2e ser linjen i praksis.
- Tester: `test_fr20_other_locations_from_planning_copy` (domene, med en konstruert pick group for `1200` siden fasiten ikke har noen flerlokasjonsdel i en pick group), API-testen, `fr20_other_locations_under_the_current_location` (Vitest) og e2e (`pick-groups` teller linjene mot API-et; `user-journeys` og `views-follow-planning-copy` leser nåværende lokasjon via `data-current-location`).
- PRD FR-20, `EXPERIENCE.md`, `epics.md` og `epic-2-context.md` nevner de andre lokasjonene.

Verifisert: `npm run test:py` 1269 bestått, 2 hoppet over; `npm run test:web` 797 bestått; `npm run lint:py`, `ruff format --check`, `npm run lint:imports`, `npm run typecheck`, `npm run lint` og `npm run trace` rene; `npm run e2e` (chromium, firefox, msedge) 456 bestått, 0 feilet, 0 flaky, 0 hoppet over. Lukker punktet om andre lokasjoner i `issues.md`.

**Commit, push og CI (kl. 23:10):** Justas ba meg committe og pushe. Commit `6ee4691`; `af757b6..6ee4691` er pushet til `main` (med loggcommitene `a6e20a9` og `4164c7f`). CI-kjøring 46194301888 er grønn i alle fire jobber: Python på SQLite, `tests/app` på Postgres 17, frontend og Playwright i Chromium.

### Åpne punkter
Ingen.
