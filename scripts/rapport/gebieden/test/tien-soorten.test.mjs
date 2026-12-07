/* ============================================================================
   TOETS — DE TIEN ENTITEITSSOORTEN VAN FC §14
   ----------------------------------------------------------------------------
   DIT IS DE REGRESSIETOETS VAN DATA-02, en hij meet de DEKKING tegen de
   opdracht en niet tegen `Object.keys(SOORTEN)`. Dat onderscheid is de hele
   reden dat `SOORTEN_FC14` bestaat: de tabel draagt ook `land`, dat §14 niet
   noemt, en een telling over de tabel zou dus 11 van de 10 geven.

   WAT ER IS GEMETEN VÓÓR DE REPARATIE, op 5 december 2026 in deze werkboom:

     · `SOORTEN` kende vijf van de tien soorten van §14 — provincie, gemeente,
       wijk, buurt, bedrijventerrein — plus `land`. Woonplaats,
       postcodegebied, netgebied, congestiegebied en vastgoedobject
       ontbraken, en `herkenCode(x, {soort:'woonplaats'})` antwoordde
       "'woonplaats' is geen bekende gebiedssoort";
     · `data/gebiedsprofielen/` droeg 342 profielen, alle van de soort
       gemeente, en geen enkele andere soortmap;
     · het bewijsveld van DATA-02 noemde "6 van de 10" en liet
       `vastgoedobject` ongenoemd. Dat was dus zelf twee keer onjuist: het
       telde `land` mee en vergat een soort die §14 wél noemt.

   DEZE TOETS VALT OM ZONDER DE REPARATIE, EN HIJ VALT OM OP GEDRAG EN NIET OP
   EEN ONTBREKENDE IMPORT. Gemeten door de twee bronbestanden tijdelijk door
   hun versie van commit 82560059 te vervangen:
       zonder de reparatie   4 van de 23 toetsen groen, 19 rood
       met de reparatie     23 van de 23 groen
   Dat de uitslag 4 en niet 0 is, is met opzet: de vier die ook zonder de
   reparatie slagen, meten de nestketen, het eigen bewijsregister en de
   weigeringen die er al waren — en die waren al goed. Een toets die ALLES rood
   maakt, meet meestal zijn eigen import.

   DAAROM EEN NAAMRUIMTE-IMPORT EN GEEN NAAMSIMPORT. `import { SOORTEN_FC14 }`
   laat dit bestand op een stelsels.mjs ZONDER die export al bij het LADEN
   stranden met een SyntaxError, en dan is de uitslag "het bestand bestaat
   niet" in plaats van "soort X ontbreekt". Dezelfde keuze, en om dezelfde
   reden, als in gebiedsprofielen/test/area16-naad.test.mjs.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as S from '../stelsels.mjs';
import * as E from '../entiteiten.mjs';

const {
  SOORTEN, STELSELS, herkenCode, naarKaleGemeentecode,
} = S;
/* De vijf die deze ronde heeft toegevoegd, via de naamruimte: ontbreken zij,
   dan is de waarde `undefined` en valt de TOETS om — niet het bestand. */
const SOORTEN_FC14 = S.SOORTEN_FC14 || [];
const NETBEHEERDERCODES = S.NETBEHEERDERCODES || [];
const BOTSENDE_WOONPLAATSCODES = S.BOTSENDE_WOONPLAATSCODES || [];
const kandidaatSoortenVoorCijfers = S.kandidaatSoortenVoorCijfers || (() => null);
const {
  maakGebied, ouderVan, relatie, RELATIE, controleerOverlap,
} = E;

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const lees = (...p) => JSON.parse(readFileSync(join(WORTEL, ...p), 'utf8'));

/* ========================================================================== */
describe('§14 · de dekking van de tien soorten', () => {
  test('alle tien soorten van §14 staan in SOORTEN', () => {
    assert.equal(SOORTEN_FC14.length, 10, '§14 noemt tien soorten');
    const ontbreekt = SOORTEN_FC14.filter((s) => !SOORTEN[s]);
    assert.deepEqual(ontbreekt, [], `nog niet gedekt: ${ontbreekt.join(', ')}`);
  });

  test('`land` staat er wél in en hoort NIET bij de tien', () => {
    /* ANDERS TELT DE DEKKING VERKEERD, en dat is in het bewijsveld van
       DATA-02 precies gebeurd: "6 van de 10" telde `land` mee. */
    assert.ok(SOORTEN.land, 'de ouderketen moet kunnen sluiten');
    assert.ok(!SOORTEN_FC14.includes('land'));
    assert.equal(Object.keys(SOORTEN).length, 11);
  });

  test('elke soort van §14 draagt een codestelsel dat in STELSELS staat', () => {
    for (const s of SOORTEN_FC14) {
      const def = SOORTEN[s];
      assert.ok(def.stelsel, `${s} draagt geen stelsel`);
      assert.ok(Object.values(STELSELS).includes(def.stelsel),
        `${s} verwijst naar stelsel '${def.stelsel}' dat niet in STELSELS staat`);
    }
  });

  test('elke soort kent zijn bovenliggende soort, en die bestaat', () => {
    for (const s of SOORTEN_FC14) {
      const ouder = SOORTEN[s].ouder_soort;
      assert.ok(ouder, `${s} heeft geen bovenliggende soort`);
      assert.ok(SOORTEN[ouder], `${s} wijst naar ouder '${ouder}' die niet bestaat`);
    }
  });

  test('alleen de CBS-soorten horen in de statistische nestketen', () => {
    /* `nest: true` betekent: de code draagt de nesting. Dat geldt voor de
       CBS-indeling en voor niets anders — een netgebied is geen verzameling
       gemeenten en een postcode geen verzameling buurten. */
    const nest = SOORTEN_FC14.filter((s) => SOORTEN[s].nest);
    assert.deepEqual(nest.sort(), ['buurt', 'gemeente', 'provincie', 'wijk']);
  });
});

/* ========================================================================== */
describe('§14 · de vijf nieuwe codestelsels, elk op zijn gemeten vorm', () => {
  test('woonplaats: vier cijfers zonder voorloopnul', () => {
    const h = herkenCode('1296', { soort: 'woonplaats' });
    assert.equal(h.ok, true, h.waarom);
    assert.equal(h.stelsel, STELSELS.BAG_WOONPLAATS);
    assert.equal(h.code, '1296');
    /* '0202' is een gemeentecode en geen woonplaatscode; gemeten draagt geen
       van de 2.503 woonplaatscodes een voorloopnul. */
    assert.equal(herkenCode('0202', { soort: 'woonplaats' }).ok, false);
    assert.equal(herkenCode('129', { soort: 'woonplaats' }).ok, false);
    assert.equal(herkenCode('12960', { soort: 'woonplaats' }).ok, false);
  });

  test('postcodegebied: PC4 en PC6, en nooit met een spatie', () => {
    const pc4 = herkenCode('6821', { soort: 'postcodegebied' });
    assert.equal(pc4.ok, true, pc4.waarom);
    assert.equal(pc4.stelsel, STELSELS.NL_POSTCODE_PC4);
    const pc6 = herkenCode('6821ab', { soort: 'postcodegebied' });
    assert.equal(pc6.ok, true, pc6.waarom);
    assert.equal(pc6.stelsel, STELSELS.NL_POSTCODE_PC6);
    assert.equal(pc6.code, '6821AB', 'de code wordt genormaliseerd op de schrijfwijze van de bron');
    /* DE SPATIE WORDT GEWEIGERD MÉT DE WEG ERNAAST, en dat is het verschil
       tussen een weigering en een doodloper. */
    const spatie = herkenCode('6821 AB', { soort: 'postcodegebied' });
    assert.equal(spatie.ok, false);
    assert.match(spatie.waarom, /normaliseerPostcode/);
    assert.equal(herkenCode('0821', { soort: 'postcodegebied' }).ok, false, 'postcodes beginnen bij 1000');
  });

  test('netgebied: alleen de zes gemeten netbeheerderscodes', () => {
    assert.equal(NETBEHEERDERCODES.length, 6);
    for (const code of NETBEHEERDERCODES) {
      const h = herkenCode(code, { soort: 'netgebied' });
      assert.equal(h.ok, true, `${code}: ${h.waarom}`);
      assert.equal(h.stelsel, STELSELS.MIJNAANSLUITING_NETBEHEERDERCODE);
      assert.equal(h.code, code);
    }
    /* De schrijfwijze van de BRON komt eruit, niet die van de aanroeper. */
    assert.equal(herkenCode('002liander', { soort: 'netgebied' }).code, '002Liander');
    const onbekend = herkenCode('TenneT', { soort: 'netgebied' });
    assert.equal(onbekend.ok, false, 'TenneT is geen regionale netbeheerder in deze laag');
    assert.match(onbekend.waarom, /verzinnen er geen/);
  });

  test('de zes codes zijn dezelfde zes die het eigen bewijsregister draagt', () => {
    /* ANDERS SLEUTELT DEZE LAAG OP IETS ANDERS DAN DE KETEN, en dan is een
       netgebied in een profiel een ander netgebied dan in het register. */
    const reg = lees('data', 'bewijs', 'netbeheerders.json');
    const uitRegister = (reg.netbeheerders || []).map((n) => n.code).sort();
    assert.deepEqual([...NETBEHEERDERCODES].sort(), uitRegister);
  });

  test('congestiegebied: de identificatie van de bron, spaties en al', () => {
    /* GEMETEN IN DE MEEGECOMMITTE BRONDATARIJEN: 'GO' en
       'Station Goor 110 kV'. Beide moeten door deze laag, want het zijn de
       enige identificaties die deze bron levert. */
    const vg = herkenCode('GO', { soort: 'congestiegebied' });
    assert.equal(vg.ok, true, vg.waarom);
    assert.equal(vg.stelsel, STELSELS.CAPACITEITSKAART_GEBIED);
    assert.equal(vg.bestandsnaamveilig, true);

    const station = herkenCode('Station Goor 110 kV', { soort: 'congestiegebied' });
    assert.equal(station.ok, true, station.waarom);
    assert.equal(station.code, 'Station Goor 110 kV');
    /* EN HET VERSCHIL MET EEN BESTANDSNAAM REIST MEE. */
    assert.equal(station.bestandsnaamveilig, false,
      'een stationsnaam met spaties is geen bestandsnaam, en dat moet zichtbaar zijn');

    /* 'GO' zou zonder de soort als ISO-landcode worden gelezen; mét de soort
       niet. Dat is de reden dat deze branche vóór de landbranche staat. */
    assert.equal(herkenCode('GO').ok, false);
    assert.equal(herkenCode('NL').soort, 'land');
  });

  test('congestiegebied: een onzichtbaar teken wordt geweigerd, een schuine streep NIET', () => {
    /* DE SCHUINE STREEP MOET DOOR, en dat is door deze toets gevonden en niet
       beredeneerd: 'CM19/30' staat werkelijk in de brondatarijen. De eerste
       versie van deze laag weigerde hem als padscheider en weigerde daarmee
       een echte identificatie. De padbescherming hoort in `padVan()`, en
       `bestandsnaamveilig` meldt het vooraf. */
    const echt = herkenCode('CM19/30', { soort: 'congestiegebied' });
    assert.equal(echt.ok, true, echt.waarom);
    assert.equal(echt.bestandsnaamveilig, false);

    /* DE ONZICHTBARE TEKENS STAAN BINNENIN en niet aan het eind, en dat is
       zelf een meting: `String(ruw).trim()` haalt een BOM en een
       zero-width space aan de randen al weg, want JavaScript rekent ze tot
       WhiteSpace. 'GO' met een BOM erachter is dus gewoon 'GO', en een toets
       die dat als vuil opvoert, meet de trim en niet de weigering. */
    for (const vuil of ['GO\\x', 'G\u200bO', 'G\u202eO', 'G\ufeffO', 'G\u00adO', 'G\u0007O']) {
      const h = herkenCode(vuil, { soort: 'congestiegebied' });
      assert.equal(h.ok, false, `${JSON.stringify(vuil)} werd aanvaard`);
    }
    /* En een randspatie is geen vuil maar opmaak: de trim doet zijn werk, en
       dat is dezelfde trim die ' Kleihoogt' uit de brondata rechttrekt. */
    assert.equal(herkenCode(' Kleihoogt ', { soort: 'congestiegebied' }).code, 'Kleihoogt');
  });

  test('de identificatie uit de echte brondatarijen gaat erdoor', () => {
    /* GEEN VERZONNEN VOORBEELD. Deze rijen staan in de repository en komen
       letterlijk uit de export van de Capaciteitskaart. */
    const csv = readFileSync(
      join(WORTEL, 'scripts', 'rapport', 'capaciteit', 'test', 'data', 'congestie_pc6.fixture.csv'),
      'utf8',
    ).split(/\r?\n/).filter(Boolean);
    const kop = csv[0].split(';');
    const iVg = kop.indexOf('voedingsgebied_id');
    const iTn = kop.indexOf('tennet_id');
    assert.ok(iVg >= 0 && iTn >= 0, 'de fixture draagt de twee kolommen niet meer');
    const vgIds = [...new Set(csv.slice(1).map((r) => r.split(';')[iVg]).filter(Boolean))];
    const tnIds = [...new Set(csv.slice(1).map((r) => r.split(';')[iTn]).filter(Boolean))];
    assert.ok(vgIds.length > 0 && tnIds.length > 0);
    for (const id of [...vgIds, ...tnIds]) {
      const h = herkenCode(id, { soort: 'congestiegebied' });
      assert.equal(h.ok, true, `'${id}' uit de brondata werd geweigerd: ${h.waarom}`);
    }
  });

  test('vastgoedobject: exact zestien cijfers, met het objecttype erbij', () => {
    const pand = herkenCode('0202100000207664', { soort: 'vastgoedobject' });
    assert.equal(pand.ok, true, pand.waarom);
    assert.equal(pand.stelsel, STELSELS.BAG_OBJECT);
    assert.equal(pand.objecttype, '10');
    assert.equal(pand.objecttype_bekend, 'pand');
    const vbo = herkenCode('0756010000000718', { soort: 'vastgoedobject' });
    assert.equal(vbo.objecttype_bekend, 'verblijfsobject');
    /* Een type dat NIET is gemeten, wordt niet benoemd. */
    assert.equal(herkenCode('0756990000000718', { soort: 'vastgoedobject' }).objecttype_bekend, null);
    assert.equal(herkenCode('020210000020766', { soort: 'vastgoedobject' }).ok, false, 'vijftien cijfers');
  });
});

/* ========================================================================== */
describe('§14 · de weigeringen die een stille fout voorkomen', () => {
  test('uit een BAG-identificatie wordt GEEN gemeente afgeleid', () => {
    /* DIT IS BEWEZEN EN NIET AANGENOMEN: vijf panden binnen Land van Cuijk
       (GM1982, gevormd in 2022) dragen een identificatie die met '0756'
       begint — Boxmeer, opgeheven. */
    const g = maakGebied({
      soort: 'vastgoedobject', identificatie: '0756100000000758', naam: 'pand in Land van Cuijk',
    });
    assert.equal(g.ok, true, g.waarom);
    const o = ouderVan(g.gebied);
    assert.equal(o.ok, false, 'er werd een gemeente uit de pand-identificatie gelezen');
    assert.match(o.waarom, /NIET DE GEMEENTE/);
    assert.match(o.waarom, /0756/);

    /* En de kale-gemeentecoderoute mag hem ook niet bijsnijden. */
    const k = naarKaleGemeentecode('0756100000000758');
    assert.equal(k.ok, false, "'0756' werd uit een BAG-identificatie gesneden");
  });

  test('uit een woonplaats- of postcodecode wordt GEEN gemeente afgeleid', () => {
    for (const [soort, id] of [['woonplaats', '1296'], ['postcodegebied', '6821']]) {
      const g = maakGebied({ soort, identificatie: id, naam: `${soort} ${id}` });
      assert.equal(g.ok, true, g.waarom);
      const o = ouderVan(g.gebied);
      assert.equal(o.ok, false, `${soort}: er werd een gemeente geraden`);
      assert.match(o.waarom, /geef die mee|geef die mee bij het bouwen/);
    }
  });

  test('een meegegeven gemeente wordt wél gebruikt, en levert LIGT_IN', () => {
    const wp = maakGebied({
      soort: 'woonplaats', identificatie: '1296', naam: 'Arnhem',
      ouder: { soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem' },
    });
    assert.equal(wp.ok, true, wp.waarom);
    const gem = maakGebied({ soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem' });
    assert.equal(relatie(wp.gebied, gem.gebied), RELATIE.LIGT_IN);
    const ander = maakGebied({ soort: 'gemeente', identificatie: 'GM0014', naam: 'Groningen' });
    assert.equal(relatie(wp.gebied, ander.gebied), RELATIE.GEEN);
  });

  test('tegenover een wijk is een woonplaats ONBEKEND en niet GEEN', () => {
    /* HET VERSCHIL DAT DUBBELTELLING VOORKOMT. De Locatieserver draagt per
       woonplaats geen wijkcode, dus is er zonder geometrie niets te zeggen. */
    const wp = maakGebied({
      soort: 'woonplaats', identificatie: '1296', naam: 'Arnhem',
      ouder: { soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem' },
    });
    const wijk = maakGebied({ soort: 'wijk', identificatie: 'WK020216', naam: 'Malburgen-West' });
    assert.equal(relatie(wp.gebied, wijk.gebied), RELATIE.ONBEKEND);
    assert.equal(relatie(wijk.gebied, wp.gebied), RELATIE.ONBEKEND);
  });

  test('twee soorten buiten de nestketen zijn samen ONBEKEND', () => {
    const wp = maakGebied({
      soort: 'woonplaats', identificatie: '1296', naam: 'Arnhem',
      ouder: { soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem' },
    });
    const terrein = maakGebied({
      soort: 'bedrijventerrein', identificatie: '812', naam: 'Kleefse Waard',
      ouder: { soort: 'gemeente', identificatie: 'GM0202' },
    });
    assert.equal(relatie(wp.gebied, terrein.gebied), RELATIE.ONBEKEND);
    /* EN DE OVERLAPTOETS WEIGERT DIE SOM, want ONBEKEND is geen 'geen
       overlap': een terrein kan binnen een woonplaats liggen. */
    const o = controleerOverlap([wp.gebied, terrein.gebied]);
    assert.equal(o.ok, false);
    assert.match(o.waarom, /zonder geometrie niet te beoordelen/);
  });

  test('een netgebied ligt in het land en nergens anders aantoonbaar in', () => {
    const net = maakGebied({ soort: 'netgebied', identificatie: 'ENX', naam: 'Enexis Netbeheer B.V.' });
    assert.equal(net.ok, true, net.waarom);
    const o = ouderVan(net.gebied);
    assert.equal(o.ok, true);
    assert.equal(o.ouder.soort, 'land');
    const prov = maakGebied({ soort: 'provincie', identificatie: 'PV25', naam: 'Gelderland' });
    assert.equal(relatie(net.gebied, prov.gebied), RELATIE.ONBEKEND,
      '31 van de 342 gemeenten liggen over meer dan één netbeheergebied; dit is niet GEEN');
  });

  test('een netgebied en een gemeente krijgen geen van beide de ander', () => {
    const net = maakGebied({ soort: 'netgebied', identificatie: 'stedin', naam: 'Stedin' });
    const gem = maakGebied({ soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem' });
    assert.equal(relatie(gem.gebied, net.gebied), RELATIE.ONBEKEND);
    assert.equal(relatie(net.gebied, gem.gebied), RELATIE.ONBEKEND);
  });

  test('geen van de nieuwe soorten krijgt een verzonnen jaargangsleutel', () => {
    /* `2026ENX` bestaat bij geen enkele bron. Alleen CBS publiceert
       jaargangen, dus alleen CBS-codes krijgen een jrstatcode. */
    for (const [soort, id] of [
      ['woonplaats', '1296'], ['postcodegebied', '6821'], ['netgebied', 'ENX'],
      ['congestiegebied', 'GO'], ['vastgoedobject', '0202100000207664'],
      ['bedrijventerrein', '812'],
    ]) {
      const g = maakGebied({ soort, identificatie: id, naam: `${soort} ${id}`, jaargang: 2026 });
      assert.equal(g.ok, true, `${soort}: ${g.waarom}`);
      assert.equal(g.gebied.identificatie_jaargang, null,
        `${soort} kreeg een jaargangsleutel die bij geen bron bestaat`);
      assert.equal(g.gebied.jaargang, 2026, 'de jaargang zelf hoort wél bewaard te blijven');
    }
    const gem = maakGebied({ soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem', jaargang: 2026 });
    assert.equal(gem.gebied.identificatie_jaargang, '2026GM0202');
  });

  test('de 82 gemeten botsingen met een gemeentecode zijn geen lege lijst', () => {
    assert.equal(BOTSENDE_WOONPLAATSCODES.length, 82);
    const gemeenten = new Set((lees('data', 'geo', 'gemeenten.json').gemeenten || [])
      .map((g) => String(g.gemeentecode)));
    for (const c of BOTSENDE_WOONPLAATSCODES) {
      assert.match(c, /^\d{4}$/);
      assert.ok(gemeenten.has(c), `'${c}' staat niet als gemeentecode in het eigen register`);
      /* EN BEIDE LEZINGEN BESTAAN WERKELIJK, dus de botsing is echt. */
      assert.equal(herkenCode(c, { soort: 'gemeente' }).ok, true);
      assert.equal(herkenCode(c, { soort: 'woonplaats' }).ok, true);
      /* MAAR ZONDER SOORT WORDT ER NIET GEKOZEN. */
      assert.equal(herkenCode(c).ok, false);
    }
  });

  test('kandidaatSoortenVoorCijfers is vormbewust en noemt niets onmogelijks', () => {
    assert.deepEqual(kandidaatSoortenVoorCijfers('0202'), ['gemeente']);
    assert.deepEqual(kandidaatSoortenVoorCijfers('1690'),
      ['gemeente', 'bedrijventerrein', 'woonplaats', 'postcodegebied']);
    assert.deepEqual(kandidaatSoortenVoorCijfers('812'), ['bedrijventerrein']);
    assert.deepEqual(kandidaatSoortenVoorCijfers('0202100000207664'), ['vastgoedobject']);
    assert.deepEqual(kandidaatSoortenVoorCijfers('0'), []);
  });
});
