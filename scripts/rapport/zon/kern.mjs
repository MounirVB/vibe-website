/* ============================================================================
   DE REKENKERN VOOR ZONVERMOGEN EN ZONOPBRENGST
   ----------------------------------------------------------------------------
   §8 vraagt ÉÉN gevalideerde berekening die door de managementsamenvatting, de
   technische modules, de businesscase en de offertevoorbereiding wordt
   gebruikt, met dezelfde bronwaarden, dezelfde aannames en dezelfde
   berekeningsversie. Twee bladen in één rapportage mogen nooit een ander
   resultaat tonen voor dezelfde configuratie.

   ───────────────── WAT HIERVOOR FOUT WAS, EN HET IS GEMETEN ─────────────────
   Er stonden DRIE implementaties van dezelfde grootheid naast elkaar:

     blad 1   module-samenvatting.mjs    opp_totaal × 0,60 × 0,21 × zuidopbrengst
     blad 4   modules.mjs                plat + schuin/2, tweede schild op 80 %
     niveau 3 businesscase.mjs           opp_totaal × 0,60 × 0,21, uit TEKST

   Gemeten op de uitgeleverde voorbeelden gaf dat, op precies dezelfde invoer:

     Utrechtseweg 310 Arnhem   blad 1 101 kWp   blad 4  91,8 kWp   factor 1,100
     Vijzelstraat 68 Amsterdam blad 1 590 kWp   blad 4 555,4 kWp   factor 1,062
     Kerkstraat 1 Cuijk        blad 1  14 kWp   blad 4   7,5 kWp   factor 1,867

   DE AFRONDING WAS NIET DE OORZAAK, en dat is apart gemeten. Ongerond, op
   Cuijk: blad 1 kwam op 14.522,5 kWh en de bovengrens van blad 4 op 13.175,3 —
   een gat van 1.347,2 kWh, waarvan 1.336,3 kWh (99,2 %) het 20 %-deel van het
   tweede dakschild is dat blad 1 niet afwaardeerde. De rest (10,9 kWh) was
   afronding. Het verschil zat dus in de BEREKENING en niet in de weergave.

   ───────────────── DE DRIE REGELS VAN DEZE KERN ─────────────────────────────
   1. HIER STAAN DE AANNAMES, EN NERGENS ANDERS. Wie een tweede exemplaar van
      `bruikbaarDeel` of `kwpPerM2` neerzet, bouwt de afwijking terug.

   2. DE KERN RONDT NIET AF. Afronden is een WEERGAVEkeuze en gebeurt aan de
      drukrand, met `weergave()` hieronder. Zolang de kern zelf afrondde, kon
      een afrondingsverschil als rekenverschil lezen — en omgekeerd, wat erger
      is: een rekenverschil kon als afronding worden wegverklaard.

   3. DRIE POTENTIËLEN BLIJVEN DRIE GETALLEN. Theoretisch dakoppervlak,
      indicatief (geometrisch) bruikbaar en technisch te onderzoeken zijn
      inhoudelijk verschillende dingen. Eén getal dat ze samenvoegt is erger
      dan drie getallen die verschillen, dus zij staan apart, elk met zijn
      sport uit de BESTAANDE ladder en zijn eigen leesbaarheid.

   ───────────────── WAT DEZE KERN NIET DOET ──────────────────────────────────
   Zij kiest de HELLINGSHOEK niet. Dat doet `hellingVoorDak()` in engine.mjs,
   en die bepaalt welke `kwh_per_kwp_per_jaar` het stralingsmodel teruggeeft.
   De kern krijgt die waarde als ingang en rekent vanaf daar. Zolang de
   hoekkeuze buiten deze kern staat, dekt `BEREKENINGSVERSIE` het deel NA de
   hoekkeuze en niet de hoekkeuze zelf; dat staat hier zodat niemand er meer
   van aanneemt dan er is.

   Zij haalt ook geen gegevens op en leest geen bestand. Alles komt uit de
   meegegeven feiten.
   ========================================================================== */
import { TRAP, LEESBAARHEID } from '../gebiedsprofielen/zonpotentieel.mjs';

/* De woordenlijst van de potentieelladder komt UIT de bestaande laag en wordt
   hier niet opnieuw bedacht: twee ladders met dezelfde namen lopen uiteen. */
export { TRAP, LEESBAARHEID };

/* ============================================================================
   DE BEREKENINGSVERSIE
   ----------------------------------------------------------------------------
   Elke uitkomst draagt hem mee. Verandert één aanname of één rekenstap
   hieronder, dan hoort dit getal mee te verschuiven — anders is niet meer na
   te gaan onder welke versie een offerte is uitgegeven.

   1.0.0  de eerste versie waarin blad 1, blad 4 en de businesscase uit één
          berekening komen. Daarvoor waren er drie, en die liepen tot een
          factor 1,867 uiteen.
   ========================================================================== */
export const BEREKENINGSVERSIE = 'zon-1.0.0';

/* ============================================================================
   DE AANNAMES — ÉÉN EXEMPLAAR, MET DE GROND ERONDER
   ========================================================================== */
export const AANNAMES = Object.freeze({
  bruikbaarDeel: Object.freeze({
    waarde: 0.60,
    waarom: 'het deel van het dak dat na obstakels, dakranden en onderhoudspaden resteert',
  }),
  kwpPerM2: Object.freeze({
    waarde: 0.21,
    waarom: 'moduledichtheid van een gangbaar paneel van circa 430 Wp in een vlakke opstelling',
  }),
  oostWestFactor: Object.freeze({
    waarde: 0.80,
    waarom:
      'het tweede dakschild ligt per definitie niet op het zuiden. Gemeten met PVGIS op een '
      + 'Nederlands adres bij 35 graden: zuid 1.083, oost 833, west 864, noord 554 kWh per kWp. '
      + 'Een oost-westopstelling levert dus ruwweg 80 % van zuid',
  }),
  noemenswaardDakdeelM2: Object.freeze({
    waarde: 1,
    waarom:
      'een dakdeel onder een vierkante meter is modelruis en geen dakdeel. Gemeten geval: een '
      + 'pand met 758,58 m² plat en 0,06 m² schuin. Dat schuine deel meerekenen maakt de uitkomst '
      + 'niet nauwkeuriger maar wel onnavolgbaar',
  }),
});

/* ============================================================================
   DE PLAUSIBILITEITSGRENZEN
   ----------------------------------------------------------------------------
   Een stub die 9 × 10^12 m² dak teruggaf leverde 1,15 petawattuur in een
   klantdocument, en een negatieve opbrengst per kWp gaf een negatieve
   jaaropbrengst — beide met EINDOORDEEL PASS. Een getal buiten deze grenzen is
   geen gegeven maar een storing. Zij staan HIER en niet in twee kopieën.
   ========================================================================== */
export const GRENZEN = Object.freeze({
  opp_max_m2: 200000,       // groter dan het grootste gebouw van Nederland
  kwh_per_kwp_min: 600,     // onder deze waarde ligt geen Nederlands dak
  kwh_per_kwp_max: 1400,    // boven deze waarde ligt geen Nederlands dak
});

/** De zes uitkomsten van de kern. Elke afnemer hoort ze alle zes te kennen. */
export const ZONSTATUS = Object.freeze({
  GEREED: 'GEREED',
  GEEN_TOEREKENING: 'GEEN_TOEREKENING',
  GEEN_DAK: 'GEEN_DAK',
  GEEN_OPBRENGST: 'GEEN_OPBRENGST',
  ONHOUDBAAR: 'ONHOUDBAAR',
  /* ONGESCHIKT komt niet uit de getallen maar uit een EIGENSCHAP van het dak:
     een kas, een glasdak, een doosdeksel waarvan geen dakvlak is gemodelleerd,
     of brongegevens die elkaar tegenspreken. De module die dat vaststelt zet
     hem met `weigerDak()`; de kern kan het niet zelf zien. Zonder deze status
     zou een afnemer die het veld leest op een glasdak panelen prijzen, want de
     oppervlakken zijn daar gewoon gemeten. */
  ONGESCHIKT: 'ONGESCHIKT',
});

/** In welke vorm de dakmeting binnenkwam. Bepaalt wat er te zeggen valt. */
export const INVOERVORM = Object.freeze({
  PLAT_EN_SCHUIN: 'PLAT_EN_SCHUIN',
  ALLEEN_TOTAAL: 'ALLEEN_TOTAAL',
  GEEN: 'GEEN',
});

/** Welke grens van de bandbreedte als KOPGETAL wordt afgedrukt. */
export const GETOONDE_GRENS = 'ONDERGRENS';

const isGetal = (n) => typeof n === 'number' && Number.isFinite(n);
const getal = (n) => (isGetal(n) ? n : null);

/* ============================================================================
   DE WEERGAVE — DE ENIGE PLEK WAAR WORDT AFGEROND
   ----------------------------------------------------------------------------
   Afronden is geen rekenstap. Zolang elk blad zelf afrondde, was een verschil
   tussen twee bladen niet te scheiden in "ander getal" en "andere weergave".
   Deze helpers maken die scheiding hard: beide bladen drukken dezelfde
   kernwaarde af via dezelfde functie, en een afwijking is dus per definitie
   een rekenafwijking.
   ========================================================================== */
const nf = (n, d = 0) => new Intl.NumberFormat('nl-NL', {
  minimumFractionDigits: d, maximumFractionDigits: d,
}).format(n);

export const weergave = Object.freeze({
  /** Een oppervlak, altijd op één decimaal. */
  m2: (n) => (isGetal(n) ? `${nf(Math.round(n * 10) / 10, 1)} m²` : null),
  /** Een oppervlak als getal op één decimaal, voor wie zelf de eenheid zet. */
  m2Getal: (n) => (isGetal(n) ? Math.round(n * 10) / 10 : null),
  /** Een vermogen, altijd op één decimaal — op blad 1 én op blad 4. */
  kwp: (n) => (isGetal(n) ? `${nf(Math.round(n * 10) / 10, 1)} kWp` : null),
  kwpGetal: (n) => (isGetal(n) ? Math.round(n * 10) / 10 : null),
  /* Een jaaropbrengst in kWh, afgerond op hele kWh. DE SPATIES ZIJN HARD EN
     STAAN ALS ESCAPE. Hard, omdat "7.839" in een gedrukte tabel niet van
     "kWh" mag worden afgebroken; als escape, omdat een onzichtbare U+00A0 in
     de broncode precies de soort tekenreeks is die een toets laat falen op
     twee waarden die er identiek uitzien. Dat gebeurde bij het schrijven van
     deze regel ook werkelijk. */
  kwh: (n) => (isGetal(n) ? `${nf(Math.round(n))}\u00a0kWh per\u00a0jaar` : null),
  kwhGetal: (n) => (isGetal(n) ? Math.round(n) : null),
  /* Een jaaropbrengst in MWh voor een kerncijfertegel, waar een getal van zes
     cijfers de tegel over vier regels breekt. ÉÉN DECIMAAL ONDER DE 100 MWh:
     zonder die decimaal werd 7.839 kWh tot "8 MWh" en las dat als een ander
     getal dan de 7.839 van blad 4. Met de decimaal is het dezelfde waarde op
     de getoonde nauwkeurigheid. */
  mwh: (n) => {
    if (!isGetal(n)) return null;
    const mwh = n / 1000;
    return `${nf(mwh < 100 ? Math.round(mwh * 10) / 10 : Math.round(mwh), mwh < 100 ? 1 : 0)} MWh/jaar`;
  },
});

/* ============================================================================
   DE DRIE POTENTIËLEN
   ----------------------------------------------------------------------------
   Zij dragen elk hun sport uit de bestaande ladder en hun eigen leesbaarheid.
   Sport 3 — technisch te onderzoeken — is met opzet LEEG: daarvoor is een
   opname op locatie nodig (dakconstructie, obstakels, schaduw, dakbedekking,
   teruglevercapaciteit) en die bestaat in deze keten niet. Een lege sport die
   je kunt zien is bruikbaar; een stil weggelaten sport niet.
   ========================================================================== */
function potentieel({ totaal_m2, bruikbaar_m2, kwp_onder, kwp_boven }) {
  return Object.freeze({
    theoretisch: Object.freeze({
      trap: TRAP.THEORETISCH_DAKOPPERVLAK,
      titel: 'Theoretisch dakoppervlak',
      waarde: getal(totaal_m2), eenheid: 'm²',
      leesbaarheid: totaal_m2 == null ? LEESBAARHEID.GEEN : LEESBAARHEID.BOVENGRENS,
      let_op:
        'dit is het HELE dakvlak, inclusief noordzijden, dakranden, schoorstenen, lichtkoepels en '
        + 'installaties. Er staat geen paneel op een dakrand.',
    }),
    indicatief: Object.freeze({
      trap: TRAP.GEOMETRISCH_BRUIKBAAR,
      titel: 'Indicatief bruikbaar vermogen',
      waarde: getal(kwp_onder), eenheid: 'kWp',
      bovengrens: getal(kwp_boven),
      bruikbaar_m2: getal(bruikbaar_m2),
      leesbaarheid: kwp_onder == null ? LEESBAARHEID.GEEN : LEESBAARHEID.BOVENGRENS,
      let_op:
        'het bruikbare deel is een AANNAME en geen meting aan dit dak; de 3DBAG levert geen '
        + 'obstakels, geen schaduw en geen oriëntatie per dakvlak.',
    }),
    technisch: Object.freeze({
      trap: TRAP.TECHNISCH_TE_ONDERZOEKEN,
      titel: 'Technisch realiseerbaar vermogen',
      waarde: null, eenheid: 'kWp',
      leesbaarheid: LEESBAARHEID.GEEN,
      waarom:
        'dit vraagt een opname op locatie: de draagkracht van de dakconstructie, de werkelijke '
        + 'obstakels en schaduw, de restlevensduur van de dakbedekking en de teruglevercapaciteit '
        + 'van de aansluiting. Geen van die vier is in deze keten gemeten, en een getal invullen '
        + 'zou het indicatieve potentieel als realiseerbaar laten lezen.',
    }),
  });
}

/* ============================================================================
   DE VORM VAN EEN WEIGERING — EN WAAROM ZIJ GEEN LEGE VAKJES DRAAGT
   ----------------------------------------------------------------------------
   Een weigering draagt GEEN velden voor vermogen of opbrengst, ook niet op
   `null`. Twee redenen, en de tweede is gemeten.

   1. EEN LEEG VAKJE IS GEEN ANTWOORD. Deze repository heeft meer dan één keer
      een afwezige waarde als waarde zien lezen. Een veld dat er niet is, kan
      niet per ongeluk als nul worden gebruikt.

   2. DE RAPPORTAGE ZELF TOETST EROP. Acceptatiecriterium A1.7 wordt bewaakt
      door een toets die de hele geweigerde module serialiseert en dan eist dat
      daar geen vermogen en geen opbrengst in voorkomt — ook niet als
      veldNAAM. Dat is een scherpe regel en een juiste: wie een geweigerd dak
      doorgeeft, hoort geen vorm door te geven waarin een getal zou passen.

   Een afnemer vraagt het vermogen daarom met `vermogenUit()` en niet met een
   eigen veldtoegang; die functie kent het verschil tussen de vormen.
   ========================================================================== */
function geen(status, waarom, extra = {}) {
  return Object.freeze({
    berekeningsversie: BEREKENINGSVERSIE,
    status,
    waarom: String(waarom),
    mag_toerekenen: extra.mag_toerekenen ?? null,
    invoervorm: extra.invoervorm || INVOERVORM.GEEN,
    plat_m2: extra.plat_m2 ?? null,
    schuin_m2: extra.schuin_m2 ?? null,
    totaal_m2: extra.totaal_m2 ?? null,
    bandbreedte: false,
    getoonde_grens: GETOONDE_GRENS,
    /* De gemeten ingangen die buiten de grenzen vielen, als DIAGNOSE en zonder
       eenheidswoord: het zijn geen getallen om mee te rekenen maar om een
       storing aan te wijzen. */
    buiten_grens: extra.buiten_grens || null,
  });
}

/**
 * Het te tonen vermogen uit een uitkomst, of null.
 *
 * Elke afnemer hoort dit te gebruiken in plaats van zelf een veld aan te
 * raken: alleen deze functie weet dat een weigering die velden niet heeft.
 */
export function vermogenUit(zon) {
  if (!zon) return null;
  if (zon.status !== ZONSTATUS.GEREED && zon.status !== ZONSTATUS.GEEN_OPBRENGST) return null;
  return zon.kwp_getoond ?? null;
}

/** De te tonen jaaropbrengst uit een uitkomst, of null. */
export function opbrengstUit(zon) {
  if (!zon || zon.status !== ZONSTATUS.GEREED) return null;
  return zon.kwh_getoond ?? null;
}

/**
 * De enige plek waar zonvermogen en zonopbrengst worden gerekend.
 *
 * @param {object} in_
 * @param {object} in_.dak          het feit `feiten.dak` (status + waarde)
 * @param {object} [in_.opbrengst]  het feit `feiten.opbrengst`
 * @param {object} [in_.toerekening] het feit `feiten.toerekening`
 * @param {string} [in_.gemeten]    de waarde van STATUS.GEMETEN van de aanroeper
 * @returns {object} een BEVROREN uitkomst; zie ZONSTATUS voor de vijf vormen
 *
 * DE TOEREKENING IS EEN HARDE GRENS EN GEEN WEERGAVEKEUZE. Mag het dak niet aan
 * deze aanvraag worden toegerekend, dan komt er GEEN vermogen en GEEN opbrengst
 * uit deze functie — ook niet als het dak wél is gemeten. Gemeten geval:
 * Havenstraat 1 Hilversum, een appartement in een pand met vier
 * verblijfsobjecten. Het rapport weigerde de opbrengst uitdrukkelijk, en de
 * offerteketen prijsde er 23,9 kWp op omdat zij de weigering niet kon lezen.
 */
export function rekenZon({ dak, opbrengst = null, toerekening = null, gemeten = 'GEMETEN' } = {}) {
  /* ---------------------------------------------------- 1 · de toerekening */
  const mag = toerekening?.dak?.magToerekenen;
  if (toerekening && mag !== true) {
    return geen(
      ZONSTATUS.GEEN_TOEREKENING,
      toerekening?.dak?.waarom
        || 'het dak is niet aan deze aanvraag toe te rekenen; een opbrengst "voor u" bestaat hier niet',
      { mag_toerekenen: false },
    );
  }

  /* -------------------------------------------------------- 2 · het dak */
  if (!dak || dak.status !== gemeten || !dak.waarde) {
    return geen(
      ZONSTATUS.GEEN_DAK,
      dak?.waarom || 'er is geen dakgeometrie gemeten. Dat betekent niet dat er geen dak is.',
      { mag_toerekenen: mag ?? null },
    );
  }

  const platRuw = getal(dak.waarde.opp_dak_plat_m2);
  const schuinRuw = getal(dak.waarde.opp_dak_schuin_m2);
  const totaalBron = getal(dak.waarde.opp_dak_totaal_m2);

  /* EEN DAKDEEL ONDER DE DREMPEL IS GEEN DAKDEEL — en het telt dus ook niet
     mee in het totaal waarop wordt gerekend. Anders staat er 758,6 m² plat
     naast een berekening op 758,64 m², en dat verschil is zonder betekenis
     maar wel navertelbaar. */
  const drempel = AANNAMES.noemenswaardDakdeelM2.waarde;
  const heeftDelen = platRuw != null || schuinRuw != null;
  const plat = platRuw != null && platRuw >= drempel ? platRuw : 0;
  const schuin = schuinRuw != null && schuinRuw >= drempel ? schuinRuw : 0;

  const invoervorm = heeftDelen ? INVOERVORM.PLAT_EN_SCHUIN : INVOERVORM.ALLEEN_TOTAAL;
  /* ZONDER SPLITSING IS ER GEEN TWEEDE SCHILD OM AF TE WAARDEREN, en dus ook
     geen bandbreedte. Het hele vlak gaat dan als één opstelling mee, en
     `invoervorm` zegt dat de splitsing onbekend was — zodat een afnemer niet
     aanneemt dat er geen schuin deel is. */
  const totaal = heeftDelen ? plat + schuin : totaalBron;

  if (!(totaal > 0)) {
    return geen(
      ZONSTATUS.GEEN_DAK,
      'het gemeten dakoppervlak is nul of ontbreekt; er is niets om een vermogen op te leggen',
      { mag_toerekenen: mag ?? null, invoervorm, plat_m2: plat, schuin_m2: schuin, totaal_m2: totaal ?? null },
    );
  }

  /* -------------------------------------------------- 3 · het vermogen */
  const b = AANNAMES.bruikbaarDeel.waarde;
  const k = AANNAMES.kwpPerM2.waarde;

  const bruikbaar = totaal * b;
  /* HET SCHUINE DEEL TELT VOOR DE ONDERGRENS MAAR VOOR DE HELFT. Een zadeldak
     heeft twee schilden en die kunnen niet allebei op het zuiden liggen. De
     3DBAG geeft geen oriëntatie, dus het juiste antwoord is niet een ander
     getal maar een BANDBREEDTE: de ondergrens is het gunstigste schild, de
     bovengrens beide schilden in oost-westopstelling. */
  const bruikbaarOnder = heeftDelen ? (plat * b) + (schuin * b) / 2 : bruikbaar;
  const kwpOnder = bruikbaarOnder * k;
  const kwpBoven = bruikbaar * k;

  const specifiek = opbrengst?.status === gemeten
    ? getal(opbrengst.waarde?.kwh_per_kwp_per_jaar)
    : null;

  /* ------------------------------------------- 4 · de plausibiliteitspoort */
  const onhoudbaar = !(totaal > 0 && totaal <= GRENZEN.opp_max_m2)
    || !(kwpOnder > 0)
    || (specifiek !== null
      && !(specifiek >= GRENZEN.kwh_per_kwp_min && specifiek <= GRENZEN.kwh_per_kwp_max));
  if (onhoudbaar) {
    /* DE AFWIJKENDE GETALLEN STAAN IN `buiten_grens` EN NIET IN DE TEKST. Met
       de waarden in de reden kwam er een negatieve jaaropbrengst mét eenheid in
       de geserialiseerde module te staan, en dat is precies wat deze tak hoort
       te voorkomen — gemeten: de toets "een negatieve opbrengst per kWp levert
       GEEN opbrengst" sloeg daarop aan. */
    return geen(
      ZONSTATUS.ONHOUDBAAR,
      'de gegevens voor dit dak leveren een uitkomst op die buiten elke realistische grens valt. '
      + 'Dat wijst op een fout in de brongegevens en niet op een bijzonder dak.',
      {
        mag_toerekenen: mag ?? null, invoervorm,
        plat_m2: plat, schuin_m2: schuin, totaal_m2: totaal,
        buiten_grens: { dakoppervlak: totaal, specifieke_opbrengst: specifiek },
      },
    );
  }

  const bandbreedte = kwpBoven > kwpOnder * 1.05;

  /* -------------------------------------------------- 5 · de opbrengst */
  if (specifiek === null) {
    const uit = {
      berekeningsversie: BEREKENINGSVERSIE,
      status: ZONSTATUS.GEEN_OPBRENGST,
      waarom: opbrengst?.waarom
        || 'het stralingsmodel heeft voor dit dak geen opbrengst per kWp geleverd. Wij vullen dat '
        + 'niet met een vuistregel.',
      mag_toerekenen: mag ?? null,
      invoervorm,
      plat_m2: plat, schuin_m2: schuin, totaal_m2: totaal,
      bruikbaar_m2: bruikbaar, bruikbaar_onder_m2: bruikbaarOnder,
      kwp_onder: kwpOnder, kwp_boven: kwpBoven, kwp_getoond: kwpOnder,
      kwh_onder: null, kwh_boven: null, kwh_getoond: null,
      kwh_per_kwp_per_jaar: null,
      bandbreedte,
      getoonde_grens: GETOONDE_GRENS,
      aannames: AANNAMES,
      potentieel: potentieel({
        totaal_m2: totaal, bruikbaar_m2: bruikbaar, kwp_onder: kwpOnder, kwp_boven: kwpBoven,
      }),
    };
    return Object.freeze(uit);
  }

  const kwhOnder = kwpOnder * specifiek;
  const kwhBoven = (kwpOnder + (kwpBoven - kwpOnder) * AANNAMES.oostWestFactor.waarde) * specifiek;

  return Object.freeze({
    berekeningsversie: BEREKENINGSVERSIE,
    status: ZONSTATUS.GEREED,
    waarom: null,
    mag_toerekenen: mag ?? null,
    invoervorm,
    plat_m2: plat, schuin_m2: schuin, totaal_m2: totaal,
    bruikbaar_m2: bruikbaar, bruikbaar_onder_m2: bruikbaarOnder,
    kwp_onder: kwpOnder, kwp_boven: kwpBoven,
    /* HET KOPGETAL IS DE ONDERGRENS, en dat is een inhoudelijke keuze. Blad 1
       drukte de bovengrens af onder het woord "indicatief" terwijl blad 4 de
       ondergrens als kopgetal nam. Twee grootheden onder één naam is geen
       afronding maar een andere uitspraak; wie "indicatief" zegt, hoort niet
       op de gunstigste grens te gaan staan. De bovengrens blijft bestaan en
       hoort als bandbreedte in de tekst. */
    kwp_getoond: kwpOnder,
    kwh_onder: kwhOnder, kwh_boven: kwhBoven, kwh_getoond: kwhOnder,
    kwh_per_kwp_per_jaar: specifiek,
    bandbreedte,
    getoonde_grens: GETOONDE_GRENS,
    aannames: AANNAMES,
    potentieel: potentieel({
      totaal_m2: totaal, bruikbaar_m2: bruikbaar, kwp_onder: kwpOnder, kwp_boven: kwpBoven,
    }),
  });
}

/**
 * Haal de GETALLEN uit een uitkomst, met behoud van de gemeten oppervlakken.
 *
 * Voor de gevallen die een module vaststelt en de kern niet kan zien: een kas,
 * een glasdak, een dak waarvan het 3D-model geen vorm heeft kunnen afleiden, of
 * brongegevens die elkaar tegenspreken. Het oppervlak is daar gewoon gemeten —
 * en precies daarom moet het VELD de weigering dragen. Zonder deze stap leest
 * een afnemer de oppervlakken, rekent zelf verder en prijst panelen op een
 * glasdak; dat is dezelfde fout als bevinding 15, een verdieping lager.
 *
 * @param {object} basis   een eerdere uitkomst van `rekenZon()`
 * @param {string} waarom  waarom dit dak geen vermogen draagt
 * @param {object} [opties]
 * @param {boolean} [opties.oppervlak=true]  neem de gemeten oppervlakken mee
 *
 * `oppervlak: false` is voor het geval waarin het oppervlak zelf niet gemeten
 * maar AANGENOMEN is: bij `b3_extrusie = lod11_fallback` legt het 3D-model een
 * doosdeksel op het grondvlak, en dan is `opp_dak_plat` per definitie het
 * grondvlak. Op het gemeten kaspand ging het om 60.952 m²; dat doorgeven als
 * ware het een dakmeting is de fout die deze tak moet voorkomen.
 */
export function weigerDak(basis, waarom, { oppervlak = true } = {}) {
  return geen(ZONSTATUS.ONGESCHIKT, waarom, {
    mag_toerekenen: basis?.mag_toerekenen ?? null,
    invoervorm: oppervlak ? basis?.invoervorm : INVOERVORM.GEEN,
    plat_m2: oppervlak ? basis?.plat_m2 ?? null : null,
    schuin_m2: oppervlak ? basis?.schuin_m2 ?? null : null,
    totaal_m2: oppervlak ? basis?.totaal_m2 ?? null : null,
  });
}

/**
 * De kern op een dakoppervlak waarvan de SPLITSING niet bekend is.
 *
 * Voor afnemers die alleen een totaal oppervlak hebben — een handmatig
 * opgegeven dak, of een rapportage waarvan alleen de kenmerkregel beschikbaar
 * is. Zij rekent met dezelfde aannames en dezelfde versie, en zij markeert de
 * uitkomst als `ALLEEN_TOTAAL` zodat niemand aanneemt dat er geen schuin deel
 * is. Een tweede rekenregel is dit uitdrukkelijk NIET: hij roept `rekenZon()`
 * aan.
 */
export function rekenZonOpTotaal({ totaal_m2, kwh_per_kwp_per_jaar = null, waarom_vorm = null } = {}) {
  const uit = rekenZon({
    dak: { status: 'GEMETEN', waarde: { opp_dak_totaal_m2: totaal_m2 } },
    opbrengst: kwh_per_kwp_per_jaar == null
      ? null
      : { status: 'GEMETEN', waarde: { kwh_per_kwp_per_jaar } },
    toerekening: null,
    gemeten: 'GEMETEN',
  });
  if (!waarom_vorm) return uit;
  return Object.freeze({ ...uit, waarom_vorm: String(waarom_vorm) });
}
