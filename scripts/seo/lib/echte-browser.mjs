/* ============================================================================
   ECHTE BROWSER — de redirectketen meten zoals een bezoeker hem krijgt
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT.
   `qa-host.mjs` meette de apex met `fetch` en een meegegeven User-Agent. Die
   meting leverde maandenlang dit beeld:

       apex + 'Chrome 131 (echt)'  → 403
       apex + 'Firefox 124'        → 400
       apex + 'curl/8'             → 301
       apex + 'Googlebot'          → 301

   en daaruit trok de poort de conclusie "legitiem verkeer wordt geweigerd",
   met EINDOORDEEL FAIL en een blokkerende releasevoorwaarde (V8).

   OP 3 DECEMBER 2026 IS DIE CONCLUSIE GEMETEN EN WEERLEGD. Een ECHTE Chrome,
   via het debugprotocol op dezelfde machine, kreeg:

       omleiding  301  https://vibeenergy.nl/  →  https://www.vibeenergy.nl/   (server=nginx)
       document   200  https://www.vibeenergy.nl/                              (server=railway-hikari)

   De apex werkt dus voor een echte bezoeker. Wat de 403 veroorzaakt is een
   botfilter bij de hoster (nginx op server027.mijndomeinhosting.nl) dat
   afgaat op een VOLLEDIGE browser-User-Agent die binnenkomt zonder bijbehorend
   TLS- en HTTP/2-profiel. Dat is precies waar zo'n filter voor is. Niet de
   site was stuk, de meting was stuk.

   WAT EEN UA-MEETING WEL EN NIET KAN ZEGGEN:
     WEL  — hoe het botfilter van de hoster op een User-Agent reageert.
     NIET — wat een bezoeker in een echte browser krijgt.

   Alleen een echte browser kan die tweede vraag beantwoorden, en daarom staat
   hij hier. Geen puppeteer en geen playwright: Node heeft een ingebouwde
   WebSocket en Chrome heeft een debugprotocol.

   DE VAL DIE HIER AL EEN KEER IN GELOPEN IS: `/json/version` geeft de
   WebSocket van de BROWSER terug, en op dat doel doet `Page.navigate` niets —
   de eerste versie van deze proef zag daardoor nul documentantwoorden en
   las dat als "de apex antwoordt niet". Er moet een PAGE-doel uit
   `/json/list` komen. Zie `wachtOpPaginadoel()`.

   ══════════════════ EN WAAROM HIER NU TWEE MOTOREN STAAN ══════════════════
   §13 vraagt naar een GEÏSOLEERDE Firefox-testomgeving. Dit bestand sprak tot
   5 december 2026 uitsluitend CDP, en dat is geen keuze maar een GRENS:
   gemeten met Firefox 161.0.1, headless, met `--remote-debugging-port`, geeft
   `/json/list` HTTP 404 en `/json/version` HTTP 404. `wachtOpPaginadoel()`
   hieronder kan in Firefox dus nooit een doel vinden. Firefox spreekt op die
   poort alleen WebDriver BiDi.

   `meetMetMotor()` onderaan is de ene ingang die daarop kiest:

     chromium → `meetMetEchteBrowser()` hieronder, via CDP
     gecko    → `scripts/browsertest/firefox-bidi.mjs`, via WebDriver BiDi

   Beide geven dezelfde vorm terug — `{url, hops, document, fout}` per URL —
   zodat een vergelijking tussen de twee motoren een METING is en geen
   vertaalslag. En de motornaam komt in beide gevallen uit het PROTOCOL van de
   browser zelf en nooit uit een User-Agent; dat is de regel waar dit hele
   onderzoek op is vastgelopen, en zij staat als code in
   `scripts/browsertest/motoren.mjs`.
   ========================================================================== */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { motorUitZelfverklaring, PROTOCOL } from '../../browsertest/motoren.mjs';

const wacht = (ms) => new Promise((r) => setTimeout(r, ms));

/** @returns {Promise<{webSocketDebuggerUrl: string}>} een PAGE-doel, nooit het browserdoel */
async function wachtOpPaginadoel(poort, tijdslimiet) {
  const tot = Date.now() + tijdslimiet;
  let laatsteFout = null;
  while (Date.now() < tot) {
    try {
      const lijst = await (await fetch(`http://127.0.0.1:${poort}/json/list`)).json();
      const pagina = lijst.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (pagina) return pagina;
      laatsteFout = `wel ${lijst.length} doel(en), geen page-doel`;
    } catch (e) {
      laatsteFout = e.message;
    }
    await wacht(200);
  }
  throw new Error(`geen paginadoel binnen ${tijdslimiet} ms (${laatsteFout})`);
}

/**
 * Navigeert met een ECHTE browser naar elke url en geeft de keten terug.
 *
 * @param {string[]} urls
 * @param {{browser: string, tijdslimiet?: number, perPagina?: number, hostpatroon?: RegExp}} opties
 * @returns {Promise<Array<{url: string, hops: Array, document: object|null, fout: string|null}>>}
 *   hops     — elke omleiding onderweg: {van, status, naar, server}
 *   document — het eindantwoord: {url, status, server}; null als er niets kwam
 */
/* EEN MOBIEL PROFIEL, als CDP-emulatie.
   Niet een meegegeven User-Agent: dat is precies de meetfout die in dit
   onderzoek drie keer tot een verkeerde conclusie heeft geleid — een
   volledige browser-UA zonder bijbehorende TLS-vingerafdruk krijgt een ander
   antwoord dan een echte browser. `Emulation.setDeviceMetricsOverride` en
   `Emulation.setUserAgentOverride` samen zetten de VIEWPORT, de pixelratio,
   het aanraakscherm én de UA, en de verbinding blijft die van echte Chrome.

   De waarden zijn die van een iPhone 14 zoals Chrome DevTools hem definieert.
   Zij staan hier als gegeven en niet als naam, want een naam in een
   apparatenlijst kan per Chrome-versie verschuiven en dan meet een tweede ronde
   iets anders dan de eerste. */
export const MOBIEL = Object.freeze({
  naam: 'iPhone 14 (CDP-emulatie)',
  breedte: 390,
  hoogte: 844,
  pixelratio: 3,
  mobiel: true,
  ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 '
    + '(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});

/**
 * De CDP-meting, met de zelfverklaring van de browser erbij.
 *
 * GEEFT `{motor, uitkomsten}` TERUG en niet alleen de lijst. `motor` komt uit
 * `Browser.getVersion` — de naam die Chrome zelf zet. Dat veld is nodig om een
 * tweede motor ERNAAST te kunnen leggen: zonder zelfverklaring is "deze
 * meting is van Chrome" een aanname van de aanroeper, en dan kan een proef met
 * een Firefox-UA zich voor een Firefox-meting uitgeven. Zie `motoren.mjs`.
 */
export async function meetMetChromium(urls, {
  browser,
  tijdslimiet = 15000,
  perPagina = 8000,
  hostpatroon = null,
  profiel = null,
} = {}) {
  if (!browser) throw new Error('geen browser meegegeven');
  const werkmap = mkdtempSync(join(tmpdir(), 'vibe-hostproef-'));
  const kind = spawn(browser, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions',
    '--disable-component-update', '--disable-sync',
    '--remote-debugging-port=0', `--user-data-dir=${join(werkmap, 'profiel')}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  /* Chrome schrijft de gekozen poort naar stderr; met `--remote-debugging-port=0`
     is dat de enige plek waar hij staat. */
  let stderr = '';
  const poort = await new Promise((klaar, mis) => {
    const klok = setTimeout(() => mis(new Error(`geen debugpoort binnen ${tijdslimiet} ms`)), tijdslimiet);
    kind.stderr.on('data', (b) => {
      stderr += b.toString();
      const m = stderr.match(/ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) { clearTimeout(klok); klaar(Number(m[1])); }
    });
    kind.on('exit', (code) => { clearTimeout(klok); mis(new Error(`browser stopte met ${code}`)); });
  });

  const uitkomsten = [];
  let ws = null;
  /* `null` is hier NIET GEMETEN: de browser is niet naar zijn naam gevraagd of
     gaf er geen. Dat is iets anders dan een lege naam. */
  let zelfverklaring = null;
  try {
    const doel = await wachtOpPaginadoel(poort, tijdslimiet);
    ws = new WebSocket(doel.webSocketDebuggerUrl);
    await new Promise((klaar, mis) => {
      const klok = setTimeout(() => mis(new Error('websocket kwam niet open')), tijdslimiet);
      ws.addEventListener('open', () => { clearTimeout(klok); klaar(); });
      ws.addEventListener('error', () => { clearTimeout(klok); mis(new Error('websocket gaf een fout')); });
    });

    let volgnummer = 0;
    const open = new Map();
    let hops = [];
    let documenten = [];

    const serverKop = (kopregels) => kopregels?.server || kopregels?.Server || null;

    ws.addEventListener('message', (ev) => {
      const b = JSON.parse(ev.data);
      if (b.id && open.has(b.id)) { open.get(b.id)(b); open.delete(b.id); return; }
      const hoort = (u) => !hostpatroon || hostpatroon.test(u || '');

      /* Een 301 komt NIET langs als `responseReceived` — dat ziet alleen het
         eindantwoord. Een omleiding staat in het volgende verzoek, als
         `redirectResponse`. Zonder deze tak is niet te zien of de apex heeft
         omgeleid of dat de browser meteen op de eindbestemming uitkwam. */
      if (b.method === 'Network.requestWillBeSent' && b.params?.redirectResponse
          && hoort(b.params.redirectResponse.url)) {
        hops.push({
          van: b.params.redirectResponse.url,
          status: b.params.redirectResponse.status,
          naar: b.params.request.url,
          server: serverKop(b.params.redirectResponse.headers),
        });
      }
      if (b.method === 'Network.responseReceived' && b.params?.type === 'Document'
          && hoort(b.params.response.url)) {
        documenten.push({
          url: b.params.response.url,
          status: b.params.response.status,
          server: serverKop(b.params.response.headers),
        });
      }
    });

    const stuur = (methode, params = {}) => new Promise((klaar, mis) => {
      const id = ++volgnummer;
      const klok = setTimeout(() => { open.delete(id); mis(new Error(`${methode} gaf geen antwoord`)); }, tijdslimiet);
      open.set(id, (b) => { clearTimeout(klok); b.error ? mis(new Error(b.error.message)) : klaar(b.result); });
      ws.send(JSON.stringify({ id, method: methode, params }));
    });

    await stuur('Network.enable');
    await stuur('Page.enable');

    /* DE ZELFVERKLARING, en zij komt VÓÓR de UA-overschrijving hieronder. Dat
       is geen smaak: `Emulation.setUserAgentOverride` verandert wat de PAGINA
       in `navigator.userAgent` ziet, en een proef die daarna naar de motornaam
       vraagt, zou zijn eigen overschrijving terugkrijgen. `Browser.getVersion`
       geeft `product` uit de browser zelf en is niet te overschrijven. */
    try {
      const v = await stuur('Browser.getVersion');
      zelfverklaring = { product: v?.product ?? null, userAgent: v?.userAgent ?? null };
    } catch (e) {
      zelfverklaring = { product: null, userAgent: null, waarom: e.message };
    }

    /* Het profiel VOOR de eerste navigatie, anders meet de eerste pagina nog
       het bureaubladprofiel en lopen de pagina's binnen één run uiteen. */
    if (profiel) {
      await stuur('Emulation.setDeviceMetricsOverride', {
        width: profiel.breedte,
        height: profiel.hoogte,
        deviceScaleFactor: profiel.pixelratio,
        mobile: profiel.mobiel === true,
      });
      await stuur('Emulation.setUserAgentOverride', { userAgent: profiel.ua });
      if (profiel.mobiel) {
        await stuur('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      }
    }

    for (const url of urls) {
      hops = [];
      documenten = [];
      let fout = null;
      try {
        await stuur('Page.navigate', { url });
        await wacht(perPagina);
      } catch (e) {
        fout = e.message;
      }
      uitkomsten.push({
        url,
        hops,
        document: documenten.length ? documenten[documenten.length - 1] : null,
        fout,
      });
    }
  } finally {
    try { ws?.close(); } catch { /* de browser gaat hieronder toch om */ }
    try { kind.kill('SIGTERM'); } catch { /* al weg */ }
    await wacht(250);
    try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
  const z = motorUitZelfverklaring(zelfverklaring || {});
  return {
    motor: {
      ...z,
      protocol: PROTOCOL.CDP,
      versie: (String(zelfverklaring?.product ?? '').split('/')[1] || null),
      /* WAT DE BROWSER LITERAL ZEI. Het oordeel hierboven is hieruit berekend
         en niet omgekeerd. */
      product_uit_protocol: zelfverklaring?.product ?? null,
    },
    uitkomsten,
  };
}

/**
 * De oorspronkelijke ingang, ONGEWIJZIGD van contract.
 *
 * Geeft de LIJST terug, zoals `scripts/seo/qa-host.mjs` hem sinds 3 december
 * 2026 gebruikt. Wie de motornaam erbij wil, neemt `meetMetChromium()` of
 * `meetMetMotor()`. Twee ingangen met hetzelfde lichaam zijn hier beter dan
 * één met een veranderde teruggave: een aanroeper die `for (const u of uit)`
 * doet, zou op een object stil nul rondes draaien.
 */
export async function meetMetEchteBrowser(urls, opties = {}) {
  const { uitkomsten } = await meetMetChromium(urls, opties);
  return uitkomsten;
}

/* ============================================================================
   DE ENE INGANG OVER TWEE MOTOREN — §13
   ----------------------------------------------------------------------------
   `motor` is een sleutel uit `scripts/browsertest/motoren.mjs`. Een onbekende
   motor is een FOUT en geen stille terugval naar Chrome: dan zou een proef die
   om Firefox vraagt een Chrome-uitslag krijgen en die als Firefox opschrijven.
   Dat is dezelfde omkering als een User-Agent die voor een motor doorgaat.
   ========================================================================== */
export async function meetMetMotor(urls, { motor = 'chromium', ...opties } = {}) {
  if (motor === 'chromium') return meetMetChromium(urls, opties);
  if (motor === 'gecko') {
    const { meetMetFirefox } = await import(
      join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'browsertest', 'firefox-bidi.mjs')
    );
    return meetMetFirefox(urls, opties);
  }
  throw new Error(
    `'${String(motor)}' is geen bekende motor. Bekend: chromium (CDP), gecko (WebDriver BiDi). `
    + 'Er is met opzet geen terugval: een proef die om gecko vraagt en chromium krijgt, '
    + 'schrijft een Chrome-meting op als Firefox.',
  );
}
