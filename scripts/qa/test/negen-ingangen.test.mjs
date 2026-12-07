/*
  DE TOETS OP HET HARNAS VAN DE NEGEN INGANGEN
  ----------------------------------------------------------------------------
  WAT DEZE TOETS NIET DOET: zij start geen server en doorloopt geen reis. Negen
  reizen duren minuten en vragen de Basisregistratie; een toetssuite die dat bij
  elke run doet, wordt niet meer gedraaid. De REIS is het harnas zelf, en zijn
  uitslag staat in `uitvoer/ingangen/`.

  WAT DEZE TOETS WEL DOET: de beslissingen die de reis stuurt, en de KOPPELING
  naar de §18-poort. Dat zijn de twee plekken waar dit harnas stil kan gaan
  liegen:

    1. de reisurl. Komt zij uit de pagina of uit de conversiematrix, en wordt
       een pagina zonder beide als zodanig gemeld in plaats van overgeslagen?
    2. de ledger. Zonder ledger hoort de poort haar dekkingsgat te melden; met
       ledger hoort zij de meting te lezen; en een ledger die niet meer bij de
       classificatie past, hoort te VERVALLEN in plaats van stil dekking te
       beloven.

  DE KOPPELING WORDT GEMETEN EN NIET DE VOORRAAD. `uitvoer/ingangen/` staat in
  .gitignore, dus in een verse werkboom is er geen ledger. Een toets die er een
  verwacht, is in een verse werkboom rood zonder dat er iets stuk is — die fout
  is in deze repository vaker voorgekomen dan welke andere. Daarom: elke
  dekkingstoets hieronder geeft de ledger MEE, en meet het verschil tussen met
  en zonder.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { PLANNER_PAD } from '../../seo/lib/boekingsherkomst.mjs';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

import {
  STAPPEN, STAPSLEUTELS, STAPUITKOMST, KLANTTYPEN, OVERIGE_REIZEN, DEKKINGSBESTAND, WORTEL,
  ingangen, keurKlanttypen, conversieknoppen, afspraakknoppen, reisurl,
  niveau2Voor, leesDekking, meetOverigeReizen, moduleverschillen, keurAttributie,
  doorloopIngang, keurVereistennaad, keurOnthouding,
} from '../negen-ingangen.mjs';
import { INTENTIES } from '../../rapport/intentie.mjs';

const MATRIX = JSON.parse(readFileSync(resolve(WORTEL, 'data/seo/conversie-integratie.json'), 'utf8'));
const HTML = (o) => readFileSync(resolve(WORTEL, o.bestand), 'utf8');
const NEGEN = ingangen();

/* De twee soorten ingang, uit de meting en niet uit een lijst hier. */
const METKNOP = NEGEN.filter((o) => reisurl(o, HTML(o), MATRIX).herkomst_bron === 'PAGINAKNOP');
/* ─────────── DE DERDE BRON IS OP 5 DECEMBER 2026 BIJGEKOMEN ────────────────
   Dit harnas kende twee bronnen voor een reisurl: de primaire conversieknop op
   de pagina, en anders de vastgelegde `zouZijn` uit de conversiematrix. Bij het
   samenvoegen van deze ronde bleek er een derde: de NEVENROUTE.

   Een ander pakket gaf de vier Calendly-pagina's een tweede knop naar
   `/aanvraag` met de volledige context — `data-conversie-neven` — en zette hun
   matrixstand van BEWUSTE_UITZONDERING naar NEVENROUTE_ONGEWIJZIGD. Die stand
   draagt geen `zouZijn`, want er is geen hypothetische URL meer: de echte knop
   staat op de pagina. Vier van de negen ingangen hadden daardoor plotseling
   geen reis, en deze toets viel daar terecht over.

   De nevenroute is een BETERE bron dan de matrix en een slechtere dan de
   primaire knop: hij is een echte knop, maar niet de knop die een bezoeker als
   eerste ziet. Daarom staat hij hier als eigen groep en niet bij METKNOP. */
const VIANEVENROUTE = NEGEN.filter((o) => reisurl(o, HTML(o), MATRIX).herkomst_bron === 'PAGINAKNOP_NEVENROUTE');
const VIADEMATRIX = NEGEN.filter((o) => reisurl(o, HTML(o), MATRIX).herkomst_bron === 'CONVERSIEMATRIX_ZOUZIJN');

describe('de stappen van de reis', () => {
  /* HIER STOND `STAPPEN.length === 12`, EN DAT WAS EEN GEPIND AANTAL.
     Op 5 december 2026 kwam er een stap bij — `gevraagde_aanlevering`, de
     stap die aanlevert wat de rapportage zelf opvraagt — en dit getal hield
     precies de uitbreiding tegen die het hoorde te bewaken. De EIGENSCHAP is:
     elke stap van de keten van §29 staat erin, elke sleutel is uniek en elke
     stap zegt wat zij is. Het AANTAL staat in de melding en is geen eis. */
  const KETEN_VAN_29 = [
    'landingspagina', 'contextspecifieke_cta', 'aanvraagreis', 'adres_of_gebied', 'klanttype',
    'rapportage', 'crm_testlead', 'commerciele_kwalificatie', 'aanvullende_gegevens',
    'individuele_energieanalyse', 'businesscase', 'offertevoorbereiding',
  ];

  test('elke stap draagt een sleutel en een beschrijving, en de sleutels zijn uniek', () => {
    const sleutels = STAPPEN.map(([s]) => s);
    assert.equal(new Set(sleutels).size, sleutels.length,
      `een stapsleutel komt dubbel voor in de ${STAPPEN.length} stappen`);
    for (const [sleutel, wat] of STAPPEN) {
      assert.ok(sleutel && /^[a-z0-9_]+$/.test(sleutel), `${sleutel} is geen sleutel`);
      assert.ok(wat && wat.length > 20, `${sleutel} zegt niet wat hij is`);
    }
  });

  test('de keten van §29 staat er volledig in, in haar eigen orde', () => {
    const sleutels = STAPPEN.map(([s]) => s);
    const mist = KETEN_VAN_29.filter((s) => !sleutels.includes(s));
    assert.deepEqual(mist, [],
      `deze stappen van de keten van §29 staan niet in STAPPEN: ${mist.join(', ')}. `
      + 'Een harnas dat de keten belooft en een schakel weglaat, meet de keten niet.');
    /* En de orde van die twaalf is de orde van de opdracht; een extra stap mag
       ertussen staan, maar de keten mag niet omgewisseld worden. */
    const volgorde = sleutels.filter((s) => KETEN_VAN_29.includes(s));
    assert.deepEqual(volgorde, KETEN_VAN_29, 'de keten van §29 staat in een andere orde');
  });

  test('de stapuitkomsten onderscheiden een weigering van een storing', () => {
    /* VIER EN NIET TWEE. Zou `GEWEIGERD_MET_REDEN` samenvallen met `MISLUKT`,
       dan meldt dit harnas de poort van niveau 3 als defect — en dat is in deze
       repository al drie keer de reden geweest dat een poort werd genegeerd. */
    assert.deepEqual(Object.keys(STAPUITKOMST).sort(),
      ['GEHAALD', 'GEWEIGERD_MET_REDEN', 'MISLUKT', 'NIET_VAN_TOEPASSING']);
    assert.notEqual(STAPUITKOMST.GEWEIGERD_MET_REDEN, STAPUITKOMST.MISLUKT);
    assert.notEqual(STAPUITKOMST.NIET_VAN_TOEPASSING, STAPUITKOMST.MISLUKT);
  });
});

describe('de ingangen en hun klanttypen', () => {
  /* HIER STOND `NEGEN.length === 9`. Dat getal hield op 5 december 2026
     precies het werk tegen dat §13 vraagt: de drie ontbrekende ingangen
     erbij maken. De eigenschap is dat de tabel GELIJK LOOPT met de
     classificatie — niet dat er negen zijn. */
  test('elke oplossingspagina uit de classificatie draagt een klanttype met een grond', () => {
    assert.ok(NEGEN.length >= 9,
      `de classificatie telt ${NEGEN.length} oplossingspagina's; de negen van §29 zijn de ondergrens`);
    for (const o of NEGEN) {
      assert.ok(o.rapportagetype, `${o.url} draagt geen rapportagetype`);
      assert.ok(o.klant, `${o.url} heeft geen klanttype`);
      assert.ok(o.klant.grond.length > 25, `${o.url} draagt een klanttype zonder grond`);
      assert.ok(o.klant.locatie.straat || o.klant.locatie.gemeente,
        `${o.url} draagt geen locatie`);
    }
  });

  test('een klanttypetabel die niet gelijk loopt met de classificatie, strandt met een reden', () => {
    /* Geen stille overslag. Komt er een oplossingspagina bij, dan hoort dit
       harnas te zeggen dat het er een mist in plaats van acht reizen te lopen
       en negen te melden. */
    const zonderEen = { ...KLANTTYPEN };
    delete zonderEen[NEGEN[0].url];
    assert.throws(() => ingangen({ klanttypen: zonderEen }), /Zonder klanttype: \/.+/);

    assert.throws(
      () => ingangen({ klanttypen: { ...KLANTTYPEN, '/bestaat-niet': KLANTTYPEN[NEGEN[0].url] } }),
      /geen oplossing \(meer\) is: \/bestaat-niet/,
    );
  });

  test('elk vastgoedtype, elke rol en elke kwalificatiesleutel bestaat werkelijk', async () => {
    const k = await keurKlanttypen();
    assert.deepEqual(k.gebreken, [], 'de klanttypetabel verwijst naar iets wat niet bestaat');
    /* Geen gepind aantal: de keuring hoort ELK klanttype te hebben gezien. */
    assert.equal(k.gekeurd, Object.keys(KLANTTYPEN).length,
      'de keuring heeft niet elk klanttype gezien');
    assert.equal(k.gekeurd, NEGEN.length,
      'de klanttypetabel en de oplossingspagina\'s lopen niet gelijk');
  });

  test('de keuring wordt rood op een geplant gebrek', async () => {
    const een = NEGEN[0].url;
    const metOnbekendType = await keurKlanttypen({
      klanttypen: { [een]: { ...KLANTTYPEN[een], vastgoedtype: 'luchtkasteel' } },
    });
    assert.equal(metOnbekendType.ok, false);
    assert.match(metOnbekendType.gebreken.join(' '), /luchtkasteel.*VASTGOEDTYPEN/);

    /* `portefeuille` BESTAAT in VASTGOEDTYPEN en draagt `in_aanvraagreis: false`;
       een publieke reis kan hem dus niet kiezen. Dat onderscheid is het punt:
       bestaan is niet hetzelfde als bereikbaar. */
    const buitenDeReis = await keurKlanttypen({
      klanttypen: { [een]: { ...KLANTTYPEN[een], vastgoedtype: 'portefeuille' } },
    });
    assert.equal(buitenDeReis.ok, false);
    assert.match(buitenDeReis.gebreken.join(' '), /in_aanvraagreis: false/);

    const metOnbekendeVraag = await keurKlanttypen({
      klanttypen: { [een]: { ...KLANTTYPEN[een], kwalificatie: { verzonnen_vraag: true } } },
    });
    assert.equal(metOnbekendeVraag.ok, false);
    assert.match(metOnbekendeVraag.gebreken.join(' '), /verzonnen_vraag/);

    const zonderGrond = await keurKlanttypen({
      klanttypen: { [een]: { ...KLANTTYPEN[een], grond: 'omdat' } },
    });
    assert.equal(zonderGrond.ok, false);
  });
});

describe('de reisurl komt uit een register', () => {
  test('elke ingang heeft een reis, en elke reis noemt haar bron', () => {
    const totaal = METKNOP.length + VIANEVENROUTE.length + VIADEMATRIX.length;
    assert.equal(totaal, NEGEN.length,
      `${totaal} van de ${NEGEN.length} ingangen heeft een reis (${METKNOP.length} via de primaire knop, `
      + `${VIANEVENROUTE.length} via een nevenroute, ${VIADEMATRIX.length} via de matrix). Mist er `
      + 'een, dan is er iets veranderd aan de conversieknoppen of aan de conversiematrix, en dan '
      + 'loopt dit harnas niet negen reizen.');
    assert.ok(METKNOP.length > 0, 'geen enkele pagina draagt nog een primaire conversieknop');
    /* GEEN EIS MEER OP DE MATRIXROUTE. Zij was er, en zij mag verdwijnen: sinds
       de nevenroute bestaat, is een vastgelegde `zouZijn` niet meer de enige
       manier om een Calendly-pagina te meten. Een toets die blijft eisen dat er
       nog iemand op de matrix terugvalt, zou die verbetering tegenhouden — dat
       is in deze repository een eigen les. Wat wél wordt geëist: elke reis NOEMT
       haar bron, en dat is de eigenschap waar deze toets over gaat. */
    for (const o of NEGEN) {
      const r = reisurl(o, HTML(o), MATRIX);
      assert.ok(r.herkomst_bron, `${o.url} heeft een reis zonder herkomstbron`);
      assert.ok(['PAGINAKNOP', 'PAGINAKNOP_NEVENROUTE', 'CONVERSIEMATRIX_ZOUZIJN'].includes(r.herkomst_bron),
        `${o.url} draagt onbekende herkomstbron ${r.herkomst_bron}`);
      assert.ok(r.url, `${o.url} draagt geen reisurl`);
    }
  });

  test('de knop die gevolgd wordt, is de EERSTE in documentorde en draagt van en rapportagetype', () => {
    for (const o of METKNOP) {
      const r = reisurl(o, HTML(o), MATRIX);
      assert.equal(r.knop.index, 0, `${o.url} volgt niet de eerste conversieknop`);
      assert.deepEqual(r.contextgebreken, [], `${o.url}: een conversieknop mist context`);
      const p = new URL(r.url, 'http://127.0.0.1').searchParams;
      assert.equal(p.get('van'), o.route, `${o.url}: de knop draagt niet de eigen route`);
      assert.equal(p.get('rapportagetype'), o.rapportagetype,
        `${o.url}: de knop draagt een ander rapportagetype dan de pagina`);
    }
  });

  test('een pagina zonder conversieknop volgt de vastgelegde zouZijn-URL van de matrix', () => {
    for (const o of VIADEMATRIX) {
      const r = reisurl(o, HTML(o), MATRIX);
      assert.equal(conversieknoppen(HTML(o)).length, 0,
        `${o.url} draagt wél een conversieknop; dan hoort de pagina en niet de matrix te spreken`);
      assert.ok(r.uitzondering && r.uitzondering.length > 30,
        `${o.url} valt terug op de matrix zonder vastgelegde reden`);
      const p = new URL(r.url, 'http://127.0.0.1').searchParams;
      assert.equal(p.get('van'), o.route);
      assert.equal(p.get('rapportagetype'), o.rapportagetype);
    }
  });

  test('een pagina zonder knop EN zonder matrixrij geeft geen reis, met de reden erbij', () => {
    /* De spiegel: zonder dit geval zou `reisurl()` altijd iets teruggeven en kon
       een ingang zonder reis niet van een ingang met reis worden onderscheiden. */
    const r = reisurl({ url: '/bestaat-niet', route: 'bestaat-niet' }, '<main></main>', { paginas: [] });
    assert.equal(r.url, null);
    assert.equal(r.herkomst_bron, null);
    assert.match(r.waarom, /geen vastgelegde zouZijn-URL/);
  });

  test('de afspraakknoppen worden gemeten op het veld dat de BOEKING terugmeldt', () => {
    /* DIT IS DE GRENS DIE DE OPDRACHT VRAAGT TE BENOEMEN, en de regel erachter
       is twee keer gecorrigeerd.

       5 DECEMBER 2026. Hier stond: "een href die `van=` draagt, hoort als
       dragend te worden gelezen". Dat was onjuist — in het OpenAPI-schema van
       de toenmalige EXTERNE boeker draagt `Invitee.tracking` uitsluitend de
       vijf utm-velden plus salesforce_uuid, en `van` staat er niet bij.

       7 DECEMBER 2026. De fixtures droegen de URL van die externe dienst, en
       die bestaat niet meer: commit e8654306 zette de eigen planner op het
       plannerpad en `grep -rl calendly --include='*.html' .` geeft 0. Het
       patroon in `afspraakknoppen()` vond dus nul knoppen en deze toets
       verwachtte er één — zij viel om op precies de reparatie die zij hoorde
       af te dekken. De vijf utm-namen blijven het vervoermiddel, nu omdat
       `vibe/attributie.js` precies die namen uit de URL leest.

       Alle drie de uitslagen staan hier, want een meting die maar één uitslag
       kan geven, meet niets: dragend, niet-dragend, en `null` voor een href
       die geen afspraakbestemming is. */
    const knop = (href) => `<a class="ve-btn ve-btn--primair" href="${href}">Plan een gesprek</a>`;

    const metHerkomst = afspraakknoppen(knop(`${PLANNER_PAD}?utm_content=energy-hubs`));
    assert.equal(metHerkomst.length, 1,
      'de afspraakknop op het plannerpad wordt niet gevonden; dan meet dit harnas niets');
    assert.equal(metHerkomst[0].draagt_herkomst, true,
      'een plannerlink MET utm_content wordt niet als dragend gelezen; dan kan deze meting nooit '
      + 'groen worden terwijl de hele site die parameter sinds deze ronde draagt');
    assert.equal(metHerkomst[0].bronpagina, 'energy-hubs');

    const zonder = afspraakknoppen(knop(PLANNER_PAD));
    assert.equal(zonder.length, 1);
    assert.equal(zonder[0].draagt_herkomst, false, zonder[0].grond);

    /* HET VALSE POSITIEF DAT DEZE TOETS EERDER ZELF AFDWONG. `van=` komt niet
       terug uit de boeking; een poort die er groen op wordt, maakt elke andere
       uitslag onbetrouwbaar. */
    const valsPositief = afspraakknoppen(knop(`${PLANNER_PAD}?van=energy-hubs`));
    assert.equal(valsPositief[0].draagt_herkomst, false,
      '`van=` wordt als herkomst gelezen terwijl de boeking die parameter niet terugmeldt');
    assert.deepEqual(valsPositief[0].vreemde_parameters, ['van'],
      'de parameter die de boeking weggooit, wordt niet gemeld');

    /* EEN TEKSTLINK NAAR DE PLANNER IS GEEN AFSPRAAKKNOP. Gemeten over de
       uitgeleverde pagina's: 52 links naar het plannerpad, waarvan 48
       tekstlinks in de terugvalnavigatie. Zonder deze grens meldde dit harnas
       er 48 per pagina als afspraakknop zonder herkomst. */
    assert.deepEqual(afspraakknoppen(`<a href="${PLANNER_PAD}">Contact</a>`), [],
      'een tekstlink naar de planner wordt als afspraakknop gelezen');

    /* EN DE PAGINA'S ZELF, als de harnasfixtures er een dragen: elke
       afspraakknop hoort nu herkomst te dragen. Geen gepind aantal — de
       verzameling wordt gemeten. */
    for (const o of NEGEN) {
      for (const k of afspraakknoppen(HTML(o))) {
        assert.equal(k.draagt_herkomst, true,
          `${o.url}: een afspraakknop draagt geen herkomst — ${k.grond}`);
      }
    }
  });

  test('conversieknoppen leest in documentorde en laat een anker zonder attribuut staan', () => {
    const k = conversieknoppen(
      '<a class="ve-btn" href="/een">geen</a>'
      + '<a class="ve-btn" href="/twee?van=a&amp;rapportagetype=b" data-conversie="b">twee</a>'
      + '<a href="/drie" data-conversie="c" data-cta-origineel="/contact">drie</a>',
    );
    assert.equal(k.length, 2, 'een anker zonder data-conversie is meegeteld of een met is gemist');
    assert.deepEqual(k.map((x) => x.index), [0, 1]);
    assert.equal(k[0].href, '/twee?van=a&rapportagetype=b', '&amp; is niet teruggedraaid');
    assert.equal(k[1].origineel, '/contact');
  });
});

/* ============================================================================
   DE REIS ZELF, MET EEN GEVEINSDE OPSTELLING
   ----------------------------------------------------------------------------
   `doorloopIngang()` krijgt zijn `haal` uit de context, dus de reis is te
   doorlopen zonder server. Wat hier wordt getoetst is NIET of de keten werkt —
   dat meet het harnas over de echte opstelling — maar de VORM van de reis: dat
   elke vastgelegde stap in STAPPEN staat, dat haar uitkomst een van de vier is,
   dat de nummering doorloopt, en dat een breuk op elke plek een uitkomst met
   een reden oplevert in plaats van een uitzondering.
   ========================================================================== */
function veinsHaal(overschrijf = {}) {
  const standaard = {
    pagina: { status: 200, tekst: '<a class="ve-btn" href="/aanvraag?van=netcongestie&rapportagetype=netcongestieanalyse&paginatype=oplossing&product=zon" data-conversie="netcongestieanalyse">Vraag aan</a>', bytes: 180 },
    formulier: { status: 200, tekst: '<form></form>', bytes: 99 },
    adres: { status: 200, json: { uitkomst: 'EXACT', treffer: { vbo_id: '0202010000838007', postcode: '6812AR', plaats: 'Arnhem' }, kandidaten: [] } },
    aanvraag: { status: 202, json: { ok: true, rapport_id: 'R1', status: 'IN_BEHANDELING' } },
    publiek: { status: 200, json: { status: 'GEREED' } },
    intern: { status: 200, json: { rapportage: { modules: [{ sleutel: 'dak', status: 'GEREED' }], pdf_bytes: 1, duur_ms: 1, dataversie: 'dv', titel: 'T' } } },
    adapters: {
      status: 200,
      json: {
        crm: [{
          rapport_id: 'R1',
          uitkomst: { ok: true },
          velden: { herkomst_url: { waarde: '/netcongestie' } },
          signalen: [1],
          assen: {
            klantintentie: { waarde: 'netcongestieanalyse' }, datakwaliteit: {}, commerciele_relevantie: {},
            technische_haalbaarheid: {}, financiele_haalbaarheid: {}, urgentie: {},
          },
        }],
        mail: [{}],
        afgekeurd: [],
      },
    },
    niveaus: { status: 200, json: { stand: { niveau: 3, niveaulabel: 'Businesscase', gesprek: 'ANALYSE_GEREED', nog_nodig: [], voortgang: { tekst: '5 van 15' } } } },
    businesscase: { status: 200, json: { businesscase: { niveau: 3, investering: 1, besparing_per_jaar: 1, terugverdientijd_jaar: 1, netto_contante_waarde: 1, prijsbron: 'projectprijzen', voorbehouden: [], financieel: { toonbaar: false } } } },
    offerte: { status: 200, json: { overdracht: { regels: [{}], controletotaal_excl: 1, goedkeuring: { technisch: { door: 'T' }, financieel: { door: 'F' } } }, verstuurd: false, in_crm: false, vastgelegd: { herkomst_url: '/netcongestie' } } },
    overig: { status: 200, json: { ok: true } },
    /* De ONDERTEKENDE documentroute, `/r/<id>/upload?t=&s=`. Zij hoort bij de
       stap `gevraagde_aanlevering`: de route waarlangs een KLANT aanlevert
       wat de rapportage zelf opvroeg. */
    aanleveren: { status: 201, json: { ok: true, upload: { nummer: 1, soort: 'text/csv', bytes: 6102, regels: 97, naam: 'objectlijst.csv' } } },
    documentenlijst: { status: 200, json: { ok: true, uploads: [{ nummer: 1, regels: 97 }] } },
  };
  const a = { ...standaard, ...overschrijf };
  return async (pad, opties = {}) => {
    const post = (opties.method || 'GET') === 'POST';
    if (/^\/r\//.test(pad)) return post ? a.aanleveren : a.documentenlijst;
    if (pad.startsWith('/api/public/site/adres')) return a.adres;
    if (pad === '/api/public/site/rapport') return a.aanvraag;
    if (pad.startsWith('/api/public/site/rapport/')) return a.publiek;
    if (pad.startsWith('/api/intern/beheer/rapportage/')) return a.intern;
    if (pad === '/api/intern/rapportage/testadapters') return a.adapters;
    if (/\/businesscase/.test(pad)) return a.businesscase;
    if (/\/offerte$/.test(pad)) return a.offerte;
    if (/\/niveaus\/[^/]+$/.test(pad) && !post) return a.niveaus;
    if (pad.startsWith('/api/')) return a.overig;
    if (pad.startsWith('/aanvraag')) return a.formulier;
    return a.pagina;
  };
}

const INGANG = ingangen().find((o) => o.url === '/netcongestie');
const CTX = (haal) => ({
  haal, beheerkop: {}, matrix: MATRIX, meld: () => {}, geduldMs: 50, intenties: INTENTIES,
});

describe('de vorm van een reis', () => {
  test('elke vastgelegde stap staat in STAPPEN en draagt een van de vier uitkomsten', async () => {
    const r = await doorloopIngang(INGANG, CTX(veinsHaal()));
    assert.equal(r.uitkomst, 'KETEN_VOLLEDIG_DOORLOPEN',
      `de geveinsde reis kwam uit op ${r.uitkomst}: ${r.gestrand || r.waarom_niet_verder || ''}`);
    /* GEEN GEPIND AANTAL. Een reis die een document krijgt, loopt elke stap
       van STAPPEN; de stap `gevraagde_aanlevering` staat dan op
       NIET_VAN_TOEPASSING en wordt wél vastgelegd. De eigenschap is dat de
       reis ALLE stappen vastlegt, in de orde van STAPPEN, elk met een nummer. */
    assert.equal(r.stappen.length, STAPPEN.length,
      `een volledige reis legt ${r.stappen.length} van de ${STAPPEN.length} stappen vast`);
    assert.deepEqual(r.stappen.map((s) => s.nr), [...Array(STAPPEN.length).keys()].map((i) => i + 1));
    for (const s of r.stappen) {
      assert.ok(STAPSLEUTELS.has(s.sleutel), `stap '${s.sleutel}' staat niet in STAPPEN`);
      assert.ok(Object.values(STAPUITKOMST).includes(s.uitkomst),
        `stap '${s.sleutel}' draagt uitkomst '${s.uitkomst}', en die staat niet in STAPUITKOMST`);
      assert.ok(s.bewijs && s.bewijs.length > 10, `stap '${s.sleutel}' draagt geen bewijs`);
    }
    assert.deepEqual(r.stappen.map((s) => s.sleutel), STAPPEN.map(([s]) => s),
      'de reis legt de stappen in een andere orde vast dan STAPPEN ze noemt');
  });

  test('een breuk op elke plek geeft een uitkomst met een reden, geen uitzondering', async () => {
    const gevallen = [
      ['landingspagina', { pagina: { status: 404, tekst: '', bytes: 0 } }, /HTTP 404/],
      ['aanvraagreis', { formulier: { status: 500, tekst: '', bytes: 0 } }, /HTTP 500/],
      ['adres', { adres: { status: 200, json: { uitkomst: 'GEEN', waarom: 'niet teruggevonden' } } }, /Basisregistratie/],
      ['aanvraag', { aanvraag: { status: 400, json: { fout: 'ongeldig' }, tekst: '' } }, /niet aangenomen/],
      ['lead', { adapters: { status: 200, json: { crm: [], mail: [], afgekeurd: [] } } }, /CRM-testlead/],
    ];
    for (const [naam, breuk, patroon] of gevallen) {
      const r = await doorloopIngang(INGANG, CTX(veinsHaal(breuk)));
      assert.equal(r.uitkomst, 'GESTRAND', `${naam}: de reis strandde niet`);
      assert.match(r.gestrand, patroon, `${naam}: de reden zegt niet wat er misging`);
      assert.ok(r.stappen.length > 0 && r.stappen.length < STAPPEN.length,
        `${naam}: de reis legde alle ${STAPPEN.length} stappen vast en strandde dus nergens`);
      assert.equal(r.stappen.at(-1).uitkomst, STAPUITKOMST.MISLUKT,
        `${naam}: de laatste stap staat niet op MISLUKT`);
    }
  });

  test('een geweigerde businesscase is GESTOPT_MET_REDEN en geen storing', async () => {
    /* DE POORT VAN NIVEAU 3 DOET WAT ZIJ MOET DOEN, en dat mag dit harnas niet
       als defect melden — anders blokkeert het op een gemeten grens. */
    const r = await doorloopIngang(INGANG, CTX(veinsHaal({
      businesscase: { status: 409, json: { waarom: 'dit dossier staat op niveau 1', nog_nodig: [{ sleutel: 'kwartierdata' }] } },
    })));
    assert.equal(r.uitkomst, 'GESTOPT_MET_REDEN');
    assert.equal(r.businesscase, false);
    assert.equal(r.offerte, false);
    assert.match(r.waarom_niet_verder, /GEWEIGERD met een vastgelegde reden/);
    const bc = r.stappen.find((s) => s.sleutel === 'businesscase');
    assert.equal(bc.uitkomst, STAPUITKOMST.GEWEIGERD_MET_REDEN);
    const off = r.stappen.find((s) => s.sleutel === 'offertevoorbereiding');
    assert.equal(off.uitkomst, STAPUITKOMST.NIET_VAN_TOEPASSING,
      'zonder businesscase staat de offertestap op MISLUKT; dan is een geaccepteerde grens een defect');
  });

  test('een rapportage die niet GEREED wordt, stopt met de reden van de engine', async () => {
    const r = await doorloopIngang(INGANG, CTX(veinsHaal({
      publiek: { status: 200, json: { status: 'ONVOLDOENDE_DATA', waarom: 'geen objectlijst' } },
      intern: { status: 200, json: { rapportage: { modules: [], waarom: 'geen objectlijst meegestuurd' } } },
    })));
    assert.equal(r.uitkomst, 'GESTOPT_MET_REDEN');
    assert.match(r.waarom_niet_verder, /ONVOLDOENDE_DATA/);
    assert.match(r.waarom_niet_verder, /geen objectlijst/);
  });

  /* ══════════════ DE RAPPORTAGE DIE EEN VRAAG IS, 5 DECEMBER 2026 ═══════════
     Drie toetsen, en de derde is de belangrijkste: de voorwaarde om verder te
     gaan moet SMAL zijn, anders loopt dit harnas door een echte storing heen.
     ======================================================================== */
  const PORTEFEUILLE = ingangen().find((o) => KLANTTYPEN[o.url]?.aanlevering);
  const VRAAGHAAL = (extra = {}) => veinsHaal({
    pagina: { status: 200, tekst: `<a class="ve-btn" href="/aanvraag?van=${PORTEFEUILLE.route}&rapportagetype=${PORTEFEUILLE.rapportagetype}&type=corporatiebezit" data-conversie="${PORTEFEUILLE.rapportagetype}">Vraag aan</a>`, bytes: 180 },
    publiek: {
      status: 200,
      json: {
        status: 'ONVOLDOENDE_DATA',
        waarom: 'een rapportage over corporatiebezit vraagt een objectlijst, en die is er niet',
        documenten: '/r/R1/upload?t=1&s=x',
        vervolg: '/r/R1/gegeven?t=1&s=x',
      },
    },
    intern: { status: 200, json: { rapportage: { modules: [], waarom: 'een rapportage over corporatiebezit vraagt een objectlijst, en die is er niet' } } },
    adapters: {
      status: 200,
      json: {
        crm: [{
          rapport_id: 'R1',
          uitkomst: { ok: true },
          velden: { herkomst_url: { waarde: `/${PORTEFEUILLE.route}` } },
          signalen: [1],
          assen: {
            klantintentie: { waarde: PORTEFEUILLE.rapportagetype }, datakwaliteit: {}, commerciele_relevantie: {},
            technische_haalbaarheid: {}, financiele_haalbaarheid: {}, urgentie: {},
          },
        }],
        mail: [{}],
        afgekeurd: [],
      },
    },
    ...extra,
  });

  test('een rapportage die een VASTGELEGDE VRAAG is, levert aan en loopt door', async () => {
    assert.ok(PORTEFEUILLE, 'geen enkel klanttype levert iets aan; dan toetst dit niets');
    const r = await doorloopIngang(PORTEFEUILLE, CTX(VRAAGHAAL()));

    const rapport = r.stappen.find((s) => s.sleutel === 'rapportage');
    assert.equal(rapport.uitkomst, STAPUITKOMST.GEWEIGERD_MET_REDEN,
      'een vraag is geen document; zij hoort als weigering MET reden te staan en niet als storing');
    assert.match(rapport.bewijs, /VASTGELEGDE VRAAG/);

    const aanlevering = r.stappen.find((s) => s.sleutel === 'gevraagde_aanlevering');
    assert.equal(aanlevering.uitkomst, STAPUITKOMST.GEHAALD,
      'de ondertekende aanleverroute is niet gemeten');
    assert.match(aanlevering.bewijs, /97 regels/, 'de uitslag van de aanlevering staat niet in het bewijs');

    /* EN DE REIS GAAT DOOR. Dit is wat eerder ongemeten bleef: de lead en de
       attributiekeuring van een ingang waarvan de eerste rapportage een vraag
       is. Beide zijn er, gemeten op de echte opstelling op 5 december 2026. */
    const sleutels = r.stappen.map((s) => s.sleutel);
    assert.ok(sleutels.includes('crm_testlead'), 'de reis stopte voor de lead');
    assert.ok(sleutels.includes('commerciele_kwalificatie'), 'de attributiekeuring is niet gelopen');
    assert.equal(r.stappen.find((s) => s.sleutel === 'commerciele_kwalificatie').uitkomst,
      STAPUITKOMST.GEHAALD, 'de attributie van deze ingang sluit niet');

    /* En het feit dat de eerste rapportage een vraag was, staat als BEVINDING
       in de uitvoer en niet alleen in een stapbewijs. */
    assert.ok((r.bevindingen || []).some((b) => b.soort === 'RAPPORTAGE_IS_EEN_VRAAG'),
      'de uitvoer meldt niet dat de eerste rapportage een vraag was');
  });

  test('zonder ondertekende aanleverroute stopt de reis precies zoals eerst', async () => {
    const r = await doorloopIngang(PORTEFEUILLE, CTX(VRAAGHAAL({
      publiek: { status: 200, json: { status: 'ONVOLDOENDE_DATA', waarom: 'geen objectlijst' } },
    })));
    assert.equal(r.uitkomst, 'GESTOPT_MET_REDEN');
    assert.ok(!r.stappen.some((s) => s.sleutel === 'gevraagde_aanlevering'),
      'zonder aanleverroute is er niets aan te leveren, en dan hoort die stap er niet te staan');
  });

  test('een MISLUKTE rapportage gaat NOOIT door, ook niet met een aanleverroute', async () => {
    /* De grens van de verruiming. Zou dit harnas ook na MISLUKT doorlopen,
       dan meet het de staart van een rapportage die er niet is. */
    const r = await doorloopIngang(PORTEFEUILLE, CTX(VRAAGHAAL({
      publiek: {
        status: 200,
        json: { status: 'MISLUKT', waarom: 'de rapportage kwam niet door de kwaliteitspoorten', documenten: '/r/R1/upload?t=1&s=x' },
      },
    })));
    assert.equal(r.uitkomst, 'GESTOPT_MET_REDEN');
    assert.match(r.waarom_niet_verder, /MISLUKT/);
    assert.ok(!r.stappen.some((s) => s.sleutel === 'gevraagde_aanlevering'));
  });

  test('een aanleverroute die weigert, laat de reis STRANDEN', async () => {
    /* Anders is een kapotte aanleverroute niet van een werkende te
       onderscheiden: de reis zou gewoon doorlopen en de ingang groen melden. */
    const r = await doorloopIngang(PORTEFEUILLE, CTX(VRAAGHAAL({
      aanleveren: { status: 413, json: { fout: 'document_te_groot' }, tekst: '' },
    })));
    assert.equal(r.uitkomst, 'GESTRAND');
    assert.match(r.gestrand, /aanleverroute/);
    assert.equal(r.stappen.find((s) => s.sleutel === 'gevraagde_aanlevering').uitkomst,
      STAPUITKOMST.MISLUKT);
  });

  test('een ingang die een document krijgt, zet de aanleverstap op NIET_VAN_TOEPASSING', async () => {
    const r = await doorloopIngang(INGANG, CTX(veinsHaal()));
    const stap = r.stappen.find((s) => s.sleutel === 'gevraagde_aanlevering');
    assert.equal(stap.uitkomst, STAPUITKOMST.NIET_VAN_TOEPASSING,
      'een reis die een document krijgt, vraagt niets op — dat is geen storing en geen succes');
  });

  test('een lead met de herkomst van een ANDERE pagina laat de reis stranden', async () => {
    /* De reis van /netcongestie mag niet groen worden op de lead van
       /systeem-zonnepanelen. Dat is in de browserreis één keer echt gebeurd. */
    const r = await doorloopIngang(INGANG, CTX(veinsHaal({
      adapters: {
        status: 200,
        json: {
          crm: [{
            rapport_id: 'R1', uitkomst: { ok: true },
            velden: { herkomst_url: { waarde: '/systeem-zonnepanelen' } },
            signalen: [1], assen: { klantintentie: { waarde: 'netcongestieanalyse' } },
          }],
          mail: [], afgekeurd: [],
        },
      },
    })));
    assert.equal(r.uitkomst, 'GESTRAND');
    assert.match(r.gestrand, /attributieketen is hier open/);
  });
});

describe('de attributiekeuring — de meetstap van de hele reis', () => {
  const basis = {
    herkomstBelofte: '/netcongestie',
    herkomstLead: '/netcongestie',
    intentieBelofte: 'netcongestieanalyse',
    intentieLead: 'netcongestieanalyse',
    assenAantal: 6,
    intenties: INTENTIES,
  };

  test('een reis waarin de knop en de lead hetzelfde zeggen, is in orde', () => {
    const k = keurAttributie(basis);
    assert.equal(k.ok, true);
    assert.equal(k.intentie_in_register, true);
  });

  test('een lead met een ANDERE herkomst dan de knop beloofde, valt af', () => {
    /* Dit is de breuk die telt: een offerte die aan de verkeerde landingspagina
       wordt toegerekend, is erger dan een offerte zonder herkomst. */
    const k = keurAttributie({ ...basis, herkomstLead: '/systeem-zonnepanelen' });
    assert.equal(k.ok, false);
    assert.equal(k.herkomst_klopt, false);
  });

  test('een lead ZONDER herkomst valt af', () => {
    const k = keurAttributie({ ...basis, herkomstLead: null });
    assert.equal(k.ok, false);
    assert.equal(k.herkomst_klopt, false);
  });

  test('een lead zonder assen valt af — zes assen of het is geen kwalificatie', () => {
    const k = keurAttributie({ ...basis, assenAantal: 0 });
    assert.equal(k.ok, false);
    assert.equal(k.assen_aanwezig, false);
  });

  test('een intentie die in INTENTIES staat en NIET doorkomt, valt af', () => {
    const k = keurAttributie({ ...basis, intentieLead: 'ONBEKEND' });
    assert.equal(k.ok, false);
    assert.equal(k.intentie_klopt, false);
    assert.equal(k.intentie_in_register, true,
      'netcongestieanalyse staat in INTENTIES; anders meet deze toets iets anders dan zij bedoelt');
  });

  test('een intentie die met OPZET buiten INTENTIES staat, mag ONBEKEND zijn', () => {
    /* ───────── DEZE KEURING HEEFT ZICH HIER ÉÉN KEER VERGIST ───────────────
       Zij eiste `klantintentie === rapportagetype` voor élk type, en
       /verduurzaming-bedrijfspanden strandde daarop met een VALSE MISLUKT: de
       knop draagt `vastgoedenergieanalyse` en INTENTIES kent die sleutel niet.
       Gemeten in scripts/rapport/intentie.mjs: tien sleutels, en deze is er
       geen van. Zonder dit geval komt die vergissing terug. */
    assert.equal(INTENTIES.vastgoedenergieanalyse, undefined,
      'vastgoedenergieanalyse staat nu WEL in INTENTIES. Dan hoort de lead hem te dragen — werk '
      + 'deze toets bij, want de uitzondering hieronder is dan geen uitzondering meer.');
    const k = keurAttributie({
      ...basis, intentieBelofte: 'vastgoedenergieanalyse', intentieLead: 'ONBEKEND',
    });
    assert.equal(k.ok, true, 'een type dat met opzet buiten INTENTIES staat, laat de reis stranden');
    assert.equal(k.intentie_in_register, false);
  });

  test('zonder belofte is er niets te keuren, en dan wordt er niets afgekeurd', () => {
    const k = keurAttributie({
      herkomstBelofte: null, herkomstLead: null,
      intentieBelofte: null, intentieLead: null,
      assenAantal: 6, intenties: INTENTIES,
    });
    assert.equal(k.ok, true);
  });
});

describe('de synthetische gegevens van niveau 2', () => {
  test('elke sleutel is een bestaand §8-gegeven', async () => {
    const { GEGEVENS } = await import('../../rapport/niveaus.mjs');
    /* TWEE REGISTERS, want er zijn twee ketens. Een COLLECTIEVE entiteit levert
       `deelnemers` en `gezamenlijke_piek_kw` aan, en die staan met opzet niet
       in het individuele §8-register: zij horen bij `COLLECTIEVE_GEGEVENS`.
       Gemeten op 6 december 2026 dat alle tien collectieve opgaven van dit
       harnas in dat register staan. Zou hier alleen `GEGEVENS` staan, dan kon
       dit harnas geen collectieve reis aanleveren — en dat was de stand. */
    const { COLLECTIEVE_GEGEVENS } = await import('../../rapport/collectief.mjs');
    const bekend = new Set([...GEGEVENS, ...COLLECTIEVE_GEGEVENS].map((g) => g.sleutel ?? g));
    for (const o of NEGEN) {
      for (const [sleutel] of niveau2Voor(o.klant)) {
        assert.ok(bekend.has(sleutel),
          `${o.url} levert '${sleutel}' aan, en dat gegeven staat in geen van beide registers`);
      }
    }
  });

  test('de gegevens schalen met het klanttype en zijn niet negen keer hetzelfde', () => {
    const jaren = NEGEN.map((o) => niveau2Voor(o.klant).find(([s]) => s === 'jaarverbruik_kwh')?.[1])
      .filter((x) => x !== undefined);
    assert.ok(jaren.length >= 8, 'bijna geen ingang levert een jaarverbruik aan');
    assert.ok(new Set(jaren).size > 1,
      'elke ingang levert hetzelfde jaarverbruik; dan is een reis niet van een andere te onderscheiden');
  });

  test('een klanttype zonder piekvermogen levert niets aan, en dat is geen nul', () => {
    assert.deepEqual(niveau2Voor({ piek_kw: null }), [],
      'een klanttype zonder piekvermogen levert toch gegevens aan');
  });

  /* ═══════ DE AANLEVERING ONTSLUIT NIVEAU 3 ZONDER DE KWALIFICATIE ═════════
     DE REGRESSIE DIE HIERONDER LIGT, GEMETEN OP 5 DECEMBER 2026.
     Dit harnas leverde vijf gegevens aan met als grond dat zij niveau 2 en 3
     ontsluiten. Over de echte opstelling kwam /klimaat-en-koeling daarmee uit
     op niveau 1 met een geweigerde businesscase, terwijl /vibe-control met
     dezelfde vijf op niveau 3 uitkwam. Het verschil was de KWALIFICATIE:
     `heeft_zonnepanelen: false` vervult `bestaande_opwek` als voorkennis, en
     die vraag staat in `INTENTIEVOORKEUR` van de ene ingang en niet van de
     andere. Niveau 3 hing dus aan de vragenlijst van de ingang en niet aan de
     aangeleverde gegevens.

     Deze toets legt de EIGENSCHAP vast: de aanlevering alleen — zonder enige
     voorkennis uit een kwalificatie — brengt het dossier op niveau 3. Zij
     faalt aantoonbaar zonder de zesde sleutel: met vijf gegevens geeft
     `stand()` hoogste_niveau 1, met zes geeft hij 3. */
  test('de aanlevering alleen brengt elk klanttype op niveau 3, zonder kwalificatie', async () => {
    const { stand, NIVEAU } = await import('../../rapport/niveaus.mjs');
    /* De dakmodule van de eerste rapportage vervult `dakconstructie`; die
       hoort bij de rapportage en niet bij de aanlevering. */
    const rapport = { modules: [{ sleutel: 'dak', status: 'GEREED' }] };
    const metPiek = NEGEN.filter((o) => o.klant.piek_kw !== null);
    assert.ok(metPiek.length > 0, 'geen enkel klanttype levert gegevens aan; dan toetst dit niets');
    for (const o of metPiek) {
      const s = stand({
        aangeleverd: Object.fromEntries(niveau2Voor(o.klant)),
        rapport,
        /* MET OPZET GEEN KWALIFICATIE: wat hier wordt gemeten is de
           aanlevering en niet de vragenlijst van de ingang. */
        kwalificatie: null,
        /* ════════ EN MET OPZET WÉL HET VASTGOEDTYPE — 6 december 2026 ═══════
           HIER STOND DIT VELD NIET, EN DAAROM STOND DEZE TOETS GROEN TERWIJL
           DE ECHTE REIS ROOD WAS. `stand()` leidt een COLLECTIEVE aanvraag
           langs `COLLECTIEVE_NIVEAUVEREISTEN`, en zonder `vastgoedtype` weet
           zij niet dat dit er een is: zij nam dus de individuele keten.
           Nagemeten over /energy-hubs met de zes pandsleutels van vóór de
           reparatie: ZONDER `vastgoedtype` niveau 3, MÉT `vastgoedtype`
           niveau 1 met vier collectieve gegevens nog nodig. De echte reis
           over de opstelling gaf dat tweede antwoord — een geweigerde
           businesscase en een offertevoorbereiding die niet van toepassing
           was. Een toets die een andere route neemt dan de productiecode is
           geen toets. */
        vastgoedtype: o.klant.vastgoedtype ?? null,
      });
      assert.ok(s.hoogste_niveau >= NIVEAU.BUSINESSCASE,
        `${o.url} komt met de aangeleverde gegevens op niveau ${s.hoogste_niveau} en niet op `
        + `${NIVEAU.BUSINESSCASE}. Nog nodig: ${(s.nog_nodig || []).map((x) => x.sleutel || x).join(', ')}. `
        + 'Dan hangt het niveau van deze ingang aan de vraag of haar vragenlijst toevallig het '
        + 'ontbrekende gegeven afdekt.');
    }
  });

  test('en de tegenproef: zonder de opwek blijft hetzelfde dossier op niveau 1', async () => {
    /* Zonder dit geval zou de toets hierboven ook groen staan als `stand()`
       alles op niveau 3 zet. */
    const { stand } = await import('../../rapport/niveaus.mjs');
    const { isCollectief } = await import('../../rapport/collectief.mjs');
    /* ════════ EN HET MOET EEN INDIVIDUEEL KLANTTYPE ZIJN — 6 december 2026 ═══
       Hier stond `NEGEN.find((o) => o.klant.piek_kw !== null)`, en dat is sinds
       deze ronde /energy-hubs: een COLLECTIEF klanttype, dat `bestaande_zonne-
       panelen` niet aanlevert. Deze tegenproef filterde dan een sleutel weg die
       er niet in zat en meette dus niets — groen om de verkeerde reden. Zij
       kiest nu het eerste klanttype dat gegevens aanlevert EN niet collectief
       is, en geeft het vastgoedtype mee zoals de toets hierboven. */
    const gekozen = NEGEN.find((o) => o.klant.piek_kw !== null && isCollectief(o.klant.vastgoedtype) !== true);
    assert.ok(gekozen, 'geen enkel individueel klanttype levert gegevens aan; dan toetst deze tegenproef niets');
    const klant = gekozen.klant;
    const paren = niveau2Voor(klant);
    assert.ok(paren.some(([s]) => s === 'bestaande_zonnepanelen'),
      'het gekozen klanttype levert bestaande_zonnepanelen niet aan; dan filtert deze tegenproef niets weg');
    const zonder = Object.fromEntries(paren.filter(([s]) => s !== 'bestaande_zonnepanelen'));
    const s = stand({
      aangeleverd: zonder,
      rapport: { modules: [{ sleutel: 'dak', status: 'GEREED' }] },
      kwalificatie: null,
      vastgoedtype: klant.vastgoedtype ?? null,
    });
    assert.ok(s.hoogste_niveau < 3,
      `zonder bestaande_zonnepanelen komt dit dossier toch op niveau ${s.hoogste_niveau}; `
      + 'dan meet de toets hierboven de aanlevering niet');
  });
});

/* ==========================================================================
   DE VEREISTENNAAD — DE POORT DIE DE DEMONSTRATIE MEET
   --------------------------------------------------------------------------
   HET GEMETEN DEFECT, 6 december 2026. De parkmanagerreis van
   `scripts/demonstratie.mjs` droeg twee LIJSTvelden met namen die in geen
   veldvorm staan: `aansluiting` bij een deelnemer en `locatie`/`punten` bij de
   laadinfrastructuur. Gemeten: 8 van de 10 opgaven aangenomen, dossier op
   niveau 1, HTTP 409 bij de businesscase, reis tot stap 7. `deelnemers`
   vervult `deelnemersopgave`, en die vereiste staat op niveau 2 ÉN 3 — de
   weigering van één LIJSTveld kostte dus de hele collectieve reis.

   WAAROM DE POORT DE DEMONSTRATIE LEEST EN NIET EEN KOPIE. `keurVereistennaad()`
   haalt de rijen uit `KLANTEN` in demonstratie.mjs. Een eigen kopie in de poort
   zou haar kopie keuren; dat is precies hoe deze twee veldvormen onopgemerkt
   konden blijven terwijl `collectief.test.mjs` de juiste vormen al droeg.
   ========================================================================== */
describe('de vereistennaad tussen de vereistentabel en de schrijfroute', () => {
  test('geen groepnaam zonder wegwijzer, geen opgave die de route weigert', async () => {
    const r = await keurVereistennaad();
    assert.equal(r.ok, true, `de vereistennaad staat open: ${r.gebreken.join(' | ')}`);
    /* DE AANTALLEN WORDEN GELEZEN EN NIET GEPIND: wat moet kloppen is dat er
       iets te keuren WAS. Een poort die nul opgaven keurt, meldt groen over
       niets. */
    assert.ok(r.gemeten.opgaven_in_de_demonstratie > 0,
      'de poort heeft geen enkele opgave uit de demonstratie gekeurd');
    assert.ok(r.gemeten.vereisten > 0, 'de collectieve vereistentabel is leeg');
    assert.equal(r.gemeten.opgaven_die_de_route_weigert, 0);
  });

  test('de poort valt om op een opgave in een veldvorm die de route weigert', async () => {
    /* DE TEGENPROEF, met de vorm die hier werkelijk heeft gestaan. Zonder dit
       geval zou de toets hierboven ook groen staan als de poort nooit iets
       afkeurt. */
    const { valideer } = await import('../../rapport/niveaus.mjs');
    const was = valideer('deelnemers', [{ naam: 'D1', aansluiting: 'eigen' }]);
    assert.equal(was.ok, false,
      "de validatie neemt het veld 'aansluiting' bij een deelnemer inmiddels aan; dan meet de "
      + 'poort hierboven deze naad niet meer');
    assert.match(String(was.waarom), /onbekend veld/,
      'de weigering van een onbekend lijstveld noemt niet welk veld het is');
  });

  test('de wegwijzer van elke vereiste noemt uitsluitend bestaande aanleversleutels', async () => {
    const { GEGEVENSSLEUTELS } = await import('../../../api/rapport/niveaus.js');
    const r = await keurVereistennaad();
    for (const [vereiste, velden] of Object.entries(r.gemeten.vereisten_met_hun_velden)) {
      assert.ok(velden.length > 0, `'${vereiste}' draagt geen enkel veld`);
      for (const veld of velden) {
        assert.ok(GEGEVENSSLEUTELS.has(veld),
          `'${vereiste}' wijst naar '${veld}', dat de schrijfroute niet aanneemt`);
      }
    }
  });
});

describe('de ledger — de koppeling naar de §18-poort', () => {
  const schrijf = (doc) => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-ledger-'));
    const pad = join(map, 'dekking.json');
    writeFileSync(pad, JSON.stringify(doc, null, 2));
    return pad;
  };

  test('ZONDER ledger is er geen dekking, en dat is iets anders dan nul dekking', () => {
    const a = leesDekking({ bestand: null });
    assert.equal(a.aanwezig, false);
    assert.equal(a.dekking.size, 0);
    assert.equal(a.gemeten_op, null, 'een ontbrekende ledger draagt geen tijdstempel');

    const b = leesDekking({ bestand: join(tmpdir(), `bestaat-niet-${Date.now()}.json`) });
    assert.equal(b.aanwezig, false);
    assert.equal(b.dekking.size, 0);
  });

  test('MET ledger leest zij per ingang en per rapportagetype', () => {
    const pad = schrijf({
      gemeten_op: '2026-12-05T00:00:00.000Z',
      ingangen: NEGEN.map((o) => ({
        url: o.url,
        rapportagetype: o.rapportagetype,
        uitkomst: 'KETEN_VOLLEDIG_DOORLOPEN',
        niveau: 3,
        businesscase: true,
        offerte: true,
        herkomst_bron: 'PAGINAKNOP',
      })),
    });
    const r = leesDekking({ bestand: pad });
    assert.equal(r.aanwezig, true);
    assert.equal(r.gemeten_op, '2026-12-05T00:00:00.000Z');
    assert.equal(r.perIngang.size, NEGEN.length, 'niet elke ingang staat in de gelezen kaart');
    /* MINDER KAARTEN DAN INGANGEN, en dat is het punt van twee kaarten:
       /laadplein en /systeem-laadpalen dragen beide `laadpleinanalyse`, en
       /microgrids, /vibe-control en /klimaat-en-koeling alle drie
       `ems-verkenning`. Het getal komt uit de classificatie en staat hier niet. */
    assert.equal(r.dekking.size, new Set(NEGEN.map((o) => o.rapportagetype)).size);
    for (const o of NEGEN) {
      assert.equal(r.perIngang.get(o.url).bron, 'HARNAS');
      assert.equal(r.perIngang.get(o.url).businesscase, true);
    }
  });

  test('de VERSTE doorloop wint binnen één rapportagetype', () => {
    const paar = NEGEN.filter((o) => o.rapportagetype === 'laadpleinanalyse');
    assert.equal(paar.length, 2, 'laadpleinanalyse wordt niet meer door twee pagina\'s gedragen');
    const pad = schrijf({
      gemeten_op: '2026-12-05T00:00:00.000Z',
      ingangen: [
        {
          url: paar[0].url, rapportagetype: 'laadpleinanalyse', uitkomst: 'GESTOPT_MET_REDEN',
          niveau: 1, businesscase: false, offerte: false, waarom_niet_verder: 'een vastgelegde reden',
        },
        {
          url: paar[1].url, rapportagetype: 'laadpleinanalyse', uitkomst: 'KETEN_VOLLEDIG_DOORLOPEN',
          niveau: 3, businesscase: true, offerte: true,
        },
      ],
    });
    const r = leesDekking({ bestand: pad });
    assert.equal(r.dekking.get('laadpleinanalyse').ingang, paar[1].url);
    /* En de eigen rij van de minder verre ingang blijft bestaan; anders zou de
       §18-poort voor die pagina de reis van haar zuster melden. */
    assert.equal(r.perIngang.get(paar[0].url).uitkomst, 'GESTOPT_MET_REDEN');
  });

  test('een ledgerrij die niet meer bij de classificatie past, VERVALT', () => {
    /* EEN BEWIJSVELD KAN VEROUDEREN. Zou deze rij blijven staan, dan belooft de
       §18-poort dekking voor een pagina die inmiddels een ander product
       belooft — stil, en zonder dat iemand de reis opnieuw heeft gelopen. */
    const pad = schrijf({
      gemeten_op: '2026-12-05T00:00:00.000Z',
      ingangen: [{
        url: NEGEN[0].url,
        rapportagetype: 'een-type-dat-deze-pagina-niet-meer-draagt',
        uitkomst: 'KETEN_VOLLEDIG_DOORLOPEN',
        niveau: 3, businesscase: true, offerte: true,
      }],
    });
    const r = leesDekking({ bestand: pad });
    assert.equal(r.dekking.size, 0, 'een verouderde rij telt mee als dekking');
    assert.equal(r.perIngang.size, 0);
    assert.equal(r.vervallen.length, 1);
    assert.equal(r.vervallen[0].url, NEGEN[0].url);
    assert.equal(r.vervallen[0].nu, NEGEN[0].rapportagetype);
  });

  test('een onleesbare ledger is geen dekking en geen uitzondering', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-ledger-stuk-'));
    const pad = join(map, 'dekking.json');
    writeFileSync(pad, '{ dit is geen json');
    const r = leesDekking({ bestand: pad });
    assert.equal(r.aanwezig, false);
    assert.equal(r.dekking.size, 0);
    assert.ok(r.onleesbaar, 'een stukke ledger wordt stil als afwezig gelezen zonder de reden erbij');
  });

  test('de poort leest standaard het pad dat het harnas schrijft', () => {
    assert.equal(DEKKINGSBESTAND, 'uitvoer/ingangen/dekking.json');
  });
});

describe('waarom de ene reis verder komt dan de andere', () => {
  const reis = (url, niveau, modules) => ({
    url, niveau, modules: modules.map((m) => ({ sleutel: m, status: 'GEREED' })),
  });

  test('de module die bij ALLE geslaagde reizen gereed is en hier ontbreekt, wordt genoemd', () => {
    const v = moduleverschillen([
      reis('/a', 3, ['samenvatting', 'dak', 'gebouwkenmerken']),
      reis('/b', 3, ['samenvatting', 'dak', 'gebouwkenmerken', 'gebied']),
      reis('/c', 1, ['samenvatting', 'gebied']),
    ]);
    assert.equal(v.length, 1);
    assert.equal(v[0].url, '/c');
    assert.deepEqual(v[0].mist_modules.sort(), ['dak', 'gebouwkenmerken']);
    assert.deepEqual(v[0].vergeleken_met, ['/a', '/b']);
  });

  test('een module die maar bij ÉÉN geslaagde reis gereed is, wordt niet als oorzaak genoemd', () => {
    /* Anders heet elke toevallig aanwezige module de oorzaak. */
    const v = moduleverschillen([
      reis('/a', 3, ['samenvatting', 'dak', 'toevallig']),
      reis('/b', 3, ['samenvatting', 'dak']),
      reis('/c', 1, ['samenvatting']),
    ]);
    assert.deepEqual(v[0].mist_modules, ['dak']);
  });

  test('zonder contrast is er niets te vergelijken, en dan staat er niets', () => {
    assert.deepEqual(moduleverschillen([reis('/a', 3, ['dak'])]), []);
    assert.deepEqual(moduleverschillen([reis('/c', 1, ['gebied'])]), []);
    assert.deepEqual(moduleverschillen([]), []);
  });

  test('een reis die op niveau 1 blijft met dezelfde modules, krijgt dat ook te horen', () => {
    const v = moduleverschillen([
      reis('/a', 3, ['samenvatting', 'dak']),
      reis('/c', 1, ['samenvatting', 'dak']),
    ]);
    assert.deepEqual(v[0].mist_modules, []);
    /* OP DE EIGENSCHAP EN NIET OP DE ZIN. Hier stond een `assert.match` op
       "de oorzaak zit dus niet in de modules", en die zin is op 6 december 2026
       met de uitspraak zelf veranderd. Een toets die een formulering pint,
       houdt de herformulering tegen die zij moet bewaken. */
    assert.equal(v[0].soort, 'OORZAAK_NIET_IN_DE_GEGEVENS');
  });

  /* ══════════════════════════════════════════════════════════════════════════
     DE VALSE BEVINDING VAN 6 DECEMBER 2026
     --------------------------------------------------------------------------
     `moduleverschillen()` meldde over /energy-hubs: "wat hier ontbreekt kan de
     aanvrager niet leveren — het is een module die bij deze entiteit niet
     draait." De weigering noemde vier COLLECTIEVE gegevens, en alle vier staan
     in `GEGEVENSSLEUTELS`: de aanvrager kon ze leveren, het harnas gaf ze niet
     mee. Een poort die een onwaar gebrek meldt, kost meer dan een poort die er
     een mist — zij stuurt het werk de verkeerde kant op.

     Deze drie toetsen leggen de drie uitkomsten vast. `kentDeRoute` wordt
     geïnjecteerd zodat de takken meetbaar zijn zonder de route te draaien; de
     vierde toets meet dat de ONGEÏNJECTEERDE vorm dezelfde kant kiest, want
     anders zou alleen het testdubbel bewezen zijn.
     ======================================================================== */
  describe('de nog_nodig-sleutels gaan voor de modulecorrelatie', () => {
    const metReden = (url, niveau, modules, nogNodig) => ({
      ...reis(url, niveau, modules),
      stappen: [{ sleutel: 'businesscase', nog_nodig: nogNodig }],
    });
    const basis = [reis('/a', 3, ['samenvatting', 'dak']), reis('/b', 3, ['samenvatting', 'dak'])];

    test('kent de route de sleutels, dan is het een gebrek van het HARNAS', () => {
      const v = moduleverschillen(
        [...basis, metReden('/c', 1, ['samenvatting'], ['deelnemers', 'gezamenlijke_piek_kw'])],
        { kentDeRoute: () => true },
      );
      assert.equal(v[0].soort, 'DOOR_HET_HARNAS_NIET_AANGELEVERD');
      assert.deepEqual(v[0].kent_de_route, ['deelnemers', 'gezamenlijke_piek_kw']);
      /* En de modulecorrelatie mag er staan, maar niet als oorzaak. */
      assert.deepEqual(v[0].mist_modules, ['dak']);
      assert.match(v[0].wat, /CORRELATIE/);
    });

    test('kent de route ze niet, dan — en alleen dan — kan de aanvrager het niet leveren', () => {
      const v = moduleverschillen(
        [...basis, metReden('/c', 1, ['samenvatting'], ['terreingrens_polygoon'])],
        { kentDeRoute: () => false },
      );
      assert.equal(v[0].soort, 'AANVRAGER_KAN_DIT_NIET_LEVEREN');
      assert.deepEqual(v[0].kent_de_route_niet, ['terreingrens_polygoon']);
    });

    test('één bekende sleutel is genoeg om het een harnasgebrek te maken', () => {
      /* Anders zou één onbekende sleutel ertussen de hele bevinding op de
         aanvrager schuiven, en dat was precies de fout. */
      const v = moduleverschillen(
        [...basis, metReden('/c', 1, ['samenvatting'], ['deelnemers', 'terreingrens_polygoon'])],
        { kentDeRoute: (s) => s === 'deelnemers' },
      );
      assert.equal(v[0].soort, 'DOOR_HET_HARNAS_NIET_AANGELEVERD');
      assert.deepEqual(v[0].kent_de_route, ['deelnemers']);
      assert.deepEqual(v[0].kent_de_route_niet, ['terreingrens_polygoon']);
    });

    test('een VASTGELEGDE grond maakt het een onthouding en geen gebrek', () => {
      /* DE VIERDE UITKOMST, en zij kwam uit de eerste meting NA de reparatie.
         /vastgoedportefeuille blijft op niveau 1 omdat een portefeuille niet
         één aansluiting heeft — §11 — en niet omdat het harnas iets vergat.
         Die grond staat bij het KLANTTYPE en niet als uitzondering hier. */
      const v = moduleverschillen(
        [...basis, {
          ...metReden('/c', 1, ['samenvatting'], ['aansluiting', 'transportvermogen_kw']),
          geen_niveau2_grond: 'een portefeuille heeft niet één aansluiting',
        }],
        { kentDeRoute: () => true },
      );
      assert.equal(v[0].soort, 'VASTGELEGDE_ONTHOUDING');
      assert.match(v[0].wat, /niet één aansluiting/);
    });

    test('en ZONDER die grond blijft het een gebrek — anders is de poort geen poort', () => {
      /* De tegenproef op de regel hierboven. Zonder dit geval zou elk gat met
         een leeg veld kunnen worden weggewuifd. */
      const v = moduleverschillen(
        [...basis, metReden('/c', 1, ['samenvatting'], ['aansluiting', 'transportvermogen_kw'])],
        { kentDeRoute: () => true },
      );
      assert.equal(v[0].soort, 'DOOR_HET_HARNAS_NIET_AANGELEVERD');
    });

    /* ======================================================================
       EN SINDS 7 DECEMBER 2026 MOET DIE GROND STANDHOUDEN — NIET BESTAAN
       ----------------------------------------------------------------------
       HET GEBREK ZAT IN DE POORT. De drie toetsen hierboven meten dat een
       grond de uitkomst verzet, en de toets hieronder dat het veld werkelijk
       in de gegevens staat. Geen van beide kon zien of de grond WAAR was: de
       drempel was "een tekenreeks, lang genoeg". Dat is een sonde die niet
       onwaar kan worden, en er stond een onware grond achter — hij beweerde
       dat een portefeuille niveau 2 niet kan halen, en nameten geeft 2.

       `keurOnthouding()` stelt de contrafeitelijke vraag: zou het HELPEN om
       die gegevens wél op te geven? Deze vier toetsen leggen haar drie
       uitkomsten vast op ECHTE registertypen, zodat geen van de drie takken
       alleen in een testdubbel bestaat.
       ==================================================================== */
    describe('en de grond moet standhouden onder nameten', () => {
      /* De modulestanden zoals een portefeuillerapportage en een pandrapportage
         ze werkelijk opleveren. De dakmodule staat in de eerste NIET, en dat is
         geen keuze van deze toets: `MODULES` draagt bij `dak`
         `nietBijEntiteit: ['gebied', 'portefeuille']`. De tweede toets hieronder
         meet dat die uitsluiting er ook werkelijk staat. */
      const PORTEFEUILLEMODULES = [
        { sleutel: 'samenvatting', status: 'GEREED' },
        { sleutel: 'locatieprofiel', status: 'GEREED' },
        { sleutel: 'portefeuille', status: 'GEREED' },
        { sleutel: 'labelverdeling', status: 'GEREED' },
        { sleutel: 'netbeheerder', status: 'GEREED' },
      ];

      test('de uitsluiting waar dit alles op rust, staat werkelijk in MODULES', async () => {
        /* ZONDER DEZE REGEL MEET DE REST VAN DIT BLOK EEN AANNAME. Zou de
           dakmodule bij een portefeuille gaan draaien, dan is de hele grond
           vervallen — en dan hoort dat hier te breken en niet stil goed te
           gaan. Geen aantal en geen regelnummer: de EIGENSCHAP. */
        const { MODULES } = await import('../../rapport/modules.mjs');
        const dak = MODULES.find((m) => m.sleutel === 'dak');
        assert.ok(dak, 'er is geen dakmodule meer; dan meet dit blok iets anders');
        assert.ok((dak.nietBijEntiteit || []).includes('portefeuille'),
          'de dakmodule draait nu WEL bij entiteit portefeuille. Dan kan `dakconstructie` daar '
          + 'vervuld worden, is niveau 3 bereikbaar en is de onthouding van /vastgoedportefeuille '
          + 'vervallen — weeg haar opnieuw in plaats van deze regel te verzetten.');
      });

      test('de grond van /vastgoedportefeuille HOUDT STAND, en dat is gemeten', async () => {
        const o = NEGEN.find((x) => x.url === '/vastgoedportefeuille');
        assert.ok(o, 'de ingang /vastgoedportefeuille bestaat niet meer; dan meet deze toets niets');
        const k = await keurOnthouding({
          vastgoedtype: o.klant.vastgoedtype,
          modules: PORTEFEUILLEMODULES,
          kwalificatie: o.klant.kwalificatie,
        });
        assert.deepEqual(k.gebreken, [],
          'de proefwaarden van de keuring komen niet door `valideer()`; dan zegt haar uitkomst niets');
        assert.equal(k.houdt_stand, true,
          `met alle ${k.van} gegevens die de route kent komt deze entiteit op niveau `
          + `${k.hoogste_niveau}. Haalt zij daarmee niveau 3, dan kost de onthouding haar dat niveau `
          + 'en is zij geen grond maar een gebrek.');
        /* HET MIST GEEN GEGEVEN MAAR EEN VEREISTE, en dat onderscheid is de hele
           bevinding van dit pakket: wat hier ontbreekt kan de aanvrager niet
           aanleveren. De naam komt uit de meting en staat niet in kopie. */
        assert.ok(Array.isArray(k.mist_op_doelniveau) && k.mist_op_doelniveau.length > 0,
          'niveau 3 mist niets en is toch niet gehaald; dan meet deze keuring iets anders dan zij zegt');
      });

      test('en bij een PAND met dakmodule wordt diezelfde keuring FALSE', async () => {
        /* DE TEGENPROEF, op een echt registertype en niet op een verzinsel.
           Zonder haar zou `houdt_stand` een veld zijn dat altijd true is — en
           dan meet de regel hierboven niets. */
        const k = await keurOnthouding({
          vastgoedtype: 'bedrijfspand',
          modules: [...PORTEFEUILLEMODULES, { sleutel: 'dak', status: 'GEREED' }],
        });
        assert.equal(k.houdt_stand, false);
        assert.ok(k.hoogste_niveau >= 3, `een bedrijfspand met alle gegevens komt op ${k.hoogste_niveau}`);
      });

      test('zonder leesbaar type of zonder gemeten modules is zij NULL en niet TRUE', async () => {
        /* DRIETALLIG, en de stille terugval is hier het gevaar: zou een
           onmeetbare keuring `true` teruggeven, dan zou elke onthouding met een
           tikfout in het vastgoedtype automatisch standhouden. */
        const a = await keurOnthouding({ vastgoedtype: 'dit-type-bestaat-niet', modules: PORTEFEUILLEMODULES });
        assert.equal(a.houdt_stand, null);
        const b = await keurOnthouding({ vastgoedtype: 'corporatiebezit', modules: null });
        assert.equal(b.houdt_stand, null);
        const c = await keurOnthouding({ vastgoedtype: 'corporatiebezit', modules: [] });
        assert.equal(c.houdt_stand, null);
      });

      test('elke gegevenspost van beide sets levert een proefwaarde die de route AANNEEMT', async () => {
        /* HET INSTRUMENT ZELF. Komt een proefwaarde niet door `valideer()`, dan
           vervult zij niets en meldt de keuring `houdt_stand: true` om de
           verkeerde reden — niet omdat niveau 3 onbereikbaar is, maar omdat
           haar eigen invoer niet aankwam. Daarom moet dat een GEBREK zijn en
           geen stilte. Beide sets worden gemeten: individueel en collectief. */
        for (const t of ['bedrijfspand', 'bedrijventerrein', 'corporatiebezit']) {
          const k = await keurOnthouding({ vastgoedtype: t, modules: PORTEFEUILLEMODULES });
          assert.deepEqual(k.gebreken, [], `${t}: ${k.gebreken.join(' | ')}`);
          assert.equal(k.aangeleverd, k.van,
            `${t}: ${k.aangeleverd} van ${k.van} posten aangeleverd; een post met een nieuwe vorm `
            + 'levert geen proefwaarde op en dan meet deze keuring minder dan zij zegt');
        }
      });

      test('een WEERLEGDE grond maakt het weer een gebrek — anders is de uitweg zelf het gat', () => {
        /* ══════ DE REGRESSIETOETS VAN DIT PAKKET ════════════════════════════
           Zonder de weerleggingstak in `moduleverschillen()` komt hier
           VASTGELEGDE_ONTHOUDING uit, want het veld `geen_niveau2_grond` staat
           er. Dat is precies de toestand van vóór deze reparatie: een onware
           grond die de poort groen hield. */
        const v = moduleverschillen(
          [...basis, {
            ...metReden('/c', 1, ['samenvatting'], ['aansluiting', 'transportvermogen_kw']),
            geen_niveau2_grond: 'een portefeuille heeft niet één aansluiting',
            onthouding_keuring: {
              houdt_stand: false,
              waarom: 'met alle 17 gegevens komt dit dossier op niveau 3',
            },
          }],
          { kentDeRoute: () => true },
        );
        assert.equal(v[0].soort, 'DOOR_HET_HARNAS_NIET_AANGELEVERD',
          'een grond die onder nameten wordt weerlegd, houdt de poort nog steeds groen');
        assert.equal(v[0].onthouding_houdt_stand, false);
        assert.equal(v[0].onthouding_weerlegd, true);
        assert.match(v[0].wat, /WEERLEGD/,
          'de uitspraak zegt niet dat er een grond WAS die is weerlegd; dan leest de volgende lezer '
          + 'dit als een vergeten gegeven en schrijft hij dezelfde grond opnieuw op');
      });

      test('een grond die STANDHOUDT blijft een onthouding, met de meting ernaast', () => {
        const v = moduleverschillen(
          [...basis, {
            ...metReden('/c', 1, ['samenvatting'], ['aansluiting', 'transportvermogen_kw']),
            geen_niveau2_grond: 'een portefeuille heeft niet één aansluiting',
            onthouding_keuring: { houdt_stand: true, waarom: 'ook met alle 17 gegevens blijft dit op niveau 2' },
          }],
          { kentDeRoute: () => true },
        );
        assert.equal(v[0].soort, 'VASTGELEGDE_ONTHOUDING');
        assert.equal(v[0].onthouding_houdt_stand, true);
        assert.match(v[0].wat, /HOUDT STAND ONDER METING/);
      });

      test('een grond ZONDER keuring blijft staan en heet NIET GEMETEN, niet weerlegd', () => {
        /* §G: `null` is nooit stil `false`. Zou een ontbrekende keuring als
           weerlegging lezen, dan zou elke ronde zonder nameting een onwaar
           gebrek melden — en dat is de duurste soort bevinding in deze boom. */
        const v = moduleverschillen(
          [...basis, {
            ...metReden('/c', 1, ['samenvatting'], ['aansluiting', 'transportvermogen_kw']),
            geen_niveau2_grond: 'een portefeuille heeft niet één aansluiting',
          }],
          { kentDeRoute: () => true },
        );
        assert.equal(v[0].soort, 'VASTGELEGDE_ONTHOUDING');
        assert.equal(v[0].onthouding_houdt_stand, null);
        assert.equal(v[0].onthouding_weerlegd, false);
        assert.match(v[0].wat, /NIET NAGEMETEN/);
      });

      test('en zonder grond staat er helemaal geen onthoudingsuitspraak', () => {
        const v = moduleverschillen(
          [...basis, metReden('/c', 1, ['samenvatting'], ['aansluiting'])],
          { kentDeRoute: () => true },
        );
        assert.equal(v[0].soort, 'DOOR_HET_HARNAS_NIET_AANGELEVERD');
        assert.equal(v[0].onthouding_weerlegd, null, 'geen grond hoort NIET GEMETEN te zijn, geen false');
        assert.ok(!/WEERLEGD/.test(v[0].wat));
      });
    });

    test('het echte klanttype van /vastgoedportefeuille draagt die grond ook werkelijk', () => {
      /* EN NIET IN KOPIE. Zou de grond uit de gegevens verdwijnen, dan valt
         die ingang terug op DOOR_HET_HARNAS_NIET_AANGELEVERD en meldt de poort
         een gebrek dat er niet is — of omgekeerd blijft een echt gebrek
         onzichtbaar. Daarom toetst dit de GEGEVENS en niet de poort. */
      const o = NEGEN.find((x) => x.url === '/vastgoedportefeuille');
      assert.ok(o, 'de ingang /vastgoedportefeuille bestaat niet meer; dan meet deze toets niets');
      assert.equal(typeof o.klant.geen_niveau2_grond, 'string');
      assert.ok(o.klant.geen_niveau2_grond.length > 80,
        'de grond is te kort om een onthouding te verantwoorden');
      assert.equal(o.klant.piek_kw, null,
        'dit klanttype draagt wél een piekvermogen; dan is de grond voor de onthouding vervallen');
    });

    test('en zonder injectie leest zij de ECHTE sleutels van de aanleverroute', async () => {
      const { GEGEVENSSLEUTELS } = await import('../../../api/rapport/niveaus.js');
      /* DE VIER UIT DE ECHTE WEIGERING. Zij staan hier niet in kopie van een
         verwachting: de toets meet eerst dat de route ze kent, en pas dan dat
         de poort dat ook zo noemt. */
      const vier = ['deelnemers', 'gezamenlijke_piek_kw', 'collectief_transportvermogen_kw', 'collectieve_opwek_kwp'];
      for (const s of vier) {
        assert.ok(GEGEVENSSLEUTELS.has(s), `de aanleverroute kent '${s}' niet; dan meet deze toets iets anders`);
      }
      const v = moduleverschillen([...basis, metReden('/energy-hubs', 1, ['samenvatting'], vier)]);
      assert.equal(v[0].soort, 'DOOR_HET_HARNAS_NIET_AANGELEVERD',
        'de poort noemt de vier collectieve gegevens weer iets wat de aanvrager niet kan leveren');

      /* DE TEGENPROEF, met een sleutel die de route aantoonbaar NIET kent. */
      const onbekend = 'terreingrens_polygoon';
      assert.ok(!GEGEVENSSLEUTELS.has(onbekend), `de route kent '${onbekend}' wél; kies een andere sleutel`);
      const w = moduleverschillen([...basis, metReden('/x', 1, ['samenvatting'], [onbekend])]);
      assert.equal(w[0].soort, 'AANVRAGER_KAN_DIT_NIET_LEVEREN');
    });
  });
});

describe('de drie ingangen van §13', () => {
  test('per naam staat er een uitkomst met het getal waarop zij rust', () => {
    const r = meetOverigeReizen();
    assert.equal(r.length, OVERIGE_REIZEN.length);
    for (const o of r) {
      /* DRIETALLIG: true, false of null. `null` betekent NIET GEMETEN. */
      assert.ok([true, false, null].includes(o.eigen_ingang), `${o.naam} draagt geen uitkomst`);
      assert.ok(o.bewijs.includes('routes'), `${o.naam} noemt niet waarop de meting rust`);
      if (o.eigen_ingang !== null) {
        assert.equal(typeof o.routes_met_dit_woord, 'number');
        assert.equal(typeof o.paginas_met_dit_woord, 'number');
      }
    }
  });

  /* ══════════════════════════ DE REGRESSIETOETS ════════════════════════════
     §13: de commerciële acceptatiepoort meldde negen geaccepteerde
     oplossingen terwijl het gebruikersreizenrapport voor Klimaat, Solar
     carports en Vastgoedportefeuilles GEEN zelfstandige ingang vond. Deze
     toets is die eis, en zij toetst de eigenschap en niet een pad: per naam
     moet er een indexeerbare oplossingspagina zijn met een conversieknop die
     de herkomst van de pagina én een rapportagetype meedraagt.

     DEZE TOETS FAALT ZONDER DE DRIE PAGINA'S. Nagemeten op 5 december 2026
     tegen `data/seo/paginaclassificatie.json` uit commit a536e1c1 (de basis
     van dit werk): Klimaat, Solar carports en Vastgoedportefeuilles gaven
     alle drie `eigen_ingang: false` met nul oplossingspagina's. Tegen het
     register van nu geven alle drie `true`. De spiegeltoets hieronder houdt
     dat verschil vast zonder een register van 453 pagina's als fixture mee te
     dragen. */
  test('elk van de drie namen heeft een eigen ingang MET een contextspecifieke conversieflow', () => {
    for (const o of meetOverigeReizen()) {
      assert.equal(o.eigen_ingang, true,
        `${o.naam} heeft geen zelfstandige ingang. Gemeten: ${o.oplossingspaginas.length} `
        + `oplossingspagina('s) ${JSON.stringify(o.oplossingspaginas)}, waarvan `
        + `${o.ingangen.length} met een contextspecifieke conversieknop. §13 vraagt per ingang een `
        + 'eigen pagina met een eigen conversieflow; een pagina zonder aangesloten knop is een '
        + 'artikel en geen ingang.');
      for (const i of o.ingangen) {
        assert.ok(i.rapportagetype,
          `${i.url} is een ingang zonder rapportagetype; dan belooft de knop geen product`);
        assert.deepEqual(i.gebreken, [],
          `${i.url}: de aanvraagknop mist context (${i.gebreken.join(' | ')})`);
      }
      /* En de ingang moet in de klanttypetabel staan, anders loopt het harnas
         hem niet. Dat is de band tussen deze meting en de reis zelf. */
      for (const i of o.ingangen) {
        assert.ok(KLANTTYPEN[i.url],
          `${i.url} is een ingang zonder klanttype; dit harnas zou hem niet doorlopen`);
      }
    }
  });

  test('de meting kan een ingang WEL en NIET vinden — anders meet zij niets', () => {
    /* De spiegel, in beide richtingen. Zonder deze twee gevallen zou een
       uitkomst 'true' ook kunnen komen doordat de functie alles goedkeurt, en
       'false' doordat zij nooit iets vindt. */
    const [gevonden] = meetOverigeReizen({ namen: [{ naam: 'Netcongestie', woorden: ['netcongestie'] }] });
    assert.equal(gevonden.eigen_ingang, true);
    assert.ok(gevonden.oplossingspaginas.includes('/netcongestie'));

    const [niet] = meetOverigeReizen({ namen: [{ naam: 'Onzin', woorden: ['zzzonbestaandwoord'] }] });
    assert.equal(niet.eigen_ingang, false);
    assert.equal(niet.paginas_met_dit_woord, 0);
  });

  test('een register waarin de pagina ontbreekt, geeft FALSE — en dat is de stand van vóór dit werk', () => {
    /* HET TEGENBEWIJS VAN DE REGRESSIETOETS, zonder een register van 453
       pagina's als fixture. Een classificatie met dezelfde drie onderwerpen,
       maar uitsluitend op pagina's van een ANDER paginatype — precies de
       stand die §13 beschrijft: klimaat had een kennispagina, portefeuille
       een toepassingspagina, carport niets. */
    const map = mkdtempSync(join(tmpdir(), 'vibe-ingangen-toets-'));
    const klassPad = join(map, 'klass.json');
    const routePad = join(map, 'routes.json');
    writeFileSync(klassPad, JSON.stringify({
      paginas: [
        { url: '/kennis/klimaatinstallatie-en-koellast', titel: 'Koellast', h1: 'Koeling', paginatype: 'kennis', indexeerbaar: true, cta_actueel: [{ tekst: 'Vraag de EMS-verkenning aan', href: '/aanvraag?van=kennis&rapportagetype=ems-verkenning' }] },
        { url: '/toepassingen/meerdere-locaties', titel: 'Portefeuille', h1: 'Eén portefeuille', paginatype: 'toepassing', indexeerbaar: true, cta_actueel: [{ tekst: 'Vraag aan', href: '/aanvraag?van=x&rapportagetype=portefeuillescan' }] },
      ],
    }));
    writeFileSync(routePad, JSON.stringify({ routes: [{ route: 'kennis/klimaatinstallatie-en-koellast' }] }));

    const r = meetOverigeReizen({ klassbestand: klassPad, routebestand: routePad });
    for (const o of r) {
      assert.equal(o.eigen_ingang, false,
        `${o.naam} heet hier een ingang terwijl er geen oplossingspagina staat`);
      assert.deepEqual(o.ingangen, []);
    }
    /* En de meting ZIET die pagina's wel — zij noemt ze onder een ander
       paginatype. Een meting die ze helemaal niet vindt, zou hetzelfde
       antwoord geven om de verkeerde reden. */
    const klimaat = r.find((o) => o.naam === 'Klimaat');
    assert.ok(klimaat.andere_paginatypen.some((x) => x.includes('(kennis)')),
      'de meting ziet de kennispagina niet; dan zegt FALSE niets over het paginatype');
  });

  test('een oplossingspagina ZONDER contextspecifieke knop is geen ingang', () => {
    /* De grens waar §13 om gaat: "een poort die beide als hetzelfde leest is
       een poort die niets meet". Drie keer dezelfde pagina, met een knop die
       telkens één parameter mist. */
    const map = mkdtempSync(join(tmpdir(), 'vibe-ingangen-knop-'));
    const routePad = join(map, 'routes.json');
    writeFileSync(routePad, JSON.stringify({ routes: [] }));
    const maak = (cta, extra = {}) => {
      const pad = join(map, `k-${Math.random().toString(36).slice(2)}.json`);
      writeFileSync(pad, JSON.stringify({
        paginas: [{ url: '/carport-proef', titel: 'Carport', h1: 'Carport', paginatype: 'oplossing', indexeerbaar: true, rapportagetype: 'zonpotentieel', cta_actueel: cta, ...extra }],
      }));
      return meetOverigeReizen({ namen: [{ naam: 'Solar carports', woorden: ['carport'] }], klassbestand: pad, routebestand: routePad })[0];
    };

    assert.equal(maak([{ tekst: 'Plan een gesprek', href: 'https://calendly.com/vibeenergy-sales/30min' }]).eigen_ingang, false,
      'een pagina met alleen een boekingsknop is geen ingang naar de rapportage');
    assert.equal(maak([{ tekst: 'Vraag aan', href: '/aanvraag' }]).eigen_ingang, false,
      'een kale /aanvraag-knop draagt geen context en is dus geen contextspecifieke flow');
    assert.equal(maak([{ tekst: 'Vraag aan', href: '/aanvraag?van=carport-proef' }]).eigen_ingang, false,
      'zonder rapportagetype belooft de knop geen product');
    assert.equal(maak([{ tekst: 'Vraag aan', href: '/aanvraag?rapportagetype=zonpotentieel' }]).eigen_ingang, false,
      'zonder van= is de omzet uit deze ingang niet aan de pagina toe te rekenen');
    assert.equal(maak([{ tekst: 'Vraag aan', href: '/aanvraag?van=carport-proef&rapportagetype=zonpotentieel' }]).eigen_ingang, true,
      'met herkomst én rapportagetype is dit wél een ingang — anders keurt deze toets alles af');

    /* En met een vastgoedcontext hoort de knop die ook mee te dragen: een
       pagina die een portefeuillescan belooft en geen type meegeeft, levert
       een pandrapportage. Dat is gemeten gedrag, geen aanname. */
    assert.equal(
      maak([{ tekst: 'Vraag aan', href: '/aanvraag?van=carport-proef&rapportagetype=zonpotentieel' }], { vastgoedcontext: 'corporatiebezit' }).eigen_ingang,
      false,
      'een pagina met een vastgoedcontext wiens knop geen type= draagt, stuurt de reis naar een ander onderwerp',
    );
    assert.equal(
      maak([{ tekst: 'Vraag aan', href: '/aanvraag?van=carport-proef&rapportagetype=zonpotentieel&type=corporatiebezit' }], { vastgoedcontext: 'corporatiebezit' }).eigen_ingang,
      true,
    );
  });

  test('een onleesbaar register geeft NULL en niet FALSE', () => {
    /* "Ik kon het niet lezen" is geen bewijs dat de ingang er niet is. */
    const r = meetOverigeReizen({ klassbestand: 'data/seo/bestaat-niet-xyz.json' });
    for (const o of r) {
      assert.equal(o.eigen_ingang, null);
      assert.match(o.bewijs, /NIET GEMETEN/);
    }
  });
});
