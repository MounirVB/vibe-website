/* ============================================================================
   REPORT ENGINE — FINANCIELE BUITENDEUR (FIN-01, FIN-02)
   ----------------------------------------------------------------------------
   EEN INGANG, in dezelfde vorm als `toetsLicenties(rapport, html)`. Dit bestand
   bevat geen logica; het is de plek waar `cli.mjs` en `uitgifte.mjs` één import
   kunnen doen zonder drie paden te kennen.

   WAT WAAR ZIT

     `goedkeuring.mjs`  de prijsVERSIE als toestand: CONCEPT, GOEDGEKEURD,
                        VERLOPEN. Alleen GOEDGEKEURD laat een bedrag door.
                        `rekenMetGoedkeuring()` is de route naar een
                        klantdocument; `bereken()` uit `financieel.mjs` blijft
                        de route van de motor.

     `klantregel.mjs`   de scheiding als datastructuur: een WITTE lijst voor
                        wat de klant ziet, en een interne opbouw die niet te
                        serialiseren is.

     `lekpoort.mjs`     de poort op het GERENDERDE document. `toetsLek()` meet,
                        `eisGeenLek()` gooit, `schrijfAlsSchoon()` schrijft het
                        bestand niet bij een treffer.

     `test/naden.test.mjs`
                        geen laag van het product maar de bewaker van deze
                        koptekst: elke naadbewering die te hermeten is, wordt
                        daar bij elke run opnieuw gemeten. Wordt zo'n toets
                        rood, dan is de werkelijkheid veranderd en moet DIT
                        bestand worden bijgewerkt — niet die toets.

   WAT DIT NIET DOET. Niets hiervan is aangesloten op `engine.mjs`, `cli.mjs`
   of `render.mjs`. Die bestanden zijn van de hoofdsessie en zijn hier alleen
   GELEZEN. Gemeten over `scripts/`, `api/`, `aanvraag/` en `vibe/`, op echte
   invoer en niet op een pad in commentaar: niets buiten deze map voert deze
   map in. De poort staat dus klaar en hij staat nog UIT. Die meting staat
   vastgepind in `test/naden.test.mjs` en wordt rood op de dag dat iemand hem
   aansluit — dan moet deze alinea weg.

   ----------------------------------------------------------------------------
   DE NADEN, PRECIES — voor wie dit aansluit

   NAAD 1 · cli.mjs, functie `een()`. SYNCHROON.
   Gemeten in `cli.mjs`: het document wordt eerst weggeschreven — drie keer,
   te vinden op de ankers `writeFileSync(htmlPad, html)` (kernrapport),
   `writeFileSync(bijlagePad, b.html)` (bijlage) en `JSON.stringify(rapport,
   null, 2)` (json) — en DAARNA draaien de poorten, op `toets(rapport, …)` en
   `toetsLicenties(rapport, html)`. Regelnummers staan hier met opzet niet:
   `cli.mjs` is niet van deze werkstroom en elk nummer dat ik hier noem, is
   fout zodra iemand er een regel boven zet. De ankers zijn te grepen, en de
   VOLGORDE — schrijven vóór poorten — wordt bij elke run hermeten door
   'NAAD 1 · cli.mjs schrijft het document voordat de poorten draaien' in
   `test/naden.test.mjs`.

   Voor de taalpoort en de licentiepoort is die volgorde onschuldig — zij
   rapporteren. Voor een LEKPOORT is zij fataal: het bestand staat dan al op
   schijf en een lek is onomkeerbaar zodra het document bestaat.

   De aansluiting is dus niet "een regel erbij" maar een VOLGORDEWISSELING:

     1. draai `eisGeenLek({ rapport, html, json: JSON.stringify(rapport, null, 2),
        naam: bestand })` VOOR de eerste `writeFileSync`;
     2. of vervang de drie `writeFileSync`-aanroepen door `schrijfAlsSchoon(pad,
        inhoud, { rapport, html, json, naam: bestand })`. Die functie schrijft
        niets bij een treffer en meldt het wanneer er nog een oudere versie op
        dat pad staat;
     3. neem de uitslag op in het object `r` als `lekpoort` en
        `lekbevindingen`, in de vorm die `licentiepoort`/`licentiebevindingen`
        daar al hebben;
     4. EN — de stap die vergeten wordt — voeg `(u.lekbevindingen || []).length`
        toe aan de filter die de exitcode bepaalt: de regel die begint met
        `const stuk = uitslagen.filter(`. Zonder die vierde stap drukt de CLI de
        bevindingen af en geeft hij exitcode 0, en dan is dit geen poort maar
        een opmerking. Gemeten: die filter leest vandaag wél
        `licentiebevindingen` en nog geen `lekbevindingen`; `test/naden.test.mjs`
        meet dat opnieuw en wordt rood zodra de stap is gezet.

   NAAD 2 · de bijlage. Dezelfde poort, apart aanroepen. Een technische bijlage
   is precies het document waar een rekenopbouw in staat, en zij wordt minder
   vaak gelezen — dat is de reden dat zij een eigen aanroep nodig heeft en niet
   mag meeliften op de uitslag van het kernrapport.

   NAAD 3 · de route naar een klantdocument. Wie een BEDRAG in een rapport wil,
   roept `rekenMetGoedkeuring(invoer, { op, register })` aan in plaats van
   `bereken()`. Gemeten: met het register zoals het nu op schijf staat levert
   dat zes weigeringen — één per sleutel in `UITKOMSTSLEUTELS` — en geen enkel
   bedrag, inclusief het SPRILA-bedrag. Dat is de regel uit de directiebrief en
   geen storing; zie de koptekst van `goedkeuring.mjs` voor wat dat voor
   RVO-bedragen betekent. Hermeten bij elke run door 'en levert dus geen enkel
   bedrag' en 'het SPRILA-bedrag komt op deze route ook niet door' in
   `test/goedkeuring.test.mjs`.

   NAAD 4 · render.mjs. Zodra een module een bedrag afdrukt, moet de
   PRIJSVERSIE in de tekst van het document staan — F5 weigert anders. Dezelfde
   leer als L3 van de licentiepoort: een regel die alleen in een register staat,
   staat niet in het document. `rekenMetGoedkeuring()` levert daarvoor
   `goedkeuring.versie`, `goedkeuring.vastgesteld_op` en
   `goedkeuring.goedgekeurd_door` aan.

   NAAD 5 · de toetsopdracht. Deze naad zei eerst: voeg de glob
   `"scripts/rapport/financieel/test/*.test.mjs"` toe aan de suite-aanroep EN
   aan `.github/workflows/poort.yml`. Dat tweede deel was onbruikbaar advies —
   in `poort.yml` was niets om uit te breiden. Opnieuw gemeten in deze sessie,
   en het valt in twee losse vragen uiteen.

     a. DRAAIEN ZE MEE? Ja, sinds `scripts/toets.mjs` bestaat. Die runner
        ONTDEKT elk `.test.mjs` buiten een uitsluitlijst in plaats van een
        glob te onderhouden, en `npm test` roept hem aan. Gemeten met
        `node scripts/toets.mjs --lijst`: alle VIER toetsbestanden van deze
        map staan in die lijst. Het TOTAAL dat die lijst noemt staat hier met
        opzet niet — het liep tijdens deze ronde al van 53 naar 56 omdat een
        andere sessie lagen toevoegde, en een getal dat binnen het uur veroudert
        hoort niet in een koptekst. De toets meet de vier, niet het totaal.
        Er hoeft dus GEEN glob meer ergens bij; wat wél
        blijft gelden is dat een uitsluiting of een mapnaamwijziging deze
        toetsen stil kan laten wegvallen, en daarom meet
        `test/naden.test.mjs` die lijst bij elke run na.

     b. DRAAIT IEMAND ZE AUTOMATISCH? Nee. Gemeten over alle werkstromen in
        `.github/workflows` (commentaarregels niet meegeteld): geen enkele
        draait `node --test`, `npm test` of `scripts/toets.mjs`. De drie
        teststappen in `poort.yml` zijn `npm run test:eenheid`,
        `test:integratie` en `test:adversarieel`, en die staan in
        `working-directory: intelligence` — het zijn scripts van
        `intelligence/package.json` en zij raken deze suite niet. De
        wortelsuites draaien dus alleen wanneer een mens of een sessie ze
        draait. Wie dat wil veranderen, voegt een STAP toe en breidt niets
        uit; `test/naden.test.mjs` wordt rood op de dag dat die stap er staat,
        zodat deze alinea dan niet blijft liegen.

   De eigen suite van deze map staat op 199 toetsen (gemeten in deze sessie met
   `node --test "scripts/rapport/financieel/test/*.test.mjs"`).

   NAAD 6 · het register. De directie zet `goedkeuring` op de WORTEL van
   `data/prijzen/prijsstaffels.json`:

     "goedkeuring": { "goedgekeurd_door": "…", "vastgesteld_op": "JJJJ-MM-DD",
                      "geldig_tot": "JJJJ-MM-DD" of null }

   Dat is configuratie en geen codewijziging. Gemeten: `valideerRegister()`
   weigert een onbekend wortelveld niet, dus dit veld toevoegen breekt niets.
   Hermeten bij elke run door 'NAAD 6 · een onbekend wortelveld in het
   register' in `test/naden.test.mjs` — wordt die rood, dan is het wél een
   codewijziging geworden.

   NAAD 7 · twee punten in `financieel.mjs` die niet van deze werkstroom zijn:
     - `eisDatum()` is daar niet geexporteerd, dus `goedkeuring.mjs` draagt zijn
       eigen datumcontrole van vier regels. Exporteren is beter dan dubbelen;
     - `bewaakPubliekeUitkomst()` zet de interne postsleutel VOLUIT in de
       foutmelding. Hermeten in deze sessie door de melding op te wekken in
       plaats van hem uit de code af te lezen; de melding luidt dan:
       "een publieke financiele uitkomst draagt interne of synthetische
       gegevens: INTERNE_POST op $.investeringsindicatie.bron — de tekst noemt
       de interne prijspost 'brutomarge_doel_deel'". Deze repository is publiek
       en een CI-logboek is dat ook. De lekpoort redigeert om die reden; of die
       redactie ook in `financieel.mjs` hoort, is een besluit voor de
       hoofdsessie. Beide punten van deze naad staan vastgepind in
       `test/naden.test.mjs`.
   ========================================================================== */
export {
  GOEDKEURINGSSTAAT, GOEDKEURINGSVELDEN,
  beoordeelPrijsversie, rekenMetGoedkeuring,
} from './goedkeuring.mjs';

export {
  KLANTVELDEN, STAPVELDEN, GOEDKEURINGSVELDEN_KLANT,
  maakKlantregel, maakInterneOpbouw, interneSamenvatting, isInterneOpbouw,
} from './klantregel.mjs';

export {
  LEKPOORTEN, toetsLek, eisGeenLek, schrijfAlsSchoon, toetsBestand,
  zonesUit, ontcijfer, prijsversiesVanBedragen,
} from './lekpoort.mjs';
