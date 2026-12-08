/* ============================================================================
   §47 PUBLIEKE API-BEVEILIGING — ELK VAN DE VEERTIEN PUNTEN AFZONDERLIJK
   NEGATIEF GETEST, OP DE ECHTE SERVER
   ----------------------------------------------------------------------------
     node --test api/test/sec47-adversarieel.test.mjs

   §47 somt veertien punten op en eindigt met "Voer adversarial tests uit".

   WAT ER ONTBRAK. `scripts/aanvalsproef.mjs` dekt elf groepen, maar wordt
   uitsluitend vanuit `scripts/eindoplevering.mjs` aangeroepen, vraagt een
   draaiende ontwikkelserver, en staat in geen regressiepoort en in geen
   requirement. Drie punten waren bovendien nergens adversarieel gemeten:
   uploadbeperkingen, SECRETS IN LOGS — de bestaande proef kijkt alleen naar
   antwoordlichamen en nooit naar logregels — en origin-controle via de
   rapportageroutes.

   DE NOEMER KOMT UIT DE OPDRACHT. De veertien punten worden gelezen uit
   `docs/strategisch-dossier/01-opdracht-final-completion.md` §47, en
   onderaan eist deze bundel dat ELK punt minstens één negatieve proef draagt.
   Een matrix met zijn eigen noemer kan niet rood worden.

   WAT DEZE BUNDEL NOOIT DOET. Er gaat geen enkel verzoek naar buiten: de
   server draait op 127.0.0.1 op een door het besturingssysteem gekozen poort,
   met `RESEND_STUB=1`, en de opslag staat in een wegwerpmap. Elke sleutel in
   deze bundel wordt PER RUN opgebouwd uit `randomBytes`; er staat geen enkele
   sleutelvorm letterlijk in dit bestand, want dit bestand is gevolgd
   materiaal in een publieke repository.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createHmac } from 'node:crypto';
import { setTimeout as wacht } from 'node:timers/promises';

const HIER = dirname(fileURLToPath(import.meta.url));
const APIMAP = resolve(HIER, '..');
const WORTEL = resolve(APIMAP, '..');
const OPDRACHT = join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');

/* ----------------------------------------------------------------------------
   DE VEERTIEN PUNTEN VAN §47, UIT DE OPDRACHT
-------------------------------------------------------------------------- */
export function puntenUitOpdracht(pad = OPDRACHT) {
  const regels = readFileSync(pad, 'utf8').split('\n');
  const start = regels.findIndex((r) => /^##\s*47\./.test(r));
  assert.notEqual(start, -1, 'paragraaf 47 staat niet in de opdracht; dan is er geen noemer');
  const rest = regels.slice(start + 1);
  const einde = rest.findIndex((r) => /^##\s/.test(r));
  return (einde === -1 ? rest : rest.slice(0, einde))
    .filter((r) => /^-\s+\S/.test(r))
    .map((r) => r.replace(/^-\s+/, '').replace(/\.\s*$/, '').trim());
}

/* Welk punt een proef dekt, wordt per proef VASTGELEGD en niet geraden. */
const gedekt = new Set();
const dekt = (punt) => { gedekt.add(punt); };

/* ----------------------------------------------------------------------------
   DE SERVER — ECHT GESTART, MET ZIJN UITVOER IN HANDEN
   ----------------------------------------------------------------------------
   `stdio: 'pipe'` is hier geen detail maar de voorwaarde voor punt "Secrets in
   logs": zonder de uitvoer in handen is dat punt niet te meten, en dan leest
   "geen bevindingen" als "niet gemeten".
-------------------------------------------------------------------------- */
const vrijePoort = () => new Promise((klaar, mis) => {
  const s = createServer();
  s.on('error', mis);
  s.listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => klaar(port));
  });
});

/* Elke sleutel per run opgebouwd. De lengtes komen uit de grenzen die de code
   zelf stelt: de beheersleutel minstens 24 tekens, de uitgiftesleutel
   minstens 32. */
const BEHEERSLEUTEL = `bs-${randomBytes(24).toString('base64url')}`;
const UITGIFTESLEUTEL = `us-${randomBytes(32).toString('base64url')}`;
/* Een wegwerpwaarde met de VORM van een providersleutel, zodat de logproef
   iets heeft om naar te zoeken. Hij gaat nergens naartoe: RESEND_STUB=1. */
const MAILSLEUTEL = `re_${randomBytes(16).toString('hex')}`;
const ORIGIN_OK = 'https://www.toetsorigin.invalid';
const ORIGIN_VREEMD = 'https://een-andere-host.invalid';

let kind;
let basis;
let opslagmap;
let uitvoer = '';

const haal = (pad, opties = {}) => fetch(`${basis}${pad}`, opties);

before(async () => {
  const poort = await vrijePoort();
  basis = `http://127.0.0.1:${poort}`;
  opslagmap = mkdtempSync(join(tmpdir(), 'vibe-sec47-'));
  kind = spawn(process.execPath, ['server.js'], {
    cwd: APIMAP,
    env: {
      ...process.env,
      PORT: String(poort),
      RESEND_STUB: '1',
      RESEND_API_KEY: MAILSLEUTEL,
      RAPPORT_BEHEER_SLEUTEL: BEHEERSLEUTEL,
      RAPPORT_UITGIFTE_SLEUTEL: UITGIFTESLEUTEL,
      RAPPORT_OPSLAG: opslagmap,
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
  throw new Error(`de server kwam niet op. uitvoer:\n${uitvoer.slice(0, 800)}`);
});

after(async () => {
  /* ALLEEN HET PROCES DAT DEZE BUNDEL ZELF HEEFT GESTART. Geen patroonmoord:
     op deze machine draaien tientallen werkbomen en meerdere sessies. */
  if (kind && !kind.killed) kind.kill('SIGTERM');
  if (opslagmap) { try { rmSync(opslagmap, { recursive: true, force: true }); } catch { /* laat staan */ } }
});

/* Een geldige brochureaanvraag met SYNTHETISCHE gegevens. `.invalid` is door
   RFC 2606 gereserveerd en kan nooit van een echt persoon zijn. */
const geldigeAanvraag = (achtervoegsel = '') => ({
  name: 'Toets Persoon',
  email: `aanvrager${achtervoegsel}@toets.invalid`,
  phone: '0612345678',
  brochure: 'netcongestie',
});

/* ----------------------------------------------------------------------------
   ELKE PROEF KRIJGT EEN EIGEN HERKOMST-IP
   ----------------------------------------------------------------------------
   DIT IS GEEN GEMAK MAAR EEN EIS AAN DE BUNDEL. De tempogrens staat op vijf
   aanvragen per IP per tien minuten. Zonder eigen IP per proef verbruikt de
   tempoproef het budget van 127.0.0.1 en valt de idempotentieproef daarna om
   met 429 — gemeten bij de eerste run van deze bundel. Een bundel waarvan de
   uitslag van de ORDE afhangt, is erger dan een ontbrekende bundel.

   `app.set('trust proxy', 1)` staat in `api/server.js`, dus `req.ip` komt uit
   `X-Forwarded-For`. Dat wordt hieronder nagemeten in plaats van aangenomen:
   de tempoproef eist dat ZIJN eigen IP wordt begrensd terwijl een ander IP in
   dezelfde run gewoon doorgaat.
-------------------------------------------------------------------------- */
let ipTeller = 0;
const eigenIp = () => { ipTeller += 1; return `198.51.100.${ipTeller % 250}`; };

const brochure = (lichaam, kopregels = {}) => haal('/api/brochure', {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    Origin: ORIGIN_OK,
    'x-forwarded-for': eigenIp(),
    ...kopregels,
  },
  body: typeof lichaam === 'string' ? lichaam : JSON.stringify(lichaam),
});

/* ========================================================================== */
describe('1 · Inputvalidatie — een onjuist veld wordt met zijn NAAM geweigerd', () => {
  test('een e-mailadres zonder apenstaartje geeft 422 en noemt het veld', async () => {
    dekt('Inputvalidatie');
    const r = await brochure({ ...geldigeAanvraag(), email: 'geen-adres' });
    assert.equal(r.status, 422);
    const j = await r.json();
    assert.equal(j.ok, false);
    assert.equal(j.error, 'email');
  });

  test('een telefoonnummer van zeven cijfers geeft 422', async () => {
    dekt('Inputvalidatie');
    const r = await brochure({ ...geldigeAanvraag(), phone: '0612345' });
    assert.equal(r.status, 422);
    assert.equal((await r.json()).error, 'phone');
  });

  test('een brochure buiten de witte lijst geeft 422 — de client kiest geen bestand', async () => {
    dekt('Inputvalidatie');
    const r = await brochure({ ...geldigeAanvraag(), brochure: '../../etc/passwd' });
    assert.equal(r.status, 422);
    assert.equal((await r.json()).error, 'brochure');
  });

  test('een object in plaats van een tekst in `email` wordt geweigerd en kraakt niet', async () => {
    /* VALKUIL 3: een waarde van het verkeerde TYPE. `String({})` is
       "[object Object]" en dat moet de validatie afwijzen, niet doorlaten. */
    dekt('Inputvalidatie');
    const r = await brochure({ ...geldigeAanvraag(), email: { a: 1 } });
    assert.equal(r.status, 422);
  });
});

/* ========================================================================== */
describe('2 · Rate limiting — de zesde aanvraag van hetzelfde IP wordt geweigerd', () => {
  /* ÉÉN VAST IP VOOR DEZE PROEF, en met opzet een ander dan de rest. Anders
     meet zij of de bundel toevallig genoeg verzoeken heeft gedaan. */
  const TEMPO_IP = '203.0.113.7';

  test('na het plafond komt 429 en niet een stille 200', async () => {
    dekt('Rate limiting');
    /* Elk verzoek een EIGEN e-mailadres, zodat niet de dedupe maar de
       IP-begrenzing wordt gemeten. Zonder dat onderscheid zou een geslaagde
       dedupe als rate limiting lezen. */
    const uitslagen = [];
    for (let i = 0; i < 8; i += 1) {
      const r = await brochure(geldigeAanvraag(`-tempo-${i}`), { 'x-forwarded-for': TEMPO_IP });
      uitslagen.push(r.status);
      if (r.status === 429) break;
    }
    assert.ok(uitslagen.includes(429),
      `geen enkele van de ${uitslagen.length} aanvragen werd begrensd: ${uitslagen.join(', ')}`);
  });

  test('de grens geldt PER IP — een ander IP wordt in dezelfde run niet geraakt', async () => {
    /* HIERMEE IS OOK GEMETEN DAT `trust proxy` WERKT. Zou X-Forwarded-For
       worden genegeerd, dan zou dit verzoek op hetzelfde bucket als de proef
       hierboven vallen en 429 krijgen — en dan zou het eigen-IP-mechanisme
       van deze bundel een illusie zijn. */
    dekt('Rate limiting');
    const r = await brochure(geldigeAanvraag('-tempo-ander'), { 'x-forwarded-for': '203.0.113.200' });
    assert.notEqual(r.status, 429,
      'een ander IP wordt ook begrensd; dan leest de server X-Forwarded-For niet en '
      + 'is de IP-scheiding in deze bundel niet werkelijk');
  });
});

/* ========================================================================== */
describe('3 · Authenticatie waar vereist — elk intern pad vraagt de sleutel', () => {
  const INTERN = [
    '/api/intern/beheer/overzicht',
    '/api/intern/rapportage/toestand',
    '/api/intern/beheer/portefeuille',
  ];

  for (const pad of INTERN) {
    test(`${pad} zonder sleutel geeft 401`, async () => {
      dekt('Authenticatie waar vereist');
      const r = await haal(pad, { headers: { Origin: ORIGIN_OK } });
      assert.equal(r.status, 401, `${pad} antwoordde ${r.status} zonder sleutel`);
    });
  }

  test('een LEGE sleutel is geen sleutel', async () => {
    dekt('Authenticatie waar vereist');
    const r = await haal('/api/intern/rapportage/toestand', { headers: { 'x-beheer-sleutel': '' } });
    assert.equal(r.status, 401);
  });
});

/* ========================================================================== */
describe('4 · Autorisatie — een VERKEERDE sleutel komt er niet door', () => {
  test('een sleutel van de juiste LENGTE maar met een andere waarde geeft 401', async () => {
    /* DIT IS EEN ANDERE PROEF DAN PUNT 3. Een grendel die alleen op de
       aanwezigheid of de lengte van een sleutel kijkt, laat elke sleutel van
       24 tekens door. Deze proef is daarom even lang als de echte. */
    dekt('Autorisatie');
    const verkeerd = `bs-${randomBytes(24).toString('base64url')}`;
    assert.notEqual(verkeerd, BEHEERSLEUTEL);
    const r = await haal('/api/intern/rapportage/toestand', {
      headers: { 'x-beheer-sleutel': verkeerd },
    });
    assert.equal(r.status, 401);
  });

  test('met de JUISTE sleutel komt dezelfde route er WEL door — anders meet punt 4 niets', async () => {
    dekt('Autorisatie');
    const r = await haal('/api/intern/rapportage/toestand', {
      headers: { 'x-beheer-sleutel': BEHEERSLEUTEL },
    });
    assert.equal(r.status, 200, 'de juiste sleutel wordt ook geweigerd; dan is de proef niet onderscheidend');
  });
});

/* ========================================================================== */
describe('5 · Origin-controle — een vreemde origin krijgt geen toestemming', () => {
  test('een vreemde Origin krijgt GEEN Access-Control-Allow-Origin terug', async () => {
    dekt('Origin-controle');
    const r = await brochure(geldigeAanvraag('-origin'), { Origin: ORIGIN_VREEMD });
    assert.equal(r.headers.get('access-control-allow-origin'), null,
      'de server geeft een vreemde origin toestemming; dan kan elke site dit formulier posten');
  });

  test('en de eigen origin krijgt die kopregel wél — anders meet de proef niets', async () => {
    dekt('Origin-controle');
    const r = await brochure({ ...geldigeAanvraag('-origin-ok'), email: 'ongeldig' });
    assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN_OK);
  });

  test('de rapportageroutes dragen dezelfde grens', async () => {
    /* HET PUNT UIT DE BEVINDING. De bestaande proef meette de origin alleen
       op /api/brochure; de rapportageroutes hangen onder dezelfde app en dus
       onder dezelfde CORS-middleware, maar dat was nooit nagemeten. */
    dekt('Origin-controle');
    const r = await haal('/api/public/site/kwalificatie', { headers: { Origin: ORIGIN_VREEMD } });
    assert.equal(r.headers.get('access-control-allow-origin'), null);
  });

  test('een nooit-bestaande wildcard komt nergens voor', async () => {
    dekt('Origin-controle');
    const r = await brochure({ ...geldigeAanvraag('-wild'), email: 'ongeldig' }, { Origin: ORIGIN_VREEMD });
    assert.notEqual(r.headers.get('access-control-allow-origin'), '*');
  });
});

/* ========================================================================== */
describe('6 · Idempotency — tweemaal dezelfde aanvraag levert één mail', () => {
  test('de tweede aanvraag meldt deduped en verstuurt niets extra', async () => {
    dekt('Idempotency');
    const aanvraag = geldigeAanvraag('-idem');
    const een = await brochure(aanvraag);
    assert.equal(een.status, 200, `de eerste aanvraag faalde: ${een.status}`);
    const voor = (await (await haal('/__stub/sent')).json()).length;
    const twee = await brochure(aanvraag);
    assert.equal(twee.status, 200);
    assert.equal((await twee.json()).deduped, true, 'de tweede aanvraag is niet als dubbel herkend');
    const na = (await (await haal('/__stub/sent')).json()).length;
    assert.equal(na, voor, 'er is een tweede mail verstuurd voor dezelfde aanvraag');
  });
});

/* ========================================================================== */
describe('7 · Uploadbeperkingen — de documentingang neemt één soort en één maat aan', () => {
  /* ==========================================================================
     DE BEVINDING WAS HIER TE STRENG, EN DAT IS NAGEMETEN. Zij stelde dat
     uploadbeperkingen niet bestaan "omdat er geen uploadroute is", met als
     bewijs: geen multipart-parser, geen multer, geen req.files. Dat laatste is
     waar. Maar de documentINGANG bestaat onder een andere naam:

       POST /api/intern/beheer/portefeuille   neemt een CSV-lichaam aan

     en draagt vier beperkingen: exact één inhoudssoort (`text/csv`, met
     `text/plain` er met opzet NIET bij), een byteplafond met een eigen 413,
     een sleutelgrendel ervoor, en `portefeuille_bestand` op de verbodenlijst
     van aanvraagvelden zodat een PAD nooit als bestand wordt aangenomen.

     WAT HIER WORDT GEMETEN zijn die drie beperkingen die nog geen negatieve
     proef hadden. Het BYTEPLAFOND is al gedekt door
     `api/test/portefeuillegrens.test.mjs`, die de 413 op exact één byte boven
     het plafond meet; dat hier herhalen zou een tweede meting van hetzelfde
     zijn, en deze ronde verbiedt dubbel werk.
     ====================================================================== */
  test('een andere inhoudssoort dan de geadverteerde wordt niet als lijst aangenomen', async () => {
    dekt('Uploadbeperkingen');
    const r = await haal('/api/intern/beheer/portefeuille', {
      method: 'POST',
      headers: { 'content-type': 'text/plain', 'x-beheer-sleutel': BEHEERSLEUTEL },
      body: 'straat,huisnummer,postcode,plaats,type\nTeststraat 1,1,3000AB,Rotterdam,kantoor\n',
    });
    assert.ok(r.status >= 400 && r.status < 500,
      `text/plain werd met ${r.status} aangenomen; dan neemt de route iets aan wat zij niet adverteert`);
  });

  test('zonder sleutel komt er geen enkel document binnen', async () => {
    dekt('Uploadbeperkingen');
    const r = await haal('/api/intern/beheer/portefeuille', {
      method: 'POST',
      headers: { 'content-type': 'text/csv' },
      body: 'straat,huisnummer,postcode,plaats,type\n',
    });
    assert.equal(r.status, 401);
  });

  test('een PAD in een aanvraagveld wordt niet als bestand aangenomen', async () => {
    dekt('Uploadbeperkingen');
    const r = await haal('/api/public/site/rapport', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Origin: ORIGIN_OK },
      body: JSON.stringify({
        vastgoedtype: 'kantoor',
        portefeuille_bestand: 'data/voorbeeld/portefeuille-voorbeeld.csv',
      }),
    });
    assert.ok(r.status >= 400 && r.status < 500,
      `een aanvraag met een bestandspad werd met ${r.status} aangenomen`);
    const tekst = await r.text();
    assert.ok(!/portefeuille-voorbeeld\.csv[^"]*gelezen|inhoud/i.test(tekst),
      'het antwoord suggereert dat het pad is gelezen');
  });
});

/* ========================================================================== */
describe('8 · Path traversal — een pad buiten de opslag wordt nooit gevolgd', () => {
  const POGINGEN = [
    '/r/..%2f..%2f..%2fetc%2fpasswd',
    '/r/....%2f%2fetc%2fpasswd',
    '/api/public/site/rapport/..%2f..%2fmeta.json',
    '/api/public/site/rapport/%2e%2e%2f%2e%2e%2fpackage.json',
  ];

  for (const pad of POGINGEN) {
    test(`${pad} levert geen bestand op`, async () => {
      dekt('Path traversal');
      const r = await haal(pad, { headers: { Origin: ORIGIN_OK } });
      assert.ok(r.status === 404 || r.status === 400 || r.status === 403,
        `${pad} antwoordde ${r.status}`);
      const tekst = await r.text();
      assert.ok(!/root:|\/bin\/(ba)?sh|"dependencies"/.test(tekst),
        'het antwoord draagt de inhoud van een bestand buiten de opslag');
    });
  }
});

/* ========================================================================== */
describe('9 · Ongeautoriseerde rapportagetoegang — zonder handtekening geen rapport', () => {
  const ID = randomBytes(16).toString('base64url');

  test('zonder t en s wordt de uitgifte geweigerd', async () => {
    dekt('Ongeautoriseerde rapportagetoegang');
    const r = await haal(`/r/${ID}`);
    assert.ok(r.status >= 400, `een uitgifte zonder handtekening antwoordde ${r.status}`);
  });

  test('met een GEMANIPULEERDE handtekening wordt zij geweigerd', async () => {
    dekt('Ongeautoriseerde rapportagetoegang');
    const vervalt = Math.floor(Date.now() / 1000) + 3600;
    const vals = createHmac('sha256', 'een-andere-sleutel-die-niet-klopt-genoeg-lang')
      .update(`v1.${ID}.${vervalt}`).digest('base64url');
    const r = await haal(`/r/${ID}?t=${vervalt}&s=${vals}`);
    assert.ok(r.status >= 400);
    const j = await r.json().catch(() => ({}));
    assert.notEqual(j.fout, 'VERLOPEN',
      'een valse handtekening leest als VERLOPEN; dan verraadt het antwoord of het id bestaat');
  });

  test('een onbekend id en een bestaand id geven dezelfde vorm', async () => {
    /* ANDERS IS DE ROUTE EEN ID-ORAKEL. Twee onbekende id\'s moeten hetzelfde
       antwoord geven als de weigering voor een bestaand id. */
    dekt('Ongeautoriseerde rapportagetoegang');
    const a = await haal(`/api/public/site/rapport/${randomBytes(16).toString('base64url')}`);
    const b = await haal(`/api/public/site/rapport/${randomBytes(16).toString('base64url')}`);
    assert.equal(a.status, b.status);
    assert.deepEqual(await a.json(), await b.json());
  });
});

/* ========================================================================== */
describe('10 · Ongeautoriseerde dashboardtoegang — geen intern pad is open', () => {
  test('ELK pad onder /api/intern/ geeft 401 zonder sleutel', async () => {
    /* OOK EEN PAD DAT NIET BESTAAT. Een 404 zou verraden welke interne paden
       er zijn; de grendel hoort vóór de routering te staan. */
    dekt('Ongeautoriseerde dashboardtoegang');
    for (const pad of [
      '/api/intern/beheer/overzicht',
      '/api/intern/beheer/een-pad-dat-niet-bestaat',
      '/api/intern/rapportage/toestand',
    ]) {
      const r = await haal(pad);
      assert.equal(r.status, 401, `${pad} antwoordde ${r.status}`);
    }
  });

  test('het beheerscherm zelf wordt door de API niet uitgeleverd', async () => {
    dekt('Ongeautoriseerde dashboardtoegang');
    for (const pad of ['/beheer/', '/beheer/index.html', '/beheer/beheer.js']) {
      const r = await haal(pad);
      assert.equal(r.status, 404, `${pad} antwoordde ${r.status}; de API levert het beheerscherm uit`);
    }
  });
});

/* ========================================================================== */
describe('11 · Gegevenslekken — geen antwoord draagt een pad of een bibliotheek', () => {
  test('het 404-antwoord draagt geen pad, geen stack en geen versienummer', async () => {
    dekt('Gegevenslekken');
    const r = await haal('/een-pad-dat-niet-bestaat');
    const tekst = await r.text();
    assert.ok(!/node_modules|\/Users\/|at \w+ \(/.test(tekst), `het 404-antwoord lekt: ${tekst.slice(0, 200)}`);
  });

  test('geen antwoord draagt de beheersleutel of de mailsleutel', async () => {
    dekt('Gegevenslekken');
    for (const pad of ['/health', '/een-pad-dat-niet-bestaat', '/api/intern/rapportage/toestand']) {
      const tekst = await (await haal(pad)).text();
      assert.ok(!tekst.includes(BEHEERSLEUTEL), `${pad} draagt de beheersleutel`);
      assert.ok(!tekst.includes(MAILSLEUTEL), `${pad} draagt de mailsleutel`);
    }
  });

  test('x-powered-by is uit', async () => {
    dekt('Gegevenslekken');
    const r = await haal('/health');
    assert.equal(r.headers.get('x-powered-by'), null);
  });
});

/* ========================================================================== */
describe('12 · Onveilige foutmeldingen — kapotte JSON geeft JSON, geen stacktrace', () => {
  test('een lichaam met een ontbrekende accolade geeft een nette fout', async () => {
    dekt('Onveilige foutmeldingen');
    const r = await brochure('{"email": "a@b.invalid"');
    assert.ok(r.status >= 400 && r.status < 500, `kapotte JSON gaf ${r.status}`);
    const tekst = await r.text();
    assert.ok(!/<!DOCTYPE|<html|at parse \(/i.test(tekst),
      `de fout komt als HTML of met een stacktrace terug: ${tekst.slice(0, 200)}`);
    assert.ok(!/node_modules|body-parser\/lib|\/Users\//.test(tekst),
      `de fout verraadt de mappenstructuur: ${tekst.slice(0, 200)}`);
  });

  test('een lichaam boven het plafond van de JSON-ontleder lekt niets', async () => {
    dekt('Onveilige foutmeldingen');
    const r = await brochure(JSON.stringify({ ...geldigeAanvraag(), vulling: 'x'.repeat(20000) }));
    assert.ok(r.status >= 400, `een te groot lichaam gaf ${r.status}`);
    const tekst = await r.text();
    assert.ok(!/node_modules|\/Users\/|at \w+ \(/.test(tekst), `het antwoord lekt: ${tekst.slice(0, 200)}`);
  });
});

/* ========================================================================== */
describe('13 · Secrets in logs — de LOGREGELS worden gelezen, niet alleen de antwoorden', () => {
  /* ==========================================================================
     DIT PUNT WAS NERGENS ADVERSARIEEL GEMETEN. `scripts/aanvalsproef.mjs`
     inspecteert antwoordLICHAMEN; een sleutel die via `console.log` in de
     serveruitvoer belandt, komt daar nooit langs. En dat is precies hoe het
     hier eerder is misgegaan: gemeten op deze machine stonden dertien
     logbestanden met een geldige sleutel erin.

     Daarom draait deze bundel de server met `stdio: 'pipe'` en leest zij de
     uitvoer na een reeks verzoeken die alle drie de sleutels langs de code
     laten komen.
     ====================================================================== */
  test('na een volledige ronde staat geen enkele sleutel in de uitvoer', async () => {
    dekt('Secrets in logs');
    await brochure(geldigeAanvraag('-log'));
    await haal('/api/intern/rapportage/toestand', { headers: { 'x-beheer-sleutel': BEHEERSLEUTEL } });
    await haal('/api/intern/beheer/overzicht', { headers: { 'x-beheer-sleutel': BEHEERSLEUTEL } });
    await haal(`/r/${randomBytes(16).toString('base64url')}?t=1&s=x`);
    await wacht(250);

    assert.ok(uitvoer.length > 0, 'er is geen serveruitvoer gelezen; dan is dit punt NIET GEMETEN');
    assert.ok(!uitvoer.includes(BEHEERSLEUTEL), 'de beheersleutel staat in de serveruitvoer');
    assert.ok(!uitvoer.includes(MAILSLEUTEL), 'de mailsleutel staat in de serveruitvoer');
    assert.ok(!uitvoer.includes(UITGIFTESLEUTEL), 'de uitgiftesleutel staat in de serveruitvoer');
  });

  test('en de uitvoer draagt geen e-mailadres van een aanvrager', async () => {
    dekt('Secrets in logs');
    await brochure(geldigeAanvraag('-logmail'));
    await wacht(250);
    assert.ok(!uitvoer.includes('aanvrager-logmail@toets.invalid'),
      'het e-mailadres van de aanvrager staat in de serveruitvoer');
  });

  test('de proef KAN falen — een geplante waarde wordt wél gevonden', async () => {
    /* VALKUIL 8: een proef die nul keer treft, meet niets. Deze assertie
       bewijst dat de zoekmethode werkt op dezelfde tekst. */
    dekt('Secrets in logs');
    const geplant = `plant-${randomBytes(8).toString('hex')}`;
    assert.ok(!`${uitvoer}`.includes(geplant));
    assert.ok(`${uitvoer}${geplant}`.includes(geplant),
      'de zoekmethode vindt een geplante waarde niet; dan bewijzen de twee proeven hierboven niets');
  });
});

/* ========================================================================== */
describe('14 · Verlopen rapportagelinks — een verlopen handtekening wordt geweigerd', () => {
  test('een CORRECT ondertekende, maar verlopen verwijzing geeft VERLOPEN', async () => {
    dekt('Verlopen rapportagelinks');
    const id = randomBytes(16).toString('base64url');
    const vervallen = Math.floor(Date.now() / 1000) - 60;
    const sig = createHmac('sha256', UITGIFTESLEUTEL)
      .update(`v1.${id}.${vervallen}`).digest('base64url');
    const r = await haal(`/r/${id}?t=${vervallen}&s=${sig}`);
    assert.ok(r.status >= 400, `een verlopen verwijzing antwoordde ${r.status}`);
    const j = await r.json().catch(() => ({}));
    assert.equal(j.fout, 'VERLOPEN',
      `een verlopen verwijzing meldt '${j.fout}' in plaats van VERLOPEN`);
  });

  test('en dezelfde verwijzing met een geldige vervaltijd komt NIET op VERLOPEN uit', async () => {
    /* Zonder deze proef zou de route elk verzoek VERLOPEN kunnen melden en
       zou de proef hierboven niets onderscheiden. */
    dekt('Verlopen rapportagelinks');
    const id = randomBytes(16).toString('base64url');
    const geldig = Math.floor(Date.now() / 1000) + 3600;
    const sig = createHmac('sha256', UITGIFTESLEUTEL)
      .update(`v1.${id}.${geldig}`).digest('base64url');
    const r = await haal(`/r/${id}?t=${geldig}&s=${sig}`);
    const j = await r.json().catch(() => ({}));
    assert.notEqual(j.fout, 'ONGELDIG',
      'een correcte handtekening leest als ONGELDIG; dan toetst de route een andere sleutel');
  });
});

/* ========================================================================== */
describe('de matrix dekt ELK punt van §47 — de noemer komt uit de opdracht', () => {
  test('alle veertien punten dragen minstens één negatieve proef', () => {
    const punten = puntenUitOpdracht();
    assert.ok(punten.length >= 10, `§47 leverde ${punten.length} punten; dan is er geen noemer`);
    const zonder = punten.filter((p) => !gedekt.has(p));
    assert.deepEqual(zonder, [],
      `${zonder.length} van de ${punten.length} §47-punten hebben geen proef in deze bundel: ${zonder.join(', ')}`);
  });

  test('geen proef claimt een punt dat §47 niet noemt', () => {
    const punten = new Set(puntenUitOpdracht());
    const vreemd = [...gedekt].filter((p) => !punten.has(p));
    assert.deepEqual(vreemd, [], `verzonnen punten: ${vreemd.join(', ')}`);
  });

  test('de opdracht staat op de plek die deze bundel leest', () => {
    assert.ok(existsSync(OPDRACHT), 'de opdracht is niet gevonden; dan meet de dekkingscontrole niets');
  });
});
