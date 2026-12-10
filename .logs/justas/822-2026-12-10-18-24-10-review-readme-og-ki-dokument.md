# Review av README og KI-dokumentet

## 2026-12-10 kl. 18:24 — Justas

### Oppgave
Justas kjørte `/bmad-help` (svar: alle faser ferdige, ingenting påkrevd gjenstår) og deretter `/bmad-review` for å gå gjennom `README.md` og `.docs/ki-bruk-og-kvalitetssikring.md` før innlevering. Justas valgte selv begge dokumentene.

### Plan
- Kjørte `bmad-review` med linsene adversarial og structure parallelt og deretter prose oppå structure-funnene. Edge-case-linsen ble hoppet over fordi dokumentene er prosa.
- Sjekket selv de to viktigste adversarial-påstandene mot repoet.

### Resultat
- 75 funn: adversarial 18, structure 21 (inkludert 6 «PRESERVE»), prose 36. Ingen filer ble endret.
- Bekreftet: KI-dokumentet sier «109 stories» (linje 35 og 97), men `sprint-status.yaml` og `epics.md` har 77 stories (109 = 77 stories + 16 epics + 16 retroer). KI-dokumentet sier også at rød CI fikk «ett rettingsforsøk», mens `autonomous-run.md` steg 2 tillot inntil 20.
- Andre tunge funn: «Gruppen godkjente hver spec» stemmer ikke for Epic 1–12, som ble bygget autonomt. NFR-3 og NFR-4 har ingen test, og dokumentet nevner det ikke. Dokumentet sier ikke at appen ikke bruker KI ved kjøring. Det mangler et avsnitt om hva KI gjorde feil. README sier at en lokal bruker skal logge inn med demokontoen, men innlogging er av lokalt. README sier at sm2-flow kjøres i tre nettlesere, men den kjøres i fire (WebKit mangler). README sier ikke hva produktet er (tittelen er «G36 — JayJay»).
- Structure: flytt Deploy-delen (ca. 1 300 ord) til `.docs/deploy.md`, flytt Milestone 2-demoen opp, og flytt tallene i KI-dokumentet til toppen.

### Åpne punkter
- Avgjør hvilke review-funn som skal rettes i `README.md` og `.docs/ki-bruk-og-kvalitetssikring.md`. Ret i alle fall faktafeilene «109 stories» (det riktige er 77) og «ett rettingsforsøk» (det riktige er inntil 20), og påstanden om at hver spec ble godkjent.
