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
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

import {
  STAPPEN, STAPSLEUTELS, STAPUITKOMST, KLANTTYPEN, OVERIGE_REIZEN, DEKKINGSBESTAND, WORTEL,
  ingangen, keurKlanttypen, conversieknoppen, afspraakknoppen, reisurl,
  niveau2Voor, leesDekking, meetOverigeReizen, moduleverschillen, keurAttributie,
  doorloopIngang,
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

describe('de twaalf stappen van de reis', () => {
  test('elke stap draagt een sleutel en een beschrijving, en de sleutels zijn uniek', () => {
    assert.equal(STAPPEN.length, 12, 'de reis van de opdracht telt twaalf stappen');
    assert.equal(new Set(STAPPEN.map(([s]) => s)).size, 12, 'een stapsleutel komt dubbel voor');
    for (const [sleutel, wat] of STAPPEN) {
      assert.ok(sleutel && /^[a-z0-9_]+$/.test(sleutel), `${sleutel} is geen sleutel`);
      assert.ok(wat && wat.length > 20, `${sleutel} zegt niet wat hij is`);
    }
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

describe('de negen ingangen en hun klanttypen', () => {
  test('het zijn er negen, uit de classificatie, elk met een klanttype en een grond', () => {
    assert.equal(NEGEN.length, 9,
      `de classificatie telt ${NEGEN.length} oplossingspagina's; verwacht negen`);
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
    assert.equal(k.gekeurd, 9);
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
  test('alle negen ingangen hebben een reis, en elke reis noemt haar bron', () => {
    const totaal = METKNOP.length + VIANEVENROUTE.length + VIADEMATRIX.length;
    assert.equal(totaal, 9,
      `${totaal} van de 9 ingangen heeft een reis (${METKNOP.length} via de primaire knop, `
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

  test('de afspraakknoppen worden gemeten op het veld dat de DIENST terugmeldt', () => {
    /* DIT IS DE GRENS DIE DE OPDRACHT VRAAGT TE BENOEMEN, en de regel erachter
       is op 5 december 2026 gecorrigeerd. Hier stond: "een href die `van=`
       draagt, hoort als dragend te worden gelezen". Dat was onjuist — gemeten
       in Calendly's eigen OpenAPI-schema draagt `Invitee.tracking` uitsluitend
       de vijf utm-velden plus salesforce_uuid, en `van` staat er niet bij.

       Beide uitslagen staan hier, want een meting die maar één uitslag kan
       geven, meet niets. En de DERDE staat er ook: `null` voor een href die
       geen afspraakbestemming is. */
    const metHerkomst = afspraakknoppen(
      '<a href="https://calendly.com/x/30min?hide_gdpr_banner=1&amp;utm_content=energy-hubs">Plan</a>',
    );
    assert.equal(metHerkomst.length, 1);
    assert.equal(metHerkomst[0].draagt_herkomst, true,
      'een Calendly-href MET utm_content wordt niet als dragend gelezen; dan kan deze meting nooit '
      + 'groen worden terwijl de hele site die parameter sinds deze ronde draagt');
    assert.equal(metHerkomst[0].bronpagina, 'energy-hubs');

    const zonder = afspraakknoppen('<a href="https://calendly.com/x/30min?hide_gdpr_banner=1">Plan</a>');
    assert.equal(zonder[0].draagt_herkomst, false, zonder[0].grond);

    /* HET VALSE POSITIEF DAT DEZE TOETS EERDER ZELF AFDWONG. `van=` komt niet
       terug uit de boeking; een poort die er groen op wordt, maakt elke andere
       uitslag onbetrouwbaar. */
    const valsPositief = afspraakknoppen('<a href="https://calendly.com/x/30min?van=energy-hubs">Plan</a>');
    assert.equal(valsPositief[0].draagt_herkomst, false,
      '`van=` wordt als herkomst gelezen terwijl Calendly die parameter niet terugmeldt');
    assert.deepEqual(valsPositief[0].vreemde_parameters, ['van'],
      'de parameter die de dienst weggooit, wordt niet gemeld');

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
  };
  const a = { ...standaard, ...overschrijf };
  return async (pad, opties = {}) => {
    const post = (opties.method || 'GET') === 'POST';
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
    assert.equal(r.stappen.length, 12, 'een volledige reis legt niet twaalf stappen vast');
    assert.deepEqual(r.stappen.map((s) => s.nr), [...Array(12).keys()].map((i) => i + 1));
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
      assert.ok(r.stappen.length > 0 && r.stappen.length < 12, `${naam}: de reis legde twaalf stappen vast`);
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
    const bekend = new Set(GEGEVENS.map((g) => g.sleutel));
    for (const o of NEGEN) {
      for (const [sleutel] of niveau2Voor(o.klant)) {
        assert.ok(bekend.has(sleutel), `${o.url} levert '${sleutel}' aan, en dat gegeven bestaat niet`);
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
    assert.equal(r.perIngang.size, 9, 'niet elke ingang staat in de gelezen kaart');
    /* ZEVEN EN NIET NEGEN: /laadplein en /systeem-laadpalen dragen beide
       `laadpleinanalyse`, /microgrids en /vibe-control beide `ems-verkenning`.
       Dat is waarom er twee kaarten zijn. */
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
    assert.match(v[0].wat, /de oorzaak zit dus niet in de modules/);
  });
});

describe('de drie andere reizen die de opdracht noemt', () => {
  test('per naam staat er een uitkomst met het getal waarop zij rust', () => {
    const r = meetOverigeReizen();
    assert.equal(r.length, OVERIGE_REIZEN.length);
    for (const o of r) {
      assert.equal(typeof o.eigen_ingang, 'boolean', `${o.naam} draagt geen uitkomst`);
      assert.equal(typeof o.routes_met_dit_woord, 'number');
      assert.equal(typeof o.paginas_met_dit_woord, 'number');
      assert.ok(o.bewijs.includes('routes'), `${o.naam} noemt niet waarop de meting rust`);
    }
  });

  test('de meting kan een ingang WEL vinden — anders meet zij niets', () => {
    /* De spiegel. Zonder dit geval zou `eigen_ingang: false` ook kunnen komen
       doordat de functie nooit iets vindt, en dan zegt 'Klimaat heeft geen
       ingang' niets. `netcongestie` IS een oplossingspagina, gemeten. */
    const [gevonden] = meetOverigeReizen({ namen: [{ naam: 'Netcongestie', woorden: ['netcongestie'] }] });
    assert.equal(gevonden.eigen_ingang, true);
    assert.ok(gevonden.oplossingspaginas.includes('/netcongestie'));

    const [niet] = meetOverigeReizen({ namen: [{ naam: 'Onzin', woorden: ['zzzonbestaandwoord'] }] });
    assert.equal(niet.eigen_ingang, false);
    assert.equal(niet.paginas_met_dit_woord, 0);
  });

  test('een woord in de body maakt van een pagina geen ingang', () => {
    /* `klimaatinstallaties` staat in de tekst van meerdere pagina's. De meting
       kijkt alleen naar pad, titel, h1 en primaire intentie; zou zij de hele
       pagina lezen, dan heette elk van die pagina's een klimaatingang. */
    const [klimaat] = meetOverigeReizen({ namen: [{ naam: 'Klimaat', woorden: ['klimaat'] }] });
    assert.equal(klimaat.eigen_ingang, false,
      'er is een oplossingspagina met klimaat in pad, titel, h1 of intentie gekomen. Dat is dan een '
      + 'nieuwe ingang — werk KLANTTYPEN en deze toets bij met het bewijs.');
  });
});
