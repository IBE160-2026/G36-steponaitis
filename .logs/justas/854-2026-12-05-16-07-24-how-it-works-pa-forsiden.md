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

### Åpne punkter
- Setningen «Two rounds are usually what you need» under «How many rounds» er en påstand i teksten. Verken PRD-en eller appen sier hvor mange runder som trengs; PRD-en sier bare at runde 2 bruker lokasjoner runde 1 frigjorde. Bekreft den eller fjern den fra `ROUNDS_TEXT` i `copy.ts`.
- Webkit feilet én gang i `plan-overview.spec.ts:530`: klikket på «All saved plans» i plate-menyen navigerte ikke, men testen gikk grønt ved ny kjøring. Følg med om den blir flaky.
