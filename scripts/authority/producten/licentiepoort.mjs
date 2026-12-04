/* ============================================================================
   AUTHORITY-PRODUCTEN — DE LICENTIEPOORT PER PRODUCT
   ----------------------------------------------------------------------------
   `rapport/licentiepoort.mjs` toetst één klantdocument: staat elke gebruikte
   bron in RECHTEN (L1), draagt geen verboden bron een waarde (L2), en staat
   elke verplichte creditregel in de TEKST (L3). Die poort gaat over een
   rapport met modules en blokken en is niet aan te roepen op een
   informatieproduct — er is geen `rapport.modules`.

   Deze poort doet hetzelfde werk één laag hoger: per PRODUCT, vóór het
   renderen, op de bronnen die het product gebruikt. Zij beantwoordt twee
   vragen die vaak door elkaar lopen:

     1. MAG DIT PRODUCT BESTAAN OP DEZE MACHINE?  `stand`
     2. ZOU DIT PRODUCT OOIT OPENBAAR MOGEN?      `publicatie_mogelijk`

   Dat zijn niet dezelfde vraag, en het verschil is de hele reden dat dit
   bestand er is. Gemeten in RECHTEN (scripts/rapport/bronnen.mjs, 15 posten op
   3 december 2026): `rvo_subsidies` staat op `publiek: false` en
   `capaciteitskaart` op `publiek: false`, terwijl `pdok_bag_wfs`, `cbs`,
   `ibis` en `wetten_overheid` op `publiek: true` staan. Een product dat die
   twee groepen mengt, is intern bruikbaar en openbaar niet — en zonder deze
   poort zou dat verschil nergens staan.

   ────────────────────── DRIE DINGEN DIE HIER GEMETEN ZIJN ──────────────────

   A  HET TRANSPORTVORMENREGISTER HEEFT GEEN POST IN RECHTEN.
      Gemeten op 3 december 2026:
        grep -n "transportvorm\|liander\|enexis\|stedin\|westland\|coteq\|rendo" \
             scripts/rapport/bronnen.mjs
      geeft NUL treffers, en `data/netbeheerders/transportvormen.json` draagt
      zelf geen veld `licentie` (de wortel heeft elf sleutels en dat is er geen
      van). Er is dus geen licentieverklaring van de netbeheerders gemeten.
      `sleutelVoor()` zou 'transportvormenregister van de netbeheerders' op
      `netbeheerder_register` laten vallen — dat patroon is `/netbeheerder/i` —
      en dan stond de licentie van de GEBIEDENafleiding onder de
      PRODUCTvoorwaarden van Liander. Dat is precies de mis-toeschrijving
      waarvoor L1 bestaat. Daarom staat deze bron hieronder als een eigen post
      met uitkomst ONBEVESTIGD en niet via de patroontabel.

   B  DE CAPACITEITSKAART IS VOOR EEN OPENBAAR PRODUCT GEWEIGERD.
      Niet aangenomen maar opgevraagd bij de bron van die meting:
      `mag(GEBRUIKSVORM.SEO_PAGINA)` en
      `mag(GEBRUIKSVORM.COMMERCIELE_HERPUBLICATIE)` in
      scripts/rapport/capaciteit/bron.mjs geven beide GEWEIGERD. Daarom levert
      `netcongestiepoort()` de stand GESLOTEN en draagt het product geen enkele
      waarde — zie netcongestiemonitor.mjs.

   C  WAT EEN GESLOTEN PRODUCT NIET MAG BEVATTEN, IS TE TELLEN.
      `VERBODEN_BRONWAARDEN` en `VERBODEN_BRONGETALLEN` komen uit KANALEN en de
      voorwaardetekst in capaciteit/bron.mjs zelf. De getallen zijn afgekapt op
      vier cijfers: de bron draagt ook rijtellingen 23 en 271, en die zouden in
      elke datum en elk klein aantal valse treffers geven. Een poort die op
      '23' vuurt, wordt uitgezet — en dan vangt hij ook 462.935 niet meer.
   ========================================================================== */
import { witteLijst } from '../../witte-lijst.mjs';
import { RECHTEN } from '../../rapport/bronnen.mjs';
import {
  GEBRUIKSVORM, TOESTEMMING, mag, KANALEN, DISCLAIMER_BRON, AFRADING_BRON,
} from '../../rapport/capaciteit/bron.mjs';

/** De stand van een product op deze machine. PUBLIEK bestaat hier niet. */
export const UITGIFTE = Object.freeze({
  /* Het product mag worden gebouwd en weggeschreven naar uitvoer/authority/. */
  INTERN: 'INTERN',
  /* Het product mag bestaan als technische voorbereiding, maar draagt geen
     enkele waarde uit de bron. */
  GESLOTEN: 'GESLOTEN',
});

/**
 * Bronnen die deze producten gebruiken en die GEEN post in RECHTEN hebben.
 *
 * Elke post hier draagt de meting die dat vaststelt. Dit is met opzet een
 * korte lijst: een bron die hier belandt zonder meting, is een bron waarvan
 * niemand de rechten heeft bekeken.
 */
export const BUITEN_RECHTEN = witteLijst({
  transportvormenregister: Object.freeze({
    naam: 'Transportvormen en flexibiliteitsprogramma\'s van de Nederlandse netbeheerders',
    bestand: 'data/netbeheerders/transportvormen.json',
    uitkomst: TOESTEMMING.ONBEVESTIGD,
    licentie:
      'GEEN licentieverklaring gemeten. Het register draagt per pagina de URL, de ophaaldatum, '
      + 'de HTTP-status en de bytegrootte; het draagt geen licentie, en bronnen.mjs heeft voor deze '
      + 'bron geen post in RECHTEN (gemeten met grep op 3 december 2026, nul treffers).',
    credit: null,
    voorwaarde:
      'intern bruikbaar. Elke voorwaarde die in dit product staat, is een LETTERLIJK citaat van de '
      + 'gemeten pagina met de URL en de ophaaldatum eronder, en nooit een samenvatting die als '
      + 'uitspraak van de netbeheerder kan lezen. Openbaar maken vraagt eerst een licentiebesluit.',
    publiek: false,
  }),
});

/** De RECHTEN-post of de post uit BUITEN_RECHTEN, met de herkomst erbij. */
export function rechtenVan(sleutel) {
  if (RECHTEN[sleutel]) return { sleutel, in_rechten: true, ...RECHTEN[sleutel] };
  if (BUITEN_RECHTEN[sleutel]) return { sleutel, in_rechten: false, ...BUITEN_RECHTEN[sleutel] };
  return {
    sleutel,
    in_rechten: false,
    onbekend: true,
    publiek: false,
    licentie: null,
    credit: null,
    waarom:
      `'${sleutel}' staat niet in RECHTEN (scripts/rapport/bronnen.mjs) en niet in BUITEN_RECHTEN. `
      + 'Zolang dat zo is, is er geen gemeten rechtspositie en blijft dit product gesloten.',
  };
}

/**
 * De poort over de bronnen van één product.
 *
 * @param {object} p
 * @param {string} p.sleutel        de productsleutel, voor de melding
 * @param {{sleutel: string, waarvoor: string}[]} p.bronnen
 * @returns {{
 *   stand: string, publicatie_mogelijk: boolean, ok: boolean,
 *   posten: object[], credits: string[], voorwaarden: string[],
 *   weigeringen: {bron: string, waarom: string}[], waarom: string
 * }}
 */
export function poortVoor({ sleutel, bronnen = [] }) {
  const posten = [];
  const weigeringen = [];
  const credits = [];
  const voorwaarden = [];

  if (!bronnen.length) {
    return {
      stand: UITGIFTE.GESLOTEN,
      publicatie_mogelijk: false,
      ok: false,
      posten, credits, voorwaarden,
      weigeringen: [{ bron: '(geen)', waarom: 'dit product noemt geen enkele bron' }],
      waarom:
        `product '${sleutel}' noemt geen bron. Een informatieproduct zonder bronopgave is geen `
        + 'product maar een bewering.',
    };
  }

  for (const b of bronnen) {
    const r = rechtenVan(b.sleutel);
    posten.push({
      sleutel: b.sleutel,
      waarvoor: b.waarvoor,
      /* DE LEESBARE NAAM VAN DE BRON, als de rechtspositie er een draagt.
         Hij stond niet in de post, en daardoor had de renderlaag niets anders
         dan `sleutel` om een bron te noemen — met als gevolg dat de JSON-LD
         `citation` interne registersleutels droeg terwijl de zichtbare
         bronregel op dezelfde pagina de echte bron noemde. Een bron zonder
         `naam` en zonder `credit` houdt hier `null`, en de renderlaag citeert
         hem dan NIET: liever geen citaat dan een interne sleutel die als
         bronnaam leest. */
      naam: r.naam || null,
      in_rechten: r.in_rechten === true,
      intern: r.intern === true,
      klantrapport: r.klantrapport === true,
      publiek: r.publiek === true,
      licentie: r.licentie || null,
      licentie_url: r.licentie_url || null,
      credit: r.credit || null,
      voorwaarde: r.voorwaarde || null,
      onbekend: r.onbekend === true,
      waarom: r.waarom || null,
    });
    if (r.onbekend) {
      weigeringen.push({ bron: b.sleutel, waarom: r.waarom });
    }
    /* DE CREDIT IS GEEN NETTE TOEVOEGING MAAR EEN VOORWAARDE. Zij gaat hier in
       de lijst en poort Q3 toetst dat zij LETTERLIJK in de gerenderde tekst
       staat — de les van L3. */
    if (r.credit && !credits.includes(r.credit)) credits.push(r.credit);
    if (r.voorwaarde && !voorwaarden.includes(r.voorwaarde)) voorwaarden.push(r.voorwaarde);
  }

  /* Openbaar mag alleen wanneer ELKE bron op publiek: true staat. Eén bron met
     publiek: false sluit het hele product — niet het veld, want een lezer
     scheidt velden niet. */
  const nietPubliek = posten.filter((p) => !p.publiek);
  const stand = weigeringen.length ? UITGIFTE.GESLOTEN : UITGIFTE.INTERN;

  return {
    stand,
    publicatie_mogelijk: nietPubliek.length === 0,
    ok: stand === UITGIFTE.INTERN,
    posten,
    credits,
    voorwaarden,
    weigeringen,
    waarom: nietPubliek.length
      ? 'Dit product is intern. Openbaar maken is niet toegestaan zolang '
        + `${nietPubliek.map((p) => p.sleutel).join(', ')} op publiek: false staat.`
      : 'Elke bron van dit product staat in RECHTEN op publiek: true. Het product wordt tóch '
        + 'uitsluitend naar uitvoer/authority/ geschreven: die map wordt niet geserveerd '
        + '(railpack.json sluit `uitvoer` en `uitvoer/**` uit) en publiceren is in deze ronde '
        + 'niet toegestaan.',
  };
}

/* ====================================================== DE GESLOTEN POORT
   De netcongestiemonitor is in §26 uitdrukkelijk gevraagd ALS TECHNISCHE
   VOORBEREIDING met een licentiepoort. Deze functie is die poort, en zij haalt
   haar uitkomst op bij de meting zelf in plaats van hem te herhalen. */

/** De gebruiksvormen die een openbare netcongestiemonitor nodig zou hebben. */
export const NETCONGESTIE_VORMEN = Object.freeze([
  GEBRUIKSVORM.SEO_PAGINA,
  GEBRUIKSVORM.COMMERCIELE_HERPUBLICATIE,
]);

/**
 * Mag er een netcongestiemonitor gevuld worden? Nee, en hier staat waarom.
 *
 * GEEN VLAG DIE DIT OPENT. Een parameter waarmee de poort opengaat, is een
 * parameter die iemand in een haast meegeeft. Gaat de rechtspositie bij de
 * bron veranderen, dan verandert `PER_GEBRUIKSVORM` in capaciteit/bron.mjs en
 * verandert deze uitkomst mee.
 */
export function netcongestiepoort() {
  const uitspraken = NETCONGESTIE_VORMEN.map((v) => mag(v));
  const geweigerd = uitspraken.filter((u) => u.uitkomst === TOESTEMMING.GEWEIGERD);
  const open = uitspraken.length > 0 && geweigerd.length === 0;
  return {
    stand: open ? UITGIFTE.INTERN : UITGIFTE.GESLOTEN,
    mag_vullen: open,
    uitspraken,
    /* De kanalen staan er WEL in: dat een kanaal bestaat en bereikbaar is, is
       een eigenschap van het kanaal en geen brongegeven. De waarden die erin
       zitten, komen er niet in — zie VERBODEN_BRONGETALLEN. */
    kanalen: Object.entries(KANALEN).map(([naam, k]) => ({
      naam, pad: k.pad, responsvorm: k.responsvorm, gemeten: k.gemeten,
    })),
    disclaimer_bron: DISCLAIMER_BRON,
    afrading_bron: AFRADING_BRON,
    waarom: open
      ? 'Alle gevraagde gebruiksvormen staan op TOEGESTAAN.'
      : `${geweigerd.length} van de ${uitspraken.length} gevraagde gebruiksvormen staat op `
        + `GEWEIGERD: ${geweigerd.map((u) => u.vorm).join(', ')}. Daarom draagt dit product geen `
        + 'enkele waarde uit de Capaciteitskaart.',
  };
}

/* ============================== WAT ER NOOIT IN EEN ARTEFACT MAG STAAN
   Twee lijsten, en ze doen verschillend werk.

   VERBODEN_BRONWAARDEN  letterlijke strings uit de bron: twee legendateksten
                         en één gebiedsnaam. Zij komen uit de voorwaardetekst
                         bij SEO_PAGINA in capaciteit/bron.mjs, waar ze staan
                         als de dingen die op nul pagina's mogen staan.
   VERBODEN_BRONGETALLEN de rij- en bytetellingen van de zeven kanalen, voor
                         zover ze vier cijfers of meer hebben. Zie reden C in
                         de kop van dit bestand. */
export const VERBODEN_BRONWAARDEN = Object.freeze([
  'Transportcapaciteit beschikbaar zonder wachtrij',
  'Tekort aan transportcapaciteit met wachtrij',
  'Station Rotterdam Centrum 150 kV',
]);

const NL = new Intl.NumberFormat('nl-NL');

/** De getallen van de kanalen, in beide schrijfwijzen, vanaf vier cijfers. */
export function verbodenBrongetallen() {
  const uit = new Set();
  for (const k of Object.values(KANALEN)) {
    for (const n of [k.rijen, k.omvang_bytes]) {
      if (typeof n === 'number' && n >= 1000) {
        uit.add(String(n));
        uit.add(NL.format(n));
      }
    }
  }
  return [...uit];
}

/* ============================================================================
   WAAROM C2 NIET OVER ELK PRODUCT DRAAIT — EEN GEMETEN BOTSING
   ----------------------------------------------------------------------------
   De eerste versie van deze scan draaide C2 over alle vier de producten. De
   uitkomst, gemeten op 3 december 2026 in de eerste volledige ronde: ÉÉN
   bevinding, op `gemeentelijke-energieprofielen/gm0981.html`. Vaals heeft
   1.701 panden in de bouwjaarklasse 1975–1991, en het kanaal
   `voedingsgebieden_year_granularity` van de Capaciteitskaart heeft 1.701
   rijen. Twee volstrekt onverwante getallen met dezelfde cijfers.

   EEN POORT DIE OP ZO'N BOTSING ROOD WORDT, WORDT UITGEZET — en dan vangt hij
   ook 462.935 niet meer. Daarom:

     C1  (letterlijke waarden van de bron) draait over ELK bestand van ELK
         product. Die drie strings kunnen nooit per ongeluk ontstaan.
     C2  (de rij- en bytetellingen van de kanalen) draait alleen over het
         product dat de Capaciteitskaart werkelijk raakt: de
         netcongestiemonitor, het enige product dat capaciteit/bron.mjs
         importeert. Daar bewijst C2 wat hij moet bewijzen — dat een technisch
         voorbereide monitor NIET gevuld is — en daar botst hij met niets.

   Dat laatste is gemeten en niet aangenomen:
     grep -l "capaciteit/bron.mjs" scripts/authority/producten/*.mjs
   geeft `licentiepoort.mjs` en `netcongestiemonitor.mjs`, en geen van de drie
   gevulde producten.
   ========================================================================== */

/**
 * Scant een gerenderde tekst op brongegevens van de Capaciteitskaart.
 *
 * @param {string} tekst
 * @param {string} waar  voor de melding: het bestandspad
 * @param {{getallen?: boolean}} [opties] `getallen` zet C2 aan; zie de kop hierboven
 */
export function scanBronwaarden(tekst, waar = '', { getallen = false } = {}) {
  const s = String(tekst || '');
  const bevindingen = [];
  for (const w of VERBODEN_BRONWAARDEN) {
    if (s.includes(w)) {
      bevindingen.push({
        code: 'C1',
        waar,
        waarom: `er staat een letterlijke waarde uit de Capaciteitskaart in de uitgifte: "${w}"`,
      });
    }
  }
  if (!getallen) return bevindingen;
  for (const n of verbodenBrongetallen()) {
    if (s.includes(n)) {
      bevindingen.push({
        code: 'C2',
        waar,
        waarom: `er staat een gemeten omvang of rijtelling van een Capaciteitskaart-kanaal in de uitgifte: "${n}"`,
      });
    }
  }
  return bevindingen;
}
