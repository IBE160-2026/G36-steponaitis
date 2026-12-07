# Recommendations-kantstier

## 2026-12-07 kl. 22:46 — Justas

### Oppgave
Justas ba om å pushe arbeidet med retro-punkt 32 og bygge retro-punkt 42 fra epic 5: seks kantfeil på Recommendations-siden (R7, L1, L2, L3, L4, L6).

### Plan
- Pushet `74b7798` og loggen `c87f28f` til `main`.
- En søkeagent bekreftet at alle seks feilene fortsatt fantes.
- Bygget med `bmad-build` (dispatch): [spec-epic-5-retro-item-42-recommendations-edge-paths.md](../../.docs/implementation-artifacts/spec-epic-5-retro-item-42-recommendations-edge-paths.md).
- Valg tatt i specen:
  - ny toast-tekst for en Apply all som ikke bruker noe;
  - `SendResult.notified` i stedet for `quietRejection`, fordi run aldri får `command_rejected`;
  - en korrupt rad leses som open, så en plan alltid laster.
- Review med tre lag.

### Resultat
- `0def233` fix(recommendations):
  - Apply all teller bare rader trykket regnet med som «skipped».
  - En Apply all som ikke bruker noe gir toasten «Nothing applied: the recommendations are outdated or kept in place.» og lagrer det dens egen revalidering fant.
  - Inline-varselet «The run stopped…» vises bare når det ikke kom noen toast.
  - En tilbakeflyttet anbefaling avvises som outdated.
  - `Recommendation` holder `status` og `outdated` i samsvar ved lasting.
  - Etter en tom kjøring får Run-knappen fokus.
  - Launcherens Apply all har fått samme toast.
  - AD-7, `EXPERIENCE.md` og `epics.md` er oppdatert, og `schema.ts` er regenerert. Retro-punktet er satt til `done` i `sprint-status.yaml`.
- Review: 13 funn. 6 er rettet, blant annet en reell feil der en Apply all uten effekt kastet sin egen revalidering, så raden ble stående som Open mens toasten sa «outdated». 5 er avvist og 2 var usanne (se specen).
- Sjekker:
  - pytest: 1576 bestått, 2 hoppet over;
  - ruff, format, import-linter og trace: rene;
  - Vitest: 983 bestått; tsc og ESLint: rene;
  - `npm run e2e -- recommendations apply-all launcher` i alle fire nettlesere: 56 bestått, 0 feilet, flaky eller hoppet over.
  - Hele e2e-suiten er ikke kjørt.
- Ikke pushet.

### Åpne punkter
- 8 retro-punkter står fortsatt åpne; ført på det eksisterende punktet i `issues.md`.
