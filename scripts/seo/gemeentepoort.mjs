/* ============================================================================
   §16 — DE GEMEENTEPAGINA'S, DERTIEN ASPECTEN EN VIER GRADATIES
   ----------------------------------------------------------------------------
   De order vraagt alle gemeentepagina's opnieuw te genereren en daarna te
   controleren op dertien aspecten, met een uitslag in vier gradaties. Deze
   module doet het tweede deel; `genereer.mjs` doet het eerste.

   WAT DEZE POORT NIET DOET, en dat is een eis van §16: zij publiceert niets.
   Zij verzet geen enkele route van PENDING naar INDEX, zij raakt
   `publicatiebesluit.json` niet aan en zij schrijft geen sitemapregel. Er staat
   geen enkele schrijfactie in dit bestand behalve de uitvoer naar de terminal.
   De order is daar expliciet over: "produceer niet automatisch 326
   indexeerbare productiepagina's, behoud alle publicatiepoorten". Een poort
   die zijn eigen oordeel mag doorvoeren, is geen poort.

   DE VIER GRADATIES, en zij zijn cumulatief:

     GEGENEREERD              het bestand bestaat en is leesbaar
     INHOUDELIJK_GEACCEPTEERD de tien inhoudelijke aspecten kloppen
     PUBLICATIEKLAAR          én indexeerbaar, actueel, licentie in orde
     GEBLOKKEERD              ten minste één aspect staat aantoonbaar fout

   `null` is geen vierde gradatie maar een vierde WAARDE per aspect: NIET
   GEMETEN. Een aspect dat niet te meten valt, mag een pagina niet blokkeren
   en mag haar ook niet goedkeuren; het aantal staat apart in de uitvoer.

   WAAROM DIT NIET IN `audit.mjs` ZIT. Die poort meet de hele site per
   onderwerp — metadata over alle pagina's, dode links over alle pagina's. §16
   vraagt het omgekeerde: per GEMEENTEPAGINA alle aspecten bij elkaar, zodat
   een pagina met negen goede aspecten en één fout aspect als één geheel
   zichtbaar wordt in plaats van als een regel in poort 4 en een regel in poort
   7. De twee overlappen in wat zij lezen en zijn het eens over wat goed is;
   het verschil is de as waarlangs zij rapporteren.

   Draaien: node scripts/seo/gemeentepoort.mjs [--json] [--volledig]
   ============================================================================ */

import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '../..');

export const GRADATIES = ['GEGENEREERD', 'INHOUDELIJK_GEACCEPTEERD', 'PUBLICATIEKLAAR', 'GEBLOKKEERD'];

/* De dertien aspecten van §16, in de volgorde van de order.

   `blokkeert` zegt of een fout op dit aspect de pagina op GEBLOKKEERD zet, en
   `laag` of het aspect meetelt voor INHOUDELIJK_GEACCEPTEERD of pas voor
   PUBLICATIEKLAAR. Dat onderscheid is de hele reden dat er vier gradaties zijn:
   een pagina kan inhoudelijk kloppen en toch niet publicatieklaar zijn omdat
   een subsidiedatum is verlopen, en dat is iets anders dan een pagina met een
   kapot schema. */
export const ASPECTEN = [
  /* `areaServed` is het aspect waar de eerste versie van deze poort fout zat,
     en de fout is leerzaam genoeg om te bewaren.

     §16 noemt areaServed als te controleren aspect, en ik las dat als "de
     gemeentepagina hoort haar gemeente als servicegebied te noemen". Dat gaf
     326 van 337 pagina's rood. Het bleek geen defect: de GEO-review van 3
     december 2026 heeft die bewering er juist UITGEHAALD. Vibe heeft in 11 van
     de 342 gemeenten een project opgeleverd; op de andere 326 zegt de
     zichtbare tekst "hier is nog geen project opgeleverd" terwijl de JSON-LD
     het gebied als servicegebied claimde. Gestructureerde data die de pagina
     tegenspreekt is het ergste soort.

     Een checklijstpunt letterlijk toepassen vroeg hier dus precies de claim
     terug die een eerdere review als ongegrond had geschrapt. Het aspect meet
     nu in BEIDE richtingen: met bewezen werk hoort het gebied er te staan,
     zonder bewezen werk hoort er het land te staan én de gemeente NIET. Zo
     vangt het aspect ook de oude fout, en niet alleen de nieuwe. */
  { sleutel: 'areaserved', laag: 'inhoud', blokkeert: true, wat: 'areaServed noemt de gemeente alleen bij bewezen lokaal werk, anders het land' },
  { sleutel: 'geografisch', laag: 'inhoud', blokkeert: true, wat: 'gemeentecode en coördinaten identificeren de gemeente' },
  { sleutel: 'structured_data', laag: 'inhoud', blokkeert: true, wat: 'één geldige JSON-LD-graaf met de verwachte typen' },
  { sleutel: 'metadata', laag: 'inhoud', blokkeert: true, wat: 'titel, beschrijving, og- en twitter-velden aanwezig' },
  { sleutel: 'canonical', laag: 'inhoud', blokkeert: true, wat: 'canonical wijst naar de eigen route op de canonieke host' },
  { sleutel: 'interne_links', laag: 'inhoud', blokkeert: true, wat: 'links naar de provincie en naar ten minste één landelijke pagina' },
  { sleutel: 'conversiecomponent', laag: 'inhoud', blokkeert: true, wat: 'een PRIMAIRE knop die op het aanvraagformulier uitkomt' },
  { sleutel: 'rapportcontext', laag: 'inhoud', blokkeert: true, wat: 'de knop draagt de herkomstroute en een propositie mee' },
  { sleutel: 'bronvermelding', laag: 'inhoud', blokkeert: true, wat: 'elk cijferblok draagt een zichtbare bronregel met peildatum' },
  { sleutel: 'semantische_uniciteit', laag: 'inhoud', blokkeert: true, wat: 'ten minste twee bewijsalinea\'s staan op geen andere gemeentepagina' },
  { sleutel: 'actualiteit', laag: 'publicatie', blokkeert: true, wat: 'geen verlopen tijdgebonden uitspraak zonder geldige erkenning' },
  { sleutel: 'licentiepoort', laag: 'publicatie', blokkeert: true, wat: 'elke aangehaalde bron heeft een vastgelegde licentie' },
  { sleutel: 'indexeerbaarheid', laag: 'publicatie', blokkeert: true, wat: 'staat INDEX, robots laat indexeren toe, en de route staat in de sitemap' },
];

function lees(pad) {
  return JSON.parse(readFileSync(resolve(WORTEL, pad), 'utf8'));
}

/* ------------------------------------------------------------------ bronnen */

/**
 * De licentie per bron-URL, uit de bewijsregisters.
 *
 * De registers noemen hun licentie onder een eigen sleutel: `licentie` bij de
 * meeste, `licentie_netbeheergebieden` bij de netbeheerders omdat dat register
 * twee bronnen combineert. Daarom wordt op het PREFIX `licentie` gezocht en
 * niet op de exacte naam — die laatste gaf bij het bouwen van deze poort een
 * valse bevinding op een register dat zijn licentie wel degelijk vastlegt.
 */
export function licentiesPerBron() {
  const uit = [];
  const registers = [
    'data/bewijs/vestigingen.json',
    'data/bewijs/bedrijventerreinen.json',
    'data/bewijs/netbeheerders.json',
    'data/bewijs/bedrijfstakken.json',
    'data/geo/bron.json',
  ];
  for (const pad of registers) {
    if (!existsSync(resolve(WORTEL, pad))) continue;
    const d = lees(pad);
    const licenties = Object.entries(d)
      .filter(([k, v]) => k.startsWith('licentie') && typeof v === 'string' && v.trim())
      .map(([, v]) => v);
    const urls = Object.entries(d)
      .filter(([k, v]) => /^(bron_url|endpoint|bron_gemeentegrenzen_url)/.test(k) && typeof v === 'string')
      .map(([, v]) => v);
    uit.push({ register: pad, licenties, urls });
  }
  return uit;
}

/**
 * De tekst van alle registers die een licentie vastleggen, als één hooiberg.
 *
 * DE HOST IS DE VERKEERDE SLEUTEL, en dat was de tweede fout in de eerste
 * versie van deze poort: zij vergeleek het domein van de aangehaalde bron met
 * het domein in het register, en gaf 337 van 337 rood. De registers leggen het
 * API-endpoint vast (`datasets.cbs.nl`, `service.pdok.nl`), terwijl een pagina
 * de MENSLEESBARE vindplaats van dezelfde dataset aanhaalt
 * (`opendata.cbs.nl/statline`, `data.overheid.nl/dataset/...`). Twee domeinen,
 * één bron, en de licentie geldt voor de bron.
 *
 * Wat beide kanten wél delen is het DATASETKENMERK: `81575NED` staat in de
 * CBS-URL en in `bron` van het register, en
 * `81000-netbeheergebieden-...` staat in de aangehaalde URL en letterlijk in
 * de licentieverklaring. Dat kenmerk is de sleutel: uniek, en aan beide zijden
 * vastgelegd in plaats van afgeleid.
 */
export function licentieHooiberg() {
  const stukken = [];
  for (const pad of [
    'data/bewijs/vestigingen.json',
    'data/bewijs/bedrijventerreinen.json',
    'data/bewijs/netbeheerders.json',
    'data/bewijs/bedrijfstakken.json',
    'data/geo/bron.json',
  ]) {
    if (!existsSync(resolve(WORTEL, pad))) continue;
    const d = lees(pad);
    const heeftLicentie = Object.keys(d).some(
      (k) => k.startsWith('licentie') && typeof d[k] === 'string' && d[k].trim(),
    );
    if (!heeftLicentie) continue;
    for (const [k, v] of Object.entries(d)) {
      if (typeof v === 'string' && /^(bron|licentie|endpoint)/.test(k)) stukken.push(v);
    }
  }
  return normaliseer(stukken.join(' \n '));
}

/** Streepjes, liggende streepjes en hoofdletters weg; dan is 'ligging-x' gelijk aan 'ligging X'. */
function normaliseer(s) {
  return String(s).toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
}

/**
 * De kenmerken waarmee een aangehaalde URL een dataset aanwijst.
 *
 * Dit zijn het CBS-tabelnummer uit het fragment of pad, en de padsegmenten van
 * `/dataset/<slug>`. Een kenmerk korter dan vijf tekens valt weg: `nl` of
 * `table` wijst geen dataset aan en zou in elke hooiberg een treffer geven.
 */
export function datasetkenmerken(urlTekst) {
  const uit = new Set();
  const cbs = urlTekst.match(/\b\d{5}[A-Z]{3}\b/g) || [];
  for (const c of cbs) uit.add(normaliseer(c));
  for (const m of urlTekst.matchAll(/\/dataset\/([^/?#]+)/g)) {
    const seg = normaliseer(decodeURIComponent(m[1]));
    if (seg.length >= 5) uit.add(seg);
  }
  return [...uit];
}

/* ------------------------------------------------------------------- lezing */

const HOST = 'https://www.vibeenergy.nl';

/** De zichtbare tekst van de pagina, zonder script, style, head en navigatie. */
export function zichtbareTekst(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * De bewijsalinea's van een pagina: alinea's met een cijfer erin.
 *
 * Dit is de grondstof voor de uniciteitsmeting. Een gemeentepagina die alleen
 * sjabloontekst draagt, heeft geen eigen bewijsalinea — en dat is precies de
 * vorm die §16 met "semantische uniciteit" bedoelt. Alinea's uit navigatie en
 * voettekst vallen er al uit via `zichtbareTekst`-achtige verwijdering, hier
 * per <p> toegepast zodat de grens de alinea blijft.
 */
export function bewijsalineas(html) {
  const romp = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  const uit = [];
  for (const m of romp.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const tekst = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (tekst.length > 40 && /\d/.test(tekst)) uit.push(tekst);
  }
  return uit;
}

/** De JSON-LD-graaf van een pagina, of null als zij ontbreekt of kapot is. */
export function graaf(html) {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    const d = JSON.parse(m[1]);
    return Array.isArray(d['@graph']) ? d : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------- de dertien metingen */

/**
 * Meet één gemeentepagina.
 *
 * `alineaTelling` is een Map van bewijsalinea naar het aantal gemeentepagina's
 * waarop zij voorkomt. Die wordt door `meetAlles` één keer opgebouwd, want de
 * uniciteitsvraag is per definitie niet binnen één pagina te beantwoorden.
 */
export function meetPagina({ route, record, html, alineaTelling, sitemapRoutes, verlopenPerRoute, hooiberg }) {
  const a = Object.create(null);
  for (const asp of ASPECTEN) a[asp.sleutel] = null;
  const g = graaf(html);

  /* 1 · areaServed, in beide richtingen — zie de uitleg bij ASPECTEN. */
  if (g) {
    const gebieden = [];
    for (const k of g['@graph']) {
      const as = k.areaServed;
      if (as && typeof as === 'object' && as.name) gebieden.push(String(as.name));
    }
    const noemtGemeente = gebieden.includes(record.naam);
    const noemtLand = gebieden.includes('Nederland');
    a.areaserved = record.eigen_projecten > 0 ? noemtGemeente : (noemtLand && !noemtGemeente);
  }

  /* 2 · Geografische identificatie: de gemeentecode uit het register ÉN
     coördinaten. De code is wat de pagina onverwisselbaar maakt — twee
     gemeenten mogen dezelfde naam dragen, nooit dezelfde code. */
  if (g) {
    const gebied = g['@graph'].find((k) => k['@type'] === 'AdministrativeArea' && k.identifier);
    a.geografisch = Boolean(
      gebied
      && String(gebied.identifier) === String(record.gemeentecode)
      && gebied.geo
      && Number.isFinite(Number(gebied.geo.latitude))
      && Number.isFinite(Number(gebied.geo.longitude)),
    );
  } else {
    a.geografisch = false;
  }

  /* 3 · Structured data: één graaf, en de vier typen die een regiopagina
     hoort te dragen. Minder dan één blok is geen schema; meer dan één blok
     laat twee grafen om dezelfde @id's vechten. */
  const blokken = (html.match(/application\/ld\+json/g) || []).length;
  if (g && blokken === 1) {
    const typen = new Set(g['@graph'].map((k) => k['@type']));
    a.structured_data = ['WebPage', 'BreadcrumbList', 'AdministrativeArea', 'Service']
      .every((t) => typen.has(t));
  } else {
    a.structured_data = false;
  }

  /* 4 · Metadata. */
  const titel = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  const beschrijving = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  const og = (html.match(/property="og:/g) || []).length;
  const tw = (html.match(/name="twitter:/g) || []).length;
  a.metadata = Boolean(
    titel.length > 15 && titel.includes(record.naam)
    && beschrijving.length > 60 && beschrijving.includes(record.naam)
    && og >= 4 && tw >= 2,
  );

  /* 5 · Canonical: de eigen route, op de canonieke host, zonder slotslash. */
  const canon = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || '';
  a.canonical = canon === `${HOST}/${route}`;

  /* 6 · Interne links: naar de eigen provincie en naar ten minste één
     landelijke pagina. Een gemeentepagina die alleen naar zichzelf en naar de
     homepage wijst, hangt los van de rest van de site; §16 noemt interne
     links apart om precies dat te vinden. */
  const links = new Set([...html.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1].replace(/^\//, '')));
  const provincieroute = route.split('/').slice(0, 2).join('/');
  const landelijk = [...links].filter((l) => /^(sectoren|toepassingen|kennis|oplossingen)\//.test(l));
  a.interne_links = links.has(provincieroute) && landelijk.length >= 1;

  /* 7 en 8 · De conversieknop, en wat zij meedraagt. Dit zijn bewust twee
     aspecten: de knop kan er staan terwijl zij de herkomst niet meeneemt, en
     dan komt een aanvraag binnen zonder te weten over welk gebied hij gaat.

     ───────── DEZE TWEE ASPECTEN PINDEN EEN BESTEMMING, EN DAT HIELD DE
     REPARATIE VAN G-daef74dd TEGEN ─────────
     Hier stond `matchAll(/href="(\/energieadvies\?[^"]*)"/g)` met daarna
     `h.includes('#aanvraag')`. Dat is geen EIGENSCHAP maar een VINDPLAATS: de
     poort keurde precies één bestemming goed, en de repository had die
     bestemming zelf al verlaten. `scripts/seo/test/conversie.test.mjs` schrijft
     op waarom: */
  /* "/energieadvies draagt een BROCHUREFORMULIER zonder adresmatching en zonder
     rapportage. De bestemming is nu /aanvraag — de reis die in deze sessie is
     gemeten: adres, kandidaatkeuze, kwalificatie, rapportage, ondertekende PDF,
     lead." */
  /*  Gemeten op 6 december 2026: zodra de aansluitpas ook de hero-CTA aansluit,
     wijst die knop naar `/aanvraag?…` met acht parameters en werden beide
     aspecten op 337 gemeentepagina's ONWAAR — een poort die rood staat op een
     knop die méér meedraagt dan de knop die zij eiste.

     DE MEETREGEL IS SCHERPER GEWORDEN EN NIET ZWAKKER, op twee punten.
      1 · Zij weegt alleen een PRIMAIRE knop. Hiervoor telde elke `<a href>` op
          de pagina mee, dus ook een voetnootlink of een ghost-knop; een pagina
          zonder enige primaire conversieknop kon groen staan.
      2 · Zij eist dat de knop op het FORMULIER uitkomt, en dat is nu per
          bestemming gemeten in plaats van per tekenreeks: `/aanvraag` IS het
          formulier, `/energieadvies` is een landingspagina en komt alleen met
          `#aanvraag` op zijn formulier uit. Een primaire knop naar
          `/energieadvies?…` ZONDER anker is nog net zo rood als voorheen. */
  const AANVRAAGREIS = /^\/(aanvraag|energieadvies)(\?|#|$)/;
  const knop = [...html.matchAll(/<a\s([^>]*)>/g)]
    .map((m) => m[1])
    .filter((attrs) => /class="[^"]*\bve-btn--primair\b/.test(attrs))
    .map((attrs) => (attrs.match(/\bhref="([^"]*)"/) || [])[1] || '')
    .filter((h) => AANVRAAGREIS.test(h));
  /* `/aanvraag` is zelf het formulier; `/energieadvies` is een landingspagina
     en komt alleen met het anker op zijn formulier uit. */
  a.conversiecomponent = knop.some((h) => /^\/aanvraag(\?|#|$)/.test(h) || h.includes('#aanvraag'));
  a.rapportcontext = knop.some((h) => {
    const q = h.replace(/&amp;/g, '&');
    return q.includes(`van=${encodeURIComponent(route)}`) && /[?&]p=[a-z-]+/.test(q);
  });

  /* 9 · Bronvermelding: elke zichtbare bronregel draagt een peildatum. Een
     bronregel zonder datum laat een cijfer van vorig jaar als vers lezen. */
  const bronregels = [...html.matchAll(/<p class="ve-small" data-bron>([\s\S]*?)<\/p>/g)]
    .map((m) => m[1].replace(/<[^>]+>/g, ' '));
  /* De eerste versie liet ook een LOS JAARTAL gelden als peildatum. Dat is te
     mild: een bronregel die "peiljaar 2022" noemt zonder te zeggen wanneer de
     bron is gelezen, laat een cijfer van vorig jaar als vers lezen — precies wat
     dit aspect moet vinden. Nagemeten over alle gemeentepagina's: 2348
     bronregels, 0 zonder ISO-datum. De milde variant dekte dus niets af en
     maakte het aspect alleen ongevoelig. */
  a.bronvermelding = bronregels.length > 0
    && bronregels.every((r) => /\(\d{4}-\d{2}-\d{2}\)/.test(r));

  /* 10 · Semantische uniciteit. */
  const eigen = bewijsalineas(html).filter((p) => (alineaTelling.get(p) || 0) === 1);
  a.semantische_uniciteit = eigen.length >= 2;

  /* 11 · Actualiteit — uit de audit-laag, niet hier opnieuw bepaald. Een
     gemeentepagina draagt zelf geen subsidiedatum; de treffers zitten op
     landelijke pagina's. Een route zonder treffer krijgt `true` en niet
     `null`: "er staat niets tijdgebonden op" is een meting. */
  a.actualiteit = !(verlopenPerRoute.get(route) || []).length;

  /* 12 · Licentiepoort: elke bron die de pagina zichtbaar aanhaalt, moet in de
     bewijsregisters een vastgelegde licentie hebben, gevonden op het
     dataSETkenmerk en niet op het domein — zie `licentieHooiberg`.

     Een aangehaalde URL waaruit geen kenmerk te halen valt, geeft `null` en
     niet `false`: dan is de licentie NIET GEMETEN en is dat iets anders dan
     niet in orde. Dat onderscheid staat apart in de uitvoer. */
  /* ALLE bronnen per bronregel, niet alleen de eerste. De eerste versie zocht
     `data-bron>` gevolgd door de eerstvolgende href, en vond dus één bron per
     regel — terwijl een bronregel hier tot drie bronnen naast elkaar noemt. De
     IBIS-bron werd daardoor nooit gemeten, en een geplante overtreding op die
     bron bleef onzichtbaar. Nu wordt eerst de REGEL afgebakend en daarna elke
     href daarin gelezen. */
  const aangehaald = [...html.matchAll(/<p class="ve-small" data-bron>([\s\S]*?)<\/p>/g)]
    .flatMap((m) => [...m[1].matchAll(/href="(https?:\/\/[^"]+)"/g)].map((h) => h[1]));
  if (!aangehaald.length) {
    a.licentiepoort = null;
  } else {
    const zonderKenmerk = [];
    const zonderLicentie = [];
    for (const u of aangehaald) {
      const kenmerken = datasetkenmerken(u);
      if (!kenmerken.length) {
        zonderKenmerk.push(u);
        continue;
      }
      if (!kenmerken.some((k) => hooiberg.includes(k))) zonderLicentie.push(u);
    }
    if (zonderLicentie.length) a.licentiepoort = false;
    else if (zonderKenmerk.length === aangehaald.length) a.licentiepoort = null;
    else a.licentiepoort = true;
  }

  /* 13 · Indexeerbaarheid: drie dingen die het eens moeten zijn. Het register
     zegt INDEX, de pagina laat indexeren toe, en de sitemap noemt haar. Als
     die drie uiteenlopen, is onbekend wat de bedoeling was. */
  /* ELKE meta-robots telt mee, niet alleen de eerste. Een tweede meta met
     `noindex` haalt de pagina net zo goed uit de index, en de eerste versie van
     deze poort las alleen de eerste treffer — een geplante noindex achter de
     bestaande `index, follow` bleef daardoor onzichtbaar. */
  const robots = [...html.matchAll(/<meta name="robots" content="([^"]*)"/g)].map((m) => m[1]);
  a.indexeerbaarheid = record.staat === 'INDEX'
    && !robots.some((r) => /noindex/i.test(r))
    && sitemapRoutes.has(route);

  /* De gradatie. Een fout aspect op een blokkerend aspect wint altijd. */
  const fout = ASPECTEN.filter((asp) => asp.blokkeert && a[asp.sleutel] === false).map((asp) => asp.sleutel);
  const ongemeten = ASPECTEN.filter((asp) => a[asp.sleutel] === null).map((asp) => asp.sleutel);
  const inhoudGoed = ASPECTEN.filter((asp) => asp.laag === 'inhoud').every((asp) => a[asp.sleutel] === true);
  const publicatieGoed = ASPECTEN.filter((asp) => asp.laag === 'publicatie').every((asp) => a[asp.sleutel] === true);

  let gradatie;
  if (fout.length) gradatie = 'GEBLOKKEERD';
  else if (inhoudGoed && publicatieGoed) gradatie = 'PUBLICATIEKLAAR';
  else if (inhoudGoed) gradatie = 'INHOUDELIJK_GEACCEPTEERD';
  else gradatie = 'GEGENEREERD';

  return { route, naam: record.naam, gradatie, aspecten: a, fout, ongemeten, eigen_alineas: eigen.length };
}

/* ------------------------------------------------------------------- de ronde */

/** De gemeentepagina's uit het routeregister, met hun bestandspad. */
export function gemeenteroutes() {
  const reg = lees('data/seo/routes.json');
  /* DE NAAM KOMT UIT HET GEO-REGISTER, niet uit de slug. De eerste versie van
     deze poort leidde hem af door elk woord van de slug een hoofdletter te
     geven, en gaf 56 pagina's rood: `aa-en-hunze` werd "Aa En Hunze" terwijl
     de gemeente "Aa en Hunze" heet. Precies de 56 gemeenten met een
     meerwoordige naam. De generator leest diezelfde `gemeenten.json`, dus is
     dit geen afleiding meer maar dezelfde bron aan beide kanten. */
  const namen = new Map(
    lees('data/geo/gemeenten.json').gemeenten.map((g) => [String(g.gemeentecode), g.naam]),
  );
  return reg.routes
    .filter((r) => r.subsoort === 'gemeente' && r.staat === 'INDEX')
    .map((r) => ({
      ...r,
      naam: namen.get(String(r.gemeentecode)) ?? null,
      bestand: `${r.route}.html`,
      eigen_projecten: r.bewijs?.eigen_projecten ?? 0,
    }));
}

/** De routes die in de sitemap staan. */
export function sitemapRoutes() {
  const uit = new Set();
  for (const naam of ['sitemap-regios.xml', 'sitemap-nationaal.xml']) {
    const pad = resolve(WORTEL, naam);
    if (!existsSync(pad)) continue;
    for (const m of readFileSync(pad, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)) {
      uit.add(m[1].replace(`${HOST}/`, '').replace(/\/$/, ''));
    }
  }
  return uit;
}

/**
 * Verlopen tijdgebonden uitspraken per route, uit `vervaldata.json`.
 *
 * Een uitspraak met een GELDIGE erkenning telt niet als verlopen: de erkenning
 * draagt een reden en een `herstel_voor`-datum, en is vastgelegde data uit een
 * eerdere commit — niet iets wat deze run zelf wegschrijft. Na die datum telt
 * zij wel mee, want anders is een erkenning een parkeerplaats.
 */
export function verlopenPerRoute(vandaag) {
  const uit = new Map();
  const pad = resolve(WORTEL, 'data/seo/vervaldata.json');
  if (!existsSync(pad)) return uit;
  const d = JSON.parse(readFileSync(pad, 'utf8'));
  const lijst = Array.isArray(d.uitspraken) ? d.uitspraken : [];
  for (const u of lijst) {
    const vervalt = u.vervalt_op || u.sluit_op || null;
    if (!vervalt || vervalt >= vandaag) continue;
    const erkend = u.erkend_verlopen;
    if (erkend && erkend.herstel_voor && erkend.herstel_voor > vandaag) continue;
    for (const r of u.routes || (u.route ? [u.route] : [])) {
      if (!uit.has(r)) uit.set(r, []);
      uit.get(r).push(u.letterlijk || vervalt);
    }
  }
  return uit;
}

export function meetAlles({ vandaag, alleen = null } = {}) {
  const routes = gemeenteroutes().filter((r) => !alleen || alleen.includes(r.route));
  const hooiberg = licentieHooiberg();
  const smap = sitemapRoutes();
  const verlopen = verlopenPerRoute(vandaag);

  /* Eerst de alinea's tellen over ALLE gemeentepagina's; de uniciteitsvraag is
     niet binnen één pagina te stellen. Pagina's die niet bestaan slaan we hier
     over en melden we apart — anders zou een ontbrekend bestand de telling
     verlagen en daarmee andere pagina's unieker laten lijken. */
  const alineaTelling = new Map();
  const htmls = new Map();
  const ontbrekend = [];
  for (const r of routes) {
    const pad = resolve(WORTEL, r.bestand);
    if (!existsSync(pad)) {
      ontbrekend.push(r.route);
      continue;
    }
    const html = readFileSync(pad, 'utf8');
    htmls.set(r.route, html);
    for (const p of bewijsalineas(html)) alineaTelling.set(p, (alineaTelling.get(p) || 0) + 1);
  }

  const uitslagen = [];
  for (const r of routes) {
    const html = htmls.get(r.route);
    if (html === undefined) {
      uitslagen.push({
        route: r.route, naam: r.naam, gradatie: 'GEBLOKKEERD',
        aspecten: {}, fout: ['bestand_ontbreekt'], ongemeten: [], eigen_alineas: 0,
      });
      continue;
    }
    uitslagen.push(meetPagina({
      route: r.route, record: r, html, alineaTelling,
      sitemapRoutes: smap, verlopenPerRoute: verlopen, hooiberg,
    }));
  }

  const perGradatie = Object.create(null);
  for (const g of GRADATIES) perGradatie[g] = 0;
  for (const u of uitslagen) perGradatie[u.gradatie] += 1;

  const perAspect = Object.create(null);
  for (const asp of ASPECTEN) {
    perAspect[asp.sleutel] = { goed: 0, fout: 0, niet_gemeten: 0 };
  }
  for (const u of uitslagen) {
    for (const asp of ASPECTEN) {
      const w = u.aspecten[asp.sleutel];
      if (w === true) perAspect[asp.sleutel].goed += 1;
      else if (w === false) perAspect[asp.sleutel].fout += 1;
      else perAspect[asp.sleutel].niet_gemeten += 1;
    }
  }

  return {
    gemeten_op: vandaag,
    aantal: uitslagen.length,
    met_eigen_project: routes.filter((r) => r.eigen_projecten > 0).length,
    zonder_eigen_project: routes.filter((r) => r.eigen_projecten === 0).length,
    ontbrekende_bestanden: ontbrekend,
    per_gradatie: perGradatie,
    per_aspect: perAspect,
    dekking: dekking(),
    uitslagen,
  };
}

/* ============================================================================
   DE EXACTE GEOGRAFISCHE DEKKING — DRIE GETALLEN DIE MOETEN SLUITEN
   ----------------------------------------------------------------------------
   §12 noemt drie aantallen en vraagt letterlijk waarom ze verschillen: *"de 337
   gemeentepagina's"*, *"de eerdere 326 gemeentepagina's"* en *"de 342
   gemeentelijke entiteiten"*. Daarna: *"Leg de exacte geografische dekking
   vast."*

   DE VERZOENING BESTOND AL, MAAR NERGENS IN ÉÉN BEELD. Zij was alleen met een
   losse sonde over twee bestanden te zien, en een getal dat je elke keer
   opnieuw met de hand moet uitrekenen, is niet vastgelegd — het is onthouden.
   Wat de drie getallen zijn:

     342  gemeentelijke entiteiten in `data/geo/gemeenten.json`, opgehaald bij
          PDOK. Dit is de buitenwereld en niet onze keuze.
     337  routes met `subsoort: gemeente` en `staat: INDEX` in
          `data/seo/routes.json` — de pagina's die bestaan en indexeerbaar zijn.
     326  daarvan ZONDER een gerealiseerd eigen project; de andere 11 hebben er
          wel een. Dit is dus geen ander aantal pagina's maar een DOORSNEDE van
          dezelfde 337, en daar kwam de verwarring vandaan.

   De vijf die het verschil 342 − 337 maken, staan niet als gat in dit register
   maar met `staat: PENDING` en een eigen `reden`. Die reden telt deze functie
   niet op maar geeft zij door: §12 vraagt de dekking vast te leggen, niet om
   haar samen te vatten.

   DEZE FUNCTIE REKENT NIETS UIT WAT ZIJ ZELF HEEFT GESCHREVEN. Beide aantallen
   komen uit twee verschillende registers die door andere stappen worden
   gevuld, en `sluit` is een harde gelijkheid tussen die twee — geen
   bewijsveld dat meeverandert.
   ========================================================================== */
/**
 * @param {object} [bronnen] De twee registers, injecteerbaar.
 *
 * WAAROM DIE PARAMETER BESTAAT, en het is geen testhaak. Zonder hem kan de
 * sluitpost hieronder nooit aantoonbaar rood worden: zij slaagt omdat de echte
 * data vandaag klopt, en een controle waarvan niemand kan laten zien dat zij
 * faalt, is geen controle. Met een wegwerpregister is te meten dat een gemeente
 * zonder route wordt gevonden en dat de telling niet stil sluit.
 */
export function dekking(bronnen = {}) {
  const reg = bronnen.gemeenten ?? lees('data/geo/gemeenten.json');
  const alleRoutes = bronnen.routes ?? lees('data/seo/routes.json').routes;
  const routes = alleRoutes.filter((r) => r.subsoort === 'gemeente');
  const perStaat = Object.create(null);
  for (const r of routes) perStaat[r.staat] = (perStaat[r.staat] || 0) + 1;

  const codes = new Set(routes.map((r) => String(r.gemeentecode)));
  const zonderRoute = reg.gemeenten
    .filter((g) => !codes.has(String(g.gemeentecode)))
    .map((g) => ({ gemeentecode: g.gemeentecode, naam: g.naam }));

  const index = routes.filter((r) => r.staat === 'INDEX');
  const vastgehouden = routes
    .filter((r) => r.staat !== 'INDEX')
    .map((r) => ({
      gemeentecode: r.gemeentecode,
      naam: reg.gemeenten.find((g) => String(g.gemeentecode) === String(r.gemeentecode))?.naam
        ?? null,
      staat: r.staat,
      reden: r.reden ?? null,
    }))
    .sort((a, b) => String(a.gemeentecode).localeCompare(String(b.gemeentecode)));

  return {
    entiteiten_in_het_register: reg.gemeenten.length,
    register_bron: reg.bron ?? null,
    register_ophaaldatum: reg.ophaaldatum ?? null,
    routes_met_subsoort_gemeente: routes.length,
    per_staat: perStaat,
    indexeerbaar: index.length,
    vastgehouden,
    zonder_route: zonderRoute,
    zonder_eigen_project: index.filter((r) => (r.bewijs?.eigen_projecten ?? 0) === 0).length,
    met_eigen_project: index.filter((r) => (r.bewijs?.eigen_projecten ?? 0) > 0).length,
    /* DE SLUITPOST. Elke entiteit hoort een route te hebben, en elke route hoort
       óf indexeerbaar óf met een reden vastgehouden te zijn. Klopt dat niet, dan
       is er een gemeente die in geen van beide beelden voorkomt — en dat is een
       gat dat geen enkele andere poort hier zou zien. */
    sluit: zonderRoute.length === 0
      && routes.length === reg.gemeenten.length
      && index.length + vastgehouden.length === routes.length,
    elke_vastgehouden_heeft_een_reden: vastgehouden.every((v) => v.reden && v.reden.length > 20),
  };
}

/* --------------------------------------------------------------------- CLI */

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  /* De peildatum komt uit de omgeving of van de klok, en staat IN de uitvoer.
     Een actualiteitsmeting zonder zichtbare peildatum is over twee maanden
     niet meer na te rekenen. */
  const vandaag = process.env.VIBE_PEILDATUM || new Date().toISOString().slice(0, 10);
  const r = meetAlles({ vandaag });

  if (argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else {
    console.log(`§16 · ${r.aantal} gemeentepagina's gemeten op ${r.gemeten_op}`);
    console.log(`  ${r.zonder_eigen_project} zonder eigen project, ${r.met_eigen_project} met`);
    console.log();
    /* §12 — DE DRIE GETALLEN, UITGESCHREVEN. Zonder dit blok moet een lezer de
       verzoening elke keer met de hand maken over twee registers. */
    const d = r.dekking;
    console.log('§12 · DE EXACTE GEOGRAFISCHE DEKKING');
    console.log(`  ${String(d.entiteiten_in_het_register).padStart(4)}  gemeentelijke entiteiten`
      + `  (${d.register_bron ?? 'bron onbekend'}, opgehaald ${d.register_ophaaldatum ?? '?'})`);
    console.log(`  ${String(d.indexeerbaar).padStart(4)}  indexeerbare pagina's`
      + `  = ${d.zonder_eigen_project} zonder eigen project + ${d.met_eigen_project} met`);
    console.log(`  ${String(d.vastgehouden.length).padStart(4)}  vastgehouden, elk met een reden`
      + `  → ${d.elke_vastgehouden_heeft_een_reden ? 'ja' : 'NEE'}`);
    for (const v of d.vastgehouden) {
      console.log(`          ${v.gemeentecode}  ${String(v.naam ?? '?').padEnd(20)} ${v.staat}`
        + `  ${(v.reden ?? '').slice(0, 86)}`);
    }
    if (d.zonder_route.length) {
      console.log(`  ${String(d.zonder_route.length).padStart(4)}  ZONDER ENIGE ROUTE — dit is een gat:`);
      for (const z of d.zonder_route) console.log(`          ${z.gemeentecode}  ${z.naam}`);
    }
    console.log(`  sluitpost: ${d.entiteiten_in_het_register} entiteiten = `
      + `${d.indexeerbaar} indexeerbaar + ${d.vastgehouden.length} vastgehouden`
      + `  → ${d.sluit ? 'SLUIT' : 'SLUIT NIET'}`);
    console.log();
    console.log('GRADATIE');
    for (const g of GRADATIES) console.log(`  ${String(r.per_gradatie[g]).padStart(4)}  ${g}`);
    console.log();
    console.log('ASPECT                       goed  fout  niet gemeten');
    for (const asp of ASPECTEN) {
      const p = r.per_aspect[asp.sleutel];
      const merk = p.fout > 0 ? '  <-- FOUT' : '';
      console.log(`  ${asp.sleutel.padEnd(24)} ${String(p.goed).padStart(5)} ${String(p.fout).padStart(5)} ${String(p.niet_gemeten).padStart(13)}${merk}`);
    }
    if (r.ontbrekende_bestanden.length) {
      console.log(`\nONTBREKENDE BESTANDEN (${r.ontbrekende_bestanden.length}): ${r.ontbrekende_bestanden.slice(0, 10).join(', ')}`);
    }
    const slecht = r.uitslagen.filter((u) => u.gradatie === 'GEBLOKKEERD');
    if (slecht.length) {
      console.log(`\nGEBLOKKEERD (${slecht.length}):`);
      for (const u of (argv.includes('--volledig') ? slecht : slecht.slice(0, 25))) {
        console.log(`  ${u.route.padEnd(44)} ${u.fout.join(', ')}`);
      }
      if (!argv.includes('--volledig') && slecht.length > 25) {
        console.log(`  ... en nog ${slecht.length - 25}; --volledig laat ze alle zien`);
      }
    }
  }

  /* Deze poort blokkeert op een GEBLOKKEERDE pagina en op een ontbrekend
     bestand. Zij blokkeert NIET op een pagina die inhoudelijk klopt maar niet
     publicatieklaar is: dat is een toestand van de release, geen defect, en
     §16 vraagt juist die twee van elkaar te onderscheiden. */
  if (r.per_gradatie.GEBLOKKEERD > 0 || r.ontbrekende_bestanden.length) process.exitCode = 1;
}
