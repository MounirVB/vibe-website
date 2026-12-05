/* ============================================================================
   DE MOTORENLAAG — §13
   ----------------------------------------------------------------------------
   Deze toetsen meten DRIE dingen, en alle drie horen bij nieuwe werking:

     1 · DE KOPPELING, niet de machine. `vindMotor()` krijgt de omgeving en de
         bestaanscontrole als parameter, dus elke toets hieronder draait
         hetzelfde op een machine MET en ZONDER Firefox. Een toets die
         `existsSync` op deze machine zou gebruiken, meet de machine en wordt
         rood in een verse werkboom — dat is in deze repository al een keer
         gebeurd.

     2 · DE REGEL DAT EEN USER-AGENT GEEN MOTOR IS. Dat is de meetfout die het
         hostonderzoek drie keer de verkeerde kant op heeft gestuurd, en zij
         staat daarom als code in `motoren.mjs`. De toets `een Firefox-UA op
         Blink is geen Firefox-meting` is ROOD zodra iemand de User-Agent weer
         als bron toelaat.

     3 · DAT EEN ONBEKENDE MOTOR NIET STIL TERUGVALT. Een proef die om gecko
         vraagt en chromium krijgt, schrijft een Chrome-meting op als Firefox.
   ========================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MOTOREN, PROTOCOL, STAND, vindMotor, motorenstand,
  motorUitZelfverklaring, isEchteGeckometing,
} from '../motoren.mjs';
import { leesBidiBasis, sessieUrl, ketenUitGebeurtenissen } from '../firefox-bidi.mjs';

const GEEN = () => false;
const ALLES = () => true;

test('vindMotor · drietallig: AFWEZIG is niet hetzelfde als NIET_GEMETEN', () => {
  const zonderControle = vindMotor('gecko', { env: {} });
  assert.equal(zonderControle.stand, STAND.NIET_GEMETEN);
  assert.equal(zonderControle.pad, null);
  assert.match(zonderControle.waarom, /niet gekeken/);

  const metControle = vindMotor('gecko', { env: {}, bestaat: GEEN });
  assert.equal(metControle.stand, STAND.AFWEZIG);
  assert.equal(metControle.pad, null);
  assert.ok(metControle.gekeken.length >= 8, 'de gekeken paden horen in de uitkomst te staan');
});

test('vindMotor · zonder voorraad AFWEZIG, met voorraad AANWEZIG — en dat is de koppeling', () => {
  const pad = '/wegwerp/ff/Firefox.app/Contents/MacOS/firefox';

  const zonder = vindMotor('gecko', { env: {}, bestaat: GEEN });
  assert.equal(zonder.stand, STAND.AFWEZIG);

  const met = vindMotor('gecko', { env: { FIREFOX_PAD: pad }, bestaat: (p) => p === pad });
  assert.equal(met.stand, STAND.AANWEZIG);
  assert.equal(met.pad, pad);
  assert.equal(met.bron, 'FIREFOX_PAD');
  assert.equal(met.protocol, PROTOCOL.BIDI);
});

test('vindMotor · een LEGE FIREFOX_PAD is geen pad', () => {
  /* `Number(process.env.X || standaard)`-vorm: een waarheidstoets op een lege
     tekenreeks laat de kandidaatlijst overslaan. Vier wachtrijgrenzen in deze
     repository zijn op precies die vorm onvalideerd gelezen. */
  const enigePad = MOTOREN.gecko.paden[0];
  const r = vindMotor('gecko', { env: { FIREFOX_PAD: '   ' }, bestaat: (p) => p === enigePad });
  assert.equal(r.stand, STAND.AANWEZIG);
  assert.equal(r.pad, enigePad);
  assert.equal(r.bron, 'kandidaatlijst', 'een lege omgevingswaarde mag niet als bron gelden');
});

test('vindMotor · FIREFOX_PAD wint van de kandidaatlijst', () => {
  const eigen = '/wegwerp/firefox';
  const r = vindMotor('gecko', { env: { FIREFOX_PAD: eigen }, bestaat: ALLES });
  assert.equal(r.pad, eigen);
  assert.equal(r.bron, 'FIREFOX_PAD');
});

test('vindMotor · een onbekende motor is NIET_GEMETEN en geen fout zonder uitleg', () => {
  const r = vindMotor('webkit', { env: {}, bestaat: ALLES });
  assert.equal(r.stand, STAND.NIET_GEMETEN);
  assert.match(r.waarom, /geen bekende motor/);
});

test('motorenstand · beide motoren komen altijd voor, ook als zij afwezig zijn', () => {
  const stand = motorenstand({ env: {}, bestaat: GEEN });
  assert.deepEqual(stand.map((m) => m.naam), ['chromium', 'gecko']);
  assert.ok(stand.every((m) => m.stand === STAND.AFWEZIG));
  /* Een motor die uit de lijst verdwijnt omdat hij niet gevonden is, leest als
     "doet niet mee". Dezelfde vorm als de negentien gebieden van §66. */
  assert.equal(stand.length, Object.keys(MOTOREN).length);
});

/* ------------------------------------------------- de regel van §13 zelf */

test('een Firefox-UA op Blink is GEEN Firefox-meting', () => {
  const z = motorUitZelfverklaring({
    product: 'Chrome/158.0.8127.108',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:124.0) Gecko/20100101 Firefox/124.0',
  });
  assert.equal(z.motor, 'chromium', 'het PROTOCOL beslist, niet de kopregel');
  assert.equal(z.uaBelooft, 'gecko');
  assert.equal(z.tegenspraak, true, 'de tegenspraak hoort zichtbaar te zijn en niet weggepoetst');
  assert.equal(isEchteGeckometing({
    product: 'Chrome/158.0.8127.108',
    userAgent: 'Mozilla/5.0 … Gecko/20100101 Firefox/124.0',
  }), false);
});

test('een Firefox-UA ZONDER protocolantwoord levert GEEN motornaam', () => {
  const z = motorUitZelfverklaring({
    userAgent: 'Mozilla/5.0 (Macintosh; …; rv:161.0) Gecko/20100101 Firefox/161.0',
  });
  assert.equal(z.motor, null);
  assert.equal(z.bron, 'GEEN');
  assert.equal(z.uaBelooft, 'gecko', 'wat de UA belooft mag worden GEMELD');
  assert.equal(isEchteGeckometing(z), false);
  assert.match(z.waarom, /User-Agent is geen motor/);
});

test('alleen de zelfverklaring van het protocol maakt een Gecko-meting', () => {
  const z = motorUitZelfverklaring({ browserName: 'firefox' });
  assert.equal(z.motor, 'gecko');
  assert.equal(z.engine, 'Gecko');
  assert.match(z.bron, /session\.new/);
  assert.equal(isEchteGeckometing({ browserName: 'firefox' }), true);
});

test('een leeg protocolantwoord is NIET GEMETEN en niet chromium', () => {
  const z = motorUitZelfverklaring({ product: '', browserName: '' });
  assert.equal(z.motor, null);
  assert.equal(z.bron, 'GEEN');
});

/* ----------------------------------------------- de BiDi-laag, zonder browser */

test('leesBidiBasis · leest de GEMETEN regel van Firefox', () => {
  const uit = '*** You are running in headless mode.\nWebDriver BiDi listening on ws://127.0.0.1:64576\n';
  assert.equal(leesBidiBasis(uit), 'ws://127.0.0.1:64576');
  assert.equal(sessieUrl(leesBidiBasis(uit)), 'ws://127.0.0.1:64576/session');
});

test('leesBidiBasis · een CDP-regel van Chrome is GEEN BiDi-basis', () => {
  /* Chrome schrijft "DevTools listening on ws://127.0.0.1:1234/devtools/browser/…".
     Zou die regel hier als BiDi-basis lezen, dan verbindt de Firefox-adapter
     met een Chrome en noemt de uitkomst gecko. */
  assert.equal(leesBidiBasis('DevTools listening on ws://127.0.0.1:1234/devtools/browser/abc'), null);
  assert.equal(leesBidiBasis(''), null);
  assert.equal(leesBidiBasis(null), null);
});

test('ketenUitGebeurtenissen · een 301 is een hop en het navigatieantwoord is het document', () => {
  const g = [
    {
      method: 'network.responseCompleted',
      params: {
        navigation: 'nav-1',
        response: {
          url: 'https://vibeenergy.nl/',
          status: 301,
          headers: [
            { name: 'server', value: { value: 'nginx' } },
            { name: 'location', value: { value: 'https://www.vibeenergy.nl/' } },
          ],
        },
      },
    },
    {
      method: 'network.responseCompleted',
      params: {
        navigation: 'nav-1',
        response: {
          url: 'https://www.vibeenergy.nl/',
          status: 200,
          headers: [{ name: 'server', value: { value: 'railway-hikari' } }],
        },
      },
    },
  ];
  const { hops, document } = ketenUitGebeurtenissen(g);
  assert.equal(hops.length, 1);
  assert.deepEqual(hops[0], {
    van: 'https://vibeenergy.nl/',
    status: 301,
    naar: 'https://www.vibeenergy.nl/',
    server: 'nginx',
  });
  assert.deepEqual(document, {
    url: 'https://www.vibeenergy.nl/',
    status: 200,
    server: 'railway-hikari',
  });
});

test('ketenUitGebeurtenissen · een subresource wordt NOOIT het document', () => {
  /* Zonder de navigatievoorwaarde leest de status van het laatste plaatje als
     de status van de pagina — en een 404 op een favicon zou de hele hostproef
     laten afgaan. */
  const g = [
    {
      method: 'network.responseCompleted',
      params: {
        navigation: 'nav-1',
        response: { url: 'https://www.vibeenergy.nl/', status: 200, headers: [] },
      },
    },
    {
      method: 'network.responseCompleted',
      params: { response: { url: 'https://www.vibeenergy.nl/favicon.ico', status: 404, headers: [] } },
    },
  ];
  const { document } = ketenUitGebeurtenissen(g);
  assert.equal(document.url, 'https://www.vibeenergy.nl/');
  assert.equal(document.status, 200);
});

test('ketenUitGebeurtenissen · het hostpatroon houdt vreemde hosts buiten de keten', () => {
  const g = [
    {
      method: 'network.responseCompleted',
      params: { navigation: 'n', response: { url: 'https://www.vibeenergy.nl/', status: 200, headers: [] } },
    },
    {
      method: 'network.responseCompleted',
      params: { navigation: 'n', response: { url: 'https://cdn.elders.example/x.js', status: 500, headers: [] } },
    },
  ];
  const { document, antwoorden } = ketenUitGebeurtenissen(g, { hostpatroon: /vibeenergy\.nl/ });
  assert.equal(antwoorden, 1);
  assert.equal(document.status, 200);
});

test('meetMetMotor · een onbekende motor valt NIET stil terug op chromium', async () => {
  const { meetMetMotor } = await import('../../seo/lib/echte-browser.mjs');
  await assert.rejects(
    () => meetMetMotor(['https://example.invalid/'], { motor: 'webkit', browser: '/bin/true' }),
    /geen bekende motor/,
  );
});

test('meetMetFirefox · zonder pad een fout, en geen stille lege uitslag', async () => {
  const { meetMetFirefox } = await import('../firefox-bidi.mjs');
  await assert.rejects(() => meetMetFirefox(['https://example.invalid/'], {}), /geen Firefox-pad/);
});
