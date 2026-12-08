# Behold valgt flytting og gang

## 2026-12-08 kl. 20:02 — Justas

### Oppgave
Pushe punkt 80 og bygge retro-punkt 85 fra epic 10 (`epic-10-retro-item-85-keep-the-selected-move-and-chosen-aisl`, R1/R2/R14/V3).
- R1: One aisle fra Whole warehouse mistet den valgte flyttingen.
- R2: et klikk mens neste gang lastet sendte planleggeren tilbake til forrige gang.
- R14: Edit best-location marks tok med en død `?part=`.

### Plan
- Spesifikasjon: [spec-epic-10-retro-item-85-keep-selected-move-and-aisle.md](../../.docs/implementation-artifacts/spec-epic-10-retro-item-85-keep-selected-move-and-aisle.md). Godkjent uten åpne spørsmål.
- Regel: den lagrede gangen beholdes hvis flyttingen starter eller slutter der, ellers åpnes gangen den starter i.
- `selectMove` og lenken bruker den valgte gangen.

### Resultat
- Commit `5107aff` (frontend + sprint-status). Endringene:
  - `aisle-choice.ts`: `aisleForMove`, `moveTouchesAisle` og `selectMoveHref`.
  - `locations-page.tsx`: One aisle åpner flyttingens gang.
  - `aisle-mode.tsx`: et klikk på en flytting som ikke berører den valgte gangen, gjør ingenting.
  - `locations-wall.tsx`: lenken bruker den valgte gangen og har ingen `part`.
- Tester:
  - Nye Vitest-er `fr42_retro85_…` i `warehouse.test.tsx`.
  - e2e: rundturen i `locations-warehouse.spec.ts`, og klikk mens neste gang laster i `locations-wall.spec.ts`.
- Review: én runde med tre lag, 12 funn.
  - 6 fikset. Det viktigste: et klikk på forrige gangs vegg skrev en død `?rec=` som ble liggende i URL-en.
  - 5 avvist, 1 ikke reelt. Ingenting utsatt.
- Sjekker: Vitest 1052 bestått; tsc, ESLint og trace rene. `npm run e2e -- locations best-locations` i fire nettlesere: 112 bestått før og etter rettingene (0 feilet, flaky, hoppet over). Backend er urørt, så pytest ble ikke kjørt. Hele e2e-suiten ble ikke kjørt.
- Punkt 80 (`2ef1213`, `701c68c`) ble pushet i starten av økten.

### Åpne punkter
- 3 retro-punkter gjenstår (sporet i `issues.md`): #86, #87, #93.
