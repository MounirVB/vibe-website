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
  /* OPNIEUW VERANKERD OP 6 DECEMBER 2026. De regel die deze mutatie treft is
     dezelfde — de wacht die zegt "past er na de vaste delen geen enkel item,
     dan heeft splitsen geen zin" — maar haar teruggave gaat sinds RPT-02 via
     `heel()`, zodat een ongesplitst blok zijn gemeten itemhoogtes en zijn
     vaste prijs meeneemt. De ankerwacht in mutatie-rekenkern.test.mjs meldde
     dit meteen als 0 treffers; dat is precies waarvoor zij er is. */
  {
    id: 'B08', groep: 'belangrijk', bundels: ['rapport'],
    waarom: 'een lijstblok wordt nooit gesplitst en loopt dus over',
    bestand: 'scripts/rapport/render.mjs',
    van: '  if (vast + (itemH[0] || 0) > ruimte) return heel(vast);',
    naar: '  return heel(vast);',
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

  /* ========================================================================
     DE REKENKERN ZELF — G-03325e4d
     ------------------------------------------------------------------------
     HET GAT, EN HET IS EEN GAT IN HET BEWIJS EN NIET IN DE CODE. De drie
     financiële mutaties die er waren — K16 (geldigheidsvenster), K22
     (goedkeurderscontrole) en K23/Q02 (lekexport) — raken alle drie de
     PRIJSPOORT van `financieel.mjs`: mag deze post gebruikt worden, is hij
     goedgekeurd, mag hij naar buiten. Geen van de drie raakt de REKENKUNDE.
     Er was dus geen mutatie op de terugverdientijdformule, op de
     annuïteitenfactor, op het eigengebruiksdeel of op een
     dimensioneringsfactor, en omdat 'Financiële berekeningen' niet in
     `KLASSEN_63_ONGEDEKT` staat, las die klasse als GEDEKT.

     DAT WEEGT ZWAAR ONDER §3 (A1). Niveau 3 is een technische en financiële
     businesscase met projectspecifieke prijzen, scenariovergelijkingen en
     gevoeligheidsanalyses. Een goedgekeurde prijs die vervolgens verkeerd
     wordt vermenigvuldigd, levert een offerte met een getal dat niemand kan
     narekenen — en de poortmutaties zouden dat niet merken.

     ELKE MUTATIE HIERONDER VERSCHUIFT DE UITKOMST IN DE GUNSTIGE RICHTING,
     en dat is met opzet: dat is de richting waarin een rekenfout commercieel
     schade doet. Een te lange terugverdientijd kost een order; een te korte
     kost het vertrouwen bij de oplevering.
     ==================================================================== */

  /* ---- M01 · de terugverdientijd: de subsidie dubbel ------------------- */
  {
    id: 'M01', groep: 'kritiek', bundels: ['rekenkern'],
    waarom: 'de subsidie wordt dubbel van de investering afgetrokken; de terugverdientijd wordt te kort',
    bestand: 'scripts/rapport/financieel.mjs',
    van: '  const nettoOnder = Math.max(0, iOnder - sBoven);',
    naar: '  const nettoOnder = Math.max(0, iOnder - sBoven * 2);',
  },

  /* ---- M02 · de terugverdientijd bij een negatieve besparing ----------- */
  /* De code zegt het zelf: "bij deze prijzen en dit verbruik verdient de
     opstelling zich niet terug. Dat hoort een lezer te horen". Zonder deze
     grendel deelt de formule door een niet-positief getal en komt er een
     negatieve of oneindige terugverdientijd in een klantdocument. */
  {
    id: 'M02', groep: 'kritiek', bundels: ['financieel'],
    waarom: 'een niet-positieve besparing levert toch een terugverdientijd op, en die is negatief of oneindig',
    bestand: 'scripts/rapport/financieel.mjs',
    van: '  if (bOnder <= 0) {',
    naar: '  if (false) {',
  },

  /* ---- M03 · het intervalrekenen van de besparing ---------------------- */
  /* De toelichting bij deze regel noemt de val letterlijk: "wie beide
     ondergrenzen op elkaar aftrekt, krijgt een te gunstige ondergrens". Dat
     is precies wat deze mutatie doet. */
  {
    id: 'M03', groep: 'kritiek', bundels: ['financieel'],
    waarom: 'de ondergrens van de besparing wordt op de LAAGSTE kosten gerekend; de bandbreedte wordt te gunstig',
    bestand: 'scripts/rapport/financieel.mjs',
    van: '  const onder = oOnder - eBoven;',
    naar: '  const onder = oOnder - eOnder;',
  },

  /* ---- M04 · de annuïteitenfactor van de netto contante waarde --------- */
  /* Zonder discontering is de NCW de NOMINALE som van de besparingen. Bij
     vijftien jaar en 6 % scheelt dat ruim veertig procent, altijd in de
     gunstige richting. */
  {
    id: 'M04', groep: 'kritiek', bundels: ['rekenkern'],
    waarom: 'de annuïteitenfactor wordt genegeerd: de netto contante waarde rekent met de nominale som in plaats van de contante waarde',
    bestand: 'scripts/rapport/businesscase.mjs',
    van: '    const contant = besp.bedrag * factor;',
    naar: '    const contant = besp.bedrag * n;',
  },

  /* ---- M05 · het eigengebruiksdeel ------------------------------------- */
  /* De bovengrens uit twee jaartotalen is een FYSIEKE grens: wie 80 MWh
     opwekt en 100 MWh verbruikt, kan hoogstens 80 % zelf gebruiken. Met
     `Math.max` neemt de keten de hoogste van die grens en de ontwerpaanname,
     en rekent dus met meer eigen gebruik dan de jaartotalen toelaten. Het
     eigengebruiksdeel staat onder de hele businesscase van zon. */
  {
    id: 'M05', groep: 'kritiek', bundels: ['businesscase', 'rekenkern'],
    waarom: 'het eigengebruiksdeel wordt de HOOGSTE van de fysieke bovengrens en de aanname; de zonbusinesscase rekent met onmogelijk eigen gebruik',
    bestand: 'scripts/rapport/businesscase.mjs',
    van: '  const deel = Math.min(bovengrens, parameters.eigengebruikZonderData.waarde);',
    naar: '  const deel = Math.max(bovengrens, parameters.eigengebruikZonderData.waarde);',
  },

  /* ---- M06 · de dimensionering op de bovengrens ------------------------ */
  /* De toelichting bij deze regel noemt de val letterlijk: "Een offerte op de
     bovengrens is een offerte op het gunstigste geval dat de bron toestaat, en
     dat is precies wat deze keten niet hoort te doen." */
  {
    id: 'M06', groep: 'kritiek', bundels: ['rekenkern'],
    waarom: 'de PV-dimensionering gaat uit van de BOVENgrens van de dakmeting in plaats van de ondergrens; de offerte staat op het gunstigste geval dat de bron toestaat',
    bestand: 'scripts/rapport/businesscase.mjs',
    van: '  const kwpTotaal = weergave.kwpGetal(vermogenUit(zon));',
    naar: '  const kwpTotaal = weergave.kwpGetal(zon.kwp_boven);',
  },

  /* ---- M07 · bestaand vermogen niet aftrekken -------------------------- */
  {
    id: 'M07', groep: 'kritiek', bundels: ['businesscase'],
    waarom: 'het al aanwezige zonvermogen wordt niet van de dimensionering afgetrokken; hetzelfde dak wordt twee keer verkocht',
    bestand: 'scripts/rapport/businesscase.mjs',
    van: '    : Math.max(0, Number((kwpTotaal - bestaand).toFixed(1)));',
    naar: '    : kwpTotaal;',
  },

  /* ========================================================================
     DE OFFERTEMODULES — G-d66f1eae
     ------------------------------------------------------------------------
     HET GAT, GEMETEN: `BUNDELS` in mutatieproef.mjs noemde negen andere
     bestanden en geen van de twee offertemodules. Er was dus niet aangetoond
     dat de grendels in `scripts/rapport/offerte/contract.mjs` en
     `scripts/rapport/offerte/adapter.mjs` werkelijk BIJTEN — en die twee
     bestanden staan tussen de businesscase en een commercieel document met
     bedragen erin.

     DE DRIE GRENDELS DIE HIER WORDEN GEMUTEERD zijn de drie die §3 en §10 met
     naam noemen: geen regel zonder prijs, menselijke goedkeuring blijft, en
     het schema van de offerteomgeving wordt niet opgerekt.
     ==================================================================== */

  /* ---- O01 · een offerteregel van nul euro ----------------------------- */
  {
    id: 'O01', groep: 'kritiek', bundels: ['offertecontract'],
    waarom: 'een oplossing zonder vast te stellen prijs per eenheid komt tóch als offerteregel mee; een regel van € 0 leest als "gratis" terwijl zij "wij weten het niet" betekent',
    bestand: 'scripts/rapport/offerte/contract.mjs',
    van: '    if (per === null || !(per > 0)) {',
    naar: '    if (false) {',
  },

  /* ---- O02 · de menselijke goedkeuring --------------------------------- */
  /* §3: "Behoud menselijke goedkeuring voor definitieve commerciële
     offertes." Deze grendel IS die regel; zonder mutatie was niet aangetoond
     dat zij bijt. */
  {
    id: 'O02', groep: 'kritiek', bundels: ['offertecontract'],
    waarom: 'een offerte wordt overgedragen zonder technische EN financiële goedkeuring met een naam erbij',
    bestand: 'scripts/rapport/offerte/contract.mjs',
    van: '  if (!t || !f) {',
    naar: '  if (false) {',
  },

  /* ---- O03 · het schema van de offerteomgeving -------------------------- */
  {
    id: 'O03', groep: 'kritiek', bundels: ['offertegrendels'],
    waarom: 'de adapter laat een onbekend veld door; een schemawijziging blijkt dan pas wanneer de echte database de insert weigert — buiten dit platform',
    bestand: 'scripts/rapport/offerte/adapter.mjs',
    van: '          if (!TOEGESTAAN.has(v)) {',
    naar: '          if (false) {',
  },

  /* ---- O04 · de dealaanduiding, aan de ROUTEKANT ----------------------- */
  /* WAAROM DEZE MUTATIE OP DE ROUTE STAAT EN NIET OP `dealaanduiding()`, en
     dat is gemeten en niet gekozen. De objectweigering in contract.mjs is
     DUBBEL verdedigd: valt de tak `typeof deal === 'object'` weg, dan komt
     `String(deal)` uit op `[object Object]` en vangt de volgende controle
     (`tekst.includes('[object ')`) hem alsnog. Een mutatie op één van die twee
     is dus EQUIVALENT en meet niets — gemeten op 5 december 2026: met de
     objecttak uit bleef `offertecontract` groen.

     DE TWEEDE HELFT VAN G-d66f1eae ZIT AAN DE ROUTEKANT, en daar is de
     verdediging enkelvoudig: de route LEEST de aanduiding uit het object
     (`deal.id ?? deal.deal_id ?? deal.crm_deal_id`). Leest zij de NAAM in
     plaats van de id, dan komt er een geldige primitieve waarde door, blijft
     het antwoord 200, en draagt de overdracht de naam van de deal als
     verwijzing naar de deal. Precies dat gat bestond: de HTTP-toets stuurde de
     deal als object en keek `overdracht.deal` nooit na. */
  {
    id: 'O04', groep: 'kritiek', bundels: ['internniveaus'],
    waarom: 'de route leest de NAAM van de deal in plaats van zijn aanduiding; de overdracht verwijst dan naar een tekst die geen deal aanwijst',
    bestand: 'api/rapport/intern-niveaus.js',
    van: '      dealopgaaf = Array.isArray(deal) ? undefined : deal.id ?? deal.deal_id ?? deal.crm_deal_id;',
    naar: '      dealopgaaf = Array.isArray(deal) ? undefined : (deal.naam ?? deal.id);',
  },
];

/**
 * De toetsenbundel die Q02 vangt — en Q02 wordt door geen enkele BESTAANDE
 * bundel gevangen, dus zonder deze registratie blijft hij een overlever.
 * @see scripts/rapport/test/mutatiegaten-qa05.test.mjs
 */
export const AANVULLENDE_BUNDELS = {
  mutatiegaten: 'scripts/rapport/test/mutatiegaten-qa05.test.mjs',
  /* DE BUNDEL VAN DE REKENKERN — G-03325e4d. `BUNDELS` in mutatieproef.mjs
     kende `financieel` (de prijspoort) en geen enkele bundel op
     `businesscase.mjs`, terwijl die module de annuïteitenfactor, het
     eigengebruiksdeel en de dimensionering draagt. De bundel BESTOND al; wat
     ontbrak was de registratie, dus is hier niets nagebouwd. */
  businesscase: 'scripts/rapport/test/businesscase.test.mjs',
  /* DE BUNDEL DIE DRIE VAN DE ZEVEN REKENKERNMUTATIES VANGT, en dat is gemeten
     en niet aangenomen. Eerste ronde op 5 december 2026 met de BESTAANDE
     bundels: M02, M03, M05 en M07 dood, M01, M04 en M06 LEEFDEN. Dat is
     precies de uitslag die G-03325e4d voorspelt — de bestaande toetsen meten
     de prijspoort en niet de rekenkunde.

     WAAROM DIE DRIE OVERLEEFDEN, per mutatie gemeten en niet geraden:
       M01  de bestaande financiële toetsen rekenen zonder SUBSIDIEbedrag, en
            twee keer nul is nog steeds nul;
       M04  er was geen enkele toets op de netto contante waarde die de
            annuïteitenfactor narekende;
       M06  de bestaande fixture draagt ÉÉN dakoppervlak, dus zonder splitsing
            plat/schuin en dus zonder bandbreedte — en dan zijn onder- en
            bovengrens gelijk en is de mutatie daar equivalent.

     `scripts/qa/mutatie-rekenkern.test.mjs` dekt die drie gevallen, met de
     meetlat IN de toets uitgeschreven. Zie de kop van dat bestand. */
  rekenkern: 'scripts/qa/mutatie-rekenkern.test.mjs',
  /* DE TWEE OFFERTEMODULES — G-d66f1eae. Beide bundels BESTONDEN al en stonden
     in geen enkele mutatieklasse; wat ontbrak was de registratie. */
  offertecontract: 'scripts/rapport/offerte/test/contract.test.mjs',
  offerteadapter: 'scripts/rapport/offerte/test/overdrachtgaten.test.mjs',
  /* DE SCHEMAGRENDEL VAN DE ADAPTER. Gemeten op 5 december 2026: met O03 — de
     controle op een onbekend veld uit — bleef `offerteadapter` GROEN. Die
     bundel meet de generaties en de voorwaarden; de grendel niet. */
  offertegrendels: 'scripts/qa/mutatie-offertegrendels.test.mjs',
  /* EN DE HTTP-KANT, want daar zat de tweede helft van G-d66f1eae: de route
     krijgt de deal als OBJECT binnen en moet er de aanduiding uit lezen. Die
     bundel meet het dealveld sinds 5 december 2026 werkelijk na. */
  internniveaus: 'api/test/intern-niveaus.test.mjs',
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
