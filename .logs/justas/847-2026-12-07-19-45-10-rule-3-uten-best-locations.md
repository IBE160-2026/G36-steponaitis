# Rule 3 uten best locations

## 2026-12-07 kl. 19:45 — Justas

### Oppgave
Justas spurte hva som gjenstår før appen er ferdig, og ba deretter om å bygge retro-punkt 39 (`epic-5-retro-item-39`): rule 3 skal også gjelde for raske deler på en plan uten best locations, slik Recommendations-siden lover («Rule 3 runs without them»).

### Plan
- Status: alle 74 stories er `done`, `npm run trace` er OK, 16 retro-punkter står åpne, og to utskriftskontroller gjenstår (Story 8.4).
- Bygget punkt 39 med `bmad-build` (oneshot): [spec-rule-3-runs-without-best-marks.md](../../.docs/implementation-artifacts/spec-rule-3-runs-without-best-marks.md).
- Valg, forankret i PRD FR-27 og EXPERIENCE.md («Rule 1 and rule 2 need best locations»): rule 1 gjelder ikke når planleggingskopien ikke har noen best location. Testen er den samme som sidens merknad bruker (`best_counts(...).best == 0`).
- Review med én uavhengig reviewer.

### Resultat
- `fb4cd58` fix(rules):
  - `rule_1` gir ingen flytting og ingen «no space» uten best location, så rule 3 tar de raske delene.
  - På fasiten uten merker gir runde 1 fem rule 3-flyttinger, blant dem 2400 → A-01-01-03 og 0600 → C-01-03-02.
  - Med gang A merket er runde 1 uendret.
  - Beslutningen er ført inn i PRD under FR-24 og FR-27.
  - Ny test `test_fr26_fr27_answer_key_rule_3_runs_without_best_marks`, og to tester som låste den gamle oppførselen er oppdatert.
- `epic-5-retro-item-39` er satt til `done` i `sprint-status.yaml`.
- Sjekker:
  - pytest: 1526 bestått, 2 hoppet over;
  - ruff, format, import-linter og trace: rene;
  - e2e i Chromium (anbefalingssidene, user journeys, m1-flow): 15/15.
  - Ingen frontend-endring, så Vitest og firenettleser-porten ble ikke kjørt på nytt.
- Review: 7 funn. 3 er rettet (FR-24-linja, en duplisert assert, en manglende 0600-sjekk) og 4 avvist; begrunnelsene står i specen.
- Ikke pushet.

### Åpne punkter
- 15 retro-punkter står fortsatt åpne; neste er punkt 59 (flytlinjen viser Recommendations som ferdig etter at en undo har gjort runden utdatert). Ført på det eksisterende punktet i `issues.md`.
