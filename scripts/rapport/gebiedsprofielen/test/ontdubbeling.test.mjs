/* ============================================================================
   TOETSEN · DUBBELTELLING
   ----------------------------------------------------------------------------
   Deze toetsen gaan over de fout die in gebiedsaggregatie het makkelijkst te
   maken is en het slechtst te zien: hetzelfde object twee keer, of twee
   verschillende objectsoorten in één som. Elk geval hieronder is op een
   gemeten waarneming gebouwd en niet op een bedacht voorbeeld.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  pandSleutel, telPandenUitCityObjects, voegObjectenSamen, optelbaar,
  mogenSamen, ligtInMetReden, beoordeelVerdeling,
} from '../ontdubbeling.mjs';
import { OBJECTSOORT } from '../bronmeting.mjs';
import { maakGebied } from '../../gebieden/entiteiten.mjs';

const gem = (code, naam, pv = 'PV25') => maakGebied({
  soort: 'gemeente', identificatie: code, naam, jaargang: 2026,
  ouder: { soort: 'provincie', identificatie: pv },
}).gebied;

test('de drie gemeten vormen van een pandsleutel worden herkend', () => {
  assert.deepEqual(pandSleutel('NL.IMBAG.Pand.0202100000204562'), { ok: true, identificatie: '0202100000204562', is_deel: false });
  assert.deepEqual(pandSleutel('NL.IMBAG.Pand.0202100000204562-0'), { ok: true, identificatie: '0202100000204562', is_deel: true });
  assert.deepEqual(pandSleutel('0202100000204562'), { ok: true, identificatie: '0202100000204562', is_deel: false });
});

test('een sleutel die geen pand is, wordt geweigerd met de gemeten vormen erbij', () => {
  for (const ruw of ['', null, 'Pand.123', 'NL.IMBAG.Pand.123', 'NL.IMBAG.Verblijfsobject.0202010000204562']) {
    const uit = pandSleutel(ruw);
    assert.equal(uit.ok, false, `'${ruw}' hoort te worden geweigerd`);
  }
  assert.match(pandSleutel('Pand.123').waarom, /NL\.IMBAG\.Pand\.0202100000204562/);
});

test('een BuildingPart telt niet als pand', () => {
  /* Gemeten op de 3DBAG: één pand levert twee CityObjects, en de paginering
     rekent in CityObjects. Wie ze allebei telt, verdubbelt het gebied. */
  const uit = telPandenUitCityObjects({
    'NL.IMBAG.Pand.0882100000000006': { type: 'Building' },
    'NL.IMBAG.Pand.0882100000000006-0': { type: 'BuildingPart' },
    'NL.IMBAG.Pand.0882100000000007': { type: 'Building' },
    'NL.IMBAG.Pand.0882100000000007-0': { type: 'BuildingPart' },
  });
  assert.equal(uit.panden, 2);
  assert.equal(uit.delen, 2);
  assert.equal(uit.identificaties.size, 2);
});

test('een onbekend CityObject-type wordt geteld en niet stil overgeslagen', () => {
  const uit = telPandenUitCityObjects({
    'NL.IMBAG.Pand.0882100000000006': { type: 'Building' },
    'NL.IMBAG.Pand.0882100000000006': { type: 'Building' },
    'iets.anders': { type: 'Bridge' },
    'NL.IMBAG.Pand.0882100000000009': { type: 'TINRelief' },
  });
  assert.equal(uit.panden, 1);
  assert.equal(uit.onbruikbaar, 2);
});

test('tegels worden ontdubbeld op identificatie en de dubbelen worden gemeld', () => {
  const uit = voegObjectenSamen([
    { herkomst: '8-760-72', identificaties: ['a', 'b', 'c'] },
    { herkomst: '8-760-64', identificaties: ['c', 'd'] },
  ]);
  assert.equal(uit.aangeboden, 5);
  assert.equal(uit.uniek, 4);
  assert.equal(uit.dubbel, 1);
  assert.deepEqual(uit.voorbeelden, [{ identificatie: 'c', eerst: '8-760-72', opnieuw: '8-760-64' }]);
});

test('nul dubbelen is een uitkomst en geen aanname', () => {
  const uit = voegObjectenSamen([{ herkomst: 't1', identificaties: ['a'] }, { herkomst: 't2', identificaties: ['b'] }]);
  assert.equal(uit.dubbel, 0);
  assert.match(uit.methode, /ontdubbeld op de BAG-pandidentificatie/);
});

test('panden en verblijfsobjecten zijn niet optelbaar', () => {
  const uit = optelbaar({ soort: OBJECTSOORT.PAND }, { soort: OBJECTSOORT.VERBLIJFSOBJECT });
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /869 panden en 836 verblijfsobjecten/);
  assert.equal(optelbaar({ soort: OBJECTSOORT.PAND }, { soort: OBJECTSOORT.PAND }).ok, true);
});

test('een gemeente in een lijst met haar eigen provincie mag niet worden opgeteld', () => {
  const provincie = maakGebied({ soort: 'provincie', identificatie: 'PV25', naam: 'Gelderland' }).gebied;
  const uit = mogenSamen([gem('GM0202', 'Arnhem'), provincie]);
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /liggen in een ander gebied/);
});

test('twee losse gemeenten mogen wel', () => {
  const uit = mogenSamen([gem('GM0202', 'Arnhem'), gem('GM0293', 'Westervoort')]);
  assert.equal(uit.ok, true);
  assert.match(uit.voorbehoud, /niet naar geometrie/);
});

test('het netgebiedgeval: een gemeente die niet heel bij de verzameling hoort', () => {
  /* Gemeten in data/bewijs/netbeheerders.json: gemeente 1696 staat op 53,5 %
     Liander en 46,5 % Stedin. Zij voluit meetellen in een Liander-som betekent
     dat diezelfde panden ook in de Stedin-som zitten. */
  const aandelen = { 'gemeente:GM0202': 100, 'gemeente:GM1696': 53.5 };
  const uit = mogenSamen([gem('GM0202', 'Arnhem'), gem('GM1696', 'Zevenaar')], {
    aandeelVan: (g) => aandelen[g.sleutel],
  });
  assert.equal(uit.ok, false);
  assert.equal(uit.gedeeld.length, 1);
  assert.equal(uit.gedeeld[0].aandeel, 53.5);
  assert.match(uit.waarom, /voor de helft bij een ander netgebied/);
});

test('een onbekend aandeel is ook een weigering', () => {
  const uit = mogenSamen([gem('GM0202', 'Arnhem')], { aandeelVan: () => null });
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /onbekend/);
});

test('een lege lijst levert geen som op', () => {
  assert.equal(mogenSamen([]).ok, false);
});

test('ligtInMetReden houdt ONBEKEND apart van "geen overlap"', () => {
  const buurt = maakGebied({ soort: 'buurt', identificatie: 'BU02021682', naam: 'Malburgen-West' }).gebied;
  const arnhem = gem('GM0202', 'Arnhem');
  assert.equal(ligtInMetReden(buurt, arnhem).ok, true);
  const zelfde = ligtInMetReden(arnhem, arnhem);
  assert.equal(zelfde.ok, false);
  assert.match(zelfde.waarom, /hetzelfde gebied/);
  /* Een gemeente tegenover een provincie zonder meegegeven ouder: dat is
     ONBEKEND en niet 'geen overlap'. */
  const kaal = maakGebied({ soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem' }).gebied;
  const pv = maakGebied({ soort: 'provincie', identificatie: 'PV25', naam: 'Gelderland' }).gebied;
  const onbekend = ligtInMetReden(kaal, pv);
  assert.equal(onbekend.ok, false);
  assert.match(onbekend.waarom, /onbekend is hier geen/i);
});

test('een verdeling die sluit, mag als geheel worden gelezen', () => {
  const uit = beoordeelVerdeling([{ aantal: 600 }, { aantal: 200 }, { aantal: 69 }], 869);
  assert.equal(uit.soort, 'SLUIT');
  assert.equal(uit.ok, true);
});

test('een verdeling die te laag uitkomt zonder restpost, vervalt', () => {
  const uit = beoordeelVerdeling([{ aantal: 600 }, { aantal: 200 }], 869);
  assert.equal(uit.ok, false);
  assert.equal(uit.soort, 'MIST');
  assert.match(uit.waarom, /geen restpost/);
});

test('een verdeling die te hoog uitkomt is dubbel geteld — tenzij overlap mag', () => {
  const streng = beoordeelVerdeling([{ aantal: 600 }, { aantal: 400 }], 869);
  assert.equal(streng.ok, false);
  assert.equal(streng.soort, 'DUBBEL');
  const ruim = beoordeelVerdeling([{ aantal: 600 }, { aantal: 400 }], 869, { mag_overlappen: true });
  assert.equal(ruim.ok, true);
  assert.equal(ruim.soort, 'OVERLAPT');
  assert.match(ruim.let_op, /tel ze niet op/);
});

test('zonder noemer en zonder posten is er geen verdeling', () => {
  assert.equal(beoordeelVerdeling([], 100).soort, 'LEEG');
  assert.equal(beoordeelVerdeling([{ aantal: 1 }], 0).soort, 'GEEN_NOEMER');
});
