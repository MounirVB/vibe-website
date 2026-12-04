/* ============================================================================
   TOETS — DE TWEE RELEASEPOORTEN METEN WERKELIJK IETS
   ----------------------------------------------------------------------------
   `releasebranch.mjs` (§58) en `herstelproef.mjs` (§60) zijn beide poorten die
   PASS kunnen zeggen. Een poort die altijd PASS zegt, is gevaarlijker dan geen
   poort: zij geeft dekking zonder meting.

   DEZE TOETS DRAAIT ZE DAAROM ECHT, en controleert twee dingen per poort:
   wat zij op de huidige boom zegt, en of zij een GEPLANTE overtreding vindt.
   Dat tweede is de mutatieproef, en zij heeft zich bij het schrijven van deze
   poorten al twee keer terugbetaald:

     · `releasebranch.mjs` controle 3 zocht op het WOORD 'capaciteitskaart' en
       meldde 378 publieke bestanden. Allemaal onterecht — kennispagina's die
       het woord gebruiken. Een poort die op een woord matcht in plaats van op
       een vorm, is in dit project nu vier keer gezet.
     · controle 9 vond meteen een ECHT gat:
       `/api/intern/rapportage/testadapters` gaf de volledige HTML van elk
       bericht en de velden van elke lead terug ZONDER sleutelcontrole.

   DE POORTEN WORDEN ALS KINDPROCES GEDRAAID, met `--json`. Dat is trager dan
   hun functies importeren en het meet wat er werkelijk gebeurt: de exitcode,
   de uitvoer en het feit dat het script zelfstandig draait.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/* ============================================================================
   DE MUTATIEPROEVEN RAKEN DE ECHTE WERKBOOM — en dat mag niet parallel.
   ----------------------------------------------------------------------------
   Twee van de toetsen hieronder planten met OPZET een overtreding in een
   GEVOLGD bestand en draaien dan de poort; dat is de enige manier om te meten
   of de poort werkelijk iets vindt. Zij zetten het bestand in `finally` terug.

   DAT GING ÉÉN KEER MIS, en het was geen theoretisch risico. `scripts/toets.mjs`
   draait de suite PARALLEL. Tijdens de zes seconden dat de geplante regel in
   `scripts/dev-server.mjs` stond, las een gelijktijdige toets dat bestand en
   werd rood — en een andere sessie rapporteerde die rode toets terecht als een
   bevinding op MIJN werk. Een toets die andere toetsen laat falen, is erger dan
   een ontbrekende toets: hij maakt elke uitslag onbetrouwbaar.

   DE OPLOSSING IS NIET "SNELLER TERUGZETTEN". Het venster blijft bestaan.
   Daarom draaien deze twee proeven ALLEEN als `VIBE_MUTATIE_IN_BOOM=1` staat,
   en zet `scripts/oplevering.mjs` die variabele in een EIGEN, seriële meting.
   Zonder de variabele slaan zij over MET een luide melding — nooit stil, want
   een overgeslagen mutatieproef die niemand ziet, is een poort zonder meting.
   ========================================================================== */
const IN_BOOM = process.env.VIBE_MUTATIE_IN_BOOM === '1';
const OVERSLAAN = {
  skip: !IN_BOOM
    && 'VIBE_MUTATIE_IN_BOOM is niet 1. Deze proef plant een overtreding in een GEVOLGD bestand '
    + 'en zou daarmee gelijktijdige toetsen rood maken. Hij draait serieel in '
    + '`scripts/oplevering.mjs` (meting `mutatie-releasepoorten`).',
};

function draai(script, args = []) {
  const r = spawnSync('node', [join('scripts', 'release', script), ...args], {
    cwd: WORTEL, encoding: 'utf8', timeout: 600000,
  });
  /* De JSON staat ACHTER de leesbare uitvoer; `--json` onderdrukt die uitvoer
     bij de releasebranch wel en bij de herstelproef ook, maar beide schrijven
     de JSON met `console.log`. Het laatste JSON-object is dus de uitkomst. */
  const tekst = r.stdout || '';
  const begin = tekst.indexOf('{');
  let json = null;
  if (begin >= 0) {
    try { json = JSON.parse(tekst.slice(begin)); } catch { json = null; }
  }
  return { code: r.status, json, stdout: tekst, stderr: r.stderr || '' };
}

/* ========================================================================== */
describe('releasebranch.mjs — de negen controles van §58', () => {
  const uitkomst = draai('releasebranch.mjs', ['--json']);

  test('de poort draait en levert een leesbare uitkomst', () => {
    assert.ok(uitkomst.json, `geen JSON uit de poort. stderr: ${uitkomst.stderr.slice(0, 400)}`);
    assert.equal(typeof uitkomst.json.oordeel, 'string');
  });

  test('er zijn precies negen controles VOOR §58, en §58 noemt er negen', () => {
    /* HET AANTAL STAAT ALS LITERAL. §58 somt negen voorwaarden op; zou er een
       controle verdwijnen, dan hoort dat op te vallen en niet stil te gaan.

       DE TELLING GAAT PER PARAGRAAF, en dat is strenger dan "het zijn er
       negen". Die vorm stond hier eerst, en zij kan niet onderscheiden tussen
       een verdwenen §58-controle en een toegevoegde controle over een ander
       onderwerp: het totaal blijft dan gelijk. Sinds er ook een controle voor
       §45 bij staat, zou de oude vorm bovendien rood staan op een UITBREIDING
       in plaats van op een verlies. */
    const voorwaarden = uitkomst.json.controles.filter((c) => c.paragraaf === 58 && c.voorwaarde);
    assert.equal(voorwaarden.length, 9,
      `${voorwaarden.length} VOORWAARDEN voor §58 (van ${uitkomst.json.controles.length} controles in `
      + 'totaal). §58 noemt negen voorwaarden: geen secrets, geen vertrouwelijke dossiers, geen '
      + 'ongeautoriseerde brongegevens, geen interne prijsconfiguratie, geen testklanten, geen '
      + 'testmailadressen, geen lokale machinepaden, geen ongewenste debugfunctionaliteit, geen '
      + 'onbedoelde openbare beheerroutes.');
  });

  test('een controle die GEEN §58-voorwaarde is, is als zodanig gemerkt', () => {
    /* HET VELD `voorwaarde` SCHEIDT DE NEGEN VAN DE REST, en zonder dat
       onderscheid is de telling hierboven niet te maken. §58 draagt namelijk
       twee soorten eisen: de negen opgesomde voorwaarden, en de kopregel
       "Bereid een schone, REPRODUCEERBARE lokale releasebranch voor". Die
       laatste is een eigen controle en geen tiende voorwaarde. */
    for (const c of uitkomst.json.controles) {
      assert.equal(typeof c.voorwaarde, 'boolean',
        `controle ${c.nr} (${c.naam}) zegt niet of zij een §58-voorwaarde is`);
    }
    const overig = uitkomst.json.controles.filter((c) => !c.voorwaarde);
    assert.ok(overig.length > 0,
      'elke controle heet een §58-voorwaarde; dan is de §45-classificatie er stil een van gemaakt');
  });

  test('de reproduceerbaarheid van §58 wordt GEMETEN en niet beweerd', () => {
    /* §58 vraagt een SCHONE, REPRODUCEERBARE lokale releasebranch. Dit script
       maakt die branch met opzet niet — meerdere sessies in één repository —
       en daarmee bleef "reproduceerbaar" een woord zonder meting: er werd een
       commando afgedrukt en verder niets.

       Wat er nu wordt gemeten is de IDENTITEIT van wat op die branch zou komen
       te staan: de commit-SHA plus een hash over elke gevolgde blob. Dezelfde
       oplossing die §79 voor de ZIP gebruikt. */
    const c = uitkomst.json.controles.find((x) => /reproduceerbaar/.test(x.naam));
    assert.ok(c, 'er is geen controle op de reproduceerbaarheid van de voorbereiding');
    assert.equal(c.paragraaf, 58);
    assert.equal(c.ok, true, `de reproduceerbaarheidscontrole staat op FOUT: ${JSON.stringify(c.bevindingen)}`);
    assert.ok(c.manifest, 'de controle levert geen manifest op');
    assert.match(c.manifest.sha, /^[0-9a-f]{40}$/, 'het manifest draagt geen volledige commit-SHA');
    assert.match(c.manifest.boomhash, /^[0-9a-f]{64}$/, 'het manifest draagt geen SHA-256 over de boom');
    assert.ok(c.manifest.bestanden > 100,
      `het manifest draagt ${c.manifest.bestanden} bestanden; over een lege set legt hij niets vast`);
    /* DE AFGEKORTE SHA DIE DE POORT AFDRUKT, MOET DIE VAN HET MANIFEST ZIJN.
       Anders drukt zij een branchcommando af dat naar een andere commit wijst
       dan het manifest beschrijft — en dan legt het manifest iets anders vast
       dan er gemaakt zou worden. */
    assert.equal(typeof uitkomst.json.sha, 'string');
    assert.ok(c.manifest.sha.startsWith(uitkomst.json.sha),
      `het afgedrukte '${uitkomst.json.sha}' is geen voorvoegsel van de manifest-SHA ${c.manifest.sha}`);
  });

  test('het manifest is tweemaal hetzelfde — twee runs van de poort', () => {
    /* EEN MANIFEST DAT PER RUN VERANDERT LEGT NIETS VAST. De controle
       vergelijkt al twee metingen binnen één run; deze toets doet het over
       twee RUNS, want een tijdstempel of een telling die meeloopt, zou binnen
       één run gelijk kunnen blijven. */
    const twee = draai('releasebranch.mjs', ['--json']);
    assert.ok(twee.json, 'de tweede run gaf geen JSON');
    const een = uitkomst.json.controles.find((x) => /reproduceerbaar/.test(x.naam));
    const b = twee.json.controles.find((x) => /reproduceerbaar/.test(x.naam));
    assert.equal(b.manifest.boomhash, een.manifest.boomhash,
      'twee runs geven een andere boomhash; dan is de voorbereiding niet reproduceerbaar');
    assert.equal(b.manifest.bestanden, een.manifest.bestanden);
  });

  test('elke controle noemt WELKE paragraaf zij dient', () => {
    /* Zonder dit veld is de telling hierboven niet te maken, en zou een
       controle zonder herkomst stil meetellen. */
    for (const c of uitkomst.json.controles) {
      assert.equal(typeof c.paragraaf, 'number',
        `controle ${c.nr} (${c.naam}) draagt geen paragraafnummer`);
      assert.ok(c.paragraaf > 0);
    }
  });

  test('de §45-classificatie staat erbij, en op de JUISTE noemer', () => {
    /* §45 vraagt "welke onderdelen zijn geschikt voor de publieke
       website-REPOSITORY". De negen §58-controles draaien op de publieke SET
       van railpack.json; daar valt docs/** buiten. Deze controle moet dus een
       grotere noemer hebben dan die negen. */
    const c = uitkomst.json.controles.find((x) => x.paragraaf === 45);
    assert.ok(c, '§45 heeft geen controle in de releasebranch-poort');
    const gevolgd = Number((c.toelichting.match(/^(\d+)\s+gevolgde/) || [])[1]);
    assert.ok(Number.isInteger(gevolgd), `de §45-controle noemt geen aantal: ${c.toelichting}`);
    assert.ok(gevolgd > uitkomst.json.publiek,
      `de §45-controle beoordeelt ${gevolgd} bestanden en de publieke set is ${uitkomst.json.publiek}; `
      + 'dan draait zij op dezelfde of een kleinere noemer en mist zij docs/** opnieuw');
  });

  test('elke controle noemt wat zij heeft doorzocht', () => {
    for (const c of uitkomst.json.controles) {
      assert.ok(c.toelichting && c.toelichting.length > 10,
        `controle ${c.nr} (${c.naam}) zegt niet wat zij heeft doorzocht; dan is PASS geen meting`);
    }
  });

  test('de scope is niet leeg — anders bewijst de poort niets', () => {
    assert.ok(uitkomst.json.publiek > 100,
      `slechts ${uitkomst.json.publiek} publieke bestanden; een poort over een lege set zegt altijd GOED`);
    assert.ok(uitkomst.json.intern > 100, `slechts ${uitkomst.json.intern} interne bestanden`);
  });

  test('de huidige boom komt door alle negen', () => {
    const fout = uitkomst.json.controles.filter((c) => !c.ok);
    assert.deepEqual(fout.map((c) => `${c.nr} · ${c.naam}: ${(c.bevindingen || []).slice(0, 3).join(' | ')}`), [],
      'de boom komt niet door de releasecontroles; los de bevindingen op of leg vast waarom zij blijven staan');
    assert.equal(uitkomst.json.oordeel, 'PASS');
    assert.equal(uitkomst.code, 0);
  });

  test('controle 9 VINDT een interne route zonder grendel — mutatieproef', OVERSLAAN, () => {
    /* DE ZWAARSTE MUTATIEPROEF van dit bestand, en zij gaat over het gat dat
       deze controle werkelijk heeft gevonden. Er wordt een interne route
       ZONDER grendel in de ontwikkelserver geplant; de poort hoort daarover te
       vallen. Daarna wordt het bestand teruggezet.

       DE TERUGZETTING GEBEURT IN `finally`. Zonder dat zou een falende
       assertie een gewijzigde dev-server achterlaten — en dan is de volgende
       suiterun rood om een reden die niets met de code te maken heeft. */
    const pad = join(WORTEL, 'scripts', 'dev-server.mjs');
    const origineel = readFileSync(pad, 'utf8');
    const anker = "app.use('/api/intern/beheer', sleutelgrendel(), maakNiveauRoutes({";
    assert.ok(origineel.includes(anker),
      'het anker voor de mutatieproef staat niet meer in dev-server.mjs; werk deze toets bij');
    try {
      writeFileSync(pad, origineel.replace(
        anker,
        "app.get('/api/intern/geplant-gat', (_q, s) => s.json({ ok: true }));\n"
        + `${anker}`,
      ));
      const na = draai('releasebranch.mjs', ['--json']);
      assert.ok(na.json, 'de poort gaf geen JSON tijdens de mutatieproef');
      const c9 = na.json.controles.find((c) => c.nr === 9);
      assert.equal(c9.ok, false,
        'een interne route ZONDER sleutelgrendel kwam door controle 9. Die controle bestaat precies '
        + 'hiervoor: app.use(pad, router) neemt de middleware van een ANDERE router op dat pad niet '
        + 'over, dus een pad kan beveiligd lijken en open staan.');
      assert.ok(c9.bevindingen.some((b) => /geplant-gat/.test(b)),
        `de bevinding noemt de geplante route niet: ${JSON.stringify(c9.bevindingen)}`);
      assert.equal(na.json.oordeel, 'FAIL');
      assert.notEqual(na.code, 0, 'de poort gaf exitcode 0 bij een gevonden gat');
    } finally {
      writeFileSync(pad, origineel);
    }
  });

  test('controle 7 VINDT een machinepad — mutatieproef in een GEVOLGD bestand', OVERSLAAN, () => {
    /* HET BESTAND MOET GEVOLGD ZIJN, en dat was mijn eerste fout in deze
       toets. De poort bepaalt haar scope met `git ls-files`: een ONGEVOLGD
       bestand komt nooit in een release en hoort dus ook niet in de scope.
       Een mutatieproef op een nieuw, ongevolgd bestand meet daarom niets — hij
       gaf 'kwam door controle 7' terwijl de poort het bestand nooit heeft
       gezien.

       Er wordt daarom aan een BESTAAND gevolgd bestand een regel toegevoegd,
       en die wordt in `finally` teruggedraaid. */
    const pad = join(WORTEL, 'data', 'voorbeeld', 'portefeuille-voorbeeld.csv');
    const origineel = readFileSync(pad, 'utf8');
    try {
      /* Het pad wordt SAMENGESTELD en staat niet als literal in dit bestand:
         toetsbestanden staan met opzet buiten de scope van de poort, dus een
         literal hier zou niets verraden — maar een samengesteld pad maakt ook
         voor een lezer duidelijk dat dit geen echt pad is. */
      const verzonnen = ['', 'Users', 'eenverzonnennaam', 'projects', 'iets', ''].join('/');
      writeFileSync(pad, `${origineel}# gemeten in ${verzonnen}bestand.txt\n`);
      const na = draai('releasebranch.mjs', ['--json']);
      assert.ok(na.json, 'de poort gaf geen JSON tijdens de mutatieproef');
      const c7 = na.json.controles.find((c) => c.nr === 7);
      assert.equal(c7.ok, false, 'een absoluut gebruikerspad kwam door controle 7');
      assert.ok(c7.bevindingen.some((b) => /portefeuille-voorbeeld\.csv/.test(b)),
        `de bevinding noemt het geplante bestand niet: ${JSON.stringify(c7.bevindingen.slice(0, 5))}`);
    } finally {
      writeFileSync(pad, origineel);
    }
  });

  test('de poort maakt GEEN branch en commit niets', () => {
    /* §58: "Behoud de bestaande ontwikkelbranch. Push niets." De poort hoort
       dus te CONTROLEREN en niets te veranderen. Gemeten op de uitvoer: zij
       drukt de commandos af die de directie zelf kan geven. */
    const bron = readFileSync(join(WORTEL, 'scripts', 'release', 'releasebranch.mjs'), 'utf8');
    const code = bron.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const verboden of ['switch -c', 'checkout -b', 'commit', 'push', 'reset --hard', 'clean -']) {
      assert.ok(!new RegExp(`git\\(\\s*['"\`][^)]*${verboden.split(' ')[0]}`).test(code),
        `de poort voert mogelijk 'git ${verboden}' uit; zij hoort niets te veranderen`);
    }
    const tak = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: WORTEL, encoding: 'utf8' });
    assert.equal(tak.stdout.trim().startsWith('release/'), false,
      'HEAD staat op een release-branch; de poort heeft de tak verplaatst');
  });
});

/* ========================================================================== */
describe('herstelproef.mjs — §60: een procedure zonder testbewijs is onvoldoende', () => {
  const uitkomst = draai('herstelproef.mjs', ['--json']);

  /* ==========================================================================
     DEZE TOETS PINDE HET DEFECT VAST, en dat is in dit project al eens eerder
     gebeurd. Hij eiste `totaal === 7` — en zijn EIGEN faalboodschap somde de
     NEGEN onderdelen van §60 op. Zolang de proef zeven onderdelen draaide,
     stond hij groen en bevestigde hij het gat in plaats van het te vinden.

     Hij is nu omgedraaid: de noemer komt uit de proef zelf (`paragraaf_60`),
     die haar op haar beurt tegen de opdracht laat leggen door
     `herstelproef-dekking.test.mjs`. Een getal staat hier niet meer.
     ====================================================================== */
  test('de proef draait en zet ELK onderdeel van §60 terug', () => {
    assert.ok(uitkomst.json, `geen JSON uit de herstelproef. stderr: ${uitkomst.stderr.slice(0, 400)}`);
    assert.ok(Array.isArray(uitkomst.json.paragraaf_60) && uitkomst.json.paragraaf_60.length > 0,
      'de proef draagt geen §60-register; dan is er geen noemer en meet deze toets niets');
    assert.equal(uitkomst.json.totaal, uitkomst.json.paragraaf_60.length,
      `${uitkomst.json.totaal} onderdelen tegen ${uitkomst.json.paragraaf_60.length} in §60: `
      + uitkomst.json.paragraaf_60.join(', '));

    const nietGedraaid = uitkomst.json.onderdelen.filter((o) => o.gedraaid === false);
    assert.deepEqual(nietGedraaid.map((o) => o.naam), [],
      'een onderdeel kon niet draaien; dat is NIET GEDRAAID en geen PASS — '
      + 'ontbreekt PostgreSQL op deze machine, dan is dat de reden');

    const mislukt = uitkomst.json.onderdelen.filter((o) => !o.ok);
    assert.deepEqual(mislukt.map((o) => o.naam), [], 'een onderdeel is niet teruggezet');
    assert.equal(uitkomst.json.oordeel, 'PASS');
    assert.equal(uitkomst.code, 0);
  });

  test('elk onderdeel heeft WERKELIJK schade gehad voordat het werd teruggezet', () => {
    /* ZONDER DEZE STAP MEET DE PROEF NIETS. Een vergelijking van een map met
       zichzelf klopt altijd; alleen schade ertussenin maakt het een proef. */
    for (const o of uitkomst.json.onderdelen) {
      const stuk = o.stappen.find((s) => s.hoe === 'stukmaken');
      assert.ok(stuk, `${o.naam} heeft geen stukmaak-stap`);
      assert.equal(stuk.ok, true, `${o.naam}: ${stuk.toelichting}`);
    }
  });

  test('de negatieve proef MISLUKT, zoals zij hoort te doen', () => {
    /* De sluitsteen: een BESCHADIGDE back-up moet een afwijkende vingerafdruk
       opleveren. Doet zij dat niet, dan vergelijkt de proef iets anders dan
       wij denken en is elke HERSTELD-regel erboven zonder waarde. */
    assert.equal(uitkomst.json.negatieve_proef.mislukt, true,
      uitkomst.json.negatieve_proef.toelichting);
  });

  test('de proef vergelijkt op INHOUD en niet op aantal bestanden of tabellen', () => {
    for (const o of uitkomst.json.onderdelen) {
      assert.ok(o.begin?.hash && o.na?.hash, `${o.naam} draagt geen begin- en eindvingerafdruk`);
      assert.equal(o.na.hash, o.begin.hash, `${o.naam}: de vingerafdrukken wijken af`);
      /* TWEE SOORTEN ONDERDELEN, TWEE MATEN. Een mapproef meet bytes; een
         databaseproef meet tabellen met hun rijen. Nul van allebei betekent
         dat er niets is klaargezet en dus niets is gemeten. */
      const omvang = typeof o.begin.bytes === 'number' ? o.begin.bytes : o.begin.tabellen;
      assert.equal(typeof omvang, 'number',
        `${o.naam} draagt geen omvangsmaat; dan is niet te zien of er iets stond`);
      assert.ok(omvang > 0, `${o.naam} heeft nul omvang; dan is er niets gemeten`);
    }
  });

  test('de proef raakt de echte opslag, de echte data en git NIET aan', () => {
    const bron = readFileSync(join(WORTEL, 'scripts', 'release', 'herstelproef.mjs'), 'utf8');
    const code = bron.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

    /* GEEN GIT-HANDELING EN GEEN SHELL. Er werken meerdere sessies in deze
       repository; een `git reset` of `git clean` hier zou werk van een andere
       sessie kunnen opruimen. De rollback wordt daarom op een KOPIE gemeten.

       DEZE ASSERTIE WAS `!/spawnSync|execSync|exec\(/` met de boodschap "zij
       start een kindproces". Dat kon zij ook niet anders: er was geen
       databaseproef. §60 vraagt die wél, en een pg_dump is geen JavaScript.

       De eis is daarom scherper geworden in plaats van ruimer: een shell mag
       nog steeds niet (`execSync`, `exec(`, `spawnSync` blijven verboden), en
       van de kindprocessen die er wél zijn moet ELK van de vijf toegestane
       PostgreSQL-programma's zijn. `git` mag door dit script nooit worden
       aangeroepen. */
    assert.ok(!/\bspawnSync\b|\bexecSync\b|\bexec\(/.test(code),
      'de herstelproef roept een shell of een ongebonden kindproces aan');

    const TOEGESTAAN = new Set(['initdb', 'pg_ctl', 'psql', 'pg_dump', 'pg_restore']);
    const alle = [...code.matchAll(/execFileSync\(/g)].length;
    const gebonden = [...code.matchAll(/execFileSync\(\s*join\(pgMap,\s*\w+\)\s*,/g)].length;
    assert.ok(alle > 0,
      'er is geen enkel kindproces meer; dan draait de databaseproef van §60 niet');
    assert.equal(gebonden, alle,
      `${alle - gebonden} van de ${alle} execFileSync-aanroepen starten iets anders dan een `
      + 'programma uit de PostgreSQL-map; alleen `join(pgMap, <naam>)` is toegestaan');
    /* En de BINAIRE NAMEN die het script doorgeeft, staan op de lijst. */
    const namen = [...code.matchAll(/draai\(\s*'([a-z_]+)'/g)].map((m) => m[1]);
    assert.ok(namen.length > 0, 'er worden geen programmanamen doorgegeven; dan meet deze regel niets');
    for (const n of namen) {
      assert.ok(TOEGESTAAN.has(n), `het script roept '${n}' aan; alleen de vijf pg-programma's mogen`);
    }
    assert.ok(!/['"`]git['"`]/.test(code),
      'de herstelproef noemt git als programma; zij hoort geen git-handeling te doen');

    /* ELKE `rmSync` MOET BINNEN DE WEGWERPMAP VALLEN. De proef verwijdert met
       opzet bestanden — dat is de schade — en de enige garantie dat dat niet in
       de echte boom gebeurt, is dat elk pad onder `mkdtempSync` hangt. */
    assert.ok(/mkdtempSync\(/.test(code), 'de proef maakt geen wegwerpmap aan');
    for (const m of code.matchAll(/rmSync\(\s*([^,)]+)/g)) {
      const doel = m[1].trim();
      assert.ok(/^(?:werk|bron|join\(bron|join\(werk|pad|p|q)\b/.test(doel),
        `rmSync op '${doel}' — dat is niet aantoonbaar een pad binnen de wegwerpmap`);
    }

    /* En de echte opslagmap van deze machine mag niet in de bron voorkomen. */
    assert.ok(!/RAPPORT_OPSLAG/.test(code),
      'de herstelproef leest RAPPORT_OPSLAG; zij hoort de ECHTE rapportages niet aan te raken');
  });
});
