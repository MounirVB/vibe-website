/* ============================================================================
   DE OPPORTUNITY MATRIX ALS FIGUUR — §29
   ----------------------------------------------------------------------------
   WAT ER STUK WAS. `kansenMatrix()` staat gebouwd en uitvoerig getoetst in
   design/grafiek.mjs, en had buiten `test/grafiek.test.mjs` NUL aanroepers.
   Gemeten op de herbouwde momentopname van deze repository: geen enkel
   gerenderd blad bevatte de figuur of haar aria-tekst. §29 noemt de Opportunity
   Matrix bij de onderdelen die visueel beter moeten; wat er stond was een
   tabel met drie kolommen.

   De figuur is NIET opnieuw gebouwd — §7 verbiedt een tweede
   rendercomponent. Wat hier wordt getoetst is de AFBEELDING van de assen op de
   negen cellen en de AANROEP, en dat zijn precies de twee dingen die ontbraken.

   DE AFBEELDING IS EEN REDUCTIE EN GEEN NIEUWE AS. `impact` komt van de as
   COMMERCIEEL en `haalbaarheid` van de as TECHNISCH, beide uit
   kansen/assen.mjs. Er wordt geen samengestelde score gemaakt — dat verbiedt
   assen.mjs met zoveel woorden — en geen enkele onbekende waarde valt op een
   middenwaarde terug: rechtsboven betekent 'nu doen', en daar hoort een
   oplossing waarvan de techniek niet is vastgesteld niet te staan.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { MODULES, kansenmatrixFiguur, IMPACT_VAN_COMMERCIEEL, HAALBAARHEID_VAN_TECHNISCH } from '../modules.mjs';
import { MODULESTATUS } from '../contracten.mjs';
import { COMMERCIEEL, TECHNISCH, KLASSE, URGENTIE, FINANCIEEL, BEWIJS, COLLECTIEF } from '../kansen/assen.mjs';
import { uitMomentopname } from '../engine.mjs';

const MOMENTOPNAME = 'uitvoer/rapporten/momentopnamen/dv1-58be9e8ad2d892c6.json';

/** Een kansobject in de vorm die `kansenModule()` teruggeeft. */
const kans = (naam, commercieel, technisch, klasse = KLASSE.CONCREET) => ({
  sleutel: naam.toLowerCase(), naam, commercieel, technisch,
  financieel: FINANCIEEL.GEEN_PRIJS, bewijs: BEWIJS.GEMETEN, urgentie: URGENTIE.GEEN,
  collectief: COLLECTIEF.ALLEEN, klasse, waarom: 'voor deze toets', signalen: [],
  uitsluitingen: [], vervolggegevens: [], data: { tekst: '' },
});

/* ==========================================================================
   DEEL 1 · de afbeelding dekt ELKE waarde van beide assen
   --------------------------------------------------------------------------
   Een afbeelding met een gat laat een kans stil uit de figuur verdwijnen, of
   — erger — `keurMatrix()` weigert de hele figuur en dan verschijnt zij
   nergens. Beide tabellen worden daarom tegen de ENUMERATIE gelegd en niet
   tegen een lijst in deze toets.
   ========================================================================== */
describe('de afbeelding van de assen op de drie niveaus is volledig', () => {
  test('elke COMMERCIEEL-waarde heeft een impactniveau', () => {
    for (const w of Object.keys(COMMERCIEEL)) {
      assert.ok(['laag', 'midden', 'hoog'].includes(IMPACT_VAN_COMMERCIEEL[w]),
        `COMMERCIEEL.${w} valt op '${IMPACT_VAN_COMMERCIEEL[w]}'`);
    }
    assert.equal(Object.keys(IMPACT_VAN_COMMERCIEEL).length, Object.keys(COMMERCIEEL).length,
      'de tabel draagt een sleutel die geen COMMERCIEEL-waarde is');
  });

  test('elke TECHNISCH-waarde heeft een haalbaarheidsniveau', () => {
    for (const w of Object.keys(TECHNISCH)) {
      assert.ok(['laag', 'midden', 'hoog'].includes(HAALBAARHEID_VAN_TECHNISCH[w]),
        `TECHNISCH.${w} valt op '${HAALBAARHEID_VAN_TECHNISCH[w]}'`);
    }
    assert.equal(Object.keys(HAALBAARHEID_VAN_TECHNISCH).length, Object.keys(TECHNISCH).length,
      'de tabel draagt een sleutel die geen TECHNISCH-waarde is');
  });

  test('ONBEKEND valt LAAG en nooit MIDDEN — rechtsboven betekent "nu doen"', () => {
    assert.equal(IMPACT_VAN_COMMERCIEEL.ONBEKEND, 'laag');
    assert.equal(HAALBAARHEID_VAN_TECHNISCH.ONBEKEND, 'laag');
    /* En een belemmering of een uitsluiting is géén middenweg. */
    assert.equal(HAALBAARHEID_VAN_TECHNISCH.BELEMMERD, 'laag');
    assert.equal(HAALBAARHEID_VAN_TECHNISCH.ONMOGELIJK, 'laag');
    assert.equal(IMPACT_VAN_COMMERCIEEL.GEEN, 'laag');
  });

  test('een onbekende as is een FOUT en geen stille middenwaarde', () => {
    /* `TABEL['constructor']` gaf vóór witteLijst() een FUNCTIE terug, en die is
       waarheidswaar. Een as die zo'n waarde zou dragen, hoort hier te knallen. */
    assert.equal(IMPACT_VAN_COMMERCIEEL.constructor, undefined);
    assert.equal(HAALBAARHEID_VAN_TECHNISCH.constructor, undefined);
    assert.throws(() => kansenmatrixFiguur([kans('Zon', 'VERZONNEN', TECHNISCH.AANGETOOND)]),
      /VERZONNEN/);
  });
});

/* ==========================================================================
   DEEL 2 · de figuur zelf
   ========================================================================== */
describe('kansenmatrixFiguur bouwt een grafiekblok of niets', () => {
  test('zonder kansen is er geen figuur, en geen leeg blok', () => {
    assert.equal(kansenmatrixFiguur([]), null);
    assert.equal(kansenmatrixFiguur(null), null);
    assert.equal(kansenmatrixFiguur(undefined), null);
  });

  test('alleen de kansen die het kernrapport BEHANDELT komen in de figuur', () => {
    const b = kansenmatrixFiguur([
      kans('Zonnepanelen', COMMERCIEEL.AANGETOOND, TECHNISCH.AANGETOOND, KLASSE.CONCREET),
      kans('Batterijopslag', COMMERCIEEL.PLAUSIBEL, TECHNISCH.WAARSCHIJNLIJK, KLASSE.KANSRIJK),
      kans('Collectief', COMMERCIEEL.AANGETOOND, TECHNISCH.ONBEKEND, KLASSE.COLLECTIEF),
      kans('Warmtepompen', COMMERCIEEL.ONBEKEND, TECHNISCH.ONBEKEND, KLASSE.ONVOLDOENDE),
      kans('Noodstroom', COMMERCIEEL.GEEN, TECHNISCH.ONMOGELIJK, KLASSE.NIET_RELEVANT),
    ]);
    assert.equal(b.soort, 'grafiek');
    assert.ok(b.svg.includes('Zonnepanelen'));
    assert.ok(b.svg.includes('Batterijopslag'));
    assert.ok(b.svg.includes('Collectief'));
    assert.equal(b.svg.includes('Warmtepompen'), false,
      'een oplossing waarover wij niets kunnen zeggen hoort niet in de figuur te staan');
    assert.equal(b.svg.includes('Noodstroom'), false);
    /* En de voet zegt hoeveel er buiten de figuur blijven. Anders leest de
       figuur als de volledige beoordeling, en dat is zij niet. */
    assert.match(b.voet, /2/);
  });

  test('de figuur draagt een hoogte in millimeter, want de bladvuller rekent ermee', () => {
    const b = kansenmatrixFiguur([kans('Zon', COMMERCIEEL.AANGETOOND, TECHNISCH.AANGETOOND)]);
    assert.equal(typeof b.hoogteMm, 'number');
    assert.ok(b.hoogteMm > 0, `hoogteMm = ${b.hoogteMm}`);
  });

  test('de aria-tekst noemt per oplossing zijn cel', () => {
    const b = kansenmatrixFiguur([kans('Zon', COMMERCIEEL.AANGETOOND, TECHNISCH.WAARSCHIJNLIJK)]);
    assert.match(b.svg, /impact hoog, haalbaarheid midden/);
  });

  test('uitsluitend de kernklassen wegen mee; is er niets te doen, dan is er geen figuur', () => {
    const b = kansenmatrixFiguur([
      kans('Warmtepompen', COMMERCIEEL.ONBEKEND, TECHNISCH.ONBEKEND, KLASSE.ONVOLDOENDE),
    ]);
    assert.equal(b, null, 'een figuur met nul cellen is geen figuur');
  });
});

/* ==========================================================================
   DEEL 3 · DE AANROEP — en dit is het gat dat het cluster noemde
   ========================================================================== */
describe('de kansenmodule levert de figuur in het document', () => {
  const kansenmodule = MODULES.find((m) => m.sleutel === 'kansen');

  test('de registratie draagt de figuur in `na` en NIET als wikkel om `fn`', () => {
    assert.ok(kansenmodule, 'er is geen module met sleutel kansen');
    /* `fn` MOET DE GEÏMPORTEERDE MODULEFUNCTIE BLIJVEN. De brongraaf leidt het
       BESTAND van een module af uit `fn.name` plus de importregels van
       modules.mjs (scripts/sync/graaf.mjs, `moduleBestanden()`). Een wikkel
       staat in geen importregel, en dan geldt de kansenmodule als lokaal en
       leest zij in de graaf NUL feiten — gemeten met
       scripts/sync/test/graaf.test.mjs, dat daarop twee keer rood ging. */
    assert.equal(kansenmodule.fn.name, 'kansenModule',
      `fn heet '${kansenmodule.fn.name}'; de brongraaf vindt dan geen importregel voor deze `
      + 'module en verliest haar hele keten bron → feit → module');
    assert.equal(typeof kansenmodule.na, 'function',
      'de figuur hoort in `na` te staan, als nabewerking op de uitkomst');
    /* En `na` doet werkelijk iets: op een GEREED module met kansen komt er een
       grafiekblok bij. Zonder deze regel zou een leeg `na` ook slagen. */
    const kaal = {
      sleutel: 'kansen', status: MODULESTATUS.GEREED, blokken: [{ soort: 'tabel', rijen: [['a']] }],
      kansen: [{ naam: 'Zon op dak', klasse: 'CONCREET', commercieel: 'AANGETOOND', technisch: 'AANGETOOND' }],
    };
    assert.deepEqual(kansenmodule.na(kaal).blokken.map((b) => b.soort), ['grafiek', 'tabel']);
  });

  test('op het herbouwde echte rapport staat de figuur in het kansenblad', () => {
    /* GEEN SYNTHETISCHE FEITEN. Deze momentopname ligt in de repository en
       wordt zonder één netwerkverzoek herbouwd; zij is het enige echte
       rapport dat deze toets kan lezen. */
    const { rapport } = uitMomentopname(MOMENTOPNAME);
    assert.equal(rapport.status, 'GEREED', rapport.waarom || '');
    const m = rapport.modules.find((x) => x.sleutel === 'kansen');
    assert.equal(m.status, MODULESTATUS.GEREED);
    const figuren = (m.blokken || []).filter((b) => b.soort === 'grafiek');
    assert.equal(figuren.length, 1, `het kansenblad draagt ${figuren.length} figuren`);
    assert.match(figuren[0].svg, /<svg/);
    assert.match(figuren[0].svg, /impact (laag|midden|hoog), haalbaarheid (laag|midden|hoog)/);
  });

  test('de figuur staat VOOR de tabel: eerst het beeld, dan het detail', () => {
    const { rapport } = uitMomentopname(MOMENTOPNAME);
    const m = rapport.modules.find((x) => x.sleutel === 'kansen');
    const soorten = (m.blokken || []).map((b) => b.soort);
    const figuur = soorten.indexOf('grafiek');
    const tabel = soorten.indexOf('tabel');
    assert.notEqual(figuur, -1, 'geen figuur op het kansenblad');
    if (tabel !== -1) {
      assert.ok(figuur < tabel, `figuur op ${figuur}, tabel op ${tabel}: ${soorten.join(', ')}`);
    }
  });

  test('de bestaande inhoud is er NOG, en de figuur is dus bijgekomen en niet in plaats van', () => {
    /* §5: verwijder geen oorspronkelijke functionaliteit om een requirement
       eenvoudiger af te ronden. De tabel met de beoordeling en de volledige
       matrix in de bijlage moeten alle twee blijven staan. */
    const { rapport } = uitMomentopname(MOMENTOPNAME);
    const m = rapport.modules.find((x) => x.sleutel === 'kansen');
    assert.ok((m.blokken || []).some((b) => b.soort === 'tabel' || b.soort === 'stappen'),
      'het kansenblad draagt geen tabel en geen stappen meer');
    assert.ok((m.bijlage?.blokken || []).some((b) => b.soort === 'tabel'),
      'de volledige beoordeling in de technische bijlage is verdwenen');
    assert.ok(Array.isArray(m.kansen) && m.kansen.length > 0,
      'het machineleesbare kansenveld is verdwenen');
    assert.ok(m.bronnen.length > 0, 'de bronnen van de kansenmodule zijn verdwenen');
  });
});
