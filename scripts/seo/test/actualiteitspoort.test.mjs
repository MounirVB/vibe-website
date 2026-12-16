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

/* DE PROEFPAGINA — sinds 16 december 2026.
   Deze toetsen maten de poort op de tijdgebonden zinnen die TOEVALLIG op de
   site stonden. De laatste (SPRILA, "open tot 18 december 2026") is die dag
   tijdloos geformuleerd, en daarmee hadden alle toetsen hieronder niets meer om
   op te meten — precies wat "er is minstens één uitspraak" bewaakt. Een
   poorttoets die alleen werkt zolang de site een datum draagt, dwingt de
   redactie juist om verloopbare zinnen te laten staan.

   Daarom leest de poort in deze toetsen NAAST de echte site één vaste
   proefpagina (SEO_VERVAL_PROEF, zie poort 20 in audit.mjs) met twee
   formuleringen die de site gebruikte. Echte uitspraken op de site tellen
   gewoon mee; de proefpagina garandeert alleen dat er altijd iets te meten is. */
const PROEF_MAP = mkdtempSync(join(tmpdir(), 'vibe-verval-proef-'));
const PROEF = join(PROEF_MAP, 'proef.json');
/* Twee vooruitkijkende zinnen, en daarnaast de vier vallen die de detector
   NIET mag meenemen: een leesdatum en drie verleden tijden, in de vorm waarin
   de site ze draagt. */
const PROEF_ROUTE = 'proef/vervaldata';
const PROEF_HTML = '<main><p>Het loket is open tot 18 december 2026 om 12:00 uur.</p>'
  + '<p>De regeling sluit op 1 maart 2027.</p>'
  + '<p>Gecontroleerd op 10 oktober 2026.</p>'
  + '<p>De ronde 2026 is gesloten op 1 oktober 2026.</p>'
  + '<p>Het loket was open tot en met 15 oktober 2026.</p>'
  + '<p>Gelezen op 5 december 2026.</p></main>';
writeFileSync(PROEF, JSON.stringify([{ route: PROEF_ROUTE, html: PROEF_HTML }]));
process.on('exit', () => rmSync(PROEF_MAP, { recursive: true, force: true }));

/** Draait de poort en levert de regel van poort 20 plus zijn adviesregels. */
function draaiPoort({ register = null, peildatum = null } = {}) {
  const env = { ...process.env, SEO_VERVAL_PROEF: PROEF };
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

/* ============================================================================
   DE UITSPRAKEN WORDEN GEVONDEN EN NIET OPGESCHREVEN
   ----------------------------------------------------------------------------
   HIER STOND EEN VASTE LIJST VAN ZES ZINNEN — de stand van /subsidies op
   4 december 2026, met vijf verlopen loketdata erin. Elke toets in dit bestand
   rekende daarop, en op de peildatum 2026-12-04 die daarbij hoorde.

   DAARDOOR HIELD DIT BESTAND DE BEVINDING VAST DIE HET MOEST BEWAKEN. Toen de
   inhoud van /subsidies werd HERSTELD — de drie gesloten loketten staan nu in
   de verleden tijd, met de stand uit data/subsidies/regelingen.json — werden
   acht van deze toetsen rood. Niet omdat de poort slechter werkte, maar omdat
   het gebrek weg was. Een toets die rood wordt op de reparatie van zijn eigen
   onderwerp, bewaakt de bevinding en niet de eigenschap.

   WAT DE EIGENSCHAPPEN ZIJN, en zij veranderen niet met de inhoud van een
   pagina: een verlopen uitspraak zonder erkenning maakt de poort rood; met
   erkenning groen én genoemd; een verlopen erkenning weer rood; een
   niet-aangemelde uitspraak blokkeert; een aangemelde uitspraak die niet op de
   pagina staat blokkeert; de poort rekent met de peildatum en waarschuwt
   vooraf.

   DAAROM WORDT DE LIJST NU GEMETEN met de detector van de poort zelf: een leeg
   register maakt van elke gedetecteerde uitspraak een bevinding, en daaruit
   volgen de route, de zin en de datum. De peildatums worden uit die data
   AFGELEID in plaats van vastgelegd, zodat deze toetsen blijven werken als de
   site morgen andere of meer tijdgebonden inhoud draagt — en rood worden als de
   poort niets meer vindt.
   ========================================================================== */

const MAANDEN = {
  januari: 1, februari: 2, maart: 3, april: 4, mei: 5, juni: 6,
  juli: 7, augustus: 8, september: 9, oktober: 10, november: 11, december: 12,
};

const iso = (d) => d.toISOString().slice(0, 10);
const plusDagen = (d, n) => new Date(d.getTime() + n * 86400000);

/**
 * Elke tijdgebonden uitspraak die de poort op de site VINDT, met haar datum.
 *
 * Meetwijze: draai de poort met een LEEG register en een peildatum ver in het
 * verleden. Elke gedetecteerde uitspraak is dan "niet aangemeld" en dus een
 * bevinding met de letterlijke zin erin; niets is verlopen, dus er komt geen
 * tweede soort bevinding tussen.
 */
function opDeSite() {
  const r = metRegister({ uitspraken: [] });
  try {
    const u = draaiPoort({ register: r.pad, peildatum: '2000-01-01' });
    const uit = [];
    for (const b of u.blok) {
      /* De bevindingsregels komen uit de uitvoer met een opsommingsteken ervoor;
         `draaiPoort()` trimt wel de witruimte maar niet die punt. */
      const m = /^(?:·\s*)?([^\s:]+): de uitspraak "([^"]+)".*staat NIET in/.exec(b);
      if (!m) continue;
      const d = /(\d{1,2})\s+([a-z]+)\s+(\d{4})/i.exec(m[2]);
      if (!d) continue;
      uit.push({
        route: m[1].replace(/:$/, ''),
        uitspraak: m[2],
        datum: new Date(Date.UTC(Number(d[3]), MAANDEN[d[2].toLowerCase()] - 1, Number(d[1]), 12)),
      });
    }
    return uit;
  } finally { r.op(); }
}

const SITE = opDeSite();
const DATA = SITE.map((x) => x.datum).sort((a, b) => a - b);
const VROEGSTE = DATA[0] || null;
const LAATSTE = DATA[DATA.length - 1] || null;

/* De drie peildatums, afgeleid van wat er werkelijk staat. */
const NA_ALLES = LAATSTE ? iso(plusDagen(LAATSTE, 1)) : null;
const VOOR_ALLES = VROEGSTE ? iso(plusDagen(VROEGSTE, -90)) : null;
const BINNEN_DERTIG = VROEGSTE ? iso(plusDagen(VROEGSTE, -14)) : null;

/** De aanmeldingen voor het toetsregister, met of zonder erkenning. */
const aanmeldingen = ({ erkenning = null, bron = 'https://www.rvo.nl/toets' } = {}) =>
  SITE.map((x) => ({
    route: x.route,
    uitspraak: x.uitspraak,
    onderwerp: 'toets',
    bron,
    ...(erkenning ? { erkend_verlopen: { ...erkenning } } : {}),
  }));

const ERKEND = Object.freeze({
  op: '2026-12-04',
  waarom: 'toetsregister',
  herstel_voor: '2099-01-01',
});

describe('de detector vindt op deze site werkelijk tijdgebonden inhoud', () => {
  test('er is minstens één uitspraak om de poort op te meten', () => {
    /* ZONDER DEZE REGEL IS ELKE TOETS HIERONDER LEEG EN TOCH GROEN. Vindt de
       detector niets, dan zijn alle volgende uitslagen uitspraken over niets —
       precies de vorm waarin een poort stil ophoudt te bewaken. */
    assert.ok(SITE.length > 0,
      'de detector van poort 20 vindt op de hele site geen enkele tijdgebonden uitspraak meer. '
      + 'Doen: controleer of het patroon de huidige formuleringen nog dekt, want zonder treffer '
      + 'kunnen de toetsen hieronder niets aantonen.');
    console.log(`  gemeten: ${SITE.length} tijdgebonden uitspraak(en), `
      + `van ${iso(VROEGSTE)} tot ${iso(LAATSTE)}`);
  });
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

/* ============================================================================
   POORT 18 — DE ERKENDE AFWIJKING MOET EEN RATEL ZIJN EN GEEN TOLERANTIE
   ----------------------------------------------------------------------------
   Poort 18 droeg `MAX_TITEL_SKELETTEN = 339` en `MAX_H1_SKELETTEN = 343` als
   losse getallen in zijn body. Daarmee blokkeerde hij alleen wat er BOVENUIT
   kwam: een afwijking die niet groter mag worden, blijft. De stand staat nu in
   data/seo/sjabloonuniciteit.json met een leesdatum en een termijn, en de poort
   dwingt drie dingen af. Deze toetsen meten alle drie met een eigen register,
   via dezelfde subprocesweg en om dezelfde reden als bij poort 20.
   ========================================================================== */
function poort18({ register = null, peildatum = null } = {}) {
  const env = { ...process.env };
  if (register) env.SEO_SJABLOONREGISTER = register;
  if (peildatum) env.SEO_SJABLOON_PEILDATUM = peildatum;
  const uit = spawnSync(process.execPath, [AUDIT], {
    cwd: WORTEL, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  const regels = `${uit.stdout || ''}${uit.stderr || ''}`.split('\n');
  const tabelregel = regels.find((r) => r.startsWith('18 Sjabloonuniciteit')) || null;
  const blokStart = regels.findIndex((r) => r.startsWith('### 18 Sjabloonuniciteit'));
  const blok = [];
  if (blokStart !== -1) {
    for (let i = blokStart + 1; i < regels.length; i += 1) {
      if (regels[i].startsWith('### ') || regels[i].startsWith('EINDOORDEEL')) break;
      if (regels[i].trim()) blok.push(regels[i].trim());
    }
  }
  return { tabelregel, blok, uitslag: tabelregel && tabelregel.includes(' PASS ') ? 'PASS' : 'FAIL' };
}

/** Het echte register met één veld overschreven. */
function metStand(verandering) {
  const basis = JSON.parse(
    readFileSync(join(WORTEL, 'data', 'seo', 'sjabloonuniciteit.json'), 'utf8')
  );
  const doc = JSON.parse(JSON.stringify(basis));
  verandering(doc.erkende_afwijking);
  const map = mkdtempSync(join(tmpdir(), 'vibe-sjabloon-'));
  const pad = join(map, 'sjabloonuniciteit.json');
  writeFileSync(pad, JSON.stringify(doc, null, 2));
  return { pad, op: () => rmSync(map, { recursive: true, force: true }) };
}

describe('poort 18 houdt de erkende afwijking als ratel vast', () => {
  test('ongewijzigd is de poort GROEN en noemt hij de afwijking toch', () => {
    const u = poort18();
    assert.equal(u.uitslag, 'PASS', u.tabelregel);
    assert.ok(u.blok.some((b) => b.includes('ERKENDE AFWIJKING')),
      'GROEN mag NIET betekenen dat de afwijking verdwijnt. Doen: noem haar, zoals poort 10 en 20 '
      + `dat doen. Gevonden:\n${u.blok.join('\n')}`);
    assert.ok(u.blok.some((b) => /blokkeert deze poort/i.test(b)),
      'Doen: zeg wat er na de termijn gebeurt. Een erkenning zonder gevolg is een parkeerplaats.');
  });

  test('een grotere groep dan erkend BLOKKEERT — de oude tolerantie blijft', () => {
    /* De gemeten stand verandert niet; de erkende stand gaat omlaag. Dat is
       hetzelfde verschil als een pagina erbij met hetzelfde sjabloon. */
    const r = metStand((e) => { e.titel.grootste_groep -= 39; });
    try {
      const u = poort18({ register: r.pad });
      assert.equal(u.uitslag, 'FAIL', u.tabelregel);
      assert.ok(u.blok.some((b) => b.includes('méér op zichzelf lijken')),
        `Doen: blokkeer op een groeiende afwijking. Gevonden:\n${u.blok.join('\n')}`);
    } finally { r.op(); }
  });

  test('een KLEINERE groep dan erkend blokkeert ook — de ratel moet klikken', () => {
    /* DIT IS DE REGEL DIE DE CONSTANTE NIET HAD, en zonder haar was dit een
       tolerantie: een verbetering kon ongemerkt terugdraaien binnen de oude,
       ruimere erkenning. */
    const r = metStand((e) => { e.titel.grootste_groep += 61; });
    try {
      const u = poort18({ register: r.pad });
      assert.equal(u.uitslag, 'FAIL', u.tabelregel);
      assert.ok(u.blok.some((b) => /zodat de verbetering niet kan terugdraaien/.test(b)),
        'Doen: eis dat een gemeten verbetering wordt vastgezet. Anders kan de afwijking binnen de '
        + `oude erkenning terugkomen. Gevonden:\n${u.blok.join('\n')}`);
    } finally { r.op(); }
  });

  test('een verlopen erkenning blokkeert, ook als de afwijking niet is gegroeid', () => {
    const u = poort18({ peildatum: '2099-01-01' });
    assert.equal(u.uitslag, 'FAIL', u.tabelregel);
    assert.ok(u.blok.some((b) => b.includes('de ERKENNING is op')),
      `Doen: laat de erkenning VERVALLEN. Gevonden:\n${u.blok.join('\n')}`);
  });

  test('zonder register faalt de poort en wordt hij niet groen', () => {
    const u = poort18({ register: join(tmpdir(), 'dit-register-bestaat-niet-vibe-sjabloon.json') });
    assert.equal(u.uitslag, 'FAIL',
      'Doen: faal gesloten. Zonder erkende stand is er niets om tegen te meten, en een poort die '
      + 'groen wordt omdat er niets te vergelijken is, is geen poort.');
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
  test('met een register waarin niets is erkend, faalt poort 20 op elke verlopen uitspraak', () => {
    /* DE PEILDATUM LIGT NA DE LAATSTE DATUM OP DE SITE, dus is ELKE gevonden
       uitspraak verlopen. Zo hangt deze toets niet af van welke loketten
       vandaag dicht zijn: hij maakt de verlopen toestand zelf, met de zinnen
       die er werkelijk staan. */
    const r = metRegister({ uitspraken: aanmeldingen() });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: NA_ALLES });
      assert.equal(u.uitslag, 'FAIL',
        `Op ${NA_ALLES} is elke aangemelde uitspraak verlopen en geen van hen is erkend. `
        + `Doen: maak de poort dan ROOD. Dat is letterlijk de eis van §22. Regel:\n${u.tabelregel}`);
      const rood = u.blok.filter((b) => b.includes('is VERLOPEN') && b.includes('niet als verlopen erkend'));
      assert.equal(rood.length, SITE.length,
        `Elk van de ${SITE.length} gevonden uitspraken hoort als verlopen én onerkend te worden `
        + `gemeld. Gevonden:\n${u.blok.join('\n')}`);
      assert.equal(u.eindoordeel.includes('FAIL'), true,
        'Doen: laat een verplichte poort het EINDOORDEEL meebepalen. Een rode poort die het '
        + 'eindoordeel niet raakt, is een advies.');
    } finally { r.op(); }
  });

  test('met de erkenningen erin is dezelfde poort GROEN en noemt hij ze toch', () => {
    const r = metRegister({ uitspraken: aanmeldingen({ erkenning: ERKEND }) });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: NA_ALLES });
      assert.equal(u.uitslag, 'PASS', `${u.tabelregel}\n${u.blok.join('\n')}`);
      const genoemd = u.blok.filter((b) => b.includes('stond er al vóór deze release'));
      assert.equal(genoemd.length, SITE.length,
        'GROEN mag NIET betekenen dat de bevinding verdwijnt. Doen: noem elke erkende verlopen '
        + `uitspraak bij naam, zoals poort 10 dat doet. Gevonden:\n${u.blok.join('\n')}`);
      assert.ok(genoemd.every((b) => /blokkeert vanaf/.test(b)),
        'Doen: noem de datum waarop de erkenning vervalt. Zonder die datum is een erkenning een '
        + 'parkeerplaats en bewaakt deze poort niets meer.');
    } finally { r.op(); }
  });

  test('een erkenning die zelf is verlopen, maakt de poort alsnog ROOD', () => {
    /* De erkenning vervalt één dag VOOR de peildatum, en die datum wordt
       afgeleid en niet vastgelegd. */
    const verval = iso(plusDagen(new Date(`${NA_ALLES}T12:00:00Z`), -1));
    const r = metRegister({
      uitspraken: aanmeldingen({
        erkenning: { op: '2026-12-04', waarom: 'toets', herstel_voor: verval },
      }),
    });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: NA_ALLES });
      assert.equal(u.uitslag, 'FAIL',
        'Dit is het verschil tussen erkennen en wegkijken. Doen: laat de erkenning VERVALLEN op '
        + `herstel_voor; daarna blokkeert de bevinding alsnog. Regel:\n${u.tabelregel}`);
      assert.ok(u.blok.some((b) => b.includes(`de ERKENNING is op ${verval}`)),
        `Doen: zeg dat de ERKENNING is verlopen en niet alleen de inhoud. Gevonden:\n${u.blok.join('\n')}`);
    } finally { r.op(); }
  });

  test('een erkenning zonder herstel_voor is blokkerend', () => {
    const r = metRegister({
      uitspraken: aanmeldingen({ erkenning: { op: '2026-12-04', waarom: 'toets' } }),
    });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: NA_ALLES });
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
      const u = draaiPoort({ register: r.pad, peildatum: VOOR_ALLES });
      assert.equal(u.uitslag, 'FAIL');
      const nietAangemeld = u.blok.filter((b) => b.includes('staat NIET in data/seo/vervaldata.json'));
      assert.equal(nietAangemeld.length, SITE.length,
        `Elk van de ${SITE.length} op de site gevonden uitspraken hoort te worden gemeld zodra het `
        + 'register leeg is. Doen: detecteer op de HTML en niet op het register; een poort die alleen '
        + `zijn eigen register leest, vindt nooit nieuwe tijdgebonden inhoud. Gevonden:\n${u.blok.join('\n')}`);
    } finally { r.op(); }
  });

  test('een aangemelde uitspraak die niet op de pagina staat, is blokkerend', () => {
    const r = metRegister({
      uitspraken: [
        ...aanmeldingen({ erkenning: ERKEND }),
        { route: SITE[0].route, uitspraak: 'sluit 1 januari 2030', onderwerp: 'een zin die er niet staat' },
      ],
    });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: NA_ALLES });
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
    const r = metRegister({ uitspraken: aanmeldingen() });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: BINNEN_DERTIG });
      assert.equal(u.uitslag, 'PASS', `${u.tabelregel}\n${u.blok.join('\n')}`);
      const vooraf = u.blok.filter((b) => b.includes('verloopt over'));
      assert.ok(vooraf.length >= 1,
        `Doen: waarschuw bij een uitspraak die binnen dertig dagen verloopt. Op ${BINNEN_DERTIG} `
        + `ligt de vroegste datum (${iso(VROEGSTE)}) veertien dagen weg. Gevonden:\n${u.blok.join('\n')}`);
      assert.ok(vooraf.some((b) => b.includes(SITE.find((x) => +x.datum === +VROEGSTE).uitspraak)),
        `Doen: noem de uitspraak die het eerst verloopt. Gevonden:\n${vooraf.join('\n')}`);
      assert.match(vooraf[0], /BLOKKEERT deze poort/,
        'Doen: zeg wat er GEBEURT na die datum. Een waarschuwing zonder gevolg wordt gelezen als een '
        + 'opmerking.');
      assert.match(vooraf[0], /rvo\.nl/,
        'Doen: geef de BRON mee uit het register. Wie de inhoud moet bijwerken, moet weten waar hij '
        + 'de actuele stand haalt.');
    } finally { r.op(); }
  });

  test('ruim vóór de vervaldatum is er geen waarschuwing — de drempel doet werk', () => {
    /* DE KOPPELING EN NIET DE OMGEVING: dezelfde pagina's en hetzelfde
       register, alleen een andere peildatum. Zonder dit tegenvoorbeeld zou een
       waarschuwing die ALTIJD verschijnt, net zo goed slagen. */
    const r = metRegister({ uitspraken: aanmeldingen() });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: VOOR_ALLES });
      assert.equal(u.uitslag, 'PASS', `${u.tabelregel}\n${u.blok.join('\n')}`);
      assert.equal(u.blok.filter((b) => b.includes('verloopt over')).length, 0,
        `Op ${VOOR_ALLES} ligt de dichtstbijzijnde datum (${iso(VROEGSTE)}) negentig dagen weg — `
        + `buiten de drempel van dertig dagen. Gevonden:\n${u.blok.join('\n')}`);
    } finally { r.op(); }
  });
});

describe('de detector onderscheidt vooruitkijken van terugkijken', () => {
  test('een leesdatum en een verleden tijd worden NIET als tijdgebonden gelezen', () => {
    /* DE VAL DIE DEZE TOETS DICHTHOUDT. /subsidies draagt tientallen keren
       "Gecontroleerd op <datum>", een zin "gesloten op 1 oktober 2026" en sinds
       de inhoudsreparatie ook "was open tot en met <datum>". Dat zijn een
       LEESDATUM en twee VERLEDEN TIJDEN: alle drie kloppen. Een detector die ze
       meeneemt, meldt elke bronregel op de site als verlopen inhoud en wordt dan
       uitgezet.

       DE EIGENSCHAP EN NIET HET GETAL. Hier stond `/6 verschillend/`, en dat
       getal was de stand van /subsidies op 4 december 2026 — het bewoog mee met
       de inhoud en hield daarmee de oude inhoud vast. Wat de poort moet doen is
       VEEL MINDER uitspraken vinden dan er datums op de site staan; dat is wat
       het onderscheid vooruit/terug betekent, en het blijft waar bij elke
       inhoud. */
    const u = draaiPoort({ peildatum: BINNEN_DERTIG });
    const gevonden = Number((/(\d+) verschillend/.exec(u.tabelregel) || [])[1]);
    assert.equal(gevonden, SITE.length,
      `de detector vindt ${gevonden} verschillende uitspraken terwijl de meting met een leeg `
      + `register er ${SITE.length} gaf. Regel:\n${u.tabelregel}`);

    /* HOEVEEL DATUMS ER OP DIE PAGINA STAAN, wordt geteld en niet aangenomen.
       Zou de detector ze allemaal meenemen, dan stond hier hetzelfde getal. */
    const pagina = SITE[0].route === PROEF_ROUTE
      ? PROEF_HTML
      : readFileSync(join(WORTEL, `${SITE[0].route}.html`), 'utf8');
    const alleDatums = [...pagina.matchAll(
      /\d{1,2}\s+(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)\s+\d{4}/gi
    )].length;
    assert.ok(alleDatums > gevonden * 2,
      'Doen: neem alleen werkwoorden mee die VOORUITKIJKEN. "gecontroleerd op", "gesloten op" en '
      + `"was open tot en met" horen er niet bij. Op /${SITE[0].route} staan ${alleDatums} datums en `
      + `de poort meldt ${gevonden} uitspraken; dat verschil IS het onderscheid dat deze poort maakt.`);
  });

  test('met een peildatum vóór alle data is er niets verlopen en toch wel gemeten', () => {
    /* DE KOPPELING EN NIET DE OMGEVING. Deze toets meet dat de poort met de
       PEILDATUM rekent: dezelfde pagina's, dezelfde uitspraken, nul verlopen.
       Zonder dit paar zou een groene poort ook kunnen betekenen dat hij niets
       heeft gelezen — en daarom staat het aantal gemeten uitspraken er naast
       het aantal verlopen. */
    const r = metRegister({ uitspraken: aanmeldingen() });
    try {
      const u = draaiPoort({ register: r.pad, peildatum: VOOR_ALLES });
      assert.equal(u.uitslag, 'PASS', `${u.tabelregel}\n${u.blok.join('\n')}`);
      assert.match(u.tabelregel, new RegExp(`${SITE.length} verschillend`),
        `de poort hoort dezelfde ${SITE.length} uitspraken te vinden. Regel:\n${u.tabelregel}`);
      assert.match(u.tabelregel, /0 verlopen/,
        `Op ${VOOR_ALLES} lag geen van de data in het verleden. Regel:\n${u.tabelregel}`);
    } finally { r.op(); }
  });
});
