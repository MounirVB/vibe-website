/* ============================================================================
   TOETS — DE REKENKERN ZELF
   ----------------------------------------------------------------------------
   De naadtoets staat in `eenheid-van-rekenen.test.mjs` en bewijst dat de vier
   afnemers hetzelfde getal dragen. Dit bestand toetst de kern: de gevallen die
   §8 afzonderlijk eist, en de drie soorten afwezigheid die in deze repository
   eerder als waarde zijn gelezen.

   DRIE DINGEN DIE HIER MET OPZET STAAN:

   1. HET VERSCHIL TUSSEN 0, false, null, undefined EN EEN WEIGERING. Een
      `magToerekenen` die ontbreekt is NIET hetzelfde als een die `false` is,
      en een dakoppervlak van 0 is niet hetzelfde als een onbekend dak. Alle
      vijf worden apart getoetst.

   2. DE AFRONDING. De kern rondt niet af; de weergave wel. Die scheiding is de
      enige manier om een rekenverschil van een weergaveverschil te kunnen
      onderscheiden, en §8 vraagt uitdrukkelijk te zeggen welke van de twee een
      verschil veroorzaakt.

   3. GEEN TWEEDE EXEMPLAAR VAN DE AANNAMES. De laatste beschrijving legt dat
      als regel op de CODE van de vier afnemers, met het commentaar eruit —
      anders leest de regel haar eigen toelichting mee.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  rekenZon, rekenZonOpTotaal, weergave, AANNAMES, GRENZEN, vermogenUit, opbrengstUit,
  BEREKENINGSVERSIE, ZONSTATUS, INVOERVORM, TRAP, LEESBAARHEID,
} from '../kern.mjs';
import { zonderCommentaar } from '../../../qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const RAPPORT = join(HIER, '..', '..');

const dakVan = (plat, schuin, totaal = null) => ({
  status: 'GEMETEN',
  waarde: {
    opp_dak_plat_m2: plat, opp_dak_schuin_m2: schuin,
    opp_dak_totaal_m2: totaal ?? (plat ?? 0) + (schuin ?? 0),
  },
});
const opbrengstVan = (n) => ({ status: 'GEMETEN', waarde: { kwh_per_kwp_per_jaar: n } });
const MAG = { dak: { magToerekenen: true, waarom: 'het dak hoort bij het pand' } };

describe('de gevallen die §8 afzonderlijk eist', () => {
  test('een plat dak: geen tweede schild, dus geen bandbreedte', () => {
    /* Nieuwe Binnenweg 100 Rotterdam: 234,2 m² plat, 0 schuin, 951 kWh/kWp. */
    const r = rekenZon({ dak: dakVan(234.2, 0), opbrengst: opbrengstVan(951), toerekening: MAG });
    assert.equal(r.status, ZONSTATUS.GEREED);
    assert.equal(r.bandbreedte, false);
    assert.equal(r.kwp_onder, r.kwp_boven);
    assert.equal(r.kwp_onder, 234.2 * 0.6 * 0.21);
  });

  test('een hellend zadeldak: één schild voor de ondergrens', () => {
    /* Kerkstraat 1 Cuijk: 8,8 plat, 101,59 schuin, 1.044 kWh/kWp. */
    const r = rekenZon({ dak: dakVan(8.8, 101.59), opbrengst: opbrengstVan(1044), toerekening: MAG });
    assert.equal(r.bandbreedte, true);
    assert.equal(r.bruikbaar_onder_m2, (8.8 * 0.6) + (101.59 * 0.6) / 2);
    assert.ok(r.kwp_boven > r.kwp_onder, 'de bovengrens telt het tweede schild mee');
    /* De bovengrens van de OPBRENGST waardeert het tweede schild op 80 %. */
    const verwacht = (r.kwp_onder + (r.kwp_boven - r.kwp_onder) * 0.8) * 1044;
    assert.equal(r.kwh_boven, verwacht);
  });

  test('meerdere dakvlakken: plat en schuin naast elkaar', () => {
    /* Utrechtseweg 310 Arnhem: 657,64 plat, 142,74 schuin, 938 kWh/kWp. */
    const r = rekenZon({ dak: dakVan(657.64, 142.74, 800.4), opbrengst: opbrengstVan(938), toerekening: MAG });
    assert.equal(r.plat_m2, 657.64);
    assert.equal(r.schuin_m2, 142.74);
    assert.equal(r.totaal_m2, 657.64 + 142.74);
    assert.equal(r.invoervorm, INVOERVORM.PLAT_EN_SCHUIN);
  });

  test('een dakdeel onder de vierkante meter telt NIET mee', () => {
    /* Van Beethovenstraat 4A-20 Nijmegen: 758,58 plat en 0,06 schuin. */
    const r = rekenZon({ dak: dakVan(758.58, 0.06), opbrengst: opbrengstVan(943), toerekening: MAG });
    assert.equal(r.schuin_m2, 0, 'modelruis van 0,06 m² hoort geen dakdeel te worden');
    assert.equal(r.totaal_m2, 758.58);
    assert.equal(r.bandbreedte, false);
  });

  test('verschillende opbrengsten per kWp geven verschillende uitkomsten, en niets anders', () => {
    /* VERSCHILLENDE ORIËNTATIES EN HELLINGSHOEKEN komen bij deze kern binnen
       als één ingang: `kwh_per_kwp_per_jaar`. De hoek wordt buiten de kern
       gekozen (engine.mjs) en de 3DBAG levert geen oriëntatie per dakvlak;
       daarom is de kern lineair in dat getal en kan zij geen eigen hoek
       veronderstellen. Gemeten hoeken in de uitgeleverde set: 12 en 35. */
    const a = rekenZon({ dak: dakVan(400, 400), opbrengst: opbrengstVan(900), toerekening: MAG });
    const b = rekenZon({ dak: dakVan(400, 400), opbrengst: opbrengstVan(1044), toerekening: MAG });
    assert.equal(a.kwp_onder, b.kwp_onder, 'de hellingshoek verandert het VERMOGEN niet');
    assert.equal(b.kwh_onder / a.kwh_onder, 1044 / 900);
  });

  test('ontbrekende dakgegevens leveren GEEN getal en wel een reden', () => {
    const r = rekenZon({
      dak: { status: 'ONBEKEND', waarde: null, waarom: 'dit pand zit niet in de huidige 3DBAG-collectie' },
      opbrengst: opbrengstVan(950), toerekening: MAG,
    });
    assert.equal(r.status, ZONSTATUS.GEEN_DAK);
    assert.equal(vermogenUit(r), null);
    assert.equal(opbrengstUit(r), null);
    assert.ok(!('kwp_onder' in r), 'een weigering draagt geen leeg vermogensveld');
    assert.match(r.waarom, /3DBAG-collectie/);
    assert.equal(r.berekeningsversie, BEREKENINGSVERSIE, 'ook een weigering draagt de versie');
  });

  test('een individueel appartement krijgt geen getal, met de reden uit de toerekening', () => {
    const r = rekenZon({
      dak: dakVan(143.77, 45.91, 189.7), opbrengst: { status: 'GEWEIGERD', waarde: null },
      toerekening: {
        dak: {
          magToerekenen: false,
          waarom: 'dit pand telt 4 verblijfsobjecten. Het dak hoort bij het gebouw en niet bij één eenheid.',
        },
      },
    });
    assert.equal(r.status, ZONSTATUS.GEEN_TOEREKENING);
    assert.equal(r.mag_toerekenen, false);
    assert.equal(vermogenUit(r), null);
    assert.match(r.waarom, /4 verblijfsobjecten/);
  });

  test('een complex als geheel krijgt het dak WEL toegerekend', () => {
    const r = rekenZon({ dak: dakVan(758.58, 0.06), opbrengst: opbrengstVan(943), toerekening: MAG });
    assert.equal(r.status, ZONSTATUS.GEREED);
    assert.equal(r.mag_toerekenen, true);
  });

  test('een portefeuille of gebied heeft geen dak en dus geen uitkomst', () => {
    /* GEMETEN: de momentopnamen van de portefeuille- en gebiedsvoorbeelden
       dragen geen `feiten.dak`, en hun toerekening weigert met "een gebied
       heeft geen eigen dak". De kern mag daar niets van maken. */
    const r = rekenZon({
      dak: undefined, opbrengst: null,
      toerekening: {
        dak: {
          magToerekenen: false, aan: 'gebied',
          waarom: 'een gebied heeft geen eigen dak: elk dak hoort bij het pand waarop het ligt.',
        },
      },
    });
    assert.equal(r.status, ZONSTATUS.GEEN_TOEREKENING);
    assert.equal(vermogenUit(r), null);
    assert.match(r.waarom, /geen eigen dak/);
  });
});

describe('afwezigheid is geen waarde', () => {
  test('een dakoppervlak van 0 is geen onbekend dak, en levert geen vermogen', () => {
    const r = rekenZon({ dak: dakVan(0, 0), opbrengst: opbrengstVan(950), toerekening: MAG });
    assert.equal(r.status, ZONSTATUS.GEEN_DAK);
    assert.equal(vermogenUit(r), null);
    assert.match(r.waarom, /nul of ontbreekt/);
  });

  test('magToerekenen undefined is GEEN toestemming', () => {
    const r = rekenZon({ dak: dakVan(600, 0), opbrengst: opbrengstVan(950), toerekening: { dak: {} } });
    assert.equal(r.status, ZONSTATUS.GEEN_TOEREKENING,
      'een ontbrekend veld hoort niet als toestemming te lezen');
  });

  test('magToerekenen null is GEEN toestemming', () => {
    const r = rekenZon({
      dak: dakVan(600, 0), opbrengst: opbrengstVan(950),
      toerekening: { dak: { magToerekenen: null } },
    });
    assert.equal(r.status, ZONSTATUS.GEEN_TOEREKENING);
  });

  test('magToerekenen 0 is GEEN toestemming, en ook niet 1 of "true"', () => {
    for (const waarde of [0, 1, 'true', 'ja', {}]) {
      const r = rekenZon({
        dak: dakVan(600, 0), opbrengst: opbrengstVan(950),
        toerekening: { dak: { magToerekenen: waarde } },
      });
      assert.equal(r.status, ZONSTATUS.GEEN_TOEREKENING,
        `magToerekenen = ${JSON.stringify(waarde)} werd als toestemming gelezen`);
    }
  });

  test('GEEN toerekening meegegeven is een andere zaak dan een geweigerde', () => {
    /* Een afnemer die de toerekening niet KENT — de rekenkern op een los
       oppervlak — mag niet door een ontbrekend veld worden geblokkeerd, maar
       zijn uitkomst draagt dan `mag_toerekenen: null` en niet `true`. */
    const r = rekenZon({ dak: dakVan(600, 0), opbrengst: opbrengstVan(950), toerekening: null });
    assert.equal(r.status, ZONSTATUS.GEREED);
    assert.equal(r.mag_toerekenen, null, 'onbekend hoort niet als toegestaan te lezen');
  });

  test('een opbrengst die ontbreekt levert wel een vermogen en geen kWh', () => {
    const r = rekenZon({ dak: dakVan(600, 0), opbrengst: null, toerekening: MAG });
    assert.equal(r.status, ZONSTATUS.GEEN_OPBRENGST);
    assert.ok(vermogenUit(r) > 0, 'zonder stralingsmodel is er wel een vermogen');
    assert.equal(opbrengstUit(r), null);
    assert.equal(r.kwh_per_kwp_per_jaar, null);
  });

  test('een GEWEIGERDE opbrengst is geen ontbrekende opbrengst, en draagt zijn reden', () => {
    const r = rekenZon({
      dak: dakVan(600, 0), toerekening: MAG,
      opbrengst: { status: 'GEWEIGERD', waarde: null, waarom: 'niet opgevraagd: het dak hoort bij het gebouw' },
    });
    assert.equal(r.status, ZONSTATUS.GEEN_OPBRENGST);
    assert.match(r.waarom, /niet opgevraagd/);
  });
});

describe('de plausibiliteitsgrenzen staan in de kern', () => {
  test('een dak van 9 biljoen m² is een storing en geen bijzonder dak', () => {
    const r = rekenZon({ dak: dakVan(9e12, 0), opbrengst: opbrengstVan(950), toerekening: MAG });
    assert.equal(r.status, ZONSTATUS.ONHOUDBAAR);
    assert.equal(opbrengstUit(r), null);
  });

  test('een negatieve opbrengst per kWp levert geen negatieve jaaropbrengst', () => {
    const r = rekenZon({ dak: dakVan(600, 0), opbrengst: opbrengstVan(-400), toerekening: MAG });
    assert.equal(r.status, ZONSTATUS.ONHOUDBAAR);
    assert.equal(opbrengstUit(r), null);
    assert.ok(r.buiten_grens, 'een storing hoort zijn afwijkende ingang te noemen');
  });

  test(`${GRENZEN.kwh_per_kwp_max + 1100} kWh per kWp bestaat in Nederland niet`, () => {
    const r = rekenZon({ dak: dakVan(600, 0), opbrengst: opbrengstVan(2500), toerekening: MAG });
    assert.equal(r.status, ZONSTATUS.ONHOUDBAAR);
  });

  test('een gewoon dak komt er gewoon door', () => {
    const r = rekenZon({ dak: dakVan(600, 0), opbrengst: opbrengstVan(950), toerekening: MAG });
    assert.equal(r.status, ZONSTATUS.GEREED);
  });
});

describe('de kern rondt niet af; de weergave wel', () => {
  test('de kern geeft het ongeronde getal', () => {
    const r = rekenZon({ dak: dakVan(8.8, 101.59), opbrengst: opbrengstVan(1044), toerekening: MAG });
    assert.equal(r.kwp_onder, ((8.8 * 0.6) + (101.59 * 0.6) / 2) * 0.21);
    assert.notEqual(r.kwp_onder, 7.5, 'de kern hoort niet op de weergave vooruit te lopen');
  });

  test('de weergave rondt op één decimaal, in het Nederlands', () => {
    assert.equal(weergave.kwp(7.50897), '7,5 kWp');
    assert.equal(weergave.kwp(555.3787), '555,4 kWp');
    assert.equal(weergave.m2(110.39), '110,4 m²');
    /* DE HARDE SPATIES STAAN ALS ESCAPE, en dat is gemeten: met gewone spaties
       in deze verwachting faalde de toets op twee tekenreeksen die in de
       uitvoer letterlijk identiek waren. */
    assert.equal(weergave.kwh(7839.365), '7.839\u00a0kWh per\u00a0jaar');
  });

  test('de MWh-weergave houdt één decimaal onder de 100 MWh', () => {
    /* Zonder die decimaal werd 7.839 kWh tot "8 MWh" en las dat als een ander
       getal dan de 7.839 kWh op blad 4. */
    assert.equal(weergave.mwh(7839), '7,8 MWh/jaar');
    assert.equal(weergave.mwh(86160), '86,2 MWh/jaar');
    assert.equal(weergave.mwh(523187), '523 MWh/jaar');
  });

  test('de weergave van een ontbrekend getal is null en niet "0"', () => {
    for (const leeg of [null, undefined, NaN, Infinity]) {
      assert.equal(weergave.kwp(leeg), null, `${leeg} werd opgemaakt in plaats van geweigerd`);
      assert.equal(weergave.kwh(leeg), null);
      assert.equal(weergave.mwh(leeg), null);
    }
  });
});

describe('de drie potentiëlen blijven drie getallen', () => {
  const r = rekenZon({ dak: dakVan(657.64, 142.74, 800.4), opbrengst: opbrengstVan(938), toerekening: MAG });

  test('theoretisch is het HELE dakvlak, zonder benutting', () => {
    assert.equal(r.potentieel.theoretisch.waarde, 657.64 + 142.74);
    assert.equal(r.potentieel.theoretisch.trap, TRAP.THEORETISCH_DAKOPPERVLAK);
    assert.equal(r.potentieel.theoretisch.leesbaarheid, LEESBAARHEID.BOVENGRENS);
  });

  test('indicatief is het geometrisch bruikbare deel, en is een ander getal', () => {
    assert.equal(r.potentieel.indicatief.trap, TRAP.GEOMETRISCH_BRUIKBAAR);
    assert.equal(r.potentieel.indicatief.waarde, r.kwp_onder);
    assert.notEqual(r.potentieel.indicatief.waarde, r.potentieel.theoretisch.waarde);
    assert.match(r.potentieel.indicatief.let_op, /AANNAME|aanname/);
  });

  test('technisch realiseerbaar is LEEG, met de reden erbij', () => {
    assert.equal(r.potentieel.technisch.trap, TRAP.TECHNISCH_TE_ONDERZOEKEN);
    assert.equal(r.potentieel.technisch.waarde, null);
    assert.equal(r.potentieel.technisch.leesbaarheid, LEESBAARHEID.GEEN);
    assert.match(r.potentieel.technisch.waarom, /opname op locatie/);
  });

  test('de drie sporten komen uit de BESTAANDE ladder en niet uit een tweede', async () => {
    const ladder = await import('../../gebiedsprofielen/zonpotentieel.mjs');
    assert.equal(TRAP, ladder.TRAP, 'TRAP is hier opnieuw gedefinieerd in plaats van hergebruikt');
    assert.equal(LEESBAARHEID, ladder.LEESBAARHEID);
  });
});

describe('een oppervlak zonder splitsing', () => {
  test('wordt als één opstelling gerekend, en zegt dat de splitsing onbekend was', () => {
    const r = rekenZonOpTotaal({ totaal_m2: 800, kwh_per_kwp_per_jaar: 950 });
    assert.equal(r.invoervorm, INVOERVORM.ALLEEN_TOTAAL);
    assert.equal(r.kwp_onder, r.kwp_boven);
    assert.equal(r.kwp_onder, 800 * 0.6 * 0.21);
    assert.equal(r.bandbreedte, false);
    assert.equal(r.berekeningsversie, BEREKENINGSVERSIE);
  });

  test('en hij roept dezelfde kern aan: dezelfde aannames, dezelfde grenzen', () => {
    const a = rekenZonOpTotaal({ totaal_m2: 600, kwh_per_kwp_per_jaar: 950 });
    const b = rekenZon({ dak: { status: 'GEMETEN', waarde: { opp_dak_totaal_m2: 600 } }, opbrengst: opbrengstVan(950) });
    assert.equal(a.kwp_onder, b.kwp_onder);
    assert.equal(a.kwh_onder, b.kwh_onder);
  });
});

describe('de uitkomst is bevroren en draagt haar versie', () => {
  test('een afnemer kan de uitkomst niet stil wijzigen', () => {
    const r = rekenZon({ dak: dakVan(600, 0), opbrengst: opbrengstVan(950), toerekening: MAG });
    assert.throws(() => { r.kwp_onder = 999; }, TypeError);
    assert.throws(() => { AANNAMES.kwpPerM2.waarde = 0.3; }, TypeError);
  });

  test('elke vorm van de uitkomst draagt de berekeningsversie', () => {
    const vormen = [
      rekenZon({ dak: dakVan(600, 0), opbrengst: opbrengstVan(950), toerekening: MAG }),
      rekenZon({ dak: dakVan(600, 0), opbrengst: null, toerekening: MAG }),
      rekenZon({ dak: dakVan(0, 0), opbrengst: opbrengstVan(950), toerekening: MAG }),
      rekenZon({ dak: dakVan(9e12, 0), opbrengst: opbrengstVan(950), toerekening: MAG }),
      rekenZon({ dak: dakVan(600, 0), opbrengst: opbrengstVan(950), toerekening: { dak: { magToerekenen: false, waarom: 'x' } } }),
    ];
    assert.equal(new Set(vormen.map((v) => v.status)).size, 5, 'de vijf vormen zijn niet alle vijf geraakt');
    for (const v of vormen) assert.equal(v.berekeningsversie, BEREKENINGSVERSIE);
  });
});

/* ==========================================================================
   GEEN TWEEDE EXEMPLAAR VAN DE AANNAMES
   --------------------------------------------------------------------------
   Deze regel ligt op de CODE van de vier afnemers, met het commentaar eruit.
   Zonder die stap leest de regel de toelichtingen mee waarin de oude waarden
   met naam worden besproken, en dan slaat zij aan op haar eigen geschiedenis.
   ========================================================================== */
describe('de aannames staan op één plek', () => {
  const AFNEMERS = [
    'module-samenvatting.mjs',
    'modules.mjs',
    'businesscase.mjs',
    join('offerte', 'contract.mjs'),
  ];

  /* DE MODULEDICHTHEID IS ONDERSCHEIDEND GENOEG om als los getal te verbieden;
     zij komt in deze keten nergens anders voor. DE BEZETTINGSFACTOR EN DE
     OOST-WESTFACTOR NIET: 0,6 en 0,8 zijn gewone getallen die ook een
     locatiequotiënt of een verhouding plat/schuin kunnen begrenzen — in
     modules.mjs staat op de regel van het locatiequotiënt letterlijk een 0,8.
     Een regel die daarop aanslaat, meet niet wat zij zegt te meten. Voor die
     twee geldt dus de TOEWIJZING als verbod, en niet het getal. */
  const DICHTHEID = String(AANNAMES.kwpPerM2.waarde);
  const TOEWIJZING = /(BENUTTING|KWP_PER_M2|OOST_WEST_FACTOR|bruikbaarDeel|kwpPerM2|oostWestFactor)\s*[:=]\s*-?[0-9.]/;

  for (const bestand of AFNEMERS) {
    test(`${bestand} draagt geen eigen bezettings- of dichtheidsfactor`, () => {
      const code = zonderCommentaar(readFileSync(join(RAPPORT, bestand), 'utf8'));
      assert.ok(
        !code.includes(DICHTHEID),
        `${bestand} draagt het getal ${DICHTHEID} in zijn code; dat hoort uit de kern te komen`,
      );
      assert.ok(
        !TOEWIJZING.test(code),
        `${bestand} kent nog zelf een waarde toe aan een factor van de zonberekening`,
      );
    });
  }

  test('en de regel slaat aan op een teruggezette kopie', () => {
    /* EEN REGEL DIE NOOIT TREFT, MEET NIETS. Dit is de code zoals zij vóór
       deze reparatie in module-samenvatting.mjs stond. */
    const terug = 'export const AANNAMES = { bruikbaarDeel: 0.60, kwpPerM2: 0.21 };';
    assert.ok(zonderCommentaar(terug).includes(DICHTHEID));
    assert.ok(TOEWIJZING.test(zonderCommentaar(terug)));
  });

  test('en de kern is de plek waar zij staan', () => {
    assert.equal(AANNAMES.bruikbaarDeel.waarde, 0.60);
    assert.equal(AANNAMES.kwpPerM2.waarde, 0.21);
    assert.equal(AANNAMES.oostWestFactor.waarde, 0.80);
    for (const sleutel of Object.keys(AANNAMES)) {
      assert.ok(AANNAMES[sleutel].waarom, `aanname '${sleutel}' noemt geen grond`);
    }
  });
});
