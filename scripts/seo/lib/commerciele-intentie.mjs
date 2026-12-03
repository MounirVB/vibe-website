/* ============================================================================
   VIBE ENERGY — COMMERCIËLE ZOEKINTENTIE PER BESTAANDE PAGINA
   ----------------------------------------------------------------------------
   Deze module MEET. Zij schrijft geen pagina, zij herschrijft geen tekst en zij
   bedenkt geen zoekwoord. Zij antwoordt op twee vragen:

     1  Draagt deze pagina de elf elementen die §22 van de opdracht noemt?
     2  Doet deze pagina een BELOFTE die de conversieweg niet kan waarmaken?

   ----------------------------------------------------------------------------
   WAAR DE ELF ELEMENTEN VANDAAN KOMEN — EN NERGENS ANDERS VANDAAN.

   §22 van docs/strategisch-dossier/01-opdracht-final-completion.md zegt
   letterlijk "Verbeter:" en somt er elf op:

     Directe antwoorden · Technische inhoud · Onderbouwing · Praktijkvoorbeelden
     Relevante data · Interne links · Metadata · Conversie · Zoekintentie
     Bronvermeldingen · Actualiteit

   Diezelfde paragraaf sluit af met "Geen algemene herschrijving uitsluitend om
   meer woorden toe te voegen." Een elementenlijst uit een SEO-handboek zou die
   regel meteen breken: dan wordt tekst toegevoegd omdat een lijst het zegt. De
   lijst hieronder is daarom NIET uit een handboek maar uit de opdracht, en elk
   element is gebonden aan een VORM die deze repository zelf al voorschrijft —
   data/inhoud/SCHEMA.md, scripts/seo/lib/sjabloon.mjs, data/seo/vlaggen.json of
   een poort in scripts/seo/audit.mjs. Zo is er niets te meten dat niet al
   beleid was.

   ----------------------------------------------------------------------------
   WAAROM ELKE METING OP VORM ZIT EN NIET OP EEN WOORD.

   Deze repository heeft die val vier keer gezet en vier keer geraakt:
   `netwerkbeheer` is in de meeste teksten op internet ICT, `ems` is een
   fitnessapparaat, `kw` is een eenheid en geen onderwerp. Een poort die op een
   woord matcht, meet taal en geen eigenschap.

   Daarom meet dit bestand markeringen en structuren die de generator zelf zet
   (`data-direct-antwoord`, `data-bron`, `<dl>` in een `ve-spec`), velden die de
   classificatie al heeft afgeleid (`rapportagetype`, `conversiestatus_actueel`)
   en literalen uit bestaande registers (`PROPOSITIES[*].label`,
   `vlaggen[*].cta_label`). Op één plek staat wel een tekstvorm, en die is
   bewust een VORM en geen woordenlijst: de belofteknop. Zie BELOFTEVORM.

   ----------------------------------------------------------------------------
   WAT "COMMERCIËLE ZOEKINTENTIE" HIER BETEKENT, EN WAAROM NIET IETS ANDERS.

   Niet: "er staat een plaatsnaam in". Die as is in dit project GEMETEN
   weerlegd. Wel: de classificatie heeft aan deze pagina een `rapportagetype`
   kunnen hangen. Dat betekent dat er een conversieproduct bestaat waar de
   intentie van deze pagina om vraagt — precies wat §12 een conversieproduct
   noemt. Een pagina zonder rapportagetype heeft niets te verkopen; de
   classificatie zegt dat zelf in `cta_gewenst_grond`: "zonder rapportagetype is
   er geen aanvraag om te doen".

   Daarbij: indexeerbaar, en geen doorverwijsstub. Een pagina die niet in de
   index staat of alleen doorstuurt, bedient geen zoeker.
   ============================================================================ */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { NOSCRIPT_NAV } from './sjabloon.mjs';
import { PROPOSITIES } from './conversiepropositie.mjs';
import { RAPPORTAGETYPEN } from '../classificeer.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..', '..');

export const UITVOERPAD = join(WORTEL, 'data', 'seo', 'commerciele-intentie.json');

const lees = (...p) => JSON.parse(readFileSync(resolve(WORTEL, ...p), 'utf8'));

/* ============================================================================
   DE ELF ELEMENTEN
   ----------------------------------------------------------------------------
   `grond` noemt waar de VORM is vastgelegd. Dat veld is er niet voor de
   leesbaarheid: scripts/seo/test/commerciele-intentie.test.mjs eist van elk
   element dat het een grond heeft die naar een bestaand bestand wijst, zodat
   niemand een twaalfde element kan toevoegen omdat het goed klinkt.
   ========================================================================== */
export const ELEMENTEN = Object.freeze({
  direct_antwoord: {
    eis: '§22 "Directe antwoorden"',
    vorm: 'een blok met data-direct-antwoord in <main>',
    grond: 'data/inhoud/SCHEMA.md — "direct_antwoord — de GEO-bouwsteen"; gerenderd door directAntwoord() in scripts/seo/lib/sjabloon.mjs',
  },
  technische_inhoud: {
    eis: '§22 "Technische inhoud"',
    vorm: 'een specificatieblok met minstens drie dt/dd-paren, of een <table> met minstens drie rijen, in <main>',
    grond: 'data/inhoud/SCHEMA.md — sectiesoort "specs"; gerenderd door specs() in scripts/seo/lib/sjabloon.mjs',
  },
  onderbouwing: {
    eis: '§22 "Onderbouwing"',
    vorm: 'elke <section> in <main> die een meetwaarde draagt, draagt in diezelfde sectie ook een data-bron',
    grond: 'data/inhoud/SCHEMA.md redactieregel 1 "Geen cijfer zonder claim"; poort 10 in scripts/seo/audit.mjs blokkeert op een ongedekte claim',
    voorbehoud:
      'DIT IS EEN DIAGNOSE EN GEEN DEFECTTELLING, en dat is gemeten. Redactieregel 1 van '
      + 'data/inhoud/SCHEMA.md zondert algemene rekenkunde in een uitleg uitdrukkelijk uit ("3 × 80 A", '
      + '"1 kW gedurende 1 uur is 1 kWh"). Deze meting kan dat verschil niet zien: zij telt elke sectie met '
      + 'een getal-plus-eenheid. Gemeten op /kennis/peak-shaving: één sectie zonder bron, en dat is de sectie '
      + '"Van kwartiersprofiel naar kW en kWh" — precies de rekenkunde die de regel uitzondert. Het getal is '
      + 'dus een BOVENGRENS van het gat. Wie een ongedekte CLAIM wil weten, leest poort 10 in '
      + 'scripts/seo/audit.mjs; die is de gezaghebbende meting en staat op 1 bevinding, 0 blokkerend.',
  },
  praktijkvoorbeelden: {
    eis: '§22 "Praktijkvoorbeelden"',
    vorm: 'minstens één link in <main> naar een van de echte projectroutes uit scripts/projecten.json',
    grond: 'data/inhoud/SCHEMA.md redactieregel 5 "Geen anonieme praktijkcase"; poort 15 in scripts/seo/audit.mjs toetst projectverwijzingen',
  },
  relevante_data: {
    eis: '§22 "Relevante data"',
    vorm: 'minstens één meetwaarde in <main>: een getal met een eenheid uit de eenhedenlijst van deze repository',
    grond: 'data/inhoud/SCHEMA.md redactieregel 6 "kW is niet kWh" — de eenheid is de vorm waarin dit project data noteert',
  },
  interne_links: {
    eis: '§22 "Interne links"',
    vorm: 'minstens één link in <main> naar een INDEX-route die NIET in de vaste navigatie staat en niet de pagina zelf is',
    grond: 'de toelichting bij verwant() in scripts/seo/lib/sjabloon.mjs: een link die ook in de vaste navigatie staat, kost geen crawlbare link en voegt er dus ook geen toe',
  },
  metadata: {
    eis: '§22 "Metadata"',
    vorm: 'title, description, zelfverwijzende canonical, og:url en precies één h1 aanwezig, en title en description binnen de lengtegrenzen van poort 4',
    grond: 'poort 4 in scripts/seo/audit.mjs — dezelfde velden en dezelfde grenzen, geen tweede norm',
  },
  conversie: {
    eis: '§22 "Conversie"',
    vorm: 'conversiestatus_actueel is MET_RAPPORTAGETYPE, of de pagina draagt zelf een <form>',
    grond: 'scripts/seo/lib/ctastatus.mjs CONVERSIESTATUS; gemeten in data/seo/paginaclassificatie.json',
  },
  zoekintentie: {
    eis: '§22 "Zoekintentie"',
    vorm: 'de classificatie heeft een intentie_primair EN een rapportagetype afgeleid',
    grond: 'data/seo/paginaclassificatie.json, velden intentie_primair (uit data/seo/nationaal-doel.json) en rapportagetype',
  },
  bronvermeldingen: {
    eis: '§22 "Bronvermeldingen"',
    vorm: 'minstens één data-bron in <main> met een externe link én een datum tussen haakjes',
    grond: 'bronregel() in scripts/seo/lib/sjabloon.mjs zet naam, url en datum; data/inhoud/SCHEMA.md eist bron_url en bron_datum bij elke claim',
  },
  actualiteit: {
    eis: '§22 "Actualiteit"',
    vorm: 'de pagina draagt een dateModified die gelijk is aan de datum in het vingerafdrukgrootboek',
    grond: 'scripts/seo/lib/vingerafdruk.mjs — de wijzigingsdatum komt uit de inhoud en niet uit de klok; data/seo/vingerafdrukken.json is het grootboek',
    bevinding:
      'GEMETEN OP 3 DECEMBER 2026, en dit is een structureel verschil en geen toeval. De 350 regiopagina\'s '
      + 'halen dit element: scripts/seo/genereer.mjs geeft `gewijzigd: VINGER_PLAATSHOUDER` mee, dus het '
      + 'grootboek bepaalt de datum en pagina en sitemap noemen dezelfde dag. De nationale pagina\'s halen '
      + 'het niet, en er zijn twee oorzaken. De 46 gegenereerde nationale pagina\'s krijgen in '
      + 'scripts/seo/genereer-nationaal.mjs `gewijzigd: j.gewijzigd` — het met de hand onderhouden veld uit '
      + 'data/inhoud — zodat hun dateModified 2026-10-10 was terwijl het grootboek 2026-11-10 hield; de '
      + 'sitemap leest het grootboek en de pagina leest het inhoudsbestand. De 35 met de hand geschreven '
      + 'nationale pagina\'s dragen in het geheel geen dateModified: scripts/seo/herstel-bestaand.mjs zet '
      + 'een @graph met WebPage maar geeft daar geen datum aan mee. NIET GEREPAREERD in deze ronde: de fix '
      + 'is één regel (dezelfde plaatshouder als in genereer.mjs), maar hij verschuift de hash van alle 46 '
      + 'gegenereerde nationale pagina\'s en daarmee hun lastmod — ook die van de 37 pagina\'s waarvan de '
      + 'inhoud niet is veranderd. Dat is een signaalbesluit over 46 pagina\'s en geen inhoudelijke '
      + 'verbetering van één pagina.',
  },
});

/* De eenheden waarin deze repository meet. Dit is GEEN zoekwoordenlijst: het
   patroon eist een GETAL vóór de eenheid, dus het meet de vorm "meetwaarde" en
   niet het voorkomen van een woord. `kW` alleen is geen treffer — precies de
   homoniemval die hier eerder is geraakt. */
const EENHEDEN = ['kWh', 'kWp', 'kVA', 'MWh', 'MWp', 'kW', 'MW', 'Wp', 'kWe', 'm²', 'mm', 'A', 'V', '%', '€'];
const MEETWAARDE = new RegExp(
  `(?:€\\s*\\d|\\d(?:[\\d.,]*\\d)?\\s*(?:${EENHEDEN.filter((e) => e !== '€').map((e) => e.replace('²', '²')).join('|')})(?![a-zà-ÿ]))`,
  'u'
);

/* ============================================================================
   DE BELOFTEVORM — de enige tekstmeting in dit bestand, en waarom zij mag
   ----------------------------------------------------------------------------
   Een conversieknop op deze site heeft één van twee vormen:

     "Vraag <een|de> <naam van het product> aan"
     "<iets anders>"                               — navigatie, geen belofte

   De eerste vorm NOEMT een product. Dat is een belofte, en een belofte moet
   een product hebben om op te rusten. Deze meting zoekt dus niet naar een
   woord uit een lijst maar naar die VORM, en vergelijkt de genoemde naam
   daarna met twee registers die al bestaan:

     scripts/seo/lib/conversiepropositie.mjs  PROPOSITIES[*].label
     data/seo/vlaggen.json                    vlaggen[*].cta_label waar aan

   Staat de naam in geen van beide, dan belooft de knop een product dat nergens
   bestaat — geen modulelijst, geen datavereisten, geen gemeten levering. Dat is
   de belofte die de conversieweg niet kan waarmaken.

   WAAROM DIT GEEN TWEEDE BELEIDSBESTAND IS. De lijst toegestane namen wordt
   bij elke run OPGEBOUWD uit die twee registers. Zet iemand een vlag uit, dan
   verdwijnt de naam hier automatisch en wordt de poort rood op elke pagina die
   hem nog noemt. Er valt hier niets te onderhouden.
   ========================================================================== */
export const BELOFTEVORM = /^\s*(?:Vraag|Ontvang|Download)\s+(?:een|de|het|uw|dit)\s+(.+?)\s+aan\s*$/u;

/** Alle productnamen die een knop MAG noemen, uit de bestaande registers. */
export function toegestaneBeloften(vlaggenbestand = null) {
  const v = vlaggenbestand || lees('data', 'seo', 'vlaggen.json');
  const uit = new Map();
  for (const [sleutel, p] of Object.entries(PROPOSITIES)) {
    uit.set(p.label, { herkomst: `PROPOSITIES.${sleutel} in scripts/seo/lib/conversiepropositie.mjs`, soort: 'propositie' });
  }
  for (const [type, vlag] of Object.entries(v.vlaggen || {})) {
    if (vlag?.aan !== true || !vlag.cta_label) continue;
    uit.set(vlag.cta_label, { herkomst: `vlaggen.${type} in data/seo/vlaggen.json`, soort: 'rapportagetype' });
  }
  return uit;
}

/** Welk rapportagetype hoort bij welk toegestaan label — alleen actieve vlaggen. */
export function typePerLabel(vlaggenbestand = null) {
  const v = vlaggenbestand || lees('data', 'seo', 'vlaggen.json');
  const uit = new Map();
  for (const [type, vlag] of Object.entries(v.vlaggen || {})) {
    if (vlag?.aan !== true || !vlag.cta_label) continue;
    uit.set(vlag.cta_label, type);
  }
  return uit;
}

/* ============================================================================
   DE DRIE REGELS VAN POORT 19
   ----------------------------------------------------------------------------
   R1  ONGEREGISTREERD PRODUCT. Een knop met de belofteVORM noemt een naam die
       in geen van de twee registers staat. Er is dan geen modulelijst, geen
       datavereistenlijst en geen gemeten levering waar de belofte op rust.

   R2  CONTEXTVRIJE BESTEMMING. Een knop die een product bij naam noemt wijst
       naar een pad zonder querystring. Uitgezonderd: een anker op de pagina
       zelf (navigatie naar de plek waar de belofte staat uitgeschreven) en een
       externe boekings-URL (een bewuste commerciële keuze die
       integreer-conversie.mjs met reden niet aanraakt).

   R3  ONBEREIKBAAR PRODUCT. Een pagina noemt een rapportagetype bij naam,
       maar geen enkele knop op die pagina draagt dat type mee naar de
       aanvraag. De naam staat er dan wel en gaat nergens naartoe.

   NIET BLOKKEREND, WEL GETELD: een knop die een rapportagetype meedraagt naar
   een propositie die dat type niet bij naam noemt. Dat staat als openstaand
   punt in data/seo/vlaggen.json onder
   `_openstaand.landingspagina_degradeert_de_belofte` en is op 395 knoppen
   gemeten. Een bekend geregistreerd openstaand punt tot regressie promoveren
   blokkeert een release om iets wat niemand heeft gebroken.
   ========================================================================== */

/**
 * Beoordeelt de knoppen van ÉÉN pagina.
 *
 * @param {{url:string, cta_actueel:{href:string,tekst:string}[]}} pagina
 * @param {{toegestaan:Map<string,object>, typePerLabel:Map<string,string>}} ctx
 * @returns {{bevindingen:object[], beloften:object[], landing_degradeert:number}}
 */
export function beoordeelKnoppen(pagina, ctx) {
  const bevindingen = [];
  const beloften = [];
  const genoemd = new Set();
  const gedragen = new Set();
  let landing = 0;

  for (const knop of pagina.cta_actueel || []) {
    const href = String(knop.href || '').replace(/&amp;/g, '&');
    const type = /[?&]rapportagetype=([^&#]+)/.exec(href);
    if (type) {
      gedragen.add(decodeURIComponent(type[1]));
      landing += 1;
    }

    const m = BELOFTEVORM.exec(String(knop.tekst || ''));
    if (!m) continue;
    const label = String(knop.tekst).trim();
    const gedekt = ctx.toegestaan.get(label) || null;
    beloften.push({ tekst: label, href, gedekt: Boolean(gedekt), herkomst: gedekt?.herkomst || null });

    if (!gedekt) {
      bevindingen.push({
        regel: 'R1',
        url: pagina.url,
        knop: label,
        href,
        product: m[1],
        reden:
          `de knop belooft "${m[1]}" bij naam, en die naam staat niet in PROPOSITIES `
          + 'en niet als cta_label van een rapportagetype met een actieve vlag',
      });
      continue;
    }

    if (ctx.typePerLabel.has(label)) genoemd.add(ctx.typePerLabel.get(label));

    const isAnker = href.startsWith('#');
    const isBoeking = /^https?:\/\/(www\.)?calendly\.com/.test(href);
    const draagtContext = href.split('#')[0].includes('?');
    if (!isAnker && !isBoeking && !draagtContext) {
      bevindingen.push({
        regel: 'R2',
        url: pagina.url,
        knop: label,
        href,
        product: m[1],
        reden: `noemt een product bij naam en wijst naar '${href}' zonder enige context (geen herkomst, geen propositie)`,
      });
    }
  }

  for (const type of genoemd) {
    if (gedragen.has(type)) continue;
    bevindingen.push({
      regel: 'R3',
      url: pagina.url,
      knop: null,
      href: null,
      product: type,
      reden: `noemt het rapportagetype '${type}' op een knop, maar geen enkele knop op deze pagina draagt dat type mee naar de aanvraag`,
    });
  }

  return { bevindingen, beloften, landing_degradeert: landing };
}

/* ============================================================================
   DE ELEMENTMETING OVER ÉÉN PAGINA
   ========================================================================== */

const mainVan = (html) => {
  const m = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(html);
  return m ? m[1] : '';
};

/** De secties van <main>, als stukken tekst. Vorm, geen semantiek. */
function secties(main) {
  const uit = [...main.matchAll(/<section\b[\s\S]*?<\/section>/gi)].map((m) => m[0]);
  return uit.length ? uit : [main];
}

const ontdoeTags = (s) =>
  s
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Interne hrefs in <main>, als routes zonder leidende streep. */
export function interneRoutes(main, paginaRoute) {
  const uit = new Set();
  for (const m of main.matchAll(/<a\b[^>]*href="([^"]+)"/gi)) {
    let h = m[1].replace(/&amp;/g, '&').trim();
    if (!h || /^[a-z][a-z0-9+.-]*:/i.test(h) || h.startsWith('//') || h.startsWith('#')) continue;
    h = h.split('#')[0].split('?')[0];
    if (!h) continue;
    /* Relatief oplossen tegen de map van de pagina, net als een browser —
       dezelfde regel als hrefAlsPad() in integreer-conversie.mjs. */
    if (!h.startsWith('/')) {
      const basis = `/${String(paginaRoute || '')}`.replace(/[^/]*$/, '');
      const delen = [];
      for (const d of (basis + h).split('/')) {
        if (d === '' || d === '.') continue;
        if (d === '..') { delen.pop(); continue; }
        delen.push(d);
      }
      h = `/${delen.join('/')}`;
    }
    const route = h.replace(/^\/+/, '').replace(/\/$/, '');
    if (route === String(paginaRoute || '')) continue;
    uit.add(route);
  }
  return uit;
}

const NAVROUTES = new Set(NOSCRIPT_NAV.map(([h]) => String(h).replace(/^\/+/, '').replace(/\/$/, '')));

/**
 * Meet de elf elementen op één pagina.
 *
 * @param {object} o
 * @param {string} o.html           de bytes van de pagina zoals ze op schijf staan
 * @param {object} o.klassificatie  de rij uit data/seo/paginaclassificatie.json
 * @param {Set<string>} o.indexRoutes
 * @param {Set<string>} o.projectRoutes
 * @param {object} o.grootboek      data/seo/vingerafdrukken.json, veld routes
 * @param {string} o.route
 * @returns {Record<string, {aan:boolean, meting:string}>}
 */
export function meetElementen({ html, klassificatie: k, indexRoutes, projectRoutes, grootboek, route }) {
  const main = mainVan(html);
  const uit = {};

  uit.direct_antwoord = (() => {
    const n = (main.match(/data-direct-antwoord/g) || []).length;
    return { aan: n > 0, meting: `${n} antwoordblok(ken) in <main>` };
  })();

  uit.technische_inhoud = (() => {
    const specBlokken = [...main.matchAll(/<div class="ve-spec[\s\S]*?<\/dl>/gi)];
    const paren = specBlokken.reduce((s, m) => s + (m[0].match(/<dt\b/g) || []).length, 0);
    const tabelRijen = [...main.matchAll(/<table\b[\s\S]*?<\/table>/gi)].map((m) => (m[0].match(/<tr\b/g) || []).length);
    const grootsteTabel = tabelRijen.length ? Math.max(...tabelRijen) : 0;
    return {
      aan: paren >= 3 || grootsteTabel >= 3,
      meting: `${paren} dt/dd-paar(en) in ${specBlokken.length} specificatieblok(ken), grootste tabel ${grootsteTabel} rij(en)`,
    };
  })();

  uit.relevante_data = (() => {
    const tekst = ontdoeTags(main);
    const n = (tekst.match(new RegExp(MEETWAARDE.source, 'gu')) || []).length;
    return { aan: n > 0, meting: `${n} meetwaarde(n) (getal met eenheid) in <main>` };
  })();

  uit.onderbouwing = (() => {
    let metWaarde = 0;
    let zonderBron = 0;
    for (const s of secties(main)) {
      if (!MEETWAARDE.test(ontdoeTags(s))) continue;
      metWaarde += 1;
      if (!/data-bron/.test(s)) zonderBron += 1;
    }
    return {
      aan: metWaarde > 0 && zonderBron === 0,
      meting: `${metWaarde} sectie(s) met een meetwaarde, waarvan ${zonderBron} zonder zichtbare bron in diezelfde sectie`,
    };
  })();

  uit.praktijkvoorbeelden = (() => {
    const routes = interneRoutes(main, route);
    const treffers = [...routes].filter((r) => projectRoutes.has(r));
    return { aan: treffers.length > 0, meting: `${treffers.length} link(s) naar een echt project` };
  })();

  uit.interne_links = (() => {
    const routes = interneRoutes(main, route);
    const eigen = [...routes].filter((r) => indexRoutes.has(r) && !NAVROUTES.has(r));
    return { aan: eigen.length > 0, meting: `${eigen.length} eigen link(s) naar een INDEX-route buiten de vaste navigatie` };
  })();

  uit.metadata = (() => {
    const een = (re) => { const m = re.exec(html); return m ? m[1] : null; };
    const titel = een(/<title>([\s\S]*?)<\/title>/i);
    const desc = een(/<meta name="description" content="([\s\S]*?)">/i);
    const canon = een(/<link rel="canonical" href="([^"]*)"/i);
    const ogUrl = een(/<meta property="og:url" content="([^"]*)"/i);
    const h1 = (html.match(/<h1\b/g) || []).length;
    const gebreken = [];
    if (!titel) gebreken.push('geen title');
    if (!desc) gebreken.push('geen description');
    if (!canon) gebreken.push('geen canonical');
    if (!ogUrl) gebreken.push('geen og:url');
    if (canon && ogUrl && canon !== ogUrl) gebreken.push('og:url wijkt af van canonical');
    if (h1 !== 1) gebreken.push(`${h1} h1-elementen`);
    if (titel && (titel.length < 25 || titel.length > 70)) gebreken.push(`titellengte ${titel.length}`);
    if (desc && (desc.length < 70 || desc.length > 165)) gebreken.push(`descriptionlengte ${desc.length}`);
    return { aan: gebreken.length === 0, meting: gebreken.length ? gebreken.join('; ') : 'alle velden aanwezig en binnen de grenzen van poort 4' };
  })();

  uit.conversie = (() => {
    const status = k?.conversiestatus_actueel || null;
    const eigenFormulier = /<form\b/i.test(html);
    return {
      aan: status === 'MET_RAPPORTAGETYPE' || eigenFormulier,
      meting: `conversiestatus_actueel ${status || '(geen)'}${eigenFormulier ? ' en een eigen <form>' : ''}`,
    };
  })();

  uit.zoekintentie = (() => {
    const intentie = k?.intentie_primair || null;
    const type = k?.rapportagetype || null;
    return {
      aan: Boolean(intentie && type),
      meting: `intentie ${intentie ? `"${intentie}"` : '(geen)'} · rapportagetype ${type || '(geen)'}`,
    };
  })();

  uit.bronvermeldingen = (() => {
    const blokken = [...main.matchAll(/<p class="ve-small" data-bron>([\s\S]*?)<\/p>/gi)].map((m) => m[1]);
    const volledig = blokken.filter((b) => /<a\b[^>]*href="https?:\/\//i.test(b) && /\(\s*\d{4}-\d{2}-\d{2}\s*\)/.test(b));
    return { aan: volledig.length > 0, meting: `${blokken.length} bronregel(s), waarvan ${volledig.length} met externe link en datum` };
  })();

  uit.actualiteit = (() => {
    const m = /"dateModified"\s*:\s*"([^"]+)"/.exec(html);
    const opPagina = m ? m[1] : null;
    const inGrootboek = grootboek?.[route]?.gewijzigd || null;
    return {
      aan: Boolean(opPagina && inGrootboek && opPagina === inGrootboek),
      meting: `dateModified ${opPagina || '(geen)'} · grootboek ${inGrootboek || '(geen rij)'}`,
    };
  })();

  return uit;
}

/* ============================================================================
   DE HELE METING
   ========================================================================== */

/**
 * Meet alle geclassificeerde pagina's.
 *
 * @param {object} [bronnen] voor de toetsen: geef de registers mee in plaats
 *                           van ze van schijf te lezen.
 */
export function meetAlles(bronnen = {}) {
  const klass = bronnen.klassificatie || lees('data', 'seo', 'paginaclassificatie.json');
  const reg = bronnen.routes || lees('data', 'seo', 'routes.json');
  const vlag = bronnen.vlaggen || lees('data', 'seo', 'vlaggen.json');
  const vingers = bronnen.vingerafdrukken || lees('data', 'seo', 'vingerafdrukken.json');
  const proj = bronnen.projecten || lees('scripts', 'projecten.json');
  const htmlVoor =
    bronnen.htmlVoor
    || ((route) => {
      const kandidaten = [
        resolve(WORTEL, route === '' ? 'index.html' : `${route}.html`),
        resolve(WORTEL, route, 'index.html'),
      ];
      const p = kandidaten.find((k) => existsSync(k));
      return p ? readFileSync(p, 'utf8') : null;
    });

  const indexRoutes = new Set(reg.routes.filter((r) => r.staat === 'INDEX').map((r) => r.route));
  const projectRoutes = new Set(proj.projecten.map((p) => p.slug));
  const grootboek = vingers.routes || {};
  const toegestaan = toegestaneBeloften(vlag);
  const labelType = typePerLabel(vlag);

  const paginas = [];
  for (const k of klass.paginas) {
    const route = k.url === '/' ? '' : String(k.url).replace(/^\/+/, '');
    const commercieel = Boolean(k.rapportagetype) && k.indexeerbaar === true && !k.doorverwijzing_naar;
    const html = htmlVoor(route);
    const rij = {
      url: k.url,
      route,
      paginatype: k.paginatype,
      soort: reg.routes.find((r) => r.route === route)?.soort || null,
      rapportagetype: k.rapportagetype || null,
      intentie: k.intentie_primair || null,
      commercieel,
      commercieel_grond: commercieel
        ? `rapportagetype ${k.rapportagetype}, indexeerbaar, geen doorverwijsstub`
        : [
            !k.rapportagetype ? 'geen rapportagetype — niets te verkopen' : null,
            k.indexeerbaar !== true ? 'niet indexeerbaar' : null,
            k.doorverwijzing_naar ? `doorverwijsstub naar ${k.doorverwijzing_naar}` : null,
          ].filter(Boolean).join('; '),
    };

    if (!commercieel || !html) {
      rij.elementen = null;
      rij.gemeten = false;
      rij.niet_gemeten_reden = !commercieel ? 'geen commerciële zoekintentie' : 'geen bestand op schijf';
      paginas.push(rij);
      continue;
    }

    rij.gemeten = true;
    rij.elementen = meetElementen({ html, klassificatie: k, indexRoutes, projectRoutes, grootboek, route });
    rij.aantal_aan = Object.values(rij.elementen).filter((e) => e.aan).length;
    rij.mist = Object.entries(rij.elementen).filter(([, e]) => !e.aan).map(([n]) => n);

    const uitslag = beoordeelKnoppen(k, { toegestaan, typePerLabel: labelType });
    rij.beloften = uitslag.beloften;
    rij.ongedekte_beloften = uitslag.bevindingen;
    rij.landing_degradeert = uitslag.landing_degradeert;
    paginas.push(rij);
  }

  return { paginas, toegestaan };
}

/** De samenvatting die in het uitvoerbestand komt. */
export function maakSamenvatting(paginas) {
  const gemeten = paginas.filter((p) => p.gemeten);
  const perElement = {};
  for (const naam of Object.keys(ELEMENTEN)) {
    const aan = gemeten.filter((p) => p.elementen[naam].aan).length;
    perElement[naam] = { draagt: aan, mist: gemeten.length - aan };
  }
  const perSoort = {};
  for (const p of gemeten) {
    const s = p.soort === 'regio' ? 'regio' : 'nationaal';
    perSoort[s] = perSoort[s] || { aantal: 0, som: 0 };
    perSoort[s].aantal += 1;
    perSoort[s].som += p.aantal_aan;
  }
  for (const s of Object.keys(perSoort)) {
    perSoort[s].gemiddeld_aantal_elementen = Number((perSoort[s].som / perSoort[s].aantal).toFixed(2));
    delete perSoort[s].som;
  }
  const ongedekt = gemeten.flatMap((p) => p.ongedekte_beloften);
  return {
    aantal_paginas: paginas.length,
    commercieel: gemeten.length,
    niet_commercieel: paginas.length - gemeten.length,
    niet_commercieel_redenen: (() => {
      const m = {};
      for (const p of paginas.filter((x) => !x.gemeten)) {
        const k = p.niet_gemeten_reden === 'geen commerciële zoekintentie' ? p.commercieel_grond : p.niet_gemeten_reden;
        m[k] = (m[k] || 0) + 1;
      }
      return m;
    })(),
    per_element: perElement,
    per_soort: perSoort,
    bevindingen: ongedekt.length,
    bevindingen_per_regel: (() => {
      const m = { R1: 0, R2: 0, R3: 0 };
      for (const b of ongedekt) m[b.regel] = (m[b.regel] || 0) + 1;
      return m;
    })(),
    bevindingen_paginas: [...new Set(ongedekt.map((b) => b.url))].sort(),
    landing_degradeert: gemeten.reduce((s, p) => s + p.landing_degradeert, 0),
  };
}
