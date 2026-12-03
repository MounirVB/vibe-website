/* ============================================================================
   SCHEDULER — DE GECONTROLEERDE PROEFOPSTELLING
   ----------------------------------------------------------------------------
   Om de volle cyclus te kunnen METEN moet er een bronversie wijzigen. Wachten
   tot PDOK een gemeente herindeelt is geen toets, en een echte bron op commando
   laten veranderen kan niemand. Dus: een SYNTHETISCHE bronversie, en die zegt
   hardop dat hij synthetisch is.

   DEZE MODULE STAAT APART VAN DE CLI, EN DAT IS GEMETEN GEDRAG. `cli.mjs` voert
   bij import zijn eigen `switch` uit — wie hem importeert om één functie te
   gebruiken, start een opdracht. De mutaties en de proefprofielen horen dus in
   een module zonder bijwerkingen, zodat zowel de CLI als de toetsen als een
   losgekoppeld kindproces ze kunnen gebruiken.

   WAT HIER SYNTHETISCH IS, en wat niet:
     - de MUTATIES zijn verzonnen: een hernoeming, een verzonnen gemeente 9999,
       en een weggehaalde gemeente. Geen van drieën is een gemeten gegeven.
     - de BASIS is de gecommitte kopie van PDOK. Die wordt gelezen en niet
       aangeraakt.
     - de PROEFPROFIELEN gebruiken `proefAanvraag()` uit de bestaande
       proeflaag: het adres `Proefstraat 1` in Arnhem bestaat niet, en de
       gemeentecode 0202 is wél echt omdat de engine de gemeente in het
       register moet terugvinden.
   ========================================================================== */
import * as P from './profielen.mjs';
import { proefAanvraag } from '../proefaanvraag.mjs';
import { taakregister, synthetisch, GEMEENTEREGISTER, OPHAALSOORT } from './taken.mjs';

/**
 * DRIE WIJZIGINGEN IN ÉÉN VERSIE, zodat de detectie alle drie moet benoemen:
 * een omgedoopte gemeente (gewijzigd), een verzonnen gemeente (nieuw) en een
 * weggehaalde gemeente (verdwenen).
 *
 * De keuze van WELKE gemeenten is deterministisch — de eerste en de laatste
 * code in gesorteerde orde — zodat twee runs dezelfde versie opleveren en de
 * cyclus reproduceerbaar is. De verzonnen code 9999 bestaat niet in de BAG en
 * de naam zegt dat hij synthetisch is.
 *
 * `aantal_gemeenten` wordt MEE bijgewerkt. Zou dat niet gebeuren, dan keurt de
 * validatie deze versie af op het kopveld — en dat is precies de bedoeling van
 * die controle, dus hij mag hier niet per ongeluk afgaan.
 */
export function proefmutatie(basis) {
  const codes = Object.keys(basis.per_gemeente).sort();
  const omgedoopt = codes[0];
  const verdwenen = codes[codes.length - 1];
  basis.per_gemeente[omgedoopt] = {
    ...basis.per_gemeente[omgedoopt],
    naam: `${basis.per_gemeente[omgedoopt].naam} (proefhernoeming)`,
  };
  delete basis.per_gemeente[verdwenen];
  basis.per_gemeente['9999'] = { naam: 'Proefgemeente (synthetisch)', provincie: 'Gelderland' };
  basis.aantal_gemeenten = Object.keys(basis.per_gemeente).length;
  basis._synthetisch = `SYNTHETISCHE BRONVERSIE. ${omgedoopt} omgedoopt, ${verdwenen} verwijderd, 9999 toegevoegd. `
    + 'Geen gemeten gegeven van PDOK.';
  return basis;
}

/** Alleen de ophaaldatum opschuiven: andere bytes, dezelfde inhoud. */
export function alleenOphaaldatum(basis) {
  basis.ophaaldatum = '1999-01-01';
  return basis;
}

/** Een gemeente zonder provincie: de versie moet door de validatie worden AFGEKEURD. */
export function kapotteMutatie(basis) {
  const code = Object.keys(basis.per_gemeente).sort()[0];
  basis.per_gemeente[code] = { naam: basis.per_gemeente[code].naam };
  return basis;
}

/** Een afgebroken ophaalronde: de helft van de gemeenten, kopveld onaangeroerd. */
export function halveDataset(basis) {
  const codes = Object.keys(basis.per_gemeente).sort();
  for (const c of codes.slice(Math.floor(codes.length / 2))) delete basis.per_gemeente[c];
  return basis;
}

/**
 * Een taakregister waarin `bestuurlijke_gebieden` uit een mutatie komt in
 * plaats van uit een bron. De rest van het register blijft staan.
 */
export function mutatieregister(mutatie, { echtOphalen = false } = {}) {
  const reg = taakregister({ echtOphalen });
  reg.bestuurlijke_gebieden = {
    ...reg.bestuurlijke_gebieden,
    ophalen: synthetisch(GEMEENTEREGISTER, mutatie),
    ophaalwijze: OPHAALSOORT.SYNTHETISCH,
  };
  return reg;
}

/**
 * Een register met ALLEEN de genoemde taken.
 *
 * WAAROM DIT BESTAAT en niet `delete reg.x` per toets. Een toets die één
 * weggevallen verbinding meet, moet precies één taak hebben: een haak die
 * `naStageren` laat gooien, gooit anders voor ELKE taak in het register, en dan
 * meet de toets zes mislukkingen waar hij er één wil zien. Dat is in deze
 * sessie gemeten toen het register van twee naar zes taken ging — vier toetsen
 * sloegen om, en alle vier omdat zij `2` als getal in hun bewering hadden
 * staan in plaats van "de taken die ik heb aangemeld".
 *
 * Een onbekende sleutel wordt GEWEIGERD en niet stil overgeslagen. Een typefout
 * zou anders een leeg register opleveren, en een cyclus zonder taken is groen.
 */
export function alleen(reg, ...sleutels) {
  const uit = {};
  for (const s of sleutels.flat()) {
    if (!Object.hasOwn(reg, s)) {
      throw new Error(`'${s}' staat niet in dit taakregister; bekend zijn ${Object.keys(reg).join(', ')}`);
    }
    uit[s] = reg[s];
  }
  return uit;
}

/**
 * Vier synthetische profielen, en ze zijn met opzet verschillend:
 *
 *   proef-pand-a   een pandrapportage met locatieprofiel — GERAAKT door
 *                  bestuurlijke_gebieden (het register hangt die module eraan)
 *   proef-pand-b   idem, met een ander vastgoedtype zodat hij een eigen
 *                  dataversie krijgt
 *   proef-dak-c    alleen `dak` en `gebouwkenmerken`: declareert de bron WEL
 *                  maar niet de module die eraan hangt → moet worden
 *                  OVERGESLAGEN. Dit is de versmalling die
 *                  `geraakteRapportages()` doet, en zij hoort zichtbaar te zijn.
 *   proef-net-d    hangt aan netbeheerder_register en niet aan de gemeenten
 */
export const PROEFPROFIELEN = [
  {
    id: 'proef-pand-a',
    modules: ['locatieprofiel', 'samenvatting'],
    bronnen: ['bestuurlijke_gebieden'],
    aanvraag: { vastgoedtype: 'bedrijfspand' },
  },
  {
    id: 'proef-pand-b',
    modules: ['locatieprofiel'],
    bronnen: ['bestuurlijke_gebieden'],
    aanvraag: { vastgoedtype: 'kantoorpand' },
  },
  {
    id: 'proef-dak-c',
    modules: ['dak', 'gebouwkenmerken'],
    bronnen: ['bestuurlijke_gebieden'],
    aanvraag: { vastgoedtype: 'industrie' },
  },
  {
    id: 'proef-net-d',
    modules: ['netbeheerder'],
    bronnen: ['netbeheerder_register'],
    aanvraag: { vastgoedtype: 'logistiek' },
  },
];

export function meldProefprofielenAan(o, lijst = PROEFPROFIELEN) {
  return lijst.map((p) => P.meldAan(o, {
    id: p.id, modules: p.modules, bronnen: p.bronnen, aanvraag: proefAanvraag(p.aanvraag),
  }));
}
