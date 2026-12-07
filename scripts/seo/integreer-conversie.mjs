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
import { magAansluiten, hrefAlsPad } from './lib/aansluitbaar.mjs';
import { isAfspraakknop, PLANNER_PAD } from './lib/boekingsherkomst.mjs';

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
   wordt vervangen. Een pagina kan meerdere primaire knoppen hebben: boven in
   de hero en onderaan in de donkere sectie.

   ───────── ALLE PRIMAIRE KNOPPEN, EN NIET ALLEEN DE AFSLUITENDE ──────────
   HIER STOND `laatsteKnop()`, EN DAT KOSTTE 369 PAGINA'S HUN HERO-CTA. Die
   functie gaf `alle[alle.length - 1]` terug met als grond: "dat is de
   afsluitende conversiesectie, en dat is waar de bezoeker is als hij het
   artikel uit heeft". Daarmee werkte deze pas per definitie op precies ÉÉN
   knop per pagina, hoeveel er ook stonden.

   GEMETEN OP 6 DECEMBER 2026 over de uitgeleverde pagina's: 451 dragen een
   primaire knop, 394 dragen er MEER DAN ÉÉN, en op 383 droeg de LAATSTE de
   conversieweg terwijl een EERDERE die niet droeg. Waar die eerdere knop heen
   wees, apart geteld: 349 keer /energieadvies, 20 keer /contact en 14 keer een
   ANKER op dezelfde pagina. Die laatste 14 zijn GEEN gebrek — een anker houdt
   de bezoeker op de pagina en voert hem naar het aanvraagblok eronder — dus
   ging het gebrek over 369 pagina's.

   DE BESCHERMING IS `magAansluiten()` EN NIET EEN LIJST PAGINA'S. Een knop die
   naar een anker op de eigen pagina wijst, naar een externe bestemming of naar
   navigatie binnen de site, keurt zij niet goed; die blijft dus staan waar hij
   stond. Nagemeten op dezelfde dag, per pagina en niet per aantal: 369
   pagina's dragen meer dan één AANSLUITBARE knop, 34 precies één, en op 46
   keurt zij er geen enkele goed. En op GEEN ENKELE pagina keurt zij een
   eerdere knop goed terwijl zij de laatste afwijst — de nevenroute hieronder
   weegt daarom nog steeds de afsluitende knop, en dat is dezelfde knop als
   voorheen.

   DE AFSLUITENDE KNOP HEEFT NOG ÉÉN EIGEN ROL, en alleen die: de NEVENROUTE
   wordt erachter ingevoegd, want dat is de rij waar zij hoort. Dat is een
   plaatsbepaling en geen beleid over welke knop mag worden aangesloten.
   ========================================================================== */
const KNOP = /<a\s+class="ve-btn ve-btn--primair[^"]*"([^>]*)>([\s\S]*?)<\/a>/g;

/** De ingevoegde nevenroute, aan haar eigen merk herkenbaar. Zie NEVENROUTE. */
const NEVEN_KNOP = /<a\s+class="ve-btn ve-btn--ghost[^"]*"[^>]*data-conversie-neven="[^"]*"[^>]*>[\s\S]*?<\/a>/;

/** Elke primaire knop op de pagina, in DOCUMENTORDE. */
function primaireKnoppen(html) {
  return [...html.matchAll(KNOP)];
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
   DE TABEL EN DE VRAAG STAAN SINDS 7 DECEMBER 2026 IN `lib/aansluitbaar.mjs`,
   en niet meer hier. De reden staat in de kop van dat bestand: dit bestand is
   een CLI met uitvoerende code op het hoogste niveau, dus kon geen enkele
   toets de vraag stellen zonder de hele pas over 450 pagina's te draaien. De
   poort in scripts/seo/test/integratie-duurzaamheid.test.mjs gebruikte daarom
   een proxy, en die proxy meldde na de samenvoeging met origin/main een
   gebrek dat niet bestond.

   ER IS GEEN TWEEDE KOPIE. Deze pas en die poort stellen nu dezelfde vraag aan
   dezelfde tabel; `hrefAlsPad` wordt hier doorgegeven zodat bestaande
   invoerpaden blijven werken.
   ========================================================================== */
export { hrefAlsPad, AANSLUITBAAR } from './lib/aansluitbaar.mjs';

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

/* ============================================================================
   HIER STOND `IS_CALENDLY`, EN DIE REGEL DEED MEER WERK DAN HIJ LEEK TE DOEN
   ----------------------------------------------------------------------------
   Hij hield de primaire afspraakknop buiten deze pas, met de reden die
   hieronder nog staat: vervangen door een formulier is een besluit voor
   directie. Toen origin/main de externe planner verving door de EIGEN planner
   op /contact, vond dat patroon niets meer — en omdat `/contact` in de
   aansluitbare lijst staat als 'generiek contact', herschreef deze pas de
   afspraakknop op 26 pagina's naar /aanvraag.

   `isAfspraakknop()` uit lib/boekingsherkomst.mjs weegt de bestemming ÉN de
   knoptekst, en is daar tegen mains werkelijke wijziging gevalideerd. Zie de
   toelichting bij `PLANNERKNOPTEKSTEN` in dat bestand.
   ========================================================================== */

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

function waaromNiet(href, tekst = null) {
  const h = String(href || '');
  if (isAfspraakknop(h, tekst)) {
    return `de knop boekt een afspraak in de eigen planner op ${PLANNER_PAD}; dat is een bewuste `
      + 'commerciële keuze en vervangen door een formulier is een besluit voor directie';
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

/* ==========================================================================
   DE STAND VAN ÉÉN KNOP, EN WAAROM DIE OP DE BEWAARDE HERKOMST RUST
   --------------------------------------------------------------------------
   Een knop die deze pas eerder heeft aangesloten, wijst naar `/aanvraag` met
   context. Hem op zijn HUIDIGE href wegen zou hem elke volgende run opnieuw
   als "aanvraagreis zonder context" behandelen; hij wordt daarom gewogen op
   waar hij OORSPRONKELIJK heen wees — en die staat in `data-cta-origineel`.
   Dat is dezelfde regel die de pas idempotent maakt.
   ========================================================================== */
function knopstand(m, url) {
  const attrs = m[1];
  const alAangesloten = /data-conversie="/.test(attrs);
  const deel = splitsInhoud(m[2]);
  const bewaardeHref = alAangesloten ? attribuut(attrs, 'data-cta-origineel') : attribuut(attrs, 'href');
  const bewaardeTekst = alAangesloten ? attribuut(attrs, 'data-cta-tekst-origineel') : deel.tekst;
  /* DE AFSPRAAKKNOP IS GEEN AANSLUITBARE KNOP, en die weging hoort HIER omdat
     zij de TEKST nodig heeft; `magAansluiten()` ziet alleen de href. Zie de
     toelichting hierboven bij de plek waar `IS_CALENDLY` stond. */
  const afspraak = isAfspraakknop(bewaardeHref, bewaardeTekst);
  return {
    m, attrs, alAangesloten, deel, bewaardeHref, bewaardeTekst, afspraak,
    groep: afspraak ? null : magAansluiten(bewaardeHref, url),
    /* MOET DEZE PAS ZIJN EIGEN WERK INTREKKEN? Dat is waar wanneer hij de knop
       eerder heeft aangesloten en hij hem nu uitzondert. Zonder deze stand
       meldt de pas de knop als 'bewuste uitzondering' terwijl hij op schijf nog
       naar /aanvraag wijst — een uitslag die zegt dat de planner er staat
       terwijl hij er niet staat. Gemeten geval: 26 pagina's. */
    trekIn: alAangesloten && afspraak,
  };
}

/* CHIRURGISCH: alleen `href` vervangen en de drie data-attributen toevoegen of
   bijwerken. Alle andere attributen en alle witruimte binnen de knop blijven
   zoals zij waren. De code zegt waarom: een eerste versie van deze pas
   herbouwde de knop als geheel, en toen verschilden 377 bestanden alleen op
   witruimte na het terugdraaien. */
function aangeslotenKnop(stand, conv) {
  const schoneAttrs = stand.attrs
    .replace(/\s*data-conversie="[^"]*"/, '')
    .replace(/\s*data-cta-origineel="[^"]*"/, '')
    .replace(/\s*data-cta-tekst-origineel="[^"]*"/, '')
    .replace(/href="[^"]*"/, `href="${esc(conv.ctaUrl)}"`);
  const nieuweAttrs = `${schoneAttrs}`
    + ` data-conversie="${esc(conv.rapportagetype || 'terugval')}"`
    + ` data-cta-origineel="${bewaar(stand.bewaardeHref)}"`
    + ` data-cta-tekst-origineel="${bewaar(stand.bewaardeTekst)}"`;
  const klasseStaart = /ve-btn--primair([^"]*)"/.exec(stand.m[0])[1];
  const deel = stand.deel;
  return `<a class="ve-btn ve-btn--primair${klasseStaart}"${nieuweAttrs}>`
    + `${deel.inspring}${esc(conv.ctaTekst)}${deel.uitspring}${deel.staart}</a>`;
}

/** Dezelfde chirurgie de andere kant op: de href terug, de drie merken eraf. */
function teruggedraaideKnop(stand) {
  const schoneAttrs = stand.attrs
    .replace(/\s*data-conversie="[^"]*"/, '')
    .replace(/\s*data-cta-origineel="[^"]*"/, '')
    .replace(/\s*data-cta-tekst-origineel="[^"]*"/, '')
    .replace(/href="[^"]*"/, `href="${stand.bewaardeHref}"`);
  const deel = stand.deel;
  const tekst = stand.bewaardeTekst == null ? deel.tekst : stand.bewaardeTekst;
  const klasseStaart = /ve-btn--primair([^"]*)"/.exec(stand.m[0])[1];
  return `<a class="ve-btn ve-btn--primair${klasseStaart}"${schoneAttrs}>`
    + `${deel.inspring}${tekst}${deel.uitspring}${deel.staart}</a>`;
}

/**
 * Vervang een reeks knoppen in DOCUMENTORDE, in één doorloop.
 *
 * WAAROM NIET MET `replace()` PER KNOP. De knoppen op één pagina zijn vaak
 * tekstueel IDENTIEK — dezelfde klasse, dezelfde href, dezelfde tekst — en dan
 * vervangt een `replace()` op de eerste treffer de verkeerde. Deze doorloop
 * gebruikt de INDEX van elke treffer, en knipt het bestand ertussen ongemoeid
 * door. Alles buiten de knoppen blijft daarmee byte-identiek.
 */
function vervangKnoppen(html, standen, maak) {
  let uit = '';
  let cursor = 0;
  for (const stand of standen) {
    uit += html.slice(cursor, stand.m.index) + maak(stand);
    cursor = stand.m.index + stand.m[0].length;
  }
  return uit + html.slice(cursor);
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
/* De pagina's waar deze pas zijn EIGEN eerdere aansluiting heeft ingetrokken.
   Apart van `uitkomsten`, want het is geen uitkomst van deze run maar een
   correctie op een vorige — en dat verschil hoort in de uitslag te staan. */
const ingetrokken = [];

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
    /* ══════════ ELKE AANGESLOTEN KNOP TERUG, EN NIET ALLEEN DE LAATSTE ══════
       Deze tak las `laatsteKnop()`, en dat was precies zo veilig als de
       aansluitrichting die hem ook las: zolang er één knop per pagina werd
       aangesloten, draaide één knop per pagina terug. Sluit de pas er meer aan,
       dan laat een terugdraai op de laatste de HERO aangesloten achter — en dan
       is de pas niet meer omkeerbaar en is de boom na een heen-en-terugronde
       niet byte-identiek. Dat is de eigenschap waar de toets hiernaast op
       staat, en zij meet een echte heen-en-terugronde over de hele boom. */
    const aangesloten = primaireKnoppen(origineel)
      .map((m) => knopstand(m, url))
      .filter((s) => s.alAangesloten);
    if (!aangesloten.length) { schrijfBoeking(); uitkomsten.push({ url, uitkomst: 'KNOP_WEG', ...boek }); continue; }
    /* `data-cta-origineel` ontbreekt op ELKE aangesloten knop: dan is er geen
       herkomst om naar terug te zetten. Ontbreekt hij op sommige, dan draaien
       de knoppen die hem wél dragen terug en blijven de andere staan — melden
       dat er niets kan, zou dan onwaar zijn. */
    const metHerkomst = aangesloten.filter((s) => s.bewaardeHref != null);
    if (!metHerkomst.length) { schrijfBoeking(); uitkomsten.push({ url, uitkomst: 'GEEN_ORIGINEEL', ...boek }); continue; }

    const html = vervangKnoppen(origineel, metHerkomst, teruggedraaideKnop);
    if (SCHRIJF) writeFileSync(pad, html);
    uitkomsten.push({
      url,
      uitkomst: 'TERUGGEDRAAID',
      /* `naar` BLIJFT OVER DE AFSLUITENDE KNOP GAAN, zodat deze regel leesbaar
         blijft naast de uitslag van vóór deze ronde; het AANTAL staat ernaast
         en niet in de naam. */
      naar: metHerkomst[metHerkomst.length - 1].bewaardeHref,
      teruggedraaide_knoppen: metHerkomst.length,
      ...(metHerkomst.length === aangesloten.length
        ? {}
        : { knoppen_zonder_herkomst: aangesloten.length - metHerkomst.length }),
      ...boek,
    });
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

     ══ MAAR WEL AFHANKELIJK VAN WIE DE KNOP OWNT, SINDS 7 DECEMBER 2026 ═══════
     Tot die dag waren de twee passen disjunct DOOR DE BESTEMMING: de
     afspraakknop wees naar een externe dienst, en `magAansluiten()` keurt een
     externe bestemming nooit goed. Sinds de planner op het EIGEN plannerpad
     draait, staat diezelfde bestemming in de aansluitbare tabel als "generiek
     contact" — en dan willen beide passen dezelfde knop.

     GEMETEN wat dat kostte: /kennis/klimaatinstallatie-en-koellast droeg na één
     ketenrun `/contact?utm_…` (deze pas verrijkte eerst) en na een TWEEDE run
     `/aanvraag?…` (de aansluiting nam hem alsnog). Twee runs om één vast punt
     te halen, en het grootboek van lib/vingerafdruk.mjs verschoof in de eerste
     run mee — precies het gedrag dat dat grootboek moet uitsluiten.

     DE AANSLUITING GAAT VOOR, en dat is geen willekeur. Zij vervangt de
     BESTEMMING en dat is een besluit over de reis; deze verrijking zet alleen
     meetparameters op een link die blijft staan. Een knop die naar de
     aanvraagreis gaat, hoort haar acht contextparameters te dragen en niet een
     utm-staart naar een pagina waar hij toch niet meer naartoe gaat. */
  let conv = null;
  /* DE CAMPAGNE GAAT OOK DE EIGEN KETEN IN, en niet alleen de afspraaklink.
     `campagne` is een AANVRAAGVELD: via `/aanvraag?campagne=…` landt hij in
     `aanvraag.campagne`, en vandaar in de lead, de businesscase en de
     offerte-overdracht. Dat is de helft van §14 die een afspraak NIET kan
     leveren, want uit een boeking komt geen rapportage-aanvraag. */
  try { conv = conversieVoor(url, { campagne: campagneVlag }); } catch { conv = null; }

  /* ══════════ EERST INTREKKEN WAT DEZE PAS NIET HAD MOGEN AANSLUITEN ══════
     Een pas die zijn eigen werk niet kan INTREKKEN wanneer de uitsluitingsregel
     verscherpt, laat het defect staan en meldt het alleen. Dat is precies wat
     er gebeurde: na de samenvoeging met origin/main zondert deze pas de
     afspraakknop weer uit, maar op schijf wees hij nog naar de aanvraagroute —
     geteld over de uitgeleverde pagina's: 26.

     DIT IS GEEN TWEEDE TERUGDRAAIRICHTING. `--terug` trekt ALLES in; dit trekt
     uitsluitend de knoppen in die de pas vandaag zou uitzonderen, met dezelfde
     `teruggedraaideKnop()` als `--terug`, dus byte-identiek inclusief de
     oorspronkelijke tekst.

     EN HIJ STAAT VÓÓR `verrijkBoekingen()`, niet erna. Dat is geen ordening uit
     smaak: de ingetrokken knop wijst daarna naar het plannerpad, en alleen als
     de verrijking hem in DEZELFDE run nog ziet, draagt hij meteen zijn
     herkomst. Erna zou de keten twee runs nodig hebben om één vast punt te
     halen — precies het gedrag dat de toelichting hierboven gemeten heeft. */
  const standenVoor = primaireKnoppen(opSchijf).map((k) => knopstand(k, url));
  const inTeTrekken = standenVoor.filter((s) => s.trekIn);
  const naIntrekking = inTeTrekken.length
    ? vervangKnoppen(opSchijf, inTeTrekken, teruggedraaideKnop)
    : opSchijf;
  if (inTeTrekken.length) ingetrokken.push({ url, aantal: inTeTrekken.length });

  const boeking = verrijkBoekingen(naIntrekking, p, {
    campagne: campagneVlag,
    /* Alleen een PRIMAIRE knop op een pagina MET een conversieweg kan door de
       aansluiting worden overgenomen. Een ghost-knop (404.html) en elke knop
       op een pagina zonder weg blijven dus van deze pas.
       EN DE AFSPRAAKKNOP BLIJFT VAN DEZE PAS. Hij staat op het plannerpad, dus
       `magAansluiten()` keurt hem goed als 'generiek contact' — maar de
       aansluiting zondert hem uit, en dan zou deze grens hem aan een pas geven
       die hem niet aanraakt. Resultaat: een afspraakknop zonder herkomst. */
    overslaan: (href, attributen, tekst) => !!conv
      && /ve-btn--primair/.test(attributen)
      && !!magAansluiten(href, url)
      && !isAfspraakknop(href, tekst),
  });
  const origineel = boeking.html;
  const boek = (boeking.gewijzigd || boeking.ongewijzigd)
    ? {
      boekingsknoppen: boeking.gewijzigd + boeking.ongewijzigd,
      boekingsherkomst: boeking.gewijzigd ? 'GEZET' : 'ONGEWIJZIGD',
      boekingsurl: boeking.urls[0] || null,
    }
    : {};
  const schrijfBoeking = () => { if (SCHRIJF && origineel !== opSchijf) writeFileSync(pad, origineel); };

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

  const standen = primaireKnoppen(origineel).map((k) => knopstand(k, url));
  if (!standen.length) {
    schrijfBoeking();
    uitkomsten.push({
      url, uitkomst: 'GEEN_KNOP', paginatype: p.paginatype || null,
      waarom: 'geen <a class="ve-btn ve-btn--primair"> gevonden; deze pagina draagt geen primaire knop',
      ...boek,
    });
    continue;
  }

  /* HET GROEPSBELEID, NU OVER ELKE PRIMAIRE KNOP. Alleen een knop die vandaag
     al naar de aanvraagreis of naar het generieke contactformulier wijst, wordt
     aangesloten; `magAansluiten()` is de bescherming en zij weegt per knop. */
  const aansluitbaar = standen.filter((s) => s.groep);

  /* DE AFSLUITENDE KNOP IS DE MAATSTAF VAN DE UITZONDERINGSTAK, en dat is geen
     restant maar de juiste knop: de nevenroute wordt in ZIJN rij ingevoegd en
     de bewuste uitzondering gaat over de knop die de bezoeker onderaan vindt.
     Nagemeten op 6 december 2026 over alle geclassificeerde pagina's: er is
     geen pagina waar `magAansluiten()` een eerdere knop goedkeurt en de
     afsluitende afwijst, dus kiest deze tak dezelfde pagina's als voorheen. */
  const afsluitende = standen[standen.length - 1];
  const m = afsluitende.m;
  const bewaardeHref = afsluitende.bewaardeHref;

  if (!aansluitbaar.length) {
    /* ------------------------------------------------- DE NEVENROUTE ------
       De primaire knop blijft precies zoals hij is; er komt een route bij.
       Zie de toelichting bij NEVENROUTE_PAGINATYPEN hierboven. */
    const mag = NEVENROUTE_PAGINATYPEN.includes(p.paginatype)
      && isAfspraakknop(bewaardeHref, afsluitende.bewaardeTekst)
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
        waarom: `${waaromNiet(hrefAlsPad(bewaardeHref, url), afsluitende.bewaardeTekst)}. Een nevenroute is niet toegevoegd: `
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
      waarom: waaromNiet(hrefAlsPad(bewaardeHref, url), afsluitende.bewaardeTekst),
      zouZijn: conv.ctaUrl,
      ...boek,
    });
    continue;
  }

  /* ELKE AANSLUITBARE KNOP WORDT HERSCHREVEN, in documentorde en in één
     doorloop. De chirurgie zelf staat in `aangeslotenKnop()`: alleen de href en
     de drie data-attributen, alle andere attributen en alle witruimte binnen de
     knop blijven zoals zij waren. */
  const html = vervangKnoppen(origineel, aansluitbaar, (s) => aangeslotenKnop(s, conv));

  /* VERGELIJKEN MET WAT ER OP SCHIJF STOND EN NIET MET `origineel`. Die laatste
     is de pagina ná de verrijking van de afspraakknoppen; zou de vergelijking
     daarop rusten, dan heet een pagina waarvan alléén die knoppen veranderden
     ONGEWIJZIGD en wordt zij niet geschreven. */
  if (html === opSchijf) {
    uitkomsten.push({ url, uitkomst: 'ONGEWIJZIGD', rapportagetype: conv.rapportagetype, ...boek });
    continue;
  }
  if (SCHRIJF) writeFileSync(pad, html);
  /* NIEUW AANGESLOTEN OF BIJGEWERKT, EN DAT WEEGT NU OVER ALLE KNOPPEN. Hier
     stond `alAangesloten` van de ene knop die deze pas pakte. Met meer dan één
     knop is dat geen uitspraak meer over de pagina: een pagina waarvan de
     afsluitende knop al was aangesloten en de hero niet, is nieuw AANGESLOTEN
     en niet BIJGEWERKT. BIJGEWERKT blijft wat het was: élke aansluitbare knop
     droeg het merk al. */
  const nieuw = aansluitbaar.filter((s) => !s.alAangesloten).length;
  uitkomsten.push({
    url,
    /* ONGEWIJZIGD BLIJFT OVER DE PRIMAIRE KNOP GAAN. Veranderde alleen de
       afspraakknop, dan is er aan de aansluiting niets gebeurd en hoort deze
       pagina niet als AANGESLOTEN te worden geteld — dat getal moet over de
       aanvraagreis blijven gaan. */
    uitkomst: html === origineel ? 'ONGEWIJZIGD' : (nieuw === 0 ? 'BIJGEWERKT' : 'AANGESLOTEN'),
    rapportagetype: conv.rapportagetype || null,
    aan: Boolean(conv.aan),
    /* `van`, `naar` en `tekst` BLIJVEN OVER DE AFSLUITENDE KNOP GAAN, zodat
       deze rijen leesbaar blijven naast de matrix van vóór deze ronde. Wat de
       pas over de HELE pagina deed, staat in de twee tellingen ernaast — een
       eigenschap per pagina en geen vast aantal. */
    van: bewaardeHref,
    naar: conv.ctaUrl,
    tekst: conv.ctaTekst,
    primaire_knoppen: standen.length,
    aangesloten_knoppen: aansluitbaar.length,
    ...(nieuw && nieuw !== aansluitbaar.length ? { nieuw_aangesloten_knoppen: nieuw } : {}),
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
if (ingetrokken.length) {
  const n = ingetrokken.reduce((t, x) => t + x.aantal, 0);
  console.log(`\n  INGETROKKEN — ${n} knop(pen) op ${ingetrokken.length} pagina('s) stonden `
    + 'aangesloten terwijl deze pas hen uitzondert; hun oorspronkelijke bestemming en tekst zijn '
    + 'teruggezet. Dit is een CORRECTIE op een eerdere run en geen nieuwe uitkomst.');
  for (const x of ingetrokken.slice(0, 5)) console.log(`         ${x.url} (${x.aantal})`);
  if (ingetrokken.length > 5) console.log(`         … en nog ${ingetrokken.length - 5}`);
}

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
