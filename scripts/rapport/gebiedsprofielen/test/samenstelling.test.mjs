/* ============================================================================
   TOETS — VOORAF BEREKENDE PROFIELEN VOOR MEER DAN ÉÉN SOORT
   ----------------------------------------------------------------------------
   DATA-02 vraagt vooraf berekende gebiedsprofielen voor TIEN entiteitssoorten.
   GEMETEN VÓÓR DE REPARATIE, op 5 december 2026 in deze werkboom:
   `data/gebiedsprofielen/` droeg één soortmap (`gemeente`, 342 bestanden) en
   `data/gebiedsprofielen/index.json` noemde één soort.

   WAT DEZE TOETS BEWAAKT, en elk punt is een EIS en geen voorkeur:

     1. de som over de 12 provincieprofielen is EXACT gelijk aan de som over de
        342 gemeenteprofielen. Een samenstelling die een gemeente overslaat of
        dubbel telt, valt daarmee om — en dat is de enige controle die dat kan;
     2. een netgebied krijgt alleen de gemeenten die er HEEL in liggen, en de
        weigering komt uit `mogenSamen()` en niet uit een eigen if-regel;
     3. de methode van een som noemt ALLE methoden van haar delen. Dat was een
        gemeten defect: `delen[0].methode` liet de uitkomst van de sorteerorde
        afhangen;
     4. een soort die NIET samen te stellen is, draagt een reden met een SOORT
        — niet "nog niet".

   HET NETGEBIED IS DE SCHERPSTE VAN DE VIER. Gemeten in
   data/bewijs/netbeheerders.json: Coteq en Rendo hebben GEEN ENKELE gemeente
   die heel in hun gebied ligt (aandelen 1,9 % tot 71,1 %). Zij krijgen dus
   geen profiel, en dat moet een WEIGERING MET REDEN zijn en geen leeg bestand.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import * as SAM from '../samenstelling.mjs';
import { voegProfielenSamen } from '../profiel.mjs';
import { STANDAARDMAP } from '../opslag.mjs';
import { SOORTEN_FC14 } from '../../gebieden/stelsels.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const lees = (...p) => JSON.parse(readFileSync(join(WORTEL, ...p), 'utf8'));
const profielmap = join(WORTEL, 'data', 'gebiedsprofielen');

function gemeenteprofielen() {
  const map = join(profielmap, 'gemeente');
  return readdirSync(map).filter((n) => n.endsWith('.json'))
    .map((n) => JSON.parse(readFileSync(join(map, n), 'utf8')));
}

/* ========================================================================== */
describe('de groepen komen uit de gecommitte registers', () => {
  test('twaalf provincies, en elke gemeente hoort bij precies één', () => {
    const g = SAM.provinciegroepen(lees('data', 'geo', 'gemeenten.json'));
    assert.equal(g.groepen.length, 12);
    assert.deepEqual(g.zonder_provincie, [], 'een gemeente zonder provinciecode is een gat in het register');
    const alleLeden = g.groepen.flatMap((x) => x.leden.map((l) => l.gemeentecode));
    assert.equal(alleLeden.length, 342);
    assert.equal(new Set(alleLeden).size, 342, 'een gemeente staat in twee provincies');
    /* ELK LID LIGT VOOR 100 % IN ZIJN PROVINCIE, en dat getal gaat echt naar
       `mogenSamen()`. Zonder die 100 zou de som worden geweigerd. */
    assert.ok(g.groepen.every((x) => x.leden.every((l) => l.aandeel === 100)));
  });

  test('zes netgebieden, met het gemeten aandeel per gemeente', () => {
    const g = SAM.netgebiedgroepen(lees('data', 'bewijs', 'netbeheerders.json'));
    assert.equal(g.groepen.length, 6);
    assert.deepEqual(g.zonder_code, [], 'een netbeheerderlabel zonder code is een gat in het register');
    const heel = {};
    for (const groep of g.groepen) {
      heel[groep.identificatie] = groep.leden.filter((l) => l.aandeel === 100).length;
    }
    /* DE GEMETEN TELLING, en zij is de grond onder de twee weigeringen. */
    assert.deepEqual(heel, {
      '002Liander': 121, ENX: 123, stedin: 66, Westland: 1, coteq: 0, rendo: 0,
    });
  });
});

/* ========================================================================== */
describe('de som is controleerbaar tegen de delen', () => {
  test('de twaalf provincieprofielen tellen op tot dezelfde som als de 342 gemeenten', () => {
    /* DIT IS DE ENIGE CONTROLE DIE EEN OVERGESLAGEN OF DUBBEL GETELDE GEMEENTE
       KAN VINDEN. Een samenstelling die 341 van de 342 meeneemt, levert een
       profiel dat er goed uitziet. */
    const map = join(profielmap, 'provincie');
    assert.ok(existsSync(map), 'er zijn geen provincieprofielen gebouwd');
    const prov = readdirSync(map).filter((n) => n.endsWith('.json'))
      .map((n) => JSON.parse(readFileSync(join(map, n), 'utf8')));
    assert.equal(prov.length, 12);

    const gem = gemeenteprofielen();
    assert.equal(gem.length, 342);

    for (const sleutel of ['panden_totaal', 'zon_geinstalleerd_kwp', 'zon_installaties']) {
      const uitProvincies = prov.reduce((s, p) => s + p.velden[sleutel].waarde, 0);
      const uitGemeenten = gem.reduce((s, p) => s + p.velden[sleutel].waarde, 0);
      assert.equal(uitProvincies, uitGemeenten,
        `${sleutel}: de provinciesom (${uitProvincies}) wijkt af van de gemeentesom (${uitGemeenten})`);
    }
    /* En het getal is hetzelfde getal dat DATA-01 als landelijke som noemt. */
    assert.equal(prov.reduce((s, p) => s + p.velden.panden_totaal.waarde, 0), 11464503);
  });

  test('elk provincieprofiel noemt zijn leden en hoeveel het er heeft gebruikt', () => {
    const p = lees('data', 'gebiedsprofielen', 'provincie', 'PV25@2026.json');
    assert.equal(p.gebied.soort, 'provincie');
    assert.equal(p.gebied.identificatie, 'PV25');
    assert.equal(p.samenstelling.wijze, 'SOM_OVER_GEMEENTEPROFIELEN');
    assert.equal(p.samenstelling.lid_soort, 'gemeente');
    assert.equal(p.samenstelling.leden_meegeteld, 51);
    assert.equal(p.samenstelling.leden_aangeboden, 51);
    assert.equal(p.samenstelling.leden.length, 51);
    assert.deepEqual(p.samenstelling.niet_meegeteld_gedeeld, []);
    assert.deepEqual(p.samenstelling.niet_meegeteld_zonder_profiel, []);
    assert.equal(p.samenstelling.waarschuwing, null, 'een volledige som hoort geen waarschuwing te dragen');
  });

  test('de peildatum van een som is de OUDSTE van haar delen', () => {
    /* WIE DE NIEUWSTE NEEMT, BELOOFT VERSHEID DIE ÉÉN DEEL NIET HEEFT. */
    const p = lees('data', 'gebiedsprofielen', 'provincie', 'PV25@2026.json');
    assert.equal(p.peildatum, p.samenstelling.peildatum_oudste_deel);
    assert.ok(p.samenstelling.peildatum_nieuwste_deel >= p.samenstelling.peildatum_oudste_deel);
  });

  test('de verdelingen worden NIET opgeteld, en dat staat erbij', () => {
    const p = lees('data', 'gebiedsprofielen', 'provincie', 'PV25@2026.json');
    assert.equal(p.velden.bouwjaar_klassen.vervallen, true);
    const niet = p.samenstelling.niet_samengevoegd.map((x) => x.veld);
    assert.ok(niet.includes('bouwjaar_klassen'),
      'een verdeling die niet is opgeteld, moet met haar reden in het bestand staan');
  });
});

/* ========================================================================== */
describe('het netgebied: de weigering die dubbeltelling voorkomt', () => {
  test('alleen de gemeenten die er HEEL in liggen, worden geteld', () => {
    const p = lees('data', 'gebiedsprofielen', 'netgebied', 'stedin.json');
    assert.equal(p.gebied.soort, 'netgebied');
    assert.equal(p.samenstelling.leden_meegeteld, 66);
    assert.equal(p.samenstelling.leden_aangeboden, 85);
    assert.equal(p.samenstelling.niet_meegeteld_gedeeld.length, 19);
    for (const g of p.samenstelling.niet_meegeteld_gedeeld) {
      assert.ok(g.aandeel > 0 && g.aandeel < 100, `${g.gemeentecode} draagt aandeel ${g.aandeel}`);
      assert.ok(['OVERWEGEND', 'VERDEELD'].includes(g.zekerheid));
    }
    /* EN HET BESTAND ZEGT DAT ZIJN GETALLEN EEN ONDERGRENS ZIJN. Zonder die
       zin leest een som over 66 gemeenten als een som over het netgebied. */
    assert.match(p.samenstelling.waarschuwing, /ONDERGRENS/);
  });

  test('een netgebied zonder enkele hele gemeente krijgt geen profiel', () => {
    /* GEMETEN: Coteq heeft 4 gemeenten met aandelen 1,9 % tot 71,1 % en Rendo
       2 met 6,8 % en 53,2 %. Geen van beide krijgt dus een bestand. */
    for (const code of ['coteq', 'rendo']) {
      assert.equal(existsSync(join(profielmap, 'netgebied', `${code}.json`)), false,
        `${code} heeft een profiel terwijl geen gemeente er heel in ligt`);
    }
    const groepen = SAM.netgebiedgroepen(lees('data', 'bewijs', 'netbeheerders.json')).groepen;
    const coteq = groepen.find((g) => g.identificatie === 'coteq');
    const uit = SAM.stelSamen({ soort: 'netgebied', groep: coteq, wortel: profielmap });
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /ligt er HEEL in/);
    assert.match(uit.waarom, /in twee sommen laten meedoen/);
    assert.equal(uit.gedeeld.length, 4);
  });

  test('de weigering komt uit mogenSamen en niet uit een eigen regel', () => {
    /* MEETBAAR ONDERSCHEID: wordt het aandeel kunstmatig op 100 gezet, dan
       laat de geleende regel de som wél door. Dan is bewezen dat het AANDEEL
       de weigeringsgrond is en niet iets anders in deze module. */
    const groepen = SAM.netgebiedgroepen(lees('data', 'bewijs', 'netbeheerders.json')).groepen;
    const coteq = groepen.find((g) => g.identificatie === 'coteq');
    const alsHeel = { ...coteq, leden: coteq.leden.map((l) => ({ ...l, aandeel: 100 })) };
    const uit = SAM.stelSamen({ soort: 'netgebied', groep: alsHeel, wortel: profielmap });
    assert.equal(uit.ok, true, uit.waarom);
    assert.equal(uit.profiel.samenstelling.leden_meegeteld, 4);
  });

  test('een netgebied krijgt GEEN jaargang in zijn profielnaam', () => {
    /* De WFS-laag publiceert geen jaargang (gemeten kenmerken:
       netbeheergebiedId, netbeheerderCode, netbeheerderName,
       netbeheerderLabel, disciplineCode, website, lastUpdated). */
    const namen = readdirSync(join(profielmap, 'netgebied'));
    assert.deepEqual(namen.filter((n) => n.includes('@')), []);
    const p = lees('data', 'gebiedsprofielen', 'netgebied', 'ENX.json');
    assert.equal(p.gebied.jaargang, null);
    assert.equal(p.gebied.identificatie_jaargang, null);
  });
});

/* ========================================================================== */
describe('de methode van een som noemt al haar methoden', () => {
  test('een som over twee methoden noemt ze beide met hun telling', () => {
    /* HET GEMETEN DEFECT. `voegProfielenSamen()` schreef `delen[0].methode`
       op. Gemeten over de 342 gemeenteprofielen is `zon_geinstalleerd_kwp` op
       TWEE manieren bepaald — 102x met en 240x zonder de aftrek van het
       veldvermogen — en dus bepaalde de SORTEERORDE wat er in het profiel
       stond. */
    const gem = gemeenteprofielen();
    const methoden = new Set(gem.map((p) => p.velden.zon_geinstalleerd_kwp.methode));
    assert.equal(methoden.size, 2, `gemeten ${methoden.size} methoden; deze toets rekent op twee`);

    /* DEZE METING GAAT LIVE EN NIET OVER HET BESTAND, en dat is zelf een les
       van deze week: een toets die het ARTEFACT leest, blijft groen nadat de
       code is geregresseerd — tot iemand opnieuw genereert. Gemeten: met
       `delen[0].methode` terug in profiel.mjs bleven 17 van de 18 toetsen in
       dit bestand groen, want PV25@2026.json was al met de reparatie
       geschreven. Daarom wordt de som hier OPNIEUW berekend. */
    const groepen = SAM.provinciegroepen(lees('data', 'geo', 'gemeenten.json')).groepen;
    const pv25 = groepen.find((g) => g.identificatie === 'PV25');
    const live = SAM.stelSamen({ soort: 'provincie', groep: pv25, wortel: profielmap });
    assert.equal(live.ok, true, live.waarom);
    const z = live.profiel.velden.zon_geinstalleerd_kwp;
    assert.match(z.methode, /op 2 manieren bepaald/);
    assert.match(z.methode, /minus A050178/);
    assert.match(z.methode, /\(\d+x\)/);
    /* EN HET VOORBEHOUD IS DRIETALLIG GEWORDEN: niet "het is eruit" en niet
       "het zit er nog in", maar in HOEVEEL delen elk van de twee. */
    assert.match(z.let_op, /deelgebieden zit vermogen op VELDEN nog in dit getal/);

    /* HET BESTAND OP SCHIJF MOET DEZELFDE ZIN DRAGEN. Loopt dat uiteen, dan is
       de voorraad ouder dan de code en moet er opnieuw worden samengesteld. */
    const opSchijf = lees('data', 'gebiedsprofielen', 'provincie', 'PV25@2026.json');
    assert.equal(opSchijf.velden.zon_geinstalleerd_kwp.methode, z.methode,
      'het bewaarde profiel is met een andere methodetekst geschreven dan de code nu maakt; '
      + 'draai `node scripts/rapport/gebiedsprofielen/cli.mjs --samenstellen`');
  });

  test('een som over één methode noemt die ene zonder opsomming', () => {
    const p = lees('data', 'gebiedsprofielen', 'provincie', 'PV25@2026.json');
    const v = p.velden.panden_totaal;
    assert.match(v.methode, /^som over 51 gemeenteprofielen; per gebied: /);
    assert.ok(!/manieren bepaald/.test(v.methode));
  });

  test('voegProfielenSamen draagt de methodentelling en de eenduidigheid', () => {
    const gem = gemeenteprofielen().slice(0, 40);
    const som = voegProfielenSamen(gem, {
      gebied: { soort: 'land', identificatie: 'NL', naam: 'Nederland', sleutel: 'land:NL' },
    });
    assert.equal(som.ok, true, som.waarom);
    const z = som.velden.zon_geinstalleerd_kwp;
    assert.ok(Array.isArray(z.methoden));
    assert.equal(z.methoden.reduce((s, x) => s + x.aantal, 0), 40,
      'de methodentelling telt niet op tot het aantal delen');
    assert.equal(typeof z.methode_eenduidig, 'boolean');
    const p = som.velden.panden_totaal;
    assert.equal(p.methode_eenduidig, true);
    assert.equal(p.route_eenduidig, true);
  });
});

/* ========================================================================== */
describe('wat NIET samen te stellen is, draagt een reden met een soort', () => {
  test('zes soorten van §14 hebben een vastgelegde reden', () => {
    for (const soort of ['woonplaats', 'postcodegebied', 'wijk', 'buurt', 'vastgoedobject', 'congestiegebied', 'bedrijventerrein']) {
      const r = SAM.NIET_SAMENSTELBAAR[soort];
      assert.ok(r, `${soort} draagt geen reden`);
      assert.ok(r.soort && r.soort === r.soort.toUpperCase(), `${soort} draagt geen soortcode`);
      assert.ok(r.waarom.length > 60, `${soort}: de reden is te kort om een vervolgstap te sturen`);
      /* GEEN "NOG NIET". Dat is geen reden maar een uitstel. */
      assert.ok(!/^nog niet/i.test(r.waarom), `${soort}: 'nog niet' is geen gemeten reden`);
    }
  });

  test('stelSamen weigert zo'
    + ' een soort met die reden en niet met een lege uitkomst', () => {
    const uit = SAM.stelSamen({ soort: 'woonplaats', groep: { identificatie: '1296', leden: [{ gemeentecode: '0202', aandeel: 100 }] } });
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /KLEINER_DAN_HET_LID/);
    assert.equal(uit.niet_samenstelbaar.soort, 'KLEINER_DAN_HET_LID');
  });

  test('dekking14 meet tegen de TIEN van §14 en niet tegen de tabel', () => {
    /* ─────────────────── GEEN AANTAL EN GEEN LIJST GEPIND ───────────────────
       HIER STOND `deepEqual(d.met_profiel.sort(), ['gemeente','netgebied',
       'provincie'])` MET `soorten_met_profiel === 3` en een vast aantal per
       soort. Die vorm hield op 6 december 2026 de reparatie tegen die zij moest
       bewaken: zodra er wijkprofielen bij kwamen — precies wat DATA-02 vraagt —
       werd deze toets rood op een voorraad die GROTER was geworden.

       WAT ER TE BEWAKEN IS, is de EIGENSCHAP: de dekking wordt tegen de tien
       soorten van §14 gemeten, `land` hoort er niet bij, elke soort met
       profielen is er één van de tien, en de telling klopt met de inhoud van
       `per_soort`. De aantallen worden AFGEDRUKT. */
    const d = SAM.dekking14({ wortel: profielmap });
    assert.equal(d.soorten_gevraagd, SOORTEN_FC14.length);
    assert.equal(d.soorten_gevraagd, 10);
    assert.ok(!Object.keys(d.per_soort).includes('land'), '`land` staat niet in §14');

    /* elke soort met een profiel is een soort van §14 */
    for (const s of d.met_profiel) {
      assert.ok(SOORTEN_FC14.includes(s), `'${s}' draagt profielen en staat niet in §14`);
    }
    /* en de telling is geen los getal maar de uitkomst van de tabel zelf */
    const uitTabel = Object.entries(d.per_soort).filter(([, r]) => r.profielen > 0).map(([s]) => s);
    assert.deepEqual([...d.met_profiel].sort(), uitTabel.sort());
    assert.equal(d.soorten_met_profiel, uitTabel.length);
    assert.ok(d.soorten_met_profiel > 0, 'er staan profielen op schijf en de dekking is nul');

    console.log(`      §14-dekking ${d.soorten_met_profiel}/${d.soorten_gevraagd}: `
      + Object.entries(d.per_soort).filter(([, r]) => r.profielen > 0)
        .map(([s, r]) => `${s} ${r.profielen}`).join(', '));
  });

  test('een lege profielmap geeft nul en niet een worp', () => {
    const leeg = mkdtempSync(join(tmpdir(), 'dekking14-'));
    const d = SAM.dekking14({ wortel: leeg });
    assert.equal(d.soorten_met_profiel, 0);
    assert.equal(d.per_soort.gemeente.profielen, 0);
  });

  test('de standaardmap van opslag.mjs is de map die deze toets meet', () => {
    /* ANDERS MEET DEZE TOETS EEN ANDERE VOORRAAD DAN DE PRODUCTIEROUTE. */
    assert.equal(STANDAARDMAP, profielmap);
  });
});
