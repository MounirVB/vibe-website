/* ============================================================================
   NETBEHEERDER INTELLIGENCE — TESTS
   ----------------------------------------------------------------------------
   Deze toetsen zijn overwegend NEGATIEF, en dat is de hele bedoeling. Een
   register vol plausibele maar ongemeten regels haalt elke positieve toets:
   het is immers goed gevuld. Wat een register kapot maakt, is een vorm die
   BESCHIKBAAR heet zonder bron, een landelijke regeling die als lokale
   beschikbaarheid uit de module komt, of een netbeheerder die wij hebben
   bedacht. Daarop toetsen wij hier, met kunstmatige registers die die fout
   bevatten — zodat ook bewezen is dat de poort er iets van vindt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  VORMSTATUS, GEOSOORT, GELDIGHEID, LANDELIJKE_NETBEHEERDER,
  MAX_OPHAALDAGEN, MAX_BRONDAGEN,
  laadRegister, laadBewijsregister, laadGemeenten,
  netbeheerderVoor, netbeheerderUitRegister, sleutelVoorLabel, provincieVoor,
  transportvormenVoor, transportvormenVoorGemeente,
  geldtHier, isVerouderd, verouderdWaarom,
  gegevensNogAanTeLeveren, gegevensNogAanTeLeverenVoor,
  toetsRegister, tellingPerStatus, normaliseerGemeentecode,
  VORMENPAD, BEWIJSPAD,
} from '../netbeheerder-intelligence.mjs';

const REGISTER = laadRegister();
const BEWIJS = laadBewijsregister();
const GEMEENTEN = laadGemeenten();
const NU = REGISTER.actualiteitsdatum;

/** Een gemeentecode opzoeken op naam, zodat de toetsen leesbaar blijven. */
function gemeente(naam) {
  const g = GEMEENTEN.find((x) => x.naam === naam);
  assert.ok(g, `gemeente '${naam}' bestaat niet in data/geo/gemeenten.json`);
  return g.gemeentecode;
}

/** Een minimaal geldig register, als basis voor de negatieve toetsen. */
function kunstRegister({ netbeheerders, transportvormen } = {}) {
  return {
    versie: 'test',
    actualiteitsdatum: NU,
    netbeheerders: netbeheerders || [{
      sleutel: 'liander',
      naam: 'Liander N.V',
      register_label: 'Liander',
      soort: 'regionaal',
      werkgebied: { bron: 'data/bewijs/netbeheerders.json', veld: 'per_gemeente', label: 'Liander' },
      informatiebronnen: [{ wat: 'proef', url: 'https://example.invalid/x', opgehaald: NU, http_status: 200 }],
      actualiteitsdatum: NU,
    }],
    transportvormen: transportvormen || [],
  };
}

/** Een geldige vorm, die elke toets haalt — als vertrekpunt om te slopen. */
function kunstVorm(overschrijving = {}) {
  return {
    sleutel: 'proefvorm',
    naam: 'Proefvorm',
    familie: 'proef',
    soort: 'regulier',
    landelijk: false,
    netbeheerders: ['liander'],
    aanvraagbaar: true,
    geografische_beschikbaarheid: { soort: GEOSOORT.VERZORGINGSGEBIED, provincies: [], gemeenten: [] },
    doelgroep: 'proef',
    voorwaarden: ['Liander: een gemeten voorwaarde.'],
    status: VORMSTATUS.VOORWAARDELIJK,
    status_reden: 'proef',
    bron: { url: 'https://example.invalid/vorm', opgehaald: NU, http_status: 200 },
    geldig_tot: null,
    geldig_tot_reden: 'geen einddatum op de pagina',
    benodigde_gegevens: ['Het EAN-nummer van de aansluiting'],
    ...overschrijving,
  };
}

/* ========================================================================== */

describe('het echte register komt door zijn eigen poort', () => {
  test('toetsRegister() geeft geen enkele bevinding', () => {
    const u = toetsRegister();
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen, null, 1));
  });

  test('het register is JSON met de vier verplichte kopvelden', () => {
    const ruw = readFileSync(VORMENPAD, 'utf8');
    const r = JSON.parse(ruw);
    for (const veld of ['versie', 'actualiteitsdatum', 'netbeheerders', 'transportvormen']) {
      assert.ok(r[veld], `het register mist '${veld}'`);
    }
    assert.ok(r.netbeheerders.length >= 7, 'minder dan zeven netbeheerders');
    assert.ok(r.transportvormen.length > 0, 'geen enkele transportvorm');
  });

  test('alle zes regionale netbeheerders uit het bewijsregister staan erin, plus TenneT', () => {
    const labels = new Set((BEWIJS.netbeheerders || []).map((n) => n.label));
    const inRegister = new Set(REGISTER.netbeheerders.map((n) => n.register_label).filter(Boolean));
    for (const l of labels) {
      assert.ok(inRegister.has(l), `netbeheerder '${l}' uit het bewijsregister ontbreekt in het transportvormenregister`);
    }
    assert.ok(
      REGISTER.netbeheerders.some((n) => n.sleutel === LANDELIJKE_NETBEHEERDER && n.soort === 'landelijk'),
      'TenneT ontbreekt of staat niet als landelijk',
    );
  });
});

/* ------------------------------------------------------------------ poort N1 */

describe('N1 · elke netbeheerdersleutel komt voor in het bewijsregister of is TenneT', () => {
  test('in het echte register geldt dat voor elke sleutel', () => {
    const bekend = new Set((BEWIJS.netbeheerders || []).map((n) => String(n.label).toLowerCase()));
    for (const n of REGISTER.netbeheerders) {
      if (n.sleutel === LANDELIJKE_NETBEHEERDER) continue;
      assert.ok(
        n.register_label && bekend.has(String(n.register_label).toLowerCase()),
        `'${n.sleutel}' verwijst naar label '${n.register_label}', dat niet in data/bewijs/netbeheerders.json staat`,
      );
    }
  });

  test('een verzonnen netbeheerder wordt afgekeurd', () => {
    const reg = kunstRegister({
      netbeheerders: [{
        sleutel: 'noordnet',
        naam: 'NoordNet Netbeheer B.V.',
        register_label: 'NoordNet',
        soort: 'regionaal',
        werkgebied: { bron: 'data/bewijs/netbeheerders.json', veld: 'per_gemeente', label: 'NoordNet' },
        informatiebronnen: [{ wat: 'proef', url: 'https://example.invalid/n', opgehaald: NU, http_status: 200 }],
      }],
    });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.equal(u.ok, false);
    const b = u.bevindingen.find((x) => x.code === 'N1');
    assert.ok(b, 'N1 vuurde niet');
    assert.match(b.waarom, /NoordNet/);
  });

  test('TenneT mag ZONDER label in het bewijsregister bestaan', () => {
    const reg = kunstRegister({
      netbeheerders: [{
        sleutel: LANDELIJKE_NETBEHEERDER,
        naam: 'TenneT TSO B.V.',
        register_label: null,
        soort: 'landelijk',
        werkgebied: { bron: null, veld: null, label: null },
        informatiebronnen: [{ wat: 'landingspagina', url: 'https://www.tennet.eu/nl', opgehaald: NU, http_status: 403 }],
      }],
    });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('een netbeheerder zonder informatiebron met URL, datum en HTTP-status wordt afgekeurd', () => {
    const basis = kunstRegister().netbeheerders[0];
    for (const kapot of [
      [{ wat: 'x', opgehaald: NU, http_status: 200 }],
      [{ wat: 'x', url: 'https://example.invalid/x', http_status: 200 }],
      [{ wat: 'x', url: 'https://example.invalid/x', opgehaald: NU }],
      [],
    ]) {
      const u = toetsRegister({
        register: kunstRegister({ netbeheerders: [{ ...basis, informatiebronnen: kapot }] }),
        bewijs: BEWIJS,
      });
      assert.ok(u.bevindingen.some((x) => x.code === 'N2'), `N2 vuurde niet op ${JSON.stringify(kapot)}`);
    }
  });
});

/* ------------------------------------------------------------------ poort V1 */

describe('V1 · elke vorm met status BESCHIKBAAR draagt een bron met URL en ophaaldatum', () => {
  test('in het echte register geldt dat voor elke BESCHIKBAAR-vorm', () => {
    const beschikbaar = REGISTER.transportvormen.filter((v) => v.status === VORMSTATUS.BESCHIKBAAR);
    assert.ok(beschikbaar.length > 0, 'geen enkele BESCHIKBAAR-vorm: dan toetst deze test niets');
    for (const v of beschikbaar) {
      assert.ok(v.bron?.url, `'${v.sleutel}' staat op BESCHIKBAAR zonder bron-URL`);
      assert.match(v.bron.opgehaald || '', /^\d{4}-\d{2}-\d{2}$/, `'${v.sleutel}' staat op BESCHIKBAAR zonder ophaaldatum`);
      assert.equal(typeof v.bron.http_status, 'number', `'${v.sleutel}' staat op BESCHIKBAAR zonder HTTP-status`);
    }
  });

  test('BESCHIKBAAR zonder bron-URL wordt afgekeurd', () => {
    const reg = kunstRegister({
      transportvormen: [kunstVorm({ status: VORMSTATUS.BESCHIKBAAR, bron: { opgehaald: NU, http_status: 200 } })],
    });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'V1' && /bron-URL/.test(x.waarom)), JSON.stringify(u.bevindingen));
  });

  test('BESCHIKBAAR zonder ophaaldatum wordt afgekeurd', () => {
    const reg = kunstRegister({
      transportvormen: [kunstVorm({ status: VORMSTATUS.BESCHIKBAAR, bron: { url: 'https://example.invalid/v', http_status: 200 } })],
    });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.ok(u.bevindingen.some((x) => x.code === 'V1' && /ophaaldatum/.test(x.waarom)));
  });

  test('BESCHIKBAAR met een ophaaldatum in een andere vorm wordt afgekeurd', () => {
    /* '30-11-2026' is lexicografisch groter dan '2026-12-31'; zo'n datum zou
       elke vergelijking stil verkeerd maken. Weigeren, niet interpreteren. */
    const reg = kunstRegister({
      transportvormen: [kunstVorm({
        status: VORMSTATUS.BESCHIKBAAR,
        bron: { url: 'https://example.invalid/v', opgehaald: '30-11-2026', http_status: 200 },
      })],
    });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.ok(u.bevindingen.some((x) => x.code === 'V1'));
  });
});

/* ------------------------------------------------------------------ poort V3 */

describe('V3 · een vorm zonder gemeten voorwaarden staat op ONBEKEND en niet op BESCHIKBAAR', () => {
  test('in het echte register staat geen voorwaardeloze vorm op BESCHIKBAAR of VOORWAARDELIJK', () => {
    const zonder = REGISTER.transportvormen.filter(
      (v) => !(Array.isArray(v.voorwaarden) && v.voorwaarden.filter((x) => String(x || '').trim()).length),
    );
    assert.ok(zonder.length > 0, 'geen enkele vorm zonder voorwaarden: dan toetst deze test niets');
    for (const v of zonder) {
      assert.notEqual(v.status, VORMSTATUS.BESCHIKBAAR, `'${v.sleutel}' heeft geen voorwaarden maar staat op BESCHIKBAAR`);
      assert.notEqual(v.status, VORMSTATUS.VOORWAARDELIJK, `'${v.sleutel}' heeft geen voorwaarden maar staat op VOORWAARDELIJK`);
    }
  });

  test('het register kent minstens één vorm die juist daarom op ONBEKEND staat', () => {
    const onbekend = REGISTER.transportvormen.filter(
      (v) => v.status === VORMSTATUS.ONBEKEND
        && !(Array.isArray(v.voorwaarden) && v.voorwaarden.length),
    );
    assert.ok(onbekend.length > 0, 'er is geen enkele ONBEKEND-vorm zonder voorwaarden');
    for (const v of onbekend) {
      assert.ok(String(v.status_reden || '').trim(), `'${v.sleutel}' staat op ONBEKEND zonder reden`);
    }
  });

  test('geen voorwaarden met status BESCHIKBAAR wordt afgekeurd', () => {
    const reg = kunstRegister({ transportvormen: [kunstVorm({ status: VORMSTATUS.BESCHIKBAAR, voorwaarden: [] })] });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'V3'), JSON.stringify(u.bevindingen));
  });

  test('geen voorwaarden met status VOORWAARDELIJK wordt óók afgekeurd', () => {
    const reg = kunstRegister({ transportvormen: [kunstVorm({ status: VORMSTATUS.VOORWAARDELIJK, voorwaarden: [] })] });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.ok(u.bevindingen.some((x) => x.code === 'V3'));
  });

  test('een lijst met alleen witregels telt niet als voorwaarde', () => {
    const reg = kunstRegister({ transportvormen: [kunstVorm({ status: VORMSTATUS.VOORWAARDELIJK, voorwaarden: ['', '   ', null] })] });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.ok(u.bevindingen.some((x) => x.code === 'V3'));
  });

  test('geen voorwaarden met status ONBEKEND of AANGEKONDIGD mag wel', () => {
    for (const status of [VORMSTATUS.ONBEKEND, VORMSTATUS.AANGEKONDIGD, VORMSTATUS.NIET_BESCHIKBAAR]) {
      const reg = kunstRegister({
        transportvormen: [kunstVorm({ status, voorwaarden: [], aanvraagbaar: false, benodigde_gegevens: [] })],
      });
      const u = toetsRegister({ register: reg, bewijs: BEWIJS });
      assert.equal(u.ok, true, `status ${status} zonder voorwaarden werd afgekeurd: ${JSON.stringify(u.bevindingen)}`);
    }
  });
});

/* ------------------------------------------------------------------ poort V5 */

describe('V5 · een lege geldigheidsdatum vraagt een reden', () => {
  test('in het echte register draagt elke vorm zonder geldig_tot een geldig_tot_reden', () => {
    for (const v of REGISTER.transportvormen) {
      if (!v.geldig_tot) {
        assert.ok(String(v.geldig_tot_reden || '').trim(), `'${v.sleutel}' heeft geen geldig_tot en geen reden`);
      }
    }
  });

  test('geldig_tot null zonder reden wordt afgekeurd', () => {
    const reg = kunstRegister({ transportvormen: [kunstVorm({ geldig_tot: null, geldig_tot_reden: null })] });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.ok(u.bevindingen.some((x) => x.code === 'V5'));
  });
});

/* -------------------------------------------------- landelijk versus lokaal */

describe('een landelijke regeling komt NIET als lokale beschikbaarheid uit transportvormenVoor()', () => {
  const sleutels = ['liander', 'enexis', 'stedin', 'westland_infra', 'coteq', 'rendo', 'tennet'];

  test('geen enkele netbeheerder krijgt een landelijke vorm in lokaal, mogelijk of uitgesloten', () => {
    for (const s of sleutels) {
      const r = transportvormenVoor(s, { gemeentecode: gemeente('Leeuwarden'), nu: NU });
      for (const bak of ['lokaal', 'mogelijk', 'uitgesloten']) {
        const fout = r[bak].filter((v) => v.landelijk === true);
        assert.equal(fout.length, 0, `'${s}': ${fout.map((v) => v.sleutel).join(', ')} is landelijk maar staat in ${bak}`);
      }
    }
  });

  test('de landelijke vormen staan compleet in hun eigen lijst, elk met landelijk === true', () => {
    const r = transportvormenVoor('liander', { gemeentecode: gemeente('Leeuwarden'), nu: NU });
    const verwacht = REGISTER.transportvormen.filter((v) => v.landelijk === true).map((v) => v.sleutel).sort();
    assert.deepEqual(r.landelijk.map((v) => v.sleutel).sort(), verwacht);
    assert.ok(verwacht.length > 0, 'het register kent geen landelijke vorm: dan toetst deze test niets');
    for (const v of r.landelijk) {
      assert.equal(v.landelijk, true);
      assert.equal(typeof v.geldt_hier, 'string');
    }
  });

  test('elke landelijke vorm in het register draagt netbeheerders === "landelijk"', () => {
    for (const v of REGISTER.transportvormen.filter((x) => x.landelijk === true)) {
      assert.equal(v.netbeheerders, 'landelijk', `'${v.sleutel}' is landelijk maar draagt een netbeheerderlijst`);
    }
  });

  test('een landelijke vorm die ALSNOG netbeheerders opsomt, wordt afgekeurd EN blijft uit lokaal', () => {
    const smokkel = kunstVorm({
      sleutel: 'smokkelvorm', landelijk: true, netbeheerders: ['liander'],
      geografische_beschikbaarheid: { soort: GEOSOORT.LANDELIJK, provincies: [], gemeenten: [] },
    });
    const reg = kunstRegister({ transportvormen: [smokkel] });

    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'V2'), JSON.stringify(u.bevindingen));

    const r = transportvormenVoor('liander', { register: reg, gemeentecode: gemeente('Leeuwarden'), nu: NU });
    assert.equal(r.lokaal.length, 0, 'de landelijke vorm lekte naar lokaal');
    assert.equal(r.mogelijk.length, 0, 'de landelijke vorm lekte naar mogelijk');
    assert.deepEqual(r.landelijk.map((v) => v.sleutel), ['smokkelvorm']);
  });

  test('zonder netbeheerdersleutel komen er alleen landelijke vormen terug, met een waarschuwing', () => {
    const r = transportvormenVoor(null, { gemeentecode: gemeente('Leeuwarden'), nu: NU });
    assert.equal(r.lokaal.length, 0);
    assert.equal(r.mogelijk.length, 0);
    assert.ok(r.landelijk.length > 0);
    assert.ok(r.waarschuwingen.some((w) => /landelijk/i.test(w)), JSON.stringify(r.waarschuwingen));
  });

  test('een landelijke vorm zegt het zelf ook in haar geldt_hier_waarom', () => {
    const r = transportvormenVoor('liander', { gemeentecode: gemeente('Leeuwarden'), nu: NU });
    for (const v of r.landelijk) {
      assert.match(v.geldt_hier_waarom, /landelijk/i, `'${v.sleutel}' legt niet uit dat het landelijk is`);
    }
  });
});

/* ------------------------------------------------------- het gebied toetsen */

describe('alleen vormen die hier aantoonbaar gelden komen in lokaal', () => {
  test('Blokstroom van Liander geldt in Friesland (provincie-alias Fryslân)', () => {
    const r = transportvormenVoor('liander', { gemeentecode: gemeente('Leeuwarden'), nu: NU });
    const v = r.lokaal.find((x) => x.sleutel === 'blokstroom_liander');
    assert.ok(v, `blokstroom_liander staat niet in lokaal: ${r.lokaal.map((x) => x.sleutel).join(', ')}`);
    assert.equal(v.geldt_hier, GELDIGHEID.AANTOONBAAR);
    assert.match(v.geldt_hier_waarom, /provincie/i);
  });

  test('Blokstroom van Liander geldt in de Noordoostpolder, op gemeentecode', () => {
    const r = transportvormenVoor('liander', { gemeentecode: gemeente('Noordoostpolder'), nu: NU });
    const v = r.lokaal.find((x) => x.sleutel === 'blokstroom_liander');
    assert.ok(v, 'de expliciet genoemde gemeente viel weg');
    assert.match(v.geldt_hier_waarom, /0171/);
  });

  test('Blokstroom van Liander is in Amsterdam UITGESLOTEN, niet "mogelijk"', () => {
    const r = transportvormenVoor('liander', { gemeentecode: gemeente('Amsterdam'), nu: NU });
    assert.equal(r.lokaal.some((x) => x.sleutel === 'blokstroom_liander'), false);
    assert.equal(r.mogelijk.some((x) => x.sleutel === 'blokstroom_liander'), false);
    const v = r.uitgesloten.find((x) => x.sleutel === 'blokstroom_liander');
    assert.ok(v, 'blokstroom_liander hoort in Amsterdam bij uitgesloten');
    assert.equal(v.geldt_hier, GELDIGHEID.UITGESLOTEN);
  });

  test('Blokstroom van Stedin geldt in Zeeland, Zuid-Holland en Utrecht, en niet daarbuiten', () => {
    for (const naam of ['Middelburg', 'Rotterdam', 'Utrecht']) {
      const r = transportvormenVoor('stedin', { gemeentecode: gemeente(naam), nu: NU });
      assert.ok(r.lokaal.some((x) => x.sleutel === 'blokstroom_stedin'), `blokstroom_stedin ontbreekt in ${naam}`);
    }
    /* Stedin bedient ook gemeenten in Gelderland en Noord-Holland; daar noemt
       Stedin geen Blokstroom. */
    const buiten = GEMEENTEN.find((g) => ['Gelderland', 'Noord-Holland'].includes(g.provincie)
      && (BEWIJS.per_gemeente[g.gemeentecode] || {}).netbeheerder === 'Stedin');
    assert.ok(buiten, 'geen Stedin-gemeente buiten de drie provincies gevonden');
    const r = transportvormenVoor('stedin', { gemeentecode: buiten.gemeentecode, nu: NU });
    assert.equal(r.lokaal.some((x) => x.sleutel === 'blokstroom_stedin'), false,
      `blokstroom_stedin werd in ${buiten.naam} (${buiten.provincie}) als lokaal gepresenteerd`);
    assert.ok(r.uitgesloten.some((x) => x.sleutel === 'blokstroom_stedin'));
  });

  test('een vorm die per transformatorstation wordt beslist, is NIET te bepalen en dus niet lokaal', () => {
    const r = transportvormenVoor('enexis', { gemeentecode: gemeente('Eindhoven'), nu: NU });
    const v = r.mogelijk.find((x) => x.sleutel === 'blokstroom_afname_enexis');
    assert.ok(v, 'blokstroom_afname_enexis hoort bij mogelijk, niet bij lokaal');
    assert.equal(v.geldt_hier, GELDIGHEID.NIET_TE_BEPALEN);
    assert.match(v.geldt_hier_waarom, /station/i);
    assert.equal(r.lokaal.some((x) => x.sleutel === 'blokstroom_afname_enexis'), false);
  });

  test('een vorm die alleen in een congestiegebied geldt, is nooit "lokaal aantoonbaar"', () => {
    const r = transportvormenVoor('liander', { gemeentecode: gemeente('Amsterdam'), nu: NU });
    const congestie = REGISTER.transportvormen.filter(
      (v) => v.geografische_beschikbaarheid?.soort === GEOSOORT.ALLEEN_CONGESTIEGEBIED
        && Array.isArray(v.netbeheerders) && v.netbeheerders.includes('liander'),
    );
    assert.ok(congestie.length > 0, 'geen congestiegebonden Liander-vorm: dan toetst deze test niets');
    for (const v of congestie) {
      assert.equal(r.lokaal.some((x) => x.sleutel === v.sleutel), false, `'${v.sleutel}' werd als lokaal gepresenteerd`);
      assert.ok(r.mogelijk.some((x) => x.sleutel === v.sleutel), `'${v.sleutel}' ontbreekt bij mogelijk`);
    }
  });

  test('een vorm met status NIET_BESCHIKBAAR komt nooit in lokaal of mogelijk', () => {
    const r = transportvormenVoor('enexis', { gemeentecode: gemeente('Eindhoven'), nu: NU });
    for (const v of REGISTER.transportvormen.filter((x) => x.status === VORMSTATUS.NIET_BESCHIKBAAR
      && Array.isArray(x.netbeheerders) && x.netbeheerders.includes('enexis'))) {
      assert.ok(r.uitgesloten.some((x) => x.sleutel === v.sleutel), `'${v.sleutel}' hoort bij uitgesloten`);
      assert.equal(r.lokaal.some((x) => x.sleutel === v.sleutel), false);
      assert.equal(r.mogelijk.some((x) => x.sleutel === v.sleutel), false);
    }
  });

  test('zonder gemeentecode is geen enkele vorm aantoonbaar lokaal', () => {
    const r = transportvormenVoor('liander', { nu: NU });
    assert.equal(r.lokaal.length, 0);
    assert.ok(r.mogelijk.length > 0);
    for (const v of r.mogelijk) assert.match(v.geldt_hier_waarom, /gemeentecode/i);
  });

  test('geldtHier weigert te raden bij een onbekende geo-soort', () => {
    const u = geldtHier(kunstVorm({ geografische_beschikbaarheid: { soort: 'VERZONNEN' } }), { gemeentecode: '0080' });
    assert.equal(u.geldigheid, GELDIGHEID.NIET_TE_BEPALEN);
  });
});

/* -------------------------------------------------- de bestaande afleiding */

describe('netbeheerderVoor() leunt op de afleiding die er al is', () => {
  test('Leeuwarden levert Liander, met de zekerheidsklasse uit het bewijsregister', () => {
    const r = netbeheerderVoor(gemeente('Leeuwarden'));
    assert.equal(r.status, 'GEMETEN');
    assert.equal(r.sleutel, 'liander');
    assert.equal(r.waarde.netbeheerder, 'Liander');
    assert.equal(r.zekerheid, 'EENDUIDIG');
    assert.equal(r.mag_als_de_netbeheerder_worden_genoemd, true);
    /* Het voorbehoud uit bronnen.mjs moet meereizen; dat mag deze laag niet kwijtraken. */
    assert.match(r.voorbehoud || '', /meer dan één netbeheerder/);
  });

  test('bij zekerheid VERDEELD mag GEEN netbeheerder als DE netbeheerder worden genoemd', () => {
    const verdeeld = Object.entries(BEWIJS.per_gemeente).find(([, rec]) => rec.zekerheid === 'VERDEELD');
    assert.ok(verdeeld, 'het bewijsregister kent geen VERDEELDE gemeente');
    const [code] = verdeeld;
    const r = netbeheerderVoor(code);
    assert.equal(r.sleutel, null);
    assert.equal(r.mag_als_de_netbeheerder_worden_genoemd, false);
    assert.match(r.waarom_niet_genoemd, /VERDEELD/);
    /* En dan is er dus ook geen lokale lijst. */
    const t = transportvormenVoorGemeente(code, { nu: NU });
    assert.equal(t.lokaal.length, 0);
    assert.equal(t.mogelijk.length, 0);
    assert.ok(t.waarschuwingen.length > 0);
  });

  test('een gemeentecode die het bewijsregister niet kent, levert ONBEKEND en geen lege lijst-als-feit', () => {
    const r = netbeheerderVoor('9999');
    assert.equal(r.status, 'ONBEKEND');
    assert.equal(r.sleutel, null);
    assert.match(r.waarom, /9999/);
    const t = transportvormenVoorGemeente('9999', { nu: NU });
    assert.equal(t.lokaal.length, 0);
    assert.ok(t.waarschuwingen.length > 0);
  });

  test('alle netbeheerders die een gemeente raken komen mee, niet alleen de grootste', () => {
    const gesplitst = Object.entries(BEWIJS.per_gemeente)
      .find(([, rec]) => (rec.verdeling || []).length > 1);
    assert.ok(gesplitst, 'geen gesplitste gemeente in het bewijsregister');
    const [code, rec] = gesplitst;
    const r = netbeheerderVoor(code);
    assert.equal(r.sleutels.length, rec.verdeling.length,
      `${code}: ${r.sleutels.length} sleutels bij ${rec.verdeling.length} netbeheerders in de verdeling`);
  });

  test('sleutelVoorLabel brengt de labels uit het bewijsregister naar onze sleutels', () => {
    const paren = [
      ['Liander', 'liander'],
      ['Enexis', 'enexis'],
      ['Stedin', 'stedin'],
      ['Westland Infra', 'westland_infra'],
      ['Coteq', 'coteq'],
      ['Rendo', 'rendo'],
    ];
    for (const [label, sleutel] of paren) {
      assert.equal(sleutelVoorLabel(label), sleutel, `label '${label}'`);
    }
    assert.equal(sleutelVoorLabel('NoordNet'), null);
    assert.equal(sleutelVoorLabel(null), null);
  });

  test('normaliseerGemeentecode vult voorloopnullen aan, zoals de registers ze schrijven', () => {
    assert.equal(normaliseerGemeentecode(80), '0080');
    assert.equal(normaliseerGemeentecode('80'), '0080');
    assert.equal(normaliseerGemeentecode('0080'), '0080');
    assert.equal(normaliseerGemeentecode(''), null);
    assert.equal(normaliseerGemeentecode(null), null);
  });

  test('provincieVoor leest de provincie uit de bestaande gemeentelijst', () => {
    assert.equal(provincieVoor(gemeente('Leeuwarden')), 'Fryslân');
    assert.equal(provincieVoor(gemeente('Rotterdam')), 'Zuid-Holland');
    assert.equal(provincieVoor('9999'), null);
  });
});

/* ------------------------------------------------------------ isVerouderd() */

describe('isVerouderd()', () => {
  test('een verstreken geldigheidsdatum levert true', () => {
    const v = kunstVorm({ geldig_tot: '2026-12-31', geldig_tot_reden: null });
    assert.equal(isVerouderd(v, { nu: '2027-01-01' }), true);
    const redenen = verouderdWaarom(v, { nu: '2027-01-01' });
    assert.ok(redenen.some((r) => r.code === 'VERSTREKEN_GELDIGHEID'), JSON.stringify(redenen));
  });

  test('dezelfde vorm is op de dag zelf nog NIET verouderd', () => {
    const v = kunstVorm({ geldig_tot: '2026-12-31', geldig_tot_reden: null });
    assert.equal(isVerouderd(v, { nu: '2026-12-31' }), false);
  });

  test('de echte vorm met een einddatum (Westland Infra) is na die datum verouderd', () => {
    const met = REGISTER.transportvormen.filter((v) => v.geldig_tot);
    assert.ok(met.length > 0, 'geen enkele vorm met een geldig_tot: dan toetst deze test niets');
    for (const v of met) {
      assert.equal(isVerouderd(v, { nu: v.geldig_tot }), false, `'${v.sleutel}' was op de einddatum al verouderd`);
      const dagErna = new Date(Date.parse(`${v.geldig_tot}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
      assert.equal(isVerouderd(v, { nu: dagErna }), true, `'${v.sleutel}' is een dag na ${v.geldig_tot} niet verouderd`);
    }
  });

  test('een te oude meting levert true, ook zonder einddatum', () => {
    const v = kunstVorm();
    assert.equal(isVerouderd(v, { nu: NU }), false);
    assert.equal(isVerouderd(v, { nu: '2027-12-31' }), true);
    const redenen = verouderdWaarom(v, { nu: '2027-12-31' });
    assert.ok(redenen.some((r) => r.code === 'OUDE_METING'));
  });

  test('een ontbrekende ophaaldatum is zelf al een reden', () => {
    const v = kunstVorm({ bron: { url: 'https://example.invalid/v', http_status: 200 } });
    assert.equal(isVerouderd(v, { nu: NU }), true);
    assert.ok(verouderdWaarom(v, { nu: NU }).some((r) => r.code === 'OUDE_METING'));
  });

  test('een verse meting van een OUDE pagina is ook verouderd', () => {
    /* De Coteq-berichten zijn vandaag opgehaald en toch oude informatie. Zonder
       deze regel zou het register een bericht van april 2025 als actueel
       presenteren. */
    const v = kunstVorm({ bron: { url: 'https://example.invalid/v', opgehaald: NU, http_status: 200, datum_bron: '2025-04-01' } });
    assert.equal(isVerouderd(v, { nu: NU }), true);
    const redenen = verouderdWaarom(v, { nu: NU });
    assert.ok(redenen.some((r) => r.code === 'OUDE_BRON'), JSON.stringify(redenen));
  });

  test('de brondatum van elke echte vorm wordt tegen de drempel gehouden, niet geschat', () => {
    const metBrondatum = REGISTER.transportvormen.filter((v) => v.bron?.datum_bron);
    assert.ok(metBrondatum.length > 0, 'geen enkele vorm met een datum op de bron zelf');
    for (const v of metBrondatum) {
      const dagen = Math.round((Date.parse(`${NU}T00:00:00Z`) - Date.parse(`${v.bron.datum_bron}T00:00:00Z`)) / 86400000);
      if (dagen > MAX_BRONDAGEN) {
        assert.ok(verouderdWaarom(v, { nu: NU }).some((r) => r.code === 'OUDE_BRON'),
          `'${v.sleutel}' is ${dagen} dagen oud maar leest als actueel`);
      } else {
        /* Nog binnen de drempel: dan MOET een strengere drempel hem wel pakken,
           anders wordt de brondatum helemaal niet gewogen. */
        assert.equal(isVerouderd(v, { nu: NU, maxBrondagen: dagen - 1 }), true,
          `'${v.sleutel}' wordt niet op zijn brondatum (${dagen} dagen) getoetst`);
      }
    }
  });

  test('de twee Coteq-berichten uit april 2025 zijn verouderd; het GTO-bericht van december 2025 nog net niet', () => {
    /* Dit is met opzet een harde, meetbare uitspraak: blokstroom_coteq en
       reststroom_coteq staan op een bericht van 1 april 2025 en vallen buiten
       de drempel van een jaar. gto_coteq staat op 17 december 2025 en valt er
       nog net binnen; dat is 348 dagen op de actualiteitsdatum. Zakt die vorm
       straks over de grens, dan valt deze toets om en hoort het register
       opnieuw gemeten te worden. */
    for (const sleutel of ['blokstroom_coteq', 'reststroom_coteq']) {
      const v = REGISTER.transportvormen.find((x) => x.sleutel === sleutel);
      assert.ok(v, `'${sleutel}' ontbreekt in het register`);
      assert.equal(isVerouderd(v, { nu: NU }), true, `'${sleutel}' leest als actueel`);
    }
    const gto = REGISTER.transportvormen.find((x) => x.sleutel === 'gto_coteq');
    assert.ok(gto, 'gto_coteq ontbreekt');
    assert.equal(gto.bron.datum_bron, '2025-12-17');
    assert.equal(isVerouderd(gto, { nu: NU }), false);
    assert.equal(isVerouderd(gto, { nu: '2026-12-18' }), true, 'een jaar na het bericht hoort het verouderd te zijn');
    /* En de vorm zegt zelf al dat zijn eigen venster bijna om is. */
    assert.ok((gto.let_op || []).some((t) => /2026/.test(t)), 'gto_coteq waarschuwt niet dat zijn venster verstrijkt');
  });

  test('een datum in de verkeerde vorm wordt niet geïnterpreteerd maar gemeld', () => {
    const v = kunstVorm({ geldig_tot: '31-12-2026', geldig_tot_reden: null });
    assert.equal(isVerouderd(v, { nu: NU }), true);
    assert.ok(verouderdWaarom(v, { nu: NU }).some((r) => r.code === 'DATUMVORM'));
  });

  test('de drempels zijn te overschrijven', () => {
    const v = kunstVorm();
    assert.equal(isVerouderd(v, { nu: '2027-12-31', maxOphaaldagen: 100000 }), false);
    assert.equal(isVerouderd(v, { nu: NU, maxOphaaldagen: -1 }), true);
    assert.ok(MAX_OPHAALDAGEN > 0 && MAX_BRONDAGEN > 0);
  });

  test('transportvormenVoor() waarschuwt zodra een vorm verouderd is', () => {
    const r = transportvormenVoor('coteq', { gemeentecode: gemeente('Almelo'), nu: NU });
    assert.ok(r.mogelijk.length + r.lokaal.length > 0, 'geen Coteq-vorm gevonden');
    assert.ok(r.waarschuwingen.some((w) => /verouderd/i.test(w)), JSON.stringify(r.waarschuwingen));
  });
});

/* ------------------------------------------- wat moet de klant aanleveren? */

describe('gegevensNogAanTeLeveren()', () => {
  test('zonder aangeleverde gegevens is alles nog nodig', () => {
    const u = gegevensNogAanTeLeverenVoor('blokstroom_liander');
    assert.ok(u.nodig.length > 0);
    assert.equal(u.ontbrekend.length, u.nodig.length);
    assert.equal(u.volledig, false);
    assert.equal(u.niets_gemeten, false);
  });

  test('een aangeleverd gegeven valt af, de rest blijft staan', () => {
    const alles = gegevensNogAanTeLeverenVoor('blokstroom_liander').nodig;
    const u = gegevensNogAanTeLeverenVoor('blokstroom_liander', { aangeleverd: [alles[0]] });
    assert.equal(u.ontbrekend.length, alles.length - 1);
    assert.equal(u.ontbrekend.includes(alles[0]), false);
  });

  test('afwijkende spaties en kapitalen tellen wel mee, een halve tekst niet', () => {
    const alles = gegevensNogAanTeLeverenVoor('blokstroom_liander').nodig;
    const rommelig = `  ${alles[0].toUpperCase().replace(/ /g, '  ')} `;
    assert.equal(gegevensNogAanTeLeverenVoor('blokstroom_liander', { aangeleverd: [rommelig] }).ontbrekend.includes(alles[0]), false);
    /* Een halve tekst mag NIET als aangeleverd tellen. */
    const half = alles[0].slice(0, Math.max(4, Math.floor(alles[0].length / 2)));
    assert.equal(gegevensNogAanTeLeverenVoor('blokstroom_liander', { aangeleverd: [half] }).ontbrekend.includes(alles[0]), true);
  });

  test('alles aangeleverd betekent volledig', () => {
    const alles = gegevensNogAanTeLeverenVoor('blokstroom_liander').nodig;
    const u = gegevensNogAanTeLeverenVoor('blokstroom_liander', { aangeleverd: alles });
    assert.equal(u.volledig, true);
    assert.equal(u.ontbrekend.length, 0);
  });

  test('een leeg lijstje leest NIET als "u hoeft niets aan te leveren"', () => {
    const u = gegevensNogAanTeLeveren(kunstVorm({ benodigde_gegevens: [], status_reden: 'niet gemeten' }));
    assert.equal(u.volledig, true);
    assert.equal(u.niets_gemeten, true);
    assert.ok(u.waarom_niets_gemeten, 'er hoort een reden bij een leeg lijstje te staan');
  });

  test('elke aanvraagbare vorm in het echte register zegt wat de klant moet aanleveren', () => {
    const aanvraagbaar = REGISTER.transportvormen.filter((v) => v.aanvraagbaar === true);
    assert.ok(aanvraagbaar.length > 0);
    for (const v of aanvraagbaar) {
      const u = gegevensNogAanTeLeveren(v);
      assert.ok(u.nodig.length > 0, `'${v.sleutel}' is aanvraagbaar maar noemt geen benodigde gegevens`);
    }
  });

  test('een aanvraagbare vorm zonder benodigde gegevens wordt door de poort afgekeurd', () => {
    const reg = kunstRegister({ transportvormen: [kunstVorm({ aanvraagbaar: true, benodigde_gegevens: [] })] });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.ok(u.bevindingen.some((x) => x.code === 'V7'), JSON.stringify(u.bevindingen));
  });

  test('een onbekende sleutel knalt, in plaats van stil leeg terug te geven', () => {
    assert.throws(() => gegevensNogAanTeLeverenVoor('bestaat_niet'), /bestaat_niet/);
  });
});

/* ------------------------------------------------------- overige poortregels */

describe('de overige registerregels bijten ook', () => {
  test('een vorm die naar een onbekende netbeheerdersleutel verwijst, wordt afgekeurd', () => {
    const reg = kunstRegister({ transportvormen: [kunstVorm({ netbeheerders: ['liander', 'noordnet'] })] });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.ok(u.bevindingen.some((x) => x.code === 'V6' && /noordnet/.test(x.waarom)));
  });

  test('dezelfde netbeheerder in netbeheerders én niet_gemeten_voor is tegenstrijdig', () => {
    const reg = kunstRegister({ transportvormen: [kunstVorm({ netbeheerders: ['liander'], niet_gemeten_voor: ['liander'] })] });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.ok(u.bevindingen.some((x) => x.code === 'V6' && /zowel/.test(x.waarom)));
  });

  test('een onbekende status wordt afgekeurd', () => {
    const reg = kunstRegister({ transportvormen: [kunstVorm({ status: 'MISSCHIEN' })] });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.ok(u.bevindingen.some((x) => x.code === 'V4'));
  });

  test('een status zonder reden wordt afgekeurd', () => {
    const reg = kunstRegister({ transportvormen: [kunstVorm({ status_reden: '   ' })] });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.ok(u.bevindingen.some((x) => x.code === 'V9'));
  });

  test('twee vormen met dezelfde sleutel worden afgekeurd', () => {
    const reg = kunstRegister({ transportvormen: [kunstVorm(), kunstVorm()] });
    const u = toetsRegister({ register: reg, bewijs: BEWIJS });
    assert.ok(u.bevindingen.some((x) => x.code === 'V0'));
  });

  test('een regionale netbeheerder moet zijn werkgebied uit het bewijsregister halen', () => {
    const basis = kunstRegister().netbeheerders[0];
    const u = toetsRegister({
      register: kunstRegister({ netbeheerders: [{ ...basis, werkgebied: { bron: 'eigen opgave' } }] }),
      bewijs: BEWIJS,
    });
    assert.ok(u.bevindingen.some((x) => x.code === 'N3'));
  });

  test('de landelijke netbeheerder mag GEEN werkgebied in het gemeenteregister hebben', () => {
    const u = toetsRegister({
      register: kunstRegister({
        netbeheerders: [{
          sleutel: LANDELIJKE_NETBEHEERDER, naam: 'TenneT TSO B.V.', register_label: null, soort: 'landelijk',
          werkgebied: { bron: 'data/bewijs/netbeheerders.json', veld: 'per_gemeente', label: 'TenneT' },
          informatiebronnen: [{ wat: 'x', url: 'https://www.tennet.eu/nl', opgehaald: NU, http_status: 403 }],
        }],
      }),
      bewijs: BEWIJS,
    });
    assert.ok(u.bevindingen.some((x) => x.code === 'N3'));
  });

  test('TenneT draagt in het echte register een bron met HTTP 403 en geen eigen voorwaarden', () => {
    const t = netbeheerderUitRegister(LANDELIJKE_NETBEHEERDER);
    assert.ok(t, 'TenneT ontbreekt');
    assert.equal(t.soort, 'landelijk');
    assert.ok(t.informatiebronnen.some((b) => b.http_status === 403),
      'de weigering van tennet.eu hoort als meting in het register te staan');
    const vanTennet = REGISTER.transportvormen.filter(
      (v) => Array.isArray(v.netbeheerders) && v.netbeheerders.includes(LANDELIJKE_NETBEHEERDER),
    );
    assert.equal(vanTennet.length, 0,
      'er staat een transportvorm op naam van TenneT, terwijl er niets van TenneT zelf is gemeten');
  });

  test('het bewijsregister ligt waar deze module hem verwacht', () => {
    assert.match(BEWIJSPAD, /data\/bewijs\/netbeheerders\.json$/);
    assert.ok(Object.keys(BEWIJS.per_gemeente || {}).length > 300, 'het bewijsregister is onverwacht klein');
  });

  test('tellingPerStatus telt alle vormen, en niets dubbel', () => {
    const t = tellingPerStatus();
    const som = Object.values(t).reduce((a, b) => a + b, 0);
    assert.equal(som, REGISTER.transportvormen.length);
    for (const status of Object.keys(t)) assert.ok(VORMSTATUS[status], `onbekende status '${status}' in de telling`);
  });
});
