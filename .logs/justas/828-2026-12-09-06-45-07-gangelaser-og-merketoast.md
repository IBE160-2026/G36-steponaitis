# Gangelåser i e2e og merke-toasten

## 2026-12-09 kl. 06:45 — Justas

### Oppgave
Justas ba om å pushe og rette de to siste punktene i `issues.md`:
1. e2e-kappløpet mellom `user-journeys` «uj1 fr46» og `aisle-names` «uj1 fr45».
2. Merke-toasten skal si «Run recommendations to continue», nå som en merkeendring holder Recommendations åpen.

### Plan
- Push først.
- Kappløpet:
  - Alle gangene B–I har en testskriver: fr46 skriver C/D/E/B (webkit får B), og `categories.spec` skriver G/H/I/F. Det er altså ingen ledig gang å flytte til.
  - `aisle-names` leser startlistene til B og D, så webkit kolliderte også, ikke bare firefox.
  - Løsning: en fillås per gang. fr46 tar låsen for sin gang mens lista er endret, og `aisle-names` tar låsen for B og D (den andre testen for B).
- Toasten: legg til « · Run recommendations to continue» i samme midtpunkt-stil som resten av toasten. Gjort direkte uten bmad-build (liten tekst- og testendring).

### Resultat
- Push `9f6e793..4992298`.
- Commit `7824bb0` (e2e):
  - Ny `frontend/e2e/support/aisle-lock.ts`: låsfiler i `os.tmpdir()/swp-e2e-aisle-locks/`, laget med `wx`, med arbeiderens pid. Låsene tas i navnerekkefølge og bare én gang per test.
  - En lås fra en arbeider som ikke lenger kjører, tas over.
  - Fixturen `aisleLock` i `support/test.ts` frigjør låsene i teardown, også ved tidsavbrudd, og stopper en ventende `take`.
  - Tidsgrensen er 240 s for fr45 og 300 s for fr46, så testene har tid til å vente på hverandre.
  - Kommentarene er rettet. «No spec writes aisle B» var feil; `categories.spec` bruker F–I, ikke G–I.
- Commit `93bd020` (tekst):
  - `marksChangedText` gir nå «Best-location marks changed · 3 recommendations are now outdated · Run recommendations to continue».
  - Toasten for kategoriflytt er uendret, fordi årsaken der er `moved`, som ikke holder steget åpent.
  - Oppdatert: copy- og best-locations-testene, e2e i `recommendations-outdated` og `best-locations-wall`, EXPERIENCE.md og `epics.md` (UX-DR28 og to AC-er).
- Sjekker:
  - ESLint, tsc og trace er rene. Vitest: 1074 bestått.
  - En egen node-sjekk av låsen bestod. Den viste at låsen tar over en foreldet lås, venter mens en annen holder den, stopper ventingen ved frigjøring, og avviser et nytt kall.
  - e2e `aisle-names categories recommendations-outdated best-locations-wall user-journeys` i fire nettlesere: 92 bestått.
  - `-g "fr45|fr46" --repeat-each=3`: 36 bestått.
  - Ingen låsfiler var igjen etterpå.
- Begge punktene i `issues.md` er lukket.

### Åpne punkter
Ingen.
