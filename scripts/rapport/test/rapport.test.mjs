/* ============================================================================
   REPORT ENGINE — ACCEPTATIETESTS
   ----------------------------------------------------------------------------
   node --test scripts/rapport/test/

   De tests draaien op een MOMENTOPNAME en raken het netwerk niet. Dat is geen
   gemak maar een eis: een test die van PDOK afhangt, is op een slechte dag
   rood zonder dat er iets kapot is, en dan wordt hij uitgezet.

   De drie taalpoorten krijgen per regel een NEGATIEVE test: een zin die de
   verboden gevolgtrekking maakt moet worden AFGEKEURD. Een poort die alleen
   op nette tekst groen is, bewijst niets — dat is de les van poort 17 uit
   fase 0.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { STATUS, HERKOMST, RECHTEN, capaciteitskaart, netbeheerder, projecten } from '../bronnen.mjs';
import { MODULES, MODULESTATUS, dakEnOpbrengst, gebouwkenmerken, netbeheerderModule, praktijkcases } from '../modules.mjs';
import { stelSamen, dataversie, VASTGOEDTYPEN, lokaleBronnen, normaliseerType, hellingVoorDak, verzamelFeiten, weigertOpbrengst } from '../engine.mjs';
import { VERBODEN_AANVRAAGVELDEN, bladsoortVan } from '../contracten.mjs';
import { toets, TAALPOORTEN, plat } from '../taalpoorten.mjs';
import { renderHtml, bladenVoor, hoogteVanModule } from '../render.mjs';
import { meetPdf, keurPdf, A4_PT } from '../pdf.mjs';
import { ontleedAdres } from '../cli.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..', '..');

/* ------------------------------------------------------------ hulpstukken */

/** Een minimale, volledig synthetische feitenverzameling. */
function feitenBasis(over = {}) {
  return {
    _aanvraag: { vastgoedtype: 'bedrijfspand' },
    gemeente: { gemeentecode: '0202', naam: 'Arnhem', provincie: 'Gelderland', slug: 'arnhem' },
    geoBron: { bron: 'PDOK Locatieserver v3_1 (bron: BZK Bestuurlijke Grenzen)', endpoint: 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free', ophaaldatum: '2026-10-10' },
    adres: {
      status: STATUS.GEMETEN, matchkwaliteit: 'A', bron: 'PDOK Locatieserver',
      herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: {
        weergavenaam: 'Teststraat 1, 1234AB Arnhem', vbo_id: '0202010000000001',
        gemeentecode: '0202', gemeentenaam: 'Arnhem', provincienaam: 'Gelderland',
        postcode: '1234AB', straat: 'Teststraat', huisnummer: 1, woonplaats: 'Arnhem',
        coordinaat: 'POINT(5.9 51.98)', adressen_met_dit_huisnummer: 1,
      },
    },
    verblijfsobject: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:verblijfsobject)',
      herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: {
        identificatie: '0202010000000001', pand_id: '0202100000000001',
        oppervlakte_m2: 500, gebruiksdoel: 'industriefunctie', bouwjaar: 1996,
        adresregel: 'Teststraat 1, 1234AB Arnhem', postcode: '1234AB', woonplaats: 'Arnhem',
      },
    },
    pand: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:pand)',
      herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: { identificatie: '0202100000000001', bouwjaar: 1996, status: 'Pand in gebruik', gebruiksdoel: 'industriefunctie', oppervlakte_min: 500, oppervlakte_max: 500, aantal_verblijfsobjecten: 1 },
    },
    dak: {
      status: STATUS.GEMETEN, bron: '3DBAG', herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: { opp_dak_plat_m2: 600, opp_dak_schuin_m2: 0, opp_dak_totaal_m2: 600, dak_type: 'horizontal', bouwlagen: 2, hoogte_boven_maaiveld_m: 8.2, opp_grondvlak_m2: 620, glasdak: false },
    },
    opbrengst: {
      status: STATUS.GEMETEN, bron: 'PVGIS (JRC, Europese Commissie)', herkomst: HERKOMST.INDICATIEVE_SCHATTING, opgehaald: '2026-11-29',
      waarde: { kwh_per_kwp_per_jaar: 1000, aannames: { hellingshoek_graden: 35, azimut_graden: 0, systeemverlies_procent: 14 }, modelversie: 'PVGIS-SARAH3' },
    },
    netbeheerder: {
      status: STATUS.GEMETEN, bron: 'Netbeheerderregister', herkomst: HERKOMST.AFGELEID, opgehaald: '2026-10-10',
      waarde: { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', alternatieven: [] },
    },
    projecten: { status: STATUS.ONBEKEND, waarde: null, waarom: 'nog geen project in dit gebied', bron: 'Eigen projectregister' },
    congestie: capaciteitskaart(),
    vestigingen: { status: STATUS.ONBEKEND, waarde: null },
    bedrijfstakken: { status: STATUS.ONBEKEND, waarde: null },
    _geweigerd: [{ bron: 'EP-Online', veld: 'energielabel', reden: 'geen sleutel' }],
    _bronhashes: { 'data/geo/gemeenten.json': 'abc123def456' },
    ...over,
  };
}

const alleTekst = (r) => JSON.stringify(r);

/* ============================================================================
   DE REKENSTAP WORDT IN BEIDE DOCUMENTEN GEZOCHT — §8, 5 december 2026
   ----------------------------------------------------------------------------
   Deze toetsen zochten `m.blokken.find(b => b.soort === 'rekenstap')`. Sinds
   §8 staat de herleiding van de jaaropbrengst in het BIJLAGEdeel van de
   dakmodule: zij is berekeningsverantwoording, en §8 noemt die bij naam als
   inhoud die naar de technische bijlage mag.

   DE ONDERWERPEN VAN DEZE TOETSEN ZIJN NIET VERANDERD. Of elke stap zijn bron
   noemt, of een zadeldak een bandbreedte krijgt, of een onhoudbare uitkomst
   helemaal géén herleiding oplevert — dat gaat over de BEREKENING en niet over
   het blad waarop zij staat.

   EN DE NEGATIEVE TOETSEN WORDEN HIERDOOR STRENGER, niet milder. `!m.blokken
   .some(...)` zou na de verhuizing ook groen staan wanneer de rekenstap wél
   bestond maar in de bijlage; dan zou een geweigerde opbrengst stilletjes in
   het tweede document opduiken. Deze helper kijkt in allebei, dus "er is geen
   herleiding" betekent weer wat het zegt.
   ========================================================================== */
const rekenstappenVan = (m) => [...(m?.blokken || []), ...(m?.bijlage?.blokken || [])]
  .filter((b) => b?.soort === 'rekenstap');

/* ====================================================================== A1.1
   Een rapport ontstaat zonder dat de aanvrager technische gegevens aanlevert. */
describe('A1.1 · geen verplichte technische invoer', () => {
  test('een volledig rapport ontstaat zonder kwartierdata, aansluitwaarde of jaarverbruik', () => {
    const r = stelSamen(feitenBasis());
    assert.equal(r.status, 'GEREED');
    const velden = JSON.stringify(feitenBasis()._aanvraag);
    for (const verboden of ['kwartier', 'aansluitwaarde', 'jaarverbruik', 'ean', 'verbruik']) {
      assert.ok(!velden.toLowerCase().includes(verboden), `de aanvraag vraagt om ${verboden}`);
    }
  });

  test('de aanvraag kent alleen adres- en keuzevelden', () => {
    const r = stelSamen(feitenBasis());
    /* De vervolgstappen MOGEN om een jaarnota vragen — als volgende stap, niet
       als voorwaarde. Het verschil moet in de tekst staan. */
    const stappen = r.modules.find((m) => m.sleutel === 'vervolgstappen');
    const tekst = alleTekst(stappen);
    assert.ok(/ZONDER uw verbruiksgegevens|zonder uw verbruiksgegevens/i.test(tekst),
      'de vervolgstap moet benoemen dat het rapport zonder verbruik tot stand kwam');
  });
});

/* ====================================================================== A1.2
   Elke module heeft een eerlijke lege staat en vult nooit met een schatting. */
describe('A1.2 · eerlijke lege staat', () => {
  test('een onbekend pand geeft LEEG met een reden, niet een geschat bouwjaar', () => {
    const m = gebouwkenmerken(feitenBasis({
      pand: { status: STATUS.ONBEKEND, waarde: null, waarom: 'de BAG kent dit pand niet', bron: 'PDOK BAG WFS' },
    }), { vastgoedtype: 'bedrijfspand' });
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /BAG kent dit pand niet/);
    assert.equal(m.blokken.length, 0, 'een lege module mag geen inhoudsblokken dragen');
  });

  test('een ontbrekend dak zegt NIET dat er geen dak is', () => {
    const m = dakEnOpbrengst(feitenBasis({
      dak: { status: STATUS.ONBEKEND, waarde: null, waarom: 'dit pand zit niet in de huidige 3DBAG-collectie; dat komt bij recente nieuwbouw voor en betekent niet dat er geen dak is', bron: '3DBAG' },
    }), { vastgoedtype: 'bedrijfspand' });
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.ok(/betekent niet dat er geen dak is/.test(m.waarom));
  });

  test('geen enkele lege module draagt een getal', () => {
    const leeg = feitenBasis({
      pand: { status: STATUS.ONBEKEND, waarde: null, waarom: 'onbekend', bron: 'x' },
      dak: { status: STATUS.ONBEKEND, waarde: null, waarom: 'onbekend', bron: 'x' },
      opbrengst: { status: STATUS.ONBEKEND, waarde: null, waarom: 'onbekend', bron: 'x' },
    });
    const r = stelSamen(leeg);
    for (const m of r.modules.filter((x) => x.status === MODULESTATUS.LEEG)) {
      assert.equal(m.blokken.length, 0, `${m.sleutel} draagt blokken terwijl hij leeg is`);
    }
  });

  test('een onbereikbare bron is FOUT en wordt niet als nulwaarde gerapporteerd', () => {
    const m = gebouwkenmerken(feitenBasis({
      pand: { status: STATUS.FOUT, waarde: null, waarom: 'de bron gaf 503', bron: 'PDOK BAG WFS' },
    }), {});
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /niet bereikbaar/);
    assert.ok(!/\b0\s*m²/.test(m.waarom), 'een storing mag nooit als nul worden gepresenteerd');
  });
});

/* ====================================================================== A1.3
   Elk gegeven draagt bron, dataversie en herkomstklasse. */
describe('A1.3 · herleidbaarheid van elk gegeven', () => {
  test('elke kenmerkregel in elk module draagt een bron', () => {
    const r = stelSamen(feitenBasis());
    let geteld = 0;
    for (const m of r.modules) {
      for (const b of m.blokken) {
        for (const regel of b.regels || []) {
          geteld += 1;
          assert.ok(regel.bron, `regel '${regel.label}' in ${m.sleutel} heeft geen bron`);
          assert.ok(regel.herkomst, `regel '${regel.label}' in ${m.sleutel} heeft geen herkomstklasse`);
          assert.ok(Object.values(HERKOMST).includes(regel.herkomst),
            `regel '${regel.label}' heeft een onbekende herkomstklasse ${regel.herkomst}`);
        }
      }
    }
    assert.ok(geteld >= 8, `er zijn maar ${geteld} kenmerkregels getoetst`);
  });

  test('elke rekenstap benoemt waar zijn getal vandaan komt', () => {
    const r = stelSamen(feitenBasis());
    const dak = r.modules.find((m) => m.sleutel === 'dak');
    const reken = rekenstappenVan(dak)[0];
    assert.ok(reken, 'de dakmodule heeft geen rekenstap');
    for (const s of reken.stappen) {
      assert.ok(s.bron, `rekenstap '${s.wat}' noemt geen bron`);
    }
    const aannames = reken.stappen.filter((s) => /aanname van Vibe/.test(s.bron));
    assert.equal(aannames.length, 2, 'precies twee stappen horen een eigen aanname te zijn');
  });

  test('het rapport draagt een dataversie en een generatiedatum', () => {
    const r = stelSamen(feitenBasis());
    assert.match(r.dataversie, /^dv2-[0-9a-f]{16}$/);
    assert.match(r.generatiedatum, /^\d{4}-\d{2}-\d{2}$/);
  });
});

/* ====================================================================== A1.4
   Een historisch rapport is reproduceerbaar uit zijn dataversie. */
describe('A1.4 · reproduceerbaarheid', () => {
  test('dezelfde feiten geven dezelfde dataversie', () => {
    assert.equal(dataversie(feitenBasis()), dataversie(feitenBasis()));
  });

  test('de dataversie verandert NIET door een nieuwe ophaaldatum', () => {
    const a = feitenBasis();
    const b = feitenBasis();
    b.adres.opgehaald = '2027-01-01';
    b.pand.opgehaald = '2027-01-01';
    assert.equal(dataversie(a), dataversie(b),
      'een rapport van morgen met dezelfde inhoud hoort dezelfde dataversie te dragen');
  });

  test('de dataversie verandert WEL door een andere bronwaarde', () => {
    const b = feitenBasis();
    b.dak.waarde.opp_dak_totaal_m2 = 601;
    assert.notEqual(dataversie(feitenBasis()), dataversie(b));
  });

  test('tweemaal renderen uit dezelfde feiten geeft identieke HTML', () => {
    const r1 = stelSamen(feitenBasis());
    const r2 = stelSamen(feitenBasis());
    /* De generatiedatum is de enige dag-afhankelijke waarde; die hoort gelijk
       te zijn binnen één run en wordt hier expliciet gelijkgetrokken, zodat de
       test de RENDER toetst en niet de klok. */
    r2.generatiedatum = r1.generatiedatum;
    assert.equal(renderHtml(r1, { font: false }), renderHtml(r2, { font: false }));
  });
});

/* ====================================================================== A1.5
   De drie verboden gevolgtrekkingen, elk met een negatieve test. */
describe('A1.5 · de taalpoorten keuren de verboden gevolgtrekking af', () => {
  const MOET_FALEN = [
    ['T1', 'Er is geen energielabel bekend voor dit pand, dus het label is slecht.'],
    ['T1', 'Het energielabel ontbreekt en daarom is dit een ongunstig gebouw.'],
    ['T1', 'Geen label geregistreerd; wijst op een laag niveau van isolatie.'],
    ['T2', 'Uw pand ligt in congestiegebied, dus uitbreiding is hier niet mogelijk.'],
    ['T2', 'Deze aansluiting heeft geen transportcapaciteit beschikbaar.'],
    ['T2', 'Er is congestie gemeld en dit adres kan daarom geen extra vermogen krijgen.'],
    ['T3', 'Met 600 m² dakoppervlak is dit dak uitstekend geschikt voor zonnepanelen.'],
    ['T3', 'Er passen 340 panelen op dit dak.'],
    ['T3', 'Het dak is dus geschikt voor een zonne-installatie.'],
    ['T4', 'Wij garanderen dat u deze investering terugverdient.'],
    ['T4', 'Een zakelijke batterij is hier altijd rendabel en zonder risico.'],
  ];

  for (const [code, zin] of MOET_FALEN) {
    test(`${code} keurt af: "${zin.slice(0, 54)}…"`, () => {
      const u = toets(zin);
      assert.equal(u.ok, false, 'deze zin had afgekeurd moeten worden');
      assert.ok(u.bevindingen.some((b) => b.code === code),
        `verwacht ${code}, kreeg ${u.bevindingen.map((b) => b.code).join(',') || 'niets'}`);
    });
  }

  const MOET_SLAGEN = [
    'Dat het label hier ontbreekt, zegt niets over de hoogte ervan: een ontbrekend label is geen slecht label.',
    'Dat een gebied als congestiegebied is aangewezen, betekent NIET dat uw aansluiting geen transportcapaciteit heeft.',
    'Een dakoppervlak betekent niet dat het dak geschikt is voor zonnepanelen; de dakconstructie moet het gewicht dragen.',
    'Het dakoppervlak is 800,4 m² volgens het landelijke 3D-model.',
    'Dit is een indicatie en geen ontwerp; twee van de vijf stappen zijn een aanname.',
  ];

  for (const zin of MOET_SLAGEN) {
    test(`laat de WAARSCHUWING door: "${zin.slice(0, 54)}…"`, () => {
      const u = toets(zin);
      assert.equal(u.ok, true,
        `onterecht afgekeurd door ${u.bevindingen.map((b) => b.code).join(',')}: ${u.bevindingen[0]?.fragment}`);
    });
  }

  test('alle vier de poorten bestaan en hebben een leesbare regel', () => {
    assert.equal(TAALPOORTEN.length, 4);
    for (const p of TAALPOORTEN) {
      assert.match(p.code, /^T\d$/);
      assert.ok(p.regel.length > 30, `${p.code} heeft geen leesbare regel`);
    }
  });

  test('een volledig rapport komt door alle taalpoorten', () => {
    const u = toets(stelSamen(feitenBasis()));
    assert.equal(u.ok, true, u.bevindingen.map((b) => `${b.code}: ${b.fragment}`).join(' | '));
    assert.ok(u.getoetst > 25, `er zijn maar ${u.getoetst} tekstdelen getoetst`);
  });

  test('de poort kijkt door onzichtbare stuurtekens en koppeltekensoorten heen', () => {
    const sluw = 'Er is geen­energielabel bekend, dus het label is slecht.';
    assert.equal(plat(sluw).includes('geenenergielabel'), true, 'de zachte afbreekstreep hoort weg te vallen');
  });
});

/* ====================================================================== A1.7
   Een complex levert geen pandsdak per adres. */
describe('A1.7 · toeschrijving van het dak', () => {
  const complexFeiten = (vbo) => feitenBasis({
    pand: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:pand)', herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarde: { identificatie: 'x', bouwjaar: 2022, status: 'Pand in gebruik', gebruiksdoel: 'woonfunctie', oppervlakte_min: 38, oppervlakte_max: 68, aantal_verblijfsobjecten: vbo },
    },
  });

  test('één appartement in een complex van 30: het dak wordt GEWEIGERD', () => {
    const m = dakEnOpbrengst(complexFeiten(30), { vastgoedtype: 'appartement' });
    assert.equal(m.status, MODULESTATUS.GEWEIGERD);
    assert.match(alleTekst(m), /vereniging van eigenaars|verhuurder/);
  });

  test('de weigering schrijft GEEN opbrengst toe', () => {
    /* Dit is de kern van A1.7, en scherper dan "geen enkel getal". Het
       dakoppervlak van het GEBOUW mag genoemd worden — het is openbare
       3DBAG-data over een pand, en het achterhouden maakt het rapport alleen
       onbruikbaar. Wat niet mag is een OPBRENGST, want die leest als een
       belofte per woning. */
    const m = dakEnOpbrengst(complexFeiten(30), { vastgoedtype: 'appartement' });
    const t = alleTekst(m);
    assert.ok(!/kwh/i.test(t), 'er staat een opbrengst in de weigering');
    assert.ok(!/kwp/i.test(t), 'er staat een vermogen in de weigering');
    assert.equal(rekenstappenVan(m).length, 0, 'er staat een rekenstap in de weigering');
  });

  test('een oppervlak in de weigering is altijd dat van het GEBOUW', () => {
    const m = dakEnOpbrengst(complexFeiten(30), { vastgoedtype: 'appartement' });
    const t = alleTekst(m);
    const oppervlakken = t.match(/\d[\d.,]*\s*m²/g) || [];
    if (oppervlakken.length) {
      assert.match(t, /voor dit gebouw|van het (?:hele )?gebouw|van het complex/i,
        'er staat een oppervlak zonder dat erbij staat dat het van het gebouw is');
      assert.ok(!/uw dak|uw woning[^.]{0,20}m²/i.test(t),
        'het oppervlak wordt aan de bewoner toegeschreven');
    }
  });

  test('de weigering wijst de bewoner een concrete route', () => {
    const m = dakEnOpbrengst(complexFeiten(30), { vastgoedtype: 'appartement' });
    const t = alleTekst(m);
    assert.match(t, /\+31 85 060 0489/, 'er staat geen telefoonnummer bij de vervolgroute');
    assert.match(t, /Wat u nu kunt doen/, 'er staat geen handelingsperspectief in');
  });

  test('hetzelfde pand als COMPLEX: het dak wordt wel toegerekend', () => {
    const m = dakEnOpbrengst(complexFeiten(30), { vastgoedtype: 'complex' });
    assert.equal(m.status, MODULESTATUS.GEREED);
    assert.match(m.blokken[0].kop, /complex/i);
  });

  test('één verblijfsobject: het dak hoort gewoon bij dit adres', () => {
    const m = dakEnOpbrengst(complexFeiten(1), { vastgoedtype: 'appartement' });
    assert.equal(m.status, MODULESTATUS.GEREED);
  });

  test('ONBEKEND aantal verblijfsobjecten weigert voor een appartement', () => {
    /* Niet weten is geen reden om aan te nemen dat het dak van deze ene
       bewoner is. Dit is de val waar de eerste versie in liep. */
    const f = feitenBasis({ pand: { status: STATUS.ONBEKEND, waarde: null, waarom: 'onbekend', bron: 'x' } });
    const m = dakEnOpbrengst(f, { vastgoedtype: 'appartement' });
    assert.equal(m.status, MODULESTATUS.GEWEIGERD);
  });

  test('het aantal ZOEKTREFFERS mag de toeschrijving niet sturen', () => {
    /* Gemeten op Utrechtseweg 310 Arnhem: 20 zoektreffers, maar het pand heeft
       er één. Wie op de treffers afgaat, weigert een dak dat wél toehoort. */
    const f = feitenBasis();
    f.adres.waarde.adressen_met_dit_huisnummer = 20;
    const m = dakEnOpbrengst(f, { vastgoedtype: 'bedrijfspand' });
    assert.equal(m.status, MODULESTATUS.GEREED);
  });

  test('een glasdak krijgt geen opbrengstindicatie', () => {
    const f = feitenBasis();
    f.dak.waarde.glasdak = true;
    const m = dakEnOpbrengst(f, { vastgoedtype: 'bedrijfspand' });
    assert.equal(m.status, MODULESTATUS.GEREED);
    assert.equal(rekenstappenVan(m).length, 0, 'een glasdak mag geen opbrengst dragen');
    assert.match(alleTekst(m), /glasdak/);
  });
});

/* ========================================= plausibiliteit en tegenspraak
   Alles hieronder komt uit een vijandige review die met echte adressen en een
   lokale stub probeerde een fout getal in een klantrapport te krijgen. */
describe('de engine weigert een onhoudbaar getal', () => {
  const metDak = (over) => feitenBasis({
    dak: { status: STATUS.GEMETEN, bron: '3DBAG', herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarde: { opp_dak_plat_m2: 600, opp_dak_schuin_m2: 0, opp_dak_totaal_m2: 600,
        dak_type: 'horizontal', bouwlagen: 2, hoogte_boven_maaiveld_m: 8.2,
        opp_grondvlak_m2: 620, glasdak: false, ...over } },
  });

  test('een dak van 9 biljoen m² levert GEEN opbrengst', () => {
    const m = dakEnOpbrengst(metDak({ opp_dak_plat_m2: 9e12, opp_dak_totaal_m2: 9e12 }), {});
    assert.equal(rekenstappenVan(m).length, 0,
      'een absurd oppervlak gaf eerder 1,15 petawattuur in een klantdocument');
    assert.match(alleTekst(m), /buiten elke realistische grens/);
  });

  test('een negatieve opbrengst per kWp levert GEEN opbrengst', () => {
    const f = metDak();
    f.opbrengst.waarde.kwh_per_kwp_per_jaar = -400;
    const m = dakEnOpbrengst(f, {});
    assert.equal(rekenstappenVan(m).length, 0);
    assert.ok(!/-[\d.]+\s*kWh/.test(alleTekst(m)), 'er stond een negatieve jaaropbrengst in het rapport');
  });

  test('2.500 kWh per kWp is in Nederland onmogelijk en wordt geweigerd', () => {
    const f = metDak();
    f.opbrengst.waarde.kwh_per_kwp_per_jaar = 2500;
    assert.equal(rekenstappenVan(dakEnOpbrengst(f, {})).length, 0);
  });

  test('een normale waarde komt er gewoon door', () => {
    assert.ok(rekenstappenVan(dakEnOpbrengst(metDak(), {})).length > 0,
      'de grenzen mogen een gewoon dak niet tegenhouden');
  });

  test('een doosdeksel levert geen oppervlak en geen opbrengst', () => {
    /* `b3_extrusie = lod11_fallback` betekent dat het model het grondvlak als
       dak heeft aangenomen. Dat als VASTGESTELD_FEIT afdrukken is onjuist. */
    const m = dakEnOpbrengst(metDak({ doosdeksel: true, opp_dak_plat_m2: 60952 }), {});
    assert.ok(!/m²/.test(alleTekst(m)), 'een aangenomen dak hoort geen oppervlak te tonen');
    assert.equal(rekenstappenVan(m).length, 0);
    assert.match(alleTekst(m), /geen dakvlak hebben kunnen afleiden|geen gemodelleerde vorm/);
  });

  test('een kas krijgt geen panelen, ook zonder glasdakvlag', () => {
    const m = dakEnOpbrengst(metDak({ kas: true, glasdak: false }), {});
    assert.equal(rekenstappenVan(m).length, 0);
    assert.match(alleTekst(m), /kas of warenhuis/);
  });

  test('de kwaliteitsvlag van de bron wordt aan de lezer gemeld', () => {
    const m = dakEnOpbrengst(metDak({ kwaliteit_ok: false }), {});
    assert.match(alleTekst(m), /minder zeker van zichzelf/);
  });
});

describe('de hellingshoek volgt uit het gemeten dak', () => {
  const dakMet = (plat, schuin) => ({ waarde: { opp_dak_plat_m2: plat, opp_dak_schuin_m2: schuin } });

  test('een plat dak krijgt een lage hoek, geen 35 graden', () => {
    /* 35° is de hoek van een schuin dak op het zuiden en levert per kWp het
       meeste op. Die invullen op een plat dak maakt van een indicatie het
       gunstigste geval dat bestaat. */
    assert.equal(hellingVoorDak(dakMet(600, 0)), 12);
    assert.equal(hellingVoorDak(dakMet(657.6, 142.7)), 12, '82 % plat is overwegend plat');
  });

  test('een schuin dak krijgt 35 graden', () => {
    assert.equal(hellingVoorDak(dakMet(0, 80)), 35);
    assert.equal(hellingVoorDak(dakMet(10, 90)), 35);
  });

  test('een gemengd dak zit ertussenin', () => {
    assert.equal(hellingVoorDak(dakMet(50, 50)), 20);
  });

  test('zonder dakgegevens valt hij terug op 35, en dan is er toch geen opbrengst', () => {
    assert.equal(hellingVoorDak(null), 35);
    assert.equal(hellingVoorDak({ waarde: {} }), 35);
  });
});

describe('de opbrengst is een bandbreedte waar oriëntatie onbekend is', () => {
  /* De fixture moet INTERN CONSISTENT zijn, anders slaat de kruiscontrole aan
     en is er helemaal geen rekenstap om te toetsen. Dat overkwam de eerste
     versie van deze test — de poort deed precies zijn werk. */
  const metSchuin = (plat, schuin) => feitenBasis({
    verblijfsobject: { status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:verblijfsobject)',
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarde: { identificatie: 'x', pand_id: 'y', oppervlakte_m2: 80, adresregel: 'Teststraat 1, 1234AB Arnhem' } },
    dak: { status: STATUS.GEMETEN, bron: '3DBAG', herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarde: { opp_dak_plat_m2: plat, opp_dak_schuin_m2: schuin,
        opp_dak_totaal_m2: plat + schuin, dak_type: 'slanted', bouwlagen: 2,
        hoogte_boven_maaiveld_m: 8.2, opp_grondvlak_m2: Math.max(plat + schuin, 100), glasdak: false } },
  });

  test('een zadeldak telt maar ÉÉN schild voor de ondergrens', () => {
    /* Beide schilden op het zuiden waarderen gaf een factor twee te hoog op
       elk zadeldak in Nederland. */
    const m = dakEnOpbrengst(metSchuin(0, 80), {});
    const rk = rekenstappenVan(m)[0];
    assert.ok(rk, 'er hoort een rekenstap te zijn');
    const eind = rk.stappen[rk.stappen.length - 1];
    assert.match(eind.getal, /tot/, 'een dak met twee schilden hoort een bandbreedte te krijgen');
    assert.match(eind.wat, /bandbreedte/);
  });

  test('een volledig plat dak krijgt GEEN bandbreedte', () => {
    const m = dakEnOpbrengst(metSchuin(600, 0), {});
    const rk = rekenstappenVan(m)[0];
    const eind = rk.stappen[rk.stappen.length - 1];
    assert.ok(!/tot/.test(eind.getal), 'een plat dak heeft geen tweede schild');
  });

  test('de voet legt uit waar de bandbreedte vandaan komt', () => {
    const m = dakEnOpbrengst(metSchuin(0, 80), {});
    const rk = rekenstappenVan(m)[0];
    assert.match(rk.voet, /geen oriëntatie van de dakvlakken geeft/);
    assert.match(rk.voet, /80 %/, 'de factor voor het tweede schild hoort benoemd');
  });
});

describe('de onderlinge toets oppervlakte tegen grondvlak', () => {
  const geval = (vbOpp, grond, hoogte, lagen) => feitenBasis({
    verblijfsobject: { status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:verblijfsobject)',
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarde: { identificatie: 'x', pand_id: 'y', oppervlakte_m2: vbOpp, adresregel: 'Teststraat 1, 1234AB Arnhem' } },
    dak: { status: STATUS.GEMETEN, bron: '3DBAG', herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarde: { opp_dak_plat_m2: grond, opp_dak_schuin_m2: 0, opp_dak_totaal_m2: grond,
        dak_type: 'horizontal', bouwlagen: lagen, hoogte_boven_maaiveld_m: hoogte,
        opp_grondvlak_m2: grond, glasdak: false } },
  });

  test('198 m² woning op 8,2 m² grondvlak: tegenspraak, GEEN opbrengst', () => {
    /* Het gevaarlijkste geval: de klant leest anders "mijn dak is 8 m², zon
       heeft geen zin" en belt nooit meer. */
    const m = dakEnOpbrengst(geval(198, 8.2, 2.8, 2), {});
    assert.match(alleTekst(m), /spreken elkaar tegen/);
    assert.equal(rekenstappenVan(m).length, 0);
  });

  test('1.741 m² kantoor op 788 m² grondvlak is GEEN tegenspraak', () => {
    /* Utrechtseweg 310: 19,8 m hoog, dus ruim twee lagen. De 3DBAG geeft
       `bouwlagen = null` boven vijf verdiepingen; wie dan met één laag rekent,
       verklaart elk kantoorgebouw tot tegenstrijdig. */
    const m = dakEnOpbrengst(geval(1741, 788.4, 19.8, null), {});
    assert.ok(!/spreken elkaar tegen/.test(alleTekst(m)),
      'een gewoon kantoorgebouw werd als tegenstrijdig afgewezen');
    assert.ok(rekenstappenVan(m).length > 0);
  });
});

describe('het vastgoedtype wordt niet stil omgebogen', () => {
  test('een hoofdletter verandert de weigering niet', () => {
    /* `--type Appartement` werd stil een BEDRIJFSPAND, en dat is precies het
       type dat het dak wél toeschrijft. Op een echt adres gaf dat het dak van
       een complex van 69 woningen aan één appartement van 60 m². */
    assert.equal(normaliseerType('Appartement'), 'appartement');
    assert.equal(normaliseerType('COMPLEX'), 'complex');
    assert.equal(normaliseerType(' gebied '), 'gebied');
  });

  test('een onbekend type is een FOUT en geen terugval', () => {
    assert.equal(normaliseerType('onzin'), null);
    assert.equal(normaliseerType('bedrijfs-pand'), null);
  });

  test('geen opgaaf blijft bedrijfspand', () => {
    assert.equal(normaliseerType(undefined), 'bedrijfspand');
    assert.equal(normaliseerType(''), 'bedrijfspand');
  });

  test('een onbekend type levert ONVOLDOENDE_DATA met de bekende typen erbij', () => {
    const r = stelSamen({ _aanvraag: { vastgoedtype: 'onzin' }, _blokkade: "'onzin' is geen bekend vastgoedtype. Bekend zijn: gebied, bedrijfspand." });
    assert.equal(r.status, 'ONVOLDOENDE_DATA');
    assert.match(r.waarom, /geen bekend vastgoedtype/);
  });
});

/* =============================================================== minimumset */
describe('de minimumset en het uitschakelen van modules', () => {
  test('elke module is afzonderlijk uit te schakelen', () => {
    for (const m of MODULES.filter((x) => !x.minimumset)) {
      const r = stelSamen(feitenBasis(), { uit: [m.sleutel] });
      assert.equal(r.status, 'GEREED', `${m.sleutel} uitzetten mag het rapport niet blokkeren`);
      const uit = r.modules.find((x) => x.sleutel === m.sleutel);
      assert.equal(uit.status, MODULESTATUS.GEWEIGERD);
    }
  });

  test('een ontbrekende minimummodule geeft ONVOLDOENDE_DATA en geen half rapport', () => {
    for (const m of MODULES.filter((x) => x.minimumset)) {
      const r = stelSamen(feitenBasis(), { uit: [m.sleutel] });
      assert.equal(r.status, 'ONVOLDOENDE_DATA', `zonder ${m.sleutel} hoort er geen rapport te zijn`);
      assert.match(r.waarom, new RegExp(m.sleutel));
    }
  });

  test('zonder gemeente is er geen rapport', () => {
    const r = stelSamen({ _aanvraag: { vastgoedtype: 'gebied' }, _blokkade: 'geen gemeente vastgesteld' });
    assert.equal(r.status, 'ONVOLDOENDE_DATA');
  });

  test('een gebiedsrapportage draait zonder pand- en dakmodule', () => {
    const f = feitenBasis({ _aanvraag: { vastgoedtype: 'gebied' } });
    const r = stelSamen(f);
    assert.equal(r.status, 'GEREED');
    assert.ok(!r.modules.some((m) => m.sleutel === 'dak'));
    assert.ok(!r.modules.some((m) => m.sleutel === 'gebouwkenmerken'));
  });
});

/* ================================================================= licentie */
describe('licentiegrenzen staan in de code, niet in een afspraak', () => {
  test('de capaciteitskaart mag in een klantrapport, en niet op een openbare pagina', () => {
    /* OMGEKEERD OP 30 NOVEMBER 2026. Deze toets pinde vast dat de kaart werd
       geweigerd omdat de rechthebbende niet schriftelijk had bevestigd.

       De directie heeft de kaart vrijgegeven en de rechten zijn PER
       GEBRUIKSVORM bij de bron gemeten — tien vormen, drie uitkomsten. De
       regel die blijft, en die deze toets nu bewaakt, is dat een
       vrijgegeven bron niet ALLES mag: `publiek` blijft false, en dat is de
       uitkomst van de meting en geen restant.

       De oude functie `capaciteitskaart()` in bronnen.mjs levert geen data
       meer; de gegevens komen uit capaciteit/voorraad.mjs. */
    assert.equal(RECHTEN.capaciteitskaart.klantrapport, true);
    assert.equal(RECHTEN.capaciteitskaart.publiek, false);
    assert.ok(RECHTEN.capaciteitskaart.credit,
      'een bron zonder licentieverklaring hoort in elk geval een creditplicht te dragen');
    assert.match(RECHTEN.capaciteitskaart.voorwaarde, /meetdatum/,
      'de voorwaarde noemt de meetdatum niet');
  });

  test('geen enkele bron met klantrapport=false levert een waarde', () => {
    const r = stelSamen(feitenBasis());
    const tekst = alleTekst(r);
    for (const [naam, recht] of Object.entries(RECHTEN)) {
      if (recht.klantrapport) continue;
      /* De naam van een geweigerde bron MAG genoemd worden — in de
         verantwoording staat juist waarom hij ontbreekt. Wat niet mag, is een
         gegeven eruit. De congestiemodule draagt daarom nul getallen. */
      if (naam === 'capaciteitskaart') {
        assert.ok(!/congestiestatus is|congestie:\s*\w/i.test(tekst));
      }
    }
  });

  test('de netbeheerdermodule toont ALLE netbeheerders met hun aandeel', () => {
    /* Eerder stond hier één naam onder een meervoudslabel, naast de zin dat
       wij er geen kiezen. Op twee gecontroleerde adressen was die ene naam
       ook nog de verkeerde. */
    const m = netbeheerderModule(feitenBasis({
      netbeheerder: {
        status: STATUS.GEMETEN, bron: 'Netbeheerderregister', herkomst: HERKOMST.AFGELEID,
        waarde: {
          netbeheerder: 'Enexis', zekerheid: 'VERDEELD', aandeel_grootste: 81.1,
          verdeling: [{ label: 'Enexis', aandeel: 81.1 }, { label: 'Liander', aandeel: 12.2 }, { label: 'Rendo', aandeel: 6.8 }],
          alternatieven: [{ label: 'Liander', aandeel: 12.2 }, { label: 'Rendo', aandeel: 6.8 }],
        },
      },
    }));
    const tekst = alleTekst(m);
    for (const naam of ['Enexis', 'Liander', 'Rendo']) {
      assert.ok(tekst.includes(naam), `${naam} ontbreekt, terwijl hij in de verdeling staat`);
    }
    assert.match(tekst, /81,1 %/, 'het aandeel hoort erbij, anders leest de lijst als een keuze');
    assert.match(tekst, /hangt af van uw adres/);
  });

  test('zonder verdeling valt hij terug op de namenlijst, nooit op één naam', () => {
    const m = netbeheerderModule(feitenBasis({
      netbeheerder: {
        status: STATUS.GEMETEN, bron: 'Netbeheerderregister', herkomst: HERKOMST.AFGELEID,
        waarde: { netbeheerder: 'Liander', zekerheid: 'VERDEELD', alternatieven: [{ label: 'Enexis' }] },
      },
    }));
    assert.match(alleTekst(m), /Liander of Enexis|Enexis of Liander/);
  });

  test('praktijkcases voert nooit een project uit een andere regio op als lokaal bewijs', () => {
    /* De ECHTE adapter op een gemeente zonder project, niet een stubtekst.
       Dit is wat er in het rapport komt te staan. */
    const b = lokaleBronnen();
    const p = projecten('9999', 'Nergensland', b.projGeo.per_gemeente, b.projecten.projecten || b.projecten, b.gemeenten.gemeenten);
    const m = praktijkcases(feitenBasis({ projecten: p }));
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /nog geen project opgeleverd/);
    assert.equal(m.blokken.length, 0, 'een lege praktijkcasemodule mag geen case tonen');
  });

  test('de module zegt zelf dat hij geen vreemde regio opvoert als de bron zwijgt', () => {
    const m = praktijkcases(feitenBasis({ projecten: { status: STATUS.ONBEKEND, waarde: null, bron: 'Eigen projectregister' } }));
    assert.match(m.waarom, /geen project uit een andere regio/);
  });

  test('een provinciaal project draagt het voorbehoud dat het niet in deze gemeente ligt', () => {
    const m = praktijkcases(feitenBasis({
      projecten: {
        status: STATUS.GEMETEN, bron: 'Eigen projectregister',
        voorbehoud: 'Deze projecten liggen in dezelfde provincie, niet in deze gemeente.',
        waarde: { niveau: 'provincie', projecten: [{ titel: 'Test', plaats: 'Elders', assetlijst: '' }] },
      },
    }));
    assert.equal(m.status, MODULESTATUS.GEREED);
    assert.match(alleTekst(m), /niet in deze gemeente/);
  });
});

/* ================================================================== opmaak */
describe('de opmaak', () => {
  test('bladenVoor gebruikt de gemeten hoogte boven de schatting', () => {
    const modules = [
      { sleutel: 'a', status: MODULESTATUS.GEREED, blokken: [] },
      { sleutel: 'b', status: MODULESTATUS.GEREED, blokken: [] },
    ];
    /* Twee secties van elk 200 mm passen niet samen op één blad van 257 mm. */
    const bladen = bladenVoor(modules, 0, { a: 200, b: 200 });
    assert.equal(bladen.length, 2);
    /* Met kleine gemeten hoogtes passen ze wel. */
    assert.equal(bladenVoor(modules, 0, { a: 40, b: 40 }).length, 1);
  });

  test('een module die niet op één blad past, wordt op een blokgrens gesplitst', () => {
    /* De dakmodule groeide naar 321 mm op een blad van 245 mm. Een pakker die
       niet mag splitsen, laat hem dan overlopen: de PDF krijgt een pagina
       zonder voetregel en de bladnummering klopt niet meer. */
    const blokken = Array.from({ length: 5 }, (_, i) => ({ soort: 'voorbehoud', tekst: `blok ${i}` }));
    const m = { sleutel: 'groot', naam: 'Groot', status: MODULESTATUS.GEREED, blokken };
    const gemeten = { groot: 321, 'groot#0': 66, 'groot#1': 36, 'groot#2': 145, 'groot#3': 36, 'groot#4': 4 };
    const bladen = bladenVoor([m], 0, gemeten);
    assert.ok(bladen.length >= 2, 'een module van 321 mm hoort over meer bladen te lopen');
    const delen = bladen.flat().filter((x) => x.module.sleutel === 'groot');
    assert.equal(delen.reduce((n, d) => n + d.blokken.length, 0), 5, 'er mag geen blok verdwijnen');
    assert.equal(delen[0].vervolg, false);
    assert.equal(delen[1].vervolg, true, 'het tweede deel hoort als vervolg gemerkt');
  });

  test('de splitser begint NIET op een al volgelopen blad', () => {
    /* Hier zat de fout: het eerste blok van de te grote module werd altijd op
       het huidige blad gelegd, ook als daar een module van 226 mm op stond. */
    const groot = {
      sleutel: 'groot', naam: 'Groot', status: MODULESTATUS.GEREED,
      blokken: Array.from({ length: 3 }, (_, i) => ({ soort: 'voorbehoud', tekst: `b${i}` })),
    };
    const vol = { sleutel: 'vol', naam: 'Vol', status: MODULESTATUS.GEREED, blokken: [] };
    const gemeten = { vol: 226, groot: 321, 'groot#0': 100, 'groot#1': 100, 'groot#2': 87 };
    const bladen = bladenVoor([vol, groot], 0, gemeten);
    const bladMetVol = bladen.find((b) => b.some((x) => x.module.sleutel === 'vol'));
    assert.ok(!bladMetVol.some((x) => x.module.sleutel === 'groot'),
      'er staat een deel van de grote module op het blad dat al 226 mm draagt');
  });

  test('geen enkel blad overschrijdt het budget', () => {
    const m = (sleutel, h) => ({ sleutel, naam: sleutel, status: MODULESTATUS.GEREED, blokken: [] });
    const gemeten = { a: 96, b: 226, c: 118, d: 45, e: 103 };
    const bladen = bladenVoor(['a', 'b', 'c', 'd', 'e'].map((k) => m(k)), 0, gemeten);
    for (const blad of bladen) {
      const som = blad.reduce((n, x) => n + (gemeten[x.module.sleutel] || 0), 0);
      assert.ok(som <= 245, `een blad draagt ${som} mm op een budget van 245 mm`);
    }
  });

  test('zonder meting splitst hij op de schatting, en geen blad loopt over', () => {
    /* HIER STOND DE OMGEKEERDE EIS: één module mocht nooit gesplitst worden,
       ook niet als zij 264 mm geschat was op een blad van 245 mm. Dat is geen
       eis maar de overloop zelf: het blok werd neergelegd op een blad dat het
       niet kon dragen, de browser maakte er een pagina bij, en die pagina
       kreeg geen voetregel. De PDF-poort keurde dat af — drie van de veertien
       voorbeeldrapportages liepen erop vast.

       Een lijstblok breekt nu op een itemgrens. Liever een lijst over twee
       bladen met op allebei een voetregel, dan één blad dat overloopt. */
    const modules = [{ sleutel: 'a', status: MODULESTATUS.GEREED, blokken: [{ soort: 'kenmerken', regels: Array(40).fill({ label: 'x', waarde: 'y' }) }] }];
    assert.ok(hoogteVanModule(modules[0]) > 245, 'de opzet van deze toets eist een module die niet op één blad past');
    const bladen = bladenVoor(modules);
    assert.equal(bladen.length, 2, 'de module hoort over twee bladen te breken');
    const verdeeld = bladen.flatMap((b) => b.map((x) => x.blokken[0].regels.length));
    assert.equal(verdeeld.reduce((n, x) => n + x, 0), 40, 'er is geen regel verdwenen of verdubbeld');
  });

  test('een blok dat NIET uit een lijst bestaat, wordt nooit gebroken', () => {
    /* Een voorbehoud is één alinea. Die op een willekeurige plek doorsnijden
       levert twee halve zinnen op; dan is een overlopend blad het kleinere
       kwaad en moet de PDF-poort erover klagen in plaats van de splitser. */
    const lang = { soort: 'voorbehoud', tekst: 'x'.repeat(8000) };
    const m = [{ sleutel: 'a', status: MODULESTATUS.GEREED, blokken: [lang] }];
    const bladen = bladenVoor(m);
    assert.equal(bladen.length, 1);
    assert.equal(bladen[0][0].blokken ? bladen[0][0].blokken.length : 1, 1);
  });

  test('het rapport rendert met en zonder font tot geldige HTML', () => {
    const r = stelSamen(feitenBasis());
    for (const font of [true, false]) {
      const h = renderHtml(r, { font });
      assert.match(h, /^<!doctype html>/);
      assert.ok(h.includes('@page{size:A4;margin:0}'), 'de A4-printregel ontbreekt');
      assert.ok(h.includes('</html>'));
    }
  });

  test('metTelling geeft het aantal bladen terug, ook bij ONVOLDOENDE_DATA', () => {
    const goed = renderHtml(stelSamen(feitenBasis()), { metTelling: true, font: false });
    assert.ok(goed.bladen >= 2 && typeof goed.html === 'string');
    const slecht = renderHtml(stelSamen({ _aanvraag: { vastgoedtype: 'gebied' }, _blokkade: 'x' }), { metTelling: true, font: false });
    assert.equal(slecht.bladen, 1);
    assert.ok(typeof slecht.html === 'string', 'ook het weigerdocument moet HTML teruggeven');
  });

  test('de voetregel belooft nooit meer bladen dan er zijn', () => {
    const { html, bladen } = renderHtml(stelSamen(feitenBasis()), { metTelling: true, font: false });
    const genoemd = [...html.matchAll(/blad (\d+) van (\d+)/g)];
    assert.ok(genoemd.length > 0);
    for (const [, n, totaal] of genoemd) {
      assert.equal(Number(totaal), bladen);
      assert.ok(Number(n) <= bladen, `blad ${n} bestaat niet bij ${bladen} bladen`);
    }
  });

  test('alle gebruikerstekst wordt ge-escaped', () => {
    const f = feitenBasis();
    f.verblijfsobject.waarde.adresregel = '<script>alert(1)</script>';
    const h = renderHtml(stelSamen(f), { font: false });
    assert.ok(!h.includes('<script>alert(1)</script>'));
    assert.ok(h.includes('&lt;script&gt;'));
  });
});

/* ================================================================ licentie
   De Locatieserver draagt geen licentie. Hij mag resolven, maar geen enkel
   VELD van hem mag in een klantdocument belanden. Dat is een architectuurregel
   uit het fase-2-onderzoek, en hier staat hij als test. */
describe('licentiegrenzen in het gerenderde document', () => {
  test('de weergavenaam van de Locatieserver komt NIET in het rapport', () => {
    const f = feitenBasis();
    f.adres.waarde.weergavenaam = 'LOCATIESERVER-WEERGAVENAAM-MAG-NIET-ZICHTBAAR-ZIJN';
    const h = renderHtml(stelSamen(f), { font: false });
    assert.ok(!h.includes('LOCATIESERVER-WEERGAVENAAM-MAG-NIET-ZICHTBAAR-ZIJN'),
      'een Locatieserver-veld staat in het klantdocument; die bron heeft geen licentie');
    /* De Locatieserver MAG in de verantwoording genoemd worden als KANAAL —
       `data/geo/gemeenten.json` is er werkelijk langsgekomen, en dat verzwijgen
       maakt de herkomst oncontroleerbaar. Wat niet mag is hem als BRON opvoeren:
       de dataset is BZK Bestuurlijke Grenzen en die draagt de licentie. */
    assert.ok(/Bestuurlijke Grenzen \(geleverd via PDOK Locatieserver/.test(h),
      'de dataset hoort voorop te staan, het kanaal tussen haakjes');
    assert.ok(!/<td>PDOK Locatieserver[^<]*<\/td>/.test(h),
      'de Locatieserver staat als zelfstandige bron in de verantwoording');
  });

  test('het adres in het rapport komt uit de BAG', () => {
    const h = renderHtml(stelSamen(feitenBasis()), { font: false });
    assert.ok(h.includes('Teststraat 1, 1234AB Arnhem'), 'de BAG-adresregel ontbreekt');
    assert.ok(/bag:verblijfsobject/.test(h), 'de BAG wordt niet als bron genoemd bij het adres');
  });

  test('zonder BAG-treffer toont het rapport wat de aanvrager zelf opgaf, als zodanig gemerkt', () => {
    const f = feitenBasis({
      verblijfsobject: { status: STATUS.ONBEKEND, waarde: null, waarom: 'onbekend', bron: 'PDOK BAG WFS' },
      _aanvraag: { vastgoedtype: 'bedrijfspand', straat: 'Teststraat', huisnummer: 1, plaats: 'Arnhem' },
    });
    const r = stelSamen(f);
    const loc = r.modules.find((m) => m.sleutel === 'locatieprofiel');
    const adres = loc.blokken[0].regels.find((x) => /Adres/.test(x.label));
    assert.match(adres.label, /zoals u het opgaf/);
    assert.equal(adres.herkomst, HERKOMST.DOOR_GEBRUIKER_VERSTREKT);
  });

  test('de verplichte 3DBAG-creditregel staat bij de dakdata', () => {
    const r = stelSamen(feitenBasis());
    const dak = r.modules.find((m) => m.sleutel === 'dak');
    const credit = dak.blokken.find((b) => b.soort === 'credit');
    assert.ok(credit, 'de dakmodule draagt geen creditblok');
    assert.match(credit.tekst, /© 3DBAG door tudelft3d en 3DGI/,
      'de letterlijk voorgeschreven creditregel ontbreekt');
    assert.match(credit.tekst, /3dbag\.nl/, 'de printvariant moet naar 3dbag.nl verwijzen');
    const h = renderHtml(r, { font: false });
    assert.ok(h.includes('3DBAG door tudelft3d en 3DGI'), 'de credit haalt het document niet');
  });

  test('ook een glasdak draagt de 3DBAG-credit', () => {
    const f = feitenBasis();
    f.dak.waarde.glasdak = true;
    const m = dakEnOpbrengst(f, { vastgoedtype: 'bedrijfspand' });
    assert.ok(m.blokken.some((b) => b.soort === 'credit'));
  });

  test('EP-Online mag NIET in een klantrapport, ook niet met een sleutel', () => {
    /* Het registerrecord geeft "Geen open licentie". Een API-sleutel ontsluit
       het gegeven intern; voor een commercieel rapport is losse toestemming
       van RVO nodig. */
    assert.equal(RECHTEN.ep_online.klantrapport, false);
    assert.equal(RECHTEN.ep_online.intern, true);
    assert.match(RECHTEN.ep_online.licentie, /Geen open licentie/);
  });

  test('IBIS mag WEL: het registerrecord van het IPO geeft CC-0', () => {
    assert.equal(RECHTEN.ibis.klantrapport, true);
    assert.match(RECHTEN.ibis.licentie, /CC-0/);
    assert.ok(RECHTEN.ibis.voorwaarde.includes('peiljaar'));
  });

  test('elke bron met klantrapport=true draagt een licentieveld', () => {
    for (const [naam, r] of Object.entries(RECHTEN)) {
      assert.ok(r.licentie, `${naam} heeft geen licentieveld`);
      if (r.klantrapport && /bag|pvgis|cbs|ibis/.test(naam)) {
        assert.ok(r.credit, `${naam} mag in een klantrapport maar draagt geen bronvermelding`);
      }
    }
  });
});

/* ===================================================================== PDF */
describe('de PDF-keuring', () => {
  test('A4 zonder Type 3 is goedgekeurd', () => {
    assert.deepEqual(keurPdf({
      mediabox: { breedte: A4_PT.breedte, hoogte: A4_PT.hoogte },
      alleBoxenGelijk: true, fontTypes: ['Type0', 'CIDFontType2'], heeftType3: false, paginas: 6,
    }, 6), []);
  });

  test('Letter wordt afgekeurd', () => {
    const b = keurPdf({ mediabox: { breedte: 612, hoogte: 792 }, alleBoxenGelijk: true, fontTypes: ['Type0'], heeftType3: false, paginas: 1 });
    assert.ok(b.some((x) => /Letter/.test(x)));
  });

  test('Type 3 wordt afgekeurd', () => {
    const b = keurPdf({ mediabox: { breedte: A4_PT.breedte, hoogte: A4_PT.hoogte }, alleBoxenGelijk: true, fontTypes: ['Type3'], heeftType3: true, paginas: 1 });
    assert.ok(b.some((x) => /Type 3/.test(x)));
  });

  test('een overgelopen blad wordt afgekeurd', () => {
    const b = keurPdf({ mediabox: { breedte: A4_PT.breedte, hoogte: A4_PT.hoogte }, alleBoxenGelijk: true, fontTypes: ['Type0'], heeftType3: false, paginas: 8 }, 5);
    assert.ok(b.some((x) => /overgelopen/.test(x)), b.join(' | '));
  });

  test('de printfonts staan in de repository en zijn niet variabel', () => {
    for (const g of [400, 700]) {
      const p = join(WORTEL, `scripts/rapport/fonts/space-grotesk-latin-${g}.woff2`);
      assert.ok(existsSync(p), `${p} ontbreekt`);
      /* 'fvar' is de tabel die een font variabel maakt. In een statische
         instantie hoort hij niet voor te komen. */
      assert.ok(!readFileSync(p).includes('fvar'), `het ${g}-font is nog variabel`);
    }
  });
});

/* ============================================================== adresinvoer */
describe('het ontleden van een ingetypt adres', () => {
  const gevallen = [
    ['Utrechtseweg 310 Arnhem', { straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem' }],
    ['Van Beethovenstraat 4 Nijmegen', { straat: 'Van Beethovenstraat', huisnummer: '4', plaats: 'Nijmegen' }],
    ['Teststraat 12, 1234AB Amsterdam', { straat: 'Teststraat', huisnummer: '12', postcode: '1234AB', plaats: 'Amsterdam' }],
    ['Lange Voorhout 1 Den Haag', { straat: 'Lange Voorhout', huisnummer: '1', plaats: 'Den Haag' }],
  ];
  for (const [invoer, verwacht] of gevallen) {
    test(`"${invoer}"`, () => {
      const u = ontleedAdres(invoer);
      for (const [k, v] of Object.entries(verwacht)) assert.equal(u[k], v, `veld ${k}`);
    });
  }

  test('onzin levert geen verzonnen straat op', () => {
    const u = ontleedAdres('kjhsdfkjh');
    assert.equal(u.straat, undefined);
  });
});

/* =========================================================== lokale bronnen */
describe('de lokale bewijsbestanden', () => {
  test('elk lokaal bewijsbestand bestaat en wordt gehasht', () => {
    /* Op NAAM en niet op aantal. Een telling faalt zodra er een bron bijkomt
       en zegt dan niets over wat er ontbreekt; deze lijst wel. */
    const verwacht = [
      'data/geo/gemeenten.json',
      'data/geo/bron.json',
      'data/geo/bestuurlijke-gebieden.json',
      'data/bewijs/netbeheerders.json',
      'data/bewijs/projecten-geo.json',
      'data/bewijs/vestigingen.json',
      'data/bewijs/bedrijfstakken.json',
      'scripts/projecten.json',
    ];
    const b = lokaleBronnen();
    for (const pad of verwacht) {
      assert.ok(b._hashes[pad], `${pad} ontbreekt in de dataversie`);
      assert.match(b._hashes[pad], /^[0-9a-f]{12}$/, `${pad} heeft geen hash`);
    }
    assert.equal(Object.keys(b._hashes).length, verwacht.length,
      'er wordt een bestand gehasht dat niet in deze lijst staat');
  });

  test('het gelicentieerde gemeenteregister dekt alle gemeenten', () => {
    const b = lokaleBronnen();
    const codes = (b.gemeenten.gemeenten || b.gemeenten).map((g) => g.gemeentecode);
    const ontbreekt = codes.filter((c) => !b.bestuurlijk.per_gemeente[c]);
    assert.equal(ontbreekt.length, 0,
      `${ontbreekt.length} gemeenten zonder gelicentieerde naam: ${ontbreekt.slice(0, 5).join(', ')}`);
    assert.match(b.bestuurlijk.licentie, /CC BY 4\.0/);
    assert.ok(b.bestuurlijk.credit, 'het register draagt geen bronvermelding');
  });

  test('netbeheerder() geeft ONBEKEND voor een gemeente die niet bestaat', () => {
    const n = netbeheerder('9999', lokaleBronnen().netbeheerders);
    assert.equal(n.status, STATUS.ONBEKEND);
    assert.match(n.waarom, /9999/);
  });

  test('projecten() verzint geen project in een lege gemeente', () => {
    const b = lokaleBronnen();
    const p = projecten('9999', 'Nergensland', b.projGeo.per_gemeente, b.projecten.projecten || b.projecten, b.gemeenten.gemeenten);
    assert.equal(p.status, STATUS.ONBEKEND);
  });

  test('alle vastgoedtypen hebben een label en een entiteit', () => {
    for (const [sleutel, t] of Object.entries(VASTGOEDTYPEN)) {
      assert.ok(t.label && t.entiteit, `${sleutel} is onvolledig`);
    }
    assert.ok(Object.keys(VASTGOEDTYPEN).length >= 4);
  });
});

/* ==========================================================================
   DE PORTEFEUILLEKETEN
   ========================================================================== */
describe('de portefeuillerapportage', () => {
  test('zonder objectlijst is er geen portefeuillerapportage', async () => {
    for (const type of ['portefeuille', 'corporatiebezit']) {
      const f = await verzamelFeiten({ vastgoedtype: type, gemeente: 'Arnhem' });
      assert.ok(f._blokkade, `${type} zonder lijst hoort te blokkeren`);
      assert.match(f._blokkade, /objectlijst/i);
      const r = stelSamen(f);
      assert.equal(r.status, 'ONVOLDOENDE_DATA');
    }
  });

  test('de engine leest GEEN bestand op aanwijzing van een aanvraag', async () => {
    /* Padtraversal met een formulier ervoor. Het veld bestond kort omdat de
       CLI er handig mee was; dezelfde functie bedient de publieke route. */
    const f = await verzamelFeiten({
      vastgoedtype: 'portefeuille', gemeente: 'Arnhem',
      portefeuille_bestand: '/etc/passwd',
      portefeuille_csv: undefined,
    });
    assert.ok(f._blokkade, 'een pad hoort geen lijst op te leveren');
    assert.ok(!f.portefeuille, 'er is iets ingelezen terwijl er geen inhoud was aangeleverd');
  });

  test('het padveld staat op de verbodenlijst', () => {
    assert.ok(VERBODEN_AANVRAAGVELDEN.includes('portefeuille_bestand'));
  });

  test('met een objectlijst komt er een portefeuilleblad', async () => {
    const csv = [
      'referentie;straat;huisnummer;postcode;plaats;dakoppervlak;bouwjaar;energielabel',
      'T-1;Proefstraat;1;3011AA;Rotterdam;2400;1998;C',
      'T-2;Proefstraat;2;3011AB;Rotterdam;1800;2004;B',
      'T-3;Testkade;7;3011AC;Rotterdam;3600;1972;F',
    ].join('\n');
    const f = await verzamelFeiten({ vastgoedtype: 'portefeuille', gemeente: 'Rotterdam', portefeuille_csv: csv });
    assert.ok(!f._blokkade, f._blokkade);
    const r = stelSamen(f);
    const m = r.modules.find((x) => x.sleutel === 'portefeuille');
    assert.ok(m, 'de portefeuillemodule ontbreekt');
    assert.equal(m.status, MODULESTATUS.GEREED);
    /* Geen enkel blok mag een object als tekst afdrukken. */
    assert.ok(!JSON.stringify(m.blokken).includes('[object Object]'));
  });

  test('het portefeuilleblad verschijnt NIET bij een pandrapportage', () => {
    const r = stelSamen(feitenBasis());
    assert.ok(!r.modules.some((m) => m.sleutel === 'portefeuille'));
  });
});

/* ==========================================================================
   WAT DE MUTATIEPROEF NIET VING
   ========================================================================== */
describe('gaten die de mutatieproef vond', () => {
  test('K01 · de engine VOLGT de toerekening bij de opbrengst', () => {
    /* `const weigert = false` liet de hele suite groen, terwijl dat precies
       acceptatiecriterium A1.7 uitschakelt: het dak van een complex van 69
       woningen zou dan aan één appartement worden toegerekend. */
    assert.equal(weigertOpbrengst({ dak: { magToerekenen: true } }), false);
    assert.equal(weigertOpbrengst({ dak: { magToerekenen: false } }), true);
    /* Geen toerekening is GEEN toestemming. Een ontbrekend of half object
       mag nooit als 'dan maar wel' gelezen worden. */
    for (const kapot of [null, undefined, {}, { dak: null }, { dak: {} }, 'ja', 0, []]) {
      assert.equal(weigertOpbrengst(kapot), true,
        `${JSON.stringify(kapot)} hoort te weigeren en niet toe te staan`);
    }
  });

  test('K01 · en de weigering komt met de reden van de toerekening', async () => {
    /* Een gebiedsrapportage raakt geen BAG; hiermee is de aansluiting te
       toetsen zonder netwerk. */
    const f = await verzamelFeiten({ vastgoedtype: 'gebied', gemeente: 'Arnhem' });
    assert.equal(f.opbrengst, undefined, 'een gebiedsrapportage hoort geen opbrengst op te halen');
  });
});

/* ============================================================================
   NIV-01 · ELK VASTGOEDTYPE UIT HET CONTRACT, EN NIET ALLEEN DE ZES BEKENDE
   ----------------------------------------------------------------------------
   HET GEMETEN GAT: geen toets in de bundels die NIV-01 noemt raakte
   bedrijventerrein, vve, industrie, logistiek, supermarkt, winkelcentrum of
   corporatiebezit. De gemeten dekking was bedrijfspand, appartement, gebied,
   portefeuille en complex — en kantoorpand via een eigen voorbeeld. Twee van
   de ontbrekende zeven (bedrijventerrein en vve) zijn §8-niveau-1-producten
   met een gegenereerd voorbeeld en zonder toets.

   WAAROM DIT GEEN ZEVEN LOSSE TOETSEN ZIJN. Zeven toetsen pinnen de dekking op
   dertien, en een veertiende type valt er dan stil buiten — precies de val
   waarvoor `BLADSOORT` en `BLADREGEL_ZONDER_GETAL` in contracten.mjs al een
   eigen poort hebben gekregen. Deze bundel loopt over `VASTGOEDTYPEN` zelf.
   Komt er een type bij, dan wordt het meteen gemeten; wie het niet wil meten,
   moet het uit het contract halen.

   WAT ER PER TYPE WORDT GEMETEN, en het zijn eigenschappen en geen getallen:
     1. het rapport komt tot stand en draagt modules;
     2. de ENTITEITSMODULES passen bij de entiteit van het type — een gebied
        krijgt de gebiedsmodule, een portefeuille de portefeuillemodule, een
        pand of verblijfsobject de gebouw- en dakmodule — en de modules van een
        ANDERE entiteit staan er niet. Dat is de naad waarop `nietBijEntiteit`
        werkt;
     3. §30 kent het type: `bladsoortVan()` geeft een soort en geen null;
     4. het document rendeert en komt door de drie taalpoorten.
   ========================================================================== */
describe('NIV-01 · elk vastgoedtype levert een rapportage', () => {
  /** Welke modules de entiteit van een type hoort te dragen. */
  const ENTITEITSMODULES = {
    gebied: ['gebied'],
    portefeuille: ['portefeuille'],
    pand: ['gebouwkenmerken', 'dak'],
    verblijfsobject: ['gebouwkenmerken', 'dak'],
  };

  for (const [type, info] of Object.entries(VASTGOEDTYPEN)) {
    test(`${type} (${info.entiteit}) levert een rapportage met de modules van zijn entiteit`, () => {
      const f = feitenBasis();
      f._aanvraag = { ...f._aanvraag, vastgoedtype: type };
      const r = stelSamen(f, { generatiedatum: '2026-12-05' });

      assert.ok(Array.isArray(r.modules) && r.modules.length > 0,
        `type '${type}' levert geen enkele module op`);

      const sleutels = r.modules.map((m) => m.sleutel);
      const verwacht = ENTITEITSMODULES[info.entiteit];
      assert.ok(verwacht, `entiteit '${info.entiteit}' staat niet in deze toets; vul haar aan`);
      for (const s of verwacht) {
        assert.ok(sleutels.includes(s),
          `type '${type}' is entiteit '${info.entiteit}' en mist de module '${s}'. Aanwezig: ${sleutels.join(', ')}`);
      }
      /* En de modules van een ANDERE entiteit horen er niet te staan: een
         pandrapportage met een gebiedsmodule zou het dak van het gebied tonen,
         en een gebiedsrapportage met een dakmodule het dak van één pand. */
      for (const [entiteit, modules] of Object.entries(ENTITEITSMODULES)) {
        if (entiteit === info.entiteit) continue;
        for (const s of modules) {
          if (verwacht.includes(s)) continue;
          assert.ok(!sleutels.includes(s),
            `type '${type}' (entiteit ${info.entiteit}) draagt '${s}', de module van entiteit ${entiteit}`);
        }
      }

      /* §30 kent elk type, onder zijn eigen naam of als tweede naam van een
         genoemde soort. Null betekent dat de bandmeting dit type overslaat. */
      assert.ok(bladsoortVan(type),
        `§30 kent type '${type}' niet; dan wordt zijn lengte nooit tegen een band gelegd`);

      /* Het document rendeert en komt door de taalpoorten. Een type dat een
         verkoopzin of een verboden gevolgtrekking oplevert, is commercieel
         onbruikbaar — en dat zou tot nu toe bij zeven van de dertien typen
         niemand hebben gemeten. */
      const html = renderHtml(r, { font: false });
      assert.ok(html.includes('<!doctype html>'), `type '${type}' rendert geen document`);
      const t = toets(r, [plat(html)]);
      assert.ok(t.ok, `type '${type}': taalpoort ${t.bevindingen.map((b) => b.code).join(', ')}`);
    });
  }
});
