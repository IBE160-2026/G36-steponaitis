# Én regel for opplastingsgrensen

## 2026-12-07 kl. 20:45 — Justas

### Oppgave
Justas ba om å pushe arbeidet med retro-punkt 1 og bygge retro-punkt 3 (`epic-1-retro-item-3-make-the-new-plan-size-pre-check-and-the`). Nettleseren godtok filer på til sammen 4 MB, men serveren telte hele multipart-forespørselen mot samme tall, så filer like under 4 MB fikk 413.

### Plan
- Pushet `23b592b` og loggen `c2eddc1` til `main`.
- Bygget med `bmad-build` (dispatch): [spec-epic-1-retro-item-3-upload-limit-one-rule.md](../../.docs/implementation-artifacts/spec-epic-1-retro-item-3-upload-limit-one-rule.md).
- Én regel på begge sider: filenes byte til sammen er høyst `MAX_UPLOAD_BYTES`. Serveren sjekker det nøyaktig i ruten etter at skjemaet er lest. Mellomvaren stopper bare kropper over grensen pluss 64 KiB til multipart-innpakning. Frontend er uendret.
- Review med tre lag: blind, edge case og verification gap.

### Resultat
- `7f6c4a7` fix(upload):
  - `MULTIPART_ALLOWANCE` og `ensure_upload_fits` i `backend/swp/app/limits.py`;
  - taket i `upload_limit.py` er grense + allowance (4 065 536 byte som standard, under Vercels 4,5 MB);
  - `create_plan` sjekker størrelsen før `read_import`;
  - backend-tester: nøyaktig grense gir 201, én byte over gir 413 og ingenting lagret, og en kropp over taket stoppes før ruten;
  - e2e `uj1 accepts files that add up to exactly the upload limit` laster opp gyldige filer på nøyaktig 4 000 000 byte;
  - AD-18 og `.memlog.md` beskriver regelen;
  - retro-punktet er satt til `done` i `sprint-status.yaml`.
- Sjekker:
  - pytest: 1563 bestått, 2 hoppet over;
  - ruff, format, import-linter, trace, tsc og ESLint: rene;
  - `npm run e2e -- new-plan` i alle fire nettlesere: 48 bestått, 0 feilet, flaky eller hoppet over.
  - Hele e2e-suiten er ikke kjørt.
- Review: 14 funn (11 etter sammenslåing). 6 er rettet, blant annet at testen for rekkefølgen mellom origin-sjekken og størrelsessjekken ikke lenger testet noe. 4 avvist og 1 usant (se specen).
- Ikke pushet.

### Åpne punkter
- 12 retro-punkter står fortsatt åpne; ført på det eksisterende punktet i `issues.md`.
