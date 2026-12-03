/* ============================================================================
   ADRESKETEN — DE IDENTITEIT VAN EEN TREFFER (§10)
   ----------------------------------------------------------------------------
   Draaien:  node --test scripts/seo/test/adresketen-identiteit.test.mjs

   Deze toetsen horen bij de bevindingen 17, G-03, G-04 en G-13 van de
   acceptatiereview. Elk geval was vóór de reparatie AANTOONBAAR ROOD; de
   uitslag van die rode ronde staat in het reparatieverslag.

   DE REGEL DIE ZE SAMEN AFDWINGEN. Een vraag die niet op één adres uitkomt,
   krijgt geen antwoord maar een KEUZE. De server kiest niet. En een geldig
   adres wordt niet afgewezen omdat de beoordeling een veld niet kon
   vergelijken — ontbrekende data is geen negatieve data.

   WAAR DE FIXTUREWAARDEN VANDAAN KOMEN. Uitsluitend uit de `fl` die
   `scripts/rapport/bronnen.mjs` bij de Locatieserver opvraagt, met de
   gemeentecode/gemeentenaam-paren uit de bestaande, gemeten testsets
   (`adresmatch.test.mjs`, `bronnen.test.mjs`). Een fixture met een veld dat de
   bron niet levert, meet een fictie.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
/* Als NAAMRUIMTE, niet als losse namen: een nog niet bestaande export zou de
   hele module laten vallen met een SyntaxError, en dan faalt deze toetsenset
   als één onleesbaar blok in plaats van per geval. */
import * as adresmatch from '../lib/adresmatch.mjs';

const { beoordeelTreffer, UITKOMST } = adresmatch;

/**
 * Een doc zoals `fq=type:adres` hem levert, met alleen velden uit de `fl`.
 *
 * `huisletter` en `huisnummertoevoeging` staan er ALLEEN als ze een waarde
 * hebben: een Solr-veld zonder waarde komt niet mee in het antwoord. Dat
 * onderscheid — veld afwezig versus veld leeg — is precies wat de beoordeling
 * moet kunnen zien.
 */
function adresdoc({
  straat, nummer, letter, toev, postcode, plaats,
  gemeentecode, gemeente, provincie = 'Noord-Holland', vbo,
}) {
  const nummerdeel = `${nummer}${letter || ''}${toev ? `-${toev}` : ''}`;
  const d = {
    type: 'adres',
    weergavenaam: `${straat} ${nummerdeel}, ${postcode} ${plaats}`,
    straatnaam: straat,
    huisnummer: nummer,
    postcode,
    woonplaatsnaam: plaats,
    gemeentecode,
    gemeentenaam: gemeente,
    provincienaam: provincie,
    adresseerbaarobject_id: vbo,
    centroide_ll: 'POINT(4.89 52.37)',
  };
  if (letter) d.huisletter = letter;
  if (toev) d.huisnummertoevoeging = toev;
  return d;
}

const AMSTERDAM = { gemeentecode: '0363', gemeente: 'Amsterdam', plaats: 'Amsterdam' };

/* ===================================================== bevinding 17 · de keuze */
describe('bevinding 17 — een vraag zonder huisnummer mag niet stil gekozen worden', () => {
  /* GEMETEN FAALSCENARIO (reproductiestap): POST /adres met
     {"query":"1012AB Amsterdam"} en vier adressen op die postcode gaf
     `uitkomst: EXACT`, treffer Damstraat 1, klasse A, `kandidaten: []`. De
     ONVOLDOENDE_ZEKER-wacht hing achter `if (gevraagdNr && …)` en een vraag
     zonder huisnummer sloeg hem over. */
  const vier = [1, 3, 5, 7].map((n) => adresdoc({
    ...AMSTERDAM, straat: 'Damstraat', nummer: n, postcode: '1012AB',
    vbo: `036301000000000${n}`,
  }));

  test('vier adressen op één postcode geven ONVOLDOENDE_ZEKER met kandidaten', () => {
    const r = beoordeelTreffer({ plaats: 'Amsterdam', postcode: '1012AB' }, vier, { numFound: 4 });
    assert.equal(r.uitkomst, UITKOMST.ONVOLDOENDE_ZEKER, `er is stil gekozen: ${JSON.stringify(r).slice(0, 220)}`);
    assert.equal(r.reden, 'MEERDERE_RESULTATEN');
    assert.equal(r.kandidaten.length, 4, 'alle vier de adressen horen als keuze terug te gaan');
  });

  test('de treffer blijft meereizen — haal-geo.mjs leest hem voor de gemeente', () => {
    /* scripts/seo/haal-geo.mjs:177 leest `beoordeling.treffer` ook bij
       ONVOLDOENDE_ZEKER, want voor de vraag "in welke gemeente ligt deze
       plaats" is één gemeentecode genoeg. Die vorm mag niet wegvallen. */
    const r = beoordeelTreffer({ plaats: 'Amsterdam', postcode: '1012AB' }, vier);
    assert.ok(r.treffer, 'ONVOLDOENDE_ZEKER zonder treffer breekt de plaatsresolutie');
    for (const k of r.kandidaten) assert.equal(k.gemeentecode, '0363');
  });

  test('één adres op die postcode is wél eenduidig — geen valse keuze', () => {
    const r = beoordeelTreffer({ plaats: 'Amsterdam', postcode: '1012AB' }, [vier[0]]);
    assert.equal(r.uitkomst, UITKOMST.EXACT);
  });

  test('twee verblijfsobjecten op dezelfde adresregel blijven twee adressen', () => {
    /* De oude wacht vergeleek genormaliseerde WEERGAVENAMEN. Twee
       verblijfsobjecten met dezelfde adresregel vielen daarmee samen tot één
       adres, en dan koos de server alsnog. De identiteit is het
       adresseerbaarobject, niet de naam. */
    const a = adresdoc({ ...AMSTERDAM, straat: 'Kleiburg', nummer: 100, postcode: '1104LA', vbo: '0363010000011001' });
    const b = adresdoc({ ...AMSTERDAM, straat: 'Kleiburg', nummer: 100, postcode: '1104LA', vbo: '0363010000011002' });
    const r = beoordeelTreffer({ plaats: 'Amsterdam', straat: 'Kleiburg', huisnummer: '100' }, [a, b]);
    assert.equal(r.uitkomst, UITKOMST.ONVOLDOENDE_ZEKER);
    assert.equal(r.kandidaten.length, 2);
  });
});

describe('bevinding 17b — de PLAATS mag geen straatfilter worden', () => {
  /* `gevraagdeStraat` werd bij een ontbrekende straat afgeleid uit de plaats:
     `straatdeel(' Hengelo (O)')` gaf 'hengelo o'. De straatfilter werd daarmee
     een tweede plaatscontrole op de WEERGAVENAAM — en die wees een treffer af
     die via de GEMEENTENAAM wél bij de vraag hoorde. Een filter dat eruitziet
     als een controle maar een geldig adres weggooit, is twee defecten in één. */
  test('een vraag om de gemeentenaam vindt de treffer in die gemeente', () => {
    const r = beoordeelTreffer({ plaats: 'Hengelo (O)' }, [{
      type: 'adres', weergavenaam: 'Hengelo, Overijssel',
      gemeentecode: '0164', gemeentenaam: 'Hengelo (O)', provincienaam: 'Overijssel',
    }]);
    assert.equal(r.uitkomst, UITKOMST.EXACT, `de gemeentenaam werd als straatnaam gebruikt: ${r.waarom}`);
  });

  test('en de verkeerde plaats wordt nog steeds afgewezen', () => {
    const r = beoordeelTreffer({ plaats: 'Amsterdam' }, [{
      type: 'adres', weergavenaam: 'Hengelo, Overijssel',
      gemeentecode: '0164', gemeentenaam: 'Hengelo (O)', provincienaam: 'Overijssel',
    }]);
    assert.equal(r.uitkomst, UITKOMST.GEEN);
  });
});

/* ============================================ G-03 · de huisnummertoevoeging */
describe('G-03 — een gevraagde toevoeging gaat niet verloren', () => {
  const zonder = adresdoc({
    ...AMSTERDAM, straat: 'Kerkstraat', nummer: 14, postcode: '1017GB', vbo: '0363010000000014',
  });
  const met = adresdoc({
    ...AMSTERDAM, straat: 'Kerkstraat', nummer: 14, toev: 'T001', postcode: '1017GB', vbo: '0363010000000015',
  });

  test('"Kerkstraat 14-T001" krijgt geen EXACT op Kerkstraat 14', () => {
    /* GEMETEN FAALSCENARIO: `bronnen.mjs` zette de toevoeging WEL in de
       zoekvraag maar gaf hem NIET aan de beoordeling mee, en de beoordeling
       kende het begrip niet. Uitkomst was EXACT op het pand zonder T001. */
    const r = beoordeelTreffer(
      { plaats: 'Amsterdam', straat: 'Kerkstraat', huisnummer: '14', toevoeging: 'T001' },
      [zonder]
    );
    assert.notEqual(r.uitkomst, UITKOMST.EXACT, 'de toevoeging is stil weggevallen');
    assert.equal(r.uitkomst, UITKOMST.ONVOLDOENDE_ZEKER);
    assert.deepEqual(r.conflict, ['toevoeging']);
    assert.equal(r.kandidaten.length, 1, 'de gevonden treffer hoort als keuze terug te gaan, niet weggegooid');
  });

  test('de treffer die de toevoeging WEL draagt wordt eenduidig gekozen', () => {
    /* De tegenproof: de filter moet versmallen en niet alleen afwijzen.
       Zonder toevoegingvergelijking zijn dit twee passende adressen en is de
       uitkomst ONVOLDOENDE_ZEKER — een geldige vraag zonder antwoord. */
    const r = beoordeelTreffer(
      { plaats: 'Amsterdam', straat: 'Kerkstraat', huisnummer: '14', toevoeging: 'T001' },
      [zonder, met]
    );
    assert.equal(r.uitkomst, UITKOMST.EXACT);
    assert.equal(r.treffer.adresseerbaarobject_id, '0363010000000015');
  });

  test('een vraag ZONDER toevoeging wijst geen treffer af', () => {
    const r = beoordeelTreffer({ plaats: 'Amsterdam', straat: 'Kerkstraat', huisnummer: '14' }, [met]);
    assert.equal(r.uitkomst, UITKOMST.EXACT);
  });

  test('huisletter en toevoeging samen worden als één aanduiding vergeleken', () => {
    const letterEnToev = adresdoc({
      ...AMSTERDAM, straat: 'Kerkstraat', nummer: 14, letter: 'A', toev: 'T001',
      postcode: '1017GB', vbo: '0363010000000016',
    });
    const r = beoordeelTreffer(
      { plaats: 'Amsterdam', straat: 'Kerkstraat', huisnummer: '14', toevoeging: 'A-T001' },
      [letterEnToev]
    );
    assert.equal(r.uitkomst, UITKOMST.EXACT);
  });
});

/* ========================================================= G-04 · de postcode */
describe('G-04 — de postcode wordt vergeleken', () => {
  const damstraat5 = adresdoc({
    ...AMSTERDAM, straat: 'Damstraat', nummer: 5, postcode: '1012AB', vbo: '0363010000000005',
  });

  test('"Damstraat 5 9999ZZ Amsterdam" krijgt geen EXACT op 1012AB', () => {
    /* GEMETEN FAALSCENARIO: de postcode zat in de zoekvraag en werd daarna in
       de hele keten nergens meer VERGELEKEN. Uitkomst EXACT, klasse A, met een
       andere postcode dan gevraagd. */
    const r = beoordeelTreffer(
      { plaats: 'Amsterdam', straat: 'Damstraat', huisnummer: '5', postcode: '9999ZZ' },
      [damstraat5]
    );
    assert.notEqual(r.uitkomst, UITKOMST.EXACT, 'een niet-kloppende postcode gaf EXACT');
    assert.equal(r.uitkomst, UITKOMST.ONVOLDOENDE_ZEKER);
    assert.deepEqual(r.conflict, ['postcode']);
    assert.equal(r.kandidaten.length, 1, 'het gevonden adres hoort als keuze terug te gaan');
  });

  test('de gevraagde postcode kiest tussen twee treffers op hetzelfde nummer', () => {
    /* DE VORM, niet het register: de Locatieserver geeft op een fuzzy vraag
       treffers die alleen in postcode verschillen. Wat deze toets vastlegt is
       dat de GEVRAAGDE postcode de keuze maakt, in plaats van de volgorde
       waarin de bron de treffers zet. */
    const a = adresdoc({ ...AMSTERDAM, straat: 'Kerkstraat', nummer: 1, postcode: '1017GB', vbo: '0363010000000101' });
    const b = adresdoc({ ...AMSTERDAM, straat: 'Kerkstraat', nummer: 1, postcode: '1012AB', vbo: '0363010000000102' });
    const r = beoordeelTreffer(
      { plaats: 'Amsterdam', straat: 'Kerkstraat', huisnummer: '1', postcode: '1012AB' },
      [a, b]
    );
    assert.equal(r.uitkomst, UITKOMST.EXACT);
    assert.equal(r.treffer.adresseerbaarobject_id, '0363010000000102');
  });

  test('een postcode met een spatie is dezelfde postcode', () => {
    const r = beoordeelTreffer(
      { plaats: 'Amsterdam', straat: 'Damstraat', huisnummer: '5', postcode: '1012 ab' },
      [damstraat5]
    );
    assert.equal(r.uitkomst, UITKOMST.EXACT);
  });

  test('een treffer ZONDER postcodeveld wordt niet afgewezen maar krijgt een voorbehoud', () => {
    /* Valkuil: een ontbrekend veld als negatief lezen. De Locatieserver laat
       een leeg veld weg; dan is de postcode ONGETOETST en dat is iets anders
       dan onjuist. De treffer blijft geldig, met het voorbehoud erbij. */
    const zonderPostcode = {
      type: 'adres', weergavenaam: 'Damstraat 5, Amsterdam',
      straatnaam: 'Damstraat', huisnummer: 5, woonplaatsnaam: 'Amsterdam',
      gemeentecode: '0363', gemeentenaam: 'Amsterdam', provincienaam: 'Noord-Holland',
      adresseerbaarobject_id: '0363010000000005',
    };
    const r = beoordeelTreffer(
      { plaats: 'Amsterdam', straat: 'Damstraat', huisnummer: '5', postcode: '1012AB' },
      [zonderPostcode]
    );
    assert.equal(r.uitkomst, UITKOMST.EXACT);
    assert.deepEqual(r.voorbehouden, ['postcode']);
  });
});

/* ====================================================== G-13 · het huisnummer */
describe('G-13 — postcodecijfers zijn geen huisnummer', () => {
  const damstraat5 = adresdoc({
    ...AMSTERDAM, straat: 'Damstraat', nummer: 5, postcode: '1012AB', vbo: '0363010000000005',
  });

  test('"Damstraat 1012" krijgt geen EXACT op Damstraat 5', () => {
    /* GEMETEN FAALSCENARIO: `huisnummers('Damstraat 5, 1012AB Amsterdam')`
       geeft ['5','1012'] — de vier cijfers van de postcode worden als tweede
       huisnummer gelezen. De vergelijking stond op die vrije weergavenaam in
       plaats van op het geregistreerde veld `huisnummer`. */
    const r = beoordeelTreffer({ plaats: 'Amsterdam', straat: 'Damstraat', huisnummer: '1012' }, [damstraat5]);
    assert.equal(r.uitkomst, UITKOMST.GEEN, `nummer 1012 kreeg het pand op nummer 5: ${JSON.stringify(r).slice(0, 200)}`);
    assert.equal(r.reden, 'ADRES_ONGELDIG');
  });

  test('het geregistreerde huisnummer gaat voor een nummer in de straatnaam', () => {
    /* 'Plein 1944' is een straatnaam met een jaartal erin. Wie het nummer uit
       de weergavenaam leest, vindt 1944 een huisnummer. */
    const plein = {
      type: 'adres', weergavenaam: 'Plein 1944 12, 6511JA Nijmegen',
      straatnaam: 'Plein 1944', huisnummer: 12, postcode: '6511JA', woonplaatsnaam: 'Nijmegen',
      gemeentecode: '0268', gemeentenaam: 'Nijmegen', provincienaam: 'Gelderland',
      adresseerbaarobject_id: '0268010000000012',
    };
    const vraag = { plaats: 'Nijmegen', straat: 'Plein 1944' };
    assert.equal(beoordeelTreffer({ ...vraag, huisnummer: '1944' }, [plein]).uitkomst, UITKOMST.GEEN);
    assert.equal(beoordeelTreffer({ ...vraag, huisnummer: '12' }, [plein]).uitkomst, UITKOMST.EXACT);
  });

  test('zonder geregistreerd huisnummer blijft de weergavenaam de terugval', () => {
    /* `haal-geo.mjs` vraagt een kleinere `fl` op, zonder `huisnummer`. Die
       aanroeper mag niet stilvallen; de terugval leest de weergavenaam, maar
       zonder de postcode erin. */
    const alleenNaam = {
      type: 'adres', weergavenaam: 'Hazenweg 61, 7556BM Hengelo',
      gemeentecode: '0164', gemeentenaam: 'Hengelo (O)', provincienaam: 'Overijssel',
    };
    const vraag = { plaats: 'Hengelo', straat: 'Hazenweg' };
    assert.equal(beoordeelTreffer({ ...vraag, huisnummer: '61' }, [alleenNaam]).uitkomst, UITKOMST.EXACT);
    assert.equal(beoordeelTreffer({ ...vraag, huisnummer: '7556' }, [alleenNaam]).uitkomst, UITKOMST.GEEN);
  });
});

/* ============================================ §10 · de gevallen hebben codes */
describe('§10 — geen zoekresultaat en een ongeldig adres zijn twee gevallen', () => {
  test('geen enkele treffer heet GEEN_RESULTAAT', () => {
    const r = beoordeelTreffer({ plaats: 'Arnhem', straat: 'Utrechtseweg', huisnummer: '310' }, []);
    assert.equal(r.uitkomst, UITKOMST.GEEN);
    assert.equal(r.reden, 'GEEN_RESULTAAT');
  });

  test('wel treffers maar geen passende heet ADRES_ONGELDIG', () => {
    /* 29-11-2026 gemeten: een onzinvraag gaf HTTP 200 met 177 treffers, beste
       'Vergeet mij niet 9, Wijk en Aalburg'. Dat is een ander geval dan "de
       bron vond niets", en een voorkant moet dat kunnen zien zonder de vrije
       tekst van `waarom` te lezen. */
    const r = beoordeelTreffer(
      { plaats: 'Nergenshuizen', straat: 'Dit Adres Bestaat Niet', huisnummer: '999' },
      [adresdoc({
        straat: 'Vergeet mij niet', nummer: 9, postcode: '4261CZ', plaats: 'Wijk en Aalburg',
        gemeentecode: '0874', gemeente: 'Altena', provincie: 'Noord-Brabant', vbo: '0874010000000009',
      })],
      { numFound: 177 }
    );
    assert.equal(r.uitkomst, UITKOMST.GEEN);
    assert.equal(r.reden, 'ADRES_ONGELDIG');
  });

  test('meerdere gemeenten heet MEERDERE_RESULTATEN', () => {
    const r = beoordeelTreffer({ plaats: 'Bergen', straat: 'Dorpsstraat', huisnummer: '1' }, [
      adresdoc({ straat: 'Dorpsstraat', nummer: 1, postcode: '1861KV', plaats: 'Bergen', gemeentecode: '0373', gemeente: 'Bergen (NH)', vbo: '0373010000000001' }),
      adresdoc({ straat: 'Dorpsstraat', nummer: 1, postcode: '5854AA', plaats: 'Bergen', gemeentecode: '0893', gemeente: 'Bergen (L)', provincie: 'Limburg', vbo: '0893010000000001' }),
    ]);
    assert.equal(r.uitkomst, UITKOMST.AMBIGU);
    assert.equal(r.reden, 'MEERDERE_RESULTATEN');
  });

  test('de drie codes van deze laag zijn drie VERSCHILLENDE waarden', () => {
    /* Een vocabulaire waarin twee gevallen dezelfde code dragen, onderscheidt
       niets. Daarom de telling en niet alleen de losse gelijkheden. */
    assert.equal(new Set(['GEEN_RESULTAAT', 'ADRES_ONGELDIG', 'MEERDERE_RESULTATEN']).size, 3);
    for (const code of ['GEEN_RESULTAAT', 'ADRES_ONGELDIG', 'MEERDERE_RESULTATEN']) {
      assert.equal(adresmatch.REDEN?.[code], code, `het vocabulaire kent '${code}' niet`);
    }
  });

  test('EXACT draagt geen reden — het is geen van de zeven gevallen', () => {
    const r = beoordeelTreffer({ plaats: 'Amsterdam', straat: 'Damstraat', huisnummer: '5' }, [
      adresdoc({ ...AMSTERDAM, straat: 'Damstraat', nummer: 5, postcode: '1012AB', vbo: '0363010000000005' }),
    ]);
    assert.equal(r.uitkomst, UITKOMST.EXACT);
    assert.equal(r.reden, undefined);
  });
});
