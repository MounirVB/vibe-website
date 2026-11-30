/* ============================================================================
   AUTHORITY ENGINE — ACM-BESLUITEN NAAR VIER VELDEN, MET VIER POORTEN
   ----------------------------------------------------------------------------
   De vertaallaag tussen een ruwe Staatscourantpublicatie en een item dat een
   zakelijke afnemer kan lezen. Per besluit VIER velden en geen vijfde:

     besluit    wat de ACM besloot, in één zin, zonder interpretatie
     voor_wie   de doelgroep UIT HET BESLUIT, niet een geschatte doelgroep
     handeling  wat een bedrijf nu anders moet doen — alleen als het besluit
                dat zegt. Staat het er niet, dan staat er GEEN_ACTIE
     bron       kenmerk, datum, link

   WAAROM DIT GEEN SAMENVATTER IS. Wij vertalen een besluit, wij duiden het
   niet. Dat is geen disclaimer onderaan maar de reden dat poort A2 bestaat:
   het enige handelingsadvies dat deze laag doorlaat is een advies dat het
   besluit ZELF uitspreekt, letterlijk, met de aangehaalde woorden erin. Al het
   andere is juridisch advies, en dat geven wij niet.

   DE VIER POORTEN, elk met een negatieve test die bewijst dat hij afkeurt:

     A1  een item zonder kenmerk of zonder brondatum
     A2  een handelingsadvies dat niet letterlijk uit het besluit volgt
     A3  een besluit ouder dan de genoemde periode zonder dat die ouderdom
         erbij staat
     A4  de woorden moet, verplicht of boete zonder artikelverwijzing

   DIT IS EEN BIBLIOTHEEK EN GEEN PUBLICATIE. Er staat hier niets dat schrijft,
   rendert of uitgeeft. Elk item vraagt een menselijke lezing van het besluit
   vóór publicatie: een besluit verkeerd samenvatten is erger dan het niet
   samenvatten, en 977 energiebesluiten automatisch door een samenvatter halen
   zou precies dat op schaal doen.
   ========================================================================== */
import { plat, zinRond } from '../rapport/taalpoorten.mjs';

/* Dezelfde vorm als TAALPOORTEN in rapport/taalpoorten.mjs, en om dezelfde
   reden: een regel die alleen in een document staat, wordt een keer vergeten. */

/** De enige toegestane tekst wanneer het besluit geen handeling voorschrijft. */
export const GEEN_ACTIE = 'Dit besluit vraagt vandaag geen actie.';

/** De vier velden. Een vijfde is geen uitbreiding maar een lek. */
export const ITEMVELDEN = Object.freeze(['besluit', 'voor_wie', 'handeling', 'bron']);
export const BRONVELDEN = Object.freeze(['kenmerk', 'datum', 'link']);

/* De twee kenmerkvormen die ECHT voorkomen, gemeten op de 49 energiebesluiten
   van het afgelopen jaar:
     · het ACM-kenmerk    ACM/UIT/657322, ACM/DE/2017/205439
     · de publicatie-id   stcrt-2026-18961, en stcrt-2025-42323-n1 bij een
                          rectificatie
   Beide wijzen één document aan dat een lezer kan opvragen, en dat is wat A1
   moet waarborgen. Vrije tekst als "zie bijlage" wijst niets aan. */
export const KENMERK_ACM = /^ACM\/[A-Z]{2,6}\/(?:\d{4}\/)?\d{4,8}$/;
export const KENMERK_STCRT = /^stcrt-\d{4}-\d{1,6}(?:-n\d+)?$/;

/* De twee hosts waarop een CC0-bron van deze keten staat. Gemeten in de
   SRU-respons: `gzd:preferredUrl` wijst naar zoek.officielebekendmakingen.nl,
   `gzd:url` en `gzd:itemUrl` naar repository.overheid.nl. Een link naar
   acm.nl is GEEN bron in deze keten: daar is geen hergebruiksverklaring
   gelezen, en een item dat erheen wijst leunt op materiaal waarvan het recht
   niet vaststaat. */
export const BRONHOSTS = Object.freeze(['zoek.officielebekendmakingen.nl', 'repository.overheid.nl']);

/* Een aangehaald fragment moet lang genoeg zijn om niet per ongeluk in een
   besluit voor te komen. Bij tien tekens haalt "de ACM" de poort; bij 25 moet
   iemand echt een zinsdeel hebben overgenomen. */
export const MINIMUM_CITAAT = 25;

/** De aanhalingsvormen die in Nederlandse brontekst voorkomen. */
const CITAATPATROON = /[„"”']([^„"”']{3,})[”"']/g;

/* `artikel 3.121, derde lid, onder b` en `art. 5` zijn verwijzingen; `de wet`
   is er geen. Het lidwoord en het lidnummer doen niet mee — wat A4 eist is een
   NUMMER achter het woord artikel, want daarop kan een lezer controleren. */
const ARTIKELVERWIJZING = /\b(?:artikel|artikelen|art\.)\s*\d/;

/* De drie woorden uit A4, met hun vervoegingen. `moet` en `moeten` zijn aparte
   woorden en een woordgrens is dus niet genoeg om er één patroon van te maken
   zonder `moest` mee te nemen — dat is bewust: ook een voltooide verplichting
   is een verplichting en vraagt de verwijzing. */
const A4_WOORDEN = /\b(?:moet|moeten|moest|moesten|verplicht|verplichte|verplichting|verplichtingen|boete|boetes|boeteoplegging)\b/g;

/* ------------------------------------------------------------------ VORM
   `maakItem` is geen poort maar de vormcontrole die ervóór hoort. Hij weigert
   wat geen item IS; de poorten beoordelen een item dat wel een item is. */

/**
 * Bouwt een item en weigert alles wat niet de vier velden is.
 * @returns {{ok: true, item: object} | {ok: false, waarom: string}}
 */
export function maakItem(ruw) {
  if (!ruw || typeof ruw !== 'object' || Array.isArray(ruw)) {
    return { ok: false, waarom: 'een item is een object met vier velden' };
  }
  /* HET VIJFDE VELD. De opdracht zegt "vier velden en geen vijfde", en dat is
     geen stijlregel: elk extra veld is een plek waar een bewering het item
     binnenkomt die geen bron heeft. Een toelichting, een inschatting of een
     "relevantie" hoort hier niet, dus wordt hij geweigerd in plaats van
     stilzwijgend meegedragen. */
  const vreemd = Object.keys(ruw).filter((k) => !ITEMVELDEN.includes(k));
  if (vreemd.length) {
    return { ok: false, waarom: `een item draagt vier velden en geen vijfde; geweigerd: ${vreemd.join(', ')}` };
  }
  for (const v of ['besluit', 'voor_wie']) {
    if (typeof ruw[v] !== 'string' || !ruw[v].trim()) {
      return { ok: false, waarom: `${v} ontbreekt, en is niet af te leiden uit metadata` };
    }
  }
  /* `handeling` MOET gezet zijn. Een leeg veld leest als "er is niets aan de
     hand", en dat is een bewering over het besluit. Weet de redacteur het
     niet, dan is het item niet klaar — niet stil. */
  if (typeof ruw.handeling !== 'string' || !ruw.handeling.trim()) {
    return { ok: false, waarom: 'handeling ontbreekt; gebruik GEEN_ACTIE wanneer het besluit geen handeling voorschrijft' };
  }
  if (!ruw.bron || typeof ruw.bron !== 'object' || Array.isArray(ruw.bron)) {
    return { ok: false, waarom: 'bron ontbreekt' };
  }
  const vreemdeBron = Object.keys(ruw.bron).filter((k) => !BRONVELDEN.includes(k));
  if (vreemdeBron.length) {
    return { ok: false, waarom: `bron draagt kenmerk, datum en link en niets anders; geweigerd: ${vreemdeBron.join(', ')}` };
  }
  return {
    ok: true,
    item: {
      besluit: ruw.besluit.trim(),
      voor_wie: ruw.voor_wie.trim(),
      handeling: ruw.handeling.trim(),
      bron: {
        kenmerk: ruw.bron.kenmerk ?? null,
        datum: ruw.bron.datum ?? null,
        link: ruw.bron.link ?? null,
      },
    },
  };
}

function isIsoDatum(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** De tekstvelden van een item, met het pad erbij. `bron` is geen tekst. */
function teksten(item) {
  return [
    { veld: 'besluit', tekst: item.besluit },
    { veld: 'voor_wie', tekst: item.voor_wie },
    { veld: 'handeling', tekst: item.handeling },
  ].filter((x) => typeof x.tekst === 'string' && x.tekst.trim());
}

/* ================================================================== POORT A1
   Een item zonder kenmerk of zonder brondatum.

   DE LEZING DIE IK HEB GEKOZEN, want de opdracht laat twee toe. "Zonder
   kenmerk EN zonder brondatum" kan betekenen: afkeuren als BEIDE ontbreken.
   Deze poort keurt af als ÉÉN van de twee ontbreekt, en dat is de strengere
   kant. De reden is gemeten: van de 49 ACM-energiepublicaties van het
   afgelopen jaar dragen 15 geen kenmerk in de titel. Bij de losse lezing
   zouden die 15 passeren op hun datum alleen, en dan staat er een
   besluitsamenvatting in een publicatie die de lezer niet kan terugvinden.
   Controleerbaarheid is precies waar dit product zijn bestaansrecht aan
   ontleent, dus die 15 horen tegengehouden te worden tot iemand het kenmerk
   uit de besluittekst heeft gehaald. */
function a1(item) {
  const uit = [];
  const k = item.bron?.kenmerk;
  if (!k || !String(k).trim()) {
    uit.push('de bron draagt geen kenmerk');
  } else if (!KENMERK_ACM.test(String(k).trim()) && !KENMERK_STCRT.test(String(k).trim())) {
    /* Vrije tekst is geen kenmerk. Een kenmerk moet een document aanwijzen. */
    uit.push(`"${k}" is geen ACM-kenmerk en geen Staatscourant-publicatie-id`);
  }
  const d = item.bron?.datum;
  if (!d || !String(d).trim()) {
    uit.push('de bron draagt geen datum');
  } else if (!isIsoDatum(d)) {
    uit.push(`"${d}" is geen datum in de vorm JJJJ-MM-DD`);
  } else if (d > new Date().toISOString().slice(0, 10)) {
    /* Een brondatum in de toekomst is geen gemeten feit. Hij komt voor bij een
       typefout in het jaartal, en een besluit "van 2027" ondermijnt elk ander
       getal in dezelfde publicatie. */
    uit.push(`de brondatum ${d} ligt in de toekomst`);
  }
  if (!item.bron?.link || !String(item.bron.link).trim()) {
    uit.push('de bron draagt geen link');
  } else {
    let host = null;
    try { host = new URL(String(item.bron.link)).hostname; } catch { host = null; }
    if (!host) uit.push(`"${item.bron.link}" is geen geldige URL`);
    else if (!BRONHOSTS.includes(host)) uit.push(`${host} is geen CC0-bronhost van deze keten`);
  }
  return uit;
}

/* ================================================================== POORT A2
   Een handelingsadvies dat niet letterlijk uit het besluit volgt.

   HOE DEZE POORT WERKT, en waarom zo. Een advies passeert op precies twee
   manieren:

     1. het IS de vaste zin GEEN_ACTIE — het besluit schrijft niets voor;
     2. het draagt een aangehaald fragment van minstens MINIMUM_CITAAT tekens
        dat LETTERLIJK in de besluittekst voorkomt.

   Alles daarbuiten wordt afgekeurd, ook als het waar is. Een advies dat
   klinkt alsof het uit het besluit volgt, is het gevaarlijkste geval: het is
   niet te weerleggen zonder het besluit ernaast te leggen, en het is precies
   wat een tekstschrijver produceert die een besluit "begrijpelijk" maakt.

   ZONDER BESLUITTEKST KAN DEZE POORT NIETS BEVESTIGEN, en dan keurt hij af in
   plaats van door te laten. Dat is de kant waarop een onbeslisbare poort hoort
   te vallen. De tekst komt niet uit de SRU-respons — die draagt alleen
   metadata — dus hij moet bewust worden aangeleverd. */
function a2(item, context) {
  const h = String(item.handeling || '').trim();
  if (h === GEEN_ACTIE) return [];

  const bron = plat(context?.besluittekst || '');
  if (!bron) {
    return ['er is een handelingsadvies zonder besluittekst om het aan te toetsen'];
  }

  const citaten = [];
  CITAATPATROON.lastIndex = 0;
  let m;
  while ((m = CITAATPATROON.exec(h)) !== null) citaten.push(m[1]);

  if (!citaten.length) {
    return ['het handelingsadvies haalt het besluit niet aan; zonder letterlijk citaat is dit een eigen gevolgtrekking'];
  }
  const lang = citaten.filter((c) => plat(c).length >= MINIMUM_CITAAT);
  if (!lang.length) {
    return [`het aangehaalde fragment is korter dan ${MINIMUM_CITAAT} tekens en bewijst geen herkomst`];
  }
  const ontbreekt = lang.filter((c) => !bron.includes(plat(c)));
  if (ontbreekt.length) {
    /* HET ERNSTIGSTE GEVAL dat deze poort vangt: een citaat dat eruitziet als
       een aanhaling maar niet in het besluit staat. */
    return [`dit fragment staat niet in de besluittekst: "${ontbreekt[0].slice(0, 70)}"`];
  }
  return [];
}

/* ================================================================== POORT A3
   Een besluit ouder dan de genoemde periode, zonder dat die ouderdom erbij
   staat.

   Het product heet "wat de toezichthouder vorige maand besloot". Een besluit
   uit 2017 in die publicatie is niet verboden — het kan nog gelden en het kan
   het nieuwe besluit verklaren — maar het mag niet als recent LEZEN. Daarom:
   valt de brondatum vóór de periode, dan moet de ouderdom in de tekst van het
   item staan en niet in een kolomkop of een sorteerveld.

   Zonder periode in de context toetst deze poort niets, en dat is juist: dan
   is er geen "genoemde periode" waartegen iets oud kan zijn. Dat is iets
   anders dan A2, waar het ontbreken van de besluittekst de bewering
   onbeslisbaar maakt. */
function a3(item, context) {
  const vanaf = context?.periode?.vanaf;
  if (!vanaf || !isIsoDatum(vanaf)) return [];
  const d = item.bron?.datum;
  if (!isIsoDatum(d) || d >= vanaf) return [];

  const jaar = String(d).slice(0, 4);
  const alleTekst = plat(teksten(item).map((t) => t.tekst).join(' '));
  /* Het jaartal noemen is de eenvoudigste vorm van de ouderdom vermelden, en
     een expliciete ouderdomszin is de andere. Eén van de twee is genoeg; geen
     van de twee betekent dat de lezer een besluit van jaren terug voor nieuw
     houdt. */
  const noemtJaar = alleTekst.includes(jaar);
  const noemtOuderdom = /\b(?:ouder dan|uit \d{4}|van \d{4}|\d+\s*jaar oud|dateert uit|eerder besluit|niet recent)\b/.test(alleTekst);
  if (noemtJaar || noemtOuderdom) return [];
  return [`het besluit is van ${d} en valt vóór de periode die vanaf ${vanaf} loopt, zonder dat de tekst die ouderdom noemt`];
}

/* ================================================================== POORT A4
   De woorden moet, verplicht of boete zonder artikelverwijzing.

   PER ZIN EN NIET PER ITEM, met `zinRond()` uit taalpoorten.mjs. Dat is daar
   een gemeten correctie: een vrijwaring die een hele alinea ver keek, liet
   elke zin passeren die naast een voorbehoud stond. Hetzelfde geldt hier
   omgekeerd — een artikelverwijzing in zin één dekt een verplichting in zin
   vier niet. De verwijzing hoort bij de verplichting die zij onderbouwt.

   WAT DEZE POORT IN DE PRAKTIJK DOET. Gemeten: 370 van de 977
   energiepublicaties dragen het woord `ontheffing` in hun titel, vrijwel alle
   met de formulering "ontheffing van de verplichting tot het aanwijzen van een
   netbeheerder". Een `besluit`-veld dat zo'n titel overneemt, bevat dus het
   woord `verplichting` en wordt afgekeurd tot het artikel erbij staat. Dat is
   de bedoeling en geen bijwerking: juist bij die 370 is het artikel het enige
   dat de lezer vertelt waar de verplichting staat. */
function a4(item) {
  const uit = [];
  for (const { veld, tekst } of teksten(item)) {
    const p = plat(tekst);
    A4_WOORDEN.lastIndex = 0;
    let m;
    while ((m = A4_WOORDEN.exec(p)) !== null) {
      const zin = zinRond(p, m.index, m[0].length);
      if (ARTIKELVERWIJZING.test(zin)) continue;
      uit.push(`${veld}: "${m[0]}" staat in een zin zonder artikelverwijzing — ${zin.trim().slice(0, 90)}`);
    }
  }
  return uit;
}

export const POORTEN = Object.freeze([
  { code: 'A1', regel: 'Een item draagt een kenmerk, een brondatum en een controleerbare link.', toets: a1 },
  { code: 'A2', regel: 'Een handelingsadvies volgt letterlijk uit het besluit, of er staat dat het besluit geen actie vraagt.', toets: a2 },
  { code: 'A3', regel: 'Een besluit van vóór de genoemde periode noemt zijn eigen ouderdom.', toets: a3 },
  { code: 'A4', regel: 'Moet, verplicht of boete staat nooit zonder artikelverwijzing.', toets: a4 },
]);

/**
 * Toetst één item op de vier poorten.
 *
 * @param {object} item     uitkomst van `maakItem().item`
 * @param {object} context  { besluittekst?, periode?: { vanaf, tot } }
 * @returns {{ok: boolean, bevindingen: Array<{code, regel, waarom}>}}
 */
export function toetsItem(item, context = {}) {
  const bevindingen = [];
  for (const poort of POORTEN) {
    for (const waarom of poort.toets(item, context)) {
      bevindingen.push({ code: poort.code, regel: poort.regel, waarom });
    }
  }
  return { ok: bevindingen.length === 0, bevindingen };
}

/**
 * Toetst een reeks items. Geeft per item de uitkomst én een totaal, omdat een
 * reeks waarvan één item faalt niet uitgegeven kan worden zonder te weten
 * welk item dat was.
 */
export function toetsLijst(items, context = {}) {
  const per = items.map((item, i) => ({ index: i, ...toetsItem(item, context) }));
  return {
    ok: per.every((x) => x.ok),
    getoetst: per.length,
    afgekeurd: per.filter((x) => !x.ok).length,
    per,
  };
}

/**
 * Een CONCEPTitem uit een SRU-record.
 *
 * VULT DRIE VELDEN NIET IN, en dat is de kern van deze functie. `voor_wie` en
 * `handeling` staan in de BESLUITTEKST, en de SRU-respons draagt die niet —
 * gemeten: geen `dcterms:description`, geen `dcterms:abstract`. Ze afleiden
 * uit een titel zou een geschatte doelgroep en een verzonnen advies opleveren,
 * precies wat A2 moet tegenhouden. Deze functie levert daarom geen item maar
 * een omslag met een werklijst: wat een mens nog moet lezen.
 *
 * `besluit` krijgt de titel ONGEWIJZIGD. Een ingekorte titel is al een
 * redactionele keuze, en die hoort bij de mens die het besluit leest.
 */
export function uitSruRecord(record) {
  const ontbreekt = [];
  const kenmerk = record?.kenmerk || record?.publicatie_id || null;
  if (!record?.kenmerk) {
    /* Gemeten: 15 van 49. De publicatie-id is een geldig kenmerk voor A1, maar
       het ACM-kenmerk is het nummer waarmee de ACM zelf naar het besluit
       verwijst. Dat het ontbreekt, hoort op de werklijst. */
    ontbreekt.push('ACM-kenmerk staat niet in de titel; haal het uit de besluittekst');
  }
  if (!record?.titel) ontbreekt.push('titel ontbreekt in het record');
  if (!record?.link) ontbreekt.push('preferredUrl ontbreekt in het record');
  ontbreekt.push('voor_wie: lees de doelgroep uit het besluit zelf');
  ontbreekt.push('handeling: lees het besluit en haal de voorgeschreven handeling letterlijk aan, of zet GEEN_ACTIE');

  return {
    klaar: false,
    ontbreekt,
    tekst_url: record?.link_html || record?.link_xml || null,
    concept: {
      besluit: record?.titel || null,
      voor_wie: null,
      handeling: null,
      bron: {
        kenmerk,
        datum: record?.datum || record?.beschikbaar || record?.gewijzigd || null,
        link: record?.link || null,
      },
    },
  };
}
