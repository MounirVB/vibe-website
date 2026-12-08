/* ============================================================================
   TOETS — NETUITBREIDINGEN: GEPLAND, BEVESTIGD, VERWACHT, AANTOONBAAR OPGELOST
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  UITBREIDINGSSTAND, FASE_UIT_BRON,
  bronsoort, netuitbreiding, uitbreidingenVoorGebied, dekkingsvoorbehoud,
  verwachteOplossing, aantoonbaarOpgelost,
} from '../netuitbreidingen.mjs';
import { RICHTING, WAARDESOORT } from '../model.mjs';
import { rijenVan, jaarrij, PROJECTEN } from './hulp.mjs';

const projecten = rijenVan(PROJECTEN);
const vindProject = (naam) => projecten.find((r) => r.projectnaam === naam);

describe('de projectfases van de bron', () => {
  test('de drie gemeten fasewaarden, met hun aantallen', () => {
    assert.deepEqual(Object.keys(FASE_UIT_BRON).sort(), ['approved', 'inProgress', 'scheduled']);
    assert.equal(FASE_UIT_BRON.approved.gemeten_aantal, 247);
    assert.equal(FASE_UIT_BRON.scheduled.gemeten_aantal, 319);
    assert.equal(FASE_UIT_BRON.inProgress.gemeten_aantal, 224);
  });

  test("'approved' is BEVESTIGD: het investeringsbesluit is genomen", () => {
    assert.equal(FASE_UIT_BRON.approved.stand, UITBREIDINGSSTAND.BEVESTIGD);
    assert.match(FASE_UIT_BRON.approved.definitie, /investeringsbesluit/);
  });

  test("'scheduled' is GEPLAND en NIET bevestigd — er is nog geen besluit", () => {
    assert.equal(FASE_UIT_BRON.scheduled.stand, UITBREIDINGSSTAND.GEPLAND);
    assert.match(FASE_UIT_BRON.scheduled.definitie, /nog geen investeringsbesluit/);
  });

  test("'inProgress' is IN_UITVOERING: de schop in de grond", () => {
    assert.equal(FASE_UIT_BRON.inProgress.stand, UITBREIDINGSSTAND.IN_UITVOERING);
  });

  test('een project ZONDER fase is ONBEKEND en niet "nog niet begonnen"', () => {
    const u = netuitbreiding({ projectnaam: 'X', gebied_id: 'A', project_fase: '', jaar: '2030' });
    assert.equal(u.stand, UITBREIDINGSSTAND.ONBEKEND);
    assert.match(u.stand_waarom, /147 van de 937/);
    assert.match(u.stand_waarom, /ontbrekend gegeven/);
  });

  test('echte projecten uit de export krijgen de juiste stand', () => {
    assert.equal(netuitbreiding(vindProject('Extra capaciteit op Enschede Vechtstraat')).stand,
      UITBREIDINGSSTAND.BEVESTIGD);
    assert.equal(netuitbreiding(vindProject('Extra capaciteit op Treebeek')).stand,
      UITBREIDINGSSTAND.GEPLAND);
    assert.equal(netuitbreiding(vindProject('Extra capaciteit op Hardenberg')).stand,
      UITBREIDINGSSTAND.IN_UITVOERING);
  });
});

describe('de bron van een project', () => {
  test("DE GEMETEN VAL: 'Laatste Inzichten' en 'Laatste inzichten' zijn hetzelfde begrip", () => {
    assert.equal(bronsoort('Laatste Inzichten').soort, 'LAATSTE_INZICHTEN');
    assert.equal(bronsoort('Laatste inzichten').soort, 'LAATSTE_INZICHTEN');
    assert.equal(bronsoort('laatste inzichten').soort, 'LAATSTE_INZICHTEN');
  });

  test('een investeringsplan is naspeurbaar, laatste inzichten niet', () => {
    assert.equal(bronsoort('Investeringsplan').hard, true);
    assert.equal(bronsoort('Laatste inzichten').hard, false);
    assert.match(bronsoort('Laatste inzichten').waarom, /niet na te zoeken/);
  });

  test('geen bron is geen soort', () => {
    assert.equal(bronsoort('').soort, null);
    assert.equal(bronsoort('').hard, null);
  });
});

describe('DE TWEE SLEUTELRUIMTES van gebied_id', () => {
  test('een RNB-voedingsgebied en een TenneT-congestiegebied komen beide mee', () => {
    const u = uitbreidingenVoorGebied({
      voedingsgebieden: ['TRBK'],
      congestiegebieden: ['Limburg'],
      projectrijen: projecten,
      nu_jaar: 2026,
    });
    assert.ok(u.per_sleutelruimte.VOEDINGSGEBIED >= 1);
    assert.ok(u.per_sleutelruimte.TENNET_CONGESTIEGEBIED >= 1,
      'zonder de tweede sleutelruimte vallen alle 159 TenneT-projecten weg');
    assert.equal(u.aantal, u.per_sleutelruimte.VOEDINGSGEBIED + u.per_sleutelruimte.TENNET_CONGESTIEGEBIED);
  });

  test('zonder de TenneT-sleutelruimte verdwijnt het grootste deel', () => {
    const met = uitbreidingenVoorGebied({
      voedingsgebieden: ['TRBK'], congestiegebieden: ['Limburg'], projectrijen: projecten, nu_jaar: 2026,
    });
    const zonder = uitbreidingenVoorGebied({
      voedingsgebieden: ['TRBK'], congestiegebieden: [], projectrijen: projecten, nu_jaar: 2026,
    });
    assert.ok(met.aantal > zonder.aantal,
      'dit is het gemeten verschil: een join op voedingsgebied alleen laat TenneT vallen');
  });

  test('elke uitbreiding draagt uit WELKE sleutelruimte zij komt', () => {
    const u = uitbreidingenVoorGebied({
      voedingsgebieden: ['TRBK'], congestiegebieden: ['Limburg'], projectrijen: projecten, nu_jaar: 2026,
    });
    for (const x of u.uitbreidingen) {
      assert.ok(['VOEDINGSGEBIED', 'TENNET_CONGESTIEGEBIED'].includes(x.gebied_sleutelruimte), x.naam);
    }
  });

  test('bevestigd en in uitvoering staan vóór gepland, en daarbinnen op jaar', () => {
    const u = uitbreidingenVoorGebied({
      voedingsgebieden: ['ESDV', 'TRBK', 'HDB'],
      congestiegebieden: ['Limburg', 'Enschede', 'Hengelo'],
      projectrijen: projecten, nu_jaar: 2026,
    });
    const rang = { BEVESTIGD: 0, IN_UITVOERING: 0, GEPLAND: 1, VERWACHT: 2, ONBEKEND: 3 };
    const r = u.uitbreidingen.map((x) => rang[x.stand]);
    assert.deepEqual(r, [...r].sort((a, b) => a - b),
      'een bevestigd project in 2029 is voor een ondernemer meer waard dan een gepland project in 2027');
  });

  test('een leeg resultaat draagt een reden en is geen gemeten nul', () => {
    const u = uitbreidingenVoorGebied({
      voedingsgebieden: ['BESTAATNIET'], projectrijen: projecten, nu_jaar: 2026,
    });
    assert.equal(u.aantal, 0);
    assert.match(u.leeg_waarom, /niet hetzelfde als "er wordt niets gebouwd"/);
  });

  test('de eerstvolgende oplevering slaat verstreken jaren over', () => {
    const u = uitbreidingenVoorGebied({
      voedingsgebieden: ['HDB'], projectrijen: projecten, nu_jaar: 2026,
    });
    if (u.eerstvolgende) assert.ok(u.eerstvolgende.opleverjaar >= 2026);
  });
});

describe('een verstreken opleverjaar', () => {
  test('een project met jaar 2027 is in 2029 verstreken, met de reden van de bron', () => {
    const u = netuitbreiding(vindProject('Extra capaciteit op Hardenberg'), { nu_jaar: 2029 });
    assert.equal(u.opleverjaar, 2027);
    assert.equal(u.verstreken, true);
    assert.match(u.verstreken_waarom, /vertraging oplopen/);
    assert.match(u.verstreken_waarom, /geen bewijs van oplevering/);
  });

  test('hetzelfde project is in 2026 niet verstreken', () => {
    const u = netuitbreiding(vindProject('Extra capaciteit op Hardenberg'), { nu_jaar: 2026 });
    assert.equal(u.verstreken, false);
    assert.equal(u.verstreken_waarom, null);
  });

  test('een project zonder jaar is niet verstreken en niet op tijd', () => {
    const u = netuitbreiding({ projectnaam: 'X', gebied_id: 'A', jaar: '', project_fase: 'approved' });
    assert.equal(u.opleverjaar, null);
    assert.equal(u.verstreken, null, 'zonder jaar is "verstreken" geen ja en geen nee');
  });

  test('elke uitbreiding draagt het voorbehoud van de bron', () => {
    const u = netuitbreiding(vindProject('Extra capaciteit op Treebeek'));
    assert.match(u.voorbehoud, /indicatie en geen garantie/);
    assert.match(u.voorbehoud, /alleen capaciteit voor afname óf alleen voor teruglevering/);
  });
});

describe('het dekkingsvoorbehoud per netbeheerder', () => {
  test('bij LIANDER betekent een lege lijst iets anders dan bij Enexis', () => {
    const l = dekkingsvoorbehoud('liander');
    assert.equal(l.dekking, 'ALLEEN_BESTAANDE_KNELPUNTEN');
    assert.equal(l.volledig, false);
    assert.match(l.waarom, /BESTAAND knelpunt/);

    const e = dekkingsvoorbehoud('enexis');
    assert.equal(e.volledig, true);
    assert.match(e.waarom, /betekenisvol leeg resultaat/);
  });

  test('Westland Infra en Coteq hebben geen enkele aanlevering', () => {
    for (const s of ['westland_infra', 'coteq']) {
      const d = dekkingsvoorbehoud(s);
      assert.equal(d.dekking, 'GEEN_AANLEVERING_GEMETEN');
      assert.match(d.waarom, /geen nul gemeten/);
    }
  });

  test('Rendo heeft er één, en dat is geen dekking', () => {
    assert.equal(dekkingsvoorbehoud('rendo').dekking, 'EEN_ENKELE_AANLEVERING');
  });

  test('een onbekende netbeheerder krijgt ONBEKEND en geen aanname', () => {
    const d = dekkingsvoorbehoud('onbekend_bv');
    assert.equal(d.dekking, 'ONBEKEND');
    assert.equal(d.volledig, null);
  });
});

describe('het verwachte oplossingsjaar, per richting', () => {
  test('GO heeft voor afname 2026 en voor teruglevering 2030 — twee verschillende jaren', () => {
    const r = jaarrij('GO');
    assert.equal(verwachteOplossing(r, RICHTING.AFNAME).jaar, 2026);
    assert.equal(verwachteOplossing(r, RICHTING.TERUGLEVERING).jaar, 2030);
  });

  test('het is VERWACHT en nooit bevestigd, met het voorbehoud van de bron', () => {
    const v = verwachteOplossing(jaarrij('GO'), RICHTING.AFNAME);
    assert.equal(v.stand, UITBREIDINGSSTAND.VERWACHT);
    assert.match(v.voorbehoud, /biedt geen garanties/);
  });

  test('een leeg jaar is ONBEKEND, met de gemeten aantallen erbij', () => {
    const v = verwachteOplossing(jaarrij('TRBK'), RICHTING.AFNAME);
    assert.equal(v.soort, WAARDESOORT.ONBEKEND);
    assert.equal(v.jaar, null);
    assert.match(v.waarom, /533 van 1\.701/);
  });

  test('een verstreken verwachting wordt als zodanig gemeld', () => {
    const v = verwachteOplossing(jaarrij('GO'), RICHTING.AFNAME, { nu_jaar: 2028 });
    assert.equal(v.verstreken, true);
    assert.match(v.waarom, /geen bewijs dat het knelpunt weg is/);
  });

  test('een onbekende richting wordt geweigerd', () => {
    assert.throws(() => verwachteOplossing(jaarrij('GO'), 'OPWEK'));
  });
});

describe('AANTOONBAAR OPGELOST: twee voorwaarden, en er is er geen één genoeg', () => {
  test('verstreken jaar ÉN geen wachtrij = aantoonbaar opgelost', () => {
    /* GO, afname: verwacht 2026, kleurcode 1 (geel = geen wachtrij). In 2027
       is het jaar voorbij en zegt de bron zelf dat er geen wachtrij is. */
    const r = aantoonbaarOpgelost({
      verwacht: verwachteOplossing(jaarrij('GO'), RICHTING.AFNAME, { nu_jaar: 2027 }),
      kleurcel: '1',
      nu_jaar: 2027,
    });
    assert.equal(r.opgelost, true);
    assert.equal(r.soort, WAARDESOORT.GEMETEN);
    assert.match(r.waarom, /enige combinatie/);
    assert.match(r.voorbehoud, /Check dit altijd bij uw netbeheerder/);
  });

  test('verstreken jaar MET een rode kleur = NIET opgelost', () => {
    const r = aantoonbaarOpgelost({
      verwacht: verwachteOplossing(jaarrij('ESDV'), RICHTING.AFNAME, { nu_jaar: 2027 }),
      kleurcel: '3',
      nu_jaar: 2027,
    });
    assert.equal(r.opgelost, false);
    assert.match(r.waarom, /verwachting is niet uitgekomen of de kaart loopt achter/);
  });

  test('een nog niet verstreken jaar is niet opgelost', () => {
    const r = aantoonbaarOpgelost({
      verwacht: verwachteOplossing(jaarrij('HDB'), RICHTING.AFNAME, { nu_jaar: 2026 }),
      kleurcel: '2',
      nu_jaar: 2026,
    });
    assert.equal(r.opgelost, false);
    assert.match(r.waarom, /nog niet voorbij/);
  });

  test('ZONDER verwacht jaar is niets aan te tonen, ook niet bij een transparante kleur', () => {
    const r = aantoonbaarOpgelost({
      verwacht: verwachteOplossing(jaarrij('TRBK'), RICHTING.AFNAME, { nu_jaar: 2030 }),
      kleurcel: '0',
      nu_jaar: 2030,
    });
    assert.equal(r.opgelost, null, 'transparant zonder verwacht jaar betekent dat er nooit een knelpunt was');
    assert.equal(r.soort, WAARDESOORT.ONBEKEND);
  });

  test('een onbekende kleurcode maakt de uitkomst ONBEKEND', () => {
    const r = aantoonbaarOpgelost({
      verwacht: verwachteOplossing(jaarrij('GO'), RICHTING.AFNAME, { nu_jaar: 2027 }),
      kleurcel: '-1',
      nu_jaar: 2027,
    });
    assert.equal(r.opgelost, null);
    assert.equal(r.soort, WAARDESOORT.ONBEKEND);
  });

  test('oranje geldt NIET als opgelost: oranje betekent een wachtrij', () => {
    const r = aantoonbaarOpgelost({
      verwacht: verwachteOplossing(jaarrij('GO'), RICHTING.AFNAME, { nu_jaar: 2027 }),
      kleurcel: '2',
      nu_jaar: 2027,
    });
    assert.equal(r.opgelost, false);
  });
});
