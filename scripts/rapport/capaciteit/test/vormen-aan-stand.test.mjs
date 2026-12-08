/* ============================================================================
   TOETS — HET TRANSPORTVORMENREGISTER AAN DE GEMETEN GEBIEDSSTAND
   ----------------------------------------------------------------------------
   HET GAT, GEMETEN OP 4 DECEMBER 2026.

   `transportvormenVoor()` in netbeheerder-intelligence.mjs selecteert op
   netbeheerdersleutel en op geografische beschikbaarheid; `geldtHier()` daar
   kijkt naar gemeentecode en provincie. Een grep op het woord 'congestie' in
   dat bestand gaf NUL treffers. De gemeten stand per netvlak en per richting
   raakte de selectie dus niet, terwijl 33 van de 39 vormen in het register een
   soort dragen die alleen bestaat OMDAT er krapte is: congestiemanagement 3,
   capaciteitsbeperkend 6, flexdienst 11, tijdsgebonden 8 en alternatief 5,
   samen 33. De zes andere zijn regulier 1, groepscontract 3 en collectief 2.
   Geteld over `soort`, en een vorm draagt precies één soort.

   `koppelVormenAanStand()` legt die stand ernaast. DRIE DINGEN DIE ZIJ NIET
   DOET, en alle drie zijn een eis:

     zij verwijdert geen vorm uit de lijst — of een vorm contractueel bestaat,
       is geen uitkomst van een kleurmeting;
     zij voegt geen netvlakken samen — dat verbiedt §17;
     zij verzint geen richting per vorm — het register draagt die niet, en dat
       is hieronder gemeten in plaats van aangenomen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as KOPPELING from '../koppeling.mjs';
import { RICHTING } from '../model.mjs';
import { bestandenUitRijen, gebiedsstatusVoorPostcode, machineleesbareStand } from '../index.mjs';
import { transportvormenVoorGemeente } from '../../netbeheerder-intelligence.mjs';
import { rijenVan, PC6, TENNET, PROJECTEN, JAREN } from './hulp.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const REGISTER = JSON.parse(
  readFileSync(join(WORTEL, 'data', 'netbeheerders', 'transportvormen.json'), 'utf8'),
);

const BESTANDEN = bestandenUitRijen({
  pc6: rijenVan(PC6), tennet: rijenVan(TENNET),
  projecten: rijenVan(PROJECTEN), jaren: rijenVan(JAREN),
  bronversie: 'fixture-2026-11-30',
});

/* De ingang met een eigen faalboodschap, zodat de uitslag het GAT noemt en
   niet een ontbrekende export. */
function koppel(...a) {
  assert.equal(typeof KOPPELING.koppelVormenAanStand, 'function',
    'koppeling.mjs kent geen koppelVormenAanStand(): het transportvormenregister is niet aan de '
    + 'gemeten gebiedsstand gekoppeld, dus een vorm kan worden aangeboden zonder dat de gemeten '
    + 'beperking de selectie of de urgentie raakt');
  return KOPPELING.koppelVormenAanStand(...a);
}
const SOORTGROND = () => {
  assert.ok(KOPPELING.SOORTGROND, 'koppeling.mjs draagt geen SOORTGROND-indeling');
  return KOPPELING.SOORTGROND;
};
const STAND = () => {
  assert.ok(KOPPELING.KNELPUNTSTAND, 'koppeling.mjs draagt geen KNELPUNTSTAND');
  return KOPPELING.KNELPUNTSTAND;
};

/* ========================================================================== */
describe('het register draagt geen richting en geen netvlak per vorm — gemeten', () => {
  test('nul van de 39 vormen draagt een richtingveld', () => {
    const vormen = REGISTER.transportvormen;
    assert.equal(vormen.length, 39);
    const met = vormen.filter((v) => Object.keys(v)
      .some((k) => /richting|afname|opwek|teruglever/i.test(k)));
    assert.deepEqual(met.map((v) => v.sleutel), [],
      'een vorm draagt wél een richting; dan mag de koppeling die gebruiken en hoort deze '
      + 'toelichting te veranderen');
  });

  test('elke soort in het register staat in SOORTGROND', () => {
    /* ZONDER DEZE HAAK VALT EEN NIEUWE SOORT STIL DOOR. Dat is de val die in
       deze repository eerder GRIJS aan de goede kant van de streep zette. */
    const soorten = [...new Set(REGISTER.transportvormen.map((v) => v.soort))].sort();
    const onbekend = soorten.filter((s) => !SOORTGROND()[s]);
    assert.deepEqual(onbekend, [],
      `deze soorten zijn niet ingedeeld: ${onbekend.join(', ')}`);
  });

  test('en elke post in SOORTGROND noemt een reden', () => {
    for (const [soort, g] of Object.entries(SOORTGROND())) {
      assert.equal(typeof g.vraagt_knelpunt, 'boolean', `${soort} draagt geen booleaanse grond`);
      assert.ok(g.waarom && g.waarom.length > 40, `${soort} draagt geen bruikbare reden`);
    }
  });

  test('drieëndertig van de 39 vormen vragen een gemeten knelpunt, zes niet', () => {
    /* HET GETAL ZELF, geteld uit het register en niet overgenomen — en een
       eerste telling uit het hoofd gaf hier 24. Daarom staat het in een toets
       en niet in een alinea. */
    const vraagt = REGISTER.transportvormen
      .filter((v) => SOORTGROND()[v.soort]?.vraagt_knelpunt === true);
    const niet = REGISTER.transportvormen
      .filter((v) => SOORTGROND()[v.soort]?.vraagt_knelpunt === false);
    assert.equal(vraagt.length, 33, `gemeten: ${vraagt.length}`);
    assert.equal(niet.length, 6, `gemeten: ${niet.length}`);
    assert.equal(vraagt.length + niet.length, REGISTER.transportvormen.length,
      'de twee tellingen sluiten niet op het register; dan is een soort niet ingedeeld');
  });
});

/* ========================================================================== */
describe('de drie knelpuntstanden, en geen van de drie valt stil naar ruimte', () => {
  test('zonder stand: NIET_VASTGESTELD, en dat is geen gebied zonder congestie', () => {
    const u = koppel([{ sleutel: 'x', soort: 'congestiemanagement' }], null);
    assert.equal(u.knelpunt.stand, STAND().NIET_VASTGESTELD);
    assert.match(u.knelpunt.waarom, /geen gebied zonder congestie/);
    assert.equal(u.vormen[0].gemeten_grond, false);
  });

  test('een gemeentestand (MEERDUIDIG) draagt geen richting en levert dus NIET_VASTGESTELD', () => {
    const u = koppel([{ sleutel: 'x', soort: 'congestiemanagement' }],
      { vorm: 'MEERDUIDIG', gebieden: 3, afname: null, teruglevering: null });
    assert.equal(u.knelpunt.stand, STAND().NIET_VASTGESTELD);
    assert.match(u.knelpunt.waarom, /geen capaciteitsgebied/);
  });

  test('één GRIJS netvlak naast een gemeten TRANSPARANT is GEEN ruimte', () => {
    /* DE GEMETEN VAL. Kleurcode -1 betekent in de bron letterlijk
       "onvoldoende data over dit gebied". `beperkt_*` geeft daar null, en null
       mag hier nooit als false lezen. */
    const u = koppel([{ sleutel: 'x', soort: 'flexdienst' }], {
      vorm: 'PER_RICHTING',
      afname: { MIDDENSPANNING: 'TRANSPARANT', HOOGSPANNING: 'GRIJS' },
      teruglevering: { MIDDENSPANNING: 'TRANSPARANT' },
      beperkt_afname: null,
      beperkt_teruglevering: false,
    });
    assert.equal(u.knelpunt.stand, STAND().NIET_VASTGESTELD);
    assert.match(u.knelpunt.waarom, /geen ruimte/i);
    assert.equal(u.vormen[0].gemeten_grond, false);
    assert.match(u.vormen[0].waarom, /geen gemeten weerlegging/);
  });

  test('alles gemeten en niets knelt: GEMETEN_RUIMTE, en een congestievorm mist dan grond', () => {
    const u = koppel([
      { sleutel: 'cm', soort: 'congestiemanagement' },
      { sleutel: 'ato', soort: 'regulier' },
    ], {
      vorm: 'PER_RICHTING',
      afname: { MIDDENSPANNING: 'TRANSPARANT' },
      teruglevering: { MIDDENSPANNING: 'TRANSPARANT' },
      beperkt_afname: false, beperkt_teruglevering: false,
    });
    assert.equal(u.knelpunt.stand, STAND().GEMETEN_RUIMTE);
    const cm = u.vormen.find((v) => v.sleutel === 'cm');
    assert.equal(cm.gemeten_grond, false);
    assert.match(cm.waarom, /contractueel bestaat, blijft waar/);
    /* EEN REGULIERE VORM VERLIEST ZIJN GROND NIET: hij heeft er geen nodig. */
    assert.equal(u.vormen.find((v) => v.sleutel === 'ato').gemeten_grond, true);
  });

  test('één gemeten knelpunt in één richting is genoeg, ook als het andere netvlak onbekend is', () => {
    const u = koppel([{ sleutel: 'cbc', soort: 'capaciteitsbeperkend' }], {
      vorm: 'PER_RICHTING',
      afname: { MIDDENSPANNING: 'ROOD', HOOGSPANNING: 'GRIJS' },
      teruglevering: { MIDDENSPANNING: 'GRIJS' },
      beperkt_afname: true, beperkt_teruglevering: null,
    });
    assert.equal(u.knelpunt.stand, STAND().GEMETEN_KNELPUNT);
    assert.equal(u.vormen[0].gemeten_grond, true);
  });

  test('een onbekende soort valt NIET door naar ondersteund', () => {
    const u = koppel([{ sleutel: 'nieuw', soort: 'nog-niet-ingedeeld' }], {
      vorm: 'PER_RICHTING', afname: {}, teruglevering: {},
      beperkt_afname: true, beperkt_teruglevering: true,
    });
    assert.deepEqual(u.onbekende_soorten, ['nog-niet-ingedeeld']);
    assert.equal(u.vormen[0].gemeten_grond, false);
    assert.equal(u.vormen[0].vraagt_knelpunt, null,
      'een niet-ingedeelde soort hoort geen booleaanse grond te krijgen');
  });
});

/* ========================================================================== */
describe('de netvlakken blijven apart, en de koppeling kiest niets', () => {
  test('de gemeten stand reist PER RICHTING mee in de uitkomst', () => {
    const u = koppel([{ sleutel: 'x', soort: 'flexdienst' }], {
      vorm: 'PER_RICHTING',
      afname: { MIDDENSPANNING: 'TRANSPARANT', HOOGSPANNING: 'ROOD' },
      teruglevering: { MIDDENSPANNING: 'TRANSPARANT', HOOGSPANNING: 'TRANSPARANT' },
      beperkt_afname: true, beperkt_teruglevering: false,
    });
    const pr = u.knelpunt.per_richting;
    assert.deepEqual(pr[RICHTING.AFNAME].netvlakken,
      { MIDDENSPANNING: 'TRANSPARANT', HOOGSPANNING: 'ROOD' });
    assert.equal(pr[RICHTING.AFNAME].beperkt, true);
    assert.equal(pr[RICHTING.TERUGLEVERING].beperkt, false);
    /* GEEN SAMENVOEGING. */
    const tekst = JSON.stringify(u);
    for (const verboden of ['strengste', 'samengevat', 'netvlak_totaal']) {
      assert.ok(!tekst.includes(verboden), `de uitkomst draagt '${verboden}'`);
    }
  });

  test('de lijst wordt niet ingekort: elke vorm komt terug', () => {
    const vormen = REGISTER.transportvormen.map((v) => ({ sleutel: v.sleutel, soort: v.soort }));
    const u = koppel(vormen, null);
    assert.equal(u.vormen.length, 39);
    assert.deepEqual(u.vormen.map((v) => v.sleutel), vormen.map((v) => v.sleutel));
  });

  test('het voorbehoud over de ontbrekende richting reist mee in de uitkomst', () => {
    const u = koppel([], null);
    assert.match(u.voorbehoud, /geen richting en geen netvlak/);
  });
});

/* ========================================================================== */
describe('op de gemeten voorraadfixture, met de vormen van de echte netbeheerder', () => {
  test('een postcode met een gemeten knelpunt ondersteunt de congestievormen van die netbeheerder', async () => {
    /* GEMETEN GEVAL. 7532CC in Enschede: de regionale netbeheerder staat op
       ROOD bij afname en TRANSPARANT bij teruglevering. Die ene postcode is
       de reden dat deze koppeling bestaat — zonder haar zou de selectie
       dezelfde zijn als in een gebied zonder enige beperking. */
    const st = await gebiedsstatusVoorPostcode('7532CC', { bestanden: BESTANDEN });
    const stand = machineleesbareStand(st);
    assert.ok(stand, 'de fixture levert geen machineleesbare stand voor 7532CC');
    assert.equal(stand.vorm, 'PER_RICHTING');

    const vormen = transportvormenVoorGemeente('0153');
    const lijst = [...(vormen.lokaal || []), ...(vormen.mogelijk || []), ...(vormen.landelijk || [])];
    assert.ok(lijst.length > 0, 'het register levert voor gemeente 0153 geen enkele vorm');

    const u = koppel(lijst, stand);
    assert.deepEqual(u.onbekende_soorten, []);
    assert.equal(u.knelpunt.stand, STAND().GEMETEN_KNELPUNT,
      `gemeten stand: ${JSON.stringify(u.knelpunt)}`);
    assert.ok(u.ondersteund > 0, 'geen enkele vorm wordt door de gemeten stand ondersteund');
    assert.equal(u.ondersteund + u.zonder_gemeten_grond, lijst.length,
      'de telling sluit niet op het aantal vormen');
  });
});
