# Ny design for features-menyen

## 2026-12-06 kl. 09:57 — Justas

### Oppgave
Justas ba om tre nye design for menysiden (features-menyen / launcheren), laget av sub-agenter, for å velge ett. Etter første runde likte han B (Floor route) og ba om fire varianter av den. Deretter ba han om fire lyse, minimalistiske og lettforståelige design, og valgte L4 «Floor markings».

### Plan
- Runde 1: tre sub-agenter tegnet hver sin retning som SVG med Python-generator og notat: A Side index, B Floor route, C Two-pane navigator.
- Runde 2: fire sub-agenter tegnet varianter av B: B1 Straight route, B2 Light floor, B3 Rack aisles, B4 Compact band.
- Runde 3: fire sub-agenter tegnet lyse, minimale design: L1 Quiet line, L2 Step cards, L3 Guided, L4 Floor markings.
- Alle rundene ble rendret til PNG med Playwright Chromium og vist på én sammenligningsside (privat artifact): https://claude.ai/artifact/9KGZcoETZoxu9FMuGZBeh7
- Valget (L4) ble ført inn i mockupen og UX-spinene.
- Fasit for rundene og valget: `.docs/planning-artifacts/ux-designs/ux-Project-2026-11-11/.working/features-menu-redesign-2026-12-06/NOTES.md`.

### Resultat
- `.working/features-menu-redesign-2026-12-06/`: runde 1 (A, B, C), `B-variants/` (B1–B4) og `L-light/` (L1–L4), hver med SVG, generator, defs-fragment og notat, pluss `NOTES.md`.
- `mockups/features-menu.svg` er nå L4 «Floor markings», med justert tittel og beskrivelse. XML-en er sjekket.
- `DESIGN.md`:
  - Nye komponenttokens `launcher-floor` og `launcher-tape`. `launcher-plate` er omdefinert: den hvite platen brukes bare for gjeldende steg og for steget med hover eller fokus.
  - Launcher-teksten er skrevet om til «Launcher: floor markings».
  - Notatet om at mocken tegnet handlingsrader er erstattet med en henvisning til redesignet.
  - `rounded.DEFAULT` er oppdatert.
- `EXPERIENCE.md`:
  - Raden for launcheren i flatetabellen og Launcher-raden i interaksjonstabellen beskriver L4. Visningsgruppen heter nå «Views», ikke «More features».
  - UJ-8 steg 1 og «You are here»-teksten er oppdatert.
- `.memlog.md`: hendelse og beslutning lagt til.
- Appen er ikke endret. Endringene i UX-dokumentene er ukommittert.

### Åpne punkter
- Bygg L4 «Floor markings» i appen (`frontend/modules/launcher/launcher.tsx` med enhetstester og e2e i fire nettlesere). Innholdet blir:
  - En lys gulvflate som dekker halve skjermen, med teip og markører.
  - Steg uten plater, der hover og fokus gir den hvite platen.
  - Plan og visninger som lenker i én stiplet sone.
  - Visningsgruppen omdøpes fra «More features» til «Views» (`lib/launcher/index.ts`, `tests/launcher.test.tsx`, `e2e/launcher.spec.ts`).
