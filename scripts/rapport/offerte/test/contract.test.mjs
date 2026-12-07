/* ============================================================================
   TOETS — DE OVERDRACHT VAN BUSINESSCASE NAAR OFFERTE
   ----------------------------------------------------------------------------
   §10 vraagt een gestandaardiseerde overdracht, geen dubbele invoer, menselijke
   goedkeuring, en — wanneer de echte offerteomgeving niet bereikbaar is — een
   werkende testadapter met een reproduceerbare integratietest.

   HET CONTRACT IS GEMETEN EN NIET VERZONNEN. Read-only gelezen in
   `~/projects/costa-select-dashboard`, uit `supabase-offerte.sql` en
   `supabase-offerte-generaties.sql`. Daaruit komen de veldnamen, de twee
   toegestane soorten, de check `aantal > 0`, de grens 0–100 op korting, en het
   feit dat `regel_totaal` een GEGENEREERDE kolom is.

   DRIE DINGEN DIE DEZE TOETS BEWAAKT, en twee ervan gingen tijdens de bouw
   werkelijk fout:

   1. GEEN REGEL ZONDER PRIJS. De eerste versie zocht velden `per_eenheid` en
      `hoeveelheid` die niet bestaan, vond niets en viel terug op nul — drie
      offerteregels van € 0. Een regel van € 0 leest als "gratis" terwijl zij
      "wij weten het niet" betekent.
   2. HET CONTROLETOTAAL KOMT UIT OP DE INVESTERING VAN DE REKENKERN. Twee
      onafhankelijke paden, hetzelfde getal: 121.836 euro.
   3. MENSELIJKE GOEDKEURING IS EEN VOORWAARDE. Twee reviews, elk met een
      naam, en zonder beide gebeurt er niets.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { naarOfferteregels, prijsPerEenheidUit, REGELSOORT, nietOpgenomen } from '../contract.mjs';
import { maakOfferteadapter, regelhashVan } from '../adapter.mjs';
import { businesscase } from '../../businesscase.mjs';
import { projectregister } from '../../financieel/projectprijzen.mjs';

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
  technisch: { door: 'B. Techniek', op: '2026-12-03' },
  financieel: { door: 'C. Financieel', op: '2026-12-03' },
};

function proefcase({ prijzen = PRIJZEN } = {}) {
  const r = projectregister({ prijzen, project: 'toets', door: 'de toetssuite', op: '2026-12-03' });
  assert.ok(r.ok, `het proefregister kon niet worden gebouwd: ${r.waarom}`);
  return businesscase({
    rapport: RAPPORT, gegevens: GEGEVENS, analyse: { piek_kw: 310 },
    opbrengstPerKwp: 950, register: r.register,
  });
}

describe('de overdracht weigert zonder goedkeuring', () => {
  test('zonder beide reviews gebeurt er niets', () => {
    const bc = proefcase();
    const geen = naarOfferteregels(bc, { deal: 'DEAL-1', door: 'A. Accountmanager' });
    assert.equal(geen.ok, false);
    assert.match(geen.waarom, /technische EN een financiële goedkeuring/);

    const half = naarOfferteregels(bc, {
      deal: 'DEAL-1', door: 'A. Accountmanager',
      goedkeuring: { technisch: { door: 'B. Techniek' } },
    });
    assert.equal(half.ok, false, 'één review is niet twee');
    assert.match(half.waarom, /financieel ONTBREEKT/);
  });

  test('zonder NAAM van de overdrager gebeurt er niets', () => {
    const bc = proefcase();
    const r = naarOfferteregels(bc, { deal: 'DEAL-1', goedkeuring: AKKOORD });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /`door` is verplicht/);
  });

  test('zonder deal gebeurt er niets', () => {
    const bc = proefcase();
    const r = naarOfferteregels(bc, { door: 'A. Accountmanager', goedkeuring: AKKOORD });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /CRM-deal/);
  });
});

describe('de regels dragen de gemeten prijzen', () => {
  test('drie regels met de prijs per eenheid uit de investeringsindicatie', () => {
    /* MET DE HAND: 62.496 ÷ 100,8 kWp = 620,00 · 50.840 ÷ 124 kWh = 410,00 ·
       8.500 ÷ 1 locatie = 8.500,00. Precies de projectprijzen die erin gingen,
       en dat hoort: de rekenkern heeft ze niet omgerekend. */
    const o = naarOfferteregels(proefcase(), {
      deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD,
    });
    assert.equal(o.ok, true, o.waarom);
    assert.equal(o.regels.length, 3);
    const per = Object.fromEntries(o.regels.map((r) => [r.eenheid, r.prijs_excl]));
    assert.equal(per.kWp, 620);
    assert.equal(per.kWh, 410);
    assert.equal(per.locatie, 8500);
  });

  test('GEEN enkele regel staat op nul', () => {
    /* DE GEMETEN FOUT. De eerste versie zocht velden `per_eenheid` en
       `hoeveelheid` die de rekenkern niet levert, en viel terug op nul. */
    const o = naarOfferteregels(proefcase(), {
      deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD,
    });
    for (const r of o.regels) {
      assert.ok(r.prijs_excl > 0, `'${r.omschrijving}' staat op € ${r.prijs_excl}; dat leest als gratis`);
      assert.ok(r.aantal > 0, 'het schema eist aantal > 0');
    }
  });

  test('ÉÉN ontbrekende prijspost blokkeert ELKE regel, en dat is gemeten', () => {
    /* GEMETEN GEDRAG VAN DE REKENKERN, en het is belangrijker dan het lijkt.
       `investeringsindicatie()` is ALLES-OF-NIETS: ontbreekt één van de
       aangevraagde posten, dan levert zij geen enkele stap — ook niet voor de
       oplossingen waarvan de prijs er wél is.

       Gevolg: zonder `ems_investering_per_locatie` krijgen ook zonnestroom en
       batterij geen prijs, en komt er dus GEEN offerte. Niet drie regels
       waarvan één op nul: nul regels, met de reden.

       Daarom somt `watOntbreekt()` alle acht de posten op in plaats van de
       vier die het meest in het oog lopen — wie er zeven invult, krijgt nog
       steeds geen bedrag. */
    const zonderEms = { ...PRIJZEN };
    delete zonderEms.ems_investering_per_locatie;
    delete zonderEms.monitoring_per_locatie_per_jaar;
    const o = naarOfferteregels(proefcase({ prijzen: zonderEms }), {
      deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD,
    });
    assert.equal(o.ok, false, 'met een ontbrekende post hoort er geen offerte te komen');
    assert.match(o.waarom, /geen enkele oplossing gedimensioneerd met een prijs/);
    assert.ok(Array.isArray(o.nog_nodig),
      'de weigering hoort te zeggen wat er nog nodig is, zodat dit geen doodlopend antwoord is');
  });

  test('het controletotaal komt uit op de investering van de rekenkern', () => {
    /* TWEE ONAFHANKELIJKE PADEN, HETZELFDE GETAL. Lopen zij uiteen, dan rekent
       de offerte anders dan de businesscase, en dat valt pas bij een klant op. */
    const bc = proefcase();
    const o = naarOfferteregels(bc, { deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD });
    assert.equal(o.controletotaal_excl, bc.financieel.investeringsindicatie.bedrag);
    assert.equal(o.controletotaal_excl, 121836);
  });

  test('een projectprijs levert soort HANDMATIG, geen catalogusprijs', () => {
    /* Het gemeten schema zegt: "een vrije tekstregel is toegestaan, maar moet
       als zodanig herkenbaar zijn: dan weet je dat er geen catalogusprijs
       achter zit die iemand kan controleren." Een projectprijs is per
       definitie geen catalogusprijs. */
    const o = naarOfferteregels(proefcase(), {
      deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD,
    });
    assert.equal(o.herkomst.op_projectprijs, true);
    assert.equal(o.herkomst.soort, REGELSOORT.HANDMATIG);
    for (const r of o.regels) assert.equal(r.soort, 'handmatig');
    assert.ok(o.herkomst.markering, 'een projectprijs hoort zijn markering mee te dragen');
  });

  test('geen regel draagt een regel_totaal', () => {
    /* `regel_totaal` is in de database een GEGENEREERDE kolom. Twee plekken
       die hetzelfde totaal berekenen, lopen uiteen zonder dat iemand het ziet. */
    const o = naarOfferteregels(proefcase(), {
      deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD,
    });
    for (const r of o.regels) {
      assert.ok(!Object.hasOwn(r, 'regel_totaal'));
      assert.ok(!Object.hasOwn(r, '_grond'), 'de grond hoort naast de regels te staan, niet erin');
    }
  });

  test('de vermogensbesparing staat in niet_opgenomen met de ontbrekende post', () => {
    const o = naarOfferteregels(proefcase(), {
      deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD,
    });
    const v = o.niet_opgenomen.find((x) => x.oplossing === 'vermogensbesparing');
    assert.ok(v, 'de 62 kW vermogensbesparing hoort benoemd te worden');
    assert.match(v.waarom, /geen prijs per kW/);
  });
});

describe('prijsPerEenheidUit()', () => {
  test('deelt de stapwaarde door de hoeveelheid van DIE oplossing', () => {
    const inv = {
      stappen: [
        { wat: 'Zonnestroom, 100,8 kWp bij € 620 per kWp', waarde: 62496, eenheid: 'euro' },
        { wat: 'Batterijopslag, 124 kWh bij € 410 per kWh', waarde: 50840, eenheid: 'euro' },
      ],
    };
    assert.equal(prijsPerEenheidUit(inv, /zonnestroom/i, 100.8), 620);
    assert.equal(prijsPerEenheidUit(inv, /batterij/i, 124), 410);
  });

  test('geeft null bij een ontbrekende stap of een hoeveelheid van nul', () => {
    const inv = { stappen: [{ wat: 'Zonnestroom', waarde: 1000 }] };
    assert.equal(prijsPerEenheidUit(inv, /batterij/i, 10), null);
    assert.equal(prijsPerEenheidUit(inv, /zonnestroom/i, 0), null);
    assert.equal(prijsPerEenheidUit(null, /zonnestroom/i, 10), null);
  });
});

describe('de testadapter', () => {
  test('neemt het contract aan en maakt generatie 1', () => {
    const ad = maakOfferteadapter();
    const o = naarOfferteregels(proefcase(), { deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD });
    const u = ad.neemAan(o);
    assert.equal(u.ok, true, u.waarom);
    assert.equal(u.nieuw, true);
    assert.equal(u.generatie, 1);
    assert.equal(u.offerte.offerte_status, 'CONCEPT');
    assert.equal(u.offerte.waarde, 121836);
  });

  test('dezelfde regels opnieuw leveren GEEN nieuwe generatie', () => {
    /* Anders groeit het generatienummer bij elke klik en betekent het niets. */
    const ad = maakOfferteadapter();
    const o = naarOfferteregels(proefcase(), { deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD });
    ad.neemAan(o);
    const twee = ad.neemAan(o);
    assert.equal(twee.nieuw, false);
    assert.equal(twee.generatie, 1);
    assert.equal(ad.generaties('DEAL-1').length, 1);
  });

  test('gewijzigde regels leveren WEL een nieuwe generatie', () => {
    const ad = maakOfferteadapter();
    const o = naarOfferteregels(proefcase(), { deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD });
    ad.neemAan(o);
    const anders = {
      ...o,
      regels: o.regels.map((r, i) => (i === 0 ? { ...r, prijs_excl: 640 } : r)),
    };
    anders.regelhash = regelhashVan(anders.regels);
    anders.controletotaal_excl = Number(anders.regels
      .reduce((n, r) => n + r.aantal * r.prijs_excl * (1 - r.korting_pct / 100), 0).toFixed(2));
    const twee = ad.neemAan(anders);
    assert.equal(twee.nieuw, true);
    assert.equal(twee.generatie, 2);
  });

  test('zij verstuurt NIETS, en dat is zichtbaar', () => {
    const ad = maakOfferteadapter();
    assert.equal(typeof ad.verstuur, 'undefined', 'er hoort geen verstuurfunctie te bestaan');
    const o = naarOfferteregels(proefcase(), { deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD });
    const u = ad.neemAan(o);
    assert.equal(u.offerte.offerte_verstuurd_op, null);
    const t = ad.toestand();
    assert.equal(t.verstuurd, 0);
    assert.ok(t.waarom_nul_verstuurd, 'nul verstuurd hoort zijn reden te dragen');
  });

  test('een onbekend veld in een regel wordt geweigerd', () => {
    /* Een adapter die een onbekend veld doorlaat, verbergt een schemawijziging
       tot het moment dat de echte database hem weigert. */
    const ad = maakOfferteadapter();
    const o = naarOfferteregels(proefcase(), { deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD });
    const vies = { ...o, regels: [{ ...o.regels[0], marge_pct: 22 }] };
    const u = ad.neemAan(vies);
    assert.equal(u.ok, false);
    assert.match(u.waarom, /onbekende veld 'marge_pct'/);
  });

  test('een verkeerde soort, een nul-aantal en een korting buiten 0-100 worden geweigerd', () => {
    const ad = maakOfferteadapter();
    const o = naarOfferteregels(proefcase(), { deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD });
    for (const [veld, waarde, patroon] of [
      ['soort', 'verzonnen', /soort 'verzonnen' bestaat niet/],
      ['aantal', 0, /groter dan nul/],
      ['korting_pct', 120, /buiten 0–100/],
    ]) {
      const u = ad.neemAan({ ...o, regels: [{ ...o.regels[0], [veld]: waarde }] });
      assert.equal(u.ok, false, `${veld}=${waarde} werd aangenomen`);
      assert.match(u.waarom, patroon);
    }
  });

  test('een controletotaal dat niet klopt wordt geweigerd', () => {
    /* Dan rekent de overdracht anders dan de offerte, en dat valt pas bij een
       klant op. */
    const ad = maakOfferteadapter();
    const o = naarOfferteregels(proefcase(), { deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD });
    const u = ad.neemAan({ ...o, controletotaal_excl: 999 });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /wijkt af/);
  });

  test('zonder beide goedkeuringen neemt de adapter niets aan', () => {
    const ad = maakOfferteadapter();
    const o = naarOfferteregels(proefcase(), { deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD });
    const u = ad.neemAan({ ...o, goedkeuring: { technisch: { door: 'B. Techniek' } } });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /beide goedkeuringen/);
  });
});

describe('nietOpgenomen()', () => {
  test('noemt elke dimensie die niet kon worden bepaald, met de reden', () => {
    const bc = businesscase({
      rapport: { modules: [] },
      gegevens: { aansluiting: '3x80A', jaarverbruik_kwh: 480000 },
    });
    const uit = nietOpgenomen(bc);
    assert.ok(uit.length > 0);
    for (const x of uit) assert.ok(x.waarom, `${x.oplossing} zonder reden`);
  });
});
