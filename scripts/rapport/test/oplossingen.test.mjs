/* ============================================================================
   RPT-04 — TESTS OP DE RELEVANTIEBEPALING VAN DE TWAALF OPLOSSINGEN
   ----------------------------------------------------------------------------
   node --test scripts/rapport/test/oplossingen.test.mjs

   DEZE SUITE IS MET OPZET NEGATIEF. Een test die bewijst dat
   `beoordeelOplossingen()` twaalf objecten teruggeeft, bewijst niets: dat doet
   een lus over een lijst ook. Wat bewezen moet worden is wat de module WEIGERT:

     1. geen AANTOONBAAR en geen POTENTIEEL zonder een gemeten gegeven met bron;
     2. geen dimensionering — geen kWh, geen kW, geen aantal laadpunten —
        ongeacht hoe rijk de feiten zijn;
     3. geen ONDERZOEKEN of ONVOLDOENDE zonder te zeggen wat er dan nodig is;
     4. geen referentie naar een project dat niet in scripts/projecten.json staat.

   De vierde leest het echte projectregister. Dat is de enige manier waarop een
   verzonnen referentie opvalt, en een verzonnen referentie in een klantrapport
   is erger dan geen referentie.

   Geen netwerk. De feiten zijn synthetisch en dragen dezelfde vorm als
   `verzamelFeiten()` in engine.mjs maakt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { STATUS, HERKOMST, RECHTEN, capaciteitskaart } from '../bronnen.mjs';
import { OPLOSSINGEN, RELEVANTIE, RELEVANTIEVOLGORDE, MODULESTATUS } from '../contracten.mjs';
import { toets } from '../taalpoorten.mjs';
import {
  beoordeelOplossingen, oplossingenModule, sorteerOpRelevantie,
  bevatDimensionering, keurBeoordeling, gebruiksdoelen,
  VIBE_LEVERING, LEVERING, DREMPELS,
} from '../oplossingen.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..', '..');

/* ------------------------------------------------------------- hulpstukken */

/** Een bedrijfspand met één verblijfsobject, een gemeten dak en een netbeheerder. */
function feiten(over = {}) {
  return {
    _aanvraag: { vastgoedtype: 'bedrijfspand' },
    gemeente: { gemeentecode: '0202', naam: 'Arnhem', provincie: 'Gelderland' },
    adres: {
      status: STATUS.GEMETEN, matchkwaliteit: 'A', bron: 'PDOK Locatieserver',
      herkomst: HERKOMST.VASTGESTELD_FEIT, waarde: { vbo_id: '0202010000000001', gemeentecode: '0202' },
    },
    verblijfsobject: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:verblijfsobject)',
      herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-30',
      waarde: {
        identificatie: '0202010000000001', pand_id: '0202100000000001',
        oppervlakte_m2: 1741, gebruiksdoel: 'kantoorfunctie', bouwjaar: 1996,
        adresregel: 'Teststraat 1, 1234AB Arnhem',
      },
    },
    pand: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:pand)',
      herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-30',
      waarde: {
        identificatie: '0202100000000001', bouwjaar: 1996, status: 'Pand in gebruik',
        gebruiksdoel: 'kantoorfunctie', oppervlakte_min: 1741, oppervlakte_max: 1741,
        aantal_verblijfsobjecten: 1,
      },
    },
    dak: {
      status: STATUS.GEMETEN, bron: '3DBAG', herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-30',
      waarde: {
        opp_dak_plat_m2: 657.6, opp_dak_schuin_m2: 142.7, opp_dak_totaal_m2: 800.3,
        dak_type: 'horizontal', bouwlagen: 2, hoogte_boven_maaiveld_m: 19.8,
        opp_grondvlak_m2: 788, glasdak: false, kas: false, doosdeksel: false,
        kwaliteit_ok: true, nodata_hoogte: false,
      },
    },
    opbrengst: {
      status: STATUS.GEMETEN, bron: 'PVGIS (JRC, Europese Commissie)',
      herkomst: HERKOMST.INDICATIEVE_SCHATTING,
      waarde: { kwh_per_kwp_per_jaar: 1000, aannames: { hellingshoek_graden: 12 } },
    },
    netbeheerder: {
      status: STATUS.GEMETEN, bron: 'Netbeheerderregister (eigen afgeleide)',
      herkomst: HERKOMST.AFGELEID, opgehaald: '2026-10-10',
      waarde: { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', verdeling: [], alternatieven: [] },
    },
    projecten: { status: STATUS.ONBEKEND, waarde: null, waarom: 'nog geen project in dit gebied' },
    congestie: capaciteitskaart(),
    vestigingen: { status: STATUS.ONBEKEND, waarde: null },
    bedrijfstakken: { status: STATUS.ONBEKEND, waarde: null },
    _geweigerd: [
      { bron: 'Capaciteitskaart Netbeheer Nederland', reden: RECHTEN.capaciteitskaart.licentie, veld: 'congestiestatus' },
      { bron: 'EP-Online', reden: RECHTEN.ep_online.licentie, veld: 'energielabel' },
    ],
    _bronhashes: { 'data/geo/gemeenten.json': 'abc123def456' },
    ...over,
  };
}

/** Alles onbekend: de bronnen hebben gereageerd, maar niets geleverd. */
function feitenZonderMeting(over = {}) {
  return feiten({
    verblijfsobject: { status: STATUS.ONBEKEND, waarde: null, waarom: 'de BAG kent geen verblijfsobject met identificatie X', bron: 'PDOK BAG WFS' },
    pand: { status: STATUS.ONBEKEND, waarde: null, waarom: 'de BAG kent geen pand met identificatie X', bron: 'PDOK BAG WFS' },
    dak: { status: STATUS.ONBEKEND, waarde: null, waarom: 'dit pand zit niet in de huidige 3DBAG-collectie; dat komt bij recente nieuwbouw voor en betekent niet dat er geen dak is', bron: '3DBAG' },
    opbrengst: { status: STATUS.FOUT, waarde: null, waarom: 'de bron gaf 503', bron: 'PVGIS' },
    netbeheerder: { status: STATUS.ONBEKEND, waarde: null, waarom: 'geen netbeheerder vastgelegd voor gemeentecode 9999', bron: 'Netbeheerderregister' },
    ...over,
  });
}

const ctxPand = { vastgoedtype: 'bedrijfspand', entiteit: 'pand' };
const pak = (lijst, sleutel) => lijst.find((b) => b.sleutel === sleutel);

/* ====================================================================== VORM */
describe('vorm en dekking', () => {
  test('alle twaalf oplossingen uit contracten.mjs komen precies één keer terug, in die volgorde', () => {
    const uit = beoordeelOplossingen(feiten(), ctxPand);
    assert.equal(uit.length, 12);
    assert.deepEqual(uit.map((b) => b.sleutel), OPLOSSINGEN.map((o) => o.sleutel));
    assert.deepEqual(uit.map((b) => b.naam), OPLOSSINGEN.map((o) => o.naam));
  });

  test('elke beoordeling draagt een geldige klasse, een reden en de beloofde velden', () => {
    for (const f of [feiten(), feitenZonderMeting()]) {
      for (const b of beoordeelOplossingen(f, ctxPand)) {
        assert.ok(RELEVANTIE[b.relevantie], `${b.sleutel}: '${b.relevantie}' is geen klasse`);
        assert.ok(b.waarom && b.waarom.trim().length > 40, `${b.sleutel} heeft geen bruikbare reden`);
        assert.ok(Array.isArray(b.onderbouwing), `${b.sleutel}.onderbouwing is geen lijst`);
        assert.ok(Array.isArray(b.watErNogNodigIs), `${b.sleutel}.watErNogNodigIs is geen lijst`);
        assert.ok(b.vibeDoetDit && b.vibeDoetDit.levering, `${b.sleutel} zegt niet wat Vibe hier doet`);
      }
    }
  });

  test('beoordeelOplossingen() zonder feiten gooit en verzint geen twaalf oordelen', () => {
    assert.throws(() => beoordeelOplossingen(undefined), /geen feitenobject/);
    assert.throws(() => beoordeelOplossingen('bedrijfspand'), /geen feitenobject/);
  });
});

/* ============================================================== NEGATIEF 1
   Geen AANTOONBAAR en geen POTENTIEEL zonder een gemeten gegeven met bron. */
describe('negatief · een klasse zonder meting bestaat niet', () => {
  test('zonder enige meting is geen enkele oplossing aantoonbaar of mogelijk relevant', () => {
    const uit = beoordeelOplossingen(feitenZonderMeting(), ctxPand);
    const sterk = uit.filter(
      (b) => b.relevantie === RELEVANTIE.AANTOONBAAR || b.relevantie === RELEVANTIE.POTENTIEEL
    );
    assert.deepEqual(sterk.map((b) => b.sleutel), [],
      'er is een relevantie vastgesteld terwijl geen bron een waarde gaf');
  });

  test('elke AANTOONBAAR of POTENTIEEL wijst naar een gemeten gegeven met bron en herkomst', () => {
    const uit = beoordeelOplossingen(feiten({
      pand: {
        ...feiten().pand,
        waarde: { ...feiten().pand.waarde, aantal_verblijfsobjecten: 69 },
      },
    }), ctxPand);
    const sterk = uit.filter(
      (b) => b.relevantie === RELEVANTIE.AANTOONBAAR || b.relevantie === RELEVANTIE.POTENTIEEL
    );
    assert.ok(sterk.length >= 2, 'de rijke feiten leveren geen enkele onderbouwde relevantie op');
    for (const b of sterk) {
      const gemeten = b.onderbouwing.filter((o) => o.bron && o.herkomst && o.waarde);
      assert.ok(gemeten.length >= 1, `${b.sleutel} is ${b.relevantie} zonder gemeten onderbouwing`);
    }
  });

  test('keurBeoordeling() weigert een verzonnen AANTOONBAAR zonder onderbouwing', () => {
    const bezwaren = keurBeoordeling({
      sleutel: 'zon', naam: 'Zonnepanelen', relevantie: RELEVANTIE.AANTOONBAAR,
      waarom: 'Dit pand is uitermate interessant voor zonnepanelen.',
      onderbouwing: [], watErNogNodigIs: [],
    });
    assert.ok(bezwaren.some((x) => /zonder één gemeten gegeven/.test(x)), bezwaren.join(' | '));
  });

  test('keurBeoordeling() weigert ONDERZOEKEN zonder te zeggen wat er nodig is', () => {
    const bezwaren = keurBeoordeling({
      sleutel: 'batterij', naam: 'Batterijopslag', relevantie: RELEVANTIE.ONDERZOEKEN,
      waarom: 'Wij komen hier graag op terug.', onderbouwing: [], watErNogNodigIs: [],
    });
    assert.ok(bezwaren.some((x) => /wat er dan nodig is/.test(x)), bezwaren.join(' | '));
  });

  test('keurBeoordeling() weigert een beoordeling zonder reden', () => {
    const bezwaren = keurBeoordeling({
      sleutel: 'zon', naam: 'Zonnepanelen', relevantie: RELEVANTIE.NIET,
      waarom: '   ', onderbouwing: [], watErNogNodigIs: [],
    });
    assert.ok(bezwaren.some((x) => /zonder reden/.test(x)), bezwaren.join(' | '));
  });
});

/* ============================================================== NEGATIEF 2
   Geen dimensionering. Dit is de harde eis van de opdracht. */
describe('negatief · deze module dimensioneert niets', () => {
  test('bevatDimensionering() vindt een verzonnen capaciteit, een vermogen en een aantal laadpunten', () => {
    assert.equal(bevatDimensionering('wij adviseren 150 kWh opslag'), '150 kWh');
    assert.equal(bevatDimensionering('een installatie van 120 kWp'), '120 kWp');
    assert.equal(bevatDimensionering('een omvormer van 36 kW volstaat'), '36 kW');
    assert.equal(bevatDimensionering('hier passen 4 laadpunten'), '4 laadpunten');
    assert.ok(bevatDimensionering('wij plaatsen vier laadpunten'), 'een telwoord is ook een dimensionering');
    assert.ok(bevatDimensionering('216 zonnepanelen op dit dak'));
    /* En wat GEEN dimensionering is: een gemeten oppervlak, een aantal
       verblijfsobjecten en een bouwjaar. Zou dat wel afgekeurd worden, dan
       bleef de onderbouwing leeg en was elke beoordeling ONVOLDOENDE. */
    assert.equal(bevatDimensionering('800,3 m² dak uit het 3D-model'), null);
    assert.equal(bevatDimensionering('69 verblijfsobjecten volgens de BAG'), null);
    assert.equal(bevatDimensionering('bouwjaar 1996, 1.741 m² vloer'), null);
  });

  test('geen enkele beoordeling draagt een dimensionering, hoe rijk de feiten ook zijn', () => {
    const varianten = [
      ['bedrijfspand met groot dak', feiten(), ctxPand],
      ['complex met 69 woningen', feiten({
        _aanvraag: { vastgoedtype: 'complex' },
        pand: { ...feiten().pand, waarde: { ...feiten().pand.waarde, aantal_verblijfsobjecten: 69, gebruiksdoel: 'woonfunctie' } },
        verblijfsobject: { ...feiten().verblijfsobject, waarde: { ...feiten().verblijfsobject.waarde, gebruiksdoel: 'woonfunctie', oppervlakte_m2: 60 } },
      }), { vastgoedtype: 'complex', entiteit: 'pand' }],
      ['zorgpand', feiten({
        verblijfsobject: { ...feiten().verblijfsobject, waarde: { ...feiten().verblijfsobject.waarde, gebruiksdoel: 'gezondheidszorgfunctie' } },
      }), ctxPand],
      ['alles onbekend', feitenZonderMeting(), ctxPand],
      ['gebiedsrapportage', feiten({ _aanvraag: { vastgoedtype: 'gebied' }, vestigingen: { status: STATUS.GEMETEN, bron: 'CBS', herkomst: HERKOMST.VASTGESTELD_FEIT, waarde: { vestigingen: 12345 } } }), { vastgoedtype: 'gebied', entiteit: 'gebied' }],
    ];
    for (const [naam, f, ctx] of varianten) {
      const uit = beoordeelOplossingen(f, ctx);
      const hit = bevatDimensionering(uit);
      assert.equal(hit, null, `${naam}: er staat een dimensionering in de uitvoer ('${hit}')`);
    }
  });

  test('batterij, peak shaving en carport dragen geen getal en geen eenheid', () => {
    const uit = beoordeelOplossingen(feiten(), ctxPand);
    for (const sleutel of ['batterij', 'peakshaving', 'carport']) {
      const b = pak(uit, sleutel);
      assert.ok(
        b.relevantie === RELEVANTIE.ONDERZOEKEN || b.relevantie === RELEVANTIE.ONVOLDOENDE,
        `${sleutel} is ${b.relevantie} terwijl het verbruiksprofiel ontbreekt`
      );
      assert.equal(bevatDimensionering(b), null);
      assert.ok(b.watErNogNodigIs.length >= 1, `${sleutel} zegt niet wat er nodig is`);
    }
  });

  test('een groot dak en een kantoorfunctie dimensioneren nog steeds geen batterij', () => {
    const b = pak(beoordeelOplossingen(feiten(), ctxPand), 'batterij');
    assert.equal(b.relevantie, RELEVANTIE.ONDERZOEKEN);
    assert.match(b.waarom, /kwartierdata/i);
    assert.ok(b.watErNogNodigIs.some((x) => /kwartierdata/i.test(x)),
      'de weg naar een onderbouwing moet de kwartierdata noemen');
  });

  test('beoordeelOplossingen() levert nooit een beoordeling die de eigen keuring niet haalt', () => {
    for (const f of [feiten(), feitenZonderMeting()]) {
      for (const b of beoordeelOplossingen(f, ctxPand)) {
        assert.deepEqual(keurBeoordeling(b), [], `${b.sleutel}: ${keurBeoordeling(b).join(' | ')}`);
      }
    }
  });
});

/* ======================================================================= ZON */
describe('zon · de klasse volgt uit het gemeten dak', () => {
  test('een gemeten dak boven de drempel is AANTOONBAAR en noemt het oppervlak én de bron', () => {
    const b = pak(beoordeelOplossingen(feiten(), ctxPand), 'zon');
    assert.equal(b.relevantie, RELEVANTIE.AANTOONBAAR);
    assert.match(b.waarom, /800,3 m²/);
    const o = b.onderbouwing.find((x) => /dakoppervlak/i.test(x.wat));
    assert.ok(o, 'de onderbouwing noemt het dakoppervlak niet');
    assert.equal(o.bron, '3DBAG');
    assert.equal(o.herkomst, HERKOMST.VASTGESTELD_FEIT);
    /* Het mag nooit als vaststelling van geschiktheid lezen. */
    assert.match(b.waarom, /NIET vastgesteld/);
  });

  test('een gemeten dak ONDER de drempel is POTENTIEEL en niet AANTOONBAAR', () => {
    const klein = feiten({
      dak: {
        ...feiten().dak,
        waarde: { ...feiten().dak.waarde, opp_dak_plat_m2: 40, opp_dak_schuin_m2: 0, opp_dak_totaal_m2: 40 },
      },
    });
    const b = pak(beoordeelOplossingen(klein, ctxPand), 'zon');
    assert.equal(b.relevantie, RELEVANTIE.POTENTIEEL);
    assert.match(b.waarom, new RegExp(`${DREMPELS.DAK_AANTOONBAAR_M2} m²`));
    assert.match(b.waarom, /keuze van Vibe Energy en geen meting/,
      'een drempel is een keuze en dat moet in de reden staan');
  });

  test('een kas en een glasdak zijn NIET, op de vlag van de bron zelf', () => {
    for (const vlag of ['kas', 'glasdak']) {
      const f = feiten({ dak: { ...feiten().dak, waarde: { ...feiten().dak.waarde, [vlag]: true } } });
      const b = pak(beoordeelOplossingen(f, ctxPand), 'zon');
      assert.equal(b.relevantie, RELEVANTIE.NIET, `${vlag} leverde ${b.relevantie}`);
      assert.equal(b.onderbouwing[0].bron, '3DBAG');
    }
  });

  test('een doosdeksel-model is ONDERZOEKEN en neemt het grondvlak niet over als dak', () => {
    const f = feiten({
      dak: { ...feiten().dak, waarde: { ...feiten().dak.waarde, doosdeksel: true, extrusie: 'lod11_fallback' } },
    });
    const b = pak(beoordeelOplossingen(f, ctxPand), 'zon');
    assert.equal(b.relevantie, RELEVANTIE.ONDERZOEKEN);
    assert.match(b.waarom, /aangenomen dak is geen gemeten dak/);
    assert.ok(!/800,3/.test(b.waarom), 'het aangenomen oppervlak mag niet in de reden staan');
  });

  test('de kwaliteitsvlag van de bron drukt een groot dak van AANTOONBAAR naar POTENTIEEL', () => {
    for (const vlag of [{ kwaliteit_ok: false }, { nodata_hoogte: true }]) {
      const f = feiten({ dak: { ...feiten().dak, waarde: { ...feiten().dak.waarde, ...vlag } } });
      const b = pak(beoordeelOplossingen(f, ctxPand), 'zon');
      assert.equal(b.relevantie, RELEVANTIE.POTENTIEEL, JSON.stringify(vlag));
      assert.match(b.waarom, /minder zeker/);
    }
  });

  test('een ontbrekend dak is ONDERZOEKEN met de reden van de bron, en zegt niet dat er geen dak is', () => {
    const b = pak(beoordeelOplossingen(feitenZonderMeting(), ctxPand), 'zon');
    assert.equal(b.relevantie, RELEVANTIE.ONDERZOEKEN);
    assert.match(b.waarom, /niet in de huidige 3DBAG-collectie/);
    assert.match(b.waarom, /betekent niet dat er geen dak is/);
  });

  test('bij één appartement in een complex is zon NIET en collectief AANTOONBAAR', () => {
    const f = feiten({
      _aanvraag: { vastgoedtype: 'appartement' },
      verblijfsobject: { ...feiten().verblijfsobject, waarde: { ...feiten().verblijfsobject.waarde, oppervlakte_m2: 46, gebruiksdoel: 'woonfunctie' } },
      pand: { ...feiten().pand, waarde: { ...feiten().pand.waarde, aantal_verblijfsobjecten: 69, gebruiksdoel: 'woonfunctie' } },
      opbrengst: { status: STATUS.GEWEIGERD, waarde: null, waarom: 'niet opgevraagd: het dak is niet aan dit verblijfsobject toe te schrijven' },
    });
    const uit = beoordeelOplossingen(f, { vastgoedtype: 'appartement', entiteit: 'verblijfsobject' });
    const zon = pak(uit, 'zon');
    assert.equal(zon.relevantie, RELEVANTIE.NIET);
    assert.match(zon.waarom, /69 verblijfsobjecten/);
    assert.match(zon.waarom, /hoort bij het gebouw/);
    assert.equal(pak(uit, 'carport').relevantie, RELEVANTIE.NIET);
    const col = pak(uit, 'collectief');
    assert.equal(col.relevantie, RELEVANTIE.AANTOONBAAR);
    assert.equal(col.onderbouwing[0].bron, 'PDOK BAG WFS (bag:pand)');
  });

  test('bij een onbekend aantal verblijfsobjecten weigert een appartement het dak ook', () => {
    /* Dezelfde keuze als `dakEnOpbrengst()`: niet weten is bij één appartement
       een reden om te weigeren, niet om aan te nemen dat het dak van die
       bewoner is. */
    const f = feitenZonderMeting({ _aanvraag: { vastgoedtype: 'appartement' } });
    const b = pak(beoordeelOplossingen(f, { vastgoedtype: 'appartement' }), 'zon');
    assert.equal(b.relevantie, RELEVANTIE.NIET);
    assert.match(b.waarom, /niet kunnen vaststellen hoeveel verblijfsobjecten/);
  });
});

/* ===================================================================== LADEN */
describe('laden · het gebruiksdoel is de aanwijzing, niet het aangevinkte type', () => {
  test('een kantoorfunctie is POTENTIEEL, met het wagenpark als ontbrekend gegeven', () => {
    const b = pak(beoordeelOplossingen(feiten(), ctxPand), 'laden');
    assert.equal(b.relevantie, RELEVANTIE.POTENTIEEL);
    assert.match(b.waarom, /kantoorfunctie/);
    assert.ok(b.watErNogNodigIs.some((x) => /wagenpark/i.test(x)));
    assert.equal(bevatDimensionering(b), null);
  });

  test('zonder gemeten gebruiksdoel is laden ONVOLDOENDE — het aangevinkte type is geen aanwijzing', () => {
    const f = feitenZonderMeting({ _aanvraag: { vastgoedtype: 'kantoorpand' } });
    const b = pak(beoordeelOplossingen(f, { vastgoedtype: 'kantoorpand' }), 'laden');
    assert.equal(b.relevantie, RELEVANTIE.ONVOLDOENDE);
    assert.match(b.waarom, /niet af uit het type dat in de aanvraag is aangevinkt/);
  });

  test('een woonfunctie is ONDERZOEKEN: de parkeervoorziening is onbekend', () => {
    const f = feiten({
      verblijfsobject: { ...feiten().verblijfsobject, waarde: { ...feiten().verblijfsobject.waarde, gebruiksdoel: 'woonfunctie' } },
      pand: { ...feiten().pand, waarde: { ...feiten().pand.waarde, gebruiksdoel: 'woonfunctie' } },
    });
    const b = pak(beoordeelOplossingen(f, ctxPand), 'laden');
    assert.equal(b.relevantie, RELEVANTIE.ONDERZOEKEN);
    assert.ok(b.watErNogNodigIs.some((x) => /terrein|plaatsen/i.test(x)));
  });

  test('gebruiksdoelen() leest zowel een lijst als een reeks met komma’s', () => {
    assert.deepEqual(gebruiksdoelen('kantoorfunctie'), ['kantoorfunctie']);
    assert.deepEqual(gebruiksdoelen('bijeenkomstfunctie,kantoorfunctie'), ['bijeenkomstfunctie', 'kantoorfunctie']);
    assert.deepEqual(gebruiksdoelen(['Woonfunctie ']), ['woonfunctie']);
    assert.deepEqual(gebruiksdoelen(null), []);
  });
});

/* ======================================================= WARMTEPOMP · KLIMAAT */
describe('warmtepomp en klimaat · het label is geweigerd, niet vergeten', () => {
  test('warmtepomp is ONVOLDOENDE en noemt het energielabel als ontbrekend gegeven', () => {
    const b = pak(beoordeelOplossingen(feiten(), ctxPand), 'warmtepomp');
    assert.equal(b.relevantie, RELEVANTIE.ONVOLDOENDE);
    assert.match(b.waarom, /energielabel/i);
    assert.match(b.waarom, /zegt niets over de hoogte ervan/);
    assert.ok(b.watErNogNodigIs.some((x) => /EP-Online/i.test(x)));
    assert.equal(bevatDimensionering(b), null);
  });

  test('warmtepomp noemt de licentiereden van EP-Online en niet "geen sleutel"', () => {
    const b = pak(beoordeelOplossingen(feiten(), ctxPand), 'warmtepomp');
    assert.match(b.waarom, /Geen open licentie/);
    assert.ok(!/\.\./.test(b.waarom), 'de reden uit de bron levert een dubbele punt op');
  });

  test('klimaat is ONVOLDOENDE en leidt niets af uit het bouwjaar', () => {
    const b = pak(beoordeelOplossingen(feiten(), ctxPand), 'klimaat');
    assert.equal(b.relevantie, RELEVANTIE.ONVOLDOENDE);
    assert.match(b.waarom, /1996/);
    assert.match(b.waarom, /daaruit volgt niet welke installatie er nu staat/);
    assert.ok(!/slecht|verouderd|ongunstig/i.test(b.waarom),
      'uit een bouwjaar mag geen kwalificatie van de installatie volgen');
  });
});

/* ================================================================ NOODSTROOM */
describe('noodstroom · NIET, met de nuance erbij', () => {
  test('zonder aanwijzing is noodstroom NIET, en de reden zegt dat dit over onze bronnen gaat', () => {
    const b = pak(beoordeelOplossingen(feiten(), ctxPand), 'noodstroom');
    assert.equal(b.relevantie, RELEVANTIE.NIET);
    assert.match(b.waarom, /geen aanwijzing/);
    assert.match(b.waarom, /betekent niet dat de behoefte er niet is/);
    assert.ok(b.watErNogNodigIs.length >= 1,
      'een NIET op grond van een ontbrekende aanwijzing moet een weg terug bieden');
  });

  test('een gezondheidszorgfunctie maakt noodstroom POTENTIEEL, met het gebruiksdoel als onderbouwing', () => {
    const f = feiten({
      verblijfsobject: { ...feiten().verblijfsobject, waarde: { ...feiten().verblijfsobject.waarde, gebruiksdoel: 'gezondheidszorgfunctie' } },
      pand: { ...feiten().pand, waarde: { ...feiten().pand.waarde, gebruiksdoel: 'gezondheidszorgfunctie' } },
    });
    const b = pak(beoordeelOplossingen(f, ctxPand), 'noodstroom');
    assert.equal(b.relevantie, RELEVANTIE.POTENTIEEL);
    assert.match(b.waarom, /aanwijzing en geen vaststelling/);
    assert.equal(b.onderbouwing[0].bron, 'PDOK BAG WFS (bag:verblijfsobject)');
  });
});

/* ================================================= AANSLUITING · COLLECTIEF */
describe('aansluiting en collectief', () => {
  test('met een vastgestelde netbeheerder is de aansluiting ONDERZOEKEN, met de capaciteitstoets als weg', () => {
    const b = pak(beoordeelOplossingen(feiten(), ctxPand), 'aansluiting');
    assert.equal(b.relevantie, RELEVANTIE.ONDERZOEKEN);
    assert.match(b.waarom, /Liander/);
    assert.equal(b.onderbouwing[0].herkomst, HERKOMST.AFGELEID);
    assert.ok(b.watErNogNodigIs.some((x) => /capaciteitstoets/i.test(x)));
    /* Regel 2 van het datacontract: gebiedscongestie is geen uitspraak over
       deze aansluiting, en dat moet er staan. */
    assert.match(b.waarom, /betekent overigens niet/);
  });

  test('zonder netbeheerder is de aansluiting ONVOLDOENDE en niet ONDERZOEKEN', () => {
    const b = pak(beoordeelOplossingen(feitenZonderMeting(), ctxPand), 'aansluiting');
    assert.equal(b.relevantie, RELEVANTIE.ONVOLDOENDE);
    assert.match(b.waarom, /geen netbeheerder vastgelegd/);
  });

  test('één verblijfsobject maakt collectief ONDERZOEKEN, een onbekend aantal maakt het ONVOLDOENDE', () => {
    const een = pak(beoordeelOplossingen(feiten(), ctxPand), 'collectief');
    assert.equal(een.relevantie, RELEVANTIE.ONDERZOEKEN);
    assert.match(een.waarom, /één verblijfsobject/);

    const geen = pak(beoordeelOplossingen(feitenZonderMeting(), ctxPand), 'collectief');
    assert.equal(geen.relevantie, RELEVANTIE.ONVOLDOENDE);
    assert.match(geen.waarom, /niet kunnen vaststellen/);
  });

  test('EMS komt niet in beeld zonder iets om te sturen', () => {
    const b = pak(beoordeelOplossingen(feitenZonderMeting(), ctxPand), 'ems');
    assert.equal(b.relevantie, RELEVANTIE.ONVOLDOENDE);
    assert.match(b.waarom, /niets om te sturen/);
  });

  test('flexibiliteit blijft ONVOLDOENDE en verwijst naar de oplossing waar hij op wacht', () => {
    const b = pak(beoordeelOplossingen(feiten(), ctxPand), 'flexibiliteit');
    assert.equal(b.relevantie, RELEVANTIE.ONVOLDOENDE);
    assert.match(b.waarom, /regelbaar vermogen/);
    assert.ok(b.watErNogNodigIs.some((x) => /batterijopslag/i.test(x)));
  });
});

/* ================================================================== GEBIED */
describe('gebiedsrapportage', () => {
  test('zonder pand zegt zon niets, en collectief leunt op het gemeten bedrijvigheidscijfer', () => {
    const f = feiten({
      _aanvraag: { vastgoedtype: 'gebied' },
      adres: undefined, verblijfsobject: undefined, pand: undefined, dak: undefined, opbrengst: undefined,
      vestigingen: { status: STATUS.GEMETEN, bron: 'CBS', herkomst: HERKOMST.VASTGESTELD_FEIT, waarde: { vestigingen: 12345 } },
    });
    const uit = beoordeelOplossingen(f, { vastgoedtype: 'gebied', entiteit: 'gebied' });
    assert.equal(pak(uit, 'zon').relevantie, RELEVANTIE.ONVOLDOENDE);
    assert.equal(pak(uit, 'laden').relevantie, RELEVANTIE.ONVOLDOENDE);
    const col = pak(uit, 'collectief');
    assert.equal(col.relevantie, RELEVANTIE.POTENTIEEL);
    assert.match(col.waarom, /12\.345 vestigingen/);
    assert.equal(col.onderbouwing[0].bron, 'CBS');
  });

  test('een blokkade levert twaalf keer ONVOLDOENDE met de blokkadereden, niet twaalf oordelen', () => {
    const uit = beoordeelOplossingen({ _aanvraag: { vastgoedtype: 'x' }, _blokkade: 'de gemeente uit de aanvraag staat niet in het gemeenteregister' });
    assert.equal(uit.length, 12);
    for (const b of uit) {
      assert.equal(b.relevantie, RELEVANTIE.ONVOLDOENDE);
      assert.match(b.waarom, /staat niet in het gemeenteregister/);
    }
  });
});

/* =============================================================== NEGATIEF 4
   vibeDoetDit moet eerlijk zijn, en de referenties moeten bestaan. */
describe('negatief · vibeDoetDit is eerlijk over wat er in de repo staat', () => {
  const register = JSON.parse(readFileSync(join(WORTEL, 'scripts', 'projecten.json'), 'utf8'));
  const slugs = new Set((register.projecten || register).map((p) => p.slug));

  test('elke genoemde referentie bestaat werkelijk in scripts/projecten.json', () => {
    assert.ok(slugs.size >= 10, `het projectregister leverde maar ${slugs.size} slugs`);
    for (const [sleutel, v] of Object.entries(VIBE_LEVERING)) {
      for (const slug of v.referenties) {
        assert.ok(slugs.has(slug), `${sleutel} verwijst naar '${slug}', en dat project bestaat niet`);
      }
    }
  });

  test('carport, klimaat, warmtepomp en flexibiliteit zijn aanbod ZONDER referentie', () => {
    for (const sleutel of ['carport', 'klimaat', 'warmtepomp', 'flexibiliteit']) {
      const v = VIBE_LEVERING[sleutel];
      assert.equal(v.levering, LEVERING.AANBOD_ZONDER_REFERENTIE, sleutel);
      assert.deepEqual(v.referenties, [], `${sleutel} voert een referentie op die er niet is`);
      assert.match(v.waarom, /geen referentie op/);
    }
  });

  test('wat GELEVERD heet, draagt minstens één bestaand project', () => {
    const geleverd = Object.entries(VIBE_LEVERING).filter(([, v]) => v.levering === LEVERING.GELEVERD);
    assert.ok(geleverd.length >= 7, `maar ${geleverd.length} oplossingen heten geleverd`);
    for (const [sleutel, v] of geleverd) {
      assert.ok(v.referenties.length >= 1, `${sleutel} heet geleverd zonder referentie`);
    }
  });

  test('elke referentie gaat ook werkelijk OVER die oplossing', () => {
    /* Een bestaande slug is niet genoeg. Hier stonden bij 'aansluiting' drie
       projecten, en het derde (hazenweg-61) zegt niets over het binnen de
       aansluitgrens houden van het verbruik — daar staat een nieuwe
       hoofdverdeler. Een referentie die niet over de oplossing gaat, is in een
       klantrapport hetzelfde als een verzonnen referentie. */
    const woorden = {
      zon: ['zonnepanelen', 'zonnedak'],
      batterij: ['opslag'],
      laden: ['laadp', 'laadstation', 'laadplein', 'laadplek'],
      ems: ['sturing', 'stuurt', 'balanceert', 'capaciteitsregie'],
      noodstroom: ['noodstroom'],
      peakshaving: ['peak-shaving', 'piekverbruik'],
      /* NIET het losse woord 'aansluiting'. Daar glipte hazenweg-61 doorheen,
         want dat project noemt laadstations "met elk twee aansluitingen" — een
         stekker, geen netaansluiting. Het trefwoord moet de BEWERING dekken:
         het verbruik binnen de grens van de bestaande aansluiting houden. */
      aansluiting: ['binnen de aansluiting', 'aansluiting niet wordt overschreden', 'verzwaring'],
      collectief: ['collectief', 'als één complex'],
    };
    const perSlug = new Map((register.projecten || register).map((p) => [p.slug, JSON.stringify(p).toLowerCase()]));
    for (const [sleutel, lijst] of Object.entries(woorden)) {
      for (const slug of VIBE_LEVERING[sleutel].referenties) {
        const tekst = perSlug.get(slug);
        assert.ok(lijst.some((w) => tekst.includes(w)),
          `${sleutel} verwijst naar '${slug}', maar dat project noemt geen van ${lijst.join(', ')}`);
      }
    }
  });

  test('noodstroom draagt één referentie en zegt dat één geen reeks is', () => {
    const v = VIBE_LEVERING.noodstroom;
    assert.equal(v.referenties.length, 1);
    assert.match(v.waarom, /Eén referentie is geen reeks/);
  });

  test('alle twaalf sleutels staan in de leveringstabel', () => {
    for (const o of OPLOSSINGEN) {
      assert.ok(VIBE_LEVERING[o.sleutel], `${o.sleutel} ontbreekt in VIBE_LEVERING`);
    }
  });
});

/* ========================================================= MODULE EN POORTEN */
describe('de rapportagemodule en de taalpoorten', () => {
  test('oplossingenModule() geeft de modulevorm uit contracten.mjs en alleen bronnen die iets leverden', () => {
    const m = oplossingenModule(feiten(), ctxPand);
    assert.equal(m.sleutel, 'oplossingen');
    assert.equal(m.status, MODULESTATUS.GEREED);
    assert.ok(m.blokken.length >= 2);
    assert.equal(m.blokken[0].rijen.length, 12);
    assert.ok(m.bronnen.includes('3DBAG'));
    assert.ok(m.bronnen.includes('Netbeheerderregister (eigen afgeleide)'));
    /* PVGIS heeft aan geen enkele beoordeling een waarde geleverd en mag dus
       niet in de verantwoording van deze module staan. */
    assert.ok(!m.bronnen.some((b) => /PVGIS/.test(b)), 'er staat een bron bij die niets heeft bijgedragen');
  });

  test('de blokken gebruiken alleen soorten die render.mjs vandaag kent', () => {
    const m = oplossingenModule(feiten(), ctxPand);
    const bekend = ['kenmerken', 'voorbehoud', 'rekenstap', 'tabel', 'cases', 'stappen', 'credit', 'credits'];
    for (const b of m.blokken) {
      assert.ok(bekend.includes(b.soort), `blok '${b.soort}' wordt door de renderer stil weggelaten`);
    }
  });

  test('bij een blokkade is de module LEEG met een reden en zonder blokken', () => {
    const m = oplossingenModule({ _aanvraag: {}, _blokkade: 'er is geen gemeente vastgesteld en geen gemeente opgegeven' });
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.equal(m.blokken.length, 0);
    assert.match(m.waarom, /geen gemeente vastgesteld/);
  });

  test('de vier taalpoorten keuren de hele module goed, op drie verschillende panden', () => {
    const gevallen = [
      ['bedrijfspand', feiten(), ctxPand],
      ['appartement in een complex', feiten({
        _aanvraag: { vastgoedtype: 'appartement' },
        pand: { ...feiten().pand, waarde: { ...feiten().pand.waarde, aantal_verblijfsobjecten: 69, gebruiksdoel: 'woonfunctie' } },
        verblijfsobject: { ...feiten().verblijfsobject, waarde: { ...feiten().verblijfsobject.waarde, gebruiksdoel: 'woonfunctie', oppervlakte_m2: 46 } },
      }), { vastgoedtype: 'appartement' }],
      ['alles onbekend', feitenZonderMeting(), ctxPand],
    ];
    for (const [naam, f, ctx] of gevallen) {
      const r = { titel: 'Teststraat 1', modules: [oplossingenModule(f, ctx)] };
      const u = toets(r);
      assert.ok(u.ok, `${naam}: ${JSON.stringify(u.bevindingen, null, 1)}`);
      assert.ok(u.getoetst > 10, `${naam}: er is bijna geen tekst getoetst (${u.getoetst})`);
    }
  });

  test('sorteerOpRelevantie() zet het aantoonbare vooraan en het niet-toepasselijke achteraan', () => {
    const f = feiten({
      pand: { ...feiten().pand, waarde: { ...feiten().pand.waarde, aantal_verblijfsobjecten: 69 } },
    });
    const gesorteerd = sorteerOpRelevantie(beoordeelOplossingen(f, ctxPand));
    const posities = gesorteerd.map((b) => RELEVANTIEVOLGORDE.indexOf(b.relevantie));
    for (let i = 1; i < posities.length; i += 1) {
      assert.ok(posities[i] >= posities[i - 1], 'de volgorde loopt niet van aantoonbaar naar niet');
    }
    assert.equal(gesorteerd[0].relevantie, RELEVANTIE.AANTOONBAAR);
  });

  test('dezelfde feiten leveren twee keer dezelfde beoordelingen op', () => {
    /* Reproduceerbaarheid: deze module mag niets uit de klok of uit een
       willekeurige volgorde halen, anders is een herbouwd rapport niet
       byte-identiek (acceptatiecriterium A1.4). */
    const een = beoordeelOplossingen(feiten(), ctxPand);
    const twee = beoordeelOplossingen(feiten(), ctxPand);
    assert.deepEqual(een, twee);
  });
});
