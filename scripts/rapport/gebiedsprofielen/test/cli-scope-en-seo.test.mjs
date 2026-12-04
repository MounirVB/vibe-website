/* ============================================================================
   TOETS — DE TWEE NIEUWE CLI-TAKKEN DRAAIEN ECHT
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT EN WAAROM HET EEN SUBPROCES START.

   Twee gaten van deze ronde zijn niet "een functie ontbreekt" maar "een laag
   heeft geen aanroeper":

     · `voorSeo()` had buiten de toetsen GEEN productieaanroeper. Gemeten vóór
       deze ronde: repo-breed alleen de definitie, de re-export uit index.mjs,
       één meetscript en toetsen. Een projectie zonder aanroeper is geen
       functionaliteit;
     · er was geen poort die Area Intelligence tegen de §16-scope meet, en dus
       geen opdracht die een mens kan draaien.

   Een toets die `voorSeo()` rechtstreeks aanroept, bewijst het eerste gat NIET
   — zo'n toets bestond al. Daarom starten deze twee een SUBPROCES met de echte
   opdrachtregel. Dat is de enige meting die aantoont dat er een weg naar deze
   laag is die geen testbestand is.

   BEIDE TAKKEN DOEN NUL VERZOEKEN, en dat wordt hier ook gemeten: zij staan
   vóór `haalGrenzen()` in de opdrachtregel, dus een machine zonder netwerk
   moet ze kunnen draaien. Zou er een verzoek bij zitten, dan loopt deze toets
   vast op de tijdslimiet in plaats van stil te slagen.

   EN ZIJ SCHRIJVEN NIET IN DE WERKBOOM: de SEO-uitvoer gaat naar een eigen map
   onder `os.tmpdir()`.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..', '..', '..');
const CLI = join(HIER, '..', 'cli.mjs');

const mappen = [];
afterEach(() => {
  while (mappen.length) {
    const m = mappen.pop();
    try { rmSync(m, { recursive: true, force: true }); } catch { /* al weg */ }
  }
});

/** De opdracht draaien, met de uitvoer en de exitcode. */
function draai(args) {
  try {
    const uit = execFileSync(process.execPath, [CLI, ...args], {
      cwd: WORTEL, encoding: 'utf8', timeout: 90000,
      /* Geen netwerkonderschepping nodig: deze takken horen er geen te doen.
         Doen zij er wél een, dan valt deze toets op de tijdslimiet. */
    });
    return { code: 0, uit };
  } catch (e) {
    return { code: e.status ?? -1, uit: `${e.stdout || ''}${e.stderr || ''}` };
  }
}

describe('--scope16 is een poort die een mens kan draaien', () => {
  test('zij draait, noemt veertien §16-groepen en geeft een oordeel', () => {
    const r = draai(['--scope16']);
    assert.ok(/§16-SCOPE/.test(r.uit), `onverwachte uitvoer:\n${r.uit.slice(0, 500)}`);
    /* ALLE VEERTIEN GROEPEN STAAN IN DE UITVOER. Een poort die er twaalf
       afdrukt, meet er twaalf. */
    for (let nr = 1; nr <= 14; nr += 1) {
      assert.ok(new RegExp(`§16-\\s?${nr}\\s`).test(r.uit), `§16-${nr} staat niet in de uitvoer`);
    }
    assert.ok(/^POORT\s+(GOED|AFGEKEURD)/m.test(r.uit), 'er komt geen oordeel uit');
    /* DE EXITCODE IS HET OORDEEL. Een poort die altijd 0 geeft, is geen poort —
       dat is in deze repository eerder voorgekomen. */
    const goed = /^POORT\s+GOED/m.test(r.uit);
    assert.equal(r.code, goed ? 0 : 1,
      `de uitvoer zegt ${goed ? 'GOED' : 'AFGEKEURD'} en de exitcode is ${r.code}`);
  });
});

describe('--seo-uitvoer geeft voorSeo() een productieaanroeper', () => {
  test('zij schrijft de SEO-projectie van één gemeente naar een opgegeven pad', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-seo-uit-'));
    mappen.push(map);
    const doel = join(map, 'seo.json');
    const r = draai(['--seo-uitvoer', '--gemeenten', 'GM0202', '--uit', doel]);
    assert.equal(r.code, 0, r.uit.slice(0, 800));
    assert.ok(existsSync(doel), `${doel} is niet geschreven`);
    const json = JSON.parse(readFileSync(doel, 'utf8'));
    assert.equal(json.aantal, 1);
    const g = json.gebieden[0];
    assert.equal(g.gebied.identificatie, 'GM0202');
    assert.ok(g.velden.length >= 1, 'geen enkel openbaar veld');
    assert.ok(Array.isArray(g.kenmerken), 'de §16-kenmerken ontbreken in de projectie');
    assert.ok(g.kenmerken.some((k) => k.veld16 === 9),
      'de netbeheerder (§16-veld 9) staat niet in de SEO-projectie');
    /* DE WEIGERINGENLIJST REIST MEE, OOK WANNEER ZIJ LEEG IS. Zonder dat veld
       leest een kortere projectie als een kleiner gebied.

       EN ZIJ IS HIER WERKELIJK LEEG, gemeten: Arnhem draagt vier openbare
       velden en twee openbare kenmerken, en geen enkel GEVULD gegeven dat
       geweerd moet worden. `geweerd` gaat namelijk over gevulde gegevens die
       niet openbaar mogen; een VERVALLEN gegeven staat er niet in — dat is
       geen weigering maar een ontbrekende meting. De weigering zelf wordt
       gemeten in `area16-naad.test.mjs`, met een congestiestand uit de
       gemeten voorraadfixture. */
    assert.ok(Array.isArray(g.geweerd), 'het veld `geweerd` ontbreekt in de uitvoer');
    assert.deepEqual(g.geweerd, [],
      `Arnhem draagt zonder capaciteitsvoorraad geen te weren gegeven; gemeten: ${JSON.stringify(g.geweerd)}`);
  });

  test('en met --droog schrijft zij niets', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-seo-droog-'));
    mappen.push(map);
    const doel = join(map, 'seo.json');
    const r = draai(['--seo-uitvoer', '--gemeenten', 'GM0202', '--uit', doel, '--droog']);
    assert.equal(r.code, 0, r.uit.slice(0, 500));
    assert.equal(existsSync(doel), false, 'met --droog is er toch geschreven');
    assert.match(r.uit, /DROOGLOOP/);
  });

  test('geen capaciteitskenmerk in de openbare projectie — ook niet als er een voorraad is', () => {
    /* DE HARDE GRENS AAN DE PUBLIEKE KANT, gemeten op de echte opdracht.
       `RECHTEN.capaciteitskaart.publiek` is false, dus een congestiestand mag
       hier nooit staan — ongeacht of de werkkopie bestaat. */
    const map = mkdtempSync(join(tmpdir(), 'vibe-seo-cap-'));
    mappen.push(map);
    const doel = join(map, 'seo.json');
    const r = draai(['--seo-uitvoer', '--gemeenten', 'GM0153', '--uit', doel]);
    assert.equal(r.code, 0, r.uit.slice(0, 500));
    const json = JSON.parse(readFileSync(doel, 'utf8'));
    const nrs = json.gebieden[0].kenmerken.map((k) => k.veld16);
    assert.ok(!nrs.includes(10), 'de congestiestand staat in de openbare projectie');
    assert.ok(!nrs.includes(11), 'de netuitbreidingen staan in de openbare projectie');
    const tekst = JSON.stringify(json);
    for (const woord of ['kleurcodes_afname', 'voedingsgebied', 'congestie_pc6']) {
      assert.ok(!tekst.includes(woord), `de openbare uitvoer draagt '${woord}'`);
    }
  });
});
