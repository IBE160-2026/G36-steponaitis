# Dra for å markere flere lokasjoner (Best locations)

## 2026-11-29 kl. 21:26 — Justas

### Oppgave
Justas ba om at **Single location** i Best locations-steget skal kunne brukes på to måter: klikke på én lokasjon om gangen som i dag, eller klikke og dra markøren i en hvilken som helst retning for å markere flere lokasjoner på én gang. Målet er at markeringen skal gå mye raskere. Etterpå ba han om commit og push.

### Plan
- Kartlegge markeringen på veggen: `modules/best-locations/marking-wall.tsx` gir veggens rutenett (`components/common/wall/wall-grid.tsx`) en `marking`-binding; hvert klikk sender én `set_best_mark` / `remove_best_mark`.
- Ett drag skal lagres som én endring. Det fantes ingen kommando for flere merker, og N kommandoer etter hverandre ville gitt N lagringer, N versjoner og N toaster. Derfor to nye kommandoer på serveren: `set_best_marks` og `remove_best_marks`.
- Draget tegnes som en boks fra trykkpunktet til pekeren (alle retninger) og dekker alle lokasjoner boksen berører. Draget gjør det et klikk på den første cellen gjør: starter det på en lokasjon uten eget merke, markerer det de dekkede lokasjonene uten eget merke; starter det på en lokasjon med eget merke, fjerner det merkene.
- Geometrien som rene funksjoner (Vitest har ikke DOM), selve draget testet i nettleser (Playwright).
- Oppdatere PRD, UX, arkitektur, epics og README, og kjøre alle portene.
- Forrige økt: [867 veggdialog-safari-og-show-recommendation](867-2026-11-29-16-53-19-veggdialog-safari-og-show-recommendation.md).

### Resultat
Commit `64fd4cc` «feat(best locations): a drag in Single location mode marks or unmarks several locations as one change» (24 filer), pushet til `main` (`87ba3a0..64fd4cc`).

Oppførsel nå (veggen i Best locations, **Single location**):
- **Klikk** og `Enter` på en celle markerer eller fjerner én lokasjon, som før.
- **Dra:** et trykk som flyttes 4 px blir et drag. En stiplet boks går fra trykkpunktet til pekeren i alle retninger, cellene draget endrer får ramme (grønn best-ramme ved markering, stiplet ramme ved fjerning), og forhåndsvisningen teller dem: «Mark 12 locations» / «Unmark 3 locations». Slipp lagrer alt som én endring (én versjon, én toast). `Esc` avbryter. Veggen ruller når pekeren er ved kanten av rulleboksen. Ingen tooltip vises under draget.
- Ved siden av modusvalget står hintet «Click a location, or drag across several.» i denne modusen.
- Som ved klikk teller ikke et gang- eller nivåmerke som lokasjonens eget merke: et drag fra en umerket celle legger lokasjonsmerker også på celler som alt er best via gang eller nivå.
- Mus og penn; berøring ruller veggen som før. Mens en endring lagres starter ikke et drag (klikk sendes heller ikke da).

Avgrensninger (bevisste valg):
- Bare veggen. Listevisningen (**Open as list**) har fortsatt **Mark** / **Unmark** per rad.
- Bare **Single location**. I **Whole aisle** og **Level** gjør et drag ingenting nytt.
- Ingen egen tastaturvariant av draget; `Enter` per celle gjør det samme uten å dra (WCAG 2.5.7).

Kode:
- Backend: `SetBestMarks` og `RemoveBestMarks` i `backend/swp/domain/commands.py` (1 til 10 000 merker, `MAX_MARKS`), håndtert i `domain/marks.py` og `domain/apply.py`. Alt eller ingenting: ett nytt merke som ikke dekker noen lokasjon avviser hele kommandoen (422). Merker som alt finnes hoppes over. Én `mark_set` / `mark_removed` per endret merke, ingen ny hendelsestype. Enkeltkommandoene bruker samme hjelpefunksjoner.
- `frontend/lib/api/schema.ts` regenerert med `npm run gen:api`.
- Ny `frontend/components/common/wall/range.ts`: `passedThreshold`, `rangeBox`, `codesInBox`, `edgeScroll`.
- `wall-grid.tsx`: `WallMarking.range` (`WallMarkRange`), trykk/drag-håndtering med lyttere på vinduet, tegning av boks og rammer, og undertrykking av klikket som følger et drag. `wall-cell.tsx`: `onPointerDown`.
- `modules/best-locations/marks.ts`: `rangeTargets`, `rangePreviewText`, `rangeCommand` (én lokasjon sender samme kommando som et klikk). `marking-wall.tsx`: `range` bare i Single location-modus, forhåndsvisning og hint. `lib/copy`: `markRangePreviewText`, `MARK_RANGE_HINT`.

Tester:
- `backend/tests/domain/test_mark_commands.py`: sju nye `test_fr21_…` (rekkefølge, no-op, alt eller ingenting, grenser 1–10 000, kodelengde) og oppdatert lukket kommandoliste. `backend/tests/app/test_commands.py`: `test_fr21_set_and_remove_several_marks_over_http_are_one_version_each`.
- `frontend/tests/best-locations-wall.test.tsx`: ti nye tester i «fr21 a drag over several locations».
- `frontend/e2e/best-locations-wall.spec.ts`: `uj1 fr21 a drag in single location mode marks or unmarks every location it covers as one change` (drag ned-høyre markerer blokken som én versjon, `Esc` avbryter, klikk virker fortsatt, drag over blandede celler markerer bare de umerkede, drag opp-venstre fra merket celle fjerner blokken, ingen drag i Whole aisle).

Dokumenter: PRD (FR-21, ny konsekvens) og `.memlog.md`; `EXPERIENCE.md` (markeringsveggen) og `.memlog.md`; `ARCHITECTURE-SPINE.md` (AD-6, kommandolisten) og `.memlog.md`; `epics.md` (FR-21, AD-6, UX-DR47, nytt akseptkriterium i Story 10.7); `epic-10-context.md`; `README.md` (demosteg 5).

Verifisert:
- `npm test`: pytest 1288 bestått, 2 hoppet over som før; Vitest 818 bestått.
- `npm run lint:py`, `ruff format --check`, `npm run lint:imports` (5 kontrakter holdt), `npm run lint`, `npm run typecheck` og `npm run trace` rene.
- Draget er sett på skjermbilder i begge tilstander (markering og fjerning).
- `npm run e2e` (chromium, firefox, msedge, webkit), 616 tester: **porten er ikke ren.** To fulle kjøringer endte begge 615 bestått og 1 feilet, med ulik test hver gang, begge i filer denne økten ikke rørte:
  - Kjøring 1 (21,1 min): `manual-move.spec.ts:192` i Chromium, `apiRequestContext.get: read ECONNRESET` på `GET /api/plans/{id}`. Besto da filen ble kjørt alene (7 av 7).
  - Kjøring 2 (23,6 min): `front-page.spec.ts:71` i WebKit, etter **Log out** sto siden på `/login` i stedet for `/`. Besto 8 av 8 med `--repeat-each=8`.
  - Den nye dragtesten besto i alle fire nettlesere i begge kjøringene. En tredje full kjøring gikk da commiten ble laget; resultatet føres under.

**Tredje e2e-kjøring (kl. 21:36):** `npm run e2e` i fire nettlesere: 616 bestått, 0 feilet, 0 flaky, 0 hoppet over (23,8 min). Porten er dermed ren for `64fd4cc`; de to enkeltfeilene i kjøring 1 og 2 kom ikke igjen.

**CI (kl. 21:47):** Justas ba meg sjekke CI. Kjøring 46306544647 (`64fd4cc`) og 46306616589 (`e6e335d`, med loggen) er grønne i alle fire jobber: Python på SQLite, `tests/app` på Postgres 17, frontend (OpenAPI-diff, ESLint, typecheck, Vitest) og Playwright i Chromium.

**Bekreftet av Justas (kl. 21:57):** Justas prøvde draget selv og skrev «all works fine». Han ba om commit og push; arbeidskopien var ren og `main` var alt pushet (`b4f6fcf`), så bare denne loggoppdateringen ble committet. CI-kjøring 46308496917 (`b4f6fcf`) er grønn.

**Undersøkelse av Log out-feilen i WebKit (kl. 22:05):** Justas ba meg undersøke hvorfor `front-page.spec.ts:71` endte på `/login` i stedet for `/`. Ingen kode er endret.
- Sporet fra feilen var borte (senere kjøringer tømmer `test-results`), så årsaken er funnet ved å lese koden og gjenskape feilen, ikke ved å lese den opprinnelige kjøringen.
- Slik virker Log out: `logOutAndLeave` (`modules/auth/user-menu.tsx`) poster logout, tømmer cachen, setter sesjonen til utlogget og kaller `router.replace("/")`. Sideverktøyet (`modules/auth/auth-guard.tsx`) holder igjen sin egen omdirigering til `/login` i `LEAVE_HOLD_MS` = 5 s mens navigasjonen til `/` er på vei. Går det 5 s uten at `/` har åpnet, sender den brukeren til `/login`.
- Gjenskapt med en midlertidig Playwright-test (slettet igjen) som forsinket én forespørsel om gangen i WebKit: forsinket logout-POST (1,5 s), forsinket `GET /api/plans` (3 s, svarer 401 etter utlogging, men spørringen er da fjernet og svaret ignoreres), forsinket sideinnlasting for `/plans` og alle API-kall 0,8 s ga alle `/`. Bare én ting ga `/login`: når innlastingen av `/` etter Log out tok over 5 s. Med 4 s forsinkelse besto testens egne steg 4 av 4; med 5,2 s og 6 s feilet de 8 av 8, og 6 av de 8 med nøyaktig gatens feilmelding (`Expected pattern: /\/$/`, `Received string: "http://localhost:3000/login"`).
- 60 gjentakelser av testen alene i WebKit besto alle. Feilen krever altså at `/` er treg, slik den kan bli når fire nettlesere kjører hele porten mot én `next start`.
- Konklusjon: ikke et kappløp i tilstanden og ikke noe særskilt for Safari. Det er den planlagte tidsgrensen på 5 s, som er like lang som testens egen ventetid på URL-en. En bruker treffer det bare hvis forsiden bruker over 5 s på å åpne etter Log out; da havner de på Log in i stedet for forsiden, og er utlogget uansett. At dette var årsaken i gate-kjøringen er sannsynlig (samme feilmelding), men ikke bevist uten sporet.
- Mulig utbedring, ikke gjort: la ventetiden følge navigasjonen i stedet for en fast grense, eller øk `LEAVE_HOLD_MS` og gi testens URL-forventning samme tid.

**Utbedring av Log out-tidsgrensen (kl. 22:13):** Justas ba meg gjøre endringen, committe og pushe. Commit `276bdfd` «fix(log out): the page guard waits 15 s for the page Log out opens, not 5 s», pushet til `main` sammen med loggcommitene.
- `LEAVE_HOLD_MS` i `frontend/modules/auth/auth-guard.tsx` er økt fra 5 s til 15 s. Siden som forlates er blank mens sideverktøyet venter; åpner ikke målsiden innen 15 s, går brukeren til Log in som før.
- Ny `LOG_OUT_OPENS_MS` (15 s) i `frontend/e2e/support/auth.ts`, brukt på URL-forventningen etter Log out i `front-page.spec.ts`, `user-journeys.spec.ts` (to steder) og `production/demo-front-page.spec.ts`.
- Verifisert: med en midlertidig test (slettet) åpner forsiden etter Log out når innlastingen er forsinket 6 s og 12 s, og 17 s gir Log in. Vitest 818 bestått (`auth.test.tsx` 48, som bruker konstanten); `npm run lint` og `npm run typecheck` rene; `front-page`, `user-journeys`, `login`, `demo-version` og `session-expiry` i fire nettlesere: 112 bestått; `npm run e2e:production`: 3 bestått. Hele e2e-porten er ikke kjørt på nytt etter denne endringen, og pytest heller ikke (ingen endring i backend).

**Undersøkelse av `ECONNRESET` i `manual-move.spec.ts` (kl. 22:30):** Justas ba meg sjekke det åpne punktet. Ingen prosjektfil er endret.
- Feilen i gate-kjøring 1 var `apiRequestContext.get: read ECONNRESET` på `GET http://localhost:3000/api/plans/{id}` fra `planVersion` (`manual-move.spec.ts:239`), altså fra testens egen API-klient mot Next-serveren på port 3000, ikke fra nettleseren.
- Playwrights API-klient gjenbruker forbindelser (`new http.Agent({ keepAlive: true })` i `playwright-core`) og prøver ikke på nytt med mindre kallet har `maxRetries` (standard 0; Playwright dokumenterer valget nettopp for `ECONNRESET`).
- `next start` annonserer `Keep-Alive: timeout=5` og lukker en ledig forbindelse etter 6,0 s (målt). Sender klienten en forespørsel på en forbindelse serveren nettopp har lukket, før klienten har rukket å behandle lukkingen, får den `ECONNRESET`.
- Gjenskapt mot lokal `next start` med et skript utenfor repoet: forbindelse ledig i 5,7 s (eller 5,95 s), deretter 0,6 s (eller 0,1 s) opptatt hendelsesløkke og en forespørsel rett etterpå ga `ECONNRESET` 6 av 6 både med Nodes agent satt opp som Playwrights og med Playwrights egen klient (`apiRequestContext.get: socket hang up (ECONNRESET)`). Med 4 s ledig eller 6,5 s uten opptatt løkke: 6 av 6 ok. Feilteksten i gaten var `read ECONNRESET`, ikke `socket hang up`; samme klasse feil, men ikke ordrett lik.
- To ting fjernet feilen i skriptet, 6 av 6 ok: `maxRetries: 2` på kallet, og en server startet med `next start --keepAliveTimeout 75000`.
- Konklusjon: et kappløp i testoppsettet, ikke i appen. Det treffer når testen har latt API-klienten stå ledig i omtrent 6 s (UI-steg mellom to API-kall) og testarbeideren er opptatt akkurat da; i en full port med fire nettlesere skjer det av og til. Nettlesere prøver slike forespørsler på nytt selv, og Vercel bruker ikke `next start`, så brukere rammes ikke. Samme type feil ble rettet for uvicorn i Story 5.8 med `--timeout-keep-alive 75`.
- Mulig utbedring, ikke gjort: start e2e-serverens Next med `--keepAliveTimeout 75000` (`e2e:frontend` i rot-`package.json`), slik uvicorn alt har.

**Utbedring av `ECONNRESET` i e2e (kl. 22:41):** Justas ba meg gjøre endringen, committe og pushe. Commit `b646033` «test(e2e): the e2e Next server keeps idle connections for 75 s», pushet til `main` sammen med loggcommitene.
- `e2e:frontend` i rot-`package.json` starter nå Next med `--keepAliveTimeout 75000`. Bare e2e-serveren er berørt (lokalt og i CI, og `npm run e2e:production`, som bruker samme `e2e:serve`); `npm run dev` og Vercel er uendret.
- Verifisert: serveren startet med `npm run e2e:frontend` svarer `Keep-Alive: timeout=75` og holder en ledig forbindelse åpen etter 10 s (før: lukket etter 6,0 s). `manual-move.spec.ts` i fire nettlesere: 28 bestått; `npm run e2e:production`: 3 bestått. Hele e2e-porten er ikke kjørt på nytt etter denne endringen.

**CI (kl. 22:46):** Justas ba meg sjekke CI. Kjøring 46313191146 (`996bb70`, som inneholder `b646033` med e2e-serverens keep-alive) er grønn i alle fire jobber: Python på SQLite, `tests/app` på Postgres 17, frontend og Playwright i Chromium. Kjøring 46310945083 (`f1f9a17`, som inneholder `276bdfd` med Log out-tidsgrensen) er også grønn.

### Åpne punkter
Ingen.
