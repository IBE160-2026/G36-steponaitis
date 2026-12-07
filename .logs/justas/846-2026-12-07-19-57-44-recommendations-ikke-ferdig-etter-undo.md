# Recommendations ikke ferdig etter undo

## 2026-12-07 kl. 19:57 — Justas

### Oppgave
Justas ba om å pushe arbeidet med punkt 39 og fortsette med retro-punkt 59 (`epic-7-retro-item-59`). Flytlinjen viste Recommendations som ferdig etter at en undo hadde gjort runden utdatert, mens toasten ba om en ny kjøring.

### Plan
- Pushet `fb4cd58` og loggen `e7b174d` til `main`.
- Bygget punkt 59 med `bmad-build` (oneshot): [spec-recommendations-step-not-done-after-undo.md](../../.docs/implementation-artifacts/spec-recommendations-step-not-done-after-undo.md).
- Valg: Recommendations er ikke ferdig så lenge siste kjøring har en anbefaling som er utdatert av en undo, altså i samme tilfelle som toasten ber om «Run recommendations to continue». Andre årsaker (moved, filled, marks, partner_aisle) teller fortsatt som avklart, slik den eksisterende testen låser det.
- Review med én uavhengig reviewer.

### Resultat
- `387a864` fix(summary):
  - ny `recommendations_done` i `backend/swp/domain/views/summary.py`;
  - to nye domenetester i `test_plan_summary.py` (håndlagde tilstander og fasit-scenario med undo);
  - `frontend/e2e/undo.spec.ts` sjekker nå `summary.steps` og lenken i flytlinjen etter undo;
  - regelen er oppdatert i EXPERIENCE.md og UX-DR6 i `epics.md`;
  - `epic-7-retro-item-59` er satt til `done`.
- Bevist: begge domenetestene og e2e-testen feiler med den gamle sjekken.
- Sjekker:
  - pytest: 1528 bestått, 2 hoppet over;
  - ruff, format, import-linter, ESLint og tsc: rene;
  - e2e i Chromium: `recommendations-outdated`, `apply-all`, `reset`, `recommendations-page` og `user-journeys` 17/17, `undo` 1/1.
  - Firenettleser-porten er ikke kjørt.
- Review: 10 funn. 7 er rettet eller lukket, 1 avvist, 1 godtatt som kjent kanttilfelle og 1 utsatt (se specen).
- Pushet til `main` (`387a864` og loggen).

### Åpne punkter
- Avgjør om en endring av best-location-merker som gjør anbefalinger i siste kjøring utdatert også skal la Recommendations stå ufullført til neste kjøring, slik undo nå gjør (ført i `deferred-work.md`).
- 14 retro-punkter står fortsatt åpne; ført på det eksisterende punktet i `issues.md`.
