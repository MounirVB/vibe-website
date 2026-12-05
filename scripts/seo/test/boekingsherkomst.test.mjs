/* ============================================================================
   TOETS — DE HERKOMST OP DE AFSPRAAKKNOP, EN DE POPUP DIE ERDOOR KAN BREKEN
   ----------------------------------------------------------------------------
   WAT DEZE BUNDEL MEET, en waarom elk van de vier blokken een defect kan
   vinden dat eerder onzichtbaar was.

   1 · HET CONTRACT MET EEN EXTERNE DIENST. Calendly meldt precies vijf
       utm-velden terug (gemeten in zijn eigen OpenAPI-schema, zie
       lib/boekingsherkomst.mjs). Een parameter die daar niet in staat, is een
       langere URL zonder attributie. Het defect dat dit blok vindt: iemand zet
       `van=` of `rapportagetype=` op een Calendly-link omdat die namen elders
       in deze repository wél werken, en de meting ziet er daarna uit alsof de
       herkomst doorkomt.

   2 · DE PREFIXINVARIANT, EN ZIJ IS DE GEVAARLIJKSTE VAN DE VIER.
       `vibe/chrome.js` herkent een afspraakknop aan `h.indexOf(BOEKING) === 0`
       — een PREFIXvergelijking op de volledige URL. Zet de verrijking de
       utm-parameters vóór `hide_gdpr_banner=1`, dan is die vergelijking
       onwaar, opent de Calendly-popup niet meer en navigeert elke
       afspraakknop van de site af. Veertig knoppen op dertig pagina's, in
       stilte, zonder dat één andere toets rood wordt. Dit blok leest de
       CONSTANTE uit chrome.js zelf in plaats van hem over te typen.

   3 · DE SITE, EN NIET EEN VOORBEELD. Elke afspraakknop in de webwortel moet
       herkomst dragen die TERUGLEEST naar de pagina waar hij op staat. Een
       knop op /energy-hubs die `utm_content=index` draagt, is erger dan geen
       knop: hij wijst de omzet aan de verkeerde pagina toe.

   4 · OMKEERBAARHEID. Dit raakt dertig bestanden tegelijk. Een pas die je niet
       byte-identiek kunt terugdraaien, hoor je niet te draaien.

   GEEN GEPIND AANTAL. Nergens staat 30 of 40. De verzameling wordt gemeten en
   de EIGENSCHAP wordt getoetst; dat er iets gemeten is, wordt wel geëist —
   anders is een bundel die nul knoppen vindt per ongeluk groen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

import {
  CALENDLY_UTM, CALENDLY_DOORGEEFVELDEN, CALENDLY_NIET_GEBRUIKT,
  UTM_SOURCE, UTM_MEDIUM, MAXLENGTE_UTM,
  boekingsherkomst, boekingsUrl, herkomstUit, draagtHerkomst, isBoekingsUrl, zonderUtm,
} from '../lib/boekingsherkomst.mjs';
import { verrijkBoekingen, draaiBoekingenTerug, boekingscontext } from '../lib/boekingspas.mjs';
import { MAXLENGTE } from '../conversie.mjs';
import { zonderCommentaar } from '../../qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const BASIS = 'https://calendly.com/vibeenergy-sales/30min?hide_gdpr_banner=1';

const classificatie = JSON.parse(
  readFileSync(join(WORTEL, 'data', 'seo', 'paginaclassificatie.json'), 'utf8'),
);
const perUrl = new Map(classificatie.paginas.map((p) => [p.url, p]));

/* Elke afspraakknop in de webwortel, met de pagina waar hij op staat. Dit is
   een MEETSTAP en geen aanname: de verzameling komt uit de bestanden. */
const BOEKINGSLINK_LEES = /<a\s[^>]*?href="(https?:\/\/(?:www\.)?calendly\.com[^"]*)"[^>]*>/g;
const ontEscape = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"');

function knoppenInWebwortel() {
  const uit = [];
  for (const bestand of readdirSync(WORTEL).filter((f) => f.endsWith('.html')).sort()) {
    const html = readFileSync(join(WORTEL, bestand), 'utf8');
    const url = bestand === 'index.html' ? '/' : `/${bestand.replace(/\.html$/, '')}`;
    for (const m of html.matchAll(BOEKINGSLINK_LEES)) {
      uit.push({ bestand, url, pagina: perUrl.get(url) || null, href: ontEscape(m[1]) });
    }
  }
  return uit;
}

/* ============================================================================
   1 · HET CONTRACT MET CALENDLY
   ========================================================================== */
describe('alleen de parameters die Calendly terugmeldt', () => {
  test('de uitgegeven parameters zitten alle in het doorgeefcontract', () => {
    const prm = boekingsherkomst({
      route: 'energy-hubs', paginatype: 'oplossing',
      rapportagetype: 'collectieve-verkenning', zoekintentie: 'energy hub',
      campagne: 'nieuwsbrief-december',
    });
    for (const naam of Object.keys(prm)) {
      assert.ok(CALENDLY_DOORGEEFVELDEN.includes(naam),
        `de parameter '${naam}' staat niet in Invitee.tracking van Calendly; hij komt dus niet `
        + 'terug uit de boeking en suggereert een attributie die niemand kan uitlezen');
    }
  });

  test('de parameters van de EIGEN aanvraagreis komen hier NIET op', () => {
    /* Dit is de verwisseling die dit blok moet voorkomen: `van`, `intentie`,
       `paginatype`, `product` en `rapportagetype` zijn de namen die
       aanvraag/aanvraag.js leest. Op een Calendly-link zijn zij aantoonbaar
       zinloos. */
    const prm = boekingsherkomst({
      route: 'index', paginatype: 'home', rapportagetype: 'netcongestieanalyse',
      zoekintentie: 'merknavigatie',
    });
    for (const eigen of ['van', 'p', 'intentie', 'paginatype', 'product', 'rapportagetype', 'type', 'gebied']) {
      assert.ok(!(eigen in prm),
        `'${eigen}' is een parameter van de eigen aanvraagreis en staat op een Calendly-link`);
    }
  });

  test('salesforce_uuid blijft leeg, met de reden erbij', () => {
    const prm = boekingsherkomst({ route: 'index', paginatype: 'home' });
    assert.ok(!('salesforce_uuid' in prm));
    assert.ok(Object.keys(CALENDLY_NIET_GEBRUIKT).length > 0,
      'het zesde veld van InviteeTracking staat nergens met een reden; dan lijkt het vergeten');
    for (const [veld, waarom] of Object.entries(CALENDLY_NIET_GEBRUIKT)) {
      assert.ok(waarom.length > 30, `${veld} draagt geen reden van betekenis`);
    }
  });

  test('zonder bronpagina komt er GEEN halve herkomst', () => {
    assert.equal(boekingsherkomst({ paginatype: 'home', zoekintentie: 'x' }), null);
    assert.equal(boekingsherkomst({ route: '  ' }), null);
    assert.equal(boekingsUrl(BASIS, null), BASIS,
      'zonder parameters hoort de URL onveranderd terug te komen');
  });
});

/* ============================================================================
   2 · DE PREFIXINVARIANT — DE POPUP VAN vibe/chrome.js
   ========================================================================== */
describe('de verrijkte URL blijft een boekingsknop voor vibe/chrome.js', () => {
  /* DE CONSTANTE WORDT GELEZEN EN NIET OVERGETYPT. Een toets die zijn eigen
      kopie van BOEKING draagt, blijft groen nadat iemand die in chrome.js
      heeft veranderd — en dan meet hij een afspraak met zichzelf.
      `zonderCommentaar()` eerst, want een toelichting in dat bestand noemt de
      URL ook en dan leest deze toets een beschrijving in plaats van code. */
  const chrome = zonderCommentaar(readFileSync(join(WORTEL, 'vibe', 'chrome.js'), 'utf8'));
  const mBoeking = /var BOEKING = '([^']+)'/.exec(chrome);

  test('de boekingsconstante is in vibe/chrome.js te vinden', () => {
    assert.ok(mBoeking, 'var BOEKING staat niet meer in vibe/chrome.js; deze toets meet niets');
  });

  test('de herkenning in chrome.js is nog steeds een PREFIXvergelijking', () => {
    /* Zou zij een gelijkheidsvergelijking worden, dan breekt elke verrijkte
       knop en is deze hele bundel misleidend groen. */
    assert.match(chrome, /indexOf\(BOEKING\)\s*===\s*0/,
      'vibe/chrome.js herkent een afspraakknop niet meer met indexOf(BOEKING) === 0; de '
      + 'invariant die deze bundel bewaakt, bestaat dan niet meer en de verrijking moet '
      + 'tegen de NIEUWE regel worden gemeten');
  });

  test('elke verrijkte URL begint met de oorspronkelijke', () => {
    const basis = mBoeking[1];
    for (const ctx of [
      { route: 'index', paginatype: 'home', rapportagetype: 'netcongestieanalyse', zoekintentie: 'merknavigatie' },
      { route: 'contact', paginatype: 'contact', zoekintentie: 'contact en aanvraag' },
      { route: 'project-ratio-16', paginatype: 'project', rapportagetype: 'netcongestieanalyse', campagne: 'adwords' },
    ]) {
      const url = boekingsUrl(basis, boekingsherkomst(ctx));
      assert.equal(url.indexOf(basis), 0,
        `de verrijkte URL begint niet met ${basis}; vibe/chrome.js opent de popup dan niet meer `
        + `en de knop navigeert van de site af:\n  ${url}`);
      assert.ok(url.length > basis.length, 'er is niets toegevoegd');
    }
  });

  test('elke afspraakknop OP SCHIJF voldoet aan die invariant', () => {
    const basis = mBoeking[1];
    const knoppen = knoppenInWebwortel();
    assert.ok(knoppen.length > 0,
      'er is geen enkele afspraakknop gevonden in de webwortel; deze toets meet dan niets');
    for (const k of knoppen) {
      assert.equal(k.href.indexOf(basis), 0,
        `${k.bestand} draagt een afspraakknop die niet met de boekings-URL begint; de popup van `
        + `vibe/chrome.js opent daar niet:\n  ${k.href}`);
    }
  });
});

/* ============================================================================
   3 · DE HERKOMST LEEST TERUG, OP ELKE PAGINA VAN DE SITE
   ========================================================================== */
describe('de herkomst leest terug naar de pagina waar de knop staat', () => {
  test('wat erin gaat, komt eruit', () => {
    const ctx = {
      route: 'industrie-vastgoed', paginatype: 'sector',
      rapportagetype: 'vastgoedenergieanalyse',
      zoekintentie: 'kantoren en commercieel vastgoed',
    };
    const uit = herkomstUit(boekingsUrl(BASIS, boekingsherkomst(ctx)));
    assert.equal(uit.draagt, true, uit.grond);
    assert.equal(uit.bronpagina, ctx.route);
    assert.equal(uit.rapportagetype, ctx.rapportagetype);
    assert.equal(uit.zoekintentie, ctx.zoekintentie);
    assert.equal(uit.campagne, null, 'er is geen campagne meegegeven en er staat er een');
    assert.deepEqual(uit.vreemde_parameters, []);
  });

  test('een ECHTE campagne gaat vóór het rapportagetype en blijft als campagne leesbaar', () => {
    const uit = herkomstUit(boekingsUrl(BASIS, boekingsherkomst({
      route: 'laadplein', paginatype: 'oplossing', rapportagetype: 'laadpleinanalyse',
      campagne: 'nieuwsbrief-december',
    })));
    assert.equal(uit.campagne, 'nieuwsbrief-december');
    assert.equal(uit.rapportagetype, null,
      'de campagne en het rapportagetype vielen op hetzelfde slot samen; dan leest een analist '
      + 'een advertentiecampagne waar een productnaam staat');
  });

  test('DRIETALLIG: geen boekingslink is `null` en niet `false`', () => {
    assert.equal(draagtHerkomst('/aanvraag?van=energy-hubs&rapportagetype=zonpotentieel'), null);
    assert.equal(draagtHerkomst(''), null);
    assert.equal(draagtHerkomst(null), null);
    assert.equal(draagtHerkomst('#aanvraag'), null);
    assert.equal(draagtHerkomst(BASIS), false,
      'een Calendly-link ZONDER herkomst hoort false te geven; dat is de gemeten beginsituatie');
    assert.ok(isBoekingsUrl(BASIS) && !isBoekingsUrl('/contact'));
  });

  test('een eigen parameter op een Calendly-link wordt GEMELD en niet als herkomst gelezen', () => {
    const uit = herkomstUit(`${BASIS}&van=energy-hubs&rapportagetype=zonpotentieel`);
    assert.equal(uit.draagt, false,
      '`van=` werd als herkomst gelezen terwijl Calendly hem niet terugmeldt; dan bevestigt deze '
      + 'laag een attributie die nergens aankomt');
    assert.deepEqual(uit.vreemde_parameters.sort(), ['rapportagetype', 'van']);
    assert.match(uit.grond, /niet terugmeldt/);
  });

  test('ELKE afspraakknop op schijf leest terug naar zijn eigen pagina', () => {
    const knoppen = knoppenInWebwortel();
    assert.ok(knoppen.length > 0, 'er is geen afspraakknop gevonden; deze toets meet dan niets');
    const zonder = [];
    for (const k of knoppen) {
      const uit = herkomstUit(k.href);
      if (uit.draagt !== true) { zonder.push(`${k.bestand}: ${uit.grond}`); continue; }
      const verwacht = k.url === '/' ? 'index' : k.url.replace(/^\//, '');
      assert.equal(uit.bronpagina, verwacht,
        `${k.bestand} wijst zijn boeking toe aan '${uit.bronpagina}' in plaats van aan '${verwacht}'; `
        + 'dan komt de omzet bij de verkeerde pagina terecht');
      if (k.pagina?.rapportagetype) {
        assert.equal(uit.rapportagetype, k.pagina.rapportagetype,
          `${k.bestand} draagt rapportagetype '${uit.rapportagetype}' terwijl de classificatie `
          + `'${k.pagina.rapportagetype}' zegt`);
      }
    }
    assert.deepEqual(zonder, [],
      `${zonder.length} van de ${knoppen.length} afspraakknoppen draagt geen herkomst; een `
      + 'bezoeker die daar een afspraak maakt, komt bij sales aan zonder bronpagina:\n  '
      + zonder.join('\n  '));
  });
});

/* ============================================================================
   4 · OMKEERBAAR EN IDEMPOTENT, OP DE ECHTE BESTANDEN
   ========================================================================== */
describe('de pas is idempotent en byte-identiek omkeerbaar', () => {
  test('twee keer verrijken levert dezelfde URL', () => {
    const prm = boekingsherkomst({ route: 'microgrids', paginatype: 'oplossing', rapportagetype: 'ems-verkenning' });
    const een = boekingsUrl(BASIS, prm);
    assert.equal(boekingsUrl(een, prm), een);
    assert.equal(zonderUtm(een), BASIS,
      'zonderUtm() levert niet de oorspronkelijke URL terug; dan is de pas niet idempotent');
  });

  test('verrijken en terugdraaien geeft het bestand BYTE-IDENTIEK terug', () => {
    const paginas = classificatie.paginas.filter((p) => {
      const bestand = p.url === '/' ? 'index.html' : `${p.url.replace(/^\//, '')}.html`;
      if (bestand.includes('/')) return false; // alleen de webwortel; die draagt de knoppen
      try { return /calendly\.com/.test(readFileSync(join(WORTEL, bestand), 'utf8')); } catch { return false; }
    });
    assert.ok(paginas.length > 0, 'geen enkele pagina met een afspraakknop gevonden');

    for (const p of paginas) {
      const bestand = p.url === '/' ? 'index.html' : `${p.url.replace(/^\//, '')}.html`;
      const opSchijf = readFileSync(join(WORTEL, bestand), 'utf8');
      /* EERST TERUG NAAR DE NULSTAND, want het bestand op schijf is al
         verrijkt. Daarna heen en terug: dat is de eigenschap die telt. */
      const naakt = draaiBoekingenTerug(opSchijf).html;
      const verrijkt = verrijkBoekingen(naakt, p).html;
      assert.notEqual(verrijkt, naakt, `${bestand}: de verrijking veranderde niets`);
      assert.equal(draaiBoekingenTerug(verrijkt).html, naakt,
        `${bestand}: na terugdraaien is het bestand niet byte-identiek aan de nulstand`);
      /* EN HEEN IS IDEMPOTENT: twee keer verrijken is één keer verrijken. */
      assert.equal(verrijkBoekingen(verrijkt, p).html, verrijkt,
        `${bestand}: een tweede verrijking verandert het bestand nog een keer`);
    }
  });

  test('de context van een knop komt uit de classificatie en niet uit de knop', () => {
    /* Zou `boekingscontext()` iets uit de HTML halen, dan zou een eerder
       verrijkte knop zijn eigen waarde terugvoeden en zou een correctie in de
       classificatie nooit doorkomen. */
    const p = perUrl.get('/energy-hubs');
    assert.ok(p, '/energy-hubs staat niet in de paginaclassificatie');
    assert.deepEqual(boekingscontext(p), {
      route: 'energy-hubs',
      paginatype: p.paginatype,
      rapportagetype: p.rapportagetype,
      zoekintentie: p.intentie_primair,
      campagne: null,
    });
  });
});

/* ============================================================================
   5 · DE GRENZEN — ÉÉN WAARDE, ÉÉN GRENS
   ========================================================================== */
describe('de afkapgrens is dezelfde als die van de eigen aanvraagreis', () => {
  test('de zoekintentie wordt op dezelfde lengte afgekapt als `intentie=`', () => {
    assert.equal(MAXLENGTE_UTM, MAXLENGTE.intentie,
      'de zoekintentie wordt op twee verschillende lengtes afgekapt, afhankelijk van welke knop '
      + 'de bezoeker neemt; dan geeft dezelfde pagina twee verschillende intenties door');
  });

  test('een te lange waarde wordt afgekapt en niet geweigerd', () => {
    const lang = 'a'.repeat(MAXLENGTE_UTM + 40);
    const prm = boekingsherkomst({ route: 'index', paginatype: 'home', zoekintentie: lang });
    assert.equal(prm.utm_term.length, MAXLENGTE_UTM);
  });

  test('de vaste velden hebben één bron', () => {
    assert.equal(UTM_MEDIUM, 'website');
    assert.ok(/^[a-z0-9.-]+$/.test(UTM_SOURCE), `utm_source '${UTM_SOURCE}' is geen host`);
    assert.ok(!UTM_SOURCE.startsWith('www.'), 'utm_source draagt een www.-prefix');
    assert.equal(CALENDLY_UTM.length, 5);
  });
});

/* ============================================================================
   6 · DE HEADERKNOP VAN vibe/chrome.js — 434 PAGINA'S DIE §14 NIET NOEMT
   ----------------------------------------------------------------------------
   GEMETEN OP 5 DECEMBER 2026:

     grep -rl 'vibe/chrome.js' --include='*.html' . | wc -l   ->  434

   Op elke van die pagina's rendert chrome.js twee afspraakknoppen — één in de
   header en één in het mobiele menu — en geen van beide droeg een
   herkomstparameter. Dat is een ruimere opening dan de veertig statische
   knoppen, en §14 noemt haar niet.

   DIT BLOK DRAAIT DE ECHTE chrome.js, in een minimale DOM-stub. Een statische
   controle op de bron zou hier niets waard zijn: de vraag is wat er in de href
   van de GERENDERDE knop staat, en dat is de uitkomst van drie functies die
   `location` lezen. Een regex op de bron kan dat niet zien.

   EN HET MEET DE TWEEDE PLEK MET DEZELFDE CONSTANTEN. Een browserscript kan
   geen ES-module importeren, dus `UTM_SOURCE`, `UTM_MEDIUM` en de vijf
   utm-namen staan twee keer. Die twee kunnen stil uiteenlopen — daarom
   vergelijkt dit blok ze.
   ========================================================================== */
function draaiChrome({ pad = '/energy-hubs', zoek = '' } = {}) {
  const bron = readFileSync(join(WORTEL, 'vibe', 'chrome.js'), 'utf8');
  const stukken = [];
  const listeners = {};
  const popup = [];

  const leegElement = () => ({
    classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    setAttribute() {}, getAttribute: () => null, addEventListener() {},
    appendChild() {}, querySelector: () => null, querySelectorAll: () => [],
    focus() {}, rel: '', href: '', src: '', async: false, hidden: true, innerHTML: '',
  });

  const document = {
    readyState: 'complete',
    documentElement: leegElement(),
    head: leegElement(),
    body: {
      getAttribute: (n) => (n === 'data-pagina' ? pad.replace(/^\//, '') || 'index' : null),
      insertAdjacentHTML: (_waar, html) => stukken.push(html),
      ...leegElement(),
    },
    /* `script[data-vibe-calendly]` bestaat AL en window.Calendly staat er:
       dan lost `assets()` meteen op en hoeft deze stub geen load-event na te
       doen. Dat is het enige pad waarop de popup-URL te meten is. */
    querySelector: (sel) => (/data-vibe-calendly/.test(sel) ? leegElement() : null),
    querySelectorAll: () => [],
    getElementById: () => null,
    createElement: () => leegElement(),
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    activeElement: null,
  };

  const window = {
    addEventListener() {}, innerWidth: 1400, scrollY: 0, scrollTo() {},
    dataLayer: [],
    Calendly: { initPopupWidget: (o) => popup.push(o.url) },
    location: null,
  };
  const location = {
    pathname: pad,
    href: `https://www.vibeenergy.nl${pad}${zoek}`,
    search: zoek,
  };
  window.location = location;

  const context = {
    window, document, location, URL, URLSearchParams, Promise, console,
    requestAnimationFrame: (fn) => fn(),
    setTimeout: () => 0,
    Array, Object, String, RegExp, JSON, Date, Number, decodeURIComponent, encodeURIComponent,
    sessionStorage: { getItem: () => null, setItem() {} },
  };
  context.globalThis = context;
  runInNewContext(bron, context);

  const html = stukken.join('\n');
  const hrefs = [...html.matchAll(/<a[^>]*class="ve-btn[^"]*"[^>]*href="([^"]*)"/g)]
    .map((m) => m[1].replace(/&amp;/g, '&'))
    .filter((h) => /calendly\.com/.test(h));
  return { html, hrefs, listeners, popup };
}

describe('de afspraakknop die vibe/chrome.js zelf rendert', () => {
  const bron = zonderCommentaar(readFileSync(join(WORTEL, 'vibe', 'chrome.js'), 'utf8'));

  test('chrome.js en de module dragen DEZELFDE constanten', () => {
    /* Twee plekken met dezelfde waarden is het risico van een browserscript
       dat geen module kan importeren. Deze toets is het enige wat voorkomt
       dat ze uiteenlopen. */
    const s = /var UTM_SOURCE = '([^']+)'/.exec(bron);
    const m = /var UTM_MEDIUM = '([^']+)'/.exec(bron);
    assert.ok(s && m, 'UTM_SOURCE of UTM_MEDIUM staat niet meer in vibe/chrome.js');
    assert.equal(s[1], UTM_SOURCE, 'vibe/chrome.js en lib/boekingsherkomst.mjs noemen een andere bron');
    assert.equal(m[1], UTM_MEDIUM, 'vibe/chrome.js en lib/boekingsherkomst.mjs noemen een ander medium');
    const namen = /var CALENDLY_UTM = \[([^\]]+)\]/.exec(bron);
    assert.ok(namen, 'CALENDLY_UTM staat niet meer in vibe/chrome.js');
    const uitBron = namen[1].split(',').map((x) => x.trim().replace(/^'|'$/g, '')).sort();
    assert.deepEqual(uitBron, [...CALENDLY_UTM].sort(),
      'vibe/chrome.js stuurt andere utm-velden mee dan het gemeten doorgeefcontract van Calendly');
  });

  test('de gerenderde knoppen dragen de bronpagina van de pagina waarop zij staan', () => {
    const { hrefs } = draaiChrome({ pad: '/energy-hubs' });
    assert.ok(hrefs.length >= 2,
      `chrome.js rendert ${hrefs.length} afspraakknop(pen); verwacht minstens de header en het `
      + 'mobiele menu. Deze toets meet anders niets');
    for (const h of hrefs) {
      const uit = herkomstUit(h);
      assert.equal(uit.draagt, true, `een gerenderde knop draagt geen herkomst: ${h}`);
      assert.equal(uit.bronpagina, 'energy-hubs',
        `de gerenderde knop wijst de boeking toe aan '${uit.bronpagina}' in plaats van aan de `
        + 'pagina waarop hij staat');
    }
  });

  test('de homepage heet `index` en niet een lege waarde', () => {
    /* Een lege parameter valt uit de querystring weg, en dan is juist de
       herkomst van de drukstbezochte pagina onvindbaar. */
    const { hrefs } = draaiChrome({ pad: '/' });
    assert.ok(hrefs.length >= 2);
    assert.equal(herkomstUit(hrefs[0]).bronpagina, 'index');
  });

  test('een INKOMENDE campagne gaat vóór onze eigen bron en medium', () => {
    const { hrefs } = draaiChrome({
      pad: '/microgrids',
      zoek: '?utm_source=google&utm_medium=cpc&utm_campaign=netcongestie-q4&utm_term=microgrid+bedrijf',
    });
    const uit = herkomstUit(hrefs[0]);
    assert.equal(uit.campagne, 'netcongestie-q4',
      'de campagne waarmee de bezoeker binnenkwam, gaat niet mee naar de boeking; dan is de '
      + 'advertentie die de afspraak opleverde niet terug te vinden');
    assert.equal(uit.zoekintentie, 'microgrid bedrijf');
    assert.equal(uit.bronpagina, 'microgrids');
    assert.match(hrefs[0], /utm_source=google/, 'de oorspronkelijke bron is overschreven door onze eigen');
    assert.match(hrefs[0], /utm_medium=cpc/);
  });

  test('de gerenderde knop blijft een boekingsknop voor de popupherkenning', () => {
    const mBoeking = /var BOEKING = '([^']+)'/.exec(bron);
    const { hrefs } = draaiChrome({ pad: '/vibe-control' });
    for (const h of hrefs) {
      assert.equal(h.indexOf(mBoeking[1]), 0,
        `de gerenderde knop begint niet met de boekings-URL; de popup opent niet:\n  ${h}`);
    }
  });

  /* DE POPUP OPENT OP EEN MICROTASK. `bindBoeking()` doet `assets().then(...)`
     en die belofte lost pas op nadat de huidige taak klaar is — ook wanneer
     zij meteen wordt opgelost. Een synchrone assertie meet daarom nul popups
     en zegt "de kliklaag doet niets", terwijl zij gewoon nog niet geweest is. */
  const naMicrotasks = async () => { await Promise.resolve(); await Promise.resolve(); };

  test('bij een klik op een STATISCHE knop blijft diens eigen herkomst staan', async () => {
    /* De statische knop draagt bronpagina, rapportagetype en zoekintentie uit
       integreer-conversie.mjs. Zou de kliklaag die overschrijven met wat zij
       uit `location` weet, dan verdwijnt het rapportagetype — en dat is de
       commerciële context van die pagina. */
    const statisch = boekingsUrl(BASIS, boekingsherkomst({
      route: 'energy-hubs', paginatype: 'oplossing',
      rapportagetype: 'collectieve-verkenning', zoekintentie: 'energy hub',
    }));
    const { listeners, popup } = draaiChrome({ pad: '/energy-hubs' });
    assert.ok(listeners.click?.length, 'chrome.js registreert geen klikafhandeling');
    const knop = {
      getAttribute: () => statisch,
      closest: () => knop,
    };
    for (const fn of listeners.click) {
      fn({ button: 0, defaultPrevented: false, preventDefault() {}, target: knop });
    }
    await naMicrotasks();
    assert.equal(popup.length, 1, `de popup is ${popup.length} keer geopend in plaats van één keer`);
    const uit = herkomstUit(popup[0]);
    assert.equal(uit.rapportagetype, 'collectieve-verkenning',
      'de kliklaag heeft het rapportagetype van de statische knop overschreven');
    assert.equal(uit.bronpagina, 'energy-hubs');
    assert.equal(uit.zoekintentie, 'energy hub');
  });

  test('bij een klik MET een inkomende campagne komt die bij de statische herkomst', async () => {
    const statisch = boekingsUrl(BASIS, boekingsherkomst({
      route: 'index', paginatype: 'home', rapportagetype: 'netcongestieanalyse',
    }));
    const { listeners, popup } = draaiChrome({ pad: '/', zoek: '?utm_campaign=winterbrief' });
    const knop = { getAttribute: () => statisch, closest: () => knop };
    for (const fn of listeners.click) {
      fn({ button: 0, defaultPrevented: false, preventDefault() {}, target: knop });
    }
    await naMicrotasks();
    assert.equal(popup.length, 1);
    const uit = herkomstUit(popup[0]);
    assert.equal(uit.campagne, 'winterbrief',
      'de inkomende campagne komt niet op de boeking terecht; §14 vraagt de campagneparameters '
      + 'door de VOLLEDIGE keten te behouden en dit is de enige plek waar zij bekend is');
    assert.equal(uit.bronpagina, 'index', 'de bronpagina van de statische knop is weggevallen');
  });
});
