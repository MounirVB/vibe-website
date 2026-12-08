/*
  De toets op de §16-gemeentepoort.

  De poort geeft 337 van 337 PUBLICATIEKLAAR. Zo'n uitslag is op zichzelf geen
  bewijs — hij is ook wat een poort geeft die niets kan vinden. Daarom plant
  deze toets voor ELK van de dertien aspecten een defect in een echte pagina en
  eist dat precies dat aspect omslaat.

  "Precies dat aspect" is de scherpte die hier telt. Een mutatie die vier
  aspecten tegelijk rood maakt, bewijst niet dat het aspect meet wat het zegt;
  daarom controleert elk geval ook dat de andere twaalf hun oude waarde houden,
  tenzij de mutatie aantoonbaar twee dingen stuk maakt. Waar dat zo is, staat
  het erbij met de reden.

  DRIE VAN DE DERTIEN ASPECTEN ZATEN IN DE EERSTE VERSIE FOUT, en alle drie gaven
  een VALSE bevinding in plaats van een gemiste:

    areaserved     vroeg de gemeente als servicegebied — precies de claim die de
                   GEO-review op 3 december als ongegrond had geschrapt
    metadata       leidde de gemeentenaam uit de slug af, dus "Aa En Hunze"
    licentiepoort  vergeleek het DOMEIN van de bron, terwijl een register het
                   API-endpoint vastlegt en een pagina de mensleesbare
                   vindplaats aanhaalt

  Vandaar dat deze toets ook de andere kant op meet: de spiegelgevallen eisen dat
  de ONGEMUTEERDE pagina groen is op elk aspect. Zonder die helft bewijst een
  rode mutatie alleen dat de poort iets rood kan noemen.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ASPECTEN,
  GRADATIES,
  meetPagina,
  meetAlles,
  gemeenteroutes,
  sitemapRoutes,
  verlopenPerRoute,
  licentieHooiberg,
  datasetkenmerken,
  bewijsalineas,
  graaf,
  dekking,
  WORTEL,
} from '../gemeentepoort.mjs';

const PEILDATUM = '2026-12-04';

/* Een echte gemeentepagina ZONDER eigen project: dat is de 326-vorm, en de
   vorm waarop de areaServed-regel het scherpst is. */
const ROUTE = 'regios/drenthe/assen';

function basis() {
  const routes = gemeenteroutes();
  const record = routes.find((r) => r.route === ROUTE);
  assert.ok(record, `${ROUTE} staat niet als gemeente-INDEX in het routeregister`);
  const pad = resolve(WORTEL, `${ROUTE}.html`);
  assert.ok(existsSync(pad), `${ROUTE}.html bestaat niet; draai eerst genereer.mjs`);
  const html = readFileSync(pad, 'utf8');

  /* De alineatelling over ALLE gemeentepagina's, want uniciteit is niet binnen
     één pagina te meten. Eén keer opgebouwd en door alle gevallen hergebruikt. */
  const alineaTelling = new Map();
  for (const r of routes) {
    const p = resolve(WORTEL, r.bestand);
    if (!existsSync(p)) continue;
    for (const a of bewijsalineas(readFileSync(p, 'utf8'))) {
      alineaTelling.set(a, (alineaTelling.get(a) || 0) + 1);
    }
  }

  return {
    record,
    html,
    alineaTelling,
    sitemapRoutes: sitemapRoutes(),
    verlopenPerRoute: verlopenPerRoute(PEILDATUM),
    hooiberg: licentieHooiberg(),
  };
}

const B = basis();

function meet({ html = B.html, record = B.record, sitemap = B.sitemapRoutes, verlopen = B.verlopenPerRoute, telling = B.alineaTelling } = {}) {
  return meetPagina({
    route: ROUTE,
    record,
    html,
    alineaTelling: telling,
    sitemapRoutes: sitemap,
    verlopenPerRoute: verlopen,
    hooiberg: B.hooiberg,
  });
}

const SCHOON = meet();

/** Slaat de mutatie precies één aspect kapot, en laat de rest staan? */
function alleenDitAspect(uitslag, sleutel, ook = []) {
  const verwacht = new Set([sleutel, ...ook]);
  const omgeslagen = ASPECTEN
    .map((a) => a.sleutel)
    .filter((s) => uitslag.aspecten[s] !== SCHOON.aspecten[s]);
  assert.deepEqual(omgeslagen.sort(), [...verwacht].sort(),
    `de mutatie sloeg ${omgeslagen.join(', ')} om, verwacht was ${[...verwacht].join(', ')}`);
  assert.equal(uitslag.aspecten[sleutel], false, `${sleutel} staat niet op false`);
  assert.equal(uitslag.gradatie, 'GEBLOKKEERD');
}

/* ------------------------------------------------------------------ */
/* De schone pagina — de spiegel                                       */
/* ------------------------------------------------------------------ */

describe('de ongemuteerde pagina', () => {
  test(`${ROUTE} is groen op alle dertien aspecten`, () => {
    const fout = ASPECTEN.filter((a) => SCHOON.aspecten[a.sleutel] !== true)
      .map((a) => `${a.sleutel}=${SCHOON.aspecten[a.sleutel]}`);
    assert.deepEqual(fout, [], 'de schone pagina is niet groen; dan bewijst geen enkele mutatie iets');
    assert.equal(SCHOON.gradatie, 'PUBLICATIEKLAAR');
  });

  test('de dertien aspecten van §16 staan er alle dertien', () => {
    assert.equal(ASPECTEN.length, 13, 'de order noemt dertien aspecten');
    assert.equal(new Set(ASPECTEN.map((a) => a.sleutel)).size, 13, 'een aspectsleutel komt dubbel voor');
    for (const a of ASPECTEN) {
      assert.ok(a.wat && a.wat.length > 20, `aspect ${a.sleutel} zegt niet wat het meet`);
      assert.ok(['inhoud', 'publicatie'].includes(a.laag), `aspect ${a.sleutel} heeft geen geldige laag`);
    }
    assert.equal(GRADATIES.length, 4, 'de order noemt vier gradaties');
  });
});

/* ------------------------------------------------------------------ */
/* Dertien geplante defecten                                           */
/* ------------------------------------------------------------------ */

describe('elk aspect wordt rood op zijn eigen defect', () => {
  test('1 · areaServed claimt de gemeente zonder bewezen werk', () => {
    /* De oude fout, teruggezet: op een pagina zonder project het gebied als
       servicegebied noemen. Dit is de 326-vorm waar de GEO-review op viel. */
    const html = B.html.replaceAll(
      '"areaServed":{"@type":"Country","name":"Nederland"}',
      '"areaServed":{"@type":"AdministrativeArea","name":"Assen"}',
    );
    assert.notEqual(html, B.html, 'de mutatie heeft niets veranderd; de pagina ziet anders uit dan verwacht');
    alleenDitAspect(meet({ html }), 'areaserved');
  });

  test('1b · de omgekeerde fout: gebied WEG bij een gemeente met bewezen werk', () => {
    /* De andere richting van hetzelfde aspect. Zonder dit geval zou een poort
       die altijd "land" eist, ook groen staan voor de elf gemeenten waar het
       gebied er juist hoort. */
    const record = { ...B.record, eigen_projecten: 3 };
    const u = meet({ record });
    assert.equal(u.aspecten.areaserved, false,
      'met bewezen werk hoort het gebied in areaServed te staan; dat werd niet gemist');
  });

  test('2 · de gemeentecode in het schema is een andere', () => {
    const html = B.html.replace(`"identifier":"${B.record.gemeentecode}"`, '"identifier":"9999"');
    assert.notEqual(html, B.html);
    alleenDitAspect(meet({ html }), 'geografisch');
  });

  test('2b · de coördinaten zijn weg', () => {
    const html = B.html.replace(/,"geo":\{"@type":"GeoCoordinates"[^}]*\}/, '');
    assert.notEqual(html, B.html, 'geen GeoCoordinates gevonden om weg te halen');
    assert.equal(meet({ html }).aspecten.geografisch, false);
  });

  test('3 · de JSON-LD is geen geldige JSON meer', () => {
    const html = B.html.replace('{"@context"', '{"@context"!!');
    /* Een kapotte graaf maakt vier aspecten blind, en dat hoort: areaServed en
       de geografische identificatie staan ERIN. Dat is geen onscherpte van de
       poort maar de werkelijkheid — zonder leesbare graaf is er niets te meten.
       Het geval eist daarom alle vier, niet alleen structured_data. */
    const u = meet({ html });
    assert.equal(u.aspecten.structured_data, false);
    assert.equal(u.aspecten.geografisch, false);
    assert.equal(u.aspecten.areaserved, null, 'zonder graaf is areaServed NIET GEMETEN, niet onwaar');
    assert.equal(u.gradatie, 'GEBLOKKEERD');
  });

  test('3b · er staan twee JSON-LD-blokken', () => {
    const html = B.html.replace('</head>', '<script type="application/ld+json">{"@graph":[]}</script></head>');
    assert.equal(meet({ html }).aspecten.structured_data, false,
      'twee grafen om dezelfde @id\'s werd niet gezien');
  });

  test('4 · de titel noemt de gemeente niet', () => {
    const html = B.html.replace(/<title>[^<]*<\/title>/, '<title>Zakelijke energie | Vibe Energy</title>');
    assert.notEqual(html, B.html);
    alleenDitAspect(meet({ html }), 'metadata');
  });

  test('4b · de og-velden zijn weg', () => {
    const html = B.html.replace(/property="og:/g, 'property="xx:');
    assert.equal(meet({ html }).aspecten.metadata, false);
  });

  test('5 · de canonical wijst naar een andere route', () => {
    const html = B.html.replace(
      /<link rel="canonical" href="[^"]+"/,
      '<link rel="canonical" href="https://www.vibeenergy.nl/regios/drenthe"',
    );
    assert.notEqual(html, B.html);
    alleenDitAspect(meet({ html }), 'canonical');
  });

  test('6 · de link naar de provincie is weg', () => {
    /* Twee vormen wijzen naar de provincie: de gewone link en de ankerlink
       naar #methodologie. De eerste versie van dit geval haalde alleen de
       eerste weg en de poort bleef terecht groen — de link BESTOND nog. Dat
       was een fout in de mutatie, niet in het aspect. */
    const html = B.html
      .replace(/href="\/regios\/drenthe"/g, 'href="https://elders.example/x"')
      .replace(/href="\/regios\/drenthe#[^"]*"/g, 'href="https://elders.example/y"');
    assert.notEqual(html, B.html);
    assert.ok(!/href="\/regios\/drenthe[#"]/.test(html), 'er staat nog een provincielink in');
    alleenDitAspect(meet({ html }), 'interne_links');
  });

  test('7 · de aanvraagknop is geen aanvraagknop meer', () => {
    /* De knop gaat naar de advieslandingspagina zonder op het formulier uit te
       komen. De herkomst blijft meegedragen, dus rapportcontext blijft staan —
       dat is precies waarom het twee aspecten zijn.

       DE MUTATIE WAS `#aanvraag` ERAF, EN DAT WERD EEN NO-OP. Sinds de
       aansluitpas ook de hero-CTA aansluit, wijzen de primaire knoppen van deze
       pagina naar `/aanvraag?…` — en die bestemming IS het formulier, dus heeft
       zij geen anker. Een mutatie die alleen het anker weghaalde, raakte daarna
       nog uitsluitend de bewaarde `data-cta-origineel` en dus niets dat dit
       aspect meet. Een mutatietoets die zijn eigen defect niet meer plant, meet
       niets; gemeten op 6 december 2026 bleef het aspect groen.

       DE MUTATIE PLANT NU HET ECHTE DEFECT: elke primaire knop naar de
       advieslandingspagina, zonder anker. Dat is de toestand waarin de bezoeker
       op een brochureformulier landt in plaats van op de aanvraagreis. Beide
       stappen zijn nodig: alleen de bestemming verzetten laat het anker staan,
       en alleen het anker weghalen laat de bestemming staan. */
    const html = B.html
      .replaceAll(/(<a class="ve-btn ve-btn--primair[^"]*" )href="\/aanvraag\?/g, '$1href="/energieadvies?')
      .replaceAll('#aanvraag', '');
    assert.notEqual(html, B.html);
    assert.ok(!/class="ve-btn ve-btn--primair[^"]*" href="\/aanvraag/.test(html),
      'er staat nog een primaire knop naar het aanvraagformulier; de mutatie plant zijn defect niet');
    assert.ok(!html.includes('#aanvraag'), 'het anker staat er nog, en dan komt de knop alsnog op een formulier uit');
    alleenDitAspect(meet({ html }), 'conversiecomponent');
  });

  test('8 · de knop draagt de herkomstroute niet mee', () => {
    const html = B.html.replace(/van=regios%2Fdrenthe%2Fassen&amp;/g, '');
    assert.notEqual(html, B.html, 'de herkomstparameter zag anders uit dan verwacht');
    alleenDitAspect(meet({ html }), 'rapportcontext');
  });

  test('9 · een bronregel verliest zijn peildatum', () => {
    const html = B.html.replaceAll(/\(\d{4}-\d{2}-\d{2}\)/g, '(recent)');
    assert.notEqual(html, B.html);
    alleenDitAspect(meet({ html }), 'bronvermelding');
  });

  test('9b · ÉÉN bronregel zonder peildatum is al genoeg', () => {
    /* `every()` en niet `some()`: een pagina met zes nette bronregels en één
       zonder datum is niet in orde. Zonder dit geval zou een aspect dat alleen
       de eerste regel leest hier groen blijven. */
    const een = B.html.match(/<p class="ve-small" data-bron>[\s\S]*?<\/p>/g);
    assert.ok(een && een.length >= 3, 'te weinig bronregels voor dit geval');
    /* DE MUTATIE HAALT ALLE DATA UIT DIE ÉNE REGEL, en dat is sinds SEO-03 een
       noodzakelijke aanscherping van de mutatie zelf — niet van het aspect.

       GEMETEN: de bronregel onder de pandvoorraadsectie noemt TWEE bronnen met
       elk hun eigen peildatum ("Basisregistratie Adressen en Gebouwen (BAG),
       Kadaster (2026-12-01) · CBS, CC BY 4.0 (2026-12-01)"). Een `replace()`
       met een niet-globale regexp haalde daar één van de twee data uit, en dan
       draagt de regel nog steeds een ISO-datum — de mutatie leverde dus niet
       meer de toestand die dit geval wil meten, en de toets viel om op zijn
       eigen mutatie in plaats van op het aspect. `replaceAll()` herstelt de
       bedoeling: ÉÉN regel zonder enige peildatum. */
    const kaal = een[een.length - 1].replaceAll(/\s*\(\d{4}-\d{2}-\d{2}\)/g, '');
    assert.ok(!/\(\d{4}-\d{2}-\d{2}\)/.test(kaal), 'de mutatie liet een peildatum staan');
    const html = B.html.replace(een[een.length - 1], kaal);
    assert.notEqual(html, B.html);
    assert.equal(meet({ html }).aspecten.bronvermelding, false);
  });

  test('10 · de bewijsalinea\'s zijn die van een andere gemeente', () => {
    /* De sjabloonval: een pagina die alleen gedeelde tekst draagt.

       DE MUTATIE WERKT OP DE RUWE <p>-BLOKKEN, en dat was de fout in de eerste
       versie van dit geval. `bewijsalineas()` geeft de TEKST zonder markup
       terug; die tekst staat zo niet in de HTML, want er zitten <strong>- en
       <a>-elementen in. Een `replace` van die tekst raakte daardoor alleen de
       drie alinea's zonder opmaak, en de andere dertien bleven staan. De poort
       bleef terecht groen: er waren nog genoeg eigen alinea's.

       Een mutatie die niet aankomt, bewijst niets over het aspect. Daarom
       worden hier de blokken zelf verwisseld. */
    const andere = resolve(WORTEL, 'regios/drenthe/meppel.html');
    assert.ok(existsSync(andere), 'de tweede pagina voor dit geval bestaat niet');
    const hunHtml = readFileSync(andere, 'utf8');

    const blokken = (tekst) => (tekst.match(/<p\b[^>]*>[\s\S]*?<\/p>/g) || [])
      .filter((b) => /\d/.test(b) && b.replace(/<[^>]+>/g, '').trim().length > 40);
    const mijn = blokken(B.html);
    const hun = blokken(hunHtml);
    assert.ok(mijn.length >= 5 && hun.length >= 1, `te weinig blokken: ${mijn.length} / ${hun.length}`);

    let html = B.html;
    for (const b of mijn) html = html.replace(b, hun[0]);
    assert.notEqual(html, B.html);
    const over = bewijsalineas(html);
    assert.ok(new Set(over).size <= 2,
      `na de mutatie staan er nog ${new Set(over).size} verschillende bewijsalinea's; de mutatie kwam niet aan`);

    /* De telling hoort mee te veranderen: komt een alinea op twee pagina's
       voor, dan telt zij twee keer. Precies zoals `meetAlles` dat in een echte
       ronde doet. */
    const telling = new Map(B.alineaTelling);
    for (const a of bewijsalineas(B.html)) telling.set(a, (telling.get(a) || 1) - 1);
    for (const a of over) telling.set(a, (telling.get(a) || 0) + 1);

    const u = meet({ html, telling });
    assert.equal(u.aspecten.semantische_uniciteit, false,
      'een pagina met alleen andermans alinea\'s gold nog als uniek');
  });

  test('11 · een verlopen uitspraak zonder erkenning staat op deze route', () => {
    const verlopen = new Map([[ROUTE, ['sluit 1 januari 2020']]]);
    const u = meet({ verlopen });
    assert.equal(u.aspecten.actualiteit, false);
    assert.equal(u.gradatie, 'GEBLOKKEERD');
    /* En het verschil met de inhoudslaag: de inhoud blijft goed. §16 vraagt
       juist dat onderscheid, dus mag dit geval de inhoud niet raken. */
    for (const a of ASPECTEN.filter((x) => x.laag === 'inhoud')) {
      assert.equal(u.aspecten[a.sleutel], true, `${a.sleutel} is meegesleept door een actualiteitsfout`);
    }
  });

  test('12 · een aangehaalde bron zonder vastgelegde licentie', () => {
    const html = B.html.replace(
      /href="https:\/\/data\.overheid\.nl\/dataset\/35825[^"]*"/,
      'href="https://voorbeeld.example/dataset/99999-niet-vastgelegd"',
    );
    assert.notEqual(html, B.html, 'de IBIS-bronregel zag anders uit dan verwacht');
    const u = meet({ html });
    assert.equal(u.aspecten.licentiepoort, false);
    assert.equal(u.gradatie, 'GEBLOKKEERD');
  });

  test('12b · een bron waaruit geen kenmerk te halen valt geeft NIET GEMETEN', () => {
    /* Drietallig: onbekend is geen overtreding. Als dit `false` zou geven, zou
       elke bronregel met een nette landingspagina de poort laten blokkeren. */
    const html = B.html.replace(/href="https?:\/\/[^"]*"/g, 'href="https://voorbeeld.example/"');
    const u = meet({ html });
    assert.equal(u.aspecten.licentiepoort, null,
      'een bron zonder kenmerk werd als overtreding geteld in plaats van als niet gemeten');
  });

  test('13 · de route staat niet in de sitemap', () => {
    const sitemap = new Set([...B.sitemapRoutes].filter((r) => r !== ROUTE));
    const u = meet({ sitemap });
    assert.equal(u.aspecten.indexeerbaarheid, false);
    assert.equal(u.gradatie, 'GEBLOKKEERD');
  });

  test('13b · de pagina draagt noindex terwijl het register INDEX zegt', () => {
    /* Een TWEEDE robots-meta achter de bestaande `index, follow`. De eerste
       versie van het aspect las alleen de eerste treffer en bleef groen —
       terwijl een zoekmachine de strengste uitspraak volgt en de pagina dus
       wel degelijk uit de index valt. */
    const html = B.html.replace('<meta name="theme-color"', '<meta name="robots" content="noindex, follow">\n<meta name="theme-color"');
    assert.notEqual(html, B.html);
    assert.equal((html.match(/<meta name="robots"/g) || []).length, 2, 'er staan geen twee robots-metas');
    alleenDitAspect(meet({ html }), 'indexeerbaarheid');
  });
});

/* ------------------------------------------------------------------ */
/* De gradaties en de hele ronde                                       */
/* ------------------------------------------------------------------ */

describe('de vier gradaties staan los van elkaar', () => {
  test('een actualiteitsfout maakt INHOUDELIJK_GEACCEPTEERD niet onmogelijk', () => {
    /* De kern van de vierdeling: een pagina kan inhoudelijk kloppen en toch
       niet publicatieklaar zijn. Omdat `actualiteit` blokkeert, komt zo'n
       pagina op GEBLOKKEERD — maar de inhoudelijke aspecten blijven groen, en
       dat is wat in het verslag te zien moet zijn. Een poort die één getal
       geeft, zou dit verschil opslokken. */
    const u = meet({ verlopen: new Map([[ROUTE, ['verlopen']]]) });
    const inhoud = ASPECTEN.filter((a) => a.laag === 'inhoud');
    assert.ok(inhoud.every((a) => u.aspecten[a.sleutel] === true));
    assert.equal(u.fout.length, 1);
    assert.deepEqual(u.fout, ['actualiteit']);
  });

  test('een ontbrekend bestand blokkeert en wordt apart gemeld', () => {
    const r = meetAlles({ vandaag: PEILDATUM, alleen: ['regios/drenthe/bestaat-niet'] });
    assert.equal(r.aantal, 0, 'een route die niet in het register staat hoort niet gemeten te worden');
  });
});

describe('de hele ronde', () => {
  const r = meetAlles({ vandaag: PEILDATUM });

  test('alle gemeentepagina\'s bestaan', () => {
    assert.deepEqual(r.ontbrekende_bestanden, [],
      'een gemeentepagina uit het register staat niet op schijf');
  });

  test('de aantallen uit de order kloppen: 337 totaal, 11 met project, 326 zonder', () => {
    assert.equal(r.aantal, 337);
    assert.equal(r.met_eigen_project, 11);
    assert.equal(r.zonder_eigen_project, 326);
  });

  test('geen pagina is GEBLOKKEERD', () => {
    const slecht = r.uitslagen.filter((u) => u.gradatie === 'GEBLOKKEERD')
      .map((u) => `${u.route}: ${u.fout.join(', ')}`);
    assert.deepEqual(slecht.slice(0, 20), [], `${slecht.length} gemeentepagina's zijn geblokkeerd`);
  });

  test('de peildatum staat in de uitslag', () => {
    /* Een actualiteitsmeting zonder zichtbare peildatum is over twee maanden
       niet na te rekenen. */
    assert.equal(r.gemeten_op, PEILDATUM);
  });
});

describe('de datasetkenmerken', () => {
  test('een CBS-tabelnummer en een data.overheid-slug worden gevonden', () => {
    assert.deepEqual(datasetkenmerken('https://opendata.cbs.nl/statline/#/CBS/nl/dataset/81575NED/table'),
      ['81575ned']);
    assert.deepEqual(datasetkenmerken('https://data.overheid.nl/dataset/35825-ligging-bedrijventerreinen'),
      ['35825 ligging bedrijventerreinen']);
  });

  test('een te kort segment wijst geen dataset aan', () => {
    /* Zonder deze grens zou `/dataset/nl` in elke hooiberg een treffer geven en
       zou de licentiepoort alles goedkeuren. */
    assert.deepEqual(datasetkenmerken('https://voorbeeld.example/dataset/nl'), []);
  });

  test('elke bron die de registers licentiëren is in de hooiberg te vinden', () => {
    const hb = licentieHooiberg();
    assert.ok(hb.includes('81575ned'), 'het CBS-tabelnummer staat niet in de hooiberg');
    assert.ok(hb.includes('35825 ligging bedrijventerreinen'),
      'het IBIS-datasetkenmerk staat niet in de hooiberg; staat licentie_registratie_url nog in het register?');
    assert.ok(hb.includes('81000 netbeheergebieden'), 'het netbeheerkenmerk staat niet in de hooiberg');
  });
});

describe('de poort publiceert niets', () => {
  test('er staat geen schrijfactie in het bestand', () => {
    /* §16: "produceer niet automatisch 326 indexeerbare productiepagina's,
       behoud alle publicatiepoorten". Een poort die zijn eigen oordeel mag
       doorvoeren, is geen poort. Dit meet de CODE, niet de belofte in de kop —
       een comment die zegt dat er niets wordt geschreven, is geen bewijs. */
    const bron = readFileSync(resolve(WORTEL, 'scripts/seo/gemeentepoort.mjs'), 'utf8');
    const code = bron
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
    for (const verboden of ['writeFileSync', 'appendFileSync', 'rmSync', 'mkdirSync', 'unlinkSync', 'renameSync']) {
      assert.ok(!code.includes(verboden),
        `gemeentepoort.mjs gebruikt ${verboden}; deze poort mag niets wegschrijven`);
    }
  });

  test('de graafparser weigert iets wat geen graaf is', () => {
    assert.equal(graaf('<html></html>'), null);
    assert.equal(graaf('<script type="application/ld+json">{kapot</script>'), null);
    assert.equal(graaf('<script type="application/ld+json">{"a":1}</script>'), null,
      'een JSON zonder @graph werd als graaf geteld');
  });
});

describe('§12 · de exacte geografische dekking', () => {
  /* ==========================================================================
     §12 noemt drie aantallen en vraagt waarom ze verschillen: 337 pagina's, de
     eerdere 326, en 342 gemeentelijke entiteiten. De verzoening bestond al in
     de data maar nergens in één beeld — alleen met een losse sonde over twee
     registers te zien. Een getal dat je elke keer opnieuw met de hand uitrekent
     is niet vastgelegd; het is onthouden.

     WAT HIER NIET WORDT GETOETST: de aantallen zelf. Die horen te veranderen
     zodra een vastgehouden gemeente wordt vrijgegeven of PDOK herindeelt, en
     een toets die 342 of 337 vastpint, zou die verandering tegenhouden — in
     deze repository vijf keer gebeurd deze week. Wat wél wordt getoetst is dat
     de drie getallen op elkaar SLUITEN en dat elk verschil een reden draagt.
     ======================================================================== */
  const d = dekking();

  test('de sluitpost klopt: entiteiten = indexeerbaar + vastgehouden', () => {
    assert.equal(d.indexeerbaar + d.vastgehouden.length, d.entiteiten_in_het_register,
      `${d.indexeerbaar} indexeerbaar + ${d.vastgehouden.length} vastgehouden is niet `
      + `${d.entiteiten_in_het_register} entiteiten. Dan valt er een gemeente buiten beide beelden, `
      + 'en dat ziet geen enkele andere poort hier.');
    assert.equal(d.sluit, true);
  });

  test('geen enkele entiteit mist een route', () => {
    /* Het gevaarlijke geval: een gemeente die in het PDOK-register staat en in
       routes.json helemaal niet voorkomt. Die is noch gepubliceerd noch
       vastgehouden — zij bestaat in dit project simpelweg niet, en niemand zou
       het zien. */
    assert.deepEqual(d.zonder_route, [],
      'er zijn gemeenten zonder enige route. Die zijn niet gepubliceerd en ook niet vastgehouden; '
      + 'zij vallen stil buiten de dekking.');
  });

  test('elke vastgehouden gemeente draagt een eigen reden', () => {
    /* §12 vraagt de dekking vast te leggen. Een gemeente die niet wordt
       gepubliceerd zonder opgegeven grond is geen besluit maar een gat. */
    assert.ok(d.vastgehouden.length >= 1,
      'er is geen enkele vastgehouden gemeente; dan meet deze controle niets. Klopt dat, dan is '
      + 'elke entiteit gepubliceerd en hoort deze toets te worden herzien.');
    for (const v of d.vastgehouden) {
      assert.ok(v.reden && v.reden.length > 20,
        `${v.gemeentecode} ${v.naam ?? '?'} wordt vastgehouden zonder reden`);
      assert.ok(v.naam, `${v.gemeentecode} is vastgehouden en heeft geen naam uit het GEO-register`);
      assert.notEqual(v.staat, 'INDEX');
    }
    assert.equal(d.elke_vastgehouden_heeft_een_reden, true);
  });

  test('de 326 is een DOORSNEDE van de 337 en geen ander aantal pagina\'s', () => {
    /* Hier kwam de verwarring in §12 vandaan. De twee tellingen horen op te
       tellen tot het aantal indexeerbare pagina's; zou dat niet zo zijn, dan
       zijn het werkelijk twee verschillende verzamelingen en is de vraag van
       §12 nog open. */
    assert.equal(d.zonder_eigen_project + d.met_eigen_project, d.indexeerbaar,
      `${d.zonder_eigen_project} zonder + ${d.met_eigen_project} met eigen project is niet `
      + `${d.indexeerbaar} indexeerbare pagina's. Dan zijn het twee verzamelingen in plaats van `
      + 'twee doorsnedes van één.');
  });

  test('het register noemt zijn bron en zijn ophaaldatum', () => {
    /* Een dekkingsbeeld zonder herkomst is een bewering. */
    assert.ok(d.register_bron && d.register_bron.length > 5,
      'het GEO-register noemt geen bron; dan is de 342 niet na te rekenen');
    assert.match(String(d.register_ophaaldatum), /^\d{4}-\d{2}-\d{2}$/,
      'het GEO-register noemt geen ophaaldatum');
  });

  test('de sluitpost kan WERKELIJK rood worden', () => {
    /* ======================================================================
       DE CONTROLES HIERBOVEN SLAGEN OMDAT DE ECHTE DATA VANDAAG KLOPT. Dat is
       geen bewijs dat zij iets meten: een sluitpost waarvan niemand kan laten
       zien dat hij faalt, is geen sluitpost. Daarom hier drie wegwerpregisters
       waarin precies één ding mis is, met per geval de eis dat het wordt
       gevonden.
       ==================================================================== */
    const drie = [
      { gemeentecode: '0001', naam: 'Aagemeente' },
      { gemeentecode: '0002', naam: 'Begemeente' },
      { gemeentecode: '0003', naam: 'Cegemeente' },
    ];

    /* 1 · een gemeente zonder enige route */
    const a = dekking({
      gemeenten: { bron: 'wegwerp', ophaaldatum: '2026-01-01', gemeenten: drie },
      routes: [
        { subsoort: 'gemeente', gemeentecode: '0001', staat: 'INDEX', bewijs: { eigen_projecten: 0 } },
        { subsoort: 'gemeente', gemeentecode: '0002', staat: 'INDEX', bewijs: { eigen_projecten: 1 } },
      ],
    });
    assert.equal(a.sluit, false, 'een gemeente zonder route laat de sluitpost toch sluiten');
    assert.deepEqual(a.zonder_route, [{ gemeentecode: '0003', naam: 'Cegemeente' }]);

    /* 2 · alles gedekt: de spiegel, zodat geval 1 niet altijd false geeft */
    const b = dekking({
      gemeenten: { bron: 'wegwerp', ophaaldatum: '2026-01-01', gemeenten: drie },
      routes: [
        { subsoort: 'gemeente', gemeentecode: '0001', staat: 'INDEX', bewijs: { eigen_projecten: 0 } },
        { subsoort: 'gemeente', gemeentecode: '0002', staat: 'INDEX', bewijs: { eigen_projecten: 1 } },
        { subsoort: 'gemeente', gemeentecode: '0003', staat: 'PENDING', reden: 'x'.repeat(30) },
      ],
    });
    assert.equal(b.sluit, true, 'een volledig gedekt register laat de sluitpost niet sluiten');
    assert.equal(b.indexeerbaar, 2);
    assert.equal(b.zonder_eigen_project, 1);
    assert.equal(b.met_eigen_project, 1);

    /* 3 · vastgehouden ZONDER reden — een besluit dat geen besluit is */
    const c = dekking({
      gemeenten: { bron: 'wegwerp', ophaaldatum: '2026-01-01', gemeenten: drie },
      routes: [
        { subsoort: 'gemeente', gemeentecode: '0001', staat: 'INDEX', bewijs: { eigen_projecten: 0 } },
        { subsoort: 'gemeente', gemeentecode: '0002', staat: 'INDEX', bewijs: { eigen_projecten: 0 } },
        { subsoort: 'gemeente', gemeentecode: '0003', staat: 'PENDING' },
      ],
    });
    assert.equal(c.elke_vastgehouden_heeft_een_reden, false,
      'een gemeente die zonder opgegeven grond wordt vastgehouden, komt door de controle');
    /* En de telling sluit hier WEL: dat onderscheid hoort te blijken, want een
       ontbrekende reden is een andere bevinding dan een ontbrekende route. */
    assert.equal(c.sluit, true);

    /* 4 · een route die geen gemeenteroute is, telt niet mee */
    const e = dekking({
      gemeenten: { bron: 'wegwerp', ophaaldatum: '2026-01-01', gemeenten: drie.slice(0, 1) },
      routes: [
        { subsoort: 'gemeente', gemeentecode: '0001', staat: 'INDEX', bewijs: { eigen_projecten: 0 } },
        { subsoort: 'provincie', gemeentecode: '9999', staat: 'INDEX' },
      ],
    });
    assert.equal(e.routes_met_subsoort_gemeente, 1,
      'een provincieroute wordt als gemeenteroute geteld; dan is de noemer vervuild');
    assert.equal(e.sluit, true);
  });

  test('dekking() staat in de uitslag van meetAlles', () => {
    /* Anders staat het dekkingsbeeld niet in het opleverpakket en moet een
       lezer het opnieuw uitrekenen — precies wat §12 wil voorkomen. */
    const bron = readFileSync(resolve(WORTEL, 'scripts/seo/gemeentepoort.mjs'), 'utf8');
    assert.match(bron, /dekking: dekking\(\)/,
      'meetAlles geeft het dekkingsbeeld niet mee; dan belandt §12 niet in de uitslag');
  });
});
