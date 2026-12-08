/* ============================================================================
   HET TERREINBLAD — EN OF HET WERKELIJK ONDERSCHEIDEND IS
   ----------------------------------------------------------------------------
   §3 van docs/strategisch-dossier/20-opdracht-blokkades-oplossen.md vraagt het
   rapportagetype `bedrijventerrein` werkelijk onderscheidend te maken van een
   algemene gebiedsrapportage. Gemeten op 8 december 2026, vóór deze module:
   `--type gebied --gemeente Arnhem` en `--type bedrijventerrein --gemeente
   Arnhem` gaven een IDENTIEKE modulelijst van elf namen.

   DE OORZAAK ZAT IN DE ENGINE. `VASTGOEDTYPEN` geeft beide typen entiteit
   `gebied`, en de moduleselectie filterde uitsluitend op ENTITEIT. De nieuwe
   filter `alleenBij` is de symmetrische tegenhanger van `alleenBijEntiteit`.

   WAT DEZE SUITE MEET, en vooral de dingen die een terreinblad ONJUIST zouden
   maken:

     1 de keuze van het terrein is een VRAAG en geen GOK. Noemt de aanvraag
       geen terrein en heeft de gemeente er meer dan één, dan hoort de module
       LEEG te zijn met de kandidatenlijst — niet "wij namen de grootste".
     2 een GEMETEN NUL is geen ontbrekend gegeven, en omgekeerd.
     3 de vier oppervlakken staan er met hun hardheid, en de dekking erbij.
     4 het laatste blok zegt wat er op terreinniveau NIET te zeggen is. Dat
       blok is wat dit document onderscheidend maakt zonder iets te verzinnen,
       en het hoort dus ALTIJD te staan.
     5 de module draait NIET bij een ander vastgoedtype.

   DE BOOM IS EEN WEGWERPBOOM met drie terreinen. De echte lagen worden op dit
   moment door een achtergrondproces gevuld; een getal daaruit zou morgen
   anders zijn.
   ========================================================================== */
import { strict as assert } from 'node:assert';
import { after, describe, test } from 'node:test';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  vulTerrein, terreinModule, kiesTerrein, normaliseerNaam, FEITSLEUTEL, BRON,
} from '../module-terrein.mjs';
import { MODULESTATUS, HERKOMSTKLASSE } from '../contracten.mjs';

const bomen = [];
after(async () => { for (const b of bomen) await rm(b, { recursive: true, force: true }); });

/**
 * Drie terreinen in gemeente 1876:
 *   1001  Molenenk 1979  — volledig: grens, 62 panden, 3DBAG met 50 van 62
 *   1002  De Kamp        — grens en panden, GEEN 3DBAG-rij
 *   1003  Lege Vlakte    — grens, panden = 0 (een GEMETEN nul)
 * En één in gemeente 0200, om te toetsen dat de gemeentefilter werkt.
 */
async function maakBoom({ zonderDak = false } = {}) {
  const boom = await realpath(await mkdtemp(join(tmpdir(), 'vibe-terrein-')));
  bomen.push(boom);
  const schrijf = async (naam, waarde) => {
    await mkdir(join(boom, 'data', 'bedrijventerreinen'), { recursive: true });
    await writeFile(join(boom, 'data', 'bedrijventerreinen', naam), `${JSON.stringify(waarde, null, 2)}\n`, 'utf8');
  };

  await schrijf('ibis-kenmerken.json', {
    per_gemeente: {
      1876: [
        {
          rin: '1001', naam: 'Molenenk 1979', jaar: 2024, ha_bruto: 22.73, ha_netto: 21.15,
          ha_uitgegeven: 22.73, ha_uitgeefbaar: 0, status: 'GEACCORDEERD', type: 'B',
          start_jaar: 1979, max_milieucategorie: '4', parkmanagement: false,
          verouderd: true, oorzaak_veroudering: 'ruimtelijke veroudering',
          ha_revitalisering: 4.2, terreinbeheer: 'Gemeente Bronckhorst',
        },
        { rin: '1002', naam: 'De Kamp', jaar: 2024, ha_bruto: 10, ha_netto: 0, status: 'GEACCORDEERD' },
        { rin: '1003', naam: 'Lege Vlakte', jaar: 2024, ha_bruto: 5, ha_netto: 5, status: 'PLANFASE' },
      ],
      '0200': [{ rin: '2001', naam: 'Ander Terrein', jaar: 2024, ha_bruto: 8 }],
    },
  });
  await schrijf('terreingrenzen.json', {
    per_gemeente: {
      1876: [
        { rin: '1001', oppervlakte_m2: 227300, oppervlakte_ha: 22.73, omtrek_m: 3075, compactheid: 0.3, ha_kaart_vs_register: 0 },
        { rin: '1002', oppervlakte_m2: 100000, oppervlakte_ha: 10, omtrek_m: 1400, compactheid: 0.64 },
        { rin: '1003', oppervlakte_m2: 50000, oppervlakte_ha: 5, omtrek_m: 900, compactheid: 0.77 },
      ],
    },
  });
  await schrijf('panden.json', {
    per_gemeente: {
      1876: [
        {
          rin: '1001', panden: 62, panden_in_gebruik: 44, verblijfsobjecten: 54,
          grondvlak_m2: 57000, grondvlak_mediaan_m2: 209, grondvlak_grootste_m2: 7083,
          bouwjaar_oudste: 1920, bouwjaar_mediaan: 1985, bouwjaar_nieuwste: 2021,
          panden_voor_1992: 38,
          gebruiksmix: { industriefunctie: 34, onbekend: 12, woonfunctie: 10, kantoorfunctie: 6 },
        },
        { rin: '1002', panden: 20, grondvlak_m2: 30000, gebruiksmix: { industriefunctie: 20 } },
        { rin: '1003', panden: 0, grondvlak_m2: 0, gebruiksmix: {} },
      ],
    },
  });
  if (!zonderDak) {
    await schrijf('dakvlakken.json', {
      per_gemeente: {
        1876: [{
          rin: '1001', naam: 'Molenenk 1979', panden: 50, bag_panden: 62,
          opp_grond_m2: 53000, dak_plat_m2: 35000, dak_schuin_m2: 24000, dak_totaal_m2: 59000,
          pv_ondergrens_m2: 35000,
        }],
      },
    });
  }
  return boom;
}

const aanvraag = (extra = {}) => ({
  _aanvraag: { vastgoedtype: 'bedrijventerrein', ...extra },
  gemeente: { gemeentecode: '1876', naam: 'Bronckhorst' },
});

async function module(feiten, wortel) {
  await vulTerrein(feiten, { wortel });
  return terreinModule(feiten, { entiteit: 'gebied' });
}

describe('0 — normaliseerNaam en kiesTerrein', () => {
  test('de naamvergelijking negeert leestekens en kapitalen', () => {
    assert.equal(normaliseerNaam('Molenenk 1979'), 'molenenk 1979');
    assert.equal(normaliseerNaam('De Kamp, de Kamp 1/2/3'), 'de kamp de kamp 1 2 3');
  });
});

describe('1 — de keuze van het terrein is een VRAAG en geen GOK', () => {
  test('zonder naam en met drie terreinen: LEEG met de kandidaten erbij', async () => {
    const wortel = await maakBoom();
    const feiten = aanvraag();
    const m = await module(feiten, wortel);
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /3 bedrijventerreinen en de aanvraag noemt er geen/);
    /* DE KANDIDATEN STAAN ERBIJ, want een vraag zonder keuzes is geen vraag. */
    const kop = m.blokken[0];
    assert.equal(kop.kop, 'Welk terrein bedoelt u?');
    assert.deepEqual(kop.regels.map((r) => r.label).sort(), ['De Kamp', 'Lege Vlakte', 'Molenenk 1979']);
  });

  test('een naam die niet bestaat, levert GEEN ander terrein op', async () => {
    const wortel = await maakBoom();
    const m = await module(aanvraag({ bedrijventerrein: 'Bestaat Niet' }), wortel);
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /komt in het IBIS-register niet voor bij deze gemeente/);
  });

  test('een deeltreffer mag, zolang zij er ÉÉN aanwijst', async () => {
    const wortel = await maakBoom();
    const m = await module(aanvraag({ bedrijventerrein: 'Molenenk' }), wortel);
    assert.equal(m.status, MODULESTATUS.GEREED);
    assert.match(m.naam, /Molenenk 1979/);
  });

  test('de gemeentefilter houdt een terrein van een ANDERE gemeente buiten', async () => {
    const wortel = await maakBoom();
    const m = await module(aanvraag({ bedrijventerrein: 'Ander Terrein' }), wortel);
    assert.equal(m.status, MODULESTATUS.LEEG,
      'een terrein uit gemeente 0200 hoort niet in een rapportage over 1876 te belanden');
  });

  test('kiesTerrein weigert zonder gok wanneer de naam op twee terreinen past', () => {
    const ibis = {
      map: new Map([
        ['1', { rin: '1', naam: 'Noord I', gemeentecode: '1' }],
        ['2', { rin: '2', naam: 'Noord II', gemeentecode: '1' }],
      ]),
    };
    const uit = kiesTerrein({ naam: 'Noord', gemeentecode: '1', ibis });
    assert.equal(uit.rij, null);
    assert.match(uit.waarom, /past op 2 terreinen/);
  });
});

describe('2 — een gemeten nul is geen ontbrekend gegeven', () => {
  test('nul panden binnen de grens krijgt een eigen voorbehoud', async () => {
    const wortel = await maakBoom();
    const m = await module(aanvraag({ bedrijventerrein: 'Lege Vlakte' }), wortel);
    assert.equal(m.status, MODULESTATUS.GEREED);
    const blok = m.blokken.find((b) => b.kop === 'Binnen deze grens staat geen pand');
    assert.ok(blok, `verwacht een voorbehoud over de gemeten nul; koppen: ${m.blokken.map((b) => b.kop).join(', ')}`);
    assert.match(blok.tekst, /GEMETEN nul en geen ontbrekend gegeven/);
  });

  test('een terrein zonder 3DBAG-rij zegt ONBEKEND en niet nul', async () => {
    const wortel = await maakBoom();
    const m = await module(aanvraag({ bedrijventerrein: 'De Kamp' }), wortel);
    const blok = m.blokken.find((b) => b.kop === 'Van dit terrein is het dakvlak nog niet gemeten');
    assert.ok(blok, `verwacht een voorbehoud over het ongemeten dakvlak; koppen: ${m.blokken.map((b) => b.kop).join(', ')}`);
    assert.match(blok.tekst, /ONBEKEND/);
    assert.ok(!m.bronnen.includes(BRON.drieD),
      'een bron die niets heeft geleverd, hoort niet in de creditregel');
  });

  test('IBIS schrijft een onbekend netto oppervlak als 0, en dat komt niet als 0 ha op het blad', async () => {
    const wortel = await maakBoom();
    const m = await module(aanvraag({ bedrijventerrein: 'De Kamp' }), wortel);
    const reg = m.blokken.find((b) => b.kop === 'Wat het register over dit terrein zegt');
    const netto = reg.regels.find((r) => /Netto uitgeefbaar/.test(r.label));
    assert.equal(netto, undefined,
      'ha_netto = 0 betekent in IBIS "onbekend" (val V6) en hoort dus niet als 0 ha te worden afgedrukt');
  });
});

describe('3 — de vier oppervlakken, met hardheid en dekking', () => {
  test('ze staan er alle vier, de PV-regel is indicatief, en de dekking staat erbij', async () => {
    const wortel = await maakBoom();
    const m = await module(aanvraag({ bedrijventerrein: 'Molenenk 1979' }), wortel);
    const blok = m.blokken.find((b) => b.kop === 'Vier oppervlakken die niet hetzelfde zijn');
    assert.ok(blok, 'het oppervlakkenblok hoort er te zijn');
    const per = new Map(blok.regels.map((r) => [r.label, r]));
    assert.ok(per.has('BAG-pandoppervlakte (voetafdruk)'));
    assert.ok(per.has('Horizontale dakprojectie'));
    assert.ok(per.has('Werkelijke dakoppervlakte'));
    assert.equal(
      per.get('Indicatief bruikbaar PV-oppervlak').herkomst,
      HERKOMSTKLASSE.INDICATIEVE_SCHATTING,
      'het PV-oppervlak is een ondergrens en geen vastgesteld feit'
    );
    const dekking = per.get('Dekking van de 3DBAG op dit terrein');
    assert.ok(dekking, 'zonder dekkingsregel is een dakgetal niet te lezen');
    assert.match(dekking.waarde, /81 % \(50 van 62 panden\)/);
    /* EN DE NOOT MOET ER STAAN: zonder haar lijken vier getallen vier metingen
       van hetzelfde. */
    assert.match(blok.noot, /PLAT dak/);
    assert.match(blok.noot, /ONDERGRENS/);
    assert.match(blok.noot, /kWp staat hier met opzet niet/);
  });

  test('de werkelijke dakoppervlakte staat met haar twee delen erbij', async () => {
    const wortel = await maakBoom();
    const m = await module(aanvraag({ bedrijventerrein: 'Molenenk 1979' }), wortel);
    const blok = m.blokken.find((b) => b.kop === 'Vier oppervlakken die niet hetzelfde zijn');
    const werkelijk = blok.regels.find((r) => r.label === 'Werkelijke dakoppervlakte');
    assert.match(werkelijk.waarde, /plat .*schuin/,
      'plat en schuin apart, want alleen het platte deel draagt de PV-ondergrens');
  });
});

describe('4 — het blok dat zegt wat NIET te zeggen is, staat er altijd', () => {
  for (const naam of ['Molenenk 1979', 'De Kamp', 'Lege Vlakte']) {
    test(`ook bij ${naam}`, async () => {
      const wortel = await maakBoom();
      const m = await module(aanvraag({ bedrijventerrein: naam }), wortel);
      const blok = m.blokken.find((b) => /NIET te zeggen is/.test(b.kop || ''));
      assert.ok(blok, `het grenzenblok hoort er te zijn; koppen: ${m.blokken.map((b) => b.kop).join(', ')}`);
      const labels = blok.regels.map((r) => r.label);
      for (const moet of ['Bedrijfssectoren', 'Netbeheerder', 'Netcongestie']) {
        assert.ok(labels.includes(moet), `${moet} hoort in het grenzenblok te staan`);
      }
      /* ELKE REGEL MOET EEN REDEN DRAGEN, want "niet beschikbaar" zonder reden
         leest als nalatigheid in plaats van als een gemeten grens. */
      for (const r of blok.regels) {
        assert.ok(String(r.waarde).length > 40, `${r.label} draagt geen reden: ${r.waarde}`);
      }
    });
  }
});

describe('5 — de module draait niet bij een ander vastgoedtype', () => {
  test('bij een bedrijfspand is zij LEEG met die reden', async () => {
    const wortel = await maakBoom();
    const feiten = { _aanvraag: { vastgoedtype: 'bedrijfspand' }, gemeente: { gemeentecode: '1876' } };
    await vulTerrein(feiten, { wortel });
    const m = terreinModule(feiten, { entiteit: 'pand' });
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /vastgoedtype bedrijfspand en niet over een bedrijventerrein/);
  });

  test('zonder feitenstap zegt zij dat, in plaats van een leeg blad te geven', () => {
    const m = terreinModule({ _aanvraag: { vastgoedtype: 'bedrijventerrein' } }, {});
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /`vulTerrein\(\)` hoort in de feitenstap/);
  });
});

describe('6 — de feitenstap landt onder ÉÉN sleutel, en dus in het rapportnummer', () => {
  test('FEITSLEUTEL is de enige plek waar de laag komt', async () => {
    const wortel = await maakBoom();
    const feiten = aanvraag({ bedrijventerrein: 'Molenenk 1979' });
    await vulTerrein(feiten, { wortel });
    assert.ok(feiten[FEITSLEUTEL], 'de laag hoort onder FEITSLEUTEL te staan');
    assert.equal(feiten[FEITSLEUTEL].rin, '1001');
    /* DE LAGEN ZELF STAAN ERIN, niet alleen de uitkomst: `dataversie()` hasht
       de feiten, dus een nieuwe dakmeting hoort een nieuw rapportnummer te
       geven. Zonder de dakrij in de feiten zou dat nummer gelijk blijven. */
    assert.ok(feiten[FEITSLEUTEL].dak, 'de dakrij hoort in de feiten te staan');
    assert.ok(feiten[FEITSLEUTEL].panden, 'de pandenrij hoort in de feiten te staan');
    assert.ok(feiten[FEITSLEUTEL].grens, 'de grensrij hoort in de feiten te staan');
  });

  test('een ontbrekende dakvlakkenlaag laat de module niet omvallen', async () => {
    const wortel = await maakBoom({ zonderDak: true });
    const m = await module(aanvraag({ bedrijventerrein: 'Molenenk 1979' }), wortel);
    assert.equal(m.status, MODULESTATUS.GEREED,
      'een ontbrekend bestand is iets anders dan een onbruikbaar terrein');
    assert.ok(m.blokken.some((b) => /dakvlak nog niet gemeten/.test(b.kop || '')));
  });
});

/* ──────────────────────────────────────────────────────────────────────────
   7 — DE REGISTRATIE ZELF, WANT EEN TYPEFOUT DAARIN IS ONZICHTBAAR

   `alleenBij` werkt met `continue`. Staat er `['bedrijvenTerrein']` of
   `['bedrijventerreinen']`, dan verdwijnt de module uit ELKE rapportage
   zonder één foutmelding — precies de vorm die hier al vaker een week heeft
   gekost. Deze toets vergelijkt elke `alleenBij`-waarde met wat
   `normaliseerType()` ervan maakt én met de witte lijst `VASTGOEDTYPEN`.
   ────────────────────────────────────────────────────────────────────────── */
describe('7 — elke alleenBij-waarde is een bestaand, genormaliseerd vastgoedtype', () => {
  test('de terreinmodule staat geregistreerd op bedrijventerrein', async () => {
    const { MODULES } = await import('../modules.mjs');
    const m = MODULES.find((x) => x.sleutel === 'terrein');
    assert.ok(m, 'de terreinmodule hoort in MODULES te staan');
    assert.deepEqual(m.alleenBij, ['bedrijventerrein']);
    assert.equal(m.alleenBijEntiteit, undefined,
      'een entiteitfilter kan gebied en bedrijventerrein niet scheiden — die dragen beide entiteit `gebied`');
    assert.equal(m.kern, true);
  });

  test('geen enkele alleenBij- of nietBij-waarde is een typefout', async () => {
    const [{ MODULES }, { normaliseerType }, { VASTGOEDTYPEN }] = await Promise.all([
      import('../modules.mjs'), import('../engine.mjs'), import('../contracten.mjs'),
    ]);
    const bekend = new Set(Object.keys(VASTGOEDTYPEN));
    let gezien = 0;
    for (const m of MODULES) {
      for (const veld of ['alleenBij', 'nietBij']) {
        for (const t of m[veld] || []) {
          gezien += 1;
          assert.ok(bekend.has(t), `${m.sleutel}.${veld} noemt het onbekende vastgoedtype ${t}`);
          assert.equal(normaliseerType(t), t,
            `${m.sleutel}.${veld} noemt ${t}, maar normaliseerType() maakt daar ${normaliseerType(t)} van — de filter vergelijkt met de GENORMALISEERDE waarde`);
        }
      }
    }
    assert.ok(gezien >= 1, 'zonder één gemeten waarde toetst deze poort niets');
  });

  test("'terrein' staat in MODULEVOLGORDE, direct na 'gebied'", async () => {
    const { MODULEVOLGORDE } = await import('../contracten.mjs');
    const i = MODULEVOLGORDE.indexOf('terrein');
    assert.ok(i > 0, 'zonder plek in MODULEVOLGORDE heeft de module geen sleutel en dus geen blad');
    assert.equal(MODULEVOLGORDE[i - 1], 'gebied',
      'het terreinblad hoort op het gebiedsblad te volgen: het verbijzondert dat, het vervangt het niet');
  });
});
