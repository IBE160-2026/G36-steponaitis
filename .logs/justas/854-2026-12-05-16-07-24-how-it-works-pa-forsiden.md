# How it works på forsiden

## 2026-12-05 kl. 16:07 — Justas

### Oppgave
Lenken «How it works» på forsiden skulle lande på en kort oppsummering av appen og hvordan den brukes. Subagenter skulle skrive flere tekstversjoner og senere tre design, slik at Justas kunne velge.

### Plan
- Tre subagenter skrev hver sin tekstversjon (trinnliste, prosa, korte merkede linjer). Justas valgte C og ba om utvidelser: pick groups, kategorier, settings med justerbare tall, etiketter og move list. Deretter kom en egen blokk om de tre reglene og hvor mange runder man bør kjøre.
- Fakta ble sjekket mot PRD-en (ordlisten: regel 1–3, runde) og koden: `steps.ts`, launcher-navn, Settings, Labels, Categories og meldingen «Round N found no recommendations …» på Recommendations.
- Teksten ble lagt i `copy.ts`. Tre subagenter bygde hver sitt design (A warehouse signage, B calm editorial, C stepper and cards) i egne filer, og alle tre ble vist i en midlertidig forhåndsvisning. Skjermbilder ble tatt i 1440 px og 390 px mot lokal dev med FEATURE_DEMO på og en database i scratchpad. Justas valgte A.

### Resultat
- Commit `10870cf`:
  - Ny `frontend/modules/front-page/how-it-works.tsx` (seksjon `#how-it-works`). Den viser innledning, fem trinn som gangskilt (Upload, Tune, Explore, Decide, Print), de tre reglene som reason-kort og rundene som en stripe av den trykte flyttelista.
  - Teksten ligger i `copy.ts` (`GUIDE_*`, `RULES_*`, `ROUNDS_*`).
  - De fire panelene «One part, start to finish» ligger nå i egen seksjon `#one-part`.
- Tester:
  - Ny enhetstest `nfr5_how_it_works_explains_the_steps_the_three_rules_and_the_rounds_above_the_panels`.
  - `e2e/front-page.spec.ts` sjekker guiden og at header-lenken lander på den. `e2e/user-journeys.spec.ts` peker på `#one-part`.
- Verifisert:
  - Lint, typecheck og 937 enhetstester er grønne.
  - E2e-gate: første kjøring ga 683 passed og 1 failed, i webkit `plan-overview.spec.ts:530` «uj1 start page lists the plan just created». Klikket på «All saved plans» i plate-menyen navigerte ikke. Testen berører ikke forsiden.
  - En ny full webkit-kjøring ga 171 passed, 0 failed/flaky/skipped. Chromium, firefox og msedge var grønne i første kjøring.
- `prettier --write` ble kjørt ved en feil og reformaterte hele filer, fordi prosjektet ikke har prettier-konfig. Filene ble satt tilbake (kopi i scratchpad) og endringene lagt inn på nytt for hånd. Commiten inneholder bare de faktiske endringene.

- Commiten og loggen er pushet til `main`.
- Setningen «Two rounds are usually what you need» blir stående etter at Justas bekreftet den («keep it»).

### Åpne punkter
- Webkit feilet én gang i `plan-overview.spec.ts:530`: klikket på «All saved plans» i plate-menyen navigerte ikke, men testen gikk grønt ved ny kjøring. Følg med om den blir flaky. (løst samme dag, se seksjonen kl. 18:42)

## 2026-12-05 kl. 18:42 — Justas

### Oppgave
Løse det siste åpne punktet: webkit-feilen i `plan-overview.spec.ts:530`, der klikket på «All saved plans» i plate-menyen ikke navigerte.

### Plan
- Les feilen og koden. `toolbar.tsx` viste plata så snart plansammendraget var lastet, mens menyens nylige planer kommer fra lista over lagrede planer (`usePlans`), som lastes for seg.
- Hypotese: lista kom mens menyen var åpen, og opptil fem planer pluss en skillelinje dyttet «All saved plans» ned under pekeren. Klikket traff da en annen plan, og URL-en ble `/plans/<annen id>/overview`.
- Bevis hypotesen med en e2e-test som holder lista tilbake, og kjør testen mot både gammel og ny kode.

### Resultat
- Commit `5f2e593` (fix): to deler.
  - `toolbar.tsx`: plata vises først når lista har svart (eller feilet). Til da holder plassholderen fra Story 12.5 plassen, så ingenting flytter seg.
  - `plan-plate.tsx`: den åpne menyen beholder elementene den åpnet med når lista hentes på nytt, for eksempel når vinduet får fokus igjen. Endringen vises neste gang menyen åpnes.
- Ny e2e-test «uj1 ux_dr5 the plate menu never changes under the pointer while it is open». Den holder lista tilbake, sjekker at plata venter, og tvinger fram en ny henting (`visibilitychange`) mens menyen er åpen.
  - En tidligere versjon av testen feilet mot gammel kode i chromium og webkit: den åpne menyen vokste fra 2 til 4–5 elementer.
  - `tests/commands.test.tsx` legger nå inn en tom liste (`PLANS_KEY`), fordi plata venter på den.
- Første versjon (bare frys av den åpne menyen) fikk `reuse-import.spec.ts` «plate menu reuses …» til å feile i webkit, fordi testen ventet på at nylige planer skulle dukke opp i en åpen meny. Derfor venter plata nå på lista.
- Commit `9ec4ba1` (test): `category-moves.spec.ts` feilet én gang i firefox fordi toasten lukket seg etter sine 10 s før testen klikket Undo; sjekkene i mellom tok over 10 s under last. Testen holder nå pekeren på toasten (UX-DR14).
- Én kjøring stoppet opp i firefox: tester «varte» i 22 min mot en grense på 3 min, og firefox startet ikke. Mest sannsynlig sov maskinen. En ny firefox-kjøring av spec-en ga 20 av 20.
- Verifisert:
  - Lint, typecheck og 937 enhetstester er grønne.
  - Plate-menytestene gikk 10 ganger i fire nettlesere, 120 passed.
  - Full e2e-gate i fire nettlesere: 688 passed, 0 failed/flaky/skipped.
- Det åpne punktet om webkit-feilen er lukket i `issues.md`.

### Åpne punkter
Ingen.

## 2026-12-05 kl. 19:03 — Justas

### Oppgave
Flytte How it works på forsiden ut i et eget vindu: knappen øverst på siden skal åpne informasjonen i et popup-vindu i stedet for å vise den som en seksjon lenger ned. I tillegg fjerne den ene av de to Log in-knappene, den øverst til høyre i headeren.

### Plan
- La How it works-lenken i headeren bli en knapp (Radix `Dialog.Trigger`) som åpner guiden i en modal dialog over siden, slik som de andre dialogene i appen (`manual-move-dialog.tsx`).
- Fjerne How it works-seksjonen fra siden og den konturerte Log in-lenken i headeren; Log in finnes da bare i heroen.
- Oppdatere enhetstester, e2e og UX-dokumentene (DESIGN.md, EXPERIENCE.md).

### Resultat
- `frontend/modules/front-page/how-it-works.tsx`: nå en klientkomponent med `HowItWorksGuide` (stegene, de tre reglene, antall runder) og `HowItWorksDialog` (knappen og dialogen). Tittel og Close står fast mens guiden scroller; Escape, Close eller klikk utenfor lukker, og fokus går tilbake til knappen. Scrollområdet tar fokus, så det kan scrolles med tastaturet.
- `front-page.tsx`: headeren har bare logo, navn og How it works-knappen; seksjonen er borte fra `<main>`. `copy.ts`: `HOW_IT_WORKS_ID` fjernet, `CLOSE_GUIDE` lagt til.
- Tester: `frontend/tests/front-page.test.tsx` (header uten lenker, guiden ikke på siden før dialogen åpnes, guidens innhold) og ny e2e `nfr5 uj5 How it works opens the guide in a dialog over the front page` i `frontend/e2e/front-page.spec.ts` (åpne, innhold, passer i vinduet ved 1280×500 og scroller, Escape gir fokus tilbake, Close, ingen sideveis scroll ved 320 px).
- Verifisert: lint, typecheck, `npm run test:web` (938 grønne), `npm run trace`, og uj5-e2e (front-page + user-journeys) grønn i chromium, firefox, msedge og webkit (20/20). Skjermbilder av dialogen ved 1280 og 390 px sett over.
- DESIGN.md og EXPERIENCE.md beskriver nå headeren med How it works-knapp som åpner dialog, og Log in bare i heroen (brukerbeslutning 2026-12-05).
- Commit `8ad5b6a`, pushet til `origin/main` på brukerens beskjed.

### Åpne punkter
Ingen.
