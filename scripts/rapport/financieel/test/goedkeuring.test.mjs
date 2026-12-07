/* ============================================================================
   GOEDKEURING VAN DE PRIJSVERSIE — TOETSEN
   ----------------------------------------------------------------------------
   node --test "scripts/rapport/financieel/test/*.test.mjs"

   DE NORMALE UITKOMST IS EEN WEIGERING. Het register dat vandaag op schijf
   staat draagt geen goedkeuring, dus `beoordeelPrijsversie()` geeft CONCEPT en
   `rekenMetGoedkeuring()` geeft zes weigeringen zonder één bedrag. Die toets
   staat hier voorop, want hij beschrijft de werkelijke toestand van dit
   systeem en niet een gewenste.

   ALLE GOEDKEURINGEN HIERONDER ZIJN VERZONNEN, en elk register met een
   goedkeuring erin heet `test-`. Er is in deze sessie geen prijslijst van Vibe
   Energy vastgesteld; de bedragen in de synthetische registers staan op status
   SYNTHETISCH en zijn geen prijzen van Vibe Energy.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { PRIJSSTATUS, HERKOMSTKLASSE } from '../../contracten.mjs';
import { laadPrijzen, valideerRegister, UITKOMSTSLEUTELS, bewaakPubliekeUitkomst, internePosten } from '../../financieel.mjs';
import {
  beoordeelPrijsversie, rekenMetGoedkeuring, GOEDKEURINGSSTAAT, GOEDKEURINGSVELDEN,
} from '../goedkeuring.mjs';
import { toetsLek } from '../lekpoort.mjs';

const ECHT = laadPrijzen();
const INTERN = internePosten(ECHT);

/* Vaste datums. Een toets die van de systeemdatum afhangt, is op een
   willekeurige dag rood zonder dat er iets kapot is. */
const OP = '2026-11-30';
const LATER = '2027-06-01';
const EERDER = '2026-01-01';

const OPSTELLING = {
  pv: { kwp: 100, kwh_per_jaar: 90000 },
  verbruik: { kwh_per_jaar: 140000, eigengebruiksdeel: 0.6 },
  bedrijfsgrootte: 'mkb',
};

/* ====================================================================== 1 */
describe('de drie toestanden', () => {
  test('zijn er precies drie, en zij komen uit PRIJSSTATUS', () => {
    /* Een VERSIE kan geen ONTBREEKT en geen SYNTHETISCH zijn; dat zijn
       eigenschappen van een post. Eén woordenschat, drie bruikbare waarden. */
    assert.deepEqual(Object.keys(GOEDKEURINGSSTAAT).sort(), ['CONCEPT', 'GOEDGEKEURD', 'VERLOPEN']);
    for (const w of Object.values(GOEDKEURINGSSTAAT)) {
      assert.ok(Object.values(PRIJSSTATUS).includes(w), `${w} staat niet in PRIJSSTATUS`);
    }
  });

  test('alleen GOEDGEKEURD is bruikbaar', () => {
    assert.equal(beoordeelPrijsversie(metGoedkeuring(), { op: OP }).bruikbaar, true);
    assert.equal(beoordeelPrijsversie(ECHT, { op: OP }).bruikbaar, false);
  });
});

/* ====================================================================== 2 */
describe('het register zoals het vandaag op schijf staat', () => {
  test('is een CONCEPT, want het draagt geen goedkeuring', () => {
    /* GEMETEN: de wortel van data/prijzen/prijsstaffels.json heeft de velden
       versie, opgesteld, toelichting, groepen en posten. Een goedkeurder of
       een vaststellingsdatum staat er niet. */
    const g = beoordeelPrijsversie(ECHT, { op: OP });
    assert.equal(g.staat, GOEDKEURINGSSTAAT.CONCEPT);
    assert.equal(g.bruikbaar, false);
    assert.equal(g.goedgekeurd_door, null);
    assert.equal(g.vastgesteld_op, null);
    assert.match(g.waarom, /draagt geen goedkeuring/);
    for (const veld of GOEDKEURINGSVELDEN) assert.ok(g.waarom.includes(veld), `${veld} wordt niet genoemd`);
  });

  test('en levert dus geen enkel bedrag', () => {
    const r = rekenMetGoedkeuring(OPSTELLING, { register: ECHT, op: OP });
    assert.equal(r.toonbaar, false);
    assert.equal(r.status, GOEDKEURINGSSTAAT.CONCEPT);
    for (const sleutel of UITKOMSTSLEUTELS) {
      assert.equal(r[sleutel].toonbaar, false, sleutel);
      for (const veld of ['bedrag', 'onder', 'boven']) {
        assert.ok(!(veld in r[sleutel]), `${sleutel} draagt '${veld}'`);
      }
      assert.ok(r[sleutel].waarom.trim().length > 0, `${sleutel} weigert zonder reden`);
      assert.equal(r[sleutel].prijsversie, ECHT.versie, sleutel);
    }
  });

  test('het SPRILA-bedrag komt op deze route ook niet door, en dat is geen vergissing', () => {
    /* GEMETEN GEVOLG, hardop genoemd. De zestien SPRILA-posten zijn door RVO
       openbaar gepubliceerd en per post goedgekeurd; `bereken()` geeft daar
       wél een bedrag voor. Op de route naar een KLANTDOCUMENT geldt de regel
       uit de directiebrief: zonder goedgekeurde prijsversie geen bedrag. Wil
       de directie dat anders, dan is dat een besluit en geen codewijziging. */
    const r = rekenMetGoedkeuring({ laden: { ac_11kw_enkel: 4 }, bedrijfsgrootte: 'mkb' }, { register: ECHT, op: OP });
    assert.equal(r.subsidiebedrag.toonbaar, false);
    assert.ok(!('bedrag' in r.subsidiebedrag));
  });

  test('de weigering noemt geen interne prijspost', () => {
    const r = rekenMetGoedkeuring(OPSTELLING, { register: ECHT, op: OP });
    const tekst = JSON.stringify(r);
    for (const s of INTERN) assert.ok(!tekst.includes(s), `de weigering noemt ${s}`);
    assert.equal(toetsLek({ rapport: r, json: tekst, redactie: false }).ok, true);
  });

  test('de weigering doorstaat de bestaande uitgangscontrole', () => {
    /* Niet mijn code die zegt dat er geen bedrag in staat, maar
       `bewaakPubliekeUitkomst()` uit financieel.mjs. */
    const r = rekenMetGoedkeuring(OPSTELLING, { register: ECHT, op: OP });
    assert.doesNotThrow(() => bewaakPubliekeUitkomst(r, { register: ECHT }));
    assert.equal(r.herkomst, HERKOMSTKLASSE.BEREKEND);
  });
});

/* ====================================================================== 3 */
describe('een goedkeuring die niet compleet is, is geen goedkeuring', () => {
  test('zonder goedkeurder', () => {
    const g = beoordeelPrijsversie(metGoedkeuring({ goedgekeurd_door: '   ' }), { op: OP });
    assert.equal(g.staat, GOEDKEURINGSSTAAT.CONCEPT);
    assert.match(g.waarom, /goedkeuring zonder naam is geen goedkeuring/);
  });

  test('zonder vaststellingsdatum', () => {
    const g = beoordeelPrijsversie(metGoedkeuring({ vastgesteld_op: null }), { op: OP });
    assert.equal(g.staat, GOEDKEURINGSSTAAT.CONCEPT);
    assert.match(g.waarom, /wanneer zij is vastgesteld/);
  });

  test('met een vaststellingsdatum in een andere vorm', () => {
    /* '29-11-2026' is lexicografisch groter dan '2026-12-18'. Zou die vorm
       worden geaccepteerd, dan leest elke versie als VERLOPEN — een storing
       die als beleid aankomt. */
    const g = beoordeelPrijsversie(metGoedkeuring({ vastgesteld_op: '30-11-2026' }), { op: OP });
    assert.equal(g.staat, GOEDKEURINGSSTAAT.CONCEPT);
  });

  test('met een datum die niet bestaat', () => {
    const g = beoordeelPrijsversie(metGoedkeuring({ vastgesteld_op: '2026-02-31' }), { op: OP });
    assert.equal(g.staat, GOEDKEURINGSSTAAT.CONCEPT);
  });

  test('met een onleesbare einddatum — en die lezen wij niet als "geen einddatum"', () => {
    const g = beoordeelPrijsversie(metGoedkeuring({ geldig_tot: 'eind 2026' }), { op: OP });
    assert.equal(g.staat, GOEDKEURINGSSTAAT.CONCEPT);
    assert.match(g.waarom, /lezen wij niet als/);
  });

  test('een goedkeuring die nog niet bestond op de peildatum', () => {
    const g = beoordeelPrijsversie(metGoedkeuring({ vastgesteld_op: '2026-12-01' }), { op: OP });
    assert.equal(g.staat, GOEDKEURINGSSTAAT.CONCEPT);
    assert.match(g.waarom, /bestond zij nog niet/);
  });

  test('een goedkeuring die geen object is', () => {
    for (const rommel of ['ja', 42, [], true]) {
      const g = beoordeelPrijsversie({ ...ECHT, goedkeuring: rommel }, { op: OP });
      assert.equal(g.staat, GOEDKEURINGSSTAAT.CONCEPT, JSON.stringify(rommel));
    }
  });

  test('een peildatum in een andere vorm gooit in plaats van stil te weigeren', () => {
    assert.throws(() => beoordeelPrijsversie(ECHT, { op: '30-11-2026' }), /JJJJ-MM-DD/);
    assert.throws(() => beoordeelPrijsversie(ECHT, { op: '2026-13-01' }), /JJJJ-MM-DD/);
  });
});

/* ====================================================================== 4 */
describe('een VERLOPEN prijsversie levert een weigering en geen bedrag', () => {
  test('de versie is verlopen', () => {
    const g = beoordeelPrijsversie(metGoedkeuring({ geldig_tot: '2026-12-31' }), { op: LATER });
    assert.equal(g.staat, GOEDKEURINGSSTAAT.VERLOPEN);
    assert.equal(g.bruikbaar, false);
    assert.match(g.waarom, /verlopen/);
    assert.match(g.waarom, /nieuwe worden vastgesteld/);
  });

  test('en de berekening geeft zes weigeringen zonder bedrag', () => {
    const reg = synthetischRegisterMetGoedkeuring({ geldig_tot: '2026-12-31' });
    const r = rekenMetGoedkeuring(OPSTELLING, { register: reg, op: LATER, testcontext: true });
    assert.equal(r.toonbaar, false);
    assert.equal(r.status, GOEDKEURINGSSTAAT.VERLOPEN);
    for (const sleutel of UITKOMSTSLEUTELS) {
      assert.equal(r[sleutel].toonbaar, false, sleutel);
      assert.equal(r[sleutel].status, GOEDKEURINGSSTAAT.VERLOPEN, sleutel);
      for (const veld of ['bedrag', 'onder', 'boven']) {
        assert.ok(!(veld in r[sleutel]), `${sleutel} draagt '${veld}'`);
      }
    }
  });

  test('dezelfde versie op een datum BINNEN het venster werkt wel', () => {
    const g = beoordeelPrijsversie(metGoedkeuring({ geldig_tot: '2026-12-31' }), { op: OP });
    assert.equal(g.staat, GOEDKEURINGSSTAAT.GOEDGEKEURD);
  });

  test('een versie zonder einddatum verloopt niet', () => {
    const g = beoordeelPrijsversie(metGoedkeuring({ geldig_tot: null }), { op: LATER });
    assert.equal(g.staat, GOEDKEURINGSSTAAT.GOEDGEKEURD);
    assert.match(g.waarom, /geen einddatum/);
  });
});

/* ====================================================================== 5 */
describe('met een goedgekeurde prijsversie rekent de keten door', () => {
  test('de goedkeuring draagt wie, wanneer en tot wanneer', () => {
    const g = beoordeelPrijsversie(metGoedkeuring(), { op: OP });
    assert.equal(g.staat, GOEDKEURINGSSTAAT.GOEDGEKEURD);
    assert.equal(g.goedgekeurd_door, 'proefdirectie (SYNTHETISCH)');
    assert.equal(g.vastgesteld_op, EERDER);
    assert.equal(g.versie, 'test-met-goedkeuring');
  });

  test('elk bedrag draagt zijn prijsversie', () => {
    /* SYNTHETISCHE PRIJZEN — zie de kop van dit bestand. */
    const reg = synthetischRegisterMetGoedkeuring();
    const r = rekenMetGoedkeuring(OPSTELLING, { register: reg, op: OP, testcontext: true });
    const toonbaar = UITKOMSTSLEUTELS.filter((s) => r[s].toonbaar);
    assert.ok(toonbaar.length >= 4, `verwacht meerdere toonbare uitkomsten, niet ${toonbaar.length}`);
    for (const sleutel of toonbaar) {
      assert.equal(r[sleutel].prijsversie, reg.versie, sleutel);
    }
    assert.equal(r.prijsversie, reg.versie);
  });

  test('de uitkomst draagt de goedkeuring zelf, zodat een rapport hem kan afdrukken', () => {
    const reg = synthetischRegisterMetGoedkeuring();
    const r = rekenMetGoedkeuring(OPSTELLING, { register: reg, op: OP, testcontext: true });
    assert.equal(r.goedkeuring.staat, GOEDKEURINGSSTAAT.GOEDGEKEURD);
    assert.equal(r.goedkeuring.vastgesteld_op, EERDER);
    assert.ok(r.goedkeuring.goedgekeurd_door.length > 0);
  });

  test('en de uitkomst blijft schoon van interne posten', () => {
    const reg = synthetischRegisterMetGoedkeuring();
    const r = rekenMetGoedkeuring(OPSTELLING, { register: reg, op: OP, testcontext: true });
    const tekst = JSON.stringify(r);
    for (const s of INTERN) assert.ok(!tekst.includes(s), `de uitkomst noemt ${s}`);
    /* De inkoopprijs is 777,77 bij 100 kWp. Noch het getal noch het product
       mag erin staan — ook niet afgerond. */
    for (const vorm of ['777.77', '777,77', '77777', '77.777']) {
      assert.ok(!tekst.includes(vorm), `de uitkomst draagt ${vorm}`);
    }
  });

  test('een synthetische uitkomst wordt door de lekpoort tegengehouden', () => {
    /* De keten mag doorrekenen met synthetische prijzen, maar het DOCUMENT
       mag er niet mee de deur uit. Dat is de scheiding tussen "een toets mag
       rekenen" en "een klant mag dit zien". */
    const reg = synthetischRegisterMetGoedkeuring();
    const r = rekenMetGoedkeuring(OPSTELLING, { register: reg, op: OP, testcontext: true });
    const u = toetsLek({ rapport: r, json: JSON.stringify(r), redactie: false });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.every((b) => b.code === 'F4'), JSON.stringify(u.bevindingen));
  });
});

/* ========================================================== hulpstukken ==== */

/* ALLE GOEDKEURINGEN EN PRIJZEN HIERONDER ZIJN VERZONNEN. */
const SYNTHETISCHE_GOEDKEURING = {
  goedgekeurd_door: 'proefdirectie (SYNTHETISCH)',
  vastgesteld_op: EERDER,
  geldig_tot: null,
};

/** Het echte register met een VERZONNEN goedkeuring op de wortel. */
function metGoedkeuring(over = {}) {
  return {
    ...ECHT,
    versie: 'test-met-goedkeuring',
    goedkeuring: { ...SYNTHETISCHE_GOEDKEURING, ...over },
  };
}

const SYNTHETISCH_PUBLIEK = {
  pv_investering_per_kwp: 1000,
  onderhoud_pv_per_kwp_per_jaar: 10,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.25,
  teruglevertarief_per_kwh: 0.05,
};
const SYNTHETISCH_INTERN = {
  pv_inkoop_per_kwp: 777.77,
  brutomarge_doel_deel: 0.23,
};

/** Een volledig synthetisch register met prijzen EN een goedkeuring. */
function synthetischRegisterMetGoedkeuring(over = {}) {
  const waarden = { ...SYNTHETISCH_PUBLIEK, ...SYNTHETISCH_INTERN };
  const posten = ECHT.posten.map((p) => {
    if (!(p.sleutel in waarden)) return p;
    return {
      ...p,
      status: PRIJSSTATUS.SYNTHETISCH,
      versie: 'synthetisch-1',
      geldig_van: EERDER,
      geldig_tot: null,
      waarde: waarden[p.sleutel],
      goedgekeurd_door: null,
    };
  });
  return valideerRegister({
    ...ECHT,
    versie: 'test-synthetisch-met-goedkeuring',
    goedkeuring: { ...SYNTHETISCHE_GOEDKEURING, ...over },
    posten,
  }, 'synthetisch testregister');
}
