# Ferdigstilling og bekreftelse før Demo version

## 2026-12-09 kl. 22:55 — Justas

### Oppgave
Justas har testet alle funksjonene og spurte hva som gjenstår før appen er ferdig, og om den kan leveres til læreren slik den er. Deretter: fiks de gjenværende åpne punktene først.

### Plan
- Gikk gjennom `sprint-status.yaml` (alle 109 stories og 126 retro-action items `done`), `issues.md` (to åpne punkter), siste logg, CI og den offentlige siden (`/api/health` svarer ok, forsiden 200, `feature_auth` og `feature_demo` på).
- Beslutninger fra Justas: Demo version skal spørre først når en innlogget bruker (ikke demo) trykker den; låsegrensen på 3 s lukkes som «fungerer som planlagt».
- Bygget med `bmad-build` (oneshot); spec: [spec-demo-version-asks-before-switching.md](../../.docs/implementation-artifacts/spec-demo-version-asks-before-switching.md).

### Resultat
- Commit `eefebe277c3f90207f7f92c9d44178f50a4c58c9`: bekreftelsesdialog «Switch to the demo account?» med «You are logged in as <bruker>. Demo version logs you out and logs you in as demo. To come back, log in again with your own password.», Cancel (fokusert) og Switch. Cancel/Escape endrer ingenting og gir fokuset tilbake til Demo version; Switch kjører Demo version. Gjelder forsiden og Log in-siden; utlogget besøkende og `demo` spørres aldri. Ny felles hook `frontend/modules/auth/demo-switch-confirm.tsx`, logikk og tekst i `frontend/modules/auth/api.ts`; EXPERIENCE.md oppdatert.
- Review (blind hunter): teksten «Your own plans stay saved.» var misvisende (planer er felles for alle brukere) – Justas valgte ny tekst; testsvakheter rettet; DemoFooter som dupliserer Demo version-knappen ført i `deferred-work.md`; resten avvist med begrunnelse i specens Review Triage Log.
- Lukket issues-punktet om 3 s `lock_timeout` (Story 6.4): fungerer som planlagt – en travel lagring får 503, og kommandoklienten prøver igjen 4 ganger (1, 2, 4, 8 s, `RETRY_DELAYS_MS` i `frontend/lib/commands/client.ts`), så ingenting går tapt. Ingen kodeendring.
- Verifisert: Vitest 1092 bestått; lint, typecheck, lint:imports og trace OK; pytest 1579 bestått, 2 hoppet over – to NFR-8-tidstester feilet under last fra samtidig e2e, men bestod når de ble kjørt alene (backend ikke endret); `npm run e2e` 768 bestått i chromium, firefox, msedge og webkit (0 feilet/flaky/hoppet over).

### Åpne punkter
- Etter deploy: klikk gjennom den offentlige siden (Demo version, en plan, Log out) og prøv den nye bekreftelsen med en egen konto.
- Sjekk kursets innleveringskrav (rapport, refleksjonsnotat, presentasjon, format, lærerens tilgang til GitHub-repoet) mot repoet – kravene finnes ikke i repoet.

## 2026-12-10 kl. 06:51 — Justas

### Oppgave
Commit og push, og fiks de to siste åpne punktene (sjekk av den offentlige siden etter deploy, og kursets innleveringskrav). Deretter: fiks det siste punktet (innleveringskravene).

### Plan
- Pushet `main` (9d2d932..9077d52), ventet på Vercel og CI.
- Sjekket den offentlige siden med `npm run e2e:public` og et eget skript i scratchpad som bare i nettleseren lot `/api/session` melde en innlogget egen bruker – slik ble bekreftelsen prøvd uten å lage en konto på den offentlige demoen.
- Lette etter innleveringskravene i repoet, i GitHub-organisasjonen IBE160-2026 og med nettsøk; fant emnesiden https://www.himolde.no/studier/emner/log/2026/host/ibe160.html.
- Sammenlignet kravene med repoet og skrev den dokumentasjonen som manglet for del 1. Refleksjonsrapporten (del 2) er gruppens egen vurdering og ble ikke skrevet av KI.

### Resultat
- Vercel-deploy av `9077d52` vellykket (GitHub-status «Vercel success» 05:35). CI på `main` grønn i alle jobber (Frontend, Python, tests/app på Postgres 17, E2E Chromium).
- `npm run e2e:public`: 3 bestått. Live-sjekk: dialogen «Switch to the demo account?» vises med riktig tekst, Cancel sender ingen `/api/auth/demo`, adressen forblir `/`, og fokus går tilbake til Demo version. Et første forsøk ventet forgjeves 30 s på Demo version-knappen (trolig kaldstart på Vercel); de to neste forsøkene gikk på første sidelasting.
- Innleveringskrav (emnesiden for høst 2026): mappeinnlevering i grupper. Del 1, 70 %: prosjektkode og funksjonalitet – en KI-generert applikasjon, der dokumentasjonen må vise hvordan KI ble brukt og hvordan koden ble kvalitetssikret. Del 2, 30 %: refleksjonsrapport med utviklingsprosessen, utfordringer og løsninger, kritisk vurdering av hvordan KI påvirket sluttresultatet, og etiske og teknologiske implikasjoner. Arbeidskrav: godkjent proposal – oppfylt (faglærerens tilbakemelding på briefen 6. okt.: «Gruppen kan gå videre»). Lengde, format og frist står ikke på emnesiden.
- Repoet er offentlig (læreren har tilgang). Del 1 dekket: appen og bevisene (specs, gjennomganger, tester, CI, retroer, logger) fantes, men ingen samlet oversikt. Commit `02fe5339f6145c71f1b29c0840545749fbe51eeb`: ny side [.docs/ki-bruk-og-kvalitetssikring.md](../../.docs/ki-bruk-og-kvalitetssikring.md) (verktøy, prosess med datoer, kvalitetssikring i åtte punkter, tall, kjente begrensninger, lenker til kildene; alle lenker sjekket) og en Dokumentasjon-seksjon i README som lenker til den.
- Del 2: ingen refleksjonsrapport i repoet.

### Åpne punkter
- Justas: skriv refleksjonsrapporten (del 2, 30 %): utviklingsprosessen, utfordringer og løsninger, kritisk vurdering av hvordan KI påvirket sluttresultatet, etiske og teknologiske implikasjoner. Sjekk lengde, format og frist i Canvas.

## 2026-12-10 kl. 16:26 — Justas

### Oppgave
Justas ba om å markere det siste åpne punktet (refleksjonsrapporten) som ferdig, fordi Justas skriver den selv.

### Plan
- Lukket punktet i `issues.md` etter Justas' beslutning; ingen andre endringer.

### Resultat
- `issues.md`: punktet om refleksjonsrapporten (IBE160 del 2, 30 %) markert `[x]` – Justas skriver rapporten selv. Ingen åpne punkter står igjen.

### Åpne punkter
Ingen.

## 2026-12-10 kl. 17:49 — Justas

### Oppgave
Justas spurte hva som gjenstår før appen kan leveres. Svar: ingen åpne punkter, alle stories `done`, bare refleksjonsrapporten (del 2, Justas skriver selv) og tre små punkter i `deferred-work.md`. Justas bestemte: dropp punkt 1 for godt (Alt+A/K/O gjør ingenting mens en endring lagres – tastatur er ikke viktig), fiks punkt 2 (flytlinjens nåværende steg mister view-query) og 3 (Log in-sidens DemoFooter dupliserer Demo version-knappen). Deretter: commit og push når e2e passerer.

### Plan
- Bygget med `bmad-build` (oneshot); spec: [spec-flow-bar-current-step-keeps-view-and-demo-footer-reuse.md](../../.docs/implementation-artifacts/spec-flow-bar-current-step-keeps-view-and-demo-footer-reuse.md).
- Punkt 2 løst likt launcher-fiksen fra retro item 51: steget på skjermen beholder visningen.
- Blind review (10 funn): 2 lappet, 1 delvis lappet, 3 false, 4 low avvist – begrunnet i specens Review Triage Log.

### Resultat
- Commit `17c24abb69bf1459d2731e71b6ab3836c87ba274`: flytlinjens steg på skjermen lenker til gjeldende adresse med query (aisle, listevisning, åpen del), uten scroll og prefetch; fra Category check åpner Categories fortsatt `/categories`. Felles hjelpere `stepOnScreenHref`/`stepLinkHref` i `frontend/lib/view-state/urls.ts` brukes av både launcheren og flytlinjen; `isStepView` flyttet til `frontend/lib/view-state/steps.ts`. `DemoFooter` på Log in bruker nå `DemoVersionButtonView` (ingen synlig endring). EXPERIENCE.md: flytlinje-raden har beslutningen, og snarveistabellen sier at Alt+A/O/K ikke gjør noe mens en endring lagres (ikke fikset, beslutning 2026-12-10). `deferred-work.md`: alle tre punktene markert løst.
- Overraskelse: første fulle e2e-kjøring feilet `uj7 searches for a part, opens its panel and closes it with Esc` i alle fire nettlesere – med delpanelet åpent ble Parts-lenken `?part=…`, og Next forhåndslastet den (`_rsc`-forespørsel). Rettet med `prefetch={false}` på lenken til siden som allerede vises.
- Verifisert: Vitest 1093 bestått; lint, typecheck, lint:imports, trace og ruff OK; `npm run e2e` 768 bestått i chromium, firefox, msedge og webkit (0 feilet/flaky/hoppet over). pytest ikke kjørt (ingen backend-endring).

### Åpne punkter
Ingen.
