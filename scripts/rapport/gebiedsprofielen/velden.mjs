/* ============================================================================
   GEBIEDSPROFIELEN · DE VELDEN EN DE DEKKINGSREGEL
   ----------------------------------------------------------------------------
   AREA-23. Eén veld van een gebiedsprofiel bestaat alleen wanneer het ZIJN
   NOEMER DRAAGT. Dat is niet een tweede dekkingsregel: de regel zelf wordt
   geïmporteerd uit `module-gebied.mjs`, waar hij al staat en waar hij al is
   getoetst. Deze laag doet er twee dingen bij die dat blad niet nodig had:

     1. Zij maakt de noemer MACHINELEESBAAR. Het blad zet "over 340 van de
        1.200 panden (28 %)" onder een getal; een profiel moet dat getal ook
        kunnen weigeren, kunnen samenvoegen en kunnen vergelijken, en dan is
        tekst niet genoeg.
     2. Zij maakt de OBJECTSOORT verplicht. Het blad telt alleen panden en kon
        het woord 'panden' daarom vast opschrijven. Een profiel telt panden,
        verblijfsobjecten, dakvlakken, installaties en terreinen, en dat is
        precies waar dubbeltelling ontstaat.

   ──────────────────── WAAROM DE OBJECTSOORT HET VERSCHIL MAAKT ─────────────
   GEMETEN OP 30 NOVEMBER 2026:

     · het proefvierkant van 500 × 500 m in Arnhem draagt 869 PANDEN en 836
       VERBLIJFSOBJECTEN. Er zijn dus panden zonder verblijfsobject — een
       schuur, een garage, een trafohuis. Wie aanneemt dat er altijd méér
       verblijfsobjecten dan panden zijn, zit hier al mis;
     · `bag:verblijfsobject` met woonplaats 'Arnhem' geeft 93.812
       verblijfsobjecten, en de gemeente Arnhem draagt in dezelfde bron
       93.276 panden. Twee getallen die op elkaar lijken, over twee andere
       objectsoorten in twee andere gebieden;
     · het eerste pand uit de 3DBAG-meting draagt `b3_n_vlakken: 2`. Eén pand
       is dus meer dan één dakvlak, en een telling van dakvlakken is nooit een
       telling van panden.

   Daarom: een getal mag alleen door een noemer van DEZELFDE objectsoort worden
   gedeeld. Een percentage van panden tegen verblijfsobjecten is geen
   afrondingskwestie maar een andere vraag.

   ──────────────────────────── DE LENINGEN ──────────────────────────────────
   `dekking()`   uit module-gebied.mjs — de regel zelf, inclusief de weigering
                 wanneer het deel groter is dan het geheel.
   `M2_PER_KWP`  uit module-gebied.mjs — de ENIGE aanname over paneelvlak in
                 deze repo. Hij wordt hier niet overgeschreven; wie hem
                 verschuift, verschuift hem voor het blad en het profiel
                 tegelijk, en dat is de bedoeling.
   ========================================================================== */
import { dekking as dekkingsregel, M2_PER_KWP } from '../module-gebied.mjs';
import { HERKOMST } from '../bronnen.mjs';
import { OBJECTSOORT, NOEMERWOORD, ROUTES } from './bronmeting.mjs';

export { M2_PER_KWP };

/* De vorm die `dekking()` oplevert. Staat deze zin er niet meer in, dan is de
   regel in module-gebied.mjs van vorm veranderd en mag deze laag niet stil
   doorgaan met een eigen tekst. */
const DEKKINGSVORM = / panden \(/;

/**
 * De dekkingsregel, met de objectsoort erbij.
 *
 * De beslissing — mag dit getal bestaan? — komt ONVERANDERD uit
 * `module-gebied.mjs`. Alleen het zelfstandig naamwoord wordt vervangen
 * wanneer de noemer geen panden telt, en dat gebeurt met een controle op de
 * vorm. Verandert die vorm, dan vervalt het veld met die reden in plaats van
 * dat hier een tweede tekst ontstaat die naast de eerste gaat leven.
 *
 * @returns {{ok:true, tekst:string, deel:number, heel:number, aandeel:number}
 *          |{ok:false, waarom:string}}
 */
export function dekkingMetSoort(deel, heel, objectsoort) {
  const woord = NOEMERWOORD[objectsoort];
  if (!woord) {
    return { ok: false, waarom: `'${objectsoort}' is geen bekende objectsoort` };
  }
  const tekst = dekkingsregel(deel, heel);
  if (!tekst) {
    /* De regel van het blad weigert drie dingen: geen getal, een noemer van
       nul of minder, en een deel dat groter is dan het geheel. Die drie
       redenen worden hier NIET nagebouwd maar benoemd. */
    return {
      ok: false,
      waarom:
        `de dekkingsregel van het gebiedsblad weigert dit getal (deel ${JSON.stringify(deel)}, ` +
        `noemer ${JSON.stringify(heel)}). Zonder noemer, met een noemer van nul of met een deel ` +
        'dat groter is dan het geheel bestaat er geen dekking, en dan vervalt het getal.',
    };
  }
  if (!DEKKINGSVORM.test(tekst)) {
    return {
      ok: false,
      waarom:
        'de dekkingsregel van module-gebied.mjs levert niet meer de vorm waarop deze laag rekent ' +
        `(gekregen: '${tekst}'). Het profiel schrijft geen eigen dekkingstekst; repareer de leen.`,
    };
  }
  return {
    ok: true,
    tekst: objectsoort === OBJECTSOORT.PAND ? tekst : tekst.replace(' panden (', ` ${woord} (`),
    deel,
    heel,
    aandeel: deel / heel,
  };
}

/* ============================================================== DE VELDEN */
/**
 * Het veldenboek van een gebiedsprofiel.
 *
 * `noemer_soort` is de objectsoort waartegen het veld wordt afgezet, en die is
 * niet altijd dezelfde als wat het veld telt: een som van grondvlak in m²
 * wordt afgezet tegen PANDEN, want de vraag is over hoeveel panden die som
 * loopt.
 *
 * `publiek` zegt of het veld buiten een klantrapport mag — op een SEO-pagina
 * of in een Authority-product. Dat recht komt niet hier vandaan maar uit
 * RECHTEN in `bronnen.mjs`, via de route; `publiek: false` hier is een extra
 * rem en nooit een vrijbrief.
 */
export const VELDEN = Object.freeze({
  panden_totaal: {
    titel: 'Panden in dit gebied',
    eenheid: 'panden',
    telt: OBJECTSOORT.PAND,
    noemer_soort: OBJECTSOORT.PAND,
    publiek: true,
    is_noemerveld: true,
  },
  verblijfsobjecten_totaal: {
    titel: 'Verblijfsobjecten in dit gebied',
    eenheid: 'verblijfsobjecten',
    telt: OBJECTSOORT.VERBLIJFSOBJECT,
    noemer_soort: OBJECTSOORT.VERBLIJFSOBJECT,
    publiek: true,
    is_noemerveld: true,
  },
  bouwjaar_klassen: {
    titel: 'Panden per bouwjaarklasse',
    eenheid: 'panden',
    telt: OBJECTSOORT.PAND,
    noemer_soort: OBJECTSOORT.PAND,
    publiek: true,
    verdeling: true,
  },
  gebruiksdoel_posten: {
    titel: 'Panden per gebruiksfunctie',
    eenheid: 'panden',
    telt: OBJECTSOORT.PAND,
    noemer_soort: OBJECTSOORT.PAND,
    publiek: true,
    verdeling: true,
    /* Eén pand kan meer dan één gebruiksdoel dragen — gemeten op het
       proefvierkant: 437 van 869 panden 'woonfunctie', 397 een LEGE tekst, en
       de rest twee tot vier functies in één veld. Een verdeling die hierop
       optelt, telt panden dubbel. Daarom mag dit veld NIET sluiten op het
       totaal, en dat staat hier zodat de controle het weet. */
    mag_overlappen: true,
  },
  grondvlak_som_m2: {
    titel: 'Grondvlak van de panden',
    eenheid: 'm²',
    telt: OBJECTSOORT.PAND,
    noemer_soort: OBJECTSOORT.PAND,
    publiek: true,
  },
  dakoppervlak_som_m2: {
    titel: 'Dakoppervlak van de panden',
    eenheid: 'm²',
    telt: OBJECTSOORT.PAND,
    noemer_soort: OBJECTSOORT.PAND,
    publiek: true,
  },
  dakoppervlak_plat_m2: {
    titel: 'Waarvan plat dak',
    eenheid: 'm²',
    telt: OBJECTSOORT.PAND,
    noemer_soort: OBJECTSOORT.PAND,
    publiek: true,
  },
  dakoppervlak_schuin_m2: {
    titel: 'Waarvan schuin dak',
    eenheid: 'm²',
    telt: OBJECTSOORT.PAND,
    noemer_soort: OBJECTSOORT.PAND,
    publiek: true,
  },
  dakvlakken_aantal: {
    titel: 'Dakvlakken',
    eenheid: 'dakvlakken',
    telt: OBJECTSOORT.DAKVLAK,
    noemer_soort: OBJECTSOORT.DAKVLAK,
    publiek: true,
    is_noemerveld: true,
  },
  zon_geinstalleerd_kwp: {
    titel: 'Opgesteld zonvermogen',
    eenheid: 'kWp',
    telt: OBJECTSOORT.INSTALLATIE,
    noemer_soort: OBJECTSOORT.INSTALLATIE,
    publiek: true,
  },
  zon_installaties: {
    titel: 'Zonne-installaties',
    eenheid: 'installaties',
    telt: OBJECTSOORT.INSTALLATIE,
    noemer_soort: OBJECTSOORT.INSTALLATIE,
    publiek: true,
    is_noemerveld: true,
  },
  terreinen_aantal: {
    titel: 'Bedrijventerreinen',
    eenheid: 'terreinen',
    telt: OBJECTSOORT.TERREIN,
    noemer_soort: OBJECTSOORT.TERREIN,
    publiek: true,
    is_noemerveld: true,
  },
  terrein_ha_bruto: {
    titel: 'Bruto oppervlak bedrijventerrein',
    eenheid: 'ha',
    telt: OBJECTSOORT.TERREIN,
    noemer_soort: OBJECTSOORT.TERREIN,
    publiek: true,
  },
  terrein_ha_netto: {
    titel: 'Netto oppervlak bedrijventerrein',
    eenheid: 'ha',
    telt: OBJECTSOORT.TERREIN,
    noemer_soort: OBJECTSOORT.TERREIN,
    publiek: true,
  },
  terrein_ha_uitgeefbaar: {
    titel: 'Uitgeefbaar oppervlak bedrijventerrein',
    eenheid: 'ha',
    telt: OBJECTSOORT.TERREIN,
    noemer_soort: OBJECTSOORT.TERREIN,
    publiek: true,
  },
});

const isGetal = (n) => typeof n === 'number' && Number.isFinite(n);

/** Een veld dat vervalt, met de reden. Dit is een WAARDE en geen fout. */
export function vervallen(waarom) {
  return Object.freeze({ vervallen: true, waarde: null, waarom: String(waarom || 'geen reden opgegeven') });
}

/**
 * Bouwt één veld van een profiel, of laat het vervallen met de reden.
 *
 * VIER EISEN, EN ALLE VIER ZIJN AL EENS EEN GAT GEWEEST in het gebiedsblad:
 *
 *   1. het veld bestaat in VELDEN — anders groeit het profiel met velden die
 *      geen enkele lezer kan plaatsen;
 *   2. de waarde is een eindig getal;
 *   3. de noemer bestaat, draagt de juiste objectsoort, en laat de
 *      dekkingsregel door;
 *   4. er is een ROUTE uit `bronmeting.mjs` én een methode in woorden. Een
 *      getal zonder route is niet reproduceerbaar; een getal zonder methode
 *      zegt niet waarover het gaat.
 */
export function maakVeld(sleutel, {
  waarde, noemer = null, route = null, methode = null,
  herkomst = HERKOMST.BEREKEND, peildatum = null, let_op = null,
} = {}) {
  const def = VELDEN[sleutel];
  if (!def) {
    return vervallen(`'${sleutel}' staat niet in het veldenboek van een gebiedsprofiel`);
  }
  if (!isGetal(waarde)) {
    return vervallen(`${def.titel}: er is geen getal gemeten (${JSON.stringify(waarde)})`);
  }
  if (!route || !ROUTES[route]) {
    return vervallen(
      `${def.titel}: '${route}' is geen gemeten route uit bronmeting.mjs. Een getal zonder route ` +
      'is niet na te meten.'
    );
  }
  if (!methode || !String(methode).trim()) {
    return vervallen(`${def.titel}: er staat geen methode bij, en dan zegt het getal niet waarover het gaat`);
  }
  if (!noemer || typeof noemer !== 'object') {
    return vervallen(
      `${def.titel}: er is geen noemer meegegeven. Elk getal in een gebiedsprofiel draagt over ` +
      'hoeveel objecten het gaat; zonder noemer vervalt het.'
    );
  }
  if (noemer.soort !== def.noemer_soort) {
    return vervallen(
      `${def.titel}: de noemer telt ${NOEMERWOORD[noemer.soort] || noemer.soort} en dit veld hoort ` +
      `tegen ${NOEMERWOORD[def.noemer_soort]} te worden afgezet. Een getal tegen de verkeerde ` +
      'objectsoort is geen aandeel maar een andere vraag.'
    );
  }
  const dek = dekkingMetSoort(noemer.geteld, noemer.van, def.noemer_soort);
  if (!dek.ok) {
    return vervallen(`${def.titel}: ${dek.waarom}`);
  }
  const r = ROUTES[route];
  return Object.freeze({
    vervallen: false,
    sleutel,
    titel: def.titel,
    waarde,
    eenheid: def.eenheid,
    noemer: Object.freeze({ geteld: noemer.geteld, van: noemer.van, soort: def.noemer_soort }),
    dekking: dek.tekst,
    aandeel: dek.aandeel,
    volledig: dek.deel === dek.heel,
    route,
    bron: r.bronnaam,
    methode: String(methode).trim(),
    herkomst,
    peildatum: peildatum || null,
    publiek: Boolean(def.publiek),
    let_op: let_op || null,
  });
}

/** Alle gevulde velden uit een profielveldenobject. */
export function gevuld(velden) {
  return Object.entries(velden || {}).filter(([, v]) => v && v.vervallen === false);
}

/** Alle vervallen velden, met hun reden. Een lege lijst is hier goed nieuws. */
export function vervallenVelden(velden) {
  return Object.entries(velden || {})
    .filter(([, v]) => v && v.vervallen === true)
    .map(([sleutel, v]) => ({ sleutel, waarom: v.waarom }));
}
