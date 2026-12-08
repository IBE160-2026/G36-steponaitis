# Slettet plan bare for planen på skjermen

## 2026-12-08 kl. 07:04 — Justas

### Oppgave
Pushe punkt 42 og bygge retro-punkt 50 fra epic 6 (`epic-6-retro-item-50-scope-the-plan_not_found-hook-to-the-pla`, R2/R14). Før dette viste en sen 404 for plan A «This plan was deleted.» og åpnet `/plans`, selv om planleggeren allerede hadde byttet til plan B.

### Plan
- Spesifikasjon: [spec-epic-6-retro-item-50-scope-plan-not-found-hook.md](../../.docs/implementation-artifacts/spec-epic-6-retro-item-50-scope-plan-not-found-hook.md). Godkjent to ganger: først som skrevet, så etter en ny beslutning fra review.
- Den felles feilkroken leser planen fra spørringsnøkkelen eller fra kommandoen. Den reagerer bare når det er planen i adresselinjen (`/plans/<id>` og under). Plan-GET-er sender med TanStacks abort-signal.
- Review runde 1 fant at abort-signalet brøt dra-og-slipp på Locations-veggen: et slipp før hover-forhåndsvisningen svarte, ble ignorert. Koden ble rullet tilbake. Justas valgte: ingen signal for dra-forhåndsvisningen. Deretter bygd på nytt.

### Resultat
- Commit `dd682b7` (frontend + dokumenter). Endringene:
  - `query-errors.ts`: `handleQueryError(error, effects, planId?)`, `planIdOfQueryKey`, `queryErrorHandler`.
  - `urls.ts`: `planIdOfPath`.
  - Ny `app/query-client.ts` med `createAppQueryClient`, brukt av `providers.tsx`.
  - `client.ts`: `reject()` sender med planen; `notified` er sann bare når kroken viste toast.
  - `getJson(url, signal?)`; signalet sendes med i alle plan-spørringer unntatt `previewQuery` i `drag-context.tsx`.
- Docs: AD-12-punktet i `ARCHITECTURE-SPINE.md`, `.memlog.md` og raden «Plan deleted while open» i `EXPERIENCE.md`. `sprint-status.yaml`-punktet er satt til `done`.
- Tester: 18 nye Vitest-er `ad12_fr8_retro50_…`. De dekker hver rad i matrisen, appens egen oppkobling (adresselinje `/plans/B/…`) og et ekte slipp mens forhåndsvisningen laster.
- Review: to runder med tre lag.
  - Runde 1: 13 funn. Dra-funnet ga en intent-gap-sløyfe. 3 fikset i ombyggingen, 5 avvist, 4 ikke reelle.
  - Runde 2: 11 funn. 3 fikset, 7 avvist, 1 ikke reelt. Edge-case-laget fant ingenting.
  - Ingenting utsatt.
- Sjekker: Vitest 1000 bestått; tsc, ESLint og trace rene. `npm run e2e -- delete-plan launcher saved-plans drag plan-overview` i chromium, firefox, msedge og webkit: 152 bestått (0 feilet, flaky, hoppet over). Backend er urørt, så pytest ble ikke kjørt. Hele e2e-suiten ble ikke kjørt på nytt.
- Punkt 42 (`0def233`, `b7924bd`) ble pushet i starten av økten.

### Åpne punkter
- Ingen nye. 7 retro-punkter gjenstår (sporet i `issues.md`): #51, #60, #80, #85, #86, #87, #93.
