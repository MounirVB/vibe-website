/* ============================================================================
   POORT — TRANSPARANTE METHODOLOGIE EN ONDERBOUWDE VERGELIJKING IN DE PAGINALAAG
   ----------------------------------------------------------------------------
   FC §25 noemt tien dingen. Twee ervan gaan over deze laag, en zij stonden er
   NIET gelijk voor.

   DE ONDERBOUWDE VERGELIJKING BESTOND AL, onder een andere naam. De
   dekkingsanalyse zocht op het woord "vergelijk" in sjabloon.mjs, genereer.mjs
   en genereer-nationaal.mjs, kreeg nul treffers en noemde de vergelijking
   afwezig. Zelf nageteld op 4 december 2026 over de bestanden op schijf: 349
   van de 350 regiopagina's dragen een locatiequotient tegen heel Nederland —
   336 met een bedrijfstak die er sterker is dan landelijk, 13 met de expliciete
   uitspraak dat geen enkele tak eruit springt. Dat IS een onderbouwde
   vergelijking; zij heet `bedrijfstakProfielBlok()` en zegt "Afgezet tegen heel
   Nederland". Deze poort pint dat vast, want een tweede vergelijking ernaast
   bouwen zou de zwakste van de twee worden — dat is in deze repository drie
   keer gebeurd.

   DE METHODOLOGIE BESTOND NIET. Nul pagina's met een blok dat zegt hoe een
   getal tot stand komt, tegen acht in de authority-productlaag die het wel
   doet. De rekenregels stonden in de prosa, maar alleen waar ze toevallig
   nodig waren: "geteld naar het aantal gemeenten waarvan het grootste deel
   onder hen valt" op 12 pagina's, "per gemeente bepaald en per gemeente
   afgerond" op 8.

   EN ZIJ STAAT NU OP TWAALF PAGINA'S EN NIET OP 349, OM EEN GEMETEN REDEN.
   Met het volledige blok op elke gemeentepagina ging poort 11 van PASS
   (hoogste jaccard 0,5588) naar FAIL (hoogste 0,6306, 40 parenmeldingen boven
   de drempel van 0,60) — gemeten met een volledige ketenrun. Met de methode
   één keer op de provinciepagina en een wijzer op de gemeentepagina: PASS,
   hoogste 0,5724. Die twee getallen staan hieronder in een toets, zodat
   niemand het blok terugzet zonder de poort opnieuw te meten, en zodat niemand
   de drempel verlaagt in plaats van de inhoud te veranderen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { methodologie } from '../../seo/lib/sjabloon.mjs';
import { zonderCommentaar } from '../../qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const generatorCode = zonderCommentaar(readFileSync(join(WORTEL, 'scripts', 'seo', 'genereer.mjs'), 'utf8'));

describe('methodologie() is een bouwsteen die de methode draagt', () => {
  const blok = methodologie({
    kop: 'Hoe de cijfers over Drenthe tot stand komen',
    lead: 'Per grootheid.',
    stappen: [
      { wat: 'Het aantal vestigingen', hoe: 'Overgenomen uit CBS-tabel 81575NED.', nietGezegd: 'hoe groot die bedrijven zijn.' },
      { wat: 'De netbeheerder', hoe: 'Uit de netbeheergebieden voor elektriciteit.' },
    ],
    bronnen: [{ naam: 'CBS, tabel 81575NED', url: 'https://opendata.cbs.nl/', datum: '2026-10-10' }],
    slot: 'Elk getal is een momentopname.',
  });

  test('het blok is te herkennen aan een eigen haak', () => {
    assert.match(blok, /data-methodologie/,
      'het methodologieblok draagt geen eigen haak; dan is er niets om op te meten of op te stylen');
  });

  test('elke rij draagt WAT, HOE en waar aanwezig ook WAT HET NIET ZEGT', () => {
    assert.match(blok, /Het aantal vestigingen/);
    assert.match(blok, /Overgenomen uit CBS-tabel 81575NED\./);
    assert.match(blok, /Wat dit niet zegt:<\/em> hoe groot die bedrijven zijn\./,
      'het voorbehoud per grootheid komt niet in de uitvoer. Dat is de regel die het eerst sneuvelt omdat zij\n'
      + 'de pagina zwakker maakt, en precies daarom hoort zij erin: een antwoordmachine die het blok leest,\n'
      + 'kan het voorbehoud meenemen.');
  });

  test('een rij ZONDER voorbehoud krijgt er geen leeg voorbehoud bij', () => {
    /* `nietGezegd: undefined` mag geen "Wat dit niet zegt:" met niets erachter
       opleveren. Het verschil tussen afwezig en leeg, opnieuw. */
    const rij = blok.split('De netbeheerder')[1];
    assert.equal(/Wat dit niet zegt/.test(rij.split('</dd>')[0]), false,
      'een rij zonder voorbehoud krijgt toch een lege voorbehoudregel');
  });

  test('het blok draagt een bronregel met data-bron', () => {
    /* Zonder `data-bron` zou poort 10 deze sectie afkeuren: er staan cijfers
       in (1,25 en 50 op de echte pagina's). Dat hoort ook zo. */
    assert.match(blok, /data-bron/,
      'het methodologieblok draagt geen bronregel. Een sectie met een cijfer zonder zichtbare bron wordt\n'
      + 'door poort 10 afgekeurd, en terecht.');
    assert.match(blok, /CBS, tabel 81575NED/);
  });

  test('ZONDER stappen levert het blok een lege string en geen lege sectie', () => {
    for (const leeg of [undefined, null, [], [null, false]]) {
      assert.equal(
        methodologie({ kop: 'K', stappen: leeg, bronnen: [{ naam: 'X' }] }), '',
        `methodologie() geeft een sectie bij stappen=${JSON.stringify(leeg)}; een kop met een lege lijst eronder`
        + ' belooft een uitleg die er niet is'
      );
    }
  });

  test('het blok krijgt een id, zodat er vanaf een andere pagina naar te verwijzen is', () => {
    assert.match(blok, /id="methodologie"/, 'het blok heeft geen id; dan kan de gemeentepagina er niet naar wijzen');
    assert.match(methodologie({ id: 'anders', kop: 'K', stappen: [{ wat: 'a', hoe: 'b' }], bronnen: [{ naam: 'X' }] }), /id="anders"/);
  });
});

describe('de generator zet de methode op de provinciepagina en wijst er vanaf de gemeente naar', () => {
  test('genereer.mjs roept methodologie() aan', () => {
    assert.match(generatorCode, /\bmethodologie\(\{/,
      'de generator roept methodologie() niet aan. Een bouwsteen die niemand gebruikt, is geen implementatie.');
  });

  test('de aanroep staat in de provincietak en niet in de gemeentetak', () => {
    /* De grens tussen de twee functies is de kop van bouwGemeente(). Zonder
       die snede zou deze toets ook groen worden van een aanroep op de
       verkeerde plek, en dan zou poort 11 opnieuw omvallen. */
    const provStart = generatorCode.indexOf('function bouwProvincie(');
    const provEind = generatorCode.indexOf('function bouwProvincieFamilie(');
    const gemStart = generatorCode.indexOf('function bouwGemeente(');
    const gemEind = generatorCode.indexOf('function bouwGemeenteFamilie(');
    assert.ok(provStart > 0 && provEind > provStart, 'bouwProvincie() is niet te vinden; is de generator verbouwd?');
    assert.ok(gemStart > 0 && gemEind > gemStart, 'bouwGemeente() is niet te vinden; is de generator verbouwd?');

    assert.match(generatorCode.slice(provStart, provEind), /methodologie\(\{/,
      'de provinciepagina draagt het methodologieblok niet; daar gebeurt de optelling over de gemeenten, dus\n'
      + 'daar hoort de uitleg te staan');

    const gemeentetak = generatorCode.slice(gemStart, gemEind);
    assert.equal(
      /methodologie\(\{/.test(gemeentetak), false,
      'de gemeentepagina draagt het VOLLEDIGE methodologieblok. Gemeten met een volledige ketenrun: dan gaat\n'
      + 'poort 11 van PASS (hoogste jaccard 0,5588) naar FAIL (hoogste 0,6306, 40 parenmeldingen boven de\n'
      + 'drempel van 0,60). Negentig woorden die op 337 zusterpagina\'s gelijk zijn, tillen juist de paren\n'
      + 'omhoog die al het dichtst bij elkaar lagen. Wil dit blok hier terugkomen, meet dan eerst poort 11 —\n'
      + 'en verlaag de drempel niet.'
    );
    assert.match(gemeentetak, /#methodologie/,
      'de gemeentepagina wijst niet naar de methodologie van haar provincie; dan staan er cijfers zonder dat\n'
      + 'een lezer de methode kan vinden');
  });

  test('de wijzer gaat naar de PROVINCIE van deze gemeente en niet naar een vaste pagina', () => {
    const gemStart = generatorCode.indexOf('function bouwGemeente(');
    const gemEind = generatorCode.indexOf('function bouwGemeenteFamilie(');
    const gemeentetak = generatorCode.slice(gemStart, gemEind);
    assert.match(gemeentetak, /routeProvincie\(p\.slug\)\)\}#methodologie/,
      'de wijzer naar de methodologie is geen route van de eigen provincie. Een vaste bestemming zou 337\n'
      + 'gemeenten naar de methode van iemand anders sturen.');
  });
});

describe('DE ONDERBOUWDE VERGELIJKING BESTOND AL — en wordt niet een tweede keer gebouwd', () => {
  /* Zelf nageteld uit de bestanden op schijf, niet overgenomen uit de
     dekkingsanalyse. Die zocht op het woord "vergelijk", kreeg nul treffers en
     noemde de vergelijking afwezig; de functionaliteit staat er onder een
     andere naam. */
  function regiopaginas() {
    const uit = [];
    const map = join(WORTEL, 'regios');
    if (!existsSync(map)) return uit;
    const loop = (m) => {
      for (const d of readdirSync(m, { withFileTypes: true })) {
        const q = join(m, d.name);
        if (d.isDirectory()) loop(q);
        else if (d.name.endsWith('.html')) uit.push(q);
      }
    };
    loop(map);
    if (existsSync(join(WORTEL, 'regios.html'))) uit.push(join(WORTEL, 'regios.html'));
    return uit;
  }

  const paginas = regiopaginas();

  test('349 van de 350 regiopagina\'s zetten het eigen profiel af tegen heel Nederland', () => {
    assert.ok(paginas.length >= 350, `er zijn ${paginas.length} regiopagina's gelezen; verwacht ten minste 350`);
    const met = paginas.filter((p) => {
      const h = readFileSync(p, 'utf8');
      return /Afgezet tegen heel Nederland/.test(h) || /duidelijk sterker vertegenwoordigd dan landelijk/.test(h);
    });
    assert.ok(
      met.length >= 349,
      `${met.length} van de ${paginas.length} regiopagina's draagt een vergelijking met het landelijke beeld,\n`
      + 'verwacht ten minste 349. Deze vergelijking IS paragraaf 25\'s "onderbouwde vergelijkingen" en zij\n'
      + 'bestond al; verdwijnt zij, dan verdwijnt daarmee een element van paragraaf 25 dat niemand mist omdat\n'
      + 'het woord "vergelijking" er nooit in stond.'
    );
  });

  test('de vergelijking is een locatiequotient en geen los superlatief', () => {
    /* Een vergelijking zonder maat is een bewering. Deze draagt haar maat:
       het aandeel in het gebied gedeeld door het landelijke aandeel. */
    const inhoud = readFileSync(join(WORTEL, 'scripts', 'seo', 'lib', 'regio-inhoud.mjs'), 'utf8');
    assert.match(inhoud, /LQ_STERK\s*=\s*[\d.]+/, 'de sterkgrens van het locatiequotient staat niet meer in de inhoudsmodule');
    assert.match(zonderCommentaar(inhoud), /lq_publiceerbaar/,
      'de publiceerbaarheidsgrens van het locatiequotient is weg; dan kan een quotient op enkele vestigingen\n'
      + 'alsnog als een vergelijking op de pagina komen');
  });

  test('en de methodologie legt diezelfde maat uit, met dezelfde grens', () => {
    /* Anders legt het blok iets anders uit dan de pagina doet — in deze
       repository tien keer de valkuil. */
    assert.match(generatorCode, /locatiequotient/,
      'de methodologie noemt het locatiequotient niet, terwijl dat de maat is die de pagina gebruikt');
    assert.match(generatorCode, /LQ_STERK/,
      'de methodologie noemt de sterkgrens niet uit de constante maar met een eigen getal; dan lopen de twee\n'
      + 'uit elkaar zodra iemand de grens wijzigt');
    assert.match(generatorCode, /_min_lq/,
      'de methodologie legt niet uit waarom een kleine bedrijfstak geen quotient krijgt, terwijl de pagina die\n'
      + 'grens wel toepast');
  });
});
