/* ============================================================================
   OPPORTUNITY INTELLIGENCE — DE NAAD NAAR NIVEAU 2
   ----------------------------------------------------------------------------
   DIT BESTAND STAAT APART OM ÉÉN GEMETEN REDEN: ANDERS IS ER EEN KRING.
   `niveaus.mjs` leest `kwalificatie.mjs`, en `kwalificatie.mjs` leest
   `KWALIFICATIEVELDEN` uit `signalen.mjs`. Stond de code hieronder in
   signalen.mjs, dan sluit die kring zich en geeft Node
   "ReferenceError: Cannot access 'NIVEAU' before initialization" op
   niveaus.mjs:107 — gemeten op 4 december 2026, met twee gesloopte
   toetsbundels als gevolg. `matrix.mjs` leest beide bestanden en is zelf
   door niemand in die kring nodig; daar komen de twee lijsten dus samen.
   ========================================================================== */
import { GEGEVENS as NIVEAU2_GEGEVENS, valideer as valideerNiveau2, VORM } from '../niveaus.mjs';
import { signaal, FAMILIE } from './signalen.mjs';
import { BEWIJS } from './assen.mjs';

const nf = (n, d = 0) => new Intl.NumberFormat('nl-NL', {
  minimumFractionDigits: d, maximumFractionDigits: d,
}).format(n);

/* ==========================================================================
   DE ZEVENTIEN GEGEVENS VAN NIVEAU 2
   --------------------------------------------------------------------------
   DIT WAS HET GROOTSTE GAT IN DEZE LAAG, en het was met getallen te zien.
   `matrix.mjs` vraagt in zijn financiële as `sig.has('jaarverbruik') ||
   sig.has('kwartierdata')`, en geen van beide signalen bestond. Gevolg,
   gemeten over de twaalf regels van één dossier: `perFinancieel`
   {"GEEN_VERBRUIK": 12} — voor ELK dossier, ook een dossier op niveau 3 met
   een businesscase. De as stond dus structureel op de lege waarde, en een
   dossier met zeventien aangeleverde gegevens kreeg dezelfde kansbeoordeling
   als een anonieme niveau-1-aanvraag.

   DE GEGEVENS BESTONDEN AL. `niveaus.mjs` draagt ze met hun vorm, hun
   bandbreedte en hun `ontsluit`-lijst; `businesscase.mjs` rekent ermee. Wat
   ontbrak, was de naad naar de kansenmatrix. Dit is die naad.

   WAAROM VIA `ctx` EN NIET VIA DE AANVRAAG. `VERBODEN_AANVRAAGVELDEN` in
   contracten.mjs weigert `jaarverbruik`, `kwartierdata`, `ean` en
   `contractvermogen` met zoveel woorden in een EERSTE rapportage (§4). Die
   grens blijft staan: deze signalen komen uit het DOSSIER van niveau 2, dat
   een eigen, gevalideerde ingang heeft, en worden door de aanroeper van
   `kansenmatrix()` in `ctx.niveau2` meegegeven. Een publiek formulier kan ze
   dus niet langs de poort smokkelen.

   ELK GEGEVEN WORDT OPNIEUW GEVALIDEERD. `valideer()` uit `niveaus.mjs` is
   dezelfde controle die de dossierroute gebruikt. Een onbruikbare waarde
   levert GEEN signaal — liever geen signaal dan een signaal op een getal dat
   de vorm niet heeft.

   HERKOMST IS ALTIJD `AANGELEVERD`, nooit GEMETEN. Deze gegevens komen van de
   aanvrager. Dat is geen mindere klasse — wat een ondernemer over zijn eigen
   verbruik zegt, is beter dan welke afleiding ook — maar het is een ANDERE
   klasse, en dat blijft zichtbaar.
   ========================================================================== */

/**
 * De signaalsleutel per gegeven van niveau 2.
 *
 * TWEE REGELS, en beide zijn met een botsing afgedwongen:
 *
 *   1 DE SLEUTEL IS DIE VAN DE REGELS, niet die van het formulier. De regels
 *     in `regels.mjs` vragen `transportvermogen`, `jaarnota` en
 *     `bestaande_opwek`; het formulier heet ze `transportvermogen_kw`,
 *     `energiefacturen` en `bestaande_zonnepanelen`. Zonder deze tabel zou
 *     elke regel een gegeven missen dat er wél is.
 *   2 EEN BESTAANDE SLEUTEL WORDT NIET OVERSCHREVEN MET EEN ANDERE VORM.
 *     `uitbreidingsplannen` bestaat al als kwalificatiesignaal met waarde
 *     `true`/`false`, en `urgentieAs()` toetst letterlijk op `=== true`. Het
 *     niveau-2-gegeven met dezelfde naam is een LIJST. Die krijgt daarom een
 *     eigen sleutel: anders zou de urgentie-as stil uitvallen op een
 *     waarheidstoets die nooit meer klopt.
 */
export const NIVEAU2_SIGNAAL = Object.freeze({
  aansluiting: 'aansluiting',
  transportvermogen_kw: 'transportvermogen',
  jaarverbruik_kwh: 'jaarverbruik',
  teruglevering_kwh: 'teruglevering',
  kwartierdata: 'kwartierdata',
  energiefacturen: 'jaarnota',
  bestaande_zonnepanelen: 'bestaande_opwek',
  bestaande_batterij_kwh: 'bestaande_batterij',
  laadinfrastructuur: 'laadinfrastructuur',
  klimaatinstallaties: 'installaties',
  ems_aanwezig: 'ems_aanwezig',
  elektrificatieplannen: 'elektrificatieplannen',
  uitbreidingsplannen: 'uitbreidingsplannen_opgave',
  wagenpark: 'wagenpark',
  processen: 'processen',
  energieproblemen: 'energieproblemen',
  noodstroombehoefte: 'noodstroombehoefte',
});

/** De leesbare tekst bij een gevalideerd gegeven van niveau 2. */
function niveau2tekst(g, keuring) {
  if (g.vorm === VORM.GETAL) return `u gaf op: ${g.label.toLowerCase()} ${nf(keuring.waarde)} ${g.eenheid}`;
  if (g.vorm === VORM.JA_NEE) {
    return keuring.waarde
      ? `u gaf op dat er een ${g.label.toLowerCase()} is`
      : `u gaf op dat er geen ${g.label.toLowerCase()} is`;
  }
  if (g.vorm === VORM.KEUZE) return `u gaf op: ${g.label.toLowerCase()} ${keuring.waarde}`;
  if (g.vorm === VORM.LIJST) {
    return keuring.regels === 1
      ? `u gaf één regel ${g.label.toLowerCase()} op`
      : `u gaf ${nf(keuring.regels)} regels ${g.label.toLowerCase()} op`;
  }
  /* BESTAND: de naam, nooit de inhoud. Deze laag leest geen bestand. */
  return `u leverde ${g.label.toLowerCase()} aan (${keuring.waarde?.naam || 'bestand'})`;
}

export function niveau2signalen(feiten, ctx) {
  const ruw = ctx?.niveau2 ?? feiten?._niveau2 ?? null;
  if (!ruw || typeof ruw !== 'object' || Array.isArray(ruw)) return [];
  const uit = [];
  for (const g of NIVEAU2_GEGEVENS) {
    const waarde = ruw[g.sleutel];
    if (waarde === undefined || waarde === null || waarde === '') continue;
    const keuring = valideerNiveau2(g.sleutel, waarde);
    /* `leeg: true` betekent 'niet aangeleverd' en is geen gegeven; een fout
       betekent dat de waarde de vorm niet heeft. In beide gevallen geen
       signaal — en geen stille nul. */
    if (!keuring.ok || keuring.leeg) continue;
    const sleutel = NIVEAU2_SIGNAAL[g.sleutel];
    /* EEN GEGEVEN ZONDER SIGNAALSLEUTEL ZOU STIL VERDWIJNEN. Dat is precies
       hoe deze as leeg bleef, dus hier wordt het een harde fout: wie een
       achttiende gegeven aan §8 toevoegt, komt deze regel tegen. */
    if (!sleutel) {
      throw new TypeError(
        `niveau2signalen(): '${g.sleutel}' staat niet in NIVEAU2_SIGNAAL. Voeg hem daar toe, `
        + 'anders bereikt het gegeven de kansenmatrix niet en leest de as als leeg.',
      );
    }
    uit.push(signaal({
      sleutel, familie: FAMILIE.COMMERCIEEL, waarde: keuring.waarde,
      tekst: niveau2tekst(g, keuring),
      herkomst: BEWIJS.AANGELEVERD,
    }));
  }
  return uit;
}
