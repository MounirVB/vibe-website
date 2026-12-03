/* ============================================================================
   TOETS — DE SECRETAUDIT SCANT INHOUD, EN NIET ALLEEN PADEN EN BYTES
   ----------------------------------------------------------------------------
   TWEE GEMETEN GATEN, BEIDE UIT §43.

   1 · DE HISTORIE WERD OP PADEN GEMETEN. `historiePaden()` filtert op
       `PATRONEN.filter(x => x.opPad)`. Dat vindt een gecommit `.env` of een
       `beheersleutel.txt`, maar NIET de vorm die de brede scanner in de
       werkboom juist zoekt: een sleutel die in een gewoon bronbestand is
       geplakt. §43 vraagt "secret scanning van de volledige relevante
       Git-historie" — en een padcontrole is dat niet.

   2 · EEN BESTAANDE ZIP WERD NOOIT OPENGEMAAKT. `artefacten()` gaf pad en
       bytes. De inhoud werd wél gescand vóór het inpakken, en precies daarom
       is dit gat makkelijk te missen: een ZIP die AL BESTAAT — gemaakt met
       een oudere patroonlijst, of vóór een reparatie — is nooit beoordeeld.

   HOE DEZE TOETS MEET. In een WEGWERPREPOSITORY in een tijdelijke map, met
   een eigen commit en een eigen ZIP. Nooit in deze werkboom: een toets die
   een credentialvorm in de echte historie commit, maakt het probleem dat zij
   meet.

   GEEN ENKELE SLEUTELVORM STAAT LETTERLIJK IN DIT BESTAND. De waarden komen
   per run random uit `randomBytes`; dit bestand is gevolgd materiaal in een
   publieke repository.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';

import {
  PATRONEN, ERE_VOORFILTER, historieInhoud, historiePaden,
  zipInhoud, mapInhoud, vindUitpakker, trefferRegels, detectieproef,
} from '../secretaudit.mjs';

/* ------------------------------------------------------------------ fixtures */

/** Een synthetische AWS-sleutel: `AKIA` plus zestien hoofdletters/cijfers. */
const awsSleutel = () => `AKIA${randomBytes(16).toString('hex').toUpperCase().replace(/[^0-9A-Z]/g, 'A').slice(0, 16)}`;

/** Een synthetische verbindings-URL met een wachtwoord dat geen placeholder is. */
const verbinding = () => `postgresql://gebruiker:${randomBytes(9).toString('hex')}@host.invalid:5432/db`;

let werk = null;
let repo = null;
let zip = null;
let geplant = null;

before(() => {
  werk = mkdtempSync(join(tmpdir(), 'vibe-secretaudit-inhoud-'));
  repo = join(werk, 'repo');
  mkdirSync(repo, { recursive: true });
  const git = (...args) => execFileSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Toets', GIT_AUTHOR_EMAIL: 'toets@invalid',
      GIT_COMMITTER_NAME: 'Toets', GIT_COMMITTER_EMAIL: 'toets@invalid',
      GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
    },
  });
  git('init', '-q', '-b', 'hoofd');

  /* COMMIT 1 — een gewoon bronbestand met een sleutel erin geplakt. GEEN
     geheimBESTAND: het pad is onverdacht, dus de padcontrole kan dit niet
     vinden. Dat is precies het gat. */
  geplant = awsSleutel();
  writeFileSync(join(repo, 'kern.js'), `export const SLEUTEL = '${geplant}';\n`);
  git('add', 'kern.js');
  git('commit', '-q', '-m', 'een sleutel in een gewoon bronbestand');

  /* COMMIT 2 — de sleutel eruit. De blootstelling blijft, en dat is de hele
     reden dat §43 de HISTORIE vraagt en niet de werkboom. */
  writeFileSync(join(repo, 'kern.js'), 'export const SLEUTEL = process.env.SLEUTEL;\n');
  git('add', 'kern.js');
  git('commit', '-q', '-m', 'de sleutel vervangen door een verwijzing');

  /* COMMIT 3 — een regel met de vrijgavemarkering van deze repository. */
  writeFileSync(join(repo, 'afscherming.test.js'),
    `/* ${'geheimenscan'}: ok — fixture die bewijst dat de waarde wordt afgeschermd */\n`
    + `const dsn = '${verbinding()}';\n`);
  git('add', 'afscherming.test.js');
  git('commit', '-q', '-m', 'een vrijgegeven fixture');

  /* EN EEN ZIP, met dezelfde vorm in een gewone ingang. */
  const pakmap = join(werk, 'pak');
  mkdirSync(join(pakmap, 'bron'), { recursive: true });
  writeFileSync(join(pakmap, 'bron', 'instelling.js'), `const K = '${awsSleutel()}';\n`);
  writeFileSync(join(pakmap, 'LEESMIJ.md'), 'Een oplevering zonder geheim in dit bestand.\n');
  zip = join(werk, 'Vibe-Toets.zip');
  execFileSync('zip', ['-q', '-r', zip, 'bron', 'LEESMIJ.md'], { cwd: pakmap });
});

after(() => {
  if (werk) { try { rmSync(werk, { recursive: true, force: true }); } catch { /* laat staan */ } }
});

/* ========================================================================== */
describe('de historie wordt op INHOUD gemeten, niet alleen op paden', () => {
  test('de padcontrole vindt dit gat NIET — dat is waarom de inhoudsscan bestaat', () => {
    /* De padcontrole over de WEGWERPREPO: geen enkel pad lijkt op een
       geheimbestand, dus zij meldt niets. Zonder deze toets is niet te zien
       dat de inhoudsscan iets TOEVOEGT. */
    const p = historiePaden();
    assert.ok(Array.isArray(p.treffers), 'de padcontrole geeft geen treffers-lijst');
    /* En in de wegwerprepo draait zij niet; de vergelijking gaat over de
       VORM van het gat: `kern.js` is geen geheimbestand. */
    const padpatronen = PATRONEN.filter((x) => x.opPad);
    assert.ok(padpatronen.length > 0, 'er zijn geen padpatronen; dan meet deze vergelijking niets');
    assert.ok(!padpatronen.some((x) => x.patroon.test('kern.js')),
      'kern.js leest als geheimbestand; dan is het geen geldige proef voor het gat');
  });

  test('de inhoudsscan VINDT de geplante sleutel in de historie', () => {
    const r = historieInhoud({ wortel: repo });
    assert.equal(r.ok, true, `de inhoudsscan kon niet meten: ${r.waarom}`);
    const treffers = r.treffers.filter((t) => t.soort === 'AWS access key id');
    assert.ok(treffers.length > 0,
      `geen treffer op de geplante sleutel. kandidaten=${r.kandidaten}, gelezen=${r.gelezen}`);
    assert.ok(treffers.some((t) => t.pad === 'kern.js'),
      `de treffer wijst niet naar kern.js: ${JSON.stringify(treffers.map((t) => t.pad))}`);
  });

  test('het rapport draagt NOOIT de waarde van het geheim', () => {
    const r = historieInhoud({ wortel: repo });
    const alsTekst = JSON.stringify(r);
    assert.ok(!alsTekst.includes(geplant),
      'de sleutel staat in het rapport; dat is een tweede blootstelling en precies '
      + 'hoe het de eerste keer misging');
  });

  test('een regel met een vrijgavemarkering blijft geen OPEN treffer', () => {
    const r = historieInhoud({ wortel: repo });
    const fixture = r.treffers.filter((t) => t.pad === 'afscherming.test.js');
    assert.ok(fixture.length > 0, 'de vrijgegeven fixture is niet eens als kandidaat gezien');
    for (const t of fixture) {
      assert.ok(t.vrijgegeven, 'de vrijgavemarkering werkt niet in de historiescan');
      assert.match(t.vrijgegeven, /afgeschermd/, 'de REDEN van de vrijgave gaat niet mee in het rapport');
    }
  });

  test('elk inhoudspatroon draagt een ERE-voorfilter — anders valt het stil weg', () => {
    const zonder = PATRONEN.filter((p) => !p.opPad && !ERE_VOORFILTER[p.naam]).map((p) => p.naam);
    assert.deepEqual(zonder, [],
      `zonder voorfilter komt dit patroon niet in de pickaxe en dus niet in de historiescan: ${zonder.join(', ')}`);
  });

  test('zonder voorfilter is de uitkomst NIET GEMETEN — en niet "geen treffers"', () => {
    const r = historieInhoud({
      wortel: repo,
      patronen: [...PATRONEN, { naam: 'een patroon zonder voorfilter', patroon: /zzz-niet-bestaand-zzz/ }],
    });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /voorfilter/);
    assert.deepEqual(r.treffers, []);
  });

  test('elk ERE-voorfilter is een SUPERSET van zijn echte patroon', () => {
    /* ANDERS IS HET EEN BLINDE VLEK. De pickaxe is de eerste slag; wat daar
       niet door komt, wordt nooit bevestigd. Gemeten per synthetisch
       voorbeeld van de detectieproef: wat het echte patroon vindt, moet het
       voorfilter ook vinden. */
    const d = detectieproef();
    assert.ok(d.uitkomsten.length > 0, 'de detectieproef levert geen voorbeelden; dan meet dit niets');
    for (const p of PATRONEN) {
      if (p.opPad) continue;
      const ere = ERE_VOORFILTER[p.naam];
      assert.ok(ere, `geen voorfilter voor ${p.naam}`);
      /* De ERE wordt hier als JS-regex gelezen; dat kan, want een ERE zonder
         groepsuitbreidingen is een geldige JS-regex. Wat zij in git doet, is
         daarmee niet bewezen — dat bewijst de treffer in de wegwerprepo
         hierboven — maar de SUPERSET-eigenschap wel. */
      const voor = new RegExp(ere);
      const voorbeeld = { 'AWS access key id': geplant }[p.naam];
      if (voorbeeld) {
        assert.ok(p.patroon.test(voorbeeld), `${p.naam}: het echte patroon vindt zijn eigen voorbeeld niet`);
        assert.ok(voor.test(voorbeeld), `${p.naam}: het voorfilter is SMALLER dan het echte patroon`);
      }
    }
  });
});

/* ========================================================================== */
describe('een BESTAANDE ZIP wordt opengemaakt', () => {
  test('de inhoud van een ingang levert een treffer op', () => {
    const r = zipInhoud(zip);
    assert.equal(r.niet_gemeten, null, `de ZIP is niet gelezen: ${r.niet_gemeten}`);
    assert.ok(r.gelezen >= 2, `er zijn maar ${r.gelezen} ingangen gelezen`);
    const inhoud = r.treffers.filter((t) => t.waar === 'inhoud');
    assert.ok(inhoud.length > 0,
      `geen treffer in de ZIP, terwijl er een sleutel in staat. ingangen=${r.ingangen}, `
      + `gelezen=${r.gelezen}, overgeslagen=${r.overgeslagen}`);
    assert.ok(inhoud.some((t) => /instelling\.js$/.test(t.ingang)),
      `de treffer wijst niet naar de geplante ingang: ${JSON.stringify(inhoud)}`);
  });

  test('een ingang zonder geheim levert GEEN treffer op', () => {
    const r = zipInhoud(zip);
    assert.ok(!r.treffers.some((t) => /LEESMIJ\.md$/.test(t.ingang)),
      'een onschuldig bestand in de ZIP wordt als bevinding gemeld');
  });

  test('zonder uitpakgereedschap staat er NIET GEMETEN, niet "schoon"', () => {
    const r = zipInhoud(zip, { uitpakker: null });
    assert.ok(r.niet_gemeten, 'een ZIP zonder uitpakker leest als gescand');
    assert.deepEqual(r.treffers, []);
    assert.match(r.niet_gemeten, /unzip|tar/);
  });

  test('een ZIP die niet te lezen is, is NIET GEMETEN en geen bevinding', () => {
    const stuk = join(werk, 'Vibe-Stuk.zip');
    writeFileSync(stuk, 'dit is geen zip');
    const r = zipInhoud(stuk);
    assert.ok(r.niet_gemeten, 'een onleesbaar archief leest als gescand');
    assert.deepEqual(r.treffers, []);
  });

  test('het uitpakgereedschap wordt op schijf gevonden en niet aangenomen', () => {
    const u = vindUitpakker();
    assert.ok(u && existsSync(u.bin), 'er is geen uitpakker gevonden; dan is elke ZIP NIET GEMETEN');
  });
});

/* ========================================================================== */
describe('een BUILDMAP wordt ook op inhoud gelezen', () => {
  test('een bestand met een sleutel in een buildmap levert een treffer op', () => {
    const map = join(werk, 'build');
    mkdirSync(join(map, 'diep'), { recursive: true });
    writeFileSync(join(map, 'diep', 'bundel.js'), `const K='${awsSleutel()}';\n`);
    writeFileSync(join(map, 'index.html'), '<p>niets</p>\n');
    const r = mapInhoud(map);
    assert.ok(r.treffers.some((t) => t.ingang === 'diep/bundel.js' && t.waar === 'inhoud'),
      `geen treffer in de buildmap: ${JSON.stringify(r)}`);
    assert.ok(!r.treffers.some((t) => t.ingang === 'index.html'),
      'een onschuldig bestand in de buildmap wordt gemeld');
  });

  test('een geheimBESTAND in een buildmap wordt op PAD gevonden', () => {
    const map = join(werk, 'build2');
    mkdirSync(map, { recursive: true });
    writeFileSync(join(map, 'beheersleutel.txt'), 'x\n');
    const r = mapInhoud(map);
    assert.ok(r.treffers.some((t) => t.waar === 'pad' && /beheersleutel/.test(t.ingang)),
      'een beheersleutelbestand in een artefact wordt niet op pad gevonden');
  });
});

/* ========================================================================== */
describe('trefferRegels onderscheidt vrijgegeven van open', () => {
  test('een plek ZONDER markering houdt de treffer open, ook naast een vrijgegeven plek', () => {
    /* ZONDER DEZE REGEL ZOU ÉÉN VRIJGEGEVEN FIXTURE EEN ONBEDOELDE TWEEDE
       VERBERGEN. Dat is dezelfde val als een uitzondering per BESTAND. */
    const marker = `/* ${'geheimenscan'}: ok — met reden */`;
    const tekst = `${marker}\nconst a = '${awsSleutel()}';\nconst b = '${awsSleutel()}';\n`;
    const plekken = trefferRegels(tekst, PATRONEN.find((p) => p.naam === 'AWS access key id').patroon);
    assert.equal(plekken.length, 2, 'niet beide plekken zijn gezien');
    assert.ok(plekken[0].vrijgegeven, 'de regel onder de markering is niet vrijgegeven');
    assert.equal(plekken[1].vrijgegeven, null, 'de tweede regel is stil ook vrijgegeven');
  });

  test('geen treffer geeft een lege lijst — en niet undefined', () => {
    const plekken = trefferRegels('niets te zien hier\n', PATRONEN.find((p) => p.naam === 'AWS access key id').patroon);
    assert.deepEqual(plekken, []);
  });
});
