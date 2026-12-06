/* ============================================================================
   TOETS — DE ONAFHANKELIJKE HERKEURING MEET WERKELIJK IETS
   ----------------------------------------------------------------------------
     node --test scripts/release/test/herkeuring.test.mjs

   WAT HIER WORDT GEMETEN, EN WAT MET OPZET NIET.

   NIET: of de boom van déze werkboom schoon is. Dat is een uitkomst van de
   dag en geen eigenschap van de module; een toets die haar vastlegt, wordt
   rood zodra iemand een bestand toevoegt en zegt dan niets over de poort.
   NERGENS in deze bundel staat een boomhash, een commit-sha of een
   bestandsaantal van deze werkboom.

   WEL: dat elke detector BEIDE uitslagen kan geven. Een detector die op de
   echte boom SCHOON zegt, heeft daarmee niet bewezen dat zij een bevinding
   zou zien — en dat is in deze repository zes keer de reden geweest dat een
   poort groen stond op niets. Elke detector krijgt daarom een gevulde en een
   lege context.

   EN: dat de drietalligheid echt is. `null` moet NIET GEMETEN betekenen en
   nooit als SCHOON doorwerken in het eindoordeel.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, rmSync, writeFileSync, mkdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DETECTOREN, postenUitOpdracht, postsleutel, meetParagraaf17,
  sluitModulegraaf, kruis, OPERATIONELE_DOCUMENTEN, herkeur,
  pandadressenUitHistorie, beheersleutelUitHistorie,
} from '../herkeuring.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/* --------------------------------------------------------------------------
   EEN LEGE CONTEXT, zodat elke detector zonder bevinding kan draaien.
-------------------------------------------------------------------------- */
const LEEG = {
  commit: '0'.repeat(40),
  map: null,
  bestanden: [],
  boompaden: [],
  sleutel: { ok: false, waarom: 'niet gelezen in deze toets' },
  adressen: { ok: false, waarom: 'niet gelezen in deze toets' },
  voorouders: {
    ok: true,
    lezingen: [{ weg: 'a', aantal: 1 }, { weg: 'b', aantal: 1 }, { weg: 'c', aantal: 1 }],
    keten: ['0'.repeat(40)],
    voorouderVondsten: [],
    niet_gemeten: null,
  },
  eigenDomeinen: ['vibeenergy.nl'],
  uitslagenPerPost: {},
};

const met = (extra) => ({ ...LEEG, ...extra });

/* ==========================================================================
   1 · DE TWAALF POSTEN KOMEN UIT DE OPDRACHT EN NIET UIT DEZE MODULE
   ========================================================================== */
describe('1 · de posten van §4 worden GELEZEN', () => {
  test('de lijst komt uit de opdracht en is niet leeg', () => {
    const posten = postenUitOpdracht();
    assert.ok(Array.isArray(posten), 'de posten van §4 zijn niet gelezen');
    /* GEEN VASTGEPIND AANTAL. De eigenschap is dat er een lijst IS en dat zij
       de vorm van een opsomming heeft; het getal staat in de uitvoer. */
    assert.ok(posten.length >= 5, `${posten.length} post(en) gelezen — te weinig om iets te meten`);
    for (const p of posten) assert.ok(p.length > 2, `een post zonder inhoud: ${JSON.stringify(p)}`);
  });

  test('een ontbrekende opdracht geeft null en niet een nagemaakte lijst', () => {
    assert.equal(postenUitOpdracht(join(tmpdir(), 'bestaat-niet-xyz.md')), null);
  });

  test('ELKE gelezen post heeft een detector — anders valt zij stil weg', () => {
    /* DIT IS DE CONTROLE OP DEZE MODULE ZELF. Komt er een post bij in de
       opdracht, dan hoort de herkeuring dat te MELDEN en niet stil over te
       slaan. De runtime meldt hem als ONGEDEKT; deze toets legt vast dat de
       detectortabel vandaag volledig is. */
    const posten = postenUitOpdracht();
    const zonder = posten.filter((p) => !DETECTOREN[postsleutel(p)]);
    assert.deepEqual(zonder, [],
      'deze posten van §4 hebben geen detector. Bouw er een, of laat haar met zoveel woorden '
      + 'NIET GEMETEN zijn — stil overslaan mag niet.');
  });

  test('de sleutel verandert niet door een telwoord of een lidwoord', () => {
    /* HET AANTAL IS GEEN DEEL VAN DE EIS. Zou de opdracht ooit "De 31
       aangetroffen pandadressen" schrijven, dan hoort dezelfde detector te
       blijven werken. Dat is les B: pin geen aantal. */
    assert.equal(postsleutel('De 26 aangetroffen pandadressen'), postsleutel('De pandadressen'));
    assert.equal(postsleutel('De 31 aangetroffen pandadressen'), postsleutel('pandadressen'));
    assert.equal(postsleutel('Volledige Git-voorouderhistorie'), 'git-voorouderhistorie');
  });
});

/* ==========================================================================
   2 · ELKE DETECTOR KAN BEIDE UITSLAGEN GEVEN
   ========================================================================== */
describe('2 · elke detector kan een bevinding melden — de tegenproef', () => {
  test('beheersleutel: de waarde in de boom is een BEVINDING, eruit is SCHOON', () => {
    const waarde = 'PROEFSLEUTEL-die-nergens-op-past-1234567890';
    const vuil = DETECTOREN.beheersleutel(met({
      sleutel: { ok: true, waarde, tekens: waarde.length },
      bestanden: [{ pad: 'iets.js', tekst: `const x = '${waarde}';` }],
    }));
    const schoon = DETECTOREN.beheersleutel(met({
      sleutel: { ok: true, waarde, tekens: waarde.length },
      bestanden: [{ pad: 'iets.js', tekst: 'const x = 1;' }],
    }));
    assert.equal(vuil.uitslag, false, 'de sleutel stond in de boom en werd niet gezien');
    assert.deepEqual(vuil.details, ['iets.js']);
    assert.equal(schoon.uitslag, true);
    /* EN DE WAARDE STAAT NERGENS IN DE UITVOER. Een melding die het geheim
       citeert om het te melden, is zelf de blootstelling. */
    assert.ok(!JSON.stringify(vuil).includes(waarde),
      'de melding draagt de waarde van het geheim');
  });

  test('beheersleutel: een onleesbare blob is NIET GEMETEN en niet SCHOON', () => {
    const r = DETECTOREN.beheersleutel(met({ sleutel: { ok: false, waarom: 'blob weg' } }));
    assert.equal(r.uitslag, null, 'een afwezige meting las als een schone uitslag');
  });

  test('pandadressen: alleen een adres MET huisnummertoevoeging is een bevinding', () => {
    const adressen = {
      ok: true,
      regels: 26,
      voorkomens: 24,
      onderscheiden: 9,
      adressen: ['Havenstraat 7B-1', 'Kerkstraat 1'],
      met_toevoeging: ['Havenstraat 7B-1'],
      zonder_toevoeging: ['Kerkstraat 1'],
    };
    const metToevoeging = DETECTOREN.pandadressen(met({
      adressen, bestanden: [{ pad: 'a.mjs', tekst: 'titel: "Havenstraat 7B-1"' }],
    }));
    assert.equal(metToevoeging.uitslag, false);
    assert.match(metToevoeging.details[0], /Havenstraat 7B-1/);

    /* HET KALE ADRES IS GETELD EN GEEN BEVINDING — en dat is geen slordigheid
       maar het criterium van V12 zelf. `Kerkstraat 1` is het kanonieke
       proefadres van deze repository; zou het een bevinding zijn, dan is deze
       post een ruisgenerator en kijkt niemand meer naar de echte. */
    const alleenKaal = DETECTOREN.pandadressen(met({
      adressen, bestanden: [{ pad: 'a.mjs', tekst: 'adres: "Kerkstraat 1"' }],
    }));
    assert.equal(alleenKaal.uitslag, true);
    assert.match(alleenKaal.meting, /GETELD en geen bevinding/);
    assert.match(alleenKaal.meting, /1 kale over 1 bestand/);
  });

  test('persoonsgegevens: een RECORD is een bevinding, een los e-mailadres niet', () => {
    /* DE EERSTE VERSIE VAN DEZE DETECTOR MELDDE ELK VREEMD E-MAILDOMEIN en
       gaf er dertig, waaronder de auteur van een geminificeerde vendorbundel.
       Deze twee gevallen leggen het onderscheid vast dat die ruis wegneemt. */
    const record = DETECTOREN.persoonsgegevens(met({
      bestanden: [{
        pad: 'opslag/aanvraag.json',
        tekst: JSON.stringify({ aanvraag: { email: 'jan@klant.nl', adres: 'Dorpsstraat 12' } }),
      }],
    }));
    assert.equal(record.uitslag, false, 'een bewaarde aanvraag werd niet gezien');
    assert.match(record.details[0], /opslag\/aanvraag\.json/);

    const losAdres = DETECTOREN.persoonsgegevens(met({
      bestanden: [{ pad: 'bundel.js', tekst: '/* auteur: iemand@eenbibliotheek.com */' }],
    }));
    assert.equal(losAdres.uitslag, true, 'een los e-mailadres werd als persoonsgegeven gemeld');
    assert.match(losAdres.meting, /GETELD en geen uitslag/);
  });

  test('prijsconfiguratie: een geldig prijsregister is een bevinding, andere JSON niet', () => {
    const register = {
      versie: 'proef-1',
      posten: [{
        sleutel: 'pv_per_kwp',
        omschrijving: 'pv',
        eenheid: 'EUR/kWp',
        zichtbaarheid: 'INTERN',
        status: 'ONTBREEKT',
        versie: null,
        geldig_van: null,
        geldig_tot: null,
        waarde: null,
        goedgekeurd_door: null,
      }],
    };
    const vuil = DETECTOREN['interne-prijsconfiguratie'](met({
      bestanden: [{ pad: 'ergens/anders.json', tekst: JSON.stringify(register) }],
    }));
    assert.equal(vuil.uitslag, false,
      'een prijsregister onder een andere naam kwam door de poort — dat is precies wat een '
      + 'padregel zou missen');
    assert.equal(vuil.details[0].pad, 'ergens/anders.json');

    const schoon = DETECTOREN['interne-prijsconfiguratie'](met({
      bestanden: [{ pad: 'data/geo/bron.json', tekst: '{"versie":"1","bronnen":[]}' }],
    }));
    assert.equal(schoon.uitslag, true);
  });

  test('onderzoeksdossiers: de VORM van een directieopdracht, niet het woord', () => {
    const opdracht = '# TITEL\n\n## 4. A2 — Veilige productie-release\n\n# DEEL B — IETS\n';
    const vuil = DETECTOREN['vertrouwelijke-onderzoeksdossiers'](met({
      bestanden: [{ pad: 'ergens/stuk.md', tekst: opdracht }],
    }));
    assert.equal(vuil.uitslag, false);

    /* EEN BESTAND DAT EROVER SCHRIJFT is geen opdracht. Zou deze detector op
       het woord meten, dan zou elke poort die de opdracht toelicht zichzelf
       rood maken — in deze boom zes keer de oorzaak van een valse groene of
       rode uitslag. */
    const erover = DETECTOREN['vertrouwelijke-onderzoeksdossiers'](met({
      bestanden: [{ pad: 'scripts/release/iets.mjs', tekst: '/* §4 (A2) vraagt een directieopdracht te controleren. */' }],
    }));
    assert.equal(erover.uitslag, true, 'een bestand dat over de opdracht schrijft werd als opdracht gemeld');
  });

  test('buildartefacten: een MEEGELEVERDE bronkaart is een bevinding, een verwijzing niet', () => {
    const meegeleverd = DETECTOREN.buildartefacten(met({
      boompaden: ['app.js', 'app.js.map'],
      bestanden: [{ pad: 'app.js', tekst: '//# sourceMappingURL=app.js.map\n' }],
    }));
    assert.equal(meegeleverd.uitslag, false);

    /* DE PUBLIEKE WEBSITE BESTAAT UIT GEBOUWDE MIDDELEN. Een verwijzing naar
       een kaart die NIET is meegeleverd is een 404 in een
       ontwikkelaarsvenster en geen blootstelling; mijn eerste versie meldde
       er één van de echte boom als bevinding. */
    const alleenVerwijzing = DETECTOREN.buildartefacten(met({
      boompaden: ['app.js'],
      bestanden: [{ pad: 'app.js', tekst: '//# sourceMappingURL=app.js.map\n' }],
    }));
    assert.equal(alleenVerwijzing.uitslag, true);

    const nodeModules = DETECTOREN.buildartefacten(met({
      boompaden: ['api/node_modules/express/index.js'], bestanden: [],
    }));
    assert.equal(nodeModules.uitslag, false);
  });

  test('configuratiebestanden: een GEVULDE geheimsleutel wel, een getal niet', () => {
    const gevuld = DETECTOREN.configuratiebestanden(met({
      bestanden: [{ pad: '.env.iets', tekst: 'A=1\nB=2\nAPI_TOKEN=abcdefghijklmnop\n' }],
    }));
    assert.equal(gevuld.uitslag, false);

    /* DE TWEE VALSE MELDINGEN DIE secretaudit.mjs ZELF HEEFT GEMETEN: een
       zuiver numerieke waarde achter een sleutelnaam met TOKEN erin, en een
       lege waarde in een template. */
    const numeriek = DETECTOREN.configuratiebestanden(met({
      bestanden: [{ pad: '.env.voorbeeld', tekst: 'A=1\nB=2\nINTEL_AI_MAX_TOKENS_UIT=4096\n' }],
    }));
    assert.equal(numeriek.uitslag, true, 'een getal werd als geheim gemeld');

    const leeg = DETECTOREN.configuratiebestanden(met({
      bestanden: [{ pad: '.env.voorbeeld', tekst: 'A=\nB=\nRESEND_API_KEY=\n' }],
    }));
    assert.equal(leeg.uitslag, true, 'een lege waarde werd als geheim gemeld');
  });

  test('logs: een logbestand wel, een document met één datumregel niet', () => {
    const logregels = Array.from({ length: 30 }, (_, i) => `2026-12-05 10:0${i % 10}:00 iets gebeurde`);
    const log = DETECTOREN.logs(met({
      bestanden: [{ pad: 'ergens.txt', tekst: logregels.join('\n') }],
    }));
    assert.equal(log.uitslag, false);

    const document = DETECTOREN.logs(met({
      bestanden: [{
        pad: 'docs/iets.md',
        tekst: ['2026-12-05 10:00:00 gemeten', ...Array.from({ length: 29 }, () => 'gewone prozaregel')].join('\n'),
      }],
    }));
    assert.equal(document.uitslag, true, 'één datumregel maakte een document een logbestand');
  });

  test('voorouderhistorie: drie lezingen die ONEENS zijn, is een bevinding', () => {
    const oneens = DETECTOREN['git-voorouderhistorie'](met({
      voorouders: {
        ok: true,
        lezingen: [{ weg: 'a', aantal: 1 }, { weg: 'b', aantal: 3 }, { weg: 'c', aantal: 1 }],
        keten: ['x'],
        voorouderVondsten: [],
        niet_gemeten: null,
      },
    }));
    assert.equal(oneens.uitslag, false);
    assert.match(oneens.meting, /ONEENS/);
  });

  test('voorouderhistorie: een voorouder die iets EXTRA draagt, is een bevinding', () => {
    /* DIT IS DE EIS DIE `--vervolg` VEILIG MAAKT: niet "de tip is schoon"
       maar "elke boom in de keten is schoon". */
    const r = DETECTOREN['git-voorouderhistorie'](met({
      voorouders: {
        ok: true,
        lezingen: [{ weg: 'a', aantal: 2 }, { weg: 'b', aantal: 2 }, { weg: 'c', aantal: 2 }],
        keten: ['tip', 'ouder'],
        voorouderVondsten: [{ commit: 'ouder', wat: 'de beheersleutel van V7', waar: 'iets.txt' }],
        niet_gemeten: null,
      },
    }));
    assert.equal(r.uitslag, false);
    assert.match(r.meting, /1 voorouder\(s\)/);
  });

  test('voorouderhistorie: NIET GEMETEN blijft NIET GEMETEN', () => {
    const r = DETECTOREN['git-voorouderhistorie'](met({
      voorouders: {
        ok: true,
        lezingen: [{ weg: 'a', aantal: 1 }, { weg: 'b', aantal: 1 }, { weg: 'c', aantal: 1 }],
        keten: ['x'],
        voorouderVondsten: [],
        niet_gemeten: 'de keten is te lang',
      },
    }));
    assert.equal(r.uitslag, null);
    assert.match(r.meting, /NIET GEMETEN/);
  });

  test('databronrechten staat op NIET GEMETEN, met een grond en niet stil', () => {
    const r = DETECTOREN.databronrechten(LEEG);
    assert.equal(r.uitslag, null);
    assert.match(r.meting, /NIET GEMETEN/);
    assert.ok(r.meting.length > 80, 'een NIET GEMETEN zonder grond is een lege plek');
  });

  test('testfixtures erft van de waardedetectoren en verzint niets', () => {
    const bevinding = DETECTOREN.testfixtures(met({
      bestanden: [{ pad: 'api/test/iets.test.mjs', tekst: 'x' }],
      uitslagenPerPost: {
        secrets: { uitslag: true },
        beheersleutel: { uitslag: true },
        pandadressen: { uitslag: false },
        persoonsgegevens: { uitslag: true },
        configuratiebestanden: { uitslag: true },
      },
    }));
    assert.equal(bevinding.uitslag, false);
    assert.deepEqual(bevinding.details, ['pandadressen']);

    const nietsGemeten = DETECTOREN.testfixtures(met({ uitslagenPerPost: {} }));
    assert.equal(nietsGemeten.uitslag, null,
      'zonder een enkele waardemeting valt over de fixtures niets vast te stellen');
  });
});

/* ==========================================================================
   3 · DE MODULEGRAAF — DE WEG DIE V13 VOND
   ========================================================================== */
describe('3 · de modulegraaf van de dienstdefinitie', () => {
  function maakBoom(bestanden) {
    const map = mkdtempSync(join(tmpdir(), 'vibe-herkeur-proef-'));
    for (const [pad, tekst] of Object.entries(bestanden)) {
      const vol = join(map, pad);
      mkdirSync(dirname(vol), { recursive: true });
      writeFileSync(vol, tekst);
    }
    return map;
  }

  const DIENST = { diensten: [{ soort: 'web', ingang: 'api/server.js', start: ['node', 'api/server.js'] }] };

  test('een ontbrekende statische import is een BEVINDING', () => {
    /* DIT IS HET DEFECT DAT V13 BESCHRIJFT, in het klein nagebouwd: de
       ingang bestaat, de module die hij importeert niet. Zes controles van
       schonebranch.mjs staan hierop GOED. */
    const map = maakBoom({
      'api/server.js': "import { x } from '../scripts/weg.mjs';\n",
    });
    try {
      const r = sluitModulegraaf({ map, dienst: DIENST });
      assert.equal(r.uitslag, false);
      assert.deepEqual(r.details.map((d) => d.pad), ['scripts/weg.mjs']);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een graaf die sluit is SCHOON, ook over meerdere stappen', () => {
    const map = maakBoom({
      'api/server.js': "import { x } from '../scripts/een.mjs';\n",
      'scripts/een.mjs': "export * from './twee.mjs';\n",
      'scripts/twee.mjs': 'export const x = 1;\n',
    });
    try {
      const r = sluitModulegraaf({ map, dienst: DIENST });
      assert.equal(r.uitslag, true, r.meting);
      assert.match(r.meting, /3 module\(s\) gevolgd/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een bare specifier is geen bevinding — die komt uit node_modules', () => {
    const map = maakBoom({ 'api/server.js': "import express from 'express';\nimport { x } from 'node:fs';\n" });
    try {
      assert.equal(sluitModulegraaf({ map, dienst: DIENST }).uitslag, true);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een CODEVOORBEELD IN COMMENTAAR is geen import', () => {
    /* DE VALSE BEVINDING DIE DEZE WEG ZELF HEEFT OPGELEVERD. De eerste versie
       las de rauwe tekst en meldde `scripts/qa/bestaat-niet.mjs`; de
       werkelijke inhoud daar is een codevoorbeeld in een blokcommentaar in
       `scripts/qa/statisch.mjs` — het bestand dat `zonderCommentaar()`
       levert. Beide vormen van commentaar staan in deze proef, want de regel
       met `//` wordt per regel verwerkt en die met `/* *\/` over het geheel. */
    const map = maakBoom({
      'api/server.js': [
        '/* voorbeeld: `import { x } from "./bestaat-echt-niet.mjs";` */',
        '// en ook zo: import { y } from "./ook-niet.mjs";',
        "import { z } from './bestaat-wel.mjs';",
      ].join('\n'),
      'api/bestaat-wel.mjs': 'export const z = 1;\n',
    });
    try {
      const r = sluitModulegraaf({ map, dienst: DIENST });
      assert.equal(r.uitslag, true,
        `commentaar werd als import gelezen: ${JSON.stringify(r.details)}`);
      assert.match(r.meting, /2 module\(s\) gevolgd/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een dynamische import telt mee', () => {
    const map = maakBoom({ 'api/server.js': "await import('./laat.js');\n" });
    try {
      const r = sluitModulegraaf({ map, dienst: DIENST });
      assert.equal(r.uitslag, false);
      assert.deepEqual(r.details.map((d) => d.pad), ['api/laat.js']);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('zonder dienstdefinitie is de uitslag NIET GEMETEN en niet SCHOON', () => {
    assert.equal(sluitModulegraaf({ map: '/dev/null', dienst: null }).uitslag, null);
    assert.equal(sluitModulegraaf({ map: '/dev/null', dienst: { diensten: [] } }).uitslag, null);
    assert.equal(sluitModulegraaf({ map: '/dev/null', dienst: { diensten: [{ soort: 'web' }] } }).uitslag, null);
  });

  test('api/dienst.json van deze repository noemt een ingang die bestaat', () => {
    /* DE KOPPELING MET DE ECHTE DIENSTDEFINITIE. Geen aantal, geen hash: de
       eigenschap is dat elke ingang in dit bestand een BESTAAND pad is. Zou
       iemand de ingang hernoemen zonder het bestand bij te werken, dan staat
       de herkeuring daarna op NIET GEMETEN zonder reden — en dat is precies
       de stille uitslag die hier niet mag. */
    const r = spawnSync('node', ['-e', "process.stdout.write(require('fs').readFileSync('api/dienst.json','utf8'))"], {
      cwd: WORTEL, encoding: 'utf8',
    });
    assert.equal(r.status, 0, 'api/dienst.json is niet te lezen');
    const dienst = JSON.parse(r.stdout);
    assert.ok(dienst.diensten.length >= 1, 'de dienstdefinitie noemt geen enkele dienst');
    const graaf = sluitModulegraaf({ map: WORTEL, dienst });
    assert.notEqual(graaf.uitslag, null,
      `de modulegraaf kon niet worden gemeten: ${graaf.meting}`);
  });
});

/* ==========================================================================
   4 · §17 — ÉÉN GECONTROLEERDE RELEASEBRON
   ========================================================================== */
describe('4 · §17 meet een AANGEBODEN ROUTE en niet een woord', () => {
  test('17a staat vandaag GOED op de echte documenten', () => {
    /* EN DE TEGENPROEF STAAT IN DE TOETS HIERONDER. Zonder haar zou deze
       regel alleen zeggen "er was niets mis". */
    const c = meetParagraaf17().find((x) => x.naam.startsWith('17a'));
    assert.equal(c.uitslag, true, `${c.meting}\n${(c.details || []).join('\n')}`);
  });

  test('17a wordt FOUT op een document dat de route WEL aanbiedt', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-p17-proef-'));
    try {
      mkdirSync(join(map, 'docs', 'strategisch-dossier'), { recursive: true });
      for (const rel of OPERATIONELE_DOCUMENTEN) {
        writeFileSync(join(map, rel), '## V1 · iets — IETS\n\nniets aan de hand\n');
      }
      writeFileSync(join(map, OPERATIONELE_DOCUMENTEN[0]),
        '## V1 · iets — IETS\n\n1. **Rouleren.**\n2. **De historie herschrijven** met filter-repo.\n');
      const c = meetParagraaf17({ wortel: map }).find((x) => x.naam.startsWith('17a'));
      assert.equal(c.uitslag, false, 'een aangeboden destructieve route werd niet gezien');
      assert.equal(c.details.length, 1);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('17a laat een INGETROKKEN route staan — een verslag is geen instructie', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-p17-proef2-'));
    try {
      mkdirSync(join(map, 'docs', 'strategisch-dossier'), { recursive: true });
      for (const rel of OPERATIONELE_DOCUMENTEN) {
        writeFileSync(join(map, rel), '## V1 · iets — IETS\n\nniets aan de hand\n');
      }
      writeFileSync(join(map, OPERATIONELE_DOCUMENTEN[0]),
        '## V1 · iets — IETS\n\n1. **Rouleren.**\n'
        + '2. ~~**De historie herschrijven** met filter-repo.~~ INGETROKKEN op 5 december.\n');
      const c = meetParagraaf17({ wortel: map }).find((x) => x.naam.startsWith('17a'));
      assert.equal(c.uitslag, true, `een ingetrokken route werd alsnog gemeld: ${c.details.join(' | ')}`);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('17a op een lege boom is NIET GEMETEN en niet GOED', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-p17-leeg-'));
    try {
      const c = meetParagraaf17({ wortel: map }).find((x) => x.naam.startsWith('17a'));
      assert.equal(c.uitslag, null);
      assert.match(c.meting, /NIET GEMETEN/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('17b op een boom zonder activeringsgrenzen is NIET GEMETEN', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-p17b-leeg-'));
    try {
      const c = meetParagraaf17({ wortel: map }).find((x) => x.naam.startsWith('17b'));
      assert.equal(c.uitslag, null);
      assert.match(c.meting, /NIET GEMETEN/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });
});

/* ==========================================================================
   5 · DE KRUISLOOP — ONEENS IS EEN UITKOMST EN GEEN GEMIDDELDE
   ========================================================================== */
describe('5 · de kruisloop', () => {
  const graaf = { uitslag: true };

  test('twee uitslagen die verschillen geven ONEENS', () => {
    const r = kruis(
      [{ sleutel: 'verboden-voorouders', naam: 'commit 23def60 is geen voorouder', goed: true, meting: 'x' }],
      [{ sleutel: 'git-voorouderhistorie', uitslag: false }],
      graaf,
    );
    const rij = r.find((x) => x.eigen === false);
    assert.equal(rij.uitkomst, 'ONEENS');
  });

  test('een vraag die schonebranch niet stelt, heet zo en wordt niet als EENS geteld', () => {
    const r = kruis([], [{ sleutel: 'git-voorouderhistorie', uitslag: true }], graaf);
    assert.ok(r.some((x) => x.uitkomst === 'ALLEEN DEZE MODULE'),
      'de uitvoerbaarheid van de boom hoort als eigen vraag in de tabel te staan');
    for (const rij of r.filter((x) => x.schonebranch === null && x.uitkomst !== 'ALLEEN DEZE MODULE')) {
      assert.notEqual(rij.uitkomst, 'EENS', `${rij.vraag} werd als EENS geteld zonder tweede uitslag`);
    }
  });
});

/* ==========================================================================
   6 · DE HERKEURING ALS GEHEEL
   ========================================================================== */
describe('6 · de herkeuring draait op een echte commit', () => {
  test('een onbekende commit is NIET GEDRAAID, met een reden', () => {
    const r = herkeur({ commit: 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef' });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /geen commit/);
  });

  test('de waarden uit de historie zijn te lezen, of met zoveel woorden niet', () => {
    /* DRIETALLIG, EN DIT IS DE ENIGE PLEK WAAR DE KLOON MEESPEELT. In een
       kloon zonder 23def60 hoort hier `ok: false` MET een reden te staan, en
       nooit een stille schone uitslag. */
    const s = beheersleutelUitHistorie();
    if (!s.ok) assert.ok(s.waarom.length > 10, 'een onleesbare blob zonder reden');
    else assert.ok(s.tekens >= 16, `${s.tekens} tekens is geen sleutelvorm`);

    const a = pandadressenUitHistorie();
    if (!a.ok) assert.ok(a.waarom.length > 10, 'een onleesbare blob zonder reden');
    else {
      assert.ok(a.regels > 0, 'nul regels met een titel');
      assert.equal(
        a.met_toevoeging.length + a.zonder_toevoeging.length, a.adressen.length,
        'de twee groepen samen zijn niet de hele lijst — dan valt er een adres buiten de meting',
      );
    }
  });

  test('het eindoordeel bouwt NIET GEMETEN niet weg', () => {
    /* `herkeur()` draait hier met een bouwer die niets oplevert, zodat deze
       toets geen boom schrijft. Gemeten wordt de WEIGERING: zonder commit
       geen uitslag, en met een grond erbij. */
    const r = herkeur({ bouwer: () => ({ ok: false, waarom: 'proef: geen bouw' }) });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /proef: geen bouw/);
  });
});
