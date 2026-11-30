/* ============================================================================
   LEKPOORT — TOETSEN
   ----------------------------------------------------------------------------
   node --test "scripts/rapport/financieel/test/*.test.mjs"

   DE TWEE HELFTEN DIE BEIDE MOETEN KLOPPEN. Een lekpoort heeft twee manieren
   om waardeloos te zijn, en de ene is net zo erg als de andere:

     hij vuurt niet op een lek          → het document gaat de deur uit
     hij vuurt op een schoon document   → hij wordt uitgezet, en dan vindt
                                          hij niets meer

   De tweede is de verraderlijke, want die ziet er een week lang uit als
   strengheid. Daarom staat de negatieve kant hier VOOROP en wordt zij gemeten
   op documenten die niet door mij zijn verzonnen: het gerenderde rapport dat
   in de repository staat, en drie documenten die de motor zelf rendert.

   ALLE PRIJZEN IN DIT BESTAND ZIJN SYNTHETISCH. Er is in deze sessie geen
   goedgekeurde prijslijst van Vibe Energy; elk bedrag hieronder is verzonnen om
   een pad te kunnen doorlopen en staat op status SYNTHETISCH of in een register
   dat `test-` heet. Geen van deze getallen is een prijs van Vibe Energy.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { PRIJSSTATUS, PRIJSZICHTBAARHEID } from '../../contracten.mjs';
import { STATUS, HERKOMST, capaciteitskaart } from '../../bronnen.mjs';
import { stelSamen } from '../../engine.mjs';
import { renderHtml } from '../../render.mjs';
import {
  laadPrijzen, valideerRegister, internePosten, bereken, berekenIntern,
  controleerLek, MARKERING_SYNTHETISCH, MARKERING_VERTROUWELIJK,
} from '../../financieel.mjs';
import {
  toetsLek, eisGeenLek, schrijfAlsSchoon, zonesUit, ontcijfer,
  prijsversiesVanBedragen, LEKPOORTEN,
} from '../lekpoort.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..', '..', '..');

const ECHT = laadPrijzen();
const INTERN = internePosten(ECHT);

/* Een vaste datum. Een toets die van de systeemdatum afhangt, is op een
   willekeurige dag rood zonder dat er iets kapot is. */
const BINNEN = '2026-11-30';

/** Een minimaal HTML-omhulsel, zodat een zone ook werkelijk een zone is. */
const doc = (binnen) => `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Rapport</title></head><body><main>${binnen}</main></body></html>`;

/* ====================================================================== 1
   DE POORT VUURT NIET OP EEN NORMAAL DOCUMENT.
   Dit is de toets die bepaalt of de poort over een maand nog aanstaat. */
describe('de lekpoort vuurt NIET op een normaal document', () => {
  test('het gerenderde rapport dat in de repository staat', () => {
    /* GEMETEN, GEEN AANNAME. Dit bestand is 77 kB, bevat 47 keer `margin`
       (CSS), één keer `marge` in een CSS-commentaar over de paginamarge, en
       vier ingebedde woff2-fonts als base64 data-URI. Precies het soort
       document waarop een te gretige poort struikelt. */
    const pad = join(WORTEL, 'uitvoer', 'rapporten', 'rapport.html');
    if (!existsSync(pad)) return; // het artefact is niet overal uitgecheckt
    const html = readFileSync(pad, 'utf8');
    const u = toetsLek({ html, naam: 'uitvoer/rapporten/rapport.html', redactie: false });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen, null, 1));
  });

  test('de JSON-bijlage die naast dat rapport staat', () => {
    const pad = join(WORTEL, 'uitvoer', 'rapporten', 'rapport.json');
    if (!existsSync(pad)) return;
    const json = readFileSync(pad, 'utf8');
    const u = toetsLek({ json, redactie: false });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen, null, 1));
  });

  test('drie documenten die de motor zelf rendert', () => {
    for (const vastgoedtype of ['bedrijfspand', 'gebied', 'portefeuille']) {
      const rapport = stelSamen({ _aanvraag: { vastgoedtype } });
      const h = renderHtml(rapport, { font: false, metTelling: true });
      const html = typeof h === 'string' ? h : h.html;
      const u = toetsLek({
        rapport, html, json: JSON.stringify(rapport), naam: vastgoedtype, redactie: false,
      });
      assert.equal(u.ok, true, `${vastgoedtype}: ${JSON.stringify(u.bevindingen, null, 1)}`);
    }
  });

  test('een volledig gevuld rapport, met alle modules en de hele renderertekst', () => {
    const rapport = stelSamen(volledigeFeiten());
    const h = renderHtml(rapport, { font: false, metTelling: true });
    const html = typeof h === 'string' ? h : h.html;
    assert.ok(html.length > 10000, `verwacht een gevuld document, niet ${html.length} tekens`);
    const u = toetsLek({ rapport, html, json: JSON.stringify(rapport), redactie: false });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen, null, 1));
  });

  test('de paginamarge uit pdf.mjs en de CSS van het rapport', () => {
    /* De val die `controleerLek()` in zijn eigen koptekst noemt, nu in
       documentvorm: `@page{margin:0}` en een commentaar dat het woord `marge`
       gebruikt voor een paginamarge. */
    const u = toetsLek({
      html: `<style>/* VALKUIL 1 — nul marge; elke pagina draagt zijn eigen padding */@page{size:A4;margin:0}.blad{margin-bottom:12mm;margin-left:0}</style>${doc('<p>Blad 1</p>')}`,
      redactie: false,
    });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen, null, 1));
  });

  test('het woord marge in proza', () => {
    const u = toetsLek({ html: doc('<p>Dat valt binnen de marge van het model.</p>'), redactie: false });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen, null, 1));
  });

  test('een vertrouwelijkheidsregel op blad 1 van een klantdocument', () => {
    /* Een klantdocument MAG "Vertrouwelijk" op het voorblad zetten. Een poort
       die daarop vuurt, verbiedt een normale zakelijke notitie. Alleen de
       markering van `berekenIntern()` is een bevinding, en dat is een hele
       zin en niet één woord. */
    const u = toetsLek({
      html: doc('<p class="voorblad-voet">Vertrouwelijk — uitsluitend bestemd voor de geadresseerde.</p>'),
      redactie: false,
    });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen, null, 1));
  });

  test('synthetische brandstof en energieopslag zijn gewone woorden', () => {
    /* `SYNTHETISCH` in kapitalen is een statuswaarde; `synthetische` in proza
       gaat in deze sector over brandstof. En `opslag` betekent hier
       batterijopslag, niet een commerciele opslag — daarom staat dat woord
       niet in de patroonlijst. */
    const u = toetsLek({
      html: doc('<p>Synthetische brandstof blijft duurder dan elektrificatie. De opslag van 300 kWh dekt de avondpiek.</p>'),
      redactie: false,
    });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen, null, 1));
  });

  test('een document met een goedgekeurd bedrag en zijn prijsversie', () => {
    const u = toetsLek({
      rapport: {
        subsidiebedrag: {
          toonbaar: true, bedrag: 24000, eenheid: 'euro',
          status: PRIJSSTATUS.GOEDGEKEURD, prijsversie: ECHT.versie,
        },
      },
      html: doc(`<p>Subsidiebedrag € 24.000</p><p class="verantwoording">Berekend met ${ECHT.versie}.</p>`),
      redactie: false,
    });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen, null, 1));
  });
});

/* ====================================================================== 2
   F1 — EEN INTERNE PRIJSPOST, IN ELKE ZONE WAAR HIJ KAN HANGEN. */
describe('F1 · een interne prijspost wordt in elke zone gevonden', () => {
  const sleutel = INTERN[0]; // gemeten: `pv_inkoop_per_kwp`

  const zones = {
    'zichtbare tekst': doc(`<p>Berekend met ${sleutel} maal het vermogen.</p>`),
    'HTML-commentaar': doc(`<!-- debug: ${sleutel}=777.77 -->`),
    'een attribuutnaam': doc(`<div data-${sleutel.replace(/_/g, '-')}="777.77">Investering</div>`),
    'een attribuutwaarde': doc(`<div title="${sleutel} 777,77">Investering</div>`),
    'een scriptblok': `${doc('<p>x</p>')}<script>const prijs=${sleutel};</script>`,
    'een stijlblok': `<style>/* ${sleutel} */ .x{color:red}</style>${doc('<p>x</p>')}`,
    'een ingebed JSON-blok': `${doc('<p>x</p>')}<script type="application/json">{"${sleutel}":777.77}</script>`,
    'een verborgen element': doc(`<div style="display:none">${sleutel} 777,77</div>`),
    'een element met aria-hidden': doc(`<span aria-hidden="true">${sleutel}</span>`),
    'een sr-only element': doc(`<span class="sr-only">${sleutel}</span>`),
    'een tekstuele data-URI': doc(`<a href="data:text/plain;base64,${Buffer.from(`${sleutel}=777.77`).toString('base64')}">bijlage</a>`),
  };

  for (const [waar, html] of Object.entries(zones)) {
    test(`in ${waar}`, () => {
      const u = toetsLek({ html, redactie: false });
      assert.equal(u.ok, false, `${waar}: de poort liet het door`);
      assert.ok(u.bevindingen.some((b) => b.code === 'F1'), `${waar}: geen F1-bevinding`);
    });
  }

  test('en in het JSON-artefact dat naast het document wordt weggeschreven', () => {
    const u = toetsLek({ json: JSON.stringify({ modules: [{ prijzen: { [sleutel]: 777.77 } }] }), redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'F1'));
  });

  test('en in het rapportobject zelf', () => {
    const u = toetsLek({ rapport: { modules: [{ blokken: [{ tekst: `uit ${sleutel}` }] }] }, redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'F1'));
  });

  test('alle zes interne posten, niet alleen de eerste', () => {
    assert.equal(INTERN.length, 6, `verwacht zes interne posten, gemeten ${INTERN.length}`);
    for (const s of INTERN) {
      const u = toetsLek({ html: doc(`<p>${s}</p>`), redactie: false });
      assert.equal(u.ok, false, `${s} kwam er doorheen`);
    }
  });
});

/* ====================================================================== 3
   F1 — DE ONTSNAPPINGSWEGEN. Een lek dat door codering onvindbaar is, is nog
   steeds een lek. */
describe('F1 · codering is geen ontsnapping', () => {
  const sleutel = INTERN[0];

  test('een benoemde HTML-entiteit', () => {
    const met = sleutel.replace('p', '&#112;'); // 'p' → numerieke entiteit
    const u = toetsLek({ html: doc(`<p>${met}</p>`), redactie: false });
    assert.equal(u.ok, false, 'een numerieke entiteit verbergt de sleutel');
  });

  test('een hexadecimale HTML-entiteit', () => {
    const met = sleutel.replace('p', '&#x70;');
    const u = toetsLek({ html: doc(`<p>${met}</p>`), redactie: false });
    assert.equal(u.ok, false);
  });

  test('een onzichtbare stuurcode midden in het woord', () => {
    const met = `${sleutel.slice(0, 4)}​${sleutel.slice(4)}`;
    const u = toetsLek({ html: doc(`<p>${met}</p>`), redactie: false });
    assert.equal(u.ok, false, 'een zero-width space verbergt de sleutel');
  });

  test('koppeltekens in plaats van onderstrepen', () => {
    const u = toetsLek({ html: doc(`<div class="${sleutel.replace(/_/g, '-')}">x</div>`), redactie: false });
    assert.equal(u.ok, false);
  });

  test('spaties in plaats van onderstrepen', () => {
    const u = toetsLek({ html: doc(`<p>${sleutel.replace(/_/g, ' ')}</p>`), redactie: false });
    assert.equal(u.ok, false);
  });

  test('percentcodering in een URL-attribuut', () => {
    const u = toetsLek({ html: doc(`<a href="/t?v=${encodeURIComponent(`${sleutel}=777.77`)}">x</a>`), redactie: false });
    assert.equal(u.ok, false);
  });

  test('ontcijfer() laat een onbekende entiteit staan in plaats van hem te verzinnen', () => {
    assert.equal(ontcijfer('&amp; &quot; &#65; &#x42; &bestaatniet;'), '& " A B &bestaatniet;');
  });
});

/* ====================================================================== 3b
   DE EIGEN AANVALSPROEF. Negen pogingen om een interne sleutel langs de poort
   te krijgen. Acht kwamen er bij de eerste meting DOOR; dat staat in de
   koptekst van `vormen()` en `base64Zones()` met de reden erbij. Deze toetsen
   houden ze dicht. */
describe('de aanvalsproef op de poort zelf', () => {
  const sleutel = INTERN[0];
  const knip = Math.ceil(sleutel.length / 2);
  const links = sleutel.slice(0, knip);
  const rechts = sleutel.slice(knip);

  const aanvallen = {
    'gesplitst over twee elementen': `<p><span>${links}</span><span>${rechts}</span></p>`,
    'gesplitst door een leeg element': `<p>${links}<b></b>${rechts}</p>`,
    'gesplitst door een leeg commentaar': `<p>${links}<!---->${rechts}</p>`,
    'met een dubbele onderstreep erin': `<p>${sleutel.replace('_', '__')}</p>`,
    'als base64-blob in een data-attribuut': `<div data-state="${Buffer.from(JSON.stringify({ [sleutel]: 777.77 })).toString('base64')}">x</div>`,
    'als base64-blob in een scriptvariabele': `<script>const S="${Buffer.from(JSON.stringify({ [sleutel]: 777.77 })).toString('base64')}";</script>`,
    'als base64 van een hele interne berekening': `<div data-x="${Buffer.from(JSON.stringify({ vertrouwelijk: true, kostprijs: 1 })).toString('base64')}">x</div>`,
    'in een SVG-titel': `<svg><title>${sleutel}</title></svg>`,
    'in een CSS content-regel': `<style>.x::after{content:"kostprijs 42000"}</style>`,
  };

  for (const [naam, binnen] of Object.entries(aanvallen)) {
    test(`vangt een sleutel ${naam}`, () => {
      const u = toetsLek({ html: doc(binnen), redactie: false });
      assert.equal(u.ok, false, `${naam}: kwam er doorheen`);
    });
  }

  test('maar NIET wanneer de naam in code is samengevoegd — gemeten grens', () => {
    /* `const k = "kost" + "prijs"` staat nergens als woord in het bestand.
       Dat is niet te vinden zonder de code uit te voeren, en een poort die
       dat suggereert, belooft meer dan hij levert. */
    const u = toetsLek({ html: `${doc('<p>x</p>')}<script>const k="kost"+"prijs";</script>` });
    assert.equal(u.ok, true, 'de poort claimt meer dekking dan hij heeft');
  });

  test('en de base64-zeef laat ingebedde fonts met rust', () => {
    /* Zonder de leesbaarheidszeef zou elk woff2-font een zone worden. Gemeten
       op het echte rapport: vier fonts, nul extra bevindingen. */
    const u = toetsLek({
      html: doc(`<p>x</p><style>@font-face{src:url(data:font/woff2;base64,${'d09GMgABAAAAAA'.repeat(40)})}</style>`),
      redactie: false,
    });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });
});

/* ====================================================================== 4
   F2 — DE WOORDENSCHAT VAN DE INKOOPKANT. */
describe('F2 · interne prijslogica in de tekst', () => {
  const treffers = [
    'Onze inkoopprijs is 420 euro per kWp.',
    'inkooptarief per station',
    'de inkoopkorting van de leverancier',
    'kostprijs van de installatie',
    'brutomarge op dit project',
    'netto marge na montage',
    'winstmarge per locatie',
    'margepercentage 23',
    'marge: 0.23',
    'marge = 0,23',
    'de marge is € 12.500 op dit werk',
    'kortingsruimte tot aan de bodem',
    'intern uurtarief montage',
    'interne prijzen van de inkoopafdeling',
    'uurtarief_intern',
    'dealerprijs van de omvormer',
    'leverancierskorting',
    'gross_margin',
    'profit margin',
    'cost_price',
    'purchase price',
    'inkoop per kWp',
  ];

  for (const t of treffers) {
    test(`vuurt op "${t}"`, () => {
      const u = toetsLek({ html: doc(`<p>${t}</p>`), redactie: false });
      assert.equal(u.ok, false, `"${t}" kwam er doorheen`);
      assert.ok(u.bevindingen.some((b) => b.code === 'F2'), `"${t}" leverde geen F2`);
    });
  }

  const schoon = [
    'Dat valt binnen de marge van het model.',
    'margin:0',
    'margin-bottom:12mm',
    '/* nul marge; elke pagina draagt zijn eigen padding */',
    'De markup van deze pagina is statisch.',
    'De opslag van 300 kWh dekt de avondpiek.',
    'De inkoop van energie is niet aan de orde in dit rapport.',
    'Een interne verbouwing valt buiten deze indicatie.',
    'U koopt in bij uw eigen leverancier.',
  ];

  for (const t of schoon) {
    test(`vuurt NIET op "${t}"`, () => {
      const u = toetsLek({ html: doc(`<p>${t}</p>`), redactie: false });
      assert.equal(u.ok, true, `"${t}" leverde ${JSON.stringify(u.bevindingen)}`);
    });
  }

  test('ook in een HTML-commentaar, want dat reist mee in het bestand', () => {
    const u = toetsLek({ html: doc('<!-- TODO kostprijs klopt niet, marge: 0.23 -->'), redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'F2' && b.zone === 'commentaar'));
  });
});

/* ====================================================================== 5
   F3 en F4 — DE MARKERINGEN. */
describe('F3 · interne en vertrouwelijke markeringen', () => {
  test('zichtbaarheid INTERN in een ingebed JSON-blok', () => {
    const u = toetsLek({
      html: `${doc('<p>x</p>')}<script type="application/json">{"post":{"zichtbaarheid":"${PRIJSZICHTBAARHEID.INTERN}"}}</script>`,
      redactie: false,
    });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'F3'));
  });

  test('vertrouwelijk: true', () => {
    const u = toetsLek({ html: doc('<p>{"vertrouwelijk": true}</p>'), redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'F3'));
  });

  test('de volledige markering van berekenIntern()', () => {
    const u = toetsLek({ html: doc(`<p>${MARKERING_VERTROUWELIJK}</p>`), redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'F3'));
  });
});

describe('F4 · een synthetische prijs verlaat de testcontext niet', () => {
  test('de statuswaarde SYNTHETISCH in kapitalen', () => {
    const u = toetsLek({ html: doc('<p>status: SYNTHETISCH</p>'), redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'F4'));
  });

  test('de volledige markering van een synthetische uitkomst', () => {
    const u = toetsLek({ html: doc(`<p>${MARKERING_SYNTHETISCH}</p>`), redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'F4'));
  });

  test('een JSON-veld status: SYNTHETISCH', () => {
    const u = toetsLek({ json: JSON.stringify({ besparing: { status: PRIJSSTATUS.SYNTHETISCH } }), redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'F4'));
  });

  test('een synthetische uitkomst van bereken() die in een document belandt', () => {
    /* SYNTHETISCHE PRIJZEN, zie de kop van dit bestand. */
    const reg = synthetischRegister();
    const r = bereken(OPSTELLING, { register: reg, op: BINNEN, testcontext: true });
    assert.equal(r.investeringsindicatie.toonbaar, true, 'de proefopstelling levert geen bedrag op');
    const u = toetsLek({ rapport: r, json: JSON.stringify(r), redactie: false });
    assert.equal(u.ok, false, 'een synthetisch bedrag mocht het document niet in');
    assert.ok(u.bevindingen.some((b) => b.code === 'F4'));
  });
});

/* ====================================================================== 6
   F5 — EEN BEDRAG DRAAGT ZIJN PRIJSVERSIE IN HET DOCUMENT. */
describe('F5 · een bedrag draagt zijn prijsversie', () => {
  const rapportMetBedrag = {
    subsidiebedrag: {
      toonbaar: true, bedrag: 24000, eenheid: 'euro',
      status: PRIJSSTATUS.GOEDGEKEURD, prijsversie: 'prijsregister-proef-7',
    },
  };

  test('vuurt wanneer de prijsversie niet in het document staat', () => {
    const u = toetsLek({ rapport: rapportMetBedrag, html: doc('<p>Subsidiebedrag € 24.000</p>'), redactie: false });
    assert.equal(u.ok, false);
    const b = u.bevindingen.find((x) => x.code === 'F5');
    assert.ok(b, 'geen F5-bevinding');
    assert.match(b.waarom, /prijsversie/);
  });

  test('vuurt niet wanneer hij er wel staat', () => {
    const u = toetsLek({
      rapport: rapportMetBedrag,
      html: doc('<p>Subsidiebedrag € 24.000</p><p>Berekend met prijsregister-proef-7.</p>'),
      redactie: false,
    });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('zwijgt wanneer er geen bedrag in het rapport staat', () => {
    /* EEN POORT MAG GEEN EIS STELLEN DIE NERGENS OP RUST. Een rapport zonder
       bedragen hoeft geen prijsversie te noemen; zou F5 dat wel eisen, dan
       staat de hele keten rood op elk rapport dat vandaag wordt gemaakt. */
    const u = toetsLek({
      rapport: { investeringsindicatie: { toonbaar: false, status: PRIJSSTATUS.ONTBREEKT, waarom: 'geen prijs', prijsversie: 'prijsregister-proef-7' } },
      html: doc('<p>Er staat geen bedrag in deze rapportage.</p>'),
      redactie: false,
    });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('prijsversiesVanBedragen() ziet alleen toonbare bedragen', () => {
    assert.deepEqual(prijsversiesVanBedragen(rapportMetBedrag), ['prijsregister-proef-7']);
    assert.deepEqual(prijsversiesVanBedragen({
      a: { toonbaar: false, prijsversie: 'x' },
      b: { toonbaar: true, prijsversie: 'y' }, // geen bedrag en geen band
    }), []);
    assert.deepEqual(prijsversiesVanBedragen({
      diep: { modules: [{ blok: { terugverdientijd: { toonbaar: true, onder: 6, boven: 8, prijsversie: 'z' } } }] },
    }), ['z']);
  });
});

/* ====================================================================== 7
   DE POORT WEIGERT, HIJ WAARSCHUWT NIET. */
describe('de poort weigert het hele document', () => {
  const sleutel = INTERN[0];
  const lek = doc(`<p>${sleutel}</p>`);

  test('eisGeenLek() gooit', () => {
    assert.throws(() => eisGeenLek({ html: lek }), /LEKPOORT VERWERPT/);
  });

  test('eisGeenLek() laat een schoon document door en geeft de uitslag terug', () => {
    const u = eisGeenLek({ html: doc('<p>Een gewoon rapport.</p>') });
    assert.equal(u.ok, true);
  });

  test('schrijfAlsSchoon() schrijft het bestand NIET bij een treffer', () => {
    const map = mkdtempSync(join(tmpdir(), 'lekpoort-'));
    const pad = join(map, 'rapport.html');
    assert.throws(() => schrijfAlsSchoon(pad, lek), /LEKPOORT VERWERPT/);
    assert.equal(existsSync(pad), false, 'het document is alsnog weggeschreven');
  });

  test('schrijfAlsSchoon() schrijft een schoon document wel', () => {
    const map = mkdtempSync(join(tmpdir(), 'lekpoort-'));
    const pad = join(map, 'rapport.html');
    const uit = schrijfAlsSchoon(pad, doc('<p>Een gewoon rapport.</p>'));
    assert.equal(uit.geschreven, true);
    assert.equal(existsSync(pad), true);
  });

  test('schrijfAlsSchoon() waarschuwt dat er nog een OUDERE versie staat', () => {
    const map = mkdtempSync(join(tmpdir(), 'lekpoort-'));
    const pad = join(map, 'rapport.html');
    schrijfAlsSchoon(pad, doc('<p>Oud maar schoon.</p>'));
    assert.throws(() => schrijfAlsSchoon(pad, lek), /OUDERE versie/);
    /* En het oude bestand is NIET verwijderd. Een poort die bestanden opruimt,
       ruimt een keer het verkeerde op. */
    assert.ok(readFileSync(pad, 'utf8').includes('Oud maar schoon'));
  });

  test('één treffer verwerpt het HELE document, niet de regel', () => {
    const u = toetsLek({ html: doc(`<p>Veel goede tekst.</p><p>${sleutel}</p><p>Nog meer goede tekst.</p>`) });
    assert.equal(u.ok, false);
  });
});

/* ====================================================================== 8
   DE FOUTMELDING IS GEREDIGEERD. */
describe('de melding verplaatst het lek niet naar het logboek', () => {
  const sleutel = INTERN[0];

  test('de foutmelding noemt de interne sleutel NIET', () => {
    /* GEMETEN IN DEZE SESSIE: `bewaakPubliekeUitkomst()` in financieel.mjs
       gooit met "de tekst noemt de interne prijspost 'brutomarge_doel_deel'".
       Deze repository is publiek en een CI-logboek is dat ook; een poort die
       de treffer herhaalt, publiceert hem. */
    try {
      eisGeenLek({ html: doc(`<p>${sleutel}</p>`) });
      assert.fail('de poort liet het door');
    } catch (e) {
      assert.match(e.message, /LEKPOORT VERWERPT/);
      assert.ok(!e.message.includes(sleutel), `de melding noemt '${sleutel}' voluit`);
      assert.match(e.message, /F1/);
      assert.match(e.message, /zone/);
    }
  });

  test('de bevinding draagt geen treffer en geen sleutel in de standaardstand', () => {
    const u = toetsLek({ html: doc(`<p>${sleutel}</p>`) });
    for (const b of u.bevindingen) {
      assert.equal(b.treffer, undefined);
      assert.equal(b.sleutel, undefined);
      assert.equal(typeof b.vingerafdruk, 'string');
      assert.equal(b.vingerafdruk.length, 8);
    }
  });

  test('met redactie: false komt de treffer er wel bij, want dat is lokaal werk', () => {
    const u = toetsLek({ html: doc(`<p>${sleutel}</p>`), redactie: false });
    assert.ok(u.bevindingen.some((b) => b.sleutel === sleutel));
  });

  test('de uitslag van controleerLek() wordt geredigeerd overgenomen', () => {
    /* `controleerLek()` zet de sleutel tussen enkele quotes in zijn `waarom`.
       Die tekst reist hier mee en moet onderweg geredigeerd worden. */
    const u = toetsLek({ rapport: { blok: { [sleutel]: 1 } } });
    assert.ok(u.bevindingen.length > 0);
    for (const b of u.bevindingen) {
      assert.ok(!b.waarom.includes(sleutel), `'${b.waarom}' noemt de sleutel`);
    }
  });
});

/* ====================================================================== 9
   DE RUWE SCAN IS DE BODEM. */
describe('een zone die niet te ontleden is, kan een lek niet verbergen', () => {
  const sleutel = INTERN[0];

  test('een niet-afgesloten HTML-commentaar', () => {
    const u = toetsLek({ html: `${doc('<p>x</p>')}<!-- ${sleutel}`, redactie: false });
    assert.equal(u.ok, false);
  });

  test('een verborgen element zonder sluittag', () => {
    const u = toetsLek({ html: `<!doctype html><html><body><div style="display:none">${sleutel}`, redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.niet_gescand.some((n) => n.zone === 'verborgen'), 'de onvolledige zone wordt niet gemeld');
    assert.equal(u.volledig, false);
  });

  test('een ingebed JSON-blok dat geen geldige JSON is', () => {
    const u = toetsLek({
      html: `${doc('<p>x</p>')}<script type="application/json">{ dit is geen json, ${sleutel} }</script>`,
      redactie: false,
    });
    assert.equal(u.ok, false, 'de tekstscan had dit alsnog moeten vinden');
    assert.ok(u.niet_gescand.some((n) => n.zone === 'ingebed_json'));
  });

  test('een JSON-bijlage die niet te ontleden is', () => {
    const u = toetsLek({ json: `{ kapot, ${sleutel} }`, redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.niet_gescand.some((n) => n.zone === 'json'));
  });

  test('een binaire data-URI blokkeert niet, maar wordt wel gemeld', () => {
    /* Een poort die elk ingebed font afkeurt, wordt uitgezet. Hij noemt wat
       hij niet heeft gezien in plaats van groen te melden over het geheel. */
    const u = toetsLek({ html: doc('<style>@font-face{src:url(data:font/woff2;base64,d09GMgABAAAA)}</style><p>x</p>'), redactie: false });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
    assert.equal(u.volledig, false);
    assert.ok(u.niet_gescand.some((n) => n.zone === 'data_uri' && /woff2/.test(n.waarom)));
  });

  test('zonesUit() noemt elke zone die hij niet volledig kon lezen', () => {
    const { nietGescand } = zonesUit('<div hidden>geen sluittag');
    assert.ok(nietGescand.length > 0);
  });

  /* ------------------------------------------------------------------------
     DE BODEM ZELF, EN NIET ALLEEN ZIJN UITKOMST.

     De vijf toetsen hierboven meten dat een lek gevonden WORDT. Die uitkomst
     levert de zone `tekst` ook, en dus pinnen zij de ruwe scan niet. Gemeten
     met een mutatieproef in een kopie van de werkboom (nooit in de werkboom
     zelf): vervang `duw('ruw', bron, null)` in `zonesUit()` door een lege
     opdracht en de hele suite blijft groen op 175/175. De bodem was daarmee
     onbewaakte redundantie: een volgende sessie kon hem schrappen zonder dat
     één poort rood werd.

     De drie toetsen hieronder pinnen de bodem zelf. Zij werken met een
     document waarin één onontsnapte `<` staat — een `&lt;` die niet is
     ontsnapt, en dat is geen verzinsel maar de gewone vorm waarin een renderer
     stukloopt. De tagstripper van de zichtbare tekst eet dan alles tot de
     volgende `>` op, inclusief het lek, en de attribuutontleding slaat het
     over omdat er een spatie achter de `<` staat. Blijft alleen de bodem. */
  const SLOK = (binnen) => doc(`<p>De staffel geldt zolang 2 < ${binnen} > 1 waar is.</p>`);

  test('een onontsnapte < eet de zone op, en alleen de ruwe scan ziet het lek nog', () => {
    const html = SLOK(sleutel);
    const dragers = zonesUit(html).zones
      .filter((z) => typeof z.tekst === 'string' && z.tekst.includes(sleutel))
      .map((z) => z.zone);
    assert.deepEqual(dragers, ['ruw'],
      `de sleutel zit ook in de zone(s) ${dragers.join(', ') || '(geen)'}. `
      + 'Draagt een andere zone hem, dan meet deze toets de bodem niet meer en moet hij scherper; '
      + 'draagt NIEMAND hem, dan is de ruwe scan weg en passeert dit lek de poort.');
    const u = toetsLek({ html, redactie: false });
    assert.equal(u.ok, false, 'de bodem is weg: dit lek passeert de poort ongezien');
    assert.deepEqual([...new Set(u.bevindingen.map((b) => b.zone))], ['ruw']);
  });

  test('en dezelfde patroonlijst loopt over de ruwe tekst, niet alleen de sleutellijst', () => {
    /* SYNTHETISCH BEDRAG, zie de kop van dit bestand. */
    const u = toetsLek({ html: SLOK('kostprijs 42000'), redactie: false });
    assert.equal(u.ok, false, 'F2 draait niet over de ruwe tekst');
    assert.ok(u.bevindingen.some((b) => b.code === 'F2' && b.zone === 'ruw'),
      JSON.stringify(u.bevindingen.map((b) => [b.code, b.zone])));
  });

  test('een script- of stijlblok zonder sluittag wordt GENOEMD, niet stil overgeslagen', () => {
    /* GEMETEN IN DE HERSTELRONDE, en dit was een echt gat: een `<script>`
       zonder `</script>` matchte geen enkel zonepatroon, dus de zone viel weg
       terwijl `volledig` op true bleef. Het lek werd nog wel gevonden (de
       zichtbare tekst en de bodem dragen de bytes), maar de uitslag meldde dat
       hij alles had gelezen. Dat laatste was onwaar. */
    for (const [tag, binnen] of [['script', 'const kostprijs = 42000;'], ['style', '/* kostprijs 42000 */']]) {
      const html = `<!doctype html><html><body><p>x</p><${tag}>${binnen}`;
      const u = toetsLek({ html, redactie: false });
      assert.equal(u.ok, false, `het lek in een onafgesloten <${tag}> werd niet gevonden`);
      assert.equal(u.volledig, false, `de uitslag meldt VOLLEDIG terwijl de <${tag}>-zone wegviel`);
      assert.ok(u.niet_gescand.some((n) => new RegExp(`<${tag}> heeft geen sluittag`).test(n.waarom)),
        JSON.stringify(u.niet_gescand));
    }
  });

  test('en een NET afgesloten script- of stijlblok wordt niet als onvolledig gemeld', () => {
    /* De andere helft: een poort die een gewoon document onvolledig noemt,
       wordt genegeerd. Twee blokken, waarvan het eerste sluit. */
    const u = toetsLek({ html: doc('<script>var a = 1;</script><style>p{color:#000}</style><p>Netto</p>') });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
    assert.deepEqual(u.niet_gescand, []);
  });

  test('de ruwe zone draagt het document ONGESNEDEN, ook als elke ontleding faalt', () => {
    const kapot = [
      doc('<p>x</p>'),
      '<div hidden>geen sluittag',
      `${doc('<p>x</p>')}<!-- een commentaar zonder afsluiting`,
      `${doc('<p>x</p>')}<script type="application/json">{ geen json`,
    ];
    for (const html of kapot) {
      const ruw = zonesUit(html).zones.filter((z) => z.zone === 'ruw');
      assert.equal(ruw.length, 1, `geen bodem voor ${JSON.stringify(html.slice(0, 48))}`);
      assert.equal(ruw[0].tekst, html, 'de bodem is niet het HELE document');
      assert.equal(ruw[0].positie, null, 'de bodem geeft met opzet geen positie');
    }
  });
});

/* ====================================================================== 10
   EEN INTERNE BEREKENING IN EEN ARTEFACT. */
describe('een interne berekening wordt in een artefact gevonden', () => {
  test('het resultaat van berekenIntern() mag nergens in een document staan', () => {
    /* SYNTHETISCHE PRIJZEN, zie de kop van dit bestand. */
    const reg = synthetischRegister();
    const intern = berekenIntern(OPSTELLING, { register: reg, op: BINNEN, testcontext: true });
    const u = toetsLek({ json: JSON.stringify(intern), redactie: false });
    assert.equal(u.ok, false, 'de interne berekening kwam er doorheen');
    assert.ok(u.bevindingen.some((b) => b.code === 'F3'), 'de vertrouwelijkheidsmarkering is niet gezien');
  });

  test('het hele prijsregister in een API-respons wordt gevonden', () => {
    const u = toetsLek({ json: JSON.stringify(ECHT), redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.filter((b) => b.code === 'F1').length >= 1);
  });

  test('een publieke berekening met interne prijzen IN het register blijft schoon', () => {
    /* DE KERN VAN FIN-02. Het register draagt hier wél interne inkoopprijzen —
       anders weigert `prijsVoor()` al voordat hij de waarde leest en gaat de
       val in deze toets nooit af. Het publieke document mag geen spoor van die
       bedragen dragen: niet het getal, niet het afgeronde product, niet de
       naam van de post. */
    const reg = synthetischRegister();
    const r = bereken(OPSTELLING, { register: reg, op: BINNEN, testcontext: true });
    const tekst = JSON.stringify(r);

    for (const sleutel of INTERN) {
      assert.ok(!tekst.includes(sleutel), `de publieke uitkomst noemt ${sleutel}`);
    }
    /* De inkoopprijs is 777,77 en de opstelling is 100 kWp. Het product is
       77.777 en het afgeronde product 77777. Geen van die drie vormen mag
       voorkomen — ook niet als afgeronde tussenstap. */
    for (const vorm of ['777.77', '777,77', '77777', '77.777']) {
      assert.ok(!tekst.includes(vorm), `de publieke uitkomst draagt ${vorm}`);
    }
    const u = toetsLek({ rapport: r, json: tekst, redactie: false });
    /* De uitkomst is synthetisch, dus F4 vuurt — dat hoort. F1, F2 en F3
       mogen niet vuren. */
    for (const code of ['F1', 'F2', 'F3']) {
      assert.ok(!u.bevindingen.some((b) => b.code === code), `${code} vuurde: ${JSON.stringify(u.bevindingen)}`);
    }
  });
});

/* ====================================================================== 11
   DE GEMETEN GRENZEN. Hier staat wat de poort NIET vindt, zodat niemand denkt
   dat hij meer dekt dan hij dekt. */
describe('de gemeten grenzen van deze poort', () => {
  test('een LOS GETAL dat gelijk is aan een interne prijs wordt NIET gevonden', () => {
    /* Dezelfde grens die `controleerLek()` in zijn koptekst noemt, en om
       dezelfde reden: matchen op een getal is onbetrouwbaar zodra de interne
       posten gevuld zijn. Dit is een gemeten grens en geen vergeten geval. */
    const u = toetsLek({ html: doc('<p>777,77</p>') });
    assert.equal(u.ok, true, 'de poort claimt meer dekking dan hij heeft');
  });

  test('de tekstlaag van een PDF wordt niet gelezen', () => {
    /* Deze poort leest HTML en JSON. De PDF komt uit dezelfde HTML, en dat
       maakt het aannemelijk dat hij schoon is — aannemelijk is niet gemeten. */
    assert.equal(typeof toetsLek, 'function');
  });

  test('de vijf regels staan in LEKPOORTEN, zodat een uitslag te lezen is', () => {
    assert.deepEqual(LEKPOORTEN.map((p) => p.code), ['F1', 'F2', 'F3', 'F4', 'F5']);
    for (const p of LEKPOORTEN) assert.ok(p.regel.length > 20, p.code);
  });
});

/* ====================================================================== 12
   DE METING DIE DEZE POORT RECHTVAARDIGT, HERMEETBAAR.

   De koptekst van `lekpoort.mjs` opent met een tabel: `controleerLek()` mist
   vijf van zes documentvormige lekken. Dat is de hele reden dat deze poort
   bestaat. Zonder toets is het een getal uit één sessie dat een lezer wel kan
   nameten maar niemand hermeet — en dan gaat het stil verjaren zodra
   `financieel.mjs` beweegt.

   Wordt een van deze toetsen rood, dan is dat GEEN defect in deze map:
   `controleerLek()` is dan verbeterd, en de tabel in die koptekst moet worden
   herschreven. De tweede helft van elke toets is de eigenlijke eis: wat de
   objectcontrole mist, vindt deze poort. */
describe('controleerLek() op een DOCUMENT — de tabel in de koptekst', () => {
  const ZES = [
    ['HTML-commentaar met kostprijs', '<!-- kostprijs 42000 --><p>x</p>', 'GEMIST'],
    ['zichtbare proza-inkoopprijs', '<p>De inkoopprijs is 42000 euro.</p>', 'GEMIST'],
    ['data-attribuut met brutomarge', '<div data-brutomarge="0.23">x</div>', 'GEMIST'],
    ['zichtbaarheid INTERN in een ingebed JSON-blok', `<script type="application/json">{"post":{"zichtbaarheid":"${PRIJSZICHTBAARHEID.INTERN}"}}</script>`, 'GEMIST'],
    ['verborgen element met kostprijs', '<div style="display:none">kostprijs 42000</div>', 'GEMIST'],
    ['interne postsleutel in commentaar', `<!-- ${INTERN[0]} --><p>x</p>`, 'gevonden'],
  ];

  for (const [naam, binnen, verwacht] of ZES) {
    test(`${naam} — controleerLek(): ${verwacht}`, () => {
      /* ALLE BEDRAGEN HIERBOVEN ZIJN VERZONNEN, zie de kop van dit bestand. */
      const html = doc(binnen);
      const objectcontrole = controleerLek(html, { register: ECHT });
      assert.equal(objectcontrole.ok, verwacht === 'GEMIST',
        `controleerLek() is veranderd: dit lek wordt nu ${objectcontrole.ok ? 'GEMIST' : 'gevonden'} `
        + 'en de tabel in de koptekst van lekpoort.mjs klopt niet meer. Hermeet die tabel.');
      assert.equal(toetsLek({ html, register: ECHT }).ok, false,
        'deze poort mist een lek dat hij volgens zijn eigen koptekst juist dekt');
    });
  }

  test('vijf van de zes, en dat getal staat zo in de koptekst', () => {
    const gemist = ZES.filter(([, binnen]) => controleerLek(doc(binnen), { register: ECHT }).ok).length;
    assert.equal(gemist, 5, `controleerLek() mist er nu ${gemist} van ${ZES.length}; de koptekst zegt vijf van zes`);
  });
});

/* ========================================================== hulpstukken ==== */

/* ALLE PRIJZEN HIERONDER ZIJN VERZONNEN. Zij staan op status SYNTHETISCH en in
   een register dat `test-synthetisch` heet, zodat elke uitkomst die eruit komt
   door F4 wordt tegengehouden. Geen van deze getallen is een prijs van Vibe
   Energy, en er is in deze sessie geen goedgekeurde prijslijst. */
const SYNTHETISCH_PUBLIEK = {
  pv_investering_per_kwp: 1000,
  onderhoud_pv_per_kwp_per_jaar: 10,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.25,
  teruglevertarief_per_kwh: 0.05,
};
const SYNTHETISCH_INTERN = {
  pv_inkoop_per_kwp: 777.77,
  batterij_inkoop_per_kwh: 300,
  laadstation_ac_inkoop_per_stuk: 900,
  montage_uurtarief_intern: 65,
  brutomarge_doel_deel: 0.23,
  kortingsruimte_max_deel: 0.08,
};
const OPSTELLING = {
  pv: { kwp: 100, kwh_per_jaar: 90000 },
  verbruik: { kwh_per_jaar: 140000, eigengebruiksdeel: 0.6 },
};

function synthetischRegister() {
  const waarden = { ...SYNTHETISCH_PUBLIEK, ...SYNTHETISCH_INTERN };
  const posten = ECHT.posten.map((p) => {
    if (!(p.sleutel in waarden)) return p;
    return {
      ...p,
      status: PRIJSSTATUS.SYNTHETISCH,
      versie: 'synthetisch-1',
      geldig_van: '2026-01-01',
      geldig_tot: null,
      waarde: waarden[p.sleutel],
      goedgekeurd_door: null,
    };
  });
  return valideerRegister({ ...ECHT, versie: 'test-synthetisch', posten }, 'synthetisch testregister');
}

/**
 * Een volledig gevulde, volledig SYNTHETISCHE feitenverzameling, zodat de
 * renderer al zijn modules en al zijn eigen tekst afdrukt. Alleen zo meet de
 * negatieve toets het document dat een klant werkelijk krijgt.
 */
function volledigeFeiten() {
  return {
    _aanvraag: { vastgoedtype: 'bedrijfspand' },
    gemeente: { gemeentecode: '0202', naam: 'Arnhem', provincie: 'Gelderland', slug: 'arnhem' },
    geoBron: {
      bron: 'PDOK Locatieserver v3_1 (bron: BZK Bestuurlijke Grenzen)',
      endpoint: 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free',
      ophaaldatum: '2026-10-10',
    },
    adres: {
      status: STATUS.GEMETEN, matchkwaliteit: 'A', bron: 'PDOK Locatieserver',
      herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: {
        weergavenaam: 'Teststraat 1, 1234AB Arnhem', vbo_id: '0202010000000001',
        gemeentecode: '0202', gemeentenaam: 'Arnhem', provincienaam: 'Gelderland',
        postcode: '1234AB', straat: 'Teststraat', huisnummer: 1, woonplaats: 'Arnhem',
        coordinaat: 'POINT(5.9 51.98)', adressen_met_dit_huisnummer: 1,
      },
    },
    verblijfsobject: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:verblijfsobject)',
      herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: {
        identificatie: '0202010000000001', pand_id: '0202100000000001',
        oppervlakte_m2: 500, gebruiksdoel: 'industriefunctie', bouwjaar: 1996,
        adresregel: 'Teststraat 1, 1234AB Arnhem', postcode: '1234AB', woonplaats: 'Arnhem',
      },
    },
    pand: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:pand)',
      herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: {
        identificatie: '0202100000000001', bouwjaar: 1996, status: 'Pand in gebruik',
        gebruiksdoel: 'industriefunctie', oppervlakte_min: 500, oppervlakte_max: 500,
        aantal_verblijfsobjecten: 1,
      },
    },
    dak: {
      status: STATUS.GEMETEN, bron: '3DBAG', herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: {
        opp_dak_plat_m2: 600, opp_dak_schuin_m2: 0, opp_dak_totaal_m2: 600,
        dak_type: 'horizontal', bouwlagen: 2, hoogte_boven_maaiveld_m: 8.2,
        opp_grondvlak_m2: 620, glasdak: false,
      },
    },
    opbrengst: {
      status: STATUS.GEMETEN, bron: 'PVGIS (JRC, Europese Commissie)',
      herkomst: HERKOMST.INDICATIEVE_SCHATTING, opgehaald: '2026-11-29',
      waarde: {
        kwh_per_kwp_per_jaar: 1000,
        aannames: { hellingshoek_graden: 35, azimut_graden: 0, systeemverlies_procent: 14 },
        modelversie: 'PVGIS-SARAH3',
      },
    },
    netbeheerder: {
      status: STATUS.GEMETEN, bron: 'Netbeheerderregister', herkomst: HERKOMST.AFGELEID, opgehaald: '2026-10-10',
      waarde: { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', alternatieven: [] },
    },
    projecten: { status: STATUS.ONBEKEND, waarde: null, waarom: 'nog geen project in dit gebied', bron: 'Eigen projectregister' },
    congestie: capaciteitskaart(),
    vestigingen: { status: STATUS.ONBEKEND, waarde: null },
    bedrijfstakken: { status: STATUS.ONBEKEND, waarde: null },
    _geweigerd: [{ bron: 'EP-Online', veld: 'energielabel', reden: 'geen sleutel' }],
    _bronhashes: { 'data/geo/gemeenten.json': 'abc123def456' },
  };
}
