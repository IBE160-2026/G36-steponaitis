# Launcher og slette-overleveringer

## 2026-12-08 kl. 17:30 — Justas

### Oppgave
Pushe punkt 50 og bygge retro-punkt 51 fra epic 6 (`epic-6-retro-item-51-launcher-and-delete-hand-offs-keep-the-c`, R3/R4/R5). Launcheren mistet filteret når du åpnet steget du allerede sto på. Launcheren og plan-platemenyen viste planer som var slettet et annet sted. En slettet plan lot nøklene sine ligge igjen i localStorage.

### Plan
- Spesifikasjon: [spec-epic-6-retro-item-51-launcher-and-delete-hand-offs.md](../../.docs/implementation-artifacts/spec-epic-6-retro-item-51-launcher-and-delete-hand-offs.md). Godkjent etter to beslutninger fra Justas:
  - En plan som er borte, forsvinner fra den åpne platemenyen. Ingenting legges til eller flyttes.
  - Spesifikasjonen beholdes samlet (ca. 1900 tokens).
- Steget på skjermen lukker bare skuffen, og lenken er nåværende URL.
- Plan-lista hentes på nytt når launcheren eller platemenyen åpnes.
- `forgetPlanStorage` kalles etter sletting og på hver `plan_not_found` med kjent plan-id.

### Resultat
- Commit `d51bbd9` (frontend + dokumenter). Endringene:
  - `launcher.tsx`: `isStepView`, `entryTarget` og henting på nytt i `openDrawer`. `Launcher` er pakket i `Suspense` på grunn av `useSearchParams`.
  - `plan-plate.tsx`: `onMenuOpen`, `plans` og `openMenuItems`. «Borte» avgjøres mot hele plan-lista, ikke de fem som vises.
  - `toolbar.tsx`: kobler platemenyen til plan-lista.
  - `storage.ts`: `forgetPlanStorage`.
  - `query-errors.ts`: kaller `forgetPlanStorage`.
  - `saved-plans-page.tsx`: `deletePlanAndForget`.
- Docs: AD-20 i `ARCHITECTURE-SPINE.md`, radene Plan plate og Launcher i `EXPERIENCE.md`, og `sprint-status.yaml`-punktet er satt til `done`.
- Tester:
  - 23 nye Vitest-er (`fr8/fr9/fr12_retro51_…`).
  - e2e: to nye i `launcher.spec.ts` og én i `delete-plan.spec.ts`.
  - Plate-testen i `plan-overview.spec.ts` er skrevet om: den åpne menyen får aldri nye punkter og flytter seg ikke, mens en borte plan forsvinner.
- Review: én runde med tre lag, 15 funn.
  - 5 fikset. Det viktigste: «borte» ble avgjort mot de fem som vises, så en plan som bare ble skjøvet ut, forsvant. Dette fikk også e2e-testen til å feile i msedge.
  - 8 avvist, 1 ikke reelt.
  - 1 utsatt i `deferred-work.md`: flytbarens nåværende steg mister også query (det fantes fra før).
- Sjekker: Vitest 1023 bestått; tsc, ESLint og trace rene. `npm run e2e -- launcher delete-plan saved-plans plan-overview reuse-import` i fire nettlesere: 152 bestått (0 feilet, flaky, hoppet over). Backend er urørt, så pytest ble ikke kjørt. Hele e2e-suiten ble ikke kjørt.
- Punkt 50 (`dd682b7`, `82d51b8`) ble pushet i starten av økten.

### Åpne punkter
- Ustabil e2e-test: `uj1 ux_dr5 the flow bar keeps its place while the plan plate loads` (`plan-overview.spec.ts:516`) feilet én gang i chromium under parallell last. Move list flyttet seg 14 px til venstre. Det ser ut som skriftbytte, fordi testen ikke venter på `document.fonts.ready`. Den besto 15 av 15 ganger alene og i ny full kjøring.
- 6 retro-punkter gjenstår (sporet i `issues.md`): #60, #80, #85, #86, #87, #93.
