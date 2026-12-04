/* ============================================================================
   TOETS — DE ECHTE GIT-ROLLBACK, OP EEN WEGWERPKLOON
   ----------------------------------------------------------------------------
   §79 regel 2046 vraagt een "Rollbackprocedure" als opleverdeel, en §60 een
   DAADWERKELIJKE herstelproef: *"Een beschreven herstelprocedure zonder
   testbewijs is onvoldoende."*

   WAT ER WAS, EN WAT ERAAN ONTBRAK. `scripts/release/herstelproef.mjs`
   onderdeel 'release-rollback' kopieert vijf paden van de boom naar een
   wegwerpmap, verandert daar iets, en zet de kopie terug. Dat is een
   verdedigbare keuze — er werken meerdere sessies in deze werkboom, en een
   `git reset --hard` daarin zou werk van een andere sessie omleggen. Maar
   daarmee was de ROLLBACKPROCEDURE zelf, `git reset --hard` en
   `git checkout <sha> -- <pad>`, nooit uitgevoerd, terwijl de
   directie-actielijst hem wel als geproefd presenteerde.

   DEZE BUNDEL DOET HET WEL, EN NERGENS IN DE WERKBOOM. Hij maakt een KLOON van
   deze repository in een tijdelijke map, doet daar een slechte uitrol, draait
   de rollback, en gooit de kloon weg. Elke git-opdracht hieronder draait met
   `cwd` binnen die kloon; de eerste twee asserties controleren dat het pad
   onder de tijdelijke map ligt en niet in de repository.

   EN DE WERKBOOM WORDT VOOR EN NA GEMETEN. Een proef die belooft niets aan te
   raken, hoort dat te kunnen aantonen: de commit en het aantal gewijzigde
   bestanden van de echte werkboom moeten na deze bundel gelijk zijn aan
   ervoor. Dat is de koppeling en niet de omgeving — de boom mag vuil zijn, hij
   mag alleen niet VERANDEREN.

   WAT DEZE BUNDEL NIET BEWEERT. Een kloon is geen productie. Er wordt niets
   uitgerold en niets teruggerold op een draaiende dienst; wat hier wordt
   gemeten, is of de twee git-opdrachten uit de rollbackprocedure doen wat de
   procedure zegt, op de inhoud van deze repository.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, mkdirSync,
} from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { tmpdir } from 'node:os';

const HIER = resolve(import.meta.dirname);
const WORTEL = resolve(HIER, '..', '..', '..');

/* Alle git-opdrachten in deze bundel lopen via deze functie, en zij DWINGT
   een werkmap af. Zonder die dwang zou een vergeten `cwd` de opdracht in de
   echte werkboom uitvoeren — en dat is precies het risico waarom de
   herstelproef geen git aanroept. */
function git(werkmap, ...args) {
  assert.ok(werkmap && resolve(werkmap).startsWith(resolve(tmpdir())),
    `een git-opdracht met werkmap '${werkmap}' valt buiten de tijdelijke map; geweigerd`);
  const r = spawnSync('git', args, { cwd: werkmap, encoding: 'utf8', timeout: 600000 });
  return { code: r.status, uit: (r.stdout || '').trim(), fout: (r.stderr || '').trim() };
}

/** De staat van de ECHTE werkboom, om voor en na te vergelijken. */
function echteWerkboom() {
  const sha = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: WORTEL, encoding: 'utf8' });
  const st = spawnSync('git', ['status', '--porcelain'], { cwd: WORTEL, encoding: 'utf8' });
  return {
    sha: (sha.stdout || '').trim(),
    gewijzigd: (st.stdout || '').split('\n').filter(Boolean).length,
  };
}

let MAP = null;
let KLOON = null;
let voorStaat = null;
let geschiedenis = [];

before(() => {
  voorStaat = echteWerkboom();
  MAP = mkdtempSync(join(tmpdir(), 'vibe-rollbackproef-'));
  KLOON = join(MAP, 'kloon');
  /* `--local` hardlinkt de objecten, dus dit kost nauwelijks schijf en ruim
     een seconde. `--no-tags` omdat tags hier niets toevoegen. Het is een
     LEESoperatie op de bron: git schrijft nooit in een bestaand objectbestand,
     dus een hardlink kan de repository niet veranderen. */
  const r = spawnSync('git', ['clone', '--quiet', '--local', '--no-tags', WORTEL, KLOON], {
    encoding: 'utf8', timeout: 600000,
  });
  assert.equal(r.status, 0, `de kloon mislukte: ${(r.stderr || '').slice(0, 400)}`);
  const log = git(KLOON, 'log', '--format=%H', '-5');
  geschiedenis = log.uit.split('\n').filter(Boolean);
}, { timeout: 600000 });

after(() => {
  if (MAP) rmSync(MAP, { recursive: true, force: true });
});

/* ==========================================================================
   0 · DE GRENZEN
   ========================================================================== */
describe('de proef draait in een wegwerpkloon en nergens anders', () => {
  test('de kloon ligt in de tijdelijke map en niet in de repository', () => {
    assert.ok(existsSync(join(KLOON, '.git')), 'de kloon heeft geen eigen .git');
    assert.ok(resolve(KLOON).startsWith(resolve(tmpdir())),
      `de kloon staat op ${KLOON}; dat is niet de tijdelijke map`);
    assert.ok(!resolve(KLOON).startsWith(resolve(WORTEL)),
      'de kloon staat BINNEN de repository; dan raakt een git-opdracht alsnog de werkboom');
  });

  test('de kloon begint schoon en draagt genoeg geschiedenis', () => {
    assert.equal(git(KLOON, 'status', '--porcelain').uit, '',
      'de kloon begint vuil; dan is niet te zien wat deze proef zelf verandert');
    assert.ok(geschiedenis.length >= 3,
      `de kloon draagt ${geschiedenis.length} commits; voor een rollback en een negatieve proef `
      + 'zijn er ten minste drie nodig');
  });
});

/* ==========================================================================
   1 · `git reset --hard` ZET EEN SLECHTE UITROL TERUG
   ========================================================================== */
describe('de rollback van een slechte uitrol', () => {
  /* De boomhash van git IS de vingerafdruk van de gevolgde inhoud: dezelfde
     bestanden met dezelfde inhoud geven dezelfde hash, en één byte verschil
     geeft een andere. Een eigen hashfunctie zou hier een tweede
     implementatie zijn van iets dat git al exact doet. */
  const boomhash = () => git(KLOON, 'rev-parse', 'HEAD^{tree}').uit;

  test('een slechte uitrol verandert de boom aantoonbaar', () => {
    const voor = { sha: git(KLOON, 'rev-parse', 'HEAD').uit, boom: boomhash() };
    assert.match(voor.sha, /^[0-9a-f]{40}$/);
    assert.match(voor.boom, /^[0-9a-f]{40}$/);

    /* DE SLECHTE UITROL, in de drie vormen die in het echt voorkomen: een
       bestand dat niet meer laadt, een bestand dat verdwijnt, en een bestand
       dat erbij komt. Alles binnen de kloon. */
    writeFileSync(join(KLOON, 'railpack.json'), '{ dit is geen geldige json\n');
    rmSync(join(KLOON, 'package.json'));
    mkdirSync(join(KLOON, 'uitvoer'), { recursive: true });
    writeFileSync(join(KLOON, 'api', 'rapport', 'half-uitgerold.js'), 'export const stuk = (\n');
    git(KLOON, 'add', '-A');
    const commit = git(KLOON, '-c', 'user.name=Proef', '-c', 'user.email=proef@voorbeeld.invalid',
      'commit', '-m', 'slechte uitrol voor de rollbackproef');
    assert.equal(commit.code, 0, `de proefcommit mislukte: ${commit.fout.slice(0, 300)}`);

    const na = { sha: git(KLOON, 'rev-parse', 'HEAD').uit, boom: boomhash() };
    assert.notEqual(na.sha, voor.sha, 'er is geen nieuwe commit gemaakt');
    assert.notEqual(na.boom, voor.boom,
      'de boomhash is gelijk gebleven; dan meet de vergelijking straks niets');

    /* `git reset --hard <sha>` — DE ROLLBACK. */
    const reset = git(KLOON, 'reset', '--hard', voor.sha);
    assert.equal(reset.code, 0, `de reset mislukte: ${reset.fout.slice(0, 300)}`);
    assert.equal(git(KLOON, 'rev-parse', 'HEAD').uit, voor.sha, 'HEAD staat niet terug op de vorige commit');
    assert.equal(boomhash(), voor.boom,
      'de boom na de rollback wijkt af van de boom ervoor; dan is de rollback geen rollback');
    assert.ok(existsSync(join(KLOON, 'package.json')), 'het verwijderde bestand is niet terug');
    assert.ok(readFileSync(join(KLOON, 'railpack.json'), 'utf8').trim().startsWith('{'),
      'railpack.json is niet teruggezet');
    assert.ok(!existsSync(join(KLOON, 'api', 'rapport', 'half-uitgerold.js')),
      'het toegevoegde bestand staat er nog; een gecommit bestand hoort met de reset te verdwijnen');
  });

  test('DE NEGATIEVE PROEF — terugzetten naar de VERKEERDE commit geeft een andere boom', () => {
    /* Zonder dit geval zou de vergelijking hierboven ook kloppen als de
       boomhash per ongeluk constant was. Hier wordt met opzet één commit te
       ver teruggegaan, en dat MOET een andere boom opleveren. */
    const goed = git(KLOON, 'rev-parse', 'HEAD').uit;
    const goedeBoom = git(KLOON, 'rev-parse', 'HEAD^{tree}').uit;
    const teVer = git(KLOON, 'rev-parse', 'HEAD~2').uit;
    assert.notEqual(teVer, goed);
    const reset = git(KLOON, 'reset', '--hard', teVer);
    assert.equal(reset.code, 0, `de reset mislukte: ${reset.fout.slice(0, 300)}`);
    const verkeerdeBoom = git(KLOON, 'rev-parse', 'HEAD^{tree}').uit;
    assert.notEqual(verkeerdeBoom, goedeBoom,
      'twee verschillende commits leveren dezelfde boomhash op; dan meet deze bundel niets');
    /* En terug naar waar hij hoorde te staan, zodat de volgende proef op een
       bekende stand begint. */
    git(KLOON, 'reset', '--hard', goed);
    assert.equal(git(KLOON, 'rev-parse', 'HEAD^{tree}').uit, goedeBoom);
  });
});

/* ==========================================================================
   2 · WAT `reset --hard` NIET DOET, EN DAT HOORT IN DE PROCEDURE
   ========================================================================== */
describe('de twee grenzen van een git-rollback', () => {
  test('een ONGEVOLGD bestand overleeft `reset --hard` — daarvoor is `clean` nodig', () => {
    /* DIT IS DE BELANGRIJKSTE MEETUITKOMST VAN DEZE BUNDEL, en zij staat in
       geen enkele rollbacktekst van het pakket: een uitrol die een bestand
       achterlaat dat niet in git staat — een gegenereerd artefact, een
       halfgeschreven cache — wordt door `reset --hard` NIET opgeruimd. Wie
       alleen reset, rolt de code terug en houdt het residu. */
    const residu = join(KLOON, 'residu-van-de-uitrol.txt');
    writeFileSync(residu, 'een gegenereerd artefact dat niet in git staat\n');
    const reset = git(KLOON, 'reset', '--hard', 'HEAD');
    assert.equal(reset.code, 0);
    assert.ok(existsSync(residu),
      'het ongevolgde bestand is door `reset --hard` verdwenen; dan is deze meting onjuist en hoort '
      + 'de rollbacktekst te worden aangepast in plaats van deze toets');
    const status = git(KLOON, 'status', '--porcelain').uit;
    assert.match(status, /residu-van-de-uitrol\.txt/,
      'git ziet het residu niet; dan is het geen ongevolgd bestand en meet dit geval niets');

    const schoon = git(KLOON, 'clean', '-fd');
    assert.equal(schoon.code, 0, `clean mislukte: ${schoon.fout.slice(0, 200)}`);
    assert.ok(!existsSync(residu), '`git clean -fd` heeft het residu niet opgeruimd');
    assert.equal(git(KLOON, 'status', '--porcelain').uit, '',
      'de kloon is na reset en clean nog niet schoon');
  });

  test('`checkout <sha> -- <pad>` rolt ÉÉN pad terug en de rest niet', () => {
    /* De smalle variant van de procedure, en zij is smaller dan een lezer
       verwacht: twee beschadigde bestanden, één pad teruggezet, en het andere
       blijft stuk. Dat is geen gebrek — het is de reden dat de procedure per
       laag een eigen regel heeft. */
    const sha = git(KLOON, 'rev-parse', 'HEAD').uit;
    const een = join(KLOON, 'railpack.json');
    const twee = join(KLOON, 'package.json');
    const origineelEen = readFileSync(een, 'utf8');
    const origineelTwee = readFileSync(twee, 'utf8');
    writeFileSync(een, '{ stuk\n');
    writeFileSync(twee, '{ ook stuk\n');

    const uit = git(KLOON, 'checkout', sha, '--', 'railpack.json');
    assert.equal(uit.code, 0, `checkout mislukte: ${uit.fout.slice(0, 300)}`);
    assert.equal(readFileSync(een, 'utf8'), origineelEen, 'railpack.json is niet teruggezet');
    assert.notEqual(readFileSync(twee, 'utf8'), origineelTwee,
      'package.json is OOK teruggezet terwijl er één pad is meegegeven; dan is de smalle variant '
      + 'geen smalle variant en belooft de procedure iets anders dan git doet');

    git(KLOON, 'checkout', sha, '--', 'package.json');
    assert.equal(readFileSync(twee, 'utf8'), origineelTwee);
    assert.equal(git(KLOON, 'status', '--porcelain').uit, '');
  });
});

/* ==========================================================================
   3 · DE WERKBOOM VAN DEZE MACHINE IS NIET AANGERAAKT
   ========================================================================== */
describe('de echte werkboom is ongemoeid gebleven', () => {
  test('commit en aantal gewijzigde bestanden zijn gelijk aan voor de proef', () => {
    const na = echteWerkboom();
    assert.equal(na.sha, voorStaat.sha,
      `de HEAD van de werkboom stond op ${voorStaat.sha} en staat nu op ${na.sha}. Deze proef hoort `
      + 'uitsluitend in een wegwerpkloon te werken.');
    assert.equal(na.gewijzigd, voorStaat.gewijzigd,
      `de werkboom had ${voorStaat.gewijzigd} gewijzigde bestanden en heeft er nu ${na.gewijzigd}`);
  });

  test('deze bundel noemt nergens een pad buiten de tijdelijke map als werkmap', () => {
    /* Een statische haak naast de dynamische: elke git-aanroep loopt via
       `git()`, en die functie weigert een werkmap buiten `tmpdir()`. Zou
       iemand hier een rechtstreekse `spawnSync('git', …)` bijzetten met de
       repositorywortel als `cwd`, dan valt deze regel om. */
    const bron = readFileSync(join(HIER, 'rollback-git.test.mjs'), 'utf8');
    const code = bron.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, '');
    const aanroepen = [...code.matchAll(/spawnSync\('git',[\s\S]{0,160}?cwd:\s*(\w+)/g)].map((m) => m[1]);
    assert.ok(aanroepen.length > 0, 'er is geen enkele git-aanroep meer; dan meet deze bundel niets');
    for (const werkmap of aanroepen) {
      assert.ok(['werkmap', 'KLOON'].includes(werkmap) || werkmap === 'WORTEL',
        `een git-aanroep gebruikt '${werkmap}' als werkmap; alleen de kloon en de LEESmetingen op `
        + 'de werkboom zijn toegestaan');
    }
    /* En de twee aanroepen MET de repositorywortel zijn leesopdrachten. */
    for (const m of code.matchAll(/spawnSync\('git',\s*\[([^\]]*)\][\s\S]{0,120}?cwd:\s*WORTEL/g)) {
      const args = m[1];
      assert.ok(/'rev-parse'|'status'/.test(args),
        `een opdracht op de echte werkboom is geen leesopdracht: ${args.slice(0, 120)}`);
      for (const verboden of ['reset', 'checkout', 'clean', 'commit', 'push', 'add']) {
        assert.ok(!new RegExp(`'${verboden}'`).test(args),
          `'${verboden}' wordt op de echte werkboom aangeroepen: ${args.slice(0, 120)}`);
      }
    }
    assert.ok(relative(WORTEL, HIER).length > 0);
  });
});
