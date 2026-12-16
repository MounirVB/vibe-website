/* ============================================================================
   VIBE ENERGY — PAGINASJABLOON
   ----------------------------------------------------------------------------
   Het skelet dat elke gegenereerde pagina deelt. Volgt letterlijk de kop van
   de bestaande pagina's (consent voor GTM, Clarity daarna, dan de meta's,
   dan tokens.css en vibe.css, chrome.js met defer), met drie verschillen die
   bewust zijn:

   1 · ROOT-RELATIEVE PADEN. De bestaande pagina's staan allemaal in de wortel
       en gebruiken `vibe/vibe.css`. Een gegenereerde pagina kan drie mappen
       diep liggen; daar lost dat fout op. Alles begint hier met /.

   2 · EEN SEO-FOUNDATION-BLOK MET JSON-LD. Op de bestaande site draagt alleen
       index.html dat blok (gemeten: 1 van 51 bestanden). Elke gegenereerde
       pagina krijgt canonical, og:*, twitter:* en één @graph.

   3 · EEN STATISCH KRUIMELPAD IN <main>. De header en footer komen uit
       chrome.js en zijn dus pas na JavaScript zichtbaar. Bing en de meeste
       AI-crawlers voeren geen JavaScript uit. Het kruimelpad en de
       verwante-linkblokken staan daarom als echte HTML in de pagina.
   ============================================================================ */
import { HOST, href, url } from './paden.mjs';
import { graaf, kruimelpad, organisatie, website, webpagina } from './schema.mjs';

export const GTM_ID = 'GTM-KM2V7VQ3';

/* ============================================================================
   DEELAFBEELDING (og:image) — SEO-controle 16 december 2026
   ----------------------------------------------------------------------------
   Gemeten: 2.283 van de 2.314 sitemappagina's droegen GEEN og:image, terwijl
   elke pagina wel `twitter:card=summary_large_image` zette. Een gedeelde link
   op LinkedIn, WhatsApp of Teams kreeg daardoor geen beeld, en een
   large-image-kaart zonder beeld is een tegenstrijdige uitspraak.

   Een pagina die zelf een beeld opgeeft (o.ogBeeld) houdt dat. De rest krijgt
   een vast beeld per paginafamilie uit assets/og/, op 1200x630 — de maat die
   Open Graph en X zonder bijsnijden tonen. Vaste bestanden, geen afleiding uit
   de inhoud: de uitvoer blijft reproduceerbaar.
   ============================================================================ */
const OG_FAMILIE = [
  [/^(bedrijventerreinen|regios|sectoren|toepassingen|netbeheerders|transportvormen|verplichtingen)(\/|$)/, 'bedrijventerrein'],
  [/^kennis(\/|$)/, 'kennis'],
  [/^subsidies(\/|$)/, 'subsidies'],
];
export function standaardOgBeeld(route = '') {
  const r = String(route).replace(/^\/+/, '');
  const hit = OG_FAMILIE.find(([re]) => re.test(r));
  return `${HOST}/assets/og/${hit ? hit[1] : 'algemeen'}.jpg`;
}

/* ============================================================================
   TITEL EN DESCRIPTION OP MAAT — SEO-controle 16 december 2026
   ----------------------------------------------------------------------------
   Gemeten: zestien pSEO-titels werden met `.slice(0, 70)` midden in een woord
   afgekapt ("…3 criteria uit de regeling z", "…Noord-Braban", "status V").
   Google toont rond 60 tot 65 tekens; daarboven kapt het zelf af.

   De volgorde is dezelfde als bij terreinTitel(): eerst valt de merkstaart
   weg, want die onderscheidt niets. Past het dan nog niet, dan blijft het deel
   vóór de eerste dubbele punt staan als dat zelfstandig genoeg is (minstens
   25 tekens), met de merkstaart erachter als die past. Pas als laatste wordt
   op een woordgrens gekort, met een ellips — nooit midden in een woord.
   ============================================================================ */
export const TITEL_MAX = 65;
export const BESCHRIJVING_MAX = 158;
const MERK = ' | Vibe Energy';

function kortOpWoord(tekst, max) {
  if (tekst.length <= max) return tekst;
  const gesneden = tekst.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[\s,;:·—–-]+$/, '');
  return `${gesneden || tekst.slice(0, max - 1)}…`;
}

export function titelOpMaat(titel, max = TITEL_MAX) {
  const t = String(titel || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const kaal = t.endsWith(MERK) ? t.slice(0, -MERK.length) : t;
  if (kaal.length <= max) return kaal;
  const kop = kaal.split(': ')[0];
  if (kop !== kaal && kop.length >= 25) {
    if (kop.length + MERK.length <= max) return kop + MERK;
    if (kop.length <= max) return kop;
  }
  return kortOpWoord(kaal, max);
}

export function beschrijvingOpMaat(tekst, max = BESCHRIJVING_MAX) {
  return kortOpWoord(String(tekst || '').replace(/\s+/g, ' ').trim(), max);
}

export function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function ic(naam) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ve-i-${naam}"/></svg>`;
}

/* De navigatie in <noscript>, identiek aan wat de bestaande pagina's dragen
   maar met root-relatieve paden. Dit is de crawlbare hoofdnavigatie zolang
   chrome.js niet heeft gedraaid. */
export const NOSCRIPT_NAV = [
  ['/', 'Home'],
  ['/netcongestie', 'Netcongestie'],
  ['/systeem-energieopslag', 'Energieopslag'],
  ['/systeem-zonnepanelen', 'Zonne-energie'],
  ['/systeem-laadpalen', 'Laadinfrastructuur'],
  ['/laadplein', 'Laadplein'],
  ['/vibe-control', 'VIBE.CONTROL'],
  ['/microgrids', 'Microgrids'],
  ['/energy-hubs', 'Energy Hubs'],
  ['/sectoren', 'Sectoren'],
  ['/toepassingen', 'Toepassingen'],
  ['/kennis', 'Kennisbank'],
  /* Voorwaardelijk: het nieuwskanaal staat alleen in de navigatie als de hub
     ook echt op INDEX staat. Zonder deze voorwaarde zou elke pagina naar een
     PENDING-route linken zodra er even geen goedgekeurd artikel is — een 404
     voor de bezoeker en een bevinding in poort 7. */
  ['/nieuws', 'Nieuws', true],
  ['/subsidies', 'Subsidies'],
  ['/regios', "Regio's"],
  ['/projecten', 'Projecten'],
  ['/over-ons', 'Over Vibe'],
  ['/contact', 'Plan een gesprek'],
  /* De juridische pagina's hangen in de echte footer, en die komt uit
     chrome.js. Zonder JavaScript zouden /algemene-voorwaarden en
     /cookiebeleid daardoor nergens gelinkt staan - poort 8 meldde ze als
     weespagina. Hier staan ze als sluitstuk van de crawlbare navigatie. */
  ['/privacy', 'Privacyverklaring'],
  ['/algemene-voorwaarden', 'Algemene voorwaarden'],
  ['/cookiebeleid', 'Cookiebeleid'],
];

/* De toets voor voorwaardelijke navigatie-items. Standaard FALSE: wie dit
   sjabloon gebruikt zonder de toets te zetten, krijgt geen voorwaardelijke
   links. Een vergeten aanroep kan dus nooit een dode link opleveren — alleen
   een ontbrekende, en dat meldt poort 8 als weespagina. */
let navToets = () => false;

/**
 * Zet de INDEX-toets voor voorwaardelijke navigatie-items.
 * De generator roept dit één keer aan, vóór de eerste pagina.
 * @param {(route:string)=>boolean} fn route zonder leidende schuine streep
 */
export function zetNavToets(fn) {
  navToets = fn;
}

/* Geëxporteerd omdat scripts/seo/herstel-bestaand.mjs dezelfde navigatie in de
   bestaande, met de hand geschreven pagina's zet. Dat bestand bouwde die regel
   eerder zelf uit NOSCRIPT_NAV; met een voorwaardelijk item ging dat mis — de
   voorwaarde werd daar niet toegepast en elke bestaande pagina kreeg een link
   naar een PENDING-route. Eén renderer, één waarheid. */
export function noscriptNav() {
  const items = NOSCRIPT_NAV.filter(
    ([h, , voorwaardelijk]) => !voorwaardelijk || navToets(String(h).replace(/^\/+/, ''))
  );
  return (
    '<noscript data-chrome-fallback>\n  <nav aria-label="Hoofdnavigatie">\n    ' +
    items.map(([h, t]) => `<a href="${h}">${esc(t)}</a>`).join(' &middot;\n    ') +
    '\n  </nav>\n</noscript>'
  );
}

/** Statisch kruimelpad. kruimels: [{naam, route}] zonder de huidige pagina. */
export function kruimelsHtml(kruimels, huidig) {
  const delen = kruimels
    .map((k) => `<li><a href="${href(k.route)}">${esc(k.naam)}</a></li>`)
    .join('');
  return (
    '<nav class="ve-kruimels" aria-label="Kruimelpad">\n' +
    `      <ol>${delen}<li><span aria-current="page">${esc(huidig)}</span></li></ol>\n` +
    '    </nav>'
  );
}

/**
 * Bouwt een volledige pagina.
 *
 * @param {object} o
 * @param {string} o.route        route zonder schuine streep ervoor
 * @param {string} o.titel        <title>
 * @param {string} o.beschrijving meta description
 * @param {string} o.ogTitel      korter dan <title>, zonder merkstaart
 * @param {string} o.ogBeschrijving
 * @param {string} o.ogBeeld      absolute URL of null (null = standaardOgBeeld(route))
 * @param {string} o.dataPagina   waarde voor body[data-pagina]
 * @param {boolean} o.index       true = index,follow
 * @param {Array}  o.kruimels     [{naam, route}] exclusief de huidige pagina
 * @param {string} o.kruimelLabel label van de huidige pagina in het kruimelpad
 * @param {Array}  o.extraKnopen  extra JSON-LD-knopen
 * @param {string} o.gewijzigd    ISO-datum van de laatste inhoudelijke wijziging
 * @param {string} o.inhoud       de <section>-stroom
 * @param {string} o.paginaCss    optionele <style> voor deze pagina
 */
export function pagina(o) {
  const paginaUrl = url(o.route);
  const ogBeeld = o.ogBeeld || standaardOgBeeld(o.route);
  const kruimels = o.kruimels || [];
  const volledigPad = [{ naam: 'Home', route: '' }, ...kruimels];

  const knopen = [
    organisatie(),
    website(),
    webpagina({
      url: paginaUrl,
      titel: o.ogTitel || o.titel,
      beschrijving: o.beschrijving,
      gewijzigd: o.gewijzigd,
    }),
    kruimelpad(paginaUrl, [
      ...volledigPad.map((k) => ({ naam: k.naam, url: url(k.route) })),
      { naam: o.kruimelLabel || o.ogTitel || o.titel, url: paginaUrl },
    ]),
    ...(o.extraKnopen || []),
  ];

  const og = [
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Vibe Energy">',
    '<meta property="og:locale" content="nl_NL">',
    `<meta property="og:title" content="${esc(o.ogTitel || o.titel)}">`,
    `<meta property="og:description" content="${esc(o.ogBeschrijving || o.beschrijving)}">`,
    `<meta property="og:url" content="${paginaUrl}">`,
    `<meta property="og:image" content="${ogBeeld}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(o.ogTitel || o.titel)}">`,
    `<meta name="twitter:description" content="${esc(o.ogBeschrijving || o.beschrijving)}">`,
    `<meta name="twitter:image" content="${ogBeeld}">`,
  ]
    .filter(Boolean)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="nl">
<head>
<script src="/_consent.js"></script>
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GTM_ID}');</script>
<script src="/_clarity.js"></script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.titel)}</title>
<meta name="description" content="${esc(o.beschrijving)}">
<!--SEO-FOUNDATION-->
<link rel="canonical" href="${paginaUrl}">
<meta name="robots" content="${o.index === false ? 'noindex, follow' : 'index, follow'}">
<link rel="icon" type="image/svg+xml" href="/assets/vibe-mark.svg">
${og}
<script type="application/ld+json">${graaf(knopen)}</script>
<!--/SEO-FOUNDATION-->
<meta name="theme-color" content="#0052FF">
<link rel="preload" href="/assets/fonts/space-grotesk-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/vibe/tokens.css">
<link rel="stylesheet" href="/vibe/vibe.css">
<script src="/vibe/chrome.js" defer></script>${o.paginaCss ? '\n<style>\n' + o.paginaCss + '\n</style>' : ''}
</head>

<body data-pagina="${esc(o.dataPagina || '')}"${o.sjabloon ? ` data-sjabloon="${esc(o.sjabloon)}"` : ''}>

${noscriptNav()}

<main id="hoofdinhoud">
${metNavigatie(metAccordeon(Array.isArray(o.inhoud) ? o.inhoud.filter(Boolean).join('\n\n') : o.inhoud, o), o)}
</main>

<div data-chrome-footer></div>

</body>
</html>
`;
}

/* ============================================================================
   PAGINANAVIGATIE — ontwerpronde 15 december 2026
   ----------------------------------------------------------------------------
   Een terreinpagina heeft negentien h2's, een kennisartikel twaalf. Zonder
   navigatie is dat één lange kolom. Deze functie zet onder de opening een
   lijst met ankers naar de bestaande h2's van de pagina.

   GEEN NIEUWE TEKST. Elk item is de letterlijke tekst van een h2 die al op
   de pagina staat. De lijst staat tussen de markers paginanavigatie:begin en
   :eind, en zowel poort 11 (overlap) als de inhoudsvingerafdruk laten dat
   blok buiten beschouwing: het herhaalt de eigen koppen van de pagina en zou
   anders bij zusterpagina's met dezelfde kopsjablonen kunstmatig overlap en
   een valse lastmod geven.

   ANKERS. Een sectie zonder id krijgt er een, afgeleid van haar kop en uniek
   binnen de pagina. Bestaande ids blijven ongemoeid (#aanvraag, #vragen,
   #profiel en de rest worden elders aangeroepen).

   ALLEEN VOOR DE LEESSJABLONEN (o.sjabloon gezet) en pas vanaf vier koppen;
   een korte pagina heeft geen navigatie nodig. De slotsectie (ve-slot) en
   "Verder lezen" (#verwant) staan er niet in: dat is geen inhoud om naartoe
   te springen.
   ============================================================================ */
const NAV_MIN = 4;
function ankerVan(tekst) {
  return tekst.toLowerCase()
    .replace(/&[a-z]+;|&#\d+;/g, ' ')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'sectie';
}
/* ============================================================================
   UITLEGSECTIES ALS ACCORDEON — alleen op de geografische leessjablonen
   ----------------------------------------------------------------------------
   Een terreinpagina telt tot tien korte uitlegsecties ("Wat de bebouwing
   betekent voor een energieplan") van elk een scherm hoog. Hier krijgen
   uitsluitend PURE tekstsecties — de vorm van tekstsectie(), zonder tabel,
   lijst met gegevens, beeld, FAQ of direct antwoord — een <details>:

     - de h2 blijft een h2 en staat in de <summary>, dus de koppenstructuur
       verandert niet;
     - er verandert geen woord: de tekst staat volledig in de HTML (Google en
       antwoordmachines lezen ingeklapte tekst; de inhoudsvingerafdruk, poort
       11 en kies-terreinen zien exact dezelfde tekst);
     - datablokken, cijfers, tabellen en de FAQ blijven open.
   ============================================================================ */
const ACCORDEON_SJABLONEN = new Set(['terrein', 'gemeente', 'provincie', 'netbeheer']);
const UITLEGSECTIE = /(<section class="ve-sec ve-sec--lg)([^"]*"[^>]*>\n    <div class="ve-wrap">\n)      (<div class="ve-head">\n[\s\S]*?\n      <\/div>)\n      (<div class="ve-prose">\n[\s\S]*?\n      <\/div>)\n    <\/div>\n  <\/section>/g;
export function metAccordeon(html, o = {}) {
  if (!ACCORDEON_SJABLONEN.has(o.sjabloon) || typeof html !== 'string') return html;
  return html.replace(UITLEGSECTIE, (geheel, begin, rest, kop, prose) => {
    if (/<section\b|<table|<dl\b|<img|<details|data-direct-antwoord|ve-faq/.test(kop + prose)) return geheel;
    return `${begin} ve-sec--uitleg${rest}      <details class="ve-uitleg">
      <summary class="ve-uitleg__kop">${kop}</summary>
      ${prose}
      </details>
    </div>
  </section>`;
  });
}

export function metNavigatie(html, o = {}) {
  if (!o.sjabloon || o.navigatie === false || typeof html !== 'string') return html;
  const bezet = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const items = [];
  let telSecties = 0;
  const uit = html.replace(/<section\b([^>]*)>([\s\S]*?)(?=<section\b|$)/g, (geheel, attrs, rest) => {
    telSecties += 1;
    if (telSecties === 1) return geheel;
    const kop = rest.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/);
    if (!kop || /ve-slot/.test(rest.slice(0, rest.indexOf(kop[0])))) return geheel;
    const bestaand = attrs.match(/\sid="([^"]+)"/);
    if (bestaand && bestaand[1] === 'verwant') return geheel;
    const tekst = kop[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (!tekst) return geheel;
    let id = bestaand ? bestaand[1] : null;
    if (!id) {
      const basis = ankerVan(tekst);
      id = basis;
      for (let n = 2; bezet.has(id); n += 1) id = `${basis}-${n}`;
      bezet.add(id);
    }
    items.push({ id, tekst });
    return bestaand ? geheel : `<section${attrs} id="${id}">${rest}`;
  });
  if (items.length < NAV_MIN) return html;
  const nav = `<!-- paginanavigatie:begin -->
  <nav class="ve-inhoud" aria-label="Op deze pagina">
    <div class="ve-wrap">
      <ol class="ve-inhoud__lijst">
${items.map((i) => `        <li><a href="#${i.id}">${i.tekst}</a></li>`).join('\n')}
      </ol>
    </div>
  </nav>
<!-- paginanavigatie:eind -->`;
  /* Direct na de opening: de eerste sectie op het hoogste niveau. */
  const eerste = uit.indexOf('</section>');
  if (eerste === -1) return html;
  const na = eerste + '</section>'.length;
  return uit.slice(0, na) + '\n\n' + nav + uit.slice(na);
}

/* ------------------------------------------------------------------ blokken
   Kleine bouwstenen in de taal van vibe.css, zodat een gegenereerde pagina
   niet als vreemd element in het ontwerp staat. */

/** Opening met kruimelpad, H1 en lead.
    `naLead` is een optioneel blok direct onder de lead — gebruikt door het
    nieuwskanaal voor de zichtbare publicatiedatum. Zonder die parameter is de
    uitvoer byte-identiek aan daarvoor. */
/* WAAROM h1 WEL door esc() GAAT EN lead NIET
   De H1 is platte tekst. Hij komt bij nieuwsberichten uit een
   inhoudsversie in de database, en die tekst is niet door een redacteur
   als HTML bedoeld; zonder esc() is `<h1>${h1}</h1>` de enige
   onontsnapte tekstsink op elke pagina. Gemeten op 12 oktober 2026:
   geen enkele bestaande H1 bevat opmaak, `&` of een quote, dus deze
   toevoeging laat de uitvoer byte-identiek.
   De lead is WEL bedoeld als HTML: veiligeInline() in
   intelligence/src/site/nieuwsregister.ts zet daar met opzet
   <strong>, <em> en <a> in terug, en escapet de rest. Die functie is de
   poort voor de lead; esc() hier zou zijn uitvoer zichtbaar stuk maken. */
export function opening({ kruimels, kruimelLabel, h1, lead, acties, naLead }) {
  return `  <section class="ve-sec ve-sec--flush-t" style="padding-top:var(--ve-s-xl)">
    <div class="ve-wrap">
    ${kruimelsHtml(kruimels || [], kruimelLabel)}
      <h1 class="ve-display" style="max-width:52rem;margin-top:var(--ve-s-lg)">${esc(h1)}</h1>
      <p class="ve-lead ve-measure-wide" style="margin-top:var(--ve-s-lg)">${lead}</p>${
    naLead ? `\n      ${naLead}` : ''
  }${
    acties && acties.length
      ? `
      <div class="ve-row" style="margin-top:var(--ve-s-xl)">
${acties.map((a) => `        ${a}`).join('\n')}
      </div>`
      : ''
  }
    </div>
  </section>`;
}

/* ============================================================================
   DE VISUELE BOUWSTENEN DIE DE GENERATOR NOOIT HAD
   ----------------------------------------------------------------------------
   docs/qa/composition-gate.mjs is de uitvoerbare definitie van wat dit project
   'premium' noemt, en hij is narekenbaar: control-a-premium haalt 0 FAIL,
   control-b-generiek zakt op zes regels. De regels die een gegenereerde pagina
   nu stuk voor stuk mist:

     KP-03  impactritme — B2 wil precies 3 HIGH-secties, nooit aangrenzend.
            Een gegenereerde pagina heeft hoogstens twee kandidaten.
     KP-04  modusband — B2 wil CANVAS 2-5, DOCUMENT 1-4, HYBRID 2-5 en minstens
            twee overgangen. Een gegenereerde pagina is 100% DOCUMENT met nul
            overgangen.
     C-02   geen modus boven 70%. Honderd procent is dus altijd FAIL.
     KP-07  gelijke kaartrijen zonder rechtvaardiging. Gemeten: 36 van de 37
            kaartrijen op de gegenereerde pagina's zijn zulke rijen.
     KP-10  fotobudget — B2 wil 1 tot 2 unieke fotobestanden. De generator had er nul.

   GEMETEN VERSCHIL dat dit alles samenvat: een gegenereerde pagina heeft EEN
   visuele gebeurtenis, de donkere slotband, en die komt pas op 79,8 tot 89,4%
   van de paginahoogte. Een handgeschreven pagina heeft er 7 tot 13, vanaf 5,0%.

   WAAROM DIT GEEN NIEUWE CSS VRAAGT. Elke klasse hieronder bestaat al in
   vibe/vibe.css en wordt al door de handgeschreven pagina's gebruikt:
   .ve-media 100x, .ve-metriek 212x, .ve-proj 525x, .ve-slot--dark 401x,
   .ve-citaat, .ve-overlay. De generator riep ze alleen nooit aan. Daarmee is
   het regressierisico van deze uitbreiding klein: er verandert niets aan de
   stijllaag, alleen aan wie hem gebruikt.

   DE BINDENDE BEPERKING IS TEKST, NIET VORM. audit.mjs tekstVan() strookt elk
   tag weg voordat poort 10 en 11 meten. Een beeld met alt-tekst is daarmee
   poortneutraal, terwijl EEN regel nieuwe identieke zichtbare tekst over 349
   regiopagina's de duplicaatmarge van 0,0302 zou opeten. Daarom voegen deze
   bouwstenen beeld en geometrie toe en GEEN standaardzinnen.
   ============================================================================ */

/** Beeldblok met optioneel onderschrift over het beeld.
    verhouding: '21x9' | '16x9' | '16x10' | '4x3'. */
export function mediaBlok({ img, verhouding = '16x9', diepte = 'diep', overlay = null, stijl = '' }) {
  const klassen = ['ve-media', `ve-media--${verhouding}`, `ve-media--${diepte}`];
  if (overlay) klassen.push('ve-media--overlay-onder');
  return `<div class="${klassen.join(' ')}"${stijl ? ` style="${stijl}"` : ''}>
          ${img}${
    overlay
      ? `
          <div class="ve-overlay">
            <h2 class="ve-overlay__t">${esc(overlay.kop)}</h2>
            <p class="ve-overlay__d">${overlay.tekst}</p>
          </div>`
      : ''
  }
        </div>`;
}

/** Pijlerlijst: icoon, kop, alinea — de brandingsvorm voor 'wat er verandert'.
    index.html draagt er zes; de generator droeg er nul en zette dezelfde
    inhoud in een rij gelijke kaarten, wat KP-07 juist afkeurt.
    items: [{icoon, kop, tekst}] — icoon is een naam uit ICONEN in chrome.js. */
export function pijlers(items) {
  if (!items || !items.length) return '';
  return `<div class="ve-pijlers">
${items
    .map(
      (p) => `            <div class="ve-pijler">
              <span class="ve-pijler__ic">${ic(p.icoon)}</span>
              <div>
                <h3 class="ve-h4">${esc(p.kop)}</h3>
                <p class="ve-body">${p.tekst}</p>
              </div>
            </div>`
    )
    .join('\n')}
          </div>`;
}

/** HYBRID: beeld naast tekst, met de kant als enige variabele.
    De twee kolommen wisselen per aanroep van kant, zodat twee opeenvolgende
    beeldbanden nooit dezelfde compositie krijgen — KP-05 verbiedt een
    herhaalde drieling van identieke sectiecombinaties.

    Dit gebruikt .ve-split, de klasse die index.html zelf zeven keer draagt.
    Een eigen .ve-beeldband stond hier eerst; die dubbelde .ve-split zonder
    iets toe te voegen en stond op nul pagina's. De asymmetrie 5-7 is wat de
    handgeschreven pagina's doen: het beeld krijgt de kleinste helft, de tekst
    de grootste, zodat de leesregel binnen de 45-75 tekens blijft. */
export function beeldband({ id, kop, tekst, img, kant = 'links', variant = '', onder = '' }) {
  const media = `        <div class="ve-media ve-media--4x3 ve-media--lijn">
          ${img}
        </div>`;
  const woord = `        <div>
          <h2 class="ve-h2">${esc(kop)}</h2>
          <div class="ve-prose" style="margin-top:var(--ve-s-md)">${tekst}</div>${
    onder ? `\n          <div style="margin-top:var(--ve-s-xl)">${onder}</div>` : ''
  }
        </div>`;
  /* beeld links => 5fr beeld, 7fr tekst. beeld rechts => 7fr tekst, 5fr beeld. */
  const kol = kant === 'rechts' ? 've-split--7-5' : 've-split--5-7';
  return `  <section class="ve-sec ve-sec--lg ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">
      <div class="ve-split ${kol} ve-split--top">
${kant === 'rechts' ? woord + '\n' + media : media + '\n' + woord}
      </div>
    </div>
  </section>`;
}

/** Genummerde fasen: de vorm die index.html gebruikt voor 'van meetprofiel
    tot beheer'. Alleen inzetten wanneer de volgorde iets betekent — een
    nummer op een lijst die geen volgorde heeft, liegt over de inhoud.
    fasen: [{kop, tekst}] — genummerd in de volgorde van de array. */
export function fasenband({ id, kop, lead, fasen, variant = '' }) {
  if (!fasen || !fasen.length) return '';
  return `  <section class="ve-sec ve-sec--lg ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">
      <div class="ve-head">
        <h2 class="ve-h2">${esc(kop)}</h2>${lead ? `\n        <p class="ve-lead">${lead}</p>` : ''}
      </div>
      <div class="ve-fasen" style="margin-top:var(--ve-s-xl);grid-template-columns:repeat(${Math.min(fasen.length, 4)},1fr)">
${fasen
    .map(
      (f, i) => `        <div class="ve-fase${i === 0 ? ' ve-fase--nu' : ''}">
          <span class="ve-fase__n">${String(i + 1).padStart(2, '0')}</span>
          <h3 class="ve-h4">${esc(f.kop)}</h3>
          <p class="ve-body" style="margin-top:.4rem">${f.tekst}</p>
        </div>`
    )
    .join('\n')}
      </div>
    </div>
  </section>`;
}

/** Een breed beeld met de tekst eroverheen, in de donkere canvaslijst.
    Dit is het enige sectietype dat een pagina een visuele gebeurtenis geeft
    die niet de slotband is — KP-04 vraagt om minstens twee moduswissels en
    een gegenereerde pagina had er nul. */
/* `bronnen` IS EEN EIGEN PARAMETER EN GEEN TEKST IN `voet`, en dat is geen
   smaak: `voet` gaat door `esc()`, dus de `<a>` van een bronregel zou daar als
   letterlijke tekens op de pagina belanden. De canvasband draagt de
   `beschrijving` van het inhoudsbestand, en die beschrijving draagt op een
   datagestuurde pagina juist de cijfers — loketdata, budget, percentages.
   Zonder deze parameter is dat een sectie met een cijfer zonder zichtbare
   bronregel, en dat is precies wat poort 10 van audit.mjs telt. Gemeten op
   7 december 2026: de canvasband was op alle drie de nieuwe subsidiepagina's
   een treffer van die poort. */
export function canvasband({ id, img, kop, tekst, voet = '', bronnen = null, verhouding = '21x9', variant = 've-sec--lg ve-sec--dark' }) {
  if (!img) return '';
  /* Zonder kop en tekst is dit een kale beeldbreuk: alleen het beeld in de
     canvaslijst, met het onderschrift eronder. Dat is de vorm voor pagina's
     waar geen regel tekst beschikbaar is die hier THUISHOORT — en dan is een
     leeg beeld eerlijker dan een zin die voor de gelegenheid is verzonnen. */
  const overlay = kop
    ? `
          <div class="ve-overlay">
            <h2 class="ve-overlay__t">${esc(kop)}</h2>
            <p class="ve-overlay__d">${tekst}</p>
          </div>`
    : '';
  /* DONKERE CANVAS IN EEN DONKERE SECTIE.
     Gemeten op de handgeschreven pagina's: .ve-canvas staat daar OF in een
     ve-sec--dark (index.html, de VIBE.CONTROL-band) OF draagt zelf
     ve-canvas--licht (vibe-control.html). De combinatie 'lichte sectie met een
     donkere canvas zonder --licht' komt er niet voor, en dat was precies wat
     deze bouwsteen eerst uitstuurde. De donkere sectie is bovendien de
     visuele gebeurtenis die een gegenereerde pagina miste.

     Het beeld MOET in een .ve-media staan. Daar zit de regel die een <img>
     de volle breedte en object-fit cover geeft, en daar zit position:relative
     waar .ve-overlay zich aan ophangt. Zonder die wikkel rendert het beeld op
     zijn eigen verhouding — gemeten 1260x945 in een band die 21:9 hoort te
     zijn — en viel de overlay terug op de sectie. */
  return `  <section class="ve-sec ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap ve-wrap--wide">
      <div class="ve-canvas">
        <div class="ve-canvas__binnen">
          <div class="ve-media ve-media--${verhouding}" style="border-radius:0;box-shadow:none">
          ${img}${overlay}
          </div>
        </div>${voet ? `\n        <p class="ve-canvas__voet">${esc(voet)}</p>` : ''}${
    bronnen && bronnen.length
      ? `\n        <div class="ve-canvas__voet">${bronregel(bronnen)}</div>`
      : ''
  }
      </div>
    </div>
  </section>`;
}

/** Metriekstrook zonder kaartvlak.
    De compositiepoort rekent een rij gelijke cellen NIET als gelijke kaartrij
    zolang er geen kaartvlak onder ligt — alleen een haarlijn. Dat staat met
    zoveel woorden in homepage.json bij equal_row. Dit is daarmee het middel
    voor pagina's zonder eigen fotografie: project-arnhem-60 is zelf 81,8%
    fotoloos en leest toch als ontworpen, juist door deze strook.
    rijen: [{waarde, label, accent?}] */
export function metriekrij({ rijen, variant = 've-sec--paper ve-sec--line-y' }) {
  if (!rijen || !rijen.length) return '';
  const n = Math.min(Math.max(rijen.length, 2), 5);
  return `  <section class="ve-sec ve-sec--lg ${variant}">
    <div class="ve-wrap">
      <div class="ve-metriek ve-metriek--${n} ve-metriek--groot ve-metriek--lijn-t">
${rijen
    .map(
      (r) => `        <div class="ve-metriek__i--rail">
          <span class="ve-metriek__w${r.accent ? ' ve-metriek__w--accent' : ''}">${esc(r.waarde)}</span>
          <span class="ve-metriek__l">${esc(r.label)}</span>
        </div>`
    )
    .join('\n')}
      </div>
    </div>
  </section>`;
}

/** CANVAS: een donkere band met één uitspraak. Geen nieuwe claim — de tekst
    komt uit de inhoud die de pagina al draagt. */
export function statement({ tekst, bron }) {
  return `  <section class="ve-sec ve-sec--3xl ve-sec--dark">
    <div class="ve-wrap ve-wrap--wide">
      <p class="ve-citaat" style="max-width:52rem">${esc(tekst)}</p>${
    bron ? `\n      <span class="ve-citaat__bron">${esc(bron)}</span>` : ''
  }
    </div>
  </section>`;
}

/** Projectbewijs met echte projecten. Elk item komt uit scripts/projecten.json
    en draagt zijn eigen foto, plaats en sector. Er wordt GEEN project aan een
    pagina gekoppeld waar het niet thuishoort: de aanroeper levert de selectie,
    en die selectie loopt via sectorFilter of via de gemeentekoppeling in
    data/bewijs/projecten-geo.json.
    projecten: [{route, titel, plaats, sector, samenvatting, img}] */
export function projectband({ id, kop, lead, projecten, variant = '' }) {
  if (!projecten || !projecten.length) return '';
  return `  <section class="ve-sec ve-sec--lg ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">
      <div class="ve-head">
        <h2 class="ve-h2">${esc(kop)}</h2>${lead ? `\n        <p class="ve-lead">${lead}</p>` : ''}
      </div>
      <div class="ve-projrij">
${projecten
    .map(
      (p) => `        <a class="ve-proj" href="${href(p.route)}">
          <div class="ve-proj__vlak">${p.img}</div>
          <div class="ve-proj__tekst">
            <span class="ve-proj__sector">${esc(p.sector)} &middot; ${esc(p.plaats)}</span>
            <h3 class="ve-proj__t">${esc(p.titel)}</h3>${
        p.samenvatting ? `\n            <p class="ve-proj__d">${esc(p.samenvatting)}</p>` : ''
      }
            <span class="ve-proj__voet">Bekijk het project</span>
          </div>
        </a>`
    )
    .join('\n')}
      </div>
    </div>
  </section>`;
}

/* ============================================================================
   DE BOUWSTENEN DIE DE GEGENEREERDE FAMILIES MISTEN

   Gemeten op de handgeschreven pagina's (index, over-ons, projecten,
   vibe-control, energy-hubs, microgrids, industrie-vastgoed, project-ratio-16;
   samen 68 secties): slechts 10,3% van hun secties is louter tekst, en dat
   zijn zonder uitzondering statement- of introsecties. Op de gegenereerde
   families was dat 65% tot 95%.

   Alles hieronder gebruikt klassen die AL in vibe/vibe.css staan en die de
   handgeschreven pagina's al dragen. Er komt geen CSS bij.
   ========================================================================== */

/** De artikelkop: kruimelpad, H1, lead, een zichtbare feitenregel en het
    openingsbeeld met bijschrift.

    Waarom een eigen opening voor artikelen: een nieuwsbericht of kennisartikel
    heeft een publicatiedatum en een onderwerp, en die hoorden nergens. In het
    oude sjabloon stond de datum als een grijze regel van 13px onder de lead.
    .ve-feiten is de vorm die de projectpagina's daar al voor gebruiken.
    feiten: [{label, waarde, accent?}] */
/* `bronnen` IS HET AFBOUWPAD VAN DE RATEL IN POORT 10, en het ontbrak hier.
   Die poort telt nationale pagina's met een sectie die een cijfer draagt zonder
   zichtbare bronregel, en noemt in zijn eigen faalboodschap het afbouwpad: "een
   bronveld voor de opening, het directe antwoord en de FAQ — een
   renderwijziging, niet een inhoudelijke". `opening()` kreeg dat veld al via
   `naLead`; `artikelkop()` niet, en dat is juist de kop die ELKE kennispagina
   gebruikt. Een lead met een cijfer kon daar dus zijn bron niet tonen.

   GEMETEN AANLEIDING: de landelijke dakanalyse draagt in haar lead 292.307
   panden en 26.415 hectare, en poort 10 bracht de teller daarmee van 54 naar 55
   tegen een ratel van 54. Zonder `bronnen` blijft de uitvoer byte-identiek aan
   die van vóór deze wijziging — de bestaande kennispagina's geven het veld niet
   mee. */
export function artikelkop({
  kruimels, kruimelLabel, h1, lead, meta, feiten, img, bijschrift, bronnen = null,
  breedte = '52rem',
}) {
  const feitenHtml =
    feiten && feiten.length
      ? `
      <div class="ve-feiten" style="--ve-feiten-n:${Math.min(feiten.length, 5)};margin-top:var(--ve-s-xl)">
${feiten
    .map(
      (f) => `        <div><span class="ve-feit__l">${esc(f.label)}</span><span class="ve-feit__w"${
        f.accent ? ' style="color:var(--ve-action-ink)"' : ''
      }>${f.waarde}</span></div>`
    )
    .join('\n')}
      </div>`
      : '';
  const beeld = img
    ? `
      <div class="ve-media ve-media--21x9 ve-media--diep" style="margin-top:var(--ve-s-2xl)">
        ${img}${
        bijschrift
          ? `
        <div class="ve-media__voet"><p class="ve-small">${esc(bijschrift)}</p></div>`
          : ''
      }
      </div>`
    : '';
  return `  <section class="ve-sec ve-sec--flush-t" style="padding-top:var(--ve-s-xl)">
    <div class="ve-wrap">
    ${kruimelsHtml(kruimels || [], kruimelLabel)}
      <h1 class="ve-display" style="max-width:${breedte};margin-top:var(--ve-s-lg)">${esc(h1)}</h1>
      <p class="ve-lead ve-measure-wide" style="margin-top:var(--ve-s-lg)">${lead}</p>${
    bronnen && bronnen.length ? `\n      ${bronregel(bronnen)}` : ''
  }${meta ? `\n      ${meta}` : ''}${feitenHtml}${beeld}
    </div>
  </section>`;
}

/** Een reeks benoemde punten als accentlijst in plaats van als lopend proza of
    als rij gelijke kaarten.

    Dit vervangt twee patronen tegelijk. Een tekstsectie met drie of meer
    <h3>-tussenkoppen las als een lap tekst; een rij van vier identieke kaarten
    is wat KP-07 in docs/qa/composition-gate.mjs juist afkeurt. .ve-rails is de
    vorm die contact.html er al voor gebruikt: een linkerlijn in de accentkleur,
    kop en alinea, zonder kaartvlak — dus geen gelijke kaartrij.
    items: [{kop, tekst}] */
export function railsectie({ id, kop, lead, prose, items, variant = '', genummerd = false }) {
  if (!items || !items.length) return '';
  return `  <section class="ve-sec ve-sec--lg ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">
      <div class="ve-head">
        <h2 class="ve-h2">${esc(kop)}</h2>${lead ? `\n        <p class="ve-lead">${lead}</p>` : ''}
      </div>${prose ? `\n      <div class="ve-prose" style="margin-top:var(--ve-s-lg)">${prose}</div>` : ''}
      <div class="ve-rails" style="margin-top:var(--ve-s-xl)">
${items
    .map(
      (i, n) => `        <div class="ve-rail">
          <h3 class="ve-h4">${genummerd ? `${n + 1}. ` : ''}${esc(i.kop)}</h3>
          <p class="ve-body" style="margin-top:.3rem">${i.tekst}</p>
        </div>`
    )
    .join('\n')}
      </div>
    </div>
  </section>`;
}

/** Een strook gemeten feiten. Alleen voor waarden die de pagina al draagt;
    .ve-feiten is geen plek om een cijfer te introduceren.
    items: [{label, waarde, accent?}] */
export function feitenstrook({ id, kop, lead, items, bron, variant = 've-sec--paper ve-sec--line-y' }) {
  if (!items || !items.length) return '';
  return `  <section class="ve-sec ve-sec--lg ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">${
    kop
      ? `
      <div class="ve-head">
        <h2 class="ve-h2">${esc(kop)}</h2>${lead ? `\n        <p class="ve-lead">${lead}</p>` : ''}
      </div>`
      : ''
  }
      <div class="ve-feiten" style="--ve-feiten-n:${Math.min(items.length, 5)}${kop ? ';margin-top:var(--ve-s-xl)' : ''}">
${items
    .map(
      (f) => `        <div><span class="ve-feit__l">${esc(f.label)}</span><span class="ve-feit__w"${
        f.accent ? ' style="color:var(--ve-action-ink)"' : ''
      }>${f.waarde}</span></div>`
    )
    .join('\n')}
      </div>${bron ? `\n      <div style="margin-top:var(--ve-s-lg)">${bron}</div>` : ''}
    </div>
  </section>`;
}

/** Een specificatieblok naast een beeld: de productpresentatie.
    De specs stonden in een volbreed blok onder elkaar; naast een beeld lezen
    ze als een productpagina in plaats van als een bijlage.
    rijen: [[term, waarde], ...] */
export function specblok({ id, kop, icoon, lead, rijen, img, kant = 'rechts', noot, variant = 've-sec--sunken ve-sec--line-y' }) {
  if (!rijen || !rijen.length) return '';
  const blok = `      <div class="ve-sp-${img ? 7 : 12}" style="min-width:0">
        <div class="ve-spec">
          <div class="ve-spec__kop">${icoon ? ic(icoon) : ''}<h2 class="ve-h4">${esc(kop)}</h2></div>${
    lead ? `\n          <p class="ve-body">${lead}</p>` : ''
  }
          <dl>
${rijen.map(([t, w]) => `            <div class="ve-spec__rij"><dt>${t}</dt><dd>${w}</dd></div>`).join('\n')}
          </dl>${noot ? `\n          <p class="ve-small" style="margin-top:var(--ve-s-md)">${noot}</p>` : ''}
        </div>
      </div>`;
  const beeld = img
    ? `      <div class="ve-sp-5" style="min-width:0">
        <div class="ve-media ve-media--4x3 ve-media--lijn">
          ${img}
        </div>
      </div>`
    : '';
  return `  <section class="ve-sec ve-sec--lg ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">
      <div class="ve-grid12" style="align-items:start">
${kant === 'links' && beeld ? beeld + '\n' + blok : blok + (beeld ? '\n' + beeld : '')}
      </div>
    </div>
  </section>`;
}

/** Een kaartenrij die GEEN gelijke rij is: één dragende kaart over zeven
    kolommen, de rest gestapeld over vijf. KP-07 keurt een rij gelijke kaarten
    af; index.html lost dat op met precies deze verdeling.
    dominant: {kop, tekst, route, label}   rest: [{kop, tekst, route, label}] */
export function kaartrij12({ id, kop, lead, dominant, rest, img, variant = '' }) {
  if (!dominant) return '';
  const link = (k) =>
    k.route
      ? `\n          <span class="ve-link" style="margin-top:var(--ve-s-md)">${esc(k.label || 'Lees verder')}${ic('pijl')}</span>`
      : '';
  const kaart = (k, groot) =>
    k.route
      ? `<a class="ve-kaart ve-kaart--${groot ? 'ruim' : 'sunken'} ve-kaart--hover" href="${href(k.route)}" style="display:block;height:100%;text-decoration:none">
          <h3 class="ve-h${groot ? 3 : 4}">${esc(k.kop)}</h3>
          <p class="ve-body" style="margin-top:.5rem;max-width:52ch">${k.tekst}</p>${link(k)}
        </a>`
      : `<div class="ve-kaart ve-kaart--${groot ? 'ruim' : 'sunken'}">
          <h3 class="ve-h${groot ? 3 : 4}">${esc(k.kop)}</h3>
          <p class="ve-body" style="margin-top:.5rem;max-width:52ch">${k.tekst}</p>
        </div>`;
  return `  <section class="ve-sec ve-sec--lg ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">
      <div class="ve-head">
        <h2 class="ve-h2">${esc(kop)}</h2>${lead ? `\n        <p class="ve-lead">${lead}</p>` : ''}
      </div>
      <div class="ve-grid12" style="margin-top:var(--ve-s-xl);align-items:start">
        <div class="ve-sp-7" style="min-width:0">
          ${kaart(dominant, true)}${
    img
      ? `
          <div class="ve-media ve-media--16x9 ve-media--lijn" style="margin-top:var(--ve-s-lg)">
            ${img}
          </div>`
      : ''
  }
        </div>
        <div class="ve-sp-5 ve-stack ve-stack--lg" style="min-width:0">
${(rest || []).map((k) => `          ${kaart(k, false)}`).join('\n')}
        </div>
      </div>
    </div>
  </section>`;
}

/** Gerelateerde artikelen, compact: maximaal drie als kaart met hun eigen
    beeld, de rest als dichte naamlijst eronder. LINKBEHOUDEND: er verdwijnt
    geen enkele link uit <main>, want de linkgraaf van poort 7 en 8 telt
    precies die links.
    items: [{route, naam, tekst?, img?}] */
export function artikelrij({ id, kop, lead, items, restKop = 'Meer uit de kennisbank', variant = 've-sec--paper ve-sec--line-t' }) {
  const lijst = (items || []).filter((i) => i && i.route);
  if (!lijst.length) return '';
  const top = lijst.slice(0, 3);
  const rest = lijst.slice(3);
  return `  <section class="ve-sec ve-sec--lg ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">
      <div class="ve-head">
        <h2 class="ve-h2">${esc(kop)}</h2>${lead ? `\n        <p class="ve-lead">${lead}</p>` : ''}
      </div>
      <div class="ve-projrij" style="margin-top:var(--ve-s-xl)">
${top
    .map(
      (i) => `        <a class="ve-proj" href="${href(i.route)}">${
        i.img ? `\n          <div class="ve-proj__vlak">${i.img}</div>` : ''
      }
          <div class="ve-proj__tekst">
            <h3 class="ve-proj__t">${esc(i.naam)}</h3>${
        i.tekst ? `\n            <p class="ve-proj__d">${esc(i.tekst)}</p>` : ''
      }
            <span class="ve-proj__voet">Lees verder</span>
          </div>
        </a>`
    )
    .join('\n')}
      </div>${
    rest.length
      ? `
      <p class="ve-verwant__kop" style="margin-top:var(--ve-s-2xl)">${esc(restKop)}</p>
      <ul class="ve-regios">
${rest.map((i) => `        <li><a href="${href(i.route)}">${esc(i.naam)}</a></li>`).join('\n')}
      </ul>`
      : ''
  }
    </div>
  </section>`;
}

/** Een uitspraak op een donkere band, met een kop en eventueel een rij links.
    statement() kon alleen een citaat; de handgeschreven pagina's zetten daar
    een H2 boven en soms een uitgang onder. De donkere sectie staat op de
    handgeschreven pagina's tussen 25% en 73% van de sectievolgorde, nooit als
    laatste — de aanroeper plaatst hem dus in het midden, niet onderaan. */
export function uitspraakband({ id, kop, tekst, bron, acties, variant = 've-sec--3xl ve-sec--dark' }) {
  if (!tekst) return '';
  return `  <section class="ve-sec ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap ve-wrap--wide">${
    kop ? `\n      <h2 class="ve-h2" style="max-width:46rem">${esc(kop)}</h2>` : ''
  }
      <p class="ve-citaat" style="max-width:52rem${kop ? ';margin-top:var(--ve-s-lg)' : ''}">${esc(tekst)}</p>${
    bron ? `\n      <span class="ve-citaat__bron">${esc(bron)}</span>` : ''
  }${
    acties && acties.length
      ? `
      <div class="ve-row" style="margin-top:var(--ve-s-xl)">
${acties.map((a) => `        ${a}`).join('\n')}
      </div>`
      : ''
  }
    </div>
  </section>`;
}

/** Een korte, eerlijke mededeling die geen volle sectie verdient.
    Bijvoorbeeld: deze gemeente heeft nog geen opgeleverd project. Dat hoort
    er te staan, maar niet als een sectie van zes rem hoog. */
export function noot({ id, kop, prose, variant = 've-sec--paper ve-sec--line-y' }) {
  if (!prose) return '';
  return `  <section class="ve-sec ve-sec--tight ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">
      <div class="ve-kaart ve-kaart--sunken ve-kaart--ruim">${
    kop ? `\n        <h2 class="ve-h4">${esc(kop)}</h2>` : ''
  }
        <div class="ve-prose"${kop ? ' style="margin-top:.5rem"' : ''}>${prose}</div>
      </div>
    </div>
  </section>`;
}

/** Het directe antwoord: één alinea die los van de pagina te citeren is.
    Dit is de GEO-bouwsteen — een AI-antwoordmachine moet hieruit kunnen
    citeren zonder de rest van de pagina te hebben gelezen. */
export function directAntwoord({ vraag, antwoord, voorbehoud, bronnen }) {
  /* Het directe antwoord is de alinea die een antwoordmachine letterlijk
     overneemt. Staat er een cijfer in, dan moet de bron MEE — anders reist het
     getal los van zijn herkomst de wereld in. Vandaar dat dit blok een eigen
     bronregel heeft en niet leunt op de bron verderop in de pagina. */
  return `  <section class="ve-sec ve-sec--tight ve-sec--paper ve-sec--line-y">
    <div class="ve-wrap">
      <div class="ve-kaart ve-kaart--ruim ve-measure-wide" data-direct-antwoord>
        <h2 class="ve-h4">${vraag}</h2>
        <p class="ve-body" style="margin-top:var(--ve-s-md)">${antwoord}</p>${
    voorbehoud
      ? `
        <p class="ve-small" style="margin-top:var(--ve-s-md)">${voorbehoud}</p>`
      : ''
  }${
    bronnen && bronnen.length
      ? `
        <div style="margin-top:var(--ve-s-md)">${bronregel(bronnen)}</div>`
      : ''
  }
      </div>
    </div>
  </section>`;
}

/* ============================================================================
   HOE DIT IS GEMETEN — DE METHODOLOGIE VAN ÉÉN PAGINA
   ----------------------------------------------------------------------------
   FC §25 noemt "Transparante methodologie" als een van de tien dingen die
   gerealiseerd moeten worden. Gemeten op 4 december 2026 stond daar in deze
   laag niets: nul pagina's met een blok dat zegt hoe een getal tot stand is
   gekomen, tegen acht in de authority-productlaag die het wél doet. De
   rekenregels stonden wel in de prosa, maar verspreid en alleen daar waar ze
   toevallig nodig waren — "geteld naar het aantal gemeenten waarvan het
   grootste deel onder hen valt" op 12 pagina's, "per gemeente bepaald en per
   gemeente afgerond" op 8.

   WAT DIT BLOK WEL IS. Per getal op de pagina: uit welk register het komt,
   welke bewerking erop is gedaan, en wat het getal NIET zegt. Die derde regel
   is de belangrijkste en tegelijk de regel die het eerst sneuvelt, want zij
   maakt de pagina zwakker in plaats van sterker — en precies daarom hoort zij
   erin. Een antwoordmachine die dit blok leest, kan het voorbehoud meenemen;
   een die alleen het getal leest, kan dat niet.

   WAT HET NIET IS. Geen tweede bronregel. `bronregel()` zegt WAAR een getal
   vandaan komt en staat onder het getal zelf; dit blok zegt WAT ER MEE IS
   GEDAAN en staat één keer per pagina. Het draagt wél een bronregel, want
   zonder die zou een sectie met een cijfer door poort 10 worden afgekeurd —
   en dat hoort ook zo.

   DE WAARDEN KOMEN PER PAGINA MEE. Een blok met voor elke pagina dezelfde
   tekst zou de overlap tussen 337 zusterpagina's verhogen, en poort 11 viel
   eerder op precies dat patroon om. De aanroeper geeft daarom de eigen
   aantallen, de eigen gebiedsnaam en de eigen peildatums mee.
   ========================================================================== */
/**
 * stappen: [{ wat, hoe, nietGezegd? }] — per grootheid één rij.
 * bronnen: [{naam, url, datum}] — gaat door bronregel(), dus met `data-bron`.
 */
export function methodologie({ id = 'methodologie', kop = 'Hoe dit is gemeten', lead, stappen, bronnen, slot }) {
  const rijen = (stappen || []).filter(Boolean);
  if (!rijen.length) return '';
  return `  <section class="ve-sec ve-sec--lg ve-sec--paper ve-sec--line-y" id="${id}">
    <div class="ve-wrap">
      <div class="ve-head">
        <h2 class="ve-h2">${kop}</h2>${lead ? `\n        <p class="ve-lead">${lead}</p>` : ''}
      </div>
      <div class="ve-spec ve-measure-wide" data-methodologie>
        <dl>
${rijen
  .map(
    (r) => `          <dt class="ve-small">${r.wat}</dt>\n          <dd class="ve-body">${r.hoe}${
      r.nietGezegd ? ` <em>Wat dit niet zegt:</em> ${r.nietGezegd}` : ''
    }</dd>`
  )
  .join('\n')}
        </dl>${slot ? `\n        <p class="ve-small" style="margin-top:var(--ve-s-md)">${slot}</p>` : ''}
        ${bronregel(bronnen)}
      </div>
    </div>
  </section>`;
}

/** Een tekstsectie met kop. `prose` is al opgemaakte HTML. */
/* `bronnen` IS DE VIJFDE BOUWSTEEN DIE HEM KRIJGT, en daarmee is de rij
   compleet: directAntwoord(), faqSectie(), canvasband(), specs() en nu
   tekstsectie(). Poort 10 van audit.mjs zoekt een `data-bron`-alinea BINNEN de
   `<section>` die een cijfer draagt, en een tekstsectie is de plek waar een
   gegenereerde pagina haar cijfers in lopende tekst zet. Zonder deze parameter
   moest elke aanroeper `bronregel()` zelf aan zijn prose plakken — vijf keer
   dezelfde handeling op vijf plekken, en één vergeten plek is een blokkerende
   bevinding per pagina. */
export function tekstsectie({ id, kop, lead, prose, variant = '', bronnen = null }) {
  return `  <section class="ve-sec ve-sec--lg ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">
      <div class="ve-head">
        <h2 class="ve-h2">${kop}</h2>${lead ? `\n        <p class="ve-lead">${lead}</p>` : ''}
      </div>
      <div class="ve-prose">
${prose}${bronnen && bronnen.length ? `\n        ${bronregel(bronnen)}` : ''}
      </div>
    </div>
  </section>`;
}

/** Kaartenrij. kaarten: [{kop, tekst, route?, label?}]
    DEZELFDE FOUT ALS IN verwant(), EN ZE STOND HIER NOG.
    Deze bouwsteen wikkelde zijn kaarten in `ve-cols ve-cols--gap-xl` — letterlijk
    dezelfde string, zonder kolomtelling-modifier. De kolomregels in vibe.css
    hangen alleen aan .ve-cols--2 t/m --5, dus EEN kolom op elke breedte.
    Geteld op basis 8e3e5875: 56 rasters op 44 pagina's (kennis/ 15, sectoren/ 11,
    toepassingen/ 9, en 9 wortelpagina's), met 2 tot 12 kaarten per raster.
    Gemeten op /sectoren bij 1440px: vier rasters van 5, 5, 6 en 5 kaarten, elk
    1184px breed, sectiehoogtes 1398, 1422, 1714 en 1302px — samen 36% van de
    paginahoogte. Op /regios: 12 provinciekaarten in een kolom, 3805px hoog.
    Het ergste gevolg is niet de lege breedte maar de LEESMAAT: de kaarttekst
    liep over 1054px door, gemeten 99 tot 150 tekens per regel, terwijl het
    systeem zijn eigen leesbreedte op .ve-measure 42rem (672px) zet.
    `.ve-kaarten` draagt nu een eigen auto-fit raster. Geen vaste --N, want het
    kaartaantal loopt van 2 tot 12; auto-fit kan niet opnieuw vergeten worden. */
export function kaarten({ id, kop, lead, kaarten: lijst, variant = '' }) {
  const cellen = lijst
    .map((k) => {
      const binnen = `<h3 class="ve-h4">${k.kop}</h3>\n          <p class="ve-body" style="margin-top:.4rem">${k.tekst}</p>`;
      if (!k.route) return `        <div class="ve-kaart ve-kaart--ruim">\n          ${binnen}\n        </div>`;
      return `        <a class="ve-kaart ve-kaart--ruim ve-kaart--hover" href="${href(k.route)}">\n          ${binnen}\n          <span class="ve-link" style="display:inline-block;margin-top:var(--ve-s-md)">${k.label || 'Lees verder'}</span>\n        </a>`;
    })
    .join('\n');
  return `  <section class="ve-sec ve-sec--lg ${variant}"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">
      <div class="ve-head">
        <h2 class="ve-h2">${kop}</h2>${lead ? `\n        <p class="ve-lead">${lead}</p>` : ''}
      </div>
      <div class="ve-kaarten">
${cellen}
      </div>
    </div>
  </section>`;
}

/** Definitielijst met harde specificaties. rijen: [[term, waarde]] */
/* `bronnen` HOORT HIER OM DEZELFDE REDEN ALS BIJ directAntwoord() EN faqSectie().
   Een specificatieblok is per definitie een blok CIJFERS, en poort 10 van
   audit.mjs zoekt een `data-bron`-alinea binnen de `<section>` die een cijfer
   draagt. `noot` rendert gewone tekst en telt daar niet mee. Gemeten op
   7 december 2026: zonder deze parameter leverde elke terreinpagina met een
   cijfertabel één blokkerende bevinding op — 863 in één ketenrun. */
export function specs({ kop, rijen, noot, bronnen = null, variant = '' }) {
  /* Elk paar staat in een eigen <div> (geldig binnen <dl>): dat maakt een
     specificatieblad, tegels of een staafje per regel mogelijk zonder dat er
     één woord verandert. Een rij mag een derde element dragen,
     { aandeel: 0..1 }, voor een staafje dat de regels onderling vergelijkt;
     de waarde zelf blijft de tekst ernaast. */
  const balken = rijen.some((r) => r[2] && typeof r[2].aandeel === 'number');
  return `  <section class="ve-sec ve-sec--lg ve-sec--sunken ve-sec--line-y">
    <div class="ve-wrap">
      <div class="ve-spec ve-measure-wide${variant ? ` ve-spec--${variant}` : ''}">
        <div class="ve-spec__kop">${ic('meter')}<h2 class="ve-h4">${kop}</h2></div>
        <dl${balken ? ' class="ve-spec__balken"' : ''}>
${rijen.map(([t, w, x]) => `          <div class="ve-spec__rij"${x && typeof x.aandeel === 'number' ? ` style="--aandeel:${Math.round(Math.max(0, Math.min(1, x.aandeel)) * 1000) / 10}%"` : ''}><dt class="ve-small">${t}</dt>\n          <dd class="ve-body">${w}</dd></div>`).join('\n')}
        </dl>${noot ? `\n        <p class="ve-small" style="margin-top:var(--ve-s-md)">${noot}</p>` : ''}${
    bronnen && bronnen.length
      ? `\n        <div style="margin-top:var(--ve-s-md)">${bronregel(bronnen)}</div>`
      : ''
  }
      </div>
    </div>
  </section>`;
}

/** Zichtbare FAQ. De JSON-LD mag alleen deze vragen bevatten. */
/* `bronnen` HOORT HIER OM DE DERDE PLEK VAN HET AFBOUWPAD TE DEKKEN.
   Poort 10 van audit.mjs noemt in zijn eigen faalboodschap waar de bronregel
   ontbreekt: "een bronveld voor de opening, het directe antwoord en de FAQ".
   Een FAQ-antwoord draagt vaak precies het getal dat de lezer zocht — een
   loketdatum, een percentage, een maximum — en een antwoordmachine neemt zo'n
   antwoord los van de pagina over. Dan hoort de bron mee. */
export function faqSectie({ kop, vragen, bronnen = null }) {
  return `  <section class="ve-sec ve-sec--lg" id="vragen">
    <div class="ve-wrap">
      <div class="ve-head">
        <h2 class="ve-h2">${kop}</h2>
      </div>
      <div class="ve-faq">
${vragen
  .map(
    (v) => `        <details>
          <summary>${v.vraag}${ic('caret')}</summary>
          <p>${v.antwoord}</p>
        </details>`
  )
  .join('\n')}
      </div>${
    bronnen && bronnen.length
      ? `\n      <div style="margin-top:var(--ve-s-lg)">${bronregel(bronnen)}</div>`
      : ''
  }
    </div>
  </section>`;
}

/** Verwante links. groepen: [{kop, items:[{route, naam, tekst?}]}]
    Dit is de crawlbare interne-linkmotor: echte <a> in <main>. */
export function verwant(groepen) {
  /* ONTDUBBELEN TEGEN DE VASTE NAVIGATIE.
     Gemeten op vier pagina's bij 1440px: 'Verder lezen' droeg 18 tot 64 links
     en daarvan stonden er op elke pagina precies 11 OOK in de footer eronder.
     Dezelfde elf, pagina na pagina: /netcongestie, /systeem-energieopslag,
     /systeem-zonnepanelen, /systeem-laadpalen, /vibe-control en de rest van
     het hoofdmenu.

     Weghalen kost geen crawlbare link. Die routes staan al als echte <a> in
     NOSCRIPT_NAV hierboven, op elke gegenereerde pagina, dus de linkgraaf die
     poort 7 en poort 8 meten verandert er niet door. Wat verdwijnt is de
     herhaling vlak boven een footer die hetzelfde zegt. */
  const vast = new Set(NOSCRIPT_NAV.map(([r]) => String(r).replace(/^\/+/, '').replace(/\.html$/, '')));
  const schoon = groepen
    .map((g) => ({ ...g, items: (g.items || []).filter((i) => !vast.has(String(i.route).replace(/^\/+/, '').replace(/\.html$/, ''))) }))
    .filter((g) => g.items.length);

  /* DICHTHEID. Een groep met veel korte namen — de 50+ gemeenten op een
     provinciepagina — hoort in het dichte raster dat de provinciepagina's zelf
     al gebruiken (.ve-regios, auto-fill op 11rem). Gemeten vóór deze wijziging
     op regios/gelderland/arnhem: 64 links in een blok van 2.129px hoog, op een
     pagina van 10.620px. Dat is een vijfde van de pagina voor een linklijst. */
  const kolommen = schoon
    .map((g) =>
      g.items.length >= 8
        ? `        <div class="ve-verwant__groep ve-verwant__groep--breed">
          <p class="ve-verwant__kop">${g.kop}</p>
          <ul class="ve-regios">
${g.items.map((i) => `            <li><a href="${href(i.route)}">${esc(i.naam)}</a></li>`).join('\n')}
          </ul>
        </div>`
        : `        <div class="ve-verwant__groep">
          <p class="ve-verwant__kop">${g.kop}</p>
          <ul class="ve-verwant__lijst">
${g.items.map((i) => `            <li><a href="${href(i.route)}">${esc(i.naam)}</a></li>`).join('\n')}
          </ul>
        </div>`
    )
    .join('\n');
  if (!kolommen) return '';
  /* TWEE DEFECTEN DIE HIER ZATEN, BEIDE OP 396 PAGINA'S.
     1. De wikkel was `ve-cols ve-cols--gap-xl`, ZONDER kolomtelling-modifier. De
        mediaqueries in vibe.css gelden alleen voor .ve-cols--2 t/m --5, dus deze
        sectie bleef EEN KOLOM op elke breedte van 390 tot 1920px. Gemeten op
        /sectoren bij 1440px: 4 groepen, 23 links, sectiehoogte 1315px in een grid
        van 1184px breed, terwijl de breedste linktekst 279px is en de gemiddelde
        124px — 905px (76%) van de breedte bleef leeg.
        `.ve-verwant` draagt nu zijn eigen auto-fit raster. Dat is hier beter dan
        een vaste --N, want het aantal groepen varieert: 2 op 13 pagina's, 3 op 13,
        4 op 366, 5 op 3 en 6 op 1.
     2. De koppen droegen `ve-footer__kop`, en die zet color:#fff voor de DONKERE
        footer. Op deze lichte sectie was het contrast 1,00:1 — wit op wit, dus
        volledig onzichtbaar. 1.550 koppen over 396 pagina's. axe meldt dit als
        'incomplete' en niet als 'violation', dus geen enkele poort ving het.
     De links en hun bestemmingen zijn ongewijzigd; alleen de klassen en het
     raster veranderen. */
  return `  <section class="ve-sec ve-sec--lg ve-sec--paper ve-sec--line-t" id="verwant">
    <div class="ve-wrap">
      <div class="ve-head">
        <h2 class="ve-h2">Verder lezen</h2>
      </div>
      <div class="ve-verwant">
${kolommen}
      </div>
    </div>
  </section>`;
}

/** Afsluitende conversie. Gebruikt de bestaande, werkende paden. */
/** Een querystring uit een object, leeg wanneer er niets is. */
function queryreeks(q) {
  if (!q) return '';
  const paren = Object.entries(q).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!paren.length) return '';
  return '?' + paren.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&amp;');
}

/* `id` is OPTIONEEL en standaard afwezig, zodat de uitvoer van elke pagina die
   hem niet meegeeft byte-identiek blijft. Hij bestaat voor één doel: een
   hero-CTA die een product bij naam belooft, moet de bezoeker naar het blok
   kunnen brengen waar die belofte staat uitgeschreven én waar de knop staat
   die de context meeneemt. Zonder anker zou zo'n hero-knop een tweede
   bestemming nodig hebben, en dan heeft de pagina twee conversiepaden die
   elkaar beconcurreren — precies wat de regel bij `aanvraagformulier` in
   data/inhoud/SCHEMA.md verbiedt. */
export function conversie({ kop, tekst, primair, secundair, id = null }) {
  const p = primair || { route: 'contact', label: 'Plan een adviesgesprek' };
  return `  <section class="ve-sec ve-sec--xl"${id ? ` id="${id}"` : ''}>
    <div class="ve-wrap">
      <div class="ve-slot ve-slot--dark">
        <div class="ve-slot__inhoud">
          <h2 class="ve-h2">${kop}</h2>
          <p class="ve-lead" style="margin-top:var(--ve-s-md)">${tekst}</p>
          <div class="ve-row" style="margin-top:var(--ve-s-xl)">
            <a class="ve-btn ve-btn--primair ve-btn--lg" href="${href(p.route)}${queryreeks(p.query)}${p.anker || ''}">${p.label}${ic('pijl')}</a>${
    secundair
      ? `
            <a class="ve-btn ve-btn--ghost-dark ve-btn--lg" href="${href(secundair.route)}">${secundair.label}</a>`
      : ''
  }
          </div>
        </div>
      </div>
    </div>
  </section>`;
}

/* ============================================================================
   AANVRAAGFORMULIER — de enige echte conversiebestemming naast /contact
   ----------------------------------------------------------------------------
   Gemeten op 2026-11-29: 698 knoppen met het label "Vraag een energiescan aan"
   op 349 regiopagina's, alle naar /contact — een generiek contactformulier.
   /energieadvies, dat de scan- en analyse-intentie bezit, had zelf geen enkel
   <form> en wees met hetzelfde label dóór naar /contact. Er bestond dus geen
   energiescan: niet als product, niet als formulier.

   Dit blok maakt van die bestemming een werkende conversie, met hetzelfde
   contract dat sinds 1db91b0 (16 sep 2026) in productie staat: POST JSON naar
   /api/public/site/lead met lead_type, site, page_url, referrer en metadata.
   Tenancy komt server-authoritatief uit de Origin.

   DRIE DINGEN DIE HIER MET OPZET ANDERS ZIJN DAN OP contact.html:

   1 · De drempel. Twee verplichte velden, naam en e-mail. Het oude blok vroeg
       om het kwartiersprofiel, de aansluitwaarde EN het gecontracteerde
       transportvermogen voordat er iets kon gebeuren. Dat zijn precies de
       gegevens die tot de commerciële verdieping horen, niet tot de eerste
       drempel. Ze worden gevraagd als er iets te rekenen valt.

   2 · De herkomst. ?van= draagt de route van de pagina waar de bezoeker op
       klikte, ?p= de propositie. Beide gaan mee als metadata, zodat de lead
       vooraf verrijkt is en niemand hoeft te herhalen wat wij al weten.

   3 · De rol. Een particulier of appartementseigenaar hoeft geen organisatie
       te verstrekken; dat veld verdwijnt dan in plaats van optioneel te
       blijven staan.

   De belofte is een MENSELIJK opgevolgde aanvraag met een genoemde termijn, en
   dat staat er letterlijk. Zodra de Report Engine landt wordt dit een
   automatisch rapport — tot die tijd mag het niet zo worden gepresenteerd.
   ========================================================================== */
export function aanvraagformulier({ kop, belofte, termijn = 'binnen twee werkdagen' } = {}) {
  /* De .ct-*-regels stonden UITSLUITEND in de inline <style> van contact.html
     en niet in vibe/vibe.css. Gemeten: 0 treffers op 'ct-honing' in vibe.css,
     0 <style>-blokken in de gegenereerde pagina. Daardoor stond de honeypot
     als zichtbaar tekstveld met het label 'Laat dit veld leeg' boven de
     verzendknop, en was het hele formulier ongestyled. Een honeypot die de
     bezoeker ziet, vult de bezoeker in — en dan wordt elke echte aanvraag als
     bot behandeld. */
  return `  <style>
    #aanvraag .ct-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--ve-s-md)}
    #aanvraag .ct-veld{display:flex;flex-direction:column;gap:.375rem}
    #aanvraag .ct-veld--breed{grid-column:1/-1}
    #aanvraag .ct-veld label{font-size:.875rem;font-weight:600;opacity:.9}
    #aanvraag .ct-veld input,#aanvraag .ct-veld select,#aanvraag .ct-veld textarea{
      width:100%;padding:.75rem .875rem;border:1px solid rgba(255,255,255,.28);border-radius:.5rem;
      background:rgba(255,255,255,.06);color:inherit;font:inherit;min-height:2.75rem}
    #aanvraag .ct-veld textarea{min-height:6rem;resize:vertical}
    #aanvraag .ct-veld input:focus-visible,#aanvraag .ct-veld select:focus-visible,#aanvraag .ct-veld textarea:focus-visible{
      outline:2px solid currentColor;outline-offset:2px}
    /* De honeypot hoort voor een mens onvindbaar te zijn en voor een
       schermlezer niet bestaand. clip-path en niet display:none, want een deel
       van de bots slaat velden met display:none over. */
    #aanvraag .ct-honing{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
    #aanvraag .ct-status{grid-column:1/-1;margin:0;min-height:1.5rem}
    #aanvraag .ct-status--goed{color:#8ef0b8}
    #aanvraag .ct-status--fout{color:#ffb4a8}
    @media (max-width:40rem){#aanvraag .ct-form{grid-template-columns:1fr}}
  </style>
  <section class="ve-sec ve-sec--xl" id="aanvraag">
    <div class="ve-wrap">
      <div class="ve-slot ve-slot--dark">
        <div class="ve-slot__inhoud">
          <h2 class="ve-h2" id="ea-kop">${esc(kop || 'Vraag een energieadvies aan')}</h2>
          <p class="ve-lead" style="margin-top:var(--ve-s-md)" id="ea-belofte">${esc(
            belofte ||
              'Laat weten waar het om gaat. Wij kijken naar uw locatie, uw netbeheerder en uw situatie en komen bij u terug met wat er mogelijk is — en waar de grens ligt.'
          )} U hoort <strong>${esc(termijn)}</strong> van ons.</p>
          <p class="ve-body" style="margin-top:var(--ve-s-sm);opacity:.85">U hoeft nu geen kwartierdata, aansluitwaarde of jaarverbruik te hebben. Die vragen wij pas als er iets te rekenen valt.</p>

          <form id="ea-formulier" class="ct-form" style="margin-top:var(--ve-s-xl)" novalidate>
            <div class="ct-veld">
              <label for="ea-naam">Uw naam <span aria-hidden="true">*</span></label>
              <input type="text" id="ea-naam" name="naam" autocomplete="name" required>
            </div>
            <div class="ct-veld">
              <label for="ea-email">E-mailadres <span aria-hidden="true">*</span></label>
              <input type="email" id="ea-email" name="email" autocomplete="email" required>
            </div>
            <div class="ct-veld">
              <label for="ea-rol">U vraagt dit aan als</label>
              <select id="ea-rol" name="rol">
                <option value="">Maakt niet uit of weet ik niet</option>
                <option value="zakelijk">Ondernemer of bedrijf</option>
                <option value="vastgoedeigenaar">Vastgoedeigenaar of belegger</option>
                <option value="vastgoedbeheerder">Vastgoedbeheerder</option>
                <option value="vve">VvE-bestuurder of -beheerder</option>
                <option value="corporatie">Woningcorporatie</option>
                <option value="particulier">Particulier of appartementseigenaar</option>
              </select>
            </div>
            <div class="ct-veld" id="ea-bedrijf-veld">
              <label for="ea-bedrijf">Organisatie</label>
              <input type="text" id="ea-bedrijf" name="bedrijf" autocomplete="organization">
            </div>
            <div class="ct-veld">
              <label for="ea-locatie">Adres of gebied</label>
              <input type="text" id="ea-locatie" name="locatie" autocomplete="street-address" placeholder="Een adres, of alleen de gemeente">
            </div>
            <div class="ct-veld">
              <label for="ea-tel">Telefoonnummer</label>
              <input type="tel" id="ea-tel" name="tel" autocomplete="tel">
            </div>
            <div class="ct-veld ct-veld--breed">
              <label for="ea-bericht">Waar gaat het om?</label>
              <textarea id="ea-bericht" name="bericht" rows="4" placeholder="Bijvoorbeeld: wij willen laadpunten bijplaatsen maar onze aansluiting zit vol."></textarea>
            </div>
            <div class="ct-honing" aria-hidden="true">
              <label for="ea-company">Laat dit veld leeg</label>
              <input type="text" id="ea-company" name="company" tabindex="-1" autocomplete="off">
            </div>
            <div class="ct-veld ct-veld--breed">
              <button class="ve-btn ve-btn--primair ve-btn--lg" type="submit" id="ea-verstuur">Vraag het advies aan${ic('pijl')}</button>
              <p class="ct-status" id="ea-status" role="status" aria-live="polite"></p>
            </div>
          </form>
        </div>
      </div>
    </div>
  </section>
  <script>
(function () {
  var EINDPUNT = (window.VIBE_LEAD && window.VIBE_LEAD.endpoint) || 'https://dashboard.vibeenergy.nl/api/public/site/lead';
  var START = Date.now();
  var form = document.getElementById('ea-formulier');
  var status = document.getElementById('ea-status');
  var knop = document.getElementById('ea-verstuur');
  if (!form) return;

  /* Spiegelt scripts/seo/lib/conversiepropositie.mjs. Een onbekende of
     ontbrekende propositie valt terug op de algemene tekst die al in de HTML
     staat — nooit op een foutmelding, want de bezoeker kan er niets aan doen. */
  var PROPOSITIES = {
    gebiedsadvies: { kop: 'Vraag een energieadvies voor dit gebied aan', lead_type: 'contact', belofte: 'Wij kijken naar deze regio: welke netbeheerder er zit, waar de knelpunten liggen en welke ingrepen hier aantoonbaar werken.' },
    pandadvies: { kop: 'Vraag een energieadvies voor uw pand aan', lead_type: 'contact', belofte: 'Wij kijken naar uw pand en uw gemeente, en komen terug met wat er binnen de bestaande aansluiting mogelijk is.' },
    netcongestie: { kop: 'Vraag een netcongestie-analyse aan', lead_type: 'netcongestie', belofte: 'Wij zoeken op welke netbeheerder u heeft, wat daar de status is voor afname en teruglevering, en welke contractvormen er voor uw situatie bestaan.' },
    oplossingadvies: { kop: 'Vraag een energieadvies aan', lead_type: 'contact', belofte: 'Wij kijken of deze oplossing bij uw situatie past, en wat ervoor nodig is.' }
  };

  var params = new URLSearchParams(location.search);
  var van = params.get('van') || '';
  var propKey = params.get('p') || '';
  var prop = PROPOSITIES[propKey] || null;

  if (prop) {
    var kopEl = document.getElementById('ea-kop');
    var belofteEl = document.getElementById('ea-belofte');
    if (kopEl) kopEl.textContent = prop.kop;
    if (belofteEl) belofteEl.textContent = prop.belofte + ' U hoort binnen twee werkdagen van ons.';
  }

  var rol = document.getElementById('ea-rol');
  var bedrijfVeld = document.getElementById('ea-bedrijf-veld');
  function rolToegepast() {
    if (!rol || !bedrijfVeld) return;
    var particulier = rol.value === 'particulier';
    bedrijfVeld.hidden = particulier;
    if (particulier) document.getElementById('ea-bedrijf').value = '';
  }
  if (rol) rol.addEventListener('change', rolToegepast);
  rolToegepast();

  function meld(tekst, soort) {
    status.textContent = tekst;
    status.className = 'ct-status' + (soort ? ' ct-status--' + soort : '');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!form.reportValidity()) return;
    if (knop.dataset.bezig === '1') return;
    knop.dataset.bezig = '1';
    knop.disabled = true;
    var oorspronkelijk = knop.innerHTML;
    knop.textContent = 'Versturen\\u2026';
    meld('', '');

    var data = Object.fromEntries(new FormData(form).entries());
    var honing = data.company || '';
    delete data.company;

    data.lead_type = (prop && prop.lead_type) || 'contact';
    data.site = 'vibe';
    data.page_url = location.href;
    data.referrer = document.referrer || '';
    data.metadata = {
      form_id: 'energieadvies',
      propositie: propKey || 'onbepaald',
      herkomst_route: van,
      elapsed_ms: Date.now() - START,
      company: honing
    };

    fetch(EINDPUNT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(data)
    })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (j) { return { r: r, j: j }; });
      })
      .then(function (res) {
        /* SUCCES IS NIET HTTP 200. Alleen een door het platform duurzaam
           opgeslagen lead telt: ok === true EN een leadId. contact.html doet
           dit sinds 1db91b0 en zegt er letterlijk bij dat het bewust
           ongewijzigd is — en ik liep daar langs. Zonder deze controle leest de
           bezoeker 'Dank u wel' bij 200 + {ok:false} en is de aanvraag weg.
           De eigen brochure-API bewijst in haar eigen tests dat 200 hier niet
           'opgeslagen' betekent: 'honeypot -> 200 zonder mail' is een groene
           test. */
        if (!res.r.ok || !res.j || res.j.ok !== true || !res.j.leadId) throw new Error('niet bevestigd');
        /* reset() en niet hidden: bij een latere fout kan de bezoeker opnieuw
           versturen zonder alles opnieuw te typen. */
        form.reset();
        meld('Dank u wel. Uw aanvraag is ontvangen; u hoort binnen twee werkdagen van ons.', 'goed');
        if (window.dataLayer) {
          window.dataLayer.push({ event: 'vibe_lead', lead_type: data.lead_type, propositie: data.metadata.propositie, herkomst_route: van });
        }
      })
      .catch(function () {
        knop.dataset.bezig = '';
        knop.disabled = false;
        knop.innerHTML = oorspronkelijk;
        meld('Het versturen is niet gelukt. Mail uw vraag naar info@vibeenergy.nl of bel +31 85 060 0489.', 'fout');
      });
  });
})();
  </script>`;
}

/** Bronregel onder een feit. Verplicht zodra er een cijfer of status staat. */
export function bronregel(bronnen) {
  if (!bronnen || !bronnen.length) return '';
  const items = bronnen
    .map((b) =>
      b.url
        ? `<a class="ve-link" href="${esc(b.url)}" rel="nofollow noopener" target="_blank">${esc(b.naam)}</a>${b.datum ? ` (${esc(b.datum)})` : ''}`
        : `${esc(b.naam)}${b.datum ? ` (${esc(b.datum)})` : ''}`
    )
    .join(' &middot; ');
  return `<p class="ve-small" data-bron>Bron: ${items}</p>`;
}
