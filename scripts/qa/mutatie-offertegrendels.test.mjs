/* ============================================================================
   TOETS — DE GRENDELS VAN DE OFFERTEADAPTER BIJTEN (G-d66f1eae)
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT, en het is geen tweede exemplaar van
   `scripts/rapport/offerte/test/overdrachtgaten.test.mjs`.

   Dat bestand meet de GENERATIES, de voorwaarden en de historie. Wat het niet
   meet, is de schemagrendel: `neemAan()` weigert een regel met een veld dat
   het gemeten schema niet kent. Gemeten op 5 december 2026 met mutatie O03 —
   `if (!TOEGESTAAN.has(v))` op `false` — bleef die bundel GROEN. Een adapter
   die een onbekend veld doorlaat, verbergt een schemawijziging tot het moment
   waarop de echte database de insert weigert: buiten dit platform, bij een
   klant, met een offerte die niet is weggeschreven.

   DE OVERIGE GRENDELS STAAN ERBIJ, en elk is een eigen regel uit het gemeten
   schema: `soort` kent alleen catalogus of handmatig, `aantal` moet boven nul
   liggen, `korting_pct` ligt tussen 0 en 100, en het controletotaal moet met
   de regels kloppen. Zonder deze toetsen is van geen van die vier aangetoond
   dat zij werkelijk bijt.

   GEEN NETWERK, GEEN DATABASE. `maakOfferteadapter()` is de geheugenadapter;
   hij schrijft niets weg. De overdracht komt uit de echte keten
   (`businesscase()` → `naarOfferteregels()`) zodat de regels de vorm hebben
   die de route werkelijk oplevert, en wordt daarna GERICHT verminkt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { naarOfferteregels } from '../rapport/offerte/contract.mjs';
import { maakOfferteadapter } from '../rapport/offerte/adapter.mjs';
import { businesscase } from '../rapport/businesscase.mjs';
import { projectregister } from '../rapport/financieel/projectprijzen.mjs';
import { vandaag } from '../rapport/financieel.mjs';

const OP = vandaag();

const RAPPORT = {
  modules: [{
    sleutel: 'dak', status: 'GEREED',
    blokken: [{ soort: 'kenmerken', regels: [{ label: 'Dakoppervlak', waarde: '800 m²' }] }],
  }],
};

const PRIJZEN = {
  pv_investering_per_kwp: 620,
  onderhoud_pv_per_kwp_per_jaar: 9,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.19,
  teruglevertarief_per_kwh: 0.05,
  batterij_investering_per_kwh: 410,
  ems_investering_per_locatie: 8500,
  monitoring_per_locatie_per_jaar: 480,
};

const GEGEVENS = {
  aansluiting: '3x80A', transportvermogen_kw: 250, jaarverbruik_kwh: 480000,
  teruglevering_kwh: 12000,
  energiefacturen: { naam: 'jaarnota.pdf', bytes: 220000 },
  kwartierdata: { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 },
  bestaande_zonnepanelen: 0, bestaande_batterij_kwh: 0, ems_aanwezig: false,
};

const AKKOORD = {
  technisch: { door: 'B. Techniek', op: OP },
  financieel: { door: 'C. Financieel', op: OP },
};

function proefoverdracht() {
  const r = projectregister({ prijzen: PRIJZEN, project: 'toets', door: 'de toetssuite', op: OP });
  assert.ok(r.ok, `het proefregister kon niet worden gebouwd: ${r.waarom}`);
  const bc = businesscase({
    rapport: RAPPORT, gegevens: GEGEVENS, analyse: { piek_kw: 310 },
    opbrengstPerKwp: 950, register: r.register, op: OP,
  });
  assert.equal(bc.ok, true, `de proefcase kwam niet door: ${bc.waarom}`);
  const o = naarOfferteregels(bc, { deal: 'GRENDEL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD });
  assert.equal(o.ok, true, `de overdracht kwam niet door: ${o.waarom}`);
  assert.ok(o.regels.length > 0, 'de proefoverdracht draagt geen regels; dan meet geen enkele toets hier iets');
  return o;
}

/** Een diepe kopie met één regel gericht verminkt. */
function met(o, index, velden) {
  const regels = o.regels.map((r, i) => (i === index ? { ...r, ...velden } : { ...r }));
  for (const [k, v] of Object.entries(velden)) if (v === undefined) delete regels[index][k];
  return { ...o, regels };
}

describe('de offerteadapter laat geen regel door die het schema niet kent', () => {
  test('de onverminkte overdracht komt WEL door', () => {
    /* ZONDER DEZE HAAK MEET GEEN VAN DE TOETSEN HIERONDER IETS. Een adapter
       die alles weigert, is net zo stuk als een die alles doorlaat. */
    const u = maakOfferteadapter().neemAan(proefoverdracht());
    assert.equal(u.ok, true, `de adapter weigert een geldige overdracht: ${u.waarom}`);
    assert.equal(u.generatie, 1);
  });

  test('een ONBEKEND veld op een regel wordt geweigerd, met de veldnaam erbij', () => {
    /* DIT IS DE GRENDEL DIE O03 UITZETTE EN DIE DOOR GEEN ENKELE BESTAANDE
       BUNDEL WERD GEMETEN. Het veld hieronder bestaat niet in het gemeten
       schema; de echte database zou de insert weigeren, en dat gebeurt dan pas
       nadat een mens op 'versturen' heeft gedrukt. */
    const o = met(proefoverdracht(), 0, { verzonnen_kolom: 'ja' });
    const u = maakOfferteadapter().neemAan(o);
    assert.equal(u.ok, false,
      'een regel met een onbekend veld kwam door de adapter. Een adapter die een onbekend veld '
      + 'doorlaat, verbergt een schemawijziging tot de echte database hem weigert — buiten dit '
      + 'platform.');
    assert.match(u.waarom, /verzonnen_kolom/,
      'de weigering hoort het veld te NOEMEN; zonder veldnaam is zij niet te verhelpen');
  });

  test('een GEGENEREERDE kolom is ook een onbekend veld', () => {
    /* `regel_totaal` is in Supabase een gegenereerde kolom en een insert erop
       wordt geweigerd. De HTTP-toets controleert dat de route hem niet
       OPLEVERT; deze toets controleert dat de adapter hem ook niet AANNEEMT. */
    const o = met(proefoverdracht(), 0, { regel_totaal: 1234 });
    const u = maakOfferteadapter().neemAan(o);
    assert.equal(u.ok, false, 'een gegenereerde kolom hoort niet door de adapter te komen');
    assert.match(u.waarom, /regel_totaal/);
  });

  test('elk VERPLICHT veld is werkelijk verplicht', () => {
    const basis = proefoverdracht();
    const verplicht = ['volgorde', 'soort', 'omschrijving', 'aantal', 'eenheid', 'prijs_excl', 'korting_pct'];
    for (const veld of verplicht) {
      assert.ok(Object.hasOwn(basis.regels[0], veld),
        `de keten levert geen \`${veld}\` op; dan meet deze toets een veld dat niet bestaat`);
      const u = maakOfferteadapter().neemAan(met(basis, 0, { [veld]: null }));
      assert.equal(u.ok, false, `een regel zonder \`${veld}\` kwam door de adapter`);
      assert.match(u.waarom, new RegExp(veld));
    }
  });

  test('een onbekende SOORT wordt geweigerd, en de twee bekende niet', () => {
    const basis = proefoverdracht();
    const u = maakOfferteadapter().neemAan(met(basis, 0, { soort: 'verzonnen' }));
    assert.equal(u.ok, false, 'het schema staat alleen catalogus of handmatig toe');
    assert.match(u.waarom, /catalogus|handmatig/);
    for (const soort of ['catalogus', 'handmatig']) {
      const g = maakOfferteadapter().neemAan(met(basis, 0, { soort }));
      assert.equal(g.ok, true, `soort '${soort}' hoort toegestaan te zijn: ${g.waarom}`);
    }
  });

  test('een aantal van nul of negatief wordt geweigerd', () => {
    const basis = proefoverdracht();
    for (const aantal of [0, -1]) {
      const u = maakOfferteadapter().neemAan(met(basis, 0, { aantal }));
      assert.equal(u.ok, false, `aantal ${aantal} kwam door; het schema eist groter dan nul`);
    }
  });

  test('een korting buiten 0–100 wordt geweigerd', () => {
    const basis = proefoverdracht();
    for (const pct of [-1, 101]) {
      const u = maakOfferteadapter().neemAan(met(basis, 0, { korting_pct: pct }));
      assert.equal(u.ok, false, `korting ${pct} % kwam door de adapter`);
    }
    const g = maakOfferteadapter().neemAan(met(basis, 0, { korting_pct: 0 }));
    assert.equal(g.ok, true, 'nul procent korting is geen fout');
  });

  test('een controletotaal dat niet met de regels klopt, wordt geweigerd', () => {
    /* Lopen zij uiteen, dan rekent de overdracht anders dan de database — en
       dat is het soort verschil dat pas bij een klant opvalt. */
    const basis = proefoverdracht();
    const u = maakOfferteadapter().neemAan({ ...basis, controletotaal_excl: basis.controletotaal_excl + 100 });
    assert.equal(u.ok, false, 'een afwijkend controletotaal kwam door de adapter');
    assert.match(u.waarom, /controletotaal/);
  });

  test('zonder BEIDE goedkeuringen neemt de adapter niets aan', () => {
    /* DE TWEEDE GRENDEL OP DEZELFDE EIS. `naarOfferteregels()` weigert al
       zonder goedkeuring; deze adapter weigert nóg een keer. Dat is met opzet
       dubbel — §3 houdt menselijke goedkeuring aan voor definitieve
       commerciële offertes — en beide helften horen gemeten te zijn. */
    const basis = proefoverdracht();
    for (const kant of ['technisch', 'financieel']) {
      const o = { ...basis, goedkeuring: { ...basis.goedkeuring, [kant]: null } };
      const u = maakOfferteadapter().neemAan(o);
      assert.equal(u.ok, false, `zonder ${kant}e goedkeuring kwam de overdracht door de adapter`);
      assert.match(u.waarom, /goedkeuring/);
    }
  });

  test('een overdracht zonder deal of zonder regels is geen offerte', () => {
    const basis = proefoverdracht();
    assert.equal(maakOfferteadapter().neemAan({ ...basis, deal: null }).ok, false);
    assert.equal(maakOfferteadapter().neemAan({ ...basis, regels: [] }).ok, false);
    assert.equal(maakOfferteadapter().neemAan({ ok: false, waarom: 'geen case' }).ok, false);
  });
});
