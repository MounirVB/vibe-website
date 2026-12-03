/* ============================================================================
   BRONPLICHT (L4) EN DE NAVOLGBARE EIGEN METING (L5) — TESTS
   ----------------------------------------------------------------------------
   WAT HIER WORDT VASTGEPIND. Een onafhankelijke beoordelaar maakte een
   rapportobject met één GEREED-module, `bronnen: []` en vijf verzonnen
   getallen. Taalpoort PASS, licentiepoort "PASS (0 bronnen)", lekpoort PASS.
   Nul bronnen was het GEMAKKELIJKSTE pad door de poort, want L1, L2 en L3
   toetsen uitsluitend bronnen die GENOEMD worden.

   De vorm van de reparatie bestond al, twee keer, en beide keren niet aan de
   klantrapportkant:

     scripts/authority/producten/licentiepoort.mjs  "een informatieproduct
       zonder bronopgave is geen product maar een bewering"
     scripts/seo/lib/commerciele-intentie.mjs       een sectie met een
       meetwaarde moet in diezelfde sectie een zichtbare bron dragen

   L4 is die regel voor een klantrapport: een blok dat een FEITELIJKE WAARDE
   draagt, moet een bron kunnen bereiken.

   L5 hoort erbij omdat L4 anders met een onderstreepsleutel te omzeilen is.
   Een bron die GEEN post in RECHTEN heeft, mag alleen als EIGEN METING van een
   pagina meedoen, en dan moet de URL én de ophaaldatum in het document staan
   dat de klant leest.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { toetsLicenties, gebruikteBronnen, sleutelVoor, BRONSLEUTEL } from '../licentiepoort.mjs';
import { RECHTEN } from '../bronnen.mjs';
import { MODULESTATUS } from '../modules.mjs';

/* Een document dat elke credit draagt, zodat L3 niet meeruist. */
const ALLE_CREDITS = Object.values(RECHTEN)
  .map((r) => r.credit_print || r.credit).filter(Boolean).join(' · ');

const rapportMet = (mod) => ({ status: 'GEREED', modules: [mod] });
const codes = (u) => u.bevindingen.map((b) => b.code);

describe('L4 · een feitelijke waarde zonder bron is een bevinding', () => {
  test('vijf verzonnen kerncijfers met bronnen: [] komen er NIET door', () => {
    const u = toetsLicenties(rapportMet({
      naam: 'Wat dit pand kan opleveren', sleutel: 'potentieel', status: MODULESTATUS.GEREED,
      blokken: [{
        soort: 'kenmerken',
        regels: [
          { label: 'Dakoppervlak', waarde: '4.200 m²' },
          { label: 'Aantal zonnepanelen', waarde: '480 stuks' },
          { label: 'Jaaropbrengst', waarde: '182.000 kWh' },
          { label: 'Aansluitwaarde', waarde: '630 kVA' },
          { label: 'Terugverdientijd', waarde: '6,4 jaar' },
        ],
      }],
      bronnen: [],
    }), ALLE_CREDITS);
    assert.equal(u.ok, false, 'de poort gaf PASS op vijf getallen zonder enige bron');
    assert.ok(codes(u).includes('L4'), JSON.stringify(u.bevindingen));
    const b = u.bevindingen.find((x) => x.code === 'L4');
    assert.match(b.waar, /potentieel\.blok0/, 'L4 noemt de vindplaats niet');
  });

  test('een tabelrij is een waarde — ook zonder bronveld per rij', () => {
    const u = toetsLicenties(rapportMet({
      sleutel: 'infrastructuur', status: MODULESTATUS.GEREED,
      blokken: [{
        soort: 'tabel', kop: 'Aantoonbaar van toepassing in dit gebied',
        kolommen: ['Transportvorm', 'Status'],
        rijen: [['Blokstroom — Stedin', 'voorwaardelijk beschikbaar']],
      }],
      bronnen: [],
    }), ALLE_CREDITS);
    assert.ok(codes(u).includes('L4'), JSON.stringify(u.bevindingen));
  });

  test('een kpi-waarde is een waarde', () => {
    const u = toetsLicenties(rapportMet({
      sleutel: 'samenvatting', status: MODULESTATUS.GEREED,
      blokken: [{ soort: 'kpi', kpis: [{ label: 'Panelen', waarde: '480' }] }],
      bronnen: [],
    }), ALLE_CREDITS);
    assert.ok(codes(u).includes('L4'), JSON.stringify(u.bevindingen));
  });

  test('een rekenstap met een getal is een waarde', () => {
    const u = toetsLicenties(rapportMet({
      sleutel: 'financieel', status: MODULESTATUS.GEREED,
      blokken: [{ soort: 'rekenstap', stappen: [{ wat: 'Investering', getal: '240.000' }] }],
      bronnen: [],
    }), ALLE_CREDITS);
    assert.ok(codes(u).includes('L4'), JSON.stringify(u.bevindingen));
  });

  test('een bron op de MODULE dekt een tabel die zelf geen bronveld heeft', () => {
    const u = toetsLicenties(rapportMet({
      sleutel: 'infrastructuur', status: MODULESTATUS.GEREED,
      blokken: [{ soort: 'tabel', kolommen: ['A'], rijen: [['x']] }],
      bronnen: ['Eigen projectregister'],
    }), ALLE_CREDITS);
    assert.ok(!codes(u).includes('L4'), JSON.stringify(u.bevindingen));
  });

  test('een bron op de REGEL dekt die regel, ook zonder m.bronnen', () => {
    const u = toetsLicenties(rapportMet({
      sleutel: 'gebouwkenmerken', status: MODULESTATUS.GEREED,
      blokken: [{ soort: 'kenmerken', regels: [{ label: 'Bouwjaar', waarde: '1998', bron: '3DBAG' }] }],
      bronnen: [],
    }), `${ALLE_CREDITS} ${RECHTEN.drie_d_bag.credit_print}`);
    assert.ok(!codes(u).includes('L4'), JSON.stringify(u.bevindingen));
  });

  test('ÉÉN regel zonder bron in een blok waarvan de rest er wel een heeft, vuurt ook', () => {
    /* Dit is de vorm waarmee een verzonnen getal het gemakkelijkst binnenkomt:
       tussen vier regels die hun bron wél dragen. */
    const u = toetsLicenties(rapportMet({
      sleutel: 'gebouwkenmerken', status: MODULESTATUS.GEREED,
      blokken: [{
        soort: 'kenmerken',
        regels: [
          { label: 'Bouwjaar', waarde: '1998', bron: '3DBAG' },
          { label: 'Jaaropbrengst', waarde: '182.000 kWh' },
        ],
      }],
      bronnen: [],
    }), `${ALLE_CREDITS} ${RECHTEN.drie_d_bag.credit_print}`);
    const b = u.bevindingen.find((x) => x.code === 'L4');
    assert.ok(b, JSON.stringify(u.bevindingen));
    assert.match(b.waar, /Jaaropbrengst/, 'L4 wijst de regel zonder bron niet aan');
  });

  test('een LEGE bron, een null-bron en een bron van witruimte zijn GEEN bron', () => {
    for (const bron of ['', null, undefined, '   ']) {
      const u = toetsLicenties(rapportMet({
        sleutel: 'proef', status: MODULESTATUS.GEREED,
        blokken: [{ soort: 'kenmerken', regels: [{ label: 'Label', waarde: 'C', bron }] }],
        bronnen: [],
      }), ALLE_CREDITS);
      assert.ok(codes(u).includes('L4'), `bron=${JSON.stringify(bron)} viel stil weg`);
    }
  });

  test('m.bronnen met uitsluitend lege strings dekt niets', () => {
    const u = toetsLicenties(rapportMet({
      sleutel: 'proef', status: MODULESTATUS.GEREED,
      blokken: [{ soort: 'tabel', kolommen: ['A'], rijen: [['x']] }],
      bronnen: ['', null, '  '],
    }), ALLE_CREDITS);
    assert.ok(codes(u).includes('L4'), JSON.stringify(u.bevindingen));
  });

  test('een blok ZONDER waarde — een voorbehoud — vuurt niet', () => {
    /* Dit is optie 3 en optie 2 van de bron- en bewijskeuze: laat de onbewezen
       claim weg, of toon een expliciete onzekerheid. Beide dragen geen waarde
       en hoeven dus geen bron. Zou L4 hier vuren, dan dwong de poort een bron
       af voor een zin die niets beweert — en dan wordt hij uitgezet. */
    const u = toetsLicenties(rapportMet({
      sleutel: 'dak', status: MODULESTATUS.GEREED,
      blokken: [{
        soort: 'voorbehoud', kop: 'Wij hebben het dakoppervlak niet vastgesteld',
        tekst: 'Zonder een meting van het dak doen wij hier geen uitspraak over.',
      }],
      bronnen: [],
    }), ALLE_CREDITS);
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('een regel met een LEEG waardeveld is geen waarde', () => {
    const u = toetsLicenties(rapportMet({
      sleutel: 'proef', status: MODULESTATUS.GEREED,
      blokken: [{ soort: 'kenmerken', regels: [{ label: 'Label', waarde: '' }, { label: 'Tweede', waarde: null }] }],
      bronnen: [],
    }), ALLE_CREDITS);
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('een eigen berekening is een geldige bron voor L4', () => {
    const u = toetsLicenties(rapportMet({
      sleutel: 'financieel', status: MODULESTATUS.GEREED,
      blokken: [{ soort: 'rekenstap', stappen: [{ wat: 'Opbrengst', getal: '1', bron: 'berekend uit de stappen hierboven' }] }],
      bronnen: [],
    }), ALLE_CREDITS);
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });
});

describe('L4 · een status die geen waarde belooft, maakt de blokken niet onzichtbaar', () => {
  test('status LEEG met een GEVULD blok wordt wél getoetst', () => {
    const u = toetsLicenties(rapportMet({
      sleutel: 'initiatieven', status: MODULESTATUS.LEEG, waarom: 'Wij hebben hier niets gevonden.',
      blokken: [{ soort: 'kenmerken', regels: [{ label: 'Label', waarde: 'C', bron: 'EP-Online' }] }],
      bronnen: ['EP-Online'],
    }), ALLE_CREDITS);
    assert.equal(u.ok, false, 'een LEEG-module met een gevuld blok kwam er stil door');
    assert.ok(codes(u).includes('L2'), JSON.stringify(u.bevindingen));
  });

  test('status GEWEIGERD met een GEVULD blok wordt wél getoetst', () => {
    const u = toetsLicenties(rapportMet({
      sleutel: 'dak', status: MODULESTATUS.GEWEIGERD, waarom: 'Geen gebruiksrecht.',
      blokken: [{ soort: 'tabel', kolommen: ['A'], rijen: [['4.200 m²']] }],
      bronnen: [],
    }), ALLE_CREDITS);
    assert.ok(codes(u).includes('L4'), JSON.stringify(u.bevindingen));
  });

  test('een module die werkelijk LEEG is, noemt zijn bron zonder bevinding', () => {
    /* De naam van die bron staat wél in het klantdocument (render.mjs vult de
       tabel "Gebruikte bronnen" uit `m.bronnen`, zonder naar de status te
       kijken), dus hij gaat door L1: een onbekende naam blijft een bevinding.
       L2 draait niet, want er is geen waarde gepubliceerd. */
    const goed = toetsLicenties(rapportMet({
      sleutel: 'praktijkcases', status: MODULESTATUS.LEEG, waarom: 'Geen case in de buurt.',
      blokken: [], bronnen: ['Eigen projectregister'],
    }), ALLE_CREDITS);
    assert.equal(goed.ok, true, JSON.stringify(goed.bevindingen));

    const onbekend = toetsLicenties(rapportMet({
      sleutel: 'praktijkcases', status: MODULESTATUS.LEEG, waarom: 'Geen case in de buurt.',
      blokken: [], bronnen: ['Kadaster Koopsommenregister'],
    }), ALLE_CREDITS);
    assert.ok(codes(onbekend).includes('L1'), JSON.stringify(onbekend.bevindingen));
  });
});

describe('een rekenstap met een bron en zonder getal valt niet weg', () => {
  test('een tekststap met een verboden bron wordt afgekeurd', () => {
    const u = toetsLicenties(rapportMet({
      sleutel: 'proef', status: MODULESTATUS.GEREED,
      blokken: [{ soort: 'rekenstap', stappen: [{ wat: 'Het label is C volgens EP-Online', bron: 'EP-Online' }] }],
      bronnen: [],
    }), ALLE_CREDITS);
    assert.ok(codes(u).includes('L2'), JSON.stringify(u.bevindingen));
  });

  test('gebruikteBronnen telt een stap met bron, met of zonder getal', () => {
    const g = gebruikteBronnen(rapportMet({
      sleutel: 'proef', status: MODULESTATUS.GEREED,
      blokken: [{ soort: 'rekenstap', stappen: [{ wat: 'A', bron: 'PVGIS' }, { wat: 'B', getal: 2, bron: 'PVGIS' }, { wat: 'C' }] }],
      bronnen: [],
    }));
    assert.equal(g.length, 2, JSON.stringify(g));
  });
});

describe('L5 · een eigen meting is alleen navolgbaar met URL en datum IN het document', () => {
  const URL = 'https://www.stedin.net/zakelijk/energietransitie/beschikbare-netcapaciteit/flexoplossingen/transportrechten';
  const naam = `Eigen meting van de pagina ${URL} (opgehaald 2026-11-30)`;
  const mod = {
    sleutel: 'infrastructuur', status: MODULESTATUS.GEREED,
    blokken: [{ soort: 'tabel', kolommen: ['Vorm', 'Status'], rijen: [['Blokstroom — Stedin', 'voorwaardelijk beschikbaar']] }],
    bronnen: [naam],
  };

  test('de sleutel bestaat en wijst naar een eigen meting, niet naar een registerlicentie', () => {
    assert.equal(sleutelVoor(naam), '_gemeten_pagina');
  });

  test('een eigen meting mag NOOIT op de licentie van het netbeheerderregister vallen', () => {
    /* Dit is de mis-toeschrijving waar de Authority-kant bij naam voor
       waarschuwt: `/netbeheerder/i` zou een naam met dat woord op
       `netbeheerder_register` laten vallen, en dan stond de licentie van de
       GEBIEDENafleiding onder de voorwaarden van een netbeheerderpagina. */
    assert.notEqual(sleutelVoor(naam), 'netbeheerder_register');
    const metWoord = `Eigen meting van de pagina ${URL} door de netbeheerder (opgehaald 2026-11-30)`;
    assert.equal(sleutelVoor(metWoord), '_gemeten_pagina',
      'de eigen-metingregel moet VÓÓR de netbeheerderregel staan');
  });

  test('met de URL en de datum in het document slaagt de poort', () => {
    const u = toetsLicenties(rapportMet(mod), `${ALLE_CREDITS} <p>Gemeten op ${URL} op 2026-11-30.</p>`);
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('zonder de URL in het document faalt L5', () => {
    const u = toetsLicenties(rapportMet(mod), `${ALLE_CREDITS} <p>Gemeten op 2026-11-30.</p>`);
    assert.ok(codes(u).includes('L5'), JSON.stringify(u.bevindingen));
  });

  test('zonder de ophaaldatum in het document faalt L5', () => {
    const u = toetsLicenties(rapportMet(mod), `${ALLE_CREDITS} <p>Zie ${URL}.</p>`);
    assert.ok(codes(u).includes('L5'), JSON.stringify(u.bevindingen));
  });

  test('een eigen meting zonder URL in de NAAM is geen eigen meting', () => {
    /* Anders is "Eigen meting van de pagina van Stedin" een vrijbrief. */
    assert.equal(sleutelVoor('Eigen meting van de pagina van Stedin'), null);
    const u = toetsLicenties(rapportMet({ ...mod, bronnen: ['Eigen meting van de pagina van Stedin'] }), ALLE_CREDITS);
    assert.ok(codes(u).includes('L1'), JSON.stringify(u.bevindingen));
  });

  test('een naam met TWEE pagina\'s wordt op beide nagegaan', () => {
    const tweede = 'https://www.liander.nl/grootzakelijk/energietransitie/transportovereenkomsten';
    const naamTwee = `Eigen meting van de pagina ${URL} (opgehaald 2026-11-30), `
      + `${tweede} (opgehaald 2026-11-29)`;
    const twee = rapportMet({ ...mod, bronnen: [naamTwee] });
    const heel = toetsLicenties(twee,
      `${ALLE_CREDITS} <p>${URL} 2026-11-30 ${tweede} 2026-11-29</p>`);
    assert.equal(heel.ok, true, JSON.stringify(heel.bevindingen));

    const half = toetsLicenties(twee, `${ALLE_CREDITS} <p>${URL} 2026-11-30</p>`);
    assert.ok(codes(half).includes('L5'), 'de tweede pagina reisde gratis mee');
  });

  test('zonder document draait L5 niet, net als L3', () => {
    const u = toetsLicenties(rapportMet(mod), null);
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });
});

describe('de volgorde van BRONSLEUTEL is betekenis en wordt hier vastgepind', () => {
  test('EP-Online met (RVO) erachter blijft EP-Online', () => {
    /* GEMETEN VAL. `/\\brvo\\b|sprila/i` stond VÓÓR `/ep-online/i`, en de eigen
       canonieke naam in deze repo is 'EP-Online (RVO) — energielabels'
       (scripts/rapport/integratiebeheer.mjs). Een bron met
       `klantrapport: false` werd daardoor gelezen als een bron met
       `klantrapport: true` zodra haar naam 'RVO' bevatte. */
    assert.equal(sleutelVoor('EP-Online (RVO)'), 'ep_online');
    assert.equal(sleutelVoor('EP-Online (RVO) — energielabels'), 'ep_online');
    assert.equal(sleutelVoor('Energielabel via EP-Online (RVO, gesloten licentie)'), 'ep_online');
    assert.equal(RECHTEN.ep_online.klantrapport, false,
      'deze toets heeft alleen zin zolang ep_online op klantrapport: false staat');
  });

  test('een RVO-subsidiebron zonder EP-Online blijft rvo_subsidies', () => {
    assert.equal(sleutelVoor('RVO — SPRILA'), 'rvo_subsidies');
    assert.equal(sleutelVoor('Subsidiebedragen: RVO'), 'rvo_subsidies');
  });

  test('een registernaam met "door u opgegeven" erachter blijft het REGISTER', () => {
    /* De onderstreepsleutels staan achteraan, en dat is de reden dat een
       registerwaarde zich niet achter gebruikersinvoer kan verstoppen. Die
       volgorde staat hier vast zodat een herschikking hem niet opent. */
    assert.equal(sleutelVoor('EP-Online, door u opgegeven'), 'ep_online');
    assert.equal(sleutelVoor('3DBAG, door u opgegeven'), 'drie_d_bag');
    assert.equal(sleutelVoor('door u opgegeven'), '_gebruiker');
    const i = (s) => BRONSLEUTEL.findIndex(([, k]) => k === s);
    assert.ok(i('_gebruiker') > i('ep_online'), '_gebruiker staat vóór een registerpatroon');
    assert.ok(i('_eigen') > i('drie_d_bag'), '_eigen staat vóór een registerpatroon');
  });
});
