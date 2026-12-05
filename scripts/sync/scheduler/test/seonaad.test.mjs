/* ============================================================================
   TOETS — DE SEO-NAAD WORDT GEMETEN, NIET BEWEERD
   ----------------------------------------------------------------------------
   node --test scripts/sync/scheduler/test/seonaad.test.mjs

   HET DEFECT DAT HIER WORDT VASTGEHOUDEN, en het is gemeten. Schakel 8 van
   beide ketenproeven droeg een VASTE TEKST, `NAAD_SEO`, met vindplaatsen erin:
   `laadBewijsregister()` op r349, r716 en r874. Twee van die drie nummers waren
   op 5 december 2026 al onjuist — gemeten staan de aanroepen op 349, 753 en
   911. En de uitkomst van die schakel stond vast: `raakbaar.length > 0 ? NAAD :
   GAT`. Werd de naad gedicht, dan bleef de keten hem NAAD noemen; groeide hij,
   dan ook.

   WAT DEZE TOETS DAAROM EIST, in deze orde:

     1 DE VINDPLAATSEN WORDEN OP DE CODE GEMETEN. Een naam in een commentaar of
       in een tekenreeks is geen aanroep. Met een POSITIEVE CONTROLE: hetzelfde
       bestand mét een echte aanroep moet er wél één opleveren, anders slaagt de
       meting ook als zij blind is.
     2 DE REGELNUMMERING BLIJFT HEEL. `zonderCommentaar()` trekt een
       blokcommentaar samen tot één spatie; dan schuift elk nummer erna op en
       wijst de bevinding naar code die daar niet staat.
     3 ELK GEMELD NUMMER STAAT IN HET BESTAND ZOALS HET NU OP SCHIJF LIGT.
     4 DE UITKOMST VAN DE SCHAKEL IS DRIETALLIG EN VOLGT DE METING.
     5 DE DOORGIFTEMETING HEEFT EEN POSITIEVE CONTROLE, en die werkt beide
       kanten op: een bouwer die het register WEL aanneemt levert `true`, een
       die het laat vallen `false`, en een lijst waarin geen enkele
       gemeentenaam staat levert `null` — NIET GEMETEN — en niet `false`.
     6 DE NAAD IS IN DEZE BOOM MEETBAAR: geen `null`.
     7 DE NAADTEKST DRAAGT GEEN NUMMER DAT NIET UIT DE METING KOMT.
     8 GEEN VAN DE TWEE KETENPROEVEN DRAAGT DE VINDPLAATS NOG ZELF.

   WAT HIER NIET WORDT VASTGEPIND: niet het AANTAL aanroepen, niet de
   regelnummers, en niet de richting van de uitkomst. Wordt de naad gedicht in
   `scripts/seo/pseo/entiteiten.mjs`, dan blijft deze toets groen en slaat de
   keten om naar PASS — precies wat een poort die een reparatie niet tegenhoudt
   hoort te doen.

   NUL VERZOEKEN NAAR BUITEN; alles leest van schijf.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  vindplaatsen, zonderCommentaarMetRegels, gemerkteRegisters, meetDoorgifte, meetSeoNaad,
  naadtekst, NAADBESTAND, LOADERS, MERK,
} from '../seonaad.mjs';
import * as KETENPROEF from '../ketenproef.mjs';
import { SCHAKEL, seoUitkomst } from '../ketenproef.mjs';
import { WORTEL } from '../opslag.mjs';
import * as LADERS from '../../../rapport/netbeheerder-intelligence.mjs';
import { zonderCommentaar } from '../../../qa/statisch.mjs';

const METING = await meetSeoNaad();

/** Een bestand in een eigen map, met `wortel` en `bestand` zoals de meting ze wil. */
function bestandMet(inhoud) {
  const map = mkdtempSync(join(tmpdir(), 'seonaad-toets-'));
  writeFileSync(join(map, 'proef.mjs'), inhoud);
  return { wortel: map, bestand: 'proef.mjs' };
}

/* ========================================================================== */
describe('1 en 2 · de vindplaatsen worden op de CODE gemeten', () => {
  test('een naam in commentaar of in een tekenreeks is GEEN aanroep', () => {
    const b = bestandMet([
      '/* hier staat laadGemeenten() in een blokcommentaar */',
      "const t = 'laadBewijsregister()';",
      '// en laadGemeenten() in een regelcommentaar',
      'export function niets() { return t; }',
    ].join('\n'));
    const u = vindplaatsen(b);
    assert.equal(u.bestaat, true);
    assert.deepEqual(u.zonder_pad, [], 'commentaar en tekenreeksen zijn geen code');
    assert.equal(u.aantal_zonder_pad, 0);
    assert.equal(u.reden, null, 'de twee lezingen horen hier niet uiteen te lopen');
  });

  test('POSITIEVE CONTROLE: hetzelfde bestand mét een echte aanroep levert er wél één op', () => {
    /* Zonder deze helft bewijst de toets hierboven niets: een meter die niets
       ziet, slaagt daar ook. */
    const b = bestandMet([
      '/* hier staat laadGemeenten() in een blokcommentaar */',
      "const t = 'laadBewijsregister()';",
      'export function echtelijk() {',
      '  return laadGemeenten();',
      '}',
    ].join('\n'));
    const u = vindplaatsen(b);
    assert.equal(u.aantal_zonder_pad, 1);
    assert.equal(u.zonder_pad[0].loader, 'laadGemeenten');
    assert.equal(u.zonder_pad[0].regel, 4, 'de aanroep staat op regel 4 van dit proefbestand');
    assert.equal(u.zonder_pad[0].functie, 'echtelijk',
      'zonder de omliggende functie is een regelnummer het enige houvast, en dat veroudert');
  });

  test('een aanroep MET pad wordt apart geteld en niet als naad', () => {
    const b = bestandMet('export function f() { return laadBewijsregister(mijnPad); }');
    const u = vindplaatsen(b);
    assert.equal(u.aantal_zonder_pad, 0);
    assert.equal(u.met_pad.length, 1);
    assert.equal(u.met_pad[0].argument, 'mijnPad');
  });

  test('een bestand dat niet bestaat levert NIET GEMETEN op, met de reden', () => {
    const u = vindplaatsen({ wortel: tmpdir(), bestand: 'bestaat-hier-niet-xyz.mjs' });
    assert.equal(u.bestaat, false);
    assert.equal(u.aantal_zonder_pad, null, 'null betekent NIET GEMETEN en 0 zou een getal zijn');
    assert.ok(u.reden.includes('bestaat niet'));
  });

  test('de regelindeling blijft heel: een blokcommentaar schuift niets op', () => {
    const bron = ['/*', ' *', ' * vier regels commentaar', ' */', 'laadGemeenten();'].join('\n');
    const heel = zonderCommentaarMetRegels(bron);
    assert.equal(heel.split('\n').length, bron.split('\n').length,
      'het aantal regels hoort gelijk te blijven');
    assert.equal(heel.split('\n')[4].trim(), 'laadGemeenten();');
    /* EN DE NAÏEVE LEZING SCHUIFT WEL OP — dat is waarom deze variant er is. */
    assert.ok(zonderCommentaar(bron).split('\n').length < bron.split('\n').length,
      'als `zonderCommentaar()` de regels al heel zou laten, was deze variant overbodig');
  });

  test('een `/*` BINNEN een tekenreeks opent geen commentaar', () => {
    const bron = ["const s = '/*';", 'laadGemeenten();'].join('\n');
    const u = vindplaatsen(bestandMet(bron));
    assert.equal(u.aantal_zonder_pad, 1, 'anders slikt een nep-commentaar de rest van het bestand op');
  });
});

/* ========================================================================== */
describe('3 · elk gemeld nummer komt uit het bestand zoals het NU op schijf ligt', () => {
  test('op elke gemelde regel staat de gemelde loader werkelijk', () => {
    assert.notEqual(METING.aanroepen_zonder_pad, null,
      `de vindplaatsmeting is NIET GEMETEN: ${METING.vindplaatsmeting}`);
    const regels = readFileSync(join(WORTEL, NAADBESTAND), 'utf8').split('\n');
    assert.ok(METING.vindplaatsen.length > 0 || METING.aanroepen_zonder_pad === 0,
      'een naad met aanroepen maar zonder vindplaatsen is proza');
    for (const v of METING.vindplaatsen) {
      assert.ok(LOADERS.includes(v.loader), `${v.loader} is geen van de twee loaders`);
      assert.ok(v.regel >= 1 && v.regel <= regels.length,
        `r${v.regel} valt buiten ${NAADBESTAND} (${regels.length} regels)`);
      assert.ok(regels[v.regel - 1].includes(v.loader),
        `r${v.regel} van ${NAADBESTAND} noemt ${v.loader} niet; dan is dit nummer verouderd. `
        + `Er staat: ${regels[v.regel - 1].trim()}`);
    }
  });

  test('de telling en de lijst lopen gelijk op', () => {
    assert.equal(METING.aanroepen_zonder_pad, METING.vindplaatsen.length,
      'een telling die niet de lengte van haar eigen lijst is, komt ergens anders vandaan');
  });
});

/* ========================================================================== */
describe('4 · de uitkomst van schakel 8 is DRIETALLIG en volgt de meting', () => {
  test('dicht geeft PASS, open geeft NAAD, niet gemeten geeft NIET_GEMETEN', () => {
    assert.equal(seoUitkomst({ doorgifte_aangekomen: true }), SCHAKEL.PASS);
    assert.equal(seoUitkomst({ doorgifte_aangekomen: false }), SCHAKEL.NAAD);
    assert.equal(seoUitkomst({ doorgifte_aangekomen: null }), SCHAKEL.NIET_GEMETEN);
  });

  test('zonder meting is het NIET_GEMETEN en nooit stil PASS', () => {
    assert.equal(seoUitkomst(undefined), SCHAKEL.NIET_GEMETEN);
    assert.equal(seoUitkomst(null), SCHAKEL.NIET_GEMETEN);
    assert.equal(seoUitkomst({}), SCHAKEL.NIET_GEMETEN);
  });

  test('de vaste naadtekst is weg en de meting staat in de plaats', () => {
    assert.equal(KETENPROEF.NAAD_SEO, undefined,
      'zolang die constante bestaat, kan een schakel haar weer gaan afdrukken');
    assert.equal(typeof KETENPROEF.seoUitkomst, 'function');
  });
});

/* ========================================================================== */
describe('5 · de doorgiftemeting heeft een positieve controle die BEIDE kanten op werkt', () => {
  test('het merk staat in geen van beide gecommitte registers', () => {
    const r = gemerkteRegisters({});
    assert.equal(r.bruikbaar, true, r.reden || '');
    assert.ok(readFileSync(r.gemeentenpad, 'utf8').includes(MERK));
    assert.ok(readFileSync(r.bewijspad, 'utf8').includes(MERK));
  });

  test('een bouwer die het register WEL aanneemt levert `aangekomen: true`', async () => {
    const bouwer = ({ registers } = {}) => {
      const g = LADERS.laadGemeenten(registers?.gemeentenpad);
      const lijst = Array.isArray(g) ? g : (g.gemeenten || []);
      return lijst.slice(0, 3).map((r) => ({ naam: r.naam }));
    };
    const u = await meetDoorgifte({ kandidaten: bouwer });
    assert.equal(u.aangekomen, true,
      'met een bouwer die zijn registers uit de opties haalt, hoort de doorgifte AAN te komen');
    assert.ok(u.positieve_controle > 0);
  });

  test('een bouwer die het register laat vallen levert `aangekomen: false`', async () => {
    const vast = LADERS.laadGemeenten().slice(0, 3).map((r) => ({ naam: r.naam }));
    const u = await meetDoorgifte({ kandidaten: () => vast });
    assert.equal(u.aangekomen, false);
    assert.ok(u.positieve_controle > 0,
      'zonder gemeentenamen in de lijst zou dit `null` moeten zijn en geen `false`');
    assert.equal(u.lijst_ongewijzigd, true);
  });

  test('een lijst ZONDER gemeentenaam levert `null` en niet `false`', async () => {
    /* DIT IS DE KERN VAN DE POSITIEVE CONTROLE. Zoeken of een merk NIET
       voorkomt, slaagt ook als de detector niets kan zien. */
    const u = await meetDoorgifte({ kandidaten: () => [{ zonder: 'namen' }] });
    assert.equal(u.aangekomen, null, 'een blinde detector hoort NIET GEMETEN te melden');
    assert.equal(u.positieve_controle, 0);
    assert.match(u.reden, /geen enkele gemeentenaam/);
  });

  test('loaders die een pad NEGEREN leveren `null`: dan meet dit de loaders en niet hun aanroepers', async () => {
    const blind = {
      laadGemeenten: () => LADERS.laadGemeenten(),
      laadBewijsregister: () => LADERS.laadBewijsregister(),
    };
    const u = await meetDoorgifte({ kandidaten: () => [], loaders: blind });
    assert.equal(u.aangekomen, null);
    assert.equal(u.loader_neemt_een_pad, false);
    assert.match(u.reden, /dragen het merk niet/);
  });
});

/* ========================================================================== */
describe('6 en 7 · de naad in DEZE boom, en zijn tekst', () => {
  test('de doorgifte is MEETBAAR: true of false, en niet NIET GEMETEN', () => {
    assert.notEqual(METING.doorgifte_aangekomen, null,
      `de naad is in deze boom niet te meten: ${METING.waarom_niet_gemeten}. Dat is wat deze module `
      + 'juist moest wegnemen.');
    assert.equal(typeof METING.doorgifte_aangekomen, 'boolean');
  });

  test('is de naad OPEN, dan draagt de uitslag een pad, een reden en een positieve controle', () => {
    if (METING.doorgifte_aangekomen !== false) {
      assert.equal(seoUitkomst(METING), SCHAKEL.PASS,
        'de naad is gemeten DICHT; dan hoort de schakel PASS te geven');
      return;
    }
    assert.equal(METING.bestand, NAADBESTAND);
    assert.ok(METING.positieve_controle_namen > 0,
      'zonder positieve controle is "niet aangekomen" niet te onderscheiden van "niets gezien"');
    assert.ok(METING.doorgiftemeting && METING.doorgiftemeting.length > 60,
      'een naad zonder reden is een mening');
    assert.equal(seoUitkomst(METING), SCHAKEL.NAAD);
  });

  test('de naadtekst draagt geen regelnummer dat niet uit de meting komt', () => {
    const tekst = naadtekst(METING);
    const gemeten = new Set((METING.vindplaatsen || []).map((v) => v.regel));
    const genoemd = [...tekst.matchAll(/\br(\d+)\b/g)].map((m) => Number(m[1]));
    for (const n of genoemd) {
      assert.ok(gemeten.has(n),
        `de tekst noemt r${n} en de meting kent dat nummer niet; dan staat er een vastgelegde `
        + 'vindplaats in de tekst');
    }
    if (METING.doorgifte_aangekomen === false) {
      assert.ok(genoemd.length > 0, 'bij een open naad hoort de tekst te zeggen WAAR hij zit');
      assert.ok(tekst.includes(NAADBESTAND), 'een naad zonder pad is een mening');
    }
  });

  test('zonder meegegeven meting zegt de tekst dat, en verzint niets', () => {
    assert.match(naadtekst(null), /niet gemeten/);
    assert.match(naadtekst({ doorgifte_aangekomen: true }), /DICHT/);
  });
});

/* ========================================================================== */
describe('8 · geen van de twee ketenproeven draagt de vindplaats nog zelf', () => {
  test('buiten commentaar noemen zij de loaders niet meer', () => {
    /* DE TEKENREEKSEN BLIJVEN HIER STAAN, en dat is met opzet: het defect WAS
       een tekenreeks. Alleen het commentaar gaat eruit, want daar mag de naad
       worden uitgelegd. */
    for (const f of ['scripts/sync/scheduler/ketenproef.mjs', 'scripts/sync/scheduler/echte-keten.mjs']) {
      const code = zonderCommentaar(readFileSync(join(WORTEL, f), 'utf8'));
      for (const loader of LOADERS) {
        assert.ok(!code.includes(loader),
          `${f} noemt ${loader} buiten commentaar. Daar stond de verouderde vindplaats; die hoort `
          + 'uit de meting te komen.');
      }
    }
  });
});
