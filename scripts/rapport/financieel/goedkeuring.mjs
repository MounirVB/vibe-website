/* ============================================================================
   REPORT ENGINE — GOEDKEURING VAN DE PRIJSVERSIE (FIN-01)
   ----------------------------------------------------------------------------
   WAT HIER AL STOND, EN WAT ER ONTBRAK.

   `financieel.mjs` keurt per POST. Elke post draagt `status`, `versie`,
   `geldig_van`, `geldig_tot` en `goedgekeurd_door`, en `prijsVoor()` weigert
   een post die CONCEPT is, die VERLOPEN is, die buiten zijn venster wordt
   opgevraagd of die GOEDGEKEURD heet zonder goedkeurder te noemen. Dat is
   grondig en het wordt hier niet overgedaan.

   Wat er niet was, is goedkeuring van de VERSIE. Gemeten in deze sessie op
   `data/prijzen/prijsstaffels.json`:

     wortelvelden   versie, opgesteld, toelichting, groepen, posten
     versie         prijsregister-0.1.0
     opgesteld      2026-11-30
     goedkeurder    GEEN VELD
     vastgesteld    GEEN VELD

   Er is dus nergens vastgelegd of deze prijslijst als geheel is vastgesteld en
   door wie. Dat is precies de vraag die de directiebrief stelt: een berekening
   moet dragen "welke prijsversie hij gebruikte, wanneer die is vastgesteld en
   door wie hij is goedgekeurd". Een register kan vandaag zestien posten op
   GOEDGEKEURD hebben zonder dat iemand de lijst ooit heeft ondertekend — en
   `prijsVoor()` ziet dat niet, want hij kijkt per post.

   DE DRIE TOESTANDEN, en waarom het er drie zijn en geen vijf.
   `PRIJSSTATUS` in `contracten.mjs` kent vijf waarden. Een VERSIE kan er maar
   drie van zijn: zij is een concept, zij is goedgekeurd, of zij is verlopen.
   ONTBREEKT en SYNTHETISCH horen bij een post en niet bij een lijst. De namen
   komen daarom UIT `PRIJSSTATUS` en worden hier niet opnieuw bedacht; één
   woordenschat, drie bruikbare waarden.

   DE NORMALE UITKOMST IS EEN WEIGERING, EN DAT HOORT ZO.
   Met het register zoals het nu op schijf staat, geeft `beoordeelPrijsversie()`
   CONCEPT en `rekenMetGoedkeuring()` zes weigeringen zonder één bedrag. Dat is
   geen storing en geen onvolledigheid: er is in deze sessie geen prijslijst
   vastgesteld, dus er IS geen bedrag. Zodra de directie de lijst vaststelt, is
   het aangaan CONFIGURATIE — drie velden onder `goedkeuring` — en geen
   codewijziging. Dezelfde leer als het register zelf.

   TWEE ROUTES, MET OPZET NAAST ELKAAR
     `bereken()` uit `financieel.mjs`  — de route van de motor. Keurt per post.
     `rekenMetGoedkeuring()`           — de route naar een KLANTDOCUMENT. Keurt
                                         eerst de versie, dan per post.

   Dat is geen dubbeling maar een strengere buitendeur. Het gevolg is gemeten
   en wordt hier hardop genoemd in plaats van verstopt: de zestien SPRILA-posten
   zijn door RVO openbaar gepubliceerd en per post goedgekeurd, maar op deze
   route komt hun bedrag er NIET uit zolang de Vibe-prijsversie niet is
   vastgesteld. De directiebrief is daarin eenduidig — "een berekening met een
   niet-goedgekeurde prijsversie levert GEEN bedrag maar een weigering met
   reden" — en het is geen keuze die een subagent hoort te verzachten. Wil de
   directie het subsidiebedrag wél los vrijgeven, dan is dat een BESLUIT, en
   dan is `bereken()` de route die daar al voor bestaat.
   ========================================================================== */
import { PRIJSSTATUS, HERKOMSTKLASSE } from '../contracten.mjs';
import {
  laadPrijzen, bereken, bewaakPubliekeUitkomst, vandaag, UITKOMSTSLEUTELS,
} from '../financieel.mjs';

/**
 * De drie toestanden die een prijsVERSIE kan hebben.
 * Afgeleid van `PRIJSSTATUS` zodat er één woordenschat is; ONTBREEKT en
 * SYNTHETISCH horen bij een post en niet bij een lijst.
 */
export const GOEDKEURINGSSTAAT = {
  CONCEPT: PRIJSSTATUS.CONCEPT,
  GOEDGEKEURD: PRIJSSTATUS.GOEDGEKEURD,
  VERLOPEN: PRIJSSTATUS.VERLOPEN,
};

/**
 * De drie velden die een register onder `goedkeuring` moet dragen voordat er
 * een bedrag naar een klantdocument mag. Geen van de drie is te raden en geen
 * van de drie heeft een redelijke standaardwaarde.
 */
export const GOEDKEURINGSVELDEN = ['goedgekeurd_door', 'vastgesteld_op', 'geldig_tot'];

/* ISO-datums vergelijken wij als TEKST, en dat werkt alleen op `JJJJ-MM-DD`.
   Dezelfde controle staat in `financieel.mjs`, maar `eisDatum()` is daar niet
   geexporteerd; hem hier opnieuw schrijven is vier regels, hem daar exporteren
   raakt een gedeeld bestand. De naad staat in de oplevering.

   De val waar het om gaat: '29-11-2026' is lexicografisch groter dan
   '2026-12-18', dus zo'n datum laat elke versie als VERLOPEN lezen — een
   storing die als beleid aankomt. */
const DATUMVORM = /^\d{4}-\d{2}-\d{2}$/;

function geldigeDatum(d) {
  if (typeof d !== 'string' || !DATUMVORM.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}

function staat(versie, soort, waarom, extra = {}) {
  return {
    versie: versie ?? null,
    staat: soort,
    bruikbaar: soort === GOEDKEURINGSSTAAT.GOEDGEKEURD,
    waarom,
    goedgekeurd_door: null,
    vastgesteld_op: null,
    geldig_tot: null,
    ...extra,
  };
}

/**
 * Beoordeelt of de prijsVERSIE als geheel is goedgekeurd op een peildatum.
 *
 * @param {object} [register]  een al geladen register; zonder opgaaf van schijf
 * @param {object} [opties]
 * @param {string} [opties.op] peildatum JJJJ-MM-DD; zonder opgaaf vandaag
 * @returns {{versie: string|null, staat: string, bruikbaar: boolean,
 *            waarom: string, goedgekeurd_door: string|null,
 *            vastgesteld_op: string|null, geldig_tot: string|null}}
 */
export function beoordeelPrijsversie(register = null, { op = vandaag() } = {}) {
  const reg = register || laadPrijzen();
  if (!geldigeDatum(op)) {
    throw new TypeError(`beoordeelPrijsversie(op): '${op}' is geen datum in de vorm JJJJ-MM-DD`);
  }
  const versie = typeof reg?.versie === 'string' ? reg.versie : null;
  const g = reg?.goedkeuring;

  if (!g || typeof g !== 'object' || Array.isArray(g)) {
    return staat(versie, GOEDKEURINGSSTAAT.CONCEPT,
      `prijsversie '${versie}' draagt geen goedkeuring. Zolang het register geen 'goedkeuring' met ${GOEDKEURINGSVELDEN.join(', ')} bevat, is de lijst een concept en levert zij geen bedrag voor een klantdocument.`);
  }
  if (typeof g.goedgekeurd_door !== 'string' || !g.goedgekeurd_door.trim()) {
    /* Dezelfde regel als per post, en om dezelfde reden: zonder deze controle
       gaat een hele prijslijst live door één veld te vullen, zonder dat iemand
       ervoor staat. */
    return staat(versie, GOEDKEURINGSSTAAT.CONCEPT,
      `prijsversie '${versie}' noemt geen goedkeurder. Een goedkeuring zonder naam is geen goedkeuring.`,
      { vastgesteld_op: geldigeDatum(g.vastgesteld_op) ? g.vastgesteld_op : null });
  }
  if (!geldigeDatum(g.vastgesteld_op)) {
    return staat(versie, GOEDKEURINGSSTAAT.CONCEPT,
      `prijsversie '${versie}' noemt niet wanneer zij is vastgesteld (verwacht 'vastgesteld_op' als JJJJ-MM-DD). Zonder die datum is een historisch rapport niet te verantwoorden.`,
      { goedgekeurd_door: g.goedgekeurd_door });
  }
  if (g.geldig_tot !== null && g.geldig_tot !== undefined && !geldigeDatum(g.geldig_tot)) {
    /* `null` is toegestaan en betekent "zonder einddatum". Een ONGELDIGE vorm
       is iets anders dan geen einddatum, en die mogen wij niet als "geldt
       eeuwig" lezen. */
    return staat(versie, GOEDKEURINGSSTAAT.CONCEPT,
      `prijsversie '${versie}' draagt een 'geldig_tot' die geen datum in de vorm JJJJ-MM-DD is. Een onleesbare einddatum lezen wij niet als 'geen einddatum'.`,
      { goedgekeurd_door: g.goedgekeurd_door, vastgesteld_op: g.vastgesteld_op });
  }

  const basis = {
    goedgekeurd_door: g.goedgekeurd_door,
    vastgesteld_op: g.vastgesteld_op,
    geldig_tot: g.geldig_tot ?? null,
  };

  if (op < g.vastgesteld_op) {
    return staat(versie, GOEDKEURINGSSTAAT.CONCEPT,
      `prijsversie '${versie}' is vastgesteld op ${g.vastgesteld_op}; op ${op} bestond zij nog niet.`, basis);
  }
  if (basis.geldig_tot && op > basis.geldig_tot) {
    return staat(versie, GOEDKEURINGSSTAAT.VERLOPEN,
      `prijsversie '${versie}' gold tot en met ${basis.geldig_tot} en is op ${op} verlopen. Een verlopen prijslijst levert geen bedrag; er moet een nieuwe worden vastgesteld.`, basis);
  }

  return staat(versie, GOEDKEURINGSSTAAT.GOEDGEKEURD,
    `prijsversie '${versie}' is op ${g.vastgesteld_op} vastgesteld door ${g.goedgekeurd_door}${basis.geldig_tot ? ` en geldt tot en met ${basis.geldig_tot}` : ' en heeft geen einddatum'}.`, basis);
}

/**
 * De financiele uitkomst voor een KLANTDOCUMENT: eerst de versie, dan de post.
 *
 * Bij een niet-goedgekeurde versie staan alle zes de uitkomsten op
 * `toonbaar: false` ZONDER bedrag, en draagt elke weigering de versie en de
 * reden. Dat object gaat daarna door `bewaakPubliekeUitkomst()` heen — de
 * uitgangscontrole van `financieel.mjs` — zodat de belofte "geen bedrag" niet
 * op deze code vertrouwt maar op de bestaande bewaker.
 *
 * @param {object} invoer   zoals `bereken()` hem verwacht
 * @param {object} [opties]
 * @param {string} [opties.op]
 * @param {object} [opties.register]
 * @param {boolean} [opties.testcontext] alleen een toets zet dit
 */
export function rekenMetGoedkeuring(invoer = {}, { op = vandaag(), register = null, testcontext = false } = {}) {
  const reg = register || laadPrijzen();
  const g = beoordeelPrijsversie(reg, { op });

  if (!g.bruikbaar) {
    const uit = {
      op,
      prijsversie: g.versie,
      goedkeuring: g,
      herkomst: HERKOMSTKLASSE.BEREKEND,
      toonbaar: false,
      status: g.staat,
      waarom:
        'Er staat geen bedrag in deze rapportage. '
        + `${g.waarom} `
        + 'Een bedrag onder een niet-vastgestelde prijslijst zou een bedrag zijn waarvoor niemand staat, en dat is het enige wat deze rapportage nergens doet.',
    };
    for (const sleutel of UITKOMSTSLEUTELS) {
      uit[sleutel] = {
        toonbaar: false,
        status: g.staat,
        prijsversie: g.versie,
        herkomst: HERKOMSTKLASSE.BEREKEND,
        waarom: g.waarom,
      };
    }
    /* De bestaande uitgangscontrole als bewijs, niet als versiering: hij gooit
       zodra een van deze zes toch een `bedrag`, `onder` of `boven` draagt. */
    bewaakPubliekeUitkomst(uit, { register: reg });
    return uit;
  }

  const r = bereken(invoer, { op, register: reg, testcontext });
  r.goedkeuring = g;

  /* ELK BEDRAG DRAAGT ZIJN PRIJSVERSIE. `bereken()` zet die al, maar een
     belofte die niemand nameet, is een aanname. Deze controle gooit, want een
     bedrag zonder herleidbare prijsversie hoort niet in een document te
     belanden maar in een foutmelding voordat het document bestaat. */
  for (const sleutel of UITKOMSTSLEUTELS) {
    const u = r[sleutel];
    if (!u?.toonbaar) continue;
    if (typeof u.prijsversie !== 'string' || !u.prijsversie.trim()) {
      throw new Error(`${sleutel}: er staat een bedrag in zonder prijsversie. Een bedrag zonder prijsversie is niet te verantwoorden.`);
    }
    if (u.prijsversie !== g.versie) {
      throw new Error(`${sleutel}: het bedrag draagt prijsversie '${u.prijsversie}' terwijl de goedgekeurde versie '${g.versie}' is.`);
    }
  }
  return r;
}
