/* ============================================================================
   PSEO — DE PUBLICATIEBATCH ALS VRIJGEEFBARE EENHEID
   ----------------------------------------------------------------------------
   §24 vraagt vier dingen die de pilot tot nu toe niet leverde:

     "Ontwikkel concrete eerste publicatiebatches."
     "Maak iedere batch lokaal volledig publicatiegereed."
     "Gebruik alle bestaande publicatiepoorten."
     "Publiceer niet zelfstandig."

   `pilot.mjs` leverde de eerste drie als ÉÉN ONGEDEELDE HOOP: alle
   goedgekeurde kandidaten in één map, met de twaalf controles geteld over die
   hele hoop. Daarmee is "iedere batch volledig publicatiegereed" niet te
   beantwoorden, want er is geen batch — er is een stapel. En een mens die moet
   vrijgeven, krijgt dan één besluit over elf pagina's met verschillende
   onderwerpen in plaats van een besluit per onderwerp.

   DE BATCH IS DE REGISTERRIJ, EN DAT IS GEEN INDELING VAN MIJ.
   `scripts/seo/pseo/data/entiteitregister.json` geeft zijn advies PER RIJ:
   BOUWEN, PROEF, UITSTELLEN of AFWIJZEN. Dat is dus precies de eenheid waarop
   een besluit al bestaat. Groeperen op FAMILIE zou daar dwars op staan — de
   transportvormfamilie draagt drie verschillende registerrijen — en groeperen
   op `rapportagetype` of op bron zou een eenheid verzinnen waarover niemand
   iets heeft besloten.

   DAARMEE VOLGT ÉÉN GRENS GRATIS UIT HET REGISTER: een PROEF-rij zegt "bouw er
   precies één en meet". Een PROEF-batch met twee leden is dus niet streng
   afgekeurd maar onmogelijk, en `beoordeelBatches()` gooit erop. P1 in
   besluit.mjs bewaakt dezelfde regel al per kandidaat via `proefPlekken`; deze
   module is de tweede plek waar hij zichtbaar wordt en niet de eerste.

   WAT DEZE MODULE NIET DOET. Zij publiceert niets, zij schrijft geen
   data/seo/publicatiebesluit.json en geen data/seo/routes.json, en zij verlaagt
   geen drempel. Een batch die de twaalf controles niet haalt, krijgt de stand
   NIET_PUBLICATIEGEREED met de regel die hem tegenhoudt — niet een vrijstelling.
   ========================================================================== */
import { CONTROLES_24 } from './publicatiegereed.mjs';
import { ADVIES } from './entiteiten.mjs';

/** De twee standen van een batch. Er is met opzet geen derde. */
export const BATCHSTAND_NAAM = Object.freeze({
  PUBLICATIEGEREED: 'PUBLICATIEGEREED',
  NIET_PUBLICATIEGEREED: 'NIET_PUBLICATIEGEREED',
});

/**
 * Hoeveel pagina's een registerrij volgens haar eigen advies mag opleveren.
 *
 * `null` betekent: geen bovengrens uit het register. BOUWEN zegt niets over een
 * aantal, PROEF zegt "precies één". Een getal verzinnen voor BOUWEN zou een
 * grens invoeren die het register niet stelt.
 */
export function plafondVoor(advies) {
  return advies === ADVIES.PROEF ? 1 : null;
}

/**
 * Groepeert de §24-controle-uitslagen in batches per registerrij en geeft per
 * batch een stand met de reden erbij.
 *
 * @param {object[]} rijen   per goedgekeurde kandidaat `{ kandidaat, besluit }`
 * @param {object} controle  de uitkomst van `controleerBatch()`, waarvan
 *        `per_kandidaat` per url de twaalf controles draagt. DEZE FUNCTIE
 *        CONTROLEERT NIET ZELF: zou zij de twaalf opnieuw uitrekenen, dan waren
 *        er twee plekken waar een uitslag ontstaat en kon de ene groen zijn
 *        terwijl de andere rood is.
 */
/* DE BATCHSLEUTEL VOOR EEN FAMILIE DIE GEEN REGISTERRIJ HEEFT.
   ----------------------------------------------------------------------------
   Tot 8 december 2026 gooide deze functie wanneer een goedgekeurde kandidaat
   geen registerrij droeg, met de grond dat P1 hem hoort te weigeren. Die grond
   is vervallen: §1 van
   docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md zegt "Een
   ontbrekende registerrij is geen reden om een relevante categorie niet te
   onderzoeken of ontwikkelen", en P1 laat zo'n kandidaat nu door op een
   VASTGELEGD besluit.

   HIJ VALT NIET STIL IN EEN BATCH '(geen)'. Deze sleutel zegt in zijn naam wat
   er aan de hand is, en de batch draagt het besluit waarop hij bestaat. Zonder
   besluit staat de uitzondering hieronder er nog precies zo: dan is er een
   kandidaat goedgekeurd die P1 had moeten weigeren, en dat is een defect. */
export const ZONDER_REGISTERRIJ = '(geen registerrij — overkoepelend directiebesluit)';

export function beoordeelBatches(rijen, controle) {
  const perUrl = new Map((controle?.per_kandidaat || []).map((k) => [k.url, k]));
  const batches = new Map();

  for (const r of rijen) {
    const k = r.kandidaat;
    if (!k.registerrij && !k.adviesbesluit) {
      throw new Error(
        `kandidaat ${k.url} is goedgekeurd zonder registerrij en zonder vastgelegd besluit; `
        + 'P1_VRAAGBEWIJS hoort dat te weigeren'
      );
    }
    const sleutel = k.registerrij || ZONDER_REGISTERRIJ;
    if (!batches.has(sleutel)) {
      batches.set(sleutel, {
        registerrij: sleutel,
        advies: k.advies,
        plafond: plafondVoor(k.advies),
        besluit: k.registerrij ? null : (k.adviesbesluit?.opdracht || null),
        families: new Set(),
        leden: [],
      });
    }
    const b = batches.get(sleutel);
    b.families.add(k.familie);
    const u = perUrl.get(k.url);
    if (!u) {
      throw new Error(`geen §24-uitslag voor ${k.url}; de controlelijst en de batchlijst lopen uiteen`);
    }
    b.leden.push({
      url: k.url,
      familie: k.familie,
      bestand: k.bestand,
      publicatiegereed: u.publicatiegereed === true,
      /* De controles die deze pagina NIET haalt, met de reden uit de controle
         zelf. Niet 'aantal fouten': een getal zonder de regel erbij brengt
         niemand tot actie. */
      tegengehouden_door: CONTROLES_24
        .filter((c) => !u.controles[c.sleutel]?.ok)
        .map((c) => ({ controle: c.naam, sleutel: c.sleutel, waarom: u.controles[c.sleutel]?.waarom || null })),
    });
  }

  const uit = [];
  for (const b of [...batches.values()].sort((x, y) => x.registerrij.localeCompare(y.registerrij))) {
    if (b.plafond !== null && b.leden.length > b.plafond) {
      throw new Error(
        `de batch '${b.registerrij}' staat op ${b.advies} en mag ${b.plafond} pagina('s) dragen, `
        + `maar heeft ${b.leden.length}: ${b.leden.map((l) => l.url).join(', ')}`
      );
    }
    const nietGereed = b.leden.filter((l) => !l.publicatiegereed);
    uit.push({
      registerrij: b.registerrij,
      advies: b.advies,
      plafond: b.plafond,
      besluit: b.besluit,
      families: [...b.families].sort(),
      pagina_aantal: b.leden.length,
      stand: nietGereed.length ? BATCHSTAND_NAAM.NIET_PUBLICATIEGEREED : BATCHSTAND_NAAM.PUBLICATIEGEREED,
      waarom: nietGereed.length
        ? `${nietGereed.length} van de ${b.leden.length} pagina('s) haalt niet alle `
          + `${CONTROLES_24.length} controles van §24: `
          + nietGereed.map((l) => `${l.url} op ${l.tegengehouden_door.map((t) => t.controle).join(' en ')}`).join('; ')
        : `alle ${b.leden.length} pagina('s) halen alle ${CONTROLES_24.length} controles van §24`,
      leden: b.leden,
    });
  }

  const gereed = uit.filter((b) => b.stand === BATCHSTAND_NAAM.PUBLICATIEGEREED);
  return {
    batches: uit,
    batch_aantal: uit.length,
    batches_publicatiegereed: gereed.length,
    paginas_in_gerede_batches: gereed.reduce((n, b) => n + b.pagina_aantal, 0),
    paginas_totaal: uit.reduce((n, b) => n + b.pagina_aantal, 0),
    /* NUL GEPUBLICEERD, EN DAT IS GEEN TEKORT MAAR DE NALEVING van "publiceer
       niet zelfstandig". Het staat hier als veld zodat een lezer van
       batches.json het niet uit de afwezigheid van iets hoeft op te maken. */
    gepubliceerd: 0,
    vrijgave_vraagt:
      'een regel per route onder `vrijgegeven` in data/seo/publicatiebesluit.json ÉN een '
      + 'INDEX-regel in data/seo/routes.json. Deze module schrijft geen van beide.',
  };
}

/** De batchtabel voor de opdrachtregel. */
export function batchRegels(uitslag) {
  const regels = [];
  for (const b of uitslag.batches) {
    regels.push(`${b.stand === BATCHSTAND_NAAM.PUBLICATIEGEREED ? 'GEREED    ' : 'NIET GEREED'} `
      + `${String(b.advies).padEnd(7)} ${String(b.pagina_aantal).padStart(2)} pag  ${b.registerrij}`);
    regels.push(`            ${b.waarom}`);
  }
  return regels;
}
