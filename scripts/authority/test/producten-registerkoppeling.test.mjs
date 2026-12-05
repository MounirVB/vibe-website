/* ============================================================================
   TOETS — KOMT HET PRODUCT UIT HET REGISTER, OF UIT ZIJN EIGEN CODE?
   ----------------------------------------------------------------------------
   §26 eist informatieproducten op ECHTE gegevens, en noemt een bulletin met
   drie offline fixtures uitdrukkelijk onvoldoende. De bestaande suites per
   product toetsen dat de getallen KLOPPEN: 39 transportvormen, 342
   gemeenteprofielen, 13 verplichtingen, 10 bekendmakingen. Dat is een
   waardevolle basislijn en het is GEEN bewijs van herkomst.

   WAAROM NIET. Een product dat `39` als literal in zijn code draagt, haalt
   diezelfde toets. Een product dat een fixture inleest in plaats van het
   register, ook. Een product dat het register leest maar de telling uit een
   gecachte momentopname haalt, ook. Alle drie zijn in deze repository eerder
   gebeurd in andere lagen, en alle drie zijn onzichtbaar voor een toets die het
   getal met een literal vergelijkt.

   DEZE SUITE MEET DE KOPPELING EN NIET DE OMGEVING. Per product:

     1. bouw met het ECHTE register                         → uitkomst A
     2. bouw met een KLEINER register van N literale regels → uitkomst B
     3. B moet N zijn, A moet groter zijn dan B, en de GERENDEERDE pagina van B
        mag het getal van A niet dragen

   Stap 3 is de hele toets. Een hardgecodeerd getal, een fixture of een cache
   zou in B hetzelfde antwoord geven als in A, en dan is deze suite rood.

   DE VERWACHTINGEN STAAN ALS LITERAL, net als in producten-getal.test.mjs: het
   kleine register wordt hier met een literaal aantal regels samengesteld, dus
   `2` is een literal én gekoppeld. Er wordt nergens een telling uit het object
   gehaald om datzelfde object te toetsen.

   HET KLEINE REGISTER GAAT DOOR DEZELFDE KEURING als het echte. Dat is geen
   detail: zou `maakProduct()` een meegegeven register ongekeurd doorlaten, dan
   zou deze suite een achterdeur zijn in plaats van een meting.

   NUL NETWERKVERZOEKEN EN NUL SCHRIJFACTIES. Er wordt niets weggeschreven; de
   bestanden bestaan hier alleen als tekenreeks in het geheugen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { bestandenVoor, slug } from '../producten/render.mjs';
import { zonderCommentaar, zonderTekenreeksen } from '../../qa/statisch.mjs';

import { maakProduct as transportmonitor } from '../producten/transportmonitor.mjs';
import { maakProduct as gemeenteprofielen, laadIndex } from '../producten/gemeenteprofielen.mjs';
import { maakWetgevingsproduct } from '../producten/wetgevingsmonitor.mjs';
import { maakProduct as initiatievenmonitor } from '../producten/initiatievenmonitor.mjs';

import { laadRegister, laadGemeenten } from '../../rapport/netbeheerder-intelligence.mjs';
import { laadVerplichtingen } from '../../rapport/wetgeving.mjs';
import { laadInitiatieven } from '../../rapport/initiatieven.mjs';

const PEIL = '2026-12-05';

/** De productpagina als platte tekst, zoals een lezer haar ziet. */
function productpagina(product) {
  const pad = `${slug(product.sleutel)}/index.html`;
  const b = bestandenVoor(product).find((x) => x.pad.split('/').join('/') === pad)
    || bestandenVoor(product)[0];
  return String(b.inhoud).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

/** Het getal van één kerncijfer. */
function kern(product, sleutel) {
  const c = (product.kerncijfers || []).find((x) => x.sleutel === sleutel);
  assert.ok(c, `het product '${product.sleutel}' draagt geen kerncijfer '${sleutel}'`);
  return c.waarde;
}

describe('transportvormen — de monitor volgt het transportvormenregister', () => {
  const vol = transportmonitor({ peildatum: PEIL });
  const register = laadRegister();
  const gemeenten = laadGemeenten();

  /* TWEE VORMEN EN DRIE GEMEENTEN, met de hand gekozen. De netbeheerders blijven
     ongemoeid: de registerpoort toetst de samenhang tussen vorm en netbeheerder,
     en die halveren zou een rode poort meten in plaats van een koppeling. */
  const klein = { ...register, transportvormen: register.transportvormen.filter((v) => ['ato_regulier', 'blokstroom_liander'].includes(v.sleutel)) };
  const drieGemeenten = gemeenten.filter((g) => ['0014', '1700', '0363'].includes(g.gemeentecode));
  const smal = transportmonitor({ peildatum: PEIL, register: klein, gemeenten: drieGemeenten });

  test('het kleine register levert precies de twee gekozen vormen op', () => {
    assert.equal(klein.transportvormen.length, 2, 'de twee gekozen sleutels staan niet meer in het register');
    assert.equal(drieGemeenten.length, 3, 'de drie gekozen gemeentecodes staan niet meer in het gemeenteregister');
    assert.equal(kern(smal, 'vormen_totaal'), 2);
    assert.equal(kern(smal, 'gemeenten_getoetst'), 3);
    assert.equal(smal.items.length, 2);
    assert.equal(smal.registerpoort.ok, true, 'het kleine register haalt de registerpoort niet; dan meet deze toets een fout register');
  });

  test('het echte register levert meer op, en de twee uitkomsten verschillen', () => {
    assert.ok(kern(vol, 'vormen_totaal') > kern(smal, 'vormen_totaal'));
    assert.ok(kern(vol, 'gemeenten_getoetst') > kern(smal, 'gemeenten_getoetst'));
    assert.ok(vol.items.length > smal.items.length);
  });

  test('de GERENDEERDE pagina van het kleine register draagt het grote getal niet', () => {
    const tekst = productpagina(smal);
    assert.match(tekst, /2 vormen/);
    assert.ok(
      !tekst.includes(`${kern(vol, 'vormen_totaal')} vormen`),
      'de pagina van het kleine register draagt de telling van het echte register; '
      + 'dan komt dat getal niet uit de meegegeven voorraad',
    );
  });
});

describe('gemeentelijke-energieprofielen — het product volgt de profielindex', () => {
  const vol = gemeenteprofielen({ peildatum: PEIL });
  const index = laadIndex();
  const gemeenten = laadGemeenten();

  const klein = {
    ...index,
    profielen: (index.profielen || []).filter((p) => ['GM0014', 'GM1700'].includes(p.identificatie)),
  };
  const tweeGemeenten = gemeenten.filter((g) => ['0014', '1700'].includes(g.gemeentecode));
  const smal = gemeenteprofielen({ peildatum: PEIL, index: klein, gemeenten: tweeGemeenten });

  test('twee profielen in de index leveren twee profielen in het product op', () => {
    assert.equal(klein.profielen.length, 2, 'de twee gekozen identificaties staan niet meer in de index');
    assert.equal(kern(smal, 'profielen'), 2);
    assert.equal(smal.items.length, 2);
  });

  test('de landelijke som volgt de twee profielen en niet de 342', () => {
    assert.ok(kern(vol, 'panden_totaal') > kern(smal, 'panden_totaal'));
    assert.ok(kern(vol, 'profielen') > kern(smal, 'profielen'));
  });

  test('de GERENDEERDE pagina van de kleine index draagt het grote getal niet', () => {
    const tekst = productpagina(smal);
    assert.match(tekst, /2 profielen/);
    assert.ok(
      !tekst.includes(`${kern(vol, 'profielen')} profielen`),
      'de pagina van de kleine index draagt de telling van de volledige index',
    );
  });
});

describe('wetgevingsmonitor — het product volgt het verplichtingenregister', () => {
  const vol = maakWetgevingsproduct({ peildatum: PEIL });
  const register = laadVerplichtingen();
  const klein = { ...register, verplichtingen: register.verplichtingen.slice(0, 2) };
  const smal = maakWetgevingsproduct({ peildatum: PEIL, verplichtingen: klein });

  test('twee verplichtingen leveren twee verplichtingen op', () => {
    assert.equal(klein.verplichtingen.length, 2);
    assert.equal(kern(smal, 'verplichtingen'), 2);
    assert.equal(smal.items.length, 2);
  });

  test('het echte register levert meer op', () => {
    assert.ok(kern(vol, 'verplichtingen') > kern(smal, 'verplichtingen'));
    assert.ok(vol.items.length > smal.items.length);
  });

  test('de GERENDEERDE pagina van het kleine register draagt het grote getal niet', () => {
    const tekst = productpagina(smal);
    assert.match(tekst, /2 verplichtingen/);
    assert.ok(
      !tekst.includes(`${kern(vol, 'verplichtingen')} verplichtingen`),
      'de pagina van het kleine register draagt de telling van het echte register',
    );
  });
});

describe('collectieve-energieprojecten — het product volgt het initiatievenregister', () => {
  const vol = initiatievenmonitor({ peildatum: PEIL });
  const register = laadInitiatieven();
  const klein = {
    ...register,
    initiatieven: register.initiatieven.filter((i) => ['gmb-2025-468361', 'gmb-2026-129332'].includes(i.sleutel)),
  };
  const smal = initiatievenmonitor({ peildatum: PEIL, register: klein });

  test('twee bekendmakingen leveren twee bekendmakingen op', () => {
    assert.equal(klein.initiatieven.length, 2, 'de twee gekozen publicatiekenmerken staan niet meer in het register');
    assert.equal(kern(smal, 'publicaties_totaal'), 2);
    assert.equal(smal.items.length, 2);
    assert.equal(smal.registerpoort.getoetst, 2);
    assert.equal(smal.registerpoort.afgekeurd, 0);
  });

  test('de twee gekozen regels hebben twee verschillende soorten, en dat is in het product te zien', () => {
    assert.equal(kern(smal, 'soorten'), 2);
    assert.equal(kern(smal, 'gemeenten_met_publicatie'), 2);
    /* GEEN DUBBELINGVERDENKING MEER: de twee gekozen regels hebben een andere
       soort in een ander gebied. Bij het echte register zijn het er twee. */
    assert.equal(kern(smal, 'mogelijke_dubbelingen'), 0);
    assert.ok(kern(vol, 'mogelijke_dubbelingen') > 0);
  });

  test('de noemer komt uit een ANDER deel van het register dan de telling', () => {
    /* `metingen` blijft in het kleine register ongemoeid. Zou het getal van de
       noemer met de publicaties meebewegen, dan kwam het niet uit `metingen`
       maar uit de lijst — en dan is de noemer een afgeleide van zichzelf. */
    assert.equal(kern(smal, 'treffers_in_de_bron'), kern(vol, 'treffers_in_de_bron'));
    assert.ok(kern(vol, 'publicaties_totaal') > kern(smal, 'publicaties_totaal'));
  });

  test('de GERENDEERDE pagina van het kleine register draagt het grote getal niet', () => {
    const tekst = productpagina(smal);
    assert.match(tekst, /2 publicaties/);
    assert.ok(
      !tekst.includes(`${kern(vol, 'publicaties_totaal')} publicaties`),
      'de pagina van het kleine register draagt de telling van het echte register',
    );
  });

  test('een waarde die NERGENS in deze repository staat, komt tot op de pagina', () => {
    /* HET STERKSTE BEWIJS VAN HERKOMST DAT EEN TOETS KAN GEVEN. '2019-02-03'
       staat in geen enkel bestand van deze repository (gemeten met grep op
       5 december 2026, nul treffers). Komt die datum op de gerenderde pagina
       terecht nadat hij in het meegegeven register is gezet, dan leest dit
       product die pagina uit de meegegeven voorraad en uit niets anders.

       EN DE ANDERE KANT OP: zonder die voorraad staat hij er niet. Dat is de
       tweede helft van de koppeling, en zonder haar zou een pagina die de datum
       altijd draagt deze toets ook halen. */
    const gemuteerd = {
      ...register,
      initiatieven: register.initiatieven.map((i) => (i.sleutel === 'gmb-2026-129332'
        ? { ...i, publicatiedatum: '2019-02-03' }
        : i)),
    };
    const na = initiatievenmonitor({ peildatum: PEIL, register: gemuteerd });
    const paginaNa = bestandenVoor(na).find((b) => b.pad.endsWith('gmb-2026-129332.html'));
    const paginaVoor = bestandenVoor(vol).find((b) => b.pad.endsWith('gmb-2026-129332.html'));

    assert.ok(paginaNa.inhoud.includes('2019-02-03'), 'de meegegeven datum komt niet op de pagina');
    assert.ok(!paginaVoor.inhoud.includes('2019-02-03'), 'de datum staat ook zonder de mutatie op de pagina');
    assert.equal(na.actualiteit.oudste_publicatie, '2019-02-03');
    assert.ok(na.grafieken.find((g) => g.sleutel === 'per_jaar').posten.some((p) => p.label === '2019'));
    assert.ok(!vol.grafieken.find((g) => g.sleutel === 'per_jaar').posten.some((p) => p.label === '2019'));
  });
});

describe('er is geen fixture in deze laag', () => {
  test('geen enkele productmodule noemt een fixturepad IN CODE', () => {
    /* OP DE CODE EN NIET OP DE BESCHRIJVING. De koppen van deze modules
       BESPREKEN de fixtures van het bulletin — `transportmonitor.mjs` noemt
       `test/fixtures/besluittekst-*.html` met zoveel woorden als het ding dat
       §26 onvoldoende vindt. Een poort die zijn eigen uitleg leest, vuurt
       daarop en bewijst niets. Commentaar en tekenreeksen gaan er daarom
       eerst uit, met `zonderCommentaar()` en `zonderTekenreeksen()`. */
    const map = new URL('../producten/', import.meta.url);
    const namen = readdirSync(map).filter((n) => n.endsWith('.mjs'));
    assert.equal(namen.length, 9, 'er is een module bij of af in producten/; dan dekt deze toets niet alles');
    for (const n of namen) {
      const code = zonderTekenreeksen(zonderCommentaar(readFileSync(new URL(n, map), 'utf8')));
      assert.ok(!/fixtures?/i.test(code), `${n} verwijst in CODE naar een fixture`);
      assert.ok(!/\bfetch\s*\(/.test(code), `${n} roept fetch aan`);
    }
  });

  test('elk gevuld product noemt het registerbestand waaruit het komt', () => {
    /* DE HERKOMST STAAT IN HET PRODUCT ZELF EN NIET ALLEEN IN DEZE TOETS. Een
       lezer van de uitgifte moet kunnen zien welk register hij voor zich heeft;
       een versie zonder bestand is een versie van niets. */
    const producten = [
      [transportmonitor({ peildatum: PEIL }), 'Transportvormenregister'],
      [maakWetgevingsproduct({ peildatum: PEIL }), 'Verplichtingenregister'],
      [initiatievenmonitor({ peildatum: PEIL }), 'Initiatievenregister'],
    ];
    for (const [p, naam] of producten) {
      const metWaarde = (p.kerncijfers || []).filter((c) => c.waarde !== null);
      assert.ok(metWaarde.length > 0, `${p.sleutel} draagt geen enkel gevuld kerncijfer`);
      assert.ok(
        metWaarde.some((c) => String(c.bron || '').includes(naam)),
        `geen enkel kerncijfer van ${p.sleutel} noemt '${naam}' als bron`,
      );
      for (const c of metWaarde) {
        assert.match(String(c.gemeten), /^\d{4}-\d{2}-\d{2}$/, `${p.sleutel}.${c.sleutel} zonder meetdatum`);
      }
    }
  });
});
