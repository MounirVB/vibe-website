/* ============================================================================
   DE GEBIEDSROUTE — EEN WIJK- OF BUURTRAPPORTAGE WAS ONBEREIKBAAR
   ----------------------------------------------------------------------------
   WAT ER STUK WAS. `verzamelFeiten()` zette de gebiedsroute HARD op
   gemeente — tweemaal: `naarStatcode(gem.gemeentecode, { soort: 'gemeente' })`
   en `cbsGebied({ rubriek: 'gemeente', … })`. Een gebiedsrapportage kon
   daarmee uitsluitend over een hele gemeente gaan.

   EN DE LAGEN ERONDER WAREN ER AL. Gemeten in deze repository:

     gebieden/stelsels.mjs            kent `wijk` (WK, 6 cijfers) en `buurt`
                                      (BU, 8 cijfers) als gebiedssoort, met
                                      `gemeenteUitStatcode()` erbij om de
                                      gemeente uit zo'n code te halen
     adapters/cbs-gebiedsindelingen   `RUBRIEKEN` draagt `wijk:
                                      'wijk_gegeneraliseerd'` en `buurt:
                                      'buurt_gegeneraliseerd'`

   Het was dus geen ontbrekende bron en geen ontbrekende geometrie, maar één
   hard ingevulde parameter. §33 vraagt een voorbeeldrapportage op dit niveau;
   dat was geen ontbrekend voorbeeld maar een ontbrekende route.

   WAT HIER GETOETST WORDT IS DE KEUZE EN NIET DE OPVRAGING. `gebiedsonderwerp()`
   is met opzet een pure functie: zij raakt geen netwerk, en de weigeringen die
   zij moet geven — een soort zonder code, een code die niet bij de soort past,
   een soort die deze rapportage niet kan nemen — zijn daarmee zonder één
   extern verzoek te meten. Dat de opvraging zelf werkt, is al getoetst in
   `test/adapters-gebied.test.mjs`.

   WOONPLAATS STOND HIER NIET, EN STAAT ER NU WEL. De oude tekst zei:
   "`gebieden/stelsels.mjs` kent geen woonplaats als gebiedssoort — `engine.mjs`
   gebruikt het woord alleen als BAG-adresveld." Beide helften zijn op
   5 december 2026 achterhaald: `SOORTEN` draagt woonplaats met het stelsel
   BAG_WOONPLAATS, en de grens komt van `bag:woonplaats`. De weigeringen van die
   route staan in test/woonplaats-grens.test.mjs, bij de bron die hem levert.

   WAT DAT AAN DIT BESTAND VERANDERDE. De eerste toets hieronder eiste van ELKE
   gebiedssoort een rubriek bij CBS Gebiedsindelingen, en legde de drie soorten
   als lijst vast. Dat is precies de vorm die een reparatie tegenhoudt: de
   woonplaats heeft daar géén rubriek, want die dienst heeft geen
   woonplaatslaag. De eis is daarom niet "iedere soort bij het CBS" maar "iedere
   soort een grensbron, en bij CBS ook een rubriek".
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  gebiedsonderwerp, GEBIEDSSOORTEN, GRENSBRON, GRENSBRON_PER_SOORT, stelSamen,
} from '../engine.mjs';
import { RUBRIEKEN } from '../adapters/cbs-gebiedsindelingen.mjs';
import { SOORTEN } from '../gebieden/stelsels.mjs';
import { AANVRAAGVELDEN } from '../contracten.mjs';

describe('de soorten die een gebiedsrapportage kan nemen', () => {
  test('elke soort bestaat in de stelsellaag en wijst naar een grensbron', () => {
    /* GEEN VASTGEPINDE LIJST MEER. Hier stond
       `deepEqual([...GEBIEDSSOORTEN], ['gemeente','wijk','buurt'])`, en die
       regel hield de vijftiende §33-post tegen: elke nieuwe soort maakte deze
       toets rood zonder dat er iets kapot was. Wat WEL moet gelden is dat geen
       soort zonder grensbron in de lijst kan staan — want dan neemt
       `verzamelFeiten()` er stil een aan. */
    assert.ok(GEBIEDSSOORTEN.length >= 3);
    for (const s of GEBIEDSSOORTEN) {
      assert.ok(SOORTEN[s], `'${s}' is geen gebiedssoort in gebieden/stelsels.mjs`);
      const g = GRENSBRON_PER_SOORT[s];
      assert.ok(g, `'${s}' staat in GEBIEDSSOORTEN zonder grensbron`);
      assert.ok(Object.values(GRENSBRON).includes(g.bron), `'${s}' wijst naar een onbekende bron`);
    }
  });

  test('een soort op CBS heeft daar een rubriek, en een soort erbuiten juist niet', () => {
    /* DE RUBRIEK IS DE SLEUTEL BIJ ÉÉN DIENST en niet een eigenschap van een
       gebied. Een rubriek bij een soort die CBS niet kent, zou `cbsGebied()`
       een collectienaam geven die daar niet bestaat: dan is de grens LEEG in
       plaats van anders, en een leeg ruimtelijk filter telt nul panden zonder
       één foutmelding. */
    for (const s of GEBIEDSSOORTEN) {
      const g = GRENSBRON_PER_SOORT[s];
      if (g.bron === GRENSBRON.CBS_GEBIEDSINDELINGEN) {
        assert.ok(g.rubriek, `'${s}' komt van CBS en draagt geen rubriek`);
        assert.ok(RUBRIEKEN[s], `'${s}' is geen rubriek bij CBS Gebiedsindelingen`);
      } else {
        assert.equal(g.rubriek, null, `'${s}' komt niet van CBS en draagt daar toch een rubriek`);
        assert.equal(RUBRIEKEN[s], undefined,
          `'${s}' komt niet van CBS en staat toch in RUBRIEKEN; dan is de bronkeuze dubbel`);
      }
    }
  });

  test('de twee aanvraagvelden staan in het contract', () => {
    assert.ok(AANVRAAGVELDEN.includes('gebiedsoort'));
    assert.ok(AANVRAAGVELDEN.includes('gebiedscode'));
  });
});

describe('zonder gebiedsoort blijft de route precies wat zij was', () => {
  test('een gemeentecode uit de aanvraag geeft de gemeenteroute', () => {
    const r = gebiedsonderwerp({}, { gemeentecode: '0202', naam: 'Arnhem' });
    assert.equal(r.ok, true, r.waarom);
    assert.equal(r.soort, 'gemeente');
    assert.equal(r.rubriek, 'gemeente');
    assert.equal(r.statcode, 'GM0202');
    assert.equal(r.gemeentecode, '0202');
    assert.equal(r.naam, 'Arnhem');
  });

  test('een leeg of ontbrekend gebiedsoortveld is geen keuze', () => {
    for (const a of [{}, { gebiedsoort: null }, { gebiedsoort: '' }, { gebiedsoort: undefined }]) {
      const r = gebiedsonderwerp(a, { gemeentecode: '0202', naam: 'Arnhem' });
      assert.equal(r.soort, 'gemeente', JSON.stringify(a));
      assert.equal(r.ok, true, JSON.stringify(a));
    }
  });

  test('zonder gemeente in het register is er geen onderwerp, en geen stille terugval', () => {
    const r = gebiedsonderwerp({}, null);
    assert.equal(r.ok, false);
    assert.match(r.waarom, /gemeente/);
  });
});

describe('met een wijk- of buurtcode gaat de rapportage over dat gebied', () => {
  test('een wijkcode levert de wijkroute, met de gemeente eruit afgeleid', () => {
    /* WK020216 'Malburgen-West' in GM0202 Arnhem — de gemeten code uit
       gebieden/stelsels.mjs. De gemeente komt uit `gemeenteUitStatcode()` en
       niet uit een `slice()` hier: dat laatste is precies de stille fout die
       die laag moet voorkomen. */
    const r = gebiedsonderwerp({ gebiedsoort: 'wijk', gebiedscode: 'WK020216' }, null);
    assert.equal(r.ok, true, r.waarom);
    assert.equal(r.soort, 'wijk');
    assert.equal(r.rubriek, 'wijk');
    assert.equal(r.statcode, 'WK020216');
    assert.equal(r.gemeentecode, '0202');
  });

  test('een buurtcode levert de buurtroute', () => {
    const r = gebiedsonderwerp({ gebiedsoort: 'buurt', gebiedscode: 'BU02021682' }, null);
    assert.equal(r.ok, true, r.waarom);
    assert.equal(r.soort, 'buurt');
    assert.equal(r.rubriek, 'buurt');
    assert.equal(r.statcode, 'BU02021682');
    assert.equal(r.gemeentecode, '0202');
  });

  test('de soort mag met hoofdletters en witruimte worden opgegeven', () => {
    const r = gebiedsonderwerp({ gebiedsoort: ' Wijk ', gebiedscode: ' wk020216 ' }, null);
    assert.equal(r.ok, true, r.waarom);
    assert.equal(r.soort, 'wijk');
    assert.equal(r.statcode, 'WK020216');
  });

  test('een expliciete gemeente in de aanvraag wint NIET van de gebiedscode', () => {
    /* Anders gaat de rapportage over de wijk en de netbeheerder over een
       andere gemeente, en dat verschil is in het document niet te zien. */
    const r = gebiedsonderwerp(
      { gebiedsoort: 'wijk', gebiedscode: 'WK020216' },
      { gemeentecode: '0344', naam: 'Utrecht' },
    );
    assert.equal(r.ok, true, r.waarom);
    assert.equal(r.gemeentecode, '0202');
  });
});

describe('elke onmogelijke combinatie WEIGERT met de reden erbij', () => {
  test('een soort zonder code', () => {
    const r = gebiedsonderwerp({ gebiedsoort: 'wijk' }, { gemeentecode: '0202', naam: 'Arnhem' });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /gebiedscode/);
  });

  test('een soort die deze rapportage niet kan nemen', () => {
    /* 'woonplaats' STOND IN DEZE LIJST, en de toets bleef groen toen die soort
       erbij kwam: de weigering ging toen over de CODE ('PV25' is geen
       woonplaatscode) en niet meer over de soort, terwijl de naam van de toets
       het tweede beweerde. Een toets die om de juiste reden groen blijft,
       verdwijnt hieruit; de woonplaatsroute staat nu bij de gevallen die wél
       kunnen. */
    for (const soort of ['provincie', 'land', 'bedrijventerrein', 'res']) {
      const r = gebiedsonderwerp({ gebiedsoort: soort, gebiedscode: 'PV25' }, { gemeentecode: '0202', naam: 'A' });
      assert.equal(r.ok, false, soort);
      assert.match(r.waarom, new RegExp(soort), soort);
    }
  });

  test('een code die niet bij de opgegeven soort past', () => {
    /* 'GM0202' is een geldige statcode en géén wijk. Zonder deze weigering zou
       de rapportage een gemeentegrens ophalen onder de kop van een wijk. */
    const r = gebiedsonderwerp({ gebiedsoort: 'wijk', gebiedscode: 'GM0202' }, null);
    assert.equal(r.ok, false);
    assert.ok(r.waarom);
  });

  test('een onzinnige code', () => {
    for (const code of ['', '   ', 'WK02', 'ZZ123456', 42, null, {}]) {
      const r = gebiedsonderwerp({ gebiedsoort: 'wijk', gebiedscode: code }, null);
      assert.equal(r.ok, false, JSON.stringify(code));
      assert.ok(r.waarom, JSON.stringify(code));
    }
  });

  test('een geërfde sleutel is geen gebiedssoort', () => {
    for (const soort of ['constructor', '__proto__', 'toString']) {
      const r = gebiedsonderwerp({ gebiedsoort: soort, gebiedscode: 'WK020216' }, null);
      assert.equal(r.ok, false, soort);
    }
  });

  test('een weigering draagt GEEN statcode en GEEN rubriek', () => {
    /* Een half gevulde uitkomst is de gevaarlijkste: een aanroeper die alleen
       op `statcode` kijkt, haalt dan alsnog een gebied op. */
    const r = gebiedsonderwerp({ gebiedsoort: 'provincie', gebiedscode: 'PV25' }, null);
    assert.equal(r.statcode, null);
    assert.equal(r.rubriek, null);
    assert.equal(r.gemeentecode, null);
  });
});

/* ==========================================================================
   DE TITEL EN DE ONDERTITEL VOLGEN HET ONDERWERP
   --------------------------------------------------------------------------
   Zonder dit stond er boven een wijkrapportage "Energie-inzicht Arnhem" met
   daaronder "Gebiedsrapportage · gemeente Arnhem", terwijl de grens, de
   pandtelling en elk kerncijfer over één wijk gingen. Een document dat in zijn
   kop een ander onderwerp noemt dan het meet, is erger dan een document zonder
   kop.

   `stelSamen()` raakt geen netwerk, dus dit is met een feitenobject te meten.
   ========================================================================== */
describe('de kop van het document noemt het gebied waarover het gaat', () => {
  /* De minimumset is locatieprofiel + netbeheerder; zonder die twee geeft
     `stelSamen()` ONVOLDOENDE_DATA en bestaat er geen titel om te toetsen. */
  const gebiedsfeiten = (over = {}) => ({
    _aanvraag: { vastgoedtype: 'gebied' },
    gemeente: { gemeentecode: '0202', naam: 'Arnhem', provincie: 'Gelderland' },
    geoBron: {
      bron: 'BZK Bestuurlijke Grenzen', endpoint: 'https://service.pdok.nl/kadaster/bestuurlijkegebieden/wfs/v1_0',
      ophaaldatum: '2026-11-30',
    },
    netbeheerder: {
      status: 'GEMETEN', bron: 'Netbeheerderregister', herkomst: 'AFGELEID', opgehaald: '2026-10-10',
      waarde: { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', alternatieven: [] },
    },
    ...over,
  });

  test('zonder onderwerp blijft de kop precies wat zij was', () => {
    const r = stelSamen(gebiedsfeiten());
    assert.equal(r.titel, 'Energie-inzicht Arnhem');
    assert.equal(r.ondertitel, 'Gebiedsrapportage · gemeente Arnhem, provincie Gelderland');
  });

  test('bij een wijk staat de wijk vooraan en de gemeente erachter', () => {
    const r = stelSamen(gebiedsfeiten({
      gebiedsonderwerp: { soort: 'wijk', statcode: 'WK020216', rubriek: 'wijk' },
      gebiedsgrens: { status: 'GEMETEN', waarde: { statcode: 'WK020216', naam: 'Malburgen-West', jaarcode: 2026 } },
    }));
    assert.equal(r.titel, 'Energie-inzicht Malburgen-West');
    assert.equal(r.ondertitel,
      'Gebiedsrapportage · wijk Malburgen-West, gemeente Arnhem, provincie Gelderland');
  });

  test('zonder naam van de bron blijft de statcode staan en wordt er geen naam verzonnen', () => {
    const r = stelSamen(gebiedsfeiten({
      gebiedsonderwerp: { soort: 'buurt', statcode: 'BU02021682', rubriek: 'buurt' },
    }));
    assert.equal(r.titel, 'Energie-inzicht BU02021682');
    assert.match(r.ondertitel, /buurt BU02021682, gemeente Arnhem/);
  });
});
