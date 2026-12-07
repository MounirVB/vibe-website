/* ============================================================================
   TOETS — DE INGANG VANAF DE LOKALE WEBSITE (G-384d9d78, §16)
   ----------------------------------------------------------------------------
   TWEE SOORTEN TOETSEN, en het onderscheid is met reden.

   1. OP SYNTHETISCHE PRODUCTEN. De scheiding toegestaan/voorbereid en de zes
      poorten zijn te toetsen zonder 342 gemeenteprofielen te bouwen. Een toets
      die `bouwUitgifte()` aanroept, duurt minuten en meet dan de bouwers mee;
      die hebben hun eigen 409 toetsen in deze map.

   2. OP HET ARTEFACT DAT ER WERKELIJK STAAT. `beheer/informatieproducten.html`
      en de bundel in `uitvoer/authority/producten/` liggen in deze boom. Een
      toets die alleen het model leest, zou een weggerenderde bronregel niet
      zien — dat is de les die boven `producten/poort.mjs` staat.

   GEEN AANTAL EN GEEN VINDPLAATS GEPIND. Er staat hier niet 'vijf producten':
   komt er een zesde bij of valt er een weg, dan hoort deze toets niet in de weg
   te staan. Wat zij eist is de EIGENSCHAP — geen gesloten product als
   informatieproduct, geen leeg product, elk getal met bron en meetdatum — en
   zij drukt de aantallen af.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BUNDELMAP, INGANGPAD, VERWIJZERS, classificeer, gevuldeCijfers, hrefsUit,
  ingangHtml, productlink, toetsIngang,
} from '../ingang.mjs';
import { UITGIFTE } from '../producten/licentiepoort.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/* ------------------------------------------------- synthetische producten */
const cijfer = (over = {}) => ({
  sleutel: 'posten', titel: 'Posten in het register', waarde: 42, eenheid: 'posten',
  bron: 'Proefregister 1.0.0', gemeten: '2026-12-01', ...over,
});

const product = (over = {}) => ({
  sleutel: 'proefproduct', titel: 'Proefproduct', ondertitel: 'een product voor deze toets',
  peildatum: '2026-12-06',
  uitgifte: { stand: UITGIFTE.INTERN, publicatie_mogelijk: false, posten: [], credits: [] },
  kerncijfers: [cijfer()],
  items: [{ sleutel: 'een' }, { sleutel: 'twee' }],
  ...over,
});

describe('een getal telt alleen mee MET een bron en een meetdatum', () => {
  test('een volledig kerncijfer telt', () => {
    assert.equal(gevuldeCijfers(product()).length, 1);
  });

  test('een kerncijfer zonder waarde telt niet', () => {
    assert.equal(gevuldeCijfers(product({ kerncijfers: [cijfer({ waarde: null })] })).length, 0);
  });

  test('een kerncijfer zonder bron telt niet', () => {
    /* §16: "Gebruik actuele echte gegevens." Een getal zonder herkomst is geen
       gegeven maar een bewering, en dan is het product leeg in de zin die §16
       verbiedt — ook al staat er een cijfer. */
    assert.equal(gevuldeCijfers(product({ kerncijfers: [cijfer({ bron: null })] })).length, 0);
  });

  test('een kerncijfer zonder meetdatum telt niet', () => {
    assert.equal(gevuldeCijfers(product({ kerncijfers: [cijfer({ gemeten: null })] })).length, 0);
  });
});

describe('de scheiding tussen geactiveerd en technische voorbereiding', () => {
  test('een gevuld, open product wordt geactiveerd', () => {
    const { toegestaan, voorbereid } = classificeer([product()]);
    assert.equal(toegestaan.length, 1);
    assert.equal(voorbereid.length, 0);
  });

  test('een GESLOTEN product blijft technische voorbereiding, MET de reden', () => {
    /* §16 geeft hier de uitweg letterlijk: "Wanneer openbare
       Capaciteitskaart-herpublicatie niet is toegestaan, behoud de technische
       voorbereiding en activeer andere toegestane informatieproducten." */
    const dicht = product({
      sleutel: 'netcongestiemonitor',
      uitgifte: { stand: UITGIFTE.GESLOTEN, publicatie_mogelijk: false, posten: [] },
      kerncijfers: [cijfer({ waarde: null, bron: null, gemeten: null })],
      items: [{ sleutel: 'kanaal' }],
    });
    const { toegestaan, voorbereid } = classificeer([dicht]);
    assert.equal(toegestaan.length, 0, 'een gesloten product is geen informatieproduct');
    assert.equal(voorbereid.length, 1, 'en het verdwijnt ook niet: de voorbereiding blijft');
    assert.match(voorbereid[0].waarom, /licentiepoort staat dicht/);
  });

  test('een product zonder onderdelen is een leeg informatieproduct', () => {
    const { toegestaan, voorbereid } = classificeer([product({ items: [] })]);
    assert.equal(toegestaan.length, 0);
    assert.match(voorbereid[0].waarom, /geen enkel onderdeel/);
  });

  test('een product met onderdelen maar zonder gevuld getal is óók leeg', () => {
    const { toegestaan, voorbereid } = classificeer([
      product({ kerncijfers: [cijfer({ waarde: null })] }),
    ]);
    assert.equal(toegestaan.length, 0);
    assert.match(voorbereid[0].waarom, /leeg informatieproduct/);
  });
});

describe('de pagina draagt elk getal MET zijn bron en meetdatum in dezelfde regel', () => {
  test('de bronregel staat naast het getal en niet onderaan de pagina', () => {
    const { toegestaan, voorbereid } = classificeer([product()]);
    const html = ingangHtml({ toegestaan, voorbereid, peildatum: '2026-12-06' });
    const regel = html.split('\n').find((r) => r.includes('Posten in het register'));
    assert.ok(regel, 'het getal hoort in de tekst te staan');
    assert.match(regel, /Proefregister 1\.0\.0/, 'de bron hoort in dezelfde regel te staan');
    assert.match(regel, /2026-12-01/, 'de meetdatum hoort in dezelfde regel te staan');
  });

  test('de pagina draagt noindex en nul externe bronnen', () => {
    const { toegestaan, voorbereid } = classificeer([product()]);
    const html = ingangHtml({ toegestaan, voorbereid, peildatum: '2026-12-06' });
    assert.match(html, /name="robots" content="noindex,nofollow,noarchive"/);
    assert.equal(/(src|href)="https?:\/\//.test(html), false,
      'een interne pagina met een externe bron haalt een derde partij binnen op een scherm dat '
      + 'bedrijfsvoering toont');
  });
});

/* --------------------------------------------- de poorten, in een wegwerpboom */
function proefboom({ metLink, metBundel }) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-ingang-toets-'));
  writeFileSync(join(map, 'railpack.json'), JSON.stringify({
    exclude: ['beheer', 'beheer/**', 'uitvoer', 'uitvoer/**'],
  }), 'utf8');
  mkdirSync(join(map, 'beheer'), { recursive: true });
  writeFileSync(join(map, VERWIJZERS[0]),
    metLink
      ? `<a href="/${INGANGPAD.split(/[\\/]/).join('/')}">Informatieproducten</a>`
      : '<p>geen verwijzing</p>',
    'utf8');
  if (metBundel) {
    const doel = join(map, BUNDELMAP, 'proefproduct');
    mkdirSync(doel, { recursive: true });
    writeFileSync(join(doel, 'index.html'), '<p>proef</p>', 'utf8');
    writeFileSync(join(map, BUNDELMAP, 'index.html'), '<p>hub</p>', 'utf8');
  }
  /* De opmaakbestanden die de pagina leent. Zonder deze zou I1 over de CSS
     klagen, en dat is hier niet wat wordt gemeten. */
  for (const css of ['vibe/tokens.css', 'vibe/vibe.css', 'beheer/beheer.css']) {
    const p = join(map, css);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, '/* proef */', 'utf8');
  }
  return map;
}

describe('de poorten I1 tot I6', () => {
  test('met de bundel op schijf en de verwijzing erin staat de poort groen', async () => {
    const map = proefboom({ metLink: true, metBundel: true });
    try {
      const { toegestaan, voorbereid } = classificeer([product()]);
      const html = ingangHtml({ toegestaan, voorbereid, peildatum: '2026-12-06' });
      const uit = await toetsIngang({ html, toegestaan, voorbereid, wortel: map });
      assert.equal(uit.ok, true, uit.bevindingen.map((b) => `${b.code} ${b.waar}: ${b.waarom}`).join(' | '));
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('I1 — zonder de bundel op schijf weigert de poort', async () => {
    /* EEN INGANG MET EEN DODE VERWIJZING IS ERGER DAN GEEN INGANG: zij belooft
       een product dat er niet is. */
    const map = proefboom({ metLink: true, metBundel: false });
    try {
      const { toegestaan, voorbereid } = classificeer([product()]);
      const html = ingangHtml({ toegestaan, voorbereid, peildatum: '2026-12-06' });
      const uit = await toetsIngang({ html, toegestaan, voorbereid, wortel: map });
      assert.equal(uit.ok, false);
      assert.ok(uit.bevindingen.some((b) => b.code === 'I1'),
        uit.bevindingen.map((b) => b.code).join(', '));
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('I5 — zonder verwijzing vanaf de website weigert de poort', async () => {
    /* DIT IS HET GAT ZELF. G-384d9d78: "de bundel is nergens vanaf de website
       te bereiken". Haalt iemand de link uit beheer/index.html, dan is die
       stand terug — en dan hoort deze poort rood te worden en niet stil te
       blijven. */
    const map = proefboom({ metLink: false, metBundel: true });
    try {
      const { toegestaan, voorbereid } = classificeer([product()]);
      const html = ingangHtml({ toegestaan, voorbereid, peildatum: '2026-12-06' });
      const uit = await toetsIngang({ html, toegestaan, voorbereid, wortel: map });
      assert.equal(uit.ok, false);
      const i5 = uit.bevindingen.find((b) => b.code === 'I5');
      assert.ok(i5, uit.bevindingen.map((b) => b.code).join(', '));
      assert.match(i5.waarom, /wijst niet naar/);
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('I2 — een GESLOTEN product dat tóch als informatieproduct wordt opgevoerd', async () => {
    const map = proefboom({ metLink: true, metBundel: true });
    try {
      const dicht = product({
        uitgifte: { stand: UITGIFTE.GESLOTEN, publicatie_mogelijk: false, posten: [] },
      });
      /* MET DE HAND IN DE VERKEERDE LIJST GEZET, want `classificeer()` doet dat
         nooit. De poort hoort niet van die ene functie af te hangen: wie later
         een eigen lijst aanlegt, loopt tegen I2 aan. */
      const toegestaan = [{ product: dicht, gevuld: gevuldeCijfers(dicht), items: 2 }];
      const html = ingangHtml({ toegestaan, voorbereid: [], peildatum: '2026-12-06' });
      const uit = await toetsIngang({ html, toegestaan, voorbereid: [], wortel: map });
      assert.equal(uit.ok, false);
      assert.ok(uit.bevindingen.some((b) => b.code === 'I2'));
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('I6 — een boom zonder excludelijst laat de ingang publiek worden', async () => {
    const map = proefboom({ metLink: true, metBundel: true });
    try {
      writeFileSync(join(map, 'railpack.json'), JSON.stringify({ exclude: ['scripts/**'] }), 'utf8');
      const { toegestaan, voorbereid } = classificeer([product()]);
      const html = ingangHtml({ toegestaan, voorbereid, peildatum: '2026-12-06' });
      const uit = await toetsIngang({ html, toegestaan, voorbereid, wortel: map });
      assert.equal(uit.ok, false);
      const i6 = uit.bevindingen.filter((b) => b.code === 'I6');
      assert.equal(i6.length, 2, 'zowel de ingang als de bundel hoort buiten het artefact te vallen');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });
});

/* ============================================================================
   HET ARTEFACT DAT ER WERKELIJK STAAT
   ========================================================================== */
describe('de ingang die in deze boom ligt', () => {
  const pad = join(WORTEL, INGANGPAD);

  test('de pagina bestaat en wordt vanaf de beheerschil aangewezen', () => {
    assert.ok(existsSync(pad), `${INGANGPAD} bestaat niet; draai `
      + '`node scripts/authority/maak-ingang.mjs --schrijf`');
    const verwijzer = readFileSync(join(WORTEL, VERWIJZERS[0]), 'utf8');
    assert.ok(verwijzer.includes(`href="/${INGANGPAD.split(/[\\/]/).join('/')}"`),
      `${VERWIJZERS[0]} wijst niet naar de ingang`);
  });

  test('elke verwijzing op de pagina bestaat in deze boom', () => {
    const hrefs = hrefsUit(readFileSync(pad, 'utf8'));
    assert.ok(hrefs.length > 0, 'een ingang zonder verwijzingen is geen ingang');
    const dood = hrefs.filter((h) => !existsSync(join(WORTEL, h.replace(/^\/+/, ''))));
    assert.deepEqual(dood, [], `dode verwijzing(en): ${dood.join(', ')}`);
    console.log(`  verwijzingen nagemeten: ${hrefs.length}`);
  });

  test('geen GESLOTEN product staat in de geactiveerde lijst', () => {
    /* GEKRUIST TEGEN HET PRODUCT ZELF en niet tegen het model: elke
       productpagina in de bundel draagt haar eigen regel "Stand: …". Zou deze
       toets de classificatie van `ingang.mjs` opnieuw uitrekenen, dan las zij
       haar eigen uitkomst. */
    const html = readFileSync(pad, 'utf8');
    const geactiveerd = html.split('Technische voorbereiding')[0];
    const links = hrefsUit(geactiveerd).filter((h) => h.includes('/producten/'));
    assert.ok(links.length > 0, 'er hoort minstens één geactiveerd product te staan');
    const gesloten = [];
    for (const h of links) {
      const p = join(WORTEL, h.replace(/^\/+/, ''));
      if (!existsSync(p)) continue;
      if (/Stand:\s*GESLOTEN/.test(readFileSync(p, 'utf8'))) gesloten.push(h);
    }
    assert.deepEqual(gesloten, [],
      `${gesloten.length} gesloten product(en) staan als informatieproduct op de ingang: `
      + `${gesloten.join(', ')}. §16 vraagt de technische voorbereiding te BEHOUDEN en andere `
      + 'producten te activeren, niet een leeg product als product op te voeren.');
    console.log(`  geactiveerde producten op de pagina: ${links.length - 1}`);
  });

  test('de bundel ligt buiten het gepubliceerde artefact', () => {
    const rp = JSON.parse(readFileSync(join(WORTEL, 'railpack.json'), 'utf8'));
    for (const p of ['beheer', 'uitvoer']) {
      assert.ok(rp.exclude.includes(p) && rp.exclude.includes(`${p}/**`),
        `railpack.json sluit '${p}' niet uit; dan wordt deze lokale ingang een publicatie`);
    }
  });

  test('de productlink volgt de slug van het product en niet een eigen naam', () => {
    assert.equal(productlink({ sleutel: 'Netcongestie Monitor' }),
      `/${BUNDELMAP.split(/[\\/]/).join('/')}/netcongestie-monitor/index.html`);
  });
});
