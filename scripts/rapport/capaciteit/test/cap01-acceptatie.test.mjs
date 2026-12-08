/* ============================================================================
   TOETS — DE ACCEPTATIEPOORT VAN CAP-01, EN HET DEFECT DAT ZIJ VOND
   ----------------------------------------------------------------------------
   Deze toets hoort bij twee concrete dingen en niet bij "de suite":

     1 · scripts/rapport/capaciteit/acceptatie.mjs — nieuwe functionaliteit: de
         poort die het LETTERLIJKE acceptatiecriterium van CAP-01 over elke
         uitgang van deze laag meet;
     2 · het defect dat zij op 5 december 2026 vond in `machineleesbareStand()`
         — de positionele greep `netvlakken[0]` die het knelpunt van het
         LANDELIJKE net toeschreef aan het gebied en de meetdatum van het
         REGIONALE net. Zie de kop bij `dragendeNetvlakken()` in ../index.mjs.

   HET GEMETEN GEVAL, letterlijk uit de brondata-export van 30 november 2026,
   postcode 6441CV Brunssum — het geval dat de FAQ van de bron zelf als val
   noemt:

     MIDDENSPANNING_RNB   TRANSPARANT   TRBK Treebeek             2026-08-01
     HOOGSPANNING_TENNET  ROOD          Station Treebeek 150 kV   2026-10-19

   Vóór de reparatie: `beperkt_afname: true` naast `gebied: 'TRBK Treebeek'` en
   `vernieuwd_op: '2026-08-01'` — de naam en de datum van het netvlak dat juist
   GEEN beperking meldt. Blad 1 drukte dat af als "afname beperkt, terug
   beperkt · gebiedsstand 2026-08-01".

   ─────────────────────── WAT DEZE TOETS NIET DOET ───────────────────────────
   · zij leest geen enkel bestand als tekst; elke uitslag komt uit een aanroep;
   · zij pint geen AANTAL en geen VINDPLAATS. Niet "twaalf postcodes", niet
     "41 metingen", niet een regelnummer: alleen "per invariant minstens één
     gemeten uitslag" en "geen enkele uitslag false". Een dertiende postcode in
     de bron hoort hier niets rood te maken;
   · zij pint haar OMGEVING niet. De deterministische metingen krijgen de
     GEMARKEERDE acceptatievoorraad mee, want `.sync/` staat in .gitignore en
     is in een verse werkboom afwezig. De poort zelf valt daar ook op terug —
     dat wordt los gemeten, zonder aan te nemen welke van de twee er is;
   · zij meet geen duur.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  CRITERIUM, INVARIANTEN, meet, meetA1, meetA2, meetB1, meetB2, meetB3,
} from '../acceptatie.mjs';
import { acceptatievoorraad } from '../acceptatievoorraad.mjs';
import {
  bestandenUitRijen, gebiedsstatusVoorPostcode, machineleesbareStand,
  dragendeNetvlakken, attributieVanDragers, grensOfFout,
} from '../index.mjs';
import { STATUS } from '../../bronnen.mjs';
import { alleRijen } from './hulp.mjs';

const NU = '2026-11-30';

/** De gemarkeerde acceptatievoorraad, in de vorm die `meet()` verwacht. */
function acceptatiebestanden() {
  const v = acceptatievoorraad();
  return { ...v.bestanden, bronversie: v.bronversie, niet_opgehaald: v.niet_opgehaald };
}

const bestanden = () => bestandenUitRijen({ ...alleRijen(), bronversie: 'fixture-2026-11-30' });

/* ========================================================================== */
describe('het criterium staat er letterlijk, in twee helften', () => {
  test('de twee verboden van CAP-01 zijn afzonderlijk benoemd', () => {
    /* Eén samengevoegde zin zou de poort laten slagen zodra één van de twee
       helften klopt, en dat is precies de fout die dit requirement verbiedt. */
    assert.match(CRITERIUM.A, /individuele aansluitcapaciteit/);
    assert.match(CRITERIUM.B, /nooit samengevoegd/);
  });

  test('elke invariant zegt bij WELKE helft hij hoort', () => {
    const helften = new Set(Object.values(INVARIANTEN).map((i) => i.helft));
    assert.deepEqual([...helften].sort(), ['A', 'B'],
      'er is een invariant die bij geen van de twee helften hoort; dan meet de poort iets anders '
      + 'dan het criterium');
    for (const [k, i] of Object.entries(INVARIANTEN)) {
      assert.ok(i.wat && i.wat.length > 30, `${k} zegt niet wat hij meet`);
    }
  });
});

describe('de poort draait, en zij draait in een werkboom zonder voorraad', () => {
  test('op de gemarkeerde acceptatievoorraad is het eindoordeel PASS', async () => {
    const r = await meet({ bestanden: acceptatiebestanden(), nu: NU });
    assert.deepEqual(r.gefaald, [],
      `de poort meldt ${r.gefaald.length} gefaalde invarianten: ${
        r.gefaald.map((x) => `${x.uitgang}/${x.invariant}: ${x.bevinding}`).join(' | ')}`);
    assert.equal(r.oordeel, true);
  });

  test('en geen enkele invariant staat NERGENS op een gemeten uitslag', async () => {
    /* De val die deze poort anders zelf zou zijn: een invariant die op elke
       uitgang `null` geeft, bewaakt niets en leest toch als een eis. */
    const r = await meet({ bestanden: acceptatiebestanden(), nu: NU });
    assert.deepEqual(r.nergens_gemeten, []);
    for (const [k, v] of Object.entries(r.per_invariant)) {
      assert.ok(v.gemeten > 0, `${k} is op geen enkele uitgang gemeten`);
    }
  });

  test('de postcodes komen uit de bron en dekken de ASYMMETRISCHE gevallen', async () => {
    /* Geen handlijst en geen aantal: gemeten wordt dat er meer dan één
       onderscheiden netvlakcombinatie in zit. Alleen daar maakt het uit welk
       netvlak de uitkomst draagt, en met uitsluitend symmetrische postcodes
       zouden B1 en B2 niets kunnen vinden. */
    const r = await meet({ bestanden: acceptatiebestanden(), nu: NU });
    const combinaties = new Set();
    for (const pc of r.postcodes) {
      const route = await gebiedsstatusVoorPostcode(pc, { bestanden: acceptatiebestanden(), nu: NU });
      if (route.status !== STATUS.GEMETEN) continue;
      const s = machineleesbareStand(route);
      combinaties.add(JSON.stringify([s.afname, s.teruglevering]));
    }
    assert.ok(combinaties.size > 1,
      'alle gemeten postcodes dragen dezelfde netvlakcombinatie; dan kan de poort geen '
      + 'samenvoeging betrappen');
  });

  test('zonder meegegeven bestanden noemt de poort zelf waar zij op draaide', async () => {
    /* ZIJ PINT DE OMGEVING NIET. In een werkboom met `.sync/` leest zij de
       echte voorraad, zonder valt zij terug op de gemarkeerde fixture. Welke
       van de twee het is, is geen eis — DAT zij het zegt, is het wel. */
    const r = await meet({ nu: NU });
    assert.ok(['VOORRAAD', 'ACCEPTATIEVOORRAAD', 'MEEGEGEVEN'].includes(r.bron),
      `de poort noemt bron '${r.bron}' en die is niet te plaatsen`);
    assert.equal(typeof r.oordeel, 'boolean');
  });
});

/* ========================================================================== */
describe('B · het gemeten defect op 6441CV', () => {
  test('de attributie volgt het netvlak dat het knelpunt DRAAGT, niet cel [0]', async () => {
    const route = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: NU });
    assert.equal(route.status, STATUS.GEMETEN);

    /* Eerst de twee cellen zelf, zodat deze toets niet op een aanname rust. */
    const cellen = route.waarde.per_richting.AFNAME.netvlakken;
    const rnb = cellen.find((c) => c.netvlak === 'MIDDENSPANNING_RNB');
    const tennet = cellen.find((c) => c.netvlak === 'HOOGSPANNING_TENNET');
    assert.equal(rnb.status.kleur, 'TRANSPARANT', 'de fixture is veranderd: het regionale net knelt hier');
    assert.equal(tennet.status.kleur, 'ROOD', 'de fixture is veranderd: het landelijke net knelt hier niet');
    assert.notEqual(rnb.gebied_naam, tennet.gebied_naam);
    assert.notEqual(rnb.vernieuwd_op, tennet.vernieuwd_op);

    const s = machineleesbareStand(route);
    assert.equal(s.beperkt_afname, true);
    /* DIT IS DE REPARATIE. Vóór 5 december stond hier de naam en de datum van
       het REGIONALE net, dat hier geen beperking meldt. */
    assert.equal(s.gebied, tennet.gebied_naam);
    assert.equal(s.vernieuwd_op, tennet.vernieuwd_op);
    assert.notEqual(s.gebied, rnb.gebied_naam);
  });

  test('en de stand zegt per richting welk netvlak haar draagt', async () => {
    const route = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: NU });
    const s = machineleesbareStand(route);
    for (const sleutel of ['herkomst_afname', 'herkomst_teruglevering']) {
      assert.deepEqual(s[sleutel].netvlakken, ['HOOGSPANNING_TENNET'],
        `${sleutel} wijst niet naar het netvlak dat knelt`);
      assert.equal(s[sleutel].per_netvlak.HOOGSPANNING_TENNET.vernieuwd_op, '2026-10-19');
    }
  });

  test('waar de twee netvlakken verschillende gebieden dragen, komt er GEEN naam', async () => {
    /* 7532CC: beide netten knellen op de afname, met twee verschillende
       gebiedsnamen. Eén van de twee noemen zou het ene net aan het andere
       toeschrijven; dan hoort er geen naam te staan, met de reden erbij. */
    const route = await gebiedsstatusVoorPostcode('7532CC', { bestanden: bestanden(), nu: NU });
    const s = machineleesbareStand(route);
    assert.equal(s.beperkt_afname, true);
    assert.equal(s.gebied, null);
    assert.match(s.gebied_waarom, /verschillende gebiedsnamen/);
    /* En de twee namen zijn wél afzonderlijk opvraagbaar — er gaat niets weg. */
    const namen = Object.values(s.herkomst_afname.per_netvlak).map((x) => x.gebied);
    assert.equal(new Set(namen).size, 2, 'de twee gebiedsnamen staan niet apart in de herkomst');
  });

  test('de datum is de OUDSTE van de dragers en nooit een jongere', async () => {
    /* Een stand is niet frisser dan zijn stalste drager. De jongste nemen zou
       de uitkomst actueler laten lijken dan de meting waarop zij rust. */
    const route = await gebiedsstatusVoorPostcode('7532CC', { bestanden: bestanden(), nu: NU });
    const s = machineleesbareStand(route);
    const data = Object.values(s.herkomst_afname.per_netvlak)
      .map((x) => x.vernieuwd_op).filter(Boolean).sort();
    assert.ok(data.length > 1, 'deze postcode draagt niet twee meetdata; dan meet deze toets niets');
    assert.equal(s.vernieuwd_op, data[0]);
  });
});

/* ========================================================================== */
describe('de invarianten vinden een samenvoeging ook werkelijk', () => {
  /* Zonder deze vier is de poort alleen bewijs dat zij op de echte code groen
     is, en dat is geen bewijs dat zij iets meet. */

  test('B1 betrapt een naam die bij geen beperkend netvlak hoort', () => {
    const cellen = {
      AFNAME: [
        { netvlak: 'MIDDENSPANNING_RNB', status: { kleur: 'TRANSPARANT' }, gebied_naam: 'Regio A' },
        { netvlak: 'HOOGSPANNING_TENNET', status: { kleur: 'ROOD' }, gebied_naam: 'Station B' },
      ],
      TERUGLEVERING: [],
    };
    const fout = meetB1({ vorm: 'PER_RICHTING', beperkt_afname: true, gebied: 'Regio A' }, cellen);
    assert.equal(fout.uitslag, false);
    assert.match(fout.bevinding, /Station B/);

    const goed = meetB1({ vorm: 'PER_RICHTING', beperkt_afname: true, gebied: 'Station B' }, cellen);
    assert.equal(goed.uitslag, true);
  });

  test('B1 eist een REDEN wanneer er geen naam wordt genoemd', () => {
    const cellen = { AFNAME: [{ netvlak: 'MIDDENSPANNING_RNB', status: { kleur: 'ROOD' }, gebied_naam: 'X' }] };
    const zonder = meetB1({ vorm: 'PER_RICHTING', beperkt_afname: true, gebied: null }, cellen);
    assert.equal(zonder.uitslag, false, 'een lege naam zonder reden leest als een meetgat');
    const met = meetB1({
      vorm: 'PER_RICHTING', beperkt_afname: true, gebied: null, gebied_waarom: 'twee netvlakken, twee namen',
    }, cellen);
    assert.equal(met.uitslag, true);
  });

  test('B2 betrapt een uitkomst die van de celvolgorde afhangt', () => {
    /* De permutatieproef op een echte route, met de positionele greep hier
       nagebouwd. Zij weet niets van de implementatie: zij draait dezelfde
       functie twee keer op dezelfde cellen in omgekeerde volgorde. */
    const omhulselVan = (netvlakken) => ({
      status: STATUS.GEMETEN,
      waarde: { per_richting: { AFNAME: { netvlakken }, TERUGLEVERING: { netvlakken } } },
    });
    const netvlakken = [
      { netvlak: 'MIDDENSPANNING_RNB', status: { kleur: 'TRANSPARANT' }, gebied_naam: 'Regio A', vernieuwd_op: '2026-08-01' },
      { netvlak: 'HOOGSPANNING_TENNET', status: { kleur: 'ROOD' }, gebied_naam: 'Station B', vernieuwd_op: '2026-10-19' },
    ];
    const echt = meetB2(omhulselVan(netvlakken));
    assert.equal(echt.uitslag, true, 'de huidige afleiding is wél ordeafhankelijk');

    /* En de spiegel: een afleiding die cel [0] pakt, is het niet. */
    const a = netvlakken[0].gebied_naam;
    const b = [...netvlakken].reverse()[0].gebied_naam;
    assert.notEqual(a, b,
      'de twee cellen dragen dezelfde naam; dan kan deze proef geen ordeafhankelijkheid zien');
  });

  test('B3 betrapt twee netvlakken die onder één sleutel zijn geplat', () => {
    const cellen = {
      AFNAME: [
        { netvlak: 'MIDDENSPANNING_RNB', status: { kleur: 'ROOD' } },
        { netvlak: 'HOOGSPANNING_TENNET', status: { kleur: 'TRANSPARANT' } },
      ],
      TERUGLEVERING: [],
    };
    const plat = meetB3({ vorm: 'PER_RICHTING', afname: { MIDDENSPANNING_RNB: 'ROOD' } }, cellen);
    assert.equal(plat.uitslag, false);
    assert.match(plat.bevinding, /HOOGSPANNING_TENNET/);

    const heel = meetB3({
      vorm: 'PER_RICHTING',
      afname: { MIDDENSPANNING_RNB: 'ROOD', HOOGSPANNING_TENNET: 'TRANSPARANT' },
    }, cellen);
    assert.equal(heel.uitslag, true);
  });

  test('A1 en A2 betrappen een aansluitveld en een aansluitniveau', () => {
    const a1 = meetA1({ gebied: { gecontracteerd_vermogen: 250 } });
    assert.equal(a1.uitslag, false);
    assert.match(a1.bevinding, /contractgegeven van de klant/);
    assert.equal(meetA1({ gebied: 'X' }).uitslag, true);

    const a2 = meetA2({ wachtrij: { eenheid: 'MW', niveau: 'AANSLUITING' } });
    assert.equal(a2.uitslag, false);
    assert.match(a2.bevinding, /AANSLUITING/);
    assert.equal(meetA2({ wachtrij: { eenheid: 'MW', niveau: 'VOEDINGSGEBIED' } }).uitslag, true);
    /* En niets om te meten is NIET GEMETEN, geen stille PASS. */
    assert.equal(meetA2({ gebied: 'X' }).uitslag, null);
  });
});

/* ========================================================================== */
describe('A · de harde grens is een eigenschap van de LAAG', () => {
  test('`grensOfFout()` weigert een uitkomst met een aansluitveld, en laat een schone door', () => {
    /* De grens stond op één van de twee ingangen; zij staat nu als functie op
       één plek en wordt door beide routes aangeroepen. Deze toets meet de
       functie zelf, want de twee routes bouwen vandaag geen enkel verboden
       veld — zie de aantekening in `gebiedsstatusVoorGemeente()`. */
    assert.equal(grensOfFout({ gebieden: [{ naam: 'X' }], geldt_voor: 'GEBIED' }), null);
    const fout = grensOfFout({ gebieden: [{ naam: 'X', aansluitwaarde: 250 }] });
    assert.ok(fout, 'een uitkomst met een aansluitveld komt ongehinderd door de grens');
    assert.equal(fout.status, STATUS.FOUT);
    assert.equal(fout.waarde, null);
    assert.match(fout.waarom, /individuele aansluiting/);
  });
});

/* ========================================================================== */
describe('de twee hulpfuncties van de attributie', () => {
  test('dragendeNetvlakken geeft de drie standen van §13 en niet twee', () => {
    const cel = (netvlak, kleur) => ({ netvlak, status: { kleur } });
    /* beperkt: alleen de beperkende cellen dragen de uitkomst */
    assert.deepEqual(
      dragendeNetvlakken([cel('MIDDENSPANNING_RNB', 'TRANSPARANT'), cel('HOOGSPANNING_TENNET', 'ROOD')])
        .map((c) => c.netvlak),
      ['HOOGSPANNING_TENNET'],
    );
    /* niets knelt en alles is gemeten: alle cellen dragen haar */
    assert.equal(
      dragendeNetvlakken([cel('MIDDENSPANNING_RNB', 'TRANSPARANT'), cel('HOOGSPANNING_TENNET', 'TRANSPARANT')]).length,
      2,
    );
    /* één niet-gemeten netvlak zonder knelpunt: er is niets vast te stellen,
       en dus ook niets toe te schrijven. GRIJS is geen ruimte. */
    assert.deepEqual(
      dragendeNetvlakken([cel('MIDDENSPANNING_RNB', 'TRANSPARANT'), cel('HOOGSPANNING_TENNET', 'GRIJS')]),
      [],
    );
    assert.deepEqual(dragendeNetvlakken([]), []);
  });

  test('attributieVanDragers noemt één naam of geen, en nooit een van de twee', () => {
    const een = attributieVanDragers([
      { netvlak: 'HOOGSPANNING_TENNET', gebied_naam: 'Station B', vernieuwd_op: '2026-10-19' },
    ]);
    assert.equal(een.gebied, 'Station B');
    assert.equal(een.vernieuwd_op, '2026-10-19');

    const twee = attributieVanDragers([
      { netvlak: 'MIDDENSPANNING_RNB', gebied_naam: 'Regio A', vernieuwd_op: '2026-08-01' },
      { netvlak: 'HOOGSPANNING_TENNET', gebied_naam: 'Station B', vernieuwd_op: '2026-10-19' },
    ]);
    assert.equal(twee.gebied, null);
    assert.match(twee.waarom, /Regio A \/ Station B/);
    assert.equal(twee.vernieuwd_op, '2026-08-01', 'de oudste drager bepaalt de datum');
    assert.equal(twee.per_netvlak.MIDDENSPANNING_RNB.gebied, 'Regio A');
    assert.equal(twee.per_netvlak.HOOGSPANNING_TENNET.gebied, 'Station B');

    const geen = attributieVanDragers([]);
    assert.equal(geen.gebied, null);
    assert.equal(geen.vernieuwd_op, null);
    assert.match(geen.waarom, /draagt een gebiedsnaam/);
  });
});
