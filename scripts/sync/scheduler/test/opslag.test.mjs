/* ============================================================================
   TOETS — DE PERSISTENTE LAAG
   ----------------------------------------------------------------------------
   De belangrijkste toets van deze werkstroom staat in dit bestand:

     "een onderbroken synchronisatie laat geen halve dataset als actuele
      versie achter"

   en hij wordt niet met een nagebootste fout gemeten maar met een KINDPROCES
   dat werkelijk `process.exit(1)` doet tussen het stageren en het bevestigen.
   Een geworpen Error zou door een `try` kunnen worden opgevangen en bewijst
   daarmee alleen dat de foutafhandeling werkt; een exit bewijst dat de
   bestanden op schijf de garantie dragen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  opslag, journaliseer, journaal, REGEL, TAAKSTATUS, zetTaak, leesTaak, isAlGedaan,
  stageerVersie, bevestigVersie, actueleVersie, actueleWaarde, leesVersie, versies,
  verwerpStage, herstel, schrijfAtomisch, zetDodeLetter, dodeLetters, wisDodeLetter,
  bronnenInOpslag, afgeleidenInOpslag, taakstaat,
} from '../opslag.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const SCHEDULER = join(HIER, '..');

const verseMap = () => mkdtempSync(join(tmpdir(), 'sync-opslag-'));

/* Een bronsleutel die het register kent; `stageerVersie` eist geen registratie,
   maar de rest van de laag werkt met echte sleutels en dat houden wij hier zo. */
const BRON = 'bestuurlijke_gebieden';

function versie(n) {
  return {
    ophaaldatum: `2026-11-${String(n).padStart(2, '0')}`,
    aantal_gemeenten: 2,
    per_gemeente: { '0014': { naam: 'Groningen', provincie: 'Groningen' }, '0202': { naam: `Arnhem-${n}`, provincie: 'Gelderland' } },
  };
}

describe('atomisch schrijven', () => {
  test('schrijft via een tijdelijk bestand en laat niets achter', () => {
    const map = verseMap();
    const pad = join(map, 'x.json');
    schrijfAtomisch(pad, '{"a":1}\n');
    assert.equal(readFileSync(pad, 'utf8'), '{"a":1}\n');
    assert.deepEqual(readdirSync(map), ['x.json'], 'er mag geen .nieuw-bestand blijven staan');
  });

  test('een tweede schrijfactie vervangt de inhoud volledig', () => {
    const map = verseMap();
    const pad = join(map, 'x.json');
    schrijfAtomisch(pad, 'een lange eerste inhoud die langer is dan de tweede');
    schrijfAtomisch(pad, 'kort');
    assert.equal(readFileSync(pad, 'utf8'), 'kort', 'een restant van de eerste inhoud betekent dat er in plaats van hernoemd is overschreven');
  });
});

describe('het journaal', () => {
  test('een onbekende soort wordt geweigerd', () => {
    const o = opslag({ werkmap: verseMap() });
    assert.throws(() => journaliseer(o, 'VERZONNEN', {}), /geen journaalsoort/);
  });

  test('regels komen in volgorde terug en zijn op soort te filteren', () => {
    const o = opslag({ werkmap: verseMap() });
    journaliseer(o, REGEL.CYCLUS_START, { cyclus: 'c1' });
    journaliseer(o, REGEL.TAAK_GEREED, { bron: BRON });
    journaliseer(o, REGEL.CYCLUS_EINDE, { cyclus: 'c1' });
    assert.equal(journaal(o).regels.length, 3);
    assert.deepEqual(journaal(o, { soort: REGEL.TAAK_GEREED }).regels.map((r) => r.bron), [BRON]);
    assert.equal(journaal(o, { bron: BRON }).regels.length, 1);
  });

  test('een afgekapte laatste regel wordt GEMELD en niet stil weggelaten', () => {
    const o = opslag({ werkmap: verseMap() });
    journaliseer(o, REGEL.CYCLUS_START, { cyclus: 'c1' });
    writeFileSync(o.journaalpad, `${readFileSync(o.journaalpad, 'utf8')}{"t":"nu","soo`);
    const j = journaal(o);
    assert.equal(j.regels.length, 1);
    assert.equal(j.kapot, 1, 'een journaal dat zijn eigen schade verzwijgt, is geen journaal');
  });
});

describe('de taakstaat en idempotency', () => {
  test('een afgeronde taak wordt als al gedaan herkend', () => {
    const o = opslag({ werkmap: verseMap() });
    assert.equal(isAlGedaan(o, 'c1-bron'), false);
    zetTaak(o, 'c1-bron', { status: TAAKSTATUS.UITVOEREND, bron: BRON });
    assert.equal(isAlGedaan(o, 'c1-bron'), false, 'UITVOEREND is niet gedaan');
    zetTaak(o, 'c1-bron', { status: TAAKSTATUS.GEREED });
    assert.equal(isAlGedaan(o, 'c1-bron'), true);
    assert.equal(leesTaak(o, 'c1-bron').bron, BRON, 'eerder gezette velden blijven staan');
  });

  test('een taak-id dat een pad zou kunnen worden, wordt geweigerd', () => {
    const o = opslag({ werkmap: verseMap() });
    assert.throws(() => zetTaak(o, '../ontsnapt', { status: TAAKSTATUS.GEREED }), /geen geldige taak-id/);
    assert.throws(() => stageerVersie(o, BRON, 'a/b', versie(1)), /geen geldige taak-id/);
    assert.throws(() => stageerVersie(o, '../../etc', 't1', versie(1)), /geen geldige bronsleutel/);
  });

  test('de staat overleeft een nieuwe opslag op dezelfde map — persistentie', () => {
    const map = verseMap();
    zetTaak(opslag({ werkmap: map }), 't1', { status: TAAKSTATUS.GEREED, bron: BRON });
    assert.equal(isAlGedaan(opslag({ werkmap: map }), 't1'), true);
  });
});

describe('versies: stageren, bevestigen, bewaren', () => {
  test('stageren maakt nog GEEN actuele versie', () => {
    const o = opslag({ werkmap: verseMap() });
    const s = stageerVersie(o, BRON, 't1', versie(1));
    assert.match(s.hash, /^ih1-/);
    assert.equal(actueleVersie(o, BRON), null, 'een gestageerde versie is nog niet aangewezen');
    assert.equal(versies(o, BRON).length, 0);
  });

  test('bevestigen schrijft de versie en wijst hem aan', () => {
    const o = opslag({ werkmap: verseMap() });
    const s = stageerVersie(o, BRON, 't1', versie(1));
    const b = bevestigVersie(o, BRON, 't1', s.hash);
    assert.equal(b.ok, true);
    assert.equal(actueleVersie(o, BRON).hash, s.hash);
    assert.deepEqual(actueleWaarde(o, BRON), versie(1));
    assert.equal(versies(o, BRON).length, 1);
  });

  test('HALVE BYTES WORDEN NIET BEVESTIGD', () => {
    const o = opslag({ werkmap: verseMap() });
    const eerste = stageerVersie(o, BRON, 't1', versie(1));
    bevestigVersie(o, BRON, 't1', eerste.hash);

    const s = stageerVersie(o, BRON, 't2', versie(2));
    /* De gestageerde bytes afkappen — precies wat een proces achterlaat dat
       midden in het schrijven omvalt. */
    const stagepad = join(o.werkmap, 'bronnen', BRON, 'stage', 't2.json');
    const heel = readFileSync(stagepad, 'utf8');
    writeFileSync(stagepad, heel.slice(0, Math.floor(heel.length / 2)));

    const b = bevestigVersie(o, BRON, 't2', s.hash);
    assert.equal(b.ok, false);
    assert.match(b.waarom, /geldige JSON/);
    assert.equal(actueleVersie(o, BRON).hash, eerste.hash, 'de actuele versie moet de VORIGE, volledige versie zijn');
    assert.equal(versies(o, BRON).length, 1, 'de halve versie mag niet in de historie komen');
    assert.equal(readdirSync(join(o.werkmap, 'bronnen', BRON, 'onderbroken')).length, 1, 'hij hoort bewaard te blijven in onderbroken/');
  });

  test('een gestageerde versie met een andere inhoud dan verwacht wordt geweigerd', () => {
    const o = opslag({ werkmap: verseMap() });
    const s = stageerVersie(o, BRON, 't1', versie(1));
    const b = bevestigVersie(o, BRON, 't1', `${s.hash}-anders`);
    assert.equal(b.ok, false);
    assert.match(b.waarom, /hash/);
    assert.equal(actueleVersie(o, BRON), null);
  });

  test('DE HISTORIE BLIJFT: een tweede versie verdringt de eerste niet', () => {
    const o = opslag({ werkmap: verseMap() });
    const a = stageerVersie(o, BRON, 't1', versie(1));
    bevestigVersie(o, BRON, 't1', a.hash);
    const b = stageerVersie(o, BRON, 't2', versie(2));
    bevestigVersie(o, BRON, 't2', b.hash);

    assert.equal(versies(o, BRON).length, 2);
    assert.equal(actueleVersie(o, BRON).hash, b.hash);
    assert.deepEqual(leesVersie(o, BRON, a.hash), versie(1), 'de historische versie moet opvraagbaar blijven');
  });

  test('dezelfde inhoud twee keer bevestigen levert ÉÉN versie op', () => {
    const o = opslag({ werkmap: verseMap() });
    const a = stageerVersie(o, BRON, 't1', versie(1));
    bevestigVersie(o, BRON, 't1', a.hash);
    const eersteBytes = readFileSync(join(o.werkmap, 'bronnen', BRON, 'versies', `${a.hash}.json`), 'utf8');
    const b = stageerVersie(o, BRON, 't2', versie(1));
    assert.equal(b.hash, a.hash, 'gelijke inhoud geeft dezelfde inhoudshash');
    bevestigVersie(o, BRON, 't2', b.hash);
    assert.equal(versies(o, BRON).length, 1);
    assert.equal(
      readFileSync(join(o.werkmap, 'bronnen', BRON, 'versies', `${a.hash}.json`), 'utf8'),
      eersteBytes,
      'de eerste bevestiging is de historische waarheid en wordt niet overschreven',
    );
  });

  test('de inhoudshash negeert de ophaaldatum — detectie op inhoud, niet op tijdstempel', () => {
    const o = opslag({ werkmap: verseMap() });
    const a = stageerVersie(o, BRON, 't1', versie(1));
    const andereDatum = { ...versie(1), ophaaldatum: '1999-01-01' };
    const b = stageerVersie(o, BRON, 't2', andereDatum);
    assert.equal(a.hash, b.hash);
  });
});

describe('herstel na een herstart', () => {
  test('een weesbestand onder stage/ gaat naar onderbroken/ en nooit naar actueel', () => {
    const o = opslag({ werkmap: verseMap() });
    const a = stageerVersie(o, BRON, 't1', versie(1));
    bevestigVersie(o, BRON, 't1', a.hash);
    stageerVersie(o, BRON, 't2', versie(2));   // blijft staan: de cyclus is afgebroken

    const r = herstel(o);
    assert.equal(r.weesstages.length, 1);
    assert.equal(r.weesstages[0].bron, BRON);
    assert.equal(actueleVersie(o, BRON).hash, a.hash);
    assert.equal(versies(o, BRON).length, 1);
    assert.equal(readdirSync(join(o.werkmap, 'bronnen', BRON, 'stage')).length, 0);
    assert.equal(readdirSync(join(o.werkmap, 'bronnen', BRON, 'onderbroken')).length, 1);
    assert.ok(journaal(o, { soort: REGEL.HERSTEL_WEESSTAGE }).regels.length, 'het herstel hoort in het journaal');
  });

  test('taken op UITVOEREND worden ONDERBROKEN met een reden die GEMETEN is', () => {
    const o = opslag({ werkmap: verseMap() });
    zetTaak(o, 't1', { status: TAAKSTATUS.UITVOEREND, bron: BRON });
    zetTaak(o, 't2', { status: TAAKSTATUS.AANGEBODEN, bron: BRON });
    zetTaak(o, 't3', { status: TAAKSTATUS.GEREED, bron: BRON });
    const r = herstel(o);
    assert.equal(r.taken.length, 2);
    assert.equal(leesTaak(o, 't1').status, TAAKSTATUS.ONDERBROKEN);
    /* DEZE BEWERING IS VERANDERD, EN DAT IS DE REPARATIE EN GEEN AANPASSING AAN
       DE CODE. Hij eiste de tekst "het proces dat hem uitvoerde bestaat niet
       meer". Die uitspraak is nooit gemeten: `herstel()` kent geen pid en kan
       over een ander proces niets weten. Wie het WEL kan meten is `slot.mjs`,
       want die leest de pid van de houder en vraagt met signaal 0 of hij nog
       bestaat; `draaiCyclus()` geeft dat bewijs mee in `slotbewijs`. Zonder
       bewijs — zoals hier, waar `herstel()` los wordt aangeroepen — staat er
       NIET GEMETEN. */
    assert.match(leesTaak(o, 't1').waarom, /NIET GEMETEN/);
    assert.doesNotMatch(leesTaak(o, 't1').waarom, /bestaat niet meer/,
      'een bewering over een ander proces hoort hier niet te staan zonder meting');
    assert.equal(leesTaak(o, 't3').status, TAAKSTATUS.GEREED, 'een afgeronde taak wordt niet aangeraakt');
  });

  test('met een slotbewijs draagt de onderbroken taak die METING', () => {
    const o = opslag({ werkmap: verseMap() });
    zetTaak(o, 't1', { status: TAAKSTATUS.UITVOEREND, bron: BRON });
    herstel(o, { slotbewijs: 'GEMETEN bij de overname van het slot: er is geen proces met pid 4242' });
    assert.match(leesTaak(o, 't1').waarom, /GEMETEN bij de overname van het slot: er is geen proces met pid 4242/);
    assert.equal(journaal(o, { soort: REGEL.HERSTEL_TAAK }).regels[0].slotbewijs,
      'GEMETEN bij de overname van het slot: er is geen proces met pid 4242',
      'en het journaal draagt het bewijs ook, zodat het later na te lezen is');
  });

  test('een aanwijzing naar een verdwenen versie valt terug op de nieuwste hele versie', () => {
    const o = opslag({ werkmap: verseMap() });
    const a = stageerVersie(o, BRON, 't1', versie(1));
    bevestigVersie(o, BRON, 't1', a.hash);
    const b = stageerVersie(o, BRON, 't2', versie(2));
    bevestigVersie(o, BRON, 't2', b.hash);
    rmSync(join(o.werkmap, 'bronnen', BRON, 'versies', `${b.hash}.json`));

    const r = herstel(o);
    assert.deepEqual(r.teruggevallen, [{ bron: BRON, was: b.hash, nu: a.hash }]);
    assert.equal(actueleVersie(o, BRON).hash, a.hash);
    assert.equal(actueleVersie(o, BRON).teruggevallen_van, b.hash);
  });

  test('zonder enige hele versie wordt de aanwijzing VERWIJDERD en niet op een gok laten staan', () => {
    const o = opslag({ werkmap: verseMap() });
    const a = stageerVersie(o, BRON, 't1', versie(1));
    bevestigVersie(o, BRON, 't1', a.hash);
    rmSync(join(o.werkmap, 'bronnen', BRON, 'versies', `${a.hash}.json`));
    const r = herstel(o);
    assert.deepEqual(r.teruggevallen, [{ bron: BRON, was: a.hash, nu: null }]);
    assert.equal(actueleVersie(o, BRON), null, 'geen actuele versie is een eerlijke staat; een aanwijzing naar niets niet');
  });

  test('herstel op een lege opslag doet niets en klaagt niet', () => {
    const o = opslag({ werkmap: verseMap() });
    /* `weesafgeleiden` IS EEN VIERDE LIJST GEWORDEN, en dat is de reparatie van
       B13: `herstel()` wandelde alleen `bronnen/` af en was blind voor
       `afgeleiden/<laag>/stage/`. Een afgebroken laagberekening leverde daardoor
       een vals "niets te herstellen" — 0 weesstages, 0 taken, 0 terugvallen,
       terwijl er een weesbestand lag. */
    assert.deepEqual(herstel(o), {
      weesstages: [], weesafgeleiden: [], teruggevallen: [], taken: [],
    });
    assert.deepEqual(bronnenInOpslag(o), []);
    assert.deepEqual(afgeleidenInOpslag(o), []);
  });
});

describe('EEN ECHT AFGEBROKEN PROCES — de belangrijkste toets', () => {
  test('een kindproces dat na het stageren exit(1) doet, laat de VORIGE versie actueel', () => {
    const map = verseMap();
    const o = opslag({ werkmap: map });

    /* Versie één netjes bevestigen. */
    const a = stageerVersie(o, BRON, 'eerste', versie(1));
    bevestigVersie(o, BRON, 'eerste', a.hash);
    const vorigeBytes = readFileSync(join(map, 'bronnen', BRON, 'versies', `${a.hash}.json`));

    /* Nu een kindproces dat versie twee stageert en zich daarna hard afbreekt.
       Geen Error, geen try: een echte exit. */
    const script = join(map, 'breek.mjs');
    writeFileSync(script, `
      const { opslag, stageerVersie } = await import(${JSON.stringify(join(SCHEDULER, 'opslag.mjs'))});
      const o = opslag({ werkmap: ${JSON.stringify(map)} });
      stageerVersie(o, ${JSON.stringify(BRON)}, 'tweede', ${JSON.stringify(versie(2))});
      process.exit(1);
    `);
    const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    assert.equal(r.status, 1, `het kindproces moest met 1 eindigen; stderr: ${r.stderr}`);

    /* HET BEWIJS. */
    assert.equal(actueleVersie(o, BRON).hash, a.hash, 'de actuele versie is nog de volledige eerste versie');
    assert.deepEqual(actueleWaarde(o, BRON), versie(1));
    assert.equal(versies(o, BRON).length, 1, 'de halve synchronisatie staat niet in de historie');
    assert.deepEqual(
      readFileSync(join(map, 'bronnen', BRON, 'versies', `${a.hash}.json`)),
      vorigeBytes,
      'de bestaande versie is byte-voor-byte onaangeroerd',
    );
    assert.equal(readdirSync(join(map, 'bronnen', BRON, 'stage')).length, 1, 'er staat een weesbestand klaar voor het herstel');

    /* En na het herstel is ook dat weesbestand opgeruimd — met behoud. */
    const h = herstel(o);
    assert.equal(h.weesstages.length, 1);
    assert.equal(actueleVersie(o, BRON).hash, a.hash);
    assert.equal(readdirSync(join(map, 'bronnen', BRON, 'onderbroken')).length, 1);
  });
});

describe('dode letters', () => {
  test('een dode letter blijft op schijf staan en is per TAAK te wissen', () => {
    const map = verseMap();
    zetDodeLetter(opslag({ werkmap: map }), {
      bron: BRON, taaksleutel: BRON, taak_id: 't1', waarom: 'HTTP 503', soort: 'TIJDELIJK',
    });
    const o2 = opslag({ werkmap: map });
    assert.equal(dodeLetters(o2).length, 1, 'de lijst moet een herstart overleven');
    assert.equal(dodeLetters(o2)[0].waarom, 'HTTP 503');
    assert.ok(journaal(o2, { soort: REGEL.DODE_LETTER }).regels.length);

    /* WISSEN OP BRONNAAM ALLEEN DOET NIETS MEER, en dat is de reparatie van B5.
       Het taakregister kan twee taken op één bron hebben (`cbs_vestigingen` en
       `cbs_bedrijfstakken` dragen beide bron `cbs`); wissen op bronnaam liet de
       GESLAAGDE taak de dode letter van de MISLUKTE opruimen. Gemeten in de
       oude code: één DODE_LETTER-regel in het journaal en nul dode letters op
       schijf. */
    wisDodeLetter(o2, BRON);
    assert.equal(dodeLetters(o2).length, 1,
      'een aanroeper die alleen een bron weet, weet niet genoeg om iets te wissen');
    wisDodeLetter(o2, BRON, { taaksleutel: 'een-andere-taak' });
    assert.equal(dodeLetters(o2).length, 1, 'en een andere taak van dezelfde bron raakt hem niet aan');
    wisDodeLetter(o2, BRON, { taaksleutel: BRON });
    assert.equal(dodeLetters(o2).length, 0, 'de taak die hem heeft achtergelaten, ruimt hem op');
  });
});

describe('wat deze laag toevoegt aan de bestaande wachtrij', () => {
  /* OMGEDRAAID OP 5 DECEMBER 2026. Deze regel eiste `/GEEN PERSISTENTE RIJ/` in
     api/rapport/wachtrij.js en hield daarmee de reparatie van §60 post 8 tegen
     (zie `wachtrijstaat.js` en de toelichting in
     scheduler/test/hergebruik.test.mjs). Wat deze laag TOEVOEGT is niet meer
     "persistentie tegenover geen persistentie" maar: de rij bewaart alleen een
     TOESTAND, deze laag bewaart de taak MET zijn versies en zijn journaal. */
  test('api/rapport/wachtrij.js bewaart een toestand en geen versies of journaal', () => {
    const tekst = readFileSync(join(SCHEDULER, '..', '..', '..', 'api', 'rapport', 'wachtrij.js'), 'utf8');
    assert.match(tekst, /volhard/, 'de rij kent geen volhard-haak');
    assert.doesNotMatch(tekst, /journaal|stageerVersie|actueleWaarde/,
      'de bestaande rij kent geen versies en geen journaal; dat is wat deze laag toevoegt');
    assert.doesNotMatch(tekst, /per_minuut|tempogrens/, 'en dat hij geen tempogrens kent, ook');
  });

  test('de werkmap wordt aangemaakt en draagt de twee vaste onderdelen', () => {
    const map = join(verseMap(), 'nog-niet-bestaand');
    mkdirSync(dirname(map), { recursive: true });
    const o = opslag({ werkmap: map });
    assert.ok(existsSync(join(map, 'bronnen')));
    assert.ok(existsSync(join(map, 'profielen')));
    assert.deepEqual(taakstaat(o), {});
  });

  test('verwerpStage op een niet-bestaande stage geeft null en knalt niet', () => {
    const o = opslag({ werkmap: verseMap() });
    assert.equal(verwerpStage(o, BRON, 'bestaat-niet', 'reden'), null);
  });
});
