# Veggens lokasjonsdialog: klikk virker i Safari, og Show recommendation blir på siden

## 2026-11-29 kl. 16:53 — Justas

### Oppgave
Justas meldte at i Locations, når han klikker på en del på veggen og får opp boksen med informasjon, virker verken **Manual move…** eller **Show recommendation** nederst i boksen. Han ba om at Manual move skal virke som i Pick groups, og at Show recommendation skal føre til beskrivelsen av anbefalingen, som alltid står nederst på samme side.

### Plan
- Finne boksen: det er veggens festede tooltip (`WallTooltip`, en ikke-modal dialog) i One aisle, med Manual move… (den delte `ManualMoveDialog`, samme som i delpanelet i Pick groups) og Show recommendation #n (en lenke til Recommendations-steget).
- Gjenskape feilen før noe endres. E2e-porten (Chromium, Firefox, Edge) dekker begge handlingene og var grønn, så feilen måtte ligge i en nettleser porten ikke kjører. Installerte Playwright WebKit (Safaris motor) og kjørte en midlertidig test med ekte museklikk.
- Rette årsaken, og gjøre Show recommendation om til en handling på samme side.
- Oppdatere tester og planleggingsdokumenter, og kjøre alle portene.
- Forrige økt om manuelt flytt: [868 manuelt-flytt-som-dra-og-slipp](868-2026-11-29-11-38-30-manuelt-flytt-som-dra-og-slipp.md).

### Resultat
Committet og pushet senere i økten; se «Oppfølging» nederst i Resultat.

**Årsak (gjenskapt i WebKit, ikke i Chromium):** Safari gir ikke en knapp eller lenke fokus ved museklikk. Ved musetrykket gikk fokus derfor fra dialogen til selve siden, veggen tolket det som «fokus forlot dialogen» og lukket den, og klikket traff ingenting. Det rammet alt i den festede boksen: Manual move…, Show recommendation og dellinjene. Manual move i delpanelet (Pick groups) har ingen slik lukking og virket derfor.

**Rettet:**
- Den festede dialogen er nå selv fokuserbar (`tabIndex={-1}`, `frontend/components/common/wall/wall-tooltip.tsx`). I Safari havner klikkets fokus da på dialogen i stedet for på siden, så den blir stående og klikket lander. Manual move… åpner samme dialog som i Pick groups, med lokasjonen som fra-lokasjon. Et klikk på vanlig tekst i boksen lukker den heller ikke lenger.
- **Show recommendation #n** er nå en knapp som blir på Locations-siden: den velger det flyttet (`?rec=`), ruller til linjen for flyttet i skuffen «Moves touching aisle» under veggen og gir den fokus (delen, fra → til, status, Apply · Other location ▾ · Keep in place). Den festede boksen lukkes. Før åpnet den Recommendations-steget.
- Unntak som er beholdt: en anbefaling som er brukt på en lokasjon i en annen gang, kan berøre en celle uten å være blant gangens flytt; bare da åpnes Recommendations-steget som før.

Kode: `wall-tooltip.tsx` (fokuserbar dialog, knapp i stedet for lenke, `onShowRecommendation`), `wall-grid.tsx` (`onShowRecommendation` erstatter `recommendationHref`), `frontend/modules/locations/aisle-mode.tsx` (`showRecommendation`, `selectMove(..., "dialog")`), `frontend/modules/locations/moves-drawer.tsx` (`scrollTo.reveal`: linjen for valgt flytt ruller inn og får fokus).

Tester: `frontend/tests/wall-tooltip.test.tsx` og `wall-moves.test.tsx` oppdatert (dialogen har `tabindex="-1"`, Show recommendation er knapp, linjen i skuffen er fokuserbar). `frontend/e2e/locations-wall.spec.ts`: testen heter nå «uj1 a location link pins its dialog and Show recommendation shows that move in the drawer» og sjekker URL, fokus, at linjen er i synsfeltet og at boksen lukkes; den sjekker fortsatt at `?tab=&rec=` på Recommendations-steget åpner raden.

Dokumenter: `EXPERIENCE.md` (festet dialog) og `.memlog.md`, `epics.md` (UX-DR43, Story 10.3), `epic-10-context.md`.

Verifisert:
- WebKit før rettelsen: den midlertidige testen feilet (boksen borte etter musetrykk); etter rettelsen besto den, og hele `locations-wall.spec.ts` besto i WebKit og Chromium (38 bestått). Skjermbilde sett: siden står på skuffen med flyttet og knappene.
- `npm test` (pytest 1279 bestått, 2 hoppet over som før; Vitest 808 bestått); `npm run lint:py`, `ruff format --check`, `npm run lint:imports` (5 kontrakter holdt), `npm run lint`, `npm run typecheck` og `npm run trace` rene.
- `npm run e2e` (chromium, firefox, msedge): 459 bestått, 0 feilet, 0 flaky, 0 hoppet over.
- Den midlertidige testen og den midlertidige WebKit-konfigurasjonen er slettet. WebKit er fortsatt installert lokalt i Playwright-cachen.

Ikke sjekket: jeg har ikke kjørt appen i ekte Safari, bare i Playwrights WebKit. At Justas bruker Safari er en slutning fra at feilen bare lot seg gjenskape der.

Bifunn: hele e2e-suiten kjørt én gang i WebKit før rettelsen ga 144 bestått og 10 feilet. To var denne feilen. De åtte andre er ikke undersøkt nærmere: sju venter fokus på et element etter klikk eller Tab (`app-shell.spec.ts:92`, `launcher.spec.ts:127`, `locations-table.spec.ts:19`, `manual-move.spec.ts:58`, `:192`, `:340`, `recommendations-page.spec.ts:222`), som Safari håndterer annerledes, og `new-plan.spec.ts:38` holder igjen opplastingen med `page.route` og kom aldri til Overview (andre tester som lager plan gjennom siden besto i WebKit).

**Oppfølging (kl. 19:06): «fix issues and push».** Justas ba meg rette de åpne punktene og pushe. Jeg tolket det som punktene fra denne økten, ikke de to eldre åpne punktene i `issues.md` (etikettutskrift og de 17 retro-punktene).

- **WebKit i e2e-porten:** `frontend/playwright.config.ts` har fått prosjektet `webkit` (Desktop Safari). `npm run e2e` kjører nå chromium, firefox, msedge og webkit. `AGENTS.md` (portbeskrivelsen, installasjonskommandoen og regelen om Tab og klikkfokus i Safari) og `README.md` er oppdatert. CI kjører fortsatt bare Chromium. `GOAL.md` og milepælkravene i planleggingsdokumentene (tre nettlesere) er ikke endret.
- **De åtte WebKit-feilene:** ingen var feil i appen.
  - Sju ventet fokus der Safari oppfører seg annerledes: Safari tar ikke knapper og lenker med i vanlig Tab-rekkefølge (Option+Tab når dem) og gir ikke en klikket knapp fokus. Nye hjelpere `isSafari(page)` og `pressTab(page, { shift })` i `frontend/e2e/support/test.ts`; brukt i `app-shell.spec.ts`, `launcher.spec.ts`, `manual-move.spec.ts` (`tabTo` og Tab til Swap), `recommendations-page.spec.ts` og `locations-table.spec.ts` (der sjekkes i Safari bare at raden ikke tar fokus tilbake).
  - `new-plan.spec.ts:38`: import virker i WebKit (201 uten avskjæring). Testen holder igjen opplastingen med `page.route`, og Playwrights WebKit sender en tilbakeholdt multipart-forespørsel videre med tomme filer (serveren svarer 422 «can't be read as .xlsx or .csv»). I webkit-prosjektet kjører testen derfor uten å holde igjen; siden mens den er opptatt sjekkes i de tre andre nettleserne.
- **Verifisert:** `npm run e2e` i fire nettlesere: 612 bestått, 0 feilet, 0 flaky, 0 hoppet over (20,5 min). Vitest 808 bestått, `npm run lint`, `npm run typecheck` og `npm run trace` rene. pytest ble ikke kjørt på nytt (ingen endring i backend siden kjøringen tidligere i økten, 1279 bestått).
- **Commit og push:** `4112e2f` «fix(locations wall): the pinned location dialog answers a mouse click in Safari; Show recommendation stays on the page» (kode, tester, dokumenter) og `764b9ce` «test(e2e): run the gate in WebKit too (Safari's engine)» (konfigurasjon, hjelpere, tester, `AGENTS.md`, `README.md`), pushet til `main` (`5a8f3f7..764b9ce`) sammen med loggcommiten.
- **CI:** kjøring 46291662138 (`764b9ce`). Første forsøk: tre jobber grønne, `tests/app on Postgres 17` feilet på `test_nfr8_command_plus_views_under_1_s` (1,09 s mot budsjettet 1,0 s). Commitene endrer ikke backend, så jeg kjørte jobben på nytt uten endringer; da var alle fire jobber grønne.

**Bekreftet (kl. 19:16):** Justas har prøvd i Safari og bekrefter at det virker. Punktet om bekreftelse i egen nettleser er lukket i `issues.md`.

**Tidstesten (kl. 19:49): «fix the timing test issue and push».**
- Målt på Justas' maskin, åtte ganger hver: handlingen (én `apply` pluss de seks planvisningene) tar 0,33–0,38 s på SQLite og 0,50–0,55 s på Postgres 17 (Docker). CI-forsøket som feilet brukte omtrent det dobbelte per forespørsel (1,09 s i sum), så den delte CI-maskinen ligger nær grensen, mens en vanlig bærbar (som NFR-8 gjelder) har god margin.
- Rettet i `backend/tests/app/test_nfr8_timing.py`: `test_nfr8_command_plus_views_under_1_s` måler handlingen inntil `ACTION_ATTEMPTS = 5` ganger, hver gang en ny `apply` på første åpne anbefaling pluss visningene, og den raskeste teller; første forsøk innenfor budsjettet avslutter målingen. Annet arbeid på maskinen legger bare til tid, mens en reell forsinkelse er treg hver gang. Budsjettet `ACTION_BUDGET_S = 1.0` er uendret, og de andre tidstestene er ikke rørt (de har stor margin).
- Sjekket at testen fortsatt feiler når handlingen faktisk er for treg: med budsjettet midlertidig satt til 0,05 s feilet den etter fem forsøk og listet alle fem tidene. Budsjettet er satt tilbake.
- Verifisert: `npm run test:py` 1279 bestått, 2 hoppet over som før; timing-fila 4 bestått også på Postgres 17 lokalt; `npm run lint:py`, `ruff format --check`, `npm run lint:imports` og `npm run trace` rene.
- Commit `6b6b546` «test(nfr8): the command-plus-views timing counts the fastest of up to five attempts», pushet til `main`. CI-kjøring 46296403876 er grønn i alle fire jobber, også `tests/app on Postgres 17`.
- Punktet om tidstesten er lukket i `issues.md`. Én grønn kjøring beviser ikke at testen aldri feiler igjen; feiler den med fem forsøk, er det et reelt signal om at handlingen er blitt tregere.

### Åpne punkter
Ingen.
