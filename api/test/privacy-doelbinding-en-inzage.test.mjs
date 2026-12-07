/* ============================================================================
   §46 — DOELBINDING EN GEGEVENSINZAGE, OP DE ECHTE SERVER
   ----------------------------------------------------------------------------
     node --test api/test/privacy-doelbinding-en-inzage.test.mjs

   TWEE VAN DE ELF VOORZIENINGEN VAN §46 BESTONDEN NIET.

   DOELBINDING. Gemeten: het woord kwam in de hele boom één keer voor, en dat
   was in de opdracht zelf. Er was geen doelregistratie per gegeven en geen
   plek waar een gebruik buiten het doel wordt geweigerd. Het nabije analogon
   — de licentiepoort — gaat over gebruiksrechten op BRONDATA en niet over
   persoonsgegevens.

   GEGEVENSINZAGE. Gemeten: `grep -rn "inzage"` over scripts, docs, api en
   intelligence gaf uitsluitend treffers over "terinzagelegging" in de
   Authority Engine. Geen ingang, geen functie, geen toets.

   WAT DEZE BUNDEL METEN MOET, EN WAT NIET. Een doelregister dat alleen wordt
   AFGEDRUKT is een belofte. Deze bundel meet daarom het GEDRAG: dat het
   telefoonnummer van een aanvrager niet in de bezoekersmail belandt, dat een
   onbekend veld geen toestemming krijgt, en dat de inzageroute dezelfde
   handtekening eist als de PDF.

   SYNTHETISCHE GEGEVENS, en niets gaat naar buiten: 127.0.0.1 op een door het
   besturingssysteem gekozen poort, `RESEND_STUB=1`, opslag in een wegwerpmap,
   en elk adres op het door RFC 2606 gereserveerde `.invalid`.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createHmac } from 'node:crypto';
import { setTimeout as wacht } from 'node:timers/promises';

const HIER = dirname(fileURLToPath(import.meta.url));
const APIMAP = resolve(HIER, '..');

/* De opslagmap moet VOOR de import van server.js vaststaan; `opslag.js` leest
   RAPPORT_OPSLAG bij het laden van de module. */
const OPSLAG = mkdtempSync(join(tmpdir(), 'vibe-privacy46-'));
process.env.RAPPORT_OPSLAG = OPSLAG;

const BEHEERSLEUTEL = `bs-${randomBytes(24).toString('base64url')}`;
const UITGIFTESLEUTEL = `us-${randomBytes(32).toString('base64url')}`;
const ORIGIN_OK = 'https://www.toetsorigin.invalid';

/* ----------------------------------------------------------------------------
   DE ZUIVERE FUNCTIES, ZONDER DAT ER EEN SERVER OPSTAAT
   ----------------------------------------------------------------------------
   `api/server.js` riep `app.listen()` zonder voorwaarde aan en was daardoor
   niet te importeren: deze bundel zou er een tweede server bij starten op
   `PORT` of 3000, en in een werkboom met tientallen sessies is dat een
   poortbotsing die als een defect leest. De ingang staat nu achter een
   hoofdmodulecontrole; de onderstaande proef eist dat die werkt.
-------------------------------------------------------------------------- */
const mod = await import('../server.js');

let kind;
let basis;
let uitvoer = '';

const vrijePoort = () => new Promise((klaar, mis) => {
  const s = createServer();
  s.on('error', mis);
  s.listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => klaar(port));
  });
});

const haal = (pad, opties = {}) => fetch(`${basis}${pad}`, opties);

before(async () => {
  const poort = await vrijePoort();
  basis = `http://127.0.0.1:${poort}`;
  kind = spawn(process.execPath, ['server.js'], {
    cwd: APIMAP,
    env: {
      ...process.env,
      PORT: String(poort),
      RESEND_STUB: '1',
      RAPPORT_BEHEER_SLEUTEL: BEHEERSLEUTEL,
      RAPPORT_UITGIFTE_SLEUTEL: UITGIFTESLEUTEL,
      RAPPORT_OPSLAG: OPSLAG,
      APP_ORIGIN: ORIGIN_OK,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  kind.stdout.on('data', (d) => { uitvoer += d.toString(); });
  kind.stderr.on('data', (d) => { uitvoer += d.toString(); });
  for (let i = 0; i < 60; i += 1) {
    try { if ((await haal('/health')).ok) return; } catch { /* nog niet op */ }
    await wacht(150);
  }
  throw new Error(`de server kwam niet op:\n${uitvoer.slice(0, 800)}`);
});

after(() => {
  if (kind && !kind.killed) kind.kill('SIGTERM');
  try { rmSync(OPSLAG, { recursive: true, force: true }); } catch { /* laat staan */ }
});

/* ========================================================================== */
describe('het doelregister weigert buiten het doel, en dat is een functie', () => {
  test('server.js is te IMPORTEREN zonder dat er een poort wordt gebonden', () => {
    /* Dat de import hierboven is geslaagd, is het halve bewijs. De andere
       helft: de app is er wél, dus de module heeft niet stil niets gedaan. */
    assert.ok(mod.app, 'de app wordt niet geëxporteerd');
    assert.equal(typeof mod.app.use, 'function');
    assert.ok(mod.DOELREGISTER, 'het doelregister wordt niet geëxporteerd');
  });

  test('elk veld in het register draagt een waarvoor en minstens één doel', () => {
    for (const [veld, r] of Object.entries(mod.DOELREGISTER)) {
      assert.ok(String(r.waarvoor || '').length > 10, `${veld} draagt geen toelichting`);
      assert.ok(Array.isArray(r.doelen) && r.doelen.length > 0, `${veld} draagt geen doel`);
      for (const d of r.doelen) {
        assert.ok(Object.values(mod.DOEL).includes(d), `${veld} noemt onbekend doel '${d}'`);
      }
    }
  });

  test('het telefoonnummer mag NIET voor levering worden gebruikt', () => {
    const u = mod.magVoorDoel('phone', mod.DOEL.LEVERING);
    assert.equal(u.ok, false);
    assert.match(u.waarom, /OPVOLGING/);
  });

  test('het telefoonnummer mag WEL voor opvolging — anders meet de proef niets', () => {
    assert.equal(mod.magVoorDoel('phone', mod.DOEL.OPVOLGING).ok, true);
  });

  test('een ONBEKEND veld is geen toestemming', () => {
    const u = mod.magVoorDoel('een_verzonnen_veld', mod.DOEL.OPVOLGING);
    assert.equal(u.ok, false);
    assert.match(u.waarom, /doelregister/);
  });

  test("TABEL['constructor'] levert geen toestemming op", () => {
    /* VALKUIL 3, de prototypevariant: een lookup op een objectliteral geeft
       voor `constructor` een FUNCTIE terug, en `functie.doelen` is undefined.
       Met een `?.includes()` zou dat stil false zijn, met een terugval
       gevaarlijk. De controle gaat daarom via Object.hasOwn. */
    for (const naam of ['constructor', '__proto__', 'toString', 'valueOf']) {
      const u = mod.magVoorDoel(naam, mod.DOEL.OPVOLGING);
      assert.equal(u.ok, false, `'${naam}' kreeg toestemming`);
    }
  });

  test('voorDoel laat weg wat niet mag, en meldt WAT het weglaat', () => {
    const u = mod.voorDoel(mod.DOEL.LEVERING, {
      name: 'Toets', email: 'a@toets.invalid', phone: '0612345678', ts: 'nu',
    });
    assert.deepEqual(Object.keys(u.toegestaan).sort(), ['email', 'name']);
    assert.deepEqual(u.geweigerd.map((g) => g.veld).sort(), ['phone', 'ts']);
    for (const g of u.geweigerd) assert.ok(g.waarom.length > 10, `${g.veld} zonder reden geweigerd`);
  });

  test('voorDoel muteert het origineel niet', () => {
    const bron = { name: 'Toets', phone: '0612345678' };
    mod.voorDoel(mod.DOEL.LEVERING, bron);
    assert.deepEqual(bron, { name: 'Toets', phone: '0612345678' });
  });

  test('een leeg object levert een leeg resultaat en geen fout', () => {
    const u = mod.voorDoel(mod.DOEL.LEVERING, {});
    assert.deepEqual(u.toegestaan, {});
    assert.deepEqual(u.geweigerd, []);
  });
});

/* ========================================================================== */
describe('de doelbinding wordt in de brochureroute AFGEDWONGEN', () => {
  test('de bezoekersmail draagt het telefoonnummer niet', async () => {
    const telefoon = '0687654321';
    const r = await haal('/api/brochure', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Origin: ORIGIN_OK,
        'x-forwarded-for': '198.51.100.21',
      },
      body: JSON.stringify({
        name: 'Toets Persoon',
        email: 'doelbinding@toets.invalid',
        phone: telefoon,
        brochure: 'netcongestie',
      }),
    });
    assert.equal(r.status, 200, `de aanvraag faalde: ${r.status}`);
    const verstuurd = await (await haal('/__stub/sent')).json();
    assert.ok(verstuurd.length >= 2, `er zijn ${verstuurd.length} mails verstuurd; verwacht twee`);

    const bezoeker = verstuurd.find((m) => m.to.includes('doelbinding@toets.invalid'));
    assert.ok(bezoeker, 'er is geen mail aan de bezoeker verstuurd');
    assert.ok(!bezoeker.html.includes(telefoon),
      'het telefoonnummer staat in de mail aan de bezoeker; dat dient de OPVOLGING en niet de LEVERING');

    /* EN DE SALESMAIL MAG HET WEL — anders is de proef niet onderscheidend en
       zou een route die ALLES weglaat er ook door komen. */
    const sales = verstuurd.find((m) => !m.to.includes('doelbinding@toets.invalid'));
    assert.ok(sales, 'er is geen salesmelding verstuurd');
    assert.ok(sales.html.includes(telefoon),
      'het telefoonnummer staat NIET in de salesmelding; dan is de opvolging onmogelijk gemaakt');
  });

  test('de weigering staat in het logboek, met de veldnaam en zonder de waarde', async () => {
    await wacht(250);
    assert.match(uitvoer, /\[doelbinding\] doel=LEVERING geweigerd=phone/,
      'de weigering van het telefoonnummer staat niet in het logboek');
    assert.ok(!uitvoer.includes('0687654321'),
      'de logregel draagt de WAARDE van het telefoonnummer');
  });
});

/* ========================================================================== */
describe('het register is opvraagbaar, maar niet publiek', () => {
  test('zonder sleutel geeft de route 401', async () => {
    const r = await haal('/api/intern/privacy/doelbinding');
    assert.equal(r.status, 401);
  });

  test('met de sleutel geeft zij het register, zonder enige waarde', async () => {
    const r = await haal('/api/intern/privacy/doelbinding', {
      headers: { 'x-beheer-sleutel': BEHEERSLEUTEL },
    });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.deepEqual(Object.keys(j.register).sort(), Object.keys(mod.DOELREGISTER).sort());
    assert.ok(j.conceptbeleid.includes('RELEASE-VOORWAARDEN'),
      'het register verwijst niet naar het conceptbeleid');
    const alsTekst = JSON.stringify(j);
    assert.ok(!alsTekst.includes(BEHEERSLEUTEL), 'het register draagt de beheersleutel');
    assert.ok(!/0[1-9][0-9]{7,}/.test(alsTekst), 'het register draagt een telefoonnummervorm');
  });
});

/* ========================================================================== */
describe('gegevensinzage — dezelfde handtekening als de PDF, niets erbij', () => {
  /** Een rapportage met een nagebootste aanvraag in de wegwerpopslag. */
  function zetRapportageKlaar(id, aanvraag) {
    const map = join(OPSLAG, id);
    mkdirSync(map, { recursive: true });
    writeFileSync(join(map, 'meta.json'), `${JSON.stringify({
      rapport_id: id,
      status: 'GEREED',
      aangemaakt: new Date().toISOString(),
      vervalt: new Date(Date.now() + 86_400_000).toISOString(),
      aanvraag,
      modules: [],
    }, null, 2)}\n`);
  }

  const onderteken = (id, vervalt) => createHmac('sha256', UITGIFTESLEUTEL)
    .update(`v1.${id}.${vervalt}`).digest('base64url');

  test('met een geldige verwijzing krijgt de aanvrager zijn eigen gegevens', async () => {
    const id = randomBytes(16).toString('base64url');
    zetRapportageKlaar(id, {
      vastgoedtype: 'kantoor', straat: 'Toetsstraat', huisnummer: '1',
      postcode: '3000AB', plaats: 'Toetsdorp', synthetisch: true,
    });
    const vervalt = Math.floor(Date.now() / 1000) + 3600;
    const r = await haal(`/r/${id}/inzage?t=${vervalt}&s=${onderteken(id, vervalt)}`);
    assert.equal(r.status, 200, `de inzage antwoordde ${r.status}`);
    const j = await r.json();
    assert.equal(j.rapport_id, id);
    const velden = j.bewaard.map((b) => b.veld).sort();
    assert.deepEqual(velden, ['huisnummer', 'plaats', 'postcode', 'straat', 'synthetisch', 'vastgoedtype']);
    for (const b of j.bewaard) {
      assert.ok(String(b.doel || '').length > 10, `${b.veld} draagt geen doel`);
      assert.ok(!/GEEN DOEL VASTGELEGD/.test(b.doel), `${b.veld} heeft geen vastgelegd doel`);
    }
  });

  test('de inzage noemt ook wat er NIET is bewaard', async () => {
    const id = randomBytes(16).toString('base64url');
    zetRapportageKlaar(id, { vastgoedtype: 'kantoor' });
    const vervalt = Math.floor(Date.now() / 1000) + 3600;
    const j = await (await haal(`/r/${id}/inzage?t=${vervalt}&s=${onderteken(id, vervalt)}`)).json();
    const watNiet = j.niet_bewaard.map((x) => x.wat);
    for (const verwacht of ['naam', 'e-mailadres', 'telefoonnummer']) {
      assert.ok(watNiet.includes(verwacht), `'${verwacht}' staat niet in de lijst van niet-bewaarde gegevens`);
    }
    for (const x of j.niet_bewaard) assert.ok(String(x.waar || '').length > 5, `${x.wat} zegt niet waar het wel staat`);
  });

  test('een veld ZONDER vastgelegd doel leest als bevinding en niet als leeg', async () => {
    /* VALKUIL 3: een afwezige waarde die als waarde leest. Zou de opslaglaag
       een veld toelaten dat niet in INZAGE_DOELEN staat, dan hoort de
       aanvrager dat te LEZEN. */
    const id = randomBytes(16).toString('base64url');
    zetRapportageKlaar(id, { vastgoedtype: 'kantoor', een_nieuw_veld: 'waarde' });
    const vervalt = Math.floor(Date.now() / 1000) + 3600;
    const j = await (await haal(`/r/${id}/inzage?t=${vervalt}&s=${onderteken(id, vervalt)}`)).json();
    const nieuw = j.bewaard.find((b) => b.veld === 'een_nieuw_veld');
    assert.ok(nieuw, 'het onbekende veld staat niet in de inzage');
    assert.match(nieuw.doel, /GEEN DOEL VASTGELEGD/);
  });

  test('zonder handtekening is er geen inzage', async () => {
    const id = randomBytes(16).toString('base64url');
    zetRapportageKlaar(id, { vastgoedtype: 'kantoor' });
    const r = await haal(`/r/${id}/inzage`);
    assert.ok(r.status >= 400, `inzage zonder handtekening antwoordde ${r.status}`);
    const tekst = await r.text();
    assert.ok(!tekst.includes('Toetsstraat') && !tekst.includes('kantoor'),
      'het antwoord draagt de gegevens van de rapportage');
  });

  test('met een handtekening van een ANDERE sleutel is er geen inzage', async () => {
    const id = randomBytes(16).toString('base64url');
    zetRapportageKlaar(id, { vastgoedtype: 'kantoor' });
    const vervalt = Math.floor(Date.now() / 1000) + 3600;
    const vals = createHmac('sha256', `us-${randomBytes(32).toString('base64url')}`)
      .update(`v1.${id}.${vervalt}`).digest('base64url');
    const r = await haal(`/r/${id}/inzage?t=${vervalt}&s=${vals}`);
    assert.ok(r.status >= 400);
    assert.equal((await r.json()).fout, 'ONGELDIG');
  });

  test('een VERLOPEN handtekening geeft VERLOPEN en geen gegevens', async () => {
    const id = randomBytes(16).toString('base64url');
    zetRapportageKlaar(id, { vastgoedtype: 'kantoor' });
    const vervallen = Math.floor(Date.now() / 1000) - 60;
    const r = await haal(`/r/${id}/inzage?t=${vervallen}&s=${onderteken(id, vervallen)}`);
    assert.ok(r.status >= 400);
    assert.equal((await r.json()).fout, 'VERLOPEN');
  });

  test('een ONBEKEND id geeft dezelfde vorm als een verlopen rapportage', async () => {
    /* ANDERS IS DE ROUTE EEN ID-ORAKEL. */
    const onbekend = randomBytes(16).toString('base64url');
    const vervalt = Math.floor(Date.now() / 1000) + 3600;
    const a = await haal(`/r/${onbekend}/inzage?t=${vervalt}&s=${onderteken(onbekend, vervalt)}`);

    const verlopen = randomBytes(16).toString('base64url');
    const map = join(OPSLAG, verlopen);
    mkdirSync(map, { recursive: true });
    writeFileSync(join(map, 'meta.json'), `${JSON.stringify({
      rapport_id: verlopen, status: 'GEREED',
      aangemaakt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      vervalt: new Date(Date.now() - 86_400_000).toISOString(),
      aanvraag: { vastgoedtype: 'kantoor' }, modules: [],
    }, null, 2)}\n`);
    const b = await haal(`/r/${verlopen}/inzage?t=${vervalt}&s=${onderteken(verlopen, vervalt)}`);

    assert.equal(a.status, b.status, 'een onbekend en een verlopen id geven een andere status');
    assert.deepEqual(await a.json(), await b.json(),
      'een onbekend en een verlopen id geven een ander antwoord; dan verraadt de route welke id\'s bestaan');
  });

  test('de inzageroute neemt de PDF-route niet over', async () => {
    /* `/r/:id/inzage` is dieper dan `/r/:id`; express matcht op volgorde en
       padlengte, maar dat is hier NAGEMETEN in plaats van aangenomen. */
    const id = randomBytes(16).toString('base64url');
    zetRapportageKlaar(id, { vastgoedtype: 'kantoor' });
    const vervalt = Math.floor(Date.now() / 1000) + 3600;
    const pdf = await haal(`/r/${id}?t=${vervalt}&s=${onderteken(id, vervalt)}`);
    const soort = pdf.headers.get('content-type') || '';
    const j = await pdf.json().catch(() => null);
    assert.ok(!j || j.bewaard === undefined,
      'de PDF-route antwoordt met een inzagelading; de twee routes zijn verwisseld');
    assert.ok(!soort.includes('x-inzage'), 'de PDF-route draagt een inzage-inhoudssoort');
  });
});
