/* ============================================================================
   DE VOLLEDIGE ACQUISITIEKETEN — end-to-endtest
   ----------------------------------------------------------------------------
   node --test api/test/rapportketen.test.mjs

   Deze test draait de ECHTE routes tegen een ECHTE listener, met de mail- en
   CRM-adapter in testmodus. Hij raakt het netwerk wel degelijk: de adresketen
   bevraagt PDOK, want een adrestest met een nagebootste geocoder bewijst niets
   over de keten die een klant doorloopt.

   Wat hier NIET gebeurt: een echte mail, een echte lead, een deployment. De
   adapters leggen vast in plaats van te versturen, en dat is aan hun uitkomst
   te zien (`adapter: 'test'`).

   De PDF-stap vraagt een browser. Is die er niet, dan slaat de test dat deel
   over met een expliciete melding — een overgeslagen test is geen geslaagde
   test, en dat moet zichtbaar blijven.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

process.env.RAPPORT_OPSLAG = mkdtempSync(join(tmpdir(), 'vibe-ketentest-'));
process.env.RAPPORT_UITGIFTE_SLEUTEL = 'x'.repeat(48);
process.env.MAIL_MODUS = 'test';
process.env.CRM_MODUS = 'test';

const { maakRapportRoutes } = await import('../rapport/index.js');
const { vindBrowser } = await import('../../scripts/rapport/pdf.mjs');

const HEEFT_BROWSER = Boolean(vindBrowser());

let server; let basis; let keten;

before(async () => {
  const app = express();
  app.use(express.json({ limit: '8kb' }));
  keten = maakRapportRoutes({ log: () => {} });
  app.use('/api/public/site', keten.routes);
  app.use('/', keten.uitgifteRoutes);
  await new Promise((klaar) => { server = app.listen(0, '127.0.0.1', klaar); });
  basis = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((klaar) => server.close(klaar));
  try { rmSync(process.env.RAPPORT_OPSLAG, { recursive: true, force: true }); } catch { /* laat staan */ }
});

const post = (pad, body, kop = {}) => fetch(basis + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...kop }, body: JSON.stringify(body),
});
const get = (pad) => fetch(basis + pad);

async function wachtOpGereed(id, maxMs = 90_000) {
  const tot = Date.now() + maxMs;
  for (;;) {
    const r = await get(`/api/public/site/rapport/${id}`);
    const j = await r.json();
    if (['GEREED', 'ONVOLDOENDE_DATA', 'MISLUKT'].includes(j.status)) return j;
    if (Date.now() > tot) throw new Error(`rapportage ${id} bleef op ${j.status}`);
    await new Promise((k) => setTimeout(k, 400));
  }
}

/* ===================================================================== adres */
describe('POST /adres — zoeken', () => {
  test('een eenduidig adres geeft EXACT met een vbo-id', async () => {
    const r = await post('/api/public/site/adres', { query: 'Schouwburgring 1 Tilburg' });
    const j = await r.json();
    assert.equal(r.status, 200);
    assert.equal(j.uitkomst, 'EXACT', JSON.stringify(j).slice(0, 300));
    assert.match(j.treffer.vbo_id, /^\d{16}$/);
  });

  test('een adres met meerdere kandidaten geeft AMBIGU, GEEN stille keuze', async () => {
    const r = await post('/api/public/site/adres', { query: 'Kerkstraat 1 Land van Cuijk' });
    const j = await r.json();
    assert.equal(j.uitkomst, 'AMBIGU');
    assert.ok(j.kandidaten.length > 1, `verwachtte meerdere kandidaten, kreeg ${j.kandidaten.length}`);
    for (const k of j.kandidaten) {
      assert.match(String(k.vbo_id), /^\d{16}$/);
      assert.ok(k.straat && k.plaats, 'een kandidaat moet toonbaar zijn');
    }
  });

  test('de kandidaten dragen GEEN weergavenaam van de geocoder', async () => {
    const r = await post('/api/public/site/adres', { query: 'Kerkstraat 1 Land van Cuijk' });
    const tekst = JSON.stringify(await r.json());
    assert.ok(!/weergavenaam/.test(tekst), 'een Locatieserver-veld lekt naar de voorkant');
  });

  test('een onzinadres geeft GEEN, niet een gokje', async () => {
    const r = await post('/api/public/site/adres', { query: 'Zweinsteinlaan 999 Mordor' });
    const j = await r.json();
    assert.equal(j.uitkomst, 'GEEN');
    assert.ok(!j.treffer, 'er is een treffer teruggegeven op een onzinadres');
  });

  test('een lege vraag belast de bron niet', async () => {
    const r = await post('/api/public/site/adres', {});
    const j = await r.json();
    assert.equal(j.uitkomst, 'GEEN');
    assert.match(j.waarom, /geen adres/);
  });
});

describe('POST /adres — bevestigen (de beveiligingsstap)', () => {
  let kandidaat;

  before(async () => {
    const r = await post('/api/public/site/adres', { query: 'Kerkstraat 1 Land van Cuijk' });
    kandidaat = (await r.json()).kandidaten[0];
  });

  test('een kandidaat uit de eigen vraag wordt bevestigd', async () => {
    const r = await post('/api/public/site/adres', {
      bevestig: { vbo_id: kandidaat.vbo_id, query: 'Kerkstraat 1 Land van Cuijk' },
    });
    const j = await r.json();
    assert.equal(j.uitkomst, 'EXACT', JSON.stringify(j).slice(0, 300));
    assert.equal(j.bevestigd, true);
    assert.ok(j.treffer.pand_id, 'de bevestiging hoort het pand te leveren');
  });

  test('een vbo-id uit een HEEL ANDERE vraag wordt GEWEIGERD', async () => {
    /* Dit is de aanval: de voorkant stuurt een geldig BAG-id terug dat niets
       met de gestelde vraag te maken heeft. Zonder hercontrole zou dat een
       rapportage over het pand van een vreemde opleveren. */
    const r = await post('/api/public/site/adres', {
      bevestig: { vbo_id: kandidaat.vbo_id, query: 'Utrechtseweg 310 Arnhem' },
    });
    const j = await r.json();
    assert.equal(j.uitkomst, 'GEEN');
    assert.equal(j.inconsistent, true);
    assert.match(j.waarom, /past niet bij uw vraag/);
  });

  test('een verzonnen vbo-id wordt geweigerd', async () => {
    const r = await post('/api/public/site/adres', {
      bevestig: { vbo_id: '9999999999999999', query: 'Kerkstraat 1 Land van Cuijk' },
    });
    const j = await r.json();
    assert.equal(j.uitkomst, 'GEEN');
  });

  test('een vbo-id met de verkeerde vorm wordt geweigerd zonder de bron te raken', async () => {
    for (const slecht of ['../../etc/passwd', '12', 'abc', '']) {
      const r = await post('/api/public/site/adres', { bevestig: { vbo_id: slecht, query: 'x' } });
      assert.equal((await r.json()).uitkomst, 'GEEN');
    }
  });
});

/* ================================================================= aanvraag */
describe('POST /rapport — validatie', () => {
  const geldig = {
    vastgoedtype: 'bedrijfspand', rol: 'eigenaar',
    straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem',
    naam: 'Testaanvrager', email: 'test@vibeenergy.nl',
  };

  test('een verboden veld wordt geweigerd — A1.1 bij de ingang', async () => {
    for (const verboden of ['jaarverbruik', 'aansluitwaarde', 'kwartierdata', 'ean']) {
      const r = await post('/api/public/site/rapport', { ...geldig, [verboden]: '1000' });
      assert.equal(r.status, 422, `${verboden} werd geaccepteerd`);
      const j = await r.json();
      assert.equal(j.veld, verboden);
    }
  });

  test('een onbekend vastgoedtype wordt geweigerd, ook met een hoofdletter', async () => {
    /* Gemeten op een echt adres: `Appartement` met een hoofdletter viel stil
       terug op bedrijfspand en gaf het dak van een complex van 69 woningen aan
       één appartement. Een hoofdletter mag die weigering niet uitschakelen. */
    const r1 = await post('/api/public/site/rapport', { ...geldig, vastgoedtype: 'Appartement' });
    assert.equal(r1.status, 202, 'een bekende sleutel met hoofdletter hoort genormaliseerd te worden');

    const r2 = await post('/api/public/site/rapport', { ...geldig, vastgoedtype: 'onzin', email: 'b@vibeenergy.nl' });
    assert.equal(r2.status, 422);
    const j = await r2.json();
    assert.equal(j.veld, 'vastgoedtype');
    assert.ok(Array.isArray(j.bekend) && j.bekend.length >= 12);
  });

  test('een onbekende rol wordt geweigerd', async () => {
    const r = await post('/api/public/site/rapport', { ...geldig, rol: 'tovenaar', email: 'c@vibeenergy.nl' });
    assert.equal(r.status, 422);
    assert.equal((await r.json()).veld, 'rol');
  });

  test('zonder geldig e-mailadres geen aanvraag', async () => {
    for (const slecht of ['', 'geen-apenstaartje', 'a@b']) {
      const r = await post('/api/public/site/rapport', { ...geldig, email: slecht });
      assert.equal(r.status, 422);
    }
  });

  test('zonder locatie geen aanvraag', async () => {
    const r = await post('/api/public/site/rapport', {
      vastgoedtype: 'bedrijfspand', naam: 'x', email: 'd@vibeenergy.nl',
    });
    assert.equal(r.status, 422);
    assert.equal((await r.json()).veld, 'adres');
  });

  test('de honeypot geeft een nep-succes en maakt niets aan', async () => {
    const voor = keten.wachtrij.toestand().aangeboden;
    const r = await post('/api/public/site/rapport', { ...geldig, website: 'bot', email: 'e@vibeenergy.nl' });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.ok, true);
    assert.equal(j.rapport_id, null);
    assert.equal(keten.wachtrij.toestand().aangeboden, voor, 'de honeypot heeft werk aangeboden');
  });

  test('dezelfde aanvraag twee keer geeft hetzelfde rapport-id', async () => {
    const body = { ...geldig, email: 'idem@vibeenergy.nl' };
    const a = await (await post('/api/public/site/rapport', body)).json();
    const b = await (await post('/api/public/site/rapport', body)).json();
    assert.equal(b.herhaling, true);
    assert.equal(b.rapport_id, a.rapport_id);
  });

  test('een Idempotency-Key wint van de inhoudssleutel', async () => {
    const kop = { 'Idempotency-Key': 'proef-sleutel-12345' };
    const a = await (await post('/api/public/site/rapport', { ...geldig, email: 'k1@vibeenergy.nl' }, kop)).json();
    const b = await (await post('/api/public/site/rapport', { ...geldig, email: 'k2@vibeenergy.nl' }, kop)).json();
    assert.equal(b.rapport_id, a.rapport_id, 'dezelfde sleutel hoort hetzelfde rapport te geven');
  });
});

/* =================================================================== status */
describe('GET /rapport/:id', () => {
  test('een onbekend id geeft 404 zonder te verraden dat het onbekend is', async () => {
    const r = await get('/api/public/site/rapport/abcdefghijklmnopqrst');
    assert.equal(r.status, 404);
    const j = await r.json();
    assert.ok(!/bestaat|onbekend|gevonden/i.test(j.fout.replace('niet_gevonden', '')));
  });

  test('een id met de verkeerde vorm raakt de opslag niet', async () => {
    for (const slecht of ['../../etc/passwd', 'kort', 'x'.repeat(200)]) {
      const r = await get(`/api/public/site/rapport/${encodeURIComponent(slecht)}`);
      assert.equal(r.status, 404);
    }
  });
});

/* ============================================================ de hele keten */
describe('de volledige keten: aanvraag → rapportage → mail → CRM → PDF', () => {
  let id; let status;

  before(async function () {
    keten.mail.leegVerzonden();
    keten.crm.leeg();
    const r = await post('/api/public/site/rapport', {
      vastgoedtype: 'bedrijfspand', rol: 'eigenaar',
      straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem',
      naam: 'Keten Test', email: 'keten@vibeenergy.nl',
    });
    assert.equal(r.status, 202);
    id = (await r.json()).rapport_id;
    status = await wachtOpGereed(id);
  });

  test('de rapportage komt op GEREED', () => {
    assert.equal(status.status, 'GEREED', status.waarom || JSON.stringify(status).slice(0, 400));
    assert.ok(status.dataversie, 'er is geen dataversie');
    assert.ok(status.modules.length >= 4);
  });

  /* Zoek het bericht VAN DIT RAPPORT op. Eerdere tests in dit bestand hebben
     ook rapportages aangeboden, en die lopen door terwijl dit blok draait —
     op index 0 vertrouwen maakt de test afhankelijk van de volgorde. */
  const onzeMail = () => keten.mail.verzonden.find((m) => m.aan === 'keten@vibeenergy.nl');
  const onzeLead = () => keten.crm.geregistreerd.find((g) => g.lead.rapport_id === id);

  test('de mailadapter heeft een bericht vastgelegd en NIETS verstuurd', () => {
    assert.equal(keten.mail.modus, 'test');
    const m = onzeMail();
    assert.ok(m, `geen bericht voor dit rapport; wel ${keten.mail.verzonden.length} andere`);
    assert.match(m.onderwerp, /rapportage/i);
    assert.ok(keten.mail.verzonden.every((x) => x.idempotentie), 'elk bericht hoort een idempotentiesleutel te dragen');
  });

  test('de mail draagt GEEN bijlage en WEL een verlopende link', () => {
    const m = onzeMail();
    assert.ok(!/attachment|bijlage/i.test(JSON.stringify(m)), 'er zit een bijlage in de mail');
    assert.match(m.html, /\/r\/[A-Za-z0-9_-]+\?t=\d+&amp;s=|\/r\/[A-Za-z0-9_-]+\?t=\d+&s=/);
    assert.match(m.html, /blijft werken tot/);
  });

  test('de CRM-adapter heeft een lead vastgelegd met herkomst per veld', () => {
    assert.equal(keten.crm.modus, 'test');
    const g = onzeLead();
    assert.ok(g, `geen lead voor dit rapport; wel ${keten.crm.geregistreerd.length} andere`);
    const { lead, verzoek, uitkomst } = g;
    assert.equal(uitkomst.ok, true);
    assert.ok(uitkomst.leadId, 'succes zonder leadId is geen succes');
    for (const [, v] of Object.entries(lead.velden)) {
      assert.ok(v.herkomst, 'een leadveld zonder herkomstklasse');
    }
    assert.equal(verzoek.metadata.company, '', 'de honeypot hoort leeg meegestuurd te worden');
    assert.ok(verzoek.metadata.elapsed_ms > 1200, 'onder de botdrempel');
  });

  test('de lead staat op RAPPORTAGE_AANGEVRAAGD en springt geen fasen over', () => {
    assert.equal(keten.crm.status(id), 'RAPPORTAGE_AANGEVRAAGD');
    assert.equal(keten.crm.zetStatus(id, 'GEWONNEN').ok, false, 'een lead mag niet direct gewonnen worden');
    assert.equal(keten.crm.zetStatus(id, 'RAPPORTAGE_GEGENEREERD').ok, true);
  });

  test('de PDF is bereikbaar via de ondertekende link', { skip: !HEEFT_BROWSER && 'geen browser beschikbaar' }, async () => {
    assert.ok(status.pdf, 'er is geen ondertekende verwijzing teruggegeven');
    const r = await get(status.pdf);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'application/pdf');
    assert.equal(r.headers.get('cache-control'), 'private, no-store');
    const bytes = Buffer.from(await r.arrayBuffer());
    assert.ok(bytes.length > 20_000, `PDF is maar ${bytes.length} bytes`);
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  });

  test('zonder handtekening geen PDF', { skip: !HEEFT_BROWSER && 'geen browser beschikbaar' }, async () => {
    const r = await get(`/r/${id}`);
    assert.equal(r.status, 404);
  });

  test('een geknoeide handtekening geeft geen PDF', { skip: !HEEFT_BROWSER && 'geen browser beschikbaar' }, async () => {
    const kapot = status.pdf.replace(/s=(.)/, (m, c) => `s=${c === 'A' ? 'B' : 'A'}`);
    const r = await get(kapot);
    assert.equal(r.status, 404);
  });

  test('een opgerekte vervaltijd geeft geen PDF', { skip: !HEEFT_BROWSER && 'geen browser beschikbaar' }, async () => {
    const opgerekt = status.pdf.replace(/t=(\d+)/, (m, t) => `t=${Number(t) + 86400 * 365}`);
    const r = await get(opgerekt);
    assert.equal(r.status, 404);
  });

  test('IDOR: de link van dit rapport werkt niet op een ander rapport-id', { skip: !HEEFT_BROWSER && 'geen browser beschikbaar' }, async () => {
    const ander = await post('/api/public/site/rapport', {
      vastgoedtype: 'bedrijfspand', straat: 'Schouwburgring', huisnummer: '1', plaats: 'Tilburg',
      naam: 'Ander', email: 'ander@vibeenergy.nl',
    });
    const anderId = (await ander.json()).rapport_id;
    const gestolen = status.pdf.replace(/\/r\/[^?]+/, `/r/${anderId}`);
    const r = await get(gestolen);
    assert.equal(r.status, 404, 'een handtekening van rapport A werkt op rapport B');
  });
});

/* ================================================================= wachtrij */
describe('de wachtrij', () => {
  test('houdt een gelijktijdigheidsgrens aan', () => {
    const t = keten.wachtrij.toestand();
    assert.ok(t.grenzen.gelijktijdig >= 1);
    assert.ok(t.actief <= t.grenzen.gelijktijdig);
  });

  test('telt wat er is gebeurd', () => {
    const t = keten.wachtrij.toestand();
    assert.ok(t.aangeboden > 0);
    assert.equal(typeof t.mislukt, 'number');
  });
});

/* ==========================================================================
   DE TEMPOGRENZEN UIT DE OMGEVING
   ========================================================================== */
describe('de tempogrenzen', () => {
  test('een onleesbare waarde zet de grens NIET uit', async () => {
    /* `MAX_PER_IP=veel` of `MAX_PER_IP=0` mag nooit 'geen grens' betekenen.
       Een configuratiefout die de begrenzer uitschakelt, is erger dan een
       configuratiefout die hem te streng zet. */
    const { spawnSync } = await import('node:child_process');
    for (const waarde of ['veel', '', '0', '-5', 'NaN', 'Infinity']) {
      const uit = spawnSync(process.execPath, ['-e',
        "import('./api/rapport/aanvraag.js').then(m=>console.log(m.MAX_PER_IP))"],
      { env: { ...process.env, RAPPORT_MAX_PER_IP: waarde }, encoding: 'utf8', cwd: process.cwd() });
      const n = Number(String(uit.stdout).trim());
      assert.ok(Number.isFinite(n) && n > 0 && n <= 8,
        `MAX_PER_IP=${JSON.stringify(waarde)} leverde ${uit.stdout.trim()}`);
    }
  });

  test('een geldige waarde wordt overgenomen', async () => {
    const { spawnSync } = await import('node:child_process');
    const uit = spawnSync(process.execPath, ['-e',
      "import('./api/rapport/aanvraag.js').then(m=>console.log(m.MAX_PER_IP))"],
    { env: { ...process.env, RAPPORT_MAX_PER_IP: '250' }, encoding: 'utf8', cwd: process.cwd() });
    assert.equal(String(uit.stdout).trim(), '250');
  });
});

/* ==========================================================================
   WAT DE MUTATIEPROEF NIET VING
   ========================================================================== */
describe('gaten die de mutatieproef vond', () => {
  test('K20 · een rapportage-identificatie kan nooit een pad worden', async () => {
    const opslag = await import('../rapport/opslag.js');
    /* Het patroon /^[A-Za-z0-9_-]{16,64}$/ is de enige grendel tussen een
       verzoek en het bestandssysteem. Werd het /.*\/ dan is elk verzoek een
       padlezing; de mutatieproef liet de suite daarop groen. */
    for (const stuk of [
      '../../../etc/passwd', '..', '.', '/', 'a/b', 'a\\b', 'id met spatie',
      'kort', '', null, undefined, 123, {}, [],
      'x'.repeat(65), 'id.met.punten', 'id%2fmet%2fcodes',
    ]) {
      assert.equal(opslag.geldigId(stuk), false, `'${String(stuk)}' hoort geweigerd te worden`);
    }
    /* En wat WEL mag, moet blijven werken — anders is de grendel een muur. */
    for (const goed of [opslag.nieuwId(), 'A'.repeat(16), 'a-b_c'.repeat(4)]) {
      assert.equal(opslag.geldigId(goed), true, `'${goed}' hoort toegestaan te zijn`);
    }
  });

  test('K21 · contactgegevens komen NIET in de opslag terecht', async () => {
    const opslag = await import('../rapport/opslag.js');
    const vuil = {
      vastgoedtype: 'kantoorpand', rol: 'eigenaar', gemeente: 'Arnhem',
      naam: 'Jan Pieters', email: 'jan@voorbeeld.nl', telefoon: '0612345678',
      organisatie: 'Pieters BV', ip: '203.0.113.9',
      /* Ook een veld dat wij vandaag niet kennen hoort te verdwijnen: de
         lijst is een TOELATINGSlijst en geen verbodslijst. */
      onbekend_nieuw_veld: 'iets',
    };
    const schoon = opslag.schoonAanvraag(vuil);
    for (const verboden of ['naam', 'email', 'telefoon', 'organisatie', 'ip', 'onbekend_nieuw_veld']) {
      assert.equal(schoon[verboden], undefined, `'${verboden}' staat nog in de opgeslagen aanvraag`);
    }
    const tekst = JSON.stringify(schoon);
    assert.ok(!tekst.includes('jan@voorbeeld.nl'));
    assert.ok(!tekst.includes('0612345678'));
    assert.ok(!tekst.includes('Jan Pieters'));
    /* Wat er WEL in hoort te staan, want zonder dat is een beheerscherm leeg. */
    assert.equal(schoon.vastgoedtype, 'kantoorpand');
    assert.equal(schoon.gemeente, 'Arnhem');
  });

  test('B02 · de wachtrij weigert werk zodra hij vol is', async () => {
    const { Wachtrij } = await import('../rapport/wachtrij.js');
    const w = new Wachtrij(() => new Promise((k) => { setTimeout(k, 5000); }));
    const grens = w.grenzen.rijlengte;
    let ok = 0; let nee = 0;
    for (let i = 0; i < grens + 20; i += 1) (w.bied({ i }).ok ? ok += 1 : nee += 1);
    assert.ok(nee > 0, 'de wachtrij nam alles aan; de rijlengte beschermt niets');
    assert.ok(ok <= grens + w.grenzen.gelijktijdig,
      `er zijn ${ok} taken aangenomen op een rijlengte van ${grens}`);
    const afgewezen = w.bied({ laatste: true });
    assert.equal(afgewezen.ok, false);
    assert.ok(afgewezen.retryNa > 0, 'een weigering hoort te zeggen wanneer het wel kan');
  });

  test('B03 · de wachtrij draait nooit meer dan de grens tegelijk', async () => {
    const { Wachtrij } = await import('../rapport/wachtrij.js');
    let nu = 0; let piek = 0;
    const w = new Wachtrij(async () => {
      nu += 1; piek = Math.max(piek, nu);
      await new Promise((k) => { setTimeout(k, 30); });
      nu -= 1;
    });
    for (let i = 0; i < 12; i += 1) w.bied({ i });
    await new Promise((k) => { setTimeout(k, 600); });
    assert.ok(piek <= w.grenzen.gelijktijdig,
      `er draaiden er ${piek} tegelijk op een grens van ${w.grenzen.gelijktijdig}`);
    assert.ok(piek > 0, 'er is helemaal niets gedraaid; deze toets meet dan niets');
  });

  test('B04 en B05 · een lead bestaat pas bij ok:true én een leadId', async () => {
    const { beoordeelAntwoord } = await import('../adapters/crm.js');
    /* Dit is de regel die fase 0 fout had: HTTP 200 werd als succes gelezen,
       en er werden leads geteld die nooit zijn opgeslagen. */
    assert.equal(beoordeelAntwoord(true, { ok: true, leadId: 'L-1' }).ok, true);
    for (const [httpOk, body, waarom] of [
      [false, { ok: true, leadId: 'L-1' }, 'geen 2xx'],
      [true, { ok: true }, 'ok:true maar geen leadId'],
      [true, { ok: false, leadId: 'L-1' }, 'een leadId maar ok:false'],
      [true, { leadId: 'L-1' }, 'een leadId zonder ok'],
      [true, {}, 'een leeg object'],
      [true, null, 'geen lichaam'],
      [true, 'ok', 'geen object'],
      [true, { ok: 'true', leadId: 'L-1' }, "ok als TEKST 'true'"],
      [true, { ok: true, leadId: '' }, 'een leeg leadId'],
      [true, { ok: true, leadId: null }, 'leadId null'],
    ]) {
      const u = beoordeelAntwoord(httpOk, body);
      assert.equal(u.ok, false, `${waarom} werd als geslaagd gelezen`);
      assert.ok(u.waarom, `${waarom} geeft geen reden terug`);
    }
  });
});
