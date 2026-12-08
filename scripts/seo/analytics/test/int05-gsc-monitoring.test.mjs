/* ============================================================================
   INT-05 — DE ECHTE GSC-EXPORT, HET GA4-CONTRACT EN DE MONITORING VAN §28
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETSEN BESTAAN, en wat zij NIET doen.

   Zij toetsen geen AANTALLEN en geen VINDPLAATSEN. Een toets die vastlegt dat
   er zeventien metingen zijn of dat een bestand op regel 42 iets zegt, houdt op
   een dag de reparatie tegen die hij moest bewaken. Wat hier wordt getoetst is
   telkens een EIGENSCHAP:

     · een lezer die een gemeten naam niet herkent, is een lezer die zijn eigen
       meting niet kan lezen;
     · een ONTBREKENDE meting die als nul verschijnt, is een verzinsel;
     · een testadapter die een andere vorm geeft dan de API, maakt groene
       toetsen op code die tegen de echte API omvalt;
     · een afgedrukte sleutelwaarde is onomkeerbaar.

   DE LIJST VAN §28 WORDT UIT DE OPDRACHT GELEZEN en niet hier herhaald. Zou de
   directie een achttiende meting toevoegen, dan hoort deze toets rood te
   worden — en dat kan alleen als zij de paragraaf zelf leest.

   GEEN ENKELE TOETS HIER RAAKT HET NETWERK. `maakGscAdapter()` en
   `maakGa4Adapter()` leveren de gemeten vorm zonder verbinding.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import {
  API_VELDNAMEN, BASIS, CSV_KOPREGEL, MAATSOORT, MERKKLASSE, MERKVORMEN, RIJGRENS_PER_VRAAG,
  haalAlleRijen, keurRijvorm, leesDienstaccount, maakGscAdapter, meetEchteExport, merkklasse,
  metingZonderRijen, naarCsv, periode, splitsNaarMerk, vraagPrestaties, vraagToken,
} from '../gsc-api.mjs';
import {
  HERKOMST, KOLOMHERKOMST, KOLOMNAMEN, herkomstOverzicht, herkomstVanKolom, leesPrestatieExport,
} from '../prestatie-export.mjs';
import {
  AANGEVRAAGDE_VELDEN, DE_ENE_HANDELING, METHODE, VERWACHTE_VORM,
  keurAntwoordvorm, maakGa4Adapter, naarCsv as ga4NaarCsv, standVanGa4, vraagRapport,
} from '../ga4.mjs';
import {
  BRON, GEKWALIFICEERD_VANAF, METINGEN, ONTBREEKT, keurMonitoring, meetMonitoring,
} from '../monitoring.mjs';
import { laadOpslag } from '../keten.mjs';
import { GESPREK } from '../../../../api/rapport/niveaus.js';
import { STATUS } from '../../../../api/rapport/opslag.js';

const WORTEL_REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const OPDRACHT = join(WORTEL_REPO, 'docs', 'strategisch-dossier', '04-opdracht-final-activation.md');

/* Een dienstaccountsleutel voor de toetsen. GEEN ECHTE SLEUTEL: een vers
   gegenereerd RSA-paar, zodat het ondertekenen echt wordt uitgevoerd zonder dat
   er ergens een geheim in de boom staat. */
async function toetssleutel() {
  const { generateKeyPairSync } = await import('node:crypto');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return {
    client_email: 'toets@vibe-toets.iam.gserviceaccount.com',
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    project_id: 'vibe-toets',
  };
}

async function metOpslag(fn) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-int05-mon-'));
  try {
    const opslag = await laadOpslag(map);
    return await fn({ map, opslag });
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
}

/**
 * Een rapportage in de opslag. `geleverd` en `crm` worden met werkBij gezet,
 * precies zoals api/rapport/index.js dat na de mail en de CRM-registratie doet.
 */
function legAan(opslag, {
  herkomst_url = '/netcongestie', gesprek = GESPREK.GEGEVENS_ONTVANGEN,
  geleverd = null, crm = null, mislukt = false, bedrag = null,
} = {}) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, {
    vastgoedtype: 'kantoorpand', rol: 'eigenaar', plaats: 'Arnhem',
    kwalificatie: { heeft_zonnepanelen: false }, herkomst_url,
  });
  if (!mislukt) {
    opslag.bewaarResultaat(id, {
      rapport: {
        rapport_id: id, status: 'GEREED', dataversie: 'dv1-toets', titel: 'Toets',
        modules: [{ naam: 'Dak', sleutel: 'dak', status: 'GEREED' }],
      },
    });
  } else {
    opslag.markeerMislukt(id, 'de toets wil een mislukte generatie');
  }
  const op = (n) => new Date(Date.UTC(2026, 11, 3, 10, n)).toISOString();
  const historie = [{ op: op(0), naar: GESPREK.RAPPORTAGE_VERSTREKT, door: 'de keten' }];
  if (gesprek !== GESPREK.RAPPORTAGE_VERSTREKT) historie.push({ op: op(2), naar: gesprek, door: 'toets' });
  opslag.werkBij(id, {
    ...(geleverd ? { geleverd } : {}),
    ...(crm ? { crm } : {}),
    dossier: {
      rapport_id: id,
      gesprek,
      niveau: 1,
      gegevens: {
        aansluiting: '3x80A', transportvermogen_kw: 250, jaarverbruik_kwh: 480000,
      },
      versies: {}, uploads: [], businesscase: null,
      ...(bedrag !== null ? { uitkomst: { soort: 'GEWONNEN', opdrachtwaarde_excl: bedrag, op: op(8) } } : {}),
      toegewezen_aan: null, vervolgactie: null,
      historie,
    },
  });
  return id;
}

/* ==========================================================================
   DE ECHTE SEARCH CONSOLE-EXPORT
   ======================================================================== */
describe('de gemeten vorm van de Search Console-API', () => {
  test('een rij ZONDER dimensie draagt geen `keys` — en dat is de rij met het totaal', () => {
    assert.ok(!API_VELDNAMEN.rij_zonder_dimensie.includes('keys'),
      'De dimensieloze rij is op 5 december 2026 gemeten ZONDER `keys`. Doen: laat dat zo staan. '
      + 'Code die rij.keys[0] leest zonder dit te weten, valt om op juist de rij die het '
      + 'gezaghebbende totaal draagt.');
    assert.ok(API_VELDNAMEN.rij_met_dimensie.includes('keys'),
      'Een rij MET dimensie draagt wel `keys`; zonder dat veld is er niets om de maat aan op te hangen.');
    for (const maat of ['clicks', 'impressions', 'ctr', 'position']) {
      assert.ok(API_VELDNAMEN.rij_zonder_dimensie.includes(maat));
      assert.ok(API_VELDNAMEN.rij_met_dimensie.includes(maat));
    }
  });

  test('ctr staat als BREUK vastgelegd en niet als percentage', () => {
    assert.equal(MAATSOORT.ctr.soort, 'BREUK_0_TOT_1',
      'Doen: houd ctr een breuk. GEMETEN: ctr 0.1484... bij 84 klikken en 566 vertoningen. Wie hem '
      + 'als percentage leest, rapporteert 0,15% waar 14,8% staat.');
    assert.equal(MAATSOORT.ctr.optelbaar, false);
    assert.equal(MAATSOORT.position.optelbaar, false,
      'Een gemiddelde positie is niet optelbaar; optellen geeft een getal dat niets betekent.');
  });

  test('keurRijvorm WEIGERT een onbekende vorm en noemt de gevonden sleutels', () => {
    const u = keurRijvorm({ keys: ['/x'], clicks: 1, impressions: 2, ctr: 0.5 }, { metDimensie: true });
    assert.equal(u.ok, false,
      'Doen: weiger een rij die een gemeten veld mist. Stil doorrekenen op een halve rij levert een '
      + 'getal dat niemand kan narekenen.');
    assert.match(u.waarom, /position/,
      'De weigering moet het MISSENDE veld noemen; anders weet de lezer niet wat hij moet nakijken.');
    const v = keurRijvorm({ keys: ['/x'], clicks: 1, impressions: 2, ctr: 0.5, position: 3, nieuw: 9 }, { metDimensie: true });
    assert.equal(v.ok, false,
      'Doen: weiger ook een rij met een ONBEKEND veld erbij. Een nieuw veld kan betekenen dat de API '
      + 'iets anders is gaan leveren, en dan is de afbeelding niet meer te vertrouwen.');
  });

  test('keurRijvorm aanvaardt de gemeten vorm in beide varianten', () => {
    assert.equal(keurRijvorm({ keys: ['/x'], clicks: 1, impressions: 2, ctr: 0.5, position: 3 }, { metDimensie: true }).ok, true);
    assert.equal(keurRijvorm({ clicks: 1, impressions: 2, ctr: 0.5, position: 3 }, { metDimensie: false }).ok, true);
  });
});

describe('het bladeren is een meting en geen aanname', () => {
  test('een laatste antwoord dat NIET vol is, maakt de telling volledig', async () => {
    const rijen = [{ dimensie: '/a', clicks: 1, impressions: 10, ctr: 0.1, position: 2 }];
    const { fetchImpl } = maakGscAdapter({ perVraag: new Map([['page', { rijen }]]) });
    const u = await haalAlleRijen({
      token: 't', property: 'sc-domain:toets', dimensions: ['page'], rowLimit: 5,
      startDate: '2026-11-05', endDate: '2026-12-02', fetchImpl,
    });
    assert.equal(u.ok, true);
    assert.equal(u.volledig, true,
      'Doen: zet volledig pas waar zodra een antwoord minder rijen draagt dan gevraagd. Dat is het '
      + 'enige bewijs dat er niets achterbleef.');
    assert.equal(u.rijen.length, rijen.length);
  });

  test('een antwoord dat elke keer VOL is, levert geen volledige telling maar een ONDERGRENS', async () => {
    const rijen = Array.from({ length: 12 }, (_, i) => ({
      dimensie: `/p${i}`, clicks: 1, impressions: 10, ctr: 0.1, position: 2,
    }));
    const { fetchImpl } = maakGscAdapter({ perVraag: new Map([['page', { rijen }]]) });
    const u = await haalAlleRijen({
      token: 't', property: 'sc-domain:toets', dimensions: ['page'], rowLimit: 2, maxVragen: 3,
      startDate: '2026-11-05', endDate: '2026-12-02', fetchImpl,
    });
    assert.equal(u.volledig, false,
      'Doen: met een volle laatste pagina is er geen bewijs dat de lijst op is. Volledig melden zou '
      + 'een afgekapte telling tot totaal promoveren.');
    assert.match(u.waarom, /ONDERGRENS/,
      'De reden hoort het woord ONDERGRENS te dragen; dat is het label dat de rest van deze laag leest.');
  });
});

describe('branded en non-branded — drie klassen en nooit twee', () => {
  test('een lege zoekvraag is ONBEKEND en belandt niet bij non-branded', () => {
    assert.equal(merkklasse('').klasse, MERKKLASSE.ONBEKEND,
      'Doen: een onleesbare zoekvraag is ONBEKEND. Hem bij non-branded zetten zou het non-branded '
      + 'cijfer verhogen met iets waarvan niemand weet wat het is.');
    assert.ok(merkklasse('').waarom, 'ONBEKEND zonder reden leest als een vergeten geval.');
    assert.equal(merkklasse(null).klasse, MERKKLASSE.ONBEKEND);
  });

  test('een merkvorm is BRANDED en de rest is NON_BRANDED', () => {
    for (const m of MERKVORMEN) {
      assert.equal(merkklasse(m).klasse, MERKKLASSE.BRANDED,
        `"${m}" staat in MERKVORMEN en hoort BRANDED te zijn.`);
      assert.equal(merkklasse(`${m} netcongestie`).klasse, MERKKLASSE.BRANDED,
        'Een zoekvraag met het merk EN een onderwerp is nog steeds branded.');
    }
    assert.equal(merkklasse('batterij bedrijfspand').klasse, MERKKLASSE.NON_BRANDED);
  });

  test('splitsNaarMerk telt per klasse en mengt ze niet', () => {
    const u = splitsNaarMerk([
      { keys: ['vibe energy'], clicks: 10, impressions: 20 },
      { keys: ['netcongestie oplossen'], clicks: 1, impressions: 300 },
      { keys: [''], clicks: 0, impressions: 5 },
    ]);
    assert.equal(u[MERKKLASSE.BRANDED].klikken, 10);
    assert.equal(u[MERKKLASSE.NON_BRANDED].vertoningen, 300);
    assert.equal(u[MERKKLASSE.ONBEKEND].zoekvragen, 1,
      'Doen: houd de onbekende rijen apart zichtbaar. Een onbekende rij die in geen enkele kolom '
      + 'opduikt, is stil weggevallen.');
  });
});

describe('de echte export is leesbaar door de bestaande lezer', () => {
  test('naarCsv() levert een bestand dat leesPrestatieExport() als GSC-pagina-export leest', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-int05-csv-'));
    try {
      const pad = join(map, 'echt.csv');
      writeFileSync(pad, naarCsv([
        { keys: ['https://www.vibeenergy.nl/'], clicks: 84, impressions: 566, ctr: 0.1484, position: 5.67 },
        { keys: ['https://www.vibeenergy.nl/netcongestie'], clicks: 3, impressions: 211, ctr: 0.014, position: 18.2 },
      ]));
      const u = leesPrestatieExport(pad);
      assert.equal(u.ok, true,
        `De lezer weigerde zijn eigen gemeten kopregel: ${u.weigering ?? ''}. Doen: dit is de kern van `
        + 'de reparatie. Een laag die een echte export ophaalt en hem daarna niet kan lezen, heeft de '
        + 'kolomnamen niet gemeten maar alleen opgeschreven.');
      assert.equal(u.bron, 'SEARCH_CONSOLE');
      assert.equal(u.profiel, 'gsc-prestaties-paginas');
      assert.equal(u.aantal_paginas, 2);
      const totaal = u.rijen.reduce((s, p) => s + p.vertoningen, 0);
      assert.equal(totaal, 777, 'De vertoningen horen door te komen zoals ze in de rijen stonden.');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('elke GEMETEN API-naam staat ook in KOLOMNAMEN — anders leest de lezer zijn eigen meting niet', () => {
    for (const [veld, namen] of Object.entries(KOLOMHERKOMST.gemeten_api)) {
      assert.ok(Array.isArray(KOLOMNAMEN[veld]),
        `KOLOMHERKOMST noemt veld "${veld}" en KOLOMNAMEN kent het niet. Doen: houd de twee lijsten `
        + 'op dezelfde velden; een gemeten naam onder een onbekend veld doet niets.');
      for (const n of namen) {
        assert.ok(KOLOMNAMEN[veld].includes(n),
          `"${n}" is GEMETEN als API-naam voor ${veld} maar staat niet in KOLOMNAMEN. Doen: zet hem `
          + 'erbij. Dit is de val die deze toets moet vangen: een gemeten naam die de lezer weigert.');
      }
    }
    /* EN DE KOPREGEL VAN DE CSV-SCHRIJVER HOORT BIJ DIE GEMETEN NAMEN. */
    for (const kop of CSV_KOPREGEL) {
      const velden = Object.entries(KOLOMHERKOMST.gemeten_api)
        .filter(([, namen]) => namen.includes(kop));
      assert.ok(velden.length === 1,
        `De CSV-schrijver schrijft "${kop}" en dat is geen GEMETEN API-naam. Doen: schrijf alleen `
        + 'namen die werkelijk uit het antwoord komen; een zelfbedachte kopregel maakt een CSV die '
        + 'niemand anders herkent.');
    }
  });
});

describe('de herkomst van een kolomnaam is drietallig', () => {
  test('GEMETEN, INFERRED en null — en null is geen van beide', () => {
    assert.equal(herkomstVanKolom('klikken', 'clicks'), HERKOMST.GEMETEN,
      '"clicks" is in het echte antwoord gemeten.');
    assert.equal(herkomstVanKolom('klikken', 'klikken'), HERKOMST.INFERRED,
      'De Nederlandse interfacenaam is NIET gemeten: de API geeft veldnamen, geen kopregel.');
    assert.equal(herkomstVanKolom('klikken', 'kliksels'), null,
      'Doen: geef null voor een naam die nergens staat. INFERRED zou betekenen dat iemand hem heeft '
      + 'afgeleid, en dat heeft niemand gedaan.');
  });

  test('geen enkele GA4-naam draagt een gemeten stempel', () => {
    for (const veld of ['sessies', 'gebruikers', 'weergaven', 'betrokken_sessies', 'conversies', 'gebeurtenissen', 'kanaal']) {
      for (const n of KOLOMNAMEN[veld]) {
        assert.equal(herkomstVanKolom(veld, n), HERKOMST.INFERRED,
          `"${n}" (${veld}) draagt een gemeten stempel terwijl de GA4-kant HTTP 403 geeft. Doen: haal `
          + 'die stempel weg. Een gemeten stempel op een niet-gemeten naam is precies het verzinsel '
          + 'dat §28 verbiedt.');
      }
    }
  });

  test('het overzicht noemt zijn eigen meetwijze en drukt geen aantal als eis af', () => {
    const o = herkomstOverzicht();
    assert.ok(o.hoe.length > 40, 'Doen: noem HOE er is gemeten; een stempel zonder wijze is een bewering.');
    assert.equal(o.gemeten_op, KOLOMHERKOMST.gemeten_op);
    assert.ok(o.velden.every((v) => v.namen === v.gemeten + v.inferred),
      'Elke naam is gemeten of inferred; een derde bak bestaat niet in dit overzicht.');
  });
});

describe('er gaat geen sleutel en geen token de uitvoer in', () => {
  test('leesDienstaccount geeft het DOMEIN en nooit het adres of de sleutel', async () => {
    const s = await toetssleutel();
    const d = leesDienstaccount({ omgeving: { INTEL_GCS_SLEUTEL: JSON.stringify(s) } });
    assert.equal(d.ok, true);
    assert.equal(d.domein, 'vibe-toets.iam.gserviceaccount.com');
    const afdruk = JSON.stringify({ ...d, sleutel: undefined });
    assert.ok(!afdruk.includes('PRIVATE KEY'),
      'Doen: houd de sleutel uit elk afdrukbaar veld. Een geheim dat ergens half wordt afgedrukt, '
      + 'staat daarna in een logbestand.');
  });

  test('de volledige meting bevat geen sleutel en geen token, ook niet in een foutveld', async () => {
    const s = await toetssleutel();
    const { fetchImpl } = maakGscAdapter({
      properties: [{ siteUrl: 'sc-domain:toets', permissionLevel: 'siteFullUser' }],
      perVraag: new Map([
        ['geen', { rijen: [{ dimensie: null, clicks: 5, impressions: 100, ctr: 0.05, position: 9 }] }],
        ['page', { rijen: [{ dimensie: '/a', clicks: 5, impressions: 100, ctr: 0.05, position: 9 }] }],
        ['query', { rijen: [{ dimensie: 'vibe energy', clicks: 5, impressions: 100, ctr: 0.05, position: 9 }] }],
      ]),
    });
    const m = await meetEchteExport({
      omgeving: { INTEL_GCS_SLEUTEL: JSON.stringify(s), INTEL_GSC_SITE_URL: 'sc-domain:toets' },
      fetchImpl,
    });
    assert.equal(m.gelukt, true, m.waarom ?? '');
    const afdruk = JSON.stringify(m);
    assert.ok(!afdruk.includes('PRIVATE KEY'), 'de meting draagt de private sleutel');
    assert.ok(!afdruk.includes('test-token-geen-echte-sleutel'), 'de meting draagt het toegangstoken');
    assert.equal(m.sleutelwaarde_afgedrukt, false);
    assert.equal(metingZonderRijen(m).rijen, undefined,
      'Doen: laat de rijen uit het vastgelegde bestand. data/ staat op het publieke web.');
    assert.equal(metingZonderRijen(m).rijen_vastgelegd, false);
    assert.ok(metingZonderRijen(m).waarom_geen_rijen,
      'Een weggelaten veld zonder reden leest als een vergeten veld.');
  });
});

describe('de property wordt gelezen en niet gekozen', () => {
  test('meer dan één property zonder aanwijzing is een WEIGERING en geen gok', async () => {
    const s = await toetssleutel();
    const { fetchImpl } = maakGscAdapter({
      properties: [
        { siteUrl: 'sc-domain:een.nl', permissionLevel: 'siteFullUser' },
        { siteUrl: 'sc-domain:twee.nl', permissionLevel: 'siteOwner' },
      ],
    });
    const m = await meetEchteExport({ omgeving: { INTEL_GCS_SLEUTEL: JSON.stringify(s) }, fetchImpl });
    assert.equal(m.gelukt, false,
      'Doen: weiger. De verkeerde property geeft een leeg antwoord, en dat leest als "geen verkeer" '
      + 'in plaats van als "verkeerde identiteit".');
    assert.match(m.waarom, /geen data/,
      'De weigering hoort te zeggen WAAROM het gevaarlijk is, niet alleen DAT het niet kan.');
  });

  test('een aangewezen property die het account niet heeft, wordt niet stil vervangen', async () => {
    const s = await toetssleutel();
    const { fetchImpl } = maakGscAdapter({
      properties: [{ siteUrl: 'sc-domain:echt.nl', permissionLevel: 'siteFullUser' }],
    });
    const m = await meetEchteExport({
      omgeving: { INTEL_GCS_SLEUTEL: JSON.stringify(s), INTEL_GSC_SITE_URL: 'sc-domain:fout.nl' },
      fetchImpl,
    });
    assert.equal(m.gelukt, false);
    assert.match(m.waarom, /niet een andere gekozen|staat niet in/,
      'Doen: val niet terug op de enige property die er wel is. Dan meet iemand stil een andere site.');
  });

  test('de periode eindigt niet vandaag, en die marge staat als KEUZE in de uitkomst', () => {
    const p = periode({ dagen: 28, nu: Date.UTC(2026, 11, 5) });
    assert.ok(p.endDate < '2026-12-05',
      'Doen: houd de marge. Search Console levert de laatste dagen onvolledig aan, en een periode tot '
      + 'vandaag leest in een maandvergelijking als een daling.');
    assert.equal(p.eindverschuiving_dagen > 0, true);
  });
});

/* ==========================================================================
   HET GA4-CONTRACT (G-1940069e)
   ======================================================================== */
describe('het GA4-contract draagt een client, een methodenaam en een testadapter', () => {
  test('de methodenaam en het pad staan er MET hun herkomst, en die zegt niet-gemeten', () => {
    assert.equal(METHODE.naam, 'properties.runReport');
    assert.match(METHODE.herkomst, /NIET in deze sessie tegen de API gemeten/,
      'Doen: houd de herkomst eerlijk. Een pad dat als gemeten wordt gepresenteerd, stuurt de lezer '
      + 'bij een 404 naar de autorisatie in plaats van naar de naam.');
    assert.equal(AANGEVRAAGDE_VELDEN.stempel.startsWith('AANVRAAG'), true);
  });

  test('de aangevraagde dimensies dragen de kanaalgroep — zonder haar is elke verkeerskolom leeg', () => {
    assert.ok(AANGEVRAAGDE_VELDEN.dimensies.some((d) => /channel/i.test(d)),
      'Doen: vraag de kanaalgroep mee. prestatie-export.mjs levert ONTBREEKT voor een GA4-export '
      + 'zonder kanaalkolom, dus een aanvraag zonder deze dimensie geeft een rapport met lege '
      + 'verkeerskolommen — technisch goed en commercieel waardeloos.');
  });

  test('vraagRapport leest de kolomnamen UIT het antwoord en niet uit het bestand', async () => {
    const eigen = { dimensies: ['landingPage', 'anderNaam'], maten: ['sessions', 'nogEenMaat'] };
    const { fetchImpl } = maakGa4Adapter({
      dimensies: eigen.dimensies, maten: eigen.maten,
      rijen: [{ dimensies: ['/netcongestie', 'Organic Search'], maten: [318, 9] }],
    });
    const u = await vraagRapport({
      token: 't', propertyId: '123', startDate: '2026-11-05', endDate: '2026-12-02', fetchImpl,
    });
    assert.equal(u.ok, true, u.waarom ?? '');
    assert.deepEqual(u.kolommen.dimensies, eigen.dimensies,
      'Doen: neem de namen uit dimensionHeaders over. Zou hier de lijst uit het bestand staan, dan '
      + 'blijven de GA4-namen ook na een echte aanroep aangenomen in plaats van gemeten.');
    assert.match(u.kolommen.herkomst, /GEMETEN/);
    assert.equal(u.rijen.length, 1);
  });

  test('de CSV-kopregel volgt het antwoord, niet het bestand', () => {
    const csv = ga4NaarCsv({
      kolommen: { dimensies: ['eenNieuweNaam'], maten: ['eenNieuweMaat'] },
      rijen: [{ dimensies: ['/x'], maten: ['7'] }],
    });
    assert.equal(csv.split('\n')[0], 'eenNieuweNaam,eenNieuweMaat',
      'Doen: schrijf de namen die de API gaf. Dat is wat INFERRED naar GEMETEN brengt zodra de '
      + 'schakelaar om is, zonder dat hier iets verandert.');
  });

  test('keurAntwoordvorm weigert een onleesbaar antwoord en aanvaardt NUL rijen', () => {
    const slecht = keurAntwoordvorm({ dimensionHeaders: [], rows: [] });
    assert.equal(slecht.ok, false,
      'Doen: weiger een antwoord zonder metricHeaders; dan is er geen maat om te lezen.');
    assert.match(slecht.waarom, /metricHeaders/);
    const leeg = keurAntwoordvorm({ dimensionHeaders: [], metricHeaders: [] });
    assert.equal(leeg.ok, true,
      'Doen: aanvaard een antwoord zonder `rows`. Een periode zonder verkeer is een MEETWAARDE en '
      + 'geen vormfout; hem weigeren zou "er was niets" veranderen in "we weten het niet".');
    assert.ok(VERWACHTE_VORM.stempel.startsWith('VERWACHTING'));
  });

  test('een afwijkende vorm komt als weigering terug en niet als getal', async () => {
    const { fetchImpl } = maakGa4Adapter({ vorm: { iets: 'anders' } });
    const u = await vraagRapport({
      token: 't', propertyId: '123', startDate: '2026-11-05', endDate: '2026-12-02', fetchImpl,
    });
    assert.equal(u.ok, false);
    assert.equal(u.rijen.length, 0,
      'Doen: geef geen enkele rij terug bij een onbekende vorm. Een half gelezen antwoord is erger '
      + 'dan geen antwoord.');
  });

  test('de stand van GA4 is drietallig en de ene handeling is geïsoleerd', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-int05-ga4-'));
    try {
      const pad = join(map, 'geen.json');
      const zonder = standVanGa4({ pad });
      assert.equal(zonder.stand, null,
        'Doen: null betekent NIET GEMETEN. false zou zeggen dat de API heeft geweigerd, en dat is '
        + 'iets anders dan dat er geen meting is.');
      assert.ok(zonder.waarom);

      writeFileSync(pad, JSON.stringify({
        google_toegang: { gemeten_op: '2026-12-05', ga4: { token_status: 200, accountsummaries_status: 403, reden: 'uit' } },
      }));
      const weigert = standVanGa4({ pad });
      assert.equal(weigert.stand, false);
      assert.match(weigert.waarom, /SCHAKELAAR/,
        'Doen: noem het een schakelaar en geen ontbrekende toegang. De sleutel werkt; er valt niets '
        + 'aan te vragen.');
      assert.ok(weigert.handeling, 'Bij false hoort de handeling erbij te staan.');

      writeFileSync(pad, JSON.stringify({
        google_toegang: { gemeten_op: '2026-12-06', ga4: { token_status: 200, accountsummaries_status: 200 } },
      }));
      assert.equal(standVanGa4({ pad }).stand, true);
      assert.equal(standVanGa4({ pad }).handeling, null,
        'Zodra de API antwoordt, is er geen handeling meer — en dan hoort er ook geen te staan.');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('of project-id en projectnummer hetzelfde zijn, staat op NIET GEMETEN', () => {
    assert.equal(DE_ENE_HANDELING.zijn_die_hetzelfde, null,
      'Doen: houd dit op null. Het is niet opgevraagd, en een aangenomen "ja" stuurt iemand naar een '
      + 'project waar hij niets kan vinden.');
    assert.ok(DE_ENE_HANDELING.waarom_null);
    assert.match(DE_ENE_HANDELING.link_uit_de_foutmelding, /^https:\/\//);
    assert.equal(DE_ENE_HANDELING.onomkeerbaar, false);
  });
});

/* ==========================================================================
   DE MONITORING VAN §28
   ======================================================================== */
describe('de zeventien metingen komen uit §28 zelf', () => {
  test('elke bullet van §28 heeft een meting, en elke meting een bullet', () => {
    assert.ok(existsSync(OPDRACHT), `de opdracht staat niet op ${OPDRACHT}`);
    const tekst = readFileSync(OPDRACHT, 'utf8');
    const kop = tekst.indexOf('## 28.');
    assert.ok(kop > 0, 'Doen: de paragraaf §28 hoort in de opdracht te staan; zonder bron is deze lijst een bewering.');
    const na = tekst.indexOf('Gebruik bestaande analytics', kop);
    assert.ok(na > kop);
    const bullets = tekst.slice(kop, na).split('\n')
      .filter((r) => r.startsWith('- '))
      .map((r) => r.slice(2).replace(/\.$/, '').trim());

    const namen = METINGEN.map((m) => m.naam);
    for (const b of bullets) {
      assert.ok(namen.includes(b),
        `§28 vraagt "${b}" en METINGEN draagt die naam niet. Doen: neem hem op met zijn bron en zijn `
        + 'berekening. Een gevraagde meting die niet in de lijst staat, wordt niet gemeten en ook '
        + 'niet gemist.');
    }
    for (const n of namen) {
      assert.ok(bullets.includes(n),
        `METINGEN draagt "${n}" en §28 vraagt dat niet. Doen: haal hem eruit of toon waar de `
        + 'directie hem vraagt.');
    }
  });

  test('elke meting noemt haar bron en haar berekening', () => {
    for (const m of METINGEN) {
      assert.ok(Object.values(BRON).includes(m.bron), `${m.sleutel} draagt een onbekende bron`);
      assert.ok(m.hoe && m.hoe.length > 30,
        `${m.sleutel} mist een berekening. Doen: schrijf hem op. "Reproduceerbaar" in §28 betekent `
        + 'dat iemand anders hetzelfde getal kan narekenen.');
      assert.ok(['VERKEER', 'TRECHTER', 'GELD'].includes(m.soort));
    }
    const sleutels = METINGEN.map((m) => m.sleutel);
    assert.equal(new Set(sleutels).size, sleutels.length, 'een dubbele sleutel verbergt een meting');
  });
});

describe('zonder bron staat een meting op NIET GEMETEN en nooit op nul', () => {
  test('zonder opslag en zonder GSC-meting is geen enkele waarde een getal', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-int05-leeg-'));
    try {
      const u = await meetMonitoring({ opslag: null, gscPad: map, ga4Pad: join(map, 'niets.json') });
      for (const m of u.metingen) {
        assert.equal(m.waarde, ONTBREEKT,
          `${m.sleutel} draagt ${JSON.stringify(m.waarde)} terwijl er geen bron is. Doen: ONTBREEKT. `
          + 'Dit is de eis van §28 in haar scherpste vorm — een nul in een trechter leest als "dit '
          + 'werkt niet" en een nul in een omzetkolom als "er is niets verkocht".');
        assert.ok(m.waarom_ontbreekt, `${m.sleutel} staat op ONTBREEKT zonder reden`);
      }
      assert.equal(u.gemeten, 0);
      assert.equal(u.poort.rood, false,
        'Een lege monitoring is niet fout; zij is leeg met redenen. De poort hoort groen te zijn.');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('de poort wordt ROOD op een getal zonder bron, op een nul in verkeer en op een nul in geld', () => {
    const basis = (over) => ({ metingen: METINGEN.map((m) => ({ ...m, waarde: ONTBREEKT, stand: 'NIET GEMETEN', waarom_ontbreekt: 'toets', bron_bewijs: null, ...(over[m.sleutel] ?? {}) })) });

    const zonderBron = keurMonitoring(basis({ organische_impressies: { waarde: 1200, bron_bewijs: null, waarom_ontbreekt: null } }));
    assert.ok(zonderBron.bevindingen.some((b) => b.code === 'M01'),
      'Doen: wees rood op een getal zonder bronbewijs. Wat niet na te lopen is, mag geen getal zijn.');

    const nulVerkeer = keurMonitoring(basis({ organische_impressies: { waarde: 0, bron_bewijs: { bestand: 'x' }, waarom_ontbreekt: null } }));
    assert.ok(nulVerkeer.bevindingen.some((b) => b.code === 'M05'),
      'Doen: wees rood op een nul in een verkeerskolom. Search Console levert geen nulrijen, dus die '
      + 'nul kan daar niet uit komen.');

    const nulGeld = keurMonitoring(basis({ omzet: { waarde: 0, bron_bewijs: { opslag: 'x' }, waarom_ontbreekt: null } }));
    assert.ok(nulGeld.bevindingen.some((b) => b.code === 'M06'),
      'Doen: wees rood op nul euro omzet. Dat is een uitspraak over de markt en mag alleen uit een '
      + 'vastgelegd bedrag komen.');

    const zonderReden = keurMonitoring(basis({ omzet: { waarde: ONTBREEKT, waarom_ontbreekt: null } }));
    assert.ok(zonderReden.bevindingen.some((b) => b.code === 'M02'),
      'Doen: wees rood op ONTBREEKT zonder reden. Zonder reden leest het als een vergeten veld, en '
      + 'dan gaat iemand hem vullen.');

    const nullWaarde = keurMonitoring(basis({ omzet: { waarde: null, waarom_ontbreekt: null } }));
    assert.ok(nullWaarde.bevindingen.some((b) => b.code === 'M03'),
      'Doen: wees rood op null. Dat leest in een rapport als leeg en in een berekening als nul.');

    const vreemde = keurMonitoring({ metingen: [...basis({}).metingen, { sleutel: 'iets_anders', waarde: ONTBREEKT, waarom_ontbreekt: 'x' }] });
    assert.ok(vreemde.bevindingen.some((b) => b.code === 'M07'),
      'Doen: wees rood op een meting die §28 niet vraagt. De lijst hoort aan de paragraaf gebonden te '
      + 'blijven en niet te groeien met wat er toevallig te meten valt.');
  });
});

describe('met een opslag is de trechter gemeten — en de verstrekking is niet de generatie', () => {
  test('de drie trechterfeiten worden apart geteld en nooit opgeteld', async () => {
    await metOpslag(async ({ map, opslag }) => {
      /* Drie rapportages met opzettelijk verschillende uitkomsten. */
      legAan(opslag, { geleverd: '2026-12-01T10:00:00.000Z', crm: { ok: true, id: 'x1', adapter: 'test' } });
      legAan(opslag, { crm: { ok: false, id: null, adapter: 'test' } });
      legAan(opslag, { mislukt: true });

      const tmp = mkdtempSync(join(tmpdir(), 'vibe-int05-geen-gsc-'));
      try {
        const u = await meetMonitoring({ opslag: map, gscPad: tmp, ga4Pad: join(tmp, 'niets.json') });
        const v = (s) => u.metingen.find((m) => m.sleutel === s);

        assert.equal(v('gestarte_rapportageaanvragen').waarde, 3);
        assert.equal(v('gestarte_rapportageaanvragen').ondergrens, true,
          'Doen: label deze telling als ONDERGRENS. Een bezoeker die het formulier wegklikt laat geen '
          + 'record achter, dus "gestart" is hiermee niet volledig gemeten.');

        assert.equal(v('succesvolle_rapportagegeneratie').waarde, 2,
          `Doen: tel alleen status ${STATUS.GEREED}. Een mislukte generatie is geen rapportage.`);
        assert.equal(v('rapportageverstrekking').waarde, 1,
          'Doen: tel het veld `geleverd`. DIT IS DE REGRESSIE: zonder dat veld in de ketenmeting is '
          + 'deze telling 0 terwijl er een rapportage IS uitgegaan — en een 0 hier leest als "er is '
          + 'niets verstrekt".');
        assert.notEqual(v('rapportageverstrekking').waarde, v('succesvolle_rapportagegeneratie').waarde,
          'Generatie en verstrekking zijn twee feiten; deze opstelling is er juist op gebouwd dat ze '
          + 'verschillen.');

        assert.equal(v('crm_leads').waarde, 1,
          'Doen: tel crm.ok === true. DIT IS DE TWEEDE HELFT VAN DE REGRESSIE: zonder het crm-veld in '
          + 'de ketenmeting is dit 0 terwijl er een lead is geregistreerd.');
        assert.equal(v('crm_leads').echte_crm_leads, 0,
          'Doen: houd de testadapter apart. Een pijplijn die alleen uit de testadapter komt, is geen '
          + 'commerciële pijplijn, en een totaal dat dat verzwijgt is misleidend.');
        assert.ok(v('crm_leads').per_adapter.test >= 1);

        assert.equal(u.poort.rood, false, JSON.stringify(u.poort.bevindingen, null, 1));
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  test('omzet staat op NIET GEMETEN zolang geen gewonnen dossier een bedrag draagt', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { gesprek: GESPREK.GEGEVENS_ONTVANGEN });
      const tmp = mkdtempSync(join(tmpdir(), 'vibe-int05-omzet-'));
      try {
        const u = await meetMonitoring({ opslag: map, gscPad: tmp, ga4Pad: join(tmp, 'niets.json') });
        const omzet = u.metingen.find((m) => m.sleutel === 'omzet');
        assert.equal(omzet.waarde, ONTBREEKT,
          'Doen: ONTBREEKT en geen 0. Nul euro is een uitspraak over de markt; "geen bedrag '
          + 'vastgelegd" is een uitspraak over de administratie.');
        assert.match(omzet.waarom_ontbreekt, /niet nul|onwaar/);
        assert.equal(u.metingen.find((m) => m.sleutel === 'gewonnen_opdrachten').waarde, 0,
          'Een trechterTELLING mag wel 0 zijn: de opslag is volledig voor zichzelf, dus hier is nul '
          + 'een meetwaarde.');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  test('de kwalificatiedrempel ligt bij de handeling van de KLANT', async () => {
    assert.ok(GEKWALIFICEERD_VANAF.includes(GESPREK.GEGEVENS_ONTVANGEN));
    assert.ok(!GEKWALIFICEERD_VANAF.includes(GESPREK.UITGENODIGD_VOOR_GEGEVENS),
      'Doen: laat de uitnodiging buiten de drempel. Kwalificatie die afgaat op onze eigen handeling '
      + 'meet de verkoper en niet de markt.');
    assert.ok(!GEKWALIFICEERD_VANAF.includes(GESPREK.AFGEWEZEN));

    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { gesprek: GESPREK.UITGENODIGD_VOOR_GEGEVENS });
      legAan(opslag, { gesprek: GESPREK.GEGEVENS_ONTVANGEN });
      const tmp = mkdtempSync(join(tmpdir(), 'vibe-int05-kwal-'));
      try {
        const u = await meetMonitoring({ opslag: map, gscPad: tmp, ga4Pad: join(tmp, 'niets.json') });
        assert.equal(u.metingen.find((m) => m.sleutel === 'gekwalificeerde_leads').waarde, 1);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  test('de monitoring doet geen enkel netwerkverzoek — dat is wat reproduceerbaar betekent', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-int05-net-'));
    try {
      const echt = globalThis.fetch;
      let geroepen = 0;
      globalThis.fetch = async (...a) => { geroepen += 1; return echt(...a); };
      try {
        const u = await meetMonitoring({ opslag: null, gscPad: map, ga4Pad: join(map, 'niets.json') });
        assert.equal(geroepen, 0,
          'Doen: haal niets op. De monitoring leest een vastgelegde meting; een laag die zelf belt, '
          + 'geeft bij elke run een ander getal en is daarmee niet reproduceerbaar.');
        assert.equal(u.invoer.netwerkverzoeken, 0);
        assert.ok(u.invoer.ga4_meetstand !== undefined);
      } finally {
        globalThis.fetch = echt;
      }
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('de vastgelegde GSC-meting levert de verkeerskant, en de bron staat erbij', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-int05-gscm-'));
    try {
      writeFileSync(join(map, 'gsc-meting.json'), JSON.stringify({
        gelukt: true, property: 'sc-domain:toets',
        periode: { startDate: '2026-11-05', endDate: '2026-12-02', dagen: 28 },
        totaal: { klikken: 127, vertoningen: 14548, ctr: 0.0087, positie: 22.5, aggregatie: 'byProperty' },
        zoekvragen: {
          aantal: 821, volledig: true, waarom_ondergrens: 'zeldzame zoekvragen vallen weg',
          per_merk: {
            BRANDED: { klikken: 45, vertoningen: 114, zoekvragen: 2 },
            NON_BRANDED: { klikken: 2, vertoningen: 9219, zoekvragen: 819 },
            ONBEKEND: { klikken: 0, vertoningen: 0, zoekvragen: 0 },
          },
        },
      }));
      const u = await meetMonitoring({ opslag: null, gscPad: map, ga4Pad: join(map, 'niets.json') });
      const imp = u.metingen.find((m) => m.sleutel === 'organische_impressies');
      assert.equal(imp.waarde, 14548);
      assert.ok(imp.bron_bewijs.bestand, 'een getal zonder bronbestand is niet na te lopen');
      assert.equal(imp.bron_bewijs.aggregatie, 'byProperty');

      const nb = u.metingen.find((m) => m.sleutel === 'non_branded_zoekverkeer');
      assert.equal(nb.waarde, 9219);
      assert.equal(nb.ondergrens, true, 'Doen: label de non-branded som als ONDERGRENS.');

      const bez = u.metingen.find((m) => m.sleutel === 'organische_bezoekers');
      assert.equal(bez.waarde, ONTBREEKT,
        'Doen: vul bezoekers NOOIT met klikken. Dat is de makkelijkste manier om een geloofwaardig '
        + 'bezoekerscijfer te verzinnen.');
      assert.equal(bez.naastgelegen_meting.waarde, 127);
      assert.ok(bez.naastgelegen_meting.waarom_niet_hetzelfde);
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('een GSC-meting die NIET gelukt is, levert geen enkel verkeersgetal', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-int05-gscfout-'));
    try {
      writeFileSync(join(map, 'gsc-meting.json'), JSON.stringify({
        gelukt: false, waarom: 'HTTP 403',
        totaal: { klikken: 999, vertoningen: 999, aggregatie: 'byProperty' },
      }));
      const u = await meetMonitoring({ opslag: null, gscPad: map, ga4Pad: join(map, 'niets.json') });
      const imp = u.metingen.find((m) => m.sleutel === 'organische_impressies');
      assert.equal(imp.waarde, ONTBREEKT,
        'Doen: lees geen getallen uit een mislukte meting. Een bestand met `gelukt: false` kan nog '
        + 'oude of halve getallen dragen, en die zijn geen meting.');
      assert.match(imp.waarom_ontbreekt, /niet gelukt/);
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });
});

/* ==========================================================================
   ÉÉN GSC-CLIENT WAAR BEIDE LAGEN UIT LEZEN — G-bb39b86f
   --------------------------------------------------------------------------
   HIER STOND EEN TOETS OP DE BESCHRIJVING VAN DE NAAD en niet op de naad.
   Zij las `BASIS.tweede_host_waar`, knipte het pad eraf en controleerde dat
   de TypeScript-laag de tweede host nog letterlijk droeg. Die toets werd rood
   zodra de VERWIJZING onwaar werd — dus ook bij de reparatie die hem had
   moeten verzilveren, en groen zolang er netjes TWEE implementaties naast
   elkaar stonden. Een meetinstrument dat de reparatie tegenhoudt.

   WAT HIER NU WORDT GETOETST IS DE EIGENSCHAP, in vier vormen, en geen
   aantal en geen vindplaats:

     1 BEIDE LAGEN IMPORTEREN DEZELFDE CLIENT. Niet "er bestaat een bestand
       dat gsc-client heet" — dat zou net zo onweerlegbaar zijn als de oude
       sonde — maar: elk van de afnemers die de client zelf noemt, draagt
       werkelijk een import van die client.
     2 ER IS PRECIES ÉÉN JWT-ONDERTEKENAAR EN ÉÉN URL-OPBOUW. Geen laag
       draagt nog `createSign` of het pad `/searchAnalytics/query` zelf.
       Hieraan is de reparatie niet te ONTLOPEN door de import erbij te
       zetten en de eigen aanroep te laten staan.
     3 DE TOKENBYTES ZIJN IDENTIEK. Het JWT dat deze laag werkelijk
       verstuurt, is byte voor byte dat van `maakJwt()` van de client. Twee
       ondertekenaars met een andere koporde of een andere `aud` zouden hier
       uit elkaar lopen; één ondertekenaar kan dat niet.
     4 ER IS GEEN GEDRAGSWIJZIGING. Zonder variabele houdt elke laag zijn
       EIGEN host — de mjs-laag www.googleapis.com, de TS-laag
       searchconsole.googleapis.com — en de tijdslimieten die er stonden.
       Juist die ongelijkheid is wat deze eenmaking moest BEWAREN.

   ZONDER DE REPARATIE FAALT DEZE SUITE, en dat is nagemeten en niet
   aangenomen; de uitslagen van beide richtingen staan in het eindrapport.
   ======================================================================== */
describe('één GSC-client waar beide lagen uit lezen', () => {
  const CLIENTPAD = 'intelligence/src/analytics/gsc-client.ts';

  /* EEN WEGWERPSLEUTEL, hier gemaakt en nergens bewaard. Een toets die een
     echte dienstaccountsleutel nodig heeft, is geen toets maar een meting —
     en een sleutel in een testbestand is onomkeerbaar. */
  let pemCache = null;
  const pem = async () => {
    if (pemCache === null) {
      const { generateKeyPairSync } = await import('node:crypto');
      pemCache = generateKeyPairSync('rsa', { modulusLength: 2048 })
        .privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    }
    return pemCache;
  };

  test('1 · elke afnemer die de client noemt, importeert de client ook werkelijk', () => {
    assert.ok(existsSync(join(WORTEL_REPO, CLIENTPAD)),
      `${CLIENTPAD} bestaat niet; dan is er geen ene client om uit te lezen`);
    assert.ok(Array.isArray(BASIS.afnemers) && BASIS.afnemers.length >= 2,
      'de client noemt minder dan twee afnemers; dan is hij niet gedeeld maar van één laag');

    for (const afnemer of BASIS.afnemers) {
      const pad = join(WORTEL_REPO, afnemer);
      assert.ok(existsSync(pad), `${afnemer} staat als afnemer maar bestaat niet`);
      const inhoud = readFileSync(pad, 'utf8');
      /* HET IMPORTPAD IS RELATIEF EN PER LAAG ANDERS, dus wordt op de
         BESTANDSNAAM gezocht in een importregel en niet op een vast pad. Een
         vermelding in commentaar telt niet: er moet `from '<iets>gsc-client.ts'`
         staan. */
      assert.match(inhoud, /from\s+['"][^'"]*gsc-client\.ts['"]/,
        `${afnemer} noemt zich afnemer van de ene GSC-client maar importeert hem niet. `
        + 'Doen: haal de eigen aanroep weg en lees uit ' + CLIENTPAD + '.');
    }
  });

  test('2 · geen afnemer draagt nog een eigen ondertekenaar of een eigen URL-opbouw', () => {
    for (const afnemer of BASIS.afnemers) {
      const inhoud = readFileSync(join(WORTEL_REPO, afnemer), 'utf8');
      /* COMMENTAAR ERUIT, want deze bestanden BESCHRIJVEN juist wat er niet
         meer in staat. Zonder deze stap leest de uitleg als de fout — precies
         de val waar `CODE_STRIKT` in de gatenadministratie voor bestaat. */
      const code = inhoud
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
      assert.doesNotMatch(code, /createSign\s*\(/,
        `${afnemer} ondertekent zijn eigen JWT; dan zijn er twee ondertekenaars voor één API`);
      assert.doesNotMatch(code, /oauth2\.googleapis\.com/,
        `${afnemer} draagt de token-URL zelf; die hoort één keer in ${CLIENTPAD} te staan`);
      /* `encodeURIComponent` IS DE MARKER VAN DE URL-OPBOUW EN NIET
         `/searchAnalytics/query` ZELF, en dat onderscheid is gemeten en niet
         gekozen. Die tekenreeks staat in `maakGscAdapter()` als ROUTEFILTER
         (`String(url).includes(...)`) en in twee herkomstvelden als tekst; een
         toets daarop werd rood op een testadapter die juist bewijst dat de
         client de URL bouwt. Wie de property ESCAPET, bouwt de URL — en dat
         hoort op één plek te gebeuren. */
      assert.doesNotMatch(code, /encodeURIComponent/,
        `${afnemer} escapet de property zelf en bouwt dus zijn eigen Search Console-URL. `
        + `Doen: laat ${CLIENTPAD} die URL maken (sitesUrl/queryUrl).`);
    }
  });

  test('3 · het JWT dat deze laag verstuurt, is byte voor byte dat van de ene client', async () => {
    const { maakJwt, GSC_SCOPE, GSC_TOKEN_URL } = await import(`../../../../${CLIENTPAD}`);
    const sleutel = await pem();
    const EMAIL = 'dienst@voorbeeld.iam.gserviceaccount.com';

    /* EEN VASTE KLOK, want een JWT draagt `iat` en `exp`. Zonder vaste klok
       zou deze vergelijking op een secondegrens af en toe falen, en een toets
       die soms faalt is geen meting. */
    const NU_MS = 1_765_000_000_000;
    let verstuurd = null;
    const fetchImpl = async (url, opties) => {
      verstuurd = { url: String(url), body: String(opties.body) };
      return { status: 200, ok: true, json: async () => ({ access_token: 'x' }) };
    };

    const uit = await vraagToken(
      { client_email: EMAIL, private_key: sleutel },
      { fetchImpl, nu: NU_MS },
    );
    assert.equal(uit.heeft_token, true, 'de testadapter gaf een token en de laag zag het niet');
    assert.equal(verstuurd.url, GSC_TOKEN_URL,
      'deze laag draagt een eigen token-URL; die hoort uit de ene client te komen');

    const verwacht = maakJwt(
      { clientEmail: EMAIL, privateKey: sleutel },
      { scope: GSC_SCOPE, nuSeconden: Math.floor(NU_MS / 1000) },
    );
    assert.equal(new URLSearchParams(verstuurd.body).get('assertion'), verwacht,
      'het verstuurde JWT wijkt af van dat van de ene client; dan ondertekent deze laag nog zelf');
  });

  test('4 · zonder variabele houdt elke laag zijn EIGEN host en zijn eigen tijdslimieten', async () => {
    const { GSC_HOSTEN, GSC_PROFIELEN, kiesBasis } = await import(`../../../../${CLIENTPAD}`);

    /* DE TWEE HOSTEN BLIJVEN VERSCHILLEND, en dat is de eis en niet een
       restant. Zij horen bij twee standen van een EXTERNE configuratie;
       gelijktrekken zou in de uitgerolde dienst een stille gedragswijziging
       zijn, en die is erger dan een naad die blijft bestaan. */
    assert.equal(kiesBasis('scripts', {}).basis, GSC_HOSTEN.WWW);
    assert.equal(kiesBasis('intelligence', {}).basis, GSC_HOSTEN.SEARCHCONSOLE);
    assert.equal(kiesBasis('scripts', {}).herkomst, 'PROFIEL_STANDAARD');
    assert.notEqual(GSC_PROFIELEN.scripts.basis, GSC_PROFIELEN.intelligence.basis);

    /* En de tijdslimieten die per laag verschilden, verschillen nog. Eén
       waarde kiezen zou in de ene richting een aanroep laten afbreken die
       vandaag nog slaagt. */
    assert.equal(GSC_PROFIELEN.scripts.tijdslimiet.sites, 25_000);
    assert.equal(GSC_PROFIELEN.intelligence.tijdslimiet.sites, 30_000);

    /* DE OMZETTING IS MOGELIJK — anders is "configureerbaar" een bewering. */
    assert.equal(
      kiesBasis('scripts', { [GSC_PROFIELEN.scripts.sleutel]: 'https://elders.example/v3' }).basis,
      'https://elders.example/v3');
    assert.equal(
      kiesBasis('scripts', { [GSC_PROFIELEN.scripts.sleutel]: 'https://elders.example/v3' }).herkomst,
      'EIGEN_VARIABELE');
    /* En zij raakt ALLEEN die laag: de eigen sleutel van de ene laag mag de
       andere niet verzetten. */
    assert.equal(
      kiesBasis('intelligence', { [GSC_PROFIELEN.scripts.sleutel]: 'https://elders.example/v3' }).basis,
      GSC_HOSTEN.SEARCHCONSOLE);

    /* EEN ONBRUIKBARE WAARDE WORDT GEWEIGERD MET EEN REDEN en wordt nooit
       stil aangeroepen. Drie uitkomsten en niet twee. */
    const slecht = kiesBasis('scripts', { [GSC_PROFIELEN.scripts.sleutel]: 'webmasters/v3' });
    assert.equal(slecht.basis, GSC_HOSTEN.WWW);
    assert.equal(slecht.herkomst, 'PROFIEL_STANDAARD');
    assert.match(String(slecht.geweigerd), /https:\/\//);
  });

  test('5 · de meting zegt WELKE host zij gebruikte, waar die vandaan kwam, en uit welke client', async () => {
    const { fetchImpl, aanroepen } = maakGscAdapter({
      properties: [{ siteUrl: 'sc-domain:x.nl', permissionLevel: 'siteOwner' }],
    });
    const m = await meetEchteExport({
      omgeving: {
        INTEL_GCS_SLEUTEL: JSON.stringify({
          client_email: 'a@b.iam.gserviceaccount.com', private_key: await pem(),
        }),
      },
      fetchImpl,
      nu: Date.UTC(2026, 11, 7),
    });
    assert.equal(m.gelukt, true, `de ronde liep niet af: ${m.waarom}`);
    assert.equal(m.basis_url, 'https://www.googleapis.com/webmasters/v3');
    assert.equal(m.basis_herkomst, 'PROFIEL_STANDAARD');
    assert.equal(m.basis_geweigerd, null);
    assert.equal(m.gedeelde_client, CLIENTPAD,
      'de meting noemt niet uit welke client zij leest; dan is de eenmaking niet na te lopen');

    /* EN DE URL'S DIE ER WERKELIJK UITGINGEN, dragen de host van DEZE laag.
       Het veld hierboven is een bewering; dit is de meting ernaast. */
    for (const a of aanroepen.filter((x) => !x.url.startsWith('https://oauth2.'))) {
      assert.ok(a.url.startsWith('https://www.googleapis.com/webmasters/v3'),
        `er ging een verzoek naar ${a.url} en dat is niet de host van deze laag`);
    }
  });
});
