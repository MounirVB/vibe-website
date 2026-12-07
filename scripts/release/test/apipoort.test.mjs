/* ============================================================================
   DE API-CONFIGURATIE VAN DE AANVRAAGPAGINA — regressietoetsen bij bevinding 9
   ----------------------------------------------------------------------------
   HET FAALSCENARIO DAT HIER WORDT VASTGEPIND, gemeten op 3 december 2026:

     een bezoeker opent de aanvraagpagina van het UITGELEVERDE artefact op de
     STATISCHE host, typt een geldig adres, en krijgt te horen dat zijn adres
     niet is teruggevonden — terwijl er in werkelijkheid geen API op die origin
     staat. `aanvraag/aanvraag.js` viel terug op de lege tekenreeks voor zijn
     API-adres, de statische host gaf 404 met `text/html`, en de laatste tak
     van de zoekfunctie had geen voorwaarde.

   WAAROM DEZE TOETS EEN ECHTE BROWSER EN EEN ECHT ARTEFACT GEBRUIKT. Een
   eenheidstoets op een nagemaakte `fetch` zou dit defect NIET hebben gezien:
   de oorzaak zit in het verschil tussen de origin van de PAGINA en de origin
   van de API, en dat verschil bestaat alleen als de pagina echt ergens wordt
   geserveerd. Lokaal zet `scripts/dev-server.mjs` beide lagen op één origin;
   daar is de lege terugval de JUISTE waarde en slaagt elke bestaande reis.
   Daarom: het gebouwde artefact, een statische host zonder API, Chrome.

   ZONDER BROWSER WORDT ER NIETS GROEN GEMELD. De browsertoetsen slaan dan
   over met de reden erbij; de bron- en artefacttoetsen draaien door.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

import {
  KEURGEVALLEN, SOORT, VEREISTE_HOSTS, ZELFDE_ORIGIN,
  dubbeleSleutels, keurApiBasis, kiesApiBasis, leesConfiguratie, vervangConfiguratie,
} from '../../seo/lib/apibasis.mjs';
import {
  FIXTURE_VRAAG, apiStub, bouwArtefact, dodePoort, keurArtefactConfiguratie,
  keurVoorkant, reizen, statischeHost,
} from '../apipoort.mjs';
import { vindBrowser } from '../../rapport/pdf.mjs';

/* DE VERBODEN UITSPRAAK, uit twee stukken samengesteld.
   Reden: een repository-brede zoekopdracht naar deze zin hoort precies één
   treffer te geven — de pagina zelf. Een toets die de zin letterlijk draagt,
   wordt zelf een tweede treffer en daarmee een valse grond om te denken dat
   de zin op meer plekken staat. De vergelijking hieronder gaat tegen de
   GERENDERDE paginatekst, nooit tegen een bronbestand. */
const ADRESUITSPRAAK = ['Dit adres is niet', 'teruggevonden'].join(' ');

/* ====================================================== 1 · de keuring zelf */

describe('keurApiBasis onderscheidt ontbrekend, ongeldig en geldig', () => {
  for (const geval of KEURGEVALLEN) {
    test(`${JSON.stringify(geval.waarde)} is ${geval.soort}`, () => {
      const uit = keurApiBasis(geval.waarde);
      assert.equal(uit.soort, geval.soort, uit.reden);
      assert.equal(uit.geldig, geval.soort === SOORT.ZELFDE_ORIGIN || geval.soort === SOORT.ABSOLUTE_ORIGIN);
    });
  }

  test('de lege tekenreeks is ONTBREEKT en niet een keuze voor dezelfde origin', () => {
    /* Dit is het defect in één regel: `(window.VIBE_API || '')` las de lege
       tekenreeks als "dezelfde origin". Die lezing is hier onmogelijk. */
    const leeg = keurApiBasis('');
    assert.equal(leeg.soort, SOORT.ONTBREEKT);
    assert.equal(leeg.geldig, false);
    assert.notEqual(leeg.soort, SOORT.ZELFDE_ORIGIN);
    assert.equal(keurApiBasis(ZELFDE_ORIGIN).soort, SOORT.ZELFDE_ORIGIN);
  });

  test('0, false, null en undefined zijn vier verschillende dingen', () => {
    assert.equal(keurApiBasis(0).soort, SOORT.ONGELDIG);
    assert.equal(keurApiBasis(false).soort, SOORT.ONGELDIG);
    assert.equal(keurApiBasis(null).soort, SOORT.ONTBREEKT);
    assert.equal(keurApiBasis(undefined).soort, SOORT.ONTBREEKT);
  });

  test('een host die constructor of __proto__ heet levert geen functie op', () => {
    for (const naam of ['constructor', '__proto__', 'toString']) {
      const uit = kiesApiBasis(naam, {});
      assert.equal(uit.soort, SOORT.ONBEKENDE_HOST, `${naam} gaf ${uit.soort}`);
      assert.equal(uit.geldig, false);
    }
  });

  test('een onbekende host is iets anders dan een lege waarde', () => {
    assert.equal(kiesApiBasis('elders.test', { 'hier.test': ZELFDE_ORIGIN }).soort, SOORT.ONBEKENDE_HOST);
    assert.equal(kiesApiBasis('hier.test', { 'hier.test': '' }).soort, SOORT.ONTBREEKT);
  });
});

/* ================================================= 2 · het artefact zelf */

const artefact = bouwArtefact();
process.on('exit', () => { try { rmSync(artefact, { recursive: true, force: true }); } catch { /* laat staan */ } });

describe('het UITGELEVERDE artefact draagt de API-configuratie', () => {
  test('de aanvraagpagina in het artefact draagt een leesbare configuratietabel', () => {
    const cfg = keurArtefactConfiguratie(artefact);
    assert.deepEqual(cfg.hard, [], cfg.hard.join(' · '));
    assert.ok(cfg.gelezen?.aanwezig, 'het configuratieblok staat niet in het artefact');
    assert.ok(cfg.gelezen?.tabel, `de tabel is niet te lezen: ${cfg.gelezen?.reden}`);
  });

  test('de lokale en testomgeving hebben een GELDIGE API-basis in het artefact', () => {
    const cfg = keurArtefactConfiguratie(artefact);
    const loopback = (cfg.regels || []).filter((r) => ['127.0.0.1', 'localhost', '[::1]'].includes(r.host));
    assert.ok(loopback.length > 0, 'geen enkele loopbackhost staat in de configuratietabel');
    for (const r of loopback) assert.ok(r.geldig, `${r.host}: ${r.reden}`);
  });

  test('elke productiehost staat in de tabel; een lege waarde daar is een hostingbesluit', () => {
    const cfg = keurArtefactConfiguratie(artefact);
    for (const host of VEREISTE_HOSTS) {
      const r = (cfg.regels || []).find((x) => x.host === host);
      assert.ok(r, `${host} staat niet in de configuratietabel van het artefact`);
      /* De WAARDE mag ontbreken — dat is V9 en een directiebesluit. Wat niet
         mag, is een ONGELDIGE waarde: dat is een typefout in deze repository. */
      assert.notEqual(r.soort, SOORT.ONGELDIG, `${host}: ${r.reden}`);
    }
  });

  test('de voorkant in het artefact spreekt alleen op uitkomst GEEN over het adres', () => {
    const uit = keurVoorkant(artefact);
    assert.deepEqual(uit.bevindingen, [], uit.bevindingen.join(' · '));
    assert.ok(uit.wording, 'de adresmelding is niet uit het artefact te lezen');
  });
});

/* ========================================== 3 · de reis in een echte browser */

const browser = vindBrowser();
const stub = browser ? await apiStub() : null;

/**
 * Bouwt de opstellingen en doet de reizen in ÉÉN Chrome. Alles gebeurt
 * hierboven de toetsen, zodat acht reizen niet acht keer een browser kosten.
 * Een fout wordt bewaard en in elke toets opnieuw gemeld: een toets die
 * stilletjes overslaat omdat de opstelling niet lukte, meet niets.
 */
const reis = await (async () => {
  if (!browser) return { over: 'geen Chrome, Chromium of Edge gevonden' };
  const cfg = keurArtefactConfiguratie(artefact);
  const hosts = [];
  try {
    /* HET ARTEFACT ZOALS HET WORDT UITGELEVERD, op een statische host zonder
       API. Dit is letterlijk het gemeten faalscenario: de pagina en de
       bezoeker zijn echt, de API bestaat niet op die origin. */
    const zoalsGeleverd = await statischeHost(artefact);
    hosts.push(zoalsGeleverd);
    const gevallen = [{ naam: 'zoals geleverd, statische host zonder API', basis: zoalsGeleverd.url, vraag: FIXTURE_VRAAG, meetKeuring: true }];

    /* DE LOKALE OPSTELLING, zoals `scripts/dev-server.mjs` haar neerzet: de
       statische site én de API op ÉÉN origin. Het artefact zoals geleverd,
       geen vervangen blok. Deze reis moet blijven slagen — een reparatie die
       de ontwikkelomgeving kapot maakt, is geen reparatie. */
    const eenOrigin = await statischeHost(artefact, { metApi: true });
    hosts.push(eenOrigin);
    gevallen.push({ naam: 'zoals geleverd, één origin met API', basis: eenOrigin.url, vraag: FIXTURE_VRAAG });

    /* De drie overige gevallen die §11 eist. Zij vragen een ANDERE
       configuratie dan het artefact draagt, dus het blok wordt per host
       vervangen — in het antwoord van de host, niet in een bestand. */
    const varianten = [
      { naam: 'ontbrekende configuratie', tabel: { 'www.vibeenergy.nl': ZELFDE_ORIGIN } },
      { naam: 'ongeldige configuratie', tabel: { '127.0.0.1': 'niet-een-url' } },
      { naam: 'onbereikbare API-origin', tabel: { '127.0.0.1': `http://127.0.0.1:${await dodePoort()}` } },
      { naam: 'geldige API-origin', tabel: { '127.0.0.1': stub.url } },
    ];
    /* EEN VARIANT DIE NIET OP TE ZETTEN IS, MAG DE EERSTE REIS NIET
       AFBREKEN. Op code zonder configuratieblok valt er niets te vervangen —
       en precies dán moet de eerste reis juist draaien, want dat is het
       faalscenario. De opzetfout wordt per variant bewaard. */
    const opzetfouten = {};
    for (const v of varianten) {
      const html = vervangConfiguratie(cfg.html || '', v.tabel);
      if (html === null) {
        opzetfouten[v.naam] = 'het artefact draagt geen configuratieblok dat te vervangen is';
        continue;
      }
      const host = await statischeHost(artefact, { overschrijf: { '/aanvraag/index.html': html } });
      hosts.push(host);
      gevallen.push({ naam: v.naam, basis: host.url, vraag: FIXTURE_VRAAG });
    }

    const metingen = await reizen(gevallen, { browser });
    return { metingen, opzetfouten, fout: null, over: null };
  } catch (e) {
    return { metingen: [], opzetfouten: {}, fout: String(e?.message || e), over: null };
  } finally {
    for (const h of hosts) await h.sluit();
    if (stub) await stub.sluit();
  }
})();

function meting(naam) {
  const opzet = (reis.opzetfouten || {})[naam];
  assert.equal(opzet, undefined, `de opstelling "${naam}" kon niet worden opgezet: ${opzet}`);
  const m = (reis.metingen || []).find((x) => x.naam === naam);
  assert.ok(m, `de reis "${naam}" is niet gedraaid`);
  return m;
}

describe('de reis over het artefact op een statische host zonder API', () => {
  test('een technische 404 wordt NOOIT als een fout van de bezoeker gepresenteerd', (t) => {
    if (reis.over) { t.skip(`NIET GEMETEN — ${reis.over}`); return; }
    assert.equal(reis.fout, null, `de opstelling mislukte: ${reis.fout}`);
    const m = meting('zoals geleverd, statische host zonder API');

    /* DE KERN. Op de oude code stond hier de uitspraak over het adres van de
       bezoeker, met klasse is-fout, en was de console leeg. */
    assert.ok(
      !m.na.paginatekst.includes(ADRESUITSPRAAK),
      `de pagina zegt dat het adres van de bezoeker niet bestaat, terwijl de API 404 gaf: ${JSON.stringify(m.na.melding)}`
    );
    assert.ok(m.na.melding, 'er staat helemaal geen melding; dan weet de bezoeker niets');
    assert.equal(m.na.aard, 'techniek', `de melding is van aard ${m.na.aard}: ${JSON.stringify(m.na.melding)}`);
    assert.equal(m.na.stap, 'locatie', 'de reis hoort niet door te lopen zonder bevestigd adres');
  });

  test('de pagina meldt de technische oorzaak in de console', (t) => {
    if (reis.over) { t.skip(`NIET GEMETEN — ${reis.over}`); return; }
    const m = meting('zoals geleverd, statische host zonder API');
    assert.ok(
      m.console.some((r) => /aanvraag/i.test(r)),
      `geen enkele consoleregel noemt de oorzaak; gemeten: ${JSON.stringify(m.console)}`
    );
  });

  test('de lokale opstelling met beide lagen op één origin blijft slagen', (t) => {
    if (reis.over) { t.skip(`NIET GEMETEN — ${reis.over}`); return; }
    const m = meting('zoals geleverd, één origin met API');
    /* Dit is de situatie van `scripts/dev-server.mjs`, en de reden dat geen
       enkele bestaande poort het defect kon zien. Zij moet werken ZONDER dat
       er een API-origin wordt geconfigureerd: `zelfde-origin` is hier juist. */
    assert.equal(m.na.configuratie?.soort, 'zelfde-origin');
    assert.equal(m.na.basis, '/api/public/site');
    assert.equal(m.na.stap, 'object', `de reis bleef op ${m.na.stap} staan: ${JSON.stringify(m.na.melding)}`);
    assert.match(m.na.objectAdres, /Toetsstraat 1/);
  });

  test('het verzoek ging echt naar de statische host en gaf echt geen JSON', (t) => {
    if (reis.over) { t.skip(`NIET GEMETEN — ${reis.over}`); return; }
    const m = meting('zoals geleverd, statische host zonder API');
    const antwoord = m.netwerk.find((n) => n.fase === 'antwoord');
    assert.ok(antwoord, `geen antwoord op ${JSON.stringify(m.netwerk)}`);
    assert.equal(antwoord.status, 404);
    assert.match(String(antwoord.type), /text\/html/);
  });
});

describe('ontbrekende, ongeldige en onbereikbare configuratie', () => {
  for (const naam of ['ontbrekende configuratie', 'ongeldige configuratie']) {
    test(`${naam}: de reis start niet en zegt niets over een adres`, (t) => {
      if (reis.over) { t.skip(`NIET GEMETEN — ${reis.over}`); return; }
      assert.equal(reis.fout, null, `de opstelling mislukte: ${reis.fout}`);
      const m = meting(naam);
      assert.equal(m.voor.aard, 'techniek', 'bij het laden hoort er al een technische melding te staan');
      assert.equal(m.voor.knopDicht, true, 'de zoekknop hoort dicht te zijn');
      assert.ok(!m.na.paginatekst.includes(ADRESUITSPRAAK), 'de pagina spreekt over het adres van de bezoeker');
      assert.equal(m.na.stap, 'locatie');
    });
  }

  test('onbereikbare API-origin: de reis start wél, het zoeken meldt techniek', (t) => {
    if (reis.over) { t.skip(`NIET GEMETEN — ${reis.over}`); return; }
    const m = meting('onbereikbare API-origin');
    /* Het verschil met ONTBREEKT: de configuratie is GELDIG, dus de pagina
       mag starten. Pas het verzoek mislukt, en dat is een andere melding. */
    assert.equal(m.voor.aard, null, 'een geldige configuratie hoort de reis niet te grendelen');
    assert.equal(m.na.aard, 'techniek', `na het zoeken: ${JSON.stringify(m.na.melding)}`);
    assert.ok(!m.na.paginatekst.includes(ADRESUITSPRAAK), 'de pagina spreekt over het adres van de bezoeker');
  });

  test('geldige API-origin: dezelfde vraag komt door naar de objectstap', (t) => {
    if (reis.over) { t.skip(`NIET GEMETEN — ${reis.over}`); return; }
    const m = meting('geldige API-origin');
    /* DE TEGENPROEF. Zonder deze toets zou "er komt nooit een adresmelding"
       ook waar zijn als de pagina helemaal niets meer deed. */
    assert.equal(m.na.stap, 'object', `de reis bleef op ${m.na.stap} staan: ${JSON.stringify(m.na.melding)}`);
    assert.equal(m.na.melding, '', `er staat een melding terwijl de API antwoordde: ${JSON.stringify(m.na.melding)}`);
    assert.match(m.na.objectAdres, /Toetsstraat 1/);
  });
});

describe('de keuring in de pagina loopt niet uit de pas met de module', () => {
  test('beide exemplaren geven per geval hetzelfde oordeel', (t) => {
    if (reis.over) { t.skip(`NIET GEMETEN — ${reis.over}`); return; }
    const m = (reis.metingen || []).find((x) => x.keuringen);
    assert.ok(m?.keuringen, 'de meethaak window.VIBE_AANVRAAG gaf geen keuringen terug');
    assert.equal(m.keuringen.length, KEURGEVALLEN.length);
    const afwijkend = m.keuringen.filter((k) => k.gemeten !== k.verwacht);
    assert.deepEqual(
      afwijkend, [],
      afwijkend.map((a) => `${JSON.stringify(a.waarde)}: pagina=${a.gemeten} module=${a.verwacht}`).join(' · ')
    );
  });
});

describe('de configuratie is te lezen zoals de browser haar leest', () => {
  test('leesConfiguratie vindt niets in een pagina zonder blok', () => {
    const uit = leesConfiguratie('<!doctype html><html><body></body></html>');
    assert.equal(uit.aanwezig, false);
    assert.equal(uit.tabel, null);
    assert.match(uit.reden, /staat niet in de pagina/);
  });

  test('een blok met onleesbare JSON is een fout en geen lege tabel', () => {
    const uit = leesConfiguratie('<script id="vibe-api-configuratie" type="application/json">{ kapot </script>');
    assert.equal(uit.aanwezig, true);
    assert.equal(uit.tabel, null);
    assert.match(uit.reden, /geen geldige JSON/);
  });

  test('een lijst in plaats van een tabel is geen configuratie', () => {
    const uit = leesConfiguratie('<script id="vibe-api-configuratie" type="application/json">["x"]</script>');
    assert.equal(uit.tabel, null);
    assert.match(uit.reden, /hostnaam naar API-basis/);
  });

  test('dezelfde host twee keer is een fout en geen stille laatste-wint', () => {
    /* In een objectliteral WINT DE LAATSTE sleutel. Deze repository heeft dat
       al een keer gekost: 21 blokken droegen twee statussleutels, 20 keer
       gunstiger. Zou dat hier gebeuren, dan zou een productiewaarde stil door
       een oudere regel kunnen worden overschreven. */
    const uit = leesConfiguratie(
      '<script id="vibe-api-configuratie" type="application/json">'
      + '{"www.example.test":"https://api.example.test","www.example.test":null}</script>'
    );
    assert.equal(uit.aanwezig, true);
    assert.equal(uit.tabel, null, 'een tabel met een dubbele host hoort niet bruikbaar te zijn');
    assert.match(uit.reden, /meer dan één keer/);
  });

  test('een dubbele sleutel in een GENESTE waarde telt niet mee', () => {
    /* Anders zou de controle een eigen valse melding kunnen maken op diepte 2,
       waar de tabel niets heeft staan. */
    assert.deepEqual(dubbeleSleutels('{"a":{"x":1,"x":2},"b":2}'), []);
    assert.deepEqual(dubbeleSleutels('{"a":1,"a":2}'), ['a']);
    assert.deepEqual(dubbeleSleutels('{"a:b":1,"c":2}'), []);
  });
});
