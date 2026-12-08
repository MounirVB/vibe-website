/* ============================================================================
   VIJF OPPERVLAKKEN DIE NIET DOOR ELKAAR MOGEN LOPEN — §4
   ----------------------------------------------------------------------------
   §4 van docs/strategisch-dossier/20-opdracht-blokkades-oplossen.md vraagt
   onderscheid tussen vijf grootheden en zegt er in één adem bij:
   *"Extrapoleer ontbrekende gegevens niet stilzwijgend."*

   Die tweede eis is wat deze suite vooral meet. Drie van de vijf grootheden
   komen uit de 3DBAG, en die laag is per terrein ONVOLLEDIG — zij bevat alleen
   panden met een geslaagde 3D-reconstructie. Een laag die een terrein zonder
   meting als 0 m² teruggeeft, levert een landelijke som die er volledig
   uitziet en een onderschatting is. Dat onderscheid tussen NUL en ONBEKEND is
   hier het onderwerp.

   DE SUITE WERKT OP EEN WEGWERPBOOM met drie terreinen die elk iets anders
   missen, en niet op de echte laag: die wordt op dit moment door een
   achtergrondproces gevuld, dus elk getal eruit zou morgen anders zijn.
   ========================================================================== */
import { strict as assert } from 'node:assert';
import { after, describe, test } from 'node:test';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { oppervlakken, landelijk, HARDHEID } from '../lib/dakoppervlakken.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const bomen = [];
after(async () => { for (const b of bomen) await rm(b, { recursive: true, force: true }); });

/**
 * Drie terreinen:
 *   1001  volledig gemeten, 3DBAG kent alle 10 panden
 *   1002  half gemeten: 3DBAG kent 5 van de 10 panden
 *   1003  GEEN 3DBAG-rij — dit is het terrein waarop deze suite draait
 */
async function maakBoom({ metScripts = true } = {}) {
  const boom = await realpath(await mkdtemp(join(tmpdir(), 'vibe-dakopp-')));
  bomen.push(boom);
  const schrijf = async (rel, waarde) => {
    const vol = join(boom, rel);
    await mkdir(dirname(vol), { recursive: true });
    await writeFile(vol, `${JSON.stringify(waarde, null, 2)}\n`, 'utf8');
  };

  await schrijf('data/bedrijventerreinen/terreingrenzen.json', {
    per_gemeente: {
      '0001': [
        { rin: '1001', jaar: 2024, oppervlakte_m2: 100000, oppervlakte_ha: 10 },
        { rin: '1002', jaar: 2024, oppervlakte_m2: 200000, oppervlakte_ha: 20 },
        { rin: '1003', jaar: 2024, oppervlakte_m2: 300000, oppervlakte_ha: 30 },
      ],
    },
  });
  await schrijf('data/bedrijventerreinen/panden.json', {
    per_gemeente: {
      '0001': [
        { rin: '1001', gemeentecode: '0001', naam: 'Volledig', panden: 10, grondvlak_m2: 20000, dakvlak_m2_plat: 20000 },
        { rin: '1002', gemeentecode: '0001', naam: 'Half', panden: 10, grondvlak_m2: 40000, dakvlak_m2_plat: 40000 },
        { rin: '1003', gemeentecode: '0001', naam: 'Ongemeten', panden: 10, grondvlak_m2: 60000, dakvlak_m2_plat: 60000 },
      ],
    },
  });
  await schrijf('data/bedrijventerreinen/dakvlakken.json', {
    per_gemeente: {
      '0001': [
        {
          rin: '1001', gemeentecode: '0001', naam: 'Volledig', jaar: 2024,
          panden: 10, bag_panden: 10,
          opp_grond_m2: 19000, dak_plat_m2: 15000, dak_schuin_m2: 5000, dak_totaal_m2: 20000,
          pv_ondergrens_m2: 15000,
        },
        {
          rin: '1002', gemeentecode: '0001', naam: 'Half', jaar: 2024,
          panden: 5, bag_panden: 10,
          opp_grond_m2: 19000, dak_plat_m2: 15000, dak_schuin_m2: 5000, dak_totaal_m2: 20000,
          pv_ondergrens_m2: 15000,
        },
      ],
    },
  });

  if (metScripts) {
    /* `m2PerKwp()` leest M2_PER_KWP uit scripts/rapport/module-gebied.mjs. In
       een boom zonder dat bestand hoort de laag naar haar TERUGVAL te gaan en
       dat te ZEGGEN; dat is het laatste geval hieronder. */
    await mkdir(join(boom, 'scripts', 'rapport'), { recursive: true });
    await writeFile(join(boom, 'scripts', 'rapport', 'module-gebied.mjs'),
      'export const M2_PER_KWP = 5;\n', 'utf8');
  }
  return boom;
}

describe('1 — de drie lagen worden alle drie gelezen, en de rijen zijn de UNIE', () => {
  test('een terrein zonder 3DBAG-rij staat er wel in', async () => {
    const uit = await oppervlakken({ wortel: await maakBoom() });
    assert.equal(uit.rijen.size, 3, 'alle drie de terreinen horen in de lijst te staan');
    assert.ok(uit.rijen.has('1003'), 'het terrein zonder 3DBAG-meting mag niet wegvallen');
    assert.equal(uit.lagen.dakvlakken.terreinen, 2);
    assert.equal(uit.lagen.panden.terreinen, 3);
  });
});

describe('2 — ONTBREEKT is geen nul, en dat is de hele eis van §4', () => {
  test('het ongemeten terrein draagt null met een reden, niet 0', async () => {
    const uit = await oppervlakken({ wortel: await maakBoom() });
    const r = uit.rijen.get('1003');
    for (const veld of ['horizontale_dakprojectie', 'werkelijke_dakoppervlakte', 'bruikbaar_pv_oppervlak']) {
      assert.equal(r[veld].m2, null, `${veld} hoort null te zijn en niet 0`);
      assert.equal(r[veld].hardheid, HARDHEID.ONTBREEKT);
      assert.match(r[veld].waarom ?? '', /geen 3DBAG-meting/, `${veld} hoort te zeggen waarom`);
    }
    assert.equal(r.indicatief_opwekpotentieel.kwp, null);
    /* DE BAG-VOETAFDRUK IS ER WEL, want die komt uit een andere laag. Juist
       dat verschil is wat §4 wil zien. */
    assert.equal(r.bag_pandoppervlakte.m2, 60000);
    assert.equal(r.bag_pandoppervlakte.hardheid, HARDHEID.VASTGESTELD);
  });
});

describe('3 — de vijf grootheden dragen elk hun eigen hardheid', () => {
  test('drie vastgesteld, twee indicatief, en de aanname reist mee', async () => {
    const uit = await oppervlakken({ wortel: await maakBoom() });
    const r = uit.rijen.get('1001');
    assert.equal(r.bag_pandoppervlakte.hardheid, HARDHEID.VASTGESTELD);
    assert.equal(r.horizontale_dakprojectie.hardheid, HARDHEID.VASTGESTELD);
    assert.equal(r.werkelijke_dakoppervlakte.hardheid, HARDHEID.VASTGESTELD);
    assert.equal(r.bruikbaar_pv_oppervlak.hardheid, HARDHEID.INDICATIEF);
    assert.equal(r.indicatief_opwekpotentieel.hardheid, HARDHEID.INDICATIEF);

    assert.match(r.bruikbaar_pv_oppervlak.waarom ?? '', /ONDERGRENS/,
      'het PV-oppervlak hoort te zeggen dat het een ondergrens is');
    assert.match(r.indicatief_opwekpotentieel.waarom ?? '', /AANNAME/,
      'het opwekpotentieel hoort de aanname te noemen');
    assert.match(r.indicatief_opwekpotentieel.bron ?? '', /5 m² per kWp/,
      'de omrekening hoort in de bron te staan');
  });

  test('de werkelijke dakoppervlakte is nooit KLEINER dan de horizontale projectie', async () => {
    /* GEEN SMAAK MAAR MEETKUNDE: een schuin vlak heeft meer oppervlak dan zijn
       projectie. Is deze toets rood, dan zijn de twee velden verwisseld — en
       dat is precies de verwisseling die §4 wil uitsluiten. */
    const uit = await oppervlakken({ wortel: await maakBoom() });
    for (const r of uit.rijen.values()) {
      if (r.werkelijke_dakoppervlakte.m2 == null || r.horizontale_dakprojectie.m2 == null) continue;
      assert.ok(
        r.werkelijke_dakoppervlakte.m2 >= r.horizontale_dakprojectie.m2,
        `${r.rin}: werkelijk ${r.werkelijke_dakoppervlakte.m2} < projectie ${r.horizontale_dakprojectie.m2}`
      );
    }
  });
});

describe('4 — de dekking is een factor en geen bijlage', () => {
  test('het halve terrein draagt dekking 0,5 en het volledige 1', async () => {
    const uit = await oppervlakken({ wortel: await maakBoom() });
    assert.equal(uit.rijen.get('1001').dekking.aandeel, 1);
    assert.equal(uit.rijen.get('1002').dekking.aandeel, 0.5);
    assert.equal(uit.rijen.get('1003').dekking.aandeel, null);
    assert.match(uit.rijen.get('1003').dekking.waarom, /niet te bepalen/);
  });
});

describe('5 — de landelijke som scheidt gemeten van ongemeten', () => {
  test('elke grootheid noemt over hoeveel terreinen zij gaat', async () => {
    const l = landelijk(await oppervlakken({ wortel: await maakBoom() }));
    assert.equal(l.terreinen, 3);

    /* De BAG-voetafdruk gaat over alle drie; de drie 3DBAG-grootheden over twee. */
    assert.equal(l.som.bag_pandoppervlakte.terreinen_gemeten, 3);
    assert.equal(l.som.bag_pandoppervlakte.terreinen_zonder_meting, 0);
    assert.equal(l.som.werkelijke_dakoppervlakte.terreinen_gemeten, 2);
    assert.equal(l.som.werkelijke_dakoppervlakte.terreinen_zonder_meting, 1);

    /* HET GETAL DAT ZONDER DEZE LAAG ZOU VERDWIJNEN. 40.000 m² dakvlak over
       TWEE van de drie terreinen is iets anders dan 40.000 m² landelijk, en
       zonder `terreinen_zonder_meting` is dat verschil niet te zien. */
    assert.equal(l.som.werkelijke_dakoppervlakte.m2, 40000);
    assert.equal(l.som.werkelijke_dakoppervlakte.hardheid, HARDHEID.VASTGESTELD);
    assert.equal(l.som.bruikbaar_pv_oppervlak.hardheid, HARDHEID.INDICATIEF);

    /* 30.000 m² PV ÷ 5 m² per kWp = 6.000 kWp, over twee terreinen. */
    assert.equal(l.som.indicatief_opwekpotentieel.kwp, 6000);
    assert.equal(l.som.indicatief_opwekpotentieel.hardheid, HARDHEID.INDICATIEF);
    assert.equal(l.som.indicatief_opwekpotentieel.aanname.waarde, 5);

    /* De gewogen dekking: 15 van de 20 panden. */
    assert.equal(l.dekking.panden_3dbag, 15);
    assert.equal(l.dekking.panden_bag, 20);
    assert.equal(l.dekking.gewogen, 0.75);
    assert.equal(l.dekking.terreinen_met_dekking, 2);
    assert.match(l.dekking.waarom, /ONDERSCHATTING/);
  });
});

describe('6 — zonder module-gebied.mjs valt de aanname terug EN zegt dat', () => {
  test('de terugval staat in de herkomst, niet stil in het getal', async () => {
    const uit = await oppervlakken({ wortel: await maakBoom({ metScripts: false }) });
    assert.equal(uit.aanname.waarde, 5);
    assert.match(uit.aanname.herkomst, /terugval/,
      'een terugval die zich niet als terugval meldt, is een stille aanname');
  });
});

describe('7 — de echte laag leest zonder te vallen, en haar aanname komt uit de motor', () => {
  test('op de echte boom komt M2_PER_KWP uit module-gebied.mjs', async () => {
    /* GEEN GETAL UIT DE ECHTE LAAG IN DEZE TOETS. Een achtergrondproces vult
       data/bedrijventerreinen/dakvlakken.json terrein voor terrein; elke
       telling zou hier morgen anders zijn. Wat WEL vast hoort te staan, is dat
       de laag de echte boom kan lezen en haar aanname uit de rapportagemotor
       haalt en niet uit haar eigen terugval. */
    const uit = await oppervlakken({ wortel: REPO });
    assert.equal(uit.lagen.panden.ok, true, uit.lagen.panden.waarom ?? '');
    assert.equal(uit.lagen.grenzen.ok, true, uit.lagen.grenzen.waarom ?? '');
    assert.match(uit.aanname.herkomst, /module-gebied\.mjs/);
    assert.ok(uit.rijen.size > 3000, `verwacht meer dan 3.000 terreinen, geteld: ${uit.rijen.size}`);
  });
});
