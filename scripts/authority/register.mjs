/* ============================================================================
   AUTHORITY ENGINE — HET VERTALINGENREGISTER EN ZIJN VALIDATIE BIJ HET LADEN
   ----------------------------------------------------------------------------
   `data/vertalingen.json` draagt de vertalingen die een mens heeft gemaakt na
   het LEZEN van de besluittekst. Dit bestand leest dat register en weigert het
   zodra er iets in staat dat niet door de poorten kan komen — bij het laden en
   niet pas bij het renderen, om dezelfde reden als `laadVerplichtingen()` in
   rapport/wetgeving.mjs: wie een item toevoegt zonder bron-URL hoort dat
   onmiddellijk te horen en niet wanneer een bulletin van de persen komt.

   WAAROM DE BESLUITTEKST NIET IN HET REGISTER STAAT, en dit is de belangrijkste
   keuze in dit bestand. Poort B5 toetst elk citaat tegen de besluittekst. Zou
   die tekst naast de vertaling in hetzelfde bestand staan, dan toetst B5 een
   citaat tegen een kopie die dezelfde hand heeft neergezet — en dan is de poort
   een spiegel. De tekst MOET dus van buiten komen: uit de oogst (netwerk) of
   uit een fixture die letterlijk van de bron is overgenomen. `bouwVertalingen()`
   eist hem daarom als tweede argument en verzint hem nooit.

   DE REDACTIEDOCTRINE die bij het vullen van dit register hoort, in één regel:
   een toelichting mag een woord van de bron UITLEGGEN en nooit een gevolg
   TOEVOEGEN. "Tijdsafhankelijk wil zeggen dat het tarief van het tijdstip
   afhangt" legt het woord van de bron uit. "Dus wordt uw energierekening
   hoger" voegt een gevolg toe dat de bron niet berekent, en is daarmee een
   bewering van ons in een document dat zijn gezag aan de bron ontleent.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { maakVertaling, toetsVertalingen, isIsoDatum } from './vertaling.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));

/* HET REGISTER STAAT NU NAAST DE CODE: scripts/authority/data/vertalingen.json.
   DE NAAD NAAR DE REPOCONVENTIE, met coördinaten. De rest van deze repository
   zet geredigeerde data onder `<wortel>/data/<onderwerp>/` — gemeten:
   data/wetgeving/verplichtingen.json bestaat, naast acht andere mappen onder
   data/. Wil de hoofdsessie dit register daarheen verplaatsen, dan is dit de
   enige regel die wijzigt:

     export const REGISTERPAD = join(WORTEL, 'data', 'authority', 'vertalingen.json');

   WORTEL bestaat in dit product, maar NIET in dit bestand: hij is
   geëxporteerd uit bulletin.mjs (`export const WORTEL = join(HIER, '..', '..')`)
   en moet hier dus worden geïmporteerd, of met diezelfde twee stappen omhoog
   uit `HIER` worden gebouwd. In de oplevering van deze laag stond `WORTEL` bij
   dit bestand genoemd alsof hij hier al was; dat was onjuist. */
export const REGISTERPAD = join(HIER, 'data', 'vertalingen.json');

/** De velden die een registerpost draagt. Een onbekend veld is een fout. */
export const POSTVELDEN = Object.freeze([
  'sleutel', 'publicatiedatum', 'type', 'titel', 'bron_url', 'opgehaald', 'redactienota', 'item',
]);

/**
 * Leest en valideert het register.
 *
 * Gooit bij een fout in plaats van een lege lijst terug te geven. Een lege
 * lijst zou hier als "er zijn geen vertalingen" lezen, en dat is precies het
 * verschil tussen een stille maand en een kapot register.
 */
export function laadRegister(pad = REGISTERPAD) {
  let ruw;
  try {
    ruw = readFileSync(pad, 'utf8');
  } catch (e) {
    throw new Error(`het vertalingenregister is niet te lezen op ${pad}: ${e.message}`);
  }
  let reg;
  try {
    reg = JSON.parse(ruw);
  } catch (e) {
    throw new Error(`het vertalingenregister is geen geldige JSON: ${e.message}`);
  }

  if (!reg || typeof reg !== 'object' || Array.isArray(reg)) {
    throw new Error('het vertalingenregister is geen object');
  }
  if (!Array.isArray(reg.vertalingen)) {
    throw new Error('het vertalingenregister draagt geen lijst `vertalingen`');
  }
  for (const d of ['vanaf', 'tot']) {
    if (!isIsoDatum(reg.periode?.[d])) {
      throw new Error(`periode.${d} is geen ISO-datum: ${reg.periode?.[d]}`);
    }
  }
  if (reg.periode.vanaf > reg.periode.tot) {
    throw new Error(`periode.vanaf (${reg.periode.vanaf}) ligt na periode.tot (${reg.periode.tot})`);
  }

  const gezien = new Set();
  reg.vertalingen.forEach((p, i) => {
    const waar = `vertalingen[${i}]`;
    const vreemd = Object.keys(p || {}).filter((k) => !POSTVELDEN.includes(k));
    if (vreemd.length) throw new Error(`${waar} draagt onbekende velden: ${vreemd.join(', ')}`);
    for (const v of ['sleutel', 'bron_url', 'titel', 'redactienota']) {
      if (typeof p?.[v] !== 'string' || !p[v].trim()) throw new Error(`${waar}.${v} ontbreekt`);
    }
    /* DE REDACTIENOTA IS VERPLICHT. Niet uit netheid: zij is de plek waar staat
       welke keuze een mens heeft gemaakt bij het lezen van het besluit. Een
       vertaling zonder die nota is een vertaling waarvan niemand meer weet
       waarom zij zo staat, en die kan niemand nalezen of weerleggen. */
    for (const d of ['publicatiedatum', 'opgehaald']) {
      if (!isIsoDatum(p?.[d])) throw new Error(`${waar}.${d} is geen ISO-datum: ${p?.[d]}`);
    }
    if (p.opgehaald < p.publicatiedatum) {
      throw new Error(`${waar}: opgehaald (${p.opgehaald}) ligt vóór publicatiedatum (${p.publicatiedatum})`);
    }
    if (gezien.has(p.sleutel)) throw new Error(`${waar}: sleutel ${p.sleutel} komt meer dan één keer voor`);
    gezien.add(p.sleutel);
  });

  return reg;
}

/**
 * Bouwt vertalingen uit het register en de aangeleverde besluitteksten.
 *
 * @param {object} reg      uitkomst van `laadRegister()`
 * @param {object} teksten  { [sleutel]: string } — de LETTERLIJK opgehaalde tekst
 * @param {object} opties   { peildatum }
 * @returns {{vertalingen: object[], zonder_tekst: object[], vormfouten: object[], contextPer: object}}
 */
export function bouwVertalingen(reg, teksten = {}, { peildatum = null } = {}) {
  const vertalingen = [];
  const zonderTekst = [];
  const vormfouten = [];
  const contextPer = {};

  for (const p of reg.vertalingen) {
    const tekst = teksten[p.sleutel];
    if (typeof tekst !== 'string' || !tekst.trim()) {
      /* GEEN TEKST IS GEEN VERTALING. De post verdwijnt niet stil: hij komt in
         `zonder_tekst` en de verantwoording kan melden dat er een vertaling
         klaarlag waarvan de bron niet is opgehaald. */
      zonderTekst.push({ sleutel: p.sleutel, waarom: 'de besluittekst is niet aangeleverd, dus is er niets om de citaten aan te toetsen' });
      continue;
    }
    const u = maakVertaling({
      sleutel: p.sleutel,
      item: p.item,
      besluittekst: tekst,
      type: p.type,
      titel: p.titel,
      bron_url: p.bron_url,
      opgehaald: p.opgehaald,
      publicatiedatum: p.publicatiedatum,
      peildatum,
    });
    if (!u.ok) {
      vormfouten.push({ sleutel: p.sleutel, waarom: u.waarom });
      continue;
    }
    /* `titel` en `redactienota` reizen BUITEN het item mee. In het item zou
       een vijfde veld de vorm breken die `maakItem()` afdwingt; hier zijn ze
       wat ze zijn: de officiële titel waarmee een lezer het stuk terugvindt, en
       de notitie van wie het besluit heeft gelezen. Beide gaan door
       `scanVerbodenBeweringen()`, want ook een officiële titel die wij
       overnemen wordt onze tekst. */
    vertalingen.push({ ...u.vertaling, titel: p.titel, redactienota: p.redactienota });
    contextPer[p.sleutel] = { besluittekst: tekst, periode: reg.periode, peildatum };
  }

  return { vertalingen, zonder_tekst: zonderTekst, vormfouten, contextPer };
}

/**
 * Laadt, bouwt en toetst in één aanroep.
 *
 * `ok` is false zodra er ook maar één vormfout of één poortbevinding is. Dat is
 * de faalgesloten kant: een bulletin met één onjuiste vertaling is geen
 * bulletin met één foutje, het is een bulletin dat niemand meer kan vertrouwen.
 */
export function registerKlaar(teksten, { pad = REGISTERPAD, peildatum = null } = {}) {
  const reg = laadRegister(pad);
  const gebouwd = bouwVertalingen(reg, teksten, { peildatum });
  const toets = toetsVertalingen(gebouwd.vertalingen, gebouwd.contextPer);
  return {
    ok: toets.ok && gebouwd.vormfouten.length === 0,
    periode: reg.periode,
    ...gebouwd,
    toets,
  };
}
