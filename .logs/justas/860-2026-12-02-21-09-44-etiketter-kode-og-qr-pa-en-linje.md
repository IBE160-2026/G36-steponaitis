# Etiketter: plasseringskode og QR-kode på én linje

## 2026-12-02 kl. 21:09 — Justas

### Oppgave
Justas ba om nytt oppsett på plasseringsetikettene (Location labels, Story 14.1, FR-48): «A-01-01-01 qr», altså plasseringskoden og QR-koden på én linje. Delenummeret skal ikke lenger vises som tekst.

Min lesning, ikke bekreftet av Justas: QR-koden gir fortsatt delenummeret (som bestemt 2026-11-28); det er bare tekstlinjen med delenummeret som er borte.

### Plan
- Finn etikettkortet, testene og dokumentene som beskriver det.
- Legg koden og QR-koden side om side, fjern delenummerlinjen, og regn ut kortets høyde på nytt.
- Mål i nettleseren at koden får plass ved siden av QR-koden.
- Oppdater Vitest og e2e, og kjør typecheck, lint, Vitest, trace og etikett-e2e i alle fire nettlesere.
- Oppdater FR-48 i PRD og epics. Ingen spec: liten endring, gjort direkte som i [861 etikettsiden-uten-back-to-overview](861-2026-12-02-20-32-56-etikettsiden-uten-back-to-overview.md).

### Resultat
Ikke committet (Justas har ikke bedt om commit).

- **Etiketten** (`frontend/modules/labels/labels-page.tsx`): plasseringskoden i 20 pt halvfet til venstre, QR-koden på 22 mm til høyre, på samme linje. Tekstlinjen med delenummeret er fjernet. QR-koden er uendret: samme størrelse, og den koder fortsatt nøyaktig delenummeret.
- **Høyden er endret fra 36 mm til 26 mm** (QR-koden pluss 2 mm over og under), fordi kortet nå bare har én linje. Det gir 9 rader per A4-side i stedet for 7, altså 27 etiketter per side i stedet for 21. Fortsatt 3 per rad. Dette er mitt valg, ikke noe Justas ba om.
- **Lange koder:** ved siden av QR-koden er det plass til en kode på 10 tegn i 20 pt (målt: koden er 128 px bred, plassen er 136 px, likt i chromium, firefox og webkit). En kode på mer enn 10 tegn settes forholdsmessig mindre (`labelCodePt`, ned til 8 pt), slik at hele koden fortsatt står på linjen. Først en kode på over 25 tegn ender med ellipse. Demodataene har bare koder på 10 tegn.
- **Følge av at delenummeret er borte:** en plass med flere deler gir fortsatt én etikett per del. De ser like ut for øyet og skilles bare av QR-koden.
- **Tester:** `frontend/tests/labels.test.tsx` (ny test `fr48_a_long_code_is_set_smaller_so_it_fits_on_the_line`; kortets eneste tekst er koden), `frontend/e2e/labels-print.spec.ts` (koden og QR-koden ligger side om side på én linje, koden er hel, kortet er 26 mm høyt, ingen delenummertekst) og `frontend/e2e/user-journeys.spec.ts` (UJ-2 leser ikke lenger delenummerteksten).
- **Dokumenter:** FR-48 og ordlisten «Location label» i `prd.md` (med ny linje i `.memlog.md`), og FR-48-linjen, Epic 14-innledningen og kriteriet i Story 14.1 i `epics.md`, merket «decided 2026-12-02».
- **Verifisert:** `npm run typecheck` og `npm run lint` uten feil, `npm run test:web` 876 av 876 bestått, `npm run trace` OK (43 kjerne-FR har test), `npm run e2e -- labels-print user-journeys -g "labels|uj2"` 28 av 28 bestått i chromium, firefox, msedge og webkit. Skjermbilde av en rad sett med øynene: «A-01-01-01» og QR-koden står på én linje.
- **Ikke kjørt:** hele e2e-porten (`npm run e2e` uten filter) og `npm run test:py`; endringen berører bare etikettsiden i frontend.
- `sprint-status.yaml` er ikke rørt: Story 14.1 står fortsatt som `done`. Kriteriet som bare et menneske kan sjekke (QR-koden skannes til delenummeret) er ikke endret, og QR-koden tegnes som før.

### Åpne punkter
- Justas skriver ut en gate og ser at det nye oppsettet er som ønsket: kode og QR-kode på én linje, 26 mm høye etiketter, og at QR-koden fortsatt skannes til delenummeret (Story 14.1, FR-48).
- Justas bekrefter eller endrer etiketthøyden på 26 mm (var 36 mm); den ble valgt av Claude fordi kortet nå har én linje.

## 2026-12-02 kl. 21:32 — Justas

### Oppgave
Justas ba om «commit and push» av etikettendringen.

### Plan
- Commit av kode, tester og dokumenter i én commit, push til `origin/main`, og følg CI.

### Resultat
- Committet som `b999043` og pushet til `origin/main`.
- CI-kjøring 46960438564 på `b999043`: første forsøk feilet i jobben «tests/app on Postgres 17», bare på tidstesten `test_nfr8_command_plus_views_under_1_s` (raskeste av fem forsøk 1,14 s mot budsjettet 1 s). Commiten rører ikke backend. Jobben ble kjørt på nytt uten endringer og besto; kjøringen er grønn i alle fire jobber.
- Tidstesten har feilet på samme måte én gang før (2026-11-29, kjøring 46291662138) og ble da endret til å telle det raskeste av fem forsøk (`6b6b546`).

### Åpne punkter
- `test_nfr8_command_plus_views_under_1_s` feilet igjen i CI på Postgres 17 selv med fem forsøk (1,14 s mot 1,0 s, kjøring 46960438564) og besto ved ny kjøring; avgjør om budsjettet i CI skal ha mer margin.
- De to punktene fra forrige seksjon står fortsatt åpne.
