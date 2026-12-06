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

## 2026-12-06 kl. 10:53 — Justas

### Oppgave
Justas ba om å committe designendringene og bygge L4 «Floor markings» i appen.

### Plan
- Committe UX-dokumentene og mockupen.
- Bygge L4 med `bmad-build`:
  - spec [spec-launcher-floor-markings.md](../../.docs/implementation-artifacts/spec-launcher-floor-markings.md);
  - implementering ved sub-agent;
  - review med tre uavhengige reviewere;
  - e2e-port i fire nettlesere, kjørt av orkestreringsøkten.
- To valg underveis, besluttet av Justas:
  - teipen vises fra 1280px (under det brytes stegene uten teip);
  - hintets eksempel for kjøring følger planens runde («round N+1»).

### Resultat
- `f1be01c` docs(ux): L4 som mockup og i DESIGN.md og EXPERIENCE.md, pluss alle tre designrundene.
- `4071f6e` feat(launcher): L4 i appen:
  - `frontend/modules/launcher/launcher.tsx`:
    - lys gulvflate med søk, handlingshint og Close;
    - setning om hvor du er, som også beskriver dialogen;
    - de sju stegene langs en gul teip med markører;
    - én lenke per steg, der hvit plate viser gjeldende steg og steget med hover eller fokus;
    - stiplet sone med Plan, Switch plan og Views som rene lenker.
  - `lib/launcher/index.ts`:
    - gruppen heter «Views» (før «More features»);
    - `actionsHintExamples(round)` gir eksemplene i hintet.
  - `launcher-rail`-tokenene er fjernet fra `globals.css` og DESIGN.md, og `launcher-plate.code` er nå `ink-secondary` av kontrasthensyn.
  - Testene er oppdatert, og det er lagt til en e2e-test for 1280/1024px.
- Review: 20 funn. 11 ble rettet, og 9 ble avvist med begrunnelse (Review Triage Log i specen). Ingenting ble utsatt til `deferred-work.md`.
- Verifisert:
  - lint, typecheck, trace (43 kjerne-FR) og 964 enhetstester;
  - e2e 704 bestått i chromium, firefox, msedge og webkit (0 feilet, 0 flaky, 0 hoppet over);
  - skjermbilde av ekte app i 1440×900 stemmer med mockupen.
- Åpent punkt fra forrige seksjon lukket (L4 bygget).
- Pushet til `origin/main` etter ønske fra Justas (`7343684..96e9369`).

### Åpne punkter
Ingen.
