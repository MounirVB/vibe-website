/* ============================================================================
   TOETS — DE TRANSPORTVORMEN ZIJN GEKOPPELD AAN DE GEMETEN GEBIEDSSTAND
   ----------------------------------------------------------------------------
   GEMETEN GAT (G-d3bade66, §17). `geldtHier()` selecteerde op gemeentecode en
   geografische beschikbaarheid, NIET op de gemeten stand per netvlak en
   richting. Gevolg: vijftien van de negenendertig vormen — de grootste van de
   negen geosoorten — konden nooit iets anders worden dan "wij kunnen het niet
   bepalen", en een rapportage kon congestiemanagement aanbieden zonder dat de
   gemeten beperking in die richting de SELECTIE of de urgentie raakte.

   DE VORIGE RONDE DEED DE HALVE STAP, en zei dat zelf. `congestiegebiedBlok()`
   in `module-infrastructuur.mjs` zet de gemeten stand NAAST die vijftien
   vormen en herclassificeert met opzet niets; de kop daar schrijft:
   *"DE DATALAAG ZELF IS NIET AANGERAAKT … de zin daar corrigeren is een aparte
   stap."* Dit is die stap.

   WAT DEZE TOETS VASTLEGT, en waarom elk punt:

   1. DE GEBIEDSSTAND VERANDERT DE UITSPRAAK. Dezelfde vorm, dezelfde gemeente,
      drie gebiedsstanden, drie uitkomsten. Dat is de koppeling en niet de
      omgeving: elke stand wordt hier gemaakt, niet van schijf gelezen.

   2. ZONDER GEMETEN STAND BLIJFT HET NIET_TE_BEPALEN. Geen stand is geen
      ruimte — en geen beperking. Een afwezige waarde die als 'geen congestie'
      leest, zou vijftien vormen stil UITGESLOTEN maken.

   3. MEERDUIDIG IS GEEN STAND. §16 verbiedt één gemeentelijke congestiestatus
      wanneer delen van de gemeente verschillende statussen hebben. Een
      meerduidige gemeente hoort dus NIET_TE_BEPALEN te geven, met die reden.

   4. DE TWEE RICHTINGEN BLIJVEN APART (§13). Afname en teruglevering zijn twee
      verschillende gesprekken met de netbeheerder; "congestie: ja" verliest
      welk gesprek het is. De uitspraak noemt de richting.

   5. EEN GEBIEDSSTAND IS GEEN AANSLUITINGSUITSPRAAK (§11). De reden zegt dat
      het GEBIED in die richting knelt en nooit dat deze aansluiting iets niet
      kan.

   DE KLEUREN KOMEN UIT `KLEUR` IN capaciteit/model.mjs. Een verzonnen kleur
   zou een fictie meten — dat is de derde van de dertien valkuilen van deze
   boom.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  GEOSOORT, GELDIGHEID, geldtHier, laadRegister, transportvormenVoorGemeente,
} from '../netbeheerder-intelligence.mjs';
import { KLEUR } from '../capaciteit/model.mjs';

/* Arnhem: een gemeente die in het register een netbeheerder heeft. */
const GEMEENTECODE = '0202';

/* ============================================================================
   DE GEBIEDSSTANDEN — IN DE VORM DIE `machineleesbareStand()` OPLEVERT
   ----------------------------------------------------------------------------
   Niet een eigen vorm: deze toets leest wat de capaciteitslaag werkelijk
   teruggeeft. `vorm`, `afname`, `teruglevering`, `beperkt_afname` en
   `beperkt_teruglevering` zijn de velden uit `capaciteit/index.mjs`.
   ========================================================================== */
const VRIJ = Object.freeze({
  vorm: 'PER_RICHTING',
  afname: { RNB: KLEUR.TRANSPARANT },
  teruglevering: { RNB: KLEUR.TRANSPARANT },
  beperkt_afname: false,
  beperkt_teruglevering: false,
  gebied: 'Arnhem-Noord',
  vernieuwd_op: '2026-08-01',
});

const KNELT_AFNAME = Object.freeze({
  ...VRIJ, afname: { RNB: KLEUR.ROOD }, beperkt_afname: true,
});

const KNELT_TERUG = Object.freeze({
  ...VRIJ, teruglevering: { RNB: KLEUR.ROOD }, beperkt_teruglevering: true,
});

const NIET_GEMETEN = Object.freeze({
  vorm: 'PER_RICHTING',
  afname: { RNB: KLEUR.GRIJS },
  teruglevering: { RNB: KLEUR.GRIJS },
  /* `null` EN NIET `false`. GRIJS betekent dat de bron er niets over zegt, en
     een waarheidsware string viel in een eerdere ronde door naar 'ruimte'. */
  beperkt_afname: null,
  beperkt_teruglevering: null,
  gebied: null,
  vernieuwd_op: null,
});

const MEERDUIDIG = Object.freeze({
  vorm: 'MEERDUIDIG', gebieden: 3, afname: null, teruglevering: null,
});

/** Een vorm uit het ECHTE register die alleen binnen een congestiegebied geldt. */
function congestievorm() {
  const reg = laadRegister();
  const v = (reg.transportvormen || []).find(
    (x) => x.geografische_beschikbaarheid?.soort === GEOSOORT.ALLEEN_CONGESTIEGEBIED
      && x.status !== 'NIET_BESCHIKBAAR' && x.status !== 'BEEINDIGD' && x.status !== 'ONBEKEND',
  );
  assert.ok(v, 'geen enkele bruikbare ALLEEN_CONGESTIEGEBIED-vorm in het register; dan meet deze bundel niets');
  return v;
}

describe('de aanname onder deze bundel: de vijftien vormen bestaan', () => {
  test('het register draagt vormen met geosoort ALLEEN_CONGESTIEGEBIED', () => {
    const reg = laadRegister();
    const n = (reg.transportvormen || []).filter(
      (v) => v.geografische_beschikbaarheid?.soort === GEOSOORT.ALLEEN_CONGESTIEGEBIED,
    ).length;
    assert.ok(n >= 1, `${n} vormen met ALLEEN_CONGESTIEGEBIED; dan meet deze bundel niets`);
  });
});

describe('dezelfde vorm, drie gebiedsstanden, drie uitspraken', () => {
  test('ZONDER gemeten stand blijft de uitspraak NIET_TE_BEPALEN', () => {
    const u = geldtHier(congestievorm(), { gemeentecode: GEMEENTECODE });
    assert.equal(u.geldigheid, GELDIGHEID.NIET_TE_BEPALEN,
      'geen gemeten gebiedsstand is geen ruimte EN geen beperking');
    assert.match(u.waarom, /congestiegebied/i);
  });

  test('MET een stand die in geen richting knelt is de vorm UITGESLOTEN', () => {
    const u = geldtHier(congestievorm(), { gemeentecode: GEMEENTECODE, congestie: VRIJ });
    assert.equal(u.geldigheid, GELDIGHEID.UITGESLOTEN,
      'een vorm die alleen binnen een congestiegebied geldt, geldt niet in een gebied waar '
      + 'gemeten geen van beide richtingen knelt');
    assert.match(u.waarom, /gemeten/i, 'de uitsluiting hoort te zeggen dat zij op een METING rust');
  });

  test('MET een stand die op AFNAME knelt is de vorm AANTOONBAAR, en de richting staat erbij', () => {
    const u = geldtHier(congestievorm(), { gemeentecode: GEMEENTECODE, congestie: KNELT_AFNAME });
    assert.equal(u.geldigheid, GELDIGHEID.AANTOONBAAR);
    assert.match(u.waarom, /afname/i, '§13: welke richting knelt, is het hele gesprek');
    assert.equal(/teruglevering knelt/i.test(u.waarom), false,
      'de teruglevering knelt in deze stand niet en hoort niet als beperking te worden genoemd');
  });

  test('MET een stand die op TERUGLEVERING knelt noemt de uitspraak die richting', () => {
    const u = geldtHier(congestievorm(), { gemeentecode: GEMEENTECODE, congestie: KNELT_TERUG });
    assert.equal(u.geldigheid, GELDIGHEID.AANTOONBAAR);
    assert.match(u.waarom, /teruglevering/i);
  });

  test('een GEBIEDSSTAND is geen uitspraak over deze aansluiting (§11)', () => {
    const u = geldtHier(congestievorm(), { gemeentecode: GEMEENTECODE, congestie: KNELT_AFNAME });
    assert.match(u.waarom, /gebied/i,
      'de reden hoort over het GEBIED te gaan; een uitspraak over de aansluiting zou §11 breken');
    assert.equal(/uw aansluiting kan|deze aansluiting kan/i.test(u.waarom), false);
  });
});

describe('niet gemeten en meerduidig zijn eigen uitkomsten', () => {
  test('GRIJS in beide richtingen is NIET_TE_BEPALEN en niet UITGESLOTEN', () => {
    /* DE VAL. `beperkt_afname === null` is falsy; zou de code `!beperkt`
       lezen, dan wordt een ongemeten gebied stil een gebied zonder congestie
       en vallen vijftien vormen weg met een reden die niet klopt. */
    const u = geldtHier(congestievorm(), { gemeentecode: GEMEENTECODE, congestie: NIET_GEMETEN });
    assert.equal(u.geldigheid, GELDIGHEID.NIET_TE_BEPALEN,
      'een gebied waarover de bron niets zegt, is niet een gebied zonder congestie');
    assert.match(u.waarom, /niet gemeten|geen van beide richtingen gemeten|zegt over dit gebied niets/i);
  });

  test('een MEERDUIDIGE gemeente is NIET_TE_BEPALEN, met de §16-reden', () => {
    const u = geldtHier(congestievorm(), { gemeentecode: GEMEENTECODE, congestie: MEERDUIDIG });
    assert.equal(u.geldigheid, GELDIGHEID.NIET_TE_BEPALEN);
    assert.match(u.waarom, /meer dan één|meerdere/i,
      '§16 verbiedt één gemeentelijke congestiestatus wanneer delen van de gemeente verschillen');
  });
});

describe('de selectie van de lijsten verandert mee', () => {
  test('met een knellende stand komen congestievormen in `lokaal` en niet in `mogelijk`', () => {
    const zonder = transportvormenVoorGemeente(GEMEENTECODE);
    const met = transportvormenVoorGemeente(GEMEENTECODE, { congestie: KNELT_AFNAME });

    const cg = (lijst) => (lijst || []).filter(
      (v) => v.geografische_beschikbaarheid?.soort === GEOSOORT.ALLEEN_CONGESTIEGEBIED,
    ).length;

    assert.equal(cg(zonder.lokaal), 0,
      'zonder gebiedsstand hoort geen enkele congestievorm AANTOONBAAR te zijn');
    assert.ok(cg(zonder.mogelijk) >= 1, 'zonder gebiedsstand staan zij in `mogelijk`');
    assert.ok(cg(met.lokaal) >= 1,
      'met een gemeten knellende gebiedsstand hoort een congestievorm in `lokaal` te komen; '
      + 'anders raakt de meting de selectie niet en is er niets gekoppeld');
  });

  test('met een vrije stand komen zij in `uitgesloten`', () => {
    const uit = transportvormenVoorGemeente(GEMEENTECODE, { congestie: VRIJ });
    const n = (uit.uitgesloten || []).filter(
      (v) => v.geografische_beschikbaarheid?.soort === GEOSOORT.ALLEEN_CONGESTIEGEBIED,
    ).length;
    assert.ok(n >= 1,
      'in een gebied waar gemeten niets knelt, horen de congestievormen UITGESLOTEN te zijn — '
      + 'ze aanbieden is het aanbieden van iets dat hier niet bestaat');
  });
});

/* ============================================================================
   DE WEERLEGDE REDEN IS UIT DE DATALAAG VERDWENEN
   ----------------------------------------------------------------------------
   DEZE TOETS GAAT OM, en dat is met opzet. In
   `infrastructuur-congestienaad.test.mjs` stond een ANKER dat eiste dat de
   datalaag de zin NOG droeg, met de regel erbij: *"de zin is uit de datalaag
   verdwenen; dan hoort dit filter mee te verdwijnen."* Die zin — dat de
   capaciteitskaart voor een commercieel rapport niet zou zijn vrijgegeven — is
   weerlegd door `capaciteit/bron.mjs` (KLANTRAPPORT = TOEGESTAAN) en door
   `bronnen.mjs`. Een toets die het defect vastpint, moet OMGAAN zodra de
   reparatie er is; dat is de twaalfde van de dertien valkuilen.
   ========================================================================== */
describe('de weerlegde reden staat niet meer in de datalaag', () => {
  const VERBODEN = /capaciteitskaart is voor een commercieel rapport niet/i;

  test('geen enkele uitspraak van de datalaag draagt hem nog', () => {
    for (const congestie of [undefined, VRIJ, KNELT_AFNAME, NIET_GEMETEN, MEERDUIDIG]) {
      const uit = transportvormenVoorGemeente(GEMEENTECODE, congestie ? { congestie } : {});
      const alle = [...(uit.lokaal || []), ...(uit.mogelijk || []), ...(uit.uitgesloten || []), ...(uit.landelijk || [])];
      for (const v of alle) {
        assert.equal(VERBODEN.test(String(v.geldt_hier_waarom || '')), false,
          `${v.sleutel} draagt de weerlegde reden nog: ${v.geldt_hier_waarom}`);
      }
    }
  });

  test('het WARE deel blijft staan: deze vormen vragen een congestiegebied', () => {
    const uit = transportvormenVoorGemeente(GEMEENTECODE);
    const alle = [...(uit.lokaal || []), ...(uit.mogelijk || []), ...(uit.uitgesloten || [])];
    const cg = alle.filter((v) => v.geografische_beschikbaarheid?.soort === GEOSOORT.ALLEEN_CONGESTIEGEBIED);
    assert.ok(cg.length >= 1);
    assert.ok(cg.every((v) => /congestiegebied/i.test(String(v.geldt_hier_waarom || ''))),
      'dat deze vormen een congestiegebied vragen, is waar en hoort er te staan');
  });
});
