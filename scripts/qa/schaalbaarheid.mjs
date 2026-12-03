#!/usr/bin/env node
/* ============================================================================
   SCHAALBAARHEID — de twaalf onderdelen van §65, met de acht grootheden
   ----------------------------------------------------------------------------
     node scripts/qa/schaalbaarheid.mjs [--poort 4250] [--json] [--licht]

   §65 noemt TWAALF onderdelen die onder gecontroleerde lokale belasting moeten
   worden getest, en ACHT grootheden die per onderdeel moeten worden gemeten:
   gemiddelde verwerkingstijd, P50, P90, P95, foutpercentage, geheugengebruik,
   opslaggebruik en herstelgedrag. En één harde grens: *"Voer geen
   ongeautoriseerde belastingstests uit op externe bronnen."*

   DIE GRENS BEPAALT DE HELE OPZET. De rapportageketen praat met PDOK, de 3DBAG
   en PVGIS, en die hebben snelheidsgrenzen die wij niet kennen. Veertig
   rapportages in een minuut hier zijn dus veertig keer vijf verzoeken naar
   drie overheidsdiensten. Daarom:

     · de aantallen zijn KLEIN en instelbaar; `--licht` halveert ze nog eens;
     · onderdelen die NIET naar buiten gaan (adresoplossing uit de cache,
       portefeuilleverwerking, de wachtrij, de Authority-producten) worden
       zwaarder belast dan onderdelen die dat wel doen;
     · per onderdeel staat in de uitvoer hoeveel verzoeken naar buiten zijn
       gegaan, zodat de lezer weet wat deze proef bij derden heeft gekost.

   WAT DEZE PROEF NIET MEET, en dat staat ook in de uitvoer: productie. Een
   doorzet op één machine met een lokale opslag zegt niets over een uitrol met
   meerdere processen, een echte netwerklatentie en de snelheidsgrenzen van de
   bronnen.

   HET GEHEUGEN WORDT VAN HET EIGEN KINDPROCES GEMETEN, met `ps -o rss= -p
   <pid>` op de PID die dit script zelf heeft gestart. Nooit op patroon: er
   draaien tientallen werkbomen van deze repository op deze machine.
   ========================================================================== */
import { spawn, spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, readdirSync, statSync, existsSync, readFileSync, writeFileSync,
} from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const vlag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const ALS_JSON = argv.includes('--json');
const LICHT = argv.includes('--licht');
const POORT = Number(vlag('poort', 4250));
const BASIS = `http://127.0.0.1:${POORT}`;
const GEDULD_MS = Number(vlag('geduld', 300000));

const uit = (s = '') => { if (!ALS_JSON) console.log(s); };
const nf = (n, d = 0) => (n === null || n === undefined || Number.isNaN(n)
  ? '—'
  : new Intl.NumberFormat('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n));
const wacht = (ms) => new Promise((k) => { setTimeout(k, ms); });
const schaal = (n) => Math.max(1, LICHT ? Math.ceil(n / 2) : n);

/* ----------------------------------------------------------------------------
   DE ACHT GROOTHEDEN
   ----------------------------------------------------------------------------
   P95 STAAT ER EXPLICIET BIJ, en dat is geen detail: de bestaande
   `belastingproef.mjs` rapporteert p50, p90 en p99. §65 vraagt P95, en het
   verschil tussen p90 en p99 is bij kleine aantallen groot — bij tien metingen
   IS p99 de hoogste waarde. Daarom staat het aantal metingen altijd bij het
   kwantiel: een p95 over tien metingen is de negende waarde en niet een
   percentiel.
-------------------------------------------------------------------------- */
function grootheden(waarden, { fouten = 0, totaal = null } = {}) {
  const n = waarden.length;
  const alle = totaal ?? (n + fouten);
  if (!n) {
    return {
      n: 0, totaal: alle, gemiddelde: null, p50: null, p90: null, p95: null,
      laagste: null, hoogste: null,
      foutpercentage: alle ? Number(((fouten / alle) * 100).toFixed(1)) : null,
      waarschuwing: 'geen enkele geslaagde meting',
    };
  }
  const s = [...waarden].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.ceil(s.length * p) - 1)];
  return {
    n,
    totaal: alle,
    gemiddelde: Math.round(s.reduce((a, b) => a + b, 0) / n),
    p50: q(0.5),
    p90: q(0.9),
    p95: q(0.95),
    laagste: s[0],
    hoogste: s[s.length - 1],
    foutpercentage: alle ? Number(((fouten / alle) * 100).toFixed(1)) : 0,
    /* EEN KWANTIEL OVER WEINIG METINGEN IS EEN POSITIE EN GEEN PERCENTIEL.
       Zonder deze waarschuwing leest 'p95 = 4.200 ms' als een statistische
       uitspraak terwijl het bij tien metingen gewoon de tiende waarde is. */
    ...(n < 20 ? { waarschuwing: `${n} metingen — p90 en p95 zijn hier een POSITIE in de reeks, geen percentiel` } : {}),
  };
}

/* ----------------------------------------------------------------------------
   GEHEUGEN EN OPSLAG
-------------------------------------------------------------------------- */
function rssKb(pid) {
  if (!pid) return null;
  /* ALLEEN DEZE PID — de PID van het kindproces dat dit script zelf heeft
     gestart. Nooit een zoekopdracht op een procesnaam. */
  const r = spawnSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' });
  const n = Number((r.stdout || '').trim().split('\n').pop());
  return Number.isFinite(n) && n > 0 ? n : null;
}

function mapBytes(wortel) {
  let bytes = 0;
  let bestanden = 0;
  if (!existsSync(wortel)) return { bytes, bestanden };
  const loop = (m) => {
    for (const naam of readdirSync(m)) {
      const vol = join(m, naam);
      const st = statSync(vol);
      if (st.isDirectory()) loop(vol);
      else { bytes += st.size; bestanden += 1; }
    }
  };
  loop(wortel);
  return { bytes, bestanden };
}

/* ----------------------------------------------------------------------------
   DE OPSTELLING
-------------------------------------------------------------------------- */
const OPSLAG = mkdtempSync(join(tmpdir(), 'vibe-schaal-'));
mkdirSync(OPSLAG, { recursive: true });
const ENV = {
  ...process.env,
  RAPPORT_OPSLAG: OPSLAG,
  MAIL_MODUS: 'test',
  CRM_MODUS: 'test',
  /* De tempogrenzen gaan omhoog, want anders meet deze proef de BEGRENZER in
     plaats van de keten. Dat de begrenzer werkt, is elders getoetst. */
  RAPPORT_MAX_PER_IP: '500',
  RAPPORT_MAX_PER_EMAIL: '500',
};

const server = spawn('node', ['scripts/dev-server.mjs', '--poort', String(POORT)], {
  cwd: WORTEL, env: ENV, stdio: ['ignore', 'pipe', 'pipe'],
});
let serverUit = '';
server.stdout.on('data', (d) => { serverUit += d; });
server.stderr.on('data', (d) => { serverUit += d; });
const opruimen = () => { try { server.kill('SIGTERM'); } catch { /* al weg */ } };
process.on('SIGINT', () => { opruimen(); process.exit(130); });

async function wachtTotLuistert(ms = 30000) {
  const eind = Date.now() + ms;
  while (Date.now() < eind) {
    try { if ((await fetch(`${BASIS}/`, { signal: AbortSignal.timeout(2000) })).status) return true; } catch { /* nog niet */ }
    await wacht(200);
  }
  return false;
}

async function haal(pad, opties = {}) {
  const begin = Date.now();
  try {
    const a = await fetch(`${BASIS}${pad}`, { signal: AbortSignal.timeout(60000), ...opties });
    const tekst = await a.text();
    let json = null;
    try { json = JSON.parse(tekst); } catch { /* geen json */ }
    return { ok: true, status: a.status, json, ms: Date.now() - begin, bytes: Buffer.byteLength(tekst) };
  } catch (e) {
    return { ok: false, status: 0, json: null, ms: Date.now() - begin, waarom: e.message };
  }
}

/* Een reeks taken met een gelijktijdigheidsgrens. */
async function parallel(aantal, gelijktijdig, taak) {
  const uitkomsten = [];
  let volgende = 0;
  const werker = async () => {
    while (volgende < aantal) {
      const i = volgende; volgende += 1;
      uitkomsten.push(await taak(i));
    }
  };
  await Promise.all(Array.from({ length: Math.min(gelijktijdig, aantal) }, werker));
  return uitkomsten;
}

const AFGEROND = new Set(['GEREED', 'ONVOLDOENDE_DATA', 'MISLUKT']);
let beheersleutel = null;

async function eenRapportage(velden, merk) {
  const begin = Date.now();
  const a = await haal('/api/public/site/rapport', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': merk },
    body: JSON.stringify({
      ...velden,
      naam: 'Schaalbaarheidsproef',
      email: `${merk}@voorbeeld.invalid`,
      organisatie: 'Vibe (proef)',
    }),
  });
  if (!a.json?.rapport_id) return { ok: false, waarom: `HTTP ${a.status}: ${a.json?.fout || ''}`, ms: Date.now() - begin };
  const id = a.json.rapport_id;
  const eind = Date.now() + GEDULD_MS;
  let laatste = null;
  while (Date.now() < eind) {
    laatste = await haal(`/api/public/site/rapport/${id}`);
    if (AFGEROND.has(laatste.json?.status)) break;
    await wacht(400);
  }
  return {
    ok: laatste?.json?.status === 'GEREED',
    status: laatste?.json?.status || 'TIJD_OP',
    id,
    ms: Date.now() - begin,
  };
}

/* ============================================================================
   DE TWAALF ONDERDELEN
   ========================================================================== */
const ONDERDELEN = [];
const onderdeel = (nr, naam, fn, { naarBuiten = 0, toelichting = null } = {}) => {
  ONDERDELEN.push({ nr, naam, fn, naarBuiten, toelichting });
};

/* 1 · GELIJKTIJDIGE RAPPORTAGEAANVRAGEN */
onderdeel(1, 'gelijktijdige rapportageaanvragen', async () => {
  const n = schaal(6);
  const ADRESSEN = [
    { vbo_id: '0202010000838007', straat: 'Utrechtseweg', huisnummer: 310, toevoeging: 'B01', postcode: '6812AR', plaats: 'Arnhem', vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
    { straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam', vastgoedtype: 'kantoorpand', rol: 'beheerder' },
    { straat: 'Kerkstraat', huisnummer: 1, plaats: 'Cuijk', vastgoedtype: 'bedrijfspand', rol: 'ondernemer' },
  ];
  const r = await parallel(n, 3, (i) => eenRapportage(
    ADRESSEN[i % ADRESSEN.length],
    `schaal-rap-${Date.now().toString(36)}-${i}`,
  ));
  const goed = r.filter((x) => x.ok);
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten: r.length - goed.length, totaal: r.length }),
    eenheid: 'ms per rapportage',
    extra: `${goed.length}/${r.length} GEREED; drie panden afgewisseld zodat niet de cache wordt gemeten`,
  };
}, { naarBuiten: 5, toelichting: 'elke rapportage doet ongeveer vijf verzoeken naar PDOK, 3DBAG en PVGIS' });

/* 2 · GROTE GEMEENTEN */
onderdeel(2, 'grote gemeenten (gebiedsrapportage)', async () => {
  /* DRIE GEMEENTEN VAN VERSCHILLENDE OMVANG, zodat de uitkomst iets zegt over
     de SCHAAL en niet over één gemeente. */
  const gemeenten = ['Amsterdam', 'Arnhem', 'Cuijk'];
  const r = [];
  for (const [i, g] of gemeenten.entries()) {
    r.push({
      gemeente: g,
      ...(await eenRapportage(
        { gemeente: g, vastgoedtype: 'gebied', rol: 'gemeente' },
        `schaal-geb-${Date.now().toString(36)}-${i}`,
      )),
    });
  }
  const goed = r.filter((x) => x.ok);
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten: r.length - goed.length, totaal: r.length }),
    eenheid: 'ms per gebiedsrapportage',
    extra: r.map((x) => `${x.gemeente}: ${x.status} in ${nf(x.ms)} ms`).join(' · '),
  };
}, { naarBuiten: 3, toelichting: 'per gemeente enkele verzoeken; de gebiedsroute doet er minder dan de pandroute' });

/* 3 · GROTE PORTEFEUILLES */
onderdeel(3, 'grote portefeuilles', async () => {
  if (!beheersleutel) return { n: 0, waarschuwing: 'geen beheersleutel; de portefeuilleroute hangt achter de sleutel' };
  const kop = { 'content-type': 'application/json', 'x-beheer-sleutel': beheersleutel };
  const maten = [50, 500, 2000].map(schaal);
  const metingen = [];
  let fouten = 0;
  for (const m of maten) {
    const rijen = ['straat,huisnummer,postcode,plaats,type'];
    for (let i = 0; i < m; i += 1) {
      /* Afwisselende adressen, en elke tiende een DUBBELE — zo meet de proef
         ook het ontdubbelen en niet alleen het ontleden. */
      const k = i % 10 === 0 ? i - 1 : i;
      rijen.push(`Teststraat ${k % 500},${(k % 180) + 1},${3000 + (k % 999)}AB,Rotterdam,kantoor`);
    }
    const csv = rijen.join('\n');
    const a = await haal('/api/intern/beheer/portefeuille', {
      method: 'POST', headers: kop, body: JSON.stringify({ csv }),
    });
    if (a.status === 200) metingen.push({ rijen: m, ms: a.ms, bytes: Buffer.byteLength(csv) });
    else { fouten += 1; metingen.push({ rijen: m, status: a.status, fout: true }); }
  }
  const goed = metingen.filter((x) => !x.fout);
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten, totaal: metingen.length }),
    eenheid: 'ms per lijst',
    extra: metingen.map((x) => (x.fout ? `${x.rijen} rijen: HTTP ${x.status}` : `${nf(x.rijen)} rijen (${nf(x.bytes)} B): ${nf(x.ms)} ms`)).join(' · '),
  };
}, { naarBuiten: 0, toelichting: 'de portefeuilleroute doet geen enkel extern verzoek' });

/* 4 · GEOGRAFISCHE QUERIES */
onderdeel(4, 'geografische queries (adresoplossing)', async () => {
  const n = schaal(20);
  const ADRESSEN = [
    { straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem' },
    { straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam' },
    { straat: 'Kerkstraat', huisnummer: 1, plaats: 'Cuijk' },
    { straat: 'Damrak', huisnummer: 1, plaats: 'Amsterdam' },
  ];
  const r = await parallel(n, 4, async (i) => haal('/api/public/site/adres', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(ADRESSEN[i % ADRESSEN.length]),
  }));
  const goed = r.filter((x) => x.status === 200);
  const uitkomsten = {};
  for (const x of goed) { const u = x.json?.uitkomst || '?'; uitkomsten[u] = (uitkomsten[u] || 0) + 1; }
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten: r.length - goed.length, totaal: r.length }),
    eenheid: 'ms per adresvraag',
    extra: `uitkomsten ${JSON.stringify(uitkomsten)}; vier adressen afgewisseld`,
  };
}, { naarBuiten: 1, toelichting: 'één verzoek per adresvraag naar de PDOK-locatieserver, tenzij uit de cache' });

/* 5 · CAPACITY INTELLIGENCE */
onderdeel(5, 'Capacity Intelligence', async () => {
  if (!beheersleutel) return { n: 0, waarschuwing: 'geen beheersleutel' };
  /* De congestietelling over ALLE rapportages van deze proef. Dat is de
     zwaarste capaciteitsvraag die het platform kent: zij leest elke meta en
     telt per richting en per netvlak. */
  const kop = { 'x-beheer-sleutel': beheersleutel };
  const n = schaal(10);
  const r = await parallel(n, 3, () => haal('/api/intern/beheer/overzicht', { headers: kop }));
  const goed = r.filter((x) => x.status === 200);
  const c = goed[0]?.json?.congestie || null;
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten: r.length - goed.length, totaal: r.length }),
    eenheid: 'ms per congestietelling',
    extra: c
      ? `over ${c.over} rapportages: afname beperkt ${c.afname.beperkt}, teruglevering beperkt ${c.teruglevering.beperkt}, `
        + `meerduidig ${c.meerduidig}, zonder stand ${c.zonder_stand} — de twee richtingen blijven apart (§13)`
      : 'geen congestiestand in het overzicht',
  };
}, { naarBuiten: 0, toelichting: 'de telling leest de opslag en doet geen extern verzoek' });

/* 6 · PDF-GENERATIE */
onderdeel(6, 'PDF-generatie', async () => {
  if (!beheersleutel) return { n: 0, waarschuwing: 'geen beheersleutel' };
  const kop = { 'x-beheer-sleutel': beheersleutel };
  const lijst = await haal('/api/intern/beheer/overzicht', { headers: kop });
  const rijen = lijst.json?.rapportages?.rapportages || [];
  const metPdf = [];
  for (const r of rijen.slice(0, schaal(10))) {
    const m = await haal(`/api/intern/beheer/rapportage/${r.rapport_id}`, { headers: kop });
    const meta = m.json?.rapportage;
    if (meta?.heeftPdf && meta.pdf_bytes) metPdf.push({ bytes: meta.pdf_bytes, ms: meta.duur_ms });
  }
  if (!metPdf.length) return { n: 0, waarschuwing: 'geen rapportage met een PDF gevonden' };
  const bytes = metPdf.map((x) => x.bytes);
  return {
    ...grootheden(metPdf.map((x) => x.ms), { totaal: metPdf.length }),
    eenheid: 'ms per volledige rapportage (inclusief PDF)',
    extra: `${metPdf.length} PDF's, ${nf(Math.min(...bytes))} tot ${nf(Math.max(...bytes))} bytes, `
      + `gemiddeld ${nf(Math.round(bytes.reduce((a, b) => a + b, 0) / bytes.length))} bytes`,
  };
}, { naarBuiten: 0, toelichting: 'de PDF\'s zijn al gemaakt in onderdeel 1; dit leest hun maten uit de opslag' });

/* 7 · SCHEDULER */
onderdeel(7, 'scheduler', async () => {
  const werkmap = mkdtempSync(join(tmpdir(), 'vibe-schaal-sched-'));
  const draai = (args) => {
    const begin = Date.now();
    const r = spawnSync('node', ['scripts/sync/scheduler/cli.mjs', ...args, '--werkmap', werkmap], {
      cwd: WORTEL, env: ENV, encoding: 'utf8', timeout: 300000,
    });
    return { code: r.status, ms: Date.now() - begin, uit: r.stdout || '' };
  };
  const grond = draai(['grondleg']);
  if (grond.code !== 0) return { n: 0, waarschuwing: `grondleg faalde met exit ${grond.code}` };
  const cycli = [];
  for (let i = 0; i < schaal(3); i += 1) cycli.push(draai(['synthetisch']));
  const goed = cycli.filter((c) => c.code === 0);
  const naarBuiten = goed.map((c) => Number(/verzoeken naar buiten:\s*(\d+)/.exec(c.uit)?.[1] ?? -1));
  return {
    ...grootheden(goed.map((c) => c.ms), { fouten: cycli.length - goed.length, totaal: cycli.length }),
    eenheid: 'ms per synthetische cyclus',
    extra: `grondleg ${nf(grond.ms)} ms; verzoeken naar buiten per cyclus: ${naarBuiten.join(', ')}`,
  };
}, { naarBuiten: 0, toelichting: 'een SYNTHETISCHE cyclus gaat niet naar buiten; dat staat in de uitkomst' });

/* 8 · WACHTRIJ */
onderdeel(8, 'wachtrij', async () => {
  if (!beheersleutel) return { n: 0, waarschuwing: 'geen beheersleutel' };
  const kop = { 'x-beheer-sleutel': beheersleutel };
  /* DE PIEKDIEPTE MOET TIJDENS DE BELASTING WORDEN GEMETEN. De eindstand is
     altijd nul — de rij is dan leeg — en dan leest 'afgewezen: 0' als 'de rij
     beschermt niets', terwijl hij misschien nooit vol raakte. */
  let piekDiepte = 0;
  let piekActief = 0;
  let meten = true;
  const bemonster = (async () => {
    const metingen = [];
    while (meten) {
      const a = await haal('/api/intern/beheer/overzicht', { headers: kop });
      const w = a.json?.wachtrij;
      if (w) {
        piekDiepte = Math.max(piekDiepte, w.diepte || 0);
        piekActief = Math.max(piekActief, w.actief || 0);
        metingen.push(a.ms);
      }
      await wacht(150);
    }
    return metingen;
  })();

  const n = schaal(8);
  const r = await parallel(n, n, (i) => haal('/api/public/site/rapport', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': `schaal-rij-${Date.now().toString(36)}-${i}` },
    body: JSON.stringify({
      vbo_id: '0202010000838007', straat: 'Utrechtseweg', huisnummer: 310, toevoeging: 'B01',
      postcode: '6812AR', plaats: 'Arnhem', vastgoedtype: 'kantoorpand', rol: 'eigenaar',
      naam: 'Rijproef', email: `rij-${i}@voorbeeld.invalid`,
    }),
  }));
  /* NIET STOPPEN BIJ DE LAATSTE POST. Een POST geeft 202 en komt direct terug;
     het WERK begint dan pas. Mijn eerste versie stopte de bemonstering zodra de
     burst was ingediend en mat daardoor piekdiepte 0 bij een rij die wel vol
     liep. Er wordt nu doorbemonsterd tot de rij leeg is of het geduld op is. */
  const totLeeg = Date.now() + Math.min(GEDULD_MS, 180000);
  for (;;) {
    const a = await haal('/api/intern/beheer/overzicht', { headers: kop });
    const w2 = a.json?.wachtrij;
    if (!w2) break;
    if ((w2.diepte || 0) === 0 && (w2.actief || 0) === 0) break;
    if (Date.now() > totLeeg) break;
    await wacht(200);
  }
  meten = false;
  const bemonstering = await bemonster;

  const aangenomen = r.filter((x) => x.status === 202 || x.status === 200);
  const afgewezen = r.filter((x) => x.status === 503);
  const na = await haal('/api/intern/beheer/overzicht', { headers: kop });
  const w = na.json?.wachtrij || {};
  return {
    ...grootheden(bemonstering, { totaal: bemonstering.length }),
    eenheid: 'ms per toestandsvraag tijdens de belasting',
    extra: `${n} aanvragen in één keer: ${aangenomen.length} aangenomen, ${afgewezen.length} afgewezen met 503. `
      + `PIEK tijdens de proef: diepte ${piekDiepte} van ${w.grenzen?.rijlengte ?? '?'}, `
      + `gelijktijdig ${piekActief} van ${w.grenzen?.gelijktijdig ?? '?'}`
      + (piekDiepte < (w.grenzen?.rijlengte ?? Infinity)
        ? ' — de rij raakte NIET vol, dus de afwijzingsgrens is in deze proef niet geraakt'
        : ' — de rij raakte vol en wees af, zoals bedoeld'),
  };
}, { naarBuiten: 5, toelichting: 'elke aangenomen aanvraag doet alsnog de volledige keten' });

/* 9 · DATABASE */
onderdeel(9, 'database', async () => ({
  n: 0,
  nietVanToepassing: true,
  waarschuwing:
    'er IS geen database. Gemeten: de wortel-package.json draagt nul afhankelijkheden en '
    + 'api/package.json alleen express; de persistentie is het bestandssysteem (api/rapport/opslag.js) '
    + 'plus JSON-registers in data/. Een databasebelasting meten die er niet is, zou een getal '
    + 'opleveren over niets.',
}), { naarBuiten: 0 });

/* 10 · CACHE */
onderdeel(10, 'cache (de idempotentiegrendel)', async () => {
  /* DE GRENDEL IS DE CACHE VAN DEZE KETEN, en hij is eerder een val geweest:
     een belastingproef die twee keer hetzelfde merk gebruikt, meet de snelheid
     van de grendel en meldt 109.000 rapportages per minuut. Dat getal was echt
     en zei niets over de keten. Hier wordt hij MET OPZET gemeten, apart. */
  const merk = `schaal-cache-${Date.now().toString(36)}`;
  const velden = {
    vbo_id: '0202010000838007', straat: 'Utrechtseweg', huisnummer: 310, toevoeging: 'B01',
    postcode: '6812AR', plaats: 'Arnhem', vastgoedtype: 'kantoorpand', rol: 'eigenaar',
    naam: 'Cacheproef', email: `${merk}@voorbeeld.invalid`,
  };
  const eerste = await eenRapportage(velden, merk);
  const n = schaal(10);
  const herhalingen = await parallel(n, 4, () => haal('/api/public/site/rapport', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': merk },
    body: JSON.stringify(velden),
  }));
  const goed = herhalingen.filter((x) => x.json?.herhaling === true || x.status === 200);
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten: herhalingen.length - goed.length, totaal: herhalingen.length }),
    eenheid: 'ms per herhaald verzoek',
    extra: `de EERSTE aanvraag kostte ${nf(eerste.ms)} ms (${eerste.status}); de herhalingen `
      + `${goed.filter((x) => x.json?.herhaling).length}/${herhalingen.length} als herhaling erkend. `
      + 'Dit getal is de snelheid van de GRENDEL en niet van de keten.',
  };
}, { naarBuiten: 5, toelichting: 'alleen de eerste aanvraag gaat naar buiten; de herhalingen niet' });

/* 11 · WEBSITEHERBOUW */
onderdeel(11, 'websiteherbouw', async () => ({
  n: 0,
  nietGemeten: true,
  waarschuwing:
    'NIET GEMETEN, met reden. De SEO-bouw (scripts/seo/bouw.mjs en '
    + 'scripts/seo/genereer.mjs) SCHRIJFT gecommitte HTML in de repositorywortel. Die in een '
    + 'belastingproef draaien zou de werkboom veranderen terwijl er meerdere sessies in deze '
    + 'repository werken. Wat er WEL is gemeten, en elders: `scripts/start.mjs --controleer` meet '
    + 'de statische UITLEVERING — GET / op 200 met 38.688 bytes en een proefpagina uit het '
    + 'routeregister op 200. De HERBOUW zelf is dus niet gemeten, de uitlevering wel.',
}), { naarBuiten: 0 });

/* 12 · AUTHORITY-PRODUCTEN */
onderdeel(12, 'Authority-producten', async () => {
  const n = schaal(2);
  const metingen = [];
  for (let i = 0; i < n; i += 1) {
    const begin = Date.now();
    /* ZONDER `--schrijf`: het bouwt en toetst de producten in het geheugen en
       raakt `uitvoer/` niet aan. Dat is precies de belasting die telt — het
       wegschrijven is een schijfbewerking die apart is gemeten. */
    const r = spawnSync('node', ['scripts/authority/maak-producten.mjs'], {
      cwd: WORTEL, env: ENV, encoding: 'utf8', timeout: 300000,
    });
    metingen.push({ code: r.status, ms: Date.now() - begin });
  }
  const goed = metingen.filter((x) => x.code === 0);
  const map = join(WORTEL, 'uitvoer', 'authority', 'producten');
  const opschijf = mapBytes(map);
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten: metingen.length - goed.length, totaal: metingen.length }),
    eenheid: 'ms per volledige productbouw',
    extra: `${nf(opschijf.bestanden)} bestanden en ${nf(opschijf.bytes)} bytes staan er al op schijf; `
      + 'de bouw hierboven draaide ZONDER --schrijf en raakte uitvoer/ niet aan',
  };
}, { naarBuiten: 0, toelichting: 'de productbouw leest registers uit de repository; nul netwerkverzoeken' });

/* ========================================================================== */
uit('='.repeat(104));
uit('SCHAALBAARHEID — de twaalf onderdelen van §65 met de acht grootheden');
uit('='.repeat(104));
uit('');
uit('Gecontroleerde LOKALE belasting. De aantallen zijn klein met opzet: de keten praat met');
uit('PDOK, de 3DBAG en PVGIS, en §65 verbiedt een ongeautoriseerde belastingstest op een');
uit('externe bron. Per onderdeel staat hoeveel verzoeken naar buiten gaan.');
if (LICHT) uit('--licht: alle aantallen gehalveerd.');
uit('');

if (!await wachtTotLuistert()) {
  uit(`de opstelling luistert niet binnen 30 seconden:\n${serverUit.slice(-600)}`);
  opruimen();
  process.exit(1);
}
const sleutelbestand = join(OPSLAG, 'beheersleutel.txt');
beheersleutel = existsSync(sleutelbestand) ? readFileSync(sleutelbestand, 'utf8').trim() : null;

const geheugenVoor = rssKb(server.pid);
const opslagVoor = mapBytes(OPSLAG);
uit(`opstelling     ${BASIS}  (PID ${server.pid})`);
uit(`opslag         ${OPSLAG}`);
uit(`geheugen voor  ${geheugenVoor === null ? 'niet te meten' : `${nf(Math.round(geheugenVoor / 1024))} MB RSS`}`);
uit('');

/* HET PIEKGEHEUGEN, en niet alleen begin en eind. Gemeten over een hele ronde
   ging het RSS van het serverproces van 1.015 MB naar 652 MB: de afvalophaler
   had tussentijds geruimd. Een eindstand alleen zegt dus niets over wat het
   proces op zijn zwaarste moment nodig had. */
let piekKb = geheugenVoor || 0;

const uitkomsten = [];
for (const o of ONDERDELEN) {
  const voorKb = rssKb(server.pid);
  const voorOpslag = mapBytes(OPSLAG);
  let r;
  try { r = await o.fn(); } catch (e) { r = { n: 0, waarschuwing: `de meting viel om: ${e.message}` }; }
  const naKb = rssKb(server.pid);
  if (naKb !== null) piekKb = Math.max(piekKb, naKb);
  const naOpslag = mapBytes(OPSLAG);

  const meting = {
    nr: o.nr, naam: o.naam, ...r,
    geheugen_mb: naKb === null ? null : Number((naKb / 1024).toFixed(1)),
    geheugen_delta_mb: (naKb === null || voorKb === null) ? null : Number(((naKb - voorKb) / 1024).toFixed(1)),
    opslag_delta_bytes: naOpslag.bytes - voorOpslag.bytes,
    opslag_delta_bestanden: naOpslag.bestanden - voorOpslag.bestanden,
    verzoeken_naar_buiten_per_eenheid: o.naarBuiten,
    toelichting_naar_buiten: o.toelichting,
  };
  uitkomsten.push(meting);

  uit(`${String(o.nr).padStart(2)} · ${o.naam}`);
  if (r.nietVanToepassing || r.nietGemeten) {
    uit(`     ${r.nietVanToepassing ? 'NIET VAN TOEPASSING' : 'NIET GEMETEN'} — ${r.waarschuwing}`);
    uit('');
    continue;
  }
  if (!r.n) {
    uit(`     GEEN METING — ${r.waarschuwing || 'onbekende reden'}`);
    uit('');
    continue;
  }
  uit(`     ${r.n}/${r.totaal} metingen · gemiddeld ${nf(r.gemiddelde)} · p50 ${nf(r.p50)} · p90 ${nf(r.p90)} · p95 ${nf(r.p95)} · hoogste ${nf(r.hoogste)} ${r.eenheid || 'ms'}`);
  uit(`     foutpercentage ${nf(r.foutpercentage, 1)} %${r.waarschuwing ? ` · ${r.waarschuwing}` : ''}`);
  uit(`     geheugen ${meting.geheugen_mb === null ? '—' : `${nf(meting.geheugen_mb, 1)} MB RSS`}`
    + `${meting.geheugen_delta_mb === null ? '' : ` (${meting.geheugen_delta_mb >= 0 ? '+' : ''}${nf(meting.geheugen_delta_mb, 1)} MB)`}`
    + ` · opslag ${meting.opslag_delta_bytes >= 0 ? '+' : ''}${nf(meting.opslag_delta_bytes)} B in `
    + `${meting.opslag_delta_bestanden >= 0 ? '+' : ''}${nf(meting.opslag_delta_bestanden)} bestand(en)`);
  uit(`     naar buiten: ${o.naarBuiten} verzoek(en) per eenheid — ${o.toelichting || 'geen toelichting'}`);
  if (r.extra) uit(`     ${r.extra}`);
  uit('');
}

/* ----------------------------------------------------------------------------
   DE ACHTSTE GROOTHEID — HERSTELGEDRAG
   ----------------------------------------------------------------------------
   §65 noemt het als grootheid en niet als onderdeel, en het is de enige die
   NA de belasting moet worden gemeten: komt de keten terug, of blijft zij
   beschadigd achter?
-------------------------------------------------------------------------- */
uit('-'.repeat(104));
uit('HERSTELGEDRAG — na alle belasting, komt de keten terug?');
uit('-'.repeat(104));
const herstel = {};
{
  const een = await eenRapportage({
    straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam', vastgoedtype: 'kantoorpand', rol: 'eigenaar',
  }, `schaal-herstel-${Date.now().toString(36)}`);
  herstel.na_belasting = { status: een.status, ms: een.ms, ok: een.ok };
  uit(`  één nieuwe rapportage na alles: ${een.status} in ${nf(een.ms)} ms`);

  const kop = beheersleutel ? { 'x-beheer-sleutel': beheersleutel } : {};
  const st = await haal('/api/intern/beheer/overzicht', { headers: kop });
  const w = st.json?.wachtrij || {};
  herstel.wachtrij = w;
  uit(`  wachtrij: diepte ${w.diepte ?? '?'} · actief ${w.actief ?? '?'} · herkansingen in de wacht ${w.herkansingen_in_de_wacht ?? '?'}`
    + ` · uitzonderingen ${w.uitzonderingen ?? '?'}`);

  const geheugenNa = rssKb(server.pid);
  herstel.geheugen_mb = geheugenNa === null ? null : Number((geheugenNa / 1024).toFixed(1));
  herstel.geheugen_groei_mb = (geheugenNa === null || geheugenVoor === null)
    ? null : Number(((geheugenNa - geheugenVoor) / 1024).toFixed(1));
  herstel.geheugen_piek_mb = piekKb ? Number((piekKb / 1024).toFixed(1)) : null;
  const opslagNa = mapBytes(OPSLAG);
  herstel.opslag = { bytes: opslagNa.bytes, bestanden: opslagNa.bestanden };
  uit(`  geheugen: ${herstel.geheugen_mb === null ? '—' : `${nf(herstel.geheugen_mb, 1)} MB RSS nu`}`
    + `${herstel.geheugen_piek_mb === null ? '' : `, PIEK ${nf(herstel.geheugen_piek_mb, 1)} MB tijdens de proef`}`
    + `${geheugenVoor === null ? '' : `, ${nf(Math.round(geheugenVoor / 1024))} MB bij de start`}`);
  uit('  LET OP: het RSS van dit proces zakte tijdens de proef ook weer; de PIEK is dus de');
  uit('  maat die telt en niet de eindstand.');
  uit(`  opslag:   ${nf(opslagNa.bytes)} bytes in ${nf(opslagNa.bestanden)} bestanden`
    + ` (was ${nf(opslagVoor.bytes)} in ${nf(opslagVoor.bestanden)})`);
  /* HET AANTAL RAPPORTAGES WORDT GETELD, niet geschat. Mijn eerste versie deelde
     door `bestanden / 4` op de aanname dat elke rapportage vier bestanden
     oplevert; dat is een aanname en een rapportage zonder PDF heeft er drie. */
  const mappen = readdirSync(OPSLAG).filter((naam) => {
    try { return statSync(join(OPSLAG, naam)).isDirectory(); } catch { return false; }
  });
  herstel.rapportages_op_schijf = mappen.length;
  herstel.bytes_per_rapportage = mappen.length ? Math.round(opslagNa.bytes / mappen.length) : null;
  uit(`  ${mappen.length} rapportagemappen op schijf — gemiddeld `
    + `${nf(herstel.bytes_per_rapportage)} bytes per rapportage`);
}
uit('');

const gemeten = uitkomsten.filter((u) => u.n > 0).length;
const nvt = uitkomsten.filter((u) => u.nietVanToepassing).length;
const niet = uitkomsten.filter((u) => u.nietGemeten || (!u.n && !u.nietVanToepassing)).length;

uit('='.repeat(104));
uit(`GEMETEN ${gemeten}/12 · NIET VAN TOEPASSING ${nvt} · NIET GEMETEN ${niet}`);
uit('');
uit('WAT DEZE PROEF NIET MEET, en dat hoort er met evenveel nadruk bij:');
uit('  · PRODUCTIE. Dit is één machine met een lokale opslag, één proces en een');
uit('    gelijktijdigheidsgrens van twee. Een uitrol heeft andere latentie, andere');
uit('    grenzen en meer processen.');
uit('  · DE SNELHEIDSGRENZEN VAN DE BRONNEN. PDOK, 3DBAG en PVGIS hebben er, en wij');
uit('    kennen ze niet. Een doorzet hier zegt niets over veertig echte klanten.');
uit('  · DE BEGRENZERS. De tempogrenzen zijn voor deze proef verhoogd, anders meet zij');
uit('    de begrenzer in plaats van de keten. Dat de begrenzers werken, is elders getoetst.');
uit('='.repeat(104));

if (ALS_JSON) {
  const pad = join(WORTEL, 'uitvoer', 'schaalbaarheid', 'schaalbaarheid.json');
  mkdirSync(dirname(pad), { recursive: true });
  const inhoud = {
    basis: BASIS,
    licht: LICHT,
    geheugen_bij_start_mb: geheugenVoor === null ? null : Number((geheugenVoor / 1024).toFixed(1)),
    onderdelen: uitkomsten,
    herstelgedrag: herstel,
    samenvatting: { gemeten, niet_van_toepassing: nvt, niet_gemeten: niet, totaal: 12 },
  };
  writeFileSync(pad, `${JSON.stringify(inhoud, null, 2)}\n`);
  console.log(JSON.stringify({ geschreven: pad, ...inhoud.samenvatting }, null, 2));
}

opruimen();
/* EXITCODE 0 OOK BIJ EEN ONTBREKENDE METING. Dit script MEET; de poort die
   afkeurt is `scripts/oplevering.mjs`. */
process.exit(0);
