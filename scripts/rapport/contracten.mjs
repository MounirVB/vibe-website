/* ============================================================================
   CONTRACTEN — het koppelvlak tussen alle modules van de Acquisition Engine
   ----------------------------------------------------------------------------
   Eén bestand waar de vormen staan die de modules met elkaar uitwisselen.
   Zonder dit zouden parallel gebouwde onderdelen elk hun eigen vorm kiezen en
   zou de integratie een vertaallaag worden.

   §41 van de opdracht: geen losse prototypes, geen incompatibele
   datacontracten, geen dubbele calculatiemodules. Dit bestand is de plek waar
   dat wordt afgedwongen.

   ALLES WAT HIER STAAT IS EEN VORM, GEEN LOGICA. Zodra er een beslissing in
   komt, hoort die in de module die hem neemt.
   ========================================================================== */

/* ------------------------------------------------------------ RELEVANTIE
   De vijf klassen uit §7. Dit is de kern van het verschil tussen een
   adviesrapport en een folder: een oplossing wordt niet genoemd of
   verzwegen, maar GECLASSIFICEERD, met de reden erbij. */
import { witteLijst } from '../witte-lijst.mjs';

export const RELEVANTIE = {
  AANTOONBAAR: 'AANTOONBAAR',   // de data wijst het uit
  POTENTIEEL: 'POTENTIEEL',     // plausibel, maar niet vastgesteld
  ONDERZOEKEN: 'ONDERZOEKEN',   // kan relevant zijn, vraagt een meting
  NIET: 'NIET',                 // aantoonbaar niet van toepassing
  ONVOLDOENDE: 'ONVOLDOENDE',   // wij weten het niet en zeggen dat
};

export const RELEVANTIELABEL = {
  AANTOONBAAR: 'Aantoonbaar relevant',
  POTENTIEEL: 'Mogelijk relevant',
  ONDERZOEKEN: 'Nader te onderzoeken',
  NIET: 'Niet van toepassing',
  ONVOLDOENDE: 'Onvoldoende informatie',
};

/** Volgorde waarin oplossingen in een rapport verschijnen. */
export const RELEVANTIEVOLGORDE = ['AANTOONBAAR', 'POTENTIEEL', 'ONDERZOEKEN', 'ONVOLDOENDE', 'NIET'];

/* --------------------------------------------------------------- HERKOMST
   Herhaald uit bronnen.mjs zodat modules die geen bron aanroepen toch de
   juiste klasse kunnen zetten. De waarden zijn identiek. */
export const HERKOMSTKLASSE = {
  VASTGESTELD_FEIT: 'VASTGESTELD_FEIT',
  BEREKEND: 'BEREKEND',
  INDICATIEVE_SCHATTING: 'INDICATIEVE_SCHATTING',
  AFGELEID: 'AFGELEID',
  DOOR_GEBRUIKER_VERSTREKT: 'DOOR_GEBRUIKER_VERSTREKT',
};

/* ------------------------------------------------------------------ ROLLEN
   §10 en PROP-03. Dezelfde gebiedsdata moet per rol tot andere inzichten
   leiden. De rol bepaalt WAT er wordt getoond en WELKE vervolgstap past —
   nooit WELKE getallen er uitkomen. */
/* ==========================================================================
   WAAR EEN ROL OVER BESLIST, IN HET NEDERLANDS
   --------------------------------------------------------------------------
   `beslist_over` draagt codesleutels, en die reisden tot nu toe ONVERTAALD
   naar het klantdocument: "Een ondernemer beslist over eigen_installatie,
   eigen_aansluiting en niet over het dak." Een lezer ziet daar een storing,
   en terecht — dat is een variabelenaam en geen Nederlands.

   `beslissingsgebied()` weigert een onbekende sleutel in plaats van hem door
   te laten: een nieuwe sleutel in ROLLEN zonder vertaling hoort hier zichtbaar
   stuk te gaan en niet stil op een blad te eindigen.
   ========================================================================== */
export const BESLISSINGSGEBIED = {
  dak: 'het dak',
  aansluiting: 'de aansluiting',
  installatie: 'de installaties',
  eigen_aansluiting: 'uw eigen aansluiting',
  eigen_installatie: 'uw eigen installaties',
  eigen_woning: 'uw eigen woning',
  collectief: 'gezamenlijke voorzieningen',
  gebied: 'het gebied',
  beleid: 'het beleid',
  advies: 'het advies dat u uitbrengt',
  portefeuille: 'de portefeuille',
  nieuwbouw: 'nieuwbouw',
};

/** De leesbare naam van een beslissingsgebied. Werpt bij een onbekende sleutel. */
export function beslissingsgebied(sleutel) {
  const t = BESLISSINGSGEBIED[sleutel];
  if (!t) {
    throw new Error(
      `beslissingsgebied: '${sleutel}' heeft geen Nederlandse naam; vul BESLISSINGSGEBIED aan`,
    );
  }
  return t;
}

/** Een opsomming van gebieden: 'het dak, de aansluiting en de installaties'. */
export function beslissingsgebieden(sleutels) {
  const namen = (sleutels || []).map(beslissingsgebied);
  if (namen.length <= 1) return namen[0] || '';
  return `${namen.slice(0, -1).join(', ')} en ${namen[namen.length - 1]}`;
}

export const ROLLEN = witteLijst({
  ondernemer: { label: 'Ondernemer', beslist_over: ['eigen_installatie', 'eigen_aansluiting'], collectief: false },
  eigenaar: { label: 'Vastgoedeigenaar', beslist_over: ['dak', 'aansluiting', 'installatie'], collectief: false },
  beheerder: { label: 'Vastgoedbeheerder', beslist_over: ['advies'], collectief: false },
  parkmanager: { label: 'Parkmanager', beslist_over: ['collectief', 'gebied'], collectief: true },
  gemeente: { label: 'Gemeente', beslist_over: ['beleid', 'gebied'], collectief: true },
  vve_bestuurder: { label: 'VvE-bestuurder', beslist_over: ['dak', 'collectief'], collectief: true },
  corporatie: { label: 'Woningcorporatie', beslist_over: ['portefeuille', 'dak', 'aansluiting'], collectief: true },
  ontwikkelaar: { label: 'Projectontwikkelaar', beslist_over: ['nieuwbouw', 'gebied'], collectief: true },
  bewoner: { label: 'Bewoner', beslist_over: ['eigen_woning'], collectief: false },
});

/* ------------------------------------------------------------ VASTGOEDTYPEN
   §8 en §44. `entiteit` zegt waar het rapport over GAAT, en dat bepaalt de
   toerekening: een verblijfsobject krijgt nooit het dak van een pand. */
/* ============================================================================
   HOE LANG EEN KERNRAPPORT HOORT TE ZIJN — §30, EN NIET §49
   ----------------------------------------------------------------------------
   HET PARAGRAAFNUMMER WAS FOUT, en dat is gemeten op de opdracht zelf:

     ## 30. Rapportagelengtes          ← de bereiken hieronder
     ## 49. Algemene uitvoeringsregel  ← ontbrekende API-sleutels

   Tot 3 december 2026 noemden de meldingen van `binnenBladgrens()` §49. Een
   poort die het verkeerde artikel aanhaalt, stuurt de lezer naar de verkeerde
   eis; de verwijzing staat nu overal op §30.

   §30 NOEMT VIER TYPEN MET GETALLEN, en dat zijn precies de vier in
   `BLADGRENZEN`:

     Gebiedsrapportage        5–8 pagina's
     Bedrijfspand             6–9 pagina's
     Individueel appartement  4–6 pagina's
     Appartementencomplex     6–9 pagina's   ← ontbrak hier, 3 december 2026

   Voor VvE ("compact en contextafhankelijk") en Portefeuille ("dynamisch")
   noemt §30 geen getal, en voor de overige zeven `VASTGOEDTYPEN` komt hij er
   niet in voor. Daar wordt dus niets getoetst en niets verzonnen.

   HET IS EEN STREEFWAARDE EN GEEN LIMIET. §30 zegt letterlijk "Streef naar" en
   in dezelfde paragraaf "Verwijder geen essentiële informatie om een
   paginalimiet te halen". Daarom draagt de uitkomst een STAND die een
   aanroeper RAPPORTEERT, en is `blokkerend` altijd false. Een poort die hierop
   zou blokkeren, dwingt precies af wat §30 verbiedt.

   EN DAT IS NIET DE KANT WAAR DE OVERSCHRIJDING ZIT. Gemeten op de uitgeleverde
   set met de opgeslagen browsermeting: de inhoud van de gebiedsrapportage is
   1.067 tot 1.539 mm op een bladbudget van 239 mm — 5 tot 7 bladen op een band
   van 5 tot 8 — en zij rendert als 9. Die twee tot vier bladen zijn
   VERSNIPPERING in de bladvuller, niet inhoud. Dat is een eigen meetronde in
   `render.mjs` en niet op te lossen met een getal in dit bestand.

   DE OMSLAG TELT NIET MEE. Elk kernrapport opent met één donker blad met de
   titel en de ontvanger erop (`blad--donker`), zonder inhoudsblok. Dat is een
   ontwerpkeuze die §29 juist vraagt — "commercieel overtuigender" — en geen
   inhoud. De grenzen gelden voor de INHOUDSBLADEN.

   WAT ER IS GEMETEN, 1 december 2026, vóór en na de compactie, in
   INHOUDSBLADEN (de PDF's zijn er één meer, de omslag):

     type           voor   na    grens    binnen
     gebied          11     9    5 – 8    NEE, één over
     bedrijfspand    11    10    6 – 9    NEE, één over
     appartement      9     7    4 – 6    NEE, één over

   Alle drie zijn drie bladen korter en alle drie zijn één blad te lang. Dat
   wordt hier niet weggeschreven.

   WAT DE COMPACTIE WEL EN NIET HEEFT GEDAAN — en §30 vraagt dat ook zo: er is geen bewering, geen
   voorbehoud en geen bronvermelding verdwenen. Vier blokken zijn naar de
   technische bijlage verhuisd, elk omdat het detail of verantwoording achteraf
   is en niet een uitspraak over deze lezer:

     module-gebied        de bouwjaartabel (de kerncijfers dragen het totaal
                          en de grafiek de verdeling) en het stappenblok over
                          DATAKWALITEIT, dat naast "Wat er nu nodig is" van de
                          vervolgstappenmodule stond
     module-infrastructuur  "Aangeboden, maar wij kunnen niet vaststellen of u
                          ervoor in aanmerking komt" (132 mm) en "Landelijke
                          kaders — géén lokale toezegging" — beide zeggen in
                          hun eigen kop dat zij niets over deze lezer beweren
     render.mjs           "Wat wij bewust NIET hebben gebruikt"

   EEN VIJFDE VERHUIZING IS TERUGGEDRAAID, en dat hoort hier te staan. Ik had
   ook de tabel "Gebruikte bronnen" naar de bijlage gezet: 169 mm, de grootste
   enkele winst. Dat is in strijd met de regel die render.mjs zelf stelt —
   "WAT ER NOOIT NAAR DE BIJLAGE MAG: een bronvermelding, een voorbehoud of een
   beperking" — want een overzicht van welke bron welk blad vulde IS een
   bronvermelding. De toets 'de weergavenaam van de Locatieserver komt NIET in
   het rapport' viel er meteen over: hij eist "Bestuurlijke Grenzen (geleverd
   via PDOK Locatieserver)" in het KERNdocument, omdat de Locatieserver zelf
   geen licentie draagt en de herkomst anders oncontroleerbaar wordt. Met die
   169 mm erbij zou gebied op 8 zijn uitgekomen en binnen de grens. Die 8 was
   dan gekocht met een bronvermelding, en dat is de verkeerde ruil.

   WAAR DE RESTERENDE BLADEN ZITTEN, eerlijk gemeten: de inhoud van de
   gebiedsrapportage is 1.460 mm en een blad biedt 239 mm, dus 6,1 blad. Zij
   rendert als 9. Die bijna drie bladen zijn VERSNIPPERING: een module die drie
   millimeter over het budget gaat, schuift in zijn geheel door —
   `infrastructuur` was 242 mm op een budget van 239. Dat is te verhelpen in de
   bladvuller en niet door inhoud weg te halen. De faalmodus daar is een blad
   zonder voetregel met een bladnummering die niet meer klopt, een zichtbaar
   defect, en de speling van 18 mm is al één keer op 12 mm getest en toen
   teruggedraaid. Die stap vraagt een eigen meetronde en staat niet in deze.
   ========================================================================== */
/* `witteLijst()` EN NIET `Object.freeze()`, en dat is een gemeten gat en geen
   netheid. Een objectliteraal erft van `Object.prototype`, dus
   `BLADGRENZEN['constructor']` gaf een FUNCTIE. Die is waarheidswaar, en
   `binnenBladgrens('constructor', 11)` antwoordde daarom `ok: true` MET
   `waarom: null` — zij deed alsof de band was getoetst en gehaald. Dezelfde
   val als in `witte-lijst.mjs` staat beschreven, in hetzelfde bestand waar
   `ROLLEN` en `VASTGOEDTYPEN` hem al dicht hebben. */
export const BLADGRENZEN = witteLijst({
  gebied: Object.freeze({ min: 5, max: 8 }),
  bedrijfspand: Object.freeze({ min: 6, max: 9 }),
  appartement: Object.freeze({ min: 4, max: 6 }),
  /* "Appartementencomplex: 6–9 pagina's", §30. Dit type ontbrak hier terwijl
     §30 hem met getallen noemt, en de uitgeleverde complexrapportage is
     daardoor nooit tegen zijn eigen band gelegd (gemeten: 11 pagina's, 10
     inhoudsbladen). */
  complex: Object.freeze({ min: 6, max: 9 }),
});

/* ============================================================================
   §30 NOEMT ZES TYPEN, EN TWEE DAARVAN ZONDER GETAL
   ----------------------------------------------------------------------------
   `BLADGRENZEN` hierboven draagt de vier typen waar §30 een getal bij geeft.
   Voor VvE en Portefeuille geeft §30 geen getal maar wél een EIS, in één woord:

     VvE          "compact en contextafhankelijk"
     Portefeuille "dynamisch"

   DIE TWEE KREGEN DEZELFDE MELDING ALS EEN TYPE DAT §30 NIET NOEMT. Er stond
   letterlijk "§30 noemt geen paginabereik voor 'portefeuille'", en dat is
   onwaar: §30 noemt portefeuille, hij noemt er geen getal bij. Een lezer van
   die melding concludeert dat §30 over een portefeuille zwijgt en stopt met
   zoeken. Het verschil is ook praktisch: bij de zeven typen die §30 niet
   noemt valt er niets te doen, en bij deze twee staat er een eis zonder getal.

   ER WORDT HIER GEEN GETAL VERZONNEN. §30 geeft er geen; een band bedenken
   zou de overtreding van §5 zijn waar dat artikel voor is. Wat deze tabel
   toevoegt is het ONDERSCHEID, met §30's eigen woorden als waarde zodat de
   melding kan citeren in plaats van samenvatten.

   EN §30 NOEMT RAPPORTAGESOORTEN, GEEN SLEUTELS UIT DEZE TABEL. Dat is het
   verschil waar `corporatiebezit` op viel: hij stond bij de zeven typen die
   §30 niet noemt, terwijl hij `entiteit: 'portefeuille'` draagt, langs
   dezelfde objectlijsteis komt en door dezelfde portefeuillemodule wordt
   gerenderd. Het is dus een PORTEFEUILLERAPPORTAGE, en "dynamisch" geldt er
   net zo goed. Dat het woord 'corporatiebezit' niet in §30 staat, maakt hem
   niet ongenoemd — het maakt hem een tweede naam voor een genoemde soort.

   DE POORT STAAT IN test/bladregel-paragraaf30.test.mjs: elk vastgoedtype met
   entiteit 'portefeuille' moet in deze tabel staan. Zonder die poort valt een
   veertiende portefeuilletype stil terug op NIET_GENOEMD, en dan is dit
   commentaar een belofte en de code iets anders.
   ========================================================================== */
export const BLADREGEL_ZONDER_GETAL = witteLijst({
  vve: 'compact en contextafhankelijk',
  portefeuille: 'dynamisch',
  corporatiebezit: 'dynamisch',
});

/* ============================================================================
   §30 NOEMT RAPPORTAGESOORTEN, EN ZEVEN VAN DE TWAALF VOORBEELDEN KREGEN
   DAARDOOR GEEN BAND
   ----------------------------------------------------------------------------
   GEMETEN op 5 december 2026, met de voorbeeldenset van deze ronde en
   `binnenBladgrens()` op de SLEUTEL van het vastgoedtype:

     getoetst tegen een band      5 van de 12 commerciële voorbeelden
     NIET_GETOETST                7 van de 12
     daarvan BOVEN_STREEF         5 van de 5 getoetste

   De zeven zonder band waren `kantoorpand` (3×), `bedrijventerrein`,
   `winkelcentrum`, `portefeuille` en `vve`. Voor de laatste twee is dat juist:
   §30 noemt ze zonder getal. Voor de andere vijf was het een MEETGAT, en wel
   precies het gat dat `BLADREGEL_ZONDER_GETAL` hierboven voor `corporatiebezit`
   al had dichtgezet, met een argument dat woordelijk ook hier geldt:

     "§30 NOEMT RAPPORTAGESOORTEN, GEEN SLEUTELS UIT DEZE TABEL. (…) Dat het
      woord 'corporatiebezit' niet in §30 staat, maakt hem niet ongenoemd — het
      maakt hem een tweede naam voor een genoemde soort."

   EEN KANTOORPAND IS EEN BEDRIJFSPAND, en dat is geen interpretatie van §30
   maar van het Nederlands: §30 noemt "Bedrijfspand: 6–9 pagina's" en een
   kantoorpand, een industrieel pand, een logistiek centrum, een supermarkt en
   een winkelcentrum zijn alle vijf een bedrijfspand. Alle vijf dragen
   `entiteit: 'pand'` of `'pand'`-met-meer-units, lopen door dezelfde modules
   en verschillen in niets dat een paginabereik raakt. Een bedrijventerrein
   draagt `entiteit: 'gebied'` en is een GEBIEDSRAPPORTAGE; "5–8 pagina's"
   geldt er net zo goed.

   HIER WORDT GEEN GETAL VERZONNEN. Deze tabel bevat uitsluitend verwijzingen
   naar een sleutel die in `BLADGRENZEN` of in `BLADREGEL_ZONDER_GETAL` al
   staat; er komt geen bereik bij en geen bereik af. Wat zij toevoegt is dat de
   band van §30 de SOORT volgt in plaats van de sleutel.

   EN HET MAAKT DE POORT STRENGER, NIET MILDER. Na deze tabel worden 10 van de
   12 commerciële voorbeelden tegen een band gelegd in plaats van 5, en alle
   tien staan BOVEN_STREEF. Dat is de meting waar RPT-02 om vroeg; zij staat
   met getallen in de toelichting bij `bandhaalbaarheid()` hieronder.

   DE POORT STAAT IN test/bladgrens-soort.test.mjs: elk vastgoedtype met
   `entiteit: 'pand'` moet in deze tabel of in `BLADGRENZEN` staan, en elke
   waarde hier moet een bestaande bandsleutel zijn. Zonder die poort valt een
   vijftiende pandtype stil terug op NIET_GENOEMD.
   ========================================================================== */
export const BLADSOORT = witteLijst({
  /* §30 "Bedrijfspand: 6–9 pagina's" */
  kantoorpand: 'bedrijfspand',
  industrie: 'bedrijfspand',
  logistiek: 'bedrijfspand',
  supermarkt: 'bedrijfspand',
  winkelcentrum: 'bedrijfspand',
  /* §30 "Gebiedsrapportage: 5–8 pagina's" */
  bedrijventerrein: 'gebied',
});

/**
 * De sleutel waaronder §30 dit vastgoedtype kent.
 *
 * Geeft het type zelf terug wanneer §30 hem onder zijn eigen naam kent, de
 * soortsleutel wanneer hij een tweede naam is voor een genoemde soort, en
 * `null` wanneer §30 hem niet kent. Geen terugval op een gok.
 *
 * @param {string} type  sleutel uit VASTGOEDTYPEN
 * @returns {string|null}
 */
export function bladsoortVan(type) {
  if (typeof type !== 'string' || !type) return null;
  if (BLADGRENZEN[type] || BLADREGEL_ZONDER_GETAL[type]) return type;
  const soort = BLADSOORT[type];
  if (!soort) return null;
  /* EEN VERWIJZING NAAR EEN NIET-BESTAANDE BAND IS GEEN BAND. Zonder deze
     regel zou een tikfout in de tabel hierboven een type een band geven die
     nergens staat, en dan antwoordt `binnenBladgrens()` NIET_GETOETST terwijl
     de tabel belooft dat er wel is getoetst. */
  if (!BLADGRENZEN[soort] && !BLADREGEL_ZONDER_GETAL[soort]) return null;
  return soort;
}

/** In welke van de drie groepen van §30 een vastgoedtype valt. */
export const PARAGRAAF30 = witteLijst({
  MET_GETAL: 'MET_GETAL',           // §30 geeft een bereik: er valt te toetsen
  ZONDER_GETAL: 'ZONDER_GETAL',     // §30 noemt het type, zonder getal
  NIET_GENOEMD: 'NIET_GENOEMD',     // §30 komt dit type niet tegen
});

/**
 * De vier standen die `binnenBladgrens()` kan vaststellen.
 *
 * `NIET_GETOETST` is de belangrijkste van de vier: zonder hem is "er is geen
 * band" niet te onderscheiden van "de band is gehaald", en dat verschil is
 * precies waar deze functie op omviel.
 *
 * ER IS MET OPZET GEEN VIJFDE STAND BIJGEKOMEN voor de twee typen die §30
 * zonder getal noemt. Een stand zegt wat er met de BAND is gebeurd, en bij die
 * twee is er geen band — dat is precies `NIET_GETOETST`. In welke van de drie
 * groepen van §30 het type valt, is een andere vraag en staat daarom in een
 * eigen veld (`paragraaf30`). Een vijfde stand zou bovendien elke aanroeper
 * raken die vandaag op vier namen rekent.
 */
export const BLADSTAND = witteLijst({
  BINNEN: 'BINNEN',
  BOVEN_STREEF: 'BOVEN_STREEF',
  ONDER_STREEF: 'ONDER_STREEF',
  NIET_GETOETST: 'NIET_GETOETST',
});

/**
 * Hoe het aantal INHOUDSBLADEN zich verhoudt tot de streefwaarde van §30.
 *
 * `bladen` is het aantal bladen van het kernrapport INCLUSIEF de omslag;
 * `metOmslag` zegt of die erbij zat.
 *
 * DE UITKOMST DWINGT NIETS AF. §30 zegt "Streef naar" en in dezelfde paragraaf
 * "Verwijder geen essentiële informatie om een paginalimiet te halen", dus
 * `blokkerend` is altijd false en `stand` is wat een aanroeper rapporteert.
 *
 * @param {string} type    sleutel uit VASTGOEDTYPEN
 * @param {number} bladen  bladen van het kernrapport
 * @returns {{ok: boolean, stand: string, inhoud: number|null,
 *            grens: {min: number, max: number}|null, blokkerend: boolean,
 *            waarom: string}}
 */
export function binnenBladgrens(type, bladen, { metOmslag = true } = {}) {
  /* In welke groep van §30 dit type valt. Dit wordt BOVENAAN bepaald en niet
     pas bij de terugval, zodat elke uitkomst het veld draagt — ook `BINNEN` en
     `BOVEN_STREEF`. Een veld dat alleen in de faaltakken bestaat, is voor een
     aanroeper niet te lezen zonder de takken te kennen. */
  /* OP DE SOORT EN NIET OP DE SLEUTEL. Zie de toelichting bij `BLADSOORT`:
     een kantoorpand is een bedrijfspand en §30 noemt dat bereik. `soort` is
     het type zelf wanneer §30 hem onder zijn eigen naam kent. */
  const soort = bladsoortVan(type);
  const groep = (s) => {
    if (!s) return PARAGRAAF30.NIET_GENOEMD;
    if (BLADGRENZEN[s]) return PARAGRAAF30.MET_GETAL;
    if (BLADREGEL_ZONDER_GETAL[s]) return PARAGRAAF30.ZONDER_GETAL;
    return PARAGRAAF30.NIET_GENOEMD;
  };
  const paragraaf30 = groep(soort);

  const nietGetoetst = (waarom, inhoud = null) => ({
    ok: true, stand: BLADSTAND.NIET_GETOETST, inhoud, grens: null, blokkerend: false,
    paragraaf30, waarom,
  });

  if (typeof type !== 'string' || !type) {
    return nietGetoetst('er is geen rapportagetype meegegeven, dus er is geen band om tegen te leggen');
  }
  /* GEEN WAARHEIDSWAARDE OP `bladen`. `0` is waarheidsonwaar en zou als
     "ontbreekt" lezen, en `NaN` glipt door elke vergelijking: `NaN < 5` en
     `NaN > 8` zijn beide false, dus een afwezig bladaantal kwam uit op
     "binnen de band". Een document van nul bladen bestaat niet; dat is geen
     bandoverschrijding maar een meting die niet is gelukt. */
  if (!Number.isInteger(bladen) || bladen < 1) {
    return nietGetoetst(
      `'${type}': ${JSON.stringify(bladen)} is geen bladaantal, dus er is niets getoetst`,
    );
  }

  const grens = soort ? BLADGRENZEN[soort] : null;
  const inhoud = metOmslag ? bladen - 1 : bladen;
  /* DE SOORT IN DE MELDING, zodra die van het type verschilt. Een lezer die
     "'kantoorpand': §30 streeft naar hoogstens 9" leest, zoekt dat getal in
     §30 en vindt het woord kantoorpand daar niet. Dan hoort erbij te staan
     via welke soort de band geldt. */
  const via = soort && soort !== type ? ` (via de soort '${soort}')` : '';
  if (!grens) {
    /* DE TWEE GEVALLEN APART. Zij kregen dezelfde melding, en dat was een
       onjuiste bewering over §30 — zie de toelichting bij
       `BLADREGEL_ZONDER_GETAL`. */
    const woorden = soort ? BLADREGEL_ZONDER_GETAL[soort] : null;
    return nietGetoetst(
      woorden
        ? `§30 noemt '${type}'${via} wel, maar zonder getal: "${woorden}". Er is dus geen band om `
          + 'tegen te leggen, en er wordt er geen verzonnen'
        : `§30 noemt '${type}' niet; er wordt niets getoetst en niets verzonnen`,
      inhoud,
    );
  }
  if (inhoud < grens.min) {
    return {
      ok: false, stand: BLADSTAND.ONDER_STREEF, inhoud, grens, blokkerend: false, paragraaf30, soort,
      waarom: `${inhoud} inhoudsbladen, en §30 streeft naar minstens ${grens.min}${via}. Een rapport `
        + 'dat te kort is, mist waarschijnlijk een module die leeg is gebleven',
    };
  }
  if (inhoud > grens.max) {
    return {
      ok: false, stand: BLADSTAND.BOVEN_STREEF, inhoud, grens, blokkerend: false, paragraaf30, soort,
      waarom: `${inhoud} inhoudsbladen, en §30 streeft naar hoogstens ${grens.max}${via}. §30 `
        + 'verbiedt in dezelfde paragraaf om hiervoor informatie weg te halen, dus dit is een '
        + 'melding en geen afkeuring: wat er aan de hand is, zegt bandhaalbaarheid()',
    };
  }
  return {
    ok: true, stand: BLADSTAND.BINNEN, inhoud, grens, blokkerend: false, paragraaf30, soort,
    waarom: `${inhoud} inhoudsbladen, binnen de ${grens.min}–${grens.max} van §30${via}`,
  };
}

/* ============================================================================
   "TE LANG" IS TWEE VERSCHILLENDE DINGEN, EN DE POORT KON ZE NIET ONDERSCHEIDEN
   ----------------------------------------------------------------------------
   `binnenBladgrens()` hierboven meldt BOVEN_STREEF en noemt een getal. Wat zij
   NIET kan zeggen is waar die bladen zitten, en dat is precies het verschil
   tussen een renderfout en een redactionele keuze:

     VERSNIPPERING  de inhoud past binnen de band, maar de bladvuller laat wit
                    achter. Een module die drie millimeter over het bladbudget
                    gaat, schuift in zijn geheel door. Dat is te verhelpen
                    zonder één woord weg te halen.
     TE VEEL INHOUD de inhoud past ook bij een volmaakte bladvulling niet
                    binnen de band. Dan is er maar één route die §30 toestaat:
                    "Verplaats uitgebreide methodologie en detailtabellen naar
                    technische bijlagen" — verplaatsen, niet schrappen.

   HET BESLUIT DAT REVIEWBEVINDING 26 OPENLIET. Die bevinding zegt: eerst moet
   vaststaan of de BAND of het RAPPORT verkeerd is. Gemeten op 5 december 2026
   met de browsermeting over de voorbeeldenset van deze ronde, in millimeters
   gerenderde inhoud (alle secties van het kernrapport, inclusief de
   verantwoording, plus 50 mm voorschot op blad 1) tegen een bladbudget van
   239 mm:

     type           inhoud mm   bij volle bezetting   band    werkelijk
     gebied            1.860            8             5–8        10
     complex           1.934            9             6–9        11
     bedrijfspand      2.118            9             6–9        11
     kantoorpand       1.875 … 2.125    8 … 9         6–9     10 … 11
     winkelcentrum     1.819            8             6–9        10
     bedrijventerrein  1.902            8             5–8        10
     appartement       1.626            7             4–6         9
     appartement       1.827            8             4–6        10

   DE BAND IS NIET VERKEERD. §30 geeft die getallen zelf; er een ruimere band
   van maken zou een eis herschrijven om haar te halen, en dat is wat §5 en §72
   uitsluiten. De RAPPORTEN zijn te lang, en de meting zegt per type hoe:

     gebied, complex, bedrijfspand, winkelcentrum, bedrijventerrein, kantoorpand
       de inhoud past bij volle bezetting precies op het MAXIMUM van de band.
       De twee bladen die er vandaag bovenop zitten, zijn versnippering.
     appartement
       de inhoud past ook bij volle bezetting NIET: 7 tot 8 bladen op een band
       die 6 toestaat. Hier moet inhoud naar de technische bijlage.

   DEZE FUNCTIE DWINGT NIETS AF, net als `binnenBladgrens()`. Zij zegt welk van
   de twee het is, zodat de melding iets te doen geeft in plaats van een getal.

   `null` IS NIET GEMETEN EN NOOIT NUL. Zonder browsermeting is de
   inhoudshoogte onbekend; dan is `haalbaar` null en niet false. Een poort die
   "niet gemeten" als "onhaalbaar" leest, meldt een redactionele keuze op een
   document waarover zij niets weet.
   ========================================================================== */
/* ============================================================================
   §33 · DE VIJFTIEN GEVRAAGDE VOORBEELDRAPPORTAGES, ALS CONTRACT
   ----------------------------------------------------------------------------
   WAAROM DEZE LIJST HIER STAAT EN NIET IN EEN DOCUMENT. Het requirementsregister
   schreef bij RPT-04 "Vier van de vijftien gevraagde typen ontbreken", en een
   onafhankelijke review mat acht. Beide getallen kwamen uit een telling met de
   hand, en een telling met de hand over vijftien posten gaat mis.

   DE LIJST IS WOORDELIJK DIE VAN §33, in de volgorde van §33. `sleutel` is
   stabiel zodat de dekkingstabel in `cli.mjs` eraan kan hangen en de poort in
   test/paragraaf33.test.mjs kan eisen dat elke post óf een voorbeeld heeft óf
   een gemeten reden waarom niet.

   EEN WEIGERING DEKT NIETS. §33 zegt dat letterlijk: "Weigeringsrapportages
   zijn aanvullende negatieve tests en tellen niet mee als vervanging voor
   commerciële voorbeeldrapportages." De dekkingstabel toetst daarom op de
   STATUS van het gegenereerde document en niet op het bestaan van een bestand.
   ========================================================================== */
export const PARAGRAAF33 = Object.freeze([
  Object.freeze({ nr: 1, sleutel: 'grote_gemeente', naam: 'Grote gemeente' }),
  Object.freeze({ nr: 2, sleutel: 'kleine_gemeente', naam: 'Kleine gemeente' }),
  Object.freeze({ nr: 3, sleutel: 'woonplaats', naam: 'Woonplaats' }),
  Object.freeze({ nr: 4, sleutel: 'bedrijventerrein', naam: 'Bedrijventerrein' }),
  Object.freeze({ nr: 5, sleutel: 'kantoorpand', naam: 'Kantoorpand' }),
  Object.freeze({ nr: 6, sleutel: 'industriebedrijf', naam: 'Industriebedrijf' }),
  Object.freeze({ nr: 7, sleutel: 'logistiek_centrum', naam: 'Logistiek centrum' }),
  Object.freeze({ nr: 8, sleutel: 'supermarkt', naam: 'Supermarkt' }),
  Object.freeze({ nr: 9, sleutel: 'individueel_appartement', naam: 'Individueel appartement' }),
  Object.freeze({ nr: 10, sleutel: 'appartementencomplex', naam: 'Appartementencomplex' }),
  Object.freeze({ nr: 11, sleutel: 'vve', naam: 'VvE' }),
  Object.freeze({ nr: 12, sleutel: 'woningcorporatie', naam: 'Woningcorporatie' }),
  Object.freeze({ nr: 13, sleutel: 'vastgoedportefeuille', naam: 'Vastgoedportefeuille' }),
  Object.freeze({ nr: 14, sleutel: 'collectief_energieproject', naam: 'Collectief energieproject' }),
  Object.freeze({ nr: 15, sleutel: 'netcongestieanalyse', naam: 'Individuele netcongestieanalyse' }),
]);

/* ============================================================================
   §32 · WELKE KERNCIJFERS ADMINISTRATIEF ZIJN — DE SLOTREGEL, MEETBAAR
   ----------------------------------------------------------------------------
   §32 eindigt met: "Geen administratieve metadata als primaire commerciële
   inzichten." Dat was een regel zonder meting, en zij was gebroken.

   GEMETEN op 5 december 2026, het kerncijferblok van de eerste inhoudspagina
   van de twaalf commerciële voorbeelden:

     01 gebiedsrapportage Arnhem        Netbeheerder=Liander                 1 cijfer
     02 bedrijventerrein Arnhem         Netbeheerder=Liander                 1 cijfer
     04 portefeuille Rotterdam          Netbeheerder=Stedin                  1 cijfer
     08 appartement Nijmegen            Netbeheerder=Liander, Bouwjaar=2022  2 cijfers
     10 appartement Hilversum           Netbeheerder=Liander, Bouwjaar=1909  2 cijfers
     05-07, 09, 11-13                   dak, vermogen, opbrengst, netbeheerder

   VIJF VAN DE TWAALF openden dus met uitsluitend administratieve gegevens,
   terwijl de feiten er wél waren: de gebiedsrapportage van Arnhem telt
   93.277 panden en zet dat getal op blad 3, de portefeuille van Rotterdam
   121 panden met 245.741 m² dak en zet dat op blad 3.

   WAAROM DEZE TWEE EN NIET MEER. Een kerncijfer is administratief wanneer het
   zegt WIE of WANNEER iets is geregistreerd, en niet WAT er hier te halen
   valt. `module-samenvatting.mjs` schreef dat onderscheid zelf al op — "De
   naam van de netbeheerder is een WIE, de transportcapaciteit een KAN" — en
   een bouwjaar uit de Basisregistratie is een registratiefeit. Dakoppervlak,
   vermogen, opbrengst, transportcapaciteit en een gebiedstelling zijn alle
   vijf een WAT.

   DEZE LIJST IS GEEN VERBOD. Een netbeheerdersnaam hoort op blad 1; hij is
   alleen geen PRIMAIR commercieel inzicht. De poort in
   test/samenvatting-kerncijfers.test.mjs eist daarom dat elk GEREED rapport
   minstens één NIET-administratief kerncijfer draagt — niet dat deze twee
   verdwijnen.
   ========================================================================== */
export const ADMINISTRATIEVE_KERNCIJFERS = Object.freeze(['Netbeheerder', 'Bouwjaar']);

/**
 * Is dit kerncijfer administratieve metadata in de zin van §32?
 *
 * @param {{label?: string}} kpi
 * @returns {boolean}
 */
export function isAdministratiefKerncijfer(kpi) {
  const label = typeof kpi?.label === 'string' ? kpi.label.trim() : '';
  if (!label) return false;
  return ADMINISTRATIEVE_KERNCIJFERS.includes(label);
}

/* ============================================================================
   DE VIERDE UITKOMST — "DE WINST HOORT UIT DE BLADVULLER TE KOMEN" WAS EEN
   BEWERING, EN ZIJ IS OP 5 DECEMBER 2026 GEMETEN EN WEERLEGD
   ----------------------------------------------------------------------------
   `VERSNIPPERING` zegt letterlijk: "de winst hoort uit de bladvuller te komen
   en niet uit het document." Dat is een opdracht aan de renderer, en zij rustte
   op `minimum = ceil(inhoudMm / 258)` — 258 mm is het TEKSTVLAK van een A4.

   DE VULLER KAN DIE 258 NIET HALEN, en dat is geen slordigheid. Hij vult tot
   `BLADHOOGTE_MM - 18` = 239 mm, en de toelichting bij `BUDGET_MM` in
   render.mjs legt vast dat die 18 mm zelf een meting is: met 12 mm liep de
   technische bijlage van vier van de veertien voorbeelden één pagina over. Een
   oordeel dat de vuller aanspreekt op een capaciteit die hij per constructie
   niet heeft, stuurt de volgende ronde een doodlopende weg in.

   GEMETEN, met `bladplanVoor()` over de 19 voorbeelden met een momentopname:

     snipperdrempel 70 mm   195 inhoudsbladen   6.866 mm wit
     snipperdrempel  0 mm   196 inhoudsbladen   5.375 mm wit

   Het wit zakte met 1.491 mm en er kwam een blad BIJ: elk vervolgdeel krijgt
   zijn eigen modulekop en elke gesplitste tabel zijn eigen koprij, en die prijs
   is even groot als de winst. De verspilling van de vuller is dus niet het wit
   maar wit PLUS splitsprijs, en die is invariant onder de drempel.

   `BOVEN_VULBUDGET` is daarom geen vijfde naam voor hetzelfde. Hij zegt: de
   inhoud past FYSIEK in de band, en niet in het budget waarmee deze vuller
   rekent. Dan is er geen bladvullerwinst te halen en geldt de tweede regel van
   §30 — methodologie en detailtabellen naar de technische bijlage — en niet de
   eerste. `teVerplaatsenMm` staat erbij, zodat het een getal is en geen
   richting.

   HIJ MAAKT DE POORT NIET MILDER. `binnenBladgrens()` is niet aangeraakt en
   geen enkel document komt hierdoor binnen de band; er verandert uitsluitend
   WIE er wordt aangesproken. Zonder `vullerBudgetMm` is de uitkomst precies
   zoals zij was — zie de drietallige terugval in `bandhaalbaarheid()`.
   ========================================================================== */
/* ============================================================================
   DE ONDERKANT VAN DE BAND ONTBRAK, EN DAARDOOR MELDDE DIT OORDEEL "BINNEN"
   OVER EEN DOCUMENT DAT ERBUITEN VIEL
   ----------------------------------------------------------------------------
   GEMETEN op 7 december 2026, met de functies zelf en niet met een nabouw:

     bandhaalbaarheid('bedrijfspand', { inhoudMm: 900, budgetMm: 258,
                                        bladen: 4, vullerBudgetMm: 247 })
       → oordeel  BINNEN
       → waarom   "900 mm inhoud past in 4 bladen, binnen de 6–9 van §30"

   Vier is niet binnen zes tot negen. `bandhaalbaarheid()` toetste uitsluitend
   `bladen > grens.max` en viel voor al het andere door naar BINNEN; de
   ondergrens die §30 in dezelfde regel noemt, kwam er niet in voor.

   WAAROM DAT MEER KOST DAN EEN GEMISTE MELDING. `binnenBladgrens()` heeft de
   onderkant wél — hij antwoordt hier ONDER_STREEF met "een rapport dat te kort
   is, mist waarschijnlijk een module die leeg is gebleven". Die twee
   uitkomsten komen in `bladgrensBevinding()` in ÉÉN zin terecht, en die zin
   sprak zichzelf tegen (gemeten, woordelijk):

     "3 inhoudsbladen, en §30 streeft naar minstens 6. Een rapport dat te kort
      is, mist waarschijnlijk een module die leeg is gebleven (type
      'bedrijfspand', 4 pagina's) — BINNEN: 900 mm inhoud past in 4 bladen,
      binnen de 6–9 van §30"

   De tweede helft is de helft die de OORZAAK noemt en dus zegt wat er te doen
   is, en zij zei: niets. Hetzelfde geldt machineleesbaar — `oordeel` stond op
   BINNEN en `keurAlles()` telde dat document in de regel `oorzaken` mee als
   BINNEN, naast een `standen`-regel die ONDER_STREEF zei.

   HIJ MAAKT DE POORT STRENGER EN NOOIT MILDER. Er komt een oordeel BIJ en er
   verdwijnt er geen: een document dat vóór deze regel BINNEN heette en
   werkelijk tussen `min` en `max` staat, heet dat nog steeds. Gemeten over de
   voorbeeldenset van deze ronde verandert geen enkel oordeel (17 getoetste
   documenten, 12 BINNEN, 3 VERSNIPPERING, 2 TE_VEEL_INHOUD — vóór en na
   gelijk), want geen van die documenten valt onder zijn ondergrens. Wat de
   regel dicht is een GAT en geen uitslag.

   `haalbaar` BLIJFT `true`. Dat veld zegt of de inhoud binnen de band PAST, en
   900 mm past; te kort zijn is geen onhaalbaarheid. En `teVerplaatsenMm` is 0:
   er hoeft niets naar de bijlage — er MIST inhoud. Dat onderscheid draagt dit
   oordeel: `TE_VEEL_INHOUD` stuurt de redactie naar de technische bijlage, en
   een te kort document naar de module die op LEEG is uitgekomen. Dezelfde
   melding voor allebei zou de ene helft van de gevallen de verkeerde kant op
   sturen.
   ========================================================================== */
/** De vijf uitkomsten van `bandhaalbaarheid()`, plus de niet-meting. */
export const BANDOORDEEL = witteLijst({
  VERSNIPPERING: 'VERSNIPPERING',   // de inhoud past; het wit niet
  BOVEN_VULBUDGET: 'BOVEN_VULBUDGET', // fysiek haalbaar, niet met dit bladbudget
  TE_VEEL_INHOUD: 'TE_VEEL_INHOUD', // ook bij volle bezetting past het niet
  TE_WEINIG_INHOUD: 'TE_WEINIG_INHOUD', // onder de ondergrens van §30
  BINNEN: 'BINNEN',                 // het document staat al in de band
  NIET_GEMETEN: 'NIET_GEMETEN',     // er is geen inhoudshoogte meegegeven
});

/**
 * Past de inhoud van dit document binnen zijn band van §30 wanneer de
 * bladvuller geen millimeter wit zou laten?
 *
 * @param {string} type        sleutel uit VASTGOEDTYPEN
 * @param {object} opties
 * @param {number|null} opties.inhoudMm   gerenderde inhoudshoogte in mm,
 *        inclusief het voorschot van blad 1. `null` = NIET GEMETEN.
 * @param {number} opties.budgetMm        bruikbare hoogte per blad
 * @param {number|null} opties.bladen     werkelijk aantal INHOUDSbladen
 * @param {number|null} opties.vullerBudgetMm  hoogte per blad waarmee de
 *        BLADVULLER rekent (`BLADVULLER_BUDGET_MM` uit render.mjs). `null` is
 *        NIET GEMETEN: dan blijft de uitkomst precies zoals zij zonder deze
 *        parameter was, en wordt er geen onhaalbaarheid beweerd die niemand
 *        heeft gemeten.
 * @returns {{oordeel: string, haalbaar: boolean|null, minimum: number|null,
 *            minimumVuller: number|null, inhoud: number|null,
 *            grens: {min: number, max: number}|null,
 *            versnippering: number|null, teVerplaatsenMm: number|null,
 *            verspildMm: number|null, verspildToegestaanMm: number|null,
 *            blokkerend: boolean, waarom: string}}
 */
export function bandhaalbaarheid(
  type, { inhoudMm = null, budgetMm = 0, bladen = null, vullerBudgetMm = null } = {},
) {
  const grens = BLADGRENZEN[bladsoortVan(type)] || null;
  const geen = (oordeel, waarom, extra = {}) => ({
    oordeel, haalbaar: null, minimum: null, minimumVuller: null, inhoud: null, grens,
    versnippering: null, teVerplaatsenMm: null, verspildMm: null, verspildToegestaanMm: null,
    blokkerend: false, waarom, ...extra,
  });

  if (!grens) {
    return geen(
      BANDOORDEEL.NIET_GEMETEN,
      `§30 geeft '${type}' geen bereik, dus er is geen band waarvan de haalbaarheid te bepalen is`,
    );
  }
  /* STRIKT OP HET TYPE EN NIET OP WAARHEIDSWAARDE: `inhoudMm: 0` en
     `budgetMm: 0` zijn waarheidsonwaar en zouden als "ontbreekt" lezen, en
     `NaN` glipt door elke vergelijking. Een document van nul millimeter en een
     blad van nul millimeter bestaan niet. */
  const goedGetal = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0;
  if (!goedGetal(inhoudMm) || !goedGetal(budgetMm)) {
    return geen(
      BANDOORDEEL.NIET_GEMETEN,
      'er is geen gemeten inhoudshoogte of geen bladbudget meegegeven; of de band haalbaar is, '
      + 'is daarmee NIET GEMETEN. Dit is geen uitspraak dat zij onhaalbaar is',
    );
  }

  const minimum = Math.ceil(inhoudMm / budgetMm);
  const haalbaar = minimum <= grens.max;
  const versnippering = Number.isInteger(bladen) && bladen > 0 ? bladen - minimum : null;
  /* STRIKT OP HET TYPE, om dezelfde reden als `inhoudMm` hierboven: `0` is
     waarheidsonwaar en `NaN` glipt door elke vergelijking. Een bladbudget van
     nul bestaat niet, en een vuller die er geen heeft is NIET GEMETEN. */
  const minimumVuller = goedGetal(vullerBudgetMm)
    ? Math.ceil(inhoudMm / vullerBudgetMm) : null;

  /* ==========================================================================
     DE VERSPILLING IN MILLIMETER, EN WAT DE BAND ERVAN TOESTAAT
     --------------------------------------------------------------------------
     `VERSNIPPERING` zei: "de winst hoort uit de bladvuller te komen." Dat is
     een opdracht en geen meting, en zonder getal is zij niet te beoordelen.
     Deze twee getallen maken er een meting van: hoeveel millimeter deze
     bladindeling onbenut laat, en hoeveel de band ervan toestaat.

     ONBENUT IS NIET HETZELFDE ALS WIT. Elk vervolgdeel van een gesplitste
     module krijgt een eigen modulekop en elke gesplitste tabel een eigen
     koprij; die prijs staat niet als wit op het blad en kost evengoed ruimte.
     `bladen × vullerBudgetMm − inhoudMm` telt beide, want het is het verschil
     tussen wat er aan bladen staat en wat de inhoud nodig had.

     Zij zijn `null` zodra het bladaantal of het vullerbudget ontbreekt. Een
     verspilling van nul melden op een document dat niet is gemeten, zou als
     "perfect gevuld" lezen.
     ====================================================================== */
  const verspildMm = minimumVuller != null && Number.isInteger(bladen) && bladen > 0
    ? Math.round(bladen * vullerBudgetMm - inhoudMm) : null;
  const verspildToegestaanMm = minimumVuller != null
    ? Math.round(grens.max * vullerBudgetMm - inhoudMm) : null;

  if (!haalbaar) {
    /* HOEVEEL ER MOET VERHUIZEN, en dat getal is de hele opdracht van §30's
       eigen tweede regel. Het is wat er boven de band uitkomt, niet wat er
       boven het huidige document uitkomt: het wit is een andere post. */
    const teVerplaatsenMm = Math.ceil(inhoudMm - grens.max * budgetMm);
    return {
      oordeel: BANDOORDEEL.TE_VEEL_INHOUD, haalbaar: false, minimum, minimumVuller,
      inhoud: inhoudMm, grens,
      versnippering, teVerplaatsenMm, verspildMm, verspildToegestaanMm, blokkerend: false,
      waarom: `${Math.round(inhoudMm)} mm inhoud vult bij volle bezetting ${minimum} bladen, en §30 `
        + `staat hoogstens ${grens.max} toe. Er is dus ${teVerplaatsenMm} mm die naar de technische `
        + 'bijlage hoort — §30 vraagt verplaatsen van methodologie en detailtabellen, en verbiedt '
        + 'in dezelfde paragraaf om er informatie voor weg te halen',
    };
  }
  if (Number.isInteger(bladen) && bladen > 0 && bladen > grens.max) {
    /* FYSIEK HAALBAAR, MAAR NIET MET DIT BLADBUDGET. Zie de toelichting bij
       `BANDOORDEEL.BOVEN_VULBUDGET`. Is `minimumVuller` niet gemeten, dan valt
       deze tak weg en blijft het oordeel VERSNIPPERING — er wordt geen
       onhaalbaarheid beweerd op een getal dat ontbreekt. */
    if (minimumVuller != null && minimumVuller > grens.max) {
      const teVerplaatsenMm = Math.ceil(inhoudMm - grens.max * vullerBudgetMm);
      return {
        oordeel: BANDOORDEEL.BOVEN_VULBUDGET, haalbaar: true, minimum, minimumVuller,
        inhoud: inhoudMm, grens, versnippering, teVerplaatsenMm,
        verspildMm, verspildToegestaanMm, blokkerend: false,
        waarom: `${Math.round(inhoudMm)} mm inhoud past fysiek in ${minimum} bladen en §30 staat `
          + `${grens.max} toe, maar de bladvuller rekent met ${Math.round(vullerBudgetMm)} mm per `
          + `blad en heeft er dan ${minimumVuller} nodig. Er is hier dus GEEN bladvullerwinst te `
          + `halen: ${teVerplaatsenMm} mm hoort naar de technische bijlage — §30 vraagt verplaatsen `
          + 'van methodologie en detailtabellen, en verbiedt in dezelfde paragraaf om er informatie '
          + 'voor weg te halen',
      };
    }
    return {
      oordeel: BANDOORDEEL.VERSNIPPERING, haalbaar: true, minimum, minimumVuller,
      inhoud: inhoudMm, grens,
      versnippering, teVerplaatsenMm: 0, verspildMm, verspildToegestaanMm, blokkerend: false,
      waarom: `${Math.round(inhoudMm)} mm inhoud past in ${minimum} bladen en §30 staat `
        + `${grens.max} toe, maar dit document rendert ${bladen}. Die ${versnippering} `
        + `blad${versnippering === 1 ? '' : 'en'} zijn wit en geen inhoud`
        + (verspildMm != null
          ? `: deze bladindeling laat ${verspildMm} mm onbenut en de band staat er `
            + `${verspildToegestaanMm} mm van toe, dus er is ${verspildMm - verspildToegestaanMm} mm `
            + 'bladvullerwinst nodig'
          : '; hoeveel millimeter de indeling onbenut laat is NIET GEMETEN, want het budget van de '
            + 'bladvuller is niet meegegeven'),
    };
  }
  /* DE ONDERKANT VAN DE BAND — zie de toelichting bij `BANDOORDEEL`. Deze tak
     staat NA de twee bovenkanttakken en VÓÓR de terugval op BINNEN, want dat
     is precies de plek waar hij ontbrak: wat niet boven `max` viel, heette
     BINNEN, ook onder `min`.

     STRIKT OP `Number.isInteger(bladen) && bladen > 0`, net als de takken
     erboven: zonder gemeten bladaantal is de ONDERgrens niet te toetsen, en
     dan blijft het oordeel BINNEN zoals het was. Een `bladen: null` als
     "te kort" lezen zou een gebrek melden dat niemand heeft gemeten. */
  if (Number.isInteger(bladen) && bladen > 0 && bladen < grens.min) {
    return {
      oordeel: BANDOORDEEL.TE_WEINIG_INHOUD, haalbaar: true, minimum, minimumVuller,
      inhoud: inhoudMm, grens,
      versnippering, teVerplaatsenMm: 0, verspildMm, verspildToegestaanMm, blokkerend: false,
      waarom: `${Math.round(inhoudMm)} mm inhoud vult ${bladen} blad${bladen === 1 ? '' : 'en'}, `
        + `en §30 streeft naar minstens ${grens.min}. Er hoeft hier niets naar de technische `
        + 'bijlage: er MIST inhoud. Een rapportage die onder haar ondergrens blijft, draagt '
        + 'doorgaans een module die op LEEG is uitgekomen — die reden staat per module in de '
        + 'verantwoording, en dáár hoort deze melding te worden opgelost en niet in de bladvuller',
    };
  }
  return {
    oordeel: BANDOORDEEL.BINNEN, haalbaar: true, minimum, minimumVuller, inhoud: inhoudMm, grens,
    versnippering, teVerplaatsenMm: 0, verspildMm, verspildToegestaanMm, blokkerend: false,
    waarom: `${Math.round(inhoudMm)} mm inhoud past in ${minimum} bladen, binnen de `
      + `${grens.min}–${grens.max} van §30`,
  };
}

/* ============================================================================
   "DYNAMISCH" ALS REGEL, EN NIET ALS AFWEZIGHEID VAN EEN REGEL
   ----------------------------------------------------------------------------
   §30 zegt over een portefeuillerapportage één woord: "dynamisch". Dat woord
   geeft geen band, dus er valt geen bladaantal te toetsen — en zolang dat het
   hele antwoord was, bestond de eis in de code uitsluitend als het ONTBREKEN
   van een eis. Dat is wat het gatenregister erover schreef, en dat was juist.

   WAT HET WOORD WÉL UITSLUIT, en dat is zonder één verzonnen getal te meten:
   een portefeuillerapportage die voor één object even lang is als voor
   veertig, is niet dynamisch. De regel vergelijkt daarom METINGEN bij
   verschillende omvangen in plaats van één meting met een band.

   ZIJ MELDT EN BLOKKEERT NIET, net als `binnenBladgrens()`. §30 verbiedt in
   dezelfde paragraaf om voor een paginagetal informatie weg te halen; een
   poort die hierop zou blokkeren, nodigt uit tot het omgekeerde — informatie
   TOEVOEGEN om een regel te halen.
   ========================================================================== */
/**
 * Beweegt de lengte van dit rapporttype mee met de omvang van zijn onderwerp?
 *
 * @param {{omvang: number, bladen: number}[]} metingen
 *   `omvang` is het aantal objecten in de portefeuille, `bladen` het gemeten
 *   aantal inhoudsbladen bij die omvang.
 * @returns {{ok: boolean, gemeten: boolean, blokkerend: boolean,
 *            omvangen: number[], bladen: number[], waarom: string}}
 */
export function dynamischeBladregel(metingen) {
  /* STRIKT OP HET TYPE EN NIET OP WAARHEIDSWAARDE. `omvang: 0` en `bladen: 0`
     zijn waarheidsonwaar en zouden als "ontbreekt" lezen; `NaN` glipt door
     elke vergelijking heen. Een portefeuille van nul objecten en een rapport
     van nul bladen bestaan niet — dat is een meting die niet is gelukt, en
     die mag de uitkomst niet bepalen. */
  const goed = (Array.isArray(metingen) ? metingen : []).filter((m) => Number.isInteger(m?.omvang)
    && m.omvang > 0 && Number.isInteger(m?.bladen) && m.bladen > 0);
  const omvangen = [...new Set(goed.map((m) => m.omvang))].sort((a, b) => a - b);
  const bladen = [...new Set(goed.map((m) => m.bladen))].sort((a, b) => a - b);

  if (omvangen.length < 2) {
    return {
      ok: true, gemeten: false, blokkerend: false, omvangen, bladen,
      waarom: 'er zijn geen metingen bij twee verschillende omvangen, dus of de lengte meebeweegt '
        + 'is NIET GEMETEN. Dit is geen uitspraak dat zij meebeweegt',
    };
  }
  if (bladen.length < 2) {
    return {
      ok: false, gemeten: true, blokkerend: false, omvangen, bladen,
      waarom: `bij ${omvangen.length} verschillende omvangen (${omvangen.join(', ')}) rendert dit `
        + `rapport ${bladen[0]} inhoudsbladen. §30 vraagt een portefeuillerapportage die `
        + '"dynamisch" is; een lengte die niet met de omvang meebeweegt, is dat niet',
    };
  }
  return {
    ok: true, gemeten: true, blokkerend: false, omvangen, bladen,
    waarom: `de lengte beweegt mee: bij omvang ${omvangen.join(', ')} rendert dit rapport `
      + `${bladen.join(', ')} inhoudsbladen`,
  };
}

export const VASTGOEDTYPEN = witteLijst({
  gebied: { label: 'Gebiedsrapportage', entiteit: 'gebied', collectief: true },
  bedrijventerrein: { label: 'Bedrijventerrein', entiteit: 'gebied', collectief: true },
  bedrijfspand: { label: 'Bedrijfspand', entiteit: 'pand', collectief: false },
  kantoorpand: { label: 'Kantoorpand', entiteit: 'pand', collectief: false },
  industrie: { label: 'Industrieel pand', entiteit: 'pand', collectief: false },
  logistiek: { label: 'Logistiek centrum', entiteit: 'pand', collectief: false },
  supermarkt: { label: 'Supermarkt', entiteit: 'pand', collectief: false },
  winkelcentrum: { label: 'Winkelcentrum', entiteit: 'pand', collectief: true },
  appartement: { label: 'Individueel appartement', entiteit: 'verblijfsobject', collectief: false },
  complex: { label: 'Appartementencomplex', entiteit: 'pand', collectief: true },
  vve: { label: 'Vereniging van eigenaars', entiteit: 'pand', collectief: true },
  corporatiebezit: { label: 'Corporatiebezit', entiteit: 'portefeuille', collectief: true },
  /* ==========================================================================
     `in_aanvraagreis: false` — EN DAT IS GEMETEN, GEEN KEUZE
     --------------------------------------------------------------------------
     De keuzelijsten in aanvraag/aanvraag.js dragen twaalf typen: tien pand- en
     twee gebiedstypen. `portefeuille` staat in geen van beide. Gemeten
     verschil tussen de twee woordenboeken: precies dit ene type.

     GEVOLG DAT EEN BROWSERREIS VOND. /toepassingen/meerdere-locaties gaf
     `type=portefeuille` mee. `geldigeWaarde()` in de reis kent dat type niet,
     dus het voorstel verdween stil en het formulier hield het uit het ADRES
     gemeten `bedrijfspand`. De pagina stelde een portefeuillescan voor en de
     reis leverde een pandrapportage — op beide viewports.

     EN DAT IS CONSISTENT met de rest: de vlag `portefeuillescan` staat op
     `aan: false` omdat G3_REIS faalt — de reis verzamelt `portefeuille_csv` en
     `portefeuille_naam` niet. Een reis die de GEGEVENS niet kan verzamelen,
     hoort het TYPE ook niet voorgesteld te krijgen.

     Dit veld is dus geen beleid maar een feit over de aanvraagreis.
     `scripts/seo/test/conversie.test.mjs` kruist de verklaring tegen
     aanvraag.js, zodat zij niet kan gaan afwijken wanneer die reis verandert.

     EN DE REDENERING HIERBOVEN GELDT NIET VOOR ÉÉN TYPE DAT ER WÉL STAAT.
     `corporatiebezit` draagt `entiteit: 'portefeuille'` en daarmee DEZELFDE
     objectlijsteis.

     ══════════ DRIE METINGEN HIERONDER WAREN VERLOPEN, 6 DECEMBER 2026 ═══════
     De tekst zei: *"`TYPEN_PAND` draagt tien typen, `TYPEN_GEBIED` twee, en
     `corporatiebezit` is daar het tiende van de eerste lijst"*, en: *"de reis
     verzamelt `portefeuille_csv` evenmin voor hem. Elke publieke aanvraag van
     dat type loopt op `verzamelFeiten()` stap 1c-bis vast."* Alle drie zijn
     nagemeten in `aanvraag/aanvraag.js` en alle drie zijn veranderd:

       TYPEN_PAND     draagt NEGEN typen, niet tien;
       TYPEN_GEBIED   draagt DRIE typen — en `corporatiebezit` is daar het
                      derde. Het type is VERHUISD, en terecht: een portefeuille
                      vraagt een gemeente en geen straatadres, want bij entiteit
                      `portefeuille` draaien de gebouwmodules niet en volgt er
                      dus geen verblijfsobject uit een adres;
       portefeuille_csv EN portefeuille_naam worden WEL verzameld.

     De resterende stap die deze toelichting aankondigde — *"een reis die dat
     veld verzamelt"* — is dus gezet. `api/test/portefeuille-aanvraag.test.mjs`
     meet haar met 23 toetsen, waaronder een echte aanvraag MET lijst die een
     document oplevert en een aanvraag ZONDER lijst die de vastgelegde vraag
     plus een ondertekende aanleverroute geeft.

     EN TOCH BLIJFT `in_aanvraagreis: false` STAAN, want dit veld gaat over het
     type `portefeuille` en niet over `corporatiebezit`. Gemeten: `portefeuille`
     staat in GEEN van beide keuzelijsten. Dat is nog steeds een feit over de
     aanvraagreis en geen beleid — alleen is het nu het enige dat er nog van
     over is. Wie dit veld op `true` zet zonder het type aan een keuzelijst toe
     te voegen, maakt er wel beleid van.

     DE EIS WORDT HIER NIET WEGGEHAALD. Zonder objectlijst zou dat document over
     de gemeente gaan en niet over het bezit van een corporatie, en dat is geen
     rapportage maar een verwisseling. De uitgang zegt machineleesbaar dat hij
     een VRAAG is: `BLOKKADESOORT.OBJECTLIJST_ONTBREEKT` met het gevraagde veld
     in `blokkade.vraagt` (engine.mjs). */
  portefeuille: {
    label: 'Vastgoedportefeuille', entiteit: 'portefeuille', collectief: true,
    in_aanvraagreis: false,
  },
});

/* ============================================================================
   DE RAPPORTAGEVOLGORDE — EEN CONTRACT DAT NIEMAND LAS
   ----------------------------------------------------------------------------
   `MODULEVOLGORDE` had repobreed NUL consumenten en week af van de lijst die
   het rapport werkelijk opbouwt. Gemeten op 3 december 2026, met `MODULES` uit
   modules.mjs ernaast:

     stond hier, bestaat niet als module   voorpagina, potentieel, oplossingen,
                                           financieel, collectief, roadmap,
                                           verantwoording            (7)
     bestaat als module, stond hier niet   gebouwkenmerken, dak, portefeuille,
                                           gebied, praktijkcases      (5)

   Zeven van de zestien namen hier waren dus geen module, en vijf van de
   veertien modules stonden er niet in. Een volgordecontract dat de helft van
   de modules niet kent en door niemand wordt gelezen, is geen contract maar
   een oude aantekening — en het is precies de soort tekst die een lezer later
   als waarheid aanhaalt.

   DE KOP NOEMDE OOK HET VERKEERDE ARTIKEL. Hier stond "De zestien modules uit
   §6". §6 van de opdracht is "Volledige gap-analyse" en gaat over niets van
   dit; de modulelijst zelf staat in modules.mjs, met per module de afweging
   kern of bijlage erbij.

   WAT ER NU GEBEURT. Deze lijst is de AUTORITEIT voor de volgorde geworden:
   `modules.mjs` ordent zijn eigen lijst erop en WERPT bij een modulesleutel die
   hier niet staat. Daarmee kan de afwijking die hierboven is gemeten niet
   terugkomen — niet omdat een toets het meldt, maar omdat de motor dan niet
   laadt. De vier bijlagesleutels van de renderer (`<sleutel>-bijlage`) en de
   colofonsecties lopen hier met opzet niet langs: dat zijn secties van de
   renderer en geen modules.

   DE VOLGORDE ZELF IS ONVERANDERD overgenomen uit `MODULES`, zodat dit
   contract de bestaande rapportage vastlegt in plaats van haar te verbouwen.
   ========================================================================== */
export const MODULEVOLGORDE = [
  'samenvatting', 'locatieprofiel', 'gebouwkenmerken', 'dak', 'portefeuille',
  /* `labelverdeling` DIRECT NA `portefeuille`, en dat is de leesvolgorde die §8
     uitdrukkelijk toestaat aan te passen. Zij leest dezelfde objectlijst en
     beantwoordt de volgende vraag: de portefeuillemodule zegt WAT er is, deze
     zegt waar het op de labelladder staat. Ertussen een andere module zetten
     maakt van twee helften van hetzelfde gesprek twee losse bladen. */
  'labelverdeling',
  'gebied',
  /* `terrein` DIRECT NA `gebied`, EN DAT IS GEEN SMAAK.
     De gebiedsmodule zegt wat er over de GEMEENTE bekend is; deze zegt wat er
     over DIT TERREIN bekend is, en eindigt met wat er op terreinniveau juist
     NIET te zeggen valt. Die twee horen naast elkaar te staan: wie de
     terreincijfers leest, moet de gemeentelijke context er direct boven
     hebben, want een deel van wat de bezoeker wil weten (netbeheerder,
     congestie) bestaat alleen op dat grovere niveau.

     ZIJ DRAAIT ALLEEN BIJ HET VASTGOEDTYPE `bedrijventerrein`, via de nieuwe
     filter `alleenBij` in engine.mjs. Zonder die filter kregen `gebied` en
     `bedrijventerrein` exact dezelfde elf modules — gemeten op 8 december
     2026 — en was de vlag `bedrijventerreinrapportage` terecht uit. */
  'terrein',
  'kansen', 'subsidies', 'infrastructuur', 'wetgeving',
  'initiatieven', 'netbeheerder', 'praktijkcases', 'vervolgstappen',
];

/**
 * Ordent een modulelijst op `MODULEVOLGORDE` en werpt bij een onbekende
 * sleutel.
 *
 * DIT IS DE CONSUMENT DIE ONTBRAK. Zonder hem was `MODULEVOLGORDE` een
 * constante die niemand las, en kon zij ongemerkt uit elkaar lopen met de
 * lijst die het rapport werkelijk opbouwt — wat ook is gebeurd, op twaalf van
 * de eenentwintig namen.
 *
 * WERPT, en filtert niet stil. Een onbekende modulesleutel wegfilteren zou een
 * module uit het rapport laten verdwijnen zonder dat er iets rood werd; dat is
 * dezelfde stille `.filter(Boolean)` die het bronnenveld van de
 * infrastructuurmodule twaalf rapportages lang leeg hield.
 *
 * @param {{sleutel: string}[]} lijst
 * @returns {{sleutel: string}[]} dezelfde objecten, in de volgorde van het contract
 */
export function ordenNaarVolgorde(lijst) {
  const rangen = new Map(MODULEVOLGORDE.map((s, i) => [s, i]));
  const onbekend = (lijst || []).filter((m) => !rangen.has(m?.sleutel));
  if (onbekend.length) {
    throw new Error(
      `MODULEVOLGORDE kent ${onbekend.map((m) => `'${m?.sleutel}'`).join(', ')} niet. `
      + 'Zet een nieuwe module in MODULEVOLGORDE in contracten.mjs op de plaats waar zij in het '
      + 'rapport hoort te staan; de volgorde van het rapport komt daaruit en niet uit de '
      + 'declaratievolgorde van modules.mjs.',
    );
  }
  return [...lijst].sort((a, b) => rangen.get(a.sleutel) - rangen.get(b.sleutel));
}

export const MODULESTATUS = {
  GEREED: 'GEREED',
  LEEG: 'LEEG',
  GEWEIGERD: 'GEWEIGERD',
  NIET_RELEVANT: 'NIET_RELEVANT',  // bewust weggelaten voor dit type of deze rol
};

/**
 * De vorm die ELKE module teruggeeft.
 *
 * @typedef {object} Module
 * @property {string} naam          kop in het rapport
 * @property {string} sleutel       uit MODULEVOLGORDE
 * @property {string} status        uit MODULESTATUS
 * @property {Blok[]} blokken       de inhoud
 * @property {string[]} bronnen     bronnamen die een WAARDE hebben geleverd
 * @property {string} [waarom]      verplicht bij LEEG, GEWEIGERD en NIET_RELEVANT
 * @property {object} [kpi]         optioneel: een getal voor de samenvatting
 */

/**
 * De blokvormen die de renderer kent. Een module die een nieuwe vorm nodig
 * heeft, voegt hem HIER toe — niet in zijn eigen renderer.
 *
 * @typedef {object} Blok
 * @property {string} soort   kenmerken | voorbehoud | rekenstap | tabel | cases |
 *                            stappen | credit | credits | kpi | grafiek |
 *                            matrix | roadmap | samenvatting | oplossing | kaart
 */
export const BLOKSOORTEN = [
  'kenmerken', 'voorbehoud', 'rekenstap', 'tabel', 'cases', 'stappen',
  'credit', 'credits', 'kpi', 'grafiek', 'matrix', 'roadmap', 'samenvatting',
  'oplossing', 'kaart', 'citaat',
];

/* ------------------------------------------------------------- OPLOSSINGEN
   De twaalf uit §7. `sleutel` koppelt aan het projectregister (`families`) en
   aan de inhoudspagina's in data/inhoud/oplossing. */
export const OPLOSSINGEN = [
  { sleutel: 'zon', naam: 'Zonnepanelen', familie: 'zonnepanelen-bedrijven' },
  { sleutel: 'batterij', naam: 'Batterijopslag', familie: 'zakelijke-batterij' },
  { sleutel: 'laden', naam: 'Laadinfrastructuur', familie: 'laadplein' },
  { sleutel: 'ems', naam: 'Energiemanagement (Vibe.Control)', familie: 'ems' },
  { sleutel: 'carport', naam: 'Solar carports', familie: 'zonnepanelen-bedrijven' },
  { sleutel: 'klimaat', naam: 'Klimaatinstallaties', familie: null },
  { sleutel: 'warmtepomp', naam: 'Warmtepompen', familie: null },
  { sleutel: 'noodstroom', naam: 'Noodstroom', familie: null },
  { sleutel: 'peakshaving', naam: 'Peak shaving', familie: 'zakelijke-batterij' },
  { sleutel: 'flexibiliteit', naam: 'Flexibiliteit en energiehandel', familie: null },
  { sleutel: 'aansluiting', naam: 'Optimalisatie van de bestaande aansluiting', familie: 'netcongestie' },
  { sleutel: 'collectief', naam: 'Collectieve energiesystemen', familie: null },
];

/* ------------------------------------------------------- FINANCIEEL CONTRACT
   §18 en §19. Een financiële uitkomst draagt ALTIJD zijn prijsbron en zijn
   goedkeuringsstatus. Zonder goedgekeurde prijs is `toonbaar` false en toont
   het rapport niets — geen nul, geen schatting, geen bandbreedte. */
export const PRIJSSTATUS = {
  GOEDGEKEURD: 'GOEDGEKEURD',     // mag in een klantrapport
  CONCEPT: 'CONCEPT',             // intern, nog niet vrijgegeven
  VERLOPEN: 'VERLOPEN',           // geldigheidsdatum voorbij
  ONTBREEKT: 'ONTBREEKT',         // er is geen prijs vastgelegd
  SYNTHETISCH: 'SYNTHETISCH',     // uitsluitend in geïsoleerde tests
};

export const PRIJSZICHTBAARHEID = {
  PUBLIEK: 'PUBLIEK',   // mag in een klantrapport en op een publieke pagina
  INTERN: 'INTERN',     // inkoop, marge, kostprijs — nooit naar buiten
};

/**
 * @typedef {object} FinancieleUitkomst
 * @property {boolean} toonbaar     false ⇒ het rapport toont de uitkomst NIET
 * @property {string} status        uit PRIJSSTATUS
 * @property {string} [waarom]      verplicht wanneer toonbaar false is
 * @property {number} [bedrag]      alleen aanwezig wanneer toonbaar
 * @property {number} [onder]       ondergrens van een bandbreedte
 * @property {number} [boven]       bovengrens
 * @property {string} prijsversie   welke prijsstaffel is gebruikt
 * @property {string} herkomst      uit HERKOMSTKLASSE
 */

/* ----------------------------------------------------- INTEGRATIESTATUSSEN
   §22. Eén lijst voor alle databronnen en externe diensten. */
export const INTEGRATIESTATUS = {
  NIET_GECONFIGUREERD: 'NIET_GECONFIGUREERD',
  WACHT_OP_SLEUTEL: 'WACHT_OP_SLEUTEL',
  WACHT_OP_LICENTIE: 'WACHT_OP_LICENTIE',
  GECONFIGUREERD: 'GECONFIGUREERD',
  ACTIEF: 'ACTIEF',
  VEROUDERD: 'VEROUDERD',
  TIJDELIJK_ONBEREIKBAAR: 'TIJDELIJK_ONBEREIKBAAR',
  FOUT: 'FOUT',
  UITGESCHAKELD: 'UITGESCHAKELD',
};

/* ------------------------------------------------------------ LEADSTATUSSEN
   §17. De acht fasen van een lead, in volgorde. */
export const LEADSTATUS = [
  'RAPPORTAGE_AANGEVRAAGD',
  'RAPPORTAGE_GEGENEREERD',
  'RAPPORTAGE_GELEVERD',
  'ADVIES_AANGEVRAAGD',
  'TECHNISCHE_VERDIEPING',
  'GEKWALIFICEERDE_LEAD',
  'OFFERTE',
  'GEWONNEN',
];

/* ------------------------------------------------------- AANVRAAGCONTRACT
   Wat de frontend naar de API stuurt. Elk veld is optioneel behalve het type:
   §13 zegt "vraag uitsluitend gegevens die noodzakelijk zijn". */
/**
 * @typedef {object} Aanvraag
 * @property {string} vastgoedtype   sleutel uit VASTGOEDTYPEN
 * @property {string} [rol]          sleutel uit ROLLEN
 * @property {string} [straat]
 * @property {string} [huisnummer]
 * @property {string} [toevoeging]
 * @property {string} [postcode]
 * @property {string} [plaats]
 * @property {string} [gemeente]
 * @property {string} [vbo_id]       een BEVESTIGDE keuze uit een AMBIGU-uitkomst
 * @property {string} [pand_id]
 * @property {boolean} [synthetisch] markeert een voorbeeldrapportage
 */

/** Alles wat de engine nodig heeft om te weten of een veld gezet mag worden. */
export const AANVRAAGVELDEN = [
  'vastgoedtype', 'rol', 'straat', 'huisnummer', 'toevoeging', 'postcode',
  'plaats', 'gemeente', 'vbo_id', 'pand_id', 'synthetisch', 'pv', 'doelstelling',
  /* WAAROVER EEN GEBIEDSRAPPORTAGE GAAT. Zonder deze twee kon zij uitsluitend
     over een hele gemeente gaan: `engine.mjs` zette soort en rubriek hard op
     'gemeente'. `gebiedsoort` is een sleutel uit `GEBIEDSSOORTEN` in
     engine.mjs en `gebiedscode` de code van dat gebied IN HET STELSEL VAN ZIJN
     EIGEN GRENSBRON — een wijkcode 'WK020216' of een buurtcode 'BU02021682'
     bij CBS Gebiedsindelingen, en een BAG-woonplaatscode '1500' bij
     `bag:woonplaats`. "De CBS-statcode" stond hier, en dat was één stelsel te
     weinig: een woonplaats heeft geen statcode. Geen van beide velden draagt
     een persoonsgegeven: het zijn openbare gebiedsindelingen. */
  'gebiedsoort', 'gebiedscode',
  /* De objectlijst bij een portefeuillerapportage, als TEKST. Nooit als pad —
     zie VERBODEN_AANVRAAGVELDEN hieronder. */
  'portefeuille_csv', 'portefeuille_naam',
  /* ══════════ WAAR DE AANVRAGER HET OVER HEEFT BIJ EEN BEDRIJVENTERREIN ═════
     DIT VELD BESTOND IN DE IMPLEMENTATIE EN NIET IN DIT CONTRACT, en dat is
     precies één waarheid te veel. Gemeten op 6 december 2026: `aanvraag/
     aanvraag.js` verzamelt `bedrijventerrein`, `api/rapport/aanvraag.js`
     neemt het over bij het vastgoedtype `bedrijventerrein`, `api/rapport/
     opslag.js` bewaart het als gebiedsaanduiding en `api/rapport/
     leadmapping.js` zet het in de lead MET een eigen signaal — vier schakels
     op een veld dat deze lijst niet kende. Daardoor viel poort G2_CONTRACT van
     de vlag `bedrijventerreinrapportage` (data/seo/vlaggen.json): haar
     datavereiste wees naar een veld dat het contract niet had.

     DE RICHTING IS MET OPZET DEZE KANT OP. De route is de gemeten werkelijkheid
     en de lijst liep achter; het veld hier weghalen zou vier werkende schakels
     slopen om een lijst gelijk te krijgen.

     HET REKENT NIETS OM, en dat scheelt het van `gebiedscode` hierboven.
     `bedrijventerrein` draagt `entiteit: 'gebied'`, dus gaat het document over
     de gemeente; dit veld noteert waar de aanvrager het over heeft zodat de
     opvolging dat weet. `scripts/rapport/engine.mjs` leest het niet.

     EN HET IS GEEN LOCATIE. Een terreinnaam staat niet in een
     basisregistratie; `heeftLocatie()` in de route blijft er dus buiten, zoals
     daar met zoveel woorden staat. */
  'bedrijventerrein',
  /* De OPTIONELE kwalificatie (paragraaf 10). Een object met uitsluitend
     booleans op sleutels uit `kwalificatie.mjs`; `schoonKwalificatie()`
     bewaakt dat. Hij is nooit verplicht — overslaan levert dezelfde
     rapportage als voorheen. */
  'kwalificatie',
  /* Waar de bezoeker vandaan kwam. Stuurt WELKE kwalificatievragen
     verschijnen en welke modules de nadruk krijgen; hij verandert geen enkel
     gemeten gegeven. */
  'intentie', 'herkomst_url', 'campagne',
];

/** Velden die een aanvraag NOOIT mag dragen — §4 van de fase-1-acceptatie. */
export const VERBODEN_AANVRAAGVELDEN = [
  'jaarverbruik', 'aansluitwaarde', 'kwartierdata', 'ean', 'verbruik',
  'meterstand', 'contractvermogen',
  /* GEEN PADVELDEN. Een aanvraag die een bestandsnaam draagt waarvan de
     server de inhoud leest, is een willekeurige bestandslezing met een
     formulier ervoor. Dit veld heeft kort bestaan omdat de CLI er handig mee
     was; het staat hier zodat het niet terugsluipt. Wie een lijst wil
     aanleveren, levert de inhoud aan in `portefeuille_csv`. */
  'portefeuille_bestand', 'bestandspad', 'pad', 'bestand',
];
