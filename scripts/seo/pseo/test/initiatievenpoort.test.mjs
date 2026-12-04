/* ============================================================================
   TOETS — DE SEO-KANT LEEST HET INITIATIEVENREGISTER DOOR ZIJN POORTEN
   ----------------------------------------------------------------------------
     node --test scripts/seo/pseo/test/initiatievenpoort.test.mjs

   HET GAT. `scripts/seo/pseo/entiteiten.mjs` las
   `data/initiatieven/initiatieven.json` met een rauwe helper
   (`lees('data', 'initiatieven', 'initiatieven.json')`) in plaats van met
   `laadInitiatieven()` uit `scripts/rapport/initiatieven.mjs`. Die functie
   doet drie dingen die een JSON.parse niet doet:

     1 zij eist een `versie` — zonder registerversie is een uitkomst niet te
       verantwoorden;
     2 zij weigert een dubbele sleutel;
     3 zij laat elk initiatief langs `keurLijst()`, de acht poorten die onder
       meer een bron met URL, ophaaldatum en HTTP-status afdwingen.

   De RAPPORTAGEkant gebruikte die poorten wel, de PUBLICATIEkant niet — en de
   publicatiekant is juist de kant waar een ongekeurd gegeven naar buiten gaat.

   WAT DEZE BUNDEL METHODISCH DOET. Zij meet niet dat de uitkomst 'goed' is,
   maar dat de POORT WERKELIJK BIJT: drie registers die elk op een andere
   poort stuklopen, moeten een fout opleveren in plaats van een pagina. Dat
   is alleen te meten door de poortfunctie met zo'n register aan te roepen,
   want `entiteiten.initiatieven()` leest het pad van het echte register. De
   koppeling zelf wordt daarnaast op de CODE gemeten, met
   `zonderCommentaar()` zodat deze bundel haar eigen toelichting niet leest.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { laadInitiatieven, valideerRegister } from '../../../rapport/initiatieven.mjs';
import { initiatieven } from '../entiteiten.mjs';
import { zonderCommentaar } from '../../../qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..', '..', '..', '..');
const REGISTERPAD = join(WORTEL, 'data', 'initiatieven', 'initiatieven.json');

/** Het echte register, als vertrekpunt — geen verzonnen vorm. */
const ECHT = JSON.parse(readFileSync(REGISTERPAD, 'utf8'));

/** Schrijft een register naar een wegwerpmap en geeft het pad terug. */
function wegwerpregister(reg) {
  const map = mkdtempSync(join(tmpdir(), 'initiatievenpoort-'));
  const pad = join(map, 'initiatieven.json');
  writeFileSync(pad, JSON.stringify(reg));
  return { pad, op: () => rmSync(map, { recursive: true, force: true }) };
}

/* ========================================================================== */
describe('de SEO-projectie gebruikt de poortfunctie en niet een rauwe lezer', () => {
  test('entiteiten.mjs noemt laadInitiatieven() en leest het pad niet zelf', () => {
    /* VALKUIL 1: een poort die haar eigen beschrijving leest. De toelichting
       gaat eraf voordat er wordt gezocht. */
    const code = zonderCommentaar(readFileSync(join(HIER, '..', 'entiteiten.mjs'), 'utf8'));
    assert.ok(/laadInitiatieven/.test(code),
      'entiteiten.mjs noemt laadInitiatieven() niet; dan omzeilt de publicatiekant de acht poorten');
    assert.ok(!/lees\(\s*'data'\s*,\s*'initiatieven'/.test(code),
      "entiteiten.mjs leest data/initiatieven nog met de rauwe lees()-helper");
    /* EN DE ZOEKREGEL KAN FALEN: op de oude vorm treft hij wél. */
    assert.ok(/lees\(\s*'data'\s*,\s*'initiatieven'/.test("const bron = lees('data', 'initiatieven', 'initiatieven.json');"),
      'het patroon treft de oude vorm niet; dan meet de regel hierboven niets');
  });

  test('de projectie levert nog steeds entiteiten — de koppeling breekt niets', () => {
    const uit = initiatieven({ max: 3 });
    assert.ok(Array.isArray(uit) && uit.length >= 1,
      `${Array.isArray(uit) ? uit.length : 'geen'} initiatiefentiteiten; het echte register draagt er `
      + `${ECHT.initiatieven.length}`);
    for (const e of uit) {
      assert.equal(e.familie, 'initiatief');
      assert.ok(e.sleutel, 'een entiteit zonder sleutel');
      assert.ok(e.bronnen.length >= 1, `${e.sleutel} draagt geen bron`);
      assert.ok(e.bronnen[0].url, `${e.sleutel} draagt een bron zonder URL`);
      assert.ok(e.bronnen[0].licentie, `${e.sleutel} draagt een bron zonder licentie`);
    }
  });

  test('het echte register haalt de poorten — anders meet de toets hierboven niets', () => {
    const reg = laadInitiatieven();
    assert.equal(reg.versie, ECHT.versie);
    assert.equal(reg.initiatieven.length, ECHT.initiatieven.length);
  });
});

/* ========================================================================== */
describe('de poort bijt werkelijk, op drie verschillende gebreken', () => {
  test('een register ZONDER versie wordt geweigerd', () => {
    const zonder = { ...ECHT };
    delete zonder.versie;
    const { pad, op } = wegwerpregister(zonder);
    try {
      assert.throws(() => laadInitiatieven(pad), /versie/,
        'een register zonder versie komt erdoor; dan is een uitkomst niet te verantwoorden');
    } finally { op(); }
  });

  test('een register met een DUBBELE sleutel wordt geweigerd', () => {
    const dubbel = { ...ECHT, initiatieven: [...ECHT.initiatieven, ECHT.initiatieven[0]] };
    const { pad, op } = wegwerpregister(dubbel);
    try {
      assert.throws(() => laadInitiatieven(pad), /twee keer/,
        'een dubbele sleutel komt erdoor; dan telt hetzelfde initiatief twee keer mee');
    } finally { op(); }
  });

  test('een initiatief met een bron ZONDER URL haalt de poorten niet', () => {
    const kaal = structuredClone(ECHT);
    kaal.initiatieven[0].bron = { ...kaal.initiatieven[0].bron, url: null };
    const { pad, op } = wegwerpregister(kaal);
    try {
      assert.throws(() => laadInitiatieven(pad), /poorten niet/,
        'een bron zonder URL komt erdoor; dan staat er een gegeven op een publieke pagina '
        + 'waarvan de herkomst niet na te trekken is');
    } finally { op(); }
  });

  test('de rauwe lezer laat alle drie WEL door — dat is het verschil', () => {
    /* ZONDER DEZE REGEL MEET DE BUNDEL NIETS. Drie keer een fout op een
       poortfunctie bewijst nog niet dat de oude weg die fouten doorliet. */
    const zonderVersie = { ...ECHT };
    delete zonderVersie.versie;
    for (const reg of [
      zonderVersie,
      { ...ECHT, initiatieven: [...ECHT.initiatieven, ECHT.initiatieven[0]] },
    ]) {
      const { pad, op } = wegwerpregister(reg);
      try {
        const ruw = JSON.parse(readFileSync(pad, 'utf8'));
        assert.ok(Array.isArray(ruw.initiatieven),
          'de rauwe lezer leest dit register zonder bezwaar — en dat was de oude weg');
      } finally { op(); }
    }
  });

  test('valideerRegister() weigert ook een register dat NIET van schijf komt', () => {
    /* De poort hoort aan de INHOUD te hangen en niet aan het pad. */
    const zonder = { ...ECHT };
    delete zonder.versie;
    assert.throws(() => valideerRegister(zonder, 'uit een toets'), /versie/);
    assert.equal(valideerRegister(structuredClone(ECHT), 'uit een toets').versie, ECHT.versie);
  });
});
