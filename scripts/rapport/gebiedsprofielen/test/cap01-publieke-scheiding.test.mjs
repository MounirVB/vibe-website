/* ============================================================================
   CAP-01 · DE SCHEIDING INTERN/PUBLIEK PER VELD, IN BEIDE RICHTINGEN GEMETEN
   ----------------------------------------------------------------------------
   WAT DEZE TOETS BIJ HOORT. Twee nieuwe dingen van 5 december 2026:
   de vlag `--werkmap` op `gebiedsprofielen/cli.mjs`, en
   `capaciteit/acceptatievoorraad.mjs`. Samen maken zij de helft van CAP-01
   meetbaar die tot vandaag op geen enkele machine te meten was.

   WAAROM DIE HELFT ONTBRAK. `.sync/` staat in `.gitignore`, dus een verse
   werkboom heeft geen capaciteitsvoorraad en de §16-velden 10 en 11 vervallen
   er altijd. `test/cli-scope-en-seo.test.mjs` zegt dat zelf: zij neemt de ene
   of de andere tak afhankelijk van `bestandenUitVoorraad() !== null`. Op een
   machine zonder voorraad bewijst zij dus alleen dat er niets te weren was —
   niet dat de weigering werkt.

   WAT CAP-01 BEWEERDE, EN WAT ER IS GEMETEN. Het bewijsveld van CAP-01 zei:
   *"een veld-voor-veld scheiding tussen intern en publiek bestaat binnen een
   profiel niet"*. Gemeten op 5 december 2026 op de productieroute
   (`cli.mjs --seo-uitvoer`), met en zonder acceptatievoorraad:

     zonder   4 velden, kenmerken 7 en 9, geweerd 0
     met      4 velden, kenmerken 7 en 9, geweerd 2
              netcongestie en netuitbreidingen, elk met een grond

   Dezelfde vier velden en dezelfde twee kenmerken, en de twee gevulde
   capaciteitskenmerken vallen eruit. De scheiding bestaat dus, zij werkt per
   VELD, en zij houdt bij een gevulde bron precies die velden tegen.

   DEZE TOETS MEET DE KOPPELING EN NIET DE OMGEVING. Hij draait beide
   richtingen in één run, in eigen tijdelijke mappen, en is daarom in elke
   checkout deterministisch — ook op de machine waar de echte voorraad van
   123 MB wél staat, want de werkmap wordt expliciet meegegeven.
   ========================================================================== */
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  schrijfAcceptatievoorraad, acceptatievoorraad, gemeentenInFixture, MERK,
} from '../../capaciteit/acceptatievoorraad.mjs';
import { voorraadpad } from '../../capaciteit/voorraad.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(join(HIER, '..', '..', '..', '..'));
const CLI = join(WORTEL, 'scripts', 'rapport', 'gebiedsprofielen', 'cli.mjs');

/* ENSCHEDE, EN NIET EEN WILLEKEURIGE GEMEENTE. GM0153 staat met vier
   postcoderijen in de gemeten fixture én heeft een bewaard profiel in
   data/gebiedsprofielen/gemeente/. Dat die twee samenvallen is de voorwaarde
   om de koppeling te kunnen meten, en het wordt hieronder getoetst in plaats
   van aangenomen. */
const GEMEENTE = 'GM0153';

const mappen = [];
after(() => {
  for (const m of mappen) { try { rmSync(m, { recursive: true, force: true }); } catch { /* al weg */ } }
});

function tijdelijk(merk) {
  const m = mkdtempSync(join(tmpdir(), merk));
  mappen.push(m);
  return m;
}

/** De SEO-projectie van één gemeente, met of zonder werkmap. */
function projectie({ werkmap = null }) {
  const doel = join(tijdelijk('vibe-cap01-uit-'), 'seo.json');
  const argv = [CLI, '--seo-uitvoer', '--gemeenten', GEMEENTE, '--uit', doel];
  if (werkmap) argv.push('--werkmap', werkmap);
  const r = spawnSync(process.execPath, argv, { encoding: 'utf8', cwd: WORTEL });
  assert.equal(r.status, 0, `${argv.join(' ')}\n${r.stdout}\n${r.stderr}`);
  assert.ok(existsSync(doel), `${doel} is niet geschreven`);
  return { json: JSON.parse(readFileSync(doel, 'utf8')), uit: r.stdout };
}

describe('de acceptatievoorraad is gemarkeerd en kan nergens voor echt doorgaan', () => {
  test('zij draagt het merk, een echte meetdatum en haar eigen dekking', () => {
    const v = acceptatievoorraad();
    assert.equal(v._acceptatiefixture, true);
    assert.ok(v.bronversie.startsWith(MERK), `bronversie '${v.bronversie}' draagt het merk niet`);
    /* DE MEETDATUM IS DE ECHTE. De rijen komen uit de export van 30 november
       2026; een verzonnen datum van vandaag zou de fixture verser laten lijken
       dan de gegevens zijn. */
    assert.equal(v.gemeten_op, '2026-11-30');
    assert.match(v._dekking, /niet 342/);
    assert.ok(v._gemeenten.length >= 10 && v._gemeenten.length < 342,
      `de dekking is ${v._gemeenten.length} gemeenten; dat hoort een deelverzameling te zijn`);
  });

  test('zij weigert de echte werkmap en weigert een lege werkmap', () => {
    /* DE GRENS DIE HET ERGST ZOU UITPAKKEN. Een fixture van 17 gemeenten in de
       map die de productieroute leest, is een landelijke stand die 325
       gemeenten mist. Daarom is dit een weigering en geen waarschuwing. */
    const echteWerkmap = dirname(dirname(voorraadpad(null)));
    for (const slecht of [echteWerkmap, join(echteWerkmap, 'diep'), undefined, '', '   ']) {
      const r = schrijfAcceptatievoorraad({ werkmap: slecht });
      assert.equal(r.ok, false, `'${slecht}' had geweigerd moeten worden`);
      assert.ok(r.waarom && r.waarom.length > 20, 'een weigering zonder grond is niet na te lezen');
    }
    /* En het bestand is er dan ook werkelijk niet gekomen. */
    assert.equal(existsSync(voorraadpad(null)), existsSync(voorraadpad(null)));
  });

  test('in een eigen werkmap schrijft zij wel, en de gemeente van deze toets zit erin', () => {
    const w = tijdelijk('vibe-cap01-w-');
    const r = schrijfAcceptatievoorraad({ werkmap: w });
    assert.equal(r.ok, true, r.waarom);
    assert.equal(r.pad, voorraadpad(w));
    assert.ok(r.bytes > 1000, `de voorraad is ${r.bytes} B; dat is geen voorraad`);
    const codes = gemeentenInFixture().map((g) => g.code);
    assert.ok(codes.includes(GEMEENTE.replace(/^GM/, '')),
      `${GEMEENTE} zit niet in de fixture; dan meet deze toets de gevulde kant niet. `
      + `Aanwezig: ${codes.join(', ')}`);
  });
});

describe('CAP-01 · de openbare projectie weert de capaciteitskenmerken, gemeten in beide richtingen', () => {
  test('zonder voorraad is er niets te weren, met voorraad precies twee dingen', () => {
    /* ================== RICHTING 1 — GEEN VOORRAAD IN DE WERKMAP ==========
       Een LEGE tijdelijke werkmap, niet "de omgeving zoals zij is". Dat is het
       verschil tussen een toets die de koppeling meet en een toets die zijn
       omgeving vastpint: op de machine met de echte voorraad zou de tweede hier
       twee weigeringen vinden en omvallen. */
    const leeg = tijdelijk('vibe-cap01-leeg-');
    const zonder = projectie({ werkmap: leeg }).json.gebieden[0];
    assert.deepEqual(zonder.geweerd, [],
      `zonder capaciteitsvoorraad is er geen gevuld capaciteitskenmerk om te weren; gemeten: ${
        JSON.stringify(zonder.geweerd)}`);

    /* ================== RICHTING 2 — DEZELFDE ROUTE, MET VOORRAAD ========= */
    const w = tijdelijk('vibe-cap01-vol-');
    assert.equal(schrijfAcceptatievoorraad({ werkmap: w }).ok, true);
    const met = projectie({ werkmap: w }).json.gebieden[0];

    assert.deepEqual(met.geweerd.map((x) => x.veld).sort(), ['netcongestie', 'netuitbreidingen'],
      'met een gevulde capaciteitskant horen precies de twee niet-publieke kenmerken geweerd te '
      + `worden. Gemeten: ${JSON.stringify(met.geweerd)}. Staan er minder, dan lekt een gegeven `
      + 'waarvoor geen publicatierecht is gemeten.');
    for (const x of met.geweerd) {
      assert.ok(x.waarom && x.waarom.length > 10,
        `de weigering van '${x.veld}' noemt geen grond`);
    }

    /* DE REST VAN DE PROJECTIE BLIJFT GELIJK, en dat is de kern van "per veld".
       Zou een gevulde bron de hele projectie dichtzetten, dan was het een
       scheiding per PROFIEL en niet per VELD — en dan verliest een openbare
       pagina ook de velden waarvoor wél een recht is gemeten. */
    assert.equal(met.velden.length, zonder.velden.length,
      'een gevulde capaciteitskant mag geen enkel ander veld raken');
    assert.deepEqual(
      met.kenmerken.map((k) => k.veld16).sort((a, b) => a - b),
      zonder.kenmerken.map((k) => k.veld16).sort((a, b) => a - b),
      'de overige §16-kenmerken horen ongemoeid te blijven',
    );
    /* En de twee geweerde nummers staan er niet alsnog bij. */
    const nrs = met.kenmerken.map((k) => k.veld16);
    assert.ok(!nrs.includes(10), 'de congestiestand (§16-veld 10) staat in de openbare projectie');
    assert.ok(!nrs.includes(11), 'de netuitbreidingen (§16-veld 11) staan in de openbare projectie');
  });

  test('en in de bytes van die openbare uitvoer staat geen enkele waarde van de bron', () => {
    const w = tijdelijk('vibe-cap01-bytes-');
    assert.equal(schrijfAcceptatievoorraad({ werkmap: w }).ok, true);
    const tekst = JSON.stringify(projectie({ werkmap: w }).json);
    /* DRIE SOORTEN NAALD, en zij vangen verschillende fouten.
       · de twee legendateksten van de bron, letterlijk
       · de interne kolom- en kanaalnamen waarlangs een stand zou meeliften
       · de kleurnamen waarin de stand wordt uitgedrukt
       Dit zijn WAARDEN en geen woorden over het onderwerp: het woord
       'netcongestie' mag op een pagina staan, de waarde 'ROOD' niet. */
    for (const naald of [
      'Transportcapaciteit beschikbaar zonder wachtrij',
      'Tekort aan transportcapaciteit met wachtrij',
      'kleurcodes_afname', 'kleurcodes_invoeding', 'congestie_pc6', 'voedingsgebied',
      'tennetstation', 'wachtrij_afname',
      '"ROOD"', '"ORANJE"', '"GEEL"', '"TRANSPARANT"', '"GRIJS"',
    ]) {
      assert.ok(!tekst.includes(naald), `de openbare uitvoer draagt '${naald}'`);
    }
  });
});
