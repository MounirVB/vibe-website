/* ============================================================================
   FIREFOX VIA WEBDRIVER BIDI — EEN ECHTE TWEEDE MOTOR, ZONDER AFHANKELIJKHEDEN
   ----------------------------------------------------------------------------
   §13 vraagt: kan er een GEÏSOLEERDE Firefox-testomgeving worden ingericht met
   bestaande toegestane tooling, en als dat aantoonbaar onmogelijk is, wat is
   dan de EXACTE technische beperking.

   DE BEPERKING IS GEMETEN EN ZIJ IS NIET FATAAL. Firefox 161.0.1, headless,
   met `--remote-debugging-port`:

     WebDriver BiDi listening on ws://127.0.0.1:64576
     /json/version  → HTTP 404
     /json/list     → HTTP 404

   De twee CDP-ingangen waarop `scripts/seo/lib/echte-browser.mjs` staat,
   bestaan in Firefox dus niet: `wachtOpPaginadoel()` vraagt `/json/list` en
   krijgt 404. Firefox spreekt op die poort uitsluitend WebDriver BiDi, en dat
   is een ANDER protocol — JSON-RPC-achtig over één WebSocket, met
   `session.new`, `browsingContext.navigate` en `network.*`-gebeurtenissen in
   plaats van `Page.navigate` en `Network.*`.

   WAT ER DAN NODIG IS, is geen bibliotheek. Node heeft een ingebouwde
   `WebSocket` en Firefox heeft een remote agent; dat is dezelfde opzet die
   deze repository voor Chrome al gebruikt. Geen puppeteer, geen playwright,
   geen geckodriver — geckodriver is er voor het KLASSIEKE WebDriver-protocol
   en is voor BiDi niet nodig.

   GEMETEN OP 5 DECEMBER 2026, met deze module tegen https://example.org/:

     session.new OK — browserName firefox, browserVersion 161.0.1
     navigator.userAgent = Mozilla/5.0 (Macintosh; …; rv:161.0) Gecko/20100101
                           Firefox/161.0
     network.responseCompleted: 200 https://example.org/
     schermafdruk 94.530 bytes

   ════════════════════ WAT DE ISOLATIE HIER IS ═════════════════════════════
   Drie dingen, en samen maken zij dat deze proef nooit een draaiende Firefox
   van de gebruiker raakt:

     --profile <wegwerpmap>   een VERSE profielmap per aanroep, daarna weg
     --no-remote              nooit aanhaken bij een al lopend exemplaar
     --remote-debugging-port 0  de kernel kiest de poort; geen vaste poort die
                              met een andere sessie kan botsen

   Het pad naar het uitvoerbare bestand komt uit `motoren.mjs` en mag met
   `FIREFOX_PAD` buiten `/Applications` liggen. Er wordt niets geïnstalleerd,
   niets aan `PATH` toegevoegd en geen proces op patroon beëindigd — alleen de
   PID die deze module zelf heeft gestart.

   ════════════════════ EN DE REGEL DIE HIER NIET MAG WIJKEN ════════════════
   Een Firefox-USER-AGENT is geen Firefox-meting. Deze module haalt daarom de
   motornaam uit `capabilities.browserName` van `session.new` — een waarde die
   de browser zelf zet en die een proef niet kan verzinnen — en laat
   `motoren.mjs` het oordeel geven. Komt die naam er niet, dan draagt de
   uitkomst GEEN motornaam en is zij voor §13 niets waard.
   ========================================================================== */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { isEchteGeckometing, motorUitZelfverklaring, PROTOCOL } from './motoren.mjs';

/* GEEN `unref()` OP DEZE KLOK, en dat is geen slordigheid.
   Gemeten op 5 december 2026: met `t.unref()` dronk de gebeurtenislus leeg
   terwijl de startlus nog op de BiDi-regel van Firefox wachtte, en Node sloot
   af met "Detected unsettled top-level await" — de meting gaf GEEN uitslag en
   ook geen fout. Een wachtklok die de lus niet vasthoudt, maakt van een trage
   browser een stille afbreking. */
const wacht = (ms) => new Promise((r) => { setTimeout(r, ms); });

/**
 * De BiDi-basis uit de startuitvoer van Firefox.
 *
 * DE REGEL STAAT OP stderr EN NERGENS ANDERS, net als bij Chrome. Met
 * `--remote-debugging-port 0` kiest de kernel de poort, dus die is alleen uit
 * deze regel te kennen:
 *
 *     WebDriver BiDi listening on ws://127.0.0.1:64576
 *
 * EN DE WEBSOCKET HANGT OP `/session`, niet op de wortel. Gemeten val: een
 * verbinding naar `ws://127.0.0.1:64576` zonder pad wordt door Firefox
 * geweigerd ("The handshake request has incorrect Upgrade header"), en dat
 * leest in een harnas als "Firefox doet geen BiDi". Het pad is het verschil.
 */
export function leesBidiBasis(uitvoer) {
  const m = String(uitvoer || '').match(/WebDriver BiDi listening on (ws:\/\/[^\s]+)/i);
  if (!m) return null;
  return m[1].replace(/\/+$/, '');
}

/** De URL van de sessie-ingang. Eén plek, zodat het pad niet op twee manieren wordt geschreven. */
export const sessieUrl = (basis) => `${String(basis).replace(/\/+$/, '')}/session`;

/**
 * Een BiDi-cliënt over een open WebSocket.
 *
 * BiDi antwoordt met `type: 'success' | 'error'` en niet met een `error`-veld
 * zoals CDP. Een fout die als succes leest, is hier de val: `b.error` is bij
 * BiDi altijd undefined, dus een controle op `b.error` laat elke fout door.
 */
export function bidiClient(ws) {
  let nr = 0;
  const open = new Map();
  const gebeurtenissen = [];
  ws.addEventListener('message', (ev) => {
    let b;
    try { b = JSON.parse(ev.data); } catch { return; }
    if (b.id !== undefined && open.has(b.id)) {
      const { ok, mis } = open.get(b.id);
      open.delete(b.id);
      if (b.type === 'error') mis(new Error(`${b.error || 'fout'}: ${b.message || ''}`.trim()));
      else ok(b.result);
      return;
    }
    if (b.method) gebeurtenissen.push(b);
  });
  const stuur = (method, params = {}, limiet = 30000) => new Promise((ok, mis) => {
    const id = ++nr;
    const klok = setTimeout(() => {
      if (open.has(id)) { open.delete(id); mis(new Error(`${method} gaf geen antwoord binnen ${limiet} ms`)); }
    }, limiet);
    open.set(id, {
      ok: (v) => { clearTimeout(klok); ok(v); },
      mis: (e) => { clearTimeout(klok); mis(e); },
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
  return { stuur, gebeurtenissen };
}

/**
 * De omleidingsketen uit de BiDi-netwerkgebeurtenissen.
 *
 * DEZELFDE VORM ALS DE CDP-KANT, met opzet: `{van, status, naar, server}` per
 * hop en één `document`. Twee motoren die hetzelfde meten moeten hetzelfde
 * TERUGGEVEN, anders is de vergelijking tussen de twee een vertaalslag en
 * geen meting.
 *
 * BiDi heeft geen `redirectResponse` zoals CDP. Een omleiding is hier een
 * `network.responseCompleted` met een 3xx-status en `response.headers` met een
 * `location`; het volgende verzoek draagt dezelfde `request.request`-id niet,
 * dus de keten wordt op VOLGORDE gelegd en niet op id. Dat is precies genoeg
 * voor de vraag die §13 stelt: wat krijgt een bezoeker onderweg.
 */
export function ketenUitGebeurtenissen(gebeurtenissen, { hostpatroon = null } = {}) {
  const hoort = (u) => !hostpatroon || hostpatroon.test(String(u || ''));
  const kop = (lijst, naam) => {
    for (const h of lijst || []) {
      if (String(h.name || '').toLowerCase() === naam) {
        return h.value?.value ?? h.value ?? null;
      }
    }
    return null;
  };
  const antwoorden = gebeurtenissen
    .filter((g) => g.method === 'network.responseCompleted')
    .map((g) => g.params)
    .filter((p) => p?.response?.url && hoort(p.response.url));

  const hops = [];
  let document = null;
  for (const [i, p] of antwoorden.entries()) {
    const status = Number(p.response.status);
    const server = kop(p.response.headers, 'server');
    if (status >= 300 && status < 400) {
      const naarKop = kop(p.response.headers, 'location');
      hops.push({
        van: p.response.url,
        status,
        naar: naarKop || antwoorden[i + 1]?.response?.url || null,
        server,
      });
    } else if (p.navigation) {
      /* ALLEEN EEN ANTWOORD MET EEN NAVIGATIE-ID IS HET DOCUMENT. Zonder deze
         voorwaarde wordt elk subresource — een stylesheet, een script — het
         'document', en dan leest de status van het laatste plaatje als de
         status van de pagina. */
      document = { url: p.response.url, status, server };
    }
  }
  return { hops, document, antwoorden: antwoorden.length };
}

/**
 * Navigeert met een ECHTE Firefox naar elke url en geeft de keten terug.
 *
 * @param {string[]} urls
 * @param {{browser: string, tijdslimiet?: number, perPagina?: number,
 *          hostpatroon?: RegExp, profiel?: object}} opties
 *   `browser` is het pad uit `motoren.mjs`; `profiel` is een viewportprofiel
 *   zoals `MOBIEL` in `scripts/seo/lib/echte-browser.mjs`.
 * @returns {Promise<{motor: object, uitkomsten: Array}>}
 */
export async function meetMetFirefox(urls, {
  browser,
  tijdslimiet = 30000,
  perPagina = 8000,
  hostpatroon = null,
  profiel = null,
} = {}) {
  if (!browser) throw new Error('geen Firefox-pad meegegeven; zie motoren.mjs → vindMotor("gecko")');
  const werkmap = mkdtempSync(join(tmpdir(), 'vibe-gecko-'));
  const kind = spawn(browser, [
    '--headless',
    /* NOOIT AANHAKEN BIJ EEN LOPEND EXEMPLAAR. Zonder `--no-remote` geeft
       Firefox het verzoek door aan een al draaiende instantie van dezelfde
       gebruiker, en dan meet deze proef het profiel van die gebruiker — met
       zijn extensies, zijn cookies en zijn geschiedenis. */
    '--no-remote',
    '--profile', join(werkmap, 'profiel'),
    '--remote-debugging-port', '0',
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let uitvoer = '';
  kind.stdout.on('data', (d) => { uitvoer += d.toString(); });
  kind.stderr.on('data', (d) => { uitvoer += d.toString(); });

  const uitkomsten = [];
  let ws = null;
  let motor = { motor: null, engine: null, bron: 'GEEN', tegenspraak: false, waarom: 'nog niet vastgesteld' };
  let versie = null;
  /* DE RUWE ZELFVERKLARING WORDT BEWAARD, niet alleen het oordeel erover.
     Het veld `is_echte_geckometing` hieronder wordt uit DEZE waarde berekend
     en niet uit `motor.motor`; anders zou het oordeel zijn eigen uitkomst
     lezen en altijd kloppen. Dat is de vorm die in deze repository twaalf keer
     een poort niets heeft laten meten. */
  let browserNameRuw = null;
  try {
    const basis = await (async () => {
      const tot = Date.now() + tijdslimiet;
      while (Date.now() < tot) {
        const b = leesBidiBasis(uitvoer);
        if (b) return b;
        if (kind.exitCode !== null) {
          throw new Error(`Firefox stopte met ${kind.exitCode}: ${uitvoer.slice(-300)}`);
        }
        await wacht(200);
      }
      throw new Error(`geen 'WebDriver BiDi listening on' binnen ${tijdslimiet} ms: ${uitvoer.slice(-300)}`);
    })();

    ws = new WebSocket(sessieUrl(basis));
    await new Promise((ok, mis) => {
      const klok = setTimeout(() => mis(new Error('de BiDi-websocket kwam niet open')), tijdslimiet);
      ws.addEventListener('open', () => { clearTimeout(klok); ok(); }, { once: true });
      ws.addEventListener('error', () => { clearTimeout(klok); mis(new Error('de BiDi-websocket gaf een fout')); }, { once: true });
    });

    const { stuur, gebeurtenissen } = bidiClient(ws);

    /* DE ZELFVERKLARING, en zij komt vóór de eerste navigatie. Blijkt dit geen
       Gecko, dan is er niets te meten voor §13 en hoort dat in de uitkomst te
       staan en niet in een aanname. */
    const sessie = await stuur('session.new', { capabilities: {} });
    const caps = sessie?.capabilities || {};
    versie = caps.browserVersion || null;
    browserNameRuw = caps.browserName ?? null;
    motor = motorUitZelfverklaring({ browserName: browserNameRuw, userAgent: caps.userAgent });

    const boom = await stuur('browsingContext.getTree', {});
    const ctx = boom?.contexts?.[0]?.context;
    if (!ctx) throw new Error('browsingContext.getTree gaf geen context');

    if (profiel) {
      /* BiDi zet de viewport op de CONTEXT en niet via een emulatiedomein.
         `devicePixelRatio` hoort erbij: zonder die waarde meet een mobiele
         reis een smal scherm zonder de pixeldichtheid die erbij hoort. */
      await stuur('browsingContext.setViewport', {
        context: ctx,
        viewport: { width: profiel.breedte, height: profiel.hoogte },
        ...(profiel.pixelratio ? { devicePixelRatio: profiel.pixelratio } : {}),
      }).catch(() => { /* een oudere Firefox kent setViewport niet; de meting gaat door */ });
    }

    await stuur('session.subscribe', { events: ['network.responseCompleted'] });

    for (const url of urls) {
      gebeurtenissen.length = 0;
      let fout = null;
      try {
        await stuur('browsingContext.navigate', { context: ctx, url, wait: 'complete' }, Math.max(tijdslimiet, perPagina));
      } catch (e) {
        fout = e.message;
      }
      const { hops, document, antwoorden } = ketenUitGebeurtenissen(gebeurtenissen, { hostpatroon });
      uitkomsten.push({ url, hops, document, antwoorden, fout });
    }
  } catch (e) {
    uitkomsten.push({ url: null, hops: [], document: null, antwoorden: 0, fout: e.message });
  } finally {
    try { ws?.close(); } catch { /* de browser gaat hieronder toch om */ }
    /* ALLEEN DE PID DIE DEZE MODULE ZELF HEEFT GESTART. Nooit een patroon:
       er draaien op deze machine tientallen werkbomen en meerdere sessies. */
    try { kind.kill('SIGTERM'); } catch { /* al weg */ }
    await wacht(400);
    try { if (kind.exitCode === null) kind.kill('SIGKILL'); } catch { /* al weg */ }
    try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
  }

  return {
    motor: {
      ...motor,
      versie,
      protocol: PROTOCOL.BIDI,
      /* WAT DE BROWSER LITERAL ZEI, zodat een lezer het oordeel kan narekenen
         zonder deze module te openen. */
      browser_naam_uit_protocol: browserNameRuw,
      /* HET OORDEEL VAN §13 IN ÉÉN VELD, berekend uit de RUWE zelfverklaring.
         `false` betekent: deze uitkomst mag NIET als Firefox-meting worden
         opgevoerd. */
      is_echte_geckometing: isEchteGeckometing({ browserName: browserNameRuw }),
    },
    uitkomsten,
  };
}
