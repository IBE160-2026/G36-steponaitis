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

## 2026-12-01 kl. 22:52 — Justas

### Oppgave
Justas ba om at **Move parts to categories** på Category check flytter alle delene på lista til riktige ganger med ett trykk («goal is to manage it with 1 run»), med så mye innsats som mulig, og at samme mål skulle gjelde **Run recommendations**. Senere i økten ba han om «commit and push».

### Plan
- Måle på demodataene hvor mange trykk og kjøringer som trengs i dag, og finne årsaken.
- Planlegge lista som én helhet: også lokasjoner som andre rader på samme liste frigjør, og bytte av plass i fulle ganger.
- La kommandoen dømme om en til-lokasjon er tom på resultatet av hele kommandoen, og la siden håndtere rader som venter på hverandre.
- Oppdatere tester og dokumenter, og kjøre alle portene.
- Run recommendations: spørre Justas før noe endres, fordi det snur regler han har besluttet i PRD (FR-25, FR-26, FR-27) og krever at fasiten (`data/answer-key/expected.json`) skrives om for hånd, noe `AGENTS.md` forbyr uten hans ord.

### Resultat
Commit `68a695c` (22 filer), pushet til `main`; se nederst i Resultat.

**Målt før endringen (demodata, ingen beste lokasjoner):**
- Move parts to categories trengte 5 trykk (416, 298, 279, 236 og 100 flytt) og lot 26 deler stå.
- Run recommendations trenger 3 kjøringer (186, 44 og 4 anbefalinger, med gang A som beste).
- Årsaken er den samme: en liste tilbyr bare lokasjoner som er tomme når den lages, aldri en som en annen rad på samme liste frigjør.

**Oppførsel nå (Move parts to categories):**
- Ett trykk gir 1 329 av 1 355 deler. En ny liste etter Apply all har ingen flytt.
- De 26 som står, har ikke plass: gang C har 228 deler ment for seg og 222 lokasjoner, gang D har 231 og 222, og noen lokasjoner der holdes av delers andre beholdning.
- Med gang A som beste: 1 056 flytt, 156 deler står i en beste lokasjon og 143 har ikke plass. Regelen om beste lokasjoner er uendret (bekreftet 2026-11-30).
- De første radene er de samme som før (flytt inn i lokasjoner som er tomme nå, i sjekkens rekkefølge). Deretter kommer flytt inn i lokasjonene de første forlater, og så videre. Største ventedybde på demodataene er 4, og ingen deler må bytte plass der.
- En rad som venter, viser «after <del>» under til-lokasjonen. **Apply** på raden tar med de åpne radene den venter på, som én endring. **Cancel** på en brukt rad tar med de brukte radene som fulgte etter den. En rad bak en hoppet-over rad kan ikke brukes, og knappen sier hvorfor («… has to move first, and it is skipped.»). **Apply all** teller radene som kan brukes.
- Årsaksteksten «No empty location outside the best locations in aisle …» er nå «No room outside the best locations in aisle …». Notatet over lista er skrevet om.

**Kode:**
- Ny ren modul `backend/swp/domain/category_plan.py` (`plan_moves`). Hvilke deler som flytter, er en minimum-kost-flyt over grupper av like deler; den er eksakt når hver lokasjon holder én del. Lokasjonene deles ut i bølger (tomme nå, så de som forrige bølge forlot), og delene som blir igjen, bytter plass parvis eller i ring. En tom lokasjon foretrekkes framfor å vente.
- `backend/swp/domain/categories.py`: `build_category_moves_view` bruker planen, og raden har nytt felt `waits_for`. `move_to_categories` godtar en til-lokasjon som er tom, eller som samme kommando tømmer; ellers svarer den «… is no longer empty. Make the list again.». `cancel_category_moves` er uendret. Ingen ny kommando, hendelse eller lagret felt.
- Frontend: `modules/categories/category-moves.ts` (`applyWith`, `cancelWith`, `appliable`, feltene `after` og `blockedBy`), `use-category-moves.ts`, `category-moves-list.tsx`, tekster i `lib/copy`, `lib/api/schema.ts` regenerert med `npm run gen:api`.

**Tester:**
- Ny `backend/tests/domain/test_category_plan.py` (11 tester): sammenligning med uttømmende søk på 1 500 tilfeldige, svært trange lagre (alltid likt når hver lokasjon holder én del), at en ny plan på resultatet ikke flytter noe, rekkefølgen i en ring, og 25 000 deler på rundt 1,3 s.
- `test_category_moves.py` og `test_fr52_category_moves_api.py` er oppdatert og utvidet (kjede, bytte av plass over HTTP, delt lokasjon).
- `frontend/tests/category-moves.test.tsx` er utvidet. Ny e2e-reise i `frontend/e2e/category-moves.spec.ts`: «uj1 fr52 a move into a location another move leaves is applied and taken back with it».
- `swp.domain.category_plan` er lagt inn i `KERNEL_MODULES` i `backend/tests/rules/test_layer_rules.py`.

**Dokumenter:** PRD (FR-52, ordlisten «Category move», §10) og `.memlog.md`; `ARCHITECTURE-SPINE.md` (AD-6) og `.memlog.md`; `epics.md` (FR-52 og tillegget til Story 13.3); `epic-13-context.md`; `README.md` (demosteg 12).

**Run recommendations er ikke endret.** Jeg spurte Justas (kl. ca. 22:05) om én kjøring også skulle gi alt, og forklarte at det snur FR-25, FR-26 og FR-27 og krever at fasiten skrives om for hånd (kjøring 1 ville fått 12 anbefalinger i stedet for 8). Justas valgte «Leave Run recommendations». Beslutningen står i PRD §10 og `.memlog.md`.

**Verifisert:**
- `npm run test:py`: 1 364 bestått, 2 hoppet over som før. Første hele kjøring hadde 1 feil (den nye modulen var ikke ført i regeltesten); kjørt helt på nytt etter rettelsen.
- `npm run test:web`: 873 bestått.
- `npm run lint:py`, `ruff format --check`, `npm run lint:imports` (5 kontrakter holdt), `npm run lint`, `npm run typecheck` og `npm run trace` (FR-52: 93 tester) er rene.
- `npm run e2e` (chromium, firefox, msedge, webkit): 656 bestått, 0 feilet, 0 flaky, 0 hoppet over (28,0 min), i første kjøring.
- Siden er sett på skjermbilder i Chromium (lista, en ventende rad, en sperret Apply med grunn, Parts that stay).
- Ikke kjørt: `npm run e2e:production` (ingen endring i innlogging eller demo).

**Commit og push (kl. 22:25):** Justas ba meg committe og pushe mens e2e-porten gikk. `68a695c` «feat(categories): one list of Move parts to categories moves every part that can move» ble pushet til `main` (`62b942a..68a695c`) før porten var ferdig. Porten ble ren etterpå, på samme kode.

**CI (kl. 22:50):** kjøring 46747827814 (`68a695c`) er grønn.

### Åpne punkter
- Lokasjoner som holder flere deler: planen kan da, sjelden, flytte én del mindre enn det som er mulig (målt 11 av 1 500 svært trange tilfeldige lagre mot uttømmende søk). Demodataene har ingen slike lokasjoner. Avgjør om det skal følges opp når ekte data viser hvor vanlig delte lokasjoner er.
- Ingen andre nye. Run recommendations trenger fortsatt flere kjøringer (3 på demodataene); det er besluttet av Justas og ikke et åpent punkt. De 16 retro-punktene i `sprint-status.yaml` er ikke rørt (neste er punkt 39).

## 2026-12-01 kl. 23:39 — Justas

### Oppgave
Justas svarte på det åpne punktet om lokasjoner med flere deler: «if there are multiple parts in one location, skip that location.»

### Plan
- La Move parts to categories la en lokasjon som holder flere deler være: delene der får ingen flytt, og ingen flytt går inn dit.
- Vise grunnen under Parts that stay, og la kommandoen avslå et slikt flytt, slik at lista og kommandoen dømmer likt.
- Forenkle planleggeren, som da kan anta at hver kandidat står alene i sin lokasjon, og vise at planen er eksakt.
- Oppdatere tester og dokumenter, og kjøre alle portene.

### Resultat
Endringene er ikke committet (Justas har ikke bedt om commit for denne delen).

**Oppførsel nå:**
- En del som deler lokasjon med en annen del, får ingen flytt og står under Parts that stay med grunnen «Shares its location with another part» (ny årsak `shared_location`).
- Ingen flytt går inn i en slik lokasjon (den er aldri tom, og tømmes aldri av lista).
- `move_to_categories` avslår et flytt ut av en delt lokasjon: «P1 shares A-01 with another part and stays there.»
- En dels andre beholdning i en lokasjon teller som en del der.
- Demodataene er uendret, for ingen lokasjon der holder to deler: ett trykk gir fortsatt 1 329 flytt, og 26 deler står.

**Det åpne punktet er lukket.** Lista flytter nå alltid så mange deler som kan flyttes: planen er lik uttømmende søk i alle 3 000 tilfeldige, trange lagre i testen, også de med delte lokasjoner. Forsøkene og rundene planleggeren hadde for delte lokasjoner, er fjernet.

**Kode:** `backend/swp/domain/categories.py` (`StayCause`, `_Scene.held`, `_fixed_cause`, `_move_refusal`), `backend/swp/domain/category_plan.py` (forenklet), `backend/swp/domain/commands.py` (docstring), `frontend/lib/copy` (årsakstekst og notatet over lista), `frontend/lib/api/schema.ts` regenerert.

**Tester:** `test_fr52_a_location_that_holds_several_parts_is_left_alone` i `test_category_moves.py` (erstatter testen om delt lokasjon fra tidligere i dag); `test_category_plan.py`: sammenligningen med uttømmende søk gjelder nå alle 3 000 lagre, og en ny test viser at planen holder reglene også om en kandidat mot regelen ikke står alene; `frontend/tests/category-moves.test.tsx` har den nye årsaken.

**Dokumenter:** PRD FR-52 og §10 med `.memlog.md`; `ARCHITECTURE-SPINE.md` (AD-6) med `.memlog.md`; `epics.md`; `epic-13-context.md`; `README.md` (demosteg 12).

**Verifisert:**
- `npm run test:py`: 1 364 bestått, 2 hoppet over som før. `npm run test:web`: 873 bestått.
- `npm run lint:py`, `ruff format --check`, `npm run lint:imports` (5 kontrakter holdt), `npm run lint`, `npm run typecheck` og `npm run trace` er rene.
- `npm run e2e` (chromium, firefox, msedge, webkit): 656 bestått, 0 feilet, 0 flaky, 0 hoppet over (23,6 min), i første kjøring.
- Ikke kjørt: `npm run e2e:production`. CI er ikke kjørt: ingenting av dette er pushet.

### Åpne punkter
- Justas bekrefter lesningen av «skip that location»: delene i en delt lokasjon blir stående **og** ingen del flyttes inn dit, og en dels andre beholdning i en lokasjon teller som en del der.

## 2026-12-02 kl. 07:03 — Justas

### Oppgave
Justas ba om «commit and push» for endringen der en lokasjon med flere deler hoppes over.

### Plan
- Committe de 15 endrede filene (kode, tester, dokumenter) som e2e-porten i går kveld gikk ren på, og pushe `main`.
- Vente på CI og føre resultatet her.

### Resultat
- `bc6d759` «feat(categories): a location that holds several parts is left alone by category moves» er committet og pushet til `main` (24e3583..bc6d759). Loggcommiten `dcd5f4e` fra i går kveld fulgte med i samme push.
- CI-kjøring 46820025449 for `bc6d759` er grønn i alle fire jobber: Python (ruff, import-linter, pytest på SQLite), Frontend (OpenAPI-skjemadiff, ESLint, typecheck, Vitest), tests/app på Postgres 17 og End-to-end (Playwright, Chromium).
- Ingen kode er endret etter portene som er ført i seksjonen over.
- Ikke kjørt: `npm run e2e:production`.

- Justas bekreftet etterpå (kl. 07:03) lesningen av «skip that location»: delene i en delt lokasjon blir stående, ingen del flyttes inn dit, og en dels andre beholdning i en lokasjon teller som en del der. Punktet er lukket i `issues.md`; ingen kode endret.

### Åpne punkter
Ingen.
