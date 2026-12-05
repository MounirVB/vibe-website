/* ============================================================================
   POORT OP DE POORT — POORT 20 MOET VERLOPEN INHOUD ROOD MAKEN
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETSEN BESTAAN.

   §22 van de opdracht vraagt ACTUALITEIT. Er was geen enkel mechanisme dat
   verlopen inhoud rood maakte: `grep` op geldig_tot, vervalt en verloopt gaf in
   scripts/seo/ en in het inhoudsschema NUL treffers. Gevolg, zelf nagemeten op
   4 december 2026: /subsidies presenteerde vijf verlopen loketdata in de
   tegenwoordige of toekomende tijd.

   WAAROM DIT EEN SUBPROCESTOETS IS, en dat is geen luxe. `scripts/seo/audit.mjs`
   EXPORTEERT NIETS — nagemeten met grep op `^export`: nul treffers. De poorten
   zijn closures in een array die bij import draaien, en het bestand sluit het
   proces af met een exitcode. De enige manier om poort 20 te toetsen zonder een
   TWEEDE implementatie van zijn regels te bouwen (§7), is hem draaien en zijn
   uitslag lezen. Een nagebouwde kopie zou precies de poort worden die niet de
   poort is die de release draait.

   DE TWEE SEAMS DIE DAT MOGELIJK MAKEN, en waarom ze geen sluipweg zijn:

     SEO_VERVALREGISTER     het register op een andere plek. Ontbreekt het
                            bestand, dan FAALT de poort — hij wordt niet groen
                            omdat er niets te vergelijken is.
     SEO_VERVAL_PEILDATUM   de dag waartegen wordt gerekend. Een onleesbare
                            waarde laat de poort FALEN in plaats van stil
                            terugvallen op vandaag, en de gebruikte peildatum
                            staat altijd in de meting van de poort.

   Beide staan in de uitvoer, dus een verkeerde instelling is zichtbaar in
   plaats van stil. Een poort die met een datum rekent en niet zegt met welke,
   is niet na te lopen.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..', '..', '..');
const AUDIT = join(WORTEL, 'scripts', 'seo', 'audit.mjs');

/** Draait de poort en levert de regel van poort 20 plus zijn adviesregels. */
function draaiPoort({ register = null, peildatum = null } = {}) {
  const env = { ...process.env };
  if (register) env.SEO_VERVALREGISTER = register;
  if (peildatum) env.SEO_VERVAL_PEILDATUM = peildatum;
  const uit = spawnSync(process.execPath, [AUDIT], {
    cwd: WORTEL, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  const tekst = `${uit.stdout || ''}${uit.stderr || ''}`;
  const regels = tekst.split('\n');
  const tabelregel = regels.find((r) => r.startsWith('20 Actualiteit')) || null;
  const blokStart = regels.findIndex((r) => r.startsWith('### 20 Actualiteit'));
  const blok = [];
  if (blokStart !== -1) {
    for (let i = blokStart + 1; i < regels.length; i += 1) {
      if (regels[i].startsWith('### ') || regels[i].startsWith('EINDOORDEEL')) break;
      if (regels[i].trim()) blok.push(regels[i].trim());
    }
  }
  return {
    exitcode: uit.status,
    tabelregel,
    blok,
    uitslag: tabelregel ? (tabelregel.includes(' PASS ') ? 'PASS' : 'FAIL') : null,
    eindoordeel: (regels.find((r) => r.startsWith('EINDOORDEEL POORT')) || '').trim(),
    volledig: tekst,
  };
}

function metRegister(doc) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-verval-'));
  const pad = join(map, 'vervaldata.json');
  writeFileSync(pad, JSON.stringify(doc, null, 2));
  return { pad, op: () => rmSync(map, { recursive: true, force: true }) };
}

/* De vijf verlopen uitspraken en de ene geldige, zoals zij op 4 december 2026
   op /subsidies staan. Deze lijst is NAGEMETEN met de detector van de poort
   zelf en niet overgeschreven uit een document. */
const OP_SUBSIDIES = Object.freeze([
  'sluit 15 oktober 2026',
  'sluit op 15 oktober 2026',
  'open tot 16 oktober 2026',
  'opent 27 oktober 2026',
  'sluit 26 november 2026',
  'open tot 18 december 2026',
]);

const ERKEND = Object.freeze({
  op: '2026-12-04',
  waarom: 'toetsregister',
  herstel_voor: '2099-01-01',
});

/* HOEVEEL PAGINA'S ER ZIJN, WORDT GETELD EN NIET OPGESCHREVEN. De twee toetsen
   hieronder stonden met 448 en 397 in hun naam en in hun verwachting, en dat
   zijn precies de twee getallen die bewegen zodra er een pagina bij komt. Op
   5 december 2026 gebeurde dat — twee onderwerppagina's — en beide toetsen
   werden rood op een uitbreiding die zij niet horen tegen te houden. Wat zij
   WEL moeten bewaken, is dat de scope van de poort de HELE site is en niet de
   gegenereerde helft. Dat is een eigenschap: het getal in de uitslag hoort
   gelijk te zijn aan het aantal pagina's met een bestand in de classificatie,
   en dus groter dan het aantal gegenereerde. */
const bestaandeMetBestand = () => JSON.parse(
  readFileSync(join(WORTEL, 'data', 'seo', 'paginaclassificatie.json'), 'utf8')
).paginas.filter((p) => p.bestand).length;

describe("poort 14 meet de mobiele werking over ALLE bestaande pagina's", () => {
  test("de scope is elke bestaande pagina en niet alleen de gegenereerde", () => {
    /* WAT HIER MIS WAS. `indexRoutes.filter((x) => !x.bestaand)` liet 34 met de
       hand geschreven INDEX-pagina's en 17 NOINDEX-pagina's buiten de poort,
       terwijl §21 mobiele werking van de BESTAANDE pagina's vraagt.

       EIGEN NAMETING op 4 december 2026, met de drie regels van de poort los
       over de drie groepen: 397 gegenereerd / 0 bevindingen, 34 bestaand / 0
       bevindingen, 17 NOINDEX / 0 bevindingen. De scope kon dus worden verruimd
       ZONDER een regel te verzwakken. Was er wel een bevinding geweest, dan
       hoorde die als bevinding in de uitslag te staan en niet als een smallere
       scope. */
    const u = draaiPoort({ peildatum: '2026-12-04' });
    const regel = u.volledig.split('\n').find((r) => r.startsWith('14 Mobiele'));
    assert.ok(regel, `poort 14 staat niet in de tabel:\n${u.volledig.slice(0, 600)}`);
    const m = /(\d+) van (\d+) bestaande pagina's getoetst \((\d+) INDEX waarvan (\d+) gegenereerd/
      .exec(regel);
    assert.ok(m,
      'Doen: loop over alle INDEX- én NOINDEX-routes met een bestand en noem dat in de meting. '
      + `Hier stond "397 nieuwe pagina's getoetst". Regel:\n${regel}`);
    const [, getoetst, totaal, , gegenereerd] = m.map(Number);
    assert.equal(getoetst, totaal, `poort 14 slaat pagina's over: ${regel}`);
    assert.equal(getoetst, bestaandeMetBestand(),
      `poort 14 toetst ${getoetst} pagina's terwijl de classificatie ${bestaandeMetBestand()} `
      + `bestanden noemt. Regel:\n${regel}`);
    assert.ok(getoetst > gegenereerd,
      'de scope is weer de gegenereerde helft geworden; §21 vraagt de BESTAANDE pagina\'s');
    assert.match(regel, / PASS /, `poort 14 faalt: ${regel}`);
    assert.match(regel, /geen browsermeting/,
      'Doen: zeg in de meting dat dit een STATISCHE heuristiek is. Een poort die "mobiele werking" '
      + "heet en 448 pagina's noemt, wordt anders gelezen als een browseracceptatie — en die zit in "
      + 'ACC-04, niet hier.');
  });
});

describe('poort 20 bestaat en noemt de peildatum waarmee hij rekent', () => {
  test('de poort staat in de tabel en draagt zijn peildatum in de meting', () => {
    const u = draaiPoort({ peildatum: '2026-12-04' });
    assert.ok(u.tabelregel,
      'Er was GEEN poort die verlopen inhoud rood kon maken — dat is de bevinding die deze poort '
      + `dicht. Doen: registreer hem in scripts/seo/audit.mjs. Uitvoer:\n${u.volledig.slice(0, 800)}`);
    assert.match(u.tabelregel, /peildatum 2026-12-04/,
      'Doen: zet de gebruikte peildatum in de meting. Een poort die met een datum rekent en niet '
      + 'zegt met welke, is niet na te lopen.');
    const gelezen = Number((/(\d+) pagina's gelezen/.exec(u.tabelregel) || [])[1]);
    assert.equal(gelezen, bestaandeMetBestand(),
      "Doen: lees ALLE bestaande pagina's. §22 gaat over de site en niet over de gegenereerde "
      + `helft. De classificatie noemt ${bestaandeMetBestand()} bestanden; de poort leest `
      + `${gelezen}. Regel:\n${u.tabelregel}`);
  });
});

describe('een verlopen uitspraak die niet is erkend, maakt de poort ROOD', () => {
  test('met een register waarin niets is erkend, faalt poort 20 op vijf uitspraken', () => {
    const r = metRegister({
      uitspraken: OP_SUBSIDIES.map((uitspraak) => ({ route: 'subsidies', uitspraak, onderwerp: 'toets' })),
    });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: '2026-12-04' });
      assert.equal(u.uitslag, 'FAIL',
        'Vijf van de zes aangemelde uitspraken zijn op 4 december 2026 verlopen en geen van hen is '
        + `erkend. Doen: maak de poort dan ROOD. Dat is letterlijk de eis van §22. Regel:\n${u.tabelregel}`);
      const rood = u.blok.filter((b) => b.includes('is VERLOPEN') && b.includes('niet als verlopen erkend'));
      assert.equal(rood.length, 5,
        'Flex-e (twee formuleringen), DUMAVA en SDE++ (opening en sluiting) zijn verlopen; SPRILA '
        + `(18 december 2026) niet. Gevonden:\n${u.blok.join('\n')}`);
      assert.equal(u.eindoordeel.includes('FAIL'), true,
        'Doen: laat een verplichte poort het EINDOORDEEL meebepalen. Een rode poort die het '
        + 'eindoordeel niet raakt, is een advies.');
    } finally { r.op(); }
  });

  test('met de erkenningen erin is dezelfde poort GROEN en noemt hij ze toch', () => {
    const r = metRegister({
      uitspraken: OP_SUBSIDIES.map((uitspraak) => ({
        route: 'subsidies',
        uitspraak,
        onderwerp: 'toets',
        ...(uitspraak === 'open tot 18 december 2026' ? {} : { erkend_verlopen: { ...ERKEND } }),
      })),
    });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: '2026-12-04' });
      assert.equal(u.uitslag, 'PASS', `${u.tabelregel}\n${u.blok.join('\n')}`);
      const genoemd = u.blok.filter((b) => b.includes('stond er al vóór deze release'));
      assert.equal(genoemd.length, 5,
        'GROEN mag NIET betekenen dat de bevinding verdwijnt. Doen: noem elke erkende verlopen '
        + `uitspraak bij naam, zoals poort 10 dat doet. Gevonden:\n${u.blok.join('\n')}`);
      assert.ok(genoemd.every((b) => /blokkeert vanaf/.test(b)),
        'Doen: noem de datum waarop de erkenning vervalt. Zonder die datum is een erkenning een '
        + 'parkeerplaats en bewaakt deze poort niets meer.');
    } finally { r.op(); }
  });

  test('een erkenning die zelf is verlopen, maakt de poort alsnog ROOD', () => {
    const r = metRegister({
      uitspraken: OP_SUBSIDIES.map((uitspraak) => ({
        route: 'subsidies',
        uitspraak,
        onderwerp: 'toets',
        ...(uitspraak === 'open tot 18 december 2026'
          ? {}
          : { erkend_verlopen: { op: '2026-12-04', waarom: 'toets', herstel_voor: '2026-12-01' } }),
      })),
    });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: '2026-12-04' });
      assert.equal(u.uitslag, 'FAIL',
        'Dit is het verschil tussen erkennen en wegkijken. Doen: laat de erkenning VERVALLEN op '
        + `herstel_voor; daarna blokkeert de bevinding alsnog. Regel:\n${u.tabelregel}`);
      assert.ok(u.blok.some((b) => b.includes('de ERKENNING is op 2026-12-01')),
        `Doen: zeg dat de ERKENNING is verlopen en niet alleen de inhoud. Gevonden:\n${u.blok.join('\n')}`);
    } finally { r.op(); }
  });

  test('een erkenning zonder herstel_voor is blokkerend', () => {
    const r = metRegister({
      uitspraken: [{
        route: 'subsidies',
        uitspraak: 'sluit 15 oktober 2026',
        onderwerp: 'toets',
        erkend_verlopen: { op: '2026-12-04', waarom: 'toets' },
      }],
    });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: '2026-12-04' });
      assert.equal(u.uitslag, 'FAIL');
      assert.ok(u.blok.some((b) => b.includes('geen geldige herstel_voor-datum')),
        `Doen: eis een termijn. Een erkenning zonder termijn is een parkeerplaats. Gevonden:\n${u.blok.join('\n')}`);
    } finally { r.op(); }
  });
});

describe('het register mag geen decoratie worden', () => {
  test('een NIET aangemelde uitspraak op de site is blokkerend', () => {
    const r = metRegister({ uitspraken: [] });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: '2026-12-04' });
      assert.equal(u.uitslag, 'FAIL');
      const nietAangemeld = u.blok.filter((b) => b.includes('staat NIET in data/seo/vervaldata.json'));
      assert.equal(nietAangemeld.length, 6,
        'Alle zes uitspraken op /subsidies horen te worden gemeld zodra het register leeg is. Doen: '
        + 'detecteer op de HTML en niet op het register; een poort die alleen zijn eigen register '
        + `leest, vindt nooit nieuwe tijdgebonden inhoud. Gevonden:\n${u.blok.join('\n')}`);
    } finally { r.op(); }
  });

  test('een aangemelde uitspraak die niet op de pagina staat, is blokkerend', () => {
    const r = metRegister({
      uitspraken: [
        ...OP_SUBSIDIES.map((uitspraak) => ({
          route: 'subsidies',
          uitspraak,
          onderwerp: 'toets',
          ...(uitspraak === 'open tot 18 december 2026' ? {} : { erkend_verlopen: { ...ERKEND } }),
        })),
        { route: 'subsidies', uitspraak: 'sluit 1 januari 2030', onderwerp: 'een zin die er niet staat' },
      ],
    });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: '2026-12-04' });
      assert.equal(u.uitslag, 'FAIL');
      assert.ok(u.blok.some((b) => b.includes('sluit 1 januari 2030') && b.includes('staat daar niet')),
        'Zonder deze regel blijft een aanmelding staan nadat de zin is herschreven, en dan houdt de '
        + `poort een bewaking in de lucht die niets raakt. Gevonden:\n${u.blok.join('\n')}`);
    } finally { r.op(); }
  });

  test('een ontbrekend register laat de poort FALEN en niet slagen', () => {
    const u = draaiPoort({
      register: join(tmpdir(), 'dit-register-bestaat-niet-vibe-toets.json'),
      peildatum: '2026-12-04',
    });
    assert.equal(u.uitslag, 'FAIL',
      'Doen: faal gesloten. Zonder register kan geen uitspraak als aangemeld gelden, en een poort '
      + 'die groen wordt omdat er niets te vergelijken is, is geen poort.');
    assert.ok(u.blok.some((b) => b.includes('zonder register')),
      `Doen: zeg waarom. Gevonden:\n${u.blok.join('\n')}`);
  });

  test('een onleesbare peildatum laat de poort FALEN en niet terugvallen op vandaag', () => {
    const u = draaiPoort({ peildatum: 'gisteren' });
    assert.equal(u.uitslag, 'FAIL',
      'Doen: faal op een onleesbare peildatum. Stil terugvallen op vandaag zou van een typefout een '
      + 'groene poort maken, en dan rekent de poort met een datum die niemand heeft gekozen.');
    assert.ok(u.blok.some((b) => b.includes('SEO_VERVAL_PEILDATUM')),
      `Doen: noem de variabele en de gevonden waarde. Gevonden:\n${u.blok.join('\n')}`);
  });
});

describe('de poort waarschuwt vóórdat hij blokkeert', () => {
  test('een uitspraak die binnen dertig dagen verloopt, wordt GEMELD en blokkeert nog niet', () => {
    /* WAAROM DEZE REGEL BESTAAT. Een poort die met een datum rekent, wordt
       zonder deze waarschuwing op een willekeurige ochtend ROOD zonder dat
       iemand het zag aankomen — en een poort die onverwacht een release
       blokkeert, wordt uitgezet. GEMETEN op 4 december 2026: SPRILA "open tot
       18 december 2026" is over 14 dagen verlopen; dat is precies dit geval. */
    const u = draaiPoort({ peildatum: '2026-12-04' });
    assert.equal(u.uitslag, 'PASS', u.tabelregel);
    const vooraf = u.blok.filter((b) => b.includes('verloopt over'));
    assert.equal(vooraf.length, 1,
      'Doen: waarschuw bij een uitspraak die binnen dertig dagen verloopt. Alleen SPRILA (18 '
      + `december 2026) valt daarbinnen. Gevonden:\n${u.blok.join('\n')}`);
    assert.match(vooraf[0], /18 december 2026/);
    assert.match(vooraf[0], /BLOKKEERT deze poort/,
      'Doen: zeg wat er GEBEURT na die datum. Een waarschuwing zonder gevolg wordt gelezen als een '
      + 'opmerking.');
    assert.match(vooraf[0], /rvo\.nl/,
      'Doen: geef de BRON mee uit het register. Wie de inhoud moet bijwerken, moet weten waar hij '
      + 'de actuele stand haalt.');
  });

  test('ruim vóór de vervaldatum is er geen waarschuwing — de drempel doet werk', () => {
    /* DE KOPPELING EN NIET DE OMGEVING: dezelfde pagina's en hetzelfde
       register, alleen een andere peildatum. Zonder dit tegenvoorbeeld zou een
       waarschuwing die ALTIJD verschijnt, net zo goed slagen. */
    const r = metRegister({
      uitspraken: OP_SUBSIDIES.map((uitspraak) => ({
        route: 'subsidies', uitspraak, onderwerp: 'toets', bron: 'https://www.rvo.nl/toets',
      })),
    });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: '2026-09-01' });
      assert.equal(u.uitslag, 'PASS', `${u.tabelregel}\n${u.blok.join('\n')}`);
      assert.equal(u.blok.filter((b) => b.includes('verloopt over')).length, 0,
        'Op 1 september 2026 ligt de dichtstbijzijnde datum (15 oktober) 44 dagen weg — buiten de '
        + `drempel van dertig dagen. Gevonden:\n${u.blok.join('\n')}`);
    } finally { r.op(); }
  });
});

describe('de detector onderscheidt vooruitkijken van terugkijken', () => {
  test('een leesdatum en een verleden tijd worden NIET als tijdgebonden gelezen', () => {
    /* DE VAL DIE DEZE TOETS DICHTHOUDT. /subsidies draagt 24 keer "Gecontroleerd
       op 10 oktober 2026" en een zin "gesloten op 1 oktober 2026". Dat zijn een
       LEESDATUM en een VERLEDEN TIJD: beide kloppen. Een detector die ze
       meeneemt, meldt elke bronregel op de site als verlopen inhoud en wordt
       dan uitgezet. Het aantal verschillende uitspraken is daarom 6 en niet
       dertig. */
    const u = draaiPoort({ peildatum: '2026-12-04' });
    assert.match(u.tabelregel, /6 verschillend/,
      'Doen: neem alleen werkwoorden mee die VOORUITKIJKEN. "gecontroleerd op" en "gesloten op" '
      + `horen er niet bij. Regel:\n${u.tabelregel}`);
  });

  test('met een peildatum vóór alle data is er niets verlopen en toch wel gemeten', () => {
    /* DE KOPPELING EN NIET DE OMGEVING. Deze toets meet dat de poort met de
       PEILDATUM rekent: dezelfde pagina's, dezelfde zes uitspraken, nul
       verlopen. Zonder dit paar zou een groene poort ook kunnen betekenen dat
       hij niets heeft gelezen. */
    const r = metRegister({
      uitspraken: OP_SUBSIDIES.map((uitspraak) => ({ route: 'subsidies', uitspraak, onderwerp: 'toets' })),
    });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: '2026-10-01' });
      assert.equal(u.uitslag, 'PASS', `${u.tabelregel}\n${u.blok.join('\n')}`);
      assert.match(u.tabelregel, /6 verschillend/);
      assert.match(u.tabelregel, /0 verlopen/,
        `Op 1 oktober 2026 lag geen van de zes data in het verleden. Regel:\n${u.tabelregel}`);
    } finally { r.op(); }
  });
});
