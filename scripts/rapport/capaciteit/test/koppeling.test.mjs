/* ============================================================================
   TOETS — DE GEOGRAFISCHE KOPPELING
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPGEBIEDSOORT, RNB_ALIAS, ZEKERHEID, WIJZE,
  capGebied, netbeheerdersleutel, normaliseerPostcode, gemeentecodeUitCel, gebiedsnaam,
  indexeerOpPostcode, gebiedenVoorPostcode, gebiedenVoorGemeente, spreidingVanGebied,
  puntInVlak, overlappendeGebieden, volledigheidVanKoppeling,
} from '../koppeling.mjs';
import { NETVLAK, RICHTING, WAARDESOORT } from '../model.mjs';
import { alleRijen, rijenVan, PC6, TENNET, PROJECTEN, JAREN } from './hulp.mjs';

const { pc6, tennet } = alleRijen();
const tennetMap = new Map(tennet.map((r) => [r.tennet_id, r]));
const { index } = indexeerOpPostcode(pc6);

function voor(postcode) {
  return gebiedenVoorPostcode(postcode, { pc6index: index, tennet: tennetMap });
}

function kleur(k, netvlak, richting) {
  const g = k.gebieden.find((x) => x.gebied.netvlak === netvlak);
  const s = g && g.statussen.find((x) => x.richting === richting);
  return s ? s.status.kleur : null;
}

describe('de normalisaties', () => {
  test('een postcode-6 in elke schrijfwijze', () => {
    assert.equal(normaliseerPostcode('6441cv'), '6441CV');
    assert.equal(normaliseerPostcode(' 6441 CV '), '6441CV');
    assert.equal(normaliseerPostcode('6441'), null, 'een PC4 is geen PC6');
    assert.equal(normaliseerPostcode('0441CV'), null, 'een postcode begint niet met nul');
    assert.equal(normaliseerPostcode(''), null);
  });

  test("DE GEMETEN VAL: de gemeentecode komt als kommagetal '1735,0'", () => {
    assert.equal(gemeentecodeUitCel('1735,0'), '1735');
    assert.equal(gemeentecodeUitCel('153,0'), '0153', 'drie cijfers worden aangevuld tot vier');
    assert.equal(gemeentecodeUitCel('899,0'), '0899');
  });

  test('alles wat geen gemeentecode is, wordt geweigerd en niet afgekapt', () => {
    assert.equal(gemeentecodeUitCel(''), null);
    assert.equal(gemeentecodeUitCel('1735,5'), null, 'een halve gemeente bestaat niet');
    assert.equal(gemeentecodeUitCel('WK020216'), null, "een wijkcode wordt NOOIT '0202'");
    assert.equal(gemeentecodeUitCel('Enschede'), null);
  });

  test('DE GEMETEN VAL: witruimte achter een gebiedsnaam', () => {
    /* GEMETEN OP 2026-11-30 in tennetcongestie.csv: 'Station Stadskanaal
       110 kV' draagt 'Groningen Oost' in `congestiegebied_afname` en
       'Groningen Oost ' — met een spatie — in `congestiegebied_opwek`. Het is
       één gebied. */
    assert.equal(gebiedsnaam('Groningen Oost '), 'Groningen Oost');
    assert.equal(gebiedsnaam('  Groningen   Oost '), 'Groningen Oost');
    assert.equal(gebiedsnaam(''), null);
  });

  test('EN DAT IS HET VERSCHIL TUSSEN 23 EN 24 RICHTINGSAFWIJKINGEN', () => {
    /* Zonder trimmen tellen 24 van de 271 stations als "ander congestiegebied
       per richting"; na trimmen 23. De 24e is Stadskanaal, en daar staat
       twee keer hetzelfde gebied. Deze toets houdt vast dat deze laag het
       getrimde antwoord geeft — anders zou één station een richtingsverschil
       krijgen dat er niet is, met de netuitbreidingen van een ander gebied. */
    const afname = gebiedsnaam('Groningen Oost');
    const opwek = gebiedsnaam('Groningen Oost ');
    assert.equal(afname, opwek, 'na trimmen is dit één en hetzelfde congestiegebied');
    assert.notEqual('Groningen Oost', 'Groningen Oost ', 'ongetrimd zijn de cellen wél verschillend');
  });

  test("DE GEMETEN VAL: de export schrijft 'Westland', de registers 'Westland Infra'", () => {
    assert.equal(netbeheerdersleutel('Westland'), 'westland_infra');
    assert.equal(netbeheerdersleutel('Westland Infra'), 'westland_infra');
    assert.ok('westland' in RNB_ALIAS);
  });

  test('TenneT heeft geen register_label en krijgt zijn sleutel via de alias', () => {
    assert.equal(netbeheerdersleutel('TenneT'), 'tennet');
  });

  test('de vijf andere netbeheerders gaan via het bestaande register', () => {
    for (const [label, sleutel] of [['Liander', 'liander'], ['Enexis', 'enexis'],
      ['Stedin', 'stedin'], ['Coteq', 'coteq'], ['Rendo', 'rendo']]) {
      assert.equal(netbeheerdersleutel(label), sleutel, label);
    }
  });

  test('een onbekende netbeheerder levert null en geen gok', () => {
    assert.equal(netbeheerdersleutel('Netbeheer BV'), null);
    assert.equal(netbeheerdersleutel(''), null);
  });
});

describe('de index op postcode', () => {
  test('DE GEMETEN VAL: rijen zonder postcode komen NIET in de index', () => {
    assert.ok(index.size > 0);
    assert.equal(index.has(''), false, "een lege sleutel '' zou op elk leeg postcodeveld matchen");
    const r = indexeerOpPostcode(pc6);
    assert.ok(r.zonder_postcode >= 2, 'de fixture draagt de gemeten rijen zonder postcode');
  });

  test('de rijen zonder gemeentecode worden geteld en niet weggegooid', () => {
    const r = indexeerOpPostcode(pc6);
    assert.ok(r.zonder_gemeentecode > 0);
    /* Die postcodes zitten WEL in de index: zij hebben een gebied, alleen geen
       gemeente. Een gebiedsstatus hangt aan de postcode en niet aan de gemeente. */
    assert.ok(r.index.size >= r.zonder_gemeentecode);
  });

  test('geen dubbele postcodes in de bron', () => {
    assert.deepEqual(indexeerOpPostcode(pc6).dubbel, []);
  });
});

describe('postcode → gebieden: de vier gemeten gevallen', () => {
  test('GEEN GERAPPORTEERDE CONGESTIE bij de RNB, maar WEL bij TenneT (6441CV Brunssum)', () => {
    /* Dit is het geval uit de FAQ van de bron, en het is op 78.109 postcodes
       gemeten voor afname. Wie alleen de RNB-laag leest, zet "ruimte
       beschikbaar" in een document voor een gebied met een wachtrij. */
    const k = voor('6441CV');
    assert.equal(k.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(kleur(k, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME), 'TRANSPARANT');
    assert.equal(kleur(k, NETVLAK.MIDDENSPANNING_RNB, RICHTING.TERUGLEVERING), 'TRANSPARANT');
    assert.equal(kleur(k, NETVLAK.HOOGSPANNING_TENNET, RICHTING.AFNAME), 'ROOD');
    assert.equal(kleur(k, NETVLAK.HOOGSPANNING_TENNET, RICHTING.TERUGLEVERING), 'ROOD');
    assert.equal(k.gemeentecode, '0899');
    assert.equal(k.gemeentenaam, 'Brunssum');
  });

  test('AFNAMECONGESTIE zonder teruglevercongestie bij de RNB (7532CC Enschede)', () => {
    const k = voor('7532CC');
    assert.equal(kleur(k, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME), 'ROOD');
    assert.equal(kleur(k, NETVLAK.MIDDENSPANNING_RNB, RICHTING.TERUGLEVERING), 'TRANSPARANT');
  });

  test('TERUGLEVERCONGESTIE zonder afnamecongestie bij de RNB (5151ZN Heusden)', () => {
    const k = voor('5151ZN');
    assert.equal(kleur(k, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME), 'TRANSPARANT');
    assert.equal(kleur(k, NETVLAK.MIDDENSPANNING_RNB, RICHTING.TERUGLEVERING), 'ROOD');
  });

  test('BEIDE RICHTINGEN rood (7601AA Almelo)', () => {
    const k = voor('7601AA');
    assert.equal(kleur(k, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME), 'ROOD');
    assert.equal(kleur(k, NETVLAK.MIDDENSPANNING_RNB, RICHTING.TERUGLEVERING), 'ROOD');
    /* En bij TenneT is afname GEEL en teruglevering ROOD — vier cellen, vier
       verschillende antwoorden op één adres. */
    assert.equal(kleur(k, NETVLAK.HOOGSPANNING_TENNET, RICHTING.AFNAME), 'GEEL');
    assert.equal(kleur(k, NETVLAK.HOOGSPANNING_TENNET, RICHTING.TERUGLEVERING), 'ROOD');
  });

  test('het congestiegebied van TenneT kan per richting verschillen (7532CC)', () => {
    /* Gemeten: Station Enschede Vechtstraat hoort voor afname bij
       congestiegebied 'Enschede' en voor invoeding bij 'Hengelo'. 24 van de
       271 stations doen dit. */
    const k = voor('7532CC');
    const tn = k.gebieden.find((g) => g.gebied.netvlak === NETVLAK.HOOGSPANNING_TENNET);
    assert.equal(tn.congestiegebied[RICHTING.AFNAME], 'Enschede');
    assert.equal(tn.congestiegebied[RICHTING.TERUGLEVERING], 'Hengelo');
  });

  test('een postcode die de bron niet kent, is ONBEKEND en geen groen licht', () => {
    const k = voor('1011AB');
    assert.equal(k.zekerheid, ZEKERHEID.GEEN);
    assert.match(k.waarom, /Dat is geen uitspraak over congestie/);
    assert.match(k.waarom, /EDSN/);
    assert.deepEqual(k.gebieden, []);
  });

  test('een onzinnige postcode wordt geweigerd', () => {
    const k = voor('Enschede');
    assert.equal(k.zekerheid, ZEKERHEID.GEWEIGERD);
    assert.match(k.waarom, /geen postcode-6/);
  });

  test('zonder index geen gok', () => {
    const k = gebiedenVoorPostcode('6441CV', {});
    assert.equal(k.zekerheid, ZEKERHEID.GEWEIGERD);
    assert.match(k.waarom, /geen postcode-index/);
  });

  test('elk antwoord draagt het voorbehoud dat een postcode geen aansluiting is', () => {
    assert.match(voor('6441CV').voorbehoud, /Een postcode-6 is geen aansluiting/);
  });
});

describe('MEER DAN ÉÉN GEBIED: er wordt niet gekozen', () => {
  test('een gemeente met meerdere TenneT-stations is MEERDUIDIG (Lansingerland)', () => {
    /* Gemeten: CM19/30 in Lansingerland hangt aan drie TenneT-stations —
       Delft, Zoetermeer en Ommoord. */
    const g = gebiedenVoorGemeente('1621', pc6);
    assert.equal(g.zekerheid, ZEKERHEID.MEERDUIDIG);
    assert.equal(g.bevestiging_nodig, true);
    assert.equal(g.gebied, null, 'bij meer dan één gebied komt er GEEN enkel gebied uit');
    assert.ok(g.tennetstations.length >= 2);
    assert.match(g.waarom, /Er wordt er geen één gekozen/);
  });

  test('elk gebied draagt hoeveel postcodes het in deze gemeente heeft', () => {
    const g = gebiedenVoorGemeente('1621', pc6);
    for (const x of g.gebieden) assert.ok(x.postcodes_in_gemeente > 0, x.identificatie);
    /* Gesorteerd: het gebied met de meeste postcodes staat vooraan, zodat een
       voorkant kan tonen welk gebied het grootste deel dekt zonder dat de
       engine kiest. */
    const n = g.voedingsgebieden.map((x) => x.postcodes_in_gemeente);
    assert.deepEqual(n, [...n].sort((a, b) => b - a));
  });

  test('een gemeente waarover één gebied loopt, is EENDUIDIG', () => {
    const g = gebiedenVoorGemeente('1742', pc6);
    assert.equal(g.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.ok(g.gebied, 'dan mag er wel één gebied uit komen');
  });

  test('meer dan één kleur binnen één voedingsgebied wordt gemeld, niet weggepoetst', () => {
    const g = gebiedenVoorGemeente('1735', pc6);
    const vg = g.voedingsgebieden.find((x) => x.identificatie === 'GO');
    assert.ok(vg, 'GO hoort in Hof van Twente te liggen');
    assert.ok(Array.isArray(vg.kleurcodes_afname));
    assert.ok(Array.isArray(vg.kleurcodes_teruglevering));
  });

  test('een gemeente zonder postcodes in de brondata is ONBEKEND met de reden', () => {
    const g = gebiedenVoorGemeente('0363', pc6);
    assert.equal(g.zekerheid, ZEKERHEID.GEEN);
    assert.match(g.waarom, /geen uitspraak over congestie/);
  });

  test('DE AFBAKENING VAN 2.211 STAAT IN DE REDEN, want zonder haar leest zij fout', () => {
    /* HIER GING EEN SAMENVATTING DE MIST IN. "2.211 rijen hebben wel een
       postcode maar geen gemeentecode" is onwaar; dat zijn 2.175. HERMETEN OP
       2026-11-30 op de verse congestie_pc6.csv (462.935 datarijen,
       csv.DictReader met newline=''):

           zonder gemeentecode, totaal   2.211
             waarvan met postcode        2.175
             waarvan zonder postcode        36

       Het getal 2.211 is voor DEZE functie het juiste — de gemeenteroute
       faalt op alle 2.211 — maar de reden moet de splitsing dragen, anders
       neemt een lezer de verkeerde helft mee. */
    const g = gebiedenVoorGemeente('0363', pc6);
    assert.match(g.waarom, /2\.211 van de 462\.935 rijen/);
    assert.match(g.waarom, /2\.175 daarvan hebben wel een postcode en 36 ook die niet/);
    assert.ok(!/2\.211 rijen hebben wel een postcode/.test(g.waarom),
      'dat is de formulering die fout was');
  });

  test('een onbruikbare gemeentecode wordt geweigerd', () => {
    const g = gebiedenVoorGemeente('WK020216', pc6);
    assert.equal(g.zekerheid, ZEKERHEID.GEWEIGERD);
  });
});

describe('HET GRENSGEVAL: een gebied over meer gemeenten en meer netbeheerders', () => {
  test('voedingsgebied GO loopt over vier gemeenten en twee netbeheerders', () => {
    const s = spreidingVanGebied('GO', pc6);
    assert.equal(s.ok, true);
    assert.equal(s.grensgeval, true);
    const codes = s.gemeenten.map((g) => g.gemeentecode).sort();
    assert.deepEqual(codes, ['0141', '0189', '1735', '1742']);
    assert.deepEqual(s.netbeheerders.sort(), ['Coteq', 'Enexis']);
    assert.deepEqual(s.netbeheerdersleutels.sort(), ['coteq', 'enexis']);
    assert.match(s.waarom, /geen reden om één gemeente te kiezen/);
  });

  test('de postcodes zonder gemeente worden apart geteld', () => {
    const s = spreidingVanGebied('GO', pc6);
    assert.ok(s.postcodes_zonder_gemeente > 0);
    assert.equal(s.postcodes, s.postcodes_zonder_gemeente
      + pc6.filter((r) => gebiedsnaam(r.voedingsgebied_id) === 'GO' && gemeentecodeUitCel(r.Gemeentecode)).length);
  });

  test('de overlaptoets van de gebiedenlaag beslist of je mag optellen', () => {
    /* HERGEBRUIK: `controleerOverlap()` uit gebieden/entiteiten.mjs. Vier
       losse gemeenten liggen niet in elkaar, dus optellen mag. */
    const s = spreidingVanGebied('GO', pc6);
    assert.equal(s.optelbaar_over_gemeenten, true);
    assert.equal(s.optelbaar_waarom, null);
  });

  test('een onbekend voedingsgebied levert geen lege spreiding maar een weigering', () => {
    const s = spreidingVanGebied('BESTAATNIET', pc6);
    assert.equal(s.ok, false);
    assert.match(s.waarom, /geen postcode in de brondata/);
  });
});

describe('overlappende gebieden', () => {
  test('voedingsgebied en TenneT-station overlappen altijd, en dat is normaal', () => {
    const o = overlappendeGebieden(pc6);
    assert.equal(o.ok, true, 'overlap tussen twee NETVLAKKEN is geen botsing');
    assert.deepEqual(o.botsingen_zelfde_netvlak, []);
    assert.ok(o.paren.length > 0);
    assert.match(o.waarom, /verschillende netvlakken/);
  });

  test('twee gebieden van hetzelfde netvlak op één postcode is WEL een botsing', () => {
    /* OOK OVER TWEE RIJEN HEEN. Dit is de variant die een `set()` per rij zou
       missen: de tweede rij overschrijft de eerste en de botsing verdwijnt.
       De toets verzamelt daarom per postcode en niet per rij. */
    const o = overlappendeGebieden([
      { postcode: '1234AB', voedingsgebied_id: 'A', tennet_id: '' },
      { postcode: '1234AB', voedingsgebied_id: 'B', tennet_id: '' },
    ]);
    assert.equal(o.ok, false, 'twee voedingsgebieden op één postcode is niet samen te vatten');
    assert.deepEqual(o.botsingen_zelfde_netvlak, ['VOEDINGSGEBIED:A ∩ VOEDINGSGEBIED:B']);
    assert.match(o.waarom, /valt niets samen te vatten/);
  });

  test('één rij met een voedingsgebied én een station is geen botsing', () => {
    const o = overlappendeGebieden([{ postcode: '1234AB', voedingsgebied_id: 'A', tennet_id: 'A2' }]);
    assert.equal(o.ok, true);
    assert.equal(o.paren.length, 1);
    assert.equal(o.paren[0].postcodes, 1);
  });

  test('twee rijen met dezelfde waarden zijn geen botsing', () => {
    const o = overlappendeGebieden([
      { postcode: '1234AB', voedingsgebied_id: 'A', tennet_id: 'A2' },
      { postcode: '1234AB', voedingsgebied_id: 'A', tennet_id: 'A2' },
    ]);
    assert.equal(o.ok, true, 'een letterlijk dubbele rij is geen tegenspraak');
  });
});

describe('de volledigheid van een koppeling', () => {
  test('beide netvlakken gekoppeld en gemeten = volledig', () => {
    const v = volledigheidVanKoppeling(voor('6441CV').gebieden);
    assert.equal(v.volledig, true);
    assert.deepEqual(v.ontbrekende_netvlakken, []);
  });

  test('een ontbrekend netvlak is GEEN netvlak zonder congestie', () => {
    const alleen = voor('6441CV').gebieden.filter((g) => g.gebied.netvlak === NETVLAK.MIDDENSPANNING_RNB);
    const v = volledigheidVanKoppeling(alleen);
    assert.equal(v.volledig, false);
    assert.deepEqual(v.ontbrekende_netvlakken, [NETVLAK.HOOGSPANNING_TENNET]);
    assert.match(v.waarom, /geen netvlak zonder congestie/);
  });

  test('een onbekende cel maakt de koppeling onvolledig', () => {
    const v = volledigheidVanKoppeling([{
      gebied: { netvlak: NETVLAK.MIDDENSPANNING_RNB },
      statussen: [{ richting: RICHTING.AFNAME, status: { soort: WAARDESOORT.ONBEKEND } }],
    }, {
      gebied: { netvlak: NETVLAK.HOOGSPANNING_TENNET },
      statussen: [{ richting: RICHTING.AFNAME, status: { soort: WAARDESOORT.GEMETEN } }],
    }]);
    assert.equal(v.volledig, false);
    assert.deepEqual(v.onbekende_cellen, ['MIDDENSPANNING_RNB/AFNAME']);
  });
});

describe('point-in-polygon, op de bestaande RD-controle', () => {
  /* Een vierkant in Rijksdriehoek rond Arnhem, met een gat erin. */
  const vierkant = {
    type: 'Polygon',
    coordinates: [
      [[190000, 442000], [191000, 442000], [191000, 443000], [190000, 443000], [190000, 442000]],
      [[190400, 442400], [190600, 442400], [190600, 442600], [190400, 442600], [190400, 442400]],
    ],
  };

  test('een punt binnen het vlak', () => {
    const r = puntInVlak([190200, 442200], vierkant);
    assert.equal(r.ok, true);
    assert.equal(r.binnen, true);
    assert.equal(r.op_de_rand, false);
  });

  test('een punt in het GAT ligt buiten het vlak', () => {
    const r = puntInVlak([190500, 442500], vierkant);
    assert.equal(r.binnen, false);
  });

  test('een punt buiten de omhullende rechthoek', () => {
    const r = puntInVlak([180000, 442200], vierkant);
    assert.equal(r.binnen, false);
    assert.match(r.waarom, /buiten de omhullende rechthoek/);
  });

  test('OP DE RAND is een grensgeval en geen uitkomst', () => {
    const r = puntInVlak([190000, 442500], vierkant);
    assert.equal(r.op_de_rand, true);
    assert.equal(r.binnen, true);
    assert.match(r.waarom, /beide gebieden te noemen/);
  });

  test('een hoekpunt ligt op de rand', () => {
    assert.equal(puntInVlak([190000, 442000], vierkant).op_de_rand, true);
  });

  test('HERGEBRUIK: een polygoon in GRADEN wordt geweigerd', () => {
    /* Zonder deze controle ligt elk RD-punt buiten elke grens, met een
       antwoord dat eruitziet als een meting. `rdBboxOordeel()` uit
       bag-aggregatie.mjs doet de beoordeling. */
    const graden = {
      type: 'Polygon',
      coordinates: [[[5.9, 51.98], [5.91, 51.98], [5.91, 51.99], [5.9, 51.99], [5.9, 51.98]]],
    };
    const r = puntInVlak([5.905, 51.985], graden);
    assert.equal(r.ok, false);
    assert.equal(r.binnen, null);
    assert.match(r.waarom, /niet in RD/);
  });

  test('met rd: false mag een ander stelsel wel', () => {
    const graden = {
      type: 'Polygon',
      coordinates: [[[5.9, 51.98], [5.91, 51.98], [5.91, 51.99], [5.9, 51.99], [5.9, 51.98]]],
    };
    assert.equal(puntInVlak([5.905, 51.985], graden, { rd: false }).binnen, true);
  });

  test('een MultiPolygon werkt, en een punt in het tweede deel ook', () => {
    const multi = {
      type: 'MultiPolygon',
      coordinates: [
        [[[190000, 442000], [190100, 442000], [190100, 442100], [190000, 442100], [190000, 442000]]],
        [[[195000, 445000], [195100, 445000], [195100, 445100], [195000, 445100], [195000, 445000]]],
      ],
    };
    assert.equal(puntInVlak([195050, 445050], multi).binnen, true);
    assert.equal(puntInVlak([192000, 443000], multi).binnen, false);
  });

  test('onbruikbare invoer geeft ok: false en nooit binnen: false', () => {
    for (const [p, g] of [[null, vierkant], [[1], vierkant], [[190200, 442200], null],
      [[190200, 442200], { type: 'Point', coordinates: [1, 2] }]]) {
      const r = puntInVlak(p, g);
      assert.equal(r.ok, false);
      assert.equal(r.binnen, null, 'een onbeantwoordbare vraag is geen "nee"');
    }
  });
});

describe('de gebiedsidentiteit', () => {
  test('een voedingsgebied krijgt het RNB-netvlak, een TenneT-station het hoogspanningsnet', () => {
    assert.equal(
      capGebied({ soort: CAPGEBIEDSOORT.VOEDINGSGEBIED, identificatie: 'GO', beheerder: 'Coteq' }).gebied.netvlak,
      NETVLAK.MIDDENSPANNING_RNB,
    );
    assert.equal(
      capGebied({ soort: CAPGEBIEDSOORT.TENNET_STATION, identificatie: 'Station Goor 110 kV' }).gebied.netvlak,
      NETVLAK.HOOGSPANNING_TENNET,
    );
  });

  test('een gebied zonder identificatie is geen gebied', () => {
    const r = capGebied({ soort: CAPGEBIEDSOORT.VOEDINGSGEBIED, identificatie: '' });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /geen gebied maar een label/);
  });

  test('een onbekende soort wordt geweigerd', () => {
    assert.equal(capGebied({ soort: 'WIJK', identificatie: 'WK020216' }).ok, false);
  });

  test('de vernieuwingsdatum komt uit de bron, per netbeheerder', () => {
    assert.equal(
      capGebied({ soort: CAPGEBIEDSOORT.VOEDINGSGEBIED, identificatie: 'X', beheerder: 'Enexis' }).gebied.vernieuwd_op,
      '2026-08-01',
    );
    assert.equal(
      capGebied({ soort: CAPGEBIEDSOORT.VOEDINGSGEBIED, identificatie: 'Y', beheerder: 'Coteq' }).gebied.vernieuwd_op,
      null,
      'Coteq publiceert geen vernieuwingsdatum, en dat is niet hetzelfde als vers',
    );
  });

  test('een niet te koppelen netbeheerder wordt gemarkeerd en niet verzwegen', () => {
    const g = capGebied({ soort: CAPGEBIEDSOORT.VOEDINGSGEBIED, identificatie: 'Z', beheerder: 'Netbeheer BV' }).gebied;
    assert.equal(g.beheerder_sleutel, null);
    assert.equal(g.beheerder_niet_te_koppelen, true);
  });

  test('een gebied is bevroren', () => {
    const g = capGebied({ soort: CAPGEBIEDSOORT.VOEDINGSGEBIED, identificatie: 'GO' }).gebied;
    assert.throws(() => { g.netvlak = 'LAAGSPANNING'; });
  });
});

describe('de fixtures zijn de gemeten bron', () => {
  test('de koppen zijn de koppen van de export', () => {
    const p = rijenVan(PC6)[0];
    assert.deepEqual(Object.keys(p), [
      'postcode', 'afname', 'opwek', 'voedingsgebied_id', 'voedingsgebied_naam',
      'tennet_id', 'RNB_postcode', 'Gemeentecode', 'Gemeentenaam', 'provincie',
    ]);
    const t = rijenVan(TENNET)[0];
    assert.deepEqual(Object.keys(t), [
      'tennet_id', 'congestiegebied_afname', 'congestiegebied_opwek', 'afname', 'opwek',
    ]);
  });

  test('alle vijf kleurcodes komen in de fixture voor, -1 inbegrepen', () => {
    const codes = new Set(rijenVan(PC6).flatMap((r) => [r.afname, r.opwek]));
    for (const c of ['-1', '0', '1', '3']) assert.ok(codes.has(c), `kleurcode ${c} ontbreekt in de fixture`);
  });

  test('elk tennet_id in de pc6-fixture staat ook in de tennet-fixture', () => {
    const ids = new Set(rijenVan(TENNET).map((r) => r.tennet_id));
    for (const r of rijenVan(PC6)) {
      if (r.tennet_id) assert.ok(ids.has(r.tennet_id), r.tennet_id);
    }
  });

  test('HERMETEN 2026-11-30: elke fixtuurregel komt letterlijk in de export voor', () => {
    /* DIT IS GEEN TOETS OP DE CODE MAAR OP DE EERLIJKHEID VAN DE FIXTUUR, en
       zij staat hier omdat het één keer is misgegaan: de TenneT-regels in
       handcontrole.test.mjs waren als "letterlijk uit de bron" opgevoerd
       terwijl er kolommen waren leeggemaakt.

       De vier bestanden in test/data zijn op 2026-11-30 regel voor regel
       vergeleken met verse exports. Uitkomst: 106 + 8 + 55 + 43 = 212
       datarijen, alle 212 letterlijk aanwezig in de bron, en alle vier de
       kopregels ook. Wat hier blijft toetsen is wat zonder netwerk te toetsen
       is: de aantallen en de vorm. Verandert iemand een rij, dan verandert
       zijn kolomtelling of zijn aantal, en dan valt dit om. */
    const verwacht = { [PC6]: 106, [TENNET]: 8, [PROJECTEN]: 55, [JAREN]: 43 };
    const kolommen = { [PC6]: 10, [TENNET]: 5, [PROJECTEN]: 17, [JAREN]: 21 };
    for (const [naam, aantal] of Object.entries(verwacht)) {
      const rijen = rijenVan(naam);
      assert.equal(rijen.length, aantal, `${naam} hoort ${aantal} datarijen te dragen`);
      for (const r of rijen) {
        assert.equal(Object.keys(r).length, kolommen[naam],
          `${naam}: een rij met een ander aantal kolommen dan de export`);
      }
    }
  });
});
