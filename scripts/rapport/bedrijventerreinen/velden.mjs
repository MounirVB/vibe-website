/* ============================================================================
   BEDRIJVENTERREINEN · DE VEERTIEN VELDEN VAN §15
   ----------------------------------------------------------------------------
   §15 noemt veertien kenmerken bij naam. Zij staan hieronder in de volgorde
   van de opdracht, en zij bestaan ALLE VEERTIEN als veld — ook die waarvoor
   geen rechtmatige bron bestaat. Dat is de eis van §15 letterlijk: "Blokkeer
   niet de gehele bedrijventerreinfunctionaliteit vanwege één ontbrekende
   dataset." Een veld dat ontbreekt, ontbreekt dus MET EEN REDEN en laat de
   dertien andere staan.

   ══════════════════════ DE VIER STANDEN VAN §16 ═════════════════════════════
   §16 eist onderscheid tussen FEITEN, AFGELEIDE gegevens, INDICATIEVE
   berekeningen en ONTBREKENDE gegevens. Dat zijn vier standen, en de
   repository heeft daar al een vocabulaire voor: `HERKOMSTKLASSE` in
   `contracten.mjs`. Die wordt hier NIET nagebouwd maar afgebeeld:

     FEIT        → HERKOMSTKLASSE.VASTGESTELD_FEIT
     AFGELEID    → HERKOMSTKLASSE.AFGELEID
     INDICATIEF  → HERKOMSTKLASSE.INDICATIEVE_SCHATTING
     ONTBREEKT   → geen herkomstklasse, want er is geen gegeven

   `HERKOMST_PER_STAND` is die afbeelding, en `test/index.test.mjs` houdt hem
   tegen `HERKOMSTKLASSE` aan. Zou iemand hier een vijfde stand bijzetten
   zonder hem af te beelden, dan valt die toets om in plaats van dat er een
   tweede vocabulaire ontstaat.

   WAAROM ONTBREEKT GEEN HERKOMSTKLASSE IS. Een herkomst zegt wat voor soort
   gegeven iets is. Bij een ontbrekend gegeven is er niets om te
   classificeren, en een herkomst eraan hangen ("AFGELEID: null") leest als een
   meting. `bronnen.mjs` doet dat ook zo: daar is ONBEKEND een STATUS en geen
   herkomst.

   ═════════════ DE HARDE GRENS: GEEN FICTIEF GEBIEDSVERBRUIK ════════════════
   §16 sluit af met vier woorden: "Geen fictieve gebiedsverbruiken." Dat is
   hier geen afspraak maar een grendel. `VERBODEN_VERBRUIKSVELDEN` noemt de
   sleutelpatronen die deze laag nooit mag dragen, en
   `toetsGeenGebiedsverbruik()` weigert een object dat ze draagt — op elk
   niveau, ook diep in een lijst.

   Dat ontwerp is geleend van `VERBODEN_VELDEN` en
   `toetsGeenAansluituitspraak()` in `capaciteit/model.mjs`, waar het dezelfde
   taak doet voor een andere grens. Hetzelfde patroon, een andere lijst — en
   niet een tweede mechanisme.

   WAAROM EEN VERBRUIK HIER NIET BESTAAT, in één gemeten alinea: de 56
   attributen van de IBIS-laag dragen hectares, jaartallen, letters en namen.
   Geen kWh, geen m³ gas, geen GJ, geen aansluitwaarde, geen piekvermogen. Er
   is in deze repository geen bron die het elektriciteitsverbruik van een
   bedrijventerrein meet. Elk getal in kWh dat hier zou staan, zou dus uit een
   kental komen — en een kental maal hectares is precies het fictieve
   gebiedsverbruik dat §16 verbiedt.
   ========================================================================== */
import { HERKOMSTKLASSE } from '../contracten.mjs';

/** De vier standen van §16. */
export const VELDSTAND = Object.freeze({
  FEIT: 'FEIT',
  AFGELEID: 'AFGELEID',
  INDICATIEF: 'INDICATIEF',
  ONTBREEKT: 'ONTBREEKT',
});

/** De afbeelding naar het bestaande vocabulaire. Eén plek, geen tweede tabel. */
export const HERKOMST_PER_STAND = Object.freeze({
  FEIT: HERKOMSTKLASSE.VASTGESTELD_FEIT,
  AFGELEID: HERKOMSTKLASSE.AFGELEID,
  INDICATIEF: HERKOMSTKLASSE.INDICATIEVE_SCHATTING,
  ONTBREEKT: null,
});

/* ============================================================================
   DE VEERTIEN VELDEN
   ----------------------------------------------------------------------------
   `kan_feit_zijn` zegt of er in deze repository een bron bestaat die dit veld
   als FEIT kan vullen. Dat is geen belofte dat hij gevuld IS — een terrein kan
   een leeg attribuut hebben — maar wel dat het veld niet structureel
   onhaalbaar is. Het verschil tussen die twee is wat een leesbaar
   ontbrekendenregister oplevert in plaats van een lijst lege velden.
   ========================================================================== */
export const VELDEN = Object.freeze({
  naam: Object.freeze({
    nummer: 1,
    titel: 'Naam',
    kan_feit_zijn: true,
    uit: 'IBIS PLAN_NAAM',
  }),
  geografische_begrenzing: Object.freeze({
    nummer: 2,
    titel: 'Geografische begrenzing',
    kan_feit_zijn: true,
    uit: 'IBIS the_geom via scripts/seo/haal-terreingrenzen.mjs',
    /* OPGEHAALD OP 8 DECEMBER 2026, en de oude schatting is daarbij weerlegd.
       Hier stond: "Eén feature MET geometrie kost 1.871 B (gemeten met
       count=1), dus 3.744 features kosten minstens ongeveer 7,0 MB." Het
       werkelijke antwoord is 22.336.885 B — ruim drie keer zoveel. De eerste
       feature is een van de kleinste terreinen van het land.

       De veelhoeken zelf worden niet bewaard; `data/bedrijventerreinen/
       terreingrenzen.json` draagt de AFGELEIDE maten per terrein (oppervlakte,
       omtrek, aantal vlakken, gaten, compactheid, omhullende rechthoek,
       zwaartepunt) en dat is 1,8 MB. Zie de kop van haal-terreingrenzen.mjs. */
    waarom_niet:
      'voor dit terrein is er geen grens: van de 3.744 features in de bron dragen vijf geen '
      + '`the_geom` (gemeten 8 december 2026). De laag zelf is er wel — zie '
      + 'data/bedrijventerreinen/terreingrenzen.json, 3.641 terreinen — maar dit terrein staat er '
      + 'niet in, en zonder grens volgt er ook geen pand, bouwjaar of dakvlak uit.',
  }),
  gemeente: Object.freeze({
    nummer: 3,
    titel: 'Gemeente',
    kan_feit_zijn: true,
    uit: 'IBIS GEM_CODES, gevalideerd tegen data/geo/gemeenten.json',
  }),
  woonplaats: Object.freeze({
    nummer: 4,
    titel: 'Woonplaats',
    kan_feit_zijn: true,
    uit: 'IBIS KERN_NAAM',
  }),
  vastgoedvoorraad: Object.freeze({
    nummer: 5,
    titel: 'Vastgoedvoorraad',
    kan_feit_zijn: true,
    uit: 'PDOK BAG WFS (bag:pand) binnen de terreingrens, via scripts/seo/haal-panden.mjs',
    waarom_niet:
      'een pandtelling binnen een terrein vraagt de terreingrens, en voor dit terrein is er geen '
      + 'pandentelling in data/bedrijventerreinen/panden.json. '
      + 'DE GEMEENTELIJKE PANDTELLING IS GEEN ANTWOORD: die staat in 341 gebiedsprofielen en gaat '
      + 'over de hele gemeente. Hem aan een terrein hangen is dezelfde fout als een gebiedsstand '
      + 'een uitspraak over één aansluiting maken.',
  }),
  bedrijfssectoren: Object.freeze({
    nummer: 6,
    titel: 'Bedrijfssectoren',
    kan_feit_zijn: false,
    uit: 'geen bron op terreinniveau',
    waarom_niet:
      'er is geen rechtmatige bron die vestigingen per bedrijfstak PER BEDRIJVENTERREIN geeft. '
      + 'CBS 81575NED is gemeentelijk (data/bewijs/bedrijfstakken.json, 342 gemeenten, scope '
      + 'GEMEENTELIJK) en het KvK-handelsregister is geen open bron. Wat IBIS wél draagt is de '
      + 'TYPOLOGIE van het terrein (WLOC_TYPE) en de hoogste toegestane milieucategorie '
      + '(MAX_MILIEU) — dat is geen sectorverdeling, en het reist mee als `nabij`. '
      + 'SINDS 8 DECEMBER 2026 REIST ER EEN TWEEDE NABIJE METING MEE: de mix van GEBRUIKSDOELEN '
      + 'van de panden binnen de terreingrens, uit de BAG (industriefunctie, kantoorfunctie, '
      + 'winkelfunctie). Dat is de mix van GEBOUWFUNCTIES en geen bedrijfstakverdeling — de BAG '
      + 'zegt waarvoor een gebouw is bestemd, niet in welke sector de huurder zit. Zij vult dit '
      + 'veld daarom niet; zij staat ernaast met dat voorbehoud erbij.',
  }),
  bouwjaren: Object.freeze({
    nummer: 7,
    titel: 'Bouwjaren',
    kan_feit_zijn: true,
    uit: 'PDOK BAG WFS (bag:pand/bouwjaar) binnen de terreingrens',
    waarom_niet:
      'de bouwjaren van de panden op een terrein vragen de panden, en voor dit terrein is er geen '
      + 'pandentelling — of de panden dragen geen bouwjaar. IBIS draagt wel START_JAAR, het '
      + 'startjaar van het TERREIN; dat is een ander gegeven en het reist mee als `nabij`.',
  }),
  dakpotentieel: Object.freeze({
    nummer: 8,
    titel: 'Dakpotentieel',
    kan_feit_zijn: true,
    uit: 'PDOK BAG WFS (voetafdruk per pand) binnen de terreingrens',
    /* DE BEBOUWINGSGRAAD IS SINDS 8 DECEMBER 2026 GEMETEN, en dat was de
       ontbrekende schakel in de oude reden: "UIT HECTARES VOLGT GEEN
       DAKOPPERVLAK: daarvoor is een bebouwingsgraad nodig, en die is voor
       bedrijventerreinen in deze repository niet gemeten." Hij volgt nu uit het
       grondvlak van de panden binnen de grens, gedeeld door de oppervlakte van
       die grens.

       ER STAAT NOG GEEN kWp, en die grendel blijft. `M2_PER_KWP = 5` in
       module-gebied.mjs noemt zichzelf een aanname, en
       `toetsGeenGebiedsverbruik()` weigert een kWp-sleutel op terreinniveau.
       Het veld draagt het gemeten dakvlak en niets wat daaruit is
       doorgerekend. */
    waarom_niet:
      'het dakvlak vraagt de voetafdrukken van de panden op dit terrein, en voor dit terrein is er '
      + 'geen pandentelling. UIT HECTARES VOLGT GEEN DAKOPPERVLAK: een aanname verzinnen en er '
      + 'M2_PER_KWP op zetten levert een getal op dat niemand kan weerleggen, en dat is precies '
      + 'wat §16 met "indicatief" niet bedoelt.',
  }),
  netbeheerder: Object.freeze({
    nummer: 9,
    titel: 'Netbeheerder',
    kan_feit_zijn: false,
    uit: 'data/bewijs/netbeheerders.json, via de gemeente',
    waarom_niet:
      'de netbeheerder is per NETGEBIED bekend en wordt hier via de gemeente benaderd; dat is een '
      + 'afleiding en geen feit over het terrein. Gemeten: 31 van de 342 gemeenten raken meer dan '
      + 'één netbeheergebied, en voor die gemeenten mag geen enkele netbeheerder als DE '
      + 'netbeheerder worden genoemd — die weigering komt uit netbeheerderVoor() en wordt hier '
      + 'niet omzeild.',
  }),
  congestiegebieden: Object.freeze({
    nummer: 10,
    titel: 'Congestiegebieden',
    kan_feit_zijn: false,
    uit: 'Capaciteitskaart elektriciteitsnet — aangeleverd, niet opgehaald',
    waarom_niet:
      'de capaciteitskaart is per PC6 gesleuteld en IBIS draagt geen postcode: geen van de 56 '
      + 'attributen is een postcode, een adres of een coördinaat. Een terrein kan daarom alleen de '
      + 'GEMEENTEstand krijgen, en die is per definitie meerduidig. Daarbovenop is de brondata een '
      + 'download en ligt zij niet in deze repository; deze laag doet geen enkele opvraging en '
      + 'neemt een aangeleverde stand aan.',
  }),
  lokale_initiatieven: Object.freeze({
    nummer: 11,
    titel: 'Lokale initiatieven',
    kan_feit_zijn: false,
    uit: 'data/initiatieven/initiatieven.json, via de gemeente',
    waarom_niet:
      'het initiatievenregister draagt een veld `locatie.terrein`, en gemeten op 3 december 2026 '
      + 'is dat bij 0 van de 10 initiatieven gevuld. De dekking van die tien is 8 keer GEMEENTE en '
      + '2 keer PROVINCIE. Een initiatief in de gemeente is dus niet een initiatief op dit '
      + 'terrein, en de uitkomst zegt dat.',
  }),
  energy_hubs: Object.freeze({
    nummer: 12,
    titel: 'Energy hubs',
    kan_feit_zijn: false,
    uit: "data/initiatieven/initiatieven.json, soort 'energy-hub', via de gemeente",
    waarom_niet:
      "dezelfde route en dezelfde grens als lokale_initiatieven. Gemeten: 5 van de 10 "
      + "initiatieven dragen soort 'energy-hub', alle vijf met dekking GEMEENTE en zonder terrein.",
  }),
  collectieve_kansen: Object.freeze({
    nummer: 13,
    titel: 'Collectieve kansen',
    kan_feit_zijn: false,
    uit: 'afgeleid uit IBIS PARK_MGT, VEROUDERD, de herstructureringshectares en HA_TOTTUIT',
    waarom_niet:
      'een kans is een oordeel en nooit een feit. Wat eronder ligt zijn wél feiten uit IBIS: '
      + 'parkmanagement (gemeten 840 van 3.646 terreinen op JA), veroudering (712 op JA), hectares '
      + 'in een herstructureringsvorm (323 terreinen boven nul) en uitgeefbaar oppervlak (548 '
      + 'boven nul). Elke kans draagt daarom de feiten waarop zij rust.',
  }),
  relevante_energieoplossingen: Object.freeze({
    nummer: 14,
    titel: 'Relevante energieoplossingen',
    kan_feit_zijn: false,
    uit: 'de twaalf oplossingen uit OPLOSSINGEN in contracten.mjs, geclassificeerd met RELEVANTIE',
    waarom_niet:
      'een oplossing is relevant of niet op grond van wat er over een locatie bekend is, en dat is '
      + 'een classificatie en geen meting. De vijf klassen van RELEVANTIE bestaan al in '
      + 'contracten.mjs en worden hier gebruikt in plaats van nagebouwd; op terreinniveau is er '
      + 'geen enkele meting die AANTOONBAAR kan opleveren.',
  }),
});

/** De veertien veldsleutels in de volgorde van §15. */
export const VELDORDE = Object.freeze(
  Object.entries(VELDEN).sort((a, b) => a[1].nummer - b[1].nummer).map(([k]) => k),
);

/* ============================================================================
   DE GRENDEL OP HET GEBIEDSVERBRUIK
   ========================================================================== */
/**
 * Sleutelpatronen die deze laag nooit mag dragen.
 *
 * Het zijn PATRONEN OP SLEUTELNAMEN en geen woordenlijst voor lopende tekst:
 * de reden dat `toetsGeenAansluituitspraak()` in capaciteit/model.mjs werkt, is
 * dat de grens een eigenschap van de datastructuur is en geen alinea die
 * iemand kan overslaan. Hier geldt hetzelfde.
 */
export const VERBODEN_VERBRUIKSVELDEN = Object.freeze([
  Object.freeze({
    patroon: /verbruik|afname_kwh|teruglevering_kwh/i,
    waarom:
      'er is geen bron die het energieverbruik van een bedrijventerrein meet. Een verbruik hier '
      + 'zou uit een kental maal hectares komen, en dat is het fictieve gebiedsverbruik dat §16 '
      + 'verbiedt.',
  }),
  Object.freeze({
    /* GEEN `\b` ROND DE EENHEDEN, en dat is een gemeten val. `\b` is een grens
       tussen een woordteken en een niet-woordteken, en de onderstreep IS een
       woordteken — dus `/\bkwh\b/` slaat NIET aan op `jaarverbruik_kwh`, en dat
       is precies de sleutelnaam die iemand zou kiezen. Deze grendel kijkt
       alleen naar SLEUTELNAMEN en nooit naar lopende tekst, dus een deeltekst
       is hier veilig: er bestaat geen legitieme sleutel in deze laag die
       'kwh' of 'kwp' bevat. `gj` houdt wél zijn grenzen, want twee letters
       komen te makkelijk ergens in voor. */
    patroon: /kwh|mwh|gwh|(^|_)gj($|_)|m3_gas/i,
    waarom:
      'een energie-eenheid in een veldnaam van deze laag betekent dat er een verbruik of een '
      + 'opbrengst is gerekend. De IBIS-laag draagt hectares, jaartallen, letters en namen — geen '
      + 'enkele energie-eenheid.',
  }),
  Object.freeze({
    /* `kwp` STAAT ER APART, en niet bij de eenheden hierboven, omdat het een
       ander soort verzinsel is. Een kWp op terreinniveau is geen verbruik maar
       een POTENTIEEL, en het ontstaat uit hectares × een bebouwingsgraad ×
       M2_PER_KWP. Die eerste factor is in deze repository niet gemeten, dus het
       hele product is een aanname met een getal eromheen. */
    patroon: /kwp|opgesteld_vermogen|zonpotentieel/i,
    waarom:
      'een kWp-getal op terreinniveau vraagt dakoppervlak, en dakoppervlak vraagt de terreingrens. '
      + 'Uit hectares volgt geen dakoppervlak zonder een gemeten bebouwingsgraad, en die is er '
      + 'niet. Zie de zonladder in gebiedsprofielen/zonpotentieel.mjs voor de plek waar een '
      + 'bovengrens wél mag bestaan: daar staat een pandtelling onder.',
  }),
  Object.freeze({
    patroon: /piekvermogen|gelijktijdig_vermogen|belasting_kw/i,
    waarom:
      'een piek- of gelijktijdigheidsvermogen is een netwerkgegeven van aansluitingen. Deze laag '
      + 'kent geen aansluitingen; zie ook toetsGeenAansluituitspraak() in capaciteit/model.mjs.',
  }),
]);

/**
 * Loopt een object na op verboden verbruiksvelden.
 *
 * Dezelfde vorm als `toetsGeenAansluituitspraak()`, zodat een aanroeper beide
 * grendels op dezelfde manier kan gebruiken.
 *
 * @returns {{ok: boolean, bevindingen: {pad:string, sleutel:string, waarom:string}[]}}
 */
export function toetsGeenGebiedsverbruik(obj, pad = '') {
  const bevindingen = [];
  const loop = (x, p) => {
    if (x === null || typeof x !== 'object') return;
    if (Array.isArray(x)) {
      x.forEach((v, i) => loop(v, `${p}[${i}]`));
      return;
    }
    for (const [k, v] of Object.entries(x)) {
      for (const vb of VERBODEN_VERBRUIKSVELDEN) {
        if (vb.patroon.test(k)) {
          bevindingen.push({ pad: p ? `${p}.${k}` : k, sleutel: k, waarom: vb.waarom });
        }
      }
      loop(v, p ? `${p}.${k}` : k);
    }
  };
  loop(obj, pad);
  return { ok: bevindingen.length === 0, bevindingen };
}

/* ============================================================================
   DE VELDBOUWERS
   ----------------------------------------------------------------------------
   Vier functies, één per stand. Zij geven alle vier dezelfde vorm terug, want
   een afnemer die per stand een andere vorm moet lezen, gaat er één vergeten.
   ========================================================================== */
function basis(sleutel, stand) {
  const def = VELDEN[sleutel];
  if (!def) {
    throw new Error(
      `'${sleutel}' is geen veld van §15. De veertien velden staan in VELDEN in `
      + 'scripts/rapport/bedrijventerreinen/velden.mjs; vul die lijst aan of gebruik een '
      + 'bestaande sleutel.',
    );
  }
  return { sleutel, nummer: def.nummer, titel: def.titel, stand, herkomst: HERKOMST_PER_STAND[stand] };
}

/**
 * Een veld met een waarde die rechtstreeks uit een bron komt.
 *
 * `bron` en `attribuut` zijn verplicht: een feit zonder vindplaats is niet na
 * te meten, en dan is het geen feit maar een bewering.
 */
export function feit(sleutel, waarde, { bron, attribuut, peiljaar = null, let_op = null, nabij = null } = {}) {
  if (!bron || !attribuut) {
    throw new Error(
      `feit('${sleutel}') zonder bron of attribuut. Een feit draagt zijn vindplaats, anders is het `
      + 'niet na te meten.',
    );
  }
  return Object.freeze({
    ...basis(sleutel, VELDSTAND.FEIT),
    waarde, bron, attribuut, peiljaar, let_op, nabij, waarom: null,
  });
}

/**
 * Een veld dat uit andere gegevens is afgeleid.
 *
 * `afleiding` is verplicht en moet de regel in woorden zijn: wie een afleiding
 * niet kan navertellen, kan haar niet weerspreken.
 */
export function afgeleid(sleutel, waarde, { bron, afleiding, berust_op = [], let_op = null, nabij = null } = {}) {
  if (!bron || !afleiding) {
    throw new Error(
      `afgeleid('${sleutel}') zonder bron of afleiding. Een afgeleid getal zonder de regel erbij is `
      + 'niet te weerspreken.',
    );
  }
  return Object.freeze({
    ...basis(sleutel, VELDSTAND.AFGELEID),
    waarde, bron, afleiding, berust_op: Object.freeze([...berust_op]), let_op, nabij, waarom: null,
  });
}

/**
 * Een indicatieve berekening: een getal dat op een AANNAME rust.
 *
 * `aanname` is verplicht en moet de aanname letterlijk noemen, met haar bron of
 * met de mededeling dat zij van Vibe Energy zelf komt.
 */
export function indicatief(sleutel, waarde, { bron, aanname, afleiding = null, let_op = null, nabij = null } = {}) {
  if (!bron || !aanname) {
    throw new Error(
      `indicatief('${sleutel}') zonder bron of aanname. Een indicatie zonder haar aanname leest als `
      + 'een meting.',
    );
  }
  return Object.freeze({
    ...basis(sleutel, VELDSTAND.INDICATIEF),
    waarde, bron, aanname, afleiding, let_op, nabij, waarom: null,
  });
}

/**
 * Een veld dat ontbreekt, met de reden.
 *
 * DIT IS EEN WAARDE EN GEEN FOUT. Zo staat het ook in `vervallen()` van de
 * gebiedsprofielen: een ontbrekend veld hoort in de uitkomst te staan, want
 * een lezer moet kunnen zien WAT er niet is en WAAROM niet.
 *
 * `nabij` is de plek voor een naburige meting die niet hetzelfde gegeven is:
 * het startjaar van een terrein is geen bouwjaar van een pand, en de typologie
 * van een terrein is geen sectorverdeling. Zo'n meting mag het veld niet
 * vullen, en verzwijgen is ook geen antwoord.
 */
export function ontbreekt(sleutel, waarom, { nabij = null } = {}) {
  const w = String(waarom || '').trim();
  if (!w) {
    throw new Error(
      `ontbreekt('${sleutel}') zonder reden. Een leeg veld zonder reden is niet te onderscheiden `
      + 'van een veld dat vergeten is.',
    );
  }
  return Object.freeze({
    ...basis(sleutel, VELDSTAND.ONTBREEKT),
    waarde: null, bron: null, waarom: w, nabij,
  });
}

/**
 * Een naburige meting bij een ontbrekend veld.
 *
 * `is_niet` is verplicht: zonder die zin wordt een naburige meting binnen één
 * leesronde het antwoord op de vraag die zij niet beantwoordt.
 */
export function nabijeMeting({ veld, waarde, bron, attribuut, is_niet, stand = VELDSTAND.FEIT }) {
  if (!veld || !bron || !is_niet) {
    throw new Error(
      'nabijeMeting() zonder veld, bron of `is_niet`. Juist bij een naburige meting moet erbij '
      + 'staan welke vraag zij NIET beantwoordt.',
    );
  }
  return Object.freeze({
    veld, waarde, bron, attribuut: attribuut || null, is_niet, stand,
    herkomst: HERKOMST_PER_STAND[stand],
  });
}

/* ============================================================================
   DE DEKKING OVER DE VEERTIEN VELDEN
   ========================================================================== */
/** Telt per stand, en noemt de ontbrekende velden met hun reden. */
export function dekkingVan(velden) {
  const per = { FEIT: 0, AFGELEID: 0, INDICATIEF: 0, ONTBREEKT: 0 };
  const ontbrekend = [];
  for (const sleutel of VELDORDE) {
    const v = velden?.[sleutel];
    if (!v) continue;
    per[v.stand] = (per[v.stand] || 0) + 1;
    if (v.stand === VELDSTAND.ONTBREEKT) ontbrekend.push({ sleutel, titel: v.titel, waarom: v.waarom });
  }
  return Object.freeze({
    velden_totaal: VELDORDE.length,
    per_stand: Object.freeze(per),
    gevuld: per.FEIT + per.AFGELEID + per.INDICATIEF,
    ontbrekend: Object.freeze(ontbrekend),
  });
}
