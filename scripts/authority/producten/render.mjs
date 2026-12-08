/* ============================================================================
   AUTHORITY-PRODUCTEN — DE UITGIFTE: ÉÉN RENDERER VOOR ALLE PRODUCTEN
   ----------------------------------------------------------------------------
   §27 vraagt overzichtspagina's, productpagina's, filters, vergelijkingen,
   grafieken, kaarten waar relevant, bronvermeldingen, methodologie,
   actualiteitsinformatie, interne links, contextspecifieke CTA's en
   SEO-metadata. Dat is één pagina-apparaat, niet vier. Daarom staat hier één
   renderer die elk product in dezelfde vorm uitgeeft, en dragen de
   productmodules alleen hun eigen inhoud.

   ──────────────────── VIER KEUZES DIE UITLEG VERDIENEN ─────────────────────

   1  DE FILTERS ZIJN PAGINA'S EN GEEN SCRIPT.
      `bulletin.mjs` legt vast waarom een lokaal artefact geen script en geen
      externe verwijzing draagt: "een lokale pagina die een externe host
      aanroept, is een lokale pagina die dat bezoek doorgeeft." Een
      filterscript zou dat niet schenden, maar het verbergt wél rijen zonder
      dat de lezer het AANTAL van de verborgen groep ziet. Een filterpagina
      per waarde draagt dat aantal in de kop, is zonder JavaScript bruikbaar
      en levert tegelijk de interne links die §27 vraagt.

   2  DE GRAFIEKEN ZIJN HTML EN CSS, GEEN SVG-LIBRARY EN GEEN AFBEELDING.
      Een staaf is een `<td>` met een breedte in procenten. Daardoor staat het
      GETAL altijd naast de staaf — een grafiek waarvan je de waarde niet kunt
      lezen, is in een informatieproduct een illustratie. De kaart is wél
      inline SVG, want een punt op een coördinaat is geen tabelrij.

   3  DE KAART IS EEN PUNTENKAART EN GEEN VLAKKENKAART, en dat staat er ook bij.
      `data/geo/gemeenten.json` draagt per gemeente een centroïde (lon/lat) en
      GEEN polygoon. Een punt is dus het enige wat waargemaakt kan worden; een
      gekleurd vlak zou een grens suggereren die in dit bestand niet zit.

   4  ER STAAT GEEN `license` IN DE JSON-LD, en dat is geen vergeetpunt.
      De rechtspositie van deze producten verschilt PER BRON: in
      `gemeentelijke-energieprofielen` staan vier bronnen op `publiek: true`,
      in `subsidie-en-wetgevingsmonitor` staat `rvo_subsidies` op
      `publiek: false`. Eén `license`-veld zou daar één antwoord van maken.
      De volledige positie staat in het licentieblok van elke pagina.

   DE PAGINA'S DRAGEN `noindex, nofollow, noarchive` EN NUL EXTERNE BRONNEN in
   opmaak of script. Zij worden naar `uitvoer/authority/producten/` geschreven;
   `railpack.json` sluit `uitvoer` en `uitvoer/**` uit van het gepubliceerde
   artefact (gemeten op 3 december 2026). Publiceren is in deze ronde niet
   toegestaan, en deze renderer heeft geen vlag die het doet.
   ========================================================================== */
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cijfertekst, bronregel, heeftWaarde } from './getal.mjs';
import { UITGIFTE } from './licentiepoort.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');
export const UITVOERMAP = join(WORTEL, 'uitvoer', 'authority', 'producten');

const NL = new Intl.NumberFormat('nl-NL');

/** HTML-ontsnapping. Dezelfde functie als in bulletin.mjs, met opzet gelijk. */
export function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Een bestandsnaamveilige sleutel.
 *
 * WEIGERT NIET MAAR VERVANGT, en dat is hier de juiste keuze: anders dan bij
 * `padVan()` in gebiedsprofielen/opslag.mjs komt de invoer hier uit onze eigen
 * registers (een status, een familienaam, een provincienaam) en niet van een
 * gebruiker. Een provincie heet 'Fryslân' en dat moet een bestandsnaam kunnen
 * worden; een weigering zou de filterpagina laten vervallen.
 */
export function slug(s) {
  return String(s ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'zonder-naam';
}

/* ------------------------------------------------------------------- OPMAAK */

const CSS = `
  :root { color-scheme: light dark; --rand: #d8d8d8; --zacht: #666; --staaf: #1d6f42; }
  * { box-sizing: border-box; }
  body { font: 16px/1.6 system-ui, sans-serif; max-width: 62rem; margin: 0 auto; padding: 2rem 1rem; }
  h1 { font-size: 1.7rem; line-height: 1.2; margin: .2rem 0 .4rem; }
  h2 { font-size: 1.2rem; margin-top: 2.5rem; border-bottom: 1px solid var(--rand); padding-bottom: .3rem; }
  h3 { font-size: 1.02rem; margin: 1.4rem 0 .3rem; }
  p.onder { color: var(--zacht); margin: 0 0 1.2rem; }
  nav.kruimels { font-size: .85rem; color: var(--zacht); margin-bottom: 1rem; }
  nav.kruimels a { color: inherit; }
  .stand { border: 2px solid currentColor; padding: .6rem .8rem; font-weight: 600; margin: 0 0 1rem; }
  .stand.gesloten { border-style: dashed; }
  .voorbehoud { border-left: 3px solid var(--rand); padding-left: 1rem; color: var(--zacht); }
  .cijfers { display: grid; gap: .8rem; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); }
  .cijfer { border: 1px solid var(--rand); border-radius: .5rem; padding: .7rem .8rem; }
  .cijfer .titel { font-size: .8rem; text-transform: uppercase; letter-spacing: .06em; color: var(--zacht); }
  .cijfer .waarde { font-size: 1.35rem; font-weight: 700; }
  .cijfer .leeg { font-size: 1rem; font-weight: 600; color: var(--zacht); }
  .cijfer .bron { font-size: .78rem; color: var(--zacht); margin-top: .3rem; }
  .cijfer .letop { font-size: .78rem; margin-top: .3rem; }
  table { border-collapse: collapse; width: 100%; font-size: .9rem; }
  th, td { text-align: left; vertical-align: top; padding: .3rem .5rem; border-bottom: 1px solid var(--rand); }
  th { font-size: .78rem; text-transform: uppercase; letter-spacing: .05em; color: var(--zacht); }
  td.getal, th.getal { text-align: right; white-space: nowrap; }
  td.leeg { color: var(--zacht); font-style: italic; }
  .wrap { overflow-x: auto; }
  .staafcel { width: 55%; }
  .staaf { background: var(--staaf); height: .7rem; border-radius: .2rem; display: block; }
  ul { padding-left: 1.2rem; } li { margin: .3rem 0; }
  ul.kaal { list-style: none; padding-left: 0; }
  ul.handelingen { list-style: none; padding-left: 0; }
  ul.handelingen li { margin: .5rem 0; }
  ul.handelingen a { font-weight: 700; }
  a { word-break: break-word; }
  .quote { color: var(--zacht); border-left: 2px solid var(--rand); padding-left: .7rem; margin: .4rem 0; }
  .gaten li { color: var(--zacht); }
  footer { margin-top: 3rem; border-top: 1px solid var(--rand); padding-top: 1rem; color: var(--zacht); font-size: .85rem; }
  .credit { font-weight: 600; color: inherit; }
`;

/* ==========================================================================
   DE MACHINELAAG SPRAK HAAR EIGEN ZICHTBARE BRONREGEL TEGEN
   --------------------------------------------------------------------------
   Twee velden in de JSON-LD beweerden iets anders dan dezelfde pagina
   zichtbaar vertelde, en §25 vraagt juist om bronvermeldingen en
   actualiteitsdatums in de machinelaag.

   1 `citation` DROEG INTERNE REGISTERSLEUTELS. Er stond
     `posten.map(p => p.sleutel)`, dus 'transportvormenregister' en
     'netbeheerder_register' — namen uit onze eigen rechtentabel, die voor een
     machinelezer een bron aanwijzen die niet bestaat. De zichtbare bronregel
     op dezelfde pagina noemt wél de echte bron. `citatie()` gebruikt daarom
     de CREDIT (de vastgelegde naamsvermelding) of de leesbare NAAM van de
     bron, en laat een bron die geen van beide draagt WEG. Liever geen citaat
     dan een interne sleutel die als bronnaam leest.

   2 `temporalCoverage` WAS DE RENDERDATUM. Die eigenschap zegt welke PERIODE
     de gegevens dekken, niet wanneer het bestand is gemaakt — dat laatste
     staat al in `dateModified`. `dekkingsperiode()` leidt hem af uit de
     meetdatums die de cijfers en verdelingen zelf dragen (`gemeten`), als een
     ISO-interval. Draagt geen enkel onderdeel een meetdatum, dan staat de
     eigenschap er NIET: een periode die niet is gemeten, hoort niet in de
     machinelaag.
   ========================================================================== */

/** De meetdatums die dit product werkelijk draagt, ontdubbeld en gesorteerd. */
export function meetdatums(product) {
  const uit = new Set();
  const voegToe = (d) => { if (/^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))) uit.add(String(d)); };
  const loop = (knoop, diepte = 0) => {
    if (!knoop || diepte > 6) return;
    if (Array.isArray(knoop)) { for (const k of knoop) loop(k, diepte + 1); return; }
    if (typeof knoop !== 'object') return;
    voegToe(knoop.gemeten);
    for (const sleutel of ['cijfers', 'verdeling', 'grafieken', 'items', 'onderdelen']) {
      if (knoop[sleutel]) loop(knoop[sleutel], diepte + 1);
    }
  };
  loop(product);
  return [...uit].sort();
}

/**
 * `temporalCoverage`, of niets.
 *
 * Eén meetdatum geeft die datum; meer geven een ISO-interval `vroegste/laatste`.
 * Geen meetdatum geeft een LEEG object, zodat de eigenschap uit de JSON-LD
 * wegvalt in plaats van de renderdatum te beweren.
 */
export function dekkingsperiode(product) {
  const d = meetdatums(product);
  if (!d.length) return {};
  return { temporalCoverage: d.length === 1 ? d[0] : `${d[0]}/${d[d.length - 1]}` };
}

/**
 * `citation`, of niets.
 *
 * Per bron de vastgelegde naamsvermelding of de leesbare naam, als
 * `CreativeWork`. Een bron zonder beide wordt niet geciteerd — zie de
 * toelichting hierboven.
 */
export function citatie(product) {
  const posten = product?.uitgifte?.posten || [];
  const werken = [];
  for (const p of posten) {
    const naam = p.credit || p.naam || null;
    if (!naam) continue;
    const werk = { '@type': 'CreativeWork', name: naam };
    if (p.licentie_url) werk.license = p.licentie_url;
    if (!werken.some((w) => w.name === werk.name)) werken.push(werk);
  }
  return werken.length ? { citation: werken } : {};
}

/**
 * Eén zelfstandige pagina.
 *
 * DE SEO-METADATA STAAT HIER EN NERGENS ANDERS, zodat elke pagina van elk
 * product dezelfde set draagt: titel, omschrijving, robots, taal, Open Graph
 * en een JSON-LD `Dataset`. Zie keuze 4 in de kop voor wat er NIET in staat.
 */
function pagina({ seo, kop, kruimels = [], inhoud, peildatum, product }) {
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: seo.titel,
    description: seo.omschrijving,
    inLanguage: seo.taal || 'nl',
    /* `dateModified` IS WEL DE PEILDATUM. Dat is de dag waarop dit bestand is
       samengesteld, en dat is precies wat die eigenschap betekent. */
    dateModified: peildatum,
    creator: { '@type': 'Organization', name: 'Vibe Energy' },
    ...citatie(product),
    ...dekkingsperiode(product),
  };
  return `<!doctype html>
<html lang="${esc(seo.taal || 'nl')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="${esc(seo.robots || 'noindex, nofollow, noarchive')}">
<title>${esc(seo.titel)}</title>
<meta name="description" content="${esc(seo.omschrijving)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(seo.titel)}">
<meta property="og:description" content="${esc(seo.omschrijving)}">
<meta property="og:locale" content="nl_NL">
<script type="application/ld+json">${JSON.stringify(jsonld, null, 1)}</script>
<style>${CSS}</style>
</head>
<body>
${kruimels.length ? `<nav class="kruimels">${kruimels.map((k) => (k.pad ? `<a href="${esc(k.pad)}">${esc(k.titel)}</a>` : esc(k.titel))).join(' › ')}</nav>` : ''}
<p class="stand${product?.uitgifte?.stand === UITGIFTE.GESLOTEN ? ' gesloten' : ''}">Lokaal bestand.
Dit product is niet gepubliceerd en niet verzonden. Stand: ${esc(product?.uitgifte?.stand || UITGIFTE.INTERN)}.</p>
<h1>${esc(kop)}</h1>
${inhoud}
</body>
</html>
`;
}

/* --------------------------------------------------------------- ONDERDELEN */

function cijferkaart(c) {
  const leeg = !heeftWaarde(c);
  return `  <div class="cijfer">
    <div class="titel">${esc(c.titel)}</div>
    <div class="${leeg ? 'leeg' : 'waarde'}">${esc(cijfertekst(c))}</div>
    ${bronregel(c) ? `<div class="bron">${esc(bronregel(c))}</div>` : ''}
    ${c.let_op ? `<div class="letop">Let op: ${esc(c.let_op)}</div>` : ''}
    ${c.credit ? `<div class="bron credit">${esc(c.credit)}</div>` : ''}
  </div>`;
}

function cijferblok(lijst) {
  if (!lijst?.length) return '';
  return `<div class="cijfers">\n${lijst.map(cijferkaart).join('\n')}\n</div>`;
}

/** Een staafdiagram als tabel. Het getal staat altijd naast de staaf. */
function grafiek(g) {
  if (!g.posten?.length) {
    return `<h3>${esc(g.titel)}</h3>\n<p class="onder">${esc(g.waarom_leeg || 'geen posten, zonder opgegeven reden')}</p>`;
  }
  const max = Math.max(...g.posten.map((p) => Number(p.waarde) || 0), 0) || 1;
  const rijen = g.posten.map((p) => {
    const breedte = Math.max(1, Math.round((Number(p.waarde) / max) * 100));
    return `    <tr><th scope="row">${esc(p.label)}</th>
      <td class="staafcel"><span class="staaf" style="width:${breedte}%"></span></td>
      <td class="getal">${esc(typeof p.waarde === 'number' ? NL.format(p.waarde) : p.waarde)}${g.eenheid ? ` ${esc(g.eenheid)}` : ''}</td></tr>`;
  }).join('\n');
  return `<h3>${esc(g.titel)}</h3>
<div class="wrap"><table>
  <caption class="onder">${esc([g.bron ? `Bron: ${g.bron}` : null, g.gemeten ? `gemeten ${g.gemeten}` : null, g.dekking].filter(Boolean).join(' · '))}</caption>
  <tbody>
${rijen}
  </tbody>
</table></div>
${g.let_op ? `<p class="onder">Let op: ${esc(g.let_op)}</p>` : ''}`;
}

/**
 * De puntenkaart. Eén cirkel per gebied op zijn centroïde.
 *
 * DE SCHAAL IS DE WORTEL VAN DE WAARDE en niet de waarde zelf: een cirkel
 * waarvan de RADIUS lineair met de waarde groeit, groeit in OPPERVLAK
 * kwadratisch en overdrijft het verschil dus. Dat staat ook in de legenda.
 */
function kaart(k) {
  if (!k?.punten?.length) {
    return `<h3>${esc(k?.titel || 'Kaart')}</h3>\n<p class="onder">${esc(k?.waarom_leeg || 'geen punten, zonder opgegeven reden')}</p>`;
  }
  const B = 520;
  const H = 620;
  const lons = k.punten.map((p) => p.lon);
  const lats = k.punten.map((p) => p.lat);
  const lon0 = Math.min(...lons);
  const lon1 = Math.max(...lons);
  const lat0 = Math.min(...lats);
  const lat1 = Math.max(...lats);
  const maxW = Math.max(...k.punten.map((p) => Number(p.waarde) || 0), 0) || 1;
  const x = (lon) => (20 + ((lon - lon0) / (lon1 - lon0 || 1)) * (B - 40)).toFixed(1);
  const y = (lat) => (20 + (1 - (lat - lat0) / (lat1 - lat0 || 1)) * (H - 40)).toFixed(1);
  const r = (w) => (2 + Math.sqrt((Number(w) || 0) / maxW) * 12).toFixed(1);
  const cirkels = k.punten.map((p) => `    <circle cx="${x(p.lon)}" cy="${y(p.lat)}" r="${r(p.waarde)}"><title>${esc(`${p.label}: ${NL.format(p.waarde)} ${k.eenheid || ''}`.trim())}</title></circle>`).join('\n');
  return `<h3>${esc(k.titel)}</h3>
<div class="wrap">
<svg viewBox="0 0 ${B} ${H}" width="${B}" height="${H}" role="img"
     aria-label="${esc(`${k.titel} — ${k.punten.length} punten`)}"
     style="max-width:100%;height:auto;fill:currentColor;fill-opacity:.35;stroke:currentColor;stroke-opacity:.5">
${cirkels}
</svg>
</div>
<p class="onder">${esc([k.bron ? `Bron: ${k.bron}` : null, k.gemeten ? `gemeten ${k.gemeten}` : null, k.dekking].filter(Boolean).join(' · '))}</p>
<p class="onder">${esc(k.legenda || '')}</p>`;
}

function vergelijkingsblok(v) {
  if (!v) return '';
  return `<h2>${esc(v.titel)}</h2>
<div class="wrap"><table>
  <thead><tr><th>&nbsp;</th>${v.kolommen.map((k) => `<th>${esc(k.label)}</th>`).join('')}</tr></thead>
  <tbody>
${v.rijen.map((r) => `    <tr><th scope="row">${esc(r.label)}</th>${r.cellen.map((c) => `<td class="${c.leeg ? 'leeg' : ''}" title="${esc(c.titel || '')}">${esc(c.tekst)}</td>`).join('')}</tr>`).join('\n')}
  </tbody>
</table></div>
<p class="onder">${esc(v.lege_cel_betekent)}</p>
${v.landelijk_niet_in_de_tabel ? `<p class="onder">${esc(v.landelijk_niet_in_de_tabel)}</p>` : ''}`;
}

function licentieblok(product) {
  const u = product.uitgifte;
  return `<h2>Rechten, licentie en bronvermelding</h2>
<p>${esc(u.waarom)}</p>
<div class="wrap"><table>
  <thead><tr><th>Bron</th><th>Waarvoor</th><th>Openbaar</th><th>Licentie</th></tr></thead>
  <tbody>
${(u.posten || []).map((p) => `    <tr><th scope="row">${esc(p.sleutel)}</th><td>${esc(p.waarvoor)}</td>
      <td>${p.publiek ? 'ja' : 'nee'}</td><td>${esc(p.licentie || p.waarom || 'niet gemeten')}</td></tr>`).join('\n')}
  </tbody>
</table></div>
${(u.voorwaarden || []).length ? `<h3>Voorwaarden die bij deze bronnen horen</h3>\n<ul>${u.voorwaarden.map((v) => `<li>${esc(v)}</li>`).join('')}</ul>` : ''}
${(u.credits || []).length
    ? `<h3>Bronvermelding, letterlijk zoals voorgeschreven</h3>\n<ul class="kaal">${u.credits.map((c) => `<li class="credit">${esc(c)}</li>`).join('')}</ul>`
    : '<h3>Bronvermelding</h3>\n<p class="onder">Dit product gebruikt geen gegevens waarvoor een bronvermelding is voorgeschreven.</p>'}`;
}

function gatenblok(gaten) {
  if (!gaten?.length) return '';
  return `<h2>Wat hier niet in staat, en waarom</h2>
<ul class="gaten">
${gaten.map((g) => `  <li><strong>${esc(g.wat)}</strong> — ${esc(g.waarom)}</li>`).join('\n')}
</ul>`;
}

function agendablok(agenda) {
  if (!agenda?.length) return '';
  return `<h2>Wat eraan komt</h2>
<div class="wrap"><table>
  <thead><tr><th>Datum</th><th class="getal">Dagen</th><th>Wat</th><th>Bron</th></tr></thead>
  <tbody>
${agenda.map((a) => `    <tr><th scope="row">${esc(a.datum)}</th><td class="getal">${esc(NL.format(a.dagen))}</td>
      <td>${esc(a.wat)}${a.waarom ? `<br><span class="onder">${esc(a.waarom)}</span>` : ''}</td>
      <td class="onder">${esc(a.bron)}${a.gemeten ? ` · gemeten ${esc(a.gemeten)}` : ''}</td></tr>`).join('\n')}
  </tbody>
</table></div>`;
}

/* ==========================================================================
   DE CTA — EEN HANDELING EN NIET EEN ALINEA
   --------------------------------------------------------------------------
   GEMETEN OP 4 DECEMBER 2026, vóór deze wijziging: de CTA stond op 8 van de
   460 bestanden (de vier productpagina's en hun vier Markdowns) en droeg NUL
   verwijzingen naar enige route van de website. §27 vraagt contextspecifieke
   CTA's; een kop met twee alinea's is geen CTA maar een mededeling.

   DAAROM DRAAGT ELKE CTA NU `handelingen`: een lijst met per regel een PAD OP
   DE WEBSITE, een label en de reden. De paden zijn WORTELRELATIEF (`/…`) en
   dus geen verwijzing binnen de uitgifte: zij wijzen naar bestanden van deze
   repository. Poort Q9 toetst dat elk pad daar werkelijk bestaat, en poort Q8
   is uitgebreid zodat hij een websiteroute niet als gebroken interne link
   leest — die twee hoorden samen te veranderen, anders maakt de ene de andere
   rood.

   CONTEXTSPECIFIEK BETEKENT HIER: de ROUTE verschilt per product, en op een
   itempagina staat erbij waar de stap over gaat. Een querystring zetten wij er
   niet bij: de parameterconventie van de website staat in
   `scripts/seo/conversie.mjs` en een zelfverzonnen waarde zou daar niets
   betekenen. */
function handelingenlijst(handelingen, context = null) {
  if (!handelingen?.length) return '';
  return `<ul class="handelingen">
${handelingen.map((h) => `  <li><a href="${esc(h.pad)}">${esc(h.label)}</a>${h.waarom ? ` — ${esc(h.waarom)}` : ''}</li>`).join('\n')}
</ul>${context ? `\n<p class="onder">Deze stap gaat hier over ${esc(context)}.</p>` : ''}`;
}

function ctablok(cta, { context = null } = {}) {
  if (!cta) return '';
  return [
    `<h2>${esc(cta.kop)}</h2>`,
    `<p>${esc(cta.tekst)}</p>`,
    handelingenlijst(cta.handelingen, context),
    `<p class="onder">Waarom deze belofte waargemaakt kan worden: ${esc(cta.waarmaakbaar_omdat)}</p>`,
  ].filter(Boolean).join('\n');
}

function linkblok(links, kop = 'Verder in deze reeks') {
  if (!links?.length) return '';
  return `<h2>${esc(kop)}</h2>
<ul>
${links.map((l) => `  <li><a href="${esc(l.pad)}">${esc(l.titel)}</a>${l.waarom ? ` — ${esc(l.waarom)}` : ''}</li>`).join('\n')}
</ul>`;
}

/* ------------------------------------------------------------- ITEMPAGINA'S */

/**
 * De velden van één bekendmaking uit de monitor collectieve energieprojecten.
 *
 * EEN EIGEN BLOK EN GEEN HERGEBRUIK VAN `item.status`. Dat veld is hierboven de
 * schakelaar van de transportmonitor en zet een blok aan dat `item.geo`,
 * `item.voorwaarden` en `item.bron.opgehaald` verwacht. De stand van een
 * bekendmaking lijkt op een vormstatus en is iets anders: zij is AFGELEID uit
 * woorden in de brontekst, en het bewijswoord hoort daarom zichtbaar naast de
 * stand te staan. Dat kan het andere blok niet.
 *
 * DE ONGEWIJZIGDE BRONTITEL STAAT VOLUIT. De paginakop is een samengesteld
 * label uit drie gemeten velden; wie wil weten wat de bekendmaking werkelijk
 * heet, hoort dat op dezelfde pagina te kunnen lezen zonder de bron te openen.
 */
function initiatiefregels(i) {
  const r = [];
  r.push(`<h3>Stand van zaken</h3><p><strong>${esc(i.status_label)}</strong><br>
    ${i.status_bewijs
    ? `Afgeleid uit het woord ${esc(i.status_bewijs)} in de brontekst.`
    : 'Er is geen bewijswoord voor een stand in de brontekst gevonden.'}</p>`);
  r.push(`<h3>Soort</h3><p>${esc(i.soort_label)}<br>
    <span class="onder">sleutel ${esc(i.soort)}${i.soort_bewijs ? `, afgeleid uit het woord ${esc(i.soort_bewijs)}` : ''}</span></p>`);
  r.push(`<h3>Titel van de bekendmaking, ongewijzigd</h3>
<p class="quote">${esc(i.naam)}</p>
<p class="onder">Herkomst: ${esc(i.naam_herkomst)}. De kop van deze pagina is een samengesteld label
uit de soort, het gebied en het publicatiekenmerk; de titel hierboven is wat de bron zelf draagt.</p>`);
  r.push(`<h3>Waar</h3><p>Dekking ${esc(i.dekkingsniveau)}${i.dekkingsgebied ? ` — ${esc(i.dekkingsgebied)}` : ''}.<br>
    ${i.gemeentenaam
    ? `Gemeente ${esc(i.gemeentenaam)} (${esc(i.gemeentecode)})${i.provincie ? `, provincie ${esc(i.provincie)}` : ''}.`
    : esc(i.provincie_waarom || 'geen gemeente in de bron')}<br>
    <span class="onder">Plaats: ${i.plaats ? esc(i.plaats) : 'niet in het record'}. Bedrijventerrein: ${i.terrein ? esc(i.terrein) : 'niet in het record'}.</span></p>`);
  if (i.organisaties?.length) {
    r.push(`<h3>Organisaties die de brontekst letterlijk noemt</h3>
<ul>${i.organisaties.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>
<p class="onder">Dit is de bekendmakende organisatie. De initiatiefnemer staat niet in het record.</p>`);
  }
  if (i.oplossingen?.length) {
    r.push(`<h3>Vibe-oplossingen die bij deze soort horen</h3>
<ul>${i.oplossingen.map((o) => `<li>${esc(o.naam)} <span class="onder">(${esc(o.sleutel)})</span></li>`).join('')}</ul>`);
  }
  if (i.doelgroep) r.push(`<h3>Voor wie dit mogelijk iets betekent</h3><p>${esc(i.doelgroep)}</p>`);
  if (i.vervolgstap) r.push(`<h3>Mogelijke vervolgstap</h3><p>${esc(i.vervolgstap)}</p>`);
  if (i.dubbeling) {
    r.push(`<p class="stand">Mogelijk dezelfde zaak als ${esc(i.dubbeling.met.join(', '))}. ${esc(i.dubbeling.waarom)}.</p>`);
  }
  r.push(`<h3>Bron</h3><p>${i.bron.url
    ? `<a href="${esc(i.bron.url)}" rel="nofollow noreferrer">${esc(i.bron.url)}</a>`
    : 'geen URL in het register'}<br>
    <span class="onder">${esc(i.bron.naam || 'bronnaam niet in het register')}, publicatiekenmerk
    ${esc(i.bron.identificatie || 'niet in het register')}, bekendgemaakt ${esc(i.publicatiedatum || 'datum niet in het register')},
    opgehaald ${esc(i.bron.opgehaald || 'niet in het register')}${i.bron.http_status ? `, HTTP ${esc(i.bron.http_status)}` : ''}</span></p>`);
  if (i.brontekst) {
    r.push(`<h3>De brontekst waarop de afleiding rust</h3>
<p class="quote">${esc(i.brontekst)}</p>
<p class="onder">Letterlijk de tekst die het register bij deze publicatie heeft vastgelegd. De
afleiding leest hem in kleine letters en zoekt er alleen hele woorden in; wat er niet staat, leidt
niets af.</p>`);
  }
  if (i.redactie?.length) {
    r.push(`<h3>Wat hieraan nog moet gebeuren</h3>
<ul>${i.redactie.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`);
  }
  return r.join('\n');
}

function itemregels(item) {
  const r = [];
  if (item.ok === false) {
    r.push(`<p class="stand">Geen gegevens: ${esc(item.waarom)}</p>`);
  }
  r.push(cijferblok(item.cijfers));
  if (item.verdeling) {
    r.push(grafiek({
      titel: item.verdeling.titel,
      eenheid: item.verdeling.eenheid,
      bron: item.verdeling.bron,
      gemeten: item.verdeling.gemeten,
      dekking: item.verdeling.methode,
      posten: item.verdeling.posten,
      waarom_leeg: item.verdeling.waarom_leeg,
      let_op: item.verdeling.sluit === false
        ? 'Deze verdeling sluit niet op het totaal; de restposten staan erbij.'
        : null,
    }));
  }
  if (item.zon?.sporten?.length) {
    r.push('<h3>De vijf sporten van het zonpotentieel</h3>');
    r.push(`<div class="wrap"><table>
  <thead><tr><th>Sport</th><th>Waarde</th><th>Leesbaarheid</th><th>Waarom niet</th></tr></thead>
  <tbody>
${item.zon.sporten.map((s) => `    <tr><th scope="row">${esc(s.titel)}</th>
      <td>${s.waarde === null ? '<span class="leeg">niet gemeten</span>' : esc(`${NL.format(s.waarde)} ${s.eenheid || ''}`)}</td>
      <td>${esc(s.leesbaarheid)}</td><td class="onder">${esc(s.waarom || s.let_op || '')}</td></tr>`).join('\n')}
  </tbody>
</table></div>`);
    if (item.zon.voorbehoud) r.push(`<p class="onder">${esc(item.zon.voorbehoud)}</p>`);
    if (item.zon.aanname_paneelvlak) r.push(`<p class="onder">Aanname: ${esc(item.zon.aanname_paneelvlak)}</p>`);
  }
  /* --- de velden van de transportmonitor --- */
  if (item.status) {
    r.push(`<h3>Status</h3><p><strong>${esc(item.status)} — ${esc(item.status_label)}</strong><br>${esc(item.status_reden)}</p>`);
    r.push(`<p class="onder">Aan te vragen: ${item.aanvraagbaar === true ? 'ja, er is een aanvraag- of interesseroute op de gemeten pagina'
      : item.aanvraagbaar === false ? 'nee — dit is een kader of een verplichting, geen product dat een klant aanvraagt'
        : 'niet gemeten'}${item.netbeheerder_namen?.length ? `. Netbeheerders: ${esc(item.netbeheerder_namen.join(', '))}` : ''}</p>`);
    if (item.landelijk_voorbehoud) r.push(`<p class="onder">${esc(item.landelijk_voorbehoud)}</p>`);
    r.push(`<h3>Waar</h3><p>${esc(item.geo.soort)}${item.geo.toelichting ? ` — ${esc(item.geo.toelichting)}` : ''}</p>`);
    if (item.geo.provincies?.length) r.push(`<p class="onder">Provincies die de bron noemt: ${esc(item.geo.provincies.join(', '))}</p>`);
    if (item.geo.gemeenten?.length) r.push(`<p class="onder">Gemeenten die de bron noemt: ${esc(item.geo.gemeenten.join(', '))}</p>`);
    if (item.doelgroep) r.push(`<h3>Voor wie</h3><p>${esc(item.doelgroep)}</p>`);
    if (item.voorwaarden?.length) {
      r.push('<h3>Voorwaarden, letterlijk van de gemeten pagina</h3>');
      r.push(`<ul>${item.voorwaarden.map((v) => `<li class="quote">${esc(v)}</li>`).join('')}</ul>`);
    }
    if (item.benodigde_gegevens?.length) {
      r.push('<h3>Wat een klant moet aanleveren</h3>');
      r.push(`<ul>${item.benodigde_gegevens.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>`);
    }
    r.push(`<h3>Geldigheid</h3><p>${item.geldig_tot
      ? `Geldig tot ${esc(item.geldig_tot)}.`
      : `De bron noemt geen einddatum. ${esc(item.geldig_tot_reden || '')}`}</p>`);
    if (item.verouderd) {
      r.push(`<p class="onder">Verouderd: ${esc(item.verouderd_redenen.map((x) => `${x.code} — ${x.waarom}`).join('; '))}</p>`);
    }
    if (item.let_op?.length) {
      r.push(`<h3>Let op</h3><ul>${item.let_op.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`);
    }
    r.push(`<h3>Bron</h3><p>${item.bron.url
      ? `<a href="${esc(item.bron.url)}" rel="nofollow noreferrer">${esc(item.bron.url)}</a>`
      : 'geen URL in het register'} <br>
      <span class="onder">opgehaald ${esc(item.bron.opgehaald)}${item.bron.http_status ? `, HTTP ${esc(item.bron.http_status)}` : ''}${item.bron.bytes ? `, ${esc(NL.format(item.bron.bytes))} bytes` : ''}${item.bron.datum_bron ? `, datum op de bron ${esc(item.bron.datum_bron)}` : ''}</span></p>`);
    for (const b of item.aanvullende_bronnen || []) {
      r.push(`<p class="onder">Aanvullend: ${esc(b.wat || b.waarvoor || '')} — <a href="${esc(b.url)}" rel="nofollow noreferrer">${esc(b.url)}</a>${b.opgehaald ? `, opgehaald ${esc(b.opgehaald)}` : ''}${b.http_status ? `, HTTP ${esc(b.http_status)}` : ''}</p>`);
    }
  }
  /* --- de velden van de wetgevingsmonitor --- */
  if (item.grondslag) {
    r.push(`<h3>Stand op de peildatum</h3><p><strong>${esc(item.stand_label)}</strong> — ${esc(item.stand_waarom)}</p>`);
    r.push(`<h3>Wat de regeling eist</h3><p>${esc(item.omschrijving)}</p>`);
    r.push(`<h3>Grondslag</h3><p>${esc(item.grondslag.regeling)} (${esc(item.grondslag.afkorting)}), ${esc(item.grondslag.artikel)},
      toestand ${esc(item.grondslag.toestand)}, BWB-id ${esc(item.grondslag.bwb_id)}.<br>
      Bewijs: <a href="${esc(item.grondslag.url)}" rel="nofollow noreferrer">${esc(item.grondslag.url)}</a>
      <span class="onder">opgehaald ${esc(item.grondslag.opgehaald)}, HTTP ${esc(item.grondslag.http_status)}, ${esc(NL.format(item.grondslag.bytes))} bytes</span><br>
      Leesbare versie: <a href="${esc(item.grondslag.leesbare_url)}" rel="nofollow noreferrer">${esc(item.grondslag.leesbare_url)}</a>
      <span class="onder">${item.grondslag.leesbare_url_gemeten ? 'gemeten' : 'NIET opgehaald in de meetronde; deze link staat er voor de lezer, niet als bewijs'}</span></p>`);
    if (item.eisen?.length) {
      r.push('<h3>Criteria zonder getal</h3>');
      r.push(`<div class="wrap"><table><thead><tr><th>Criterium</th><th>Eis</th><th>Toelichting</th></tr></thead><tbody>
${item.eisen.map((e) => `    <tr><th scope="row">${esc(e.sleutel)}</th><td>${esc(e.vergelijking ? `${e.vergelijking}: ` : '')}${esc(e.eis)}</td><td class="onder">${esc(e.toelichting || '')}</td></tr>`).join('\n')}
</tbody></table></div>`);
    }
    if (item.criteria_logica) r.push(`<p class="onder">Hoe de criteria samenhangen: ${esc(item.criteria_logica)}</p>`);
    for (const v of item.varianten || []) {
      r.push(`<p><strong>Variant.</strong> ${esc(v.wanneer)} — ${esc(v.eis)} (${esc(v.artikel)})</p>`);
    }
    if (item.kostengrens) {
      r.push(`<p><strong>Kostengrens.</strong> ${esc(item.kostengrens.aandeel_max_pct)} % — ${esc(item.kostengrens.waarvan)} (${esc(item.kostengrens.artikel)})</p>`);
    }
    if (item.vrijstelling) {
      r.push(`<p><strong>Vrijstelling.</strong> ${esc(item.vrijstelling.wat)}</p>`);
    }
    r.push(`<h3>Data en termijnen</h3><ul>
      <li>Ingangsdatum ${esc(item.ingangsdatum || 'niet gemeten')} — ${esc(item.ingangsdatum_grondslag || 'zonder grondslag in het register')}</li>
      <li>Einddatum ${item.einddatum ? esc(item.einddatum) : 'geen einddatum in het register'}</li>
      <li>Termijn: ${esc(item.termijn || 'geen termijn in het register')}</li>
      ${item.eerstvolgende_datum ? `<li>Eerstvolgende uiterste datum ${esc(item.eerstvolgende_datum)} — ${esc(item.eerstvolgende_datum_bron)}</li>` : ''}
    </ul>`);
    r.push(`<h3>Gevolg bij niet nakomen</h3><p>${esc(item.gevolg || item.gevolg_niet_gemeten || 'niet gemeten')}</p>`);
    if (item.benodigde_gegevens?.length) {
      r.push('<h3>Welke gegevens nodig zijn voordat de vraag te stellen is</h3>');
      r.push(`<ul>${item.benodigde_gegevens.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>`);
    }
    for (const b of item.aanvullende_bronnen || []) {
      r.push(`<p class="onder">Tweede bron: ${esc(b.naam)} — <a href="${esc(b.url)}" rel="nofollow noreferrer">${esc(b.url)}</a>,
        opgehaald ${esc(b.opgehaald)}${b.bron_gecontroleerd_op ? `, door de bron zelf gecontroleerd op ${esc(b.bron_gecontroleerd_op)}` : ''}.
        ${esc(b.waarvoor || '')}</p>`);
    }
  }
  /* --- de velden van de monitor collectieve energieprojecten --- */
  if (item.initiatief) r.push(initiatiefregels(item.initiatief));
  /* --- de kanaalvelden van de gesloten monitor --- */
  if (item.responsvorm) {
    r.push(`<h3>Kanaal</h3><p>${esc(item.pad)} — ${esc(item.responsvorm)}, gemeten ${esc(item.gemeten)}</p>`);
  }
  if (item.netbeheerder) {
    r.push(`<h3>Netbeheerder</h3><p>${item.netbeheerder.label
      ? `${esc(item.netbeheerder.label)} (zekerheid ${esc(item.netbeheerder.zekerheid)})`
      : `Geen netbeheerder aanwijsbaar — ${esc(item.netbeheerder.waarom)}`}</p>`);
  }
  r.push(gatenblok(item.gaten));
  if (item.voorbehoud) r.push(`<div class="voorbehoud"><p>${esc(item.voorbehoud)}</p></div>`);
  if (item.credits?.length) {
    r.push(`<ul class="kaal">${item.credits.map((c) => `<li class="credit">${esc(c)}</li>`).join('')}</ul>`);
  }
  return r.filter(Boolean).join('\n');
}

/* ------------------------------------------------------------ DE PAGINA'S */

function itempaden(product) {
  return new Map((product.items || []).map((i) => [i.sleutel, `${slug(i.sleutel)}.html`]));
}

/** De productpagina: alles behalve de losse items. */
export function renderProductHtml(product, { andere = [] } = {}) {
  const paden = itempaden(product);
  const inhoud = [
    `<p class="onder">${esc(product.ondertitel)}</p>`,
    `<p class="onder">Peildatum ${esc(product.peildatum)}.</p>`,
    '<h2>Kerncijfers</h2>',
    cijferblok(product.kerncijfers),
    '<h2>Actualiteit</h2>',
    `<p>${esc(product.actualiteit?.waarom || 'geen actualiteitsinformatie in dit product')}</p>`,
    (product.actualiteit?.zonder_profiel || []).length
      ? `<p class="onder">Zonder profiel: ${esc(product.actualiteit.zonder_profiel.map((z) => `${z.naam} (${z.code})`).join(', '))}</p>`
      : '',
    (product.actualiteit?.verouderde_vormen || []).length
      ? `<p class="onder">Verouderd: ${esc(product.actualiteit.verouderde_vormen.map((v) => `${v.sleutel} (${v.redenen.map((r) => r.code).join(', ')})`).join('; '))}</p>`
      : '',
    agendablok(product.agenda),
    (product.grafieken || []).length ? '<h2>Grafieken</h2>' : '',
    (product.grafieken || []).map(grafiek).join('\n'),
    product.kaart ? '<h2>Kaart</h2>' : '',
    product.kaart ? kaart(product.kaart) : '',
    vergelijkingsblok(product.vergelijking),
    (product.filters || []).length ? '<h2>Filters</h2>' : '',
    (product.filters || []).map((f) => `<h3>${esc(f.titel)}</h3>\n<ul>${f.posten.map((p) => `<li><a href="filter-${esc(slug(f.naam))}-${esc(slug(p.waarde))}.html">${esc(p.label)}</a> — ${esc(NL.format(p.aantal))}${p.waarom ? ` · ${esc(p.waarom)}` : ''}</li>`).join('')}</ul>`).join('\n'),
    (product.items || []).length ? '<h2>Alle onderdelen</h2>' : '',
    (product.items || []).length
      ? `<ul>${product.items.map((i) => `<li><a href="${esc(paden.get(i.sleutel))}">${esc(i.titel)}</a>${i.status ? ` — ${esc(i.status)}` : ''}${i.stand_label ? ` — ${esc(i.stand_label)}` : ''}</li>`).join('')}</ul>`
      : '',
    (product.subsidies || []).length ? subsidieblok(product.subsidies) : '',
    '<h2>Methodologie</h2>',
    `<ul>${(product.methodologie || []).map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`,
    gatenblok(product.gaten),
    licentieblok(product),
    ctablok(product.cta),
    linkblok([
      { pad: '../index.html', titel: 'Alle informatieproducten', waarom: 'de overzichtspagina' },
      ...andere.map((p) => ({
        pad: `../${slug(p.sleutel)}/index.html`,
        titel: p.titel,
        waarom: p.ondertitel,
      })),
    ]),
    `<footer><div class="voorbehoud">${(product.voorbehoud || []).map((v) => `<p>${esc(v)}</p>`).join('')}</div>
    ${(product.uitgifte.credits || []).map((c) => `<p class="credit">${esc(c)}</p>`).join('')}</footer>`,
  ].filter(Boolean).join('\n');

  return pagina({
    seo: product.seo,
    kop: product.titel,
    kruimels: [
      { titel: 'Informatieproducten', pad: '../index.html' },
      { titel: product.titel },
    ],
    inhoud,
    peildatum: product.peildatum,
    product,
  });
}

function subsidieblok(subsidies) {
  return `<h2>Gemeten subsidiebedragen</h2>
${subsidies.map((s) => `<h3>${esc(s.titel)}</h3>
${cijferblok(s.cijfers)}`).join('\n')}`;
}

/** Eén itempagina. */
export function renderItemHtml(product, item) {
  const titel = `${item.titel} — ${product.titel}`;
  return pagina({
    seo: {
      titel,
      omschrijving: `${item.titel}: ${product.ondertitel}`,
      robots: product.seo.robots,
      taal: product.seo.taal,
    },
    kop: item.titel,
    kruimels: [
      { titel: 'Informatieproducten', pad: '../index.html' },
      { titel: product.titel, pad: 'index.html' },
      { titel: item.titel },
    ],
    inhoud: [
      itemregels(item),
      ctablok(product.cta, { context: item.titel }),
      linkblok([
        { pad: 'index.html', titel: product.titel, waarom: 'terug naar het product' },
        ...(item.links || []),
      ], 'Verder'),
      `<footer>${(product.uitgifte.credits || []).map((c) => `<p class="credit">${esc(c)}</p>`).join('')}</footer>`,
    ].filter(Boolean).join('\n'),
    peildatum: product.peildatum,
    product,
  });
}

/** Eén filterpagina: de items van één filterwaarde, met het aantal in de kop. */
export function renderFilterHtml(product, filter, post) {
  const paden = itempaden(product);
  const inDezeGroep = (product.items || []).filter((i) => post.sleutels.includes(i.sleutel));
  const titel = `${post.label} — ${filter.titel} — ${product.titel}`;
  return pagina({
    seo: {
      titel,
      omschrijving: `${NL.format(post.aantal)} onderdelen van ${product.titel} met ${filter.naam} = ${post.label}.`,
      robots: product.seo.robots,
      taal: product.seo.taal,
    },
    kop: `${post.label} — ${NL.format(post.aantal)} ${post.aantal === 1 ? 'onderdeel' : 'onderdelen'}`,
    kruimels: [
      { titel: 'Informatieproducten', pad: '../index.html' },
      { titel: product.titel, pad: 'index.html' },
      { titel: filter.titel },
      { titel: post.label },
    ],
    inhoud: [
      `<p class="onder">Filter ${esc(filter.naam)} = ${esc(post.waarde)}. Peildatum ${esc(product.peildatum)}.</p>`,
      post.waarom ? `<p class="onder">${esc(post.waarom)}</p>` : '',
      inDezeGroep.length
        ? `<ul>${inDezeGroep.map((i) => `<li><a href="${esc(paden.get(i.sleutel))}">${esc(i.titel)}</a>${i.status ? ` — ${esc(i.status)}` : ''}${i.stand_label ? ` — ${esc(i.stand_label)}` : ''}</li>`).join('')}</ul>`
        : `<p class="stand">Geen onderdelen in deze groep. Het filter telde ${esc(NL.format(post.aantal))}; `
          + 'wijkt dat af, dan is het product tussen twee rondes gewijzigd.</p>',
      /* ALLEEN FILTERS DIE EEN PAGINA HEBBEN. Een filter zonder posten levert
         geen bestand op, en een link erheen zou naar niets wijzen. */
      ctablok(product.cta, { context: `${filter.titel}: ${post.label}` }),
      linkblok((product.filters || []).filter((f) => f.posten?.length).map((f) => ({
        pad: `filter-${slug(f.naam)}-${slug(f.posten[0].waarde)}.html`,
        titel: f.titel,
        waarom: `${f.posten.length} groepen`,
      })), 'Andere filters'),
      `<footer>${(product.uitgifte.credits || []).map((c) => `<p class="credit">${esc(c)}</p>`).join('')}</footer>`,
    ].filter(Boolean).join('\n'),
    peildatum: product.peildatum,
    product,
  });
}

/* ------------------------------------------------------------- DE MARKDOWN
   DE MARKDOWN IS HET CITEERBARE PRODUCT. HTML is de doorloopbare vorm; de
   Markdown is de vorm die iemand in een mail, een persbericht of een
   vakblad plakt. Daarom draagt zij ALLE kerncijfers met hun bronregel, alle
   gaten en alle creditregels — en niet de 341 itempagina's, want een citeerbaar
   stuk van honderd pagina's wordt niet geciteerd. */

export function renderProductMarkdown(product) {
  const r = [];
  r.push(`# ${product.titel}`);
  r.push('');
  r.push(product.ondertitel);
  r.push('');
  r.push(`Peildatum ${product.peildatum}. Stand: ${product.uitgifte.stand}. ${product.uitgifte.waarom}`);
  r.push('');
  r.push(`> ${(product.voorbehoud || []).join('\n>\n> ')}`);
  r.push('');
  r.push('## Kerncijfers');
  r.push('');
  for (const c of product.kerncijfers || []) {
    r.push(`- **${c.titel}** ${cijfertekst(c)}`);
    if (bronregel(c)) r.push(`  - ${bronregel(c)}`);
    if (c.let_op) r.push(`  - Let op: ${c.let_op}`);
  }
  r.push('');
  r.push('## Actualiteit');
  r.push('');
  r.push(product.actualiteit?.waarom || 'geen actualiteitsinformatie in dit product');
  r.push('');
  if (product.agenda?.length) {
    r.push('## Wat eraan komt');
    r.push('');
    for (const a of product.agenda) {
      r.push(`- **${a.datum}** (over ${NL.format(a.dagen)} dagen) ${a.wat} — ${a.bron}`);
    }
    r.push('');
  }
  for (const g of product.grafieken || []) {
    r.push(`## ${g.titel}`);
    r.push('');
    if (!g.posten?.length) {
      r.push(g.waarom_leeg || 'geen posten, zonder opgegeven reden');
      r.push('');
      continue;
    }
    const max = Math.max(...g.posten.map((p) => Number(p.waarde) || 0), 0) || 1;
    for (const p of g.posten) {
      const n = Math.max(1, Math.round((Number(p.waarde) / max) * 24));
      r.push(`- ${'█'.repeat(n)} ${NL.format(p.waarde)}${g.eenheid ? ` ${g.eenheid}` : ''} — ${p.label}`);
    }
    r.push('');
    r.push(`_${[g.bron ? `Bron: ${g.bron}` : null, g.gemeten ? `gemeten ${g.gemeten}` : null, g.dekking].filter(Boolean).join(' · ')}_`);
    r.push('');
  }
  if (product.kaart?.punten?.length) {
    r.push(`## ${product.kaart.titel}`);
    r.push('');
    r.push('De kaart staat in de HTML-vorm van dit product. '
      + `${product.kaart.punten.length} punten, ${product.kaart.legenda}`);
    r.push('');
    r.push(`_${[product.kaart.bron ? `Bron: ${product.kaart.bron}` : null, product.kaart.gemeten ? `gemeten ${product.kaart.gemeten}` : null].filter(Boolean).join(' · ')}_`);
    r.push('');
  }
  if (product.vergelijking) {
    r.push(`## ${product.vergelijking.titel}`);
    r.push('');
    r.push(`| | ${product.vergelijking.kolommen.map((k) => k.label).join(' | ')} |`);
    r.push(`| --- | ${product.vergelijking.kolommen.map(() => '---').join(' | ')} |`);
    for (const rij of product.vergelijking.rijen) {
      r.push(`| ${rij.label} | ${rij.cellen.map((c) => (c.tekst || '—')).join(' | ')} |`);
    }
    r.push('');
    r.push(`_${product.vergelijking.lege_cel_betekent}_`);
    if (product.vergelijking.landelijk_niet_in_de_tabel) {
      r.push('');
      r.push(`_${product.vergelijking.landelijk_niet_in_de_tabel}_`);
    }
    r.push('');
  }
  if (product.filters?.length) {
    r.push('## Filters');
    r.push('');
    for (const f of product.filters) {
      r.push(`- **${f.titel}**: ${f.posten.map((p) => `${p.label} (${NL.format(p.aantal)})`).join(', ')}`);
    }
    r.push('');
  }
  if (product.subsidies?.length) {
    r.push('## Gemeten subsidiebedragen');
    r.push('');
    for (const s of product.subsidies) {
      for (const c of s.cijfers) {
        r.push(`- **${c.titel}** ${cijfertekst(c)} — ${bronregel(c)}`);
      }
    }
    r.push('');
  }
  r.push('## Methodologie');
  r.push('');
  for (const m of product.methodologie || []) r.push(`- ${m}`);
  r.push('');
  r.push('## Wat hier niet in staat, en waarom');
  r.push('');
  for (const g of product.gaten || []) r.push(`- **${g.wat}** — ${g.waarom}`);
  r.push('');
  r.push('## Rechten, licentie en bronvermelding');
  r.push('');
  r.push(product.uitgifte.waarom);
  r.push('');
  for (const p of product.uitgifte.posten || []) {
    r.push(`- **${p.sleutel}** (${p.waarvoor}) — openbaar: ${p.publiek ? 'ja' : 'nee'}. ${p.licentie || p.waarom || 'niet gemeten'}`);
  }
  r.push('');
  for (const v of product.uitgifte.voorwaarden || []) r.push(`- Voorwaarde: ${v}`);
  r.push('');
  if ((product.uitgifte.credits || []).length) {
    r.push('### Bronvermelding, letterlijk zoals voorgeschreven');
    r.push('');
    for (const c of product.uitgifte.credits) r.push(c);
  } else {
    r.push('### Bronvermelding');
    r.push('');
    r.push('Dit product gebruikt geen gegevens waarvoor een bronvermelding is voorgeschreven.');
  }
  r.push('');
  if (product.cta) {
    r.push(`## ${product.cta.kop}`);
    r.push('');
    r.push(product.cta.tekst);
    r.push('');
    for (const h of product.cta.handelingen || []) {
      r.push(`- [${h.label}](${h.pad})${h.waarom ? ` — ${h.waarom}` : ''}`);
    }
    if ((product.cta.handelingen || []).length) r.push('');
    r.push(`_Waarom deze belofte waargemaakt kan worden: ${product.cta.waarmaakbaar_omdat}_`);
    r.push('');
  }
  return r.join('\n');
}

/* ----------------------------------------------------------------- DE HUB */

export function renderHubHtml(producten, { peildatum }) {
  const inhoud = [
    '<p class="onder">De zelfstandige informatieproducten van de Authority Engine. Elk product staat '
    + 'op een register in deze repository, draagt per getal zijn bron en meetdatum, en noemt wat er '
    + 'niet is gemeten.</p>',
    `<p class="onder">Peildatum ${esc(peildatum)}.</p>`,
    '<h2>De producten</h2>',
    `<div class="wrap"><table>
  <thead><tr><th>Product</th><th class="getal">Onderdelen</th><th>Stand</th><th>Openbaar mogelijk</th><th>Bronnen</th></tr></thead>
  <tbody>
${producten.map((p) => `    <tr><th scope="row"><a href="${esc(slug(p.sleutel))}/index.html">${esc(p.titel)}</a><br><span class="onder">${esc(p.ondertitel)}</span></th>
      <td class="getal">${esc(NL.format((p.items || []).length))}</td>
      <td>${esc(p.uitgifte.stand)}</td>
      <td>${p.uitgifte.publicatie_mogelijk ? 'ja' : 'nee'}</td>
      <td class="onder">${esc((p.uitgifte.posten || []).map((x) => x.sleutel).join(', '))}</td></tr>`).join('\n')}
  </tbody>
</table></div>`,
    '<h2>Kerncijfers per product</h2>',
    producten.map((p) => `<h3><a href="${esc(slug(p.sleutel))}/index.html">${esc(p.titel)}</a></h3>\n${cijferblok(p.kerncijfers)}`).join('\n'),
    /* DE UITGANG NAAR DE WEBSITE. Hij stond er niet: de bundel was alleen van
       binnenuit doorloopbaar en verwees nergens naar een pagina van de
       website. De INGANG — een plek in de navigatie en in een sitemap — valt
       buiten deze laag en staat als afhankelijkheid gemeld. */
    '<h2>Op de website van Vibe Energy</h2>',
    `<ul class="handelingen">
  <li><a href="/index.html">Vibe Energy</a> — de website waar deze producten bij horen</li>
${[...new Map(producten.flatMap((p) => (p.cta?.handelingen || []).map((h) => [h.pad, h]))).values()]
    .map((h) => `  <li><a href="${esc(h.pad)}">${esc(h.label)}</a>${h.waarom ? ` — ${esc(h.waarom)}` : ''}</li>`).join('\n')}
</ul>`,
    '<h2>Bronvermelding, letterlijk zoals voorgeschreven</h2>',
    `<ul class="kaal">${[...new Set(producten.flatMap((p) => p.uitgifte.credits || []))].map((c) => `<li class="credit">${esc(c)}</li>`).join('')}</ul>`,
    `<footer><p>Deze pagina's staan in uitvoer/authority/producten/ en worden niet geserveerd:
    railpack.json sluit uitvoer en uitvoer/** uit van het gepubliceerde artefact. Er is niets
    gepubliceerd en niets verzonden.</p></footer>`,
  ].join('\n');

  return pagina({
    seo: {
      titel: 'Informatieproducten van Vibe Energy',
      omschrijving:
        `${producten.length} informatieproducten op eigen gemeten registers: transportvormen, `
        + 'gemeentelijke energieprofielen, wetgeving en subsidies, en een netcongestiemonitor die '
        + 'gesloten blijft.',
      robots: 'noindex, nofollow, noarchive',
      taal: 'nl',
    },
    kop: 'Informatieproducten',
    inhoud,
    peildatum,
    product: { uitgifte: { stand: UITGIFTE.INTERN, posten: [] } },
  });
}

export function renderHubMarkdown(producten, { peildatum }) {
  const r = [];
  r.push('# Informatieproducten van Vibe Energy');
  r.push('');
  r.push(`Peildatum ${peildatum}. ${producten.length} producten.`);
  r.push('');
  for (const p of producten) {
    r.push(`## ${p.titel}`);
    r.push('');
    r.push(p.ondertitel);
    r.push('');
    r.push(`- Stand: ${p.uitgifte.stand}. Openbaar mogelijk: ${p.uitgifte.publicatie_mogelijk ? 'ja' : 'nee'}.`);
    r.push(`- Onderdelen: ${NL.format((p.items || []).length)}`);
    for (const c of (p.kerncijfers || []).slice(0, 4)) {
      r.push(`- ${c.titel}: ${cijfertekst(c)}${bronregel(c) ? ` (${bronregel(c)})` : ''}`);
    }
    r.push('');
  }
  r.push('## Bronvermelding, letterlijk zoals voorgeschreven');
  r.push('');
  for (const c of [...new Set(producten.flatMap((p) => p.uitgifte.credits || []))]) r.push(c);
  r.push('');
  return r.join('\n');
}

/* ------------------------------------------------------------- DE BESTANDEN */

/**
 * Alle bestanden van één product, als paden onder de productmap.
 *
 * GEEFT TEKSTEN TERUG EN SCHRIJFT NIETS. `schrijfProducten()` schrijft, en de
 * poort draait ertussen. Dezelfde scheiding als in bulletin.mjs: bouwen,
 * toetsen, dan pas schrijven.
 */
export function bestandenVoor(product, { andere = [] } = {}) {
  const map = slug(product.sleutel);
  const uit = [
    { pad: join(map, 'index.html'), inhoud: renderProductHtml(product, { andere }) },
    { pad: join(map, `${map}.md`), inhoud: renderProductMarkdown(product) },
  ];
  for (const item of product.items || []) {
    uit.push({ pad: join(map, `${slug(item.sleutel)}.html`), inhoud: renderItemHtml(product, item) });
  }
  for (const f of product.filters || []) {
    for (const p of f.posten) {
      uit.push({
        pad: join(map, `filter-${slug(f.naam)}-${slug(p.waarde)}.html`),
        inhoud: renderFilterHtml(product, f, p),
      });
    }
  }
  return uit;
}

/** Alle bestanden van alle producten plus de hub. */
export function alleBestanden(producten, { peildatum }) {
  const uit = [
    { pad: 'index.html', inhoud: renderHubHtml(producten, { peildatum }) },
    { pad: 'index.md', inhoud: renderHubMarkdown(producten, { peildatum }) },
  ];
  for (const p of producten) {
    uit.push(...bestandenVoor(p, { andere: producten.filter((x) => x.sleutel !== p.sleutel) }));
  }
  return uit;
}

/**
 * Schrijft de bestanden weg.
 *
 * WEIGERT ZODRA `ok` FALSE IS en gooit dan niet, maar geeft de reden terug —
 * dezelfde keuze als `schrijfBulletin()`: een aanroeper die een uitzondering
 * opvangt en doorgaat, laat anders een halve uitgifte achter.
 *
 * DE MAP WORDT EERST GELEEGD. Een vorige ronde met 341 gemeenten en een nieuwe
 * met 340 laat anders één pagina staan die niet meer in de index voorkomt, en
 * die pagina draagt dan een peildatum die niet meer klopt.
 */
export function schrijfProducten({ ok, bestanden, waarom = null, bevindingen = [] }, { map = UITVOERMAP, leegmaken = true } = {}) {
  if (!ok) {
    return {
      geschreven: false,
      waarom: waarom || 'de uitgifte is niet goedgekeurd, dus er wordt niets geschreven',
      bevindingen,
    };
  }
  if (leegmaken && existsSync(map)) rmSync(map, { recursive: true, force: true });
  mkdirSync(map, { recursive: true });
  const paden = [];
  for (const b of bestanden) {
    const volledig = join(map, b.pad);
    mkdirSync(dirname(volledig), { recursive: true });
    writeFileSync(volledig, b.inhoud, 'utf8');
    paden.push(volledig);
  }
  return { geschreven: true, map, aantal: paden.length, paden };
}
