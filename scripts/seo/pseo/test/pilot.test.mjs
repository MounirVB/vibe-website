/* ============================================================================
   TOETSEN — DE PILOT PUBLICEERT NIETS
   ----------------------------------------------------------------------------
   PSEO-02 vraagt een pilot die LOKAAL blijft. Deze toetsen bewijzen dat, en
   niet met een belofte maar met een vergelijking vóór en na: de .html-inventaris
   van de werkboom en de drie bestanden die een pagina publiek kunnen maken
   (data/seo/routes.json, de sitemaps, data/seo/publicatiebesluit.json) moeten
   byte-identiek blijven.

   DE DOELMAP. Deze toetsen schrijven in een eigen map onder de tijdelijke map
   van het besturingssysteem en ruimen die zelf op. Zij schrijven NOOIT in de
   werkboom — dat is precies wat zij toetsen.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdtempSync, rmSync, readdirSync, readFileSync, existsSync, statSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';

import { WORTEL } from '../overlap.mjs';
import { alleKandidaten } from '../kandidaten.mjs';
import { POORTEN } from '../besluit.mjs';

const PILOT = join(WORTEL, 'scripts', 'seo', 'pseo', 'pilot.mjs');

/** Elke .html in de werkboom, met zijn grootte. */
/* ============================================================================
   DE MAPPEN DIE DEZE INVENTARIS OVERSLAAT, en waarom dat geen versoepeling is
   ----------------------------------------------------------------------------
   Deze inventaris liep de HELE repowortel af. Daardoor viel de toets "een
   volle pilotrun laat de werkboom onaangeroerd" INTERMITTEREND om in de
   parallelle suite: een andere toets schrijft een `.html` in `uitvoer/` —
   volkomen legitiem, dat is de map voor gegenereerd materiaal — en dan ziet
   deze inventaris een verschil dat de pilot niet heeft gemaakt.

   Gemeten op 3 december 2026: los gedraaid 8/8 groen, in de volle parallelle
   suite twee keer rood op deze ene toets. Een suite die soms rood is, is
   erger dan een suite die iets niet meet: zij leert de lezer opnieuw draaien
   in plaats van kijken.

   WAT DE TOETS WERKELIJK BELOOFT is dat de pilot de UITGELEVERDE boom niet
   aanraakt. `uitvoer/` wordt niet uitgeleverd — `railpack.json` sluit hem uit
   en hij staat in `INTERNE_WORTELPADEN` — en de pilot schrijft daar ook nooit:
   hij schrijft alleen naar zijn `--map`, en een doelmap binnen de werkboom
   weigert hij zonder `--in-repo` (dat is de toets hierboven).

   De controle op de publicatiebestanden blijft ONGEWIJZIGD streng: elk van de
   zeven wordt op SHA-256 vergeleken. Daar zit de uitspraak die telt.
   ========================================================================== */
const BUITEN_DE_INVENTARIS = new Set(['node_modules', 'uitvoer']);

function htmlInventaris() {
  const uit = new Map();
  (function loop(map) {
    for (const item of readdirSync(map, { withFileTypes: true })) {
      if (item.name.startsWith('.') || BUITEN_DE_INVENTARIS.has(item.name)) continue;
      const pad = join(map, item.name);
      if (item.isDirectory()) loop(pad);
      else if (item.name.endsWith('.html')) uit.set(relative(WORTEL, pad), statSync(pad).size);
    }
  }(WORTEL));
  return uit;
}

const hash = (pad) => (existsSync(pad)
  ? createHash('sha256').update(readFileSync(pad)).digest('hex')
  : 'BESTAAT NIET');

const PUBLICATIEBESTANDEN = [
  'data/seo/routes.json',
  'data/seo/publicatiebesluit.json',
  'data/seo/paginaclassificatie.json',
  'sitemap.xml',
  'sitemap-nationaal.xml',
  'sitemap-regios.xml',
  'robots.txt',
];

function draai(args, verwachteCode = 0) {
  try {
    const uit = execFileSync(process.execPath, [PILOT, ...args], {
      cwd: WORTEL, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    });
    assert.equal(verwachteCode, 0, `verwachtte exitcode ${verwachteCode} maar het ging goed`);
    return { code: 0, uit };
  } catch (e) {
    assert.equal(e.status, verwachteCode, `exitcode ${e.status}: ${e.stderr || e.message}`);
    return { code: e.status, uit: e.stdout || '', fout: e.stderr || '' };
  }
}

test('zonder --map schrijft de pilot niets en legt hij de gemeten reden uit', () => {
  const voor = htmlInventaris();
  const r = draai([], 2);
  assert.match(r.fout, /--map is verplicht/);
  assert.match(r.fout, /poort 1 van scripts\/seo\/audit\.mjs/);
  assert.match(r.fout, /poort 5 faalt op hetzelfde bestand/);
  assert.deepEqual([...htmlInventaris()], [...voor], 'de inventaris veranderde');
});

test('de grendelreden klopt met wat classificeer.mjs NU doet', async () => {
  /* HIER STOND EEN ONWARE REDEN, EN EEN TOETS DIE HEM VASTHIELD.
     Tot 2026-11-30 eiste deze toets letterlijk de tekst "classificeer.mjs de map
     scripts/ NIET uit". Een gelijktijdige sessie heeft `scripts` juist WEL aan
     `UITGESLOTEN_MAPPEN` toegevoegd — met vier HTML-fixtures onder
     scripts/authority/test/fixtures/ als gemeten reden — en daardoor hield de
     toets een bewering vast die niet meer waar was.

     Nu leest de toets de lijst zelf. Verdwijnt `scripts` daar weer uit, dan
     wordt deze toets rood en moet de kop van pilot.mjs terug naar de oude
     reden. Zo kan de tekst niet nog een keer stil verjaren. */
  const { UITGESLOTEN_MAPPEN } = await import('../../classificeer.mjs');
  assert.ok(
    UITGESLOTEN_MAPPEN.includes('scripts'),
    'classificeer.mjs sluit scripts/ niet meer uit; dan telt een .html onder scripts/ weer als '
    + 'publieke pagina en moet die reden terug in pilot.mjs en in de stderr-tekst'
  );

  const bron = readFileSync(PILOT, 'utf8');
  assert.match(bron, /`classificeer\.mjs` sluit `scripts` WEL uit/,
    'de kop van pilot.mjs zegt niet wat classificeer.mjs doet');
  assert.doesNotMatch(bron, /sluit\s+node_modules, api, uitvoer, docs, intelligence, beheer en aanvraag uit — maar\s+NIET/,
    'de onware reden staat weer in de kop');

  /* En de grendel zelf blijft wél staan, op de twee auditpoorten die scripts/
     werkelijk inlopen. */
  const r = draai([], 2);
  assert.match(r.fout, /audit\.mjs loopt over elk \.html-bestand in de werkboom/);
  assert.match(r.fout, /scripts\/authority\/test\/fixtures\//);
  assert.match(r.fout, /geen basislijn/, 'het gemeten getal wordt niet als basislijn gemarkeerd');
});

test('de uitvoer noemt beide lezingen van PSEO-02 en verzwijgt het getal dertig niet', () => {
  const map = mkdtempSync(join(tmpdir(), 'pseo-pilot-'));
  try {
    const r = draai(['--map', map, '--schoon'], 0);
    /* PSEO-02 heet 'Lokale pilot met minstens dertig kandidaatpaginas'. Onder de
       lezing 'dertig kandidaten' is dat gehaald, onder 'dertig pagina's door
       alle poorten' niet. Dit script kiest niet; het laat beide getallen zien,
       zodat een mens kan beslissen. Verzwijgen zou de keuze wegnemen. */
    assert.match(r.uit, /MINSTENS DERTIG/);
    assert.match(r.uit, /dertig KANDIDATEN beoordeeld\s+\d+/);
    assert.match(r.uit, /dertig PAGINA'S door alle acht poorten\s+\d+/);

    const besluiten = JSON.parse(readFileSync(join(map, 'besluiten.json'), 'utf8'));
    const t = besluiten.telling;
    assert.match(r.uit, new RegExp(`dertig KANDIDATEN beoordeeld\\s+${t.kandidaten} `));
    assert.match(r.uit, new RegExp(`dertig PAGINA'S door alle acht poorten\\s+${t.door} `));
    /* Het oordeel per lezing hoort bij het getal te passen en niet omgekeerd. */
    assert.match(r.uit, new RegExp(`${t.kandidaten} ${t.kandidaten >= 30 ? '≥ 30  GEHAALD' : '< 30  NIET GEHAALD'}`));
    assert.match(r.uit, new RegExp(`${t.door} ${t.door >= 30 ? '≥ 30  GEHAALD' : '< 30  NIET GEHAALD'}`));

    const index = readFileSync(join(map, 'index.html'), 'utf8');
    assert.match(index, /minstens dertig/);
    assert.ok(index.includes(`<b>${t.kandidaten}</b> —`));
    assert.ok(index.includes(`<b>${t.door}</b> —`));
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
});

test('een doelmap BINNEN de werkboom vraagt --in-repo, en weigert zonder', () => {
  const voor = htmlInventaris();
  const r = draai(['--map', join(WORTEL, 'uitvoer', 'seo-pilot-toets')], 2);
  assert.match(r.fout, /ligt binnen de werkboom/);
  assert.equal(existsSync(join(WORTEL, 'uitvoer', 'seo-pilot-toets')), false,
    'de map is toch aangemaakt');
  assert.deepEqual([...htmlInventaris()], [...voor]);
});

test('een volle pilotrun laat de werkboom onaangeroerd', () => {
  const map = mkdtempSync(join(tmpdir(), 'pseo-pilot-'));
  try {
    const voorHtml = htmlInventaris();
    const voorHashes = PUBLICATIEBESTANDEN.map((p) => [p, hash(join(WORTEL, p))]);

    const r = draai(['--map', map, '--schoon'], 0);
    assert.match(r.uit, /VAN \d+ KANDIDATEN → \d+ WACHTEN OP VRIJGAVE/);
    assert.match(r.uit, /GEPUBLICEERD = 0/);

    assert.deepEqual([...htmlInventaris()], [...voorHtml],
      'de pilot heeft een .html in de werkboom gemaakt of veranderd');
    for (const [p, h] of voorHashes) {
      assert.equal(hash(join(WORTEL, p)), h, `${p} is veranderd`);
    }
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
});

test('de pilot schrijft precies de goedgekeurde pagina’s, en een besluit voor ELKE kandidaat', () => {
  const map = mkdtempSync(join(tmpdir(), 'pseo-pilot-'));
  try {
    draai(['--map', map, '--schoon'], 0);

    const besluiten = JSON.parse(readFileSync(join(map, 'besluiten.json'), 'utf8'));
    const kandidaten = alleKandidaten();
    assert.equal(besluiten.besluiten.length, kandidaten.length,
      'niet elke kandidaat heeft een besluit');

    const bestanden = readdirSync(join(map, 'paginas')).sort();
    const verwacht = besluiten.besluiten
      .filter((b) => b.status === 'WACHT_OP_VRIJGAVE')
      .map((b) => b.bestand.replace('paginas/', ''))
      .sort();
    assert.deepEqual(bestanden, verwacht,
      'er staan andere bestanden in paginas/ dan de goedgekeurde kandidaten');
    assert.equal(bestanden.length, besluiten.telling.door);

    /* Elk besluit draagt een reden en alle acht poorten. LENGTE ALLEEN IS NIET
       GENOEG: deze toets slaagde terwijl 39 van de 78 redenen in dit bestand
       letterlijk 'p05 undefined' bevatten. */
    for (const b of besluiten.besluiten) {
      assert.ok(b.reden && b.reden.length > 20, `${b.voorgenomen_route}: reden te kort`);
      assert.doesNotMatch(b.reden, /\bundefined\b|\bNaN\b/,
        `${b.voorgenomen_route}: de reden in besluiten.json bevat undefined of NaN`);
      for (const p of b.poorten) {
        assert.doesNotMatch(String(p.waarom), /\bundefined\b|\bNaN\b/,
          `${b.voorgenomen_route} · ${p.poort}: undefined of NaN in de poortreden`);
      }
      assert.equal(b.poorten.length, POORTEN.length, `${b.voorgenomen_route}: niet alle poorten`);
      if (b.status !== 'WACHT_OP_VRIJGAVE') {
        assert.equal(b.bestand, null, `${b.voorgenomen_route}: geweigerd maar wel een bestand`);
      }
    }

    /* Geweigerde kandidaten hebben GEEN bestand gekregen. */
    const geweigerd = besluiten.besluiten.filter((b) => b.status.startsWith('GEWEIGERD'));
    assert.ok(geweigerd.length > 0, 'er is niets geweigerd — dan zijn er geen poorten');
    for (const b of geweigerd) {
      const naam = `${b.voorgenomen_route.replace(/^\//, '').replace(/\//g, '--')}.html`;
      assert.equal(existsSync(join(map, 'paginas', naam)), false,
        `${b.voorgenomen_route} is geweigerd maar staat er wel`);
    }
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
});

test('het overzicht noemt de telling en zegt dat niets gepubliceerd is', () => {
  const map = mkdtempSync(join(tmpdir(), 'pseo-pilot-'));
  try {
    draai(['--map', map, '--schoon'], 0);
    const index = readFileSync(join(map, 'index.html'), 'utf8');
    const besluiten = JSON.parse(readFileSync(join(map, 'besluiten.json'), 'utf8'));
    assert.match(index, /<meta name="robots" content="noindex, nofollow">/);
    assert.match(index, /NIETS HIERVAN IS GEPUBLICEERD/);
    /* Het overzicht is wat een mens leest. Op 2026-11-30 stond daar 29 keer het
       woord 'undefined' in, en niemand struikelde erover omdat geen toets ernaar
       keek. */
    assert.doesNotMatch(index, /\bundefined\b|\bNaN\b/,
      'het overzicht toont undefined of NaN aan de lezer');
    assert.ok(index.includes(`${besluiten.telling.kandidaten}</b> kandidaten`));
    assert.ok(index.includes(`${besluiten.telling.door}</b> op een`));
    /* Elke kandidaat staat in de tabel, met zijn stand. */
    for (const b of besluiten.besluiten) {
      assert.ok(index.includes(`<code>${b.voorgenomen_route}</code>`),
        `${b.voorgenomen_route} staat niet in het overzicht`);
    }
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
});

test('de pilot is deterministisch: twee runs geven byte-identieke pagina’s', () => {
  const a = mkdtempSync(join(tmpdir(), 'pseo-pilot-a-'));
  const b = mkdtempSync(join(tmpdir(), 'pseo-pilot-b-'));
  try {
    draai(['--map', a, '--schoon'], 0);
    draai(['--map', b, '--schoon'], 0);
    const bestandenA = readdirSync(join(a, 'paginas')).sort();
    const bestandenB = readdirSync(join(b, 'paginas')).sort();
    assert.deepEqual(bestandenA, bestandenB);
    for (const f of bestandenA) {
      assert.equal(hash(join(a, 'paginas', f)), hash(join(b, 'paginas', f)), `${f} wijkt af`);
    }
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
});
