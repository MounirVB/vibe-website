#!/usr/bin/env node
/* ============================================================================
   API-POORT — draagt het UITGELEVERDE artefact een werkende API-configuratie?
   ----------------------------------------------------------------------------
     node scripts/release/apipoort.mjs                 de volledige poort
     node scripts/release/apipoort.mjs --alleen-bron   zonder browser
     node scripts/release/apipoort.mjs --houd          laat het artefact staan

   UITGANGEN, en zij zijn met opzet verschillend:
     0  alles goed
     1  DE MECHANIEK IS STUK — een defect in deze repository
     2  de mechaniek is goed, maar een VEREISTE productiewaarde ontbreekt;
        dat is een hostingbesluit (V9 in docs/RELEASE-VOORWAARDEN.md) en geen
        defect in de code
     3  NIET GEMETEN — geen browser gevonden. Nooit PASS.

   WAAROM DEZE POORT BESTAAT. GEMETEN DEFECT, 3 december 2026.

   `aanvraag/aanvraag.js` viel voor zijn API-adres terug op de lege
   tekenreeks. Niets zette een waarde, dus elk verzoek ging naar de origin van
   de pagina — de STATISCHE host. Die gaf 404 met `text/html`, de voorkant las
   dat als "geen treffer", en vertelde de bezoeker dat zijn adres niet bestond.

   GEEN ENKELE BESTAANDE POORT KON DIT ZIEN, en dat is de reden dat deze poort
   er is. Lokaal staan de statische site en de API op ÉÉN origin
   (`scripts/dev-server.mjs`), dus daar was de lege terugval juist en slaagde
   elke browserreis. Deze poort meet daarom twee dingen die de andere niet
   meten:

     1. HET ARTEFACT EN NIET DE BRON. `scripts/publiek-artefact.mjs --bouw`
        levert exact de bestandenset die de statische host serveert. Een
        configuratie die alleen in de repository staat maar niet in het
        artefact, is in productie afwezig.
     2. DE SCHEIDING VAN DE TWEE LAGEN. De reis hieronder draait over een
        STATISCHE host zonder API, precies zoals productie. De vier gevallen
        uit §11 — goed, ontbrekend, ongeldig en onbereikbaar — krijgen elk een
        eigen reis in een ECHTE Chrome.

   DE EIS DIE ALLE FAALGEVALLEN DELEN: in geen enkel faalgeval mag de pagina
   iets over het adres van de bezoeker zeggen. De poort zoekt die tekst in de
   VOLLEDIGE paginatekst en niet alleen in het meldingsveld, en haalt de tekst
   uit het artefact in plaats van haar hier op te schrijven — een poort die
   haar eigen tekst matcht, meet zichzelf.
   ========================================================================== */
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  API_PAD, CONFIGURATIE_ID, KEURGEVALLEN, SOORT, VEREISTE_HOSTS, ZELFDE_ORIGIN,
  keurApiBasis, leesConfiguratie, vervangConfiguratie, zonderConfiguratie,
} from '../seo/lib/apibasis.mjs';
import { zonderCommentaar } from '../qa/statisch.mjs';
import { vindBrowser } from '../rapport/pdf.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..', '..');

const wacht = (ms) => new Promise((r) => setTimeout(r, ms));

/* ============================================================ het artefact */

/**
 * Bouwt het publieke artefact en geeft de map terug.
 * Dit is de set die de statische host serveert — niet de repository.
 */
export function bouwArtefact(doel = mkdtempSync(join(tmpdir(), 'vibe-apipoort-artefact-'))) {
  execFileSync(process.execPath, [join(WORTEL, 'scripts', 'publiek-artefact.mjs'), '--bouw', doel], {
    cwd: WORTEL, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  return doel;
}

/* ====================================================== de statische host */

const TYPEN = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Een statische host over een map, met een poort boven 46000.
 *
 * `overschrijf` legt per pad een andere inhoud klaar. Daarmee is elk
 * configuratiegeval op het ECHTE artefact te meten zonder dat er in de
 * repository of in het artefact wordt geschreven.
 *
 * DE 404 IS EXPLICIET `text/html`, want dat is wat een statische host geeft
 * en precies de vorm die de voorkant als "geen treffer" las.
 */
export async function statischeHost(wortel, { overschrijf = {}, metApi = false } = {}) {
  const server = createServer((req, res) => {
    const pad = decodeURIComponent((req.url || '/').split('?')[0]);
    /* `metApi` zet de API op DEZELFDE origin als de pagina — de lokale
       opstelling van `scripts/dev-server.mjs`. Daar is `zelfde-origin` de
       juiste waarde, en die reis moet blijven slagen; anders zou deze
       reparatie de ontwikkelomgeving kapot maken. */
    if (metApi && pad.startsWith(API_PAD)) {
      antwoordApi(req, res, pad);
      return;
    }
    if (Object.prototype.hasOwnProperty.call(overschrijf, pad)) {
      const inhoud = overschrijf[pad];
      res.writeHead(200, { 'Content-Type': TYPEN[extname(pad)] || 'text/html; charset=utf-8' });
      res.end(inhoud);
      return;
    }
    const kandidaten = pad.endsWith('/') ? [join(pad, 'index.html')] : [pad, join(pad, 'index.html')];
    for (const k of kandidaten) {
      if (Object.prototype.hasOwnProperty.call(overschrijf, k)) {
        res.writeHead(200, { 'Content-Type': TYPEN[extname(k)] || 'text/html; charset=utf-8' });
        res.end(overschrijf[k]);
        return;
      }
      const abs = resolve(wortel, `.${normalize(k)}`);
      if (!abs.startsWith(wortel + sep)) break;
      try {
        if (statSync(abs).isFile()) {
          res.writeHead(200, { 'Content-Type': TYPEN[extname(abs)] || 'application/octet-stream' });
          res.end(readFileSync(abs));
          return;
        }
      } catch { /* volgende kandidaat */ }
    }
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><title>404</title><h1>404 Not Found</h1>');
  });
  const poort = await luister(server);
  return {
    poort,
    url: `http://127.0.0.1:${poort}`,
    sluit: () => new Promise((k) => server.close(k)),
  };
}

/**
 * Antwoordt op de twee publieke routes zoals `api/rapport/index.js` doet.
 * Eén implementatie, zodat de losse API-origin en de één-origin-opstelling
 * niet elk hun eigen nagemaakte antwoord krijgen.
 *
 * DE TREFFER IS EEN FIXTURE EN GEEN BAG-METING; zie FIXTURE_TREFFER.
 */
function antwoordApi(req, res, pad, { treffer = FIXTURE_TREFFER, cors = false } = {}) {
  const koppen = cors ? {
    'Access-Control-Allow-Origin': req.headers.origin || '*',
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  } : {};
  if (req.method === 'OPTIONS') { res.writeHead(204, koppen); res.end(); return; }
  if (pad === `${API_PAD}/adres`) {
    res.writeHead(200, { ...koppen, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, uitkomst: 'EXACT', treffer, waarom: 'eenduidig teruggevonden', kandidaten: [] }));
    return;
  }
  if (pad === `${API_PAD}/kwalificatie`) {
    res.writeHead(200, { ...koppen, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ vragen: [] }));
    return;
  }
  res.writeHead(404, { ...koppen, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ ok: false, fout: 'not_found' }));
}

/** Een API op een EIGEN origin, met CORS — variant 2. */
export async function apiStub({ treffer = FIXTURE_TREFFER } = {}) {
  const verzoeken = [];
  const server = createServer((req, res) => {
    const pad = (req.url || '/').split('?')[0];
    verzoeken.push(`${req.method} ${pad}`);
    antwoordApi(req, res, pad, { treffer, cors: true });
  });
  const poort = await luister(server);
  return {
    poort, verzoeken,
    url: `http://127.0.0.1:${poort}`,
    sluit: () => new Promise((k) => server.close(k)),
  };
}

/**
 * EEN VERZONNEN ADRES, en dat staat er met opzet.
 *
 * Deze poort doet geen verzoeken aan PDOK of de BAG — een releasepoort mag
 * niet van een extern register afhangen. Het adres hieronder is een FIXTURE
 * en geen meting. Dat raakt de bevinding niet: op een statische host wordt de
 * API nooit bereikt, dus de uitkomst is daar voor elk adres gelijk.
 */
export const FIXTURE_TREFFER = Object.freeze({
  vbo_id: '0000010000000001',
  gemeente: 'Toetsdorp',
  straat: 'Toetsstraat',
  huisnummer: 1,
  postcode: '1234 AB',
  plaats: 'Toetsdorp',
});

export const FIXTURE_VRAAG = 'Toetsstraat 1 Toetsdorp';

/** Luistert op een vrije poort boven 46000 en geeft het nummer terug. */
function luister(server, pogingen = 25) {
  return new Promise((klaar, mis) => {
    let n = 0;
    const probeer = () => {
      const poort = 46000 + Math.floor(Math.random() * 900) + (n % 90);
      server.once('error', (e) => {
        if (e.code === 'EADDRINUSE' && ++n < pogingen) { probeer(); return; }
        mis(e);
      });
      server.listen(poort, '127.0.0.1', () => klaar(server.address().port));
    };
    probeer();
  });
}

/* ================================================== de reis in een browser */

/**
 * Opent één Chrome en navigeert hem per geval. Geeft per geval de gemeten
 * toestand van de pagina terug, inclusief de volledige paginatekst, de
 * consoleregels en de netwerkuitkomsten.
 */
export async function reizen(gevallen, { browser = vindBrowser(), perStap = 2500 } = {}) {
  if (!browser) throw new Error('geen Chrome, Chromium of Edge gevonden');
  const werkmap = mkdtempSync(join(tmpdir(), 'vibe-apipoort-chrome-'));
  const profiel = join(werkmap, 'profiel');
  const kind = spawn(browser, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-sync',
    '--disable-component-update', '--disable-background-networking',
    '--remote-debugging-port=0', `--user-data-dir=${profiel}`, 'about:blank',
  ], { stdio: 'ignore' });

  const uitkomsten = [];
  let ws = null;
  try {
    const url = await wsAdres(profiel);
    ws = new WebSocket(url);
    await new Promise((ok, mis) => {
      const klok = setTimeout(() => mis(new Error('websocket kwam niet open')), 15000);
      ws.addEventListener('open', () => { clearTimeout(klok); ok(); }, { once: true });
      ws.addEventListener('error', () => { clearTimeout(klok); mis(new Error('geen verbinding met Chrome')); }, { once: true });
    });

    let volgnummer = 0;
    const open = new Map();
    let console_ = [];
    let netwerk = [];

    ws.addEventListener('message', (ev) => {
      let b; try { b = JSON.parse(ev.data); } catch { return; }
      if (b.id && open.has(b.id)) {
        const { ok, mis } = open.get(b.id);
        open.delete(b.id);
        b.error ? mis(new Error(b.error.message)) : ok(b.result);
        return;
      }
      if (b.method === 'Runtime.consoleAPICalled') {
        console_.push(`${b.params.type}: ${(b.params.args || []).map((a) => String(a.value ?? a.description ?? '')).join(' ')}`);
      }
      if (b.method === 'Network.responseReceived' && (b.params?.response?.url || '').includes(API_PAD)) {
        netwerk.push({ fase: 'antwoord', url: b.params.response.url, status: b.params.response.status, type: b.params.response.headers?.['content-type'] || b.params.response.mimeType || null });
      }
      if (b.method === 'Network.loadingFailed') {
        netwerk.push({ fase: 'mislukt', reden: b.params.errorText, cors: b.params.corsErrorStatus?.corsError || null });
      }
    });

    const stuur = (methode, params = {}, sessionId) => new Promise((ok, mis) => {
      const i = ++volgnummer;
      const klok = setTimeout(() => { if (open.has(i)) { open.delete(i); mis(new Error(`${methode} gaf geen antwoord`)); } }, 30000);
      klok.unref?.();
      open.set(i, { ok: (v) => { clearTimeout(klok); ok(v); }, mis: (e) => { clearTimeout(klok); mis(e); } });
      ws.send(JSON.stringify({ id: i, method: methode, params, ...(sessionId ? { sessionId } : {}) }));
    });

    const { targetId } = await stuur('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await stuur('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => stuur(m, p, sessionId);
    await s('Page.enable');
    await s('Runtime.enable');
    await s('Network.enable');

    const draai = async (expr) => {
      const r = await s('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'fout in de pagina');
      return r.result?.value;
    };

    for (const geval of gevallen) {
      console_ = [];
      netwerk = [];
      await s('Page.navigate', { url: `${geval.basis}/aanvraag/` });
      await wachtTot(draai, 'document.readyState === "complete" && !!document.querySelector("#zoek")', 8000);
      await wacht(200);

      const voor = JSON.parse(await draai(METING));

      /* Eerst de KNOP, dan ENTER. Enter gaat rechtstreeks naar de
         zoekfunctie en omzeilt een uitgezette knop; een grendel die alleen
         op de knop zit, zou hier doorlaten. */
      await draai(`(() => { const i = document.querySelector('#adres');
        i.value = ${JSON.stringify(geval.vraag || FIXTURE_VRAAG)};
        i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
      await draai('document.querySelector("#zoek").click(); true');
      await draai(`(() => { const i = document.querySelector('#adres');
        i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true; })()`);

      /* WACHTEN OP EEN UITKOMST EN NIET OP DE KLOK. Een vaste pauze maakt de
         meting afhankelijk van de snelheid van de machine, en dat is precies
         hoe een toets intermitterend wordt. De pagina is uit als er een
         melding staat of als de stap is veranderd; gebeurt geen van beide,
         dan wordt er na `perStap` alsnog gemeten en is dát de bevinding. */
      await wachtTot(draai, `(() => {
        const m = document.querySelector('#locatie-melding');
        const nu = document.querySelector('.aa-stap.is-nu');
        const knop = document.querySelector('#zoek');
        return Boolean((m && (m.textContent || '').trim())
          || (nu && nu.dataset.stap !== 'locatie')
          || (knop && knop.disabled));
      })()`, perStap, false);
      await wacht(250);

      const na = JSON.parse(await draai(METING));

      /* De keuring van de PAGINA op dezelfde gevallenlijst als de module.
         Zonder deze meting zouden twee exemplaren van dezelfde regels stil
         uiteen kunnen lopen. */
      let keuringen = null;
      if (geval.meetKeuring) {
        keuringen = [];
        for (const g of KEURGEVALLEN) {
          const letterlijk = g.waarde === undefined ? 'undefined' : JSON.stringify(g.waarde);
          const uit = await draai(
            `window.VIBE_AANVRAAG ? JSON.stringify(window.VIBE_AANVRAAG.keur(${letterlijk})) : null`
          );
          keuringen.push({ waarde: g.waarde, verwacht: g.soort, gemeten: uit ? JSON.parse(uit).soort : null });
        }
      }

      uitkomsten.push({ naam: geval.naam, voor, na, console: console_.slice(), netwerk: netwerk.slice(), keuringen });
    }
  } finally {
    try { ws?.close(); } catch { /* de browser gaat hieronder om */ }
    try { kind.kill('SIGTERM'); } catch { /* al weg */ }
    await wacht(250);
    try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
  return uitkomsten;
}

/** Wat er van de pagina wordt gelezen. Eén uitdrukking, zodat het één moment is. */
const METING = `JSON.stringify((() => {
  const m = document.querySelector('#locatie-melding');
  const knop = document.querySelector('#zoek');
  const nu = document.querySelector('.aa-stap.is-nu');
  const haak = window.VIBE_AANVRAAG || null;
  return {
    stap: nu ? nu.dataset.stap : null,
    melding: m ? (m.textContent || '').trim() : null,
    aard: m ? m.getAttribute('data-aard') : null,
    klasse: m ? m.className : null,
    knopDicht: knop ? Boolean(knop.disabled) : null,
    objectAdres: ((document.querySelector('#object-adres') || {}).textContent || '').trim(),
    paginatekst: document.body.innerText,
    configuratie: haak ? haak.configuratie : null,
    basis: haak ? haak.basis : null,
    /* DE UITGIFTEWEG, MET EEN VERZONNEN ONDERTEKEND PAD. De server geeft pdf,
       documenten en vervolg origin-RELATIEF terug — de vorm /r/<id>?t=&s= —
       en die routes hangen op de API-dienst, niet op de statische host. Zonder
       deze meting zou de poort de API-basis wel keuren en de uitgifteweg niet,
       en juist daar zat het defect van 8 december 2026.
       (Geen backticks in dit blok: het staat BINNEN een template literal.) */
    uitgifte: haak && typeof haak.uitgifteUrl === 'function'
      ? haak.uitgifteUrl('/r/proefid?t=1&s=2') : null,
    haak: Boolean(haak),
  };
})())`;

async function wachtTot(draai, expr, maxMs, verplicht = true) {
  const tot = Date.now() + maxMs;
  for (;;) {
    if (await draai(expr) === true) return true;
    if (Date.now() > tot) {
      if (verplicht) throw new Error(`wachten op ${expr} liep af`);
      return false;
    }
    await wacht(120);
  }
}

async function wsAdres(profiel, limiet = 15000) {
  const pad = join(profiel, 'DevToolsActivePort');
  const tot = Date.now() + limiet;
  while (Date.now() < tot) {
    if (existsSync(pad)) {
      const [p, route] = readFileSync(pad, 'utf8').trim().split('\n');
      if (p && route) return `ws://127.0.0.1:${p}${route}`;
    }
    await wacht(60);
  }
  throw new Error('Chrome opende geen debugpoort');
}

/* ============================================= de bron van het artefact */

/**
 * Legt de VOORKANT uit het artefact op de regel. Leest met
 * `zonderCommentaar()`, want de toelichting in dat bestand HAALT de oude,
 * foute regel aan — een controle die het commentaar meeleest, zou die
 * toelichting als het defect lezen en elke uitleg onmogelijk maken.
 *
 * De verboden tekst wordt UIT HET ARTEFACT gehaald en niet hier opgeschreven.
 */
export function keurVoorkant(artefact) {
  const bevindingen = [];
  const padJs = join(artefact, 'aanvraag', 'aanvraag.js');
  if (!existsSync(padJs)) {
    return { bevindingen: ['aanvraag/aanvraag.js staat niet in het artefact'], wording: null };
  }
  const code = zonderCommentaar(readFileSync(padJs, 'utf8'));
  const regels = code.split('\n');

  /* 1. Geen stille terugval meer. */
  if (/\|\|\s*''\s*\)\s*\+\s*['"]\/api\/public\/site/.test(code)) {
    bevindingen.push('de voorkant valt nog terug op de lege tekenreeks voor zijn API-adres');
  }
  if (/window\.VIBE_API\b/.test(code)) {
    bevindingen.push('de voorkant leest nog window.VIBE_API; de configuratie hoort uit het blok te komen');
  }

  /* 2. De configuratie komt uit het ene blok. */
  if (!code.includes(CONFIGURATIE_ID)) {
    bevindingen.push(`de voorkant leest het blok ${CONFIGURATIE_ID} niet`);
  }
  if (!/window\.VIBE_AANVRAAG\s*=/.test(code)) {
    bevindingen.push('de voorkant draagt geen meethaak; dan kan deze poort haar keuring niet nameten');
  }

  /* 3. DE ADRESMELDING HEEFT PRECIES ÉÉN GEBRUIKER, EN DAT IS DE GEEN-TAK.
        Dit is de structurele vorm van het defect: de tekst stond in een tak
        zonder voorwaarde en was daardoor het antwoord op elk niet-JSON. */
  const naam = 'GEEN_TREFFER';
  const dragend = regels
    .map((r, i) => ({ nr: i + 1, r }))
    .filter(({ r }) => r.includes(naam));
  let wording = null;
  if (dragend.length === 0) {
    bevindingen.push(`de voorkant kent geen ${naam}; dan is niet te zien waar zij over het adres spreekt`);
  } else {
    const definitie = dragend.find(({ r }) => new RegExp(`var\\s+${naam}\\s*=`).test(r));
    if (!definitie) {
      bevindingen.push(`${naam} wordt gebruikt maar nergens gedefinieerd`);
    } else {
      const m = definitie.r.match(/=\s*'([^']+)'/) || definitie.r.match(/=\s*"([^"]+)"/);
      wording = m ? m[1] : null;
      if (!wording) bevindingen.push(`de tekst van ${naam} is niet uit het artefact te lezen`);
    }
    const gebruik = dragend.filter((d) => d !== definitie);
    if (gebruik.length !== 1) {
      bevindingen.push(`${naam} heeft ${gebruik.length} gebruikers; er hoort er precies één te zijn`);
    }
    for (const g of gebruik) {
      if (!/uitkomst\s*===\s*'GEEN'/.test(g.r)) {
        bevindingen.push(`${naam} staat op regel ${g.nr} buiten de tak die op uitkomst GEEN toetst`);
      }
    }
  }

  /* 4. Die tekst komt in de code verder nergens voor. */
  if (wording) {
    const keer = code.split(wording).length - 1;
    if (keer !== 1) bevindingen.push(`de adresmelding staat ${keer} keer in de code; één keer is genoeg`);
  }

  return { bevindingen, wording };
}

/** Leest en keurt de configuratietabel uit het artefact. */
export function keurArtefactConfiguratie(artefact) {
  const pad = join(artefact, 'aanvraag', 'index.html');
  if (!existsSync(pad)) {
    return { html: null, gelezen: null, regels: [], hard: ['aanvraag/index.html staat niet in het artefact'], waarde: [] };
  }
  const html = readFileSync(pad, 'utf8');
  const gelezen = leesConfiguratie(html);
  const hard = [];
  const waarde = [];
  if (!gelezen.tabel) {
    hard.push(`het artefact draagt geen leesbare API-configuratie: ${gelezen.reden}`);
    return { html, gelezen, regels: [], hard, waarde };
  }
  const regels = Object.keys(gelezen.tabel).map((host) => ({
    host, waarde: gelezen.tabel[host], ...keurApiBasis(gelezen.tabel[host]),
  }));
  /* Een ONGELDIGE waarde is een defect in deze repository; een ONTBREKENDE
     waarde voor een vereiste host is het hostingbesluit. Twee verschillende
     dingen, twee verschillende uitgangen. */
  for (const r of regels) {
    if (!r.geldig && r.soort === SOORT.ONGELDIG) {
      hard.push(`de waarde voor ${r.host} is ongeldig: ${r.reden}`);
    }
  }
  for (const host of VEREISTE_HOSTS) {
    const r = regels.find((x) => x.host === host);
    if (!r) hard.push(`de host ${host} staat niet in de configuratietabel van het artefact`);
    else if (!r.geldig) waarde.push(`${host}: ${r.reden}`);
  }
  return { html, gelezen, regels, hard, waarde };
}

/* ============================================================ de poort */

async function poort({ alleenBron = false, houd = false } = {}) {
  const fouten = [];
  const ontbrekendeWaarden = [];
  const nietGemeten = [];
  const regel = (ok, tekst) => console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${tekst}`);

  console.log('');
  console.log('API-POORT — de configuratie van de publieke API in het UITGELEVERDE artefact');
  console.log('='.repeat(92));
  console.log('');

  /* 1 · het artefact bouwen */
  const artefact = bouwArtefact();
  const bestanden = execFileSync(process.execPath,
    [join(WORTEL, 'scripts', 'publiek-artefact.mjs'), '--lijst'],
    { cwd: WORTEL, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n').filter(Boolean);
  console.log(`  artefact              ${artefact}`);
  console.log(`  bestanden publiek     ${bestanden.length}`);
  const apiInArtefact = bestanden.filter((p) => p.startsWith('api/')).length;
  console.log(`  bestanden onder api/  ${apiInArtefact}`);
  console.log('');
  /* Dit is GEEN fout maar de reden dat de configuratie nodig is: de
     statische host kan de API niet zelf dragen. */
  console.log(`  grondslag  de statische host serveert ${apiInArtefact} bestand(en) onder api/, dus ${API_PAD} komt daar nooit vandaan`);
  console.log('');

  /* 2 · de configuratie in het artefact */
  const cfg = keurArtefactConfiguratie(artefact);
  regel(cfg.gelezen?.aanwezig === true, `het artefact draagt het blok ${CONFIGURATIE_ID}`);
  if (cfg.gelezen?.aanwezig !== true) fouten.push(`het blok ${CONFIGURATIE_ID} staat niet in het artefact`);
  regel(Boolean(cfg.gelezen?.tabel), 'het configuratieblok is een leesbare tabel van hostnaam naar API-basis');
  for (const r of cfg.regels) {
    console.log(`        ${r.geldig ? 'goed    ' : r.soort.padEnd(8)}  ${r.host.padEnd(22)} ${JSON.stringify(r.waarde)}  — ${r.reden}`);
  }
  fouten.push(...cfg.hard);
  ontbrekendeWaarden.push(...cfg.waarde);
  const loopback = cfg.regels.filter((r) => ['127.0.0.1', 'localhost', '[::1]'].includes(r.host));
  regel(loopback.length > 0 && loopback.every((r) => r.geldig),
    `de lokale en testomgeving zijn geconfigureerd (${loopback.length} loopbackhost(s))`);
  if (!loopback.length || !loopback.every((r) => r.geldig)) {
    fouten.push('geen geldige API-basis voor de loopbackhosts; dan is de lokale omgeving niet geconfigureerd');
  }
  console.log('');

  /* 3 · de voorkant in het artefact */
  const voorkant = keurVoorkant(artefact);
  regel(voorkant.bevindingen.length === 0, 'de voorkant in het artefact heeft geen stille terugval en spreekt alleen op uitkomst GEEN over het adres');
  voorkant.bevindingen.forEach((b) => console.log(`        ${b}`));
  fouten.push(...voorkant.bevindingen);
  if (voorkant.wording) {
    console.log(`        de adresmelding is uit het artefact gelezen (${voorkant.wording.length} tekens) en wordt hieronder als VERBODEN tekst gebruikt`);
  } else {
    nietGemeten.push('de adresmelding was niet uit het artefact te lezen, dus de reizen konden haar niet uitsluiten');
  }
  console.log('');

  if (alleenBron) {
    return afsluiten({ fouten, ontbrekendeWaarden, nietGemeten, artefact, houd });
  }

  /* 4 · de vier gevallen in een ECHTE browser, over het ECHTE artefact */
  const browser = vindBrowser();
  if (!browser) {
    nietGemeten.push('geen Chrome, Chromium of Edge gevonden; de browserreizen zijn NIET GEDRAAID. Zet CHROME_PAD naar het uitvoerbare bestand.');
    return afsluiten({ fouten, ontbrekendeWaarden, nietGemeten, artefact, houd, geenBrowser: true });
  }
  console.log(`  browser               ${browser}`);

  const stub = await apiStub();
  const dood = await dodePoort();
  const basisHtml = cfg.html;

  /* Per geval een eigen statische host met een eigen configuratieblok. De
     bestanden komen uit het artefact; alleen het blok verschilt. */
  const opstellingen = [
    {
      naam: 'GOED · een eigen API-origin (variant 2)',
      tabel: { '127.0.0.1': stub.url },
      verwacht: 'reis komt door naar de objectstap, en een ondertekend /r/-pad krijgt de API-origin',
      /* DE TWEEDE HELFT VAN DEZE EIS IS OP 8 DECEMBER 2026 BIJGEKOMEN, en zij
         is de poort op een gemeten defect. Onder variant 2 staat de pagina op
         een andere origin dan de API. De server geeft pdf, documenten en
         vervolg origin-RELATIEF terug, dus zonder voorvoegsel zou de browser
         ze oplossen tegen de STATISCHE host — waar /r/ niet bestaat. De knop
         "Open uw rapportage" wees daardoor naar een 404, en de reis zag er tot
         en met de statusstap volkomen gezond uit. Deze eis bewijst dat het
         voorvoegsel de API-origin is en niet die van de pagina. */
      eis: (u) => u.na.stap === 'object' && !u.na.melding
        && u.na.uitgifte === `${stub.url}/r/proefid?t=1&s=2`,
      meetKeuring: true,
    },
    {
      naam: 'ZELFDE-ORIGIN ZONDER API · het gemeten defect',
      tabel: { '127.0.0.1': ZELFDE_ORIGIN },
      verwacht: 'technische melding; nooit een uitspraak over het adres',
      eis: (u) => u.na.aard === 'techniek' && Boolean(u.na.melding),
    },
    {
      /* DE LOKALE OPSTELLING: `scripts/dev-server.mjs` zet de statische site
         en de API op ÉÉN origin. Daar is `zelfde-origin` de juiste waarde en
         die reis moet blijven slagen — anders maakt deze poort de
         ontwikkelomgeving kapot in plaats van productie te beschermen. */
      naam: 'ZELFDE-ORIGIN MET API · de lokale opstelling (variant 1)',
      tabel: { '127.0.0.1': ZELFDE_ORIGIN },
      metApi: true,
      verwacht: 'reis komt door naar de objectstap zonder CORS, en /r/ blijft origin-relatief',
      /* DE ANDERE KANT VAN DEZELFDE EIS. Bij zelfde-origin hoort er GEEN host
         voor het uitgiftepad te komen: dat zou de lokale opstelling en variant
         1 juist breken. Zonder deze tegenproef zou een voorvoegsel dat altijd
         een absolute URL maakt er even groen uitzien. */
      eis: (u) => u.na.stap === 'object' && !u.na.melding
        && u.na.uitgifte === '/r/proefid?t=1&s=2',
    },
    {
      naam: 'ONTBREEKT · deze host staat niet in de tabel',
      tabel: { 'www.vibeenergy.nl': ZELFDE_ORIGIN },
      verwacht: 'gegrendeld bij initialisatie, zoekknop dicht',
      eis: (u) => u.voor.aard === 'techniek' && u.voor.knopDicht === true && u.na.stap === 'locatie',
    },
    {
      naam: 'ONTBREEKT · de waarde is null',
      tabel: { '127.0.0.1': null },
      verwacht: 'gegrendeld bij initialisatie, zoekknop dicht',
      eis: (u) => u.voor.aard === 'techniek' && u.voor.knopDicht === true,
    },
    {
      naam: 'ONTBREEKT · de waarde is de lege tekenreeks',
      tabel: { '127.0.0.1': '' },
      verwacht: 'gegrendeld; een lege waarde is geen keuze voor dezelfde origin',
      eis: (u) => u.voor.aard === 'techniek' && u.voor.knopDicht === true,
    },
    {
      naam: 'ONGELDIG · geen URL',
      tabel: { '127.0.0.1': 'niet-een-url' },
      verwacht: 'gegrendeld bij initialisatie, geen verzoek naar een verzonnen pad',
      eis: (u) => u.voor.aard === 'techniek' && u.voor.knopDicht === true && u.netwerk.length === 0,
    },
    {
      naam: 'ONBEREIKBAAR · een geldige origin waar niets luistert',
      tabel: { '127.0.0.1': `http://127.0.0.1:${dood}` },
      verwacht: 'reis start, zoeken geeft een technische melding',
      eis: (u) => u.voor.aard === null && u.na.aard === 'techniek',
    },
    {
      naam: 'GEEN BLOK · de pagina draagt geen configuratie',
      zonderBlok: true,
      verwacht: 'gegrendeld bij initialisatie',
      eis: (u) => u.voor.aard === 'techniek' && u.voor.knopDicht === true,
    },
  ];

  const hosts = [];
  const gevallen = [];
  for (const o of opstellingen) {
    const html = o.zonderBlok ? zonderConfiguratie(basisHtml) : vervangConfiguratie(basisHtml, o.tabel);
    if (html === null) {
      fouten.push(`het configuratieblok is niet in de pagina te vervangen; de opstelling ${o.naam} kon niet worden gebouwd`);
      continue;
    }
    const host = await statischeHost(artefact, {
      overschrijf: { '/aanvraag/index.html': html }, metApi: o.metApi === true,
    });
    hosts.push(host);
    gevallen.push({ naam: o.naam, basis: host.url, vraag: FIXTURE_VRAAG, meetKeuring: o.meetKeuring === true });
  }

  let metingen = [];
  try {
    metingen = await reizen(gevallen, { browser });
  } finally {
    for (const h of hosts) await h.sluit();
    await stub.sluit();
  }

  console.log('');
  console.log('  DE REIZEN — echte Chrome, het gebouwde artefact, een STATISCHE host');
  console.log('  ' + '-'.repeat(88));
  for (let i = 0; i < metingen.length; i += 1) {
    const u = metingen[i];
    const o = opstellingen.find((x) => x.naam === u.naam);
    const goed = Boolean(o?.eis(u));
    regel(goed, `${u.naam}`);
    console.log(`        verwacht     ${o?.verwacht}`);
    console.log(`        bij start    stap=${u.voor.stap} aard=${u.voor.aard} knopDicht=${u.voor.knopDicht} basis=${JSON.stringify(u.voor.basis)}`);
    console.log(`        na zoeken    stap=${u.na.stap} aard=${u.na.aard} melding=${JSON.stringify((u.na.melding || '').slice(0, 90))}`);
    console.log(`        configuratie soort=${u.na.configuratie?.soort} reden=${JSON.stringify(u.na.configuratie?.reden)}`);
    if (u.netwerk.length) u.netwerk.forEach((n) => console.log(`        netwerk      ${JSON.stringify(n)}`));
    else console.log('        netwerk      geen verzoek naar de API');
    u.console.forEach((c) => console.log(`        console      ${c.slice(0, 140)}`));
    if (!goed) fouten.push(`de reis "${u.naam}" deed niet wat §11 eist (${o?.verwacht})`);

    /* DE EIS DIE ALLE FAALGEVALLEN DELEN. */
    if (voorkant.wording && !u.naam.startsWith('GOED')) {
      const zegtHetAdres = (u.na.paginatekst || '').includes(voorkant.wording)
        || (u.voor.paginatekst || '').includes(voorkant.wording);
      regel(!zegtHetAdres, `        en zegt niets over het adres van de bezoeker`);
      if (zegtHetAdres) {
        fouten.push(`de reis "${u.naam}" presenteert een technische fout als een fout van de bezoeker`);
      }
    }
  }

  /* 5 · lopen de twee exemplaren van de keuring gelijk? */
  const metKeuring = metingen.find((u) => u.keuringen);
  if (!metKeuring || !metKeuring.keuringen) {
    nietGemeten.push('de keuring van de pagina is niet tegen die van apibasis.mjs gelegd; de meethaak gaf niets terug');
  } else {
    const afwijkend = metKeuring.keuringen.filter((k) => k.gemeten !== k.verwacht);
    console.log('');
    regel(afwijkend.length === 0,
      `de keuring IN DE PAGINA geeft hetzelfde oordeel als scripts/seo/lib/apibasis.mjs (${metKeuring.keuringen.length} gevallen)`);
    for (const a of afwijkend) {
      console.log(`        ${JSON.stringify(a.waarde)}  pagina=${a.gemeten}  module=${a.verwacht}`);
      fouten.push(`de pagina keurt ${JSON.stringify(a.waarde)} als ${a.gemeten} en de module als ${a.verwacht}`);
    }
  }

  return afsluiten({ fouten, ontbrekendeWaarden, nietGemeten, artefact, houd });
}

/** Een poort waar niets luistert. Even geopend en meteen weer gesloten. */
export async function dodePoort() {
  const server = createServer(() => {});
  const poort = await luister(server);
  await new Promise((k) => server.close(k));
  return poort;
}

function afsluiten({ fouten, ontbrekendeWaarden, nietGemeten, artefact, houd, geenBrowser = false }) {
  console.log('');
  console.log('='.repeat(92));
  nietGemeten.forEach((n) => console.log(`NIET GEMETEN  ${n}`));
  fouten.forEach((f) => console.log(`FAIL  ${f}`));
  ontbrekendeWaarden.forEach((w) => console.log(`WAARDE ONTBREEKT  ${w}`));
  if (houd) console.log(`het artefact blijft staan in ${artefact}`);
  else rmSync(artefact, { recursive: true, force: true });

  if (fouten.length) {
    console.log('');
    console.log('EINDOORDEEL API-POORT = FAIL — de mechaniek is niet in orde');
    return 1;
  }
  if (geenBrowser || nietGemeten.length) {
    console.log('');
    console.log('EINDOORDEEL API-POORT = NIET GEMETEN — zie de reden hierboven. Dit is geen PASS.');
    return 3;
  }
  if (ontbrekendeWaarden.length) {
    console.log('');
    console.log('EINDOORDEEL API-POORT = MECHANIEK PASS, WAARDE ONTBREEKT');
    console.log('De pagina, de keuring, de grendel en deze poort zijn in orde. Wat ontbreekt is de');
    console.log('WAARDE voor de productiehost, en die is een hostingbesluit: óf een reverse proxy');
    console.log(`zodat ${API_PAD} op dezelfde origin uitkomt ("${ZELFDE_ORIGIN}"), óf de origin van de`);
    console.log('API-dienst. Zie V9 in docs/RELEASE-VOORWAARDEN.md. Tot die keuze is gemaakt krijgt');
    console.log('een bezoeker op die host een technische melding en geen uitspraak over zijn adres.');
    return 2;
  }
  console.log('');
  console.log('EINDOORDEEL API-POORT = PASS');
  return 0;
}

/* ---------------- ingang ---------------- */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  try {
    process.exit(await poort({
      alleenBron: argv.includes('--alleen-bron'),
      houd: argv.includes('--houd'),
    }));
  } catch (e) {
    console.error(`API-POORT AFGEBROKEN: ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(1);
  }
}

export { poort };
