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

import { trefferIn, synthetischeVoorbeelden } from '../../../intelligence/ops/geheimenscan.mjs';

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

/* ============================================================================
   DE POORT MOET HET PATROON OOK ZÓ GEBRUIKEN
   ----------------------------------------------------------------------------
   DEZE TOETSEN BESTAAN OMDAT DE TOETSEN HIERBOVEN GROEN STONDEN TERWIJL DE
   POORT NIETS KON VINDEN. Een onafhankelijke securityreview plantte op
   3 december 2026 een echte RSA-2048-sleutel (1.704 bytes) in een gecommit
   bestand van een wegwerpkopie. Uitkomst: `UITSLAG PASS`, exit 0 — op een
   poort die een release hoort te blokkeren. En dit bestand stond 12/12 groen.

   HET VERSCHIL ZAT IN DE TOEPASSING, NIET IN HET PATROON. De toetsen hierboven
   leggen de regex over één hele STRING met regeleinden erin. De scanlus deed
   `p.re.test(regels[i])` — PER REGEL. Een patroon dat een kop én honderd
   lichaamstekens eist, kan op geen enkele losse regel matchen: in een echte
   PEM staat de kop op regel 1 en het lichaam erna.

   Daar kwam een tweede oorzaak bij: de lichaamsklasse was
   `(?:[A-Za-z0-9+/=]|\n)` — base64 plus de twee TEKENS backslash-n, niet een
   regeleinde. `openssl` breekt op 64 kolommen, dus na 64 tekens liep het
   patroon op een regeleinde dat er niet in mocht.

   De les is algemener dan PEM: een toets die een REGEX meet, bewijst niets
   over de POORT die hem gebruikt. Deze twee toetsen leggen daarom het
   gebruik vast en niet alleen de vorm.
   ========================================================================== */
describe('de scanlus past het patroon toe op het HELE bestand', () => {
  const bron = readFileSync(SCANNER, 'utf8');

  test('het PEM-patroon is als meerregelig gemarkeerd', () => {
    const blok = /naam: "privésleutel in PEM-vorm",[\s\S]*?\n  \},/.exec(bron);
    assert.ok(blok, 'het PEM-blok is niet meer te vinden');
    assert.match(blok[0], /meerregelig:\s*true/,
      'zonder `meerregelig: true` toetst de scanlus dit patroon per REGEL, en dan kan het\n'
      + 'nooit afgaan: de kop staat op regel 1 en het lichaam erna. Dat gat heeft een echte\n'
      + 'RSA-sleutel van 1.704 bytes door deze poort gelaten.');
  });

  test('de per-regel-lus slaat meerregelige patronen over', () => {
    assert.match(bron, /if \(p\.meerregelig\) continue;/,
      'de per-regel-lus toetst meerregelige patronen weer mee. Dat levert geen treffer op en\n'
      + 'wekt de indruk dat het patroon werkt.');
  });

  test('er IS een lus die meerregelige patronen op de inhoud legt', () => {
    assert.match(bron, /if \(!p\.meerregelig\) continue;/,
      'de tweede lus is weg. Dan wordt een meerregelig patroon NERGENS meer getoetst, en dat\n'
      + 'is stiller dan het oude gat: het patroon staat er nog en doet niets.');
    assert.match(bron, /re\.exec\(inhoud\)/,
      'de meerregelige lus leest niet meer de volledige `inhoud`');
  });

  test('de uitzonderingsmarkering geldt ook voor een meerregelige treffer', () => {
    /* Anders kan een fixture die met reden een sleutelvorm draagt, niet meer
       worden vrijgegeven en wordt de poort onbruikbaar streng — de spiegelfout
       van het gat dat hier is gedicht.

       DEZE ASSERTIE LAS EERST DE BRONTEKST en zocht het woord dat de
       markering vormt binnen 1.200 tekens na de lus. Dat is een proxy: hij
       breekt zodra de check een naam krijgt, en hij bewijst niet dat de
       vrijgave WERKT. Sinds de scanner `trefferIn()` exporteert, is het
       gedrag zelf te meten; de broncontrole blijft eronder staan als
       structurele vangnet, nu op de naam van de gedeelde controle. */
    const na = bron.slice(bron.indexOf('if (!p.meerregelig) continue;'));
    assert.match(na.slice(0, 1200), /VRIJGAVE\.test/,
      'de meerregelige lus legt de vrijgavecontrole niet meer aan');
  });
});

/* ============================================================================
   HETZELFDE, MAAR GEMETEN OP GEDRAG IN PLAATS VAN OP BRONTEKST
   ----------------------------------------------------------------------------
   De vier toetsen hierboven lezen de BRON van de poort. Dat is nodig —
   structuur die wegvalt, valt anders niet op — maar het is geen bewijs dat
   de poort doet wat de structuur belooft. Precies dat verschil heeft hier een
   echte RSA-sleutel van 1.704 bytes doorgelaten terwijl de toets 12/12 groen
   stond.

   GEEN ENKELE SLEUTELVORM STAAT LETTERLIJK IN DIT BESTAND. De waarden komen
   uit `synthetischeVoorbeelden()` van de poort zelf en worden per run random
   opgebouwd; dit bestand is gevolgd materiaal in een publieke repository.
========================================================================== */
describe('de poort VINDT de meerregelige vorm werkelijk, en laat een vrijgave staan', () => {
  const pemVoorbeeld = () => synthetischeVoorbeelden()
    .find((v) => v.naam === 'privésleutel in PEM-vorm').tekst;

  test('een synthetische PEM-sleutel levert een bevinding op', () => {
    const b = trefferIn(pemVoorbeeld(), { bestand: 'synthetisch' });
    assert.ok(b.some((x) => x.patroon === 'privésleutel in PEM-vorm'),
      'de poort vindt een geldige meerregelige PEM-vorm niet; dan blokkeert zij niets');
  });

  test('de bevinding draagt NOOIT de sleutel zelf', () => {
    const tekst = pemVoorbeeld();
    const b = trefferIn(tekst, { bestand: 'synthetisch' });
    const lichaam = tekst.split('\n')[1];
    for (const x of b) {
      assert.ok(!JSON.stringify(x).includes(lichaam),
        'het lichaam van de sleutel staat in de bevinding; dat is een tweede blootstelling');
    }
  });

  test('een regel met de vrijgavemarkering erboven geeft GEEN bevinding', () => {
    /* De markering wordt hier opgebouwd en niet uitgeschreven, zodat dit
       bestand zelf niet als vrijgegeven leest voor een latere lezer. */
    const markering = `/* ${'geheimenscan'}: ok — synthetische fixture van de toets */`;
    const b = trefferIn(`${markering}\n${pemVoorbeeld()}`, { bestand: 'synthetisch' });
    assert.deepEqual(b, [],
      'de vrijgavemarkering werkt niet voor een meerregelige treffer; dan is elke fixture\n'
      + 'met een sleutelvorm een blokkerende bevinding en wordt de poort uitgezet');
  });

  test('zonder die markering komt dezelfde tekst er NIET door', () => {
    const b = trefferIn(`/* een gewoon commentaar */\n${pemVoorbeeld()}`, { bestand: 'synthetisch' });
    assert.ok(b.length > 0,
      'een tekst zonder vrijgave komt er ook door; dan betekent de markering niets');
  });
});

describe('het lichaam mag ECHTE regeleinden bevatten', () => {
  test('een op 64 kolommen gebroken lichaam treft', () => {
    /* Zo schrijft `openssl` een sleutel weg: regels van 64 tekens. Het oude
       patroon brak hierop, want een echt regeleinde zat niet in de
       lichaamsklasse. GEEN echte sleutel — het lichaam is het woord example. */
    const regel64 = 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQDexampleexam';
    const tekst = `-----BEGIN PRIVATE KEY-----\n${regel64}\n${regel64}\n${regel64}\n-----END PRIVATE KEY-----`;
    assert.ok(pemPatroon.test(tekst),
      'een lichaam met ECHTE regeleinden op 64 kolommen wordt niet getroffen. Dat is de vorm\n'
      + 'die openssl oplevert, en dus de vorm waarin een sleutel werkelijk in een repository\n'
      + 'belandt. Zet [\\r\\n] in de lichaamsklasse.');
  });
});
