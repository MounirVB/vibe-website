/* ============================================================================
   SYNTHETISCHE BRONLAAG — een belastingproef mag geen register belasten
   ----------------------------------------------------------------------------
   QA-04 eist letterlijk "geen belastingtest op externe bronnen". De bestaande
   `scripts/belastingproef.mjs` meet van buitenaf tegen een draaiende server,
   en die server bevraagt PDOK, de 3DBAG en PVGIS per rapportage vijf keer.
   Veertig rapportages zijn dus tweehonderd verzoeken aan registers van derden,
   en dat is precies wat niet mag.

   Deze module zet daar een LOKALE bronlaag tegenover, via het injectiepunt dat
   `scripts/rapport/bronnen.mjs` al heeft: `_zetHaalVoorTests()`. De engine,
   de modules, de opmaak, de hoogtemeting, de PDF, de poorten, de opslag en de
   adapters draaien daarmee ONGEWIJZIGD en volledig — alleen de vijf
   netwerkaanroepen komen uit deze functie.

   DRIE DINGEN DIE HIER MET OPZET ZO ZIJN.

   1. ELK ANTWOORD IS ANDERS. Een belastingproef die honderd keer hetzelfde
      pand doorrekent, meet een warme cache en een idempotentiegrendel. Daarom
      hangt elk gegeven — pand-identificatie, oppervlakte, bouwjaar,
      dakvlakken, hoogte, opbrengst — af van een MERKER die per aanvraag
      verschilt. Twee aanvragen leveren daardoor twee andere dataversies en
      twee andere documenten; `telVerschillende()` in `doorzet.mjs` rekent dat
      na en verklaart de meting ongeldig als dat niet zo is.

   2. EEN ONBEKENDE URL IS EEN FOUT, GEEN 404. Een stub die stilletjes 404
      antwoordt op een url die hij niet kent, maakt van een vergeten adapter
      een 'lege staat' — en dan meet de proef een rapportage zonder dak
      terwijl de echte keten er wel een heeft. Deze laag gooit.

   3. HET ADRES IS VERZONNEN EN DE PLAATS IS ECHT. `Synthetischelaan` bestaat
      in geen enkele gemeente; de gemeentecode moet wél in de lokale registers
      staan (netbeheerder, bestuurlijke gebieden, CBS-vestigingen), anders
      weigert de engine met 'de gemeente staat niet in het gemeenteregister' en
      meet de proef die weigering. Een gemeentenaam is geen persoonsgegeven.
   ========================================================================== */

/** Het merk dat in elk synthetisch gegeven zichtbaar is. */
export const MERK = 'synthetisch';

/** De gemeente waarop wordt gemeten. Moet in de lokale registers staan. */
export const GEMEENTE = {
  gemeentecode: '0202',
  gemeentenaam: 'Arnhem',
  provincienaam: 'Gelderland',
  /* Het basiscoördinaat. De merker komt in de zesde decimaal van de
     lengtegraad, zodat de PVGIS-aanroep hem terugvindt zonder dat er een
     tweede kanaal nodig is. */
  lon: 5.89,
  lat: 52.0,
};

export const STRAAT = 'Synthetischelaan';
export const POSTCODE = '6800SY';

/** De merker uit een lengtegraad terugrekenen. */
export function merkerUitLon(lon) {
  const n = Math.round((Number(lon) - GEMEENTE.lon) * 1_000_000);
  return Number.isFinite(n) ? n : 0;
}

/* HOOGSTE MERKER: 99.999, en dat is geen willekeurige grens.
   GEMETEN IN DEZE SESSIE. Met merkers van zes cijfers kwam elke rapportage uit
   op ONVOLDOENDE_DATA en werd alleen de Locatieserver aangeroepen. De oorzaak
   zit in `scripts/seo/lib/adresmatch.mjs`: `huisnummers()` leest uit een
   weergavenaam hoogstens VIJF cijfers (`\b(\d{1,5})…`), dus van huisnummer
   278207 houdt hij 27820 over. Het gevraagde nummer stond dan niet in de lijst
   en `beoordeelTreffer()` wees de treffer terecht af.

   Dat is precies de val waar deze proef op moet letten: alle eisen stonden op
   PASS terwijl er geen enkel rapport was gemaakt. Daarom weigert `profiel()`
   nu hard, en eist `doorzet.mjs` bovendien dat er geen ONVOLDOENDE_DATA
   uitkomt. */
export const MAX_MERKER = 99_999;

/** Het volledige synthetische profiel van één merker. */
export function profiel(merker) {
  const m = Math.max(1, Math.floor(Number(merker) || 1));
  if (m > MAX_MERKER) {
    throw new Error(
      `merker ${m} is groter dan ${MAX_MERKER}. Een huisnummer van zes cijfers wordt door ` +
      'huisnummers() in adresmatch.mjs op vijf cijfers afgekapt, waarna de adrestreffer ' +
      'wordt afgewezen en elke rapportage ONVOLDOENDE_DATA oplevert.'
    );
  }
  const zes = String(m % 1_000_000).padStart(6, '0');
  const plat = Number((300 + (m % 97) * 1.5).toFixed(2));
  const schuin = Number((80 + (m % 53) * 0.75).toFixed(2));
  return {
    merker: m,
    huisnummer: m,
    straat: STRAAT,
    postcode: POSTCODE,
    vbo_id: `0202010000${zes}`,
    pand_id: `0202100000${zes}`,
    coordinaat: `POINT(${(GEMEENTE.lon + m / 1_000_000).toFixed(6)} ${GEMEENTE.lat.toFixed(6)})`,
    oppervlakte_m2: 400 + (m % 1200),
    bouwjaar: 1960 + (m % 60),
    gebruiksdoel: m % 3 === 0 ? 'industriefunctie' : 'kantoorfunctie',
    aantal_verblijfsobjecten: 1,
    dak: {
      plat,
      schuin,
      grond: Number((plat + schuin + 40).toFixed(2)),
      h_dak: Number((12 + (m % 23)).toFixed(2)),
      h_maaiveld: 10,
    },
    opbrengst_kwh_per_kwp: 900 + (m % 61),
  };
}

const JSONOK = (body) => ({ ok: true, status: 200, ct: 'application/json', body });

/**
 * Bouwt de bronlaag.
 * @returns {{antwoord: Function, aanroepen: Array, telling: object, reset: Function}}
 */
export function maakSynthetischeBronnen({ vertragingMs = 0 } = {}) {
  const aanroepen = [];
  const telling = {
    locatieserver: 0, verblijfsobject: 0, pand: 0, driedbag: 0, pvgis: 0, onbekend: 0,
  };
  const gezien = new Set();

  async function antwoord(url) {
    aanroepen.push(url);
    if (vertragingMs > 0) await new Promise((k) => { setTimeout(k, vertragingMs); });
    const ontdaan = decodeURIComponent(String(url));

    /* 1 · PDOK Locatieserver */
    if (/\/locatieserver\//.test(ontdaan)) {
      telling.locatieserver += 1;
      const vraag = (ontdaan.match(/[?&]q=([^&]*)/) || [])[1] || '';
      const nummer = (vraag.match(/(\d{1,6})/) || [])[1];
      if (!nummer) return JSONOK({ response: { numFound: 0, docs: [] } });
      const p = profiel(nummer);
      gezien.add(p.merker);
      return JSONOK({
        response: {
          numFound: 1,
          docs: [{
            type: 'adres',
            /* De weergavenaam is het veld waarop `beoordeelTreffer()` matcht.
               Zonder straat, nummer én plaats erin wordt de treffer terecht
               afgewezen en meet de proef de weigering. */
            weergavenaam: `${p.straat} ${p.huisnummer}, ${p.postcode} ${GEMEENTE.gemeentenaam}`,
            adresseerbaarobject_id: p.vbo_id,
            nummeraanduiding_id: `0202200000${String(p.merker % 1_000_000).padStart(6, '0')}`,
            gemeentecode: GEMEENTE.gemeentecode,
            gemeentenaam: GEMEENTE.gemeentenaam,
            provincienaam: GEMEENTE.provincienaam,
            postcode: p.postcode,
            straatnaam: p.straat,
            huisnummer: p.huisnummer,
            woonplaatsnaam: GEMEENTE.gemeentenaam,
            centroide_ll: p.coordinaat,
          }],
        },
      });
    }

    /* 2 · PDOK BAG WFS — verblijfsobject en pand, onderscheiden op typeNames */
    if (/\/lv\/bag\/wfs\//.test(ontdaan)) {
      const id = (ontdaan.match(/<fes:Literal>(\d{16})<\/fes:Literal>/) || [])[1];
      const merker = id ? Number(id.slice(-6)) : 0;
      const p = profiel(merker);
      if (/typeNames=bag:verblijfsobject/.test(ontdaan)) {
        telling.verblijfsobject += 1;
        if (!id) return JSONOK({ features: [] });
        return JSONOK({
          features: [{
            properties: {
              identificatie: p.vbo_id,
              pandidentificatie: p.pand_id,
              oppervlakte: p.oppervlakte_m2,
              gebruiksdoel: p.gebruiksdoel,
              status: 'Verblijfsobject in gebruik',
              pandstatus: 'Pand in gebruik',
              bouwjaar: p.bouwjaar,
              openbare_ruimte: p.straat,
              huisnummer: p.huisnummer,
              huisletter: '',
              toevoeging: '',
              postcode: p.postcode,
              woonplaats: GEMEENTE.gemeentenaam,
            },
          }],
        });
      }
      if (/typeNames=bag:pand/.test(ontdaan)) {
        telling.pand += 1;
        if (!id) return JSONOK({ features: [] });
        return JSONOK({
          features: [{
            properties: {
              identificatie: p.pand_id,
              bouwjaar: p.bouwjaar,
              oorspronkelijkbouwjaar: p.bouwjaar,
              status: 'Pand in gebruik',
              gebruiksdoel: p.gebruiksdoel,
              oppervlakte_min: p.oppervlakte_m2,
              oppervlakte_max: p.oppervlakte_m2,
              aantal_verblijfsobjecten: p.aantal_verblijfsobjecten,
            },
          }],
        });
      }
      throw new Error(`de synthetische bronlaag kent deze WFS-laag niet: ${ontdaan.slice(0, 160)}`);
    }

    /* 3 · 3DBAG — CityJSON, attributen op feature.CityObjects */
    if (/api\.3dbag\.nl/.test(ontdaan)) {
      telling.driedbag += 1;
      const id = (ontdaan.match(/NL\.IMBAG\.Pand\.(\d{16})/) || [])[1];
      if (!id) return { ok: false, status: 404 };
      const p = profiel(Number(id.slice(-6)));
      return JSONOK({
        metadata: { collection_version: `${MERK}-0` },
        feature: {
          CityObjects: {
            [`NL.IMBAG.Pand.${p.pand_id}`]: {
              attributes: {
                b3_opp_dak_plat: p.dak.plat,
                b3_opp_dak_schuin: p.dak.schuin,
                b3_opp_grond: p.dak.grond,
                b3_dak_type: p.dak.schuin > p.dak.plat ? 'slanted' : 'horizontal',
                b3_h_dak_50p: p.dak.h_dak,
                b3_h_maaiveld: p.dak.h_maaiveld,
                b3_bouwlagen: 2,
                b3_is_glas_dak: false,
                b3_kas_warenhuis: false,
                b3_extrusie: 'standard',
                b3_kwaliteitsindicator: true,
                b3_nodata_fractie_ahn5: 0,
                oorspronkelijkbouwjaar: p.bouwjaar,
              },
            },
          },
        },
      });
    }

    /* 4 · PVGIS */
    if (/PVcalc/.test(ontdaan)) {
      telling.pvgis += 1;
      const lon = (ontdaan.match(/[?&]lon=([-\d.]+)/) || [])[1];
      const p = profiel(merkerUitLon(lon));
      return JSONOK({
        outputs: { totals: { fixed: { E_y: p.opbrengst_kwh_per_kwp } } },
        inputs: { meteo_data: { radiation_db: 'PVGIS-SARAH3', year_min: 2005, year_max: 2023 } },
      });
    }

    telling.onbekend += 1;
    throw new Error(
      `de synthetische bronlaag kent deze url niet: ${ontdaan.slice(0, 200)}. ` +
      'Stil 404 antwoorden zou van een vergeten adapter een valse lege staat maken.'
    );
  }

  return {
    antwoord,
    aanroepen,
    telling,
    get merkers() { return [...gezien]; },
    reset() {
      aanroepen.length = 0;
      gezien.clear();
      for (const k of Object.keys(telling)) telling[k] = 0;
    },
  };
}

/**
 * De aanvraag die bij een merker hoort — met een synthetisch contactpersoon.
 *
 * `.invalid` is bij RFC 2606 gereserveerd en kan dus NOOIT van een echt
 * persoon zijn. Dat is geen stijlkeuze: een belastingproef met een bestaand
 * e-mailadres in de body is een belastingproef die mail naar een vreemde kan
 * sturen zodra iemand de adapter op 'live' zet.
 */
export function synthetischeAanvraag(merker, merk = 'qa04') {
  const p = profiel(merker);
  return {
    vastgoedtype: p.gebruiksdoel === 'industriefunctie' ? 'logistiek' : 'kantoorpand',
    rol: 'eigenaar',
    straat: p.straat,
    huisnummer: String(p.huisnummer),
    plaats: GEMEENTE.gemeentenaam,
    naam: `Synthetische Aanvrager ${merk}-${p.merker}`,
    email: `qa-${merk}-${p.merker}@synthetisch.invalid`,
    /* GEEN CIJFERREEKS. Een synthetisch nummer van alleen nullen staat
       letterlijk in de xref-tabel van elke PDF (`0000000000 65535 f`), en dan
       meldt de restcontrole een lek dat er niet is — gemeten in deze sessie.
       Een tekst die onmogelijk een telefoonnummer is, kan ook onmogelijk
       toevallig in een bestand staan. */
    telefoon: 'synthetisch-geen-nummer',
    organisatie: `Synthetisch Testpand ${p.merker} BV`,
    doelstelling: `synthetische belastingproef ${merk} nummer ${p.merker}`,
  };
}
