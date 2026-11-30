/* ============================================================================
   SYNC — HERKOMST EN MEETDATUM VAN EEN DATASET
   ----------------------------------------------------------------------------
   Eén vraag per bestand onder `data/`: waar komt dit vandaan, en wanneer is het
   gemeten? Dit bestand antwoordt uitsluitend met wat in het bestand zelf staat.

   DRIE DINGEN DIE HIER MIS KUNNEN GAAN, EN ALLE DRIE ZIJN GEMETEN.

   1. EEN VELDNAAM ALS DEELTEKST ZOEKEN. Een eerste proefmeting zocht naar
      veldnamen die 'versie' bevatten en meldde daarmee vijftig
      inhoudsbestanden als gedateerd — want elk sector- en kennisbestand draagt
      een blok `conversie`, en daar staat 'versie' in. Vijftig valse
      "actueel"-oordelen is erger dan geen oordeel. Daarom een EXACTE lijst
      veldnamen en geen deeltekst.

   2. EÉN `bron`-VELD VERONDERSTELLEN. `data/bewijs/netbeheerders.json` heeft
      geen `bron`, maar `bron_netbeheergebieden` én `bron_gemeentegrenzen`:
      het is een afgeleide van twee bronnen, en precies daarom draagt hij een
      dubbele licentieplicht. Een lezing die alleen `bron` kent, noemt dit
      bestand bronloos — terwijl het de enige lokale bron is die het hele
      rapport tegenhoudt.

   3. ÉÉN PATROON LATEN WINNEN ZONDER TE MELDEN DAT ER TWEE PASSEN.
      `data/bewijs/bedrijventerreinen.json` noemt als bron "IBIS
      Bedrijventerreinen via WFS op warmteatlas.nl (GeoServer, aanbieder RVO)".
      In `BRONSLEUTEL` van de licentiepoort staat het RVO-patroon vóór het
      IBIS-patroon, dus `sleutelVoor()` geeft `rvo_subsidies` — de
      subsidiebron — voor een bedrijventerreinenbestand. Wij lossen dat hier
      NIET stil op met een eigen tabel: wij melden dat twee patronen passen en
      noemen beide. Een tweede vertaaltabel zou binnen een maand anders luiden
      dan de eerste.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BRONSLEUTEL, sleutelVoor } from '../rapport/licentiepoort.mjs';
import { BRONREGISTER } from '../rapport/integratiebeheer.mjs';
import { WORTEL } from './codelezer.mjs';

/**
 * De veldnamen die een MEETMOMENT dragen. Exact, niet als deeltekst.
 *
 * `peiljaar` en `periode` staan erbij omdat de CBS-bestanden hun actualiteit
 * daarin dragen (`"periode": "2026JJ00"`) en niet alleen in `bron_datum`: een
 * jaarcijfer dat vandaag is opgehaald, is nog steeds een cijfer over 2026.
 */
export const DATUMVELDEN = [
  'ophaaldatum', 'bron_datum', 'opgehaald', 'gemeten_op', '_gemeten_op',
  'actualiteitsdatum', 'opgesteld', '_gegenereerd', 'generatiedatum',
  'peiljaar', 'periode',
];

/** Veldnamen die een BRON noemen: `bron` en elke `bron_*`-variant. */
const BRONVELD = /^_?bron(_[a-z_]+)?$/;
/* `bron_datum` is een datum en geen bron. En elk veld dat op `_url` eindigt is
   een VINDPLAATS: `bron_netbeheergebieden_url` draagt een volledige
   WFS-aanroep, en die als bronnaam door `sleutelVoor()` halen levert een
   bevinding op over een veld dat nooit een bronnaam was. Alleen `bron_url`
   uitsluiten was niet genoeg — gemeten op netbeheerders.json. */
const GEEN_BRONNAAM = new Set(['bron_datum']);
const IS_VINDPLAATS = /_url$/;

/* EEN EIGEN GEGEVEN IS GEEN ONHERLEIDBARE BRON.
   `data/prijzen/prijsstaffels.json` noemt per groep een bron, en vier van de
   vijf zijn wij zelf ("Vibe Energy (prijsstaffel directie)"). Die horen niet
   in het bronregister: op een eigen aanname rust geen gebruiksrecht van een
   derde. `licentiepoort.mjs` kent dat onderscheid al en noemt het `_eigen`;
   zijn patronen dekken de formuleringen in een RAPPORT ("aanname van Vibe",
   "eigen berekening") en niet die in een prijsregister. Dit patroon vult dat
   aan voor de dataset-kant, met dezelfde betekenis — en het staat hier ÉÉN
   keer, zodat er geen tweede vertaaltabel ontstaat. */
const EIGEN_GEGEVEN = /^vibe energy\b/i;

/** Leest één dataset van schijf. Geeft `null` bij een onleesbaar bestand. */
export function leesDataset(relpad) {
  try {
    return JSON.parse(readFileSync(join(WORTEL, relpad), 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Alle bronnamen die een dataset over zichzelf noemt, met de registersleutel
 * erbij — en met de melding wanneer meer dan één patroon past.
 */
export function bronnamenVan(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return [];
  const velden = [];
  for (const [veld, waarde] of Object.entries(json)) {
    velden.push([veld, waarde]);
    /* ÉÉN NIVEAU DIEPER, en alleen bij een object van objecten.
       `data/prijzen/prijsstaffels.json` draagt op het hoogste niveau geen
       bron; zijn SPRILA-bedragen staan onder `groepen.sprila.bron = "RVO —
       SPRILA (gemeten 29 november 2026)"`. Zonder deze stap is er geen
       code-afgeleide verbinding tussen de subsidiemodule en RVO, en dan staat
       die verbinding alleen nog in een met de hand bijgehouden register. */
    if (!waarde || typeof waarde !== 'object' || Array.isArray(waarde)) continue;
    for (const [subveld, subwaarde] of Object.entries(waarde)) {
      if (!subwaarde || typeof subwaarde !== 'object' || Array.isArray(subwaarde)) continue;
      for (const [diepveld, diepwaarde] of Object.entries(subwaarde)) {
        velden.push([`${veld}.${subveld}.${diepveld}`, diepwaarde]);
      }
    }
  }

  const uit = [];
  for (const [volledigVeld, waarde] of velden) {
    const veld = volledigVeld.split('.').pop();
    if (!BRONVELD.test(veld) || GEEN_BRONNAAM.has(veld) || IS_VINDPLAATS.test(veld)) continue;
    if (typeof waarde !== 'string' || !waarde.trim()) continue;
    const passend = BRONSLEUTEL.filter(([patroon]) => patroon.test(waarde)).map(([, s]) => s);
    const sleutel = sleutelVoor(waarde);
    const eigen = EIGEN_GEGEVEN.test(waarde) || (sleutel || '').startsWith('_');
    uit.push({
      veld: volledigVeld,
      naam: waarde,
      /* `eigen` betekent: dit gegeven komt van ons en niet van een
         registerhouder. Het is dus GEEN ontbrekende registersleutel. */
      eigen,
      sleutel: sleutel && !sleutel.startsWith('_') && BRONREGISTER[sleutel] ? sleutel : null,
      /* ALLE passende sleutels, niet alleen de eerste. Twee passende patronen
         betekent dat de vertaaltabel hier geen eenduidig antwoord geeft, en dat
         moet een lezer weten voordat hij op de uitkomst gaat verversen. */
      alle_passend: passend,
      dubbelzinnig: passend.length > 1,
      waarom: eigen
        ? null
        : sleutel
          ? (BRONREGISTER[sleutel]
            ? null
            : `sleutelVoor() wijst naar '${sleutel}', maar die staat niet in BRONREGISTER`)
          : 'de bronnaam is door sleutelVoor() niet naar een registersleutel te herleiden',
    });
  }
  return uit;
}

/** Elke meetdatum die een dataset over zichzelf noemt. */
export function datumvelden(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return [];
  const uit = [];
  for (const veld of DATUMVELDEN) {
    if (!Object.hasOwn(json, veld)) continue;
    const waarde = json[veld];
    if (typeof waarde !== 'string' && typeof waarde !== 'number') continue;
    uit.push({ veld, waarde: String(waarde), datum: naarDatum(String(waarde)) });
  }
  return uit;
}

/**
 * Van een gemeten waarde naar een datum.
 *
 * Drie vormen komen voor en alle drie betekenen iets anders:
 *   2026-10-10   een ophaaldatum
 *   2026JJ00     een CBS-jaarrecord: het cijfer gaat over het hele jaar
 *   2026KW03     een CBS-kwartaalrecord
 *
 * Een jaarrecord wordt 1 JANUARI van dat jaar en niet 31 december. Dat is de
 * voorzichtige kant: een jaarcijfer over 2026 is in november 2026 al bijna een
 * jaar oud, en wie het op 31 december zet, laat het pas verouderen wanneer het
 * al twee jaar oud is.
 */
export function naarDatum(waarde) {
  const s = String(waarde).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{4})JJ00$/);
  if (m) return `${m[1]}-01-01`;
  m = s.match(/^(\d{4})KW(\d{2})$/);
  if (m) {
    const maand = String(1 + (Math.max(1, Math.min(4, Number(m[2]))) - 1) * 3).padStart(2, '0');
    return `${m[1]}-${maand}-01`;
  }
  m = s.match(/^(\d{4})$/);
  if (m) return `${m[1]}-01-01`;
  return null;
}

/**
 * De volle herkomst van één dataset.
 *
 * `soort` is het oordeel, en het kent drie waarden met een scherp verschil:
 *
 *   GEMETEN_EXTERN   noemt een bron én een meetdatum. Dit heeft houdbaarheid.
 *   BRON_ZONDER_DATUM noemt een bron maar geen datum. DIT IS DE BEVINDING:
 *                    niemand kan zien of dit nog actueel is.
 *   GEEN_HERKOMST    noemt geen bron en geen datum. Dat is géén bevinding over
 *                    actualiteit: een redactioneel of configuratiebestand
 *                    heeft geen meetmoment en dus geen houdbaarheid. Wie die
 *                    vijftig bestanden in dezelfde lijst zet als een
 *                    verouderde CBS-kopie, zorgt dat de lijst niet meer wordt
 *                    gelezen.
 */
export function herkomstVan(relpad) {
  const json = leesDataset(relpad);
  if (json === null) {
    return { dataset: relpad, soort: 'ONLEESBAAR', bronnen: [], datums: [], waarom: 'niet te lezen als JSON' };
  }
  const bronnen = bronnamenVan(json);
  const datums = datumvelden(json);
  const soort = bronnen.length
    ? (datums.length ? 'GEMETEN_EXTERN' : 'BRON_ZONDER_DATUM')
    : (datums.length ? 'DATUM_ZONDER_BRON' : 'GEEN_HERKOMST');
  return {
    dataset: relpad,
    soort,
    bronnen,
    datums,
    /* De oudste genoemde datum stuurt het oordeel. Een bestand dat vandaag is
       opgehaald maar een jaarcijfer over 2025 draagt, is niet vers. */
    oudste: datums.map((d) => d.datum).filter(Boolean).sort()[0] || null,
    sleutels: [...new Set(bronnen.map((b) => b.sleutel).filter(Boolean))],
    dubbelzinnig: bronnen.some((b) => b.dubbelzinnig),
  };
}
