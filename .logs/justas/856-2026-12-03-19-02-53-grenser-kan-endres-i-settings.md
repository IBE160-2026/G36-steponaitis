# Klassegrenser og plukkgruppe-minimum kan endres i Settings

## 2026-12-03 kl. 19:02 — Justas

### Oppgave
Justas ba om at antall plukk som avgjør hvilken gruppe en del hører til, skal kunne endres i Settings: for fast-moving, medium-moving, slow-moving og for plukkgrupper. Til nå sto tallene skrivebeskyttet på siden og kunne bare endres i `backend/settings/analysis.toml` før en plan ble opprettet (FR-18).

### Plan
- Bygget med `bmad-build`. Spec: [spec-adjust-class-limits-in-settings.md](../../.docs/implementation-artifacts/spec-adjust-class-limits-in-settings.md) (status `done`).
- To spørsmål ble stilt før specen ble godkjent, og Justas svarte:
  - **Eksisterende arbeid:** «Only before any work». Tallene kan bare lagres mens planen ikke har noen kjøring og ingen flytt.
  - **Rekkevidde:** «This plan only». Bare den åpne planen endres. Nye planer starter fortsatt fra `analysis.toml`.
- Justas godkjente hele specen (ca. 1 900 tokens, over målet på 1 600) med «Approve and continue».
- En byggeagent implementerte specen. Deretter leste tre uavhengige reviewere diffen, og funnene ble vurdert ett for ett (tabellen står i specen under «Review Triage Log»).

Valg jeg (Claude) tok uten å spørre:
- Den låste siden har en **Reset…**-knapp med den vanlige reset-bekreftelsen, slik at planleggeren slipper å lete etter Reset i Recommendations-menyen. Dette sto i oppsummeringen Justas godkjente.
- Tallene må være hele tall fra 1 til 1 000 000, med fast > medium > slow.
- Feltene er tekstfelt med talltastatur, ikke `type="number"`, slik at siden selv kan forklare alt som er skrevet feil («2.5», «abc»).
- Perioden (måneder) kan ikke endres i appen. Den ble ikke nevnt i oppgaven.

### Resultat
Committet lokalt som `9fc5cf8` («feat(settings): Change the class limits and the pick-group minimum per plan»). Ikke pushet.

- **Settings-siden:** fire tallfelt (laveste antall plukk for Fast-moving, Medium-moving og Slow-moving, og laveste antall felles jobber for Pick group), hvert med området ved siden av («30 or more picks», «6–29 picks»), som følger det som skrives. Dead stock og perioden er tekst. Knappene **Save** og **Discard changes**. Feil vises som en setning under feltet etter et avvist Save.
- **Lagring:** én kommando `set_analysis_settings`. Serveren regner ut klassene og plukkgruppene på nytt fra planens import og lagrer innstillingene og analysen i samme oppdatering. Alle visninger følger. Toasten sier hva som endret seg: «Settings saved. 36 parts changed movement class. The plan has 127 pick groups.»
- **Låst plan:** har planen en kjøring eller et flytt (også flytt som opphever hverandre), viser siden tallene skrivebeskyttet med setningen «The settings can be changed only before the first run or move. Reset the plan to change them.» og **Reset…**. Etter Reset, eller når alle flytt er angret på en plan uten kjøring, kan tallene endres igjen. Serveren avviser kommandoen med 409 uansett hva siden viser. Best-location-merker og keep-merker låser ikke.
- **Bare denne planen:** siden sier «Changes apply to this plan only. A new plan starts with the values in the config file.» En annen plan på samme import beholder sine tall.
- **Oversikten** viser fortsatt innstillingene skrivebeskyttet, med lenke til Settings.
- **Backend:** ny modul `backend/swp/domain/analyze.py` (én felles utregning av analysen for ny plan og for kommandoen), `has_work` i `domain/planning.py`, `settings_editable` i plansammendraget. Analysen leses nå under skrivelåsen for hver kommando (`store/plans.py`, `app/commands.py`). Ingen databasemigrering og ingen ny form på lagret JSON.
- **Frontend:** `frontend/modules/settings/settings-form.ts` (ny) og `settings-page.tsx`. Reset-bekreftelsen er flyttet til `frontend/components/common/reset-plan-confirm.tsx` og brukes både av Settings og Recommendations.
- **Dokumenter:** PRD (FR-2, FR-10, FR-18, A-13, §10), EXPERIENCE.md (Settings-raden og Saving-raden), DESIGN.md, arkitektur-spinen (AD-3, AD-4, AD-6), de tre `.memlog.md`-filene og toppteksten i `analysis.toml`. Verdiene i `analysis.toml` er urørt.

Verifisert av meg i denne økten:
- `npm run lint:py`, `ruff format --check`, `npm run lint:imports` (5 kontrakter holdt), `npm run lint`, `npm run typecheck`: rene.
- `npm test`: 1470 backend-tester bestått (2 hoppet over, bare SQLite) og 912 frontend-tester bestått.
- `npm run trace`: bestått, FR-18 har 91 tester.
- `npm run e2e` kjørt to ganger (etter byggingen og etter review-rettelsene): 672 bestått i chromium, firefox, msedge og webkit, 0 feilet, 0 ustabile, 0 hoppet over. De to nye testene (`uj1 fr18 …`) besto i alle fire.
- Målt på eksempeldataene med lavest mulige grenser (3/2/1 og plukkgruppe-minimum 1): én handling pluss alle visninger tok 0,50 s (grense 1 s), og plukkgruppe-visningen var 1,69 MB (grense 4 MB).

Review: 18 funn. 8 ble rettet (to testhull i e2e, den dupliserte reset-bekreftelsen, et manglende typenavn og fire dokumentrettelser), 1 ble utsatt (se åpne punkter), 9 ble avvist med begrunnelse i specen.

Ikke endret: eldre planleggingstekst som fortsatt beskriver Settings som skrivebeskyttet (`epics.md` UX-DR22 og Story 1.9) og de to mockupene (`components-sheet.svg`, `features-menu.svg`). Mockupene viser det som nå er den låste tilstanden.

### Åpne punkter
- Testene mot Postgres er ikke kjørt for denne endringen (lokalt kjøres SQLite). De kjøres først i CI etter push; se etter at CI blir grønn.
- Tall som er skrevet i Settings, men ikke lagret, forsvinner uten varsel når planleggeren forlater siden. Avgjør om siden skal varsle.
- En feilmelding under et felt som allerede har fokus, blir ikke lest opp av skjermleser, fordi den felles `InputError` ikke er et live-område. Gjelder også signup, New Plan, keyword rules og Manual move. Ført i `deferred-work.md`.

## 2026-12-03 kl. 20:41 — Justas

### Oppgave
Justas skrev «push, fix last 3 issues»: push arbeidet, og løs de tre åpne punktene fra økten over (Postgres-testene i CI, tall som forsvinner uten varsel i Settings, og feilmeldinger som ikke leses opp av skjermleser).

### Plan
- Pushe og følge CI til den er grønn (punkt 1).
- Punkt 2 og 3 ble gjort direkte, uten ny spec: samme byggeagent som kjente Settings-koden fikk en skriftlig bestilling, og jeg leste diffen og kjørte portene selv.
- Valg jeg (Claude) tok for punkt 2: en toast etter at siden er forlatt, ikke en sperrende dialog. Next.js kan ikke stoppe all navigasjon (launcher, nettleserens Tilbake), mens en toast som følger URL-en dekker alle veier. Justas bekreftet: «toast is fine».

### Resultat
Committet som `e17bcb2` («fix(settings): Keep unsaved numbers and say so after leaving; announce field errors») og pushet til `origin/main`. Første push i økten var `0a782bc..8f916a5` (funksjonen `9fc5cf8` og loggen).

- **Punkt 1, Postgres i CI:** CI-kjøring 47174527534 på `8f916a5` ble grønn i alle fire jobber, også «tests/app on Postgres 17».
- **Punkt 2, tall som ikke er lagret:**
  - Tallene som er skrevet, blir stående i skjemaet når planleggeren kommer tilbake til Settings i samme fane. De ligger per plan i minnet (`frontend/modules/settings/settings-draft.ts`) og fjernes ved lagring, Discard changes, Reset fra siden og når planen har fått en kjøring eller et flytt.
  - Forlates siden med slike tall, kommer én toast: «The settings were not saved. The numbers you typed are still on the Settings page.» med handlingen «Open Settings». Den følger URL-en, så den kommer ved lenker, launcheren og nettleserens Tilbake og Frem. Nytt felles register `frontend/lib/unsaved/` og `components/common/app-shell/unsaved-notice.tsx`.
  - Ved reload eller lukking spør nettleseren først (`beforeunload`), så lenge skjemaet har ulagrede tall.
- **Punkt 3, feilmeldinger for skjermleser:** ny felles `InputErrorSlot` i `frontend/components/common/input.tsx`: et `aria-live="polite"`-område som alltid står under feltet og er tomt uten feil. Brukes i Settings, Create account, New Plan (plannavn, lagrede planer, filfliser) og keyword rules. Manual move hadde allerede sitt eget område og er urørt (påstanden i forrige logg om at den også var rammet, var feil). `InputError` har fortsatt ikke `role="alert"`.
- **Dokumenter:** EXPERIENCE.md (Settings-raden, Input-raden, skjermleserpunktet), UX-`.memlog.md`, og `deferred-work.md` der funnet nå står som løst.

Verifisert av meg:
- `npm run lint`, `npm run typecheck`: rene. Vitest: 933 bestått. `npm run trace`: bestått. Ingen backend-fil er endret siden forrige fulle backend-kjøring.
- `npm run e2e`: 676 bestått i chromium, firefox, msedge og webkit, 0 feilet, 0 ustabile, 0 hoppet over. Den nye testen `uj1 fr18 numbers typed in settings stay there and a toast says they were not saved` besto i alle fire, også steget med nettleserens Tilbake.
- CI-kjøring 47181317027 på `e17bcb2`: grønn i alle fire jobber etter ett nytt forsøk. Første forsøk på e2e-jobben ble avbrutt av tidsgrensen på 20 minutter. Ingen test feilet: installasjonen av Playwright-nettleseren tok 12 minutter på CI-maskinen, og 167 av 169 tester hadde bestått da jobben ble stoppet. Jeg startet den avbrutte jobben på nytt, og den besto på 13 minutter.

Kjent: tallene ligger i minnet per fane, så de overlever også Log out og Log in i samme fane.

### Åpne punkter
- Ikke sjekket av et menneske: at en skjermleser faktisk leser opp feilmeldingen under et felt som har fokus, og at nettleseren spør ved reload eller lukking med ulagrede tall i Settings. Bare markeringen og lytteren er testet.
- E2E-jobben i CI har liten margin mot tidsgrensen på 20 minutter: testene tok 13 minutter, og ett forsøk ble avbrutt da nettleserinstallasjonen var treg. Vurder å heve grensen eller mellomlagre nettleseren.

## 2026-12-03 kl. 21:12 — Justas

### Oppgave
Justas skrev «everything works fine, fix the last 2 issues»: løs de to åpne punktene fra økten over (kontroll som bare et menneske kan gjøre, og liten margin for e2e-jobben i CI).

### Plan
- Punkt 1: automatisere det som kan automatiseres (nettleserens spørsmål ved lukking), og spørre Justas om skjermleser-delen, som bare et menneske kan bekrefte.
- Punkt 2: finne hva som faktisk var tregt i den avbrutte CI-jobben før grensen endres.
- Gjort direkte, uten spec.

### Resultat
Committet lokalt som `2c4741a` («ci: Give the e2e job 35 minutes; test the browser's leave prompt in Settings»). **Ikke pushet:** Justas ba ikke om push denne gangen, og et forsøk på commit og push i én kommando ble stoppet av tillatelsessystemet.

- **Skjermleser (bekreftet av Justas):** på spørsmålet om skjermleseren faktisk leser opp feilmeldingen under et felt i Settings når Enter trykkes med et galt tall, svarte Justas «Yes, I checked it».
- **Nettleserens spørsmål ved lukking:** ny e2e-test `uj1 fr18 the browser asks before numbers typed in settings are thrown away` i `frontend/e2e/plan-overview.spec.ts`. Med ulagrede tall spør nettleseren når fanen lukkes, og tallene står igjen når man blir. Etter Discard changes spør den ikke. Kjørt 4 ganger i hver av chromium, firefox, msedge og webkit: 16 av 16 bestått. Hele `plan-overview.spec.ts` i fire nettlesere: 48 bestått.
  - I WebKit lukker ikke Playwright fanen ved denne typen lukking, heller ikke på en side der ingenting er skrevet. Det er testverktøyet, ikke appen: ingen spørsmål ble stilt. Testen beviser derfor «spør ikke» på en annen måte der (skriv på nytt, lukk på nytt, nøyaktig ett spørsmål til).
- **CI-grensen:** `timeout-minutes` for e2e-jobben i `.github/workflows/ci.yml` er hevet fra 20 til 35. Loggen fra den avbrutte jobben viste at det ikke var nedlastingen av nettleseren som var treg, men apt-pakkene (skrifter og biblioteker) fra Ubuntu-speilet til CI-maskinen: 12 minutter mot normalt 1 til 2. Å mellomlagre nettleseren ville derfor ikke hjulpet. 12 minutter installasjon pluss 13 minutter tester får plass innenfor 35.
- CI på loggcommiten `09c7843` (kjøring 47187921357) ble grønn i alle jobber.
- `npm run lint` og `npm run typecheck`: rene. Ingen appkode er endret i denne runden, så den fulle e2e-porten er ikke kjørt på nytt.

### Åpne punkter
Ingen.
