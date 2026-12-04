/* ============================================================================
   TOETS — §56 IS EEN REGISTER EN GEEN ETIKET, EN TWEE POORTEN ZIJN STRAKKER
   ----------------------------------------------------------------------------
   DRIE GEMETEN GATEN IN `scripts/start.mjs`, en zij hebben dezelfde vorm: de
   procedure zei iets dat zij niet deed.

   1 · §56 BESTOND ALLEEN ALS ETIKET. `const FASE = { A: '…', B: '…' }` — vier
       regels tekst die in de uitvoer werden meegedragen. De paragraaf vraagt
       "Maak iedere fase zelfstandig activeerbaar waar architectonisch
       mogelijk"; er was geen register met de §56-onderdelen per fase, geen
       opgave van waarmee een fase te activeren is, en geen manier om één fase
       apart na te meten. De tweede helft van §56 — de degradatie-eis — WAS
       gebouwd, in `scripts/rapport/integratiebeheer.mjs`; dit was dus een half
       gat.

   2 · DE POORT VAN PORTFOLIO INTELLIGENCE TELDE EEN WEIGERING ALS ONTSLUITING.
       `const ontsloten = [200, 400, 422].includes(route.status)` over een
       droogloop. 422 is de weigering van die route zelf, 400 die van
       `express.json()` ervoor, en de droogloop verwerkt geen enkel pand.

   3 · DE POORT VAN COMMERCIAL INTELLIGENCE MAT DE PUBLIEKE VRAGENLIJST.
       `n > 0` over maximaal vier formuliervragen, terwijl het commentaar
       erboven beloofde dat ook de kwalificatie-uitkomst en de leadtoewijzing
       werden gemeten.

   DE NOEMER KOMT UIT DE OPDRACHT. De §56-onderdelen worden hier uit
   `01-opdracht-final-completion.md` gesneden en op het register gelegd. Een
   tweede exemplaar in dit bestand zou met het register kunnen uiteenlopen
   zonder dat iets rood wordt — dezelfde opzet als `PARAGRAAF_60` in de
   herstelproef.

   DEZE BUNDEL START ÉÉN SERVER, voor de fasedoorsnede. `--fase A` vraagt de
   drie proefrapportages niet (`vraagt_rapportages: false`) en is daarmee in
   seconden na te meten; dat is precies de eigenschap die "zelfstandig
   activeerbaar" betekent. De poorten 10 en 13 worden op de VOLLEDIGE nameting
   van `scripts/test/startprocedure.test.mjs` gemeten; hier worden hun
   BESLISREGELS gemeten, want een bewijsregel die 400 als ontsluiting telt, is
   een eigenschap van de code en niet van een run.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { FASEREGISTER } from '../start.mjs';
import { zonderCommentaar } from '../qa/statisch.mjs';

const WORTEL = resolve(import.meta.dirname, '..', '..');
const BRON = readFileSync(join(WORTEL, 'scripts', 'start.mjs'), 'utf8');
/* ELKE REGEL OP CODE GAAT OVER CODE. `zonderCommentaar()` haalt het
   commentaar eruit; zonder die stap zou de koptekst van dit bestand én die van
   `start.mjs` elke patroonregel hieronder laten slagen of falen op PROZA.
   Dat is in deze repository negen keer gebeurd. */
const CODE = zonderCommentaar(BRON);

/* Een poort die geen andere bundel gebruikt; vast, zodat een rode uitslag
   reproduceerbaar is. `startprocedure.test.mjs` gebruikt 4297. */
const POORT = 4298;

/* ----------------------------------------------------------------------------
   DE §56-ONDERDELEN UIT DE OPDRACHT ZELF
-------------------------------------------------------------------------- */
function paragraaf56() {
  const regels = readFileSync(
    join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md'), 'utf8',
  ).split('\n');
  const start = regels.findIndex((r) => /^##\s*56\./.test(r));
  assert.notEqual(start, -1, 'paragraaf 56 staat niet in de opdracht; dan is er geen noemer');
  const rest = regels.slice(start + 1);
  const eind = rest.findIndex((r) => /^##\s/.test(r));
  const blok = eind === -1 ? rest : rest.slice(0, eind);

  const uit = {};
  let huidig = null;
  for (const r of blok) {
    const kop = /^Fase\s+([ABCD]):/.exec(r.trim());
    if (kop) { huidig = kop[1]; uit[huidig] = []; continue; }
    const punt = /^-\s+(.+?)\.?\s*$/.exec(r);
    if (punt && huidig) uit[huidig].push(punt[1].trim());
  }
  return uit;
}

/* ==========================================================================
   1 · HET REGISTER BESTAAT EN KOMT UIT DE OPDRACHT
   ========================================================================== */
describe('het faseregister van §56', () => {
  const uitOpdracht = paragraaf56();

  test('de opdracht levert vier fasen met onderdelen op', () => {
    assert.deepEqual(Object.keys(uitOpdracht).sort(), ['A', 'B', 'C', 'D']);
    for (const [letter, punten] of Object.entries(uitOpdracht)) {
      assert.ok(punten.length >= 4,
        `§56 fase ${letter} levert ${punten.length} punten; dan is de snede uit de opdracht mis`);
    }
  });

  test('het register draagt precies de vier fasen van §56', () => {
    assert.deepEqual(Object.keys(FASEREGISTER).sort(), ['A', 'B', 'C', 'D'],
      'het faseregister kent andere fasen dan §56');
  });

  test('elk §56-onderdeel staat LETTERLIJK in het register, bij zijn eigen fase', () => {
    /* Dit is de kern. Een register dat de punten herformuleert, is een tweede
       lijst en loopt uiteen zodra de opdracht verandert. */
    for (const [letter, punten] of Object.entries(uitOpdracht)) {
      const inRegister = FASEREGISTER[letter].onderdelen;
      const ontbreekt = punten.filter((p) => !inRegister.includes(p));
      assert.deepEqual(ontbreekt, [],
        `fase ${letter} van §56 noemt deze onderdelen en het register niet: ${ontbreekt.join(' | ')}`);
      const onbekend = inRegister.filter((p) => !punten.includes(p));
      assert.deepEqual(onbekend, [],
        `het register van fase ${letter} draagt onderdelen die §56 niet noemt: ${onbekend.join(' | ')}`);
    }
  });

  test('elke fase noemt waarmee zij te activeren is, of waarom dat niet kan', () => {
    for (const f of Object.values(FASEREGISTER)) {
      assert.ok(typeof f.activeerbaar_via === 'string' && f.activeerbaar_via.length > 40,
        `fase ${f.letter} noemt geen schakelaar; "zelfstandig activeerbaar" is dan een etiket`);
      assert.equal(typeof f.zelfstandig, 'boolean',
        `fase ${f.letter} zegt niet of zij zelfstandig is`);
      if (f.zelfstandig === false) {
        /* §56 zegt "waar architectonisch mogelijk". Een fase die het NIET is,
           moet dat met de reden zeggen — anders leest het register als een
           afdwinging die er niet is. */
        assert.ok(typeof f.niet_zelfstandig_omdat === 'string' && f.niet_zelfstandig_omdat.length > 40,
          `fase ${f.letter} staat op niet-zelfstandig zonder reden`);
      }
    }
  });

  test('ten minste één fase staat op niet-zelfstandig, en ten minste één op zelfstandig', () => {
    /* Zonder beide gevallen meet de regel hierboven niets: een register waarin
       alles `true` is, of alles `false`, laat de reden-eis nooit afgaan. */
    const w = Object.values(FASEREGISTER).map((f) => f.zelfstandig);
    assert.ok(w.includes(true), 'geen enkele fase is zelfstandig activeerbaar');
    assert.ok(w.includes(false),
      'elke fase staat op zelfstandig; dan is de reden-eis hierboven nooit gemeten en is de kans '
      + 'groot dat het register een afdwinging belooft die er niet is');
  });
});

/* ==========================================================================
   2 · DE §73-METINGEN ZIJN VERDEELD, ÉÉNMAAL, EN NIET TWEEMAAL ANDERS
   ========================================================================== */
describe('de metingen per fase', () => {
  /* De tweede bron van waarheid: elke `voeg(nr, naam, fase, …)` draagt zelf
     een faseletter. Die twee MOETEN gelijk zijn — en dat is precies het soort
     dubbele sleutel dat in dit project 21 requirementblokken heeft gekost. */
  const uitVoeg = [...CODE.matchAll(/voeg\(\s*(\d+)\s*,\s*(['"])(.*?)\2\s*,\s*'([ABCD])'/g)]
    .map((m) => ({ nr: Number(m[1]), naam: m[3], fase: m[4] }));
  const uitTabel = [...CODE.matchAll(/\[\s*(\d+)\s*,\s*'([^']+)'\s*,\s*'([ABCD])'\s*,/g)]
    .map((m) => ({ nr: Number(m[1]), naam: m[2], fase: m[3] }));
  const alle = [...uitVoeg, ...uitTabel];

  test('er zijn metingen gevonden in de bron', () => {
    assert.ok(alle.length >= 19,
      `${alle.length} metingen uit de bron gelezen (${uitVoeg.length} via voeg(), `
      + `${uitTabel.length} via de intelligencetabel); §73 noemt negentien onderdelen. `
      + 'Een patroon dat nul keer treft, meet niets.');
  });

  test('het register en de bron wijzen elke meting aan DEZELFDE fase toe', () => {
    for (const m of alle) {
      const volgensRegister = Object.values(FASEREGISTER)
        .filter((f) => f.metingen.includes(m.nr))
        .map((f) => f.letter);
      assert.deepEqual(volgensRegister, [m.fase],
        `meting ${m.nr} (${m.naam}) staat in de bron op fase '${m.fase}' en in het register op `
        + `${volgensRegister.length ? volgensRegister.join('+') : 'GEEN ENKELE FASE'}. Twee lijsten `
        + 'die hetzelfde beweren, lopen uiteen zodra er een meting bijkomt.');
    }
  });

  test('geen metingnummer staat in twee fasen, en elk nummer uit de bron staat erin', () => {
    const gezien = new Map();
    for (const f of Object.values(FASEREGISTER)) {
      for (const nr of f.metingen) {
        assert.ok(!gezien.has(nr),
          `meting ${nr} staat in fase ${gezien.get(nr)} EN in fase ${f.letter}`);
        gezien.set(nr, f.letter);
      }
    }
    const uitBron = new Set(alle.map((m) => m.nr));
    const ongedekt = [...uitBron].filter((nr) => !gezien.has(nr)).sort((a, b) => a - b);
    assert.deepEqual(ongedekt, [],
      `deze metingen uit de bron hangen aan geen enkele fase: ${ongedekt.join(', ')}`);
  });
});

/* ==========================================================================
   3 · ÉÉN FASE IS APART TE DRAAIEN — DE MEETBARE KANT VAN "ACTIVEERBAAR"
   ========================================================================== */
describe('--fase draait één fase en niet de andere drie', () => {
  let faseA;
  let onbekend;

  before(() => {
    /* Fase A vraagt de drie proefrapportages niet, en dat is geen detail: een
       fase die alleen na te meten is door de Report Engine mee te draaien, is
       niet zelfstandig te valideren. */
    assert.equal(FASEREGISTER.A.vraagt_rapportages, false,
      'fase A vraagt wél rapportages; dan is deze doorsnede geen snelle validatie meer');
    const r = spawnSync('node', [
      'scripts/start.mjs', '--controleer', '--json', '--fase', 'A', '--poort', String(POORT),
    ], { cwd: WORTEL, encoding: 'utf8', timeout: 600000 });
    const tekst = r.stdout || '';
    const begin = tekst.indexOf('{');
    faseA = {
      code: r.status,
      json: begin >= 0 ? JSON.parse(tekst.slice(begin)) : null,
      stderr: (r.stderr || '').slice(0, 600),
    };
    onbekend = spawnSync('node', ['scripts/start.mjs', '--fase', 'Z', '--json'], {
      cwd: WORTEL, encoding: 'utf8', timeout: 120000,
    });
  }, { timeout: 700000 });

  test('de doorsnede levert een uitkomst op', () => {
    assert.ok(faseA.json, `geen JSON uit --fase A; exit ${faseA.code}, stderr: ${faseA.stderr}`);
    assert.equal(faseA.code, 0, `exitcode ${faseA.code}`);
  });

  test('zij meet PRECIES de metingen van fase A', () => {
    const gemeten = faseA.json.metingen.map((m) => m.nr).sort((a, b) => a - b);
    assert.deepEqual(gemeten, [...FASEREGISTER.A.metingen].sort((a, b) => a - b),
      `--fase A meet ${gemeten.join(', ')} en het register noemt `
      + `${FASEREGISTER.A.metingen.join(', ')}`);
    for (const m of faseA.json.metingen) {
      assert.equal(m.fase, 'A', `meting ${m.nr} (${m.naam}) hoort niet bij fase A`);
    }
  });

  test('en de metingen van de andere fasen komen er NIET in voor', () => {
    /* De omgekeerde kant, en zij is de eigenlijke eis: een vlag die alles
       blijft draaien en achteraf filtert, levert geen zelfstandige fase op. */
    const gemeten = new Set(faseA.json.metingen.map((m) => m.nr));
    for (const letter of ['B', 'C', 'D']) {
      const lek = FASEREGISTER[letter].metingen.filter((nr) => gemeten.has(nr));
      assert.deepEqual(lek, [], `--fase A meet ook metingen van fase ${letter}: ${lek.join(', ')}`);
    }
  });

  test('zonder --fase worden alle negentien gemeten — de standaard verandert niet', () => {
    /* Een schakelaar die het gedrag ZONDER vlag verandert, breekt elke
       bestaande aanroep. Dit wordt niet nog eens gedraaid: het aantal volgt
       uit het register, en `startprocedure.test.mjs` meet de volle run. */
    const totaal = Object.values(FASEREGISTER).reduce((n, f) => n + f.metingen.length, 0);
    assert.equal(totaal, 19,
      `de vier fasen dekken samen ${totaal} metingen; §73 noemt negentien onderdelen`);
    assert.match(CODE, /const inFase = \(nr\) => \{\s*if \(!FASEKEUZE\) return true;/,
      'zonder fasekeuze wordt niet meer alles gemeten');
  });

  test('een onbekende fase wordt geweigerd en niet stil genegeerd', () => {
    /* `--fase Z` mag niet als "alle fasen" lezen. Een vlag met een typefout
       die stil alles draait, is erger dan geen vlag: de lezer denkt dat hij
       één fase heeft gemeten. */
    assert.notEqual(onbekend.status, 0, `--fase Z gaf exitcode ${onbekend.status}`);
    assert.match(`${onbekend.stderr || ''}${onbekend.stdout || ''}`, /geen fase uit §56/,
      'de weigering noemt niet dat Z geen fase uit §56 is');
  });
});

/* ==========================================================================
   4 · DE TWEE POORTEN DIE EEN WEIGERING ALS ONTSLUITING TELDEN
   ========================================================================== */
describe('de beslisregel van onderdeel 10 · Portfolio Intelligence', () => {
  test('400 telt niet meer als bewijs van ontsluiting', () => {
    assert.ok(!/\[\s*200\s*,\s*400\s*,\s*422\s*\]/.test(CODE),
      'de poort telt HTTP 400 nog als ontsluiting. 400 komt van express.json() vóór de router: '
      + 'een lichaam dat geen geldige JSON is, zou de laag dan ONTSLOTEN maken.');
  });

  test('de poort POST een echte objectlijst als text/csv', () => {
    /* De droogloop verwerkt geen enkel pand; zij zegt alleen wat de route AAN
       zou nemen. Een poort die daarop DRAAIT zet, meet de advertentie. */
    assert.match(CODE, /portefeuille-voorbeeld\.csv/,
      'de poort gebruikt de voorbeeldobjectlijst niet; dan gaat er geen pand door de verwerking');
    assert.match(CODE, /'content-type':\s*'text\/csv'/,
      "de lijst wordt niet als text/csv verzonden. Gemeten: api/server.js zet express.json op 8 kB "
      + 'en het voorbeeldbestand is groter; op de JSON-weg komt een echte lijst er nooit door.');
  });

  test('DRAAIT vraagt een verwerkte lijst en niet alleen een statuscode', () => {
    assert.match(CODE, /const verwerkt = lijst\.status === 200 && panden > 0;/,
      'de stand hangt niet aan het aantal verwerkte panden');
    assert.match(CODE, /voeg\(10, 'Portfolio Intelligence', 'C',\s*\n?\s*verwerkt \?/,
      'onderdeel 10 leest zijn stand niet uit `verwerkt`');
  });
});

describe('de beslisregel van onderdeel 13 · Commercial Intelligence', () => {
  test('de stand hangt niet meer alleen aan het aantal publieke vragen', () => {
    assert.ok(!/voeg\(13, 'Commercial Intelligence', 'C',\s*\n?\s*n > 0 \?/.test(CODE),
      'onderdeel 13 leest zijn stand nog uit `n > 0` — het aantal publieke formuliervragen. Dat '
      + 'zijn maximaal vier vragen (MAX_VRAGEN) en zij zeggen niets over de keten.');
  });

  test('de kwalificatie-uitkomst wordt uit de INTERNE weg gelezen', () => {
    assert.match(CODE, /rapportages\.pand\.intern\?\.aanvraag\?\.kwalificatie/,
      'de interne kwalificatie-uitkomst wordt niet gelezen; het commentaar beloofde dat wel');
    assert.match(CODE, /const doorgegeven =/,
      'er is geen meting of de antwoorden door de keten komen');
  });

  test('de antwoorden worden bij de route OPGEHAALD en niet in dit script verzonnen', () => {
    /* VALKUIL 3. Een eigen sleutellijst zou een vraag kunnen dragen die
       `schoonKwalificatie()` stil weggooit; dan meet de koppeling een veld dat
       nooit aankomt. */
    assert.match(CODE, /async function kwalificatieantwoorden/,
      'de antwoorden komen niet uit de route die de vragen stelt');
    assert.match(CODE, /\/api\/public\/site\/kwalificatie\?type=/,
      'de vragenlijst wordt niet voor dit vastgoedtype opgevraagd');
  });

  test('de leadtoewijzing wordt gemeten en niet gemuteerd', () => {
    assert.match(CODE, /'\/api\/intern\/beheer\/niveaus'/,
      'het interne niveau-overzicht wordt niet opgevraagd; de leadtoewijzing blijft ongemeten');
    assert.match(CODE, /Object\.hasOwn\(eigen, 'toegewezen_aan'\)/,
      'er wordt niet gemeten of het dossier het veld toegewezen_aan draagt');
    /* En een nameting MUTEERT NIET. `/verzet` zou een dossier toewijzen, en
       bij een meegegeven RAPPORT_OPSLAG is dat een echt dossier. */
    assert.ok(!/\/verzet/.test(CODE),
      'de nameting roept /verzet aan; dan muteert een meting een dossier');
  });
});
