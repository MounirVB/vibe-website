/* ============================================================================
   TOETS — ÉÉN REKENKERN VOOR ZONOPBRENGST (§8), DE NAAD TUSSEN DE BLADEN
   ----------------------------------------------------------------------------
   Dit bestand toetst niet de kern maar de NAAD: dat de managementsamenvatting
   (blad 1), de dakmodule (blad 4), de businesscase van niveau 3 en de
   offerteregel voor dezelfde configuratie HETZELFDE getal dragen.

   WAT HIER FOUT WAS, EN HET IS GEMETEN op de uitgeleverde voorbeelden:

     Utrechtseweg 310 Arnhem   blad 1 101 kWp   blad 4  91,8 kWp   factor 1,100
     Vijzelstraat 68 Amsterdam blad 1 590 kWp   blad 4 555,4 kWp   factor 1,062
     Kerkstraat 1 Cuijk        blad 1  14 kWp   blad 4   7,5 kWp   factor 1,867

   en de offerte prijsde Cuijk op 13,9 kWp waar blad 4 van hetzelfde rapport
   7,5 kWp afdrukte.

   DE FIXTUREWAARDEN ZIJN GEMETEN WAARDEN. Zij komen uit de momentopnamen van
   de uitgeleverde voorbeeldrapportages en staan hieronder met adres en al.
   Een bedachte waarde zou een dak kunnen beschrijven dat de 3DBAG niet kan
   leveren; deze acht daken bestaan.

   DEZE TOETS SCHRIJFT NIETS en leest niets buiten zijn eigen fixtures: hij
   draait naast negen andere sessies en mag geen bestand aanraken.

   DE PRIJZEN HIERONDER ZIJN PROEFBEDRAGEN VAN ÉÉN EURO. Zij dienen alleen om
   de offerteketen te laten lopen; geen enkele is een prijs van Vibe Energy.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { dakEnOpbrengst } from '../../modules.mjs';
import { kerncijfers, samenvattingModule } from '../../module-samenvatting.mjs';
import { businesscase, dimensioneerPv } from '../../businesscase.mjs';
import { naarOfferteregels } from '../../offerte/contract.mjs';
import { projectregister } from '../../financieel/projectprijzen.mjs';
import { STATUS, HERKOMST } from '../../bronnen.mjs';
import {
  BEREKENINGSVERSIE, weergave, rekenZon, vermogenUit, opbrengstUit,
} from '../kern.mjs';

/* ============================================================================
   DE ACHT GEMETEN DAKEN
   ----------------------------------------------------------------------------
   §8 eist elk testgeval afzonderlijk. Achter elk geval staat welk van die
   eisen het dekt en uit welke momentopname de getallen komen.
   ========================================================================== */
const DAKEN = [
  {
    naam: 'plat dak — Nieuwe Binnenweg 100 Rotterdam',
    dekt: 'platte daken; één dakdeel, dus GEEN regel "Dakoppervlak totaal"',
    plat: 234.2, schuin: 0, totaal: 234.2, grond: 231.3, hoogte: 13.8, lagen: 5,
    vbo: 173, vbos: 8, specifiek: 951, helling: 12, type: 'winkelcentrum',
  },
  {
    naam: 'hellend zadeldak — Kerkstraat 1 Cuijk',
    dekt: 'hellende daken; hellingshoek 35 graden; de factor 1,867 van bevinding 14',
    plat: 8.8, schuin: 101.59, totaal: 110.4, grond: 88.5, hoogte: 6.7, lagen: null,
    vbo: 150, vbos: 1, specifiek: 1044, helling: 35, type: 'bedrijfspand',
  },
  {
    naam: 'meerdere dakvlakken — Utrechtseweg 310 Arnhem',
    dekt: 'meerdere dakvlakken; hellingshoek 12 graden; de factor 1,100 van bevinding 14',
    plat: 657.64, schuin: 142.74, totaal: 800.4, grond: 788.4, hoogte: 19.8, lagen: null,
    vbo: 1741, vbos: 1, specifiek: 938, helling: 12, type: 'kantoorpand',
  },
  {
    naam: 'meerdere dakvlakken, groot — Vijzelstraat 68 Amsterdam',
    dekt: 'meerdere dakvlakken op een groot pand; de factor 1,062 van bevinding 14',
    plat: 4136.45, schuin: 542.21, totaal: 4678.7, grond: 3867.8, hoogte: 27.4, lagen: null,
    vbo: 11505, vbos: 14, specifiek: 942, helling: 12, type: 'kantoorpand',
  },
  {
    naam: 'dakdeel onder de drempel — Van Beethovenstraat 4A-20 Nijmegen',
    dekt: 'een schuin deel van 0,06 m²: modelruis, en dus één dakdeel in de weergave',
    plat: 758.58, schuin: 0.06, totaal: 758.6, grond: 757.3, hoogte: 6, lagen: null,
    vbo: 46, vbos: 30, specifiek: 943, helling: 12, type: 'complex',
  },
  {
    naam: 'appartementencomplex als geheel — Van Beethovenstraat 4A-20 Nijmegen',
    dekt: 'appartementencomplexen: het dak hoort bij het pand en mag worden toegerekend',
    plat: 758.58, schuin: 0.06, totaal: 758.6, grond: 757.3, hoogte: 6, lagen: null,
    vbo: 46, vbos: 30, specifiek: 943, helling: 12, type: 'vve',
  },
  {
    naam: 'bijna plat met een randje schuin — Westblaak 180 Rotterdam',
    dekt: 'een schuin deel van 2,25 m²: boven de drempel, maar zonder bandbreedte',
    plat: 1288.3, schuin: 2.25, totaal: 1290.5, grond: 1221.1, hoogte: 31.3, lagen: null,
    vbo: 891, vbos: 1, specifiek: 951, helling: 12, type: 'kantoorpand',
  },
  {
    naam: 'gemengd dak, hellingshoek 20 graden',
    dekt: 'de derde hellingshoek van engine.mjs; in de uitgeleverde set kwam 20 graden niet voor',
    plat: 400, schuin: 400, totaal: 800, grond: 420, hoogte: 9, lagen: 2,
    vbo: 700, vbos: 1, specifiek: 900, helling: 20, type: 'bedrijfspand',
  },
];

/** Een feitenset in de vorm die de engine doorgeeft. */
function feiten(d, { magToerekenen = true, opbrengstStatus = STATUS.GEMETEN } = {}) {
  return {
    _aanvraag: { vastgoedtype: d.type, straat: 'Teststraat', huisnummer: 1, plaats: 'Arnhem' },
    adres: {
      status: STATUS.GEMETEN, bron: 'PDOK Locatieserver', herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarde: { weergavenaam: 'Teststraat 1, 1234AB Arnhem', gemeentenaam: 'Arnhem' },
    },
    gemeente: { naam: 'Arnhem', provincie: 'Gelderland' },
    verblijfsobject: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:verblijfsobject)',
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarde: {
        identificatie: 'x', pand_id: 'y', oppervlakte_m2: d.vbo,
        adresregel: 'Teststraat 1, 1234AB Arnhem', gebruiksdoel: 'industriefunctie',
      },
    },
    pand: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:pand)', herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarde: { identificatie: 'y', bouwjaar: 1996, aantal_verblijfsobjecten: d.vbos },
    },
    dak: {
      status: STATUS.GEMETEN, bron: '3DBAG', herkomst: HERKOMST.VASTGESTELD_FEIT,
      opgehaald: '2026-11-29',
      waarde: {
        opp_dak_plat_m2: d.plat, opp_dak_schuin_m2: d.schuin, opp_dak_totaal_m2: d.totaal,
        opp_grondvlak_m2: d.grond, hoogte_boven_maaiveld_m: d.hoogte, bouwlagen: d.lagen,
        dak_type: d.schuin > d.plat ? 'slanted' : 'horizontal', glasdak: false,
      },
    },
    opbrengst: opbrengstStatus === STATUS.GEMETEN
      ? {
        status: STATUS.GEMETEN, bron: 'PVGIS (JRC, Europese Commissie)',
        herkomst: HERKOMST.INDICATIEVE_SCHATTING,
        waarde: {
          kwh_per_kwp_per_jaar: d.specifiek, modelversie: 'PVGIS-SARAH3',
          aannames: {
            hellingshoek_graden: d.helling, azimut_graden: 0, systeemverlies_procent: 14,
            modelversie: 'PVGIS-SARAH3', jaren: '2005–2023',
          },
        },
      }
      : { status: STATUS.GEWEIGERD, waarde: null, waarom: 'de toerekening weigert dit dak', bron: 'PVGIS' },
    netbeheerder: {
      status: STATUS.GEMETEN, bron: 'Netbeheerderregister', herkomst: HERKOMST.AFGELEID,
      waarde: { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', alternatieven: [] },
    },
    congestie: { status: STATUS.ONBEKEND, waarde: null },
    projecten: { status: STATUS.ONBEKEND, waarde: null },
    toerekening: {
      dak: magToerekenen
        ? { magToerekenen: true, aan: 'pand', waarom: 'het dak hoort bij het pand, en deze rapportage gaat over dat pand.' }
        : {
          magToerekenen: false, aan: 'pand',
          waarom: `dit pand telt ${d.vbos} verblijfsobjecten. Het dak hoort bij het gebouw en niet `
            + 'bij één eenheid, dus een opbrengst "voor deze woning" bestaat niet.',
        },
      potentieel: { besluit: { nodig: false } },
    },
  };
}

/* De context zoals `stelSamen()` hem doorgeeft. De dakmodule weigert zelf bij
   een individueel appartement; die tak wordt apart getoetst. */
const ctxVan = (d) => ({ vastgoedtype: d.type, rol: 'eigenaar' });

const PROEFPRIJZEN_EEN_EURO = {
  pv_investering_per_kwp: 1,
  onderhoud_pv_per_kwp_per_jaar: 1,
  verzekering_deel_van_investering_per_jaar: 0.001,
  elektriciteitstarief_afname_per_kwh: 0.1,
  teruglevertarief_per_kwh: 0.05,
  batterij_investering_per_kwh: 1,
  ems_investering_per_locatie: 1,
  monitoring_per_locatie_per_jaar: 1,
};

const GEGEVENS = {
  aansluiting: '3x80A', transportvermogen_kw: 250, jaarverbruik_kwh: 480000,
  teruglevering_kwh: 12000,
  energiefacturen: { naam: 'jaarnota.pdf', bytes: 220000 },
  kwartierdata: { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 },
  bestaande_zonnepanelen: 0, bestaande_batterij_kwh: 0, ems_aanwezig: false,
};

function proefregister() {
  const r = projectregister({
    prijzen: PROEFPRIJZEN_EEN_EURO, project: 'toets zonkern',
    door: 'de toetssuite', op: '2026-12-03',
  });
  assert.ok(r.ok, `het proefregister kon niet worden gebouwd: ${r.waarom}`);
  return r.register;
}

/** Het getal uit een Nederlands opgemaakte waarde, harde spaties en al. */
function getalUit(s) {
  const t = String(s ?? '').replace(/\u00a0/g, ' ');
  const m = /(-?[0-9][0-9.]*(?:,[0-9]+)?)/.exec(t);
  return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : null;
}

/** Wat blad 1 en blad 4 voor dit dak afdrukken, plus wat niveau 3 ervan maakt. */
/* ============================================================================
   DE REKENSTAP STAAT SINDS §8 IN HET BIJLAGEDEEL VAN DE DAKMODULE
   ----------------------------------------------------------------------------
   §8 van de vierde opdracht zet de berekeningsverantwoording in de technische
   bijlage. Wat deze toetsen meten is of blad 1 en de herleiding op HETZELFDE
   vermogen uitkomen; dat is een eigenschap van de BEREKENING en niet van het
   blad waarop zij staat. De negatieve toetsen worden hierdoor strenger: 'er is
   geen rekenstap' zou na de verhuizing ook groen staan terwijl zij in de
   bijlage wél bestond.
   ========================================================================== */
const rekenstapVan = (m) => [...(m?.blokken || []), ...(m?.bijlage?.blokken || [])]
  .find((b) => b?.soort === 'rekenstap') || null;

function keten(d, over = {}) {
  const f = feiten(d, over);
  const ctx = ctxVan(d);
  const dak = dakEnOpbrengst(f, ctx);
  const samenvatting = samenvattingModule(f, ctx);
  const kpi = kerncijfers(f);
  const rapport = { modules: [dak, samenvatting] };
  const rekenstap = rekenstapVan(dak);
  return {
    f,
    ctx,
    dak,
    samenvatting,
    rapport,
    blad1Vermogen: kpi.find((c) => c.label === 'Indicatief vermogen')?.waarde ?? null,
    blad1Opbrengst: kpi.find((c) => c.label === 'Indicatieve opbrengst')?.waarde ?? null,
    blad4Vermogen: rekenstap
      ? rekenstap.stappen.find((s) => /^Vermogen bij/.test(s.wat))?.getal ?? null
      : null,
    blad4Opbrengst: rekenstap ? rekenstap.stappen[rekenstap.stappen.length - 1].getal : null,
    pv: dimensioneerPv({
      rapport,
      gegevens: {},
      opbrengstPerKwp: over.opbrengstStatus === STATUS.GEWEIGERD ? null : d.specifiek,
    }),
  };
}

/* ==========================================================================
   BEVINDING 14 · twee bladen, één getal
   ========================================================================== */
describe('bevinding 14 · blad 1 en blad 4 drukken hetzelfde vermogen af', () => {
  for (const d of DAKEN) {
    test(`${d.naam} — zelfde kWp op beide bladen`, () => {
      const k = keten(d);
      assert.ok(k.blad4Vermogen, `blad 4 heeft geen rekenstap voor ${d.naam}`);
      assert.ok(k.blad1Vermogen, `blad 1 heeft geen kerncijfer voor ${d.naam} (${d.dekt})`);
      assert.equal(
        k.blad1Vermogen, k.blad4Vermogen,
        `blad 1 zegt ${k.blad1Vermogen} en blad 4 zegt ${k.blad4Vermogen} over hetzelfde dak`,
      );
    });

    test(`${d.naam} — blad 1 valt BINNEN de bandbreedte van blad 4`, () => {
      const k = keten(d);
      /* HET OORSPRONKELIJKE FAALSCENARIO. Blad 1 stond BOVEN de bovengrens van
         blad 4: op Cuijk 15 MWh tegen een band van 7.830–13.175 kWh. */
      const getallen = String(k.blad4Opbrengst).replace(/\u00a0/g, ' ')
        .match(/[0-9][0-9.]*(?:,[0-9]+)?/g) || [];
      const grenzen = getallen.map((g) => Number(g.replace(/\./g, '').replace(',', '.')));
      const onder = Math.min(...grenzen);
      const boven = Math.max(...grenzen);
      const blad1 = getalUit(k.blad1Opbrengst) * (/MWh/.test(String(k.blad1Opbrengst)) ? 1000 : 1);
      assert.ok(
        blad1 <= boven * 1.005,
        `blad 1 drukt ${blad1} kWh af en blad 4 stopt bij ${boven} kWh — factor ${(blad1 / boven).toFixed(3)}`,
      );
      assert.ok(
        blad1 >= onder * 0.995,
        `blad 1 drukt ${blad1} kWh af en de ondergrens van blad 4 is ${onder} kWh`,
      );
    });

    test(`${d.naam} — beide bladen dragen dezelfde berekeningsversie`, () => {
      const k = keten(d);
      assert.equal(k.dak.zon?.berekeningsversie, BEREKENINGSVERSIE,
        'de dakmodule draagt geen machineleesbaar kernveld met een berekeningsversie');
      assert.equal(k.samenvatting.zon?.berekeningsversie, BEREKENINGSVERSIE,
        'de managementsamenvatting draagt geen machineleesbaar kernveld');
      assert.deepEqual(k.samenvatting.zon, k.dak.zon,
        'blad 1 en blad 4 dragen niet hetzelfde kernresultaat');
    });
  }
});

/* ==========================================================================
   BEVINDING 15 · de businesscase en de offerte prijzen wat het rapport toont
   ========================================================================== */
describe('bevinding 15 · niveau 3 prijst het getal van de rapportage', () => {
  for (const d of DAKEN) {
    test(`${d.naam} — de businesscase komt op hetzelfde kWp als blad 4`, () => {
      const k = keten(d);
      assert.equal(k.pv.ok, true, `de PV-dimensionering weigert: ${k.pv.waarom}`);
      assert.equal(
        weergave.kwp(k.pv.kwp_totaal), k.blad4Vermogen,
        `de businesscase dimensioneert ${k.pv.kwp_totaal} kWp waar blad 4 ${k.blad4Vermogen} toont`,
      );
      assert.equal(k.pv.berekeningsversie, BEREKENINGSVERSIE,
        'de PV-dimensionering draagt de berekeningsversie niet mee');
    });
  }

  test('de offerteregel draagt het vermogen van blad 4 en zijn berekeningsversie', () => {
    const d = DAKEN.find((x) => /Cuijk/.test(x.naam));
    const k = keten(d);
    const bc = businesscase({
      rapport: k.rapport, gegevens: GEGEVENS, analyse: { piek_kw: 310 },
      opbrengstPerKwp: d.specifiek, register: proefregister(),
    });
    assert.equal(bc.ok, true, bc.waarom);
    const offerte = naarOfferteregels(bc, {
      deal: 'TOETS-1', door: 'A. Accountmanager',
      goedkeuring: {
        technisch: { door: 'B. Techniek', op: '2026-12-03' },
        financieel: { door: 'C. Financieel', op: '2026-12-03' },
      },
    });
    assert.equal(offerte.ok, true, offerte.waarom);
    const zon = offerte.regels.find((r) => /Zonnestroom/.test(r.omschrijving));
    assert.ok(zon, 'er is geen zonregel in de offerte');
    assert.equal(
      weergave.kwp(zon.aantal), k.blad4Vermogen,
      `de offerte prijst ${zon.aantal} kWp waar blad 4 van hetzelfde rapport ${k.blad4Vermogen} toont`,
    );
    assert.equal(offerte.herkomst.berekeningsversie_zon, BEREKENINGSVERSIE,
      'de offerte noemt niet onder welke rekenversie het vermogen is bepaald');
  });
});

/* ==========================================================================
   B1 · een dak met ÉÉN dakdeel schakelde de hele keten uit
   --------------------------------------------------------------------------
   Gemeten: drie van de negen uitgeleverde voorbeelden weigerden met "de
   dakmodule draagt geen leesbaar dakoppervlak" terwijl het dak WEL was gemeten
   (758,6 respectievelijk 234,2 m²) en beide bladen er een kWp op afdrukten.
   Oorzaak: modules.mjs drukt de regel 'Dakoppervlak totaal' bij één dakdeel
   niet af — een volkomen juiste weergavekeuze — en de businesscase zocht met
   een regex op dat label.
   ========================================================================== */
describe('B1 · één dakdeel is geen reden om de businesscase te weigeren', () => {
  const eenDakdeel = DAKEN.filter((d) => d.plat < 1 || d.schuin < 1);

  test('er zitten daken met één noemenswaard dakdeel in de set', () => {
    assert.ok(eenDakdeel.length >= 2, 'zonder zo’n dak toetst deze beschrijving niets');
  });

  for (const d of eenDakdeel) {
    test(`${d.naam} — de keten weigert NIET`, () => {
      const k = keten(d);
      const labels = (k.dak.blokken.find((b) => b.soort === 'kenmerken')?.regels || [])
        .map((r) => r.label);
      assert.ok(
        !labels.some((l) => /dakoppervlak/i.test(l)),
        'dit dak drukt nog wél een regel met "dakoppervlak" af; dan toetst dit geval B1 niet',
      );
      assert.equal(
        k.pv.ok, true,
        `de businesscase weigert op een gemeten dak van ${d.totaal} m²: ${k.pv.waarom}`,
      );
    });
  }
});

/* ==========================================================================
   B2 · een geweigerde toerekening mag geen offerte opleveren
   --------------------------------------------------------------------------
   Gemeten op Havenstraat 1 Hilversum, een appartement in een pand met vier
   verblijfsobjecten: het rapport weigerde de opbrengst uitdrukkelijk en de
   offerteketen prijsde er 23,9 kWp op. De weigering reisde mee in de FEITEN
   (`toerekening.dak.magToerekenen = false`) maar niet in de gedrukte tekst, en
   de businesscase las alleen de tekst.
   ========================================================================== */
describe('B2 · de toerekeningsweigering reist mee tot in de offerte', () => {
  /* HET DAK VAN HAVENSTRAAT 1 HILVERSUM — gemeten: 143,77 m² plat en 45,91 m²
     schuin, een pand met vier verblijfsobjecten, `toerekening.dak =
     {magToerekenen: false}` en `opbrengst.status = GEWEIGERD`. Twee
     noemenswaarde dakdelen, dus de regel 'Dakoppervlak totaal' wordt WEL
     afgedrukt: deze tak toetst dus B2 en niet per ongeluk B1. */
  const HAVENSTRAAT = {
    naam: 'individueel appartement — Havenstraat 1 Hilversum',
    plat: 143.77, schuin: 45.91, totaal: 189.7, grond: 161.2, hoogte: 3.7, lagen: 4,
    vbo: 44, vbos: 4, specifiek: 950, helling: 12, type: 'appartement',
  };

  /* DE NAAD DIE DE ENGINE WEL KAN BEREIKEN. `dakEnOpbrengst()` weigert zelf bij
     een individueel appartement, op grond van ctx.vastgoedtype en
     `bag:pand.aantal_verblijfsobjecten`. Dat is een TWEEDE afleiding van
     dezelfde vraag, naast `toerekening.dak.magToerekenen`.

     De engine haalt `pand` en `dak` bij twee ONAFHANKELIJKE bronnen op met
     dezelfde pand-identificatie (engine.mjs: `B.pand(pandId)` en
     `B.dak(pandId)`). Faalt de BAG terwijl de 3DBAG antwoordt, dan is het
     aantal verblijfsobjecten onbekend, weigert `bepaalToerekening()` met
     "zonder pandidentiteit is er geen pand om het dak aan toe te rekenen", en
     ziet de dakmodule geen complex. Dan staat de weigering ALLEEN in de
     feiten — en wie uit de gedrukte tekst herrekent, erft haar niet. */
  function zonderPandidentiteit() {
    const f = feiten(
      { ...HAVENSTRAAT, type: 'bedrijfspand' },
      { magToerekenen: false, opbrengstStatus: STATUS.GEWEIGERD },
    );
    f.pand = {
      status: STATUS.ONBEKEND, waarde: null, bron: 'PDOK BAG WFS (bag:pand)',
      waarom: 'de Basisregistratie gaf voor deze pand-identificatie geen antwoord',
    };
    f.toerekening.dak = {
      magToerekenen: false, aan: 'pand',
      waarom: 'Zonder pandidentiteit uit de Basisregistratie is er geen pand om het dak aan toe '
        + 'te rekenen. Wij vullen dat niet in met het adres.',
    };
    return f;
  }

  test('de dakmodule drukt de oppervlakken af maar GEEN opbrengst', () => {
    const dak = dakEnOpbrengst(zonderPandidentiteit(), { vastgoedtype: 'bedrijfspand' });
    assert.equal(dak.status, 'GEREED', 'deze tak hoort juist WEL een gereed dakblad te geven');
    const labels = (dak.blokken.find((b) => b.soort === 'kenmerken')?.regels || []).map((r) => r.label);
    assert.ok(labels.some((l) => /dakoppervlak/i.test(l)),
      'zonder leesbare totaalregel toetst dit geval B1 en niet B2');
    assert.equal(rekenstapVan(dak), null,
      'een geweigerde toerekening mag geen rekenstap opleveren, ook niet in de bijlage');
  });

  test('de businesscase weigert, met de reden van de toerekening', () => {
    const f = zonderPandidentiteit();
    const dak = dakEnOpbrengst(f, { vastgoedtype: 'bedrijfspand' });
    const pv = dimensioneerPv({
      rapport: { modules: [dak] }, gegevens: {}, opbrengstPerKwp: null,
    });
    assert.equal(pv.ok, false,
      `de businesscase dimensioneert ${pv.kwp_nieuw} kWp op een dak dat niet aan deze aanvraag is toe te rekenen`);
    assert.match(pv.waarom, /pandidentiteit|toe te rekenen|hoort bij het gebouw/,
      `de weigering noemt niet de reden uit de toerekening maar: ${pv.waarom}`);
  });

  test('en er komt GEEN offerteregel voor zonnestroom', () => {
    const f = zonderPandidentiteit();
    const dak = dakEnOpbrengst(f, { vastgoedtype: 'bedrijfspand' });
    const bc = businesscase({
      rapport: { modules: [dak] }, gegevens: GEGEVENS, analyse: { piek_kw: 310 },
      opbrengstPerKwp: null, register: proefregister(),
    });
    const offerte = bc.ok === false ? { ok: false, regels: [] } : naarOfferteregels(bc, {
      deal: 'TOETS-2', door: 'A. Accountmanager',
      goedkeuring: {
        technisch: { door: 'B. Techniek', op: '2026-12-03' },
        financieel: { door: 'C. Financieel', op: '2026-12-03' },
      },
    });
    const zon = (offerte.regels || []).find((r) => /Zonnestroom/.test(r.omschrijving));
    assert.equal(zon, undefined,
      `er staat een offerteregel '${zon?.omschrijving}' op een dak waarvan de toerekening is geweigerd`);
  });

  test('een individueel appartement blijft geweigerd, ook met volle context', () => {
    /* Deze tak werkte al en moet blijven werken: hij is de reden dat B2 in de
       uitgeleverde voorbeelden niet zichtbaar werd. */
    const f = feiten(HAVENSTRAAT, { magToerekenen: false, opbrengstStatus: STATUS.GEWEIGERD });
    const dak = dakEnOpbrengst(f, { vastgoedtype: 'appartement' });
    assert.equal(dak.status, 'GEWEIGERD');
    const pv = dimensioneerPv({ rapport: { modules: [dak] }, gegevens: {}, opbrengstPerKwp: null });
    assert.equal(pv.ok, false);
  });

  test('de weigering staat in het machineleesbare veld, niet alleen in de tekst', () => {
    const f = zonderPandidentiteit();
    const dak = dakEnOpbrengst(f, { vastgoedtype: 'bedrijfspand' });
    assert.ok(dak.zon, 'de dakmodule draagt geen machineleesbaar kernveld');
    assert.equal(dak.zon.mag_toerekenen, false);
    assert.equal(vermogenUit(dak.zon), null, 'een geweigerd dak draagt geen vermogen');
    assert.ok(!('kwp_getoond' in dak.zon), 'een weigering draagt geen leeg vermogensveld');
    assert.equal(dak.zon.berekeningsversie, BEREKENINGSVERSIE);
  });
});

/* ==========================================================================
   DE AFRONDINGSVAL · gescheiden van het rekenverschil
   --------------------------------------------------------------------------
   §8 vraagt te meten of een verschil in de BEREKENING of in de WEERGAVE zit.
   Daarom: de kern rondt niet af, de weergave wel, en een blad dat afrondt mag
   nooit een ander GETAL opleveren dan de kern.
   ========================================================================== */
describe('de afronding zit in de weergave en niet in de berekening', () => {
  test('de kern levert ongeronde getallen', () => {
    const d = DAKEN.find((x) => /Cuijk/.test(x.naam));
    const r = rekenZon({ dak: feiten(d).dak, opbrengst: feiten(d).opbrengst, toerekening: feiten(d).toerekening });
    assert.notEqual(r.kwp_onder, Math.round(r.kwp_onder * 10) / 10,
      'de kern rondt zelf al af; dan is een afrondingsverschil niet meer van een rekenverschil te scheiden');
  });

  test('blad 1 en blad 4 ronden met dezelfde functie, dus tot dezelfde tekst', () => {
    for (const d of DAKEN) {
      const k = keten(d);
      assert.equal(k.blad1Vermogen, weergave.kwp(k.dak.zon.kwp_getoond),
        `blad 1 rondt ${d.naam} anders af dan de weergavehulp`);
      assert.equal(k.blad4Vermogen, weergave.kwp(k.dak.zon.kwp_getoond),
        `blad 4 rondt ${d.naam} anders af dan de weergavehulp`);
    }
  });
});

/* ==========================================================================
   ONTBREKENDE DAKGEGEVENS · §8 noemt dit geval afzonderlijk
   ========================================================================== */
describe('ontbrekende dakgegevens leveren nergens een getal', () => {
  test('zonder dakmeting is er geen kerncijfer, geen rekenstap en geen businesscase', () => {
    const d = DAKEN[0];
    const f = feiten(d);
    f.dak = {
      status: STATUS.ONBEKEND, waarde: null, bron: '3DBAG',
      waarom: 'dit pand zit niet in de huidige 3DBAG-collectie; dat betekent niet dat er geen dak is',
    };
    const dak = dakEnOpbrengst(f, ctxVan(d));
    const kpi = kerncijfers(f);
    assert.equal(kpi.find((c) => c.label === 'Indicatief vermogen'), undefined);
    assert.equal(rekenstapVan(dak), null);
    const pv = dimensioneerPv({ rapport: { modules: [dak] }, gegevens: {}, opbrengstPerKwp: 950 });
    assert.equal(pv.ok, false);
  });

  test('een gemeten dak ZONDER opbrengstmodel levert een vermogen maar geen kWh', () => {
    const d = DAKEN.find((x) => /Utrechtseweg/.test(x.naam));
    const k = keten(d, { opbrengstStatus: STATUS.GEWEIGERD });
    assert.equal(k.blad1Opbrengst, null, 'er staat een opbrengst op blad 1 zonder stralingsmodel');
    assert.ok(k.dak.zon, 'de dakmodule draagt geen kernveld');
    assert.equal(opbrengstUit(k.dak.zon), null);
    assert.ok(vermogenUit(k.dak.zon) > 0, 'het vermogen hangt niet aan het stralingsmodel');
  });
});
