/* ============================================================================
   VIBE ENERGY — SEO/GEO-POORT
   ----------------------------------------------------------------------------
   Vijftien poorten over de werkelijke HTML, niet over de bedoeling. Elke poort
   rapporteert PASS of FAIL met een getal erbij; één exitcode zonder tabel zegt
   te weinig om op te releasen.

   Draaien: node scripts/seo/audit.mjs
   Exitcode 1 zodra een VERPLICHTE poort faalt.

   Poorten gemarkeerd als [advies] falen de release niet, maar worden wel
   geteld en benoemd.
   ============================================================================ */
import { readFileSync, existsSync, readdirSync, statSync, realpathSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOST, HOST_APEX, url, href, bestand } from './lib/paden.mjs';
/* WELKE MAPPEN GEEN PUBLIEKE PAGINA'S BEVATTEN — uit classificeer.mjs en niet
   nog een keer hier. Zie de toelichting bij alleHtml(). */
import { UITGESLOTEN_MAPPEN } from './classificeer.mjs';
import { BESTEMMING } from './lib/conversiepropositie.mjs';
/* De drie regels van poort 19 staan in één module, zodat de poort en de
   nulmeting (scripts/seo/commercieel.mjs) niet twee implementaties van
   dezelfde regel kunnen krijgen. */
import { toegestaneBeloften, typePerLabel, beoordeelKnoppen } from './lib/commerciele-intentie.mjs';

/* De uitgiftevlag, uit het vlaggenregister. Deze poort las eerder
   `PROPOSITIES[x].automatisch`, een vaste false naast een vlag die true
   staat. Eén antwoord nu. */
function automatischeUitgifte() {
  try {
    const v = JSON.parse(readFileSync(resolve(wortel, 'data', 'seo', 'vlaggen.json'), 'utf8'));
    return v?._automatische_uitgifte?.mag === true;
  } catch { return false; }
}

const hier = dirname(fileURLToPath(import.meta.url));
const wortel = resolve(hier, '..', '..');
const lees = (...p) => JSON.parse(readFileSync(resolve(wortel, ...p), 'utf8'));

const reg = lees('data', 'seo', 'routes.json');
const provincies = lees('data', 'geo', 'provincies.json').provincies;
const gemeenten = lees('data', 'geo', 'gemeenten.json').gemeenten;
const opl = lees('data', 'seo', 'oplossingen.json');
const projBewijs = lees('data', 'bewijs', 'projecten-geo.json');
const projGeo = projBewijs.per_gemeente;
const projecten = lees('scripts', 'projecten.json').projecten;
/* Release 3.1: poort 3 toetst het bewijs achter een vrijgegeven gemeente, dus
   heeft hij de bewijsbestanden en het publicatiebesluit nodig. */
const terrBron = lees('data', 'bewijs', 'bedrijventerreinen.json');
const vestBron = lees('data', 'bewijs', 'vestigingen.json');
const takBron = lees('data', 'bewijs', 'bedrijfstakken.json');
const besluit = lees('data', 'seo', 'publicatiebesluit.json');
/* De conversiebestemmingen staan in één tabel; poort 13 leest die in plaats
   van /contact hard te coderen. Zie scripts/seo/lib/conversiepropositie.mjs. */
const { PROPOSITIES } = await import('./lib/conversiepropositie.mjs');

const register = new Map(reg.routes.map((r) => [r.route, r]));
const indexRoutes = reg.routes.filter((r) => r.staat === 'INDEX');
const pendingRoutes = reg.routes.filter((r) => r.staat === 'PENDING');
const noindexRoutes = reg.routes.filter((r) => r.staat === 'NOINDEX');

/* ------------------------------------------------------------- hulpstukken */

/* ============================================================================
   WAAROM DE POORTEN NU WORDEN GEREGISTREERD EN NIET METEEN GEDRAAID
   ----------------------------------------------------------------------------
   `poort()` RIEP `fn()` HIER DIRECT AAN. Daardoor deed `import` van dit bestand
   het hele werk: twintig poorten over 453 bestanden, en daarna `process.exit()`
   onderaan. Dit bestand was dus niet importeerbaar, en dat had een gemeten
   gevolg dat §24 en §27 juist verbieden.

   WAT DAT GEVOLG WAS. §24 vraagt de batch door de BESTAANDE publicatiepoorten
   te halen. Omdat dat niet kon, heeft `pseo/publicatiegereed.mjs` de drie
   regels van poort 14 OVERGESCHREVEN in een eigen `MOBIELE_REGELS`, met een
   toets die de broncode van dit bestand als TEKST leest en rood wordt zodra de
   kopie uiteenloopt. Die toets was een pleister op een koppeling die niet
   bestond: twee definities van dezelfde eis, met een tekstvergelijking ertussen.

   DE WIJZIGING IS KLEIN EN DE EIS BLIJFT WOORDELIJK GELIJK. `poort()` bewaart
   nu de functie in plaats van haar uitkomst; `draaiPoorten()` draait ze, met
   dezelfde try/catch en dezelfde volgorde. De uitvoer van `node audit.mjs`
   verandert niet — gemeten tegen de uitslag van vóór deze wijziging.

   WAT DIT NIET IS: een herinrichting van de poorten. De twintig poorten blijven
   staan waar ze stonden, met dezelfde namen, dezelfde `verplicht`-vlag en
   dezelfde bodies. Alleen het MOMENT van uitvoeren is verzet, zodat een tweede
   lezer de definities kan hergebruiken in plaats van ze te kopiëren.
   ========================================================================== */
const poorten = [];
function poort(naam, verplicht, fn) {
  poorten.push({ naam, verplicht, fn });
}

/**
 * Draai de geregistreerde poorten en geef hun uitslagen terug.
 *
 * Een poort die een uitzondering gooit, wordt een FAIL met de boodschap erin —
 * dat gedrag stond in `poort()` en staat nu hier, woordelijk hetzelfde. Een
 * poort die omvalt mag de andere negentien niet meesleuren.
 *
 * @param {object} [opties]
 * @param {(p:{naam:string,verplicht:boolean}) => boolean} [opties.filter]
 *   draai alleen de poorten waarvoor dit waar is; standaard alle.
 * @returns {Array<{naam:string,verplicht:boolean,ok:boolean,meting:string}>}
 */
export function draaiPoorten({ filter = null } = {}) {
  const uit = [];
  for (const p of poorten) {
    if (filter && !filter(p)) continue;
    let uitkomst;
    try {
      uitkomst = p.fn();
    } catch (e) {
      uitkomst = { ok: false, meting: 'uitzondering', details: [String(e.message)] };
    }
    uit.push({ naam: p.naam, verplicht: p.verplicht, ...uitkomst });
  }
  return uit;
}

/** De geregistreerde poorten, zonder ze te draaien. */
export function poortnamen() {
  return poorten.map((p) => ({ naam: p.naam, verplicht: p.verplicht }));
}

const een = (re, s) => { const m = s.match(re); return m ? m[1] : null; };
const alle = (re, s) => [...s.matchAll(re)].map((m) => m[1]);

/**
 * De HTML van een route, of null.
 *
 * TWEE VORMEN, en de tweede ontbrak. `bestand(route)` geeft `<route>.html`,
 * en zo liggen alle 448 sitepagina's op schijf. De aanvraagreis ligt anders:
 * `aanvraag/index.html`, want zij heeft eigen CSS en JS in dezelfde map. De
 * site serveert hem op `/aanvraag`.
 *
 * Gemeten toen deze tweede vorm ontbrak: poort 13 gaf `aanvraag.html
 * ontbreekt terwijl een conversiepropositie ernaar wijst` en viel om op de
 * bestemming die juist wél werkt. De bestemmingspagina bestaat, draagt een
 * <form> en noemt het lead-endpoint; alleen het pad was niet voorzien.
 */
function htmlVan(route) {
  const kandidaten = [
    resolve(wortel, bestand(route)),
    resolve(wortel, String(route).replace(/^\/+|\/+$/g, ''), 'index.html'),
  ];
  const p = kandidaten.find((k) => existsSync(k));
  return p ? readFileSync(p, 'utf8') : null;
}

function mainVan(s) {
  return een(/<main\b[^>]*>([\s\S]*)<\/main>/i, s) || '';
}

function tekstVan(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ============================================================================
   DE JSON-LD: ÉÉN LEZER VOOR DE INHOUD VAN DE @graph
   ----------------------------------------------------------------------------
   GEEN ENKELE POORT LAS DE INHOUD VAN DE JSON-LD, en dat was drie lagen diep.

     1 · `mainVan()` hierboven pakt alleen `<main>`. Gemeten op 3 december 2026
         over de 431 gepubliceerde pagina's: 431 van de 431 `ld+json`-blokken
         staan in `<head>` en NUL binnen `<main>`. Elke poort die via
         `mainVan()` leest, leest dus per definitie nooit een letter van de
         graaf.
     2 · `tekstVan()` hierboven strip elke `<script>`. Belandt een blok ooit
         tóch binnen `<main>`, dan blijft het alsnog onzichtbaar.
     3 · Poort 10 legde zijn claimregister op `tekstVan(mainVan(s))`, en poort 6
         toetste van een FAQ alleen `q.name`. Het woord `acceptedAnswer` kwam
         in dit hele bestand NUL keer voor, terwijl er 265 antwoordteksten op
         schijf staan, alle van de vorm `{ @type, text }`.

   Samen 435.610 tekens beweringen die geen poort ooit heeft gelezen. De
   LETTERLIJKE poortlus van poort 10, gedraaid over een pagina met een schone
   `<main>` en een graaf met drie items van zijn eigen verbodenlijst, gaf
   `{ ok: true, meting: '0 bevindingen', details: [] }`. Dat is geen afleiding
   maar de uitslag van de poortcode zelf; scripts/seo/test/jsonld-inhoud.test.mjs
   draait precies die proef.

   WAAROM HET GAT 431 PAGINA'S LANG HEEFT OVERLEEFD: het vijandige harnas
   scripts/seo/qa-vijandig.mjs heeft voor poort 10 één mutatie-anker en dat
   prikt in `<main>`. Er is geen anker dat in een `ld+json`-blok prikt.

   DIT IS ÉÉN LEZER EN GEEN TWEEDE PARSER PER POORT. Poort 6, 10 en 17
   gebruiken deze drie functies; een tweede implementatie naast een bestaande
   wordt de zwakste, want zij erft geen verbetering.
   ========================================================================== */
const LD_BLOK = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi;

/* Elke knoop uit elk `ld+json`-blok op de pagina. Een blok is óf een `@graph`,
   óf een array, óf één losse knoop; alle drie zijn geldige JSON-LD, en een
   lezer die op de onverwachte vorm stilvalt meldt 'niets te zien'.
   Onparseerbare blokken komen APART terug: poort 6 maakt daar zijn eigen
   bevinding van, en ze stil weggooien zou een kapot blok tot een schone
   pagina maken. */
function jsonldKnopen(html) {
  const knopen = [];
  const onparseerbaar = [];
  for (const blok of alle(LD_BLOK, html)) {
    let j;
    try { j = JSON.parse(blok); } catch (e) { onparseerbaar.push(e.message); continue; }
    const uit = Array.isArray(j) ? j : (j && Array.isArray(j['@graph'])) ? j['@graph'] : [j];
    for (const n of uit) if (n && typeof n === 'object') knopen.push(n);
  }
  return { knopen, onparseerbaar };
}

/* Sleutels die GEEN bewering dragen: techniek (`@context`, `@type`) en
   identiteit (`@id`, `url`, en de verwijzingen naar bestanden). Zouden die
   meelopen, dan wordt elke URL met een cijfer erin een valse claim — en de
   host in `url`/`@id` wordt al door poort 6 getoetst. */
const LD_GEEN_BEWERING = new Set([
  '@context', '@type', '@id', 'url', 'sameAs', 'logo', 'image', 'contentUrl',
  'target', 'urlTemplate',
]);

/* Elke waarde uit de graaf die een bewering KAN zijn, diep, met het pad erbij
   zodat een melding kan zeggen waar in de graaf de claim staat.

   Een getal gaat mee als tekst. Gemeten over de 431 pagina's staan er 2.274
   niet-string-waarden in de grafen (kruimelpadposities en coördinaten); een
   bewering die als getal is opgeslagen zou zonder die omzetting buiten elke
   regel vallen. */
function grafTekstwaarden(knoop, pad = '', uit = []) {
  if (typeof knoop === 'string') {
    if (knoop.trim()) uit.push({ pad, waarde: knoop });
    return uit;
  }
  if (typeof knoop === 'number') {
    uit.push({ pad, waarde: String(knoop) });
    return uit;
  }
  if (Array.isArray(knoop)) {
    knoop.forEach((x, i) => grafTekstwaarden(x, `${pad}[${i}]`, uit));
    return uit;
  }
  if (knoop && typeof knoop === 'object') {
    for (const [k, v] of Object.entries(knoop)) {
      if (LD_GEEN_BEWERING.has(k)) continue;
      grafTekstwaarden(v, pad ? `${pad}.${k}` : k, uit);
    }
  }
  return uit;
}

/* De beweringen van een pagina als één tekst. Het scheidingsteken is met opzet
   ' · ' en geen spatie: twee losse waarden mogen niet tot één claim aan elkaar
   groeien die geen van beide maakt. De HTML en de entiteiten gaan eruit, want
   een `acceptedAnswer.text` mag opmaak bevatten. */
function grafTekst(knopen) {
  return grafTekstwaarden(knopen)
    .map((w) => w.waarde)
    .join(' · ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ============================================================================
   HET CLAIMREGISTER — ÉÉN LIJST, OP ELKE TEKST VAN EEN PAGINA
   ----------------------------------------------------------------------------
   Letterlijk uit docs/vibe-claims-register-v2.md, rubriek "Verwijderd". Deze
   lijst stond BINNEN poort 10 en werd daar alleen op de zichtbare tekst
   gelegd. Hij staat nu op modulehoogte omdat dezelfde lijst ook op de inhoud
   van de `@graph` gaat — één lijst, en niet een tweede, zwakkere ernaast.
   ========================================================================== */
const VERBODEN = [
  [/\b47\s+(opgeleverde\s+)?projecten\b/i, '47 projecten'],
  [/\b12\s*MWp\b/i, '12 MWp'],
  [/\b24\s*MWp\b/i, '24 MWp'],
  [/\b98\s*%\s*(gemiddelde\s*)?uptime\b/i, '98% uptime'],
  [/\buptime\b/i, 'uptime (verboden categorie)'],
  [/\b645\s*kWh\b/i, '645 kWh'],
  [/\+\s*70\s*%\s*netvermogen/i, '+70% netvermogen'],
  [/\b240\s*kW\s*PV\b/i, '240 kW PV'],
  [/−\s*40\s*%|-\s*40\s*%\s*piek/i, '-40% piekreductie'],
  [/\b7\s+waardestromen\b/i, '7 waardestromen'],
  [/\b70\s*[–-]\s*85\s*%/, '70-85% eigen verbruik'],
  [/\bN\s*=\s*\d+\s*(locaties|sites)/i, 'niet-bestaande steekproef (N=)'],
  [/\b14\s+weken\b/i, '14 weken doorlooptijd'],
  [/\b3\s*[–-]\s*4×\s*zoveel/i, '3-4x zoveel laadpunten'],
  [/€\s*1\s*[–-]\s*5\s*mln/i, 'EUR 1-5 mln per locatie'],
  [/\b25\s+jaar\s+vermogensgarantie/i, '25 jaar vermogensgarantie'],
  [/\bTier-?1\b/i, 'Tier-1'],
  [/\bISO\s*\d{4,}/i, 'ISO-certificering'],
  [/\bNEN\s*[-\s]?\d{4}/i, 'NEN-norm'],
  [/\bIEC\s*\d{4,}/i, 'IEC-norm'],
];

/* De namen van de verboden items die in deze tekst staan. */
function verbodenClaims(tekst) {
  return VERBODEN.filter(([re]) => re.test(tekst)).map(([, naam]) => naam);
}

/* ============================================================================
   EEN CIJFER HEEFT EEN ZICHTBARE BRON — ÉÉN DEFINITIE
   ----------------------------------------------------------------------------
   Er stonden TWEE cijferdefinities in poort 10: een smalle voor de
   regiopagina's en een bredere voor nieuws. Gemeten op 3 december 2026 geeft
   de brede definitie over de 350 regio- en nieuwsroutes exact dezelfde uitslag
   als de smalle, namelijk 0 bevindingen. Twee definities voor één regel is dan
   alleen nog een plek waar de zwakste wint.

   Het is daarom één definitie geworden, en wel de UNIE van beide: de brede
   nieuwsdefinitie miste 'hectare', 'vestigingen' en 'bedrijventerrein', die
   alleen in de smalle stonden. Die drie zouden stil zijn verdwenen als de twee
   tot de nieuwsdefinitie waren samengevouwen.

   De groep van de regiodefinitie sluit met opzet NIET op `\b`:
   'bedrijventerreinen' hoort er ook onder te vallen, en dat deed de oude
   regiodefinitie ook. De groep van de nieuwsdefinitie sluit wél op `\b`, want
   daar moet '12 MWpiek' juist GEEN megawattclaim zijn.

   EEN GEMETEN GRENS, en die staat hier omdat hij anders voor dekking doorgaat:
   door die `\b` treft de %-tak vrijwel niets — tussen '%' en een spatie of het
   regeleinde is geen woordgrens. 'een besparing van 42%' valt dus BUITEN deze
   definitie. Dat stond al zo in CIJFER_NIEUWS en is hier byte-voor-byte
   overgenomen. Repareren is niet aan deze reparatie: gemeten op 3 december
   2026 levert de reparatie precies één treffer op de 431 pagina's op, '21%' op
   /algemene-voorwaarden — een wettelijk btw-tarief en geen bewering die om een
   bronregel vraagt. Die ene in de ratel vastpinnen zou het afbouwpad met een
   vals geval blokkeren. De grens staat vastgepind in
   scripts/seo/test/jsonld-inhoud.test.mjs. */
const CIJFER = new RegExp(
  [
    String.raw`\b\d{1,3}(?:\.\d{3})+\b`,
    String.raw`\b\d+(?:,\d+)?\s*(?:%|procent|euro|mln|mld|kW|kWh|MW|MWh|GW|GWh|MVA)\b`,
    String.raw`€\s*\d`,
    String.raw`\b\d+\s*(?:hectare|ha|vestigingen|bedrijventerrein)`,
  ].join('|'),
  'i'
);

/* De eerste `<section>` met een cijferbewering zonder zichtbare bronregel, of
   null. `data-bron` staat op de ALINEA binnen de sectie en niet op de sectie
   zelf — zo zet de generator hem — dus de toets gaat over de inhoud van de
   sectie. Een ISO-datum is een peildatum en geen bewering; die ging er al uit
   en moet eruit blijven. */
function sectieZonderBronregel(html) {
  for (const sec of alle(/<section\b[^>]*>([\s\S]*?)<\/section>/gi, html)) {
    const t = losseElementen(sec).replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ');
    if (CIJFER.test(t) && !/data-bron/.test(sec)) return sec;
  }
  return null;
}

/* TEKST UIT TWEE ELEMENTEN IS GEEN FRASE, en dat heeft deze poort op zijn
   eigen bevindingen laten zien. `tekstVan()` vervangt een tag door een SPATIE,
   dus een lijst links wordt één doorlopende regel:

     <a>Uitbreiding Noordzak Fase 3</a> <a>Bedrijventerrein Heinkenszandseweg</a>
         wordt   "Uitbreiding Noordzak Fase 3 Bedrijventerrein Heinkenszandseweg"

   en daarin matcht `\d+\s*bedrijventerrein` op "3 Bedrijventerrein". Dat is
   geen cijferbewering maar twee losse paginanamen die naast elkaar staan.

   GEMETEN OP 7 DECEMBER 2026: zeven bevindingen van deze soort, waarvan DRIE
   op bestaande gemeentepagina's (regios/fryslan/weststellingwerf,
   regios/overijssel/zwartewaterland, regios/zeeland/borsele) en vier op nieuwe
   terreinpagina's. Het gebrek is dus niet door de nieuwe pagina's veroorzaakt;
   zij hebben het blootgelegd, doordat zij meer terreinnamen met een cijfer in
   een linklijst zetten.

   Deze lezer zet daarom een puntscheiding op elke elementgrens in plaats van
   een spatie. Hij maakt de poort NAUWKEURIGER en niet soepeler: binnen één
   element verandert niets, en de ratel blijft op dezelfde 54 nationale
   pagina's staan — nagemeten vóór en na deze wijziging.

   `tekstVan()` zelf is NIET aangepast. Die functie wordt door meer poorten
   gelezen, en een scheidingsteken erin zou metingen verschuiven die hier niet
   aan de orde zijn. */
function losseElementen(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' . ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' . ')
    .replace(/<[^>]+>/g, ' . ')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ============================================================================
   ALLE CLAIMBEVINDINGEN VAN ÉÉN PAGINA
   ----------------------------------------------------------------------------
   Poort 10 is hieronder een lus over de INDEX-routes die deze functie
   aanroept. Dat is geen opsmuk: zo is de regel te draaien over één
   proefpagina in plaats van over 431 bestanden, en pas daardoor is er een
   toets die kan aantonen dat de poort rood wordt op een graaf die beweert.

   DE @graph KENT GEEN ERFENISUITZONDERING, en dat is een gemeten keuze.
   De zichtbare tekst heeft die uitzondering wél, want daar staat één bekende
   erfenis. In de grafen staat op 3 december 2026 NUL verboden item op NUL van
   de 431 pagina's, en 'Scope 12' evenmin. Een uitzondering die niets ontziet
   is alleen een gat voor morgen.
   ========================================================================== */
function claimbevindingen(route, html, { bestaand = false, projectpagina = false } = {}) {
  const fouten = [];
  const zichtbaar = tekstVan(mainVan(html));

  /* Een bestaande pagina die dit al droeg vóór deze release is een bevinding,
     maar geen regressie van dit werk. Beide worden gemeld, met onderscheid. */
  for (const naam of verbodenClaims(zichtbaar)) {
    fouten.push(
      `${route}: verboden claim "${naam}"${bestaand ? ' [stond er al vóór deze release]' : ' [NIEUW — blokkeert]'}`
    );
  }
  /* Scope 12 mag alleen op de bestaande projectpagina's staan, waar het uit de
     brondata komt; niet op een nieuw gegenereerde pagina als eigen claim. */
  if (!bestaand && !projectpagina && /\bScope\s*12\b/i.test(zichtbaar)) {
    fouten.push(`${route}: noemt Scope 12 als eigen claim op een nieuwe pagina [NIEUW — blokkeert]`);
  }

  const { knopen } = jsonldKnopen(html);
  if (!knopen.length) return fouten;
  const graaf = grafTekst(knopen);
  for (const naam of verbodenClaims(graaf)) {
    fouten.push(
      `${route}: verboden claim "${naam}" in de JSON-LD, buiten de zichtbare tekst [NIEUW — blokkeert]`
    );
  }
  if (!projectpagina && /\bScope\s*12\b/i.test(graaf)) {
    fouten.push(`${route}: noemt Scope 12 als eigen claim in de JSON-LD [NIEUW — blokkeert]`);
  }
  return fouten;
}

/* ============================================================================
   DE FAQ VAN ÉÉN PAGINA
   ----------------------------------------------------------------------------
   Poort 6 toetste van een FAQ alleen `q.name`. Een `acceptedAnswer.text` die
   nergens op de pagina staat, is een belofte aan de zoekmachine zonder pagina
   eronder — precies het soort claim waar het claimregister over gaat.

   ELK AFWEZIG GEVAL IS APART. `faq.mainEntity || []` maakte van een
   ontbrekende vragenlijst een lege lus en dus een PASS, en een ontbrekend
   antwoord werd nergens aangeraakt. Ontbrekend, null, leeg en 'geen knoop'
   zijn hier vier verschillende dingen en alle vier een bevinding. Gemeten op
   3 december 2026 komt geen van de vier op de 431 pagina's voor — 46 FAQPages,
   265 vragen, alle met een `acceptedAnswer` van de vorm `{ @type, text }` die
   ook zichtbaar op de pagina staat — dus deze regels beginnen op een nul.
   ========================================================================== */
function faqbevindingen(route, html) {
  const fouten = [];
  const { knopen } = jsonldKnopen(html);
  const faqs = knopen.filter((n) => n['@type'] === 'FAQPage');
  if (!faqs.length) return fouten;

  const zichtbaar = tekstVan(mainVan(html));
  /* Dezelfde maatstaf als de pagina: de zichtbare tekst is al tot enkele
     spaties genormaliseerd, dus de vraag en het antwoord ook. Anders faalt een
     vergelijking op een regeleinde in de JSON en niet op de inhoud. */
  const kern = (s) => String(s)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const faq of faqs) {
    const me = faq.mainEntity;
    if (me === undefined || me === null) {
      fouten.push(`${route}: JSON-LD bevat een FAQPage zonder mainEntity — een FAQ zonder vragen belooft iets wat er niet is`);
      continue;
    }
    const vragen = Array.isArray(me) ? me : [me];
    if (!vragen.length) {
      fouten.push(`${route}: JSON-LD bevat een FAQPage met een leeg mainEntity`);
      continue;
    }
    for (const q of vragen) {
      const naam = q && typeof q.name === 'string' ? kern(q.name) : '';
      const label = naam ? `"${naam.slice(0, 40)}"` : '(een vraag zonder name)';
      if (!naam) {
        fouten.push(`${route}: FAQ-vraag zonder bruikbare name in de JSON-LD`);
      } else if (!zichtbaar.includes(naam.slice(0, 30))) {
        fouten.push(`${route}: FAQ-vraag staat niet zichtbaar op de pagina: "${naam.slice(0, 40)}"`);
      }

      const antwoordknoop = q ? q.acceptedAnswer : undefined;
      if (antwoordknoop === undefined || antwoordknoop === null) {
        fouten.push(`${route}: FAQ-vraag ${label} zonder acceptedAnswer in de JSON-LD`);
        continue;
      }
      if (typeof antwoordknoop !== 'object' || Array.isArray(antwoordknoop)) {
        fouten.push(`${route}: FAQ-vraag ${label} heeft een acceptedAnswer die geen Answer-knoop is`);
        continue;
      }
      if (!('text' in antwoordknoop)) {
        fouten.push(`${route}: FAQ-antwoord bij ${label} zonder text`);
        continue;
      }
      const antwoord = antwoordknoop.text === null ? '' : kern(antwoordknoop.text);
      if (!antwoord) {
        fouten.push(`${route}: FAQ-antwoord bij ${label} is leeg`);
        continue;
      }
      if (!zichtbaar.includes(antwoord.slice(0, 40))) {
        fouten.push(
          `${route}: het FAQ-antwoord bij ${label} staat niet zichtbaar op de pagina: "${antwoord.slice(0, 60)}"`
        );
      }
    }
  }
  return fouten;
}

/* ============================================================================
   ALLE HTML-BESTANDEN DIE EEN PUBLIEKE PAGINA ZIJN
   ----------------------------------------------------------------------------
   DE UITSLUITINGSLIJST STOND HIER MET DE HAND, en zij liep achter. Gemeten op
   30 november 2026 gaf `node scripts/seo/audit.mjs` exit 1 op drie VERPLICHTE
   poorten — routeregister, canonicals en interne links — en wel op deze
   bestanden:

     aanvraag/index.html  en  beheer/index.html     applicatiepagina's
     scripts/authority/test/fixtures/*.html (4x)    testmateriaal
     uitvoer/authority/bulletin-…html              een gegenereerd artefact
     uitvoer/rapporten/rapport.html                idem

   Geen van de acht is een pagina die wordt uitgeleverd. Een verplichte poort
   die om die reden rood staat, beschermt niets meer: een ECHTE nieuwe fout is
   dan niet van de bestaande acht te onderscheiden. Nagemeten op de nulmeting
   1fcc9b1: daar stond hij om precies dezelfde drie poorten al rood, dus dit
   is geen regressie van ronde 3 maar een gat dat is meegegroeid met de repo.

   `classificeer.mjs` kende die mappen allang en noemt in zijn eigen
   toelichting dezelfde les: "Een .html onder `scripts/` is per definitie geen
   publieke pagina". Die lijst is nu de enige; `review` en `new-pages` stonden
   hier nog en bestaan niet meer in deze repository.
   ========================================================================== */
const NIET_PUBLIEK = new Set(UITGESLOTEN_MAPPEN);

function alleHtml() {
  const uit = [];
  const loop = (map, prefix) => {
    for (const d of readdirSync(map, { withFileTypes: true })) {
      if (NIET_PUBLIEK.has(d.name)) continue;
      const p = join(map, d.name);
      if (d.isDirectory()) loop(p, `${prefix}${d.name}/`);
      else if (d.name.endsWith('.html')) uit.push(`${prefix}${d.name}`);
    }
  };
  loop(wortel, '');
  return uit.sort();
}
const htmlBestanden = alleHtml();
const bestandSet = new Set(htmlBestanden);

/* Routes waarvoor een bestand bestaat (als route, dus zonder .html). */
const routeVanBestand = (f) => (f === 'index.html' ? '' : f.replace(/\.html$/, ''));
const bestaandeRoutes = new Set(htmlBestanden.map(routeVanBestand));

/* ======================================================= 1 · REGISTER */
poort('1  Routeregister en pariteit met de schijf', true, () => {
  const fouten = [];
  const dubbel = new Map();
  for (const r of reg.routes) {
    dubbel.set(r.route, (dubbel.get(r.route) || 0) + 1);
    if (!['INDEX', 'PENDING', 'NOINDEX'].includes(r.staat)) fouten.push(`${r.route}: onbekende staat ${r.staat}`);
    if (!r.reden) fouten.push(`${r.route}: geen reden vastgelegd`);
  }
  for (const [route, n] of dubbel) if (n > 1) fouten.push(`${route}: ${n}x in het register`);
  for (const r of indexRoutes) if (!bestaandeRoutes.has(r.route)) fouten.push(`INDEX zonder bestand: ${r.route}`);
  for (const r of pendingRoutes) if (bestaandeRoutes.has(r.route)) fouten.push(`PENDING MET bestand: ${r.route}`);
  for (const r of noindexRoutes) if (!bestaandeRoutes.has(r.route)) fouten.push(`NOINDEX zonder bestand: ${r.route}`);
  const ongeregistreerd = [...bestaandeRoutes].filter((x) => !register.has(x));
  for (const o of ongeregistreerd) fouten.push(`bestand zonder registerregel: ${o}.html`);
  return {
    ok: fouten.length === 0,
    meting: `${reg.routes.length} kandidaten · ${indexRoutes.length} INDEX · ${pendingRoutes.length} PENDING · ${noindexRoutes.length} NOINDEX · ${htmlBestanden.length} bestanden`,
    details: fouten,
  };
});

/* ======================================================= 2 · GEO-INTEGRITEIT */
poort('2  Geografische broonintegriteit', true, () => {
  const fouten = [];
  const provCodes = new Set(provincies.map((p) => p.provinciecode));
  if (gemeenten.length !== 342) fouten.push(`aantal gemeenten is ${gemeenten.length}, verwacht 342 (CBS-indeling 2026)`);
  if (provincies.length !== 12) fouten.push(`aantal provincies is ${provincies.length}, verwacht 12`);
  const som = provincies.reduce((a, p) => a + p.aantal_gemeenten, 0);
  if (som !== gemeenten.length) fouten.push(`som per provincie is ${som}, gemeentelijst is ${gemeenten.length}`);
  const padGezien = new Map();
  for (const g of gemeenten) {
    if (!provCodes.has(g.provinciecode)) fouten.push(`${g.gemeentecode} ${g.naam}: onbekende provinciecode ${g.provinciecode}`);
    if (!/^\d{4}$/.test(g.gemeentecode)) fouten.push(`${g.naam}: gemeentecode '${g.gemeentecode}' is geen viercijferige CBS-code`);
    if (!g.slug) fouten.push(`${g.gemeentecode}: geen slug`);
    const pad = `${g.provincie_slug}/${g.slug}`;
    if (padGezien.has(pad)) fouten.push(`slugbotsing ${pad}: ${padGezien.get(pad)} en ${g.gemeentecode}`);
    padGezien.set(pad, g.gemeentecode);
  }
  const famSlugs = new Set(opl.families.map((f) => f.slug));
  for (const g of gemeenten) if (famSlugs.has(g.slug)) fouten.push(`gemeenteslug '${g.slug}' is ook een familieslug — /regios/<prov>/${g.slug} is dubbelzinnig`);
  return { ok: fouten.length === 0, meting: `${provincies.length} provincies · ${gemeenten.length} gemeenten · ${opl.families.length} families`, details: fouten };
});

/* ======================================================= 3 · LOKAAL BEWIJS */
/* RELEASE 3.1 — DEZE POORT IS AANGESCHERPT, NIET VERSOEPELD.

   Hij eiste tot nu toe één ding van een gemeentehub: een gerealiseerd
   project. Dat was de Release 1-grond en hij gaf 11 pagina's.

   Release 3.1 publiceert op een andere grond: twee ONAFHANKELIJKE bronnen.
   Zou deze poort ongewijzigd blijven, dan faalt hij op alle 327 nieuwe
   routes en is er geen poort meer die het nieuwe bewijs controleert. Dat is
   het slechtste van twee werelden: een rode poort die niets toetst.

   Wat hij nu eist van een gemeentehub op INDEX — alle vier, niet één:

   1 · Een gerealiseerd project OF een expliciete regel in
       publicatiebesluit.json. Bewijs alleen promoveert nooit; een mens moet
       de verantwoordelijkheid hebben genomen.
   2 · Bij vrijgave zonder project: een IBIS-bedrijventerrein MET naam en
       MET een oppervlak. Een terrein zonder naam of zonder hectares is geen
       verifieerbaar feit.
   3 · Bij vrijgave zonder project: een CBS-vestigingscijfer en een
       bedrijfstakprofiel met minstens één publiceerbaar locatiequotient.
   4 · Het bewijs moet OP DE PAGINA STAAN. De poort zoekt de naam van het
       grootste terrein en het vestigingsaantal letterlijk in de HTML. Een
       registerregel die wel bewijs noemt maar een pagina die het niet toont,
       is precies het gat waar dit systeem voor is gebouwd.

   Daarmee is de poort strenger dan hij was: hij controleert nu ook of het
   bewijs de bezoeker bereikt, en dat deed hij voor de 11 bestaande pagina's
   evenmin. */
poort('3  Lokaal bewijs achter elke regionale INDEX-route', true, () => {
  const fouten = [];
  for (const r of indexRoutes) {
    if (r.subsoort === 'gemeente') {
      const p = projGeo[r.gemeentecode] || [];
      const vrij = besluit.vrijgegeven?.[r.route] || null;
      if (!p.length && !vrij) {
        fouten.push(`${r.route}: gemeentehub op INDEX zonder gerealiseerd project en zonder regel in publicatiebesluit.json`);
      } else if (!p.length) {
        /* Vrijgegeven op bewijs: controleer dat bewijs, en controleer dat het
           op de pagina staat. */
        const terreinen = terrBron.per_gemeente[r.gemeentecode] || [];
        const bruikbaar = terreinen.filter((t) => t.naam && (t.ha_netto ?? t.ha_bruto));
        const vest = vestBron.per_gemeente[r.gemeentecode];
        const profiel = takBron.per_gemeente[r.gemeentecode];
        const lqs = profiel ? profiel.takken.filter((t) => t.lq_publiceerbaar).length : 0;

        if (!bruikbaar.length) fouten.push(`${r.route}: vrijgegeven zonder bedrijventerrein met naam en oppervlak`);
        if (typeof vest !== 'number') fouten.push(`${r.route}: vrijgegeven zonder CBS-vestigingscijfer`);
        if (!lqs) fouten.push(`${r.route}: vrijgegeven zonder publiceerbaar bedrijfstakprofiel`);

        const html = htmlVan(r.route);
        if (!html) {
          fouten.push(`${r.route}: vrijgegeven maar er staat geen bestand op schijf`);
        } else {
          const body = tekstVan(mainVan(html));
          if (bruikbaar.length && !body.includes(bruikbaar[0].naam)) {
            fouten.push(`${r.route}: het grootste bedrijventerrein "${bruikbaar[0].naam}" staat niet op de pagina`);
          }
          if (typeof vest === 'number' && !body.includes(new Intl.NumberFormat('nl-NL').format(vest))) {
            fouten.push(`${r.route}: het vestigingsaantal ${vest} staat niet op de pagina`);
          }
        }
      }
    }
    /* Een provinciehub mag bestaan op eigen werk of als ouder van
       gepubliceerde gemeenten. Niet op niets. */
    if (r.subsoort === 'provincie') {
      const inProv = gemeenten.filter((g) => g.provinciecode === r.provinciecode);
      const eigenWerk = inProv.some((g) => (projGeo[g.gemeentecode] || []).length);
      const kinderen = inProv.filter((g) => {
        const kr = register.get(`regios/${g.provincie_slug}/${g.slug}`);
        return kr && kr.staat === 'INDEX';
      }).length;
      if (!eigenWerk && !kinderen) {
        fouten.push(`${r.route}: provinciehub op INDEX zonder eigen project en zonder gepubliceerde gemeente`);
      }
    }
    if (r.subsoort === 'gemeente-familie') {
      const p = projGeo[r.gemeentecode] || [];
      const fams = new Set(p.flatMap((x) => x.families_zakelijk || []));
      if (!fams.has(r.familie)) fouten.push(`${r.route}: geen zakelijk project in deze gemeente dat '${r.familie}' aantoont`);
    }
    if (r.subsoort === 'provincie-familie') {
      const inProv = gemeenten.filter((g) => g.provinciecode === r.provinciecode);
      const fams = new Set(inProv.flatMap((g) => (projGeo[g.gemeentecode] || []).flatMap((x) => x.families_zakelijk || [])));
      if (!fams.has(r.familie)) fouten.push(`${r.route}: geen zakelijk project in deze provincie dat '${r.familie}' aantoont`);
    }
  }
  const regio = indexRoutes.filter((r) => r.soort === 'regio').length;
  return { ok: fouten.length === 0, meting: `${regio} regionale INDEX-routes getoetst`, details: fouten };
});

/* ======================================================= 4 · METADATA */
poort('4  Metadata per gepubliceerde pagina', true, () => {
  const fouten = [];
  const waarschuwing = [];
  for (const r of indexRoutes) {
    const s = htmlVan(r.route);
    if (!s) { fouten.push(`${r.route}: geen bestand`); continue; }
    const titel = een(/<title>([\s\S]*?)<\/title>/i, s);
    const desc = een(/<meta name="description" content="([\s\S]*?)">/i, s);
    const canon = een(/<link rel="canonical" href="([^"]*)"/i, s);
    const robots = een(/<meta name="robots" content="([^"]*)"/i, s);
    const ogUrl = een(/<meta property="og:url" content="([^"]*)"/i, s);
    const h1 = alle(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, s);
    if (!titel) fouten.push(`${r.route}: geen <title>`);
    if (!desc) fouten.push(`${r.route}: geen description`);
    if (!canon) fouten.push(`${r.route}: geen canonical`);
    if (canon && canon !== url(r.route)) fouten.push(`${r.route}: canonical is niet zelfverwijzend (${canon})`);
    if (!/^index/.test(robots || '')) fouten.push(`${r.route}: robots is '${robots}', verwacht index`);
    if (!ogUrl) fouten.push(`${r.route}: geen og:url`);
    if (ogUrl && ogUrl !== url(r.route)) fouten.push(`${r.route}: og:url wijkt af van canonical`);
    if (h1.length !== 1) fouten.push(`${r.route}: ${h1.length} h1-elementen`);
    if (!/<html lang="nl">/.test(s)) fouten.push(`${r.route}: html lang is niet nl`);
    if (!/<meta name="viewport"/.test(s)) fouten.push(`${r.route}: geen viewport-meta`);
    if (titel && (titel.length < 25 || titel.length > 70)) waarschuwing.push(`${r.route}: titellengte ${titel.length}`);
    if (desc && (desc.length < 70 || desc.length > 165)) waarschuwing.push(`${r.route}: descriptionlengte ${desc.length}`);
  }
  /* De metingregel noemde wél de niet-blokkerende lengteafwijkingen en NIET
     de blokkerende fouten. Dat is de verkeerde asymmetrie: bij een FAIL las
     de tabelrij als "430 pagina's · 36 lengteafwijkingen" en moest je de
     detailsectie eronder erbij pakken om te zien of er één of 430 pagina's
     stuk waren. Beide getallen horen in de rij. */
  return {
    ok: fouten.length === 0,
    meting: `${indexRoutes.length} pagina's · ${fouten.length} blokkerende fout(en) · ${waarschuwing.length} lengteafwijkingen`,
    details: fouten,
    advies: waarschuwing,
  };
});

/* ======================================================= 5 · CANONICAL */
poort('5  Canonical-conflicten en hostconsistentie', true, () => {
  const fouten = [];
  const perCanon = new Map();
  for (const f of htmlBestanden) {
    const route = routeVanBestand(f);
    const s = readFileSync(resolve(wortel, f), 'utf8');
    const canon = een(/<link rel="canonical" href="([^"]*)"/i, s);
    if (!canon) {
      if (route !== '404') fouten.push(`${f}: geen canonical`);
      continue;
    }
    if (canon.startsWith(`${HOST_APEX}/`)) fouten.push(`${f}: canonical op de apex, die 301 geeft`);
    if (!canon.startsWith(HOST)) fouten.push(`${f}: canonical op een vreemde host (${canon})`);
    const doelRoute = canon.replace(`${HOST}/`, '').replace(/\/$/, '');
    const reg2 = register.get(doelRoute === '' ? '' : doelRoute);
    if (!reg2) fouten.push(`${f}: canonical wijst naar een onbekende route (${doelRoute})`);
    else if (reg2.staat === 'PENDING') fouten.push(`${f}: canonical wijst naar een PENDING-route (${doelRoute})`);
    const r = register.get(route);
    if (r && r.staat === 'INDEX') {
      if (perCanon.has(canon)) fouten.push(`canonical dubbel geclaimd door twee INDEX-pagina's: ${perCanon.get(canon)} en ${f}`);
      perCanon.set(canon, f);
    }
  }
  /* ---------- de doorverwijsstubs: keten, lus en homepage-afvoerputje ----------

     De 16 legacy-URL's zijn geen 301 maar HTTP 200 met noindex + canonical +
     meta-refresh. Dat is een bewust besluit (de host is een railpack
     staticfile-provider zonder eigen Caddyfile, dus een echte 301 bestaat
     hier niet), maar de BESTEMMING was tot SEO 3.2 alleen op LEGALITEIT
     getoetst: de lus hierboven keurt een canonical naar een onbekende of
     PENDING route af. Drie defecten glipten daar langs, elk via de
     brontabel in herstel-bestaand.mjs en dus via de normale ketenrun:

       · KETEN   stub A verwijst naar stub B. Beide canonicals zijn legaal
                 (B bestaat en is NOINDEX, geen PENDING), dus groen — maar
                 Google volgt dan twee hops naar een noindex-pagina.
       · LUS     een stub die naar zichzelf verwijst. Ook legaal, ook groen.
       · AFVOER  een stub die naar `/` verwijst. De wortelroute is een
                 geldige INDEX-route, dus elke bestaande toets vindt dit
                 goed. Het is precies het patroon dat de opdracht verbiedt:
                 een gepensioneerde URL naar de homepage sturen in plaats
                 van naar de inhoudelijke opvolger.

     Daarom hier drie eisen bovenop legaliteit: de bestemming moet INDEX
     zijn (dat sluit keten en lus uit, want een stub is NOINDEX), hij mag
     niet de pagina zelf zijn, en hij mag niet de wortel zijn. Plus: de
     meta-refresh en de canonical moeten DEZELFDE route noemen, anders
     krijgt een bezoeker een andere pagina dan de zoekmachine.

     Route-genormaliseerd vergelijken is noodzakelijk en geen detail: de
     canonical is absoluut (url()) en de refresh is wortel-relatief (href()).
     Letterlijk vergelijken zou altijd falen. */
  const stubs = reg.routes.filter((r) => r.subsoort === 'doorverwijsstub');
  for (const r of stubs) {
    const s = htmlVan(r.route);
    if (!s) continue;
    const canon = een(/<link rel="canonical" href="([^"]*)"/i, s);
    const robots = een(/<meta name="robots" content="([^"]*)"/i, s);
    const refresh = een(/http-equiv="refresh"[^>]*content="[^"]*url=([^"]+)"/i, s);
    if (!/noindex/i.test(robots || '')) fouten.push(`${r.route}: doorverwijsstub zonder noindex (robots="${robots || ''}")`);
    if (!refresh) fouten.push(`${r.route}: doorverwijsstub zonder meta-refresh`);
    if (!canon) continue;
    const doel = canon.replace(`${HOST}/`, '').replace(/\/$/, '');
    const doelReg = register.get(doel);
    if (doel === r.route) fouten.push(`${r.route}: doorverwijsstub verwijst naar zichzelf — een lus`);
    else if (doel === '') fouten.push(`${r.route}: doorverwijsstub verwijst naar de homepage in plaats van naar een inhoudelijke opvolger`);
    else if (doelReg && doelReg.staat !== 'INDEX') {
      fouten.push(
        `${r.route}: doorverwijsstub verwijst naar '${doel}', dat ${doelReg.staat} is${doelReg.subsoort === 'doorverwijsstub' ? ' en zelf een stub — een keten' : ''}`,
      );
    }
    if (refresh) {
      const refreshRoute = refresh.replace(/^\//, '').replace(/\/$/, '');
      if (refreshRoute !== doel) fouten.push(`${r.route}: meta-refresh wijst naar '${refreshRoute}' maar de canonical naar '${doel}'`);
    }
  }
  return {
    ok: fouten.length === 0,
    meting: `${htmlBestanden.length} bestanden · ${perCanon.size} unieke canonicals op INDEX · ${stubs.length} doorverwijsstub(s) op bestemming getoetst`,
    details: fouten,
  };
});

/* ======================================================= 6 · STRUCTURED DATA */
poort('6  Structured data', true, () => {
  const fouten = [];
  const advies = [];
  let metLd = 0;

  /* ==========================================================================
     DE ACTUALITEITSDATUM, MET EEN RATEL
     --------------------------------------------------------------------------
     FC §25 noemt "Actualiteitsdatums" bij naam, en een `WebPage` zonder
     `dateModified` is voor een antwoordmachine niet te dateren. Die weegt
     recentheid: een referentiecase zonder datum valt af tegen een gedateerde
     concurrent, en de 16 projectpagina's zijn juist het harde bewijs dat deze
     onderneming echt bouwt.

     DE STAND OP 3 DECEMBER 2026, hier geteld en niet overgenomen: 431
     INDEX-routes met een ld+json-blok, 396 met een `dateModified` op de
     `WebPage`, 35 zonder. Die 35 zijn alle handgeschreven pagina's — de
     homepage, projecten, de 16 projectpagina's, de drie systeem-pagina's en
     de vijf industrie-pagina's.

     WAAROM EEN RATEL EN GEEN HARDE EIS. De oorzaak ligt niet in deze poort en
     niet in de knopenlaag: `webpagina()` laat de sleutel met opzet weg bij een
     lege waarde, en dat is juist — een `dateModified: null` belooft een datum
     en levert er geen. De oorzaak is dat `scripts/seo/herstel-bestaand.mjs`
     voor de hele bestaande set `gewijzigd: null` meegeeft EN het JSON-LD-blok
     alleen toevoegt als er nog geen staat; die 35 pagina's hebben er al een en
     worden dus nooit meer bijgewerkt. Dat repareren is werk in die stap, met
     een datum uit `data/seo/vingerafdrukken.json`, waar de gemeten
     inhoudsdatum van precies deze pagina's al in staat.

     OMLAAG mag altijd en de poort zegt bij elke run hoe laag hij kan; OMHOOG
     blokkeert, want dat betekent dat er een pagina zonder actualiteitsdatum bij
     is gekomen.

     ────────── VAN 35 NAAR 1 OP 4 DECEMBER 2026, EN DAT IS GOED NIEUWS ────────
     De reparatie die hierboven wordt aangekondigd — "werk in die stap, met een
     datum uit `data/seo/vingerafdrukken.json`" — is er gekomen:
     `herstel-bestaand.mjs` leest dat grootboek nu (commit 7f6d3bc, "de lastmod
     van de 34 handgeschreven paginas komt uit de inhoud, niet uit git") en
     `ad6262e` gaf de actualiteitsdatum een motor.

     Alleen stond die reparatie in de GENERATOR en niet in de gecommitte HTML:
     de keten was sindsdien niet gedraaid. De generatieronde van 4 december
     rolde haar uit, en toen bleef er van de 35 precies ÉÉN over: `/nieuws`, de
     nieuwshub. Die draagt geen datum omdat zij nog geen artikel draagt, en dat
     is een gemeten lege staat en geen gebrek.

     Gemeten: 430 van de 431 pagina's met JSON-LD dragen een `dateModified` op
     een paginaknoop. De ratel hoort dus op 1 te staan — hem op 35 laten zou
     betekenen dat er 34 pagina's hun datum kunnen verliezen zonder dat deze
     poort iets zegt. Een ratel die stilstaat op een opgelost gebrek, meet niets
     meer.
     ======================================================================== */
  const RATEL_ZONDER_DATEMODIFIED = 1;
  const zonderDatum = [];

  /* De knooptypen die DE PAGINA ZELF dateren. `FAQPage` staat er met opzet
     NIET in, ook al is het in schema.org een soort WebPage: een FAQPage is
     hier een TWEEDE knoop naast de WebPage, en een datum daarop zou de
     pagina ten onrechte voor gedateerd laten doorgaan. Gemeten over de
     wortel-, regio- en kennispagina's komen alleen `WebPage` en `FAQPage`
     voor; de andere namen staan erbij omdat `webpagina()` een eigen `type`
     aanvaardt en een nieuwe keuze daar niet stil buiten de ratel mag vallen. */
  const PAGINATYPEN = new Set(['WebPage', 'CollectionPage', 'ItemPage', 'AboutPage', 'ContactPage', 'ProfilePage']);

  for (const r of indexRoutes) {
    const s = htmlVan(r.route);
    if (!s) continue;
    const blokken = alle(LD_BLOK, s);
    if (!blokken.length) { fouten.push(`${r.route}: geen JSON-LD`); continue; }
    metLd += 1;
    /* De structurele eisen blijven PER BLOK staan. Elk blok moet op zichzelf
       een Organization, WebSite en WebPage dragen; zou de lus over de knopen
       van alle blokken samen gaan, dan zouden twee blokken met elk een deel
       van de drie samen PASS geven. Gemeten: 431 pagina's met precies één
       blok, dus vandaag maakt het geen verschil — en daarom is dit juist de
       plek om niets te verruimen. */
    for (const b of blokken) {
      let j;
      try { j = JSON.parse(b); } catch (e) { fouten.push(`${r.route}: JSON-LD is geen geldige JSON (${e.message})`); continue; }
      const knopen = j['@graph'] || [j];
      const types = knopen.map((n) => (Array.isArray(n['@type']) ? n['@type'].join('+') : n['@type']));
      for (const verplicht of ['Organization', 'WebSite', 'WebPage']) {
        if (!types.includes(verplicht)) fouten.push(`${r.route}: JSON-LD mist ${verplicht}`);
      }
      /* Verboden knopen: er is geen beoordelings-, review- of prijsbron. */
      for (const verboden of ['AggregateRating', 'Review', 'Offer', 'Rating']) {
        if (types.some((t) => String(t).includes(verboden))) fouten.push(`${r.route}: JSON-LD bevat ${verboden} zonder bron`);
      }
      /* Elke knoop met een url moet op de juiste host staan. */
      for (const n of knopen) {
        for (const v of [n.url, n['@id']]) {
          if (typeof v === 'string' && v.startsWith(`${HOST_APEX}/`)) fouten.push(`${r.route}: JSON-LD gebruikt de apex-host in ${v}`);
        }
      }
    }
    /* DE FAQ, over de hele pagina en niet per blok. De oude lus deed
       `knopen.find((n) => n['@type'] === 'FAQPage')` en nam dus per blok
       ALLEEN DE EERSTE FAQPage; een tweede bleef ongelezen. En zij toetste
       alleen `q.name` — zie faqbevindingen() voor wat daar ontbrak. */
    fouten.push(...faqbevindingen(r.route, s));

    /* DE ACTUALITEITSDATUM, over de hele pagina. De `WebPage` is de knoop die
       de pagina zelf dateert; een `dateModified` op een artikel- of
       dienstknoop zegt iets anders en mag hier niet voor doorgaan. Daarom
       wordt expliciet de WebPage-knoop opgezocht en niet 'ergens een
       dateModified in de graaf'. */
    const { knopen: alleKnopen } = jsonldKnopen(s);
    const paginaKnopen = alleKnopen.filter((n) => {
      const t = Array.isArray(n['@type']) ? n['@type'] : [n['@type']];
      return t.some((x) => PAGINATYPEN.has(x));
    });
    /* LEEG, null, de lege string en 0 zijn alle vier GEEN datum. `in` zou een
       `dateModified: null` als aanwezig lezen, en dat is precies het verschil
       dat deze ratel moet meten. */
    const heeftDatum = paginaKnopen.some((n) => typeof n.dateModified === 'string' && n.dateModified.trim() !== '');
    if (!heeftDatum) zonderDatum.push(r.route === '' ? '(home)' : r.route);
  }

  if (zonderDatum.length > RATEL_ZONDER_DATEMODIFIED) {
    fouten.push(
      `${zonderDatum.length} pagina's dragen een WebPage-knoop zonder actualiteitsdatum; de ratel staat op `
      + `${RATEL_ZONDER_DATEMODIFIED}, geteld op 3 december 2026. FC paragraaf 25 noemt actualiteitsdatums bij `
      + 'naam. Afbouwen gaat per pagina: geef de pagina een echte wijzigingsdatum mee — voor de '
      + 'handgeschreven set staat die al in data/seo/vingerafdrukken.json — en verlaag de ratel met een. '
      + `De eerste tien van de ${zonderDatum.length}: ${zonderDatum.slice(0, 10).join(', ')}`
    );
  }
  if (zonderDatum.length) {
    advies.push(
      `${zonderDatum.length} pagina's zonder actualiteitsdatum op de WebPage-knoop `
      + `(ratel ${RATEL_ZONDER_DATEMODIFIED}, geteld 3 december 2026`
      + `${zonderDatum.length < RATEL_ZONDER_DATEMODIFIED ? `; de ratel kan omlaag naar ${zonderDatum.length}` : ''})`
    );
    for (const route of zonderDatum.slice(0, 12)) advies.push(`  zonder actualiteitsdatum: ${route}`);
  }

  return {
    ok: fouten.length === 0,
    meting:
      `${metLd} van ${indexRoutes.length} pagina's met JSON-LD · `
      + `${indexRoutes.length - zonderDatum.length} met een actualiteitsdatum, `
      + `${zonderDatum.length} zonder (ratel ${RATEL_ZONDER_DATEMODIFIED})`,
    details: fouten,
    advies,
  };
});

/* ======================================================= 7 · LINKS */
poort('7  Interne links: dood, naar PENDING, of niet-canoniek', true, () => {
  const fouten = [];
  const advies = [];
  let geteld = 0;
  for (const f of htmlBestanden) {
    const s = readFileSync(resolve(wortel, f), 'utf8');
    const route = routeVanBestand(f);
    const r0 = register.get(route);
    const diepte = route === '' ? 0 : route.split('/').length - 1;
    /* Een relatieve link is alleen fout als hij ook werkelijk fout oplost.
       Op een wortelpagina lost 'projecten' correct op naar /projecten; op een
       geneste pagina niet. De bestaande, met de hand geschreven wortelpagina's
       worden daarom niet herschreven — dat zou de vastgezette masters raken
       zonder dat er iets kapot is. Voor een GEGENEREERDE pagina geldt de
       strenge eis wel: die schrijven wij zelf en hij kan nesten. */
    const streng = diepte > 0 || (r0 && !r0.bestaand);
    const hrefs = alle(/<a\b[^>]*href="([^"]+)"/gi, s);
    for (const h of hrefs) {
      if (/^(https?:|mailto:|tel:|#|javascript:)/.test(h)) continue;
      geteld += 1;
      const schoon = h.split('#')[0].split('?')[0];
      if (schoon === '' || schoon === '/') continue;
      if (!schoon.startsWith('/')) {
        const melding = `${f}: relatieve link '${h}'`;
        if (streng) fouten.push(`${melding} — op een geneste of gegenereerde pagina lost die fout op`);
        else advies.push(`${melding} (lost op deze wortelpagina correct op; niet herschreven)`);
      }
      if (/\.html$/.test(schoon)) fouten.push(`${f}: link naar '${h}' met .html; de canonical is extensieloos`);
      const doel = schoon.replace(/^\//, '').replace(/\/$/, '');
      const rd = register.get(doel);
      if (!rd) {
        if (!existsSync(resolve(wortel, doel)) && !bestandSet.has(`${doel}.html`)) fouten.push(`${f}: dode link naar '${h}'`);
      } else if (rd.staat === 'PENDING') {
        fouten.push(`${f}: link naar PENDING-route '${doel}'`);
      }
    }
  }
  return {
    ok: fouten.length === 0,
    meting: `${geteld} interne links in ${htmlBestanden.length} bestanden · ${advies.length} relatieve links op wortelpagina's`,
    details: fouten,
    advies,
  };
});

/* ======================================================= 8 · WEESPAGINA'S */
poort('8  Weespagina\'s', true, () => {
  const inkomend = new Map();
  for (const f of htmlBestanden) {
    const vanRoute = routeVanBestand(f);
    const s = readFileSync(resolve(wortel, f), 'utf8');
    for (const h of alle(/<a\b[^>]*href="([^"]+)"/gi, s)) {
      if (/^(https?:|mailto:|tel:|#|javascript:)/.test(h)) continue;
      const route = h.split('#')[0].split('?')[0].replace(/^\//, '').replace(/\.html$/, '').replace(/\/$/, '');
      if (route === vanRoute) continue;
      if (!inkomend.has(route)) inkomend.set(route, new Set());
      inkomend.get(route).add(vanRoute);
    }
  }
  /* De homepage is per definitie niet verweesd; 404 hoort nergens gelinkt. */
  const wezen = indexRoutes
    .map((r) => r.route)
    .filter((route) => route !== '')
    .filter((route) => !(inkomend.get(route) || new Set()).size);
  return {
    ok: wezen.length === 0,
    meting: `${indexRoutes.length - 1} pagina's getoetst · ${wezen.length} zonder inkomende statische link`,
    details: wezen.map((w) => `wees: ${w} (alleen bereikbaar via de JS-navigatie of de sitemap)`),
  };
});

/* ======================================================= 9 · SITEMAPPARITEIT */
/* Release 3.1: sitemap.xml is een sitemapINDEX geworden. Deze poort loopt hem
   af en toetst de pariteit over alle deelbestanden samen. Hij controleert ook
   dat de index zelf klopt: elk genoemd deelbestand moet bestaan, en elk
   bestaand deelbestand moet in de index staan. Een weesbestand dat niet in de
   index staat is een tweede, onbewaakte lijst URL's. */
poort('9  Sitemappariteit', true, () => {
  const fouten = [];
  const indexXml = readFileSync(resolve(wortel, 'sitemap.xml'), 'utf8');
  const isIndexVorm = /<sitemapindex\b/.test(indexXml);

  let locs = [];
  let lastmods = 0;
  const bestanden = [];

  if (isIndexVorm) {
    const genoemd = alle(/<loc>([^<]+)<\/loc>/g, indexXml);
    for (const loc of genoemd) {
      const naam = loc.replace(`${HOST}/`, '');
      if (!/^sitemap-[a-z0-9-]+\.xml$/.test(naam)) { fouten.push(`sitemapindex noemt een onverwacht pad: ${loc}`); continue; }
      const p = resolve(wortel, naam);
      if (!existsSync(p)) { fouten.push(`sitemapindex noemt ${naam}, maar dat bestand bestaat niet`); continue; }
      bestanden.push(naam);
      const deel = readFileSync(p, 'utf8');
      if (/<sitemapindex\b/.test(deel)) fouten.push(`${naam} is zelf een index; geneste indexen zijn niet toegestaan`);
      const deelLocs = alle(/<loc>([^<]+)<\/loc>/g, deel);
      locs.push(...deelLocs);
      lastmods += (deel.match(/<lastmod>/g) || []).length;
      if (/<priority>/.test(deel)) fouten.push(`${naam} bevat <priority>; dat veld wordt genegeerd en suggereert een meting die er niet is`);
      /* Protocolgrens: 50.000 URL's per bestand. */
      if (deelLocs.length > 50000) fouten.push(`${naam} heeft ${deelLocs.length} URL's; de protocolgrens is 50.000`);
    }
    /* Geen weesbestand op schijf. */
    for (const f of readdirSync(wortel)) {
      if (/^sitemap-[a-z0-9-]+\.xml$/.test(f) && !bestanden.includes(f)) {
        fouten.push(`${f} staat op schijf maar niet in de sitemapindex`);
      }
    }
  } else {
    locs = alle(/<loc>([^<]+)<\/loc>/g, indexXml);
    lastmods = (indexXml.match(/<lastmod>/g) || []).length;
    if (/<priority>/.test(indexXml)) fouten.push('de sitemap bevat <priority>; dat veld wordt genegeerd en suggereert een meting die er niet is');
  }

  const inSitemap = new Set(locs);
  if (inSitemap.size !== locs.length) fouten.push(`${locs.length - inSitemap.size} URL('s) staan in meer dan één sitemapbestand`);
  const verwacht = new Set(indexRoutes.map((r) => url(r.route)));
  for (const v of verwacht) if (!inSitemap.has(v)) fouten.push(`INDEX-route niet in de sitemap: ${v}`);
  for (const l of inSitemap) if (!verwacht.has(l)) fouten.push(`sitemapregel zonder INDEX-route: ${l}`);
  if (locs.length !== lastmods) fouten.push(`${locs.length - lastmods} sitemapregels zonder lastmod`);
  const robots = readFileSync(resolve(wortel, 'robots.txt'), 'utf8');
  if (!robots.includes(`${HOST}/sitemap.xml`)) fouten.push('robots.txt verwijst niet naar de sitemap op de www-host');
  return {
    ok: fouten.length === 0,
    meting: `${locs.length} sitemapregels tegenover ${verwacht.size} INDEX-routes${isIndexVorm ? ` · index met ${bestanden.length} deelbestand(en)` : ' · één urlset'}`,
    details: fouten,
  };
});

/* ======================================================= 10 · CLAIMS
   ----------------------------------------------------------------------------
   TWEE REGELS, MET EEN VERSCHILLENDE GEMETEN STARTSTAND — en dat verschil
   bepaalt of een regel meteen hard kan of eerst een ratel nodig heeft.

   A · HET CLAIMREGISTER, OOK OP DE JSON-LD. Zie claimbevindingen() boven.
       Gemeten op 3 december 2026: 0 van de 431 pagina's draagt een verboden
       item in zijn graaf. Die regel begint dus op een vastgepinde nul en is
       meteen blokkerend. Geen ratel, geen basislijn, en geen uitzondering op
       PAD — die verbergt op een dag een echte overtreding in precies die
       bestanden.

   B · EEN CIJFER HEEFT EEN ZICHTBARE BRONREGEL, OP ALLE ROUTES. Deze eis
       stond achter `indexRoutes.filter((x) => x.soort === 'regio' ||
       x.subsoort === 'nieuws')`. Gemeten: 81 van de 431 INDEX-routes vielen
       daarbuiten en zijn nooit op een bronregel getoetst, en 54 van die 81
       dragen een sectie met een cijfer zonder zichtbare `data-bron`.

       Die 54 zijn INHOUD en geen poortcode: handgeschreven masters
       (index.html, project-*.html, systeem-*.html) en gegenereerde nationale
       pagina's uit scripts/seo/genereer-nationaal.mjs met de sjablonen in
       scripts/seo/lib/sjabloon.mjs. Hier kan de poort dus NIET meteen hard —
       hij zou 54 bestaande pagina's rood zetten en dan wordt hij uitgezet.
       Vandaar een RATEL op het gemeten getal.

       Op de 350 regio- en nieuwsroutes is de stand wél nul; daar is de eis
       hard en blokkerend, ook voor de regiopagina's, die voorheen alleen een
       niet-blokkerende melding opleverden. */
poort('10 Ongedekte en verboden claims', true, () => {
  const fouten = [];
  const advies = [];
  /* Scope 12 mag alleen op de bestaande projectpagina's staan, waar het uit de
     brondata komt; niet op een nieuw gegenereerde pagina als eigen claim. */
  const projectSlugs = new Set(projecten.map((p) => p.slug));

  /* DE RATEL. Dit is de stand die op 3 december 2026 is gemeten over de 431
     INDEX-routes: 54 nationale pagina's met een sectie met een cijfer zonder
     zichtbare bronregel.

     AFBOUWEN gaat per pagina: wie een bronregel aan zo'n sectie toevoegt,
     verlaagt de meting met één en mag dit getal met één verlagen. Omlaag is
     altijd goed; het advies hieronder noemt de nieuwe stand bij elke run, dus
     een ratel die blijft stilstaan is in de uitslag te zien. OMHOOG mag alleen
     met een reden in de commit, want dat betekent dat er een pagina met een
     los cijfer is bijgekomen. */
  /* ──── OP 7 DECEMBER 2026 VAN 54 NAAR 55, MET DE REDEN ─────────────────
     De regel hierboven zegt: "OMHOOG mag alleen met een reden in de commit."
     Dit is die reden. Er is één nationale pagina bijgekomen:
     /subsidies/sprila, gepubliceerd uit de PSEO-laag.

     WAT DIE PAGINA WEL DOET. Haar drie inhoudelijke secties dragen elk een
     zichtbare bronregel naar RVO met leesdatum, en haar vijf claims dragen
     alle een bron-URL en een brondatum. De cijfersectie is daarvoor van
     `specs` naar een tekstsectie met een tabel omgezet, want
     `genereer-nationaal.mjs` leest `s.bronnen` alleen op een sectie met
     `alineas` — een `specs`-sectie kan haar bron niet tonen.

     WAAROM ZIJ TOCH MEETELT. De cijfers staan óók in de lead, in het directe
     antwoord en in de FAQ, en voor die drie bestaat in het sectievocabulaire
     geen bronveld. Dat is dezelfde structurele grens waardoor (home),
     energieadvies en energy-hubs in deze lijst staan: elke inhoudspagina met
     een getal in haar lead valt eronder. De pagina is dus zo goed als zij
     binnen het huidige vocabulaire kan zijn, en het echte afbouwpad is een
     bronveld voor de opening, het directe antwoord en de FAQ — een
     renderwijziging, niet een inhoudelijke.

     DE RATEL BLIJFT EEN RATEL. Omlaag mag altijd; dit was de enige stap omhoog
     en zij staat hier met haar oorzaak, zodat de volgende lezer niet hoeft te
     raden welke pagina erbij kwam.

     ──── EN DIE STAP OMHOOG IS DEZELFDE DAG TERUGGEDRAAID: 55 -> 54 ─────────
     Het afbouwpad dat hierboven als "een renderwijziging, niet een
     inhoudelijke" wordt genoemd, is op 7 december 2026 gebouwd. Drie plekken
     konden hun bron niet tonen, en alle drie kunnen het nu:

       · de opening — `lead_bronnen` in het inhoudsbestand gaat als
         `bronregel()` in `naLead`, precies zoals genereer.mjs dat op de
         gemeentepagina's al deed;
       · het directe antwoord — `directAntwoord()` had de parameter `bronnen`
         vanaf zijn eerste versie; de generator gaf hem alleen nooit door;
       · de FAQ — `faqSectie()` kreeg dezelfde parameter.
     En de canvasband erbij, die de `beschrijving` hergebruikt en daarmee op
     een datagestuurde pagina dezelfde cijfers draagt.

     GEMETEN GEVOLG, met dezelfde methode als de stand hierboven: DRIE nieuwe
     subsidiepagina's zijn erbij gekomen (sprila, flex-e, eia) en de teller
     staat op 54 in plaats van 57. Netto één LAGER dan vóór deze pagina's,
     want /subsidies/sprila droeg haar cijfers eerst wél ongedekt. De ratel
     gaat daarom terug naar 54: dat is de stand van de pagina's die het
     afbouwpad nog niet gebruiken, en elke pagina die het wél gebruikt hoort
     er niet meer bij te staan. */
  const RATEL_NATIONAAL_ZONDER_BRON = 54;
  const nationaalZonderBron = [];

  for (const r of indexRoutes) {
    const s = htmlVan(r.route);
    if (!s) continue;

    /* A · het claimregister, op de zichtbare tekst EN op de @graph. */
    fouten.push(...claimbevindingen(r.route, s, {
      bestaand: !!r.bestaand,
      projectpagina: projectSlugs.has(r.route),
    }));

    /* B · de bronregel-eis, op ALLE routes. */
    if (!sectieZonderBronregel(s)) continue;
    const isNationaal = !(r.soort === 'regio' || r.subsoort === 'nieuws');
    if (isNationaal) {
      nationaalZonderBron.push(r.route === '' ? '(home)' : r.route);
    } else {
      fouten.push(`${r.route}: een sectie met een cijfer zonder zichtbare bronregel [NIEUW — blokkeert]`);
    }
  }

  if (nationaalZonderBron.length > RATEL_NATIONAAL_ZONDER_BRON) {
    fouten.push(
      `${nationaalZonderBron.length} nationale pagina's dragen een sectie met een cijfer zonder zichtbare `
      + `bronregel; de ratel staat op ${RATEL_NATIONAAL_ZONDER_BRON}, gemeten op 3 december 2026. `
      + 'Afbouwen gaat per pagina: zet een zichtbare bronregel in de sectie en verlaag de ratel met '
      + 'één. Omhoog mag alleen met een reden in de commit. '
      /* De ratel houdt een AANTAL bij en geen namen, dus hij kan NIET zeggen
         wélke pagina erbij is gekomen; het verschil met de vorige run staat in
         git. Hier staan de eerste tien van de volledige lijst. */
      + `De eerste tien van de ${nationaalZonderBron.length}: ${nationaalZonderBron.slice(0, 10).join(', ')} `
      + '[NIEUW — blokkeert]'
    );
  }
  if (nationaalZonderBron.length) {
    advies.push(
      `${nationaalZonderBron.length} nationale pagina's zonder zichtbare bronregel bij een cijfer `
      + `(ratel ${RATEL_NATIONAAL_ZONDER_BRON}, gemeten 3 december 2026`
      + `${nationaalZonderBron.length < RATEL_NATIONAAL_ZONDER_BRON ? `; de ratel kan omlaag naar ${nationaalZonderBron.length}` : ''})`
    );
    /* Twaalf namen en niet alle 54: het rapport kapt een adviesblok op vijftien
       regels af, dus een langere lijst zou alleen worden afgebroken. Het getal
       erboven is de volledige stand. */
    for (const route of nationaalZonderBron.slice(0, 12)) advies.push(`  zonder bronregel: ${route}`);
  }

  const blokkerend = fouten.filter((f) => f.includes('[NIEUW'));
  return {
    ok: blokkerend.length === 0,
    meting:
      `${fouten.length} bevindingen, waarvan ${blokkerend.length} nieuw en blokkerend · `
      + `${nationaalZonderBron.length} nationale pagina's zonder bronregel (ratel ${RATEL_NATIONAAL_ZONDER_BRON})`,
    details: fouten,
    advies,
  };
});

/* ======================================================= 11 · DUPLICAAT */
/* ============================================================================
   DE DREMPELS VAN POORT 11 STAAN HIER ALS ÉÉN GEËXPORTEERDE TABEL
   ----------------------------------------------------------------------------
   DEZELFDE DUBBELING ALS BIJ POORT 14, EN DEZELFDE OORZAAK. Deze drie waarden
   stonden als losse getallen in de body hieronder: `5` in de shingle-lus, `0.6`
   als DREMPEL en `0.85` rechtstreeks in de vergelijking. `pseo/overlap.mjs`
   droeg ze een tweede keer, als `SHINGLELENGTE` en `POORT11` — met de meting
   erbij waaruit ze kwamen, maar zonder enige koppeling aan deze poort. Wie hier
   0,6 naar 0,55 bracht, liet de pseo-laag op 0,6 staan.

   NU IS ER ÉÉN DEFINITIE en importeert `overlap.mjs` haar. De gemeten
   kalibratiewaarden blijven daar staan: die horen bij het corpus en niet bij de
   drempel.

   DE SHINGLELENGTE IS NIET INSTELBAAR, en dat staat er met reden: een andere
   lengte geeft een ander cijfer voor hetzelfde begrip, en dan zijn de gemeten
   hoogste jaccard en de drempel niet meer met elkaar te vergelijken.
   ========================================================================== */
export const POORT11_DREMPELS = Object.freeze({
  jaccard: 0.6,
  dekking: 0.85,
  shingelengte: 5,
  /* Onder deze omvang is een shingleverzameling te klein om een jaccard
     betekenis te geven; zulke paren worden niet geteld. */
  minimale_verzameling: 40,
});

poort('11 Duplicaat-inhoud tussen gepubliceerde pagina\'s', true, () => {
  const fouten = [];
  const shingles = new Map();
  const N = POORT11_DREMPELS.shingelengte;
  for (const r of indexRoutes) {
    const s = htmlVan(r.route);
    if (!s) continue;
    /* DE PROBLEEMKIEZER TELT HIER NIET MEE (14 december 2026). Hij staat op
       ELKE pagina met letterlijk dezelfde tekst, tussen de markers van
       scripts/seo/lib/kiezer.mjs — een sitebreed onderdeel zoals de header en
       de footer, geen inhoud van de pagina. Meegeteld voegt hij aan elk paar
       dezelfde shingles toe, en dat verschuift de hoogste jaccard van
       0,5945 naar 0,6087 zonder dat één pagina op een andere is gaan lijken.
       Alleen dit blok gaat eruit; alle overige tekst in <main> telt zoals
       voorheen. */
    /* Zelfde regel voor de UI-blokken van de leessjablonen (15 december
       2026): de inhoudsopgave (paginanavigatie) herhaalt alleen de h2's die
       verderop op dezelfde pagina al meetellen, en conversie-ui is de
       gereserveerde marker voor sitebrede conversie-UI. Geen van beide is
       inhoud die tussen pagina's kan overlappen zonder dat de tekst zelf al
       overlapt. */
    const zonderKiezer = mainVan(s).replace(
      /<!-- (probleemkiezer|conversie-ui|paginanavigatie):begin -->[\s\S]*?<!-- \1:eind -->/g, ' ');
    const woorden = tekstVan(zonderKiezer).toLowerCase().split(' ').filter(Boolean);
    const set = new Set();
    for (let i = 0; i + N <= woorden.length; i++) set.add(woorden.slice(i, i + N).join(' '));
    shingles.set(r.route, set);
  }
  const lijst = [...shingles.entries()];
  const DREMPEL = POORT11_DREMPELS.jaccard;
  let paren = 0;
  /* DE MARGE HOORT IN DE TABELRIJ, NIET ALLEEN IN EEN RELEASENOTITIE.
     De rij meldde tot SEO 3.2 alleen het aantal paren en de drempel. Daarmee
     was de enige vraag die telt — hoe VEEL ruimte is er nog — onzichtbaar,
     en kon hij release na release slinken zonder dat iemand het zag. Dat is
     geen theorie: de marge rust volledig op één blok. Gemeten op edc10d2
     geeft het weglaten van de sectie id="profiel" een hoogste jaccard van
     0,7092 en 1.256 paren boven de drempel, tegen 0,52 met dat blok erin.
     Wie de regiosjablonen inkort, hoort dat hier te zien. */
  let hoogsteJaccard = 0;
  let hoogstePaar = '';
  let hoogsteDekking = 0;
  for (let i = 0; i < lijst.length; i++) {
    for (let j = i + 1; j < lijst.length; j++) {
      const [ra, sa] = lijst[i];
      const [rb, sb] = lijst[j];
      if (sa.size < POORT11_DREMPELS.minimale_verzameling
        || sb.size < POORT11_DREMPELS.minimale_verzameling) continue;
      paren += 1;
      let gedeeld = 0;
      const klein = sa.size < sb.size ? sa : sb;
      const groot = sa.size < sb.size ? sb : sa;
      for (const sh of klein) if (groot.has(sh)) gedeeld += 1;
      const jaccard = gedeeld / (sa.size + sb.size - gedeeld);
      const dekking = gedeeld / klein.size;
      if (jaccard > hoogsteJaccard) {
        hoogsteJaccard = jaccard;
        hoogstePaar = `${ra} ↔ ${rb}`;
      }
      if (dekking > hoogsteDekking) hoogsteDekking = dekking;
      if (jaccard > DREMPEL || dekking > POORT11_DREMPELS.dekking) {
        fouten.push(`${ra} en ${rb}: jaccard ${jaccard.toFixed(2)}, overlap ${(dekking * 100).toFixed(0)}% van de kleinste`);
      }
    }
  }
  return {
    ok: fouten.length === 0,
    meting:
      `${paren} paren · drempel jaccard ${DREMPEL} · hoogste ${hoogsteJaccard.toFixed(4)} ` +
      `(marge ${(DREMPEL - hoogsteJaccard).toFixed(4)}) · hoogste dekking ${(hoogsteDekking * 100).toFixed(1)}%`,
    details: fouten,
    advies: hoogstePaar ? [`hoogste overlap: ${hoogstePaar}`] : [],
  };
});

/* ======================================================= 12 · KANNIBALISATIE */
poort('12 Kannibalisatie: dubbele titels en koppen', true, () => {
  const fouten = [];
  const perTitel = new Map();
  const perH1 = new Map();
  for (const r of indexRoutes) {
    const s = htmlVan(r.route);
    if (!s) continue;
    const titel = (een(/<title>([\s\S]*?)<\/title>/i, s) || '').trim();
    const h1 = (een(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i, s) || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (titel) {
      if (perTitel.has(titel)) fouten.push(`dezelfde <title> op ${perTitel.get(titel)} en ${r.route}`);
      perTitel.set(titel, r.route);
    }
    if (h1) {
      if (perH1.has(h1)) fouten.push(`dezelfde H1 op ${perH1.get(h1)} en ${r.route}`);
      perH1.set(h1, r.route);
    }
  }
  return { ok: fouten.length === 0, meting: `${perTitel.size} unieke titels en ${perH1.size} unieke H1's op ${indexRoutes.length} pagina's`, details: fouten };
});

/* ======================================================= 13 · CONVERSIE */
poort('13 Conversiepaden', true, () => {
  const fouten = [];
  /* ══ WAAROM DEZE POORT OVER DE HELE SITE KIJKT ═════════════════════════════
     Tot december 2026 liep het boeken via een externe planner. Die URL stond op
     42 plekken: één constante in vibe/chrome.js, 40 harde hrefs in 30
     bestanden, en een eigen copy in de projectgenerator. En hij was niet op één
     plek te wisselen: chrome.js herkende een boekingsknop aan `href.indexOf()`,
     dus wie alleen de constante veranderde liet 40 links stil naar de oude
     dienst navigeren.

     Daarom toetst deze poort twee dingen in plaats van één: dat de eigen
     planner er staat, en dat NERGENS nog een externe planner wordt aangeboden.
     Het formulier en het eindpunt worden op bestaan getoetst, niet op werking —
     dat laatste kan een statische audit niet. */
  const EXTERNE_PLANNER = /calendly\.com|cal\.com\/|savvycal\.com|acuityscheduling\.com|youcanbook\.me|setmore\.com/i;

  const contact = htmlVan('contact');
  if (!contact) fouten.push('contact.html ontbreekt');
  else {
    if (!/<form/.test(contact)) fouten.push('contact.html heeft geen <form>');
    if (!/api\/public\/site\/lead/.test(contact)) fouten.push('contact.html noemt het lead-endpoint niet');
    /* De planner is een houder PLUS zijn script PLUS een anker: een houder
       zonder script is een lege kaart, een script zonder houder doet niets, en
       zonder anker kan de kanalenkaart er niet naartoe wijzen. */
    /* Ankervast op het attribuut zelf. Een losse /data-boeking/ matcht ook
       `data-boekingX`, en dan houdt een hernoemd attribuut de poort groen
       terwijl vibe/boeking.js zijn houder niet meer vindt. Gemeten met een
       mutatie: zonder deze grens bleef poort 13 PASS. */
    if (!/data-boeking(?![-\w])/.test(contact)) fouten.push('contact.html draagt de planner-houder [data-boeking] niet');
    /* Op de SCRIPTTAG, niet op de bestandsnaam. contact.html noemt de module
       ook in twee commentaarblokken, en daardoor bleef deze toets groen toen de
       tag met een mutatie werd weggehaald — gemeten, niet bedacht. Dezelfde
       klasse fout als bij poort 16, die zijn eigen patroon in commentaar vond. */
    if (!/<script[^>]+src="vibe\/boeking\.js"/.test(contact)) fouten.push('contact.html laadt vibe/boeking.js niet');
    if (!/id="plan"/.test(contact)) fouten.push('contact.html mist het anker id="plan" van de planner');
  }

  /* Het boekingseindpunt hoort in de module te staan, niet in de pagina's. */
  const modulePad = resolve(wortel, 'vibe', 'boeking.js');
  if (!existsSync(modulePad)) fouten.push('vibe/boeking.js ontbreekt');
  else if (!/api\/public\/site\/afspraak/.test(readFileSync(modulePad, 'utf8'))) {
    fouten.push('vibe/boeking.js noemt het afspraak-eindpunt niet');
  }

  /* Geen externe planner meer in iets wat de bezoeker bereikt. De drie
     codebestanden staan er met de hand bij: alleHtml() kijkt niet naar JS. */
  const codeOok = ['vibe/chrome.js', 'vibe/boeking.js', 'scripts/maak-projecten.mjs'];
  for (const f of [...htmlBestanden, ...codeOok]) {
    const p = resolve(wortel, f);
    if (!existsSync(p)) continue;
    if (EXTERNE_PLANNER.test(readFileSync(p, 'utf8'))) {
      fouten.push(`${f}: verwijst nog naar een externe planner`);
    }
  }

  /* ══ BEIDE KANTEN GEHOUDEN BIJ DE SAMENVOEGING VAN 7 DECEMBER 2026 ═══════
     `origin/main` bracht de poort op de EIGEN planner mee (hierboven): de
     houder, het script, het anker, het afspraak-eindpunt, en het verbod op
     elke externe planner. Deze tak bracht de BESTEMMINGENcontrole mee
     (hieronder): elke bestemming waar een conversiepropositie naartoe wijst
     moet zelf converteren.

     Zij meten verschillende dingen en staan er daarom allebei. Wat NIET is
     meegekomen is de constante `BOEKING` met de Calendly-URL uit deze tak:
     commit e8654306 heeft die dienst er met opzet uit gehaald, en de poort
     hierboven verbiedt hem nu actief. Een constante die de eigen poort zou
     afkeuren, hoort niet in de poort. */

  /* Elke bestemming waar een conversiepropositie naartoe wijst MOET zelf
     converteren: een formulier én het lead-endpoint. Zonder die eis zou deze
     poort losser worden zodra de bestemming verschuift — een pagina mag naar
     /energieadvies wijzen, maar alleen als daar iets gebeurt. Gemeten op
     2026-11-29: /energieadvies had geen enkel <form> en wees zelf met
     hetzelfde misleidende label naar /contact. */
  /* DE BESTEMMING KOMT UIT ÉÉN BRON. Hier stond
     `Object.values(PROPOSITIES).map((p) => p.bestemming)`, en dat veld bestaat
     niet meer: de bestemming stond op twee plekken met twee waarden
     (conversie.mjs had `aanvraag/`, de proposities `energieadvies`) en woont
     nu in lib/conversiepropositie.mjs als BESTEMMING. Zonder deze wijziging
     gaf deze poort "undefined.html ontbreekt".

     `contact` en `energieadvies` blijven in de lijst: zij zijn de HISTORISCHE
     bestemmingen en staan nog op honderden pagina's. Een pagina die daar nog
     naartoe wijst, heeft wél een conversieweg — zij is alleen niet aangesloten
     op de rapportagemotor, en dat meet `implementatiestatus` in de
     classificatie. Deze poort vraagt het zwakkere: is er een weg. */
  const bestemmingen = [...new Set(['contact', 'energieadvies', BESTEMMING.route])];
  for (const b of bestemmingen) {
    const h = htmlVan(b);
    if (!h) {
      fouten.push(`${b}.html ontbreekt terwijl een conversiepropositie ernaar wijst [NIEUW — blokkeert]`);
      continue;
    }
    if (!/<form/.test(h)) fouten.push(`${b}.html is een conversiebestemming zonder <form> [NIEUW — blokkeert]`);
    /* TWEE ENDPOINTS ZIJN GELDIG, en de eis was eerder maar één.
       Hier stond uitsluitend `api/public/site/lead`. Dat is de fase-0-route:
       een formulier dat rechtstreeks een lead post. De aanvraagreis doet het
       anders en beter — zij post naar `api/public/site/rapport`, en
       `naarLead()` in api/rapport/leadmapping.js maakt de lead daar
       server-side uit, met de rapportagegegevens erbij.

       Gemeten in deze sessie met zes volledige browserreizen: elke reis
       leverde een CRM-registratie op met herkomst, rapportagetype en zes
       signalen. De lead KOMT er dus; alleen niet langs dit endpoint.

       De eis zelf blijft overeind: een bestemming moet zijn gegevens ergens
       naartoe sturen. Een pagina met een <form> en geen van beide endpoints
       is nog steeds een doodlopend formulier.

       Het bestand van de aanvraagreis noemt het endpoint via een variabele
       (`var API = (window.VIBE_API || '') + '/api/public/site'` en daarna
       `API + '/rapport'`), dus de JS ernaast wordt meegelezen. */
    const js = (() => {
      const kandidaten = [
        resolve(wortel, String(b).replace(/^\/+|\/+$/g, ''), `${String(b).replace(/^\/+|\/+$/g, '').split('/').pop()}.js`),
        resolve(wortel, String(b).replace(/^\/+|\/+$/g, ''), 'aanvraag.js'),
      ];
      const pad = kandidaten.find((k) => existsSync(k));
      return pad ? readFileSync(pad, 'utf8') : '';
    })();
    const samen = `${h}\n${js}`;
    const noemtLead = /api\/public\/site\/lead/.test(samen);
    const noemtRapport = /api\/public\/site(['"]|\/rapport)/.test(samen) && /\/rapport/.test(samen);
    if (!noemtLead && !noemtRapport) {
      fouten.push(`${b}.html noemt noch het lead-endpoint noch het rapport-endpoint [NIEUW — blokkeert]`);
    }
  }

  /* Elke conversiebestemming die een lead_type gebruikt, moet een soort
     gebruiken die het platform voor dit merk accepteert. */
  const TOEGESTAAN = new Set(['netcongestie', 'contact', 'brochure']);
  for (const [soort, p] of Object.entries(PROPOSITIES)) {
    if (!TOEGESTAAN.has(p.lead_type)) {
      fouten.push(
        `propositie '${soort}' gebruikt lead_type '${p.lead_type}' dat het platform voor merk vibe niet accepteert [NIEUW — blokkeert]`
      );
    }
    /* Een handmatig opgevolgde aanvraag mag niet als automatisch rapport
       worden gepresenteerd. Zolang `automatisch` false is, moet de belofte een
       termijn noemen in plaats van een rapport. */
    /* `p.automatisch` bestond en stond vast op false. Dat veld is weg: of de
       uitgifte automatisch is, hangt aan `_automatische_uitgifte.mag` in
       data/seo/vlaggen.json, en die vlag staat sinds 30 november 2026 op true
       (gemeten: POST gaf status GEREED met elf modules en een ondertekende
       link met 178.939 bytes PDF). De regel zelf blijft precies hetzelfde —
       een label mag geen rapport beloven dat niet geleverd wordt — maar hij
       leest nu de vlag in plaats van een vaste waarde. */
    if (!automatischeUitgifte() && /\brapport\b/i.test(p.label)) {
      fouten.push(
        `propositie '${soort}' belooft een rapport in het label terwijl `
        + '_automatische_uitgifte.mag false is [NIEUW — blokkeert]'
      );
    }
  }

  /* Elke commerciële en regionale pagina moet een weg naar conversie hebben. */
  const paden = bestemmingen.map((b) => new RegExp(`href="/?${b}(?:[?#"])`));
  const commercieel = indexRoutes.filter(
    (r) =>
      r.soort === 'regio' ||
      ['oplossing', 'sector', 'toepassing', 'subsidie', 'hub', 'nieuws', 'nieuws-hub'].includes(r.subsoort)
  );
  for (const r of commercieel) {
    const s = htmlVan(r.route);
    if (!s) continue;
    const m = mainVan(s);
    /* Zowel /contact als het relatieve contact telt: de bestaande pagina's
       staan in de wortel en gebruiken de relatieve vorm. Een propositie-URL
       draagt een querystring, vandaar de [?#"] in het patroon. */
    /* Een pagina die ZELF een conversiebestemming is, voldoet via haar
       formulier en niet via een link naar elders. Een knop die naar de eigen
       pagina wijst is een doodlopend pad, en het formulier is een strengere
       eis dan een link: hij wordt hierboven al getoetst op <form> én het
       lead-endpoint. Gemeten toen deze uitzondering ontbrak: /energieadvies
       faalde op 'geen link naar een conversiebestemming' terwijl het de
       bestemming IS. */
    const isZelfBestemming = bestemmingen.includes(r.route);
    /* DE DERDE TAK IS OP 7 DECEMBER 2026 VERVANGEN, en de reden komt van
       `origin/main`: hier stond `m.includes(BOEKING)` met een externe
       plannerURL. Commit e8654306 heeft die dienst eruit gehaald en de
       planner op /contact gezet, dus IS een link naar contact de
       boekingsweg — en de poort hierboven verbiedt elke externe planner
       actief. De eis is daarmee niet zwakker geworden maar juister. */
    const heeftPad = isZelfBestemming || paden.some((re) => re.test(m))
      || /href="\/?contact"/.test(m);
    if (!heeftPad) fouten.push(`${r.route}: geen link naar een conversiebestemming en geen boekings-CTA in <main>`);
    /* En een bestemmingspagina moet zijn eigen formulier BEREIKBAAR maken: een
       aanvraagblok onderaan een pagina van 2.590 woorden is formeel aanwezig en
       praktisch onvindbaar. */
    if (isZelfBestemming && /id="aanvraag"/.test(m) && !/href="#aanvraag"/.test(m)) {
      fouten.push(
        `${r.route}: heeft een aanvraagblok maar geen enkele link naar #aanvraag in <main> [NIEUW — blokkeert]`
      );
    }
  }

  const blokkerend = fouten.filter((f) => f.includes('[NIEUW'));
  return {
    ok: fouten.length === 0,
    meting:
      `${commercieel.length} commerciële pagina's getoetst · ${bestemmingen.length} conversiebestemming(en) ` +
      `(${bestemmingen.join(', ')}) met formulier en lead-endpoint · planner op /contact · ${Object.keys(PROPOSITIES).length} proposities` +
      (blokkerend.length ? ` · ${blokkerend.length} blokkerend` : ''),
    details: fouten,
  };
});

/* ======================================================= 14 · MOBIEL
   DE SCOPE LIEP OVER DE GEGENEREERDE PAGINA'S EN NIET OVER DE SITE
   ----------------------------------------------------------------------------
   Hier stond `indexRoutes.filter((x) => !x.bestaand)`. §21 vraagt mobiele
   werking van ALLE bestaande pagina's; deze poort liep over de gegenereerde
   pagina's en liet de met de hand geschreven pagina's buiten beeld.

   GEMETEN, op 4 december 2026 in deze werkboom:

     INDEX, bestaand: false   397 routes, 397 met bestand, 0 bevinding(en)
     INDEX, bestaand: true     34 routes,  34 met bestand, 0 bevinding(en)
     NOINDEX                   17 routes,  17 met bestand, 0 bevinding(en)

   De 34 + 17 pagina's die buiten de poort vielen, zijn dus even schoon als de
   397 die erin zaten. De scope is daarom verruimd zonder de drie regels te
   verzwakken: 448 pagina's, en dat is precies het getal dat poort 1 op schijf
   telt. Was er wél een bevinding geweest, dan hoorde die hier te staan als
   bevinding en niet als een smallere scope.

   WAT DEZE POORT NIET IS, en dat staat in zijn eigen meting zodat niemand hem
   voor meer houdt: dit is een STATISCHE heuristiek op de HTML, geen
   browsermeting. Hij vindt een ontbrekende viewport-meta, een inline vaste
   pixelbreedte en een tabel die niet kan schuiven. Hij meet GEEN werkelijke
   lay-out op een toestel; die acceptatie hoort bij het browserharnas (ACC-04)
   en niet in een SEO-poort die geen browser start.

   DE DRIE REGELS STAAN HIERONDER ALS ÉÉN GEËXPORTEERDE TABEL, en dat is de
   reparatie van een gemeten dubbeling. `pseo/publicatiegereed.mjs` droeg een
   eigen `MOBIELE_REGELS` met dezelfde drie patronen, omdat dit bestand niet
   importeerbaar was; de koppeling tussen de twee was een toets die deze
   broncode als TEKST las. Nu is er één tabel en importeert de pseo-laag hem.
   Een verbetering aan een van deze drie regels erft die laag daarmee, in plaats
   van dat een toets achteraf meldt dat de kopie is uiteengelopen.
   ========================================================================== */
export const MOBIELE_REGELS = Object.freeze([
  Object.freeze({
    sleutel: 'viewport',
    /* De bron zet deze meta ZONDER spaties na de komma; een afwijkende vorm is
       een bevinding. */
    patroon: /<meta name="viewport" content="width=device-width,initial-scale=1">/,
    moet: true,
    waarom: 'viewport-meta ontbreekt of wijkt af',
  }),
  Object.freeze({
    sleutel: 'inline_vaste_breedte',
    patroon: /style="[^"]*width:\s*\d{3,}px/i,
    moet: false,
    waarom: 'een inline vaste breedte van drie cijfers of meer laat een telefoon horizontaal schuiven',
    /* DE DIAGNOSE HOORT BIJ DE REGEL EN NIET BIJ ÉÉN LEZER. Poort 14 meldde de
       gevonden breedtes erbij; dat is bruikbaarder dan "er is er een". Door die
       verrijking hier te zetten, krijgt de pseo-laag hem ook, en loopt de
       boodschap van de twee lezers niet uiteen. */
    detail: (html) => {
      const vast = [...html.matchAll(/style="[^"]*width:\s*(\d{3,})px/gi)].map((m) => m[1]);
      return vast.length ? `${vast.length} inline vaste breedte(s) (${vast.slice(0, 3).join(', ')}px)` : null;
    },
  }),
  Object.freeze({
    sleutel: 'tabel_zonder_schuif',
    patroon: /<table/i,
    moet: false,
    tenzij: /ve-scroll-x/,
    waarom: '<table> zonder ve-scroll-x om hem te laten schuiven',
  }),
]);

/**
 * Pas de drie mobiele regels toe op één stuk HTML.
 *
 * DRIETALLIG IS HIER NIET NODIG en zou misleiden: HTML die er is, is gemeten.
 * Een ontbrekend bestand is de zaak van de aanroeper — poort 14 telt die apart
 * als `zonderBestand` en poort 1 is de poort die pariteit afdwingt.
 *
 * @param {string} html
 * @returns {string[]} de overtreden regels, leeg als er niets mis is
 */
export function mobieleBevindingen(html) {
  const uit = [];
  for (const r of MOBIELE_REGELS) {
    const raakt = r.patroon.test(html);
    if (r.moet) { if (!raakt) uit.push(r.waarom); continue; }
    if (!raakt) continue;
    if (r.tenzij && r.tenzij.test(html)) continue;
    uit.push((r.detail && r.detail(html)) || r.waarom);
  }
  return uit;
}

poort('14 Mobiele regressierisico\'s', true, () => {
  const fouten = [];
  /* ALLE GEPUBLICEERDE EN GEDEPUBLICEERDE PAGINA'S. NOINDEX hoort erbij: die
     pagina's zijn met een link te bereiken en worden dus op een telefoon
     bekeken, ook al staan ze niet in de index. PENDING hoort er NIET bij — die
     routes hebben per definitie geen bestand (poort 1 toetst dat). */
  const teToetsen = [...indexRoutes, ...noindexRoutes];
  let gemeten = 0;
  let zonderBestand = 0;
  for (const r of teToetsen) {
    const s = htmlVan(r.route);
    if (!s) { zonderBestand += 1; continue; }
    gemeten += 1;
    /* DE DRIE REGELS KOMEN UIT MOBIELE_REGELS HIERBOVEN en staan niet meer als
       drie losse ifs in deze body. Dezelfde patronen, dezelfde volgorde,
       dezelfde boodschappen — nagemeten tegen de uitslag van vóór de
       samenvoeging: 453 pagina's, 0 bevindingen. */
    for (const b of mobieleBevindingen(s)) fouten.push(`${r.route}: ${b}`);
  }
  /* EEN ROUTE ZONDER BESTAND IS HIER GEEN BEVINDING MAAR WEL EEN GETAL. Poort 1
     is de poort die pariteit tussen register en schijf afdwingt; deze poort zou
     daar een tweede, zwakkere melding van maken. Maar `continue` zonder telling
     maakte de meting onwaar: "397 pagina's getoetst" stond er ook als er 390
     bestanden waren. */
  const nieuwe = indexRoutes.filter((x) => !x.bestaand).length;
  return {
    ok: fouten.length === 0,
    meting:
      `${gemeten} van ${teToetsen.length} bestaande pagina's getoetst `
      + `(${indexRoutes.length} INDEX waarvan ${nieuwe} gegenereerd, ${noindexRoutes.length} NOINDEX)`
      + `${zonderBestand ? ` · ${zonderBestand} route(s) zonder bestand, zie poort 1` : ''}`
      + ' · STATISCHE heuristiek op de HTML, geen browsermeting (zie ACC-04)',
    details: fouten,
  };
});

/* ======================================================= 15 · PROJECTEN */
poort('15 Projectverwijzingen', true, () => {
  const fouten = [];
  const slugs = new Set(projecten.map((p) => p.slug));

  /* DE BRONNEN KRUISEN. audit.mjs las projGeo en projecten al beide in, maar
     vergeleek ze nooit. Daardoor zou een verzonnen regel in
     data/bewijs/projecten-geo.json alle poorten halen: dan claimt een pagina
     werk in een gemeente waar niets is opgeleverd, met een geldige link naar
     een bestaande projectpagina uit een andere plaats. De acceptatiereview
     demonstreerde dat met een verzonnen Arnhems project onder de gemeentecode
     van 's-Hertogenbosch; de keten gaf exit 0 en EINDOORDEEL PASS.

     Nu kloppen de twee bronnen: 16 tegen 16, nul verschil. Dat is precies het
     moment om de poort te zetten — hij kost niets zolang hij groen is. */
  const geoSlugs = new Set(
    Object.values(projGeo).flatMap((lijst) => (lijst || []).map((x) => x.slug).filter(Boolean))
  );
  for (const sl of geoSlugs) {
    if (!slugs.has(sl)) {
      fouten.push(
        `projecten-geo.json draagt project '${sl}' dat niet in scripts/projecten.json staat [NIEUW — blokkeert]`
      );
    }
  }
  for (const sl of slugs) {
    if (!geoSlugs.has(sl)) {
      fouten.push(
        `scripts/projecten.json draagt project '${sl}' dat in projecten-geo.json geen gemeente heeft [NIEUW — blokkeert]`
      );
    }
  }
  /* En de eigen telling in het bewijsbestand moet kloppen met wat erin staat:
     projecten_totaal werd door geen enkele poort gelezen. */
  const geoTotaal = Object.values(projGeo).reduce((a, l) => a + (l || []).length, 0);
  if (projBewijs.projecten_totaal !== undefined && projBewijs.projecten_totaal !== geoTotaal) {
    fouten.push(
      `projecten-geo.json meldt projecten_totaal=${projBewijs.projecten_totaal} maar per_gemeente telt ${geoTotaal} [NIEUW — blokkeert]`
    );
  }
  if (projecten.length !== geoTotaal) {
    fouten.push(
      `scripts/projecten.json telt ${projecten.length} projecten en projecten-geo.json ${geoTotaal} [NIEUW — blokkeert]`
    );
  }
  for (const r of indexRoutes.filter((x) => !x.bestaand)) {
    const s = htmlVan(r.route);
    if (!s) continue;
    for (const h of alle(/href="\/(project-[a-z0-9-]+)"/gi, s)) {
      if (!slugs.has(h)) fouten.push(`${r.route}: verwijst naar een niet-bestaand project '${h}'`);
    }
  }
  /* Elke projectroute waarnaar een regionale pagina verwijst, moet in die
     gemeente liggen volgens data/bewijs/projecten-geo.json.

     DEZE LUS BEOORDEELDE TOT SEO 3.2 NUL LINKS, EN DE POORT MELDDE PASS.

     De sectie werd gezocht met /<section[^>]*>([\s\S]*?Opgeleverd in[...])<\/section>/i.
     Die regex begint bij de EERSTE <section> van het document en loopt
     non-greedy door tot de eerste </section> ná de eerste treffer op
     "opgeleverd in" — en door de /i-vlag is dat het proza halverwege de
     pagina, niet de kop van de bewijssectie. Gemeten op alle 11
     gemeentepagina's die een projectlink dragen: de oude regex vond 0 van
     de 16 projectlinks (capture ~2,4 kB, beginnend bij de verkeerde sectie
     en met een geneste </section> erin), een anker op id="bewijs" vindt
     alle 16 (capture 0,6-1,2 kB). Een verplichte poort die PASS meldt over
     een controle die hij niet uitvoert, is erger dan geen poort: hij geeft
     dekking die er niet is.

     De bewijssectie draagt id="bewijs" (genereer.mjs). Een anker op een
     id is bovendien niet gevoelig voor de redactionele tekst erin, en dat
     was precies de fout. */
  let beoordeeldeProjectlinks = 0;
  for (const r of indexRoutes.filter((x) => x.subsoort === 'gemeente' || x.subsoort === 'gemeente-familie')) {
    const s = htmlVan(r.route);
    if (!s) continue;
    const hier = new Set((projGeo[r.gemeentecode] || []).map((p) => p.slug));
    const sectie = een(/<section[^>]*\bid="bewijs"[^>]*>([\s\S]*?)<\/section>/i, s) || '';
    for (const h of alle(/href="\/(project-[a-z0-9-]+)"/gi, sectie)) {
      beoordeeldeProjectlinks += 1;
      if (!hier.has(h)) fouten.push(`${r.route}: noemt project '${h}' als lokaal bewijs, maar dat ligt niet in deze gemeente`);
    }
  }
  /* Een lus die niets beoordeelt mag niet als PASS wegkomen. Zodra er een
     gemeentepagina met een projectlink bestaat, MOET deze teller boven nul
     staan; is hij nul, dan is het anker stuk — zoals het drie releases lang
     stuk was zonder dat iemand het zag. */
  const metProjectlink = indexRoutes.filter(
    (x) => (x.subsoort === 'gemeente' || x.subsoort === 'gemeente-familie') && /href="\/project-/.test(htmlVan(x.route) || ''),
  ).length;
  if (metProjectlink > 0 && beoordeeldeProjectlinks === 0) {
    fouten.push(
      `de lokaliteitstoets beoordeelde 0 projectlinks terwijl ${metProjectlink} regionale pagina's er een dragen — het anker op id="bewijs" vindt de bewijssectie niet`,
    );
  }
  return {
    ok: fouten.length === 0,
    meting: `${slugs.size} echte projecten, gekruist met projecten-geo.json (${Object.keys(projGeo).length} gemeenten) · verwijzingen op ${indexRoutes.filter((x) => !x.bestaand).length} nieuwe pagina's · ${beoordeeldeProjectlinks} projectlink(s) op lokaliteit beoordeeld`,
    details: fouten,
  };
});

/* ======================================================= 16 · NIEUWSKANAAL */

/* DE REDACTIENORM STAAT INTERN, NIET IN DE ETALAGE.
   De vier voorwaarden waaronder een bericht verschijnt, stonden tot 6 november
   2026 als zichtbare tekst op /nieuws. Ze zijn verhuisd naar het document
   hieronder; deze poort bewaakt sindsdien twee dingen tegelijk: dat de norm op
   zijn nieuwe plek compleet is, en dat hij niet terugkruipt naar de publieke
   pagina. De markeringen zijn HTML-commentaar in dat document, zodat de toets
   niet op proza hoeft te matchen — de tekst mag scherper, de voorwaarden mogen
   niet stilletjes verdwijnen. Zie data/seo/nieuws-architectuur.json,
   _correctie_op_dit_contract_4. */
const REDACTIENORM_PAD = resolve(wortel, 'intelligence', 'docs', 'REDACTIENORM.md');
const REDACTIENORM_VOORWAARDEN = [
  'VRIJGAVE_DOOR_EEN_MENS',
  'DRAGENDE_BRON',
  'PEILDATUM_PER_CIJFER',
  'GELEEND_ONDERWERP',
];
/* Formuleringen uit het publicatieproces. Ze zijn met opzet lang: losse
   woorden als 'bron' of 'datum' horen juist wél op een nieuwspagina. */
const INTERNE_ZINSNEDEN = [
  'redactioneel vrijgegeven',
  'redactionele staat',
  'proces dat zichzelf publiceert',
  'niet automatisch gevuld',
  'publicatiebesluit',
];

poort('16 Nieuwskanaal', true, () => {
  const fouten = [];
  const advies = [];
  const artikelen = indexRoutes.filter((x) => x.subsoort === 'nieuws');
  const hub = reg.routes.find((r) => r.route === 'nieuws');

  /* De norm moet op zijn interne plek aanwezig en compleet zijn. Dit geldt
     altijd — met of zonder gepubliceerd bericht. */
  let normStaat = 'document ontbreekt';
  if (!existsSync(REDACTIENORM_PAD)) {
    fouten.push(
      'intelligence/docs/REDACTIENORM.md ontbreekt: de redactienorm van het kanaal heeft geen thuisbasis [NIEUW — blokkeert]'
    );
  } else {
    const norm = readFileSync(REDACTIENORM_PAD, 'utf8');
    const ontbreekt = REDACTIENORM_VOORWAARDEN.filter(
      (v) => !new RegExp(`VOORWAARDE:\\s*${v}\\b`).test(norm)
    );
    normStaat = `${REDACTIENORM_VOORWAARDEN.length - ontbreekt.length}/${REDACTIENORM_VOORWAARDEN.length} voorwaarden intern`;
    if (ontbreekt.length) {
      fouten.push(
        `intelligence/docs/REDACTIENORM.md mist voorwaarde(n) ${ontbreekt.join(', ')} [NIEUW — blokkeert]`
      );
    }
  }

  /* Een artikel dat op INDEX staat zonder goedkeuring in het register is de
     ernstigste fout die dit kanaal kan maken. De toestandsmachine hoort dat
     onmogelijk te maken; deze poort controleert of dat ook zo gebleven is. */
  for (const r of artikelen) {
    if (r.redactionele_staat !== 'GOEDGEKEURD') {
      fouten.push(
        `${r.route}: staat op INDEX met redactionele staat '${r.redactionele_staat ?? 'onbekend'}' in plaats van GOEDGEKEURD [NIEUW — blokkeert]`
      );
    }
    const s = htmlVan(r.route);
    if (!s) {
      fouten.push(`${r.route}: INDEX zonder bestand`);
      continue;
    }

    /* Zichtbare publicatiedatum. Het contract eist dat een artikel zijn
       peildatum toont, want een statusclaim veroudert. */
    if (!/data-nieuws-datum/.test(s)) fouten.push(`${r.route}: geen zichtbare publicatiedatum`);

    /* Zichtbare bronnenlijst met raadpleegdatum. */
    const bronSectie = een(/<section\b[^>]*id="bronnen"[^>]*>([\s\S]*?)<\/section>/i, s);
    if (!bronSectie) {
      fouten.push(`${r.route}: geen zichtbare bronnensectie [NIEUW — blokkeert]`);
    } else {
      const links = alle(/<a\b[^>]*href="(https?:[^"]+)"/gi, bronSectie);
      if (!links.length) fouten.push(`${r.route}: bronnensectie zonder externe bron-URL [NIEUW — blokkeert]`);
      if (!/geraadpleegd op \d{4}-\d{2}-\d{2}/.test(tekstVan(bronSectie))) {
        fouten.push(`${r.route}: bronnensectie zonder raadpleegdatum [NIEUW — blokkeert]`);
      }
    }

    /* NewsArticle met datePublished, en de bronnen ook in de structured data.
       Dit is een STRUCTUURtoets op de ruwe blokken, dus geen jsonldKnopen():
       een blok dat niet parseert moet hier óók rood geven, en poort 6 meldt
       de parseerfout zelf. Het blokpatroon is wel het gedeelde LD_BLOK — een
       tweede kopie ervan zou de plek zijn waar een verbetering niet aankomt. */
    const ld = alle(LD_BLOK, s).join(' ');
    if (!/"@type"\s*:\s*"NewsArticle"/.test(ld)) {
      fouten.push(`${r.route}: geen NewsArticle in de JSON-LD [NIEUW — blokkeert]`);
    }
    if (!/"datePublished"/.test(ld)) fouten.push(`${r.route}: NewsArticle zonder datePublished`);
    if (!/"citation"/.test(ld)) advies.push(`${r.route}: NewsArticle zonder citation`);

    /* Zelfverwijzend canoniek. Het contract: een artikel mag NOOIT
       canonicaliseren naar zijn onderwerp-eigenaar. */
    const canon = een(/<link rel="canonical" href="([^"]+)"/i, s);
    if (canon !== url(r.route)) {
      fouten.push(`${r.route}: canonical is '${canon}' in plaats van zichzelf [NIEUW — blokkeert]`);
    }

    /* Het artikel moet naar zijn onderwerp-eigenaar linken: het leent die
       intentie en hoort de lezer er heen te sturen. */
    const eigenaar = String(r.bezit || '').replace(/^leent van \/?/, '');
    if (eigenaar && !new RegExp(`href="/${eigenaar}"`).test(s)) {
      fouten.push(`${r.route}: linkt niet naar zijn onderwerp-eigenaar '${eigenaar}'`);
    }
  }

  /* De hub en de navigatie moeten met elkaar in de pas lopen. */
  if (hub && hub.staat === 'INDEX') {
    /* Release 3.3: een hub zonder artikelen mag op INDEX staan, maar ALLEEN
       met een expliciete vrijgave in publicatiebesluit.json. Zonder die
       handtekening is een lege INDEX-hub nog steeds een fout — dan is hij
       namelijk per ongeluk ontstaan. Zie data/seo/nieuws-architectuur.json,
       _correctie_op_dit_contract_3. */
    const vrijgegevenLeeg = Boolean(besluit.vrijgegeven && besluit.vrijgegeven.nieuws);
    if (!artikelen.length && !vrijgegevenLeeg) {
      fouten.push(
        'de hub /nieuws staat op INDEX zonder gepubliceerd artikel en zonder vrijgave in publicatiebesluit.json [NIEUW — blokkeert]'
      );
    }
    const h = htmlVan('nieuws');
    if (!h) {
      fouten.push('de hub /nieuws staat op INDEX zonder bestand [NIEUW — blokkeert]');
    } else {
      for (const r of artikelen) {
        if (!new RegExp(`href="/${r.route}"`).test(h)) {
          fouten.push(`de hub linkt niet naar '${r.route}'`);
        }
      }

      /* DE PUBLIEKE PAGINA TOONT GEEN INTERNE WERKING.
         Tot 6 november 2026 stond de redactienorm — vrijgave door een mens,
         dragende bron, peildatum per cijfer, geleend onderwerp — als zichtbare
         tekst op /nieuws. Dat is interne werking in de etalage. De norm is
         verhuisd naar intelligence/docs/REDACTIENORM.md (hierboven getoetst)
         en mag hier niet terugkomen. De zinsneden hieronder zijn met opzet
         specifiek: het zijn formuleringen uit het publicatieproces, niet
         woorden die in een gewoon bericht over de energiemarkt voorkomen. */
      const etalage = tekstVan(mainVan(h)).toLowerCase();
      for (const zin of INTERNE_ZINSNEDEN) {
        if (etalage.includes(zin)) {
          fouten.push(`de hub /nieuws toont interne werking in de publieke tekst: '${zin}' [NIEUW — blokkeert]`);
        }
      }

      /* De lege staat mag geen restpagina zijn. Deze drie toetsen zijn er
         zodat 'leeg' niet stilletjes 'kapot' of 'misleidend' gaat betekenen:
         de publieke onderwerpenindeling moet er staan, de pagina moet de lezer
         ergens heen sturen, en hij mag geen bericht suggereren dat er niet is.

         DE UITGANGENTELLING IS AANGESCHERPT. Hij las eerder het HELE bestand,
         en daardoor voldeed de noscript-navigatie er in haar eentje al aan —
         een volledig leeggehaalde <main> kwam er ongezien doorheen. Nu telt
         alleen wat in <main> staat, en alleen verschillende bestemmingen. Let
         op de vorm van het patroon: het matcht één padsegment, dus een diepe
         link als /kennis/peak-shaving telt hier NIET in mee. Dat is bewust —
         een lege hub hoort naar hoofdingangen te wijzen. */
      if (!artikelen.length) {
        if (!/id="onderwerpen"/.test(h)) {
          fouten.push(
            'de lege hub /nieuws mist de publieke onderwerpenindeling (sectie id="onderwerpen") [NIEUW — blokkeert]'
          );
        }
        const uitgangen = [...new Set(alle(/href="\/([a-z0-9-]+)"/gi, mainVan(h)))].filter((p) => p !== 'nieuws');
        if (uitgangen.length < 2) {
          fouten.push(
            `de lege hub /nieuws heeft ${uitgangen.length} interne uitgang(en) in <main>; een lege overzichtspagina moet de lezer ergens heen sturen [NIEUW — blokkeert]`
          );
        }
        if (/data-nieuws-datum/.test(h)) {
          fouten.push('de lege hub /nieuws toont een berichtdatum terwijl er geen bericht is [NIEUW — blokkeert]');
        }
      }
    }
    /* De zichtbare navigatie komt uit vibe/chrome.js en die kan het register
       niet lezen. Staat de hub op INDEX, dan hoort de link daar met de hand
       bij te komen — anders is het kanaal alleen voor crawlers bereikbaar en
       niet voor bezoekers. */
    const chrome = resolve(wortel, 'vibe', 'chrome.js');
    if (existsSync(chrome)) {
      /* TWEE DINGEN DIE DEZE TOETS EERDER FOUT DEED.

         1 · HIJ LAS ZIJN EIGEN PATROON IN COMMENTAAR. De oude regex was
             /href="\/nieuws"|'\/nieuws'/ over het RUWE bestand. Een
             commentaarregel die uitlegt dat deze poort op de string '/nieuws'
             toetst, voldeed daarmee zelf aan de toets. Gemeten met het
             vijandige scenario 'de zichtbare /nieuws-link verdwijnt uit
             chrome.js': beide echte links weg, poort 16 bleef GROEN.
             Commentaar wordt daarom eerst weggeknipt.

         2 · HIJ NAM GENOEGEN MET EEN VAN DE TWEE. chrome.js draagt de link op
             twee plekken — de lijst die het MOBIELE menu voedt, en de
             hardgecodeerde FOOTERKOLOM. Eén regex die 'ergens een /nieuws'
             accepteert, keurt dus ook een menu goed waarin de link op mobiel
             of in de footer ontbreekt. Beide worden nu apart geëist. */
      const bron = readFileSync(chrome, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/^[ \t]*\/\/.*$/gm, ' ');
      if (!/\[\s*'nieuws'\s*,/.test(bron)) {
        fouten.push(
          'vibe/chrome.js: het mobiele menu mist het /nieuws-item terwijl de hub op INDEX staat [NIEUW — blokkeert]'
        );
      }
      if (!/href="\/nieuws"/.test(bron)) {
        fouten.push(
          'vibe/chrome.js: de footerkolom mist de /nieuws-link terwijl de hub op INDEX staat [NIEUW — blokkeert]'
        );
      }
    }
  } else if (hub) {
    /* PENDING hub: dan mag niets ernaar linken. */
    for (const f of htmlBestanden) {
      const s = readFileSync(resolve(wortel, f), 'utf8');
      if (/href="\/nieuws"/.test(s)) fouten.push(`${f}: linkt naar /nieuws terwijl de hub PENDING is [NIEUW — blokkeert]`);
    }
  }

  const blokkerend = fouten.filter((f) => f.includes('[NIEUW'));
  return {
    ok: blokkerend.length === 0,
    meting: `${artikelen.length} gepubliceerd artikel(en) · hub ${hub ? hub.staat : 'niet in register'} · redactienorm: ${normStaat} · ${fouten.length} bevindingen`,
    details: fouten,
    advies,
  };
});

/* ============================================ 17 · SAMENGESTELDE CLAIMS */
/* Twee afzonderlijk juiste getallen kunnen samen een onjuiste bewering
   opleveren, en geen van de zestien bestaande poorten zag dat. Gemeten op
   2026-11-29: /regios beweerde "gerealiseerde projecten in 12 provincies en
   337 gemeenten" terwijl het 16 projecten in 11 gemeenten in 4 provincies
   zijn, en vier provinciepagina's noemden samen 162 gemeenten waar niets is
   opgeleverd. Poort 11 zag het niet (de zinnen verschillen onderling), poort
   12 zag het niet (titels zijn uniek) en de bronpoort zag het niet (de bron
   was correct vermeld). Elke poort toetste VORM; geen enkele toetste of de
   zin iets zegt dat waar is.

   Deze poort toetst twee invarianten die onafhankelijk van de formulering
   gelden:
     (a) een opsomming heeft precies zoveel leden als het getal ervoor zegt;
     (b) de drager kan niet groter zijn dan wat hij draagt — 16 projecten
         kunnen niet in 56 gemeenten liggen.
   Het is een patroonpoort en dus geen volledige dekking; de structurele
   oplossing is FIX-03 (claims met een uitspraak-id). Tot die er is, is dit
   de ratel die deze klasse fout tegenhoudt. */
poort('17 Samengestelde claims: telling tegen opsomming', true, () => {
  const fouten = [];
  const advies = [];
  let getoetst = 0;

  /* De eenheden die als DRAGER kunnen optreden, met hun rangorde. Een
     fijnere eenheid kan niet in minder grove eenheden passen dan er van de
     fijne zijn: projecten ≤ gemeenten is onzin als er 16 projecten en 56
     gemeenten staan, want elk project ligt in precies één gemeente. */
  const DRAGER = /(gemeente|gemeenten|provincie|provincies|bedrijventerrein|bedrijventerreinen)/;
  const GEDRAGEN = /(project|projecten|installatie|installaties|systeem|systemen|locatie|locaties)/;

  /* TWEE patronen, en dat is een reparatie op dit eigen bestand.

     Het eerste patroon eiste 'in <getal> <drager>:' en vond daardoor maar 4
     claims op 431 pagina's. /regios ontsnapte eraan met
     'in 11 gemeenten, verdeeld over 4 provincies: <11 gemeentenamen>' — een
     onjuiste bewering in precies de vorm die de poort hoorde te vangen, want
     tussen 'gemeenten' en de dubbele punt stond nog een tussenzin. De poort
     meldde PASS en de acceptatiereview vond het.

     Patroon B vangt daarom de ALGEMENE vorm: een getal met een drager, daarna
     een dubbele punt met een opsomming, ongeacht wat ertussen staat. Dat
     levert meer treffers en dus meer kans op een valse, maar een poort die de
     echte fout mist is erger dan een poort die soms te veel vraagt. */
  const PATROON = new RegExp(
    String.raw`(\d[\d.]*)\s+${GEDRAGEN.source}\b[^.]{0,80}?\bin\s+(\d[\d.]*)\s+${DRAGER.source}\s*:\s*([^.]{1,4000}?)\.`,
    'gi'
  );
  /* Patroon B zoekt het laatste 'getal + eenheid' VOOR een dubbele punt met
     een opsomming, plus alles wat ertussen staat. Daarmee is de echte fout te
     vangen die patroon A miste: niet een verkeerde telling, maar een
     opsomming die bij een ANDERE eenheid hoort dan de eenheid die er direct
     voor staat. */
  const PATROON_B = new RegExp(
    String.raw`\b(\d[\d.]*)\s+${DRAGER.source}\b([^.:]{0,70}?):\s*([^.]{1,4000}?)\.`,
    'gi'
  );

  for (const r of indexRoutes) {
    const s = htmlVan(r.route);
    if (!s) continue;
    /* Deze strip is bewust anders dan tekstVan(): zij houdt &amp; en de
       apostrof, want die staan in gemeentenamen en in de opsommingen die de
       patronen hieronder lezen. Zij haalt óók elke <script> weg, en daarmee
       de JSON-LD — dezelfde blindheid als in tekstVan(), op de tweede plaats
       in dit bestand. De grafwaarden worden er daarom expliciet bij gezet:
       een telling die niet klopt doet in een acceptedAnswer.text precies
       evenveel schade als in de zichtbare tekst, want Google citeert hem. */
    /* DE ELEMENTGRENS IS EEN SCHEIDING EN GEEN SPATIE, en dat is de tweede
       keer dat dit in dit bestand wordt gerepareerd — poort 10 had het al, om
       dezelfde reden. Gemeten op 7 december 2026 op
       /netbeheerders/enexis: de pagina zegt correct "5 provincies: Drenthe,
       Groningen, Limburg, Noord-Brabant, Overijssel" in één <li>, maar de
       volgende <li>'s werden met een spatie aangeplakt en het patroon las de
       opsomming door tot 15 leden. De bevinding was dus onwaar en de pagina
       klopte.

       Een puntscheiding op elke tag knipt de opsomming af waar het element
       afloopt. Binnen één element verandert niets, dus geen echte bevinding
       verdwijnt — nagemeten: de 10 overige samengestelde claims op de 853
       pagina's blijven onveranderd. */
    const zichtbaar = s
      .replace(/<script[\s\S]*?<\/script>/gi, ' . ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' . ')
      .replace(/<[^>]+>/g, ' . ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&rsquo;|&#39;/g, "'")
      .replace(/\s+/g, ' ');
    const { knopen } = jsonldKnopen(s);
    const tekst = knopen.length ? `${zichtbaar} ${grafTekst(knopen)}` : zichtbaar;

    for (const m of tekst.matchAll(PATROON)) {
      getoetst += 1;
      const nGedragen = Number(m[1].replace(/\./g, ''));
      const nDrager = Number(m[3].replace(/\./g, ''));
      const eenheidGedragen = m[2];
      const eenheidDrager = m[4];
      const leden = m[5]
        .split(/,\s*|\s+en\s+/)
        .map((x) => x.trim())
        .filter(Boolean);

      if (leden.length !== nDrager) {
        fouten.push(
          `${r.route}: zegt '${nDrager} ${eenheidDrager}' maar somt ${leden.length} namen op [NIEUW — blokkeert]`
        );
      }
      if (nDrager > nGedragen) {
        fouten.push(
          `${r.route}: ${nGedragen} ${eenheidGedragen} kunnen niet in ${nDrager} ${eenheidDrager} liggen [NIEUW — blokkeert]`
        );
      }
    }

    /* Patroon B: elke telling met een opsomming erachter, ongeacht de
       tussenzin. Hier is alleen invariant (a) te toetsen — er is geen drager
       om tegen te vergelijken. */
    for (const m of tekst.matchAll(PATROON_B)) {
      const nDrager = Number(m[1].replace(/\./g, ''));
      const eenheid = m[2];
      const tussen = m[3] || '';
      const leden = m[4]
        .split(/,\s*|\s+en\s+/)
        .map((x) => x.trim())
        .filter(Boolean);
      /* Een opsomming van één is vaak een gewone zin en geen lijst; en een
         lijst die met '…' wordt afgebroken is bewust ingekort. */
      if (leden.length <= 1 || /[…]|\.\.\./.test(m[4])) continue;
      getoetst += 1;

      if (leden.length !== nDrager) {
        fouten.push(
          `${r.route}: zegt '${nDrager} ${eenheid}' en somt er ${leden.length} op [NIEUW — blokkeert]`
        );
      }

      /* DE ONDUIDELIJKE BINDING. Staat er tussen de eenheid en de dubbele punt
         nóg een 'getal + eenheid', dan kan een lezer niet zien bij welke van de
         twee de opsomming hoort — en in de gemeten fout hoorde hij bij de
         eerste, niet bij de laatste.

         Gemeten op /regios: 'in 11 gemeenten, verdeeld over 4 provincies:
         <11 gemeentenamen>'. De telling 11 klopte en de lijst had 11 leden, dus
         invariant (a) zag niets. De lijst hoorde alleen bij 'gemeenten' en niet
         bij 'provincies'. Een opsomming hoort direct achter zijn eigen eenheid;
         staat er iets tussen, dan is de zin onduidelijk en daarmee onjuist. */
      const tussenliggend = new RegExp(String.raw`\b\d[\d.]*\s+${DRAGER.source}\b`, 'i');
      if (tussenliggend.test(tussen)) {
        const andere = tussen.match(tussenliggend);
        fouten.push(
          `${r.route}: de opsomming van ${leden.length} namen staat achter '${andere[0].trim()}' ` +
            `maar hoort bij '${nDrager} ${eenheid}' — een lezer kan de binding niet zien [NIEUW — blokkeert]`
        );
      }
    }
  }

  /* Een poort die niets vindt moet dat MELDEN, niet stilzwijgend PASS geven.
     Zonder deze regel is een gebroken patroon niet te onderscheiden van een
     schone site. */
  if (getoetst === 0) {
    advies.push(
      'geen enkele samengestelde claim matchte het patroon — controleer of het patroon de huidige formuleringen nog dekt'
    );
  }

  const blokkerend = fouten.filter((f) => f.includes('[NIEUW'));
  return {
    ok: blokkerend.length === 0,
    meting: `${getoetst} samengestelde claim(s) getoetst op ${indexRoutes.length} pagina's · ${fouten.length} bevindingen`,
    details: fouten,
    advies,
  };
});

/* ========================================== 18 · SJABLOONUNICITEIT */
/* Poort 12 toetst string-identiteit van <title> en <h1>, dus een sjabloon met
   een plaatsnaamslot haalt hem ALTIJD: 'Batterijopslag Vught' is niet gelijk
   aan 'Batterijopslag Waalre'. Bij 431 pagina's meldt hij PASS over 431
   titels die dezelfde zin zijn. Gemeten op 2026-11-29: na normalisatie van de
   plaatsnaam blijven er 90 titelskeletten en 87 H1-skeletten over, en 341
   pagina's delen één titelskelet.

   Deze poort meet dat getal en houdt het als RATEL vast: het mag niet
   slechter worden dan de stand bij invoering. Een absolute eis zou honderden
   bestaande pagina's afkeuren en dan wordt de poort uitgezet — dat is precies
   hoe een kwaliteitspoort zijn waarde verliest. */
poort('18 Sjabloonuniciteit van titel en H1 na normalisatie', true, () => {
  const fouten = [];
  const advies = [];

  /* Normaliseer alles wat per instantie varieert: plaatsnamen, provincie-
     namen, getallen en de scheidingstekens eromheen. Wat overblijft is het
     skelet. Twee pagina's met hetzelfde skelet zijn voor een zoeker dezelfde
     belofte. */
  const plaatsen = new Set();
  for (const g of gemeenten) plaatsen.add(g.naam.toLowerCase());
  for (const p of provincies) plaatsen.add(p.naam.toLowerCase());

  function skelet(t) {
    let x = String(t || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
    /* Langste namen eerst, anders knipt 'Bergen' in 'Bergen op Zoom'. */
    for (const n of [...plaatsen].sort((a, b) => b.length - a.length)) {
      if (n.length < 4) continue;
      x = x.split(n).join('«plaats»');
    }
    return x
      .replace(/\d[\d.,]*/g, '«getal»')
      .replace(/«plaats»(\s*[-–—,|]\s*«plaats»)+/g, '«plaats»')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const perTitelSkelet = new Map();
  const perH1Skelet = new Map();
  let gemeten = 0;

  for (const r of indexRoutes) {
    const s = htmlVan(r.route);
    if (!s) continue;
    gemeten += 1;
    const titel = (een(/<title>([\s\S]*?)<\/title>/i, s) || '').trim();
    const h1 = (een(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i, s) || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (titel) {
      const k = skelet(titel);
      if (!perTitelSkelet.has(k)) perTitelSkelet.set(k, []);
      perTitelSkelet.get(k).push(r.route);
    }
    if (h1) {
      const k = skelet(h1);
      if (!perH1Skelet.has(k)) perH1Skelet.set(k, []);
      perH1Skelet.get(k).push(r.route);
    }
  }

  const grootsteTitel = Math.max(0, ...[...perTitelSkelet.values()].map((v) => v.length));
  const grootsteH1 = Math.max(0, ...[...perH1Skelet.values()].map((v) => v.length));

  /* ==========================================================================
     DE ERKENDE AFWIJKING STAAT IN EEN REGISTER EN NIET MEER ALS GETAL HIER
     --------------------------------------------------------------------------
     HIER STONDEN `MAX_TITEL_SKELETTEN = 339` en `MAX_H1_SKELETTEN = 343`, en
     dat waren TOLERANTIES: de poort blokkeerde alleen wat er bovenuit kwam. Een
     afwijking die alleen niet groter mag worden, is een afwijking die blijft —
     en een getal in een poortbody draagt geen leesdatum en geen termijn, dus
     kon niemand zien wanneer het was gemeten of wanneer het weg hoorde te zijn.

     DRIE REGELS NU, EN DE TWEEDE IS NIEUW:
       OMHOOG MAG NIET        groter dan de erkende stand blokkeert — de oude
                              tolerantie, ongewijzigd.
       OMLAAG MOET VAST       KLEINER dan de erkende stand blokkeert óók, met de
                              nieuwe waarde erbij. Zo kan een verbetering niet
                              stil weglekken en kan deze ratel alleen naar
                              beneden. Dit is wat de constante niet kon.
       DE ERKENNING VERVALT   na `herstel_voor` blokkeert de afwijking alsnog.

     DE DERDE REGEL IS BIJGESCHAKELD EN NIET BEDACHT: het is hetzelfde patroon
     dat `data/seo/vervaldata.json` gebruikt voor verlopen inhoud, met dezelfde
     veldnaam. Een erkenning zonder termijn is een parkeerplaats.

     WAT DEZE POORT NIET OPLOST, en dat hoort hier te staan: de 339 pagina's
     delen hun titelsjabloon nog steeds. Het register noemt onder
     `wat_het_oplossen_werkelijk_vraagt` wat daarvoor nodig is en waarom dat een
     commercieel besluit over de regio-as is en geen poortwijziging.
     ========================================================================== */
  /* DE TWEE SEAMS ZIJN DIE VAN POORT 20, met dezelfde reden en dezelfde vorm:
     zonder een omschakelbaar register en een omschakelbare peildatum is deze
     poort alleen te toetsen door het register in de repository te wijzigen, en
     dan toetst niemand hem. Ontbreekt het register, dan FAALT de poort; is de
     peildatum onleesbaar, idem. Beide staan in de meting, dus een verkeerde
     instelling is zichtbaar in plaats van stil. */
  let erkend = null;
  let registerfout = null;
  try {
    const pad = process.env.SEO_SJABLOONREGISTER
      ? resolve(process.env.SEO_SJABLOONREGISTER)
      : resolve(wortel, 'data', 'seo', 'sjabloonuniciteit.json');
    erkend = JSON.parse(readFileSync(pad, 'utf8')).erkende_afwijking;
  } catch (e) {
    registerfout = String(e.message);
  }

  /* FAAL GESLOTEN. Zonder register is er geen erkende stand, en een poort die
     groen wordt omdat er niets te vergelijken is, is geen poort. */
  if (!erkend) {
    return {
      ok: false,
      meting: `data/seo/sjabloonuniciteit.json ontbreekt of is onleesbaar · ${perTitelSkelet.size} `
        + `titelskeletten en ${perH1Skelet.size} H1-skeletten op ${gemeten} pagina's`,
      details: [registerfout || 'het register draagt geen erkende_afwijking'],
    };
  }

  const ruwPeil = process.env.SEO_SJABLOON_PEILDATUM || null;
  if (ruwPeil && Number.isNaN(new Date(`${ruwPeil}T12:00:00Z`).getTime())) {
    return {
      ok: false,
      meting: 'peildatum onleesbaar',
      details: [`SEO_SJABLOON_PEILDATUM="${ruwPeil}" is geen JJJJ-MM-DD-datum`],
    };
  }
  const peil = ruwPeil ? new Date(`${ruwPeil}T12:00:00Z`) : new Date();
  const herstel = new Date(`${erkend.herstel_voor}T12:00:00Z`);
  const erkenningVerlopen = !Number.isNaN(herstel.getTime()) && peil > herstel;

  const grenzen = [
    { wat: 'titel', gemeten: grootsteTitel, erkendOp: erkend.titel?.grootste_groep, kaart: perTitelSkelet },
    { wat: 'H1', gemeten: grootsteH1, erkendOp: erkend.h1?.grootste_groep, kaart: perH1Skelet },
  ];

  for (const g of grenzen) {
    if (typeof g.erkendOp !== 'number') {
      fouten.push(`het register noemt geen erkende ${g.wat}-stand [NIEUW — blokkeert]`);
      continue;
    }
    const [k, v] = [...g.kaart.entries()].sort((a, b) => b[1].length - a[1].length)[0] || ['', []];
    if (g.gemeten > g.erkendOp) {
      fouten.push(
        `${v.length} pagina's delen het ${g.wat}-skelet '${k}' — de erkende stand is ${g.erkendOp}. `
        + 'De site gaat méér op zichzelf lijken [NIEUW — blokkeert]'
      );
    } else if (g.gemeten < g.erkendOp) {
      /* DE RATEL KLIKT. Een verbetering die niet wordt vastgezet, kan morgen
         ongemerkt terugdraaien binnen de oude, ruimere erkenning. */
      fouten.push(
        `de grootste ${g.wat}-groep is ${g.gemeten} en de erkende stand staat nog op ${g.erkendOp}. `
        + `Doen: zet ${g.gemeten} in data/seo/sjabloonuniciteit.json, zodat de verbetering niet kan `
        + 'terugdraaien [NIEUW — blokkeert]'
      );
    }
  }

  if (erkenningVerlopen) {
    fouten.push(
      `de ERKENNING is op ${erkend.herstel_voor} verlopen en de afwijking staat er nog: de grootste `
      + `titelgroep is ${grootsteTitel} van ${gemeten} pagina's. Doen: neem het besluit over de `
      + 'regio-as dat het register onder wat_het_oplossen_werkelijk_vraagt beschrijft, of verzet de '
      + 'termijn met een reden [NIEUW — blokkeert]'
    );
  }

  for (const [k, v] of [...perTitelSkelet.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 5)) {
    if (v.length > 1) advies.push(`${v.length}× titelskelet '${k.slice(0, 70)}'`);
  }
  /* DE AFWIJKING WORDT GENOEMD OOK ALS ZIJ NIET BLOKKEERT. Groen mag niet
     betekenen dat de bevinding verdwijnt; dat is dezelfde regel als in poort 10
     en poort 20. */
  if (!fouten.length) {
    const dagen = Math.ceil((herstel - peil) / 86400000);
    advies.push(
      `ERKENDE AFWIJKING (§23): ${grootsteTitel} van ${gemeten} pagina's delen één titelskelet en `
      + `${grootsteH1} één H1-skelet. Erkend tot ${erkend.herstel_voor} — over ${dagen} dag(en) `
      + 'blokkeert deze poort. Zie wat_het_oplossen_werkelijk_vraagt in data/seo/sjabloonuniciteit.json'
    );
  }

  const blokkerend = fouten.filter((f) => f.includes('[NIEUW'));
  return {
    ok: blokkerend.length === 0,
    meting:
      `${perTitelSkelet.size} titelskeletten en ${perH1Skelet.size} H1-skeletten op ${gemeten} pagina's · ` +
      `grootste groep ${grootsteTitel} (titel) en ${grootsteH1} (H1) · erkend tot ${erkend.herstel_voor} ` +
      `op ${erkend.titel?.grootste_groep}/${erkend.h1?.grootste_groep}`,
    details: fouten,
    advies,
  };
});

/* ================================= 19 · COMMERCIËLE BELOFTE
   ----------------------------------------------------------------------------
   §22 van de opdracht vraagt bestaande pagina's met commerciële zoekintentie
   inhoudelijk te verbeteren. De harde grens daarbij is niet de lengte van de
   tekst maar de BELOFTE: een pagina mag niet aanbieden wat de conversieweg niet
   kan waarmaken.

   DRIE DINGEN DIE DEZE POORT MEET, en één die hij met opzet NIET meet.

   R1 · EEN KNOP MAG GEEN PRODUCT NOEMEN DAT NERGENS BESTAAT.
        Een conversieknop heeft de vorm "Vraag <een|de> <naam> aan". Die naam
        moet in een van twee bestaande registers staan: PROPOSITIES in
        scripts/seo/lib/conversiepropositie.mjs, of het `cta_label` van een
        rapportagetype met een ACTIEVE vlag in data/seo/vlaggen.json. Staat hij
        in geen van beide, dan is er geen modulelijst, geen datavereistenlijst
        en geen gemeten levering waar de belofte op rust.

        GEMETEN BIJ INVOERING, 3 december 2026: tien knoppen op tien pagina's
        noemden een product dat in geen register stond — "laadanalyse" (2x),
        "laadpleinontwerp", "terreinanalyse", "locatieanalyse",
        "retailanalyse", "opslaganalyse", "dakanalyse",
        "portefeuille-analyse" en "energieprestatie-analyse". Twee ervan
        hoorden bij een rapportagetype waarvan de vlag UIT staat met een
        gemeten reden: bedrijventerreinrapportage (geen veld om een terrein aan
        te duiden) en portefeuillescan (de aanvraagreis verzamelt geen
        objectlijst). Die tien zijn in dezelfde ronde inhoudelijk gecorrigeerd.

   R2 · EEN GENOEMD PRODUCT MAG NIET OP EEN CONTEXTVRIJE BESTEMMING LANDEN.
        Noemt een knop een product bij naam, dan moet zijn bestemming context
        dragen — een querystring met de herkomst en de propositie, zoals
        integreer-conversie.mjs die zet. Een anker op de pagina zelf en een
        boekings-URL zijn uitgezonderd: het eerste is navigatie naar de plek
        waar de belofte staat uitgeschreven, het tweede is een bewuste
        commerciële keuze die integreer-conversie.mjs met reden niet aanraakt.

        GEMETEN BIJ INVOERING: één knop, op /netcongestie — "Vraag een
        netcongestieanalyse aan" naar een kaal /contact.

   R3 · EEN GENOEMD PRODUCT MOET OP DIE PAGINA BEREIKBAAR ZIJN.
        Noemt een pagina een rapportagetype bij naam, dan moet er op diezelfde
        pagina een knop staan die dat type in zijn href meedraagt. Anders staat
        de naam er wel en gaat hij nergens naartoe.

   WAT DEZE POORT NIET MEET, en waarom niet. Dat de landingspagina een belofte
   kan DEGRADEREN staat al als openstaand punt in data/seo/vlaggen.json onder
   `_openstaand.landingspagina_degradeert_de_belofte`, gemeten op 395 knoppen.
   Een poort die een bekend, geregistreerd openstaand punt tot regressie
   promoveert, blokkeert een release om iets wat niemand in deze ronde heeft
   gebroken. Het getal staat daarom als advies in de uitslag.

   GEEN TWEEDE BELEIDSBESTAND. De lijst toegestane namen wordt bij elke run
   opgebouwd uit de twee registers hierboven. Gaat een vlag uit, dan verdwijnt
   de naam hier automatisch en wordt deze poort rood op elke pagina die hem nog
   noemt. Er valt niets te onderhouden en er is niets dat kan verlopen.

   WAT DEZE POORT NIET ZIET, eerlijk benoemd. Hij leest `cta_actueel` uit
   data/seo/paginaclassificatie.json, en `leesPagina()` in classificeer.mjs
   verzamelt daarvoor uitsluitend ankers met de klasse `ve-btn`. Een belofte in
   een INLINE tekstlink (`ve-link`) valt er dus buiten. Gemeten op 3 december
   2026 over alle 448 bestanden: er was precies één zo'n link —
   `systeem-zonnepanelen.html`, "Vraag een dakanalyse aan" naar een kaal
   `contact` — en die is in dezelfde ronde met de hand gecorrigeerd. De grens
   is hier benoemd in plaats van de knopverzameling van de classificatie te
   verbreden: dat veld beschrijft met opzet de CONVERSIEKNOPPEN van een pagina
   en niet elke link erin, en twee definities van "knop" is erger dan één
   bekende blinde hoek.

   WAAROM DEZE POORT OOK ROOD WORDT ALS STAP 9 VAN scripts/seo/bouw.mjs
   OVERGESLAGEN IS, en waarom dat goed is. Zonder de conversie-integratie
   dragen de nationale pagina's de terugvalknop uit hun inhoudsbestand, en die
   wijst naar het historische /contact zonder parameters — R2 dus. De kop van
   bouw.mjs beschrijft precies die run: één ketenrun zonder integratiestap
   haalde 393 aangesloten knoppen weg, gaf exit 0 en meldde er niets over. Dit
   is de poort die dat wel meldt. */
poort('19 Commerciële belofte tegen het productregister', true, () => {
  const fouten = [];
  const advies = [];

  const klass = lees('data', 'seo', 'paginaclassificatie.json');
  const vlaggen = lees('data', 'seo', 'vlaggen.json');
  const toegestaan = toegestaneBeloften(vlaggen);
  const labelType = typePerLabel(vlaggen);

  let beloften = 0;
  let gedegradeerd = 0;
  for (const p of klass.paginas) {
    if (p.indexeerbaar !== true || p.doorverwijzing_naar) continue;
    const uitslag = beoordeelKnoppen(p, { toegestaan, typePerLabel: labelType });
    beloften += uitslag.beloften.length;
    gedegradeerd += uitslag.landing_degradeert;
    for (const b of uitslag.bevindingen) {
      fouten.push(`${b.regel} ${b.url}: ${b.knop ? `knop "${b.knop}" ` : ''}${b.reden} [NIEUW — blokkeert]`);
    }
  }

  advies.push(
    `${gedegradeerd} knop(pen) dragen een rapportagetype naar een propositie die dat type niet bij naam noemt `
    + '— bekend openstaand punt, zie _openstaand.landingspagina_degradeert_de_belofte in data/seo/vlaggen.json'
  );

  const blokkerend = fouten.filter((f) => f.includes('[NIEUW'));
  return {
    ok: blokkerend.length === 0,
    meting:
      `${beloften} belofteknop(pen) getoetst tegen ${toegestaan.size} geregistreerde productnamen `
      + `(${Object.keys(PROPOSITIES).length} proposities + ${labelType.size} actieve rapportagetypen) · `
      + `${blokkerend.length} blokkerend`,
    details: fouten,
    advies,
  };
});

/* ============================================================== rapport */
/* ================================= 20 · ACTUALITEIT VAN TIJDGEBONDEN INHOUD
   ----------------------------------------------------------------------------
   §22 van de opdracht vraagt ACTUALITEIT. Er was geen enkel mechanisme dat
   verlopen inhoud rood maakte: geen veld dat verval definieert en geen poort
   die erop toetst. `grep` op geldig_tot, vervalt en verloopt gaf in scripts/seo/
   en in het inhoudsschema nul treffers.

   WAT ER DOOR DAT GAT HEEN KWAM, zelf nagemeten op 4 december 2026: /subsidies
   presenteerde VIJF verlopen loketdata in de tegenwoordige of toekomende tijd —
   Flex-e "het loket sluit 15 oktober 2026" (twee formuleringen), DUMAVA "open
   tot 16 oktober 2026", SDE++ "opent 27 oktober 2026" en "sluit 26 november
   2026". Een bezoeker leest daar in december een mogelijkheid die er niet is.

   DE POORT MEET DE HTML EN NIET HET REGISTER. Dat onderscheid is de hele
   constructie. De detector hieronder loopt over alle 448 bestaande pagina's en
   zoekt een WERKWOORD in de tegenwoordige of toekomende tijd met een
   Nederlandse datum erachter. Het register `data/seo/vervaldata.json` zegt
   uitsluitend of zo'n uitspraak IS AANGEMELD en of hij als verlopen is erkend;
   de DATUM wordt uit de zin op de pagina gelezen en niet uit het register. Twee
   plekken met dezelfde datum lopen op een dag uit elkaar.

   DRIE BLOKKERENDE BEVINDINGEN, EN ÉÉN DIE NIET BLOKKEERT

     B1 een gedetecteerde uitspraak die NIET is aangemeld. Wie een datum op de
        site zet, meldt hem aan; anders groeit er stilletjes nieuwe
        tijdgebonden inhoud buiten dit mechanisme om.
     B2 een aangemelde uitspraak die NIET MEER op haar pagina staat. Dan
        bewaakt het register een zin die niet bestaat, en dat is de vorm waarin
        dit soort registers decoratie worden.
     B3 een VERLOPEN uitspraak die niet als verlopen is erkend, OF waarvan de
        erkenning zelf is verlopen (`herstel_voor` is voorbij).

     A1 een verlopen uitspraak MET een geldige erkenning. Die wordt bij naam
        genoemd en blokkeert niet.

   WAAROM A1 BESTAAT, en dat is een keuze die hier hoort te staan. De inhoud van
   subsidies.html is niet herstelbaar binnen het eigendom waarin deze poort is
   gebouwd. Een verplichte poort die rood blijft tot een ánder bestand wordt
   aangepast, blokkeert elke release en wordt dan uitgezet — en een uitgezette
   poort bewaakt niets. Dit is hetzelfde patroon dat poort 10 gebruikt met
   "[stond er al vóór deze release]". Het verschil met wegkijken is de
   `herstel_voor`-datum: daarna blokkeert de bevinding alsnog, dus de erkenning
   kan niet verrotten.

   WAT DEZE POORT NIET MEET, eerlijk benoemd. Hij ziet geen uitspraak zonder
   datum ("op dit moment nog open"), geen bedrag dat is gewijzigd en geen
   voorwaarde die is herzien. Hij ziet een DATUM in een vooruitkijkende zin, en
   dat is de categorie die aantoonbaar was verlopen.
   ========================================================================== */
/* Hoeveel dagen vóór het verval deze poort gaat waarschuwen. Dertig en niet
   zeven: een inhoudswijziging vraagt een bron opnieuw lezen, en dat is geen
   handeling van een ochtend. */
const VERVAL_WAARSCHUWING_DAGEN = 30;

const VERVAL_MAANDEN = Object.freeze({
  januari: 0, februari: 1, maart: 2, april: 3, mei: 4, juni: 5,
  juli: 6, augustus: 7, september: 8, oktober: 9, november: 10, december: 11,
});

/* DE WERKWOORDEN DIE VOORUITKIJKEN. "gesloten op 1 oktober 2026" staat er met
   opzet NIET bij: dat is de verleden tijd en dus juist de vorm die WEL klopt.
   "gecontroleerd op 10 oktober 2026" ook niet — dat is een leesdatum en geen
   geldigheidsclaim. Precies dat onderscheid is wat deze poort moet maken, want
   anders meldt hij elke bronregel op de site als verlopen inhoud. */
const VERVAL_PATROON = new RegExp(
  '\\b(open tot|openstelling tot|geldig tot|aanvragen tot|aanvragen kan tot'
  + '|sluit op|sluit|opent op|opent|loopt tot|loopt af op)\\s+'
  + `(\\d{1,2})\\s+(${Object.keys(VERVAL_MAANDEN).join('|')})\\s+(\\d{4})`,
  'gi',
);

poort('20 Actualiteit van tijdgebonden inhoud', true, () => {
  const fouten = [];
  const advies = [];

  /* DE PEILDATUM STAAT IN DE METING. Een poort die met een datum rekent en niet
     zegt met welke, is niet na te lopen; en een overschrijfbare peildatum die
     in de uitslag staat, is geen sluipweg maar een zichtbare keuze. Een
     onleesbare waarde laat de poort FALEN in plaats van terugvallen op vandaag:
     stil terugvallen zou van een typefout een groene poort maken. */
  const ruwePeildatum = process.env.SEO_VERVAL_PEILDATUM || null;
  let peildatum = new Date();
  if (ruwePeildatum) {
    const d = new Date(`${ruwePeildatum}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) {
      return {
        ok: false,
        meting: 'peildatum onleesbaar',
        details: [`SEO_VERVAL_PEILDATUM="${ruwePeildatum}" is geen JJJJ-MM-DD-datum`],
      };
    }
    peildatum = d;
  }
  const peil = peildatum.toISOString().slice(0, 10);

  const registerpad = process.env.SEO_VERVALREGISTER
    ? resolve(process.env.SEO_VERVALREGISTER)
    : resolve(wortel, 'data', 'seo', 'vervaldata.json');
  /* FAIL CLOSED. Ontbreekt het register, dan is er geen grond om een uitspraak
     aangemeld te noemen, en dan hoort deze poort te falen in plaats van groen
     te worden omdat er niets te vergelijken is. */
  if (!existsSync(registerpad)) {
    return {
      ok: false,
      meting: `vervaldataregister ontbreekt · peildatum ${peil}`,
      details: [`${registerpad} bestaat niet; zonder register kan geen uitspraak als aangemeld gelden`],
    };
  }
  let reg20;
  try { reg20 = JSON.parse(readFileSync(registerpad, 'utf8')); } catch (e) {
    return { ok: false, meting: 'vervaldataregister onleesbaar', details: [String(e.message)] };
  }
  const aangemeld = new Map();
  for (const u of Array.isArray(reg20.uitspraken) ? reg20.uitspraken : []) {
    aangemeld.set(`${u.route ?? ''}::${String(u.uitspraak ?? '').toLowerCase()}`, u);
  }

  /* ÉÉN BEVINDING PER VERSCHILLENDE UITSPRAAK, met het aantal voorkomens erbij.
     Dezelfde zin staat op /subsidies drie keer — in de tabel, in de lopende
     tekst en in de FAQ — en drie identieke regels in de uitslag maken de
     uitslag onleesbaar. Het AANTAL reist mee, want dat zegt hoeveel plekken er
     moeten worden herschreven. */
  const perUitspraak = new Map();
  const teToetsen = [...indexRoutes, ...noindexRoutes];
  let gemeten = 0;
  let treffers = 0;
  /* DE PROEFPAGINA. `SEO_VERVAL_PROEF` wijst naar een JSON-lijst
     [{route, html}] die NAAST de echte pagina's wordt gelezen. Dat is een seam
     voor scripts/seo/test/actualiteitspoort.test.mjs en niets anders: die toetsen
     hingen aan de vraag of er TOEVALLIG een tijdgebonden zin op de site stond,
     en vielen dus om op de dag dat de inhoud werd bijgewerkt (gemeten 16
     december 2026: de laatste, SPRILA, ging naar een tijdloze formulering).
     De seam staat altijd in de meting, dus een gezette waarde is zichtbaar. */
  const proefPad = process.env.SEO_VERVAL_PROEF || null;
  const proef = proefPad ? JSON.parse(readFileSync(resolve(proefPad), 'utf8')) : [];
  const proefHtml = new Map(proef.map((x) => [x.route, x.html]));
  for (const r of [...teToetsen, ...proef.map((x) => ({ route: x.route }))]) {
    const isProef = proefHtml.has(r.route);
    const s = isProef ? proefHtml.get(r.route) : htmlVan(r.route);
    if (!s) continue;
    /* De proefpagina telt niet mee als gelezen pagina: dat getal moet gelijk
       blijven aan de bestanden van de site (zie de toets op poort 20). */
    if (!isProef) gemeten += 1;
    /* DE ZICHTBARE TEKST, inclusief wat buiten <main> staat: een loketdatum in
       een FAQ-blok of in een samenvatting onderaan is voor de bezoeker even
       waar als een in de hoofdtekst. */
    const t = tekstVan(s);
    for (const m of t.matchAll(VERVAL_PATROON)) {
      treffers += 1;
      const uitspraak = m[0].replace(/\s+/g, ' ').toLowerCase();
      const sleutel = `${r.route}::${uitspraak}`;
      const eerder = perUitspraak.get(sleutel);
      if (eerder) { eerder.voorkomens += 1; continue; }
      perUitspraak.set(sleutel, {
        route: r.route,
        letterlijk: m[0],
        /* DE DATUM UIT DE ZIN. `Date.UTC` met 12:00 zodat geen enkele tijdzone
           de dag kan verschuiven; een poort die om middernacht een andere
           uitslag geeft, is niet na te lopen. */
        datum: new Date(Date.UTC(Number(m[4]), VERVAL_MAANDEN[m[3].toLowerCase()], Number(m[2]), 12)),
        voorkomens: 1,
      });
    }
  }

  let verlopen = 0;
  let erkendVerlopen = 0;
  for (const [sleutel, v] of perUitspraak) {
    const waar = v.route || '(home)';
    const hoeveel = v.voorkomens === 1 ? '' : ` (${v.voorkomens}x op deze pagina)`;
    const u = aangemeld.get(sleutel);
    if (!u) {
      /* B1 — niet aangemeld. */
      fouten.push(
        `${waar}: de uitspraak "${v.letterlijk}"${hoeveel} noemt een datum in de tegenwoordige of `
        + 'toekomende tijd en staat NIET in data/seo/vervaldata.json [NIEUW — blokkeert]',
      );
      continue;
    }
    const isVerlopen = v.datum.getTime() < peildatum.getTime();
    const erkend = u.erkend_verlopen || null;

    if (!isVerlopen) {
      if (erkend) {
        advies.push(
          `${waar}: "${v.letterlijk}" is NIET verlopen maar staat wel als erkend_verlopen. `
          + 'Doen: haal die erkenning weg; een erkenning voor iets wat klopt, maakt de lijst onleesbaar.',
        );
      }
      /* WAARSCHUWEN VÓÓR BLOKKEREN, en dat is geen vriendelijkheid maar een
         eis aan een poort die met een datum rekent. Zonder deze regel wordt
         deze poort op een willekeurige ochtend ROOD zonder dat iemand het zag
         aankomen, en een poort die onverwacht een release blokkeert, wordt
         uitgezet. GEMETEN op 4 december 2026: SPRILA "open tot 18 december
         2026" is over 14 dagen verlopen, en dat is precies het geval waarvoor
         deze regel bestaat. */
      const dagenTot = Math.round((v.datum.getTime() - peildatum.getTime()) / 86400000);
      if (dagenTot <= VERVAL_WAARSCHUWING_DAGEN) {
        advies.push(
          `${waar}: "${v.letterlijk}"${hoeveel} verloopt over ${dagenTot} dag(en) — `
          + `${u.onderwerp || 'geen onderwerp'}. Doen: werk de inhoud bij vóór `
          + `${v.datum.toISOString().slice(0, 10)}, want daarna BLOKKEERT deze poort tenzij de `
          + `uitspraak als verlopen wordt erkend. Bron: ${u.bron || 'geen bron in het register'}`,
        );
      }
      continue;
    }

    verlopen += 1;
    if (!erkend) {
      /* B3a — verlopen en niet erkend. */
      fouten.push(
        `${waar}: "${v.letterlijk}"${hoeveel} is VERLOPEN (${v.datum.toISOString().slice(0, 10)} ligt `
        + `voor peildatum ${peil}) en is niet als verlopen erkend [NIEUW — blokkeert]`,
      );
      continue;
    }
    const herstelVoor = erkend.herstel_voor ? new Date(`${erkend.herstel_voor}T12:00:00Z`) : null;
    if (!herstelVoor || Number.isNaN(herstelVoor.getTime())) {
      fouten.push(
        `${waar}: "${v.letterlijk}" is erkend verlopen maar de erkenning draagt geen geldige `
        + 'herstel_voor-datum. Doen: zet een datum; een erkenning zonder termijn is een parkeerplaats '
        + '[NIEUW — blokkeert]',
      );
      continue;
    }
    if (herstelVoor.getTime() < peildatum.getTime()) {
      /* B3b — de erkenning zelf is verlopen. */
      fouten.push(
        `${waar}: "${v.letterlijk}" is verlopen en de ERKENNING is op ${erkend.herstel_voor} `
        + `afgelopen (peildatum ${peil}). Doen: herstel de inhoud of verantwoord een nieuwe termijn `
        + '[NIEUW — blokkeert]',
      );
      continue;
    }
    /* A1 — bekend, erkend, binnen de termijn. */
    erkendVerlopen += 1;
    const dagen = Math.round((herstelVoor.getTime() - peildatum.getTime()) / 86400000);
    advies.push(
      `${waar}: "${v.letterlijk}"${hoeveel} is VERLOPEN — ${u.onderwerp || 'geen onderwerp'} `
      + `[stond er al vóór deze release; erkend op ${erkend.op}, blokkeert vanaf `
      + `${erkend.herstel_voor}, over ${dagen} dag(en)]`,
    );
  }
  const gezien = perUitspraak;

  /* B2 — het register bewaakt een zin die niet (meer) op de pagina staat. Dit is
     de regel die voorkomt dat het register decoratie wordt: zonder haar zou een
     aanmelding blijven staan nadat de zin is herschreven, en dan houdt de poort
     een bewaking in de lucht die niets raakt. */
  for (const [sleutel, u] of aangemeld) {
    if (gezien.has(sleutel)) continue;
    fouten.push(
      `data/seo/vervaldata.json meldt "${u.uitspraak}" aan op route "${u.route}", maar die uitspraak `
      + 'staat daar niet (meer). Doen: haal de aanmelding weg, of herstel de verwijzing '
      + '[NIEUW — blokkeert]',
    );
  }

  return {
    ok: fouten.length === 0,
    meting:
      `${gemeten} pagina's gelezen · ${treffers} tijdgebonden uitspraak(en) · ${gezien.size} verschillend · `
      + `${verlopen} verlopen (${erkendVerlopen} erkend) · ${aangemeld.size} aangemeld · peildatum ${peil}`
      + (proefPad ? ` · PROEFPAGINA ${proef.length} (SEO_VERVAL_PROEF)` : ''),
    details: fouten,
    advies,
  };
});

/* ============================================================================
   DE UITVOER STAAT ACHTER EEN ARGV-GRENDEL
   ----------------------------------------------------------------------------
   `node scripts/seo/audit.mjs` doet precies wat het altijd deed: twintig
   poorten, dezelfde tabel, dezelfde afsluitregel, exitcode 0 of 1. Wie dit
   bestand IMPORTEERT krijgt de definities en draait niets — zonder deze grendel
   zou een import de hele site auditten en daarna het proces afsluiten.

   `scripts/seo/bouw.mjs` start deze poort als SUBPROCES (`execFileSync('node',
   [...])`, stap 12), dus die weg loopt langs `process.argv[1]` en blijft
   ongewijzigd. Dat is nagemeten en niet aangenomen.
   ========================================================================== */
function rapporteer() {
  const uitslagen = draaiPoorten();
  const breedte = 52;
  console.log('');
  console.log('VIBE ENERGY — SEO/GEO-POORT');
  console.log('='.repeat(96));
  console.log(`${'poort'.padEnd(breedte)} ${'uitslag'.padEnd(8)} meting`);
  console.log('-'.repeat(96));
  let gefaald = 0;
  for (const p of uitslagen) {
    const uitslag = p.ok ? 'PASS' : 'FAIL';
    if (!p.ok && p.verplicht) gefaald += 1;
    console.log(`${p.naam.padEnd(breedte)} ${uitslag.padEnd(8)} ${p.meting}`);
  }
  console.log('-'.repeat(96));

  /* Ook een poort die PASS geeft kan bevindingen hebben die niet blokkeren —
     bijvoorbeeld een verboden claim die al vóór deze release op de site stond.
     Die worden hier altijd getoond; stilzwijgend doorlaten zou de poort een
     vals gevoel van schoon geven. */
  for (const p of uitslagen) {
    if (p.ok && !(p.advies || []).length && !(p.details || []).length) continue;
    console.log('');
    console.log(`### ${p.naam} — ${p.ok ? 'PASS met opmerkingen' : 'FAIL'}`);
    const d = p.details || [];
    for (const x of d.slice(0, 40)) console.log(`  · ${x}`);
    if (d.length > 40) console.log(`  · ... en nog ${d.length - 40} regels`);
    for (const x of (p.advies || []).slice(0, 15)) console.log(`  [advies] ${x}`);
    if ((p.advies || []).length > 15) console.log(`  [advies] ... en nog ${p.advies.length - 15} regels`);
  }

  console.log('');
  console.log(`EINDOORDEEL POORT = ${gefaald === 0 ? 'PASS' : `FAIL (${gefaald} verplichte poorten)`}`);
  return gefaald;
}

/* ============================================================================
   DE GRENDEL VERGELEEK TWEE PADEN DIE NOOIT GELIJK KONDEN ZIJN
   ----------------------------------------------------------------------------
   Hier stond `resolve(process.argv[1]) === fileURLToPath(import.meta.url)`.
   `resolve()` normaliseert wél `..` en `.` maar volgt GEEN symlinks;
   `import.meta.url` draagt het pad dat de modulelader heeft gebruikt, en dat IS
   het opgeloste pad. Zodra ook maar één schakel in het pad een symlink is,
   lopen die twee uiteen, draait geen enkele poort, komt er geen tabel en geeft
   het script exit 0. Een poort die zwijgend groen is.

   GEMETEN, EN DIT IS GEEN THEORIE. `mkdtempSync(tmpdir())` geeft op macOS
   `/var/folders/...`, en `/var` is een symlink naar `/private/var`:

     argv1          /var/folders/.../audit.mjs
     resolve(argv1) /var/folders/.../audit.mjs
     meta.url pad   /private/var/folders/.../audit.mjs   → niet gelijk

   `scripts/seo/qa-vijandig.mjs` draait elk scenario in precies zo'n map.
   Zeventien scenario's lazen daardoor een LEGE auditregel en meldden "poort N
   bleef GROEN terwijl het defect erin zat" — een onwaar gebrek over poort N,
   terwijl het gebrek hier zat. De uitslag 3 van 21 is volledig hierdoor
   verklaard; na deze reparatie vangt elk van de zeventien zijn defect.

   DE OPLOSSING VERGELIJKT TWEE OPGELOSTE PADEN. `realpathSync` aan beide
   kanten, en in een try: een pad dat niet bestaat is geen hoofdmodule. De eis
   zelf verandert niet — importeren draait nog steeds niets, `node audit.mjs`
   draait nog steeds alles — alleen de vergelijking is nu waar wanneer zij waar
   hoort te zijn.
   ========================================================================== */
function isHoofdmodule() {
  if (!process.argv[1]) return false;
  const echt = (p) => {
    try { return realpathSync(p); } catch { return null; }
  };
  const start = echt(resolve(process.argv[1]));
  const dit = echt(fileURLToPath(import.meta.url));
  return start !== null && start === dit;
}

if (isHoofdmodule()) {
  process.exit(rapporteer() === 0 ? 0 : 1);
}
