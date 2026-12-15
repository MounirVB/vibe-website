/* ============================================================================
   TOETS — DE HERKOMST OP DE AFSPRAAKKNOP
   ----------------------------------------------------------------------------
   ══ HERIJKT OP 7 DECEMBER 2026, EN WAAROM DE BUNDEL NIET IS WEGGEGOOID ══════

   Deze bundel bewaakte de herkomst op een afspraakknop die naar een EXTERNE
   planner wees. Commit e8654306 heeft die dienst eruit gehaald: `vibe/boeking
   .js` draait de planner nu zelf op /contact, de boeking landt in het eigen
   platform en zet het moment met een Meet-link in de agenda van de adviseur.

   DRIE VAN DE OUDE AANNAMES BESTONDEN DAARNA NIET MEER, en elk van de drie
   maakte een blok van deze bundel rood:

     1. `vibe/chrome.js` herkende een afspraakknop aan
        `href.indexOf(BOEKING) === 0` en opende daarmee een popup. Die binding
        is weg; een afspraaklink is gewone navigatie.
     2. De afspraakknoppen OP SCHIJF wezen naar calendly.com. Gemeten op
        commit dce8c86d: `grep -rl calendly --include='*.html' . | wc -l` -> 0.
     3. De herkomst reisde in de querystring van een EXTERNE URL. Zij reist nu
        in de querystring van een EIGEN pad, en `vibe/attributie.js` leest haar
        daar uit om in de bag te zetten die met de boeking meegaat.

   WAT NIET IS VERVALLEN is de eigenschap die deze bundel bewaakt: wie op een
   afspraakknop klikt, neemt de pagina mee waar hij stond, zodat de boeking aan
   die pagina toe te rekenen is. Die eis staat hier daarom op volle hoogte, en
   is tegen de NIEUWE regel gemeten in plaats van tegen de oude.

   ══ WAT ELK BLOK VINDT ══════════════════════════════════════════════════════

   1 · HET DOORGEEFCONTRACT. Vijf utm-velden en niets anders. De namen zijn
       gemeten in het OpenAPI-schema van de oude dienst, en zij blijven gelden
       omdat `vibe/attributie.js` precies die vijf uit de URL leest; wat daar
       niet in staat, komt nooit in de bag. Het defect dat dit blok vindt:
       iemand zet `van=` of `rapportagetype=` op een afspraaklink omdat die
       namen elders in deze repository wél werken.

   2 · DE BESTEMMINGSINVARIANT, EN ZIJ BLIJFT DE GEVAARLIJKSTE VAN DE VIER.
       Zij is alleen van vorm veranderd. Vóór vandaag: een verrijkte URL moest
       met de oorspronkelijke BEGINNEN, anders opende de popup niet. Vandaag:
       de verrijking mag het PAD niet verleggen, anders landt de bezoeker op
       een andere pagina dan de planner. Dat tweede is zwaarder dan het eerste
       — een popup die niet opent is een gemiste meting, een pad dat verlegt is
       een gemiste afspraak. Dit blok leest de CONSTANTE uit chrome.js zelf in
       plaats van hem over te typen, en vergelijkt hem met `PLANNER_PAD` van de
       module.

   3 · DE SITE, EN NIET EEN VOORBEELD. Elke afspraakknop in de uitgeleverde
       pagina's moet herkomst dragen die TERUGLEEST naar de pagina waar hij op
       staat. Een knop op /over-ons die `utm_content=index` draagt, is erger
       dan geen knop: hij wijst de omzet aan de verkeerde pagina toe.

   4 · OMKEERBAARHEID. Een pas die je niet byte-identiek kunt terugdraaien,
       hoor je niet te draaien.

   GEEN GEPIND AANTAL. Nergens staat een getal voor de knoppen. De verzameling
   wordt gemeten en de EIGENSCHAP wordt getoetst; dat er iets gemeten is, wordt
   wel geëist — anders is een bundel die nul knoppen vindt per ongeluk groen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

import {
  CALENDLY_UTM, CALENDLY_DOORGEEFVELDEN, CALENDLY_NIET_GEBRUIKT,
  UTM_SOURCE, UTM_MEDIUM, MAXLENGTE_UTM, PLANNER_PAD,
  boekingsherkomst, boekingsUrl, herkomstUit, draagtHerkomst, isBoekingsUrl,
  zonderUtm, plannerPadVan,
} from '../lib/boekingsherkomst.mjs';
import { verrijkBoekingen, draaiBoekingenTerug, boekingscontext } from '../lib/boekingspas.mjs';
import { MAXLENGTE, routeVan } from '../conversie.mjs';
import { zonderCommentaar } from '../../qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/* De NAAKTE bestemming: de planner zonder één parameter. Dat is de
   beginsituatie van elke knop vóór de pas eroverheen gaat, en dus de basis
   waartegen de verrijking wordt gemeten. */
const BASIS = PLANNER_PAD;

/* De historische EXTERNE vorm. Zij staat hier niet uit heimwee maar omdat de
   nulmeting van 5 december 2026 haar veertig keer draagt en
   `scripts/seo/classificeer.mjs` die stand met `draagtHerkomst()` terugleest. */
const OUDE_EXTERNE_VORM = 'https://calendly.com/vibeenergy-sales/30min?hide_gdpr_banner=1';

const classificatie = JSON.parse(
  readFileSync(join(WORTEL, 'data', 'seo', 'paginaclassificatie.json'), 'utf8'),
);
const perUrl = new Map(classificatie.paginas.map((p) => [p.url, p]));

const bestandVan = (url) => (url === '/' ? 'index.html' : `${url.replace(/^\//, '')}.html`);

/* ----------------------------------------------------------------------------
   DE EIGEN LEZER VAN DE SITE, EN HIJ IS MET OPZET NIET DIE VAN DE PAS
   ----------------------------------------------------------------------------
   `lib/boekingspas.mjs` draagt zijn eigen `BOEKINGSLINK`. Die hier importeren
   zou betekenen dat de toets met dezelfde lat meet als de schrijver: een knop
   die de pas niet ziet, zou deze bundel ook niet zien, en dan is een gat in
   dat patroon onzichtbaar. Daarom staat hier een EIGEN lezer.

   Wat hij WEL uit de bron haalt is het PAD: `PLANNER_PAD`. Dat is één waarde,
   en blok 2 toetst hem tegen `vibe/chrome.js`. Zo is er geen derde plek waar
   '/contact' met de hand staat.

   EN DE KLASSE IS DE GRENS TUSSEN EEN KNOP EN EEN KRUIMEL. Gemeten over de
   uitgeleverde pagina's op commit dce8c86d: 52 links naar het plannerpad,
   waarvan 4 een `class="ve-btn"` dragen en 48 tekstlinks zijn in de
   terugvalnavigatie ("Subsidies · Regio's · Projecten · Over Vibe · Contact").
   Een tekstlink in de voet is navigatie en geen conversiepropositie; hem als
   afspraakknop meten zou 48 valse gebreken per pagina melden.
-------------------------------------------------------------------------- */
const padInPatroon = PLANNER_PAD.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PLANNERLINK_LEES = new RegExp(
  `<a\\s([^>]*?)href="(${padInPatroon}(?:[?#][^"]*)?)"([^>]*)>`, 'g',
);
const ontEscape = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"');

/**
 * Elke afspraakknop in de uitgeleverde pagina's, met de pagina waar hij op
 * staat. Dit is een MEETSTAP en geen aanname: de verzameling komt uit de
 * bestanden, en de pagina's komen uit de classificatie — ook die in een
 * onderliggende map, want /kennis/normen-en-keuringen draagt er een.
 */
function afspraakknoppenOpSchijf() {
  const uit = [];
  for (const p of classificatie.paginas) {
    let html;
    try { html = readFileSync(join(WORTEL, bestandVan(p.url)), 'utf8'); } catch { continue; }
    for (const m of html.matchAll(PLANNERLINK_LEES)) {
      if (!/class="ve-btn[^"]*"/.test(m[1] + m[3])) continue;
      uit.push({
        bestand: bestandVan(p.url), url: p.url, pagina: p, href: ontEscape(m[2]),
      });
    }
  }
  return uit;
}

/* ============================================================================
   1 · HET DOORGEEFCONTRACT
   ========================================================================== */
describe('alleen de parameters die bij de boeking terugkomen', () => {
  test('de uitgegeven parameters zitten alle in het doorgeefcontract', () => {
    const prm = boekingsherkomst({
      route: 'energy-hubs', paginatype: 'oplossing',
      rapportagetype: 'collectieve-verkenning', zoekintentie: 'energy hub',
      campagne: 'nieuwsbrief-december',
    });
    for (const naam of Object.keys(prm)) {
      assert.ok(CALENDLY_DOORGEEFVELDEN.includes(naam),
        `de parameter '${naam}' staat niet in het doorgeefcontract; hij komt dus niet terug uit `
        + 'de boeking en suggereert een attributie die niemand kan uitlezen');
    }
  });

  test('de parameters van de EIGEN aanvraagreis komen hier NIET op', () => {
    /* Dit is de verwisseling die dit blok moet voorkomen: `van`, `intentie`,
       `paginatype`, `product` en `rapportagetype` zijn de namen die
       aanvraag/aanvraag.js leest. Op een afspraaklink zijn zij aantoonbaar
       zinloos: `vibe/attributie.js` leest ze niet en dus komen zij nooit in de
       bag die `vibe/boeking.js` met de boeking meestuurt. */
    const prm = boekingsherkomst({
      route: 'index', paginatype: 'home', rapportagetype: 'netcongestieanalyse',
      zoekintentie: 'merknavigatie',
    });
    for (const eigen of ['van', 'p', 'intentie', 'paginatype', 'product', 'rapportagetype', 'type', 'gebied']) {
      assert.ok(!(eigen in prm),
        `'${eigen}' is een parameter van de eigen aanvraagreis en staat op een afspraaklink`);
    }
  });

  test('het zesde veld blijft leeg, met de reden erbij', () => {
    const prm = boekingsherkomst({ route: 'index', paginatype: 'home' });
    assert.ok(!('salesforce_uuid' in prm));
    assert.ok(Object.keys(CALENDLY_NIET_GEBRUIKT).length > 0,
      'het zesde veld staat nergens met een reden; dan lijkt het vergeten');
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
   2 · DE BESTEMMINGSINVARIANT
   ========================================================================== */
describe('de verrijkte URL blijft naar de planner wijzen', () => {
  /* DE CONSTANTE WORDT GELEZEN EN NIET OVERGETYPT. Een toets die zijn eigen
     kopie van BOEKING draagt, blijft groen nadat iemand die in chrome.js heeft
     veranderd — en dan meet hij een afspraak met zichzelf. `zonderCommentaar()`
     eerst, want een toelichting in dat bestand noemt de oude bestemming ook en
     dan leest deze toets een beschrijving in plaats van code. */
  const chrome = zonderCommentaar(readFileSync(join(WORTEL, 'vibe', 'chrome.js'), 'utf8'));
  const mBoeking = /var BOEKING = '([^']+)'/.exec(chrome);

  test('de boekingsconstante is in vibe/chrome.js te vinden', () => {
    assert.ok(mBoeking, 'var BOEKING staat niet meer in vibe/chrome.js; deze toets meet niets');
  });

  test('chrome.js en de module noemen DEZELFDE bestemming', () => {
    /* De tweede plek met dezelfde waarde — een browserscript kan geen
       ES-module importeren. Zonder deze vergelijking kunnen de twee uiteen
       lopen, en herkent de meetlaag de knoppen van de site niet meer als
       afspraakknop. */
    assert.equal(mBoeking[1], PLANNER_PAD,
      'vibe/chrome.js stuurt de bezoeker naar een andere bestemming dan PLANNER_PAD van '
      + 'scripts/seo/lib/boekingsherkomst.mjs; dan meet deze hele bundel een andere knop dan '
      + 'de site rendert');
  });

  test('de bestemming is INTERN en er is geen externe planner meer', () => {
    /* De omgekeerde eis van wat hier tot 7 december 2026 stond. Toen moest de
       prefixvergelijking BESTAAN, want de popup hing eraan. Nu mag zij er juist
       niet meer zijn: zou iemand die binding terugzetten, dan hangt de werking
       van elke afspraakknop opnieuw aan de volgorde van de querystring — en
       dat is precies het stille defect op alle knoppen tegelijk dat dit blok
       altijd heeft bewaakt. */
    assert.ok(!/indexOf\(BOEKING\)/.test(chrome),
      'vibe/chrome.js bindt weer iets aan een prefixvergelijking op BOEKING; dan hangt elke '
      + 'afspraakknop opnieuw aan de volgorde van de querystring');
    assert.ok(!/initPopupWidget/.test(chrome),
      'vibe/chrome.js opent weer een popup van een externe planner');
    assert.ok(PLANNER_PAD.startsWith('/'),
      `de bestemming '${PLANNER_PAD}' is geen eigen pad; poort 13 van scripts/seo/audit.mjs `
      + 'verbiedt een externe planner in alles wat een bezoeker bereikt');
  });

  test('elke verrijkte URL houdt HETZELFDE pad', () => {
    for (const ctx of [
      { route: 'index', paginatype: 'home', rapportagetype: 'netcongestieanalyse', zoekintentie: 'merknavigatie' },
      { route: 'contact', paginatype: 'contact', zoekintentie: 'contact en aanvraag' },
      { route: 'project-ratio-16', paginatype: 'project', rapportagetype: 'netcongestieanalyse', campagne: 'adwords' },
    ]) {
      const url = boekingsUrl(BASIS, boekingsherkomst(ctx));
      assert.equal(url.indexOf(BASIS), 0,
        `de verrijkte URL begint niet met ${BASIS}:\n  ${url}`);
      assert.equal(plannerPadVan(url).split('?')[0].split('#')[0], PLANNER_PAD,
        `de verrijking heeft het PAD verlegd; de bezoeker landt niet meer op de planner:\n  ${url}`);
      assert.equal(isBoekingsUrl(url), true,
        `de verrijkte URL is geen afspraakbestemming meer:\n  ${url}`);
      assert.ok(url.length > BASIS.length, 'er is niets toegevoegd');
    }
  });

  test('elke afspraakknop OP SCHIJF wijst nog naar de planner', () => {
    const knoppen = afspraakknoppenOpSchijf();
    assert.ok(knoppen.length > 0,
      'er is geen enkele afspraakknop gevonden in de uitgeleverde pagina’s; deze toets meet '
      + 'dan niets');
    for (const k of knoppen) {
      assert.equal(isBoekingsUrl(k.href), true,
        `${k.bestand} draagt een afspraakknop die niet naar de planner wijst:\n  ${k.href}`);
      assert.equal(plannerPadVan(k.href).split('?')[0].split('#')[0], PLANNER_PAD,
        `${k.bestand}: het pad van de afspraakknop is verlegd:\n  ${k.href}`);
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
    assert.equal(uit.zoekintentie, ctx.zoekintentie);
    assert.equal(uit.campagne, null, 'er is geen campagne meegegeven en er staat er een');
    assert.deepEqual(uit.vreemde_parameters, []);
    /* ======================================================================
       HET RAPPORTAGETYPE STAAT NIET MEER OP DE LINK, EN DAT IS DE REPARATIE
       ----------------------------------------------------------------------
       Hier stond `assert.equal(uit.rapportagetype, ctx.rapportagetype)`. Dat
       klopte zolang `utm_campaign` drie betekenissen multiplexeerde met een
       prefix — een noodzaak van de oude EXTERNE boeker, die alleen zijn eigen
       vijf velden terugmeldde en waarbij WIJ de enige lezer waren.

       Sinds de planner intern draait, leest `vibe/attributie.js` dit veld ruw
       uit de URL en zet het ongewijzigd in de bag die naar het CRM gaat. Elke
       afspraak vanaf een pagina zonder echte campagne leverde daar een lead op
       met campagne `type:vastgoedenergieanalyse`. Het veld draagt daarom alleen
       nog een ECHTE campagne; het rapportagetype is een eigenschap van de
       PAGINA en staat in data/seo/paginaclassificatie.json, per bronpagina op
       te zoeken.

       GETOETST BLIJFT DAT HET VELD LEEG IS EN NIET IETS ANDERS. Een lege
       waarde is informatie; een interne classificatie in een marketingveld is
       een onwaarheid die later als feit wordt gelezen.
       ==================================================================== */
    assert.equal(uit.rapportagetype, null,
      'het rapportagetype staat weer in utm_campaign; via vibe/attributie.js belandt die waarde '
      + 'als campagnenaam in het CRM');
    assert.equal(uit.paginatype, null,
      'het paginatype staat weer in utm_campaign; zie de toelichting hierboven');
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

  test('DRIETALLIG: geen afspraaklink is `null` en niet `false`', () => {
    assert.equal(draagtHerkomst('/aanvraag?van=energy-hubs&rapportagetype=zonpotentieel'), null);
    assert.equal(draagtHerkomst(''), null);
    assert.equal(draagtHerkomst(null), null);
    assert.equal(draagtHerkomst('#aanvraag'), null);
    assert.equal(draagtHerkomst(BASIS), false,
      'de planner ZONDER herkomst hoort false te geven; dat is de gemeten beginsituatie');
    assert.ok(isBoekingsUrl(BASIS) && !isBoekingsUrl('/aanvraag'));
    /* DE SEGMENTGRENS, EN ZIJ IS GEEN VERFIJNING. `/contactformulier` is een
       ANDERE pagina; een patroon zonder grens zou hem als planner lezen en
       daar een gebrek melden dat niet bestaat. */
    assert.equal(isBoekingsUrl(`${PLANNER_PAD}formulier`), false,
      `${PLANNER_PAD}formulier is een andere pagina en wordt als planner gelezen`);
    assert.equal(isBoekingsUrl(`${PLANNER_PAD}#plan`), true);
    assert.equal(isBoekingsUrl(`https://www.${UTM_SOURCE}${PLANNER_PAD}?utm_content=index`), true,
      'de volledig uitgeschreven vorm met de eigen host wordt niet als planner gelezen; dan '
      + 'meldt een poort een gat dat er niet is');
  });

  test('de HISTORISCHE externe vorm blijft leesbaar, voor de nulmeting', () => {
    /* Zou `isBoekingsUrl()` de oude vorm afwijzen, dan kwam de nulmeting van
       5 december terug als `null` — NIET GEMETEN — en was het verschil tussen
       vóór en ná deze ronde niet meer leesbaar. Zie de aanroep in
       scripts/seo/classificeer.mjs met `herkomstOpExtern: draagtHerkomst`. */
    assert.equal(isBoekingsUrl(OUDE_EXTERNE_VORM), true);
    assert.equal(draagtHerkomst(OUDE_EXTERNE_VORM), false,
      'de oude vorm ZONDER herkomst hoort false te geven en niet null; false is de gemeten '
      + 'nulstand van 5 december en null zou "ik kon niet kijken" betekenen');
    assert.equal(
      herkomstUit(`${OUDE_EXTERNE_VORM}&utm_content=energy-hubs`).bronpagina, 'energy-hubs',
    );
  });

  test('een eigen parameter op een afspraaklink wordt GEMELD en niet als herkomst gelezen', () => {
    const uit = herkomstUit(`${BASIS}?van=energy-hubs&rapportagetype=zonpotentieel`);
    assert.equal(uit.draagt, false,
      '`van=` werd als herkomst gelezen terwijl de boeking hem niet terugmeldt; dan bevestigt '
      + 'deze laag een attributie die nergens aankomt');
    assert.deepEqual(uit.vreemde_parameters.sort(), ['rapportagetype', 'van']);
    assert.match(uit.grond, /niet terugmeldt/);
  });

  test('ELKE afspraakknop op schijf leest terug naar zijn eigen pagina', () => {
    const knoppen = afspraakknoppenOpSchijf();
    assert.ok(knoppen.length > 0, 'er is geen afspraakknop gevonden; deze toets meet dan niets');
    const zonder = [];
    for (const k of knoppen) {
      const uit = herkomstUit(k.href);
      if (uit.draagt !== true) { zonder.push(`${k.bestand}: ${uit.grond}`); continue; }
      assert.equal(uit.bronpagina, routeVan(k.url),
        `${k.bestand} wijst zijn boeking toe aan '${uit.bronpagina}' in plaats van aan `
        + `'${routeVan(k.url)}'; dan komt de omzet bij de verkeerde pagina terecht`);
      /* HET RAPPORTAGETYPE HOORT HIER NIET MEER TE STAAN, en dat is de
         omgekeerde eis van wat er stond. Zie de toelichting bij 'wat erin
         gaat, komt eruit' hierboven: `utm_campaign` draagt alleen nog een
         ECHTE campagne, omdat `vibe/attributie.js` dit veld ruw uit de URL
         leest en ongewijzigd naar het CRM doorzet. Een rapportagetype in dat
         veld komt daar aan als campagnenaam.

         WAT WEL MOET BLIJVEN GELDEN is de bronpagina hierboven — de eis van
         §14 — en dat het rapportagetype uit de CLASSIFICATIE komt en niet uit
         een querystring. Die classificatie is per bronpagina op te zoeken, en
         `uit.bronpagina` is net gecontroleerd. */
      assert.equal(uit.rapportagetype, null,
        `${k.bestand} draagt rapportagetype '${uit.rapportagetype}' in utm_campaign; via `
        + 'vibe/attributie.js belandt die waarde als campagnenaam in het CRM');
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
    /* DE PAGINA'S WORDEN GEMETEN EN NIET OPGESOMD: elke pagina uit de
       classificatie waarvan het bestand een afspraakknop draagt. Onderliggende
       mappen gaan mee — /kennis/normen-en-keuringen draagt er een, en de oude
       versie van deze toets keek alleen naar de webwortel. */
    const metKnop = new Set(afspraakknoppenOpSchijf().map((k) => k.url));
    assert.ok(metKnop.size > 0, 'geen enkele pagina met een afspraakknop gevonden');

    for (const url of metKnop) {
      const p = perUrl.get(url);
      const bestand = bestandVan(url);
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

  test('een TEKSTLINK naar de planner blijft onaangeroerd, en wordt geteld', () => {
    /* DE GRENS TUSSEN EEN KNOP EN EEN KRUIMEL, en zij is gemeten: 48 van de 52
       links naar het plannerpad zijn tekstlinks in de terugvalnavigatie. Zou de
       pas die verrijken, dan droeg elke pagina achtenveertig utm-staarten in de
       voet en las elke interne klik als campagne. `overgeslagen` maakt het
       verschil met "er stond niets" zichtbaar. */
    const p = perUrl.get('/over-ons');
    assert.ok(p, '/over-ons staat niet in de paginaclassificatie');
    const html = `<nav><a href="${PLANNER_PAD}">Contact</a></nav>`;
    const uit = verrijkBoekingen(html, p);
    assert.equal(uit.html, html, 'een tekstlink naar de planner is verrijkt');
    assert.equal(uit.gewijzigd, 0);
    assert.equal(uit.overgeslagen, 1,
      'de overgeslagen tekstlink is niet geteld; dan is "niets gedaan" niet te onderscheiden '
      + 'van "niets gevonden"');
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
   6 · DE HEADERKNOP VAN vibe/chrome.js — DE RUIMSTE OPENING VAN ALLE
   ----------------------------------------------------------------------------
   GEMETEN OP 5 DECEMBER 2026, EN DE METING STAAT NOG:

     grep -rl 'vibe/chrome.js' --include='*.html' . | wc -l   ->  434

   Op elk van die pagina's rendert chrome.js twee afspraakknoppen — één in de
   header en één in het mobiele menu. De vier statische knoppen op schijf zijn
   daarnaast een kleine minderheid; hier zit het volume.

   DIT BLOK DRAAIT DE ECHTE chrome.js, in een minimale DOM-stub. Een statische
   controle op de bron zou hier niets waard zijn: de vraag is wat er in de href
   van de GERENDERDE knop staat, en dat is de uitkomst van drie functies die
   `location` lezen. Een regex op de bron kan dat niet zien.

   WAT ER OP 7 DECEMBER 2026 UIT DE STUB IS GEHAALD. Zij deed een
   `script[data-vibe-calendly]` en een `window.Calendly` na, omdat dat het
   enige pad was waarop de popup-URL te meten viel. Die popup bestaat niet
   meer; de stub doet hem daarom ook niet meer na. Wat ervoor in de plaats
   komt staat onderaan dit blok: de kliklaag mag de navigatie naar de planner
   NIET tegenhouden, want de href van de knop IS nu de hele reis.
   ========================================================================== */
function draaiChrome({ pad = '/energy-hubs', zoek = '', metDialoog = false } = {}) {
  const bron = readFileSync(join(WORTEL, 'vibe', 'chrome.js'), 'utf8');
  const stukken = [];
  const listeners = {};
  /* Elke keer dat een klikafhandeling de navigatie tegenhoudt. Zie de laatste
     twee toetsen van dit blok. */
  const tegengehouden = [];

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
    referrer: '',
    body: {
      getAttribute: (n) => (n === 'data-pagina' ? pad.replace(/^\//, '') || 'index' : null),
      insertAdjacentHTML: (_waar, html) => stukken.push(html),
      ...leegElement(),
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    createElement: () => leegElement(),
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    activeElement: null,
  };

  const window = {
    addEventListener() {}, innerWidth: 1400, scrollY: 0, scrollTo() {},
    dataLayer: [],
    location: null,
  };
  /* Een browser met <dialog>. Zonder deze functie valt de pop-up terug op
     gewone navigatie, en dat is precies wat een toets hieronder meet. */
  if (metDialoog) window.HTMLDialogElement = function HTMLDialogElement() {};
  const location = {
    pathname: pad,
    href: `https://www.${UTM_SOURCE}${pad}${zoek}`,
    search: zoek,
  };
  window.location = location;

  const context = {
    window, document, location, URL, URLSearchParams, Promise, console,
    requestAnimationFrame: (fn) => fn(),
    setTimeout: () => 0,
    Array, Object, String, RegExp, JSON, Date, Number, decodeURIComponent, encodeURIComponent,
    sessionStorage: { getItem: () => null, setItem() {} },
    localStorage: { getItem: () => null, setItem() {} },
  };
  context.globalThis = context;
  runInNewContext(bron, context);

  const html = stukken.join('\n');
  const hrefs = [...html.matchAll(/<a[^>]*class="ve-btn[^"]*"[^>]*href="([^"]*)"/g)]
    .map((m) => m[1].replace(/&amp;/g, '&'))
    .filter((h) => isBoekingsUrl(h));

  /* Eén klik op een knop met deze href door alle klikafhandelingen heen.
     `attributen` zijn de data-attributen die de knop draagt; `closest()`
     geeft de knop alleen terug voor een selector die op een van die
     attributen (of op een kale a/button) mikt — zoals de echte DOM. */
  const klik = (href, attributen = {}) => {
    const knop = {
      href,
      target: '',
      getAttribute: (n) => (n === 'href' ? href : (n in attributen ? attributen[n] : null)),
      closest: (sel) => {
        if (/ve-nav__item|a,button|^a$/.test(sel)) return knop;
        const gevraagd = [...sel.matchAll(/\[([\w-]+)\]/g)].map((m) => m[1]);
        return gevraagd.some((a) => a in attributen) ? knop : null;
      },
      classList: { contains: (c) => c === 've-btn' },
      textContent: 'Plan een gesprek',
    };
    for (const fn of listeners.click || []) {
      fn({
        button: 0,
        defaultPrevented: false,
        preventDefault() { tegengehouden.push(href); },
        target: knop,
      });
    }
    return { tegengehouden: tegengehouden.slice(), dataLayer: window.dataLayer.slice() };
  };

  return { html, hrefs, listeners, klik };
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
      'vibe/chrome.js stuurt andere utm-velden mee dan het gemeten doorgeefcontract');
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

  test('de gerenderde knop houdt het PAD van de planner', () => {
    const { hrefs } = draaiChrome({ pad: '/vibe-control' });
    assert.ok(hrefs.length >= 2);
    for (const h of hrefs) {
      assert.equal(plannerPadVan(h).split('?')[0].split('#')[0], PLANNER_PAD,
        `de gerenderde knop wijst niet naar de planner; de bezoeker landt elders:\n  ${h}`);
    }
  });

  /* ══ DE POP-UP VAN 14 DECEMBER 2026 ════════════════════════════════════════
     Sinds deze datum opent een afspraakknop de eigen planner in een pop-up in
     plaats van naar /contact te navigeren. De toetsen hieronder herijken de
     eigenschap "de kliklaag houdt de navigatie niet tegen" naar wat nu waar
     moet zijn:

       · ALLEEN een knop met een expliciet attribuut wordt afgevangen
         (data-boekingsherkomst of data-boeking-popup). Een link naar /contact
         zonder attribuut navigeert gewoon — L-12: nooit op tekst of prefix.
       · Kan de browser geen <dialog>, dan navigeert ook de afspraakknop
         gewoon; er is geen pad waarop de klik in het niets verdwijnt.
       · De href van de knop — met zijn herkomst — blijft onveranderd; de
         pop-up geeft hem als paginaUrl aan de planner (gemeten in de
         browser-QA: scripts/seo/qa-boeking.mjs, geval ⑧). */
  test('een afspraakknop MET attribuut opent de pop-up in plaats van te navigeren', () => {
    const statisch = boekingsUrl(BASIS, boekingsherkomst({ route: 'over-ons', paginatype: 'overig' }));
    const { klik } = draaiChrome({ pad: '/over-ons', metDialoog: true });
    const uit = klik(statisch, { 'data-boekingsherkomst': 'over-ons' });
    assert.deepEqual(uit.tegengehouden, [statisch],
      'een afspraakknop met data-boekingsherkomst opent de pop-up niet');
  });

  test('een link naar de planner ZONDER attribuut wordt niet afgevangen', () => {
    const { klik } = draaiChrome({ pad: '/over-ons', metDialoog: true });
    const uit = klik('/contact');
    assert.deepEqual(uit.tegengehouden, [],
      'een gewone link naar /contact wordt afgevangen; de pop-up herkent een knop dan weer aan '
      + 'zijn bestemming of tekst in plaats van aan een expliciet attribuut (L-12)');
  });

  test('zonder <dialog> navigeert ook de afspraakknop gewoon', () => {
    const statisch = boekingsUrl(BASIS, boekingsherkomst({ route: 'over-ons', paginatype: 'overig' }));
    const { klik } = draaiChrome({ pad: '/over-ons', metDialoog: false });
    const uit = klik(statisch, { 'data-boekingsherkomst': 'over-ons' });
    assert.deepEqual(uit.tegengehouden, [],
      'een browser zonder <dialog> krijgt geen pop-up en mag dan niet blijven staan');
  });

  /* ══ DE KLIKLAAG HOUDT DE NAVIGATIE NIET TEGEN ══════════════════════════════
     DIT IS DE HERIJKING VAN DE TWEE POPUPTOETSEN DIE HIER STONDEN. Die meetten
     dat de kliklaag de herkomst van een STATISCHE knop niet overschreef voordat
     zij de popup opende. Er is geen popup meer: de href van de knop IS de hele
     reis, en de browser volgt hem.

     DE EIGENSCHAP DIE DAARVOOR IN DE PLAATS KOMT is strenger en niet losser.
     Zou een klikafhandeling `preventDefault()` doen op een afspraaklink, dan
     navigeert de bezoeker NIET en is er geen afspraak — niet alleen geen
     meting. En zou zij de bestemming herschrijven, dan reist de herkomst van
     die knop niet mee. Beide worden hier gemeten door de echte listeners van
     chrome.js met een echte klik aan te roepen. */
  test('een klik op een STATISCHE afspraakknop wordt niet tegengehouden', () => {
    const statisch = boekingsUrl(BASIS, boekingsherkomst({
      route: 'over-ons', paginatype: 'overig',
      zoekintentie: 'over Vibe',
    }));
    const { listeners, klik } = draaiChrome({ pad: '/over-ons' });
    assert.ok(listeners.click?.length,
      'chrome.js registreert geen enkele klikafhandeling; dan meet deze toets niets');
    const uit = klik(statisch);
    assert.deepEqual(uit.tegengehouden, [],
      'een klikafhandeling van chrome.js doet preventDefault() op een afspraaklink; dan '
      + 'navigeert de bezoeker niet naar de planner en is er geen afspraak');
    /* EN DE HERKOMST VAN DIE KNOP IS NOG DE ZIJNE. Niets in de kliklaag mag de
       href hebben verlegd; de knop reist zoals hij in de pagina staat. */
    const gelezen = herkomstUit(statisch);
    assert.equal(gelezen.bronpagina, 'over-ons');
    assert.equal(gelezen.zoekintentie, 'over Vibe');
  });

  test('de kliklaag meldt de klik wel, en met het pad van de bestemming', () => {
    /* De tegenproef op de toets hierboven. Zou de kliklaag helemaal niets
       doen, dan was "niet tegengehouden" een lege uitspraak. */
    const statisch = boekingsUrl(BASIS, boekingsherkomst({ route: 'index', paginatype: 'home' }));
    const { klik } = draaiChrome({ pad: '/' });
    const uit = klik(statisch);
    assert.ok(uit.dataLayer.length > 0,
      'chrome.js meldt een klik op een afspraakknop niet in de dataLayer; dan is de klik op de '
      + 'planner niet te meten');
    const laatste = uit.dataLayer[uit.dataLayer.length - 1];
    assert.ok(Object.keys(laatste).includes('event'),
      `de melding draagt geen event-veld: ${JSON.stringify(laatste)}`);
  });
});
