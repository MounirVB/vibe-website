/* ============================================================================
   TOEREKENING — TESTS BIJ PROP-01
   ----------------------------------------------------------------------------
   De interessante tests hier zijn de NEGATIEVE. Dat `bepaalToerekening()`
   bestaat en voor een vrijstaand bedrijfspand "ja" zegt, bewijst niets: de
   blokkerende fout die twee beoordelaars in fase 1 vonden, zat in de gevallen
   waarin de engine "ja" zei terwijl het antwoord "nee, en dit is waarom" moest
   zijn. Elke regel uit de opdracht heeft hieronder minstens één test die
   aantoont dat het VERKEERDE geval wordt GEWEIGERD.

   DE GETALLEN. Waar een getal uit fase 1 gemeten is, staat het erbij met de
   bron van de meting:

     · Utrechtseweg 310 Arnhem — 20 zoektreffers op de Locatieserver, terwijl
       bag:pand voor het gevonden pand één verblijfsobject geeft; 1.741 m²
       verblijfsobject op 788 m² grondvlak.
     · 800,4 m² dak (657,6 m² plat + 142,7 m² schuin) op datzelfde pand.
     · 198 m² woning, 2 bouwlagen, 8,2 m² grondvlak — het adres hing aan het
       verkeerde van twee naburige panden en leverde 1,0 kWp en 995 kWh.
     · PVGIS v5_3 op een Nederlands adres bij 35°: 1.083 kWh per kWp zuid.
     · De aannames van de engine: 60 % benutting, 0,21 kWp per m².

   Alle pand- en verblijfsobject-identificaties in dit bestand zijn SYNTHETISCH
   en met opzet geen BAG-nummers: het gedrag hangt niet van de identificatie af,
   alleen van het feit dat twee objecten dezelfde of een andere hebben.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { bepaalToerekening, somPotentieel, AAN, BASIS } from '../toerekening.mjs';
import { STATUS } from '../bronnen.mjs';
import { VASTGOEDTYPEN } from '../contracten.mjs';

/* ------------------------------------------------------------- gereedschap */

function gemetenPand({ id, aantal, min = null, max = null }) {
  return {
    status: STATUS.GEMETEN,
    waarde: {
      identificatie: id,
      aantal_verblijfsobjecten: aantal,
      oppervlakte_min: min,
      oppervlakte_max: max,
    },
    bron: 'PDOK BAG WFS (bag:pand)',
  };
}

function gemetenVbo({ id, pandId, m2 = null }) {
  return {
    status: STATUS.GEMETEN,
    waarde: { identificatie: id, pand_id: pandId, oppervlakte_m2: m2 },
    bron: 'PDOK BAG WFS (bag:verblijfsobject)',
  };
}

function onbekend(waarom) {
  return { status: STATUS.ONBEKEND, waarde: null, waarom, bron: 'PDOK BAG WFS' };
}

/** De adresstap van Utrechtseweg 310 Arnhem: 20 treffers met hetzelfde nummer. */
function adresMetTreffers(n) {
  return {
    status: STATUS.GEMETEN,
    waarde: { adressen_met_dit_huisnummer: n, gemeentenaam: 'Arnhem' },
    bron: 'PDOK Locatieserver',
  };
}

/** Elke uitkomst moet drie velden dragen, en een weigering altijd een reden. */
function toetsVorm(u, waar) {
  for (const sleutel of ['dak', 'oppervlak', 'potentieel']) {
    const deel = u[sleutel];
    assert.ok(deel, `${waar}: ${sleutel} ontbreekt`);
    assert.equal(typeof deel.magToerekenen, 'boolean', `${waar}: ${sleutel}.magToerekenen is geen boolean`);
    assert.ok('aan' in deel, `${waar}: ${sleutel}.aan ontbreekt`);
    assert.ok(typeof deel.waarom === 'string' && deel.waarom.length > 20,
      `${waar}: ${sleutel}.waarom is geen leesbare reden (${deel.waarom})`);
  }
}

/* ======================================================================
   REGEL 1 — een dak hoort bij een PAND, nooit bij een verblijfsobject in
   een pand met meer dan één verblijfsobject.
   ====================================================================== */
describe('regel 1 · het dak van een complex valt niet aan één eenheid toe', () => {
  const pandId = 'PAND-COMPLEX';
  const complex = { pand: gemetenPand({ id: pandId, aantal: 48, min: 62, max: 118 }) };

  test('een appartement in een pand met 48 eenheden krijgt het dak NIET', () => {
    const u = bepaalToerekening({
      ...complex,
      verblijfsobject: gemetenVbo({ id: 'VBO-4A20', pandId, m2: 86 }),
      vastgoedtype: 'appartement',
      rol: 'bewoner',
    });
    toetsVorm(u, 'appartement in complex');
    assert.equal(u.dak.magToerekenen, false);
    assert.equal(u.dak.aan, AAN.PAND, 'het dak hoort bij het pand, en dat moet in de uitkomst staan');
    assert.equal(u.dak.panden.length, 0, 'een geweigerd dak levert geen pand om op te rekenen');
    assert.match(u.dak.waarom, /48/, 'de reden moet het gemeten aantal eenheden noemen');
  });

  test('het potentieel van dat dak hoort bij het PAND, met een besluitstap', () => {
    const u = bepaalToerekening({
      ...complex,
      verblijfsobject: gemetenVbo({ id: 'VBO-4A20', pandId, m2: 86 }),
      vastgoedtype: 'appartement',
      rol: 'bewoner',
    });
    assert.equal(u.potentieel.magToerekenen, true, 'het gebouwpotentieel bestaat wel — het is openbare gebouwdata');
    assert.equal(u.potentieel.aan, AAN.PAND);
    assert.deepEqual(u.potentieel.panden, [pandId]);
    assert.equal(u.potentieel.besluit.nodig, true);
    assert.match(u.potentieel.besluit.stap, /vereniging van eigenaars|verhuurder/);
  });

  test('het oppervlak van het PAND lekt niet naar de eenheid', () => {
    /* De spiegelfout: een bewoner van 86 m² die 118 m² of een pandsom te zien
       krijgt omdat de pandband nu eenmaal in dezelfde module stond. */
    const u = bepaalToerekening({
      ...complex,
      verblijfsobject: gemetenVbo({ id: 'VBO-4A20', pandId, m2: 86 }),
      vastgoedtype: 'appartement',
    });
    assert.equal(u.oppervlak.magToerekenen, true);
    assert.equal(u.oppervlak.aan, AAN.VERBLIJFSOBJECT);
    assert.equal(u.oppervlak.basis, BASIS.VERBLIJFSOBJECT);
    assert.equal(u.oppervlak.m2, 86);
    assert.equal(u.oppervlak.m2_min, null, 'de pandband is geen oppervlak van deze eenheid');
    assert.equal(u.oppervlak.m2_max, null);
  });

  test('zonder oppervlakte in de BAG wordt de pandband NIET als vervanging gebruikt', () => {
    const u = bepaalToerekening({
      ...complex,
      verblijfsobject: gemetenVbo({ id: 'VBO-4A20', pandId, m2: null }),
      vastgoedtype: 'appartement',
    });
    assert.equal(u.oppervlak.magToerekenen, false);
    assert.equal(u.oppervlak.m2, null);
    assert.match(u.oppervlak.waarom, /som over alle eenheden|niet/);
  });
});

/* ======================================================================
   REGEL 2 — een ONBEKEND aantal verblijfsobjecten weigert ook.
   ====================================================================== */
describe('regel 2 · niet weten is geen reden om toe te rekenen', () => {
  test('aantal_verblijfsobjecten ontbreekt → geweigerd', () => {
    const u = bepaalToerekening({
      pand: gemetenPand({ id: 'PAND-X', aantal: null }),
      verblijfsobject: gemetenVbo({ id: 'VBO-X', pandId: 'PAND-X', m2: 86 }),
      vastgoedtype: 'appartement',
      rol: 'bewoner',
    });
    toetsVorm(u, 'onbekend aantal');
    assert.equal(u.dak.magToerekenen, false);
    assert.equal(u.dak.aantal_verblijfsobjecten, null);
    assert.match(u.dak.waarom, /geen aantal verblijfsobjecten/);
  });

  test('een leeg veld uit de WFS leest NIET als nul of als één', () => {
    /* De WFS levert getallen soms als string. `'' > 1` is false en `'' == 0` is
       true: wie los vergelijkt, leest een leeg veld als "nul eenheden" en
       daarmee als "geen complex". */
    const u = bepaalToerekening({
      pand: gemetenPand({ id: 'PAND-X', aantal: '' }),
      verblijfsobject: gemetenVbo({ id: 'VBO-X', pandId: 'PAND-X', m2: 86 }),
      vastgoedtype: 'appartement',
    });
    assert.equal(u.dak.magToerekenen, false);
  });

  test('een getal als string wordt wél gewoon gelezen', () => {
    const u = bepaalToerekening({
      pand: gemetenPand({ id: 'PAND-X', aantal: '1' }),
      verblijfsobject: gemetenVbo({ id: 'VBO-X', pandId: 'PAND-X', m2: 120 }),
      vastgoedtype: 'appartement',
    });
    assert.equal(u.dak.magToerekenen, true, "'1' uit de WFS is één verblijfsobject");
    assert.equal(u.dak.aantal_verblijfsobjecten, 1);
  });

  test('nul verblijfsobjecten is een tegenspraak en geen leeg pand', () => {
    const u = bepaalToerekening({
      pand: gemetenPand({ id: 'PAND-X', aantal: 0 }),
      verblijfsobject: gemetenVbo({ id: 'VBO-X', pandId: 'PAND-X', m2: 86 }),
      vastgoedtype: 'appartement',
    });
    assert.equal(u.dak.magToerekenen, false);
    assert.match(u.dak.waarom, /kunnen niet allebei waar zijn/);
  });

  test('een onbekend pand weigert het dak én het potentieel', () => {
    const u = bepaalToerekening({
      pand: onbekend('de BAG kent geen pand met deze identificatie'),
      verblijfsobject: gemetenVbo({ id: 'VBO-X', pandId: null, m2: 86 }),
      vastgoedtype: 'appartement',
    });
    assert.equal(u.dak.magToerekenen, false);
    assert.equal(u.potentieel.magToerekenen, false, 'zonder pand is er geen dak om een potentieel op te baseren');
    assert.equal(u.oppervlak.m2, 86, 'het eigen oppervlak van de eenheid blijft wel toerekenbaar');
  });
});

/* ======================================================================
   REGEL 3 — zoektreffers zijn NOOIT de complexindicatie.
   ====================================================================== */
describe('regel 3 · 20 zoektreffers op Utrechtseweg 310 weigeren geen dak', () => {
  /* Gemeten: de Locatieserver gaf 20 adressen met dit huisnummer, terwijl
     bag:pand voor het gevonden pand één verblijfsobject geeft. Die twintig
     liggen over meer panden verdeeld. */
  const invoer = {
    adres: adresMetTreffers(20),
    pand: gemetenPand({ id: 'PAND-UTRECHTSEWEG', aantal: 1, min: 1741, max: 1741 }),
    verblijfsobject: gemetenVbo({ id: 'VBO-UTRECHTSEWEG', pandId: 'PAND-UTRECHTSEWEG', m2: 1741 }),
  };

  test('een bedrijfspand met 20 treffers houdt zijn dak', () => {
    const u = bepaalToerekening({ ...invoer, vastgoedtype: 'bedrijfspand', rol: 'eigenaar' });
    assert.equal(u.dak.magToerekenen, true);
    assert.deepEqual(u.dak.panden, ['PAND-UTRECHTSEWEG']);
  });

  test('ook een appartement met 20 treffers houdt zijn dak als het pand één eenheid heeft', () => {
    /* Dit is het geval dat met een treffertelling als complexindicatie fout
       gaat: 20 > 1, dus weigeren — terwijl het pand één verblijfsobject heeft. */
    const u = bepaalToerekening({ ...invoer, vastgoedtype: 'appartement', rol: 'bewoner' });
    assert.equal(u.dak.magToerekenen, true);
    assert.equal(u.dak.aantal_verblijfsobjecten, 1);
  });

  test('de treffertelling reist mee als GENEGEERD signaal en niet als reden', () => {
    const u = bepaalToerekening({ ...invoer, vastgoedtype: 'bedrijfspand' });
    assert.equal(u.dak.genegeerd.zoektreffers, 20);
    assert.match(u.dak.genegeerd.waarom, /geen telling van verblijfsobjecten/);
    assert.doesNotMatch(u.dak.waarom, /treffer/i, 'de dakreden mag niet op zoektreffers leunen');
    assert.doesNotMatch(u.dak.waarom, /\b20\b/, 'de dakreden mag het trefferaantal niet als argument gebruiken');
  });

  test('een weigering op een onbekend aantal noemt de treffers evenmin', () => {
    const u = bepaalToerekening({
      adres: adresMetTreffers(20),
      pand: gemetenPand({ id: 'PAND-X', aantal: null }),
      verblijfsobject: gemetenVbo({ id: 'VBO-X', pandId: 'PAND-X', m2: 86 }),
      vastgoedtype: 'appartement',
    });
    assert.equal(u.dak.magToerekenen, false);
    assert.doesNotMatch(u.dak.waarom, /treffer|\b20\b/i);
  });
});

/* ======================================================================
   REGEL 4 — bij een VvE of complex hoort het dak WEL bij de entiteit.
   ====================================================================== */
describe('regel 4 · bij een VvE of complex is het pand de entiteit', () => {
  const pandId = 'PAND-COMPLEX';
  const invoer = {
    pand: gemetenPand({ id: pandId, aantal: 48, min: 62, max: 118 }),
    verblijfsobject: gemetenVbo({ id: 'VBO-4A20', pandId, m2: 86 }),
  };

  for (const type of ['vve', 'complex']) {
    test(`${type}: het dak hoort bij de entiteit '${VASTGOEDTYPEN[type].entiteit}'`, () => {
      const u = bepaalToerekening({ ...invoer, vastgoedtype: type, rol: 'vve_bestuurder' });
      toetsVorm(u, type);
      assert.equal(u.dak.magToerekenen, true);
      assert.equal(u.dak.aan, VASTGOEDTYPEN[type].entiteit);
      assert.deepEqual(u.dak.panden, [pandId]);
      assert.equal(u.potentieel.magToerekenen, true);
      assert.equal(u.potentieel.besluit, null, 'een VvE-bestuurder beslist zelf over het dak');
    });
  }

  test('48 eenheden maken het complexdak niet kleiner, maar het oppervlak blijft een band PER EENHEID', () => {
    const u = bepaalToerekening({ ...invoer, vastgoedtype: 'complex', rol: 'vve_bestuurder' });
    assert.equal(u.oppervlak.basis, BASIS.PAND_PER_EENHEID);
    assert.equal(u.oppervlak.m2, null, 'een band per eenheid optellen tot één pandoppervlak zou verzonnen zijn');
    assert.equal(u.oppervlak.m2_min, 62);
    assert.equal(u.oppervlak.m2_max, 118);
    assert.notEqual(u.oppervlak.m2, 86, 'het oppervlak van één eenheid is niet het oppervlak van het complex');
  });

  test('dezelfde panddata, ander vastgoedtype, andere uitkomst', () => {
    /* Het vastgoedtype is hier dragend en niet decoratief: één en dezelfde
       pand- en vbo-meting leidt tot ja voor het complex en nee voor de eenheid. */
    const alsComplex = bepaalToerekening({ ...invoer, vastgoedtype: 'complex' });
    const alsEenheid = bepaalToerekening({ ...invoer, vastgoedtype: 'appartement' });
    assert.equal(alsComplex.dak.magToerekenen, true);
    assert.equal(alsEenheid.dak.magToerekenen, false);
  });

  test('een kantoorpand met twaalf units houdt zijn dak — regel 2 geldt alleen voor een eenheid', () => {
    /* Belangrijk onderscheid: een ONBEKEND aantal eenheden weigert het dak van
       een APPARTEMENT, maar niet dat van een PAND. Het dak is van het pand, en
       deze rapportage gaat over het pand. */
    const metTwaalf = bepaalToerekening({
      pand: gemetenPand({ id: 'PAND-K', aantal: 12, min: 80, max: 240 }),
      vastgoedtype: 'kantoorpand', rol: 'eigenaar',
    });
    const zonderAantal = bepaalToerekening({
      pand: gemetenPand({ id: 'PAND-K', aantal: null, min: 80, max: 240 }),
      vastgoedtype: 'kantoorpand', rol: 'eigenaar',
    });
    assert.equal(metTwaalf.dak.magToerekenen, true);
    assert.equal(zonderAantal.dak.magToerekenen, true);
    assert.equal(
      bepaalToerekening({
        pand: gemetenPand({ id: 'PAND-K', aantal: null, min: 80, max: 240 }),
        verblijfsobject: gemetenVbo({ id: 'VBO-K', pandId: 'PAND-K', m2: 80 }),
        vastgoedtype: 'appartement',
      }).dak.magToerekenen,
      false,
      'hetzelfde onbekende aantal weigert wél het dak van één eenheid',
    );
  });
});

/* ======================================================================
   REGEL 5 — in een portefeuille telt hetzelfde pand één keer.
   ====================================================================== */
describe('regel 5 · twee adressen in hetzelfde pand leveren EEN dak', () => {
  const pandId = 'PAND-DUPLEX';
  const invoer = {
    vastgoedtype: 'portefeuille',
    rol: 'eigenaar',
    pand: [
      gemetenPand({ id: pandId, aantal: 2, min: 74, max: 86 }),
      gemetenPand({ id: pandId, aantal: 2, min: 74, max: 86 }), // hetzelfde pand, twee keer aangedragen
    ],
    verblijfsobject: [
      gemetenVbo({ id: 'VBO-BOVEN', pandId, m2: 86 }),
      gemetenVbo({ id: 'VBO-BENEDEN', pandId, m2: 74 }),
    ],
  };

  test('vier aangedragen pandverwijzingen leveren één pand', () => {
    const u = bepaalToerekening(invoer);
    toetsVorm(u, 'portefeuille met één pand');
    assert.equal(u.panden.length, 1);
    assert.deepEqual(u.dak.panden, [pandId]);
    assert.equal(u.dak.dubbel_overgeslagen, 3, 'twee pandgegevens en twee adressen: drie keer hetzelfde pand opnieuw');
    assert.equal(u.potentieel.sommeren, false, 'één pand is geen som');
  });

  test('het dak wordt niet twee keer opgeteld', () => {
    const u = bepaalToerekening(invoer);
    /* 800,4 m² dak → 0,6 × 800,4 × 0,21 = 100,9 kWp; bij 1.083 kWh per kWp
       (PVGIS v5_3, zuid, 35°) is dat 109.275 kWh. Eén dak, dus één keer. */
    const som = somPotentieel(u, { [pandId]: { kwp: 100.9, kwh: 109275 } });
    assert.equal(som.toonbaar, true);
    assert.equal(som.kwp, 100.9);
    assert.notEqual(som.kwp, 201.8, 'het dak van dit pand mag niet per adres meetellen');
    assert.deepEqual(som.panden_meegeteld, [pandId]);
  });

  test('het oppervlak telt per verblijfsobject, elk object één keer', () => {
    const u = bepaalToerekening(invoer);
    assert.equal(u.oppervlak.magToerekenen, true);
    assert.equal(u.oppervlak.basis, BASIS.VERBLIJFSOBJECT);
    assert.equal(u.oppervlak.m2, 160, '86 + 74, en niet 86 + 74 + 86 + 74');
    assert.equal(u.oppervlak.volledig, true);
  });

  test('hetzelfde verblijfsobject twee keer aangedragen telt één keer', () => {
    const u = bepaalToerekening({
      ...invoer,
      verblijfsobject: [
        gemetenVbo({ id: 'VBO-BOVEN', pandId, m2: 86 }),
        gemetenVbo({ id: 'VBO-BOVEN', pandId, m2: 86 }),
      ],
    });
    assert.equal(u.oppervlak.m2, 86);
  });

  test('een verblijfsobject ZONDER identificatie wordt niet opgeteld', () => {
    /* Zonder identificatie is dubbeling niet te toetsen: dit kan twee keer
       hetzelfde object zijn. Een som die dat niet kan uitsluiten, drukken wij
       niet af. */
    const u = bepaalToerekening({
      ...invoer,
      verblijfsobject: [
        gemetenVbo({ id: null, pandId, m2: 86 }),
        gemetenVbo({ id: null, pandId, m2: 86 }),
      ],
    });
    assert.equal(u.oppervlak.magToerekenen, false);
    assert.equal(u.oppervlak.m2, null);
    assert.match(u.oppervlak.waarom, /niet op dubbeling/);
  });

  test('twee van de veertig eenheden leveren GEEN dak', () => {
    /* Hier zou de dubbele toerekening in de portefeuille binnenkomen: de
       corporatie krijgt het hele complexdak in haar overzicht én de VvE krijgt
       hetzelfde dak in haar rapportage. */
    const u = bepaalToerekening({
      vastgoedtype: 'corporatiebezit',
      rol: 'corporatie',
      pand: gemetenPand({ id: 'PAND-40', aantal: 40, min: 62, max: 118 }),
      verblijfsobject: [
        gemetenVbo({ id: 'VBO-1', pandId: 'PAND-40', m2: 86 }),
        gemetenVbo({ id: 'VBO-2', pandId: 'PAND-40', m2: 74 }),
      ],
    });
    assert.equal(u.dak.magToerekenen, false);
    assert.deepEqual(u.dak.panden, []);
    assert.deepEqual(u.potentieel.panden_met_besluit, ['PAND-40']);
    assert.match(u.panden[0].waarom, /2 van de 40/);
    assert.equal(somPotentieel(u, { 'PAND-40': { kwp: 100.9, kwh: 109275 } }).toonbaar, false,
      'een dak dat niet aan deze entiteit toehoort, mag ook niet in haar som verschijnen');
  });

  test('een pand dat alleen via adressen binnenkomt zonder bekend aantal levert geen dak', () => {
    const u = bepaalToerekening({
      vastgoedtype: 'portefeuille',
      verblijfsobject: [gemetenVbo({ id: 'VBO-1', pandId: 'PAND-ONBEKEND', m2: 86 })],
    });
    assert.equal(u.dak.magToerekenen, false);
    assert.match(u.panden[0].waarom, /geen aantal verblijfsobjecten/);
  });
});

/* ======================================================================
   REGEL 6 — meerdere panden: het potentieel is de SOM, elk pand één keer.
   ====================================================================== */
describe('regel 6 · een winkelcentrum met meerdere panden', () => {
  const winkelcentrum = {
    vastgoedtype: 'winkelcentrum',
    rol: 'eigenaar',
    pand: [
      gemetenPand({ id: 'PAND-A', aantal: 1, min: 1741, max: 1741 }),
      gemetenPand({ id: 'PAND-B', aantal: 3, min: 120, max: 400 }),
      gemetenPand({ id: 'PAND-C', aantal: 1, min: 220, max: 220 }),
      gemetenPand({ id: 'PAND-C', aantal: 1, min: 220, max: 220 }), // dubbel aangedragen
    ],
  };
  /* Per pand het dakpotentieel. PAND-A is Utrechtseweg 310: 800,4 m² dak →
     0,6 × 800,4 × 0,21 = 100,9 kWp → 109.275 kWh bij 1.083 kWh per kWp. De
     twee andere panden zijn synthetisch, en hun kWp is zo gekozen dat de som in
     binaire floats uitloopt: gemeten in node 24 geeft 100,9 + 30 + 12,3 de
     waarde 143,20000000000002. */
  const perPand = {
    'PAND-A': { kwp: 100.9, kwh: 109275 },
    'PAND-B': { kwp: 30.0, kwh: 32490 },
    'PAND-C': { kwp: 12.3, kwh: 13321 },
  };

  test('drie panden, vier keer aangedragen, drie keer geteld', () => {
    const u = bepaalToerekening(winkelcentrum);
    toetsVorm(u, 'winkelcentrum');
    assert.deepEqual(u.dak.panden, ['PAND-A', 'PAND-B', 'PAND-C']);
    assert.equal(u.dak.dubbel_overgeslagen, 1);
    assert.equal(u.dak.aan, AAN.PANDEN);
    assert.equal(u.potentieel.sommeren, true);
  });

  test('het potentieel is de som over de panden, elk pand één keer', () => {
    const som = somPotentieel(bepaalToerekening(winkelcentrum), perPand);
    assert.equal(som.toonbaar, true);
    assert.equal(som.volledig, true);
    assert.equal(som.kwp, 143.2);
    assert.equal(som.kwh, 155086);
    /* De afronding staat ná de optelling en dat is geen cosmetica: ongerond
       levert deze som 143,20000000000002, en dat getal zou zo in een rapport
       terechtkomen. */
    assert.notEqual(100.9 + 30.0 + 12.3, 143.2);
  });

  test('een waarde voor een pand BUITEN de toerekening telt niet mee', () => {
    const som = somPotentieel(bepaalToerekening(winkelcentrum), {
      ...perPand,
      'PAND-VREEMD': { kwp: 900, kwh: 974700 },
    });
    assert.equal(som.kwp, 143.2, 'een vreemd pand mag het totaal niet opblazen');
    assert.deepEqual(som.genegeerd, ['PAND-VREEMD']);
  });

  test('een pand zonder waarde wordt gemeld en niet geschat', () => {
    const som = somPotentieel(bepaalToerekening(winkelcentrum), {
      'PAND-A': perPand['PAND-A'],
      'PAND-B': perPand['PAND-B'],
    });
    assert.equal(som.toonbaar, true);
    assert.equal(som.volledig, false);
    assert.deepEqual(som.panden_zonder_waarde, ['PAND-C']);
    assert.equal(som.kwp, 130.9, '100,9 + 30 en geen gemiddelde voor het derde pand');
    assert.match(som.waarom, /niet geschat/);
  });

  test('een negatieve opbrengst is een storing en telt niet mee', () => {
    /* Gemeten in fase 1: een stub met een negatieve E_y gaf een negatieve
       jaaropbrengst in een klantdocument, met EINDOORDEEL PASS. */
    const som = somPotentieel(bepaalToerekening(winkelcentrum), {
      ...perPand,
      'PAND-C': { kwp: -12.3, kwh: -13321 },
    });
    assert.deepEqual(som.panden_zonder_waarde, ['PAND-C']);
    assert.equal(som.kwp, 130.9);
    assert.equal(som.volledig, false);
  });

  test('zonder enige waarde is de som niet toonbaar en ook geen nul', () => {
    const som = somPotentieel(bepaalToerekening(winkelcentrum), {});
    assert.equal(som.toonbaar, false);
    assert.equal(som.kwp, null, 'nul kWp zou een gemeten nul suggereren');
    assert.equal(som.kwh, null);
  });

  test('een geweigerde toerekening levert geen som', () => {
    const geweigerd = bepaalToerekening({
      pand: gemetenPand({ id: 'PAND-COMPLEX', aantal: 48 }),
      verblijfsobject: gemetenVbo({ id: 'VBO-4A20', pandId: 'PAND-COMPLEX', m2: 86 }),
      vastgoedtype: 'appartement',
    });
    /* Het potentieel hoort hier bij het PAND en mag getoond worden, maar wie het
       als "van deze eenheid" optelt, krijgt het pand precies één keer terug —
       niet per bewoner. */
    const som = somPotentieel(geweigerd, { 'PAND-COMPLEX': { kwp: 100.9, kwh: 109275 } });
    assert.equal(som.toonbaar, true);
    assert.deepEqual(som.panden_meegeteld, ['PAND-COMPLEX']);
    assert.equal(somPotentieel(
      bepaalToerekening({ pand: onbekend('geen pand'), vastgoedtype: 'bedrijfspand' }),
      { 'PAND-A': { kwp: 100.9, kwh: 109275 } },
    ).toonbaar, false, 'zonder pandidentiteit is er niets om op te tellen');
  });
});

/* ======================================================================
   REGEL 7 — een rol die niet over het dak beschikt, krijgt een besluitstap.
   ====================================================================== */
describe('regel 7 · de rol bepaalt de besluitstap, niet de getallen', () => {
  const bedrijfspand = {
    vastgoedtype: 'bedrijfspand',
    pand: gemetenPand({ id: 'PAND-UTRECHTSEWEG', aantal: 1, min: 1741, max: 1741 }),
    verblijfsobject: gemetenVbo({ id: 'VBO-UTRECHTSEWEG', pandId: 'PAND-UTRECHTSEWEG', m2: 1741 }),
  };

  test('een eigenaar beslist zelf: geen extra stap', () => {
    const u = bepaalToerekening({ ...bedrijfspand, rol: 'eigenaar' });
    assert.equal(u.potentieel.magToerekenen, true);
    assert.equal(u.potentieel.besluit, null);
  });

  for (const rol of ['beheerder', 'bewoner', 'ondernemer', 'parkmanager']) {
    test(`een ${rol} ziet het potentieel WEL, met een expliciete besluitstap`, () => {
      const u = bepaalToerekening({ ...bedrijfspand, rol });
      assert.equal(u.potentieel.magToerekenen, true, 'het potentieel wordt niet verzwegen');
      assert.equal(u.potentieel.besluit.nodig, true);
      assert.equal(u.potentieel.besluit.beschikt_over_dak, false);
      assert.equal(u.potentieel.besluit.rol, rol);
      assert.ok(u.potentieel.besluit.stap.length > 40, 'de stap moet een leesbare vervolgstap zijn');
    });
  }

  test('de rol verandert de toerekening van dak en oppervlak NIET', () => {
    const vanEigenaar = bepaalToerekening({ ...bedrijfspand, rol: 'eigenaar' });
    const vanBeheerder = bepaalToerekening({ ...bedrijfspand, rol: 'beheerder' });
    assert.equal(vanEigenaar.dak.magToerekenen, vanBeheerder.dak.magToerekenen);
    assert.deepEqual(vanEigenaar.dak.panden, vanBeheerder.dak.panden);
    assert.equal(vanEigenaar.oppervlak.m2, vanBeheerder.oppervlak.m2);
    assert.equal(vanEigenaar.oppervlak.m2, 1741);
  });

  test('een ontbrekende rol levert GEEN beschikking over het dak', () => {
    const u = bepaalToerekening(bedrijfspand);
    assert.equal(u.potentieel.besluit.nodig, true);
    assert.match(u.potentieel.besluit.stap, /rol van de aanvrager is niet opgegeven/);
  });

  test('een rol die niet in het register staat, is geen rol', () => {
    /* Een typefout mag geen bevoegdheid worden. */
    const u = bepaalToerekening({ ...bedrijfspand, rol: 'eignaar' });
    assert.equal(u.rol, 'eignaar');
    assert.equal(u.potentieel.besluit.nodig, true);
    assert.equal(u.potentieel.besluit.beschikt_over_dak, false);
  });
});

/* ======================================================================
   WAT ER VERDER NIET DOOR MAG
   ====================================================================== */
describe('invoer die geen uitkomst mag opleveren', () => {
  test('een onbekend vastgoedtype weigert alle drie', () => {
    const u = bepaalToerekening({
      pand: gemetenPand({ id: 'PAND-A', aantal: 1, min: 1741, max: 1741 }),
      vastgoedtype: 'loods',
    });
    toetsVorm(u, 'onbekend type');
    assert.equal(u.dak.magToerekenen, false);
    assert.equal(u.oppervlak.magToerekenen, false);
    assert.equal(u.potentieel.magToerekenen, false);
    assert.match(u.dak.waarom, /geen vastgoedtype uit het contract/);
  });

  test('geen vastgoedtype weigert ook — er is dan geen entiteit', () => {
    const u = bepaalToerekening({});
    assert.equal(u.dak.magToerekenen, false);
    assert.equal(u.entiteit, null);
  });

  test('een verblijfsobject in een ANDER pand breekt de hele toerekening af', () => {
    /* Gemeten geval: een woning van 198 m² met twee bouwlagen kreeg een
       grondvlak van 8,2 m² omdat het adres aan het verkeerde van twee naburige
       panden hing — 1,0 kWp en 995 kWh in een klantdocument. Wijken de twee
       identiteiten af, dan is elke toerekening fout, ook de voorzichtige. */
    const u = bepaalToerekening({
      pand: gemetenPand({ id: 'PAND-LINKS', aantal: 1, min: 198, max: 198 }),
      verblijfsobject: gemetenVbo({ id: 'VBO-198', pandId: 'PAND-RECHTS', m2: 198 }),
      vastgoedtype: 'bedrijfspand',
      rol: 'eigenaar',
    });
    toetsVorm(u, 'identiteitsbreuk');
    assert.equal(u.dak.magToerekenen, false);
    assert.equal(u.oppervlak.magToerekenen, false);
    assert.equal(u.potentieel.magToerekenen, false);
    assert.match(u.dak.waarom, /ander pand/);
  });

  test('twee panden onder een individueel type: geen stille keuze', () => {
    const u = bepaalToerekening({
      pand: [
        gemetenPand({ id: 'PAND-A', aantal: 1, min: 1741, max: 1741 }),
        gemetenPand({ id: 'PAND-B', aantal: 1, min: 220, max: 220 }),
      ],
      vastgoedtype: 'bedrijfspand',
    });
    assert.equal(u.dak.magToerekenen, false);
    assert.match(u.dak.waarom, /gaat over één pand/);
    assert.equal(u.potentieel.magToerekenen, false);
  });

  test('een bedrijfspand zonder pandgegeven krijgt geen dak op grond van het adres', () => {
    const u = bepaalToerekening({
      adres: adresMetTreffers(1),
      pand: onbekend('de BAG kent geen pand met identificatie X'),
      vastgoedtype: 'bedrijfspand',
    });
    assert.equal(u.dak.magToerekenen, false);
    assert.equal(u.oppervlak.magToerekenen, false);
    assert.match(u.dak.waarom, /Zonder pandidentiteit/);
  });

  test('een gebiedsrapportage rekent nooit een dak aan het gebied toe', () => {
    const u = bepaalToerekening({
      vastgoedtype: 'bedrijventerrein',
      rol: 'parkmanager',
      pand: [
        gemetenPand({ id: 'PAND-A', aantal: 1, min: 1741, max: 1741 }),
        gemetenPand({ id: 'PAND-B', aantal: 3, min: 120, max: 400 }),
      ],
    });
    toetsVorm(u, 'bedrijventerrein');
    assert.equal(u.dak.magToerekenen, false);
    assert.equal(u.oppervlak.magToerekenen, false, 'een gebiedsoppervlak is geen som van BAG-banden');
    assert.equal(u.potentieel.magToerekenen, true);
    assert.equal(u.potentieel.aan, AAN.GEBIED);
    assert.equal(u.potentieel.sommeren, true);
    assert.equal(u.potentieel.besluit.nodig, true, 'de panden van een terrein hebben verschillende eigenaren');
  });

  test('een gebied zonder pandenlijst levert geen potentieel', () => {
    const u = bepaalToerekening({ vastgoedtype: 'gebied', rol: 'gemeente' });
    assert.equal(u.potentieel.magToerekenen, false);
    assert.match(u.potentieel.waarom, /zonder pandenlijst/i);
  });

  test('een lege portefeuille levert geen dak en geen som', () => {
    const u = bepaalToerekening({ vastgoedtype: 'portefeuille', rol: 'eigenaar' });
    toetsVorm(u, 'lege portefeuille');
    assert.equal(u.dak.magToerekenen, false);
    assert.match(u.dak.waarom, /geen pand aangedragen/);
    assert.equal(somPotentieel(u, { 'PAND-A': { kwp: 100.9, kwh: 109275 } }).toonbaar, false);
  });

  test('somPotentieel zonder toerekening weigert in plaats van nul te tellen', () => {
    assert.equal(somPotentieel(null, {}).toonbaar, false);
    assert.equal(somPotentieel(undefined, { 'PAND-A': { kwp: 100.9 } }).kwp, null);
  });
});

/* ======================================================================
   ELK VASTGOEDTYPE LEVERT EEN UITKOMST MET EEN REDEN
   ====================================================================== */
describe('alle twaalf vastgoedtypen leveren een geldige vorm', () => {
  for (const type of Object.keys(VASTGOEDTYPEN)) {
    test(`${type} levert drie beslissingen met een reden`, () => {
      const u = bepaalToerekening({
        vastgoedtype: type,
        rol: 'eigenaar',
        adres: adresMetTreffers(20),
        pand: gemetenPand({ id: 'PAND-A', aantal: 1, min: 1741, max: 1741 }),
        verblijfsobject: gemetenVbo({ id: 'VBO-A', pandId: 'PAND-A', m2: 1741 }),
      });
      toetsVorm(u, type);
      assert.equal(u.entiteit, VASTGOEDTYPEN[type].entiteit);
      assert.equal(u.collectief, VASTGOEDTYPEN[type].collectief);
      /* Een weigering moet een reden hebben; een toerekening moet zeggen waaraan. */
      if (u.dak.magToerekenen) assert.ok(u.dak.aan, `${type}: toegerekend aan niets`);
      if (u.potentieel.magToerekenen) assert.ok(u.potentieel.panden.length > 0 || u.potentieel.panden_met_besluit.length > 0);
    });
  }
});
