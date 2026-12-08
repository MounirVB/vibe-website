/* ============================================================================
   HET HARNAS VAN EEN BROWSERREIS — de opstelling, één keer uitgeschreven
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT, en het is geen vijfde exemplaar. Gemeten op 6 december
   2026 met een zoektocht op `dev-server.mjs` en `DevToolsActivePort`: VIER
   scripts in deze boom dragen dezelfde opstelling inline —
   `browsertest/dashboardreis.mjs`, `browsertest/bronuitvalreis.mjs`,
   `browsertest-aanvraagreis.mjs` en `browsertest-paginareis.mjs`. Elk start de
   ontwikkelserver op poort 0, leest de poort uit zijn uitvoer, start een Chrome
   met een wegwerpprofiel en leest de debugpoort uit `DevToolsActivePort`.

   DE OPSTELLING STAAT HIER DUS NIET VOOR DE EERSTE KEER, maar wel voor de
   eerste keer als MODULE. Een nieuwe reis die haar nog eens zou uitschrijven,
   maakt de vijfde kopie en daarmee de vijfde plek waar een ontbrekende
   `rmSync` een profielmap in /tmp laat staan.

   DE VIER BESTAANDE SCRIPTS ZIJN NIET OMGEBOUWD, en dat is een keuze met een
   grond. Zij zijn groen, en hun eigen toetsen meten het OORDEEL van een reis en
   niet deze opstelling — een ombouw zou dus een ongemeten wijziging zijn in
   vier werkende metingen. Dat is een aparte stap en niet wat dit gat vraagt.

   ──────────────────────────── WAT DEZE MODULE NIET DOET ────────────────────
   Zij start geen browser op een vast pad en zij DOODT NOOIT OP PATROON. Elke
   `stop()` hieronder beëindigt uitsluitend de PID die zij zelf heeft gestart.
   Er draaien op deze machine meerdere werkbomen; `pkill -f node` zou de
   sessie van iemand anders meenemen.

   En zij schrijft NIETS in de werkboom: de rapportopslag van de server is een
   wegwerpmap in de tijdelijke map van het systeem, want de ontwikkelserver
   schrijft daar zijn beheersleutel in en een `git add -A` heeft die eerder al
   meegenomen.
   ========================================================================== */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..');

export const wacht = (ms) => new Promise((r) => { setTimeout(r, ms); });

/**
 * Start `scripts/dev-server.mjs` op een vrije poort met een wegwerpopslag.
 *
 * @param {object} [opties]
 * @param {string} [opties.sleutel]  beheersleutel; weglaten laat de server er zelf een maken
 * @param {object} [opties.omgeving] extra omgevingsvariabelen
 */
export function startServer({ sleutel = null, omgeving = {} } = {}) {
  const opslag = mkdtempSync(join(tmpdir(), 'vibe-reis-opslag-'));
  const kind = spawn('node', [join(WORTEL, 'scripts', 'dev-server.mjs'), '--poort', '0'], {
    cwd: WORTEL,
    env: {
      ...process.env,
      RAPPORT_OPSLAG: opslag,
      ...(sleutel ? { RAPPORT_BEHEER_SLEUTEL: sleutel } : {}),
      MAIL_MODUS: 'test',
      CRM_MODUS: 'test',
      /* De tempogrens staat lokaal ruim: een reis doet meer aanvragen van één
         adres dan een bezoeker, en een 429 zou als een defect lezen. */
      RAPPORT_MAX_PER_IP: '200',
      RAPPORT_MAX_PER_EMAIL: '200',
      ...omgeving,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let tekst = '';
  kind.stdout.on('data', (d) => { tekst += d.toString(); });
  kind.stderr.on('data', (d) => { tekst += d.toString(); });
  return {
    kind,
    opslag,
    uitvoer: () => tekst,
    /* GEEN STOPWATCH ALS EIS. 30 s is ruim tien keer de gemeten starttijd van
       deze server; een krappe grens maakt van de drukte op de machine een
       uitslag. */
    async poort(limiet = 30000) {
      const tot = Date.now() + limiet;
      while (Date.now() < tot) {
        const m = /127\.0\.0\.1:(\d+)/.exec(tekst);
        if (m) return Number(m[1]);
        if (kind.exitCode !== null) {
          throw new Error(`de server stopte met ${kind.exitCode}: ${tekst.slice(-300)}`);
        }
        await wacht(200);
      }
      throw new Error(`de server startte niet binnen ${limiet} ms: ${tekst.slice(-300)}`);
    },
    stop() {
      try { kind.kill('SIGTERM'); } catch { /* al weg */ }
      try { rmSync(opslag, { recursive: true, force: true }); } catch { /* laat staan */ }
    },
  };
}

/**
 * Start een Chrome/Chromium via CDP met een VERS profiel op een vrije poort.
 *
 * `--remote-debugging-port=0` laat de kernel de poort kiezen; een vaste poort
 * botst met een andere sessie op dezelfde machine.
 */
export async function startBrowser(browser) {
  const werkmap = mkdtempSync(join(tmpdir(), 'vibe-reis-chrome-'));
  const profielmap = join(werkmap, 'profiel');
  const kind = spawn(browser, [
    '--headless', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
    '--disable-component-update', '--remote-debugging-port=0',
    `--user-data-dir=${profielmap}`, 'about:blank',
  ], { stdio: 'ignore' });

  const padBestand = join(profielmap, 'DevToolsActivePort');
  const tot = Date.now() + 20000;
  let url = null;
  while (Date.now() < tot && !url) {
    if (existsSync(padBestand)) {
      const [p, route] = readFileSync(padBestand, 'utf8').trim().split('\n');
      if (p && route) url = `ws://127.0.0.1:${p}${route}`;
    }
    if (!url) await wacht(80);
  }
  if (!url) {
    try { kind.kill('SIGTERM'); } catch { /* al weg */ }
    try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
    throw new Error('de browser opende geen debugpoort');
  }

  const ws = new WebSocket(url);
  await new Promise((ok, mis) => {
    ws.addEventListener('open', ok, { once: true });
    ws.addEventListener('error', () => mis(new Error('geen verbinding met de browser')), { once: true });
  });

  let nr = 0;
  const open = new Map();
  ws.addEventListener('message', (e) => {
    let b; try { b = JSON.parse(e.data); } catch { return; }
    if (b.id && open.has(b.id)) {
      const { ok, mis } = open.get(b.id);
      open.delete(b.id);
      if (b.error) mis(new Error(b.error.message)); else ok(b.result);
    }
  });
  const stuur = (methode, params = {}, sessionId) => new Promise((ok, mis) => {
    const id = ++nr;
    const klok = setTimeout(() => {
      open.delete(id);
      mis(new Error(`${methode} gaf geen antwoord`));
    }, 30000);
    open.set(id, {
      ok: (v) => { clearTimeout(klok); ok(v); },
      mis: (e) => { clearTimeout(klok); mis(e); },
    });
    ws.send(JSON.stringify({ id, method: methode, params, ...(sessionId ? { sessionId } : {}) }));
  });

  return {
    stuur,
    stop() {
      try { ws.close(); } catch { /* al dicht */ }
      try { kind.kill('SIGTERM'); } catch { /* al weg */ }
      try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
    },
  };
}

/**
 * Doet één aanvraag over HTTP en wacht tot zij niet meer IN_BEHANDELING is.
 *
 * NIET VIA DE BROWSER, en met dezelfde grond die `dashboardreis.mjs` daarvoor
 * opschrijft: wat een reis MEET hoort niet door het invulwerk van een formulier
 * te worden bepaald. Het formulier zelf heeft zijn eigen reis
 * (`browsertest-aanvraagreis.mjs`); deze weg levert het DOCUMENT.
 *
 * @returns {Promise<{rapport_id: string, status: string, stand: object}>}
 */
export async function echteAanvraag({ basis, aanvraag, limiet = 180000 }) {
  const r = await fetch(`${basis}/api/public/site/rapport`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(aanvraag),
  });
  const j = await r.json();
  if (!j?.rapport_id) {
    throw new Error(`de aanvraag gaf geen rapport_id (HTTP ${r.status}): ${JSON.stringify(j).slice(0, 200)}`);
  }
  const tot = Date.now() + limiet;
  for (;;) {
    const s = await (await fetch(`${basis}/api/public/site/rapport/${j.rapport_id}`)).json();
    if (s.status && s.status !== 'IN_BEHANDELING') {
      return { rapport_id: j.rapport_id, status: s.status, stand: s };
    }
    if (Date.now() > tot) throw new Error(`de rapportage werd niet afgerond binnen ${limiet} ms`);
    await wacht(500);
  }
}
