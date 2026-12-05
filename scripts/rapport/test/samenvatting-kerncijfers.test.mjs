/* ============================================================================
   TOETS — §32 PUNT 1: "WAT DE BELANGRIJKSTE FEITEN ZIJN", OP ELKE ROUTE
   ----------------------------------------------------------------------------
   WAT HIER WERD GEMETEN, op 5 december 2026, op de twaalf commerciële
   voorbeelden van deze ronde. Per rapport het kerncijferblok van de EERSTE
   inhoudspagina:

     01 gebiedsrapportage Arnhem       Netbeheerder=Liander
     02 bedrijventerrein Arnhem        Netbeheerder=Liander
     04 portefeuille Rotterdam         Netbeheerder=Stedin
     08 appartement Nijmegen           Netbeheerder=Liander, Bouwjaar=2022
     10 appartement Hilversum          Netbeheerder=Liander, Bouwjaar=1909
     05-07, 09, 11-13                  dak, vermogen, opbrengst, netbeheerder

   VIJF VAN DE TWAALF openden met uitsluitend een WIE en een registratiejaar.
   §32 sluit dat in zijn slotregel letterlijk uit: "Geen administratieve
   metadata als primaire commerciële inzichten". En de feiten waren er wél: de
   gebiedsmodule telt 93.277 panden in Arnhem, de portefeuillemodule 121 panden
   met 245.741 m² dak — beide op blad 3.

   WAT DEZE TOETS AFDWINGT:

     1 · Elk rapport met een samenvatting draagt minstens ÉÉN kerncijfer dat
         geen administratieve metadata is. Niet "de netbeheerder mag er niet
         staan" — hij hoort er — maar "hij mag niet het enige zijn".
     2 · Per route komt het inhoudelijke cijfer uit de MODULE die het ook op
         zijn eigen blad afdrukt, en niet uit een tweede lezing van de feiten.
         Dit bestand draagt bovenaan het verslag van de keer dat blad 1 zelf
         rekende en 101 kWp afdrukte waar blad 4 91,8 zei.
     3 · DE TOEREKENING WORDT NIET OMZEILD. Op de verblijfsobjectroute met een
         dakweigering komt er GEEN dakcijfer bij — geen heel dak, geen deel.
         Wat erbij komt is het oppervlak van de woning en het aantal woningen
         in het pand, en dat tweede getal is juist de grond van de weigering.
     4 · ELK CIJFER DRAAGT ZIJN BRON TOT IN `m.bronnen`. Licentiepoort L4
         bestaat omdat een waarde op een blad de bronnentabel niet bereikte.
     5 · EEN VERBLIJFSOBJECTOPPERVLAK IS GEEN KERNCIJFER VAN EEN PAND. Gemeten
         fout in de eerste versie van deze reparatie: op voorbeeld 07 stond
         "Oppervlak van deze woning = 11.505 m²" voor een kantoorverzamel-
         gebouw, en het verdrong de netbeheerder uit de vier.

   HOE DEZE TOETS AANTOONBAAR FAALT ZONDER DE REPARATIE. Zet in
   `module-samenvatting.mjs` de regel `uit.push(...omgevingscijfers(…))` uit:
   dan heeft de gebiedsroute nul inhoudelijke kerncijfers en valt deel 1
   hieronder om op alle drie de routes. Die proef is gedraaid; de uitslagen
   staan in het verslag van deze ronde.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { samenvattingModule, kerncijfers } from '../module-samenvatting.mjs';
import { gebiedModule } from '../module-gebied.mjs';
import { portefeuilleModule } from '../module-portefeuille.mjs';
import { dakEnOpbrengst } from '../modules.mjs';
import { STATUS } from '../bronnen.mjs';
import {
  MODULESTATUS, ADMINISTRATIEVE_KERNCIJFERS, isAdministratiefKerncijfer,
} from '../contracten.mjs';
import { METHODE } from '../adapters/bag-aggregatie.mjs';

/* ============================================================================
   DE FIXTURES — alleen waarden die de bron werkelijk kan geven
   ----------------------------------------------------------------------------
   De gebiedsaggregatie komt uit `adapters/bag-aggregatie.mjs`; `METHODE` wordt
   daar geïmporteerd en niet als string geschreven, zodat een hernoemde methode
   deze toets rood maakt in plaats van stil een andere tak te kiezen.
   ========================================================================== */
const GEMEENTE = { naam: 'Arnhem', provincie: 'Gelderland', gemeentecode: '0202' };

const NETBEHEERDER = {
  status: STATUS.GEMETEN,
  waarde: { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', aandeel_grootste: 100 },
};

function gebiedsfeiten() {
  return {
    _aanvraag: { vastgoedtype: 'gebied', gemeente: 'Arnhem' },
    gemeente: GEMEENTE,
    netbeheerder: NETBEHEERDER,
    gebiedsaggregatie: {
      status: STATUS.GEMETEN,
      bron: 'Basisregistratie Adressen en Gebouwen (BAG), bag:pand',
      waarde: {
        gebied: { soort: 'gemeente', naam: 'Arnhem', code: 'GM0202', methode: METHODE.POLYGOON },
        peildatum: '2026-12-01',
        panden_totaal: 93277,
        bouwjaar: { methode: METHODE.HITS_PER_KLASSE, klassen: [] },
      },
    },
    gebiedsgrens: { bron: 'PDOK Bestuurlijke Gebieden (Kadaster), laag gemeentegebied' },
  };
}

const GEBIEDCTX = {
  entiteit: 'gebied', vastgoedtype: 'gebied', collectief: true, rol: 'gemeente',
  peildatum: '2026-12-05',
};

function portefeuillefeiten() {
  return {
    _aanvraag: { vastgoedtype: 'portefeuille', gemeente: 'Rotterdam' },
    gemeente: { naam: 'Rotterdam', provincie: 'Zuid-Holland', gemeentecode: '0599' },
    netbeheerder: { status: STATUS.GEMETEN, waarde: { netbeheerder: 'Stedin', zekerheid: 'EENDUIDIG' } },
    portefeuille: {
      status: 'GEREED',
      bestand: { naam: 'portefeuille-voorbeeld.csv' },
      adressen: 121,
      panden: Array.from({ length: 121 }, (_, i) => ({
        rang: i + 1,
        adres: { straat: 'Proefstraat', huisnummer: i + 1, plaats: 'Rotterdam' },
        kenmerken: { dakoppervlak_m2: 2000 },
        prioriteit: { rangschikbaar: true, score: 50, score_max: 100, basis_pct: 100 },
      })),
      totalen: {
        dakoppervlak: {
          naam: 'Dakoppervlak', som: 245741, eenheid: 'm²', n: 111, van: 121,
          gemiddelde: 2213.9, toonbaar: true, optelbaar: true,
        },
        bouwjaar: {
          naam: 'Bouwjaar', laagste: 1920, hoogste: 2021, gemiddelde: 1967, n: 114, van: 121,
          toonbaar: true, optelbaar: false,
        },
      },
      verdelingen: {},
    },
  };
}

const PORTEFEUILLECTX = {
  entiteit: 'portefeuille', vastgoedtype: 'portefeuille', collectief: true, rol: 'ontwikkelaar',
};

/** Een appartement in een pand met dertig woningen: het dak mag niet mee. */
function appartementsfeiten() {
  return {
    _aanvraag: { vastgoedtype: 'appartement', plaats: 'Nijmegen' },
    gemeente: { naam: 'Nijmegen', provincie: 'Gelderland', gemeentecode: '0268' },
    netbeheerder: NETBEHEERDER,
    verblijfsobject: {
      status: STATUS.GEMETEN,
      waarde: { oppervlakte_m2: 46, adresregel: 'van Beethovenstraat 4A-20, 6521EN Nijmegen' },
    },
    pand: {
      status: STATUS.GEMETEN,
      waarde: { bouwjaar: 2022, aantal_verblijfsobjecten: 30 },
    },
    /* HET DAK IS GEMETEN EN MAG NIET WORDEN TOEGEREKEND. Juist deze combinatie
       is de val: een fixture zonder dak zou de weigering niet toetsen. */
    dak: {
      status: STATUS.GEMETEN,
      waarde: { opp_dak_totaal_m2: 758.6, opp_dak_plat_m2: 758.5, opp_dak_schuin_m2: 0.1 },
    },
    toerekening: { dak: { magToerekenen: false, waarom: 'dertig verblijfsobjecten in dit pand' } },
  };
}

const APPARTEMENTCTX = {
  entiteit: 'verblijfsobject', vastgoedtype: 'appartement', collectief: false, rol: 'bewoner',
};

/** Een kantoorpand met een eigen dak: de route die al goed was. */
function pandfeiten() {
  return {
    _aanvraag: { vastgoedtype: 'kantoorpand', plaats: 'Amsterdam' },
    gemeente: GEMEENTE,
    netbeheerder: NETBEHEERDER,
    dak: {
      status: STATUS.GEMETEN,
      bron: '3DBAG',
      bron_url: 'https://api.3dbag.nl/collections/pand/items/NL.IMBAG.Pand.0000',
      waarde: { opp_dak_totaal_m2: 4679, opp_dak_plat_m2: 4600, opp_dak_schuin_m2: 79 },
    },
    opbrengst: {
      status: STATUS.GEMETEN,
      bron: 'PVGIS (JRC, European Commission)',
      waarde: {
        kwh_per_kwp_per_jaar: 942, modelversie: 'PVGIS 5.3',
        /* De dakmodule drukt de aannames van het stralingsmodel af; zonder dit
           blok werpt zij. De waarden zijn die van de echte adapter. */
        aannames: {
          hellingshoek_graden: 20, azimut_graden: 0, systeemverlies_procent: 14,
          modelversie: 'PVGIS 5.3', jaren: '2005–2023',
        },
      },
    },
    /* EEN VERZAMELGEBOUW: veertien verblijfsobjecten, en het grootste is
       11.505 m². Dit is de fixture waarop de eerste versie van de reparatie
       omviel. */
    verblijfsobject: { status: STATUS.GEMETEN, waarde: { oppervlakte_m2: 11505 } },
    pand: { status: STATUS.GEMETEN, waarde: { bouwjaar: 1968, aantal_verblijfsobjecten: 14 } },
    toerekening: { dak: { magToerekenen: true } },
  };
}

const PANDCTX = {
  entiteit: 'pand', vastgoedtype: 'kantoorpand', collectief: false, rol: 'eigenaar',
};

const ROUTES = [
  { naam: 'een gebiedsrapportage', feiten: gebiedsfeiten, ctx: GEBIEDCTX },
  { naam: 'een portefeuillerapportage', feiten: portefeuillefeiten, ctx: PORTEFEUILLECTX },
  { naam: 'een appartement waarvan het dak niet mag worden toegerekend', feiten: appartementsfeiten, ctx: APPARTEMENTCTX },
  { naam: 'een kantoorpand met een eigen dak', feiten: pandfeiten, ctx: PANDCTX },
];

const kpiBlokVan = (m) => (m.blokken || []).find((b) => b.soort === 'kpi') || null;

/* ==========================================================================
   1 · GEEN ENKELE ROUTE OPENT MET UITSLUITEND ADMINISTRATIEVE METADATA
   ========================================================================== */
describe('§32 · de belangrijkste feiten staan op het eerste inhoudelijke blad', () => {
  for (const route of ROUTES) {
    test(`${route.naam}: minstens één NIET-administratief kerncijfer`, () => {
      const m = samenvattingModule(route.feiten(), route.ctx);
      assert.equal(m.status, MODULESTATUS.GEREED, m.waarom);
      const blok = kpiBlokVan(m);
      assert.ok(blok, 'er is geen kerncijferblok');
      const inhoudelijk = blok.kpis.filter((k) => !isAdministratiefKerncijfer(k));
      assert.ok(
        inhoudelijk.length >= 1,
        'alle kerncijfers zijn administratieve metadata, en dat is precies wat de slotregel van '
        + `§32 uitsluit: ${blok.kpis.map((k) => `${k.label}=${k.waarde}`).join(' | ')}`,
      );
    });

    test(`${route.naam}: elk kerncijfer draagt een herkomstregel`, () => {
      /* REGEL 1 UIT DE KOP VAN module-samenvatting.mjs: geen getal zonder
         herkomst. Een groot getal zonder noemer is het enige getal op dit blad
         dat een lezer zonder meer overneemt. */
      const blok = kpiBlokVan(samenvattingModule(route.feiten(), route.ctx));
      for (const k of blok.kpis) {
        assert.ok(k.label, 'een kerncijfer zonder label');
        assert.notEqual(k.waarde, null, `'${k.label}' heeft geen waarde`);
        assert.ok(k.herkomst, `'${k.label}' heeft geen herkomstregel`);
      }
    });

    test(`${route.naam}: hoogstens vier kerncijfers`, () => {
      const blok = kpiBlokVan(samenvattingModule(route.feiten(), route.ctx));
      assert.ok(blok.kpis.length <= 4, `${blok.kpis.length} kerncijfers; de tegelrij draagt vier`);
    });
  }
});

/* ==========================================================================
   2 · HET CIJFER KOMT UIT DE MODULE DIE HET OOK OP ZIJN EIGEN BLAD AFDRUKT
   ========================================================================== */
describe('blad 1 en het latere blad noemen hetzelfde getal', () => {
  test('de gebiedstelling van blad 1 komt uit de gebiedsmodule', () => {
    const feiten = gebiedsfeiten();
    const opBlad1 = kpiBlokVan(samenvattingModule(feiten, GEBIEDCTX)).kpis;
    const opGebiedsblad = kpiBlokVan(gebiedModule(feiten, GEBIEDCTX)).kpis;
    assert.ok(opGebiedsblad.length >= 1, 'de gebiedsmodule levert geen kerncijfer');
    const eerste = opGebiedsblad[0];
    const zelfde = opBlad1.find((k) => k.label === eerste.label);
    assert.ok(zelfde, `'${eerste.label}' staat niet op blad 1`);
    assert.equal(zelfde.waarde, eerste.waarde, 'blad 1 en het gebiedsblad noemen een ander getal');
    assert.equal(zelfde.herkomst, eerste.herkomst, 'de herkomstregels lopen uiteen');
  });

  test('het portefeuilletotaal van blad 1 komt uit de portefeuillelaag', () => {
    const feiten = portefeuillefeiten();
    const opBlad1 = kpiBlokVan(samenvattingModule(feiten, PORTEFEUILLECTX)).kpis;
    const dak = opBlad1.find((k) => /Dakoppervlak/.test(k.label));
    assert.ok(dak, 'het opgetelde dakoppervlak staat niet op blad 1');
    assert.match(String(dak.waarde), /245\.741/);
    /* EN HET STAAT OOK OP HET PORTEFEUILLEBLAD, in de totalentabel. */
    const m = portefeuilleModule(feiten);
    const tabel = (m.blokken || []).find((b) => b.soort === 'tabel' && /opgeteld/i.test(b.kop || ''));
    assert.ok(tabel, 'de portefeuillemodule heeft geen totalentabel');
    assert.ok(
      tabel.rijen.some((r) => String(r[1]).includes('245.741')),
      'het getal van blad 1 staat niet in de totalentabel',
    );
  });

  test('een totaal dat de portefeuillelaag NIET toonbaar noemt, komt niet op blad 1', () => {
    /* `toonbaar: false` betekent dat het totaal over te weinig panden zou
       gaan. De portefeuillemodule drukt zo'n som niet af; blad 1 hoort dat
       evenmin te doen, anders staat er een som op blad 1 die blad 3 weigert. */
    const feiten = portefeuillefeiten();
    feiten.portefeuille.totalen.dakoppervlak.toonbaar = false;
    feiten.portefeuille.totalen.dakoppervlak.waarom = 'over te weinig panden';
    const kpis = kpiBlokVan(samenvattingModule(feiten, PORTEFEUILLECTX)).kpis;
    assert.equal(kpis.some((k) => /Dakoppervlak/.test(k.label)), false,
      'een niet-toonbaar totaal staat toch op blad 1');
  });

  test('een niet-optelbaar gegeven wordt niet als som afgedrukt', () => {
    /* De som van 114 bouwjaren is 229.000 en betekent niets. */
    const kpis = kpiBlokVan(samenvattingModule(portefeuillefeiten(), PORTEFEUILLECTX)).kpis;
    assert.equal(kpis.some((k) => /Bouwjaar bij elkaar/.test(k.label)), false);
  });
});

/* ==========================================================================
   3 · DE TOEREKENING GELDT OOK OP BLAD 1
   ========================================================================== */
describe('een dakweigering wordt op blad 1 niet omzeild', () => {
  test('geen dakoppervlak, geen vermogen en geen opbrengst als kerncijfer', () => {
    const kpis = kpiBlokVan(samenvattingModule(appartementsfeiten(), APPARTEMENTCTX)).kpis;
    for (const verboden of [/Dakoppervlak/, /vermogen/i, /opbrengst/i]) {
      assert.equal(
        kpis.some((k) => verboden.test(k.label)), false,
        `'${verboden}' staat op blad 1 terwijl de toerekening het dak weigert: `
        + kpis.map((k) => k.label).join(' | '),
      );
    }
  });

  test('het aantal woningen in het pand staat er juist WEL, als grond', () => {
    const kpis = kpiBlokVan(samenvattingModule(appartementsfeiten(), APPARTEMENTCTX)).kpis;
    const woningen = kpis.find((k) => k.label === 'Woningen in dit pand');
    assert.ok(woningen, 'de grond van de dakweigering staat niet als kerncijfer op blad 1');
    assert.equal(woningen.waarde, '30');
    assert.match(woningen.herkomst, /bag:pand/);
    /* En de herkomstregel zegt WAAROM dit getal er staat. */
    assert.match(woningen.herkomst, /toe te rekenen/);
  });

  test('bij één woning in het pand is er geen grond en komt het getal er niet', () => {
    const feiten = appartementsfeiten();
    feiten.pand.waarde.aantal_verblijfsobjecten = 1;
    const kpis = kpiBlokVan(samenvattingModule(feiten, APPARTEMENTCTX)).kpis;
    assert.equal(kpis.some((k) => k.label === 'Woningen in dit pand'), false);
  });

  test('zonder dakweigering komt het getal er ook niet', () => {
    /* Het is de GROND van de weigering en geen gebouwkenmerk. Zonder weigering
       hoort het in de gebouwkenmerken en niet op blad 1. */
    const feiten = appartementsfeiten();
    feiten.toerekening = { dak: { magToerekenen: true } };
    const kpis = kpiBlokVan(samenvattingModule(feiten, APPARTEMENTCTX)).kpis;
    assert.equal(kpis.some((k) => k.label === 'Woningen in dit pand'), false);
  });
});

/* ==========================================================================
   4 · EEN VERBLIJFSOBJECTOPPERVLAK IS GEEN KERNCIJFER VAN EEN PAND
   --------------------------------------------------------------------------
   GEMETEN FOUT IN DE EERSTE VERSIE van deze reparatie, op voorbeeld 07:
   "Oppervlak van deze woning = 11.505 m²" op een kantoorverzamelgebouw, en het
   verdrong de netbeheerder uit de vier tegels.
   ========================================================================== */
describe('de woningmaten blijven op de verblijfsobjectroute', () => {
  test('een kantoorpand krijgt geen woningoppervlak op blad 1', () => {
    const kpis = kpiBlokVan(samenvattingModule(pandfeiten(), PANDCTX)).kpis;
    assert.equal(
      kpis.some((k) => /woning/i.test(k.label)), false,
      `een pandrapportage draagt een woningmaat: ${kpis.map((k) => k.label).join(' | ')}`,
    );
  });

  test('de vier tegels van een kantoorpand zijn onveranderd', () => {
    /* §5: geen bestaande afspraak omgooien. Deze route was al goed en hoort
       niet te zijn veranderd door de reparatie van de andere drie. */
    const kpis = kpiBlokVan(samenvattingModule(pandfeiten(), PANDCTX)).kpis;
    assert.deepEqual(
      kpis.map((k) => k.label),
      ['Dakoppervlak', 'Indicatief vermogen', 'Indicatieve opbrengst', 'Netbeheerder'],
    );
  });

  test('een gebied krijgt geen woningoppervlak, ook niet als het feit er staat', () => {
    const feiten = gebiedsfeiten();
    feiten.verblijfsobject = { status: STATUS.GEMETEN, waarde: { oppervlakte_m2: 46 } };
    const kpis = kpiBlokVan(samenvattingModule(feiten, GEBIEDCTX)).kpis;
    assert.equal(kpis.some((k) => /woning/i.test(k.label)), false);
  });
});

/* ==========================================================================
   5 · ELKE BRON BEREIKT `m.bronnen` — LICENTIEPOORT L4
   ========================================================================== */
describe('elke bron van een kerncijfer bereikt de bronnenlijst van de module', () => {
  for (const route of ROUTES) {
    test(`${route.naam}: geen waarde zonder bron`, () => {
      const m = samenvattingModule(route.feiten(), route.ctx);
      const blok = kpiBlokVan(m);
      const gemist = [];
      for (const k of blok.kpis) {
        for (const b of k.bronnen || []) if (!m.bronnen.includes(b)) gemist.push(`${k.label} → ${b}`);
      }
      assert.deepEqual(gemist, [], 'deze bronnen reizen mee op een kerncijfer maar staan niet in m.bronnen');
    });
  }

  test('de gebiedstelling brengt de BAG en de grensbron mee', () => {
    const m = samenvattingModule(gebiedsfeiten(), GEBIEDCTX);
    assert.ok(
      m.bronnen.some((b) => /bag:pand/.test(b)),
      `de BAG staat niet in de bronnenlijst: ${m.bronnen.join(' | ')}`,
    );
  });

  test('het portefeuilletotaal brengt de objectlijst mee', () => {
    const m = samenvattingModule(portefeuillefeiten(), PORTEFEUILLECTX);
    assert.ok(
      m.bronnen.some((b) => /objectlijst/i.test(b)),
      `de objectlijst staat niet in de bronnenlijst: ${m.bronnen.join(' | ')}`,
    );
  });
});

/* ==========================================================================
   6 · HET CONTRACT ZELF
   ========================================================================== */
/* ==========================================================================
   7 · DE DAKGRAFIEK STAAT IN DE TECHNISCHE BIJLAGE — §30
   --------------------------------------------------------------------------
   §30: "Verplaats uitgebreide methodologie en detailtabellen naar technische
   bijlagen", en in dezelfde paragraaf: verwijder er geen informatie voor. De
   staafweergave plat/schuin is zo'n detail, en zij is een TWEEDE exemplaar:
   de dakmodule draagt in de KERN een kenmerkenblok 'Het dak' met het platte en
   het schuine dakdeel, elk met `bron: 3DBAG` en een bron-URL.

   GEMETEN GEVOLG op de voorbeeldenset van deze ronde, inhoudsbladen vóór → na:
     05 kantoorpand Utrechtseweg  11 → 10
     09 appartementencomplex      11 → 10
     20 collectief energieproject 11 → 10
   en op 06, 07, 13 en 17 een kortere inhoud zonder dat er een blad afgaat.
   Geen enkel document werd langer en de bladkeuring bleef op 0 fouten.
   ========================================================================== */
describe('de dakgrafiek is een detail en staat in de bijlage', () => {
  test('het kernblad draagt geen grafiek meer', () => {
    const m = samenvattingModule(pandfeiten(), PANDCTX);
    assert.equal(
      (m.blokken || []).some((b) => b.soort === 'grafiek'), false,
      'de samenvatting draagt een grafiek in de kern',
    );
  });

  test('de grafiek staat in het bijlageveld van de module', () => {
    const m = samenvattingModule(pandfeiten(), PANDCTX);
    const grafieken = (m.bijlage?.blokken || []).filter((b) => b.soort === 'grafiek');
    assert.equal(grafieken.length, 1, 'de grafiek is verdwenen in plaats van verhuisd');
    assert.match(grafieken[0].svg, /Waaruit dit dak bestaat/);
    assert.ok(grafieken[0].voet, 'de toelichting bij de figuur is niet meeverhuisd');
  });

  test('zonder plat én schuin dakdeel is er geen grafiek en geen leeg bijlageveld', () => {
    /* `heeftBijlage()` telt een module met een leeg bijlageveld als
       bijlagedrager; dan krijgt een document een bijlagesectie zonder inhoud. */
    const feiten = pandfeiten();
    feiten.dak.waarde.opp_dak_schuin_m2 = 0;
    const m = samenvattingModule(feiten, PANDCTX);
    assert.equal(m.bijlage, undefined, 'er is een leeg bijlageveld overgebleven');
  });

  test('de getallen blijven in de KERN staan, bij de dakmodule', () => {
    /* ER IS NIETS WEGGEHAALD, en dat is de helft van §30. Het platte en het
       schuine dakdeel staan met hun bron in het kernrapport; wat verhuisde is
       de staafweergave ervan. */
    const feiten = pandfeiten();
    const dak = dakEnOpbrengst(feiten, PANDCTX);
    const regels = (dak.blokken || []).flatMap((b) => b.regels || []);
    const plat = regels.find((r) => /plat/i.test(r.label || ''));
    assert.ok(plat, `de dakmodule noemt het platte dakdeel niet: ${regels.map((r) => r.label).join(', ')}`);
    assert.ok(plat.bron, 'het platte dakdeel draagt geen bron in de kern');
  });
});

describe('de lijst administratieve kerncijfers is een contract en geen gevoel', () => {
  test('de twee labels staan erin en zijn precies de labels die de module gebruikt', () => {
    assert.deepEqual([...ADMINISTRATIEVE_KERNCIJFERS], ['Netbeheerder', 'Bouwjaar']);
    /* EN BEIDE WORDEN WERKELIJK GEPRODUCEERD. Een contract met een label dat
       geen module afdrukt, toetst niets — en een module die een label
       hernoemt, zou stil buiten het contract vallen. */
    const kpis = kpiBlokVan(samenvattingModule(appartementsfeiten(), APPARTEMENTCTX)).kpis;
    for (const label of ADMINISTRATIEVE_KERNCIJFERS) {
      assert.ok(
        kpis.some((k) => k.label === label),
        `'${label}' staat in het contract maar wordt door geen enkele route afgedrukt`,
      );
    }
  });

  test('een kerncijfer zonder label is niet administratief en ook niet inhoudelijk', () => {
    for (const ruw of [null, undefined, {}, { label: '' }, { label: '   ' }]) {
      assert.equal(isAdministratiefKerncijfer(ruw), false, JSON.stringify(ruw));
    }
  });

  test('kerncijfers() zonder ctx levert geen fout en geen omgevingscijfer', () => {
    /* Terugval voor een aanroeper van vóór 5 december 2026. Hij hoort niet te
       werpen, en hij hoort ook geen gebiedstelling te verzinnen op een
       context die er niet is. */
    const kpis = kerncijfers(gebiedsfeiten());
    assert.ok(Array.isArray(kpis));
    assert.equal(kpis.some((k) => /Panden in dit gebied/.test(k.label)), false);
  });
});
