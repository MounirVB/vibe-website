/* ============================================================================
   BRONADAPTERS — TESTS OP DE LAAG DIE NOOIT GETOETST WERD
   ----------------------------------------------------------------------------
   Een mutatieharnas gaf een score van 31 %: 18 van de 26 mutaties overleefden.
   De oorzaak was geen slordigheid in de bestaande tests maar een GAT: de
   adapters raken het netwerk, en geen enkele test riep ze aan. Daardoor bleven
   onder meer deze mutaties groen:

     · het `NL.IMBAG.Pand.`-voorvoegsel weghalen uit `dak()`
     · de aftrek van `b3_h_maaiveld` weghalen (NAP-hoogte in het rapport)
     · `netbeheerder()` altijd `EENDUIDIG` laten teruggeven
     · `adres()` altijd matchkwaliteit `A` laten geven

   Elke test hieronder voedt de adapters met een nagebootst antwoord via
   `_zetHaalVoorTests`. Geen netwerk, dus geen rode suite op een slechte dag
   bij PDOK — en wél dekking op de plek waar de fouten zaten.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  _zetHaalVoorTests, adres, verblijfsobject, pand, dak, opbrengst,
  netbeheerder, adresUitBag, formelePlaats, STATUS, HERKOMST,
} from '../bronnen.mjs';

afterEach(() => _zetHaalVoorTests(null));

/** Een nagebootste bron die per URL-patroon antwoordt, en de aanroepen telt. */
function stub(kaart) {
  const aanroepen = [];
  _zetHaalVoorTests(async (url) => {
    aanroepen.push(url);
    for (const [patroon, antwoord] of kaart) {
      if (patroon.test(url)) return typeof antwoord === 'function' ? antwoord(url) : antwoord;
    }
    return { ok: false, status: 404 };
  });
  return aanroepen;
}

const JSONOK = (body) => ({ ok: true, status: 200, ct: 'application/json', body });

/* ====================================================================== dak */
describe('dak() — de 3DBAG', () => {
  const ATTR = {
    b3_opp_dak_plat: 657.64, b3_opp_dak_schuin: 142.74, b3_opp_grond: 788.4,
    b3_dak_type: 'slanted', b3_h_dak_50p: 45.15, b3_h_maaiveld: 25.36,
    b3_bouwlagen: null, b3_is_glas_dak: false, b3_extrusie: 'standard',
    b3_kwaliteitsindicator: true, oorspronkelijkbouwjaar: 1996,
  };
  const CITY = { feature: { CityObjects: { 'NL.IMBAG.Pand.x': { attributes: ATTR } } }, metadata: {} };

  test('de sleutel krijgt het NL.IMBAG.Pand.-voorvoegsel', async () => {
    /* Zonder dat geeft de 3DBAG HTTP 404, en dat belandde als "zit niet in de
       collectie" in het rapport — een valse lege staat. */
    const aanroepen = stub([[/.*/, JSONOK(CITY)]]);
    await dak('0202100000238191');
    assert.match(aanroepen[0], /NL\.IMBAG\.Pand\.0202100000238191/);
  });

  test('een id dat het voorvoegsel al heeft krijgt het niet twee keer', async () => {
    const aanroepen = stub([[/.*/, JSONOK(CITY)]]);
    await dak('NL.IMBAG.Pand.0202100000238191');
    assert.ok(!aanroepen[0].includes('NL.IMBAG.Pand.NL.IMBAG.Pand.'));
  });

  test('de hoogte is BOVEN MAAIVELD, niet boven NAP', async () => {
    stub([[/.*/, JSONOK(CITY)]]);
    const d = await dak('x');
    assert.equal(d.status, STATUS.GEMETEN);
    assert.equal(d.waarde.hoogte_boven_maaiveld_m, 19.8, '45,15 − 25,36 = 19,8');
    /* 45,15 wordt in drijvende komma net onder 45,15 opgeslagen, dus
       toFixed(1) geeft 45,1. Dat is de uitkomst, niet de bedoeling van de
       test: waar het om gaat is dat het NAP-getal apart blijft staan. */
    assert.equal(d.waarde.hoogte_dak_nap_m, 45.1);
  });

  test('zonder maaiveld geven wij liever geen hoogte dan een NAP-getal', async () => {
    stub([[/.*/, JSONOK({ feature: { CityObjects: { a: { attributes: { ...ATTR, b3_h_maaiveld: undefined } } } } })]]);
    const d = await dak('x');
    assert.equal(d.waarde.hoogte_boven_maaiveld_m, null);
  });

  test('404 betekent "niet in deze collectie", niet "geen dak"', async () => {
    stub([[/.*/, { ok: false, status: 404 }]]);
    const d = await dak('x');
    assert.equal(d.status, STATUS.ONBEKEND);
    assert.match(d.waarom, /betekent niet dat er geen dak is/);
  });

  test('de attributen staan op CityObjects, niet op features', async () => {
    /* De respons is CityJSON en geen GeoJSON. Een adapter die
       `features[0].properties` zoekt, concludeert "onbruikbaar". */
    stub([[/.*/, JSONOK({ features: [{ properties: ATTR }] })]]);
    const d = await dak('x');
    assert.equal(d.status, STATUS.ONBEKEND, 'een GeoJSON-vorm hoort niet stiekem te werken');
  });

  test('de kwaliteitsvlaggen worden gelezen', async () => {
    stub([[/.*/, JSONOK({ feature: { CityObjects: { a: { attributes: {
      ...ATTR, b3_extrusie: 'lod11_fallback', b3_kwaliteitsindicator: false,
      b3_kas_warenhuis: true, b3_nodata_fractie_ahn5: 1,
    } } } } })]]);
    const d = await dak('x');
    assert.equal(d.waarde.doosdeksel, true);
    assert.equal(d.waarde.kwaliteit_ok, false);
    assert.equal(d.waarde.kas, true);
    assert.equal(d.waarde.nodata_hoogte, true);
  });
});

/* ========================================================== verblijfsobject */
describe('verblijfsobject() — de brug naar het pand', () => {
  const VBO = {
    identificatie: '0202010000838007', pandidentificatie: '0202100000238191',
    oppervlakte: 1741, gebruiksdoel: 'kantoorfunctie', status: 'Verblijfsobject in gebruik',
    openbare_ruimte: 'Utrechtseweg', huisnummer: 310, huisletter: '', toevoeging: 'B01',
    postcode: '6812AR', woonplaats: 'Arnhem', bouwjaar: 1996,
  };

  test('geeft de pand-identificatie, de oppervlakte en het gebruiksdoel', async () => {
    stub([[/.*/, JSONOK({ features: [{ properties: VBO }] })]]);
    const v = await verblijfsobject('0202010000838007');
    assert.equal(v.status, STATUS.GEMETEN);
    assert.equal(v.waarde.pand_id, '0202100000238191');
    assert.equal(v.waarde.oppervlakte_m2, 1741);
    assert.equal(v.waarde.gebruiksdoel, 'kantoorfunctie');
  });

  test('bouwt de adresregel uit BAG-velden', async () => {
    stub([[/.*/, JSONOK({ features: [{ properties: VBO }] })]]);
    const v = await verblijfsobject('x');
    assert.equal(v.waarde.adresregel, 'Utrechtseweg 310-B01, 6812AR Arnhem');
  });

  test('gebruikt fes:Filter en niet cql_filter', async () => {
    const aanroepen = stub([[/.*/, JSONOK({ features: [{ properties: VBO }] })]]);
    await verblijfsobject('x');
    assert.match(decodeURIComponent(aanroepen[0]), /fes:Filter/);
    assert.ok(!/cql_filter/.test(aanroepen[0]), 'cql_filter wordt stil genegeerd door de dienst');
  });

  test('nul features is ONBEKEND en geen fout', async () => {
    stub([[/.*/, JSONOK({ features: [] })]]);
    const v = await verblijfsobject('x');
    assert.equal(v.status, STATUS.ONBEKEND);
  });
});

describe('adresUitBag()', () => {
  const gevallen = [
    [{ openbare_ruimte: 'Kerkstraat', huisnummer: 1, postcode: '1234AB', woonplaats: 'Arnhem' }, 'Kerkstraat 1, 1234AB Arnhem'],
    [{ openbare_ruimte: 'Kerkstraat', huisnummer: 1, huisletter: 'A', woonplaats: 'Arnhem' }, 'Kerkstraat 1A, Arnhem'],
    [{ openbare_ruimte: 'Kerkstraat', huisnummer: 1, toevoeging: '20', postcode: '1234AB', woonplaats: 'Arnhem' }, 'Kerkstraat 1-20, 1234AB Arnhem'],
    [{ openbare_ruimte: 'Kerkstraat', huisnummer: 1, huisletter: ' ', toevoeging: ' ' }, 'Kerkstraat 1'],
  ];
  for (const [in_, uit] of gevallen) {
    test(JSON.stringify(in_).slice(0, 60), () => assert.equal(adresUitBag(in_), uit));
  }
});

/* ================================================================ opbrengst */
describe('opbrengst() — PVGIS', () => {
  const PV = (ey) => JSONOK({
    outputs: { totals: { fixed: { E_y: ey } } },
    inputs: { meteo_data: { radiation_db: 'PVGIS-SARAH3', year_min: 2005, year_max: 2023 } },
  });

  test('alle aannames reizen mee, inclusief de modelversie', async () => {
    stub([[/.*/, PV(938.61)]]);
    const o = await opbrengst({ coordinaat: 'POINT(5.9 51.98)', hoek: 12 });
    assert.equal(o.status, STATUS.GEMETEN);
    assert.equal(o.waarde.aannames.hellingshoek_graden, 12);
    assert.equal(o.waarde.aannames.modelversie, 'PVGIS-SARAH3');
    assert.equal(o.waarde.aannames.jaren, '2005–2023');
    assert.equal(o.herkomst, HERKOMST.INDICATIEVE_SCHATTING);
  });

  test('de hoek gaat werkelijk mee in de aanroep', async () => {
    const aanroepen = stub([[/.*/, PV(900)]]);
    await opbrengst({ coordinaat: 'POINT(5.9 51.98)', hoek: 12 });
    assert.match(aanroepen[0], /angle=12/);
  });

  test('zonder coördinaat is er geen opbrengst', async () => {
    const o = await opbrengst({ coordinaat: null });
    assert.equal(o.status, STATUS.ONBEKEND);
  });

  test('een antwoord zonder E_y is FOUT en geen nul', async () => {
    stub([[/.*/, JSONOK({ outputs: {} })]]);
    const o = await opbrengst({ coordinaat: 'POINT(5.9 51.98)' });
    assert.equal(o.status, STATUS.FOUT);
  });
});

/* ==================================================================== adres */
describe('adres() — de geocoder', () => {
  const doc = (over = {}) => ({
    type: 'adres', weergavenaam: 'Teststraat 1, 1234AB Arnhem',
    adresseerbaarobject_id: '0202010000000001', gemeentecode: '0202',
    gemeentenaam: 'Arnhem', provincienaam: 'Gelderland', postcode: '1234AB',
    straatnaam: 'Teststraat', huisnummer: 1, woonplaatsnaam: 'Arnhem',
    centroide_ll: 'POINT(5.9 51.98)', ...over,
  });

  test('één eenduidige treffer geeft matchkwaliteit A', async () => {
    stub([[/.*/, JSONOK({ response: { numFound: 1, docs: [doc()] } })]]);
    const a = await adres({ straat: 'Teststraat', huisnummer: 1, plaats: 'Arnhem' });
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.matchkwaliteit, 'A');
  });

  test('meer adressen op hetzelfde huisnummer drukken de kwaliteit naar B', async () => {
    const docs = Array.from({ length: 5 }, (_, i) => doc({ huisnummertoevoeging: `B0${i}` }));
    stub([[/.*/, JSONOK({ response: { numFound: 5, docs } })]]);
    const a = await adres({ straat: 'Teststraat', huisnummer: 1, plaats: 'Arnhem' });
    assert.equal(a.matchkwaliteit, 'B', 'vijf treffers op hetzelfde nummer is geen klasse A');
    assert.equal(a.waarde.adressen_met_dit_huisnummer, 5);
  });

  test('een treffer in een andere plaats wordt GEWEIGERD', async () => {
    /* 'ede' zit in 'heemstede'. Zonder woordgrensmatching leverde dat een
       rapport over een pand in een andere provincie, met een andere
       netbeheerder. */
    stub([[/.*/, JSONOK({ response: { numFound: 1, docs: [doc({
      gemeentenaam: 'Heemstede', woonplaatsnaam: 'Heemstede', weergavenaam: 'Teststraat 1, 2106CS Heemstede',
    })] } })]]);
    const a = await adres({ straat: 'Teststraat', huisnummer: 1, plaats: 'Ede' });
    assert.equal(a.status, STATUS.ONBEKEND);
  });

  test('de weergavenaam van de geocoder komt NIET in de waarde', async () => {
    stub([[/.*/, JSONOK({ response: { numFound: 1, docs: [doc()] } })]]);
    const a = await adres({ straat: 'Teststraat', huisnummer: 1, plaats: 'Arnhem' });
    assert.ok(!('weergavenaam' in a.waarde) || a.waarde.weergavenaam === undefined,
      'de Locatieserver draagt geen licentie; zijn weergavenaam hoort niet door te reizen');
  });

  test('zonder enige vraag wordt er niet gezocht', async () => {
    const aanroepen = stub([[/.*/, JSONOK({ response: { numFound: 0, docs: [] } })]]);
    const a = await adres({});
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(aanroepen.length, 0, 'een lege vraag hoort de bron niet te belasten');
  });

  test('Den Haag wordt vertaald naar de formele naam', () => {
    assert.equal(formelePlaats('Den Haag'), "'s-Gravenhage");
    assert.equal(formelePlaats('den bosch'), "'s-Hertogenbosch");
    assert.equal(formelePlaats('Arnhem'), 'Arnhem');
    assert.equal(formelePlaats(undefined), undefined);
  });
});

/* ============================================================= netwerklaag */
describe('de netwerklaag', () => {
  test('HTTP 200 met HTML is een STORING, geen antwoord', async () => {
    /* Een proxy of onderhoudspagina gaf eerder "de BAG kent geen
       verblijfsobject met identificatie X" — een positieve bewering over een
       register dat niets heeft gezegd. */
    _zetHaalVoorTests(null);
    const echt = globalThis.fetch;
    globalThis.fetch = async () => new Response('<html>onderhoud</html>', {
      status: 200, headers: { 'content-type': 'text/html' },
    });
    try {
      const v = await verblijfsobject('x');
      assert.equal(v.status, STATUS.FOUT, 'een HTML-antwoord hoort FOUT te zijn');
      assert.ok(!/kent geen/.test(v.waarom), 'dit mag geen uitspraak over het register worden');
    } finally {
      globalThis.fetch = echt;
    }
  });

  test('een 5xx wordt één keer herhaald', async () => {
    let n = 0;
    _zetHaalVoorTests(null);
    const echt = globalThis.fetch;
    globalThis.fetch = async () => {
      n += 1;
      return new Response('{}', { status: 503, headers: { 'content-type': 'application/json' } });
    };
    try {
      await pand('x');
      assert.equal(n, 2, 'een tijdelijke storing verdient een tweede poging');
    } finally {
      globalThis.fetch = echt;
    }
  });
});

/* ============================================================ netbeheerder */
describe('netbeheerder() — de verdeling', () => {
  const reg = {
    bron: 'Netbeheerderregister',
    per_gemeente: {
      '0001': { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', aandeel_grootste: 100, verdeling: [{ label: 'Liander', aandeel: 100 }] },
      '0002': {
        netbeheerder: 'Enexis', zekerheid: 'VERDEELD', aandeel_grootste: 81.1,
        verdeling: [{ label: 'Enexis', aandeel: 81.1 }, { label: 'Liander', aandeel: 12.2 }, { label: 'Rendo', aandeel: 6.8 }],
      },
    },
  };

  test('een verdeelde gemeente levert ALLE netbeheerders', () => {
    /* Hier werd `nb.alternatieven` gelezen — een veld dat niet bestaat. In 31
       gemeenten stond daardoor één naam onder het label "Netbeheerders",
       naast de zin "wij kiezen er geen voor". */
    const n = netbeheerder('0002', reg);
    assert.equal(n.waarde.zekerheid, 'VERDEELD');
    assert.equal(n.waarde.alternatieven.length, 2);
    assert.deepEqual(n.waarde.alternatieven.map((a) => a.label), ['Liander', 'Rendo']);
    assert.equal(n.waarde.verdeling.length, 3);
  });

  test('een eenduidige gemeente heeft geen alternatieven', () => {
    const n = netbeheerder('0001', reg);
    assert.equal(n.waarde.zekerheid, 'EENDUIDIG');
    assert.equal(n.waarde.alternatieven.length, 0);
  });

  test('de zekerheidsklasse wordt NIET verzonnen', () => {
    const n = netbeheerder('0002', reg);
    assert.notEqual(n.waarde.zekerheid, 'EENDUIDIG');
  });

  test('een onbekende gemeente is ONBEKEND', () => {
    assert.equal(netbeheerder('9999', reg).status, STATUS.ONBEKEND);
  });
});
