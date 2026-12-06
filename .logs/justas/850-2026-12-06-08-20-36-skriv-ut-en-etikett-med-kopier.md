# Skriv ut én etikett med kopier

## 2026-12-06 kl. 08:20 — Justas

### Oppgave
Gjøre det mulig å skrive ut bare én etikett på Labels-siden og velge antall kopier. Bygger på søket fra [sok-pa-labels-siden](851-2026-12-05-22-54-43-sok-pa-labels-siden.md).

### Plan
- En etikett velges med klikk på arket (eller `Enter`/`Space`; kortene er toggle-knapper) eller med Search (første etikett for treffet velges).
- En linje i verktøylinjen viser valgt etikett, feltet «Copies» (1–99, tekstfelt med numerisk tastatur som på Settings), «Print label» og «Clear».
- «Print label» henter etikettene på nytt (AD-17, som Print) og skriver ut bare den etiketten × kopier i valgt etikettype, på et eget print-only-ark; hovedarket er `print:hidden` så lenge. `afterprint` setter siden tilbake til å skrive ut gangen. En valgt etikett som ikke lenger finnes etter ny henting skrives aldri ut.
- `usePrintAfterRender` fikk en valgfri utskriftshandling, kalt med renderet som viser de ferske etikettene (Move list er uendret).

### Resultat
- Endret: `frontend/modules/labels/labels-page.tsx`, `frontend/lib/print/index.ts`, `frontend/lib/copy/index.ts`.
- Tester: 6 nye unit-tester i `describe("fr48 print one label")` (`frontend/tests/labels.test.tsx`); ny e2e `uj2 fr48 one chosen label prints alone in the number of copies asked for` i `labels-print.spec.ts`.
- Verifisert: unit 956/956, typecheck, ESLint, `npm run trace` OK; full e2e-port 700 bestått, 0 feilet/flaky/hoppet over i chromium, firefox, msedge og webkit. Skjermbilde sjekket (linja under overskriften, valgt etikett markert).
- Commit `289e239` (feat(labels): Print one chosen label in a number of copies), pushet til main.

### Åpne punkter
- Valg gjort uten avklaring: maks 99 kopier; valgt etikett beholdes ved bytte av gang; utskrift bruker etikettypen som vises. Bekreft eller juster.
- Ekte utskrift (skriver/PDF) av én etikett i flere kopier er ikke øyesjekket av forfatter.
- PRD FR-48, UX-dokumentene og Story 14.1 beskriver ikke utskrift av én etikett; oppdater hvis det skal spores (samme som punktet for søket).
