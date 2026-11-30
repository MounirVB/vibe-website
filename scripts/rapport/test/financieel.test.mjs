/* ============================================================================
   FINANCIELE CALCULATIEMODULE — TESTS
   ----------------------------------------------------------------------------
   Deze tests zijn met opzet overwegend NEGATIEF. Een test die bewijst dat
   `bereken()` bestaat, bewijst niets; in deze module gaat het erom dat zij het
   VERKEERDE geval weigert. Elke harde eis uit FIN-01 en FIN-02 heeft hieronder
   een test die faalt zodra de weigering wegvalt.

   DE PRIJZEN IN DIT BESTAND ZIJN VERZONNEN. Ze staan hier om de rekenkant te
   kunnen natellen en zijn nergens anders geldig: het echte register draagt op
   30 november 2026 geen enkele prijs van Vibe Energy.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  laadPrijzen, valideerRegister, prijsVoor, bereken, berekenIntern,
  controleerLek, bewaakPubliekeUitkomst, internePosten, UITKOMSTSLEUTELS,
  MARKERING_SYNTHETISCH, MARKERING_VERTROUWELIJK, PRIJSPAD,
} from '../financieel.mjs';
import { PRIJSSTATUS, PRIJSZICHTBAARHEID } from '../contracten.mjs';

/* Een datum binnen het SPRILA-venster (29 november t/m 18 december 2026). Vast
   ingeprikt en niet `vandaag()`: een test die van de systeemdatum afhangt, is
   op 19 december rood zonder dat er iets kapot is. */
const BINNEN = '2026-11-30';
const NA = '2027-01-01';
const VOOR = '2026-01-01';

const ECHT = laadPrijzen();

/** Een post met alle verplichte velden, zodat een test alleen zijn eigen veld zet. */
function post(over = {}) {
  return {
    sleutel: 'proefpost', omschrijving: 'Een proefpost', eenheid: 'euro',
    zichtbaarheid: PRIJSZICHTBAARHEID.PUBLIEK, status: PRIJSSTATUS.ONTBREEKT,
    versie: null, geldig_van: null, geldig_tot: null, waarde: null,
    goedgekeurd_door: null, ...over,
  };
}

function register(posten, over = {}) {
  return { versie: 'test-register-1', groepen: {}, posten, ...over };
}

/* VERZONNEN PRIJZEN, zie de kop van dit bestand. Met deze vijf is de hele
   keten door te rekenen:
     investering      100 kWp × 1.000           = 100.000
     opbrengstwaarde  90.000 kWh × (0,6×0,25 + 0,4×0,05) = 15.300 per jaar
     exploitatie      100 × 10 + 100.000 × 0,004 = 1.400 per jaar
     besparing        15.300 − 1.400            = 13.900 per jaar
     terugverdientijd 100.000 / 13.900          = 7,2 jaar          */
const VERZONNEN = {
  pv_investering_per_kwp: 1000,
  onderhoud_pv_per_kwp_per_jaar: 10,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.25,
  teruglevertarief_per_kwh: 0.05,
};
const OPSTELLING = {
  pv: { kwp: 100, kwh_per_jaar: 90000 },
  verbruik: { kwh_per_jaar: 140000, eigengebruiksdeel: 0.6 },
};
/* Ook verzonnen. Deze drie zijn nodig om te kunnen BEWIJZEN dat de publieke
   keten ze niet aanraakt: met de echte posten op ONTBREEKT weigert `prijsVoor`
   al vóór hij de waarde leest, en dan gaat de val in de test nooit af. */
const VERZONNEN_INTERN = {
  pv_inkoop_per_kwp: 420,
  batterij_inkoop_per_kwh: 300,
  laadstation_ac_inkoop_per_stuk: 900,
};

/** Het echte register met de verzonnen prijzen erin, op de gevraagde status. */
function metPrijzen(status = PRIJSSTATUS.GOEDGEKEURD, waarden = VERZONNEN) {
  const posten = ECHT.posten.map((p) => {
    if (!(p.sleutel in waarden)) return p;
    return {
      ...p, status, versie: 'verzonnen-1',
      geldig_van: '2026-01-01', geldig_tot: null,
      waarde: waarden[p.sleutel],
      goedgekeurd_door: status === PRIJSSTATUS.GOEDGEKEURD ? 'proefdirectie' : null,
    };
  });
  return valideerRegister({ ...ECHT, versie: `test-${status}`, posten }, 'testregister');
}

describe('het geleverde prijsregister', () => {
  test('laadt en valideert', () => {
    assert.equal(typeof ECHT.versie, 'string');
    assert.ok(ECHT.posten.length > 0);
    assert.match(PRIJSPAD, /data\/prijzen\/prijsstaffels\.json$/);
  });

  test('geen enkele commerciele post van Vibe Energy draagt een prijs', () => {
    /* DIT IS DE KERNEIS. Zodra hier een bedrag staat zonder dat de directie het
       heeft goedgekeurd, staat het in een klantrapport. */
    const eigen = ECHT.posten.filter((p) => ['vibe_investering', 'vibe_exploitatie', 'markttarief', 'intern'].includes(p.groep));
    assert.ok(eigen.length >= 10, `verwacht meer eigen posten dan ${eigen.length}`);
    for (const p of eigen) {
      assert.equal(p.status, PRIJSSTATUS.ONTBREEKT, `${p.sleutel} staat op ${p.status}`);
      assert.equal(p.waarde, null, `${p.sleutel} draagt een waarde`);
      assert.equal(p.staffel, undefined, `${p.sleutel} draagt een staffel`);
      assert.equal(p.goedgekeurd_door, null, `${p.sleutel} noemt een goedkeurder`);
    }
  });

  test('de SPRILA-posten zijn goedgekeurd, met RVO en een peildatum', () => {
    const sprila = ECHT.posten.filter((p) => p.groep === 'sprila');
    assert.ok(sprila.length >= 16, `verwacht ten minste 16 SPRILA-posten, niet ${sprila.length}`);
    for (const p of sprila) {
      assert.equal(p.status, PRIJSSTATUS.GOEDGEKEURD, p.sleutel);
      assert.equal(p.zichtbaarheid, PRIJSZICHTBAARHEID.PUBLIEK, p.sleutel);
      assert.match(p.goedgekeurd_door, /RVO/, p.sleutel);
      assert.equal(p.geldig_van, '2026-11-29', p.sleutel);
      assert.equal(p.geldig_tot, '2026-12-18', p.sleutel);
    }
    assert.match(ECHT.groepen.sprila.bron_url, /rvo\.nl/);
    assert.equal(ECHT.groepen.sprila.gemeten_op, '2026-11-29');
  });

  test('er zijn interne posten, en die zijn als INTERN gemarkeerd', () => {
    const intern = internePosten(ECHT);
    assert.ok(intern.length >= 4, `verwacht interne posten, kreeg ${intern.length}`);
    assert.ok(intern.includes('pv_inkoop_per_kwp'));
    assert.ok(intern.includes('brutomarge_doel_deel'));
  });
});

describe('valideerRegister weigert een kapot register', () => {
  test('een dubbele sleutel', () => {
    /* `find()` pakt de eerste; wie een prijs bijwerkt door hem eronder te
       plakken, denkt dat het gelukt is terwijl de oude geldt. */
    assert.throws(() => valideerRegister(register([post(), post()])), /twee keer/);
  });

  test('een onbekende status', () => {
    assert.throws(() => valideerRegister(register([post({ status: 'BIJNA' })])), /PRIJSSTATUS/);
  });

  test('een onbekende zichtbaarheid', () => {
    assert.throws(() => valideerRegister(register([post({ zichtbaarheid: 'HALF' })])), /PRIJSZICHTBAARHEID/);
  });

  test('een ontbrekend verplicht veld', () => {
    const p = post();
    delete p.goedgekeurd_door;
    assert.throws(() => valideerRegister(register([p])), /mist het veld 'goedgekeurd_door'/);
  });

  test('status ONTBREEKT met een waarde erin', () => {
    /* De gevaarlijkste vorm: een bedrag staat klaar en gaat live door één
       statusveld te wijzigen, zonder dat iemand ernaar heeft gekeken. */
    assert.throws(() => valideerRegister(register([post({ waarde: 850 })])), /ONTBREEKT maar draagt wél/);
  });

  test('GOEDGEKEURD zonder waarde en zonder staffel', () => {
    assert.throws(() => valideerRegister(register([post({
      status: PRIJSSTATUS.GOEDGEKEURD, versie: 'v1', geldig_van: '2026-01-01', goedgekeurd_door: 'x',
    })])), /draagt geen waarde en geen staffel/);
  });

  test('GOEDGEKEURD zonder geldig_van', () => {
    assert.throws(() => valideerRegister(register([post({
      status: PRIJSSTATUS.GOEDGEKEURD, versie: 'v1', waarde: 10, goedgekeurd_door: 'x',
    })])), /noemt geen geldig_van/);
  });

  test('een bedrag zonder versie is niet herleidbaar', () => {
    assert.throws(() => valideerRegister(register([post({
      status: PRIJSSTATUS.GOEDGEKEURD, waarde: 10, geldig_van: '2026-01-01', goedgekeurd_door: 'x',
    })])), /noemt geen versie/);
  });

  test('zowel een waarde als een staffel', () => {
    assert.throws(() => valideerRegister(register([post({
      status: PRIJSSTATUS.GOEDGEKEURD, versie: 'v1', geldig_van: '2026-01-01', goedgekeurd_door: 'x',
      waarde: 10, staffel: [{ van: 0, tot: null, waarde: 5 }],
    })])), /zowel 'waarde' als 'staffel'/);
  });

  test('overlappende staffelbanden', () => {
    /* Met overlap pakt `find()` de eerste band en verdwijnt de bedoeling van de
       tweede stil. */
    assert.throws(() => valideerRegister(register([post({
      status: PRIJSSTATUS.GOEDGEKEURD, versie: 'v1', geldig_van: '2026-01-01', goedgekeurd_door: 'x',
      staffel: [{ van: 0, tot: 100, waarde: 5 }, { van: 50, tot: 200, waarde: 4 }],
    })])), /overlappen of niet oplopen/);
  });

  test('een geldigheidsvenster dat afloopt voordat het begint', () => {
    assert.throws(() => valideerRegister(register([post({
      geldig_van: '2026-06-01', geldig_tot: '2026-05-01',
    })])), /loopt af .* voordat hij begint/);
  });

  test('een onbestaande datum', () => {
    assert.throws(() => valideerRegister(register([post({ geldig_van: '2026-02-31' })])), /bestaat niet als datum/);
  });

  test('een register zonder versie', () => {
    assert.throws(() => valideerRegister({ posten: [] }), /'versie' ontbreekt/);
  });
});

describe('prijsVoor weigert alles wat geen goedgekeurde prijs is', () => {
  test('een onbekende sleutel levert geen bedrag', () => {
    const p = prijsVoor('bestaat_niet', { register: ECHT, op: BINNEN });
    assert.equal(p.bruikbaar, false);
    assert.equal('waarde' in p, false);
    assert.match(p.waarom, /geen prijspost/);
  });

  test('een ONTBREEKT-post levert geen bedrag en noemt de reden', () => {
    const p = prijsVoor('pv_investering_per_kwp', { register: ECHT, op: BINNEN });
    assert.equal(p.bruikbaar, false);
    assert.equal(p.status, PRIJSSTATUS.ONTBREEKT);
    assert.equal('waarde' in p, false);
    assert.match(p.waarom, /prijsstaffel per kWp nog niet aangeleverd/);
  });

  test('een VERLOPEN prijs telt als niet goedgekeurd', () => {
    const geldig = prijsVoor('sprila_ac_11kw_enkel_mkb', { register: ECHT, op: BINNEN });
    assert.equal(geldig.bruikbaar, true, 'binnen het venster hoort hij wél bruikbaar te zijn');
    const verlopen = prijsVoor('sprila_ac_11kw_enkel_mkb', { register: ECHT, op: NA });
    assert.equal(verlopen.bruikbaar, false);
    assert.equal(verlopen.status, PRIJSSTATUS.VERLOPEN);
    assert.equal('waarde' in verlopen, false, 'een verlopen prijs mag geen bedrag dragen');
    assert.match(verlopen.waarom, /2026-12-18/);
  });

  test('een prijs die op de peildatum nog niet gold is ook niet bruikbaar', () => {
    const p = prijsVoor('sprila_ac_11kw_enkel_mkb', { register: ECHT, op: VOOR });
    assert.equal(p.bruikbaar, false);
    assert.equal('waarde' in p, false);
    assert.match(p.waarom, /geldt pas vanaf 2026-11-29/);
  });

  test('een CONCEPT-prijs is niet bruikbaar', () => {
    const reg = register([post({
      status: PRIJSSTATUS.CONCEPT, versie: 'v1', waarde: 700, geldig_van: '2026-01-01',
    })]);
    const p = prijsVoor('proefpost', { register: reg, op: BINNEN });
    assert.equal(p.bruikbaar, false);
    assert.equal(p.status, PRIJSSTATUS.CONCEPT);
    assert.equal('waarde' in p, false);
  });

  test('GOEDGEKEURD zonder goedkeurder is geen goedkeuring', () => {
    const reg = register([post({
      status: PRIJSSTATUS.GOEDGEKEURD, versie: 'v1', waarde: 700,
      geldig_van: '2026-01-01', goedgekeurd_door: '   ',
    })]);
    const p = prijsVoor('proefpost', { register: reg, op: BINNEN });
    assert.equal(p.bruikbaar, false);
    assert.equal('waarde' in p, false);
    assert.match(p.waarom, /goedkeuring zonder naam/);
  });

  test('GOEDGEKEURD met waarde null rekent niet als nul door', () => {
    /* Dit register komt niet door `valideerRegister()`, maar een in het
       geheugen opgebouwd register wel — en dan zou null als 0 doorrekenen: een
       installatie van nul euro in een klantrapport. */
    const reg = register([post({
      status: PRIJSSTATUS.GOEDGEKEURD, versie: 'v1', geldig_van: '2026-01-01', goedgekeurd_door: 'x',
    })]);
    const p = prijsVoor('proefpost', { register: reg, op: BINNEN });
    assert.equal(p.bruikbaar, false);
    assert.equal('waarde' in p, false);
    assert.match(p.waarom, /geen bruikbaar bedrag/);
  });

  test('een negatief bedrag is geen prijs', () => {
    const reg = register([post({
      status: PRIJSSTATUS.GOEDGEKEURD, versie: 'v1', waarde: -700,
      geldig_van: '2026-01-01', goedgekeurd_door: 'x',
    })]);
    const p = prijsVoor('proefpost', { register: reg, op: BINNEN });
    assert.equal(p.bruikbaar, false);
    assert.match(p.waarom, /negatief bedrag/);
  });

  test('een staffel zonder hoeveelheid levert geen bedrag', () => {
    const p = prijsVoor('sprila_dc_per_station_mkb', { register: ECHT, op: BINNEN });
    assert.equal(p.bruikbaar, false);
    assert.equal('waarde' in p, false);
    assert.match(p.waarom, /zonder die hoeveelheid is er geen bedrag/);
  });

  test('een hoeveelheid buiten elke band levert geen bedrag, maar is wél onderscheidbaar', () => {
    const p = prijsVoor('sprila_dc_per_station_mkb', { register: ECHT, op: BINNEN, hoeveelheid: 10 });
    assert.equal(p.bruikbaar, false);
    assert.equal(p.buiten_staffel, true, 'een uitsluiting moet van een leeg register te onderscheiden zijn');
    assert.equal('waarde' in p, false);
  });

  test('de DC-staffel pakt de band op het TOTALE stationvermogen', () => {
    /* Gemeten rekenval uit sprila-herverificatie.md §5: een station van 240 kW
       met twee laadpunten van 120 kW valt in de band 'vanaf 220 kW'. Wie per
       laadpunt indeelt, komt in de band 100–150 uit en meldt € 17.700 in plaats
       van € 31.000 — een verschil van € 13.300 per station. */
    const geheel = prijsVoor('sprila_dc_per_station_mkb', { register: ECHT, op: BINNEN, hoeveelheid: 240 });
    assert.equal(geheel.waarde, 31000);
    assert.equal(geheel.band.van, 220);
    const perPunt = prijsVoor('sprila_dc_per_station_mkb', { register: ECHT, op: BINNEN, hoeveelheid: 120 });
    assert.equal(perPunt.waarde, 17700);
  });

  test('de bandgrens is inclusief aan de onderkant', () => {
    /* "DC vanaf 50 kW" betekent dat 50 in de band 50–100 valt en niet in
       20–50. Een exclusieve ondergrens zou elk station op een ronde grens een
       categorie lager indelen. */
    assert.equal(prijsVoor('sprila_dc_per_station_mkb', { register: ECHT, op: BINNEN, hoeveelheid: 50 }).waarde, 9760);
    assert.equal(prijsVoor('sprila_dc_per_station_mkb', { register: ECHT, op: BINNEN, hoeveelheid: 49.9 }).waarde, 3900);
  });

  test('een open bovenband geldt tot oneindig', () => {
    assert.equal(prijsVoor('sprila_dc_per_station_mkb', { register: ECHT, op: BINNEN, hoeveelheid: 900 }).waarde, 88000);
  });

  test('een scheve datum gooit in plaats van stil te vergelijken', () => {
    /* GEMETEN VAL. ISO-datums worden als tekst vergeleken. '29-11-2026' is
       lexicografisch groter dan '2026-12-18', dus zo'n datum zou ELKE prijs als
       verlopen laten lezen — een storing die als beleid aankomt. */
    assert.throws(() => prijsVoor('sprila_ac_11kw_enkel_mkb', { register: ECHT, op: '29-11-2026' }), /JJJJ-MM-DD/);
    assert.throws(() => prijsVoor('sprila_ac_11kw_enkel_mkb', { register: ECHT, op: '2026-13-01' }), /bestaat niet als datum/);
    assert.throws(() => bereken({}, { register: ECHT, op: 'morgen' }), /JJJJ-MM-DD/);
  });
});

describe('interne posten komen nooit in een publieke uitkomst', () => {
  test('publiek opvragen weigert, en noemt de sleutel niet eens', () => {
    const p = prijsVoor('pv_inkoop_per_kwp', { register: ECHT, op: BINNEN });
    assert.equal(p.bruikbaar, false);
    assert.equal(p.intern_geweigerd, true);
    assert.equal('waarde' in p, false);
    assert.equal('sleutel' in p, false);
    assert.equal(JSON.stringify(p).includes('pv_inkoop_per_kwp'), false,
      'het antwoord echoot de interne postnaam terug; die reist dan mee naar waar hij terechtkomt');
  });

  test('met intern: true is dezelfde post wél opvraagbaar', () => {
    /* Zonder deze test bewijst de weigering hierboven niets: hij zou ook waar
       zijn als de post simpelweg onvindbaar was. */
    const reg = register([post({
      sleutel: 'pv_inkoop_per_kwp', zichtbaarheid: PRIJSZICHTBAARHEID.INTERN,
      status: PRIJSSTATUS.GOEDGEKEURD, versie: 'v1', waarde: 420,
      geldig_van: '2026-01-01', goedgekeurd_door: 'inkoop',
    })]);
    assert.equal(prijsVoor('pv_inkoop_per_kwp', { register: reg, op: BINNEN, intern: true }).waarde, 420);
    const publiek = prijsVoor('pv_inkoop_per_kwp', { register: reg, op: BINNEN });
    assert.equal(publiek.bruikbaar, false);
    assert.equal(JSON.stringify(publiek).includes('420'), false);
  });

  test('bereken() raakt de waarde van geen enkele interne post aan', () => {
    /* Het harnas: alle posten zijn goedgekeurd met een waarde, en de interne
       posten krijgen daarna een getter op `waarde` die gooit. Draait
       `bereken()` erdoorheen, dan bestaat er geen codepad dat een interne prijs
       leest.

       De laatste assertie is de CONTROLE OP DE VAL ZELF: `berekenIntern()`
       moet er juist wél op stuklopen. Zonder die helft zou de test ook groen
       zijn op een val die nooit afgaat — wat de eerste versie van deze test
       overkwam, omdat de echte interne posten op ONTBREEKT staan en
       `prijsVoor()` dan weigert vóór hij de waarde leest. */
    const basis = metPrijzen(PRIJSSTATUS.GOEDGEKEURD, { ...VERZONNEN, ...VERZONNEN_INTERN });
    const vallend = {
      ...basis,
      posten: basis.posten.map((p) => {
        if (p.zichtbaarheid !== PRIJSZICHTBAARHEID.INTERN) return p;
        const kopie = { ...p };
        Object.defineProperty(kopie, 'waarde', {
          get() { throw new Error(`de interne waarde van ${p.sleutel} is aangeraakt`); },
          enumerable: true, configurable: true,
        });
        return kopie;
      }),
    };
    const r = bereken({ ...OPSTELLING, bedrijfsgrootte: 'mkb' }, { register: vallend, op: BINNEN });
    assert.equal(r.investeringsindicatie.toonbaar, true, 'de publieke keten hoort gewoon te werken');
    assert.equal(r.terugverdientijd.toonbaar, true);
    assert.doesNotThrow(() => prijsVoor('pv_inkoop_per_kwp', { register: vallend, op: BINNEN }));
    assert.throws(() => berekenIntern({ pv: { kwp: 10 } }, { register: vallend, op: BINNEN }),
      /is aangeraakt/, 'de val gaat niet af, dus deze test bewijst niets');
  });

  test('het resultaat van bereken() bevat geen interne sleutel', () => {
    const r = bereken({ ...OPSTELLING, bedrijfsgrootte: 'mkb' }, { register: metPrijzen(), op: BINNEN });
    const lek = controleerLek(r, { register: ECHT });
    assert.equal(lek.ok, true, JSON.stringify(lek.bevindingen));
  });

  test('berekenIntern draagt een vertrouwelijkheidsmarkering', () => {
    const r = berekenIntern({ pv: { kwp: 100 } }, { register: ECHT, op: BINNEN });
    assert.equal(r.vertrouwelijk, true);
    assert.equal(r.markering, MARKERING_VERTROUWELIJK);
    assert.equal(r.kostprijs.toonbaar, false, 'zonder inkoopprijzen is er geen kostprijs');
    const lek = controleerLek(r, { register: ECHT });
    assert.equal(lek.ok, false, 'een intern resultaat in een publiek artefact moet opvallen');
    assert.ok(lek.bevindingen.some((b) => b.code === 'VERTROUWELIJK'));
  });
});

describe('zonder goedgekeurde prijs staat er geen bedrag in', () => {
  const kaal = bereken({
    pv: { kwp: 91.8, kwh_per_jaar: 88000 },
    laden: { ac_11kw_enkel: 4 },
    bedrijfsgrootte: 'mkb',
  }, { register: ECHT, op: BINNEN });

  test('de vier Vibe-uitkomsten zijn niet toonbaar', () => {
    for (const sleutel of ['investeringsindicatie', 'opbrengstwaarde', 'exploitatiekosten', 'besparing', 'terugverdientijd']) {
      assert.equal(kaal[sleutel].toonbaar, false, `${sleutel} is toonbaar zonder prijs`);
    }
  });

  test('en dragen geen bedrag, geen ondergrens en geen bovengrens', () => {
    for (const sleutel of UITKOMSTSLEUTELS) {
      const u = kaal[sleutel];
      if (u.toonbaar) continue;
      for (const veld of ['bedrag', 'onder', 'boven']) {
        assert.equal(veld in u, false, `${sleutel} draagt '${veld}' terwijl hij niet toonbaar is`);
      }
    }
  });

  test('elke niet-toonbare uitkomst draagt een reden', () => {
    for (const sleutel of UITKOMSTSLEUTELS) {
      const u = kaal[sleutel];
      if (u.toonbaar) continue;
      assert.equal(typeof u.waarom, 'string');
      assert.ok(u.waarom.trim().length > 20, `${sleutel} heeft een nietszeggende reden`);
    }
  });

  test('de reden noemt WELKE posten ontbreken, niet alleen dat er een ontbreekt', () => {
    assert.deepEqual(kaal.investeringsindicatie.ontbrekende_posten,
      ['pv_investering_per_kwp', 'laadstation_ac_investering_per_stuk']);
  });

  test('de module zegt zelf waarom er geen bedrag staat', () => {
    const leeg = bereken({ pv: { kwp: 50, kwh_per_jaar: 45000 } }, { register: ECHT, op: BINNEN });
    assert.equal(leeg.toonbaar, false);
    assert.match(leeg.waarom, /prijsstaffel/);
    assert.equal(leeg.status, PRIJSSTATUS.ONTBREEKT);
  });

  test('de subsidie werkt WEL zonder prijzen van Vibe Energy', () => {
    /* Dat is de eis: de module moet volledig werken zonder prijzen. De
       SPRILA-bedragen zijn van RVO en staan los van de prijsstaffel. */
    assert.equal(kaal.subsidiebedrag.toonbaar, true);
    assert.equal(kaal.subsidiebedrag.bedrag, 3200);
    assert.equal(kaal.toonbaar, true);
  });
});

describe('de terugverdientijd zonder verbruiksgegevens bestaat niet', () => {
  test('zonder verbruik is hij niet toonbaar, met het verbruik als reden', () => {
    const r = bereken({ pv: { kwp: 100, kwh_per_jaar: 90000 } }, { register: metPrijzen(), op: BINNEN });
    assert.equal(r.terugverdientijd.toonbaar, false);
    assert.equal('bedrag' in r.terugverdientijd, false);
    assert.match(r.terugverdientijd.waarom, /verbruiksgegevens/);
    assert.deepEqual(r.terugverdientijd.nodig, ['verbruik.kwh_per_jaar', 'verbruik.eigengebruiksdeel']);
    /* En de investering staat er wél: prijzen zijn er, verbruik niet. Zonder
       deze helft zou de test ook groen zijn als álles weigerde. */
    assert.equal(r.investeringsindicatie.toonbaar, true);
  });

  test('ook de opbrengstwaarde en de besparing vallen dan weg', () => {
    const r = bereken({ pv: { kwp: 100, kwh_per_jaar: 90000 } }, { register: metPrijzen(), op: BINNEN });
    assert.equal(r.opbrengstwaarde.toonbaar, false);
    assert.equal(r.besparing.toonbaar, false);
    assert.match(r.opbrengstwaarde.waarom, /welk deel van de opwek u zelf gebruikt/);
  });

  test('een eigengebruiksdeel buiten 0 tot 1 gooit', () => {
    /* 85 waar 0,85 was bedoeld. Stil weigeren zou als "wij weten het niet"
       aankomen terwijl er een factor honderd in zit. */
    assert.throws(() => bereken({
      pv: { kwp: 10, kwh_per_jaar: 9000 }, verbruik: { eigengebruiksdeel: 85 },
    }, { register: metPrijzen(), op: BINNEN }), /tussen 0 en 1/);
    assert.throws(() => bereken({
      pv: { kwp: 10, kwh_per_jaar: 9000 }, verbruik: { eigengebruiksdeel: -0.1 },
    }, { register: metPrijzen(), op: BINNEN }), /tussen 0 en 1/);
  });

  test('bij een niet-positieve besparing is er geen terugverdientijd', () => {
    /* Een teruglevertarief van nul en bijna geen eigen gebruik: de
       exploitatiekosten overtreffen de opbrengst. Dat is een echte uitkomst en
       geen ontbrekende prijs, dus hij moet mét reden niet-toonbaar zijn in
       plaats van een negatief aantal jaren af te drukken. */
    const reg = metPrijzen(PRIJSSTATUS.GOEDGEKEURD, {
      ...VERZONNEN, elektriciteitstarief_afname_per_kwh: 0.01, teruglevertarief_per_kwh: 0,
    });
    const r = bereken({ ...OPSTELLING, verbruik: { eigengebruiksdeel: 0.05 } }, { register: reg, op: BINNEN });
    assert.equal(r.besparing.toonbaar, true);
    assert.ok(r.besparing.bedrag < 0, `besparing was ${r.besparing.bedrag}`);
    assert.equal(r.terugverdientijd.toonbaar, false);
    assert.match(r.terugverdientijd.waarom, /niet positief/);
  });
});

describe('met een volledig vastgestelde staffel rekent de keten door', () => {
  const r = bereken({ ...OPSTELLING, bedrijfsgrootte: 'mkb' }, { register: metPrijzen(), op: BINNEN });

  test('investeringsindicatie: 100 kWp x 1.000', () => {
    assert.equal(r.investeringsindicatie.toonbaar, true);
    assert.equal(r.investeringsindicatie.bedrag, 100000);
    assert.equal(r.investeringsindicatie.status, PRIJSSTATUS.GOEDGEKEURD);
  });

  test('opbrengstwaarde: eigen gebruik tegen afnametarief, de rest tegen teruglevering', () => {
    assert.equal(r.opbrengstwaarde.bedrag, 15300);
  });

  test('exploitatiekosten: onderhoud plus verzekering over de investering', () => {
    assert.equal(r.exploitatiekosten.bedrag, 1400);
  });

  test('besparing en terugverdientijd', () => {
    assert.equal(r.besparing.bedrag, 13900);
    assert.equal(r.terugverdientijd.bedrag, 7.2);
    assert.equal(r.terugverdientijd.eenheid, 'jaar');
  });

  test('elke toonbare uitkomst draagt OF een bedrag OF een bandbreedte', () => {
    for (const sleutel of UITKOMSTSLEUTELS) {
      const u = r[sleutel];
      if (!u.toonbaar) continue;
      const bedrag = 'bedrag' in u;
      const band = 'onder' in u && 'boven' in u;
      assert.ok(bedrag !== band, `${sleutel} draagt beide of geen van beide`);
    }
  });

  test('een bandbreedte in kWp levert onder en boven, en GEEN los bedrag', () => {
    /* De dakmodule geeft een bandbreedte in kWp omdat de 3DBAG geen orientatie
       van de dakvlakken levert. Zou hier alleen `bedrag` staan, dan drukt een
       renderer de ondergrens af als wás het de uitkomst. */
    const b = bereken({
      pv: { kwp: 100, kwp_boven: 140, kwh_per_jaar: 90000, kwh_per_jaar_boven: 120000 },
      verbruik: { eigengebruiksdeel: 0.6 },
    }, { register: metPrijzen(), op: BINNEN });
    assert.equal(b.investeringsindicatie.onder, 100000);
    assert.equal(b.investeringsindicatie.boven, 140000);
    assert.equal('bedrag' in b.investeringsindicatie, false);
  });

  test('de besparing rekent de band in de juiste richting', () => {
    /* Ondergrens van de besparing = laagste opbrengst minus HOOGSTE kosten.
       Wie beide ondergrenzen aftrekt, krijgt een te gunstige ondergrens. */
    const b = bereken({
      pv: { kwp: 100, kwp_boven: 140, kwh_per_jaar: 90000, kwh_per_jaar_boven: 120000 },
      verbruik: { eigengebruiksdeel: 0.6 },
    }, { register: metPrijzen(), op: BINNEN });
    const [eOnder, eBoven] = [b.exploitatiekosten.onder, b.exploitatiekosten.boven];
    assert.ok(eBoven > eOnder, 'de exploitatie hoort mee te bewegen met de investering');
    assert.equal(b.besparing.onder, 15300 - eBoven);
    assert.equal(b.besparing.boven, 20400 - eOnder);
  });

  test('de rekenstappen dragen hun bron, en die is eigen werk', () => {
    const stappen = r.investeringsindicatie.stappen;
    assert.ok(stappen.length > 0);
    for (const s of stappen) assert.equal(typeof s.bron, 'string');
    /* De licentiepoort leest deze tekst. 'eigen berekening' valt onder het
       bestaande `_eigen`-patroon van BRONSLEUTEL; een nieuwe bronnaam zou L1
       laten vuren. */
    assert.match(stappen[0].bron, /eigen berekening van Vibe Energy/);
  });

  test('de uitkomst noemt haar grondslag, zodat niemand haar voor een NCW aanziet', () => {
    assert.match(r.terugverdientijd.grondslag, /geen rente, geen inflatie/i);
  });
});

describe('een synthetische prijs werkt alleen in een expliciete testcontext', () => {
  const synth = metPrijzen(PRIJSSTATUS.SYNTHETISCH);

  test('zonder testcontext levert hij geen bedrag', () => {
    const r = bereken({ ...OPSTELLING }, { register: synth, op: BINNEN });
    assert.equal(r.investeringsindicatie.toonbaar, false);
    assert.equal('bedrag' in r.investeringsindicatie, false);
    assert.match(r.investeringsindicatie.waarom, /synthetische prijs/);
  });

  test('en de publieke uitkomst draagt dan NIET het woord SYNTHETISCH', () => {
    /* Anders vuurt controleerLek op een rapport waarin niets synthetisch is
       gebruikt, en wordt de poort uitgezet omdat hij ruist. */
    const r = bereken({ ...OPSTELLING }, { register: synth, op: BINNEN });
    assert.equal(r.investeringsindicatie.status, PRIJSSTATUS.ONTBREEKT);
    assert.equal(controleerLek(r, { register: ECHT }).ok, true);
  });

  test('met testcontext levert hij wél een bedrag', () => {
    const r = bereken({ ...OPSTELLING }, { register: synth, op: BINNEN, testcontext: true });
    assert.equal(r.investeringsindicatie.toonbaar, true);
    assert.equal(r.investeringsindicatie.bedrag, 100000);
    assert.equal(r.investeringsindicatie.status, PRIJSSTATUS.SYNTHETISCH);
    assert.equal(r.status, PRIJSSTATUS.SYNTHETISCH);
  });

  test('en de uitkomst draagt een markering die niet weg te halen is', () => {
    const r = bereken({ ...OPSTELLING }, { register: synth, op: BINNEN, testcontext: true });
    assert.equal(r.markering, MARKERING_SYNTHETISCH);
    assert.equal(r.investeringsindicatie.markering, MARKERING_SYNTHETISCH);
    assert.throws(() => { delete r.markering; }, TypeError);
    assert.throws(() => { r.markering = 'gewoon een prijs'; }, TypeError);
    assert.throws(() => { delete r.investeringsindicatie.markering; }, TypeError);
    /* En hij staat in de JSON, dus hij reist mee naar schijf en over een API. */
    assert.ok(JSON.stringify(r).includes('SYNTHETISCHE PRIJZEN'));
  });

  test('een synthetisch bedrag in een publiek artefact is een bevinding', () => {
    const r = bereken({ ...OPSTELLING }, { register: synth, op: BINNEN, testcontext: true });
    const lek = controleerLek(r, { register: ECHT });
    assert.equal(lek.ok, false);
    assert.ok(lek.bevindingen.some((b) => b.code === 'SYNTHETISCH'));
  });
});

describe('subsidiebedrag — SPRILA', () => {
  test('zonder laadinfrastructuur of batterij is er geen subsidiebedrag', () => {
    const r = bereken({ pv: { kwp: 100, kwh_per_jaar: 90000 }, bedrijfsgrootte: 'mkb' },
      { register: ECHT, op: BINNEN });
    assert.equal(r.subsidiebedrag.toonbaar, false);
    assert.match(r.subsidiebedrag.waarom, /laadinfrastructuur en batterijopslag/);
  });

  test('zonder bedrijfsgrootte is er geen bedrag — het mkb krijgt het dubbele', () => {
    const r = bereken({ laden: { ac_11kw_enkel: 4 } }, { register: ECHT, op: BINNEN });
    assert.equal(r.subsidiebedrag.toonbaar, false);
    assert.equal('bedrag' in r.subsidiebedrag, false);
    assert.deepEqual(r.subsidiebedrag.nodig, ['bedrijfsgrootte']);
  });

  test('een onbekende bedrijfsgrootte gooit in plaats van stil te weigeren', () => {
    /* Stil weigeren komt aan als "u krijgt geen subsidie", en dat is het
       duurste foute antwoord dat deze module kan geven. */
    assert.throws(() => bereken({ laden: { ac_11kw_enkel: 4 }, bedrijfsgrootte: 'zzp' },
      { register: ECHT, op: BINNEN }), /mkb of grootbedrijf/);
  });

  test('onder de ondergrens van 2.500 euro per locatie is er geen subsidie', () => {
    const r = bereken({ laden: { ac_11kw_enkel: 1 }, bedrijfsgrootte: 'mkb' },
      { register: ECHT, op: BINNEN });
    assert.equal(r.subsidiebedrag.toonbaar, false);
    assert.equal('bedrag' in r.subsidiebedrag, false);
    assert.match(r.subsidiebedrag.waarom, /€ 800/);
    assert.match(r.subsidiebedrag.waarom, /€ 2\.500/);
  });

  test('vier AC-stations van 11 kW halen de ondergrens net', () => {
    /* De meting noemt dit expliciet: minimaal vier AC-laadstations van 11 kW om
       de ondergrens te halen. 4 x 800 = 3.200. */
    const r = bereken({ laden: { ac_11kw_enkel: 4 }, bedrijfsgrootte: 'mkb' },
      { register: ECHT, op: BINNEN });
    assert.equal(r.subsidiebedrag.bedrag, 3200);
    const groot = bereken({ laden: { ac_11kw_enkel: 4 }, bedrijfsgrootte: 'grootbedrijf' },
      { register: ECHT, op: BINNEN });
    assert.equal(groot.subsidiebedrag.toonbaar, false, '4 x 400 = 1.600 blijft onder de ondergrens');
  });

  test('een DC-station van 240 kW levert de band vanaf 220 kW op', () => {
    const r = bereken({ laden: { dc: [{ vermogen_kw: 240, aantal: 1 }] }, bedrijfsgrootte: 'mkb' },
      { register: ECHT, op: BINNEN });
    assert.equal(r.subsidiebedrag.bedrag, 31000);
    assert.match(r.subsidiebedrag.stappen[0].wat, /band 220–350 kW/);
  });

  test('een te klein DC-station sluit de rest van de aanvraag niet uit', () => {
    /* Een station onder 20 kW valt buiten de regeling. Dat mag de vier
       AC-stations niet meesleuren: dan zou één klein station de hele subsidie
       laten verdwijnen. */
    const r = bereken({
      laden: { ac_11kw_enkel: 4, dc: [{ vermogen_kw: 10, aantal: 2 }] },
      bedrijfsgrootte: 'mkb',
    }, { register: ECHT, op: BINNEN });
    assert.equal(r.subsidiebedrag.bedrag, 3200);
    assert.match(r.subsidiebedrag.voorbehoud, /buiten de SPRILA-staffel/);
  });

  test('batterijcapaciteit boven de bovengrens wordt afgetopt en dat staat erbij', () => {
    const r = bereken({ batterij: { kwh: 1500 }, bedrijfsgrootte: 'mkb' },
      { register: ECHT, op: BINNEN });
    assert.equal(r.subsidiebedrag.bedrag, 85000, '1.000 kWh x 85, niet 1.500 x 85');
    assert.match(r.subsidiebedrag.voorbehoud, /niet subsidiabel/);
  });

  test('een groot bedrijf krijgt 60 euro per kWh, niet 85', () => {
    const r = bereken({ batterij: { kwh: 200 }, bedrijfsgrootte: 'grootbedrijf' },
      { register: ECHT, op: BINNEN });
    assert.equal(r.subsidiebedrag.bedrag, 12000);
  });

  test('het voorbehoud noemt de overtekening met de gemeten bedragen', () => {
    /* De harde meting: het budget voor de twee hoofdcategorieen was op
       20 november 2026 al overtekend. Een subsidiebedrag zonder dat voorbehoud
       stuurt een klant een budget in dat er niet is. */
    const r = bereken({ laden: { ac_11kw_enkel: 4 }, bedrijfsgrootte: 'mkb' },
      { register: ECHT, op: BINNEN });
    assert.match(r.subsidiebedrag.voorbehoud, /overtekend/);
    assert.match(r.subsidiebedrag.voorbehoud, /2\.263\.602/);
    assert.match(r.subsidiebedrag.voorbehoud, /volgorde van datum binnenkomst/);
    assert.match(r.subsidiebedrag.voorbehoud, /NIET getoetst/);
  });

  test('de bron van een subsidiestap is RVO en niet Vibe Energy', () => {
    const r = bereken({ laden: { ac_11kw_enkel: 4 }, bedrijfsgrootte: 'mkb' },
      { register: ECHT, op: BINNEN });
    assert.match(r.subsidiebedrag.stappen[0].bron, /RVO/);
    assert.equal(/Vibe Energy/.test(r.subsidiebedrag.stappen[0].bron), false);
  });

  test('na 18 december 2026 is het hele subsidiebedrag verlopen', () => {
    const r = bereken({ laden: { ac_11kw_enkel: 4 }, bedrijfsgrootte: 'mkb' },
      { register: ECHT, op: NA });
    assert.equal(r.subsidiebedrag.toonbaar, false);
    assert.equal(r.subsidiebedrag.status, PRIJSSTATUS.VERLOPEN);
    assert.equal('bedrag' in r.subsidiebedrag, false);
  });

  test('de subsidie gaat van de investering af in de terugverdientijd', () => {
    const r = bereken({
      ...OPSTELLING, laden: { ac_11kw_enkel: 4 }, bedrijfsgrootte: 'mkb',
    }, { register: metPrijzen(), op: BINNEN });
    /* Investering 100.000 + 4 AC-stations (geen prijs!) ⇒ de investering
       weigert, dus ook de terugverdientijd. Dat is de bedoeling: een halve
       investering is geen investering. */
    assert.equal(r.investeringsindicatie.toonbaar, false);
    assert.equal(r.terugverdientijd.toonbaar, false);
    assert.ok(r.investeringsindicatie.ontbrekende_posten.includes('laadstation_ac_investering_per_stuk'));
  });
});

describe('controleerLek', () => {
  test('een interne postsleutel als objectsleutel', () => {
    const u = controleerLek({ modules: [{ prijzen: { pv_inkoop_per_kwp: 420 } }] }, { register: ECHT });
    assert.equal(u.ok, false);
    const b = u.bevindingen.find((x) => x.code === 'INTERNE_POST');
    assert.ok(b);
    assert.equal(b.waar, '$.modules[0].prijzen.pv_inkoop_per_kwp');
  });

  test('een interne postsleutel in een tekst', () => {
    const u = controleerLek({ blokken: [{ tekst: 'berekend uit pv_inkoop_per_kwp maal het vermogen' }] },
      { register: ECHT });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.sleutel === 'pv_inkoop_per_kwp'));
  });

  test('een prijspost met zichtbaarheid INTERN', () => {
    const u = controleerLek({ post: { zichtbaarheid: 'INTERN' } }, { register: ECHT });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => /zichtbaarheid INTERN/.test(b.waarom)));
  });

  test('een veldnaam die een marge of een inkoopprijs aanduidt', () => {
    for (const veld of ['brutomarge_pct', 'kostprijs', 'inkoop_per_kwp', 'marge_euro', 'montage_uurtarief_intern']) {
      const u = controleerLek({ [veld]: 1 }, { register: ECHT });
      assert.equal(u.ok, false, `'${veld}' kwam er doorheen`);
    }
  });

  test('het kale woord "marge" is GEEN bevinding', () => {
    /* GEMETEN BOTSING. `pdf.mjs` exporteert `A4_PT = { breedte, hoogte, marge }`
       — een paginamarge in punten. Een poort die daarop vuurt, wordt binnen een
       week uitgezet, en een uitgezette poort vindt niets. */
    const u = controleerLek({ A4_PT: { breedte: 595.28, hoogte: 841.89, marge: 1.5 } }, { register: ECHT });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('het woord marge in proza is GEEN bevinding', () => {
    const u = controleerLek({ tekst: 'Dat valt binnen de marge van het model.' }, { register: ECHT });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('een te diep genest object levert een bevinding in plaats van stilte', () => {
    /* Een poort die stil stopt op een dieptelimiet, meldt groen over een deel
       dat hij niet heeft gezien. */
    let diep = { pv_inkoop_per_kwp: 420 };
    for (let i = 0; i < 40; i += 1) diep = { laag: diep };
    const u = controleerLek(diep, { register: ECHT });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'DIEPTE'));
  });

  test('een cyclisch object loopt niet vast en is geen bevinding', () => {
    const a = { naam: 'rapport' };
    a.zelf = a;
    const u = controleerLek(a, { register: ECHT });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('een schoon rapportobject levert niets op', () => {
    const u = controleerLek({
      modules: [{ sleutel: 'dak', blokken: [{ regels: [{ label: 'Dakoppervlak', waarde: '800 m²', bron: '3DBAG' }] }] }],
    }, { register: ECHT });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('het register zelf hoort nooit gepubliceerd te worden', () => {
    /* Het bevat de interne posten; als iemand het hele register in een
       API-respons hangt, moet de poort dat zien. */
    const u = controleerLek(ECHT, { register: ECHT });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.length >= internePosten(ECHT).length);
  });
});

describe('bewaakPubliekeUitkomst is de uitgangscontrole', () => {
  test('een niet-toonbare uitkomst met een bedrag erin gooit', () => {
    assert.throws(() => bewaakPubliekeUitkomst({
      investeringsindicatie: { toonbaar: false, waarom: 'geen prijs', bedrag: 0 },
    }, { register: ECHT }), /draagt 'bedrag'/);
  });

  test('een niet-toonbare uitkomst zonder reden gooit', () => {
    assert.throws(() => bewaakPubliekeUitkomst({
      investeringsindicatie: { toonbaar: false },
    }, { register: ECHT }), /zonder 'waarom'/);
  });

  test('een toonbare uitkomst zonder bedrag en zonder band gooit', () => {
    assert.throws(() => bewaakPubliekeUitkomst({
      besparing: { toonbaar: true },
    }, { register: ECHT }), /geen bedrag en geen bandbreedte/);
  });

  test('een toonbare uitkomst met bedrag EN band gooit', () => {
    assert.throws(() => bewaakPubliekeUitkomst({
      besparing: { toonbaar: true, bedrag: 10, onder: 8, boven: 12 },
    }, { register: ECHT }), /zowel een bedrag als een bandbreedte/);
  });

  test('een interne sleutel in de uitkomst gooit', () => {
    assert.throws(() => bewaakPubliekeUitkomst({
      investeringsindicatie: {
        toonbaar: true, bedrag: 100000, stappen: [{ wat: 'marge', bron: 'brutomarge_doel_deel' }],
      },
    }, { register: ECHT }), /interne of synthetische gegevens/);
  });

  test('een schone uitkomst gaat erdoor', () => {
    const r = bereken({ ...OPSTELLING, bedrijfsgrootte: 'mkb' }, { register: metPrijzen(), op: BINNEN });
    assert.doesNotThrow(() => bewaakPubliekeUitkomst(r, { register: ECHT }));
  });
});
