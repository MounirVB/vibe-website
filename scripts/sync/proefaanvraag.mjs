/* ============================================================================
   SYNC — DE PROEFAANVRAAG EN HET NETWERKSURROGAAT
   ----------------------------------------------------------------------------
   Om te METEN wat omvalt als een bron wegvalt, moet de engine werkelijk
   draaien. Dat mag geen enkel verzoek naar buiten kosten, en het mag al
   helemaal geen bestaand adres van een bestaand persoon gebruiken.

   DIT BESTAND IS VOLLEDIG SYNTHETISCH EN ZEGT DAT OOK HARDOP.

     - Het adres is `Proefstraat 1` in Arnhem. Die straat bestaat daar niet;
       de gemeentecode 0202 is wél echt, omdat de engine de gemeente in het
       gecommitte register moet terugvinden. Een gemeentenaam is geen
       persoonsgegeven.
     - De BAG-, 3DBAG- en PVGIS-antwoorden hieronder zijn NAGEBOOTST. Zij
       dragen de VORM die in `bronnen.mjs` is vastgelegd en gemeten — CityJSON
       voor de 3DBAG, `features[].properties` voor de WFS, `outputs.totals.
       fixed.E_y` voor PVGIS — en GEEN gemeten waarden van een echt pand.
     - De getallen zijn rond en onmiskenbaar kunstmatig (600 m² dak, 1000 kWh
       per kWp). Wie ze in een rapportage terugziet, weet dat hij naar een
       proef kijkt en niet naar een meting.

   WAAROM HET SURROGAAT VIA `_zetHaalVoorTests` LOOPT. Dat injectiepunt staat
   al in `bronnen.mjs` en bestaat daar om dezelfde reden: de adapters raken het
   netwerk, en een meting die van PDOK afhangt is op een slechte dag rood
   zonder dat er iets kapot is. Wij maken dus geen tweede ingang.

   DE ENIGE ECHTE GEGEVENS die hier worden gebruikt, zijn de gecommitte
   registers onder `data/` — openbare gebiedsdata, geen persoonsgegevens.
   ========================================================================== */
import * as B from '../rapport/bronnen.mjs';
import { lokaleBronnen } from '../rapport/engine.mjs';

/** Het proefpand. Niet bestaand, met opzet herkenbaar. */
export const PROEF = {
  vbo_id: '0202010000000001',
  pand_id: '0202100000000001',
  gemeentecode: '0202',
  straat: 'Proefstraat',
  huisnummer: 1,
  postcode: '1234AB',
  plaats: 'Arnhem',
};

/** De aanvraag voor een pandrapportage. `synthetisch` reist mee tot in het rapport. */
export function proefAanvraag(over = {}) {
  return {
    vastgoedtype: 'bedrijfspand',
    straat: PROEF.straat,
    huisnummer: PROEF.huisnummer,
    postcode: PROEF.postcode,
    plaats: PROEF.plaats,
    synthetisch: true,
    ...over,
  };
}

/* De vier externe bronnen die de pandketen raakt, met het patroon waarmee hun
   verzoek te herkennen is. De patronen volgen de endpointconstanten in
   `bronnen.mjs`; staat daar een andere host, dan komt het verzoek hieronder
   bij `onbekend` terecht en dat is zichtbaar in plaats van stil. */
const ROUTES = [
  { bron: 'pdok_locatieserver', patroon: /locatieserver/ },
  { bron: 'pdok_bag_wfs', patroon: /bag\/wfs/ },
  { bron: 'drie_d_bag', patroon: /3dbag/ },
  { bron: 'pvgis', patroon: /jrc\.ec\.europa\.eu/ },
];

export const EXTERNE_PROEFBRONNEN = ROUTES.map((r) => r.bron);

function antwoord(body) {
  return { ok: true, status: 200, ct: 'application/json', body };
}

/* HTTP 503 en geen netwerkfout. Een 503 is wat een echte storing geeft, en de
   adapters behandelen een 5xx anders dan een transportfout: zij doen nog een
   tweede poging. Wie hier een verzonnen foutvorm neerzet, meet een pad dat in
   productie niet bestaat. */
const STORING = { ok: false, status: 503, fout: 'HTTP 503 (proefstoring)' };

const LIJF = {
  pdok_locatieserver: () => antwoord({
    response: {
      numFound: 1,
      docs: [{
        type: 'adres',
        /* `weergavenaam` is wat `adresmatch.mjs` beoordeelt; zonder dit veld
           wijst de matcher elke treffer af en meet de proef een lege keten in
           plaats van een volle. */
        weergavenaam: `${PROEF.straat} ${PROEF.huisnummer}, ${PROEF.postcode} ${PROEF.plaats}`,
        gemeentecode: PROEF.gemeentecode,
        gemeentenaam: 'Arnhem',
        provincienaam: 'Gelderland',
        adresseerbaarobject_id: PROEF.vbo_id,
        nummeraanduiding_id: '0202200000000001',
        postcode: PROEF.postcode,
        huisnummer: PROEF.huisnummer,
        straatnaam: PROEF.straat,
        woonplaatsnaam: PROEF.plaats,
        centroide_ll: 'POINT(5.9 51.98)',
      }],
    },
  }),

  pdok_bag_wfs: (url) => (/verblijfsobject/.test(url)
    ? antwoord({
      features: [{
        properties: {
          identificatie: PROEF.vbo_id,
          pandidentificatie: PROEF.pand_id,
          oppervlakte: 500,
          gebruiksdoel: 'industriefunctie',
          status: 'Verblijfsobject in gebruik',
          bouwjaar: 1996,
          openbare_ruimte: PROEF.straat,
          huisnummer: PROEF.huisnummer,
          postcode: PROEF.postcode,
          woonplaats: PROEF.plaats,
        },
      }],
    })
    : antwoord({
      features: [{
        properties: {
          identificatie: PROEF.pand_id,
          bouwjaar: 1996,
          status: 'Pand in gebruik',
          gebruiksdoel: 'industriefunctie',
          oppervlakte_min: 500,
          oppervlakte_max: 500,
          aantal_verblijfsobjecten: 1,
        },
      }],
    })),

  /* CityJSON en geen GeoJSON: de attributen hangen onder
     `feature.CityObjects[<uri>].attributes`, en de sleutel draagt het
     `NL.IMBAG.Pand.`-voorvoegsel. Beide zijn in fase 2 gemeten en staan zo in
     `bronnen.mjs::dak()`. */
  drie_d_bag: () => antwoord({
    metadata: { collection_version: 'proef' },
    feature: {
      CityObjects: {
        [`NL.IMBAG.Pand.${PROEF.pand_id}`]: {
          attributes: {
            b3_opp_dak_plat: 600,
            b3_opp_dak_schuin: 0,
            b3_dak_type: 'horizontal',
            b3_bouwlagen: 2,
            /* Dakhoogte en maaiveld apart, want de module trekt ze van elkaar
               af. Met alleen `b3_h_dak_50p` zou de proef een NAP-hoogte als
               gebouwhoogte meten. */
            b3_h_dak_50p: 33.5,
            b3_h_maaiveld: 25.3,
            b3_opp_grond: 620,
            b3_is_glas_dak: false,
            b3_kas_warenhuis: false,
            b3_kwaliteitsindicator: true,
            b3_extrusie: 'lod22',
            oorspronkelijkbouwjaar: 1996,
          },
        },
      },
    },
  }),

  pvgis: () => antwoord({
    inputs: { meteo_data: { radiation_db: 'PVGIS-SARAH3', year_min: 2005, year_max: 2023 } },
    outputs: { totals: { fixed: { E_y: 1000 } } },
  }),
};

/**
 * Het netwerksurrogaat. `uitval` is de bronsleutel die een storing geeft.
 *
 * `onbekend` vangt elk verzoek dat niet bij een van de vier bekende patronen
 * hoort. Dat is met opzet geen stille lege respons: een adapter die een nieuwe
 * host aanroept, moet hier opvallen, anders meet deze proef straks een keten
 * die in productie anders loopt.
 */
export function proefnetwerk({ uitval = null, onbekend = [] } = {}) {
  return async (url) => {
    const u = String(url);
    const route = ROUTES.find((r) => r.patroon.test(u));
    if (!route) {
      onbekend.push(u);
      return { ok: false, status: 0, fout: `het proefnetwerk kent deze URL niet: ${u}` };
    }
    if (route.bron === uitval) return STORING;
    return LIJF[route.bron](u);
  };
}

/**
 * De lokale registers, met één bestandsbron weggehaald.
 *
 * WAAROM DIT DE JUISTE MANIER IS OM EEN BESTANDSBRON TE LATEN WEGVALLEN.
 * Het alternatief is het bestand van schijf halen, en dat is in een
 * repository met tientallen werkbomen en meerdere sessies onaanvaardbaar:
 * een proef mag geen gecommit bewijsbestand aanraken. `lokaleBronnen()` geeft
 * een gewoon object terug, en `verzamelFeiten(aanvraag, bronnen)` accepteert
 * dat object — dus de uitval leeft alleen in het geheugen van deze proef.
 *
 * `leeg` houdt de VORM van het register intact (`{ per_gemeente: {} }`) en
 * niet `undefined`. Een bron die wegvalt, levert geen waarde; hij maakt de
 * engine niet stuk met een TypeError. Dat onderscheid is precies wat gemeten
 * moet worden.
 */
export function lokaleBronnenZonder(sleutels = []) {
  const bronnen = lokaleBronnen();
  for (const s of sleutels) {
    if (!Object.hasOwn(bronnen, s)) {
      throw new Error(
        `'${s}' is geen sleutel van lokaleBronnen(); bekend zijn ${Object.keys(bronnen).filter((k) => k !== '_hashes').join(', ')}`
      );
    }
    bronnen[s] = leegAls(bronnen[s]);
  }
  return bronnen;
}

function leegAls(waarde) {
  if (Array.isArray(waarde)) return [];
  if (waarde && typeof waarde === 'object') {
    const uit = {};
    for (const k of Object.keys(waarde)) {
      if (k === 'per_gemeente') uit[k] = {};
      else if (Array.isArray(waarde[k])) uit[k] = [];
    }
    return uit;
  }
  return null;
}

/** Zet het surrogaat aan, draai `fn`, en zet het netwerk daarna terug. */
export async function metProefnetwerk(opties, fn) {
  const onbekend = [];
  B._zetHaalVoorTests(proefnetwerk({ ...opties, onbekend }));
  try {
    return { uitkomst: await fn(), onbekende_verzoeken: onbekend };
  } finally {
    /* ALTIJD terugzetten, ook na een fout. Een proef die het netwerk
       vervangen laat staan, besmet elke volgende meting in dit proces — en
       dan meet de volgende aanroeper een storing die hij zelf niet heeft
       veroorzaakt. */
    B._zetHaalVoorTests(null);
  }
}
