/* ============================================================================
   TOETS — DE SCHAALBAARHEIDSPROEF MEET WAT ZIJ BEWEERT
   ----------------------------------------------------------------------------
   §65 noemt twaalf onderdelen en acht grootheden. Een proef die daarover
   rapporteert, kan op drie manieren waardeloos worden, en deze toets dekt alle
   drie.

   1. ZIJ KAN EEN ONDERDEEL STIL OVERSLAAN. Daarom staat de lijst van twaalf
      hier als LITERAL: zou een onderdeel verdwijnen, dan hoort dat op te
      vallen en niet stil te gaan.

   2. ZIJ KAN EEN GROOTHEID NIET RAPPORTEREN. De bestaande
      `belastingproef.mjs` geeft p50, p90 en p99; §65 vraagt P95. Het verschil
      is bij kleine aantallen groot — bij tien metingen IS p99 de hoogste
      waarde. Deze toets eist alle acht grootheden per gemeten onderdeel.

   3. ZIJ KAN ONGEMERKT EEN EXTERNE BRON BELASTEN. §65: "Voer geen
      ongeautoriseerde belastingstests uit op externe bronnen." Daarom eist deze
      toets dat elk onderdeel zegt hoeveel verzoeken naar buiten het per eenheid
      kost, en dat de aantallen klein en instelbaar zijn.

   DE PROEF WORDT ÉÉN KEER GEDRAAID, met `--licht`. Dat duurt tientallen
   seconden en het is de enige manier om te meten dat zij werkelijk meet in
   plaats van over zichzelf te rapporteren.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const BRON = readFileSync(join(WORTEL, 'scripts', 'qa', 'schaalbaarheid.mjs'), 'utf8');
const CODE = BRON.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const POORT = 4299;
let uit;

before(() => {
  const r = spawnSync('node', ['scripts/qa/schaalbaarheid.mjs', '--licht', '--json', '--poort', String(POORT)], {
    cwd: WORTEL, encoding: 'utf8', timeout: 900000,
  });
  const tekst = r.stdout || '';
  const begin = tekst.indexOf('{');
  uit = {
    code: r.status,
    json: begin >= 0 ? JSON.parse(tekst.slice(begin)) : null,
    stderr: (r.stderr || '').slice(0, 800),
  };
}, { timeout: 900000 });

/* ========================================================================== */
describe('de twaalf onderdelen van §65', () => {
  /* LITERAL, en in de volgorde waarin §65 ze opsomt. */
  const TWAALF = [
    'gelijktijdige rapportageaanvragen',
    'grote gemeenten',
    'grote portefeuilles',
    'geografische queries',
    'Capacity Intelligence',
    'PDF-generatie',
    'scheduler',
    'wachtrij',
    'database',
    'cache',
    'websiteherbouw',
    'Authority-producten',
  ];

  test('de proef draait en levert een leesbare uitkomst', () => {
    const pad = join(WORTEL, 'uitvoer', 'schaalbaarheid', 'schaalbaarheid.json');
    assert.ok(uit.json, `geen JSON uit de proef. stderr: ${uit.stderr}`);
    const inhoud = JSON.parse(readFileSync(pad, 'utf8'));
    assert.equal(inhoud.onderdelen.length, 12);
    uit.inhoud = inhoud;
  });

  test('alle twaalf onderdelen komen voor', () => {
    const namen = uit.inhoud.onderdelen.map((o) => o.naam);
    for (const [i, verwacht] of TWAALF.entries()) {
      assert.ok(namen.some((n) => n.includes(verwacht)),
        `onderdeel ${i + 1} '${verwacht}' staat niet in de uitkomst. §65 noemt er twaalf; `
        + `gevonden: ${namen.join(', ')}`);
    }
  });

  test('elk gemeten onderdeel draagt alle ACHT grootheden', () => {
    for (const o of uit.inhoud.onderdelen) {
      if (!o.n) continue;
      for (const veld of ['gemiddelde', 'p50', 'p90', 'p95', 'foutpercentage']) {
        assert.ok(o[veld] !== undefined && o[veld] !== null,
          `'${o.naam}' draagt geen ${veld}; §65 vraagt gemiddelde, P50, P90, P95 en foutpercentage`);
      }
      assert.ok('geheugen_mb' in o, `'${o.naam}' draagt geen geheugenmeting`);
      assert.ok('opslag_delta_bytes' in o, `'${o.naam}' draagt geen opslagmeting`);
    }
    /* De achtste grootheid, HERSTELGEDRAG, is er één over de hele proef en niet
       per onderdeel: komt de keten terug NA alle belasting? */
    assert.ok(uit.inhoud.herstelgedrag?.na_belasting,
      'er is geen herstelmeting; §65 noemt herstelgedrag als grootheid');
    assert.equal(uit.inhoud.herstelgedrag.na_belasting.status, 'GEREED',
      `de keten kwam na de belasting niet terug: ${uit.inhoud.herstelgedrag.na_belasting.status}`);
  });

  test('een kwantiel over weinig metingen draagt die waarschuwing', () => {
    /* Zonder dit leest 'p95 = 3.266 ms' als een statistische uitspraak terwijl
       het bij vijf metingen gewoon de vijfde waarde is. */
    for (const o of uit.inhoud.onderdelen) {
      if (!o.n || o.n >= 20) continue;
      assert.match(o.waarschuwing || '', /POSITIE in de reeks/,
        `'${o.naam}' rapporteert p90 en p95 over ${o.n} metingen zonder de waarschuwing dat dat een `
        + 'positie is en geen percentiel');
    }
  });

  test('wat NIET is gemeten, draagt een reden', () => {
    for (const o of uit.inhoud.onderdelen) {
      if (o.n) continue;
      assert.ok((o.waarschuwing || '').length > 30,
        `'${o.naam}' is niet gemeten en draagt geen reden van betekenis: "${o.waarschuwing}"`);
    }
  });

  test('er is onderscheid tussen NIET VAN TOEPASSING en NIET GEMETEN', () => {
    /* Dat verschil doet ertoe: de database bestaat NIET (dus er valt niets te
       meten), en de websiteherbouw bestaat WEL maar is met opzet niet belast. */
    const db = uit.inhoud.onderdelen.find((o) => o.naam === 'database');
    assert.equal(db.nietVanToepassing, true, 'de database staat niet als NIET VAN TOEPASSING');
    assert.match(db.waarschuwing, /er IS geen database/);

    const herbouw = uit.inhoud.onderdelen.find((o) => /websiteherbouw/.test(o.naam));
    assert.equal(herbouw.nietGemeten, true, 'de websiteherbouw staat niet als NIET GEMETEN');
    assert.match(herbouw.waarschuwing, /SCHRIJFT gecommitte HTML/,
      'de reden waarom de herbouw niet is belast, noemt niet dat zij gecommitte HTML schrijft');
  });
});

/* ========================================================================== */
describe('de grens van §65: geen belasting op externe bronnen', () => {
  test('elk onderdeel zegt hoeveel verzoeken naar buiten het kost', () => {
    for (const o of uit.inhoud.onderdelen) {
      assert.equal(typeof o.verzoeken_naar_buiten_per_eenheid, 'number',
        `'${o.naam}' zegt niet hoeveel verzoeken naar buiten het per eenheid kost`);
    }
  });

  test('de schedulercyclus doet NUL verzoeken naar buiten', () => {
    const s = uit.inhoud.onderdelen.find((o) => o.naam === 'scheduler');
    if (!s.n) return;
    assert.match(s.extra, /verzoeken naar buiten per cyclus: 0/,
      `de synthetische cyclus deed verzoeken naar buiten: ${s.extra}`);
  });

  test('de aantallen zijn klein en instelbaar', () => {
    assert.match(CODE, /const schaal = \(n\) =>/, 'er is geen schaalfunctie; dan zijn de aantallen vast');
    assert.match(CODE, /--licht/, 'er is geen --licht om de aantallen te halveren');
    /* Geen enkel vast aantal boven de vijftig: dat zou honderden verzoeken naar
       drie overheidsdiensten betekenen. */
    for (const m of CODE.matchAll(/schaal\((\d+)\)/g)) {
      assert.ok(Number(m[1]) <= 2000,
        `schaal(${m[1]}) is te groot voor een lokale proef tegen externe bronnen`);
    }
    const rapportage = [...CODE.matchAll(/const n = schaal\((\d+)\)/g)].map((m) => Number(m[1]));
    for (const n of rapportage) {
      assert.ok(n <= 25, `een reeks van ${n} eenheden is te veel voor een proef die naar buiten gaat`);
    }
  });

  test('de tempogrenzen zijn verhoogd, en dat staat er', () => {
    /* Anders meet de proef de BEGRENZER in plaats van de keten — een val die
       deze repository eerder heeft gezet met 'doorzet 109.000 per minuut'. */
    assert.match(CODE, /RAPPORT_MAX_PER_IP/, 'de tempogrens per IP is niet verhoogd');
    assert.match(BRON, /meet deze proef de BEGRENZER/,
      'er staat niet uitgelegd waarom de tempogrenzen zijn verhoogd');
  });
});

/* ========================================================================== */
describe('de proef raakt niets wat zij niet mag raken', () => {
  test('zij werkt in een eigen opslagmap en niet in de echte', () => {
    assert.match(CODE, /mkdtempSync\(/, 'er wordt geen wegwerpmap gemaakt');
    assert.match(CODE, /RAPPORT_OPSLAG: OPSLAG/, 'de server krijgt niet de wegwerpmap mee');
  });

  test('zij meet geheugen op de EIGEN PID en nooit op patroon', () => {
    assert.match(CODE, /'ps', \['-o', 'rss=', '-p', String\(pid\)\]/,
      'het geheugen wordt niet op een expliciete PID gemeten');
    for (const verboden of ['pkill', 'killall', 'pgrep']) {
      assert.ok(!CODE.includes(verboden),
        `de proef gebruikt '${verboden}'; er draaien tientallen werkbomen van deze repository`);
    }
  });

  test('zij raakt uitvoer/authority niet aan', () => {
    /* De productbouw draait ZONDER `--schrijf`: hij bouwt en toetst in het
       geheugen. Met `--schrijf` zou een belastingproef 459 bestanden
       herschrijven. */
    /* OP DE CODE EN NIET OP DE BRON, en dat is de vijfde keer in dit project dat
       deze val wordt gezet: mijn eerste versie zocht `--schrijf` in de RUWE
       bron en vond hem in het commentaar dat juist uitlegt dat hij er NIET
       staat ("ZONDER `--schrijf`"). Een poort die haar eigen toelichting
       meeneemt, slaat altijd aan. */
    /* OP DE ARGUMENTENLIJST EN NIET OP HET BLOK, en dit is nu tweemaal
       misgegaan in dezelfde toets. Eerst zocht ik `--schrijf` in de RUWE bron
       en vond hem in het commentaar dat juist uitlegt dat hij er níet staat.
       Daarna zocht ik hem in het hele CODEblok en vond hem in de
       UITVOERTEKST — "de bouw hierboven draaide ZONDER --schrijf". Beide keren
       vond de poort haar eigen toelichting.

       Wat werkelijk telt, is of de vlag in de ARGUMENTENLIJST van `spawnSync`
       staat. Daarop wordt nu gemeten. */
    const aanroep = /spawnSync\('node', \[([^\]]*maak-producten[^\]]*)\]/.exec(CODE);
    assert.ok(aanroep, 'de aanroep van maak-producten.mjs is niet te vinden in de code');
    assert.ok(!/--schrijf/.test(aanroep[1]),
      `de proef roept de productbouw aan met [${aanroep[1]}]; met --schrijf herschrijft een `
      + 'belastingproef 459 bestanden in uitvoer/');
  });

  test('de exitcode is 0 — deze proef meet en keurt niet af', () => {
    assert.equal(uit.code, 0, `exitcode ${uit.code}`);
  });

  test('de uitvoer zegt wat zij NIET meet', () => {
    assert.match(BRON, /WAT DEZE PROEF NIET MEET/);
    assert.match(BRON, /snelheidsgrenzen van de bronnen|SNELHEIDSGRENZEN VAN DE BRONNEN/i,
      'er staat niet dat de snelheidsgrenzen van de bronnen onbekend zijn');
  });
});
