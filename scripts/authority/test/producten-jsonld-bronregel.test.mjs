/* ============================================================================
   TOETS — DE JSON-LD VAN EEN AUTHORITY-PRODUCT SPREEKT ZIJN BRONREGEL NIET TEGEN
   ----------------------------------------------------------------------------
     node --test scripts/authority/test/producten-jsonld-bronregel.test.mjs

   TWEE GEMETEN TEGENSPRAKEN tussen de machinelaag en de zichtbare pagina.
   §25 vraagt bronvermeldingen en actualiteitsdatums juist in die machinelaag.

   1 `citation` DROEG INTERNE REGISTERSLEUTELS. `render.mjs:139` zette
     `citation: posten.map(p => p.sleutel)`, dus waarden als
     'transportvormenregister' en 'netbeheerder_register'. Dat zijn sleutels
     uit onze eigen rechtentabel en geen bronnamen; voor een machinelezer
     wijzen zij een bron aan die niet bestaat. Dezelfde pagina noemt zichtbaar
     wél de echte bron.

   2 `temporalCoverage` WAS DE RENDERDATUM. `render.mjs:137` zette
     `temporalCoverage: peildatum`, en `peildatum` is in elk product
     `opties.peildatum || vandaag()`. Die eigenschap zegt welke PERIODE de
     gegevens dekken; wanneer het bestand is gemaakt staat al in
     `dateModified`.

   WAT DEZE BUNDEL METHODISCH DOET. Zij meet beide velden op een ECHT
   gerenderd product en niet op een fixture van de JSON-LD zelf, en zij meet
   bovendien de twee grensgevallen die bij deze velden het makkelijkst fout
   gaan: een bron zonder naamsvermelding (die mag niet alsnog met zijn sleutel
   worden geciteerd) en een product zonder enige meetdatum (dan hoort
   `temporalCoverage` te ONTBREKEN en niet op de renderdatum te staan).
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { renderProductHtml } from '../producten/render.mjs';

/* DE DRIE NIEUWE HULPFUNCTIES WORDEN DYNAMISCH GELEZEN, zodat deze bundel op
   de OUDE code per toets rood gaat met de reden erbij in plaats van in één
   keer op een ontbrekende export te stuklopen. */
const RENDER = '../producten/render.mjs';
const hulp = async () => import(RENDER);
import { poortVoor, BUITEN_RECHTEN } from '../producten/licentiepoort.mjs';

/** De JSON-LD uit een gerenderde pagina. */
function jsonld(html) {
  const m = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(m, 'de pagina draagt geen JSON-LD-blok');
  return JSON.parse(m[1]);
}

/* Een product met dezelfde vorm als de echte producten, en met de ECHTE
   licentiepoort erover — geen verzonnen postenlijst. */
function product({ cijfers = [], peildatum = '2026-12-04', bronnen = null } = {}) {
  const uitgifte = poortVoor({
    sleutel: 'toetsproduct',
    bronnen: bronnen || [
      { sleutel: 'ibis', waarvoor: 'de bedrijventerreinen' },
      { sleutel: 'transportvormenregister', waarvoor: 'de transportvormen en hun status' },
    ],
  });
  return {
    sleutel: 'toetsproduct',
    titel: 'Toetsproduct',
    ondertitel: 'een product dat alleen in deze toets bestaat',
    peildatum,
    seo: { titel: 'Toetsproduct', omschrijving: 'een omschrijving', robots: 'noindex, nofollow', taal: 'nl' },
    uitgifte,
    cijfers,
    items: [],
    gaten: [],
  };
}

const cijfer = (sleutel, gemeten) => ({
  sleutel, titel: `Cijfer ${sleutel}`, waarde: 42, eenheid: null,
  bron: 'IBIS Bedrijventerreinen', bron_url: 'https://www.ibis-bedrijventerreinen.nl/',
  gemeten, herkomst: 'VASTGESTELD_FEIT',
});

/* ========================================================================== */
describe('citation noemt bronnen en geen interne registersleutels', () => {
  test('geen enkele citatie is een sleutel uit de rechtentabel', () => {
    const p = product({ cijfers: [cijfer('a', '2026-12-01')] });
    const ld = jsonld(renderProductHtml(p));
    assert.ok(Array.isArray(ld.citation), 'citation ontbreekt of is geen lijst');
    const sleutels = new Set(p.uitgifte.posten.map((x) => x.sleutel));
    for (const c of ld.citation) {
      assert.equal(c['@type'], 'CreativeWork', 'een citatie zonder type leest als losse tekst');
      assert.ok(c.name, 'een citatie zonder naam');
      assert.equal(sleutels.has(c.name), false,
        `citation draagt de interne sleutel '${c.name}'; dat is geen bronnaam`);
      assert.ok(!/^[a-z0-9_]+$/.test(c.name),
        `'${c.name}' is kleingeschreven met underscores en leest dus als een sleutel`);
    }
  });

  test('de citatie IS de vastgelegde naamsvermelding van de bron', () => {
    const p = product({ cijfers: [cijfer('a', '2026-12-01')] });
    const ld = jsonld(renderProductHtml(p));
    const ibis = p.uitgifte.posten.find((x) => x.sleutel === 'ibis');
    assert.ok(ibis?.credit, 'de IBIS-post draagt geen credit; dan meet deze toets niets');
    assert.ok(ld.citation.some((c) => c.name === ibis.credit),
      `de credit '${ibis.credit}' staat niet in citation: ${JSON.stringify(ld.citation)}`);
  });

  test('een bron ZONDER credit en ZONDER naam wordt niet geciteerd', async () => {
    const { citatie } = await hulp();
    assert.equal(typeof citatie, 'function', 'citatie() bestaat niet: de citatie wordt nog inline als posten.map(p => p.sleutel) gebouwd');
    /* VALKUIL: een afwezige waarde die als waarde leest. De oude vorm maakte
       van zo'n bron alsnog een citatie — met zijn sleutel. */
    const geenNaam = citatie({
      uitgifte: { posten: [{ sleutel: 'iets_interns', credit: null, naam: null }] },
    });
    assert.deepEqual(geenNaam, {},
      'een bron zonder naamsvermelding levert toch een citatie op');
  });

  test('het transportvormenregister wordt geciteerd met zijn LEESBARE naam', async () => {
    const { citatie } = await hulp();
    assert.equal(typeof citatie, 'function', 'citatie() bestaat niet');
    /* Deze bron staat in BUITEN_RECHTEN en draagt geen credit maar wel een
       `naam`. Die naam stond niet in de post van `poortVoor()`, en daardoor
       was de sleutel het enige wat de renderlaag had. */
    const post = poortVoor({
      sleutel: 'toetsproduct',
      bronnen: [{ sleutel: 'transportvormenregister', waarvoor: 'de transportvormen' }],
    }).posten[0];
    assert.equal(post.naam, BUITEN_RECHTEN.transportvormenregister.naam,
      'de post draagt de leesbare naam van de bron niet; dan heeft de renderlaag alleen de sleutel');
    const uit = citatie({ uitgifte: { posten: [post] } });
    assert.deepEqual(uit.citation, [{ '@type': 'CreativeWork', name: post.naam }]);
  });

  test('dezelfde bronnaam wordt niet twee keer geciteerd', async () => {
    const { citatie } = await hulp();
    assert.equal(typeof citatie, 'function', 'citatie() bestaat niet');
    const uit = citatie({
      uitgifte: {
        posten: [
          { sleutel: 'a', credit: 'Eén bron' },
          { sleutel: 'b', credit: 'Eén bron' },
        ],
      },
    });
    assert.equal(uit.citation.length, 1);
  });
});

/* ========================================================================== */
describe('temporalCoverage is de gemeten periode en niet de renderdatum', () => {
  test('één meetdatum geeft die datum, en niet de peildatum', () => {
    const p = product({ cijfers: [cijfer('a', '2026-11-30')], peildatum: '2026-12-04' });
    const ld = jsonld(renderProductHtml(p));
    assert.equal(ld.temporalCoverage, '2026-11-30');
    assert.equal(ld.dateModified, '2026-12-04', 'dateModified hoort WEL de peildatum te zijn');
    assert.notEqual(ld.temporalCoverage, ld.dateModified,
      'de dekkingsperiode is gelijk aan de renderdatum; dan is zij niet gemeten maar overgenomen');
  });

  test('meer meetdatums geven een ISO-interval van vroegste tot laatste', () => {
    const p = product({
      cijfers: [cijfer('a', '2026-12-02'), cijfer('b', '2026-11-28'), cijfer('c', '2026-12-01')],
      peildatum: '2026-12-04',
    });
    const ld = jsonld(renderProductHtml(p));
    assert.equal(ld.temporalCoverage, '2026-11-28/2026-12-02');
  });

  test('ZONDER meetdatum ontbreekt de eigenschap — zij wordt niet verzonnen', () => {
    const p = product({ cijfers: [cijfer('a', null)], peildatum: '2026-12-04' });
    const ld = jsonld(renderProductHtml(p));
    assert.equal(Object.hasOwn(ld, 'temporalCoverage'), false,
      `temporalCoverage staat er zonder dat er iets is gemeten: ${ld.temporalCoverage}`);
    assert.equal(ld.dateModified, '2026-12-04', 'dateModified hoort er wel te staan');
  });

  test('een meetdatum in een andere vorm dan JJJJ-MM-DD telt niet mee', async () => {
    const { meetdatums } = await hulp();
    assert.equal(typeof meetdatums, 'function', 'meetdatums() bestaat niet');
    /* Anders komt er 'onbekend' of '30-11-2026' in een ISO-interval terecht,
       en dan is het veld onleesbaar voor een machine. */
    assert.deepEqual(meetdatums({ cijfers: [{ gemeten: 'onbekend' }, { gemeten: '30-11-2026' }] }), []);
    assert.deepEqual(meetdatums({ cijfers: [{ gemeten: '2026-11-30' }] }), ['2026-11-30']);
  });

  test('ook de verdeling draagt haar meetdatum mee', async () => {
    const { dekkingsperiode } = await hulp();
    assert.equal(typeof dekkingsperiode, 'function', 'dekkingsperiode() bestaat niet');
    /* De bouwjaarverdeling van een gemeenteprofiel heeft een eigen `gemeten`,
       en die hoort in de dekking mee te tellen. */
    const d = dekkingsperiode({
      cijfers: [{ gemeten: '2026-12-01' }],
      verdeling: { gemeten: '2026-10-15', posten: [] },
    });
    assert.equal(d.temporalCoverage, '2026-10-15/2026-12-01');
  });

  test('een product zonder enig onderdeel levert geen dekkingsperiode', async () => {
    const { dekkingsperiode } = await hulp();
    assert.equal(typeof dekkingsperiode, 'function', 'dekkingsperiode() bestaat niet');
    assert.deepEqual(dekkingsperiode({}), {});
    assert.deepEqual(dekkingsperiode(null), {});
  });
});
