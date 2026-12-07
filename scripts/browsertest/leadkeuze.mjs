/* WELKE LEAD HOORT BIJ DÉZE REIS
   ----------------------------------------------------------------------------
   Eén functie, apart gezet omdat zij de enige bewaking op de attributie is en
   daarom zelf bewaakt moet worden.

   DE GEMETEN VALSE PASS. In het browserharnas stond `(t.crm || []).slice(-1)[0]`:
   de laatste registratie in de testadapter. Die adapter bewaart ELKE
   registratie van de hele serverlevensduur, en de CRM-registratie gebeurt ná
   het antwoord aan de browser. Draai je vier reizen tegen één server, dan leest
   reis 2 de lead van reis 1 — gemeten gaf de reis vanaf /systeem-energieopslag
   een groene attributiestap met herkomst `/systeem-zonnepanelen`. Een
   attributietoets die de attributie van een ANDERE aanvraag goedkeurt, is erger
   dan geen toets: zij maakt het defect onzichtbaar.

   DE REGEL. De reis legt vlak vóór het versturen vast welke rapport-id's er al
   waren. Daarna is de lead van deze reis de id die er NIET bij stond. Staat er
   geen nieuwe, dan is het antwoord `null` — en nooit "dan maar de laatste".

   WAAROM NIET UIT DE PAGINA. `#open-pdf` krijgt zijn href pas na een latere
   polling en is op het meetmoment leeg. Dat is gemeten; de eerste versie van
   deze toets viel daardoor terug op "de laatste lead".
*/

/**
 * De lead van deze reis: de eerste registratie met een rapport-id die vóór het
 * versturen nog niet bestond.
 *
 * @param {Array<{rapport_id?: string}>} crm    alle registraties in de testadapter
 * @param {Set<string>|Iterable<string>} alBekend  de id's van vóór het versturen
 * @returns {object|null} de nieuwe registratie, of null als er geen nieuwe is
 */
export function nieuweLead(crm, alBekend) {
  const bekend = alBekend instanceof Set ? alBekend : new Set(alBekend || []);
  const lijst = Array.isArray(crm) ? crm : [];
  return lijst.find((g) => g && g.rapport_id && !bekend.has(g.rapport_id)) || null;
}

/** De id's die er al waren, uit een antwoord van de testadapter. */
export function bekendeIds(antwoord) {
  return new Set(((antwoord && antwoord.crm) || []).map((g) => g && g.rapport_id).filter(Boolean));
}

/** De reden die het harnas meldt als er géén nieuwe lead kwam. */
export function geenNieuweReden(aantalBekend, seconden) {
  return `geen NIEUWE lead binnen ${seconden} s; er waren er al ${aantalBekend}. Draait deze reis `
    + 'met een e-mail die al eerder is gebruikt, dan hergebruikt de keten het bestaande rapport — '
    + 'geef --email een eigen waarde per reis';
}
