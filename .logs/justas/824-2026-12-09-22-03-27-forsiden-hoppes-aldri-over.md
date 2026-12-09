# Forsiden hoppes aldri over

## 2026-12-09 kl. 22:03 — Justas

### Oppgave
Når appen åpnes fra en lenke skal landingssiden (demoforsiden `/`) alltid vises først; den ble noen ganger hoppet over. Ønsket flyt: åpne appen → landingsside → Log in / Demo version / Create account → jobbe med planen. Lukker man appen og åpner den igjen, starter man på landingssiden. Samme knapper for innloggede, ingen Continue-knapp.

### Plan
- Årsak: forsiden vistes bare med FEATURE_AUTH og FEATURE_DEMO på **og** uten gyldig økt; en innlogget besøkende (cookie gyldig i 30 dager) gikk rett til saved plans, og dyplenker åpnet siden direkte.
- Bygget med `bmad-build`; spec: [spec-landing-page-never-skipped.md](../../.docs/implementation-artifacts/spec-landing-page-never-skipped.md).
- Beslutninger fra Justas: innloggede ser samme forside med samme knapper; reload (F5) beholder siden; Tilbake inn fra en annen side, gjenåpnet fane og gjenopprettet nettleserøkt gir forsiden; en ny fane åpnet fra appen selv (Ctrl/midtklikk) åpner den klikkede siden.

### Resultat
- Commit `c2a2dbac2352a8a44435794f0a086b6ab863cb5c` (pushet til origin/main 2026-12-09 sammen med loggcommiten): `homeDecision` viser forsiden for alle økter når begge flaggene er på; sidevakten (`frontend/modules/auth/auth-guard.tsx`) sender første side i en lasting som åpner appen (navigate/back_forward/prerender, ikke fra en side i appen etter `document.referrer`) til `/` og husker siden, som åpnes etter Log in, Create account eller Demo version. Lokal installasjon (flagg av) er uendret. EXPERIENCE.md oppdatert.
- Review (blind hunter, edge case, verification gap): to intensjonshull avklart med Justas og fikset, tre små patcher; resten avvist med begrunnelse i specens Review Triage Log.
- Verifisert: `npm test` (pytest 1581 bestått, 2 hoppet over; Vitest 1090 bestått), lint, typecheck, lint:imports, trace OK; `npm run e2e` 764 bestått i chromium, firefox, msedge og webkit (0 feilet/flaky/hoppet over); `npm run e2e:production` 3 bestått.

### Åpne punkter
- En innlogget bruker (ikke demo) som trykker Demo version på forsiden blir logget inn som `demo` (følger av «samme knapper»); vurder om det er greit på den offentlige demoen.
