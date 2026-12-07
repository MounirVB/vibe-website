/* ============================================================================
   GRENZEN UIT DE OMGEVING — één lezer, met een boven- en een ondergrens
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT, EN WAAROM HET NIET EERDER BESTOND.

   `api/rapport/aanvraag.js` droeg al de juiste lezer, met de juiste
   toelichting erbij: *"Een onleesbare waarde valt terug op de standaard en zet
   de grens NIET uit. `MAX_PER_IP=veel` mag nooit 'geen grens' betekenen."*

   Twee andere plekken bouwden hun eigen, en die deden het fout:

       api/rapport/wachtrij.js   Number(process.env.RAPPORT_GELIJKTIJDIG || 2)
       api/rapport/opslag.js     Number(process.env.RAPPORT_BEWAARTERMIJN_MS || …)

   `||` vangt alleen een lege of ontbrekende waarde. Een onleesbare waarde is
   WAARHEIDSWAAR, dus `'abc' || 2` is `'abc'`, en `Number('abc')` is `NaN`.
   Gemeten door de onafhankelijke schaalbaarheidsreview op 3 december 2026,
   vier keer stil en zonder alarm:

     RAPPORT_RIJLENGTE=abc        → 300 aangenomen, dashboard `rijlengte: null`
     RAPPORT_GELIJKTIJDIG=abc     → actief 0, 250× HTTP 503, `Retry-After: NaN`
     RAPPORT_TIJDSLIMIET_MS=abc   → timeout 1 ms, ELKE taak MISLUKT
     RAPPORT_BEWAARTERMIJN_MS=abc → RangeError, elke POST 500

   De derde is de ergste: een typefout in een omgevingsvariabele laat niet één
   rapportage mislukken maar alle, en de keten meldt gewoon MISLUKT per stuk.

   DE LES IS DE VORM, NIET DE VIER GEVALLEN. De juiste lezer stond één bestand
   verderop, mét de uitleg waarom hij zo moet. Dat is in deze ronde drie keer
   gebeurd — een tweede sleutelgrendel naast `sleutelgrendel()`, een tweede
   statustabel, en nu een derde omgevingslezer — en elke keer werd de nieuwe de
   zwakste, omdat hij geen verbetering erft.

   TWEE GRENZEN, en de bovengrens is nieuw:

     ONDERGRENS  een waarde die niet eindig en groter dan nul is, valt terug op
                 de standaard. Een grens van 0 of NaN is geen grens.
     BOVENGRENS  `RAPPORT_MAX_PER_IP=1e99` is eindig en groter dan nul, en zette
                 de begrenzer dus effectief UIT. Dat was ook gemeten. Elke
                 grens draagt daarom een plafond, en een waarde erboven valt
                 terug op dat plafond in plaats van op de standaard — wie een
                 hoge grens wil, krijgt de hoogste die verantwoord is.

   EN HET VALT OP. Elke afwijzing gaat één keer naar `console.warn`. Een stille
   terugval op de standaard is hoe deze vier fouten maanden konden bestaan:
   niets was zichtbaar, en het gedrag leek te werken.
   ========================================================================== */

/* Welke namen al zijn gemeld, zodat een lus geen logboek volschrijft. */
const gemeld = new Set();

function waarschuw(naam, ruw, waarom, gekozen) {
  if (gemeld.has(naam)) return;
  gemeld.add(naam);
  /* GEEN `console.error`: dit is geen fout van een verzoek maar van de
     inrichting, en het proces draait met een verantwoorde waarde door. Wel
     luid genoeg om in een opstartlogboek te zien. */
  console.warn(
    `[omgeving] ${naam}=${JSON.stringify(ruw)} is ${waarom}; `
    + `er wordt ${gekozen} gebruikt. Zet een geldige waarde of haal de variabele weg.`,
  );
}

/**
 * Een getalsgrens uit de omgeving, met een onder- en een bovengrens.
 *
 * @param {string} naam        de naam van de omgevingsvariabele
 * @param {number} standaard   de waarde bij afwezigheid of onleesbaarheid
 * @param {{max?: number, geheel?: boolean, omgeving?: object}} [opties]
 *   `max`    het plafond; een hogere waarde wordt afgetopt in plaats van
 *            afgewezen. Verplicht in de praktijk: zonder plafond kan een
 *            grens worden uitgezet met een heel groot getal.
 *   `geheel` of de uitkomst naar beneden op een heel getal wordt afgerond.
 *            Standaard `true`; `0,5` werd anders een grens van 0.
 *   `omgeving` de bron van de waarde. Standaard `process.env`, en dat blijft
 *            het gedrag van elke bestaande aanroeper.
 *
 *            DEZE PARAMETER IS ER OMDAT EEN TOETS DE KOPPELING MOET KUNNEN
 *            METEN ZONDER HAAR EIGEN PROCES VAST TE PINNEN. Dat is in deze
 *            boom de huisregel — `standVan()` in scripts/vlaggen.mjs,
 *            `toetsTermijnen()` in scripts/qa/privacy/bewaarbeleid.mjs en
 *            `sleutel()` in scripts/rapport/uitgifte.mjs nemen alle drie
 *            dezelfde parameter — en deze functie was de uitzondering. Gevolg,
 *            gemeten op 5 december 2026: een laag die `{ omgeving }` doorgaf
 *            kreeg via deze functie toch de waarde uit het PROCES, en een
 *            toets die een grens in zijn eigen `omgeving` zette, meette de
 *            standaard. Een tweede lezer ernaast bouwen zou de zwakste van de
 *            twee worden; daarom één lezer met een bron die te kiezen is.
 * @returns {number}
 */
export function grensUitOmgeving(
  naam,
  standaard,
  { max = Number.MAX_SAFE_INTEGER, geheel = true, omgeving = process.env } = {},
) {
  const ruw = omgeving?.[naam];
  if (ruw === undefined || ruw === '') return standaard;

  const n = Number(ruw);
  if (!Number.isFinite(n) || n <= 0) {
    waarschuw(naam, ruw, 'geen leesbaar getal groter dan nul', `de standaard ${standaard}`);
    return standaard;
  }
  if (n > max) {
    /* AFTOPPEN EN NIET AFWIJZEN. Wie een hoge grens wil, heeft dat bedoeld;
       terugvallen op de standaard zou die bedoeling omdraaien. Maar een grens
       die effectief geen grens is, is geen grens. */
    waarschuw(naam, ruw, `hoger dan het plafond ${max}`, `het plafond ${max}`);
    return geheel ? Math.floor(max) : max;
  }
  const uit = geheel ? Math.floor(n) : n;
  if (uit <= 0) {
    /* `0,5` met `geheel` wordt 0, en dat is geen grens maar een blokkade: de
       review mat dat `RAPPORT_MAX_PER_IP=0.5` élk verzoek 429 gaf. */
    waarschuw(naam, ruw, 'na afronding naar beneden nul', `de standaard ${standaard}`);
    return standaard;
  }
  return uit;
}

/* ============================================================================
   DE OMGEVINGSNAAM — WAARIN DEZE CODE WEET DAT ZIJ IN PRODUCTIE DRAAIT
   ----------------------------------------------------------------------------
   §23 verbiedt stille fallbacks naar testconfiguraties. Dat verbod is niet
   handhaafbaar zolang de code niet WEET of zij in productie draait: zonder dat
   besef is een ontbrekende `CRM_MODUS` niet van een ontwikkeldraai te
   onderscheiden, en dan is 'val terug op test' zelfs de juiste keuze.

   DEZE LES IS AL EEN KEER BETAALD, één subsysteem verderop.
   `intelligence/src/kern/config.ts` leest `INTEL_OMGEVING` met 'ontwikkel' als
   standaard, en `intelligence/src/dashboard/server.ts` (startWeigering) schreef
   op wat dat kostte: ontbrak de variabele in een productie-uitrol, dan verloor
   het sessiekoekje `; Secure`, bleef HSTS weg én vuurde de TLS-weigering niet
   meer — want die eist `omgeving === "productie"`. Drie beschermingen vielen
   stil terug op de onveilige kant, en geen van de drie meldde dat.

   DRIETALLIG, EN DE DERDE STAND IS HET HELE PUNT.
     'ontwikkel' | 'test' | 'productie'   een gelezen, erkende naam
     null met bron 'standaard'            er stond NIETS — niet gemeten
     null met bron 'onleesbaar'           er stond iets dat geen naam is

   ER IS MET OPZET GEEN STANDAARD 'ontwikkel'. Die standaard is precies de
   stille terugval die §23 verbiedt: wie hem invult, verklaart een
   productie-uitrol zonder variabele tot ontwikkeldraai en zet daarmee elke
   productiegrendel uit. De grendel in `productiegrendel.js` behandelt
   'niet gemeten' daarom als 'mogelijk productie' — niet als ontwikkel.

   EN EEN ONLEESBARE WAARDE IS GEEN 'ontwikkel'. `VIBE_OMGEVING=prod` is een
   typefout, niet een ontwikkelomgeving. Dezelfde regel als `standVan()` in
   scripts/vlaggen.mjs: alleen de erkende woorden worden gelezen, al het andere
   valt op met één waarschuwing.
   ========================================================================== */

/** De drie erkende omgevingsnamen. Niets anders. */
export const OMGEVINGEN = Object.freeze(['ontwikkel', 'test', 'productie']);

/** De variabele die de omgeving benoemt. Eén naam, op één plek. */
export const OMGEVINGSVARIABELE = 'VIBE_OMGEVING';

/**
 * Welke omgeving dit is, met de herkomst van die uitspraak erbij.
 *
 * @param {{omgeving?: object}} [opties] `omgeving` vervangt `process.env`, zodat
 *   een toets de koppeling kan meten zonder zijn eigen proces vast te pinnen —
 *   dezelfde parameter als `grensUitOmgeving()` hierboven en `standVan()` in
 *   scripts/vlaggen.mjs.
 * @returns {{naam: string|null, bron: 'omgeving'|'standaard'|'onleesbaar',
 *   ruw: string|null, productie: boolean, zeker: boolean}}
 *   `productie` is ALLEEN waar bij een gelezen 'productie'. `zeker` zegt of er
 *   een erkende naam is gelezen; is die onwaar, dan is de omgeving NIET GEMETEN
 *   en mag geen enkele grendel aannemen dat dit geen productie is.
 */
export function omgevingsnaam({ omgeving = process.env } = {}) {
  const ruw = omgeving?.[OMGEVINGSVARIABELE];
  if (ruw === undefined || ruw === null || String(ruw).trim() === '') {
    return { naam: null, bron: 'standaard', ruw: null, productie: false, zeker: false };
  }
  const genormaliseerd = String(ruw).trim().toLowerCase();
  if (OMGEVINGEN.includes(genormaliseerd)) {
    return {
      naam: genormaliseerd,
      bron: 'omgeving',
      ruw: String(ruw),
      productie: genormaliseerd === 'productie',
      zeker: true,
    };
  }
  waarschuw(
    OMGEVINGSVARIABELE, ruw, `geen van de erkende namen ${OMGEVINGEN.join(', ')}`,
    'de stand NIET GEMETEN, waarmee de productiegrendel dicht blijft',
  );
  return { naam: null, bron: 'onleesbaar', ruw: String(ruw), productie: false, zeker: false };
}

/** Alleen voor toetsen: de meldstand leegmaken. */
export function _vergeetMeldingen() {
  gemeld.clear();
}
