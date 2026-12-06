/* ============================================================================
   REPORT ENGINE — DE SCHEIDING ALS DATASTRUCTUUR (FIN-02)
   ----------------------------------------------------------------------------
   DE DIRECTIEBRIEF VRAAGT OM EEN SCHEIDING DIE "AFGEDWONGEN WORDT DOOR DE
   DATASTRUCTUUR ZELF EN NIET DOOR DISCIPLINE". Dit bestand is dat stuk.

   WAT ER AL IS, EN WAAROM HET NIET GENOEG IS.
   `financieel.mjs` beschermt de uitgang met een ZWARTE LIJST:
   `VERDACHTE_VELDNAMEN` is een patroon van veldnamen die niet naar buiten
   mogen, en `controleerLek()` veegt het resultaatobject daarlangs. Die aanpak
   is goed en de koptekst van dat bestand noemt zelf de grens ervan: een getal
   zonder naam komt erlangs, en elke nieuwe interne veldnaam moet aan het
   patroon worden toegevoegd. Een zwarte lijst is per definitie onvolledig —
   zij kent alleen wat iemand heeft bedacht.

   Dit bestand legt de SLUITENDE helft ernaast: een WITTE LIJST. Een klantregel
   mag uitsluitend de velden dragen die `financieel.mjs` werkelijk uitzendt.
   Een veld dat niemand heeft bedacht, komt er dus niet in — niet omdat het
   verdacht is, maar omdat het niet op de lijst staat. De twee halen elkaars
   gat dicht:

     zwarte lijst  weigert wat verboden is  → mist wat nieuw is
     witte lijst   laat toe wat bekend is   → mist niets, maar moet groeien
                                              wanneer de uitkomst groeit

   DRIE SLOTEN, EN ELK SLUIT EEN ANDERE DEUR

     1. `maakKlantregel()` weigert bij het BOUWEN. Een onbekend veld is een
        TypeError voordat het object bestaat;
     2. het resultaat is diep bevroren. Een `kostprijs` er later aan hangen
        werkt niet — in een module (altijd strict mode) is dat een TypeError
        en niet een stille mislukking;
     3. `maakInterneOpbouw()` maakt het tegenovergestelde object SERIALISATIE-
        VIJANDIG: zijn `toJSON()` GOOIT. Een document waarin per ongeluk een
        interne opbouw hangt, is daardoor niet op te schrijven. Dat is het
        verschil met een markering die meereist: een markering moet iemand
        opmerken, een `toJSON` die gooit stopt de schrijfactie zelf.

   WAAROM SLOT 3 ERBIJ MOET. `berekenIntern()` zet `vertrouwelijk: true` en een
   markering op zijn resultaat, met `enumerable: true`. Daardoor is dat object
   gewoon te serialiseren: `JSON.stringify()` levert de inkoopkant op, inclusief
   de markering. Dat is precies de bedoeling van die markering — zodat
   `controleerLek()` hem terugvindt — maar het betekent ook dat de enige
   bescherming is DAT IEMAND DIE CONTROLE DRAAIT. Gemeten in deze sessie:
   buiten `financieel.mjs` en zijn eigen toets roept niets in de repository
   `controleerLek()` aan. Een object dat niet te serialiseren is, heeft die
   aanroep niet nodig.

   DE GRENS VAN SLOT 3, en die staat hier omdat zij echt is: `{ ...intern }`
   maakt een gewone kopie en verliest de `toJSON`. Daar is `lekpoort.mjs` voor
   — die kijkt naar het document dat eruit komt. De twee lagen bestaan naast
   elkaar omdat geen van beide alleen genoeg is.

   GEEN ENKEL BEDRAG IN DIT BESTAND. Zoals in `financieel.mjs`: elk getal komt
   uit het register of van de aanroeper.
   ========================================================================== */
import { PRIJSSTATUS, HERKOMSTKLASSE } from '../contracten.mjs';
import {
  controleerLek, laadPrijzen, MARKERING_VERTROUWELIJK,
} from '../financieel.mjs';

/**
 * DE WITTE LIJST. Exact de velden die `financieel.mjs` op een uitkomst zet,
 * plus `goedkeuring` uit `goedkeuring.mjs`.
 *
 * WIE HIER EEN VELD BIJZET, NEEMT EEN BESLUIT. Een veld toevoegen opent een
 * deur naar het klantdocument. Dat hoort een bewuste handeling te zijn met een
 * toets erbij, en niet iets wat gebeurt omdat een renderer struikelde.
 */
export const KLANTVELDEN = Object.freeze([
  'toonbaar',            // false ⇒ er staat geen bedrag in
  'status',              // uit PRIJSSTATUS
  'prijsversie',         // altijd, ook bij een weigering
  'goedkeuring',         // wie heeft de versie vastgesteld, en wanneer
  'herkomst',            // uit HERKOMSTKLASSE
  'eenheid',
  'bedrag',              // óf dit, óf onder+boven
  'onder',
  'boven',
  'stappen',             // de navolgbare opbouw van een PUBLIEKE uitkomst
  'posten',              // de gebruikte prijspostsleutels (publieke posten)
  /* ==========================================================================
     `per_onderwerp` — ERBIJ GEZET OP 6 DECEMBER 2026, EN DAT IS EEN BESLUIT
     --------------------------------------------------------------------------
     Deze lijst is pas iets waard als zij groeit wanneer de uitkomst groeit, en
     dat is nu voor het eerst gebeurd met een PRODUCTIEaanroeper erbij:
     `render.mjs · klantregelHtml()` rendert een klantregel, en de eerste
     businesscase die daardoor langs deze deur kwam, werd GEWEIGERD op het veld
     `per_onderwerp`. Dat is precies waarvoor de witte lijst bestaat — en het
     antwoord is hier het veld TOELATEN en niet de controle omzeilen.

     WAT ER IN STAAT, GEMETEN en niet aangenomen: `uitkomst()` in
     financieel.mjs zet het veld op dezelfde plek als `stappen` en `posten`, en
     het draagt het bedrag per ONDERWERP van §8 — gemeten op een opstelling van
     900 kWp zon, 500 kWh batterij en een EMS:

       {"PV-dimensionering": 900000, "Batterijdimensionering": 200000,
        "EMS-functionaliteit": 12000}

     Drie publieke bedragen onder drie onderwerpsnamen, en samen het bedrag dat
     in `bedrag` staat. Dat is de uitsplitsing die een klant vraagt bij een
     investering van bijna een miljoen, en zij is navolgbaar: de som is het
     totaal.

     WAT DE DEUR DICHTHOUDT: de SLEUTELS van dit object zijn geen veldnamen van
     de witte lijst, dus zij worden hier niet getoetst — maar `controleerLek()`
     onderaan deze functie loopt diep en vindt een interne postnaam waar hij ook
     staat. Een onderwerp dat 'brutomarge' zou heten, komt dus alsnog niet door.
     ====================================================================== */
  'per_onderwerp',
  'voorbehoud',
  'grondslag',
  'markering',
  'waarom',              // verplicht bij een weigering
  'ontbrekende_posten',
  'nodig',
]);

/** De velden van één rekenstap, zoals `stap()` in `financieel.mjs` hem maakt. */
export const STAPVELDEN = Object.freeze(['wat', 'waarde', 'eenheid', 'getal', 'bron', 'nadruk']);

/** De velden van een goedkeuring, zoals `beoordeelPrijsversie()` hem teruggeeft. */
export const GOEDKEURINGSVELDEN_KLANT = Object.freeze([
  'versie', 'staat', 'bruikbaar', 'waarom', 'goedgekeurd_door', 'vastgesteld_op', 'geldig_tot',
]);

const BEDRAGVELDEN = ['bedrag', 'onder', 'boven'];

/**
 * Noemt een veldnaam interne prijslogica?
 *
 * Hergebruikt `controleerLek()` in plaats van een tweede patroonlijst aan te
 * leggen. Een tweede lijst raakt uit de pas met de eerste, en dan weigert de
 * ene laag wat de andere doorlaat.
 */
function isInterneVeldnaam(naam, register) {
  return !controleerLek({ [naam]: true }, { register }).ok;
}

/**
 * Een foutmelding over een veldnaam die ZELF een lek is, mag die naam niet
 * herhalen. Deze repository is publiek en bouwlogboeken zijn dat ook; een
 * melding die de interne veldnaam voluit noemt, publiceert hem.
 */
function naamInMelding(naam, register) {
  return isInterneVeldnaam(naam, register)
    ? 'een veldnaam die interne prijslogica aanduidt (geredigeerd)'
    : `'${naam}'`;
}

function eisWitteLijst(velden, toegestaan, waar, register) {
  for (const naam of Object.keys(velden)) {
    if (!toegestaan.includes(naam)) {
      throw new TypeError(
        `${waar}: ${naamInMelding(naam, register)} staat niet op de witte lijst. `
        + `Een klantdocument draagt uitsluitend ${toegestaan.join(', ')}. `
        + 'Wie hier een veld bij nodig heeft, zet het op de lijst met een toets erbij — niet door de controle heen.'
      );
    }
  }
}

/** Bevriest een object en alles wat eronder hangt. */
function bevriesDiep(o, diepte = 0) {
  if (!o || typeof o !== 'object' || diepte > 24) return o;
  for (const w of Object.values(o)) bevriesDiep(w, diepte + 1);
  return Object.freeze(o);
}

/**
 * Bouwt één klantregel, of gooit.
 *
 * @param {object} velden
 * @param {object} [opties]
 * @param {object} [opties.register]     een al geladen prijsregister
 * @param {boolean} [opties.testcontext] alleen een toets zet dit; laat status
 *                                       SYNTHETISCH toe
 * @returns {object} diep bevroren
 */
export function maakKlantregel(velden = {}, { register = null, testcontext = false } = {}) {
  if (!velden || typeof velden !== 'object' || Array.isArray(velden)) {
    throw new TypeError('maakKlantregel(): de velden zijn geen object');
  }
  const reg = register || laadPrijzen();
  eisWitteLijst(velden, KLANTVELDEN, 'maakKlantregel()', reg);

  if (typeof velden.prijsversie !== 'string' || !velden.prijsversie.trim()) {
    /* De harde eis uit de directiebrief: een bedrag draagt altijd zijn
       prijsversie. Ook een WEIGERING draagt hem — anders is niet te zien
       welke lijst er niet toereikend was. */
    throw new TypeError('maakKlantregel(): \'prijsversie\' ontbreekt. Elke klantregel draagt de prijsversie waarmee hij is berekend, ook een weigering.');
  }
  if (typeof velden.toonbaar !== 'boolean') {
    throw new TypeError('maakKlantregel(): \'toonbaar\' moet true of false zijn. Een uitkomst die niet zegt of zij toonbaar is, wordt een keer verkeerd gelezen.');
  }

  const heeftBedrag = 'bedrag' in velden;
  const heeftBand = 'onder' in velden && 'boven' in velden;

  if (!velden.toonbaar) {
    for (const veld of BEDRAGVELDEN) {
      if (veld in velden) {
        throw new TypeError(`maakKlantregel(): toonbaar is false maar er is een '${veld}' meegegeven. Een niet-toonbare uitkomst draagt geen bedrag — ook niet nul, ook niet null.`);
      }
    }
    if (typeof velden.waarom !== 'string' || !velden.waarom.trim()) {
      throw new TypeError('maakKlantregel(): toonbaar is false zonder \'waarom\'. Een lege staat zonder reden is een gat, geen uitkomst.');
    }
  } else {
    /* DE HALVE BANDBREEDTE EERST. Stond deze controle onder de volgende, dan
       was zij onbereikbaar — `heeftBand` eist beide grenzen, dus een regel met
       alleen `onder` viel in "geen bedrag en geen bandbreedte". Dat is
       formeel waar en praktisch misleidend: de aanroeper gaf wél een grens
       mee, en moet horen dat de tweede ontbreekt. Gemeten met de toets
       'een band met maar één grens'. */
    if (!heeftBedrag && ('onder' in velden) !== ('boven' in velden)) {
      throw new TypeError('maakKlantregel(): een bandbreedte met maar één grens is geen bandbreedte.');
    }
    if (!heeftBedrag && !heeftBand) {
      throw new TypeError('maakKlantregel(): toonbaar is true maar er is geen bedrag en geen bandbreedte.');
    }
    if (heeftBedrag && ('onder' in velden || 'boven' in velden)) {
      throw new TypeError('maakKlantregel(): er staat zowel een bedrag als een bandbreedte in; dan is niet te zeggen wat gerenderd moet worden.');
    }
    for (const veld of BEDRAGVELDEN) {
      if (veld in velden && (typeof velden[veld] !== 'number' || !Number.isFinite(velden[veld]))) {
        throw new TypeError(`maakKlantregel(): '${veld}' is geen bruikbaar getal.`);
      }
    }
    if (heeftBand && velden.boven < velden.onder) {
      throw new TypeError('maakKlantregel(): de bovengrens ligt onder de ondergrens.');
    }

    /* ALLEEN GOEDGEKEURD MAG EEN BEDRAG NAAR EEN KLANTDOCUMENT LATEN.
       CONCEPT, VERLOPEN en ONTBREEKT zijn weigeringen en horen dus nooit
       `toonbaar: true` te zijn; SYNTHETISCH uitsluitend in een toets die daar
       expliciet om vraagt. */
    const mag = testcontext
      ? [PRIJSSTATUS.GOEDGEKEURD, PRIJSSTATUS.SYNTHETISCH]
      : [PRIJSSTATUS.GOEDGEKEURD];
    if (!mag.includes(velden.status)) {
      throw new TypeError(
        `maakKlantregel(): status '${velden.status}' mag geen bedrag naar een klantdocument laten. Toegestaan: ${mag.join(', ')}.`
        + (velden.status === PRIJSSTATUS.SYNTHETISCH ? ' Een synthetische prijs werkt uitsluitend met testcontext: true.' : '')
      );
    }

    const g = velden.goedkeuring;
    if (!g || typeof g !== 'object') {
      throw new TypeError('maakKlantregel(): een toonbaar bedrag draagt een \'goedkeuring\' met wie de prijsversie heeft vastgesteld en wanneer.');
    }
    eisWitteLijst(g, GOEDKEURINGSVELDEN_KLANT, 'maakKlantregel().goedkeuring', reg);
    if (typeof g.goedgekeurd_door !== 'string' || !g.goedgekeurd_door.trim()) {
      throw new TypeError('maakKlantregel(): de goedkeuring noemt geen goedkeurder. Een goedkeuring zonder naam is geen goedkeuring.');
    }
    if (typeof g.vastgesteld_op !== 'string' || !g.vastgesteld_op.trim()) {
      throw new TypeError('maakKlantregel(): de goedkeuring noemt niet wanneer de prijsversie is vastgesteld.');
    }
  }

  if ('herkomst' in velden && !Object.values(HERKOMSTKLASSE).includes(velden.herkomst)) {
    throw new TypeError(`maakKlantregel(): herkomst '${velden.herkomst}' staat niet in HERKOMSTKLASSE.`);
  }

  /* De stappen zijn de navolgbare opbouw die de klant WEL mag zien. Precies
     daarom is dit de plek waar een interne stap meelift: een rekenstap heet
     "marge" en niemand kijkt. Dus ook hier de witte lijst. */
  if ('stappen' in velden) {
    if (!Array.isArray(velden.stappen)) throw new TypeError('maakKlantregel(): \'stappen\' is geen lijst.');
    for (const [i, s] of velden.stappen.entries()) {
      if (!s || typeof s !== 'object' || Array.isArray(s)) {
        throw new TypeError(`maakKlantregel(): stap ${i} is geen object.`);
      }
      eisWitteLijst(s, STAPVELDEN, `maakKlantregel().stappen[${i}]`, reg);
    }
  }
  if ('posten' in velden && !Array.isArray(velden.posten)) {
    throw new TypeError('maakKlantregel(): \'posten\' is geen lijst.');
  }

  const regel = { ...velden };

  /* DE BESTAANDE LEKCONTROLE ALS LAATSTE STAP, en niet als eerste. De witte
     lijst houdt onbekende VELDNAMEN tegen; `controleerLek()` vindt een interne
     postnaam die in een TOEGESTAAN veld staat — bijvoorbeeld als bronregel
     onder een stap. Dat zijn twee verschillende fouten. */
  const lek = controleerLek(regel, { register: reg });
  const bevindingen = testcontext ? lek.bevindingen.filter((b) => b.code !== 'SYNTHETISCH') : lek.bevindingen;
  if (bevindingen.length) {
    throw new TypeError(
      `maakKlantregel(): de regel draagt interne of synthetische gegevens — ${
        bevindingen.map((b) => `${b.code} op ${b.waar}`).join(', ')
      }. De tekst van de treffer staat hier met opzet niet in; draai controleerLek() lokaal.`
    );
  }

  return bevriesDiep(regel);
}

/* ------------------------------------------------------- de interne opbouw */

const GEREDIGEERD = '[INTERNE OPBOUW — GEREDIGEERD]';

/**
 * De interne tegenhanger: de opbouw die binnen blijft.
 *
 * Drie dingen zijn met opzet anders dan bij een gewoon object:
 *   - `toJSON()` GOOIT. Een document met dit object erin is niet op te
 *     schrijven;
 *   - `toString()` geeft een geredigeerde regel, zodat `${opbouw}` in een
 *     logregel geen bedragen oplevert;
 *   - de inspectie van Node (`console.log`) is overschreven, om dezelfde
 *     reden. De directiebrief noemt de logregel expliciet.
 *
 * De markering staat met `defineProperty` vast, net als in `financieel.mjs`:
 * hem verwijderen of overschrijven is een TypeError.
 */
export function maakInterneOpbouw(velden = {}) {
  if (!velden || typeof velden !== 'object' || Array.isArray(velden)) {
    throw new TypeError('maakInterneOpbouw(): de velden zijn geen object');
  }
  const o = { ...velden };

  for (const [veld, waarde] of [['vertrouwelijk', true], ['markering', MARKERING_VERTROUWELIJK]]) {
    Object.defineProperty(o, veld, { value: waarde, enumerable: true, writable: false, configurable: false });
  }

  Object.defineProperty(o, 'toJSON', {
    value() {
      throw new TypeError(
        'een interne opbouw is niet te serialiseren. Dit object bevat inkoop- of margegegevens '
        + 'en hoort daarom niet in een bestand, een API-respons of een logregel te belanden. '
        + 'Gebruik interneSamenvatting() wanneer je wilt zien WAT erin zit zonder de bedragen.'
      );
    },
    enumerable: false, writable: false, configurable: false,
  });
  Object.defineProperty(o, 'toString', {
    value() { return GEREDIGEERD; },
    enumerable: false, writable: false, configurable: false,
  });
  Object.defineProperty(o, Symbol.for('nodejs.util.inspect.custom'), {
    value() { return GEREDIGEERD; },
    enumerable: false, writable: false, configurable: false,
  });

  return o;
}

/**
 * Wat er in een interne opbouw zit, zonder de bedragen. Voor een mens die moet
 * zien dat de berekening is gedraaid, zonder dat de uitkomst in beeld komt.
 */
export function interneSamenvatting(o) {
  if (!o || typeof o !== 'object') return { vertrouwelijk: true, velden: [], bedragen: 'GEREDIGEERD' };
  return {
    vertrouwelijk: true,
    velden: Object.keys(o).filter((k) => k !== 'vertrouwelijk' && k !== 'markering').sort(),
    bedragen: 'GEREDIGEERD',
  };
}

/** Is dit object een interne opbouw? Zonder het te serialiseren. */
export function isInterneOpbouw(o) {
  return Boolean(o) && typeof o === 'object' && o.vertrouwelijk === true
    && typeof o.toJSON === 'function'
    && (() => { try { o.toJSON(); return false; } catch { return true; } })();
}
