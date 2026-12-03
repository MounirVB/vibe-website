/* ============================================================================
   POORT — DE REVIEWROL MAG ZIJN EIGEN INHOUD NIET OPTELLEN
   ----------------------------------------------------------------------------
   §66 vraagt negentien gereviewde gebieden. De vorige oplevering droeg vier
   reviews als bewijs onder die eis, met de tekst *"Vijftien van de negentien
   gebieden zijn nog niet apart gereviewd"*. Dat was eerlijk opgeschreven, maar
   het stond in een los tekstveld en niets mat het.

   `scripts/qa/reviewrol.mjs` meet het wel. Deze poort bewaakt de twee
   eigenschappen waarop zo'n rol stuk gaat:

   1 · DE NOEMER STAAT VAST. Een rol die zijn eigen bestanden optelt, komt
       altijd op honderd procent: vijf reviews zijn dan vijf van de vijf. De
       negentien gebieden komen uit de opdracht en de rol legt wat er ligt
       daartegen.

   2 · EEN ERNSTWOORD IN PROZA IS GEEN BEVINDING. Een rapport dat uitlegt wat
       KRITIEK betekent, of dat schrijft "dit is géén KRITIEK", mag geen
       bevindingen krijgen die niemand heeft gevonden. Dit is de vorm die in
       deze repo ZEVEN keer fout is gegaan — een poort die zijn eigen
       beschrijving leest — en een rol over reviewteksten is er extra gevoelig
       voor, want die teksten praten over ernst.

       DEZE TOETS HEEFT DAT METEEN BEWEZEN. De eerste versie van de rol telde
       elke ernst aan het BEGIN VAN EEN REGEL. Dat leek de juiste scheiding, en
       de toets hieronder liet hem omvallen op één regel uit een methodeparagraaf:
       "HOOG voor een gat dat gegevens blootlegt". Regelpositie is niet genoeg;
       de SECTIE is de scheiding. Zie `sectie()` in reviewrol.mjs.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { GEBIEDEN, STAND, leesRapport, rol } from '../reviewrol.mjs';

describe('de negentien gebieden staan vast', () => {
  test('het zijn er negentien, en zij komen uit §66', () => {
    assert.equal(GEBIEDEN.length, 19, 'de lijst moet de negentien gebieden van §66 dragen');
    /* Een steekproef op de gebieden die in de opdracht letterlijk staan. Gaat
       er een naam veranderen, dan hoort dat een bewuste wijziging te zijn. */
    for (const naam of ['Architectuur', 'Capacity Intelligence', 'Privacy', 'Security', 'Schaalbaarheid']) {
      assert.ok(GEBIEDEN.some((g) => g.naam === naam), `${naam} hoort in de lijst`);
    }
  });

  test('elk gebied draagt een eigen nummer en een eigen sleutel', () => {
    assert.equal(new Set(GEBIEDEN.map((g) => g.nr)).size, 19, 'twee gebieden met hetzelfde nummer lezen hetzelfde bestand');
    assert.equal(new Set(GEBIEDEN.map((g) => g.sleutel)).size, 19, 'twee gebieden met dezelfde sleutel lezen hetzelfde oordeel');
  });

  test('de rol geeft voor ELK gebied een regel, ook zonder rapport', () => {
    const r = rol();
    assert.equal(r.length, 19, 'de rol mag geen gebied overslaan omdat er geen bestand is');
    for (const g of r) {
      assert.ok(Object.values(STAND).includes(g.stand), `${g.naam} heeft geen geldige stand`);
    }
  });
});

describe('een ontbrekend gebied is geen PASS', () => {
  test('zonder rapport is de stand NIET_GEREVIEWD', () => {
    const r = rol();
    /* Welke gebieden nu wel of niet een rapport hebben, verandert terwijl er
       aan gewerkt wordt. Wat NIET mag veranderen is de regel: geen bestand
       betekent NIET_GEREVIEWD, en nooit iets wat op goed lijkt. */
    for (const g of r.filter((x) => !x.bestand)) {
      assert.equal(g.stand, STAND.NIET_GEREVIEWD, `${g.naam} heeft geen bestand en mag niet anders staan`);
      assert.equal(g.oordeel ?? null, null, `${g.naam} heeft geen bestand en mag geen oordeel dragen`);
    }
  });

  test('een rapport ZONDER eindoordeelregel krijgt niet stil een oordeel', () => {
    const gelezen = leesRapport(
      '# Review\n\nIk heb gekeken en het ziet er goed uit. Geen bevindingen.\n',
      { sleutel: 'ARCHITECTUUR' },
    );
    assert.equal(gelezen.oordeel, null,
      'een rapport zonder "EINDOORDEEL ARCHITECTUUR =" hoort RAPPORT_ZONDER_OORDEEL te worden,\n'
      + 'niet GEREVIEWD. Anders telt een reviewer die vergeet af te sluiten als een geslaagde review.');
  });

  test('de eindoordeelregel wordt op de EIGEN sleutel gelezen', () => {
    /* Een rapport over security dat in een citaat het eindoordeel van een
       ANDER gebied aanhaalt, mag dat niet als zijn eigen oordeel krijgen. */
    const tekst = 'In de architectuurreview stond: EINDOORDEEL ARCHITECTUUR = GOED.\nIk kom tot iets anders.\n';
    assert.equal(leesRapport(tekst, { sleutel: 'SECURITY' }).oordeel, null,
      'het oordeel van een ander gebied mag niet als eigen oordeel worden gelezen');
    assert.equal(leesRapport(tekst, { sleutel: 'ARCHITECTUUR' }).oordeel, 'GOED.',
      'de eigen sleutel hoort wel te treffen');
  });
});

describe('een ernstwoord in proza is geen bevinding', () => {
  test('uitleg over wat KRITIEK betekent levert nul bevindingen', () => {
    const tekst = [
      '# Review security',
      '',
      '## Wat ik heb gemeten',
      'Ik gebruik KRITIEK voor een gat waarlangs iemand zonder sleutel binnenkomt,',
      'HOOG voor een gat dat gegevens blootlegt, en MIDDEL voor de rest.',
      'Dit is géén KRITIEK maar een opmerking: de LAAG eronder is in orde.',
      '',
      '## Bevindingen',
      'Geen.',
      '',
      '## Wat ik niet heb kunnen meten',
      'De externe host.',
      '',
      'EINDOORDEEL SECURITY = GOED',
    ].join('\n');
    const g = leesRapport(tekst, { sleutel: 'SECURITY' });
    assert.equal(g.ernst.KRITIEK, 0,
      'de rol telde een ernstwoord uit de TOELICHTING als bevinding. Dat is de zevende-keer-fout\n'
      + 'van deze repo: een poort die zijn eigen beschrijving meet.\n'
      + 'LET OP de geschiedenis van deze toets: de eerste versie van de rol telde elke ernst aan\n'
      + 'het BEGIN VAN EEN REGEL, en viel precies hier om — de regel "HOOG voor een gat dat\n'
      + 'gegevens blootlegt" begint met HOOG en staat in de methodeparagraaf. Regelpositie is dus\n'
      + 'niet genoeg. Tel alleen binnen de sectie `## Bevindingen`.');
    assert.equal(g.ernst.HOOG, 0, 'zelfde grond');
    assert.equal(g.oordeel, 'GOED');
  });

  test('een bevinding aan het begin van een regel wordt wél geteld, in elke opmaak', () => {
    const tekst = [
      '## Bevindingen',
      '- **KRITIEK** `api/server.js:42` — de route staat open',
      '2. HOOG `api/x.js:7` — een veld lekt',
      '* `MIDDEL` iets kleiner',
      '> LAAG een nette opmerking',
      '',
      'EINDOORDEEL SECURITY = BEVINDINGEN (4)',
    ].join('\n');
    const g = leesRapport(tekst, { sleutel: 'SECURITY' });
    assert.equal(g.ernst.KRITIEK, 1, 'een vette ernst na een opsommingsteken hoort te tellen');
    assert.equal(g.ernst.HOOG, 1, 'een genummerde bevinding hoort te tellen');
    assert.equal(g.ernst.MIDDEL, 1, 'een ernst in backticks hoort te tellen');
    assert.equal(g.ernst.LAAG, 1, 'een ernst na een blockquote hoort te tellen');
  });

  test('het verschil tussen GECONFIRMEERD en VERMOEDEN blijft zichtbaar', () => {
    const tekst = [
      '## Bevindingen',
      '- KRITIEK `a.js:1` — GECONFIRMEERD, ik heb hem laten falen',
      '- HOOG `b.js:2` — VERMOEDEN, niet gereproduceerd',
      'EINDOORDEEL SEO = BEVINDINGEN (2)',
    ].join('\n');
    const g = leesRapport(tekst, { sleutel: 'SEO' });
    assert.equal(g.geconfirmeerd, 1);
    assert.equal(g.vermoeden, 1,
      'een VERMOEDEN is een leesbevinding en geen bewijs; dat verschil mag niet wegvallen');
  });

  test('zonder een Bevindingen-kopje wordt er NIETS geteld, en dat is zichtbaar', () => {
    /* Nul bevindingen omdat het kopje ontbreekt is iets anders dan nul
       bevindingen omdat er niets is. Zou de rol dat gelijkstellen, dan leest
       een onafgemaakt rapport als een schone review. */
    const g = leesRapport('# Review\n\nKRITIEK iets, maar zonder kopje.\nEINDOORDEEL GEO = GOED', { sleutel: 'GEO' });
    assert.equal(g.heeftBevindingenKopje, false, 'het ontbreken van het kopje hoort zichtbaar te zijn');
    assert.equal(g.ernst.KRITIEK, 0, 'buiten de sectie wordt niet geteld');
  });

  test('een review zonder "niet gemeten"-kopje wordt als zodanig gemerkt', () => {
    const zonder = leesRapport('## Bevindingen\nGeen.\nEINDOORDEEL GEO = GOED', { sleutel: 'GEO' });
    assert.equal(zonder.heeftNietGemetenKopje, false,
      'een review die zijn eigen grenzen niet opschrijft, hoort op te vallen — anders leest\n'
      + '"geen bevindingen" als "alles gemeten"');
    const met = leesRapport(
      '## Bevindingen\nGeen.\n## Wat ik niet heb kunnen meten\nDe externe bron.\nEINDOORDEEL GEO = GOED',
      { sleutel: 'GEO' },
    );
    assert.equal(met.heeftNietGemetenKopje, true);
  });
});
