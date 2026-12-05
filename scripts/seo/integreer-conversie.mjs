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
     node scripts/seo/integreer-conversie.mjs --campagne <naam>   zet een campagneparameter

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
/* DE AFSPRAAKKNOPPEN WONEN IN EEN EIGEN BESTAND, en de reden staat in de kop
   daarvan: dit bestand is een CLI met uitvoerende code op het hoogste niveau,
   dus wie er één functie uit importeert, draait de hele pas over 450 pagina's.
   Een toets kan die drie functies daarom niet uit dit bestand halen. */
import { verrijkBoekingen, draaiBoekingenTerug } from './lib/boekingspas.mjs';

const WORTEL = resolve(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
const KLASSIFICATIE = join(WORTEL, 'data', 'seo', 'paginaclassificatie.json');

const argv = process.argv.slice(2);
const SCHRIJF = argv.includes('--schrijf');
const TERUG = argv.includes('--terug');
const jsonPad = (() => { const i = argv.indexOf('--json'); return i === -1 ? null : argv[i + 1]; })();
/* DE CAMPAGNEPARAMETER KOMT VAN DE AANROEPER EN WORDT NOOIT VERZONNEN. §14
   vraagt dat campagneparameters door de volledige keten bewaard blijven; deze
   repository heeft geen campagneregister, dus de enige eerlijke bron is de
   opdrachtregel. Zonder vlag draagt geen enkele knop een campagne. */
const campagneVlag = (() => { const i = argv.indexOf('--campagne'); return i === -1 ? null : (argv[i + 1] || null); })();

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

/** De ingevoegde nevenroute, aan haar eigen merk herkenbaar. Zie NEVENROUTE. */
const NEVEN_KNOP = /<a\s+class="ve-btn ve-btn--ghost[^"]*"[^>]*data-conversie-neven="[^"]*"[^>]*>[\s\S]*?<\/a>/;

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

/* ==========================================================================
   DE NEVENROUTE — BESLUIT VAN 5 DECEMBER 2026 OVER DE VIER OPLOSSINGSPAGINA'S
   --------------------------------------------------------------------------
   WAT ER LAG. Vier pagina's — /energy-hubs, /microgrids, /systeem-laadpalen en
   /vibe-control — stonden als BEWUSTE UITZONDERING met de grond dat hun knop
   een Calendly-afspraak boekt en dat vervangen een commercieel besluit is. Die
   grond is juist en blijft staan.

   WAT ER ONDER DIE GROND WEGVIEL, en dat is gemeten op 5 december 2026:

     grep -c 'href="/aanvraag'  energy-hubs.html microgrids.html \
                                systeem-laadpalen.html vibe-control.html
     0  0  0  0

   Nul. Op deze vier pagina's kan een bezoeker GEEN rapportage aanvragen —
   niet via een knop, niet via een tekstlink, nergens. De hele rapportagemotor
   is er voor hen onbereikbaar. Dat is geen commerciële afweging meer maar een
   ontbrekende route, en §8 van de opdracht zegt met zoveel woorden: maak van
   een ontbrekend directiebesluit geen algemene ontwikkelblokkade.

   DE KEUZE, EN WAAROM ZIJ VEILIG EN OMKEERBAAR IS. De Calendly-knop blijft de
   PRIMAIRE knop en wordt niet aangeraakt: niet zijn href, niet zijn tekst, niet
   zijn klasse. Er komt een route BIJ, als ghost-knop direct achter hem, met de
   volledige context van de conversiecomponent. Het commerciële besluit gaat
   over welke route PRIMAIR is, en dat besluit wordt hier niet genomen.

   WAT ZIJ KOST, en dat hoort er eerlijk bij: de afsluitende rij draagt daarna
   drie knoppen in plaats van twee. Dat is drukker. Afgezet tegen een pagina
   waarvan de bezoeker geen rapportage kán aanvragen, is dat de goedkopere kant.

   VIER GRENZEN.
   1. ALLEEN `paginatype: oplossing`. Precies deze vier dragen Calendly én dat
      paginatype — gemeten: home 1, sector 5, project 16, oplossing 4. De
      andere 22 blijven onaangeroerd; een projectcase is een referentie en geen
      conversiepagina, en de homepagina is een eigen afweging.
   2. ALLEEN BIJ EEN CALENDLY-KNOP. Een andere externe bestemming is een andere
      vraag en krijgt hier geen route bij.
   3. NIETS ALS DE PAGINA AL EEN AANVRAAGROUTE HEEFT. Een tweede knop naar
      dezelfde bestemming is geen route maar ruis.
   4. IDEMPOTENT EN TERUGDRAAIBAAR, net als de hoofdpas: de ingevoegde knop
      draagt `data-conversie-neven`, wordt daaraan herkend en wordt door
      `--terug --schrijf` in zijn geheel weer verwijderd.
   ========================================================================== */
const NEVENROUTE_PAGINATYPEN = ['oplossing'];
const IS_CALENDLY = /^https?:\/\/(www\.)?calendly\.com/;

/**
 * De ghost-klasse die bij DEZE rij hoort.
 *
 * GEMETEN WAAROM DIT NIET EEN VASTE STRING IS. De afsluitende sectie is op
 * energy-hubs en systeem-laadpalen donker en draagt `ve-btn--ghost-dark`; op
 * microgrids en vibe-control is zij licht en draagt `ve-btn--ghost`. Een vaste
 * klasse zou op twee van de vier pagina's een onleesbare knop opleveren. Daarom
 * wordt de klasse van de ghost-knop die al in dezelfde rij staat overgenomen,
 * en alleen als die er niet is valt hij terug op de lichte variant.
 */
function ghostklasseNa(html, vanaf) {
  const venster = html.slice(vanaf, vanaf + 600);
  const m = /class="(ve-btn ve-btn--ghost[^"]*)"/.exec(venster);
  return m ? m[1] : 've-btn ve-btn--ghost ve-btn--lg';
}

function waaromNiet(href) {
  const h = String(href || '');
  if (IS_CALENDLY.test(h)) {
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

  const opSchijf = readFileSync(pad, 'utf8');

  /* ---------------------------------------------------------- terugdraaien */
  if (TERUG) {
    /* DE AFSPRAAKKNOPPEN EERST EN BUITEN ELKE `continue`. Elk van de takken
       hieronder eindigt met `continue`, dus een terugdraai die ná een van hen
       zou staan, wordt op de meeste pagina's nooit bereikt. Gemeten op de
       dertig pagina's met een afspraakknop: vier dragen een nevenroute en
       zouden hun verrijkte href houden. Daarom staat hij vóór alles, en daarom
       draagt elke uitkomst het aantal mee in plaats van een eigen stand. */
    const terugBoeking = draaiBoekingenTerug(opSchijf);
    const origineel = terugBoeking.html;
    const boek = terugBoeking.aantal ? { boekingsherkomst_teruggedraaid: terugBoeking.aantal } : {};
    const schrijfBoeking = () => { if (SCHRIJF && origineel !== opSchijf) writeFileSync(pad, origineel); };

    /* DE NEVENROUTE VÓÓR DE HOOFDPAS, want zij staat op pagina's die GEEN
       `data-conversie` dragen — zij raakt de primaire knop immers niet aan.
       Zou de terugdraai alleen op dat merk kijken, dan bleef de ingevoegde
       knop staan en was de pas niet omkeerbaar. */
    const neven = NEVEN_KNOP.exec(origineel);
    if (neven) {
      /* Ook de witruimte vóór de knop gaat mee: anders blijft er een lege
         regel met inspringing achter en is het bestand niet byte-identiek. */
      const voor = origineel.slice(0, neven.index).replace(/\s*$/, '');
      const html = `${voor}${origineel.slice(neven.index + neven[0].length)}`;
      if (SCHRIJF) writeFileSync(pad, html);
      uitkomsten.push({ url, uitkomst: 'NEVENROUTE_TERUGGEDRAAID', ...boek });
      continue;
    }
    if (!/data-conversie="/.test(origineel)) {
      schrijfBoeking();
      uitkomsten.push({
        url,
        uitkomst: terugBoeking.aantal ? 'BOEKINGSHERKOMST_TERUGGEDRAAID' : 'NIET_AANGESLOTEN',
        ...boek,
      });
      continue;
    }
    const m = laatsteKnop(origineel);
    if (!m) { schrijfBoeking(); uitkomsten.push({ url, uitkomst: 'KNOP_WEG', ...boek }); continue; }
    const oudeHref = attribuut(m[1], 'data-cta-origineel');
    const oudeTekst = attribuut(m[1], 'data-cta-tekst-origineel');
    if (oudeHref == null) { schrijfBoeking(); uitkomsten.push({ url, uitkomst: 'GEEN_ORIGINEEL', ...boek }); continue; }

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
    uitkomsten.push({ url, uitkomst: 'TERUGGEDRAAID', naar: oudeHref, ...boek });
    continue;
  }

  /* ------------------------------------------------------------ aansluiten */

  /* ======================================================================
     DE AFSPRAAKKNOPPEN EERST, EN BUITEN ELKE VOORWAARDE.
     ----------------------------------------------------------------------
     NIET AFHANKELIJK VAN `conversieVoor()`, en dat is de kern. Vier van de
     dertig pagina's met een afspraakknop — /404, /contact, /over-ons en
     /projecten — hebben GEEN rapportagetype, dus geeft de conversiecomponent
     voor hen bewust geen weg en eindigt de pas hieronder meteen op
     UITGEZONDERD. Hun afspraakknop bestaat niettemin en droeg geen herkomst.
     Een pas die de verrijking achter die voorwaarde zet, laat juist de
     contactpagina ongemeten.

     NIET AFHANKELIJK VAN DE VLAG `conversieflow` om dezelfde reden: die vlag
     gaat over het aanbieden van een conversieBLOK, en hier wordt geen blok
     aangeboden. Er komen meetparameters bij een link die er al staat.
     ====================================================================== */
  const boeking = verrijkBoekingen(opSchijf, p, { campagne: campagneVlag });
  const origineel = boeking.html;
  const boek = (boeking.gewijzigd || boeking.ongewijzigd)
    ? {
      boekingsknoppen: boeking.gewijzigd + boeking.ongewijzigd,
      boekingsherkomst: boeking.gewijzigd ? 'GEZET' : 'ONGEWIJZIGD',
      boekingsurl: boeking.urls[0] || null,
    }
    : {};
  const schrijfBoeking = () => { if (SCHRIJF && origineel !== opSchijf) writeFileSync(pad, origineel); };

  let conv = null;
  /* DE CAMPAGNE GAAT OOK DE EIGEN KETEN IN, en niet alleen de Calendly-link.
     `campagne` is een AANVRAAGVELD: via `/aanvraag?campagne=…` landt hij in
     `aanvraag.campagne`, en vandaar in de lead, de businesscase en de
     offerte-overdracht. Dat is de helft van §14 die Calendly NIET kan leveren,
     want uit een Calendly-boeking komt geen lead in dit platform. */
  try { conv = conversieVoor(url, { campagne: campagneVlag }); } catch { conv = null; }

  if (!conv) {
    schrijfBoeking();
    uitkomsten.push({
      url, uitkomst: 'UITGEZONDERD',
      paginatype: p.paginatype || null,
      waarom: 'de conversiecomponent geeft voor deze pagina bewust geen weg',
      ...boek,
    });
    continue;
  }

  const m = laatsteKnop(origineel);
  if (!m) {
    schrijfBoeking();
    uitkomsten.push({
      url, uitkomst: 'GEEN_KNOP', paginatype: p.paginatype || null,
      waarom: 'geen <a class="ve-btn ve-btn--primair"> gevonden; deze pagina draagt geen primaire knop',
      ...boek,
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
    /* ------------------------------------------------- DE NEVENROUTE ------
       De primaire knop blijft precies zoals hij is; er komt een route bij.
       Zie de toelichting bij NEVENROUTE_PAGINATYPEN hierboven. */
    const mag = NEVENROUTE_PAGINATYPEN.includes(p.paginatype)
      && IS_CALENDLY.test(String(bewaardeHref || ''))
      && conv.aan === true;
    if (mag && NEVEN_KNOP.test(origineel)) {
      /* DE REDEN HOORT ERBIJ, en die regel is op 5 december 2026 bij de
         samenvoeging gebleken. Deze stand was nieuw en droeg alleen een url,
         een paginatype en een rapportagetype — geen `waarom`. Een toets uit een
         ander pakket eist van ELKE niet-aangesloten uitkomst een reden van
         betekenis, met de grond: "§2 van de vervolgopdracht vraagt directie om
         de uitzonderingen te kunnen wegen. Een uitzondering zonder reden is
         niet te wegen." Die eis geldt ook voor een stand die later is
         bijgekomen, en juist dan — een nieuwe naam zonder reden leest als een
         afgehandeld geval. */
      uitkomsten.push({
        url, uitkomst: 'NEVENROUTE_ONGEWIJZIGD',
        paginatype: p.paginatype || null, rapportagetype: conv.rapportagetype || null,
        huidigeCta: bewaardeHref,
        waarom: 'de primaire knop boekt een afspraak via Calendly en blijft onaangeroerd — dat is '
          + 'een bewuste commerciële keuze en vervangen is een besluit voor directie. Er is een '
          + 'NEVENROUTE naast gezet: een tweede knop naar /aanvraag met de volledige context '
          + `(rapportagetype ${conv.rapportagetype || 'onbekend'}, herkomst ${url}). Daarmee is de `
          + 'reis vanaf deze pagina te meten zonder de commerciële keuze te wijzigen; welke van de '
          + 'twee routes primair hoort te zijn, is NIET besloten.',
        ...boek,
      });
      schrijfBoeking();
      continue;
    }
    if (mag && /href="\/aanvraag/.test(origineel)) {
      schrijfBoeking();
      uitkomsten.push({
        url, uitkomst: 'BEWUSTE_UITZONDERING',
        paginatype: p.paginatype || null,
        huidigeCta: bewaardeHref,
        waarom: `${waaromNiet(hrefAlsPad(bewaardeHref, url))}. Een nevenroute is niet toegevoegd: `
          + 'deze pagina draagt al een verwijzing naar /aanvraag, en een tweede knop naar dezelfde '
          + 'bestemming is geen route maar ruis',
        zouZijn: conv.ctaUrl,
        ...boek,
      });
      continue;
    }
    if (mag) {
      const eind = m.index + m[0].length;
      /* DE INSPRINGING KOMT VAN DE REGEL VAN DE PRIMAIRE KNOP ZELF, en niet uit
         `splitsInhoud()`. Die laatste geeft de witruimte BINNEN de knop, en die
         is één niveau dieper — gemeten: de ingevoegde regel kwam met veertien
         spaties naast broers en zusters met twaalf. */
      const regelbegin = origineel.lastIndexOf('\n', m.index) + 1;
      const inspring = /^[ \t]*/.exec(origineel.slice(regelbegin, m.index))[0] || '  ';
      const klasse = ghostklasseNa(origineel, eind);
      const extra = `\n${inspring}<a class="${klasse}" href="${esc(conv.ctaUrl)}"`
        + ` data-conversie-neven="${esc(conv.rapportagetype || 'terugval')}">${esc(conv.ctaTekst)}</a>`;
      const html = origineel.slice(0, eind) + extra + origineel.slice(eind);
      if (SCHRIJF) writeFileSync(pad, html);
      uitkomsten.push({
        url, uitkomst: 'NEVENROUTE',
        paginatype: p.paginatype || null,
        rapportagetype: conv.rapportagetype || null,
        primair_blijft: bewaardeHref,
        naast: conv.ctaUrl,
        tekst: conv.ctaTekst,
        klasse,
        ...boek,
      });
      continue;
    }
    schrijfBoeking();
    uitkomsten.push({
      url, uitkomst: 'BEWUSTE_UITZONDERING',
      paginatype: p.paginatype || null,
      huidigeCta: bewaardeHref,
      waarom: waaromNiet(hrefAlsPad(bewaardeHref, url)),
      zouZijn: conv.ctaUrl,
      ...boek,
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

  /* VERGELIJKEN MET WAT ER OP SCHIJF STOND EN NIET MET `origineel`. Die laatste
     is de pagina ná de verrijking van de afspraakknoppen; zou de vergelijking
     daarop rusten, dan heet een pagina waarvan alléén die knoppen veranderden
     ONGEWIJZIGD en wordt zij niet geschreven. */
  if (html === opSchijf) {
    uitkomsten.push({ url, uitkomst: 'ONGEWIJZIGD', rapportagetype: conv.rapportagetype, ...boek });
    continue;
  }
  if (SCHRIJF) writeFileSync(pad, html);
  uitkomsten.push({
    url,
    /* ONGEWIJZIGD BLIJFT OVER DE PRIMAIRE KNOP GAAN. Veranderde alleen de
       afspraakknop, dan is er aan de aansluiting niets gebeurd en hoort deze
       pagina niet als AANGESLOTEN te worden geteld — dat getal moet over de
       aanvraagreis blijven gaan. */
    uitkomst: html === origineel ? 'ONGEWIJZIGD' : (alAangesloten ? 'BIJGEWERKT' : 'AANGESLOTEN'),
    rapportagetype: conv.rapportagetype || null,
    aan: Boolean(conv.aan),
    van: bewaardeHref,
    naar: conv.ctaUrl,
    tekst: conv.ctaTekst,
    ...boek,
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

/* DE AFSPRAAKKNOPPEN APART IN DE UITSLAG. Zij vallen onder ELKE uitkomst —
   UITGEZONDERD, BEWUSTE_UITZONDERING, NEVENROUTE_ONGEWIJZIGD, ONGEWIJZIGD —
   dus zonder eigen regel is uit de telling hierboven niet te zien dat er iets
   met ze is gebeurd. Dat was precies het gat van §14: de knoppen stonden in
   een stand die "bewust zo gelaten" heet, en droegen daarom nul herkomst. */
const metBoeking = uitkomsten.filter((u) => u.boekingsknoppen || u.boekingsherkomst_teruggedraaid);
const boekingsknoppen = metBoeking.reduce(
  (n, u) => n + (u.boekingsknoppen || u.boekingsherkomst_teruggedraaid || 0), 0,
);
if (metBoeking.length) {
  console.log(`\n  AFSPRAAKKNOPPEN — ${boekingsknoppen} op ${metBoeking.length} pagina's`);
  if (TERUG) {
    console.log('    herkomst teruggedraaid naar de oorspronkelijke bestemming');
  } else {
    const gezet = metBoeking.filter((u) => u.boekingsherkomst === 'GEZET').length;
    console.log(`    ${gezet} pagina('s) kregen herkomst op elke afspraakknop`);
    console.log(`    ${metBoeking.length - gezet} pagina('s) droegen hem al en zijn niet aangeraakt`);
    const perPaginatype = {};
    for (const u of metBoeking) {
      const t = u.paginatype || 'onbekend';
      perPaginatype[t] = (perPaginatype[t] || 0) + 1;
    }
    for (const [k, v] of Object.entries(perPaginatype).sort((a, b) => b[1] - a[1])) {
      console.log(`      ${String(v).padStart(3)}  ${k}`);
    }
    const voorbeeld = metBoeking.find((u) => u.boekingsurl);
    if (voorbeeld) console.log(`    voorbeeld: ${voorbeeld.boekingsurl}`);
  }
}

if (jsonPad) {
  writeFileSync(resolve(jsonPad), JSON.stringify({
    gedraaid: SCHRIJF ? 'geschreven' : 'droog',
    modus: TERUG ? 'terug' : 'aansluiten',
    telling: tel,
    campagne: campagneVlag,
    afspraakknoppen: { paginas: metBoeking.length, knoppen: boekingsknoppen },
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
