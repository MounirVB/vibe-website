/* ============================================================================
   BROWSERMOTOREN — WELKE ENGINE ER ECHT OP DEZE MACHINE STAAT
   ----------------------------------------------------------------------------
   §13 vraagt of er een GEÏSOLEERDE Firefox-testomgeving kan worden ingericht
   met bestaande toegestane tooling. Deze module is het antwoord op de eerste
   helft van die vraag: wat staat er, en hoe wordt dat vastgesteld.

   DRIE STANDEN PER MOTOR, en de derde is geen nul:

     AANWEZIG      er is een uitvoerbaar bestand gevonden, met het pad erbij
     AFWEZIG       er is op elk kandidaatpad gekeken en er stond niets
     NIET_GEMETEN  er is niet gekeken — bijvoorbeeld omdat de bestaanscontrole
                   niet is meegegeven

   `AFWEZIG` en `NIET_GEMETEN` lopen in deze repository vaker samen dan goed
   is. Een lijst zonder Firefox las eerder als "Firefox doet niet mee", terwijl
   er nooit naar was gekeken. Daarom is `stand` hier drietallig en draagt elke
   uitkomst `waarom`.

   ════════════════ EEN USER-AGENT IS GEEN MOTOR ════════════════════════════
   Dit is de meetfout die het hostonderzoek drie keer de verkeerde kant op
   heeft gestuurd, en zij staat daarom als CODE in deze module en niet als
   waarschuwing in een comment. `fetch` met `User-Agent: … Firefox/124` meet
   hoe het botfilter van een hoster op een KOPREGEL reageert; het meet niets
   over Gecko. `motorUitZelfverklaring()` neemt daarom uitsluitend de naam aan
   die het PROTOCOL van de browser zelf teruggeeft:

     CDP   `Browser.getVersion` → `product: "Chrome/142.0.0.0"`
     BiDi  `session.new`        → `capabilities.browserName: "firefox"`

   Een meegegeven of geëmuleerde UA kan die waarde niet zetten. Zet een proef
   `Emulation.setUserAgentOverride` met een Firefox-UA op Chrome, dan blijft
   `product` Chrome en blijft de uitkomst dus chromium. Dat is precies de
   verwarring die hier onmogelijk moet zijn.

   ════════════════ WAAROM TWEE PROTOCOLLEN EN NIET EEN ═════════════════════
   GEMETEN op 5 december 2026 met Firefox 161.0.1, headless, met
   `--remote-debugging-port`:

     WebDriver BiDi listening on ws://127.0.0.1:64576
     /json/version  → HTTP 404
     /json/list     → HTTP 404
     /session       → HTTP 400 "incorrect Upgrade header" (wacht op een
                      WebSocket-upgrade, dus de ingang bestaat)

   Firefox biedt op die poort dus ALLEEN WebDriver BiDi aan. De twee
   CDP-ingangen waar `scripts/seo/lib/echte-browser.mjs` en
   `scripts/browsertest-aanvraagreis.mjs` op staan — `/json/list` voor een
   paginadoel en `/json/version` voor de browser — bestaan in Firefox niet.
   Een Firefox-meting is daarom niet een ander pad in hetzelfde protocol maar
   een TWEEDE protocol. Dat is de technische beperking die §13 vraagt, en zij
   is niet onoverkomelijk: `firefox-bidi.mjs` ernaast spreekt BiDi met de
   ingebouwde WebSocket van Node. Geen puppeteer en geen playwright, dezelfde
   lijn als de rest van deze repository.
   ========================================================================== */
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const STAND = Object.freeze({
  AANWEZIG: 'AANWEZIG',
  AFWEZIG: 'AFWEZIG',
  NIET_GEMETEN: 'NIET_GEMETEN',
});

export const PROTOCOL = Object.freeze({
  CDP: 'CDP',
  BIDI: 'WEBDRIVER_BIDI',
});

/* ----------------------------------------------------------------------------
   DE KANDIDAATPADEN
   ----------------------------------------------------------------------------
   De omgevingsvariabele staat VOORAAN, en dat is de hele isolatie: wie een
   Firefox buiten `/Applications` heeft uitgepakt — in een wegwerpmap, zonder
   installatie en zonder extra rechten — wijst `FIREFOX_PAD` daarheen en de
   proef gebruikt die. Er wordt niets aan het systeem veranderd en er komt
   niets in `PATH`.

   `vindMotor()` krijgt de omgeving en de bestaanscontrole als PARAMETER. Dat
   is geen nettigheid: zonder dat is deze module alleen te toetsen op de
   machine waarop zij draait, en dan meet de toets de machine in plaats van de
   koppeling. Zie `scripts/browsertest/test/motoren.test.mjs`.
-------------------------------------------------------------------------- */
export const MOTOREN = Object.freeze({
  chromium: Object.freeze({
    naam: 'chromium',
    engine: 'Blink',
    protocol: PROTOCOL.CDP,
    envsleutel: 'CHROME_PAD',
    /* Dezelfde lijst als `scripts/rapport/pdf.mjs` — bewust niet een tweede
       lijst die uiteen kan lopen; wie hier een pad toevoegt, voegt het daar
       ook toe. De PDF-stap importeert deze lijst niet, want dat zou de
       rapportageketen aan het browserharnas koppelen. */
    paden: Object.freeze([
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
    ]),
    /* Hoe deze motor zichzelf noemt in zijn eigen protocol. */
    zelfverklaring: 'Browser.getVersion → product',
  }),
  gecko: Object.freeze({
    naam: 'gecko',
    engine: 'Gecko',
    protocol: PROTOCOL.BIDI,
    envsleutel: 'FIREFOX_PAD',
    paden: Object.freeze([
      '/Applications/Firefox.app/Contents/MacOS/firefox',
      '/Applications/Firefox Developer Edition.app/Contents/MacOS/firefox',
      '/Applications/Firefox Nightly.app/Contents/MacOS/firefox',
      join(homedir(), 'Applications', 'Firefox.app', 'Contents', 'MacOS', 'firefox'),
      '/usr/bin/firefox',
      '/usr/local/bin/firefox',
      '/opt/firefox/firefox',
      '/snap/bin/firefox',
    ]),
    zelfverklaring: 'session.new → capabilities.browserName',
  }),
});

/**
 * Het pad naar één motor, drietallig.
 *
 * @param {string} naam  een sleutel uit `MOTOREN`
 * @param {{env?: object, bestaat?: (pad: string) => boolean}} [hulp]
 *   `bestaat` ONTBREKEN betekent NIET_GEMETEN en niet AFWEZIG.
 * @returns {{naam: string, engine: string, protocol: string, pad: string|null,
 *            stand: string, bron: string|null, gekeken: string[], waarom: string}}
 */
export function vindMotor(naam, hulp = {}) {
  const motor = MOTOREN[naam];
  if (!motor) {
    return {
      naam: String(naam), engine: null, protocol: null, pad: null,
      stand: STAND.NIET_GEMETEN, bron: null, gekeken: [],
      waarom: `'${String(naam)}' is geen bekende motor; bekend zijn ${Object.keys(MOTOREN).join(', ')}`,
    };
  }
  const { env = null, bestaat = null } = hulp;
  if (typeof bestaat !== 'function') {
    return {
      naam: motor.naam, engine: motor.engine, protocol: motor.protocol, pad: null,
      stand: STAND.NIET_GEMETEN, bron: null, gekeken: [],
      waarom: 'er is geen bestaanscontrole meegegeven, dus er is niet gekeken — dat is '
        + 'iets anders dan niets gevonden',
    };
  }
  /* EEN LEGE OMGEVINGSWAARDE IS GEEN PAD. `FIREFOX_PAD=''` zou met een
     waarheidstoets als "gezet" lezen en dan zou de lijst niet meer worden
     afgelopen. Dezelfde vorm die in deze repository vier wachtrijgrenzen
     onvalideerd liet lezen. */
  const uitEnv = env ? String(env[motor.envsleutel] ?? '').trim() : '';
  const kandidaten = uitEnv ? [uitEnv, ...motor.paden] : [...motor.paden];
  for (const pad of kandidaten) {
    if (bestaat(pad)) {
      const bron = pad === uitEnv ? motor.envsleutel : 'kandidaatlijst';
      return {
        naam: motor.naam,
        engine: motor.engine,
        protocol: motor.protocol,
        pad,
        stand: STAND.AANWEZIG,
        bron,
        gekeken: kandidaten,
        waarom: bron === motor.envsleutel
          ? `${motor.envsleutel} wijst naar een bestaand uitvoerbaar bestand; `
            + 'dat pad wint van de kandidaatlijst'
          : 'gevonden op een kandidaatpad',
      };
    }
  }
  return {
    naam: motor.naam,
    engine: motor.engine,
    protocol: motor.protocol,
    pad: null,
    stand: STAND.AFWEZIG,
    bron: null,
    gekeken: kandidaten,
    waarom: uitEnv
      ? `${motor.envsleutel} is gezet op '${uitEnv}' maar daar staat niets, en op de `
        + `${motor.paden.length} kandidaatpaden ook niet`
      : `op ${motor.paden.length} kandidaatpaden staat niets; zet ${motor.envsleutel} naar een `
        + 'uitvoerbaar bestand buiten /Applications als je er een hebt uitgepakt',
  };
}

/** Alle motoren, in de volgorde van `MOTOREN`. */
export function motorenstand(hulp = {}) {
  return Object.keys(MOTOREN).map((n) => vindMotor(n, hulp));
}

/** De stand op DEZE machine. De enige plek waar `existsSync` en `process.env` binnenkomen. */
export function motorenstandHier() {
  return motorenstand({ env: process.env, bestaat: (p) => existsSync(p) });
}

/* ----------------------------------------------------------------------------
   DE ZELFVERKLARING — DE ENIGE TOEGESTANE BRON VAN EEN MOTORNAAM
-------------------------------------------------------------------------- */

/** Herkent Gecko in wat het BiDi-protocol zelf teruggeeft. */
const GECKO = /\bfirefox\b/i;
/** Herkent Blink in wat CDP zelf teruggeeft. */
const BLINK = /\b(chrome|chromium|edg|headlesschrome)\b/i;

/**
 * Welke motor heeft deze meting werkelijk gedaan.
 *
 * NEEMT GEEN USER-AGENT AAN, ook niet als die er is. `userAgent` mag worden
 * meegegeven en wordt uitsluitend gebruikt om een TEGENSPRAAK te melden: een
 * Firefox-UA op een Blink-motor is geen Firefox-meting, en die combinatie
 * hoort zichtbaar te zijn in plaats van weggepoetst.
 *
 * @param {{product?: string|null, browserName?: string|null, userAgent?: string|null}} gemeten
 * @returns {{motor: string|null, engine: string|null, bron: string,
 *            uaBelooft: string|null, tegenspraak: boolean, waarom: string}}
 */
export function motorUitZelfverklaring(gemeten = {}) {
  const product = String(gemeten.product ?? '').trim();
  const browserName = String(gemeten.browserName ?? '').trim();
  const ua = String(gemeten.userAgent ?? '').trim();
  const uaBelooft = ua ? (GECKO.test(ua) ? 'gecko' : (BLINK.test(ua) ? 'chromium' : null)) : null;

  let motor = null;
  let bron = 'GEEN';
  if (browserName && GECKO.test(browserName)) { motor = 'gecko'; bron = 'session.new → capabilities.browserName'; }
  else if (browserName && BLINK.test(browserName)) { motor = 'chromium'; bron = 'session.new → capabilities.browserName'; }
  else if (product && BLINK.test(product)) { motor = 'chromium'; bron = 'Browser.getVersion → product'; }
  else if (product && GECKO.test(product)) { motor = 'gecko'; bron = 'Browser.getVersion → product'; }

  if (!motor) {
    return {
      motor: null,
      engine: null,
      bron: 'GEEN',
      uaBelooft,
      tegenspraak: false,
      waarom: ua
        ? 'de browser heeft zich in zijn protocol NIET genoemd; er is alleen een User-Agent, '
          + 'en een User-Agent is geen motor — deze meting draagt dus geen motornaam'
        : 'de browser heeft zich niet genoemd en er is ook geen User-Agent gezien',
    };
  }
  const tegenspraak = Boolean(uaBelooft) && uaBelooft !== motor;
  return {
    motor,
    engine: MOTOREN[motor].engine,
    bron,
    uaBelooft,
    tegenspraak,
    waarom: tegenspraak
      ? `het protocol zegt ${motor} en de User-Agent belooft ${uaBelooft}; de MOTOR is `
        + `${motor}, want een User-Agent is te zetten en een protocolantwoord niet`
      : `het protocol noemt zichzelf: ${bron}`,
  };
}

/**
 * Mag deze uitkomst als Firefox-meting worden opgevoerd?
 *
 * Eén regel, en zij is de hele reden dat deze module bestaat.
 */
export function isEchteGeckometing(gemeten = {}) {
  const z = motorUitZelfverklaring(gemeten);
  return z.motor === 'gecko' && z.bron !== 'GEEN';
}
