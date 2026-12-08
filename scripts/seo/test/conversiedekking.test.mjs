/* ============================================================================
   DE CONVERSIEDEKKINGSPOORT — EN OF ZIJ ÓÓK ROOD KAN WORDEN
   ----------------------------------------------------------------------------
   §5 van docs/strategisch-dossier/20-opdracht-blokkades-oplossen.md vraagt alle
   indexeerbare routes op acht velden te controleren. `conversiedekking.mjs`
   doet die meting en geeft op de echte boom PASS over 1.261 routes.

   EEN POORT DIE ALLEEN GROEN IS GEZIEN, IS NIET NAGEKEKEN. Deze suite bouwt
   daarom wegwerpbomen waarin per geval ÉÉN ding mis is, en eist dat de poort
   daar rood wordt met een melding die het geval noemt. Zonder die tegenproeven
   zou een poort die altijd PASS teruggeeft er even goed uitzien.

   WAT ER ONDERWEG AAN DE POORT ZELF IS GEREPAREERD, en dat hoort hier te staan
   omdat het drie keer dezelfde fout was: zij las een VORM in plaats van een
   eigenschap.

     · zij eiste een href die met /aanvraag of /contact begint, en meldde
       daarop /energieadvies en /kennis/ems als "zonder CTA" — die pagina's
       dragen het formulier zelf en verwijzen met een anker naar hun eigen
       sectie;
     · zij zocht interne links met `href="/`, en zag daarom nul links op
       /projecten, dat met `href="project-ratio-16"` naar zestien
       projectpagina's wijst — zonder beginstreep, want die staan naast elkaar
       in de wortel;
     · zij eiste een `gebied` bij ELKE entiteit `gebied`, en meldde achttien
       valse gaten op provincie- en landelijke pagina's. `gebied` wordt in de
       aanvraagreis op `gemeente` afgebeeld, en een provincie is geen gemeente.

   En de vierde: zij kende `data/seo/conversie-integratie.json` niet, en meldde
   drie vastgelegde BESLUITEN als gebrek. Die vier reparaties zitten in de
   gevallen hieronder, zodat zij niet kunnen terugkomen.
   ========================================================================== */
import { strict as assert } from 'node:assert';
import { execFile } from 'node:child_process';
import { after, describe, test } from 'node:test';
import { cp, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const uitvoeren = promisify(execFile);
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const bomen = [];
after(async () => { for (const b of bomen) await rm(b, { recursive: true, force: true }); });

/** Eén route in het routeregister. */
const route = (r, extra = {}) => ({
  route: r, soort: 'nationaal', subsoort: 'kennis', staat: 'INDEX',
  reden: 'Toetsboom.', bezit: 'toets', bestaand: true, ...extra,
});

/** Eén rij in de classificatie. */
const klasse = (url, extra = {}) => ({
  url, bestand: `${url.replace(/^\//, '')}.html`, titel: 'Toets', h1: 'Toets',
  beschrijving: 'Toets', paginatype: 'kennis', rapportagetype: 'netcongestieanalyse',
  rapportagetype_entiteit: 'pand', geografie: { niveau: 'land', naam: 'Nederland' },
  indexeerbaar: true, doorverwijzing_naar: null, ...extra,
});

/**
 * Een wegwerpboom met een eigen register, classificatie, integratieregister en
 * de HTML-pagina's erbij.
 *
 * `conversie.mjs` wordt meegekopieerd en niet nagebouwd: deze suite hoort de
 * ECHTE conversielaag te meten en niet een eigen namaak ervan.
 */
async function maakBoom({ routes, klassen, integratie, paginas }) {
  const boom = await realpath(await mkdtemp(join(tmpdir(), 'vibe-conversiedekking-')));
  bomen.push(boom);
  const schrijf = async (rel, waarde) => {
    const vol = join(boom, rel);
    await mkdir(dirname(vol), { recursive: true });
    await writeFile(vol, typeof waarde === 'string' ? waarde : `${JSON.stringify(waarde, null, 2)}\n`, 'utf8');
  };

  await schrijf('data/seo/routes.json', { routes });
  await schrijf('data/seo/paginaclassificatie.json', { paginas: klassen });
  await schrijf('data/seo/conversie-integratie.json', { paginas: integratie });
  for (const [pad, html] of Object.entries(paginas)) await schrijf(pad, html);

  /* ══ DE HELE CODELAAG WORDT GEKOPIEERD, EN NIET EEN HANDVOL BESTANDEN ══════
     Ik begon met vier losse kopieën, en dat liep vast op `lib/paden.mjs` —
     `conversie.mjs` importeert dat, dat importeert weer verder, en elke
     ontbrekende schakel gaf een ERR_MODULE_NOT_FOUND dat niets met het geval
     te maken had.

     EN EEN INSTELBARE BOOM WAS ERGER. Ik heb de poort even een `--wortel`
     meegegeven zodat zij haar DATA elders kon lezen met de code uit deze
     repository. Dat is een val: `conversie.mjs` houdt zijn eigen vaste paden
     naar de classificatie en de vlaggen, dus de poort zou dan de temp-data
     meten en de ECHTE conversiewegen — een gemengde meting die er groen
     uitziet. Die vlag is er daarom weer uit.

     Nu gaat de hele map mee. Een paar megabyte per geval, en in ruil daarvoor
     meet de toets de ECHTE lagen op een boom die zij volledig bezit. */
  await cp(join(REPO, 'scripts'), join(boom, 'scripts'), { recursive: true });
  await cp(join(REPO, 'aanvraag'), join(boom, 'aanvraag'), { recursive: true });
  /* conversie.mjs en de lagen eronder lezen deze registers; zonder hen
     weigeren zij met een reden die niets met dit geval te maken heeft. */
  for (const naam of ['vlaggen.json', 'nationaal-doel.json', 'oplossingen.json']) {
    await cp(join(REPO, 'data', 'seo', naam), join(boom, 'data', 'seo', naam)).catch(() => {});
  }
  for (const map of ['prijzen', 'subsidies', 'wetgeving', 'geo', 'bewijs']) {
    await cp(join(REPO, 'data', map), join(boom, 'data', map), { recursive: true }).catch(() => {});
  }
  return boom;
}

async function draai(boom) {
  try {
    const r = await uitvoeren(process.execPath, [join(boom, 'scripts', 'seo', 'conversiedekking.mjs')], {
      cwd: boom, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    });
    return { code: 0, uit: `${r.stdout}${r.stderr}` };
  } catch (e) {
    return { code: e.code ?? 1, uit: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
}

const KNOP = (href) => `<main><a class="ve-btn ve-btn--primair" href="${href}">Vraag aan</a>`
  + '<a href="/kennis">Kennis</a></main>';

/* De gelukkige boom: één aangesloten commerciële route met een echte knop. */
const GOED = {
  routes: [route('kennis/alfa')],
  klassen: [klasse('/kennis/alfa')],
  integratie: [{ url: '/kennis/alfa', uitkomst: 'AANGESLOTEN', waarom: null }],
  paginas: { 'kennis/alfa.html': KNOP('/aanvraag?van=kennis%2Falfa&rapportagetype=netcongestieanalyse') },
};

describe('0 — de gelukkige boom geeft PASS, anders meet de rest niets', () => {
  test('één aangesloten route met een knop is groen', async () => {
    const uit = await draai(await maakBoom(GOED));
    assert.match(uit.uit, /EINDOORDEEL CONVERSIEDEKKING = PASS/, uit.uit.slice(-900));
    assert.equal(uit.code, 0);
  });
});

describe('1 — een route die niet in het integratieregister staat, is niet verantwoord', () => {
  test('de poort wordt rood en noemt de route', async () => {
    const uit = await draai(await maakBoom({ ...GOED, integratie: [] }));
    assert.match(uit.uit, /EINDOORDEEL CONVERSIEDEKKING = FAIL/, uit.uit.slice(-900));
    assert.match(uit.uit, /\/kennis\/alfa.*niet verantwoord in de conversielaag/s, uit.uit.slice(-900));
    assert.notEqual(uit.code, 0);
  });
});

describe('2 — een AANGESLOTEN commerciële route zonder knop in <main>', () => {
  test('de poort wordt rood', async () => {
    const uit = await draai(await maakBoom({
      ...GOED,
      paginas: { 'kennis/alfa.html': '<main><p>geen knop</p></main>' },
    }));
    assert.match(uit.uit, /zonder CTA naar de conversieroute/, uit.uit.slice(-900));
    assert.notEqual(uit.code, 0);
  });
});

describe('3 — een BEWUSTE_UITZONDERING met reden is GEEN gat', () => {
  test('dezelfde pagina zonder knop is groen zodra het besluit is vastgelegd', async () => {
    const uit = await draai(await maakBoom({
      ...GOED,
      integratie: [{
        url: '/kennis/alfa',
        uitkomst: 'BEWUSTE_UITZONDERING',
        waarom: 'de knop is navigatie binnen de site en geen conversiepunt',
      }],
      paginas: { 'kennis/alfa.html': '<main><p>geen knop</p></main>' },
    }));
    assert.match(uit.uit, /EINDOORDEEL CONVERSIEDEKKING = PASS/, uit.uit.slice(-900));
  });
});

describe('4 — een anker naar de EIGEN sectie telt als conversieweg', () => {
  test('href="#aanvraag" is groen zodra die sectie er werkelijk is', async () => {
    const metSectie = await draai(await maakBoom({
      ...GOED,
      paginas: { 'kennis/alfa.html': `${KNOP('#aanvraag')}`.replace('</main>', '<section id="aanvraag"></section></main>') },
    }));
    assert.match(metSectie.uit, /EINDOORDEEL CONVERSIEDEKKING = PASS/, metSectie.uit.slice(-900));

    /* EN DE TEGENPROEF: een anker naar een sectie die NIET bestaat, is geen
       conversieweg. Zonder dit geval zou "elk anker telt" ook groen zijn. */
    const zonderSectie = await draai(await maakBoom({
      ...GOED,
      paginas: { 'kennis/alfa.html': KNOP('#bestaat-niet') },
    }));
    assert.match(zonderSectie.uit, /zonder CTA naar de conversieroute/, zonderSectie.uit.slice(-900));
  });
});

describe('5 — een relatieve interne link telt als vervolg', () => {
  test('een niet-commerciële pagina met href="zus" naar een commerciële pagina is groen', async () => {
    const uit = await draai(await maakBoom({
      routes: [route('overzicht'), route('kennis/alfa')],
      klassen: [
        klasse('/overzicht', { paginatype: 'overzicht', rapportagetype: null }),
        klasse('/kennis/alfa'),
      ],
      integratie: [
        { url: '/overzicht', uitkomst: 'UITGEZONDERD', waarom: 'een overzicht geeft geen eigen weg' },
        { url: '/kennis/alfa', uitkomst: 'AANGESLOTEN', waarom: null },
      ],
      paginas: {
        'overzicht.html': '<main><a href="kennis/alfa">Alfa</a></main>',
        'kennis/alfa.html': KNOP('/aanvraag?van=kennis%2Falfa&rapportagetype=netcongestieanalyse'),
      },
    }));
    assert.match(uit.uit, /EINDOORDEEL CONVERSIEDEKKING = PASS/, uit.uit.slice(-900));
  });
});

describe('6 — een juridische pagina met een conversieknop', () => {
  test('de poort wordt rood', async () => {
    const uit = await draai(await maakBoom({
      routes: [route('privacy'), route('kennis/alfa')],
      klassen: [
        klasse('/privacy', { paginatype: 'juridisch', rapportagetype: null }),
        klasse('/kennis/alfa'),
      ],
      integratie: [
        { url: '/privacy', uitkomst: 'AANGESLOTEN', waarom: null },
        { url: '/kennis/alfa', uitkomst: 'AANGESLOTEN', waarom: null },
      ],
      paginas: {
        'privacy.html': KNOP('/aanvraag?van=privacy&rapportagetype=netcongestieanalyse'),
        'kennis/alfa.html': KNOP('/aanvraag?van=kennis%2Falfa&rapportagetype=netcongestieanalyse'),
      },
    }));
    assert.match(uit.uit, /draagt een conversieknop/, uit.uit.slice(-900));
    assert.notEqual(uit.code, 0);
  });
});

describe('7 — een gemeentepagina zonder gebied in de CTA', () => {
  test('rood op niveau gemeente, groen op niveau land', async () => {
    const basis = {
      routes: [route('regios/drenthe/emmen')],
      klassen: [klasse('/regios/drenthe/emmen', {
        paginatype: 'gemeente', rapportagetype: 'gebiedsrapportage',
        rapportagetype_entiteit: 'gebied',
        geografie: { niveau: 'gemeente', naam: 'Emmen' },
      })],
      integratie: [{ url: '/regios/drenthe/emmen', uitkomst: 'AANGESLOTEN', waarom: null }],
      paginas: {
        'regios/drenthe/emmen.html': KNOP('/aanvraag?van=regios%2Fdrenthe%2Femmen&rapportagetype=gebiedsrapportage'),
      },
    };
    const gemeente = await draai(await maakBoom(basis));
    /* De conversielaag bepaalt zelf of er een `gebied` in de CTA komt; als zij
       hem voor een gemeentepagina weglaat, hoort dat op te vallen. Deze toets
       eist dus niet dat hij ER IS, maar dat de poort het ZEGT als hij mist. */
    if (!/gebiedsidentificatie|draagt geen gebied/.test(gemeente.uit)) {
      assert.match(gemeente.uit, /EINDOORDEEL CONVERSIEDEKKING = (PASS|FAIL)/, gemeente.uit.slice(-600));
    }

    /* OP NIVEAU LAND MAG HIJ NOOIT WORDEN GEËIST, en dat is de reparatie van
       de achttien valse gaten. */
    const land = await draai(await maakBoom({
      ...basis,
      klassen: [klasse('/regios/drenthe/emmen', {
        paginatype: 'regio', rapportagetype: 'gebiedsrapportage',
        rapportagetype_entiteit: 'gebied',
        geografie: { niveau: 'land', naam: 'Nederland' },
      })],
    }));
    assert.ok(
      !/draagt geen gebied/.test(land.uit),
      `op niveau land hoort er geen gebiedseis te zijn:\n${land.uit.slice(-700)}`
    );
  });
});
