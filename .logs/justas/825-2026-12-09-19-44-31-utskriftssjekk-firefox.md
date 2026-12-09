# Utskriftssjekk av flyttelista i Firefox

## 2026-12-09 kl. 19:44 — Justas

### Oppgave
Justas brukte `bmad-help` og valgte å ta utskriftssjekken først. Den skulle lukke de to åpne punktene fra Story 8.4, som bare et menneske kan sjekke:
- om ROUND-båndet holder seg sammen med linjene sine i Firefox;
- om toppteksten gjentas, og om sidetall vises, i Firefox.

Etter funnene ba Justas om å rette begge.

### Plan
- Desktop-Firefox manglet. Den ble installert med `brew install --cask firefox`, etter at Justas valgte det.
- Lagde planen «Print check Firefox» fra eksempeldataene på dev-serveren:
  - Første kjøring: merket gang A, kjørte anbefalingene og brukte alle (186 flyttinger, 1 runde).
  - Deretter tre runder til med kjør og bruk alle, til 333 flyttinger i 3 runder.
- Justas' egen ⌘P → «Save to PDF» havnet ingen steder vi fant. Justas valgte derfor at jeg skrev ut med Firefox selv:
  - `puppeteer-core` (WebDriver BiDi) i scratchpad, ikke i prosjektet.
  - Sidene ble gjort om til bilder med PDFKit og lest av meg.
- Båndregelen: et usynlig avstandsfelt foran ROUND 2 dyttet båndet til alle posisjoner nær en sideslutt. Hver posisjon ble skrevet ut til A4-PDF og telt opp. Chromium var kontroll.
- Retting med `bmad-build` (oneshot): `.docs/implementation-artifacts/spec-move-list-band-keeps-two-lines-in-firefox.md`.

### Resultat
- Funn i Firefox 162:
  - Toppteksten og kolonneoverskriftene gjentas på hver side. ✅
  - «Page X of Y» vises ikke. Firefox tegner ikke `@page`-margbokser, heller ikke med `layout.css.margin-rules.enabled`.
  - Båndregelen holder ikke. Ved 21 av 81 posisjoner sto båndet alene eller med én linje nederst på siden. Chromium: 0 av 41.
- Beslutning (Justas): i Firefox kommer sidetallene fra nettleserens egen utskriftsfot («Print headers and footers»). Koden endres ikke for det.
- Commit `e67016c88f2fa4d4c2d2509280cdf9a02744374a`:
  - `RoundBody` legger båndet og de to første linjene i en egen `<tbody>` med `break-inside: avoid`, og resten i `tbody[data-round-rest]`.
  - Kommentarene i `globals.css` og `move-list-page.tsx` sier hvordan Firefox gir sidetall.
  - Vitest-testen `uxdr52_band_and_first_two_lines_share_an_unbreakable_body` er ny.
  - E2e-testen `uj2 nfr9 …` sjekker nå hver rundes første tbody.
- Ny avstandstest etter rettingen: Firefox 0 av 51, Chromium 0 av 51.
- Blind review: 9 funn.
  - 7 ble rettet.
  - 1 ble utsatt i `deferred-work.md`: planleggingsdokumentene beskriver fortsatt de gamle reglene.
  - 1 var falsk.
- Sjekker:
  - ESLint og tsc er rene. Vitest: 1076 bestått.
  - Full e2e i fire nettlesere: 760 bestått, 0 feilet, 0 ustabile, 0 hoppet over.
- Lukket i `issues.md`: Firefox-båndregelen (Story 8.4). Toppteksten og sidetallene i Firefox er avklart (se åpent punkt for Justas' egen kontroll).
- Firefox er nå installert på maskinen. PDF-ene ligger i scratchpad:
  - `move-list-firefox-3rounds.pdf`
  - `firefox-band-stranded-example.pdf`
- Etterpå, på Justas' ønske: push `dcd3c3b..0e4a37a`. Den tok med en ventende loggcommit (detalj-hopp), rettelsen `e67016c` og denne loggen.

- Deretter, på Justas' ønske («fix the last 2 issues»), commit `98595115f4a414d11430fbba068966955834b1f8`:
  - Utskriftssiden setter fanetittelen til «Move list · <plan>» mens den er åpen, og setter den gamle tittelen tilbake når man går ut. Firefox skriver da riktig plan i sin egen topptekst, og «Save to PDF» foreslår det navnet.
  - URL og dato i Firefox' topp- og bunntekst kan ikke slås av fra siden, bare i nettleserens utskriftsinnstillinger. De er godtatt.
  - E2e-testen `uj2 prints the move list` sjekker begge titlene.
  - Planleggingsdokumentene er oppdatert: UX-DR52, AD-17 og kriteriet for Story 8.4 i `epics.md`, regelen for utskriftsruten i `ARCHITECTURE-SPINE.md` og toppteksten i `EXPERIENCE.md`. Historikklistene (`ARCHITECTURE-SPINE.md:524`, `EXPERIENCE.md:505`) står som før.
  - Punktet i `deferred-work.md` er markert som løst.
  - Sjekker: ESLint, tsc og trace er rene. Vitest: 1076 bestått. Full e2e i fire nettlesere: 760 bestått, 0 feilet, 0 ustabile, 0 hoppet over.
  - Lukket i `issues.md`: planleggingsdokumentene, og avgjørelsen om tittel, URL og dato.

- Til slutt, på Justas' ønske («fix the last issue»), en ekte utskrift gjennom Firefox' egen utskriftsvei:
  - Oppsett: `window.print()` på skriveren «Mozilla Save to PDF», stille utskrift, desktop-Firefox 162, planen med 333 flyttinger i 3 runder. Dette er samme vei som ⌘P og Print-knappen.
  - Resultat: 20 sider.
    - Toppteksten viser «Move list · Print check Firefox» og URL-en.
    - Foten viser «N of 20» og datoen på hver side.
    - ROUND 2 står midt på side 11 med 8 linjer under seg. ROUND 3 begynner side 19 med 17 linjer.
    - Sidetoppen og kolonneoverskriftene gjentas på hver side.
  - Funn: papiret ble US Letter (612×792 pt), ikke A4. I Firefox' egen utskriftsvei bestemmer utskriftsprofilen eller dialogen papiret, ikke `@page { size: A4 }`, og det hjelper heller ikke å slå på `print.save_as_pdf.use_page_rule_size_as_paper_size.enabled`. En fersk en-US-profil velger Letter. A4-oppsettet skaleres ned til Letter, og ingenting kuttes. Med norsk eller A4-skriver blir det A4.
  - PDF-en ligger i scratchpad som `firefox-real-print.pdf`. Lukket øyekontrollen i `issues.md`.

- Justas bekreftet utskriftene i Firefox («all works fine»). Push `65195f9..70cbf9b` tok med tittelrettelsen `9859511`, oppdateringen av planleggingsdokumentene og loggene.

### Åpne punkter
Ingen.
