/* ============================================================================
   TOETS · GEBIEDEN/STELSELS — EEN ONBEKENDE VORM WORDT GEWEIGERD
   ----------------------------------------------------------------------------
   Alle codes in deze toets zijn ECHT en in deze sessie gemeten:
   GM0202 Arnhem, PV25 Gelderland, WK020216 en BU02021682 Malburgen-West,
   GM0003 Appingedam, RIN 812 'Rijnpark' in gemeente 0202.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  STELSELS, SOORTEN, herkenCode, naarStatcode, naarKaleGemeentecode,
  gemeenteUitStatcode, wijkUitStatcode, splitsJrStatcode, maakJrStatcode,
  BOTSENDE_VIERCIJFERIGE_CODES, JAARGANG_ONDERGRENS,
} from '../stelsels.mjs';

describe('stelsels — herkennen wat er binnenkomt', () => {
  test('de vier CBS-statcodes worden met de juiste soort herkend', () => {
    const verwacht = [
      ['PV25', 'provincie'], ['GM0202', 'gemeente'],
      ['WK020216', 'wijk'], ['BU02021682', 'buurt'],
    ];
    for (const [code, soort] of verwacht) {
      const h = herkenCode(code);
      assert.equal(h.ok, true, `${code} hoort herkend te worden`);
      assert.equal(h.soort, soort);
      assert.equal(h.stelsel, STELSELS.CBS_STATCODE);
      assert.equal(h.code, code);
      assert.equal(h.jaargang, null, 'een statcode draagt geen jaargang');
    }
  });

  test('een jrstatcode levert jaargang EN code, apart', () => {
    const h = herkenCode('2026GM0202');
    assert.equal(h.ok, true);
    assert.equal(h.stelsel, STELSELS.CBS_JRSTATCODE);
    assert.equal(h.code, 'GM0202');
    assert.equal(h.jaargang, 2026);
  });

  test('kleine letters zijn opmaak en geen ander stelsel', () => {
    assert.equal(herkenCode('gm0202').code, 'GM0202');
  });

  test('een scheidingsteken wordt niet stil opgeschoond', () => {
    for (const ruw of ['GM 0202', 'GM0202/GM0203', '0202,0203']) {
      const h = herkenCode(ruw, { soort: 'gemeente' });
      assert.equal(h.ok, false, `${ruw} hoort geweigerd te worden`);
      assert.match(h.waarom, /scheidingsteken/);
    }
  });

  test('NL is een land; een ander land heeft hier geen bron', () => {
    assert.equal(herkenCode('NL').soort, 'land');
    const be = herkenCode('BE');
    assert.equal(be.ok, false);
    assert.match(be.waarom, /alleen NL|geen gebiedsbron/);
  });

  test('een voorvoegsel zonder cijfers is geen code', () => {
    const h = herkenCode('GM');
    assert.equal(h.ok, false);
    assert.match(h.waarom, /voorvoegsel/);
  });
});

describe('stelsels — het verkeerde stelsel wordt geweigerd, niet geraden', () => {
  test('een wijkcode is geen gemeentecode', () => {
    const h = herkenCode('WK020216', { soort: 'gemeente' });
    assert.equal(h.ok, false);
    assert.match(h.waarom, /wijkcode/);
    assert.match(h.waarom, /GM0202/, 'de weigering noemt de vorm die wél gevraagd was');
  });

  test("naarKaleGemeentecode snijdt géén vier cijfers uit een wijkcode", () => {
    /* 'WK020216'.slice(2, 6) geeft '0202' en dat zou toevallig kloppen. Daarom
       moet dit een WEIGERING zijn: de volgende keer klopt het niet. */
    const k = naarKaleGemeentecode('WK020216');
    assert.equal(k.ok, false);
    assert.equal(k.gemeentecode, undefined);
    assert.match(k.waarom, /wijk/);
    assert.match(k.waarom, /gemeenteUitStatcode/, 'de weigering wijst de expliciete route aan');
  });

  test('een provinciecode levert geen gemeentecode', () => {
    const k = naarKaleGemeentecode('PV25');
    assert.equal(k.ok, false);
    assert.match(k.waarom, /provincie/);
  });

  test('een statcode met te weinig cijfers wordt niet aangevuld', () => {
    const h = herkenCode('GM202');
    assert.equal(h.ok, false);
    assert.match(h.waarom, /3 cijfers/);
    assert.match(h.waarom, /uw keuze en niet de mijne/, 'een suggestie is geen vertaling');
  });

  test('een wijkcode met zes cijfers is goed, met vier niet', () => {
    assert.equal(herkenCode('WK020216').ok, true);
    assert.equal(herkenCode('WK0202').ok, false);
  });

  test('een IBIS-RIN is geen CBS-statcode', () => {
    const s = naarStatcode('812', { soort: 'bedrijventerrein' });
    assert.equal(s.ok, false);
    assert.match(s.waarom, /IBIS_RIN|CBS Gebiedsindelingen kent deze soort niet/);
  });

  test('een jaargang vóór 2016 bestaat bij deze bron niet', () => {
    const h = herkenCode('2015GM0202');
    assert.equal(h.ok, false);
    assert.match(h.waarom, new RegExp(String(JAARGANG_ONDERGRENS)));
  });
});

describe('stelsels — de kale cijfercode: de gemeten botsing', () => {
  test('zonder soort wordt een kale cijfercode geweigerd', () => {
    const h = herkenCode('1525');
    assert.equal(h.ok, false);
    /* DE WEIGERING IS ONVERANDERD; DE KANDIDATENLIJST IS GEGROEID, en dat is
       de meting en niet een versoepeling. '1525' past op vier vormen sinds
       woonplaats en postcodegebied bestaan: vier cijfers zonder voorloopnul
       is óók een BAG-woonplaatscode en óók een PC4-gebied. */
    assert.deepEqual(h.kandidaat_soorten, ['gemeente', 'bedrijventerrein', 'woonplaats', 'postcodegebied']);
    assert.match(h.waarom, /raad niet/);
  });

  test('de kandidatenlijst volgt de VORM en is geen vaste lijst', () => {
    /* DIT IS DE REPARATIE DIE MET §14 MEEKWAM. De lijst was vast, en daardoor
       noemde zij bij '0202' een bedrijventerrein — terwijl gemeten is dat
       geen van de 3.646 RIN-waarden een voorloopnul draagt. Een onmogelijke
       kandidaat is een onjuist antwoord op dezelfde vraag. */
    assert.deepEqual(herkenCode('0202').kandidaat_soorten, ['gemeente'],
      "'0202' draagt een voorloopnul; alleen een gemeentecode doet dat");
    assert.deepEqual(herkenCode('0202100000207664').kandidaat_soorten, ['vastgoedobject'],
      'zestien cijfers passen alleen op een BAG-objectidentificatie');
    assert.deepEqual(herkenCode('812').kandidaat_soorten, ['bedrijventerrein'],
      'drie cijfers passen alleen op een IBIS-RIN');
    /* EN OOK MET ÉÉN KANDIDAAT WORDT ER NIET GEKOZEN. */
    assert.equal(herkenCode('812').ok, false, 'met één passende soort werd alsnog geraden');
  });

  test('de gemeten botsingslijst is niet leeg en bevat alleen viercijferige codes', () => {
    assert.equal(BOTSENDE_VIERCIJFERIGE_CODES.length, 20);
    for (const c of BOTSENDE_VIERCIJFERIGE_CODES) assert.match(c, /^\d{4}$/);
    assert.ok(BOTSENDE_VIERCIJFERIGE_CODES.includes('1525'));
  });

  test('met de soort erbij lukt het wel, in beide richtingen', () => {
    const g = herkenCode('1525', { soort: 'gemeente' });
    assert.equal(g.stelsel, STELSELS.GEMEENTECODE_KAAL);
    const t = herkenCode('1525', { soort: 'bedrijventerrein' });
    assert.equal(t.stelsel, STELSELS.IBIS_RIN);
  });

  test("een gemeentecode zonder voorloopnul wordt niet aangevuld", () => {
    const h = herkenCode('202', { soort: 'gemeente' });
    assert.equal(h.ok, false);
    assert.match(h.waarom, /vier tekens met voorloopnul/);
    assert.match(h.waarom, /0202/, 'de weigering laat zien wat er mogelijk bedoeld is');
  });

  test('een RIN begint nooit met een nul — gemeten op 3.646 terreinen', () => {
    const h = herkenCode('0812', { soort: 'bedrijventerrein' });
    assert.equal(h.ok, false);
    assert.match(h.waarom, /voorloopnul/);
  });

  test('voor wijk en buurt bestaat geen kale cijfercode in deze repo', () => {
    const h = herkenCode('020216', { soort: 'wijk' });
    assert.equal(h.ok, false);
    assert.match(h.waarom, /WK020216/);
  });
});

describe('stelsels — vertalen', () => {
  test('de gemeten naadfout: 0202 wordt GM0202 en niet 0202', () => {
    const s = naarStatcode('0202', { soort: 'gemeente' });
    assert.equal(s.ok, true);
    assert.equal(s.statcode, 'GM0202');
  });

  test('een jrstatcode levert de statcode plus zijn jaargang', () => {
    const s = naarStatcode('2026GM0202', { soort: 'gemeente' });
    assert.equal(s.statcode, 'GM0202');
    assert.equal(s.jaargang, 2026);
  });

  test('terug naar de kale code, uit alle drie de vormen', () => {
    assert.equal(naarKaleGemeentecode('GM0202').gemeentecode, '0202');
    assert.equal(naarKaleGemeentecode('2026GM0202').gemeentecode, '0202');
    assert.equal(naarKaleGemeentecode('0202').gemeentecode, '0202');
  });

  test('de nestketen uit de code: buurt → wijk → gemeente', () => {
    /* GEMETEN op RD 190400,442400 in jaargang 2025: BU02021682 en WK020216
       heten beide Malburgen-West en liggen in GM0202 Arnhem. */
    assert.equal(wijkUitStatcode('BU02021682').statcode, 'WK020216');
    assert.equal(gemeenteUitStatcode('BU02021682').statcode, 'GM0202');
    assert.equal(gemeenteUitStatcode('WK020216').statcode, 'GM0202');
  });

  test('uit een provinciecode is geen gemeente af te leiden', () => {
    const g = gemeenteUitStatcode('PV25');
    assert.equal(g.ok, false);
  });

  test('splitsJrStatcode weigert een code zonder jaargang', () => {
    assert.equal(splitsJrStatcode('2026GM0202').jaargang, 2026);
    const s = splitsJrStatcode('GM0202');
    assert.equal(s.ok, false);
    assert.match(s.waarom, /2026GM0202/);
  });

  test('maakJrStatcode weigert een jaargang die de bron niet kan hebben', () => {
    assert.equal(maakJrStatcode('0202', 2026, { soort: 'gemeente' }).jrstatcode, '2026GM0202');
    assert.equal(maakJrStatcode('GM0202', 1990).ok, false);
    assert.equal(maakJrStatcode('GM0202', 'vorig jaar').ok, false);
  });
});

describe('stelsels — de soortentabel zelf', () => {
  test('elke soort kent zijn bovenliggende soort, behalve het land', () => {
    assert.equal(SOORTEN.land.ouder_soort, null);
    assert.equal(SOORTEN.provincie.ouder_soort, 'land');
    assert.equal(SOORTEN.gemeente.ouder_soort, 'provincie');
    assert.equal(SOORTEN.wijk.ouder_soort, 'gemeente');
    assert.equal(SOORTEN.buurt.ouder_soort, 'wijk');
    assert.equal(SOORTEN.bedrijventerrein.ouder_soort, 'gemeente');
  });

  test('een bedrijventerrein hoort NIET in de statistische nestketen', () => {
    assert.equal(SOORTEN.bedrijventerrein.nest, false);
    assert.equal(SOORTEN.buurt.nest, true);
  });

  test('een onbekende soort wordt geweigerd', () => {
    /* BIJGEWERKT OP 5 DECEMBER 2026, EN DE BEDOELING IS ONVERANDERD. Deze
       toets gebruikte 'woonplaats' als voorbeeld van een onbekende soort, en
       die is sinds FC §14's tien soorten BEKEND. Een toets die de oude
       aanname vasthoudt, zou de uitbreiding tegenhouden — dus is het
       voorbeeld vervangen door een soort die deze laag werkelijk niet kent,
       en staat de oude vraag er als TWEEDE meting onder: een gemeentecode is
       nog steeds geen woonplaatscode. */
    const h = herkenCode('GM0202', { soort: 'res_regio' });
    assert.equal(h.ok, false);
    assert.match(h.waarom, /geen bekende gebiedssoort/);

    const w = herkenCode('GM0202', { soort: 'woonplaats' });
    assert.equal(w.ok, false, 'een gemeentestatcode werd als woonplaatscode aanvaard');
    assert.match(w.waarom, /BAG-woonplaatscode/);
  });

  test('niet-tekst wordt geweigerd in plaats van naar string geduwd', () => {
    for (const ruw of [null, undefined, {}, []]) {
      assert.equal(herkenCode(ruw).ok, false);
    }
    assert.equal(herkenCode(202, { soort: 'gemeente' }).ok, false, 'een getal 202 is geen 0202');
  });
});
