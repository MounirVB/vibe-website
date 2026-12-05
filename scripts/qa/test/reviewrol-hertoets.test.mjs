/* ============================================================================
   POORT — "HERHAAL RELEVANTE TESTS NA REPARATIE" IS GEEN BESTANDSCONTROLE
   ----------------------------------------------------------------------------
   §66 vraagt twee dingen van het herstel, en het acceptatiecriterium van ACC-06
   zegt ze na: *"bevestigde kritieke bevindingen hersteld EN DE BETROKKEN
   TOETSEN OPNIEUW GEDRAAID"*.

   `scripts/qa/reviewrol.mjs` mat tot 5 december 2026 alleen `existsSync()` op
   het genoemde toetsbestand. Dat is de bestandsNAAM lezen, niet de toets
   draaien — en het verschil is precies de vorm waarop deze repository het
   vaakst is omgevallen: een poort die iets anders meet dan wat hij beweert.
   Gemeten gevolg: een register dat OPGELOST meldt met een toetsbestand dat
   bestaat en ROOD is, kwam door als HERSTELD, en het eindoordeel luidde "alle
   30 kritieke bevindingen hersteld met een bestaande toets".

   WAT HIERONDER WORDT BEWAAKT:

   1 · DE KERN. Een herstelclaim met een BESTAAND maar ROOD toetsbestand is
       HERSTELD_TOETS_ROOD en geen HERSTELD. Zonder de reparatie geeft deze
       toets HERSTELD, want de vierde parameter bestond niet.
   2 · DRIETALLIG. Zonder hertoetser is `toets_groen` `null` — NIET GEDRAAID —
       en niet `false`. Een meting die niet is gedaan, mag niet als rood én
       niet als groen lezen.
   3 · DE DRAAIER DRAAIT WERKELIJK. `draaiToetsbestand()` wordt tegen twee
       echte, hier ter plekke geschreven toetsbestanden gelegd: een groen en een
       rood. Zonder die twee zou de hele laag een bewering zijn.
   4 · ELK PAD ÉÉN KEER. Zes van de dertig bevindingen delen hun toetsbestand
       met een andere; de hertoetser mag die niet dubbel draaien.
   5 · HET OORDEEL ZAKT EROP. `poortoordeel()` faalt op een rode herhaling, en
       ook wanneer de herhaling NIET IS GEDRAAID.

   GEEN AANTAL EN GEEN VINDPLAATS WORDT HIER VASTGEPIND. De registers in deze
   toetsen zijn synthetisch en staan in dit bestand; wat de echte rol vandaag
   telt, hoort deze poort niet tegen te houden.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  HERSTEL, FAALSTANDEN, STAND, GEBIEDEN,
  herstelstandVan, maakHertoetser, draaiToetsbestand, herstelsamenvatting, poortoordeel,
} from '../reviewrol.mjs';

/* Een register dat precies één ding zegt: deze bevinding is opgelost en de
   toets staat er. Alles wat hieronder verschilt, is de UITSLAG van die toets. */
const REGISTER = {
  _gemeten: '2026-12-05',
  bevindingen: [
    { gebied: '09', kenmerk: 'B1', bevinding: '1', stand: 'OPGELOST', bewijs: 'toets/een.test.mjs', waarom: 'grijs las als ruimte' },
    { gebied: '09', kenmerk: 'B2', bevinding: '2', stand: 'DEELS_OPGELOST', bewijs: 'toets/een.test.mjs', waarom: 'de helft staat nog' },
    { gebied: '05', kenmerk: 'A01', bevinding: '9', stand: 'OPEN', bewijs: 'toets/een.test.mjs', waarom: 'een uitrolbesluit' },
  ],
};
const BESTAAT = () => true;

describe('1 · DE KERN · een bestaande toets die ROOD is, is geen herstelbewijs', () => {
  test('een herstelclaim met een rode herhaalde toets wordt HERSTELD_TOETS_ROOD', () => {
    const rood = () => ({ gedraaid: true, groen: false, exitcode: 1, toetsen: 8, gefaald: 4, duur_ms: 12 });
    const b = herstelstandVan({ gebied: '09', kenmerk: 'B1' }, REGISTER, BESTAAT, rood);
    assert.equal(b.herstel, HERSTEL.TOETS_ROOD,
      'de rol neemt het register aan zodra het toetsBESTAND bestaat, zonder de toets te draaien.\n'
      + '§66 vraagt "herhaal relevante tests na reparatie" en ACC-06 zegt dat na: een bestandsnaam\n'
      + 'is geen herhaling. Een toets die bestaat en faalt, houdt de reparatie niet vast.');
    assert.equal(b.toets_groen, false, 'de uitslag van de herhaling hoort leesbaar te zijn');
    assert.equal(b.bewijs_bestaat, true,
      'het bestand bestond; dat is juist het punt — hierop was de oude controle groen');
    assert.match(b.waarom, /OPNIEUW GEDRAAID en faalt/);
    /* En wat het register BEWEERDE blijft staan, zodat na te gaan is of de
       claim of de toets fout is. */
    assert.equal(b.stand, 'OPGELOST');
  });

  test('een DEELS_OPGELOST met een rode toets zakt even hard', () => {
    const rood = () => ({ gedraaid: true, groen: false, exitcode: 1, toetsen: 3, gefaald: 1, duur_ms: 9 });
    assert.equal(
      herstelstandVan({ gebied: '09', kenmerk: 'B2' }, REGISTER, BESTAAT, rood).herstel,
      HERSTEL.TOETS_ROOD,
      'een half weggenomen bevinding met een falende toets is geen half bewijs maar geen bewijs',
    );
  });

  test('een GROENE herhaalde toets blijft HERSTELD, met de uitslag erbij', () => {
    const groen = () => ({ gedraaid: true, groen: true, exitcode: 0, toetsen: 8, gefaald: 0, duur_ms: 11 });
    const b = herstelstandVan({ gebied: '09', kenmerk: 'B1' }, REGISTER, BESTAAT, groen);
    assert.equal(b.herstel, HERSTEL.HERSTELD, 'een groene herhaling hoort de stand niet te verslechteren');
    assert.equal(b.toets_groen, true);
    assert.equal(b.toets_uitslag.toetsen, 8, 'de aantallen uit de loop horen bewaard te blijven');
  });

  test('een OPEN bevinding wordt niet herdraaid — haar toets is geen herstelbewijs', () => {
    let aangeroepen = 0;
    const draai = () => { aangeroepen += 1; return { gedraaid: true, groen: true, exitcode: 0, toetsen: 1, gefaald: 0, duur_ms: 1 }; };
    const b = herstelstandVan({ gebied: '05', kenmerk: 'A01' }, REGISTER, BESTAAT, draai);
    assert.equal(b.herstel, HERSTEL.OPEN, 'een groene toets mag een openstaande bevinding niet dichten');
    assert.equal(aangeroepen, 0, 'er is een toets gedraaid voor een bevinding die openstaat');
    assert.equal(b.toets_groen, null);
  });

  test('een niet-bestaand toetsbestand wordt niet gedraaid en blijft ZONDER BEWIJS', () => {
    let aangeroepen = 0;
    const draai = () => { aangeroepen += 1; return { gedraaid: true, groen: true }; };
    const b = herstelstandVan({ gebied: '09', kenmerk: 'B1' }, REGISTER, () => false, draai);
    assert.equal(b.herstel, HERSTEL.ZONDER_BEWIJS);
    assert.equal(aangeroepen, 0, 'er valt niets te draaien aan een bestand dat niet bestaat');
    assert.equal(b.toets_groen, null, 'niet gedraaid is null en niet false');
  });

  test('HERSTELD_TOETS_ROOD staat in de standen waarop --streng zakt', () => {
    assert.ok(FAALSTANDEN.has(HERSTEL.TOETS_ROOD),
      'een rode herhaling die de poort niet laat zakken, is geen poort');
  });
});

describe('2 · DRIETALLIG · niet gedraaid is niet groen en niet rood', () => {
  test('zonder hertoetser is toets_groen null en blijft de stand wat zij was', () => {
    const b = herstelstandVan({ gebied: '09', kenmerk: 'B1' }, REGISTER, BESTAAT);
    assert.equal(b.toets_groen, null,
      'NIET GEDRAAID moet een eigen waarde zijn. Zou dit `false` zijn, dan zakte elke rol die\n'
      + 'zonder --hertoets draait; zou het `true` zijn, dan leest niet-gemeten als geslaagd.');
    assert.equal(b.herstel, HERSTEL.HERSTELD,
      'zonder herhaling blijft de oude uitspraak staan: bestand bestaat, herhaling niet gemeten');
  });

  test('een draaier die NIET van de grond komt geeft null en niet false', () => {
    const kapot = () => ({ gedraaid: false, groen: null, exitcode: null, toetsen: null, gefaald: null, duur_ms: 3, reden: 'geen node' });
    const b = herstelstandVan({ gebied: '09', kenmerk: 'B1' }, REGISTER, BESTAAT, kapot);
    assert.equal(b.toets_groen, null, 'een kapotte meting is geen rode toets');
    assert.equal(b.herstel, HERSTEL.HERSTELD,
      'een mislukte MEETPOGING mag de bevinding niet rood maken; dan leest een stuk harnas als een\n'
      + 'stuk defecte code');
  });

  test('de samenvatting telt de drie gevallen apart', () => {
    const maak = (herstel, toets) => ({ herstel, toets_groen: toets, bewijs: 'toets/een.test.mjs', toets_uitslag: toets === null ? null : { duur_ms: 1 } });
    const h = herstelsamenvatting([{ herstel: [
      maak(HERSTEL.HERSTELD, true), maak(HERSTEL.TOETS_ROOD, false), maak(HERSTEL.HERSTELD, null),
    ] }]);
    assert.deepEqual(h.herhaald, { groen: 1, rood: 1, niet_gedraaid: 1 },
      'de drie gevallen horen drie getallen te zijn; een restpost verbergt het middelste');
  });
});

describe('3 · DE DRAAIER DRAAIT WERKELIJK EEN TOETSBESTAND', () => {
  /* Twee echte toetsbestanden, hier geschreven. Zij staan in de tijdelijke map
     van dit platform (`os.tmpdir()`) en niet op een vast pad: een toets die zijn
     omgeving pint, breekt in een verse werkboom. */
  let map;
  test('een GROEN bestand geeft groen met zijn aantallen', () => {
    map = mkdtempSync(join(tmpdir(), 'reviewrol-hertoets-'));
    const pad = join(map, 'groen.test.mjs');
    writeFileSync(pad, "import {test} from 'node:test';\ntest('a', () => {});\ntest('b', () => {});\n");
    const u = draaiToetsbestand(pad);
    assert.equal(u.gedraaid, true);
    assert.equal(u.groen, true, 'een bestand met twee geslaagde toetsen hoort groen te zijn');
    assert.equal(u.exitcode, 0);
    assert.ok(u.toetsen >= 2, `er zijn ${u.toetsen} toetsen geteld; de loop draaide er twee`);
    assert.equal(u.gefaald, 0);
    assert.equal(typeof u.duur_ms, 'number');
  });

  test('een ROOD bestand geeft rood, en DAT is wat existsSync niet kon zien', () => {
    const pad = join(map, 'rood.test.mjs');
    writeFileSync(
      pad,
      "import {test} from 'node:test';\nimport assert from 'node:assert/strict';\n"
      + "test('a', () => {});\ntest('b', () => { assert.equal(1, 2); });\n",
    );
    const u = draaiToetsbestand(pad);
    assert.equal(u.gedraaid, true, 'de loop is wel gedraaid; hij is alleen niet geslaagd');
    assert.equal(u.groen, false,
      'dit bestand BESTAAT en faalt. Precies hier was de oude controle groen.');
    assert.notEqual(u.exitcode, 0);
    assert.ok(u.gefaald >= 1, `er is ${u.gefaald} gefaalde toets geteld en de loop had er een`);
  });

  test('een bestand dat op zijn import omvalt is ook rood', () => {
    /* Een lege of kapotte toets is de gemene variant: hij meet niets en zag er
       bij een bestandscontrole uit als bewijs. */
    const pad = join(map, 'kapot.test.mjs');
    writeFileSync(pad, "import {ditBestaatNiet} from 'node:bestaat-niet';\n");
    const u = draaiToetsbestand(pad);
    assert.equal(u.groen, false, 'een toetsbestand dat niet eens laadt, houdt geen reparatie vast');
    rmSync(map, { recursive: true, force: true });
  });
});

describe('4 · ELK TOETSBESTAND ÉÉN KEER', () => {
  test('twee bevindingen met hetzelfde toetsbestand draaien die toets één keer', () => {
    const gedraaid = [];
    const hertoetser = maakHertoetser({
      draai: (pad) => { gedraaid.push(pad); return { gedraaid: true, groen: true, exitcode: 0, toetsen: 1, gefaald: 0, duur_ms: 1 }; },
    });
    for (const kenmerk of ['B1', 'B2']) {
      herstelstandVan({ gebied: '09', kenmerk }, REGISTER, BESTAAT, hertoetser);
    }
    assert.deepEqual(gedraaid, ['toets/een.test.mjs'],
      'beide bevindingen noemen hetzelfde toetsbestand; dan hoort dat bestand één keer te draaien.\n'
      + 'Anders meet de rol dezelfde toets meermaals in plaats van elke bevinding één keer.');
  });
});

describe('5 · HET EINDOORDEEL ZAKT OP EEN RODE OF ONGEDRAAIDE HERHALING', () => {
  /* Een synthetische rol: alle gebieden gereviewd, één kritieke bevinding per
     gebied. De standen van die bevindingen zijn wat per geval verschilt. */
  const rolMet = (herstelstanden) => GEBIEDEN.map((g, i) => ({
    ...g,
    stand: STAND.GEREVIEWD,
    oordeel: 'GOED',
    ernst: { KRITIEK: 1, HOOG: 0, MIDDEL: 0, LAAG: 0 },
    herstel: [herstelstanden[i % herstelstanden.length]],
  }));
  const schoon = { herstel: HERSTEL.HERSTELD, toets_groen: true, bewijs: 'toets/een.test.mjs', toets_uitslag: { duur_ms: 5 } };

  test('alles groen EN herdraaid is het enige dat VOLLEDIG heet', () => {
    const r = rolMet([schoon]);
    const o = poortoordeel(r, { register: REGISTER, hertoetsGevraagd: true });
    assert.equal(o.faalt, false);
    assert.match(o.oordeel, /^VOLLEDIG/);
    assert.match(o.oordeel, /OPNIEUW GEDRAAID en groen/,
      'het oordeel hoort te zeggen dat de herhaling is gedraaid en niet alleen dat er een toets is');
  });

  test('een rode herhaling laat de poort zakken en wordt benoemd', () => {
    const r = rolMet([schoon, { herstel: HERSTEL.TOETS_ROOD, toets_groen: false, bewijs: 'toets/rood.test.mjs', toets_uitslag: { duur_ms: 5 } }]);
    const o = poortoordeel(r, { register: REGISTER, hertoetsGevraagd: true });
    assert.equal(o.faalt, true, 'een rode herhaalde toets MOET de poort laten zakken');
    assert.match(o.oordeel, /HERSTELD_TOETS_ROOD/,
      'het oordeel noemt niet wat er mis is; dan moet de lezer de uitvoer afzoeken');
  });

  test('ZONDER herhaling is het oordeel niet VOLLEDIG, hoe groen de rest ook is', () => {
    const r = rolMet([{ ...schoon, toets_groen: null, toets_uitslag: null }]);
    const o = poortoordeel(r, { register: REGISTER, hertoetsGevraagd: false });
    assert.equal(o.faalt, true,
      'elke bevinding is verantwoord met een BESTAAND bestand, en dat las als VOLLEDIG. §66 vraagt\n'
      + 'ook de herhaling, en die is dan niet gedraaid — dat is geen PASS.');
    assert.match(o.oordeel, /HERHALING NIET GEDRAAID/);
  });

  test('een herhaling die maar DEELS is gedraaid, is ook niet volledig', () => {
    const r = rolMet([schoon, { ...schoon, toets_groen: null, toets_uitslag: null }]);
    const o = poortoordeel(r, { register: REGISTER, hertoetsGevraagd: true });
    assert.equal(o.faalt, true);
    assert.match(o.oordeel, /HERHALING INCOMPLEET/,
      'een halve herhaling hoort als halve herhaling te lezen en niet als volledige');
  });

  test('zonder register blijft het oordeel NIET GEMETEN en geen nul', () => {
    const o = poortoordeel(rolMet([schoon]), { register: null, hertoetsGevraagd: true });
    assert.equal(o.faalt, true);
    assert.match(o.oordeel, /HERSTEL NIET GEMETEN/);
  });
});
