/* ============================================================================
   TOETS — DE VIJF GATEN IN DE OVERDRACHT NAAR DE OFFERTE
   ----------------------------------------------------------------------------
   Elk van de vijf is op 3 en 4 december 2026 gemeten op de code zoals zij was,
   en elke toets hieronder is ROOD op die code. Zij pinnen dus geen bestaand
   gedrag vast maar een reparatie.

   1. DE DEALAANDUIDING. `String({id: 42})` levert de letterlijke tekst
      `[object Object]`. Gemeten: een deal als object kwam door de controle,
      twee verschillende deals vielen op ÉÉN adaptersleutel samen, en de tweede
      kreeg generatie 1 van de eerste terug.
   2. LAADINFRASTRUCTUUR. Bij een dossier MÉT laadinfrastructuur leverde de
      overdracht drie regels — zon, batterij, EMS — zonder laadregel en zonder
      vermelding in `niet_opgenomen`. `EENHEID.laden` werd nergens gebruikt.
   3. DE CATALOGUSSOORT. `extern_product_id` en `product_code` stonden bij elke
      regel hard op null, ook wanneer `soort` 'catalogus' was. Een
      catalogusregel zonder productverwijzing is niet controleerbaar.
   4. DE OFFERTEVOORWAARDEN. `offerte_geldig_tot` bleef altijd null en er was
      geen veld voor een betalingstermijn of leveringsvoorwaarden.
   5. DE GENERATIEHISTORIE. De adapter houdt zijn generaties in het geheugen;
      zonder een manier om een bestaande historie terug te geven begint elk
      proces weer op generatie 1, en dan betekent het nummer niets.

   DE BEDRAGEN HIERONDER ZIJN TOETSWAARDEN. Zij komen uit `contract.test.mjs` —
   met opzet dezelfde, zodat er niet twee fixtures zijn die uiteen gaan lopen —
   en zij zijn GEEN prijslijst van Vibe Energy.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { naarOfferteregels, dealaanduiding, REGELSOORT } from '../contract.mjs';
import { maakOfferteadapter } from '../adapter.mjs';
import { businesscase } from '../../businesscase.mjs';
import { projectregister } from '../../financieel/projectprijzen.mjs';
import { vandaag, laadPrijzen } from '../../financieel.mjs';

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
  laadstation_ac_investering_per_stuk: 2400,
  laadstation_dc_investering_per_kw: 700,
};

/* MET laadinfrastructuur, en dat is het hele punt van gat 2. De rijen van een
   LIJST-gegeven zijn objecten met de velden die `niveaus.mjs` noemt; een lijst
   met platte teksten wordt door `valideer()` geweigerd. */
const GEGEVENS = {
  aansluiting: '3x80A', transportvermogen_kw: 250, jaarverbruik_kwh: 480000,
  teruglevering_kwh: 12000,
  energiefacturen: { naam: 'jaarnota.pdf', bytes: 220000 },
  kwartierdata: { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 },
  bestaande_zonnepanelen: 0, bestaande_batterij_kwh: 0, ems_aanwezig: false,
  laadinfrastructuur: [{ soort: 'AC 22 kW', aantal: 2, vermogen_kw: 22 }],
};

const AKKOORD = {
  technisch: { door: 'B. Techniek', op: OP },
  financieel: { door: 'C. Financieel', op: OP },
};

const LAADPLAN = { ac_11kw_duo: 3, dc: [{ vermogen_kw: 60, aantal: 1 }] };

function proefcase(extra = {}) {
  const r = projectregister({ prijzen: PRIJZEN, project: 'toets', door: 'de toetssuite', op: OP });
  assert.ok(r.ok, `het proefregister kon niet worden gebouwd: ${r.waarom}`);
  const bc = businesscase({
    rapport: RAPPORT, gegevens: GEGEVENS, analyse: { piek_kw: 310 },
    opbrengstPerKwp: 950, register: r.register, op: OP, ...extra,
  });
  assert.equal(bc.ok, true, `de proefcase kwam niet door: ${bc.waarom}`);
  return bc;
}

/* ============================================================================
   GAT 1 · DE DEALAANDUIDING
   ========================================================================== */
describe('een dealaanduiding wijst ÉÉN deal aan', () => {
  test('een object wordt geweigerd en wordt nooit de tekst van een objectafdruk', () => {
    const bc = proefcase();
    const r = naarOfferteregels(bc, { deal: { id: 42 }, door: 'A. Accountmanager', goedkeuring: AKKOORD });
    assert.equal(r.ok, false,
      'een dealOBJECT kwam door de controle. String() maakt van elk object dezelfde tekst, en dan '
      + 'wijst de overdracht geen deal aan.');
    assert.notEqual(r.deal, `[object ${'Object'}]`,
      'de overdracht draagt de tekst van een objectafdruk als dealaanduiding');
    assert.match(r.waarom, /object/);
  });

  test('twee VERSCHILLENDE deals vallen niet op één offerte samen', () => {
    /* DE GEMETEN SCHADE. Met `[object Object]` als sleutel hield de adapter
       één deal bij: de tweede overdracht kreeg `nieuw: false` en generatie 1
       van de EERSTE terug. Dat is de offerte van de ene klant onder de
       generatie van de andere. */
    const bc = proefcase();
    const ad = maakOfferteadapter();
    const een = ad.neemAan(naarOfferteregels(bc, { deal: 42, door: 'A. M', goedkeuring: AKKOORD }));
    const twee = ad.neemAan(naarOfferteregels(bc, { deal: 99, door: 'A. M', goedkeuring: AKKOORD }));
    assert.equal(een.ok, true, een.waarom);
    assert.equal(twee.ok, true, twee.waarom);
    assert.equal(twee.nieuw, true, 'de tweede deal kreeg de generatie van de eerste terug');
    assert.equal(ad.toestand().deals, 2, 'twee deals staan op één sleutel in de adapter');
  });

  test('dealaanduiding() scheidt een waarde van een afwezigheid', () => {
    /* NUL, LEEG, FALSE EN ONBEKEND ZIJN NIET HETZELFDE. Een deal met de
       aanduiding `0` bestaat; `false` en een leeg object zijn geen aanduiding. */
    assert.equal(dealaanduiding('DEAL-1').ok, true);
    assert.equal(dealaanduiding(42).ok, true);
    assert.equal(dealaanduiding(42).deal, '42');
    assert.equal(dealaanduiding(0).ok, false, '0 is één teken en dus geen aanduiding van twee');
    assert.equal(dealaanduiding(10).ok, true);
    assert.equal(dealaanduiding(false).ok, false);
    assert.equal(dealaanduiding(null).ok, false);
    assert.equal(dealaanduiding(undefined).ok, false);
    assert.equal(dealaanduiding({}).ok, false);
    assert.equal(dealaanduiding([]).ok, false);
    assert.equal(dealaanduiding(`[object ${'Object'}]`).ok, false,
      'een al verongelukte conversie hoort alsnog te worden tegengehouden');
  });
});

/* ============================================================================
   GAT 2 · LAADINFRASTRUCTUUR KOMT IN DE OFFERTE OF IN DE WEGLATINGEN
   ========================================================================== */
describe('laadinfrastructuur verdwijnt niet stil uit de offerte', () => {
  test('ZONDER laadplan staat zij in niet_opgenomen met wat er ontbreekt', () => {
    const o = naarOfferteregels(proefcase(), {
      deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD,
    });
    assert.equal(o.ok, true, o.waarom);
    const l = o.niet_opgenomen.find((x) => x.oplossing === 'laden');
    assert.ok(l,
      'er is laadinfrastructuur opgegeven en er komt geen laadregel, maar de overdracht meldt die '
      + 'weglating niet. Een offerte zonder laadregel leest dan als "laden hoort niet bij dit '
      + 'project", terwijl de klant het gegeven juist had aangeleverd.');
    assert.ok(l.ontbreekt.length, 'de weglating hoort te zeggen wat er nodig is');
    assert.match(l.waarom, /laadplan/);
  });

  test('MET laadplan wordt het een regel met de eenheid station', () => {
    const o = naarOfferteregels(proefcase({ laadplan: LAADPLAN }), {
      deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD,
    });
    assert.equal(o.ok, true, o.waarom);
    const regel = o.regels.find((r) => r.eenheid === 'station');
    assert.ok(regel,
      'met een laadplan hoort er een laadregel in de offerte te staan. EENHEID.laden werd in de '
      + 'hele module niet gebruikt.');
    /* VIER STATIONS: drie AC-duopalen (elk ÉÉN station met twee laadpunten) en
       één DC-station. Met de hand geteld uit het laadplan. */
    assert.equal(regel.aantal, 4);
    assert.ok(regel.prijs_excl > 0, 'een regel van € 0 leest als gratis');
    assert.ok(!o.niet_opgenomen.some((x) => x.oplossing === 'laden'),
      'de oplossing staat én in de regels én in de weglatingen');
  });

  test('zonder enige laadvraag staat zij NIET in de weglatingen', () => {
    /* NIET VAN TOEPASSING IS GEEN GAT. Zou elke offerte 'laden ontbreekt'
       melden, dan valt de ECHTE weglating daartussen niet meer op. */
    const zonder = { ...GEGEVENS };
    delete zonder.laadinfrastructuur;
    const r = projectregister({ prijzen: PRIJZEN, project: 'toets', door: 'de toetssuite', op: OP });
    const bc = businesscase({
      rapport: RAPPORT, gegevens: zonder, analyse: { piek_kw: 310 },
      opbrengstPerKwp: 950, register: r.register, op: OP,
    });
    const o = naarOfferteregels(bc, { deal: 'DEAL-1', door: 'A. M', goedkeuring: AKKOORD });
    assert.equal(o.ok, true, o.waarom);
    assert.ok(!o.niet_opgenomen.some((x) => x.oplossing === 'laden'),
      'zonder laadvraag hoort laden niet als weglating te worden gemeld');
  });
});

/* ============================================================================
   GAT 2b · DE WERKZAAMHEDEN VAN §10
   ========================================================================== */
describe('de werkzaamheden staan in de offerte of in de weglatingen', () => {
  test('montage, installatie, aansluitwerk en meerwerk worden benoemd', () => {
    /* GEMETEN: de overdracht maakte uitsluitend regels voor zonnestroom,
       batterijopslag en EMS. Een offerte zonder montageregel leest als
       "montage is inbegrepen" terwijl niemand dat heeft vastgesteld. */
    const o = naarOfferteregels(proefcase(), {
      deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD,
    });
    assert.equal(o.ok, true, o.waarom);
    const werk = o.niet_opgenomen.filter((x) => x.soort === 'werkzaamheden');
    assert.ok(werk.length >= 4,
      `er staan ${werk.length} werkzaamheden in niet_opgenomen; §10 noemt montage, installatie, `
      + 'aansluitwerk en meerwerk');
    for (const w of werk) {
      assert.ok(w.ontbreekt.length, `'${w.oplossing}' zegt niet wat er nodig is`);
    }
    /* EN ER KOMT GEEN REGEL MET EEN BEDRAG: het montagetarief is een INTERNE
       post, en een verzonnen montagebedrag is precies wat deze laag nergens
       doet. */
    assert.ok(!o.regels.some((r) => /montage|aansluitwerk|meerwerk/i.test(r.omschrijving)),
      'er staat een werkzaamheidsregel in de offerte; dan draagt zij een bedrag dat niemand heeft vastgesteld');
  });
});

/* ============================================================================
   GAT 3 · EEN CATALOGUSREGEL DRAAGT EEN PRODUCTVERWIJZING
   ========================================================================== */
describe('soort catalogus zonder productverwijzing wordt geweigerd', () => {
  /* HET REGISTER DAT DIT OPWEKT IS EEN VASTGESTELD register en geen
     projectregister: de soort hangt aan `prijsversie`. Zolang Vibe Energy geen
     staffel heeft vastgesteld, is elke regel 'handmatig' en komt deze tak niet
     aan de beurt — de fout slaat toe op het moment dat de directie het
     register vaststelt. Dit register bootst dat moment na. */
  function vastgesteldRegister() {
    const reg = JSON.parse(JSON.stringify(laadPrijzen()));
    reg.versie = 'toetsregister-vastgesteld';
    for (const [sleutel, waarde] of Object.entries(PRIJZEN)) {
      const post = reg.posten.find((p) => p.sleutel === sleutel);
      assert.ok(post, `'${sleutel}' bestaat niet in het register; dan meet deze toets een fictie`);
      post.status = 'GOEDGEKEURD';
      post.waarde = waarde;
      post.versie = 'toetsregister-vastgesteld';
      post.geldig_van = '2026-01-01';
      post.geldig_tot = null;
      post.goedgekeurd_door = 'de toetssuite';
      post.waarom = null;
    }
    return reg;
  }

  function catalogusgeval(opties = {}) {
    const bc = businesscase({
      rapport: RAPPORT, gegevens: GEGEVENS, analyse: { piek_kw: 310 },
      opbrengstPerKwp: 950, register: vastgesteldRegister(), op: OP,
    });
    assert.equal(bc.ok, true, bc.waarom);
    assert.equal(bc.financieel.toonbaar, true,
      `het vastgestelde toetsregister levert geen bedrag: ${bc.financieel.waarom}`);
    return naarOfferteregels(bc, {
      deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD, ...opties,
    });
  }

  test('zonder catalogusverwijzing komt er GEEN regel, met de reden', () => {
    const o = catalogusgeval();
    assert.equal(o.ok, false,
      'een regel met soort catalogus kwam door zonder product_code en zonder extern_product_id. '
      + 'Het gemeten schema zegt dat catalogus betekent dat er een CONTROLEERBARE prijs achter '
      + 'zit; zonder verwijzing is die er niet.');
    assert.ok(Array.isArray(o.zonder_productverwijzing) && o.zonder_productverwijzing.length,
      'de weigering hoort te zeggen WELKE oplossingen geen verwijzing hadden');
    assert.ok(o.zonder_productverwijzing.every((x) => x.ontbreekt.length));
  });

  test('MET catalogusverwijzing dragen de regels hun product_code', () => {
    const o = catalogusgeval({
      catalogus: {
        zonnestroom: { product_code: 'PV-620', extern_product_id: 'p-1' },
        batterijopslag: { product_code: 'BAT-410' },
        energiemanagement: { extern_product_id: 'p-3' },
      },
    });
    assert.equal(o.ok, true, o.waarom);
    assert.equal(o.herkomst.soort, REGELSOORT.CATALOGUS);
    for (const r of o.regels) {
      assert.ok(r.product_code || r.extern_product_id,
        `regel '${r.omschrijving}' draagt soort catalogus zonder enige productverwijzing`);
    }
  });

  test('een PROJECTprijs blijft handmatig en vraagt geen catalogusverwijzing', () => {
    /* DE KEERZIJDE: de grendel mag de bestaande weg niet blokkeren. Een
       projectprijs is per definitie geen catalogusprijs. */
    const o = naarOfferteregels(proefcase(), { deal: 'DEAL-1', door: 'A. M', goedkeuring: AKKOORD });
    assert.equal(o.ok, true, o.waarom);
    assert.equal(o.herkomst.soort, REGELSOORT.HANDMATIG);
    for (const r of o.regels) {
      assert.equal(r.product_code, null, 'een handmatige regel hoort geen catalogusprijs te suggereren');
    }
  });
});

/* ============================================================================
   GAT 4 · DE OFFERTEVOORWAARDEN
   ========================================================================== */
describe('de offertevoorwaarden staan in de generatie', () => {
  const overdracht = () => naarOfferteregels(proefcase(), {
    deal: 'DEAL-1', door: 'A. Accountmanager', goedkeuring: AKKOORD,
  });

  test('met een geldigheidsduur komt er een geldig_tot', () => {
    const ad = maakOfferteadapter({
      nu: () => '2026-12-04T10:00:00.000Z',
      geldigheidsduur_dagen: 30,
      voorwaarden: { betalingstermijn: '30 dagen na factuurdatum', leveringsvoorwaarden: 'de algemene voorwaarden' },
    });
    const u = ad.neemAan(overdracht());
    assert.equal(u.ok, true, u.waarom);
    assert.equal(u.offerte.offerte_geldig_tot, '2027-01-03T10:00:00.000Z',
      'de geldigheidsdatum is niet de aanmaakdatum plus de opgegeven duur');
    assert.equal(u.offerte.voorwaarden.betalingstermijn, '30 dagen na factuurdatum');
    assert.equal(u.offerte.voorwaarden.leveringsvoorwaarden, 'de algemene voorwaarden');
    assert.deepEqual(u.offerte.voorwaarden.ontbreekt, []);
  });

  test('ZONDER opgaaf blijft het veld leeg MET de reden erbij', () => {
    /* Een lege geldigheidsduur is geen fout van deze laag: dertig dagen is een
       commercieel besluit en geen technische constante. Maar zij hoort
       zichtbaar te zijn in plaats van stil. */
    const ad = maakOfferteadapter({ nu: () => '2026-12-04T10:00:00.000Z' });
    const u = ad.neemAan(overdracht());
    assert.equal(u.offerte.offerte_geldig_tot, null);
    assert.ok(u.offerte.voorwaarden, 'er is geen voorwaardenblok in de generatie');
    assert.equal(u.offerte.voorwaarden.ontbreekt.length, 3);
    assert.ok(u.offerte.voorwaarden.waarom_onvolledig,
      'een onvolledig voorwaardenblok hoort zijn reden te dragen');
  });

  test('een onbruikbare duur wordt niet half toegepast', () => {
    for (const duur of [0, -5, 400, 'dertig', 1.5]) {
      const ad = maakOfferteadapter({ nu: () => '2026-12-04T10:00:00.000Z', geldigheidsduur_dagen: duur });
      const u = ad.neemAan(overdracht());
      assert.equal(u.offerte.offerte_geldig_tot, null, `duur '${duur}' leverde toch een datum op`);
      assert.equal(u.offerte.voorwaarden.geldigheidsduur_dagen, null);
    }
  });

  test('het offertenummer blijft null, en dat is geen gat', () => {
    /* In het gemeten schema kent de boekhoudkoppeling dat nummer toe, naast
       `boekhoud_provider` en `boekhoud_offerte_id`. Een nummer verzinnen zou
       een administratie nabootsen die deze repository niet heeft. */
    const ad = maakOfferteadapter({ geldigheidsduur_dagen: 30 });
    const u = ad.neemAan(overdracht());
    assert.equal(u.offerte.offerte_nummer, null);
    assert.equal(u.offerte.boekhoud_provider, null);
  });
});

/* ============================================================================
   GAT 5 · DE GENERATIEHISTORIE IS TERUG TE GEVEN
   ========================================================================== */
describe('de adapter kan een bestaande generatiehistorie herstellen', () => {
  const overdracht = () => naarOfferteregels(proefcase(), {
    deal: 'DEAL-7', door: 'A. Accountmanager', goedkeuring: AKKOORD,
  });

  test('na herstel van generatie 1 wordt een GEWIJZIGDE overdracht generatie 2', () => {
    const o = overdracht();
    const ad = maakOfferteadapter();
    const h = ad.herstel('DEAL-7', [{ generatie: 1, offerte_regelhash: 'een-andere-hash' }]);
    assert.equal(h.ok, true, h.waarom);
    assert.equal(h.herstelde, 1);
    const u = ad.neemAan(o);
    assert.equal(u.ok, true, u.waarom);
    assert.equal(u.generatie, 2,
      'de adapter begon opnieuw op generatie 1; dan overschrijft een tweede overdracht de eerste');
  });

  test('na herstel van DEZELFDE regelhash komt er geen nieuwe generatie', () => {
    const o = overdracht();
    const ad = maakOfferteadapter();
    ad.herstel('DEAL-7', [{ generatie: 1, offerte_regelhash: o.regelhash }]);
    const u = ad.neemAan(o);
    assert.equal(u.nieuw, false, 'ongewijzigde regels leverden toch een nieuwe generatie op');
    assert.equal(u.generatie, 1);
  });

  test('een historie met een gat of zonder hash wordt geweigerd', () => {
    const ad = maakOfferteadapter();
    assert.equal(ad.herstel('DEAL-7', [{ generatie: 1, offerte_regelhash: 'a' }, { generatie: 3, offerte_regelhash: 'b' }]).ok, false,
      'een reeks met een gat zou een bestaand nummer opnieuw uitgeven');
    assert.equal(ad.herstel('DEAL-7', [{ generatie: 1 }]).ok, false,
      'zonder regelhash is niet vast te stellen of een nieuwe overdracht iets verandert');
    assert.equal(ad.herstel('DEAL-7', []).ok, true, 'een lege historie is geen fout');
    assert.equal(ad.herstel('DEAL-7', []).herstelde, 0);
  });
});
