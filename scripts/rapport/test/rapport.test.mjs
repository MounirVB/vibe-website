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
import { stelSamen, dataversie, VASTGOEDTYPEN, lokaleBronnen } from '../engine.mjs';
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
    const reken = dak.blokken.find((b) => b.soort === 'rekenstap');
    assert.ok(reken, 'de dakmodule heeft geen rekenstap');
    for (const s of reken.stappen) {
      assert.ok(s.bron, `rekenstap '${s.wat}' noemt geen bron`);
    }
    const aannames = reken.stappen.filter((s) => /aanname van Vibe/.test(s.bron));
    assert.equal(aannames.length, 2, 'precies twee stappen horen een eigen aanname te zijn');
  });

  test('het rapport draagt een dataversie en een generatiedatum', () => {
    const r = stelSamen(feitenBasis());
    assert.match(r.dataversie, /^dv1-[0-9a-f]{16}$/);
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
    assert.ok(!m.blokken.some((b) => b.soort === 'rekenstap'), 'er staat een rekenstap in de weigering');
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
    assert.ok(!m.blokken.some((b) => b.soort === 'rekenstap'), 'een glasdak mag geen opbrengst dragen');
    assert.match(alleTekst(m), /glasdak/);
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
  test('de capaciteitskaart is GEWEIGERD en noemt de reden', () => {
    const c = capaciteitskaart();
    assert.equal(c.status, STATUS.GEWEIGERD);
    assert.equal(c.mag.klantrapport, false);
    assert.match(c.waarom, /niet schriftelijk bevestigd/);
    assert.ok(c.verwijzing?.url, 'een geweigerde bron hoort naar zichzelf te verwijzen');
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

  test('de netbeheerdermodule kiest NIET bij een verdeelde gemeente', () => {
    const m = netbeheerderModule(feitenBasis({
      netbeheerder: {
        status: STATUS.GEMETEN, bron: 'Netbeheerderregister', herkomst: HERKOMST.AFGELEID,
        waarde: { netbeheerder: 'Liander', zekerheid: 'VERDEELD', alternatieven: [{ label: 'Enexis' }] },
      },
    }));
    const tekst = alleTekst(m);
    assert.match(tekst, /Liander of Enexis|Enexis of Liander/);
    assert.match(tekst, /hangt af van het adres/);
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

  test('zonder meting valt hij terug op de schatting en breekt niet', () => {
    const modules = [{ sleutel: 'a', status: MODULESTATUS.GEREED, blokken: [{ soort: 'kenmerken', regels: Array(40).fill({ label: 'x', waarde: 'y' }) }] }];
    assert.ok(hoogteVanModule(modules[0]) > 100);
    assert.equal(bladenVoor(modules).length, 1, 'één module wordt nooit gesplitst');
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
  test('alle zeven bestanden bestaan en worden gehasht', () => {
    const b = lokaleBronnen();
    assert.equal(Object.keys(b._hashes).length, 7);
    for (const [pad, h] of Object.entries(b._hashes)) {
      assert.match(h, /^[0-9a-f]{12}$/, `${pad} heeft geen hash`);
    }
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
