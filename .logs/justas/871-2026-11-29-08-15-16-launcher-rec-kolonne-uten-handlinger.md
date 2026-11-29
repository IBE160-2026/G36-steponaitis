# Launcher: REC-kolonnen uten handlingsliste

## 2026-11-29 kl. 08:15 — Justas

### Oppgave
Justas mente at funksjon nr. 6 (REC / Recommendations) i applikasjonsmenyen (launcheren) viser for mye og skiller seg ut fra de andre funksjonene. Alt under linjen «Round 2 · 103 to apply» skulle fjernes.

### Plan
- Det som sto under tellelinjen var de fire registrerte handlingene (Run round N, Apply all (N)…, Undo last move, Reset…) med eventuelle «hvorfor deaktivert»-tekster. Bare REC-kolonnen hadde slike.
- Fjerne handlingslista fra stegkolonnene, men beholde handlingene i launcherens søk (og på Recommendations-siden, der de også finnes). Det er min tolkning av «displayed excessive information»: det som vises fjernes, funksjonen beholdes.
- Oppdatere enhetstester og e2e, og kjøre hele e2e-porten.
- Forrige økt: [872 pick-groups-title-and-locations](872-2026-11-28-22-12-13-pick-groups-title-and-locations.md).

### Resultat
Commit `80214d7` (pushet, se nederst i Resultat).

- `frontend/modules/launcher/launcher.tsx`: `StepColumn` viser nå bare skive, lenke (kode og navn), tilstand og tellelinjer. `ActionButton` er fjernet. Kolonnen er en vanlig `role="group"` med ett tabstopp (lenken); `RovingGroup` brukes fortsatt av Plans- og Stage 2-båndet. `LauncherBody` tar ikke lenger `actions`.
- `frontend/lib/launcher/index.ts`: feltet `column` er fjernet fra `LauncherAction` og fra de fire handlingene, siden ingen kolonne lister dem lenger. `LAUNCHER_ACTIONS` er ellers uendret: handlingene finnes med søk («run», «apply all», «undo», «reset»), og en ny handling legges fortsatt til ved å føye den til lista.
- REC-kolonnen slutter nå på «Round N · M to apply», som de andre kolonnene slutter på sine tellelinjer.
- Tester: `frontend/tests/launcher.test.tsx` (ny `uj8_the_columns_list_no_actions`; testene for deaktivert Apply all og for en ekstra registrert handling går via søk), `frontend/tests/undo-last-move.test.tsx`, `frontend/e2e/launcher.spec.ts` («uj8 the recommendations column lists no actions and search runs a round») og `frontend/e2e/user-journeys.spec.ts` (UJ-8 steg 3 kjører runde 2 via søk; etikettreisen angrer flyttingen via søk).

Verifisert: `npm run test:web` 798 bestått; `npm run typecheck`, `npm run lint` og `npm run trace` rene; `npm run e2e` (chromium, firefox, msedge) 456 bestått, 0 feilet, 0 flaky, 0 hoppet over. Backend er ikke endret, så pytest og Python-lint ble ikke kjørt.

**Commit (kl. 08:16):** Justas ba meg committe. Kodeendringen og testene er commit `80214d7` på `main`. Ikke pushet.

**Planleggingsdokumentene (kl. 08:25):** Justas spurte hva jeg anbefalte og sa at handlingslista måtte bort fordi den så ut som en feil. Jeg oppdaterte dokumentene (commit `617fd96`):

- `EXPERIENCE.md`: Launcher-radene i informasjonsarkitekturen og Interaction Primitives, Reset…-raden og UJ-8 steg 3 sier nå at kolonnene ikke lister handlinger (brukerbeslutning 2026-11-29), at handlingene finnes med søk, og at `↑`/`↓` gjelder Plans- og stage-2-gruppene i båndet.
- `DESIGN.md`: Launcher-komponenten uten handlingsrader, og en linje under «superseded details» om at mockupen `features-menu.svg` fortsatt tegner handlingsrader under kolonnene. Mockupen er ikke tegnet om: den har handlingsrader under alle kolonner (appen hadde dem bare under REC), og `DESIGN.md` bruker allerede slike notater for mockuper som ikke er tegnet på nytt.
- `epics.md`: UX-DR7, to kriterier i Story 6.5 og linjen i Story 7.4. `epic-7-context.md`: Reset…-linjen.
- Ikke endret: `spec-6-5`, `spec-7-3` og `spec-7-4` (historikk for hvordan historiene ble bygget).

Lukker punktet om planleggingsdokumentene i `issues.md`.

**Commit, push og CI (kl. 08:36):** Justas ba meg committe og pushe. Dokumentene er commit `617fd96`; `6ee4691..617fd96` er pushet til `main` (med kodecommiten `80214d7` og loggcommitene). CI-kjøring 46238111688 er grønn i alle fire jobber: Python på SQLite, `tests/app` på Postgres 17, frontend og Playwright i Chromium.

### Åpne punkter
Ingen.
