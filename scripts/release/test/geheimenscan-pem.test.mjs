/* ============================================================================
   TOETS — HET PEM-PATROON VAN DE GEHEIMENSCAN MEET EEN VORM, GEEN WOORD
   ----------------------------------------------------------------------------
   `intelligence/ops/geheimenscan.mjs` is een BLOKKERENDE poort in de
   opleverronde: hij scant elk gevolgd tekstbestand op credentialvormen. Op
   3 december 2026 ging hij op FAIL met twee bevindingen, en beide waren vals:

     scripts/release/secretaudit.mjs            de patroontabel van de
                                                detectieproef, met `AAAA` als
                                                lichaam
     scripts/seo/analytics/test/oauth-contract  een fixture met het woord
                                                `GEHEIM` als lichaam

   Het patroon was `-----BEGIN … PRIVATE KEY-----` en niets meer, dus het
   matchte op elke plek waar die TEKST voorkomt — ook op de twee plekken waar
   hij hóórt te staan. Een poort die haar eigen patroontabel vindt, is in dit
   project nu zes keer gezet.

   DE OPLOSSING WAS NIET EEN UITZONDERINGSLIJST met die twee paden, want dan
   verbergt de poort op een dag een echte sleutel in precies die bestanden. De
   oplossing is de VORM: een echte PEM-sleutel heeft een LICHAAM van honderden
   base64-tekens.

   DEZE TOETS MEET BEIDE KANTEN, en dat is de hele reden dat hij bestaat:
   een patroon dat scherper is gemaakt, kan te scherp zijn geworden. Zes
   gevallen moeten een treffer geven en vier niet.

   HET PATROON WORDT UIT DE BRON GELEZEN en niet hier herhaald. Zou deze toets
   zijn eigen kopie dragen, dan toetst hij die kopie en niet de poort.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SCANNER = join(WORTEL, 'intelligence', 'ops', 'geheimenscan.mjs');

/* Het patroon uit de poort zelf. */
const pemPatroon = (() => {
  const bron = readFileSync(SCANNER, 'utf8');
  const m = /naam: "privésleutel in PEM-vorm",[\s\S]*?re: (\/.*\/),/.exec(bron);
  assert.ok(m, 'het PEM-patroon is niet meer in geheimenscan.mjs te vinden; werk deze toets bij');
  // eslint-disable-next-line no-eval
  return eval(m[1]);
})();

/* Een base64-lichaam van 110 tekens. GEEN echte sleutel: het is de kop van een
   PKCS#8-structuur gevolgd door het woord 'example'. Een echte sleutel in een
   toetsbestand zou precies het probleem zijn dat deze poort moet vinden. */
const LICHAAM = 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQD'
  + 'exampleexampleexampleexampleexampleexampleexample';

describe('het PEM-patroon vindt een ECHTE sleutelvorm', () => {
  const MOET = [
    ['meerdere regels, PKCS#8', `-----BEGIN PRIVATE KEY-----\n${LICHAAM}\n${LICHAAM}\n-----END PRIVATE KEY-----`],
    ['meerdere regels, RSA', `-----BEGIN RSA PRIVATE KEY-----\n${LICHAAM}${LICHAAM}\n-----END RSA PRIVATE KEY-----`],
    ['EC-sleutel', `-----BEGIN EC PRIVATE KEY-----\n${LICHAAM}${LICHAAM}\n-----END EC PRIVATE KEY-----`],
    ['OPENSSH-sleutel', `-----BEGIN OPENSSH PRIVATE KEY-----\n${LICHAAM}${LICHAAM}\n-----END OPENSSH PRIVATE KEY-----`],
    /* DE GEVAARLIJKSTE VORM: een sleutel die in broncode is gezet met
       `\n`-ontsnappingen in plaats van echte regeleinden. Zo belandt een
       Google-servicesleutel in een omgevingsvariabele, en zo zou hij ook in een
       gecommit bestand kunnen belanden. */
    ['één regel met \\n-ontsnappingen', `INTEL_GSC_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\\n${LICHAAM}\\n${LICHAAM}\\n-----END PRIVATE KEY-----`],
    ['in een JSON-veld', `{"private_key":"-----BEGIN PRIVATE KEY-----\\n${LICHAAM}${LICHAAM}\\n-----END PRIVATE KEY-----"}`],
  ];

  for (const [naam, tekst] of MOET) {
    test(`TREFFER op: ${naam}`, () => {
      assert.ok(pemPatroon.test(tekst),
        `het patroon MIST deze sleutelvorm. Een gemiste sleutel in een PUBLIEKE repository is `
        + 'onomkeerbaar; het patroon is te scherp gemaakt.');
    });
  }
});

describe('het PEM-patroon vindt GEEN patroontabel en geen fixture', () => {
  const MAG_NIET = [
    ['de patroontabel van de detectieproef',
      "{ naam: 'private key', tekst: '-----BEGIN RSA PRIVATE KEY-----\\nAAAA\\n-----END RSA PRIVATE KEY-----' },"],
    ['een fixture met het woord GEHEIM',
      "INTEL_GSC_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----GEHEIM-----END PRIVATE KEY-----',"],
    ['alleen de header, in een uitleg',
      'Een servicesleutel begint met -----BEGIN PRIVATE KEY----- en eindigt met de END-regel.'],
    ['een kort lichaam van 40 tekens',
      `-----BEGIN PRIVATE KEY-----\n${'A'.repeat(40)}\n-----END PRIVATE KEY-----`],
  ];

  for (const [naam, tekst] of MAG_NIET) {
    test(`geen treffer op: ${naam}`, () => {
      assert.ok(!pemPatroon.test(tekst),
        'het patroon vindt een tekst die GEEN sleutel is. Een poort die bij elke ronde een valse '
        + 'melding geeft, leert de lezer wegklikken — en dan vindt zij de echte ook niet meer.');
    });
  }
});

describe('de poort zelf staat op PASS', () => {
  test('de geheimenscan vindt niets in de gevolgde bestanden', async () => {
    /* De poort wordt ECHT gedraaid. Een patroontoets die alleen de regex meet,
       zegt niets over de scan: die kiest ook de bestanden, slaat binaire
       bestanden over en kent een uitzonderingslijst. */
    const { spawnSync } = await import('node:child_process');
    const r = spawnSync('node', ['intelligence/ops/geheimenscan.mjs'], {
      cwd: WORTEL, encoding: 'utf8', timeout: 600000,
    });
    assert.equal(r.status, 0,
      `de geheimenscan staat op FAIL:\n${(r.stdout || '').slice(-900)}`);
    assert.match(r.stdout, /gescand\s+\d{3,}/, 'de scan noemt niet hoeveel bestanden zij heeft gelezen');
  });

  test('de uitzonderingslijst blijft klein, en elke regel heeft een reden', () => {
    /* Een uitzonderingslijst is de makkelijke weg uit een valse melding, en
       precies daarom de gevaarlijkste. Zij hoort kort te blijven; wordt zij
       lang, dan is het patroon het probleem en niet de bestanden. */
    const bron = readFileSync(SCANNER, 'utf8');
    const m = /const UITGEZONDERD = \[([\s\S]*?)\];/.exec(bron);
    assert.ok(m, 'de uitzonderingslijst is niet te vinden');
    const regels = m[1].split('\n').filter((r) => r.trim().startsWith('/'));
    assert.ok(regels.length <= 5,
      `${regels.length} uitzonderingen. Wordt deze lijst lang, dan is het PATROON te breed en `
      + 'lost een uitzondering het verkeerde op.');
    /* En GEEN van de twee bestanden die de valse melding gaven, staat erin:
       de reparatie moest in de vorm zitten en niet in een allowlist. */
    assert.ok(!/secretaudit/.test(m[1]),
      'secretaudit.mjs staat in de uitzonderingslijst; dan verbergt de poort daar op een dag een '
      + 'echte sleutel');
    assert.ok(!/oauth-contract/.test(m[1]),
      'oauth-contract.test.mjs staat in de uitzonderingslijst; zelfde bezwaar');
  });
});
