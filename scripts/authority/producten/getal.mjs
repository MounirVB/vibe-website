/* ============================================================================
   AUTHORITY-PRODUCTEN — EEN GETAL MET ZIJN BRON, OF GEEN GETAL
   ----------------------------------------------------------------------------
   §26 vraagt informatieproducten op echte gegevens. De val daarbij is niet dat
   iemand een cijfer verzint; de val is dat een cijfer zijn herkomst onderweg
   verliest en drie pagina's later als algemene waarheid wordt gelezen.

   GEMETEN WAAROM DEZE LAAG BESTAAT. De drie registers die deze producten
   voeden, dragen hun herkomst allemaal anders:

     data/netbeheerders/transportvormen.json  bron per vorm, met url,
                                              opgehaald, http_status en bytes
     data/gebiedsprofielen/gemeente/*.json    bron per VELD, met noemer,
                                              dekking, route en peildatum
     data/wetgeving/verplichtingen.json       grondslag per verplichting, met
                                              bwb_id, artikel en toestandsdatum
     data/prijzen/prijsstaffels.json          bron per GROEP, met gemeten_op en
                                              geldig_van/geldig_tot per post

   Vier vormen voor hetzelfde ding. Een renderer die ze elk apart uitleest,
   vergeet een keer een datum — en dan staat er een getal zonder meetmoment in
   een product dat buiten de deur kan komen.

   Daarom gaat ELK getal in deze producten door `cijfer()`, en toetst `toetsCijfer()`
   wat er van die vorm verplicht is:

     G1  een getal met een waarde draagt een bron EN een meetdatum in de vorm
         JJJJ-MM-DD
     G2  een getal zonder waarde draagt een reden. Nooit een nul, nooit een
         streepje: beide lezen als een meting en zijn het niet
     G3  de herkomst is een van de klassen uit HERKOMST in bronnen.mjs — een
         afgeleide die zich als VASTGESTELD_FEIT voordoet, is de duurste fout
         die deze laag kan maken

   WAAROM GEEN KLASSE. De rest van deze repository geeft platte objecten door
   (`maakVeld()` in gebiedsprofielen/velden.mjs doet hetzelfde) en de toetsen
   vergelijken met `deepEqual`. Een klasse zou daar een instantie van maken die
   niet meer gelijk is aan de literal in de toets.
   ========================================================================== */
import { HERKOMST } from '../../rapport/bronnen.mjs';

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** De tekst die onder een ontbrekend getal hoort te staan in plaats van een nul. */
export const GEEN_WAARDE = 'niet gemeten';

/**
 * Eén getal met alles wat eraan vastzit.
 *
 * `waarde: null` is een geldige uitkomst en vraagt `waarom`. Dat is de hele
 * reden dat deze functie geen standaardwaarde 0 kent: een nul in een
 * informatieproduct is een bewering over de werkelijkheid.
 *
 * @param {object} p
 * @param {string} p.sleutel
 * @param {string} p.titel
 * @param {number|string|null} p.waarde
 * @param {string|null} [p.eenheid]
 * @param {string|null} [p.bron]        de bronnaam zoals de lezer hem ziet
 * @param {string|null} [p.bron_url]
 * @param {string|null} [p.gemeten]     de meetdatum, JJJJ-MM-DD
 * @param {string} [p.herkomst]         uit HERKOMST
 * @param {string|null} [p.dekking]     over hoeveel objecten dit gaat
 * @param {object|null} [p.noemer]      {geteld, van, soort}
 * @param {string|null} [p.let_op]      wat een lezer verkeerd zou kunnen lezen
 * @param {string|null} [p.credit]      de letterlijk voorgeschreven bronvermelding
 * @param {string|null} [p.waarom]      verplicht zodra waarde null is
 */
export function cijfer({
  sleutel, titel, waarde, eenheid = null, bron = null, bron_url = null, gemeten = null,
  herkomst = HERKOMST.VASTGESTELD_FEIT, dekking = null, noemer = null, let_op = null,
  credit = null, waarom = null,
}) {
  return {
    sleutel, titel, waarde, eenheid, bron, bron_url, gemeten, herkomst,
    dekking, noemer, let_op, credit, waarom,
  };
}

/**
 * Een getal dat er niet is, met de reden.
 *
 * Een eigen functie en geen `cijfer({waarde: null})`, omdat de aanroepkant dan
 * leest als wat het is. Hier stond in een eerste versie `waarde: 0` met een
 * voetnoot; dat overleefde precies één renderronde voordat de voetnoot wegviel.
 */
export function ontbreekt({ sleutel, titel, waarom, bron = null, bron_url = null, gemeten = null }) {
  if (!String(waarom || '').trim()) {
    throw new Error(`ontbreekt('${sleutel}') zonder reden: een leeg getal zonder uitleg mag niet bestaan`);
  }
  return cijfer({
    sleutel, titel, waarde: null, bron, bron_url, gemeten, herkomst: HERKOMST.AFGELEID, waarom,
  });
}

/** Draagt dit getal een waarde? `0` is een waarde, `null` is er geen. */
export function heeftWaarde(c) {
  return c && c.waarde !== null && c.waarde !== undefined && c.waarde !== '';
}

/**
 * G1, G2 en G3 over één getal.
 *
 * @returns {{code: string, sleutel: string, waarom: string}[]}
 */
export function toetsCijfer(c, waar = '') {
  const b = [];
  const plek = waar ? `${waar}.${c?.sleutel ?? '(zonder sleutel)'}` : String(c?.sleutel ?? '(zonder sleutel)');
  if (!c || typeof c !== 'object') {
    return [{ code: 'G0', sleutel: plek, waarom: 'dit is geen getalobject' }];
  }
  if (!String(c.titel || '').trim()) {
    b.push({ code: 'G0', sleutel: plek, waarom: 'een getal zonder titel is in een product niet te plaatsen' });
  }
  if (heeftWaarde(c)) {
    if (!String(c.bron || '').trim()) {
      b.push({ code: 'G1', sleutel: plek, waarom: 'een getal met een waarde zonder bron' });
    }
    if (!DATUM.test(String(c.gemeten || ''))) {
      b.push({
        code: 'G1',
        sleutel: plek,
        waarom: `meetdatum '${c.gemeten}' is geen datum in de vorm JJJJ-MM-DD`,
      });
    }
  } else if (!String(c.waarom || '').trim()) {
    b.push({
      code: 'G2',
      sleutel: plek,
      waarom: 'een getal zonder waarde moet de reden dragen; een nul of een streepje leest als een meting',
    });
  }
  if (!HERKOMST[c.herkomst]) {
    b.push({ code: 'G3', sleutel: plek, waarom: `'${c.herkomst}' is geen herkomstklasse uit HERKOMST` });
  }
  return b;
}

/** Alle getallen van een lijst, met hun vindplaats. */
export function toetsCijfers(lijst, waar = '') {
  const b = [];
  for (const c of lijst || []) b.push(...toetsCijfer(c, waar));
  return b;
}

/* ------------------------------------------------------------- OPMAAK */

const NL = new Intl.NumberFormat('nl-NL');

/**
 * Het getal zoals het in de tekst staat, of de reden dat er niets staat.
 *
 * DE EENHEID STAAT ERACHTER EN NIET IN DE TITEL. Een tabel die 'kWp' in de
 * kop zet en de eenheid bij de waarde weglaat, verliest hem zodra één rij
 * wordt gekopieerd — en dat gebeurt, want deze producten zijn gemaakt om
 * geciteerd te worden.
 */
export function cijfertekst(c) {
  if (!heeftWaarde(c)) return `${GEEN_WAARDE} — ${c?.waarom || 'zonder reden'}`;
  const w = typeof c.waarde === 'number' ? NL.format(c.waarde) : String(c.waarde);
  return c.eenheid ? `${w} ${c.eenheid}` : w;
}

/**
 * De bronregel onder een getal: bron, meetdatum, dekking en wat er niet in zit.
 *
 * DIT IS DE REGEL WAAROP POORT Q2 TOETST. Zij staat hier zodat Markdown en
 * HTML dezelfde tekst dragen; twee renderers met elk hun eigen bronregel is
 * precies hoe de ene vorm zijn datum verliest en de andere niet.
 */
export function bronregel(c) {
  if (!c) return '';
  const d = [];
  if (c.bron) d.push(`Bron: ${c.bron}`);
  if (c.gemeten) d.push(`gemeten ${c.gemeten}`);
  if (c.dekking) d.push(c.dekking);
  if (c.herkomst && c.herkomst !== HERKOMST.VASTGESTELD_FEIT) d.push(`herkomst ${c.herkomst}`);
  return d.join(' · ');
}
