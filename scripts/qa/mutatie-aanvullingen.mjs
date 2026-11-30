/* ============================================================================
   MUTATIEPROEF — AANVULLINGEN (QA-05 / QA-01)
   ----------------------------------------------------------------------------
   Dit bestand bevat GEEN harnas. Het harnas staat in `scripts/mutatieproef.mjs`
   en blijft daar; hier staat alleen de DATA die eraan ontbreekt, zodat de
   hoofdsessie hem met één regel kan aansluiten zonder dat deze werkstroom een
   tweede proef naast de bestaande zet.

   TWEE DINGEN STAAN HIERIN.

   1. B08-HERANKERD. De ankertekst van B08 paste niet meer op `render.mjs`.
      Gemeten op 30 november 2026: `splitsBlok()` vergelijkt sinds de
      tabelmarge niet meer tegen `ruimteMm` maar tegen `ruimte`
      (= `ruimteMm * MARGE`). Het anker is al in de GECOMMITTE code verlopen,
      niet door een gelijktijdige wijziging: `git show HEAD:…/render.mjs` bevat
      nul keer `> ruimteMm) return` en één keer `> ruimte) return`.

      Het harnas meldde B08 daarom als overlever met de reden 'de mutatie paste
      niet meer op de code'. Dat is geen gat in de toetsen maar een gat in de
      mutatie: met het nieuwe anker is hij GEVANGEN door de bestaande bundel
      `rapport` in 82,7 s — gemeten, zonder dat er één toets bij hoefde.

      DIT IS DE KLASSE FOUT DIE ZICH HERHAALT. Een verlopen anker leest in de
      uitslag als een overlever, dus als een gat in de toetsen, en stuurt de
      aandacht naar de verkeerde kant. Zie de naad onderaan: het harnas kan dit
      verschil zelf zichtbaar maken.

   2. Q01, Q02 EN Q03 vullen de twee mutaties aan die op `overslaan: true` staan.
      K23 en B01 noemen een EXPORT om (`export function toets(` ->
      `export function toets_uit(`). Dat breekt de import van elke module die
      hem gebruikt: de bundel wordt rood omdat het bestand niet meer laadt, en
      niet omdat de regel gedekt is. Terecht overgeslagen — maar daarmee heeft
      geen van beide invarianten nog mutatiedekking. Q01, Q02 en Q03 raken
      dezelfde twee invarianten BINNEN de functie, waar zij wel iets meten.

   DE MUTATIES ZIJN NIET VERZWAKT. Q01 en Q02 zetten een poort vollediger uit
   dan K23 en B01 deden: Q01 vrijwaart ELKE treffer van alle vier de
   taalpoorten, Q02 haalt de registertak uit de lekpoort weg, en Q03 doet het
   omgekeerde van Q01. Alle vier (B08 erbij) zijn GEVANGEN gemeten, geen van
   hen is aangepast tot hij slaagde.

   K23 EN B01 BLIJVEN STAAN, op `overslaan`. QA-05 eist expliciet dat er geen
   mutatie verdwijnt om de score te verbeteren, en de reden waarom een
   export-omnoeming niets meet, is zelf de meetwaarde.
   ========================================================================== */

/**
 * Mutaties in dezelfde vorm als `MUTATIES` in `scripts/mutatieproef.mjs`.
 * `bundels` verwijst naar de sleutels van `BUNDELS` daar.
 */
export const AANVULLENDE_MUTATIES = [
  /* ---- B08, heranker: de bladvulling ---------------------------------- */
  {
    id: 'B08', groep: 'belangrijk', bundels: ['rapport'],
    waarom: 'een lijstblok wordt nooit gesplitst en loopt dus over',
    bestand: 'scripts/rapport/render.mjs',
    van: '  if (vast + (itemH[0] || 0) > ruimte) return [{ blok, hoogte: gemetenH }];',
    naar: '  return [{ blok, hoogte: gemetenH }];',
  },

  /* ---- Q01 vervangt B01: de taalpoorten --------------------------------- */
  /* GEMETEN: gevangen door `rapport` alleen (88 s) én door `mutatiegaten`
     (0,1 s). Beide staan er, zodat deze mutatie niet van één bestand afhangt. */
  {
    id: 'Q01', groep: 'kritiek', bundels: ['rapport', 'mutatiegaten'],
    waarom: 'elke treffer wordt vrijgewaard; alle vier de taalpoorten laten een verboden gevolgtrekking door',
    bestand: 'scripts/rapport/taalpoorten.mjs',
    van: '        if (vrijgewaard(p, m.index, m[0].length)) continue;',
    naar: '        continue;',
  },

  /* ---- Q03, de omgekeerde richting van Q01 ------------------------------- */
  /* Een poort die ALTIJD vuurt is net zo stuk als een poort die nooit vuurt:
     hij keurt de voorbehoudtekst af die de engine zelf afdrukt, en dan wordt
     hij uitgezet. GEMETEN: gevangen door `rapport` (89 s) én `mutatiegaten`. */
  {
    id: 'Q03', groep: 'belangrijk', bundels: ['rapport', 'mutatiegaten'],
    waarom: 'de vrijwaring staat uit; de taalpoort keurt de eigen voorbehoudtekst af en wordt onbruikbaar streng',
    bestand: 'scripts/rapport/taalpoorten.mjs',
    van: '        if (vrijgewaard(p, m.index, m[0].length)) continue;',
    naar: '        if (false) continue;',
  },

  /* ---- Q02 vervangt K23: de lekpoort op prijzen ------------------------- */
  /* GEMETEN, en dit is de enige van de vier die een NIEUWE toets nodig had:
     onder de bestaande bundel `financieel` OVERLEEFT deze mutatie (status 0),
     onder `mutatiegaten` is hij dood. Daarom staat `financieel` hier NIET bij:
     een bundel die de mutatie niet vangt, hoort niet in de lijst te suggereren
     dat hij dat doet. */
  {
    id: 'Q02', groep: 'kritiek', bundels: ['mutatiegaten'],
    waarom: 'de lekpoort volgt het prijsregister niet meer; een interne post met een onschuldige naam komt in een publiek artefact',
    bestand: 'scripts/rapport/financieel.mjs',
    van: '      if (intern.includes(sleutel)) {',
    naar: '      if (false) {',
  },
];

/**
 * De toetsenbundel die Q02 vangt — en Q02 wordt door geen enkele BESTAANDE
 * bundel gevangen, dus zonder deze registratie blijft hij een overlever.
 * @see scripts/rapport/test/mutatiegaten-qa05.test.mjs
 */
export const AANVULLENDE_BUNDELS = {
  mutatiegaten: 'scripts/rapport/test/mutatiegaten-qa05.test.mjs',
};

/* ==========================================================================
   DE NAAD — wat de hoofdsessie in scripts/mutatieproef.mjs moet doen
   --------------------------------------------------------------------------
   Deze werkstroom raakt `scripts/mutatieproef.mjs` niet aan; dat bestand is
   gedeeld. Vier wijzigingen, alle vier synchroon en zonder nieuwe afhankelijk-
   heid buiten deze repository:

   1. BOVENAAN, bij de overige imports:

        import { AANVULLENDE_MUTATIES, AANVULLENDE_BUNDELS } from './qa/mutatie-aanvullingen.mjs';

   2. IN `BUNDELS`, als laatste regel binnen het object:

        ...AANVULLENDE_BUNDELS,

   3. B08 HERANKEREN EN Q01/Q02/Q03 TOEVOEGEN. Het bestaande B08-item in
      `MUTATIES` draagt een anker dat niet meer past; laat het staan en de proef
      blijft een overlever melden die geen gat is. Twee gelijkwaardige wegen:

      a. Vervang het `van`-veld van het bestaande B08-item door:
           '  if (vast + (itemH[0] || 0) > ruimte) return [{ blok, hoogte: gemetenH }];'
         en voeg Q01, Q02 en Q03 los toe.

      b. Of, zonder B08 met de hand aan te raken, laat de aanvullingen het
         oude item verdringen op `id` — direct onder de `MUTATIES`-array:

           const AANGEVULD = [
             ...MUTATIES.filter((m) => !AANVULLENDE_MUTATIES.some((a) => a.id === m.id)),
             ...AANVULLENDE_MUTATIES,
           ];

         en laat `teDraaien` van `AANGEVULD` uitgaan in plaats van van
         `MUTATIES`. LET OP, de val in weg b: `overgeslagen` leest óók uit
         `MUTATIES`. Blijft die regel op `MUTATIES` staan, dan is de uitslag
         nog juist (K23 en B01 horen daar); zet hem niettemin op `AANGEVULD`
         zodat er één bron van waarheid is.

   4. K23 EN B01 OP `overslaan` LATEN STAAN. Niet verwijderen: QA-05 eist
      expliciet dat er geen mutatie verdwijnt om de score te verbeteren. Q01,
      Q02 en Q03 komen ERBIJ; zij nemen de plaats van K23 en B01 niet in de
      telling in.

   WAT ER NIET IN DE NAAD ZIT. De toetsen staan al in de werkboom en draaien al
   mee in de volledige suite via de glob `scripts/rapport/test/*.test.mjs`.
   Zonder stap 1 en 2 is het enige gevolg dat de MUTATIEPROEF Q01/Q02/Q03 niet
   kent — de dekking zelf is er al.

   ==========================================================================
   TWEE BEVINDINGEN OVER HET HARNAS ZELF — voor de hoofdsessie, niet door mij
   gewijzigd omdat `scripts/mutatieproef.mjs` gedeeld is
   --------------------------------------------------------------------------
   H1. EEN VERLOPEN ANKER LEEST ALS EEN OVERLEVER. Nu komen drie heel
       verschillende uitkomsten in dezelfde lijst terecht: 'de toetsen bleven
       groen' (een echt gat), 'de mutatie paste niet meer op de code' (een
       verlopen anker) en 'het te muteren bestand bestaat niet'. Alleen de
       eerste is een gat in de toetsen; de andere twee zijn een gat in de proef
       en vragen een andere handeling. Gemeten gevolg vandaag: de uitslag
       meldde 'belangrijk 8/9' en één overlever, terwijl de toetsen die B08
       vangen er al stonden.

       Voorstel, zonder de telling te verzachten: splits de uitslag in
       OVERLEVERS (reden 'de toetsen bleven groen') en VERLOPEN MUTATIES, tel
       beide mee in de noemer, en laat `kritiekVolledig` ook falen op een
       verlopen anker in de groep kritiek. Een ratel die niet kan meten, hoort
       niet groen te zijn.

   H2. QA-05 VRAAGT DE UITVOERINGSDUUR PER GROEP; HET HARNAS MELDT HEM NIET.
       De uitslagregel draagt alleen `dood/n` en het percentage. De duur is nu
       alleen buiten het harnas te meten, met een tijdstempel op elke logregel.
       Voorstel: houd per mutatie `Date.now()` rond `draaiBundels()` bij, tel op
       in `perGroep[m.groep].ms`, en zet die som in de bestaande uitslagregel.
       Gemeten vandaag, buiten het harnas: totaal 44 m 34 s, waarvan het
       segment K21 → B10 (de groep belangrijk) 11 m 09 s.
   ========================================================================== */
