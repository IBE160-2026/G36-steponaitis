# Fjern Keyboard-boksen fra launcher

## 2026-12-06 kl. 08:47 — Justas

### Oppgave
Fjerne «Keyboard»-boksen fra menyen (launcheren / flow map drawer, `Ctrl K` / `⌘K`), som lister tastatursnarveiene. Den viste seg ikke å være nyttig.

### Plan
- Slette `KeyboardBox` fra `frontend/modules/launcher/launcher.tsx` og dataene `KEYBOARD_SHORTCUTS` / `KEYBOARD_NOTE` fra `frontend/lib/launcher/index.ts`; båndet under kolonnene får to kolonner (Plans + plates) i stedet for tre.
- Snarveiene selv (Ctrl K, Ctrl /, Alt A, Esc) virker fortsatt; bare listen i menyen forsvinner.
- Oppdatere enhetstestene og dokumentene som beskriver boksen.

### Resultat
- Commit `511ea42` (feat(launcher): Remove the Keyboard box from the flow map drawer), pushet til main sammen med loggcommiten (`d5c18fb..334b1a2`).
- Endret: `frontend/modules/launcher/launcher.tsx`, `frontend/lib/launcher/index.ts`, `frontend/tests/launcher.test.tsx` (sjekker nå at `aria-label="Keyboard"` ikke finnes), kommentar i `frontend/e2e/support/launcher.ts`.
- Dokumenter: EXPERIENCE.md (launcher-raden og «Shortcuts»), DESIGN.md (flow map drawer) og epics.md (UX-DR7 og Story 6.5-AC) noterer at boksen ble fjernet 2026-12-06 etter brukerens beslutning.
- Mockup: commit `5e03e72` fjerner Keyboard-boksen fra `mockups/features-menu.svg` (rendret og sjekket; `xmllint` gyldig) og retter merknaden i DESIGN.md. Alternativ B under `.working/` er beholdt uendret som historikk. Lukker åpent punkt om mockupen i `issues.md`.
- Verifisert: typecheck, ESLint, Vitest `launcher.test.tsx` 27/27, e2e `launcher.spec.ts` 36 bestått i chromium, firefox, msedge og webkit. Full e2e-port ikke kjørt.

### Åpne punkter
Ingen.
