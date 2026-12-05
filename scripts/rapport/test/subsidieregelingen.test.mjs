/* ============================================================================
   SUB-01 — DE ZES REGELINGEN, HUN POORTEN EN HUN ACTUALITEIT
   ----------------------------------------------------------------------------
     node --test scripts/rapport/test/subsidieregelingen.test.mjs

   Het bewijsveld van SUB-01 zei: "De 6 andere regelingen van §20 (Flex-e, EIA,
   SDE++, DUMAVA, SVVE, lokaal) hebben geen eigen register". Deze toetsen meten
   het REGISTER en zijn GEDRAG, niet die zin.

   DRIE DINGEN WORDEN HIER WERKELIJK GEMETEN, en elk komt uit het
   acceptatiecriterium: "geen verouderde bedragen of deadlines als actueel; geen
   gegarandeerde subsidie of compliance geclaimd".

     1 EEN OPEN LOKET MET EEN VERSTREKEN SLUITINGSDATUM IS VERLOPEN, en zijn
       bedragen komen niet op het blad. Met een erkenning mét hersteltermijn
       blokkeert hij niet; na die termijn weer wel.
     2 EEN SUBSIDIETOEZEGGING WORDT GEWEIGERD, in het register én in de uitvoer
       van het blad.
     3 EEN NIET GEMETEN GEGEVEN IS null EN NOOIT 0.

   GEEN ENKELE TOETS PINT EEN BEDRAG VAST. Een toets die '40 procent' eist, gaat
   rood zodra RVO zijn regeling wijzigt, en dat is geen defect. Wat hier wordt
   gemeten is dat elk bedrag dat op het blad komt uit het register komt, zijn
   bron en peildatum draagt, en wegvalt zodra zijn termijn is verstreken.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zonderCommentaar } from '../../qa/statisch.mjs';
import {
  laadRegelingen, valideerRegister, valideerRegeling, beoordeelRegeling,
  beoordeelRegelingen, rolPast, scanSubsidiegaranties, SUBSIDIEGARANTIES,
  LOKETSTAND, REGELINGSTAND, BESTUURSLAGEN, dagenTussen, REGELINGENPAD,
} from '../subsidieregelingen.mjs';
import { subsidiesModule } from '../module-subsidies.mjs';
import { scanVerbodenBeweringen } from '../wetgeving.mjs';
import { toetsLicenties, gebruikteBronnen, sleutelVoor } from '../licentiepoort.mjs';
import { MODULESTATUS, ROLLEN } from '../contracten.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const PEILDATUM = '2026-12-05';

const FEITEN = {
  _aanvraag: { vastgoedtype: 'bedrijfspand', rol: 'eigenaar' },
  gemeente: { gemeentecode: '0202', naam: 'Arnhem', provincie: 'Gelderland' },
};

const blok = (m, patroon) => (m.blokken || []).find((b) => patroon.test(String(b.kop || '')));

/** Een minimale geldige regeling, om er één veld van te slopen. */
const goed = (over = {}) => ({
  sleutel: 'proef',
  naam: 'Proefregeling',
  afkorting: 'PROEF',
  bestuurslaag: 'RIJK',
  korte_omschrijving: 'Een regeling die alleen in deze toets bestaat.',
  doelgroep: { tekst: 'Iedereen die deze toets draait.', grond: 'verzonnen voor de toets', rollen: {} },
  loket: {
    stand: LOKETSTAND.OPEN,
    stand_letterlijk: 'Open voor aanvragen',
    open_van: '2026-01-01',
    open_tot: '2026-12-31',
    waarom: 'vastgelegd in deze toets',
  },
  bedragen: [{ wat: 'Percentage', soort: 'PERCENTAGE', waarde: 10, eenheid: 'procent', toelichting: null }],
  budget: null,
  niet_gemeten: [],
  bron: {
    naam: 'de toets zelf',
    url: 'https://www.rvo.nl/',
    opgehaald: '2026-12-05',
    http_status: null,
    gemeten_met: 'met de hand in deze toets gezet',
  },
  aanvullende_bronnen: [],
  bedragen_elders: null,
  erkend_verlopen: null,
  wijziging_aangekondigd: null,
  ...over,
});

const register = (regelingen) => ({
  versie: 'toets',
  opgesteld: '2026-12-05',
  _geen_garantie: 'Niets hierin is een toezegging.',
  regelingen,
});

/* ========================================================================== */
describe('SUB-01 · de zes regelingen hebben een eigen register', () => {
  const reg = laadRegelingen();

  test('de zes regelingen van §20 staan er allemaal in', () => {
    /* De zes die het bewijsveld van SUB-01 bij naam noemde. Een zevende
       (SPRILA) hoort erbij maar had al een register; die staat hier zonder
       bedragen en met een verwijzing. */
    const sleutels = reg.regelingen.map((r) => r.sleutel);
    for (const s of ['flex_e', 'eia', 'sde_plus_plus', 'dumava', 'svve', 'lokaal']) {
      assert.ok(sleutels.includes(s), `${s} staat niet in het register`);
    }
  });

  test('het echte register komt door zijn eigen keuring', () => {
    /* `laadRegelingen()` gooit bij een bevinding; dat hij hierboven iets
       teruggaf, is het bewijs. Deze toets maakt dat expliciet en meet
       bovendien dat de keuring WERKELIJK over het productieregister is
       gelopen en niet over een kopie. */
    assert.doesNotThrow(() => valideerRegister(reg, 'het echte register'));
    assert.ok(reg.regelingen.length >= 6);
    assert.match(REGELINGENPAD, /data[/\\]subsidies[/\\]regelingen\.json$/);
  });

  test('elke regeling draagt een bron met een URL en een peildatum', () => {
    /* Letterlijk het acceptatiecriterium: zonder vindplaats en datum is een
       bedrag niet na te lezen en niet op ouderdom te wegen. */
    for (const r of reg.regelingen) {
      assert.ok(r.bron?.url, `${r.sleutel} draagt geen bron-URL`);
      assert.match(String(r.bron.opgehaald), /^\d{4}-\d{2}-\d{2}$/, `${r.sleutel} draagt geen peildatum`);
      assert.ok(r.bron.gemeten_met, `${r.sleutel} zegt niet waarmee hij is gemeten`);
      assert.ok(BESTUURSLAGEN.includes(r.bestuurslaag), `${r.sleutel} draagt geen bestuurslaag`);
    }
  });

  test('SPRILA draagt hier GEEN bedragen maar een verwijzing naar het prijsregister', () => {
    /* Een tweede afschrift van dezelfde staffel veroudert apart. Dit is de
       regel die het prijsregister zelf stelt: wie een bedrag wil wijzigen,
       wijzigt het register en niet een tweede plek. */
    const s = reg.regelingen.find((r) => r.sleutel === 'sprila');
    assert.ok(s, 'SPRILA staat niet in het register');
    assert.deepEqual(s.bedragen, []);
    assert.equal(s.bedragen_elders, 'data/prijzen/prijsstaffels.json');
  });

  test('de lokale regelingen verwijzen naar het initiatievenregister en kopiëren niet', () => {
    const l = reg.regelingen.find((r) => r.sleutel === 'lokaal');
    assert.ok(l.uit_initiatievenregister, 'de lokale laag draagt geen verwijzing');
    assert.match(l.uit_initiatievenregister.pad, /data\/initiatieven\/initiatieven\.json/);
    assert.ok(l.uit_initiatievenregister.waarom, 'de verwijzing zegt niet waarom zij een verwijzing is');
  });

  test('een niet gemeten gegeven staat op null EN wordt genoemd', () => {
    /* DRIETALLIG. `0` en 'niet gemeten' sturen een lezer naar een andere
       handeling, en dat verschil is het hele punt van dit veld. */
    for (const r of reg.regelingen) {
      if (!r.bedragen.length && !r.bedragen_elders) {
        assert.ok(r.niet_gemeten.length,
          `${r.sleutel} draagt geen bedragen, geen verwijzing en geen enkele regel in niet_gemeten`);
      }
      if (r.budget && r.budget.nog_beschikbaar !== null) {
        assert.ok(r.budget.stand_per, `${r.sleutel}: een budgetbedrag zonder peildatum veroudert niet`);
      }
    }
  });

  test('het register bewaart zijn eigen geen-garantieregel', () => {
    assert.ok(reg._geen_garantie && reg._geen_garantie.length > 80);
    assert.throws(
      () => valideerRegister({ ...reg, _geen_garantie: '' }, 'zonder clausule'),
      /_geen_garantie/,
    );
  });
});

/* ========================================================================== */
describe('SUB-01 · de keuring keurt werkelijk AF', () => {
  /* Elke eis met een NEGATIEVE proef erbij. Een poort zonder bewijs dat hij
     afkeurt, is een poort waarvan niemand weet of hij vuurt. */
  test('het goede voorbeeld komt er schoon door — anders meet deze groep niets', () => {
    assert.deepEqual(valideerRegeling(goed()), []);
  });

  test('een bron zonder URL wordt afgekeurd', () => {
    const b = valideerRegeling(goed({ bron: { ...goed().bron, url: '' } }));
    assert.ok(b.some((x) => /geen URL/.test(x)), JSON.stringify(b));
  });

  test('een bron zonder peildatum wordt afgekeurd', () => {
    const b = valideerRegeling(goed({ bron: { ...goed().bron, opgehaald: 'onlangs' } }));
    assert.ok(b.some((x) => /peildatum/.test(x)), JSON.stringify(b));
  });

  test('een bron zonder gemeten_met wordt afgekeurd', () => {
    const b = valideerRegeling(goed({ bron: { ...goed().bron, gemeten_met: '' } }));
    assert.ok(b.some((x) => /waarmee hij is gemeten/.test(x)), JSON.stringify(b));
  });

  test('een http_status die ONTBREEKT wordt afgekeurd; null mag', () => {
    const zonder = { ...goed().bron };
    delete zonder.http_status;
    assert.ok(valideerRegeling(goed({ bron: zonder })).some((x) => /http_status/.test(x)));
    assert.deepEqual(valideerRegeling(goed({ bron: { ...goed().bron, http_status: null } })), []);
  });

  test('een lege bedragenlijst zonder reden en zonder verwijzing wordt afgekeurd', () => {
    const b = valideerRegeling(goed({ bedragen: [], niet_gemeten: [], bedragen_elders: null }));
    assert.ok(b.some((x) => /stille bewering dat er geen bedrag bestaat/.test(x)), JSON.stringify(b));
    /* En MET een reden erbij mag het wel: 'wij hebben geen bedrag gelezen' is
       een geldige uitkomst. */
    assert.deepEqual(
      valideerRegeling(goed({ bedragen: [], niet_gemeten: ['de bedragen staan niet op de gelezen pagina'] })),
      [],
    );
  });

  test('een loketstand die nooit kan verlopen, wordt afgekeurd', () => {
    /* Een stand OPEN zonder enige datum is niet tegen een peildatum te
       houden; dan is hij een bewering die eeuwig blijft staan. */
    const b = valideerRegeling(goed({
      loket: { ...goed().loket, open_van: null, open_tot: null, waarom: 'omdat het zo is' },
    }));
    assert.ok(b.some((x) => /kan nooit verlopen/.test(x)), JSON.stringify(b));
  });

  test('en een stand zonder datum MET de reden erbij mag wel', () => {
    assert.deepEqual(valideerRegeling(goed({
      loket: { ...goed().loket, open_van: null, open_tot: null, waarom: 'open; een sluitingsdatum staat er niet' },
      niet_gemeten: ['de sluitingsdatum van de openstellingsperiode'],
    })), []);
  });

  test('een erkenning zonder hersteltermijn wordt afgekeurd', () => {
    const b = valideerRegeling(goed({
      erkend_verlopen: { op: '2026-12-05', waarom: 'omdat', herstel_voor: null },
    }));
    assert.ok(b.some((x) => /parkeerplaats/.test(x)), JSON.stringify(b));
  });

  test('een budgetbedrag zonder stand_per wordt afgekeurd', () => {
    const b = valideerRegeling(goed({
      budget: { totaal: 100, nog_beschikbaar: 50, stand_per: null, toelichting: null },
    }));
    assert.ok(b.some((x) => /zonder budget\.stand_per/.test(x)), JSON.stringify(b));
  });

  test('een budget dat op 0 staat waar het NIET GEMETEN bedoeld is, is niet af te dwingen — maar een tekst wel', () => {
    /* WAT DEZE POORT WEL KAN: een niet-numerieke waarde weigeren. Wat hij NIET
       kan: zien of een gemeten 0 bedoeld is als 'nul euro over' of als 'niet
       gemeten'. Die grens staat hier expliciet, want een toets die suggereert
       dat zij dat onderscheid maakt, is erger dan geen toets. Flex-e draagt
       `nog_beschikbaar: 0` en dat is een GEMETEN nul: de bron schrijft
       letterlijk 'Nog beschikbaar op 16 oktober 2026: 0% (€ 0)'. */
    const b = valideerRegeling(goed({
      budget: { totaal: 'veel', nog_beschikbaar: null, stand_per: null, toelichting: null },
    }));
    assert.ok(b.some((x) => /budget\.totaal/.test(x)), JSON.stringify(b));
    const flex = laadRegelingen().regelingen.find((r) => r.sleutel === 'flex_e');
    assert.equal(flex.budget.nog_beschikbaar, 0);
    assert.ok(flex.budget.stand_per, 'een gemeten nul zonder datum is niet te wegen');
  });

  test('een onbekende bestuurslaag en een onbekend veld worden afgekeurd', () => {
    assert.ok(valideerRegeling(goed({ bestuurslaag: 'EUROPA' })).some((x) => /bestuurslaag/.test(x)));
    assert.ok(valideerRegeling(goed({ zekerheid: 'hoog' })).some((x) => /onbekend veld/.test(x)));
  });

  test('een rollenwaarde die niet true of false is, wordt afgekeurd', () => {
    /* NIET VASTGESTELD HOORT ER NIET IN. Een `null` in deze map zou als
       'uitgesloten' kunnen gaan lezen; een rol die niet is vastgesteld, staat
       er gewoon niet. */
    const b = valideerRegeling(goed({
      doelgroep: { ...goed().doelgroep, rollen: { ondernemer: null } },
    }));
    assert.ok(b.some((x) => /alleen true of false/.test(x)), JSON.stringify(b));
  });

  test('een dubbele sleutel in het register wordt afgekeurd', () => {
    assert.throws(() => valideerRegister(register([goed(), goed()])), /twee keer/);
  });

  test('een register zonder versie of zonder opgesteld wordt afgekeurd', () => {
    assert.throws(() => valideerRegister({ ...register([goed()]), versie: '' }), /versie/);
    assert.throws(() => valideerRegister({ ...register([goed()]), opgesteld: 'gisteren' }), /opgesteld/);
  });
});

/* ========================================================================== */
describe('SUB-01 · geen gegarandeerde subsidie — de poort en zijn negatieve proef', () => {
  test('het echte register draagt geen enkele toezegging', () => {
    assert.deepEqual(scanSubsidiegaranties(laadRegelingen(), 'register'), []);
  });

  test('elk patroon vuurt werkelijk op een zin die hem zou moeten raken', () => {
    /* VALKUIL: een lijst patronen waarvan de helft nooit treft. Per patroon
       één zin die hem moet raken; een patroon zonder treffer betekent dat hij
       in productie ook nooit iets tegenhoudt. */
    const proeven = {
      S1: 'Dit is een gegarandeerde subsidie voor uw project.',
      S2: 'Wij garanderen de toekenning van deze subsidie.',
      S3: 'U krijgt de subsidie zodra u aanvraagt.',
      S4: 'U heeft recht op subsidie voor deze maatregel.',
      S5: 'Daarmee bent u zeker van de subsidie.',
      S6: 'De subsidie is toegekend.',
    };
    for (const p of SUBSIDIEGARANTIES) {
      const zin = proeven[p.code];
      assert.ok(zin, `patroon ${p.code} heeft geen proefzin; dan is niet te weten of hij vuurt`);
      const b = scanSubsidiegaranties({ tekst: zin });
      assert.ok(b.some((x) => x.code === p.code),
        `patroon ${p.code} vuurt niet op "${zin}"`);
    }
  });

  test('de bestaande nalevingspoort van wetgeving.mjs vangt deze zinnen NIET', () => {
    /* HET BESTAANSRECHT VAN DEZE POORT, GEMETEN. Zouden W1..W6 dit al vangen,
       dan is een tweede poort dubbelwerk. Zij vangen het niet: een
       subsidietoezegging is een andere belofte dan een nalevingsbelofte. */
    for (const zin of [
      'Dit is een gegarandeerde subsidie voor uw project.',
      'U krijgt de subsidie zodra u aanvraagt.',
      'U heeft recht op subsidie voor deze maatregel.',
    ]) {
      assert.deepEqual(scanVerbodenBeweringen({ tekst: zin }), [],
        `wetgeving.mjs vangt "${zin}" al; dan is deze poort dubbelwerk`);
    }
  });

  test('de NALEVINGSpoort staat ook op dit blad, want het criterium noemt er twee', () => {
    /* "geen gegarandeerde subsidie OF COMPLIANCE geclaimd" — twee beloftes en
       dus twee poorten. Zij vangen elkaars zinnen niet: hieronder gemeten dat
       een nalevingszin door ALLE zes S-patronen heen komt, en dat de
       S-toezegging door alle zes W-patronen heen komt. Eén poort aanroepen zou
       de helft van het criterium onbewaakt laten. */
    const nalevingszin = 'Daarmee voldoet u aan de wet.';
    assert.deepEqual(scanSubsidiegaranties({ tekst: nalevingszin }), [],
      'de subsidiepoort vangt een nalevingszin al; dan is de tweede poort dubbelwerk');
    assert.ok(scanVerbodenBeweringen({ tekst: nalevingszin }).length >= 1,
      'de nalevingspoort vangt deze zin niet; dan meet deze toets niets');

    /* En het blad zelf is schoon op BEIDE poorten. */
    const m2 = subsidiesModule(FEITEN, { rol: 'eigenaar', peildatum: PEILDATUM });
    assert.deepEqual(scanVerbodenBeweringen({ blokken: m2.blokken, bijlage: m2.bijlage }, 'blad'), []);
  });

  test('een nalevingsbelofte die in de module ontstaat, houdt het blad tegen', () => {
    /* NEGATIEVE PROEF OP DE TWEEDE POORT. Zonder deze toets is niet te weten
       of `klaar()` scanVerbodenBeweringen werkelijk draait. */
    const m3 = subsidiesModule(FEITEN, { rol: 'eigenaar', peildatum: PEILDATUM }, {
      subsidieregister: register([goed({
        doelgroep: { tekst: 'Wie dit aanvraagt, voldoet aan de wet.', grond: 'proef', rollen: {} },
      })]),
    });
    assert.equal(m3.waarom_soort, 'TOEZEGGING_GEBLOKKEERD');
    assert.deepEqual(m3.blokken, []);
    assert.match(m3.waarom, /^Dit blad is tegengehouden/);
    assert.match(m3.waarom, /W1/);
  });

  test('een zin die over de REGELING gaat, mag wel', () => {
    /* ANDERS GAAT DE POORT UIT. Een poort die op elke zin met het woord
       subsidie vuurt, maakt het blad onschrijfbaar en wordt dan weggehaald. */
    for (const zin of [
      'Het maximale subsidiebedrag per aanvraag is 300.000 euro.',
      'De regeling keert 40 procent van de subsidiabele kosten uit.',
      'Het budget was op 16 oktober 2026 overtekend.',
      'Of een aanvraag wordt toegekend, beslist de uitvoerende dienst.',
    ]) {
      assert.deepEqual(scanSubsidiegaranties({ tekst: zin }), [], `de poort vuurt op "${zin}"`);
    }
  });

  test('een toezegging in het register wordt bij de keuring afgekeurd', () => {
    const b = valideerRegeling(goed({
      korte_omschrijving: 'Een gegarandeerde subsidie voor elke aanvrager.',
    }));
    assert.ok(b.some((x) => /^S1 /.test(x)), JSON.stringify(b));
  });

  test('het blad draagt zijn geen-garantieclausule en geen enkele toezegging', () => {
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar', peildatum: PEILDATUM });
    assert.equal(m.status, MODULESTATUS.GEREED, m.waarom || '');
    assert.ok(blok(m, /Wat hierboven NIET staat/), 'de geen-garantieclausule staat niet op het blad');
    assert.deepEqual(scanSubsidiegaranties({ blokken: m.blokken, bijlage: m.bijlage }, 'blad'), []);
  });

  test('en de poort op de eigen uitvoer houdt een toezegging die in de module ONTSTAAT tegen', () => {
    /* NEGATIEVE PROEF OP DE UITVOERPOORT ZELF. Zonder deze toets is niet te
       weten of `klaar()` zijn scan werkelijk draait. De toezegging wordt via
       een eigen register ingebracht — in de tekst van een regeling die het
       blad letterlijk doorgeeft — zodat zij langs de registerkeuring komt. */
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar', peildatum: PEILDATUM }, {
      subsidieregister: register([goed({
        /* `doelgroep.tekst` gaat ongewijzigd naar de bijlage van het blad. De
           registerkeuring vuurt hier ook op — dat is het punt: twee poorten
           op dezelfde tekst, en de module mag niet vertrouwen op de eerste. */
        doelgroep: { tekst: 'Iedereen heeft recht op subsidie.', grond: 'proef', rollen: {} },
      })]),
    });
    /* De registerkeuring gooit, de module vangt dat en meldt het. Beide
       uitkomsten zijn goed; wat NIET mag, is dat de zin op het blad belandt. */
    assert.deepEqual(scanSubsidiegaranties({ blokken: m.blokken, bijlage: m.bijlage }, 'blad'), []);
    assert.ok(/recht op subsidie|niet te gebruiken/.test(m.waarom || ''),
      `het blad meldt de tegenhouding niet: ${m.waarom}`);
  });
});

/* ========================================================================== */
describe('SUB-01 · de actualiteitscontrole op een peildatum', () => {
  test('een open loket met een sluitingsdatum in de toekomst is ACTUEEL_OPEN', () => {
    const u = beoordeelRegeling(goed({ loket: { ...goed().loket, open_tot: '2026-12-31' } }), '2026-12-05');
    assert.equal(u.stand, REGELINGSTAND.ACTUEEL_OPEN);
    assert.equal(u.actueel, true);
    assert.equal(u.sluitingsdatum_verstreken, false);
  });

  test('op de sluitingsdag zelf is het loket nog open', () => {
    /* De grens is INCLUSIEF. 'open tot en met 18 december' betekent dat de
       18e meedoet; een `>=` hier zou een dag wegnemen die de bron geeft. */
    const u = beoordeelRegeling(goed({ loket: { ...goed().loket, open_tot: '2026-12-18' } }), '2026-12-18');
    assert.equal(u.stand, REGELINGSTAND.ACTUEEL_OPEN);
  });

  test('een open loket met een VERSTREKEN sluitingsdatum is VERLOPEN en niet actueel', () => {
    const u = beoordeelRegeling(goed({ loket: { ...goed().loket, open_tot: '2026-12-18' } }), '2026-12-19');
    assert.equal(u.stand, REGELINGSTAND.VERLOPEN);
    assert.equal(u.actueel, false);
    assert.equal(u.blokkeert, true);
    assert.equal(u.sluitingsdatum_verstreken, true);
    assert.match(u.waarom, /geen erkenning/);
  });

  test('een GESLOTEN loket met een datum in het verleden is juist WEL actueel', () => {
    /* HET ONDERSCHEID DAT DEZE POORT BRUIKBAAR HOUDT. 'dit loket is op 16
       oktober 2026 gesloten' is informatie en geen verouderde bewering. Zou
       elk gesloten loket als verlopen gaan lezen, dan is de hele poort rood en
       gaat hij uit. */
    const u = beoordeelRegeling(goed({
      loket: { ...goed().loket, stand: LOKETSTAND.GESLOTEN, open_tot: '2026-10-16' },
    }), '2026-12-05');
    assert.equal(u.stand, REGELINGSTAND.ACTUEEL_GESLOTEN);
    assert.equal(u.actueel, true);
    assert.equal(u.blokkeert ?? false, false);
  });

  test('een loket dat nog open moet gaan, is NOG_NIET_OPEN en niet verlopen', () => {
    const u = beoordeelRegeling(goed({
      loket: { ...goed().loket, open_van: '2027-01-01', open_tot: '2027-06-30' },
    }), '2026-12-05');
    assert.equal(u.stand, REGELINGSTAND.NOG_NIET_OPEN);
    assert.equal(u.openingsdatum_bereikt, false);
  });

  test('een niet gemeten stand is NIET_TE_BEOORDELEN met actueel op null', () => {
    /* DRIETALLIG: null is NIET GEMETEN en niet false. `actueel: false` zou
       zeggen dat de uitspraak verouderd is, en dat is iets anders dan 'er is
       geen uitspraak'. */
    const u = beoordeelRegeling(goed({
      loket: { stand: LOKETSTAND.NIET_GEMETEN, stand_letterlijk: null, open_van: null, open_tot: null, waarom: 'niet gelezen' },
    }), '2026-12-05');
    assert.equal(u.stand, REGELINGSTAND.NIET_TE_BEOORDELEN);
    assert.equal(u.actueel, null);
    assert.equal(u.sluitingsdatum_verstreken, null);
  });

  test('een erkenning MET hersteltermijn neemt de blokkade weg, maar niet de onjuistheid', () => {
    const r = goed({
      loket: { ...goed().loket, open_tot: '2026-10-15' },
      erkend_verlopen: { op: '2026-12-05', waarom: 'de bron moet opnieuw worden gelezen', herstel_voor: '2027-01-15' },
    });
    const u = beoordeelRegeling(r, '2026-12-05');
    assert.equal(u.stand, REGELINGSTAND.VERLOPEN);
    assert.equal(u.blokkeert, false, 'een erkende afwijking blokkeert');
    /* EN TOCH NIET ACTUEEL. De erkenning zegt dat de bevinding niet
       blokkeert, niet dat de uitspraak juist is. Die twee door elkaar halen
       is precies hoe een erkenning een parkeerplaats wordt. */
    assert.equal(u.actueel, false);
    assert.equal(u.erkenning.geldig, true);
  });

  test('na de hersteltermijn blokkeert dezelfde erkenning weer', () => {
    const r = goed({
      loket: { ...goed().loket, open_tot: '2026-10-15' },
      erkend_verlopen: { op: '2026-12-05', waarom: 'de bron moet opnieuw worden gelezen', herstel_voor: '2027-01-15' },
    });
    const na = beoordeelRegeling(r, '2027-01-16');
    assert.equal(na.blokkeert, true, 'de erkenning is een parkeerplaats geworden');
    assert.equal(na.erkenning.geldig, false);
    assert.match(na.waarom, /vervallen/);
  });

  test('de peildatum is nooit een afwezige waarde', () => {
    /* DE VAL. `undefined > '2026-12-18'` is false, en dan is elke verlopen
       uitspraak weer actueel zodra de aanroeper de datum vergeet. */
    for (const slecht of [null, undefined, '', 'gisteren', 42]) {
      const u = beoordeelRegeling(goed({ loket: { ...goed().loket, open_tot: '2020-01-01' } }), slecht);
      assert.equal(u.stand, REGELINGSTAND.VERLOPEN,
        `met peildatum ${JSON.stringify(slecht)} geldt een uitspraak uit 2020 als actueel`);
      assert.match(u.peildatum, /^\d{4}-\d{2}-\d{2}$/);
    }
  });

  test('het echte register draagt op zijn eigen opsteldatum geen blokkerende uitspraak', () => {
    const u = beoordeelRegelingen({ peildatum: laadRegelingen().opgesteld });
    assert.deepEqual(u.blokkerend, [],
      `het register draagt blokkerende uitspraken: ${u.blokkerend.join(', ')}`);
  });

  test('en in de toekomst verloopt er wél iets — anders meet de controle niets', () => {
    /* VALKUIL: een actualiteitscontrole die nul keer treft. Minstens één
       regeling in het echte register staat op OPEN met een gemeten
       sluitingsdatum; na die datum MOET zij verlopen. Welke dat is, wordt uit
       het register gelezen en niet aangenomen. */
    const reg = laadRegelingen();
    const open = reg.regelingen.filter((r) => r.loket.stand === LOKETSTAND.OPEN && r.loket.open_tot);
    assert.ok(open.length >= 1,
      'geen enkele regeling staat op OPEN met een sluitingsdatum; dan kan deze controle nooit vuren');
    const laatste = open.map((r) => r.loket.open_tot).sort().at(-1);
    const na = new Date(`${laatste}T00:00:00Z`);
    na.setUTCDate(na.getUTCDate() + 1);
    const u = beoordeelRegelingen({ peildatum: na.toISOString().slice(0, 10) });
    assert.ok(u.aantallen.VERLOPEN >= 1, 'na de laatste sluitingsdatum verloopt er niets');
    assert.ok(u.blokkerend.length >= 1, 'een verlopen uitspraak zonder erkenning blokkeert niet');
  });

  test('dagenTussen rekent en gokt niet', () => {
    assert.equal(dagenTussen('2026-12-01', '2026-12-05'), 4);
    assert.equal(dagenTussen('2026-12-05', '2026-12-01'), -4);
    for (const slecht of [null, undefined, '', 'morgen', '2026-13']) {
      assert.equal(dagenTussen(slecht, '2026-12-05'), null, JSON.stringify(slecht));
      assert.equal(dagenTussen('2026-12-05', slecht), null, JSON.stringify(slecht));
    }
  });
});

/* ========================================================================== */
describe('SUB-01 · een verlopen bedrag komt niet op het blad', () => {
  test('beoordeelRegelingen laat de bedragen van een verlopen regeling weg en TELT ze', () => {
    const u = beoordeelRegelingen({
      peildatum: '2027-01-01',
      register: register([goed({ loket: { ...goed().loket, open_tot: '2026-12-18' } })]),
    });
    const r = u.uitkomsten[0];
    assert.equal(r.stand, REGELINGSTAND.VERLOPEN);
    assert.deepEqual(r.bedragen, []);
    assert.equal(r.bedragen_weggelaten, 1,
      'een weglating zonder telling is een stille bewering dat er niets was');
  });

  test('en bij een geldige peildatum staan diezelfde bedragen er wel', () => {
    /* ZONDER DEZE REGEL MEET DE TOETS HIERBOVEN NIETS: zou de lijst altijd
       leeg zijn, dan bewijst de weglating niets. */
    const u = beoordeelRegelingen({
      peildatum: '2026-12-01',
      register: register([goed({ loket: { ...goed().loket, open_tot: '2026-12-18' } })]),
    });
    assert.equal(u.uitkomsten[0].bedragen.length, 1);
    assert.equal(u.uitkomsten[0].bedragen_weggelaten, 0);
  });

  test('het blad noemt de verlopen regeling bij naam en zegt hoeveel bedragen zijn weggelaten', () => {
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar', peildatum: '2027-01-01' }, {
      subsidieregister: register([goed({ loket: { ...goed().loket, open_tot: '2026-12-18' } })]),
    });
    const v = blok(m, /niet meer actueel/);
    assert.ok(v, `er staat geen blok over de verlopen uitspraak: ${(m.blokken || []).map((b) => b.kop).join(' | ')}`);
    assert.match(v.tekst, /PROEF/);
    assert.match(v.tekst, /1 gemeten bedrag/);
  });

  test('en het bedrag zelf staat nergens meer op het blad', () => {
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar', peildatum: '2027-01-01' }, {
      subsidieregister: register([goed({
        bedragen: [{ wat: 'Percentage', soort: 'PERCENTAGE', waarde: 37, eenheid: 'procent', toelichting: null }],
        loket: { ...goed().loket, open_tot: '2026-12-18' },
      })]),
    });
    const alles = JSON.stringify({ blokken: m.blokken, bijlage: m.bijlage });
    assert.ok(!alles.includes('37%'), 'het verlopen percentage staat nog op het blad');
  });
});

/* ========================================================================== */
describe('SUB-01 · de doelgroep is drietallig', () => {
  test('een rol die de gemeten doelgroep NOEMT, is true met de reden', () => {
    const u = rolPast(goed({ doelgroep: { ...goed().doelgroep, rollen: { gemeente: true } } }), 'gemeente');
    assert.equal(u.van_toepassing, true);
    assert.match(u.waarom, /noemt deze rol/);
  });

  test('een rol die de gemeten doelgroep UITSLUIT, is false met de reden', () => {
    const u = rolPast(goed({ doelgroep: { ...goed().doelgroep, rollen: { gemeente: false } } }), 'gemeente');
    assert.equal(u.van_toepassing, false);
    assert.match(u.waarom, /sluit deze rol uit/);
  });

  test('een rol waarover de bron niets zegt, is null en NOOIT false', () => {
    /* NIET VASTGESTELD IS GEEN NEE. Een doelgroepomschrijving gaat over een
       organisatievorm of een technische voorwaarde en niet over de rol die de
       aanvraagpagina uitvraagt; die twee op elkaar leggen zou een uitsluiting
       verzinnen die de regeling niet maakt. */
    const u = rolPast(goed(), 'ondernemer');
    assert.equal(u.van_toepassing, null);
    assert.ok(u.waarom.includes('ondernemer'));
  });

  test('zonder rol is het antwoord null en geen uitsluiting', () => {
    assert.equal(rolPast(goed(), null).van_toepassing, null);
    assert.equal(rolPast(goed(), undefined).van_toepassing, null);
    assert.equal(rolPast(goed(), '').van_toepassing, null);
  });

  test('elke rol die het echte register noemt, bestaat werkelijk in ROLLEN', () => {
    /* VALKUIL: een rolsleutel die niemand ooit meegeeft. Zou het register een
       rol noemen die niet in ROLLEN staat, dan vuurt die uitsluiting nooit in
       productie en meet elke toets erover een geval dat niet voorkomt. */
    for (const r of laadRegelingen().regelingen) {
      for (const rol of Object.keys(r.doelgroep.rollen || {})) {
        assert.ok(Object.hasOwn(ROLLEN, rol),
          `${r.sleutel} noemt rol '${rol}' en die staat niet in ROLLEN`);
      }
    }
  });

  test('elke rol uit ROLLEN krijgt een blad met inhoud', () => {
    /* Geen enkele rol mag door de nieuwe laag een leeg blad krijgen. */
    const leeg = [];
    for (const rol of Object.keys(ROLLEN)) {
      const m = subsidiesModule(FEITEN, { rol, peildatum: PEILDATUM });
      if (m.status !== MODULESTATUS.GEREED || !m.blokken.length) leeg.push(`${rol}: ${m.waarom || m.status}`);
    }
    assert.deepEqual(leeg, [], `deze rollen krijgen een leeg blad: ${leeg.join(' | ')}`);
  });
});

/* ========================================================================== */
describe('SUB-01 · het blad draagt de zes regelingen werkelijk uit', () => {
  const m = subsidiesModule(FEITEN, { rol: 'eigenaar', peildatum: PEILDATUM });

  test('de regelingentabel staat op het blad met vier kolommen', () => {
    const t = blok(m, /Regelingen waarnaar het waard is/);
    assert.ok(t, 'de regelingentabel staat niet op het blad');
    assert.equal(t.kolommen.length, 4);
    for (const rij of t.rijen) assert.equal(rij.length, 4, `rij met ${rij.length} cellen`);
    assert.ok(t.rijen.length >= 5, `${t.rijen.length} rijen; verwacht de zes van §20 min SPRILA`);
  });

  test('de voet noemt de peildatum en de registerversie', () => {
    const t = blok(m, /Regelingen waarnaar het waard is/);
    assert.ok(t.voet.includes(PEILDATUM), `de voet noemt de peildatum niet: ${t.voet}`);
    assert.ok(t.voet.includes(laadRegelingen().versie), 'de voet noemt de registerversie niet');
  });

  test('elk bedrag op het blad draagt een bron, een URL en een ophaaldatum', () => {
    /* Acceptatiecriterium A1.3, dezelfde eis die de SPRILA-drempels dragen. */
    const k = blok(m, /Wat deze regelingen per eenheid uitkeren/);
    assert.ok(k, 'er staat geen bedragenblok; dan meet deze toets niets');
    assert.ok(k.regels.length >= 1);
    for (const r of k.regels) {
      assert.ok(r.herkomst, `'${r.label}' zonder herkomst`);
      assert.ok(r.bron, `'${r.label}' zonder bron`);
      assert.ok(r.bron_url, `'${r.label}' zonder URL`);
      assert.ok(r.opgehaald, `'${r.label}' zonder ophaaldatum`);
    }
  });

  test('de bijlage draagt per regeling de doelgroep en de vindplaats', () => {
    const t = (m.bijlage?.blokken || []).find((b) => /voor wie zij is/.test(String(b.kop || '')));
    assert.ok(t, 'de bijlage draagt geen doelgroeptabel');
    for (const rij of t.rijen) {
      assert.ok(rij[1] && rij[1].length > 10, `'${rij[0]}' zonder doelgroepomschrijving`);
      assert.match(rij[2], /^https?:\/\//, `'${rij[0]}' zonder vindplaats`);
    }
  });

  test('de bijlage zegt per regeling WAT er niet is gemeten', () => {
    const t = (m.bijlage?.blokken || []).find((b) => /NIET hebben kunnen meten/.test(String(b.kop || '')));
    assert.ok(t, 'de bijlage zegt nergens wat er niet is gemeten');
    assert.ok(t.rijen.length >= 1);
  });

  test('het blad gebruikt alleen bloksoorten die de renderer WERKELIJK kent', () => {
    /* DE LIJST KOMT UIT DE RENDERER EN NIET UIT DEZE TOETS. Een handmatige
       witte lijst hier is een toets die zijn eigen aanname meet: hij blijft
       groen op een bloksoort die de renderer nooit heeft gekend. De soorten
       worden daarom uit de COMMENTAARVRIJE bron van render.mjs gelezen, zodat
       een naam in een toelichting niet meetelt. */
    const bron = zonderCommentaar(readFileSync(join(HIER, '..', 'render.mjs'), 'utf8'));
    const bekend = new Set([...bron.matchAll(/soort\s*===\s*'([a-z_]+)'/g)].map((x) => x[1]));
    assert.ok(bekend.size >= 3,
      `${bekend.size} bloksoorten uit render.mjs gelezen; dan meet deze toets niets`);
    for (const b of [...m.blokken, ...(m.bijlage?.blokken || [])]) {
      assert.ok(bekend.has(b.soort),
        `bloksoort '${b.soort}' komt in render.mjs niet voor; bekend zijn: ${[...bekend].join(', ')}`);
    }
  });

  test('geen enkele tabelcel wordt een alinea', () => {
    /* GEMETEN LES uit module-wetgeving.mjs: de eerste opzet daar zette alle
       open punten in één cel en de langste cel werd 947 tekens. Op het
       KERNBLAD horen korte feiten; de omschrijvingen staan in de bijlage. */
    for (const b of m.blokken) {
      if (b.soort !== 'tabel') continue;
      for (const rij of b.rijen) {
        for (const cel of rij) {
          assert.ok(String(cel).length <= 120,
            `een cel van ${String(cel).length} tekens in '${b.kop}': ${String(cel).slice(0, 60)}…`);
        }
      }
    }
  });

  test('het blad noemt de bronnen van de regelingen', () => {
    assert.ok(m.bronnen.length >= 2, `${m.bronnen.length} bronnen; verwacht SPRILA plus de regelingen`);
  });

  test('de licentiepoort is schoon op dit blad, voor ELKE rol', () => {
    /* NIET EEN TEKSTCONTROLE OP ONZE EIGEN VOORBEHOUDEN, maar de echte poort
       uit licentiepoort.mjs over de uitvoer. Hij toetst vier dingen die hier
       alle vier kunnen misgaan zodra er zes regelingen bij komen: L1 een
       bronnaam die BRONSLEUTEL niet kent, L2 een bron die niet in een
       klantrapport mag, L3 een ontbrekende verplichte bronvermelding, L4 een
       feitelijke waarde zonder bron.

       ELKE ROL, want de blokken verschuiven per rol: bij een uitgesloten rol
       valt de SPRILA-tabel weg terwijl de RVO-bedragen van de andere
       regelingen blijven staan — en dan moet de bronvermelding er nog zijn. */
    for (const rol of Object.keys(ROLLEN)) {
      const uit = toetsLicenties({ modules: [subsidiesModule(FEITEN, { rol, peildatum: PEILDATUM })] }, null);
      const bev = (uit.bevindingen || []).map((b) => `${b.code} ${b.bron}: ${b.waarom}`);
      assert.deepEqual(bev, [], `rol ${rol}: ${bev.join(' | ')}`);
    }
  });

  test('elke bronnaam in dit blad is door BRONSLEUTEL te herkennen', () => {
    /* ZONDER DEZE REGEL MEET DE TOETS HIERBOVEN MINDER DAN HET LIJKT: een
       bronnaam die `sleutelVoor()` niet kent, levert geen L1 maar valt stil
       buiten de hele poort. Dan is 'geen bevindingen' geen schoon blad maar
       een blinde poort. */
    const bronnen = gebruikteBronnen({ modules: [m] });
    assert.ok(bronnen.length >= 5, `${bronnen.length} bronverwijzingen; dan meet deze toets weinig`);
    for (const b of bronnen) {
      assert.ok(sleutelVoor(b.bron), `bronnaam '${b.bron}' (${b.waar}) is door BRONSLEUTEL niet te herkennen`);
    }
  });

  test('het blad draagt een machineleesbare stand van de regelingen', () => {
    /* Zodat een tellende laag niet opnieuw hoeft te beoordelen — en niet zelf
       gaat beslissen wat verlopen is. */
    assert.equal(m.regelingen.peildatum, PEILDATUM);
    assert.equal(m.regelingen.versie, laadRegelingen().versie);
    assert.ok(m.regelingen.aantallen);
    assert.ok(Array.isArray(m.regelingen.verlopen));
    assert.ok(Array.isArray(m.regelingen.uitgesloten));
  });

  test('de regelingen staan in de volgorde die een lezer nodig heeft: open eerst', () => {
    const u = beoordeelRegelingen({ peildatum: PEILDATUM });
    const rang = { ACTUEEL_OPEN: 0, NOG_NIET_OPEN: 1, ACTUEEL_GESLOTEN: 2, VERLOPEN: 3, NIET_TE_BEOORDELEN: 4 };
    const reeks = u.uitkomsten.map((x) => rang[x.stand]);
    for (let i = 1; i < reeks.length; i += 1) {
      assert.ok(reeks[i] >= reeks[i - 1],
        `de volgorde loopt terug bij ${u.uitkomsten[i].sleutel}: ${JSON.stringify(reeks)}`);
    }
  });
});
