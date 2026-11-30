/* ============================================================================
   AUTHORITY ENGINE — TESTS OP DE OOGST, DE FILTERS EN DE BRONMETING
   ----------------------------------------------------------------------------
   De zwaarste eis in deze suite is één onderscheid: EEN LEGE OOGST IS GEEN
   FOUT, EN EEN FOUT IS GEEN LEGE OOGST. Beide kanten staan hieronder met een
   eigen test, want ze gaan maar één keer door elkaar en daarna staat er in een
   publicatie dat er niets is veranderd terwijl de bron niet heeft geantwoord.

   `fixtures/sru-gemengd.xml` IS EEN ECHT ANTWOORD. Zeven `<sru:record>`-blokken,
   letterlijk geknipt uit de respons van repository.overheid.nl van 30 november
   2026 op de vraag naar alle energiepublicaties van oktober en november. Daarin
   zitten de drie landelijke die het filter moet doorlaten of afwijzen op hun
   doelgroep, plus een gemeenteblad, een provinciaal blad, een Kamervraag en een
   waterschapsblad. Er is geen record bij verzonnen; dat is het hele punt van
   een fixture bij deze bron.

   ALLES DRAAIT OFFLINE: de SRU-aanroep via `_zetHaalVoorTests` uit de adapter,
   de tekstaanroep via `_zetTekstHaalVoorTests` uit `oogst.mjs`.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _zetHaalVoorTests, ontleed, ACM_ENERGIETERMEN } from '../../rapport/adapters/koop-sru.mjs';
import {
  _zetTekstHaalVoorTests, oogst, haalRecords, haalBesluittekst, naarPlatteTekst,
  BRONHOUDERS, MINIMUM_TEKSTLENGTE, STATUS,
} from '../oogst.mjs';
import {
  FILTERS, filter, beoordeel, LANDELIJKE_BLADEN, LOKALE_BLADEN,
  RELEVANTIEMETING, gemetenTeksten,
} from '../relevantie.mjs';
import {
  BRONMETING, BEREIKBAARHEID, VERZOEKEN_TOTAAL, GEMETEN_OP,
  magOogsten, bruikbareBronnen, bronverantwoording,
} from '../bronmeting.mjs';
import { splits, telling, velden } from '../hermeet-relevantie.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const FIX = join(HIER, 'fixtures');
const GEMENGD = readFileSync(join(FIX, 'sru-gemengd.xml'), 'utf8');
const RECORDS = ontleed(GEMENGD).records;
const HTML = (id) => readFileSync(join(FIX, `besluittekst-${id}.html`), 'utf8');

afterEach(() => { _zetHaalVoorTests(null); _zetTekstHaalVoorTests(null); });

const XMLOK = (body) => ({ ok: true, status: 200, ct: 'application/xml', body });
const HTMLOK = (body) => ({ ok: true, status: 200, ct: 'text/html;charset=UTF-8', body });
const LEEG_XML = '<?xml version="1.0"?><sru:searchRetrieveResponse><sru:numberOfRecords>0</sru:numberOfRecords></sru:searchRetrieveResponse>';
const DIAGNOSE_XML = `<?xml version="1.0"?><sru:searchRetrieveResponse>
<ns3:diagnostics><ns3:diagnostic><ns3:details>dt.verzonnenindex</ns3:details>
<ns3:message>Unsupported index</ns3:message></ns3:diagnostic></ns3:diagnostics></sru:searchRetrieveResponse>`;

/** Antwoordt op elke SRU-vraag met hetzelfde antwoord, en telt de aanroepen. */
function sruStub(antwoord) {
  const aanroepen = [];
  _zetHaalVoorTests(async (url) => { aanroepen.push(url); return antwoord; });
  return aanroepen;
}

/**
 * Antwoordt PER BRONHOUDER, zoals de bron dat doet.
 *
 * Nodig omdat `sruStub` hetzelfde antwoord aan elke vraag geeft en dus elke
 * publicatie twee keer oplevert — één keer per bronhouder. Dat is geen
 * werkelijkheid: een publicatie draagt één `dcterms:creator`. Hoe de oogst met
 * zo'n dubbel omgaat, staat in een eigen test hieronder.
 */
function sruStubPerBronhouder() {
  const aanroepen = [];
  const kop = GEMENGD.slice(0, GEMENGD.indexOf('<sru:records>') + '<sru:records>'.length);
  const blokken = GEMENGD.split('<sru:record>').slice(1)
    .map((s) => `<sru:record>${s.slice(0, s.indexOf('</sru:record>'))}</sru:record>`);
  _zetHaalVoorTests(async (url) => {
    aanroepen.push(url);
    const vraag = decodeURIComponent(url);
    const mijn = blokken.filter((b) => {
      const c = (b.match(/<dcterms:creator[^>]*>([\s\S]*?)<\/dcterms:creator>/) || [])[1] || '';
      return vraag.includes(`dt.creator=="${c.trim()}"`);
    });
    return XMLOK(`${kop}\n${mijn.join('\n')}\n</sru:records></sru:searchRetrieveResponse>`
      .replace(/<sru:numberOfRecords>\d+</, `<sru:numberOfRecords>${mijn.length}<`));
  });
  return aanroepen;
}
/** Antwoordt op elke tekstvraag met de bijbehorende fixture. */
function tekstStub({ alleen = null } = {}) {
  const aanroepen = [];
  _zetTekstHaalVoorTests(async (url) => {
    aanroepen.push(url);
    const m = String(url).match(/(stcrt-\d{4}-\d+)\.html$/);
    if (!m) return { ok: false, status: 404 };
    if (alleen && !alleen.includes(m[1])) return { ok: false, status: 503 };
    try { return HTMLOK(HTML(m[1])); } catch { return { ok: false, status: 404 }; }
  });
  return aanroepen;
}

/* ================================================================ BRONMETING */
describe('BRONMETING — een bron die niet is gemeten, mag niet worden geoogst', () => {
  test('magOogsten WEIGERT een onbekende sleutel', () => {
    const u = magOogsten('een_verzonnen_bron');
    assert.equal(u.mag, false);
    assert.equal(u.status, STATUS.GEWEIGERD);
    assert.match(u.waarom, /staat niet in BRONMETING/);
  });

  test('magOogsten WEIGERT een bereikbare maar onbruikbare bron', () => {
    /* De ACM-DiWoo-sitemap. Hij bestaat, hij antwoordt, en hij draagt nul
       energiedocumenten. Bereikbaar is niet hetzelfde als bruikbaar, en dat
       onderscheid moet een poort zijn en geen voetnoot. */
    const u = magOogsten('acm_diwoo');
    assert.equal(u.mag, false);
    assert.match(u.waarom, /NUL over energie/);
  });

  test('de ACM HEEFT een machine-leesbare ingang, en die is voor dit product leeg', () => {
    const d = BRONMETING.find((b) => b.sleutel === 'acm_diwoo');
    assert.equal(d.bereikbaar, BEREIKBAARHEID.BEREIKBAAR);
    assert.equal(d.http, 200);
    assert.equal(d.machine_leesbaar, true);
    assert.equal(d.bruikbaar, false);
    assert.equal(d.inhoud.documenten, 10);
    assert.equal(d.inhoud.met_energie_onderwerp, 0);
  });

  test('de twee getallen over de DiWoo-sitemap staan ook in de OPGEHAALDE sitemap', () => {
    /* Zonder deze test zijn `documenten: 10` en `met_energie_onderwerp: 0` twee
       getallen die iemand heeft opgeschreven. `fixtures/acm-diwoo-sitemap.xml`
       is de sitemap zoals www.acm.nl hem op 30 november 2026 gaf; hier worden
       de twee getallen eruit HERTELD. Dat is het verschil tussen een bewering
       en een meting, en het is precies de eis die dit hele product aan zichzelf
       stelt.

       De conclusie die eraan hangt: de ingang bestaat en is bereikbaar, en is
       voor een energiebulletin leeg. Daarom staat `bruikbaar: false` met een
       reden en is de post niet weggelaten. */
    const xml = readFileSync(join(FIX, 'acm-diwoo-sitemap.xml'), 'utf8');
    const blokken = xml.split('<url>').slice(1);
    const d = BRONMETING.find((b) => b.sleutel === 'acm_diwoo');
    assert.equal(blokken.length, d.inhoud.documenten, 'de sitemap draagt een ander aantal dan de tabel zegt');

    /* De ACM is wel de publisher van elk document — dat is de sitemap van de
       ACM — dus de vraag is of er ENERGIE in zit, niet of de ACM erin zit. */
    assert.ok(blokken.every((b) => /Autoriteit Consument en Markt/.test(b)));
    const metEnergie = blokken.filter((b) => /energi|elektricit|netbeheer|gaswet|warmtewet/i.test(b));
    assert.equal(metEnergie.length, d.inhoud.met_energie_onderwerp, metEnergie.join('\n').slice(0, 400));

    /* En de categorieverdeling uit de tabel is herleidbaar tot deze sitemap. */
    const som = Object.values(d.inhoud.categorieen).reduce((a, b) => a + b, 0);
    assert.equal(som, d.inhoud.documenten, 'de categorieën tellen niet op tot het aantal documenten');
    const zonder = blokken.filter((b) => !/<diwoo:informatiecategorie/.test(b)).length;
    assert.equal(zonder, d.inhoud.categorieen['zonder informatiecategorie']);
  });

  test('een ONGEMETEN bron is niet hetzelfde als een onbereikbare', () => {
    const s = BRONMETING.find((b) => b.sleutel === 'acm_nl_publicaties');
    assert.equal(s.bereikbaar, BEREIKBAARHEID.ONGEMETEN);
    assert.equal(s.http, null);
    assert.equal(s.verzoeken, 0);
    const vier0four = BRONMETING.find((b) => b.sleutel === 'acm_open_data');
    assert.equal(vier0four.bereikbaar, BEREIKBAARHEID.ONBEREIKBAAR);
    assert.equal(vier0four.http, 404);
  });

  test('een post met verzoeken 0 mag geen BEREIKBAAR claimen', () => {
    /* De poort op de tabel zelf: bereikbaarheid zonder een verzoek is een
       bewering zonder meting. */
    for (const b of BRONMETING) {
      if (b.verzoeken === 0) {
        assert.equal(b.bereikbaar, BEREIKBAARHEID.ONGEMETEN, `${b.sleutel} claimt ${b.bereikbaar} zonder verzoek`);
      } else {
        assert.notEqual(b.bereikbaar, BEREIKBAARHEID.ONGEMETEN, `${b.sleutel} deed ${b.verzoeken} verzoeken en heet toch ONGEMETEN`);
      }
    }
  });

  test('het verzoekentotaal is de som van de posten', () => {
    assert.equal(VERZOEKEN_TOTAAL, BRONMETING.reduce((n, b) => n + b.verzoeken, 0));
    assert.equal(VERZOEKEN_TOTAAL, 15);
  });

  test('precies twee bronnen zijn bruikbaar, en de verantwoording toont ze alle zes', () => {
    assert.deepEqual(bruikbareBronnen().map((b) => b.sleutel), ['koop_sru', 'koop_frbr_tekst']);
    /* ELKE post komt in de verantwoording, ook de onbruikbare: een weggelaten
       bron leest als een niet-bestaande bron. */
    assert.equal(bronverantwoording().posten.length, BRONMETING.length);
  });
});

/* ================================================================== FILTERS */
describe('de filters op een ECHT gemengd SRU-antwoord', () => {
  test('de fixture draagt de zeven records die ik heb gemeten', () => {
    assert.equal(RECORDS.length, 7);
    assert.deepEqual(
      RECORDS.map((r) => r.publicatienaam).sort(),
      ['Gemeenteblad', 'Kamervragen zonder antwoord', 'Provinciaal blad', 'Staatscourant',
        'Staatscourant', 'Staatscourant', 'Waterschapsblad']
    );
  });

  test('zeven records worden twee, en elke afwijzing draagt zijn reden', () => {
    const metTekst = RECORDS.map((r) => {
      try { return { ...r, besluittekst: naarPlatteTekst(HTML(r.publicatie_id)) }; } catch { return r; }
    });
    const u = filter(metTekst);
    assert.equal(u.aangeboden, 7);
    assert.deepEqual(u.door.map((d) => d.publicatie_id), ['stcrt-2026-35262', 'stcrt-2026-37487']);
    assert.equal(u.afgewezen.length, 5);
    for (const a of u.afgewezen) {
      assert.ok(a.afwijzingen.length, `${a.id} is afgewezen zonder reden`);
      for (const x of a.afwijzingen) assert.ok(x.reden && x.regel, JSON.stringify(x));
    }
    assert.equal(u.waarom_leeg, null);
  });

  test('F1 houdt de 93 lokale publicaties buiten — dat is de reden van dit product', () => {
    for (const blad of LOKALE_BLADEN) {
      const u = beoordeel({ publicatienaam: blad, titel: 'Besluit over elektriciteit', link_html: 'x' });
      assert.ok(u.afwijzingen.some((a) => a.code === 'F1'), blad);
    }
    for (const blad of LANDELIJKE_BLADEN) {
      const u = beoordeel({ publicatienaam: blad, titel: 'Besluit over elektriciteit', link_html: 'x' });
      assert.ok(!u.afwijzingen.some((a) => a.code === 'F1'), blad);
    }
  });

  test('F1 wijst een record ZONDER publicatienaam af in plaats van het door te laten', () => {
    const u = beoordeel({ titel: 'Besluit over elektriciteit', link_html: 'x' });
    const f1 = u.afwijzingen.find((a) => a.code === 'F1');
    assert.match(f1.reden, /geen publicatienaam/);
  });

  test('F2 houdt een Kamervraag buiten — een vraag verandert nog niets', () => {
    const kv = RECORDS.find((r) => r.publicatie_id.startsWith('kv-'));
    const u = beoordeel(kv);
    assert.ok(u.afwijzingen.some((a) => a.code === 'F2'));
  });

  test('F3 houdt een omgevingsvergunning buiten — één tracé is geen regel', () => {
    const prb = RECORDS.find((r) => r.type === 'omgevingsvergunning');
    assert.ok(beoordeel(prb).afwijzingen.some((a) => a.code === 'F3'));
  });

  test('F4 scheidt de twee publicaties die op metadata NIET te scheiden zijn', () => {
    /* DE KERN VAN DE FILTERLAAG. stcrt-2026-35262 en -35263 hebben dezelfde
       titel, dezelfde dag en dezelfde bronhouder. Alleen de tekst zegt of het
       om een grote of een kleine aansluiting gaat. */
    const groot = { ...RECORDS.find((r) => r.publicatie_id === 'stcrt-2026-35262'), besluittekst: naarPlatteTekst(HTML('stcrt-2026-35262')) };
    const klein = { ...RECORDS.find((r) => r.publicatie_id === 'stcrt-2026-35263'), besluittekst: naarPlatteTekst(HTML('stcrt-2026-35263')) };
    assert.equal(groot.titel, klein.titel, 'de titels zijn gelijk; anders bewijst deze test niets');
    assert.equal(beoordeel(groot).door, true);
    assert.equal(beoordeel(klein).door, false);
    assert.ok(beoordeel(klein).afwijzingen.some((a) => a.code === 'F4'));
  });

  test('F4 vuurt NIET op stilte — een bron zonder doelgroep gaat door met een aantekening', () => {
    /* Een filter die stilte als "niet relevant" leest, doet een uitspraak die
       de bron niet draagt. */
    const u = beoordeel({
      publicatie_id: 'stcrt-2026-00001',
      publicatienaam: 'Staatscourant', type: 'besluit', link_html: 'x',
      titel: 'Besluit over de transportcapaciteit', besluittekst: 'Een tekst zonder doelgroep.',
    });
    assert.equal(u.door, true, JSON.stringify(u.afwijzingen));
    assert.equal(u.doelgroep_in_bron, null);
  });

  test('F4 laat een bron door die BEIDE doelgroepen noemt', () => {
    const u = beoordeel({
      publicatienaam: 'Staatscourant', type: 'besluit', link_html: 'x',
      titel: 'Besluit over elektriciteit',
      besluittekst: 'Dit geldt voor een kleine aansluiting en voor een grote aansluiting.',
    });
    assert.ok(!u.afwijzingen.some((a) => a.code === 'F4'));
  });

  test('F5 houdt een landelijk besluit buiten dat niet over energie gaat', () => {
    const u = beoordeel({ publicatienaam: 'Staatscourant', type: 'besluit', titel: 'Besluit inzake fusietoezicht in de zorg', link_html: 'x' });
    assert.ok(u.afwijzingen.some((a) => a.code === 'F5'));
  });

  test('F5 matcht WOORDEN en geen deelstrings', () => {
    /* De bron doet dat ook: `energi` gaf daar 0 treffers. Een ruimere toets
       hier zou meer doorlaten dan de vraag heeft opgehaald. */
    const u = beoordeel({ publicatienaam: 'Staatscourant', type: 'besluit', titel: 'Besluit over energieke burgers', link_html: 'x' });
    assert.ok(u.afwijzingen.some((a) => a.code === 'F5'));
  });

  test('F6 houdt een record zonder tekstadres buiten, met een eigen soort reden', () => {
    const u = beoordeel({ publicatienaam: 'Staatscourant', type: 'besluit', titel: 'Besluit over elektriciteit' });
    const f6 = u.afwijzingen.find((a) => a.code === 'F6');
    assert.match(f6.reden, /geen besluittekst en geen adres/);
  });

  test('elke filter draagt een regel, een waarom EN een meting', () => {
    assert.deepEqual(FILTERS.map((f) => f.code), ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7']);
    for (const f of FILTERS) {
      assert.ok(f.regel?.length > 20, `${f.code} heeft geen regel`);
      assert.ok(f.waarom?.length > 40, `${f.code} heeft geen waarom`);
      assert.ok(f.gemeten?.length > 20, `${f.code} heeft geen meting`);
    }
  });
});

/* ======================================================= DE ENE METING
   DEZE BLOK HOUDT EEN ECHTE FOUT TEGEN DIE IS GEMAAKT. Het getal 96 stond vijf
   keer los ingetypt in dit product — in vier `gemeten`-velden en in drie andere
   bestanden. Toen de populatie bij de bron bleek te zijn gegroeid naar 105,
   klopte geen van die plekken meer, en een lezer die het natelde vond een
   product dat zich vergiste. De reparatie is niet "de getallen bijwerken" maar
   "het getal één plek geven, met zijn datum en zijn hermeetcommando erbij", en
   dit zijn de toetsen die dat vasthouden. */
describe('RELEVANTIEMETING — één getal, met zijn datum en zijn hermeetweg', () => {
  const M = RELEVANTIEMETING;

  test('de meting draagt een datum, een venster, de vraag en een hermeetcommando', () => {
    assert.match(M.gemeten_op, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(M.venster.vanaf, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(M.venster.tot, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(M.venster.vanaf < M.venster.tot, 'het venster loopt niet vooruit');
    /* DE VRAAG HOORT ERBIJ. Een telling zonder de vraag die haar opleverde, is
       niet na te meten — en dan is zij een bewering en geen meting. */
    assert.match(M.vraag, /c\.product-area==officielepublicaties/);
    assert.match(M.vraag, /dt\.title any/);
    assert.match(M.vraag, new RegExp(M.venster.vanaf));
    assert.match(M.vraag, new RegExp(M.venster.tot));
    /* GEEN dt.creator: de telling gaat over ALLE bronhouders, en dat is wat de
       filters rechtvaardigt. */
    assert.ok(!M.vraag.includes('dt.creator'), 'de vraag beperkt zich tot één bronhouder');
    assert.match(M.hermeet_met, /hermeet-relevantie\.mjs/);
  });

  test('het hermeetcommando wijst naar een bestand dat bestaat', () => {
    const pad = M.hermeet_met.replace(/^node\s+/, '');
    /* EEN COMMANDO DAT NIET BESTAAT IS GEEN NASPEURBAARHEID. Deze toets is de
       enige reden dat een lezer op dat commando mag vertrouwen. */
    assert.ok(existsSync(join(HIER, '..', '..', '..', pad)), `${pad} bestaat niet`);
  });

  test('de driedeling naar publicatieblad is een PARTITIE van het totaal', () => {
    assert.equal(M.lokaal_blad + M.landelijk_blad + M.parlementair, M.totaal);
  });

  test('de uitsplitsingen tellen op tot hun eigen totaal', () => {
    const som = (o) => Object.values(o).reduce((a, b) => a + b, 0);
    /* DIT IS DE TOETS DIE DE TWEEDE FOUT ZOU HEBBEN GEVONDEN. Er stond
       "3 Kamerstukken, 2 Kamervragen, 1 niet-dossierstuk, 1 bijlage": het
       niet-dossierstuk werd twee keer geteld, want het IS een bijlage. Dat de
       som toch 7 was, maakte de fout onzichtbaar. */
    assert.equal(som(M.parlementair_per_vorm), M.parlementair);
    assert.equal(som(M.individueel_per_type), M.individueel_type);
  });

  test('de individuele telling is GEEN deel van de driedeling en wordt zo benoemd', () => {
    /* Een omgevingsvergunning staat óók in een lokaal blad. Zou deze telling
       bij de partitie worden opgeteld, dan telt dit product records dubbel. */
    assert.ok(M.individueel_type <= M.lokaal_blad + M.landelijk_blad);
    const f3 = FILTERS.find((f) => f.code === 'F3');
    assert.match(f3.gemeten, /overlapt met de lokale bladen/);
  });

  test('de identifier-meting kan niet meer records tellen dan er zijn', () => {
    assert.ok(M.met_identifier <= M.totaal);
    assert.ok(M.unieke_identifier <= M.met_identifier);
  });

  test('de landelijke records staan bij naam, zodat de 3 na te zoeken is', () => {
    assert.equal(M.landelijke_records.length, M.landelijk_blad);
    for (const id of M.landelijke_records) assert.match(id, /^[a-z]+-\d{4}-\d+$/);
  });

  test('de vluchtigheid staat er gemeten bij en niet als bewering', () => {
    /* Eén dag minder venster is één record minder. Dat is het bewijs ÍN het
       product dat deze telling een open populatie beschrijft; zonder dat
       bewijs leest een afwijkende hermeting als een fout. */
    const d = M.venster_gesloten_dag_eerder;
    assert.ok(d.tot < M.venster.tot);
    assert.ok(d.totaal <= M.totaal, 'een korter venster kan niet meer records tellen');
  });

  test('de gemeten-teksten worden UIT de meting opgebouwd en zijn niet ingetypt', () => {
    /* DE KERNTOETS. Geef `gemetenTeksten` een andere meting en de getallen in
       de uitvoer moeten meeveranderen. Een hardgecodeerde tekst haalt dit
       niet, en dat is precies de fout die hier is gerepareerd. */
    const nep = {
      ...M,
      gemeten_op: '2030-01-02',
      venster: { vanaf: '2029-01-01', tot: '2029-12-31' },
      hermeet_met: 'node nep.mjs',
      totaal: 999,
      lokaal_blad: 900,
      landelijk_blad: 90,
      parlementair: 9,
      met_identifier: 998,
      unieke_identifier: 997,
      individueel_type: 111,
      parlementair_per_vorm: { Kamerstuk: 9 },
      individueel_per_type: { omgevingsvergunning: 111 },
      landelijke_records: ['stcrt-2029-1'],
    };
    const t = gemetenTeksten(nep);
    assert.match(t.F1, /900 van de 999/);
    assert.match(t.F1, /90 in een landelijk \(stcrt-2029-1\)/);
    assert.match(t.F2, /9 van de 999 waren parlementair: 9× Kamerstuk/);
    assert.match(t.F3, /111 van de 999/);
    assert.match(t.F7, /998 van de 999/);
    assert.match(t.F7, /997 daarvan waren uniek/);
    for (const k of ['F1', 'F2', 'F3', 'F6', 'F7']) {
      assert.match(t[k], /2030-01-02/, `${k} draagt de meetdatum niet mee`);
      assert.match(t[k], /node nep\.mjs/, `${k} draagt het hermeetcommando niet mee`);
      /* En het OUDE getal mag er nergens meer in zitten. */
      assert.ok(!t[k].includes('105'), `${k} houdt een getal van de echte meting vast`);
    }
  });

  test('geen filter draagt een eigen, losse versie van de meting', () => {
    /* Zonder deze toets kan iemand een `gemeten`-veld met de hand bijwerken en
       staat het getal wéér op twee plekken. */
    const afgeleid = gemetenTeksten();
    for (const f of FILTERS) {
      if (afgeleid[f.code]) assert.equal(f.gemeten, afgeleid[f.code], `${f.code} is ingetypt`);
    }
  });

  test('elke gemeten-tekst is naspeurbaar: een datum of een publicatie-id erin', () => {
    for (const f of FILTERS) {
      const ok = /\d{4}-\d{2}-\d{2}/.test(f.gemeten) || /\b[a-z]+-\d{4}-\d+\b/.test(f.gemeten);
      assert.ok(ok, `${f.code} noemt getallen zonder datum of bron-id: ${f.gemeten}`);
    }
  });

  test('het getal 96 staat nergens meer als populatietelling', () => {
    /* De letterlijke regressie. 96 was de vastlegging die niet meer
       reproduceerde; zij mag niet terugsluipen in een tekst die het product
       afdrukt. */
    for (const f of FILTERS) {
      assert.ok(!/\b96\b/.test(f.gemeten), `${f.code} draagt het verouderde getal 96`);
    }
  });

  test('bronmeting en relevantiemeting spreken over dezelfde meetdag', () => {
    assert.equal(GEMETEN_OP, RELEVANTIEMETING.gemeten_op);
    const sru = BRONMETING.find((b) => b.sleutel === 'koop_sru');
    assert.ok(sru.waarom.includes(String(M.totaal)), 'de bronmeting noemt een ander totaal');
    /* HET OUDE GETAL MAG HIER WÉL STAAN, maar alleen GELABELD als wat het is.
       Een verouderde telling verzwijgen is óók een vorm van onnaspeurbaarheid:
       een lezer die 96 ergens anders tegenkomt, hoort hier te kunnen vinden dat
       het is vervangen en waardoor. Wat niet mag, is 96 als huidige telling. */
    if (/\b96\b/.test(sru.waarom)) {
      assert.match(sru.waarom, /eerder vastgelegd op 96/,
        '96 staat in de bronmeting zonder te zeggen dat het de oude vastlegging is');
    }
    /* De hermeting staat apart van `verzoeken`, zodat het meetmoment van de
       eerste meting herleidbaar blijft. */
    assert.ok(sru.hermeting.verzoeken > 0);
    assert.match(sru.hermeting.gewijzigd, /96/, 'het verschil met de oude vastlegging is niet benoemd');
    /* De belasting van de bron hoort geteld te worden, ook die van de
       hermeting, en ook de misgrepen daarin. */
    assert.ok(sru.waarom.includes(String(sru.hermeting.verzoeken)),
      'de verzoeken van de hermeting staan niet in de afgedrukte verantwoording');
  });

  test('de hermeting rekent met DEZELFDE lijsten als de filters, offline getoetst', () => {
    /* Zou de hermeting een eigen kopie van LOKALE_BLADEN gebruiken, dan meet
       zij iets anders dan de filters doen en bewijst zij niets. Deze toets
       raakt het netwerk niet. */
    const u = splits([
      { id: 'gmb-2026-1', blad: 'Gemeenteblad', type: 'beleidsregel' },
      { id: 'stcrt-2026-2', blad: 'Staatscourant', type: 'besluit' },
      { id: 'kst-2026-3', blad: 'Kamerstuk', type: 'Kamerstuk' },
      { id: 'prb-2026-4', blad: 'Provinciaal blad', type: 'omgevingsvergunning' },
      { id: 'gmb-2026-1', blad: 'Gemeenteblad', type: 'beleidsregel' },
    ]);
    assert.equal(u.totaal, 5);
    assert.equal(u.lokaal_blad, 3);
    assert.equal(u.landelijk_blad, 1);
    assert.equal(u.parlementair, 1);
    assert.equal(u.individueel_type, 1);
    assert.equal(u.met_identifier, 5);
    assert.equal(u.unieke_identifier, 4, 'het dubbele id hoort één keer te tellen');
    assert.deepEqual(u.landelijke_records, ['stcrt-2026-2']);
  });

  test('het kopcommentaar van relevantie.mjs loopt niet achter op de meting', () => {
    /* HET VERHAAL OVER DE DRIFT STAAT IN PROZA, en proza veroudert stil. Deze
       toets eist dat de twee getallen waarop dat verhaal rust — de telling en
       die van één dag eerder — ook werkelijk de getallen uit de constante
       zijn. Wie de meting bijwerkt zonder de kop, krijgt hier bericht. */
    const bron = readFileSync(join(HIER, '..', 'relevantie.mjs'), 'utf8');
    const kop = bron.slice(0, bron.indexOf('========== */'));
    assert.ok(kop.includes(String(M.totaal)),
      `de kop noemt het huidige totaal ${M.totaal} niet`);
    assert.ok(kop.includes(String(M.venster_gesloten_dag_eerder.totaal)),
      'de kop noemt de telling van één dag eerder niet, dus de drift is niet onderbouwd');
    /* En de kop moet zeggen dat de oorzaak NIET is vastgesteld. Een vermoeden
       dat als verklaring wordt opgeschreven, is hoe dit product zijn gezag
       verliest. */
    assert.match(kop, /NIET vastgesteld/);
  });

  test('oogst.mjs houdt geen tweede exemplaar van de telling', () => {
    /* De telling stond eerder óók in dit kopcommentaar. Eén plek, en de rest
       verwijst — anders is de reparatie binnen een maand ongedaan. */
    const bron = readFileSync(join(HIER, '..', 'oogst.mjs'), 'utf8');
    const kop = bron.slice(0, bron.indexOf('========== */'));
    for (const n of [M.totaal, M.lokaal_blad, 96]) {
      assert.ok(!new RegExp(`\\b${n}\\b`).test(kop),
        `het kopcommentaar van oogst.mjs draagt de telling ${n}; verwijs naar RELEVANTIEMETING`);
    }
    assert.match(kop, /RELEVANTIEMETING/, 'oogst.mjs verwijst niet naar de ene meting');
  });

  test('de hermeting leest numberOfRecords en de velden uit een echte respons', () => {
    /* Op de fixture, niet op het netwerk: de lezer van het hermeetscript moet
       bewijsbaar dezelfde vorm aankunnen als de adapter. */
    assert.equal(telling(GEMENGD), ontleed(GEMENGD).totaal);
    const v = velden(GEMENGD);
    assert.equal(v.length, RECORDS.length);
    assert.deepEqual(v.map((x) => x.id), RECORDS.map((x) => x.publicatie_id));
    assert.deepEqual(v.map((x) => x.blad), RECORDS.map((x) => x.publicatienaam));
  });
});

describe('de filters op een lege en een volledig afgewezen lijst', () => {
  test('een LEGE lijst geeft een uitkomst met reden en geen fout', () => {
    const u = filter([]);
    assert.equal(u.aangeboden, 0);
    assert.deepEqual(u.door, []);
    assert.match(u.waarom_leeg, /geen records op/);
  });

  test('een lijst die helemaal wordt afgewezen draagt ook een reden', () => {
    const u = filter([{ publicatienaam: 'Gemeenteblad', titel: 'Volgordelijst transportcapaciteit', type: 'beleidsregel' }]);
    assert.deepEqual(u.door, []);
    assert.match(u.waarom_leeg, /bleef er na de filters geen over/);
  });
});

/* ============================================================ BESLUITTEKST */
describe('haalBesluittekst() — html naar tekst, en wat er een storing is', () => {
  test('leest de echte manifestatie en levert de tekst', async () => {
    tekstStub();
    const u = await haalBesluittekst('https://repository.overheid.nl/frbr/officielepublicaties/stcrt/2026/stcrt-2026-35262/1/html/stcrt-2026-35262.html');
    assert.equal(u.status, STATUS.GEMETEN);
    assert.ok(u.waarde.lengte > 2000);
    assert.match(u.waarde.tekst, /aangeslotenen met een grote aansluiting/);
    assert.match(u.mag.licentie, /CC0/);
  });

  test('een ANTWOORD DAT GEEN HTML IS wordt FOUT en geen lege tekst', async () => {
    _zetTekstHaalVoorTests(async () => ({ ok: true, status: 200, ct: 'application/json', body: '{"onderhoud":true}' }));
    const u = await haalBesluittekst('https://repository.overheid.nl/x.html');
    assert.equal(u.status, STATUS.FOUT);
    assert.match(u.waarom, /in plaats van html/);
  });

  test('een te korte tekst wordt FOUT — een foutpagina is geen besluit', async () => {
    _zetTekstHaalVoorTests(async () => HTMLOK('<html><body>Niet gevonden</body></html>'));
    const u = await haalBesluittekst('https://repository.overheid.nl/x.html');
    assert.equal(u.status, STATUS.FOUT);
    assert.match(u.waarom, new RegExp(`ondergrens van ${MINIMUM_TEKSTLENGTE}`));
  });

  test('HTTP 500 wordt FOUT en niet stil', async () => {
    _zetTekstHaalVoorTests(async () => ({ ok: false, status: 500 }));
    assert.equal((await haalBesluittekst('https://repository.overheid.nl/x.html')).status, STATUS.FOUT);
  });

  test('een niet-https adres wordt geweigerd zonder netwerkverzoek', async () => {
    let geroepen = 0;
    _zetTekstHaalVoorTests(async () => { geroepen += 1; return HTMLOK('x'); });
    const u = await haalBesluittekst('http://repository.overheid.nl/x.html');
    assert.equal(u.status, STATUS.FOUT);
    assert.equal(geroepen, 0);
  });

  test('naarPlatteTekst haalt script en style ERUIT voordat de tags vallen', () => {
    /* Anders belandt scriptinhoud als zin in de besluittekst, en dan kan poort
       B5 een citaat bevestigen dat uit JavaScript komt. */
    const t = naarPlatteTekst('<p>Het besluit</p><script>var x = "een verzonnen citaat uit een script";</script><style>p{color:red}</style>');
    assert.equal(t, 'Het besluit');
    assert.ok(!t.includes('verzonnen citaat'));
  });

  test('naarPlatteTekst ontdoet &amp; als LAATSTE, via ontXml uit de adapter', () => {
    assert.equal(naarPlatteTekst('<p>&amp;lt;script&amp;gt;</p>'), '&lt;script&gt;');
    assert.equal(naarPlatteTekst('<p>Tennet &amp; GTS</p>'), 'Tennet & GTS');
  });
});

/* ================================================================== OOGST */
describe('oogst() — leeg is een uitkomst, kapot is een fout', () => {
  test('één vraag per bronhouder, met de gemeten creatornamen', async () => {
    const aanroepen = sruStub(XMLOK(GEMENGD));
    await haalRecords({ vanaf: '2026-09-01', tot: '2026-11-30' });
    assert.equal(aanroepen.length, BRONHOUDERS.length);
    for (const b of BRONHOUDERS) {
      assert.ok(aanroepen.some((u) => decodeURIComponent(u).includes(`dt.creator=="${b.creator}"`)), b.creator);
    }
  });

  test('DE ENERGIETERMEN STAAN IN DE VRAAG, niet alleen in filter F5', async () => {
    /* DE GEMETEN VAL DIE DEZE TEST VASTZET, en de ernstigste van deze map.
       Zonder `titelWoorden` zet `bouwQuery()` geen titelterm in de vraag, en
       dan haalt de oogst ALLE publicaties van een bronhouder op. Gemeten op
       30 november 2026: het ministerie publiceerde in september tot november
       184 stukken, waarvan 1 met een energieterm. Met maximum 100 viel die ene
       buiten de eerste pagina en miste het bulletin de enige landelijke
       regeling die in die periode werkelijk gold — zonder foutmelding. */
    const aanroepen = sruStub(XMLOK(LEEG_XML));
    await haalRecords({ vanaf: '2026-09-01', tot: '2026-11-30' });
    assert.equal(aanroepen.length, BRONHOUDERS.length);
    for (const url of aanroepen) {
      const vraag = decodeURIComponent(url);
      assert.match(vraag, /dt\.title any "/, 'elke vraag hoort een titelfilter te dragen');
      for (const term of ACM_ENERGIETERMEN) {
        assert.ok(vraag.includes(term), `${term} hoort in de vraag`);
      }
    }
  });

  test('EEN AFGEKAPTE OOGST IS EEN FOUT en geen oogst', async () => {
    /* De bron zegt 49 en levert 7. Dat is een eerste pagina. Een bulletin op
       een eerste pagina zegt "dit veranderde er" over een deel van de
       werkelijkheid. */
    sruStub(XMLOK(GEMENGD.replace(/<sru:numberOfRecords>\d+</, '<sru:numberOfRecords>49<')));
    const u = await oogst({ vanaf: '2026-10-01', tot: '2026-11-30', maximum: 7 });
    assert.equal(u.status, STATUS.FOUT);
    assert.match(u.waarom, /afgekapt/);
    assert.match(u.waarom, /49 publicaties/);
    assert.match(u.waarom, /een eerste pagina is geen oogst/);
  });

  test('NUL TREFFERS is ONBEKEND met een reden, en niet FOUT', async () => {
    /* DE TEST UIT DE OPDRACHT. Een stille maand is bij deze bron normaal:
       gemeten 3 landelijke energiepublicaties in twee maanden. */
    sruStub(XMLOK(LEEG_XML));
    const u = await oogst({ vanaf: '2026-09-01', tot: '2026-11-30' });
    assert.equal(u.status, STATUS.ONBEKEND);
    assert.equal(u.waarde, null);
    assert.match(u.waarom, /geen van de 2 bronhouders publiceerde/);
    assert.deepEqual(u.periode, { vanaf: '2026-09-01', tot: '2026-11-30' });
  });

  test('ALLES WEGGEFILTERD is ook ONBEKEND, met de filtercodes in de reden', async () => {
    const alleenLokaal = GEMENGD.replace(/Staatscourant/g, 'Gemeenteblad');
    sruStub(XMLOK(alleenLokaal));
    tekstStub();
    const u = await oogst({ vanaf: '2026-10-01', tot: '2026-11-30' });
    assert.equal(u.status, STATUS.ONBEKEND);
    assert.match(u.waarom, /bleef er na de filters geen over/);
    assert.match(u.waarom, /uitkomst en geen storing/);
  });

  test('EEN DIAGNOSE VAN DE BRON IS FOUT en nooit een lege oogst', async () => {
    /* De ernstigste val van deze bron: een afgewezen vraag komt met HTTP 200
       binnen. Zou dat als nul treffers aankomen, dan staat er "er is niets
       veranderd" terwijl het register de vraag nooit heeft beantwoord. */
    sruStub(XMLOK(DIAGNOSE_XML));
    const u = await oogst({ vanaf: '2026-10-01', tot: '2026-11-30' });
    assert.equal(u.status, STATUS.FOUT);
    assert.equal(u.waarde, null);
    assert.match(u.waarom, /Unsupported index/);
    assert.match(u.waarom, /niet beantwoord/);
  });

  test('ÉÉN falende bronhouder maakt de HELE oogst fout', async () => {
    /* Een deeloogst is niet te onderscheiden van een volledige oogst zodra hij
       ergens als lijst belandt. */
    let n = 0;
    _zetHaalVoorTests(async () => {
      n += 1;
      return n === 1 ? XMLOK(GEMENGD) : XMLOK(DIAGNOSE_XML);
    });
    const u = await oogst({ vanaf: '2026-10-01', tot: '2026-11-30' });
    assert.equal(u.status, STATUS.FOUT);
    assert.match(u.waarom, /Ministerie van Economische Zaken en Klimaat/);
  });

  test('de teksten worden ALLEEN gehaald voor wat de voorselectie haalde', async () => {
    /* De besparing staat in RELEVANTIEMETING, met haar meetdatum: op
       30 november 2026 ruim honderd publicaties tegen 3 landelijke. Wie eerst
       alle teksten haalt, doet dus ruim honderd verzoeken om er 3 te
       gebruiken. Geen getal in dit commentaar: zie relevantie.mjs. */
    sruStubPerBronhouder();
    const tekstAanroepen = tekstStub();
    const u = await oogst({ vanaf: '2026-10-01', tot: '2026-11-30' });
    assert.equal(u.status, STATUS.GEMETEN);
    assert.equal(tekstAanroepen.length, 3, 'drie landelijke records, dus drie tekstverzoeken');
    for (const a of tekstAanroepen) assert.match(a, /^https:\/\/repository\.overheid\.nl\//);
  });

  test('de naselectie gooit er met de tekst nog één uit', async () => {
    sruStubPerBronhouder();
    tekstStub();
    const u = await oogst({ vanaf: '2026-10-01', tot: '2026-11-30' });
    assert.equal(u.waarde.voorselectie.door.length, 3);
    assert.equal(u.waarde.naselectie.door.length, 2);
    assert.deepEqual(u.waarde.items.map((i) => i.publicatie_id), ['stcrt-2026-35262', 'stcrt-2026-37487']);
    for (const i of u.waarde.items) {
      assert.ok(i._bron_ophaal.tekst.length > 2000);
      assert.match(i._bron_ophaal.opgehaald, /^\d{4}-\d{2}-\d{2}$/);
    }
  });

  test('een onbereikbare TEKST verdwijnt niet stil maar met een reden', async () => {
    sruStubPerBronhouder();
    tekstStub({ alleen: ['stcrt-2026-35262'] });
    const u = await oogst({ vanaf: '2026-10-01', tot: '2026-11-30' });
    assert.equal(u.status, STATUS.GEMETEN);
    assert.equal(u.waarde.tekstfouten.length, 2);
    for (const f of u.waarde.tekstfouten) assert.ok(f.waarom && f.url, JSON.stringify(f));
    assert.deepEqual(u.waarde.items.map((i) => i.publicatie_id), ['stcrt-2026-35262']);
  });

  test('DEZELFDE PUBLICATIE UIT TWEE VRAGEN WORDT ÉÉN ITEM, en wordt geteld', async () => {
    /* DE FOUT DIE DEZE TEST VANGT, en die een stub aan het licht bracht in
       plaats van een review: één vraag per bronhouder betekent dat een
       publicatie die aan beide vragen voldoet twee keer terugkomt. Zonder
       ontdubbeling staat hij twee keer in het bulletin, en dat leest als twee
       wijzigingen. `sruStub` geeft elk antwoord aan elke vraag en bootst dat
       dus precies na. */
    sruStub(XMLOK(GEMENGD));
    tekstStub();
    const u = await oogst({ vanaf: '2026-10-01', tot: '2026-11-30' });
    assert.equal(u.status, STATUS.GEMETEN);
    assert.deepEqual(u.waarde.items.map((i) => i.publicatie_id), ['stcrt-2026-35262', 'stcrt-2026-37487']);
    /* De dubbelen zijn niet stil weggelaten; ze zijn geteld. */
    assert.equal(u.waarde.dubbel.length, 7);
    assert.ok(u.waarde.dubbel.every((d) => d.id && d.creator), JSON.stringify(u.waarde.dubbel));
  });

  test('een record ZONDER publicatie-id wordt afgewezen door F7 en krijgt GEEN tekst van een ander', async () => {
    /* DE GEMETEN VAL DIE DEZE TEST HEEFT GEVONDEN. Hier stond eerst de
       verwachting dat zo'n record gewoon zou doorgaan. Het ging ook door — en
       de oogst sleutelde zijn teksten op publicatie-id, zodat DRIE records
       zonder id naar dezelfde sleutel `undefined` schreven en het laatste
       besluit zijn tekst aan de twee andere gaf. Elk citaat in zo'n vertaling
       wordt dan tegen de verkeerde bron bevestigd en poort B5 zegt groen.

       Twee onafhankelijke reparaties staan nu in de code, en beide worden hier
       getoetst: F7 wijst het record af, en de teksten zijn gesleuteld op het
       ophaaladres, dat per record uniek is. */
    const zonderId = GEMENGD.replace(/<dcterms:identifier>[^<]*<\/dcterms:identifier>/g, '');
    sruStub(XMLOK(zonderId));
    tekstStub();
    const u = await oogst({ vanaf: '2026-10-01', tot: '2026-11-30' });
    assert.equal(u.status, STATUS.ONBEKEND);
    assert.match(u.waarom, /bleef er na de filters geen over/);
    assert.ok(
      u.voorselectie.afgewezen.every((a) => a.afwijzingen.some((x) => x.code === 'F7')),
      'elk record zonder id hoort op F7 te vallen'
    );
    assert.equal(u.waarde, null, 'er komt geen itemlijst uit, dus er kan ook niets verwisseld zijn');
  });

  test('de teksten zijn gesleuteld op het OPHAALADRES en niet op de publicatie-id', async () => {
    /* De tweede helft van de val hierboven, los getoetst zodat zij blijft
       staan als F7 ooit verdwijnt. Twee records zonder id, met verschillende
       adressen: elk hoort zijn eigen tekst te krijgen. */
    sruStubPerBronhouder();
    const geleverd = {};
    _zetTekstHaalVoorTests(async (url) => {
      const m = String(url).match(/(stcrt-\d{4}-\d+)\.html$/);
      geleverd[url] = m[1];
      return HTMLOK(HTML(m[1]));
    });
    const u = await oogst({ vanaf: '2026-10-01', tot: '2026-11-30' });
    assert.equal(u.status, STATUS.GEMETEN);
    for (const it of u.waarde.items) {
      /* Het adres in `_bron_ophaal` is het adres dat voor DIT record is
         opgehaald, en de tekst erachter komt uit dat adres. */
      assert.equal(geleverd[it._bron_ophaal.url], it.publicatie_id);
      assert.ok(it.besluittekst.length > 2000);
    }
  });
});
