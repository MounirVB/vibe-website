/*
  DE TOETS OP DE HERKOMSTKETEN VAN DE 303 GATEN

  Deze toets hoort bij nieuwe functionaliteit: de brug die een terugmelding
  zonder id aan zijn cluster koppelt, de rondeboekhouding die daarop sluit, en
  de twee velden die de ontdubbeling liet vallen.

  Zij meet drie dingen, en van elk ook de SPIEGEL — want een brug die altijd
  iets oplevert, levert niets op:

    1. elke terugmelding komt uit op een cluster, en een verwijzing die een
       ANDER cluster aanwijst dan het id in dezelfde regel wordt verworpen
    2. de telling 303 → 289 → 256 sluit per ronde, en zij sluit NIET op de
       getallen uit de rondeverslagen — dat verschil is gemeten en staat erbij
    3. de ontdubbeling verliest `soort` en `onderdelen`, en `volledigCluster()`
       geeft ze terug uit de leden in plaats van ze te verzinnen
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REGISTER, CLUSTERS, STROMEN, RONDE2, RONDE3, NOTATIE, OVERLAPDREMPEL,
  indexeer, losOp, brug, boekhouding, volledigCluster, ontdubbelverlies,
  tegenspraken, breuken, getalVan, overlap, beschrijving, hoofdVan,
} from '../gaten/herkomst.mjs';

const BRUG = brug();
const BOEK = boekhouding();
const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const doc = (pad) => readFileSync(resolve(WORTEL, pad), 'utf8');

describe('de registers zelf', () => {
  test('303 ruwe gaten met een uniek id', () => {
    assert.equal(REGISTER.gaten.length, 303);
    assert.equal(new Set(REGISTER.gaten.map((g) => g.id)).size, 303);
  });

  test('289 clusters, en elk lid komt precies één keer voor', () => {
    assert.equal(CLUSTERS.length, 289);
    const leden = CLUSTERS.flatMap((c) => c.leden);
    assert.equal(leden.length, 303, 'de clusters dekken niet alle 303 gaten');
    assert.equal(new Set(leden).size, 303, 'een gat zit in twee clusters');
  });

  test('elk clusterlid bestaat in het register', () => {
    const ids = new Set(REGISTER.gaten.map((g) => g.id));
    const onbekend = CLUSTERS.flatMap((c) => c.leden).filter((l) => !ids.has(l));
    assert.deepEqual(onbekend, []);
  });

  test('de tien werkstromen dekken de 256 zelfstandige clusters', () => {
    assert.equal(STROMEN.length, 10);
    assert.equal(STROMEN.reduce((a, s) => a + s.clusters.length, 0), 256);
    assert.equal(CLUSTERS.filter((c) => c.zelfstandig).length, 256);
  });
});

describe('de brug · elke terugmelding komt uit op een cluster', () => {
  test('er is geen enkele onopgeloste terugmelding', () => {
    assert.deepEqual(BRUG.onopgeloste_teksten, [],
      'een terugmelding is niet aan een gat te koppelen. Dan is §5\'s volledige traceerbaarheid '
      + 'onhaalbaar voor dat gat, en een telling over de rondes rust op een gok.');
    assert.equal(BRUG.onopgelost, 0);
  });

  test('en er zijn er werkelijk die ALLEEN via de positie te vinden zijn', () => {
    /* De spiegel. Zonder deze regel zou de toets hierboven ook groen zijn als
       elke terugmelding netjes een id droeg — en dan voegt de brug niets toe. */
    assert.ok(BRUG.via_positie >= 50,
      `slechts ${BRUG.via_positie} terugmeldingen hangen van de positiesleutel af; controleer of de `
      + 'brug nog iets oplost dat anders zou ontbreken');
    assert.equal(BRUG.via_id + BRUG.via_positie, BRUG.aantal);
  });

  test('de positieoplossingen zijn gemeten en niet aangenomen', () => {
    const viaPositie = BRUG.regels.filter((r) => r.via === 'POSITIE');
    for (const r of viaPositie) {
      assert.equal(typeof r.overlap, 'number', `${r.wat.slice(0, 40)} draagt geen gemeten overlap`);
      assert.ok(r.positie, 'een positieoplossing noemt niet welke positie zij heeft gebruikt');
    }
    assert.ok(BRUG.gesteunde_posities >= 30,
      `slechts ${BRUG.gesteunde_posities} van de ${viaPositie.length} positieoplossingen halen de `
      + `overlapdrempel ${OVERLAPDREMPEL}; dan is de notatieregel niet gemeten maar aangenomen`);
    assert.ok(BRUG.mediane_overlap >= 0.25,
      `de mediane overlap is ${BRUG.mediane_overlap}; dat is te laag om de notatieregel op te baseren`);
  });

  test('een positie die een ANDER cluster aanwijst dan het id, wordt verworpen', () => {
    /* Vier terugmeldingen dragen beide vormen, en het nummer komt daar uit een
       eerdere nummering. Zonder deze regel zouden er clusters als teruggemeld
       gelden die het niet zijn. */
    assert.ok(BRUG.verworpen_posities >= 4,
      `${BRUG.verworpen_posities} verworpen posities; er zijn er vier gemeten, dus staat de `
      + 'voorrangsregel van het id misschien niet meer aan');
  });

  test('en die voorrangsregel is op een gemaakt geval te zien', () => {
    /* De spiegel van de regel hierboven, op een zelfgebouwd geval: hetzelfde
       cluster, één keer met en één keer zonder tegenstrijdig nummer. */
    const idx = indexeer();
    const hoofd = CLUSTERS[idx.positie.get('rapportniveaus#43')].leden[0];
    const metBeide = losOp(`Cluster 8 (${hoofd}) — iets`, idx);
    assert.equal(metBeide.via, 'ID');
    assert.deepEqual(metBeide.ids, [hoofd]);
    assert.ok(metBeide.verworpen_posities.includes('seo#8'),
      'de tegenstrijdige positie is niet als verworpen geboekt');

    const alleenPositie = losOp('C43 — iets', idx);
    assert.equal(alleenPositie.via, 'POSITIE');
    assert.deepEqual(alleenPositie.ids, [hoofd]);
  });

  test('de twee notaties wijzen naar de twee stromen die de terugmeldingen gebruiken', () => {
    assert.equal(NOTATIE.Cluster, 'seo');
    assert.equal(NOTATIE.C, 'rapportniveaus');
    const seo = STROMEN.find((s) => s.naam === 'seo');
    const rn = STROMEN.find((s) => s.naam === 'rapportniveaus');
    /* De hoogste nummers die in de terugmeldingen voorkomen moeten binnen die
       stromen passen; anders is de toewijzing van de notatie fout. */
    const nummers = [...RONDE2, ...RONDE3].flatMap((s) => s.clusters)
      .flatMap((c) => [...c.wat.split(' — ')[0].matchAll(/\b(Cluster\s+|C)(\d{1,2})\b/g)]
        .map((m) => ({ vorm: m[1].trim(), n: Number(m[2]) })));
    const maxCluster = Math.max(...nummers.filter((x) => x.vorm === 'Cluster').map((x) => x.n));
    const maxC = Math.max(...nummers.filter((x) => x.vorm === 'C').map((x) => x.n));
    assert.ok(maxCluster <= seo.clusters.length,
      `"Cluster ${maxCluster}" past niet in de stroom seo (${seo.clusters.length} clusters)`);
    assert.ok(maxC <= rn.clusters.length,
      `"C${maxC}" past niet in de stroom rapportniveaus (${rn.clusters.length} clusters)`);
  });

  test('de hulpstukken van de brug doen wat zij beloven', () => {
    assert.equal(beschrijving('G-12345678 — de kern van de zaak'), 'de kern van de zaak');
    assert.equal(beschrijving('zonder streepje'), 'zonder streepje');
    assert.equal(overlap('een twee drie', 'een twee drie'), 1);
    assert.equal(overlap('een twee drie', 'vier vijf zes'), 0);
    assert.ok(overlap('', '') === 0, 'twee lege teksten geven geen deling door nul');
  });
});

describe('de boekhouding · elk van de 256 valt in precies één ronde', () => {
  test('de telling sluit', () => {
    assert.ok(BOEK.sluit,
      `${BOEK.gesloten_in_ronde1} + ${BOEK.gesloten_in_ronde2} + ${BOEK.open_na_ronde2} `
      + `is niet ${BOEK.zelfstandig}`);
    assert.equal(
      BOEK.gesloten_in_ronde1 + BOEK.gesloten_in_ronde2 + BOEK.open_na_ronde2,
      BOEK.zelfstandig,
    );
  });

  test('geen cluster is in twee rondes gesloten', () => {
    const { ronde1, ronde2, ronde3 } = BOEK.indexen;
    const alles = [...ronde1, ...ronde2, ...ronde3];
    assert.equal(new Set(alles).size, alles.length, 'een cluster staat in twee bakken');
  });

  test('de ronde-3-set bestaat uitsluitend uit zelfstandige clusters', () => {
    /* Een niet-zelfstandig cluster in de terugmeldketen zou betekenen dat een
       externe blokkade als werk is doorgegeven. */
    assert.equal(BOEK.ronde3_buiten_zelfstandig, 0);
  });

  test('de rondeverslagen noemen ANDERE getallen, en dat verschil is gemeten', () => {
    /* Dit is geen verwijt aan die verslagen, het is de grond waarom deze
       boekhouding bestaat: wie de verslagen optelt komt niet op 256 uit. */
    const a = BOEK.verslagafwijking;
    assert.notEqual(a.ronde1_gemeten, a.ronde1_verslag,
      'het verslag van ronde 1 en de meting komen nu overeen; werk de afwijking bij of haal haar weg');
    assert.notEqual(a.ronde2_gemeten, a.ronde2_verslag);
    assert.equal(a.ronde1_gemeten + BOEK.teruggemeld_ronde2, BOEK.zelfstandig,
      'gesloten in ronde 1 plus teruggemeld in ronde 2 is niet het totaal');
  });

  test('het aantal teruggemelde clusters klopt met de registers', () => {
    assert.equal(BOEK.teruggemeld_ronde2, 171,
      'ronde2.json dekt een ander aantal clusters dan de 171 die zijn integratiecommit noemt');
    assert.equal(BOEK.teruggemeld_ronde3, BOEK.open_na_ronde2);
  });
});

describe('de ontdubbeling · wat zij liet vallen, komt terug uit de leden', () => {
  const VERLIES = ontdubbelverlies();

  test('geen enkel cluster verliest een requirement', () => {
    assert.deepEqual(VERLIES.requirements_verloren, [],
      'een cluster draagt minder requirements dan zijn leden; dan verdwijnt een acceptatiecriterium');
  });

  test('vier clusters verliezen wél een §5-soort, en dat staat benoemd', () => {
    assert.ok(VERLIES.met_verloren_soort.length >= 1,
      'er is geen cluster meer met een verloren soort; controleer of clusters.json is bijgewerkt');
    for (const r of VERLIES.met_verloren_soort) {
      assert.ok(r.verloren.length, `${r.hoofd} staat in de lijst zonder een verloren soort`);
      assert.ok(!r.verloren.includes(r.soort), 'de gehouden soort staat ook als verloren');
    }
  });

  test('het volledige cluster draagt elk veld van zijn leden', () => {
    const { gatVan } = indexeer();
    for (let i = 0; i < CLUSTERS.length; i += 1) {
      const vol = volledigCluster(i);
      const leden = vol.leden.map((l) => gatVan.get(l));
      assert.equal(vol.hoofd, hoofdVan(i));
      assert.equal(vol.watten.length, leden.length, `cluster ${i} verliest een formulering`);
      assert.deepEqual(
        vol.soorten.slice().sort(),
        [...new Set(leden.map((g) => g.soort))].sort(),
        `cluster ${i} verliest een §5-soort`,
      );
      for (const o of leden.flatMap((g) => g.onderdelen)) {
        assert.ok(vol.onderdelen.includes(o), `cluster ${i} verliest onderdeel ${o}`);
      }
      for (const r of leden.flatMap((g) => g.requirements)) {
        assert.ok(vol.requirements_uit_leden.includes(r), `cluster ${i} verliest requirement ${r}`);
      }
    }
  });

  test('en de clusters zelf dragen die onderdelen niet — dat is het gat dat dit vult', () => {
    /* De spiegel: zou `clusters.json` de onderdelen al dragen, dan voegt
       `volledigCluster()` niets toe en hoort deze laag niet te bestaan. */
    assert.equal(VERLIES.zonder_onderdelen_in_clusters, CLUSTERS.length,
      'clusters.json draagt nu zelf onderdelen; dan is deze laag overbodig geworden');
  });
});

describe('de tegenspraken · twee lezers over hetzelfde geheel', () => {
  const T = tegenspraken();

  test('de breukvorm wordt uit woord én cijfer gelezen', () => {
    assert.equal(getalVan('twaalf'), 12);
    assert.equal(getalVan('12'), 12);
    assert.equal(getalVan('§8'), 8);
    assert.equal(getalVan('onzin'), null);
    assert.deepEqual(breuken('negen van de twintig onderwerpen').map((b) => [b.deel, b.geheel]), [[9, 20]]);
    assert.deepEqual(breuken('15 van de 39 vormen').map((b) => [b.deel, b.geheel]), [[15, 39]]);
  });

  test('een breuk waarvan het deel groter is dan het geheel wordt niet geteld', () => {
    /* "zeventien van de vier" is geen lezing van een aantal maar een
       toevallige woordcombinatie, en zou een valse tegenspraak opleveren. */
    assert.deepEqual(breuken('zeventien van de vier'), []);
  });

  test('er zijn er gevonden, met beide lezingen erbij', () => {
    assert.ok(T.aantal >= 5, `slechts ${T.aantal} tegenspraken gevonden`);
    for (const r of T.regels) {
      assert.equal(r.lezingen.length, 2, 'een tegenspraak draagt niet beide lezingen');
      assert.notEqual(r.lezingen[0].deel, r.lezingen[1].deel);
      assert.ok(r.paragrafen.length, 'een tegenspraak noemt geen gedeelde paragraaf');
      assert.notEqual(r.lezingen[0].id, r.lezingen[1].id, 'een gat spreekt zichzelf tegen');
    }
  });

  test('het getal elf uit de README is NIET gereproduceerd, en dat staat erbij', () => {
    /* README.md zegt "elf clusters waarin de lezers elkaar tegenspreken" en
       noemt er drie. Machinaal zijn er minder vast te stellen, en de README
       weerlegt één van zijn eigen drie voorbeelden. Deze toets houdt vast dat
       de module het verschil MELDT in plaats van naar elf toe te rekenen. */
    assert.equal(T.readme_beweert, 11);
    assert.notEqual(T.aantal, T.readme_beweert,
      'de meting komt nu op elf uit; werk dan de uitleg bij in plaats van het getal te laten staan');
  });
});

describe('de documenten over dit register lopen gelijk op met het register', () => {
  /* Een getal in proza veroudert stil. Deze drie documenten noemen aantallen
     die uit `register.json` volgen; zodra het register beweegt, hoort het
     document mee te bewegen of rood te worden. */

  test('de soortentabel van scopedekking.md komt uit het register', () => {
    const md = doc('docs/strategisch-dossier/scopedekking.md');
    const perSoort = {};
    for (const g of REGISTER.gaten) perSoort[g.soort] = (perSoort[g.soort] || 0) + 1;
    const regels = [
      ['ontbrekende IMPLEMENTATIE', 'IMPLEMENTATIE'],
      ['ontbrekende INTEGRATIE', 'INTEGRATIE'],
      ['ontbrekende ACCEPTATIE', 'ACCEPTATIE'],
      ['ontbrekende TESTDEKKING', 'TESTDEKKING'],
      ['ontbrekende JURIDISCHE TOESTEMMING', 'JURIDISCHE_TOESTEMMING'],
      ['ontbrekende EXTERNE TOEGANG', 'EXTERNE_TOEGANG'],
    ];
    for (const [label, sleutel] of regels) {
      const m = md.match(new RegExp(`\\| ${label} \\| (\\d+) \\|`));
      assert.ok(m, `scopedekking.md draagt geen regel voor ${label}`);
      assert.equal(Number(m[1]), perSoort[sleutel],
        `scopedekking.md zegt ${m[1]} voor ${label}; het register telt ${perSoort[sleutel]}`);
    }
    assert.equal(regels.reduce((a, [, s]) => a + perSoort[s], 0), 303,
      'de soorten tellen niet op tot 303; dan draagt het register een zevende soort');
  });

  test('de 267 zelfstandige ruwe gaten van scopedekking.md zijn na te tellen', () => {
    const md = doc('docs/strategisch-dossier/scopedekking.md');
    const zelfstandig = REGISTER.gaten.filter((g) => g.zelfstandig).length;
    assert.equal(zelfstandig, 267);
    assert.match(md, /303 gaten, 267 zelfstandig uitvoerbaar/,
      'scopedekking.md noemt een ander aantal dan het register telt');
  });

  test('de README van dit register draagt de GEMETEN ketengetallen', () => {
    const md = doc('docs/strategisch-dossier/gaten/README.md');
    for (const [wat, waarde] of [
      ['gesloten in ronde 1', BOEK.gesloten_in_ronde1],
      ['gesloten in ronde 2', BOEK.gesloten_in_ronde2],
      ['open aan het begin van ronde 3', BOEK.open_na_ronde2],
    ]) {
      const m = md.match(new RegExp(`\\| ${wat}[^|]*\\| \\*\\*(\\d+)\\*\\* \\|`));
      assert.ok(m, `de README draagt geen regel voor "${wat}"`);
      assert.equal(Number(m[1]), waarde,
        `de README zegt ${m[1]} voor "${wat}"; de boekhouding meet ${waarde}`);
    }
    assert.ok(md.includes(`**${BRUG.aantal} van ${BRUG.aantal} opgelost, 0 onopgelost**`),
      `de README noemt niet de gemeten uitslag van de brug (${BRUG.aantal} terugmeldingen)`);
    assert.ok(md.includes(`levert **${tegenspraken().aantal}** tegenspraken`),
      'de README noemt niet het gemeten aantal tegenspraken');
  });
});
