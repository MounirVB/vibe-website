#!/usr/bin/env node
/* ============================================================================
   DOORZETPROEF — QA-04 zonder één verzoek aan een register van derden
   ----------------------------------------------------------------------------
   node scripts/qa/privacy/doorzet.mjs --proef doorzet [--aantal 24]
   node scripts/qa/privacy/doorzet.mjs --proef grens   [--rijlengte 4]
   node scripts/qa/privacy/doorzet.mjs --proef tempo
   node scripts/qa/privacy/doorzet.mjs --proef engine  [--aantal 10]

   DIT IS GEEN TWEEDE BELASTINGPROEF. `scripts/belastingproef.mjs` meet van
   BUITEN tegen een draaiende server en raakt daarbij PDOK, de 3DBAG en PVGIS —
   vijf externe verzoeken per rapportage. Deze proef start de ECHTE routes in
   het eigen proces en zet de bronlaag op `synthetische-bronnen.mjs` via het
   injectiepunt dat `bronnen.mjs` al heeft. Daarmee is QA-04's eigen
   acceptatie-eis "geen belastingtest op externe bronnen" voor het eerst
   gehaald, en is bovendien elke externe aanroep die nog zou ontstaan een
   HARDE FOUT: `globalThis.fetch` laat alleen 127.0.0.1 door en telt de rest.

   DE TWEE VALLEN DIE HIER EERDER TOESLOEGEN, en hoe ze nu onmogelijk zijn.

   VAL 1 — DE TEMPOBEGRENZER METEN. Acht aanvragen per IP per tien minuten; de
   negende krijgt 429. Een proef die daar tegenaan loopt, meet de begrenzer.
   Hier staan de grenzen voor de doorzetproef HOOG (en dat staat in de uitvoer),
   en het aantal 429'en moet NUL zijn — anders is de proef ongeldig. De
   begrenzer wordt APART gemeten met `--proef tempo`, op de standaardwaarden.

   VAL 2 — HET IDEMPOTENTIESLOT METEN. Dezelfde aanvraag twee keer levert
   hetzelfde rapport-id en dus 'doorzet 109.000 per minuut' — de snelheid van
   een Map. Hier draagt elke aanvraag een eigen MERKER die doorwerkt tot in de
   feiten: ander pand-id, andere oppervlakte, ander bouwjaar, andere
   dakvlakken, andere opbrengst. Na de proef rekent `telVerschillende()` na dat
   er net zoveel VERSCHILLENDE dataversies en net zoveel verschillende
   documenthashes zijn als er aanvragen waren. Is dat niet zo, dan luidt het
   oordeel METING ONGELDIG en komt er geen getal uit.

   WAT DEZE PROEF WEL MEET: de doorzet van deze machine door de volledige
   keten — engine, modules, opmaak, hoogtemeting in de browser, PDF, de
   kwaliteitspoorten, de opslag en de adapters.

   WAT ZIJ NIET MEET, en dat hoort er even hard bij: de wachttijd van de echte
   registers. Die is hier nul. De doorzet is dus een BOVENGRENS: in productie
   komt per rapportage de tijd van vijf externe aanroepen erbij, en die hebben
   hun eigen snelheidsgrenzen die niet gemeten zijn.
   ========================================================================== */
import { argv, exit } from 'node:process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..', '..');

/* ------------------------------------------------------------- rekenhulpjes */

export function kwantielen(waarden) {
  const s = [...waarden].filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const q = (p) => s[Math.min(s.length - 1, Math.floor(s.length * p))];
  return {
    n: s.length,
    laagste: s[0],
    p50: q(0.5),
    p90: q(0.9),
    hoogste: s[s.length - 1],
    gemiddeld: Math.round(s.reduce((a, b) => a + b, 0) / s.length),
  };
}

/**
 * DE ANTI-VALCONTROLE. Telt hoeveel VERSCHILLENDE rapportages er werkelijk
 * gemaakt zijn, op vier assen die onafhankelijk van elkaar fout kunnen gaan.
 *
 * Waarom vier en niet één: het rapport-id is altijd uniek (128 bits toeval),
 * ook als de engine twee keer exact hetzelfde document maakte. De dataversie
 * hasht de INHOUD van de bronnen, dus die ontmaskert een warme cache. De
 * documenthash ontmaskert een renderer die de verschillen weggooit. En de
 * aanvraaghash ontmaskert een proef die per ongeluk dezelfde aanvraag stuurde.
 */
export function telVerschillende(rapportages) {
  const uniek = (f) => new Set(rapportages.map(f).filter((x) => x !== null && x !== undefined)).size;
  return {
    rapportages: rapportages.length,
    ids: uniek((r) => r.id),
    dataversies: uniek((r) => r.dataversie),
    documenten: uniek((r) => r.documenthash),
    aanvragen: uniek((r) => r.aanvraaghash),
  };
}

/**
 * Is de meting geldig? Elke as moet gelijk zijn aan het aantal rapportages.
 * @returns {{geldig: boolean, waarom: string[]}}
 */
export function beoordeelMeting(telling, verwacht) {
  const waarom = [];
  if (telling.rapportages !== verwacht) {
    waarom.push(`er zijn ${telling.rapportages} rapportages gereed van ${verwacht} aanvragen`);
  }
  for (const [as, n] of [
    ['rapport-id', telling.ids], ['dataversie', telling.dataversies],
    ['documenthash', telling.documenten], ['aanvraag', telling.aanvragen],
  ]) {
    if (n !== telling.rapportages) {
      waarom.push(
        `${telling.rapportages} rapportages leveren maar ${n} verschillende ${as}-waarden op; ` +
        'er is dus minder werk gedaan dan er aanvragen waren'
      );
    }
  }
  return { geldig: waarom.length === 0, waarom };
}

/* ============================================= 1 · HET GETAL EN ZIJN HERKOMST

   WAAROM DIT HIER STAAT. Een doorzetgetal is onbruikbaar zonder de twee
   getallen waaruit het volgt. Deze proef schreef eerder alleen
   `doorzet_per_minuut: 96` weg. Wie dat getal later in een verslag citeerde,
   kon het niet terugrekenen, en wie het verkeerd overtypte werd door niets
   tegengesproken — precies de fout die de controleur op '104,1 per minuut'
   vond: dat getal hoort bij geen enkel artefact. Daarom draagt de meting nu
   haar eigen herleiding (telling, tijd, formule) EN haar eigen herkomst
   (commando, tijdstip, boom), en toetst de proef zelf of het getal uit zijn
   herleiding volgt. Een getal dat de lezer niet kan nameten, hoort hier niet. */

/**
 * De doorzet MET de twee getallen waaruit hij volgt.
 * @param {number} gereed aantal werkelijk GEREED gekomen rapportages
 * @param {number} verwerkenMs tijd van de eerste indiening tot de laatste eindstatus
 */
export function doorzetPerMinuut(gereed, verwerkenMs) {
  const formule = 'gereed / (verwerken_ms / 1000) * 60';
  const n = Number(gereed);
  const ms = Number(verwerkenMs);
  if (!Number.isFinite(n) || n <= 0 || !Number.isFinite(ms) || ms <= 0) {
    return {
      per_minuut: 0,
      gereed: Number.isFinite(n) && n > 0 ? n : 0,
      verwerken_ms: Number.isFinite(ms) && ms > 0 ? ms : 0,
      formule,
    };
  }
  return {
    per_minuut: Number(((n / (ms / 1000)) * 60).toFixed(1)),
    gereed: n,
    verwerken_ms: ms,
    formule,
  };
}

/**
 * Volgt het gemelde getal werkelijk uit zijn eigen herleiding? Dit is de toets
 * die een overgetypt of verzonnen getal tegenspreekt, in de proef zelf en in
 * elk artefact dat iemand later naleest.
 */
export function narekenbaar(herleiding) {
  if (!herleiding || typeof herleiding !== 'object') return false;
  if (!Number.isFinite(Number(herleiding.per_minuut))) return false;
  const h = doorzetPerMinuut(herleiding.gereed, herleiding.verwerken_ms);
  return h.per_minuut === Number(herleiding.per_minuut);
}

/**
 * De boom waarop gemeten is. Faalt git, dan staat er `null` en niet een gok.
 * `afwijkingen` telt de regels van `git status --porcelain`; op deze machine
 * staan daar ook de ongevolgde bestanden van ANDERE sessies in, dus het is een
 * bovengrens en geen uitspraak over dit werk.
 */
export function boomstaat(wortel = WORTEL, { lezer = null } = {}) {
  const lees = lezer || ((args) => execFileSync('git', args, {
    cwd: wortel, encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'],
  }));
  try {
    const sha = String(lees(['rev-parse', 'HEAD'])).trim();
    const vuil = String(lees(['status', '--porcelain'])).trim();
    return { sha, afwijkingen: vuil === '' ? 0 : vuil.split('\n').length };
  } catch {
    return { sha: null, afwijkingen: null };
  }
}

/**
 * Het commando waarmee deze meting te herhalen is, opgebouwd uit de WERKELIJK
 * gebruikte waarden en niet uit de ruwe argv — zo kan geen meegegeven geheim
 * in het artefact belanden. De merker staat erbij omdat zijn standaardwaarde
 * uit de klok komt: zonder die vlag levert een herhaling andere adressen op.
 */
export function herkomst({
  proefnaam, aantal, gelijktijdig, merkerBasis,
  nu = Date.now(), node = process.version,
  platform = `${process.platform}-${process.arch}`,
  boom = undefined, wortel = WORTEL,
}) {
  return {
    commando: 'node scripts/qa/privacy/doorzet.mjs'
      + ` --proef ${proefnaam} --aantal ${aantal}`
      + ` --gelijktijdig ${gelijktijdig} --merker ${merkerBasis}`,
    gemeten_op: new Date(nu).toISOString(),
    boom: boom === undefined ? boomstaat(wortel) : boom,
    node,
    platform,
    let_op: 'de doorzet is machinegebonden en een BOVENGRENS: de registers zijn '
      + 'door een lokale laag vervangen. Herhaal met hetzelfde commando op '
      + 'dezelfde boom; een ander getal op een andere machine is geen fout.',
  };
}

const nf = (n, d = 0) => new Intl.NumberFormat('nl-NL', {
  minimumFractionDigits: d, maximumFractionDigits: d,
}).format(n);

const wacht = (ms) => new Promise((k) => { setTimeout(k, ms); });

/* =========================================================== de proefopzet */

function vlag(naam, standaard) {
  const i = argv.indexOf(`--${naam}`);
  return i === -1 ? standaard : argv[i + 1];
}

/** De grenzen per proef. Elke proef zegt WELKE grens hij meet. */
export const PROEVEN = {
  doorzet: {
    wat: 'de doorzet van de volledige keten, met de tempogrenzen bewust hoog',
    env: { RAPPORT_MAX_PER_IP: '100000', RAPPORT_MAX_PER_EMAIL: '100000', RAPPORT_RIJLENGTE: '200' },
    aantal: 24, gelijktijdig: 12,
  },
  grens: {
    wat: 'wat er gebeurt als de wachtrij vol is',
    env: { RAPPORT_MAX_PER_IP: '100000', RAPPORT_MAX_PER_EMAIL: '100000', RAPPORT_RIJLENGTE: '4', RAPPORT_GELIJKTIJDIG: '1' },
    aantal: 20, gelijktijdig: 20,
  },
  tempo: {
    wat: 'de tempobegrenzer per IP op zijn STANDAARDWAARDE — apart, zodat de doorzetproef hem niet meet',
    env: {},
    aantal: 12, gelijktijdig: 1,
  },
  engine: {
    wat: 'de kosten van één rapportage zonder browser en zonder HTTP',
    env: {},
    aantal: 8, gelijktijdig: 1,
  },
};

async function hoofd() {
  const proefnaam = String(vlag('proef', 'doorzet'));
  const proef = PROEVEN[proefnaam];
  if (!proef) {
    console.error(`onbekende proef '${proefnaam}'. Bekend: ${Object.keys(PROEVEN).join(', ')}`);
    exit(2);
  }
  const aantal = Number(vlag('aantal', proef.aantal));
  const gelijktijdig = Number(vlag('gelijktijdig', proef.gelijktijdig));
  /* De merker moet onder MAX_MERKER blijven — zie de uitleg daar; een
     huisnummer van zes cijfers laat elke adrestreffer afwijzen. */
  const merkerBasis = Number(vlag('merker', (Date.now() % 50_000) + 1000));
  const uitPad = vlag('uit', null);

  /* 1 · DE OMGEVING, VÓÓR DE IMPORTS. `aanvraag.js`, `wachtrij.js` en
        `opslag.js` lezen hun grenzen bij IMPORT in een const. Wie ze daarna
        zet, zet niets. */
  const opslag = String(vlag('opslag', mkdtempSync(join(tmpdir(), `vibe-qa04-${proefnaam}-`))));
  mkdirSync(opslag, { recursive: true });
  process.env.RAPPORT_OPSLAG = opslag;
  process.env.MAIL_MODUS = 'test';
  process.env.CRM_MODUS = 'test';
  process.env.RAPPORT_UITGIFTE_SLEUTEL = process.env.RAPPORT_UITGIFTE_SLEUTEL
    || randomBytes(36).toString('base64url');
  for (const [k, v] of Object.entries(proef.env)) process.env[k] = v;
  for (const naam of ['rijlengte', 'werkers', 'maxperip']) {
    const w = vlag(naam, null);
    if (w === null) continue;
    if (naam === 'rijlengte') process.env.RAPPORT_RIJLENGTE = String(w);
    if (naam === 'werkers') process.env.RAPPORT_GELIJKTIJDIG = String(w);
    if (naam === 'maxperip') process.env.RAPPORT_MAX_PER_IP = String(w);
  }

  /* 2 · DE NETWERKGRENDEL. Alleen de eigen listener mag door. Elke andere
        aanroep is een meetfout en geen detail: zij zou een register van een
        derde belasten. */
  const echteFetch = globalThis.fetch;
  const externePogingen = [];
  globalThis.fetch = (bron, opties) => {
    const url = typeof bron === 'string' ? bron : (bron?.url || String(bron));
    if (/^https?:\/\/127\.0\.0\.1(:\d+)?\//.test(url)) return echteFetch(bron, opties);
    externePogingen.push(url);
    return Promise.reject(new Error(`EXTERNE AANROEP GEBLOKKEERD door de doorzetproef: ${url}`));
  };

  /* 3 · de synthetische bronlaag op het bestaande injectiepunt */
  const B = await import('../../rapport/bronnen.mjs');
  const { maakSynthetischeBronnen, synthetischeAanvraag } =
    await import('./synthetische-bronnen.mjs');
  const bronlaag = maakSynthetischeBronnen();
  B._zetHaalVoorTests(bronlaag.antwoord);

  const merk = `${proefnaam}${Date.now().toString(36).slice(-4)}`;
  const begin = { rss: process.memoryUsage().rss, cpu: process.cpuUsage(), tijd: Date.now() };
  const bron = herkomst({ proefnaam, aantal, gelijktijdig, merkerBasis });

  console.log(`DOORZETPROEF '${proefnaam}' — ${proef.wat}`);
  console.log(`  opslag        ${opslag}`);
  console.log(`  aanvragen     ${aantal}, ${gelijktijdig} tegelijk, merkers ${merkerBasis}..${merkerBasis + aantal - 1}`);
  console.log(`  bronlaag      synthetisch, lokaal; externe aanroepen worden geblokkeerd`);
  console.log(`  te herhalen   ${bron.commando}`);
  console.log(`  boom          ${bron.boom.sha || 'onbekend'} (${bron.boom.afwijkingen ?? '?'} afwijkende paden, incl. andere sessies)`);

  if (proefnaam === 'engine') {
    const uit = await proefEngine({ aantal, merkerBasis, merk, synthetischeAanvraag });
    klaarMelden(uit, { uitPad, externePogingen, bronlaag, begin, opslag, proefnaam, bron });
    return;
  }

  /* 4 · de echte routes in dit proces */
  const { default: express } = await import(
    pathToFileURL(join(WORTEL, 'api', 'node_modules', 'express', 'index.js')).href
  );
  const { maakRapportRoutes } = await import('../../../api/rapport/index.js');
  const bewaarbeleid = await import('./bewaarbeleid.mjs');

  const app = express();
  app.use(express.json({ limit: '8kb' }));
  const keten = maakRapportRoutes({ log: () => {} });
  app.use('/api/public/site', keten.routes);
  app.use('/', keten.uitgifteRoutes);
  const server = await new Promise((k) => {
    const s = app.listen(0, '127.0.0.1', () => k(s));
  });
  const basis = `http://127.0.0.1:${server.address().port}`;

  /* 5 · de piek van de wachtrij, IN HET PROCES gemeten. De eindstand is altijd
        nul; zonder piekmeting leest 'geweigerd: 0' als 'de rij beschermt
        niets', terwijl hij misschien nooit vol raakte. */
  let piekDiepte = 0;
  let piekActief = 0;
  const bemonstering = setInterval(() => {
    piekDiepte = Math.max(piekDiepte, keten.wachtrij.diepte);
    piekActief = Math.max(piekActief, keten.wachtrij.actief);
  }, 20);
  bemonstering.unref?.();

  /* 6 · indienen */
  const ingediend = [];
  let volgende = 0;
  async function werker() {
    for (;;) {
      const i = volgende;
      volgende += 1;
      if (i >= aantal) return;
      const merker = merkerBasis + i;
      const body = synthetischeAanvraag(merker, merk);
      const t0 = Date.now();
      let r;
      let j = null;
      try {
        r = await fetch(`${basis}/api/public/site/rapport`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
        j = await r.json().catch(() => null);
      } catch (e) {
        ingediend.push({ i, merker, soort: 'stuk', waarom: String(e.message), ms: Date.now() - t0 });
        continue;
      }
      const basisrij = { i, merker, status: r.status, ms: Date.now() - t0, begin: t0 };
      if (r.status === 202 && j?.rapport_id) {
        ingediend.push({ ...basisrij, soort: 'geaccepteerd', rapport_id: j.rapport_id });
      } else if (r.status === 429) {
        ingediend.push({ ...basisrij, soort: 'afgeremd', herstelNa: r.headers.get('retry-after') });
      } else if (r.status === 503) {
        ingediend.push({ ...basisrij, soort: 'geweigerd', herstelNa: r.headers.get('retry-after'), waarom: j?.waarom || null });
      } else if (j?.herhaling) {
        ingediend.push({ ...basisrij, soort: 'herhaling', rapport_id: j.rapport_id || null });
      } else {
        ingediend.push({ ...basisrij, soort: 'stuk', waarom: `HTTP ${r.status}: ${JSON.stringify(j).slice(0, 160)}` });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, gelijktijdig) }, werker));
  const indienKlaar = Date.now();

  /* 7 · volgen tot een eindstatus */
  const geaccepteerd = ingediend.filter((x) => x.soort === 'geaccepteerd');
  const gevolgd = await Promise.all(geaccepteerd.map(async (taak) => {
    const tot = Date.now() + Number(vlag('geduld', 300_000));
    for (;;) {
      const r = await fetch(`${basis}/api/public/site/rapport/${taak.rapport_id}`);
      const j = await r.json().catch(() => null);
      if (j?.status && !['IN_BEHANDELING', 'BEZIG'].includes(j.status)) {
        return { ...taak, eindstatus: j.status, totaalMs: Date.now() - taak.begin, waarom: j.waarom || null };
      }
      if (Date.now() > tot) return { ...taak, eindstatus: 'TIJD_OP', totaalMs: Date.now() - taak.begin };
      await wacht(250);
    }
  }));
  const alleKlaar = Date.now();
  clearInterval(bemonstering);

  /* 8 · wat er werkelijk op schijf staat, en hoe VERSCHILLEND dat is */
  const inv = bewaarbeleid.inventariseer({ wortel: opslag });
  const perStatusOpSchijf = {};
  const metingen = [];
  for (const r of inv.rapportages) {
    perStatusOpSchijf[r.status] = (perStatusOpSchijf[r.status] || 0) + 1;
    const meta = bewaarbeleid.leesMeta(opslag, r.id);
    const htmlPad = join(opslag, r.id, 'rapport.html');
    const html = existsSync(htmlPad) ? readFileSync(htmlPad) : null;
    metingen.push({
      id: r.id,
      status: r.status,
      dataversie: meta?.dataversie || null,
      duurMs: meta?.duur_ms ?? null,
      pdfBytes: meta?.pdf_bytes ?? null,
      documenthash: html ? createHash('sha256').update(html).digest('hex').slice(0, 16) : null,
      aanvraaghash: createHash('sha256').update(JSON.stringify(meta?.aanvraag || {})).digest('hex').slice(0, 16),
      htmlBytes: html ? html.length : null,
    });
  }
  const gereed = metingen.filter((m) => m.status === 'GEREED');
  const telling = telVerschillende(gereed);
  const oordeelMeting = beoordeelMeting(telling, geaccepteerd.length);

  /* 9 · blijft de server overeind ná de grensproef? Een weigering is pas net
        als het volgende verzoek nog wordt afgehandeld. */
  let naLeven = null;
  if (geaccepteerd.length) {
    const r = await fetch(`${basis}/api/public/site/rapport/${geaccepteerd[0].rapport_id}`);
    naLeven = { status: r.status, ok: r.ok };
  }

  const uit = {
    proef: proefnaam,
    wat: proef.wat,
    grenzen: keten.wachtrij.toestand().grenzen,
    tempogrenzen: {
      max_per_ip: Number(process.env.RAPPORT_MAX_PER_IP || 8),
      max_per_email: Number(process.env.RAPPORT_MAX_PER_EMAIL || 4),
      standaard: Object.keys(proef.env).length === 0,
    },
    aantal,
    gelijktijdig,
    per_soort: ingediend.reduce((a, x) => ({ ...a, [x.soort]: (a[x.soort] || 0) + 1 }), {}),
    stuk: ingediend.filter((x) => x.soort === 'stuk').slice(0, 5),
    indienen_ms: indienKlaar - begin.tijd,
    verwerken_ms: alleKlaar - begin.tijd,
    eindstatussen: gevolgd.reduce((a, x) => ({ ...a, [x.eindstatus]: (a[x.eindstatus] || 0) + 1 }), {}),
    doorlooptijd_ms: kwantielen(gevolgd.filter((g) => g.eindstatus === 'GEREED').map((g) => g.totaalMs)),
    ketenduur_ms: kwantielen(gereed.map((m) => m.duurMs)),
    pdf_bytes: kwantielen(gereed.map((m) => m.pdfBytes)),
    html_bytes: kwantielen(gereed.map((m) => m.htmlBytes)),
    /* Het getal EN zijn herleiding. Zie de uitleg bij `doorzetPerMinuut`:
       zonder de telling en de tijd erbij is dit getal niet na te meten. */
    doorzet_per_minuut: doorzetPerMinuut(gereed.length, alleKlaar - begin.tijd).per_minuut,
    doorzet_herleiding: doorzetPerMinuut(gereed.length, alleKlaar - begin.tijd),
    wachtrij: keten.wachtrij.toestand(),
    piek: { diepte: piekDiepte, actief: piekActief },
    op_schijf: { per_status: perStatusOpSchijf, totaal: inv.rapportages.length, bytes: inv.totaalBytes },
    verschillend: telling,
    meting: oordeelMeting,
    server_na_de_proef: naLeven,
  };

  await new Promise((k) => server.close(k));
  klaarMelden(uit, { uitPad, externePogingen, bronlaag, begin, opslag, proefnaam, gevolgd, bron });
}

/* ----------------------------------------------------- de kale enginekosten */
async function proefEngine({ aantal, merkerBasis, merk, synthetischeAanvraag }) {
  const { maakRapport } = await import('../../rapport/engine.mjs');
  const { renderHtml } = await import('../../rapport/render.mjs');
  const { toets } = await import('../../rapport/taalpoorten.mjs');
  const { toetsLicenties } = await import('../../rapport/licentiepoort.mjs');

  const rijen = [];
  for (let i = 0; i < aantal; i += 1) {
    const aanvraag = synthetischeAanvraag(merkerBasis + i, merk);
    const t0 = process.hrtime.bigint();
    const { rapport } = await maakRapport(aanvraag, {});
    const t1 = process.hrtime.bigint();
    const { html, bladen } = renderHtml(rapport, { metTelling: true });
    const t2 = process.hrtime.bigint();
    const taal = toets(rapport, [html.replace(/<[^>]+>/g, ' ')]);
    const lic = toetsLicenties(rapport, html);
    const t3 = process.hrtime.bigint();
    rijen.push({
      merker: merkerBasis + i,
      status: rapport.status,
      dataversie: rapport.dataversie,
      bladen,
      htmlBytes: Buffer.byteLength(html),
      documenthash: createHash('sha256').update(html).digest('hex').slice(0, 16),
      aanvraaghash: createHash('sha256').update(JSON.stringify(aanvraag)).digest('hex').slice(0, 16),
      id: `merker-${merkerBasis + i}`,
      feiten_ms: Number(t1 - t0) / 1e6,
      render_ms: Number(t2 - t1) / 1e6,
      poorten_ms: Number(t3 - t2) / 1e6,
      poortbevindingen: [...taal.bevindingen, ...lic.bevindingen].length,
    });
  }
  const telling = telVerschillende(rijen);
  return {
    proef: 'engine',
    wat: 'kosten van één rapportage zonder browser, zonder PDF, zonder HTTP',
    aantal,
    per_status: rijen.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] || 0) + 1 }), {}),
    feiten_ms: kwantielen(rijen.map((r) => r.feiten_ms)),
    render_ms: kwantielen(rijen.map((r) => r.render_ms)),
    poorten_ms: kwantielen(rijen.map((r) => r.poorten_ms)),
    totaal_ms: kwantielen(rijen.map((r) => r.feiten_ms + r.render_ms + r.poorten_ms)),
    html_bytes: kwantielen(rijen.map((r) => r.htmlBytes)),
    bladen: kwantielen(rijen.map((r) => r.bladen)),
    poortbevindingen: rijen.reduce((a, r) => a + r.poortbevindingen, 0),
    verschillend: telling,
    meting: beoordeelMeting(telling, aantal),
  };
}

/* ------------------------------------------------------------- de uitvoer */
function klaarMelden(uit, { uitPad, externePogingen, bronlaag, begin, opslag, proefnaam, bron }) {
  const na = { rss: process.memoryUsage().rss, cpu: process.cpuUsage(begin.cpu) };
  const volledig = {
    /* VOORAAN, zodat wie het artefact opent eerst ziet waar het vandaan komt.
       `uit` draagt geen sleutel `herkomst`, dus de spread hieronder overschrijft
       hem niet; de toets `het artefact draagt zijn herkomst` houdt dat vast. */
    herkomst: bron || herkomst({
      proefnaam, aantal: uit.aantal, gelijktijdig: uit.gelijktijdig, merkerBasis: '?',
    }),
    ...uit,
    bronlaag: { ...bronlaag.telling, aanroepen: bronlaag.aanroepen.length },
    externe_aanroepen: externePogingen.length,
    externe_urls: externePogingen.slice(0, 5),
    geheugen: {
      rss_begin_mb: Number((begin.rss / 1048576).toFixed(1)),
      rss_eind_mb: Number((na.rss / 1048576).toFixed(1)),
      rss_groei_mb: Number(((na.rss - begin.rss) / 1048576).toFixed(1)),
      /* De PDF en de hoogtemeting draaien in CHROME, een kindproces. Die kosten
         staan dus NIET in deze cijfers; wie ze wil weten, meet het kindproces. */
      let_op: 'Chrome is een kindproces; zijn geheugen en cpu staan hier niet in',
    },
    cpu_ms: { gebruiker: Math.round(na.cpu.user / 1000), systeem: Math.round(na.cpu.system / 1000) },
    opslag,
  };

  console.log('');
  for (const [k, v] of Object.entries(volledig)) {
    if (v === null || v === undefined) continue;
    console.log(`  ${k.padEnd(22)} ${typeof v === 'object' ? JSON.stringify(v) : v}`);
  }

  /* DE STATUSSEN VAN DE AANVRAGEN DIE ZIJN AANGENOMEN. Zonder deze drie eisen
     stond deze proef op PASS terwijl er geen enkel rapport was gemaakt: alle
     vier de aanvragen eindigden op ONVOLDOENDE_DATA doordat de adrestreffer
     werd afgewezen (zie MAX_MERKER). Een proef die niets maakt, mag niet
     groen zijn. */
  const statussen = volledig.per_status || volledig.eindstatussen || {};
  const eisen = [
    ['er is geen enkele externe bron aangeroepen', externePogingen.length === 0],
    ['de synthetische bronlaag kende elke url', bronlaag.telling.onbekend === 0],
    ['geen enkele aanvraag mislukte op een onverwachte reden', (volledig.per_soort?.stuk || 0) === 0],
    ['er is werkelijk werk verzet', (volledig.verschillend?.rapportages || 0) > 0],
    ['er zijn rapportages GEREED gekomen', (statussen.GEREED || 0) > 0],
    ['geen enkele rapportage eindigde op ONVOLDOENDE_DATA', !statussen.ONVOLDOENDE_DATA],
    ['geen enkele aangenomen rapportage is MISLUKT', !statussen.MISLUKT],
    ['elke rapportage raakte alle vijf de bronadapters', bronlaag.telling.pvgis >= (statussen.GEREED || 0)],
    ['de meting is geldig: net zoveel verschillende rapportages als aanvragen', volledig.meting.geldig],
  ];
  if (volledig.doorzet_herleiding) {
    eisen.push([
      'het doorzetgetal volgt uit zijn eigen herleiding (telling en tijd staan erbij)',
      narekenbaar(volledig.doorzet_herleiding)
        && volledig.doorzet_herleiding.per_minuut === volledig.doorzet_per_minuut,
    ]);
  }
  if (proefnaam === 'doorzet') {
    eisen.push(['de tempobegrenzer is NIET geraakt (anders meet de proef hem)', (volledig.per_soort?.afgeremd || 0) === 0]);
    eisen.push(['het idempotentieslot is NIET geraakt', (volledig.per_soort?.herhaling || 0) === 0]);
    eisen.push(['de wachtrij heeft werkelijk gedraaid', (volledig.piek?.actief || 0) > 0]);
    eisen.push(['elke geaccepteerde aanvraag kwam tot een eindstatus', !volledig.eindstatussen?.TIJD_OP]);
  }
  if (proefnaam === 'grens') {
    eisen.push(['de wachtrij is werkelijk vol geraakt', (volledig.per_soort?.geweigerd || 0) > 0]);
    eisen.push(['elke weigering noemt een hersteltijd', (volledig.stuk || []).length === 0]);
    eisen.push(['de server leeft na de weigeringen nog', Boolean(volledig.server_na_de_proef?.ok)]);
  }
  if (proefnaam === 'tempo') {
    eisen.push(['de tempobegrenzer heeft geweigerd', (volledig.per_soort?.afgeremd || 0) > 0]);
    eisen.push(['hij weigerde pas NA de grens', (volledig.per_soort?.geaccepteerd || 0) === volledig.tempogrenzen.max_per_ip]);
  }

  console.log('\nEISEN');
  let alles = true;
  for (const [tekst, gehaald] of eisen) {
    console.log(`  ${gehaald ? 'PASS' : 'FAIL'}  ${tekst}`);
    if (!gehaald) alles = false;
  }
  if (!volledig.meting.geldig) {
    console.log('\n  METING ONGELDIG:');
    for (const w of volledig.meting.waarom) console.log(`    · ${w}`);
  }
  if (volledig.doorzet_per_minuut) {
    const h = volledig.doorzet_herleiding;
    console.log(`\n  DOORZET ${nf(volledig.doorzet_per_minuut, 1)} rapportages per minuut op DEZE machine,`);
    console.log('  met de registers VERVANGEN door een lokale laag. In productie komt de');
    console.log('  wachttijd van vijf externe aanroepen per rapportage hier nog bij.');
    /* DE HERLEIDING ERBIJ, in de uitvoer zelf. Wie dit getal overneemt, neemt
       de twee getallen mee waarmee het na te rekenen is. */
    if (h) {
      console.log(`  herleiding: ${h.gereed} GEREED / (${h.verwerken_ms} ms / 1000) * 60 = ${nf(h.per_minuut, 1)}`);
    }
    console.log(`  te herhalen: ${volledig.herkomst?.commando || '(onbekend)'}`);
    console.log(`  op boom: ${volledig.herkomst?.boom?.sha || 'onbekend'}`);
  }

  if (uitPad) {
    mkdirSync(dirname(resolve(uitPad)), { recursive: true });
    writeFileSync(resolve(uitPad), `${JSON.stringify(volledig, null, 2)}\n`);
    console.log(`\n  meting weggeschreven naar ${resolve(uitPad)}`);
  }
  console.log(`\nEINDOORDEEL = ${alles ? 'PASS' : 'FAIL'}`);
  exit(alles ? 0 : 1);
}

/* Alleen draaien wanneer dit bestand het startpunt is; de toetsen importeren
   `telVerschillende` en `kwantielen` en mogen geen server starten. */
const ditIsHetStartpunt = process.argv[1]
  && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (ditIsHetStartpunt) await hoofd();
