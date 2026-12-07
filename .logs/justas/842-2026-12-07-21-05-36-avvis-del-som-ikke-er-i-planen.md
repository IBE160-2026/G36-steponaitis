# Avvis del som ikke er i planen

## 2026-12-07 kl. 21:05 — Justas

### Oppgave
Justas ba om å pushe arbeidet med retro-punkt 27 og bygge retro-punkt 30 fra epic 4: `manual_move` og forhåndsvisningen skal avvise en del som ikke er i planen («No part {part} in this plan.»).

### Plan
- Pushet `fac6fe1` og loggen `53e9a08` til `main`.
- Undersøkelse: hver Inventory-del får en analyseoppføring, så en del med lager er alltid i `listed_parts`. Bare et ukjent delenummer sendt via API-et når hit. Før ble det avvist som «{part} has no stock at {from}.».
- Bygget med `bmad-build` (oneshot): [spec-epic-4-retro-item-30-refuse-unlisted-part.md](../../.docs/implementation-artifacts/spec-epic-4-retro-item-30-refuse-unlisted-part.md).
- Review med én blind reviewer.

### Resultat
- `51c6d93` fix(moves):
  - ny første regel i `planning._refusal` med setningen fra den nye hjelperen `not_in_plan`, som også brukes av keep og delpanelet;
  - domenetester for regelen og rekkefølgen, samt en test som binder `listed_parts` til `data.parts`;
  - API-test for kommando (409) og forhåndsvisning med en ekte, tom målplassering;
  - retro-punktet er satt til `done` i `sprint-status.yaml`.
- Bevist: de 4 nye testtilfellene feiler uten regelen.
- Sjekker: pytest 1567 bestått, 2 hoppet over; ruff, format, import-linter og trace rene. Ingen frontend-endring.
- Review: 5 funn. 4 er rettet, 1 utsatt (se under).
- Ikke pushet.

### Åpne punkter
- Drag-kommandoene (`move_parts`, `put_together`, `swap`) avviser fortsatt et ukjent delenummer med «has no stock at» i stedet for «No part … in this plan.». Det gjelder bare API-et; ført i `deferred-work.md` med løsningen.
- 10 retro-punkter står fortsatt åpne; ført på det eksisterende punktet i `issues.md`.
