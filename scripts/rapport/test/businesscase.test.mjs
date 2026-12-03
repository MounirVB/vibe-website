/* ============================================================================
   TOETS — NIVEAU 3: DE TECHNISCHE EN FINANCIËLE BUSINESSCASE
   ----------------------------------------------------------------------------
   §8 niveau 3 vraagt twintig onderwerpen en bindt ze met één regel: uitsluitend
   goedgekeurde parameters, of expliciet ingevoerde projectprijzen, en
   testprijzen nooit als publieke prijs.

   DRIE DINGEN DIE DEZE TOETS BEWAAKT, en alle drie zijn tijdens de bouw
   werkelijk fout gegaan:

   1. GEEN DIMENSIE ZONDER GEGEVEN. Zonder kwartierdata is er geen piek, dus
      geen peak shaving en geen batterij op vermogen. Dan hoort er een
      WEIGERING te staan met het ontbrekende gegeven — niet een schatting die
      als berekening leest.

   2. DE UITKOMSTVORM VAN DE REKENKERN IS `bedrag`, NIET `jaren`. Een eerste
      versie van de scenario's las `terugverdientijd.jaren` en kreeg bij elk
      scenario `null`, terwijl de kern 21,8 / 16,0 / 12,7 / 9,9 jaar opleverde.
      Een scenario dat stil `null` afdrukt, leest als "niet te berekenen".

   3. EEN PROJECTPRIJS IS GEEN PRIJSLIJST. Hij vult alleen een ONTBREKENDE
      post, hij draagt de naam van wie hem invoerde, en hij mag niet buiten een
      projectcontext worden gebruikt.

   DE MEETLAT KOMT UIT DE TOETS EN NIET UIT DE MODULE: de verwachte dimensies
   staan hieronder uitgerekend met de hand, zodat een verschoven aanname
   opvalt in plaats van mee te schuiven.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  businesscase, dimensioneerPv, piek, dimensioneerBatterij,
  dimensioneerPeakshaving, eigengebruik, AANNAMES,
} from '../businesscase.mjs';
import { projectregister, watOntbreekt, eisProjectcontext, CONTEXT } from '../financieel/projectprijzen.mjs';
import { HERKOMSTKLASSE } from '../contracten.mjs';

/* Een niveau-1 rapportage met een gemeten dak van 800 m². */
const RAPPORT = {
  modules: [{
    sleutel: 'dak', status: 'GEREED',
    blokken: [{ soort: 'kenmerken', regels: [{ label: 'Dakoppervlak', waarde: '800 m²' }] }],
  }],
};

/* De acht posten die een volledige businesscase nodig heeft, met bedragen die
   uitdrukkelijk PROEFbedragen zijn. */
const PROEFPRIJZEN = {
  pv_investering_per_kwp: 620,
  onderhoud_pv_per_kwp_per_jaar: 9,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.19,
  teruglevertarief_per_kwh: 0.05,
  batterij_investering_per_kwh: 410,
  ems_investering_per_locatie: 8500,
  monitoring_per_locatie_per_jaar: 480,
};

const VOLLEDIG = {
  aansluiting: '3x80A', transportvermogen_kw: 250, jaarverbruik_kwh: 480000,
  teruglevering_kwh: 12000,
  energiefacturen: { naam: 'jaarnota.pdf', bytes: 220000 },
  kwartierdata: { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 },
  bestaande_zonnepanelen: 0, bestaande_batterij_kwh: 0, ems_aanwezig: false,
};

function proefregister(prijzen = PROEFPRIJZEN) {
  const r = projectregister({ prijzen, project: 'toets', door: 'de toetssuite', op: '2026-12-03' });
  assert.ok(r.ok, `het proefregister kon niet worden gebouwd: ${r.waarom}`);
  return r.register;
}

describe('de dimensionering', () => {
  test('PV komt uit het gemeten dak, met de drie gronden erbij', () => {
    /* MET DE HAND: 800 m² × 0,60 bruikbaar × 0,21 kWp/m² = 100,8 kWp.
       Schuift een van die twee aannames, dan valt deze haak om — en dat hoort,
       want de managementsamenvatting rekent met dezelfde twee. */
    const pv = dimensioneerPv({ rapport: RAPPORT, gegevens: {}, opbrengstPerKwp: 950 });
    assert.equal(pv.ok, true);
    assert.equal(pv.kwp_totaal, 100.8);
    assert.equal(pv.kwh_per_jaar, Math.round(100.8 * 950));
    assert.equal(pv.grond.length >= 3, true, 'elke dimensie noemt zijn grond');
    assert.match(pv.grond[0], /800 m²/);
    assert.ok(pv.voorbehoud, 'zonder opgave van bestaand vermogen hoort daar een voorbehoud bij');
  });

  test('bestaand vermogen wordt van de bovengrens afgetrokken', () => {
    const pv = dimensioneerPv({
      rapport: RAPPORT,
      gegevens: { bestaande_zonnepanelen: { waarde: 40 } },
      opbrengstPerKwp: 950,
    });
    assert.equal(pv.kwp_nieuw, 60.8);
    assert.ok(!pv.voorbehoud, 'met een opgave hoort het voorbehoud te verdwijnen');
  });

  test('zonder dakmodule weigert PV met het ontbrekende gegeven', () => {
    const pv = dimensioneerPv({ rapport: { modules: [] }, gegevens: {} });
    assert.equal(pv.ok, false);
    assert.deepEqual(pv.ontbreekt, ['dakoppervlak uit niveau 1']);
  });

  test('zonder kwartierdata is er GEEN piek, en dus geen schatting', () => {
    const p = piek({ gegevens: { transportvermogen_kw: { waarde: 250 } } });
    assert.equal(p.ok, false);
    assert.deepEqual(p.ontbreekt, ['kwartierdata']);
    assert.match(p.waarom, /profiel uit een ander pand/,
      'de reden hoort te zeggen WAAROM er niet geschat wordt');
  });

  test('met kwartierdata maar zonder analyse is dat een VERWERKINGSstap', () => {
    /* Het onderscheid doet ertoe voor wie de volgende stap moet zetten: een
       ontbrekend gegeven is iets voor de klant, een onuitgevoerde analyse is
       iets voor ons. */
    const p = piek({
      gegevens: { kwartierdata: { waarde: { naam: 'k.csv' } }, transportvermogen_kw: { waarde: 250 } },
    });
    assert.equal(p.ok, false);
    assert.match(p.ontbreekt[0], /analyse/);
    assert.ok(!p.ontbreekt.includes('kwartierdata'), 'het bestand IS er; het is niet gelezen');
  });

  test('de gemeten piek is AFGELEID en niet door de gebruiker verstrekt', () => {
    /* Het bestand is van de klant, de piek is onze lezing ervan. Dat verschil
       bepaalt of een lezer het getal aan ons of aan zichzelf mag toerekenen. */
    const p = piek({
      gegevens: { kwartierdata: { waarde: { naam: 'k.csv' } }, transportvermogen_kw: { waarde: 250 } },
      analyse: { piek_kw: 310 },
    });
    assert.equal(p.ok, true);
    assert.equal(p.piek_kw, 310);
    assert.equal(p.boven_contract_kw, 60);
    assert.equal(p.herkomst, HERKOMSTKLASSE.AFGELEID);
  });

  test('de batterij volgt de piek, en de peakshaving volgt de batterij', () => {
    /* MET DE HAND: 310 kW × 0,20 af te toppen = 62 kW; × 2 uur = 124 kWh;
       310 − 62 = 248 kW, en dat is onder de 250 kW van het contract. */
    const p = piek({
      gegevens: { kwartierdata: { waarde: { naam: 'k.csv' } }, transportvermogen_kw: { waarde: 250 } },
      analyse: { piek_kw: 310 },
    });
    const bat = dimensioneerBatterij({ gegevens: {}, piekuitkomst: p });
    assert.equal(bat.kw, 62);
    assert.equal(bat.kwh, 124);
    assert.equal(bat.grondslag, 'PIEKAFTOPPING');

    const peak = dimensioneerPeakshaving({ piekuitkomst: p, batterij: bat });
    assert.equal(peak.piek_na_kw, 248);
    assert.equal(peak.onder_contract, true);
  });

  test('zonder piek kan de batterij nog op TERUGLEVERING, met een voorbehoud', () => {
    /* Een tweede, zelfstandige grondslag: wie meer teruglevert dan hij
       gebruikt, heeft een opslagvraag die niets met de piek te maken heeft. */
    const p = piek({ gegevens: {} });
    const bat = dimensioneerBatterij({
      gegevens: { teruglevering_kwh: { waarde: 36500 } },
      piekuitkomst: p,
      pvuitkomst: { ok: true },
    });
    assert.equal(bat.ok, true);
    assert.equal(bat.grondslag, 'TERUGLEVERING');
    assert.ok(bat.voorbehoud, 'een maat uit een JAARtotaal hoort een voorbehoud te dragen');
    assert.equal(bat.herkomst, HERKOMSTKLASSE.AFGELEID);
  });

  test('en zonder beide weigert de batterij', () => {
    const bat = dimensioneerBatterij({ gegevens: {}, piekuitkomst: piek({ gegevens: {} }) });
    assert.equal(bat.ok, false);
    assert.ok(bat.ontbreekt.length > 0);
  });

  test('het eigengebruiksdeel is een BOVENGRENS uit jaartotalen, met voorbehoud', () => {
    /* 480.000 kWh verbruik tegen 95.760 kWh opwek geeft een bovengrens van
       100 %; de ontwerpaanname van 35 % is lager en wint dus. */
    const eg = eigengebruik({
      gegevens: { jaarverbruik_kwh: { waarde: 480000 } },
      pvuitkomst: { ok: true, kwh_per_jaar: 95760 },
    });
    assert.equal(eg.deel, AANNAMES.eigengebruikZonderData.waarde);
    assert.equal(eg.gemeten, false, 'twee jaartotalen zijn geen meting van gelijktijdigheid');
    assert.ok(eg.voorbehoud);

    /* En omgekeerd: wie weinig verbruikt en veel opwekt, zit ONDER de aanname. */
    const laag = eigengebruik({
      gegevens: { jaarverbruik_kwh: { waarde: 20000 } },
      pvuitkomst: { ok: true, kwh_per_jaar: 95760 },
    });
    assert.ok(laag.deel < AANNAMES.eigengebruikZonderData.waarde,
      'met weinig verbruik kan het eigengebruik niet op de ontwerpaanname blijven staan');
  });
});

describe('de projectprijzen', () => {
  test('watOntbreekt() noemt bestaande posten en geen verzonnen sleutels', () => {
    const w = watOntbreekt({ invoer: { pv: { kwp: 100, kwh_per_jaar: 95000 }, batterij: { kwh: 124 }, ems: true } });
    assert.ok(w.ontbreekt.length > 0);
    const onbekend = w.ontbreekt.filter((o) => o.status === 'ONBEKEND');
    assert.deepEqual(onbekend.map((o) => o.sleutel), [],
      'deze sleutels staan niet in het register; dan meldt de functie een post die niemand kan vullen');
    assert.ok(w.hoe, 'de uitkomst hoort te zeggen WAT de aanroeper moet doen');
  });

  test('een projectprijs vult alleen wat ONTBREEKT', () => {
    const r = projectregister({
      prijzen: { sprila_ondergrens_per_locatie: 1 },
      project: 'toets', door: 'de toetssuite',
    });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /GOEDGEKEURD/,
      'een vastgestelde prijs overschrijven is een besluit van de directie en geen calculatiehandeling');
  });

  test('een interne post wordt nooit met een projectprijs gevuld', () => {
    const r = projectregister({
      prijzen: { pv_inkoop_per_kwp: 400 }, project: 'toets', door: 'de toetssuite',
    });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /interne post/);
  });

  test('zonder NAAM is er geen projectprijs', () => {
    const r = projectregister({ prijzen: { pv_investering_per_kwp: 620 }, project: 'toets' });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /`door` is verplicht/);
  });

  test('de versie draagt het project en een hash van de bedragen', () => {
    /* `door` moet minstens twee tekens zijn — een naam van één letter is geen
       naam. Een eerste versie van deze haak gebruikte 'x' en kreeg daardoor
       `undefined` terug in plaats van een versie; de weigering werkte, de
       toets niet. */
    const een = projectregister({ prijzen: { pv_investering_per_kwp: 620 }, project: 'toets', door: 'de toetssuite', op: '2026-12-03' });
    const twee = projectregister({ prijzen: { pv_investering_per_kwp: 630 }, project: 'toets', door: 'de toetssuite', op: '2026-12-03' });
    assert.ok(een.ok && twee.ok, `het register kon niet worden gebouwd: ${een.waarom || twee.waarom}`);
    assert.match(een.versie, /^projectprijs-toets-[0-9a-f]{10}$/);
    assert.notEqual(een.versie, twee.versie,
      'twee calculaties met andere bedragen moeten een andere versie krijgen, anders is een bedrag niet terug te leiden');
  });

  test('de poort weigert een projectregister buiten een projectcontext', () => {
    const reg = proefregister();
    assert.throws(() => eisProjectcontext(reg, 'PUBLIEKE_PAGINA'), /PROJECTCALCULATIE|OFFERTEVOORBEREIDING/);
    assert.throws(() => eisProjectcontext(reg, undefined), /context/);
    const ok = eisProjectcontext(reg, CONTEXT.PROJECTCALCULATIE);
    assert.equal(ok.projectprijs, true);
    assert.ok(ok.markering);
  });

  test('een GEWOON register komt overal door', () => {
    const uit = eisProjectcontext({ versie: 'prijsregister-0.1.0' }, 'PUBLIEKE_PAGINA');
    assert.equal(uit.projectprijs, false);
  });
});

describe('de volledige businesscase', () => {
  test('zonder projectprijzen staat er GEEN bedrag, met de reden', () => {
    const uit = businesscase({ rapport: RAPPORT, gegevens: VOLLEDIG, analyse: { piek_kw: 310 }, opbrengstPerKwp: 950 });
    assert.equal(uit.ok, true, 'de dimensionering hoort wel te lukken');
    assert.equal(uit.financieel.toonbaar, false);
    assert.match(uit.financieel.waarom, /prijsstaffel/);
    assert.equal(uit.dimensies.pv.ok, true, 'de techniek staat er; alleen het geld niet');
  });

  test('met projectprijzen komt de hele keten door, met de versie in elk bedrag', () => {
    const register = proefregister();
    const uit = businesscase({
      rapport: RAPPORT, gegevens: VOLLEDIG, analyse: { piek_kw: 310 },
      opbrengstPerKwp: 950, register,
    });
    const f = uit.financieel;
    assert.equal(f.toonbaar, true);
    assert.match(f.prijsversie, /^projectprijs-toets-/,
      'elk bedrag hoort terug te leiden naar precies de invoer waarmee het is gemaakt');
    for (const sleutel of ['investeringsindicatie', 'opbrengstwaarde', 'exploitatiekosten', 'besparing', 'terugverdientijd']) {
      assert.equal(f[sleutel].toonbaar, true, `${sleutel} is niet toonbaar: ${f[sleutel].waarom}`);
      assert.match(f[sleutel].prijsversie, /^projectprijs-toets-/);
    }
  });

  test('de netto contante waarde draagt haar twee aannames', () => {
    const uit = businesscase({
      rapport: RAPPORT, gegevens: VOLLEDIG, analyse: { piek_kw: 310 },
      opbrengstPerKwp: 950, register: proefregister(),
    });
    const n = uit.netto_contante_waarde;
    assert.equal(n.toonbaar, true);
    assert.equal(typeof n.bedrag, 'number');
    const stappen = n.stappen.map((s) => s.wat);
    assert.ok(stappen.includes('Disconteringsvoet'), 'een NCW zonder disconteringsvoet is een getal zonder betekenis');
    assert.ok(stappen.includes('Beschouwingsperiode'));
    assert.match(n.grondslag, /ZONDER degradatie/,
      'wat er NIET in zit hoort erbij te staan; drie van die vier zouden de uitkomst gunstiger maken');
  });

  test('de scenario\'s dragen een GETAL en niet stil null', () => {
    /* De gemeten fout: `terugverdientijd.jaren` bestaat niet; het veld heet
       `bedrag`. Alle drie de scenario's drukten daardoor null af terwijl de
       kern 9,1 / 26,3 / 16,0 jaar opleverde. */
    const uit = businesscase({
      rapport: RAPPORT, gegevens: VOLLEDIG, analyse: { piek_kw: 310 },
      opbrengstPerKwp: 950, register: proefregister(),
    });
    assert.equal(uit.scenarios.length, 3);
    for (const s of uit.scenarios) {
      assert.ok(typeof s.terugverdientijd_jaar === 'number',
        `scenario '${s.naam}' draagt geen getal: ${JSON.stringify(s)}`);
      assert.ok(s.terugverdientijd_jaar > 0);
    }
    /* En de scenario's moeten ONDERSCHEIDEND zijn; drie keer hetzelfde getal
       betekent dat de mutatie niet is aangekomen. */
    const uniek = new Set(uit.scenarios.map((s) => s.terugverdientijd_jaar));
    assert.ok(uniek.size >= 2, `alle scenario's geven dezelfde terugverdientijd: ${[...uniek].join(', ')}`);
  });

  test('de gevoeligheid beweegt de uitkomst in de verwachte richting', () => {
    const uit = businesscase({
      rapport: RAPPORT, gegevens: VOLLEDIG, analyse: { piek_kw: 310 },
      opbrengstPerKwp: 950, register: proefregister(),
    });
    const eg = uit.gevoeligheid.filter((g) => g.aanname === 'eigengebruiksdeel');
    assert.ok(eg.length >= 3);
    /* MEER eigengebruik hoort een KORTERE terugverdientijd te geven. Zou dat
       omgekeerd zijn, dan rekent de kern de besparing verkeerd. */
    for (let i = 1; i < eg.length; i += 1) {
      assert.ok(eg[i].terugverdientijd_jaar < eg[i - 1].terugverdientijd_jaar,
        `meer eigengebruik (${eg[i].waarde}) hoort een kortere terugverdientijd te geven dan ${eg[i - 1].waarde}`);
    }
    const dv = uit.gevoeligheid.filter((g) => g.aanname === 'disconteringsvoet');
    assert.ok(dv.length >= 3);
    for (let i = 1; i < dv.length; i += 1) {
      assert.ok(dv[i].netto_contante_waarde < dv[i - 1].netto_contante_waarde,
        'een hogere disconteringsvoet hoort een lagere netto contante waarde te geven');
    }
  });

  test('de vermogensbesparing staat erin ZONDER bedrag, met de ontbrekende post', () => {
    /* Gemeten over alle 32 posten: er is geen prijs per kW gecontracteerd
       transportvermogen. Een tarief verzinnen zou de batterij rendabel maken
       met een getal dat niemand heeft vastgesteld. */
    const uit = businesscase({
      rapport: RAPPORT, gegevens: VOLLEDIG, analyse: { piek_kw: 310 },
      opbrengstPerKwp: 950, register: proefregister(),
    });
    const v = uit.vermogensbesparing;
    assert.equal(v.toonbaar, true);
    assert.equal(v.kw, 62);
    assert.equal(v.bedrag, null, 'een bedrag hier zou verzonnen zijn');
    assert.match(v.waarom_geen_bedrag, /geen prijs per kW/);
    assert.ok(v.benodigde_post, 'de uitkomst hoort te zeggen WELKE post ervoor nodig is');
  });

  test('een ongeldig gegeven weigert de hele businesscase, met het veld erbij', () => {
    const uit = businesscase({
      rapport: RAPPORT,
      gegevens: { ...VOLLEDIG, transportvermogen_kw: 'tweehonderdvijftig' },
      analyse: { piek_kw: 310 }, register: proefregister(),
    });
    assert.equal(uit.ok, false);
    assert.equal(uit.fouten.length, 1);
    assert.equal(uit.fouten[0].sleutel, 'transportvermogen_kw');
  });

  test('de brug terug naar niveau 2 staat in de uitkomst', () => {
    const uit = businesscase({
      rapport: RAPPORT,
      gegevens: { aansluiting: '3x80A', transportvermogen_kw: 250, jaarverbruik_kwh: 480000 },
      opbrengstPerKwp: 950, register: proefregister(),
    });
    assert.ok(uit.nog_nodig.length > 0, 'wat er nog nodig is, hoort in de uitkomst te staan');
    assert.ok(uit.ontsluit_nog.length > 0, 'en met het gevolg erbij');
  });
});
