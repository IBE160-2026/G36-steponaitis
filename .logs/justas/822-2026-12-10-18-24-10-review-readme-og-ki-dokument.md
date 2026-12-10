# Review av README og KI-dokumentet

## 2026-12-10 kl. 18:24 — Justas

### Oppgave
Justas kjørte `/bmad-help` (svar: alle faser ferdige, ingenting påkrevd gjenstår) og deretter `/bmad-review` for å gå gjennom `README.md` og `.docs/ki-bruk-og-kvalitetssikring.md` før innlevering. Justas valgte selv begge dokumentene. Deretter spurte Justas hvorfor funnene er viktige, og ba om å rette faktafeilene og README-fellene, og deretter om commit og push.

### Plan
- Kjørte `bmad-review` med linsene adversarial og structure parallelt og deretter prose oppå structure-funnene. Edge-case-linsen ble hoppet over fordi dokumentene er prosa.
- Sjekket selv de to viktigste adversarial-påstandene mot repoet.
- Rettingene: sjekket hver påstand mot repoet før den ble skrevet om (`npm run trace`, `pytest --collect-only`, `ci.yml`, runbooken, spec-frontmatter `created`/`route`, `resolution` i `sprint-status.yaml`). Bare faktafeil og README-feller er rettet; structure- og prose-funnene og et avsnitt om hva KI gjorde feil ble ikke tatt med, etter Justas' valg.

### Resultat
- 75 funn: adversarial 18, structure 21 (inkludert 6 «PRESERVE»), prose 36. Ingen filer ble endret.
- Bekreftet: KI-dokumentet sier «109 stories» (linje 35 og 97), men `sprint-status.yaml` og `epics.md` har 77 stories (109 = 77 stories + 16 epics + 16 retroer). KI-dokumentet sier også at rød CI fikk «ett rettingsforsøk», mens `autonomous-run.md` steg 2 tillot inntil 20.
- Andre tunge funn: «Gruppen godkjente hver spec» stemmer ikke for Epic 1–12, som ble bygget autonomt. NFR-3 og NFR-4 har ingen test, og dokumentet nevner det ikke. Dokumentet sier ikke at appen ikke bruker KI ved kjøring. Det mangler et avsnitt om hva KI gjorde feil. README sier at en lokal bruker skal logge inn med demokontoen, men innlogging er av lokalt. README sier at sm2-flow kjøres i tre nettlesere, men den kjøres i fire (WebKit mangler). README sier ikke hva produktet er (tittelen er «G36 — JayJay»).
- Rettet i `.docs/ki-bruk-og-kvalitetssikring.md`: 77 stories (ikke 109). Autonom bygging gjaldt epic 1–15, ikke 1–12 (loggene viser `bmad-build-auto` for 13.2–15.1 den 24. nov.). Spec-godkjenning beskrevet slik den var: 78 av 115 specs ble godkjent av agenten selv; av de 37 senere ventet 24 (`route: dispatch`) på godkjenning, og 13 (`oneshot`) ble lagt fram som ferdig resultat. CI: inntil 20 rettingsforsøk; rød CI tre ganger, grønn etter ett eller to forsøk. NFR-3 og NFR-4 uten test er nevnt, med hvordan de sikres. Lagt til at appen ikke bruker KI ved kjøring. `e2e:public` kjøres for hånd. CI kjører `tests/app` mot Postgres. `demo` er unntatt fra låsing i demomodus. Retro-tiltak: 109 gjennomført og 17 frafalt. Tallene er satt til 10. des.: pytest 1 583 (2 kjører bare mot Postgres), Vitest 1 093, 115 specs.
- Rettet i `README.md`: hva man gjør hvis den offentlige siden er nede, lenke til `data/sample/`, lokal installasjon uten innlogging (åpner på planlisten), og at sm2-flow kjøres også i WebKit.
- Rettingene er committet som `b296453` og pushet til `main` etter at Justas ba om det.
- Structure: flytt Deploy-delen (ca. 1 300 ord) til `.docs/deploy.md`, flytt Milestone 2-demoen opp, og flytt tallene i KI-dokumentet til toppen.

### Åpne punkter
Ingen.
