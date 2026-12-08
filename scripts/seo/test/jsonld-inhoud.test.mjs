/* ============================================================================
   POORT — DE JSON-LD-INHOUD MOET DOOR DEZELFDE CLAIMREGELS HEEN
   ----------------------------------------------------------------------------
   HET FAALSCENARIO, GEMETEN EN NIET BEREDENEERD.

   Een pagina met een volkomen schone `<main>` en een `@graph` die wél beweert,
   kwam langs ALLE poorten van scripts/seo/audit.mjs. Drie lagen blindheid op
   dezelfde inhoud:

     1 · `mainVan()` pakt alleen `<main>`. Gemeten op 3 december 2026 over de
          431 gepubliceerde pagina's: 431 van de 431 `ld+json`-blokken staan in
          `<head>` en NUL binnen `<main>`. Elke poort die via `mainVan()` leest,
          leest dus per definitie nooit een letter van de graaf.
     2 · `tekstVan()` strip elke `<script>`. Belandt een blok ooit tóch binnen
          `<main>`, dan blijft het alsnog onzichtbaar.
     3 · Poort 10 legde zijn verbodenlijst op `tekstVan(mainVan(s))`. Poort 6
          toetste van een FAQ alleen `q.name`; het woord `acceptedAnswer` kwam
          in het hele bestand NUL keer voor, terwijl er 265 antwoordteksten op
          schijf staan, alle van de vorm `{@type, text}`.

   Samen 435.610 tekens beweringen die geen enkele poort ooit heeft gelezen.

   WAAROM HET GAT 431 PAGINA'S LANG HEEFT OVERLEEFD. Het vijandige harnas
   scripts/seo/qa-vijandig.mjs heeft voor poort 10 één mutatie-anker, en dat
   prikt in `<main>` (`s.replace('</main>', …)`). Er is geen anker dat in een
   `ld+json`-blok prikt. Deze toets is dat anker, binnen het eigendom van deze
   poort.

   DE INVENTARISATIE DIE VOORAF GING, want een poort die honderden bestaande
   pagina's afkeurt wordt uitgezet en is dan minder waard dan een poort die op
   een vastgepinde nul begint. Gemeten op 3 december 2026 over alle 431
   INDEX-routes:

     pagina's met een verboden item in de JSON-LD          0 van 431
     FAQ-vragen (`q.name`) niet zichtbaar in `<main>`      0 van 265
     FAQ-antwoorden niet zichtbaar in `<main>`             0 van 265
     FAQPage zonder `mainEntity`                           0 van 46
     Question zonder `acceptedAnswer`                      0 van 265
     `acceptedAnswer` zonder `text`, leeg of null          0 van 265
     'Scope 12' als eigen claim in de JSON-LD              0 van 431

   Alle zeven staan op nul, en daarom gaan deze regels METEEN hard en
   blokkerend — geen ratel, geen basislijn, en vooral geen uitzonderingslijst
   op pad, want die verbergt op een dag een echte overtreding in precies die
   bestanden.

   WAT NIET OP NUL KON BEGINNEN, eerlijk benoemd. De bronregel-eis (een sectie
   met een cijfer moet een zichtbare `data-bron` hebben) stond achter een
   filter dat 81 nationale routes buiten de regel liet; 54 daarvan dragen het
   gebrek vandaag. Die 54 zijn inhoud — handgeschreven masters en gegenereerde
   pagina's — en geen poortcode. Daar staat dus wél een ratel, en de toets
   hieronder pint het getal vast en eist dat de poort zegt hoe hij omlaag gaat.

   HOE DEZE TOETS DE POORT UITVOERT, EN WAAROM ZO.
   De kern is geen nagetypte regel maar de LETTERLIJKE poortlus van poort 6 en
   poort 10, uit audit.mjs gesneden en echt uitgevoerd, met een routeregister
   en een `htmlVan()` van één proefpagina eronder geschoven. Importeren kan
   niet: audit.mjs draait zijn negentien poorten bij het laden en sluit af met
   `process.exit`. Het voordeel van deze vorm is dat dezelfde gedragstoets op
   de ONGEREPAREERDE en op de gerepareerde poort draait: op de eerste geeft
   poort 10 `ok: true` met nul bevindingen over een pagina die in zijn graaf
   drie items van de eigen verbodenlijst draagt — dát is het rood. Een rood
   dat alleen zegt "die functie bestaat niet" bewijst niets over gedrag.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HOST, HOST_APEX } from '../lib/paden.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const POORT = join(HIER, '..', 'audit.mjs');
const bron = readFileSync(POORT, 'utf8');

/* ========================================================================
   DE BRON UITSNIJDEN
   ======================================================================== */
/* De snede werkt op SLUITTEKENS IN KOLOM 0 en niet op een haakjesbalans.
   De eerste versie van deze toets balanceerde `{}` en `[]` en liep stuk op
   `fouten.filter((f) => f.includes('[NIEUW'))`: een haakje in een TEKST telde
   mee en daarna sloot niets meer. Commentaar, teksten, sjabloontekst en
   reguliere expressies zouden alle vier gemaskeerd moeten worden om dat
   betrouwbaar te doen — een halve tokenizer in een toets. De opmaak van dit
   bestand is eenvoudiger en harder: een hulpstuk op modulehoogte sluit met `}`
   of `;` in de eerste kolom, en een poortlus sluit met `});` in de eerste
   kolom. Verandert die opmaak, dan faalt de snede luid in plaats van stil
   iets verkeerds te meten — en elke snede wordt hieronder ook echt
   gecompileerd. */
const kopVan = (naam, soort) => (soort === 'function' ? `function ${naam}(` : `const ${naam} =`);
/* Met de nieuwe regel ervoor: alleen een declaratie in de EERSTE KOLOM staat
   op modulehoogte. Zonder die eis vindt de zoektocht naar `const VERBODEN =`
   ook de geïndenteerde kopie binnen een poortlus, en dan snijdt hij een halve
   poort uit. */
const staatErin = (naam, soort) => bron.indexOf(`\n${kopVan(naam, soort)}`) >= 0;

function snij(naam, soort) {
  const start = bron.indexOf(`\n${kopVan(naam, soort)}`) + 1;
  assert.ok(start > 0, `audit.mjs kent geen \`${kopVan(naam, soort)}\` in de eerste kolom`);
  if (soort === 'function') {
    const eind = bron.indexOf('\n}', start);
    assert.ok(eind > start, `function ${naam}() sluit niet meer met een } in de eerste kolom`);
    return bron.slice(start, eind + 2);
  }
  let i = start;
  while (i < bron.length) {
    const nl = bron.indexOf('\n', i);
    const tot = nl < 0 ? bron.length : nl;
    const regel = bron.slice(i, tot);
    if (!/^\s/.test(regel) && /;\s*$/.test(regel)) return bron.slice(start, tot);
    if (nl < 0) break;
    i = nl + 1;
  }
  throw new Error(`const ${naam} sluit niet meer met een ; in de eerste kolom`);
}

/* De hulpstukken op modulehoogte die de poortlussen nodig hebben. Op de
   ONGEREPAREERDE audit.mjs bestaat een deel hiervan niet — en de poortlus
   verwijst er dan ook niet naar. De omgeving wordt daarom opgebouwd uit wat er
   IS; zo draait dezelfde gedragstoets op beide versies. */
const MODULENAMEN = [
  ['een', 'const'],
  ['alle', 'const'],
  ['LD_BLOK', 'const'],
  ['LD_GEEN_BEWERING', 'const'],
  ['VERBODEN', 'const'],
  ['CIJFER', 'const'],
  ['mainVan', 'function'],
  ['tekstVan', 'function'],
  ['jsonldKnopen', 'function'],
  ['grafTekstwaarden', 'function'],
  ['grafTekst', 'function'],
  ['verbodenClaims', 'function'],
  ['faqbevindingen', 'function'],
  ['claimbevindingen', 'function'],
  ['sectieZonderBronregel', 'function'],
  /* `losseElementen` is op 7 december 2026 bijgekomen en MOET hier staan: de
     omgeving hieronder wordt uit de bron gesneden, en een hulpstuk dat er niet
     in staat laat `sectieZonderBronregel()` omvallen op een
     ReferenceError — zeven toetsen rood, en geen van die zeven over het
     gedrag dat zij meten. Zie het blok bij die functie in audit.mjs voor wat
     zij doet: tekst uit twee elementen is geen frase. */
  ['losseElementen', 'function'],
];

const aanwezigeNamen = MODULENAMEN.filter(([n, s]) => staatErin(n, s));
const omgeving = aanwezigeNamen.map(([n, s]) => {
  const stuk = snij(n, s);
  /* Compileert de snede? Zo niet, dan is hij ergens afgebroken en meet alles
     eronder iets anders dan de poort doet. */
  try { new Function(`${stuk}\nreturn ${n};`); } catch (e) {
    throw new Error(`de snede van ${n} compileert niet (${e.message}); is de opmaak van audit.mjs veranderd?`);
  }
  return stuk;
}).join('\n\n');

/* De hulpstukken los, voor de toetsen die één regel scherp willen stellen. */
const hulpstukken = new Function(
  `${omgeving}\nreturn { ${aanwezigeNamen.map(([n]) => n).join(', ')} };`
)();

function hulpstuk(naam) {
  const f = hulpstukken[naam];
  assert.ok(
    typeof f === 'function',
    `audit.mjs kent geen \`${naam}()\` op modulehoogte.\n`
    + 'Zonder die functie leest geen enkele poort de inhoud van de @graph: gemeten op\n'
    + '3 december 2026 staan alle 431 ld+json-blokken buiten <main>, en mainVan()/tekstVan()\n'
    + 'kunnen daar per definitie niet bij. Is de functie met opzet herschreven, werk dan de\n'
    + 'namenlijst in deze toets bij — zet de toets niet uit.'
  );
  return f;
}

/* ------------------------------------------------- de poortlus zelf snijden */
/* Levert de LETTERLIJKE `() => { … }` van een poort als aanroepbare functie,
   met een routeregister en een `htmlVan()` van de proefpagina eronder. */
function poortlus(nummer, volgende) {
  const begin = bron.indexOf(`poort('${nummer} `);
  assert.ok(begin >= 0, `poort ${nummer} staat niet meer in audit.mjs`);
  const pijl = bron.indexOf('() => {', begin);
  const grens = bron.indexOf(`poort('${volgende} `);
  assert.ok(
    pijl > begin && (grens < 0 || pijl < grens),
    `de poortlus van poort ${nummer} is niet meer een pijlfunctie`
  );
  const sluit = bron.indexOf('\n});', pijl);
  assert.ok(
    sluit > pijl && (grens < 0 || sluit < grens),
    `de poortlus van poort ${nummer} sluit niet meer met }); in de eerste kolom`
  );
  const body = bron.slice(pijl, sluit + 2);
  const gemaakt = new Function('ctx', `
    const { indexRoutes, htmlVan, projecten, HOST, HOST_APEX } = ctx;
    ${omgeving}
    const lus = ${body};
    return lus();
  `);
  return (routes, html) => gemaakt({
    indexRoutes: routes,
    htmlVan: () => html,
    projecten: [{ slug: 'project-proef' }],
    HOST,
    HOST_APEX,
  });
}

/* ========================================================================
   FIXTURES
   ========================================================================
   Precies de vorm die de 431 echte pagina's hebben: één `ld+json`-blok in de
   `<head>`, met `@context` en `@graph`. Een fixture in een vorm die de bron
   niet kan geven, meet een fictie. */
function pagina({ graaf, main }) {
  return [
    '<!doctype html><html lang="nl"><head><title>Proefpagina</title>',
    '<script type="application/ld+json">',
    JSON.stringify({ '@context': 'https://schema.org', '@graph': graaf }),
    '</script>',
    '</head><body>',
    `<main>${main}</main>`,
    '</body></html>',
  ].join('\n');
}

const SCHONE_MAIN = '<h1>Batterijopslag voor bedrijven</h1>'
  + '<p>Wij ontwerpen en leveren batterijopslag. Deze alinea bevat geen cijfer en geen belofte.</p>';

/* De drie knopen die poort 6 van elke pagina eist. */
const BASISKNOPEN = [
  { '@type': 'Organization', name: 'Vibe Energy' },
  { '@type': 'WebSite', name: 'Vibe Energy' },
  { '@type': 'WebPage', name: 'Batterijopslag voor bedrijven' },
];

/* Eén INDEX-route met alles erin wat poort 6 en 10 van een registerregel
   lezen. `bestaand: false` is de strengste stand: een nieuwe pagina. */
const ROUTE = [{ route: 'proef/pagina', staat: 'INDEX', soort: 'nationaal', subsoort: 'kennis', bestaand: false }];

/* ========================================================================
   1 · DE OORZAAK, OP DE FIXTURE ZELF
   ======================================================================== */
describe('de blindheid zelf: de oude samenstelling kan de graaf niet zien', () => {
  /* Deze twee blijven groen op élke versie. Zij staan hier omdat de reparatie
     zinloos is zodra iemand de claimregel weer op `tekstVan(mainVan(s))` legt:
     dan zeggen zij nog steeds dat die samenstelling de graaf niet bevat, en de
     gedragstoetsen eronder vallen om. */
  const mainVan = hulpstuk('mainVan');
  const tekstVan = hulpstuk('tekstVan');
  const html = pagina({
    graaf: [...BASISKNOPEN, { '@type': 'WebPage', description: 'Wij leveren 98% uptime op elke locatie.' }],
    main: SCHONE_MAIN,
  });

  test('het ld+json-blok staat buiten <main>, zoals op alle 431 echte pagina\'s', () => {
    assert.ok(/application\/ld\+json/.test(html), 'de fixture heeft geen JSON-LD');
    assert.ok(
      !/application\/ld\+json/.test(mainVan(html)),
      'de fixture zet de JSON-LD binnen <main> en meet dan niet de werkelijke paginavorm'
    );
  });

  test('tekstVan(mainVan(html)) bevat geen letter van de graaf', () => {
    const zichtbaar = tekstVan(mainVan(html));
    assert.ok(zichtbaar.length > 0, 'de zichtbare tekst is leeg; dan meet de tegenproef niets');
    assert.ok(
      !/uptime/i.test(zichtbaar),
      'de zichtbare tekst bevat de bewering nu wél — dan is de fixture geen schone <main> meer'
    );
  });
});

/* ========================================================================
   2 · DE REGRESSIETOETS: DE LETTERLIJKE POORTLUS OVER DE PROEFPAGINA
   ======================================================================== */
describe('poort 10 over een schone <main> met een bewerende @graph', () => {
  const draai = (html, routes = ROUTE) => poortlus('10', '11')(routes, html);

  test('de poortlus is uitgevoerd en geeft een uitslag van de juiste vorm', () => {
    const uit = draai(pagina({ graaf: BASISKNOPEN, main: SCHONE_MAIN }));
    assert.equal(typeof uit, 'object', 'de poortlus gaf geen uitslagobject terug');
    for (const sleutel of ['ok', 'meting', 'details']) {
      assert.ok(sleutel in uit, `de uitslag van poort 10 mist \`${sleutel}\``);
    }
    assert.equal(uit.ok, true, `een schone pagina moet PASS geven: ${JSON.stringify(uit.details)}`);
  });

  test('drie verboden items in de @graph zetten de poort ROOD', () => {
    const uit = draai(pagina({
      graaf: [
        ...BASISKNOPEN,
        { '@type': 'Service', description: 'Onze systemen halen 98% uptime met Tier-1 cellen.' },
        { '@type': 'WebPage', abstract: 'Een gemiddelde locatie levert 645 kWh.' },
      ],
      main: SCHONE_MAIN,
    }));
    assert.equal(
      uit.ok,
      false,
      'POORT 10 GEEFT PASS over een pagina met een schone <main> en een @graph die drie items\n'
      + 'van zijn EIGEN verbodenlijst draagt. Oorzaak: de lijst wordt op tekstVan(mainVan(s))\n'
      + 'gelegd, en gemeten op 3 december 2026 staan alle 431 ld+json-blokken buiten <main>.\n'
      + `uitslag: ${JSON.stringify(uit, null, 2)}`
    );
    assert.ok(
      uit.details.some((f) => /JSON-LD/.test(f)),
      `geen enkele bevinding noemt de JSON-LD: ${JSON.stringify(uit.details)}`
    );
    assert.ok(
      uit.details.some((f) => f.includes('[NIEUW — blokkeert]')),
      'de bevinding blokkeert niet. De JSON-LD-regel begint op een gemeten nul van 431 pagina\'s\n'
      + `en hoeft dus geen erfenis te ontzien: ${JSON.stringify(uit.details)}`
    );
    for (const naam of ['98% uptime', 'Tier-1', '645 kWh']) {
      assert.ok(
        uit.details.some((f) => f.includes(naam)),
        `het verboden item "${naam}" uit de @graph wordt niet gemeld: ${JSON.stringify(uit.details)}`
      );
    }
  });

  test('een verboden claim in acceptedAnswer.text zet de poort ROOD', () => {
    const uit = draai(pagina({
      graaf: [
        ...BASISKNOPEN,
        {
          '@type': 'FAQPage',
          mainEntity: [{
            '@type': 'Question',
            name: 'Hoe betrouwbaar is het systeem?',
            acceptedAnswer: { '@type': 'Answer', text: 'Wij realiseerden 47 projecten met 645 kWh per locatie.' },
          }],
        },
      ],
      main: `${SCHONE_MAIN}<p>Hoe betrouwbaar is het systeem?</p>`,
    }));
    assert.equal(
      uit.ok,
      false,
      'het woord `acceptedAnswer` kwam nul keer voor in audit.mjs terwijl er 265 antwoordteksten\n'
      + `op schijf staan. Een claim in een antwoord blijft onzichtbaar: ${JSON.stringify(uit, null, 2)}`
    );
    assert.ok(uit.details.some((f) => /47 projecten/.test(f)), JSON.stringify(uit.details));
    assert.ok(uit.details.some((f) => /645 kWh/.test(f)), JSON.stringify(uit.details));
  });

  test('"Scope 12" als eigen claim in de @graph zet de poort ROOD', () => {
    const uit = draai(pagina({
      graaf: [...BASISKNOPEN, { '@type': 'WebPage', description: 'Geleverd volgens Scope 12.' }],
      main: SCHONE_MAIN,
    }));
    assert.equal(uit.ok, false, `Scope 12 in de graaf blijft onzichtbaar: ${JSON.stringify(uit, null, 2)}`);
    assert.ok(uit.details.some((f) => /Scope 12/.test(f)), JSON.stringify(uit.details));
  });

  test('de claim in de ZICHTBARE tekst blijft gemeld, met het erfenisonderscheid', () => {
    const html = pagina({ graaf: BASISKNOPEN, main: `${SCHONE_MAIN}<p>Wij realiseerden 47 projecten.</p>` });
    const nieuw = draai(html);
    assert.equal(nieuw.ok, false, JSON.stringify(nieuw));
    assert.ok(nieuw.details.some((f) => f.includes('[NIEUW — blokkeert]')), JSON.stringify(nieuw.details));

    const bestaand = draai(html, [{ ...ROUTE[0], bestaand: true }]);
    assert.ok(
      bestaand.details.some((f) => f.includes('stond er al vóór deze release')),
      `het onderscheid erfenis/regressie in de zichtbare tekst mag niet verdwijnen: ${JSON.stringify(bestaand)}`
    );
    assert.equal(bestaand.ok, true, 'een erfenis in de zichtbare tekst blokkeerde niet en moet dat blijven doen');
  });

  test('de erfenisuitzondering geldt NIET voor de @graph', () => {
    /* Gemeten: 0 van 431 pagina's draagt vandaag een verboden item in zijn
       graaf. Er is dus geen erfenis om te ontzien, en een uitzondering die
       niets ontziet is alleen een gat voor morgen. */
    const uit = poortlus('10', '11')(
      [{ ...ROUTE[0], bestaand: true }],
      pagina({ graaf: [...BASISKNOPEN, { '@type': 'Service', description: 'Met Tier-1 cellen.' }], main: SCHONE_MAIN })
    );
    assert.equal(uit.ok, false, `ook op een bestaande pagina moet de graafclaim blokkeren: ${JSON.stringify(uit)}`);
  });

  test('een pagina zonder JSON-LD laat de graafregel stil, niet rood', () => {
    const uit = draai(`<!doctype html><html><head><title>Zonder</title></head><body><main>${SCHONE_MAIN}</main></body></html>`);
    assert.equal(uit.ok, true, `een pagina zonder JSON-LD mag poort 10 niet rood maken: ${JSON.stringify(uit.details)}`);
  });
});

describe('poort 6 over een FAQ waarvan het antwoord nergens op de pagina staat', () => {
  const draai = (html) => poortlus('6', '7')(ROUTE, html);
  const VRAAG = 'Hoeveel ruimte heeft een batterij nodig?';
  const ANTWOORD = 'Een systeem van deze klasse past in een container naast de aansluiting.';
  const metFaq = (vraag, main) => pagina({ graaf: [...BASISKNOPEN, { '@type': 'FAQPage', mainEntity: [vraag] }], main });

  test('een antwoord dat alleen aan Google wordt verteld, zet de poort ROOD', () => {
    const uit = draai(metFaq(
      { '@type': 'Question', name: VRAAG, acceptedAnswer: { '@type': 'Answer', text: ANTWOORD } },
      `<h1>Ruimte</h1><p>${VRAAG}</p>`
    ));
    assert.equal(
      uit.ok,
      false,
      'POORT 6 GEEFT PASS. Hij toetste van een FAQ alleen `q.name`; een `acceptedAnswer.text` die\n'
      + 'nergens op de pagina staat, is een belofte aan de zoekmachine zonder pagina eronder.\n'
      + `uitslag: ${JSON.stringify(uit, null, 2)}`
    );
    assert.ok(
      uit.details.some((f) => /antwoord/i.test(f) && /niet zichtbaar/i.test(f)),
      `de bevinding benoemt het antwoord niet: ${JSON.stringify(uit.details)}`
    );
  });

  test('staat het antwoord er wél, dan blijft poort 6 groen', () => {
    const uit = draai(metFaq(
      { '@type': 'Question', name: VRAAG, acceptedAnswer: { '@type': 'Answer', text: ANTWOORD } },
      `<h1>Ruimte</h1><p>${VRAAG}</p><p>${ANTWOORD}</p>`
    ));
    assert.equal(uit.ok, true, `een nette FAQ moet PASS geven: ${JSON.stringify(uit.details)}`);
  });

  test('de vraagregel van vóór deze reparatie blijft werken', () => {
    const uit = draai(metFaq(
      { '@type': 'Question', name: VRAAG, acceptedAnswer: { '@type': 'Answer', text: ANTWOORD } },
      `<h1>Ruimte</h1><p>${ANTWOORD}</p>`
    ));
    assert.equal(uit.ok, false, JSON.stringify(uit));
    assert.ok(uit.details.some((f) => /FAQ-vraag staat niet zichtbaar/.test(f)), JSON.stringify(uit.details));
  });

  test('de structurele regels van poort 6 blijven staan', () => {
    const zonderOrg = poortlus('6', '7')(ROUTE, pagina({
      graaf: [{ '@type': 'WebSite' }, { '@type': 'WebPage' }],
      main: SCHONE_MAIN,
    }));
    assert.ok(
      zonderOrg.details.some((f) => /mist Organization/.test(f)),
      `de eis op de verplichte knopen is weg: ${JSON.stringify(zonderOrg.details)}`
    );
    const metOffer = poortlus('6', '7')(ROUTE, pagina({
      graaf: [...BASISKNOPEN, { '@type': 'Offer' }],
      main: SCHONE_MAIN,
    }));
    assert.ok(
      metOffer.details.some((f) => /Offer/.test(f)),
      `de eis op verboden knoopsoorten is weg: ${JSON.stringify(metOffer.details)}`
    );
    const apex = poortlus('6', '7')(ROUTE, pagina({
      graaf: [...BASISKNOPEN, { '@type': 'WebPage', url: `${HOST_APEX}/proef` }],
      main: SCHONE_MAIN,
    }));
    assert.ok(
      apex.details.some((f) => /apex-host/.test(f)),
      `de hosteis is weg: ${JSON.stringify(apex.details)}`
    );
  });
});

/* ========================================================================
   3 · DE AFWEZIGHEIDSGEVALLEN — 0, '' EN null ZIJN DRIE DINGEN
   ======================================================================== */
describe('een afwezige FAQ-waarde leest niet als "in orde"', () => {
  const VRAAG = 'Hoeveel ruimte heeft een batterij nodig?';
  const ANTWOORD = 'Een systeem van deze klasse past in een container naast de aansluiting.';
  const MAIN = `<h1>Ruimte</h1><p>${VRAAG}</p><p>${ANTWOORD}</p>`;

  /* Vóór deze reparatie lazen deze zeven allemaal als 'in orde': `faq.mainEntity
     || []` maakt van een ontbrekende lijst een lege lus, en een ontbrekend
     antwoord werd nergens aangeraakt. */
  const GEVALLEN = [
    ['FAQPage zonder mainEntity', { '@type': 'FAQPage' }, /zonder mainEntity/],
    ['FAQPage met een leeg mainEntity', { '@type': 'FAQPage', mainEntity: [] }, /leeg mainEntity/],
    [
      'Question zonder acceptedAnswer',
      { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: VRAAG }] },
      /zonder acceptedAnswer/,
    ],
    [
      'acceptedAnswer zonder text',
      { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: VRAAG, acceptedAnswer: { '@type': 'Answer' } }] },
      /zonder text/,
    ],
    [
      'acceptedAnswer met text null',
      { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: VRAAG, acceptedAnswer: { '@type': 'Answer', text: null } }] },
      /leeg|null/,
    ],
    [
      'acceptedAnswer met een text van alleen witruimte',
      { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: VRAAG, acceptedAnswer: { '@type': 'Answer', text: '   ' } }] },
      /leeg/,
    ],
    [
      'Question zonder name',
      { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', acceptedAnswer: { '@type': 'Answer', text: ANTWOORD } }] },
      /zonder (bruikbare )?name/,
    ],
  ];

  for (const [wat, knoop, verwacht] of GEVALLEN) {
    test(`${wat} is een bevinding`, () => {
      const uit = poortlus('6', '7')(ROUTE, pagina({ graaf: [...BASISKNOPEN, knoop], main: MAIN }));
      assert.equal(uit.ok, false, `${wat} leverde geen enkele bevinding op: ${JSON.stringify(uit)}`);
      assert.ok(uit.details.some((f) => verwacht.test(f)), `${wat}: ${JSON.stringify(uit.details)}`);
    });
  }

  test('alle FAQPage-knopen worden gelezen, niet alleen de eerste', () => {
    const uit = poortlus('6', '7')(ROUTE, pagina({
      graaf: [
        ...BASISKNOPEN,
        { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: VRAAG, acceptedAnswer: { '@type': 'Answer', text: ANTWOORD } }] },
        { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'Een tweede vraag die nergens staat', acceptedAnswer: { '@type': 'Answer', text: ANTWOORD } }] },
      ],
      main: MAIN,
    }));
    assert.ok(
      uit.details.some((f) => /tweede vraag/.test(f)),
      `de tweede FAQPage wordt niet gelezen: ${JSON.stringify(uit.details)}`
    );
  });
});

/* ========================================================================
   4 · DE GEDEELDE LEZER
   ======================================================================== */
describe('één lezer voor de graaf, en geen tweede parser per poort', () => {
  test('de lezer vindt de knopen van een @graph, een array en een losse knoop', () => {
    const jsonldKnopen = hulpstuk('jsonldKnopen');
    const uitGraaf = jsonldKnopen(pagina({ graaf: BASISKNOPEN, main: SCHONE_MAIN }));
    assert.equal(uitGraaf.knopen.length, 3, 'een @graph met drie knopen moet drie knopen geven');
    assert.deepEqual(uitGraaf.onparseerbaar, []);

    const los = jsonldKnopen('<head><script type="application/ld+json">{"@type":"WebPage","name":"Los"}</script></head>');
    assert.equal(los.knopen.length, 1, 'een losse knoop zonder @graph moet óók gelezen worden');

    const array = jsonldKnopen('<head><script type="application/ld+json">[{"@type":"WebPage"},{"@type":"Organization"}]</script></head>');
    assert.equal(array.knopen.length, 2, 'een array op het hoogste niveau is geldige JSON-LD');

    const geen = jsonldKnopen('<head><title>Niets</title></head>');
    assert.deepEqual(geen.knopen, [], 'een pagina zonder blok moet nul knopen geven en niet omvallen');
  });

  test('een kapot blok wordt gemeld en niet stil weggegooid', () => {
    const uit = hulpstuk('jsonldKnopen')('<head><script type="application/ld+json">{ dit is geen json </script></head>');
    assert.deepEqual(uit.knopen, []);
    assert.equal(
      uit.onparseerbaar.length,
      1,
      'een onparseerbaar blok moet terugkomen, anders leest het als "niets te zien"'
    );
  });

  test('identiteit en techniek dragen geen bewering en gaan niet op de claimregels', () => {
    const { knopen } = hulpstuk('jsonldKnopen')(pagina({
      graaf: [{ '@type': 'WebPage', '@id': 'https://x/98-procent-uptime', url: 'https://x/tier-1', name: 'Nette naam' }],
      main: SCHONE_MAIN,
    }));
    const tekst = hulpstuk('grafTekst')(knopen);
    assert.ok(tekst.includes('Nette naam'), 'een `name` is wél een bewering en moet meekomen');
    assert.ok(!/tier-1/i.test(tekst), 'een `url` hoort niet in de claimtekst; poort 6 toetst de host al');
    assert.ok(!/98-procent/i.test(tekst), 'een `@id` hoort niet in de claimtekst');
  });

  test('een getal dat niet als tekst in de graaf staat, komt toch mee', () => {
    /* Gemeten over de 431 pagina's: 2.274 niet-string-waarden in de grafen,
       alle kruimelpadposities en coördinaten. Een bewering die als getal is
       opgeslagen zou zonder deze omzetting buiten elke regel vallen. */
    const { knopen } = hulpstuk('jsonldKnopen')(pagina({
      graaf: [{ '@type': 'Service', description: 'Capaciteit', value: 645 }],
      main: SCHONE_MAIN,
    }));
    assert.ok(hulpstuk('grafTekst')(knopen).includes('645'), 'een getalwaarde valt buiten de claimtekst');
  });

  test('de waarden komen met hun pad terug, zodat een melding kan zeggen WAAR de claim staat', () => {
    const { knopen } = hulpstuk('jsonldKnopen')(pagina({
      graaf: [{ '@type': 'Service', description: 'Een bewering.' }],
      main: SCHONE_MAIN,
    }));
    const waarden = hulpstuk('grafTekstwaarden')(knopen);
    const d = waarden.find((w) => w.waarde === 'Een bewering.');
    assert.ok(d, `de description komt niet terug: ${JSON.stringify(waarden)}`);
    assert.match(d.pad, /description/, `het pad noemt het veld niet: ${d.pad}`);
  });

  test('de HTML in een antwoordtekst gaat eruit, anders breekt hij de patronen', () => {
    const { knopen } = hulpstuk('jsonldKnopen')(pagina({
      graaf: [{
        '@type': 'FAQPage',
        mainEntity: [{
          '@type': 'Question',
          name: 'Waar staan de projecten?',
          acceptedAnswer: { '@type': 'Answer', text: '<p>16 projecten in 56 gemeenten: Vught, Waalre.</p>' },
        }],
      }],
      main: SCHONE_MAIN,
    }));
    const tekst = hulpstuk('grafTekst')(knopen);
    assert.ok(tekst.includes('16 projecten in 56 gemeenten'), `de samengestelde claim komt niet mee: ${tekst}`);
    assert.ok(!tekst.includes('<p>'), 'de HTML uit een antwoordtekst moet eruit');
  });

  test('de verbodenlijst is nog de lijst van poort 10 en geen tweede, zwakkere lijst', () => {
    const { VERBODEN } = hulpstukken;
    assert.ok(Array.isArray(VERBODEN), 'VERBODEN is geen lijst meer');
    assert.equal(VERBODEN.length, 20, 'de verbodenlijst telde 20 patronen bij invoering van deze toets');
    assert.deepEqual(
      hulpstuk('verbodenClaims')('Onze systemen halen 98% uptime.').sort(),
      ['98% uptime', 'uptime (verboden categorie)'],
      'verbodenClaims() geeft niet de namen uit VERBODEN terug'
    );
    assert.deepEqual(hulpstuk('verbodenClaims')('Een nette zin zonder bewering.'), []);
  });

  test('audit.mjs houdt één ld+json-patroon en niet een tweede per poort', () => {
    const letterlijk = [...bron.matchAll(/application\\\/ld\\\+json/g)].length;
    assert.equal(
      letterlijk,
      1,
      `het patroon voor een ld+json-blok staat ${letterlijk}x in audit.mjs. Een tweede parser naast\n`
      + 'een bestaande wordt de zwakste, want hij erft geen verbetering — in deze repository drie\n'
      + 'keer gebeurd. Gebruik LD_BLOK.'
    );
  });
});

/* ========================================================================
   5 · DE BRONREGEL-EIS EN DE RATEL (B3)
   ======================================================================== */
describe('de bronregel-eis geldt op ALLE routes, met een vastgepinde ratel voor de nationale', () => {
  test('één cijferdefinitie, en die dekt beide oude definities', () => {
    const { CIJFER } = hulpstukken;
    assert.ok(CIJFER instanceof RegExp, 'CIJFER is geen reguliere expressie op modulehoogte');
    /* De eenheden uit de oude nieuwsdefinitie. */
    assert.ok(CIJFER.test('een systeem van 215 kW'), 'kW valt buiten de cijferdefinitie');
    assert.ok(CIJFER.test('50.000 kWh per jaar'), 'kWh valt buiten de cijferdefinitie');
    assert.ok(CIJFER.test('een besparing van 30 procent'), 'procent valt buiten de cijferdefinitie');
    assert.ok(CIJFER.test('een investering van € 40.000'), 'een euroteken valt buiten de cijferdefinitie');
    /* ... en de eenheden uit de oude REGIOdefinitie, die NIET in de
       nieuwsdefinitie zaten. Precies die drie zouden stil verdwijnen als
       iemand de twee definities tot één nieuwsdefinitie samenvouwt. */
    assert.ok(CIJFER.test('47 hectare bedrijventerrein'), 'hectare valt buiten de cijferdefinitie');
    assert.ok(CIJFER.test('1.240 vestigingen'), 'vestigingen valt buiten de cijferdefinitie');
    assert.ok(CIJFER.test('3 bedrijventerreinen'), 'bedrijventerreinen valt buiten de cijferdefinitie');
    assert.ok(!CIJFER.test('een zin zonder getal'), 'de definitie treft een zin zonder getal');
    /* De eenheid mag geen PREFIX van een langer woord zijn: '12 MWpiek' is
       geen megawattclaim. Daar staat de `\b` achter de eenheidsgroep voor. */
    assert.ok(!CIJFER.test('12 MWpiek aan vermogen'), 'de eenheid mag geen prefix van een langer woord zijn');
  });

  test('DE GEMETEN GRENS: een percentage met een los %-teken valt erbuiten', () => {
    /* Dit is GEEN wens maar de stand van de bron, en hij wordt hier vastgepind
       zodat niemand hem per ongeluk voor dekking aanneemt. De `\b` achter de
       eenheidsgroep eist een woordgrens, en tussen '%' en een spatie of het
       regeleinde is er geen: beide zijn niet-woordtekens. De %-tak van deze
       definitie treft daardoor vrijwel niets. Hij stond al zo in de oude
       CIJFER_NIEUWS en is hier BYTE-VOOR-BYTE overgenomen; repareren is niet
       aan deze reparatie, want gemeten op 3 december 2026 levert de reparatie
       precies één treffer op de 431 pagina's op — '21%' op
       /algemene-voorwaarden, een wettelijk btw-tarief en geen bewering die om
       een bronregel vraagt. Die ene treffer in de ratel vastpinnen zou het
       afbouwpad met één vals geval blokkeren.

       Staat deze toets op een dag rood, dan is de definitie gerepareerd — en
       dan hoort de ratel in poort 10 van 54 naar 55 te gaan, met die reden. */
    const { CIJFER } = hulpstukken;
    assert.equal(CIJFER.test('een besparing van 42%'), false, 'de %-tak doet nu wél wat; zie de toelichting');
    assert.equal(CIJFER.test('een besparing van 42% per jaar'), false, 'de %-tak doet nu wél wat; zie de toelichting');
  });

  test('een sectie met een cijfer zonder data-bron wordt gevonden, mét bronregel niet', () => {
    const f = hulpstuk('sectieZonderBronregel');
    /* `data-bron` staat op de ALINEA binnen de sectie, niet op de <section>
       zelf — zo zet de generator hem: `<p class="ve-small" data-bron>Bron: …`.
       Een fixture met het attribuut op de sectietag zou de regel niet raken en
       dus een fictie meten. */
    assert.equal(
      f('<main><section><p>Hier staan 1.240 vestigingen.</p><p data-bron>Bron: CBS 2026</p></section></main>'),
      null,
      'een sectie MET een bronregel is geen bevinding'
    );
    assert.ok(
      f('<main><section><p>Hier staan 1.240 vestigingen.</p></section></main>'),
      'een sectie zonder bronregel moet gevonden worden'
    );
    assert.equal(f('<main><section><p>Een zin zonder getal.</p></section></main>'), null);
  });

  test('een ISO-datum is een peildatum en geen bewering', () => {
    assert.equal(
      hulpstuk('sectieZonderBronregel')('<main><section><p>Peildatum 2026-12-03.</p></section></main>'),
      null,
      'een datum mag geen cijferbewering worden; die regel stond er al en moet blijven'
    );
  });

  test('een NATIONALE pagina zonder bronregel valt onder de ratel en blokkeert niet alleen', () => {
    const uit = poortlus('10', '11')(
      [{ route: 'kennis/proef', staat: 'INDEX', soort: 'nationaal', subsoort: 'kennis', bestaand: true }],
      pagina({ graaf: BASISKNOPEN, main: '<section><p>Een systeem van 215 kW.</p></section>' })
    );
    assert.match(
      uit.meting,
      /ratel|basislijn/i,
      `de meting van poort 10 noemt de ratel niet: ${uit.meting}`
    );
    assert.ok(
      (uit.advies || []).some((a) => /kennis\/proef/.test(a)),
      `de nationale pagina staat niet bij naam in het advies, en is dan niet af te bouwen: ${JSON.stringify(uit.advies)}`
    );
  });

  /* DE RATELSTAND KOMT UIT DE BRON EN STAAT HIER NIET ALS CIJFER.
     ----------------------------------------------------------------------
     Hier stond `for (let i = 0; i < 55; …)` met de reden "één boven de
     vastgepinde 54", en in de toets eronder `< 54`. Dat zijn drie literals
     die dezelfde waarde herhalen, en toen de ratel op 7 december 2026
     terecht van 54 naar 55 ging — `/subsidies/sprila` draagt haar cijfers in
     de lead, en een lead kan binnen het huidige sectievocabulaire geen
     `data-bron` dragen — stonden deze twee toetsen rood zónder dat er iets
     kapot was. De toets die de ratel moet bewaken hield de legitieme stap
     tegen.

     Dit is de dominante faalvorm van deze repository: een meetinstrument dat
     een GETAL vastpint, houdt de reparatie tegen die het moest bewaken. De
     ratelstand hoort dus uit audit.mjs gelezen te worden; wat deze toetsen
     bewijzen is de EIGENSCHAP — boven blokkeert, op blokkeert niet, onder
     meldt de lagere stand — en die eigenschap is onafhankelijk van het
     getal. De enige bewuste pin blijft staan in 'de ratel staat op de
     gemeten stand': dáár hoort een mens zijn reden op te schrijven. */
  const RATELSTAND = (() => {
    const poort10 = bron.slice(bron.indexOf("poort('10 "), bron.indexOf("poort('11 "));
    const m = poort10.match(/const RATEL_NATIONAAL_ZONDER_BRON = (\d+);/);
    assert.ok(m, 'de ratel RATEL_NATIONAAL_ZONDER_BRON staat niet meer in poort 10');
    return Number(m[1]);
  })();

  test('BOVEN de ratel blokkeert de poort, en de faalboodschap zegt hoe hij omlaag gaat', () => {
    /* De ratel moet ook echt áfgaan. Een ratel die nooit treft meet niets, en
       dat is in deze repository al eens gebeurd. Eén route boven de stand uit
       de bron is de scherpste proef die niet van het getal afhangt. */
    const routes = [];
    for (let i = 0; i < RATELSTAND + 1; i += 1) {
      routes.push({ route: `kennis/proef-${i}`, staat: 'INDEX', soort: 'nationaal', subsoort: 'kennis', bestaand: true });
    }
    const uit = poortlus('10', '11')(
      routes,
      pagina({ graaf: BASISKNOPEN, main: '<section><p>Een systeem van 215 kW.</p></section>' })
    );
    assert.equal(uit.ok, false,
      `${RATELSTAND + 1} nationale pagina's is één boven de ratel en moet blokkeren: ${JSON.stringify(uit)}`);
    const melding = uit.details.find((f) => /ratel/.test(f));
    assert.ok(melding, `geen bevinding noemt de ratel: ${JSON.stringify(uit.details)}`);
    assert.match(melding, new RegExp(`\\b${RATELSTAND + 1}\\b`), 'de faalboodschap noemt de gemeten stand niet');
    assert.match(melding, new RegExp(`\\b${RATELSTAND}\\b`), 'de faalboodschap noemt de ratelstand niet');
    assert.match(melding, /3 december 2026/, 'de faalboodschap noemt de meetdatum niet');
    assert.match(melding, /[Aa]fbouwen/, 'de faalboodschap zegt niet hoe de ratel wordt afgebouwd');
    assert.match(melding, /\[NIEUW — blokkeert\]/, 'de ratelbevinding is niet blokkerend');
  });

  test('OP de ratel blokkeert de poort niet, maar meldt de stand wel', () => {
    const routes = [];
    for (let i = 0; i < RATELSTAND; i += 1) {
      routes.push({ route: `kennis/proef-${i}`, staat: 'INDEX', soort: 'nationaal', subsoort: 'kennis', bestaand: true });
    }
    const uit = poortlus('10', '11')(
      routes,
      pagina({ graaf: BASISKNOPEN, main: '<section><p>Een systeem van 215 kW.</p></section>' })
    );
    assert.equal(uit.ok, true, `precies op de ratel mag niet blokkeren: ${JSON.stringify(uit.details)}`);
    assert.ok(uit.details.every((f) => !/ratel/.test(f)), JSON.stringify(uit.details));
  });

  test('ONDER de ratel noemt de poort de lagere stand, zodat hij niet stil blijft staan', () => {
    const uit = poortlus('10', '11')(
      [{ route: 'kennis/proef', staat: 'INDEX', soort: 'nationaal', subsoort: 'kennis', bestaand: true }],
      pagina({ graaf: BASISKNOPEN, main: '<section><p>Een systeem van 215 kW.</p></section>' })
    );
    assert.equal(uit.ok, true);
    assert.ok(
      (uit.advies || []).some((a) => /de ratel kan omlaag naar 1\b/.test(a)),
      `de poort noemt de lagere stand niet: ${JSON.stringify(uit.advies)}`
    );
  });

  test('een REGIOpagina zonder bronregel blokkeert wél — die stand is gemeten nul', () => {
    const uit = poortlus('10', '11')(
      [{ route: 'regios/proef/plaats', staat: 'INDEX', soort: 'regio', bestaand: true }],
      pagina({ graaf: BASISKNOPEN, main: '<section><p>Hier staan 1.240 vestigingen.</p></section>' })
    );
    assert.equal(
      uit.ok,
      false,
      'op de 350 regio- en nieuwsroutes is de stand 0 bevindingen; daar kan de bronregel-eis dus\n'
      + `hard. Zonder dat blijft een nieuwe gegenereerde pagina met een los cijfer ongemerkt: ${JSON.stringify(uit)}`
    );
  });

  test('het filter dat 81 nationale routes buiten de regel liet, is weg', () => {
    const poort10 = bron.slice(bron.indexOf("poort('10 "), bron.indexOf("poort('11 "));
    assert.ok(poort10.length > 0, 'poort 10 is niet meer te vinden in audit.mjs');
    assert.ok(
      !/x\.soort === 'regio' \|\| x\.subsoort === 'nieuws'/.test(poort10),
      'het filter staat er weer. Gemeten op 3 december 2026: 81 van de 431 INDEX-routes vielen\n'
      + 'erbuiten en 54 daarvan dragen een sectie met een cijfer zonder zichtbare bronregel,\n'
      + 'zonder dat één poort dat meldde.'
    );
  });

  test('de ratel staat op de gemeten stand en de poort zegt hoe hij omlaag gaat', () => {
    const poort10 = bron.slice(bron.indexOf("poort('10 "), bron.indexOf("poort('11 "));
    const ratel = poort10.match(/const RATEL_NATIONAAL_ZONDER_BRON = (\d+);/);
    assert.ok(ratel, 'de ratel RATEL_NATIONAAL_ZONDER_BRON staat niet meer in poort 10');
    /* DE ENIGE BEWUSTE PIN, en hij blijft met opzet een literal: een ratel
       die zichzelf bijstelt is geen ratel. Wie hem verhoogt, hoort hier
       langs te komen en in audit.mjs zijn reden achter te laten.

       54 → 55 op 7 december 2026, met deze oorzaak: /subsidies/sprila is
       erbij gekomen en draagt haar cijfers in de lead, het directe antwoord
       en de FAQ. Voor die drie plekken bestaat in het sectievocabulaire geen
       bronveld, dus kan de pagina geen zichtbare bronregel bij die cijfers
       zetten — precies de structurele grens die (home), energieadvies en
       energy-hubs al in deze lijst zette. Haar vier SECTIES dragen wél drie
       `data-bron`-regels. Het afbouwpad is dus een renderwijziging en geen
       inhoudelijke; die staat in audit.mjs bij de ratel zelf. */
    assert.equal(
      Number(ratel[1]),
      54,
      'de ratel wijkt af van de stand die op 7 december 2026 is gemeten. Omhoog mag alleen met een\n'
      + 'reden in de commit; dat zou betekenen dat er een pagina met een los cijfer is bijgekomen.'
    );
    assert.match(
      poort10,
      /afbouwen|omlaag/,
      'de poort zegt niet hoe de ratel wordt afgebouwd; een ratel zonder afbouwpad blijft stilstaan'
    );
    assert.match(poort10, /3 december 2026/, 'de meetdatum van de ratel staat niet in de poort');
    assert.ok(
      !/uitzondering|uitgezonderd/i.test(poort10.replace(/\/\*[\s\S]*?\*\//g, '')),
      'er staat een uitzondering in de CODE van poort 10. Een uitzonderingslijst op pad verbergt op\n'
      + 'een dag een echte overtreding in precies die bestanden; de ratel is er juist om dat niet te doen.'
    );
  });
});

/* ========================================================================
   6 · POORT 17 LEEST DEZELFDE GRAAF
   ======================================================================== */
describe('poort 17 ziet een samengestelde claim die alleen in de @graph staat', () => {
  test('de poort haalt de grafwaarden erbij in plaats van ze weg te strippen', () => {
    const poort17 = bron.slice(bron.indexOf("poort('17 "), bron.indexOf("poort('18 "));
    assert.ok(poort17.length > 0, 'poort 17 is niet meer te vinden');
    assert.match(
      poort17,
      /grafTekst\(/,
      'poort 17 strip zelf elke <script> en haalt de JSON-LD er daarna niet bij. Dezelfde strip\n'
      + 'stond op twee plaatsen in audit.mjs en droeg op beide plaatsen hetzelfde gat.'
    );
    assert.match(poort17, /jsonldKnopen\(/, 'poort 17 gebruikt de gedeelde lezer niet');
  });

  test('een telling die niet klopt en alleen in de @graph staat, zet poort 17 ROOD', () => {
    const uit = poortlus('17', '18')(ROUTE, pagina({
      graaf: [...BASISKNOPEN, {
        '@type': 'FAQPage',
        mainEntity: [{
          '@type': 'Question',
          name: 'Waar staan de projecten?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Wij leverden in 4 gemeenten: Vught, Waalre, Boxtel, Best, Oirschot.',
          },
        }],
      }],
      main: SCHONE_MAIN,
    }));
    assert.equal(
      uit.ok,
      false,
      'poort 17 ziet een telling die niet klopt niet, zolang die alleen in de @graph staat.\n'
      + `uitslag: ${JSON.stringify(uit, null, 2)}`
    );
    assert.ok(
      uit.details.some((f) => /4 gemeenten/.test(f) && /5/.test(f)),
      `de bevinding noemt de telling niet: ${JSON.stringify(uit.details)}`
    );
  });

  test('een kloppende telling in de @graph blijft groen', () => {
    const uit = poortlus('17', '18')(ROUTE, pagina({
      graaf: [...BASISKNOPEN, {
        '@type': 'FAQPage',
        mainEntity: [{
          '@type': 'Question',
          name: 'Waar staan de projecten?',
          acceptedAnswer: { '@type': 'Answer', text: 'Wij leverden in 3 gemeenten: Vught, Waalre, Boxtel.' },
        }],
      }],
      main: SCHONE_MAIN,
    }));
    assert.equal(uit.ok, true, `een kloppende telling mag niet rood worden: ${JSON.stringify(uit.details)}`);
  });
});
