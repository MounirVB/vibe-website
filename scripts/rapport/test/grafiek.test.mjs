/* ============================================================================
   DATAVISUALISATIE — TESTS
   ----------------------------------------------------------------------------
   Deze tests zijn overwegend NEGATIEF. Dat een functie een string teruggeeft,
   bewijst niets: een grafiek kan er prima uitzien en tóch een verkeerde
   verhouding, een onleesbare fontmaat of een kapotte SVG opleveren. De vier
   dingen die hier echt worden bewezen:

     1. DE SCHAAL. Een reeks 0 / 1 / 1000 past binnen het kader en de
        verhouding is exact 1 : 1000. Eén waarde geeft geen deling door nul.
     2. DE WEIGERING. Leeg, alles nul, negatief, NaN, Infinity, een label dat
        ontbreekt, een onbekend niveau: geen grafiek, en een reden die de
        module kan afdrukken.
     3. DE ESCAPE. Een label met < > & " ' breekt de SVG niet, ook niet in een
        attribuut.
     4. DE PRINTGRENZEN. Geen fontmaat onder 7 pt, maten in millimeter, en een
        grafiek die niet op een blad past gooit in plaats van stil te
        verdwijnen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  staafGrafiek, gestapeldeStaaf, donut, tijdlijn, kansenMatrix, kpiRij,
  keurReeks, keurKpis, keurFasen, keurMatrix,
  balkLengtes, getalNl, breekTekst, hoogteUitSvg, ptMm, esc,
  MIN_PT, MAX_HOOGTE_MM, MAX_SEGMENTEN, MAX_KPI, KLEUR, STANDAARD_BREEDTE_MM,
} from '../design/grafiek.mjs';

const PT = 25.4 / 72;

/* ------------------------------------------------------------- hulpmiddelen */
const rechthoeken = (svg) => [...String(svg).matchAll(
  /<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/g,
)].map((m) => ({ x: +m[1], y: +m[2], breedte: +m[3], hoogte: +m[4] }));

const fontmaten = (svg) => [...String(svg).matchAll(/font-size="([\d.]+)"/g)].map((m) => +m[1]);

const maat = (svg, naam) => {
  const m = new RegExp(`${naam}="([\\d.]+)mm"`).exec(String(svg));
  return m ? Number(m[1]) : null;
};

const ariaVan = (svg) => /aria-label="([^"]*)"/.exec(String(svg))?.[1] ?? null;

/** Dezelfde geldige invoer voor alle zes vormen, met een vrij te kiezen label. */
function alleGrafieken(label = 'Zuidelijk dakvlak') {
  return [
    ['staafGrafiek', staafGrafiek({
      titel: label, eenheid: 'm²',
      reeksen: [{ label, waarde: 1200 }, { label: 'Noord', waarde: 310 }],
    })],
    ['gestapeldeStaaf', gestapeldeStaaf({
      titel: label, eenheid: 'm²',
      delen: [{ label, waarde: 800 }, { label: 'Obstakels', waarde: 400 }],
    })],
    ['donut', donut({
      titel: label, eenheid: 'kWh',
      delen: [{ label, waarde: 60 }, { label: 'Inkoop', waarde: 40 }],
      kern: { waarde: 100, eenheid: 'MWh', label },
    })],
    ['tijdlijn', tijdlijn({
      titel: label,
      fasen: [{ label, periode: 'Q1 2027', status: 'loopt', toelichting: label }],
    })],
    ['kansenMatrix', kansenMatrix({
      titel: label,
      cellen: [{ label, impact: 'hoog', haalbaarheid: 'hoog' }],
    })],
    ['kpiRij', kpiRij({ kpis: [{ waarde: 1200, eenheid: 'm²', label, toelichting: label }] })],
  ];
}

/* ====================================================== 1 · DE SCHAAL */
describe('schaalberekening', () => {
  test('0, 1 en 1000 passen in het kader en houden hun verhouding', () => {
    const l = balkLengtes([0, 1, 1000], 120);
    assert.equal(l[0], 0);
    assert.equal(l[2], 120, 'de grootste waarde vult het kader exact');
    assert.ok(l.every((x) => x >= 0 && x <= 120), `buiten het kader: ${JSON.stringify(l)}`);
    assert.equal(l[2] / l[1], 1000, 'de verhouding 1 : 1000 moet exact blijven');
    /* Bewust GEEN minimale zichtbare staaf: 1 van 1000 is 0,12 mm. Zodra hier
       een ondergrens in komt, liegt de grafiek over de verhouding. */
    assert.equal(l[1], 0.12);
  });

  test('een reeks met één waarde deelt niet door nul', () => {
    assert.deepEqual(balkLengtes([42], 90), [90]);
    assert.deepEqual(balkLengtes([0.5], 90), [90]);
  });

  test('een gestapelde staaf schaalt op de SOM, niet op het maximum', () => {
    assert.deepEqual(balkLengtes([1, 1], 100, 2), [50, 50]);
    assert.deepEqual(balkLengtes([3, 1], 100, 4), [75, 25]);
    /* Zonder noemer zou [1,1] twee staven van 100 mm geven — juist voor een
       staafgrafiek, fout voor een stapel. */
    assert.deepEqual(balkLengtes([1, 1], 100), [100, 100]);
  });

  test('NaN, Infinity en een negatieve waarde komen nooit in een lengte terecht', () => {
    for (const slecht of [NaN, Infinity, -Infinity, -5, 'veel', null, undefined, '', '5', true]) {
      assert.throws(() => balkLengtes([1, slecht], 100), /geen hoeveelheid/,
        `${String(slecht)} werd geaccepteerd`);
    }
  });

  test('null wordt geen staaf van nul', () => {
    /* `Number(null)` is 0. Werd dat geaccepteerd, dan tekende een ontbrekende
       meting een staaf van nul en las die als 'gemeten: niets'. */
    assert.throws(() => balkLengtes([null], 100), /geen hoeveelheid/);
    assert.equal(staafGrafiek({ reeksen: [{ label: 'A', waarde: null }] }), null);
    assert.match(keurReeks([{ label: 'A', waarde: null }]).waarom, /ontbrekende waarde is geen nul/);
  });

  test('een lengte of noemer van nul is een aanroepfout', () => {
    assert.throws(() => balkLengtes([1], 0), /positief eindig getal/);
    assert.throws(() => balkLengtes([1], NaN), /positief eindig getal/);
    assert.throws(() => balkLengtes([1], 100, 0), /noemer/);
    assert.throws(() => balkLengtes([], 100), /geen waarden/);
  });

  test('de getekende staven blijven binnen de SVG', () => {
    const svg = staafGrafiek({ reeksen: [{ label: 'A', waarde: 0 }, { label: 'B', waarde: 1 }, { label: 'C', waarde: 1000 }], breedteMm: 120 });
    const W = maat(svg, 'width');
    assert.equal(W, 120);
    for (const r of rechthoeken(svg)) {
      assert.ok(r.x + r.breedte <= W + 0.002, `staaf loopt tot ${r.x + r.breedte} op ${W} mm`);
    }
    /* Een waarde van nul krijgt GEEN staaf: een rechthoek van nul breedte is
       in de PDF alsnog een haarlijn van een kwart millimeter. */
    assert.equal(rechthoeken(svg).length, 2);
  });
});

/* ============================================= 2 · DE WEIGERING (negatief) */
describe('keurReeks weigert elk geval waarin een grafiek zou liegen', () => {
  const gevallen = [
    ['een lege reeks', [], /geen waarden/],
    ['alles nul', [{ label: 'A', waarde: 0 }, { label: 'B', waarde: 0 }], /alle waarden zijn nul/],
    ['een negatieve waarde', [{ label: 'Teruglevering', waarde: -3 }], /negatief/],
    ['NaN', [{ label: 'A', waarde: NaN }], /geen eindig getal/],
    ['Infinity', [{ label: 'A', waarde: Infinity }], /geen eindig getal/],
    ['een waarde die geen getal is', [{ label: 'A', waarde: 'veel' }], /geen eindig getal/],
    ['een ontbrekend label', [{ waarde: 10 }], /zonder label/],
    ['een leeg label', [{ label: '   ', waarde: 10 }], /zonder label/],
    ['een ontbrekende waarde', [{ label: 'A', waarde: null }], /ontbrekende waarde is geen nul/],
    ['een lege waarde', [{ label: 'A', waarde: '' }], /ontbrekende waarde is geen nul/],
  ];

  for (const [naam, reeksen, reden] of gevallen) {
    test(`${naam} geeft ok:false met een reden`, () => {
      const k = keurReeks(reeksen);
      assert.equal(k.ok, false);
      assert.match(k.waarom, reden);
    });

    test(`${naam} geeft null in plaats van een grafiek`, () => {
      assert.equal(staafGrafiek({ reeksen }), null);
      assert.equal(gestapeldeStaaf({ delen: reeksen }), null);
      assert.equal(donut({ delen: reeksen }), null);
    });
  }

  test('de reden noemt de staaf waar het aan ligt, zodat een lege staat hem kan noemen', () => {
    const k = keurReeks([{ label: 'Opbrengst zuid', waarde: -1 }]);
    assert.match(k.waarom, /Opbrengst zuid/);
  });

  test('nul is toegestaan zolang niet álles nul is', () => {
    const k = keurReeks([{ label: 'A', waarde: 0 }, { label: 'B', waarde: 7 }]);
    assert.equal(k.ok, true, k.waarom);
    assert.equal(k.max, 7);
    assert.equal(k.som, 7);
  });

  test(`boven ${MAX_SEGMENTEN} segmenten weigert een stapel en een donut, een staafgrafiek niet`, () => {
    const veel = Array.from({ length: MAX_SEGMENTEN + 1 }, (_, i) => ({ label: `D${i}`, waarde: i + 1 }));
    assert.match(keurReeks(veel, { maxDelen: MAX_SEGMENTEN }).waarom, /segmenten/);
    assert.equal(gestapeldeStaaf({ delen: veel }), null);
    assert.equal(donut({ delen: veel }), null);
    assert.ok(typeof staafGrafiek({ reeksen: veel }) === 'string',
      'een staafgrafiek heeft geen kleurenreeks nodig en mag wel langer worden');
  });
});

/* =================================================== 3 · DE ESCAPE (negatief) */
describe('tekst van buiten mag de SVG niet breken', () => {
  const VIJANDIG = `Dak <b>"noord"</b> & 'zuid' 5 < 10`;

  for (const [naam, svg] of alleGrafieken(VIJANDIG)) {
    test(`${naam} escapet elk teken`, () => {
      assert.ok(typeof svg === 'string', `${naam} gaf geen SVG`);
      assert.ok(!svg.includes('<b>'), 'de ruwe tag staat in het document');
      assert.ok(!svg.includes('</b>'), 'de ruwe sluittag staat in het document');
      assert.ok(svg.includes('&lt;b&gt;'), 'de tag is niet ge-escapet');
      assert.ok(svg.includes('&amp;'), 'de ampersand is niet ge-escapet');
      /* Een `<` gevolgd door iets anders dan een tagnaam of een slash betekent
         dat er ruwe tekst in de opmaak is beland. */
      assert.equal(/<(?![/a-z])/.exec(svg), null, 'er staat een losse < in de opmaak');
    });

    test(`${naam} escapet ook binnen het aria-label`, () => {
      const aria = ariaVan(svg);
      assert.ok(aria, `${naam} heeft geen aria-label`);
      /* Zou het aanhalingsteken niet ge-escapet zijn, dan had het attribuut
         hier al afgebroken en stond &quot; niet in de vangst. */
      assert.ok(aria.includes('&quot;'), `aria-label brak af: ${aria}`);
      assert.ok(aria.includes('&#39;'), 'het enkele aanhalingsteken is niet ge-escapet');
    });

    test(`${naam} drukt nooit NaN of undefined af`, () => {
      assert.equal(/NaN|undefined/.exec(svg), null);
    });
  }

  test('esc() dekt alle vijf tekens', () => {
    assert.equal(esc(`<&">'`), '&lt;&amp;&quot;&gt;&#39;');
    assert.equal(esc(null), '');
  });
});

/* ============================================ 4 · DE PRINTGRENZEN */
describe('printgrenzen', () => {
  for (const [naam, svg] of alleGrafieken()) {
    test(`${naam} gebruikt geen fontmaat onder ${MIN_PT} pt`, () => {
      const maten = fontmaten(svg);
      assert.ok(maten.length > 0, `${naam} heeft geen enkele tekst`);
      for (const mm of maten) {
        assert.ok(mm / PT >= MIN_PT, `${mm} mm is ${(mm / PT).toFixed(2)} pt en dus onleesbaar in druk`);
      }
    });

    test(`${naam} is in millimeter geschaald en de viewBox loopt mee`, () => {
      const w = maat(svg, 'width');
      const h = maat(svg, 'height');
      assert.ok(w > 0 && h > 0);
      assert.ok(svg.includes(`viewBox="0 0 ${w} ${h}"`),
        `viewBox hoort gelijk te zijn aan ${w} ${h}; één gebruikerseenheid moet één millimeter zijn`);
      assert.equal(hoogteUitSvg(svg), h);
    });

    test(`${naam} draagt een titel en een rol voor wie hem niet ziet`, () => {
      assert.ok(svg.includes('role="img"'));
      assert.ok(/<title>.+<\/title>/.test(svg));
    });

    test(`${naam} bevat geen script en geen externe verwijzing`, () => {
      assert.equal(/<script|xlink:href|href=|url\(/.exec(svg), null);
    });
  }

  test('ptMm weigert een maat onder de ondergrens', () => {
    assert.throws(() => ptMm(6.9), /onder de printondergrens/);
    assert.throws(() => ptMm(0), /onder de printondergrens/);
    assert.throws(() => ptMm(NaN), /onder de printondergrens/);
    /* Naar boven afgerond, anders staat 7 pt als 6,998 pt in het document. */
    assert.ok(ptMm(7) / PT >= 7);
  });

  test('een grafiek die niet op een blad past, GOOIT in plaats van te verdwijnen', () => {
    const veel = Array.from({ length: 40 }, (_, i) => ({ label: `Rij ${i}`, waarde: i + 1 }));
    assert.throws(() => staafGrafiek({ reeksen: veel }), new RegExp(`past niet op een blad.*${MAX_HOOGTE_MM} mm`));
    assert.throws(() => staafGrafiek({ reeksen: veel }), /Splits hem in de module/);
  });

  test('een onzinnige breedte is een aanroepfout, geen lege grafiek', () => {
    const reeksen = [{ label: 'A', waarde: 1 }];
    for (const breed of ['breed', 0, -10, NaN, null]) {
      assert.throws(() => staafGrafiek({ reeksen, breedteMm: breed }), /positief eindig getal in millimeter/,
        `breedteMm ${String(breed)} werd geaccepteerd`);
    }
  });

  test('een breedte waarop geen staaf meer past, gooit met de maten erbij', () => {
    assert.throws(() => staafGrafiek({ reeksen: [{ label: 'A', waarde: 1 }], eenheid: 'm²', breedteMm: 30 }),
      /staaf over/);
  });
});

/* ====================================================== Nederlandse getallen */
describe('getallen in het Nederlands', () => {
  test('punt als duizendtal, komma als decimaalteken', () => {
    assert.equal(getalNl(1000), '1.000');
    assert.equal(getalNl(1234567), '1.234.567');
    assert.equal(getalNl(1234.5, 1), '1.234,5');
    assert.equal(getalNl(0.5), '0,5');
  });

  test('de automatische decimaalkeuze maakt van 0,04 geen 0,0', () => {
    assert.equal(getalNl(0.04), '0,04');
    assert.equal(getalNl(2.5), '2,5');
    assert.equal(getalNl(1234.56), '1.235');
    assert.equal(getalNl(12), '12');
  });

  test('een niet-eindig of ontbrekend getal levert null en nooit de tekst NaN of een nul', () => {
    for (const slecht of [NaN, Infinity, -Infinity, 'veel', undefined, null, '', {}, []]) {
      assert.equal(getalNl(slecht), null, `${JSON.stringify(slecht) ?? String(slecht)} gaf tekst`);
    }
  });

  test('de staafgrafiek drukt het Nederlandse getal af, niet 1000', () => {
    const svg = staafGrafiek({ reeksen: [{ label: 'Dak', waarde: 1000 }], eenheid: 'm²' });
    assert.ok(svg.includes('1.000 m²'), svg);
    assert.ok(!/>1000</.test(svg));
  });
});

/* ========================================================= staafGrafiek */
describe('staafGrafiek', () => {
  test('hoogteMm is een minimum: de rijen rekken op, de inhoud wordt niet afgekapt', () => {
    const reeksen = [{ label: 'A', waarde: 1 }, { label: 'B', waarde: 2 }];
    const krap = staafGrafiek({ reeksen });
    const ruim = staafGrafiek({ reeksen, hoogteMm: 60 });
    assert.ok(maat(ruim, 'height') >= 60);
    assert.ok(maat(krap, 'height') < maat(ruim, 'height'));
    /* Een te kleine hoogte mag de grafiek niet inkrimpen tot onleesbaar. */
    const geperst = staafGrafiek({ reeksen, hoogteMm: 2 });
    assert.ok(maat(geperst, 'height') >= maat(krap, 'height'));
  });

  test('een te lang label wordt afgekapt en loopt niet over de staaf heen', () => {
    const svg = staafGrafiek({
      reeksen: [{ label: 'Zuidelijk dakvlak boven het expeditiegedeelte van de hal', waarde: 10 }],
      breedteMm: 120,
    });
    assert.ok(svg.includes('…'), 'het label is niet ingekort');
  });

  test('de standaardbreedte is de binnenbreedte van een blad', () => {
    assert.equal(maat(staafGrafiek({ reeksen: [{ label: 'A', waarde: 1 }] }), 'width'), STANDAARD_BREEDTE_MM);
  });

  test('een eigen kleur gaat voor, anders geeft de reeksvolgorde de kleur van die POSITIE', () => {
    const svg = staafGrafiek({ reeksen: [{ label: 'A', waarde: 1, kleur: KLEUR.warn }, { label: 'B', waarde: 2 }] });
    assert.ok(svg.includes(`fill="${KLEUR.warn}"`), 'de opgegeven kleur is niet gebruikt');
    /* De tweede staaf krijgt REEKSKLEUREN[1] en niet [0]: de kleur hangt aan de
       positie in de reeks, zodat dezelfde reeks in twee grafieken dezelfde
       kleuren houdt ook als er één een eigen kleur heeft. */
    assert.ok(svg.includes(`fill="${KLEUR.ink}"`), 'de tweede staaf volgt de reeksvolgorde niet');
    assert.ok(!svg.includes(`fill="${KLEUR.blauw}"`));
  });
});

/* ====================================================== gestapeldeStaaf */
describe('gestapeldeStaaf', () => {
  test('de segmenten sluiten op elkaar aan en eindigen exact op de kaderrand', () => {
    const svg = gestapeldeStaaf({
      delen: [{ label: 'A', waarde: 1 }, { label: 'B', waarde: 1 }, { label: 'C', waarde: 1 }],
      breedteMm: 100,
    });
    const balken = rechthoeken(svg).filter((r) => r.hoogte === 8.5); // 8,5 mm is de staafdikte
    assert.equal(balken.length, 3);
    assert.equal(balken[0].x, 0);
    const laatste = balken[2];
    assert.equal(laatste.x + laatste.breedte, 100, 'er blijft een naad of een overschot aan de rechterrand');
    for (let i = 1; i < balken.length; i += 1) {
      assert.equal(balken[i].x, balken[i - 1].x + balken[i - 1].breedte, 'naad tussen twee segmenten');
    }
  });

  test('de verdeling gaat over de som: twee gelijke delen zijn elk de helft', () => {
    const svg = gestapeldeStaaf({ delen: [{ label: 'A', waarde: 7 }, { label: 'B', waarde: 7 }], breedteMm: 100 });
    const balken = rechthoeken(svg).filter((r) => r.hoogte === 8.5);
    assert.equal(balken[0].breedte, 50);
    assert.equal(balken[1].breedte, 50);
    assert.ok(svg.includes('50%'));
  });

  test('een deel van nul krijgt geen segment maar wél een legendaregel', () => {
    const svg = gestapeldeStaaf({ delen: [{ label: 'Bruikbaar', waarde: 10 }, { label: 'Schaduw', waarde: 0 }] });
    assert.equal(rechthoeken(svg).filter((r) => r.hoogte === 8.5).length, 1);
    assert.ok(svg.includes('Schaduw'), 'nul is een uitkomst en hoort in de legenda');
    assert.ok(svg.includes('0%'));
  });

  test('het totaal staat erbij, want de som draagt de betekenis', () => {
    const svg = gestapeldeStaaf({ delen: [{ label: 'A', waarde: 800 }, { label: 'B', waarde: 400 }], eenheid: 'm²' });
    assert.ok(svg.includes('totaal: 1.200 m²'), svg);
  });
});

/* ================================================================= donut */
describe('donut', () => {
  const ringen = (svg) => [...String(svg).matchAll(/<circle[^>]*stroke-dasharray/g)].length;

  test('één segment van 100% tekent een hele ring zonder boogmathematiek', () => {
    const svg = donut({ delen: [{ label: 'Eigen opwek', waarde: 42 }] });
    assert.equal(ringen(svg), 1);
    assert.ok(svg.includes('100%'));
  });

  test('een deel van nul tekent geen streep maar staat in de legenda', () => {
    const svg = donut({ delen: [{ label: 'A', waarde: 10 }, { label: 'B', waarde: 0 }] });
    assert.equal(ringen(svg), 1);
    assert.ok(svg.includes('>B<') || svg.includes('B</text>'));
  });

  test('het kerngetal staat in het midden en in het Nederlands', () => {
    const svg = donut({
      delen: [{ label: 'A', waarde: 1 }],
      kern: { waarde: 12500, eenheid: 'kWh', label: 'per jaar' },
    });
    assert.ok(svg.includes('12.500'));
    assert.ok(svg.includes('per jaar'));
  });

  test('een kerngetal dat geen eindig getal is, levert géén donut', () => {
    const delen = [{ label: 'A', waarde: 1 }];
    assert.equal(donut({ delen, kern: { waarde: NaN } }), null);
    assert.equal(donut({ delen, kern: { waarde: Infinity } }), null);
    assert.equal(donut({ delen, kern: {} }), null);
    assert.match(keurKpis([{ waarde: NaN }], { labelVerplicht: false }).waarom, /geen eindig getal/);
  });

  test('een kerngetal dat niet in de ring past, gooit in plaats van over de ring te lopen', () => {
    assert.throws(() => donut({
      delen: [{ label: 'A', waarde: 1 }],
      kern: { waarde: '123456789012345678901234567890' },
      breedteMm: 80,
    }), /past bij 7 pt niet in een gat/);
  });

  test('een al opgemaakte tekst mag als kerngetal, want die draagt zijn eigen voorbehoud', () => {
    const svg = donut({ delen: [{ label: 'A', waarde: 1 }], kern: { waarde: '> 2.000', label: 'ondergrens' } });
    assert.ok(svg.includes('&gt; 2.000'));
  });
});

/* ============================================================== tijdlijn */
describe('tijdlijn', () => {
  test('een onbekende status wordt geweigerd en niet stil als gepland getekend', () => {
    const fasen = [{ label: 'Oplevering', status: 'klaar' }];
    assert.equal(tijdlijn({ fasen }), null);
    const k = keurFasen(fasen);
    assert.equal(k.ok, false);
    assert.match(k.waarom, /Oplevering/);
    assert.match(k.waarom, /gereed, loopt, gepland/);
  });

  test('geen fasen en een fase zonder label leveren geen tijdlijn', () => {
    assert.equal(tijdlijn({ fasen: [] }), null);
    assert.equal(tijdlijn({ fasen: [{ periode: 'Q1' }] }), null);
    assert.match(keurFasen([]).waarom, /geen fasen/);
    assert.match(keurFasen([{ periode: 'Q1' }]).waarom, /zonder label/);
  });

  test('een fase zonder status is gepland, en de drie statussen krijgen hun eigen kleur', () => {
    const svg = tijdlijn({
      fasen: [
        { label: 'Opname', status: 'gereed', periode: '2026' },
        { label: 'Bouw', status: 'loopt', periode: '2027' },
        { label: 'Uitbreiding', periode: '2028' },
      ],
    });
    assert.ok(svg.includes(KLEUR.live), 'gereed hoort groen te zijn');
    assert.ok(svg.includes(KLEUR.blauw), 'loopt hoort blauw te zijn');
    assert.ok(svg.includes(KLEUR.slate400), 'gepland hoort grijs te zijn');
    assert.ok(svg.includes('afgerond') && svg.includes('loopt') && svg.includes('gepland'));
  });

  test('een lange toelichting wordt over regels verdeeld in plaats van het kader uit te lopen', () => {
    const lang = 'Deze fase vraagt een netaanvraag bij de netbeheerder en een constructieve toets van het dak, '
      + 'en loopt daarom door tot het volgende kwartaal.';
    const svg = tijdlijn({ fasen: [{ label: 'Voorbereiding', toelichting: lang }], breedteMm: 120 });
    const regels = [...svg.matchAll(/<text[^>]*>/g)].length;
    assert.ok(regels >= 3, `de toelichting staat op één regel (${regels} tekstregels)`);
  });
});

/* ========================================================= kansenmatrix */
describe('kansenMatrix', () => {
  const kansen = [
    { label: 'Zonnepanelen', impact: 'hoog', haalbaarheid: 'hoog' },
    { label: 'Batterij', impact: 'hoog', haalbaarheid: 'midden' },
    { label: 'Warmtepomp', impact: 'laag', haalbaarheid: 'laag' },
  ];

  test('negen cellen, ongeacht hoeveel kansen er zijn', () => {
    const svg = kansenMatrix({ cellen: kansen });
    assert.equal(rechthoeken(svg).length, 9);
  });

  test('de cel rechtsboven is het advies en is als enige gemarkeerd', () => {
    const svg = kansenMatrix({ cellen: kansen });
    const gemarkeerd = [...svg.matchAll(new RegExp(`fill="${KLEUR.canvasLow}"`, 'g'))].length;
    assert.equal(gemarkeerd, 1, 'alleen hoge impact bij hoge haalbaarheid mag opvallen');
    assert.ok(svg.includes(KLEUR.blauw200));
  });

  test('een onbekend niveau wordt geweigerd; een kans in de verkeerde cel is een verkeerd advies', () => {
    for (const fout of [
      { label: 'X', impact: 'erg hoog', haalbaarheid: 'hoog' },
      { label: 'X', impact: 'hoog', haalbaarheid: '' },
      { label: 'X', impact: 'hoog' },
      { label: 'X', impact: 3, haalbaarheid: 'hoog' },
    ]) {
      assert.equal(kansenMatrix({ cellen: [fout] }), null, JSON.stringify(fout));
      assert.match(keurMatrix([fout]).waarom, /alleen laag, midden, hoog bestaan/);
    }
  });

  test('geen kansen en een cel zonder label leveren geen matrix', () => {
    assert.equal(kansenMatrix({ cellen: [] }), null);
    assert.equal(kansenMatrix({ cellen: [{ impact: 'hoog', haalbaarheid: 'hoog' }] }), null);
    assert.match(keurMatrix([]).waarom, /geen kansen/);
  });

  test('de niveaus worden niet op hoofdletters afgewezen', () => {
    const svg = kansenMatrix({ cellen: [{ label: 'X', impact: ' Hoog ', haalbaarheid: 'LAAG' }] });
    assert.ok(typeof svg === 'string');
  });

  test('twee kansen in dezelfde cel staan onder elkaar en de rij groeit mee', () => {
    const een = kansenMatrix({ cellen: [kansen[0]] });
    const vier = kansenMatrix({
      cellen: [
        kansen[0],
        { label: 'Laadplein voor bezoekers', impact: 'hoog', haalbaarheid: 'hoog' },
        { label: 'Peak shaving op de hoofdaansluiting', impact: 'hoog', haalbaarheid: 'hoog' },
      ],
    });
    assert.ok(maat(vier, 'height') > maat(een, 'height'));
  });

  test('de astitels zijn te overschrijven', () => {
    const svg = kansenMatrix({ cellen: kansen, asLabels: { x: 'Doorlooptijd', y: 'Opbrengst' } });
    assert.ok(svg.includes('Doorlooptijd') && svg.includes('Opbrengst'));
  });
});

/* =============================================================== kpiRij */
describe('kpiRij', () => {
  test('het getal staat in het Nederlands en het label in kapitalen', () => {
    const svg = kpiRij({ kpis: [{ waarde: 12500, eenheid: 'kWh', label: 'Opbrengst per jaar' }] });
    assert.ok(svg.includes('12.500'));
    assert.ok(svg.includes('OPBRENGST PER JAAR'));
    assert.ok(svg.includes(KLEUR.blauw700), 'een nadrukgetal hoort in --ve-blue-700, zoals in render.mjs');
  });

  test(`boven ${MAX_KPI} kerncijfers past het grote getal niet meer`, () => {
    const vijf = Array.from({ length: MAX_KPI + 1 }, (_, i) => ({ waarde: i, label: `K${i}` }));
    assert.equal(kpiRij({ kpis: vijf }), null);
    assert.match(keurKpis(vijf).waarom, /past het grote getal niet/);
  });

  test('een waarde die geen getal en geen tekst is, levert geen rij', () => {
    for (const slecht of [{}, [], null, undefined, '', '   ', true]) {
      assert.equal(kpiRij({ kpis: [{ waarde: slecht, label: 'X' }] }), null, `waarde ${JSON.stringify(slecht)}`);
    }
    assert.equal(kpiRij({ kpis: [{ waarde: NaN, label: 'X' }] }), null);
    assert.equal(kpiRij({ kpis: [{ waarde: Infinity, label: 'X' }] }), null);
  });

  test('een kerncijfer zonder label wordt geweigerd', () => {
    assert.equal(kpiRij({ kpis: [{ waarde: 10 }] }), null);
    assert.match(keurKpis([{ waarde: 10 }]).waarom, /zonder label/);
  });

  test('een lege lijst levert null, zodat de module hem kan weglaten', () => {
    assert.equal(kpiRij({ kpis: [] }), null);
    assert.equal(kpiRij({}), null);
    assert.match(keurKpis([]).waarom, /geen kerncijfers/);
  });

  test('nul is een geldig kerncijfer', () => {
    const svg = kpiRij({ kpis: [{ waarde: 0, eenheid: 'kW', label: 'Nog te verdelen' }] });
    assert.ok(svg.includes('>0<'), svg);
  });

  test('de kolommen worden gescheiden en blijven binnen de breedte', () => {
    const svg = kpiRij({
      kpis: [{ waarde: 1, label: 'A' }, { waarde: 2, label: 'B' }, { waarde: 3, label: 'C' }],
      breedteMm: 150,
    });
    const lijnen = [...svg.matchAll(/<line /g)].length;
    assert.equal(lijnen, 2, 'twee scheidingslijnen bij drie kolommen');
    assert.equal(maat(svg, 'width'), 150);
  });
});

/* ======================================================== tekstafbreking */
describe('breekTekst', () => {
  test('breekt op woordgrenzen', () => {
    const regels = breekTekst('een twee drie vier vijf zes zeven acht', 30, 7.5);
    assert.ok(regels.length > 1);
    for (const r of regels) assert.ok(!r.startsWith(' ') && !r.endsWith(' '));
    assert.equal(regels.join(' '), 'een twee drie vier vijf zes zeven acht');
  });

  test('een woord dat breder is dan de kolom wordt afgebroken met een koppelteken', () => {
    const regels = breekTekst('transformatorhuisvestingsvraagstuk', 20, 7.5);
    assert.ok(regels.length > 1);
    assert.ok(regels[0].endsWith('-'));
  });

  test('boven het maximum aantal regels eindigt de laatste op een ellips', () => {
    const regels = breekTekst('een twee drie vier vijf zes zeven acht negen tien elf twaalf', 20, 7.5, 2);
    assert.equal(regels.length, 2);
    assert.ok(regels[1].endsWith('…'));
  });

  test('lege tekst geeft geen regels', () => {
    assert.deepEqual(breekTekst('', 30, 7.5), []);
    assert.deepEqual(breekTekst(null, 30, 7.5), []);
  });
});

describe('hoogteUitSvg', () => {
  test('leest de hoogte die de grafiek zelf noemt, voor de bladverdeling', () => {
    const svg = staafGrafiek({ reeksen: [{ label: 'A', waarde: 1 }] });
    assert.equal(hoogteUitSvg(svg), maat(svg, 'height'));
  });

  test('geeft null op iets wat geen grafiek is', () => {
    assert.equal(hoogteUitSvg(null), null);
    assert.equal(hoogteUitSvg('<div></div>'), null);
    assert.equal(hoogteUitSvg(''), null);
  });
});
