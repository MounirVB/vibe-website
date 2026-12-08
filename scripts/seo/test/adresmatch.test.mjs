/* ============================================================================
   REGRESSIETESTSET — ADRESMATCH
   ----------------------------------------------------------------------------
   De gevallen hieronder komen uit de gemeten ketenbreuken, niet uit de
   fantasie. Elk geval heeft een datum en een herkomst, zodat later te zien is
   waarom de test bestaat.

   De eis die alle tests samen afdwingen: EEN ONJUISTE MATCH MAG NOOIT STIL
   DOORSTROMEN. Liever GEEN of AMBIGU dan een geldig ogend verkeerd adres.

   Draaien:  npm run test:seo
             node --test scripts/seo/test/
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beoordeelTreffer, UITKOMST, normaliseer, huisnummers, straatdeel } from '../lib/adresmatch.mjs';

/* Echte responsvorm van de PDOK Locatieserver, ingekort tot de velden die de
   beoordeling gebruikt. Gemeten 29 november 2026. */
const doc = (weergavenaam, gemeentecode, gemeentenaam) => ({ weergavenaam, gemeentecode, gemeentenaam, type: 'adres' });

/* ----------------------------------------------------------- hulpfuncties */

test('normaliseer haalt diakrieten en leestekens weg', () => {
  assert.equal(normaliseer('Súdwest-Fryslân'), 'sudwest fryslan');
  assert.equal(normaliseer("'s-Hertogenbosch"), 's hertogenbosch');
  assert.equal(normaliseer('Hengelo (O)'), 'hengelo o');
});

test('huisnummers leest het nummer, ook met toevoeging', () => {
  assert.deepEqual(huisnummers('Hazenweg 61, 7556BM Hengelo'), ['61', '7556']);
  assert.ok(huisnummers('Hazenweg 14-T001, Haaksbergen').includes('14'));
  assert.ok(huisnummers('Utrechtseweg 310 B46, Arnhem').includes('310'));
});

test('straatdeel knipt bij het eerste getal', () => {
  assert.equal(straatdeel('Hazenweg 61 Hengelo'), 'hazenweg');
  assert.equal(straatdeel('Van Beethovenstraat 2 Nijmegen'), 'van beethovenstraat');
});

/* ------------------------------------------------- de gemeten ketenbreuken */

test('GEMETEN BREUK: een niet-bestaand adres levert GEEN, niet een gokje', () => {
  /* 29-11-2026: "Dit Adres Bestaat Niet 999 Nergenshuizen" gaf numFound 177
     met als beste treffer "Vergeet mij niet 9, 4261CZ Wijk en Aalburg". Een
     resolver die docs[0] neemt, rapporteert dat als het adres. */
  const r = beoordeelTreffer(
    { plaats: 'Nergenshuizen', straat: 'Dit Adres Bestaat Niet', huisnummer: '999' },
    [
      doc('Vergeet mij niet 9, 4261CZ Wijk en Aalburg', '0874', 'Altena'),
      doc('Vergeet mij niet 11, 4261CZ Wijk en Aalburg', '0874', 'Altena'),
      doc('Vergeet mij niet 13, 4261CZ Wijk en Aalburg', '0874', 'Altena'),
    ],
    { numFound: 177 }
  );
  assert.equal(r.uitkomst, UITKOMST.GEEN);
  assert.match(r.waarom, /geen enkele past bij de vraag/);
});

test('GEMETEN BREUK: de verkeerde gemeente wordt afgewezen, niet geaccepteerd', () => {
  /* 29-11-2026: "Hazenweg 61 Amsterdam" gaf als beste treffer
     "Hazenweg 61, 2665CZ Bleiswijk" — andere gemeente EN andere netbeheerder.
     Zelfs als ALLE treffers in één gemeente zouden liggen, mag de verkeerde
     plaats niet doorglippen. */
  const r = beoordeelTreffer(
    { plaats: 'Amsterdam', straat: 'Hazenweg', huisnummer: '61' },
    [
      doc('Hazenweg 61, 2665CZ Bleiswijk', '1621', 'Lansingerland'),
      doc('Hazenweg 61, 7556BM Hengelo', '0164', 'Hengelo (O)'),
    ],
    { numFound: 635227 }
  );
  assert.equal(r.uitkomst, UITKOMST.GEEN);
  assert.ok(r.afgewezen.length > 0, 'de afgewezen treffers horen in de uitkomst te staan');
});

test('het juiste adres lost wél eenduidig op', () => {
  const r = beoordeelTreffer(
    { plaats: 'Hengelo', straat: 'Hazenweg', huisnummer: '61' },
    [
      doc('Hazenweg 61, 7556BM Hengelo', '0164', 'Hengelo (O)'),
      doc('Hazenweg 3-T01, Hengelo', '0164', 'Hengelo (O)'),
      doc('Hazenweg 121-T01, Hengelo', '0164', 'Hengelo (O)'),
    ],
    { numFound: 96447 }
  );
  assert.equal(r.uitkomst, UITKOMST.EXACT);
  assert.equal(r.treffer.gemeentenaam, 'Hengelo (O)');
});

test('"Hengelo (O)" in het register en "Hengelo" in de vraag horen bij elkaar', () => {
  const r = beoordeelTreffer({ plaats: 'Hengelo' }, [doc('Hengelo, Overijssel', '0164', 'Hengelo (O)')]);
  assert.equal(r.uitkomst, UITKOMST.EXACT);
});

/* -------------------------------------- de vastgoedgevallen uit de opdracht */

test('ambigue adreszoekopdracht: twee gemeenten geeft AMBIGU met kandidaten', () => {
  const r = beoordeelTreffer(
    { plaats: 'Bergen', straat: 'Dorpsstraat', huisnummer: '1' },
    [
      doc('Dorpsstraat 1, 1861KV Bergen', '0373', 'Bergen (NH)'),
      doc('Dorpsstraat 1, 5854AA Bergen', '0893', 'Bergen (L)'),
    ]
  );
  assert.equal(r.uitkomst, UITKOMST.AMBIGU);
  assert.equal(r.kandidaten.length, 2);
});

test('huisnummertoevoeging: 310 B46 vindt huisnummer 310', () => {
  const r = beoordeelTreffer(
    { plaats: 'Arnhem', straat: 'Utrechtseweg', huisnummer: '310' },
    [doc('Utrechtseweg 310 B46, 6812AR Arnhem', '0202', 'Arnhem')]
  );
  assert.equal(r.uitkomst, UITKOMST.EXACT);
});

test('verkeerd huisnummer in dezelfde straat wordt afgewezen', () => {
  /* Zonder huisnummercontrole levert een vraag om 61 een treffer op 3 op, en
     dat is een ander pand met een ander dak en een ander energielabel. */
  const r = beoordeelTreffer(
    { plaats: 'Hengelo', straat: 'Hazenweg', huisnummer: '61' },
    [doc('Hazenweg 3-T01, Hengelo', '0164', 'Hengelo (O)')]
  );
  assert.equal(r.uitkomst, UITKOMST.GEEN);
});

test('meerdere verblijfsobjecten op hetzelfde adres: ONVOLDOENDE_ZEKER, geen gok', () => {
  /* Een appartementencomplex geeft meerdere treffers op hetzelfde huisnummer
     met verschillende toevoegingen. Voor een gemeenteuitspraak is dat genoeg;
     voor een pandrapport niet. De uitkomst zegt dat, in plaats van te kiezen. */
  const r = beoordeelTreffer(
    { plaats: 'Amsterdam', straat: 'Kleiburg', huisnummer: '100' },
    [
      doc('Kleiburg 100-A, 1104 Amsterdam', '0363', 'Amsterdam'),
      doc('Kleiburg 100-B, 1104 Amsterdam', '0363', 'Amsterdam'),
      doc('Kleiburg 100-C, 1104 Amsterdam', '0363', 'Amsterdam'),
    ]
  );
  assert.equal(r.uitkomst, UITKOMST.ONVOLDOENDE_ZEKER);
  assert.ok(r.kandidaten.length >= 3);
});

test('geen enkele treffer met gemeentecode geeft GEEN', () => {
  const r = beoordeelTreffer({ plaats: 'Arnhem' }, [{ weergavenaam: 'iets zonder code' }]);
  assert.equal(r.uitkomst, UITKOMST.GEEN);
});

test('een lege trefferlijst geeft GEEN en werpt niet', () => {
  assert.equal(beoordeelTreffer({ plaats: 'Arnhem' }, []).uitkomst, UITKOMST.GEEN);
  assert.equal(beoordeelTreffer({ plaats: 'Arnhem' }, null).uitkomst, UITKOMST.GEEN);
});

/* ------------------------- de substringfout uit de acceptatiereview (BL) ---- */

test('ACCEPTATIEREVIEW: Ede matcht niet op Heemstede', () => {
  /* `'heemstede'.includes('ede')` is waar. De plaatstoets was een substring en
     gaf daarom EXACT op een adres in een andere provincie, met een andere
     netbeheerder. Een enumeratie over de 342 registernamen gaf 48 zulke paren,
     waarvan 30 over een provinciegrens. */
  const r = beoordeelTreffer(
    { plaats: 'Ede', straat: 'Zandvoortselaan', huisnummer: '1' },
    [doc('Zandvoortselaan 84A-1, 2106CS Heemstede', '0397', 'Heemstede')]
  );
  assert.equal(r.uitkomst, UITKOMST.GEEN);
});

test('ACCEPTATIEREVIEW: Oss matcht niet op Losser', () => {
  const r = beoordeelTreffer(
    { plaats: 'Oss', straat: 'Gronausestraat', huisnummer: '1' },
    [doc('Gronausestraat 1, 7581CC Losser', '0168', 'Losser')]
  );
  assert.equal(r.uitkomst, UITKOMST.GEEN);
});

test('maar Oss matcht WEL op Oss — geen valse afwijzing', () => {
  /* Een valse afwijzing is ook een defect: dan verdwijnt een legitieme
     aanvraag. Woordgrens is daarom het criterium en niet een minimumlengte;
     'Oss' is een echte gemeentenaam van drie letters. */
  const r = beoordeelTreffer(
    { plaats: 'Oss', straat: 'Gronausestraat', huisnummer: '1' },
    [doc('Gronausestraat 1, 5341 Oss', '0828', 'Oss')]
  );
  assert.equal(r.uitkomst, UITKOMST.EXACT);
});

test('samengestelde gemeentenamen blijven werken', () => {
  for (const [plaats, naam, code] of [
    ['Bergen op Zoom', 'Dorpsstraat 1, 4611 Bergen op Zoom', '0748'],
    ["'s-Hertogenbosch", "Markt 1, 5211 's-Hertogenbosch", '0796'],
    ['Súdwest-Fryslân', 'Marktstraat 1, 8601 Sudwest-Fryslan', '1900'],
  ]) {
    const r = beoordeelTreffer({ plaats, straat: naam.split(' 1,')[0], huisnummer: '1' }, [doc(naam, code, plaats)]);
    assert.equal(r.uitkomst, UITKOMST.EXACT, `${plaats} werd afgewezen op '${naam}'`);
  }
});

test('een straatnaam-fragment matcht niet: "weg" niet op "Hazenweg"', () => {
  const r = beoordeelTreffer(
    { plaats: 'Hengelo', straat: 'weg', huisnummer: '61' },
    [doc('Hazenweg 61, 7556BM Hengelo', '0164', 'Hengelo (O)')]
  );
  assert.equal(r.uitkomst, UITKOMST.GEEN);
});

/* ------------------------------------------------------ de harde eindregel */

test('EINDREGEL: geen enkel geval levert stil een verkeerde gemeente op', () => {
  /* Dit is de test die de klasse dekt in plaats van een geval. Elke vraag met
     een plaats die NIET in de treffer voorkomt, moet GEEN of AMBIGU geven —
     nooit EXACT. */
  const gevallen = [
    [{ plaats: 'Amsterdam', straat: 'Hazenweg', huisnummer: '61' }, [doc('Hazenweg 61, 2665CZ Bleiswijk', '1621', 'Lansingerland')]],
    [{ plaats: 'Rotterdam', straat: 'Dorpsstraat', huisnummer: '1' }, [doc('Dorpsstraat 1, 1861KV Bergen', '0373', 'Bergen (NH)')]],
    [{ plaats: 'Groningen', straat: 'Kleiburg', huisnummer: '100' }, [doc('Kleiburg 100-A, 1104 Amsterdam', '0363', 'Amsterdam')]],
    [{ plaats: 'Maastricht' }, [doc('Vergeet mij niet 9, 4261CZ Wijk en Aalburg', '0874', 'Altena')]],
    [{ plaats: 'Ede', straat: 'Zandvoortselaan', huisnummer: '1' }, [doc('Zandvoortselaan 84A-1, 2106CS Heemstede', '0397', 'Heemstede')]],
    [{ plaats: 'Oss', straat: 'Gronausestraat', huisnummer: '1' }, [doc('Gronausestraat 1, 7581CC Losser', '0168', 'Losser')]],
  ];
  for (const [vraag, docs] of gevallen) {
    const r = beoordeelTreffer(vraag, docs);
    assert.notEqual(
      r.uitkomst,
      UITKOMST.EXACT,
      `'${vraag.plaats}' kreeg EXACT op '${docs[0].weergavenaam}' — dat is een stille verkeerde match`
    );
  }
});
