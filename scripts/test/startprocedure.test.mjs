/* ============================================================================
   TOETS — DE STARTPROCEDURE MEET DE DRAAIENDE OPSTELLING
   ----------------------------------------------------------------------------
   `scripts/start.mjs --controleer` is het instrument waarmee §73 wordt
   nagemeten: negentien onderdelen die in één platform moeten zitten. Zo'n
   instrument kan op twee manieren waardeloos worden, en deze toets dekt beide.

   1. HET KAN ALTIJD DRAAIT ZEGGEN. Een nameting die aan de BRONCODE vraagt of
      een laag bestaat, zegt ja zolang het bestand er staat — ook als geen
      enkele route hem aanroept. Dat is in dit project drie keer voorgekomen:
      een laag met groene toetsen en nul aanroepers. Daarom draait deze toets
      de procedure ECHT en controleert zij dat de uitkomst per onderdeel een
      BEWIJS draagt dat een getal of een HTTP-status noemt.

   2. HET KAN STIL IETS ANDERS METEN. De eerste versie van de nameting dacht
      dat de rapportageaanvraag een genest `{aanvraag, contact}` wilde en kreeg
      422 'geen geldig e-mailadres'. Zij meldde toen ONTBREEKT voor de hele
      Report Engine terwijl de keten gewoon werkte. Vandaar de haken op de
      VORM van het verzoek.

   DEZE TOETS START EEN ECHTE SERVER op een eigen poort, maakt drie
   rapportages en draait één schedulercyclus. Dat duurt tientallen seconden en
   het is de prijs van een nameting die werkelijk meet.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BRON = readFileSync(join(WORTEL, 'scripts', 'start.mjs'), 'utf8');
const CODE = BRON.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/* Een poort die geen andere toets gebruikt. Vast, niet willekeurig: een
   willekeurige poort maakt een falende toets onreproduceerbaar. */
const POORT = 4297;

let uitkomst;

before(() => {
  const r = spawnSync('node', ['scripts/start.mjs', '--controleer', '--json', '--poort', String(POORT)], {
    cwd: WORTEL, encoding: 'utf8', timeout: 600000,
  });
  const tekst = r.stdout || '';
  const begin = tekst.indexOf('{');
  uitkomst = {
    code: r.status,
    json: begin >= 0 ? JSON.parse(tekst.slice(begin)) : null,
    stderr: (r.stderr || '').slice(0, 800),
  };
}, { timeout: 600000 });

/* ========================================================================== */
describe('de nameting van §73', () => {
  test('de procedure draait en levert negentien metingen', () => {
    assert.ok(uitkomst.json, `geen JSON uit de startprocedure. stderr: ${uitkomst.stderr}`);
    assert.equal(uitkomst.json.metingen.length, 19,
      `${uitkomst.json.metingen.length} metingen. §73 noemt negentien onderdelen; een nameting die `
      + 'er minder doet, laat er stil een weg.');
  });

  test('elk onderdeel draagt een BEWIJS met een getal of een HTTP-status', () => {
    /* Dit is de kern. Een regel 'DRAAIT' zonder bewijs is een bewering. */
    for (const m of uitkomst.json.metingen) {
      assert.ok(m.bewijs && m.bewijs.length > 10, `${m.naam} draagt geen bewijs`);
      assert.match(m.bewijs, /\d/,
        `het bewijs van '${m.naam}' noemt geen enkel getal: "${m.bewijs}". Dan is het een bewering `
        + 'en geen meting.');
    }
  });

  test('wat NIET draait, draagt een reden', () => {
    for (const m of uitkomst.json.metingen) {
      if (m.stand === 'DRAAIT') continue;
      assert.ok(m.waarom && m.waarom.length > 10,
        `'${m.naam}' staat op ${m.stand} zonder reden; dan weet niemand wat er moet gebeuren`);
    }
  });

  test('elk onderdeel hangt aan een fase uit §56', () => {
    for (const m of uitkomst.json.metingen) {
      assert.match(m.fase, /^[ABCD]$/,
        `'${m.naam}' hangt aan fase '${m.fase}'; §56 kent de fasen A, B, C en D`);
    }
    /* En alle vier de fasen komen voor: een indeling waarin drie fasen leeg
       zijn, is geen indeling. */
    const fasen = new Set(uitkomst.json.metingen.map((m) => m.fase));
    assert.deepEqual([...fasen].sort(), ['A', 'B', 'C', 'D']);
  });

  test('de drie standen zijn precies deze drie', () => {
    const standen = new Set(uitkomst.json.metingen.map((m) => m.stand));
    for (const s of standen) {
      assert.ok(['DRAAIT', 'AANWEZIG_NIET_ONTSLOTEN', 'ONTBREEKT'].includes(s),
        `onbekende stand '${s}'`);
    }
  });

  test('alle negentien staan op DRAAIT', () => {
    const niet = uitkomst.json.metingen.filter((m) => m.stand !== 'DRAAIT');
    assert.deepEqual(niet.map((m) => `${m.naam}: ${m.stand} — ${m.waarom}`), [],
      'een onderdeel van §73 draait niet in de opstelling. Een laag met groene toetsen die door '
      + 'geen enkele route wordt aangeroepen, zit niet in het platform.');
  });
});

/* ========================================================================== */
describe('de rapportages die de nameting zelf maakt', () => {
  test('de pand- en de gebiedsrapportage komen GEREED', () => {
    const r = uitkomst.json.rapportages;
    assert.equal(r.pand.status, 'GEREED', `pand: ${r.pand.status} — ${r.pand.waarom || ''}`);
    assert.equal(r.gebied.status, 'GEREED', `gebied: ${r.gebied.status} — ${r.gebied.waarom || ''}`);
  });

  test('het VERZOEK is vlak en niet genest — de val die deze nameting zelf vond', () => {
    /* GEMETEN: `api/rapport/aanvraag.js` leest `body.email`, `body.rol` en
       `body.straat` op het HOOGSTE niveau. Een genest `{aanvraag, contact}`
       geeft 422 'geen geldig e-mailadres', omdat `body.email` dan leeg is — en
       de nameting meldde daarop ONTBREEKT voor de hele Report Engine terwijl
       de keten werkte. */
    assert.doesNotMatch(CODE, /body:\s*JSON\.stringify\(\{\s*aanvraag:/,
      'het verzoek is weer genest; dan geeft de keten 422 op het e-mailadres en meldt de nameting '
      + 'ONTBREEKT voor een laag die werkt');
    assert.match(CODE, /naam:\s*'Startprocedure'/,
      'de contactvelden staan niet meer op het hoogste niveau van het verzoek');
  });

  test('het e-mailadres staat op een gereserveerd domein', () => {
    /* RFC 2606 reserveert `.invalid`; zo'n adres kan niet bestaan. Een
       nameting die een bestaand domein gebruikt, stuurt op een dag een bericht
       naar iemand. */
    assert.match(CODE, /@voorbeeld\.invalid/,
      'de nameting gebruikt geen gereserveerd e-maildomein');
  });

  test('het adres wordt EERST opgelost — anders meet de nameting de ambiguïteit', () => {
    assert.match(CODE, /losAdresOp/, 'de adresstap ontbreekt');
    assert.ok(uitkomst.json.metingen.some((m) => /Conversieflow/.test(m.naam) && /adres/.test(m.bewijs)),
      'de conversiemeting noemt de adresstap niet');
  });
});

/* ========================================================================== */
describe('wat de startprocedure niet doet', () => {
  test('zij start niets zelf opnieuw maar dirigeert de bestaande scripts', () => {
    /* §7: geen parallelle componenten. De server is `dev-server.mjs`, de
       scheduler is de schedulerCLI, de migratie is de profielenCLI. */
    for (const script of ['scripts/dev-server.mjs', 'scripts/sync/scheduler/cli.mjs', 'scripts/rapport/gebiedsprofielen/cli.mjs']) {
      assert.ok(CODE.includes(script), `${script} wordt niet aangeroepen; is er een tweede opstelling gebouwd?`);
    }
    assert.ok(!/express\(\)/.test(CODE), 'de startprocedure maakt haar eigen express-app; dat is een tweede server');
  });

  test('zij doodt geen processen op patroon', () => {
    /* Er draaien tientallen werkbomen van deze repository op deze machine.
       `pkill -f node` zou werk van een andere sessie omleggen. */
    for (const verboden of ['pkill', 'killall', 'kill -9']) {
      assert.ok(!CODE.includes(verboden),
        `de startprocedure gebruikt '${verboden}'; alleen PID's die zij zelf heeft gestart mogen worden gestopt`);
    }
    assert.match(CODE, /proces\.kill\('SIGTERM'\)/, 'de eigen server wordt niet netjes gestopt');
  });

  test('zij drukt de beheersleutel NIET af', () => {
    /* Wie een script met `> log.txt` draait, maakt anders een bestand met een
       geldig geheim erin. Gemeten op deze machine: dertien logbestanden over
       twaalf ontwikkelsessies, waarvan er één bij een DRAAIENDE server hoorde. */
    const regels = CODE.split('\n').filter((r) => /uit\(|console\.log/.test(r));
    for (const r of regels) {
      assert.ok(!/\$\{sleutel\}/.test(r) && !/RAPPORT_BEHEER_SLEUTEL\s*\}/.test(r),
        `deze regel drukt de sleutel af: ${r.trim().slice(0, 100)}`);
    }
    assert.ok(!JSON.stringify(uitkomst.json).includes('x-beheer-sleutel:'),
      'de JSON-uitvoer draagt een sleutelkop');
  });

  test('de schedulercyclus draait in een EIGEN werkmap en gaat niet naar buiten', () => {
    const m = uitkomst.json.metingen.find((x) => /Automatische actualisatie/.test(x.naam));
    assert.match(m.bewijs, /eigen werkmap/, 'de cyclus draait niet in een eigen werkmap');
    assert.match(m.bewijs, /0 verzoeken naar buiten/,
      `de cyclus deed verzoeken naar buiten: ${m.bewijs}`);
  });

  test('de exitcode is 0 ook bij DEELS — dit script meet en keurt niet af', () => {
    /* Een nameting die bij elke onvolkomenheid exit 1 geeft, wordt met
       `|| true` aangeroepen en meet daarna niets. De poort die afkeurt is
       `scripts/oplevering.mjs`. */
    assert.equal(uitkomst.code, 0, `exitcode ${uitkomst.code}`);
    assert.match(CODE, /process\.exit\(0\)/);
  });
});
