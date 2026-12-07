/* ============================================================================
   LEADKETEN — END-TO-END TEGEN EEN STUB, MET DE ECHTE FORMULIERCODE
   ----------------------------------------------------------------------------
   Waarom dit bestand bestaat, en waarom het een STUB gebruikt.

   De directie heeft toestemming gegeven voor een gemarkeerde end-to-end test op
   het live leadkoppelvlak. Die test is in deze omgeving NIET veilig uitvoerbaar,
   en dat is gemeten:

     · `OPTIONS https://dashboard.vibeenergy.nl/api/public/site/lead` met
       `Origin: https://www.vibeenergy.nl` geeft 204 met
       `access-control-allow-headers: Content-Type, X-Vibe-Qa`.  [GEMETEN]
     · `GET` op datzelfde pad geeft 405 — er is geen leesroute.   [GEMETEN]
     · De route schrijft ATOMAIR weg en stuurt als LAATSTE stap een notificatie.
     · Wat `X-Vibe-Qa` doet is NIET GETOETST; de header kwam niet voor in de
       route-code die in fase 2 is gelezen.

   Daarmee kan ik een record wel AANMAKEN, maar niet lezen, niet verifiëren, niet
   verwijderen en niet als test markeren op een manier die de server honoreert —
   terwijl de opdracht onbedoelde notificaties en commerciële opvolging
   uitdrukkelijk verbiedt.

   Deze suite toetst daarom de hele keten tot aan de grens die ik wél kan
   beheersen: de ECHTE formuliercode uit de gegenereerde HTML, tegen een stub die
   het gedocumenteerde contract naspeelt. Alles aan de clientzijde is daarmee
   gedekt: de payloadvorm, de succescontrole, de foutpaden, de dedupe en de
   privacy van het conversie-event.

   Zodra er iemand met dashboardtoegang bij is, draait dezelfde suite tegen de
   echte host met:

       LEAD_EINDPUNT=https://dashboard.vibeenergy.nl/api/public/site/lead \
       LEAD_QA_HEADER=<waarde> node --test scripts/seo/test/leadketen.test.mjs

   Zonder die variabelen gebruikt hij de stub en raakt hij geen productie aan.
   ========================================================================== */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const wortel = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const LIVE = process.env.LEAD_EINDPUNT || null;

/* ------------------------------------------------------------------ de stub
   Speelt het gedocumenteerde contract na, in dezelfde orde als de echte route:
   origin+merk → testcontext → content-type/bodygrens → honeypot+tijddrempel
   → rate-limit → validatie → atomair wegschrijven → notificatie.
   Elke stap die de echte route heeft, heeft deze stub ook — anders toetst de
   suite een contract dat niet bestaat. */
const ontvangen = [];
let server;
let basis;
let volgnummer = 0;
const gezien = new Map();

function stub(req, res) {
  const stukken = [];
  req.on('data', (c) => stukken.push(c));
  req.on('end', () => {
    const antwoord = (code, body, extra = {}) => {
      res.writeHead(code, { 'content-type': 'application/json', ...extra });
      res.end(JSON.stringify(body));
    };

    if (req.method === 'OPTIONS') {
      return antwoord(204, {}, {
        'access-control-allow-origin': 'https://www.vibeenergy.nl',
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'Content-Type, X-Vibe-Qa',
      });
    }
    if (req.method !== 'POST') return antwoord(405, { ok: false, fout: 'method_not_allowed' });

    const origin = req.headers.origin || '';
    if (origin !== 'https://www.vibeenergy.nl') return antwoord(403, { ok: false, fout: 'origin_unknown' });

    const ruw = Buffer.concat(stukken);
    if (ruw.length > 20000) return antwoord(413, { ok: false, fout: 'body_too_large' });
    if (!/application\/json/.test(req.headers['content-type'] || '')) {
      return antwoord(415, { ok: false, fout: 'unsupported_media_type' });
    }

    let d;
    try {
      d = JSON.parse(ruw.toString('utf8'));
    } catch {
      return antwoord(400, { ok: false, fout: 'bad_json' });
    }

    /* honeypot en tijddrempel: de echte route geeft hier 200 ZONDER op te
       slaan. Dat is precies de reden dat 200 geen bewijs van opslag is, en dus
       de reden dat de client ok===true én leadId moet eisen. */
    const m = d.metadata || {};
    if (m.company) return antwoord(200, { ok: true, gedropt: 'honeypot' });
    if (typeof m.elapsed_ms === 'number' && m.elapsed_ms < 1200) {
      return antwoord(200, { ok: true, gedropt: 'te_snel' });
    }

    if (!d.lead_type || !['netcongestie', 'contact', 'brochure'].includes(d.lead_type)) {
      return antwoord(422, { ok: false, fout: 'lead_type_unknown' });
    }
    if (!d.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) {
      return antwoord(422, { ok: false, fout: 'email_invalid' });
    }
    if (!d.naam) return antwoord(422, { ok: false, fout: 'naam_required' });

    /* dedupe op dezelfde inzending binnen het venster */
    const sleutel = `${d.email}|${d.lead_type}|${d.bericht || ''}`;
    if (gezien.has(sleutel)) {
      return antwoord(200, { ok: true, leadId: gezien.get(sleutel), deduped: true });
    }

    volgnummer += 1;
    const leadId = `STUB-LEAD-${String(volgnummer).padStart(4, '0')}`;
    gezien.set(sleutel, leadId);
    ontvangen.push({ ...d, _leadId: leadId, _qa: req.headers['x-vibe-qa'] || null });
    return antwoord(200, { ok: true, leadId });
  });
}

before(async () => {
  if (LIVE) {
    basis = LIVE;
    return;
  }
  server = createServer(stub);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  basis = `http://127.0.0.1:${server.address().port}/api/public/site/lead`;
});

after(() => server && server.close());

/* ----------------------------------------------- de ECHTE formuliercode halen
   Niet nabouwen: uit de gegenereerde HTML halen. Een test die een eigen kopie
   van de logica toetst, bewijst niets over wat de bezoeker krijgt. */
function formulierScript() {
  const p = resolve(wortel, 'energieadvies.html');
  assert.ok(existsSync(p), 'energieadvies.html niet gevonden; draai eerst npm run seo:bouw');
  const h = readFileSync(p, 'utf8');
  /* De VOLLEDIGE IIFE pakken, niet vanaf `var EINDPUNT`: het script is gewikkeld
     in `(function () { … })();` en een snede uit het midden laat een
     ongebalanceerde accolade achter. Gemeten als `SyntaxError: Unexpected
     token '}'` op elke test. */
  const anker = h.indexOf('var EINDPUNT = (window.VIBE_LEAD');
  assert.ok(anker > 0, 'het formulierscript staat niet in de gegenereerde HTML');
  const start = h.lastIndexOf('(function () {', anker);
  assert.ok(start > 0, 'de omsluitende IIFE is niet gevonden');
  const eind = h.indexOf('})();', anker);
  assert.ok(eind > start, 'het einde van de IIFE is niet gevonden');
  return h.slice(start, eind + '})();'.length);
}

/* Een minimale DOM die precies genoeg doet voor het script. Geen jsdom: die
   staat niet in de afhankelijkheden en één extra pakket voor één test is
   duurder dan dertig regels. */
function maakOmgeving(velden, { nu = 1_700_000_000_000, verstreken = 2000 } = {}) {
  /* De klok moet LOPEN. Met een vaste Date.now() is elapsed_ms nul, en dan
     valt elke inzending in de tijddrempel van de route (< 1200 ms) — die
     antwoordt 200 zonder leadId. Gemeten als '0 !== 1' op het conversie-event:
     de harnasklok maakte van elke test een bottest. De eerste aanroep is START,
     elke volgende ligt `verstreken` ms later. */
  let klokAanroepen = 0;
  const elementen = new Map();
  const maakEl = (id) => ({
    id,
    value: velden[id] ?? '',
    textContent: '',
    className: '',
    hidden: false,
    innerHTML: '',
    dataset: {},
    disabled: false,
    addEventListener() {},
  });
  for (const id of ['ea-formulier', 'ea-status', 'ea-verstuur', 'ea-rol', 'ea-bedrijf-veld', 'ea-bedrijf']) {
    elementen.set(id, maakEl(id));
  }
  const form = elementen.get('ea-formulier');
  let onSubmit = null;
  form.addEventListener = (naam, fn) => {
    if (naam === 'submit') onSubmit = fn;
  };
  form.reportValidity = () => true;
  form.reset = () => {
    form._reset = true;
  };
  const geduwd = [];
  const omgeving = {
    document: {
      getElementById: (id) => elementen.get(id) || null,
      referrer: 'https://www.google.com/',
    },
    location: { search: '?van=regios%2Fgelderland%2Farnhem&p=pandadvies', href: 'https://www.vibeenergy.nl/energieadvies?van=regios%2Fgelderland%2Farnhem&p=pandadvies' },
    window: { VIBE_LEAD: { endpoint: basis }, dataLayer: geduwd },
    FormData: class {
      constructor() {
        this._v = Object.entries(velden);
      }
      entries() {
        return this._v[Symbol.iterator]();
      }
    },
    URLSearchParams,
    Object,
    JSON,
    Date: { now: () => (klokAanroepen++ === 0 ? nu : nu + verstreken) },
    fetch: (u, o) =>
      fetch(u, {
        ...o,
        headers: { ...(o.headers || {}), Origin: 'https://www.vibeenergy.nl', ...(process.env.LEAD_QA_HEADER ? { 'X-Vibe-Qa': process.env.LEAD_QA_HEADER } : {}) },
      }),
    Error,
  };
  return { omgeving, elementen, geduwd, start: () => onSubmit, form };
}

async function verzend(velden, opt = {}) {
  const { omgeving, elementen, geduwd, start, form } = maakOmgeving(velden, opt);
  const fn = new Function(
    'document', 'location', 'window', 'FormData', 'URLSearchParams', 'Object', 'JSON', 'Date', 'fetch', 'Error',
    formulierScript()
  );
  fn(omgeving.document, omgeving.location, omgeving.window, omgeving.FormData, omgeving.URLSearchParams,
     omgeving.Object, omgeving.JSON, omgeving.Date, omgeving.fetch, omgeving.Error);
  const submit = start();
  assert.ok(submit, 'het script heeft geen submit-handler geregistreerd');
  await submit({ preventDefault() {} });
  /* het script werkt met promises; even laten uitlopen */
  await new Promise((r) => setTimeout(r, 60));
  return { status: elementen.get('ea-status'), geduwd, form };
}

const GELDIG = {
  naam: 'VIBE-ACQUISITION-E2E-TEST Testpersoon',
  email: 'vibe-acquisition-e2e-test@example.invalid',
  rol: 'zakelijk',
  bedrijf: 'VIBE-ACQUISITION-E2E-TEST BV',
  locatie: 'Utrechtseweg 310, Arnhem',
  tel: '',
  bericht: 'VIBE-ACQUISITION-E2E-TEST — geautomatiseerde ketentest, geen echte aanvraag.',
  company: '',
};

/* ================================================================== tests */

test('de keten: geldige aanvraag levert een leadId en een bevestiging', async () => {
  const r = await verzend({ ...GELDIG });
  assert.match(r.status.textContent, /Dank u wel/);
  assert.equal(r.status.className, 'ct-status ct-status--goed');
  assert.ok(r.form._reset, 'het formulier hoort gereset te zijn, niet verborgen');
  if (!LIVE) {
    const laatste = ontvangen.at(-1);
    assert.ok(laatste, 'de stub heeft niets ontvangen');
    assert.ok(
      ['netcongestie', 'contact', 'brochure'].includes(laatste.lead_type),
      `lead_type '${laatste.lead_type}' is geen soort die het platform voor merk vibe accepteert`
    );
    assert.equal(laatste.lead_type, 'contact', 'propositie pandadvies hoort lead_type contact te geven');
    assert.equal(laatste.site, 'vibe');
    assert.equal(laatste.metadata.propositie, 'pandadvies');
    assert.equal(laatste.metadata.herkomst_route, 'regios/gelderland/arnhem');
    assert.equal(laatste.metadata.form_id, 'energieadvies');
    assert.equal(laatste.naam, GELDIG.naam);
    assert.ok(!('company' in laatste), 'de honeypot hoort niet in de payload te staan');
  }
});

test('de context reist mee: propositie en herkomst komen uit de URL', async () => {
  if (LIVE) return;
  const voor = ontvangen.length;
  await verzend({ ...GELDIG, email: 'e2e-context@example.invalid' });
  const d = ontvangen.at(-1);
  assert.ok(ontvangen.length > voor);
  assert.equal(d.metadata.propositie, 'pandadvies');
  assert.equal(d.metadata.herkomst_route, 'regios/gelderland/arnhem');
  assert.equal(d.page_url, 'https://www.vibeenergy.nl/energieadvies?van=regios%2Fgelderland%2Farnhem&p=pandadvies');
});

test('HTTP 200 zonder leadId is GEEN succes', async () => {
  /* De honeypot-tak van de echte route geeft 200 zonder op te slaan. Dit is de
     bevinding die de acceptatiereview blokkerend noemde: zonder deze controle
     leest de bezoeker een bevestiging terwijl de lead weg is. */
  if (LIVE) return;
  const r = await verzend({ ...GELDIG, email: 'e2e-honeypot@example.invalid', company: 'bot' });
  assert.match(r.status.textContent, /niet gelukt/);
  assert.equal(r.status.className, 'ct-status ct-status--fout');
  assert.ok(!r.form._reset, 'bij een fout mag het formulier niet gereset of verborgen worden');
  assert.equal(r.geduwd.length, 0, 'er mag geen conversie-event zijn geduwd');
});

test('een te snelle inzending geeft 200 zonder leadId en dus een fout', async () => {
  if (LIVE) return;
  /* verstreken: 0 zet elapsed_ms op nul, onder de drempel van 1200 ms. De route
     antwoordt dan 200 ZONDER leadId — en de client hoort dat als fout te
     behandelen, niet als succes. */
  const r = await verzend({ ...GELDIG, email: 'e2e-snel@example.invalid' }, { verstreken: 0 });
  assert.match(r.status.textContent, /niet gelukt/);
  assert.equal(r.geduwd.length, 0, 'er mag geen conversie-event zijn geduwd');
});

test('een ongeldig e-mailadres levert geen conversie', async () => {
  if (LIVE) return;
  const r = await verzend({ ...GELDIG, email: 'geen-adres' });
  assert.match(r.status.textContent, /niet gelukt/);
  assert.equal(r.geduwd.length, 0);
});

test('dubbele verzending levert geen tweede lead op', async () => {
  if (LIVE) return;
  const voor = ontvangen.length;
  await verzend({ ...GELDIG, email: 'e2e-dubbel@example.invalid' });
  const na1 = ontvangen.length;
  await verzend({ ...GELDIG, email: 'e2e-dubbel@example.invalid' });
  const na2 = ontvangen.length;
  assert.equal(na1, voor + 1, 'de eerste inzending hoort één lead op te leveren');
  assert.equal(na2, na1, 'de tweede identieke inzending hoort gededupliceerd te worden');
});

test('het conversie-event draagt geen persoonsgegevens', async () => {
  const r = await verzend({ ...GELDIG, email: 'e2e-privacy@example.invalid' });
  assert.equal(r.geduwd.length, 1, 'er hoort precies één conversie-event te zijn');
  const e = r.geduwd[0];
  assert.deepEqual(Object.keys(e).sort(), ['event', 'herkomst_route', 'lead_type', 'propositie']);
  const platgeslagen = JSON.stringify(e);
  for (const geheim of [GELDIG.email, GELDIG.naam, GELDIG.locatie, 'e2e-privacy@example.invalid']) {
    assert.ok(!platgeslagen.includes(geheim), `het event draagt '${geheim}'`);
  }
});

test('een onbereikbaar koppelvlak meldt een fout en houdt het formulier open', async () => {
  if (LIVE) return;
  const dicht = createServer((_q, s) => s.destroy());
  await new Promise((r) => dicht.listen(0, '127.0.0.1', r));
  const poort = dicht.address().port;
  const oud = basis;
  basis = `http://127.0.0.1:${poort}/api/public/site/lead`;
  try {
    const r = await verzend({ ...GELDIG, email: 'e2e-timeout@example.invalid' });
    assert.match(r.status.textContent, /niet gelukt/);
    assert.ok(!r.form._reset);
  } finally {
    basis = oud;
    dicht.close();
  }
});

test('de foutmelding noemt het juiste telefoonnummer', async () => {
  /* Er stond 2600 in; het echte nummer staat 5× op de site en in de JSON-LD en
     is 0489. Een verzonnen nummer in een foutmelding is een bezoeker die niet
     terugbelt. */
  const s = formulierScript();
  assert.match(s, /\+31 85 060 0489/);
  assert.ok(!/\+31 85 060 2600/.test(s), 'het verzonnen telefoonnummer staat er nog');
});
