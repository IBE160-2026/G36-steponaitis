# Etikettsiden uten «Back to Overview»

## 2026-12-02 kl. 20:32 — Justas

### Oppgave
Justas ba om å fjerne «Back to Overview» fra etikettsiden (Location labels). Lenken sto i verktøylinjen ved siden av Print.

### Plan
- Finn alle steder teksten og lenken brukes (side, tekstkonstant, tester).
- Fjern lenken og alt som bare fantes for dens skyld.
- Kjør typecheck, lint, Vitest, trace og etikett-e2e i alle fire nettlesere.

### Resultat
- `frontend/modules/labels/labels-page.tsx`: lenken «Back to Overview» er fjernet fra verktøylinjen. Verktøylinjen har nå Print, gangvelgeren, overskriften og antallet. Importene `Link`, `buttonClassName`, `planStepHref` og `BACK_TO_OVERVIEW` er fjernet, og `LabelsView` tar ikke lenger `planId` (den ble bare brukt av lenken).
- `frontend/lib/copy/index.ts`: konstanten `BACK_TO_OVERVIEW` er fjernet (ingen andre brukte den).
- `frontend/tests/labels.test.tsx`: de to kallene til `LabelsView` sender ikke lenger `planId`.
- `frontend/e2e/labels-print.spec.ts`: påstanden om at lenken er skjult i utskrift er fjernet.
- Verifisert: `npm run typecheck` og `npm run lint` uten feil, `npm run test:web` 875 av 875 bestått, `npm run trace` OK (43 kjerne-FR har test), `npm run e2e -- labels` 20 av 20 bestått i chromium, firefox, msedge og webkit.
- Ikke kjørt: hele e2e-porten (`npm run e2e` uten filter) og `npm run test:py`; endringen berører bare etikettsiden i frontend.
- Committet som `66be000` og pushet til `origin/main` etter at Justas ba om «commit and push».
- CI: GitHub startet ingen kjøring for pushet (som i forrige økt), så CI ble startet manuelt med `gh workflow run CI --ref main`. Kjøring 46953786961 på `c118273` (inneholder `66be000`) er grønn i alle fire jobber: Frontend, Python, tests/app på Postgres 17 og End-to-end (Chromium).

### Åpne punkter
Ingen.
