/* ============================================================================
   TOETS — DE EINDOPLEVERING DEKT §79 EN HOUDT ZICH AAN §80
   ----------------------------------------------------------------------------
   §79 somt ZEVENENDERTIG onderdelen op. §80 zegt waarom dat nauw ligt: *"De
   vorige ZIP vertegenwoordigde niet de definitieve commit. Voorkom
   herhaling."*

   DEZE TOETS DRAAIT HET SCRIPT NIET VOLLEDIG. Een echte ronde draait vijftien
   metingen, waaronder drie die een server starten en één die de mutatieproef
   doet; dat duurt tientallen minuten. Wat hier wordt getoetst, is of het
   script de juiste DEKKING en de juiste WEIGERINGEN heeft — plus één droge
   ronde die de zevenendertig mappen werkelijk vult.

   DE ZWAARSTE HAAK is de weigering bij een vuile werkboom. Zonder die
   weigering is elke SHA in het pakket een bewering, en dat is precies wat §80
   wil voorkomen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = join(WORTEL, 'scripts', 'eindoplevering.mjs');
const BRON = readFileSync(SCRIPT, 'utf8');
const CODE = BRON.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/* ========================================================================== */
describe('de zevenendertig onderdelen van §79', () => {
  /* DE LIJST STAAT ALS LITERAL, in de volgorde van §79. Zou een onderdeel
     verdwijnen of van naam veranderen, dan hoort dat op te vallen. De namen
     zijn de MAPNAMEN in de ZIP; een ontvanger moet ze naast de opdracht kunnen
     leggen. */
  const ZEVENENDERTIG = [
    [1, 'directiesamenvatting'],
    [2, 'strategic-baseline'],
    [3, 'requirementsmatrix'],
    [4, 'implementatiestatus'],
    [5, 'architectuurbesluiten'],
    [6, 'commerciele-keten'],
    [7, 'rapportageniveaus-1-2-3'],
    [8, 'voorbeeldrapportages'],
    [9, 'technische-bijlagen'],
    [10, 'businesscasevoorbeelden'],
    [11, 'offertevoorbeelden'],
    [12, 'website-integratiematrix'],
    [13, 'geografische-dekkingsanalyse'],
    [14, 'capacity-intelligence'],
    [15, 'databronregister'],
    [16, 'licentieregister'],
    [17, 'seo-publicatiebatches'],
    [18, 'geo-implementatie'],
    [19, 'authority-producten'],
    [20, 'dashboardbeelden'],
    [21, 'browserreizen'],
    [22, 'synchronisatieresultaten'],
    [23, 'kostenmodel'],
    [24, 'testresultaten'],
    [25, 'mutatietestresultaten'],
    [26, 'statische-analyse'],
    [27, 'security-review'],
    [28, 'secret-scanning'],
    [29, 'onafhankelijke-reviews'],
    [30, 'backup-en-herstelproef'],
    [31, 'lokale-startprocedure'],
    [32, 'productieconfiguratie'],
    [33, 'releaseplan'],
    [34, 'activeringsprocedure'],
    [35, 'rollbackprocedure'],
    [36, 'directie-actielijst'],
    [37, 'manifest'],
  ];

  test('alle zevenendertig zijn aangemeld, met het juiste nummer', () => {
    const aangemeld = [...CODE.matchAll(/onderdeel\((\d+), '([^']+)'/g)]
      .map((m) => [Number(m[1]), m[2]]);
    assert.equal(aangemeld.length, 37,
      `${aangemeld.length} onderdelen aangemeld. §79 noemt zevenendertig onderdelen; `
      + 'een onderdeel dat stil verdwijnt, is een onderdeel dat de directie niet krijgt.');
    assert.deepEqual(aangemeld, ZEVENENDERTIG,
      'de onderdelen of hun nummers wijken af van §79; werk de lijst bij MET de reden');
  });

  test('onderdeel 26 heet STATISCHE ANALYSE en niet typecheck', () => {
    /* §79 vraagt "Typecheckresultaten". Dit project heeft GEEN typecheck —
       gemeten: geen TypeScript, geen tsconfig.json, en package.json draagt
       alleen test, test:serieel en test:lijst. Wat er wél is, is een statische
       analyse in Node. Het onderdeel heet daarom naar wat het IS.

       Een onderdeel dat anders heet dan het is, is erger dan een ontbrekend
       onderdeel: de ontvanger vinkt 'typecheck' af en denkt dat er typen zijn
       gecontroleerd. */
    assert.ok(CODE.includes("onderdeel(26, 'statische-analyse'"),
      'onderdeel 26 heet niet statische-analyse');
    assert.ok(!existsSync(join(WORTEL, 'tsconfig.json')),
      'er bestaat nu een tsconfig.json; dan is een echte typecheck mogelijk en hoort onderdeel 26 '
      + 'te worden herzien');
    assert.match(BRON, /waarom-geen-typecheck\.md/,
      'er wordt niet uitgelegd waarom er geen typecheck is');
  });

  test('elk onderdeel schrijft iets, of legt uit waarom het leeg is', () => {
    /* Een lege map in een opleverpakket leest als een vergissing. Het script
       hoort dan een ONTBREEKT.md met de reden te schrijven. */
    assert.match(CODE, /ONTBREEKT\.md/, 'er is geen weg om een leeg onderdeel te verklaren');
    const voorkomens = (CODE.match(/ONTBREEKT\.md/g) || []).length;
    assert.ok(voorkomens >= 3,
      `slechts ${voorkomens} plek(ken) schrijven een ONTBREEKT.md; verwacht er ten minste drie `
      + '(de algemene vangnet plus de onderdelen die van een eerdere meting afhangen)');
  });
});

/* ========================================================================== */
describe('de tien controles van §80', () => {
  test('het script WEIGERT bij een vuile werkboom', () => {
    /* DE ZWAARSTE HAAK. Zonder deze weigering draagt het pakket een SHA die
       niet beschrijft wat erin zit — en dat is letterlijk de fout die §80
       benoemt. */
    assert.match(CODE, /if \(!voorStaat\.schoon\)/, 'de schone-boomcontrole ontbreekt');
    assert.match(CODE, /if \(!DROOG\) process\.exit\(1\)/,
      'een vuile boom stopt het script niet; dan kan er een niet-definitief pakket uitkomen');
  });

  test('de werkboom wordt VOOR en NA gemeten', () => {
    /* Zonder de tweede meting is niet te zien of het bouwen zelf de boom heeft
       veranderd — en dan is "reproduceerbaar" een aanname. */
    assert.match(CODE, /const voorStaat = werkboomstaat\(\)/);
    assert.match(CODE, /const naStaat = werkboomstaat\(\)/);
    assert.match(BRON, /reproduceerbaar/);
  });

  test('een blokkerende rode meting stopt het pakket', () => {
    assert.match(CODE, /blokkerendRood/, 'rode metingen worden niet geteld');
    assert.match(CODE, /if \(blokkerendRood && !DROOG\)/,
      'een blokkerende rode meting stopt het bouwen niet');
  });

  test('de ZIP wordt ONAFHANKELIJK uitgepakt en elk bestand opnieuw gehasht', () => {
    assert.match(CODE, /spawnSync\('unzip'/, 'de ZIP wordt niet uitgepakt');
    assert.match(CODE, /MANIFEST\.txt/,
      'het manifest wordt niet bij naam gezocht; let op: het heet MANIFEST.txt en is '
      + 'kolomgescheiden, geen markdowntabel');
    assert.match(CODE, /sha256\(vol\) !== hash/, 'de hashes worden niet nagerekend');
  });

  test('de manifestdekking wordt BEIDE kanten op gemeten', () => {
    /* De kant die het makkelijkst wordt overgeslagen: staat er een bestand in
       de ZIP dat NIET in het manifest voorkomt? §80 vraagt "volledige
       manifestdekking". */
    assert.match(CODE, /staat in de ZIP en NIET in het manifest/,
      'er wordt niet gemeten of de ZIP bestanden draagt die niet in het manifest staan');
  });

  test('NUL nagerekende regels is een BEVINDING en geen PASS', () => {
    /* Dit heeft zich meteen terugbetaald: de eerste versie zocht een
       markdowntabel in een MANIFEST.md die niet bestaat. Dan had de controle
       nul regels nagerekend en toch PASS gezegd. */
    assert.match(CODE, /gecontroleerd === 0/,
      'een verificatie die niets heeft nagerekend, kan nu PASS zeggen');
  });

  test('de ZIP komt op het BUREAUBLAD en de kopie wordt op SHA-256 vergeleken', () => {
    /* §79 vraagt de ZIP op het bureaublad, en `pakket.mjs` schrijft daar zelf
       naartoe: `join(HOME, 'Desktop', NAAM)`, met `--naam` uitsluitend als
       BESTANDSNAAM. Mijn eerste versie gaf hem `uitvoer/<naam>.zip` mee; dat
       werd `~/Desktop/uitvoer/<naam>.zip`, die map bestaat niet, en `zip`
       stierf met status 15 zonder leesbare oorzaak. */
    assert.match(CODE, /const zipPad = join\(bureaublad, ZIPNAAM\)/,
      'de ZIP wordt niet op het bureaublad verwacht; §79 vraagt hem daar');
    assert.match(CODE, /'--naam', ZIPNAAM/,
      "pakket.mjs krijgt een PAD als --naam; hij verwacht een bestandsnaam");
    assert.match(CODE, /sha256\(zipPad\) === sha256\(kopiePad\)/,
      'de kopie in uitvoer/ wordt niet met het origineel vergeleken');
  });

  test('het script bouwt GEEN tweede pakketscript (§7)', () => {
    /* Alles over geheimen, persoonsgegevens en manifesten blijft in
       `pakket.mjs`. Dit script is de dirigent. */
    assert.match(CODE, /'scripts\/pakket\.mjs'/, 'pakket.mjs wordt niet aangeroepen');
    for (const verboden of ['GEHEIMEN', 'PERSOONSGEGEVENS', 'createWriteStream']) {
      assert.ok(!CODE.includes(verboden),
        `het script draagt zelf '${verboden}'; dat hoort in pakket.mjs te blijven`);
    }
  });

  test('de echte rapportageopslag komt er NOOIT in', () => {
    /* Die staat buiten de repository en kan rapportages van echte aanvragers
       dragen. */
    assert.ok(!CODE.includes('RAPPORT_OPSLAG'),
      'het opleverscript leest RAPPORT_OPSLAG; de echte opslag hoort nooit in een pakket');
  });
});

/* ========================================================================== */
describe('de droge ronde vult werkelijk zevenendertig mappen', () => {
  test('--droog --snel bouwt de staging zonder in te pakken', () => {
    const r = spawnSync('node', ['scripts/eindoplevering.mjs', '--droog', '--snel'], {
      cwd: WORTEL, encoding: 'utf8', timeout: 900000,
    });
    const uit = r.stdout || '';
    assert.equal(r.status, 0, `exitcode ${r.status}; stderr: ${(r.stderr || '').slice(0, 400)}`);
    assert.match(uit, /DE ZEVENENDERTIG ONDERDELEN/);
    assert.match(uit, /er wordt niet ingepakt/);

    /* ======================================================================
       DEZE CONTROLE CODEERDE DE FOUT DIE ZIJ MOEST VINDEN.

       Zij eiste dat GEEN ENKEL onderdeel op nul bestanden uitkomt, met de
       toelichting "dan hoort er een ONTBREEKT.md in te staan". En precies dat
       was de fout: de lus schreef bij een mislukking een `ONTBREEKT.md` en
       telde die daarna MEE, dus kwam elk onderdeel op minstens één bestand uit
       en kon deze controle per definitie niet rood worden.

       GEMETEN op 5 december 2026 in de definitieve bouw: drie onderdelen
       droegen niets dan die aanmelding — 04-implementatiestatus ("ids is not
       iterable"), 20-dashboardbeelden en 25-mutatietestresultaten — en het
       opleverblad meldde "37 van 37".

       DE EIS IS NU DRIETALLIG. Een onderdeel is GEVULD, of AANGEMELD met een
       reden die het zelf heeft opgeschreven (een bewuste grens, bijvoorbeeld
       een meting die met --snel is overgeslagen), of MISLUKT doordat de
       vulfunctie gooide. Nul op MISLUKT is de eis; AANGEMELD mag en wordt
       geteld.

       Het AANTAL aangemelde onderdelen wordt AFGEDRUKT en niet geëist: in een
       droge ronde met --snel zijn er legitiem meer dan in een volle bouw, en
       een vast getal zou hier weer een anker worden.
       ==================================================================== */
    const regels = [...uit.matchAll(/^\s+(\d+) (\S+)\s+([\d.]+) bestand\(en\)(.*)$/gm)]
      .map((m) => ({
        nr: Number(m[1]),
        naam: m[2],
        n: Number(m[3].replace(/\./g, '')),
        stand: /MISLUKT/.test(m[4]) ? 'MISLUKT' : /AANGEMELD/.test(m[4]) ? 'AANGEMELD' : 'GEVULD',
      }));
    assert.equal(regels.length, 37, `${regels.length} onderdeelregels gelezen, verwacht 37`);

    const mislukt = regels.filter((x) => x.stand === 'MISLUKT');
    assert.deepEqual(mislukt.map((x) => `${x.nr} ${x.naam}`), [],
      'een onderdeel is MISLUKT: zijn vulfunctie gooide een fout. Dat is een defect en geen '
      + 'grens, en zo n onderdeel hoort niet als geleverd in een opleverpakket te staan.');

    /* Een onderdeel op nul moet een stand dragen. Zonder die regel zou een
       stille nul weer als geleverd lezen. */
    for (const x of regels.filter((x) => x.n === 0)) {
      assert.notEqual(x.stand, 'GEVULD',
        `onderdeel ${x.nr} ${x.naam} draagt nul bestanden en heet toch GEVULD`);
    }
    const aangemeldeOnderdelen = regels.filter((x) => x.stand === 'AANGEMELD');
    console.log(`  ${regels.filter((x) => x.stand === 'GEVULD').length} gevuld, `
      + `${aangemeldeOnderdelen.length} aangemeld met een reden`
      + (aangemeldeOnderdelen.length ? `: ${aangemeldeOnderdelen.map((x) => x.naam).join(', ')}` : ''));

    /* En de telling in het opleverblad moet die drie standen noemen in plaats
       van één getal. */
    assert.match(uit, /\d+ GEVULD · \d+ AANGEMELD · \d+ MISLUKT van 37/,
      'de bouw meldt geen drietallige onderdeelstand; dan dekt "37 van 37" weer een lege belofte');
  });
});

/* ============================================================================
   DE STAGINGMAP MOET VERS ZIJN, ANDERS BEWIJST HET PAKKET NIETS
   ----------------------------------------------------------------------------
   `uitvoer/eindoplevering/` werd per onderdeel aangemaakt en nooit opgeruimd.
   Een bestand dat uit een BRONmap verdwijnt — verwijderd, omgenoemd, of
   geredigeerd naar een andere naam — bleef daardoor in de staging staan en
   ging mee in de ZIP.

   §80 zegt: *"de oplevering komt uitsluitend uit de definitieve gecontroleerde
   commit."* Een pakket met een bestand dat in die commit niet meer bestaat,
   komt niet uit die commit.

   HET WERD GEVONDEN DOORDAT HET IN DE WEG ZAT. Bij het bouwen van de
   definitieve ZIP wees de secretscontrole twee reviewrapporten af; die werden
   geredigeerd; en daarna was de vraag "is deze melding een oude kopie of een
   echte treffer" niet te beantwoorden zonder de map met de hand weg te
   gooien. Een opleverstap waarvan je niet kunt zien of hij vers is, levert
   geen bewijs — dat is dezelfde grond waarom dit script weigert te draaien op
   een vuile werkboom.
   ========================================================================== */
describe('de eindoplevering begint met een lege stagingmap', () => {
  const bron = readFileSync(SCRIPT, 'utf8');

  test('STAGING wordt verwijderd vóór de onderdelen worden gevuld', () => {
    const weg = bron.indexOf('rmSync(STAGING');
    assert.ok(weg > 0,
      'de stagingmap wordt niet meer opgeruimd. Dan draagt het pakket bestanden die in de\n'
      + 'definitieve commit niet meer bestaan, en §80 eist juist dat de oplevering UITSLUITEND\n'
      + 'uit die commit komt.');

    /* De volgorde doet het werk: opruimen NA het vullen zou alles weggooien,
       opruimen na `mkdirSync(METINGMAP)` zou de metingen wissen. */
    const metingmap = bron.indexOf('mkdirSync(METINGMAP');
    assert.ok(metingmap > weg,
      'de stagingmap wordt opgeruimd NA het aanmaken van de metingmap; dan zijn de metingen weg');
    const vullen = bron.indexOf("const doel = join(STAGING, naam)");
    assert.ok(vullen > weg,
      'de stagingmap wordt opgeruimd NA het vullen van de onderdelen; dan is het pakket leeg');
  });

  test('de werkboomcontrole gaat nog VOOR het opruimen', () => {
    /* `uitvoer/eindoplevering/` is genegeerd, dus opruimen raakt de
       werkboomstaat niet — maar de volgorde hoort te kloppen zodat een vuile
       boom wordt gemeld voordat er iets wordt weggegooid. */
    const werkboom = bron.indexOf('1 · DE WERKBOOM');
    const weg = bron.indexOf('rmSync(STAGING');
    assert.ok(werkboom > 0 && werkboom < weg,
      'de werkboomcontrole staat niet meer voor het opruimen van de stagingmap');
  });
});
