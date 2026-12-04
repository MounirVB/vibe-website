#!/usr/bin/env node
/* ============================================================================
   CONVERSIE-INTEGRATIE — de bestaande pagina's daadwerkelijk aansluiten
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/seo/integreer-conversie.mjs                     toon wat er zou gebeuren
     node scripts/seo/integreer-conversie.mjs --schrijf           voer het uit
     node scripts/seo/integreer-conversie.mjs --terug             toon de terugdraai
     node scripts/seo/integreer-conversie.mjs --terug --schrijf   draai alles terug
     node scripts/seo/integreer-conversie.mjs --json <p>          schrijf de matrix weg

   `--schrijf` is bij BEIDE richtingen nodig. Hier stond "--terug draai alles
   terug" zonder die toevoeging, en `--terug` alleen drukt een volledige
   uitslag af terwijl het geen enkel bestand aanraakt.

   WAAROM DIT BESTAAT. Ronde 2 bepaalde voor 423 van de 448 pagina's een
   conversieroute en veranderde er NUL. Een route in een JSON-bestand is geen
   aangesloten pagina; de directie heeft dat terecht afgewezen.

   WAT ER WERKELIJK MOET GEBEUREN, en dat is minder dan het lijkt. Gemeten op
   de huidige site: 349 van de 448 pagina's wijzen hun primaire knop al naar
   `/energieadvies` en 46 naar `/contact`. De knop bestáát dus bijna overal.
   Wat ontbreekt is de CONTEXT: welke pagina, welke zoekintentie, welk
   rapportagetype, welk vastgoedtype. Zonder die parameters krijgt iedereen
   dezelfde rapportage, ongeacht waar hij vandaan kwam.

   DRIE EIGENSCHAPPEN DIE DEZE PAS MOET HEBBEN.

   1. IDEMPOTENT. Twee keer draaien verandert niets extra. De pas herkent zijn
      eigen werk aan `data-conversie` op de knop.
   2. TERUGDRAAIBAAR. De oorspronkelijke `href` en de oorspronkelijke knoptekst
      worden in `data-cta-origineel` en `data-cta-tekst-origineel` bewaard.
      `--terug` zet ze terug en haalt de markering weg. Dat is geen luxe: dit
      raakt 400 bestanden in één keer, en een pas die je niet kunt terugdraaien
      hoor je niet te draaien.
   3. CONSERVATIEF. Vindt de pas de knop niet in de verwachte vorm, dan slaat
      hij de pagina OVER en meldt dat. Een reguliere expressie die zich
      vastbijt in onverwachte opmaak, richt op 400 bestanden meer schade aan
      dan hij oplost.

   WAT DEZE PAS NIET DOET: publiceren. De bestanden blijven lokaal. Dat is
   uitdrukkelijk toegestaan (§3 van de opdracht) en uitdrukkelijk iets anders
   dan een productiepublicatie.
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { conversieVoor, normaliseerUrl } from './conversie.mjs';

const WORTEL = resolve(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
const KLASSIFICATIE = join(WORTEL, 'data', 'seo', 'paginaclassificatie.json');

const argv = process.argv.slice(2);
const SCHRIJF = argv.includes('--schrijf');
const TERUG = argv.includes('--terug');
const jsonPad = (() => { const i = argv.indexOf('--json'); return i === -1 ? null : argv[i + 1]; })();

/* ==========================================================================
   DE KNOP VINDEN
   --------------------------------------------------------------------------
   GEMETEN VORM op de bestaande site:

     <a class="ve-btn ve-btn--primair ve-btn--lg" href="/contact">Vraag een
      netcongestieanalyse aan<svg viewBox="0 0 24 24" aria-hidden="true">
      <use href="#ve-i-pijl"/></svg></a>

   De pijl-SVG hoort bij het ontwerp en blijft staan; alleen de tekst ervóór
   wordt vervangen. Een pagina kan meerdere primaire knoppen hebben (boven in
   de hero en onderaan in de donkere sectie). Wij nemen de LAATSTE: dat is de
   afsluitende conversiesectie, en dat is waar de bezoeker is als hij het
   artikel uit heeft.
   ========================================================================== */
const KNOP = /<a\s+class="ve-btn ve-btn--primair[^"]*"([^>]*)>([\s\S]*?)<\/a>/g;

function laatsteKnop(html) {
  const alle = [...html.matchAll(KNOP)];
  if (!alle.length) return null;
  return alle[alle.length - 1];
}

/* De tekst van de knop, los van de SVG die erachter staat, EN los van de
   witruimte eromheen. Die witruimte is inspringing in het bronbestand en
   hoort bewaard te blijven: een pas die 423 bestanden herformatteert, maakt
   elke latere diff onleesbaar — gemeten toen een eerste versie van dit script
   de knop als geheel herbouwde en 377 bestanden alleen op witruimte
   verschilden na het terugdraaien. */
function splitsInhoud(inhoud) {
  const i = inhoud.indexOf('<svg');
  const voor = i === -1 ? inhoud : inhoud.slice(0, i);
  const staart = i === -1 ? '' : inhoud.slice(i);
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(voor);
  return { inspring: m[1], tekst: m[2], uitspring: m[3], staart };
}

/* ==========================================================================
   WELKE KNOPPEN WIJ WEL EN NIET AANRAKEN
   --------------------------------------------------------------------------
   GEMETEN over de 448 pagina's, naar waar de primaire knop vandaag wijst:

      350  /energieadvies      de aanvraagreis — hier hoort de context bij
       46  /contact            een generiek contactformulier
       28  calendly.com        een afspraak inplannen
        4  (geen primaire knop)
       20  een andere interne pagina
        1  #aanvraag           de aanvraagpagina zelf

   DE EERSTE TWEE GROEPEN WORDEN AANGESLOTEN. Bij `/energieadvies` ontbreekt
   alleen de context; bij `/contact` is een generiek contactformulier volgens
   de opdracht (§53) geen aanvaardbare enige vervolgstap.

   DE DERDE GROEP NIET. Een Calendly-afspraak is een BEWUSTE commerciële
   keuze van wie die pagina schreef, en voor sommige pagina's een sterkere
   conversie dan een formulier. Die vervangen door een rapportageaanvraag is
   een commercieel besluit en geen integratie; het staat in de uitslag als
   uitzondering met reden, zodat directie het kan wegen.

   DE VIERDE EN VIJFDE GROEP OOK NIET. Een knop naar `/laadplein` of
   `/vibe-control` is navigatie binnen de site en geen conversiepunt; hem
   omleiden naar een aanvraagformulier haalt een stap uit de reis weg.

   De aanvraagpagina zelf blijft ongemoeid: haar knop wijst naar haar eigen
   `#aanvraag`, en die naar zichzelf laten wijzen met een querystring maakt
   een lus.

   ───────────── `/aanvraag` STAAT HIER SINDS 4 DECEMBER 2026 BIJ ─────────────
   Deze tabel kende de EIGEN BESTEMMING van deze pas niet als aansluitbare
   HERKOMST, en dat kostte 349 pagina's hun context.

   Wat er gebeurde. De generator is op 4 december opnieuw gedraaid — de
   gecommitte HTML liep ruim achter. Sindsdien levert hij op een regiopagina
   zelf een knop naar `/aanvraag?van=…&p=pandadvies`: de juiste BESTEMMING, maar
   de propositie van de PANDpagina en zonder de zes contextparameters. Deze pas
   keek naar die knop, vond `/aanvraag` niet in de tabel hierboven, en zette de
   pagina op BEWUSTE UITZONDERING met de grond "navigatie binnen de site".

   Gemeten gevolg: pagina's met `data-conversie` liepen van 395 terug naar 46.
   Op `regios/drenthe/assen` ging de knop van acht parameters naar twee — `type`,
   `gebied`, `intentie`, `paginatype`, `product` en `rapportagetype` vielen weg,
   en daarmee de hele attributie van die lead.

   DE REGEL DIE HIERUIT VOLGT. Een pas die een bestemming SCHRIJFT, moet die
   bestemming ook als herkomst kunnen LEZEN. Anders is hij niet idempotent zodra
   een andere schrijver diezelfde bestemming gaat produceren — en dat is precies
   wat de generator ging doen. De pas blijft `data-conversie` als merk van eigen
   werk gebruiken; dit patroon gaat over een knop die er nog niet staat.

   Dit is GEEN commercieel besluit. De bestemming `/aanvraag` met acht
   parameters is wat de 349 gecommitte pagina's al droegen vóór de
   generatieronde; deze regel brengt die stand terug in plaats van een nieuwe te
   kiezen. */
const AANSLUITBAAR = [
  { patroon: /^\/energieadvies(\?|#|$)/, groep: 'aanvraagreis' },
  { patroon: /^\/aanvraag(\?|$)/, groep: 'aanvraagreis zonder context' },
  { patroon: /^\/contact(\?|#|$)/, groep: 'generiek contact' },
];

/**
 * De href als PAD, opgelost tegen de pagina waarin hij staat.
 *
 * GEMETEN GAT, en het kostte twee pagina's. De patronen hierboven eisen een
 * leidende streep, en `systeem-energieopslag.html` en
 * `systeem-zonnepanelen.html` dragen `href="contact"` — relatief, zonder
 * streep. Beide knoppen heten "Vraag een opslaganalyse aan" en "Vraag een
 * dakanalyse aan": zij VRAGEN om de rapportageroute. Ze vielen in de uitslag
 * onder "navigatie binnen de site (contact)", en dat was onwaar.
 *
 * Een relatieve href mag NIET blind als wortelpad worden gelezen. Vanaf
 * `/kennis/ems-energiemanagementsysteem` wijst `contact` naar
 * `/kennis/contact` en niet naar `/contact`; dat is een andere pagina, en die
 * aansluiten zou een knop omleiden die ergens anders heen gaat. Daarom wordt
 * de href opgelost tegen de MAP van de pagina, net als een browser doet.
 */
export function hrefAlsPad(href, paginaUrl = '/') {
  const h = String(href || '').trim();
  if (!h || /^[a-z][a-z0-9+.-]*:/i.test(h) || h.startsWith('//') || h.startsWith('#')) return h;
  if (h.startsWith('/')) return h;
  /* De map van de pagina: /systeem-zonnepanelen → /, /kennis/x → /kennis/ */
  const basis = String(paginaUrl || '/').replace(/[^/]*$/, '');
  const samen = (basis.startsWith('/') ? basis : `/${basis}`) + h;
  /* `..` en `.` wegwerken zonder een URL-object, want de invoer is geen URL. */
  const uit = [];
  for (const deel of samen.split('/')) {
    if (deel === '' || deel === '.') continue;
    if (deel === '..') { uit.pop(); continue; }
    uit.push(deel);
  }
  return `/${uit.join('/')}`;
}

function magAansluiten(href, paginaUrl = '/') {
  const pad = hrefAlsPad(href, paginaUrl);
  return AANSLUITBAAR.find((a) => a.patroon.test(pad))?.groep || null;
}

function waaromNiet(href) {
  const h = String(href || '');
  if (/^https?:\/\/(www\.)?calendly\.com/.test(h)) {
    return 'de knop boekt een afspraak via Calendly; dat is een bewuste commerciële keuze '
      + 'en vervangen door een formulier is een besluit voor directie';
  }
  if (/^https?:/.test(h)) return `de knop wijst naar een externe bestemming (${h.replace(/^https?:\/\/([^/]+).*/, '$1')})`;
  if (h === '#aanvraag') return 'dit is de aanvraagpagina zelf; naar zichzelf verwijzen met context maakt een lus';
  return `de knop is navigatie binnen de site (${h}) en geen conversiepunt`;
}

function attribuut(attrs, naam) {
  const m = new RegExp(`${naam}="([^"]*)"`).exec(attrs);
  return m ? m[1] : null;
}

/* TWEE SOORTEN WAARDE, EN ZIJ VRAGEN EEN ANDERE BEHANDELING.

   `esc()` is voor PLATTE TEKST die uit de conversiecomponent komt: een
   knoptekst, een URL die daar als gewone string bestaat. Die moet volledig
   worden geëscaped voordat hij in HTML belandt.

   `bewaar()` is voor een waarde die WIJ UIT HET BESTAND HEBBEN GELEZEN. Die
   is daar al geëscaped. Hem nog eens door `esc()` halen maakt van `&amp;`
   een `&amp;amp;` — gemeten bij het terugdraaien: 349 regiopagina's kregen
   een dubbel geëscapete href terug en waren daarna niet meer gelijk aan het
   origineel. Binnen een attribuut hoeft alleen het aanhalingsteken nog weg. */
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function bewaar(s) {
  return String(s == null ? '' : s).replace(/"/g, '&quot;');
}

/* ========================================================================== */
function paginas() {
  if (!existsSync(KLASSIFICATIE)) {
    throw new Error(`de paginaclassificatie ontbreekt: ${KLASSIFICATIE}`);
  }
  const ruw = JSON.parse(readFileSync(KLASSIFICATIE, 'utf8'));
  return ruw.paginas || ruw;
}

/** Het bestandspad bij een URL. `/` wordt index.html, de rest krijgt .html. */
function bestandVoor(url) {
  const u = normaliseerUrl ? normaliseerUrl(url) : url;
  const rel = u === '/' ? 'index.html' : `${u.replace(/^\//, '')}.html`;
  const pad = join(WORTEL, rel);
  return existsSync(pad) ? pad : null;
}

/* ==========================================================================
   DE PAS
   ========================================================================== */
const uitkomsten = [];

for (const p of paginas()) {
  const url = p.url || p;
  const pad = bestandVoor(url);
  if (!pad) {
    uitkomsten.push({ url, uitkomst: 'GEEN_BESTAND', waarom: 'geen .html op het verwachte pad' });
    continue;
  }

  const origineel = readFileSync(pad, 'utf8');

  /* ---------------------------------------------------------- terugdraaien */
  if (TERUG) {
    if (!/data-conversie="/.test(origineel)) {
      uitkomsten.push({ url, uitkomst: 'NIET_AANGESLOTEN' });
      continue;
    }
    const m = laatsteKnop(origineel);
    if (!m) { uitkomsten.push({ url, uitkomst: 'KNOP_WEG' }); continue; }
    const oudeHref = attribuut(m[1], 'data-cta-origineel');
    const oudeTekst = attribuut(m[1], 'data-cta-tekst-origineel');
    if (oudeHref == null) { uitkomsten.push({ url, uitkomst: 'GEEN_ORIGINEEL' }); continue; }

    const deel = splitsInhoud(m[2]);
    /* CHIRURGISCH: alleen de href terugzetten en de drie data-attributen
       weghalen. De rest van de attribuutstring en alle witruimte binnen de
       knop blijft staan, zodat het bestand byte-identiek wordt aan wat er
       vóór de pas stond. */
    const schoneAttrs = m[1]
      .replace(/\s*data-conversie="[^"]*"/, '')
      .replace(/\s*data-cta-origineel="[^"]*"/, '')
      .replace(/\s*data-cta-tekst-origineel="[^"]*"/, '')
      .replace(/href="[^"]*"/, `href="${oudeHref}"`);
    const inhoud = `${deel.inspring}${oudeTekst == null ? deel.tekst : oudeTekst}${deel.uitspring}${deel.staart}`;
    const nieuw = `<a class="ve-btn ve-btn--primair${/ve-btn--primair([^"]*)"/.exec(m[0])[1]}"${schoneAttrs}>${inhoud}</a>`;
    const html = origineel.slice(0, m.index) + nieuw + origineel.slice(m.index + m[0].length);
    if (SCHRIJF) writeFileSync(pad, html);
    uitkomsten.push({ url, uitkomst: 'TERUGGEDRAAID', naar: oudeHref });
    continue;
  }

  /* ------------------------------------------------------------ aansluiten */
  let conv = null;
  try { conv = conversieVoor(url); } catch { conv = null; }

  if (!conv) {
    uitkomsten.push({
      url, uitkomst: 'UITGEZONDERD',
      paginatype: p.paginatype || null,
      waarom: 'de conversiecomponent geeft voor deze pagina bewust geen weg',
    });
    continue;
  }

  const m = laatsteKnop(origineel);
  if (!m) {
    uitkomsten.push({
      url, uitkomst: 'GEEN_KNOP', paginatype: p.paginatype || null,
      waarom: 'geen <a class="ve-btn ve-btn--primair"> gevonden; deze pagina draagt geen primaire knop',
    });
    continue;
  }

  const attrs = m[1];
  const alAangesloten = /data-conversie="/.test(attrs);
  const huidigeHref = attribuut(attrs, 'href');
  const bewaardeHref = alAangesloten ? attribuut(attrs, 'data-cta-origineel') : huidigeHref;
  const deel = splitsInhoud(m[2]);
  const bewaardeTekst = alAangesloten ? attribuut(attrs, 'data-cta-tekst-origineel') : deel.tekst;

  /* HET GROEPSBELEID. Alleen een knop die vandaag al naar de aanvraagreis of
     naar het generieke contactformulier wijst, wordt aangesloten. */
  const groep = magAansluiten(bewaardeHref, url);
  if (!groep) {
    uitkomsten.push({
      url, uitkomst: 'BEWUSTE_UITZONDERING',
      paginatype: p.paginatype || null,
      huidigeCta: bewaardeHref,
      waarom: waaromNiet(hrefAlsPad(bewaardeHref, url)),
      zouZijn: conv.ctaUrl,
    });
    continue;
  }

  /* CHIRURGISCH: alleen `href` vervangen en de drie data-attributen
     toevoegen of bijwerken. Alle andere attributen en alle witruimte binnen
     de knop blijven zoals zij waren. */
  const schoneAttrs = attrs
    .replace(/\s*data-conversie="[^"]*"/, '')
    .replace(/\s*data-cta-origineel="[^"]*"/, '')
    .replace(/\s*data-cta-tekst-origineel="[^"]*"/, '')
    .replace(/href="[^"]*"/, `href="${esc(conv.ctaUrl)}"`);
  const nieuweAttrs = `${schoneAttrs}`
    + ` data-conversie="${esc(conv.rapportagetype || 'terugval')}"`
    + ` data-cta-origineel="${bewaar(bewaardeHref)}"`
    + ` data-cta-tekst-origineel="${bewaar(bewaardeTekst)}"`;
  const klasseStaart = /ve-btn--primair([^"]*)"/.exec(m[0])[1];
  const nieuweKnop = `<a class="ve-btn ve-btn--primair${klasseStaart}"${nieuweAttrs}>`
    + `${deel.inspring}${esc(conv.ctaTekst)}${deel.uitspring}${deel.staart}</a>`;

  const html = origineel.slice(0, m.index) + nieuweKnop + origineel.slice(m.index + m[0].length);

  if (html === origineel) {
    uitkomsten.push({ url, uitkomst: 'ONGEWIJZIGD', rapportagetype: conv.rapportagetype });
    continue;
  }
  if (SCHRIJF) writeFileSync(pad, html);
  uitkomsten.push({
    url, uitkomst: alAangesloten ? 'BIJGEWERKT' : 'AANGESLOTEN',
    rapportagetype: conv.rapportagetype || null,
    aan: Boolean(conv.aan),
    van: bewaardeHref,
    naar: conv.ctaUrl,
    tekst: conv.ctaTekst,
  });
}

/* ==========================================================================
   DE UITSLAG
   ========================================================================== */
const tel = {};
for (const u of uitkomsten) tel[u.uitkomst] = (tel[u.uitkomst] || 0) + 1;

console.log('');
console.log(`CONVERSIE-INTEGRATIE — ${uitkomsten.length} pagina's${SCHRIJF ? '' : '  (DROGE RUN — er is niets geschreven)'}`);
console.log('');
for (const [k, v] of Object.entries(tel).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(v).padStart(4)}  ${k}`);
}

if (!TERUG) {
  const perType = {};
  for (const u of uitkomsten.filter((x) => x.rapportagetype)) {
    perType[u.rapportagetype] = (perType[u.rapportagetype] || 0) + 1;
  }
  console.log('\n  per rapportagetype:');
  for (const [k, v] of Object.entries(perType).sort((a, b) => b[1] - a[1])) {
    console.log(`    ${String(v).padStart(4)}  ${k}`);
  }

  const uitzonderingen = uitkomsten.filter((u) => u.uitkomst === 'UITGEZONDERD' || u.uitkomst === 'GEEN_KNOP');
  if (uitzonderingen.length) {
    console.log(`\n  ${uitzonderingen.length} uitzondering(en), met reden:`);
    const perReden = {};
    for (const u of uitzonderingen) {
      const sleutel = `${u.uitkomst} · ${u.paginatype || 'onbekend paginatype'}`;
      (perReden[sleutel] = perReden[sleutel] || []).push(u.url);
    }
    for (const [k, lijst] of Object.entries(perReden).sort((a, b) => b[1].length - a[1].length)) {
      console.log(`    ${String(lijst.length).padStart(3)}  ${k}`);
      for (const u of lijst.slice(0, 3)) console.log(`         ${u}`);
      if (lijst.length > 3) console.log(`         … en nog ${lijst.length - 3}`);
    }
  }
}

if (jsonPad) {
  writeFileSync(resolve(jsonPad), JSON.stringify({
    gedraaid: SCHRIJF ? 'geschreven' : 'droog',
    modus: TERUG ? 'terug' : 'aansluiten',
    telling: tel,
    paginas: uitkomsten,
  }, null, 1));
  console.log(`\nmatrix: ${resolve(jsonPad)}`);
}

const aangesloten = (tel.AANGESLOTEN || 0) + (tel.BIJGEWERKT || 0) + (tel.ONGEWIJZIGD || 0);
console.log('');
if (TERUG) {
  console.log(`TERUGGEDRAAID = ${tel.TERUGGEDRAAID || 0} van ${uitkomsten.length}`);
} else {
  console.log(`AANGESLOTEN = ${aangesloten} van ${uitkomsten.length}`);
}
/* DE HINT MOET OOK BIJ --terug KOMEN, en dat hij dat niet deed was een stille
   no-op. `--terug` schrijft niets zonder `--schrijf` (zie de regel met
   `if (SCHRIJF) writeFileSync` in de terugdraai-tak), maar de voorwaarde
   hieronder was `!SCHRIJF && !TERUG`. Gevolg: `--terug` zonder `--schrijf`
   drukte een volledige uitslag af, meldde "AANGESLOTEN = 0 van 448" en liet
   elk bestand ongemoeid — en dat las als een geslaagde terugdraai. Gemeten in
   deze sessie: ik heb er zelf een omkeerbaarheidsproef op gebaseerd en de
   verkeerde conclusie getrokken. */
if (!SCHRIJF) {
  console.log(TERUG
    ? 'DROOGLOOP — er is NIETS geschreven. Draai met --terug --schrijf om dit uit te voeren.'
    : 'DROOGLOOP — er is NIETS geschreven. Draai met --schrijf om dit uit te voeren.');
}
