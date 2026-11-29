/* ============================================================================
   REPORT ENGINE — DE BROWSER LAAT DE WERKELIJKE HOOGTES METEN
   ----------------------------------------------------------------------------
   De eerste bladverdeling schatte de hoogte van elke module in millimeters uit
   het aantal tekens. Gemeten uitkomst: 5 opgemaakte bladen werden 8 pagina's.
   Zulke schattingen zijn niet bij te stellen zonder ze opnieuw te laten
   verouderen bij de eerstvolgende stijlwijziging.

   Dus meet de browser het. Chrome start met een debugpoort, krijgt het
   document in VLAKKE vorm — alle secties onder elkaar, zonder paginabreuken —
   en geeft per sectie zijn `getBoundingClientRect().height` terug. Daarna pakt
   `bladenVoor()` met échte getallen.

   Geen puppeteer en geen playwright: Node 24 heeft een ingebouwde WebSocket en
   het DevTools-protocol is gewoon JSON over die socket. Dat scheelt een
   afhankelijkheid van honderden megabytes in een keten die al een browser heeft.
   ========================================================================== */
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, rmSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { vindBrowser } from './pdf.mjs';

const PX_PER_MM = 96 / 25.4;

function wacht(ms) { return new Promise((r) => setTimeout(r, ms)); }

/** Wacht tot Chrome zijn poortbestand heeft geschreven en lees de ws-URL. */
async function wsUrlVan(profiel, tijdslimiet = 15000) {
  const pad = join(profiel, 'DevToolsActivePort');
  const tot = Date.now() + tijdslimiet;
  while (Date.now() < tot) {
    if (existsSync(pad)) {
      const [poort, route] = readFileSync(pad, 'utf8').trim().split('\n');
      if (poort && route) return `ws://127.0.0.1:${poort}${route}`;
    }
    await wacht(60);
  }
  throw new Error('Chrome heeft geen debugpoort geopend binnen de tijdslimiet');
}

/** Minimale CDP-cliënt: stuur een commando, wacht op het antwoord met dat id. */
function maakClient(ws) {
  let volgende = 1;
  const open = new Map();
  ws.addEventListener('message', (e) => {
    let b; try { b = JSON.parse(e.data); } catch { return; }
    if (b.id && open.has(b.id)) {
      const { klaar, mis } = open.get(b.id);
      open.delete(b.id);
      b.error ? mis(new Error(`${b.error.message} (${b.error.code})`)) : klaar(b.result);
    }
  });
  return (methode, params = {}, sessionId) => new Promise((klaar, mis) => {
    const id = volgende++;
    open.set(id, { klaar, mis });
    ws.send(JSON.stringify({ id, method: methode, params, ...(sessionId ? { sessionId } : {}) }));
    setTimeout(() => {
      if (open.has(id)) { open.delete(id); mis(new Error(`${methode} gaf geen antwoord`)); }
    }, 30000);
  });
}

/**
 * Meet de hoogte in millimeter van elk element met `data-sectie`.
 * @param {string} html  een volledig document met de printstijl erin
 * @returns {Promise<Record<string, number>>}  sleutel → hoogte in mm
 */
export async function meetSectiehoogtes(html, { browser = vindBrowser() } = {}) {
  if (!browser) throw new Error('geen browser gevonden om mee te meten');
  const werkmap = mkdtempSync(join(tmpdir(), 'vibe-rapport-meet-'));
  const profiel = join(werkmap, 'profiel');
  const bestand = join(werkmap, 'meet.html');
  writeFileSync(bestand, html);

  const kind = spawn(browser, [
    '--headless', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions',
    '--disable-background-networking', '--disable-component-update',
    '--remote-debugging-port=0', `--user-data-dir=${profiel}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let ws;
  try {
    const url = await wsUrlVan(profiel);
    ws = new WebSocket(url);
    await new Promise((klaar, mis) => {
      ws.addEventListener('open', klaar, { once: true });
      ws.addEventListener('error', () => mis(new Error('kon geen verbinding met Chrome maken')), { once: true });
    });
    const stuur = maakClient(ws);

    const { targetId } = await stuur('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await stuur('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => stuur(m, p, sessionId);

    await s('Page.enable');
    await s('Runtime.enable');
    await s('Page.navigate', { url: `file://${bestand}` });

    /* Wachten tot de lettertypen geladen zijn. Zonder dat meet je de hoogte van
       een terugvalfont en dat scheelt zo maar tien procent per blok. */
    const tot = Date.now() + 20000;
    for (;;) {
      const r = await s('Runtime.evaluate', {
        expression: 'document.readyState === "complete" && document.fonts.status === "loaded"',
        returnByValue: true,
      });
      if (r.result?.value === true) break;
      if (Date.now() > tot) throw new Error('de meetpagina werd niet geladen');
      await wacht(80);
    }

    const r = await s('Runtime.evaluate', {
      expression: `(() => {
        const uit = {};
        for (const el of document.querySelectorAll('[data-sectie]')) {
          uit[el.dataset.sectie] = el.getBoundingClientRect().height;
        }
        return JSON.stringify(uit);
      })()`,
      returnByValue: true,
    });
    const px = JSON.parse(r.result.value);
    return Object.fromEntries(
      Object.entries(px).map(([k, v]) => [k, Number((v / PX_PER_MM).toFixed(2))])
    );
  } finally {
    try { ws?.close(); } catch { /* al dicht */ }
    kind.kill('SIGTERM');
    /* Alleen de eigen tijdelijke map, met een pad dat deze functie zelf heeft
       aangemaakt. Nooit een patroon. */
    try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
}
