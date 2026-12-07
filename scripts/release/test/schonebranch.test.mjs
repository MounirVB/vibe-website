/* ============================================================================
   DE SCHONE RELEASEBRANCH — DE POORT OP DE BOUWER
   ----------------------------------------------------------------------------
     node --test scripts/release/test/schonebranch.test.mjs

   WAT HIER WORDT GEMETEN. `schonebranch.mjs` bouwt werkelijk een boom en een
   wortelcommit; deze bundel toetst de drie beweringen waarop die bouw rust,
   en elke bewering met een TEGENPROEF erbij:

     1 · de verdeling — JA en ALLEEN_ZONDER_WAARDEN gaan mee, NEE niet, en een
         bestand zonder regel is een BEVINDING en geen keuze;
     2 · de keuring kan FOUT geven. Een keuring die alleen op de echte boom is
         gedraaid, meet "er was niets mis" en niet "zij zou het zien";
     3 · het machinepadpatroon onderscheidt `/home/<gebruiker>/` van
         `assets/home/` — de valse melding die bij de eerste run van dit
         script dertien keer afging.

   GEEN VASTGEPINDE OMGEVING. Er wordt geen boomhash, geen commit-sha en geen
   bestandsaantal van déze werkboom vastgelegd: dat verandert bij elke commit
   en zou de bundel in een verse werkboom laten falen. Wat wordt vastgelegd is
   de KOPPELING: dezelfde bouwer op een boom met en zonder een geweigerd
   bestand geeft twee verschillende uitslagen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  verdeel, keur, bouw, perBestand, VERBODEN_VOOROUDERS, voorbereiden,
  MACHINEPADEN, MACHINEPAD_ERE, draagtNietOpenbaarRecht,
} from '../schonebranch.mjs';
import { GESCHIKT } from '../classificatie.mjs';

/* ==========================================================================
   1 · DE VERDELING
   ========================================================================== */
describe('1 · verdeel() — wie mee mag en wie niet', () => {
  test('JA en ALLEEN_ZONDER_WAARDEN gaan mee, NEE gaat niet mee', () => {
    const uit = verdeel([
      { pad: 'index.html', categorie: 'Publieke websitecode', geschikt: GESCHIKT.JA },
      { pad: 'data/bron.json', categorie: 'Databronconfiguratie', geschikt: GESCHIKT.VOORWAARDELIJK },
      { pad: 'data/prijzen/x.json', categorie: 'Vertrouwelijke prijsconfiguratie', geschikt: GESCHIKT.NEE },
    ]);
    assert.deepEqual(uit.mee, ['data/bron.json', 'index.html']);
    assert.deepEqual(uit.geweigerd.map((g) => g.pad), ['data/prijzen/x.json']);
    assert.deepEqual(uit.onbeoordeeld, []);
  });

  test('een bestand ZONDER §45-regel wordt geweigerd EN apart gemeld', () => {
    /* DRIETALLIG. `geschikt: null` is NIET BEOORDEELD en dat is iets anders
       dan NEE: bij NEE is er een oordeel, hier ontbreekt het. Beide houden
       het bestand buiten de boom, maar alleen de tweede is een bevinding. */
    const uit = verdeel([
      { pad: 'iets/nieuw.bin', categorie: null, geschikt: null },
    ]);
    assert.deepEqual(uit.mee, []);
    assert.deepEqual(uit.onbeoordeeld, ['iets/nieuw.bin']);
    assert.equal(uit.geweigerd.length, 1);
    assert.equal(uit.geweigerd[0].categorie, 'ONGECLASSIFICEERD',
      'een onbeoordeeld bestand hoort met zoveel woorden als onbeoordeeld in het verslag te staan');
  });

  test('de verdeling leunt op de ENE toewijzingstabel en niet op een eigen lijst', () => {
    /* `perBestand()` roept `classificeer()` uit classificatie.mjs aan. Zou
       hier een tweede tabel staan, dan zou een nieuwe map in de ene wel en in
       de andere niet worden gedekt. Gemeten op deze boom: elk gevolgd bestand
       draagt een uitslag, en die uitslag is een van de drie bekende. */
    const alles = perBestand();
    assert.ok(alles.length > 100, `er zijn ${alles.length} gevolgde bestanden gemeten`);
    const soorten = new Set(alles.map((b) => b.geschikt));
    for (const s of soorten) {
      assert.ok([GESCHIKT.JA, GESCHIKT.NEE, GESCHIKT.VOORWAARDELIJK, null].includes(s),
        `onbekende uitslag '${s}'`);
    }
  });
});

/* ==========================================================================
   2 · DE KEURING KAN FOUT GEVEN — DE TEGENPROEF
   ========================================================================== */
describe('2 · de keuring op een EIGEN wegwerprepository', () => {
  /** Een piepkleine repository met drie bestanden en twee commits. */
  function maakRepo() {
    const map = mkdtempSync(join(tmpdir(), 'vibe-schoon-proef-'));
    const g = (...args) => spawnSync('git', args, { cwd: map, encoding: 'utf8' });
    g('init', '-q', '-b', 'main');
    g('config', 'user.email', 'toets@toets.invalid');
    g('config', 'user.name', 'Toets');
    writeFileSync(join(map, 'publiek.html'), '<h1>publiek</h1>\n');
    mkdirSync(join(map, 'geheim'), { recursive: true });
    writeFileSync(join(map, 'geheim', 'prijzen.json'), '{"marge":0.23}\n');
    g('add', 'publiek.html', 'geheim/prijzen.json');
    g('commit', '-q', '-m', 'eerste');
    writeFileSync(join(map, 'tweede.html'), '<h1>tweede</h1>\n');
    g('add', 'tweede.html');
    g('commit', '-q', '-m', 'tweede');
    return { map, g };
  }

  test('een boom MET het geweigerde bestand erin geeft FOUT op controle 1', () => {
    const { map, g } = maakRepo();
    try {
      /* HET GEWEIGERDE BESTAND GAAT MET OPZET MEE. Dit is de tegenproef:
         zonder haar meet de keuring alleen dat er niets mis was. */
      const basis = g('rev-parse', 'HEAD').stdout.trim();
      const alles = ['publiek.html', 'tweede.html', 'geheim/prijzen.json'];
      const gebouwd = bouwIn(map, { paden: alles, basis, boodschap: 'proef\n' });
      assert.equal(gebouwd.ok, true, gebouwd.waarom);
      const k = keurIn(map, {
        commit: gebouwd.commit,
        mee: alles,
        geweigerd: [{ pad: 'geheim/prijzen.json', categorie: 'Vertrouwelijke prijsconfiguratie' }],
        onbeoordeeld: [],
      });
      const c1 = k.controles.find((x) => x.sleutel === 'geweigerd-afwezig');
      assert.equal(c1.goed, false, 'de keuring zag het geweigerde bestand niet; dan meet zij niets');
      assert.deepEqual(c1.details, ['geheim/prijzen.json']);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('en ZONDER dat bestand geeft dezelfde keuring GOED op controle 1', () => {
    const { map, g } = maakRepo();
    try {
      const basis = g('rev-parse', 'HEAD').stdout.trim();
      const mee = ['publiek.html', 'tweede.html'];
      const gebouwd = bouwIn(map, { paden: mee, basis, boodschap: 'proef\n' });
      const k = keurIn(map, {
        commit: gebouwd.commit,
        mee,
        geweigerd: [{ pad: 'geheim/prijzen.json', categorie: 'Vertrouwelijke prijsconfiguratie' }],
        onbeoordeeld: [],
      });
      for (const c of k.controles) {
        /* CONTROLE 4 KAN HIER NIET GOED STAAN, en dat is juist: 23def60 en
           1a48485 bestaan in een wegwerprepository niet, dus is hun stand
           NIET_GEMETEN. Dat wordt in de proef hieronder apart vastgelegd. */
        if (c.sleutel === 'verboden-voorouders') continue;
        assert.equal(c.goed, true, `${c.naam} — ${c.meting}`);
      }
      assert.equal(gebouwd.verwijderd, 1);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een commit met een ONTWIKKELvoorouder faalt op de ketencontrole', () => {
    const { map, g } = maakRepo();
    try {
      /* DE GEWONE HEAD VAN DE PROEFREPOSITORY heeft een ouder, en de boom van
         die ouder draagt `geheim/prijzen.json` — een pad dat §45 niet dekt.
         Zou controle 5 hem goedkeuren, dan zou een `git switch -c` vanaf HEAD
         ook door de poort komen, en dan staan 23def60 en 1a48485 in de
         releasebranch.

         DEZE TOETS ZOEKT OP `sleutel` EN NIET OP DE NAAM. Hij deed dat eerst
         wel — `naam.includes('WORTELcommit')` — en viel daardoor om met een
         TypeError zodra controle 5 van "nul ouders" naar "elke commit in de
         keten is schoon" ging. De EIS was niet veranderd, alleen de
         formulering. Een toets die de vindplaats vastpint, houdt de reparatie
         tegen die hij moet bewaken. */
      const head = g('rev-parse', 'HEAD').stdout.trim();
      const k = keurIn(map, { commit: head, mee: [], geweigerd: [], onbeoordeeld: [] });
      const c5 = k.controles.find((x) => x.sleutel === 'keten-schoon');
      assert.ok(c5, 'de ketencontrole bestaat niet meer onder de sleutel keten-schoon');
      assert.equal(c5.goed, false,
        'een commit met een voorouder die §45-afgekeurd materiaal draagt, kwam door de poort');
      assert.match(c5.meting, /1 voorouder\(s\), 1 met een boom die §45 afkeurt/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een VERVOLGcommit op een SCHONE ouder komt wél door de ketencontrole', () => {
    /* DE TEGENPROEF OP DE VORIGE, en de reden dat `--vervolg` bestaat. Zonder
       haar zou "elke commit met een ouder faalt" ook een geldige implementatie
       van controle 5 zijn, en dan is er geen publiceerbare vervolgweg: elke
       release zou een nieuwe wortelcommit zijn en elke publicatie een force. */
    const { map, g } = maakRepo();
    try {
      const basis = g('rev-parse', 'HEAD').stdout.trim();
      const mee = ['publiek.html', 'tweede.html'];
      const eerste = bouwIn(map, { paden: mee, basis, boodschap: 'release 1\n' });
      assert.equal(eerste.ok, true, eerste.waarom);
      const tweede = bouwIn(map, {
        paden: mee, basis, boodschap: 'release 2\n', ouder: eerste.commit,
      });
      assert.equal(tweede.ok, true, tweede.waarom);
      assert.equal(tweede.ouder, eerste.commit, 'de ouder is niet meegegeven aan commit-tree');

      const k = keurIn(map, {
        commit: tweede.commit, mee, geweigerd: [], onbeoordeeld: [],
      });
      const c5 = k.controles.find((x) => x.sleutel === 'keten-schoon');
      assert.equal(c5.goed, true, `${c5.naam} — ${c5.meting}`);
      assert.match(c5.meting, /1 voorouder\(s\), 0 met een boom die §45 afkeurt/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('--vervolg op een ouder die geen commit is, is een FOUT en geen wortelcommit', () => {
    /* STIL IETS ANDERS BOUWEN DAN DE BEDIENER VROEG is hier het gevaarlijkste
       wat dit script kan doen: wie een vervolg vraagt en een wortelcommit
       krijgt, publiceert met een force zonder het te weten. */
    const { map, g } = maakRepo();
    try {
      const basis = g('rev-parse', 'HEAD').stdout.trim();
      const uit = bouwIn(map, {
        paden: ['publiek.html'], basis, boodschap: 'proef\n', ouder: 'deadbeefdeadbeef',
      });
      assert.equal(uit.ok, false, 'een onbestaande ouder werd stil genegeerd');
      assert.match(uit.waarom, /geen commit/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een voorouder die in de kloon NIET bestaat, is NIET_GEMETEN en niet GOED', () => {
    /* DE DERDE UITKOMST. In een wegwerprepository bestaan 23def60 en 1a48485
       niet; dan kan de poort niet zeggen dat zij geen voorouder zijn. Dat
       verschil is de hele reden dat controle 5 (nul ouders) ernaast staat:
       die is onafhankelijk van welke commits er bestaan. */
    const { map, g } = maakRepo();
    try {
      const basis = g('rev-parse', 'HEAD').stdout.trim();
      const gebouwd = bouwIn(map, { paden: ['publiek.html'], basis, boodschap: 'proef\n' });
      const k = keurIn(map, { commit: gebouwd.commit, mee: ['publiek.html'], geweigerd: [], onbeoordeeld: [] });
      assert.equal(k.voorouders.length, VERBODEN_VOOROUDERS.length);
      for (const v of k.voorouders) {
        assert.equal(v.uitslag, 'NIET_GEMETEN', JSON.stringify(v));
        assert.match(v.waarom_niet, /bestaat niet/);
      }
      const c4 = k.controles.find((x) => x.sleutel === 'verboden-voorouders');
      assert.equal(c4.goed, false, 'NIET_GEMETEN werd als GOED geteld');
      const c5 = k.controles.find((x) => x.sleutel === 'keten-schoon');
      assert.equal(c5.goed, true, 'de onafhankelijke controle 5 hoort hier WEL goed te staan');
      assert.match(c5.meting, /0 voorouder\(s\)/,
        'een wortelcommit heeft nul voorouders; dan is de ketenvraag triviaal waar');
    } finally { rmSync(map, { recursive: true, force: true }); }
  });
});

/* De twee functies draaien in `schonebranch.mjs` tegen WORTEL. Voor de
   proefrepository moeten zij tegen een andere map draaien; dat gaat via een
   kind-proces met de cwd erop, zodat de bundel geen tweede implementatie van
   `bouw()` en `keur()` nodig heeft. */
function inRepo(map, functie, argument) {
  const script = `
    const m = await import(${JSON.stringify(new URL('../schonebranch.mjs', import.meta.url).href)});
    const uit = m.${functie}(${JSON.stringify(argument)});
    process.stdout.write(JSON.stringify(uit));
  `;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: map, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GIT_DIR: join(map, '.git'), GIT_WORK_TREE: map },
  });
  if (r.status !== 0) throw new Error(`${functie} faalde: ${r.stderr.slice(0, 600)}`);
  return JSON.parse(r.stdout);
}
const bouwIn = (map, arg) => inRepo(map, 'bouw', arg);
const keurIn = (map, arg) => inRepo(map, 'keur', arg);

/* ==========================================================================
   3 · HET MACHINEPADPATROON — DE VALSE MELDING DIE IS GEMETEN
   ========================================================================== */
describe('3 · een machinepad is absoluut; assets/home is dat niet', () => {
  test('het patroon onderscheidt een thuismap van de eigen afbeeldingsmap', () => {
    /* GEMETEN VALSE MELDING: de eerste versie van dit patroon was
       `/\\/home\\/[a-z]/i` en meldde dertien treffers, waaronder
       `srcset="assets/home/hero-960.webp"` in index.html. Dat is de eigen
       afbeeldingsmap van de site en geen thuismap van een machine. */
    const raakt = (tekst) => MACHINEPADEN.some((p) => p.test(tekst));
    for (const onschuldig of [
      'srcset="assets/home/hero-960.webp 960w"',
      '<img src="/assets/home/s2-accu-800.webp">',
      'import x from "../home/index.mjs"',
      'url(img/home/achtergrond.webp)',
      'de thuispagina staat op /home',
    ]) {
      assert.equal(raakt(onschuldig), false, `valse melding op: ${onschuldig}`);
    }
    /* EN DE ECHTE VORMEN WORDEN WEL GEVONDEN — anders meet het patroon niets. */
    for (const echt of [
      'open("/Users/iemand/projects/vibe/x.json")',
      "pad: '/home/mounir/projects/x'",
      'C:\\Users\\Iemand\\project',
      '/private/tmp/claude-501/scratchpad',
      '.claude/worktrees/wf_123/api',
      'file:///Users/iemand/projects/vibe-website/api/rapport/opslag.js',
    ]) {
      assert.equal(raakt(echt), true, `niet gevonden: ${echt}`);
    }
  });

  test('het ERE-voorfilter is RUIMER dan de toets erachter, nooit nauwer', () => {
    /* `git grep` levert kandidaten met een ERE die geen lookbehind kan; de
       nauwe vorm beslist. Een voorfilter dat NAUWER is dan de toets, zou
       treffers verbergen — en dat is de val waar deze proef op staat. */
    const ere = new RegExp(MACHINEPAD_ERE);
    for (const echt of [
      'open("/Users/iemand/projects/vibe/x.json")',
      "pad: '/home/mounir/projects/x'",
      'C:\\Users\\Iemand\\project',
      '/private/tmp/claude-501/x',
      '.claude/worktrees/wf_1/api',
    ]) {
      assert.ok(ere.test(echt), `het voorfilter laat een echte treffer vallen: ${echt}`);
    }
  });

  test('de volle voorbereiding geeft op alle zes controles GOED', () => {
    const uit = voorbereiden();
    assert.equal(uit.ok, true, uit.waarom);
    for (const c of uit.controles) assert.equal(c.goed, true, `${c.naam} — ${c.meting}`);
    assert.equal(uit.eindoordeel, 'SCHONE BOOM GEBOUWD EN GEKEURD');
    /* EN ER IS WERKELIJK IETS GEWEIGERD. Een boom waarin niets is geweigerd,
       zou alle zes controles ook halen — en dan zou deze bundel de
       classificatie niet meten maar omzeilen. */
    assert.ok(uit.aantallen.geweigerd > 0,
      'er is niets geweigerd; dan heeft de classificatie niets te zeggen gehad');
    assert.ok(uit.aantallen.toegelaten > uit.aantallen.geweigerd,
      'er gaat minder mee dan er wordt geweigerd; dat is geen releaseboom');
    assert.equal(uit.aantallen.onbeoordeeld, 0);
    /* DE TWEE VERBODEN COMMITS ZIJN HIER WERKELIJK GEMETEN. Hier bestaan zij,
       dus hoort er GEEN_VOOROUDER te staan en niet NIET_GEMETEN — het verschil
       tussen "hij staat er niet in" en "ik kon niet kijken". */
    for (const v of uit.voorouders) assert.equal(v.uitslag, 'GEEN_VOOROUDER', JSON.stringify(v));
  });
});

/* ==========================================================================
   DE VOORWAARDE VAN `ALLEEN_ZONDER_WAARDEN`, EN WAAROM ZIJ WORDT AFGEDWONGEN
   --------------------------------------------------------------------------
   Op 7 december 2026, vlak voor de eerste echte push naar de PUBLIEKE
   repository MounirVB/vibe-website, ging deze categorie ongemoeid mee met haar
   waarden erin. De voorwaarde was gedelegeerd aan controle 3 van
   releasebranch.mjs, en die doorzoekt `set.publiek` — git ls-files MINUS de
   exclude-lijst van railpack.json, dus zonder scripts/, data/, api/ en
   uitvoer/. Gemeten: 873 van 3.767 bestanden. Drie momentopnamen met een
   congestiestand en een Locatieserver-gegeven gingen zo bijna mee.
   ========================================================================== */
describe('5 · een brongegeven dat zichzelf als niet-openbaar merkt', () => {
  test('de toets kijkt naar het RECHT dat de data draagt, niet naar een veldnaam', () => {
    assert.equal(draagtNietOpenbaarRecht('{"mag":{"publiek":false}}'), true);
    assert.equal(draagtNietOpenbaarRecht('{"mag": { "publiek" : false }}'), true);
    assert.equal(draagtNietOpenbaarRecht('{"mag":{"publiek":true}}'), false);
    assert.equal(draagtNietOpenbaarRecht('{}'), false);
    assert.equal(draagtNietOpenbaarRecht(null), false);
    assert.equal(draagtNietOpenbaarRecht(undefined), false);
    /* EEN VELDNAAM IS GEEN RECHT. Een bestand dat het woord MIDDENSPANNING_RNB
       draagt zonder `publiek:false`, is code die met die data werkt en niet de
       data zelf — precies het onderscheid dat controle 3 vier keer eerder
       verkeerd heeft gemaakt. */
    assert.equal(draagtNietOpenbaarRecht('const NETVLAK = "MIDDENSPANNING_RNB";'), false);
  });

  test('een VOORWAARDELIJK bestand MET waarden wordt geweigerd', () => {
    const uit = verdeel(
      [{ pad: 'data/x/momentopname.json', categorie: 'Interne commerciële intelligence', geschikt: GESCHIKT.VOORWAARDELIJK }],
      { lees: () => '{"feiten":{"congestie":{"mag":{"publiek":false}}}}' },
    );
    assert.deepEqual(uit.mee, []);
    assert.deepEqual(uit.nietOpenbaar, ['data/x/momentopname.json']);
    assert.equal(uit.geweigerd.length, 1);
    assert.match(uit.geweigerd[0].categorie, /publiek:false/,
      'de weigeringsgrond zegt niet WAAROM; dan is zij niet te onderscheiden van een '
      + 'categorie die het pad al afkeurt');
  });

  test('een VOORWAARDELIJK bestand ZONDER waarden gaat gewoon mee', () => {
    /* Dat is de hele reden dat de categorie niet op NEE is gezet: een
       momentopname zonder waarden is wel geschikt. */
    const uit = verdeel(
      [{ pad: 'data/x/momentopname.json', categorie: 'Interne commerciële intelligence', geschikt: GESCHIKT.VOORWAARDELIJK }],
      { lees: () => '{"feiten":{"congestie":{"mag":{"publiek":true}}}}' },
    );
    assert.deepEqual(uit.mee, ['data/x/momentopname.json']);
    assert.deepEqual(uit.nietOpenbaar, []);
  });

  test('een TOETSbestand wordt niet op zijn inhoud afgekeurd', () => {
    /* Een fixture is geen brongegeven. Zonder deze grens meldt de poort elke
       toets die een rechtenobject nabouwt, en dat is het valse alarm dat haar
       onbruikbaar maakt. */
    const uit = verdeel(
      [{ pad: 'api/test/iets.test.mjs', categorie: 'Toetsen', geschikt: GESCHIKT.VOORWAARDELIJK }],
      { lees: () => '{"mag":{"publiek":false}}' },
    );
    assert.deepEqual(uit.mee, ['api/test/iets.test.mjs']);
  });

  test('zonder lezer meet verdeel() de PADEN en niet de inhoud', () => {
    /* De bestaande toetsen van deze module roepen `verdeel()` zonder lezer
       aan. Dat moet blijven werken, en het is geen stille terugval: alleen
       `voorbereiden()` publiceert, en die geeft de lezer altijd mee. */
    const uit = verdeel(
      [{ pad: 'data/x/momentopname.json', categorie: 'x', geschikt: GESCHIKT.VOORWAARDELIJK }],
    );
    assert.deepEqual(uit.mee, ['data/x/momentopname.json']);
    assert.deepEqual(uit.nietOpenbaar, []);
  });
});
