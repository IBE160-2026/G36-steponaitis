# Flytt deler til kategorier

## 2026-11-30 kl. 21:08 — Justas

### Oppgave
Justas ba om tre ting i Categories:
1. Ved navnet på hver gang skal kategoriene gangen har stå, for eksempel «Aisle A (xxx, xxx, xxx)».
2. **Category check** skal stå på samme linje som **Keyword rules** og **Aisle categories**, foran dem.
3. Category check skal få funksjonen **Move parts to categories**. Den skal virke som Run recommendations, men flytte delene fra Category check til riktige ganger. Et trykk lager en liste, og endringene skal kunne brukes (apply), avbrytes (cancel) eller hoppes over (skip) én og én eller alle på én gang. Funksjonen skal ikke overkjøre beste lokasjoner.

### Plan
- Kartlegge Categories-sidene (`frontend/modules/categories/`), Category check (`domain/categories.py`) og hvordan Run recommendations, Apply, Apply all og Undo er bygget (`domain/recommendations.py`, `domain/commands.py`, `lib/commands`).
- Forslagene regnes ut på serveren (AD-3) i en ny lesevisning. Flyttene lagres med to nye kommandoer (AD-6) som vanlige manuelle steg, slik at flytteliste, før/etter, vegg og Undo virker uten nye regler.
- Lista holdes av klienten slik den ble laget, som en kjøring. Den lages ikke på nytt etter hvert flytt. Første utkast lot serveren kreve at et flytt var nøyaktig det lista ville foreslått nå; prøving på demodataene viste at lista da stokkes om etter hvert flytt (en frigjort lokasjon blir bedre mål for en annen del). Serveren dømmer derfor hvert flytt etter reglene, ikke etter gjeldende forslag.
- Tolkninger jeg valgte uten å spørre (står som åpent punkt):
  - «Ikke overkjøre beste lokasjoner» er lest begge veier: en del som står i en beste lokasjon flyttes ikke, og ingen del flyttes inn i en beste lokasjon.
  - «Cancel» er lest som å ta tilbake det som er bestemt for en rad: et brukt flytt flyttes tilbake, en rad som er hoppet over blir åpen igjen.
  - Punkt 1 er gjort på fanen Aisle categories og i den nye lista (kolonnen «To aisle»).
- Oppdatere tester, PRD (ny FR-52), arkitektur, epics, README og sporbarhet, og kjøre alle portene.
- Forrige økt i samme del av appen: epic 13 (Category check), se `.docs/implementation-artifacts/epic-13-context.md`.

### Resultat
Commit `45c5a81` (kode, tester og dokumenter, 36 filer), pushet til `main`; se nederst i Resultat.

Oppførsel nå:
- **Aisle categories:** hver gang heter «Aisle A (Filters, Fluids)»; en gang uten kategorier heter bare «Aisle A». Chipene og velgeren er som før.
- **Én linje:** på Categories står lenken **Category check** først på fanelinja, foran **Keyword rules** og **Aisle categories**. Category check-siden har samme linje som tre lenker, med Category check markert som gjeldende side. Den gamle lenken «Categories» over tittelen er borte.
- **Move parts to categories** (knapp øverst til høyre på Category check) lager lista «Moves to category aisles», som vises i stedet for tabellen til **Close the list**:
  - Én rad per forslag: del, beskrivelse, kategori, From, To og «To aisle» med gangens kategorier, og **Apply** og **Skip**.
  - Hver del i sjekken får første tomme lokasjon, som ikke er beste lokasjon, i en gang som har delens kategori (ganger i alfabetisk rekkefølge, lokasjoner i lokasjonsrekkefølge). En lokasjon foreslås bare til én del.
  - Under: **Parts that stay** med grunn per del: «Kept in place», «In a best location», «No aisle has the category …» eller «No empty location outside the best locations in aisle(s) …».
  - **Apply** lagrer flyttet (toast «Moved 9723950 A-01-01-01 → H-01-01-02 (Manual, round 0)» med **Undo**), raden viser «Applied» og får **Cancel**. **Skip** merker raden «Skipped» uten å endre planen. **Cancel** tar tilbake: et brukt flytt flyttes tilbake, en hoppet-over rad blir åpen igjen.
  - **Apply all (n)** spør først og lagrer alle åpne rader som én endring. **Skip all (n)** hopper over alle åpne. **Cancel all (n)** tar alt tilbake (spør først når flytt skal tilbake; knappene heter **Keep the changes** og **Move them back**).
  - Apply, Skip og Cancel har hver sin faste plass i raden, så et dobbeltklikk aldri angrer det første klikket.
  - Et brukt flytt er et vanlig manuelt flytt: det får flyttenummer, står på flyttelista som Manual, kan angres med Undo last move og gjør åpne anbefalinger utdaterte som andre manuelle flytt (toasten sier hvor mange).
  - Lista lagres ikke. Den er borte når siden forlates; flyttene som er brukt, blir stående. Nytt trykk på knappen lager ny liste og bruker da lokasjonene de brukte flyttene har frigjort.
- På demodataene: 1 355 deler i sjekken, 416 får forslag, 939 blir stående fordi gangene er fulle.

Kode:
- Backend: `domain/categories.py` (`build_category_moves_view`, `move_to_categories`, `cancel_category_moves`, felles `_scene`), `domain/commands.py` (`MoveToCategories`, `CancelCategoryMoves`, `CategoryMovesDone`, `CategoryMovesCancelled`, `CategoryTables`, `CommandContext.categories`), `domain/planning.py` (`append_steps`), `domain/apply.py`, `app/categories.py` (`category_moves`, `category_tables`), `app/commands.py` (leser kategoritabellene før planens lås, bare for `move_to_categories`), `api/routers/categories.py` (`GET /api/plans/{id}/category-moves`).
- Frontend: nye `modules/categories/category-moves.ts` (listetilstand uten React), `use-category-moves.ts`, `category-moves-list.tsx`, `categories-nav.tsx`, `part-button.tsx`; endret `category-check-page.tsx`, `categories-page.tsx`, `aisle-categories-tab.tsx`, `api.ts`; tekster i `lib/copy`; `lib/commands/outdated.ts` (flyttet fra `best-locations/marking.ts`); `lib/api/schema.ts` regenerert med `npm run gen:api`.

Tester:
- `backend/tests/domain/test_category_moves.py` og `backend/tests/app/test_fr52_category_moves_api.py` (45 tester til sammen); lukket kommandoliste i `test_mark_commands.py` oppdatert.
- `frontend/tests/category-moves.test.tsx` (26 tester); `categories.test.tsx` og `category-check.test.tsx` oppdatert.
- Ny `frontend/e2e/category-moves.spec.ts` (3 tester per nettleser): linja og gangnavnene; apply, skip og cancel én og én og alle på én gang med tastatur, toast-Undo og bekreftelsene; at beste lokasjoner ikke røres.

Dokumenter: PRD (ny FR-52 i §4.13, ordlisten «Category move», §4.0, §7.2, §10) og `.memlog.md`; `ARCHITECTURE-SPINE.md` (AD-6: kommandoer, hendelser og «Category tables in a command») og `.memlog.md`; `epics.md` (FR-52, AD-6, dekningstabellen, Epic 13, Story 13.2 og 13.3); `epic-13-context.md`; `README.md` (demosteg 12); `PRODUCT.md`; `scripts/traceability.py` (FR-52 i stage 2). `EXPERIENCE.md` er ikke endret: den beskriver ikke Categories-sidene.

Verifisert:
- `npm run test:py`: 1 341 bestått, 2 hoppet over som før. `npm run test:web`: 856 bestått.
- `npm run lint:py`, `ruff format --check`, `npm run lint:imports` (5 kontrakter holdt), `npm run lint`, `npm run typecheck` og `npm run trace` rene (FR-52: 66 tester).
- `npm run e2e` (chromium, firefox, msedge, webkit): tredje fulle kjøring ga 636 bestått, 0 feilet, 0 flaky, 0 hoppet over (23,2 min).
  - Første kjøring: 635 bestått, 1 feilet: `user-journeys.spec.ts:649` i WebKit (New Plan svarte «can't be read as .xlsx or .csv» for alle tre filene). Testen består alene og rører ikke det jeg endret. Se åpent punkt.
  - Andre kjøring: 635 bestått, 1 feilet: min egen nye test i Firefox ventet bare 5 s på at Apply all skulle vises. Rettet: testen venter inntil 30 s på lagrede endringer, som de andre spesifikasjonene, og listas tabeller tegnes ikke lenger på nytt for hver rendering (kolonnene er stabile).
- Hele flyten er også prøvd for hånd i Chromium mot demodataene (Apply all av 415 flytt tok 1,4 s, Cancel all 0,9 s), og sidene er sett på skjermbilder.
- Ikke kjørt: `npm run e2e:production` (ingen endring i innlogging eller demo). CI er ikke kjørt: ingenting er pushet.
- Testplanen «Category moves demo» som jeg laget i den lokale utviklingsdatabasen, er slettet igjen.

**Bekreftet av Justas (kl. 21:19):** Justas bekreftet tolkningene: en del som står i en beste lokasjon flyttes aldri, og ingen del flyttes inn i en beste lokasjon; deler som er kept in place blir stående; Cancel tar tilbake en avgjørelse på raden; brukte flytt er manuelle flytt; lista lages én gang per trykk. Punktet er lukket i `issues.md`, og PRD-ens `.memlog.md` sier nå at tolkningene er bekreftet. Plasseringen av gangnavnene (Aisle categories-fanen og lista) ble ikke kommentert.

**Commit og push (kl. 21:20):** Justas ba meg committe og pushe. `45c5a81` «feat(categories): Move parts to categories on the Category check, and one line for the Categories pages» er pushet til `main` (`24dd292..45c5a81`), sammen med de to loggcommitene.

**CI (kl. 21:40):** kjøring 46505087591 (`45c5a81`) og 46505113664 (`d871aec`, med loggen) er grønne i alle fire jobber: Python på SQLite, `tests/app` på Postgres 17, frontend (OpenAPI-diff, ESLint, typecheck, Vitest) og Playwright i Chromium.

### Åpne punkter
- `user-journeys.spec.ts:649` (uj5, WebKit) feilet én gang i full e2e-port: New Plan fikk tomme filer. Samme Playwright-WebKit-oppførsel som i `new-plan.spec.ts:38` (logg 867): en multipart-forespørsel sendes videre med tomme filer når `page.route` er i bruk, her fra `turnDemoOn`. Avgjør om testen skal skjermes i webkit-prosjektet.
- En svært stor liste gjør planen treg: på en plan i maksimal størrelse (25 000 deler) gir Apply all 12 500 steg, og hver visning bruker deretter rundt 5 s, fordi `replay` (`_fold_move` i `domain/planning.py`) er kvadratisk i antall steg. Det gjelder alle planer med mange tusen steg, ikke bare kategoriflytt. Målt i domenet, ikke over HTTP.

## 2026-11-30 kl. 22:23 — Justas

### Oppgave
Justas ba meg løse de åpne punktene («solve issues»). Jeg tolket det som de to punktene fra denne økten: WebKit-feilen i e2e-porten og treg plan med mange tusen steg. De to eldre punktene i `issues.md` (Print på etikettsiden og de 17 retro-punktene) er ikke rørt.

### Plan
- WebKit: gjenskape feilen før jeg retter den, slik at rettelsen kan vises å virke.
- Treg plan: gjøre foldingen av steg til effektive flytt (FR-34) lineær i antall steg uten å endre resultatet, og vise at resultatet er likt det gamle.
- Kjøre alle portene på nytt, siden kjernen i domenet er endret.

### Resultat
Commit `94b6096` (`backend/swp/domain/planning.py`, `backend/tests/domain/test_replay.py` og `frontend/e2e/user-journeys.spec.ts`), pushet til `main`; se nederst i Resultat.

**WebKit-feilen (`user-journeys.spec.ts:649`, uj5):**
- Gjenskapt: 12 gjentakelser av testen i WebKit med 6 arbeidere ga 2 feil der New Plan fikk tomme filer («can't be read as .xlsx or .csv»).
- Årsak: `turnDemoOn` slår på `page.route`, og Playwrights WebKit kan da sende sidens multipart-opplasting videre med tomme filer. Det er samme oppførsel som `new-plan.spec.ts:38` allerede skjermer seg mot. Appen er ikke feil.
- Rettet i testen: i webkit-prosjektet tas rutene av før opplastingen (`page.unrouteAll`) og slås på igjen etterpå (`turnDemoOn`). De tre andre nettleserne kjører som før.
- Etter rettelsen: 28 gjentakelser (12 med 6 arbeidere, 16 med 4) uten én tom opplasting.
- Bifunn: under de 12 samtidige gjentakelsene feilet testen også på andre steg (Demo version ble stående på forsiden; Log out endte på `/login`). Alle gjentakelsene logger inn som samme `demo`-konto samtidig, noe porten aldri gjør i det omfanget. Ikke undersøkt videre; se åpent punkt.

**Treg plan med mange tusen steg:**
- `_fold_move` i `domain/planning.py` så gjennom alle effektive flytt for hvert steg. Den er erstattet av klassen `_OpenMoves`, som holder flyttene i rekkefølge og slår dem opp på del, runde og hvor flyttet ender. Reglene i FR-34 er uendret.
- Likt resultat: den gamle og den nye foldingen ga identiske effektive flytt, siste utfall og beholdning på 61 278 tilfeldige stegrekker (sammenlignet før den gamle koden ble fjernet). I testene ligger nå en enkel referansefolding som den nye sammenlignes med.
- Målt i domenet på en plan i maksimal størrelse (25 000 deler) etter 12 500 kategoriflytt: visningen 4,8 s → 0,65 s, Cancel all 4,5 s → 0,32 s. Med en kjøring (400 anbefalinger) og 10 000 kategoriflytt: selve kommandoen 0,57 s, `revalidate` 0,49 s, anbefalingsvisningen 0,20 s.
- Nye tester i `backend/tests/domain/test_replay.py`: `test_fr34_replay_matches_a_plain_fold_on_random_logs` og `test_nfr8_fr34_replay_time_grows_with_the_log_not_with_its_square` (åtte ganger så mange steg skal ta under 40 ganger så lang tid; målt 15–19 ganger nå, den gamle koden lå rundt 64).

Begge punktene er lukket i `issues.md`.

Verifisert:
- `npm run test:py`: 1 343 bestått, 2 hoppet over som før. `npm run lint:py`, `ruff format --check`, `npm run lint:imports` (5 kontrakter holdt), `npm run lint`, `npm run typecheck` og `npm run trace` rene.
- `npm run e2e` (chromium, firefox, msedge, webkit): 636 bestått, 0 feilet, 0 flaky, 0 hoppet over (26,5 min), i første kjøring.
- Ikke kjørt: `npm run test:web` (ingen endring i appens frontend, bare i en e2e-test) og `npm run e2e:production`. CI er ikke kjørt: endringene er ikke pushet.

**Commit og push (kl. 22:24):** Justas ba meg committe og pushe. `94b6096` «perf(replay): fold the step log in linear time; test(e2e): the demo journey uploads unrouted in WebKit» er pushet til `main` (`0cfd35c..94b6096`), sammen med loggcommiten.

### Åpne punkter
- uj5 (`user-journeys.spec.ts:649`) feilet på Demo version og på Log out da 12 kopier av testen logget inn som `demo` samtidig i WebKit. Porten kjører aldri så mange samtidig, og feilene er ikke sett i en vanlig kjøring; ikke undersøkt om innloggingsstrupingen eller belastningen er årsaken.

## 2026-11-30 kl. 22:54 — Justas

### Oppgave
Justas ba meg igjen løse de åpne punktene («solve issues»). Denne gangen gikk jeg gjennom alle de sju åpne punktene i `issues.md` og løste dem jeg kan løse uten et menneske.

### Plan
- Gå gjennom hvert åpne punkt og avgjøre om det kan løses nå.
- uj5 med mange samtidige `demo`-innlogginger: finne årsaken før rettelsen.
- Print på etikettsiden: bruke samme flyt som flyttelista (AD-17), i felles kode.
- Retro-punktene: bygge ett (regelen er ett per økt), det neste i rekken, punkt 49.
- Kjøre alle portene én gang for alt sammen.

### Resultat
Tre commits, pushet til `main`: `d102a7e` (Print på etikettsiden), `2226af4` (`demo`-innlogging i testhjelperen) og `874804c` (retro-punkt 49); se nederst i Resultat.

**CI for forrige push:** kjøring 46516368957 (`94b6096`) og 46516396023 (`0727265`, med loggen) er grønne i alle fire jobber.

**uj5 med mange samtidige `demo`-innlogginger (lukket):**
- Årsak: innloggingsstrupingen. E2E-serveren kjører med `FEATURE_DEMO` av, og testen står inn for Demo version ved å logge inn som `demo`/`demo` (`turnDemoOn` i `frontend/e2e/support/auth.ts`). Med mange innlogginger på samme brukernavn samtidig svarer serveren 429 `login_locked` en kort stund. Den ekte Demo version har ingen struping, så appen er ikke feil.
- Rettet i testhjelperen: en strupet `demo`-innlogging sendes på nytt (inntil 10 ganger med 500 ms mellom), både for `/api/auth/demo` og for `/api/auth/login` med `demo`/`demo`.
- Etter rettelsen: 12 av 12 samtidige gjentakelser av uj5 i WebKit besto (før: 1 av 12 feilet), og demo-, forside-, innloggings- og uj5-testene besto i alle fire nettlesere (44 bestått).

**Print på etikettsiden henter ikke på nytt (lukket, fra logg 875):**
- Flyten «hent på nytt, skriv ut først når de nye dataene er tegnet, ikke skriv ut hvis hentingen feiler» er flyttet fra flyttelista til felles kode i `frontend/lib/print/index.ts` (`createPrintFlow`, `usePrintAfterRender`). `move-list-page.tsx` og `labels-page.tsx` bruker begge den.
- Nye tester: `fr48_print_asks_the_page_to_print`, `fr48_ad17_print_fetches_again_and_prints_only_after_the_new_labels_are_rendered` og `fr48_ad17_a_failed_refetch_never_prints` i `frontend/tests/labels.test.tsx`; i `frontend/e2e/labels-print.spec.ts` «uj2 fr48 ad17 print fetches the labels again, so another planner's move is on the printout» og «uj2 fr48 ad17 print does not print when the labels cannot be fetched again».
- Dokumenter: AD-17 i `ARCHITECTURE-SPINE.md` nevner nå etikettene, to linjer i arkitekturens `.memlog.md`, Story 14.1 i `epics.md`, og punktet i `deferred-work.md` er merket `resolved: 2026-11-30`.

**Retro-punkt 49 (epic 6, R1 og R14): en GET på en plan kunne gi 500 når den siste planen ble slettet samtidig.**
- `get_plan` i `backend/swp/store/plans.py` leste planen og importen i to spørringer. Slettes planen (og dermed importen) mellom de to, fant den andre spørringen ingen import, og en `assert` ga 500 i stedet for `plan_not_found`. Nå leses plan og import i én spørring med join.
- Nye tester i `backend/tests/app/test_delete_plan.py`: `test_fr12_get_plan_reads_the_plan_and_its_import_in_one_statement` og `test_fr12_get_plan_holds_when_a_last_plan_delete_commits_during_the_read` (sletter planen rett etter første spørring). Begge feiler på den gamle koden, den siste med nettopp `AssertionError` fra retro-funnet, og består nå.
- `sprint-status.yaml`: punkt 49 er satt til `done`. 16 retro-punkter står igjen som `open`; neste er punkt 39.

Verifisert:
- `npm run test:py`: 1 345 bestått, 2 hoppet over som før. `tests/app` på Postgres 17 (midlertidig docker-container, samme kommando som CI): 488 bestått, 3 hoppet over (låsetestene som bare gjelder SQLite).
- `npm run test:web`: 858 bestått. `npm run lint:py`, `ruff format --check`, `npm run lint:imports` (5 kontrakter holdt), `npm run lint`, `npm run typecheck` og `npm run trace` rene.
- `npm run e2e` (chromium, firefox, msedge, webkit): 644 bestått, 0 feilet, 0 flaky, 0 hoppet over (23,0 min), i første hele kjøring. En tidligere kjøring ble stoppet av meg halvveis for at én kjøring skulle dekke punkt 49 også.
- Ikke kjørt: `npm run e2e:production`.

**Commit og push (kl. 23:18):** Justas ba meg committe og pushe mens e2e-porten gikk. Jeg committet med en gang og pushet da porten var ren: `d102a7e` «fix(labels): Print fetches the labels again and prints only what is saved now», `2226af4` «test(e2e): the Demo version stand-in retries a throttled demo login» og `874804c` «fix(plans): read a plan and its import in one statement» (`0727265..874804c`), sammen med loggcommiten.

**CI (kl. 23:28):** kjøring 46525536333 (`ca7a348`, med de tre commitene og loggen) er grønn i alle fire jobber: Python på SQLite, `tests/app` på Postgres 17, frontend (OpenAPI-diff, ESLint, typecheck, Vitest) og Playwright i Chromium.

### Åpne punkter
- Ingen nye. Disse står fortsatt åpne i `issues.md` og trenger et menneske eller er noe å følge med på: tidsgrensen på 3 s for låser på Postgres (følg med), de to øyekontrollene av utskrift i Firefox (Story 8.4), og at noen andre kjører README-flyten før innlevering (SM-2). 16 retro-punkter gjenstår, ett per økt; neste er punkt 39.
